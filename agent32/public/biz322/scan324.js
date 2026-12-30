/* Photographs stay in memory. Return text only, never open URLs or record a movement. */
(() => {
  'use strict';
  const workerURL=new URL('vendor/scan-worker.js',document.currentScript.src);
  const failed='Не удалось запустить локальный сканер. Введите код вручную.';
  function decode(image) {
    return new Promise((resolve,reject)=>{
      const worker=new Worker(workerURL);
      const timer=setTimeout(()=>finish(null,'Сканирование заняло слишком много времени. Приблизьте код.'),20000);
      function finish(value,error){
        clearTimeout(timer);
        worker.terminate();
        if (error) reject(new Error(error));
        else resolve(value);
      }
      worker.onerror=e=>{e.preventDefault();finish(null,failed)};
      worker.onmessageerror=()=>finish(null,failed);
      worker.onmessage=({data})=>finish(data.code,data.error);
      try {worker.postMessage(image,[image.data.buffer])}
      catch {finish(null,failed)}
    });
  }
  async function read(file,order=false) {
    if (!(file instanceof Blob)||!file.size) throw new Error('Выберите непустой снимок JPEG или PNG.');
    if (file.size>20*1024*1024) throw new Error('Уменьшите снимок до 20 МиБ.');
    if (!window.Worker || !window.WebAssembly || workerURL.origin!==location.origin) throw new Error(failed);
    let image,canvas;
    try {
      canvas=await BizConvert.photoCanvas(new Uint8Array(await file.arrayBuffer()),false);
      image=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height);
    } catch (e) {
      if (e.name==='Error') throw e;
      throw new Error('Не удалось открыть фото. Выберите другой JPEG или PNG.');
    } finally {if (canvas) canvas.width=canvas.height=0}
    try {
      const value=await decode(image);
      if(!order && value.startsWith('MANGO324:'))throw new Error('Код заказа откройте через вкладку «Перенос».');
      return value;
    }
    catch(e){if(e.name==='Error') throw e;throw new Error(failed)}
  }
  window.MangoScan=Object.freeze({read});
})();
