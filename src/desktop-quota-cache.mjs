import os from 'node:os';
import fs from 'node:fs/promises';
import path from 'node:path';
import {brotliDecompressSync,gunzipSync} from 'node:zlib';
import {normalizeQuota} from './account-quota.mjs';

const endpoint=Buffer.from('https://chatgpt.com/backend-api/wham/usage');
const headerSize=8192, magic=0xc104cac3;
function directory(){
 if(process.platform==='darwin')return path.join(os.homedir(),'Library','Application Support','Codex','web','Codex','Default','Cache','Cache_Data');
 if(process.platform!=='win32'||!process.env.LOCALAPPDATA)return null;
 return path.join(process.env.LOCALAPPDATA,'Packages','OpenAI.Codex_2p2nqsd0c76g0','LocalCache','Roaming','Codex','web','Codex','Default','Cache','Cache_Data');
}

// Chromium blockfile addresses encode type, block count, file number and index.
// Accept only inline keys and small block streams. Never follow external files.
async function readBlock(dir,file,start,length){
 const handle=await fs.open(path.join(dir,'data_'+file),'r');
 try{
  const bytes=Buffer.alloc(length);
  if((await handle.read(bytes,0,length,start)).bytesRead!==length)throw Error('Incomplete block');
  return bytes;
 }finally{await handle.close();}
}
async function stream(dir,entry,index){
 const addr=entry.readUInt32LE(56+index*4),length=entry.readUInt32LE(40+index*4);
 const size=({2:256,3:1024,4:4096})[(addr>>>28)&7],file=(addr>>>16)&255;
 if(!(addr>>>31)||!size||!length||length>size*(1+((addr>>>24)&3)))throw Error('Unsupported block');
 return readBlock(dir,file,headerSize+size*(addr&65535),length);
}
function period(w,at){
 if(!w||!Number.isFinite(w.used_percent)||w.used_percent<0||w.used_percent>100||
    !Number.isSafeInteger(w.limit_window_seconds)||w.limit_window_seconds<=0||w.limit_window_seconds%60||
    !Number.isSafeInteger(w.reset_at)||w.reset_at*1000<=at||
    !Number.isFinite(w.reset_after_seconds)||Math.abs(w.reset_at-w.reset_after_seconds-at/1000)>60)return null;
 return {usedPercent:w.used_percent,windowDurationMins:w.limit_window_seconds/60,resetsAt:w.reset_at};
}
async function decode(dir,entry,current,now){
 const headers=await stream(dir,entry,0),body=await stream(dir,entry,1);
 if(!headers.equals(await stream(dir,entry,0)))return null;
 const lines=headers.toString('latin1').split('\0');
 if(!lines.includes('HTTP/1.1 200')||!lines.some(line=>/^content-type:\s*application\/json\b/i.test(line)))return null;
 const field=name=>lines.find(line=>line.toLowerCase().startsWith(name+':'))?.slice(name.length+1).trim();
 const updatedAt=Date.parse(field('date'));
 if(!Number.isFinite(updatedAt)||updatedAt>now+5000||now-updatedAt>86400000)return null;
 const encoding=field('content-encoding'),opts={maxOutputLength:128*1024};
 const data=JSON.parse(encoding==='br'?brotliDecompressSync(body,opts):encoding==='gzip'?gunzipSync(body,opts):body);
 if(data.account_id!==current.workspace||typeof data.email!=='string'||data.email.toLowerCase()!==current.email.toLowerCase())return null;
 const primary=period(data.rate_limit?.primary_window,updatedAt),secondary=period(data.rate_limit?.secondary_window,updatedAt);
 if(!primary&&!secondary)return null;
 const credits=data.credits;
 const buckets=normalizeQuota({rateLimits:{primary,secondary,credits:{hasCredits:credits?.has_credits,unlimited:credits?.unlimited,balance:credits?.balance}}});
 return {id:current.id,updatedAt,buckets};
}
export async function readDesktopQuota(current,dir=directory(),now=Date.now()){
 if(!dir||!current?.workspace||!current.email||!current.id)return null;
 try{
  const size=(await fs.stat(path.join(dir,'data_1'))).size;
  if(size<=headerSize||size>headerSize+16*1024*1024)return null;
  const bytes=await readBlock(dir,1,0,size);
  if(bytes.readUInt32LE(0)!==magic)return null;
  let latest=null,attempts=0;
  for(let i=bytes.indexOf(endpoint,headerSize);i>=0&&attempts<8;i=bytes.indexOf(endpoint,i+1)){
   const offset=i-i%256,entry=bytes.subarray(offset,offset+256);
   if(entry.length<256||entry.readUInt32LE(20)!==0||entry.readUInt32LE(36)!==0||
      offset+96+entry.readUInt32LE(32)!==i+endpoint.length||i<offset+96||(i>offset+96&&bytes[i-1]!==32))continue;
   attempts++;
   const value=await decode(dir,entry,current,now).catch(()=>null);
   if(value&&(!latest||value.updatedAt>latest.updatedAt))latest=value;
  }
  return latest;
 }catch{return null;}
}

// UI only. Never publish desktop cache data to automation or quota history.
export function createDesktopQuotaReader(read=readDesktopQuota){
 let latest=null,next=0,pending=false,lastId;
 return current=>{
  if(lastId!==current?.id){latest=null;next=0;lastId=current?.id;}
  if(current&&!pending&&Date.now()>=next){
   pending=true;next=Date.now()+5000;
   read(current).then(value=>{if(lastId===current.id)latest=value;}).catch(()=>{}).finally(()=>{pending=false;});
  }
  return latest;
 };
}
