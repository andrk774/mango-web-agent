import * as T from 'three';
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js';
import {canvas,download,tex,sized} from './mesh.js';

const $=id=>document.getElementById(id);
const nodes=root=>{const a=[];root.updateMatrixWorld(true);root.traverseVisible(o=>{if(o.isMesh)a.push(o)});return a};
function prepare(root,mode){
 const parts=[],images=[],sources=new Map();
 const meshes=nodes(root);
 let faces=0,vertices=0;
 if(!meshes.length||meshes.length>150)throw Error('Выберите модель до 150 частей.');
 for(const o of meshes){
  const g=o.geometry,m=o.material,n=g.attributes.position.count;
  faces+=(g.index?.count??n)/3;vertices+=n;
  if(faces>350000||vertices>700000)throw Error('Предел развёртки — 350 000 треугольников и 700 000 вершин.');
  if(Array.isArray(m))throw Error('Разделите модель по материалам.');
  if(mode==='primary'&&['normalMap','emissiveMap','metalnessMap','roughnessMap','aoMap','alphaMap'].some(k=>m[k]))
    throw Error('У модели есть дополнительные карты материала. Выберите второй UV-канал.');
  if(mode==='secondary'&&!g.attributes.uv)throw Error('У модели нет основной развёртки. Выберите основной канал.');
  if(mode==='secondary'&&(g.attributes.uv1||Object.values(m).some(t=>t?.isTexture&&t.channel===1)))
    throw Error('Второй UV-канал уже занят. Исходник сохранён.');
  const pos=new T.Vector3(),v=[];
  for(let i=0;i<n;i++)v.push(...pos.fromBufferAttribute(g.attributes.position,i).applyMatrix4(o.matrixWorld).toArray());
  const part={v,f:g.index?Array.from(g.index.array):Array.from({length:n},(_,i)=>i)};
  if(mode==='primary'&&m.map){
   const t=m.map,uv=g.attributes[t.channel?'uv'+t.channel:'uv'];
   if(!uv)throw Error('Нет координат исходной текстуры.');
   if(!sources.has(t)){
    const c=sized(t.image,4096);
    sources.set(t,images.length);images.push(c.toDataURL('image/png'));
   }
   part.image=sources.get(t);part.uv=[];
   if(t.matrixAutoUpdate)t.updateMatrix();
   const pt=new T.Vector2();
   for(let i=0;i<n;i++){
    pt.fromBufferAttribute(uv,i).applyMatrix3(t.matrix);
    part.uv.push(pt.x,t.flipY?pt.y:1-pt.y);
   }
  }
  parts.push(part);
 }
 const data={parts,images,mode,size:Number($('uvSize').value),padding:Number($('uvPad').value)};
 return {meshes,data};
}

