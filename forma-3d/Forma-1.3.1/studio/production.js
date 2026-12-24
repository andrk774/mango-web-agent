import * as T from 'three';
import {MeshoptSimplifier as simplify} from './third_party/meshopt_simplifier.module.js';
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js';
import {zipSync,strToU8} from 'fflate';

export function checker(){
 const c=document.createElement('canvas');c.width=c.height=512;
 const ctx=c.getContext('2d');
 for(let y=0;y<8;y++)for(let x=0;x<8;x++){
  ctx.fillStyle=(x+y)%2?'#287e89':'#f7eedc';ctx.fillRect(x*64,y*64,64,64);
  ctx.fillStyle=(x+y)%2?'white':'#234351';ctx.font='bold 19px system-ui';ctx.fillText('ABCDEFGH'[y]+(x+1),x*64+17,y*64+39);
 }
 const map=new T.CanvasTexture(c);
 map.wrapS=map.wrapT=T.RepeatWrapping;
 return new T.MeshBasicMaterial({map,side:T.DoubleSide});
}
export function makeLevel(geo,ratio){
 const n=geo.attributes.position.count;
 const index=geo.index?Uint32Array.from(geo.index.array):Uint32Array.from({length:n},(_,i)=>i);
 if(ratio===1||index.length<=24)return geo.clone();
 const attrs=['normal','uv','color'].map(k=>geo.attributes[k]).filter(Boolean);
 const dim=attrs.reduce((s,a)=>s+a.itemSize,0),positions=Float32Array.from(geo.attributes.position.array);
 const target=3*Math.max(4,Math.floor(index.length/3*ratio));
 let reduced;
 if(dim>0){
  const weights=[],data=new Float32Array(dim*n);
  let off=0;
  for(const a of attrs){
   for(let k=0;k<a.itemSize;k++)weights.push(a.itemSize===2?.25:.08);
   for(let i=0;i<n;i++)for(let k=0;k<a.itemSize;k++)data[i*dim+off+k]=a.getComponent(i,k);
   off+=a.itemSize;
  }
  [reduced]=simplify.simplifyWithAttributes(index,positions,3,data,dim,weights,null,target,.035);
 }else [reduced]=simplify.simplify(index,positions,3,target,.035);
 if(!reduced.length||reduced.length>=index.length)return geo.clone();
 const slots=new Map(),used=[];
 const mapped=reduced.map(id=>{if(!slots.has(id)){slots.set(id,used.length);used.push(id)}return slots.get(id)});
 const g=new T.BufferGeometry();
 for(const [key,a] of Object.entries(geo.attributes)){
  const ar=new Float32Array(used.length*a.itemSize);
  for(let i=0;i<used.length;i++)for(let k=0;k<a.itemSize;k++)ar[i*a.itemSize+k]=a.getComponent(used[i],k);
  g.setAttribute(key,new T.BufferAttribute(ar,a.itemSize));
 }
 g.setIndex(new T.BufferAttribute(mapped,1));
 return g;
}
export async function levels(root,progress){
 if(!simplify.supported)throw Error('Для LOD требуется WebAssembly.');
 await simplify.ready;root.updateMatrixWorld(true);
 const files={},report=[];
 for(const [level,ratio] of [1,.5,.2].entries()){
  progress('Сборка LOD '+level+' из 2');
  const scene=new T.Group();let triangles=0;
  try{
   root.traverseVisible(o=>{
    if(!o.isMesh)return;
    const g=makeLevel(o.geometry,ratio);
    g.applyMatrix4(o.matrixWorld);
    triangles+=(g.index?.count||g.attributes.position.count)/3;
    const mat=o.material.clone();mat.wireframe=false;
    const child=new T.Mesh(g,mat);child.name='Part_'+scene.children.length;
    scene.add(child);
   });
   const name='Mango-LOD'+level+'.glb';
   files[name]=new Uint8Array(await new GLTFExporter().parseAsync(scene,{binary:true,onlyVisible:true}));
   report.push({name,triangles,bytes:files[name].length});
  }finally{for(const o of scene.children){o.geometry.dispose();o.material.dispose()}}
 }
 files['levels.json']=strToU8(JSON.stringify(report,null,2));
 return {zip:zipSync(files,{level:1}),report};
}
// Report per part in world coordinates. UV duplicates share a position for printing.
export function audit(root){
 root.updateMatrixWorld(true);
 let boundaries=0,conflicts=0,degenerate=0,unpaired=0,faces=0;
 const box=new T.Box3().setFromObject(root),s=box.getSize(new T.Vector3());
 root.traverseVisible(o=>{
  if(!o.isMesh)return;
  const geo=o.geometry,pos=geo.attributes.position,index=geo.index;
  const length=index?.count??pos.count;
  if(faces+length/3>550000)throw Error('Более 550 тыс. треугольников. Сначала откройте упрощённую версию LOD.');
  const edges=new Map(),ids=new Map(),serial=new Uint32Array(pos.count),a=new T.Vector3(),b=a.clone(),c=a.clone();
  for(let i=0;i<pos.count;i++){
   a.fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld);
   const key=[a.x,a.y,a.z].map(x=>Math.round(x*1e7)).join('/');
   if(!ids.has(key))ids.set(key,ids.size);
   serial[i]=ids.get(key);
  }
  const edge=(u,v)=>{
   const key=Math.min(u,v)*pos.count+Math.max(u,v);
   const e=edges.get(key)||[0,0];e[0]++;e[1]+=u<v?1:-1;edges.set(key,e);
  };
  for(let i=0;i<length;i+=3){
   faces++;
   const x=index?index.getX(i):i,y=index?index.getX(i+1):i+1,z=index?index.getX(i+2):i+2;
   a.fromBufferAttribute(pos,x);b.fromBufferAttribute(pos,y);c.fromBufferAttribute(pos,z);
   if(serial[x]===serial[y]||serial[x]===serial[z]||serial[y]===serial[z]||b.sub(a).cross(c.sub(a)).lengthSq()===0){degenerate++;continue}
   edge(serial[x],serial[y]);edge(serial[y],serial[z]);edge(serial[z],serial[x]);
  }
  for(const [count,sum] of edges.values()){
   if(count===1)boundaries++;else if(count>2)unpaired++;else if(sum)conflicts++;
  }
 });
 return {faces,boundaries,unpaired,conflicts,degenerate,mm:s.toArray().map(v=>+(1000*v).toFixed(2))};
}
