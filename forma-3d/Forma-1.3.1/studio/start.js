let supported=false;
if(location.hash!=='#flat'){
 try{
  const ctx=document.createElement('canvas').getContext('webgl2',{antialias:true,preserveDrawingBuffer:true,alpha:true});
  supported=!!ctx;ctx?.getExtension('WEBGL_lose_context')?.loseContext()
 }catch{}
}
function flat(){
 if(document.querySelector('#robotLab')?.shadowRoot?.getElementById('flatScene'))return;
 import('./lab/flat.js').then(m=>m.startFlat()).catch(err=>{document.body.textContent='Не удалось открыть стенд. '+err.message})
}
if(supported)import('./app.js').catch(err=>{console.warn('3D недоступно',err);flat()});
else flat()
