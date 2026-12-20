import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createQuotaReserve} from '../src/quota-reserve.mjs';
import {createInterruptedChats,recoveryTarget} from '../src/interrupted-chats.mjs';

test('auto-resume stays local, survives restart and ignores remote settings',t=>{
 const home=fs.mkdtempSync(path.join(os.tmpdir(),'resume-setting-'));
 t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
 const create=()=>createQuotaReserve({home,read:()=>null});
 const reserve=create();
 assert.equal(reserve.state().autoResume,false);
 reserve.command({key:'autoResume',value:true});
 assert.equal(create().state().autoResume,true);
 assert.equal(reserve.export().autoResume,undefined);
 reserve.command({key:'autoResume',value:false});
 assert.equal(create().state().autoResume,false);
});

test('automatic submissions exclude manual stops and never retry uncertain sends',async()=>{
 let calls=0,saved=[];
 const create=()=>createInterruptedChats({load:()=>structuredClone(saved),save:data=>{saved=structuredClone(data);},resume:async item=>{
  calls++;assert.equal(item.id,'quota');throw Error('timeout');
 }});
 const chats=create();
 const policy={autoResume:true,enabled:true,login:'original',five:5,periods:[{key:'five',known:true,hit:true,remaining:1}]};
 for(const id of ['quota','manual']){
  const chat={id,turnId:'first',status:'active'};
  chats.watch(chat,id==='quota'?recoveryTarget(policy):null);
  chats.observe({...chat,status:'idle',lastCompletedTurnId:'first',lastTurnStatus:'interrupted'});
 }
 const restored={...policy,periods:[{key:'five',known:true,remaining:70}]};
 for(const p of [policy,{...restored,login:'other'},{...restored,autoResume:false},{...restored,blocked:true},{...restored,periods:[]}]){
  await chats.recover(p,()=>true);
 }
 assert.equal(calls,0);
 await Promise.all([chats.recover(restored,()=>true),chats.recover(restored,()=>true)]);
 await create().recover(restored,()=>true);
 assert.equal(calls,1);
 assert.equal(chats.list().length,2);
});

test('a verified healthy switched login resumes limits once, excluding manual stops',async()=>{
 const calls=[];
 const chats=createInterruptedChats({load:()=>[],save:()=>{},resume:async item=>calls.push(item.id)});
 const p={login:'one',autoResume:true,enabled:true,week:5,periods:[{key:'week',known:true,remaining:50,reset:Date.now()/1000+600}]};
 const chat={id:'native',turnId:'t',lastCompletedTurnId:'t',status:'idle',lastTurnStatus:'failed',usageLimitTurnId:'t'};
 chats.observe(chat,p);
 for(const id of ['reserve','manual']){
  chats.watch({id,turnId:'t',status:'active'},id==='manual'?null:{login:'one',limits:{five:5}});
  chats.observe({...chat,id,usageLimitTurnId:null,lastTurnStatus:'interrupted'});
 }
 await chats.recover(p,()=>true);
 const next={...p,login:'two',verifiedSwitch:true};
 await chats.recover({...next,blocked:true},()=>true);
 await chats.recover(next,()=>false);
 assert.deepEqual(calls,[]);
 await chats.recover(next,()=>true);
 assert.deepEqual(calls.sort(),['native','reserve']);
 assert.deepEqual(chats.list().map(x=>x.id),['manual']);
});
