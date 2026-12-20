import {normalizeQuotaCycles} from './quota-observations.mjs';
import {quotaCostPercentage} from './quota-cost-percentage.mjs';
import {quantile,lowerBound,DAY} from './quota-statistics.mjs';

// Compare consecutive responses in one chat. A login without a request
// creates no marker, and a plan change alone does not change the account.
export function accountChanges(items,periods,groups){
  let previous;
  return items.map(({at})=>{
    const scope=Number.isFinite(at)?periods[lowerBound(periods,at)-1]?.scope:null;
    const current=scope?.startsWith('account:')?groups[scope]:null;
    const changed=!!(current&&previous&&current!==previous);
    if(current)previous=current;
    return changed;
  });
}

export function responseQuotaIndex({requests,snapshots},now,role='five'){
  const used=role+'Used',reset=role+'Reset';
  const start=now-7*DAY,groups=new Map(),direct=new Map(),rates=new Map(),owners=new Map();
  for(const p of snapshots){
    if(p.bucket!=='codex'||!p.scope?.startsWith('account:')||p.at<start||p.at>now)continue;
    if(!groups.has(p.scope))groups.set(p.scope,{rows:[],usage:[]});
    groups.get(p.scope).rows.push(p);
  }
  for(const r of requests){
    owners.set(r.id,r.scope);
    groups.get(r.scope)?.usage.push(r);
  }
  for(const [scope,{rows,usage}] of groups){
    const values=normalizeQuotaCycles(rows).snapshots.sort((a,b)=>a.at-b.at);
    usage.sort((a,b)=>a.at-b.at);
    // Integer steps may cover many requests. Only attribute a fractional
    // observation when the interval contains exactly one local response.
    for(let i=1;i<values.length;i++){
      const a=values[i-1],b=values[i],delta=b[used]-a[used];
      if(!Number.isFinite(a[used])||!Number.isFinite(b[used])||a[used]<0||b[used]>100||
         !(a[reset]>0)||a[reset]!==b[reset]||b.at-a.at>120000||
         !(delta>0)||Number.isInteger(delta))continue;
      const j=lowerBound(usage,a.at);
      if(lowerBound(usage,b.at)===j+1)direct.set(usage[j].id,delta);
    }
    const {points}=quotaCostPercentage(values,usage,{role,start,end:now});
    const median=quantile(points.map(p=>p.y).filter(y=>y>0).slice(-21),.5);
    if(median>0)rates.set(scope,median);
  }
  return ({id,at,usd},scopeAt)=>{
    if(direct.has(id))return direct.get(id);
    const rate=rates.get(owners.has(id)?owners.get(id):scopeAt(at));
    return rate&&Number.isFinite(usd)&&usd>0?usd/rate:null;
  };
}
