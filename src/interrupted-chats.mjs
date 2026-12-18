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
 function watch(chat){
  if(!chat?.id||!chat.turnId||!['active','inProgress'].includes(chat.status)||chat.ephemeral||chat.canAcceptDirectInput===false)return;
  if(entries.get(chat.id)?.turnId===chat.turnId)return;
  entries.set(chat.id,{id:chat.id,turnId:chat.turnId,name:chat.name||chat.id,at:now(),confirmed:false,
   executionId:chat.automaticTask?.turnId===chat.turnId?chat.automaticTask.executionId:null});
  persist();
 }
 function observe(chat){
  const item=entries.get(chat.id);
  if(!item)return;
  if(chat.lastCompletedTurnId===item.turnId&&chat.lastTurnStatus==='interrupted'&&(!chat.turnId||chat.turnId===item.turnId)){
   if(!item.confirmed){item.confirmed=true;item.at=now();persist();}
  }else if(chat.lastCompletedTurnId===item.turnId&&chat.lastTurnStatus||
    chat.turnId&&chat.turnId!==item.turnId&&(['active','inProgress'].includes(chat.status)||chat.lastCompletedTurnId===chat.turnId)){
   entries.delete(chat.id);persist();
  }
 }
 const list=()=>[...entries.values()].filter(x=>x.confirmed).sort((a,b)=>b.at-a.at)
  .map(({id,turnId,name,at,error})=>({id,turnId,name,at,error,busy:busy.has(id)}));
 async function command({items,dismiss=false,login}){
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
     if(!dismiss)await resume(item,randomUUID(),login);
     if(entries.get(item.id)===item)entries.delete(item.id);
    }catch(error){item.error=String(error.message||'请检查聊天后重试').slice(0,180);}
    finally{busy.delete(item.id);persist();}
   }
  }
  await Promise.all(Array.from({length:Math.min(4,batch.length)},run));
  return list();
 }
 return {watch,observe,list,command,busy:()=>busy.size>0};
}
