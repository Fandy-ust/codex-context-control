export const rankStops=[
  ['cost','最贵榜','小金库都花在哪儿了？'],
  ['warm','缓存榜','精打细算小能手'],
  ['input','输入榜','谁的胃口最大？'],
  ['output','输出榜','年度话痨，非你莫属'],
  ['requests','请求榜','又来找我啦？'],
  ['single','天价一问','这一问，值千金']
];
const num=n=>n.toLocaleString('en-US');
const usd=n=>n.toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:n>0&&n<1?4:2});
const plans={'':'选择套餐',plus:'Plus · $20',pro100:'Pro · $100',pro200:'Pro · $200',pro500:'Pro · $500',free:'Free',custom:'自定义'};
const prices={plus:20,pro100:100,pro200:200,pro500:500,free:0};
const unknown=a=>['unassigned','unidentified'].includes(a.id);
function settings(a,year) {
  const totals=a.totals.find(v=>v.year===year);
  const saved=a.plans?.[year]||[];
  const estimate=!saved.length?a.estimates?.[year]:null;
  const lines=estimate?.lines||saved;
  const cost=lines.length||estimate?lines.reduce((n,r)=>n+r.rate*r.months,0):unknown(a)||!totals?0:null;
  return {totals,lines,cost,estimate};
}

const accountName=(a,t)=>unknown(a)?t('未归属记录'):a.label||t('账号')+' · '+a.id.slice(-6);
export function accountScene(y,accounts,t,e,history=false) {
  const rows=accounts.filter(a=>a.selected).map(a=>{
    const {totals,lines,cost,estimate}=settings(a,y.year);
    const text=lines.map(r=>(r.kind==='custom'?usd(r.rate):plans[r.kind])+' × '+r.months).join(' + ');
    return `<li><b>${e(accountName(a,t))}</b>
      <small>${history?e((estimate?t('活跃 {0} 天 · 估算',estimate.days)+' · ':'')+(text||'—')):num(totals?.tokens||0)+' Tokens'}</small>
      <strong>${history?cost==null?t('待确认'):usd(cost):totals?.priced?usd(totals.usd):'—'}</strong></li>`;
  });
  const assumed=accounts.some(a=>a.selected&&settings(a,y.year).estimate?.genericPro);
  return `<h2>${t(history?'这一年的订阅':'每个账号的里程')}</h2>
    <p>${t(history?'套餐支出':'按 API 单价估算')}</p>
    <ol class="ar-rank ar-ledger">${rows.join('')}</ol>
    ${history&&assumed?`<p class="ar-note">${t('Pro 未标明档位时按每月 $200 估算，可在账号与套餐中修改。')}</p>`:''}
    <button data-accounts>${t('账号与套餐')} ↗</button>`;
}

export function annualBill(y,accounts,t) {
  const selected=accounts.filter(a=>a.selected);
  const costs=selected.map(a=>settings(a,y.year).cost);
  const estimated=selected.some(a=>settings(a,y.year).estimate);
  const total=costs.includes(null)?null:costs.reduce((a,b)=>a+b,0);
  const diff=total==null||!y.priced?null:y.usd-total;
  return `<h2>${t('我「坑」了 OpenAI 多少钱？')}</h2>
    <p>${t('估算差额')}</p>
    <strong class="${diff==null?'ar-missing':'ar-total'}">${diff==null?t(y.priced?'请先补全套餐价格':'暂无可计价的请求'):(diff>=0?'+':'')+usd(diff)}</strong>
    <dl class="ar-stats"><div><dt>${t('按 API 单价估算')}</dt><dd>${y.priced?usd(y.usd):'—'}</dd></div>
      <div><dt>${t('按套餐计算')}</dt><dd>${total==null?'—':(estimated?'≈ ':'')+usd(total)}</dd></div></dl>
    <button data-accounts>${t('账号与套餐')} ↗</button>`;
}

