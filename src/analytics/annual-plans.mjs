import {localHourReader} from '../core/quota-statistics.mjs';

// Keep local observations separate from user-confirmed subscription costs.
// A login, a month of activity and even an expiry date are not payment receipts.
const validKey=id=>typeof id==='string' && /^[a-f0-9]{32}$|^account:[a-f0-9]{32}$/.test(id);
const keyFor=(directory,id)=>directory.find(p=>p.id===id)?.group || id;
const kinds=new Set(['plus','pro100','pro200','pro500','free','custom']);
const rates={free:0,plus:20,pro100:100,pro200:200,pro500:500};
const normalize=plan=>String(plan||'').toLowerCase().replace(/[-_ ]/g,'');

// Anchor month boundaries to the observed renewal day. Clamp to month-end
// without shifting the anchor in subsequent months. Never span inactive gaps.
function boundary(day,anchor,offset) {
  const date=new Date(day),year=date.getUTCFullYear(),month=date.getUTCMonth()+offset;
  const last=new Date(Date.UTC(year,month+1,0)).getUTCDate();
  return new Date(Date.UTC(year,month,Math.min(anchor,last))).toISOString().slice(0,10);
}

export function estimateCycles(dates,days,observations,profile) {
  const records=[...observations].sort((a,b)=>a.date.localeCompare(b.date));
  const renewals=records.filter(r=>r.expires).sort((a,b)=>a.expires.localeCompare(b.expires));
  const cycles=new Map();
  for(const date of dates){
    const next=renewals.find(r=>r.expires>date);
    const anchor=Number((next||renewals.at(-1))?.expires.slice(-2)||dates[0]?.slice(-2));
    const offset=boundary(date,anchor,0)>date?-1:0;
    const start=boundary(date,anchor,offset);
    const end=boundary(date,anchor,offset+1);
    const observed=records.findLast(o=>o.date<=date && (!o.expires||date<o.expires))||
      (next?.expires===end?next:null);
    const actual=days.get(date);
    const plan=normalize(actual||observed?.plan||profile||records.at(-1)?.plan);
    const kind=plan==='pro'?'pro200':plan;
    const candidate={start,end,kind,rate:Object.hasOwn(rates,kind)?rates[kind]:null,genericPro:plan==='pro',fromLog:!!actual};
    // One charge per period. Prefer usage evidence over a current profile,
    // and the highest observed tier if the user upgraded within a period.
    const old=cycles.get(start);
    if(!old||Number(candidate.fromLog)>Number(old.fromLog)||
       candidate.fromLog===old.fromLog&&(candidate.rate??-1)>(old.rate??-1))cycles.set(start,candidate);
  }
  return [...cycles.values()];
}

export function rememberPlans(ledger, observations) {
  const history=ledger.metadata('annualObservations')||{};
  const local=localHourReader(Intl.DateTimeFormat().resolvedOptions().timeZone);
  let changed=false;
  for(const {id:account,group,plan,at,expiresAt} of observations){
    const id=group||account;
    if(!validKey(id)||typeof plan!=='string'||!plan||plan.length>80||!Number.isSafeInteger(at))continue;
    const date=local(at).date;
    const rows=history[id]??=[];
    const expires=Number.isSafeInteger(expiresAt)&&expiresAt>0?local(expiresAt).date:null;
    const previous=rows.at(-1);
    if(previous?.plan===plan&&previous.expires===expires){
      if(date>(previous.lastSeen||previous.date)){previous.lastSeen=date;changed=true;}
      continue;
    }
    rows.push({date,plan,expires,lastSeen:date});
    changed=true;
  }
  if(changed)ledger.setMetadata('annualObservations',history);
}

export function annualPlans(ledger,report,directory=[],changes,planDays=new Map()) {
  const saved=ledger.metadata('annualPlans')||{};
  const history=ledger.metadata('annualObservations')||{};
  if(changes!=null){
    const {year,entries}=changes;
    const valid=new Set(report.accounts.map(a=>a.id));
    if(!/^20\d\d$/.test(year)||typeof year!=='string'||!Array.isArray(entries)||entries.length>500)throw Error('Invalid plan year');
    for(const {id,lines} of entries) {
      const key=keyFor(directory,id);
      if(!valid.has(id)||!validKey(key)||!Array.isArray(lines)||lines.length>12)throw Error('Invalid account plans');
      const cleaned=lines.map(({kind,rate,months})=>{
        if(!kinds.has(kind)||!Number.isFinite(rate)||rate<0||rate>999999||
           !Number.isInteger(months)||months<0||months>12)throw Error('Invalid plan cost');
        return {kind,rate:Math.round(100*rate)/100,months};
      });
      (saved[key]??={})[year]=cleaned;
    }
    ledger.setMetadata('annualPlans',saved);
  }
  for(const a of report.accounts){
    const key=keyFor(directory,a.id);
    a.plans=saved[key]||{};
    a.observations=history[key]||[];
    a.estimates={};
    const totals=a.totals||[];
    const profile=directory.find(p=>p.id===a.id)?.plan;
    const dates=totals.flatMap(t=>t.dates||[]).sort();
    const cycles=estimateCycles(dates,planDays.get(a.id)||new Map(),a.observations,profile);
    for(const total of totals){
      total.days=total.dates?.length||0;
      delete total.dates;
      if(!validKey(key)||!total.days)continue;
      const active=cycles.filter(c=>c.start.startsWith(total.year));
      const lines=[];
      for(const {kind,rate} of active){
        const line=lines.find(r=>r.kind===kind);
        if(line)line.months++;else lines.push({kind,rate,months:1});
      }
      if(lines.every(r=>Number.isFinite(r.rate)))a.estimates[total.year]={lines,
        genericPro:active.some(c=>c.genericPro),cycles:active,days:total.days};
    }
  }
}

export function forgetPlans(ledger,ids) {
  for(const key of ['annualPlans','annualObservations']){
    const data=ledger.metadata(key);
    if(data){for(const id of ids)delete data[id];ledger.setMetadata(key,data);}
  }
}
