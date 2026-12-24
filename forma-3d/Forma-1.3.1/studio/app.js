import {bindComparison} from './compare.js';
import {turntable} from './turntable.js';
import {matchAngles} from './angles.js';
import {animationPanel} from './motion.js';
import {divide,quads,reduce,snapshot,free,mend,walls} from './geometry.js';
import {exportMaps} from './pbr.js';
import {zipSync} from 'fflate';
let motion,revision=null,tool='create',solo=false;
import {levels,audit,checker} from './production.js';
import {advice} from './preflight.js';
import {setReport} from './views.js';
import {initUV} from './unwrap.js';
import {readGLB,readSurface} from './files.js';
import * as T from 'three';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
import {forms,parse,build} from './shapes.js';
import {canvas,sized,tex,loadData,exportModel,imageForm,download} from './mesh.js';
import {unzlibSync,strFromU8} from 'fflate';
const $=id=>document.getElementById(id),view=$('viewport'),orange='#fa6222';
const panels=[
 ['create','Создать','spark'],['model','Сетка','wire'],['properties','Материал','material'],
 ['motion','Анимация','motion'],['print','Печать','printer'],['export','Экспорт','down']
];
for(const [key,label,icon] of panels){
 const b=document.createElement('button');b.dataset.panel=key;b.dataset.icon=icon;b.textContent=label;
 b.onclick=()=>openTool(key);$('rail').append(b);
}
const people=document.createElement('button');people.id='characters';people.dataset.icon='character';people.textContent='Персонаж';people.title='Персонажи · автономная мастерская';
$('rail').insertBefore(people,$('rail').children[1]);
const robot=document.createElement('button');robot.id='robotics';robot.dataset.icon='robot';robot.textContent='Роботы';robot.title='Mango Robotics Lab';$('rail').insertBefore(robot,people);
const icons={
 robot:'M4 21h16M7 21v-4h7v4M9 17 5 8a3 3 0 1 1 4-4l9 4-1 3-8-2 4 8M18 8l3 2-1 4-3 1-2-2', 
 character:'M15 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0M4 9l8 2 8-2M12 11v4m-4 7 4-7 4 7',
 material:'M21 12a9 9 0 1 1-9-9c4 0 9 4 9 9ZM6 10a5 5 0 0 1 4-4M18 6c-1 6-5 11-12 12',
 motion:'M21 5l-6 2-5-1-6 4m10-3-3 6 5 2 1 6M11 13l-4 6-5 2M15 3a1.5 1.5 0 1 1 3 0 1.5 1.5 0 0 1-3 0',
 printer:'M6 8V3h12v5M6 17H3V8h18v9h-3M6 14h12v7H6zM17 11h1',
 plus:'M4 12h16M12 4v16',stack:'M12 2 2 7l10 5 10-5zM2 12l10 5 10-5M2 17l10 5 10-5',
 sun:'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
 expand:'M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6',

folder:'M3 20h18V7H11L9 4H3z M3 10h18',down:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
type:'M4 7V4h16v3M12 4v16M8 20h8',image:'M3 4h18v16H3z M3 16l5-5 4 4 3-3 6 6 M16 8h1v1h-1z',
spark:'M9 4l2 6 6 2-6 2-2 6-2-6-6-2 6-2zM18 2v6m-3-3h6M19 16v5m-2.5-2.5h5',
dice:'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2M7 7h.5v.5H7zM12 12h.5v.5H12zM17 17h.5v.5H17z',
reset:'M4 5v6h6M4 11a8 8 0 1 1 2 7',fit:'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5M9 9h6v6H9z',
grid:'M3 3h18v18H3z M9 3v18m6-18v18M3 9h18M3 15h18',
wire:'M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10M3 17l9-5V2m0 10 9 5',
spin:'M10 7c-11 .5-11 10 2 10 11 0 12-8 2-10m3-3-3 3 3 3M9 14l3 3-3 3',
camera:'M3 7h4l2-3h6l2 3h4v13H3z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0'};
document.querySelectorAll('[data-icon]').forEach(b=>{b.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[b.dataset.icon]+'"/></svg>');if(b.title)b.setAttribute('aria-label',b.title)});
let toastTimer;
function info(s){$('toast').textContent=s;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,4800)}
function fail(e){info(e.message);$('alert').textContent=e.message;info(e.message)}
function renderer(){
 try{return new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true})}
 catch(e){$('alert').textContent='Для просмотра нужен браузер с WebGL 2. Откройте HTML в Chrome или Firefox.';throw e}
}
const scene=new T.Scene(),camera=new T.PerspectiveCamera(34,1,.01,200),r=renderer();
r.setPixelRatio(Math.min(devicePixelRatio,2));r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1.04;
view.prepend(r.domElement);const controls=new OrbitControls(camera,r.domElement);controls.enableDamping=true;
controls.autoRotateSpeed=2.5;controls.enablePan=false;controls.maxPolarAngle=Math.PI*.97;
const pm=new T.PMREMGenerator(r),room=new RoomEnvironment();scene.environment=pm.fromScene(room,.05).texture;scene.environmentIntensity=.84;
room.dispose();pm.dispose();
const key=new T.DirectionalLight(0xffeedb,2.1);key.position.set(3,6,4);scene.add(key);
const rim=new T.DirectionalLight(0xffd9ac,3.1);rim.position.set(-1,3,-5);scene.add(rim);
const fill=new T.DirectionalLight(0xaacfff,1.6);fill.position.set(-4,4,-2);scene.add(fill);
const grid=new T.GridHelper(36,72,0x97a8b8,0xbcc7d4);grid.material.transparent=true;grid.material.opacity=.126;
grid.material.depthWrite=false;scene.add(grid);

const shade=canvas(256,256),ctx=shade.getContext('2d'),grad=ctx.createRadialGradient(128,128,0,128,128,128);
grad.addColorStop(0,'rgba(24,35,50,.54)');grad.addColorStop(.45,'rgba(24,35,50,.23)');grad.addColorStop(1,'rgba(24,35,50,0)');ctx.fillStyle=grad;ctx.fillRect(0,0,256,256);
const shadow=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:tex(shade),transparent:true,depthWrite:false}));
shadow.rotation.x=-Math.PI/2;scene.add(shadow);
let root,mat,base,originalMap,size,wire=false,image,mode='text',online=false,choice=0,throttle=true,turn=0,job=null;
const clayMaterial=new T.MeshStandardMaterial({color:0xe1d4c8,roughness:.76,metalness:0});
let clay=false,diagnostic=null;
const displayModes={uvGrid:checker(),normalMode:new T.MeshNormalMaterial({side:T.DoubleSide})};
function chooseMode(value){
 diagnostic=value;
 for(const id of Object.keys(displayModes))$(id).setAttribute('aria-pressed',String(value===id));
 throttle=true;
}
for(const id of Object.keys(displayModes))$(id).onclick=()=>{if(clay)$('clay').click();chooseMode(diagnostic===id?null:id)};
let probesLayer;
function clearMarks(){
 if(probesLayer){scene.remove(probesLayer);probesLayer.geometry.dispose();probesLayer.material.dispose();probesLayer=null}
 $('probeInfo').hidden=$('probeToggle').hidden=true;
 $('probeToggle').textContent='Показать замеры на модели';$('probeToggle').setAttribute('aria-pressed','false');throttle=true;
}
$('probeToggle').onclick=()=>{
 if(!probesLayer)return;
 probesLayer.visible=!probesLayer.visible;
 $('probeToggle').setAttribute('aria-pressed',String(probesLayer.visible));
 $('probeToggle').textContent=probesLayer.visible?'Скрыть замеры':'Показать замеры на модели';
 $('probeInfo').hidden=!probesLayer.visible;throttle=true;
};
$('thickness').oninput=()=>{clearMarks();$('healthReport').textContent=''};
$('checkPrint').onclick=()=>{
 try{
  clearMarks();const threshold=Number($('thickness').value);
  if(!Number.isFinite(threshold)||threshold<.1||threshold>100)throw Error('Укажите толщину от 0,1 до 100 мм');
  const m=audit(root),probes=walls(root,threshold);
  if(probes.n){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(probes.samples.flatMap(s=>s.point),3));
    g.setAttribute('color',new T.Float32BufferAttribute(probes.samples.flatMap(s=>s.distance<threshold?[1,.004,.025]:[.01,.85,.41]),3));
    probesLayer=new T.Points(g,new T.PointsMaterial({size:8,sizeAttenuation:false,toneMapped:false,vertexColors:true,depthTest:false,depthWrite:false}));
    probesLayer.renderOrder=100;probesLayer.visible=false;scene.add(probesLayer);$('probeToggle').hidden=false;
  }
  $('healthReport').textContent=m.mm.join(' × ')+' мм · '+m.faces.toLocaleString('ru')+' треуг.\nОткрытые рёбра — '+m.boundaries+'\nРёбра с лишними гранями — '+m.unpaired+'\nОшибки ориентации — '+m.conflicts+'\nВырожденные грани — '+m.degenerate+'\n'+(probes.n?'Толщина · минимум в выборке '+probes.min.toFixed(2)+' мм. Тоньше '+threshold+' мм — '+probes.thin+' из '+probes.n+'.':'Измерить толщину не удалось.')+'\nОценка по отдельным лучам. Проверьте стенки и самопересечения в слайсере.';
 }catch(e){fail(e)}
};
$('lod').onclick=async()=>{
 $('lod').disabled=true;
 try{
  const {zip,report}=await levels(root,s=>$('lodNote').textContent=s);
  download(zip,'Mango-LOD.zip','application/zip');
  $('lodNote').textContent=report.map((d,i)=>'LOD '+i+' · '+d.triangles.toLocaleString('ru')+' треуг.').join('\n');
 }catch(e){$('lodNote').textContent='Экспорт LOD не завершён';fail(e)}
 finally{$('lod').disabled=false}
};

