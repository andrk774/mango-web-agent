import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {DRACOLoader} from 'three/examples/jsm/loaders/DRACOLoader.js';
class OfflineDraco extends DRACOLoader{
 async _loadLibrary(url){
   if(url==='draco_wasm_wrapper.js')return window.DRACO_WRAPPER;
   if(url==='draco_decoder.wasm')return Uint8Array.from(atob(window.DRACO_WASM),c=>c.charCodeAt(0)).buffer;
   throw Error('Для Draco требуется WebAssembly');
 }
}
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {zipSync,strToU8} from 'fflate';

// Only load self-contained, static glTF 2.0 triangle models.
export async function readGLB(file,maxTexture=8192){
 const data=await file.arrayBuffer(),v=new DataView(data);
 const invalid=()=>{throw Error('Поддерживается GLB 2.0 с треугольниками, до 48 материалов и 32 встроенных текстур, без морфинга и инстансов.')};
 if(data.byteLength<20||v.getUint32(0,true)!==0x46546c67||v.getUint32(4,true)!==2||
    v.getUint32(8,true)!==data.byteLength||v.getUint32(16,true)!==0x4e4f534a)invalid();
 const n=v.getUint32(12,true);if(n>8000000||n+20>data.byteLength)invalid();
 const spec=JSON.parse(new TextDecoder().decode(new Uint8Array(data,20,n)));
 const extensions=spec.extensionsUsed||[],meshopt=extensions.includes('EXT_meshopt_compression');
 const notes=[];
 if(spec.skins?.length||spec.animations?.length)notes.push('Открыта статическая копия в исходной позе. Анимация и скелет остались в оригинале.');
 if(spec.images?.some(i=>i.uri)||spec.buffers?.some(b=>b.uri))throw Error('Внешние ссылки не поддерживаются. Встройте текстуры и буферы в GLB.');
 if(!spec.buffers?.length||spec.buffers.length>(meshopt?2:1)||
    (spec.buffers.length===2&&!spec.buffers[1]?.extensions?.EXT_meshopt_compression?.fallback)||
    spec.buffers.some(b=>!Number.isSafeInteger(b.byteLength)||b.byteLength<0||b.byteLength>268435456)||
    spec.nodes?.length>2000||spec.images?.length>32||spec.materials?.length>48||
    spec.images?.some(img=>img.uri||!Number.isInteger(img.bufferView))||
    spec.meshes?.some(m=>m.primitives.some(p=>p.targets||(p.mode??4)!==4))||
    spec.extensionsUsed?.some(e=>['EXT_mesh_gpu_instancing'].includes(e)))invalid();
 let expanded=0;
 for(const v of spec.bufferViews||[]){
  const e=v.extensions?.EXT_meshopt_compression;
  if(e&&(!Number.isSafeInteger(e.byteStride)||!Number.isSafeInteger(e.count)||e.count<=0||e.byteStride<1||e.byteStride>256||e.byteStride*e.count!==v.byteLength||(expanded+=v.byteLength)>268435456))invalid();
 }
 let bytes=0;
 for(const a of spec.accessors||[]){
  if(!Number.isSafeInteger(a.count)||a.count<1||(bytes+=a.count)>12000000)invalid();
 }
 const seen=new Set();
 function visit(id){
  if(seen.has(id)||!spec.nodes?.[id])invalid();
  seen.add(id);for(const c of spec.nodes[id].children||[])visit(c);
 }
 for(const scene of spec.scenes||[]){seen.clear();for(const id of scene.nodes||[])visit(id)}
 const manager=new T.LoadingManager();
 manager.setURLModifier(url=>{if(!url.startsWith('blob:'))invalid();return url});
 const decoder=new OfflineDraco(manager).setWorkerLimit(2);
 let parsed;
 try{
  parsed=await new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder).setDRACOLoader(decoder).parseAsync(data,'');
 }finally{decoder.dispose()}
 if(meshopt||extensions.includes('KHR_draco_mesh_compression'))notes.push('Сетка распакована локально.');
 let pixels=0;
 const root=new T.Group(),mats=new Map(),textures=new Map();
 let total=0;
 parsed.scene.updateMatrixWorld(true);
 parsed.scene.traverseVisible(o=>{
  if(!o.isMesh)return;
  const geo=o.geometry,raw=o.material;
  if(o.isInstancedMesh||Array.isArray(raw)||!geo.attributes.position||
      root.children.length>=350||(total+=geo.attributes.position.count)>1500000)invalid();
  if(!mats.has(raw)){
   const m=new T.MeshStandardMaterial({color:raw.color,metalness:raw.metalness??0,roughness:raw.roughness??.65,
     vertexColors:!!raw.vertexColors,side:raw.side,transparent:raw.transparent,opacity:raw.opacity,alphaTest:raw.alphaTest});
   m.name=raw.name?.slice(0,60)||'Mat'+mats.size;
   if(raw.emissive){m.emissive.copy(raw.emissive);m.emissiveIntensity=raw.emissiveIntensity}
   if(raw.normalScale)m.normalScale.copy(raw.normalScale);
   for(const field of ['map','normalMap','emissiveMap','metalnessMap','roughnessMap','aoMap']){
    const t=raw[field];if(!t)continue;
    if(!textures.has(t)){
      const {width,height}=t.image;
      if(width*height>67108864)throw Error('Максимальная карта материала — 8K.');
      const factor=Math.min(1,Math.min(maxTexture,8192)/Math.max(width,height));
      if(factor<1)notes.push('Разрешение карт уменьшено с учётом ограничений видеокарты.');
      const canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round(width*factor));canvas.height=Math.max(1,Math.round(height*factor));
      if((pixels+=canvas.width*canvas.height)>100663296)throw Error('Совокупный размер карт превышает 96 Мп.');
      const ctx=canvas.getContext('2d');ctx.imageSmoothingQuality='high';ctx.drawImage(t.image,0,0,canvas.width,canvas.height);
      const copy=t.clone();copy.source=new T.Source(canvas);copy.needsUpdate=true;textures.set(t,copy);
    }
    m[field]=textures.get(t);
   }
   mats.set(raw,m);
  }
  const g=geo.clone().applyMatrix4(o.matrixWorld);g.deleteAttribute('skinIndex');g.deleteAttribute('skinWeight');
  const count=g.index?.count??g.attributes.position.count;
  if(!count||count%3)invalid();
  if(g.index&&g.index.array.some(i=>i>=g.attributes.position.count))invalid();
  if(o.matrixWorld.determinant()<0){
    const idx=g.index?Array.from(g.index.array):Array.from({length:count},(_,i)=>i);
    for(let i=0;i<count;i+=3)[idx[i],idx[i+1]]=[idx[i+1],idx[i]];
    g.setIndex(idx);
  }
  for(const [key,a] of Object.entries(g.attributes)){
   if(a.isInterleavedBufferAttribute||a.normalized||key==='color'&&a.itemSize===4){
    const dim=key==='color'?3:a.itemSize,f=new Float32Array(dim*a.count);
    for(let i=0;i<a.count;i++)for(let j=0;j<dim;j++)f[i*dim+j]=a.getComponent(i,j);
    g.setAttribute(key,new T.BufferAttribute(f,dim));
   }
  }
  if(!g.attributes.normal)g.computeVertexNormals();
  if(!g.attributes.uv){
    g.computeBoundingBox();
    const a=g.attributes.position,b=g.boundingBox,s=b.getSize(new T.Vector3()),uv=[];
    for(let i=0;i<a.count;i++)uv.push((a.getX(i)-b.min.x)/(s.x||1),(a.getY(i)-b.min.y)/(s.y||1));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  }
  const part=new T.Mesh(g,mats.get(raw));part.name=String(o.userData?.mangoName||o.name||'Part_'+root.children.length).slice(0,72);part.userData.cadId=typeof o.userData?.mangoId==='string'?o.userData.mangoId.slice(0,85):'';root.add(part);
 });
 for(const t of textures.keys()){t.image?.close?.();t.dispose()}
 if(!root.children.length)invalid();
 root.userData.main=root.children[0].material;root.userData.report=[...new Set(notes)].join(" ");
 return root;
}

