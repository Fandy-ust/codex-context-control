import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {root,readJSON,atomicJSON} from './paths.mjs';
const execute=promisify(execFile);
export function expectedChecksum(text,filename){const match=text.trim().match(/^([a-f0-9]{64})\s+\*?([^\r\n]+)$/i);if(!match||match[2]!==filename)throw Error('更新校验文件无效');return match[1].toLowerCase();}
export function transferControl(file,transfer){
 return ()=>{
  try{
   const [id,action]=fs.readFileSync(file+'.control','utf8').split(':');
   return id===transfer?action:null;
  }catch{return null;}
 };
}
export function checkCancellation(control){
 if(control()==='cancel')throw Object.assign(Error('更新已取消'),{code:'UPDATE_CANCELLED'});
}
export async function downloadVerified(update,directory,{fetcher=fetch,onProgress=()=>{},control=()=>null}={}){
 const prefix='https://github.com/Fandy-ust/codex-context-control/releases/download/';
 if(!update.url?.startsWith(prefix)||!update.checksumURL?.startsWith(prefix)||path.basename(update.filename)!==update.filename)throw Error('更新来源无效');
 const target=path.join(directory,update.filename),stage=target+'.partial';
 let bytes=0,lastReport=-Infinity,hash=crypto.createHash('sha256'),expected;
 const handle=await fsp.open(stage,'w',0o600);
 try{
  for(;;){
   checkCancellation(control);
   if(control()==='pause'){
    onProgress({stage:'paused',downloaded:bytes});
    while(control()==='pause')await new Promise(resolve=>setTimeout(resolve,150));
    checkCancellation(control);
    onProgress({stage:'download',downloaded:bytes});
   }
   const request=new AbortController();
   const timer=setInterval(()=>{if(['cancel','pause'].includes(control()))request.abort();},120);
   const signal=AbortSignal.any([request.signal,AbortSignal.timeout(180000)]);
   try{
    if(!expected){
     const checksum=await fetcher(update.checksumURL,{signal});if(!checksum.ok)throw Error('无法下载更新校验文件');
     expected=expectedChecksum(await checksum.text(),update.filename);
     if(update.sha256&&update.sha256!==expected)throw Error('版本文件与下载校验值不一致');
    }
    if(bytes===update.size)break;
    const response=await fetcher(update.url,{signal,headers:bytes?{Range:'bytes='+bytes+'-'}:{}});
    if(!response.ok||!response.body)throw Error('无法下载更新');
    if(bytes&&response.status===200){
     await handle.truncate(0);bytes=0;hash=crypto.createHash('sha256');
    }else if(bytes&&response.headers.get('content-range')!=='bytes '+bytes+'-'+(update.size-1)+'/'+update.size)throw Error('更新文件大小异常');
    for await(const chunk of response.body){
     if(request.signal.aborted)break;
     if(bytes+chunk.length>update.size||bytes+chunk.length>256*1024*1024)throw Error('更新文件大小异常');
     let offset=0;
     while(offset<chunk.length)offset+=(await handle.write(chunk,offset,chunk.length-offset,bytes+offset)).bytesWritten;
     hash.update(chunk);bytes+=chunk.length;
     const now=performance.now();
     if(bytes===update.size||now-lastReport>=250){onProgress({stage:'download',downloaded:bytes});lastReport=now;}
     if(['pause','cancel'].includes(control())){request.abort();break;}
    }
    if(!request.signal.aborted)break;
   }catch(error){if(!request.signal.aborted)throw error;}
   finally{clearInterval(timer);}
  }
  checkCancellation(control);
  onProgress({stage:'verify'});
  if(bytes!==update.size||hash.digest('hex')!==expected)throw Error('更新文件校验失败');
 }catch(error){await handle.close();await fsp.rm(stage,{force:true});throw error;}
 await handle.close();await fsp.rename(stage,target);return target;
}
export async function detachUpdateMount(mount,{run=execute,pause=ms=>new Promise(r=>setTimeout(r,ms))}={}){
 for(let attempt=0;attempt<3;attempt++){
  try{await run('/usr/bin/hdiutil',['detach',mount],{timeout:10000});return true;}catch{if(attempt<2)await pause(1500);}
 }
 return false;
}
async function main(){
 const stateFile=process.env.CONTEXT_CONTROL_UPDATE_STATE||path.join(root,'updates.json');let mount,folder;
 const set=change=>atomicJSON(stateFile,{...readJSON(stateFile,{}),...change});
 try{
  const {update,transfer}=readJSON(stateFile)??{},control=transferControl(stateFile,transfer);if(!update)throw Error('没有可安装的更新');
  folder=await fsp.mkdtemp(path.join(root,'update-'));const image=await downloadVerified(update,folder,{onProgress:set,control});
  mount=path.join(folder,'volume');await fsp.mkdir(mount);
  await execute('/usr/bin/hdiutil',['attach','-readonly','-nobrowse','-mountpoint',mount,image],{timeout:60000});
  const installer=path.join(mount,'Install Context Manager.app');
  await execute('/usr/bin/codesign',['--verify','--strict','--deep',installer],{timeout:30000});
  const metadata=readJSON(path.join(installer,'Contents/Resources/payload-manifest.json'));
  if(metadata?.version!==update.version||metadata?.arch!=='arm64')throw Error('更新包版本不匹配');
  checkCancellation(control);
  set({phase:'installing',stage:'install'});
  // The native installer verifies every payload hash before replacing the app.
  await execute(path.join(installer,'Contents/MacOS/Installer'),['--install-update'],{timeout:180000});
  set({phase:'installed',finishedAt:Date.now(),error:null});
 }catch(error){if(error.code==='UPDATE_CANCELLED'){set({phase:'cancelled',error:null,pid:null});return;}set({phase:'error',error:error.message,pid:null});process.exitCode=1;}
 finally{
  const detached=!mount||await detachUpdateMount(mount);
  if(folder&&detached){try{await fsp.rm(folder,{recursive:true,force:true});set({pid:null,cleanupPending:null});}catch{set({pid:null,cleanupPending:folder});}}
  else set({pid:null,cleanupPending:folder??null});
 }
}
if(process.argv[1]===fileURLToPath(import.meta.url))main();
