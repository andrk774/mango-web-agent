import * as C from './vendor/cannon-es.js';
const v=(a,k=1)=>new C.Vec3(...a.map(x=>x*k));
export function simulate(parts,meshes,gravity){
 const world=new C.World({gravity:new C.Vec3(0,-gravity,0)});
 world.solver.iterations=28;
 const ground=new C.Body({mass:0,shape:new C.Plane()});
 ground.quaternion.setFromEuler(-Math.PI/2,0,0);
 world.addBody(ground);
 const root=i=>parts[i].parent<0?i:root(parts[i].parent);
 const bodies=parts.map((p,i)=>{
  const radius=Math.max(...p.dims)/2000;
  const shape=p.type==='ball'&&Math.max(...p.dims)===Math.min(...p.dims)?new C.Sphere(radius):new C.Box(v(p.dims.map(x=>Math.max(x,.1)),.0005));
  const b=new C.Body({mass:p.anchor?0:p.mass*.001,shape,position:v(p.pos,.001),angularDamping:.22});
  b.quaternion.copy(meshes[i].quaternion);b.family=root(i);
  world.addBody(b);return b
 });
 // A connected assembly may have intersecting bounding boxes at joints.
 const check=world.broadphase.needBroadphaseCollision;
 world.broadphase.needBroadphaseCollision=function(a,b){
  return !(a.family!==undefined&&a.family===b.family)&&check.call(this,a,b)
 };
 parts.forEach((p,i)=>{
  if(p.parent<0)return;
  const a=bodies[p.parent],b=bodies[i],pt=v(p.pivot,.001),axis=v(['X','Y','Z'].map(k=>+(k===p.axis)));
  const c=p.joint==='hinge'?new C.HingeConstraint(a,b,{
   pivotA:a.pointToLocalFrame(pt),pivotB:b.pointToLocalFrame(pt),
   axisA:a.vectorToLocalFrame(axis),axisB:b.vectorToLocalFrame(axis),collideConnected:false
  }):new C.LockConstraint(a,b,{collideConnected:false});
  world.addConstraint(c)
 });
 let acc=0;
 return {step(dt){
  acc+=Math.min(dt,.05);
  while(acc>=1/120){world.step(1/120);acc-=1/120}
  bodies.forEach((b,i)=>{
   const m=meshes[i];m.position.copy(b.position).multiplyScalar(1000);m.quaternion.copy(b.quaternion);
   if(!(m.position.length()<1e8))throw Error('Симуляция остановлена. Проверьте размеры и массы.')
  });
  return world.time
 },push(i){let b=bodies[i];if(b&&!parts[i].anchor)b.applyImpulse(new C.Vec3(0,b.mass*.7,0))}}
}
