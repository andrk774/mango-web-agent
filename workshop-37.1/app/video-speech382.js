/* Mango Video Studio. Offline Russian word timestamps from a disposable Vosk worker. */
'use strict';
(() => {
 const rate=16000;
 let running=false;
 const cancelled=()=>new DOMException('Распознавание отменено.', 'AbortError');
 async function bundled(name, hash, signal) {
   try {
     const response=await fetch(name,{signal, mode:'same-origin', redirect:'error',
       integrity:'sha256-'+hash});
     if(!response.ok)throw Error();
     return URL.createObjectURL(await response.blob());
   } catch(e) {
     if(signal?.aborted)throw cancelled();
     throw Error('Не удалось открыть локальный модуль речи. Проверьте целостность Mango.');
   }
 }
 function subtitles(words,duration) {
   const cues=[];
   let cue;
   for(const word of words) {
     if(!Number.isFinite(word.start)||!Number.isFinite(word.end)||!word.word)continue;
     const start=Math.max(0,word.start,cue?.end||0);
     const end=Math.min(duration,Math.max(word.end,start+.05));
     if(end-start<.049)continue;
     if(!cue || start-cue.end>.52 || end-cue.start>4 || (cue.text+' '+word.word).length>40) {
       cue={start,end,text:word.word};
       cues.push(cue);
     } else {
       cue.text+=' '+word.word;
       cue.end=end;
     }
   }
   return cues;
 }
 function transcribe(worker,modelUrl,samples,signal,progress) {
   return new Promise((resolve,reject)=>{
     let pos=0,flushing=false,finished=false,timer;
     const words=[];
     function finish(error) {
       if(finished)return;
       finished=true;
       clearTimeout(timer);
       signal?.removeEventListener('abort',stop);
       if(error)reject(error);
       else resolve(subtitles(words,samples.length/rate));
     }
     const stop=()=>finish(cancelled());
     const failed=()=>finish(Error('Не удалось распознать речь. Проверьте поддержку WebAssembly и свободную память.'));
     function watchdog() {
       clearTimeout(timer);
       timer=setTimeout(()=>finish(Error('Модуль речи не отвечает. Попробуйте более короткий фрагмент.')),90000);
     }
     // Wait for the worker to consume each chunk before transferring the next.
     function send() {
       watchdog();
       if(pos===samples.length) {
         flushing=true;
         worker.postMessage({action:'retrieveFinalResult',recognizerId:'ru'});
         return;
       }
       progress('Распознавание речи · '+Math.floor(100*pos/samples.length)+'%');
       if(finished)return;
       const data=samples.subarray(pos,pos+rate).map(v=>Number.isFinite(v)?Math.min(1,Math.max(-1,v))*32767:0);
       pos+=data.length;
       worker.postMessage({action:'audioChunk',recognizerId:'ru',sampleRate:rate,data},[data.buffer]);
     }
     if(signal?.aborted)return stop();
     signal?.addEventListener('abort',stop,{once:true});
     worker.onerror=worker.onmessageerror=failed;
     worker.onmessage=({data})=>{
       // createRecognizer posts undefined on success. Only PCM results advance the queue.
       if(data===undefined)return;
       if(finished)return;
       try {
         if(data.event==='load'&&data.result) {
           worker.postMessage({action:'create',recognizerId:'ru',sampleRate:rate});
           worker.postMessage({action:'set',recognizerId:'ru',key:'words',value:true});
         } else if(data.event==='result') {
           for(const word of data.result?.result||[])words.push(word);
           if(flushing)return finish();
         } else if(data.event!=='partialresult')return failed();
         send();
       } catch(e) {finish(e)}
     };
     watchdog();
     worker.postMessage({action:'set',key:'logLevel',value:-2});
     worker.postMessage({action:'load',modelUrl});
   });
 }
 async function recognize(samples,{signal,onProgress=()=>{}}={}) {
   if(signal?.aborted)throw cancelled();
   if(!(samples instanceof Float32Array)||!samples.length||samples.length>rate*180)
     throw Error('Для субтитров нужен звук длительностью до трёх минут.');
   if(running)throw Error('Распознавание уже выполняется.');
   if(!window.Worker||!window.WebAssembly)throw Error('Для распознавания нужен браузер с поддержкой WebAssembly.');
   running=true;
   let workerUrl,modelUrl,worker;
   try {
     onProgress('Открываю русскую модель на устройстве…');
     workerUrl=await bundled('video-vosk382.js','q4G0t63ik1hjmBAikLYzVSo4303pQOC19IpZvfXYDNo=',signal);
     modelUrl=await bundled('video-ru382.tar.gz','qBwHmE9S+4+eRHBDHL4PxTVdjRLYI4UjwjsfTPf6gU8=',signal);
     if(signal?.aborted)throw cancelled();
     // Android Mail restricts WASM to the bundled worker's own CSP. The
     // integrity-checked script and direct URL resolve to the same immutable
     // asset in Post.java. Other clients retain their verified blob worker.
     const mail=location.origin==='https://post.mango.invalid';
     worker=new Worker(mail?'video-vosk382.js':workerUrl);
     return await transcribe(worker,modelUrl,samples,signal,onProgress);
   } finally {
     worker?.terminate();
     if(modelUrl)URL.revokeObjectURL(modelUrl);
     if(workerUrl)URL.revokeObjectURL(workerUrl);
     running=false;
   }
 }
 window.MangoSpeech382=Object.freeze({recognize});
})();
