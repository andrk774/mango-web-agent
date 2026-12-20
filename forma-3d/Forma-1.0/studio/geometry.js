import * as T from 'three';
import {mergeVertices} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {MeshoptSimplifier} from './third_party/meshopt_simplifier.module.js';
import {makeLevel} from './production.js';

const v3=()=>new T.Vector3();
const xyz=(g,i)=>v3().fromBufferAttribute(g.attributes.position,i);
const indices=g=>g.index?.array||Uint32Array.from({length:g.attributes.position.count},(_,i)=>i);
const triCount=g=>indices(g).length/3;
function bounded(g){
 if(triCount(g)>500000)throw Error('Для редактирования детали выберите версию до 500 тыс. треугольников.');
}
export function snapshot(root){
 const out=new T.Group(),mats=new Map();
 root.updateMatrixWorld(true);
 root.traverse(o=>{
   if(!o.isMesh)return;
   if(!mats.has(o.material))mats.set(o.material,o.material.clone());
   const mesh=new T.Mesh(o.geometry.clone().applyMatrix4(o.matrixWorld),mats.get(o.material));
   mesh.name=o.name;out.add(mesh);
 });
 out.userData.main=mats.get(root.userData.main)||out.children[0].material;
 return out;
}
export function free(copy){
 if(!copy)return;
 for(const m of copy.children){m.geometry.dispose();m.material.dispose()}
}
function subset(g,array){
 const out=new T.BufferGeometry(),vertices=[],ids=new Map();
 out.setIndex(array.map(i=>{
  if(!ids.has(i)){ids.set(i,vertices.length);vertices.push(i)}
  return ids.get(i);
 }));
 for(const [key,a] of Object.entries(g.attributes)){
  const attr=new T.Float32BufferAttribute(new Float32Array(vertices.length*a.itemSize),a.itemSize);
  vertices.forEach((old,i)=>{for(let j=0;j<a.itemSize;j++)attr.setComponent(i,j,a.getComponent(old,j))});
  out.setAttribute(key,attr);
 }
 return out;
}
function weld(g){
 const a=g.attributes.position,m=new Map(),u=new Uint32Array(a.count);
 for(let i=0;i<a.count;i++){
  const key=[a.getX(i),a.getY(i),a.getZ(i)].map(x=>Math.round(x*1e7)).join('/');
  if(!m.has(key))m.set(key,i);
  u[i]=m.get(key);
 }
 return u;
}
export function divide(group,index,kind,ratio){
 const part=group.children[index],g=part.geometry;
 bounded(g);
 const idx=indices(g),groups=new Map(),pos=g.attributes.position;
 let identify;
 if(kind==='crease'){
  // Connect triangles across soft edges. A shared corner alone is not an edge.
  const equiv=weld(g),faces=idx.length/3,links=new Map(),n=new Float32Array(faces*3);
  const parent=Uint32Array.from({length:faces},(_,i)=>i);
  const cutoff=Math.cos(T.MathUtils.degToRad(ratio*100));
  function find(i){while(i!==parent[i]){parent[i]=parent[parent[i]];i=parent[i]}return i}
  const normal=v3(),other=v3();
  for(let f=0;f<faces;f++){
   T.Triangle.getNormal(xyz(g,idx[f*3]),xyz(g,idx[f*3+1]),xyz(g,idx[f*3+2]),normal);
   normal.toArray(n,f*3);
   for(let j=0;j<3;j++){
    const a=equiv[idx[f*3+j]],b=equiv[idx[f*3+(j+1)%3]];
    const edge=Math.min(a,b)*pos.count+Math.max(a,b);
    const prev=links.get(edge);
    if(prev==null)links.set(edge,f);
    else if(other.fromArray(n,prev*3).dot(normal)>=cutoff)parent[find(f)]=find(prev);
   }
  }
  identify=i=>find(i/3);
 }else if(kind==='linked'){
  const parent=weld(g);
  function find(i){while(i!==parent[i]){parent[i]=parent[parent[i]];i=parent[i]}return i}
  for(let i=0;i<idx.length;i+=3){
    const p=find(idx[i]);parent[find(idx[i+1])]=p;parent[find(idx[i+2])]=p;
  }
  identify=i=>find(idx[i]);
 }else{
  g.computeBoundingBox();
  const dim=kind==='vertical'?'y':'x',coord=i=>dim==='y'?pos.getY(i):pos.getX(i);
  const cut=T.MathUtils.lerp(g.boundingBox.min[dim],g.boundingBox.max[dim],ratio);
  identify=i=>Number((coord(idx[i])+coord(idx[i+1])+coord(idx[i+2]))/3>cut);
 }
 for(let i=0;i<idx.length;i+=3){
  const k=identify(i);
  if(!groups.has(k))groups.set(k,[]);
  groups.get(k).push(idx[i],idx[i+1],idx[i+2]);
  if(groups.size>128||groups.size+group.children.length-1>350)throw Error('Слишком много фрагментов. Выберите деление по оси.');
 }
 if(groups.size<2)throw Error('Одна цельная часть. Выберите другую границу или ось.');
 group.remove(part);
 for(const array of [...groups.values()].sort((a,b)=>b.length-a.length)){
  const child=new T.Mesh(subset(g,array),part.material);
  child.name='Часть '+(group.children.length+1);group.add(child);
 }
 part.geometry.dispose();
 group.userData.main=group.children.at(-groups.size).material;
 return groups.size;
}