// Geometry in metres, Y up -> 3MF millimetres, Z up.
export function printFile(parts){
 let base=0;
 const verts=[],faces=[];
 const mm=x=>Number((x*1000).toFixed(6));
 for(const obj of parts){
  const g=obj.geometry,a=g.attributes.position;
  for(let i=0;i<a.count;i++)verts.push('<vertex x="'+mm(a.getX(i))+'" y="'+mm(-a.getZ(i))+'" z="'+mm(a.getY(i))+'"/>');
  const idx=g.index?.array,at=i=>base+(idx?idx[i]:i);
  for(let i=0;i<(idx?.length??a.count);i+=3)faces.push('<triangle v1="'+at(i)+'" v2="'+at(i+1)+'" v3="'+at(i+2)+'"/>');
  base+=a.count;
 }
 const xml='<?xml version="1.0" encoding="UTF-8"?>';
 return zipSync({
  '[Content_Types].xml':strToU8(xml+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>'),
  '_rels/.rels':strToU8(xml+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>'),
  '3D/3dmodel.model':strToU8(xml+'<model unit="millimeter" xml:lang="ru-RU" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources><object id="1" type="model"><mesh><vertices>'+verts.join('')+'</vertices><triangles>'+faces.join('')+'</triangles></mesh></object></resources><build><item objectid="1"/></build></model>')
 },{level:4});
}

import {OBJLoader} from 'three/examples/jsm/loaders/OBJLoader.js';
import {STLLoader} from 'three/examples/jsm/loaders/STLLoader.js';

// Geometry-only formats. Never follow mtllib, texture paths or other external references.
export async function readSurface(file){
 const isOBJ=/\.obj$/i.test(file.name);
 if(file.size>(isOBJ?32:40)*1024*1024)throw Error('Слишком большой файл геометрии.');
 const group=new T.Group();
 let count=0;
 function add(g){
  const pos=g.attributes.position;
  if(!pos||!pos.count||pos.count%3||pos.count>1050000||!pos.array.every(Number.isFinite))
   throw Error('Нужна треугольная сетка до 350 000 граней.');
  count+=pos.count;
  if(count>1050000||group.children.length>=150)throw Error('Слишком много граней или частей.');
  if(!g.attributes.normal)g.computeVertexNormals();
  g.clearGroups();
  const m=new T.MeshStandardMaterial({color:0xffffff,roughness:.7,vertexColors:!!g.attributes.color});
  m.name='Mat'+group.children.length;
  group.add(new T.Mesh(g,m));
 }
 if(isOBJ){
  const text=await file.text();
  new OBJLoader().parse(text).traverse(o=>{if(o.isMesh)add(o.geometry)});
 }else{
  const data=await file.arrayBuffer();
  if(data.byteLength<84)throw Error('Некорректный STL.');
  const n=new DataView(data).getUint32(80,true);
  if(n>350000||84+n*50!==data.byteLength){
   if(!new TextDecoder().decode(data.slice(0,80)).trimStart().startsWith('solid'))throw Error('Проверьте размер или формат STL.');
  }
  add(new STLLoader().parse(data));
 }
 if(!count)throw Error('В файле нет поверхностей.');
 group.userData.main=group.children[0].material;
 return group;
}
