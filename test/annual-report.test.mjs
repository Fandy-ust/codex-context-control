import test from 'node:test';
import assert from 'node:assert/strict';
import {annualReport} from '../src/core/annual-report.mjs';
import {QuotaLedger} from '../src/analytics/ledger.mjs';
import {annualPlans,rememberPlans,estimateCycles} from '../src/analytics/annual-plans.mjs';
import {annualBill} from '../desktop/renderer/annual-costs.mjs';
import {DAY} from '../src/core/quota-statistics.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const now=Date.parse('2026-01-04T12:00:00Z');
const options={now,timeZone:'Asia/Taipei'};
const record=(id,fields={})=>({id,at:now,input:500,output:100,cached:200,usd:3,
  thread:id,name:'chat-'+id,project:'project-'+id,annualAccount:'a',...fields});

test('annual reports use local years, stable peak dates and distinct calendar days',()=>{
  const at=Date.parse('2025-12-31T16:00:00Z');
  const {years:[year,previous]}=annualReport({requests:[
    record('today'),record('last',{at:at-1}),record('new',{at}),record('new',{at}),
    record('next',{at:at+DAY}),record('old',{at:now-367*DAY}),record('future',{at:now+1})
  ]},options);
  assert.equal(year.days,3);
  assert.equal(year.peakDate,'2026-01-01');
  assert.equal(year.peakHour,0);
  assert.equal(year.streak,2);
  assert.equal(year.requests,3);
  assert.equal(year.nightDays,2);
  assert.equal(year.nightRequests,2);
  assert.deepEqual(year.weekdays,[0,0,0,1,1,0,1]);
  assert.equal(previous.first,'2025-12-31');
  assert.equal(previous.hours[23],1);
});

test('request and token rankings each use all models before selecting the top four',()=>{
  const requests=[];
  for(const [model,count,input] of [['A',5,100],['B',4,180],['C',3,230],['D',2,540],['E',1,910]]){
    for(let i=0;i<count;i++)requests.push(record(model+i,{model,input,output:model==='E'?210:0,cached:50,usd:null}));
  }
  const {years:[y]}=annualReport({requests},options);
  assert.equal(y.modelCount,5);
  assert.deepEqual(y.models.map(m=>[m.name,m.count]),[['A',5],['B',4],['C',3],['D',2]]);
  assert.deepEqual(y.tokenModels.map(m=>[m.name,m.count]),[['E',1120],['D',1080],['B',720],['C',690]]);
  assert.equal(y.requests,15);
  assert.equal(y.input+y.output,4110);
});

test('podiums combine chats by ID, keep distinct projects, and exclude unknown cache and costs',()=>{
  const {years:[year]}=annualReport({requests:[
    record('1',{input:100,cached:100,usd:8,projectKey:'/a/shared',project:'shared'}),
    record('2',{thread:'1',input:900,cached:0,usd:9,projectKey:'/a/shared',project:'shared'}),
    record('3',{thread:'1',cached:null,usd:null}),
    record('4',{usd:13,projectKey:'/b/shared',project:'shared'}),
    record('5',{usd:null,cached:null}),record('6',{output:2000}),
    record('7',{thread:null,project:null,usd:100})
  ]},options);
  assert.equal(year.usd,133);
  assert.equal(year.priced,5);
  assert.deepEqual(year.chats.cost.map(r=>r.usd),[17,13,3]);
  assert.deepEqual(year.single.map(r=>r.usd),[100,13,9]);
  assert.equal(year.chats.input[0].input,1500);
  assert.equal(year.projects.input[0].input,1000);
  assert.equal(year.chats.warm[2].rate,.1);
  assert.equal(year.chats.warm[2].samples,2);
  assert.equal(year.chats.warm[0].rate,.4);
  assert.equal(year.chats.output[0].output,2000);
  assert.equal(year.chats.requests[0].requests,3);
  assert.deepEqual(year.projects.cost.map(r=>r.usd),[17,13,3]);
  assert.ok(!JSON.stringify(year).includes('/a/shared'));
});

test('single-request ranking keeps more than one winning request per chat and ignores replays',()=>{
  const requests=[11,19,16,18].map((usd,id)=>record(String(id),{thread:'same',name:'A',usd}));
  const y=annualReport({requests:[...requests,requests[1]]},options).years[0];
  assert.deepEqual(y.single.map(r=>r.usd),[19,18,16]);
  assert.equal(y.single[0].time,'20:00:00');
  assert.equal(y.chats.cost[0].usd,64);
});

