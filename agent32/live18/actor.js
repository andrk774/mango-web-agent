import * as T from 'three';
import {forge,disposeAvatar,duration} from './avatar-forge.js';
import {recipes,project} from './avatar-project.js';
window.mangoActor18=hero=>{
 const p=project(recipes[Number(hero)]),actor=forge(p),scene=new T.Scene(),camera=new T.PerspectiveCamera(29,1,.01,40);
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true});
 renderer.setSize(640,640);renderer.setClearColor(0,0);scene.add(actor.scene);
 scene.add(new T.HemisphereLight(0xfffaf8,0xa8b4e1,1.65));
 for(const [c,i,x,y,z] of [[0xffecd7,1.84,4,6,4],[0xb4deff,1.1,-4,2,2],[0xffc9aa,2.35,-3,4,-3]]){
  const light=new T.DirectionalLight(c,i);light.position.set(x,y,z);scene.add(light)
 }
 const H=p.height/100;camera.position.set(.25,H*.52,H*2.22);camera.lookAt(0,H*.5,0);
 let last=0;
 return {hero,frame(t,k){
  const dt=Math.min(.08,(t-last)/1000);last=t;
  actor.update((t/1000)%duration(k),k);actor.blink(dt,null);actor.fabric?.(dt);
  renderer.render(scene,camera);return renderer.domElement
 },stop(){disposeAvatar(actor.scene);renderer.dispose();renderer.forceContextLoss()}}
}
