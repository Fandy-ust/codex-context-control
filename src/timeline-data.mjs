// Display aggregation shared by Web clients. Mirrors macos/TimelineData.swift;
// raw accounting remains in context-statistics.mjs.
import {timelineSettingChanges,timelineSpeedMode} from './presentation/timeline-settings.mjs';
export function timelineData(responses=[],events=[],{period=0,limit=120}={}){
  period=Math.max(0,period);limit=Math.max(1,limit);
  const entries=[...responses.map(response=>({id:response.id,position:response.position,eventType:response.eventType,response})),...events.map(event=>({id:event.id,position:event.position,eventType:event.eventType,event}))].sort((a,b)=>a.position-b.position);
  const prefix=responses.findIndex(r=>!r.inherited);
  const split=prefix>0&&limit>1?prefix:0;
  let bucketSize=Math.max(1,Math.ceil(responses.length/limit));
  const binCount=()=>Math.ceil(split/bucketSize)+Math.ceil((responses.length-split)/bucketSize);
  if(split&&binCount()>limit)bucketSize=Math.ceil(responses.length/(limit-1));
  const offset=split?Math.ceil(split/bucketSize)*bucketSize-split:0;
  const eventBinSize=Math.max(1,Math.ceil(entries.length/limit));
  const count=responses.length?binCount():Math.ceil(entries.length/eventBinSize);
  const bins=Array.from({length:count},()=>({start:null,end:0,responses:0,measured:0,inputSum:0,inputCount:0,cacheSum:0,cacheCount:0,cacheMinimum:null,generatedTokens:0,duration:0,output:0,outputSamples:0,weeklySum:0,weeklyCount:0,quotaSum:0,quotaCount:0,costSum:0,priced:0,finals:0,users:0,compactions:0,zeros:0,models:new Set(),accountRanges:[],branchChanges:[],accountChanges:[],settingsChanges:[],speedModes:new Set()}));
  function metric(){return {state:null,source:null,bins:Array.from({length:count},()=>({sum:0,count:0})),reset(){this.state=this.source=null;},add(value,source,bucket){if(value==null||!Number.isFinite(value)){this.reset();return;}if(this.source!==null&&this.source!==source)this.reset();this.source=source;const alpha=period<=1?1:2/(period+1);this.state=this.state==null?value:this.state+alpha*(value-this.state);this.bins[bucket].sum+=this.state;this.bins[bucket].count++;}};}
  const speed=metric(),input=metric(),cache=metric(),mapping=[],byID=new Map();let responseIndex=0,previousConfig=null,previousSettings=null;
  for(let index=0;index<entries.length;index++){
    const entry=entries[index],bucket=Math.min(count-1,responses.length?Math.floor((responseIndex+(responseIndex>=split?offset:0))/bucketSize):Math.floor(index/eventBinSize)),b=bins[bucket];
    byID.set(entry.id,index);mapping.push(bucket);b.start??=index;b.end=index+1;
    if(entry.eventType==='compaction'&&entry.event){b.compactions++;speed.reset();input.reset();cache.reset();}
    if(entry.event&&['user_input','steering'].includes(entry.eventType))b.users++;
    const r=entry.response;if(!r)continue;responseIndex++;b.responses++;b.firstResponse??=r.index;b.lastResponse=r.index;
    if(typeof r.timestamp==='string'&&Number.isFinite(Date.parse(r.timestamp))){b.firstTimestamp??=r.timestamp;b.lastTimestamp=r.timestamp;}
    if(r.eventType==='final')b.finals++;if(r.cacheStatus==='zero_in_log')b.zeros++;if(r.config?.model)b.models.add(r.config.model);
    if(r.responseAccount){
      const {name,plan,estimated}=r.responseAccount,last=b.accountRanges.at(-1);
      if(last&&last.end+1===r.index&&last.name===name&&last.plan===plan&&last.estimated===estimated&&!r.accountChanged)last.end=r.index;
      else b.accountRanges.push({start:r.index,end:r.index,name,plan,estimated});
    }
    if(r.branchChanged)b.branchChanges.push({index:r.index,position:r.position});
    if(r.accountChanged){
      cache.reset();
      b.accountChanges.push({index:r.index,position:r.position,drop:r.cacheDelta<0});
    }
    b.settingsChanges.push(...timelineSettingChanges(previousSettings,r.config,r.index));previousSettings=r.config??{};
    const mode=timelineSpeedMode(r.config?.serviceTier);if(mode==='fast'||mode==='ultrafast')b.speedModes.add(mode);
    const config=[r.config?.model??'',r.config?.serviceTier??'',r.config?.effort??''].join('|');if(previousConfig!==null&&config!==previousConfig){speed.reset();input.reset();cache.reset();}previousConfig=config;
    if(r.inputTokens!=null){b.inputSum+=r.inputTokens;b.inputCount++;}
    if(r.cachedInputTokens!=null){b.cacheSum+=r.cachedInputTokens;b.cacheCount++;b.cacheMinimum=Math.min(b.cacheMinimum??r.cachedInputTokens,r.cachedInputTokens);}
    if(Number.isFinite(r.weeklyQuotaPercent)){b.weeklySum+=r.weeklyQuotaPercent;b.weeklyCount++;}
    if(Number.isFinite(r.fiveQuotaPercent)){b.quotaSum+=r.fiveQuotaPercent;b.quotaCount++;}
    if(Number.isFinite(r.costEstimate?.usd)){b.costSum+=r.costEstimate.usd;b.priced++;}
    if(r.outputTokens!=null){b.output+=r.outputTokens;b.outputSamples++;}
    if(r.tokensPerSecond!=null&&r.durationMs>0&&r.outputTokens!=null){b.measured++;b.generatedTokens+=r.outputTokens;b.duration+=r.durationMs;}
    speed.add(r.tokensPerSecond,r.segment,bucket);input.add(r.inputTokens,r.inputSegment,bucket);cache.add(r.cachedInputTokens,r.cacheSegment,bucket);
  }
  const buckets=bins.map((b,id)=>({...b,id,weeklyMean:b.weeklyCount&&b.weeklyCount===b.responses?b.weeklySum/b.responses:null,quotaMean:b.quotaCount&&b.quotaCount===b.responses?b.quotaSum/b.responses:null,costMeanUSD:b.priced&&b.priced===b.responses?b.costSum/b.responses:null,position:(entries[b.start].position+entries[b.end-1].position)/2,inputMean:b.inputCount?b.inputSum/b.inputCount:null,cacheMean:b.cacheCount?b.cacheSum/b.cacheCount:null,speed:b.duration?b.generatedTokens/(b.duration/1000):null,models:[...b.models].sort(),speedModes:[...b.speedModes]}));
  const points=(metric,key)=>{let series=0;return metric.bins.flatMap((bin,id)=>{if(!bin.count){series++;return [];}const value=period<=1?buckets[id][key]:bin.sum/bin.count;if(value==null){series++;return [];}return [{id,position:buckets[id].position,value,series}];});};
  return {entries,buckets,mapping,byID,bucketSize,upperBound:Math.max(2,(entries.at(-1)?.position??0)+1),speed:points(speed,'speed'),input:points(input,'inputMean'),cache:points(cache,'cacheMean')};
}
export function nearestBucket(data,position){
  const a=data.entries;if(!a.length)return null;let low=0,high=a.length;while(low<high){const mid=(low+high)>>1;if(a[mid].position<position)low=mid+1;else high=mid;}
  const at=low===0?0:low===a.length?a.length-1:position-a[low-1].position<=a[low].position-position?low-1:low;return data.mapping[at];
}