const symbols={
  chats:'<path d="M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H10l-6 4v-4a2 2 0 0 1-1-2V6a2 2 0 0 1 2-2ZM8 9h8m-8 4h5"/>',
  projects:'<path d="M3 6a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM3 10h18"/>'
};
export function rankings(y,t,e,index) {
  const [metric,label,title]=rankStops[index];
  const single=metric==='single';
  const fields={cost:'API 估价',warm:'缓存命中率',input:'输入 tokens',output:'输出 tokens',requests:'请求数'};
  function column(type,heading,rows) {
    const values=rows.map(r=>metric==='warm'?r.rate:single||metric==='cost'?r.usd:r[metric]);
    const max=metric==='warm'?1:values[0]||1;
    const icon=single?'':`<svg viewBox="0 0 24 24" aria-hidden="true">${symbols[type]}</svg>`;
    return `<div class="ar-column">
      ${single?'':`<h3>${icon}${t(heading)}<small>${t(fields[metric])}</small></h3>`}
      <ol>${rows.map((r,i)=>{
        const value=values[i];
        const display=metric==='warm'?(value*100).toFixed(2)+'%':metric==='cost'||single?usd(value):num(value);
        const detail=single?[r.date,r.time,r.model,r.project].filter(Boolean).join(' · '):'';
        const name=r.name||r.model||t('未归属记录');
        return `<li style="--score:${Math.min(100,value/max*100)}%">
          <em>0${i+1}</em><div><b title="${e(name)}">${e(name)}</b>${single?`<small title="${e(detail)}">${e(detail)}</small>`:''}</div>
          <strong>${display}</strong></li>`;
      }).join('')||`<li class="ar-none">${t('没有足够的可归属记录')}</li>`}</ol></div>`;
  }
  return `<h2>${t(title)}</h2><div class="ar-podium ${single?'ar-solo':''}" data-ranking="${metric}">
    ${single?column('single',label,y.single):column('chats','单个聊天',y.chats[metric])+column('projects','项目',y.projects[metric])}</div>`;
}

