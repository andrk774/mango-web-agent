/* Mango Business. File -> local 16 kHz mono -> single-use Whisper WASM worker. */
(function(){
'use strict';
const workerURL=new URL('voice/infer.js',document.currentScript.src);
const rate=16000,seconds=180;
const errors={
  model:'Не удалось открыть Whisper. Проверьте комплектность обновления и поддержку WebAssembly в браузере или Android System WebView.',
  speech:'Распознавание прервалось. Закройте другие приложения и попробуйте более короткую запись.',
  empty:'Речь не найдена. Выберите запись с отчётливой речью.',
  time:'Распознавание заняло слишком много времени. Разделите запись на части.'
};
let busy=false;

async function decode(file){
  if(!file||!file.size)throw Error('Выберите непустой файл WAV или MP3.');
  if(file.size>20*1024**2)throw Error('Размер аудиофайла превышает 20 МиБ.');
  if(!/\.(mp3|wav)$/i.test(file.name||'')&&!/^audio\/(?:x-)?(?:mpeg|mp3|wave?)$/i.test(file.type||''))
    throw Error('Для расшифровки выберите аудиофайл WAV или MP3.');
  if(!window.OfflineAudioContext)throw Error('В этом браузере нет декодера Web Audio.');
  let buffer;
  try{
    // decodeAudioData resamples every source channel to the target context rate.
    buffer=await new OfflineAudioContext(1,1,rate).decodeAudioData(await file.arrayBuffer());
  }catch(_){throw Error('Не удалось прочитать аудиофайл. Проверьте формат WAV или MP3.');}
  if(buffer.duration>seconds)throw Error('Разделите запись на фрагменты продолжительностью до 3 минут.');
  if(buffer.duration<0.25)throw Error('Запись слишком короткая для распознавания.');
  const audio=new Float32Array(buffer.length);
  for(let c=0;c<buffer.numberOfChannels;c++){
    const src=buffer.getChannelData(c);
    for(let i=0;i<src.length;i++)audio[i]+=src[i]/buffer.numberOfChannels;
  }
  let peak=0;
  for(const sample of audio)peak=Math.max(peak,Math.abs(sample));
  if(!(peak>=0.0001&&Number.isFinite(peak)))throw Error(errors.empty);
  return audio;
}

async function transcribe(file,progress=()=>{}){
  if(busy)throw Error('Дождитесь завершения текущего распознавания.');
  busy=true;
  let worker,timer;
  try{
    progress('Подготовка аудио…');
    const audio=await decode(file);
    progress('Загрузка локальной модели Whisper…');
    try{worker=new Worker(workerURL,{type:'module'});}
    catch(_){throw Error(errors.model);}
    return await new Promise((resolve,reject)=>{
      const fail=k=>reject(Error(errors[k]||errors.speech));
      timer=setTimeout(()=>fail('time'),600000);
      worker.onerror=worker.onmessageerror=()=>fail('model');
      worker.onmessage=({data})=>{
        if(data.error)fail(data.error);
        else if(data.text)resolve(data.text);
        else if(Number.isFinite(data.progress))progress('Распознавание на устройстве · '+Math.min(100,Math.max(0,Math.floor(data.progress)))+' %');
      };
      worker.postMessage(audio,[audio.buffer]);
    });
  }finally{
    if(worker)worker.terminate();
    clearTimeout(timer);
    busy=false;
  }
}
window.BizSpeech=Object.freeze({transcribe});
})();
