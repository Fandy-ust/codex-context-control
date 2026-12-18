import {costScale,costStats} from './quota-smoothing.mjs';
import {quotaCostPercentage} from './quota-cost-percentage.mjs';
import {HOUR,finite} from './quota-statistics.mjs';

export function quotaCycleOverlay(rows,requests,{role,duration,count=6,start,end,now,timeZone='UTC'}) {
  const groups=new Map(),reset=role+'Reset',used=role+'Used';
  for(const p of rows){
    if(!Number.isSafeInteger(p[reset])||!finite(p[used])||p[used]<0||p[used]>100)continue;
    const finish=p[reset]*1000,begin=finish-duration;
    if(p.at<begin||p.at>finish||start!=null&&p.at<start||end!=null&&p.at>end)continue;
    if(!groups.has(finish))groups.set(finish,[]);groups.get(finish).push(p);
  }
  const cycles=[...groups].sort((a,b)=>b[0]-a[0]).slice(0,count).reverse();
  const points=[],costPoints=[];const date=new Intl.DateTimeFormat('sv-SE',{timeZone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  for(const [finish,values] of cycles){
    const begin=finish-duration,series=date.format(begin)+' → '+date.format(finish);let segment=0;
    for(let i=0;i<values.length;i++){
      const p=values[i];if(i&&(p.at-values[i-1].at>HOUR/2||p[used]<values[i-1][used]))segment++;
      points.push({id:role+':'+finish+':'+p.at,x:p.at-begin,y:100-p[used],at:p.at,series,segment:finish+':'+segment});
    }
    const cost=quotaCostPercentage(values,requests,{role,start:Math.max(begin,start??begin),end:Math.min(now,finish,end??finish),timeAxis:'elapsed'});
    costPoints.push(...cost.points.map(p=>({...p,cycleReset:finish,x:p.at-begin,series,segment:finish+':'+p.segment})));
  }
  // Bound unchanged plateaus, retaining every observed percentage change.
  const bins=new Map();for(const p of points){const key=p.segment+':'+Math.floor(p.x/(role==='five'?60000:15*60000))+':'+p.y;if(!bins.has(key+':first'))bins.set(key+':first',p);bins.set(key+':last',p);}
  const visible=[...new Map([...bins.values()].map(p=>[p.id,p])).values()];
  const rangeStart=start??(cycles[0]?.[0]-duration),rangeEnd=end??cycles.at(-1)?.[0];
  const common={kind:'line',wide:true,xMin:0,xMax:duration,xLabel:'距周期开始',timeAxis:'elapsed',rangeStart:rangeStart??now-duration,rangeEnd:rangeEnd??now,cycleCount:cycles.length};
  // Compare raw observations at the same elapsed time. Never fill a gap
  // with an extrapolation, or compare different reset periods by wall clock.
  const comparison=cycleComparison(points,role);
  const chart={...common,comparison,guide:['以最新所选周期的最后观测为准，对齐各周期已过时长。','条形显示同期实测余额，横线表示附近无观测。曲线可单独平滑。'],id:'outlook-overlay-'+role,title:role==='five'?'每 5 小时可用额度对比':'每周可用额度对比',yLabel:'剩余 %',yMax:100,points:visible,empty:'所选范围暂无观测'};
  const costChart={...common,valueComparison:compareValue(cycles,costPoints,duration,date),id:'outlook-cost-overlay-'+role,title:'每消耗 1% 的预估费用',yLabel:'USD / 1%',yMax:costScale(costPoints),...costStats(costPoints),points:costPoints,empty:'暂无可比较的费用与额度记录',
    guide:['每个点：同一区间的已记录的 Codex API 预估费用 ÷ 额度消耗百分点。','各条线按周期开始对齐；颜色代表不同周期。','分母包含共享额度消耗，Chat、Work 或未同步请求可能拉低比值。']};
  return {chart,costChart};
}

export function cycleComparison(points,role){
 const groups=new Map();
 for(const p of points){
  if(!groups.has(p.series))groups.set(p.series,[]);
  groups.get(p.series).push(p);
 }
 const cycles=[...groups.values()].reverse();
 if(!cycles.length)return [];
 const elapsed=cycles[0].at(-1).x;
 const tolerance=role==='five'?5*60000:30*60000;
 return cycles.map(rows=>{
  const nearest=rows.reduce((a,b)=>Math.abs(a.x-elapsed)<=Math.abs(b.x-elapsed)?a:b);
  const valid=Math.abs(nearest.x-elapsed)<=tolerance;
  return {series:nearest.series,elapsed,at:valid?nearest.at:null,remaining:valid?nearest.y:null,
   offset:valid?nearest.x-elapsed:null};
 });
}

// Use actual reset boundaries, never assume consecutive calendar weeks.
// Compare only complete original intervals through the latest cycle's age.
export function compareValue(cycles,points,duration,date){
 if(!cycles.length)return [];
 const [finish,latest]=cycles.at(-1);
 const elapsed=latest.at(-1).at-(finish-duration);
 const series=new Map();
 for(const p of points){
  const key=p.cycleReset??p.series;
  if(!series.has(key))series.set(key,[]);
  series.get(key).push(p);
 }
 const rows=cycles.map(([reset])=>{
  const start=reset-duration,name=date.format(start)+' → '+date.format(reset);
  const available=series.get(reset)??series.get(name)??[];
  const matched=available.filter(p=>p.at-start<=elapsed);
  const all=costStats(available);
  return {series:name,start,elapsed,...costStats(matched),allUSD:all.weightedUSD,allPP:all.totalPP};
 }).reverse();
 const newest=rows[0];
 for(const row of rows.slice(1)){
  if(newest.weightedUSD!=null&&row.weightedUSD>0&&Math.min(row.totalPP,newest.totalPP)>=5&&Math.min(row.sampleCount,newest.sampleCount)>=3)
   row.change=(newest.weightedUSD/row.weightedUSD-1)*100;
 }
 return rows;
}
