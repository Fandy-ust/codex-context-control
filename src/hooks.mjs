import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {atomicJSON} from './paths.mjs';

export function editOwnedHook(options){return editOwnedHooks({...options,events:['Stop']});}
export function editOwnedHooks({file,home,command,previousCommand=command,remove=false,events=['Stop'],timeout=2,statusMessage='Context Control: reading this chat budget'}){
  const before=fs.existsSync(file)?fs.readFileSync(file):null,doc=before?JSON.parse(before):{};
  if(!doc||typeof doc!=='object'||Array.isArray(doc)||doc.hooks!=null&&(typeof doc.hooks!=='object'||Array.isArray(doc.hooks)))throw Error('hooks.json 配置无效');
  const commands=new Set([command,previousCommand].filter(Boolean));
  const next={...doc.hooks};
  for(const event of events){
    const groups=next[event]??[];if(!Array.isArray(groups))throw Error(event+' hooks 配置无效');
    const owned=h=>h.type==='command'&&commands.has(h.command);
    const replacement={type:'command',command,timeout,statusMessage};
    let inserted=false;
    const kept=groups.flatMap(group=>{
      if(!group?.hooks?.some(owned))return [group];
      const hooks=group.hooks.flatMap(h=>{
        if(!owned(h))return [h];
        if(remove||inserted)return [];
        inserted=true;
        return [replacement];
      });
      return hooks.length?[{...group,hooks}]:[];
    });
    if(!remove&&!inserted)kept.push({hooks:[replacement]});
    if(kept.length||Object.hasOwn(next,event))next[event]=kept;
  }
  doc.hooks=next;
  if(before&&JSON.stringify(JSON.parse(before))===JSON.stringify(doc)||!before&&remove)return;
  const backup=path.join(home,'backups',new Date().toISOString().replaceAll(':','-')+'-'+crypto.randomBytes(3).toString('hex'));fs.mkdirSync(backup,{recursive:true,mode:0o700});
  if(before)fs.writeFileSync(path.join(backup,'hooks.json'),before,{mode:0o600});
  if((fs.existsSync(file)?fs.readFileSync(file).toString('base64'):null)!==(before?before.toString('base64'):null))throw Error('hooks.json 在安装期间变化，已取消写入');
  atomicJSON(file,doc);
}
