import * as T from 'three';
import {readGLB,readSurface} from '../files.js';
import {unzlibSync,strFromU8} from 'fflate';
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js';
import {OBJExporter} from 'three/examples/jsm/exporters/OBJExporter.js';
import {STLExporter} from 'three/examples/jsm/exporters/STLExporter.js';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
export const V=(...x)=>new T.Vector3(...x), box=(...s)=>new T.BoxGeometry(...s),cyl=(r,h,n=48)=>new T.CylinderGeometry(r,r,h,n);
export const palette={amber:'#f66c24',ink:'#283341',iron:'#8593a0',ivory:'#eeeade',rubber:'#172636',teal:'#00947b'};
const {amber,ink,iron,ivory,rubber,teal}=palette;
export const types={base:'Основание',beam:'Профиль',plate:'Пластина',shaft:'Ось',joint:'Шарнир',wheel:'Колесо',gear:'Шестерня',bearing:'Подшипник',bolt:'Болт',bracket:'Уголок',motor:'Двигатель',pcb:'Плата',ball:'Сфера',cube:'Блок',grip:'Захват'};
function merge(...gs){
 const arr=gs.map(g=>g.index?g.toNonIndexed():g);
 for(const g of arr)g.deleteAttribute('uv');
 const out=mergeGeometries(arr);gs.forEach(g=>g.dispose());return out
}
function ring(r,t,h,gear=false){
 const s=new T.Shape();
 if(gear){for(let j=0;j<80;j++){let a=j*Math.PI/40,d=j%4<2?r:r*.86;s[j?'lineTo':'moveTo'](Math.sin(a)*d,Math.cos(a)*d)}s.closePath()}
 else s.absarc(0,0,r,0,Math.PI*2,false);
 let hole=new T.Path();hole.absarc(0,0,t,0,Math.PI*2,true);s.holes.push(hole);
 return new T.ExtrudeGeometry(s,{depth:h,bevelEnabled:false,curveSegments:42}).center().rotateX(-Math.PI/2)
}
export function primitive(type){
 switch(type){
 case 'base':return cyl(68,18);
 case 'beam':return box(35,130,36);
 case 'plate':return box(132,8,89);
 case 'shaft':return cyl(7,95);
 case 'joint':return cyl(26,62).rotateX(Math.PI/2);
 case 'wheel':return ring(40,6,24).rotateX(Math.PI/2);
 case 'gear':return ring(38,6,10,true);
 case 'bearing':return ring(22,11,10);
 case 'bolt':return merge(cyl(7,6,6).translate(0,12,0),cyl(4,24).translate(0,-3,0));
 case 'bracket':return merge(box(60,6,34).translate(0,-27,0),box(6,54,34).translate(-27,3,0));
 case 'motor':return merge(cyl(23,48).translate(0,-7,0),cyl(4,14).translate(0,24,0));
 case 'pcb':return box(65,2,48);
 case 'ball':return new T.SphereGeometry(23,32,20);
 case 'grip':return merge(box(58,12,24).translate(0,14,0),...[-1,1].map(i=>box(9,30,24).translate(i*24,-6,0)));
 default:return box(42,42,42)
 }
}
export const size=g=>{if(!g.boundingBox)g.computeBoundingBox();return g.boundingBox.getSize(V())};
export function entry(type,name,pos,col=amber,geo=primitive(type),mass=200){
 return {type,name,pos,rot:[0,0,0],dims:size(geo).toArray(),geo,color:col,mass,anchor:false,hidden:false,parent:-1,joint:'free',pivot:[0,0,0],axis:'Z'}
}
export function robot(){
 const parts=[];
 const add=(type,name,geo,p,color,parent=-1,angle=0)=>{
  let o=entry(type,name,p,color,geo);o.rot[2]=angle;o.anchor=parent<0;o.parent=parent;if(parent>=0)o.joint='lock';
  return parts.push(o)-1
 };
 const drum=(name,x,y,z,r,l,c,p)=>add('joint',name,cyl(r,l,64).rotateX(Math.PI/2),[x,y,z],c,p);
 const arm=(name,x1,y1,x2,y2,r,t,c,p,z=0)=>{
  const len=Math.hypot(x2-x1,y2-y1);
  const path=new T.Shape();path.absarc(0,-len/2,r,Math.PI,Math.PI*2);path.absarc(0,len/2,r,0,Math.PI);path.closePath();
  const g=new T.ExtrudeGeometry(path,{depth:t,bevelSize:1.4,bevelThickness:1.4,bevelSegments:3,curveSegments:32}).center();
  return add('beam',name,g,[(x1+x2)/2,(y1+y2)/2,z],c,p,-Math.atan2(x2-x1,y2-y1)*180/Math.PI)
 };
 add('base','Опора',cyl(73,14,80),[-50,7,0],ink);
 add('base','Поворотный стол',new T.CylinderGeometry(48,61,22,80),[-50,25,0],amber,0);
 add('bearing','Кольцо',cyl(46,8),[-50,40,0],rubber,1);
 const fork=add('bracket','Стойка',box(61,34,56),[-50,59,0],ivory,2);
 const a=arm('Плечо',-50,77,-128,192,25,43,amber,fork);
 const b=arm('Предплечье',-128,192,60,242,20,33,ivory,a);
 const w=arm('Кисть',60,242,129,164,15,24,amber,b);
 for(const [id,x,y] of [[a,-50,77],[b,-128,192],[w,60,242]]){
  parts[id].joint='hinge';parts[id].pivot=[x,y,0];
 }
 const tip=drum('Запястье',129,164,0,18,40,ink,w);
 add('motor','Патрон',cyl(19,22),[129,140,0],iron,tip);
 add('grip','Захват',primitive('grip'),[129,111,0],ink,tip);
 for(const [name,x,y,r,l,id] of [['A',-50,77,29,67,a],['B',-128,192,28,61,b],['C',60,242,22,51,w]]){
  drum('Привод '+name,x,y,0,r,l,ink,id);
  drum('Шайба '+name,x,y,l/2+1,r*.79,4,iron,id);
  drum('Крышка '+name,x,y,l/2+4,r*.61,4,ivory,id);
  drum('Ось '+name,x,y,l/2+7,r*.25,4,ink,id);
 }
 arm('Накладка',-68,104,-110,165,10,2,ink,a,23);
 arm('Шина',-87,203,19,231,7,2,ink,b,18);
 arm('Индикатор',-81,205,-54,212,3,1,amber,b,20);
 return parts
}
export const bytes=raw=>unzlibSync(Uint8Array.from(atob(raw),s=>s.charCodeAt(0)));
async function step(file){
 const data=await file.arrayBuffer();
 if(!new TextDecoder().decode(data.slice(0,128)).includes('ISO-10303-21'))throw Error('Нужен STEP в текстовом формате ISO 10303-21.');
 const src=strFromU8(bytes(window.labAssets.occt))+'\nself.onmessage=async e=>{try{let m=await occtimportjs({wasmBinary:e.data.wasm});let a=m.ReadStepFile(new Uint8Array(e.data.data),null);if(!a.success||!a.meshes.length||a.meshes.length>180)throw Error();let n=0;const parts=a.meshes.map(s=>{if((n+=s.index.array.length)>4500000)throw Error();return {name:s.name,p:new Float32Array(s.attributes.position.array),i:new Uint32Array(s.index.array),c:s.color}});self.postMessage(parts)}catch{self.postMessage(null)}}';
 const url=URL.createObjectURL(new Blob([src],{type:'application/javascript'}));
 let w,t;
 try{
  w=new Worker(url);
  const list=await new Promise((resolve,reject)=>{
   const fail=()=>reject(Error('STEP не прочитан. Проверьте геометрию и лимиты в справке.'));
   t=setTimeout(fail,75000);w.onerror=fail;w.onmessage=e=>e.data?resolve(e.data):fail();
   const wasm=bytes(window.labAssets.wasm);w.postMessage({data,wasm},[data,wasm.buffer])
  });
  const group=new T.Group();
  for(const s of list){
   const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(s.p,3));g.setIndex(new T.BufferAttribute(s.i,1));
   g.computeVertexNormals();g.rotateX(-Math.PI/2);
   const o=new T.Mesh(g,new T.MeshStandardMaterial({color:s.c?new T.Color(...s.c):new T.Color(iron)}));o.name=s.name||'';group.add(o)
  }
  return group
 }finally{clearTimeout(t);w?.terminate();URL.revokeObjectURL(url)}
}
export function verify(g){
 const pos=g.attributes.position,normal=g.attributes.normal;
 if((normal&&(normal.itemSize!==3||normal.count!==pos?.count||!normal.array.every(Number.isFinite)))||(g.index&&!g.index.count)||!pos?.count||pos.itemSize!==3||!pos.array.every(n=>Number.isFinite(n)&&Math.abs(n)<=1e8)||
     (g.index?.count??pos.count)%3||g.index?.array.some(i=>!Number.isInteger(i)||i<0||i>=pos.count)||!size(g).length())throw Error('Геометрия повреждена или выходит за пределы сцены.');
}
export function convert(group,factor,name){
 const parts=[];group.updateMatrixWorld(true);
 group.traverseVisible(m=>{
  if(!m.isMesh)return;
  let g=m.geometry.clone().applyMatrix4(m.matrixWorld).scale(factor,factor,factor);
  for(const attr of Object.keys(g.attributes))if(!['position','normal'].includes(attr))g.deleteAttribute(attr);
  verify(g);if(!g.attributes.normal)g.computeVertexNormals();
  const center=g.boundingBox.getCenter(V());g.translate(...center.clone().negate().toArray());
  let color=m.material.color?.getHexString()||'97a4ab';
  let o=entry('mesh',String(m.name||name+' '+(parts.length+1)).slice(0,72),center.toArray(),'#'+color,g);
  o.uid=m.userData.cadId||'';parts.push(o)
 });
 if(!parts.length)throw Error('Нет видимых деталей.');
 return parts
}
export async function importFile(file){
 if(!file||file.size>48*1024**2)throw Error('Ограничение размера модели — 48 МиБ.');
 const glb=/\.glb$/i.test(file.name);
 if(!/\.(glb|stl|obj|step|stp)$/i.test(file.name))throw Error('Выберите STEP, STP, STL, OBJ или GLB.');
 const root=glb?await readGLB(file):/\.st(ep|p)$/i.test(file.name)?await step(file):await readSurface(file);
 return convert(root,glb?1000:1,file.name)
}
export function groupOf(meshes,factor=1){
 const group=new T.Group();
 for(const m of meshes){
  if(!m.visible)continue;
  m.updateMatrixWorld(true);
  const g=m.geometry.clone().applyMatrix4(m.matrixWorld).scale(factor,factor,factor);
  const copy=new T.Mesh(g,m.material.clone());copy.name=m.name;copy.userData={mangoId:m.userData.cadId,mangoName:m.name};group.add(copy)
 }
 if(!group.children.length)throw Error('Сначала покажите детали.');
 group.userData.main=group.children[0].material;return group
}
export async function exportData(meshes,kind){
 const group=groupOf(meshes,kind==='glb'?.001:1);
 if(kind==='glb')return new GLTFExporter().parseAsync(group,{binary:true});
 if(kind==='obj')return new OBJExporter().parse(group);
 return new STLExporter().parse(group,{binary:true})
}
