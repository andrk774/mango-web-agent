// Local checks only. Never run a selected file or navigate to a submitted address.
(function(){
'use strict';
const av=window.MangoAV377, core=window.MangoGuardCore376, zip=window.MangoGuardZip376;
const MB=1024*1024, cap=12*MB;
const statusNames={info:'Нет совпадений',warn:'Нужна проверка',high:'Высокий риск',unknown:'Проверка неполная'};
const stamp=at=>new Date(at).toLocaleString('ru',{dateStyle:'short',timeStyle:'short'});
const size=n=>n>=MB?(n/MB).toFixed(1)+' МиБ':n>=1024?Math.ceil(n/1024)+' КиБ':n+' Б';
const clean=s=>String(s).replace(/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,'·').slice(0,250);
const id=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
const hash=async blob=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())),n=>n.toString(16).padStart(2,'0')).join('');
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const el=(tag,content='',cls='')=>{const n=document.createElement(tag);n.className=cls;n.textContent=content;return n};
const div=(cls,...children)=>{const n=el('div','',cls);n.append(...children);return n};
const note=t=>el('p',t,'g-note'), heading=s=>el('h3',s), row=(...nodes)=>div('g-row',...nodes);
const empty=()=>({items:[],history:[],rules:''});
const parse=s=>s?core.parseRules(s):{name:'Встроенные правила',hashes:[],domains:[]};
function desktopStore(){
 const ctx={...ctx37};
 return async (action,args={})=>{
  const req={...args,action};
  if(action==='put'){
   req.data=b64(new Uint8Array(await args.blob.arrayBuffer()));
   delete req.blob;
  }
  const out=await hub('guard376',{...ctx,request:req},action==='get');
  return action==='get'?new Blob([out]):out;
 };
}
// A single read/write transaction checks the profile quota and updates metadata together.
async function mobileStore(profile){
 assert(/^(local|[a-f0-9]{32})$/i.test(profile),'Профиль недоступен.');
 const db=await new Promise((resolve,reject)=>{
  const req=indexedDB.open('mango.guard376.'+profile,1);
  req.onupgradeneeded=()=>req.result.createObjectStore('records');
  req.onsuccess=()=>resolve(req.result);
  req.onerror=()=>reject(Error('Хранилище защиты недоступно.'));
 });
 const call=(action,a={})=>new Promise((resolve,reject)=>{
  const tx=db.transaction('records',['list','get','meta'].includes(action)?'readonly':'readwrite');
  const table=tx.objectStore('records'),req=table.get('catalog');
  let result,error;
  tx.oncomplete=()=>resolve(result);
  tx.onabort=()=>reject(error||Error('Не удалось записать данные. Проверьте свободное место.'));
  req.onsuccess=()=>{
   try{
    const data=req.result||empty(),item=data.items.find(i=>i.id===a.id);
    if(action==='list'){result=data;return}
    if(action==='get'||action==='meta'){
     assert(item,'Запись не найдена.');
     const v=table.get(a.id);
     v.onsuccess=()=>{result=action==='get'?v.result?.blob:{meta:v.result?.meta}};
     return;
    }
    if(action==='put'){
     const prev=data.items.find(i=>i.kind==='quarantine'&&i.hash===a.hash);
     if(a.kind==='quarantine'&&prev){result={id:prev.id,existing:true};return}
     assert(data.items.length<128&&data.items.reduce((n,i)=>n+i.size,a.blob.size)<=128*MB,'В хранилище нет места. Сохраните резервные копии отдельно.');
     const key=id();
     table.add({blob:a.blob,meta:a.meta},key);
     data.items.unshift({id:key,kind:a.kind,name:a.name,size:a.blob.size,hash:a.hash,at:Date.now()});
     result={id:key};
    }else if(action==='remove'){
     assert(item&&item.hash===a.hash&&a.approved,'Запись изменилась.');
     table.delete(a.id);data.items=data.items.filter(i=>i.id!==a.id);
    }else if(action==='rules'){
     assert(typeof a.value==='string'&&new Blob([a.value]).size<=core.MAX_RULES_BYTES,'Слишком большой список.');
     assert(data.rules===a.before,'Правила уже изменились. Обновите раздел.');
     if(data.rules!==a.value){data.previous=data.rules;data.rules=a.value}
    }
    else if(action==='event')data.history=[a.entry,...data.history].slice(0,100);
    else throw Error('Неизвестная операция.');
    table.put(data,'catalog');
   }catch(e){error=e;tx.abort()}
  };
 });
 call.close=()=>db.close();
 return call;
}
let active;
// Other open desktop tabs should not keep showing a preview after policy changes.
// No names, hashes, user identifiers or message contents cross tabs.
function closePreviews(){
 for(const d of document.querySelectorAll('#pRead details[open],#pItems details[open]'))d.open=false;
}
const changes=typeof BroadcastChannel==='function'&&!window.MangoPost?new BroadcastChannel('mango-protection-376'):null;
if(changes)changes.onmessage=()=>{closePreviews();active?.invalidate?.()};
function lock(){
 const s=active;
 if(!s)return;
 active=null;
 s.store?.close?.();
 s.root.replaceChildren();s.root.hidden=true;
 document.body.style.overflow=s.scroll;
 document.removeEventListener('keydown',s.keys,true);
 s.close?.();
 s.returnTo?.focus?.({preventScroll:true});
}
function back(){
 if(!active)return false;
 if(active.busy){if(!active.root.querySelector('.g-msg button'))active.say('Дождитесь окончания действия.');return true}
 lock();return true;
}
function renderFrame(root){
 root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-label','Mango Защита');
 root.innerHTML=`<div class="g-wrap">
  <div class="g-top"><div class="g-brand"><span class="g-seed"></span>Mango <small>38.1.1 r3</small></div>
   <button type="button" data-g="close">Закрыть ×</button></div>
  <div class="g-hero">
   <div><span class="g-eyebrow">НА ЭТОМ УСТРОЙСТВЕ</span><h2>Защита</h2><p>Проверка без отправки файлов и ссылок в сеть</p></div>
   <svg aria-hidden="true" viewBox="0 0 220 142" fill="none">
    <g stroke="#83e2c2" opacity=".32"><ellipse cx="115" cy="72" rx="99" ry="36" transform="rotate(-20 115 72)"/><circle cx="114" cy="71" r="64"/><circle cx="114" cy="71" r="52" stroke-dasharray="3 6"/></g>
    <circle fill="#ffc15d" cx="27" cy="106" r="5"/><circle fill="#8de6c5" cx="192" cy="34" r="4"/>
    <path fill="#9df4ce" d="M114 16l43 16v33q0 38-43 58-43-20-43-58V32z"/>
    <path fill="#50c8a1" d="M114 16v107q43-20 43-58V32z"/>
    <path d="M94 68l13 13 27-30" stroke="#0b473b" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
   </svg>
  </div><div class="g-metrics"></div>
  <div class="g-tabs" role="group" aria-label="Разделы защиты"></div>
  <div class="g-msg" role="status" aria-live="polite"></div>
  <div class="g-pane"></div>
  <p class="g-foot">Проверка файлов запускается вручную. Даже с актуальными базами возможны пропуски. Оставляйте системную антивирусную защиту включённой.</p>
 </div>`;
}
async function open(options){
 if(active){if(active.busy)return;lock()}
 const {root,profile,close}=options;
 closePreviews();
 const mobile=!!profile;
 const s=active={root,close,scroll:document.body.style.overflow,returnTo:document.activeElement,busy:false};
 renderFrame(root);
 document.body.style.overflow='hidden';root.hidden=false;root.scrollTop=0;
 const find=q=>root.querySelector(q),pane=find('.g-pane'),tabs=find('.g-tabs'),msg=find('.g-msg');
 const say=s.say=(t,bad=false)=>{msg.textContent=t;msg.classList.toggle('g-error',bad)};
 const closeBtn=find('[data-g=close]');closeBtn.onclick=back;closeBtn.focus({preventScroll:true});
 s.keys=e=>{
  if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();back()}
  if(e.key==='Tab'){
   const all=[...root.querySelectorAll('button:enabled,input:enabled,textarea:enabled,select:enabled,summary')].filter(x=>x.offsetWidth);
   if(!all.length){e.preventDefault();return}
   const start=all[0],end=all[all.length-1];
   if(!root.contains(document.activeElement)||e.shiftKey&&document.activeElement===start||!e.shiftKey&&document.activeElement===end){
    e.preventDefault();(e.shiftKey?end:start).focus()
   }
  }
 };
 document.addEventListener('keydown',s.keys,true);
 let engine, state=empty(),rules=parse(''),page='scan',message=options.text||'',results=[],textResult,delta,permissions;
 const current=()=>assert(s===active,'Окно закрыто.');
 const store=async(...args)=>{
  current();
  if(args[0]==='rules'){
   const before=state.rules;
   args[1]=mobile?{...args[1],before}:{...args[1],expected:await hash(new Blob([before]))};
   current();
  }
  const v=await s.store(...args);current();
  if(['put','remove','rules','access380'].includes(args[0]))changes?.postMessage('changed');
  return v;
 };
 s.invalidate=()=>{
  if(s.busy){s.refreshPending=true;return}
  run(async()=>{
   if(page==='security')await inspectSecurity(false);
   await reload();draw(page);
   if(!rules.invalid)say('В другом окне изменены правила или хранилище. Данные обновлены.');
  });
 };
 async function reload(){
  const previous=state.rules;
  state=await store('list');
  if(previous!==state.rules){results=[];textResult=null}
  try{rules=parse(state.rules)}catch{
   rules=parse('');rules.invalid=true;
   say('Добавленная база повреждена. Откройте «Базы» и замените или сбросьте её.',true);
  }
  const metric=(n,label)=>div('g-metric',el('b',String(n)),el('span',label));
  find('.g-metrics').replaceChildren(metric(state.history.length,'События'),metric(state.items.filter(i=>i.kind==='quarantine').length,'Карантин'),metric(state.items.filter(i=>i.kind!=='quarantine').length,'Копии'));
 }
 async function log(level,title){
  const entry={level,title:clean(title).slice(0,200),at:Date.now()};
  await store('event',{entry});
 }
 async function run(fn){
  if(s.busy||active!==s)return;
  s.busy=true;say('');root.setAttribute('aria-busy','true');
  try{await fn()}
  catch(e){if(s===active){say(e.message||'Не удалось выполнить действие.',true);msg.scrollIntoView({block:'nearest'})}}
  finally{
   if(s===active){
    s.busy=false;root.removeAttribute('aria-busy');
    if(s.refreshPending){s.refreshPending=false;s.invalidate()}
   }
  }
 }
 function button(t,fn,cls='',key=''){
  const b=el('button',t,cls);b.type='button';
  if(key)b.dataset.g=key;
  b.onclick=()=>run(fn);return b;
 }
 function picker(label,key,multiple,fn,cls=''){
  const input=el('input');input.type='file';input.multiple=multiple;input.hidden=true;input.dataset.g=key;
  input.onchange=()=>{
   const files=[...input.files];input.value='';
   if(files.length)run(()=>fn(files));
  };
  return div('g-picker',button(label,()=>input.click(),cls),input);
 }
 const save=async(name,blob)=>{
  current();
  if(mobile)return await window.saveGuard376(name,blob);
  await download(name,blob);
  return true;
 };
 const record=async(kind,name,blob,meta,expected)=>{
  assert(blob.size<=cap,'Для хранилища доступно до 12 МиБ на запись.');
  // A File may be backed by a temporary Android document grant. Persist independent bytes.
  if(kind==='quarantine')blob=new Blob([await blob.arrayBuffer()],{type:'application/octet-stream'});
  const digest=await hash(blob);
  assert(!expected||digest===expected,'После проверки файл изменился. Проверьте заново.');
  return store('put',{kind,name:clean(name),blob,hash:digest,meta});
 };
 const badge=(level,label=statusNames[level])=>el('span',label,'g-tag g-'+level);
 function report(r){
  const list=el('ul');
  for(const reason of r.reasons)list.append(el('li',reason));
  const out=div('g-report',badge(r.level),list);
  if(r.hash)out.append(el('small','SHA-256 · '+r.hash));
  return out;
 }
 const isolated=h=>state.items.some(i=>i.kind==='quarantine'&&i.hash===h);
 async function checkFiles(files){
  // Discard all previews and export actions even when the new selection is rejected.
  results=[];draw('scan');
  assert(files.length<=32,'Выберите до 32 файлов за один раз.');
  await reload();assert(!rules.invalid,'Сначала замените повреждённую базу.');
  const before=state.rules;
  let stop=false;
  for(const file of files){
   current();
   if(stop)break;
   say('ClamAV · файл '+(results.length+1)+' из '+files.length+' · загружаю базы и проверяю содержимое…');
   if(results.length+1<files.length){
    const cancel=el('button','Остановить после файла');cancel.type='button';
    cancel.onclick=()=>{stop=true;say('Завершаю проверку текущего файла…')};
    msg.append(' ',cancel);
   }
   const r=await av.scan(file,rules);
   results.push({file,r});
   await log(r.level,'Файл · '+file.name);
  }
  await reload();draw('scan');
  if(before!==state.rules){
   say('Список правил изменился. Повторите проверку файлов.',true);return;
  }
  const missed=results.filter(({r})=>!['info','high'].includes(r.antivirus)||r.level==='unknown'||r.document?.complete===false).length;
  say('Обработано файлов · '+results.length+' из '+files.length+(stop?' · Остановлено':'')+(missed?' · Неполная проверка · '+missed:''),!!missed);
 }
 async function checkMessage(){
  assert(message.trim(),'Вставьте сообщение или адрес сайта.');
  await reload();assert(!rules.invalid,'Сначала замените повреждённую базу.');textResult=core.text(message,rules);
  await log(textResult.level,'Проверка сообщения или ссылки');
  await reload();draw('scan');
 }
 function engineBox(details){
  const name='ClamAV'+(engine.version?' · '+String(engine.version).replace(/^ClamAV[ /]*/,''):'');
  const label=!engine.ready?'Недоступен':!engine.dated?'Проверьте дату daily':
    engine.stale?'Обновите daily':engine.full?'Полный набор баз':'Базовый набор';
  const stateLabel=el('span',label,'g-engine-state'+(!engine.ready||!engine.full||engine.stale?' g-limited':''));
  const line=row(heading(name),stateLabel);
  const block=div('g-engine',line);
  if(engine.reason)block.append(note(engine.reason));
  if(!details){
   block.append(button('Базы и самопроверка',async()=>{engine=await av.status();draw('rules')},'','avDetails'));
   return block;
  }
  if(engine.databases.length)block.append(el('small','Установлены · '+engine.databases.map(x=>clean(typeof x==='string'?x:x.name)).join(' · ')));
  block.append(note('ClamAV проверяет содержимое файлов и поддерживаемых архивов. Самопроверка использует безвредную метку и отдельное контрольное правило. Она не оценивает свежесть баз.'));
  const actions=row(button('Самопроверка',async()=>{
   say('Запускаю ClamAV и проверяю контрольную метку…');
   let message;
   try{message=await av.selftest()}
   catch(e){await log('unknown','ClamAV · самопроверка не пройдена');throw e}
   await log('info','ClamAV · самопроверка пройдена');
   await reload();draw('rules');say(message);
  },'g-main','avTest'),button('Проверить установку',async()=>{engine=await av.status();draw('rules')},'','avRefresh'));
  if(mobile){
   block.append(note('Добавляйте по одному файлу main.cvd, daily.cvd или bytecode.cvd с устройства. Базы ClamAV общие для всех профилей. Для полной базы может потребоваться больше памяти.'));
   actions.append(button('Установить CVD',async()=>{
    if(!confirm('Выбрать подписанную базу ClamAV с устройства? Она будет доступна всем профилям.'))return;
    say('Выберите базу. Проверка подписи и загрузка займут некоторое время…');
    const result=await av.install();
    if(result.cancelled){say('Выбор базы отменён.');return}
    if(result.ok!==true)throw Error(result.reason||'База не установлена.');
    results=[];engine=await av.status();
    await log('info','ClamAV · установлена база');
    await reload();draw('rules');say('База установлена. Повторите проверку файлов.');
   },'','avInstall'));
  }else block.append(note('Для обновления закройте Mango и поместите официальные файлы main.cvd, daily.cvd, bytecode.cvd и их подписи в ClamAV/database рядом с папкой app. Сохраните предыдущие базы отдельно.'));
  block.append(actions);
  return block;
 }
 function officeTools(card,r){
  const doc=r.document,tools=row(),box=div('g-office381');
  const engineState=r.antivirus==='info'?'нет совпадений':r.antivirus==='high'?'обнаружение':'см. результат';
  box.append(row(el('strong',doc.summary),el('small','ClamAV · '+engineState)));
  const blocked=isolated(r.hash)||!r.hash||r.antivirus!=='info'||rules.hashes.includes(r.hash);
  const exportFile=async(name,blob,kind)=>{
   const done=await save(name,blob);
   current();
   if(done)await log('info','Проверка документа · '+kind);
   say(done?'Файл передан для сохранения. Исходный документ не изменён.':'Сохранение отменено.');
  };
  if(!blocked&&doc.complete&&doc.text){
   const preview=el('details');
   preview.dataset.g='docPreview381';
   preview.append(el('summary','Показать извлечённый текст'),el('pre',doc.text));
   box.append(preview,note('Новая копия содержит только показанный текст. Оформление, изображения, формулы, макросы и активные ссылки не переносятся. Проверьте адреса и личные данные перед отправкой.'));
   const copy=async word=>{
    const latest=await store('list');
    assert(latest.rules===state.rules&&!latest.items.some(i=>i.kind==='quarantine'&&i.hash===r.hash),
     'Изменились правила или карантин. Проверьте документ ещё раз.');
    if(!confirm('Сохранить только извлечённый текст в новом файле '+(word?'DOCX':'TXT')+'? Исходный документ останется на месте.'))return;
    const blob=word?window.MangoDocuments381.cleanWord(doc.text):new Blob([doc.text],{type:'text/plain;charset=utf-8'});
    await exportFile(word?'Mango-Document.docx':'Mango-Document.txt',blob,word?'копия DOCX':'копия TXT');
   };
   tools.append(button('Копия DOCX',()=>copy(true),'g-main','docWord381'),
    button('Копия TXT',()=>copy(false),'','docText381'));
  }else box.append(note(['unknown','warn'].includes(r.antivirus)?'ClamAV не закончил проверку содержимого. Устраните причину и выберите файл повторно.':blocked?'Просмотр и копирование ограничены результатом проверки или карантином.':
   'Нет доступного текста для копии. Для старых и зашифрованных форматов доступен только отчёт.'));
  tools.append(button('Сохранить отчёт',()=>exportFile('Mango-Document-Report.txt',
   new Blob([window.MangoDocuments381.report(r)],{type:'text/plain;charset=utf-8'}),'отчёт TXT'),'','docReport381'));
  box.append(tools);card.append(box);
 }
 function scanPage(){
  const input=el('textarea');input.placeholder='Вставьте ссылку или текст письма';input.rows=3;input.value=message;
  input.setAttribute('aria-label','Ссылка или сообщение');input.dataset.g='message';
  input.oninput=()=>{message=input.value;textResult=null;find('.g-text-result')?.replaceChildren()};
  const area=div('g-text-result');
  if(textResult)area.append(report(textResult));
  const cards=div('g-grid',
   div('g-card',heading('Файлы и вложения'),note('До 32 файлов по 32 МиБ. ClamAV и правила Mango проверяют содержимое без запуска файла.'),
    row(picker('Выбрать файлы','files',true,checkFiles,'g-main'),el('small','База · '+rules.name)),
    div('g-formats381',row(el('b','W'),el('b','X'),el('b','P')),div('',el('strong','Документы Office'),note('Макросы, вложения, внешние связи и копия текста.')))),
   div('g-card',heading('Ссылки и сообщения'),input,row(button('Проверить текст',checkMessage,'g-main','analyze'),button('Очистить',()=>{message='';textResult=null;draw('scan')})),area));
  const office=results.some(x=>x.r.document);
  if(!office)pane.append(engineBox(false),cards);
  for(const {file,r} of results){
   const card=div('g-card',row(heading(clean(file.name)),note(size(file.size))),report(r));
   if(r.document)officeTools(card,r);
   if(r.hash&&isolated(r.hash))card.append(note('Совпадает с записью в карантине. Предпросмотр в почте заблокирован.'));
   else if(r.hash&&file.size<=cap)card.append(button('В карантин',async()=>{
    if(!confirm('Изолировать копию в Mango и заблокировать предпросмотр совпадающих вложений? Исходный файл на устройстве останется на месте.'))return;
    await record('quarantine',file.name,file,[],r.hash);
    await log('warn','В карантине · '+file.name);await reload();draw('vault');
   },'','isolate'));
   else if(r.hash)card.append(note('Для помещения в карантин выберите файл до 12 МиБ.'));
   pane.append(card);
  }
  if(results.length)pane.append(button('Очистить результаты',()=>{results=[];draw('scan')}));
  if(office)pane.append(engineBox(false),cards);
 }
 function showDelta(d){
  const report=div('g-report',heading('Сравнение с копией'),note('Без изменений · '+d.same));
  for(const [key,label] of [['changed','Изменились'],['added','Добавились'],['removed','Отсутствуют']]){
   const list=d[key];
   report.append(el('b',label+' · '+list.length));
   for(const n of list.slice(0,30))report.append(el('small',clean(n)));
   if(list.length>30)report.append(note('Ещё '+(list.length-30)));
  }
  return report;
 }
 async function compare(i,files){
  let d;
  if(i.kind==='project')d=await store('compare',{id:i.id});
  else{
   const content=await store('get',{id:i.id});
   assert(content&&await hash(content)===i.hash,'Копия повреждена. Сравнение остановлено.');
   d=await zip.compare(files,(await store('meta',{id:i.id})).meta);
  }
  delta={id:i.id,result:d};
  const count=d.changed.length+d.added.length+d.removed.length;
  await log(count?'warn':'info','Сравнение с копией · отличий '+count);
  await reload();draw('projects');
  find('[data-g=delta]').scrollIntoView({block:'nearest'});
 }
 function item(i){
  const q=i.kind==='quarantine';
  const card=div('g-card',row(heading(clean(i.name)),note(size(i.size)+' · '+stamp(i.at))),el('small','SHA-256 · '+i.hash));
  const buttons=row();
  if(i.kind==='project')buttons.append(button('Сравнить с проектом',()=>compare(i), 'g-main','compare'));
  if(i.kind==='backup')buttons.append(picker('Выбрать для сравнения','compareFiles',true,files=>compare(i,files),'g-main'));
  buttons.append(button(q?'Восстановить как .bin':'Скачать ZIP',async()=>{
   if(q&&!confirm('Сохранить отдельную копию как .bin? Не запускайте её. Запись останется в карантине.'))return;
   const blob=await store('get',{id:i.id});
   assert(blob&&await hash(blob)===i.hash,'Контрольная сумма не совпала. Выгрузка остановлена.');
   if(await save((q?'Mango-Isolated-':'Mango-Backup-')+i.id.slice(0,12)+(q?'.bin':'.zip'),blob)){
    await log(q?'warn':'info',q?'Выгрузка из карантина в .bin':'Выгрузка резервной копии');
    say(mobile?'Копия сохранена.':'Проверьте файл в папке загрузок.');
   }else say('Сохранение отменено. Запись осталась на месте.');
  },'','restore'),button(q?'Снять изоляцию':'Удалить копию',async()=>{
   if(!confirm(q?'Удалить копию в карантине и снять блокировку по её отпечатку? Для восстановления сначала сохраните .bin.':'Удалить только эту резервную копию из Mango? Отменить это действие нельзя.'))return;
   await store('remove',{id:i.id,hash:i.hash,approved:true});await log('info',q?'Запись карантина удалена':'Копия удалена');
   await reload();draw(q?'vault':'projects');
  },'g-danger','remove'));
  card.append(buttons);
  if(delta?.id===i.id){const box=showDelta(delta.result);box.dataset.g='delta';card.append(box)}
  return card;
 }
 function storagePage(q){
  const rows=state.items.filter(i=>(i.kind==='quarantine')===q);
  const h=div('g-card',heading(q?'Карантин':'Защита проектов'));
  if(q){
   h.append(note('Здесь хранятся изолированные копии до 12 МиБ. В почте Mango совпадение SHA-256 блокирует предпросмотр. Исходные файлы за пределами Mango остаются на месте.'),
    button('Проверить файл',()=>draw('scan'),'g-main'));
  }else{
   const group=row();
   if(!mobile)group.append(button('Создать копию проекта',async()=>{
    say('Собираю снимок проекта…');
    await store('project');await log('info','Копия текущего проекта');await reload();draw('projects');
   },'g-main','project'));
   group.append(picker('Сделать копию файлов','backupFiles',true,async files=>{
    say('Создаю ZIP и вычисляю контрольные суммы…');
    const {blob,manifest}=await zip.create(files);
    await record('backup','Подборка · '+manifest.length+' · '+manifest[0].name,blob,manifest);
    await log('info','Копия подборки · '+manifest.length);await reload();draw('projects');
   },mobile?'g-main':''));
   if(!mobile)h.append(note('Проект Mango · до 1 500 доступных текстовых файлов по 2 МиБ, всего до 24 МиБ. Служебные папки, секреты и двоичные файлы не включаются.'));
   h.append(note('Подборка · до 128 файлов с разными именами, всего до 11 МиБ. Для сравнения повторно выберите тот же набор. Для восстановления выгрузите ZIP и распакуйте его в новую папку.'),group);
  }
  h.append(el('small','Занято в хранилище · '+size(state.items.reduce((n,i)=>n+i.size,0))+' из 128 МиБ'));
  pane.append(h);
  if(!rows.length)pane.append(div('g-empty',heading(q?'Карантин пуст':'Сохранённых копий нет'),note(q?'После проверки можно изолировать копию файла.':'Сделайте снимок до изменения файлов.')));
  for(const i of rows)pane.append(item(i));
 }
 function parseApps(raw){
  assert(typeof raw==='string'&&raw.length<=4*MB,'Нужен отчёт разрешений до 4 МиБ.');
  const list=window.MangoImport380.parseJSON(raw,4*MB);
  assert(Array.isArray(list)&&list.length<=5000,'Ожидается список приложений Android.');
  return list.map(a=>{
   assert(a&&typeof a.label==='string'&&typeof a.packageName==='string'&&[a.requested,a.granted].every(x=>Array.isArray(x)&&x.length<=1500&&x.every(y=>typeof y==='string')),'Некорректная запись в отчёте.');
   return {label:clean(a.label),packageName:clean(a.packageName),requested:[...new Set(a.requested)],granted:[...new Set(a.granted)]};
  });
 }
 function sensitive(p){
  return /^android\.permission\.(?:ACCESS_(?:BACKGROUND|FINE|COARSE)_LOCATION|CAMERA|RECORD_AUDIO|READ_(?:SMS|PHONE_STATE|CALL_LOG|CONTACTS|CALENDAR|MEDIA_\w+|EXTERNAL_STORAGE)|WRITE_(?:CONTACTS|CALL_LOG|EXTERNAL_STORAGE)|SEND_SMS|RECEIVE_SMS|MANAGE_EXTERNAL_STORAGE|QUERY_ALL_PACKAGES|REQUEST_INSTALL_PACKAGES|SYSTEM_ALERT_WINDOW|CALL_PHONE|BODY_SENSORS)$/.test(p);
 }
 async function apps(raw){
  const values=parseApps(raw);
  assert(values.length,'Система не вернула список приложений. Попробуйте снова или откройте отчёт вручную.');
  permissions=values;
  const total=permissions.filter(a=>a.granted.some(sensitive)).length;
  await log(total?'warn':'info','Приложения с чувствительными разрешениями · '+total);
  await reload();draw('apps');
 }
 function appsPage(){
  const card=div('g-card',heading('Разрешения Android'),note('Анализируем запрошенные и выданные права, которые показывает Android. Список приложений ограничен системой. Уточняйте доступ в настройках устройства. Наличие разрешения само по себе не означает угрозу.'));
  const tools=row();
  if(mobile)tools.append(button('Проверить приложения',()=>apps(window.MangoPost.permissions()),'g-main','permissions'));
  else card.append(note('На телефоне откройте «Защита» → «Разрешения», проверьте приложения и сохраните отчёт. Перенесите его на ПК удобным способом.'));
  tools.append(picker('Открыть отчёт JSON','appsFile',false,async files=>{
   assert(files[0].size<=4*MB,'Отчёт больше 4 МиБ.');
   await apps(await window.MangoImport380.readText(files[0],4*MB));
  }));
  if(permissions)tools.append(button('Сохранить отчёт',async()=>{
   if(confirm('В отчёте будут названия приложений и их разрешения. Сохранить JSON?')){
    const body=new Blob([JSON.stringify(permissions)],{type:'application/json'});
    assert(body.size<=4*MB,'Отчёт превышает 4 МиБ.');
    const done=await save('Mango-Android.json',body);
    say(done?'Отчёт передан для сохранения.':'Сохранение отменено.');
   }
  },'','appsExport'));
  card.append(tools);pane.append(card);
  if(!permissions)return;
  const search=el('input');search.type='search';search.placeholder='Поиск по приложению или праву';search.setAttribute('aria-label',search.placeholder);
  const list=div('g-list');
  const paint=()=>{
   const q=search.value.toLowerCase().trim();
   const rows=permissions.filter(a=>[a.label,a.packageName,...a.requested].join(' ').toLowerCase().includes(q));
   rows.sort((a,b)=>b.granted.filter(sensitive).length-a.granted.filter(sensitive).length||a.label.localeCompare(b.label));
   list.replaceChildren(note('Приложений · '+rows.length));
   for(const a of rows.slice(0,150)){
    const details=el('details','','g-card'),summary=el('summary',a.label+'  ');
    const count=a.granted.filter(sensitive).length;
    summary.append(badge(count?'warn':'info','Чувствительных прав · '+count));
    details.append(summary,el('small',a.packageName));
    details.ontoggle=()=>{
     if(!details.open||details.children.length>2)return;
     const group=div('g-report');
     for(const p of a.requested){
      const granted=a.granted.includes(p);
      group.append(row(badge(granted&&sensitive(p)?'warn':'info',granted?'Выдано':'Запрошено'),el('span',clean(p.replace(/^android\.permission\./,'')))));
     }
     details.append(group);
    };
    list.append(details);
   }
   if(rows.length>150)list.append(note('Показаны первые 150 приложений. Уточните поиск.'));
  };
  search.oninput=paint;card.append(search);pane.append(list);paint();
 }
 function rulesPage(){
  pane.append(engineBox(true));
  const card=div('g-card',heading('Локальные правила'),note('Встроены проверки типов и имён файлов, структуры ZIP, подозрительных ссылок, текста и тестового отпечатка EICAR. Списка всех известных вирусов в комплекте нет.'),
   row(badge('info',rules.name),note('SHA-256 · '+rules.hashes.length+'   /   Домены · '+rules.domains.length)),
   note('Импортируйте доверенный файл UTF-8 до 2 МиБ и 30 000 записей. По одному домену или SHA-256 в строке, либо JSON по образцу. Домены включают поддомены. При импорте заменяется только ваш список.'));
  const actions=row(picker('Обновить из файла','rulesFile',false,async files=>{
   const file=files[0];assert(file.size<=core.MAX_RULES_BYTES,'База больше 2 МиБ.');
   const value=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
   const parsed=core.parseRules(value);
   assert(parsed.hashes.length+parsed.domains.length,'Список пуст.');
   if(!confirm('Заменить локальный список? Новых записей SHA-256: '+parsed.hashes.length+', доменов: '+parsed.domains.length+'.'))return;
   await store('rules',{value});results=[];textResult=null;
   await log('info','Обновлена локальная база');await reload();draw('rules');say('Правила обновлены. Повторите проверку файлов.');
  },'g-main'),button(state.rules?'Скачать свой список':'Скачать образец',async()=>{
   const sample={name:'Проверка',hashes:[],domains:['example.invalid']};
   const contents=state.rules||JSON.stringify(sample,null,2);
   const format=contents.trim().startsWith('{')?'json':'txt';
   if(!await save('Mango-Rules.'+format,new Blob([contents],{type:'text/plain'})))say('Сохранение отменено.');
  }));
  if(state.rules)actions.append(button('Вернуть встроенные',async()=>{
   if(!confirm('Удалить добавленный список из этого профиля?'))return;
   await store('rules',{value:''});results=[];textResult=null;
   await log('info','Сброшен локальный список');await reload();draw('rules');
  },'g-danger','resetRules'));
  card.append(actions);pane.append(card);
 }
 function journalPage(){
  pane.append(div('g-card',heading('История проверок'),note('Последние 100 событий профиля. Текст сообщений и адреса из поля проверки не записываются.')));
  if(!state.history.length)pane.append(div('g-empty',note('Здесь появятся результаты проверок.')));
  for(const e of state.history)pane.append(div('g-event',badge(e.level,e.level==='info'?'Запись':statusNames[e.level]),el('span',e.title),el('small',stamp(e.at))));
 }
 let report380;
 async function inspectSecurity(recordEvent=true){
  say('Проверяю настройки и файлы программы…');
  engine=await av.status();
  current();
  report380=await window.MangoSecurity380.inspect({mobile,profile,store,engine,hash});
  current();
  if(recordEvent){
   const count=report380.checks.filter(x=>!x.ok).length;
   await log(count?'warn':'info','Самопроверка защиты · требуют внимания '+count+' из '+report380.checks.length);
  }
  say('');
 }
 async function refreshSecurity(recordEvent=true){
  await inspectSecurity(recordEvent);await reload();draw('security');
 }
 function securityPage(){
  window.MangoSecurity380.render(pane,{el,div,heading,note,row,button,picker,save,parse,assert,badge,
   state,hash,record,store,say,log,current,mobile,profile,report:report380,refresh:refreshSecurity,
   show:async which=>{await reload();draw(which)}});
 }
 function draw(which){
  current();page=which;
  pane.replaceChildren();tabs.replaceChildren();
  for(const [k,label] of [['scan','Проверка'],['security','Безопасность'],['vault','Карантин'],['projects','Проекты'],['apps','Разрешения'],['rules','Базы'],['journal','Журнал']]){
   const b=button(label,async()=>{if(k==='security')return refreshSecurity();await reload();if(k==='rules')engine=await av.status();draw(k)},'',k);
   b.setAttribute('aria-pressed',String(page===k));tabs.append(b);
  }
  ({scan:scanPage,security:securityPage,vault:()=>storagePage(true),projects:()=>storagePage(false),apps:appsPage,rules:rulesPage,journal:journalPage})[page]();
 }
 await run(async()=>{
  const adapter=mobile?await mobileStore(profile):desktopStore();
  if(active!==s){adapter.close?.();return}
  s.store=adapter;
  engine=await av.status();
  await reload();draw('scan');
  if(!window.MangoImport380?.selfTest()?.ok){
   await log('warn','Самопроверка импорта не пройдена.');
   say('Проверка импорта не пройдена. Проверьте установку Mango.',true);
  }
  if(options.file)await checkFiles([options.file]);
  else if(message.trim())await checkMessage();
 });
}
async function desktop(options={}){
 if(!state37)await refresh();
 return open({root:document.getElementById('guard376'),...options});
}
async function attachment(file){
 const db=desktopStore(),state=await db('list');
 const r=await av.scan(file,parse(state.rules));
 const latest=await db('list');
 assert(state.rules===latest.rules,'Список правил изменился. Проверьте вложение повторно.');
 const blocked=latest.items.some(i=>i.kind==='quarantine'&&i.hash===r.hash);
 await db('event',{entry:{level:blocked?'high':r.level,title:('Вложение · '+clean(file.name)).slice(0,200),at:Date.now()}});
 return {blocked,r};
}
window.MangoGuard376=Object.freeze({open,back,lock,desktop,attachment});
for(const b of document.querySelectorAll('[data-protect]'))b.onclick=guard(()=>desktop());
})();
