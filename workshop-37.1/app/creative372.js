'use strict';
window.MangoCreative=(()=>{
 const D=CreativeDraw,{check}=D,C=k=>$('cr'+k),on=(k,f)=>click('cr'+k,f);
 const names={text:'Текст',rect:'Блок',ellipse:'Круг',scene:'Пейзаж',background:'Фон',image:'Фото',pen:'Кисть',curve:'Кривая',soft:'Ретушь',erase:'Ластик'};
 const empty=()=>({schema:'mango-creative-1',pages:[D.template()],steps:['vivid','mark'],history:[],tasks:[]});
 let book=empty(),id='',rev='',serial=0,index=0,active=3,undo=[],redo=[],saved=0,locked=false,opened=false,tab='Design',lastDraw=0,drag=null,paintQueued=false;
 const page=()=>book.pages[index],layer=()=>page().layers[active],art=C('Art');
 const store=(action,data={})=>hub('creative',{request:{action,...data}});
 const status=()=>C('Status').textContent=serial!==saved?'Есть изменения':id?'Сохранено в профиле':'Новый проект';
 function dirty(){serial++;status()}
 function log(s){
  book.history.unshift(new Date().toLocaleString('ru')+' · '+s);
  book.history.length=Math.min(60,book.history.length);dirty()
 }
 function title(){return C('Name').value.trim()||'Новый проект'}
 function base(){return title().replace(/[\\/:<>?"*|\u0000-\u001f]/g,'_').slice(0,58).trim().replace(/\.+$/,'')||'Mango'}
 function activeSession(){check(!locked,'Сеанс закрыт')}
 function pick(accept,fn,multiple=false){
  const input=node('input');input.type='file';input.accept=accept;input.multiple=multiple;
  input.onchange=guard(async()=>{if(input.files.length){activeSession();await fn(multiple?[...input.files]:input.files[0])}});
  input.click()
 }
 async function saveFile(name,blob){
  activeSession();const a=node('a');a.href=URL.createObjectURL(blob);a.download=name;
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }
 const encode=(canvas,type='image/png')=>new Promise((ok,no)=>canvas.toBlob(b=>b?ok(b):no(Error('Браузеру не хватило памяти для экспорта')),type,.94));
 async function pdf(canvases){
  if(!window.PDFLib)await new Promise((ok,no)=>{const s=node('script');s.src='pdf-lib.min.js';s.onload=ok;s.onerror=()=>no(Error('PDF недоступен'));document.head.append(s)});
  const out=await PDFLib.PDFDocument.create();
  for(const f of canvases){
   const canvas=await f(),jpg=await out.embedJpg(await (await encode(canvas,'image/jpeg')).arrayBuffer());
   const k=842/Math.max(jpg.width,jpg.height),width=k*jpg.width,height=k*jpg.height;
   out.addPage([width,height]).drawImage(jpg,{x:0,y:0,width,height})
  }
  return new Blob([await out.save()],{type:'application/pdf'})
 }
 let media,forma;
 function mode(k){
  tab=k;
  for(const b of C('Tabs').children){
   const chosen=k===b.dataset.cr;C(b.dataset.cr).hidden=!chosen;b.setAttribute('aria-pressed',String(chosen))
  }
  if(opened){
   media.navigate(k);
   if(k==='Design')panel();
   if(k==='Material')forma.preview();
   if(k==='Board')board();
   if(k==='Flow')flow()
  }
 }
 for(const b of C('Tabs').children)b.onclick=guard(()=>mode(b.dataset.cr));
 function navigate(section){
  if(locked)return;
  if(section!=='creative'){media?.navigate('');return}
  if(!opened){
   const helpers={C,on,pick,saveFile,encode,pdf,base,page,book:()=>book,activeSession};
   media=CreativeMedia(helpers);forma=CreativeForma(helpers);opened=true;
   if(state37)sync(state37)
  }
  mode(tab)
 }
 function draw(){
  lastDraw++;
  if(paintQueued)return;
  paintQueued=true;
  requestAnimationFrame(guard(async()=>{
   paintQueued=false;if(locked)return;
   const n=lastDraw,c=await D.raster(page());if(n!==lastDraw||locked)return;
   art.width=c.width;art.height=c.height;art.getContext('2d').drawImage(c,0,0)
  }))
 }
 const fields={Txt:'text',Alpha:'alpha',Scale:'scale',Color:'hex',Bright:'bright',Contrast:'contrast',Sat:'sat',Mask:'mask'};
 function panel(){
  const p=page(),l=layer();
  C('Num').textContent=(index+1)+' / '+book.pages.length;
  C('Size').value=p.size;C('Minus').disabled=book.pages.length<=1;C('Prev').disabled=!index;C('Next').disabled=index===book.pages.length-1;
  C('Count').textContent=p.layers.length+' / 70';
  C('Undo').disabled=!undo.length;C('Redo').disabled=!redo.length;
  C('Layers').replaceChildren(...p.layers.map((x,k)=>{
   const b=button((x.visible?'':'× ')+(x.text||names[x.kind]),()=>{active=k;C('Tool').value='move';panel()});
   const dot=node('i');dot.style.background=x.hex;b.prepend(dot);
   b.setAttribute('aria-pressed',String(k===active));return b
  }).reverse());
  C('Hide').textContent=l.visible?'Скрыть':'Показать';C('Up').disabled=active===p.layers.length-1;
  C('Down').disabled=!active;C('Drop').disabled=p.layers.length===1;
  C('TxtBox').hidden=l.kind!=='text';
  C('Template').value='';
  C('Color').disabled=['image','soft','erase'].includes(l.kind)&&!['curve','pen'].includes(C('Tool').value);
  C('Alpha').disabled=l.kind==='erase';C('Filters').hidden=['soft','erase'].includes(l.kind);
  for(const [k,prop] of Object.entries(fields))C(k).value=l[prop]??'';
  C('Help').textContent=p.size.replace('x',' × ')+'  ·  '+({move:'Перетащите выбранный слой',pen:'Рисуйте на холсте',curve:'Проведите дугу через контрольную точку',soft:'Проведите по области для размытия',erase:'Сотрите фрагмент нижних слоёв'}[C('Tool').value]);
  draw()
 }
 function snapshot(){return {pages:book.pages.map(p=>({...p,layers:p.layers.map(l=>({...l}))})),index,active}}
 function restore(s){
  book.pages=s.pages;index=s.index;active=s.active;drag=null;panel()
 }
 function record(before){
  undo.push(before);
  const images=new Set();let bytes=0;
  for(let i=undo.length-1;i>=0;i--){
   for(const p of undo[i].pages)for(const l of p.layers){
    if(l.data&&!images.has(l.data)){images.add(l.data);bytes+=l.data.length}
   }
   if(undo.length-i>20||bytes>60*1024**2&&i<undo.length-1){undo.splice(0,i+1);break}
  }
  redo=[];dirty()
 }
 function edit(fn){
  const before=snapshot();
  try{fn();D.validate(book);record(before);panel()}catch(e){restore(before);throw e}
 }
 function travel(from,to){if(!from.length)return;to.push(snapshot());restore(from.pop());dirty()}
 on('Undo',()=>travel(undo,redo));on('Redo',()=>travel(redo,undo));
 function add(l){edit(()=>{page().layers.push(l);active=page().layers.length-1});C('Layers').scrollTop=0}
 function append(p){edit(()=>{book.pages.push(p);index=book.pages.length-1;active=p.layers.length-1});mode('Design')}
 function move(k){edit(()=>{const arr=page().layers;arr.splice(active+k,0,arr.splice(active,1)[0]);active+=k})}
 on('Up',()=>move(1));on('Down',()=>move(-1));on('Hide',()=>edit(()=>layer().visible=!layer().visible));
 on('Drop',()=>edit(()=>{page().layers.splice(active,1);active=Math.max(0,active-1)}));
 on('Rect',()=>add(D.layer('rect','#f2ae55')));on('Ellipse',()=>add(D.layer('ellipse','#97dcbd')));
 on('Type',()=>{add(D.label('Заголовок',.5,.5,.09));C('Txt').select()});
 on('Plus',()=>append(structuredClone(page())));
 on('Minus',()=>edit(()=>{book.pages.splice(index,1);index=Math.max(0,index-1);active=0}));
 function jump(i){index=i;active=page().layers.length-1;panel()}
 on('Prev',()=>jump(index-1));on('Next',()=>jump(index+1));
 C('Size').onchange=guard(()=>edit(()=>page().size=C('Size').value));
 C('Template').onchange=guard(()=>{edit(()=>{book.pages[index]=D.template(C('Template').selectedIndex-1);active=page().layers.length-1})});
 C('Tool').onchange=()=>{const t=C('Tool').value;if(t==='soft'||t==='erase')C('Width').value=90;panel()};
 for(const [k,prop] of Object.entries(fields)){
  const field=C(k);let focus=null;
  field.oninput=()=>{
   if(focus!==layer()||redo.length){record(snapshot());focus=layer();C('Undo').disabled=false;C('Redo').disabled=true}
   else dirty();
   layer()[prop]=field.type==='range'?+field.value:field.value;draw()
  };
  field.onchange=()=>{focus=null;panel()}
 }
 const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
 function point(e){const r=art.getBoundingClientRect();return [clamp((e.clientX-r.left)/r.width,0,1),clamp((e.clientY-r.top)/r.height,0,1)]}
 art.onpointerdown=guard(e=>{
  if(drag||e.button!==0)return;
  const tool=C('Tool').value,[x,y]=point(e),before=snapshot();
  if(tool!=='move'){
   const l=D.layer(tool,C('Color').value,.5,.5,{pts:[[x,y]],width:clamp(+C('Width').value,1,140)});
   page().layers.push(l);
   try{D.validate(book)}catch(err){restore(before);throw err}
   active=page().layers.length-1
  }
  drag={before,tool,x,y,ox:layer().x,oy:layer().y,id:e.pointerId};art.setPointerCapture(e.pointerId);draw()
 });
 art.onpointermove=e=>{
  if(drag?.id!==e.pointerId)return;
  const [x,y]=point(e),l=layer();
  if(drag.tool==='move'){l.x=clamp(drag.ox+x-drag.x,-3,4);l.y=clamp(drag.oy+y-drag.y,-3,4)}
  else if(l.pts.length<2048)l.pts.push([x,y]);
  draw()
 };
 art.onlostpointercapture=guard(e=>{
  if(drag?.id!==e.pointerId)return;
  const prev=drag.before;drag=null;
  try{D.validate(book);record(prev);panel()}catch(err){restore(prev);throw err}
 });
 async function picture(file){
  const canvas=await D.decode(file);
  activeSession();if(section37!=='creative')show('creative');mode('Design');
  const l=D.bitmapLayer(canvas);
  if(l.data.length>8*1024*1024)l.data=canvas.toDataURL('image/jpeg',.96);
  add(l);C('Filters').open=true
 }
 on('Photo',()=>pick('.jpg,.jpeg,.png,.webp,.bmp,.dng,.nef,.arw,.cr2,.raf,.rw2',picture));
 on('Out',async()=>{
  const fmt=C('Format').value,name=base()+'.'+fmt.toLowerCase();
  if(fmt==='PDF')return saveFile(name,await pdf(book.pages.map(p=>()=>D.raster(p))));
  if(fmt==='SVG')return saveFile(name,new Blob([D.svg(page())],{type:'image/svg+xml'}));
  await saveFile(name,await encode(await D.raster(page()),'image/'+fmt.toLowerCase()))
 });
 on('Depot',async()=>{
  const png=await encode(await D.raster(page()));
  check(png.size<=12582912,'Более 12 МиБ. Скачайте PNG напрямую.');
  const name='Mango-'+Date.now()+'.png';
  await hub('offline',{request:{action:'receive',name,data:b64(new Uint8Array(await png.arrayBuffer()))}});
  log('В библиотеку · '+name);notice('Сохранено в Автономном центре')
 });
 on('Vault',()=>show('offline'));
 on("Forma",async()=>{
  if(state37?.user==='guest'){notice('Для запуска редактора Forma войдите в локальный Mango ID через «ID и устройства». Для экспорта GLB вход не нужен.');return}
  const v=await api("sync",{op:"dbdraft",app:"Forma"});window.open(v.path,"_blank","noopener,noreferrer")});

 function items(arr){
  fill('crList',arr.length?arr.map(x=>[x.id,x.name+' · '+when(x.at)]):[['','Проектов пока нет']],id);
  C('Open').disabled=!arr.length
 }
 on('Projects',async()=>{C('FileBox').hidden=!C('FileBox').hidden;if(!C('FileBox').hidden)items((await store('list')).items)});
 C('Name').oninput=dirty;
 let saving=false;
 function loadProject(v){
  check(!saving,'Дождитесь сохранения');activeSession();
  D.validate(v.project);
  if(saved!==serial&&!confirm('В текущем проекте есть несохранённые изменения. Открыть другой?'))return;
  book=v.project;id=v.id||'';rev=v.revision||'';index=0;active=page().layers.length-1;
  undo=[];redo=[];drag=null;C('Name').value=v.name||'Новый проект';C('FileBox').hidden=true;
  serial++;saved=id?serial:-1;status();mode('Design');candidate=null;pendingJob='';gen++;C('Gen').disabled=false;C('Accept').disabled=true;
  C('Sample').getContext('2d').clearRect(0,0,720,405)
 }
 async function save(copy){
  if(saving)return;
  saving=true;
  const current=serial;C('Status').textContent='Сохранение…';
  try{
   const v=await store('save',{id:copy?'':id,revision:rev,project:D.validate(book),name:title()});
   id=v.saved.id;rev=v.saved.revision;saved=current;items(v.items);notice('Проект сохранён')
  }finally{saving=false;status()}
 }
 on('Save',()=>save(false));on('Copy',()=>save(true));
 on('New',()=>loadProject({project:empty()}));
 on('Open',async()=>loadProject(await store('open',{id:C('List').value})));
 on('Json',()=>saveFile(base()+'.mango-art',new Blob([JSON.stringify({name:title(),project:D.validate(book)})],{type:'application/json'})));
 on('Import',()=>pick('.mango-art',async file=>{
  check(file.size<=24*1024**2,'Файл проекта до 24 МиБ');
  const data=await MangoImport380.readJSON(file,24*1024**2);check(typeof data.name==='string'&&data.name.length<=90);
  loadProject({name:data.name,project:data.project})
 }));
 window.addEventListener('beforeunload',e=>{if(serial!==saved&&!locked){e.preventDefault();e.returnValue=true}});
 const stages=['План','В работе','Готово'];
 function board(){
  C('Kanban').replaceChildren(...stages.map((name,k)=>{
   const col=node('article'),tasks=book.tasks.filter(t=>t.stage===k);col.append(node('h2',name+' · '+tasks.length));
   for(const t of tasks){
    const card=node('div'),buttons=node('div','','row');
    card.append(node('b',t.text),node('small',[t.owner,t.due].filter(Boolean).join(' · ')),buttons);
    const change=shift=>{t.stage+=shift;log(t.text+' → '+stages[t.stage]);board()};
    if(k)buttons.append(button('Назад',()=>change(-1)));
    if(k<2)buttons.append(button(k?'Завершить':'Начать',()=>change(1)));
    buttons.append(button('Убрать',()=>{if(confirm('Убрать задачу из проекта?')){book.tasks.splice(book.tasks.indexOf(t),1);log('Убрано · '+t.text);board()}},'plain'));
    col.append(card)
   }return col
  }));
  C('Log').replaceChildren(...book.history.map(s=>node('div',s,'item')))
 }
 on('AddTask',()=>{
  const text=C('Task').value.trim();check(text&&book.tasks.length<120,'Укажите задачу. До 120 задач.');
  book.tasks.push({text,stage:0,owner:C('Owner').value.trim(),due:C('Due').value});
  C('Task').value='';log('Добавлено · '+text);board()
 });
 const rows=()=>book.tasks.map(t=>[t.text,t.owner,t.due,stages[t.stage]]);
 on('Plan',()=>{check(book.tasks.length,'Добавьте задачи');toTeam(rows().map(r=>r.join(' · ')).join('\n'),'doc')});
 on('Report',()=>{
  const cell=s=>'"'+(/^\s*[=+\-@]/.test(s)?"'":'')+s.replaceAll('"','""')+'"';
  txt(base()+'.csv','\ufeff'+[['Задача','Исполнитель','Срок','Этап'],...rows()].map(r=>r.map(cell).join(';')).join('\r\n'))
 });
 const stepName=key=>Array.from(C('Action').options).find(o=>o.value===key).text;
 function flow(){
  C('Steps').replaceChildren(...book.steps.map((key,i)=>{
   const row=node('div','','item');row.append(node('b',(i+1)+' · '+stepName(key)));
   if(i)row.append(button('Выше',()=>{book.steps.splice(i-1,0,book.steps.splice(i,1)[0]);dirty();flow()}));
   row.append(button('Убрать',()=>{book.steps.splice(i,1);dirty();flow()},'plain'));return row
  }))
 }
 on('AddStep',()=>{check(book.steps.length<12,'До 12 шагов');book.steps.push(C('Action').value);dirty();flow()});
 on('Run',async()=>{
  const steps=book.steps.slice(),version=serial,source=page();
  check(steps.length,'Добавьте операции');
  const img=D.sequence(await D.raster(source),steps,title());
  check(version===serial,'Макет изменился. Повторите обработку.');
  const size=steps.reduce((s,op)=>op==='square'?'1080x1080':op==='wide'?'1920x1080':s,source.size);
  append({size,layers:[D.bitmapLayer(img)]});log('Обработка · '+steps.map(stepName).join(' → '))
 });
 let candidate,gen=0,pendingJob='',prompt='',modelList='',flavor='';
 async function compose(answer=''){
  const ticket=++gen;
  let seed=2166136261;
  for(const c of prompt+answer)seed=Math.imul(seed^c.codePointAt(0),16777619)>>>0;
  const swatches=answer.match(/#[a-f0-9]{6}\b/gi)||[];
  const text=answer.replace(/<think>[\s\S]*?<\/think>/gi,'').replace(/#[a-f0-9]{6}/gi,'').split('\n').map(s=>s.replace(/^[^a-zа-яё0-9]+/i,'').replace(/^(?:заголовок|title)\s*[:–-]\s*/i,'').trim()).find(s=>s.length>=2);
  const palette=swatches.length>=3?swatches.slice(0,3):D.presets[/мор|океан|лес/i.test(prompt)?2:/ноч|зим/i.test(prompt)?3:/закат|вечер/i.test(prompt)?0:seed%4];
  const p=D.template(/пост/i.test(prompt)?1:/слайд/i.test(prompt)?2:/афиш/i.test(prompt)?3:0,(text||prompt).slice(0,46),palette,seed);
  const img=await D.raster(p);
  if(ticket!==gen||locked)return;
  const c=C('Sample');c.height=720*img.height/img.width;c.getContext('2d').drawImage(img,0,0,c.width,c.height);
  candidate=p;C('Accept').disabled=false;C('AiState').textContent=answer?'Готово · '+flavor+' · '+answer.slice(0,320):'Готово · рисунок по правилам без нейросети'
 }
 on('Gen',async()=>{
  check(!pendingJob,'Дождитесь результата задания');
  prompt=C('Prompt').value.trim();check(prompt,'Введите описание');
  flavor=C('Engine').value;C('Accept').disabled=true;candidate=null;
  if(!flavor)return compose();
  const team={name:'Студия · палитра',agents:[{role:'Художник',model:flavor,skill:'prompt',instruction:'Придумай короткий заголовок и три согласованных HEX цвета. Ответь только двумя строками. Первая — заголовок до 24 символов. Вторая — #112233 #bb5544 #ffdd88 в порядке от тёмного к светлому.'}]};
  C('Gen').disabled=true;
  try{
   const r=await hub('factoryRun',{query:'Разработай оформление по описанию',body:prompt,team});
   pendingJob=r.id;log('Запрос агенту · '+r.id.slice(0,8));C('AiState').textContent='Запрос отправлен локальной модели'
  }catch(e){C('Gen').disabled=false;throw e}
 });
 on('Accept',()=>{check(candidate);append(structuredClone(candidate));log('Добавлен вариант · '+(flavor||'графика по правилам').slice(0,120))});
 on('Agent',()=>document.querySelector('button[data-page="factory"]').click());
 function sync(s){
  if(!opened||locked)return;
  const stamp=JSON.stringify(s.models);
  if(stamp!==modelList){
   modelList=stamp;fill('crEngine',[['','Графика по правилам · без модели'],...s.models.map(m=>[m.name,m.name])],C('Engine').value)
  }
  if(!pendingJob)return;
  const j=s.jobs.find(x=>x.id===pendingJob);if(!j)return;
  C('AiState').textContent='Локальная модель · '+j.status+(j.error?' · '+j.error:'');
  if(!['в очереди','в работе'].includes(j.status)){
   pendingJob='';C('Gen').disabled=false;
   if(j.status==='готово'&&j.steps.length)guard(()=>compose(j.steps.at(-1).answer))()
  }
 }
 function lock(){
  if(locked)return;
  locked=true;media?.close();gen++;C('Art').width=1;$('creative').replaceChildren()
 }
 return {navigate,sync,lock,picture}
})();
