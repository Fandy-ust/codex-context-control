import {reserveMessage} from './core/quota-reserve-message.mjs';
import {listPickerModels} from './picker-models.mjs';
import {createQuotaObserver} from './passive-quota.mjs';
import readline from 'node:readline';
import {taskCommand} from './core/task-command.mjs';
import fs from 'node:fs';
import {normalizeTaskSettings,taskInput,inheritedTaskEffort} from './core/task-settings.mjs';
import {randomUUID} from 'node:crypto';
import {Tiktoken} from 'js-tiktoken/lite';
import ranks from 'js-tiktoken/ranks/o200k_base';
import {ceilingConfig,ceilingModel,migrateCeilingPolicy,policyForModel,MAX_CONTEXT_INPUT,MAX_CONTEXT_COMPACT,MIN_CONTEXT_RESERVE} from './context-ceiling.mjs';
import {isNewUserChat} from './new-chat-defaults.mjs';
import {timestampMs} from './thread-activity.mjs';
import {preflight} from './policy.mjs';
import {inheritedForkPolicy,forkConfig} from './fork-budget.mjs';
import {compensationBudget} from './core/compaction-compensation.mjs';
import {createPressureRecovery,loadedThreshold} from './context-pressure-recovery.mjs';
import {CONTEXT_REMINDER_STATUS,reminderDigest} from './context-hook-receipt.mjs';

const deferredBudgetPhases=new Set(['needs_observation','metadata_missing']);
const blockedMethods=new Set(['turn/start','thread/resume','thread/settings/update','thread/unsubscribe','thread/archive','thread/delete','thread/fork']);
const resumeFields=['model','modelProvider','cwd','approvalPolicy','approvalsReviewer','sandbox','permissions','baseInstructions','developerInstructions','serviceTier','runtimeWorkspaceRoots'];
const stickyFields=['model','effort','summary','serviceTier','cwd','sandboxPolicy','approvalPolicy','approvalsReviewer','collaborationMode','disabledPluginIds','environments','permissions','runtimeWorkspaceRoots'];
const pick=(value,keys)=>Object.fromEntries(keys.filter(k=>Object.hasOwn(value,k)).map(k=>[k,value[k]]));
const key=id=>JSON.stringify(id);
// Codex reports systemError on a loaded, inactive thread until the next turn.
// Keep the failure on the turn and preserve the native status sent to the client.
function activityStatus(status) {
  return status?.type === 'systemError' ? 'idle' : status?.type;
}
let inputEncoder;
function incomingTokens(input=[]){if(!Array.isArray(input)||input.some(item=>!item||typeof item!=='object'||typeof item.type!=='string'||(item.type==='text'&&typeof item.text!=='string')))return null;inputEncoder??=new Tiktoken(ranks);return input.reduce((n,item)=>n+(item.type==='text'?inputEncoder.encode(item.text??'').length:16000),0);}

