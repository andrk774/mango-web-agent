import expected from './ocrHash.js';
import {gunzipSync,unzipSync} from 'fflate';
export async function sha(bytes){
 if(!globalThis.crypto?.subtle)throw Error('Для проверки SHA-256 откройте локальный файл в актуальном браузере.');
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('')
}
let worker;
export const ready=()=>!!worker;
export async function enable($){
 const f=$('ocrPack').files[0];if(!f)return;
 $('ocrPack').value='';$('ocrLoad').disabled=true;
 const urls=[];
 try{
  if(f.size>10*1024**2)throw Error('Выберите Mango-OCR-RU-EN.zip');
  $('ocrInfo').textContent='Проверка пакета…';
  const data=await f.arrayBuffer();
  if(await sha(data)!==expected)throw Error('Не совпадает SHA-256. Нужен неизменённый пакет Mango OCR 1.3.');
  const files=unzipSync(new Uint8Array(data));
  $('ocrInfo').textContent='Подготовка русского и английского…';
  const langs=['eng','rus'].map(code=>({code,data:gunzipSync(files[code+'.traineddata.gz'])}));
  const url=URL.createObjectURL(new Blob([files['tesseract-core-lstm.wasm.js'],'\n;('+recognizer.toString()+')()'],{type:'text/javascript'}));urls.push(url);
  const w=new Worker(url);
  const send=(arg,transfer=[])=>new Promise((ok,no)=>{
   const timeout=setTimeout(()=>fail('Истекло время ожидания OCR.'),90000);
   function fail(reason){clearTimeout(timeout);w.terminate();worker=null;$('ocrLoad').hidden=false;$('ocrInfo').textContent='Подключите OCR повторно.';no(Error(reason))}
   w.onerror=e=>fail(e.message||'Ошибка модуля OCR');
   w.onmessage=({data})=>{clearTimeout(timeout);if(data.error)fail(data.error);else ok({data})};
   w.postMessage(arg,transfer)
  });
  await send({langs},langs.map(l=>l.data.buffer));
  let queue=Promise.resolve();
  worker={recognize(canvas){
   const {width,height}=canvas;
   const pixels=canvas.getContext('2d').getImageData(0,0,width,height).data;
   return queue=queue.then(()=>send({pixels,width,height},[pixels.buffer]))
  }};
  $('ocrInfo').textContent='OCR готов · RU + EN. Добавьте скан или PDF без текста.';$('ocrLoad').hidden=true;
 }catch(e){$('ocrInfo').textContent=e.message||'Не удалось загрузить OCR.'}
 finally{urls.forEach(u=>URL.revokeObjectURL(u));$('ocrLoad').disabled=false}
}
export async function readImage(file){
 if(!worker)throw Error('Подключите ZIP с OCR для сканов.');
 const img=await createImageBitmap(file);
 try{
  if(img.width*img.height>30000000)throw Error('Скан больше 30 Мп.');
  const c=document.createElement('canvas');c.width=img.width;c.height=img.height;c.getContext('2d').drawImage(img,0,0);
  return (await worker.recognize(c)).data.text
 }finally{img.close()}
}
export async function readPage(p){
 const view=p.getViewport({scale:1}),viewport=p.getViewport({scale:Math.min(2.5,2500/Math.max(view.width,view.height))}),canvas=document.createElement('canvas');
 canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
 await p.render({canvasContext:canvas.getContext('2d'),viewport}).promise;
 return (await worker.recognize(canvas)).data.text
}

function recognizer(){
 let core,api;
 self.onmessage=async ({data:{langs,pixels,width,height}})=>{
  try{
   if(langs){
    core=await self.TesseractCore({});
    for(const l of langs)core.FS.writeFile('/'+l.code+'.traineddata',l.data);
    api=new core.TessBaseAPI();
    if(api.Init('/','eng+rus',1)!==0)throw Error('Не удалось прочитать словари OCR.');
    self.postMessage({ready:true});return
   }
   const p=core._malloc(pixels.length);
   if(!p)throw Error('Недостаточно памяти для распознавания.');
   try{
    core.HEAPU8.set(pixels,p);
    api.SetImage(p,width,height,4,width*4);
    self.postMessage({text:api.GetUTF8Text()})
   }finally{api.Clear();core._free(p)}
  }catch(e){self.postMessage({error:String(e).slice(0,220)})}
 }
}
