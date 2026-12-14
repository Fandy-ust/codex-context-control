const {contextBridge,ipcRenderer,webUtils}=require('electron');
const actions=new Set(['codex-backups','account-switch','confirm-account-switch','confirm-login-remove','cloud-copy-credential','cloud-sync','queue-image-preview','queue-paste-image','queue-pick-files','task-queue','state','statistics','preflight','policy','clear','compact','defaults','extension','context-reminders','compensation','scan','refresh-model-prices','refresh-codex-models','cost-pricing','check-update','install-update','preferences','speed-summary','update-preferences','language','open-main','open-codex','hide','quit','diagnostics','interaction','open-live','shortcut-save','shortcut-recording','integration-set','open-logs','quota-activation','quota-refresh','quota-analytics','quota-credit-baseline','quota-select','confirm-account-delete','confirm-compact','open-reference']);
contextBridge.exposeInMainWorld('contextManager',Object.freeze({
  filePath:file=>webUtils.getPathForFile(file),
  invoke:(action,params={})=>{if(!actions.has(action))return Promise.reject(Error('Unknown action'));return ipcRenderer.invoke('context-manager',action,params).catch(error=>{throw Error(error.message.replace(/^Error invoking remote method '[^']+': (?:Error: )?/,''));});},
  onSelect:callback=>{const listener=(_event,id)=>callback(id);ipcRenderer.on('select-chat',listener);return ()=>ipcRenderer.removeListener('select-chat',listener);},
  onRefresh:callback=>{const listener=()=>callback();ipcRenderer.on('refresh',listener);return ()=>ipcRenderer.removeListener('refresh',listener);},
  onModels:callback=>ipcRenderer.on('model-notice',(_event,ids)=>callback(ids)),
  onSettings:callback=>{const listener=()=>callback();ipcRenderer.on('open-settings',listener);return ()=>ipcRenderer.removeListener('open-settings',listener);}
}));
