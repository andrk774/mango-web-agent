/* Dedicated single-use worker. The PCM buffer, model and WASM heap die with the job. */
import {configureWasm, loadWasmModule, initWhisper} from './index.js';

const digest='818710568da3ca15689e31a743197b520007872ff9576237bda97bd1b469c3d7';
async function loadModel(){
  const r=await fetch(new URL('./tiny-q5.bin',import.meta.url),
    {credentials:'omit',mode:'same-origin',redirect:'error',cache:'no-store'});
  if(!r.ok)throw Error('model');
  const bytes=new Uint8Array(await r.arrayBuffer());
  if(bytes.length!==32152673)throw Error('length');
  const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  if(Array.from(hash,n=>n.toString(16).padStart(2,'0')).join('')!==digest)throw Error('integrity');
  return bytes;
}

self.onmessage=async ({data:audio})=>{
  let stage='model',ctx;
  try{
    configureWasm({threads:false,worker:false});
    const runtime=await loadWasmModule();
    const path='/tiny-q5.bin';
    runtime.FS.writeFile(path,await loadModel());
    ctx=await initWhisper({filePath:path,useGpu:false,worker:false,cacheModel:false});
    stage='speech';
    self.postMessage({progress:0});
    const result=await ctx.transcribeData(audio,{
      language:'auto',audioCtx:'auto',translate:false,maxThreads:1,beamSize:1,bestOf:1,
      temperature:0,temperatureInc:0,suppressBlank:true,suppressNst:true,
      onProgress:p=>self.postMessage({progress:p})
    }).promise;
    const text=result.isAborted?'':String(result.result||'').trim();
    self.postMessage(text?{text}:{error:'empty'});
  }catch(_){
    self.postMessage({error:stage});
  }finally{
    if(ctx)await ctx.release();
  }
};
