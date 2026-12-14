import fs from 'node:fs';
import path from 'node:path';
import {probeAppServer} from './runtime-probe.mjs';
import {realBinary,settings} from './paths.mjs';

const events=['userPromptSubmit','postToolUse','postCompact'];
const issueMessages={
  missing:'未找到上下文提醒 Hook，请关闭再开启提醒，然后在 Codex 设置 → Hooks 中审核。',
  disabled:'提醒 Hook 已禁用，请到 Codex 设置 → Hooks 中启用并信任。',
  review:'提醒 Hook 待审核，请到 Codex 设置 → Hooks 中审核并信任。'
};
export function assessHooks(result,command,stopCommand){
  const entry=result?.data?.[0];
  if(!Array.isArray(entry?.hooks)||entry.errors?.length||!command)throw Error('Hook status unavailable');
  function check(event,expected){
    const found=entry.hooks.filter(h=>h.eventName===event&&(h.command??h.handler?.command)===expected);
    if(!found.length)return 'missing';
    if(found.some(h=>h.enabled===false))return 'disabled';
    if(found.some(h=>['modified','untrusted'].includes(h.trustStatus)))return 'review';
    return found.every(h=>h.trustStatus==='trusted')?'trusted':'unknown';
  }
  const results=events.map(event=>[event,check(event,command)]);
  const state=['missing','disabled','review','unknown'].find(s=>results.some(([,v])=>v===s))??'trusted';
  return {state,blocked:!!issueMessages[state],events:results.filter(([,v])=>v!=='trusted').map(([name])=>name),
    message:issueMessages[state]??(state==='trusted'?'上下文提醒 Hook 已启用并受信任。':'无法确认 Hook 状态，稍后自动重试。'),
    stop:stopCommand?check('stop',stopCommand):null};
}

// Query Codex itself. A previous delivery receipt cannot prove current trust.
export function createHookTrustMonitor({home,codex,now=Date.now,probe=probeAppServer,binary=realBinary,readSettings=settings}){
  let key,cache,pending,expires=0,nextScan=0;
  const files=[path.join(codex,'hooks.json'),path.join(codex,'config.toml'),path.join(home,'settings.json')];
  return function inspect(saved){
    if(!saved.enabled){cache=null;nextScan=0;return null;}
    const time=now();
    if(pending||time<nextScan)return cache;
    nextScan=time+1500;
    const signature=JSON.stringify([saved.command,...files.map(file=>{
      try{const s=fs.statSync(file);return [s.mtimeMs,s.ctimeMs,s.size];}catch{return null;}
    })]);
    if(cache&&signature===key&&time<expires)return cache;
    if(key!==signature||!cache)cache={state:'checking',blocked:false,events:[],message:'正在检测 Hook 信任状态…'};
    key=signature;
    pending=Promise.resolve().then(async()=>{
      const stop=readSettings().hookCommand;
      const result=await probe({command:binary(),cwd:home,env:{...process.env,CODEX_HOME:codex},hookDirectory:home,timeout:6000});
      return assessHooks(result,saved.command,stop);
    }).catch(()=>({state:'unknown',blocked:false,events:[],message:'无法确认 Hook 状态，稍后自动重试。'}))
      .then(value=>{cache=value;expires=now()+(value.state==='unknown'?60000:900000);})
      .finally(()=>{pending=null;});
    return cache;
  };
}
