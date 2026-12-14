import {spawn} from 'node:child_process';
import readline from 'node:readline';
import {realBinary,codexHome} from './paths.mjs';
export function nativeSession({binary=realBinary(),timeout=20000,launcherArgs=[],client},read){
 return new Promise((resolve,reject)=>{
  const child=spawn(binary,[...launcherArgs,'app-server','--listen','stdio://'],{windowsHide:true,stdio:['pipe','pipe','ignore'],env:{...process.env,CODEX_HOME:codexHome}});
  let done=false,sequence=0,total=0;const pending=new Map();
  const lines=readline.createInterface({input:child.stdout});
  const finish=(error,value)=>{if(done)return;done=true;clearTimeout(timer);lines.close();child.stdin.end();if(child.pid)child.kill('SIGTERM');for(const p of pending.values())p.reject(error??Error('Codex session closed'));pending.clear();error?reject(error):resolve(value);};
  const timer=setTimeout(()=>finish(Error('Codex 请求超时')),timeout);
  const call=(method,params={})=>new Promise((resolve,reject)=>{const id=++sequence;pending.set(id,{resolve,reject});child.stdin.write(JSON.stringify({id,method,params})+'\n');});
  child.on('error',error=>finish(error));child.stdin.on('error',error=>finish(error));
  child.on('exit',()=>{if(!done)finish(Error('Codex 连接已关闭'));});
  lines.on('line',line=>{total+=line.length;if(total>2*1024*1024){finish(Error('Codex 响应过大'));return;}let message;try{message=JSON.parse(line);}catch{return;}const p=pending.get(message.id);if(p){pending.delete(message.id);message.error?p.reject(Error(message.error.message??'Codex 请求失败')):p.resolve(message.result);}});
  (async()=>{try{
    await call('initialize',{clientInfo:{name:client,version:'1'}});child.stdin.write(JSON.stringify({method:'initialized'})+'\n');
    const response=await read(call);
    finish(null,response);
  }catch(error){finish(error);}})();
 });
}
