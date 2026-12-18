const iso=d=>new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,16);
const day=d=>iso(d).slice(0,10);
const local=s=>new Date(s+'T00:00');

export function quotaRange(prefix,start,end,{e,t}){
 const last=iso(new Date(Date.parse(end)-60000));
 const label=start.endsWith('T00:00')&&end.endsWith('T00:00')
  ?start.slice(0,10)+' → '+last.slice(0,10)
  :start.replace('T',' ')+' → '+end.replace('T',' ');
 return `<button type="button" data-range-picker="${prefix}" aria-haspopup="dialog"><svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path stroke="currentColor" stroke-width="1.7" fill="none" d="M4 5h16v16H4zM4 10h16M8 2v6M16 2v6"/></svg>${e(label)}</button><input type="hidden" id="${prefix}-start" value="${e(start)}"><input type="hidden" id="${prefix}-end" value="${e(end)}">`;
}

export function bindRanges(root,{signal}){
 for(const button of root.querySelectorAll('[data-range-picker]')){
  button.addEventListener('click',()=>{
   const prefix=button.dataset.rangePicker;
   const start=root.querySelector('#'+prefix+'-start'),end=root.querySelector('#'+prefix+'-end');
   const zh=!document.documentElement.lang.startsWith('en'),tr=(cn,en)=>zh?cn:en;
   const limit=prefix==='cost'?root.querySelector('#cost-until').max:null;
   let first='',last='',month=local((limit||end.value.slice(0,10)).slice(0,7)+'-01');
   const oldStart=start.value.slice(0,10),oldEnd=day(new Date(Date.parse(end.value)-60000));
   if(oldEnd&&(!limit||oldEnd<=limit))month=local(oldEnd.slice(0,7)+'-01');
   const panel=document.createElement('dialog');
   panel.className='qa-calendar';
   panel.setAttribute('aria-label',tr('选择日期范围','Select date range'));
   panel.innerHTML=`<header><button data-step="-1" aria-label="${tr('上个月','Previous month')}">‹</button><strong></strong><button data-step="1" aria-label="${tr('下个月','Next month')}">›</button></header>
    <div class="qa-days-grid"></div><p role="status"></p>
    <details><summary>${tr('指定时分（默认全天）','Set times (full days by default)')}</summary>
    <input type="time" aria-label="${tr('开始','Start')}" value="00:00"> → <input type="time" aria-label="${tr('结束','End')}" value="23:59"></details>
    <footer><button data-today>${tr('本月','This month')}</button><button data-close>${tr('取消','Cancel')}</button></footer>`;
   const grid=panel.querySelector('.qa-days-grid'),status=panel.querySelector('p');
   function draw(){
    panel.querySelector('strong').textContent=month.toLocaleDateString(zh?'zh-CN':'en',{year:'numeric',month:'long'});
    grid.replaceChildren();
    for(const name of (zh?[...'一二三四五六日']:['Mo','Tu','We','Th','Fr','Sa','Su'])){
     const el=document.createElement('span');el.textContent=name;grid.append(el);
    }
    for(let d=new Date(month);d.getMonth()===month.getMonth();d.setDate(d.getDate()+1)){
     const b=document.createElement('button'),id=day(d);
     b.dataset.date=id;b.textContent=d.getDate();b.setAttribute('aria-label',id);
     if(d.getDate()===1)b.style.gridColumn=String((d.getDay()+6)%7+1);
     b.disabled=!!limit&&id>limit;
     if(id===(first||oldStart)||id===(first?last:oldEnd))b.className='edge';
     else if(!first&&id>oldStart&&id<oldEnd)b.className='inside';
     grid.append(b);
    }
    status.textContent=first?first+' → '+tr('选择结束日','Choose end'):tr('选择开始日，再选结束日（含当天）','Choose start, then end (inclusive)');
   }
   panel.onclick=event=>{
    if(event.target===panel){
     const box=panel.getBoundingClientRect();
     if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)panel.close();
     return;
    }
    const b=event.target.closest('button');if(!b)return;
    if(b.hasAttribute('data-close'))return panel.close();
    if(b.dataset.step){month.setMonth(month.getMonth()+Number(b.dataset.step));draw();return;}
    if(b.hasAttribute('data-today')){month=local(day(new Date()).slice(0,7)+'-01');draw();return;}
    if(!b.dataset.date)return;
    if(!first){first=b.dataset.date;draw();return;}
    last=b.dataset.date;
    const [a,z]=[first,last].sort(),[from,to]=panel.querySelectorAll('input');
    const left=a+'T'+from.value,right=new Date(Date.parse(z+'T'+to.value)+60000);
    const duration=+right-Date.parse(left);
    if(!(duration>0&&duration<=366*86400000)){
      first='';draw();status.textContent=tr('请重新选择，结束须晚于开始，最多 366 天','Choose again. End must follow start within 366 days');return;
    }
    start.value=left;end.value=iso(right);panel.close();
    end.dispatchEvent(new CustomEvent('change',{bubbles:true,detail:{calendar:true}}));
   };
   grid.onpointerover=event=>{
    const value=event.target.dataset.date;if(!first||!value)return;
    const [a,b]=[first,value].sort();
    for(const el of grid.querySelectorAll('button'))el.classList.toggle('inside',el.dataset.date>a&&el.dataset.date<=b);
   };
   panel.addEventListener('close',()=>panel.remove(),{once:true});
   signal.addEventListener('abort',()=>panel.remove(),{once:true});
   root.querySelector('.quota-analytics').append(panel);draw();panel.showModal();
  },{signal});
 }
}