// Capture the actual object after edits, independently of the viewport camera.
function captureViews(){
 const box=new T.Box3().setFromObject(root),mid=box.getCenter(new T.Vector3());
 const extent=box.getSize(new T.Vector3()),radius=Math.max(extent.x,extent.y,extent.z)*.59;
 const cam=new T.OrthographicCamera(-radius,radius,radius,-radius,radius*.01,radius*7);
 const dir={front:[0,0,1],right:[1,0,0],back:[0,0,-1],left:[-1,0,0],top:[0,1,0],bottom:[0,-1,0]};
 const savedWire=new Map(),savedVis=root.children.map(o=>o.visible);
 root.children.forEach(o=>{o.visible=true;if(!savedWire.has(o.material))savedWire.set(o.material,o.material.wireframe);o.material.wireframe=false});
 const frames={},wh=r.getSize(new T.Vector2()),ratio=r.getPixelRatio(),wasGrid=grid.visible;
 try{
  grid.visible=shadow.visible=false;
  if(probesLayer)probesLayer.visible=false;
  r.setPixelRatio(1);r.setSize(768,768,false);
  for(const [k,[x,y,z]] of Object.entries(dir)){
   cam.up.set(0,y?0:1,-y);cam.position.set(x,y,z).multiplyScalar(radius*3).add(mid);
   cam.lookAt(mid);r.render(scene,cam);
   frames[k]=r.domElement.toDataURL('image/png');
  }
 }finally{
  r.setPixelRatio(ratio);r.setSize(wh.x,wh.y,false);
  root.children.forEach((o,i)=>o.visible=savedVis[i]);
  for(const [m,w] of savedWire)m.wireframe=w;
  if(probesLayer)probesLayer.visible=!$('probeInfo').hidden;
  grid.visible=wasGrid;shadow.visible=true;renderScene();
 }
 return frames;
}
function renderScene(){
 const originals=[];
 const display=diagnostic?displayModes[diagnostic]:clayMaterial;
 if((clay||diagnostic)&&root)root.traverse(o=>{if(o.isMesh){originals.push([o,o.material]);o.material=display}});
 display.wireframe=wire;
 try{r.render(scene,camera)}finally{for(const [o,m] of originals)o.material=m}
}
$('clay').onclick=()=>{
 chooseMode(null);clay=!clay;$('clay').setAttribute('aria-pressed',String(clay));$('clay').classList.toggle('on',clay);throttle=true;
};
$('angle').onchange=()=>{controls.autoRotate=false;$('rotate').classList.remove('on');fit()};
r.domElement.addEventListener('pointerdown',()=>$('angle').value='auto');
function fit(){
 if(!root)return;
 const b=new T.Box3().setFromObject(root),mid=b.getCenter(new T.Vector3()),s=b.getSize(new T.Vector3());
 const direction={front:[0,0,1],back:[0,0,-1],right:[1,0,0],left:[-1,0,0]}[$('angle').value];
 const side=direction?.[0],width=side?s.z:s.x,depth=side?s.x:s.z;
 const d=Math.max(s.y*(innerWidth<=875?1.55:1.39),(width+(direction?0:.55*depth))*1.17/camera.aspect)/(2*Math.tan(camera.fov*Math.PI/360))+depth*.5;
 const auto=$('source').textContent.includes('TripoSR')?[.045,.032,1]:[.425,.19,1];
 controls.target.copy(mid);camera.position.copy(mid).add(new T.Vector3(...(direction||auto)).normalize().multiplyScalar(d));
 camera.near=Math.max(.000005,Math.min(.01,s.y*.01));camera.far=Math.max(200,5*d);camera.updateProjectionMatrix();
 controls.minDistance=.33*s.y;controls.maxDistance=d*3;controls.update();throttle=true;
}
function resize(){
 let w=view.clientWidth,h=view.clientHeight;
 r.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();fit()
}
new ResizeObserver(resize).observe(view);resize();
function draw(){requestAnimationFrame(draw);if(document.hidden)return;const moving=motion?.tick();if(controls.update()||throttle||controls.autoRotate||moving){axes();renderScene();throttle=false}}
draw();
$('printHeight').onchange=()=>{
 const v=Number($('printHeight').value);
 if(!Number.isInteger(v)||v<1||v>6000){
  $('printHeight').value=Math.round(Number($('size').value)*1000);
  fail(Error('Укажите высоту от 1 до 6000 мм целым числом.'));return;
 }
 $('size').value=v/1000;scale();
};
function scale(){
 clearMarks();
 const value=Number($('size').value);root.scale.copy(size.originalScale).multiplyScalar(value/size.originalHeight);
 root.scale.z*=Number($('zFactor').value)/100;
 $('zValue').textContent=$('zFactor').value+' %';
 root.position.set(0,0,0);const b=new T.Box3().setFromObject(root),c=b.getCenter(new T.Vector3()),s=b.getSize(new T.Vector3());
 root.position.set(-c.x,-b.min.y,-c.z);root.updateMatrixWorld(true);
 shadow.scale.set(s.x*1.56,s.z*1.85,1);shadow.position.y=.001;
 $('printHeight').value=Math.round(value*1000);$('healthReport').textContent='';
 grid.scale.setScalar(value/2);$('meters').textContent=Math.round(value*1000)+' мм';$('dimensions').textContent='Ш × В × Г  ·  '+s.toArray().map(x=>(1000*x).toFixed(1)).join(' × ')+' мм';
 fit();
}
function sync(){
 $('surfaceSettings').hidden=!mat.normalMap;
 if(mat.normalMap){
  const amount=Math.round(mat.normalScale.x*100);
  $('relief').value=String(amount);
  $('reliefValue').value=amount+' %';
  $('saveColor').disabled=!mat.map;
 }
 $('hex').textContent='#'+mat.color.getHexString().toUpperCase();$('tint').value=$('hex').textContent;
 document.querySelectorAll('#swatches button').forEach(b=>b.classList.toggle('chosen',b.dataset.color.toUpperCase()===$('hex').textContent));
 for(const id of ['metalness','roughness']){$(id).value=Math.round(mat[id]*100);$(id+'out').value=$(id).value+'%'}
 document.querySelectorAll('#matlist button').forEach(b=>b.classList.toggle('active',Number(b.dataset.val)===Math.round(100*mat.metalness)&&Number(b.dataset.rough)===Math.round(100*mat.roughness)));
 throttle=true;
}
const originals=new Map(),labels={Shell:'Корпус',Gasket:'Вставки',Titanium:'Металлические детали',Ivory:'Накладки',Visor:'Визор',Diode:'Подсветка',Trunk:'Ствол'};
function chooseMaterial(m){
 mat=m;base=originals.get(m);originalMap=base.map;sync()
}
$('part').onchange=e=>chooseMaterial(Array.from(originals.keys())[Number(e.target.value)]);
function countLabel(n,a,b,c){
 const word=n%100>=11&&n%100<=14?c:n%10===1?a:n%10>1&&n%10<5?b:c;
 return n.toLocaleString('ru')+' '+word;
}
function countMesh(){
 let triangles=0,verts=0;
 root.traverse(o=>{
  if(!o.isMesh)return;
  verts+=o.geometry.attributes.position.count;
  triangles+=(o.geometry.index?.count||o.geometry.attributes.position.count)/3;
  o.material.wireframe=wire
 });
 $('metrics').textContent=countLabel(triangles,'треугольник','треугольника','треугольников')+'  ·  '+countLabel(verts,'вершина','вершины','вершин');
}
// Taubin smoothing with reversible vertex positions. Keep mesh connectivity and colors.
function setupSmoothing(){
 const button=$('smooth');
 button.hidden=true;button.onclick=null;
 if(root.children.length!==1)return;
 const mesh=root.children[0],g=mesh.geometry;
 if(!root.userData.generated&&!g.userData.weld)return;
 if(!g.index)return;
 let backup=null;
 button.hidden=false;button.textContent='Сгладить поверхность';button.setAttribute('aria-pressed','false');
 button.classList.remove('on');
 button.onclick=()=>{
  const current=mesh.geometry,attr=current.attributes.position,weld=current.userData.weld;
  const pos=weld?new Float32Array(attr.array.length):attr.array;
  if(backup){
   attr.array.set(backup.positions);current.attributes.normal.array.set(backup.normals);backup=null;
  }else{
   backup={positions:attr.array.slice(),normals:current.attributes.normal.array.slice()};
   if(weld)weld.forEach((v,i)=>pos.set(attr.array.subarray(3*i,3*i+3),3*v));
   const edges=weld?Uint32Array.from(current.index.array,i=>weld[i]):current.index.array;
   const delta=new Float32Array(pos.length),deg=new Uint32Array(attr.count);
   for(let i=0;i<edges.length;i++)deg[edges[i]]+=2;
   for(const factor of [.43,-.45,.43,-.45,.43,-.45]){
    delta.fill(0);
    for(let t=0;t<edges.length;t+=3){
     for(let j=0;j<3;j++){
      const u=3*edges[t+j],v=3*edges[t+(j+1)%3];
      for(let k=0;k<3;k++){
       const diff=pos[v+k]-pos[u+k];delta[u+k]+=diff;delta[v+k]-=diff;
      }
     }
    }
    for(let i=0;i<pos.length;i++)pos[i]+=factor*delta[i]/(deg[Math.floor(i/3)]||1);
   }
   if(weld){
    const joined=new T.BufferGeometry();
    joined.setAttribute('position',new T.BufferAttribute(pos,3));joined.setIndex(new T.BufferAttribute(edges,1));
    joined.computeVertexNormals();
    const normals=joined.attributes.normal.array;
    weld.forEach((v,i)=>{
     attr.array.set(pos.subarray(3*v,3*v+3),3*i);
     current.attributes.normal.array.set(normals.subarray(3*v,3*v+3),3*i);
    });
    joined.dispose();
   }else current.computeVertexNormals();
  }
  button.textContent=backup?'Отменить сглаживание':'Сгладить поверхность';
  button.classList.toggle('on',!!backup);button.setAttribute('aria-pressed',String(!!backup));
  attr.needsUpdate=true;current.attributes.normal.needsUpdate=true;current.computeBoundingBox();current.computeBoundingSphere();
  size.originalHeight=(current.boundingBox.max.y-current.boundingBox.min.y)*size.originalScale.y;
  scale();throttle=true;
 };
}


