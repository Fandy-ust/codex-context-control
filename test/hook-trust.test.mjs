import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {assessHooks,createHookTrustMonitor} from '../src/hook-trust.mjs';
import {chatView} from '../desktop/renderer/apple-view.mjs';
import {contextReminderSettings} from '../desktop/renderer/context-reminder-settings.mjs';

const fixture=()=>({data:[{hooks:['postToolUse','userPromptSubmit','postCompact','stop'].map(eventName=>({
  eventName,command:eventName==='stop'?'budget':'remind',trustStatus:'trusted',enabled:true
}))}]});
const options={e:String,t:String,tokens:String,budgetCard:()=>'',chat:{id:'chat',status:'idle'}};
const assess=data=>assessHooks(data,'remind','budget');

test('review, disabled and missing reminder hooks turn checked switches red without switching the feature off',()=>{
  for(const [issue,state] of [['untrusted','review'],['modified','review'],['disabled','disabled'],['missing','missing']]){
    const data=fixture(),hooks=data.data[0].hooks;
    if(issue==='disabled')hooks[0].enabled=false;
    else if(issue==='missing')hooks[0].command='unrelated';
    else hooks[0].trustStatus=issue;
    const trust=assess(data);
    assert.equal(trust.state,state);
    assert.deepEqual(trust.events,['postToolUse']);
    const prefs={enabled:true,allChats:true,trust,message:trust.message};
    const chat=chatView({...options,contextReminders:prefs});
    assert.match(chat,/switch hook-blocked[^>]+checked/);
    assert.match(chat,/Codex 设置 → Hooks/);
    const settings=contextReminderSettings(prefs,null,options);
    assert.equal(settings.match(/switch hook-blocked/g).length,2);
    assert.match(settings,/postToolUse/);
    assert.doesNotMatch(chatView({...options,contextReminders:{...prefs,excludedChatIds:['chat']}}),/hook-blocked|Codex 设置/);
  }
});

test('unrelated and budget hooks never turn healthy reminder switches red',()=>{
  const data=fixture();
  data.data[0].hooks[3].trustStatus='modified';
  data.data[0].hooks.push({eventName:'postToolUse',command:'external',enabled:false});
  const trust=assess(data);
  assert.equal(trust.stop,'review');assert.equal(trust.blocked,false);
  assert.equal(trust.state,'trusted');
  assert.throws(()=>assess({data:[{errors:['error'],hooks:[]}]}));
});

test('trust follows config changes without repeated probes or exposing the raw hook list',async t=>{
  const home=fs.mkdtempSync(path.join(os.tmpdir(),'cm-trust-'));
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
  let time=0,count=0;
  const data=fixture();data.data[0].hooks[0].trustStatus='modified';
  const inspect=createHookTrustMonitor({home,codex:home,now:()=>time,binary:()=>'/codex',readSettings:()=>({hookCommand:'budget'}),
    probe:async()=>{count++;if(count===3)throw Error('private');return data;}});
  const read=()=>inspect({enabled:true,command:'remind'});
  const tick=()=>new Promise(resolve=>setImmediate(resolve));
  assert.equal(inspect({enabled:false}),null);
  assert.equal(read().state,'checking');read();await tick();assert.equal(read().state,'review');
  time+=5000;read();await tick();assert.equal(count,1);
  fs.writeFileSync(path.join(home,'config.toml'),'# trust changed');
  data.data[0].hooks[0].trustStatus='trusted';
  time+=5000;read();await tick();assert.equal(read().state,'trusted');
  fs.writeFileSync(path.join(home,'hooks.json'),'{}');
  time+=5000;read();await tick();assert.equal(read().state,'unknown');assert.equal(read().blocked,false);
  assert.doesNotMatch(JSON.stringify(read()),/private|budget|remind/);
});
