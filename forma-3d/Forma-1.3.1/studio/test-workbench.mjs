// Run after npm ci with Node.js 22 or later. No network requests or WebGL.
import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {snapshot,quads,divide,mend,walls,reduce,free} from './geometry.js';
import {makeRig,clips} from './motion.js';
import {audit} from './production.js';

const group=g=>new T.Group().add(new T.Mesh(g,new T.MeshStandardMaterial()));
test('mixed OBJ preserves six flat faces and seams',()=>{
 const q=quads(group(new T.BoxGeometry()));assert.equal(q.quad,6);assert.equal(q.tri,0);
 assert.equal(q.data.split('\n').filter(a=>a.startsWith('f ')&&a.split(' ').length===5).length,6);
});
test('separate islands, retain UV, keep source unchanged',()=>{
 const a=group(mergeGeometries([new T.BoxGeometry(),new T.BoxGeometry().translate(2,0,0)]));
 const b=snapshot(a);
 assert.equal(divide(b,0,'linked',0),2);assert.equal(a.children.length,1);
 assert.equal(b.children[0].geometry.attributes.uv.count,24);
 assert.throws(()=>divide(b,0,'linked',0));assert.equal(divide(b,0,'vertical',.5),2);
 assert.equal(a.children[0].geometry.index.count,72);free(b);
});
test('small planar hole, duplicate, collapsed and reversed face, keep outside boundary',()=>{
 const g=new T.PlaneGeometry(1,1,20,20),idx=Array.from(g.index.array);
 idx.splice(210*6,6);idx.push(...idx.slice(0,3),1,1,1);
 [idx[6],idx[7]]=[idx[7],idx[6]];g.setIndex(idx);
 const a=group(g);assert.deepEqual(mend(a),{removed:2,holes:1,turned:1});
 const r=audit(a);assert.equal(r.boundaries,80);assert.equal(r.conflicts,0);assert.equal(r.faces,800);
 assert.deepEqual(mend(a),{removed:0,holes:0,turned:0});
});
test('wall probes in mm with scale',()=>{
 const a=group(new T.BoxGeometry());a.scale.set(1,.01,1);
 const w=walls(a,11);assert.ok(w.n>0&&w.thin>0&&w.thin<w.n);assert.ok(Math.abs(w.min-10)<.01);
});
test('LOD simplifies real sphere with UV',async()=>{
 const a=group(new T.SphereGeometry(1,48,48));const [before,after]=await reduce(a,.5);
 assert.ok(after<before&&after>0);assert.ok(a.children[0].geometry.hasAttribute('uv'));
});
for(const [kind,items] of Object.entries(clips))for(const [action] of items)test('binding and movement '+action,()=>{
 const a=group(new T.BoxGeometry(1,2,.5,6,6,6));a.position.x=.16;
 const rig=makeRig(a,kind,action,1);
 const mesh=rig.model.children.find(x=>x.isMesh),g=mesh.geometry;
 for(let i=0;i<g.attributes.position.count;i++){
  const v=new T.Vector4().fromBufferAttribute(g.attributes.skinWeight,i);
  assert.ok(Math.abs(v.x+v.y+v.z+v.w-1)<1e-6);
  const p=new T.Vector3().fromBufferAttribute(g.attributes.position,i);
  assert.ok(mesh.applyBoneTransform(i,p.clone()).distanceTo(p)<1e-5);
 }
 rig.mixer.setTime(.24*rig.duration);rig.model.updateMatrixWorld(true);
 assert.ok(rig.skel.bones.some(b=>b.quaternion.angleTo(new T.Quaternion())>.01||b.name==='Base'&&b.position.y>-1+.001));
 rig.dispose();
});
test('angle split preserves all faces, materials and UVs',()=>{
 const a=group(new T.BoxGeometry());
 assert.equal(divide(a,0,'crease',.5),6);
 assert.equal(new Set(a.children.map(o=>o.material)).size,1);
 assert.equal(audit(a).faces,12);
 for(const m of a.children)assert.equal(m.geometry.attributes.uv.count,4);
});
import {matchAngles} from './angles.js';
test('six-view input keeps camera labels, excludes diagonals and normals',()=>{
 const files=['left','front_left','right','back','front','front_right'].map(k=>({name:'rgb_000_'+k+'.png'}));
 const a=matchAngles([...files,{name:'normal_000_right.png'}]);
 assert.deepEqual(Object.keys(a).sort(),['back','front','left','right']);
 assert.equal(a.right,files[2]);assert.throws(()=>matchAngles([...files,{name:'left.jpg'}]));
});