export class Bridge {
  constructor(child,input,output,publish=async()=>({}),resolveFork=async()=>null,options={}) {
    this.child=child;this.input=input;this.output=output;this.publish=publish;this.records=new Map();this.userQuestions=new Map();this.internal=new Map();this.external=new Map();this.sequence=0;this.prefix=`context-control:${randomUUID()}:`;
    this.resolveFork=resolveFork;this.contextCeiling=options.contextCeiling===1;this.resolveNewChatBudget=options.resolveNewChatBudget;this.nativeBudgetSupport=options.nativeBudgetSupport===true;
    this.reserveBlocked=id=>options.reserveBlocked?.(this.quotaObserver.snapshot,id);
    this.quotaObserver=createQuotaObserver(options.observeQuota);
    this.accountIdentity=options.accountIdentity;this.saveRejectedInput=options.saveRejectedInput;this.resolveCompensation=options.resolveCompensation;this.accountingWindowLimit=options.accountingWindowLimit;this.resolveUsage=options.resolveUsage;this.onContextOperation=options.onContextOperation;this.onContextHookResult=options.onContextHookResult;this.reportContextCompaction=options.reportContextCompaction;
    this.pressureRecovery=createPressureRecovery({
      authorize:options.authorizePressureRecovery,report:options.reportPressureRecovery,graceMs:options.pressureRecoveryGraceMs,
      canRun:record=>!this.accountTransition&&![...this.userQuestions.values()].includes(record.id),
      rpc:(method,params,record)=>{
        if(method!=='turn/start')return this.rpc(method,params,10000);
        const sticky={...pick(record.seed,stickyFields),...record.sticky};
        record.inputEpoch=(record.inputEpoch??0)+1;
        record.usageFresh=false;
        return this.rpc(method,{...sticky,...params,turnTrigger:'context_manager_schedule',parentTurnId:record.turnId});
      }
    });
    this.frontLines=readline.createInterface({input,crlfDelay:Infinity});this.backLines=readline.createInterface({input:child.stdout,crlfDelay:Infinity});
    this.frontLines.on('line',line=>this.fromClient(line));this.backLines.on('line',line=>this.fromServer(line));
    child.once('exit',()=>{for(const item of this.internal.values()){clearTimeout(item.timer);item.reject(new Error('Codex 运行时已退出'));}this.internal.clear();for(const record of this.records.values())this.pressureRecovery.cancel(record);});
  }
  writeBackend(line){if(!this.child.stdin.write(line+'\n')){this.input.pause();this.child.stdin.once('drain',()=>this.input.resume());}}
  writeFrontend(line){if(!this.output.write(line+'\n')){this.child.stdout.pause();this.output.once('drain',()=>this.child.stdout.resume());}}
  fromClient(line,preparedFork=null,guarded=false,compensationPrepared=false) {
    let m;try{m=JSON.parse(line);}catch{this.writeBackend(line);return;}
    if(!m||typeof m!=='object'||Array.isArray(m)){this.writeBackend(line);return;}
    if(!m.method&&m.id!=null&&this.userQuestions.has(key(m.id))){const r=this.records.get(this.userQuestions.get(key(m.id)));this.userQuestions.delete(key(m.id));if(r){r.inputEpoch=(r.inputEpoch??0)+1;this.notify(r);}}
    if((m.method==='turn/start'||m.method==='turn/steer')&&this.reserveBlocked(m.params?.threadId)){this.reportBlocked(m.params?.threadId);this.rejectTurn(m,reserveMessage);return;}
    if(this.accountTransition&&(blockedMethods.has(m.method)||m.method==='thread/start'||m.method==='thread/compact/start')){this.rejectTurn(m,'账号切换正在进行，请稍后重试');return;}
    if(this.resolveNewChatBudget&&m.method==='thread/start'&&m.id!=null&&isNewUserChat(m.params)&&!preparedFork?.newChat){this.prepareNewChat(m).catch(error=>this.rejectTurn(m,error.message));return;}
    if((this.contextCeiling||this.nativeBudgetSupport)&&m.method==='thread/resume'&&m.id!=null&&m.params?.threadId&&!m.params?.path&&!m.params?.ephemeral&&!preparedFork?.resume){this.prepareResume(m).catch(error=>this.rejectTurn(m,error.message));return;}
    if(this.contextCeiling&&['thread/start','thread/resume'].includes(m.method)&&!m.params?.ephemeral&&!preparedFork?.newChatBudgetPending&&!preparedFork?.resumeBudgetPending){m.params={...m.params,config:{...ceilingConfig(m.params?.config),...(preparedFork?.resumeBudget?{model_context_window:preparedFork.resumeBudget.window,model_auto_compact_token_limit:preparedFork.resumeBudget.compact}:{})}};line=JSON.stringify(m);}
    const id=m.params?.threadId;const record=this.records.get(id);
    if(record&&['turn/start','turn/steer','turn/interrupt','thread/rollback','thread/archive','thread/delete','thread/fork'].includes(m.method)){record.inputEpoch=(record.inputEpoch??0)+1;this.notify(record);}
    if(m.method==='thread/rollback'&&record){record.contextEpoch=(record.contextEpoch??0)+1;record.usageFresh=false;record.freshUsage=false;this.notify(record);}
    if(m.method==='turn/start'&&record?.automaticTask?.status==='starting'){
      if(record.automaticTask.scheduleId&&!record.automaticTask.submitted){record.automaticTask.status='interrupted';record.automaticTask.errorCode='SCHEDULE_CHANGED';this.notify(record);}
      else if(!record.automaticTask.scheduleId){this.rejectTurn(m,'队列正在提交任务，请稍后再发送。');return;}
    }
    // Missing usage defers the budget change, not the request that can measure it.
    // Keep the current runtime configuration until a later idle preflight succeeds.
    if(m.method==='turn/start'&&record&&!record.locked&&record.status==='idle'&&record.policy&&record.appliedRevision!==record.policy.revision&&!deferredBudgetPhases.has(record.phase)){
      if(['error','needs_compaction'].includes(record.phase)){this.rejectTurn(m,record.message||'新预算尚未应用，请刷新或停止自动应用后再发送。');return;}
      // Acquire the reload lock synchronously before letting a new turn use an
      // intermediate budget; apply() still performs the normal safety checks.
      this.apply(record).catch(()=>{});
      if(!record.locked&&record.policy&&record.appliedRevision!==record.policy.revision&&!deferredBudgetPhases.has(record.phase)){this.rejectTurn(m,record.message||'新预算尚未应用，请刷新或停止自动应用后再发送。');return;}
    }
    if((record?.locked||record?.initializing)&&blockedMethods.has(m.method)){
      if(record.queue.length>=128||record.queueBytes+line.length>128*1024*1024){this.rejectTurn(m,'正在应用设置，请稍后重试。');return;}
      record.queue.push(line);record.queueBytes+=line.length;return;
    }
    if(this.resolveCompensation&&!compensationPrepared&&m.method==='turn/start'&&record?.policy?.enabled!==false&&record?.policy&&record.status==='idle'&&!record.compensationTurnPending&&!record.ephemeral&&record.canAcceptDirectInput!==false){
      this.prepareCompensatedTurn(record,m,line,guarded).catch(()=>{});return;
    }
    if((this.contextCeiling||record?.compensation?.enabled)&&!guarded&&m.method==='turn/start'&&record&&!record.ephemeral&&record.canAcceptDirectInput!==false){
      const policy=this.turnPolicy(record);
      const logical=this.turnWindow(record,policy);
      const cap=Math.min(logical??record.expectedWindow??record.observedWindow??MAX_CONTEXT_INPUT,this.contextCeiling?MAX_CONTEXT_INPUT:Number.MAX_SAFE_INTEGER),reserve=Math.max(policy?.reserve??MIN_CONTEXT_RESERVE,MIN_CONTEXT_RESERVE);
      const incoming=incomingTokens(m.params.input),used=this.turnUsage(record);
      const threshold=Math.min(policy?.compact??MAX_CONTEXT_COMPACT,MAX_CONTEXT_COMPACT,cap-reserve);
      if(incoming!=null&&incoming+reserve>=cap){this.rejectTurn(m,'新输入本身已接近上下文上限，请拆分输入。');return;}
      if(incoming!=null&&used+incoming+reserve>=Math.min(cap,threshold+reserve)){
        if(record.status!=='idle'||record.compensationTurnPending){this.rejectTurn(m,'上下文已接近上限；请等待当前轮次结束并压缩后再追加输入。');return;}
        this.guardTurn(record,m,line,incoming,reserve,cap).catch(()=>{});return;
      }
    }
    if(m.method==='thread/fork'&&m.id!=null&&!preparedFork){
      this.prepareFork(m).catch(error=>this.writeFrontend(JSON.stringify({id:m.id,error:{code:-32000,message:`Context Control: ${error.message}`}})));return;
    }
    if(m.method&&m.id!=null){
      const seed=pick(m.params||{},[...resumeFields,...stickyFields,'config','ephemeral']);
      this.external.set(key(m.id),{method:m.method,threadId:id,seed,fork:preparedFork,input:m.method==='turn/start'&&this.saveRejectedInput?m.params?.input:undefined});
    }
    if(m.method==='turn/start'&&record){if(record.status==='idle'&&m.id!=null)record.pressureDirectRequest=key(m.id);record.initialTurnWithoutHistory=false;record.usageFresh=false;if(this.resolveCompensation)record.compensationTurnPending=true;}
    this.writeBackend(line);
  }
  turnPolicy(record){
    if(record.policy&&(record.compensationHistoryPending||
       (record.appliedRevision!==record.policy.revision&&deferredBudgetPhases.has(record.phase))))return record.loadedLogicalPolicy??null;
    return record.policy;
  }
  turnWindow(record,policy){
    const deferred=deferredBudgetPhases.has(record.phase)||record.compensationHistoryPending;
    const percent=deferred&&policy===record.loadedLogicalPolicy?policy?.effectivePercent??record.appliedBudget?.effectivePercent??record.modelInfo?.effective_context_window_percent:record.modelInfo?.effective_context_window_percent;
    return policy&&Number.isInteger(percent)?Math.floor(policy.window*percent/100):null;
  }
  turnUsage(record){
    if(record.compactedUsageGeneration!=null&&record.compactedUsageGeneration===(record.usageGeneration??0))return 0;
    if(record.usageFresh===false&&deferredBudgetPhases.has(record.phase))return record.inheritedUsage?.totalTokens??0;
    return (record.lastUsage??record.inheritedUsage)?.totalTokens??0;
  }
  async prepareNewChat(message){
    let policy, defaults;
    try{
      let model=message.params?.model;
      if(!model&&this.nativeBudgetSupport){const config=await this.rpc('config/read',{includeLayers:false},1000);model=config.config?.model;}
      ({policy,defaults}=await this.resolveNewChatBudget(model)??{});
    }catch{}
    if(!policy){this.fromClient(JSON.stringify(message),{newChat:true,newChatBudgetPending:defaults??true});return;}
    const params={...message.params,config:{...message.params?.config,model_context_window:policy.window,model_auto_compact_token_limit:policy.compact,model_auto_compact_token_limit_scope:'total'}};
    this.fromClient(JSON.stringify({...message,params}),{newChat:true,newChatPolicy:structuredClone(policy)});
  }
  async prepareResume(message){
    const existing=this.records.get(message.params.threadId);
    const preserveUsage=existing?.status==='idle'&&existing.usageFresh===true&&(!message.params.model||message.params.model===existing.model)&&Object.keys(message.params).every(k=>['threadId','excludeTurns','initialTurnsPage','model'].includes(k));
    const resolved=await Promise.resolve().then(()=>this.resolveFork(message.params.threadId,message.params.model)).catch(()=>null);
    const metadataReady=Number.isSafeInteger(resolved?.model?.max_context_window)&&Number.isInteger(resolved?.model?.effective_context_window_percent);
    const policy=metadataReady&&resolved.policy?.enabled?(this.contextCeiling?migrateCeilingPolicy(resolved.policy,resolved.model):policyForModel(resolved.policy,resolved.model)):null;
    const resumeBudget=policy&&!existing&&this.resolveCompensation?await this.runtimeBudget({id:message.params.threadId,model:message.params.model??resolved.model?.slug,modelInfo:resolved.model},policy):null;
    const config=policy?{...message.params.config,model_context_window:resumeBudget?.window??policy.window,model_auto_compact_token_limit:resumeBudget?.compact??policy.compact}:message.params.config;
    this.fromClient(JSON.stringify({...message,params:{...message.params,config}}),{resume:true,resumeBudgetPending:!metadataReady&&(resolved?.policy?.enabled||!resolved&&!existing),resumePolicy:policy,resumeBudget,resumeModel:resolved?.model,preserveUsage,wasLoaded:!!existing});
  }
  async prepareFork(message){
    const params=message.params||{},parentId=params.threadId;
    let source=null,model=null;
    // A path overrides threadId in the native protocol; never inherit from a
    // different parent, or persist settings for ephemeral/managed children.
    if(typeof parentId==='string'&&!params.path&&!params.ephemeral){
      const resolved=await this.resolveFork(parentId,params.model);
      const parent=this.records.get(parentId);
      source=resolved?.policy??parent?.policy;
      model=resolved?.model??(!params.model||params.model===parent?.model?parent?.modelInfo:null);
    }
    if(this.contextCeiling&&source){source=migrateCeilingPolicy(source,model);model=ceilingModel(model);}
    if(!this.contextCeiling&&source&&model){
      const oldPercent=source.effectivePercent??(source.contextCeilingVersion?90:model.effective_context_window_percent);
      if(Math.floor(source.window*oldPercent/100)>Math.floor(model.max_context_window*model.effective_context_window_percent/100))throw Error('父对话预算超过分支模型上限，请先调整预算再 fork。');
      source=policyForModel(source,model);
    }
    const policy=inheritedForkPolicy(source,parentId);
    if(policy&&params.model&&!model)throw new Error('无法核对分支模型的窗口上限，请先加载该模型信息再 fork。');
    if(policy&&Number.isSafeInteger(model?.max_context_window)&&policy.window>model.max_context_window)throw new Error('父对话预算超过分支模型上限，请先调整预算再 fork。');
    const parent=this.records.get(parentId);
    const canUseParentUsage=parent?.status==='idle'&&parent.usageFresh===true&&Object.keys(params).every(k=>['threadId','excludeTurns','deferGoalContinuation'].includes(k));
    const prepared={parentId,source:policy?structuredClone(source):null,policy,model,inheritedUsage:canUseParentUsage?structuredClone(parent.lastUsage):null};
    this.fromClient(JSON.stringify(policy?{...message,params:forkConfig(params,policy)}:message),prepared);
  }
  record(id){
    if(!this.records.has(id))this.records.set(id,{id,status:'idle',inputEpoch:0,contextEpoch:0,lastCompletedTurnId:null,lastTurnStatus:null,freshUsage:false,seed:{},sticky:{},queue:[],queueBytes:0,locked:false});
    return this.records.get(id);
  }
  rememberAppliedBudget(record,policy,model=record.modelInfo,logicalPolicy=policy){
    record.loadedLogicalPolicy=logicalPolicy;
    const percent=policy.effectivePercent??model?.effective_context_window_percent;
    record.appliedBudget={model:record.model,window:policy.window,compact:Math.min(policy.compact,Math.floor(policy.window*.9)),reserve:policy.reserve??16000,scope:'total',effectivePercent:percent};
  }
  async runtimeBudget(record,policy){
    let observation={enabled:false};
    if(this.resolveCompensation)observation=await this.resolveCompensation(record);
    const budget=compensationBudget(policy,record.modelInfo,{...observation,accountingWindowLimit:this.accountingWindowLimit});
    if(observation.automatic&&!observation.known&&observation.reason==='pending')return {...budget,historyPending:true};
    if(observation.automatic&&budget.details.status!=='active')throw Error('无法核对历史推理估算，预算尚未加载：'+(observation.reason??budget.details.status));
    return budget;
  }
  budgetKey(policy,budget){return JSON.stringify([policy.revision,budget.window,budget.compact,budget.details]);}
  async syncCompensation(record,requestedModel=null){
    if(!record.policy)return;
    // Only a freshly created, empty user chat can use its already-loaded
    // budget without historical reasoning accounting. Consume this exemption
    // on submission, not on usage arrival (failed/interrupted turns count).
    if(record.initialTurnWithoutHistory&&!record.forkedFromId&&!record.turnId&&!record.lastUsage&&!record.inheritedUsage)return;
    const policy={...record.policy};
    const switching=requestedModel&&requestedModel!==record.model;
    const observed=!record.lastUsage&&record.inheritedUsage?{...record,lastUsage:record.inheritedUsage,usageFresh:true}:record;
    const plan=preflight(observed,policy,record.modelInfo);
    if(plan.code==='metadata_missing'||(plan.code==='needs_observation'&&record.appliedRevision!==policy.revision)){
      if(switching&&record.compensation?.extraTokens>0)throw Error('等待预算核对后再切换模型。');
      return;
    }
    const budget=await this.runtimeBudget(record,policy);
    if(budget.historyPending){
      // Keep the loaded accounting settings until durable history catches up.
      if(switching&&record.compensation?.extraTokens>0)throw Error('等待上一轮历史写入后再切换模型。');
      record.compensationHistoryPending=true;
      record.compensation??=budget.details;
      return;
    }
    record.compensationHistoryPending=false;
    if(switching){budget.window=policy.window;budget.compact=policy.compact;budget.details={...budget.details,status:'waiting',extraTokens:0,runtimeWindow:budget.details.targetWindow,message:'切换模型，等待新用量后补偿'};}
    const windowMismatch=record.freshUsage===true&&Number.isSafeInteger(record.observedWindow)&&record.observedWindow!==budget.details.runtimeWindow;
    if(record.appliedBudget?.model===record.model&&record.appliedBudget.window===budget.window&&record.appliedBudget.compact===Math.min(budget.compact,Math.floor(budget.window*.9))&&!windowMismatch){
      record.compensation=budget.details;record.compensationKey=this.budgetKey(policy,budget);return;
    }
    // A pending observation is not an applied budget. In particular, disabling
    // must still restore a previously enlarged runtime after a deferred reload.
    if(!budget.details.enabled&&!record.compensation?.enabled&&!record.compensationKey&&!windowMismatch){record.compensation=budget.details;record.compensationKey=this.budgetKey(policy,budget);}
    else if((this.budgetKey(policy,budget)!==record.compensationKey||windowMismatch)&&plan.allowed){
      if(!await this.reload(record,policy,plan,budget))throw Error(record.message);
    }else if(!plan.allowed){
      if(switching&&record.compensation?.status==='active'&&record.compensation.extraTokens>0)throw Error('请先取得新用量或手动压缩，再切换模型');
      record.compensation={...(record.compensation??budget.details),status:'waiting',pendingEnabled:budget.details.enabled,message:budget.details.enabled?'等待新用量或压缩后再应用补偿':'补偿已关闭，等待安全恢复原窗口'};
    }
  }
  async prepareCompensatedTurn(record,message,line,guarded){
    record.locked=true;let ready=false;
    try{await this.syncCompensation(record,message.params?.collaborationMode?.settings?.model||message.params?.model);ready=true;}
    catch(error){this.rejectTurn(message,error.message);record.phase='error';record.message=error.message;}
    finally{record.locked=false;this.notify(record);}
    if(ready)this.fromClient(line,null,guarded,true);
    const queued=record.queue.splice(0);record.queueBytes=0;for(const pending of queued)this.fromClient(pending);
  }
  isUsageLimit(error){
    return error?.codexErrorInfo==='usageLimitExceeded'||['usageLimitExceeded','usage_limit_reached'].includes(error?.code)||
      /^you['’]ve hit your usage limit[.! ]/i.test(error?.message?.trim()||'');
  }
  fromServer(line) {
    let m;try{m=JSON.parse(line);}catch{this.writeFrontend(line);return;}
    if(!m||typeof m!=='object'||Array.isArray(m)){this.writeFrontend(line);return;}
    if(m.method==='item/tool/requestUserInput'&&m.id!=null){this.userQuestions.set(key(m.id),m.params?.threadId);if(this.userQuestions.size>32)this.userQuestions.delete(this.userQuestions.keys().next().value);}
    if(m.method==='serverRequest/resolved')this.userQuestions.delete(key(m.params?.requestId));
    if(m.method)this.quotaObserver.observe(m.method,m.params);
    if(!m.method&&this.internal.has(key(m.id))){const item=this.internal.get(key(m.id));this.internal.delete(key(m.id));clearTimeout(item.timer);m.error?item.reject(Object.assign(new Error(m.error.message),{confirmed:true,errorCode:m.error.data?.codexErrorInfo==='usageLimitExceeded'?'usageLimitExceeded':null})):item.resolve(m.result);return;}
    if(!m.method&&m.id!=null){
      const pending=this.external.get(key(m.id));this.external.delete(key(m.id));
      if(pending?.method==='initialize'&&m.result&&!m.error)this.initialized=true;
      if(pending?.method==='turn/start'&&m.error){
        const r=this.records.get(pending.threadId);if(r){r.compensationTurnPending=false;if(r.pressureDirectRequest===key(m.id))r.pressureDirectRequest=null;}
        if(this.isUsageLimit(m.error)||this.isUsageLimit(m.error.data))this.reportBlocked(pending.threadId,true);
        const recovery=r?.status==='active'?'':this.rejectedInputNote(pending.threadId,pending.input);
        if(recovery&&typeof m.error.message==='string')line=JSON.stringify({...m,error:{...m.error,message:m.error.message+'\n'+recovery}});
      }
      if(pending&&!m.error){
        this.quotaObserver.observe(pending.method,m.result);
        if(pending.method==='account/read')this.accountIdentity?.(m.result?.account?.email??null);
        const t=m.result?.thread;
        if(t?.id&&['thread/start','thread/resume','thread/fork'].includes(pending.method)) {
          // Resuming an already loaded thread does not necessarily apply its
          // config. Retain the last applied compensation until reload/readback.
          const record=this.record(t.id);if(record.model&&m.result.model&&record.model!==m.result.model){record.compensation=null;record.compensationKey=null;record.appliedBudget=null;record.appliedRevision=null;record.loadedLogicalPolicy=null;record.compensationHistoryPending=false;record.usageFresh=false;}const oldConfig=record.seed.config;record.seed={...record.seed,...pending.seed,config:pending.fork?.wasLoaded?oldConfig:{...oldConfig,...pending.seed.config}};
          Object.assign(record,pick(t,['name','cwd','model','ephemeral','canAcceptDirectInput','threadSource']));
          record.model=m.result.model||record.model;record.status=activityStatus(t.status)||'idle';record.snapshot=m.result;const activeTurn=t.turns?.findLast(turn=>['inProgress','in_progress'].includes(turn.status));if(activeTurn)record.turnId=activeTurn.id;
          if(pending.method==='thread/start'&&pending.fork?.newChatPolicy&&!t.ephemeral&&t.canAcceptDirectInput!==false&&!t.forkedFromId){const policy=pending.fork.newChatPolicy;Object.assign(record,{initialTurnWithoutHistory:!record.turnId&&!record.lastUsage&&!record.inheritedUsage&&!(t.turns?.length),newChatPolicy:policy,policy,policyVersion:policy.revision,appliedRevision:policy.revision,revision:policy.revision,configuredWindow:policy.window,expectedWindow:Math.floor(policy.window*(policy.effectivePercent??(this.contextCeiling?90:95))/100),freshUsage:false,usageFresh:false,phase:'awaiting_runtime_confirmation',message:'已沿用新对话默认设置，等待首次窗口读回。'});}
          if(pending.fork?.newChatBudgetPending&&!t.ephemeral&&t.canAcceptDirectInput!==false&&!t.forkedFromId)record.newChatBudgetPending=pending.fork.newChatBudgetPending;
          if(pending.method!=='thread/start')record.initialTurnWithoutHistory=false;
          if(pending.fork?.resumePolicy&&!pending.fork.wasLoaded){const policy=pending.fork.resumePolicy,budget=pending.fork.resumeBudget;Object.assign(record,{policy,policyVersion:policy.revision,appliedRevision:policy.revision,revision:policy.revision,modelInfo:pending.fork.resumeModel,configuredWindow:policy.window,expectedWindow:budget?.details.runtimeWindow??Math.floor(policy.window*(policy.effectivePercent??(this.contextCeiling?90:95))/100),freshUsage:false,usageFresh:false,phase:'awaiting_runtime_confirmation',message:'预算已加载，等待下一次正常请求读回确认。'});if(budget){record.compensation=budget.details;record.compensationKey=this.budgetKey(policy,budget);}this.rememberAppliedBudget(record,budget?{...policy,window:budget.window,compact:budget.compact}:policy,record.modelInfo,policy);}
          if(pending.fork?.wasLoaded&&!pending.fork.preserveUsage){record.usageFresh=false;record.freshUsage=false;}
          if(pending.method==='thread/start'&&record.policy)this.rememberAppliedBudget(record,record.policy);
          if(pending.method==='thread/fork'&&pending.fork?.policy&&t.id!==pending.threadId&&!t.ephemeral&&t.canAcceptDirectInput!==false){
            const {policy,source,parentId,model}=pending.fork;
            record.forkedFromId=parentId;record.forkPolicy=source;record.inheritedUsage=pending.fork.inheritedUsage;
            record.policy=policy;record.policyVersion=policy.revision;record.appliedRevision=policy.revision;record.revision=policy.revision;
            record.configuredWindow=policy.window;record.modelInfo=model;
            this.rememberAppliedBudget(record,policy,model);
            const percent=model?.effective_context_window_percent;
            record.expectedWindow=Number.isInteger(percent)?Math.floor(policy.window*percent/100):null;
            record.freshUsage=false;record.usageFresh=false;record.phase='awaiting_runtime_confirmation';
            record.message='已继承父对话预算；等待分支首次请求读回窗口。';
          }else if(t.forkedFromId){record.forkedFromId=t.forkedFromId;}
          record.initializing=true;
          this.notify(record).finally(()=>{record.initializing=false;this.schedule(record);if(!record.locked){const queued=record.queue.splice(0);record.queueBytes=0;for(const line of queued)this.fromClient(line);}});
        }else if(pending.threadId&&['turn/start','thread/settings/update'].includes(pending.method)){
          const record=this.record(pending.threadId);Object.assign(record.sticky,pick(pending.seed,stickyFields));
          const nextModel=pending.seed.collaborationMode?.settings?.model||pending.seed.model;
          if(nextModel&&nextModel!==record.model){record.model=nextModel;record.modelInfo=null;record.freshUsage=false;record.usageFresh=false;record.expectedWindow=null;record.compensation=null;record.compensationKey=null;record.appliedRevision=null;record.appliedBudget=null;record.loadedLogicalPolicy=null;record.compensationHistoryPending=false;}this.notify(record);
        }
      }
    }
    const p=m.params||{};const id=p.threadId||p.thread_id;
    if(id){
      const record=this.records.get(id);
      if(record){
        if(m.method==='item/started'||m.method==='item/completed')this.pressureRecovery.item(record,p.turnId,p.item,m.method==='item/started');
        if(m.id!=null&&/(?:requestApproval|requestUserInput|elicitation\/request)$/.test(m.method??''))this.pressureRecovery.activity(record,p.turnId);
        if(m.method==='hook/completed'&&p.run?.statusMessage===CONTEXT_REMINDER_STATUS&&p.run.handlerType==='command'&&p.run.source==='user'){
          const event={userPromptSubmit:'UserPromptSubmit',postToolUse:'PostToolUse',postCompact:'PostCompact'}[p.run.eventName];
          const failed=p.run.status==='failed';
          const digests=Array.isArray(p.run.entries)&&p.run.status==='completed'?p.run.entries.filter(e=>e.kind==='context'&&typeof e.text==='string').slice(0,8).map(e=>reminderDigest(e.text)):[];
          if(event&&(failed||digests.length))Promise.resolve(this.onContextHookResult?.({id,turnId:p.turnId,event,failed,digests})).catch(()=>{});
        }
        if(['item/started','item/completed'].includes(m.method)&&String(p.item?.type).toLowerCase().replaceAll('_','')==='contextcompaction'){
          const time=Date.now(),generation=record.usageGeneration??0;
          const start=record.compactionSample?.itemId===p.item.id?record.compactionSample:null;
          const sample=start??{itemId:p.item.id,generation,tokens:record.lastUsage?.totalTokens,
            at:record.compactedUsageGeneration!==generation?record.usageObservedAt:null,turnId:record.usageTurnId};
          if(m.method==='item/started')record.compactionSample=sample;
          else{
            record.compactionSample=null;
            const matchedRequest=record.compactionWait?.turnId===p.turnId?record.compactionWait:null;
            Promise.resolve(this.reportContextCompaction?.({id,turnId:p.turnId,itemId:p.item.id,source:matchedRequest?.source??'native_unattributed',
              operationId:matchedRequest?.operationId,used:sample.at!=null?sample.tokens:null,
              usageAgeMs:sample.at!=null?Math.max(0,time-sample.at):null,
              sameTurn:sample.at!=null&&sample.turnId!=null?sample.turnId===p.turnId:null,compact:loadedThreshold(record),
              runtimeCompact:record.appliedBudget?.compact,window:record.observedWindow,model:record.model})).catch(()=>{});
            record.protectedUsageGeneration=record.usageGeneration;
            // The native runtime can publish updated usage before item/completed.
            // Preserve any sample observed after compaction started.
            if(sample.generation===generation){
              record.compactedUsageGeneration=generation;record.usageInvalidatedAt=time;
              record.usageFresh=false;record.freshUsage=false;this.notify(record);
            }
          }
        }
        if(m.method==='thread/tokenUsage/updated'){
          if(record.appliedBudget&&p.tokenUsage.modelContextWindow!==Math.floor(record.appliedBudget.window*record.appliedBudget.effectivePercent/100))record.appliedBudget=null;
          record.usageGeneration=(record.usageGeneration??0)+1;record.observedWindow=p.tokenUsage.modelContextWindow;record.lastUsage=p.tokenUsage.last;record.usageObservedAt=Date.now();record.usageTurnId=p.turnId;record.inheritedUsage=null;record.freshUsage=true;record.usageFresh=true;
          if(record.expectedWindow!=null&&record.policy&&record.revision===record.policy.revision){record.phase=record.observedWindow===record.expectedWindow?'confirmed':'mismatch';record.message=record.phase==='confirmed'?(record.compensation?.status==='active'&&record.compensation.extraTokens>0?'运行时窗口已确认；目标容量以本 App 为准。':'下一轮窗口已读回确认。'):'实际窗口与目标不一致；请查看运行时或模型目录。';}
          this.notify(record);this.pressureRecovery.sample(record,p.turnId);
        }
        if(m.method==='thread/status/changed'){record.status=activityStatus(p.status);this.notify(record);if(record.status==='idle')this.schedule(record);}
        if(m.method==='turn/started'){record.lastStartedAt=timestampMs(p.turn?.startedAt)??Date.now();record.status='active';record.turnId=p.turn.id;if(record.compactionWait&&!record.compactionWait.turnId)record.compactionWait.turnId=p.turn.id;this.pressureRecovery.begin(record,p.turn.id,!!record.pressureDirectRequest);record.pressureDirectRequest=null;if(record.automaticTask?.status==='starting'&&!record.automaticTask.preparingContext){record.automaticTask.turnId=p.turn.id;record.automaticTask.status='running';}record.usageFresh=false;this.notify(record);}
        if(m.method==='error'&&record.compactionWait)record.compactionWait.reject(new Error(p.error?.message||'原生压缩失败'));
        if(m.method==='error'&&!p.willRetry&&p.turnId&&this.isUsageLimit(p.error))record.limitErrorTurn=p.turnId;
        if(m.method==='turn/completed'){
          record.usageLimitTurnId=p.turn?.status==='failed'&&(this.isUsageLimit(p.turn.error)||record.limitErrorTurn===p.turn.id)?p.turn.id:null;
          record.limitErrorTurn=null;
          record.completedTurns??=new Map();record.completedTurns.set(p.turn?.id,p.turn?.status);if(record.completedTurns.size>16)record.completedTurns.delete(record.completedTurns.keys().next().value);record.lastCompletedTurnId=p.turn?.id??null;record.lastTurnStatus=p.turn?.status??null;record.compensationTurnPending=false;record.lastCompletedAt=timestampMs(p.turn?.completedAt)??Date.now();if(record.compactionWait){p.turn?.error||['failed','interrupted'].includes(p.turn?.status)?record.compactionWait.reject(new Error(p.turn?.error?.message||'原生压缩未完成')):record.compactionWait.resolve();}if(record.automaticTask&&record.automaticTask.turnId===p.turn.id){record.automaticTask.status=p.turn.error||p.turn.status==='failed'?'error':p.turn.status==='interrupted'?'interrupted':'completed';record.automaticTask.error=p.turn.error?.message??null;record.automaticTask.errorConfirmed=true;record.automaticTask.errorCode=p.turn.error?.codexErrorInfo==='usageLimitExceeded'||p.turn.error?.code==='usageLimitExceeded'?'usageLimitExceeded':null;}record.status='idle';record.turnId=p.turn.id;this.notify(record);this.pressureRecovery.finish(record,p.turn);this.scheduleCompensatedCompaction(record);this.schedule(record);}
        if(m.method==='thread/name/updated'){record.name=p.name;this.notify(record);}
      }
    }
    this.writeFrontend(line);
  }
  reportBlocked(id,native=false){
    const r=this.records.get(id);
    if(!r||r.ephemeral||r.canAcceptDirectInput===false)return;
    // A rejected turn never gets its own id. Bind to the preceding local turn.
    const anchor=r.turnId||r.snapshot?.thread?.turns?.at(-1)?.id||'no-previous-turn';
    this.notify(r,{blockedSend:{anchor,native}});
  }
  rejectedInputNote(threadId,input){
    try{
      const record=this.records.get(threadId);
      if(!record||record.ephemeral||record.canAcceptDirectInput===false)return '';
      return this.saveRejectedInput?.(threadId,input)??'';
    }catch{return '';}
  }
  rejectTurn(message,text){
    if(message.id==null)return;
    const recovery=message.method==='turn/start'?this.rejectedInputNote(message.params?.threadId,message.params?.input):'';
    this.writeFrontend(JSON.stringify({id:message.id,error:{code:-32000,message:`Context Control: ${text}${recovery?'\n'+recovery:''}`}}));
  }
  async guardTurn(record,message,line,incoming,reserve,cap){
    record.locked=true;record.phase='compacting';record.message='接近上下文上限，正在先压缩历史。';this.notify(record);
    const generation=record.usageGeneration??0;let timer;
    const completed=new Promise((resolve,reject)=>{timer=setTimeout(()=>reject(new Error('原生压缩等待超时，已保留新输入未发送。')),120000);record.compactionWait={resolve,reject,source:'manager_input_guard'};});
    completed.catch(()=>{});
    let ready=false;
    try{
      await this.rpc('thread/compact/start',{threadId:record.id});await completed;
      if((record.usageGeneration??0)<=generation)throw new Error('压缩后尚无用量记录，已暂停发送新输入。');
      if((record.lastUsage?.totalTokens??cap)+incoming+reserve>=cap)throw new Error('压缩后剩余空间仍不足，请减少新输入或开启新聊天。');
      ready=true;record.phase='awaiting_runtime_confirmation';record.message='压缩完成，继续提交新输入。';
    }catch(error){record.phase='error';record.message=error.message;this.rejectTurn(message,error.message);}
    finally{clearTimeout(timer);record.compactionWait=null;record.locked=false;this.notify(record);}
    if(ready)this.fromClient(line,null,true);
    const queued=record.queue.splice(0);record.queueBytes=0;for(const pending of queued)this.fromClient(pending);
  }
  publicRecord(record){return {loadedCompactionThreshold:loadedThreshold(record),...pick(record,['id','name','cwd','model','status','ephemeral','canAcceptDirectInput','observedWindow','expectedWindow','configuredWindow','lastUsage','freshUsage','usageObservedAt','usageInvalidatedAt','usageFresh','phase','message','turnId','revision','forkedFromId','forkPolicy','newChatPolicy','newChatBudgetPending','threadSource','lastStartedAt','lastCompletedAt','automaticTask','compensation','appliedBudget','lastTurnStatus','usageLimitTurnId','contextEpoch','lastCompletedTurnId','inputEpoch']),effort:inheritedTaskEffort(record)};}
  prepareAccountSwitch(){
    if(this.accountTransition)throw Error('账号切换正在进行，请稍后重试');
    if(this.internal.size||this.external.size||[...this.records.values()].some(r=>r.status!=='idle'||r.locked||r.initializing||['starting','running'].includes(r.automaticTask?.status)))throw Error('等待所有聊天空闲后再自动切换账号');
    this.accountTransition=true;return {ok:true};
  }
  releaseAccountSwitch(){this.accountTransition=false;return {ok:true};}
  async prepareAutomatic(id){
    if(this.accountTransition)throw Error('账号切换正在进行，请稍后重试');
    if(this.records.has(id)&&this.records.get(id).status!=='notLoaded'){await this.notify(this.records.get(id));return {ok:true};}
    const resolved=await this.resolveFork(id),policy=resolved?.policy?.enabled?(this.contextCeiling?migrateCeilingPolicy(resolved.policy,resolved.model):policyForModel(resolved.policy,resolved.model)):null;
    let config=policy?{model_context_window:policy.window,model_auto_compact_token_limit:policy.compact}:undefined;
    if(this.contextCeiling)config=ceilingConfig(config);
    const result=await this.rpc('thread/resume',{threadId:id,...(config?{config}:{})});
    if(result.thread?.id!==id)throw Error('后台加载返回了不同的聊天');
    const t=result.thread;if(t.ephemeral||t.canAcceptDirectInput===false||t.threadSource&&t.threadSource!=='user')throw Error('聊天不支持直接输入');
    const r=this.record(id);Object.assign(r,pick(t,['name','cwd','model','ephemeral','canAcceptDirectInput','threadSource']));r.seed=pick(result,resumeFields);r.seed.cwd??=t.cwd;r.model=result.model??t.model;r.status=activityStatus(t.status)??'idle';r.snapshot=result;
    const active=t.turns?.findLast(turn=>['inProgress','in_progress'].includes(turn.status));if(active)r.turnId=active.id;
    if(policy){Object.assign(r,{policy,policyVersion:policy.revision,appliedRevision:policy.revision,revision:policy.revision,configuredWindow:policy.window,phase:'awaiting_runtime_confirmation',modelInfo:resolved.model,expectedWindow:Math.floor(policy.window*(policy.effectivePercent??resolved.model?.effective_context_window_percent??95)/100)});}
    if(policy){r.seed.config=config;this.rememberAppliedBudget(r,policy,resolved.model);}
    await this.notify(r);this.schedule(r);return {ok:true};
  }
  async interruptSelected({id,turnId}){
    const r=this.records.get(id);
    if(!turnId||r?.turnId!==turnId||!['active','inProgress'].includes(r.status)||this.accountTransition)throw Error('聊天轮次已变化，请刷新后重试');
    this.pressureRecovery.cancel(r);
    await this.rpc('turn/interrupt',{threadId:id,turnId});
    return {ok:true};
  }
  async continuationAnchor({id}){
    const {thread}=await this.rpc('thread/read',{threadId:id,includeTurns:true});
    if(thread?.id!==id||thread.ephemeral||thread.canAcceptDirectInput===false||!Array.isArray(thread.turns))throw Error('聊天不支持直接输入');
    return thread.turns.at(-1)?.id||'no-previous-turn';
  }
  async continueInterrupted({id,turnId,executionId,usageLimit=false,added=false}){
    await this.prepareAutomatic(id);
    const r=this.records.get(id);
    if(!r||r.status!=='idle'||r.locked||r.initializing||['starting','running'].includes(r.automaticTask?.status))throw Error('请等待聊天空闲');
    const epoch=r.inputEpoch;
    const {thread}=await this.rpc('thread/read',{threadId:id,includeTurns:true});
    const latest=thread?.turns?.at(-1);
    const matches=added
      ? (latest?latest.id===turnId&&['completed','failed','interrupted'].includes(latest.status):thread?.turns?.length===0&&turnId==='no-previous-turn')
      : latest?.id===turnId&&latest.status===(usageLimit?'failed':'interrupted');
    if(thread?.id!==id||!matches||r.inputEpoch!==epoch||
       r.turnId&&r.turnId!==turnId)throw Error('聊天已有新进度，请打开原聊天核对');
    return this.startAutomatic(id,{executionId,taskId:executionId,resumeFrom:{turnId,epoch},
      prompt:'继续'});
  }
  async prepareAutomaticContext(id,task){
    const r=this.records.get(id),generation=r.usageGeneration??0;
    r.automaticTask={executionId:task.executionId,taskId:task.taskId,status:'starting',preparingContext:true};await this.notify(r);
    try{await this.compact(id,(success,error)=>{void (async()=>{
      if(r.automaticTask?.executionId!==task.executionId||r.automaticTask.status!=='starting')return;
      try{if(!success)throw error||Error('原生压缩失败');if((r.usageGeneration??0)<=generation)throw Error('压缩后尚无用量记录，已暂停发送新输入。');await this.startAutomatic(id,task,true);}
      catch(failure){if(r.automaticTask?.executionId===task.executionId){r.automaticTask.status='error';r.automaticTask.error=failure.message;r.automaticTask.errorConfirmed=true;await this.notify(r);}}
    })();},{source:'manager_queue_guard'});return r.automaticTask;}
    catch(error){r.automaticTask.status='error';r.automaticTask.error=error.message;await this.notify(r);throw error;}
  }
  checkScheduledTask(r,task){
    if(task.resumeFrom&&(r.inputEpoch!==task.resumeFrom.epoch||r.turnId&&r.turnId!==task.resumeFrom.turnId||
       r.status!=='idle'||this.accountTransition||this.reserveBlocked(r.id)))throw Error('额度或聊天状态已变化，请检查后重试');
    const s=task.schedule;if(!s)return;
    if(r.policy?.enabled!==false&&r.policy&&r.appliedRevision!==r.policy.revision)throw Object.assign(Error('Scheduled budget is not loaded.'),{code:'SCHEDULE_CHANGED'});
    if(s.compactionOperationId&&!r.completedContextOps?.has(s.compactionOperationId))throw Object.assign(Error('Scheduled compaction completion is unverified.'),{code:'SCHEDULE_CHANGED'});
    if(r.model!==s.model||(r.inputEpoch??0)!==s.inputEpoch||(r.contextEpoch??0)!==s.contextEpoch||(r.policy?.revision??0)!==s.policyRevision||r.completedTurns?.get(s.sourceTurnId)!=='completed')throw Object.assign(Error('Scheduled handoff changed before submission.'),{code:'SCHEDULE_CHANGED'});
  }
  async startAutomatic(id,task,contextPrepared=false){
    if(this.accountTransition)throw Error('账号切换正在进行，请稍后重试');
    const r=this.records.get(id);if(!r||r.ephemeral||r.canAcceptDirectInput===false)throw Error('聊天不支持直接输入');
    if(r.automaticTask?.executionId===task.executionId&&!contextPrepared)return r.automaticTask;
    this.checkScheduledTask(r,task);
    if(task.adoptTurnId){if(r.status!=='active'||r.turnId!==task.adoptTurnId)throw Error('当前轮次已经变化');r.automaticTask={executionId:task.executionId,taskId:task.taskId,turnId:r.turnId,status:'running'};await this.notify(r);return r.automaticTask;}
    if(r.status!=='idle'||r.locked||r.initializing||[...this.external.values()].some(p=>p.threadId===id&&p.method==='turn/start'))throw Error('请等待聊天空闲');
    if(typeof task.prompt!=='string'||!task.prompt.trim()||task.prompt.length>16000)throw Error('任务提示词无效');
    const settings=normalizeTaskSettings(task.settings);
    const command=taskCommand(task.prompt);
    if(command){
      if(settings.attachments.length)throw Error('压缩指令不需要附件，请将附件放到下一项任务');
      r.automaticTask={executionId:task.executionId,taskId:task.taskId,command:'compact',status:'starting'};await this.notify(r);
      try{await this.compact(id,(success,error)=>{if(r.automaticTask?.executionId!==task.executionId)return;r.automaticTask.status=success?'completed':'error';r.automaticTask.error=error?.message??null;void this.notify(r);},{source:'manager_queue_command'});if(r.automaticTask.status==='starting')r.automaticTask.status='running';await this.notify(r);return r.automaticTask;}
      catch(error){r.automaticTask.status='error';r.automaticTask.error=error.message;await this.notify(r);throw error;}
    }
    if(r.policy&&r.appliedRevision!==r.policy.revision){
      if(this.sameRuntimeBudget(r,r.policy)){r.appliedRevision=r.policy.revision;r.revision=r.policy.revision;}
      else await this.apply(r);
      if(r.phase==='needs_compaction'&&!contextPrepared){if(task.resumeFrom)throw Error('请先压缩原聊天');if(task.schedule)throw Error('Scheduled continuation requires another context decision.');return this.prepareAutomaticContext(id,task);}
      // A fresh usage record can only arrive after the next turn. Like a manual
      // turn, allow that observation under the runtime's current configuration;
      // do not shrink/reload history without preflight or mark the task failed.
      if(r.policy&&r.appliedRevision!==r.policy.revision&&r.phase!=='needs_observation')throw Error(r.message||'请先完成上下文预算应用');
      if(r.status!=='idle'||r.locked||r.initializing)throw Error('请等待聊天空闲');
    }
    for(const file of settings.attachments){try{if(!fs.statSync(file.path).isFile())throw Error();}catch{throw Error('附件不存在或无法读取：'+file.name);}}
    let selectedModel=settings.model||r.model,selectedEffort=settings.effort||(!settings.model||settings.model===r.model?inheritedTaskEffort(r):'medium');
    if(settings.model||settings.effort||settings.attachments.some(f=>f.kind==='image')){
      let cursor=null,catalogModel;
      for(let page=0;page<20;page++){const result=await this.rpc('model/list',{limit:100,includeHidden:false,...(cursor?{cursor}:{})});catalogModel=result.data?.find(m=>m.model===selectedModel||m.id===selectedModel);if(catalogModel||!result.nextCursor)break;cursor=result.nextCursor;}
      if(!catalogModel)throw Error('所选模型当前不可用，请重新选择');
      if(selectedEffort&&!catalogModel.supportedReasoningEfforts?.some(e=>e.reasoningEffort===selectedEffort)){if(settings.effort)throw Error('所选模型不支持此思考程度');selectedEffort=catalogModel.defaultReasoningEffort||catalogModel.supportedReasoningEfforts?.[0]?.reasoningEffort||'';}
      if(settings.attachments.some(f=>f.kind==='image')&&catalogModel.inputModalities&&!catalogModel.inputModalities.includes('image'))throw Error('所选模型不支持图片输入');
    }
    // Catalog reads are asynchronous; recheck turn ownership before submitting.
    if(r.status!=='idle'||r.locked||r.initializing||[...this.external.values()].some(p=>p.threadId===id&&p.method==='turn/start'))throw Error('请等待聊天空闲');
    const input=taskInput(task.prompt,settings),params={...pick(r.seed,stickyFields),...r.sticky,threadId:id,input};
    if(settings.approval!=='inherit'){
      params.permissions=null;
      params.approvalPolicy=settings.approval==='full'?'never':'on-request';
      params.approvalsReviewer=settings.approval==='auto'?'auto_review':'user';
      params.sandboxPolicy=settings.approval==='full'?{type:'dangerFullAccess'}:{type:'workspaceWrite',networkAccess:false};
    }
    if(settings.model)params.model=selectedModel;
    if(selectedEffort)params.effort=selectedEffort;
    if(params.collaborationMode&&(settings.model||selectedEffort))params.collaborationMode={...params.collaborationMode,settings:{...params.collaborationMode.settings,...(settings.model?{model:selectedModel}:{}),...(selectedEffort?{reasoning_effort:selectedEffort}:{})}};
    r.automaticTask={executionId:task.executionId,taskId:task.taskId,status:'starting',...(task.schedule?{scheduleId:task.schedule.id,submitted:false}:{})};await this.notify(r);let turnSubmitted=false;
    try{
      if(this.resolveCompensation&&r.policy){r.locked=true;try{await this.syncCompensation(r,selectedModel);}finally{r.locked=false;}}
      if(this.contextCeiling||r.compensation?.enabled){const policy=this.turnPolicy(r);const logical=this.turnWindow(r,policy);const incoming=incomingTokens(input),cap=Math.min(logical??r.expectedWindow??r.observedWindow??MAX_CONTEXT_INPUT,this.contextCeiling?MAX_CONTEXT_INPUT:Number.MAX_SAFE_INTEGER),reserve=Math.max(policy?.reserve??MIN_CONTEXT_RESERVE,MIN_CONTEXT_RESERVE);if(incoming==null||incoming+reserve>=cap)throw Error('新输入本身已接近上下文上限，请拆分输入。');if(!(task.schedule?.compactionOperationId&&r.usageFresh===false)&&this.turnUsage(r)+incoming+reserve>=Math.min(cap,(policy?.compact??MAX_CONTEXT_COMPACT)+reserve)){if(task.resumeFrom)throw Error('请先压缩原聊天');if(task.schedule)throw Error('Scheduled continuation requires another context decision.');if(!contextPrepared)return this.prepareAutomaticContext(id,task);throw Error('压缩后上下文仍接近上限，已暂停任务');}}
      this.checkScheduledTask(r,task);if(task.schedule){if(r.automaticTask.status!=='starting'||r.status!=='idle'||[...this.external.values()].some(p=>p.threadId===id&&p.method==='turn/start'))throw Object.assign(Error('Scheduled handoff changed before submission.'),{code:'SCHEDULE_CHANGED'});params.turnTrigger='context_manager_schedule';params.parentTurnId=task.schedule.sourceTurnId;r.automaticTask.submitted=true;this.notify(r);}
      r.inputEpoch=(r.inputEpoch??0)+1;turnSubmitted=true;r.initialTurnWithoutHistory=false;const result=await this.rpc('turn/start',params);if(!result?.turn?.id)throw Error('运行时未返回任务轮次');Object.assign(r.sticky,pick(params,stickyFields));if(settings.model){r.model=selectedModel;r.modelInfo=null;r.usageFresh=false;}if(['starting','running'].includes(r.automaticTask.status)){r.automaticTask.turnId=result.turn.id;r.automaticTask.status=result.turn.status==='completed'?'completed':'running';r.status=r.automaticTask.status==='completed'?'idle':'active';r.turnId=result.turn.id;}await this.notify(r);return r.automaticTask;}
    catch(error){if(turnSubmitted&&!error.confirmed&&r.automaticTask.turnId&&r.status==='active')throw error;r.automaticTask.status='error';r.automaticTask.error=error.message;r.automaticTask.errorConfirmed=!turnSubmitted||error.confirmed===true;r.automaticTask.errorCode=error.errorCode??null;await this.notify(r);throw error;}
    finally{const queued=r.queue.splice(0);r.queueBytes=0;for(const line of queued)this.fromClient(line);}
  }
  async interruptCurrentTurns(expectedTurns,reserveOnly=false){
    const active=[...this.records.values()].filter(r=>['active','inProgress'].includes(r.status)&&(!reserveOnly||this.reserveBlocked(r.id)));
    if(expectedTurns!=null&&expectedTurns!==JSON.stringify(active.map(r=>[r.id,r.turnId]).sort())){
      return {targeted:0,failed:active.length};
    }
    const targets=active.filter(r=>r.turnId).map(r=>({id:r.id,turnId:r.turnId}));
    const results=await Promise.allSettled(targets.map(async target=>{
      const current=this.records.get(target.id);
      if(!['active','inProgress'].includes(current?.status)||current.turnId!==target.turnId)return;
      this.pressureRecovery.cancel(current);
      await this.rpc('turn/interrupt',{threadId:target.id,turnId:target.turnId});
    }));
    return {targeted:active.length,failed:active.length-targets.length+results.filter(r=>r.status==='rejected').length};
  }
  async interruptAutomatic(id,executionId){const r=this.records.get(id),task=r?.automaticTask;
    if(task?.executionId===executionId&&task.preparingContext&&task.status==='starting'){task.status='interrupted';if(r.status==='active'&&r.turnId)await this.rpc('turn/interrupt',{threadId:id,turnId:r.turnId});await this.notify(r);return {ok:true};}
    if(task?.executionId!==executionId||task.status!=='running'||r.status!=='active'||r.turnId!==task.turnId)throw Error('队列轮次已变化，未中断其他任务');await this.rpc('turn/interrupt',{threadId:id,turnId:task.turnId});return {ok:true};}
  notify(record,event={}){
    return Promise.resolve(this.publish({...this.publicRecord(record),...event})).then(reply=>{
      const hadModel=Number.isSafeInteger(record.modelInfo?.max_context_window)&&Number.isInteger(record.modelInfo?.effective_context_window_percent);
      if(reply?.model?.slug===record.model)record.modelInfo=reply.model;
      if(!hadModel&&record.phase==='metadata_missing'&&Number.isSafeInteger(record.modelInfo?.max_context_window)&&Number.isInteger(record.modelInfo?.effective_context_window_percent))this.schedule(record);
      if(record.appliedBudget?.model===record.model&&record.appliedBudget.effectivePercent==null&&reply?.model?.slug===record.model)record.appliedBudget.effectivePercent=reply.model.effective_context_window_percent;
      if(reply?.policy&&reply.policy.revision>(record.policyVersion||0)){
        if(reply.policy.enabled)this.setPolicy(record.id,reply.policy,reply.model);
        else this.clearPolicy(record.id,reply.policy.revision);
      }
    }).catch(()=>{});
  }
  listPickerModels(){
    return listPickerModels(this.rpc.bind(this));
  }
  rpc(method,params,timeout=20000){
    if(method==='turn/start'&&this.reserveBlocked(params?.threadId))return Promise.reject(Error(reserveMessage));
    const id=this.prefix+(++this.sequence);
    return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{this.internal.delete(key(id));reject(new Error(`${method} 超时`));},timeout);this.internal.set(key(id),{resolve,reject,timer});this.writeBackend(JSON.stringify({id,method,params}));});
  }
  sameRuntimeBudget(record,policy){
    const config=record.seed?.config;
    return record.appliedRevision!=null&&record.configuredWindow===policy.window&&config?.model_context_window===policy.window&&config?.model_auto_compact_token_limit===policy.compact;
  }
  setPolicy(id,policy,model){
    const r=this.records.get(id);if(!r)throw new Error('此连接尚未加载聊天');
    if(policy.revision<(r.policyVersion||0)||(policy.revision===r.policyVersion&&!r.policy))return {ignored:true};
    if(policy.revision===r.policyVersion){if(model)r.modelInfo=model;this.schedule(r);return {queued:r.appliedRevision!==policy.revision};}
    r.policy=policy;r.policyVersion=policy.revision;if(model)r.modelInfo=model;
    if(this.sameRuntimeBudget(r,policy)){
      r.appliedRevision=policy.revision;r.revision=policy.revision;r.phase='awaiting_runtime_confirmation';r.message='预算配置未变，等待下一轮实际窗口读回。';this.notify(r);return {queued:false};
    }
    const plan=preflight(r,policy,r.modelInfo);
    r.phase=r.locked?'reloading':plan.allowed?'queued':plan.code;
    r.message=r.locked?'已收到最新预算；正在完成重新加载。':plan.allowed?'等待轮次结束与预检。':plan.message;
    this.notify(r);this.schedule(r);return {queued:true};
  }
  clearPolicy(id,revision){const r=this.records.get(id);if(r){const next=revision??(r.policyVersion||0)+1;if(next<(r.policyVersion||0))return {ignored:true};r.policyVersion=next;r.policy=null;r.phase='saved';r.message='已停止自动应用；当前窗口保持现值。';this.notify(r);}return {ok:true};}
  schedule(record){if(record.locked||!record.policy||record.appliedRevision===record.policy.revision||record.status!=='idle')return;queueMicrotask(()=>this.apply(record).catch(()=>{}));}
  scheduleCompensatedCompaction(record){
    // Compensation changes a local counter only. Independently compact once a
    // completed response reaches the saved real threshold, even when the
    // upstream server already included reasoning in its count.
    const needed=()=>{
      const compact=loadedThreshold(record);
      return record.compensation?.enabled&&(this.resolveCompensation?.isEnabled?.()??true)&&record.policy?.enabled&&
        record.status==='idle'&&!record.locked&&record.usageFresh===true&&Number.isSafeInteger(compact)&&
        Number.isSafeInteger(record.lastUsage?.totalTokens)&&record.lastUsage.totalTokens>=compact;
    };
    if(!needed() || record.protectedUsageGeneration===record.usageGeneration)return;
    queueMicrotask(()=>{
      if(!needed() || record.protectedUsageGeneration===record.usageGeneration)return;
      record.protectedUsageGeneration=record.usageGeneration;
      this.compact(record.id,undefined,{source:'manager_accounting'}).catch(error=>{record.phase='error';record.message=error.message;this.notify(record);});
    });
  }
  async compactTracked(request){
    const r=this.records.get(request.id);
    if(!r||r.status!=='idle'||(r.turnId??null)!==request.turnId||r.model!==request.model||(r.policy?.revision??r.policyVersion??0)!==request.revision||(r.contextEpoch??0)!==request.contextEpoch||(request.inputEpoch!=null&&(r.inputEpoch??0)!==request.inputEpoch)||[...this.external.values()].some(p=>p.threadId===request.id&&blockedMethods.has(p.method)))
      throw Object.assign(Error('Chat changed before compaction could start.'),{code:'CHAT_STATE_CHANGED'});
    const report=patch=>Promise.resolve(this.onContextOperation?.({id:request.id,operationId:request.operationId,...patch})).catch(()=>{});
    return this.compact(request.id,(success,error)=>{if(success){r.completedContextOps??=new Set();r.completedContextOps.add(request.operationId);if(r.completedContextOps.size>16)r.completedContextOps.delete(r.completedContextOps.values().next().value);r.freshUsage=false;r.usageFresh=false;this.notify(r);}void report({state:success?'completed':/超时|退出/.test(error?.message??'')?'outcome_unknown':'failed',reason:error?.message??null});},{source:'manager_cli',operationId:request.operationId});
  }
  async compact(id,onFinished,{source='manager_button',operationId}={}){
    if(this.accountTransition)throw Error('账号切换正在进行，请稍后重试');
    const r=this.records.get(id);
    if(!r||r.status!=='idle'||r.locked||r.initializing||r.ephemeral||r.canAcceptDirectInput===false||[...this.external.values()].some(p=>p.threadId===id&&['turn/start','thread/compact/start'].includes(p.method)))throw new Error('请等待当前轮次结束后再压缩');
    r.locked=true;r.freshUsage=false;r.usageFresh=false;r.phase='compacting';r.message=['manager_accounting','manager_queue_guard'].includes(source)?'实际用量达到阈值，正在原生压缩':'正在手动压缩上下文';this.notify(r);
    let timer;
    const completed=new Promise((resolve,reject)=>{timer=setTimeout(()=>reject(new Error('手动压缩等待超时，请刷新聊天状态后重试')),120000);timer.unref?.();r.compactionWait={resolve,reject,source,operationId};});
    completed.catch(()=>{});
    const finish=async()=>{
      let success=false,failure=null;
      try{await completed;success=true;r.phase='needs_observation';r.message='已请求原生压缩；完成后请等待下一轮用量记录。';}
      catch(error){failure=error;r.phase='error';r.message=error.message;}
      finally{clearTimeout(timer);r.compactionWait=null;r.locked=false;this.notify(r);}
      onFinished?.(success,failure);
      const queued=r.queue.splice(0);r.queueBytes=0;
      for(const line of queued){if(success)this.fromClient(line);else{try{this.rejectTurn(JSON.parse(line),r.message);}catch{}}}
      if(success)this.schedule(r);
    };
    const finished=finish();
    try{await this.rpc('thread/compact/start',{threadId:id});}
    catch(error){r.compactionWait?.reject(error);await finished;throw error;}
    return {started:true,message:'已请求原生压缩；完成后请等待下一轮用量记录。'};
  }
  async apply(record){
    if(this.accountTransition)return;
    if(record.locked||!record.policy||record.appliedRevision===record.policy.revision||record.status!=='idle'||[...this.external.values()].some(p=>p.threadId===record.id&&p.method==='turn/start'))return;
    record.usageFresh??=record.freshUsage;
    record.locked=true;
    try{
      while(record.policy&&record.appliedRevision!==record.policy.revision){
        const policy={...record.policy};
        let plan=preflight(record,policy,record.modelInfo);
        if(plan.code==='needs_observation'&&this.resolveUsage){
          const generation=record.usageGeneration??0,model=record.model;
          try{
            const local=await this.resolveUsage(record.id);
            if(local?.known&&local.model===model&&record.model===model&&(record.usageGeneration??0)===generation&&record.status==='idle'){
              record.lastUsage=local.lastUsage;record.usageFresh=true;
              plan=preflight(record,policy,record.modelInfo);
            }
          }catch(error){record.localUsageError=error.message;}
          if(record.policy?.revision!==policy.revision)continue;
        }
        if(!plan.allowed){record.phase=plan.code;record.message=plan.message;break;}
        record.phase='reloading';record.message='正在重新加载当前聊天。';this.notify(record);
        if(!await this.reload(record,policy,plan)&&!(record.phase==='needs_observation'&&record.policy?.revision!==policy.revision))break;
      }
      if(!record.policy){record.phase='saved';record.message='已停止自动应用；当前窗口保持现值。';}
    }finally{
      record.locked=false;this.notify(record);
      const queued=record.queue.splice(0);record.queueBytes=0;for(const line of queued)this.fromClient(line);
    }
  }
  async reload(record,policy,plan,preparedBudget=null){
    let detached=false,originalParams;
    try {
      const budget=preparedBudget??await this.runtimeBudget(record,policy);
      if(budget.historyPending){
        record.compensationHistoryPending=true;
        record.phase='needs_observation';
        record.message='等待上一轮历史写入，暂缓应用新预算；可以用当前窗口继续发送。';
        return false;
      }
      const before=await this.rpc('thread/resume',{threadId:record.id,excludeTurns:true});
      if(activityStatus(before.thread.status)!=='idle'||record.status!=='idle'||before.thread.canAcceptDirectInput===false||before.thread.ephemeral)throw new Error('聊天状态已改变，请稍后重试');
      const resume={...pick(record.seed,resumeFields),threadId:record.id,excludeTurns:true,config:{...record.seed.config}};
      for(const k of ['model','modelProvider','cwd','approvalPolicy','approvalsReviewer','serviceTier','runtimeWorkspaceRoots'])if(Object.hasOwn(before,k))resume[k]=before[k];
      const mode={readOnly:'read-only',workspaceWrite:'workspace-write',dangerFullAccess:'danger-full-access'}[before.sandbox?.type];
      if(before.activePermissionProfile?.id){resume.permissions=before.activePermissionProfile.id;delete resume.sandbox;}
      else if(mode){resume.sandbox=mode;delete resume.permissions;}
      else throw new Error('当前沙盒策略无法无损恢复，已取消调整');
      originalParams=structuredClone(resume);
      Object.assign(resume.config,{model_context_window:policy.window,model_auto_compact_token_limit:policy.compact,model_auto_compact_token_limit_scope:'total'});
      if(this.contextCeiling)resume.config=ceilingConfig(resume.config);
      Object.assign(resume.config,{model_context_window:budget.window,model_auto_compact_token_limit:budget.compact});
      await this.rpc('thread/unsubscribe',{threadId:record.id});detached=true;
      const after=await this.rpc('thread/resume',resume);
      const restore={threadId:record.id,effort:before.reasoningEffort??null,disabledPluginIds:before.disabledPluginIds||[],...pick(record.sticky,['summary'])};
      if(before.collaborationMode)restore.collaborationMode=before.collaborationMode;
      if(!resume.permissions)restore.sandboxPolicy=before.sandbox;
      await this.rpc('thread/settings/update',restore);
      if(after.model!==before.model||after.modelProvider!==before.modelProvider)throw new Error('模型或提供方发生意外变化，已停止确认');
      record.seed={...record.seed,...resume};record.snapshot=after;record.appliedRevision=policy.revision;record.revision=policy.revision;
      record.configuredWindow=policy.window;record.expectedWindow=budget.details.runtimeWindow??plan.expectedWindow;record.compensation=budget.details;record.compensationKey=this.budgetKey(policy,budget);record.compensationHistoryPending=false;record.freshUsage=false;
      this.rememberAppliedBudget(record,{...policy,window:budget.window,compact:budget.compact},record.modelInfo,policy);
      record.phase='awaiting_runtime_confirmation';record.message='预算已加载，等待下一次正常请求读回确认。';
      return true;
    }catch(error){
      if(detached&&originalParams){try{await this.rpc('thread/resume',originalParams);}catch{}}
      record.phase='error';record.message=error.message;
      return false;
    }
  }
}
