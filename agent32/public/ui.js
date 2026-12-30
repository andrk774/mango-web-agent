'use strict';
const $=id=>document.getElementById(id), main=$('main');
const esc=t=>String(t??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
const paths={
close:'M6 6l12 12M18 6L6 18',
search:'M18 10a8 8 0 11-16 0 8 8 0 1116 0M16 16l6 6',
fetch:'M5 3h10l4 4v14H5z M14 3v5h5M9 12h6m-6 4h6',
browser:'M3 4h18v15H3z M3 9h18 M6 6.5h.1m3 0h.1M11 12l2 9 2-4 4-1z',
table:'M3 4h18v16H3zM3 9h18M3 14h18M9 9v11',
monitor:'M3 17h18l-2-4V9a7 7 0 00-14 0v4zM10 21h4',
research:'M3 6l9-4 9 4-9 4-9-4zM3 11l9 4 9-4M3 16l9 4 9-4',
history:'M3 4v6h6M3 10a9 9 0 119 11 9 9 0 01-8-5M12 7v6l4 2',
profiles:'M12 12a4.5 4.5 0 100-9 4.5 4.5 0 100 9M4 21a8 6 0 0116 0',
tune:'M3 7h6m4 0h8M3 17h10m4 0h4M13 7a2 2 0 11-4 0 2 2 0 114 0M17 17a2 2 0 11-4 0 2 2 0 114 0',
plus:'M12 4v16M4 12h16',right:'M4 12h16m-7-7 7 7-7 7',next:'M9 5l7 7-7 7',ext:'M6 18 18 6M6 6h12v12',
menu:'M3 6h18M3 12h18M3 18h18',help:'M22 12a10 10 0 11-20 0 10 10 0 1120 0M9 9a3 3 0 116 1c-.5 1.5-3 1-3 4m0 3h.1',
box:'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10',
ai:'M10 3c0 6-3 9-8 9 5 0 8 3 8 9 0-6 3-9 8-9-5 0-8-3-8-9zM19 2v6m-3-3h6M19 16v5m-2.5-2.5h5',
trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
save:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
repeat:'M4 3v6h6M4 9a9 9 0 111 8',back:'M20 12H4m7-7-7 7 7 7',down:'M12 3v18m-7-7 7 7 7-7',up:'M12 21V3m-7 7 7-7 7 7',
globe:'M22 12a10 10 0 11-20 0 10 10 0 1120 0M2 12h20M12 2c-6 5-6 15 0 20 6-5 6-15 0-20z'
};
function icon(k){return '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[k]+'"/></svg>'}
const modes={search:['Веб-поиск','Найдите в интернете','Ищите сайты, технические новости и научные публикации.','Найти'],
 browser:['Браузер','Управление браузером','Откройте публичную страницу в отдельной вкладке Chromium.','Открыть'],
 fetch:['Извлечение','Извлечение данных','Прочитайте до десяти страниц с JavaScript и сохраните текст, ссылки и метаданные.','Извлечь'],
 research:['Исследование','Исследование темы','Сопоставьте материалы из нескольких источников. Проверяйте выводы ИИ по ссылкам.','Исследовать'],
 table:['Таблицы','Сбор данных в таблицу','Получите строки по ссылкам или по теме. Выгрузите результат в CSV или JSON.','Собрать'],
 monitor:['Мониторинг','Мониторинг изменений','Следите за текстом страницы или результатами поиска. Проверки идут, пока запущен локальный сервер Mango.','Создать'],
 history:['История','История задач','Поиск по названию среди всех сохранённых задач. Закреплённые результаты показаны первыми.'],
 profiles:['Профили','Профили браузера','Сохраните язык и размер экрана для чтения сайтов. При каждом запуске создаётся отдельный контекст без авторизации.']};
const labels={running:'Выполняется',queued:'В очереди',live:'Вкладка открыта',done:'Готово',error:'Ошибка',cancelled:'Остановлено'};
const demo='https://demo.mango.example/';
const time=t=>new Date(t*1000).toLocaleString('ru-RU',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'});
let state={jobs:[],profiles:[],monitors:[],ai:false},mode='search',current=null,timer,notice,epoch=0,active=false;
const btn=(act,text,ico='',cls='',id='')=>'<button type="button" data-a="'+act+'" data-id="'+esc(id)+'" class="'+cls+'" '+(!text?'aria-label="'+esc(act)+'"':'')+'>'+(ico?icon(ico):'')+esc(text)+'</button>';
const modeBtn=k=>btn('mode',modes[k][0],k,'navlink'+(mode===k?' active':''),k);
const opts=(obj,def='')=>Object.entries(obj).map(([v,n])=>'<option value="'+esc(v)+'" '+(String(v)===String(def)?'selected':'')+'>'+esc(n)+'</option>').join('');
const langs={ru:'Русский',en:'English',fr:'Français',de:'Deutsch',es:'Español'};
function notify(s){$('toast').textContent=s;$('toast').hidden=false;clearTimeout(notice);notice=setTimeout(()=>$('toast').hidden=true,5500)}
async function api(path,body,method){
 const r=await fetch('api/'+path,{method:method||(body?'POST':'GET'),headers:{'X-Mango':'1',...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,cache:'no-store'}).catch(e=>{mango8.record('Ошибка связи с сервером');throw e});
 if(!r.ok)mango8.record('Ответ сервера HTTP '+r.status);
 let d;try{d=await r.json()}catch{
   if(r.redirected||r.status===401||r.status===403)throw Error('Проверьте доступ к локальной странице Mango (HTTP '+r.status+').');
   if(r.status===429)throw Error('Слишком много запросов к Mango. Подождите немного и повторите.');
   throw Error('Mango получил неполный ответ или страницу вместо данных (HTTP '+r.status+').');
 }
 if(!r.ok)throw Error(typeof d.detail==='string'?d.detail:d.detail?.[0]?.msg||'Проверьте параметры запроса.');
 return d
}
function closeMenu(){document.body.classList.remove('open')}
$('menu').innerHTML=icon('menu');$('menu').onclick=()=>document.body.classList.add('open');$('veil').onclick=closeMenu;
$('new').innerHTML=icon('plus')+'Новая задача';$('new').onclick=()=>go('today');
$('crumb').innerHTML=icon('next');$('help').innerHTML=icon('help')+'Помощь';$('help').setAttribute('aria-label','Помощь');
$('help').onclick=()=>$('guide').showModal();$('close').onclick=()=>$('guide').close();
if(!document.querySelector('meta[name="mango-hub"]'))$('forma').hidden=true;
$('forma').innerHTML=icon('box')+'Forma 3D<div class="grow"></div>'+icon('ext');
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeMenu()});
function nav(){
 $('nav').innerHTML=modeBtn('today')+modeBtn('control')+modeBtn('team11')+modeBtn('brain')+modeBtn('vault')+modeBtn('live')+modeBtn('desktop')+modeBtn('devices')+modeBtn('drivers')+modeBtn('care')+modeBtn('servers')+modeBtn('academy')+modeBtn('shelf')+modeBtn('layout')+'<div class="grouplabel">Инструменты</div>'+['search','plugins','video','auto','integrations','agent','browser','fetch','research','deep','table','dataset','monitor'].map(modeBtn).join('')+modeBtn("flow")+'<div class="grouplabel">Студия</div>'+modeBtn("studio")+modeBtn("library")+'<div class="grouplabel">Мои данные</div>'+modeBtn('history')+modeBtn('profiles')+modeBtn('settings');
 $('nav').querySelector('[data-id="browser"]').insertAdjacentHTML('afterend',btn('editor','Mango Code','developer','navlink'+(location.hash==='#plugins/developer'?' active':'')));
 $('nav').querySelector('[data-id="browser"]').insertAdjacentHTML('afterend',btn('network','Моя сеть','routers','navlink'+(location.hash==='#plugins/network'?' active':'')));
 for(const link of document.querySelectorAll('#rail .navlink,#new')){link.title=link.textContent.trim();link.setAttribute('aria-label',link.title)}
 $('location').textContent=modes[mode][0];
 $('status').textContent=state.ai?(state.model||'Локальный ИИ'):'Chromium · без ИИ';
}
async function sync(){state=await api('state');notifyChanges();nav()}
function globe(){
 let lines='';
 for(let i=-8;i<=8;i++){
  let w=106*Math.cos(i*.167);
  lines+='<ellipse cx="236" cy="128" rx="'+w+'" ry="106"/>';
 }
 for(let h=-92;h<=92;h+=13){
  const x=Math.sqrt(11236-h*h);lines+='<ellipse cx="236" cy="'+(128+h)+'" rx="'+x+'" ry="'+(x*.165)+'"/>';
 }
 return '<svg aria-hidden="true" class="art" viewBox="0 0 400 240"><defs><linearGradient id="sea" x1=".1" y1=".2" x2="1" y2=".6"><stop stop-color="#b4c8ff"/><stop offset=".55" stop-color="#6755fa"/><stop offset="1" stop-color="#5143d7"/></linearGradient><radialGradient id="fog" cx="30%" cy="12%" r="85%"><stop stop-color="#f5faff"/><stop offset=".6" stop-color="#c7d5ff"/><stop offset="1" stop-color="#9fbcfd"/></radialGradient><clipPath id="disk"><circle cx="236" cy="128" r="106"/></clipPath></defs><g transform="rotate(-19 236 128)"><ellipse cx="236" cy="126" rx="183" ry="51" stroke="#778bff" stroke-dasharray="3 5" fill="none"/><ellipse cx="236" cy="126" rx="151" ry="70" stroke="#8b96fa" opacity=".54" fill="none"/><circle cx="236" cy="128" r="106" fill="url(#fog)" stroke="#a3b8fb"/><g fill="none" stroke="url(#sea)" stroke-width=".85" opacity=".72" clip-path="url(#disk)">'+lines+'</g><path d="M53 126a183 51 0 0 0 366 0" fill="none" stroke="#fff" stroke-width="2"/><circle cx="123" cy="92" r="6" fill="#6d65fc" stroke="white" stroke-width="2"/><circle cx="352" cy="90" r="5" fill="#6557f1" stroke="#fff" stroke-width="2"/></g><path d="M88 67q1 11 12 12-11 1-12 12-1-11-12-12 11-1 12-12M52 109q1 7 8 8-7 1-8 8-1-7-8-8 7-1 8-8" fill="#867afa"/></svg>'
}
function examples(){
 const data=[['browser','mint','Открыть демо и найти форматы 3D'],['research','sky','Как Python описывает язык и его возможности?'],['table','orange','Собрать таблицу по сайтам Blender и Python']];
 return '<div class="sectionhead row"><h2>Попробуйте в деле</h2></div><div class="cards">'+data.map(([k,color,t],i)=>'<button class="example" data-a="sample" data-id="'+i+'"><span class="row"><span class="sq '+color+'">'+icon(k)+'</span>'+modes[k][0]+'<span class="grow"></span>'+icon('ext')+'</span><span class="caption">'+t+'</span></button>').join('')+'</div>'
}
function badge(j){return '<span class="pill '+j.state+'">'+labels[j.state]+'</span>'}
function jobs(list,edit){
 return [...list].sort((a,b)=>Number(!!b.pinned)-Number(!!a.pinned)).map(j=>'<div class="job"><span class="sq">'+icon(j.mode)+'</span><button class="jobmain" data-a="job" data-id="'+j.id+'"><b>'+(j.pinned?'★ ':'')+esc(j.title)+'</b><small>'+modes[j.mode][0]+' · '+time(j.created)+'</small></button>'+badge(j)+(edit&&!['running','live','queued'].includes(j.state)?btn('deleteJob','','trash','icon',j.id):'')+'</div>').join('')||'<div class="empty"><div class="sq">'+icon('history')+'</div><div><b>Задач пока нет</b><p>После первого запуска здесь появятся результаты.</p></div></div>'
}
function monitorList(){
 return state.monitors.map(m=>'<div class="panel"><div class="row"><h3>'+esc(m.name)+'</h3><span class="grow"></span><span class="pill '+(m.active?'done':'')+'">'+(m.active?'Включён':'Пауза')+'</span></div><p>'+esc(m.running?'Проверка…':m.status)+' · Изменений '+m.changes+'</p><p class="muted">'+esc(m.config.cron)+' '+esc(m.config.zone||'UTC')+(m.active?' · Следующая проверка '+time(m.next):'')+'</p><div class="row toolbar">'+(m.job?btn('job','Результат','fetch','',m.job):'')+(m.watch33?'<button type="button" data-watch-history="'+esc(m.id)+'">Изменения</button>':'')+btn('run','Проверить','repeat','',m.id)+btn(m.active?'pause':'resume',m.active?'Пауза':'Включить','','',m.id)+op3('editmonitor','Изменить',m.id)+btn('delMonitor','Удалить','trash','danger',m.id)+'</div></div>').join('')
}
function title(k){return '<div class="title"><h1>'+modes[k][1]+'</h1><p>'+modes[k][2]+'</p></div>'}
function mountHistory(){
 const filter=$('filter'), previous=$('history-prev'), next=$('history-next'), label=$('history-count');
 let page=0, sequence=0, pending;
 async function load(target=page){
  clearTimeout(pending);
  const currentRequest=++sequence, query=filter.value.trim();
  previous.disabled=next.disabled=true;
  try{
   const data=await api('history-page',{page:target,query});
   if(!filter.isConnected||sequence!==currentRequest)return;
   page=data.page;
   const first=page*data.size, end=first+data.jobs.length;
   $('past').innerHTML=data.total||!query?jobs(data.jobs,true):'<p class="hint">По этому названию ничего не найдено.</p>';
   label.textContent=data.total?(first+1)+'–'+end+' из '+data.total:'Всего 0';
   previous.disabled=!page;
   next.disabled=end>=data.total;
   $('history-ttl').textContent=data.retention?'Обычные результаты хранятся '+data.retention+' дн. Закреплённые — до удаления.':'История сохраняется до ручного удаления.';
  }catch(e){
   if(!filter.isConnected||sequence!==currentRequest)return;
   label.textContent='Обновить список не удалось. '+e.message;
   previous.disabled=!page;
   next.disabled=true;
  }
 }
 filter.oninput=()=>{
  ++sequence;
  clearTimeout(pending);
  previous.disabled=next.disabled=true;
  pending=setTimeout(()=>load(0),230);
 };
 previous.onclick=()=>load(page-1);
 next.onclick=()=>load(page+1);
 filter.reloadHistory=()=>load(filter.value.trim()?0:page);
 filter.refreshHistory=()=>{if(!filter.value.trim()&&!page)load()};
 filter.firstPage=()=>{filter.value='';load(0)};
 load();
}
function personal(){
 if(mode==='history')return title(mode)+
   '<input type="search" id="filter" maxlength="200" placeholder="Найти задачу в истории" aria-label="Поиск в истории">'+
   '<div class="row toolbar"><small id="history-ttl"></small>'+btn('mode','Хранение и копии','save','small','settings')+'</div>'+
   '<div class="row toolbar"><button class="small" id="history-prev" disabled>Назад</button><span id="history-count" role="status">Загрузка…</span><button class="small" id="history-next" disabled>Далее</button></div>'+
   '<div id="past">'+jobs(state.jobs.slice(0,50),true)+'</div>';
 return title(mode)+'<form class="composer" id="profile"><div class="formgrid"><label>Название<input name="name" required maxlength="55" placeholder="Мобильный RU"></label><label>Язык<select name="lang">'+opts(langs)+'</select></label></div><div class="row tools"><label class="row"><input name="mobile" type="checkbox"> Экран телефона</label><div class="grow"></div><button class="primary">Создать профиль</button></div></form>'+state.profiles.map(p=>'<div class="job">'+icon('profiles')+'<div class="grow"><b>'+esc(p.name)+'</b> · '+langs[p.lang]+' · '+(p.mobile?'390 × 780':'1180 × 740')+'</div>'+btn('delProfile','Удалить','trash','ghost',p.id)+'</div>').join('')
}
function compose(k,c={}){
 const home=k==='search',browser=k==='browser',table=k==='table',monitor=k==='monitor',hasSearch=!['browser','fetch'].includes(k),ai=k!=='monitor'&&state.ai;
 let text='';
 if(hasSearch)text+='<textarea id="q" name="q" class="big" rows="2" maxlength="600" aria-label="Тема" placeholder="'+(home?'Что вы хотите найти?':monitor?'Тема поиска, если нет ссылки':'Введите тему или укажите ссылки ниже')+'" '+(home?'required':'')+'>'+esc(c.q)+'</textarea>';
 if(!home&&!browser){
  text+='<label class="column" style="gap:0">'+(monitor?'Адрес страницы':'Адреса страниц · по одному на строку')+'<textarea name="urls" id="urls" rows="'+(monitor?1:3)+'" style="min-height:46px" placeholder="https://example.org/" '+(!hasSearch?'required':'')+'>'+esc((c.urls||[]).join('\n'))+'</textarea></label>';
 }
 if(monitor)text+='<div class="formgrid"><label>Название<input name="name" value="'+esc(c.name)+'" placeholder="Следить за новостями"></label><label>Расписание · cron<input name="cron" value="'+esc(c.cron||'0 * * * *')+'" list="cronlist"><datalist id="cronlist"><option value="*/15 * * * *">Каждые 15 минут</option><option value="0 * * * *">Каждый час</option><option value="0 8 * * *">Каждый день в 08:00</option></datalist></label></div><p class="hint">По умолчанию каждый час. Изменения видны здесь, пока работает сервер.</p>';
 if(table)text+='<div class="formgrid"><label>Селектор строки<input name="row" placeholder="Например, article" value="'+esc(c.row)+'"></label><label>Столбцы · имя = CSS<textarea name="columns" placeholder="Название = h2&#10;Описание = p">'+esc(Object.entries(c.columns||{}).map(x=>x.join(' = ')).join('\n'))+'</textarea></label><label class="span">Поля для ИИ · вместо CSS, до 6 через запятую<input name="fields" placeholder="Например, Название, Автор, Дата" value="'+esc((c.fields||[]).join(', '))+'"></label></div><p class="hint">ИИ оставляет только точные цитаты, неподтверждённые значения будут пустыми. Без полей и селекторов соберём заголовок, описание, язык и адрес каждой страницы. Указанные ссылки имеют приоритет перед поиском.</p>';
 let adv='<label>Язык<select name="lang">'+opts(langs,c.lang)+'</select></label>';
 if(hasSearch)adv+='<label>Результатов<input name="limit" type="number" min="1" max="10" value="'+(c.limit||6)+'"></label><label>Фильтр доменов<input name="domains" placeholder="python.org, -docs.python.org" value="'+esc(c.domains)+'"></label><label>Период · веб и новости<select name="days">'+opts({0:'Любое время',1:'За день',7:'За неделю',30:'За месяц'},c.days)+'</select></label><label>Статьи с года<input type="number" min="0" max="2100" name="year" placeholder="2020" value="'+(c.year||'')+'"></label>';
 if(!home)adv+='<label>Профиль браузера<select name="profile">'+opts({'':'По умолчанию',...Object.fromEntries(state.profiles.map(p=>[p.id,p.name]))},c.profile)+'</select></label><label>Оставить CSS<input name="include" placeholder="main" value="'+esc(c.include)+'"></label><label>Исключить CSS<input name="exclude" placeholder="nav, footer" value="'+esc(c.exclude)+'"></label>';
 if(k==='fetch'||browser)adv+='<label>Формат<select name="format">'+opts({markdown:'Markdown',json:'JSON',html:'HTML без скриптов'},c.format)+'</select></label>';
 if(browser)return browser93.panel(c,adv);
 const channel=hasSearch?'<select aria-label="Источник" name="channel">'+opts({web:'Веб-поиск',all:'Все источники',images:'Изображения',video:'Видео',wiki:'Википедия',news:'Hacker News',papers:'Crossref'},c.channel)+'</select>':'';
 const tools='<div class="row tools">'+channel+btn('options','Фильтры','tune','ghost')+'<div class="grow"></div>'+(ai?'<label class="check" title="Анализировать с локальной моделью"><input name="ai" type="checkbox" '+((c.ai??['research','browser'].includes(k))?'checked':'')+'>'+icon('ai')+'ИИ</label>':'')+'<button class="primary" id="send">'+modes[k][3]+icon('right')+'</button></div>';
 const form='<form class="composer" id="compose">'+text+'<div class="formgrid" id="opts" hidden>'+adv+'</div>'+tools+'</form>';
 if(home)return '<div class="hero">'+globe()+'<h1>'+modes[k][1]+'</h1><p>'+modes[k][2]+'</p>'+form+'</div><div class="p6home">'+btn('mode','Каталог плагинов','plugins','small','plugins') +p6Button('open','Обзор','dashboard','small')+'<span>Mango Code, почта и редакторы Mango 9</span></div>'+examples()+'<div class="row sectionhead"><h2>Последние задачи</h2><div class="grow"></div>'+btn('mode','Вся история','history','ghost small','history')+'</div><div id="recent">'+jobs(state.jobs.slice(0,4))+'</div>';
 return title(k)+form+(monitor?'<div class="sectionhead"><h2>Мои наблюдения</h2><button type="button" class="small" data-watch-export>Список для changedetection.io</button></div><div id="watch">'+monitorList()+'</div>':'')
}

function safeLink(url,title){
 if(url===demo)return '<span>Учебная страница</span>';
 if(!/^https:\/\/[^\\\s]+$/i.test(url))return esc(title||url);
 return '<a href="'+esc(url)+'" target="_blank" rel="noreferrer noopener">'+esc(title||url)+'</a>'
}
function details(t,content){return '<details><summary>'+esc(t)+'</summary>'+content+'</details>'}
function pre(s){return '<div class="pre">'+esc(s)+'</div>'}
function listing(arr){
 return arr.map(x=>'<p>'+safeLink(x.url||x,x.title||x.url||x)+'</p>').join('')
}
function viewer(s){
 return '<div class="panel viewer"><div class="row"><span class="dot"></span><b>'+esc(s.title)+'</b><div class="grow"></div>'+btn('shot','Снимок','save','small')+btn('act','Закрыть вкладку','','small','finish')+'</div><p class="muted">'+safeLink(s.url)+'</p><img class="frame" id="screen" alt="Снимок страницы" src="data:image/jpeg;base64,'+s.image+'"><div class="row">'+[['back','Назад'],['up','Вверх'],['down','Вниз'],['snapshot','Обновить']].map(([k,t])=>btn('act',t,k==='snapshot'?'repeat':k,'small',k)).join('')+'</div><div class="row"><select aria-label="Элемент" id="control">'+opts(Object.fromEntries(s.controls.map(x=>[x.id,({click:'Нажать',fill:'Ввести',select:'Выбрать'})[x.kind]+' · '+x.label])))+'</select><label class="line" id="field" hidden></label>'+btn('control','Выполнить','','primary')+'</div><div class="hint">Нажмите элемент на снимке или выберите в списке. Текст вводите только в публичные поисковые поля.</div><div class="row"><div class="line"><input id="instruction" aria-label="Команда" placeholder="Нажми «Показать форматы»"></div>'+btn('suggest','Подобрать действие','ai')+(state.ai?btn('ask','Спросить о странице','research'):'')+'</div><div id="suggestion"></div></div>'
}
function updateField(){
 if(!$('control'))return;
 const o=current.screen.controls.find(x=>x.id===$('control').value),el=$('field');
 el.hidden=!o||o.kind==='click';
 el.innerHTML=!o?'':o.kind==='select'?'<select id="value">'+opts(Object.fromEntries(o.options.map(s=>[s,s])))+'</select>':'<input id="value" placeholder="Введите запрос" maxlength="200" autocomplete="off">'
}
function render(j){
 current=j;const r=j.result||{},ongoing=['queued','running'].includes(j.state),docs=r.docs||[],src=r.sources||[];
 let h='<div class="row">'+btn('back',modes[mode][0],'back','ghost')+'<div class="grow"></div>'+badge(j)+'</div><h1 class="heading">'+esc(j.title)+'</h1><div class="row muted"><span>'+time(j.created)+'</span><span>·</span>'+esc(j.message)+'</div>';
 if(j.screen)h='<div class="row br-livehead">'+btn('back','Поиск и закладки','back','ghost')+'<div class="grow"></div>'+badge(j)+'</div>';
 if(ongoing)h+='<div class="pulse"></div><div class="row sectionhead">'+btn('cancel','Остановить','','danger',j.id)+'<small>Можно открыть другую задачу. Результат останется в истории.</small></div>';
 else{
   if(j.screen)h+=viewer(j.screen);
   h+='<div class="row toolbar">'+btn('edit','Изменить запрос','tune')+btn('again','Повторить','repeat');
   if(j.state!=='error'&&j.state!=='cancelled')h+=btn('json','JSON','save')+btn('csv','CSV','save')+btn('md','Markdown','save');
   h+='</div>';
 }
 if(r.comparison)h+='<div class="panel"><h3>'+esc(r.comparison)+'</h3>'+pre(r.difference)+'</div>';
 if(r.answer)h+='<div class="result answer"><h3>'+icon('ai')+' Вывод модели</h3>'+pre(r.answer)+'<p class="hint">Модель может ошибаться. Сверьте факты с источниками.</p></div>';
 if(r.report)h+='<div class="result"><h3>Выдержки из источников</h3>'+pre(r.report)+'</div>';
 if(r.warnings)h+=r.warnings.map(w=>'<div class="warning">'+esc(w.message)+' '+(w.url?safeLink(w.url):'')+'</div>').join('');
 if(r.rows?.length){
  const keys=Object.keys(r.rows[0]);
  h+='<h2 class="sectionhead">Строк в таблице · '+r.rows.length+'</h2><div class="tablewrap"><table><thead><tr>'+keys.map(k=>'<th>'+esc(k)+'</th>').join('')+'</tr></thead><tbody>'+r.rows.map(row=>'<tr>'+keys.map(k=>'<td>'+(k==='URL'?safeLink(row[k]):esc(row[k]))+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
 }
 if(r.log?.length)h+=details('Выполненные действия',pre(r.log.join('\n')));
 if(src.length)h+='<h2 class="sectionhead">Источники · '+src.length+'</h2>';
 src.forEach((v,i)=>{
   const d=docs[i];
   h+='<div class="result"><h3>['+(i+1)+'] '+safeLink(v.url,v.title||v.url)+'</h3><span class="url">'+esc(v.source||'Chromium')+' · '+esc(v.url)+'</span>';
   if(v.summary)h+='<p>'+esc(v.summary)+'</p>';
   if(d){
    h+=details('Текст страницы',pre(d.text));
    if(d.html)h+=details('HTML',pre(d.html));
    if(d.markdown)h+=details('Markdown',pre(d.markdown));
    if(d.links?.length)h+=details('Ссылки · '+d.links.length,listing(d.links));
    if(d.images?.length)h+=details('Изображения · '+d.images.length,listing(d.images));
    if(d.video?.length)h+=details('Видео · '+d.video.length,listing(d.video));
    if(d.frames?.length)h+=details('Встроенные страницы',listing(d.frames));
    h+=details('Метаданные',pre(JSON.stringify({lang:d.lang,author:d.author,published:d.published,heading:d.heading,...d.headers},null,2)));
   }
   h+='<div class="row toolbar">'+btn('browse','В браузер','browser','small',i)+btn('fetch','Прочитать','fetch','small',i)+btn('track','Следить','monitor','small',i)+'</div></div>'
 });
 releaseView();main.innerHTML=h;
 enhance(j);enhance3(j);enhance4(j);
 if(j.mode==='browser'&&j.state==='error'&&!j.screen)browser93.recovery(j);
 if(j.screen){browser93.live(j.screen);updateField();$('control').onchange=updateField}
}
let suggestion=null;
async function action(data){
 if(active)return;
 const j=current,box=$('suggestion');active=true;
 if(box)box.textContent='Выполнение…';
 try{
   const d=await api('jobs/'+j.id+'/act',data);
   if(current!==j)return;
   if(d.suggestion){
    suggestion=d.suggestion;box.innerHTML='<div class="row">'+esc(suggestion.label)+(suggestion.value?' · '+esc(suggestion.value):'')+btn('apply','Подтвердить','right','primary')+'</div>'
   }else render(d)
 }catch(e){if(box)box.textContent='';throw e}finally{active=false}
}
async function follow(id){
 if(mode==='live'&&!live18.allowLeave())return;
 if(location.hash==='#mosaic')history.replaceState(null,'',location.pathname+'#browser');
 const version=++epoch;clearTimeout(timer);
 window.scrollTo(0,0);
 let missing=0;
 async function poll(){
  let j;
  try{j=await api('jobs/'+id)}
  catch(e){
   if(version!==epoch)return;
   if(!current||current.id!==id||!['queued','running'].includes(current.state))throw e;
   if(!missing++)notify('Потеряна связь. Проверяем задачу повторно.');
   timer=setTimeout(poll,Math.min(30000,1500*2**Math.min(missing,5)));return
  }
  if(version!==epoch)return;
  if(missing){notify('Связь с задачей восстановлена');missing=0}
  mode=j.monitor?'monitor':j.mode;nav();render(j);
  if(['queued','running'].includes(j.state))timer=setTimeout(()=>poll().catch(e=>notify(e.message)),1500);
  else await sync()
 }
 await poll()
}
async function submit(c){
 if(c.mode==='browser'&&!c.layout&&!c.profile&&matchMedia('(max-width:640px)').matches)c.layout='phone';
 if(c.mode==='browser'&&c.urls?.[0]===demo&&!c.name)c.name='Мастерская Mango · демо';
 if($('send'))$('send').disabled=true;
 try{const j=await api('jobs',c);await follow(j.id)}finally{if($('send'))$('send').disabled=false}
}
const lines=s=>String(s||'').split('\n').map(x=>x.trim()).filter(Boolean);
async function form(e){
 e.preventDefault();
 try{
 const d=Object.fromEntries(new FormData(e.target));
 if(mode==='profiles'){
   d.mobile=!!d.mobile;await api('profiles',d);await go(mode);return
 }
 if('event_hook' in d)d.event_hook=!!d.event_hook;d.mode=mode;d.urls=lines(d.urls);d.steps=lines(d.steps);d.ai=!!d.ai;
 for(const k of ['limit','days','year','priority','year_max','page','ttl','timeout','recency'])if(k in d)d[k]=Number(d[k]||0);
 if(mode==='browser')return await browser93.run(d.urls[0]||'',d);
 if(d.fields!==undefined)d.fields=d.fields.split(',').map(v=>v.trim()).filter(Boolean);
 if('columns' in d)d.columns=Object.fromEntries(lines(d.columns).map(x=>{const i=x.indexOf('=');if(i<1)throw Error('Укажите столбцы в формате Название = CSS');return [x.slice(0,i).trim(),x.slice(i+1).trim()]}));
 await submit(d)
 }catch(e){notify(e.message)}
}
async function go(k,c={}){
 if(mode==='live'&&!live18.allowLeave()){history.replaceState(null,'',location.pathname+'#live');return}
 if(mode==='shelf'&&shelf95.dirty()&&!confirm('В карточке есть правки. Выйти без сохранения?'))return;
 if(mode==='plugins'&&p6Dirty()&&!confirm('В редакторе есть несохранённые изменения. Выйти без сохранения?'))return;
 const pluginHash=k==='integrations'&&c.scope==='media'?'#google-media':k==='browser'&&c.media?'#media/'+c.media.site:k==='team11'&&c.mozg?'#mozg':['today','layout','shelf','team11','brain','academy','control','drivers','care','servers','vault','live','devices','desktop'].includes(k)?'#'+k:k==='browser'?(c.mosaic?'#mosaic':c.youtube?'#youtube':'#browser'):k==='plugins'&&/^[a-z0-9_-]+$/i.test(c.id||'')?'#plugins/'+c.id:'';
 if(pluginHash||location.hash==='#google-media'||location.hash.startsWith('#media/')||['#mozg','#today','#layout','#shelf','#team11','#brain','#academy','#control','#drivers','#care','#servers','#vault','#live','#devices','#desktop'].includes(location.hash)||location.hash==='#mosaic'||location.hash==='#youtube'||location.hash==='#browser'||location.hash.startsWith('#plugins/')||location.search.startsWith('?tool='))history.replaceState(null,'',location.pathname+pluginHash);
 const v=++epoch;clearTimeout(timer);closeMenu();mode=k;current=null;nav();window.scrollTo(0,0);
 const oldMedia=$('media12');
 if(oldMedia)oldMedia.inert=true;
 try{await sync()}catch(e){notify(e.message)}
 if(v!==epoch)return;
 releaseView();
 if(k==='desktop')return desktop20.mount(main,c.mediaVideo);
 if(k==='devices')return device19.mount(main);
 if(k==='live')return live18.mount(main);
 if(k==='vault')return memory17.mount(main);
 if(k==='drivers'||k==='care'||k==='servers')return pc16.mount(main,k);
 if(k==='control')return control102.mount();
 if(k==='academy')return academy.mount();
 if(k==='team11')return team11.mount(main,!!c.mozg);
 if(k==='brain')return brain10.mount(c);
 if(k==='shelf')return shelf95.mount(c);
 if(k==='today'||k==='layout')return daily94.mount(k,c);
 if(k==='browser'&&c.media)return media12.mount(c.media);
 if(k==='browser'&&c.mosaic)return mosaic93.mount();
 if(extraModes.includes(k)){try{await showPlus(k,c,v)}catch(e){notify(e.message)}return}
 main.innerHTML=['history','profiles'].includes(k)?personal():compose(k,c);
 if(k==='history')mountHistory();
 const f=$('compose')||$('profile');
 if(f)f.onsubmit=form;
 decorate(k,c);decorate3(k,c);decorate4(k,c);
 if(k==='browser')browser93.mount(c.youtube);
 if($('q'))$('q').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();f.requestSubmit()}}
}
function save(type){
 const r=current.result,src=r.sources||[],docs=r.docs||[];
 let body;
 if(type==='jpg'){
   const a=document.createElement('a');a.download='Mango.jpg';a.href='data:image/jpeg;base64,'+current.screen.image;a.click();return
 }
 if(type==='json')body=JSON.stringify(r,null,2);
 if(type==='csv'){
  const rows=r.rows?.length?r.rows:src;
  const keys=[...new Set(rows.flatMap(Object.keys))];
  const cell=x=>{let s=String(x??'');if(/^[\s]*[+=@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
  body='\ufeff'+[keys,...rows.map(row=>keys.map(k=>row[k]))].map(row=>row.map(cell).join(',')).join('\r\n')
 }
 if(type==='md')body=['# '+current.title,r.answer,r.report,r.difference,...src.map((s,i)=>'## ['+(i+1)+'] '+s.title+'\n'+s.url+'\n\n'+(docs[i]?.markdown||docs[i]?.text||s.summary||''))].filter(Boolean).join('\n\n');
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([body],{type:'text/plain;charset=utf-8'}));a.download='Mango-'+current.id+'.'+type;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),20000)
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-a]');if(!b||b.disabled)return;
 const a=b.dataset.a,id=b.dataset.id;
 try{
  if(a==='mode')return await go(id);
  if(a==='network')return await go('plugins',{id:'network'});
  if(a==='editor')return await go('plugins',{id:'developer'});
  if(a==='telegram-archive')return await go('integrations',{connect:'telegram',archive:true});
  if(a==='back')return await go(mode);
  if(a==='sample'){
   const samples=[{mode:'browser',urls:[demo],steps:['Нажми «Показать форматы»']},{mode:'research',q:'Как Python описывает язык и его возможности?',urls:['https://www.python.org/','https://docs.python.org/3/'],ai:state.ai},{mode:'table',urls:['https://www.blender.org/','https://www.python.org/']}];
   b.disabled=true;return await submit(samples[id])
  }
  if(a==='options'){$('opts').hidden=!$('opts').hidden;return}
  if(a==='job')return await follow(id);
  if(a==='again'){if(current.mode==='dataset'&&current.config.reset&&!confirm('Заменить строки набора после успешной загрузки?'))return;return await submit(current.config)}
  if(a==='edit')return await go(current.mode,current.config);
  if(a==='cancel'){await api('jobs/'+id+'/cancel',{});return await follow(id)}
  if(a==='deleteJob'&&confirm('Удалить результат и запрос из истории?')){await api('jobs/'+id,null,'DELETE');await sync();return $('filter')?.reloadHistory?.()}
  if(a==='delProfile'&&confirm('Удалить этот профиль?')){await api('profiles/'+id,null,'DELETE');return await go('profiles')}
  if(a==='delMonitor'&&!confirm('Прекратить наблюдение и удалить его?'))return;
  if(['run','resume','pause','delMonitor'].includes(a)){
    const d=await api('monitors/'+id+'/'+(a==='delMonitor'?'delete':a),{});
    return a==='run'?await follow(d.id):await go('monitor')
  }
  if(['md','csv','json','shot'].includes(a))return save(a==='shot'?'jpg':a);
  if(['track','browse','fetch'].includes(a)){
    const u=current.result.sources[id].url;
    if(a==='track')return await go('monitor',{urls:[u]});
    return await submit({mode:a==='browse'?'browser':'fetch',urls:[u]})
  }
  if(a==='act')return await action({op:id});
  if(a==='suggest'||a==='ask')return await action({op:a==='ask'?'extract':'suggest',value:$('instruction').value});
  if(a==='apply'&&suggestion)return await action({op:suggestion.op,id:suggestion.id,value:suggestion.value});
  if(a==='control'){
    const c=current.screen.controls.find(x=>x.id===$('control').value);
    if(!c)throw Error('Нет доступных элементов.');
    return await action({op:c.kind,id:c.id,value:$('value')?.value||''})
  }
 }catch(e){notify(e.message)}finally{b.disabled=false}
});
setInterval(async()=>{
 if(document.hidden||current)return;
 try{
  await sync();
  if($('watch'))$('watch').innerHTML=monitorList();
  if($('recent'))$('recent').innerHTML=jobs(state.jobs.slice(0,4));
  $('filter')?.refreshHistory?.()
 }catch{}
},12000);