test('membership estimates use local activity, skip inactive billing cycles and keep tier changes',()=>{
  const dates=['2026-01-01','2026-01-22','2026-03-22','2026-04-02','2026-05-01'];
  const plans=new Map([[dates[0],'plus'],[dates[1],'plus'],[dates[2],'pro'],[dates[4],'free']]);
  const result=estimateCycles(dates,plans,[{date:'2026-05-10',plan:'free',expires:'2026-04-01'}],'free');
  assert.deepEqual(result.map(r=>r.rate),[20,200,0,0]);
  assert.equal(result[1].genericPro,true);
  assert.equal(result[1].start,'2026-03-01');
  assert.equal(result[1].end,'2026-04-01');
  assert.equal(estimateCycles(['2026-01-01'],new Map(),[],null)[0].rate,null);
});

test('renewal on the 31st clamps February, restores March and charges a cross-year period once',()=>{
  const result=estimateCycles(['2025-12-31','2026-01-04','2026-01-31','2026-02-28','2026-03-31'],
    new Map(),[{date:'2026-01-03',expires:'2026-01-31',plan:'pro100'}],'plus');
  assert.deepEqual(result.map(r=>r.start),['2025-12-31','2026-01-31','2026-02-28','2026-03-31']);
  assert.equal(result[0].rate,100);
  assert.equal(result[2].end,'2026-03-31');
});

test('each account gets an estimate until manually overridden, without persisting guessed charges',t=>{
  const home=fs.mkdtempSync(path.join(os.tmpdir(),'annual-cycle-'));
  const ledger=new QuotaLedger({file:path.join(home,'quota.sqlite'),home,now:()=>now});
  t.after(()=>{ledger.close();fs.rmSync(home,{recursive:true,force:true});});
  const id='a'.repeat(32),other='b'.repeat(32);
  const directory=[{id,plan:'plus'},{id:other,plan:'pro'}];
  const render=changes=>{
    const requests=[record('a',{annualAccount:id,usd:250}),record('b',{annualAccount:other,usd:80})];
    const result=annualReport({requests},{...options,directory});
    annualPlans(ledger,result,directory,changes);
    return annualBill(result.years[0],result.accounts,t=>t);
  };
  assert.match(render(),/\+\$110\.00/);
  assert.equal(ledger.metadata('annualPlans'),null);
  assert.match(render({year:'2026',entries:[{id:other,lines:[{kind:'pro100',rate:100,months:1}]}]}),/\+\$210\.00/);
  assert.match(render(),/\+\$210\.00/);
  assert.match(render({year:'2026',entries:[{id:other,lines:[]}]}),/\+\$110\.00/);
});

test('temporary annual selection groups plan changes and preserves the analytics selection',t=>{
  const home=fs.mkdtempSync(path.join(os.tmpdir(),'annual-'));
  const ledger=new QuotaLedger({file:path.join(home,'usage.sqlite'),home,now:()=>now});
  t.after(()=>{ledger.close();fs.rmSync(home,{recursive:true,force:true});});
  ledger.syncSettings({statisticsMode:'selected',excludedAccounts:['b'],accounts:[
    {id:'a',scopes:['s1','s2']},{id:'b',scopes:['s3']}
  ]});
  for(const [i,scope] of ['s1','s2','s3',null].entries()){
    const r=record(String(i),{scope});
    ledger.putRequest.run(r.id,'local',now,JSON.stringify(r));
  }
  const source=ledger.read(366,null,false,true);
  const {years,accounts}=annualReport(source,options);
  assert.equal(years[0].requests,2);
  assert.equal(accounts.length,3);
  assert.equal(annualReport(source,{...options,accountIds:['a','b']}).years[0].input,1500);
  assert.equal(annualReport(source,{...options,accountIds:['b']}).years[0].requests,1);
  assert.equal(ledger.read(366).requests.length,2);
});

