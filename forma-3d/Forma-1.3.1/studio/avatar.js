import * as T from 'three';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {forge,disposeAvatar,motions,duration} from './avatar-forge.js';
import {sections,recipes,project,pack,unpack,bake,exportCharacter,pattern} from './avatar-project.js';
const key='forma.character.v1';
const btn=(id,s)=>`<button type="button" id="av-${id}">${s}</button>`;
const opts=(o,v)=>Object.entries(o).map(([id,name])=>`<option value="${id}" ${v===id?'selected':''}>${name}</option>`).join('');
const layout=`<div class="avTop">
 <strong><i>F</i> Forma <em>/</em> Персонажи</strong>
 <input id="av-name" aria-label="Имя проекта" maxlength="46">
 <div>${btn('undo','↶')}${btn('redo','↷')}${btn('load','Открыть')}${btn('save','Сохранить')}${btn('back','В студию ×')}</div>
 <input type="file" id="av-file" accept=".json,.md" hidden></div>
 <div class="avMain">
 <div class="avScene">
  <div id="av-canvas"></div>
  <div class="avToolbar">${btn('fit','Весь рост')}${btn('head','Лицо')}${btn('side','Профиль')}${btn('rear','Сзади')}${btn('grid','Сетка')}${btn('bones','Скелет')}</div>
  <div id="av-stat"></div>
  <div class="avPlay">
   ${btn('play','▶')}<select id="av-motion" aria-label="Анимация">${opts(motions,'idle')}</select>
   <input type="range" id="av-frame" aria-label="Кадр" min="0" max="1000" value="0"><output id="av-time"></output>
   <select id="av-speed" aria-label="Скорость"><option value=".5">½×</option><option selected value="1">1×</option><option value="1.5">1,5×</option></select>
  </div>
 </div>
 <div class="avSidebar">
  <div class="avTabs">${Object.entries(sections).map(([k,[title]])=>`<button data-av-tab="${k}">${title}</button>`).join('')}</div>
  <div id="av-controls"></div>
  <div id="av-state" role="status"></div>
 </div></div>`;
