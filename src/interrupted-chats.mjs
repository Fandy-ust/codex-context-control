import {randomUUID} from 'node:crypto';

// The local thread and interrupted turn are the identity. No account, prompts
// or credentials are copied into this file or the cloud reserve document.
export function createInterruptedChats({load,save,resume,now=Date.now}){
 const entries=new Map(),busy=new Set();
 for(const item of load()??[]){
  if(typeof item?.id!=='string'||typeof item.turnId!=='string')continue;
  entries.set(item.id,item);
 }
 const persist=()=>save([...entries.values()]);
 function watch(chat,recovery=null){
  if(!chat?.id||!chat.turnId||!['active','inProgress'].includes(chat.status)||chat.ephemeral||chat.canAcceptDirectInput===false)return;
  if(entries.get(chat.id)?.turnId===chat.turnId)return;
  entries.set(chat.id,{id:chat.id,turnId:chat.turnId,name:chat.name||chat.id,at:now(),confirmed:false,recovery,
   executionId:chat.automaticTask?.turnId===chat.turnId?chat.automaticTask.executionId:null});
  persist();
 }
 function add(chat,turnId,recovery=null){
  if(!chat?.id||typeof turnId!=='string'||!turnId||chat.ephemeral||chat.canAcceptDirectInput===false||busy.has(chat.id))return;
  const existing=entries.get(chat.id);
  if(existing?.confirmed&&existing.turnId===turnId)return;
  entries.set(chat.id,{id:chat.id,turnId,name:chat.name||chat.id,at:now(),confirmed:true,added:true,recovery});
  persist();
 }
 function observe(chat,policy){
  if(policy&&chat.turnId&&chat.usageLimitTurnId===chat.turnId&&chat.lastCompletedTurnId===chat.turnId&&chat.lastTurnStatus==='failed'){
   if(entries.get(chat.id)?.turnId===chat.turnId&&entries.get(chat.id).confirmed)return;
   const recovery=blockedRecovery(policy,true);
   watch({...chat,status:'active'},recovery);
   const failed=entries.get(chat.id);
   if(failed?.turnId===chat.turnId){Object.assign(failed,{confirmed:true,usageLimit:true,recovery});persist();}
   return;
  }
  const item=entries.get(chat.id);
  if(!item)return;
  if(item.added&&(!chat.turnId||chat.turnId===item.turnId))return;
  if(!item.added&&chat.lastCompletedTurnId===item.turnId&&chat.lastTurnStatus===(item.usageLimit?'failed':'interrupted')&&(!chat.turnId||chat.turnId===item.turnId)){
   if(!item.confirmed){item.confirmed=true;item.at=now();persist();}
  }else if(!item.added&&chat.lastCompletedTurnId===item.turnId&&chat.lastTurnStatus||
    chat.turnId&&chat.turnId!==item.turnId&&(['active','inProgress'].includes(chat.status)||chat.lastCompletedTurnId===chat.turnId)){
   entries.delete(chat.id);persist();
  }
 }
 const list=()=>[...entries.values()].filter(x=>x.confirmed).sort((a,b)=>b.at-a.at)
  .map(({id,turnId,name,at,error})=>({id,turnId,name,at,error,busy:busy.has(id)}));
 async function command({items,dismiss=false,login},automatic=false){
  if(!Array.isArray(items)||!items.length||typeof dismiss!=='boolean')throw Error('请选择中断的聊天');
  const batch=[];
  for(const target of items){
   const item=entries.get(target?.id);
   if(!item?.confirmed||item.turnId!==target.turnId||busy.has(item.id))continue;
   busy.add(item.id);batch.push(item);
  }
  async function run(){
   while(batch.length){
    const item=batch.shift();
    try{
     if(entries.get(item.id)!==item)continue;
     if(automatic){
      // Never replay an uncertain submission after a crash or timeout.
      item.autoAttempted=true;persist();
     }
     if(!dismiss)await resume(item,randomUUID(),login,automatic);
     if(entries.get(item.id)===item)entries.delete(item.id);
    }catch(error){item.error=String(error.message||'请检查聊天后重试').slice(0,180);}
    finally{busy.delete(item.id);persist();}
   }
  }
  await Promise.all(Array.from({length:Math.min(4,batch.length)},run));
  return list();
 }
 async function recover(policy,ready){
  if(!policy.autoResume||!policy.login||policy.blocked||busy.size)return;
  const items=[...entries.values()].filter(item=>item.confirmed&&!item.autoAttempted&&!item.error&&
   quotaRecovered(item.recovery,policy)&&ready(item));
  if(items.length)await command({items,login:policy.login},true);
 }
 return {watch,add,observe,list,command,recover,busy:()=>busy.size>0};
}

export function blockedRecovery(policy,native=false){
 if(!policy.login)return null;
 if(!native)return recoveryTarget(policy)??{login:policy.login,limits:{}};
 const resets=policy.periods.filter(p=>p.known).map(p=>p.reset*1000);
 return {login:policy.login,limits:{},retryAfter:resets.length?Math.min(...resets):Number.MAX_SAFE_INTEGER};
}

export function recoveryTarget(policy,queueWindows=[]){
 const limits={};
 for(const p of policy.periods){
  if(p.known&&(p.hit||p.remaining===0))limits[p.key]=p.hit?policy[p.key]:0;
 }
 for(const w of queueWindows)if(w.remaining<=w.reserve){
  const key=w.name==='fiveHour'?'five':'week';
  limits[key]=Math.max(limits[key]??0,w.reserve);
 }
 return policy.login&&Object.keys(limits).length?{login:policy.login,limits}:null;
}

export function quotaRecovered(target,policy){
 if(!target||!policy.login||!policy.autoResume||policy.pending||policy.blocked)return false;
 const switched=target.login!==policy.login;
 if(switched&&!policy.verifiedSwitch||!switched&&target.retryAfter>Date.now())return false;
 const limits=switched?{}:target.limits;
 if(!policy.periods.some(p=>p.known))return false;
 return Object.keys(limits).every(key=>policy.periods.some(p=>p.key===key&&p.known&&p.remaining>limits[key]))&&
  policy.periods.every(p=>p.known?p.remaining>Math.max(0,policy.enabled?policy[p.key]:0):!p.reset&&!policy[p.key]);
}
