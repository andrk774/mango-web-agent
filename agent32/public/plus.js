'use strict';
const extraModes=['plugins','video','vidiq','creator','integrations','auto','agent','dataset','deep','studio','library','flow','settings'];
Object.assign(modes,{
 studio:['Gemini','Мастерская Steel Warden','Скопируйте промпт, создайте изображение в Gemini и прикрепите оригинал к заданию.'],
 library:['Файлы','Библиотека','Поиск по содержимому загруженных файлов и сохранённых страниц.'],
 flow:['Сценарии','Сценарии','Соберите цепочку из 1–6 шагов или повторите действия, записанные в браузере.'],
 settings:['Настройки','Настройки','Личные настройки этой установки Mango Web Agent.']
});
Object.assign(paths,{
 studio:'M12 2l2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6z M19 2v5m-2.5-2.5h5',
 library:'M3 5h6l2 3h10v12H3z M3 11h18',
 flow:'M3 3h6v6H3z M15 15h6v6h-6z M9 6h7a3 3 0 010 6H8a3 3 0 000 6h7',
 settings:'M3 6h4m4 0h10M3 18h10m4 0h4M9 4a2 2 0 110 4 2 2 0 110-4m6 12a2 2 0 110 4 2 2 0 110-4',
 mic:'M9 5a3 3 0 116 0v6a3 3 0 11-6 0z M5 10v1a7 7 0 0014 0v-1M12 18v4m-3 0h6'
});
let studio={files:[],settings:{zone:'UTC'},zones:['UTC'],flows:[],prompts:[]},frameTimer,blobs=[],recording,installEvent,langMap={},translation;
const hub=!!document.querySelector('meta[name="mango-hub"]');
const xbtn=(act,title,id='',cls='small',glyph='')=>'<button type="button" data-x="'+act+'" data-key="'+esc(id)+'" class="'+cls+'">'+(glyph?icon(glyph):'')+esc(title)+'</button>';
const linkBtn=(url,name)=>'<a class="button" target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">'+esc(name)+icon('ext')+'</a>';
const zones=z=>'<label>Часовой пояс<select name="zone">'+opts(Object.fromEntries(studio.zones.map(k=>[k,k])),z||studio.settings.zone)+'</select></label>';
const bytes=n=>n>1024**3?(n/1024**3).toFixed(1)+' ГБ':n>=1024**2?(n/1024**2).toFixed(1)+' МБ':Math.ceil(n/1024)+' КБ';
const statusText={pending:'В очереди',waiting:'Жду файл',ready:'Готово',retry:'Переделать',pause:'Пауза'};
const seenChanges=new Map();
function notifyChanges(){
 for(const m of state.monitors){
  if(seenChanges.has(m.id)&&seenChanges.get(m.id)<m.changes&&studio.settings.notify){
   notify('Есть изменения · '+m.name);
   if(window.Notification?.permission==='granted'){
    navigator.serviceWorker?.getRegistration().then(r=>r?r.showNotification('Mango · '+m.name,{body:m.status,icon:'icon-192.png'}):new Notification(m.name,{body:m.status})).catch(()=>{});
   }
  }
  seenChanges.set(m.id,m.changes)
 }
}
function releaseView(){
 desktop20.leave();
 device19.leave();
 live18.leave();
 media12.leave();
 control102.leave();
 academy.leave();
 brain10.leave();
 shelf95.leave();
 daily94.leave();
 mosaic93.leave();
 personal93.leave();
 p6Cleanup();p6Cleanup=()=>{};p6Dirty=()=>false;
 releaseVideo();
 stopFeed4();
 clearTimeout(frameTimer);
 if(recording)recording.cancel();
 for(const u of blobs)URL.revokeObjectURL(u);blobs=[];
}
async function binary(path,file,code){
 const data=new FormData();if(file)data.append('file',file);if(code)data.append('code',code);
 const r=await fetch('api/'+path,{method:file?'POST':'GET',body:file?data:undefined,headers:{'X-Mango':'1'},cache:'no-store'});
 if(!r.ok){const d=await r.json().catch(()=>({}));throw Error(typeof d.detail==='string'?d.detail:'Не удалось обработать файл.')}
 return file?r.json():r.blob()
}
async function download(path,name){
 return workspace101.download(path,name)
}
async function copy(s){
 if(!s.trim())throw Error('Сначала подготовьте текст.');
 try{await navigator.clipboard.writeText(s);notify('Текст скопирован')}catch{const t=document.createElement('textarea');t.value=s;document.body.append(t);t.select();const ok=document.execCommand('copy');t.remove();if(!ok)throw Error('Выделите и скопируйте текст вручную.');notify('Текст скопирован')}
}
function tabs(){return browser93.tabs()}
function decorate(k,c){
 if(k==='browser')document.querySelector('.br93').insertAdjacentHTML('afterbegin',tabs());
 if($('opts')){
  $('opts').insertAdjacentHTML('beforeend','<label>Приоритет<select name="priority">'+opts({0:'Фоновый',1:'Обычный',2:'Высокий'},c.priority??1)+'</select></label><label>Проверить наличие фразы<input name="goal" maxlength="220" value="'+esc(c.goal)+'"></label>'+(k==='monitor'?zones(c.zone):''));
  if($('q')){
   document.querySelector('.tools .grow').insertAdjacentHTML('beforebegin',xbtn('voice','Голос','q','ghost','mic'));
   if(k==='search')$('opts').insertAdjacentHTML('beforeend','<div class="span">'+xbtn('plan','Набросать план с ИИ')+'<div id="plan" class="pre"></div></div>')
  }
 }
}
function assistantBox(id){
 return '<details class="assistant"><summary>ИИ и работа с текстом</summary><div class="row toolbar"><input id="askText" class="line" placeholder="Вопрос или фраза для проверки" maxlength="500">'+xbtn('voice','Голос','askText','small','mic')+'<select id="aiLang" aria-label="Язык перевода">'+opts(langs)+'</select></div><div class="row toolbar">'+Object.entries({ask:'Ответить',summary:'Сократить',translate:'Перевести',check:'Сравнить источники',post:'Черновик поста'}).map(([a,t])=>xbtn('ai-'+a,t,id)).join('')+(current?xbtn('verify','Найти цитату',id):'')+'</div><div id="aiOutput" class="pre" role="status"></div><div class="row toolbar">'+xbtn('copyai','Скопировать')+xbtn('shareai','Поделиться')+'</div><small>ИИ видит ограниченный фрагмент. Сверяйте ответы с оригиналом.</small></details>'
}
function enhance(j){
 const r=j.result||{},pending=['running','queued'].includes(j.state);
 if(pending){document.querySelector('.pulse').outerHTML='<progress max="100" value="'+(j.percent||0)+'"></progress><small>Оценка выполнения · '+(j.percent||0)+'%</small>';return}
 const bar=main.querySelector(':scope > .toolbar');
 if(!bar)return;
 bar.insertAdjacentHTML('beforeend',xbtn('pin',j.pinned?'Открепить':'Закрепить',j.id));
 if(!['error','cancelled'].includes(j.state)){
  bar.insertAdjacentHTML('beforeend',['pdf','xlsx','docx'].map(k=>xbtn('report',k.toUpperCase(),k)).join('')+xbtn('draft','Поделиться'));
  bar.insertAdjacentHTML('afterend',assistantBox(j.id)+'<div id="draftBox"></div>')
 }
 if(r.stages)bar.insertAdjacentHTML('afterend',details('Этапы сценария',r.stages.map((s,i)=>'<p><b>'+(i+1)+' · '+modes[s.mode][0]+'</b></p>'+listing(s.urls)+pre(s.answer)).join('')));
 if(r.verification)bar.insertAdjacentHTML('afterend','<div class="panel">'+(r.verification.matched?'Фраза найдена':'Фраза не найдена')+' · '+esc(r.verification.goal)+'</div>');
 if(r.visual)bar.insertAdjacentHTML('afterend','<div class="compare">'+['before','after'].filter(k=>r.visual[k]).map(k=>'<div><small>'+(k==='before'?'Было':'Стало')+'</small><img alt="'+k+'" src="data:image/jpeg;base64,'+r.visual[k]+'"></div>').join('')+'</div>');
 if(!j.screen)return;
 const v=document.querySelector('.viewer');
 v.insertAdjacentHTML('afterbegin',tabs());
 $('screen').insertAdjacentHTML('beforebegin','<div class="row livebar"><label class="row"><input id="liveFeed" type="checkbox" checked> Живой просмотр</label><small id="feed4" aria-live="off"></small><div class="grow"></div>'+xbtn('full','На весь экран')+xbtn('vision','Читать текст')+xbtn('capture','В файлы')+xbtn('record','Сохранить шаги')+'</div><div id="ocrResult" class="pre"></div>');
 $('instruction').parentElement.insertAdjacentHTML('afterend',xbtn('voice','Голос','instruction','small','mic'));
 v.onkeydown=e=>{if(e.key==='Enter'&&e.target.id==='value'&&!e.isComposing)v.querySelector('[data-a="control"]').click()};
 connectStream4(j,v)
}
function uploadWidget(id='',single=false){
 return '<label class="drop">'+icon('library')+'<span>'+(single?'Прикрепить результат':'Выберите или перетащите файлы')+'</span><input type="file" aria-label="Загрузить" data-upload="'+esc(id)+'" '+(single?'':'multiple')+' accept="image/png,image/jpeg,image/webp'+(single?'':',.txt,.md,.json,.csv,.pdf,.docx,.xlsx')+'"></label>'
}
function studioUI(){
 const done=studio.prompts.filter(p=>p.state==='ready').length;
 return title(mode)+'<section class="strip"><div><b>Steel Warden · '+done+' / '+studio.prompts.length+'</b><progress max="'+studio.prompts.length+'" value="'+done+'"></progress></div>'+linkBtn('https://gemini.google.com/app','Открыть Gemini')+xbtn('studioZip','Скачать ZIP')+(hub?linkBtn('/','Архивы игры'):'')+'</section><div class="row toolbar"><input id="promptSearch" class="line" placeholder="Название или код"><select id="promptStatus" aria-label="Статус">'+opts({'':'Все статусы',...statusText})+'</select>'+xbtn('nextprompt','Следующий','', 'small','right')+'</div><details><summary>Добавить промпт</summary><form id="addPrompt" class="column panel"><input name="name" required maxlength="90" placeholder="Название"><textarea name="prompt" required maxlength="5000" placeholder="Промпт для Gemini"></textarea><button class="primary">Добавить</button></form></details><div id="queue"></div>'
}
function drawQueue(){
 const q=$('promptSearch').value.trim().toLowerCase(),s=$('promptStatus').value;
 $('queue').innerHTML=studio.prompts.filter(p=>(!s||p.state===s)&&(p.name+' '+p.id+' '+p.area).toLowerCase().includes(q)).map((p,i)=>{
 const files=studio.files.filter(f=>f.code===p.id);
 return '<details class="panel prompt" '+(i===0?'open':'')+'><summary><span class="pill '+(p.state==='ready'?'done':'')+'">'+esc(statusText[p.state])+'</span> '+esc((p.id.length<10?p.id+' · ':'')+p.name)+' <small>'+esc(p.area)+'</small></summary>'+pre(p.prompt)+(p.qa?'<p class="hint">'+esc(p.slot)+' · '+esc(p.qa)+'</p>':'')+'<div class="row toolbar">'+xbtn('copyPrompt','Скопировать промпт',p.id,'primary')+'<select aria-label="Состояние" data-state="'+p.id+'">'+opts(statusText,p.state)+'</select>'+uploadWidget(p.id,true)+(p.id.length===20?xbtn('delPrompt','Удалить',p.id):'')+'</div>'+files.map(f=>xbtn('file',f.name,f.id)).join('')+'</details>'
 }).join('')||'<div class="empty">Нет совпадений</div>'
}
function libraryUI(){
 const f=studio.files,images=f.filter(v=>v.dims?.length);
 return title(mode)+'<form class="row" id="docsSearch"><input name="query" required maxlength="650" class="line" placeholder="Найти в документах и истории"><button class="primary">'+icon('search')+'Найти</button></form><div id="matches"></div><div id="fileDetail"></div><section class="strip">'+uploadWidget()+'<div><b>'+f.length+' / 100 файлов · '+bytes(f.reduce((s,v)=>s+v.size,0))+'</b><p class="hint">До 12 МБ на файл · PDF, DOCX, XLSX, текст и изображения</p></div></section>'+(images.length>1?'<details><summary>Сравнить изображения</summary><div class="row toolbar">'+['left','right'].map((k,i)=>'<select id="'+k+'" aria-label="'+k+'">'+opts(Object.fromEntries(images.map(o=>[o.id,o.name])),images[i].id)+'</select>').join('')+xbtn('compare','Сравнить')+'</div><div class="compare" id="pair"></div></details>':'')+'<div id="files">'+f.map(v=>'<div class="job"><span class="sq">'+icon(v.dims?.length?'studio':'fetch')+'</span><button class="jobmain" data-x="file" data-key="'+v.id+'"><b>'+esc(v.name)+'</b><small>'+esc([v.code,v.dims?.join(' × '),bytes(v.size),time(v.created)].filter(Boolean).join(' · '))+'</small></button>'+xbtn('download','Скачать',v.id)+xbtn('remove','Удалить',v.id,'small danger')+'</div>').join('')+'</div>'
}
async function imageFile(id,target){
 const b=await binary('files/'+id);
 if(!target.isConnected||!b.type.startsWith('image/'))return;
 const url=URL.createObjectURL(b);blobs.push(url);const img=new Image();img.alt='Mango';img.src=url;target.append(img);if(target.id==='photoView'){for(let i=0;i<8;i++){const c=img.cloneNode();c.alt='';target.append(c)}}
}
async function showFile(id){
 if(mode!=='library')await go('library');
 const f=studio.files.find(v=>v.id===id),box=$('fileDetail');if(!f||!box)return;
 const r=await api('files/'+id+'/text');
 if(!box.isConnected)return;
 box.innerHTML='<div class="panel"><div class="row"><h3>'+esc(f.name)+'</h3><div class="grow"></div>'+xbtn('closeFile','Закрыть')+'</div><div id="photoView"></div><div class="row toolbar">'+(f.dims?.length?xbtn('ocr','Распознать текст',id)+xbtn('tile','Проверить стыки')+(hub?linkBtn('/forma/#mango=photo-'+id,'В Forma 3D')+linkBtn('/forma/#mango=skin-'+id,'Как текстуру'):''):'')+xbtn('download','Скачать',id)+'</div><div id="documentText" class="pre">'+esc(r.text)+'</div>'+assistantBox(id)+'</div>';
 box.scrollIntoView({block:'nearest'});if(f.dims?.length)await imageFile(id,$('photoView'))
}
let steps=[];
function flowUI(c){
 steps=c.flow||[{mode:'search',q:''},{mode:'table'}];
 return title(mode)+'<form class="row" id="propose"><input name="query" class="line" maxlength="600" required placeholder="Например, собери таблицу про Blender"><button>Предложить шаги</button></form><p class="hint">Черновик по ключевым словам и адресам. Перед запуском проверьте шаги.</p><form id="flow"  class="composer"><label>Название<input name="name" required maxlength="90" placeholder="Моё исследование" value="'+esc(c.name)+'"></label><div id="stepList"></div><p class="hint">Если оставить адрес пустым, шаг получит ссылки с предыдущего шага. Для поиска нужна тема.</p><div class="row tools">'+xbtn('add','Шаг','','','plus')+xbtn('demoFlow','Пример')+'<div class="grow"></div><button name="kind" value="save">Сохранить</button><button class="primary" name="kind" value="run">Запустить</button></div></form><h2 class="sectionhead">Мои сценарии</h2>'+studio.flows.map(f=>'<div class="panel"><div class="row"><b>'+esc(f.name)+'</b><div class="grow"></div>'+xbtn('editFlow','Изменить',f.id)+xbtn('runFlow','Запустить',f.id)+xbtn('delFlow','Удалить',f.id,'small danger')+'</div><p class="hint">'+f.steps.map(s=>modes[s.mode][0]).join(' → ')+'</p></div>').join('')
}
function drawSteps(){
 $('stepList').innerHTML=steps.map((s,i)=>'<section class="step"><div class="row"><span class="sq">'+(i+1)+'</span><select class="line" aria-label="Тип шага" data-kind="'+i+'">'+opts(Object.fromEntries(['search','browser','fetch','research','table'].map(k=>[k,modes[k][0]])),s.mode)+'</select>'+(i?xbtn('swap','↑',i):'')+(steps.length>1?xbtn('drop','Удалить',i):'')+'</div><div class="formgrid">'+(!['browser','fetch'].includes(s.mode)?'<input class="topic" maxlength="600" placeholder="Тема" value="'+esc(s.q)+'">':'')+(s.mode!=='search'?'<textarea rows="2" class="urls" placeholder="HTTPS · адрес на строку">'+esc(s.urls?.join('\n'))+'</textarea>':'')+(s.mode==='browser'?'<textarea class="ops" placeholder="Команды браузера">'+esc(s.steps?.join('\n'))+'</textarea>':'')+(s.mode==='search'?'<select class="channel" aria-label="Источник">'+opts({web:'Веб-поиск',all:'Все источники',wiki:'Википедия',news:'Hacker News',papers:'Crossref',images:'Изображения',video:'Видео'},s.channel)+'</select>':'')+(s.mode==='table'?'<input class="fields" placeholder="Поля ИИ через запятую" value="'+esc(s.fields?.join(', '))+'">':'')+'</div>'+(s.actions?.length?details('Записанные действия · '+s.actions.length,pre(s.actions.map(a=>[a.kind,a.label,a.value].join(' ')).join('\n'))):'')+(state.ai&&['research','search','browser'].includes(s.mode)?'<label class="row"><input type="checkbox" class="useAI" '+(s.ai?'checked':'')+'> Использовать ИИ</label>':'')+'</section>').join('')
}
function readSteps(){
 return [...document.querySelectorAll('.step')].map((el,i)=>{
  const val=k=>el.querySelector('.'+k)?.value||'';
  return {...steps[i],q:val('topic'),channel:val('channel')||'web',urls:lines(val('urls')),steps:lines(val('ops')),fields:val('fields').split(',').map(v=>v.trim()).filter(Boolean),ai:!!el.querySelector('.useAI')?.checked}
 })
}
function resourceUI(r){
 return [['CPU',r.cpu+' %'],['Память',bytes(r.memory)+' / '+bytes(r.capacity)],['Свободно',bytes(r.free)],['Задачи · вкладки',r.threads+' · '+r.tabs]].map(([t,n])=>'<div><small>'+t+'</small><b>'+n+'</b></div>').join('')
}
function settingsUI(){
 const s=studio.settings;
 return title(mode)+'<section class="strip" id="resource">'+resourceUI(studio.resources)+'</section><section id="health7" class="panel column"></section><form class="composer" id="prefs"><h2>Предпочтения</h2><div class="formgrid"><label>Тема<select name="theme">'+opts({auto:'Системная',light:'Светлая',dark:'Тёмная'},s.theme)+'</select></label><label>Интерфейс<select name="lang">'+opts({ru:'Русский',en:'English · beta'},s.lang)+'</select></label>'+zones(s.zone)+'<label>Хранить историю, дней<input name="retention" type="number" min="0" max="365" required value="'+s.retention+'"><small>0 — хранить до ручного удаления. От 1 до 365 — удалять по сроку, кроме закреплённых.</small></label><label>Файл GGUF для локального режима<select name="model">'+opts(Object.fromEntries(['qwen.gguf',...studio.models].map(k=>[k,k])),s.model)+'</select></label><label class="span">Стиль ответов ИИ<textarea name="memory" maxlength="600" placeholder="Например, пишите кратко, приводите источники">'+esc(s.memory)+'</textarea></label><label class="span">Разрешённые домены через запятую<input name="allowed" value="'+esc(s.allowed.join(', '))+'" placeholder="Все публичные HTTPS-сайты"></label></div><p class="hint">Список действует и для поиска. Для доступа к источникам добавьте их домены. Настройки общие для этой установки.</p><label class="row"><input name="notify" type="checkbox" '+(s.notify?'checked':'')+'> Уведомлять об изменениях при открытом приложении</label><div class="row tools"><button class="primary">Сохранить</button>'+xbtn('backup','Проверить и скачать ZIP')+'<label class="row"><input type="checkbox" id="steps7"> Включить снимки и HTML шагов</label><small id="verify7" role="status">Записи и файлы · SHA-256 · пробное восстановление в пустую базу</small>'+(installEvent?xbtn('install','Установить приложение'):'')+'</div></form><div class="panel"><h3>Подключения</h3>'+btn('mode','Интеграции','integrations','small','integrations')+'<p>Whisper · '+(studio.voice?'модель на диске':'не установлен')+' &nbsp; Tesseract · '+(studio.ocr?'установлен':'не установлен')+'</p><p>Для Mango IDE и Mango Code используйте сервер MCP из архива. Для CloudBox скачайте отчёт. Для Messenger и SocialNet подготовьте черновик и выберите приложение через «Поделиться».</p>'+(hub?'<div class="row toolbar">'+linkBtn('/Mango-Web-Agent.zip','Исходники и MCP')+linkBtn('/forma/','Forma 3D')+'</div>':'')+'</div>'
}
async function showPlus(k,c,version){
 if(k==='plugins')return pluginsView(c,version);
 if(k==='video'||k==='creator'||k==='vidiq')return videoView(k,c,version);
 if(k==='integrations'||k==='auto')return view4(k,c,version);
 if(["agent","dataset","deep"].includes(k))return view3(k,c,version);
 const data=await api('studio');if(version!==epoch)return;
 studio=data;main.innerHTML=({studio:studioUI,library:libraryUI,settings:settingsUI,flow:flowUI})[k](c);
 if(k==='studio'){drawQueue();$('promptSearch').oninput=drawQueue;$('promptStatus').onchange=drawQueue}
 if(k==='flow')drawSteps();if(k==='settings'){usage3();mangoHealth7($('health7'));mango8.dashboard($('health7'))}
}
main.addEventListener('submit',async e=>{
 const f=e.target;
 if(!['addPrompt','docsSearch','prefs','flow','propose'].includes(f.id))return;
 e.preventDefault();
 const d=Object.fromEntries(new FormData(f)),b=e.submitter;
 if(b)b.disabled=true;
 try{
  if(f.id==='propose'){
   const plan=await api('propose',d);
   if(f.isConnected){steps=plan.steps;$('flow').elements.namedItem('name').value=plan.name;drawSteps()}
   return
  }
  if(f.id==='addPrompt'){await api('prompts',d);return await go('studio')}
  if(f.id==='docsSearch'){
   const box=$('matches'),r=await api('library',d);
   box.innerHTML=r.matches.map(v=>'<div class="panel">'+(v.kind==='file'?xbtn('file',v.title,v.id):btn('job',v.title,'history','small',v.id))+pre(v.snippet)+'</div>').join('')||'<p class="hint">Ничего не найдено</p>';return
  }
  if(f.id==='prefs'){
   d.notify=!!d.notify;d.retention=Number(d.retention);d.allowed=d.allowed.split(/[,\s]+/).filter(Boolean);
   if(d.notify&&window.Notification&&Notification.permission==='default')await Notification.requestPermission().catch(()=>{});
   if(d.retention && (!studio.settings.retention||d.retention<studio.settings.retention) &&
      !confirm('Удалять незакреплённые результаты старше '+d.retention+' дн. при ближайшей очистке? Сначала можно скачать ZIP.'))return;
   const old=studio.settings.lang;studio.settings=await api('settings',d);
   if(old!==d.lang){location.hash='settings';location.reload();return}
   applyTheme();notify('Настройки сохранены');return
  }
  if(f.id==='flow'){
   const name=d.name,flow=readSteps();
   if(b?.value==='run')return await submit({name,mode:'flow',flow});
   await api('flows',{name,steps:flow});await go('flow');notify('Сценарий сохранён')
  }
 }catch(err){notify(err.message)}finally{if(b)b.disabled=false}
});
async function uploadAll(files,code){
 let n=0;
 if(!files.length)return;
 try{
  for(const f of files){
   if(f.size>12*1024**2)throw Error('Размер файла превышает 12 МБ.');
   notify('Загрузка · '+f.name);await binary('files',f,code);n++
  }
  notify('Загружено · '+n)
 }finally{if(n&&['studio','library'].includes(mode))await go(mode)}
}
main.addEventListener('change',async e=>{
 const el=e.target,d=el.dataset;
 try{
  if('upload'in d){await uploadAll(el.files,d.upload);el.value=''}
  if(d.state){await api('prompts/'+d.state,{state:el.value});await go('studio')}
  if('kind'in d){steps=readSteps();steps[+d.kind]={mode:el.value};drawSteps()}
 }catch(err){notify(err.message)}
});
main.addEventListener('dragover',e=>{if(e.target.closest('.drop'))e.preventDefault()});
main.addEventListener('drop',e=>{
 const label=e.target.closest('.drop');if(!label)return;
 e.preventDefault();const code=label.querySelector('input').dataset.upload;
 if(code&&e.dataTransfer.files.length!==1)return notify('Выберите одно изображение.');
 uploadAll(e.dataTransfer.files,code).catch(err=>notify(err.message))
});
async function voice(b,target){
 if(recording){recording.stop();return}
 if(!studio.voice)throw Error('Установите модель Whisper Tiny.');
 if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)throw Error('Нет доступа к микрофону. Откройте приложение в отдельном окне HTTPS.');
 const stream=await navigator.mediaDevices.getUserMedia({audio:true});
 const stopTracks=()=>stream.getTracks().forEach(t=>t.stop());
 if(!b.isConnected){stopTracks();return}
 let rec;try{rec=new MediaRecorder(stream)}catch(e){stopTracks();throw e}
 const chunks=[],old=b.innerHTML;let cancel=false,limit;
 rec.ondataavailable=e=>chunks.push(e.data);
 const stop=()=>{clearTimeout(limit);if(rec.state!=='inactive')rec.stop();stopTracks()};
 recording={stop,cancel(){cancel=true;stop()}};
 rec.onstop=async()=>{
  recording=null;stopTracks();if(cancel)return;
  b.disabled=true;b.textContent='Распознаю…';
  try{
   const ctx=new OfflineAudioContext(1,1,16000),raw=await ctx.decodeAudioData(await new Blob(chunks).arrayBuffer()),samples=raw.getChannelData(0).slice(0,16000*34);
   const buf=new ArrayBuffer(44+2*samples.length),v=new DataView(buf);
   const str=(i,s)=>[...s].forEach((c,n)=>v.setUint8(i+n,c.charCodeAt(0)));
   str(0,'RIFF');str(8,'WAVEfmt ');str(36,'data');
   for(const [p,n] of [[4,buf.byteLength-8],[16,16],[24,16000],[28,32000],[40,buf.byteLength-44]])v.setUint32(p,n,true);
   for(const [p,n] of [[20,1],[22,1],[32,2],[34,16]])v.setUint16(p,n,true);
   samples.forEach((n,i)=>v.setInt16(44+i*2,Math.max(-1,Math.min(1,n))*32767,true));
   const r=await binary('speech',new File([buf],'speech.wav',{type:'audio/wav'}));
   if(target.isConnected&&r.text){target.value=r.text.slice(0,target.maxLength>0?target.maxLength:600);target.dispatchEvent(new Event('input',{bubbles:true}));target.focus();notify('Проверьте текст перед запуском.')}else notify('Не удалось распознать речь.')
  }catch(e){notify(e.message)}finally{b.innerHTML=old;b.disabled=false}
 };
 try{rec.start();b.textContent='Остановить запись';limit=setTimeout(stop,30000)}catch(e){recording=null;stopTracks();throw e}
}
async function share(text){
 if(navigator.share){try{return await navigator.share({text})}catch(e){if(e.name==='AbortError')return}}
 await copy(text)
}
main.addEventListener('click',async e=>{
 const b=e.target.closest('[data-x]');if(!b||b.disabled)return;
 const a=b.dataset.x,id=b.dataset.key,key=current?.id,k='jobs/'+key+'/',f=studio.files.find(v=>v.id===id),flow=studio.flows.find(v=>v.id===id);
 b.disabled=true;
 try{
  if(a==='voice')return await voice(b,$(id));
  if(a==='install'&&installEvent){await installEvent.prompt();installEvent=null;b.remove();return}
  if(a==='file')return await showFile(id);
  if(a==='closeFile'){$('fileDetail').replaceChildren();return}
  if(a==='download')return await download('files/'+id,f.name);
  if(a==='remove'&&confirm('Удалить этот файл?')){await api('files/'+id,null,'DELETE');return await go('library')}
  if(a==='ocr'){const out=$('documentText');out.textContent='Распознаю…';out.textContent=(await api('files/'+id+'/ocr',{})).text||'Текст не найден.'}
  if(a==='compare'){
   const pair=$('pair');pair.innerHTML='<div></div><div></div>';
   await Promise.all([imageFile($('left').value,pair.firstChild),imageFile($('right').value,pair.lastChild)])
  }
  if(a==='copyPrompt')return await copy(studio.prompts.find(p=>p.id===id).prompt);
  if(a==='delPrompt'&&confirm('Удалить промпт? Файлы останутся.')){await api('prompts/'+id,null,'DELETE');return await go('studio')}
  if(a==='nextprompt'){
   const next=studio.prompts.find(v=>['pending','retry'].includes(v.state));
   if(!next)return notify('Нет заданий в очереди.');
   $('promptSearch').value=next.id;$('promptStatus').value='';drawQueue();return
  }
  if(a==='demoFlow'){steps=[{mode:'fetch',urls:[demo]},{mode:'table'}];$('flow').elements.namedItem('name').value='Мастерская Mango';drawSteps()}
  if(['add','swap','drop'].includes(a)){
   steps=readSteps();const n=Number(id);
   if(a==='add'){if(steps.length>=6)return notify('Не более шести шагов.');steps.push({mode:'fetch'})}
   if(a==='swap')[steps[n],steps[n-1]]=[steps[n-1],steps[n]];
   if(a==='drop')steps.splice(n,1);
   drawSteps()
  }
  if(a==='editFlow')return await go('flow',{name:flow.name,flow:structuredClone(flow.steps)});
  if(a==='runFlow')return await submit({mode:'flow',name:flow.name,flow:flow.steps});
  if(a==='delFlow'&&confirm('Удалить сценарий?')){await api('flows/'+id,null,'DELETE');return await go('flow')}
  if(a==='studioZip')return await download('studio/archive','Mango-Studio.zip');
  if(a==='tile'){$('photoView').classList.toggle('tile');return}
  if(a==='backup'){
   const status=$('verify7'),steps=$('steps7').checked;
   status.textContent='Пробное восстановление…';
   try{await download('backup?captures='+steps,'Mango-Backup.zip');status.textContent='Восстановление и контрольные суммы проверены. '+(steps?'Снимки включены.':'Снимки исключены.')}
   catch(err){status.textContent='Ошибка проверки. '+err.message;throw err}
   return
  }
  if(a==='report')return await download(k+'export/'+id,'Mango-'+key+'.'+id);
  if(a==='pin'){const j=await api(k+'pin',{});b.textContent=j.pinned?'Открепить':'Закрепить';await sync()}
  if(a==='full'){
   if(document.fullscreenElement)await document.exitFullscreen();
   else await document.querySelector('.viewer').requestFullscreen()
  }
  if(a==='capture'){await api(k+'vision',{value:'save'});notify('Снимок сохранён в файлах')}
  if(a==='vision'){const t=$('ocrResult');t.textContent='Распознаю…';t.textContent=(await api(k+'vision',{})).text||'Текст не найден.'}
  if(a==='record'){const name=prompt('Название сценария',current.title.slice(0,90));if(name){await api(k+'record',{name});notify('Сценарий сохранён')}}
  if(a==='plan'||a.startsWith('ai-')){
   const t=$(a==='plan'?'plan':'aiOutput'),query=$(a==='plan'?'q':'askText').value.trim();
   if((a==='plan'||a==='ai-ask')&&!query)return notify('Введите запрос.');
   t.textContent='ИИ готовит ответ…';
   try{const d=await api('assistant/'+a.replace('ai-',''),{key:id,query,value:langs[$('aiLang')?.value]||''});t.textContent=d.text||'Ответ пуст.'}catch(e){t.textContent=e.message}
  }
  if(a==='copyai')return await copy($('aiOutput').textContent);
  if(a==='shareai')return await share($('aiOutput').textContent);
  if(a==='verify'){
   const v=$('askText').value.trim(),out=$('aiOutput');if(!v)return notify('Введите цитату.');
   const d=await api(k+'verify',{value:v});out.textContent=d.matches.join('\n')||'Фраза не найдена.'
  }
  if(a==='draft'){
   const d=$('draftBox'),r=await api(k+'draft',{});
   d.innerHTML='<section class="panel"><h3>Черновик</h3><p class="hint">Проверьте содержание и выберите приложение самостоятельно.</p><textarea id="draftText" rows="6">'+esc(r.text)+'</textarea><div class="row toolbar">'+xbtn('copydraft','Скопировать')+xbtn('share','Поделиться')+'</div></section>'
  }
  if(a==='copydraft')return await copy($('draftText').value);
  if(a==='share')return await share($('draftText').value)
 }catch(err){notify(err.message)}finally{b.disabled=false}
});
const dark=matchMedia('(prefers-color-scheme: dark)');
function applyTheme(){
 const s=studio.settings;
 document.body.classList.toggle('dark',s.theme==='dark'||(s.theme==='auto'&&dark.matches));
 workspace101.themeIcon();
 document.querySelector('meta[name="theme-color"]').content=document.body.classList.contains('dark')?'#141723':'#ffffff'
}
function translateUI(node){
 const parent=node.nodeType===3?node.parentElement:node;
 if(!parent||parent.closest('.pre,.jobmain,.result,.tablewrap,.heading,#control,#field,#suggestion,.prompt summary,.viewer b,textarea,script,style'))return;
 if(node.nodeType===3){const t=node.textContent.trim();if(langMap[t]&&typeof langMap[t]==='string'&&langMap[t]!==t)node.textContent=node.textContent.replace(t,langMap[t]);return}
 if(node.nodeType!==1)return;
 for(const a of ['placeholder','title','aria-label'])if(node.hasAttribute(a)&&langMap[node.getAttribute(a)])node.setAttribute(a,langMap[node.getAttribute(a)]);
 for(const child of node.childNodes)translateUI(child)
}
dark.addEventListener('change',applyTheme);
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvent=e});
window.addEventListener('pagehide',releaseView);
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).catch(()=>{});
setInterval(async()=>{
 if(document.hidden)return;
 if($('resource')){try{const el=$('resource');el.innerHTML=resourceUI(await api('resources'))}catch{}}
 if(current&&studio.settings.notify)try{const d=await api('state');state.monitors=d.monitors;notifyChanges()}catch{}
},12000);
(async()=>{
 try{
  studio=await api('studio');applyTheme();
  if(studio.settings.lang==='en'){
   langMap=await (await fetch('en.json')).json();document.documentElement.lang='en';translateUI(document.body);
   translation=new MutationObserver(ms=>ms.forEach(m=>m.addedNodes.forEach(translateUI)));translation.observe(document.body,{childList:true,subtree:true})
  }
 }catch(e){notify(e.message)}
 const tool8=new URLSearchParams(location.search).get('tool');
 const target=location.hash.slice(1)||(['android','routers'].includes(tool8)?'plugins/'+tool8:'');
 if(target)history.replaceState(null,'',location.pathname+(['android','routers'].includes(tool8)?'?tool='+tool8:''));
 window.addEventListener('hashchange',()=>{
   if(location.hash==='#google-media')return go('integrations',{connect:'google',scope:'media'});
   const media=media12.route(location.hash.slice(1));
   if(media)return media12.open(media);
   if(location.hash==='#mozg')return go('team11',{mozg:true});
   if(['#today','#layout','#shelf','#team11','#brain','#academy','#control','#drivers','#care','#servers','#vault','#live','#devices','#desktop'].includes(location.hash))return go(location.hash.slice(1));
   if(location.hash==='#personal-telegram')return go('browser').then(()=>{if(mode==='browser')personal93.open()});
   if(/^#integrations\/(telegram|google|github)$/.test(location.hash))return go('integrations',{connect:location.hash.slice(14),archive:true});
   if(location.hash==='#mosaic')return go('browser',{mosaic:true});
   if(location.hash==='#youtube')return go('browser',{youtube:true});
   if(location.hash==='#browser')return go('browser');
   const match=/^#plugins(?:\/([a-z0-9_-]+))?$/i.exec(location.hash);
   if(match)go('plugins',{id:match[1]});
 });
 if(target==='google-media')return go('integrations',{connect:'google',scope:'media'});
 const media=media12.route(target);
 if(media)return media12.open(media);
 if(target==='mozg')return go('team11',{mozg:true});
 if(target==='youtube')await go('browser',{youtube:true});
 else if(target==='mosaic')await go('browser',{mosaic:true});
 else if(target==='personal-telegram'){await go('browser');if(mode==='browser')personal93.open()}
 else if(/^integrations\/(telegram|google|github)$/.test(target))await go('integrations',{connect:target.slice(13),archive:true})
 else if(/^job\/[a-f0-9]{20}$/.test(target)){
   await go('history');
   try{await follow(target.slice(4))}catch{notify('Задача не найдена в этой истории.')}
 }
 else if(target.startsWith('plugins/'))await go('plugins',{id:target.slice(8)})
 else await go(Object.hasOwn(modes,target)?target:'today')
})();

