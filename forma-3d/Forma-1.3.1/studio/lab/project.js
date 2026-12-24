import * as T from 'three';
import {types,verify} from './geometry.js';
const encode=a=>{
 let s='',b=new Uint8Array(a.buffer,a.byteOffset,a.byteLength);
 for(let i=0;i<b.length;i+=16384)s+=String.fromCharCode(...b.subarray(i,i+16384));
 return btoa(s)
};
export const clone=parts=>parts.map(p=>({...p,pos:p.pos.slice(),rot:p.rot.slice(),dims:p.dims.slice(),pivot:p.pivot.slice()}));
export function save(parts){
 return JSON.stringify({format:'MangoLab1',parts:parts.map(({geo,...p})=>({...p,
  points:encode(new Float32Array(geo.attributes.position.array)),
  normals:encode(new Float32Array(geo.attributes.normal.array)),
  indices:geo.index?encode(new Uint32Array(geo.index.array)):null
 }))})
}
function check(ok){if(!ok)throw Error('Проверьте параметры, связи или формат проекта.')}
const triple=a=>Array.isArray(a)&&a.length===3&&a.every(x=>Number.isFinite(x)&&Math.abs(x)<=1e8);
export function validate(parts){
 if(parts.length>180||parts.reduce((n,p)=>n+(p.geo.index||p.geo.attributes.position).count,0)>4500000)throw Error('Лимит проекта — 180 деталей, 1,5 млн треугольников.');
 parts.forEach((p,i)=>{
  check((p.type==='mesh'||Object.hasOwn(types,p.type))&&typeof p.name==='string'&&p.name.length<=100&&/^#[a-f0-9]{6}$/i.test(p.color)&&
   typeof p.anchor==='boolean'&&typeof p.hidden==='boolean'&&[p.pos,p.dims,p.rot,p.pivot].every(triple)&&p.dims.every(x=>x>=0)&&
   Number.isFinite(p.mass)&&p.mass>0&&p.mass<=1e8&&['X','Y','Z'].includes(p.axis)&&
   Number.isInteger(p.parent)&&p.parent>=-1&&p.parent<parts.length&&
   (p.parent===-1?p.joint==='free':['lock','hinge'].includes(p.joint)));
  let j=i;
  for(let n=0;j!==-1;n++){check(n<parts.length&&parts[j]);j=parts[j].parent}
 })
}
export function load(str){
 const o=JSON.parse(str);check(o.format==='MangoLab1'&&Array.isArray(o.parts)&&o.parts.length<=180);
 const attr=(s,index=false)=>{
  check(typeof s==='string'&&s.length>0);
  const b=Uint8Array.from(atob(s),x=>x.charCodeAt(0));
  check(b.length%12===0);
  return new T.BufferAttribute(index?new Uint32Array(b.buffer):new Float32Array(b.buffer),index?1:3)
 };
 const parts=o.parts.map(({points,normals,indices,type,name,pos,rot,dims,pivot,color,anchor,hidden,mass,parent,joint,axis,role,uid,massEdited,sourceFold})=>{
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',attr(points));geo.setAttribute('normal',attr(normals));
  check(geo.attributes.normal.count===geo.attributes.position.count&&geo.attributes.normal.array.every(Number.isFinite));
  if(indices!==null)geo.setIndex(attr(indices,true));verify(geo);
  return {geo,type,name,pos,rot,dims,pivot,color,anchor,hidden,mass,parent,joint,axis,role:typeof role==='string'?role.slice(0,70):'',uid:typeof uid==='string'?uid.slice(0,85):'',massEdited:!!massEdited,sourceFold:Number.isFinite(sourceFold)&&sourceFold>=0&&sourceFold<=85?sourceFold:undefined}
 });
 validate(parts);return parts
}
export const csv=parts=>'\ufeff'+[['№','Деталь','Тип','Масса, г','X, мм','Y, мм','Z, мм','Родитель','Соединение'],...parts.map((p,i)=>[i+1,p.name,types[p.type]||'Импорт',p.mass,...p.dims.map(x=>+x.toFixed(3)),p.parent+1||'',p.joint])].map(r=>r.map(x=>'"'+String(x).replace(/^(?=\s*[=@+\-])/,"'").replaceAll('"','""')+'"').join(';')).join('\r\n');
