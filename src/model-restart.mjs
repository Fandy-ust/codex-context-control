import {randomUUID} from 'node:crypto';
import {setTimeout as wait} from 'node:timers/promises';
import {accountDesktopExecutable,accountProcesses} from './account-processes.mjs';
import {accountTaskBlockers} from './core/account-switch-blockers.mjs';

export function desktopPid(executable=accountDesktopExecutable(),processes=accountProcesses()){
  if(!executable)return null;
  const matches=processes.filter(p=>p.executable.toLowerCase()===executable.toLowerCase()&&!/(?:^|\s)--type[= ]/.test(p.command??''));
  return matches.length===1?matches[0].pid:null;
}

// Never terminate unrelated CLIs, IDEs, or helper processes by name.
export function createModelRestart({bridges,queues,threads,launch,busy,identify=desktopPid,stop=pid=>process.kill(pid,'SIGTERM'),sleep=wait}){
  let prompt;
  const manual={restart:'manual'};
  const active=()=>threads().filter(t=>['active','inProgress','in_progress'].includes(t.status));
  const signature=()=>JSON.stringify(active().map(t=>[t.id,t.turnId]).sort());
  return async function restart(token){
    const previous=prompt;
    prompt=null;
    if(busy()||bridges.size!==1)return manual;
    const [[peer,entry]]=bridges;
    if(!entry.modelListVersion||!entry.accountSwitchVersion||!entry.nativePid)return manual;
    const unchanged=()=>bridges.size===1&&bridges.get(peer)===entry&&!busy();
    const pid=identify();
    if(!pid)return manual;
    if(token&&(!previous||token!==previous.token||previous.peer!==peer||previous.pid!==pid||Date.now()>previous.expires))return manual;
    const resume=await queues.suspend();
    let prepared=false;
    try{
      if(!unchanged())return manual;
      const tasks=queues.list();
      const blockers=accountTaskBlockers({tasks:{...tasks,monitoringEnabled:false}});
      if(blockers.length||threads().some(t=>['compacting','reloading'].includes(t.phase)))return manual;
      if(active().length){
        if(!entry.creditsStopVersion||active().some(t=>!t.turnId))return manual;
        if(!token){
          prompt={token:randomUUID(),pid,peer,turns:signature(),expires:Date.now()+120000};
          return {restart:'busy',token:prompt.token};
        }
        if(previous.turns!==signature())return manual;
        const result=await peer.call('credits-stop',{expectedTurns:previous.turns},8000);
        if(result.failed||!result.targeted)return manual;
        if(tasks.monitoringEnabled&&tasks.queues.some(q=>q.enabled))queues.command({action:'monitoring',enabled:false});
        for(let n=0;n<40&&active().length;n++)await sleep(100);
        if(active().length||!unchanged())return manual;
      }
      // The bridge checks in-flight requests and blocks new turns until released.
      prepared=true;
      await peer.call('account-prepare',{},5000);
      if(!unchanged()||active().length||identify()!==pid)return manual;
      stop(pid);
      for(let n=0;n<60;n++){
        await sleep(100);
        if(!bridges.has(peer)){
          if(bridges.size)return manual;
          const current=identify();
          if(current===pid)continue;
          if(!current)await launch();
          return {restart:'restarted'};
        }
      }
      return manual;
    }finally{
      if(prepared&&bridges.has(peer))await peer.call('account-release',{},2000).catch(()=>{});
      resume();
    }
  };
}
