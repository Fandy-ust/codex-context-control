const escapeText=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export function interruptionList(r,t,settings=false){
 const rows=r.interrupted||[];
 const label=t('额度恢复后自动继续','Auto-resume on reset');
 const header=`<div class="row between"><strong>${t('中断列表','Interrupted chats')} · ${rows.length}</strong><label class="row tiny">${label}<input class="switch" type="checkbox" data-reserve="autoResume" aria-label="${label}" ${r.autoResume?'checked':''}></label></div>`;
 if(!rows.length)return `<div class="interruptions empty-list">${header}</div>`;
 const eligible=rows.filter(row=>!row.busy);
 const controls=(items,label,dismiss=false)=>`<button type="button" class="small" data-interrupted="${escapeText(JSON.stringify(items.map(({id,turnId})=>({id,turnId}))))}" data-dismiss="${dismiss}" data-login="${r.login||''}" ${!items.length||!dismiss&&!r.login?'disabled':''}>${label}</button>`;
 return `<div class="interruptions">${header}<div class="row between"><span class="tiny muted">${t('使用当前账号继续原聊天','Resume with current account')}</span>${controls(eligible,t('全部继续','Resume all'))}</div>
 <div class="interrupt-scroll">${rows.map(row=>`<div class="interrupt-item"><div class="row between"><span class="truncate" title="${escapeText(row.name)} · ${new Date(row.at).toLocaleString()}">${escapeText(row.name)}</span>${row.busy?`<span class="tiny muted">${t('正在继续…','Resuming…')}</span>`:controls([row],t('继续','Resume'))+controls([row],t('移除','Remove'),true)}</div>${row.error||settings?`<div class="tiny ${row.error?'error':'muted'}">${escapeText(row.error?t(row.error):new Date(row.at).toLocaleString())}</div>`:''}</div>`).join('')}</div>
 ${settings?`<span class="tiny muted">${t('使用当前账号在原聊天发送继续指令。移除仅清除本机记录。','Resume sends a continuation in the original chat with the current account. Remove only clears this local entry.')}</span>`:''}</div>`;
}

export function reservePanel(r,t,settings=false){
 if(!r)return '';
 const toggle=(key,on,label,disabled=false,reset=0)=>`<input class="switch" type="checkbox" data-reserve="${key}" data-reset="${reset}" data-login="${r.login||''}" aria-label="${label}" title="${label}" ${on?'checked':''} ${disabled?'disabled':''}>`;
 const periods=r.periods.map(p=>{
  const name=p.key==='five'?t('5小时','5 hours'):t('每周','Weekly'),value=r[p.key];
  const min=Math.max(0,value-8),max=Math.min(100,value+8);
  const label=t('暂停本周期','Pause this cycle');
  return `<div class="reserve-period ${p.hit?'hit':''}" data-period="${p.key}">
    <div class="row between"><strong>${name}</strong><label class="row tiny">${p.paused?t('已暂停','Paused'):label}${toggle('pause-'+p.key,p.paused,name+' · '+label,!p.known||!r.enabled,p.reset)}</label></div>
    <div class="row"><input type="range" data-reserve="${p.key}" aria-label="${name} ±8" min="${min}" max="${max}" value="${value}" style="--fill:${(value-min)*100/(max-min)}%"><label class="reserve-input"><input aria-label="${name} %" data-reserve="${p.key}" type="number" min="0" max="100" step="1" value="${value}">%</label></div>
  </div>`;
 }).join('');
 const status=!r.enabled?t('保护已关闭','Off'):r.bypass?t('已临时放行','Bypassed'):r.pending?t('等待额度确认','Verifying'):r.reached?(r.force?t('已拦截','Blocked'):t('已到保留线','Limit reached')):r.force?t('强制','Enforced'):t('仅提醒','Alert only');
 return `<section class="reserve-panel"><div class="row between"><strong>${t('Chat 额度限制','Chat quota limits')}</strong><label class="row tiny">${status}${toggle('enabled',r.enabled,t('全局额度保护','Global quota protection'))}</label></div>
 <div class="reserve-periods">${periods}</div>
 ${settings?`<label class="row between">${t('达到保留线时禁止新任务','Block new tasks at the reserve')}${toggle('force',r.force,t('达到保留线时禁止新任务','Block new tasks at the reserve'))}</label>
 <label class="row between">${t('同时停止进行中的任务','Also stop running tasks')}${toggle('stopRunning',r.stopRunning,t('同时停止进行中的任务','Also stop running tasks'),!r.force)}</label>
 <p class="tiny muted">${t('关闭拦截后仅提醒。切号后先核对额度。临时放行只对本账号有效，至触发限制的周期重置；无可用周期时放行 1 小时。','Alerts only when blocking is off. Switching verifies quota. Bypass applies to this account until the limiting cycle resets, or for one hour if unavailable.')}</p>`:''}
 ${settings||r.blocked||r.bypass?`<label class="row between tiny">${t('本账号临时放行','Bypass for this account')} ${r.bypass?new Date(r.until*1000).toLocaleString():''}${toggle('pause-current',r.bypass,t('本账号临时放行','Bypass for this account'),!r.login)}</label>`:''}${interruptionList(r,t,settings)}</section>`;
}

