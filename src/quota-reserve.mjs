import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {atomicJSON,readJSON} from './paths.mjs';
import {normalizeQuota} from './account-quota.mjs';

const defaults={enabled:true,force:true,stopRunning:true,five:0,week:0};
const duration={five:300,week:10080};
const valid=(key,value)=>key==='enabled'||key==='force'||key==='stopRunning'?typeof value==='boolean':
 /^chat-[a-f0-9]{64}$/.test(key)?typeof value==='boolean':
 Object.hasOwn(duration,key)?Number.isInteger(value)&&value>=0&&value<=100:
 /^pause-(five|week|current)-[a-f0-9]{32}$/.test(key)&&Number.isSafeInteger(value)&&value>=0;
const file=home=>path.join(home,'quota-reserve.json');
function settings(doc){
 return Object.fromEntries(Object.entries(defaults).map(([k,v])=>[k,valid(k,doc[k]?.value)?doc[k].value:v]));
}
function pauseKey(key,account){
 const id=account?.profileId||account?.id||account?.email?.toLowerCase();
 return id?'pause-'+key+'-'+createHash('sha256').update(id).digest('hex').slice(0,32):null;
}

function chatKey(login,id){
 if(!login||typeof id!=='string'||!id.trim()||id.length>180)return null;
 return 'chat-'+createHash('sha256').update(JSON.stringify([login,id])).digest('hex');
}
function skips(doc,login,id){
 const key=chatKey(login,id);
 return !!key&&doc[key]?.value===true;
}

export function reserveView(doc,snapshot,now=Date.now()){
 const config=settings(doc),account=snapshot?.account;
 const pool=snapshot&&normalizeQuota(snapshot).find(b=>b.id==='codex');
 const windows=[pool?.primary,pool?.secondary].filter(Boolean);
 const pro=/^pro(?:$|[_-])/i.test(account?.planType||snapshot?.rateLimitsByLimitId?.codex?.planType||'');
 const periods=[];
 for(const [key,minutes] of Object.entries(duration)){
  if(key==='five'&&pro)continue;
  const w=windows.find(w=>w.windowDurationMins===minutes);
  const reset=w?.resetsAt||0,known=!!account&&reset*1000>now;
  const paused=known&&doc[pauseKey(key,account)]?.value===reset;
  const hit=known&&config.enabled&&!paused&&config[key]>0&&w.remainingPercent<=config[key];
  periods.push({key,reset,known,paused,hit,remaining:known?w.remainingPercent:null});
 }
 const until=doc[pauseKey('current',account)]?.value||0;
 const bypass=until*1000>now;
 const reached=periods.some(p=>p.hit);
 const pending=!!snapshot?.afterSwitch&&config.enabled&&periods.some(p=>config[p.key]>0&&!p.known&&!p.reset);
 return {...config,periods,reached,pending,bypass,until:bypass?until:0,blocked:!bypass&&(pending||reached)&&config.force,login:pauseKey('week',account)?.slice(-32)??null};
}

export {reserveMessage} from './core/quota-reserve-message.mjs';
export function scopedReading(snapshot,login){
 if(!login?.id)return snapshot;
 if(login.initial&&(!snapshot||snapshot.observedAt<login.initial.observedAt))snapshot=login.initial;
 const matches=snapshot?.account?.profileId===login.id||
   (!snapshot?.account?.profileId&&snapshot?.account?.email?.toLowerCase()===login.email?.toLowerCase()&&snapshot.observedAt>=login.at);
 const account={type:'chatgpt',profileId:login.id,email:login.email,planType:login.plan};
 if(!snapshot||!matches||snapshot.observedAt<login.at)return {account,afterSwitch:login.switched===true};
 return {...snapshot,account:{...account,...snapshot.account,profileId:login.id},afterSwitch:login.switched===true};
}
export function createReserveLogin(home,passive){
 const target=path.join(home,'quota-reserve-login.json');
 let login=readJSON(target,null);
 function bind(profile,observation,switched=false){
  if(!profile?.id||(!switched&&login?.id===profile.id))return;
  const {id,email,plan}=profile;
  login={id,email,plan,switched,at:switched?(observation?.observedAt??Date.now()):0};
  if(switched){
   passive.invalidate();
   if(observation&&passive.observe(observation))login.initial=passive.read();
  }
  atomicJSON(target,login);
 }
 function observe(value){
  if(login&&(typeof value.account?.email!=='string'||value.account.email.toLowerCase()!==login.email.toLowerCase()||
     value.account.profileId&&value.account.profileId!==login.id))return false;
  if(login&&value.observedAt<login.at)return false;
  if(!passive.observe(login?{...value,account:{...value.account,profileId:login.id}}:value))return false;
  if(login?.initial){delete login.initial;atomicJSON(target,login);}
  return true;
 }
 function read(){
  let value=null;
  try{value=passive.read();}catch{}
  return scopedReading(value,login);
 }
 function invalidate(){
  if(login&&!login.initial){
   const last=read();
   if(last?.observedAt){login.initial=last;atomicJSON(target,login);}
  }
  passive.invalidate();
 }
 return {read,bind,observe,invalidate};
}
export function turnReserve(home,snapshot,threadId){
 try{
  const doc=readJSON(file(home),{});
  if(!doc.five&&!doc.week)return false;
  const blocked=reading=>{
   const policy=reserveView(doc,reading);
   return policy.blocked&&!skips(doc,policy.login,threadId);
  };
  const shared=readJSON(path.join(home,'passive-quota.json'),null);
  const login=readJSON(path.join(home,'quota-reserve-login.json'),null);
  if(login){
   const newer=snapshot?.observedAt>Math.max(shared?.observedAt||0,login.initial?.observedAt||0,login.at)&&
    snapshot?.account?.email?.toLowerCase()===login.email.toLowerCase()&&
    (!snapshot.account.profileId||snapshot.account.profileId===login.id);
   return blocked(scopedReading(newer?snapshot:shared,login));
  }
  const identity=a=>a?.account?.email||a?.account?.id;
  if(shared&&(!snapshot||shared.observedAt>snapshot.observedAt&&identity(shared)===identity(snapshot)))snapshot=shared;
  return blocked(snapshot);
 }catch{return false;}
}