function setupCleaner(){
 const ui=$('cleaner'),btn=$('clean');
 ui.hidden=true;btn.onclick=null;
 if(!root.userData.generated||root.children.length!==1)return;
 const part=root.children[0],g=part.geometry;
 if(!g.index)return;
 const faces=g.index.array,n=g.attributes.position.count;
 const parent=Uint32Array.from({length:n},(_,i)=>i),counts=new Uint32Array(n);
 function find(i){
  while(i!==parent[i]){parent[i]=parent[parent[i]];i=parent[i]}
  return i
 }
 for(let j=0;j<faces.length;j+=3){
  const i=find(faces[j]);
  parent[find(faces[j+1])]=i;parent[find(faces[j+2])]=i;
 }
 for(let i=0;i<n;i++)counts[find(i)]++;
 const limit=n*.015,small=counts.filter(c=>c>0&&c<limit).length;
 if(!small||!counts.some(c=>c>=limit))return;
 const keep=[],remap=new Int32Array(n).fill(-1);
 for(let i=0;i<n;i++)if(counts[find(i)]>=limit){remap[i]=keep.length;keep.push(i)}
 const indices=[];
 for(const v of faces)if(remap[v]!==-1)indices.push(remap[v]);
 if(!indices.length)return;
 ui.hidden=false;
 btn.textContent='Убрать мелкие части ('+small+')';
 $('cleanNote').textContent='Каждая из них содержит меньше 1,5 % вершин. Действие можно отменить.';
 btn.onclick=()=>{
   const smoothed=$('smooth').getAttribute('aria-pressed')==='true';
   if(smoothed)$('smooth').click();
   if(part.geometry===g){
     const dst=new T.BufferGeometry();dst.setIndex(indices);
     for(const [name,source] of Object.entries(g.attributes)){
       const k=source.itemSize,attr=new Float32Array(keep.length*k);
       keep.forEach((index,i)=>attr.set(source.array.subarray(index*k,index*k+k),i*k));
       dst.setAttribute(name,new T.BufferAttribute(attr,k));
     }
     part.geometry=dst;g.dispose();
     btn.textContent='Вернуть мелкие части';
     $('cleanNote').textContent='Изменение войдёт в экспорт. Проверьте модель со всех сторон.';
   }else{
     part.geometry.dispose();part.geometry=g;
     btn.textContent='Убрать мелкие части ('+small+')';
     $('cleanNote').textContent='Каждая из них содержит меньше 1,5 % вершин. Действие можно отменить.';
   }
   const h=new T.Box3().setFromBufferAttribute(part.geometry.attributes.position);
   size.originalHeight=(h.max.y-h.min.y)*size.originalScale.y;
   countMesh();scale();setupSmoothing();if(smoothed)$('smooth').click();
 };
}
function show(obj,title,source,fromFile=false,edited=false){
 motion?.stop();restoreAll();
 if(!edited){
  setRanking(null);$('rawGLB').hidden=true;$('rawGLB').onclick=null;
  free(revision?.group);revision=null;
  $('modelNote').textContent=$('repairInfo').textContent='';
 }

 const old=root,bb=new T.Box3().setFromObject(obj),h=bb.max.y-bb.min.y;
 if(!Number.isFinite(h)||h<1e-6)throw Error('Пустая модель');
 if(old){
   scene.remove(old);old.traverse(o=>{if(o.isMesh)o.geometry.dispose()});
   for(const [m,b] of originals){
     if(m.map!==b.map)m.map?.dispose();
     for(const v of Object.values(b))if(v?.isTexture)v.dispose();b.dispose();m.dispose();
   }
   originals.clear();
 }
 $('angle').value='auto';if(clay)$('clay').click();
 chooseMode(null);$('lodNote').textContent=$('healthReport').textContent='';
 root=obj;scene.add(root);r.toneMappingExposure=source.includes('TripoSR') ? 0.82 : 1.04;
 const sel=$('part');sel.replaceChildren();$('mapState').textContent='';
 root.traverse(o=>{
   if(!o.isMesh||originals.has(o.material))return;
   const m=o.material,i=originals.size;
   const label=(m.name==='Shell'&&title==='Ель')?'Хвоя':labels[m.name]||('Материал '+(i+1));
   sel.add(new Option(label,i));originals.set(m,m.clone());
 });
 sel.hidden=originals.size<2;
 sel.selectedIndex=Math.max(0,Array.from(originals.keys()).indexOf(obj.userData.main));
 chooseMaterial(Array.from(originals.keys())[sel.selectedIndex]);
 $('zBox').hidden=true;$('zFactor').value='100';
 setReport(null);$('lastRun').hidden=true;$('title').textContent=title;$('source').textContent=source;$('alert').textContent='';
 countMesh();setupCleaner();setupSmoothing();
 size={originalScale:root.scale.clone(),originalHeight:h};$('size').value=fromFile?Math.min(6,Math.max(.001,h)):2;
 sync();scale();refreshParts();motion?.reset();
 for(const b of $('library').children)b.classList.toggle('current',b.dataset.shape===obj.userData.shape);
 if(obj.userData.report)info(obj.userData.report);
}
for(const [name,value,rgh,bg] of [['Пластик',16,37,'radial-gradient(circle at 31% 22%,#fff 0,#ffac73 9%,#fa612c 47%,#b62309 90%)'],['Металл',88,21,'linear-gradient(152deg,#1a2632,#f9fdff 40%,#8a949c 47%,#404c57 55%,#bfceda 76%,#41495b)'],['Матовый',0,88,'radial-gradient(circle at 29% 23%,#f4f6f8,#b6c0ce 46%,#78869c)']]){
 const b=document.createElement('button');b.innerHTML='<span class="orb" style="background:'+bg+'"></span>'+name;
 b.dataset.val=value;b.dataset.rough=rgh;b.onclick=()=>{mat.metalness=value/100;mat.roughness=rgh/100;sync()};$('matlist').append(b);
}
for(const c of [orange,'#f8b739','#14ad98','#3676d3','#8d61d3','#252d3b','#efede6']){
 const b=document.createElement('button');b.dataset.color=c;b.title=c;b.setAttribute('aria-label',c);b.style.background=c;b.onclick=()=>{mat.color.set(c);sync()};$('swatches').append(b)
}
$('swatches').insertAdjacentHTML('beforeend','<input id="tint" type="color" title="Свой цвет">');
$('tint').oninput=e=>{mat.color.set(e.target.value);sync()};
for(const [id,label] of [['metalness','Металличность'],['roughness','Шероховатость']]){
 $('sliders').insertAdjacentHTML('beforeend','<div class="top"><label for="'+id+'">'+label+'</label><output id="'+id+'out"></output></div><input type="range" id="'+id+'" min="0" max="100">');
 $(id).oninput=e=>{mat[id]=Number(e.target.value)/100;sync()};
}
$('relief').oninput=e=>{
 if(!mat.normalMap)return;
 const a=Number(e.target.value)/100;
 mat.normalScale.set(a,(base.normalScale.y<0||Object.is(base.normalScale.y,-0))?-a:a);
 sync();
};
function downloadMap(t,name){
 if(!t?.image)return;
 const img=t.image,c=canvas(img.width,img.height),ctx=c.getContext('2d');
 if(t.flipY){ctx.translate(0,c.height);ctx.scale(1,-1)}
 ctx.drawImage(img,0,0);
 c.toBlob(blob=>blob?download(blob,name,'image/png'):info('Не удалось записать карту'),'image/png');
}
$('saveColor').onclick=()=>downloadMap(mat.map,'Forma-Color.png');
$('saveNormal').onclick=()=>downloadMap(mat.normalMap,'Forma-Normal.png');
function quick(text){
 const f=parse(text),model=build(f.id,f.color,f.tall,f.metal);model.userData.shape=f.id;
 show(model,f.id==='robot'?'Курьер 01':forms.find(a=>a[0]===f.id)[1],'Процедурная модель');
}
for(const [id,name,txt,svg] of forms){
 const b=document.createElement('button');b.innerHTML='<svg viewBox="0 0 32 32">'+svg+'</svg>'+name;
 b.dataset.shape=id;b.onclick=()=>{openTool("create");setMode('text');$('method').value='quick';explain();$('prompt').value=txt;quick(txt);reveal()};$('library').append(b);
}
function reveal(){throttle=true}
$('size').oninput=$('zFactor').oninput=scale;
$('resetZ').onclick=()=>{$('zFactor').value='100';scale()};
$('fit').onclick=()=>{$('angle').value='auto';$('angle').onchange()};
$('grid').onclick=e=>{grid.visible=!grid.visible;e.currentTarget.classList.toggle('on',grid.visible);throttle=true};
$('wire').onclick=e=>{wire=!wire;root.traverse(o=>{if(o.isMesh)o.material.wireframe=wire});e.currentTarget.classList.toggle('on',wire);throttle=true};
$('rotate').onclick=e=>{$('angle').value='auto';controls.autoRotate=!controls.autoRotate;e.currentTarget.classList.toggle('on',controls.autoRotate)};
$('snap').onclick=()=>{renderScene();r.domElement.toBlob(b=>b&&download(b,'Forma.png','image/png'))};
$('reset').onclick=()=>{if(mat.map!==originalMap)mat.map?.dispose();mat.copy(base);mat.wireframe=wire;mat.needsUpdate=true;sync()};
$('idea').onclick=()=>{$('prompt').value=forms[++choice%forms.length][2]};
let visionReady=false,photoReady=false,localEngine=false,hardware=null;
const engineNames={pixal:'Pixal3D',pixal_mv:'Pixal3D · ракурсы',triposf:'TripoSF',trellis:'TRELLIS.2',hunyuan:'Hunyuan3D 2.1',triposg:'TripoSG',triposr:'TripoSR','shap-e':'Shap-E',geometry:'Силуэты'};
const gib=n=>(n/1024).toLocaleString('ru',{maximumFractionDigits:1})+' ГиБ';
function recoveryActive(){
 const m=$('method').value;
 return m==='novel'||(m==='sr'&&$('recover').checked)||(m==='hull'&&$('fusion').value==='volume');
}
$('recover').onchange=()=>{updateHardware();qualityStatus()};
$('emboss').oninput=()=>{
 const pct=Number($('emboss').value);
 $('embossValue').textContent=pct?pct+' %':'Выкл.';
 qualityStatus();
};
function cpuOnly(){
 return $('method').value==='novel'?['case','round'].includes($('profile').value):recoveryActive();
}
function setRanking(data){
 const box=$('ranking');box.hidden=!data?.candidates?.length;
 const rows=$('rankRows');rows.replaceChildren();$('rankSave').onclick=null;
 if(box.hidden)return;
 $('rankTitle').textContent='Выбран вариант · '+data.chosen;
 for(const item of data.candidates){
   const line=document.createElement('div'),title=document.createElement('span'),value=document.createElement('b'),note=document.createElement('small');
   title.textContent=item.name;value.textContent=item.score.toFixed(2);
   line.classList.toggle('winner',item.name===data.chosen);
   note.textContent=(item.front!=null?'Силуэт '+(100*item.front).toFixed(1)+' % · ':'')+'Проблемных рёбер '+item.badEdges;
   line.append(title,value,note);rows.append(line)
 }
 $('rankSave').onclick=()=>download(JSON.stringify(data,null,2),'Forma-comparison.json','application/json');
}
$('compare').onchange=updateHardware;
function updateHardware(){
 const m=$('method').value,pinned=cpuOnly(),neural=pinned||m==='novel'||m==='sr'||(m==='hull'&&$('fusion').value==='neural');
 $('compute').hidden=!localEngine||(!neural&&m!=='ai');
 $('engineChoice').hidden=!neural||pinned;
 $('adaptiveLabel').hidden=$('adaptiveHelp').hidden=!neural||(!pinned&&!['triposr','auto'].includes($('engine').value));
 const active=m==='hull'?'pixal_mv':'pixal';
 const option=$('engine').querySelector('[value="pixal"]');
 const available=hardware?.native?.[active]?.reason==='';
 option.disabled=!available;
 if(!available&&option.selected)$('engine').value='auto';
 const automatic=!pinned&&$('engine').value==='auto';
 const pixel=neural&&!pinned&&available&&(automatic&&!(m==='novel'&&hardware?.selected==='trellis')||option.selected);
 $('compareHint').textContent=pixel?'Pixal3D строит один вариант. Сравнение доступно в других движках.':'На CPU сравниваются формы, на GPU — три генерации. Сравнение увеличит время расчёта.';
 $('autoViewsLabel').hidden=$('wonder').hidden||!$('compare').checked;
 $('rig').hidden=!pixel||m!=='hull';$('pixelNote').hidden=!pixel;
 const kind=pixel?active:pinned?'triposr':neural?(automatic?hardware?.selected:$('engine').value):'shap-e';
 const selected=engineNames[kind];
 $('engineLine').textContent=!selected?'Проверка видеокарты…':(neural&&automatic?'Авто · ':'')+selected+(['trellis','hunyuan','triposg','pixal','pixal_mv'].includes(kind)?' · GPU':' · CPU');
 if(!hardware)return;
 $('hardwareLine').textContent=hardware.cards.map(c=>c.name+(c.total?' · '+gib(c.total):'')+(c.free!=null?' · свободно '+gib(c.free):'')).join(' / ')||'Видеокарта с CUDA не обнаружена';
 $('engineDetail').textContent=Object.values({...hardware.engines,...hardware.native}).map(e=>e.name+' · '+(e.reason||'установлен, памяти достаточно')).join('\n');
}
async function rescan(){
 $('rescan').disabled=true;
 try{
  const response=await fetch('api/hardware',{cache:'no-store'});
  if(!response.ok)throw Error();
  hardware=await response.json();
  const sf=hardware.native?.triposf;
  $('sfBox').hidden=!sf;
  $('sfButton').disabled=!!sf?.reason;
  $('sfStatus').textContent=sf?.reason||'Геометрия без текстур. Результат нормализован, проверьте размер.';
  for(const [k,e] of Object.entries(hardware.engines)){
   const choice=Array.from($('engine').options).find(o=>o.value===k);
   choice.disabled=!!e.reason;
   if(choice.selected&&choice.disabled)$('engine').value='auto';
  }
  updateHardware();
 }catch{
  $('engineLine').textContent='Автовыбор при запуске';
  $('hardwareLine').textContent='Не удалось проверить оборудование';
 }finally{$('rescan').disabled=false}
}
$('engine').onchange=updateHardware;
$('rescan').onclick=rescan;
const angles={},setAngle={},synthetic=new WeakSet();
for(const [side,name] of Object.entries({right:'Справа *',back:'Сзади',left:'Слева'})){
 const box=document.createElement('div');box.className='angle';
 box.innerHTML='<label class="pick" for="'+side+'"><span>+</span><img hidden alt="'+name+'"></label><input hidden type="file" accept="image/png,image/jpeg,image/webp" id="'+side+'"><span>'+name+'</span><button hidden aria-label="Убрать фото '+name+'">×</button>';
 $('extras').append(box);
 const pic=box.querySelector('img'),plus=box.querySelector('span'),clear=box.querySelector('button'),input=$(side);
 function update(img){
  if(img){angles[side]=img;pic.src=sized(img,144).toDataURL()}
  else{delete angles[side];pic.removeAttribute('src')}
  clear.hidden=pic.hidden=!img;plus.hidden=!!img;input.value='';
  box.classList.toggle('virtual',synthetic.has(img));virtualInfo();
 }
 setAngle[side]=update;
 clear.onclick=()=>update(null);
 input.onchange=async()=>{try{update(await readImage(input.files[0]));$('alert').textContent='';$('toast').hidden=true}catch(err){fail(err)}};
}
$('demoViews').onclick=async()=>{
 if((image||Object.keys(angles).length)&&!confirm('Заменить выбранные снимки примером кружки?'))return;
 try{
  const pics={};
  for(const [k,src] of Object.entries(window.REAR_INPUTS)){
    const img=new Image();img.src='data:image/png;base64,'+src;await img.decode();pics[k]=img;
  }
  image=pics.front;$('photo').value='';$('photoShow').src=image.src;$('photoShow').hidden=false;
  $('photonote').textContent='Заменить изображение';
  for(const k of Object.keys(setAngle))setAngle[k](pics[k]);
  $('alert').textContent='';qualityStatus();
 }catch(e){fail(e)}
};
$('demoPawn').onclick=async()=>{
 if(image&&!confirm('Заменить выбранное изображение примером пешки?'))return;
 const i=new Image();i.src='data:image/png;base64,'+window.PAWN_INPUT;await i.decode();
 image=i;$('photo').value='';$('photoShow').src=i.src;$('photoShow').hidden=false;
 $('photonote').textContent='Заменить изображение';$('alert').textContent='';qualityStatus();
};
$('profile').onchange=()=>{updateHardware();$('profileHelp').textContent={case:'Предполагаемая глубина плоского корпуса. Уточните её по боковому ракурсу.',auto:'Для асимметричных предметов выберите свободную форму.',free:'Форма без предположения о круглом сечении.',round:'Для вертикальных предметов с круглым сечением. Цветовые полосы продолжаются по окружности.'}[$('profile').value]};
$('cutout').onchange=qualityStatus;
let beforeHD=null;
let checkedImage=null;
function virtualInfo(){
 const front=synthetic.has(image);
 $('drop').classList.toggle('virtual',front);
 $('virtualNote').hidden=$('method').value!=='hull'||!(front||Object.values(angles).some(img=>synthetic.has(img)));
}
function qualityStatus(){
 virtualInfo();
 $('photoCheck').hidden=!image;
 if(image&&image!==checkedImage){
  const c=sized(image,320),{width:w,height:h}=c;
  const check=advice(c.getContext('2d').getImageData(0,0,w,h).data,w,h,image.width,image.height);
  $('photoCheck').classList.toggle('warn',check.tips.length>0);
  $('checkTitle').textContent=check.size+(check.alpha?' · с прозрачностью':'')+' · '+(check.tips.length?'Проверьте фото':'Фото загружено');
  $('checkAdvice').textContent=check.tips.join('\n')||'Если важна точность обратной стороны, добавьте её снимок в режиме «По ракурсам».';
  checkedImage=image;
 }

 $('openingsBox').hidden=!recoveryActive()||!$('cutout').checked;
 $('vessel').hidden=$('demoViews').hidden=$('method').value!=='hull'||$('fusion').value!=='volume';
 const one=$('method').value==='novel';
 $('singleBox').hidden=!one;
 $('cutLabel').textContent=one?'Выделить предмет · авто':'Убрать однотонный фон';
 $('recoverBox').hidden=$('method').value!=='sr';
 $('detailOptions').hidden=!['novel','sr','hull'].includes($('method').value);
 $('detailInfo').textContent=$('finishQuality').value==='0'?'Для карты нормалей выберите текстуру от 1K до 8K.':
   ($('method').value==='sr'?'Уточнение контура по маске. ':'')+'Перенос цвета и карта нормалей до 4K.';
 const high=$('photoGrid').value==='320',large=+$('finishQuality').value>=4096;
 $('hd').setAttribute('aria-pressed',String(high&&large));
 $('hdInfo').hidden=!high&&!large;
 $('hdInfo').textContent=(high&&large?'HD · 320³. ':'')+(+$('finishQuality').value===8192?'8K · прямой расчёт цвета на UV. Рекомендуется от 16 ГБ ОЗУ. ':'')+'Потребуется больше памяти и времени.'+
  (image&&Math.max(image.width,image.height)<512?' Снимок небольшой. Для мелких деталей лучше загрузить крупный оригинал.':'');
 $('partsLabel').hidden=$('finishQuality').value==='0'&&!$('refine').checked&&$('method').value!=='hull'&&!recoveryActive()&&!Number($('emboss').value);
}
$('refine').onchange=$('finishQuality').onchange=$('photoGrid').onchange=qualityStatus;
$('hd').onclick=()=>{
 const grid=$('photoGrid'),uv=$('finishQuality');
 if(grid.value==='320'&&+uv.value>=4096){
  [grid.value,uv.value]=beforeHD||['160','1024'];
  if(beforeHD?.length===5)[$('faceBudget').value,$('upscale').checked,$('detail').checked]=beforeHD.slice(2);
  beforeHD=null;
 }else{
  beforeHD=[grid.value,uv.value];grid.value='320';uv.value='4096';
  if($('method').value==='novel'){
   beforeHD.push($('faceBudget').value,$('upscale').checked,$('detail').checked);
   $('faceBudget').value='480000';$('upscale').checked=true;$('detail').checked=true;
  }
 }
 qualityStatus();
};
function explain(){
 $('alert').textContent='';$('toast').hidden=true;
 const value=$('method').value;
 $('param').hidden=value!=='ai';
 $('photoParams').hidden=!['novel','sr','hull'].includes(value);
 $('finish').hidden=!['ai','novel','sr','hull'].includes(value);
 $('viewInput').hidden=$('extras').hidden=$('fusionBox').hidden=value!=='hull';
 for (const key of ['volume','neural']) $('fusion').querySelector('[value="'+key+'"]').disabled=!photoReady;
 if(!photoReady&&['volume','neural'].includes($('fusion').value))$('fusion').value='round';
 $('fusion').onchange();
 $('finishQuality').onchange();
 $('drop').title=value==='hull'?'Вид спереди':'Исходное фото';
 $('make').lastChild.textContent=value==='hull'?'Собрать по ракурсам':value==='novel'?'Создать по одному фото':value==='sr'?'Построить по фото':value==='ai'?'Создать по тексту':'Создать 3D';
 $('explain').textContent={
  novel:'Один предмет целиком. Движок подбирается по памяти и установленным моделям. Для формы футляра и тела вращения используется TripoSR.',
  quick:'Сборка по ключевым словам. Доступны шесть форм, цвет и высота.',
  relief:'Яркость определяет глубину рельефа. Снимок станет текстурой.',
  lathe:'Тёмный силуэт на белом фоне образует тело вращения. Подходит для сосудов.',
  ai:'Shap-E лучше понимает короткие описания на английском. На процессоре расчёт может занять несколько минут.',
  hull:'Сверху укажите вид спереди. Снимайте на одной высоте, с ровным или прозрачным фоном.',
  sr:'Поместите один объект целиком в кадр. Подойдёт PNG с прозрачным фоном или фото на ровном фоне. Обратную сторону ИИ достраивает.'
 }[value];
}
$('fusion').onchange=()=>{
 const method=$('fusion').value;
 $('fusionHelp').textContent={volume:'По одному проходу TripoSR на каждый снимок. Добавьте вид справа или слева под 90° для глубины, вид сзади под 180° для обратной стороны.',round:'Для овальных сечений. Нужен вид справа под 90°. Остальные по желанию.',hull:'Сохраняет плоские стороны. Нужен вид справа под 90°. Остальные по желанию.',neural:'Форма по главному фото. Добавьте хотя бы один вид для цвета. Углы между видами 90° или 180°.'}[method];
 updateHardware();qualityStatus();
 $('right').parentElement.querySelector(':scope > span').textContent=['volume','neural'].includes(method)?'Справа':'Справа *';
};
function setMode(k){
 mode=k;
 for(const id of ['txt','pic'])$(id).classList.toggle('active',(id==='txt')===(k==='text'));
 $('textform').hidden=k!=='text';$('photoform').hidden=k==='text';
 const sel=$('method');sel.replaceChildren();
 const options=k==='text'?[['Shap-E · локальный ИИ','ai',online],['Быстрые формы','quick',true]]:
  [['Одно фото · 6 видов','novel',visionReady],['ИИ по фото · локально','sr',photoReady],['По ракурсам · 2–4 фото','hull',localEngine],['Цветной рельеф','relief',true],['Вращение силуэта','lathe',true]];
 for(const [name,value,ready] of options)sel.add(Object.assign(new Option(name,value),{disabled:!ready}));
 sel.value=options.find(o=>o[2])[1];
 explain();
}
$('method').onchange=explain;$('txt').onclick=()=>setMode('text');$('pic').onclick=()=>setMode('photo');
async function readImage(file){
 if(!file||file.size>12*1024*1024||!['image/png','image/webp','image/jpeg'].includes(file.type))throw Error('Выберите PNG, JPEG или WebP до 12 МБ');
 const i=new Image(),u=URL.createObjectURL(file);
 try{i.src=u;await i.decode();if(i.width*i.height>25000000)throw Error('Изображение больше 25 Мп');return i}
 finally{URL.revokeObjectURL(u)}
}
$('photo').onchange=async e=>{image=checkedImage=null;$('photoCheck').hidden=true;$('photoShow').hidden=true;$('photonote').textContent='Выбрать PNG, WebP или JPEG';try{image=await readImage(e.target.files[0]);$('photoShow').src=sized(image,248).toDataURL();$('photoShow').hidden=false;$('photonote').textContent='Заменить изображение';qualityStatus()}catch(err){fail(err)}};
$('map').onclick=()=>$('skin').click();
$('skin').onchange=async e=>{try{
 const current=mat,img=await readImage(e.target.files[0]);
 if(current!==mat)return;
 if(mat.map!==originalMap)mat.map?.dispose();
 mat.map=tex(sized(img,4096));mat.normalMap=null;mat.color.set('#ffffff');mat.vertexColors=false;mat.needsUpdate=true;sync();
}catch(err){fail(err)}finally{e.target.value=''}};
$('openfile').onclick=()=>$('load').click();
$('load').onchange=async e=>{try{
 const file=e.target.files[0];if(!file)return;if(file.size>128*1024*1024)throw Error('Файл больше 128 МБ');
 if(/\.(obj|stl)$/i.test(file.name)){
  show(await readSurface(file),file.name.slice(0,45),'Геометрия · без внешних материалов',true);reveal();return
 }
 if(/\.glb$/i.test(file.name)){
  show(await readGLB(file,r.capabilities.maxTextureSize),file.name.slice(0,45),'GLB · локальный импорт',true);reveal();return
 }
 const data=JSON.parse(await file.text());show(await loadData(data),file.name.slice(0,45),'Файл Forma',data.format==='forma/2');reveal();
}catch(err){fail(err)}finally{e.target.value=''}};
$('headexport').onclick=()=>openTool('export');
$('format').onchange=()=>{$('formatNote').textContent={gltf:'JSON с данными внутри файла. Для повторного открытия в Forma выберите GLB.', '3mf':'Геометрия без цвета. Задайте высоту в разделе «Печать». Проверьте размеры и замкнутость в слайсере.',unity:'В архиве геометрия и цвет. Нормали PNG можно сохранить в настройках материала.',glb:'Модель с материалами и цветами. Для Unity нужен импортёр glTF.',obj:'OBJ сохраняет цвет и геометрию. Для карты нормалей выберите GLB.',stl:'Только геометрия. Перед печатью проверьте масштаб и целостность.',json:'Геометрия и материалы для повторного открытия в Forma.'}[$('format').value]};
$('save').onclick=async()=>{try{$('save').disabled=true;await exportModel(root,$('format').value);info('Файл подготовлен')}catch(e){fail(e)}finally{$('save').disabled=false}};
function description(d){return d.source+' · '+(d.grid===320?'HD · ':'')+d.grid+'³'+(d.steps?' · '+d.steps+' шагов':'')+(d.atlas?' · UV '+d.atlas.size/1024+'K':'')+(d.detail?' · Детали':'')+(d.refined?' · Сглажено':'')}
function english(s){
 if(!/[а-яё]/i.test(s))return s;
 const dict={robot:'a cute orange robot with glowing blue eyes',tree:'a green pine tree',box:'a blue industrial cargo crate',barrel:'a red metal barrel',vase:'a white ceramic vase',crystal:'a purple quartz crystal'};
 const a=forms.find(k=>k[2]===s);return a?dict[a[0]]:s
}
$('cancel').onclick=async()=>{
 const id=job;if(!id)return;
 $('cancel').disabled=true;
 try{
  const response=await fetch('api/jobs/'+id+'/cancel',{method:'POST',headers:{'Content-Type':'application/json','X-Forma':'1'},body:'{}'});
  if(!response.ok&&response.status!==409)throw Error('Не удалось остановить расчёт');
  if(response.ok&&job===id)$('progress').textContent='Остановка расчёта…';
 }catch(e){if(job===id){$('cancel').disabled=false;fail(e)}}
};
async function poll(id,sourcePhoto=null){
 $('cancel').hidden=false;$('cancel').disabled=false;
 $('make').disabled=true;$('progress').hidden=false;job=id;
 try{
  while(job===id){
   const res=await fetch('api/jobs/'+id,{cache:'no-store'});
   if(!res.ok){try{sessionStorage.removeItem('formaTask')}catch{}throw Error('Нет сохранённой задачи')}
   const d=await res.json();
   if(d.state==='done'){
    if(d.predicted){
     if(!sourcePhoto||sourcePhoto!==image)throw Error('Основной снимок сменился. Запустите прогноз заново.');
     const pics={};
     for(const [k,url] of Object.entries(d.predicted)){
       const v=new Image();v.src=url;await v.decode();synthetic.add(v);pics[k]=v;
     }
     if(sourcePhoto!==image)throw Error('Основной снимок сменился.');
     for(const k of Object.keys(setAngle))setAngle[k](pics[k]);
     $('extras').scrollIntoView({block:'center'});info('Принято ракурсов · '+Object.keys(pics).length+'. Проверьте их перед сборкой.');break;
    }
    if(d.binary){
      const model=await fetch('api/jobs/'+id+'/model',{cache:'no-store'});
      if(!model.ok)throw Error('Файл задания недоступен.');
      const file=new File([await model.blob()],'Forma.'+d.binary);
      const obj=d.binary==='glb'?await readGLB(file,r.capabilities.maxTextureSize):await readSurface(file);
      show(obj,engineNames[d.engine],d.device,true);
      setRanking(d.metrics.ranking);root.userData.photoSource=sourcePhoto;
      if(d.binary==='glb'){
       $('rawGLB').hidden=false;$('rawGLB').onclick=()=>download(file,'Forma-Original.glb','model/gltf-binary')
      }
      $('lastRun').hidden=false;$('lastRun').textContent='Готово · '+engineNames[d.engine]+' · '+d.metrics.triangles.toLocaleString('ru')+' треуг.'+(d.metrics.atlas?' · PBR '+d.metrics.atlas+' px':'')+(d.guideStatus?' · '+d.guideStatus:'')+(d.fallback?' · '+d.fallback:'');
      try{sessionStorage.removeItem('formaTask')}catch{}
      reveal();rescan();break;
    }
    const obj=await loadData(d.mesh);show(obj,d.mesh.steps?'Вариант '+d.mesh.seed:'Модель по фото',description(d.mesh));
    if(d.engine){
     $('lastRun').hidden=false;$('lastRun').classList.toggle('warn',!!d.fallback);
     setRanking(d.mesh.novel?.ranking||d.mesh.ranking);
     $('zBox').hidden=!d.mesh.novel;
     root.userData.photoSource=sourcePhoto;setReport(d.mesh.novel,captureViews);
     const extra=[],points=d.mesh.novel?2*d.mesh.grid**3+d.mesh.novel.sideGrid**3:d.mesh.grid**3*(d.mesh.passes||1);
     if(d.guideStatus)extra.push(d.guideStatus);
     if(d.mesh.bakeFailed)extra.push('Запекание PBR недоступно. Сохранены цвета поверхности.');
     if(d.mesh.novel){
       const v=d.mesh.novel;
       if(v.enclosure!=null)extra.push('Футляр · оценочная глубина, можно изменить в размерах');if(v.upscaled)extra.push('Увеличено до '+v.inputSize.join(' × '));
       if(v.delight)extra.push('Выравнивание света');
       if(v.faceBudget)extra.push('До '+Math.round(v.faceBudget/1000)+' тыс. треугольников');
     }
     if(d.mesh.viewGains?.length)extra.push('Яркость ракурсов × '+d.mesh.viewGains.join(' / '));
     if(d.mesh.wall)extra.push('Полость · стенка около '+d.mesh.wall+' % высоты');
     if(d.mesh.recovered){
       extra.push(d.mesh.novel?'Три прохода по одному фото':d.mesh.viewsUsed===1?'Два прохода по одному фото':'Ракурсов в объёме · '+d.mesh.viewsUsed);
       if(d.mesh.lattice<d.mesh.grid)extra.push('Сетка объединения уменьшена до '+d.mesh.lattice+'³');
     }
     if(d.mesh.relief){
       const r=d.mesh.relief;
       extra.push(r.relativePeak?'Рельеф '+r.strength+' % · +'+r.extra.toLocaleString('ru')+' треуг.':'Нет подходящих видимых деталей для рельефа');
     }
     $('lastRun').textContent=(d.fallback?'Переход на другой движок. '+d.fallback+'. ':'')+'Готово · '+engineNames[d.engine]+' · '+d.device+(d.reused?' · форма из памяти':d.mesh.samples<points?' · рассчитано '+Math.round(100*d.mesh.samples/points)+' % точек сетки':'')+(extra.length?' · '+extra.join(' · '):'');
     rescan();
    }
    if(d.mesh.removed)info('Удалено мелких частей: '+d.mesh.removed+'. Чтобы их оставить, включите «Сохранить мелкие части» перед расчётом.');
    try{sessionStorage.removeItem('formaTask')}catch{}reveal();break;
   }
   if(d.state==='cancelled'){
    try{sessionStorage.removeItem('formaTask')}catch{}info('Расчёт отменён. Текущая модель осталась в редакторе.');break;
   }
   if(d.state==='error'){try{sessionStorage.removeItem('formaTask')}catch{}throw Error(d.message)}
   $('progress').textContent=(d.fallback?d.fallback+'. ':'')+d.message+' · '+Math.round(d.elapsed)+' с. Можно свернуть вкладку.';
   await new Promise(r=>setTimeout(r,1100));
  }
 }catch(e){fail(e)}finally{$('make').disabled=false;$('progress').hidden=true;$('cancel').hidden=true;job=null}
}
$('sfButton').onclick=()=>$('sfInput').click();
$('sfInput').onchange=async e=>{
 try{
  const file=e.target.files[0];if(!file||job)return;
  if(file.size>36*1024**2||!file.name.toLowerCase().endsWith('.obj'))throw Error('Выберите треугольный OBJ до 36 МиБ');
  const obj=await new Promise((ok,bad)=>{const f=new FileReader();f.onload=()=>ok(f.result.split(',')[1]);f.onerror=bad;f.readAsDataURL(file)});
  const res=await fetch('api/jobs',{method:'POST',headers:{'Content-Type':'application/json','X-Forma':'1'},body:JSON.stringify({obj})});
  const data=await res.json();if(!res.ok)throw Error(data.message);
  try{sessionStorage.setItem('formaTask',data.id)}catch{}
  await poll(data.id);
 }catch(err){fail(err)}finally{e.target.value=''}
};
$('make').onclick=async()=>{
 try{
  $('alert').textContent='';
  const m=$('method').value,sourcePhoto=mode==='photo'?image:null;
  if(mode==='photo'&&!image)throw Error('Сначала выберите изображение');
  if(['ai','sr','hull','novel'].includes(m)){
   if(+$('finishQuality').value>r.capabilities.maxTextureSize)throw Error('Видеокарта не поддерживает эту текстуру. Уменьшите разрешение.');
   let body={grid:Number($('resolution').value),seed:Number($('seed').value),steps:Number($('steps').value)};
   if(mode==='text'){
     body.text=english($('prompt').value.trim());
     if(!body.text)throw Error('Введите описание');
     if(new TextEncoder().encode(body.text).length>280)throw Error('Сократите описание. Лучше несколько слов по-английски.');
   }
   else{
    const c=sized(image,Math.min(m==='hull'?2048:4096,Number($('finishQuality').value)||1024));
    body={grid:Number($('photoGrid').value),cutout:$('cutout').checked,image:c.toDataURL('image/png').split(',')[1]};
   }
   if(m==='hull'){
    body.fusion=$('fusion').value;
    if(body.fusion==='volume'&&Number($('wall').value)){
      if(!angles.right&&!angles.left)throw Error('Для внутренней полости добавьте вид справа или слева');
      body.wall=Number($('wall').value);
    }
    if(!Object.keys(angles).length&&body.fusion==='volume')throw Error('Для расчёта объёма добавьте хотя бы один ракурс');
    if(!Object.keys(angles).length&&body.fusion==='neural')throw Error('Выберите ещё один ракурс для переноса цвета');
    if(!angles.right&&!['volume','neural'].includes(body.fusion))throw Error('Добавьте вид справа под углом 90° к первому снимку');
    body.views=Object.fromEntries(Object.entries(angles).map(([k,v])=>[k,sized(v,Math.min(2048,Number($('finishQuality').value)||1024)).toDataURL('image/png').split(',')[1]]));
   }
   if(body.fusion==='neural'&&!$('rig').hidden)body.fov=Number($('fov').value);
   if(recoveryActive()&&body.cutout&&$('openings').checked)body.openings=true;
   if(m==='sr'&&$('recover').checked)body.recover=true;
   if(m==='novel')Object.assign(body,{novel:$('profile').value,compare:$('compare').checked,autoViews:$('autoViews').checked,faceBudget:Number($('faceBudget').value),
        upscale:$('upscale').checked,delight:$('delight').checked});
   if(m==='novel'||m==='sr'||['volume','neural'].includes(body.fusion)){
     body.engine=cpuOnly()?'triposr':$('engine').value;
     body.adaptive=['auto','triposr'].includes(body.engine)&&$('adaptive').checked;
   }
   if(mode==='photo'){
    body.detail=$('detail').checked;
    if(Number($('emboss').value))body.relief=Number($('emboss').value);
   }
   body.refine=$('refine').checked;
   $('lastRun').hidden=true;
   body.atlas=Number($('finishQuality').value);body.keepParts=$('keepParts').checked;
   $('make').disabled=true;
   const resp=await fetch('api/jobs',{method:'POST',headers:{'Content-Type':'application/json','X-Forma':'1'},body:JSON.stringify(body)});
   const data=await resp.json();if(!resp.ok)throw Error(data.message||'Не удалось начать генерацию');
   try{sessionStorage.setItem('formaTask',data.id)}catch{}
   await poll(data.id,sourcePhoto);return;
  }
  if(mode==='text')quick($('prompt').value.trim());
  else show(imageForm(image,m),m==='relief'?'Рельеф':'Профиль','По изображению · геометрия');
  reveal();
 }catch(err){fail(err)}finally{if(!job)$('make').disabled=false}
};
motion=animationPanel(scene,()=>root,()=>{throttle=true},fail);
openTool('create');quick(forms[0][2]);setMode('text');
bindComparison(r,()=>root);
$('advice').classList.add('offline');

