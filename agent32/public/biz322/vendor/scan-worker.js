/* Dedicated local ZXing-C++ reader. The caller terminates this worker after one photo. */
'use strict';
importScripts('zxing-reader.js');
self.onmessage=async ({data})=>{
  try {
    const url=new URL('zxing_reader.wasm',self.location.href);
    const response=await fetch(url,{mode:'same-origin',redirect:'error'});
    if (!response.ok) throw new Error();
    const wasmBinary=new Uint8Array(await response.arrayBuffer());
    await ZXingWASM.prepareZXingModule({overrides:{wasmBinary},fireImmediately:true});
    const results=await ZXingWASM.readBarcodes(data,{
      formats:['EAN13','EAN8','Code128','QRCode','DataMatrix'],
      textMode:'Plain',tryHarder:true,tryRotate:true,tryInvert:true,maxNumberOfSymbols:2
    });
    if (!results.length) return postMessage({error:'Код не найден. Проверьте свет, резкость и поля по краям.'});
    if (results.length>1) return postMessage({error:'На снимке несколько кодов. Снимите один код крупнее.'});
    const code=results[0].text;
    if (!code || code!==code.trim() || (code.length>128&&!/^MANGO324:[a-zA-Z0-9+/=]{1,1350}$/.test(code)) || /[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069\ufffd]/.test(code))
      return postMessage({error:'Нужен текстовый код товара до 128 знаков без управляющих символов.'});
    postMessage({code});
  } catch {
    postMessage({error:'Сканер не смог обработать снимок. Введите код вручную.'});
  }
};
