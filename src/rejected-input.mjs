import fs from 'node:fs';
import path from 'node:path';
import {durableWrite} from './durable-files.mjs';

const MAX_DRAFT_BYTES=16*1024*1024;
const MAX_DRAFTS=20;
const chatIdPattern=/^[0-9a-f-]{36}$/i;

export function saveRejectedInput(home,chatId,input){
  if(typeof chatId!=='string'||!chatIdPattern.test(chatId)||!Array.isArray(input)||!input.length)return null;
  const folder=path.join(home,'unsent-inputs'),file=path.join(folder,chatId+'.json');
  const retained=[];
  let bytes=256;
  // Reserve space for text before larger embedded attachments.
  for(const item of [...input.filter(item=>item?.type==='text'),...input.filter(item=>item?.type!=='text')]){
    const serialized=JSON.stringify(item,null,2)??'null';
    const size=Buffer.byteLength(serialized)+8+serialized.split('\n').length*4;
    if(bytes+size>MAX_DRAFT_BYTES)continue;
    bytes+=size;retained.push(item);
  }
  if(!retained.length)return null;
  const partial=retained.length!==input.length;
  const encoded=JSON.stringify({threadId:chatId,partial,input:partial?retained:input},null,2)+'\n';
  durableWrite(file,encoded);
  try{
    const drafts=fs.readdirSync(folder).filter(name=>chatIdPattern.test(name.slice(0,-5))&&name.endsWith('.json')&&name!==chatId+'.json')
      .map(name=>{const candidate=path.join(folder,name);return {candidate,modified:fs.lstatSync(candidate).mtimeMs};})
      .sort((a,b)=>b.modified-a.modified);
    for(const {candidate} of drafts.slice(MAX_DRAFTS-1))fs.unlinkSync(candidate);
  }catch{}
  return {file,partial};
}
