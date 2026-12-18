import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

test('quota stops are confirmed via IPC and resume in the original local thread under a new login',async()=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'interrupt-http-')),home=path.join(temp,'codex'),control=path.join(temp,'control');
 fs.mkdirSync(home);fs.mkdirSync(control);
 process.env.CONTEXT_CONTROL_HOME=control;process.env.CONTEXT_CONTROL_CODEX_HOME=home;
 process.env.CONTEXT_CONTROL_REAL_CODEX=process.execPath;
 const {startDaemon}=await import('../src/daemon.mjs'),d=await startDaemon();
 const {connect,request}=await import('../src/ipc.mjs');
 const chat={id:'test',name:'active',turnId:'t',status:'active'};
 const calls=[];
 const peer=await connect(async(op,p)=>{
  calls.push(op);
  if(op==='credits-stop'){
   await peer.call('updateThread',{...chat,status:'idle',lastCompletedTurnId:'t',lastTurnStatus:'interrupted'});
   return {failed:0,targeted:1};
  }
  if(op==='resume-interrupted'){
   assert.equal(p.id,chat.id);assert.equal(p.turnId,chat.turnId);
   return {turnId:'next',executionId:p.executionId};
  }
  throw Error(op);
 });
 try{
  const state=async()=>(await request('state')).quotaReserve;
  const c=JSON.parse(fs.readFileSync(path.join(control,'connection.json')));
  const post=async body=>{
   const r=await fetch('http://127.0.0.1:'+c.port+'/quota/activation',{method:'POST',headers:{authorization:'Bearer '+c.token},body:JSON.stringify(body)});
   assert.equal(r.status,200);return r.json();
  };
  const quota=(email,usedPercent)=>peer.call('observeQuota',{account:{type:'chatgpt',email},observedAt:Date.now(),rateLimitsByLimitId:{codex:{primary:{usedPercent,windowDurationMins:300,resetsAt:Math.floor(Date.now()/1000)+300}}}});
  await peer.call('registerBridge',{version:'0.28.35',taskQueueVersion:4,resumeInterrupted:true,creditsStopVersion:1});
  await peer.call('updateThread',chat);await quota('a@example.test',96);
  await post({action:'reserve',key:'five',value:10});
  for(let i=0;i<40&&!(await state()).interrupted.length;i++)await new Promise(r=>setTimeout(r,50));
  const a=await state();assert.equal(a.interrupted.length,1);
  await post({action:'interrupted',items:a.interrupted,login:a.login,dismiss:false});
  assert.equal((await state()).interrupted.length,1);assert.ok(!calls.includes('resume-interrupted'));
  await quota('b@example.test',20);
  const b=await state();assert.notEqual(a.login,b.login);assert.equal(b.interrupted.length,1);
  await post({action:'interrupted',items:b.interrupted,login:b.login,dismiss:false});
  for(let i=0;i<40&&(await state()).interrupted.length;i++)await new Promise(r=>setTimeout(r,50));
  assert.deepEqual((await state()).interrupted,[]);assert.equal(calls.filter(x=>x==='resume-interrupted').length,1);
 }finally{
  peer.socket.destroy();d.web.closeAllConnections();await new Promise(r=>d.web.close(r));await new Promise(r=>d.ipcServer.close(r));
  fs.rmSync(temp,{recursive:true,force:true,maxRetries:10,retryDelay:100});
 }
});
