/* Only local Russian ASR and a small, exact command list. Never execute free-form text. */
'use strict';
(() => {
 const normalized = s => s.toLowerCase().replace(/ё/g,'е').replace(/[.,!?;:«»"]/g,' ')
   .trim().replace(/\s+/g,' ').replace(/^(?:манго |mango )?/,'')
   .replace(/^(?:открой|открыть|покажи|запусти|включи|перейди в) /,'');
 function match(text,entries) {
   const command=normalized(text);
   if(!command)return;
   return entries.find(item=>[item.title,...(item.alias||[])].some(a=>normalized(a)===command));
 }
 const cancelled=()=>new DOMException('Отменено','AbortError');
 const check=signal=>{if(signal.aborted)throw cancelled()};
 function duration(blob,signal){
   return new Promise((resolve,reject)=>{
     const audio=new Audio(),url=URL.createObjectURL(blob);
     function done(e){
       clearTimeout(timer);signal.removeEventListener('abort',abort);
       audio.onloadedmetadata=audio.onerror=null;audio.removeAttribute('src');URL.revokeObjectURL(url);
       e?reject(e):resolve();
     }
     const abort=()=>done(cancelled());
     const failed=()=>done(Error('Не удалось прочитать звук. Попробуйте короткий WAV.'));
     const timer=setTimeout(failed,8000);
     audio.onloadedmetadata=()=>done(Number.isFinite(audio.duration)&&audio.duration>0&&audio.duration<=12
       ?null:Error('Нужна запись длительностью до 12 секунд.'));
     audio.onerror=failed;signal.addEventListener('abort',abort,{once:true});audio.preload='metadata';audio.src=url;
   });
 }
 async function transcribe(blob,signal,progress,captured=false){
   check(signal);
   if(!blob?.size||blob.size>2*1024*1024)throw Error('Выберите непустую аудиозапись до 2 МиБ.');
   // MediaRecorder streams may lack duration metadata. Their recording time is bounded below.
   if(!captured)await duration(blob,signal);
   check(signal);
   const processor=new OfflineAudioContext(1,1,16000);
   let decoded;
   try{decoded=await processor.decodeAudioData(await blob.arrayBuffer())}
   catch{throw Error('Этот формат не поддерживается. Попробуйте WAV.')}
   check(signal);
   if(decoded.duration>12||!decoded.length)throw Error('Нужна запись длительностью до 12 секунд.');
   const mono=new Float32Array(decoded.length);
   for(let i=0;i<decoded.numberOfChannels;i++){
     const data=decoded.getChannelData(i);
     for(let j=0;j<data.length;j++)mono[j]+=data[j]/decoded.numberOfChannels;
   }
   const words=await window.MangoSpeech382.recognize(mono,{signal,onProgress:progress});
   check(signal);
   const text=words.map(w=>w.text).join(' ').trim();
   if(!text)throw Error('Речь не распознана. Повторите команду или введите её вручную.');
   return text;
 }
 async function record(signal,started){
   check(signal);
   if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)throw Error('Микрофон недоступен. Выберите запись.');
   const stream=await navigator.mediaDevices.getUserMedia({audio:true,video:false});
   try {
     check(signal);
     if(document.hidden)throw cancelled();
     const rec=new MediaRecorder(stream),parts=[];
     return await new Promise((resolve,reject)=>{
       let timer;
       function stop(){if(rec.state!=='inactive')rec.stop()}
       function end(err){
         clearTimeout(timer);signal.removeEventListener('abort',abort);
         rec.ondataavailable=rec.onstop=rec.onerror=null;
         err?reject(err):resolve(new Blob(parts,{type:rec.mimeType}));
       }
       function abort(){stop();end(cancelled())}
       signal.addEventListener('abort',abort,{once:true});
       rec.ondataavailable=e=>parts.push(e.data);
       rec.onstop=()=>end();
       rec.onerror=()=>end(Error('Не удалось записать команду.'));
       try{rec.start();timer=setTimeout(stop,7000);started(stop)}catch(e){end(e)}
     });
   } finally {for(const t of stream.getTracks())t.stop()}
 }
 window.MangoVoice383=Object.freeze({match,transcribe,record});
})();