test('daily plan evidence backfills old cursors, survives a restart and is isolated by account', t=>{
  const home=fs.mkdtempSync(path.join(os.tmpdir(),'annual-history-'));
  const open=()=>new QuotaLedger({file:path.join(home,'quota.sqlite'),home,now:()=>now});
  let ledger=open();
  t.after(()=>{ledger.close();fs.rmSync(home,{recursive:true,force:true});});
  const id='a'.repeat(32),other='b'.repeat(32),scope='account:'+id,scope2='account:'+other;
  ledger.recordLive({at:now-9000,scope,accountGroup:id,buckets:[]});
  ledger.recordLive({at:now-4000,scope:scope2,accountGroup:other,buckets:[]});
  const rows=[{id:'chat',rollout_path:path.join(home,'chat.jsonl')}];
  const events=[['plus',now-5000],['pro',now-2000]].flatMap(([plan,stamp])=>{
    const timestamp=new Date(stamp).toISOString();
    return [{timestamp,type:'event_msg',payload:{type:'token_count',rate_limits:{plan_type:plan}}},
      {timestamp,type:'token_usage_record',payload:{response_id:plan,usage:{input_tokens:100,output_tokens:50}}}];
  });
  fs.writeFileSync(rows[0].rollout_path,events.map(event=>JSON.stringify(event)).join('\n')+'\n');
  ledger.scan({rows});
  ledger.db.exec("UPDATE sources SET data=json_remove(data,'$.plansIndexed');DELETE FROM subscription_days");
  assert.ok(ledger.scan({rows,all:true}).bytesRead>0);
  assert.equal(ledger.scan({rows,all:true}).bytesRead,0);
  ledger.close();ledger=open();
  const source=ledger.read(366,null,false,true);
  assert.equal(source.requests.length,2);
  const result=annualReport(source,{now});
  annualPlans(ledger,result,[],undefined,source.planDays);
  const costs=result.accounts.map(a=>a.estimates['2026'].lines[0].rate).sort((a,b)=>a-b);
  assert.deepEqual(costs,[20,200]);
  ledger.deleteAccount({id,scopes:[scope]});
  assert.deepEqual(ledger.db.prepare('select plan from subscription_days').all().map(r=>r.plan),['pro']);
});

test('subscriptions survive a restart and separate account, year, amount and observation history',t=>{
  const home=fs.mkdtempSync(path.join(os.tmpdir(),'annual-plans-'));
  const open=()=>new QuotaLedger({file:path.join(home,'quota.sqlite'),home,now:()=>now});
  let ledger=open();
  t.after(()=>{ledger.close();fs.rmSync(home,{recursive:true,force:true,maxRetries:5});});
  const id='a'.repeat(32),group='d'.repeat(32),other='b'.repeat(32);
  const directory=[{id,group},{id:other}], report={accounts:[{id,selected:true,totals:[]},{id:other,selected:true,totals:[]}]};
  const plus={kind:'plus',rate:20,months:3},pro={kind:'pro200',rate:200,months:2};
  const observation={id,group,at:now,expiresAt:now+20*DAY,plan:'pro'};
  rememberPlans(ledger,[observation,observation]);
  annualPlans(ledger,report,directory);
  assert.equal(report.accounts[0].observations.length,1);
  assert.deepEqual(report.accounts[0].plans,{});
  annualPlans(ledger,report,directory,{year:'2025',entries:[{id,lines:[plus]}]});
  annualPlans(ledger,report,directory,{year:'2026',entries:[{id,lines:[pro,plus]},{id:other,lines:[plus]}]});
  assert.throws(()=>annualPlans(ledger,report,directory,{year:'2026',entries:[{id,lines:[]},{id:other,lines:[{...pro,months:13}]}]}));
  ledger.close();ledger=open();
  annualPlans(ledger,report,directory);
  assert.equal(report.accounts[0].plans['2025'][0].months,3);
  assert.equal(report.accounts[0].plans['2026'][0].months,2);
  assert.equal(report.accounts[1].plans['2026'][0].rate,20);
  const year={year:'2026',requests:12,priced:12,usd:1000};
  assert.match(annualBill(year,report.accounts,t=>t),/\+\$480\.00/);
  report.accounts[1].selected=false;
  assert.match(annualBill(year,report.accounts,t=>t),/\+\$540\.00/);
  const newId='c'.repeat(32), newReport={accounts:[{id:newId}]};
  annualPlans(ledger,newReport,[{id:newId,group}]);
  assert.deepEqual(newReport.accounts[0].plans['2026'],[pro,plus]);
  const scope='account:'+'f'.repeat(32);
  ledger.setMetadata('accountGroups',{[scope]:group});
  ledger.deleteAccount({id,scopes:[scope]});
  annualPlans(ledger,report,directory);
  assert.deepEqual(report.accounts[0].plans,{});
  assert.deepEqual(report.accounts[0].observations,[]);
  assert.equal(report.accounts[1].plans['2026'].length,1);
});
