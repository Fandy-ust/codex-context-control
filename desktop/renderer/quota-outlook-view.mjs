import {quotaRange} from './quota-range.mjs';
export function quotaDuration(hours, t) {
  if (hours == null || !Number.isFinite(hours)) return '—';
  const minutes = Math.max(0, Math.round(hours * 60));
  if (minutes < 1) return t('不足 1 分钟');
  const days = Math.floor(minutes / 1440), h = Math.floor(minutes % 1440 / 60), m = minutes % 60;
  return [days ? `${days} ${t('天')}` : '', h ? `${h} ${t('小时')}` : '', !days && m ? `${m} ${t('分钟')}` : ''].filter(Boolean).join(' ');
}
export function outlookMessage(period, t) {
  if (period.status === 'ready') return period.finishesBeforeReset
    ? period.hoursBeforeReset < 1/60 ? t('预计接近重置时用完') : `${t('预计提前')} ${quotaDuration(period.hoursBeforeReset, t)} ${t('用完')}`
    : `${t('预计重置时还有')} ${Number(period.projectedRemaining.toFixed(1))}% ${t('未使用')}`;
  return t({exhausted:'额度已用完，等待重置',stale:'观测已过期，刷新后再预测',awaiting_reset:'已到重置时间，等待新读数',unidentified:'账户尚未识别，暂时无法预测',flat:'近期额度读数未变，暂时无法预测',insufficient:'观测还不够，暂时无法预测'}[period.status] || '暂时无法预测');
}
export function depletionTimeText(period, t, now = Date.now()) {
  if(period.status!=='ready'||!period.finishesBeforeReset||!Number.isFinite(period.depletionAt))return '';
  const date=new Date(period.depletionAt),today=new Date(now),tomorrow=new Date(now);
  if(!Number.isFinite(date.getTime()))return '';
  tomorrow.setDate(tomorrow.getDate()+1);
  const sameDay=d=>date.toDateString()===d.toDateString();
  const day=sameDay(today)?t('今天'):sameDay(tomorrow)?t('明天'):date.toLocaleDateString(undefined,{year:'numeric',month:'numeric',day:'numeric'});
  return t(`预计 ${day} ${date.toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit',hour12:false})} 用完`);
}
export function quotaOutlookView({report, period, e, t, renderChart,fiveStep=5,weekStep=1,balanceSmoothing=5,overlay=true,overlayCount=6,smoothing=7,forecastOverlay=false,startText='',endText=''}) {
  const dashboard = report?.dashboard, periods = dashboard?.periods || [];
  const choices=[...periods,...(dashboard?.credits?[dashboard.credits]:[])];
  if (!choices.length) return `<div class="qa-empty">${e(t('等待当前账户额度，可在下方查看历史分析'))}</div>`;
  const current = choices.find(p => p.id === period) || choices[0];
  const overlapped=overlay&&current.id!=='credits';
  const chart=(overlapped?current.costOverlayChart:current.costChart)||current.chart;
  const balance=overlapped?current.overlayChart:current.comparisonChart;
  const step=current.id==='weekly'?weekStep:fiveStep;
  const grouping=current.id==='credits'?'':`<label class="qa-smoothing">${e(t('累计消耗'))}<select id="quota-cost-step" data-period="${current.id}">${Array.from({length:current.id==='weekly'?5:10},(_,i)=>`<option value="${i+1}" ${i+1===step?'selected':''}>${i+1}%</option>`).join('')}</select>${e(t('算一个点'))}</label>`;
  const picker=`<div class="qa-cycle-controls"><nav class="qa-tabs" aria-label="${e(t('选择额度周期'))}">${choices.map(p=>`<button data-action="qa-period" data-period="${p.id}" class="${current.id===p.id?'active':''}" aria-pressed="${current.id===p.id}">${p.id==='five'?e(t('5 小时周期')):p.id==='weekly'?e(t('每周周期')):'Credits'}</button>`).join('')}</nav>${current.costChart?`<label class="qa-overlay-toggle"><input type="checkbox" role="switch" id="outlook-overlay" ${overlay?'checked':''}><span>${e(t('重叠'))}</span></label>${overlay?`<select id="outlook-overlay-count" class="qa-outlook-metric" aria-label="${e(t('重叠周期数'))}">${[3,6,12].map(n=>`<option value="${n}" ${n===overlayCount?'selected':''}>${n} ${e(t('周期'))}</option>`).join('')}</select>`:''}`:''}</div>`;
  const dateTime=value=>{const d=new Date(value);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);};
  const number = value => value == null ? '—' : Number(value.toFixed(1)) + '%';
  const stat = (label, value) => `<div><span>${e(t(label))}</span><strong>${e(value)}</strong></div>`;
  let cards = periods.map(p => `<article class="qa-outlook-card" data-qa-period="${p.id}"><header><h2>${e(t(p.title))}</h2><span title="${e(new Date(p.resetAt).toLocaleString())}">${e(quotaDuration(p.hoursUntilReset,t))} ${e(t('后重置'))}</span></header><div class="qa-outlook-metrics">${stat(['stale','awaiting_reset'].includes(p.status)?'上次剩余':'当前剩余', number(p.remainingPercent))}${stat('用完还需', quotaDuration(p.hoursRemaining,t))}${stat('重置时预计剩余', number(p.projectedRemaining))}</div><p class="qa-outlook-verdict ${p.finishesBeforeReset ? 'early' : ''}"><span>${e(outlookMessage(p,t))}</span>${depletionTimeText(p,t)?`<span class="qa-depletion-time">${e(depletionTimeText(p,t))}</span>`:''}</p></article>`).join('');
  if(dashboard?.credits)cards+=`<article class="qa-outlook-card" data-qa-credit data-qa-period="credits"><header><h2>Credits</h2></header><div class="qa-outlook-metrics">${stat('当前余额',dashboard.credits.balance.toLocaleString(undefined,{maximumFractionDigits:2}))}</div></article>`;
  const smoothingControl=(id,smoothing)=>current.id==='credits'?'':`<label class="qa-smoothing">${e(t('平滑'))}<select id="${id}" aria-label="${e(t('平滑程度'))}" title="${e(t('费用均线按百分点加权，中位数抑制尖峰。仅影响曲线。'))}">${[0,3,5,9,7].map(n=>`<option value="${n}" ${n===smoothing?'selected':''}>${e(n===0?t('关闭'):n===7?t('7 点中位数'):n+' '+t('个观测点'))}</option>`).join('')}</select></label>`;
  const dates=`<div class="qa-range-bar"><strong>${e(t(dashboard.customRange?'自定义范围':overlapped?'最近周期':'当前重置周期'))}${overlapped?' · '+(chart.cycleCount??0)+' / '+overlayCount:''}</strong><select id="qa-quick-range" aria-label="${e(t('快捷范围'))}"><option value="">${e(t('快捷范围'))}</option><option value="0">${e(t('恢复默认范围'))}</option>${[1,7,30].map(d=>`<option value="${d}">${d===1?'24 h':d+' '+e(t('天'))}</option>`).join('')}</select>${grouping}${smoothingControl('outlook-smoothing',smoothing)}<div class="compact-date-range qa-outlook-range">${quotaRange('outlook',startText||dateTime(chart.rangeStart??current.chart.xMin),endText||dateTime(chart.rangeEnd??current.chart.xMax),{e,t})}${dashboard.customRange?`<button class="date-reset" data-action="outlook-cycle" title="${e(t('当前重置周期'))}" aria-label="${e(t('当前重置周期'))}">↶</button>`:''}</div></div>`;
  const forecastPicker=`<div class="qa-cycle-controls qa-forecast-controls"><nav class="qa-tabs" aria-label="${e(t('选择额度周期'))}">${choices.map(p=>`<button data-action="qa-period" data-period="${p.id}" class="${current.id===p.id?'active':''}">${p.id==='five'?e(t('5 小时周期')):p.id==='weekly'?e(t('每周周期')):'Credits'}</button>`).join('')}</nav><label class="qa-overlay-toggle"><input type="checkbox" role="switch" id="forecast-overlay" ${forecastOverlay?'checked':''}><span>${e(t('重叠'))}</span></label>${forecastOverlay?`<select id="forecast-overlay-count" class="qa-outlook-metric" aria-label="${e(t('重叠周期数'))}">${[3,6,12].map(n=>`<option value="${n}" ${n===overlayCount?'selected':''}>${n} ${e(t('周期'))}</option>`).join('')}</select>`:''}</div>`;
  const forecastSource=forecastOverlay&&current.id!=='credits'?(current.forecastOverlayChart||current.overlayChart||current.chart):current.chart;
  const forecast=renderChart({...forecastSource,comparison:null},{e,t,headerActions:forecastPicker,...(current.id==='credits'?{footer:dates}:{})});
  const trend=!balance||current.id==='credits'?'':renderChart({...balance,id:balance.id===forecastSource.id?balance.id+'-comparison':balance.id},{e,t,headerActions:smoothingControl('balance-smoothing',balanceSmoothing)});
  const comparison=current.id==='credits'?'':renderChart({...chart,id:chart.id===forecastSource.id?chart.id+'-comparison':chart.id},{e,t,headerActions:picker,controls:dates});
  return `<div class="qa-outlook-cards">${cards}</div>${forecast}${comparison}${trend}`;
}
