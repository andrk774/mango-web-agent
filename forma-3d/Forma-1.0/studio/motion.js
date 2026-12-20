import * as T from 'three';
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js';
import {download} from './mesh.js';
const $=id=>document.getElementById(id);
export const clips={
 robot:[['wave','Приветствие'],['march','Шаг на месте'],['idle','Ожидание']],
 spine:[['sway','Покачивание'],['nod','Поклон'],['twist','Поворот']],
 rigid:[['spin','Оборот на 360°'],['bounce','Подскок']]
};
export function skeletonType(root,mode){
 if(mode!=='auto')return mode;
 if(root.children.some(o=>o.material?.name==='Visor'))return 'robot';
 const ext=new T.Box3().setFromObject(root).getSize(new T.Vector3());
 return ext.y>1.18*Math.max(ext.x,ext.z)?'spine':'rigid';
}
// Bake the rest pose into object space. The skeleton shares that coordinate frame.
export function makeRig(root,kind,action,strength){
 const model=new T.Group(),box=new T.Box3().setFromObject(root),ext=box.getSize(new T.Vector3()),mid=box.getCenter(new T.Vector3());
 const bones=[],nodes={},pts={},h=ext.y;
 function bone(name,parent,x,y,z=0){
  const b=new T.Bone();b.name=name;
  pts[name]=new T.Vector3(mid.x+x*ext.x,box.min.y+y*h,mid.z+z*ext.z);
  b.position.copy(pts[name]);
  if(parent){b.position.sub(pts[parent]);nodes[parent].add(b)}else model.add(b);
  nodes[name]=b;bones.push(b);
 }
 const bot=root.children.some(o=>o.material?.name==='Visor');
 const shoulder=bot?.423:.745,hips=bot?.19:.49,neck=bot?.50:.82;
 bone('Base',null,0,0);
 if(kind==='spine'){
  for(let i=1;i<=4;i++)bone('Spine'+i,i===1?'Base':'Spine'+(i-1),0,i*.2);
 }else if(kind==='robot'){
  bone('Pelvis','Base',0,hips);bone('Chest','Pelvis',0,hips+(shoulder-hips)*.4);bone('Head','Chest',0,neck);
  for(const [s,k] of [['L',1],['R',-1]]){
   bone('Arm'+s,'Chest',k*.256,shoulder);
   bone('Elbow'+s,'Arm'+s,k*(bot?.35:.34),bot?.327:.555);
   bone('Leg'+s,'Pelvis',k*.14,hips);
   bone('Knee'+s,'Leg'+s,k*.14,hips*.55);
  }
 }
 const ids=Object.fromEntries(bones.map((b,i)=>[b.name,i]));
 const skel=new T.Skeleton(bones);model.updateMatrixWorld(true);skel.calculateInverses();
 const pos=new T.Vector3();
 function weights(x,y){
  if(kind==='rigid')return [0,0,0];
  if(kind==='spine'){const t=T.MathUtils.clamp(y*5,0,4);return [Math.floor(t),Math.ceil(t),t%1]}
  const side=x>0?'L':'R';
  const pair=(a,b,t)=>[ids[a],ids[b],T.MathUtils.smoothstep(t,-1,1)];
  if(y>neck-.04)return pair('Chest','Head',(y-neck)/.04);
  if(Math.abs(x)>(bot?.255:.285)&&y>hips-(bot?.09:.14)&&y<shoulder+.06){
    if(y>shoulder-.045)return pair('Arm'+side,'Chest',(y-shoulder-.015)/.045);
    return pair('Elbow'+side,'Arm'+side,(y-(bot?.327:.555))/.055);
  }
  if(y<hips+.03){
   if(y>hips-.06)return pair('Leg'+side,'Pelvis',(y-hips+.012)/.042);
   return pair('Knee'+side,'Leg'+side,(y-hips*.55)/.06);
  }
  return pair('Pelvis','Chest',(y-(hips+shoulder)*.5)/.105);
 }
 const materials=new Map();let n=0;
 root.updateMatrixWorld(true);
 root.traverseVisible(o=>{
  if(!o.isMesh)return;
  const g=o.geometry.clone().applyMatrix4(o.matrixWorld),a=g.attributes.position;
  const idx=new T.Uint16BufferAttribute(new Uint16Array(4*a.count),4),w=new T.Float32BufferAttribute(new Float32Array(4*a.count),4);
  // Separate mechanical parts follow one joint so rigid shells do not stretch.
  g.computeBoundingBox();const center=g.boundingBox.getCenter(new T.Vector3());
  const fixed=bot&&kind==='robot';
  for(let i=0;i<a.count;i++){
   if(fixed)pos.copy(center);else pos.fromBufferAttribute(a,i);
   const [u,v,f]=weights((pos.x-mid.x)/Math.max(.0001,ext.x),(pos.y-box.min.y)/h);
   const t=fixed?Math.round(f):f;
   idx.setXYZW(i,u,v,0,0);w.setXYZW(i,1-t,t,0,0);
  }
  g.setAttribute('skinIndex',idx);g.setAttribute('skinWeight',w);
  if(!materials.has(o.material)){
   const copy=o.material.clone();copy.wireframe=false;materials.set(o.material,copy);
  }
  const m=materials.get(o.material);
  const child=new T.SkinnedMesh(g,m);child.name='Mesh_'+(++n);
  child.frustumCulled=false;model.add(child);child.bind(skel,new T.Matrix4());
 });
 const duration=action==='spin'?4:action==='march'?1.3:action==='bounce'?1.1:2.8;
 const times=Array.from({length:49},(_,i)=>duration*i/48),tracks=[];
 const move=(name,fn)=>{
  const frames=times.flatMap((_,i)=>{
    const t=i*Math.PI/24,angles=fn(t);
    return new T.Quaternion().setFromEuler(new T.Euler(...angles.map(x=>x*(action==='spin'?1:strength)))).toArray();
  });
  tracks.push(new T.QuaternionKeyframeTrack(name+'.quaternion',times,frames));
 };
 if(action==='spin')move('Base',t=>[0,t,0]);
 if(action==='bounce'||action==='march'){
  const y=nodes.Base.position;
  tracks.push(new T.VectorKeyframeTrack('Base.position',times,times.flatMap((_,i)=>{
    const x=i/48;
    return [y.x,y.y+h*strength*(action==='bounce'?.16*4*x*(1-x):.012*(1-Math.cos(4*Math.PI*x))),y.z];
  })));
 }
 if(kind==='spine')for(let k=1;k<=4;k++)move('Spine'+k,t=>[action==='nod'?.08*(1-Math.cos(t)):0,action==='twist'?.24*Math.sin(t):0,action==='sway'?.095*Math.sin(t-.31*k):0]);
 if(kind==='robot'){
  move('Chest',t=>[.032*Math.sin(t),.08*Math.sin(t),.02*Math.sin(t)]);
  move('Head',t=>[.05*Math.sin(t),-.19*Math.sin(t),-.07*Math.sin(t)]);
  if(action==='wave'){
   move('ArmL',t=>[-.12-.19*(1-Math.cos(t)),0,.67*(1-Math.cos(t))]);
   move('ElbowL',t=>[-.07,0,(1-Math.cos(t))*(.48+.15*Math.sin(3*t))]);
  }
  if(action==='march')for(const [side,k] of [['L',1],['R',-1]]){
   move('Leg'+side,t=>[-.54*k*Math.sin(t),0,0]);
   move('Knee'+side,t=>[.66*Math.max(0,k*Math.sin(t)),0,0]);
   move('Arm'+side,t=>[.44*k*Math.sin(t),0,k*.08]);
  }
 }
 const clip=new T.AnimationClip('Forma_'+action,duration,tracks);
 const mixer=new T.AnimationMixer(model);mixer.clipAction(clip).play();
 const helper=new T.SkeletonHelper(model);
 helper.material.depthTest=false;helper.renderOrder=12;
 return {model,clip,mixer,helper,skel,duration,dispose(){
  mixer.stopAllAction();mixer.uncacheRoot(model);helper.dispose();skel.dispose();
  for(const o of model.children)if(o.isMesh)o.geometry.dispose();
  for(const m of materials.values())m.dispose()
 }};
}
export function animationPanel(scene,getRoot,redraw,fail){
 let rig=null,last=0,paused=false;
 function stop(){
  if(rig){
   scene.remove(rig.model,rig.helper);rig.dispose();rig=null;
   getRoot().visible=true;redraw();
  }
  $('playhead').hidden=true;$('saveMotion').disabled=$('stopMotion').disabled=true;
  $('motionInfo').textContent='';
 }
 function reset(){
  stop();
  const root=getRoot();if(!root)return;
  const name=skeletonType(root,$('bones').value);
  $('motionClip').replaceChildren(...clips[name].map(([value,text])=>new Option(text,value)));
  $('amplitude').disabled=$('motionClip').value==='spin';
 }
 function start(){
  stop();
  try{
   const root=getRoot(),kind=skeletonType(root,$('bones').value);
   rig=makeRig(root,kind,$('motionClip').value,+$('amplitude').value/100);
   root.visible=false;scene.add(rig.model,rig.helper);
   rig.helper.visible=$('showBones').checked;
   $('motionInfo').textContent=rig.skel.bones.length+' костей · '+rig.duration+' с · циклический клип';
   paused=false;last=performance.now();$('pauseMotion').textContent='Пауза';
   $('playhead').hidden=false;$('saveMotion').disabled=$('stopMotion').disabled=false;
   redraw();
  }catch(e){stop();fail(e)}
 }
 $('showBones').onchange=()=>{if(rig){rig.helper.visible=$('showBones').checked;redraw()}};
 $('bones').onchange=reset;
 $('motionClip').onchange=()=>{$('amplitude').disabled=$('motionClip').value==='spin';if(rig)start()};
 $('animate').onclick=start;$('stopMotion').onclick=stop;
 $('amplitude').oninput=()=>{$('power').value=$('amplitude').value+' %'};
 $('amplitude').onchange=()=>{if(rig)start()};
 function pause(b){paused=b;$('pauseMotion').textContent=b?'Пуск':'Пауза';last=performance.now()}
 $('pauseMotion').onclick=()=>pause(!paused);
 $('scrub').oninput=()=>{if(rig){pause(true);rig.mixer.setTime(+$('scrub').value/1000*rig.duration);redraw()}};
 $('saveMotion').onclick=async()=>{
  if(!rig)return;
  let fresh;
  try{
   $('saveMotion').disabled=true;
   const root=getRoot(),kind=skeletonType(root,$('bones').value);
   root.visible=true;
   try{fresh=makeRig(root,kind,$('motionClip').value,+$('amplitude').value/100)}finally{root.visible=false}
   const data=await new GLTFExporter().parseAsync(fresh.model,{binary:true,trs:true,animations:[fresh.clip]});
   download(data,'Mango-'+fresh.clip.name+'.glb','model/gltf-binary');
  }catch(e){fail(e)}finally{fresh?.dispose();$('saveMotion').disabled=!rig}
 };
 return {stop,reset,tick(){
  if(!rig)return false;
  const now=performance.now();
  if(!paused)rig.mixer.update(Math.min((now-last)/1000,.1));
  last=now;
  const t=rig.mixer.time%rig.duration;
  if(!paused)$('scrub').value=1000*t/rig.duration;
  $('time').value=t.toFixed(1)+' с';
  return !paused;
 }};
}
