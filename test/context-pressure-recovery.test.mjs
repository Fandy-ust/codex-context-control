import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {createPressureRecovery,RECOVERY_PROMPT} from '../src/context-pressure-recovery.mjs';

const granted={allowed:true,accountScope:'scope'};
async function until(predicate){
  for(let attempt=0;attempt<100&&!predicate();attempt++)await delay(2);
  assert.ok(predicate(),'protection did not settle');
}
function fixture({interrupt,authorize=async()=>granted,resume}={}){
  const record={id:'chat',turnId:'source',status:'active',model:'fixture',inputEpoch:0,contextEpoch:0,
    policy:{enabled:true,revision:1},appliedRevision:1,observedWindow:450000,
    loadedLogicalPolicy:{window:450000,compact:350000},
    appliedBudget:{window:500000,compact:400000,model:'fixture',effectivePercent:90}};
  const calls=[],reports=[];
  const controller=createPressureRecovery({graceMs:3,authorize,report:event=>reports.push(event),
    rpc:async(method,params)=>{
      calls.push({method,params});
      return method==='turn/interrupt'?interrupt?.():resume?.()??{turn:{id:'recovery'}};
    }
  });
  controller.begin(record,'source',true);
  const sample=(used,turnId='source')=>{record.lastUsage={totalTokens:used};controller.sample(record,turnId);};
  const finish=(status='interrupted')=>{record.status='idle';controller.finish(record,{id:'source',status});};
  return {record,controller,calls,reports,sample,finish};
}
test('95% of the loaded compaction threshold stops the exact silent turn and continues once after acknowledgement and completion',async()=>{
  let acknowledge;
  const f=fixture({interrupt:()=>new Promise(resolve=>{acknowledge=resolve;})});
  f.sample(315000);f.sample(332500);
  await until(()=>f.calls.length===1);
  assert.deepEqual(f.calls,[{method:'turn/interrupt',params:{threadId:'chat',turnId:'source'}}]);
  f.finish();
  assert.equal(f.calls.length,1,'interrupt completion alone is not an acknowledgement');
  acknowledge({});
  await until(()=>f.reports.some(event=>event.state==='resumed'));
  assert.deepEqual(f.calls[1],{method:'turn/start',params:{threadId:'chat',input:[{type:'text',text:RECOVERY_PROMPT}]}});
  f.sample(340000);f.finish();await delay(10);
  assert.equal(f.calls.length,2);
  assert.deepEqual(f.reports.map(event=>event.state),['interrupting','interrupted','resumed']);
});
test('tool calls, interactions, compaction, stale turn identifiers and insufficient room prevent an interruption',async()=>{
  for(const veto of ['tool','question','compact','other-turn','no-room','naturally-completed']){
    const f=fixture();
    f.sample(315000);
    if(veto==='tool')f.controller.item(f.record,'source',{id:'tool',type:'mcpToolCall'},true);
    if(veto==='question')f.controller.activity(f.record,'source');
    if(veto==='compact')f.controller.item(f.record,'source',{id:'compact',type:'contextCompaction'},true);
    f.sample(veto==='no-room'?349000:332500,veto==='other-turn'?'other':'source');
    if(veto==='naturally-completed')f.finish('completed');
    await delay(10);
    assert.deepEqual(f.calls,[],veto);
  }
});
test('a missing quota, user steering, a changed account or an uncertain continuation never causes a replay',async()=>{
  const unavailable=fixture({authorize:async()=>({allowed:false})});
  unavailable.sample(332500);
  await until(()=>unavailable.reports.some(event=>event.state==='protection_deferred'));
  assert.deepEqual(unavailable.calls,[]);

  for(const veto of ['input','account','uncertain']){
    const f=fixture({authorize:async({stage})=>stage==='resume'&&veto==='account'?{allowed:true,accountScope:'another'}:granted,
      resume:()=>{throw Error('delivery timed out');}});
    f.sample(332500);await until(()=>f.calls.length===1);
    if(veto==='input')f.record.inputEpoch++;
    f.finish();
    await until(()=>f.reports.some(event=>event.state===(veto==='uncertain'?'continuation_unconfirmed':'continuation_cancelled')));
    f.finish();await delay(12);
    assert.equal(f.calls.length,veto==='uncertain'?2:1);
  }
});