for(const [name,payload] of Object.entries(window.FORMA_SAMPLES||{})){
 $('samples').hidden=false;const b=document.createElement('button');b.textContent=name;
 b.onclick=async()=>{try{const d=JSON.parse(strFromU8(unzlibSync(Uint8Array.from(atob(payload),c=>c.charCodeAt(0)))));show(await loadData(d),name,description(d));
   if(d.steps||d.source.includes('text')||d.source.includes('текст')){
    setMode('text');
    $('prompt').value=name.includes('Гриб')?'a red mushroom with white spots and a white stem':'a detailed three dimensional model of a bright orange retro robot with a big round blue visor';
    if(online){$('method').value='ai';$('steps').value=d.steps;$('seed').value=d.seed;$('resolution').value=d.grid;explain()}
   }
   if(d.source.includes('TripoSR')){
    setMode('photo');
    if(photoReady)$('photoGrid').value=d.grid;
    if(d.novel) {setRanking(d.novel.ranking);setReport(d.novel,captureViews);$('zBox').hidden=false}
    if(window.SR_INPUT){
     const i=new Image();i.src='data:image/png;base64,'+(d.novel?window.CASE_INPUT:window.SR_INPUT);await i.decode();root.userData.photoSource=image=i;$('photoShow').src=i.src;$('photoShow').hidden=false;$('photonote').textContent='Заменить изображение';
    }
   }
   $('finishQuality').value=String(d.atlas?.size||0);$('finishQuality').onchange();
   $('toast').hidden=true;document.querySelector('aside').scrollTop=0;reveal()}catch(e){fail(e)}};
 $('aiExamples').append(b)
}
// No network engine in the standalone Robotics Lab build.
function axes(){
 const q=camera.quaternion.clone().invert();
 const colors=['#ff7975','#83d8aa','#82adff'];
 let svg='';
 for(const i of [0,1,2]){
  const u=new T.Vector3().setComponent(i,1).applyQuaternion(q);
  const x=36+u.x*26,y=36-u.y*26;
  svg+='<path stroke="'+colors[i]+'" d="M36 36L'+x+' '+y+'"/><circle cx="'+x+'" cy="'+y+'" r="7" fill="'+colors[i]+'"/><text text-anchor="middle" x="'+x+'" y="'+(y+3.3)+'" font-size="9" fill="#14171d" font-weight="750">'+'XYZ'[i]+'</text>';
 }
 $('compass').innerHTML='<svg viewBox="0 0 72 72">'+svg+'</svg>';
}
function restoreAll(){
 if(!root)return;
 root.children.forEach(o=>o.visible=true);solo=false;$('isolate').textContent='Изолировать';throttle=true;
}
function openTool(id){
 if(tool==='model'&&id!=='model')restoreAll();
 if(tool==='print'&&id!=='print'){if(probesLayer?.visible)$('probeToggle').click();chooseMode(null)}
 if(tool==='motion'&&id!=='motion')motion?.stop();
 tool=id;
 for(const b of $('rail').querySelectorAll('[data-panel]')){
  const open=b.dataset.panel===id;
  b.classList.toggle('selected',open);b.setAttribute('aria-pressed',String(open));$(b.dataset.panel).hidden=!open;
 }
 $('openReport').style.display=id==='motion'?'none':'';
 if(id==='motion'){chooseMode(null);if(clay)$('clay').click()}
 $(id).scrollTop=0;
}
function refreshParts(){
 $('piece').replaceChildren(...root.children.map((o,i)=>new Option((i+1)+' · '+(labels[o.material.name]||o.name||'Деталь')+' · '+((o.geometry.index?.count??o.geometry.attributes.position.count)/3).toLocaleString('ru'),i)));
 $('undo').disabled=$('revert').disabled=!revision;
 $('isolate').disabled=root.children.length<2;
}
function choosePiece(){
 const index=+$('piece').value;
 root.children.forEach((o,i)=>o.visible=!solo||i===index);
 const picked=root.children[index];
 if(picked){
  $('part').selectedIndex=Array.from(originals.keys()).indexOf(picked.material);
  chooseMaterial(picked.material);
 }
 throttle=true;
}
$('piece').onchange=choosePiece;
$('isolate').onclick=()=>{solo=!solo;$('isolate').textContent=solo?'Показать все':'Изолировать';choosePiece()};
$('paintPiece').onclick=()=>{
 const o=root.children[+$('piece').value];
 if(root.children.filter(c=>c.material===o.material).length>1){
   if(originals.size>=48){fail(Error('Достигнут предел в 48 материалов.'));return}
   o.material=o.material.clone();const m=o.material;m.name='Деталь '+(+$('piece').value+1);
   $('part').add(new Option(m.name,originals.size));originals.set(m,m.clone());$('part').hidden=false;
 }
 choosePiece();openTool('properties');
};
let pressed;
r.domElement.addEventListener('pointerdown',e=>pressed=[e.clientX,e.clientY]);
r.domElement.addEventListener('pointerup',e=>{
 if(!pressed||Math.hypot(pressed[0]-e.clientX,pressed[1]-e.clientY)>5||!['model','properties'].includes(tool))return;
 const b=r.domElement.getBoundingClientRect(),ray=new T.Raycaster();
 ray.setFromCamera({x:2*(e.clientX-b.left)/b.width-1,y:1-2*(e.clientY-b.top)/b.height},camera);
 const hit=ray.intersectObjects(root.children.filter(o=>o.visible),false)[0];
 if(!hit)return;
 $('piece').value=root.children.indexOf(hit.object);choosePiece();
 info('Деталь '+(+$('piece').value+1)+' · '+$('part').selectedOptions[0].textContent);
});
function remember(){
 return {group:snapshot(root),title:$('title').textContent,source:$('source').textContent};
}
function applyCopy(group,title,source,edited){
 const height=new T.Box3().setFromObject(group).getSize(new T.Vector3()).y;
 show(group,title,source,true,edited);
 if(height<.001||height>6)info('Высота приведена к диапазону редактора');
}
let busy=false;
async function modify(action){
 if(busy)return;
 const original=root;busy=true;restoreAll();
 const copy=snapshot(root);
 try{
  const note=await action(copy);
  if(original!==root)throw Error('Модель сменилась, правка отменена.');
  const last=remember(),old=revision;
  revision=last;
  try{applyCopy(copy,last.title,'Локальная правка',true)}catch(e){free(last.group);revision=old;throw e}
  free(old?.group);
  $('modelNote').textContent=$('repairInfo').textContent=note;info(note);
 }catch(e){free(copy);fail(e)}finally{busy=false}
}
$('undo').onclick=$('revert').onclick=()=>{
 if(!revision||busy)return;
 const {group,title,source}=revision;revision=null;
 applyCopy(group,title,source,true);$('modelNote').textContent=$('repairInfo').textContent='Изменение отменено';
};
$('splitMethod').onchange=$('sliceAt').oninput=()=>{
 const mode=$('splitMethod').value;
 $('cutValue').hidden=$('sliceAt').hidden=mode==='linked';
 $('cutValue').textContent=(mode==='crease'?'Граница · ':'Положение · ')+$('sliceAt').value+(mode==='crease'?'°':' %');
};
$('split').onclick=()=>modify(group=>'Деталей после разделения · '+divide(group,+$('piece').value,$('splitMethod').value,+$('sliceAt').value/100));
$('density').oninput=()=>{$('ratio').value=$('density').value+' %'};
$('simplify').onclick=()=>modify(async group=>{
 const [before,after]=await reduce(group,+$('density').value/100);
 return 'Треугольники · '+before.toLocaleString('ru')+' → '+after.toLocaleString('ru');
});
$('fixMesh').onclick=()=>modify(group=>{
 const m=mend(group);
 if(!m.removed&&!m.turned&&!m.holes)throw Error('Нет дефектов, которые можно исправить этим способом.');
 return 'Удалено граней · '+m.removed+' / развёрнуто · '+m.turned+' / закрыто отверстий · '+m.holes;
});
$('quad').onclick=()=>{
 try{
  restoreAll();const {data,quad,tri}=quads(root);
  $('modelNote').textContent='Четырёхугольников · '+quad+' / треугольников · '+tri+'. Геометрия с UV, без материалов.';
  download(data,'Forma-Quad.obj','text/plain');
 }catch(e){fail(e)}
};
$('allViews').onclick=()=>{
 try{
  const frames=captureViews();
  const files=Object.fromEntries(Object.entries(frames).map(([id,data])=>[id+'.png',Uint8Array.from(atob(data.split(',')[1]),k=>k.charCodeAt(0))]));
  download(zipSync(files,{level:0}),'Forma-Ortho.zip','application/zip');
 }catch(e){fail(e)}
};
$('packMaps').onclick=async()=>{
 $('packMaps').disabled=true;
 try{await exportMaps(mat.clone(),+$('mapSize').value,s=>$('mapState').textContent=s)}
 catch(e){$('mapState').textContent=e.message;fail(e)}
 finally{$('packMaps').disabled=false}
};
$('insert').onclick=()=>$('load').click();
$('fullscreen').onclick=async()=>{
 try{if(document.fullscreenElement)await document.exitFullscreen();else await view.requestFullscreen()}catch{fail(Error('Браузер не разрешил полноэкранный режим.'))}
};
let lightPreset=0;
$('studioLight').onclick=()=>{
 lightPreset=(lightPreset+1)%3;
 view.classList.toggle('soft',lightPreset===1);view.classList.toggle('night',lightPreset===2);
 rim.color.setHex([0xffd9ac,0xffffff,0x9665ff][lightPreset]);fill.color.setHex([0xaacfff,0xe6f6ff,0x387bff][lightPreset]);
 key.intensity=[2.1,2.85,1.16][lightPreset];rim.intensity=[3.1,1.8,6][lightPreset];
 info(['Студия','Дневной свет','Неон'][lightPreset]);throttle=true;
};
function thumbnail(obj){
 const oldParent=obj.parent,small=new T.Scene();
 const wh=r.getSize(new T.Vector2()),ratio=r.getPixelRatio();
 small.environment=scene.environment;small.environmentIntensity=.87;small.add(key.clone(),fill.clone(),rim.clone());
 small.add(obj);
 try{
  const box=new T.Box3().setFromObject(obj),mid=box.getCenter(new T.Vector3()),sz=box.getSize(new T.Vector3());
  const d=Math.max(...sz.toArray())*.66,cam=new T.OrthographicCamera(-d,d,d,-d,.001,20*d);
  cam.position.copy(mid).add(new T.Vector3(2.75,1.8,5).multiplyScalar(d));cam.lookAt(mid);
  r.setPixelRatio(1);r.setSize(168,168,false);r.render(small,cam);
  const img=new Image();img.src=r.domElement.toDataURL('image/png');img.alt='';return img;
 }finally{
  small.remove(obj);oldParent?.add(obj);
  r.setPixelRatio(ratio);r.setSize(wh.x,wh.y,false);throttle=true;
 }
}
$('history').onclick=()=>$('archive').showModal();$('done').onclick=()=>$('archive').close();
$('bookmark').onclick=$('archiveCurrent').onclick=()=>{
 if($('assets').childElementCount>=8){fail(Error('В сеансе уже восемь копий. Скачайте нужные и удалите лишние.'));return}
 const saved=remember(),item=document.createElement('div'),b=document.createElement('button'),del=document.createElement('button');
 b.textContent=saved.title;b.onclick=()=>{applyCopy(snapshot(saved.group),saved.title,saved.source,false);$('archive').close()};
 del.textContent='Убрать';del.onclick=()=>{free(saved.group);item.remove()};
 item.append(thumbnail(saved.group),b,del);$('assets').prepend(item);info('Добавлено в «Мои модели» до закрытия окна');
};
const compact=matchMedia('(max-width:970px)');
function placeLibrary(){(compact.matches?$('create'):$('tray')).append($('library'))}
compact.addEventListener('change',placeLibrary);placeLibrary();
for(const b of $('library').children){
 const obj=build(b.dataset.shape);const img=thumbnail(obj);b.querySelector('svg').replaceWith(img);free(obj);
}
view.addEventListener('dragover',e=>e.preventDefault());
view.addEventListener('drop',e=>{
 e.preventDefault();const file=e.dataTransfer.files[0];if(!file)return;
 const photo=/\.(png|jpe?g|webp)$/i.test(file.name);
 if(photo){openTool('create');setMode('photo')}
 const input=photo?$('photo'):$('load'),dt=new DataTransfer();dt.items.add(file);input.files=dt.files;input.dispatchEvent(new Event('change'));
});

