import * as T from 'three';
import {readGLB} from './files.js';
import {download} from './mesh.js';
const n=192;
const directions=['Спереди','45°','Справа','135°','Сзади','225°','Слева','315°','Сверху','Снизу'];
const mean=(xs)=>xs.length?+(xs.reduce((a,b)=>a+b,0)/xs.length).toFixed(3):null;
export function pairs(files){
 const grouped=new Map();
 for(const file of files){
  const match=/^(.+)\.(forma|tripo)\.glb$/i.exec(file.name);
  if(!match)throw Error('Используйте имена предмет.forma.glb и предмет.tripo.glb');
  const [,name,kind]=match,key=kind.toLowerCase();
  if(!grouped.has(name))grouped.set(name,{name});
  if(grouped.get(name)[key])throw Error('Дубликат файла для '+name);
  grouped.get(name)[key]=file
 }
 const result=Array.from(grouped.values());
 if(!result.length||result.length>50||result.some(p=>!p.forma||!p.tripo))throw Error('Нужны полные пары для 1–50 объектов.');
 return result
}
function cleanup(group){
 group?.traverse(o=>{
  if(!o.isMesh)return;
  o.geometry.dispose();
  for(const v of Object.values(o.material))if(v?.isTexture)v.dispose();
  o.material.dispose();
 });
}
// Render static geometry and base colour under identical orthographic cameras.
// Do not mutate the editable group, its transforms, or the viewport.
function renderSet(renderer,root,rotation){
 const scene=new T.Scene(),container=new T.Group(),mats=new Map();
 let faces=0;
 root.updateMatrixWorld(true);
 root.traverse(o=>{
  if(!o.isMesh)return;
  if(!mats.has(o.material)){
   const m=o.material;
   mats.set(m,new T.MeshBasicMaterial({map:m.map,color:m.color,vertexColors:m.vertexColors,side:T.DoubleSide,toneMapped:false}));
  }
  const mesh=new T.Mesh(o.geometry,mats.get(o.material));
  mesh.matrixAutoUpdate=false;mesh.matrix.copy(o.matrixWorld);
  container.add(mesh);faces+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3
 });
 container.rotation.y=rotation*Math.PI/180;
 const box=new T.Box3().setFromObject(container,true),center=box.getCenter(new T.Vector3()),size=box.getSize(new T.Vector3());
 const longest=Math.max(...size.toArray());
 if(!Number.isFinite(longest)||longest<=0)throw Error('Не удалось определить габариты модели.');
 container.scale.setScalar(1/longest);container.position.copy(center).multiplyScalar(-1/longest);scene.add(container);
 const rt=new T.WebGLRenderTarget(n,n),saved=renderer.getRenderTarget();
 const color=renderer.getClearColor(new T.Color()),alpha=renderer.getClearAlpha();
 const normal=new T.MeshNormalMaterial({side:T.DoubleSide});
 const cam=new T.OrthographicCamera(-.74,.74,.74,-.74,.2,6),frames=[];
 function read(mat){
  scene.overrideMaterial=mat;
  renderer.render(scene,cam);
  const out=new Uint8Array(n*n*4);
  renderer.readRenderTargetPixels(rt,0,0,n,n,out);
  return out;
 }
 try{
  renderer.setRenderTarget(rt);renderer.setClearColor(0,0);
  for(let i=0;i<directions.length;i++){
   const a=i*Math.PI/4,y=i===8?1:i===9?-1:0;
   cam.up.set(0,y?0:1,-y);
   if(y)cam.position.set(0,3*y,0);else cam.position.set(3*Math.sin(a),0,3*Math.cos(a));
   cam.lookAt(0,0,0);frames.push({normal:read(normal),color:read(null)})
  }
  return {frames,faces};
 }finally{
  renderer.setRenderTarget(saved);renderer.setClearColor(color,alpha);rt.dispose();
  normal.dispose();for(const mat of mats.values())mat.dispose()
 }
}
function difference(a,b,index,el){
 let both=0,union=0,normal=0,color=0;
 const pixels=new Uint8ClampedArray(n*n*4);
 for(let k=0;k<a.normal.length;k+=4){
  const first=a.normal[k+3]>127,second=b.normal[k+3]>127;
  if(!first&&!second)continue;
  union++;
  const dst=(n-1-Math.floor(k/(4*n)))*n*4+k%(4*n);
  if(first&&second){
   both++;
   let xy=0,xx=0,yy=0;
   for(let j=k;j<k+3;j++){
    const x=a.normal[j]-127.5,y=b.normal[j]-127.5;
    xy+=x*y;xx+=x*x;yy+=y*y;
    color+=Math.abs(a.color[j]-b.color[j])/255;
   }
   const angle=Math.acos(Math.max(-1,Math.min(1,xy/(Math.sqrt(xx*yy)||1))))*180/Math.PI;
   normal+=angle;
   const t=Math.min(1,angle/80);
   pixels.set([76+t*104,86+t*100,106+t*93,255],dst)
  }else pixels.set(first?[255,163,44,255]:[70,203,255,255],dst)
 }
 if(!union)throw Error('Пустая проекция. Проверьте геометрию и WebGL.');
 const iou=+(100*both/union).toFixed(3);
 const canvas=document.createElement('canvas');canvas.width=canvas.height=n;
 canvas.getContext('2d').putImageData(new ImageData(pixels,n,n),0,0);
 const tile=document.createElement('figure'),caption=document.createElement('figcaption');
 caption.textContent=directions[index]+' · '+iou.toFixed(1)+' %';
 tile.append(canvas,caption);el.append(tile);
 return {view:directions[index],iou,normalDegrees:both?+(normal/both).toFixed(3):null,
  linearColorMAE:both?+(color/(3*both)).toFixed(5):null}
}
export function bindComparison(renderer,getCurrent){
 const $=s=>document.getElementById(s),dialog=$('comparison'),status=$('cmpStatus'),grid=$('cmpGrid');
 let generation=0,report=null;
 const stop=()=>{generation++;$('cmpStop').hidden=true;$('cmpOne').disabled=$('cmpBatch').disabled=false};
 $('cmpOpen').onclick=()=>dialog.showModal();
 $('cmpClose').onclick=()=>dialog.close();dialog.onclose=stop;
 $('cmpStop').onclick=()=>{stop();status.textContent='Остановлено. Завершённых сравнений · '+(report?.rows.length||0)};
 $('cmpOne').onclick=()=>$('cmpFile').click();
 $('cmpBatch').onclick=()=>$('cmpFiles').click();
 $('cmpDownload').onclick=()=>download(JSON.stringify(report,null,2),'Forma-benchmark.json','application/json');
 async function inspect(file){
  if(file.size>128*1024**2)throw Error('Размер GLB превышает 128 МиБ.');
  return readGLB(file,Math.min(2048,renderer.capabilities.maxTextureSize))
 }
 async function run(list){
  const id=++generation,rotation=+$('cmpRotation').value;
  const data=report={format:'forma-comparison/1',size:n,rotation,rows:[],errors:[]};
  $('cmpOne').disabled=$('cmpBatch').disabled=true;$('cmpStop').hidden=false;$('cmpDownload').hidden=true;grid.replaceChildren();
  try{
   for(const pair of list){
    if(generation!==id)return;
    status.textContent='Сравнение '+(data.rows.length+data.errors.length+1)+' из '+list.length+' · '+pair.name;
    let source,ref;
    try{
     await new Promise(resolve=>setTimeout(resolve,30));
     if(generation!==id)return;
     if(pair.forma)source=await inspect(pair.forma);
     if(generation!==id)return;
     const a=renderSet(renderer,source||getCurrent(),0);
     cleanup(source);source=null;
     ref=await inspect(pair.tripo);
     if(generation!==id)return;
     const b=renderSet(renderer,ref,rotation);grid.replaceChildren();
     const views=a.frames.map((v,i)=>difference(v,b.frames[i],i,grid));
     const avg=key=>mean(views.map(v=>v[key]).filter(Number.isFinite));
     data.rows.push({name:pair.name,faces:[a.faces,b.faces],meanIoU:avg('iou'),normalDegrees:avg('normalDegrees'),linearColorMAE:avg('linearColorMAE'),views});
    }catch(e){if(generation!==id)return;data.errors.push({name:pair.name,error:e.message})}
    finally{cleanup(source);cleanup(ref)}
    $('cmpDownload').hidden=false;
   }
   data.meanIoU=mean(data.rows.map(row=>row.meanIoU));
   const last=data.rows.at(-1);
   status.textContent=last?'Пар · '+data.rows.length+'   /   Средний IoU · '+data.meanIoU.toFixed(2)+' %   /   Ошибок · '+data.errors.length+'\nПоказан объект «'+last.name+'». Угол нормалей · '+(last.normalDegrees??'—')+'°. Ошибка цвета · '+(last.linearColorMAE??'—'):data.errors[0]?.error||'Нет данных';
  }finally{if(id===generation)stop()}
 }
 for(const input of [$('cmpFile'),$('cmpFiles')])input.onchange=()=>{
  const files=Array.from(input.files);input.value='';if(!files.length)return;
  try{run(input.multiple?pairs(files):[{name:files[0].name,tripo:files[0]}])}
  catch(e){status.textContent=e.message}
 };
}