export function installReserveControls({root,mode,api,t,notify,read,update,render,visible,current}){
 let panel,open=false,pending=Promise.resolve(),count=0,timer,last='';
 const main=mode==='main';
 if(main){
  panel=document.createElement('div');panel.className='reserve-tool';
  panel.innerHTML=`<div class="reserve-pop"></div><button type="button" class="reserve-launch" aria-expanded="false"><svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><rect x="2.5" y="7" width="19" height="14" rx="3"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18M9 11v4m6-4v4"/></svg></button>`;
  document.body.append(panel);
  const button=panel.lastElementChild;
  function show(value){open=value;panel.classList.toggle('open',open);button.setAttribute('aria-expanded',String(open));panel.firstElementChild.inert=!open;}
  show(false);
  button.onclick=()=>show(!open);
  document.addEventListener('pointerdown',e=>{if(!panel.contains(e.target))show(false);},true);
  document.addEventListener('keydown',e=>{if(open&&e.key==='Escape'){show(false);button.focus();e.stopPropagation();}},true);
 }
 function buttonCount(button,n){
  if(n)button.dataset.count=n;else delete button.dataset.count;
 }
 function sync(){
  const r=read();
  if(!panel)return;
  panel.hidden=!visible()||!r;
  if(!r)return;
  const title=t('快捷工具箱','Quick tools');
  panel.lastElementChild.title=title;panel.lastElementChild.setAttribute('aria-label',title);
  panel.classList.toggle('hit',r.reached&&!r.bypass);
  buttonCount(panel.lastElementChild,r.interrupted?.length);
  const chat=current?.();
  const enabled=chat?.connected&&chat.turnId&&['active','inProgress'].includes(chat.status)&&!chat.ephemeral&&chat.canAcceptDirectInput!==false;
  const canAdd=chat&&!chat.ambiguous&&!chat.ephemeral&&chat.canAcceptDirectInput!==false&&!r.interrupted?.some(x=>x.id===chat.id);
  const html=`<div class="reserve-title row between">${title}<div class="row"><button class="small" type="button" data-add-interrupted="${escapeText(chat?.id??'')}" ${canAdd?'':'disabled'}>${t('加入中断列表','Add to list')}</button><button class="small" type="button" data-interrupt-selected="${escapeText(chat?.id??'')}" data-turn="${escapeText(chat?.turnId??'')}" ${enabled?'':'disabled'}>■ ${t('中断当前聊天','Stop chat')}</button></div></div>`+reservePanel(r,t);
  if(last!==html&&!editing()){panel.firstElementChild.innerHTML=html;last=html;}
 }
 function editing(){return !!document.activeElement?.closest('.reserve-panel')||!!count;}
 function save(el){
  const key=el.dataset.reserve,value=el.type==='checkbox'?el.checked:el.valueAsNumber;
  if(el.type!=='checkbox'&&!el.validity.valid||typeof value==='number'&&!Number.isInteger(value))return;
  const reset=Number(el.dataset.reset)||0,login=el.dataset.login;
  count++;
  pending=pending.then(async()=>{
   try{update(await api.invoke('quota-activation',{action:'reserve',key,value,reset,login}));}
   catch(err){notify(err.message);last='';}
   finally{if(!--count){sync();if(!editing())render();}}
  });
 }
 document.addEventListener('click',async event=>{
  const add=event.target.closest('[data-add-interrupted]');
  if(add&&!add.disabled){
   const id=add.dataset.addInterrupted;
   if(current()?.id!==id)return;
   add.disabled=true;
   try{update(await api.invoke('quota-activation',{action:'add-interrupted',id}));}
   catch(error){notify(error.message);last='';}
   finally{sync();render();}
   return;
  }
  const stop=event.target.closest('[data-interrupt-selected]');
  if(stop&&!stop.disabled){
   const {interruptSelected:id,turn:turnId}=stop.dataset;
   if(current()?.id!==id||current()?.turnId!==turnId)return;
   stop.disabled=true;
   try{update(await api.invoke('quota-activation',{action:'interrupt-selected',id,turnId}));}
   catch(error){notify(error.message);last='';}
   finally{sync();render();}
   return;
  }
  const button=event.target.closest('[data-interrupted]');
  if(!button||button.disabled)return;
  const {interrupted,login,dismiss}=button.dataset;
  button.disabled=true;button.blur();count++;
  try{
   const result=await api.invoke('quota-activation',{action:'interrupted',items:JSON.parse(interrupted),login,dismiss:dismiss==='true'});
   update(result);
  }catch(error){notify(error.message);last='';}
  finally{count--;sync();render();}
 });
 document.addEventListener('input',({target:el})=>{
  if(!el.matches('[data-reserve]')||el.type==='checkbox')return;
  const group=el.closest('.reserve-period'),slider=group.querySelector('[type=range]');
  if(el.type==='range')group.querySelector('[type=number]').value=el.value;
  else if(el.value!==''&&el.validity.valid){slider.min=Math.max(0,+el.value-8);slider.max=Math.min(100,+el.value+8);slider.value=el.value;}
  slider.style.setProperty('--fill',100*(slider.value-slider.min)/(slider.max-slider.min)+'%');
  clearTimeout(timer);
  if(el.type==='number')timer=setTimeout(()=>save(el),400);
 });
 document.addEventListener('change',({target:el})=>{
  if(!el.matches('[data-reserve]'))return;
  clearTimeout(timer);
  if(el.type==='number'&&(!el.validity.valid||el.value===''))el.value=read()[el.dataset.reserve];
  save(el);el.blur();
 });
 return {sync,editing};
}
