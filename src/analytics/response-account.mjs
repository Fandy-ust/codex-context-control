import {lowerBound} from '../core/quota-statistics.mjs';

export function accountAliases(accounts){
  const aliases={},seen=new Map();
  for(const {group,label,customName} of accounts){
    if(!group)continue;
    const name=String(customName||label||'').split('@')[0].trim();
    const masked=name.length>4?name.slice(0,2)+'••'+name.slice(-2):name.slice(0,1)+'••';
    const n=(seen.get(masked)||0)+1;
    seen.set(masked,n);
    aliases[group]=n===1?masked:masked+'·'+n;
  }
  return aliases;
}

export function responseAccountLabels(ledger,periods,groups,aliases){
  const observations=ledger.metadata('annualObservations')||{};
  const plans=new Map(),labels=new Map();
  for(const {scope,plan,day} of ledger.db.prepare('SELECT scope,plan,day FROM subscription_days').iterate()){
    plans.set(scope+':'+day,plan);
  }
  return at=>{
    if(!Number.isFinite(at))return null;
    const scope=periods[lowerBound(periods,at)-1]?.scope,group=groups[scope];
    if(!group)return null;
    const day=ledger.local(at).date,key=scope+':'+day;
    if(labels.has(key))return labels.get(key);
    const raw=plans.get(key)||observations[group]?.findLast(o=>o.date<=day)?.plan;
    const kind=String(raw||'').toLowerCase().replace(/[-_ ]/g,'');
    const plan=({plus:'Plus',pro:'Pro 200',pro100:'Pro 100',pro200:'Pro 200',pro500:'Pro 500',
      free:'Free',team:'Team',business:'Business',enterprise:'Enterprise',edu:'Edu',go:'Go'})[kind];
    const name=aliases[group]||'••'+group.slice(-4);
    const label={name,plan:typeof plan==='string'?plan:null,estimated:kind==='pro'};
    labels.set(key,label);
    return label;
  };
}
