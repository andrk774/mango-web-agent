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
const icons={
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
function fail(e){$('alert').textContent=e.message;info(e.message)}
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
const fill=new T.DirectionalLight(0xaacfff,1.6);fill.position.set(-4,4,-2);scene.add(fill);
const grid=new T.GridHelper(36,72,0x97a8b8,0xbcc7d4);grid.material.transparent=true;grid.material.opacity=.42;
grid.material.depthWrite=false;scene.add(grid);

const shade=canvas(256,256),ctx=shade.getContext('2d'),grad=ctx.createRadialGradient(128,128,0,128,128,128);
grad.addColorStop(0,'rgba(24,35,50,.54)');grad.addColorStop(.45,'rgba(24,35,50,.23)');grad.addColorStop(1,'rgba(24,35,50,0)');ctx.fillStyle=grad;ctx.fillRect(0,0,256,256);
const shadow=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:tex(shade),transparent:true,depthWrite:false}));
shadow.rotation.x=-Math.PI/2;scene.add(shadow);
let root,mat,base,originalMap,size,wire=false,image,mode='text',online=false,choice=0,throttle=true,turn=0,job=null;
const clayMaterial=new T.MeshStandardMaterial({color:0xe1d4c8,roughness:.76,metalness:0});
let clay=false;
// Capture the actual object after edits, independently of the viewport camera.
function captureViews(){
 const box=new T.Box3().setFromObject(root),mid=box.getCenter(new T.Vector3());
 const extent=box.getSize(new T.Vector3()),radius=Math.max(extent.x,extent.y,extent.z)*.59;
 const cam=new T.OrthographicCamera(-radius,radius,radius,-radius,radius*.01,radius*7);
 const dir={front:[0,0,1],right:[1,0,0],back:[0,0,-1],left:[-1,0,0],top:[0,1,0],bottom:[0,-1,0]};
 const frames={},wh=r.getSize(new T.Vector2()),ratio=r.getPixelRatio(),wasGrid=grid.visible;
 try{
  grid.visible=shadow.visible=false;
  r.setSize(384,384,false);r.setPixelRatio(1);
  for(const [k,[x,y,z]] of Object.entries(dir)){
   cam.up.set(0,y?0:1,-y);cam.position.set(x,y,z).multiplyScalar(radius*3).add(mid);
   cam.lookAt(mid);r.render(scene,cam);
   frames[k]=r.domElement.toDataURL('image/png');
  }
 }finally{
  r.setPixelRatio(ratio);r.setSize(wh.x,wh.y,false);
  grid.visible=wasGrid;shadow.visible=true;renderScene();
 }
 return frames;
}
function renderScene(){
 const originals=[];
 if(clay&&root)root.traverse(o=>{if(o.isMesh){originals.push([o,o.material]);o.material=clayMaterial}});
 clayMaterial.wireframe=wire;
 try{r.render(scene,camera)}finally{for(const [o,m] of originals)o.material=m}
}
$('clay').onclick=()=>{
 clay=!clay;$('clay').setAttribute('aria-pressed',String(clay));$('clay').classList.toggle('on',clay);throttle=true;
};
$('angle').onchange=()=>{controls.autoRotate=false;$('rotate').classList.remove('on');fit()};
r.domElement.addEventListener('pointerdown',()=>$('angle').value='auto');
function fit(){
 if(!root)return;
 const b=new T.Box3().setFromObject(root),mid=b.getCenter(new T.Vector3()),s=b.getSize(new T.Vector3());
 const direction={front:[0,0,1],back:[0,0,-1],right:[1,0,0],left:[-1,0,0]}[$('angle').value];
 const side=direction?.[0],width=side?s.z:s.x,depth=side?s.x:s.z;
 const d=Math.max(s.y*(innerWidth<=875?1.81:1.6),(width+(direction?0:.55*depth))*1.17/camera.aspect)/(2*Math.tan(camera.fov*Math.PI/360))+depth*.5;
 const auto=$('source').textContent.includes('TripoSR')?[.045,.032,1]:[.49,.237,1];
 controls.target.copy(mid);camera.position.copy(mid).add(new T.Vector3(...(direction||auto)).normalize().multiplyScalar(d));
 controls.minDistance=.33*s.y;controls.maxDistance=d*3;controls.update();throttle=true;
}
function resize(){
 let w=view.clientWidth,h=view.clientHeight;
 r.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();fit()
}
new ResizeObserver(resize).observe(view);resize();
function draw(){requestAnimationFrame(draw);if(document.hidden)return;if(controls.update()||throttle||controls.autoRotate){renderScene();throttle=false}}
draw();
function scale(){
 const value=Number($('size').value);root.scale.copy(size.originalScale).multiplyScalar(value/size.originalHeight);
 root.scale.z*=Number($('zFactor').value)/100;
 $('zValue').textContent=$('zFactor').value+' %';
 root.position.set(0,0,0);const b=new T.Box3().setFromObject(root),c=b.getCenter(new T.Vector3()),s=b.getSize(new T.Vector3());
 root.position.set(-c.x,-b.min.y,-c.z);root.updateMatrixWorld(true);
 shadow.scale.set(s.x*1.56,s.z*1.85,1);shadow.position.y=.001;
 grid.scale.setScalar(value/2);$('meters').textContent=value.toFixed(1)+' м';$('dimensions').textContent='Ш × В × Г  ·  '+s.toArray().map(x=>x.toFixed(2)).join(' × ')+' м';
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
function countMesh(){
 let triangles=0,verts=0;
 root.traverse(o=>{
  if(!o.isMesh)return;
  verts+=o.geometry.attributes.position.count;
  triangles+=(o.geometry.index?.count||o.geometry.attributes.position.count)/3;
  o.material.wireframe=wire
 });
 $('metrics').textContent=triangles.toLocaleString('ru')+' треугольников  ·  '+verts.toLocaleString('ru')+' вершин';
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
function show(obj,title,source,fromFile=false){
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
 root=obj;scene.add(root);r.toneMappingExposure=source.includes('TripoSR') ? 0.82 : 1.04;
 const sel=$('part');sel.replaceChildren();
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
 size={originalScale:root.scale.clone(),originalHeight:h};$('size').value=fromFile?Math.min(6,Math.max(.2,h)):2;
 sync();scale();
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
 const f=parse(text),model=build(f.id,f.color,f.tall,f.metal);
 show(model,f.id==='robot'?'Курьер 01':forms.find(a=>a[0]===f.id)[1],'Процедурная модель');
}
for(const [id,name,txt,svg] of forms){
 const b=document.createElement('button');b.innerHTML='<svg viewBox="0 0 32 32">'+svg+'</svg>'+name;
 b.onclick=()=>{setMode('text');$('method').value='quick';explain();$('prompt').value=txt;quick(txt);reveal()};$('library').append(b);
}
function reveal(){if(innerWidth<=875)view.scrollIntoView({behavior:'smooth'})}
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
const engineNames={trellis:'TRELLIS.2',hunyuan:'Hunyuan3D 2.1',triposr:'TripoSR','shap-e':'Shap-E',geometry:'Силуэты'};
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
function updateHardware(){
 const m=$('method').value,pinned=recoveryActive(),neural=pinned||m==='sr'||(m==='hull'&&$('fusion').value==='neural');
 $('compute').hidden=!localEngine||(!neural&&m!=='ai');
 $('engineChoice').hidden=!neural||pinned;
 $('adaptiveLabel').hidden=$('adaptiveHelp').hidden=!neural||(!pinned&&!['triposr','auto'].includes($('engine').value));
 const automatic=!pinned&&$('engine').value==='auto';
 const kind=pinned?'triposr':neural?(automatic?hardware?.selected:$('engine').value):'shap-e';
 const selected=engineNames[kind];
 $('engineLine').textContent=!selected?'Проверка видеокарты…':(neural&&automatic?'Авто · ':'')+selected+(['trellis','hunyuan'].includes(kind)?' · GPU':' · CPU');
 if(!hardware)return;
 $('hardwareLine').textContent=hardware.cards.map(c=>c.name+(c.total?' · '+gib(c.total):'')+(c.free!=null?' · свободно '+gib(c.free):'')).join(' / ')||'Видеокарта с CUDA не обнаружена';
 $('engineDetail').textContent=Object.values(hardware.engines).map(e=>e.name+' · '+(e.reason||'установлен, памяти достаточно')).join('\n');
}
async function rescan(){
 $('rescan').disabled=true;
 try{
  const response=await fetch('api/hardware',{cache:'no-store'});
  if(!response.ok)throw Error();
  hardware=await response.json();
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
const angles={},setAngle={};
for(const [side,name] of Object.entries({right:'Справа *',back:'Сзади',left:'Слева'})){
 const box=document.createElement('div');box.className='angle';
 box.innerHTML='<label class="pick" for="'+side+'"><span>+</span><img hidden alt="'+name+'"></label><input hidden type="file" accept="image/png,image/jpeg,image/webp" id="'+side+'"><span>'+name+'</span><button hidden aria-label="Убрать фото '+name+'">×</button>';
 $('extras').append(box);
 const pic=box.querySelector('img'),plus=box.querySelector('span'),clear=box.querySelector('button'),input=$(side);
 function update(img){
  if(img){angles[side]=img;pic.src=sized(img,144).toDataURL()}
  else{delete angles[side];pic.removeAttribute('src')}
  clear.hidden=pic.hidden=!img;plus.hidden=!!img;input.value='';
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
$('profile').onchange=()=>{$('profileHelp').textContent={auto:'Для асимметричных предметов выберите свободную форму.',free:'Форма без предположения о круглом сечении.',round:'Для вертикальных предметов с круглым сечением. Цветовые полосы продолжаются по окружности.'}[$('profile').value]};
$('cutout').onchange=qualityStatus;
let beforeHD=null;
function qualityStatus(){
 $('openingsBox').hidden=!recoveryActive()||!$('cutout').checked;
 $('vessel').hidden=$('demoViews').hidden=$('method').value!=='hull'||$('fusion').value!=='volume';
 const one=$('method').value==='novel';
 $('singleBox').hidden=!one;
 $('cutLabel').textContent=one?'Выделить предмет · авто':'Убрать однотонный фон';
 $('recoverBox').hidden=$('method').value!=='sr';
 $('detailOptions').hidden=!['novel','sr','hull'].includes($('method').value);
 $('detailInfo').textContent=$('finishQuality').value==='0'?'Для карты нормалей выберите текстуру 1K, 2K или 4K.':
   ($('method').value==='sr'?'Уточнение контура по маске. ':'')+'Перенос цвета и карта нормалей до 2K.';
 const high=$('photoGrid').value==='320',large=$('finishQuality').value==='4096';
 $('hd').setAttribute('aria-pressed',String(high&&large));
 $('hdInfo').hidden=!high&&!large;
 $('hdInfo').textContent=(high&&large?'HD · 320³ и текстура 4K. ':'')+'Потребуется больше памяти и времени.'+
  (image&&Math.max(image.width,image.height)<512?' Снимок небольшой. Для мелких деталей лучше загрузить крупный оригинал.':'');
 $('partsLabel').hidden=$('finishQuality').value==='0'&&!$('refine').checked&&$('method').value!=='hull'&&!recoveryActive()&&!Number($('emboss').value);
}
$('refine').onchange=$('finishQuality').onchange=$('photoGrid').onchange=qualityStatus;
$('hd').onclick=()=>{
 const grid=$('photoGrid'),uv=$('finishQuality');
 if(grid.value==='320'&&uv.value==='4096'){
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
 $('extras').hidden=$('fusionBox').hidden=value!=='hull';
 for (const key of ['volume','neural']) $('fusion').querySelector('[value="'+key+'"]').disabled=!photoReady;
 if(!photoReady&&['volume','neural'].includes($('fusion').value))$('fusion').value='round';
 $('fusion').onchange();
 $('finishQuality').onchange();
 $('drop').title=value==='hull'?'Вид спереди':'Исходное фото';
 $('make').lastChild.textContent=value==='hull'?'Собрать по ракурсам':value==='novel'?'Создать по одному фото':value==='sr'?'Построить по фото':value==='ai'?'Создать по тексту':'Создать 3D';
 $('explain').textContent={
  novel:'Один предмет целиком. Три прохода TripoSR, карта глубины и проверка бокового ракурса. На CPU это может занять несколько минут.',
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
$('photo').onchange=async e=>{image=null;$('photoShow').hidden=true;$('photonote').textContent='Выбрать PNG, WebP или JPEG';try{image=await readImage(e.target.files[0]);$('photoShow').src=sized(image,248).toDataURL();$('photoShow').hidden=false;$('photonote').textContent='Заменить изображение';qualityStatus()}catch(err){fail(err)}};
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
  show(await readGLB(file),file.name.slice(0,45),'GLB · локальный импорт',true);reveal();return
 }
 const data=JSON.parse(await file.text());show(await loadData(data),'Импорт','Файл Forma',data.format==='forma/2');reveal();
}catch(err){fail(err)}finally{e.target.value=''}};
$('headexport').onclick=()=>{$('export').scrollIntoView({behavior:'smooth'});$('format').focus()};
$('format').onchange=()=>{$('formatNote').textContent={gltf:'JSON с данными внутри файла. Для повторного открытия в Forma выберите GLB.', '3mf':'Геометрия без цвета. Высота 0,2 м даст 200 мм. Проверьте размеры и замкнутость в слайсере.',unity:'В архиве геометрия и цвет. Нормали PNG можно сохранить в настройках материала.',glb:'Модель с материалами и цветами. Для Unity нужен импортёр glTF.',obj:'OBJ сохраняет цвет и геометрию. Для карты нормалей выберите GLB.',stl:'Только геометрия. Перед печатью проверьте масштаб и целостность.',json:'Геометрия и материалы для повторного открытия в Forma.'}[$('format').value]};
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
async function poll(id){
 $('cancel').hidden=false;$('cancel').disabled=false;
 $('make').disabled=true;$('progress').hidden=false;job=id;
 try{
  while(job===id){
   const res=await fetch('api/jobs/'+id,{cache:'no-store'});
   if(!res.ok){try{sessionStorage.removeItem('formaTask')}catch{}throw Error('Нет сохранённой задачи')}
   const d=await res.json();
   if(d.state==='done'){
    const obj=await loadData(d.mesh);show(obj,d.mesh.steps?'Вариант '+d.mesh.seed:'Модель по фото',description(d.mesh));
    if(d.engine){
     $('lastRun').hidden=false;$('lastRun').classList.toggle('warn',!!d.fallback);
     $('zBox').hidden=!d.mesh.novel;
     setReport(d.mesh.novel,captureViews);
     const extra=[],points=d.mesh.novel?2*d.mesh.grid**3+d.mesh.novel.sideGrid**3:d.mesh.grid**3*(d.mesh.passes||1);
     if(d.mesh.novel){
       const v=d.mesh.novel;
       if(v.upscaled)extra.push('Увеличено до '+v.inputSize.join(' × '));
       if(v.delight)extra.push('Выравнивание света');
       if(v.faceBudget)extra.push('До '+Math.round(v.faceBudget/1000)+' тыс. треугольников');
     }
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
$('make').onclick=async()=>{
 try{
  $('alert').textContent='';
  const m=$('method').value;
  if(mode==='photo'&&!image)throw Error('Сначала выберите изображение');
  if(['ai','sr','hull','novel'].includes(m)){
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
   if(recoveryActive()&&body.cutout&&$('openings').checked)body.openings=true;
   if(m==='sr'&&$('recover').checked)body.recover=true;
   if(m==='novel')Object.assign(body,{novel:$('profile').value,faceBudget:Number($('faceBudget').value),
        upscale:$('upscale').checked,delight:$('delight').checked});
   if(m==='novel'||m==='sr'||['volume','neural'].includes(body.fusion)){
     body.engine=recoveryActive()?'triposr':$('engine').value;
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
   await poll(data.id);return;
  }
  if(mode==='text')quick($('prompt').value.trim());
  else show(imageForm(image,m),m==='relief'?'Рельеф':'Профиль','По изображению · геометрия');
  reveal();
 }catch(err){fail(err)}finally{if(!job)$('make').disabled=false}
};
quick(forms[0][2]);setMode('text');
for(const [name,payload] of Object.entries(window.FORMA_SAMPLES||{})){
 $('samples').hidden=false;const b=document.createElement('button');b.textContent=name;
 b.onclick=async()=>{try{const d=JSON.parse(strFromU8(unzlibSync(Uint8Array.from(atob(payload),c=>c.charCodeAt(0)))));show(await loadData(d),name,description(d));
   if(d.source.includes('text')||d.source.includes('текст')){
    setMode('text');
    $('prompt').value=name.includes('Гриб')?'a red mushroom with white spots and a white stem':'a detailed three dimensional model of a bright orange retro robot with a big round blue visor';
    if(online){$('method').value='ai';$('steps').value=d.steps;$('seed').value=d.seed;$('resolution').value=d.grid;explain()}
   }
   if(d.source.includes('TripoSR')){
    setMode('photo');
    if(photoReady)$('photoGrid').value=d.grid;
    if(window.SR_INPUT){
     const i=new Image();i.src='data:image/png;base64,'+window.SR_INPUT;await i.decode();image=i;$('photoShow').src=i.src;$('photoShow').hidden=false;$('photonote').textContent='Заменить изображение';
    }
   }
   $('finishQuality').value=String(d.atlas?.size||0);$('finishQuality').onchange();
   $('toast').hidden=true;document.querySelector('aside').scrollTop=0;reveal()}catch(e){fail(e)}};
 $('aiExamples').append(b)
}
if(/^https?:$/.test(location.protocol)){
 fetch('api/ping',{cache:'no-store'}).then(r=>r.json()).then(d=>{
   if(!d.offline)return;
   localEngine=true;initUV(()=>root);$('uvOpen').hidden=false;online=!!d.text;photoReady=!!d.photo;visionReady=photoReady&&!!d.vision;
   $('status').textContent=online&&photoReady?'ИИ на устройстве':'Проверьте файлы';
   $('status').classList.toggle('online',online&&photoReady);
   $('advice').textContent=online&&photoReady?'Фото и текст обрабатываются на этом компьютере. Для сохранения модели используйте экспорт.':
    'Не хватает файлов '+[!online?'Shap-E':'',!photoReady?'TripoSR':''].filter(Boolean).join(' и ')+'. Распакуйте весь архив вместе с engine/models.';
   if(photoReady)$('fusion').value='volume';
   setMode(mode);rescan();
   try{
    const id=sessionStorage.getItem('formaTask');
    if(id&&/^[0-9a-f]{32}$/.test(id))poll(id);
   }catch{}
 }).catch(()=>{});
}