export function chooseAccounts(parent,accounts,year,t,e,apply) {
  const panel=document.createElement('dialog');
  panel.className='ar-picker';
  panel.setAttribute('aria-label',t('账号与套餐'));
  function planLine({kind='',rate='',months=''}={}) {
    const options=Object.entries(plans).map(([id,label])=>`<option value="${id}" ${id===kind?'selected':''}>${id&&id!=='custom'?label:t(label)}</option>`).join('');
    return `<div class="ar-plan"><select aria-label="${t('选择套餐')}">${options}</select>
      <input aria-label="${t('月费')}" type="number" required min="0" max="999999" step=".01" value="${e(rate)}" ${kind==='custom'?'':'disabled'}>
      <input aria-label="${t('付费月数')}" type="number" min="0" max="12" placeholder="${t('待确认')}" value="${e(months)}">
      <button type="button" data-remove title="${t('移除套餐')}">−</button></div>`;
  }
  panel.innerHTML=`<form><h2>${t('账号与套餐')} · ${year}</h2>
    <p>${t('年报中的选择不会切换登录账号。')}</p>
    <div class="ar-fields"><button type="button" data-all>${t('全选')}</button><span>${t('选择套餐')}</span><span>${t('月费')} USD</span><span>${t('付费月数')}</span></div>
    <div class="ar-account-list">${accounts.map(a=>{
      const {totals,estimate}=settings(a,year);
      // Switching account filters must never turn a guess into a paid record.
      const lines=a.plans?.[year]||[];
      const name=accountName(a,t);
      const history=(a.observations||[]).map(o=>o.date+' · '+o.plan+(o.expires?' · '+t('到期日')+' '+o.expires:''));
      const periods=estimate?.cycles.map(c=>c.start+' → '+c.end+' · '+plans[c.kind])||[];
      const past=Object.entries(a.plans||{}).filter(([date,plans])=>date!==year&&plans.length)
        .map(([date,lines])=>date+' · '+lines.map(r=>(r.kind==='custom'?usd(r.rate):plans[r.kind])+' × '+r.months).join(' + '));
      const hint=a.plan?.toLowerCase().replace(/[_ -]/g,'');
      const initial=Object.hasOwn(prices,hint)?{kind:hint,rate:prices[hint]}:{};
      return `<div class="ar-fields"><label><input type="checkbox" ${a.selected?'checked':''}>
      <span><b title="${e(name)}">${e(name)} ${a.plan?'· '+e(a.plan):''}</b>
      <small>${num(totals?.tokens||0)} Tokens · ${totals?.priced?'≈ '+usd(totals.usd):'—'}</small></span></label>
      <div class="ar-lines">${unknown(a)?t('未归属记录不计套餐费。'):
        (lines.length?lines:[initial]).map(planLine).join('')+`<button type="button" data-add>＋ ${t('添加套餐')}</button>`}</div>
      ${periods.length?`<details><summary>${t('估算周期')} · ${periods.length}</summary>${periods.map(e).join('<br>')}</details>`:''}
      ${past.length?`<details><summary>${t('往年套餐')}</summary>${past.map(e).join('<br>')}</details>`:''}
      ${history.length?`<details><summary>${t('套餐观察记录')} · ${history.length}</summary>${history.map(e).join('<br>')}</details>`:''}</div>`;
    }).join('')}</div>
    <p>${t('留空时按使用记录估算。手填月份按账号和年份保存在本机，优先用于计算。')}</p>
    <div class="ar-apply"><small role="alert"></small><button type="button" data-cancel>${t('取消')}</button><button class="ar-primary">${t('应用')}</button></div></form>`;
  parent.append(panel);
  panel.onclose=()=>panel.remove();
  panel.onkeydown=event=>event.stopPropagation();
  panel.onclick=event=>{
    event.stopPropagation();
    const el=event.target;
    if(el.matches('[data-add]')&&el.parentElement.querySelectorAll('.ar-plan').length<12)el.insertAdjacentHTML('beforebegin',planLine());
    if(el.matches('[data-remove]'))el.closest('.ar-plan').remove();
  };
  panel.onchange=event=>{
    event.stopPropagation();
    const el=event.target;
    if(el.tagName!=='SELECT')return;
    const rate=el.nextElementSibling,months=rate.nextElementSibling;
    rate.disabled=el.value!=='custom';
    if(rate.disabled)rate.value=prices[el.value]??'';
    if(el.value==='free')months.value='0';
    if(!el.value)months.value='';
    if(!rate.disabled)rate.focus();
  };
  const rows=[...panel.querySelectorAll('.ar-account-list .ar-fields')];
  panel.querySelector('[data-all]').onclick=()=>rows.forEach(row=>{row.querySelector('input').checked=true;});
  panel.querySelector('[data-cancel]').onclick=()=>panel.close();
  panel.querySelector('form').onsubmit=event=>{
    event.preventDefault();
    const ids=accounts.filter((_,i)=>rows[i].querySelector('input').checked).map(a=>a.id);
    const error=panel.querySelector('[role=alert]');
    if(!ids.length){error.textContent=t('请至少选择一个账号');return;}
    const entries=[];
    for(const [i,row] of rows.entries()){
      const a=accounts[i];
      if(unknown(a))continue;
      const lines=[];
      for(const line of row.querySelectorAll('.ar-plan')){
        const kind=line.querySelector('select').value;
        const [rate,months]=line.querySelectorAll('input');
        if(!months.value)continue;
        if(!kind){error.textContent=t('选择套餐');return;}
        lines.push({kind,rate:rate.valueAsNumber,months:months.valueAsNumber});
      }
      if(lines.length||a.plans?.[year]?.length)entries.push({id:a.id,lines});
    }
    panel.close();apply(ids,{year,entries});
  };
  panel.showModal();
}
