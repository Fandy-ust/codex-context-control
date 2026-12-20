import {timelineX} from '../../src/timeline-scale.mjs';
import {timelineSettingValue} from '../../src/presentation/timeline-settings.mjs';

function eventCount(b,type){
 switch(type){
  case 'user_input':return b.users;
  case 'final':return b.finals;
  case 'compaction':return b.compactions;
  case 'account':return b.accountChanges?.length;
  case 'branch':return b.branchChanges?.length;
  default:return b.settingsChanges.filter(c=>c.field===type).length;
 }
}

export function timelineEvents(data,{e,t}){
 const lanes=[['user_input','用户输入','User input','#79c890'],['final','最终回复','Final reply','#6899ff'],['compaction','压缩','Compaction','#b488e5'],['model','切换模型','Model change','#e9b76f'],['effort','切换思考额度','Reasoning effort change','#70cfce'],['account','切换账号','Account switch','#f28fb8'],['branch','切换分支','Branch switch','#b7db65']]
   .filter(([type])=>data.buckets.some(b=>eventCount(b,type)));
 if(!lanes.length)return '';
 const markers=data.buckets.flatMap(bucket=>lanes.flatMap(([type,zh,en],lane)=>{
  if(type==='account'||type==='branch')return (bucket[type+'Changes']??[]).map(change=>
    `<i class="event-marker ${type}" data-bucket="${bucket.id}" style="left:${timelineX(change.position,data.upperBound,100)}%;top:${6+lane*13}px" title="${e(t(zh,en)+' #'+change.index)}"></i>`);
  const changes=bucket.settingsChanges.filter(change=>change.field===type);
  const count=eventCount(bucket,type);
  if(!count)return [];
  const description=changes.length?changes.map(change=>`#${change.responseIndex} ${timelineSettingValue(type,change.from)} → ${timelineSettingValue(type,change.to)}`).join('; '):String(count);
  // Never let adjacent bucket glyphs touch, even in a narrow window.
  const previous=data.buckets[bucket.id-1],next=data.buckets[bucket.id+1];
  const x=timelineX(bucket.position,data.upperBound,100);
  const gap=Math.min(previous?x-timelineX(previous.position,data.upperBound,100):100,next?timelineX(next.position,data.upperBound,100)-x:100);
  return `<i class="event-marker ${type}" data-bucket="${bucket.id}" style="left:${x}%;top:${6+lane*13}px;width:min(5px,${gap*.65}%)" title="${e(t(zh,en)+' · '+description)}"></i>`;
 })).join('');
 return `<div class="plot events-plot" data-plot="events" style="height:${11+lanes.length*13}px">${markers}<i class="chart-cursor"></i></div><div class="chart-label chart-legend event-legend">${lanes.map(([,zh,en,color])=>`<span style="color:${color}">● ${e(t(zh,en))}</span>`).join('')}</div>`;
}
