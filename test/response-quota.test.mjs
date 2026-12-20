import test from 'node:test';
import assert from 'node:assert/strict';
import {responseQuotaIndex} from '../src/core/response-quota.mjs';
import {timelineData} from '../src/timeline-data.mjs';
import {chartTooltipView} from '../desktop/renderer/apple-view.mjs';
const scope='account:a',now=1000000;
const row=(at,fiveUsed,fiveReset=9000)=>({at,scope,bucket:'codex',fiveUsed,fiveReset});
const request=(at,usd)=>({id:String(at),at,usd,scope});

test('integer observations use median USD per point, ignoring resets and missing prices',()=>{
 const snapshots=[row(1,1),row(10,2),row(20,4),row(30,5),row(40,6),row(50,7,9999)];
 const requests=[request(5,1),request(15,4),request(25,99),request(35,null),request(45,200)];
 const estimate=responseQuotaIndex({requests,snapshots},now);
 assert.equal(estimate(request(5,1),()=>null),.5);
 assert.equal(estimate(request(55,.25),()=>scope),.125);
 assert.equal(estimate(request(55,.25),()=>'account:b'),null);
 assert.equal(estimate(request(35,null),()=>scope),null);
});
test('fractional observations require a single local request',()=>{
 const snapshots=[row(1,1),row(10,1.125),row(20,1.25)];
 const requests=[request(5,null),request(12,1),request(14,1)];
 const estimate=responseQuotaIndex({requests,snapshots},now);
 assert.equal(estimate(requests[0],()=>null),.125);
 assert.equal(estimate(requests[1],()=>null),null);
});
test('only the most recent 21 intervals contribute to the median',()=>{
 const snapshots=Array.from({length:51},(_,i)=>row(1+i*10,i));
 const requests=Array.from({length:50},(_,i)=>request(5+i*10,i<29?1:4));
 assert.equal(responseQuotaIndex({requests,snapshots},now)(requests[0],()=>null),.25);
});
test('same green tooltip uses per-response means and preserves unknown values',()=>{
 function render(...values){
  const responses=values.map((fiveQuotaPercent,i)=>({weeklyQuotaPercent:(i+1)*.01,position:i,id:String(i),index:i+1,fiveQuotaPercent,costEstimate:{usd:.3635}}));
  const [bucket]=timelineData(responses,[],{limit:1}).buckets;
  return chartTooltipView({bucket,e:String,t:s=>s,k:String,amount:String});
 }
 assert.match(render(.125),/chart-api-cost">单次 API ≈ \$0.3635<\/span>.*chart-tooltip-footer.*5hr ≈ 0.125%<br>Weekly ≈ 0.01%/);
 assert.match(render(.25,.5),/5hr ≈ 0.375%/);
 assert.match(render(.25,null),/5hr ≈ —/);
 assert.match(render(.00001),/5hr ≈ <0.001%/);
});

test('a plan switch in the same chat keeps older replies separate for both windows',()=>{
 const pro='account:pro';
 const snapshots=[{...row(1,0),weeklyUsed:0,weeklyReset:8000},
   {...row(10,4),weeklyUsed:1,weeklyReset:8000},
   {...row(11,0),scope:pro,weeklyUsed:0,weeklyReset:8000},
   {...row(20,2),scope:pro,weeklyUsed:1,weeklyReset:8000}];
 const requests=[request(5,2),{...request(15,10),scope:pro}];
 const periods=at=>at<11?scope:pro;
 for(const [role,oldValue,newValue] of [['five',2,.2],['weekly',.5,.1]]){
  const estimate=responseQuotaIndex({requests,snapshots},now,role);
  assert.equal(estimate(request(9,1),periods),oldValue);
  assert.equal(estimate(request(21,1),periods),newValue);
  assert.equal(estimate(request(5,1),()=>pro),oldValue);
  assert.equal(estimate(request(21,1),()=> 'account:unknown'),null);
 }
});
test('weekly fractional measurement does not require a five hour observation',()=>{
 const snapshots=[{...row(1,5),weeklyUsed:2,weeklyReset:8000},{...row(10,5),weeklyUsed:2.125,weeklyReset:8000}];
 const requests=[request(5,null)];
 assert.equal(responseQuotaIndex({requests,snapshots},now,'weekly')(requests[0],()=>null),.125);
 assert.equal(responseQuotaIndex({requests,snapshots},now)(requests[0],()=>null),null);
});

import {accountChanges} from '../src/core/response-quota.mjs';
import {timelineEvents} from '../desktop/renderer/timeline-events.mjs';

test('only a response under another account makes a dot, even with gaps and plan changes',()=>{
 const groups={'account:a':'A','account:b':'B','account:pro':'A'};
 const periods=['a','b','a','pro','unknown','b','a'].map((id,i)=>({scope:'account:'+id,at:i*10}));
 const detect=times=>accountChanges(times.map(at=>({at})),periods,groups);
 assert.deepEqual(detect([1,22,31]),[false,false,false]);
 assert.deepEqual(detect([1,11,12,25,31,41,52,55,60]),[false,true,false,true,false,false,true,false,true]);
 assert.deepEqual(detect([51]),[false]);
});

test('account marker keeps exact response position and restarts cache smoothing',()=>{
 const responses=[1000,900,10].map((cachedInputTokens,i)=>({id:String(i),position:i+1,index:i+1,cachedInputTokens,cacheSegment:0,cacheDelta:i===2?-890:null,accountChanged:i===2}));
 const data=timelineData(responses,[],{period:10});
 assert.equal(data.cache.at(-1).value,10);
 const helpers={e:String,t:s=>s,k:String,amount:String};
 const grouped=timelineData(responses,[],{limit:1});
 const html=timelineEvents(grouped,helpers);
 assert.equal(html.match(/event-marker account/g)?.length,1);
 assert.match(html,/切换账号 #3/);
 assert.doesNotMatch(chartTooltipView({...helpers,bucket:grouped.buckets[0]}),/切换账号|缓存下降可能与换号有关/);
 assert.doesNotMatch(chartTooltipView({...helpers,bucket:data.buckets[1]}),/切换账号/);
});

test('empty event lanes collapse and branch and account markers keep their exact positions',()=>{
 const helpers={e:String,t:s=>s,k:String,amount:String};
 const data=timelineData([{id:'a',position:1,index:1,eventType:'final'},{id:'b',position:3,index:2,accountChanged:true,branchChanged:true}],[],{limit:1});
 const html=timelineEvents(data,helpers);
 assert.doesNotMatch(html,/切换思考额度|切换模型|压缩|用户输入/);
 assert.match(html,/event-marker account[^>]*top:19px/);
 assert.match(html,/event-marker branch[^>]*top:32px[^>]*切换分支 #2/);
 assert.match(html,/height:50px/);
 assert.doesNotMatch(chartTooltipView({...helpers,bucket:data.buckets[0]}),/切换分支|切换账号/);
 assert.equal(timelineEvents(timelineData([]),helpers),'');
});

import {accountAliases,responseAccountLabels} from '../src/analytics/response-account.mjs';
import {chartDetailView} from '../desktop/renderer/apple-view.mjs';
test('account ranges retain the historical plan, mask identities and replace switch prose',()=>{
 const aliases=accountAliases([{group:'A',label:'sample123@example.test'},{group:'B',label:'sample456@example.test'}]);
 const periods=[{at:10,scope:'a'},{at:30,scope:'b'}],groups={a:'A',b:'B'};
 const ledger={metadata:()=>({B:[{date:'2026-01-01',plan:'pro'}]}),local:()=>({date:'2026-02-01'}),
   db:{prepare:()=>({iterate:()=>[{scope:'a',plan:'plus',day:'2026-02-01'}]})}};
 const label=responseAccountLabels(ledger,periods,groups,aliases);
 assert.equal(label(9),null);
 const responses=[10,20,30].map((at,i)=>({id:String(i),position:i+1,index:i+1,responseAccount:label(at),accountChanged:i===2,branchChanged:i===1}));
 const [bucket]=timelineData(responses,[],{limit:1}).buckets;
 assert.equal(bucket.accountRanges.length,2);
 for(const render of [chartTooltipView,chartDetailView]){
   const html=render({bucket,e:String,t:s=>s,k:String,amount:String,modelName:String});
   assert.match(html,/#1–2.*sa••23.*Plus.*#3.*sa••56.*Pro 200（估）/);
   assert.doesNotMatch(html,/切换分支|切换账号|example.test|sample/);
 }
});

test('exact Pro tiers stay distinct, unobserved accounts are omitted, aliases avoid collisions',()=>{
 const aliases=accountAliases([{group:'one',label:'shared-one-99@test.invalid'},{group:'two',label:'shared-two-99@test.invalid'}]);
 assert.notEqual(aliases.one,aliases.two);
 const ledger={metadata:()=>({}),local:()=>({date:'2026-12-21'}),db:{prepare:()=>({iterate:()=>[
   {scope:'s1',day:'2026-12-21',plan:'pro_100'},{scope:'s2',day:'2026-12-21',plan:'pro-200'}
 ]})}};
 const label=responseAccountLabels(ledger,[{at:1,scope:'s1'},{at:2,scope:'s2'},{at:3,scope:'unidentified'}],{s1:'one',s2:'two'},aliases);
 assert.equal(label(1).plan,'Pro 100');
 assert.equal(label(2).plan,'Pro 200');
 assert.equal(label(2).estimated,false);
 assert.equal(label(3),null);
});
