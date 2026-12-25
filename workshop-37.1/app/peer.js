'use strict';
const $=id=>document.getElementById(id),work=$('work'),mobile=!!window.MangoNative;
let pending=new Map(),num=0,session={},db,active='',dirty=false,busy=false,closing=false,saved=true,timer,online=true;
const labels={edit:'Редактирование',read:'Чтение',comment:'Комментарии',open:'Открыто',active:'В работе',review:'На проверке',verified:'Проверено',outdated:'Устарело'};
const names={title:'Задача',plan:'План',criteria:'Как проверить',owner:'Ответственный',due:'Срок',priority:'Приоритет',ocr:'Текст снимка'};
window.nativeResult=(i,obj)=>{const fn=pending.get(i);pending.delete(i);if(fn)fn(obj)};
function call(action,data={}){
 const payload={op:'remote',action,...data};
 if(mobile)return new Promise((ok,fail)=>{
  const n=++num;pending.set(n,r=>r.error?fail(Error(r.error)):ok(r));MangoNative.request(n,JSON.stringify(payload))
 });
 return fetch('/api/sync',{method:'POST',headers:{'X-Workshop':sessionStorage.workshop},body:JSON.stringify(payload)}).then(r=>r.json()).then(v=>{if(v.error)throw Error(v.error);return v})
}
function el(tag,...children){const e=document.createElement(tag);e.append(...children);return e}
function msg(s){$('alert').textContent=s}
const safe=fn=>async()=>{try{msg('');await fn()}catch(err){msg(err.message)}};
function button(s,fn,cls=''){const e=el('button',s);e.className=cls;e.onclick=safe(fn);return e}
work.addEventListener('input',e=>{if(e.target.type!=='file'&&!e.target.closest('.sharedFolders')){e.target.dataset.changed='1';dirty=true}});
function input(v='',tag='input'){const e=el(tag);e.value=v;e.oninput=()=>dirty=true;return e}
function row(...nodes){const e=el('div',...nodes);e.className='row';return e}
function state(s){$('status').textContent=s+(db?.queue.length?' · В очереди '+db.queue.length:'')}
const details=(s,...parts)=>el('details',el('summary',s),...parts);
const bits=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const hex=a=>Array.from(a,b=>b.toString(16).padStart(2,'0')).join('');
const id=()=>hex(crypto.getRandomValues(new Uint8Array(12)));
function encoded(b){let s='';for(let i=0;i<b.length;i+=32768)s+=String.fromCharCode(...b.subarray(i,i+32768));return btoa(s)}
async function persist(){
 saved=false;const res=await call('store',{data:db});db.generation=res.generation;saved=true
}
function disconnect(){
 if(busy)throw Error('Синхронизация ещё идёт');
 if(db?.uploads?.length||db?.records?.queue?.length)throw Error('Дождитесь отправки файлов или сохраните их копии и очистите очередь.');
 if(!confirm('Удалить подключение, локальную копию проекта, колоды этой привязки и несохранённую очередь с этого устройства?'))return;
 closing=true;clearInterval(timer);return call('forget').then(()=>location.reload())
}
function tasks(){
 const view=JSON.parse(JSON.stringify(db.cards));
 for(const event of db.queue){
  const t=view[event.id];
  if(event.kind==='create')view[event.id]={title:event.title,id:event.id,comments:{},status:'open',priority:'normal'};
  if(event.kind==='edit'&&t)Object.assign(t,event.fields);
  if(event.kind==='comment'&&t)t.comments['local'+event.seq]=event.body
 }
 return view
}
let queue=Promise.resolve();
function chain(fn){queue=queue.catch(()=>{}).then(fn);return queue}
async function submit(e,source){
 if(work.inert||closing)throw Error('Дождитесь сохранения');
 work.inert=true;
 try{
 if(!saved)await chain(persist);
 await chain(async()=>{
  const prev=db.queue.at(-1)?.seq??db.seq;
  if(db.queue.length>=100||JSON.stringify(db.queue).length>19000000)throw Error('Сначала передайте текущую очередь');
  db.queue.push({...e,seq:prev+1});
  try{await persist()}catch(error){db.queue.pop();throw error}
 });
 if(source){
  delete source.dataset.changed;
  source.querySelectorAll('[data-changed]').forEach(n=>delete n.dataset.changed);
  if(e.kind==='comment')source.value='';
 }
 dirty=!!work.querySelector('[data-changed]');
 if(!dirty)draw();
 state('Сохранено на устройстве'+(dirty?' · остался несохранённый текст':''));sync()
 }finally{work.inert=false}
}
function objects(){
 let entries=[];
 for(const t of Object.values(db.cards)){
  for(const [name,items] of Object.entries(t.attachments||{}))for(const v of items)entries.push({kind:'attachment',id:t.id,name,hash:v.hash});
  for(const [s,widths] of Object.entries(t.captures||{}))for(const [w,v] of Object.entries(widths))entries.push({kind:'frame',id:t.id,key:s+'-'+w,hash:v.hash})
 }
 for(const [name,hash] of Object.entries(db.files))entries.push({kind:'file',name,hash});
 return entries
}
async function sync(){
 if(busy||closing||!db||!online)return;
 busy=true;
 try{
  await chain(async()=>{
   if(!saved)await persist();
   const event=db.queue[0];
   const r=await call('send',{request:{op:'sync',known:db.known,event}});
   if(r.project!==session.project||r.seq<db.seq)throw Error('Сервер восстановлен из другой копии. Сверьте проект.');
   let changed=!!event||JSON.stringify(r.files)!==JSON.stringify(db.files)||Object.keys(r.changed).length>0;
   db.seq=r.seq;db.files=r.files;
   db.queue=db.queue.filter(x=>x.seq>r.seq);
   for(const [k,t] of Object.entries(r.changed)){db.cards[k]=t;db.known[k]=r.manifest[k]}
   for(const k of Object.keys(db.known))if(!(k in r.manifest)){delete db.known[k];delete db.cards[k];changed=true}
   const refs=objects();
   const needed=new Set(refs.map(v=>v.hash));
   for(const h of Object.keys(db.blobs))if(!needed.has(h))delete db.blobs[h];
   if(changed)await persist();
   const obj=refs.find(v=>!(v.hash in db.blobs));
   if(obj){
    const result=await call('send',{request:{op:'get',...obj}});
    const b=bits(result.body);const sum=hex(new Uint8Array(await crypto.subtle.digest('SHA-256',b)));
    if(sum!==obj.hash)throw Error('Проверка файла не пройдена');
    if(Object.values(db.blobs).reduce((n,x)=>n+x.length,0)+result.body.length>64000000)throw Error('Локальный предел файлов 45 МиБ. Карточки обновлены.');
    db.blobs[sum]=result.body;changed=true;await persist()
   }
   if(session.gpu){
    try{gpuSample=await sendShared({op:'gpu'});paintGpu()}catch{gpuSample=null;paintGpu()}
   }
   if(session.dbs?.length){
    try{if(await recordTick())changed=true}catch(err){msg('Базы · '+err.message)}
   }
   if(session.spaces?.length){
    try{if(await folderTick())changed=true}catch(err){msg('Файлы · '+err.message)}
   }
   if(changed&&!work.inert&&!dirty&&!work.querySelector('details[open]'))draw();
   if(!online){state('Обмен приостановлен');return}
   state('Сверено · '+new Date().toLocaleTimeString('ru')+(changed&&dirty?' · идёт редактирование':'')+(obj?' · загрузка файлов':''));
   if(event||obj||Object.keys(r.manifest).some(k=>db.known[k]!==r.manifest[k]))setTimeout(sync,100)
  })
 }catch(e){gpuSample=null;paintGpu();state('Локальная копия · '+e.message)}
 finally{busy=false}
}
async function exportBlob(name,body){
 if(mobile)return call('export',{name,body});
 const blob=new Blob([bits(body)]);const a=el('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)
}
function media(parent,name,hash){
 const b=db.blobs[hash];
 if(!b){parent.append(el('small',name+' · ожидает загрузки'));return}
 if(/\.png$/i.test(name)){const img=el('img');img.src='data:image/png;base64,'+b;img.alt=name;parent.append(img)}
 parent.append(button('Сохранить '+name,()=>exportBlob(name,b)),el('small',hash.slice(0,18)+'…'))
}
let gpuSample=null;
function paintGpu(){
 const pane=$('liveGPU');if(!pane)return;
 pane.replaceChildren(el('strong','GPU Center · ПК'));
 if(!gpuSample||!online){pane.append(el('small','Ожидается связь с компьютером'));return}
 for(const g of gpuSample.cards){
  const n=(v,u)=>v==null?'—':v+' '+u;
  const meter=el('progress');meter.max=100;meter.value=g.load??0;meter.hidden=g.load==null;
  pane.append(el('b',g.name),meter,el('div','Загрузка '+n(g.load,'%')+' · '+n(g.temp,'°C')+' · '+n(g.watts,'Вт')),
   el('small','VRAM '+n(g.used,'МиБ')+' / '+n(g.total,'МиБ')+' · '+n(g.mhz,'МГц')))
 }
 if(gpuSample.note)pane.append(el('small',gpuSample.note));
 pane.append(el('small','Замер '+new Date(gpuSample.at).toLocaleTimeString('ru')))
}
function draw(){
 work.replaceChildren();const cards=tasks(),t=cards[active],edit=session.role==='edit';
 const reload=button('Обновить',()=>{if(dirty&&!confirm('Заменить несохранённый текст последней копией?'))return;dirty=false;draw();sync()});
 work.append(row(el('small',session.name+' · '+session.account+' · '+labels[session.role]),reload));
 if(session.gpu){const pane=el('section');pane.id='liveGPU';work.append(pane);paintGpu()}
 if(!t){
  if(session.dbs?.length)work.append(recordBox());
  if(session.spaces?.length)work.append(shareBox());
  work.append(el('h1','Задачи проекта'));
  if(edit){
   const title=input();title.placeholder='Название задачи';title.maxLength=4000;
   work.append(el('section',title,button('Добавить задачу',async()=>{if(!title.value.trim())throw Error('Укажите название');await submit({kind:'create',title:title.value.trim(),id:id()},title)},'main')))
  }
  for(const v of Object.values(cards)){
   const b=button(v.title,()=>{if(dirty&&!confirm('Перейти без сохранения ввода?'))return;active=v.id;dirty=false;draw()},'card');
   b.append(el('small',[labels[v.status],v.owner,v.due,Object.keys(v.conflicts||{}).length?'Есть разные версии':''].filter(Boolean).join(' · ')));work.append(b)
  }
  work.append(row(button(online?'Приостановить обмен':'Возобновить обмен',async()=>{
   if(dirty&&!confirm('Сбросить несохранённый ввод?'))return;
   if(online&&session.dbmirror){await call('dbmirror',{on:false});session.resumeDB=true;session.dbmirror=false}
   else if(!online&&session.resumeDB){await call('dbmirror',{on:true});session.dbmirror=true;session.resumeDB=false}
   if(online&&session.mirror){await call('mirror-switch',{on:false});session.resumeMirror=true;session.mirror=false}
   else if(!online&&session.resumeMirror){await call('mirror-switch',{on:true});session.mirror=true;session.resumeMirror=false}
   dirty=false;online=!online;
   if(!online){clearPermit();state('Обмен приостановлен')}
   draw();sync()
  }),button('Отключить копию',disconnect,'danger')));
  if(db.queue.length)work.append(details('Ожидают отправки',...db.queue.map(e=>el('p',e.seq+' · '+e.kind+' · '+(cards[e.id]?.title||''))),button('Сохранить очередь в JSON',()=>exportBlob('Mango-queue.json',encoded(new TextEncoder().encode(JSON.stringify(db.queue)))))));
  return
 }
 work.append(button('‹ Все задачи',()=>{if(dirty&&!confirm('Вернуться без сохранения?'))return;active='';dirty=false;draw()}));
 const fields={},form=el('section',el('h2',labels[t.status]));
 for(const [k,s] of Object.entries(names)){
  const n=k==='priority'?el('select'):input(t[k]||'',['plan','criteria','ocr'].includes(k)?'textarea':'input');
  if(k==='priority'){for(const [val,lbl] of [['normal','Обычный'],['high','Высокий'],['low','Низкий']])n.add(new Option(lbl,val));n.value=t[k]||'normal';n.oninput=()=>dirty=true}
  else n.maxLength=({title:4000,plan:8000,criteria:1200,owner:90,ocr:24000,due:10})[k];
  if(k==='due')n.type='date';
  n.disabled=!edit;fields[k]=n;form.append(el('label',s,n))
 }
 if(edit)form.append(button('Сохранить правки',()=>{
  const base={},delta={};
  for(const [k,n] of Object.entries(fields))if(n.value.trim()!==(t[k]||'')){base[k]=t[k]||'';delta[k]=n.value.trim()}
  if('title' in delta&&!delta.title)throw Error('Нужно название задачи');
  return Object.keys(delta).length?submit({kind:'edit',id:t.id,fields:delta,base},form).then(()=>Object.assign(t,delta)):null
 },'main'));
 work.append(form);
 const comments=el('section',el('h2','Обсуждение'),...Object.values(t.comments).map(v=>el('pre',v)));
 if(session.role!=='read'){
  const c=input('','textarea');c.placeholder='Комментарий';c.maxLength=3000;comments.append(c,button('Добавить комментарий',()=>{if(!c.value.trim())throw Error('Введите текст');return submit({kind:'comment',id:t.id,body:c.value.trim()},c)}))
 }
 work.append(comments);
 if(Object.keys(t.conflicts||{}).length)work.append(el('section',el('h2','Требуется сверка на ПК'),...Object.values(t.conflicts).map(x=>el('pre',names[x.field]+'\n'+x.local+'\n↔\n'+x.other))));
 const files=el('section',el('h2','Вложения и результаты'));
 if(edit){
  const f=input();f.type='file';f.accept='.stl,.png,.glb,.3mf,.onnx,.gguf,.pdf';
  f.onchange=safe(async()=>{
   const blob=f.files[0];if(!blob)return;
   if(blob.size>8388608||!blob.size||!/^[\p{L}\p{N}_\- ()]+\.(stl|png|glb|3mf|onnx|gguf|pdf)$/iu.test(blob.name)||blob.name.length>100)throw Error('Проверьте имя и размер файла до 8 МиБ');
   await submit({kind:'attach',id:t.id,name:blob.name,body:encoded(new Uint8Array(await blob.arrayBuffer()))})
  });files.append(f)
 }
 for(const [name,versions] of Object.entries(t.attachments||{}))for(const v of versions)media(files,name,v.hash);
 for(const [s,frames] of Object.entries(t.captures||{}))for(const [w,e] of Object.entries(frames))media(files,(s==='after'?'После':'До')+'-'+w+'.png',e.hash);
 for(const f of new Set([...(t.files||[]),t.route].filter(Boolean))){
  const hash=db.files[f];if(!hash)continue;
  media(files,f.split('/').pop(),hash);
  if(edit&&db.blobs[hash]&&t.files.includes(f)){
   const area=input(new TextDecoder().decode(bits(db.blobs[hash])),'textarea');
   files.append(details('Предложить правку · '+f,area,button('Передать на сверку',()=>{if(new TextEncoder().encode(area.value).length>2097152)throw Error('До 2 МиБ');return submit({kind:'propose',id:t.id,name:f,from:hash,body:area.value},area)})))
  }
 }
 work.append(files,details('Журнал и проверки',el('pre',JSON.stringify({proof:t.proof,checks:t.checks,steps:t.steps,events:t.events},null,2))));
}
async function start(){
 session=await call('read');gpuSample=null;dirty=false;
 if(!session.device){
  state('Локальная сеть · без внешнего сервера');work.replaceChildren(el('h1','Открыть общий проект'));
  const code=input('','textarea');code.placeholder='Вставьте код из Мастерской';
  const fp=el('p');
  const check=()=>{const m=code.value.trim().match(/\/([a-f0-9]{64})\//);fp.textContent=m?'Отпечаток · '+m[1].slice(0,8).toUpperCase():''};
  code.oninput=check;window.onScan=s=>{code.value=s;check()};
  work.append(el('section',el('p','На ПК владельца откройте Mango ID и создайте QR для этого устройства.'),mobile?button('Сканировать QR',()=>MangoNative.scan(),'main'):'',code,fp,button('Подключить проект',async()=>{
   check();if(!fp.textContent||!confirm(fp.textContent+'\nСверьте с владельцем. Сохранить проект на этом устройстве?'))return;
   await call('join',{code:code.value.trim()});await start()
  },'main')));return
 }
 db=session.data?.device?session.data:{device:session.device,seq:0,cards:{},known:{},queue:[],files:{},blobs:{}};
 draw();sync();timer=setInterval(sync,4000);if(session.approve){approvalPoll();setInterval(approvalPoll,1300)}
}
$('desk367').onclick=()=>mobile?MangoNative.desk():location.assign('/deck367.html');
$('studio366').onclick=()=>mobile?MangoNative.studio():location.assign('/studio.html');
$('academy365').onclick=()=>{
 if(busy||!saved)return;
 if(dirty&&!confirm('Открыть Академию без сохранения правок?'))return;
 if(mobile)MangoNative.academy();else location.assign('/academy365.html')
};
$('back').onclick=()=>{if(dirty&&!confirm('Вернуться без сохранения?'))return;if(mobile)MangoNative.close();else location.href='/'};
safe(start)()

'use strict';
// File bytes never pass through HTML and incoming documents are never executed.
const block64=1024*1024;
function encodePart(data){
 let tmp='';for(let i=0;i<data.length;i+=32768)tmp+=String.fromCharCode(...data.subarray(i,i+32768));
 return btoa(tmp)
}
const fingerprint=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
async function downloadFrom(space,name,entry){
 const bytes=new Uint8Array(entry[1]);
 for(let offset=0;offset<entry[1];offset+=block64){
  let part=Uint8Array.from(atob((await space({op:'fetch',name,offset})).data),c=>c.charCodeAt(0));
  if(part.length!==Math.min(block64,entry[1]-offset))throw Error('Повторите получение');
  bytes.set(part,offset)
 }
 if(await fingerprint(bytes)!==entry[0])throw Error('Файл изменился. Сверьте список ещё раз.');
 return bytes
}
async function uploadTo(space,name,base,file){
 if(file.size>134217728)throw Error('Размер больше 128 МиБ');
 const bytes=new Uint8Array(await file.arrayBuffer()),hash=await fingerprint(bytes);
 for(let offset=0;offset<bytes.length||!offset;offset+=block64){
  const r=await space({op:'publish',name,base,hash,size:bytes.length,offset,data:encodePart(bytes.subarray(offset,offset+block64))});
  if(r.ok)return;
  if(r.offset!==offset+block64)throw Error('Не удалось передать блок')
 }
 throw Error('Передача прервалась')
}

const sendShared=request=>call('send',{request});
const fileLimit=8*1024*1024;
async function folderTick(){
 const {items}=await sendShared({op:'catalog'});
 const diff=JSON.stringify(items)!==JSON.stringify(db.catalog);
 db.catalog=items;db.shared??={};db.uploads??=[];
 const needed=new Set(Object.values(items).map(x=>x[0]));
 for(const hash in db.shared)if(!needed.has(hash))delete db.shared[hash];
 if(diff)await persist();
 if(db.uploads.length){
  const job=db.uploads[0];
  let name=job.name,base=job.base;
  const current=items[name]?.[0]||'';
  if(current!==job.hash){
   if(current!==base){
    name=name.replace(/(\.[^.]+)$/,' (копия '+job.hash.slice(0,10)+')$1');base='';
   }
   await uploadTo(sendShared,name,base,new Blob([bits(job.body)]));
  }
  db.uploads.shift();await persist();setTimeout(sync,200);return true
 }
 let free=16*1024*1024-Object.values(db.shared).reduce((a,s)=>a+s.length,0);
 for(const [name,v] of Object.entries(items)){
  if(v[0] in db.shared||v[1]>fileLimit||Math.ceil(v[1]/3)*4>free)continue;
  db.shared[v[0]]=encoded(await downloadFrom(sendShared,name,v));
  await persist();setTimeout(sync,160);return true
 }
 return diff
}
let folderName;
function shareBox(){
 const list=el('section'),which=el('select'),report=el('small'),box=details('Папки приложений · '+session.spaces.length,which,list);
 box.className='sharedFolders';
 which.setAttribute('aria-label','Папка приложения');
 for(const name of session.spaces)which.add(new Option(name,name));
 if(session.spaces.includes(folderName))which.value=folderName;
 if(!mobile){
  const mirror=button('',async()=>{
   if(!online)throw Error('Сначала возобновите обмен');
   const on=!session.mirror;
   if(on&&!confirm('Включить автоматическую сверку в отдельной папке copies для этого Mango ID? '+(session.role==='edit'?'Изменения и удаления будут переданы в обе стороны.':'Папки будут получены только для чтения.')))return;
   session.report=await call('mirror-switch',{on});session.mirror=on;await status()
  });
  async function status(){
   mirror.textContent=session.mirror?'Остановить автосинхронизацию папок':'Включить автосинхронизацию папок';
   if(!session.mirror){report.textContent='Сверка папок на диске выключена';return}
   const r=await call('mirror-status');
   report.textContent=r.error||[r.path,r.at,r.files!=null?'Файлов '+r.files:'',r.conflicts?'Конфликты '+r.conflicts:'',r.skips?'Пропущено '+r.skips:''].filter(Boolean).join(' · ')
  }
  if(session.role==='edit'&&session.spaces.includes('Web-Agent'))box.append(button('Использовать копию в Web Agent',async()=>{
   if(!session.mirror)throw Error('Сначала включите автосинхронизацию папок');
   if(confirm('Выбрать эту копию для следующего запуска Web Agent?'))report.textContent=(await call('mirror-select')).path
  }));
  box.append(mirror,report,button('Состояние папок',status));box.ontoggle=()=>{if(box.open)safe(status)()}
 }
 function refresh(){
  folderName=which.value;
  list.replaceChildren(el('h2',folderName));
  const prefix=folderName+'/';
  const entries=Object.entries(db.catalog||{}).filter(([name])=>name.startsWith(prefix));
  if(!entries.length)list.append(el('small','Пока нет файлов в локальном списке'));
  for(const [name,v] of entries){
   const cached=db.shared?.[v[0]]!=null;
   const save=button('Сохранить '+name.slice(prefix.length),async()=>{
    if(!cached&&!online)throw Error('Возобновите обмен для загрузки');
    const data=db.shared?.[v[0]]??encoded(await downloadFrom(sendShared,name,v));
    if(await fingerprint(bits(data))!==v[0])throw Error('Проверьте локальную копию');
    await exportBlob(name.split('/').pop(),data)
   });
   if(v[1]>fileLimit&&mobile)save.disabled=true;
   list.append(save,el('small',Math.ceil(v[1]/1024)+' КиБ · '+(cached?'Есть на устройстве':save.disabled?'Получите на ПК':'По сети')))
  }
  if(session.role==='edit'){
   const pick=el('input');pick.type='file';
   list.append(el('label','Добавить файл до 8 МиБ',pick));
   pick.onchange=safe(async()=>{
    const f=pick.files[0];if(!f)return;
    const name=prefix+f.name,base=db.catalog?.[name]?.[0]||'';
    if(f.size>fileLimit||f.name.length>175||!/^[^./\\][^/\\]*\.[a-z0-9]+$/i.test(f.name))throw Error('Проверьте имя, формат и размер файла');
    if(base&&!confirm('Обновить '+name+'? Прежний файл останется в архиве владельца.'))return;
    const bytes=new Uint8Array(await f.arrayBuffer()),hash=await fingerprint(bytes);
    await chain(async()=>{
     db.uploads??=[];
     if(closing||db.uploads.length>=12||db.uploads.reduce((n,x)=>n+x.body.length,0)+Math.ceil(f.size/3)*4>16*1024*1024)throw Error('Сначала передайте текущую очередь файлов');
     db.uploads.push({name,hash,base,body:encoded(bytes)});
     try{await persist()}catch(e){db.uploads.pop();throw e}
    });refresh();sync()
   })
  }
  for(const job of db.uploads||[]){
   list.append(el('p','В очереди · '+job.name),row(button('Сохранить копию',()=>exportBlob(job.name.split('/').pop(),job.body)),button('Отменить отправку',async()=>{
    if(!confirm('Убрать файл из очереди? Уже принятый файл останется у владельца.'))return;
    await chain(async()=>{db.uploads=db.uploads.filter(x=>x!==job);await persist()});refresh()
   })))
  }
  list.append(button('Сверить список',async()=>{await sync();await queue;refresh()}))
 }
 which.onchange=refresh;refresh();return box
}
let checking=false,shown='',expire;
function clearPermit(){clearTimeout(expire);shown='';$('permit').replaceChildren()}
async function approvalPoll(){
 if(closing||!online||document.hidden){clearPermit();return}
 if(checking)return;
 checking=true;
 try{
  const {request:r}=await sendShared({op:'approval'});
  if(!r||!online||closing||document.hidden||r.left<=0){clearPermit();return}
  if(shown===r.id)return;
  clearPermit();shown=r.id;
  const answer=ok=>async()=>{
   if(shown!==r.id||!online||document.hidden)throw Error('Срок подтверждения истёк');
   clearPermit();await sendShared({op:'answer',id:r.id,answer:ok})
  };
  $('permit').replaceChildren(el('section',el('h2','Подтвердить действие?'),el('small','Mango ID · '+session.account+' · '+session.name),el('p',r.action),el('small','Осталось до '+Math.ceil(r.left)+' с'),row(button('Отклонить',answer(false),'danger'),button('Разрешить один раз',answer(true),'main'))));
  expire=setTimeout(clearPermit,Math.min(25,r.left)*1000)
 }catch(e){clearPermit()}finally{checking=false}
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearPermit()});


async function recordTick(){
 const store=db.records??={rows:{},queue:[],after:0};
 if(!online||closing)return false;
 if(store.queue.length&&store.generation){
  const job=store.queue[0];
  const result=await sendShared({...job,op:'dbput',generation:store.generation});
  if(result.conflict)msg('Изменение сохранено у владельца для сверки');
  store.queue.shift();await persist();setTimeout(sync,120)
 }
 const r=await sendShared({op:'dbdelta',after:store.after,generation:store.generation});
 if(!store.generation||r.after!==store.after){
  const rows={...store.rows};
  for(const item of r.rows){
   const key=JSON.stringify([item.app,item.key]);
   rows[key]=item
  }
  if(new Blob([JSON.stringify(rows)]).size>24*1024**2)throw Error('База больше 24 МиБ. Выберите меньше разделов для телефона.');
  Object.assign(store,{generation:r.generation,rows,after:r.after});await persist();
  if(r.more)setTimeout(sync,110);
  return true
 }
 return false
}
let recordGroup='';
function recordBox(){
 const chooser=el('select'),list=el('section');
 chooser.setAttribute('aria-label','Раздел базы');
 for(const app of session.dbs)chooser.add(new Option(app,app));
 if(session.dbs.includes(recordGroup))chooser.value=recordGroup;
 const section=details('Базы приложений · '+session.dbs.length,chooser,list);section.className='sharedFolders';
 function render(){
  const data=db.records;recordGroup=chooser.value;
  list.replaceChildren(el('h2',recordGroup));
  if(!data?.generation){list.append(el('small','Ожидается первая сверка'));return}
  const rows=Object.values(data.rows).filter(r=>r.app===recordGroup&&r.value!=null);
  list.append(el('small',rows.length+' записей · очередь '+data.queue.length),button('Обновить записи',async()=>{await sync();await queue;render()}));
  function open(r){
   const a=r.app,name=input(r.key||'note/'),text=input(JSON.stringify(r.value,null,2),'textarea');
   name.disabled=!!r.key;text.disabled=session.role!=='edit';text.rows=9;
   const update=async value=>{
    const key=name.value.trim();
    if(!r.key&&(!key.startsWith('note/')||key.length<=5))throw Error('Допишите название после note/');
    if(value===null&&!confirm('Удалить запись на всех устройствах?'))return;
    const event={app:a,key,base:r.rev,nonce:id(),value};
    if(new Blob([JSON.stringify(event)]).size>2*1024**2)throw Error('Размер одной записи до 2 МиБ');
    await chain(async()=>{
     if(data.queue.some(x=>x.key===key&&x.app===a))throw Error('Предыдущая версия ещё в очереди');
     if(data.queue.length>=50||new Blob([JSON.stringify(data.queue)]).size>6000000)throw Error('Передайте очередь записей');
     data.queue.push(event);
     try{await persist()}catch(e){data.queue.pop();throw e}
    });dirty=!!work.querySelector('[data-changed]');render();sync()
   };
   list.replaceChildren(el('label','Ключ',name),el('label','Содержимое JSON',text),
    row(button('К списку',()=>{dirty=!!work.querySelector('[data-changed]');render()}),
    ...(session.role==='edit'?[button('Сохранить запись',()=>update(JSON.parse(text.value)),'main')]:[])))
  }
  for(const job of data.queue)list.append(details('В очереди · '+job.key,el('pre',JSON.stringify(job.value,null,2)),
   button('Сохранить копию',()=>exportBlob('Mango-row.json',encoded(new TextEncoder().encode(JSON.stringify(job))))),
   button('Убрать из очереди',async()=>{if(confirm('Убрать ожидающее изменение?'))await chain(async()=>{data.queue=data.queue.filter(x=>x!==job);await persist();render()})})));
  if(session.role==='edit')list.append(button('Новая запись',()=>open({app:recordGroup,key:'',rev:0,value:{text:''}})));
  for(const r of rows)list.append(button(r.key,()=>open(r)));
 }
 chooser.onchange=render;section.ontoggle=()=>{if(section.open)render()};
 if(!mobile&&session.role==='edit'){
  const toggle=button('',async()=>{
   if(!online)throw Error('Сначала возобновите обмен');
   if(!session.dbmirror&&!confirm('Запустить двусторонний обмен с базой этого ПК? Будут переданы изменения во всех разрешённых разделах текущего Mango ID.'))return;
   await call('dbmirror',{on:!session.dbmirror});session.dbmirror=!session.dbmirror;paint()
  });
  function paint(){toggle.textContent=session.dbmirror?'Остановить обмен баз этого ПК':'Синхронизировать с базой этого ПК'}
  paint();section.append(toggle)
 }
 render();return section
}
