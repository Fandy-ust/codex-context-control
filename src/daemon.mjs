import {accountAliases} from './analytics/response-account.mjs';
import {createCatalogCheck,refreshCatalog} from './codex-models.mjs';
import {createModelRestart} from './model-restart.mjs';
import {hotChatIds,HOT_CHAT_LIMIT} from './core/hot-chats.mjs';
import {CodexRestore} from './codex-restore.mjs';
import {CodexPowerProtection} from './codex-power-protection.mjs';
import {createInterruptedChats,recoveryTarget,quotaRecovered,blockedRecovery} from './interrupted-chats.mjs';
import {createQuotaReserve,createReserveLogin,reserveMessage} from './quota-reserve.mjs';
import {createPassiveQuotaStore} from './passive-quota-store.mjs';
import {sidebarQuotaState} from './quota-display.mjs';
import {createDesktopQuotaReader} from './desktop-quota-cache.mjs';
import {stopForCredits} from './credits-stop.mjs';
import {createCreditsProtection} from './credits-protection.mjs';
import {integrationLog} from './diagnostic-log.mjs';
import net from 'node:net';
import {createAccountSwitcher} from './account-switch.mjs';
import {createQueueAccountSwitch} from './queue-account-switch.mjs';
import {accountQuotaViews,localQuotaAccounts,quotaWithSavedSignIns} from './core/account-quota-link.mjs';
import {accountProcessBlocker,accountProcesses,automaticAccountProcesses,stopAccountProcesses,openAccountDesktop} from './account-processes.mjs';
import {codexLaunchEnvironment} from './windows-integration.mjs';
import {accountTaskBlockers} from './core/account-switch-blockers.mjs';
import {createQuotaActivation} from './quota-activation.mjs';
import {runQuotaProbe} from './quota-probe.mjs';
import {createRunningSpeedCache} from './running-speed.mjs';
import {runningThread} from './tray-state.mjs';
import {createTaskQueues} from './task-queues.mjs';
import {supportsTaskQueues,QUEUE_RUNTIME_RESTART} from './core/queue-runtime.mjs';
import {createQueueSleepInhibitor} from './queue-sleep.mjs';
import {createCompensationManager} from './compaction-compensation.mjs';
import {normalizeBudgetCommand} from './core/budget-command.mjs';
import {CONTROL_API_VERSION,controlOperation} from './contracts/control-api.mjs';
import {createQuotaManager} from './account-quota.mjs';
import {createQuotaAnalyticsService} from './quota-analytics-service.mjs';
import {COST_PERIODS,validCostRange} from './core/token-cost-calendar.mjs';
import {createCloudSync} from './cloud-sync.mjs';
import {version,buildId} from './version.mjs';
import {cleanupOldRuntimes} from './runtime-cleanup.mjs';
import os from 'node:os';
import {createUpdateManager} from './updates.mjs';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {defaultRoot,prepareEndpoint,secureEndpoint,windows} from './platform/index.mjs';
import {authenticateServer} from './ipc-auth.mjs';
import {L} from './localization.mjs';
import {Peer,request} from './ipc.mjs';
import {root,codexHome,socketPath,ensureRoot,atomicJSON,readJSON,ipcKey} from './paths.mjs';
import {compareThreadActivity,mergeActivity} from './thread-activity.mjs';
import {Store} from './store.mjs';
import {createModelPriceUpdater,costPricingMode,setCostPricingMode} from './model-prices.mjs';
import {normalizePolicy,preflight} from './policy.mjs';
import {savedBudget} from './budget.mjs';
import {ensureMenuBarEntry} from './menu-bar.mjs';
import {reconcileWindowConfirmation} from './confirmation.mjs';
import {inheritedForkPolicy} from './fork-budget.mjs';
import {transitionExtensionBudgets} from './extension-transition.mjs';
import {createContextExtensionManager} from './context-extension.mjs';
import {createHookTrustMonitor} from './hook-trust.mjs';
import {createContextReminders} from './context-reminders.mjs';
import {createRuntimeFixManager} from './runtime-fix.mjs';
import {ceilingModel,policyForModel,CONTEXT_CEILING_VERSION} from './context-ceiling.mjs';
import {initialNewChatDefaults,nativeNewChatDefaults,newChatDefaultLimits,clampNewChatDefaults,normalizeNewChatDefaults,policyForNewChat,persistedNewChatPolicy} from './new-chat-defaults.mjs';
import {createContextStatisticsService} from './context-statistics-service.mjs';
import {contextSnapshot,contextPreflight} from './core/context-snapshot.mjs';
import {speedReport} from './core/speed-report.mjs';
import {createContextOperations,contextError} from './context-operations.mjs';

