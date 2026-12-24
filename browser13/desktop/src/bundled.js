import * as gguf from './gguf.js';
// Wllama's async reader uses size and slice().arrayBuffer(). Only transfer
// a requested range of the bundled GGUF, never a second 1.1 GB Chromium blob.
export async function loadBundled(){
  const call=window.mango.call;
  const size=await call('modelOpen');
  const file={size,name:'qwen.gguf',slice(start=0,end=size){
    end=Math.min(size,end);
    const arrayBuffer=async()=>{
      if(start===end)return new ArrayBuffer(0);
      const data=await call('modelRead',{start,end});
      return data.buffer;
    };
    return {size:end-start,arrayBuffer,text:async()=>new TextDecoder().decode(await arrayBuffer())};
  }};
  try{await gguf.load(file);}
  finally{await call('modelClose');}
}
