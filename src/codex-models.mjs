import fs from 'node:fs';
import path from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';
import {codexHome,root,atomicJSON,readJSON} from './paths.mjs';
import {nativeSession} from './native-session.mjs';
import {listPickerModels} from './picker-models.mjs';

const source='https://raw.githubusercontent.com/openai/codex/main/codex-rs/models-manager/models.json';
const visible=rows=>[...new Set(rows.filter(m=>m?.visibility==='list'&&typeof m.slug==='string'&&/^[\w.-]{1,100}$/.test(m.slug??'')).map(m=>m.slug))];

export function readCatalog(home=codexHome){
  try{return JSON.parse(fs.readFileSync(path.join(home,'models_cache.json'),'utf8'));}
  catch{return null;}
}

// On first use, only announce newer entries ahead of the first known model.
// Later compare snapshots as well, so additions lower in the list are detected.
export function createCatalogCheck({home=root,local=readCatalog,fetcher=fetch,now=Date.now}={}){
  const file=path.join(home,'codex-model-updates.json');
  let pending;
  async function check(){
    const cache=local();
    const known=new Set(Array.isArray(cache?.models)?visible(cache.models):[]);
    let snapshot=readJSON(file,{});
    if(!snapshot?.checkedAt||now()-snapshot.checkedAt>=6*3600000){
      const response=await fetcher(source,{redirect:'error',signal:AbortSignal.timeout(12000)});
      if(!response.ok)throw Error('无法读取 Codex 官方模型目录');
      const ids=visible((await response.json()).models);
      if(!ids.length)throw Error('Codex 官方模型目录为空');
      const first=ids.findIndex(id=>known.has(id));
      const additions=snapshot.ids?ids.filter(id=>!snapshot.ids.includes(id)):ids.slice(0,first<0?1:first);
      snapshot={ids,checkedAt:now(),candidates:[...new Set([...(snapshot.candidates??[]),...additions])].filter(id=>ids.includes(id))};
      atomicJSON(file,snapshot);
    }
    return {missing:snapshot.candidates.filter(id=>!known.has(id))};
  }
  return ()=>pending??=check().finally(()=>{pending=null;});
}

export async function refreshCatalog({read=readCatalog,session=nativeSession}={}){
  const started=Date.now();
  return session({client:'codex_desktop',timeout:22000},async call=>{
    const models=await listPickerModels(call);
    if(!models.length)throw Error('Codex 未返回可用模型');
    // Allow for an asynchronous disk write. A bundled fallback alone is insufficient.
    for(let i=0;i<20;i++){
      const cache=read();
      if(Array.isArray(cache?.models)&&Date.parse(cache.fetched_at)>=started-300000){
        const ids=new Set(visible(cache.models));
        if(models.every(m=>ids.has(m.id)))return models;
      }
      await wait(100);
    }
    throw Error('未能验证 Codex 模型缓存，请检查登录和网络后重试');
  });
}
