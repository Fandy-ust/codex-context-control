import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {once} from 'node:events';
import {selectedQuota} from '../src/quota-display.mjs';

test('only the connected source of the displayed quota suppresses the refresh warning',async()=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'passive-http-')),home=path.join(temp,'codex'),control=path.join(temp,'control');fs.mkdirSync(home);fs.mkdirSync(control);
 process.env.CONTEXT_CONTROL_HOME=control;process.env.CONTEXT_CONTROL_CODEX_HOME=home;process.env.CONTEXT_CONTROL_REAL_CODEX=process.execPath;
 const observation={account:{type:'chatgpt',email:'test@example.test'},observedAt:Date.now()-120000,rateLimitsByLimitId:{codex:{primary:{usedPercent:20,windowDurationMins:300,resetsAt:Math.floor(Date.now()/1000)+3600}}}};
 fs.writeFileSync(path.join(control,'passive-quota.json'),JSON.stringify(observation));
 const {startDaemon}=await import('../src/daemon.mjs'),d=await startDaemon();
 const {connect,request}=await import('../src/ipc.mjs');let source,other;
 try{
  const c=JSON.parse(fs.readFileSync(path.join(control,'connection.json'))),headers={authorization:`Bearer ${c.token}`};
  assert.equal((await request('state')).costPricingMode,'api');
  const reserve=await fetch(`http://127.0.0.1:${c.port}/quota/activation`,{method:'POST',headers,body:JSON.stringify({action:'reserve',key:'week',value:22})});
  assert.equal(reserve.status,200);assert.equal((await reserve.json()).week,22);
  assert.equal((await request('state')).quotaReserve.week,22);
  const setPricing=mode=>fetch(`http://127.0.0.1:${c.port}/models/prices/mode`,{method:'POST',headers,body:JSON.stringify({mode})});
  assert.deepEqual(await (await setPricing('flat')).json(),{mode:'flat'});
  assert.equal((await request('state')).costPricingMode,'flat');
  assert.equal((await import('../src/model-prices.mjs')).costPricingMode(),'flat');
  assert.equal((await setPricing('unknown')).status,400);
  assert.equal((await request('state')).costPricingMode,'flat');
  const response=await fetch(`http://127.0.0.1:${c.port}/quota`,{method:'POST',headers,body:'{}'});assert.equal(response.status,200);
  assert.equal((await response.json()).displayStale,true,'persisted cache is not a live synchronization');
  source=await connect();await assert.rejects(source.call('observeQuota',observation),/未注册/);
  await source.call('registerBridge',{pid:process.pid});other=await connect();await other.call('registerBridge',{pid:process.pid});
  assert.equal((await request('state')).quota.displayStale,true,'a connection without a matching observation is insufficient');
  await source.call('observeQuota',{...observation,account:null});assert.equal((await request('state')).quota.displayStale,true,'rejected snapshots cannot confirm synchronization');
  await source.call('observeQuota',observation);
  let state=await request('state');assert.equal(state.quota.updatedAt,observation.observedAt);assert.equal(state.quota.stale,true);assert.equal(state.quota.displayStale,false);
  const next={...observation,observedAt:Date.now(),rateLimitsByLimitId:{codex:{...observation.rateLimitsByLimitId.codex,primary:{...observation.rateLimitsByLimitId.codex.primary,usedPercent:59}}}};
  await source.call('observeQuota',next);state=await request('state');
  const configureReserve=async(key,value)=>{const res=await fetch(`http://127.0.0.1:${c.port}/quota/activation`,{method:'POST',headers,body:JSON.stringify({action:'reserve',key,value})});assert.equal(res.status,200);return res.json();};
  await configureReserve('stopRunning',false);
  const policy=await configureReserve('five',41);
  assert.equal(policy.blocked,true);
  const prompt=()=>request('contextReminderHook',{hook_event_name:'UserPromptSubmit',session_id:'new-task'});
  assert.equal((await prompt()).decision,'block');
  await configureReserve('force',false);
  assert.deepEqual(await prompt(),{});
  await configureReserve('five',0);
  assert.equal(state.quota.buckets[0].primary.remainingPercent,41,'client notifications must bypass the ten-second local refresh throttle');
  await source.call('observeQuota',{...next,observedAt:next.observedAt+1,rateLimitsByLimitId:{codex:{...next.rateLimitsByLimitId.codex,primary:{...next.rateLimitsByLimitId.codex.primary,usedPercent:60}}}});
  state=await request('state');assert.equal(state.quota.buckets[0].primary.remainingPercent,40,'consecutive notifications update without waiting for a polling tick');
  const latest={...next,observedAt:next.observedAt+1,rateLimitsByLimitId:{codex:{...next.rateLimitsByLimitId.codex,primary:{...next.rateLimitsByLimitId.codex.primary,usedPercent:60}}}};
  const closed=once(source.socket,'close');source.socket.destroy();await closed;
  for(let i=0;i<20;i++){state=await request('state');if(state.bridgeCount===1)break;await new Promise(r=>setTimeout(r,10));}
  assert.equal(state.bridgeCount,1);assert.equal(state.quota.displayStale,true,'an unrelated remaining bridge cannot hide a source disconnect');
  await other.call('observeQuota',latest);assert.equal((await request('state')).quota.displayStale,false,'reconnected sources may replay their latest snapshot');
  await other.call('observeQuota',{invalidated:true});state=await request('state');
  assert.equal(state.quota.displayStale,true);
  assert.deepEqual(state.quota.buckets,[]);
  assert.equal(state.quota.updatedAt,null);
  assert.equal(state.quota.stale,true,'the retained display must not qualify as live quota');
  assert.equal(selectedQuota(state.quota,'codex').primary.remainingPercent,40);
  const refreshed=await fetch(`http://127.0.0.1:${c.port}/quota`,{method:'POST',headers,body:'{}'});
  assert.equal(refreshed.status,200);
  const cached=await refreshed.json();
  assert.equal(selectedQuota(cached,'codex').primary.remainingPercent,40,'manual refresh without a new observation retains the displayed number');
  assert.equal(cached.displayFallback.updatedAt,latest.observedAt, 'retained data keeps the original client observation time');
  assert.equal(cached.displayStale,true,'refreshing the local cache cannot confirm client synchronization');
  await other.call('observeQuota',{...observation,observedAt:Math.max(Date.now(),latest.observedAt+1)});
  state=await request('state');
  assert.equal(state.quota.displayFallback,null);
  assert.equal(selectedQuota(state.quota,'codex').primary.remainingPercent,80,'a new observation replaces the fallback');
 }finally{
  for(const peer of [source,other])if(peer&&!peer.socket.destroyed){const closed=once(peer.socket,'close');peer.socket.destroy();await closed;}
  d.web.closeAllConnections();await new Promise(r=>d.web.close(r));await new Promise(r=>d.ipcServer.close(r));
  fs.rmSync(temp,{recursive:true,force:true,maxRetries:10,retryDelay:100});
 }
});
