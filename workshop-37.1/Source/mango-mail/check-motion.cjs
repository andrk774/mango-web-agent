'use strict';
// Node 20+. Test the app-facing interface and strict byte boundaries without an Android device.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const chunk=96*1024;
let received=[],speaking,fail=false,answer=1,aborted=0;
const bytes=Buffer.alloc(chunk*3+71);
for(let i=0;i<bytes.length;i++)bytes[i]=(i*73)%256;
const window={StudioBridge:{
 speak(text){speaking=text;setImmediate(()=>window.motionVoiceReady374(!fail))},
 voiceSize(){return bytes.length},
 voiceRead(offset){return bytes.subarray(offset,offset+chunk).toString('base64')},
 voiceClear(){speaking=null},
 begin(name,count){received=[];return /[.]png$/.test(name)&&count>0},
 append(b64){
  if(fail)return false;
  const b=Buffer.from(b64,'base64');assert.ok(b.length<=chunk);received.push(b);return true
 },
 finishSave(){setImmediate(()=>window.motionExportDone374(answer));return true},
 abortSave(){aborted++}
}};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'assets/mobile-motion.js'),'utf8'),{window,atob,btoa});
const api=window.MangoMobile374;
(async()=>{
 for(const size of [1,chunk-1,chunk,chunk+1,bytes.length]){
  assert.equal(await api.save('Проба.png',new Blob([bytes.subarray(0,size)])),true);
  assert.deepEqual(Buffer.concat(received),bytes.subarray(0,size))
 }
 answer=0;assert.equal(await api.save('отмена.png',new Blob([bytes])),false);
 answer=-1;await assert.rejects(api.save('ошибка.png',new Blob([bytes])),/записать/);
 await assert.rejects(api.save('пусто.png',new Blob([])),/Размер/);
 await assert.rejects(api.save('путь.exe',new Blob([bytes])),/записать/);
 const speech=api.speak('Тест');
 assert.equal(speaking,'Тест');
 await assert.rejects(api.speak('Ещё тест'),/Дождитесь/);
 assert.deepEqual(Buffer.from(await speech),bytes);assert.equal(speaking,null);
 fail=true;
 await assert.rejects(api.speak('Тест'),/голоса/);
 await assert.rejects(api.save('обрыв.png',new Blob([bytes])),/записать/);assert.equal(aborted,2);
 fail=false;answer=1;assert.equal(await api.save('повтор.png',new Blob([bytes])),true);
 const pending=api.save('первый.png',new Blob([bytes]));
 await assert.rejects(api.save('второй.png',new Blob([bytes])),/Уже идёт/);
 assert.equal(await pending,true);
 const picker=window.StudioBridge.finishSave;
 window.StudioBridge.finishSave=()=>false;
 await assert.rejects(api.save('сбой.png',new Blob([bytes])),/записать/);
 window.StudioBridge.finishSave=picker;
 const controller=new AbortController();
 const interrupted=api.save('прервать.png',new Blob([bytes]),controller.signal);
 controller.abort();await assert.rejects(interrupted,{name:'AbortError'});
 assert.equal(received.length,0);
 assert.equal(await api.save('снова.png',new Blob([bytes])),true);
 console.log('PASS transfer, bounds, cancellation, concurrent save and speech, errors and retry')
})().catch(e=>{console.error(e);process.exitCode=1});