async function createCopy(meshes,mode,output){
 const group=new T.Group();
 let texture;
 if(output.texture){
  const image=new Image();image.src=output.texture;await image.decode();
  texture=tex(sized(image,output.size));texture.flipY=false;
 }
 try{
  output.parts.forEach((part,i)=>{
   const src=meshes[i],old=src.geometry;
   const g=new T.BufferGeometry(),m=src.material.clone();
   const field=mode==='primary'?'uv':'uv1';
   for(const name of ['position','normal','tangent','color','uv','uv1','uv2','uv3']){
    const a=old.attributes[name];
    if(!a||field===name||(name==='tangent'&&mode==='primary'))continue;
    const buf=new Float32Array(part.map.length*a.itemSize);
    for(let j=0;j<part.map.length;j++){
     for(let k=0;k<a.itemSize;k++)buf[j*a.itemSize+k]=a.getComponent(part.map[j],k);
    }
    g.setAttribute(name,new T.BufferAttribute(buf,a.itemSize));
   }
   // glTF has its UV origin at the top left. Keep the exported PNG aligned
   // with TEXCOORD_n and the embedded base colour on both channels.
   const coords=new T.Float32BufferAttribute(part.uv,2);
   for(let j=0;j<coords.count;j++)coords.setY(j,1-coords.getY(j));
   g.setAttribute(field,coords);g.setIndex(part.f);
   if(!g.attributes.normal)g.computeVertexNormals();
   g.applyMatrix4(src.matrixWorld);
   if(mode==='primary'&&m.map)m.map=texture;
   m.wireframe=false;
   const copy=new T.Mesh(g,m);copy.name=src.name||'Part '+(i+1);group.add(copy);
  });
  return await new GLTFExporter().parseAsync(group,{binary:true,onlyVisible:true,trs:true});
 }finally{
  for(const o of group.children){o.geometry.dispose();o.material.dispose()}
  texture?.dispose();
 }
}
function preview(root){
 const c=canvas(768,768),ctx=c.getContext('2d');
 ctx.strokeStyle='#728098';ctx.lineWidth=.65;
 for(const obj of nodes(root)){
  const g=obj.geometry,a=g.attributes.uv;if(!a)continue;
  const count=g.index?.count??a.count;
  for(let i=0;i<count;i+=3){
   if(i%9000===0)ctx.beginPath();
   for(let j=0;j<3;j++){
    const k=g.index?g.index.getX(i+j):i+j;
    const x=a.getX(k)*768,y=(obj.material.map?.flipY===false?a.getY(k):1-a.getY(k))*768;
    if(!j)ctx.moveTo(x,y);else ctx.lineTo(x,y);
   }
   ctx.closePath();if((i+3)%9000===0||i+3===count)ctx.stroke();
  }
 }
 return c.toDataURL();
}
export function initUV(getRoot){
 const modal=$('uvDialog'),message=$('uvMessage'),run=$('uvRun'),close=$('uvClose');
 let task=null,busy=false,file=null;
 const say=(s,err=false)=>{message.textContent=s;message.classList.toggle('bad',err)};
 function running(value){
  busy=value;
  for(const el of [run,close,$('uvSize'),$('uvPad'),$('uvMode')])el.disabled=value;
  $('uvStop').hidden=!value;
  if(!value)task=null;
 }
 function clear(){
  $('uvFiles').hidden=true;file=null;
  $('uvMap').src=preview(getRoot());
  $('uvCaption').textContent='Исходные координаты';
  say('Исходная модель останется в редакторе.');
 }
 $('uvOpen').onclick=()=>{clear();modal.showModal()};
 close.onclick=()=>modal.close();
 modal.oncancel=e=>{if(busy)e.preventDefault()};
 modal.onclose=()=>{file=null;$('uvMap').removeAttribute('src')};
 $('uvMode').onchange=$('uvSize').onchange=$('uvPad').onchange=clear;
 const headers={'X-Forma':'1','Content-Type':'application/json'};
 $('uvStop').onclick=async()=>{
  if(!task)return;
  try{
   const resp=await fetch('api/jobs/'+task+'/cancel',{method:'POST',headers,body:'{}'});
   if(resp.ok)say('Останавливаю расчёт…');
  }catch{say('Не удалось связаться с локальным сервером.',true)}
 };
 $('uvSave').onclick=()=>{if(file)download(file,'Forma-UV.glb','model/gltf-binary')};
 $('uvPng').onclick=()=>{
  const a=document.createElement('a');a.href=$('uvMap').src;a.download='Forma-UV.png';a.click();
 };
 run.onclick=async()=>{
  running(true);$('uvStop').disabled=true;$('uvFiles').hidden=true;file=null;
  try{
   say('Подготовка модели…');
   const mode=$('uvMode').value,{meshes,data}=prepare(getRoot(),mode);
   const body=JSON.stringify(data);
   if(body.length>92001000)throw Error('Модель и текстуры слишком велики. Попробуйте второй UV-канал.');
   const resp=await fetch('api/uv',{method:'POST',headers,body});
   const start=await resp.json();if(!resp.ok)throw Error(start.message||'Не удалось начать развёртку');
   task=start.id;$('uvStop').disabled=false;
   while(task){
    await new Promise(ok=>setTimeout(ok,600));
    const res=await fetch('api/jobs/'+task,{cache:'no-store'});
    if(!res.ok)throw Error('Задание недоступно');
    const d=await res.json();
    if(d.state==='cancelled'){say('Развёртка отменена. Исходник сохранён.');break}
    if(d.state==='error')throw Error(d.message);
    if(d.state!=='done'){say(d.message+' · '+Math.round(d.elapsed)+' с');continue}
    $('uvStop').hidden=true;
    const uv=d.uv;
    $('uvMap').src=uv.layout;$('uvCaption').textContent='Островов — '+uv.charts.toLocaleString('ru')+' · заполнение '+uv.coverage.toLocaleString('ru')+' %';
    say('Сохранение новой копии…');
    file=await createCopy(meshes,mode,uv);
    $('uvFiles').hidden=false;
    say('Готово · треугольников — '+uv.faces.toLocaleString('ru')+' · '+(mode==='primary'?'основной канал':'второй канал'));
    break;
   }
  }catch(e){say(e.message,true)}finally{running(false)}
 };
}

