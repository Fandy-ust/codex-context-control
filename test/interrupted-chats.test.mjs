import test from 'node:test';
import assert from 'node:assert/strict';
import {createInterruptedChats} from '../src/interrupted-chats.mjs';
import {Bridge} from '../src/bridge.mjs';
import {interruptionList} from '../desktop/renderer/quota-reserve.mjs';
import {EventEmitter} from 'node:events';
import {PassThrough} from 'node:stream';

test('empty interrupted list remains visible without actionable buttons',()=>{
 const html=interruptionList({interrupted:[]},(z,e)=>e);
 assert.match(html,/Interrupted chats · 0/);
 assert.doesNotMatch(html,/No interrupted chats/);
 assert.match(html,/data-reserve="autoResume"/);
 assert.doesNotMatch(html,/data-interrupted/);
});

function fixture(resume){
 let saved=[];
 const restart=()=>createInterruptedChats({load:()=>structuredClone(saved),save:v=>{saved=structuredClone(v);},resume});
 const chats=restart();
 function add(id,status='interrupted'){
  const chat={id,name:'<'+id+'>',turnId:id+'-1',status:'active'};
  chats.watch(chat);
  assert.ok(!chats.list().some(x=>x.id===id));
  chats.observe({...chat,status:'idle',lastCompletedTurnId:chat.turnId,lastTurnStatus:status});
 }
 return {chats,add,restart};
}

test('confirmed interruptions survive restart and sign-in changes, newer turns clear stale rows',async()=>{
 const calls=[];
 const {chats,add,restart}=fixture(async (item,execution,login)=>calls.push([item.id,login]));
 add('a');add('b');add('c','completed');
 const after=restart();assert.equal(after.list().length,2);
 const html=interruptionList({interrupted:after.list(),login:'new'},(z,e)=>e);
 assert.match(html,/Resume all/);assert.match(html,/&lt;a&gt;/);assert.doesNotMatch(html,/<a>/);
 await after.command({items:[after.list()[0]],login:'new'});
 assert.equal(calls[0][1],'new');assert.equal(after.list().length,1);
 after.observe({id:after.list()[0].id,turnId:'next',status:'active'});
 assert.deepEqual(restart().list(),[]);
});

test('batch coalesces double clicks and retains failed items, dismissal never sends',async()=>{
 const calls=[];
 const {chats,add,restart}=fixture(async row=>{calls.push(row.id);if(row.id==='b')throw Error('quota');});
 add('a');add('b');
 const items=chats.list();
 await Promise.all([chats.command({items}),chats.command({items})]);
 assert.deepEqual(calls.sort(),['a','b']);assert.equal(restart().list()[0].error,'quota');
 await chats.command({items,dismiss:true});assert.deepEqual(restart().list(),[]);assert.equal(calls.length,2);
});

test('resume loads original thread, checks last turn, starts one continuation without replaying input',async t=>{
 const child=new EventEmitter(),input=new PassThrough(),output=new PassThrough();
 child.stdin=new PassThrough();child.stdout=new PassThrough();
 const bridge=new Bridge(child,input,output,async()=>{},async()=>null,{});
 t.after(()=>{bridge.frontLines.close();bridge.backLines.close();for(const s of [child.stdin,child.stdout,input,output])s.destroy();});
 const calls=[],thread={id:'a',status:{type:'idle'},turns:[{id:'old',status:'interrupted'}]};
 bridge.rpc=async(method,params)=>{
  calls.push({method,params});
  if(method==='turn/start')return {turn:{id:'new',status:'inProgress'}};
  return {thread,model:'test'};
 };
 const request={id:'a',turnId:'old',executionId:'unique'};
 const result=await bridge.continueInterrupted(request);
 assert.equal(result.turnId,'new');
 assert.deepEqual(calls.map(c=>c.method),['thread/resume','thread/read','turn/start']);
 assert.equal(calls.at(-1).params.input[0].text,'继续');
 await assert.rejects(bridge.continueInterrupted(request));
 bridge.records.get('a').status='idle';bridge.records.get('a').automaticTask=null;
 thread.turns.push({id:'new',status:'completed'});
 await assert.rejects(bridge.continueInterrupted(request),/新进度/);
 assert.equal(calls.filter(c=>c.method==='turn/start').length,1);
});

test('selected stop never hits another turn, usage errors alone qualify failed turns',async t=>{
 const child=new EventEmitter(),input=new PassThrough(),output=new PassThrough();
 child.stdin=new PassThrough();child.stdout=new PassThrough();
 const bridge=new Bridge(child,input,output,async()=>{},async()=>null,{});
 t.after(()=>{bridge.frontLines.close();bridge.backLines.close();for(const s of [child.stdin,child.stdout,input,output])s.destroy();});
 const calls=[];
 bridge.rpc=async(method,params)=>{calls.push([method,params]);return {};};
 for(const id of ['a','b'])Object.assign(bridge.record(id),{turnId:'current',status:'active'});
 await assert.rejects(bridge.interruptSelected({id:'a',turnId:'stale'}));
 await bridge.interruptSelected({id:'a',turnId:'current'});
 assert.deepEqual(calls,[['turn/interrupt',{threadId:'a',turnId:'current'}]]);
 for(const [id,message] of [['a',"You've hit your usage limit. Upgrade your plan"],['b','network failure']]){
  bridge.fromServer(JSON.stringify({method:'turn/completed',params:{threadId:id,turn:{id:'current',status:'failed',error:{message}}}}));
  assert.equal(bridge.publicRecord(bridge.record(id)).usageLimitTurnId,id==='a'?'current':null);
 }
});

test('rejected send anchors to last completed turn, never replays the unsent draft',async t=>{
 const child=new EventEmitter(),input=new PassThrough(),output=new PassThrough();
 child.stdin=new PassThrough();child.stdout=new PassThrough();
 const events=[],sent=[];
 let blocked=true;
 const bridge=new Bridge(child,input,output,async event=>events.push(event),async()=>null,{reserveBlocked:()=>blocked});
 t.after(()=>{bridge.frontLines.close();bridge.backLines.close();for(const s of [child.stdin,child.stdout,input,output])s.destroy();});
 const thread={id:'a',turns:[{id:'last',status:'completed'}]};
 Object.assign(bridge.record('a'),{snapshot:{thread},status:'idle'});
 bridge.fromClient(JSON.stringify({method:'turn/start',id:1,params:{threadId:'a',input:[{type:'text',text:'private draft'}]}}));
 assert.deepEqual(events[0].blockedSend,{anchor:'last',native:false});
 assert.ok(!JSON.stringify(events).includes('private draft'));
 blocked=false;
 bridge.rpc=async(method,params)=>{
  if(method==='turn/start'){sent.push(params.input[0].text);return {turn:{id:'next',status:'inProgress'}};}
  return {thread};
 };
 const args={id:'a',turnId:'last',added:true,executionId:'once'};
 await assert.rejects(bridge.continueInterrupted({...args,turnId:'older'}),/新进度/);
 await bridge.continueInterrupted(args);
 assert.deepEqual(sent,['继续']);
});
