'use strict';
// Single material, four vertices and three embedded PNG textures, glTF 2.0.
function CreativeForma({C,on,page,encode,saveFile,base}){
 const D=CreativeDraw,{check}=D;
 function pack(images){
  const buffers=[],views=[];let length=0;
  function push(array){
   const b=new Uint8Array(array.buffer,array.byteOffset,array.byteLength);
   views.push({buffer:0,byteOffset:length,byteLength:b.byteLength});
   buffers.push(b);length+=(b.length+3)&~3;return views.length-1
  }
  push(new Float32Array([-1,-1,0,1,-1,0,1,1,0,-1,1,0]));
  push(new Float32Array([0,0,1,0,0,1,0,0,1,0,0,1]));
  push(new Float32Array([0,1,1,1,1,0,0,0]));
  push(new Uint16Array([0,1,2,0,2,3]));
  const json={asset:{version:'2.0',generator:'Mango Creative'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],
   meshes:[{primitives:[{attributes:{POSITION:0,NORMAL:1,TEXCOORD_0:2},indices:3,material:0}]}],
   materials:[{doubleSided:true,normalTexture:{index:1},occlusionTexture:{index:2},
    pbrMetallicRoughness:{baseColorTexture:{index:0},metallicRoughnessTexture:{index:2}}}],
   textures:images.map((_,source)=>({source})),images:images.map(b=>({bufferView:push(b),mimeType:'image/png'})),
   accessors:[{bufferView:0,componentType:5126,count:4,type:'VEC3',min:[-1,-1,0],max:[1,1,0]},
    {bufferView:1,componentType:5126,count:4,type:'VEC3'},{bufferView:2,componentType:5126,count:4,type:'VEC2'},
    {bufferView:3,componentType:5123,count:6,type:'SCALAR'}],bufferViews:views,buffers:[{byteLength:length}]};
  const text=new TextEncoder().encode(JSON.stringify(json)),size=(text.length+3)&~3;
  const head=new Uint8Array(20+size+8),v=new DataView(head.buffer);
  [0x46546c67,2,head.length+length,size,0x4e4f534a].forEach((a,i)=>v.setUint32(i*4,a,true));
  head.fill(32,20,20+size);head.set(text,20);v.setUint32(20+size,length,true);v.setUint32(24+size,0x004e4942,true);
  return new Blob([head,...buffers.flatMap(b=>[b,new Uint8Array((4-b.length%4)%4)])],{type:'model/gltf-binary'})
 }
 const settings=()=>({n:+C('MapSize').value,bump:+C('Bump').value/5,rough:+C('Rough').value/100,metal:+C('Metal').value/100});
 let mode='Base',cached,token=0,busy=false;
 function estimate(){
  const {n}=settings(),pixels=n*n/1048576;
  const mb=Math.ceil(pixels*16),ram=Math.ceil(pixels*28+128);
  const free=Math.floor((state37?.ram?.[0]||0)/1048576);
  C('Estimate').textContent='3 карты с mip-уровнями ≈ '+mb+' МиБ видеопамяти. Ориентир ОЗУ от '+ram+' МиБ.'+(free&&free<ram?' Выберите меньший размер.':'');
  return {free,ram}
 }
 function square(source,n){
  const c=D.canvas(n,n),s=Math.min(source.width,source.height);
  c.getContext('2d',{willReadFrequently:true}).drawImage(source,(source.width-s)/2,(source.height-s)/2,s,s,0,0,n,n);
  return c
 }
 const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
 async function texture(source,kind,opt,progress=false){
  const {n,bump,rough,metal}=opt,c=square(source,n),g=c.getContext('2d');
  if(kind==='Base')return c;
  // Overlapping strips avoid allocating three full-size pixel arrays at 8K.
  let prev;
  for(let start=0;start<n;start+=128){
   const top=Math.max(0,start-1),height=Math.min(128,n-start),end=Math.min(n,start+height+1);
   const img=g.getImageData(0,top,n,end-top),a=img.data,lum=new Float32Array(a.length/4);
   for(let i=0;i<lum.length;i++)lum[i]=(a[i*4]*.213+a[i*4+1]*.715+a[i*4+2]*.072)/255;
   if(start)lum.set(prev);
   prev=lum.slice((start-top+height-1)*n,(start-top+height)*n);
   for(let y=start-top;y<height+start-top;y++)for(let x=0;x<n;x++){
    const j=y*n+x,i=j*4;
    if(kind==='Normal'){
     const dx=(lum[x?j-1:j]-lum[x<n-1?j+1:j])*bump;
     const dy=(lum[j+n<lum.length?j+n:j]-lum[j>=n?j-n:j])*bump;
     const inv=127.5/Math.sqrt(dx*dx+dy*dy+1);
     a[i]=128+dx*inv;a[i+1]=128+dy*inv;a[i+2]=128+inv
    }else{
     a[i]=255;a[i+1]=Math.max(1,255*rough*(1.18-.36*lum[j]));a[i+2]=255*metal
    }
    a[i+3]=255
   }
   g.putImageData(img,0,top,0,start-top,n,height);
   if(progress&&start%512===0){
    C('3dState').textContent=kind+' · '+Math.floor(start/n*100)+' %';await tick()
   }
  }
  return c
 }
 function render(){
  if(!cached)return;
  const out=C('Sphere'),w=out.width,h=out.height,g=out.getContext('2d'),n=512;
  const source=square(cached,n),data=source.getContext('2d').getImageData(0,0,n,n).data;
  const a=+C('Light').value*Math.PI/180,op=settings();
  const bg=g.createRadialGradient(w*.48,h*.4,15,w*.48,h*.4,w*.64);
  bg.addColorStop(0,'#3c6258');bg.addColorStop(1,'#102621');g.fillStyle=bg;g.fillRect(0,0,w,h);
  g.fillStyle='#041c198a';g.beginPath();g.ellipse(w*.5,h*.925,151,17,0,0,7);g.fill();
  const pixels=g.getImageData(0,0,w,h),dst=pixels.data;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const u=(x-w*.5)/194,v=(y-h*.48)/194,r=u*u+v*v;if(r>=1)continue;
   const z=Math.sqrt(1-r),ix=Math.floor((.5+Math.atan2(u,z)/Math.PI)*511),iy=Math.floor((.5+Math.asin(v)/Math.PI)*511);
   const k=4*(ix+iy*n),i=4*(y*w+x);
   const dx=(data[k]-data[k+4])/255*op.bump,dy=(data[k]-data[k+n*4])/255*op.bump;
   const d=((u+dx)*Math.sin(a)*.85-(v+dy)*.52+z*Math.cos(a)*.85)/Math.hypot(u+dx,v+dy,z);
   const spec=Math.pow(Math.max(0,d),5+100*(1-op.rough))*(1-op.rough*.78);
   for(let j=0;j<3;j++)dst[i+j]=data[k+j]*(.29+Math.max(0,d)*.72+spec*op.metal)+220*spec*(1-op.metal)
  }
  g.putImageData(pixels,0,0)
 }
 async function preview(){
  const t=++token,img=await D.raster(page());
  if(t!==token)return;cached=img;estimate();select('Base')
 }
 function select(k){
  mode=k;
  for(const t of ['Base','Normal','Orm'])C(t).setAttribute('aria-pressed',String(k===t));
  if(k==='Base')render();
  else if(cached)texture(cached,k,{...settings(),n:512}).then(c=>{
   if(mode!==k)return;const g=C('Sphere').getContext('2d');g.fillStyle='#142e2c';g.fillRect(0,0,640,460);g.drawImage(c,100,10,440,440)
  })
 }
 async function exportMaps(glb){
  if(busy)return;
  const {free,ram}=estimate(),opt=settings();
  check(!free||free>=ram,'Мало свободной памяти. Уменьшите размер карт.');
  if(opt.n===8192&&!confirm('8K требует много памяти. Продолжить?'))return;
  busy=C('Glb').disabled=C('Map').disabled=true;
  try{
   const images=[],source=await D.raster(page());
   for(const kind of glb?['Base','Normal','Orm']:[mode]){
    C('3dState').textContent='Подготовка · '+kind;await tick();
    const c=await texture(source,kind,opt,true),png=await encode(c);
    c.width=1;if(glb)images.push(new Uint8Array(await png.arrayBuffer()));else await saveFile(base()+'-'+kind+'.png',png)
   }
   if(glb)await saveFile(base()+'.glb',pack(images));
   C('3dState').textContent='Экспорт завершён · '+opt.n+' × '+opt.n
  }finally{busy=C('Glb').disabled=C('Map').disabled=false}
 }
 for(const k of ['Base','Normal','Orm'])on(k,()=>select(k));
 for(const k of ['Bump','Metal','Rough','Light'])C(k).oninput=()=>select(mode);
 C('MapSize').onchange=estimate;on('Glb',()=>exportMaps(true));on('Map',()=>exportMaps(false));
 return {preview:guard(preview)}
}
