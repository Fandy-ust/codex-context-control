import {quotaRange} from './quota-range.mjs';
import {costPeriodDates} from '../../src/core/token-cost-calendar.mjs';

export const COST_NOTE='按现有 API 价格估算，沿用聊天费用的 Standard 与缓存写入估算规则；不是订阅账单。按云同步设置中的账号和设备范围汇总，空格表示无记录，无法计价的请求不按零元计算。';
export function costCalendarView(calendar,period,{e,t,mode='heatmap',costStartText='',costEndText='',costRangeError=false,renderChart}) {
  if(!calendar)return '';
  const defaults=costPeriodDates(period,calendar.today);
  const pending=!!calendar.period&&calendar.period!==period;
  const customRange=calendar.customRange&&!pending;
  let values=period==='day'?calendar.hourly:calendar.daily;
  if(!calendar.period&&!customRange)values=values.filter(p=>p.date>=defaults.start);
  if(mode==='line'&&period==='year')values=calendar.monthly;
  if(pending)values=[];
  const max=Math.max(0,...values.map(p=>p.usd??0));
  const usd=values.reduce((n,p)=>n+(p.usd??0),0),priced=values.reduce((n,p)=>n+p.priced,0),unpriced=values.reduce((n,p)=>n+p.unpriced,0);
  const offset=period==='year'&&mode==='heatmap'?new Date((values[0]?.date||calendar.selectedDate||calendar.today)+'T00:00:00Z').getUTCDay():0;
  const rangeError=t('请检查日期顺序，起止时间须落在所选档位的范围内，且不能选未来日期。');
  const rangeHint=customRange?'按所选范围汇总':mode==='line'?period==='year'?calendar.period?'按月汇总':'最近 12 个月，按月汇总':'每个点表示该时段的 API 估算费用':'颜色越深，估算费用越高';
  const boundary=p=>p?p.date+(p.hour!=null?' '+String(p.hour).padStart(2,'0')+':00':''):calendar.today;
  const chart={id:'token-cost',kind:'line',axisLabels:values.map(p=>p.date+(period==='day'?' '+String(p.hour).padStart(2,'0')+':00':'')),xMin:0,xMax:Math.max(1,values.length-1),title:'API 估算费用',xLabel:period==='year'?'月份':period==='day'?'小时':'日期',yLabel:'USD',points:values.flatMap((p,i)=>p.usd==null?[]:[{id:p.date+':'+i,x:i,y:p.usd,label:p.date+(period==='day'?' '+String(p.hour).padStart(2,'0')+':00':''),tokens:p.tokens,series:'API 估算费用',segment:String(values.slice(0,i).filter(p=>p.usd==null).length)}])};
  const monthLabels=period==='year'&&mode==='heatmap'?values.map((p,i)=>{
    if(!p.date.endsWith('-01')||values.length-i<10)return '';
    return `<span style="grid-column:${Math.floor((offset+i)/7)+1}">${e(p.date.slice(5,7))}</span>`;
  }).join(''):'';
  const last=costEndText&&!costRangeError?new Date(Date.parse(costEndText)-1):null;
  const date=last&&Number.isFinite(+last)?new Date(+last-last.getTimezoneOffset()*60000).toISOString().slice(0,10):calendar.today;
  return `<section class="qa-card cost-calendar"><header><h2>${e(t('Token 费用日历'))}</h2><nav class="qa-tabs" aria-label="${e(t('图表类型'))}">${[['heatmap','热力图'],['line','折线图']].map(([id,label])=>`<button data-action="cost-mode" data-mode="${id}" class="${mode===id?'active':''}" aria-pressed="${mode===id}">${e(t(label))}</button>`).join('')}</nav><nav class="qa-tabs" aria-label="${e(t('费用时间范围'))}">${[['day','日'],['week','周'],['month','月'],['year','年']].map(([id,label])=>`<button data-action="cost-period" data-period="${id}" class="${period===id?'active':''}" aria-pressed="${period===id}">${e(t(label))}</button>`).join('')}</nav></header>
  <div class="qa-range-bar">
    <button data-action="cost-earlier" aria-label="${e(t('上一期'))}">‹ ${e(t('上一期'))}</button>
    <input type="hidden" id="cost-until" max="${e(calendar.today)}" value="${e(date)}">
    <div class="compact-date-range cost-date-controls">${quotaRange('cost',costStartText||defaults.start+'T00:00',costEndText||defaults.end+'T00:00',{e,t})}</div>
    <button data-action="cost-later" ${date>=calendar.today?'disabled':''}>${e(t('下一期'))} ›</button>
    <button data-action="cost-reset">${e(t('回到今天'))}</button>
  ${costRangeError?`<p class="cost-range-error tiny" role="alert">${e(rangeError)}</p>`:''}
</div>
  <p class="cost-total">${e(t('估算费用'))} <strong>${priced?'≈ $'+usd.toFixed(2):'—'}</strong> <span class="tiny muted">USD · ${e(t('无法计价'))}: ${unpriced}</span></p>${mode==='line'?chart.points.length?renderChart(chart):`<div class="qa-empty">${e(t('暂无可计价记录'))}</div>`:`<div class="cost-scroll">${monthLabels?`<div class="qa-month-labels" aria-hidden="true">${monthLabels}</div>`:''}<div class="cost-cells ${period}" role="group" aria-label="${e(t('Token 费用日历'))}">${'<span></span>'.repeat(offset)}${values.map(p=>{
    const label=p.date+(period==='day'?' '+String(p.hour).padStart(2,'0')+':00':''),price=p.usd==null?'—':'≈ $'+p.usd.toFixed(4);
    const detail=`${label} · ${t('估算费用')}: ${price} USD · Token: ${p.tokens.toLocaleString()} · ${t('请求数')}: ${p.requests} · ${t('无法计价')}: ${p.unpriced}`;
    return `<button class="cost-cell ${!p.requests?'empty':p.usd==null?'unknown':''}" style="--heat:${p.usd>0?.25+.75*Math.sqrt(p.usd/(max||1)):.15}" data-detail="${e(detail)}" aria-label="${e(detail)}"><span>${period==='year'?'':e(period==='day'?String(p.hour).padStart(2,'0'):p.date.slice(5))}</span></button>`;
  }).join('')}</div></div>`}<div class="cost-range tiny muted"><span>${e(boundary(values[0]))}</span><span>${e(t(rangeHint))}</span><span>${e(boundary(values.at(-1)))}</span></div>
  <details class="cost-info"><summary aria-label="${e(t('图表说明'))}">ⓘ</summary><p class="tiny muted">${e(t(COST_NOTE))}</p></details></section>`;
}
