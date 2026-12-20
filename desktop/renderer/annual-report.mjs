import {annualBill,chooseAccounts,rankings,rankStops,accountScene} from './annual-costs.mjs';

const icon = (body, size=20) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const book = icon('<path d="M12 8v13c-3-2-6-3-10-2V5q5-1 10 3M12 21q5-3.5 10-2V10M18 2q0 4 4 4-4 0-4 4 0-4-4-4 4 0 4-4Z"/>',23);
const train = icon('<rect x="5" y="3" width="14" height="15" rx="4"/><path d="M5 11h14M12 4v7M8 18l-3 4m11-4 3 4M7 21h10M9 14.5h.1m5.8 0h.1"/>');
const arrow = icon('<path d="M4 12h16m-6-6 6 6-6 6"/>',17);
const stops = ['始发站','星光日历','创作时刻','午夜之后','星期几','高光日','同行伙伴','沿途里程',
  '多账号',...rankStops.map(row=>row[1]),'订阅史','年度账单','纪念车票'];
const number = n => n.toLocaleString('en-US');
const pad = n => String(n).padStart(2,'0');
const hour = h => pad(h % 24)+':00';
const metric = (label,value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
const DAY = 86400000;

function calendar(y,t) {
  const start = Date.parse(y.first.slice(0,7)+'-01');
  const end = Date.UTC(Number(y.year),Number(y.last.slice(5,7)),1);
  const firstMonday = start - (new Date(start).getUTCDay()+6)%7*DAY;
  const weeks = Math.ceil((end-firstMonday)/DAY/7);
  const counts = new Map(y.daily.map(p => [p.date,p.count]));
  let labels='', dots='';
  for(let day=start; day<end; day+=DAY) {
    const date = new Date(day).toISOString().slice(0,10);
    const count = counts.get(date)||0;
    const col = Math.floor((day-firstMonday)/DAY/7)+1, row = (day-firstMonday)/DAY%7+1;
    if(date.endsWith('-01')) labels += `<span style="grid-column:${col}">${date.slice(5,7)}</span>`;
    dots += `<i data-preview="${date} · ${t('{0} 次请求',number(count))}" class="${count?'lit':''} ${date===y.peakDate?'peak':''}"
      style="grid-area:${row}/${col};--light:${Math.sqrt(count/y.peakRequests)}"></i>`;
  }
  return `<h2>${t('亮起的每一天')}</h2>
    <dl class="ar-stats">${metric(t('活跃天数'), y.days)}${metric(t('最长连续天数'),y.streak)}
      ${metric(t('最忙的一天'),y.peakDate.slice(5).replace('-','.')+' <small>· '+t('{0} 次请求',number(y.peakRequests))+'</small>')}</dl>
    <div class="ar-calendar" style="--weeks:${weeks}"><div>${labels}</div><div>${dots}</div></div>
    <p class="ar-note">${t('每一点代表一天，越亮的日子请求越多。')}</p>`;
}

const rayLength = (y,i) => 2+44*y.hours[i]/y.hours[y.peakHour];
const rayExtension = 11;

function clock(y,t) {
  const rays = y.hours.map((count,i) => `<g transform="rotate(${i*15} 150 150)">
    <path d="M150 40V95" stroke="#d9e9ff44" stroke-width=".6"/>
    <path class="ar-ray" d="M150 83V22" style="--length:${rayLength(y,i)};--extended:${rayLength(y,i)+rayExtension}"
      stroke="${i===y.peakHour?'#ffcf82':count?'#9dc6ff':'#58749b'}"/>
  </g>`).join('');
  return `<h2>${t('你的创作时钟')}</h2>
    <div class="ar-time"><div class="ar-clock">
    <svg viewBox="0 0 300 300" role="slider" tabindex="0" aria-label="${t('你的创作时钟')}" aria-valuemin="0" aria-valuemax="23">
    <circle cx="150" cy="150" r="119" stroke="#94bbff70" stroke-dasharray="1 5.23" fill="none"/>
    ${rays}<circle cx="150" cy="150" r="55" fill="#102547" stroke="#87b2e468"/>
    <text x="150" y="157" class="ar-dial"></text>
    <g class="ar-axis"><text x="150" y="17">00</text><text x="288" y="154">06</text><text x="150" y="291">12</text><text x="12" y="154">18</text></g></svg>
    <span class="ar-tip" hidden aria-hidden="true"></span></div>
    <div class="ar-period"><p></p><strong></strong><p></p></div></div>`;
}

function bindClock(scene,y,t) {
  const dial=scene.querySelector('.ar-clock svg'),rays=dial.querySelectorAll('.ar-ray');
  const tip=scene.querySelector('.ar-tip'),info=scene.querySelector('.ar-period');
  let active;
  function preview(index) {
    if(active===index)return;
    rays[active]?.classList.remove('is-active');
    active=index;
    const i=index??y.peakHour,count=number(y.hours[i]),range=hour(i)+' – '+hour(i+1);
    dial.setAttribute('aria-valuenow',i);
    dial.setAttribute('aria-valuetext',range+' · '+t('{0} 次请求',count));
    dial.querySelector('.ar-dial').textContent=hour(i);
    info.children[0].textContent=t(i===y.peakHour?'最活跃时段':'所选时段');
    info.children[1].textContent=range;
    info.children[2].textContent=t('这个时段共记录了 {0} 次请求。',count);
    tip.hidden=index===null;
    if(tip.hidden)return;
    rays[i].classList.add('is-active');
    const angle=i*Math.PI/12,x=Math.sin(angle),dy=-Math.cos(angle);
    // Position the near edge of the label just beyond the extended ray.
    const radius=67+rayLength(y,i)+rayExtension+9;
    tip.textContent=t('{0} 次',count);
    tip.style.left=(50+x*radius/3)+'%';
    tip.style.top=(50+dy*radius/3)+'%';
    tip.style.transform=`translate(${50*(x-1)}%,${50*(dy-1)}%)`;
  }
  // Match a fixed annulus, so even empty hours work and animation cannot change the hit area.
  dial.onpointermove=dial.onpointerdown=event=>{
    const box=dial.getBoundingClientRect();
    const x=300*(event.clientX-box.left)/box.width-150,dy=300*(event.clientY-box.top)/box.height-150;
    const distance=Math.hypot(x,dy);
    preview(distance<55||distance>145?null:(Math.round(Math.atan2(x,-dy)*12/Math.PI)+24)%24);
  };
  dial.onpointerleave=dial.onpointercancel=dial.onblur=()=>preview(null);
  dial.onkeydown=event=>{
    const i=active??y.peakHour;
    const keys={ArrowUp:(i+1)%24,ArrowRight:(i+1)%24,ArrowDown:(i+23)%24,ArrowLeft:(i+23)%24,Home:0,End:23};
    if(!Object.hasOwn(keys,event.key))return;
    event.stopPropagation();
    event.preventDefault();
    preview(keys[event.key]);
  };
  preview(null);
}

function nights(y,t) {
  return `<h2>${t(y.nightDays?'夜车乘客':'凌晨没有发车')}</h2>
    <div class="ar-moon"><strong>${y.nightDays}</strong>${t('个深夜')}</div>
    <p>${t('凌晨 0 点到 6 点，留下了 {0} 次请求。',number(y.nightRequests))}</p>`;
}

function weekdays(y,t) {
  const max=Math.max(...y.weekdays);
  return `<h2>${t('工作日与周末')}</h2>
    <div class="ar-week">${y.weekdays.map((n,i)=>`<div><span>${number(n)}</span>
      <i style="height:${24*n/max}cqh"></i>${t('周'+'一二三四五六日'[i])}</div>`).join('')}</div>
    <p>${t('周末占全部请求的 {0}%',((y.weekdays[5]+y.weekdays[6])/y.requests*100).toFixed(1))}</p>`;
}

function peak(y,t) {
  return `<h2>${t('这一天，列车满载')}</h2><strong class="ar-total">${y.peakDate.replaceAll('-','.')}</strong>
    <p>${t('{0} 次请求',number(y.peakRequests))}</p><p>${t('占全年已记录请求的 {0}%',(100*y.peakRequests/y.requests).toFixed(1))}</p>
    <div class="ar-spark">${y.daily.map(d=>`<i class="${d.date===y.peakDate?'peak':''}" data-preview="${d.date} · ${t('{0} 次请求',number(d.count))}" style="--bar:${100*d.count/y.peakRequests}%"></i>`).join('')}</div>`;
}

function models(y,t,e) {
  const column = (label,rows,total) => `<div class="ar-model-column">
    <h3>${label}</h3>
    <ol class="ar-models">${rows.map(({name,count},i)=>{
      const percent=total?100*count/total:0;
      const model=e(name||t('未识别模型'));
      return `<li><span>${pad(i+1)}</span><b title="${model}">${model}</b>
        <span>${number(count)}</span><strong>${percent.toFixed(1)}%</strong>
        <div><i style="width:${percent}%"></i></div></li>`;
    }).join('')}</ol></div>`;
  return `<h2>${t('一路同行的模型')}</h2><p>${t('这一年，记录到了 {0} 种模型。',y.modelCount)}</p>
    <div class="ar-model-pair">
      ${column(t('请求次数'),y.models,y.requests)}
      ${column(t('Token 用量'),y.tokenModels||[],y.input+y.output)}
    </div>`;
}

function tokens(y,t) {
  return `<h2>${t('写下的每一个 Token')}</h2>
    <p>${t('输入与输出合计')}</p><strong class="ar-total">${number(y.input+y.output)}</strong>
    <dl class="ar-stats">${metric(t('输入'),number(y.input))}${metric(t('输出'),number(y.output))}</dl>
    ${y.priced?`<p class="ar-price">≈ $${y.usd.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})} USD</p>`
      :`<p>${t('暂无可计价的请求')}</p>`}`;
}

