import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
test('live reserve recovery resumes the exact interrupted turn once',async()=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'resume-http-')),control=path.join(temp,'control'),home=path.join(temp,'home');
 fs.mkdirSync(home);fs.mkdirSync(control);
 process.env.CONTEXT_CONTROL_HOME=control;process.env.CONTEXT_CONTROL_CODEX_HOME=home;process.env.CONTEXT_CONTROL_REAL_CODEX=process.execPath;
 const {startDaemon}=await import('../src/daemon.mjs'),d=await startDaemon();
 const {connect,request}=await import('../src/ipc.mjs');
 const calls=[];
 assert.ok(d);
 const peer=await connect(async(op,p)=>{
  calls.push({op,p});
  if(op==='continuation-anchor')return 'last';
  if(op==='resume-interrupted')return {turnId:'next',executionId:p.executionId};
  return {targeted:1,failed:0};
 });
 try{
  const c=JSON.parse(fs.readFileSync(path.join(control,'connection.json')));
  const set=async(key,value,body={action:'reserve',key,value})=>{
   const r=await fetch('http://127.0.0.1:'+c.port+'/quota/activation',{method:'POST',headers:{authorization:'Bearer '+c.token},body:JSON.stringify(body)});
   assert.equal(r.status,200);return r.json();
  };
  const observe=usedPercent=>peer.call('observeQuota',{observedAt:Date.now(),account:{email:'example@example.test',type:'chatgpt'},rateLimitsByLimitId:{codex:{primary:{windowDurationMins:300,usedPercent,resetsAt:Math.floor(Date.now()/1000)+3600}}}});
  await peer.call('registerBridge',{pid:process.pid,taskQueueVersion:4,resumeInterrupted:true,continuationAnchor:true,creditsStopVersion:1});
  const chat={id:'sample',turnId:'first',status:'active'};
  await peer.call('updateThread',chat);
  await observe(99);
  await set('five',2);
  assert.ok(calls.some(x=>x.op==='credits-stop'));
  await peer.call('updateThread',{...chat,status:'idle',lastCompletedTurnId:'first',lastTurnStatus:'interrupted'});
  assert.equal((await set('autoResume',true)).interrupted.length,1);
  await new Promise(r=>setTimeout(r,20));
  await observe(10);
  for(let i=0;i<100&&(await request('state')).quotaReserve.interrupted.length;i++)await new Promise(r=>setTimeout(r,50));
  assert.deepEqual((await request('state')).quotaReserve.interrupted,[]);
  assert.deepEqual(calls.filter(x=>x.op==='resume-interrupted').map(x=>[x.p.id,x.p.turnId]),[['sample','first']]);
  const idle={id:'idle',status:'idle',turnId:'last',lastCompletedTurnId:'last',lastTurnStatus:'completed'};
  await peer.call('updateThread',idle);
  const manual=await set(null,null,{action:'add-interrupted',id:'idle'});
  assert.equal(manual.interrupted[0].id,'idle');
  await observe(99);
  await peer.call('updateThread',{...idle,id:'rejected',blockedSend:{anchor:'last',native:false}});
  await peer.call('updateThread',{...idle,id:'rejected'});
  assert.equal((await request('state')).quotaReserve.interrupted.length,2);
  await new Promise(r=>setTimeout(r,20));
  await observe(10);
  for(let i=0;i<100&&(await request('state')).quotaReserve.interrupted.length>1;i++)await new Promise(r=>setTimeout(r,50));
  assert.deepEqual((await request('state')).quotaReserve.interrupted.map(x=>x.id),['idle']);
  assert.deepEqual(calls.filter(x=>x.op==='resume-interrupted'&&x.p.added).map(x=>x.p.id),['rejected']);
 }finally{
  peer.socket.destroy();d.web.closeAllConnections();await new Promise(r=>d.web.close(r));await new Promise(r=>d.ipcServer.close(r));
  fs.rmSync(temp,{recursive:true,force:true,maxRetries:10,retryDelay:100});
 }
});
