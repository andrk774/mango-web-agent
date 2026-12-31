// The local rules and ClamAV always see the very same byte snapshot.
(function(root){
'use strict';
const core=root.MangoGuardCore376;
const levels={info:0,unknown:1,warn:2,high:3};
const unavailable='ClamAV не завершил проверку. Откройте «Базы» и запустите самопроверку.';
const error=()=>new Error(unavailable);
let pending;
const mobile=()=>!!root.MangoPost;
function callAndroid(op,bytes){
 if(pending)throw error();
 const bridge=root.MangoPost;
 const seq=crypto.getRandomValues(new Uint32Array(1))[0]%2147483646+1;
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>finish(null),op==='install'?600000:210000);
  function finish(result){
   if(pending?.seq!==seq)return;
   pending=null;clearTimeout(timer);
   if(result?.error&&result.engine!=='ClamAV')reject(Error(result.error));
   else if(result)resolve(result);
   else reject(error());
  }
  pending={seq,finish};
  try{
   if(op==='scan'){
    if(!bridge.avBegin(seq,bytes.byteLength))throw error();
    // Small calls avoid WebView's IPC size limits. Never pass a file path from JS.
    for(let i=0;i<bytes.length;i+=49152){
     const block=bytes.subarray(i,i+49152);
     if(!bridge.avChunk(seq,btoa(String.fromCharCode(...block))))throw error();
    }
   }
   if(!bridge.avRun(seq,op))throw error();
  }catch{
   try{bridge.avAbort(seq)}catch{}
   finish(null);
  }
 });
}
async function call(op,bytes){
 if(mobile())return callAndroid(op,bytes);
 const body=bytes||'{}';
 const response=await fetch('/api/av'+op,{method:'POST',body,credentials:'omit',
  headers:{'X-Workshop':key367,'Content-Type':'application/octet-stream'},
  signal:AbortSignal.timeout(210000)});
 if(!response.ok)throw error();
 const result=await response.json();
 if(result?.error)throw error();
 return result;
}
async function status(){
 try{
  const s=await call('status');
  if(typeof s.ready!=='boolean'||!Array.isArray(s.databases))throw error();
  const age=Math.floor(Date.now()/1000)-s.dailyAt;
  const dated=Number.isSafeInteger(s.dailyAt)&&s.dailyAt>0&&age>=0;
  return {...s,full:s.full===true,dated,stale:!dated||!!s.stale||age>7*86400};
 }catch{return {ready:false,full:false,databases:[],reason:'Нет связи с ClamAV. Обновите приложение и проверьте установку движка.'}}
}
async function native(bytes){
 try{
  const r=await call('scan',bytes);
  if(r?.engine!=='ClamAV'||typeof r.level!=='string'||!Object.prototype.hasOwnProperty.call(levels,r.level)||!Array.isArray(r.reasons)||
     !r.reasons.length||r.reasons.some(x=>typeof x!=='string'||!x.trim()))throw error();
  return r;
 }catch{return {level:'unknown',reasons:[unavailable]}}
}
async function scan(file,rules){
 if(!file||!Number.isSafeInteger(file.size)||file.size<0||file.size>core.MAX_BYTES)return core.scan(file,rules);
 let bytes;
 try{bytes=new Uint8Array(await file.arrayBuffer())}
 catch{return {level:'unknown',reasons:['Не удалось прочитать выбранный файл.']}}
 if(bytes.length!==file.size)return {level:'unknown',reasons:['Файл изменился при чтении. Выберите его заново.']};
 const local=await core.scan({name:file.name,size:file.size,arrayBuffer:()=>bytes.buffer},rules);
 const av=await native(bytes);
 const level=levels[av.level]>levels[local.level]?av.level:local.level;
 const reasons=local.level===level&&level!=='info'?[...local.reasons,...av.reasons]:[...av.reasons,...local.reasons];
 return {...local,level,reasons,antivirus:av.level};
}
async function selftest(){
 const marker=new TextEncoder().encode(['MANGO','CLAMAV','SELFTEST','377','F64EDD8F'].join('-'));
 const r=await native(marker);
 if(r.level!=='high'||!r.reasons.some(x=>x.includes('Mango.Test.Offline-377')))
  throw Error('Не удалось распознать контрольную метку. Проверьте установку ClamAV и базы.');
 return 'ClamAV распознал безопасную контрольную метку. Проверка движка прошла успешно.';
}
root.MangoAV377=Object.freeze({status,scan,selftest,
 install:()=>mobile()?call('install'):Promise.reject(error()),
 receive:(seq,result)=>{if(seq===pending?.seq)pending.finish(result)}
});
})(globalThis);