function ticket(y,t) {
  const fare=y.priced?'≈$'+y.usd.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}):'—';
  return `<h2>${t('下一站，明年见')}</h2><div class="ar-ticket">
    <div><div class="ar-print">${train} CODEX EXPRESS <span>✦ ${y.year}</span></div>
    <div class="ar-trip">${y.first.replaceAll('-','.')} <i></i> ${y.last.replaceAll('-','.')}</div>
    <dl>${metric(t('活跃天数'),y.days)}${metric(t('请求数'),number(y.requests))}${metric('Tokens',number(y.input+y.output))}</dl>
    <div class="ar-fare"><span>Context Manager</span>${t('API 估价')} <b>${fare}</b></div></div>
    <div class="ar-stub"><b>${y.year}</b><span>${t('纪念车票')}</span>
      <button data-project title="https://github.com/Fandy-ust/codex-context-control">
        <img src="./project-qr.png" alt=""><span>${t('扫码查看 GitHub 项目')}</span>
      </button>
      <i aria-hidden="true"></i><small>CX · ${String(y.requests).padStart(6,'0')}</small>
    </div></div>`;
}

export function installAnnualReport({api,e,translate:t}) {
  const launch = document.createElement('button');
  launch.className='annual-launch';
  launch.innerHTML=book;
  launch.hidden=true;
  launch.setAttribute('aria-haspopup','dialog');
  const dialog=document.createElement('dialog');
  dialog.className='annual-report';
  document.body.append(launch,dialog);
  let report, year, page=0, epoch=0;
  let accountIds,failedLoad;
  const focus = selector => dialog.querySelector(selector)?.focus({preventScroll:true});
  function draw() {
    const y=report?.years.find(value=>value.year===year);
    const name=t('年度报告');
    const notice=report?[report.pending?t('部分记录仍在整理，请稍后刷新。'):'',
      report.unreadable?t('有 {0} 个文件未能读取。',report.unreadable):''].filter(Boolean).join(' '):'';
    dialog.setAttribute('aria-label',name);
    dialog.dataset.page=page;
    const base=page<8?0:8;
    const nav = y && page ? `<footer><button data-prev>${arrow}${t('上一站')}</button>
      <nav aria-label="${name}">${stops.map((key,i)=>i<base||(!base&&i>=8)?'':`<button data-stop="${i}" aria-current="${i===page?'step':'false'}" class="${i<=page?'passed':''}"><i></i>${t(key)}</button>`).join('')}</nav>
      <button class="ar-primary" data-next>${t(page===stops.length-1?'再看一次':'下一站')}${arrow}</button></footer>`:'';
    let scene;
    if(!y) {
      const title=report===null?'年度报告加载失败':report?'还没有可用的年度记录':'正在整理沿途的记录…';
      scene=`<h2>${t(title)}</h2>${report?`<p>${notice||t('使用 Codex 后，请在额度分析中检查统计范围。')}</p>`:''}
        ${report!==undefined?`<button data-retry class="ar-primary">${t('重试')}</button>`:''}`;
    } else if(!page) {
      scene=`<div class="ar-kicker">${year} &nbsp; CODEX EXPRESS</div><h2>${t('与 Codex 同行')}</h2>
        <p>${t('这一年，有 {0} 天我们在这里相遇。',y.days)}</p>
        <small>${y.first.replaceAll('-','.')} &nbsp;—&nbsp; ${y.last.replaceAll('-','.')}</small>
        <button class="ar-primary" data-next>${t('开启旅程')}${arrow}</button>`;
    } else {
      const scenes=[calendar,clock,nights,weekdays,peak,models,tokens,()=>accountScene(y,report.accounts,t,e),
        ...rankStops.map((_,index)=>()=>rankings(y,t,e,index)),()=>accountScene(y,report.accounts,t,e,true),()=>annualBill(y,report.accounts,t),ticket];
      scene=`<div class="ar-kicker">${pad(page)} &nbsp; / &nbsp; ${t(stops[page])}</div>`+scenes[page-1](y,t,e);
    }
    dialog.innerHTML=`<header>${train}<b>${name}</b>
      ${y&&page?`<div class="ar-chapters"><button data-stop="1" aria-pressed="${!base}">Ⅰ · ${t('年度旅程')}</button><button data-stop="8" aria-pressed="${!!base}">Ⅱ · ${t('年度盘点')}</button></div>`:''}
      ${report?.accounts.length?`<button data-accounts>${t('账号与套餐 · {0}',report.accounts.filter(a=>a.selected).length)}</button>`:''}
      ${report?.years.length>1?`<select aria-label="${t('报告年份')}">${report.years.map(row=>`<option ${row.year===year?'selected':''}>${row.year}</option>`).join('')}</select>`:y?`<span>${year}</span>`:''}
      <button data-info aria-label="${t('统计说明')}" title="${t('统计说明')}" aria-expanded="false">${icon('<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.3"/>')}</button>
      <button data-close aria-label="${t('关闭')}" title="${t('关闭')}">${icon('<path d="m6 6 12 12M6 18 18 6"/>')}</button></header>
      <aside hidden>${t('仅按所选账号和设备保留的近 366 天记录，按本地时间划分年份。')}
      ${y?`<br>${t('记录区间')} &nbsp; ${y.first} — ${y.last}<br>${e(report.timeZone)}`:''}</aside>
      <section class="${y&&!page?'ar-cover':'ar-story'}" aria-live="polite">${scene}</section>${nav}
      ${notice&&y?`<button class="ar-warning" data-retry>${notice} ${t('重试')}</button>`:''}`;
    if(y&&page===2)bindClock(dialog.querySelector('section'),y,t);
  }
  function move(to,selector) {
    if(!year||to<0||to>=stops.length)return;
    if(page===to)return;
    const previous=dialog.querySelector('section');
    const top=previous.offsetTop,height=previous.offsetHeight;
    const direction=to>page?1:-1;
    page=to;
    draw();
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches&&!document.body.closest('.no-motion')){
      const incoming=dialog.querySelector('section');
      previous.inert=true;
      previous.removeAttribute('aria-live');
      previous.classList.add('ar-leaving');
      Object.assign(previous.style,{top:top+'px',height:height+'px'});
      dialog.append(previous);
      const slide=x=>`translateX(${x*direction}%)`;
      const exit=previous.animate([{opacity:1,transform:slide(0)},{opacity:0,transform:slide(-14)}],
        {duration:240,easing:'ease-in',fill:'forwards'});
      exit.onfinish=()=>previous.remove();
      incoming.classList.add('ar-arriving');
      incoming.animate([{opacity:0,transform:slide(20)},{opacity:1,transform:slide(0)}],
        {duration:480,delay:110,easing:'cubic-bezier(.2,.78,.22,1)',fill:'backwards'});
    }
    focus(selector&&page?selector:'[data-next]');
  }
  async function load(targetPage=0,targetYear,changes) {
    failedLoad=undefined;
    const key=++epoch;
    page=0;year=report=undefined;
    draw();
    if(!dialog.open)dialog.showModal();
    focus('[data-close]');
    try {
      const data=await api.invoke('quota-analytics',{annual:true,accountIds,changes});
      if(key!==epoch)return;
      if(!Array.isArray(data?.years))throw Error('Annual report unavailable');
      report=data;
      year=data.years.find(y=>y.year===targetYear)?.year??data.years[0]?.year;
      if(year)page=targetPage;
    } catch {
      if(key!==epoch)return;
      report=null;
      failedLoad=[targetPage,targetYear,changes];
    }
    draw();
    focus(year?'[data-next]':'[data-retry]');
  }
  launch.onclick=()=>{accountIds=undefined;load();};
  dialog.onclose=()=>{epoch++;report=undefined;dialog.replaceChildren();launch.focus({preventScroll:true});};
  dialog.onchange=event=>{year=event.target.value;move(0);};
  dialog.onclick=event=>{
    const button=event.target.closest('button');
    const info=dialog.querySelector('[data-info]'), aside=dialog.querySelector('aside');
    if(button===info||!aside.contains(event.target)) {
      aside.hidden=button!==info||!aside.hidden;
      info.setAttribute('aria-expanded',String(!aside.hidden));
    }
    if(!button)return;
    const data=button.dataset;
    if('project' in data)api.invoke('open-reference',{id:'project'}).catch(()=>console.warn('Could not open',button.title));
    if('accounts' in data)chooseAccounts(dialog,report.accounts,year||report.accounts.flatMap(a=>a.totals).map(r=>r.year).sort().at(-1)||String(new Date().getFullYear()),t,e,(ids,changes)=>{
      accountIds=ids;load(page,year,changes);
    });
    if('close' in data)dialog.close();
    if('retry' in data)load(...(failedLoad||[page,year]));
    if('next' in data)move((page+1)%stops.length);
    if('prev' in data)move(page-1,'[data-prev]');
    if('stop' in data)move(Number(data.stop),`[data-stop="${data.stop}"]`);
  };
  dialog.onkeydown=event=>{
    event.stopPropagation();
    if(event.target.tagName==='SELECT')return;
    if(event.key==='Escape'&&!dialog.querySelector('aside').hidden){
      event.preventDefault();dialog.querySelector('[data-info]').click();return;
    }
    if(event.key==='ArrowLeft'||event.key==='ArrowRight') {
      event.preventDefault();move(page+(event.key==='ArrowLeft'?-1:1));
    }
  };
  return {sync(visible){
    launch.hidden=!visible;
    launch.title=t('年度报告');
    launch.setAttribute('aria-label',launch.title);
  }};
}
