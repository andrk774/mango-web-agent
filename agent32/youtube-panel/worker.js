'use strict';
importScripts('url.js');
chrome.sidePanel.setPanelBehavior({openPanelOnActionClick:true});
chrome.runtime.onMessage.addListener((message,sender,reply)=>{
  if(message?.type!=='open-youtube'||sender.id!==chrome.runtime.id||!sender.tab||sender.frameId!==0)return;
  const source=new URL(sender.url);
  const pattern=chrome.runtime.getManifest().content_scripts[0].matches[0];
  const url=youtubeAddress(message.url);
  if(!url||source.pathname!=='/agent/'||source.protocol+'//'+source.hostname+'/agent/*'!==pattern){
    reply({ok:false});return;
  }
  // Call open during the original user gesture, before waiting on any tab operation.
  const windowId=sender.tab.windowId;
  chrome.sidePanel.open({windowId})
    .then(()=>chrome.tabs.create({windowId,active:true,url}))
    .then(()=>reply({ok:true}),()=>reply({ok:false}));
  return true;
});
