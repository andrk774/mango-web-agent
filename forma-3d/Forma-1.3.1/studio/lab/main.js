import {installCheck} from './check.js';
import * as T from 'three';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {TransformControls} from 'three/examples/jsm/controls/TransformControls.js';
import {V,robot,types,size,entry,importFile,convert,groupOf,exportData} from './geometry.js';
import {clone,save,load,validate,csv} from './project.js';
import {simulate} from './physics.js';
import {artex} from './artex.js';
import {board,sample} from './kicad.js';
import {instrument} from './bench.js';
import extras from './extras.html';
import {recovery} from './storage.js';
import {identity,tracking,collider,measurement,sequence,checkOrder,shot,purchase,stringifyCSV} from './workshop.js';
import {byVolume} from './maths.js';
import html from './lab.html';
import css from './lab.css';
const rad=Math.PI/180,fmt=x=>+x.toFixed(3);
function download(data,name){
 const a=document.createElement('a');
 a.download=name;a.href=URL.createObjectURL(data instanceof Blob?data:new Blob([data]));a.click();
 setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
export function installRobotics(button,current,receive){
 let host;
 function open(){
  current();
  if(!host){
   host=document.createElement('div');host.id='robotLab';document.body.append(host);
   try{mount(host,current,receive)}catch(e){host.remove();host=null;console.error(e);alert('Для Robotics Lab нужен WebGL 2. '+e.message);return}
  }
  host.hidden=false
 }
 button.onclick=open;
 if(!window.FORMA_CHARACTER_START&&!['#character','#studio'].includes(location.hash))open()
}
function mount(host,current,receive){
 const root=host.attachShadow({mode:'open'});root.innerHTML='<style>'+css+'</style>'+html+extras;
 const $=id=>root.getElementById(id),on=(id,fn)=>$(id).onclick=fn;
 const ui=$('benchUI').content;
 $('editor').prepend(ui.querySelector('#benchLeft'));$('editor').append(ui.querySelector('#benchRight'));$('view').append(ui.querySelector('#transport'));
 let timeout;
 function notice(s){$('toast').textContent=s;$('toast').hidden=false;clearTimeout(timeout);timeout=setTimeout(()=>$('toast').hidden=true,4300)}
 function guard(fn){return async(...args)=>{try{await fn(...args)}catch(e){notice(e.message||'Не удалось выполнить действие.')}}}
 const scene=new T.Scene();let camera=new T.PerspectiveCamera(32,1,.1,30000),renderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});
 renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
 const canvas=renderer.domElement,port=$('viewport');port.append(canvas);
 let ortho=false,changed=()=>{},measure=measurement(scene,$),collisions=collider(scene),recorder,order=[],stage=-1,pricing;
 const controls=new OrbitControls(camera,canvas),gizmo=new TransformControls(camera,canvas);
 gizmo.setSize(.7);scene.add(gizmo.getHelper());
 const grid=new T.GridHelper(2000,80,0x7d8c9e,0xa7b4c5);grid.material.transparent=true;grid.material.opacity=.34;scene.add(grid);
 const plane=new T.Mesh(new T.PlaneGeometry(5000,5000),new T.ShadowMaterial({opacity:.15}));plane.rotation.x=-Math.PI/2;plane.position.y=-.5;plane.receiveShadow=true;scene.add(plane);
 const lamp=(pos,i)=>{const l=new T.DirectionalLight(0xffffff,i);l.position.set(...pos);scene.add(l);return l};
 const key=lamp([300,640,390],2.15);key.castShadow=true;key.shadow.mapSize.set(1536,1536);key.shadow.bias=-.00045;
 scene.add(key.target);lamp([-240,210,-270],1.5);scene.add(new T.HemisphereLight(0xffffff,0xc5d5ea,1.82));
 const outline=new T.Box3Helper(new T.Box3(),0xff7f32);scene.add(outline);
 let parts=robot(),index=4,meshes=[],undo=[],redo=[],mode='select',wire=false,dirty=true;
 let sim=null,playing=false,split=0,target=null,last=0,init=true,tab='model',drag=null;
 const busy=()=>!!(stage>=0||tab==='bench'||sim||split||target!==null);
 function resize(){
  const w=port.clientWidth,h=port.clientHeight;if(!w||!h)return;
  const changed=Math.abs(camera.aspect-w/h)>.05;renderer.setSize(w,h,false);camera.aspect=w/h;if(ortho){camera.right=camera.top*camera.aspect;camera.left=-camera.right}camera.updateProjectionMatrix();if(init||changed){fit();init=false}dirty=true
 }
 new ResizeObserver(resize).observe(port);
 controls.addEventListener('change',()=>dirty=true);
 gizmo.addEventListener('change',()=>dirty=true);
 const bounds=()=>{
  const b=new T.Box3();for(const m of (tab==="bench"?bench.meshes:meshes))if(m.visible)b.expandByObject(m,true);
  return b.isEmpty()?new T.Box3(V(-150,0,-100),V(150,250,100)):b
 };
 let centre=V(),radius=200;
 function fit(){
  const b=bounds(),c=b.getCenter(V()),s=b.getSize(V()),r=Math.max(.2,s.length()/2);
  const dir=[V(.54,.36,1),V(0,0,1),V(0,1,.0001),V(1,0,0)][$('camera').selectedIndex].normalize();
  const dist=Math.max(s.y+Math.abs(dir.y)*(s.z+s.x*.5),(s.x+s.z*Math.abs(dir.x))/camera.aspect,s.z*.8,r*.75)*(tab==='bench'?.74:.66)/Math.tan(rad*16);
  if(ortho){
   const half=dist*Math.tan(rad*16);camera.left=-half*camera.aspect;camera.right=half*camera.aspect;camera.bottom=-half;camera.top=half;camera.zoom=1
  }
  camera.near=Math.max(.0001,dist/10000);camera.far=dist*1000;
  camera.position.copy(c).addScaledVector(dir,dist);
  controls.target.copy(c);camera.updateProjectionMatrix();controls.update();
  key.position.copy(c).addScaledVector(V(2,4,3),r);key.target.position.copy(c);
  Object.assign(key.shadow.camera,{left:-2*r,right:2*r,bottom:-2*r,top:2*r,near:r*.01,far:r*12});key.shadow.camera.updateProjectionMatrix();
  const scale=Math.pow(10,Math.round(Math.log10(r/230)));grid.scale.setScalar(scale);plane.scale.setScalar(scale);
  grid.position.set(Math.round(c.x/(25*scale))*25*scale,0,Math.round(c.z/(25*scale))*25*scale);plane.position.copy(grid.position);plane.position.y=-scale*.1;
  dirty=true
 }
 function draw(){
  if(host.hidden||tab!=='model'&&tab!=='bench')return;
  const m=meshes[index];outline.visible=!!m?.visible&&!busy()&&mode==='select'&&mark;
  if(outline.visible)outline.box.setFromObject(m);
  collisions.sync(meshes,tab==="model");renderer.render(scene,camera);dirty=false
 }
 let mark=false;
 function frame(t){
  requestAnimationFrame(frame);const dt=Math.min(.05,(t-last)*.001);last=t;
  if(host.hidden||(tab!=='model'&&tab!=='bench')||document.hidden)return;
  if(tab==='bench')bench.tick(dt);
  if(target!==null){
   split+=Math.sign(target-split)*Math.min(Math.abs(target-split),dt*.92);
   if(split===target){target=null;pose();fit()}
   pose();syncMotion()
  }
  if(playing)tick(dt);
  if(dirty)draw()
 }
 function pose(){
  meshes.forEach((m,i)=>{
   const p=parts[i],s=size(p.geo);
   m.scale.set(...p.dims.map((d,j)=>s.getComponent(j)?d/s.getComponent(j):1));
   m.position.fromArray(p.pos);m.rotation.set(...p.rot.map(v=>v*rad));
   if(split){
    const d=m.position.clone().sub(centre);if(!d.length())d.y=1;
    m.position.addScaledVector(d.normalize(),radius*split*(.45+.38*(i%4)));
    m.position.y+=radius*split*1.2
   }
  });dirty=true
 }
 function rebuild(refit=false){
  identity(parts);measure.stop();collisions.refresh(parts);changed();
  gizmo.detach();
  for(const m of meshes){scene.remove(m);m.material.dispose();m.geometry.dispose()}
  meshes=parts.map(p=>{
   const m=new T.Mesh(p.geo,new T.MeshStandardMaterial({color:p.color,roughness:.54,metalness:.18,wireframe:wire,side:T.DoubleSide}));
   m.visible=!p.hidden;m.name=p.name;m.userData.cadId=p.uid;m.castShadow=m.receiveShadow=true;scene.add(m);return m
  });
  pose();const b=bounds();centre=b.getCenter(V());radius=Math.max(.1,b.getSize(V()).length()/2);
  if(refit)fit();
  index=Math.min(parts.length-1,Math.max(0,index));refresh()
 }
 function history(a,state){a.push(state);if(a.length>28)a.shift()}
 const snapshot=()=>({parts:clone(parts),index});
 function commit(fn,refit=false){
  if(busy()){notice('Верните сборку кнопкой «Сброс».');return}
  const prev=snapshot();
  try{fn();validate(parts)}catch(e){parts=prev.parts;index=prev.index;notice(e.message);refresh();return}
  history(undo,prev);redo=[];rebuild(refit)
 }
 function travel(a,b){
  if(!a.length||busy())return;
  history(b,snapshot());({parts,index}=a.pop());rebuild(true)
 }
 function select(i){index=i;mark=true;refresh()}
 function tree(){
  const s=$('filter').value.trim().toLowerCase();$('tree').replaceChildren();
  parts.forEach((p,i)=>{
   if(!p.name.toLowerCase().includes(s))return;
   const b=document.createElement('button'),swatch=document.createElement('b'),name=document.createElement('span'),tag=document.createElement('small');
   swatch.style.background=p.color;name.textContent=p.name;tag.textContent=p.hidden?'○':p.anchor?'⚓':p.joint==='hinge'?'◉':(i+1).toString().padStart(2,'0');
   b.title=p.name;if(i===index)b.className='active';b.append(swatch,name,tag);b.onclick=()=>select(i);$('tree').append(b)
  })
 }
 $('filter').oninput=tree;
 function triple(id,title){
  const caption=document.createElement('h3'),row=document.createElement('div');caption.textContent=title;row.className='row';
  for(let j=0;j<3;j++){
   const l=document.createElement('label'),v=document.createElement('input');v.type='number';v.step='any';v.id=id+j;l.textContent='XYZ'[j];l.append(v);row.append(l);
   v.onchange=()=>commit(()=>{
    if(!v.value||id==='dims'&&+v.value<=0)throw Error('Проверьте число.');
    parts[index][id][j]=+v.value
   })
  }
  $(id==='pivot'?'hinge':'coords').append(caption,row)
 }
 triple('pos','Положение · мм');triple('rot','Поворот · °');triple('dims','Размер · мм');triple('pivot','Центр шарнира · мм');
 for(const k of ['name','mass','color','anchor','parent','joint','axis']){
  $(k).onchange=()=>commit(()=>{
   const p=parts[index],v=$(k).value;
   if(k==='mass')p.massEdited=true;
   if(k==='parent'){
    p.parent=+v;p.joint=p.parent<0?'free':'lock';p.pivot=p.pos.slice()
   }else p[k]=k==='mass'?+v:k==='anchor'?$(k).checked:k==='name'?v.trim()||'Деталь':v
  })
 }
 function fields(){
  const p=parts[index];$('fields').hidden=!p;$('empty').hidden=!!p;$('partId').textContent=p?'№ '+(index+1):'—';if(!p)return;
  $('hint').textContent=(p.massEdited?'Масса задана вручную. ':'Масса условная. ')+'Материал условный. Размеры в мм.';
  $('parent').replaceChildren(new Option('Без соединения','-1'));
  parts.forEach((a,i)=>{
   for(let j=i;j>=0;j=parts[j].parent)if(j===index)return;
   $('parent').add(new Option((i+1)+' · '+a.name,''+i))
  });
  for(const k of ['name','mass','color','parent','joint','axis'])$(k).value=p[k];
  $('anchor').checked=p.anchor;$('connected').hidden=p.parent<0;$('hinge').hidden=$('axis').hidden=p.joint!=='hinge';
  for(const k of ['pos','rot','dims','pivot'])p[k].forEach((x,i)=>{$(k+i).value=fmt(x);$(k+i).disabled=k==='dims'&&size(p.geo).getComponent(i)===0});
  $('hide').textContent=p.hidden?'Показать':'Скрыть'
 }
 function syncMotion(){
  const stop=busy();
  $('state').textContent=sim?playing?'СИМУЛЯЦИЯ':'ПАУЗА':stop?'РАЗБОРКА':'КОНСТРУКТОР';
  $('undo').disabled=stop||!undo.length;$('redo').disabled=stop||!redo.length;
  $('play').textContent=playing?'Ⅱ Пауза':'▶ Пуск';$('fields').disabled=stop;
  $('gravity').disabled=!!sim;$('step').disabled=playing;$('push').disabled=!!parts[index]?.anchor||index<0;
  $('explode').value=split*100;$('spread').textContent=split>.001?'Собрать':'Разобрать';
  for(const id of ['import','add','open','clear','demo','translate','rotate'])$(id).disabled=stop;
  if(!stop&&mode!=='select'&&meshes[index]?.visible)gizmo.attach(meshes[index]);else gizmo.detach();
  dirty=true
 }
 function refresh(){
  tree();fields();syncMotion();
  $('count').textContent=parts.length;
  $('total').textContent=parts.length+' дет.  ·  '+fmt(parts.reduce((s,p)=>s+p.mass,0)/1000)+' кг';
  if(!busy())$('measures').textContent=parts.length&&meshes.some(m=>m.visible)?bounds().getSize(V()).toArray().map(Math.round).join(' × ')+' мм':''
 }
 for(const k of ['select','translate','rotate'])on(k,()=>{
  mode=k;if(k!=='select')gizmo.setMode(k);
  for(const id of ['select','translate','rotate'])$(id).classList.toggle('active',k===id);
  syncMotion()
 });
 gizmo.addEventListener('dragging-changed',e=>{controls.enabled=!e.value});
 gizmo.addEventListener('mouseDown',()=>drag=snapshot());
 gizmo.addEventListener('objectChange',()=>{
  const m=meshes[index],p=parts[index];p.pos=m.position.toArray();p.rot=m.rotation.toArray().slice(0,3).map(n=>n/rad);
  fields();dirty=true
 });
 gizmo.addEventListener('mouseUp',()=>{
  if(!drag)return;
  const saved=drag;drag=null;
  try{validate(parts);history(undo,saved);redo=[]}catch(e){parts=saved.parts;notice(e.message)}
  rebuild()
 });
 let pick;
 canvas.addEventListener('pointerdown',e=>{pick=gizmo.dragging||e.button!==0?null:[e.clientX,e.clientY]});
 canvas.addEventListener('pointerup',e=>{
  if(tab==="bench"||!pick||Math.hypot(e.clientX-pick[0],e.clientY-pick[1])>4)return;
  const b=canvas.getBoundingClientRect(),ray=new T.Raycaster();
  ray.setFromCamera(new T.Vector2((e.clientX-b.left)/b.width*2-1,1-(e.clientY-b.top)/b.height*2),camera);
  const hit=ray.intersectObjects(meshes.filter(m=>m.visible),false)[0];
  if(hit&&measure.pick(hit)){dirty=true;return}if(hit)select(meshes.indexOf(hit.object));else{mark=false;dirty=true}
 });
 on('undo',()=>travel(undo,redo));on('redo',()=>travel(redo,undo));
 on('fit',fit);$('camera').onchange=fit;
 on('wire',()=>{wire=!wire;meshes.forEach(m=>m.material.wireframe=wire);$('wire').classList.toggle('active',wire);dirty=true});
 on('hide',()=>commit(()=>parts[index].hidden=!parts[index].hidden));
 on('remove',()=>commit(()=>{
  parts.splice(index,1);
  for(const p of parts){if(p.parent===index){p.parent=-1;p.joint='free'}else if(p.parent>index)p.parent--}
 }));
 on('copy',()=>commit(()=>{
  const p=clone([parts[index]])[0];p.uid=p.role='';p.pos[0]+=p.dims[0]+5;p.name=p.name.slice(0,68)+' +';p.hidden=false;p.parent=-1;p.joint='free';
  index=parts.push(p)-1
 },true));
 on('demo',()=>commit(()=>{parts=robot();index=4;mark=false;$('filter').value=''},true));
 on('clear',()=>commit(()=>{parts=[];index=-1;$('filter').value=''},true));
 function add(list){
  commit(()=>{index=parts.length;parts.push(...list);mark=false;$('filter').value=''},true)
 }
 const button=(container,label,fn)=>{
  const b=document.createElement('button');b.textContent=label;b.onclick=fn;$(container).append(b)
 };
 for(const [k,v] of Object.entries(types))button('catalog',v,()=>{
  const p=entry(k,v,[0,0,0]);p.pos=[parts.length?bounds().max.x+p.dims[0]/2+10:0,p.dims[1]/2+10,0];
  $('library').close();add([p])
 });
 on('from',guard(()=>{
  $('library').close();const m=current();if(!m)throw Error('Сначала откройте модель в Forma.');
  add(convert(m,1000,'Forma'))
 }));
 on('send',guard(()=>{
  $('out').close();receive(groupOf(meshes,.001));close()
 }));
 for(const [trigger,dialog] of [['add','library'],['exports','out'],['help','info'],['advanced','workshop'],['none','experiment'],['none','storage']]){
  const d=$(dialog),b=document.createElement('button');b.textContent='×';b.ariaLabel='Закрыть';b.onclick=()=>d.close();d.querySelector('h2').append(b);
  if(trigger!=='none')on(trigger,()=>d.showModal())
 }
 for(const kind of ['glb','obj','stl','csv','png'])button('formats',kind==='csv'?'Ведомость CSV':kind.toUpperCase(),guard(async()=>{
  $('out').close();playing=false;syncMotion();
  const name='Mango-Assembly.'+kind;
  if(kind==='png'){
   const old=mark;mark=false;gizmo.detach();draw();canvas.toBlob(blob=>blob&&download(blob,name));mark=old;syncMotion()
  }else download(kind==='csv'?csv(parts):await exportData(meshes,kind),name)
 }));
 on('save',guard(()=>{if(tab==='bench'){bench.save();return}const s=save(parts);if(s.length>180*1024**2)throw Error('Файл превышает 180 МиБ. Уменьшите сборку.');download(s,'Mango.lab.json');notice('Сохранена исходная поза сборки')}));
 for(const [id,input] of [['open','json'],['import','models'],['read','docs'],['chooseSheet','kicad']])on(id,()=>$(input).click());
 $('json').onchange=guard(async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;if(f.size>180*1024**2)throw Error('Проект больше 180 МиБ.');
  const text=await f.text();if(JSON.parse(text)?.format==='MangoBench1'){bench.load(text);if(tab!=='bench')switchTab('bench');changed();fit();return}const list=load(text);if(tab==='bench')switchTab('model');commit(()=>{parts=list;index=0;$('filter').value=''},true)
 });
 async function files(list){
  const batch=[];
  for(const f of list){notice('Импорт · '+f.name);batch.push(...await importFile(f));validate(batch)}
  $('toast').hidden=true;add(batch)
 }
 $('models').onchange=guard(e=>{const list=[...e.target.files];e.target.value='';return files(list)});
 port.ondragover=e=>e.preventDefault();port.ondrop=guard(e=>{e.preventDefault();if(!busy())return files([...e.dataTransfer.files])});
 function reset(){stage=-1;$('sequenceBar').hidden=true;meshes.forEach((m,i)=>m.visible=!parts[i].hidden&&tab!=='bench');
  const restoreView=split>0;sim=null;target=null;playing=false;split=0;pose();if(restoreView)fit();$('time').textContent='0,00 с';syncMotion()
 }
 function start(){
  if(!parts.length)throw Error('Добавьте детали.');
  if(!sim){reset();recorder=tracking(parts,meshes);sim=simulate(parts,meshes,+$('gravity').value);syncMotion()}
 }
 function tick(delta){
  try{const seconds=sim.step(delta);recorder.log(seconds);$('time').textContent=seconds.toFixed(2)+' с';dirty=true}catch(e){reset();notice(e.message)}
 }
 on('play',guard(()=>{start();playing=!playing;syncMotion()}));
 on('step',guard(()=>{start();tick(1/60)}));
 on('push',guard(()=>{start();sim.push(index);playing=true;syncMotion()}));
 on('reset',reset);
 $('explode').oninput=e=>{const v=e.target.value/100;reset();split=v;pose();syncMotion()};
 on('spread',()=>{if(sim)reset();target=split>0?0:1;syncMotion()});
 const sheet=board($,notice);
 $('kicad').onchange=guard(async e=>{
  const list=[...e.target.files];e.target.value='';if(!list.length)return;
  if(list.length>80||list.some(f=>f.size>18*1024**2)||list.reduce((n,f)=>n+f.size,0)>64*1024**2)throw Error('Лимит KiCad — до 80 файлов, 18 МиБ на файл, 64 МиБ всего.');
  sheet.batch(await Promise.all(list.map(async f=>[f.name,await f.text()])))
 });
 function summary(){
  const issues=[],count=f=>parts.filter(f).length;
  const anchors=count(p=>p.anchor),unbound=count(p=>!p.anchor&&p.parent<0);
  if(!parts.length)return 'Сборка пуста. Откройте проект или добавьте деталь.';
  if(!anchors)issues.push('Нет неподвижной опоры. Проверьте, нужен ли режим свободного падения.');
  if(unbound)issues.push('Независимых подвижных тел — '+unbound+'. Для общей сборки задайте родителя.');
  if(parts.some(p=>p.dims.some(x=>x<.1)))issues.push('Есть поверхности тоньше 0,1 мм. Их коллайдеры утолщены.');
  if(parts.some(p=>p.anchor&&p.parent>=0))issues.push('Проверьте закреплённые дочерние звенья. Они ограничивают движение цепи.');
  if(count(p=>p.hidden))issues.push('Скрытые детали участвуют в физике, но исключены из экспорта геометрии.');
  if(new Set(parts.map(p=>p.name)).size<parts.length)issues.push('Повторяются имена. Используйте номера в ведомости.');
  const low=parts.filter(p=>{
   const m=new T.Mesh(p.geo,meshes[0].material);m.rotation.set(...p.rot.map(v=>v*rad));m.scale.copy(meshes[parts.indexOf(p)].scale);m.position.fromArray(p.pos);
   return new T.Box3().setFromObject(m).min.y<-.1
  });
  if(low.length)issues.push('Ниже пола по габаритам — '+low.slice(0,6).map(p=>p.name).join(', ')+'.');
  return ['ПРОВЕРКА СБОРКИ', $('total').textContent,'Опор — '+anchors+' · Шарниров — '+count(p=>p.joint==='hinge')+' · Жёстких связей — '+count(p=>p.joint==='lock'),'','Исходная поза',...issues.map(s=>'• '+s),...(!issues.length?['Замечаний по базовым правилам нет.']:[]),'','Проверьте массы вручную. Прочность, электрика и безопасность реального устройства здесь не оцениваются.'].join('\n')
 }
 artex($,summary,notice);
 const bench=instrument($,scene,p=>{
  const m=new T.Mesh(p.geo,new T.MeshStandardMaterial({color:p.color,metalness:.23,roughness:.5}));
  m.position.fromArray(p.pos);m.castShadow=m.receiveShadow=true;scene.add(m);return m
 },list=>{
  switchTab('model');reset();commit(()=>{parts=list;index=0;mark=false;$('filter').value=''},true);notice('Стенд в конструкторе · '+list.length+' деталей')
 },download,()=>dirty=true);
 installCheck($,root,bench,download,'3D');
 let circuitReady=false;
 function switchTab(t){
  measure.stop();if(stage>=0)reset();const wasBench=tab==='bench',isBench=t==='bench';
  if(wasBench){bench.close();meshes.forEach((m,i)=>m.visible=!parts[i].hidden)}
  tab=t;playing=false;
  if(isBench){
   reset();meshes.forEach(m=>m.visible=false);bench.open();$('camera').selectedIndex=0;
   $('state').textContent='СТЕНД M05';$('measures').textContent='Механика и оптика';
   $('total').textContent='5 проектов'
  }
  $('benchTab').classList.toggle('active',isBench);
  $('editor').classList.toggle('bench',isBench);
  for(const a of ['left','right','benchLeft','benchRight'])$(a).classList.remove('show');
  $('exports').hidden=isBench;
  $('partsTab').textContent=isBench?'Параметры':'Детали';$('settingsTab').textContent=isBench?'Измерения':'Свойства';
  if(!isBench)refresh();
  for(const [id,k] of [['editor','model'],['circuit','circuit'],['ai','ai']]){
   $(id).hidden=k!==t&&!(isBench&&id==='editor');$(k+'Tab').classList.toggle('active',k===t)
  }
  if(t==='circuit'&&!circuitReady){sheet(sample,'Пример');circuitReady=true}
  if(t==='ai'&&!$('answers').textContent)$('review').click();
  if(t==='model'||isBench){resize();if(isBench||wasBench)fit()}
 }
 for(const t of ['model','bench','circuit','ai'])on(t+'Tab',()=>switchTab(t));
 on('audit',()=>{switchTab('ai');$('review').click()});
 for(const [btn,panel,other] of [['partsTab','left','right'],['settingsTab','right','left']]){
  on(btn,()=>{if(tab==='bench'){
   const side=panel==='left';$(side?'benchRight':'benchLeft').classList.remove('show');$(side?'benchLeft':'benchRight').classList.toggle('show');return
  }if(tab!=='model')switchTab('model');$(other).classList.remove('show');$(panel).classList.toggle('show')})
 }
 port.addEventListener('pointerdown',()=>{for(const id of ['left','right','benchLeft','benchRight'])$(id).classList.remove('show')});
  function projection(v){
  if(ortho===v)return;
  ortho=v;const old=camera;
  camera=v?new T.OrthographicCamera(-1,1,1,-1,.01,50000):new T.PerspectiveCamera(32,1,.1,30000);
  camera.aspect=old.aspect;controls.object=camera;gizmo.camera=camera;fit();
  $('ortho').textContent=v?'Перспектива':'Ортография'
 }
 const report=s=>$('workshopMsg').textContent=s;
 on('ortho',()=>{projection(!ortho);$('workshop').close()});
 on('scaleShot',()=>{
  projection(true);const old=mark;mark=false;gizmo.detach();draw();shot(canvas,camera,download);mark=old;syncMotion();report('Снимок в ортографической проекции с линейкой в мм')
 });
 on('ruler',()=>{$('select').click();playing=false;syncMotion();measure.begin();$('workshop').close()});
 on('rulerOff',()=>{measure.stop();dirty=true});
 on('collision',()=>{const visible=collisions.toggle(parts);$('collision').textContent=visible?'Скрыть контуры':'Коллайдеры';dirty=true;$('workshop').close()});
 on('filterVol',()=>{
  try{
   const keep=new Set(byVolume(parts,+$('volume').value));
   if(busy())return report('Нажмите «Сброс» перед отбором.');
   commit(()=>parts.forEach(p=>p.hidden=!keep.has(p)),true);report('Видимых деталей — '+keep.size)
  }catch(e){report(e.message)}
 });
 function showStage(n){
  stage=Math.max(0,Math.min(order.length,n));const off=new Set(order.slice(0,stage));
  meshes.forEach((m,i)=>m.visible=!off.has(i)&&!parts[i].hidden);
  $('sequenceBar').hidden=false;$('orderText').textContent=stage+' / '+order.length+' · '+(stage?parts[order[stage-1]].name:'Начало');
  syncMotion();$('state').textContent='ПО ШАГАМ'
 }
 on('sequence',()=>{$('order').value=sequence(parts).map(x=>x+1).join(' ')});
 on('applyOrder',()=>{
  const ids=$('order').value.trim().split(/\s+/).map(x=>+x-1);
  if(!checkOrder(parts,ids))return report('Укажите каждую деталь один раз, дочерние до родительских.');
  reset();order=ids;showStage(0);$('workshop').close()
 });
 on('prevStep',()=>showStage(stage-1));on('nextStep',()=>showStage(stage+1));on('endSteps',reset);
 on('hinges',()=>recorder?.rows.length>1?download(stringifyCSV(recorder.rows),'Angles.csv'):report('Запустите физику сборки с шарниром.'));
 on('toBench',()=>{
  try{bench.link(parts,index);$('workshop').close();switchTab('bench')}catch(e){report(e.message)}
 });
 on('cost',()=>$('costFile').click());
 on('exampleCSV',()=>download('\ufeffid;category;qty;currency;date;price;included_in;status\nA;Стол;3;RUB;2026-04-14;34.50;;\nB;Стол;1;RUB;2026-04-14;;A;\nC;Диск;1;USD;2026-04-14;;;quote\n','Prices.csv'));
 $('costFile').onchange=async e=>{
  try{const f=e.target.files[0];e.target.value='';if(!f)return;if(f.size>2e6)throw Error('До 2 МБ');pricing=purchase(await f.text());$('totals').textContent=pricing.text;report('Строк принято — '+pricing.items.length)}
  catch(e){report(e.message)}
 };
 on('manifest',()=>{
  const model={software:'Mango Forma 1.3.1',measurement:'current visible geometry',axis:'Y up',unit:'mm',exports:{obj:'mm',stl:'mm assumed',glb:'m'},dimensions:meshes.some(m=>m.visible)?bounds().getSize(V()).toArray():null,
    userPrices:pricing?.items,parts:parts.map((p,i)=>({id:p.uid,parent:p.parent<0?null:parts[p.parent].uid,name:p.name,source:p.type==='mesh'?'import':'model',sourceBounds:size(p.geo).toArray(),designBounds:p.dims,displayed:meshes[i].visible,material:'assumed',grams:p.mass,massSource:p.massEdited?'user':'assumed'}))};
  download(JSON.stringify(model,null,2),'Assembly.json')
 });
 changed=recovery($,root,()=>({assembly:save(parts),bench:bench.snapshot(),tab}),data=>{
  const list=load(data.assembly);bench.load(data.bench);reset();switchTab('model');
  commit(()=>{parts=list;index=0},true);if(data.tab==='bench')switchTab('bench')
 });

 function close(){playing=false;syncMotion();host.hidden=true}
 on('back',close);rebuild();resize();if(!location.hash||location.hash==='#bench')switchTab('bench');requestAnimationFrame(frame)
}
