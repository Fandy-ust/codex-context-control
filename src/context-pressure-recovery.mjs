export const RECOVERY_PROMPT='Resume the unfinished user request from this same chat. Use the retained history and any existing checkpoint or workspace changes. Briefly recover the goal, completed work and next step, then continue from there. Keep the next read or tool result small. Avoid repeating completed actions. If the work is complete, deliver the result.';

const toolItems=new Set(['commandexecution','filechange','mcptoolcall','dynamictoolcall','collabagenttoolcall','websearch','imagegeneration','toolsearch','repltoolcall']);
const minimumRoom=2048;

export function loadedThreshold(record){
  const runtime=record.appliedBudget,policy=record.loadedLogicalPolicy;
  if(!policy||!runtime||runtime.model!==record.model||!Number.isInteger(runtime.effectivePercent)||
     record.observedWindow!==Math.floor(runtime.window*runtime.effectivePercent/100))return null;
  return Math.min(policy.compact,Math.floor(policy.window*.9),Math.floor(policy.window*runtime.effectivePercent/100));
}

export function createPressureRecovery({rpc,authorize,report,canRun=()=>true,now=Date.now,graceMs=10000}){
  function audit(record,guard,state){Promise.resolve(report?.({id:record.id,turnId:guard.turnId,state,used:guard.used,compact:guard.compact})).catch(()=>{});}
  function clearTimer(guard){clearTimeout(guard.timer);guard.timer=null;}
  function cancel(record){
    if(record.pressureRecovery)clearTimer(record.pressureRecovery);
    record.pressureRecovery=null;
  }
  function begin(record,turnId,direct){
    cancel(record);
    if(!authorize||!direct||record.ephemeral||record.canAcceptDirectInput===false||!record.policy?.enabled)return;
    record.pressureRecovery={turnId,model:record.model,revision:record.appliedRevision,policyRevision:record.policy.revision,inputEpoch:record.inputEpoch,contextEpoch:record.contextEpoch,tools:new Set(),activity:0};
  }
  function valid(record,guard,status){
    return record.pressureRecovery===guard&&record.status===status&&record.turnId===guard.turnId&&
      record.model===guard.model&&record.appliedRevision===guard.revision&&record.policy?.enabled&&
      record.policy.revision===guard.policyRevision&&record.inputEpoch===guard.inputEpoch&&
      record.contextEpoch===guard.contextEpoch&&!record.locked&&!record.initializing&&
      !['starting','running'].includes(record.automaticTask?.status)&&canRun(record);
  }
  function hasRoom(record,guard){
    return loadedThreshold(record)===guard.compact&&guard.compact-record.lastUsage?.totalTokens>=minimumRoom;
  }
  async function resume(record,guard){
    if(!guard.acknowledged||!guard.interrupted||guard.resuming)return;
    guard.resuming=true;
    clearTimer(guard);
    try{
      if(!valid(record,guard,'idle')||guard.activity!==guard.activityAt90||!hasRoom(record,guard)){audit(record,guard,'continuation_cancelled');return;}
      const permission=await authorize({id:record.id,turnId:guard.turnId,stage:'resume'});
      if(permission?.allowed!==true||permission.accountScope!==guard.accountScope||!valid(record,guard,'idle')||!hasRoom(record,guard)){
        audit(record,guard,'continuation_cancelled');return;
      }
      // Retire the guard before submitting. The follow-up is not eligible for a
      // second automatic interruption, even if the delivery receipt is lost.
      cancel(record);
      const result=await rpc('turn/start',{threadId:record.id,input:[{type:'text',text:RECOVERY_PROMPT}]},record);
      audit(record,guard,result?.turn?.id?'resumed':'continuation_unconfirmed');
    }catch(error){audit(record,guard,error.confirmed?'continuation_rejected':'continuation_unconfirmed');}
    finally{if(record.pressureRecovery===guard)cancel(record);}
  }
  async function attempt(record,guard){
    guard.timer=null;
    if(!valid(record,guard,'active')||guard.attempted||guard.tools.size||guard.activity!==guard.activityAt90||
       now()-guard.sampleAt>30000||guard.used*100<guard.compact*95||!hasRoom(record,guard))return;
    guard.attempted=true;
    try{
      const permission=await authorize({id:record.id,turnId:guard.turnId,stage:'interrupt'});
      if(permission?.allowed!==true||typeof permission.accountScope!=='string'||!permission.accountScope){audit(record,guard,'protection_deferred');return;}
      if(!valid(record,guard,'active')||guard.tools.size||guard.activity!==guard.activityAt90||
         now()-guard.sampleAt>30000||guard.used*100<guard.compact*95||!hasRoom(record,guard))return;
      guard.accountScope=permission.accountScope;
      guard.requested=true;
      audit(record,guard,'interrupting');
      await rpc('turn/interrupt',{threadId:record.id,turnId:guard.turnId},record);
      if(record.pressureRecovery!==guard)return;
      guard.acknowledged=true;
      if(guard.interrupted){void resume(record,guard);return;}
      guard.timer=setTimeout(()=>{audit(record,guard,'interrupt_unconfirmed');cancel(record);},30000);
      guard.timer.unref();
    }catch(error){
      if(guard.requested)audit(record,guard,error.confirmed?'interrupt_rejected':'interrupt_unconfirmed');
      if(record.pressureRecovery===guard)cancel(record);
    }
  }
  function sample(record,turnId){
    const guard=record.pressureRecovery;
    if(!guard||guard.turnId!==turnId||guard.attempted||!valid(record,guard,'active'))return;
    const compact=loadedThreshold(record),used=record.lastUsage?.totalTokens;
    if(!Number.isSafeInteger(compact)||!Number.isSafeInteger(used)||compact<=0)return;
    guard.compact=compact;guard.used=used;guard.sampleAt=now();
    if(used*100>=compact*90&&guard.activityAt90==null)guard.activityAt90=guard.activity;
    if(used*100<compact*95||guard.tools.size||guard.activity!==guard.activityAt90||!hasRoom(record,guard)){clearTimer(guard);return;}
    if(guard.timer)return;
    guard.timer=setTimeout(()=>void attempt(record,guard),graceMs);
    guard.timer.unref();
  }
  function activity(record,turnId){
    const guard=record.pressureRecovery;
    if(!guard||(turnId&&guard.turnId!==turnId))return;
    guard.activity++;
    if(!guard.requested)clearTimer(guard);
  }
  function item(record,turnId,item,started){
    const guard=record.pressureRecovery;
    if(!guard||guard.turnId!==turnId)return;
    const kind=String(item?.type).toLowerCase().replaceAll('_','');
    if(kind==='contextcompaction'){cancel(record);return;}
    if(!toolItems.has(kind))return;
    if(started&&item.id)guard.tools.add(item.id);
    else guard.tools.delete(item.id);
    activity(record,turnId);
  }
  function finish(record,turn){
    const guard=record.pressureRecovery;
    if(!guard||guard.turnId!==turn?.id)return;
    if(!guard.requested||turn.status!=='interrupted'){cancel(record);return;}
    guard.interrupted=true;
    clearTimer(guard);
    audit(record,guard,'interrupted');
    void resume(record,guard);
  }
  return {begin,sample,activity,item,finish,cancel};
}