// Send the four cameras to an editable input draft, without starting another job.
$('editViews').onclick=$('editPredicted').onclick=async()=>{
 if(job){fail(Error('Дождитесь завершения расчёта.'));return}
 if((Object.keys(angles).length||image&&image!==root.userData.photoSource)&&!confirm('Заменить выбранные снимки ракурсами этой модели?'))return;
 try{
  const original=root,frames=captureViews(),pics={};
  for(const k of ['front','right','back','left']){
   if(k==='front'&&original.userData.photoSource){pics.front=original.userData.photoSource;continue}
   const img=new Image();img.src=frames[k];await img.decode();synthetic.add(img);pics[k]=img;
  }
  if(original!==root)return;
  $('viewReport').close();openTool('create');setMode('photo');
  $('method').value='hull';$('fusion').value=photoReady?'volume':'hull';$('wall').value='0';explain();
  image=pics.front;$('photo').value='';$('photoShow').src=sized(image,248).toDataURL();$('photoShow').hidden=false;
  $('photonote').textContent='Заменить изображение';
  for(const k of Object.keys(setAngle))setAngle[k](pics[k]);
  qualityStatus();$('extras').scrollIntoView({block:'center'});
 }catch(e){fail(e)}
};

$('loadVideo').onclick=()=>$('turnFile').click();
$('turnFile').onchange=async e=>{
 const file=e.target.files[0];e.target.value='';
 if(!file||job)return;
 const main=image,before={...angles};
 if((main||Object.keys(angles).length)&&!confirm('Заменить текущие снимки четырьмя кадрами видео?'))return;
 $('loadVideo').disabled=true;
 try{
  const pics=await turntable(file,$('direction').value==='left',i=>$('turnNote').textContent='Извлекаю кадр '+i+' из 4');
  if(main!==image||job||mode!=='photo'||$('method').value!=='hull'||Object.keys(setAngle).some(k=>before[k]!==angles[k]))throw Error('Снимки или режим изменились во время чтения.');
  image=pics.front;$('photo').value='';$('photoShow').src=sized(image,248).toDataURL();$('photoShow').hidden=false;
  $('photonote').textContent='Заменить изображение';$('wall').value='0';
  for(const k of Object.keys(setAngle))setAngle[k](pics[k]);
  $('turnNote').textContent='Готово. Проверьте порядок четырёх сторон перед сборкой.';
  $('alert').textContent='';qualityStatus();$('extras').scrollIntoView({block:'center'});
 }catch(err){$('turnNote').textContent=err.message;fail(err)}finally{$('loadVideo').disabled=false}
};
$('readViews').onclick=()=>$('angleFiles').click();
$('angleFiles').onchange=async e=>{
 try{
  const files=matchAngles(e.target.files),pics={};
  if(!image&&!files.front)throw Error('Добавьте фото спереди или файл front.png.');
  const original=image;
  for(const [k,file] of Object.entries(files)){
   if(k==='front'&&original)continue;
   pics[k]=await readImage(file);
   if(/^rgb_/.test(file.name.toLowerCase()))synthetic.add(pics[k]);
  }
  if(image!==original)return;
  if(Object.keys(angles).length&&!confirm('Заменить дополнительные ракурсы выбранным набором?'))return;
  if(!original){
   image=pics.front;$('photo').value='';$('photoShow').src=sized(image,248).toDataURL();$('photoShow').hidden=false;
   $('photonote').textContent='Заменить изображение';
  }
  for(const k of Object.keys(setAngle))setAngle[k](pics[k]);
  qualityStatus();info('Загружено дополнительных ракурсов · '+Object.keys(angles).length);
 }catch(e){fail(e)}finally{e.target.value=''}
};
$('wonder').onclick=async()=>{
 if(job)return;
 const main=image;
 if(!main){fail(Error('Выберите основной снимок.'));return}
 if(Object.keys(angles).length&&!confirm('Заменить дополнительные виды прогнозом Wonder3D?'))return;
 $('wonder').disabled=$('make').disabled=true;
 const muted=[$('photo'),$('readViews'),$('right'),$('left'),$('back'),$('demoViews')];
 muted.forEach(el=>el.disabled=true);
 try{
  const response=await fetch('api/views',{method:'POST',headers:{'Content-Type':'application/json','X-Forma':'1'},body:JSON.stringify({image:sized(main,1024).toDataURL().split(',')[1]})});
  const data=await response.json();if(!response.ok)throw Error(data.message);
  await poll(data.id,main);
 }catch(e){fail(e)}finally{muted.forEach(el=>el.disabled=false);$('wonder').disabled=false;if(!job)$('make').disabled=false}
};

import {bindResources} from './resources.js';
bindResources({openTool,setMode,renderer:r});

import {mountLab} from './avatar.js';
mountLab(people,(model,name)=>{show(model,name,'Персонаж Forma',true);openTool('model')},()=>{motion?.stop();controls.autoRotate=false});

import {installRobotics} from './lab/main.js';
installRobotics(robot,()=>{motion?.stop();controls.autoRotate=false;return root},group=>{show(group,'Сборка','Robotics Lab',true);openTool('model')});