export async function startDaemon() {
  const launchDesktop=()=>openAccountDesktop({environment:windows?codexLaunchEnvironment():process.env});
  ensureRoot();
  try {await request('ping');return null;}catch{}
  const lockFile=path.join(root,'service.lock');
  try {fs.writeFileSync(lockFile,JSON.stringify({pid:process.pid}),{flag:'wx',mode:0o600});}
  catch(error){
    if(error.code!=='EEXIST')throw error;
    let live=true;
    try {const owner=JSON.parse(fs.readFileSync(lockFile,'utf8'));try{process.kill(owner.pid,0);}catch(e){if(e.code==='ESRCH')live=false;}}
    catch{live=Date.now()-fs.statSync(lockFile).mtimeMs<5000;}
    if(live)return null;
    fs.unlinkSync(lockFile);fs.writeFileSync(lockFile,JSON.stringify({pid:process.pid}),{flag:'wx',mode:0o600});
  }
  process.once('exit',()=>{try{if(JSON.parse(fs.readFileSync(lockFile,'utf8')).pid===process.pid)fs.unlinkSync(lockFile);}catch{}});
  const powerProtection=new CodexPowerProtection({home:codexHome,directory:path.join(root,'power-protection','codex'),isRunning:()=>accountProcesses().length>0});
  const codexRestore=new CodexRestore({home:codexHome,directory:powerProtection.directory,isRunning:()=>accountProcesses().length>0,reopen:launchDesktop,close:()=>stopAccountProcesses(),prepareClose:()=>{taskQueues.command({action:'monitoring',enabled:false});quotaActivation.command({action:'cancel'});}});
  powerProtection.hold=()=>codexRestore.active;
  codexRestore.start();powerProtection.start();
  prepareEndpoint(socketPath);
  const store=new Store();await store.seedRecentMetadata();
  const refreshPrices=createModelPriceUpdater();
  let pricingMode=costPricingMode();
  let codexModelRefresh;
  function pickerModels(){
    const desktop=[...bridges.values()].filter(entry=>entry.modelListVersion===1);
    if(desktop.length===1&&desktop[0].pickerModels)return desktop[0].pickerModels;
    return [...(store.catalog?.values()??[])].filter(m=>m.visibility!=='hidden').map(m=>({id:m.slug,name:m.display_name||m.slug,efforts:(m.supported_reasoning_levels??[]).map(e=>e.effort),defaultEffort:m.default_reasoning_level??null}));
  }
  const checkModels=createCatalogCheck();
  async function refreshCodexModels(params){
    if(codexModelRefresh||accountTransition||codexRestore.active||queueAccountAuto.state().busy)throw Error('请稍后重试');
    codexModelRefresh=true;
    try{
      const result={};
      if(!Object.hasOwn(params,'token')){
        const models=await refreshCatalog();
        store.catalogStamp=null;
        store.model(null);
        for(const entry of bridges.values())if(entry.modelListVersion)entry.pickerModels=models;
        result.count=models.length;
        result.ids=models.map(model=>model.id);
      }
      if(params.confirmed!==true||Object.hasOwn(params,'token')&&(!params.token||typeof params.token!=='string'))return result;
      try{return {...result,...await restartModels(params.token)};}
      catch(error){
        integrationLog('model_restart.skipped',{message:error.message});
        return {...result,restart:'manual'};
      }
    }finally{codexModelRefresh=false;}
  }
  let modelPriceTimer;
  function checkMissingPrices(){
    const models=[...new Set(Object.values(store.data.threads).filter(t=>(t.usageFresh??t.freshUsage)&&typeof t.model==='string').map(t=>t.model))];
    Promise.resolve().then(()=>refreshPrices({automatic:true,models})).catch(error=>integrationLog('model-prices.auto_failed',{message:error.message}));
  }
  for(const t of Object.values(store.data.threads)){t.freshUsage=false;t.usageFresh=false;t.phase='disconnected';}
  store.save();
  const bridges=new Map();const owners=new Map();
  const operations=createContextOperations({load:()=>readJSON(path.join(root,'context-operations.json'),[]),save:values=>atomicJSON(path.join(root,'context-operations.json'),values)});
  const quotaAnalytics=createQuotaAnalyticsService();
  const passiveQuota=createPassiveQuotaStore({home:root});
  const quota=createQuotaManager({read:()=>passiveQuota.read(),home:root,isConnected:at=>[...bridges.values()].some(b=>b.quotaObservedAt===at),onObservation:async observation=>{
    const current=accountSwitcher.quotaProfiles().current;
    const account=observation.account;
    if(current?.email&&current.email.toLowerCase()===account?.email?.toLowerCase()){
      observation.account={...account,subscriptionExpiresAt:current.subscriptionExpiresAt};
    }
    const scope=await quotaAnalytics.record(observation);
    await cloudSync.command({action:'status'}).catch(()=>{});
    return scope;
  }});
  let creditsProtection=null;
  const activationFile=path.join(root,'quota-activation.json');
  const quotaActivation=createQuotaActivation({load:()=>{try{return readJSON(activationFile,{});}catch{return {};}},save:value=>atomicJSON(activationFile,value),quota,probe:async options=>{if(reserve.state().blocked)throw Error(reserveMessage);return runQuotaProbe(options);},protection:()=>creditsProtection?.state()??null,recommend:()=>quotaAnalytics.activationRecommendation()});
  let accountTransition=false,queueAccountAuto=null,autoPrepared=[];
  const activationTimer=setInterval(()=>{if(!accountTransition&&!queueAccountAuto?.state().busy)void quotaActivation.tick().catch(()=>{});},10000);activationTimer.unref();
  const reserveLogin=createReserveLogin(root,passiveQuota);
  const reserve=createQuotaReserve({home:root,read:reserveLogin.read});
  const interruptedFile=path.join(root,'interrupted-chats.json');
  const interrupted=createInterruptedChats({
    load:()=>readJSON(interruptedFile,[]),save:rows=>atomicJSON(interruptedFile,rows),
    resume:async(item,executionId,login,automatic)=>{
      const {id,turnId}=item;
      const policy=reserve.state();
      if(!login||login!==policy.login||accountTransition||queueAccountAuto.state().busy||codexRestore.active)throw Error('请等待当前账号确认后重试');
      if(reserve.blocked(id,policy)||creditsProtection.state().busy)throw Error(reserveMessage);
      const credits=quotaActivation.state().config;
      const windows=policy.periods.filter(p=>p.known);
      if(!windows.length)throw Error('额度尚未确认，请等待 Codex 同步');
      if(credits.stopOnCreditsEnabled&&(credits.creditsTrigger==='either'?windows.some(w=>w.remaining===0):windows.every(w=>w.remaining===0)))throw Error('已达到 Credits 保护条件');
      if(!queueSupported(id)||!bridges.get(queuePeers(id)[0])?.resumeInterrupted||item.added&&!bridges.get(queuePeers(id)[0])?.continuationAnchor)throw Error('请启动或重启 Codex 后继续');
      const release=await taskQueues.suspend();
      try{
        if(automatic&&(!quotaRecovered(item.recovery,recoveryPolicy(reserve.state()))||!readyToResume(item)))throw Error('请检查聊天后重试');
        await taskQueues.resumeInterrupted(item,executionId,()=>queueCall(id,'resume-interrupted',{turnId,executionId,usageLimit:item.usageLimit===true,added:item.added===true}));
      }finally{release();}
    }
  });
  const reserveState=ids=>({...reserve.state(ids),interrupted:interrupted.list()});
  const watchInterrupted=id=>interrupted.watch(store.data.threads[id],recoveryTarget(reserve.state()));
  function matchesReading(bridge,reading){
    const identity=reading?.account?.email||reading?.account?.id;
    if(!identity||!reading.observedAt)return false;
    if(bridge.quotaIdentity===identity&&bridge.quotaObservedAt===reading.observedAt)return true;
    // The verified switch already read quota. The new desktop may only read its identity.
    return reading.afterSwitch&&!!bridge.accountEmail&&bridge.accountEmail===reading.account.email?.toLowerCase();
  }
  function recoveryPolicy(policy){
    const reading=reserveLogin.read();
    const verifiedSwitch=[...bridges.values()].some(b=>matchesReading(b,reading));
    return {...policy,verifiedSwitch};
  }
  function readyToResume(item){
    if(accountTransition||queueAccountAuto?.state().busy||codexRestore.active||creditsProtection?.state().busy||!queueSupported(item.id))return false;
    const bridge=bridges.get(queuePeers(item.id)[0]),reading=reserveLogin.read();
    return bridge?.resumeInterrupted&&(!item.added||bridge.continuationAnchor)&&matchesReading(bridge,reading)&&
      reading.observedAt>item.at&&Date.now()-reading.observedAt<(reading.afterSwitch?120000:30000)&&
      !['active','inProgress'].includes(store.data.threads[item.id]?.status);
  }
  const reserveStops=new WeakMap();
  function enforceReserve(){
    const policy=reserve.state();
    if(policy.autoResume)void interrupted.recover(recoveryPolicy(policy),readyToResume).catch(()=>{});
    if(accountTransition||queueAccountAuto?.state().busy||!policy.blocked||!policy.reached||!policy.stopRunning)return;
    const reading=reserveLogin.read();
    const identity=reading.account.email||reading.account.id;
    for(const [peer,bridge] of bridges){
      if(!identity||bridge.quotaIdentity!==identity||bridge.creditsStopVersion!==1)continue;
      const active=[...bridge.ids].filter(id=>reserve.blocked(id,policy)&&['active','inProgress'].includes(store.data.threads[id]?.status));
      if(!active.length){reserveStops.delete(peer);continue;}
      const key=JSON.stringify(active.map(id=>[id,store.data.threads[id]?.turnId]).sort());
      if(reserveStops.get(peer)===key)continue;
      active.forEach(watchInterrupted);
      reserveStops.set(peer,key);
      peer.call('credits-stop',{expectedTurns:key,reserveOnly:true},15000).then(result=>{if(result?.failed)reserveStops.delete(peer);}).catch(()=>reserveStops.delete(peer));
    }
  }
  const reserveTimer=setInterval(enforceReserve,1500);reserveTimer.unref();
  const cloudSync=createCloudSync({home:root,reserve,analytics:quotaAnalytics,quotaAccounts:()=>quota.state().accounts,prepare:()=>quota.refresh(true),removeQuotaAccounts:scopes=>quota.removeAccounts(scopes)});
  // Keep empty installations lazy. Hydrate saved account filters before
  // warming numeric history in the existing worker, off the UI path.
  if (fs.existsSync(path.join(root,'quota-history.sqlite'))) {
    void cloudSync.command({action:'status'}).then(async () => {
      await quotaAnalytics.rememberPlans(annualDirectory());
      if (root === defaultRoot()) return quotaAnalytics.warm();
    }).catch(()=>{});
  }
  function annualDirectory(){
    const login=accountSwitcher.quotaProfiles(),profiles=[login.current,...login.profiles].filter(Boolean);
    return cloudSync.state().accounts.map(a=>{
      const profile=profiles.find(p=>p.email&&p.email.toLowerCase()===a.label?.toLowerCase());
      return {id:a.id,group:a.group,plan:profile?.plan,at:Date.now(),expiresAt:profile?.subscriptionExpiresAt};
    });
  }
  function observedAccountQuota(value){
    const {accounts:profiles,deviceList}=cloudSync.state(),result=new Map();
    for(const profile of profiles){const candidates=value.accounts.filter(a=>profile.scopes?.includes(a.scope));if(profile.quota)candidates.push(profile.quota);if(profile.remoteQuota&&!profile.scopes?.includes(value.accountScope))candidates.push(profile.remoteQuota);candidates.sort((a,b)=>b.updatedAt-a.updatedAt);const account=candidates[0]||{scope:profile.scopes?.[0]||'cloud:'+profile.id,buckets:[],updatedAt:null};if(account)result.set(profile.id,{...account,current:profile.scopes?.includes(value.accountScope)||false,label:profile.customName||profile.label||account.label,email:profile.label||account.label,showQuota:profile.showQuota!==false,creditBaselines:account.remote?account.creditBaselines||{}:value.accounts.find(a=>a.scope===account.scope)?.creditBaselines||{},sourceName:deviceList?.find(d=>d.id===account.sourceDevice)?.name});}
    for(const account of value.accounts)if(!profiles.some(p=>p.scopes?.includes(account.scope)))result.set(account.scope,account);
    return {...value,accounts:[...result.values()].sort((a,b)=>Number(b.current)-Number(a.current)||b.updatedAt-a.updatedAt)};
  }
  const desktopQuota=root===defaultRoot()?createDesktopQuotaReader():null;
  function accountQuotaState(display=false){
    const value=quota.state(),views=accountQuotaViews(accountSwitcher.state(),observedAccountQuota(value));
    const profiles=accountSwitcher.quotaProfiles();
    const snapshot=display&&!accountTransition&&!queueAccountAuto?.state().busy&&desktopQuota?.(profiles.current);
    const result={...quotaWithSavedSignIns(views),...localQuotaAccounts(profiles,value)};
    if(snapshot){
      const view=sidebarQuotaState({...result,desktopSnapshot:snapshot});
      if(view.accounts!==result.accounts){
        const {desktopSnapshot,localAccounts,...sidebarView}=view;
        return {...result,sidebarView};
      }
    }
    return result;
  }
  const queueFile=path.join(root,'task-queues.json');
  function queuePeers(id){const ownersForThread=owners.get(id)||[];return ownersForThread.length?ownersForThread:[...bridges.keys()].filter(peer=>supportsTaskQueues(bridges.get(peer)));}
  function queueSupported(id){const peers=queuePeers(id);return peers.length===1&&supportsTaskQueues(bridges.get(peers[0]));}
  function queueRestartRequired(id){const peers=(owners.get(id)||[]).length?owners.get(id):[...bridges.keys()];return peers.length===1&&!supportsTaskQueues(bridges.get(peers[0]));}
  const queueCall=(id,op,params)=>{const peers=queuePeers(id);if(peers.length!==1)throw Error('需要唯一的已接入运行时');if(!queueSupported(id))throw Error(QUEUE_RUNTIME_RESTART);return peers[0].call(op,{id,...params},30000);};
  const taskQueues=createTaskQueues({creditsConfig:()=>quotaActivation.state().config,load:()=>{try{return readJSON(queueFile,{});}catch{return {};}},save:value=>atomicJSON(queueFile,value),quota,thread:id=>{if(!Object.hasOwn(store.data.threads,id))store.refreshMetadata(false,[id]);return Object.hasOwn(store.data.threads,id)?{...store.publicThread(id,owners),taskQueueSupported:queueSupported(id),taskQueueRestartRequired:queueRestartRequired(id),queueCanLoad:!(owners.get(id)||[]).length&&queueSupported(id)}:null;},prepare:id=>queueCall(id,'queue-prepare',{}),canDispatch:id=>reserve.blocked(id)?reserveMessage:operations.pending(id).some(o=>o.kind==='compact')?'等待已确认的上下文整理':!creditsProtection?.state().busy&&(queueAccountAuto?.dispatchAllowed()??true),operation:(chatId,operationId)=>operations.get(operationId,chatId),canSwitchAccounts:()=>queueAccountAuto?.state().enabled===true,start:(id,task)=>queueCall(id,'queue-start',{task}),interrupt:(id,executionId,windows)=>{interrupted.watch(store.data.threads[id],windows?recoveryTarget(reserve.state(),windows):null);return queueCall(id,'queue-interrupt',{executionId});},inhibit:createQueueSleepInhibitor()});
  const creditsFile=path.join(root,'credits-protection.json');
  creditsProtection=createCreditsProtection({load:()=>readJSON(creditsFile,{}),save:value=>atomicJSON(creditsFile,value),quota,config:()=>quotaActivation.state().config,
    stop:({scope})=>stopForCredits({queues:taskQueues,quota,bridges,watchInterrupted},scope)});
  const creditsTimer=setInterval(()=>{if(!accountTransition&&!queueAccountAuto?.state().busy)void creditsProtection.tick().catch(()=>{});},3000);creditsTimer.unref();
  let analyticsTimer;
  function switchBlockers({automatic=false}={}){
    for(const [peer,bridge]of bridges){if(Number.isSafeInteger(bridge.pid)&&bridge.pid>0)try{process.kill(bridge.pid,0);}catch(error){if(error.code==='ESRCH'){bridges.delete(peer);peer.socket.destroy();}}}
    rebuildOwners();
    const blockers=accountTaskBlockers({threads:[...owners.keys()].map(id=>({...store.data.threads[id],connected:owners.get(id).length===1})),tasks:automatic?{monitoringEnabled:false}:taskQueues.list(),activation:quotaActivation.state(),sync:cloudSync.state()});
    if(bridges.size||accountProcessBlocker())blockers.push('Codex 或 CLI 会话仍在运行');
    return blockers;
  }
  async function readyForAutoSwitch(){
    const blockers=accountTaskBlockers({threads:[...owners.keys()].map(id=>({...store.data.threads[id],connected:owners.get(id).length===1})),activation:quotaActivation.state(),sync:cloudSync.state()});
    if(blockers.length)throw Error(blockers.join('；'));
    if(quotaActivation.state().busy)throw Error('等待额度探测结束后再自动切换');
    return automaticAccountProcesses({bridges:[...bridges.values()]});
  }
  const accountSwitcher=createAccountSwitcher({home:root,codexHome,openDesktop:launchDesktop,
    onSwitched:(profile,observation,account)=>{
      // Establish the new account/plan boundary before reopening the desktop,
      // even when the optional rate-limit request timed out.
      void quotaAnalytics.record({account:{...account,subscriptionExpiresAt:profile.subscriptionExpiresAt},
        buckets:[],at:observation?.observedAt??Date.now()}).catch(()=>{});
      quota.invalidate();
      reserveLogin.bind(profile,observation,true);
    },
    quiesce:async()=>{if(interrupted.busy())throw Error('请等待中断任务提交完成');accountTransition=true;let resumeQueues;try{resumeQueues=await taskQueues.suspend();const resume=await quota.suspend();return async()=>{try{for(const peer of autoPrepared)await peer.call('account-release',{},2000).catch(()=>{});}finally{autoPrepared=[];resume();resumeQueues();accountTransition=false;}};}catch(error){resumeQueues?.();accountTransition=false;throw error;}},
    prepareSwitch:async context=>{
      context.shutdownPass=(context.shutdownPass??0)+1;
      integrationLog('account_switch.shutdown',{pass:context.shutdownPass,automatic:context.automatic===true});
      if(context?.automatic){
        if(!context.authorized?.())throw Error('队列状态已变化，自动切换已取消');
        const initial=await readyForAutoSwitch(),registered=[...bridges.values()];
        for(const peer of bridges.keys()){await peer.call('account-prepare',{},5000);autoPrepared.push(peer);}
        if(!context.authorized?.())throw Error('队列状态已变化，自动切换已取消');
        const list=()=>{const values=automaticAccountProcesses({bridges:registered});if(values.some(p=>!initial.some(a=>a.pid===p.pid&&a.executable===p.executable)))throw Error('切换期间出现新会话，已取消自动切换');return values;};
        context.runtimeClosed=true;await stopAccountProcesses({list});
        for(let i=0;i<30&&bridges.size;i++)await new Promise(r=>setTimeout(r,100));
        return;
      }
      taskQueues.command({action:'monitoring',enabled:false});
      taskQueues.command({action:'disable-all'});
      quotaActivation.command({action:'cancel'});
      await stopAccountProcesses();
      for(let i=0;i<30&&(bridges.size||quotaActivation.state().busy);i++)await new Promise(r=>setTimeout(r,100));
    },
    guard:async context=>{
      if(context?.automatic&&!context.authorized?.())throw Error('队列状态已变化，自动切换已取消');
      const blockers=switchBlockers(context);if(blockers.length){integrationLog('account_switch.blocked',{pass:context?.shutdownPass??0,automatic:context?.automatic===true,bridgeCount:bridges.size,processes:accountProcesses().map(({pid,executable})=>({pid,executable})),blockers});throw Error(blockers.join('；'));}
    }});
  reserveLogin.bind(accountSwitcher.quotaProfiles().current);
  function currentQueueAccount(){const q=accountQuotaState();return {id:q.accounts.find(a=>a.current)?.loginId??null,quota:q};}
  const autoSwitchFile=path.join(root,'queue-account-switch.json');
  queueAccountAuto=createQueueAccountSwitch({load:()=>{try{return readJSON(autoSwitchFile,{});}catch{return {};}},save:value=>atomicJSON(autoSwitchFile,value),queues:taskQueues,current:currentQueueAccount,profiles:()=>accountSwitcher.state().profiles,
    inspect:id=>accountSwitcher.inspect(id),ready:readyForAutoSwitch,openDesktop:async()=>{await launchDesktop();accountSwitcher.opened(accountSwitcher.state().activeId);},
    switchAccount:async(id,context)=>{await accountSwitcher.command({action:'switch',id,confirmed:true,open:false},context);await quota.sync();},
    refreshCurrent:async()=>{await quota.refresh(true);return currentQueueAccount();}});
  const restartModels=createModelRestart({
    bridges,queues:taskQueues,launch:launchDesktop,
    threads:()=>[...owners.keys()].map(id=>store.data.threads[id]).filter(Boolean),
    busy:()=>accountTransition||codexRestore.active||queueAccountAuto.state().busy||quotaActivation.state().busy||creditsProtection.state().busy
  });
  const accountAutoTimer=setInterval(()=>{if(!codexModelRefresh)void queueAccountAuto.tick().catch(()=>{});},3000);accountAutoTimer.unref();
  function taskQueueState(){return {...taskQueues.list(),accountSwitch:queueAccountAuto.state()};}
  if(root===defaultRoot()){const scan=async()=>{let delay=10000;try{const progress=await quotaAnalytics.scan({includeIds:criticalThreadIds(),warm:true});if(progress.pending)delay=1000;}catch{}analyticsTimer=setTimeout(scan,delay);analyticsTimer.unref();};analyticsTimer=setTimeout(scan,3000);analyticsTimer.unref();}
  if(root===defaultRoot()){const initial=setTimeout(()=>quota.refresh().catch(()=>{}),1500);initial.unref();const polling=setInterval(()=>quota.refresh().catch(()=>{}),10000);polling.unref();}
  const updater=createUpdateManager({current:JSON.parse(fs.readFileSync(new URL('../package.json',import.meta.url))).version});
  if(root===defaultRoot()){const timer=setTimeout(()=>updater.check().catch(()=>{}),5000);timer.unref();const interval=setInterval(()=>updater.check().catch(()=>{}),6*60*60*1000);interval.unref();}
  const contextStatistics=createContextStatisticsService(codexHome,{onWorkerError:error=>integrationLog('statistics.worker_error',error)});
  const responseSpeeds=createRunningSpeedCache(id=>contextStatistics.speed(id));
  const statisticsJSON=new WeakMap();
  const runtimeFix=createRuntimeFixManager();
  const extension=createContextExtensionManager();
  const contextReminders=createContextReminders({inspectTrust:createHookTrustMonitor({home:root,codex:codexHome})});
  contextReminders.reconcile();
  const compensation=createCompensationManager();
  function rebuildOwners(){owners.clear();for(const [peer,b]of bridges)for(const id of b.ids){if(!owners.has(id))owners.set(id,[]);owners.get(id).push(peer);}}
  function nativeDefaultModel(){store.model(null);return [...(store.catalog?.values()||[])].filter(m=>Number.isSafeInteger(m.max_context_window)&&Number.isInteger(m.effective_context_window_percent)).sort((a,b)=>b.max_context_window*b.effective_context_window_percent-a.max_context_window*a.effective_context_window_percent)[0]||null;}
  function defaultModel(){const m=nativeDefaultModel();return extension.enabled()?ceilingModel(m):m;}
  function modelFor(id,slug){const m=store.model(slug??store.data.threads[id]?.model);return extension.enabled()?ceilingModel(m):m;}
  function bridgeReady(b){return !!b&&(extension.enabled()?b.contextCeiling===CONTEXT_CEILING_VERSION&&b.contextCatalogRevision===2:b.contextCeiling!==CONTEXT_CEILING_VERSION);}
  function runtimeModel(id,slug,extended,{exact=false}={}){const selected=slug??store.data.threads[id]?.model;const m=store.model(selected)||(!exact||!selected?nativeDefaultModel():null);if(typeof extended!=='boolean'){const peers=owners.get(id)||[];extended=peers.length===1?bridges.get(peers[0])?.contextCeiling===CONTEXT_CEILING_VERSION:extension.enabled();}return extended?ceilingModel(m):m;}
  function extensionState(fix=runtimeFix.status()){return extension.status([...bridges.values()],{compatible:!!fix.originalVersion,available:!!nativeDefaultModel()});}
  function publicThread(id,extensionStatus,refreshMetadata=true){const t=store.publicThread(id,owners,{refreshMetadata}),m=modelFor(id,t.model),peers=owners.get(id)||[];const ready=peers.length===0?!!m:peers.length===1&&bridgeReady(bridges.get(peers[0]));return {...t,responseSpeed:runningThread(t)?responseSpeeds.get(id):null,taskQueueSupported:queueSupported(id),taskQueueRestartRequired:queueRestartRequired(id),queueCanLoad:!peers.length&&queueSupported(id),policy:policyForModel(t.policy,m,{revise:false}),...(!ready&&peers.length?{phase:t.ambiguous?'connection_conflict':'extension_pending',message:t.ambiguous?'检测到多个接入进程，请完整重启 Codex':(extensionStatus??extensionState()).message}:{}),modelMetadata:m?Object.fromEntries(['max_context_window','context_window','effective_context_window_percent','context_ceiling','context_compact_ceiling'].map(k=>[k,m[k]]).concat([['context_catalog_ready',ready]])):null};}
  function newChatDefaults(){return clampNewChatDefaults(store.data.newChatDefaults||(extension.enabled()?initialNewChatDefaults:nativeNewChatDefaults),defaultModel());}
  function selectedThread(id){if(typeof id==='string')store.refreshMetadata(false,[id]);if(typeof id!=='string'||!Object.hasOwn(store.data.threads,id))throw contextError('CHAT_NOT_FOUND','Chat not found.','select_chat');return publicThread(id,undefined,false);}
  function operationPeer(id){const peers=owners.get(id)||[];if(peers.length!==1)throw contextError('CONNECTION_REQUIRED','A unique connected runtime is required.','inspect_connection');if(bridges.get(peers[0])?.contextOperationsVersion!==1)throw contextError('RUNTIME_RESTART_REQUIRED','Restart Codex normally to load agent operation support.','restart_codex');return peers[0];}
  async function executeCompaction(operation){
    const current=operations.get(operation.id,operation.threadId);if(!['accepted','waiting_for_idle'].includes(current.state))return;
    const t=selectedThread(current.threadId);
    if((t.turnId??null)!==current.turnId||t.model!==current.model||(t.policy?.revision??0)!==current.revision||(t.contextEpoch??0)!==current.contextEpoch||(current.inputEpoch!=null&&(t.inputEpoch??0)!==current.inputEpoch)){operations.transition(current.id,t.id,{state:'superseded',reason:'chat_state_changed'});return;}
    if(t.status!=='idle'||(current.waitForTurnCompletion&&t.lastCompletedTurnId!==current.turnId))return;
    const peer=operationPeer(t.id);operations.transition(current.id,t.id,{state:'executing'});
    try{await peer.call('context-compact',{id:t.id,operationId:current.id,turnId:current.turnId,model:current.model,revision:current.revision,contextEpoch:current.contextEpoch,inputEpoch:current.inputEpoch},30000);}
    catch(error){operations.transition(current.id,t.id,{state:/changed|改变|轮次结束/.test(error.message)?'superseded':'outcome_unknown',reason:error.message});}
  }
  function observeOperations(id){
    const t=selectedThread(id);operations.observe(t);
    for(const operation of operations.pending(id))if(operation.kind==='compact'&&t.status==='idle')void executeCompaction(operation).catch(error=>operations.transition(operation.id,id,{state:'failed',reason:error.message}));
  }
  async function trackedPolicy(p){
    const t=selectedThread(p.id),policy=normalizeBudgetCommand(p,modelFor(p.id,t.model));
    const fingerprint=JSON.stringify({kind:'budget',policy,apply:p.apply!==false});
    const previous=operations.replay(p.id,p.requestId,fingerprint);if(previous)return {operation:previous,context:contextSnapshot(t)};
    if(p.expectedRevision!=null&&p.expectedRevision!==(t.policy?.revision??0))throw contextError('REVISION_CONFLICT','Budget changed; read this chat again.','refresh_chat');
    if(t.ephemeral||t.canAcceptDirectInput===false)throw contextError('UNSUPPORTED_CHAT','This chat does not accept budget operations.','select_chat');
    const plan=preflight(t,policy,modelFor(p.id,t.model));
    if(['above_catalog_maximum','above_safe_compact','below_retained_floor','unsupported_thread'].includes(plan.code))throw contextError('BUDGET_REJECTED',plan.message,'revise_budget');
    const operation=operations.create({threadId:p.id,requestId:p.requestId,fingerprint,kind:'budget',revision:(t.policy?.revision??0)+1});
    try{
      const result=await handle(null,'setPolicy',{...p,track:false});
      operations.transition(operation.id,p.id,{state:p.apply===false?'completed':'accepted'});
      observeOperations(p.id);
      const receipt=operations.get(operation.id,p.id),context=contextSnapshot(selectedThread(p.id));
      const loaded=contextSnapshot(t).loaded,window=plan.expectedWindow,compact=plan.effectiveCompact;
      const changes=[[loaded.window,window],[loaded.compact,compact]].filter(pair=>pair.every(Number.isSafeInteger));
      if(p.apply!==false&&!['failed','superseded','outcome_unknown'].includes(receipt.state)&&
        changes.some(([from,to])=>to>from)&&changes.every(([from,to])=>to>=from)){
        contextReminders.notifyOperation(p.id,{operationId:receipt.id,state:receipt.state,kind:'expand',window,compact});
      }
      return {...result,operation:receipt,context};
    }
    catch(error){const saved=store.data.policies[p.id]?.revision===operation.revision;operations.transition(operation.id,p.id,{state:saved?'outcome_unknown':'failed',reason:error.message});throw Object.assign(error,{operationId:operation.id});}
  }
  async function trackedCompact(p){
    if(p.whenIdle!=null&&typeof p.whenIdle!=='boolean')throw contextError('INVALID_ARGUMENT','whenIdle must be boolean.','fix_request');
    const t=selectedThread(p.id),fingerprint=JSON.stringify({kind:'compact',whenIdle:p.whenIdle===true});
    const replay=operations.replay(p.id,p.requestId,fingerprint);if(replay)return {operation:replay,context:contextSnapshot(t)};
    operationPeer(p.id);
    if(t.ephemeral||t.canAcceptDirectInput===false)throw contextError('UNSUPPORTED_CHAT','This chat does not accept direct context operations.','select_chat');
    const waitForTurnCompletion=!!t.turnId&&t.lastCompletedTurnId!==t.turnId;
    if((t.status!=='idle'||waitForTurnCompletion)&&!p.whenIdle)throw contextError('WAITING_FOR_IDLE','Chat is active; use --when-idle after agreeing on compaction.','defer_until_idle');
    if(!['idle','active','inProgress'].includes(t.status))throw contextError('CHAT_NOT_READY','Chat is not ready for compaction.','refresh_chat');
    if(operations.pending(p.id).some(o=>o.kind==='compact'))throw contextError('OPERATION_PENDING','A compaction request is already pending.','inspect_operations');
    const operation=operations.create({threadId:p.id,requestId:p.requestId,fingerprint,kind:'compact',turnId:t.turnId??null,model:t.model,revision:t.policy?.revision??0,contextEpoch:t.contextEpoch??0,inputEpoch:t.inputEpoch??null,waitForTurnCompletion});
    operations.transition(operation.id,p.id,{state:t.status==='idle'&&!waitForTurnCompletion?'accepted':'waiting_for_idle'});
    if(t.status==='idle')await executeCompaction(operation);
    const receipt=operations.get(operation.id,p.id);
    if(['accepted','waiting_for_idle','executing','completed'].includes(receipt.state)){
      contextReminders.notifyOperation(p.id,{operationId:receipt.id,state:receipt.state,kind:'compact',waiting:receipt.state==='waiting_for_idle'});
    }
    return {operation:receipt,context:contextSnapshot(selectedThread(p.id))};
  }
  function criticalThreadIds(){
    const ids=new Set();
    for(const [id,peers]of owners){const t=store.data.threads[id];if(peers.length&&t&&(['active','inProgress'].includes(t.status)||['reloading','compacting'].includes(t.phase)||['starting','running'].includes(t.automaticTask?.status)))ids.add(id);}
    for(const q of taskQueues.list().queues)if(q.enabled||q.tasks.some(t=>['waiting','running'].includes(t.status)))ids.add(q.id);
    for(const entry of taskQueues.schedules())if(['waiting_for_turn','waiting_context','waiting_quota','dispatching','running'].includes(entry.state))ids.add(entry.chatId);
    for(const id of operations.pendingThreadIds())ids.add(id);
    return [...ids];
  }
  function state({selectedIds=[],includeCatalog=false,catalogRevision=null}={}){
    if(!Array.isArray(selectedIds)||selectedIds.length>20||selectedIds.some(id=>typeof id!=='string'||id.length>256))throw Error('Invalid selected chats');
    const requiredIds=[...criticalThreadIds(),...selectedIds];store.setRequiredIds(requiredIds);store.refreshMetadata(false,selectedIds);
    const fix=runtimeFix.status(undefined,[...bridges.values()]),ext=extensionState(fix);
    const ids=hotChatIds(Object.values(store.data.threads),{requiredIds,compare:compareThreadActivity});
    const threads=ids.map(id=>publicThread(id,ext,false)).sort(compareThreadActivity);
    // Keep background monitoring light: speed sampling is needed only while the tray menu is visible.
    try{if(JSON.parse(fs.readFileSync(path.join(root,'ui-status.json'),'utf8')).menuWindowVisible===true)responseSpeeds.observe(threads);}catch{}
    const chatCatalog=includeCatalog&&catalogRevision!==store.catalogRevision?store.sidebarCatalog():null;
    return {...(includeCatalog?{catalogRevision:store.catalogRevision,chatCatalog}:{}),hotChats:{limit:HOT_CHAT_LIMIT,returned:threads.length},apiVersion:CONTROL_API_VERSION,capabilities:{agentContext:true,contextOperations:true,contextSchedules:true,reasoningBudget:true,visibleBudget:true,quotaAnalytics:true,creditBaseline:true,taskQueues:true,queueAccountSwitch:true,compactionCompensation:false},quotaReserve:reserveState(ids),quotaActivation:quotaActivation.state(),taskQueues:taskQueueState(),queueModels:pickerModels(),costPricingMode:pricingMode,buildId,quota:accountQuotaState(true),update:updater.status(),newChatDefaults:newChatDefaults(),newChatDefaultsLimits:newChatDefaultLimits(defaultModel()),newChatDefaultsPending:[...bridges.values()].some(b=>!b.newChatDefaultsVersion),version,bridgeCount:bridges.size,contextExtension:ext,contextReminders:contextReminders.status(),compactionCompensation:compensation.status([...bridges.values()],threads),contextCeilingPending:ext.pending,runtimeFix:fix,bridges:[...bridges.values()].map(b=>({pid:b.pid,version:b.version??null,runtimeFixId:b.runtimeFixId??null})),threads,sidebar:store.projects.sidebar(threads)};
  }
  async function handle(peer,op,p) {
    if(op==='ping')return {ok:true,version,buildId};
    if(op==='contextReminderHook'){
      if(p.hook_event_name==='UserPromptSubmit'&&reserve.blocked(p.session_id))return {decision:'block',reason:reserveMessage};
      if(!contextReminders.enabled()||typeof p.session_id!=='string'||!Object.hasOwn(store.data.threads,p.session_id))return {};
      let thread=publicThread(p.session_id,undefined,false);
      // Prompt-submit hooks can precede turn/started on the RPC stream.
      if(p.hook_event_name==='UserPromptSubmit'&&p.turn_id)thread={...thread,turnId:p.turn_id,usageFresh:false};
      return contextReminders.hook(p,thread);
    }
    if(op==='reportContextCompaction'){
      if(!bridges.get(peer)?.ids.has(p.id)||owners.get(p.id)?.length!==1||!contextReminders.enabledFor(p.id))return {};
      const bounded=value=>typeof value==='string'&&value.length>0&&value.length<=180?value:null;
      const count=value=>Number.isSafeInteger(value)&&value>=0?value:null;
      const sources=['manager','manager_button','manager_cli','manager_queue_command','manager_queue_guard','manager_input_guard','manager_accounting','native_unattributed'];
      if(sources.includes(p.source)&&bounded(p.turnId)){
        contextReminders.recordCompaction(p.id,{turnId:p.turnId,itemId:bounded(p.itemId),source:p.source,
          operationId:bounded(p.operationId),used:count(p.used),usageAgeMs:count(p.usageAgeMs),sameTurn:typeof p.sameTurn==='boolean'?p.sameTurn:null,
          compact:count(p.compact),runtimeCompact:count(p.runtimeCompact),window:count(p.window),model:bounded(p.model)});
      }
      return {};
    }
    if(op==='authorizePressureRecovery'||op==='reportPressureRecovery'){
      if(!bridges.get(peer)?.ids.has(p.id)||owners.get(p.id)?.length!==1||!contextReminders.enabledFor(p.id))return {};
      if(op==='reportPressureRecovery'){
        const states=['protection_deferred','interrupting','interrupted','interrupt_rejected','interrupt_unconfirmed','resumed','continuation_cancelled','continuation_rejected','continuation_unconfirmed'];
        if(states.includes(p.state)&&typeof p.turnId==='string'&&p.turnId.length<=180&&Number.isSafeInteger(p.used)&&Number.isSafeInteger(p.compact)){
          contextReminders.recordProtection(p.id,{turnId:p.turnId,state:p.state,used:p.used,compact:p.compact});
        }
        return {};
      }
      if(reserve.blocked(p.id)||!['interrupt','resume'].includes(p.stage)||accountTransition||codexRestore.active||queueAccountAuto.state().busy||creditsProtection.state().busy)return {};
      const gate=taskQueues.scheduleQuotaGate(p.id),accountScope=quota.state().accountScope;
      return {allowed:gate.valid&&!gate.blocked&&!!accountScope&&accountScope!=='unidentified',accountScope};
    }
    if(op==='confirmContextHook'){
      if(!bridges.get(peer)?.ids.has(p.id)||owners.get(p.id)?.length!==1)return {};
      const thread=store.data.threads[p.id];if(thread)contextReminders.confirmHook(p,thread);
      return {};
    }
    if(op==='state')return state(p);
    if(op==='newChatBudget'){const m=runtimeModel(null,p.model,p.contextCeiling??true,{exact:true});const defaults=newChatDefaults();return {defaults,policy:newChatDefaultLimits(m)?policyForNewChat(defaults,m):null};}
    if(op==='setNewChatDefaults'){
      const current=newChatDefaults();if(p.expectedRevision!=null&&p.expectedRevision!==current.revision)throw Error('全局默认已被修改，请重新打开设置后保存。');
      store.data.newChatDefaults={...normalizeNewChatDefaults(p,defaultModel()),revision:current.revision+1,updatedAt:Date.now()};if(!extension.enabled()&&store.data.extensionRestore)delete store.data.extensionRestore.defaults;store.save();return newChatDefaults();
    }
    if(op==='forkBudget'){if(typeof p.id==='string')store.refreshMetadata(false,[p.id]);const m=runtimeModel(p.id,p.model,p.contextCeiling,{exact:true});return {policy:policyForModel(store.data.policies[p.id],runtimeModel(p.id,null,p.contextCeiling,{exact:true})),model:m};}
    if(op==='setContextExtension'){
      if(typeof p.enabled!=='boolean')throw Error('开关值无效');
      const previous=extension.enabled(),status=extensionState();if(p.enabled&&(!status.available||!status.compatible))throw Error('当前模型目录或 Codex 版本不支持拓展');
      if(previous===p.enabled){extension.setEnabled(p.enabled);return extensionState();}
      const oldPolicies=structuredClone(store.data.policies),oldDefaults=store.data.newChatDefaults,oldRestore=store.data.extensionRestore;const before=newChatDefaults();
      try{extension.setEnabled(p.enabled);
        const next=transitionExtensionBudgets({policies:oldPolicies,defaults:before,restore:oldRestore},p.enabled,id=>modelFor(id),defaultModel());
        store.data.policies=next.policies;store.data.newChatDefaults=next.defaults;
        if(next.restore)store.data.extensionRestore=next.restore;else delete store.data.extensionRestore;
        store.save();
      }catch(error){store.data.policies=oldPolicies;store.data.newChatDefaults=oldDefaults;store.data.extensionRestore=oldRestore;extension.setEnabled(previous);throw error;}
      return extensionState();
    }
    if(op==='registerBridge'){const first=bridges.size===0;const entry={ids:new Set(),continuationAnchor:p.continuationAnchor===true,interruptSelected:p.interruptSelected===true,resumeInterrupted:p.resumeInterrupted===true,modelListVersion:p.modelListVersion===1?1:null,pid:p.pid,reasoningBudgetVersion:p.reasoningBudgetVersion===1?1:null,contextScheduleVersion:p.contextScheduleVersion===1?1:null,contextOperationsVersion:p.contextOperationsVersion===1?1:null,creditsStopVersion:p.creditsStopVersion===1?1:null,nativePid:Number.isSafeInteger(p.nativePid)&&p.nativePid>0?p.nativePid:null,accountSwitchVersion:p.accountSwitchVersion===1?1:null,compensationVersion:[1,2,3].includes(p.compensationVersion)?p.compensationVersion:null,taskQueueVersion:p.taskQueueVersion==null?null:p.taskQueueVersion===4?4:0,version:typeof p.version==='string'?p.version:null,runtimeFixId:typeof p.runtimeFixId==='string'?p.runtimeFixId:null,contextCeiling:p.contextCeiling===CONTEXT_CEILING_VERSION?CONTEXT_CEILING_VERSION:null,contextCatalogRevision:p.contextCatalogRevision===2?2:null,newChatDefaultsVersion:[1,2].includes(p.newChatDefaultsVersion)?p.newChatDefaultsVersion:null};bridges.set(peer,entry);if(first)ensureMenuBarEntry();peer.socket.on('close',()=>{bridges.delete(peer);rebuildOwners();for(const id of entry.ids){if(!owners.has(id)&&store.data.threads[id])Object.assign(store.data.threads[id],{freshUsage:false,usageFresh:false,phase:'disconnected',message:'连接已断开；显示的是上次观测值。'});for(const o of operations.pending(id))if(o.kind==='compact')operations.transition(o.id,id,{state:o.state==='waiting_for_idle'?'cancelled':'outcome_unknown',reason:'connection_closed'});taskQueues.cancelSchedules(id,'connection_closed');}store.save();});return {ok:true};}
    if(op==='updateContextOperation'){
      if(!bridges.get(peer)?.ids.has(p.id))throw contextError('AUTH_FAILED','This runtime does not own the chat.');
      const operation=operations.get(p.operationId,p.id);if(operation.kind!=='compact'||operation.state!=='executing')return {ignored:true};
      if(!['completed','failed','outcome_unknown'].includes(p.state))throw contextError('INVALID_ARGUMENT','Invalid completion state.');
      return operations.transition(operation.id,p.id,{state:p.state,reason:typeof p.reason==='string'?p.reason.slice(0,500):null});
    }
    if(op==='runtime-account'){
      const b=bridges.get(peer);
      if(!b)throw Error('未注册运行时连接');
      b.accountEmail=typeof p.email==='string'?p.email.toLowerCase():null;
      return {ok:true};
    }
    if(op==='observeQuota'){if(!bridges.has(peer))throw Error('未注册运行时连接');if(!accountTransition&&!queueAccountAuto?.state().busy){reserveLogin.bind(accountSwitcher.quotaProfiles().current);if(p.invalidated===true){bridges.get(peer).accountEmail=null;bridges.get(peer).quotaIdentity=null;reserveLogin.invalidate();quota.invalidate({keepDisplay:true});}else if(reserveLogin.observe(p)){bridges.get(peer).quotaObservedAt=p.observedAt;bridges.get(peer).quotaIdentity=p.account.email||p.account.id;await quota.sync();}}return {ok:true};}
    if(op==='localUsage'){if(!bridges.get(peer)?.ids.has(p.id))throw Error('此连接尚未加载聊天');return contextStatistics.observation(p.id);}
    if(op==='updateThread') {
      const b=bridges.get(peer);if(!b)throw new Error('未注册运行时连接');
      if(typeof p.id!=='string'||p.id.length>180||['__proto__','constructor','prototype'].includes(p.id))throw new Error('聊天 ID 无效');
      const previousPolicy=JSON.stringify(store.data.policies[p.id]??null);
      const hadOwner=b.ids.has(p.id);
      b.ids.add(p.id);rebuildOwners();
      const allowed=['id','name','cwd','model','effort','status','ephemeral','canAcceptDirectInput','observedWindow','expectedWindow','configuredWindow','usageObservedAt','usageInvalidatedAt','loadedCompactionThreshold','lastUsage','freshUsage','usageFresh','phase','message','turnId','revision','observedAt','forkedFromId','threadSource','automaticTask','compensation','appliedBudget','lastTurnStatus','usageLimitTurnId','contextEpoch','lastCompletedTurnId','inputEpoch'];
      const clean=Object.fromEntries(allowed.filter(k=>Object.hasOwn(p,k)).map(k=>[k,p[k]]));
      if(!Object.hasOwn(clean,'usageFresh'))clean.usageFresh=clean.freshUsage===true;
      if(clean.threadSource!=null&&typeof clean.threadSource!=='string')delete clean.threadSource;
      if(typeof clean.name==='string'&&(clean.name.length>120||/[\r\n]/.test(clean.name)))clean.name=null;
      if(!Object.hasOwn(store.data.policies,p.id)&&!p.ephemeral&&p.canAcceptDirectInput!==false&&p.forkedFromId!==p.id){
        const inherited=inheritedForkPolicy(p.forkPolicy,p.forkedFromId);
        if(inherited)store.data.policies[p.id]={...inherited,updatedAt:Date.now()};
      }
      const newLimit=clean.usageLimitTurnId&&clean.usageLimitTurnId!==store.data.threads[p.id]?.usageLimitTurnId;
      const activity=mergeActivity(store.data.threads[p.id],p,{allowLegacyTransition:hadOwner});
      store.data.threads[p.id]={...store.data.threads[p.id],...clean,...activity,observedAt:Date.now()};
      if(bridgeReady(b)&&store.data.policies[p.id])store.data.policies[p.id]=policyForModel(store.data.policies[p.id],modelFor(p.id,clean.model));
      // Desktop-created forks may bypass this bridge's thread/fork RPC. Resolve
      // their native parent metadata before replying with the auto-apply policy.
      store.refreshMetadata(false,[p.id]);const inherited=store.inheritDiscoveredForks();
      if(!Object.hasOwn(store.data.policies,p.id)&&p.newChatPolicy&&b.newChatDefaultsVersion!=null&&!p.ephemeral&&p.canAcceptDirectInput!==false&&!store.data.threads[p.id].forkedFromId){store.data.policies[p.id]={...persistedNewChatPolicy(p.newChatPolicy,runtimeModel(p.id,clean.model,b.contextCeiling===CONTEXT_CEILING_VERSION)),updatedAt:Date.now()};}
      const thread=store.data.threads[p.id];
      interrupted.observe(clean,newLimit?reserve.state():null);
      if(p.blockedSend?.anchor&&typeof p.blockedSend.anchor==='string'&&p.blockedSend.anchor.length<=180){
        interrupted.add({...thread,name:store.metadata.get(p.id)?.name||thread.name},p.blockedSend.anchor,blockedRecovery(reserve.state(),p.blockedSend.native===true));
      }
      const budgetModel=runtimeModel(p.id,clean.model,b.contextCeiling===CONTEXT_CEILING_VERSION,{exact:true});
      if(!p.ephemeral&&p.canAcceptDirectInput!==false&&!thread.forkedFromId&&b.newChatDefaultsVersion!=null&&p.newChatBudgetPending&&thread.newChatBudgetPending==null)thread.newChatBudgetPending=p.newChatBudgetPending;
      if(thread.newChatBudgetPending&&Number.isSafeInteger(thread.lastUsage?.totalTokens)&&bridgeReady(b)&&newChatDefaultLimits(budgetModel)&&!store.data.policies[p.id]){
        try{store.data.policies[p.id]={...policyForNewChat(thread.newChatBudgetPending===true?newChatDefaults():thread.newChatBudgetPending,budgetModel),updatedAt:Date.now()};}catch{}
      }
      if(thread.newChatBudgetPending&&store.data.policies[p.id])thread.newChatBudgetPending=false;
      store.updateCatalog({...thread,...store.metadata.get(p.id)});
      Object.assign(store.data.threads[p.id],reconcileWindowConfirmation(store.data.threads[p.id],store.data.policies[p.id],modelFor(p.id)));
      if(inherited||previousPolicy!==JSON.stringify(store.data.policies[p.id]??null))store.save();else store.scheduleSave();
      // Completion still reconciles when monitoring was switched off mid-turn.
      taskQueues.observeThread(selectedThread(p.id));
      observeOperations(p.id);
      void taskQueues.tick();
      return {policy:bridgeReady(b)?store.data.policies[p.id]||null:null,model:budgetModel};
    }
    if(op==='preflight') {
      if((owners.get(p.id)||[]).some(peer=>!bridgeReady(bridges.get(peer))))return {code:'runtime_restart_required',allowed:false,message:'请完整退出并重开 Codex，加载修正后的模型目录。',budgetValid:null,evidence:{sufficient:false},execution:{canExecuteNow:false,when:'blocked',blockers:['runtime_restart_required']},registered:false};
      let t=selectedThread(p.id);const policy=normalizeBudgetCommand(p,modelFor(p.id,t.model));
      if(t.status==='idle'&&!(t.usageFresh??t.freshUsage)&&preflight(t,policy,modelFor(p.id,t.model)).code==='needs_observation'){
        const stamp=JSON.stringify([t.turnId,t.model,t.observedAt,t.policy?.revision]);
        const local=await contextStatistics.observation(p.id).catch(()=>null);const current=selectedThread(p.id);
        if(local?.known&&local.model===t.model&&stamp===JSON.stringify([current.turnId,current.model,current.observedAt,current.policy?.revision]))t={...t,lastUsage:local.lastUsage,usageFresh:true};else t=current;
      }
      return {...contextPreflight(t,policy,modelFor(p.id,t.model)),context:contextSnapshot(t)};
    }
    if(op==='setPolicy') {
      const t=Object.hasOwn(store.data.threads,p.id)?store.data.threads[p.id]:null;if(!t)throw new Error('未找到聊天');
      const peers=owners.get(p.id)||[];if(peers.some(peer=>!bridgeReady(bridges.get(peer))))throw Error('当前 Codex 连接尚未加载修正后的模型目录，请完整退出并重新打开 Codex。');
      const policy=normalizeBudgetCommand(p,modelFor(t.id,t.model));const plan=preflight(t,policy,modelFor(t.id,t.model));
      if(['above_catalog_maximum','above_safe_compact','below_retained_floor','unsupported_thread'].includes(plan.code))throw new Error(plan.message);
      const previous=store.data.policies[p.id];
      if(p.expectedRevision!=null&&p.expectedRevision!==(previous?.revision||0))throw new Error('设置已在另一窗口更新，请刷新后重试');
      const meta=modelFor(t.id,t.model);
      const saved={...policy,...(meta?{effectivePercent:meta.effective_context_window_percent}:{}),...(meta?.context_ceiling?{contextCeilingVersion:CONTEXT_CEILING_VERSION,effectivePercent:meta.effective_context_window_percent}:{}),revision:(previous?.revision||0)+1,enabled:p.apply!==false,updatedAt:Date.now()};
      store.data.policies[p.id]=saved;
      if(!extension.enabled()&&store.data.extensionRestore?.policies)delete store.data.extensionRestore.policies[p.id];
      const candidates=owners.get(p.id)||[];
      Object.assign(t,{phase:p.apply===false?'saved':candidates.length===1?'queued':'waiting_bridge',message:p.apply===false?'已保存；尚未请求应用。':candidates.length>1?'多个运行时加载了此聊天，请先关闭其中一个。':'等待接入 Codex 的连接。'});
      store.save();operations.observe(publicThread(p.id));
      if(saved.enabled&&candidates.length===1){await candidates[0].call('setPolicy',{id:p.id,policy:saved,model:modelFor(t.id,t.model)});}
      return {policy:saved,plan,thread:publicThread(p.id)};
    }
    if(op==='clearPolicy'){
      if(!Object.hasOwn(store.data.threads,p.id))throw new Error('未找到聊天');
      if(!extension.enabled()&&store.data.extensionRestore?.policies)delete store.data.extensionRestore.policies[p.id];
      const previous=store.data.policies[p.id];if(previous)store.data.policies[p.id]={...previous,enabled:false,revision:previous.revision+1};store.save();operations.observe(publicThread(p.id));
      const candidates=owners.get(p.id)||[];for(const candidate of candidates)await candidate.call('clearPolicy',{id:p.id,revision:store.data.policies[p.id]?.revision});
      return {ok:true,message:'已停止后续自动应用；当前运行时窗口保持现值。'};
    }
    if(op==='compact'){
      const candidates=owners.get(p.id)||[];if(candidates.length!==1)throw new Error('需要唯一的已接入运行时');
      return candidates[0].call('compact',{id:p.id},30000);
    }
    if(op==='hook') {
      if(readJSON(path.join(root,'ui-settings.json'),{})?.showSpeedSummary===false)return {};
      const found=Object.values(store.data.threads).find(t=>t.id===p.sessionId&&(!p.turnId||t.turnId===p.turnId));
      const t=found?publicThread(found.id):null;
      if(!t)return {};
      const policy=store.data.policies[t.id];const fmt=n=>Number.isSafeInteger(n)?n.toLocaleString('en-US'):L('待观测');
      const lines=[L('Context Control｜实际窗口 {0}｜最近请求 {1}（占用估算）',fmt(t.observedWindow),fmt(t.lastUsage?.totalTokens))];
      if(policy){const budget=savedBudget(policy,modelFor(t.id,t.model));lines.push(L('目标可用 {0}｜压缩 {1}%（{2}）｜{3}',fmt(budget?.usableWindow),budget?.compactPercent??L('待识别'),fmt(budget?.compact),L(t.message||t.phase||'等待接入')));}
      else lines.push(L('未设置该聊天的独立预算。'));
      return {systemMessage:lines.join('\n')};
    }
    throw new Error('不支持的操作');
  }
  const key=ipcKey(true);
  const ipcServer=net.createServer(async socket=>{try{if(key)await authenticateServer(socket,key);let peer;peer=new Peer(socket,(op,p)=>handle(peer,op,p));}catch{socket.destroy();}});
  await new Promise((resolve,reject)=>{ipcServer.once('error',reject);ipcServer.listen(socketPath,resolve);});secureEndpoint(socketPath);
  const token=crypto.randomBytes(32).toString('hex');
  const web=http.createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
    const expected=Buffer.from(`Bearer ${token}`),actual=Buffer.from(req.headers.authorization||'');
    if(!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.host||'')||req.headers.origin||actual.length!==expected.length||!crypto.timingSafeEqual(actual,expected)){res.writeHead(403);res.end('Forbidden');return;}
    try {
      let body='';for await(const data of req){body+=data;if(body.length>65536)throw new Error('请求过大');}
      const params=body?JSON.parse(body):{};const route=req.url;
      let answer;const operation=controlOperation(req.method,route);
      if(operation==='state'||operation==='hot-state')answer=state(params);
      else if(operation==='chat-list')answer=store.listLocal(params.offset??0);
      else if(operation==='chat'){
        const thread=selectedThread(params.id),capabilities={agentContext:true,contextOperations:true,reasoningBudget:(owners.get(params.id)||[]).length===1&&bridges.get(owners.get(params.id)[0])?.reasoningBudgetVersion===1,scheduleAfterTurn:(owners.get(params.id)||[]).length===1&&bridges.get(owners.get(params.id)[0])?.contextScheduleVersion===1,compactWhenIdle:(owners.get(params.id)||[]).length===1&&bridges.get(owners.get(params.id)[0])?.contextOperationsVersion===1};
        answer=params.summary===true?{continuationEnabled:taskQueues.continuationEnabled(),...contextSnapshot(thread,{deferredCompaction:capabilities.compactWhenIdle,operations:operations.list(params.id),schedules:taskQueues.schedules().filter(s=>s.chatId===params.id)}),capabilities}:{...thread,agentCapabilities:capabilities};
      }
      else if(operation==='context-schedule'){
        const thread=selectedThread(params.id);
        if(params.action==='list')answer={continuationEnabled:taskQueues.continuationEnabled(),schedules:taskQueues.schedules().filter(s=>s.chatId===params.id)};
        else if(params.action==='cancel')answer={schedule:taskQueues.cancelSchedule(params.id,params.scheduleId)};
        else if(params.action==null||params.action==='schedule'){
          if(codexRestore.active||accountTransition||queueAccountAuto.state().busy)throw contextError('SERVICE_BUSY','Wait for restore or account transition to finish.','wait');
          const peers=owners.get(params.id)||[];if(peers.length!==1||bridges.get(peers[0])?.contextScheduleVersion!==1)throw contextError('RUNTIME_RESTART_REQUIRED','Restart Codex normally to load scheduled handoff support.','restart_codex');
          const schedule=taskQueues.schedule(params),quotaGate=taskQueues.scheduleQuotaGate(params.id);
          answer={schedule,nextAction:schedule.state==='waiting_for_turn'?'finish_turn':'inspect_schedule',agentInstruction:schedule.state==='waiting_for_turn'?'请保存交接进展并结束当前轮次，等待下一条消息。不要调用等待工具占住本轮；App 会在本轮完成且条件满足后发送一次恢复消息。真实用户消息会取消尚未启动的自动恢复。':'请检查现有交接回执；不要重复登记或假定需要再次暂停。',context:contextSnapshot(thread),readiness:{requires:['source_turn_completed','context_ready','fresh_quota','unchanged_intent'],quotaValid:quotaGate.valid,quotaBlocked:quotaGate.blocked,quotaSource:quotaGate.source,quotaReason:quotaGate.reason??null},note:'Registration does not change the active window or end this turn. Finish at a checkpoint; the existing scheduler will start at most one continuation.'};
        }else throw contextError('INVALID_ARGUMENT','Expected schedule, list or cancel.','fix_request');
      }
      else if(operation==='context-operation'){
        selectedThread(params.id);
        if(params.action==='list')answer={operations:operations.list(params.id)};
        else if(params.action==='show')answer={operation:operations.get(params.operationId,params.id)};
        else if(params.action==='cancel')answer={operation:operations.cancel(params.operationId,params.id)};
        else throw contextError('INVALID_ARGUMENT','Expected list, show or cancel.','fix_request');
      }
      else if(operation==='speed-report'){
        selectedThread(params.id);const limit=params.limit??20;if(!Number.isInteger(limit)||limit<1||limit>200)throw contextError('INVALID_ARGUMENT','Limit must be 1–200.','fix_request');
        const report=speedReport(params.id,await contextStatistics.speedReport(params.id,params.refresh===true),limit);answer=params.summary===true?{id:report.id,metric:report.metric,comparison:report.comparison,groups:report.groups,notes:report.notes}:report;
      }
      else if(codexRestore.active&&['account-switch','install-update','task-queue','quota-activation'].includes(operation)&&params.action!=='status')throw Error('请先完成或取消 Codex 恢复');
      else if(codexModelRefresh&&['account-switch','codex-backups','task-queue','quota-activation','shutdown'].includes(operation)&&!['list','status'].includes(params.action))throw Error('正在刷新 Codex 模型列表');
      else if(operation==='account-switch'){if(queueAccountAuto.state().busy&&params.action!=='status')throw Error('自动切换正在进行，请稍后重试');if(params.action==='preflight')answer={blockers:switchBlockers()};else{const result=await accountSwitcher.command(params);if(params.action==='switch'){await quota.sync();queueAccountAuto.retarget(params.id);}answer=accountQuotaViews(result,observedAccountQuota(quota.state())).login;}}
      else if((accountTransition||queueAccountAuto.state().busy)&&['cloud-sync','quota-activation','task-queue','quota-refresh','quota-credit-baseline'].includes(operation)&&!(operation==='task-queue'&&(params.enabled===false&&['monitoring','continuation','enable','account-switch'].includes(params.action)||['stop','disable-all'].includes(params.action))))throw Error('账号切换正在进行，请稍后重试');
      else if(operation==='codex-backups'){if(accountTransition||queueAccountAuto.state().busy)throw Error('请等待账号切换完成');if(powerProtection.busy&&params.action!=='list')throw Error('正在备份，请稍后重试');if(params.action==='capture'){if(codexRestore.active)throw Error('请先完成或取消恢复');const result=await powerProtection.tick();if(result?.errors?.length)throw Error(result.errors[0].error||'备份失败');answer=codexRestore.list();}else answer=await codexRestore.command(params);}
      else if(operation==='cloud-sync')answer=await cloudSync.command(params);
      else if(operation==='task-queue'){if(params.action==='account-switch'){queueAccountAuto.configure(params.enabled);}else{if(params.action==='enable'&&params.enabled&&typeof params.id==='string'&&Object.hasOwn(store.data.threads,params.id)&&!(owners.get(params.id)||[]).length&&queueSupported(params.id))await queueCall(params.id,'queue-prepare',{});taskQueues.command(params);}answer=taskQueueState();}
      else if(operation==='quota-activation'&&params.action==='add-interrupted'){
        const {id}=params;
        if(typeof id!=='string'||!Object.hasOwn(store.data.threads,id)&&!store.metadata.has(id))throw Error('请选择聊天');
        const chat=store.publicThread(id,owners);
        if(chat.ephemeral||chat.canAcceptDirectInput===false||chat.ambiguous)throw Error('聊天不支持直接输入');
        const bridge=bridges.get(queuePeers(id)[0]);
        let anchor=chat.turnId||chat.lastCompletedTurnId;
        if(bridge?.continuationAnchor&&queueSupported(id))anchor=await queueCall(id,'continuation-anchor',{}).catch(()=>anchor);
        if(!anchor)throw Error('请启动或重启 Codex 后继续');
        interrupted.add(chat,anchor);
        answer=reserveState(Object.keys(store.data.threads));
      }
      else if(operation==='quota-activation'&&params.action==='interrupt-selected'){
        const {id,turnId}=params,peers=owners.get(id);
        const chat=store.data.threads[id];
        if(!turnId||chat?.turnId!==turnId||!['active','inProgress'].includes(chat.status)||chat.ephemeral||chat.canAcceptDirectInput===false)throw Error('聊天轮次已变化，请刷新后重试');
        if(peers?.length!==1||!bridges.get(peers[0])?.interruptSelected)throw Error('请启动或重启 Codex 后继续');
        interrupted.watch(chat);
        await peers[0].call('interrupt-selected',{id,turnId},15000);
        answer=reserveState(Object.keys(store.data.threads));
      }
      else if(operation==='quota-activation'&&params.action==='interrupted'){
        if(!Array.isArray(params.items)||!params.items.length||typeof params.dismiss!=='boolean')throw Error('请选择中断的聊天');
        void interrupted.command(params).catch(()=>{});
        answer=reserveState(Object.keys(store.data.threads));
      }
      else if(operation==='quota-activation'&&params.action==='reserve'){reserve.command(params,Object.keys(store.data.threads));enforceReserve();answer=reserveState(Object.keys(store.data.threads));}
      else if(operation==='quota-activation'){answer=quotaActivation.command(params);void quotaActivation.tick().catch(()=>{});}
      else if(operation==='quota-refresh'){await quota.refresh(true);answer=accountQuotaState(true);}
      else if(operation==='quota-credit-baseline')answer=quota.resetCredits(params.id,params.legacy??null);
      else if(operation==='quota-analytics' && params.annual===true){
        const ids=params.accountIds;
        if(ids!=null&&(!Array.isArray(ids)||!ids.length||ids.length>500||ids.some(id=>typeof id!=='string'||id.length>100)))throw Error('Invalid annual accounts');
        const profiles=annualDirectory();
        answer=await quotaAnalytics.report({annual:true,accountIds:ids,timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone,directory:profiles,changes:params.changes});
        const directory=cloudSync.state().accounts;
        for(const account of answer.accounts){
          const match=directory.find(p=>p.id===account.id||p.group===account.id||p.scopes?.includes(account.id));
          if(!match)continue;
          account.label=match.customName||match.label;
          account.plan=profiles.find(p=>p.id===match.id)?.plan;
        }
      }
      else if(operation==='quota-analytics'){
        if(params.days!=null&&![28,56,84].includes(params.days))throw Error('Invalid quota history range');
        if(params.scope!=null&&(typeof params.scope!=='string'||params.scope.length>80))throw Error('Invalid quota history scope');
        if(params.pool!=null&&(typeof params.pool!=='string'||params.pool.length>160))throw Error('Invalid quota pool');
        if(params.model!=null&&(typeof params.model!=='string'||params.model.length>160))throw Error('Invalid quota model');
        if(params.costDate!=null&&(typeof params.costDate!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(params.costDate)||!Number.isFinite(Date.parse(params.costDate))||new Date(params.costDate).toISOString().slice(0,10)!==params.costDate))throw Error('Invalid cost date');
        const timeZone=Intl.DateTimeFormat().resolvedOptions().timeZone;
        if(params.costPeriod!=null&&!COST_PERIODS.includes(params.costPeriod))throw Error('Invalid cost period');
        if((params.costStart!=null||params.costEnd!=null)&&!validCostRange(params.costPeriod,params.costStart,params.costEnd,timeZone))throw Error('Invalid cost time range');
        for(const [key,max] of [['fiveStep',10],['weekStep',5]]){
          const n=params[key];
          if(n!=null&&(!Number.isInteger(n)||n<1||n>max))throw Error('Invalid quota step');
        }
        if(params.balanceSmoothing!=null&&![0,3,5,9,7].includes(params.balanceSmoothing))throw Error('Invalid smoothing window');
        if(params.outlookSmoothing!=null&&![0,3,5,9,7].includes(params.outlookSmoothing))throw Error('Invalid smoothing window');
        if(params.outlookOverlayCount!=null&&(!Number.isSafeInteger(params.outlookOverlayCount)||params.outlookOverlayCount<1||params.outlookOverlayCount>12))throw Error('Invalid overlay cycle count');
        if(params.outlookStart!=null||params.outlookEnd!=null){if(!Number.isSafeInteger(params.outlookStart)||!Number.isSafeInteger(params.outlookEnd)||params.outlookStart<0||params.outlookEnd<=params.outlookStart||params.outlookEnd-params.outlookStart>366*86400000)throw Error('Invalid outlook time range');}
        if(root===defaultRoot())await quota.refresh(params.refresh===true).catch(()=>{});
        answer=await quotaAnalytics.report({days:params.days??28,scope:params.scope,pool:params.pool,model:params.model,outlookOverlayCount:params.outlookOverlayCount,outlookSmoothing:params.outlookSmoothing,fiveStep:params.fiveStep,weekStep:params.weekStep,balanceSmoothing:params.balanceSmoothing,outlookStart:params.outlookStart,outlookEnd:params.outlookEnd,costDate:params.costDate,costStart:params.costStart,costEnd:params.costEnd,costPeriod:params.costPeriod,refresh:params.refresh===true,timeZone});
      }
      else if(operation==='shutdown'){if(Object.values(store.data.threads).some(t=>t.phase==='reloading'))throw Error('A budget transaction is still active');answer={ok:true};setTimeout(shutdown,100).unref();}
      else if(operation==='check-update')answer=await updater.check(true);
      else if(operation==='install-update')answer=await updater.install();
      else if(operation==='cost-pricing'){
        answer=setCostPricingMode(params.mode);
        pricingMode=answer.mode;
      }
      else if(operation==='refresh-model-prices')answer=await refreshPrices();
      else if(operation==='check-codex-models')answer=await checkModels();
      else if(operation==='refresh-codex-models')answer=await refreshCodexModels(params);
      else if(operation==='scan'){await store.scanLocal();answer=state();}
      else if(operation==='statistics'){
        if(!Object.hasOwn(store.data.threads,params.id))throw new Error('未找到所选聊天');
        answer=await contextStatistics(params.id,params.refresh===true);
        if(answer.responses?.length&&fs.existsSync(path.join(root,'quota-history.sqlite'))){
          // A busy history worker must not hold up the response chart.
          let timer;
          const estimates=await Promise.race([
            quotaAnalytics.responseQuotas(answer.responses,params.refresh===true,accountAliases(cloudSync.state().accounts||[])).catch(()=>null),
            new Promise(resolve=>{timer=setTimeout(()=>resolve(null),600);})
          ]).finally(()=>clearTimeout(timer));
          if(estimates?.some(q=>q.responseAccount||q.accountChanged||q.fiveQuotaPercent!=null||q.weeklyQuotaPercent!=null))answer={...answer,responses:answer.responses.map((r,i)=>({...r,...estimates[i]}))};
        }
      }
      else if(operation==='context-reminders'){
        if(params.action==='defaults')answer=contextReminders.defaults();
        else if(params.action==='preview')answer=contextReminders.preview(params.config,typeof params.id==='string'&&Object.hasOwn(store.data.threads,params.id)?publicThread(params.id,undefined,false):null);
        else if(params.action==='configure')answer=contextReminders.configure(params.config,params.expectedRevision);
        else if(params.action==='set-operation-notifications')answer=contextReminders.setOperationNotifications(params.enabled);
        else if(params.action==='take-operation-notifications')answer=contextReminders.takeOperationNotifications();
        else if(params.action==='log'){
          if(typeof params.id!=='string'||!params.id||params.id.length>180)throw Error('无效的聊天开关');
          answer={events:contextReminders.log(params.id).map(event=>{
            if(!event.operationId)return event;
            try{return {...event,state:operations.get(event.operationId,params.id).state};}catch{return event;}
          })};
        }
        else if(params.action==='set-all-chats')answer=contextReminders.setAllChats(params.enabled);
        else if(params.action==='set-chat'){
          if(typeof params.id!=='string'||(!Object.hasOwn(store.data.threads,params.id)&&!store.catalogRows?.has(params.id)))throw Error('未找到所选聊天');
          answer=contextReminders.setChatEnabled(params.id,params.enabled);
        }
        else answer=contextReminders.setEnabled(params.enabled);
      }
      else if(operation==='compensation'){compensation.setEnabled(params.enabled);answer=state().compactionCompensation;}
      else if(operation==='extension')answer=await handle(null,'setContextExtension',params);
      else if(operation==='defaults')answer=await handle(null,'setNewChatDefaults',params);
      else if(operation==='runtime-fix')answer=runtimeFix.setEnabled(params.enabled,undefined,[...bridges.values()]);
      else if(operation==='preflight')answer=await handle(null,'preflight',params);
      else if(operation==='policy')answer=params.track===true?await trackedPolicy(params):await handle(null,'setPolicy',params);
      else if(operation==='clear')answer=await handle(null,'clearPolicy',params);
      else if(operation==='compact')answer=params.track===true?await trackedCompact(params):await handle(null,'compact',params);
      else{res.writeHead(404);res.end();return;}
      let serialized;
      if(route==='/context-stats'){
        serialized=statisticsJSON.get(answer);if(serialized==null){serialized=JSON.stringify(answer);statisticsJSON.set(answer,serialized);}
      }else serialized=JSON.stringify(answer);
      res.writeHead(200,{'Content-Type':'application/json; charset=utf-8'});res.end(serialized);
    }catch(error){res.writeHead(400,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify({error:error.message,...(error.code?{code:error.code}:{}),...(error.nextAction?{nextAction:error.nextAction}:{}),...(error.operationId?{operationId:error.operationId}:{})}));}
  });
  await new Promise((resolve,reject)=>{web.once('error',reject);web.listen(0,'127.0.0.1',resolve);});
  atomicJSON(path.join(root,'connection.json'),{port:web.address().port,token,pid:process.pid,script:fileURLToPath(import.meta.url),executable:process.execPath,buildId});
  const cleanup=()=>{try{cleanupOldRuntimes();}catch{}};
  const cleanupStart=setTimeout(cleanup,30000);cleanupStart.unref();
  const cleanupTimer=setInterval(cleanup,5*60*1000);cleanupTimer.unref();
  const scanTimer=setInterval(()=>{store.setRequiredIds(criticalThreadIds());store.refreshMetadata();},15000);scanTimer.unref();
  if(root===defaultRoot()){
    checkMissingPrices();
    modelPriceTimer=setInterval(checkMissingPrices,60000);modelPriceTimer.unref();
  }
  web.once('close',()=>{clearInterval(modelPriceTimer);contextReminders.flushLog();clearInterval(creditsTimer);clearInterval(reserveTimer);queueAccountAuto.close();clearInterval(accountAutoTimer);accountSwitcher.close();clearInterval(activationTimer);quotaActivation.close();cloudSync.close();clearTimeout(analyticsTimer);quotaAnalytics.close();taskQueues.close();});
  const shutdown=()=>{responseSpeeds.close();contextStatistics.close();contextReminders.flushLog();try{store.flush();}catch{}for(const p of bridges.keys())p.socket.destroy();ipcServer.close();web.close();try{prepareEndpoint(socketPath);}catch{}try{fs.unlinkSync(path.join(root,'connection.json'));}catch{};process.exit(0);};
  process.once('SIGTERM',shutdown);process.once('SIGINT',shutdown);
  return {ipcServer,web,store};
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){ensureRoot();process.chdir(root);startDaemon().catch(error=>{process.stderr.write(error.message+'\n');process.exitCode=1;});}
