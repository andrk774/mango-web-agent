'use strict';
const desktop20=(()=>{
 const standalone=document.getElementById('mango-desktop');
 const fileOnly=!!standalone&&standalone.hasAttribute('data-offline');
 const apps={
  home:['Рабочий стол','#1f93ba','M3 4h18v13H3zM8 21h8m-4-4v4'],
  hub24:['Источники и загрузки','#187666','M3 5h18v14H3zM3 10h18M9 10v9M13 14h4'],
  lab23:['Инструменты Mango','#157a68','M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 17h6M17 14v6'],
  work22:['Artex и проекты','#098976','M9 2l2 7 7 2-7 2-2 7-2-7-6-2 6-2zM18 1v7m-3-4h6M18 15v7m-3-4h6'],
  vault:['Мой архив','#28b6b0','M3 3h18v5H3zM5 8v13h14V8M9 12h6'],
  files:['Проводник','#f6b74d','M2 6V4h7l3 3h10v13H2zM2 10h20'],
  search:['Поиск','#56b3fb','M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0zM16 16l6 6'],
  disk:['Карта диска','#29c9b6','M10 3a9 9 0 1 0 11 11H10zM14 2v8h8a9 9 0 0 0-8-8z'],
  tasks:['Диспетчер задач','#a18aff','M3 4h18v16H3zM3 13h5l2-5 4 9 2-5h5'],
  notes:['Блокнот','#51b2cf','M5 4h14v17H5zM8 2v4m4-4v4m4-4v4M9 11h6m-6 4h4'],
  calc:['Калькулятор','#ff8171','M5 2h14v20H5zM8 6h8M9 11h.5m5 0h.5M9 15h.5m5 0h.5M9 18h.5m5 0h.5'],
  photos:['Фотографии','#eb7aa4','M3 4h18v16H3zM4 18l6-6 4 4 3-3 4 4M8 9h.1'],
  music:['Медиаплеер','#f08358','M4 5h16v14H4zM10 9l5 3-5 3z'],
  windows:['Windows','#5195f6','M2 3h8v8H2zM14 3h8v8h-8zM2 15h8v7H2zM14 15h8v7h-8z'],
  settings:['Настройки','#849bb6','M3 7h3m5 0h10M3 17h10m5 0h3M6 4h5v6H6zM13 14h5v6h-5z'],
  devices:['Устройства и RGB','#29bf9e','M5 9a7 7 0 0 1 14 0v6a7 7 0 1 1-14 0zM12 2v8M5 10h14'],
  live:['Mango Live','#ed5b7c','M2 5h13v14H2zM15 10l7-4v12l-7-4z'],
  calendar:['Календарь','#ec797e','M3 5h18v16H3zM3 10h18M7 3v4M17 3v4M8 14h.1M12 14h.1M16 14h.1M8 17h.1'],
  alerts:['Уведомления','#ba83dc','M5 10a7 7 0 0 1 14 0v4l2 4H3l2-4zM10 21h4'],
  start:['Пуск','#21bb9a','M3 19V5l9 10 9-10v14M8 18l4 4 4-4'],
  bin:['Корзина Windows','#67a0d6','M4 6h16M9 6V3h6v3M6 7l1 14h10l1-14M10 10v7m4-7v7']
 };
 const extra={plane:'M2 10L22 2l-6 20-5-8-9-4Zm9 4L22 2',close:'M5 5l14 14M5 19L19 5',back:'M20 12H4l7-7m-7 7 7 7',download:'M12 3v13l-5-5m5 5 5-5M4 16v5h16v-5',arrow:'M5 19L19 5M5 5h14v14',plus:'M12 3v18M3 12h18',min:'M4 12h16',file:'M5 2h9l5 5v15H5zM14 2v6h5M9 13h6m-6 4h4',refresh:'M20 11a8 8 0 1 0-2 6M20 5v6h-6'};
 if(!standalone){modes.desktop=['Рабочий стол','Mango Desktop'];paths.desktop=apps.home[2]}
 const tools=[
  ['Файлы и медиа',[
   ['explorer','Проводник с вкладками','Файлы, архивы и устройства','files'],['bin','Корзина','Восстановление файлов','bin'],
   ['photos','Просмотр фото','Изображения Windows','photos'],['player','Проигрыватель','Аудио и видео','music'],
   ['notepad','Блокнот','Редактор с вкладками','notes'],['calc','Калькулятор','Научный и конвертер','calc']]],
  ['Система',[
   ['tasks','Диспетчер задач','Нагрузка и процессы','tasks'],['chart','Карта диска NTFS','Возможен запрос прав','disk'],
   ['settings','Параметры ПК','Экран, звук и питание','settings'],['events','Журнал событий','Записи Windows','notes'],
   ['devices','Диспетчер устройств','Оборудование и драйверы','devices'],['disks','Управление дисками','Разделы и тома','disk'],
   ['regedit','Редактор реестра','Изменения влияют на ОС','settings']]],
  ['Панели и оформление',[
   ['fly-start','Пуск','Отдельная панель','start'],['fly-quick','Быстрые настройки','Отдельная панель','settings'],
   ['fly-month','Календарь','Отдельная панель','calendar'],['fly-settings','Настройки панели','Параметры WinRust','settings'],
   ['appearance','Оформление Oxid','Параметры темы WinRust','photos'],['alert','Уведомление','Тестовая карточка','alerts']]],
  ['Параметры ПК',[
   ['page-display','Экран','Мониторы, частота и масштаб','home'],['page-sound','Звук','Микшер и устройства','music'],
   ['page-power','Питание и диски','Батарея, схемы питания','disk'],['page-network','Сеть','Адаптеры и Wi-Fi','devices'],
   ['page-bluetooth','Bluetooth','Беспроводные устройства','devices'],['page-apps','Приложения','Управление программами','windows'],
   ['page-personal','Персонализация','Темы и видеообои','photos'],['page-contextmenu','Контекстное меню','Настройки проводника','files'],
   ['page-about','О компьютере','Версия Windows и оборудование','tasks']]],
  ['Обслуживание Windows',[
   ['apps','Установленные приложения','Выборочное удаление','windows'],['startup','Автозагрузка','Фоновые программы','tasks'],
   ['privacy','Конфиденциальность','Разрешения приложений','settings'],['storage','Контроль памяти','Место на диске','disk'],
   ['backup','Резервная копия','Параметры Windows','files'],['power','Питание','Экран и сон','settings']]]
 ];
 let leave;
 const $esc=v=>String(v??'').replace(/[<>"&']/g,c=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const ico=(k,n=19)=>`<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${apps[k]?.[2]||extra[k]}"/></svg>`;
 const badge=k=>`<span class="badge" style="--c:${apps[k][1]}">${ico(k,25)}</span>`;
 const btn=(id,s,cl='',label='')=>`<button type="button" id="${id}" class="${cl}" ${label?'aria-label="'+$esc(label)+'" title="'+$esc(label)+'"':''}>${s}</button>`;
 const tile=(key,style='tile')=>{
  const name=apps[key][0],external=['devices','live'].includes(key);
  const attrs=`class="${style}" title="${name}" aria-label="${name}"`,body=badge(key)+(style==='clear'?'':name);
  return external?`<a ${attrs} target="_blank" rel="noopener" href="${(standalone?'/':'#')+key}">${body}</a>`:
    `<button ${attrs} data-go="${key}">${body}</button>`
 };
 const size=n=>n<1024?n+' Б':n<1048576?(n/1024).toFixed(1)+' КиБ':n<1073741824?(n/1048576).toFixed(1)+' МиБ':(n/1073741824).toFixed(1)+' ГиБ';
 const byMB=n=>size(n*1048576);
 const tidy=x=>x.trim().toLocaleLowerCase('ru');
 const ext=s=>(s.split('.').pop()||'').toLowerCase();
 const photo=s=>/^(png|jpg|jpeg|webp|avif|gif|bmp|ico)$/i.test(ext(s));
 const media=s=>/^(mp3|mp4|m4a|mov|ogg|flac|mkv|webm|wav|opus|oga|ogv)$/i.test(ext(s));
 const office=s=>/^(docx|xlsx|pptx|odt|ods|odp)$/i.test(ext(s));
 const plain=s=>/^(txt|md|markdown|json|csv|tsv|ini|xml|log|yml|yaml|css|js|html?|ts|jsx|py|go|rs|c|cpp|java|sh|sql|toml|srt|vtt)$/i.test(ext(s));
 const kind=s=>photo(s)?'photos':media(s)?'music':plain(s)||office(s)?'notes':'file';
 function scenery(){
  let seed=47;
  const random=()=>((seed=seed*16807%2147483647)/2147483647);
  const trees=(from,n,color,base,slope,h)=>Array.from({length:n},(_,i)=>{
   const x=from+i*9,y=base+i*slope,r=h*(.3+.8*random());
   return `<use href="#pine" x="0" y="0" fill="${color}" transform="translate(${x} ${y}) scale(${r})"/>`
  }).join('');
  const ripples=Array.from({length:70},(_,i)=>{
   const r=random(),y=484+i*3.4;
   return `<path d="M${894+(random()-.5)*(270+i*3)} ${y}h${r*80+5}" stroke="#fff2b4" opacity="${random()*.38}" stroke-width="${r*3}"/>`
  }).join('');
  return `<svg aria-hidden="true" id="land" viewBox="0 0 1400 810" preserveAspectRatio="xMidYMid slice"><defs>
  <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#284d80"/><stop offset=".29" stop-color="#729ad5"/><stop offset=".47" stop-color="#f6b29b"/><stop offset=".61" stop-color="#ffce8a"/><stop offset=".62" stop-color="#70bac8"/><stop offset="1" stop-color="#224675"/></linearGradient>
  <radialGradient id="sun"><stop stop-color="#ffefb5"/><stop offset="1" stop-color="#ffac9e" stop-opacity="0"/></radialGradient>
  <path id="pine" d="M0 -75L-11 -44L-6 -47L-16 -27L-9 -30L-20 -8L-3 -11L-2 0H2L3 -11L19 -8L10 -30L16 -26L6 -47L11 -44Z"/>
  <path id="mtn" d="M-30 418L90 336L115 346L234 261L272 288L321 274L420 368L454 350L593 403L707 334L765 371L804 352L890 397L985 342L1048 357L1160 250L1234 279L1360 189L1430 248V485H-30Z"/></defs>
  <path fill="url(#sky)" d="M0 0H1400V810H0Z"/><circle cx="930" cy="303" r="340" fill="url(#sun)"/>
  <circle cx="930" cy="303" r="78" fill="#ffedc1"/>
  <use href="#mtn" fill="#61588a" opacity=".8"/><use href="#mtn" fill="#395483" opacity=".46" transform="translate(0 970) scale(1 -1)"/>
  <path fill="#3e547f" d="M0 375L167 311L194 323L350 383L398 362L603 441L806 396L976 435L1118 360L1187 381L1400 224V482H0Z"/>
  <path fill="#263e62" d="M0 273L390 395L440 382L709 466L875 443L1116 475L1400 391V487H0Z"/>
  <path fill="#6097b5" d="M0 481H1400V510H0Z"/><path fill="#1b3656" d="M-10 353L630 487L413 526L-10 514Z M910 489L1400 303V546Z"/>
  ${trees(0,69,'#1b3656',398,1.3,.92)}${trees(984,50,'#1b3656',463,-3.1,1.22)}${ripples}
  <path fill="#122946" d="M0 486L402 632L655 659L740 748L1230 598L1400 520V810H0Z"/>
  ${trees(0,78,'#122946',517,2.55,2.6)}${trees(1080,40,'#122946',656,-3.9,2.9)}
  <path d="M1127 190q13-8 23 2q6-14 20-13M1188 160q8-6 16 1q6-9 15-8M1066 165q7-5 13 1q3-7 12-8" fill="none" stroke="#263b5c" stroke-width="3"/></svg>`
 }
 // Recursive descent with a closed grammar. No expression is passed to the JS runtime.
 function calculate(text){
  const s=text.replaceAll(',','.').replaceAll('×','*').replaceAll('÷','/').replace(/\s+/g,'');
  if(s.length>140||!s)throw Error('Введите выражение.');
  let i=0;
  function accept(c){if(s.startsWith(c,i)){i+=c.length;return true}return false}
  function atom(){
   if(accept('-'))return -power();
   if(accept('+'))return power();
   if(accept('(')){const v=sum();if(!accept(')'))throw Error('Не закрыта скобка.');return v}
   if(accept('π'))return Math.PI;
   if(accept('√'))return Math.sqrt(atom());
   const m=/^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i.exec(s.slice(i));
   if(!m)throw Error('Проверьте выражение.');
   i+=m[0].length;return Number(m[0])
  }
  function power(){let x=atom();if(accept('%'))x/=100;return accept('^')?Math.pow(x,power()):x}
  function mul(){let v=power();while(true){if(accept('*'))v*=power();else if(accept('/'))v/=power();else return v}}
  function sum(){let v=mul();while(true){if(accept('+'))v+=mul();else if(accept('-'))v-=mul();else return v}}
  const result=sum();if(i!==s.length||!Number.isFinite(result))throw Error('Проверьте выражение или деление на ноль.');
  return String(+result.toPrecision(13))
 }
 async function extract(file){
  if(plain(file.name))return file.slice(0,2*1024*1024).text();
  if(file.size>16*1024*1024)throw Error('Для поиска в документе выберите файл до 16 МиБ.');
  if(ext(file.name)==='pdf'){
   const lib=await import(fileOnly?standalone.dataset.pdf:'./pdf.min.mjs');
   lib.GlobalWorkerOptions.workerSrc=fileOnly?standalone.dataset.worker:'./pdf.worker.min.mjs';
   const job=lib.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,useSystemFonts:true});
   try{
    const doc=await job.promise;let all='';
    for(let i=1;i<=Math.min(doc.numPages,60)&&all.length<2000000;i++){
     const page=await doc.getPage(i);const t=await page.getTextContent();all+=t.items.map(v=>v.str||'').join(' ')+'\n';page.cleanup()
    }return all
   }finally{await job.destroy()}
  }
  if(office(file.name)){
   let limit=0;
   const files=fflate.unzipSync(new Uint8Array(await file.arrayBuffer()),{filter:e=>{
    if(!/^(word\/document|ppt\/slides\/slide\d+|xl\/sharedStrings|xl\/worksheets\/sheet\d+|content)\.xml$/.test(e.name))return false;
    limit+=e.originalSize;if(limit>12*1024*1024)throw Error('Слишком большой документ.');return true
   }});
   return Object.values(files).map(bytes=>{
    const xml=new TextDecoder().decode(bytes);if(/<!DOCTYPE/i.test(xml))throw Error('Формат XML не поддерживается.');
    return new DOMParser().parseFromString(xml,'application/xml').documentElement.textContent
   }).join(' ').slice(0,2000000)
  }
  return ''
 }
 function mount(parent,mediaVideo){
  leave?.();
  const host=document.createElement('div');host.id='desktop20';parent.replaceChildren(host);
  const root=host.attachShadow({mode:'open'}),$=id=>root.getElementById(id);
  const ctrl=new AbortController(),signal=ctrl.signal;
  const store=(k,v)=>localStorage.setItem('mango-desk20-'+k,JSON.stringify(v));
  function get(k,fallback){try{return JSON.parse(localStorage.getItem('mango-desk20-'+k))??fallback}catch{return fallback}}
  const tabs=[{name:'Все файлы',prefix:'',filter:''}];
  let tab=0,active='home',last='files',stats={local:false},rev=0,working=false,noticeTimer;
  let items=[],dirLabel='',chosen=new Set(),urls=[],logs=[],chart=[],alerts=0,scanId=0,mediaPos=0;
  let theme=get('theme','lake'),notes=get('notes',[{name:'Заметка 1',body:''}]),noteAt=0,hot=get('keys',{files:'1',search:'2',notes:'3',calc:'4',tasks:'5',settings:'6'});
  let result='',equation='',calcLog=[],filters='',calendar=new Date(),nativeGroup=0;
  const mainApps=['files','search','disk','tasks','notes','calc','photos','music','windows',...(fileOnly?['calendar','alerts']:['devices','live']),'settings'];
  const catalogue=[...mainApps,'vault','work22','lab23','hub24'];
  const links=standalone?['/devices','/live']:['#devices','#live'];
  const endpoint=standalone?'/desktop-action':'api/desktop';
  const isLoopback=!fileOnly&&['localhost','127.0.0.1'].includes(location.hostname);
  const guard=fn=>async e=>{try{await fn(e)}catch(ex){if(ex.name!=='AbortError')notice(ex.message||'Операция не выполнена.',true)}};
  const click=(id,fn)=>{if($(id))$(id).onclick=guard(fn)};
  const all=(sel,fn)=>root.querySelectorAll(sel).forEach(fn);
  root.innerHTML=`<style></style><article id="canvas">${scenery()}<div id="veil"></div>
    <header><button id="brand">${ico('start',27)}<span>Mango <small>Desktop 29</small></span></button>
    <div class="row">${fileOnly?'':'<a class="bright" href="/agent/control-deck/" target="_blank" rel="noopener">Control Deck</a><a href="/agent/control-deck/service.html" target="_blank" rel="noopener">Mobile Service</a>'}<span id="status" class="status">Mango</span>${btn('bell',ico('alerts'),'sq','Уведомления')}${btn('prefs',ico('settings'),'sq','Настройки')}</div></header>
    <div id="main"></div>
    <div id="message" class="soft" role="status" hidden></div>
    <nav class="soft dock" aria-label="Панель задач">${tile('start','clear')}<span class="div"></span>${['files','search','tasks','notes','windows',fileOnly?'calc':'live'].map(k=>tile(k,'clear')).join('')}<span class="div"></span><button id="clock" class="clear" title="Календарь"></button></nav>
    <input id="folder" type="file" webkitdirectory multiple hidden><input id="pick" type="file" multiple hidden>
   </article>`;
  root.querySelector('style').textContent=STYLES_HERE;
  $('canvas').dataset.theme=theme;
  const view=$('main');
  function notice(s,bad=false){
   if(signal.aborted)return;
   logs.unshift({s,time:new Date().toLocaleTimeString('ru'),bad});logs.length=Math.min(logs.length,80);alerts++;
   $('message').hidden=false;$('message').className='soft'+(bad?' bad':'');$('message').textContent=s;
   $('bell').innerHTML=ico('alerts')+' '+alerts;
   clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('message').hidden=true,6000)
  }
  function tick(){
   const now=new Date(),time=now.toLocaleTimeString('ru',{hour:'2-digit',minute:'2-digit'});
   $('clock').textContent=time;
   if($('now')){$('now').textContent=time;$('date').textContent=now.toLocaleDateString('ru',{weekday:'long',day:'numeric',month:'long'})}
  }
  async function api(op,extra={}){
   const res=await fetch(endpoint,{method:'POST',headers:{'X-Mango':'1','Content-Type':'application/json'},body:JSON.stringify({op,...extra}),signal:AbortSignal.timeout(['launch','context22'].includes(op)?120000:20000)});
   const data=await res.json();if(!res.ok)throw Error(data.detail||'Нет соединения с Mango.');return data
  }
  const nativeReady=()=>!!stats.local&&!!stats.windows;
  const download=()=>standalone?'':`<a class="bright" download href="Mango-Desktop.zip">${ico('download')} Скачать для Windows</a>`;
  function meters(){
   if(fileOnly)return `<div class="row">${ico('notes',22)}<h3>Блокнот</h3></div><p>Сохранено заметок · ${notes.length}</p>${tile('notes','app')}`;
   if(!stats.local)return `<div class="row">${ico('windows',23)}<h3>Версия для ПК</h3></div><p>Окна Windows, Mango Live и управление устройствами в одной папке.</p>${download()}`;
   return `<div class="line"><h3>Ресурсы</h3>${ico('tasks')}</div>
    <div><div class="line"><small>Процессор</small><span class="metric">${stats.cpu==null?'Замер…':stats.cpu+'%'}</span></div><div class="bar"><span style="width:${stats.cpu||0}%"></span></div></div>
    <div class="line"><small>ОЗУ свободно</small><b>${byMB(stats.ram)}</b></div>
    <div><div class="line"><small>Место на диске</small><b>${byMB(stats.free)}</b></div><div class="bar"><span style="width:${stats.total?100*stats.free/stats.total:0}%;--c:#76beff"></span></div></div>`
  }
  async function refresh(first=false){
   if(working||!isLoopback||(!first&&(!stats.local||document.hidden||!['home','tasks'].includes(active))))return;
   working=true;
   try{
    const fresh=await api('state');if(signal.aborted)return;
    const changed=stats.local!==fresh.local||stats.windows!==fresh.windows;stats=fresh;
    if(stats.cpu!=null){chart.push(stats.cpu);chart=chart.slice(-48)}
    $('status').textContent=stats.local?(stats.windows?'Windows · локально':'Локально'):'Веб-режим';
    if(changed&&['tasks','windows'].includes(active)){render();return}
    if($('meters')&&stats.local)$('meters').innerHTML=meters();
    graph()
   }catch{if(!signal.aborted)$('status').textContent='Нет связи'}finally{working=false}
  }
  function graph(){
   if(!$('graph'))return;
   const nums=[...Array(48-chart.length).fill(0),...chart];
   $('graph').innerHTML=`<svg viewBox="0 0 470 118" width="100%" role="img" aria-label="Загрузка процессора">
   <path d="M0 9H470M0 34H470M0 59H470M0 84H470M0 109H470" stroke="#accaff25"/>
   <path d="M0 109 L${nums.map((v,i)=>i*10+' '+(109-v)).join(' L')} L470 109Z" fill="#59eabb25" stroke="var(--hot)" stroke-width="2"/></svg>`
  }
  function cleanup(){
   dispose23();rev++;scanId++;
   for(const url of urls)URL.revokeObjectURL(url);
   urls=[];$('preview')?.replaceChildren()
  }
  function go(key){
   if(!Object.hasOwn(apps,key))return;
   if(fileOnly&&(key==='devices'||key==='live'))return;
   if(key==='devices'||key==='live'){window.open(links[key==='live'?1:0],'_blank','noopener');return}
   if(active!=='home'&&active!=='start')last=active;
   active=key;render()
  }
  function render(){
   if(signal.aborted)return;
   cleanup();
   all('nav [data-go]',n=>n.setAttribute('aria-current',String(n.dataset.go===active)));
   if(active==='home'){home();return}
   view.innerHTML=`<section class="window soft"><div class="line titlebar"><div class="row">${badge(active)}<h2>${apps[active][0]}</h2></div><div class="row">${btn('mini',ico('min'),'clear sq','Свернуть')}${btn('close',ico('close'),'clear sq','На рабочий стол')}</div></div><div class="content stack" id="body"></div></section>`;
   click('mini',()=>go('home'));click('close',()=>go('home'));
   ({start,files,hub24:guard(hub24),lab23:guard(lab23),work22:guard(work22),vault:guard(vault),search,disk,notes:editor,calc,photos:gallery,music:gallery,windows,settings,calendar:month,alerts:messages,tasks})[active]()
  }
  function home(){
   view.innerHTML=`<div id="home"><div>
    <div id="now"></div><div id="date"></div>
    <label class="homebar soft">${ico('search',21)}<input id="quick" type="search" placeholder="Поиск файлов и приложений" aria-label="Быстрый поиск"><kbd>Ctrl K</kbd></label>
    <div id="results" class="tiles">${mainApps.map(k=>tile(k)).join('')}</div></div>
    <div id="widgets" class="stack"><div id="meters" class="soft widget stack">${meters()}</div>
    <div class="soft widget stack"><div class="line"><h3>${dirLabel?'Текущая папка':'Личные файлы'}</h3>${ico('files')}</div>
    <p>${dirLabel?$esc(dirLabel)+' · '+items.length+' файлов':'Откройте папку для поиска и анализа места. Файлы остаются на вашем устройстве.'}</p>
    ${btn('choose',dirLabel?'К файлам':'Выбрать папку',stats.local?'bright':'')}
    <button data-go="vault" class="vaultLink">${ico('vault')} Мой архив <small>Telegram</small></button>
    <button data-go="hub24" class="vaultLink24">${ico("hub24")} Источники <small>${fileOnly?"Входящие":"Сбор · Загрузки"}</small></button>
    <button data-go="lab23" class="labLink23">${ico("lab23")} Инструменты <small>Память · Голос · Дубли</small></button>
    <button data-go="work22" class="toolsLink">${ico('work22')} Artex <small>GitHub · Сценарии</small></button></div></div></div>`;
   tick();click('choose',()=>dirLabel?go('files'):$('folder').click());
   $('quick').oninput=e=>{
    const q=tidy(e.target.value),a=$('results');
    a.className=q?'soft panel stack':'tiles';a.innerHTML=q?matches(q):mainApps.map(k=>tile(k)).join('')
   };
   $('quick').onkeydown=e=>{if(e.key==='Enter'){$('results').querySelector('button,a')?.click()}}
  }
  function matches(q){
   const which=catalogue.filter(k=>tidy(apps[k][0]+' '+k+(k==='vault'?' telegram телеграм хранилище tele2drive':k==='work22'?' artex github гитхаб память сценарии корзина резервные копии':'' )).includes(q)),found=items.filter(f=>tidy(f.path).includes(q)).slice(0,7);
   let amount='';try{if(/[+*%^/×÷-]/.test(q))amount=`<button data-math="${$esc(q)}" class="app">${badge('calc')} ${$esc(q)} = ${calculate(q)}</button>`}catch{}
   return amount+which.map(k=>tile(k,'app')).join('')+found.map(row).join('')||'<p>Совпадений нет. Для поиска добавьте файлы или откройте папку.</p>'
  }
  function start(){
   $('body').innerHTML=`<div class="line"><span class="eyebrow">Все приложения</span>${btn('last','Вернуться · '+apps[last][0],'mini')}</div><div class="suggestions">${[...new Set([...catalogue,'calendar','alerts'])].map(k=>tile(k,'app')).join('')}</div>`;
   click('last',()=>go(last))
  }
  function windows(){
   const [title,group]=tools[nativeGroup];
   $('body').innerHTML=`<div class="line"><div class="stack"><h2>Локальные окна Windows</h2><p>${nativeReady()?'Переносимые компоненты WinRust 0.8.7 и системные параметры. Каждое приложение открывается отдельно.':'На ПК с Windows распакуйте комплект и запустите Start-Mango.cmd. Здесь доступен обзор функций.'}</p></div>${nativeReady()?'':download()}</div>
    <div class="tabbar">${tools.map(([n],i)=>btn('group'+i,n,i===nativeGroup?'on':'')).join('')}</div>
    <div class="suggestions">${group.map(([key,name,hint,k])=>nativeReady()&&stats.tools.includes(key)?`<button class="app" data-start="${key}">${badge(k)}<span class="grow">${name}<small>${hint}</small></span>${ico('arrow',16)}</button>`:`<div class="tile">${badge(k)}<b>${name}</b><small>${hint}</small></div>`).join('')}</div>
    <div class="tip">${['Системные ассоциации файлов не меняются. Для работы прямо в браузере откройте «Проводник» на рабочем столе.','Действия внутри утилит меняют настройки вашего компьютера. Перед редактированием сделайте резервную копию.','Всплывающие панели открываются в режиме просмотра. Оформление Mango меняется в его собственных настройках.','Параметры меняют состояние компьютера. Для видеообоев выберите локальный файл. Доступность отдельных настроек зависит от версии Windows.','Здесь открываются стандартные разделы Windows. Вы сами выбираете изменения. Автоматического удаления программ нет.'][nativeGroup]}</div>`;
   tools.forEach((_,i)=>click('group'+i,()=>{nativeGroup=i;windows()}))
  }
  function tasks(){
   $('body').innerHTML=`<div class="pair"><div class="stack panel" id="meters">${meters()}</div>
   <div class="stack panel"><h3>${stats.local?'Процессор · до 96 секунд':'Рабочее пространство'}</h3>${stats.local?'<div id="graph"></div>':`<p>Системные показатели доступны в локальной версии.</p><div>Файлов в этой вкладке · ${items.length}</div><div>Локальных заметок · ${notes.length}</div>`}</div></div>
   ${nativeReady()?`<div class="actions">${btn('procs','Показать 50 процессов по памяти')}<button data-start="tasks" class="bright">Диспетчер Windows ${ico('arrow')}</button></div><div id="proclist" class="listing"></div>`:''}
   <div class="line"><span>Данные выбранных файлов</span>${btn('clearFiles','Отсоединить файлы','plain')}</div>`;
   graph();
   click('procs',async()=>{
    const box=$('proclist');box.textContent='Читаю список процессов…';
    const r=await api('processes',{confirm:true});
    box.innerHTML=r.items.map(p=>`<div class="entry"><span>${$esc(p.name)} <small>PID ${p.pid}</small></span><b>${p.mb} МиБ</b></div>`).join('')
   });
   click('clearFiles',()=>{resetFiles([], '');render();notice('Файлы отсоединены. Оригиналы остались на диске.')})
  }
  function resetFiles(data,name){
   cleanup();dirLabel=name;chosen.clear();
   items=data.map((file,i)=>{const path=file.webkitRelativePath?file.webkitRelativePath.split('/').slice(1).join('/'):file.name;return {file,id:i,path,name:file.name,lower:tidy(path)}});
   tabs.splice(0,tabs.length,{name:'Все файлы',prefix:'',filter:''});tab=0;mediaPos=0;filters=''
  }
  function row(f){
   return `<button data-file="${f.id}" class="grow clear">${ico(kind(f.name))}<span class="name">${$esc(f.path)}</span><small>${size(f.file.size)}</small></button>`
  }
  function loadPicker(accept=''){
   $('pick').accept=accept;$('pick').click()
  }
  function picker(){
   return `<div class="actions">${btn('dir',ico('files')+' Открыть папку','bright')}${btn('add',ico('plus')+' Файлы')}<button data-go="vault">${ico('vault')} Мой архив</button>${dirLabel?`<small>${$esc(dirLabel)} · ${items.length} файлов</small>`:''}</div>`
  }
  function bindPicker(){
   click('dir',()=>$('folder').click());click('add',()=>loadPicker())
  }
  for(const key of ['folder','pick'])$(key).onchange=guard(e=>{
   const data=Array.from(e.target.files);e.target.value='';if(!data.length)return;
   const dest=['photos','music','disk','search'].includes(active)?active:'files';
   resetFiles(data,key==='folder'?data[0].webkitRelativePath.split('/')[0]:'Выбранные файлы');
   go(dest)
  });
  function empty(){return '<div class="empty panel stack"><h2>Откройте папку или выберите файлы</h2><p>Содержимое читается на вашем устройстве, пока этот раздел открыт. Оригиналы остаются без изменений.</p></div>'}
  function files(){
   const t=tabs[tab];
   $('body').innerHTML=picker()+(!items.length?empty():`<div class="tabbar">${tabs.map((x,i)=>btn('tab'+i,$esc(x.name),i===tab?'on':'')).join('')}
    ${btn('newtab','＋','mini','Новая вкладка')}${tabs.length>1?btn('minus','×','mini','Закрыть вкладку'):''}</div>
    <div class="row">${btn('up',ico('back'),'sq','Папка выше')}<input class="grow" type="search" id="filter" aria-label="Фильтр" value="${$esc(t.filter)}" placeholder="Поиск в этой папке"><select aria-label="Сортировка" id="sort"><option value="name">По имени</option><option value="size">По размеру</option><option value="time">По дате</option></select></div>
    <div id="path" class="sub"></div><div class="listing" id="rows"></div>
    <div class="row">${btn('mark','Выбрать найденные','mini')}${btn('none','Снять выбор','mini')}${btn('archive','Скачать ZIP','mini')}${btn('keep',ico('vault',16)+' В мой архив','mini')}<small id="selected"></small></div><div id="preview" hidden></div>`);
   bindPicker();if(!items.length)return;
   tabs.forEach((_,i)=>click('tab'+i,()=>{tab=i;render()}));
   click('newtab',()=>{if(tabs.length>=10)throw Error('Открыто десять вкладок.');tab=tabs.push({name:'Все файлы',prefix:'',filter:''})-1;render()});
   click('minus',()=>{tabs.splice(tab,1);tab=Math.max(0,tab-1);render()});
   const navigate=prefix=>{t.prefix=prefix;t.name=prefix.split('/').at(-2)||'Все файлы';t.filter='';render()};
   $('up').disabled=!t.prefix;click('up',()=>navigate(t.prefix.replace(/[^/]+\/$/,'')));
   let list=[],page=0;
   const count=()=>{$('selected').textContent='Выбрано · '+chosen.size;$('archive').disabled=$('keep').disabled=!chosen.size};
   function rows(){
    const q=tidy(t.filter),dirs=new Set();
    list=items.filter(f=>{
     if(!f.path.startsWith(t.prefix))return false;
     const part=f.path.slice(t.prefix.length);
     if(!q&&part.includes('/')){dirs.add(part.split('/')[0]);return false}
     return !q||f.lower.includes(q)
    });
    const sort=$('sort').value;
    list.sort((a,b)=>sort==='size'?b.file.size-a.file.size:sort==='time'?b.file.lastModified-a.file.lastModified:a.name.localeCompare(b.name,'ru',{numeric:true}));
    const result=[...Array.from(dirs).sort().map(name=>({folder:name})),...list],max=Math.max(0,Math.ceil(result.length/125)-1);
    page=Math.min(max,page);
    $('path').textContent=(t.prefix||'/')+' · '+result.length+' элементов';
    $('rows').innerHTML=result.slice(page*125,(page+1)*125).map(f=>f.folder?`<button data-dir="${$esc(f.folder)}">${ico('files')} ${$esc(f.folder)}</button>`:`<label><input aria-label="Выбрать ${$esc(f.name)}" type="checkbox" data-check="${f.id}" ${chosen.has(f.id)?'checked':''}>${row(f)}</label>`).join('')||'<p>Ничего не найдено.</p>';
    if(max)$('rows').insertAdjacentHTML('beforeend',`<div class="line">${btn('prev','Назад')}${page+1} / ${max+1}${btn('next','Далее')}</div>`);
    click('prev',()=>{page=Math.max(0,page-1);rows()});click('next',()=>{page++;rows()});
    all('[data-dir]',el=>el.onclick=()=>navigate(t.prefix+el.dataset.dir+'/'));
    all('[data-check]',el=>el.onchange=()=>{if(el.checked)chosen.add(+el.dataset.check);else chosen.delete(+el.dataset.check);count()});
    $('rows').scrollTop=0;count()
   }
   $('sort').onchange=rows;
   $('filter').oninput=e=>{t.filter=e.target.value;page=0;rows()};
   click('mark',()=>{for(const f of list)chosen.add(f.id);rows()});click('none',()=>{chosen.clear();rows()});
   click('archive',async()=>downloadFile(await zipFiles(Array.from(chosen,i=>items[i])),'Mango-Files.zip'));
   click('keep',()=>saveVault(Array.from(chosen,i=>items[i]),'Проводник'));
   rows()
  }
  // SYNC_MODULE
  // VAULT_MODULE
  // WORK_MODULE
  // LAB_MODULE
  async function zipFiles(members){
    const data=Object.create(null),names=new Set();
    if(members.length>3000||members.reduce((n,f)=>n+f.file.size,0)>100*1024*1024)throw Error('За один раз выберите до 3000 файлов общим размером до 100 МиБ.');
    for(const {path,file} of members){
     if(path.includes('\\')||path.includes(':')||path.split('/').some(v=>['','..','.','__proto__','constructor','prototype'].includes(v)))throw Error('Проверьте имена выбранных файлов.');
     if(names.has(path))throw Error('Имена повторяются. Соберите архивы по отдельности.');
     names.add(path);data[path]=new Uint8Array(await file.arrayBuffer())
    }
    const zipped=await new Promise((ok,fail)=>fflate.zip(data,{level:0},(err,bytes)=>err?fail(err):ok(bytes)));
    return new File([zipped],'Mango-Files.zip',{type:'application/zip'})
  }
  function downloadFile(blob,name){
   if(fileOnly&&window.MangoFiles){
    if(blob.size>20*1024*1024){notice('Для Android выгружайте до 20 МиБ за раз.',true);return}
    const reader=new FileReader();
    reader.onload=()=>MangoFiles.exportFile(name,String(reader.result).split(',')[1]);
    reader.onerror=()=>notice('Не удалось подготовить файл.',true);
    reader.readAsDataURL(blob);return
   }
   const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)
  }
  async function preview(f){
   if(active==='home'||active==='start')go('files');
   if(!$('preview')||!f)return;
   cleanup();
   const gen=rev,box=$('preview'),url=URL.createObjectURL(f.file);
   urls.push(url);box.hidden=false;box.className='panel stack';
   box.innerHTML=`<div class="line"><b>${$esc(f.name)}</b><div class="row">${btn('savefile',ico('download')+' Скачать','mini')}${btn('dismiss',ico('close'),'sq','Закрыть просмотр')}</div></div><div id="reader"></div>`;
   click('savefile',()=>downloadFile(f.file,f.name));click('dismiss',()=>{cleanup();box.hidden=true});
   if(photo(f.name)){
    const image=new Image();image.alt=f.name;image.src=url;image.onclick=()=>image.classList.toggle('zoom');
    image.onerror=()=>image.replaceWith('Браузер не смог прочитать изображение.');
    $('reader').append(image)
   }else if(media(f.name)){
    const player=document.createElement(/^(mp3|m4a|ogg|flac|wav|opus|oga)$/i.test(ext(f.name))?'audio':'video');
    player.controls=true;player.src=url;player.preload='metadata';
    player.onerror=()=>player.replaceWith('Этот кодек недоступен в браузере. В Windows можно открыть отдельный проигрыватель.');
    if(active==='music')player.onended=()=>{const list=items.filter(i=>media(i.name)),next=list[mediaPos+1];if(next){mediaPos++;$('position').textContent=(mediaPos+1)+' / '+list.length;preview(next);$('reader')?.firstChild?.play?.().catch(()=>{})}};
    $('reader').append(player)
   }else if(plain(f.name)||office(f.name)||ext(f.name)==='pdf'){
    const pre=document.createElement('pre');pre.textContent='Извлекаю текст…';$('reader').append(pre);
    let text;
    try{text=await extract(f.file)}catch{pre.textContent='Не удалось извлечь текст. Проверьте формат или размер документа.';return}
    if(gen!==rev)return;
    pre.textContent=text.slice(0,120000)||'Текст не найден. Отсканированные страницы не распознаются.';
    if(text.length>120000)pre.append('\n… Показан начальный фрагмент.');
    if(plain(f.name)&&f.file.size<=300000){
     box.insertAdjacentHTML('beforeend',btn('toNote','Скопировать в блокнот'));
     click('toNote',()=>{addNote(f.name,text);go('notes')})
    }
   }else $('reader').textContent='Просмотр формата не поддерживается. Файл можно скачать.';
   if(gen===rev)box.scrollIntoView({block:'nearest'})
  }
  function gallery(){
   const images=active==='photos',list=items.filter(f=>(images?photo:media)(f.name));
   $('body').innerHTML=`<div class="row">${btn('loadMedia',images?'Открыть фото':'Открыть аудио или видео','bright')}${btn('dir','Выбрать папку')}<small>${list.length} файлов</small></div>`+(list.length?`<div class="line">${btn('before','← Назад')}<span id="position"></span>${btn('after','Далее →')}</div><div id="preview"></div><div class="listing">${list.slice(0,300).map(row).join('')}</div>`:empty());
   click('loadMedia',()=>loadPicker(images?'image/*':'audio/*,video/*'));click('dir',()=>$('folder').click());
   if(!list.length)return;
   const jump=guard(async pos=>{mediaPos=(pos+list.length)%list.length;$('position').textContent=(mediaPos+1)+' / '+list.length;await preview(list[mediaPos])});
   click('before',()=>jump(mediaPos-1));click('after',()=>jump(mediaPos+1));
   all('[data-file]',n=>n.onclick=e=>{e.stopPropagation();jump(list.findIndex(f=>f.id===+n.dataset.file))});jump(0)
  }
  function disk(){
   const groups=new Map(),total=items.reduce((n,f)=>n+f.file.size,0);
   for(const f of items){
    const k=f.path.includes('/')?f.path.split('/')[0]+'/':ext(f.name).slice(0,16).toUpperCase();
    if(!groups.has(k))groups.set(k,{k,bytes:0,files:[]});
    const group=groups.get(k);group.bytes+=f.file.size;group.files.push(f)
   }
   const list=[...groups.values()].sort((a,b)=>b.bytes-a.bytes);
   $('body').innerHTML=picker()+(!items.length?empty():`<div class="line"><h2>Всего ${size(total)}</h2>${btn('csv','Скачать CSV','mini')}</div>
    <div class="map">${list.slice(0,18).map(({k,bytes},i)=>`<button data-part="${i}" style="--c:hsl(${(174+i*43)%360} 75% 65%);flex:${Math.max(1,Math.round(100*bytes/(total||1)))} 0 11%"><b>${$esc(k)}</b>${size(bytes)}</button>`).join('')}</div>
    <div class="line"><p>По папкам и типам · самые крупные группы, до 18</p>${btn('largest','Крупнейшие файлы','mini')}</div><div id="large" class="listing"></div><div id="preview" hidden></div>`);
   bindPicker();if(!items.length)return;
   const show=a=>$('large').innerHTML=a.slice().sort((a,b)=>b.file.size-a.file.size).slice(0,60).map(row).join('');
   all('[data-part]',n=>n.onclick=()=>show(list[+n.dataset.part].files));click('largest',()=>show(items));show(items);
   click('csv',()=>{
    const lines=items.map(f=>'"'+f.path.replace(/^(\s*[=+\-@])/,"'$1").replaceAll('"','""')+'";'+f.file.size);
    downloadFile(new Blob(['\uFEFFФайл;Байт\r\n'+lines.join('\r\n')],{type:'text/csv'}),'Mango-Disk.csv')
   })
  }
  function search(){
   $('body').innerHTML=picker()+`<div class="row"><input id="query" class="grow" type="search" placeholder="Имя или текст" aria-label="Искать" maxlength="200"><input id="suffix" style="width:100px" aria-label="Расширение" placeholder="*.pdf">${btn('find','Найти','bright')}${btn('cancel','Стоп')}</div>
   <label class="row"><input type="checkbox" id="inside"> Искать в тексте файлов, PDF, Office и OpenDocument</label>
   <small>Текст до 2 МиБ, документы до 16 МиБ и первые 60 страниц PDF. Для изображений без текста поиск по имени.</small>
   <div id="count" role="status"></div><div class="listing" id="hits"></div><div id="preview" hidden></div>`;
   bindPicker();$('query').value=filters;$('cancel').hidden=true;$('query').focus();
   click('cancel',()=>{scanId++;$('count').textContent='Поиск остановлен.';$('cancel').hidden=true;$('find').disabled=false});
   $('query').oninput=e=>filters=e.target.value;
   $('query').onkeydown=e=>{if(e.key==='Enter')$('find').click()};
   click('find',async()=>{
    const q=tidy($('query').value),suffix=tidy($('suffix').value).replace(/^\*?\./,''),inside=$('inside').checked;
    if(!items.length)throw Error('Сначала откройте папку или добавьте файлы.');
    const id=++scanId;let found=0,done=0,skipped=0;
    const hits=$('hits'),count=$('count');hits.replaceChildren();$('cancel').hidden=false;$('find').disabled=true;
    for(const f of items){
     if(id!==scanId)return;
     done++;
     if(suffix&&ext(f.name)!==suffix)continue;
     let yes=f.lower.includes(q),excerpt='';
     if(!yes&&inside&&(plain(f.name)||office(f.name)||ext(f.name)==='pdf')){
      try{
       const text=await extract(f.file);if(id!==scanId)return;
       const i=text.toLocaleLowerCase('ru').indexOf(q);if(i>=0){yes=true;excerpt=text.slice(Math.max(0,i-48),i+95)}
      }catch{skipped++}
     }
     if(yes&&found++<250)hits.insertAdjacentHTML('beforeend',row(f)+(excerpt?`<small>${$esc(excerpt)}</small>`:''));
     if(done%20===0||inside){count.textContent='Проверено '+done+' из '+items.length;if(done%20===0)await new Promise(ok=>setTimeout(ok,0))}
    }
    if(id!==scanId)return;
    count.textContent='Найдено · '+found+(found>250?' (первые 250)':'')+(skipped?' · не прочитано '+skipped:'');
    $('cancel').hidden=true;$('find').disabled=false
   })
  }
  function addNote(name,body){
   if(notes.length>=24)throw Error('Открыто 24 заметки. Закройте одну из них после сохранения.');
   notes.push({name,body});noteAt=notes.length-1;store('notes',notes)
  }
  function editor(){
   const note=notes[noteAt];
   $('body').innerHTML=`<div class="tabbar">${notes.map((n,i)=>btn('note'+i,$esc(n.name||'Без названия'),i===noteAt?'on':'')).join('')}${btn('more','＋','mini','Новая заметка')}</div>
    <div class="row"><input class="grow" id="name" aria-label="Название" maxlength="95">${btn('openNote','Открыть')}${btn('saveNote','Скачать','bright')}${btn('removeNote',ico('close'),'sq','Удалить заметку')}</div>
    <textarea id="text" spellcheck="true" aria-label="Текст заметки" maxlength="500000" placeholder="Начните печатать…"></textarea>
    <div class="line"><small id="saved"></small>${window.showSaveFilePicker?btn('saveAs','Сохранить как…','mini'):''}</div>
    <input type="file" id="noteFile" accept=".txt,.md,.csv,.json,.log,text/*" hidden>`;
   $('name').value=note.name;$('text').value=note.body;
   function state(){
    $('saved').textContent=note.body.length+' символов · автоматически сохраняется в браузере'
   }
   state();
   $('text').oninput=$('name').oninput=()=>{
    note.body=$('text').value;note.name=$('name').value;$('note'+noteAt).textContent=note.name||'Без названия';
    try{store('notes',notes);state()}catch{$('saved').textContent='Недостаточно места в браузере. Скачайте заметку.'}
   };
   notes.forEach((_,i)=>click('note'+i,()=>{noteAt=i;editor()}));
   click('more',()=>{addNote('Заметка '+(notes.length+1),'');editor()});
   click('openNote',()=>$('noteFile').click());
   $('noteFile').onchange=guard(async()=>{
    const f=$('noteFile').files[0];if(!f)return;
    if(f.size>500000)throw Error('Файл больше 500 000 байт. Откройте его в отдельном окне Windows.');
    addNote(f.name,await f.text());if(active==='notes')editor()
   });
   const filename=()=>((note.name||'Заметка').replace(/[\\/:*?"<>|]/g,'_').replace(/\.(txt|md)$/i,''))+(/\.md$/i.test(note.name)?'.md':'.txt');
   click('saveNote',()=>downloadFile(new Blob([note.body],{type:'text/plain;charset=utf-8'}),filename()));
   click('saveAs',async()=>{
    const h=await window.showSaveFilePicker({suggestedName:filename(),types:[{description:'Текст',accept:{'text/plain':['.txt','.md']}}],excludeAcceptAllOption:true});
    if(!/\.(md|txt)$/i.test(h.name))throw Error('Выберите текстовый файл TXT или MD.');
    const out=await h.createWritable();await out.write(note.body);await out.close();notice('Заметка сохранена в файле.')
   });
   click('removeNote',()=>{
    if(!confirm('Удалить заметку из этого браузера?'))return;
    notes.splice(noteAt,1);if(!notes.length)notes.push({name:'Заметка 1',body:''});
    noteAt=0;store('notes',notes);editor()
   })
  }
  function calc(){
   const keys=['(',')','√','^','⌫','7','8','9','÷','C','4','5','6','×','%','1','2','3','-','π','0','.',',','+','='];
   $('body').innerHTML=`<div class="pair"><div class="stack panel" id="calc"><input id="calcInput" inputmode="decimal" maxlength="140" aria-label="Выражение" placeholder="0"><div class="line"><small>Результат</small><b id="result"></b></div><div id="keys">${keys.map((key,i)=>btn('key'+i,key,key==='='?'bright':'')).join('')}</div></div>
   <div class="panel stack"><h3>История вычислений</h3><div class="listing" id="history"></div>${btn('clearCalc','Очистить историю','mini')}</div></div>`;
   const entry=$('calcInput');entry.value=equation;$('result').textContent=result;
   entry.oninput=()=>equation=entry.value;
   const hist=()=>{
    $('history').innerHTML=calcLog.map(([q,r],i)=>btn('hist'+i,$esc(q)+' = '+$esc(r),'clear')).join('')||'<p>История появится после первого вычисления.</p>';
    calcLog.forEach(([q],i)=>click('hist'+i,()=>{equation=entry.value=q;entry.focus()}))
   };
   hist();click('clearCalc',()=>{calcLog=[];hist()});
   entry.onkeydown=e=>{if(e.key==='Enter')$('key24').click()};
   keys.forEach((k,i)=>click('key'+i,()=>{
    if(k==='='){
     result=calculate(equation);calcLog.unshift([equation,result]);calcLog.length=Math.min(30,calcLog.length);hist();equation=result
    }else if(k==='C'){result='';equation=''}
    else if(k==='⌫')equation=equation.slice(0,-1);
    else if(equation.length<140)equation+=k;
    entry.value=equation;$('result').textContent=result;entry.focus()
   }))
  }
  function month(){
   const y=calendar.getFullYear(),m=calendar.getMonth(),today=new Date(),count=new Date(y,m+1,0).getDate(),offset=(new Date(y,m,1).getDay()+6)%7;
   $('body').innerHTML=`<div class="line">${btn('previousMonth','←')}<h2>${calendar.toLocaleDateString('ru',{year:'numeric',month:'long'})}</h2>${btn('nextMonth','→')}</div><div class="calendar">
    ${['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(d=>'<b>'+d+'</b>').join('')}${'<span></span>'.repeat(offset)}${Array.from({length:count},(_,i)=>`<span class="${new Date(y,m,i+1).toDateString()===today.toDateString()?'today':''}">${i+1}</span>`).join('')}</div>${btn('today','Сегодня')}`;
   click('previousMonth',()=>{calendar=new Date(y,m-1,1);month()});click('nextMonth',()=>{calendar=new Date(y,m+1,1);month()});
   click('today',()=>{calendar=new Date();month()})
  }
  function settings(){
   const themes={lake:'Озеро',ruby:'Рубин',terminal:'Терминал',amber:'Янтарь',classic:'Классика',frost:'Стекло'};
   $('body').innerHTML=`<div class="pair"><div class="panel stack"><h3>Оформление Mango</h3><div class="row">${Object.entries(themes).map(([k,n])=>btn('theme-'+k,n,k===theme?'on':'')).join('')}</div>
   <h3>На этом устройстве</h3><p>В JSON сохраняются заметки, тема и клавиши. Файлы из «Моего архива» выгружаются отдельно в ZIP.</p>
   <div class="actions">${btn('backup',ico('download')+' Экспорт')}${btn('restore','Импорт')}<input id="backupFile" hidden type="file" accept=".json"></div>
   ${nativeReady()?'<button data-start="settings">Параметры Windows</button>':download()}</div>
   <div class="panel stack"><h3>Клавиши внутри Mango</h3><small>Ctrl + K открывает поиск. Esc возвращает на рабочий стол. Выберите цифру для сочетания Alt + Shift + цифра.</small>
   ${Object.entries(hot).map(([k,v])=>`<label class="line">${apps[k][0]}<select id="hot-${k}">${Array.from('123456789',n=>`<option ${v===n?'selected':''}>${n}</option>`).join('')}</select></label>`).join('')}</div></div>`;
   for(const key in themes)click('theme-'+key,()=>{theme=$('canvas').dataset.theme=key;store('theme',theme);settings()});
   for(const k in hot)$('hot-'+k).onchange=guard(e=>{
    const v=e.target.value,dup=Object.keys(hot).find(j=>hot[j]===v);
    if(dup)hot[dup]=hot[k];hot[k]=v;store('keys',hot);settings()
   });
   click('backup',()=>downloadFile(new Blob([JSON.stringify({version:1,notes,theme,hot},null,2)],{type:'application/json'}),'Mango-Desktop.json'));
   click('restore',()=>$('backupFile').click());
   $('backupFile').onchange=guard(async e=>{
    const f=e.target.files[0];if(!f)return;
    if(f.size>6*1024*1024)throw Error('Файл настроек слишком большой.');
    const obj=JSON.parse(await f.text());
    if(obj?.version!==1||!Array.isArray(obj.notes)||obj.notes.length<1||obj.notes.length>24||
     !obj.notes.every(n=>typeof n?.name==='string'&&n.name.length<=255&&typeof n.body==='string'&&n.body.length<=500000)||
     !Object.hasOwn(themes,obj.theme)||!obj.hot||Object.keys(obj.hot).length!==Object.keys(hot).length||
     !Object.keys(hot).every(k=>typeof obj.hot[k]==='string'&&/^[1-9]$/.test(obj.hot[k]))||new Set(Object.values(obj.hot)).size!==Object.keys(hot).length)
      throw Error('Формат копии Mango Desktop не распознан.');
    if(!confirm('Заменить текущие заметки и настройки данными из копии?'))return;
    store('notes',obj.notes);store('theme',obj.theme);store('keys',obj.hot);
    notes=obj.notes;noteAt=0;hot=obj.hot;theme=$('canvas').dataset.theme=obj.theme;render();notice('Заметки и настройки восстановлены.')
   })
  }
  function messages(){
   alerts=0;$('bell').innerHTML=ico('alerts');
   $('body').innerHTML=`<div class="line"><h3>Действия в этом разделе</h3>${btn('clearLog','Очистить','mini')}</div><div class="listing">${logs.map(l=>`<div class="entry"><span>${$esc(l.s)}</span><small>${l.time}</small></div>`).join('')||'<p>Новых уведомлений нет.</p>'}</div>`;
   click('clearLog',()=>{logs=[];messages()})
  }
  root.addEventListener('click',guard(async e=>{
   const item=e.target.closest('[data-go],[data-start],[data-file],[data-math]');
   if(!item)return;
   if(item.dataset.go)return go(item.dataset.go);
   if(item.dataset.math){equation=item.dataset.math;result=calculate(equation);go('calc');return}
   if(item.dataset.file!=null)return preview(items[+item.dataset.file]);
   if(item.dataset.start){
    if(!nativeReady())throw Error('Запустите локальный комплект на Windows.');
    item.disabled=true;
    try{
     const res=await api('launch',{key:item.dataset.start,confirm:true});
     notice(res.cancelled?'Открытие отменено.':'Запрос на открытие отправлен Windows. Проверьте отдельное окно.')
    }finally{item.disabled=false}
   }
  }),{signal});
  click('brand',()=>go('home'));click('prefs',()=>go('settings'));click('bell',()=>go('alerts'));click('clock',()=>go('calendar'));
  window.addEventListener('keydown',e=>{
   if(e.defaultPrevented||!host.isConnected||document.querySelector('dialog[open]'))return;
   if(e.ctrlKey&&e.code==='KeyK'){e.preventDefault();go('home');$('quick').focus()}
   if(e.key==='Escape'&&active!=='home'){e.preventDefault();go('home')}
   if(e.altKey&&e.shiftKey&&e.code.startsWith('Digit')){
    const id=Object.keys(hot).find(k=>hot[k]===e.code.at(-1));if(id){e.preventDefault();go(id)}
   }
  },{signal});
  const clock=setInterval(tick,10000),monitor=setInterval(()=>refresh(),2000);
  leave=()=>{
   if(signal.aborted)return;ctrl.abort();clearInterval(clock);clearInterval(monitor);clearTimeout(noticeTimer);
   clearInterval(syncTimer);cleanup();items=[];chosen.clear();leave=null
  };
  window.addEventListener('pagehide',leave,{signal});
  $('status').textContent=fileOnly?'Без сети':isLoopback?'Проверка…':'Веб-режим';
  if(isLoopback&&/^[\w-]{11}$/.test(mediaVideo||'')){
    pending25='https://www.youtube.com/watch?v='+mediaVideo;
    page24='media';active='hub24'
  }
  render();refresh(true);if(isLoopback&&get('sync-link',''))syncNow()
 }
 if(standalone){mount(standalone);window.addEventListener('pageshow',e=>{if(e.persisted)mount(standalone)})}
 return {mount,leave:()=>leave?.()}
})();
