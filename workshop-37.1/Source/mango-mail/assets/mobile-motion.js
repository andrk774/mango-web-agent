'use strict';
(()=>{
 const native=window.StudioBridge;
 let voice,exporting,writing=false;
 // The system may suspend rendering and audio capture when the screen times out.
 // Keep it on only while this editor is visible and a local task is in progress.
 if(typeof native?.studioBusy==='function'){
  document.addEventListener('DOMContentLoaded',()=>{
   const modals=[...document.querySelectorAll('#wait,#vBusy')];
   const update=()=>native.studioBusy(!document.hidden&&modals.some(el=>el.open));
   const observer=new MutationObserver(update);
   for(const el of modals)observer.observe(el,{attributes:true,attributeFilter:['open']});
   document.addEventListener('visibilitychange',update);
   update();
  },{once:true});
 }
 const chunk=96*1024;
 const messages={
  voice:'Нет установленного локального голоса. Загрузите голос в настройках Android или добавьте запись.',
  file:'Не удалось записать файл. Проверьте свободное место.'
 };
 window.motionVoiceReady374=ok=>{
  if(!voice)return;
  const {resolve,reject,signal,cancel}=voice;voice=null;
  signal?.removeEventListener('abort',cancel);
  try{
   signal?.throwIfAborted();
   if(!ok)throw Error(messages.voice);
   const count=native.voiceSize();
   if(!(count>44))throw Error(messages.voice);
   const bytes=new Uint8Array(count);
   for(let i=0;i<count;i+=chunk){
    const encoded=native.voiceRead(i);
    if(!encoded)throw Error(messages.voice);
    const text=atob(encoded);
    if(text.length!==Math.min(chunk,count-i))throw Error(messages.voice);
    for(let j=0;j<text.length;j++)bytes[i+j]=text.charCodeAt(j)
   }
   resolve(bytes.buffer)
  }catch(e){reject(e)}finally{native.voiceClear()}
 };
 window.motionExportDone374=code=>{
  if(!exporting)return;
  const {resolve,reject}=exporting;exporting=null;
  if(code<0)reject(Error(messages.file));else resolve(code===1)
 };
 window.MangoMobile374=Object.freeze({
  speak(text,signal){
   return new Promise((resolve,reject)=>{
    if(voice)throw Error('Дождитесь завершения озвучки');
    text=String(text).trim();
    if(!text||text.length>1500)throw Error('Для озвучки укажите от 1 до 1500 знаков на сцену');
    signal?.throwIfAborted();
    const cancel=()=>native.cancelVoice?.();
    voice={resolve,reject,signal,cancel};
    signal?.addEventListener('abort',cancel,{once:true});
    try{native.speak(text)}catch(e){signal?.removeEventListener('abort',cancel);voice=null;reject(e)}
   })
  },
  async save(name,blob,signal){
   signal?.throwIfAborted();
   if(writing)throw Error('Уже идёт сохранение');
   if(!blob?.size||blob.size>128*1024*1024)throw Error('Размер файла должен быть от 1 байта до 128 МиБ');
   if(!native.begin(String(name),blob.size))throw Error(messages.file);
   writing=true;
   try{
    for(let i=0;i<blob.size;i+=chunk){
     const bytes=new Uint8Array(await blob.slice(i,i+chunk).arrayBuffer());
     signal?.throwIfAborted();
     let text='';
     for(let j=0;j<bytes.length;j+=8192)text+=String.fromCharCode(...bytes.subarray(j,j+8192));
     if(!native.append(btoa(text)))throw Error(messages.file)
    }
    signal?.throwIfAborted();
    return await new Promise((resolve,reject)=>{
     exporting={resolve,reject};
     if(!native.finishSave())window.motionExportDone374(-1)
    })
   }catch(e){exporting=null;native.abortSave();throw e}
   finally{writing=false}
  },
  close(){native.close()}
 })
})();
