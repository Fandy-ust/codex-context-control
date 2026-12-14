import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import {refreshCatalog,createCatalogCheck} from '../src/codex-models.mjs';
import {createModelRestart,desktopPid} from '../src/model-restart.mjs';
import {Bridge} from '../src/bridge.mjs';

const catalog=(...ids)=>({models:ids.map(slug=>({slug,visibility:'list'})),fetched_at:new Date().toISOString()});
test('catalog check ignores hidden and legacy gaps, persists additions and rechecks local availability',async t=>{
  const home=fs.mkdtempSync(path.join(os.tmpdir(),'model-check-'));
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
  let local=catalog('sol'),official=catalog('astra','sol','legacy'),now=Date.now(),calls=0;
  official.models.unshift({slug:'hidden',visibility:'hide'});
  const options={home,local:()=>local,now:()=>now,fetcher:async()=>{calls++;return {ok:true,json:async()=>official};}};
  const check=createCatalogCheck(options);
  assert.deepEqual(await check(),{missing:['astra']});
  assert.deepEqual(await createCatalogCheck(options)(),{missing:['astra']});
  assert.equal(calls,1);
  local=catalog('astra','sol');
  assert.deepEqual(await check(),{missing:[]});
  now+=7*3600000;
  official=catalog('astra','sol','new','legacy');
  assert.deepEqual(await check(),{missing:['new']});
});
test('fresh desktop app-server validates saved visible models and rejects empty fallback',async()=>{
  const options={read:()=>catalog('astra'),session:async({client},read)=>{
    assert.equal(client,'codex_desktop');
    return read(async(method,params)=>{
      assert.equal(method,'model/list');
      assert.equal(params.includeHidden,false);
      return {data:[{id:'astra'},{id:'secret',hidden:true}]};
    });
  }};
  assert.deepEqual((await refreshCatalog(options)).map(m=>m.id),['astra']);
  await assert.rejects(refreshCatalog({session:(_,read)=>read(async()=>({data:[]}))}),/可用模型/);
  await assert.rejects(refreshCatalog({...options,read:()=>catalog('sol')}),/模型缓存/);
});
function fixture(status='idle'){
  const chat={id:'one',turnId:'a',status},events=[];
  const peer={call:async op=>{
    events.push(op);
    if(op==='credits-stop'){chat.status='idle';return {targeted:1,failed:0};}
  }};
  const bridges=new Map([[peer,{modelListVersion:1,accountSwitchVersion:1,nativePid:12,creditsStopVersion:1}]]);
  let pid=42;
  const queues={suspend:async()=>()=>events.push('resume'),list:()=>({queues:[]})};
  const restart=createModelRestart({bridges,queues,threads:()=>[chat],busy:()=>false,
    identify:()=>pid,stop:id=>{assert.equal(id,42);events.push('stop');bridges.clear();pid=null;},
    launch:async()=>events.push('launch'),sleep:async()=>{}});
  return {restart,events,bridges,chat,peer};
}
test('idle desktop only restarts after a bridge lock, unknown sessions stay open',async()=>{
  const f=fixture();
  assert.equal((await f.restart()).restart,'restarted');
  assert.deepEqual(f.events,['account-prepare','stop','launch','resume']);
  assert.equal((await f.restart()).restart,'manual');
  assert.equal(desktopPid('app',[{pid:7,executable:'app'},{pid:9,executable:'app',command:'app --type=renderer'}]),7);
  assert.equal(desktopPid('app',[{pid:1,executable:'app'},{pid:2,executable:'app'}]),null);
});
test('busy tasks require a separate one-time confirmation, stale consent cannot stop new work',async()=>{
  const f=fixture('active');
  const first=await f.restart();
  assert.equal(first.restart,'busy');
  assert.deepEqual(f.events,['resume']);
  f.chat.turnId='b';
  assert.equal((await f.restart(first.token)).restart,'manual');
  assert.equal((await f.restart(first.token)).restart,'manual');
  assert.ok(!f.events.includes('credits-stop'));
  const fresh=await f.restart();
  assert.equal((await f.restart(fresh.token)).restart,'restarted');
  assert.deepEqual(f.events.slice(-5),['credits-stop','account-prepare','stop','launch','resume']);
});
test('busy race at bridge and failed interruption never shut down desktop',async()=>{
  const f=fixture();
  f.peer.call=async op=>{if(op==='account-prepare')f.chat.status='active';return {failed:1};};
  assert.equal((await f.restart()).restart,'manual');
  assert.equal((await f.restart((await f.restart()).token)).restart,'manual');
  assert.ok(!f.events.includes('stop'));
  const result=await Bridge.prototype.interruptCurrentTurns.call({records:new Map([['one',f.chat]])},'[]');
  assert.equal(result.targeted,0);
});
