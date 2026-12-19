'use strict';
const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('mango',{
  call:(method,args)=>ipcRenderer.invoke('mango:call',method,args),
  listen:callback=>ipcRenderer.on('mango:event',(_,topic,value)=>callback(topic,value))
});
