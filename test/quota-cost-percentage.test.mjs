import test from 'node:test';
import assert from 'node:assert/strict';
import {quotaCostPercentage} from '../src/core/quota-cost-percentage.mjs';
import {quotaCycleOverlay} from '../src/core/quota-cycle-overlay.mjs';
import {buildQuotaOutlook} from '../src/core/quota-outlook.mjs';
import {HOUR,WEEK} from '../src/core/quota-statistics.mjs';
const start=1700000000000,end=start+HOUR,reset=Math.floor((start+5*HOUR)/1000);
const row=(minute,five,weekly=five)=>({at:start+minute*60000,fiveUsed:five,fiveReset:reset,weeklyUsed:weekly,weeklyReset:(start+WEEK)/1000});
const request=(id,minute,usd)=>({id,at:start+minute*60000,usd,input:100,output:10});
const chart=(rows,requests)=>quotaCostPercentage(rows,requests,{role:'five',start,end,timeAxis:'hours'});
test('costs accumulate through unchanged and fractional percentages without duplicate billing',()=>{
 const rows=[row(0,10),row(10,10),row(20,10.5),row(30,11)],requests=[request('a',5,1),request('b',15,2),request('c',25,3)];
 const result=chart(rows,[...requests,requests[0]]);assert.equal(result.points.length,1);assert.equal(result.points[0].y,6);assert.equal(result.points[0].quotaPP,1);assert.equal(result.points[0].intervalStart,start);
 assert.equal(chart([row(0,10),row(10,10.5)],requests).points.length,0);
});
test('unknown prices, missing requests, reset boundaries and observation gaps never become free or connected intervals',()=>{
 const rows=[row(0,10),row(10,11),row(20,12),row(30,13)],requests=[request('a',5,2),request('unknown',15,null),request('c',25,4)];
 const result=chart(rows,requests);assert.deepEqual(result.points.map(p=>p.y),[2,4]);assert.notEqual(result.points[0].segment,result.points[1].segment);
 assert.equal(chart([row(0,10),row(31,11)],[request('gap',20,4)]).points.length,0);
 assert.equal(chart([row(0,10),{...row(10,11),fiveReset:reset+1}],[request('reset',5,4)]).points.length,0);
 assert.equal(chart([row(0,10),row(10,11)],[]).points.length,0);
});
test('5h and weekly use their own percentage denominators with account-isolated observations',()=>{
 const scope='account:test',snapshots=[row(0,10,10),row(10,12,11)].map(p=>({...p,scope,bucket:'codex'}));
 const dashboard=buildQuotaOutlook([...snapshots,...snapshots.map(p=>({...p,scope:'account:other',fiveUsed:90}))],{currentScope:scope,now:start+10*60000,requests:[request('a',5,6)]});
 assert.equal(dashboard.periods[0].costChart.points[0].y,3);assert.equal(dashboard.periods[1].costChart.points[0].y,6);
});
test('overlay aligns six newest real cycles at zero, and historical dates select the compared cycles',()=>{
 const duration=5*HOUR,rows=[],requests=[];
 for(let i=0;i<8;i++){const begin=start+i*duration;for(let j=0;j<2;j++)rows.push({at:begin+HOUR+j*600000,fiveReset:(begin+duration)/1000,fiveUsed:10+j});requests.push({id:'cycle-'+i,at:begin+HOUR+300000,usd:i+1});}
 const result=quotaCycleOverlay(rows,requests,{role:'five',duration,now:start+8*duration});
 assert.equal(result.chart.cycleCount,6);assert.equal(result.chart.xMin,0);assert.equal(result.chart.xMax,duration);assert.equal(result.costChart.points.length,6);assert.ok(result.costChart.points.every(p=>p.x===HOUR+600000));assert.deepEqual(result.costChart.points.map(p=>p.y),[3,4,5,6,7,8]);
 const historical=quotaCycleOverlay(rows,requests,{role:'five',duration,count:6,start:start+duration,end:start+3*duration,now:start+8*duration});
 assert.equal(historical.chart.cycleCount,2);assert.deepEqual(historical.costChart.points.map(p=>p.y),[2,3]);assert.equal(historical.chart.rangeStart,start+duration);
});

test('display filters preserve pooled cost, gaps and raw observations',()=>{
 const snapshots=[0,1,4,5,6,7].map((v,i)=>({...row(i*5,v),scope:'account:test',bucket:'codex'}));
 const requests=[1,3,40,null,5].map((usd,i)=>request(String(i),i*5+2,usd));
 const dashboard=buildQuotaOutlook(snapshots,{currentScope:'account:test',now:start+25*60000,requests,outlookSmoothing:7});
 for(const c of [dashboard.periods[0].costChart,dashboard.periods[0].costOverlayChart]){
   assert.equal(c.sampleCount,4);
   assert.equal(c.totalPP,6);
   assert.equal(c.weightedUSD,49/6);
   assert.deepEqual(c.points.map(p=>p.y),[1,1,1,5]);
   assert.deepEqual(c.points.map(p=>p.rawY),[1,1,40,5]);
   assert.deepEqual(c.points.map(p=>p.windowSize),[3,3,3,1]);
   assert.ok(c.yMax>=5&&c.yMax<40);
 }
 assert.match(dashboard.periods[0].costOverlayChart.points[0].series,/2023-11-14 .* → 2023-11-15/);
});

test('compare observations at a common age, never substitute stale or missing readings',async()=>{
 const {cycleComparison}=await import('../src/core/quota-cycle-overlay.mjs');
 const points=[['old',5,90],['prev',61,68],['latest',60,83]].map(([series,m,y])=>({series,x:m*60000,y,at:m*60000}));
 const rows=cycleComparison(points,'five');
 assert.deepEqual(rows.map(r=>r.remaining),[83,68,null]);
 assert.equal(rows[1].offset,60000);
});

test('cost step changes only curve resolution, retaining real jumps and priced tails',async()=>{
 const {groupCostChart}=await import('../src/core/quota-cost-percentage.mjs');
 const c=chart([0,1,9,10,11,12].map((n,i)=>row(i*5,n)),[2,.2,.3,null,.4].map((v,i)=>request(String(i),i*5+1,v)));
 const grouped=groupCostChart(c,5);
 assert.equal(grouped.points.length,1);
 assert.equal(grouped.points[0].y,2.2/9);
 assert.equal(grouped.points[0].quotaPP,9);
 assert.equal(grouped.weightedUSD,c.weightedUSD);
 assert.equal(groupCostChart(c,10).points[0].quotaPP,10);
 assert.equal(groupCostChart(c,1).points.length,4);
 assert.throws(()=>groupCostChart(c,11));
});
test('cycle value comparison excludes later usage and uses ratio of sums',async()=>{
 const {compareValue}=await import('../src/core/quota-cycle-overlay.mjs');
 const cycles=[[100,[{at:100}]],[200,[{at:150}]]];
 const values=[10,20,30,80].map((at,i)=>({at,series:'0 → 100',quotaPP:i?1:3,costUSD:i===3?500:1}));
 const rows=compareValue(cycles,[...values,...values.slice(0,3).map(p=>({...p,at:p.at+100,series:'100 → 200',costUSD:2}))],100,{format:String});
 assert.equal(rows[1].change,100);assert.equal(rows[1].weightedUSD,.6);
 assert.equal(rows[1].allUSD,503/6);
});