export async function reduce(group,ratio){
 await MeshoptSimplifier.ready;
 let before=0,after=0;
 for(const o of group.children){
  const old=o.geometry; bounded(old);before+=triCount(old);
  const src=old.index?old:mergeVertices(old,1e-6);
  o.geometry=makeLevel(src,ratio);after+=triCount(o.geometry);
  if(src!==old)src.dispose();old.dispose();
 }
 if(before===after)throw Error('Дальнейшее упрощение превысит допустимое искажение.');
 return [before,after];
}

// Pair only consistently wound convex, nearly coplanar neighbours. Seams remain split.
export function quads(root){
 const out=['# Mango Forma • metres'],n=v3(),m=v3();
 let base=1,quad=0,tri=0;
 root.updateMatrixWorld(true);
 root.traverse(o=>{
  if(!o.isMesh)return;
  bounded(o.geometry);
  const geom=mergeVertices(o.geometry,1e-6).applyMatrix4(o.matrixWorld);
  const a=geom.attributes.position,idx=indices(geom),links=new Map(),matched=new Set();
  const p=i=>xyz(geom,i), uv=geom.attributes.uv;
  out.push('o Object_'+base);
  for(let i=0;i<a.count;i++){
   out.push('v '+p(i).toArray().join(' '));
   out.push('vt '+(uv?uv.getX(i)+' '+uv.getY(i):'0 0'));
  }
  const face=arr=>out.push('f '+arr.map(i=>(i+base)+'/'+(i+base)).join(' '));
  const key=(a0,b)=>a0*a.count+b;
  const candidates=[];
  for(let i=0;i<idx.length;i+=3){
   for(let j=0;j<3;j++){
    const u=idx[i+j],v=idx[i+(j+1)%3],w=idx[i+(j+2)%3],other=links.get(key(v,u));
    links.set(key(u,v),[i,w]);
    if(!other)continue;
    const [k,t]=other,ids=[u,t,v,w],q=ids.map(p);
    T.Triangle.getNormal(q[0],q[1],q[2],n);
    T.Triangle.getNormal(q[0],q[2],q[3],m);
    if(n.dot(m)<.97)continue;
    let penalty=0;
    for(let r=0;r<4;r++){
      const e=q[(r+1)%4].clone().sub(q[r]).normalize(),f=q[(r+3)%4].clone().sub(q[r]).normalize();
      if(v3().crossVectors(e,f).dot(n)<.22){penalty=10;break}
      penalty+=Math.abs(e.dot(f));
    }
    if(penalty<2.25)candidates.push({i,k,penalty,ids});
   }
  }
  for(const c of candidates.sort((a,b)=>a.penalty-b.penalty)){
    if(matched.has(c.i)||matched.has(c.k))continue;
    matched.add(c.i);matched.add(c.k);face(c.ids);quad++;
  }
  for(let i=0;i<idx.length;i+=3)if(!matched.has(i)){face(Array.from(idx.slice(i,i+3)));tri++}
  base+=a.count;geom.dispose();
 });
 return {data:out.join('\n')+'\n',quad,tri};
}