export function createQuotaReserve({home,read,now=Date.now,load=()=>readJSON(file(home),{}),save=data=>atomicJSON(file(home),data)}){
 let doc=load();
 // This permission to start turns belongs to this device, never cloud sync.
 const localFile=home&&path.join(home,'interrupted-auto-resume.json');
 let autoResume=localFile?readJSON(localFile,false)===true:false;
 const snapshot=()=>{try{return read();}catch{return null;}};
 const state=(ids=[])=>{
  const policy=reserveView(doc,snapshot(),now());
  return {...policy,autoResume,skippedChats:ids.filter(id=>skips(doc,policy.login,id))};
 };
 const blocked=(id,policy=state())=>policy.blocked&&!skips(doc,policy.login,id);
 function merge(remote){
  if(!remote||typeof remote!=='object'||Array.isArray(remote))return;
  const next={...doc};
  for(const [key,row] of Object.entries(remote)){
   if(!valid(key,row?.value)||!Number.isSafeInteger(row.at)||row.at<=0||row.at>now()+300000||
      typeof row.id!=='string'||!/^[-a-f0-9]{36}$/.test(row.id))continue;
   if(key.startsWith('pause-')&&(row.value*1000>now()+8*86400000||row.at<now()-9*86400000))continue;
   const old=next[key];
   if(!old||row.at>old.at||row.at===old.at&&row.id>old.id)next[key]={value:row.value,at:row.at,id:row.id};
  }
  for(const key of Object.keys(next))if(key.startsWith('pause-')&&next[key].at<now()-9*86400000)delete next[key];
  if(JSON.stringify(next)===JSON.stringify(doc))return;
  save(next);doc=next;
 }
 function command({key,value,reset,login,threadId},ids=[]){
  if(key==='autoResume'){
   if(typeof value!=='boolean')throw Error('未知额度设置');
   if(localFile)atomicJSON(localFile,value);
   autoResume=value;
   return state(ids);
  }
  if(key==='skip-chat'){
   if(!login||login!==state().login||typeof value!=='boolean'||!ids.includes(threadId))throw Error('账号或聊天已变化，请刷新后重试');
   key=chatKey(login,threadId);
  }else if(key==='pause-current'){
   const current=state();
   if(!current.login||login!==current.login||typeof value!=='boolean')throw Error('账号已变化，请刷新后重试');
   const available=current.periods.filter(p=>p.known&&current[p.key]>0&&!p.paused);
   const candidates=available.some(p=>p.hit)?available.filter(p=>p.hit):available;
   const end=candidates.length?Math.min(...candidates.map(p=>p.reset)):Math.floor(now()/1000)+3600;
   key=pauseKey('current',snapshot()?.account);value=value?end:0;
  }else if(key==='pause-five'||key==='pause-week'){
   const k=key.slice(6),p=state().periods.find(p=>p.key===k);
   if((login!=null&&login!==state().login)||!p?.known||reset!==p.reset||typeof value!=='boolean')throw Error('额度周期已变化，请刷新后重试');
   key=pauseKey(k,snapshot()?.account);value=value?reset:0;
  }else if(!Object.hasOwn(defaults,key))throw Error('未知额度设置');
  if(!key||!valid(key,value))throw Error('额度保留比例应为 0–100 的整数');
  merge({[key]:{value,at:Math.max(now(),(doc[key]?.at||0)+1),id:randomUUID()}});
  return state(ids);
 }
 return {command,state,blocked,merge,export:()=>structuredClone(doc)};
}
