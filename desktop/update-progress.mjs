import {BrowserWindow} from 'electron';
import {fileURLToPath} from 'node:url';
import {L} from '../src/localization.mjs';

const asset=name=>fileURLToPath(new URL(name,import.meta.url));
const active=s=>['downloading','installing'].includes(s.phase);
const titles={paused:'下载已暂停',cancelled:'更新已取消',prepare:'正在准备更新',download:'正在下载更新',verify:'正在验证更新',extract:'正在解压更新',install:'正在安装更新',installed:'更新已完成',error:'更新失败'};

export function createUpdateProgress({updater,refresh}){
  let win,timer,latest,pending;
  function show(){
    clearTimeout(timer);
    if(win){win.showInactive();return;}
    const panel=win=new BrowserWindow({width:384,height:210,frame:false,transparent:true,resizable:false,
      alwaysOnTop:true,skipTaskbar:true,show:false,title:'Context Manager',
      webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,preload:asset('update-preload.cjs')}});
    panel.webContents.ipc.on('update-control',(_event,action,transfer)=>{
      if(win===panel)updater.control(action,transfer);
    });
    panel.on('closed',()=>{if(win===panel)win=null;});
    panel.webContents.once('did-finish-load',()=>{
      if(win===panel){panel.webContents.send('progress',latest);panel.showInactive();}
    });
    void panel.loadFile(asset('renderer/update.html'));
  }
  function render(s){
    clearTimeout(timer);
    const stage=active(s)?s.stage||(s.phase==='installing'?'install':'download'):s.phase;
    latest={stage,transfer:s.transfer,toggle:L(stage==='paused'?'继续':'暂停下载'),cancel:L('取消更新'),title:L(titles[stage]||titles.prepare),version:s.version,downloaded:s.downloaded,total:s.total,
      close:L(active(s)||stage==='prepare'?'隐藏进度，继续后台更新':'关闭'),
      detail:stage==='error'?L(s.error||'更新失败'):stage==='installed'?L('更新已安装，请重开 Codex'):''};
    win?.webContents.send('progress',latest);
    if(active(s))timer=setTimeout(()=>render(updater.status()),300);
    else if(stage!=='prepare'){
      refresh();
      if(!win&&stage==='error')show();
      if(stage!=='error')timer=setTimeout(()=>win?.close(),3500);
    }
  }
  async function install(){
    show();
    render({phase:'prepare',version:updater.status().version});
    try{const result=await updater.install();render(result);return result;}
    catch(error){render({phase:'error',error:error.message});throw error;}
  }
  return {
    start(){if(active(updater.status())){this.resume();return updater.status();}return pending??=install().finally(()=>{pending=null;});},
    resume(){
      const s=updater.status();
      if(active(s)||(s.phase==='installed'&&Date.now()-s.finishedAt<15000)){show();render(s);}
    }
  };
}
