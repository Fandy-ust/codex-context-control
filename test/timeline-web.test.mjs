import test from 'node:test';
import assert from 'node:assert/strict';
import {timelineData,nearestBucket} from '../src/timeline-data.mjs';
test('timeline bins preserve all responses and events, weighted rates, gaps and hit mapping',()=>{
  const response=(index,inputTokens,cachedInputTokens,outputTokens,durationMs)=>({id:'r'+index,index,position:index*3,inputTokens,cachedInputTokens,outputTokens,durationMs,tokensPerSecond:durationMs?outputTokens/(durationMs/1000):null,config:{model:'fixture'},segment:0,cacheSegment:0,inputSegment:0,eventType:'final'});
  const responses=[response(1,100,0,10,1000),response(2,200,100,30,3000),response(3,null,null,null,null),response(4,400,300,80,2000),response(5,500,400,100,2000)];
  const events=[{id:'u',position:1,eventType:'user_input'},{id:'c',position:10,eventType:'compaction'}];
  const data=timelineData(responses,events,{limit:3});
  assert.equal(data.entries.length,7);assert.equal(data.buckets.length,3);assert.equal(data.buckets.reduce((n,b)=>n+b.responses,0),5);assert.equal(data.buckets[0].speed,10);assert.equal(data.buckets[0].inputMean,150);assert.equal(data.buckets.reduce((n,b)=>n+b.compactions,0),1);
  assert.equal(nearestBucket(data,-100),0);assert.equal(nearestBucket(data,10000),2);
  const gaps=timelineData(responses,[],{limit:120});assert.notEqual(gaps.speed[1].series,gaps.speed[2].series);
  const eventsOnly=timelineData([],events);assert.equal(eventsOnly.entries.length,2);assert.equal(eventsOnly.buckets.reduce((n,b)=>n+b.users,0),1);assert.deepEqual(eventsOnly.speed,[]);
});

import {chartTooltipView} from '../desktop/renderer/apple-view.mjs';
test('trend tooltip shows unsmoothed USD per response only for fully priced bins',()=>{
  const render=(...prices)=>{
    const responses=prices.map((usd,index)=>({id:String(index),index,position:index,costEstimate:{usd}}));
    const [bucket]=timelineData(responses,[{id:'u',eventType:'user_input',position:-1}],{limit:1,period:10}).buckets;
    return chartTooltipView({bucket,e:String,t:zh=>zh,k:String,amount:String});
  };
  assert.match(render(0.123456),/单次 API ≈ \$0\.1235/);
  assert.match(render(0,0.2),/平均每次 API ≈ \$0\.1000/);
  assert.match(render(0.01,null),/平均每次 API ≈ —/);
  assert.match(render(0.000001),/<\$0\.0001/);
  assert.doesNotMatch(render(),/chart-api-cost/);
});

test('fork trend keeps the branch boundary out of mixed averages within the chart limit',()=>{
 for(const n of [5,143,240,1000])for(const prefix of [1,3,n-1]){
  const responses=Array.from({length:n},(_,i)=>({id:String(i),position:i+1,index:i+1,inherited:i<prefix,costEstimate:{usd:i<prefix?1:5}}));
  const data=timelineData(responses,[],{limit:4});
  assert.ok(data.buckets.length<=4);
  assert.equal(data.buckets.reduce((sum,b)=>sum+b.responses,0),n);
  assert.ok(data.buckets.every(b=>[1,5].includes(b.costMeanUSD)));
  assert.equal(data.buckets.find(b=>b.costMeanUSD===5).firstResponse,prefix+1);
 }
});
