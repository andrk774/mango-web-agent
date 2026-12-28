// Run Sculta in a disposable worker. Project files never supply executable scripts.
'use strict';
function worker375(){
 let engine;
 self.onmessage=async ({data})=>{
  let session;
  try{
   engine ??= await loadMangoSculta();
   session=engine.createSession();
   let code=data.script;
   if(data.asset){
    const {ext,bytes}=data.asset;
    if(!['obj','stl'].includes(ext)||!(bytes instanceof Uint8Array)||bytes.length>4194304)
     throw Error('Ожидается STL или OBJ до 4 МиБ.');
    session.insertAsset('model.'+ext,bytes);
    code='units("mm")\npart=load("model.'+ext+'")';
   }
   const info=session.eval(code+(data.repair?' | repair()':''),{strict:!data.asset});
   const part=info.parts?.part;
   if(!part||(!data.asset&&!info.ok)||!part.tris||part.nan_verts||
      part.tris>90000||!part.size.every(v=>Number.isFinite(v)&&v>=0&&v<=1000000)||!Math.max(...part.size))
    throw Error('Проверьте размеры или сетку. Поддерживаются детали до 90 000 треугольников.');
   const bytes=session.exportBytes(data.format,{part:'part'});
   if(!bytes.length||bytes.length>48*1024*1024) throw Error('Файл пуст или больше 48 МиБ.');
   const answer={bytes};
   if(data.format==='stl'){
    answer.part=part;
    answer.approximate=!!info.boolean_approximate;
    answer.findings=session.lint({profile:'print'}).findings.slice(0,10);
   }
   self.postMessage(answer,[bytes.buffer]);
  }catch(e){self.postMessage({error:e.message||'Ошибка движка Sculta.'})}
  finally{session?.free()}
 };
}
const MangoEngine375=(()=>{
 let worker;
 function reset(){worker?.terminate();worker=null}
 function request(model,format='stl'){
  if(!worker){
   const src=loadMangoSculta.toString()+'\n('+worker375.toString()+')()';
   const url=URL.createObjectURL(new Blob([src],{type:'text/javascript'}));
   try{worker=new Worker(url)}finally{URL.revokeObjectURL(url)}
  }
  return new Promise((resolve,reject)=>{
   const fail=message=>{clearTimeout(timer);reset();reject(Error(message))};
   const timer=setTimeout(()=>fail('Обработка заняла больше 30 секунд. Упростите деталь.'),30000);
   worker.onerror=()=>fail('Не удалось запустить Sculta. Нужен WebView или браузер с WebAssembly SIMD.');
   worker.onmessage=({data})=>{
    clearTimeout(timer);
    if(data.error)fail('Sculta · '+data.error.slice(0,230));
    else resolve(data)
   };
   worker.postMessage({script:model.script,asset:model.asset,repair:model.repair,format});
  });
 }
 // The optional Windows converter receives only the checked triangle buffer, never user scripts or paths.
 async function output(model,stl,format){
  if(format==='stl')return {bytes:stl,source:'Sculta WASM'};
  if((['glb','obj'].includes(format)||(format==='step'&&model.asset))&&location.protocol==='http:'){
   let key;
   try{key=sessionStorage.workshop}catch{ /* Storage is optional for the bundled WASM engine. */ }
   if(key)try{
    const base=[];
    for(let i=0;i<stl.length;i+=24576)base.push(btoa(String.fromCharCode(...stl.subarray(i,i+24576))));
    const res=await fetch('/api/solid',{method:'POST',headers:{'X-Workshop':key,'Content-Type':'application/json'},
      body:JSON.stringify({format,mesh:base.join('')}),signal:AbortSignal.timeout(25000)});
    if(res.ok&&res.headers.get('content-type')==='application/octet-stream'){
     return {bytes:new Uint8Array(await res.arrayBuffer()),source:'Sculta · Rust'}
    }
   }catch{ /* WASM is bundled with both platforms. */ }
  }
  return {bytes:(await request(model,format)).bytes,source:'Sculta WASM'};
 }
 return {request,output};
})();