export function mountLab(button,adopt,pause){
 const dlg=document.createElement('dialog');dlg.id='charLab';dlg.setAttribute('aria-label','Редактор персонажей');dlg.innerHTML=layout;
 document.body.append(dlg);
 const el=id=>dlg.querySelector('#av-'+id);
 const viewport=el('canvas'),scene=new T.Scene();
 const camera=new T.PerspectiveCamera(29,1,.01,70);
 let renderer,controls,actor,tab='body',clip='idle',time=0,playing=false,frameId,pointer=null,grid=false,bones=false,helper;
 let p=project(),history=[],future=[],selected=0,busy=false,stored=true,mode='fit',lastGood,queued=false,dirty=true;
 const state=text=>{el('state').textContent=text};
 const pick=q=>{p=q;el('name').value=p.name};
 try{const s=localStorage.getItem(key);if(s)pick(unpack(s))}catch{stored=false}
 el('name').value=p.name;lastGood=pack(p);
 function commit(){
  const s=pack(p);if(s===lastGood)return;
  history.push(lastGood);if(history.length>64)history.shift();lastGood=s;future=[];store();
 }
 function store(){
  try{localStorage.setItem(key,lastGood);stored=true}catch{stored=false}
  el('undo').disabled=!history.length;el('redo').disabled=!future.length;
  state(stored?'Черновик сохранён в браузере.':'Скачайте проект. Автосохранение недоступно.');
 }
 function undo(source,target){
  if(!source.length)return;target.push(lastGood);lastGood=source.pop();pick(unpack(lastGood));rebuild();panel();store();focus(mode);
 }
 function light(hex,power,pos){
  const a=new T.DirectionalLight(hex,power);a.position.set(...pos);scene.add(a);
 }
 function setup(){
  renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
  renderer.setPixelRatio(Math.min(1.65,window.devicePixelRatio));
  viewport.append(renderer.domElement);
  controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.addEventListener('change',()=>dirty=true);controls.minDistance=.19;controls.maxDistance=10;controls.maxPolarAngle=2.95;
  scene.add(new T.HemisphereLight(0xfffaf8,0xa8b4e1,1.65));
  light(0xffecd7,1.84,[4,6,4]);light(0xb4deff,1.1,[-4,2,2]);light(0xffc9aa,2.35,[-3,4,-3]);
  const c=document.createElement('canvas');c.width=c.height=256;
  const ctx=c.getContext('2d'),g=ctx.createRadialGradient(128,128,1,128,128,128);g.addColorStop(0,'rgba(5,6,9,.66)');g.addColorStop(1,'rgba(5,6,9,0)');ctx.fillStyle=g;ctx.fillRect(0,0,256,256);
  const shade=new T.Mesh(new T.PlaneGeometry(1.7,.72),new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true,depthWrite:false}));shade.rotation.x=-Math.PI/2;scene.add(shade);
  new ResizeObserver(()=>{if(dlg.open)resize()}).observe(viewport);
  viewport.onpointermove=e=>{
   const rect=viewport.getBoundingClientRect();
   dirty=true;pointer={x:1.45*((e.clientX-rect.left)/rect.width-.5),y:1.3*(.5-(e.clientY-rect.top)/rect.height)};
  };
  viewport.onpointerleave=()=>{pointer=null;dirty=true};
  viewport.onclick=e=>{
   if(tab!=='hair'||!pointer)return;
   const rect=viewport.getBoundingClientRect(),ray=new T.Raycaster();
   ray.setFromCamera({x:2*(e.clientX-rect.left)/rect.width-1,y:1-2*(e.clientY-rect.top)/rect.height},camera);
   const hit=ray.intersectObjects(actor.locks,false)[0];
   if(hit){selected=hit.object.userData.lock;panel();state('Выбрана прядь '+(selected+1))}
  };
 }
 function resize(){
  const w=viewport.clientWidth,h=viewport.clientHeight;
  if(!w||!h)return;
  camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h);dirty=true;
 }
 function focus(which){
  mode=which;const close=which==='head',h=p.height/100;
  const y=close?h-actor.lengths.head*.51:h*.5;
  const d=(close?actor.lengths.head*3.65:h*(viewport.clientHeight<480?2.78:2.51))*Math.max(1,(close?.93:.6)/camera.aspect);
  controls.target.set(0,y,0);camera.position.set(which==='side'?d:which==='fit'?.19*d:0,y+(close?.045:.05)*d,which==='side'?0:which==='rear'?-d:d);
  controls.update();
 }
 function overlay(){
  dirty=true;
  if(helper){scene.remove(helper);helper.geometry.dispose();helper.material.dispose();helper=null}
  if(bones){helper=new T.SkeletonHelper(actor.scene);helper.material.depthTest=false;helper.renderOrder=100;scene.add(helper)}
  actor.scene.traverse(o=>{if(o.isMesh)o.material.wireframe=grid});
  el('grid').setAttribute('aria-pressed',grid);el('bones').setAttribute('aria-pressed',bones);
 }
 function rebuild(){
  queued=false;
  const fresh=forge(p);
  if(actor){scene.remove(actor.scene);disposeAvatar(actor.scene)}
  actor=fresh;scene.add(actor.scene);overlay();actor.update(time,clip);
  el('stat').textContent=p.height+' см　·　'+Object.keys(actor.bones).length+' костей　·　'+actor.locks.length+' пряди';
 }
 function schedule(){
  if(!queued){queued=true;requestAnimationFrame(()=>{if(queued&&dlg.open)rebuild();else queued=false})}
 }
 function draw(){
  actor.update(time,clip);controls.update();renderer.render(scene,camera);return renderer.domElement;
 }
 let prev=0;
 function tick(t){
  if(!dlg.open)return;
  const dt=Math.min(.08,(t-prev)/1000);prev=t;
  if(playing)time=(time+dt*(+el('speed').value))%duration(clip);
  controls.update();
  if(actor.iris.userData.ready){dirty=true;actor.iris.userData.ready=false}
  if(!busy&&(playing||dirty||pointer&&p.gaze)){
   dirty=false;
   actor.blink(dt,pointer,!playing&&!pointer);
   if(p.cape&&playing)actor.fabric(dt);
   el('frame').value=time/duration(clip)*1000;el('time').textContent=time.toFixed(2)+' с';
   draw();
  }
  frameId=requestAnimationFrame(tick);
 }
 function toggle(v){
  dirty=true;playing=v;el('play').textContent=v?'Ⅱ':'▶';el('play').setAttribute('aria-label',v?'Пауза':'Воспроизвести');
 }
 function changeClip(k){
  clip=k;time=0;el('motion').value=k;toggle(k!=='rest');
 }
 el('play').onclick=()=>{if(clip==='rest')changeClip('idle');else toggle(!playing)};
 el('motion').onchange=e=>changeClip(e.target.value);
 el('frame').oninput=e=>{toggle(false);time=duration(clip)*e.target.value/1000};
 el('name').onchange=()=>{p.name=project({name:el('name').value.trim()||'Персонаж'}).name;el('name').value=p.name;commit()};
 for(const k of ['fit','head','side','rear'])el(k).onclick=()=>focus(k);
 el('grid').onclick=()=>{grid=!grid;overlay()};
 el('bones').onclick=()=>{bones=!bones;overlay()};
 el('undo').onclick=()=>undo(history,future);el('redo').onclick=()=>undo(future,history);
 el('undo').title='Отменить';el('redo').title='Вернуть';
 el('save').onclick=()=>perform('project');
 el('load').onclick=()=>el('file').click();
 el('file').onchange=async()=>{
  const file=el('file').files[0];if(!file)return;
  try{
   if(file.size>65536)throw Error('Проект больше 64 КиБ.');
   let text=await file.text();
   if(file.name.endsWith('.md'))text=text.split('```json\n').at(-1).split('\n```')[0];
   const next=unpack(text);pick(next);commit();rebuild();focus('fit');panel();state('Проект открыт.');
  }catch{state('Не удалось открыть проект. Нужен файл .character.json или заметка из Forma.')}
  finally{el('file').value=''}
 };
 function field([k,title,v,a,b],src=p){
  const value=src[k];let input;
  if(typeof v==='boolean')input=`<input type="checkbox" ${value?'checked':''}>`;
  else if(typeof v==='number')input=`<input type="range" min="${a}" max="${b}" value="${value}"><output>${value}</output>`;
  else if(a)input=`<select>${opts(a,value)}</select>`;
  else input=`<input type="color" value="${value}">`;
  return `<label class="avField" data-field="${k}"><span>${title}</span>${input}</label>`;
 }
 const actions=[['rig','GLB · скелет и выбранный клип'],['glb','GLB · текущая поза'],['obj','OBJ с материалами · ZIP'],['png','Снимок PNG'],['textures','Цвета и текстуры · ZIP'],['csv','Параметры CSV'],['svg','Выкройка накидки SVG'],['md','Заметка для Obsidian'],['project','Скачать проект'],['adopt','Передать позу в Forma']];
 function panel(){
  dirty=true;
  const node=el('controls');const [title,fields]=sections[tab];
  dlg.querySelectorAll('[data-av-tab]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.avTab===tab));
  const lock=p.locks[selected]||{cut:0,sweep:0,dye:false};
  const hairOps=tab==='hair'?`<div class="avExtra"><b>Работа с прядью</b><p>Нажмите на прядь модели или выберите номер.</p><select id="av-lock" aria-label="Прядь">${opts(Object.fromEntries(Array.from({length:34},(_,i)=>[i,'Прядь '+(i+1)])),String(selected))}</select>
   ${field(['cut','Подстричь',0,0,78],lock)}${field(['sweep','Причесать',0,-70,70],lock)}${field(['dye','Окрасить',false],lock)}</div>`:'';
  node.innerHTML=`<div class="avTitle"><h2>${title}</h2>${tab==='export'?'':btn('clear','Сбросить')}</div>`+
  (tab==='body'?`<div class="avPresets">${recipes.map((a,i)=>`<button data-recipe="${i}"><i style="background:linear-gradient(130deg,${a.hair||'#322337'} 35%,${a.fabric||'#108a86'} 36% 74%,${a.trim||'#f8aa39'} 75%)"></i>${a.name}</button>`).join('')}</div>`:'')+
  (tab==='face'?'<p>Включите воспроизведение для моргания. В режиме живого взгляда глаза следят за курсором.</p>':'')+
  (tab==='pose'?`<div class="avPresets">${['Стойка','T-поза','Взмах','Присед'].map((name,i)=>`<button data-pose="${i}">${name}</button>`).join('')}</div>`:'')+
  hairOps+fields.map(f=>field(f)).join('')+
  (tab==='outfit'?`<div class="avExtra"><b>Выкройка накидки</b><div id="av-cut">${pattern(p)}</div><p>Включите накидку и воспроизведение. В режиме «Сзади» виден изгиб ткани.</p>${btn('pattern','Сохранить SVG')}</div>`:'')+
  (tab==='export'?`<p>Проект сохраняет настройки лица, прядей, одежды и позы. GLB передаёт скелетные движения. Мимика, пряди и ткань сохраняются в текущем состоянии.</p>
  <div class="avExports">${actions.map(([op,label])=>`<button data-out="${op}">${label} <span>↗</span></button>`).join('')}</div><p>Файл .md можно вернуть через «Открыть». Сохраните его в папке памяти Obsidian.</p>`:'');
  if(el('clear'))el('clear').onclick=()=>{
   const d=project();for(const [k] of fields)p[k]=d[k];if(tab==='hair')p.locks={};commit();panel();rebuild();focus(mode);
  };
  if(el('lock'))el('lock').onchange=e=>{selected=+e.target.value;panel()};
  if(el('pattern'))el('pattern').onclick=()=>perform('svg');
  for(const label of node.querySelectorAll('[data-field]')){
   const input=label.querySelector('input,select'),k=label.dataset.field;
   input.oninput=()=>{
    const v=input.type==='checkbox'?input.checked:input.type==='range'?+input.value:input.value;
    if(['cut','sweep','dye'].includes(k))p.locks[selected]={...(p.locks[selected]||lock),[k]:v};
    else p[k]=v;
    if(label.querySelector('output'))label.querySelector('output').value=v;
    if(el('cut'))el('cut').innerHTML=pattern(p);
    if(tab!=='pose')schedule();else dirty=true;
    if(k==='gaze')for(const id of ['lookX','lookY'])node.querySelector('[data-field="'+id+'"] input').disabled=v;
   };
   input.onchange=()=>{commit();if(k==='height'||k==='head'){if(queued)rebuild();focus(mode)}};
   if(k==='lookX'||k==='lookY')input.disabled=p.gaze;
  }
  node.querySelectorAll('[data-recipe]').forEach(b=>b.onclick=()=>{pick(project(recipes[+b.dataset.recipe]));commit();panel();rebuild();focus('fit')});
  node.querySelectorAll('[data-pose]').forEach(b=>b.onclick=()=>{
   const d=project();for(const [k] of fields)p[k]=d[k];
   Object.assign(p,[{},{LeftArm:90,RightArm:90,spread:0,elbow:0},{RightArm:146,turn:-12,elbow:24},{LeftLeg:-51,RightLeg:-51,knee:92,lean:23,LeftArm:51,RightArm:51}][+b.dataset.pose]);
   changeClip('rest');commit();panel();
  });
  node.querySelectorAll('[data-out]').forEach(b=>b.onclick=()=>perform(b.dataset.out));
 }
 async function perform(op){
  if(busy)return;
  if(op==='adopt'&&!confirm('Заменить текущую модель студии этой позой? Перед заменой сохраните предыдущую модель.'))return;
  toggle(false);if(queued)rebuild();busy=true;state('Подготовка файла…');
  dlg.querySelector('.avMain').inert=true;
  try{
   if(op==='adopt'){draw();adopt(bake(actor),p.name);busy=false;close();return}
   await exportCharacter(op,actor,p,clip,draw);state('Файл передан браузеру.');
  }catch(e){state('Ошибка экспорта. '+e.message);console.error(e)}
  finally{busy=false;dlg.querySelector('.avMain').inert=false}
 }
 dlg.querySelector('.avTabs').onclick=e=>{
  const next=e.target.closest('[data-av-tab]')?.dataset.avTab;if(!next)return;
  tab=next;panel();el('controls').scrollTop=0;
  if(tab!=='export')focus(['face','hair'].includes(tab)?'head':'fit');
 };
 function close(){
  if(busy)return;commit();cancelAnimationFrame(frameId);pointer=null;toggle(false);dlg.close();
 }
 function open(){
  dirty=true;
  if(dlg.open)return;
  pause();dlg.showModal();if(!renderer)setup();resize();panel();
  rebuild();
  focus(['face','hair'].includes(tab)?'head':'fit');toggle(false);
  el('undo').disabled=!history.length;el('redo').disabled=!future.length;
  state(stored?'Работает на вашем устройстве · без сети':'Для сохранения скачайте проект.');
  prev=performance.now();tick(prev);
 }
 el('back').onclick=close;dlg.oncancel=e=>{e.preventDefault();close()};
 button.onclick=open;
 if(location.hash==='#character'||window.FORMA_CHARACTER_START)open();
}