export function mend(group){
 const stats={removed:0,turned:0,holes:0};
 for(const mesh of group.children){
  const g=mesh.geometry;bounded(g);
  const src=indices(g),equiv=weld(g),unique=new Set(),faces=[],edges=new Map(),adj=[];
  const N=equiv.length;
  for(let i=0;i<src.length;i+=3){
   const t=[src[i],src[i+1],src[i+2]],ids=t.map(x=>equiv[x]),h=ids.slice().sort((a,b)=>a-b).join('/');
   if(unique.has(h)||new Set(ids).size<3||new T.Triangle(...t.map(x=>xyz(g,x))).getArea()<1e-14){stats.removed++;continue}
   const k=faces.length;faces.push(t);adj.push([]);unique.add(h);
   for(let a=0;a<3;a++){
    const u=ids[a],v=ids[(a+1)%3],key=Math.min(u,v)*N+Math.max(u,v);
    if(!edges.has(key))edges.set(key,[]);
    edges.get(key).push([k,t[a],t[(a+1)%3]]);
   }
  }
  if(!faces.length)throw Error('У детали не останется поверхности. Правка отменена.');
  for(const e of edges.values())if(e.length===2){
   const [a,b]=e,flip=Number(equiv[a[1]]===equiv[b[1]]);
   adj[a[0]].push([b[0],flip]);adj[b[0]].push([a[0],flip]);
  }
  const flags=new Int8Array(faces.length).fill(-1);
  for(let i=0;i<faces.length;i++)if(flags[i]===-1){
   flags[i]=0;const q=[i];
   for(let j=0;j<q.length;j++)for(const [k,f] of adj[q[j]]){
    if(flags[k]!==-1)continue;
    flags[k]=flags[q[j]]^f;q.push(k);
   }
   if(q.reduce((s,x)=>s+flags[x],0)>q.length/2)for(const k of q)flags[k]^=1;
  }
  faces.forEach((t,i)=>{if(flags[i]){t.reverse();stats.turned++}});
  const next=new Map(),bad=new Set();
  for(const e of edges.values())if(e.length===1){
    const [k,a,b]=e[0],u=flags[k]?a:b,v=flags[k]?b:a;
    if(next.has(equiv[u]))bad.add(equiv[u]);
    next.set(equiv[u],[u,v]);
  }
  const visited=new Set();g.computeBoundingBox();
  const max=g.boundingBox.getSize(v3()).length()*.12;
  for(const start of next.keys()){
   if(visited.has(start))continue;
   let k=start;const ring=[];
   while(next.has(k)&&!visited.has(k)&&!bad.has(k)){
    visited.add(k);const [a,b]=next.get(k);ring.push(a);k=equiv[b];
   }
   if(k!==start||ring.length<3||ring.length>40)continue;
   const pts=ring.map(i=>xyz(g,i));
   if(new T.Box3().setFromPoints(pts).getSize(v3()).length()>max)continue;
   const normal=v3();
   for(let j=0;j<pts.length;j++)normal.add(v3().crossVectors(pts[j],pts[(j+1)%pts.length]));
   if(normal.length()<1e-12)continue;
   normal.normalize();
   if(pts.some(p=>Math.abs(p.clone().sub(pts[0]).dot(normal))>max*.01))continue;
   const rot=new T.Quaternion().setFromUnitVectors(normal,new T.Vector3(0,0,1));
   const flat=pts.map(p=>{p.applyQuaternion(rot);return new T.Vector2(p.x,p.y)});
   const fill=T.ShapeUtils.triangulateShape(flat,[]);
   if(fill.length!==ring.length-2)continue;
   for(const t of fill)faces.push(t.map(j=>ring[j]));
   stats.holes++;
  }
  mesh.geometry=subset(g,faces.flat());mesh.geometry.computeVertexNormals();g.dispose();
 }
 return stats;
}

// Inwards normal probes see the nearest opposite face of the same part.
export function walls(root,mm){
 root.updateMatrixWorld(true);
 const hits=[],samples=[],a=v3(),b=v3(),c=v3(),n=v3(),point=v3(),ray=new T.Ray();
 let total=0;root.traverseVisible(o=>{if(o.isMesh)total+=triCount(o.geometry)});
 if(total>550000)throw Error('Сначала упростите модель.');
 root.traverseVisible(o=>{
  if(!o.isMesh)return;
  const g=o.geometry,idx=indices(g);
  const read=i=>{a.fromBufferAttribute(g.attributes.position,idx[i]);b.fromBufferAttribute(g.attributes.position,idx[i+1]);c.fromBufferAttribute(g.attributes.position,idx[i+2])};
  const len=Math.max(1,Math.round(90*idx.length/(total*3)));
  for(let t=0;t<len;t++){
   const j=3*Math.floor((t+.5)*idx.length/(3*len));read(j);
   ray.origin.copy(a).add(b).add(c).multiplyScalar(1/3);
   T.Triangle.getNormal(a,b,c,n);ray.direction.copy(n).negate();
   let best=Infinity;
   for(let i=0;i<idx.length;i+=3){
    if(i===j)continue;
    read(i);
    if(!ray.intersectTriangle(a,b,c,false,point))continue;
    const d=point.distanceTo(ray.origin);
    if(d>1e-7&&d<best)best=d;
   }
   if(Number.isFinite(best)){
    const p=ray.origin.clone().applyMatrix4(o.matrixWorld);
    const d=ray.at(best,v3()).applyMatrix4(o.matrixWorld).distanceTo(p)*1000;
    hits.push(d);samples.push({point:p.toArray(),distance:d});
   }
  }
 });
 return {samples,n:hits.length,thin:hits.filter(x=>x<mm).length,min:hits.length?Math.min(...hits):null};
}
