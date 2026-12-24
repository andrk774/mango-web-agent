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
    <div class="row">${fileOnly?'':'<a class="bright" href="/agent/control-deck/artex.html">✦ Artex</a><a class="bright" href="/agent/control-deck/" target="_blank" rel="noopener">Control Deck</a><a href="/agent/control-deck/service.html" target="_blank" rel="noopener">Mobile Service</a>'}<span id="status" class="status">Mango</span>${btn('bell',ico('alerts'),'sq','Уведомления')}${btn('prefs',ico('settings'),'sq','Настройки')}</div></header>
    <div id="main"></div>
    <div id="message" class="soft" role="status" hidden></div>
    <nav class="soft dock" aria-label="Панель задач">${tile('start','clear')}<span class="div"></span>${['files','search','tasks','notes','windows',fileOnly?'calc':'live'].map(k=>tile(k,'clear')).join('')}<span class="div"></span><button id="clock" class="clear" title="Календарь"></button></nav>
    <input id="folder" type="file" webkitdirectory multiple hidden><input id="pick" type="file" multiple hidden>
   </article>`;
  root.querySelector('style').textContent=":host{display:block;container:desk / inline-size;color:#f3f8ff;color-scheme:dark;font:14px/1.5 'Segoe UI',system-ui,sans-serif;--bg:#111f36;--panel:#11213aec;--ink:#f3f8ff;--sub:#b5c8de;--edge:#bfdcff29;--hot:#8ef4cc;--rad:15px;--accent:#213855}\n*{box-sizing:border-box}h1,h2,h3,p{margin:0}h1{font-size:23px;letter-spacing:-.8px}h2{font-size:18px;letter-spacing:-.3px}h3{font-size:15px}p,small,.sub{color:var(--sub)}small{font-size:12px}svg{flex:none;vertical-align:middle}button,input,textarea,select,a{font:inherit;color:inherit}button,a{display:inline-flex;align-items:center;justify-content:center;gap:8px;text-decoration:none;font-weight:550;cursor:pointer}button,a,input,textarea,select{border:1px solid var(--edge);border-radius:calc(var(--rad)*.67);padding:9px 13px;background:#accaff10;max-width:100%;min-width:0;transition:background .15s,border-color .15s}option{background:#172942}button:hover,a:hover,select:hover{background:#bedaff23;border-color:#cff0ff68}button:disabled{cursor:default;opacity:.52}button:focus-visible,a:focus-visible,input:focus-visible,textarea:focus-visible,select:focus-visible{outline:2px solid var(--hot);outline-offset:2px}input::placeholder,textarea::placeholder{color:#b1c3d9}[hidden]{display:none!important}input[type=checkbox]{accent-color:var(--hot);width:17px;height:17px;margin:0}textarea{width:100%;font:15px/1.65 Consolas,monospace;resize:vertical;min-height:266px;tab-size:2}kbd{font:12px inherit;font-size:12px;color:var(--sub);border:1px solid var(--edge);border-radius:6px;padding:1px 7px;white-space:nowrap}\n#canvas{position:relative;isolation:isolate;overflow:hidden;background:var(--bg);border-radius:20px;min-height:clamp(670px,87vh,960px);display:flex;flex-direction:column;gap:16px;padding:clamp(12px,2cqw,24px);box-shadow:inset 0 0 1px #fff3}\n#land,#veil{position:absolute;inset:0;width:100%;height:100%;z-index:-2;pointer-events:none}#veil{z-index:-1;background:linear-gradient(100deg,#08162ac7,#0a182c6b 55%,#0b1e3415),linear-gradient(0deg,#05122499,transparent 55%)}\n#canvas[data-theme=ruby]{--hot:#ffb5cc;--panel:#28172af2;--accent:#532a45}#canvas[data-theme=ruby] #land{filter:hue-rotate(113deg)}\n#canvas[data-theme=terminal]{--hot:#7efcaf;--panel:#041c16f2;--accent:#113e30;--rad:5px;font-family:Consolas,monospace}\n#canvas[data-theme=terminal] #land{filter:hue-rotate(-73deg) brightness(.7)}\n#canvas[data-theme=amber]{--hot:#ffdc90;--panel:#282433f2;--accent:#473542}#canvas[data-theme=amber] #land{filter:hue-rotate(181deg) saturate(.9)}\n#canvas[data-theme=classic]{--hot:#b0d5ff;--panel:#102b54;--accent:#285083;--rad:3px;font-family:Tahoma,sans-serif}#canvas[data-theme=classic] #land{display:none}\n#canvas[data-theme=frost]{--hot:#dfe9ff;--panel:#283959c9;--accent:#394970}\n.soft{background:var(--panel);border:1px solid var(--edge);border-radius:var(--rad);backdrop-filter:blur(24px);box-shadow:0 10px 32px #091a3533}\n#main{flex:1;min-width:0;display:grid;align-items:start;grid-template-columns:minmax(0,1fr)}\n.row,.line,.actions,header,footer,.tabbar{display:flex;align-items:center;gap:10px;flex-wrap:wrap;min-width:0}.line,header,footer{justify-content:space-between}.grow{flex:1;min-width:0}.stack{display:grid;grid-template-columns:minmax(0,1fr);gap:15px;align-content:start}.pair{display:grid;grid-template-columns:1fr 1fr;gap:14px}.panel{border-radius:var(--rad);border:1px solid var(--edge);background:#8aa5d00b;padding:17px;min-width:0}.bright{color:#062a29;background:var(--hot);border-color:transparent}.bright:hover{color:#091726;background:#dbfff1}.clear{background:none;border-color:transparent}.sq{padding:9px}.mini{font-size:12px;padding:7px 10px}.eyebrow{color:var(--hot);letter-spacing:1.5px;text-transform:uppercase;font-size:11px;font-weight:700}\n#brand{background:transparent;text-align:left;border:0;padding:0;font-weight:650;font-size:18px;letter-spacing:-.5px}#brand svg{color:var(--hot)}#brand small{font-size:18px;letter-spacing:-.5px;font-weight:400;color:#e0edff}.status{font-size:12px;display:inline-flex;gap:8px;align-items:center;padding:6px 11px;border:1px solid var(--edge);border-radius:22px;background:#0c1d3388}.status:before{content:\"\";height:7px;width:7px;border-radius:50%;background:var(--hot)}\n#now{font-variant-numeric:tabular-nums;font-size:clamp(48px,6.8cqw,82px);line-height:1.06;letter-spacing:-3px;font-weight:450;margin-top:4px}#date{font-size:16px;color:#d6e4fa;margin:9px 0 19px;text-transform:capitalize}#home{padding:clamp(10px,4.3cqw,57px) clamp(4px,3cqw,39px) 22px;display:grid;grid-template-columns:minmax(0,690px) minmax(234px,270px);justify-content:space-between;align-items:start;gap:clamp(20px,4cqw,55px)}.homebar{display:flex;gap:10px;align-items:center;padding:4px 14px;background:#10233dbd;margin-bottom:23px}.homebar input{border:none;flex:1;background:transparent;font-size:15px;padding:11px 2px;outline-offset:0}.homebar:focus-within{border-color:var(--hot)}.homebar input:focus{outline:0}.homebar kbd{color:#e2edff}\n.tiles{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}.tile{display:flex;flex-direction:column;gap:9px;background:linear-gradient(140deg,#1e3755b3,#0d1e36b8);border-color:#daf0ff36;border-radius:var(--rad);padding:17px 5px;line-height:1.3;font-size:13px;backdrop-filter:blur(18px);text-align:center;min-height:105px;overflow-wrap:anywhere;box-shadow:inset 0 1px #fff1}.tile:hover{background:#395474dc;transform:translateY(-2px)}.badge{width:43px;height:43px;display:inline-grid;place-items:center;border-radius:13px;flex:none;background:linear-gradient(147deg,var(--c),color-mix(in srgb,var(--c),#142341 33%));box-shadow:inset 0 1px 1px #fff6,0 5px 15px #0002;color:white}.app .badge,.dock .badge{width:34px;height:34px;border-radius:10px}.app .badge svg,.dock .badge svg{width:20px;height:20px}.app{justify-content:flex-start;padding:12px;min-width:0;text-align:left}.app span:last-child{min-width:0;overflow-wrap:anywhere}.app small{display:block;font-weight:400}\n#widgets{align-self:end}.widget{padding:19px;gap:13px;background:linear-gradient(145deg,#152944d9,#102039de);margin-top:0}.widget p{font-size:13px}.bar{height:6px;background:#9ab4d82b;border-radius:4px;overflow:hidden;margin-top:7px}.bar span{display:block;height:100%;background:var(--c,var(--hot));border-radius:4px}.meter b{font-size:22px}.metric{font-weight:600;font-variant-numeric:tabular-nums}.meter svg{color:var(--hot)}\n.window{padding:0;overflow:hidden;min-height:500px}.titlebar{padding:12px 15px;border-bottom:1px solid var(--edge);background:#c7dcff08}.titlebar .badge{width:34px;height:34px;border-radius:10px}.titlebar .badge svg{width:20px}.content{padding:clamp(13px,2cqw,24px);overflow-wrap:anywhere}.suggestions{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(215px,100%),1fr));gap:9px}.listing{display:grid;gap:5px;max-height:420px;overflow:auto;padding:3px}.listing button{justify-content:flex-start;text-align:left;padding:9px;overflow-wrap:anywhere}.listing small{font-weight:400}.listing [data-file]{display:flex}.listing label{gap:12px;display:flex;align-items:center}.listing .name{flex:1}.listing b{font-weight:550}.listing .on,button.on{border-color:var(--hot);background:#7dfacb12;color:var(--hot)}\n.entry{display:grid;grid-template-columns:1fr auto;align-items:center;gap:9px;padding:9px 2px;border-bottom:1px solid var(--edge)}.entry:last-child{border-bottom:0}#preview{text-align:center;max-height:540px;overflow:auto}#preview img,#preview video,#preview canvas{max-width:100%;max-height:420px;object-fit:contain;border-radius:10px}#preview audio{width:min(410px,100%)}#preview pre{white-space:pre-wrap;overflow-wrap:anywhere;text-align:left}#preview img.zoom{max-width:none;max-height:none;cursor:zoom-out}#preview img{cursor:zoom-in}\n#calc{max-width:430px;margin:auto;width:100%}#calcInput{width:100%;font-size:26px;text-align:right}#keys{display:grid;grid-template-columns:repeat(5,1fr);gap:7px}#keys button{font-size:17px;padding:12px 3px}.tabbar{border-bottom:1px solid var(--edge);padding-bottom:10px}.tabbar button{max-width:210px;overflow:hidden;text-overflow:ellipsis;display:block;white-space:nowrap}.pill{font-size:12px;font-weight:600;border-radius:16px;background:#b4cef417;padding:5px 10px}.empty{text-align:center;padding:34px 15px}.tip{padding:12px;background:#9cbff512;border-left:3px solid var(--hot);color:#d4e4fb;border-radius:4px 10px 10px 4px}\n.dock{align-self:center;display:flex;align-items:center;gap:5px;padding:7px 9px;max-width:100%;overflow:auto}.dock button,.dock a{position:relative;flex:none;padding:5px}.dock button[aria-current=true]:after{position:absolute;content:'';height:3px;background:var(--hot);border-radius:6px;bottom:0;width:17px}.dock .div{width:1px;height:29px;margin:0 3px;background:var(--edge);flex:none}.dock #clock{font-size:13px;display:block;font-variant-numeric:tabular-nums;padding:8px 10px}\n#message{padding:11px 14px;max-width:640px;align-self:center;color:var(--hot);overflow-wrap:anywhere}#message.bad{color:#ffd3b7}.calendar{display:grid;grid-template-columns:repeat(7,1fr);gap:5px;text-align:center}.calendar span{padding:8px 0}.calendar b{color:var(--sub)}.calendar .today{background:var(--hot);color:var(--bg);border-radius:7px}.map{display:flex;flex-wrap:wrap;gap:4px}.map button{height:89px;min-width:min(135px,100%);max-width:100%;background:color-mix(in srgb,var(--c),#122137 62%);border-color:var(--c);align-items:flex-start;flex-direction:column;overflow:hidden;text-align:left}.map b{max-width:100%;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}.map button:hover{filter:brightness(1.25)}.status small{color:inherit}\n@container desk (max-width:900px){#home{padding:12px 4px;grid-template-columns:1fr;gap:20px}#widgets{grid-template-columns:repeat(2,1fr)}.tiles{grid-template-columns:repeat(4,1fr)}.tile{min-height:95px}.widget{padding:14px}.pair{grid-template-columns:1fr}#now{font-size:54px}.window{min-height:430px}}\n@container desk (max-width:560px){#canvas{border-radius:13px;gap:12px;font-size:13px;min-height:660px}#home{padding:5px 0}#widgets{grid-template-columns:1fr}.tiles{gap:9px;grid-template-columns:repeat(3,minmax(0,1fr))}.tile{padding:10px 2px;font-size:12px}.tile .badge{width:38px;height:38px}.status small,.homebar kbd,.dock #clock,.dock .div{display:none}#brand,#brand small{font-size:16px}#now{font-size:46px}#date{font-size:14px;margin-bottom:12px}.homebar{margin-bottom:14px}.homebar input{font-size:14px}.dock{gap:2px;padding:4px}.dock button,.dock a{padding:4px}.dock .badge{width:29px;height:29px}.status{padding:6px}.row,.line,.actions,header{gap:6px}.titlebar{padding:10px}h1{font-size:19px}h2{font-size:17px}.listing{max-height:355px}.panel{padding:12px}.entry{grid-template-columns:minmax(0,1fr) auto}.entry button{padding:7px}.actions>*{flex:auto}.tabbar button{max-width:140px}input.grow{min-width:100px}.suggestions{grid-template-columns:1fr}.homebar{padding:3px 10px}.app{padding:10px}}\n@media(prefers-reduced-motion:reduce){*{transition:none!important}.tile:hover{transform:none}}\n:is(.vaultLink,.vaultLink24){color:#a8efdf;justify-content:flex-start;background:#48dfb612}:is(.vaultLink,.vaultLink24) small{margin-left:auto;color:#9ad9fb}.tgButton{background:#287fc2;border-color:#7bc8f3;color:white}.tgButton:hover{background:#286aab}\n#vaultAdd{background:linear-gradient(112deg,#64aca122,#3f7bad2b);border:1px dashed #77ade76b}#vaultAdd.on{border-color:var(--hot)}#vNotice{color:var(--hot)}.vaultItem{gap:6px;flex-wrap:nowrap;border-bottom:1px solid var(--edge)}.vaultItem input{flex:none}.vaultItem .name{min-width:0}.vaultItem small{display:block;margin-top:2px}#outgoing{border-color:#65bcf7;background:#153252}#outgoing summary{cursor:pointer}#vList .empty{padding:18px}#vList:empty{display:none}\n.syncCard{gap:7px;padding:14px 16px;border-radius:var(--rad);border:1px solid #65aeeb4f;background:linear-gradient(115deg,#197bbb25,#1f46684a)}.syncCard h3{display:flex;gap:9px;align-items:center}.syncCard svg{color:#89d6ff}.syncCard p{font-size:13px}.syncError{color:#ffc398}.syncCard .actions{gap:6px}\n#repoGrid,.builder22{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(255px,100%),1fr));gap:12px}#repoGrid .panel{display:flex;flex-direction:column;align-items:stretch;gap:10px}#repoGrid a{margin-top:auto;color:#aedfff}#repoGrid [aria-pressed=true]{color:#ffd777}.feature22{padding:18px;border-radius:var(--rad);border:1px solid #91ebe738;background:linear-gradient(123deg,#12626499,#335e9d55)}.feature22 p{margin-top:6px}.builder22 label{display:grid;gap:7px;min-width:0}.builder22 small{color:var(--hot)}#wMain pre{white-space:pre-wrap;overflow-wrap:anywhere;margin:0}#wMain summary{cursor:pointer;margin-bottom:8px}#wMain .listing label{word-break:break-word}#wMain .listing input{flex-shrink:0}#backupState{color:var(--hot)}#work-safe{max-width:190px}#wMain input[type=file]{font-size:12px}.feature22 .eyebrow{margin-bottom:6px}#wMain .panel h3{overflow-wrap:anywhere}\n:is(.toolsLink,.labLink23){background:#558cff2b;color:#c7dcff;justify-content:flex-start}:is(.toolsLink,.labLink23) small{margin-left:auto;color:#b6d4f0}\n\n#lab23 {min-width:0;overflow-wrap:anywhere}\n#lab23 :is(input,select,textarea) {max-width:100%;min-width:0}\n#lab23 input[type=file] {padding:7px}\n#lab23 :is(input.grow,select.grow) {flex:1 1 210px}\n#lab23 input::file-selector-button {border-radius:7px;border:1px solid var(--edge);padding:8px 10px;background:var(--accent);color:inherit;margin-right:10px;cursor:pointer}\n#lab23 textarea {resize:vertical;min-height:140px;width:100%;line-height:1.55}\n#lab23 .excerpt23 {white-space:pre-wrap;max-height:220px;overflow:auto}\n#lab23 .warning23 {color:#ffce91}\n#lab23 #filters23 select {max-width:min(100%,330px)}\n#lab23 #hits23,#lab23 #matches23 {max-height:62vh;overflow:auto}\n@container desk (max-width:560px){#bar23{gap:5px}#bar23 button{padding:8px;font-size:12px}#lab23 .panel{padding:12px}#lab23 input.grow{flex-basis:100%}#lab23 button{white-space:normal;overflow-wrap:anywhere}}\n\n\n#center24{min-width:0;overflow-wrap:anywhere}\n#center24 :is(input,select,textarea,button,label){min-width:0;max-width:100%}\n#center24 .grow{flex:1 1 205px}\n#center24 input[type=checkbox]{flex:none}\n#center24 textarea,#center24 progress,#ask24{width:100%}\n#center24 progress{height:9px;accent-color:var(--hot)}\n#center24 :is(details,p){white-space:pre-wrap}\n#center24 summary{cursor:pointer;color:var(--sub)}\n#center24 :is(summary:hover,a){color:var(--hot)}\n#center24 .warn24{color:#ffcc94}\n#center24 [hidden]{display:none!important}\n.metrics24{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}\n.metrics24 button{flex-direction:column;align-items:flex-start;padding:16px;gap:4px;background:linear-gradient(112deg,#192e4bc9,#33476d33);border-radius:14px}\n.metrics24 button:nth-child(2){background:linear-gradient(105deg,#12625c99,#175f6933);color:var(--hot)}\n.metrics24 b{font-size:27px;font-variant-numeric:tabular-nums;line-height:1.25}\n#center24 #cards24 .event24{border-left:3px solid var(--hot);gap:9px;line-height:1.55}\n#center24 #cards24 .row label{font-size:17px;flex:1;cursor:pointer}\n#center24 #cards24 .event24:has(input:checked){background:#24556388}\n#center24 #cards24>details{padding:10px;border-bottom:1px solid var(--edge)}\n#center24 .panel{padding:18px}\n#center24 #ask24{margin-top:6px}\n@container desk (max-width:620px){.metrics24{grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}.metrics24 button{padding:10px;flex-direction:row;align-items:center;justify-content:space-between}.metrics24 b{font-size:21px}#center24 .panel{padding:12px}#center24 button{font-size:12px;white-space:normal;overflow-wrap:anywhere}#center24 .tabbar{gap:5px}#center24 .grow{flex-basis:100%}}\n@media print{#land,#veil,#canvas header,#canvas nav,.titlebar,#center24 :is(button,.tabbar,input,select,progress,.metrics24,#exports24),#canvas #message{display:none!important}#canvas,#center24 .panel,.window,.content,#main{background:white!important;overflow:visible!important;box-shadow:none!important;max-height:none!important;color:black!important}#center24 *{color:black!important}.event24{break-inside:avoid}}\n\n.media25 progress{width:100%;accent-color:var(--hot)}.media25,.media25 a,#player25,.files25{overflow-wrap:anywhere}.files25{max-height:260px;overflow-y:auto}.files25 label{padding:8px;border-bottom:1px solid var(--edge);cursor:pointer}.media25 input[type=file],#sub25{max-width:100%}#player25 video,#player25 audio{display:block;width:100%;max-height:45vh;background:#020711;border-radius:12px}#tools25{white-space:pre-wrap}#jobs25 a{color:var(--hot)}.media25 input.grow{flex:1 1 260px}\n\n";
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
  // Only the local server talks to Telegram. The HTML edition never calls this endpoint.
  let syncState=null,syncBusy=false,repeatSync=false,syncError='',syncBlocked=0;
  const syncURL=standalone?'/archive-sync':'api/archive-sync';
  const syncTimer=isLoopback?setInterval(()=>{
   if(get('sync-link','')||$('syncBox'))syncNow()
  },10000):null;
  const sourcePath=row=>row.original||row.path;
  const fingerprint=row=>row.digest+sourcePath(row);
  const hiddenKey=()=>'hidden-'+get('sync-link','');
  function hideLocal(rows){
   const ignored=new Set(get(hiddenKey(),[]));
   for(const row of rows)ignored.add(fingerprint(row));
   store(hiddenKey(),[...ignored])
  }
  async function syncAPI(op,link='',row=null){
   const headers={'X-Mango':'1','X-Mango-Op':op,'Content-Type':'application/octet-stream'};
   if(link)headers['X-Mango-Link']=link;
   if(op==='get')headers['X-Mango-File']=row.id;
   if(op==='put'){
    headers['X-Mango-File']=row.digest;
    headers['X-Mango-Path']=encodeURIComponent(sourcePath(row))
   }
   const r=await fetch(syncURL,{method:'POST',headers,body:op==='put'?row.file:new Uint8Array(),signal,cache:'no-store'});
   if(r.status===403&&op==='status')return {local:false};
   if(!r.ok)throw Error(r.status===503?'Проверьте место на диске и доступ к архиву.':'Локальный обмен прерван. Проверьте настройки подключения.');
   return op==='get'?r.blob():r.json()
  }
  function showSync(){
   const box=$('syncBox');
   if(!box||signal.aborted)return;
   const state=syncState,activeHere=state?.configured&&state.link===get('sync-link','')&&!!state.enabled;
   const ready=isLoopback&&state?.configured;
   const heading=activeHere?'Синхронизация включена':ready?'Готово к подключению':'Автосинхронизация с Telegram';
   const status=!isLoopback||state?.local===false?'Для автоматического обмена запустите локальный комплект Mango на ПК. Здесь доступны ручной импорт и передача.':
    !state?'Проверка локального подключения…':!ready?'Остановите локальный сервер, запустите Connect-Telegram.cmd и войдите по QR. Затем снова запустите Mango.':
    'Закрытый канал № '+state.channel+' · '+(activeHere?'В очереди · '+state.pending+' · '+(state.synced?'Последний обмен · '+new Date(state.synced*1000).toLocaleString('ru'):'Ожидаю первый обмен'):'Требуется подтверждение в этом браузере.');
   const error=syncError||state?.error;
   const warning=ready&&state.skipped?'Пропущено вложений · '+state.skipped+'. Проверьте размер и контрольную сумму.':'';
   box.className='syncCard stack';
   box.innerHTML=`<div class="line"><h3>${ico('plane')} ${heading}</h3>
    <div class="actions">${activeHere?btn('syncUpdate','Проверить сейчас','mini')+btn('syncOff','Пауза','mini'):ready?btn('syncOn','Включить синхронизацию','tgButton'):!standalone?download():''}</div></div>
    <p id="syncStatus" role="status">${$esc(status)}</p>
    ${error?'<span class="syncError">'+$esc(error)+'</span>':''}
    ${warning?'<span class="syncError">'+$esc(warning)+'</span>':''}
    ${syncBlocked?'<span class="syncError">Не удалось передать · '+syncBlocked+'. Проверьте размер и длину пути.</span>':''}
    ${ready?'<small>Все текущие и новые файлы архива ↔ личный канал. Новые версии сохраняются отдельно. Удаления не переносятся. Файлы до 100 МиБ. Не добавляйте подписчиков.</small>':''}`;
   if(!ready)return;
   click('syncOn',async()=>{
    if(!confirm('Разрешить отправку всех файлов из «Моего архива», включая ранее сохранённые и имена папок, в ваш закрытый канал № '+state.channel+' и загрузку вложений обратно? Telegram хранит их в облаке без сквозного шифрования. Остальные чаты не синхронизируются.'))return;
    await syncAPI('enable',state.link);
    store('sync-link',state.link);syncNow()
   });
   click('syncOff',async()=>{
    await syncAPI('pause',state.link);
    syncNow()
   });
   click('syncUpdate',async()=>{await syncAPI('refresh',state.link);syncNow()})
  }
  async function syncNow(){
   if(!isLoopback||signal.aborted)return;
   if(syncBusy){repeatSync=true;return}
   syncBusy=true;
   let imported=0;
   try{
    const state=syncState=await syncAPI('status');
    syncError='';syncBlocked=0;
    if(!state.enabled||!state.configured||get('sync-link','')!==state.link)return;
    const link=state.link,local=await vaultTx('readonly',r=>r);
    const remote=(await syncAPI('list',link)).files;
    const theirs=new Set(remote.map(fingerprint)),ours=new Set(local.map(fingerprint));
    const hidden=new Set(get(hiddenKey(),[]));
    for(const row of local){
     if(theirs.has(fingerprint(row)))continue;
     if(!row.file.size||row.file.size>100*1024*1024||new TextEncoder().encode(sourcePath(row)).length>760){syncBlocked++;continue}
     await syncAPI('put',link,row)
    }
    for(const row of remote){
     if(ours.has(fingerprint(row))||hidden.has(fingerprint(row)))continue;
     if(!validPath(row.path)||row.length>100*1024*1024)throw Error('Неверные сведения о файле.');
     const blob=await syncAPI('get',link,row),path=row.path;
     const file=new File([blob],path.split('/').at(-1));
     imported+=await saveVault([{path,file}],'Telegram',row)
    }
    syncState=await syncAPI('status')
   }catch(e){
    if(!signal.aborted)syncError=e.name==='TypeError'?'Нет связи с локальным сервером Mango. Повтор через 10 секунд.':e.message
   }finally{
    syncBusy=false;
    if(!signal.aborted){
     showSync();
     if(imported){notice('Из Telegram получено файлов · '+imported);$('body')?.onarchive?.()}
     if(repeatSync){repeatSync=false;setTimeout(syncNow,250)}
    }
   }
  }


  // Compiled inside the desktop instance. No API or account is needed for storage.
  const batchLimit=100*1024*1024;
  const vaultPath=file=>file.webkitRelativePath?file.webkitRelativePath.split('/').slice(1).join('/'):file.name;
  function validPath(path){
   return typeof path==='string'&&path.length<=1800&&!/[\\:\u0000-\u001f]/.test(path)&&
    path.split('/').every(s=>!['','..','.','__proto__','constructor','prototype'].includes(s))
  }
  async function vaultTx(mode,action){
   const db=await new Promise((ok,fail)=>{
    if(!globalThis.indexedDB)return fail(Error('Хранилище недоступно. Откройте Mango в обычном окне браузера.'));
    const req=indexedDB.open('mango-desktop-files',2);
    req.onupgradeneeded=()=>{
     if(!req.result.objectStoreNames.contains('files'))req.result.createObjectStore('files',{keyPath:'path'});
     if(!req.result.objectStoreNames.contains('trash'))req.result.createObjectStore('trash',{keyPath:'key'})
    };
    req.onblocked=()=>fail(Error('Закройте остальные вкладки Mango и откройте архив снова.'));
    req.onsuccess=()=>ok(req.result);
    req.onerror=()=>fail(Error('Не удалось открыть архив. Проверьте разрешения браузера.'))
   });
   try{
    return await new Promise((ok,fail)=>{
     const tx=db.transaction(['files','trash'],mode),store=tx.objectStore('files');
     const req=store.getAll();let value;
     req.onsuccess=()=>{
      try{value=action(req.result,store,tx.objectStore('trash'))}
      catch(err){tx.abort();fail(err)}
     };
     tx.oncomplete=()=>ok(value);
     tx.onabort=()=>fail(Error(tx.error?.name==='QuotaExceededError'?'В хранилище браузера недостаточно места.':'Изменения в архиве отменены. Проверьте доступное место.'))
    })
   }finally{db.close()}
  }
  async function saveVault(batch,source,remote=null,expectedPart=null){
   if(!batch.length)throw Error('Сначала выберите файлы.');
   if(batch.length>3000||batch.reduce((n,r)=>n+r.file.size,0)>batchLimit)throw Error('Выберите до 3000 файлов общим размером до 100 МиБ за раз.');
   if(!globalThis.crypto?.subtle)throw Error('Для архива откройте Mango через HTTPS или по локальному адресу.');
   const copies=[];
   for(const {path,file} of batch){
    if(!validPath(path))throw Error('Неподдерживаемое имя файла. Проверьте названия папок и файлов.');
    const bytes=await file.arrayBuffer();
    const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
    if(expectedPart&&digest!==expectedPart)throw Error('Файл изменён во время чтения. Выберите его заново.');
    if(remote&&(path!==remote.path||remote.digest!==digest||file.size!==remote.length))throw Error('Контрольная сумма полученного файла не совпала.');
    copies.push({path,original:path,digest,source,added:Date.now(),name:file.name,
     file:new File([bytes],file.name,{type:file.type,lastModified:file.lastModified})})
   }
   const saved=await vaultTx('readwrite',(records,store)=>{
    const paths=new Set(records.map(r=>tidy(r.path)));
    const known=new Set(records.flatMap(r=>[r.digest+r.original,r.digest+r.path]));
    let n=0;
    for(const r of copies){
     if(known.has(r.digest+r.original))continue;
     const index=r.original.lastIndexOf('.'),at=index>r.original.lastIndexOf('/')+1?index:r.original.length;
     let i=1;
     while(paths.has(tidy(r.path)))r.path=r.original.slice(0,at)+' ('+(++i)+')'+r.original.slice(at);
     r.name=r.path.split('/').at(-1);
     known.add(r.digest+r.original);known.add(r.digest+r.path);paths.add(tidy(r.path));
     store.add(r);n++
    }
    return n
   });
   if(remote||expectedPart)return saved;
   if(isLoopback&&get('sync-link',''))syncNow();
   notice('В архиве сохранено · '+saved+'  ·  Повторов пропущено · '+(copies.length-saved))
  }
  async function telegramAttachments(files){
   const map=new Map(files.map(file=>[vaultPath(file),file]));
   const json=map.get('result.json');
   if(!json||json.size>32*1024*1024)throw Error('Выберите папку экспорта Telegram Desktop с result.json до 32 МиБ в её корне.');
   let obj;
   try{obj=JSON.parse((await json.text()).replace(/^\uFEFF/,''))}
   catch{throw Error('Не удалось прочитать result.json. Выберите формат JSON в Telegram Desktop.')}
   const paths=new Set();
   const scan=list=>{
    if(!Array.isArray(list))return;
    for(const chat of list)if(Array.isArray(chat?.messages))for(const m of chat.messages){
     for(const key of ['file','photo']){
      const path=m?.[key];
      if(!validPath(path)||path==='result.json'||path.startsWith('(')&&path.endsWith(')'))continue;
      paths.add(path)
     }
    }
   };
   scan([obj]);scan(obj?.chats?.list);scan(obj?.left_chats?.list);
   const batch=[...paths].filter(path=>map.has(path)).map(path=>({path,file:map.get(path)}));
   if(!batch.length)throw Error('Вложений в папке не найдено. При экспорте JSON включите фотографии или файлы.');
   return {batch,missing:paths.size-batch.length}
  }
  async function vault(){
   const panel=$('body');
   panel.innerHTML='<p>Открываю локальный архив…</p>';
   const here=()=>!signal.aborted&&$('body')===panel;
   const records=await vaultTx('readonly',rows=>rows.sort((a,b)=>b.added-a.added||a.path.localeCompare(b.path,'ru')));
   if(!here())return;
   const total=list=>list.reduce((n,r)=>n+r.file.size,0);
   const tg=ico('plane',19);
   panel.innerHTML=`<div class="line"><div class="row"><span class="eyebrow">На этом устройстве</span>
    <b id="vaultStats">Файлов · ${records.length} · ${size(total(records))}</b></div>
    <button id="vaultRefresh" class="mini">${ico('refresh',15)} Обновить</button></div>
    <div class="actions"><button data-go="lab23">Поиск и импорт Telegram</button>${btn('openTools',ico('work22')+' Artex и сценарии','mini')}${btn('vSecurity','Защита и корзина','mini')}</div>
    <div id="syncBox"></div>
    <div id="vaultAdd" class="panel stack">
     <div class="actions">${btn('vAdd',ico('plus')+' Добавить файлы','bright')}${btn('vFolder',ico('files')+' Папка')}${btn('vTelegram',tg+' Из Telegram','tgButton')}</div>
     <input hidden type="file" id="vPicker" multiple><input hidden type="file" id="vDir" multiple webkitdirectory>
     <input hidden type="file" id="vExport" multiple webkitdirectory>
     <p>Перетащите файлы сюда или выберите их на устройстве. За раз до 100 МиБ. Один большой файл на ПК до 512 МиБ можно сохранить по частям. Для сборки откройте «Защита и корзина». Копии хранятся в этом браузере. Для резервной копии скачайте ZIP.</p>
     <div id="tgHelp" class="stack" hidden><h3>Вложения Telegram Desktop</h3>
     <p>В меню чата выберите «Экспорт истории чата», отметьте нужные вложения и формат JSON. Откройте папку с result.json. Можно использовать и общий экспорт. Вы сами выберете вложения для сохранения. Текст переписки в архив не попадёт.</p>
     <div class="actions">${btn('tgPick','Выбрать папку экспорта','tgButton')}${btn('tgSingle','Файлы из загрузок')}</div></div></div>
    <div id="vNotice" role="status" hidden></div>
    <div class="line"><input class="grow" id="vFilter" type="search" aria-label="Поиск в архиве" placeholder="Название или папка">
    <select id="vCategory" aria-label="Тип файла"><option value="">Все типы</option><option value="photos">Фото</option><option value="music">Аудио и видео</option><option value="notes">Документы</option><option value="file">Прочее</option></select>
    <select id="vSource" aria-label="Источник"><option value="">Все источники</option><option>Telegram</option><option>Устройство</option><option>Проводник</option></select></div>
    <div id="vPending" class="tip" hidden></div>
    <div class="line"><div class="row">${btn('vAll','Выбрать найденные','mini')}${btn('vNone','Снять выбор','mini')}</div><small id="vCount"></small></div>
    <div class="listing" id="vList"></div><div class="line" id="vPages" hidden></div>
    <div id="vManage" class="actions">${btn('vSend',tg+' Передать в Telegram','tgButton')}${btn('vZip',ico('download')+' Скачать ZIP')}${btn('vUse','В проводник') }${btn('vDelete','Удалить копии','mini')}</div>
    <div id="vCommit" class="actions" hidden>${btn('vSave','Сохранить выбранные','bright')}${btn('vCancel','Отмена')}</div>
    <div id="outgoing" class="panel stack" hidden></div><div id="preview" hidden></div>
    <small>Важные файлы храните также вне браузера. При очистке данных сайта локальный архив удалится. Данные архива и ZIP не защищены паролем.</small>`;
   let source='',pool=records,values=[],selected=new Set(),page=0,transfer=0,busy=false;
   const pending=()=>!!source;
   click('vSecurity',()=>open22('safe'));click('openTools',()=>open22('memory'));
   showSync();
   if(isLoopback)syncNow();
   panel.onarchive=()=>{
    if(!here()||pending()||busy)return;
    if(selected.size||$('vFilter').value||$('vSource').value||$('vCategory').value||!$('preview').hidden||!$('tgHelp').hidden){
     report('В архиве есть новые файлы. Нажмите «Обновить» для просмотра.');return
    }
    go('vault')
   };
   const picked=()=>Array.from(selected);
   const report=message=>{if(here()){$('vNotice').hidden=false;$('vNotice').textContent=message}};
   function counts(){
    const n=selected.size;
    $('vCount').textContent='Выбрано · '+n+' из '+pool.length+' · '+size(total(picked()));
    for(const key of ['vSend','vUse','vDelete','vZip','vSave'])$(key).disabled=!n;
    transfer++;
    $('outgoing').replaceChildren();$('outgoing').hidden=true
   }

   function list(){
    const q=tidy($('vFilter').value),category=$('vCategory').value,src=$('vSource').value;
    const categoryOf=name=>ext(name)==='pdf'?'notes':kind(name);
    values=pool.filter(r=>(!category||categoryOf(r.file.name)===category)&&(!src||src===r.source)&&tidy(r.path).includes(q));
    const pages=Math.ceil(values.length/80);
    page=Math.max(0,Math.min(page,pages-1));
    $('vList').innerHTML=values.slice(page*80,page*80+80).map((r,i)=>`<div class="row vaultItem">
     <input aria-label="Выбрать ${$esc(r.path)}" type="checkbox" data-vcheck="${page*80+i}" ${selected.has(r)?'checked':''}>
     <button class="clear grow" data-view="${page*80+i}">${ico(categoryOf(r.file.name),21)}<span class="name">${$esc(r.path)}
     <small>${size(r.file.size)} · ${$esc(source||r.source)}${r.added?' · '+new Date(r.added).toLocaleDateString('ru'):''}</small></span></button>
     <button class="sq clear" data-vload="${page*80+i}" aria-label="Скачать ${$esc(r.path)}">${ico('download')}</button></div>`).join('')||
     (pool.length?'<p>Нет совпадений.</p>':'<div class="empty"><h3>Здесь появятся ваши файлы</h3><p>Добавьте документы, фото или вложения Telegram.</p></div>');
    $('vPages').hidden=pages<=1;
    $('vPages').innerHTML=btn('vPrev','Назад')+(page+1)+' / '+pages+btn('vNext','Далее');
    click('vPrev',()=>{page--;list()});click('vNext',()=>{page++;list()});
    all('[data-vcheck]',el=>el.onchange=()=>{const r=values[+el.dataset.vcheck];if(el.checked)selected.add(r);else selected.delete(r);counts()});
    all('[data-view]',el=>el.onclick=guard(()=>{const r=values[+el.dataset.view];return preview({file:r.file,name:r.name||r.file.name})}));
    all('[data-vload]',el=>el.onclick=()=>{const r=values[+el.dataset.vload];downloadFile(r.file,r.name||r.file.name)});
    $('vList').scrollTop=0;counts()
   }
   function prepare(batch,label,missing=0){
    if(!here()||!batch.length||busy)return;
    source=label;pool=batch;selected.clear();page=0;
    $('vFilter').value=$('vCategory').value=$('vSource').value='';
    $('vSource').hidden=$('vManage').hidden=$('vaultAdd').hidden=$('vaultRefresh').hidden=true;
    $('vPending').hidden=$('vCommit').hidden=false;
    $('vPending').textContent='Импорт · '+source+' · файлов '+batch.length+' · '+size(total(batch))+(missing?' · Нет в папке · '+missing:'')+'. Отметьте, что сохранить.';
    $('vNotice').hidden=true;
    cleanup();$('preview').hidden=true;list()
   }
   const restart=()=>{if(here())go('vault')};
   async function save(batch,label){
    if(busy)return;
    busy=true;report('Сохраняю локальные копии…');
    $('vCommit').inert=$('vaultAdd').inert=true;
    try{
     if(batch.length===1&&batch[0].file.size>batchLimit)await split22(batch[0].file,label,report);
     else await saveVault(batch,label);
     restart()
    }
    catch(err){if(here()){report(err.message);$('vCommit').inert=$('vaultAdd').inert=false}}
    finally{busy=false}
   }
   let from='Устройство';
   click('vAdd',()=>{from='Устройство';$('vPicker').click()});
   click('tgSingle',()=>{from='Telegram';$('vPicker').click()});
   click('vFolder',()=>$('vDir').click());
   click('vTelegram',()=>{$('tgHelp').hidden=!$('tgHelp').hidden});
   click('tgPick',()=>$('vExport').click());
   for(const key of ['vPicker','vDir','vExport'])$(key).onchange=guard(async e=>{
    const files=Array.from(e.target.files);e.target.value='';
    if(!files.length||busy)return;
    if(key==='vExport'){
     report('Ищу вложения в папке…');
     try{const result=await telegramAttachments(files);prepare(result.batch,'Telegram',result.missing)}
     catch(err){report(err.message)}
     return
    }
    const batch=files.map(file=>({path:vaultPath(file),file}));
    if(key==='vDir')prepare(batch,'Устройство');
    else await save(batch,from)
   });
   const drop=$('vaultAdd');
   drop.ondragover=e=>{e.preventDefault();drop.classList.add('on')};
   drop.ondragleave=()=>drop.classList.remove('on');
   drop.ondrop=guard(e=>{
    e.preventDefault();drop.classList.remove('on');
    if(Array.from(e.dataTransfer.items).some(item=>item.webkitGetAsEntry?.()?.isDirectory))return report('Для каталогов используйте кнопку «Папка».');
    const batch=Array.from(e.dataTransfer.files,file=>({path:file.name,file}));
    if(batch.length)return save(batch,'Устройство')
   });
   click('vSave',()=>save(picked(),source));click('vCancel',restart);click('vaultRefresh',restart);
   for(const id of ['vFilter','vCategory','vSource'])$(id).oninput=()=>{selected.clear();page=0;list()};
   click('vAll',()=>{selected=new Set(values);list()});
   click('vNone',()=>{selected.clear();list()});
   click('vZip',async()=>downloadFile(await zipFiles(picked()),'Mango-Archive.zip'));
   click('vUse',()=>{
    const rows=picked();resetFiles(rows.map(r=>r.file),'Мой архив');
    rows.forEach((r,i)=>Object.assign(items[i],{name:r.name,path:r.path,lower:tidy(r.path)}));
    go('files')
   });
   click('vDelete',async()=>{
    const batch=picked();
    if(!confirm('Переместить в корзину на 30 дней ('+batch.length+')? Оригиналы на диске и в Telegram сохранятся.'))return;
    if(isLoopback&&get('sync-link',''))hideLocal(batch);
    const removed=await vaultTx('readwrite',(rows,store,trash)=>{
     const targets=new Map(batch.map(r=>[r.path,r]));let count=0;
     for(const row of rows){
      const old=targets.get(row.path);
      if(old&&row.digest===old.digest&&row.added===old.added){
       trash.add({key:crypto.randomUUID(),removed:Date.now(),record:row});
       store.delete(row.path);count++
      }
     }
     return count
    });
    notice('В корзине · '+removed);restart()
   });
   click('vSend',async()=>{
    const batch=picked(),version=++transfer,box=$('outgoing');
    box.hidden=false;box.textContent='Готовлю файлы для передачи…';
    let files;
    try{
     files=batch.length===1?[new File([batch[0].file],batch[0].name,{type:batch[0].file.type})]:[await zipFiles(batch)]
    }catch(err){box.textContent=err.message;return}
    if(!here()||version!==transfer)return;
    const file=files[0];
    const accepts=arr=>{
     try{return !!(navigator.share&&navigator.canShare?.({files:arr}))}catch{return false}
    };
    let canShare=accepts(files),separate=false;
    // Many operating systems offer sharing photos but do not accept ZIP files.
    if(!canShare&&batch.length>1&&batch.length<=10&&new Set(batch.map(r=>tidy(r.name))).size===batch.length){
     const originals=batch.map(r=>new File([r.file],r.name,{type:r.file.type}));
     if(accepts(originals)){files=originals;canShare=separate=true}
    }
    box.innerHTML=`<div class="line"><h3>${tg} Telegram · ${$esc(file.name)} · ${size(file.size)}</h3>${btn('stopSend',ico('close'),'sq','Отмена')}</div>
    <details><summary>Проверить состав · ${batch.length}</summary><div class="listing">${batch.map(r=>'<span>'+$esc(r.path)+'</span>').join('')}</div></details>
    <p id="sending" role="status">${canShare?'Нажмите «Поделиться» и выберите Telegram, затем чат или «Избранное». Если его нет в списке, используйте Telegram Web.':'Скачайте файл, откройте Telegram Web и прикрепите его скрепкой в чате или в «Избранном».'} Отправку подтвердите в Telegram.</p>
    <div class="actions">${canShare?btn('systemShare',separate?'Поделиться файлами по отдельности':'Поделиться','tgButton'):''}${btn('saveShare',ico('download')+' Скачать '+(batch.length===1?'файл':'ZIP'))}
    <a id="webTelegram" href="https://web.telegram.org/a/" target="_blank" rel="noopener noreferrer">Открыть Telegram Web ${ico('arrow',16)}</a></div>
    <small>${separate?'В системное меню попадут отдельные файлы. Для Telegram Web доступен ZIP. ':''}При открытии Telegram Web файлы не передаются автоматически. ${batch.length>1?'ZIP содержит имена папок и файлов.':''}</small>`;
    const status=$('sending');
    click('stopSend',counts);
    click('saveShare',()=>downloadFile(file,file.name));
    click('systemShare',async e=>{
     const button=e.currentTarget;
     button.disabled=true;
     try{
      await navigator.share({files});
      status.textContent='Проверьте передачу в выбранном приложении. Mango не получает подтверждения доставки.'
     }catch(err){
      status.textContent=err.name==='AbortError'?'Выбор приложения отменён.':'Браузер не разрешил передачу. Скачайте файл и прикрепите его в Telegram Web.'
     }finally{button.disabled=false}
    });
    box.scrollIntoView({block:'nearest'})
   });
   list()
  }


  // Compiled in the desktop closure. All tools operate on the current browser profile.
  const projects22=[
 [
  "rclone/rclone",
  "Диски",
  "Копирование между Google Drive, OneDrive и WebDAV.",
  "Начать с копирования в отдельную папку и проверки результата. Полный режим sync может удалять файлы.",
  "0ba7f413a815d1e593f42029a4dc3544bb2a0534"
 ],
 [
  "restic/restic",
  "Защита",
  "Зашифрованные резервные копии с историей снимков.",
  "Проверить восстановление в чистую папку. Пароль хранить отдельно.",
  "2ded67c804a9870a4f16450ae7e71a346da2f8fa"
 ],
 [
  "syncthing/syncthing",
  "Диски",
  "Синхронизация папок между своими компьютерами без центрального облака.",
  "Резервные копии всё равно нужны. Изменения и удаления могут распространиться на другие устройства.",
  "3167b1b4d3a85927d7dc4cd6d1fb98e22cd12a66"
 ],
 [
  "ggml-org/llama.cpp",
  "ИИ",
  "Локальные модели GGUF для Artex на CPU и GPU.",
  "Mango уже использует привязку llama-cpp-python. Для работы нужны веса модели.",
  "36e23c84b4774576465386decfe5d9f1f0911b9e"
 ],
 [
  "ggml-org/whisper.cpp",
  "ИИ",
  "Расшифровка голосовых сообщений, интервью и видео на устройстве.",
  "Для русского языка нужна многоязычная модель. В архиве её нет.",
  "2717ce978e086bc492b76f1a0a1737b31f530966"
 ],
 [
  "microsoft/markitdown",
  "Память",
  "Преобразование документов в Markdown для общей памяти и Obsidian.",
  "Проверять формат, ограничивать размер и работать с локальными копиями.",
  "8395168cb81caaf198c7c78a63b46447168287d2"
 ],
 [
  "microsoft/playwright",
  "Браузер",
  "Проверки сценариев в Chromium, Firefox и WebKit.",
  "Тесты Mango используют Playwright с Chromium. Вход в личные аккаунты в них не нужен.",
  "004d25f3376619a0338aa6eaa977b1eb09c8c9b8"
 ],
 [
  "winfsp/winfsp",
  "Диски",
  "Подключение собственной файловой системы с буквой диска в Windows.",
  "Потребуется установка драйвера. Для переносимой версии оставлен обычный архив.",
  "6869a1cc7cb57cdc040b9b7f14137c0647611d34"
 ],
 [
  "localsend/localsend",
  "Диски",
  "Передача файлов между телефоном и компьютером в одной сети.",
  "Выбирайте доверенные устройства и подтверждайте получение.",
  "a43f17d59b34e81545f5322740e1bbf7d3c7b9ee"
 ],
 [
  "asg017/sqlite-vec",
  "Память",
  "Локальный векторный поиск в SQLite для связанных заметок.",
  "Нужна модель векторизации. До версии 1.0 возможны несовместимые изменения.",
  "f367dcf6ac8a3da75bca39403337af255688c8b9"
 ],
 [
  "Tesseract-OCR/tesseract",
  "ИИ",
  "Распознавание текста на скриншотах и сканах.",
  "Проверить русский и английский наборы данных и точность на мелком шрифте.",
  "c9520b260d23e941a91ad3f023bd81c634f8fd8e"
 ],
 [
  "microsoft/onnxruntime",
  "ИИ",
  "Выполнение совместимых моделей на разных платформах.",
  "Выбор ускорителя зависит от драйверов и сборки.",
  "3e4e46f9aa04a769e83790037da70908e4bc1c9e"
 ],
 [
  "huggingface/transformers.js",
  "ИИ",
  "Запуск подходящих небольших моделей внутри браузера.",
  "Для автономного режима веса и среду выполнения нужно хранить локально.",
  "c5415956399bc548df62e31f2750ccb9a411625c"
 ],
 [
  "tdlib/td",
  "Telegram",
  "Библиотека Telegram для самостоятельного нативного клиента.",
  "В текущей синхронизации используется Telethon. Сеансы этих клиентов различаются.",
  "43101d8238958c2a512e2bf883da1db93dceb74b"
 ],
 [
  "microsoft/PowerToys",
  "Windows",
  "Утилиты рабочего стола, организация окон и быстрый поиск.",
  "Ориентир для сочетаний клавиш и управления окнами.",
  "1e69959eeca464f0a20c72df810ce6205aecba32"
 ],
 [
  "microsoft/winget-cli",
  "Windows",
  "Инвентаризация пакетов и доступных обновлений приложений Windows.",
  "Использовать список обновлений для просмотра. Не запускать массовые установки автоматически.",
  "5d6aaac1b7f76984c2bc239a89266424309ab66a"
 ],
 [
  "wxt-dev/wxt",
  "Браузер",
  "Инструменты разработки расширений для нескольких браузеров.",
  "WXT не меняет политики установки расширений в управляемой среде.",
  "0b55da9c2c933535c34bd427004654d35a4f232e"
 ],
 [
  "ionic-team/capacitor",
  "Android",
  "Общая веб-основа приложений для Android и iOS.",
  "Альтернатива для будущей мобильной оболочки. Сборка Mango 22 использует Android WebView.",
  "402988ea4388cfcca962f5d18a50dd48003820f9"
 ],
 [
  "tauri-apps/tauri",
  "Браузер",
  "Создание настольных приложений с системным WebView.",
  "Потребуется отдельно проверять поддержку нужных браузерных API в каждой ОС.",
  "4ce52087bc7e171e6eb8742dd280518b68841cb3"
 ],
 [
  "xyflow/xyflow",
  "Автоматизация",
  "Редактор визуальных схем на React или Svelte.",
  "Сами узлы не исполняют задачи. Для действий необходимы ограничения прав.",
  "52a632197ebe4be8bf3a9d8eac29800d33b6cdf3"
 ],
 [
  "ffmpeg/ffmpeg",
  "Студия",
  "Преобразование форматов, работа с дорожками и субтитрами.",
  "Проверить доступные кодеки и лицензию выбранной сборки.",
  "969e9ae2ae0a7bb31dfe22914989c8ec7c1de052"
 ],
 [
  "jpcy/xatlas",
  "Forma 3D",
  "Автоматическая UV-развёртка готовой сетки.",
  "Оценивать швы, перекрытия и площадь текстуры. Геометрию нейросети развёртка не заменяет.",
  "0ef8dc2e94be079c95427b387bdb3f39984ada39"
 ],
 [
  "mikedh/trimesh",
  "Forma 3D",
  "Проверка сеток, объёма, нормалей и замкнутости модели.",
  "Сравнивать с оригиналом перед экспортом. Не исправлять исходник без копии.",
  "36f5bc874ca26d08536fdb117aeaada720507149"
 ],
 [
  "kopia/kopia",
  "Защита",
  "Снимки папок с дедупликацией и хранением на удалённых дисках.",
  "Выбрать один основной инструмент резервирования и регулярно тестировать восстановление.",
  "5222c20296380b6610faab7119ee3b182ea67ed0"
 ],
 [
  "FiloSottile/age",
  "Защита",
  "Шифрование отдельных файлов для передачи получателям.",
  "Отдельный формат. Встроенная защищённая копия Mango использует Web Crypto.",
  "63e5fc15cc236aae534df422415a201cb030d83c"
 ],
 [
  "OpenRAZER/openrazer",
  "Устройства",
  "Управление совместимыми устройствами Razer в Linux.",
  "Нужна поддерживаемая модель оборудования и подходящий драйвер Linux.",
  "62fae41a4192f5aac74a6f849be6ce2109d85fe8"
 ],
 [
  "Stirling-Tools/Stirling-PDF",
  "Память",
  "Локальная подготовка, разделение и объединение PDF.",
  "До распространения проверить условия выбранной редакции.",
  "d266d6e9ce5b63599afa099b0fd3003f94442fd2"
 ],
 [
  "microsoft/vscode",
  "Редактор",
  "Код редактора, модели расширений и интерфейса рабочих областей.",
  "У отдельных расширений, магазина и готовых сборок свои условия использования.",
  "b7770cecdd10433d6e7f072a3e2adf2f41bbedc2"
 ],
 [
  "microsoft/playwright-mcp",
  "Браузер",
  "Управление страницей из Artex через структурированное дерево элементов.",
  "Использовать отдельный тестовый профиль. Для отправки форм и публикаций нужно подтверждение.",
  "a97415cb94d22580abf2caee7e4422bdc062817d"
 ],
 [
  "browser-use/browser-use",
  "Автоматизация",
  "Примеры выполнения многошаговых задач моделью в браузере.",
  "Код модели требует изоляции. Не давать ему доступ ко всему ПК, ключам и основному профилю.",
  "1249d334774f17a6d3be233b8341a0f683b0d4a0"
 ],
 [
  "open-webui/open-webui",
  "ИИ",
  "Интерфейс для нескольких локальных моделей и подключения Ollama.",
  "Изучить выбор моделей и хранение диалогов. Сверить лицензию и условия использования бренда перед распространением.",
  "f2262f90c1de38190e3399919f162d53527a576a"
 ],
 [
  "zsvirt/zsvirt",
  "Сервер",
  "Управление виртуальными машинами, сетями и хранилищами на узлах KVM.",
  "Вариант для будущего сервера Mango с виртуализацией. Для обычного локального архива избыточен.",
  "431c4a5873a0e047f289296a240be9a2a0ff0a33"
 ],
 [
  "tinyfish-io/tinyfish-cookbook",
  "Автоматизация",
  "Готовые примеры сбора данных с сайтов и сравнения результатов.",
  "Можно использовать идеи сценариев. Для оригинальных запросов нужен внешний сервис и обычно ключ.",
  "ae87d4fc2dcc9956e553ee0ae9a52c7cee19ea83"
 ],
 [
  "tinyfish-io/tinyfish-web-agent-integrations",
  "Автоматизация",
  "Примеры подключения поиска, извлечения текста и мониторинга страниц к агентам.",
  "Отдельно согласовать, какие данные можно передавать внешнему сервису. Для личного архива оставить поиск на устройстве.",
  "78b5c0861b1d0d9349c92785aa5d313f3c2aff9a"
 ],
 [
  "tinyfish-io/tinyfish-mcp-server",
  "Автоматизация",
  "Соединение MCP-клиента с облачными инструментами TinyFish.",
  "Локальный процесс перенаправляет запросы на agent.tinyfish.ai. Для автономного режима Mango он не подходит.",
  "8d5b8d76be6c0885af5b364929d8c03405c0984d"
 ],
 [
  "berlonak/TelegramArchiveReader",
  "Память",
  "Поиск по истории каналов, групп и чатов с переходом к сообщению. Есть русский интерфейс. Из выгрузки можно выбрать материалы для Artex.",
  "Python 3.10+, SQLite FTS5 и JSON из Telegram Desktop. Бета-версия, только чтение. Обновление требует новой выгрузки. Сохраняйте исходную папку с медиа и защищайте индекс так же, как переписку.",
  "9e7338409dc49daded7f21e35896507709864fab"
 ],
 [
  "tobi/qmd",
  "Память",
  "Поиск по папкам Markdown по словам и по смыслу. Умеет ранжировать находки локально и отдавать их ИИ через MCP.",
  "Для поиска по смыслу нужны дополнительные модели и место на диске. Качество поиска по русскому тексту стоит проверить на своих примерах.",
  "e9e68df9e57b6958cb7cdcb61122fbfc23bc3836"
 ],
 [
  "lucaong/minisearch",
  "Память",
  "Полнотекстовый поиск с учётом опечаток прямо в браузере, без сервера и нейросети.",
  "Индекс живёт в оперативной памяти. Подходит для названий, тегов и небольших заметок.",
  "27e6759e13d9ca7a49a6dc7eed2c1f15da4655b8"
 ],
 [
  "Pagefind/pagefind",
  "Память",
  "Поисковая строка для опубликованного справочника или локального набора HTML-отчётов.",
  "Индекс создаётся при сборке сайта. Понадобится пересборка после добавления страниц. Индекс может содержать фрагменты исходного текста.",
  "b3163dd1da6027adb9f5e64ff804ccb948d91afa"
 ],
 [
  "mozilla/readability",
  "Браузер",
  "Выделяет заголовок и основной текст статьи. Подходит для кнопки «Сохранить в память» на открытой странице.",
  "Обрабатывать копию документа. Для Artex брать чистый текст. Если показывать исходную разметку, нужно отдельно очищать HTML.",
  "c1fbc833212f6da0144576d0411aae58ca499fd3"
 ],
 [
  "obsidianmd/obsidian-clipper",
  "Браузер",
  "Сохраняет страницы и выделенные цитаты как заметки Markdown с шаблонами.",
  "Потребуется поддержка расширений браузером. Для работы из ограниченного браузера лучше сначала рассмотреть прямое извлечение текста.",
  "1f145ac4d5f39921c58558d1fe96c107c1772ad6"
 ],
 [
  "Y2Z/monolith",
  "Браузер",
  "Создаёт один HTML-файл со стилями и изображениями для последующего просмотра.",
  "Некоторые сайты потребуют браузерного рендеринга. Снимки личных страниц могут содержать конфиденциальные данные. Для статической копии есть удаление скриптов через `-j`.",
  "ae272b980d6a093021b90da8f791fe065d48e8d1"
 ],
 [
  "dgtlmoon/changedetection.io",
  "Браузер",
  "Проверяет изменения на сайтах по расписанию. Можно отслеживать релизы программ и страницы производителей драйверов.",
  "Можно запустить на собственном компьютере. Для круглосуточного наблюдения он должен работать постоянно. Для сложных страниц может потребоваться Playwright.",
  "9134a145b93a83d2f63f298ede53769fdc76a58a"
 ],
 [
  "ChromeDevTools/chrome-devtools-mcp",
  "Браузер",
  "Позволяет агенту изучать ошибки и производительность в тестовом Chrome.",
  "Использовать отдельный профиль. По умолчанию собирается статистика. Для ограничения передачи данных предусмотрены `--no-usage-statistics` и `--no-performance-crux`. Совместимость с конкретной сборкой Electron требует проверки.",
  "5860e9ae5dc6c25549e64b470ef70d6e34f28f79"
 ],
 [
  "docling-project/docling",
  "ИИ",
  "Извлечение текста, структуры таблиц и порядка чтения из PDF, распознавание сканов.",
  "Для автономной работы заранее подготовить модели OCR и разбора разметки. У весов свои лицензии.",
  "9eb5780e933f3ff23319b542d00e0fe46f8b7a45"
 ],
 [
  "obsidianmd/obsidian-importer",
  "ИИ",
  "Перенос заметок из Google Keep, OneNote, Notion, HTML и других источников в Markdown.",
  "Работает как плагин Obsidian. Получение исходных заметок зависит от сервиса. Для начала создайте отдельное тестовое хранилище.",
  "1dfe07b221ab724ed4ec3af99814795c063f5772"
 ],
 [
  "alphacep/vosk-api",
  "ИИ",
  "Распознавание русской речи без подключения к сети. Подходит для голосовых команд на ПК и Android.",
  "Нужна русская модель. Для команд изменения данных стоит запрашивать подтверждение.",
  "8f4d4d529df19103d005ded5e290def8b8346684"
 ],
 [
  "k2-fsa/sherpa-onnx",
  "ИИ",
  "Распознавание и синтез речи, определение участков речи и разделение записи по говорящим.",
  "Каждая функция требует подходящей модели. Поддержка языка и системные требования зависят от неё.",
  "b02348d2fc7cc68ed36574feb79431e1d8ca1cfe"
 ],
 [
  "qarmin/czkawka",
  "Диски",
  "Находит точные дубликаты по хешу и похожие фотографии в разном разрешении.",
  "У отдельных интерфейсов другие условия, в частности GPL-3.0-only у Krokiet. Похожие снимки могут быть самостоятельными оригиналами.",
  "2afd80f77c0b78a2030fe3f64bc1b2552defdf50"
 ],
 [
  "donmccurdy/glTF-Transform",
  "Forma 3D",
  "Оптимизирует готовые модели GLB и glTF. Убирает повторяющиеся данные, сжимает текстуры и геометрию.",
  "Оптимизация не восстанавливает невидимые детали. Сжатие с потерями и поддержка форматов зависят от выбранного режима и просмотрщика.",
  "ec532bce2fedd84f2c3d16cf45b46e324c5aae1d"
 ],
 [
  "FortoGraphy/prism-download-manager",
  "Загрузки",
  "Многопоточная загрузка файлов и докачка.",
  "Встроенная очередь Mango работает самостоятельно, до четырёх соединений.",
  "8d1352e26d59a03ecf13333ad952aa26bafe6a99"
 ],
 [
  "scrapy/scrapy",
  "Данные",
  "Сбор структурированных данных.",
  "Для разрешённых сайтов с известной структурой.",
  "712b66dfd94ecf8c8e295651e41d88ff21099918"
 ],
 [
  "kurtmckee/feedparser",
  "Данные",
  "Разбор RSS и Atom.",
  "Mango читает распространённые ленты своим адаптером.",
  "d0d4c41c828a9229c8bb339a9778a54537fc16f2"
 ],
 [
  "adbar/trafilatura",
  "Данные",
  "Извлечение статей и метаданных.",
  "Сравнить с Readability на сохранённых страницах.",
  "bc6dd0dbfe0b2c06caa28ed15b003be03495fdab"
 ],
 [
  "RapidAI/RapidOCR",
  "Документы",
  "Извлечение текста из изображений.",
  "Проверить языковые модели на русских снимках.",
  "4cf00793e3e7d96832aac9a7dcda3fbf40a82b16"
 ],
 [
  "SYSTRAN/faster-whisper",
  "Голос",
  "Расшифровка длинных записей.",
  "Потребуются веса и зависимости.",
  "e4e7c6f33eedca15e01c7cd93b3aca512d961ec0"
 ],
 [
  "simonw/shot-scraper",
  "Данные",
  "Снимки страниц из браузера.",
  "Сохраняйте публичные страницы без личных данных.",
  "5e4131ff76dfb9d0887956504a7c59aaac52427d"
 ],
 [
  "simonw/sqlite-utils",
  "Данные",
  "Загрузка таблиц в SQLite.",
  "Работайте с отдельной копией базы.",
  "c444c641a5122f5e3ee1ed2d32b956f013770541"
 ]
]
;
  let page22='github';
  function open22(page){page22=page;go('work22')}
  async function work22(){
   const body=$('body');
   body.innerHTML=`<div class="tabbar" id="wTabs">${[['github','Обзор GitHub'],['memory','Сценарии Artex'],['safe','Защита и корзина']].map(([k,v])=>btn('work-'+k,v,k===page22?'on':'')).join('')}<button data-go="lab23">Инструменты</button><button data-go="vault">${ico('vault',16)} Мой архив</button></div><div id="wMain" class="stack"></div>`;
   for(const p of ['github','memory','safe'])click('work-'+p,()=>open22(p));
   const panel=$('wMain');
   if(page22==='github')return github22(panel);
   if(page22==='memory')return workflow22(panel);
   return security22(panel)
  }
  function github22(panel){
   const stars=new Set(get('stars22',[]));
   panel.innerHTML=`<div class="feature22"><span class="eyebrow">Mango 25 · ${projects22.length} проектов</span><h2>Что пригодится для Mango</h2><p>Отметьте проекты и соберите список со ссылками для Artex или Obsidian. Справочник работает без сети. Ссылки ведут на GitHub.</p></div>
   <div class="row"><input type="search" id="repoSearch" class="grow" placeholder="Поиск" aria-label="Поиск по проектам"><select aria-label="Раздел" id="repoGroup"><option value="">Все разделы</option>${Array.from(new Set(projects22.map(r=>r[1]))).map(r=>'<option>'+$esc(r)+'</option>').join('')}</select></div>
   <div class="line"><label class="row"><input type="checkbox" id="repoStars"> Избранное <b id="repoStat"></b></label><div class="row">${btn('repoBrain','В блокнот','mini')}${btn('repoSave','Скачать Markdown','mini')}</div></div>
   <div id="repoGrid"></div>`;
   let visible=[];
   function cards(){
    const group=$('repoGroup').value,q=tidy($('repoSearch').value);
    visible=projects22.filter(([repo,section,hint,info])=>(!group||group===section)&&(!$('repoStars').checked||stars.has(repo))&&tidy([repo,section,hint,info].join(' ')).includes(q));
    $('repoStat').textContent='· '+stars.size;
    $('repoGrid').innerHTML=visible.map(([repo,section,hint,info],i)=>`<article class="panel stack"><div class="line"><span class="eyebrow">${$esc(section)}</span>
     <button class="sq mini" data-star22="${i}" aria-pressed="${stars.has(repo)}" aria-label="В избранное ${$esc(repo)}">${stars.has(repo)?'★':'☆'}</button></div>
     <h3>${$esc(repo)}</h3><p>${$esc(hint)}</p><small>${$esc(info)}</small><a href="https://github.com/${repo}" target="_blank" rel="noopener noreferrer">GitHub ${ico('arrow',15)}</a></article>`).join('')||'<p>Ничего не найдено. Измените фильтры.</p>';
    all('[data-star22]',b=>b.onclick=guard(()=>{
     const name=visible[+b.dataset.star22][0];
     if(stars.has(name))stars.delete(name);else stars.add(name);
     store('stars22',[...stars]);cards()
    }));
    $('repoSave').disabled=$('repoBrain').disabled=!visible.length;
    $('repoSave').textContent='Скачать Markdown · '+visible.length
   }
   const report=()=>['# Проекты для Mango',...visible.map(([id,part,why,note])=>`## [${id}](https://github.com/${id}) · ${part}\n\n${why}\n\n${note}`)].join('\n\n');
   for(const id of ['repoSearch','repoGroup','repoStars'])$(id).oninput=cards;
   click('repoSave',()=>downloadFile(new Blob([report()],{type:'text/markdown'}),'Mango-GitHub.md'));
   click('repoBrain',()=>{addNote('Mango-GitHub.md',report());go('notes')});cards()
  }

  function workflow22(panel){
   let result='',rules=get('flows22',[]);
   panel.innerHTML=`<div class="feature22"><span class="eyebrow">Artex · личная память</span><h2>Соберите контекст для задачи</h2><p>Ищите фрагменты в заметках, PDF и документах архива. Проверьте подборку перед передачей локальной модели или сохранением в Markdown.</p></div>
    <div class="row"><select id="recipe" class="grow" aria-label="Сценарии"></select>${btn('flowSave','Сохранить сценарий','mini')}${btn('flowRemove','Забыть','mini')}</div>
    <div class="builder22">
     <label><small>01 · Источник</small><select id="flowSource"><option value="notes">Блокнот</option><option value="archive">Мой архив</option><option value="both">Общая память</option></select></label>
     <label><small>02 · Условие</small><input type="search" id="flowQ" maxlength="160" placeholder="Слова или имя файла"></label>
     <label><small>03 · Результат</small><select id="flowAction"><option value="quotes">Фрагменты</option><option value="links">Ссылки</option><option value="tasks">Задачи и TODO</option></select></label>
    </div>
    <div class="line"><small>Все доступные документы · до 12 лучших результатов.</small>${btn('flowRun','Запустить','bright')}</div>
    <div id="flowStatus" role="status"></div>
    <div id="flowOutput" class="stack" hidden>
    <textarea id="excerpts" aria-label="Выдержки для модели" maxlength="12000" spellcheck="false"></textarea>
    <div class="actions">${btn('flowMD','Скачать .md') }${btn('flowNote','В блокнот')}${btn('flowCopy','Скопировать')}</div>
    <div class="panel stack"><h3>Спросить локальный Artex</h3>
     <p>В модель попадут только вопрос и первые 3000 символов из поля выше. Отправки в облачные ИИ нет.</p>
     <input id="flowPrompt" aria-label="Вопрос Artex" maxlength="300" value="Составь краткий конспект и укажи источники.">
     <div class="row">${btn('flowAsk','Спросить Artex','bright')}<small>Нужна локальная модель GGUF</small></div>
     <pre id="flowAnswer" role="status"></pre>
    </div></div>`;
   const fields=['flowSource','flowQ','flowAction'];
   function recipeList(){
    $('recipe').innerHTML='<option value="">Новый сценарий</option>'+rules.map((r,i)=>`<option value="${i}">${$esc(r[1]||'Все')} · ${$esc(r[2])}</option>`).join('');
    $('flowRemove').disabled=true
   }
   recipeList();
   $('recipe').onchange=()=>{
    const r=rules[$('recipe').value];$('flowRemove').disabled=!r;
    if(r)fields.forEach((key,i)=>$(key).value=r[i]);
    $('flowOutput').hidden=true
   };
   click('flowSave',()=>{
    const r=fields.map(k=>$(k).value);
    rules=[r,...rules.filter(it=>JSON.stringify(it)!==JSON.stringify(r))].slice(0,25);
    store('flows22',rules);recipeList();$('recipe').value='0';$('flowRemove').disabled=false;notice('Сохранены только настройки сценария.')
   });
   click('flowRemove',()=>{if($('recipe').value==='')return;rules.splice(+$('recipe').value,1);store('flows22',rules);recipeList()});
   click('flowRun',async()=>{
    const [where,q,action]=fields.map(k=>$(k).value),words=tidy(q).split(/\s+/).filter(Boolean);
    const current=()=>panel.isConnected&&!signal.aborted;
    $('flowOutput').hidden=true;$('flowAnswer').textContent='';$('flowRun').disabled=true;
    let skipped=0;
    try{
     const docs=where==='archive'?[]:notes.map(n=>({name:n.name,body:n.body}));
     if(where!=='notes'){
      const records=await vaultTx('readonly',r=>r);
      for(const r of records)if(plain(r.name)||office(r.name)||ext(r.name)==='pdf')docs.push({name:r.path,file:r.file})
     }
     const hits=[];
     for(const [i,d] of docs.entries()){
      if(!current())return;
      $('flowStatus').textContent='Проверяю · '+(i+1)+' / '+docs.length;
      let text;
      try{text=(d.file?await extract(d.file):d.body).slice(0,280000)}catch{skipped++;continue}
      const name=tidy(d.name),low=tidy(text),score=words.filter(w=>name.includes(w)||low.includes(w)).length;
      if(words.length&&!score)continue;
      const pos=Math.max(0,words.map(w=>low.indexOf(w)).filter(n=>n>=0).sort((a,b)=>a-b)[0]||0);
      let snippet=text.slice(Math.max(0,pos-90),pos+400).trim();
      if(action==='links')snippet=[...new Set(text.match(/https?:\/\/[^\s<>"')\]]{1,350}/gi)||[])].slice(0,12).join('\n');
      if(action==='tasks')snippet=text.split(/\n/).filter(x=>/^\s*(?:[-*]\s*\[ \]|todo\b|нужно\b|задач[аи]\b)/i.test(x)).slice(0,10).join('\n');
      if(snippet)hits.push({name:d.name,snippet:snippet.slice(0,760),score})
     }
     if(!current())return;
     hits.sort((a,b)=>b.score-a.score);
     result=hits.slice(0,12).map((h,i)=>`[${i+1}] ${h.name}\n${h.snippet}`).join('\n\n');
     $('flowStatus').textContent='Источников · '+hits.length+' · Пропущено · '+skipped;
     $('excerpts').value=result;$('flowOutput').hidden=!result
    }finally{if(current())$('flowRun').disabled=false}
   });
   const md=()=>'# Подборка Mango\n\n'+$('excerpts').value+($('flowAnswer').dataset.ready==='1'?'\n\n## Artex\n\n'+$('flowAnswer').textContent:'');
   click('flowMD',()=>downloadFile(new Blob([md()],{type:'text/markdown'}),'Mango-Context.md'));
   click('flowNote',()=>{addNote('Mango-Context.md',md());go('notes')});
   click('flowCopy',async()=>{await navigator.clipboard.writeText(md());notice('Контекст скопирован.')});
   $('flowAsk').disabled=!isLoopback;
   if(!isLoopback)$('flowAsk').textContent='Доступно на локальном ПК';
   click('flowAsk',async()=>{
    const answer=$('flowAnswer'),ask=$('flowAsk'),question=$('flowPrompt').value.trim(),excerpts=$('excerpts').value.trim().slice(0,3000);
    if(!excerpts||!question)throw Error('Укажите вопрос и выдержки.');
    if(!confirm('Передать локальной модели вопрос и выбранный текст ('+excerpts.length+' символов)?'))return;
    ask.disabled=true;answer.dataset.ready='0';answer.textContent='Artex читает подборку…';
    try{
     const reply=await api('context22',{confirm:true,question,excerpts});
     if(!reply.answer)throw Error('Включите локальный режим Desktop на ПК.');
     answer.textContent=reply.model+' · '+reply.backend+'\n'+reply.answer;answer.dataset.ready='1'
    }catch(e){answer.textContent=e.message}finally{ask.disabled=false}
   })
  }


  const lifetime22=30*86400000;
  async function trash22(restoreKey=''){
   let activeTrash=[],restored=false;
   await vaultTx('readwrite',(rows,files,trash)=>{
    const request=trash.getAll();
    request.onsuccess=()=>{
     const used=new Set(rows.map(r=>tidy(r.path)));
     for(const item of request.result){
      if(Date.now()-item.removed>=lifetime22){trash.delete(item.key);continue}
      if(item.key!==restoreKey){activeTrash.push(item);continue}
      const r=item.record;
      if(!rows.some(f=>f.digest===r.digest&&f.path===r.path)){
       const old=r.path;
       for(let i=1;used.has(tidy(r.path));i++)r.path='Восстановлено '+i+'/'+old;
       files.add(r)
      }
      trash.delete(item.key);restored=true
     }
    }
   });
   if(restored)notice('Файл восстановлен. Оригиналы не перезаписаны.');
   return activeTrash.sort((a,b)=>b.removed-a.removed)
  }
  const magic22=new TextEncoder().encode('MANGO22A');
  async function secure22(pass,header,bytes,read){
   const subtle=crypto.subtle;
   if(!subtle)throw Error('Нужен локальный адрес или HTTPS.');
   const password=await subtle.importKey('raw',new TextEncoder().encode(pass),'PBKDF2',false,['deriveKey']);
   const op=read?'decrypt':'encrypt';
   const key=await subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt:header.slice(8,24)},password,
     {name:'AES-GCM',length:256},false,[op]);
   return subtle[op]({name:'AES-GCM',iv:header.slice(24,36),additionalData:header},key,bytes)
  }
  async function encrypted22(records,pass){
   if(!records.length)throw Error('В архиве пока нет файлов.');
   const total=records.reduce((n,r)=>n+r.file.size,0);
   if(records.length>3000||total>batchLimit)throw Error('За одну копию допускается до 3000 файлов и до 100 МиБ. Выберите часть архива.');
   const meta=records.map(r=>[r.path,r.file.size,r.file.lastModified]);
   const encoded=new TextEncoder().encode(JSON.stringify(meta));
   if(encoded.length>3000000)throw Error('Слишком много длинных имён. Выберите меньше файлов.');
   const len=new Uint8Array(4);new DataView(len.buffer).setUint32(0,encoded.length);
   const data=await new Blob([len,encoded,...records.map(r=>r.file)]).arrayBuffer();
   const header=crypto.getRandomValues(new Uint8Array(36));header.set(magic22);
   const content=await secure22(pass,header,data,false);
   return new Blob([header,content],{type:'application/octet-stream'})
  }
  async function unpack22(file,pass){
   if(file.size<56||file.size>batchLimit+3000100)throw Error('Неподдерживаемый размер копии.');
   const bytes=new Uint8Array(await file.arrayBuffer()),head=bytes.slice(0,36);
   if(!magic22.every((v,i)=>head[i]===v))throw Error('Выберите копию Mango 22.');
   let data;
   try{data=await secure22(pass,head,bytes.subarray(36),true)}catch{throw Error('Неверный пароль или копия повреждена. Файлы не изменены.')}
   const n=new DataView(data).getUint32(0);let offset=4+n;
   if(n>3000000||offset>data.byteLength)throw Error('Некорректный каталог.');
   const meta=JSON.parse(new TextDecoder('utf8',{fatal:true}).decode(new Uint8Array(data,4,n)));
   if(!Array.isArray(meta)||!meta.length||meta.length>3000)throw Error('Некорректный состав копии.');
   const rows=[];
   for(const item of meta){
    if(!Array.isArray(item)||item.length!==3)throw Error('Ошибка списка файлов.');
    const [path,len,lastModified]=item;
    if(!validPath(path)||!Number.isSafeInteger(len)||len<0||len>data.byteLength-offset||!Number.isSafeInteger(lastModified))throw Error('Ошибочные данные файла.');
    rows.push({path,file:new File([new Uint8Array(data,offset,len)],path.split('/').at(-1),{lastModified})});offset+=len
   }
   if(offset!==data.byteLength)throw Error('Некорректная длина копии.');
   return rows
  }
  async function security22(panel){
   const records=await vaultTx('readonly',r=>r),trash=await trash22();
   if(!panel.isConnected)return;
   const chosen=records.slice(),groups=partList22(records);
   panel.innerHTML=`<div class="feature22"><span class="eyebrow">Локальная защита</span><h2>Резервная копия с паролем</h2>
    <p>Имена и содержимое файлов в копии шифруются AES-GCM. Архив в браузере и сообщения Telegram остаются без дополнительного шифрования. Храните пароль отдельно.</p></div>
    <div class="pair"><div class="stack panel"><h3>Создать · ${records.length} файлов</h3>
    <details><summary>Выбрать файлы</summary><div class="row">${btn('pickAll22','Все','mini')}${btn('pickNone22','Снять выбор','mini')}</div><div class="listing">${records.map((r,i)=>`<label><input data-keep22="${i}" type="checkbox" checked>${$esc(r.path)} · ${size(r.file.size)}</label>`).join('')}</div></details>
    <input id="new22" aria-label="Пароль копии" autocomplete="new-password" type="password" placeholder="Пароль от 12 символов">
    <input id="again22" aria-label="Повтор пароля" autocomplete="new-password" type="password" placeholder="Повторите пароль">
    ${btn('create22','Скачать .mango','bright')}</div>
    <div class="stack panel"><h3>Восстановить</h3>
    <input id="file22" aria-label="Резервная копия" type="file" accept=".mango">
    <input id="pass22" aria-label="Пароль восстановления" autocomplete="off" type="password" placeholder="Пароль копии">
    <small>Существующие версии сохранятся. Файлы попадут в «Мой архив» и при включённой синхронизации будут переданы в ваш Telegram.</small>
    ${btn('restore22','Проверить и восстановить')}</div></div><p role="status" id="backupState"></p>
    <div id="partGroups22" class="stack" hidden></div>
    <div class="line"><h3>Корзина · ${trash.length}</h3><small>Хранение 30 дней с момента удаления</small></div>
    <div class="listing" id="recycle22">${trash.map((x,i)=>`<div class="entry"><div>${$esc(x.record.path)}<small> · ${size(x.record.file.size)} · до ${new Date(x.removed+lifetime22).toLocaleDateString('ru')}</small></div>${btn('undo22-'+i,'Вернуть','mini')}</div>`).join('')||'<p>Нет удалённых файлов.</p>'}</div>`;
   if(groups.length){
    const box=$('partGroups22');
    box.hidden=false;box.innerHTML='<h3>Файлы по частям</h3>';
    groups.forEach((group,i)=>{
     const complete=!group.conflict&&group.items.size===group.count;
     const row=document.createElement('div');row.className='line panel';
     row.innerHTML=`<span class="name">${$esc(group.name)} · ${group.items.size} из ${group.count}</span>`;
     if(complete&&!window.MangoFiles){
      const join=document.createElement('button');join.className='mini';join.textContent='Собрать и скачать';
      join.onclick=guard(async()=>{join.disabled=true;try{await join22(group)}finally{join.disabled=false}});
      row.append(join)
     }else row.append(document.createTextNode(complete?'Соберите на ПК':'Дождитесь обмена или добавьте исходный файл снова.'));
     box.append(row)
    })
   }
   for(const id of ['pickAll22','pickNone22'])click(id,()=>all('[data-keep22]',el=>el.checked=id==='pickAll22'));
   trash.forEach((x,i)=>click('undo22-'+i,async()=>{await trash22(x.key);if(panel.isConnected)await security22(panel)}));
   async function run(job){
    const a=$('create22'),b=$('restore22'),status=$('backupState');
    a.disabled=b.disabled=true;status.textContent='Проверка…';
    try{status.textContent=await job()}catch(e){status.textContent=e.message}finally{a.disabled=b.disabled=false}
   }
   click('create22',()=>run(async()=>{
    const pw=$('new22').value;
    if(pw.length<12||pw!==$('again22').value)throw Error('Проверьте длину и совпадение паролей.');
    const picked=[];all('[data-keep22]:checked',n=>picked.push(chosen[+n.dataset.keep22]));
    $('new22').value=$('again22').value='';
    const data=await encrypted22(picked,pw);
    if(window.MangoFiles&&data.size>20*1024*1024)throw Error('На Android выберите файлы суммарно меньше 20 МиБ.');
    downloadFile(data,'Mango-'+new Date().toISOString().slice(0,10)+'.mango');
    return 'Копия подготовлена · '+picked.length+' файлов · '+size(data.size)
   }));
   click('restore22',()=>run(async()=>{
    const file=$('file22').files[0],pass=$('pass22').value;
    if(!file||!pass)throw Error('Выберите файл и введите пароль.');
    $('pass22').value='';
    const rows=await unpack22(file,pass);
    if(!panel.isConnected||!confirm('Проверка пройдена. Восстановить файлов · '+rows.length+'? При включённой синхронизации они попадут в Telegram.'))return 'Восстановление отменено.';
    await saveVault(rows,'Устройство');
    if(panel.isConnected)await security22(panel);
    return 'Копия восстановлена.'
   }))
  }


  // Address a set of parts by the hash of its original name and ordered SHA-256 digests.
  const partSize22=32*1024*1024;
  async function hash22(bytes){
   return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('')
  }
  const partsKey22=(name,hashes)=>hash22(new TextEncoder().encode(JSON.stringify([name,hashes])));
  async function split22(file,source,report){
   if(file.size>512*1024*1024||window.MangoFiles)throw Error('Для файла больше 100 МиБ нужен ПК. Максимум 512 МиБ.');
   if(!globalThis.crypto?.subtle)throw Error('Откройте Mango через HTTPS или на локальном ПК.');
   const name=file.name,count=Math.ceil(file.size/partSize22),hashes=[];
   if(!validPath(name)||name.includes('/')||new TextEncoder().encode(name).length>620)throw Error('Сократите имя файла.');
   if(!confirm('Разделить «'+name+'» на части ('+count+') и сохранить их в архиве? При включённой синхронизации они попадут в Telegram. Для сборки откройте «Защита и корзина».'))throw Error('Добавление отменено.');
   const part=i=>file.slice(i*partSize22,(i+1)*partSize22);
   for(let i=0;i<count;i++){
    report('Проверяю часть '+(i+1)+' из '+count);
    hashes.push(await hash22(await part(i).arrayBuffer()))
   }
   const id=await partsKey22(name,hashes);
   const known=await vaultTx('readonly',rows=>new Set(rows.map(r=>r.digest+r.path)));
   let saved=0;
   for(let i=0;i<count;i++){
    report('Сохраняю часть '+(i+1)+' из '+count);
    const path='Mango-Parts-v1/'+id+'/'+(i+1)+'-'+count+'/'+name+'.part';
    if(known.has(hashes[i]+path))continue;
    const piece=new File([part(i)],name+'.part');
    saved+=await saveVault([{path,file:piece}],source,null,hashes[i])
   }
   if(isLoopback&&get('sync-link',''))syncNow();
   notice('Частей в архиве · '+count+' · Добавлено · '+saved+'. Для сборки откройте «Защита и корзина».')
  }
  function partList22(records){
   const groups=new Map();
   for(const r of records){
    const match=/^Mango-Parts-v1\/([a-f0-9]{64})\/([1-9]\d?)-([1-9]\d?)\/([^/]+)\.part$/.exec(r.path);
    if(!match)continue;
    const [,id,index,total,name]=match;
    if(+total<4||+total>16||+index>+total||!validPath(name))continue;
    const group=groups.get(id)||{id,name,count:+total,items:new Map()};
    if(group.name!==name||group.count!==+total)group.conflict=true;
    group.items.set(+index,r);groups.set(id,group)
   }
   return [...groups.values()]
  }
  async function join22(group){
   const files=[],digests=[];
   for(let i=1;i<=group.count;i++){
    const r=group.items.get(i);
    if(!r||!r.file.size||r.file.size>partSize22||(i<group.count&&r.file.size!==partSize22))throw Error('Неполный комплект частей.');
    const hash=await hash22(await r.file.arrayBuffer());
    if(hash!==r.digest)throw Error('Повреждена часть '+i);
    digests.push(hash);files.push(r.file)
   }
   if(await partsKey22(group.name,digests)!==group.id)throw Error('Комплект не прошёл проверку SHA-256.');
   downloadFile(new Blob(files),group.name)
  }


  // MIT · MiniSearch 7.2.0
const Mini23=(()=>{
/** @ignore */
const ENTRIES = 'ENTRIES';
/** @ignore */
const KEYS = 'KEYS';
/** @ignore */
const VALUES = 'VALUES';
/** @ignore */
const LEAF = '';
/**
 * @private
 */
class TreeIterator {
    constructor(set, type) {
        const node = set._tree;
        const keys = Array.from(node.keys());
        this.set = set;
        this._type = type;
        this._path = keys.length > 0 ? [{ node, keys }] : [];
    }
    next() {
        const value = this.dive();
        this.backtrack();
        return value;
    }
    dive() {
        if (this._path.length === 0) {
            return { done: true, value: undefined };
        }
        const { node, keys } = last$1(this._path);
        if (last$1(keys) === LEAF) {
            return { done: false, value: this.result() };
        }
        const child = node.get(last$1(keys));
        this._path.push({ node: child, keys: Array.from(child.keys()) });
        return this.dive();
    }
    backtrack() {
        if (this._path.length === 0) {
            return;
        }
        const keys = last$1(this._path).keys;
        keys.pop();
        if (keys.length > 0) {
            return;
        }
        this._path.pop();
        this.backtrack();
    }
    key() {
        return this.set._prefix + this._path
            .map(({ keys }) => last$1(keys))
            .filter(key => key !== LEAF)
            .join('');
    }
    value() {
        return last$1(this._path).node.get(LEAF);
    }
    result() {
        switch (this._type) {
            case VALUES: return this.value();
            case KEYS: return this.key();
            default: return [this.key(), this.value()];
        }
    }
    [Symbol.iterator]() {
        return this;
    }
}
const last$1 = (array) => {
    return array[array.length - 1];
};

/* eslint-disable no-labels */
/**
 * @ignore
 */
const fuzzySearch = (node, query, maxDistance) => {
    const results = new Map();
    if (query === undefined)
        return results;
    // Number of columns in the Levenshtein matrix.
    const n = query.length + 1;
    // Matching terms can never be longer than N + maxDistance.
    const m = n + maxDistance;
    // Fill first matrix row and column with numbers: 0 1 2 3 ...
    const matrix = new Uint8Array(m * n).fill(maxDistance + 1);
    for (let j = 0; j < n; ++j)
        matrix[j] = j;
    for (let i = 1; i < m; ++i)
        matrix[i * n] = i;
    recurse(node, query, maxDistance, results, matrix, 1, n, '');
    return results;
};
// Modified version of http://stevehanov.ca/blog/?id=114
// This builds a Levenshtein matrix for a given query and continuously updates
// it for nodes in the radix tree that fall within the given maximum edit
// distance. Keeping the same matrix around is beneficial especially for larger
// edit distances.
//
//           k   a   t   e   <-- query
//       0   1   2   3   4
//   c   1   1   2   3   4
//   a   2   2   1   2   3
//   t   3   3   2   1  [2]  <-- edit distance
//   ^
//   ^ term in radix tree, rows are added and removed as needed
const recurse = (node, query, maxDistance, results, matrix, m, n, prefix) => {
    const offset = m * n;
    key: for (const key of node.keys()) {
        if (key === LEAF) {
            // We've reached a leaf node. Check if the edit distance acceptable and
            // store the result if it is.
            const distance = matrix[offset - 1];
            if (distance <= maxDistance) {
                results.set(prefix, [node.get(key), distance]);
            }
        }
        else {
            // Iterate over all characters in the key. Update the Levenshtein matrix
            // and check if the minimum distance in the last row is still within the
            // maximum edit distance. If it is, we can recurse over all child nodes.
            let i = m;
            for (let pos = 0; pos < key.length; ++pos, ++i) {
                const char = key[pos];
                const thisRowOffset = n * i;
                const prevRowOffset = thisRowOffset - n;
                // Set the first column based on the previous row, and initialize the
                // minimum distance in the current row.
                let minDistance = matrix[thisRowOffset];
                const jmin = Math.max(0, i - maxDistance - 1);
                const jmax = Math.min(n - 1, i + maxDistance);
                // Iterate over remaining columns (characters in the query).
                for (let j = jmin; j < jmax; ++j) {
                    const different = char !== query[j];
                    // It might make sense to only read the matrix positions used for
                    // deletion/insertion if the characters are different. But we want to
                    // avoid conditional reads for performance reasons.
                    const rpl = matrix[prevRowOffset + j] + +different;
                    const del = matrix[prevRowOffset + j + 1] + 1;
                    const ins = matrix[thisRowOffset + j] + 1;
                    const dist = matrix[thisRowOffset + j + 1] = Math.min(rpl, del, ins);
                    if (dist < minDistance)
                        minDistance = dist;
                }
                // Because distance will never decrease, we can stop. There will be no
                // matching child nodes.
                if (minDistance > maxDistance) {
                    continue key;
                }
            }
            recurse(node.get(key), query, maxDistance, results, matrix, i, n, prefix + key);
        }
    }
};

/* eslint-disable no-labels */
/**
 * A class implementing the same interface as a standard JavaScript
 * [`Map`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Map)
 * with string keys, but adding support for efficiently searching entries with
 * prefix or fuzzy search. This class is used internally by {@link MiniSearch}
 * as the inverted index data structure. The implementation is a radix tree
 * (compressed prefix tree).
 *
 * Since this class can be of general utility beyond _MiniSearch_, it is
 * exported by the `minisearch` package and can be imported (or required) as
 * `minisearch/SearchableMap`.
 *
 * @typeParam T  The type of the values stored in the map.
 */
class SearchableMap {
    /**
     * The constructor is normally called without arguments, creating an empty
     * map. In order to create a {@link SearchableMap} from an iterable or from an
     * object, check {@link SearchableMap.from} and {@link
     * SearchableMap.fromObject}.
     *
     * The constructor arguments are for internal use, when creating derived
     * mutable views of a map at a prefix.
     */
    constructor(tree = new Map(), prefix = '') {
        this._size = undefined;
        this._tree = tree;
        this._prefix = prefix;
    }
    /**
     * Creates and returns a mutable view of this {@link SearchableMap},
     * containing only entries that share the given prefix.
     *
     * ### Usage:
     *
     * ```javascript
     * let map = new SearchableMap()
     * map.set("unicorn", 1)
     * map.set("universe", 2)
     * map.set("university", 3)
     * map.set("unique", 4)
     * map.set("hello", 5)
     *
     * let uni = map.atPrefix("uni")
     * uni.get("unique") // => 4
     * uni.get("unicorn") // => 1
     * uni.get("hello") // => undefined
     *
     * let univer = map.atPrefix("univer")
     * univer.get("unique") // => undefined
     * univer.get("universe") // => 2
     * univer.get("university") // => 3
     * ```
     *
     * @param prefix  The prefix
     * @return A {@link SearchableMap} representing a mutable view of the original
     * Map at the given prefix
     */
    atPrefix(prefix) {
        if (!prefix.startsWith(this._prefix)) {
            throw new Error('Mismatched prefix');
        }
        const [node, path] = trackDown(this._tree, prefix.slice(this._prefix.length));
        if (node === undefined) {
            const [parentNode, key] = last(path);
            for (const k of parentNode.keys()) {
                if (k !== LEAF && k.startsWith(key)) {
                    const node = new Map();
                    node.set(k.slice(key.length), parentNode.get(k));
                    return new SearchableMap(node, prefix);
                }
            }
        }
        return new SearchableMap(node, prefix);
    }
    /**
     * @see https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Map/clear
     */
    clear() {
        this._size = undefined;
        this._tree.clear();
    }
    /**
     * @see https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Map/delete
     * @param key  Key to delete
     */
    delete(key) {
        this._size = undefined;
        return remove(this._tree, key);
    }
    /**
     * @see https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Map/entries
     * @return An iterator iterating through `[key, value]` entries.
     */
    entries() {
        return new TreeIterator(this, ENTRIES);
    }
    /**
     * @see https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Map/forEach
     * @param fn  Iteration function
     */
    forEach(fn) {
        for (const [key, value] of this) {
            fn(key, value, this);
        }
    }
    /**
     * Returns a Map of all the entries that have a key within the given edit
     * distance from the search key. The keys of the returned Map are the matching
     * keys, while the values are two-element arrays where the first element is
     * the value associated to the key, and the second is the edit distance of the
     * key to the search key.
     *
     * ### Usage:
     *
     * ```javascript
     * let map = new SearchableMap()
     * map.set('hello', 'world')
     * map.set('hell', 'yeah')
     * map.set('ciao', 'mondo')
     *
     * // Get all entries that match the key 'hallo' with a maximum edit distance of 2
     * map.fuzzyGet('hallo', 2)
     * // => Map(2) { 'hello' => ['world', 1], 'hell' => ['yeah', 2] }
     *
     * // In the example, the "hello" key has value "world" and edit distance of 1
     * // (change "e" to "a"), the key "hell" has value "yeah" and edit distance of 2
     * // (change "e" to "a", delete "o")
     * ```
     *
     * @param key  The search key
     * @param maxEditDistance  The maximum edit distance (Levenshtein)
     * @return A Map of the matching keys to their value and edit distance
     */
    fuzzyGet(key, maxEditDistance) {
        return fuzzySearch(this._tree, key, maxEditDistance);
    }
    /**
     * @see https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Map/get
     * @param key  Key to get
     * @return Value associated to the key, or `undefined` if the key is not
     * found.
     */
    get(key) {
        const node = lookup(this._tree, key);
        return node !== undefined ? node.get(LEAF) : undefined;
    }
    /**
     * @see https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Map/has
     * @param key  Key
     * @return True if the key is in the map, false otherwise
     */
    has(key) {
        const node = lookup(this._tree, key);
        return node !== undefined && node.has(LEAF);
    }
    /**
     * @see https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Map/keys
     * @return An `Iterable` iterating through keys
     */
    keys() {
        return new TreeIterator(this, KEYS);
    }
    /**
     * @see https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Map/set
     * @param key  Key to set
     * @param value  Value to associate to the key
     * @return The {@link SearchableMap} itself, to allow chaining
     */
    set(key, value) {
        if (typeof key !== 'string') {
            throw new Error('key must be a string');
        }
        this._size = undefined;
        const node = createPath(this._tree, key);
        node.set(LEAF, value);
        return this;
    }
    /**
     * @see https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Map/size
     */
    get size() {
        if (this._size) {
            return this._size;
        }
        /** @ignore */
        this._size = 0;
        const iter = this.entries();
        while (!iter.next().done)
            this._size += 1;
        return this._size;
    }
    /**
     * Updates the value at the given key using the provided function. The function
     * is called with the current value at the key, and its return value is used as
     * the new value to be set.
     *
     * ### Example:
     *
     * ```javascript
     * // Increment the current value by one
     * searchableMap.update('somekey', (currentValue) => currentValue == null ? 0 : currentValue + 1)
     * ```
     *
     * If the value at the given key is or will be an object, it might not require
     * re-assignment. In that case it is better to use `fetch()`, because it is
     * faster.
     *
     * @param key  The key to update
     * @param fn  The function used to compute the new value from the current one
     * @return The {@link SearchableMap} itself, to allow chaining
     */
    update(key, fn) {
        if (typeof key !== 'string') {
            throw new Error('key must be a string');
        }
        this._size = undefined;
        const node = createPath(this._tree, key);
        node.set(LEAF, fn(node.get(LEAF)));
        return this;
    }
    /**
     * Fetches the value of the given key. If the value does not exist, calls the
     * given function to create a new value, which is inserted at the given key
     * and subsequently returned.
     *
     * ### Example:
     *
     * ```javascript
     * const map = searchableMap.fetch('somekey', () => new Map())
     * map.set('foo', 'bar')
     * ```
     *
     * @param key  The key to update
     * @param initial  A function that creates a new value if the key does not exist
     * @return The existing or new value at the given key
     */
    fetch(key, initial) {
        if (typeof key !== 'string') {
            throw new Error('key must be a string');
        }
        this._size = undefined;
        const node = createPath(this._tree, key);
        let value = node.get(LEAF);
        if (value === undefined) {
            node.set(LEAF, value = initial());
        }
        return value;
    }
    /**
     * @see https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Map/values
     * @return An `Iterable` iterating through values.
     */
    values() {
        return new TreeIterator(this, VALUES);
    }
    /**
     * @see https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Map/@@iterator
     */
    [Symbol.iterator]() {
        return this.entries();
    }
    /**
     * Creates a {@link SearchableMap} from an `Iterable` of entries
     *
     * @param entries  Entries to be inserted in the {@link SearchableMap}
     * @return A new {@link SearchableMap} with the given entries
     */
    static from(entries) {
        const tree = new SearchableMap();
        for (const [key, value] of entries) {
            tree.set(key, value);
        }
        return tree;
    }
    /**
     * Creates a {@link SearchableMap} from the iterable properties of a JavaScript object
     *
     * @param object  Object of entries for the {@link SearchableMap}
     * @return A new {@link SearchableMap} with the given entries
     */
    static fromObject(object) {
        return SearchableMap.from(Object.entries(object));
    }
}
const trackDown = (tree, key, path = []) => {
    if (key.length === 0 || tree == null) {
        return [tree, path];
    }
    for (const k of tree.keys()) {
        if (k !== LEAF && key.startsWith(k)) {
            path.push([tree, k]); // performance: update in place
            return trackDown(tree.get(k), key.slice(k.length), path);
        }
    }
    path.push([tree, key]); // performance: update in place
    return trackDown(undefined, '', path);
};
const lookup = (tree, key) => {
    if (key.length === 0 || tree == null) {
        return tree;
    }
    for (const k of tree.keys()) {
        if (k !== LEAF && key.startsWith(k)) {
            return lookup(tree.get(k), key.slice(k.length));
        }
    }
};
// Create a path in the radix tree for the given key, and returns the deepest
// node. This function is in the hot path for indexing. It avoids unnecessary
// string operations and recursion for performance.
const createPath = (node, key) => {
    const keyLength = key.length;
    outer: for (let pos = 0; node && pos < keyLength;) {
        for (const k of node.keys()) {
            // Check whether this key is a candidate: the first characters must match.
            if (k !== LEAF && key[pos] === k[0]) {
                const len = Math.min(keyLength - pos, k.length);
                // Advance offset to the point where key and k no longer match.
                let offset = 1;
                while (offset < len && key[pos + offset] === k[offset])
                    ++offset;
                const child = node.get(k);
                if (offset === k.length) {
                    // The existing key is shorter than the key we need to create.
                    node = child;
                }
                else {
                    // Partial match: we need to insert an intermediate node to contain
                    // both the existing subtree and the new node.
                    const intermediate = new Map();
                    intermediate.set(k.slice(offset), child);
                    node.set(key.slice(pos, pos + offset), intermediate);
                    node.delete(k);
                    node = intermediate;
                }
                pos += offset;
                continue outer;
            }
        }
        // Create a final child node to contain the final suffix of the key.
        const child = new Map();
        node.set(key.slice(pos), child);
        return child;
    }
    return node;
};
const remove = (tree, key) => {
    const [node, path] = trackDown(tree, key);
    if (node === undefined) {
        return;
    }
    node.delete(LEAF);
    if (node.size === 0) {
        cleanup(path);
    }
    else if (node.size === 1) {
        const [key, value] = node.entries().next().value;
        merge(path, key, value);
    }
};
const cleanup = (path) => {
    if (path.length === 0) {
        return;
    }
    const [node, key] = last(path);
    node.delete(key);
    if (node.size === 0) {
        cleanup(path.slice(0, -1));
    }
    else if (node.size === 1) {
        const [key, value] = node.entries().next().value;
        if (key !== LEAF) {
            merge(path.slice(0, -1), key, value);
        }
    }
};
const merge = (path, key, value) => {
    if (path.length === 0) {
        return;
    }
    const [node, nodeKey] = last(path);
    node.set(nodeKey + key, value);
    node.delete(nodeKey);
};
const last = (array) => {
    return array[array.length - 1];
};

const OR = 'or';
const AND = 'and';
const AND_NOT = 'and_not';
/**
 * {@link MiniSearch} is the main entrypoint class, implementing a full-text
 * search engine in memory.
 *
 * @typeParam T  The type of the documents being indexed.
 *
 * ### Basic example:
 *
 * ```javascript
 * const documents = [
 *   {
 *     id: 1,
 *     title: 'Moby Dick',
 *     text: 'Call me Ishmael. Some years ago...',
 *     category: 'fiction'
 *   },
 *   {
 *     id: 2,
 *     title: 'Zen and the Art of Motorcycle Maintenance',
 *     text: 'I can see by my watch...',
 *     category: 'fiction'
 *   },
 *   {
 *     id: 3,
 *     title: 'Neuromancer',
 *     text: 'The sky above the port was...',
 *     category: 'fiction'
 *   },
 *   {
 *     id: 4,
 *     title: 'Zen and the Art of Archery',
 *     text: 'At first sight it must seem...',
 *     category: 'non-fiction'
 *   },
 *   // ...and more
 * ]
 *
 * // Create a search engine that indexes the 'title' and 'text' fields for
 * // full-text search. Search results will include 'title' and 'category' (plus the
 * // id field, that is always stored and returned)
 * const miniSearch = new MiniSearch({
 *   fields: ['title', 'text'],
 *   storeFields: ['title', 'category']
 * })
 *
 * // Add documents to the index
 * miniSearch.addAll(documents)
 *
 * // Search for documents:
 * let results = miniSearch.search('zen art motorcycle')
 * // => [
 * //   { id: 2, title: 'Zen and the Art of Motorcycle Maintenance', category: 'fiction', score: 2.77258 },
 * //   { id: 4, title: 'Zen and the Art of Archery', category: 'non-fiction', score: 1.38629 }
 * // ]
 * ```
 */
class MiniSearch {
    /**
     * @param options  Configuration options
     *
     * ### Examples:
     *
     * ```javascript
     * // Create a search engine that indexes the 'title' and 'text' fields of your
     * // documents:
     * const miniSearch = new MiniSearch({ fields: ['title', 'text'] })
     * ```
     *
     * ### ID Field:
     *
     * ```javascript
     * // Your documents are assumed to include a unique 'id' field, but if you want
     * // to use a different field for document identification, you can set the
     * // 'idField' option:
     * const miniSearch = new MiniSearch({ idField: 'key', fields: ['title', 'text'] })
     * ```
     *
     * ### Options and defaults:
     *
     * ```javascript
     * // The full set of options (here with their default value) is:
     * const miniSearch = new MiniSearch({
     *   // idField: field that uniquely identifies a document
     *   idField: 'id',
     *
     *   // extractField: function used to get the value of a field in a document.
     *   // By default, it assumes the document is a flat object with field names as
     *   // property keys and field values as string property values, but custom logic
     *   // can be implemented by setting this option to a custom extractor function.
     *   extractField: (document, fieldName) => document[fieldName],
     *
     *   // tokenize: function used to split fields into individual terms. By
     *   // default, it is also used to tokenize search queries, unless a specific
     *   // `tokenize` search option is supplied. When tokenizing an indexed field,
     *   // the field name is passed as the second argument.
     *   tokenize: (string, _fieldName) => string.split(SPACE_OR_PUNCTUATION),
     *
     *   // processTerm: function used to process each tokenized term before
     *   // indexing. It can be used for stemming and normalization. Return a falsy
     *   // value in order to discard a term. By default, it is also used to process
     *   // search queries, unless a specific `processTerm` option is supplied as a
     *   // search option. When processing a term from a indexed field, the field
     *   // name is passed as the second argument.
     *   processTerm: (term, _fieldName) => term.toLowerCase(),
     *
     *   // searchOptions: default search options, see the `search` method for
     *   // details
     *   searchOptions: undefined,
     *
     *   // fields: document fields to be indexed. Mandatory, but not set by default
     *   fields: undefined
     *
     *   // storeFields: document fields to be stored and returned as part of the
     *   // search results.
     *   storeFields: []
     * })
     * ```
     */
    constructor(options) {
        if ((options === null || options === void 0 ? void 0 : options.fields) == null) {
            throw new Error('MiniSearch: option "fields" must be provided');
        }
        const autoVacuum = (options.autoVacuum == null || options.autoVacuum === true) ? defaultAutoVacuumOptions : options.autoVacuum;
        this._options = {
            ...defaultOptions,
            ...options,
            autoVacuum,
            searchOptions: { ...defaultSearchOptions, ...(options.searchOptions || {}) },
            autoSuggestOptions: { ...defaultAutoSuggestOptions, ...(options.autoSuggestOptions || {}) }
        };
        this._index = new SearchableMap();
        this._documentCount = 0;
        this._documentIds = new Map();
        this._idToShortId = new Map();
        // Fields are defined during initialization, don't change, are few in
        // number, rarely need iterating over, and have string keys. Therefore in
        // this case an object is a better candidate than a Map to store the mapping
        // from field key to ID.
        this._fieldIds = {};
        this._fieldLength = new Map();
        this._avgFieldLength = [];
        this._nextId = 0;
        this._storedFields = new Map();
        this._dirtCount = 0;
        this._currentVacuum = null;
        this._enqueuedVacuum = null;
        this._enqueuedVacuumConditions = defaultVacuumConditions;
        this.addFields(this._options.fields);
    }
    /**
     * Adds a document to the index
     *
     * @param document  The document to be indexed
     */
    add(document) {
        const { extractField, stringifyField, tokenize, processTerm, fields, idField } = this._options;
        const id = extractField(document, idField);
        if (id == null) {
            throw new Error(`MiniSearch: document does not have ID field "${idField}"`);
        }
        if (this._idToShortId.has(id)) {
            throw new Error(`MiniSearch: duplicate ID ${id}`);
        }
        const shortDocumentId = this.addDocumentId(id);
        this.saveStoredFields(shortDocumentId, document);
        for (const field of fields) {
            const fieldValue = extractField(document, field);
            if (fieldValue == null)
                continue;
            const tokens = tokenize(stringifyField(fieldValue, field), field);
            const fieldId = this._fieldIds[field];
            const uniqueTerms = new Set(tokens).size;
            this.addFieldLength(shortDocumentId, fieldId, this._documentCount - 1, uniqueTerms);
            for (const term of tokens) {
                const processedTerm = processTerm(term, field);
                if (Array.isArray(processedTerm)) {
                    for (const t of processedTerm) {
                        this.addTerm(fieldId, shortDocumentId, t);
                    }
                }
                else if (processedTerm) {
                    this.addTerm(fieldId, shortDocumentId, processedTerm);
                }
            }
        }
    }
    /**
     * Adds all the given documents to the index
     *
     * @param documents  An array of documents to be indexed
     */
    addAll(documents) {
        for (const document of documents)
            this.add(document);
    }
    /**
     * Adds all the given documents to the index asynchronously.
     *
     * Returns a promise that resolves (to `undefined`) when the indexing is done.
     * This method is useful when index many documents, to avoid blocking the main
     * thread. The indexing is performed asynchronously and in chunks.
     *
     * @param documents  An array of documents to be indexed
     * @param options  Configuration options
     * @return A promise resolving to `undefined` when the indexing is done
     */
    addAllAsync(documents, options = {}) {
        const { chunkSize = 10 } = options;
        const acc = { chunk: [], promise: Promise.resolve() };
        const { chunk, promise } = documents.reduce(({ chunk, promise }, document, i) => {
            chunk.push(document);
            if ((i + 1) % chunkSize === 0) {
                return {
                    chunk: [],
                    promise: promise
                        .then(() => new Promise(resolve => setTimeout(resolve, 0)))
                        .then(() => this.addAll(chunk))
                };
            }
            else {
                return { chunk, promise };
            }
        }, acc);
        return promise.then(() => this.addAll(chunk));
    }
    /**
     * Removes the given document from the index.
     *
     * The document to remove must NOT have changed between indexing and removal,
     * otherwise the index will be corrupted.
     *
     * This method requires passing the full document to be removed (not just the
     * ID), and immediately removes the document from the inverted index, allowing
     * memory to be released. A convenient alternative is {@link
     * MiniSearch#discard}, which needs only the document ID, and has the same
     * visible effect, but delays cleaning up the index until the next vacuuming.
     *
     * @param document  The document to be removed
     */
    remove(document) {
        const { tokenize, processTerm, extractField, stringifyField, fields, idField } = this._options;
        const id = extractField(document, idField);
        if (id == null) {
            throw new Error(`MiniSearch: document does not have ID field "${idField}"`);
        }
        const shortId = this._idToShortId.get(id);
        if (shortId == null) {
            throw new Error(`MiniSearch: cannot remove document with ID ${id}: it is not in the index`);
        }
        for (const field of fields) {
            const fieldValue = extractField(document, field);
            if (fieldValue == null)
                continue;
            const tokens = tokenize(stringifyField(fieldValue, field), field);
            const fieldId = this._fieldIds[field];
            const uniqueTerms = new Set(tokens).size;
            this.removeFieldLength(shortId, fieldId, this._documentCount, uniqueTerms);
            for (const term of tokens) {
                const processedTerm = processTerm(term, field);
                if (Array.isArray(processedTerm)) {
                    for (const t of processedTerm) {
                        this.removeTerm(fieldId, shortId, t);
                    }
                }
                else if (processedTerm) {
                    this.removeTerm(fieldId, shortId, processedTerm);
                }
            }
        }
        this._storedFields.delete(shortId);
        this._documentIds.delete(shortId);
        this._idToShortId.delete(id);
        this._fieldLength.delete(shortId);
        this._documentCount -= 1;
    }
    /**
     * Removes all the given documents from the index. If called with no arguments,
     * it removes _all_ documents from the index.
     *
     * @param documents  The documents to be removed. If this argument is omitted,
     * all documents are removed. Note that, for removing all documents, it is
     * more efficient to call this method with no arguments than to pass all
     * documents.
     */
    removeAll(documents) {
        if (documents) {
            for (const document of documents)
                this.remove(document);
        }
        else if (arguments.length > 0) {
            throw new Error('Expected documents to be present. Omit the argument to remove all documents.');
        }
        else {
            this._index = new SearchableMap();
            this._documentCount = 0;
            this._documentIds = new Map();
            this._idToShortId = new Map();
            this._fieldLength = new Map();
            this._avgFieldLength = [];
            this._storedFields = new Map();
            this._nextId = 0;
        }
    }
    /**
     * Discards the document with the given ID, so it won't appear in search results
     *
     * It has the same visible effect of {@link MiniSearch.remove} (both cause the
     * document to stop appearing in searches), but a different effect on the
     * internal data structures:
     *
     *   - {@link MiniSearch#remove} requires passing the full document to be
     *   removed as argument, and removes it from the inverted index immediately.
     *
     *   - {@link MiniSearch#discard} instead only needs the document ID, and
     *   works by marking the current version of the document as discarded, so it
     *   is immediately ignored by searches. This is faster and more convenient
     *   than {@link MiniSearch#remove}, but the index is not immediately
     *   modified. To take care of that, vacuuming is performed after a certain
     *   number of documents are discarded, cleaning up the index and allowing
     *   memory to be released.
     *
     * After discarding a document, it is possible to re-add a new version, and
     * only the new version will appear in searches. In other words, discarding
     * and re-adding a document works exactly like removing and re-adding it. The
     * {@link MiniSearch.replace} method can also be used to replace a document
     * with a new version.
     *
     * #### Details about vacuuming
     *
     * Repetite calls to this method would leave obsolete document references in
     * the index, invisible to searches. Two mechanisms take care of cleaning up:
     * clean up during search, and vacuuming.
     *
     *   - Upon search, whenever a discarded ID is found (and ignored for the
     *   results), references to the discarded document are removed from the
     *   inverted index entries for the search terms. This ensures that subsequent
     *   searches for the same terms do not need to skip these obsolete references
     *   again.
     *
     *   - In addition, vacuuming is performed automatically by default (see the
     *   `autoVacuum` field in {@link Options}) after a certain number of
     *   documents are discarded. Vacuuming traverses all terms in the index,
     *   cleaning up all references to discarded documents. Vacuuming can also be
     *   triggered manually by calling {@link MiniSearch#vacuum}.
     *
     * @param id  The ID of the document to be discarded
     */
    discard(id) {
        const shortId = this._idToShortId.get(id);
        if (shortId == null) {
            throw new Error(`MiniSearch: cannot discard document with ID ${id}: it is not in the index`);
        }
        this._idToShortId.delete(id);
        this._documentIds.delete(shortId);
        this._storedFields.delete(shortId);
        (this._fieldLength.get(shortId) || []).forEach((fieldLength, fieldId) => {
            this.removeFieldLength(shortId, fieldId, this._documentCount, fieldLength);
        });
        this._fieldLength.delete(shortId);
        this._documentCount -= 1;
        this._dirtCount += 1;
        this.maybeAutoVacuum();
    }
    maybeAutoVacuum() {
        if (this._options.autoVacuum === false) {
            return;
        }
        const { minDirtFactor, minDirtCount, batchSize, batchWait } = this._options.autoVacuum;
        this.conditionalVacuum({ batchSize, batchWait }, { minDirtCount, minDirtFactor });
    }
    /**
     * Discards the documents with the given IDs, so they won't appear in search
     * results
     *
     * It is equivalent to calling {@link MiniSearch#discard} for all the given
     * IDs, but with the optimization of triggering at most one automatic
     * vacuuming at the end.
     *
     * Note: to remove all documents from the index, it is faster and more
     * convenient to call {@link MiniSearch.removeAll} with no argument, instead
     * of passing all IDs to this method.
     */
    discardAll(ids) {
        const autoVacuum = this._options.autoVacuum;
        try {
            this._options.autoVacuum = false;
            for (const id of ids) {
                this.discard(id);
            }
        }
        finally {
            this._options.autoVacuum = autoVacuum;
        }
        this.maybeAutoVacuum();
    }
    /**
     * It replaces an existing document with the given updated version
     *
     * It works by discarding the current version and adding the updated one, so
     * it is functionally equivalent to calling {@link MiniSearch#discard}
     * followed by {@link MiniSearch#add}. The ID of the updated document should
     * be the same as the original one.
     *
     * Since it uses {@link MiniSearch#discard} internally, this method relies on
     * vacuuming to clean up obsolete document references from the index, allowing
     * memory to be released (see {@link MiniSearch#discard}).
     *
     * @param updatedDocument  The updated document to replace the old version
     * with
     */
    replace(updatedDocument) {
        const { idField, extractField } = this._options;
        const id = extractField(updatedDocument, idField);
        this.discard(id);
        this.add(updatedDocument);
    }
    /**
     * Triggers a manual vacuuming, cleaning up references to discarded documents
     * from the inverted index
     *
     * Vacuuming is only useful for applications that use the {@link
     * MiniSearch#discard} or {@link MiniSearch#replace} methods.
     *
     * By default, vacuuming is performed automatically when needed (controlled by
     * the `autoVacuum` field in {@link Options}), so there is usually no need to
     * call this method, unless one wants to make sure to perform vacuuming at a
     * specific moment.
     *
     * Vacuuming traverses all terms in the inverted index in batches, and cleans
     * up references to discarded documents from the posting list, allowing memory
     * to be released.
     *
     * The method takes an optional object as argument with the following keys:
     *
     *   - `batchSize`: the size of each batch (1000 by default)
     *
     *   - `batchWait`: the number of milliseconds to wait between batches (10 by
     *   default)
     *
     * On large indexes, vacuuming could have a non-negligible cost: batching
     * avoids blocking the thread for long, diluting this cost so that it is not
     * negatively affecting the application. Nonetheless, this method should only
     * be called when necessary, and relying on automatic vacuuming is usually
     * better.
     *
     * It returns a promise that resolves (to undefined) when the clean up is
     * completed. If vacuuming is already ongoing at the time this method is
     * called, a new one is enqueued immediately after the ongoing one, and a
     * corresponding promise is returned. However, no more than one vacuuming is
     * enqueued on top of the ongoing one, even if this method is called more
     * times (enqueuing multiple ones would be useless).
     *
     * @param options  Configuration options for the batch size and delay. See
     * {@link VacuumOptions}.
     */
    vacuum(options = {}) {
        return this.conditionalVacuum(options);
    }
    conditionalVacuum(options, conditions) {
        // If a vacuum is already ongoing, schedule another as soon as it finishes,
        // unless there's already one enqueued. If one was already enqueued, do not
        // enqueue another on top, but make sure that the conditions are the
        // broadest.
        if (this._currentVacuum) {
            this._enqueuedVacuumConditions = this._enqueuedVacuumConditions && conditions;
            if (this._enqueuedVacuum != null) {
                return this._enqueuedVacuum;
            }
            this._enqueuedVacuum = this._currentVacuum.then(() => {
                const conditions = this._enqueuedVacuumConditions;
                this._enqueuedVacuumConditions = defaultVacuumConditions;
                return this.performVacuuming(options, conditions);
            });
            return this._enqueuedVacuum;
        }
        if (this.vacuumConditionsMet(conditions) === false) {
            return Promise.resolve();
        }
        this._currentVacuum = this.performVacuuming(options);
        return this._currentVacuum;
    }
    async performVacuuming(options, conditions) {
        const initialDirtCount = this._dirtCount;
        if (this.vacuumConditionsMet(conditions)) {
            const batchSize = options.batchSize || defaultVacuumOptions.batchSize;
            const batchWait = options.batchWait || defaultVacuumOptions.batchWait;
            let i = 1;
            for (const [term, fieldsData] of this._index) {
                for (const [fieldId, fieldIndex] of fieldsData) {
                    for (const [shortId] of fieldIndex) {
                        if (this._documentIds.has(shortId)) {
                            continue;
                        }
                        if (fieldIndex.size <= 1) {
                            fieldsData.delete(fieldId);
                        }
                        else {
                            fieldIndex.delete(shortId);
                        }
                    }
                }
                if (this._index.get(term).size === 0) {
                    this._index.delete(term);
                }
                if (i % batchSize === 0) {
                    await new Promise((resolve) => setTimeout(resolve, batchWait));
                }
                i += 1;
            }
            this._dirtCount -= initialDirtCount;
        }
        // Make the next lines always async, so they execute after this function returns
        await null;
        this._currentVacuum = this._enqueuedVacuum;
        this._enqueuedVacuum = null;
    }
    vacuumConditionsMet(conditions) {
        if (conditions == null) {
            return true;
        }
        let { minDirtCount, minDirtFactor } = conditions;
        minDirtCount = minDirtCount || defaultAutoVacuumOptions.minDirtCount;
        minDirtFactor = minDirtFactor || defaultAutoVacuumOptions.minDirtFactor;
        return this.dirtCount >= minDirtCount && this.dirtFactor >= minDirtFactor;
    }
    /**
     * Is `true` if a vacuuming operation is ongoing, `false` otherwise
     */
    get isVacuuming() {
        return this._currentVacuum != null;
    }
    /**
     * The number of documents discarded since the most recent vacuuming
     */
    get dirtCount() {
        return this._dirtCount;
    }
    /**
     * A number between 0 and 1 giving an indication about the proportion of
     * documents that are discarded, and can therefore be cleaned up by vacuuming.
     * A value close to 0 means that the index is relatively clean, while a higher
     * value means that the index is relatively dirty, and vacuuming could release
     * memory.
     */
    get dirtFactor() {
        return this._dirtCount / (1 + this._documentCount + this._dirtCount);
    }
    /**
     * Returns `true` if a document with the given ID is present in the index and
     * available for search, `false` otherwise
     *
     * @param id  The document ID
     */
    has(id) {
        return this._idToShortId.has(id);
    }
    /**
     * Returns the stored fields (as configured in the `storeFields` constructor
     * option) for the given document ID. Returns `undefined` if the document is
     * not present in the index.
     *
     * @param id  The document ID
     */
    getStoredFields(id) {
        const shortId = this._idToShortId.get(id);
        if (shortId == null) {
            return undefined;
        }
        return this._storedFields.get(shortId);
    }
    /**
     * Search for documents matching the given search query.
     *
     * The result is a list of scored document IDs matching the query, sorted by
     * descending score, and each including data about which terms were matched and
     * in which fields.
     *
     * ### Basic usage:
     *
     * ```javascript
     * // Search for "zen art motorcycle" with default options: terms have to match
     * // exactly, and individual terms are joined with OR
     * miniSearch.search('zen art motorcycle')
     * // => [ { id: 2, score: 2.77258, match: { ... } }, { id: 4, score: 1.38629, match: { ... } } ]
     * ```
     *
     * ### Restrict search to specific fields:
     *
     * ```javascript
     * // Search only in the 'title' field
     * miniSearch.search('zen', { fields: ['title'] })
     * ```
     *
     * ### Field boosting:
     *
     * ```javascript
     * // Boost a field
     * miniSearch.search('zen', { boost: { title: 2 } })
     * ```
     *
     * ### Prefix search:
     *
     * ```javascript
     * // Search for "moto" with prefix search (it will match documents
     * // containing terms that start with "moto" or "neuro")
     * miniSearch.search('moto neuro', { prefix: true })
     * ```
     *
     * ### Fuzzy search:
     *
     * ```javascript
     * // Search for "ismael" with fuzzy search (it will match documents containing
     * // terms similar to "ismael", with a maximum edit distance of 0.2 term.length
     * // (rounded to nearest integer)
     * miniSearch.search('ismael', { fuzzy: 0.2 })
     * ```
     *
     * ### Combining strategies:
     *
     * ```javascript
     * // Mix of exact match, prefix search, and fuzzy search
     * miniSearch.search('ismael mob', {
     *  prefix: true,
     *  fuzzy: 0.2
     * })
     * ```
     *
     * ### Advanced prefix and fuzzy search:
     *
     * ```javascript
     * // Perform fuzzy and prefix search depending on the search term. Here
     * // performing prefix and fuzzy search only on terms longer than 3 characters
     * miniSearch.search('ismael mob', {
     *  prefix: term => term.length > 3
     *  fuzzy: term => term.length > 3 ? 0.2 : null
     * })
     * ```
     *
     * ### Combine with AND:
     *
     * ```javascript
     * // Combine search terms with AND (to match only documents that contain both
     * // "motorcycle" and "art")
     * miniSearch.search('motorcycle art', { combineWith: 'AND' })
     * ```
     *
     * ### Combine with AND_NOT:
     *
     * There is also an AND_NOT combinator, that finds documents that match the
     * first term, but do not match any of the other terms. This combinator is
     * rarely useful with simple queries, and is meant to be used with advanced
     * query combinations (see later for more details).
     *
     * ### Filtering results:
     *
     * ```javascript
     * // Filter only results in the 'fiction' category (assuming that 'category'
     * // is a stored field)
     * miniSearch.search('motorcycle art', {
     *   filter: (result) => result.category === 'fiction'
     * })
     * ```
     *
     * ### Wildcard query
     *
     * Searching for an empty string (assuming the default tokenizer) returns no
     * results. Sometimes though, one needs to match all documents, like in a
     * "wildcard" search. This is possible by passing the special value
     * {@link MiniSearch.wildcard} as the query:
     *
     * ```javascript
     * // Return search results for all documents
     * miniSearch.search(MiniSearch.wildcard)
     * ```
     *
     * Note that search options such as `filter` and `boostDocument` are still
     * applied, influencing which results are returned, and their order:
     *
     * ```javascript
     * // Return search results for all documents in the 'fiction' category
     * miniSearch.search(MiniSearch.wildcard, {
     *   filter: (result) => result.category === 'fiction'
     * })
     * ```
     *
     * ### Advanced combination of queries:
     *
     * It is possible to combine different subqueries with OR, AND, and AND_NOT,
     * and even with different search options, by passing a query expression
     * tree object as the first argument, instead of a string.
     *
     * ```javascript
     * // Search for documents that contain "zen" and ("motorcycle" or "archery")
     * miniSearch.search({
     *   combineWith: 'AND',
     *   queries: [
     *     'zen',
     *     {
     *       combineWith: 'OR',
     *       queries: ['motorcycle', 'archery']
     *     }
     *   ]
     * })
     *
     * // Search for documents that contain ("apple" or "pear") but not "juice" and
     * // not "tree"
     * miniSearch.search({
     *   combineWith: 'AND_NOT',
     *   queries: [
     *     {
     *       combineWith: 'OR',
     *       queries: ['apple', 'pear']
     *     },
     *     'juice',
     *     'tree'
     *   ]
     * })
     * ```
     *
     * Each node in the expression tree can be either a string, or an object that
     * supports all {@link SearchOptions} fields, plus a `queries` array field for
     * subqueries.
     *
     * Note that, while this can become complicated to do by hand for complex or
     * deeply nested queries, it provides a formalized expression tree API for
     * external libraries that implement a parser for custom query languages.
     *
     * @param query  Search query
     * @param searchOptions  Search options. Each option, if not given, defaults to the corresponding value of `searchOptions` given to the constructor, or to the library default.
     */
    search(query, searchOptions = {}) {
        const { searchOptions: globalSearchOptions } = this._options;
        const searchOptionsWithDefaults = { ...globalSearchOptions, ...searchOptions };
        const rawResults = this.executeQuery(query, searchOptions);
        const results = [];
        for (const [docId, { score, terms, match }] of rawResults) {
            // terms are the matched query terms, which will be returned to the user
            // as queryTerms. The quality is calculated based on them, as opposed to
            // the matched terms in the document (which can be different due to
            // prefix and fuzzy match)
            const quality = terms.length || 1;
            const result = {
                id: this._documentIds.get(docId),
                score: score * quality,
                terms: Object.keys(match),
                queryTerms: terms,
                match
            };
            Object.assign(result, this._storedFields.get(docId));
            if (searchOptionsWithDefaults.filter == null || searchOptionsWithDefaults.filter(result)) {
                results.push(result);
            }
        }
        // If it's a wildcard query, and no document boost is applied, skip sorting
        // the results, as all results have the same score of 1
        if (query === MiniSearch.wildcard && searchOptionsWithDefaults.boostDocument == null) {
            return results;
        }
        results.sort(byScore);
        return results;
    }
    /**
     * Provide suggestions for the given search query
     *
     * The result is a list of suggested modified search queries, derived from the
     * given search query, each with a relevance score, sorted by descending score.
     *
     * By default, it uses the same options used for search, except that by
     * default it performs prefix search on the last term of the query, and
     * combine terms with `'AND'` (requiring all query terms to match). Custom
     * options can be passed as a second argument. Defaults can be changed upon
     * calling the {@link MiniSearch} constructor, by passing a
     * `autoSuggestOptions` option.
     *
     * ### Basic usage:
     *
     * ```javascript
     * // Get suggestions for 'neuro':
     * miniSearch.autoSuggest('neuro')
     * // => [ { suggestion: 'neuromancer', terms: [ 'neuromancer' ], score: 0.46240 } ]
     * ```
     *
     * ### Multiple words:
     *
     * ```javascript
     * // Get suggestions for 'zen ar':
     * miniSearch.autoSuggest('zen ar')
     * // => [
     * //  { suggestion: 'zen archery art', terms: [ 'zen', 'archery', 'art' ], score: 1.73332 },
     * //  { suggestion: 'zen art', terms: [ 'zen', 'art' ], score: 1.21313 }
     * // ]
     * ```
     *
     * ### Fuzzy suggestions:
     *
     * ```javascript
     * // Correct spelling mistakes using fuzzy search:
     * miniSearch.autoSuggest('neromancer', { fuzzy: 0.2 })
     * // => [ { suggestion: 'neuromancer', terms: [ 'neuromancer' ], score: 1.03998 } ]
     * ```
     *
     * ### Filtering:
     *
     * ```javascript
     * // Get suggestions for 'zen ar', but only within the 'fiction' category
     * // (assuming that 'category' is a stored field):
     * miniSearch.autoSuggest('zen ar', {
     *   filter: (result) => result.category === 'fiction'
     * })
     * // => [
     * //  { suggestion: 'zen archery art', terms: [ 'zen', 'archery', 'art' ], score: 1.73332 },
     * //  { suggestion: 'zen art', terms: [ 'zen', 'art' ], score: 1.21313 }
     * // ]
     * ```
     *
     * @param queryString  Query string to be expanded into suggestions
     * @param options  Search options. The supported options and default values
     * are the same as for the {@link MiniSearch#search} method, except that by
     * default prefix search is performed on the last term in the query, and terms
     * are combined with `'AND'`.
     * @return  A sorted array of suggestions sorted by relevance score.
     */
    autoSuggest(queryString, options = {}) {
        options = { ...this._options.autoSuggestOptions, ...options };
        const suggestions = new Map();
        for (const { score, terms } of this.search(queryString, options)) {
            const phrase = terms.join(' ');
            const suggestion = suggestions.get(phrase);
            if (suggestion != null) {
                suggestion.score += score;
                suggestion.count += 1;
            }
            else {
                suggestions.set(phrase, { score, terms, count: 1 });
            }
        }
        const results = [];
        for (const [suggestion, { score, terms, count }] of suggestions) {
            results.push({ suggestion, terms, score: score / count });
        }
        results.sort(byScore);
        return results;
    }
    /**
     * Total number of documents available to search
     */
    get documentCount() {
        return this._documentCount;
    }
    /**
     * Number of terms in the index
     */
    get termCount() {
        return this._index.size;
    }
    /**
     * Deserializes a JSON index (serialized with `JSON.stringify(miniSearch)`)
     * and instantiates a MiniSearch instance. It should be given the same options
     * originally used when serializing the index.
     *
     * ### Usage:
     *
     * ```javascript
     * // If the index was serialized with:
     * let miniSearch = new MiniSearch({ fields: ['title', 'text'] })
     * miniSearch.addAll(documents)
     *
     * const json = JSON.stringify(miniSearch)
     * // It can later be deserialized like this:
     * miniSearch = MiniSearch.loadJSON(json, { fields: ['title', 'text'] })
     * ```
     *
     * @param json  JSON-serialized index
     * @param options  configuration options, same as the constructor
     * @return An instance of MiniSearch deserialized from the given JSON.
     */
    static loadJSON(json, options) {
        if (options == null) {
            throw new Error('MiniSearch: loadJSON should be given the same options used when serializing the index');
        }
        return this.loadJS(JSON.parse(json), options);
    }
    /**
     * Async equivalent of {@link MiniSearch.loadJSON}
     *
     * This function is an alternative to {@link MiniSearch.loadJSON} that returns
     * a promise, and loads the index in batches, leaving pauses between them to avoid
     * blocking the main thread. It tends to be slower than the synchronous
     * version, but does not block the main thread, so it can be a better choice
     * when deserializing very large indexes.
     *
     * @param json  JSON-serialized index
     * @param options  configuration options, same as the constructor
     * @return A Promise that will resolve to an instance of MiniSearch deserialized from the given JSON.
     */
    static async loadJSONAsync(json, options) {
        if (options == null) {
            throw new Error('MiniSearch: loadJSON should be given the same options used when serializing the index');
        }
        return this.loadJSAsync(JSON.parse(json), options);
    }
    /**
     * Returns the default value of an option. It will throw an error if no option
     * with the given name exists.
     *
     * @param optionName  Name of the option
     * @return The default value of the given option
     *
     * ### Usage:
     *
     * ```javascript
     * // Get default tokenizer
     * MiniSearch.getDefault('tokenize')
     *
     * // Get default term processor
     * MiniSearch.getDefault('processTerm')
     *
     * // Unknown options will throw an error
     * MiniSearch.getDefault('notExisting')
     * // => throws 'MiniSearch: unknown option "notExisting"'
     * ```
     */
    static getDefault(optionName) {
        if (defaultOptions.hasOwnProperty(optionName)) {
            return getOwnProperty(defaultOptions, optionName);
        }
        else {
            throw new Error(`MiniSearch: unknown option "${optionName}"`);
        }
    }
    /**
     * @ignore
     */
    static loadJS(js, options) {
        const { index, documentIds, fieldLength, storedFields, serializationVersion } = js;
        const miniSearch = this.instantiateMiniSearch(js, options);
        miniSearch._documentIds = objectToNumericMap(documentIds);
        miniSearch._fieldLength = objectToNumericMap(fieldLength);
        miniSearch._storedFields = objectToNumericMap(storedFields);
        for (const [shortId, id] of miniSearch._documentIds) {
            miniSearch._idToShortId.set(id, shortId);
        }
        for (const [term, data] of index) {
            const dataMap = new Map();
            for (const fieldId of Object.keys(data)) {
                let indexEntry = data[fieldId];
                // Version 1 used to nest the index entry inside a field called ds
                if (serializationVersion === 1) {
                    indexEntry = indexEntry.ds;
                }
                dataMap.set(parseInt(fieldId, 10), objectToNumericMap(indexEntry));
            }
            miniSearch._index.set(term, dataMap);
        }
        return miniSearch;
    }
    /**
     * @ignore
     */
    static async loadJSAsync(js, options) {
        const { index, documentIds, fieldLength, storedFields, serializationVersion } = js;
        const miniSearch = this.instantiateMiniSearch(js, options);
        miniSearch._documentIds = await objectToNumericMapAsync(documentIds);
        miniSearch._fieldLength = await objectToNumericMapAsync(fieldLength);
        miniSearch._storedFields = await objectToNumericMapAsync(storedFields);
        for (const [shortId, id] of miniSearch._documentIds) {
            miniSearch._idToShortId.set(id, shortId);
        }
        let count = 0;
        for (const [term, data] of index) {
            const dataMap = new Map();
            for (const fieldId of Object.keys(data)) {
                let indexEntry = data[fieldId];
                // Version 1 used to nest the index entry inside a field called ds
                if (serializationVersion === 1) {
                    indexEntry = indexEntry.ds;
                }
                dataMap.set(parseInt(fieldId, 10), await objectToNumericMapAsync(indexEntry));
            }
            if (++count % 1000 === 0)
                await wait(0);
            miniSearch._index.set(term, dataMap);
        }
        return miniSearch;
    }
    /**
     * @ignore
     */
    static instantiateMiniSearch(js, options) {
        const { documentCount, nextId, fieldIds, averageFieldLength, dirtCount, serializationVersion } = js;
        if (serializationVersion !== 1 && serializationVersion !== 2) {
            throw new Error('MiniSearch: cannot deserialize an index created with an incompatible version');
        }
        const miniSearch = new MiniSearch(options);
        miniSearch._documentCount = documentCount;
        miniSearch._nextId = nextId;
        miniSearch._idToShortId = new Map();
        miniSearch._fieldIds = fieldIds;
        miniSearch._avgFieldLength = averageFieldLength;
        miniSearch._dirtCount = dirtCount || 0;
        miniSearch._index = new SearchableMap();
        return miniSearch;
    }
    /**
     * @ignore
     */
    executeQuery(query, searchOptions = {}) {
        if (query === MiniSearch.wildcard) {
            return this.executeWildcardQuery(searchOptions);
        }
        if (typeof query !== 'string') {
            const options = { ...searchOptions, ...query, queries: undefined };
            const results = query.queries.map((subquery) => this.executeQuery(subquery, options));
            return this.combineResults(results, options.combineWith);
        }
        const { tokenize, processTerm, searchOptions: globalSearchOptions } = this._options;
        const options = { tokenize, processTerm, ...globalSearchOptions, ...searchOptions };
        const { tokenize: searchTokenize, processTerm: searchProcessTerm } = options;
        const terms = searchTokenize(query)
            .flatMap((term) => searchProcessTerm(term))
            .filter((term) => !!term);
        const queries = terms.map(termToQuerySpec(options));
        const results = queries.map(query => this.executeQuerySpec(query, options));
        return this.combineResults(results, options.combineWith);
    }
    /**
     * @ignore
     */
    executeQuerySpec(query, searchOptions) {
        const options = { ...this._options.searchOptions, ...searchOptions };
        const boosts = (options.fields || this._options.fields).reduce((boosts, field) => ({ ...boosts, [field]: getOwnProperty(options.boost, field) || 1 }), {});
        const { boostDocument, weights, maxFuzzy, bm25: bm25params } = options;
        const { fuzzy: fuzzyWeight, prefix: prefixWeight } = { ...defaultSearchOptions.weights, ...weights };
        const data = this._index.get(query.term);
        const results = this.termResults(query.term, query.term, 1, query.termBoost, data, boosts, boostDocument, bm25params);
        let prefixMatches;
        let fuzzyMatches;
        if (query.prefix) {
            prefixMatches = this._index.atPrefix(query.term);
        }
        if (query.fuzzy) {
            const fuzzy = (query.fuzzy === true) ? 0.2 : query.fuzzy;
            const maxDistance = fuzzy < 1 ? Math.min(maxFuzzy, Math.round(query.term.length * fuzzy)) : fuzzy;
            if (maxDistance)
                fuzzyMatches = this._index.fuzzyGet(query.term, maxDistance);
        }
        if (prefixMatches) {
            for (const [term, data] of prefixMatches) {
                const distance = term.length - query.term.length;
                if (!distance) {
                    continue;
                } // Skip exact match.
                // Delete the term from fuzzy results (if present) if it is also a
                // prefix result. This entry will always be scored as a prefix result.
                fuzzyMatches === null || fuzzyMatches === void 0 ? void 0 : fuzzyMatches.delete(term);
                // Weight gradually approaches 0 as distance goes to infinity, with the
                // weight for the hypothetical distance 0 being equal to prefixWeight.
                // The rate of change is much lower than that of fuzzy matches to
                // account for the fact that prefix matches stay more relevant than
                // fuzzy matches for longer distances.
                const weight = prefixWeight * term.length / (term.length + 0.3 * distance);
                this.termResults(query.term, term, weight, query.termBoost, data, boosts, boostDocument, bm25params, results);
            }
        }
        if (fuzzyMatches) {
            for (const term of fuzzyMatches.keys()) {
                const [data, distance] = fuzzyMatches.get(term);
                if (!distance) {
                    continue;
                } // Skip exact match.
                // Weight gradually approaches 0 as distance goes to infinity, with the
                // weight for the hypothetical distance 0 being equal to fuzzyWeight.
                const weight = fuzzyWeight * term.length / (term.length + distance);
                this.termResults(query.term, term, weight, query.termBoost, data, boosts, boostDocument, bm25params, results);
            }
        }
        return results;
    }
    /**
     * @ignore
     */
    executeWildcardQuery(searchOptions) {
        const results = new Map();
        const options = { ...this._options.searchOptions, ...searchOptions };
        for (const [shortId, id] of this._documentIds) {
            const score = options.boostDocument ? options.boostDocument(id, '', this._storedFields.get(shortId)) : 1;
            results.set(shortId, {
                score,
                terms: [],
                match: {}
            });
        }
        return results;
    }
    /**
     * @ignore
     */
    combineResults(results, combineWith = OR) {
        if (results.length === 0) {
            return new Map();
        }
        const operator = combineWith.toLowerCase();
        const combinator = combinators[operator];
        if (!combinator) {
            throw new Error(`Invalid combination operator: ${combineWith}`);
        }
        return results.reduce(combinator) || new Map();
    }
    /**
     * Allows serialization of the index to JSON, to possibly store it and later
     * deserialize it with {@link MiniSearch.loadJSON}.
     *
     * Normally one does not directly call this method, but rather call the
     * standard JavaScript `JSON.stringify()` passing the {@link MiniSearch}
     * instance, and JavaScript will internally call this method. Upon
     * deserialization, one must pass to {@link MiniSearch.loadJSON} the same
     * options used to create the original instance that was serialized.
     *
     * ### Usage:
     *
     * ```javascript
     * // Serialize the index:
     * let miniSearch = new MiniSearch({ fields: ['title', 'text'] })
     * miniSearch.addAll(documents)
     * const json = JSON.stringify(miniSearch)
     *
     * // Later, to deserialize it:
     * miniSearch = MiniSearch.loadJSON(json, { fields: ['title', 'text'] })
     * ```
     *
     * @return A plain-object serializable representation of the search index.
     */
    toJSON() {
        const index = [];
        for (const [term, fieldIndex] of this._index) {
            const data = {};
            for (const [fieldId, freqs] of fieldIndex) {
                data[fieldId] = Object.fromEntries(freqs);
            }
            index.push([term, data]);
        }
        return {
            documentCount: this._documentCount,
            nextId: this._nextId,
            documentIds: Object.fromEntries(this._documentIds),
            fieldIds: this._fieldIds,
            fieldLength: Object.fromEntries(this._fieldLength),
            averageFieldLength: this._avgFieldLength,
            storedFields: Object.fromEntries(this._storedFields),
            dirtCount: this._dirtCount,
            index,
            serializationVersion: 2
        };
    }
    /**
     * @ignore
     */
    termResults(sourceTerm, derivedTerm, termWeight, termBoost, fieldTermData, fieldBoosts, boostDocumentFn, bm25params, results = new Map()) {
        if (fieldTermData == null)
            return results;
        for (const field of Object.keys(fieldBoosts)) {
            const fieldBoost = fieldBoosts[field];
            const fieldId = this._fieldIds[field];
            const fieldTermFreqs = fieldTermData.get(fieldId);
            if (fieldTermFreqs == null)
                continue;
            let matchingFields = fieldTermFreqs.size;
            const avgFieldLength = this._avgFieldLength[fieldId];
            for (const docId of fieldTermFreqs.keys()) {
                if (!this._documentIds.has(docId)) {
                    this.removeTerm(fieldId, docId, derivedTerm);
                    matchingFields -= 1;
                    continue;
                }
                const docBoost = boostDocumentFn ? boostDocumentFn(this._documentIds.get(docId), derivedTerm, this._storedFields.get(docId)) : 1;
                if (!docBoost)
                    continue;
                const termFreq = fieldTermFreqs.get(docId);
                const fieldLength = this._fieldLength.get(docId)[fieldId];
                // NOTE: The total number of fields is set to the number of documents
                // `this._documentCount`. It could also make sense to use the number of
                // documents where the current field is non-blank as a normalization
                // factor. This will make a difference in scoring if the field is rarely
                // present. This is currently not supported, and may require further
                // analysis to see if it is a valid use case.
                const rawScore = calcBM25Score(termFreq, matchingFields, this._documentCount, fieldLength, avgFieldLength, bm25params);
                const weightedScore = termWeight * termBoost * fieldBoost * docBoost * rawScore;
                const result = results.get(docId);
                if (result) {
                    result.score += weightedScore;
                    assignUniqueTerm(result.terms, sourceTerm);
                    const match = getOwnProperty(result.match, derivedTerm);
                    if (match) {
                        match.push(field);
                    }
                    else {
                        result.match[derivedTerm] = [field];
                    }
                }
                else {
                    results.set(docId, {
                        score: weightedScore,
                        terms: [sourceTerm],
                        match: { [derivedTerm]: [field] }
                    });
                }
            }
        }
        return results;
    }
    /**
     * @ignore
     */
    addTerm(fieldId, documentId, term) {
        const indexData = this._index.fetch(term, createMap);
        let fieldIndex = indexData.get(fieldId);
        if (fieldIndex == null) {
            fieldIndex = new Map();
            fieldIndex.set(documentId, 1);
            indexData.set(fieldId, fieldIndex);
        }
        else {
            const docs = fieldIndex.get(documentId);
            fieldIndex.set(documentId, (docs || 0) + 1);
        }
    }
    /**
     * @ignore
     */
    removeTerm(fieldId, documentId, term) {
        if (!this._index.has(term)) {
            this.warnDocumentChanged(documentId, fieldId, term);
            return;
        }
        const indexData = this._index.fetch(term, createMap);
        const fieldIndex = indexData.get(fieldId);
        if (fieldIndex == null || fieldIndex.get(documentId) == null) {
            this.warnDocumentChanged(documentId, fieldId, term);
        }
        else if (fieldIndex.get(documentId) <= 1) {
            if (fieldIndex.size <= 1) {
                indexData.delete(fieldId);
            }
            else {
                fieldIndex.delete(documentId);
            }
        }
        else {
            fieldIndex.set(documentId, fieldIndex.get(documentId) - 1);
        }
        if (this._index.get(term).size === 0) {
            this._index.delete(term);
        }
    }
    /**
     * @ignore
     */
    warnDocumentChanged(shortDocumentId, fieldId, term) {
        for (const fieldName of Object.keys(this._fieldIds)) {
            if (this._fieldIds[fieldName] === fieldId) {
                this._options.logger('warn', `MiniSearch: document with ID ${this._documentIds.get(shortDocumentId)} has changed before removal: term "${term}" was not present in field "${fieldName}". Removing a document after it has changed can corrupt the index!`, 'version_conflict');
                return;
            }
        }
    }
    /**
     * @ignore
     */
    addDocumentId(documentId) {
        const shortDocumentId = this._nextId;
        this._idToShortId.set(documentId, shortDocumentId);
        this._documentIds.set(shortDocumentId, documentId);
        this._documentCount += 1;
        this._nextId += 1;
        return shortDocumentId;
    }
    /**
     * @ignore
     */
    addFields(fields) {
        for (let i = 0; i < fields.length; i++) {
            this._fieldIds[fields[i]] = i;
        }
    }
    /**
     * @ignore
     */
    addFieldLength(documentId, fieldId, count, length) {
        let fieldLengths = this._fieldLength.get(documentId);
        if (fieldLengths == null)
            this._fieldLength.set(documentId, fieldLengths = []);
        fieldLengths[fieldId] = length;
        const averageFieldLength = this._avgFieldLength[fieldId] || 0;
        const totalFieldLength = (averageFieldLength * count) + length;
        this._avgFieldLength[fieldId] = totalFieldLength / (count + 1);
    }
    /**
     * @ignore
     */
    removeFieldLength(documentId, fieldId, count, length) {
        if (count === 1) {
            this._avgFieldLength[fieldId] = 0;
            return;
        }
        const totalFieldLength = (this._avgFieldLength[fieldId] * count) - length;
        this._avgFieldLength[fieldId] = totalFieldLength / (count - 1);
    }
    /**
     * @ignore
     */
    saveStoredFields(documentId, doc) {
        const { storeFields, extractField } = this._options;
        if (storeFields == null || storeFields.length === 0) {
            return;
        }
        let documentFields = this._storedFields.get(documentId);
        if (documentFields == null)
            this._storedFields.set(documentId, documentFields = {});
        for (const fieldName of storeFields) {
            const fieldValue = extractField(doc, fieldName);
            if (fieldValue !== undefined)
                documentFields[fieldName] = fieldValue;
        }
    }
}
/**
 * The special wildcard symbol that can be passed to {@link MiniSearch#search}
 * to match all documents
 */
MiniSearch.wildcard = Symbol('*');
const getOwnProperty = (object, property) => Object.prototype.hasOwnProperty.call(object, property) ? object[property] : undefined;
const combinators = {
    [OR]: (a, b) => {
        for (const docId of b.keys()) {
            const existing = a.get(docId);
            if (existing == null) {
                a.set(docId, b.get(docId));
            }
            else {
                const { score, terms, match } = b.get(docId);
                existing.score = existing.score + score;
                existing.match = Object.assign(existing.match, match);
                assignUniqueTerms(existing.terms, terms);
            }
        }
        return a;
    },
    [AND]: (a, b) => {
        const combined = new Map();
        for (const docId of b.keys()) {
            const existing = a.get(docId);
            if (existing == null)
                continue;
            const { score, terms, match } = b.get(docId);
            assignUniqueTerms(existing.terms, terms);
            combined.set(docId, {
                score: existing.score + score,
                terms: existing.terms,
                match: Object.assign(existing.match, match)
            });
        }
        return combined;
    },
    [AND_NOT]: (a, b) => {
        for (const docId of b.keys())
            a.delete(docId);
        return a;
    }
};
const defaultBM25params = { k: 1.2, b: 0.7, d: 0.5 };
const calcBM25Score = (termFreq, matchingCount, totalCount, fieldLength, avgFieldLength, bm25params) => {
    const { k, b, d } = bm25params;
    const invDocFreq = Math.log(1 + (totalCount - matchingCount + 0.5) / (matchingCount + 0.5));
    return invDocFreq * (d + termFreq * (k + 1) / (termFreq + k * (1 - b + b * fieldLength / avgFieldLength)));
};
const termToQuerySpec = (options) => (term, i, terms) => {
    const fuzzy = (typeof options.fuzzy === 'function')
        ? options.fuzzy(term, i, terms)
        : (options.fuzzy || false);
    const prefix = (typeof options.prefix === 'function')
        ? options.prefix(term, i, terms)
        : (options.prefix === true);
    const termBoost = (typeof options.boostTerm === 'function')
        ? options.boostTerm(term, i, terms)
        : 1;
    return { term, fuzzy, prefix, termBoost };
};
const defaultOptions = {
    idField: 'id',
    extractField: (document, fieldName) => document[fieldName],
    stringifyField: (fieldValue, fieldName) => fieldValue.toString(),
    tokenize: (text) => text.split(SPACE_OR_PUNCTUATION),
    processTerm: (term) => term.toLowerCase(),
    fields: undefined,
    searchOptions: undefined,
    storeFields: [],
    logger: (level, message) => {
        if (typeof (console === null || console === void 0 ? void 0 : console[level]) === 'function')
            console[level](message);
    },
    autoVacuum: true
};
const defaultSearchOptions = {
    combineWith: OR,
    prefix: false,
    fuzzy: false,
    maxFuzzy: 6,
    boost: {},
    weights: { fuzzy: 0.45, prefix: 0.375 },
    bm25: defaultBM25params
};
const defaultAutoSuggestOptions = {
    combineWith: AND,
    prefix: (term, i, terms) => i === terms.length - 1
};
const defaultVacuumOptions = { batchSize: 1000, batchWait: 10 };
const defaultVacuumConditions = { minDirtFactor: 0.1, minDirtCount: 20 };
const defaultAutoVacuumOptions = { ...defaultVacuumOptions, ...defaultVacuumConditions };
const assignUniqueTerm = (target, term) => {
    // Avoid adding duplicate terms.
    if (!target.includes(term))
        target.push(term);
};
const assignUniqueTerms = (target, source) => {
    for (const term of source) {
        // Avoid adding duplicate terms.
        if (!target.includes(term))
            target.push(term);
    }
};
const byScore = ({ score: a }, { score: b }) => b - a;
const createMap = () => new Map();
const objectToNumericMap = (object) => {
    const map = new Map();
    for (const key of Object.keys(object)) {
        map.set(parseInt(key, 10), object[key]);
    }
    return map;
};
const objectToNumericMapAsync = async (object) => {
    const map = new Map();
    let count = 0;
    for (const key of Object.keys(object)) {
        map.set(parseInt(key, 10), object[key]);
        if (++count % 1000 === 0) {
            await wait(0);
        }
    }
    return map;
};
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
// This regular expression matches any Unicode space, newline, or punctuation
// character
const SPACE_OR_PUNCTUATION = /[\n\r\p{Z}\p{P}]+/u;


return MiniSearch})();
// Apache-2.0 · Mozilla Readability 0.6.0
const Reader23=(()=>{
/*
 * Copyright (c) 2010 Arc90 Inc
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

/*
 * This code is heavily based on Arc90's readability.js (1.7.1) script
 * available at: http://code.google.com/p/arc90labs-readability
 */

/**
 * Public constructor.
 * @param {HTMLDocument} doc     The document to parse.
 * @param {Object}       options The options object.
 */
function Readability(doc, options) {
  // In some older versions, people passed a URI as the first argument. Cope:
  if (options && options.documentElement) {
    doc = options;
    options = arguments[2];
  } else if (!doc || !doc.documentElement) {
    throw new Error(
      "First argument to Readability constructor should be a document object."
    );
  }
  options = options || {};

  this._doc = doc;
  this._docJSDOMParser = this._doc.firstChild.__JSDOMParser__;
  this._articleTitle = null;
  this._articleByline = null;
  this._articleDir = null;
  this._articleSiteName = null;
  this._attempts = [];
  this._metadata = {};

  // Configurable options
  this._debug = !!options.debug;
  this._maxElemsToParse =
    options.maxElemsToParse || this.DEFAULT_MAX_ELEMS_TO_PARSE;
  this._nbTopCandidates =
    options.nbTopCandidates || this.DEFAULT_N_TOP_CANDIDATES;
  this._charThreshold = options.charThreshold || this.DEFAULT_CHAR_THRESHOLD;
  this._classesToPreserve = this.CLASSES_TO_PRESERVE.concat(
    options.classesToPreserve || []
  );
  this._keepClasses = !!options.keepClasses;
  this._serializer =
    options.serializer ||
    function (el) {
      return el.innerHTML;
    };
  this._disableJSONLD = !!options.disableJSONLD;
  this._allowedVideoRegex = options.allowedVideoRegex || this.REGEXPS.videos;
  this._linkDensityModifier = options.linkDensityModifier || 0;

  // Start with all flags set
  this._flags =
    this.FLAG_STRIP_UNLIKELYS |
    this.FLAG_WEIGHT_CLASSES |
    this.FLAG_CLEAN_CONDITIONALLY;

  // Control whether log messages are sent to the console
  if (this._debug) {
    let logNode = function (node) {
      if (node.nodeType == node.TEXT_NODE) {
        return `${node.nodeName} ("${node.textContent}")`;
      }
      let attrPairs = Array.from(node.attributes || [], function (attr) {
        return `${attr.name}="${attr.value}"`;
      }).join(" ");
      return `<${node.localName} ${attrPairs}>`;
    };
    this.log = function () {
      if (typeof console !== "undefined") {
        let args = Array.from(arguments, arg => {
          if (arg && arg.nodeType == this.ELEMENT_NODE) {
            return logNode(arg);
          }
          return arg;
        });
        args.unshift("Reader: (Readability)");
        // eslint-disable-next-line no-console
        console.log(...args);
      } else if (typeof dump !== "undefined") {
        /* global dump */
        var msg = Array.prototype.map
          .call(arguments, function (x) {
            return x && x.nodeName ? logNode(x) : x;
          })
          .join(" ");
        dump("Reader: (Readability) " + msg + "\n");
      }
    };
  } else {
    this.log = function () {};
  }
}

Readability.prototype = {
  FLAG_STRIP_UNLIKELYS: 0x1,
  FLAG_WEIGHT_CLASSES: 0x2,
  FLAG_CLEAN_CONDITIONALLY: 0x4,

  // https://developer.mozilla.org/en-US/docs/Web/API/Node/nodeType
  ELEMENT_NODE: 1,
  TEXT_NODE: 3,

  // Max number of nodes supported by this parser. Default: 0 (no limit)
  DEFAULT_MAX_ELEMS_TO_PARSE: 0,

  // The number of top candidates to consider when analysing how
  // tight the competition is among candidates.
  DEFAULT_N_TOP_CANDIDATES: 5,

  // Element tags to score by default.
  DEFAULT_TAGS_TO_SCORE: "section,h2,h3,h4,h5,h6,p,td,pre"
    .toUpperCase()
    .split(","),

  // The default number of chars an article must have in order to return a result
  DEFAULT_CHAR_THRESHOLD: 500,

  // All of the regular expressions in use within readability.
  // Defined up here so we don't instantiate them repeatedly in loops.
  REGEXPS: {
    // NOTE: These two regular expressions are duplicated in
    // Readability-readerable.js. Please keep both copies in sync.
    unlikelyCandidates:
      /-ad-|ai2html|banner|breadcrumbs|combx|comment|community|cover-wrap|disqus|extra|footer|gdpr|header|legends|menu|related|remark|replies|rss|shoutbox|sidebar|skyscraper|social|sponsor|supplemental|ad-break|agegate|pagination|pager|popup|yom-remote/i,
    okMaybeItsACandidate: /and|article|body|column|content|main|shadow/i,

    positive:
      /article|body|content|entry|hentry|h-entry|main|page|pagination|post|text|blog|story/i,
    negative:
      /-ad-|hidden|^hid$| hid$| hid |^hid |banner|combx|comment|com-|contact|footer|gdpr|masthead|media|meta|outbrain|promo|related|scroll|share|shoutbox|sidebar|skyscraper|sponsor|shopping|tags|widget/i,
    extraneous:
      /print|archive|comment|discuss|e[\-]?mail|share|reply|all|login|sign|single|utility/i,
    byline: /byline|author|dateline|writtenby|p-author/i,
    replaceFonts: /<(\/?)font[^>]*>/gi,
    normalize: /\s{2,}/g,
    videos:
      /\/\/(www\.)?((dailymotion|youtube|youtube-nocookie|player\.vimeo|v\.qq)\.com|(archive|upload\.wikimedia)\.org|player\.twitch\.tv)/i,
    shareElements: /(\b|_)(share|sharedaddy)(\b|_)/i,
    nextLink: /(next|weiter|continue|>([^\|]|$)|»([^\|]|$))/i,
    prevLink: /(prev|earl|old|new|<|«)/i,
    tokenize: /\W+/g,
    whitespace: /^\s*$/,
    hasContent: /\S$/,
    hashUrl: /^#.+/,
    srcsetUrl: /(\S+)(\s+[\d.]+[xw])?(\s*(?:,|$))/g,
    b64DataUrl: /^data:\s*([^\s;,]+)\s*;\s*base64\s*,/i,
    // Commas as used in Latin, Sindhi, Chinese and various other scripts.
    // see: https://en.wikipedia.org/wiki/Comma#Comma_variants
    commas: /\u002C|\u060C|\uFE50|\uFE10|\uFE11|\u2E41|\u2E34|\u2E32|\uFF0C/g,
    // See: https://schema.org/Article
    jsonLdArticleTypes:
      /^Article|AdvertiserContentArticle|NewsArticle|AnalysisNewsArticle|AskPublicNewsArticle|BackgroundNewsArticle|OpinionNewsArticle|ReportageNewsArticle|ReviewNewsArticle|Report|SatiricalArticle|ScholarlyArticle|MedicalScholarlyArticle|SocialMediaPosting|BlogPosting|LiveBlogPosting|DiscussionForumPosting|TechArticle|APIReference$/,
    // used to see if a node's content matches words commonly used for ad blocks or loading indicators
    adWords:
      /^(ad(vertising|vertisement)?|pub(licité)?|werb(ung)?|广告|Реклама|Anuncio)$/iu,
    loadingWords:
      /^((loading|正在加载|Загрузка|chargement|cargando)(…|\.\.\.)?)$/iu,
  },

  UNLIKELY_ROLES: [
    "menu",
    "menubar",
    "complementary",
    "navigation",
    "alert",
    "alertdialog",
    "dialog",
  ],

  DIV_TO_P_ELEMS: new Set([
    "BLOCKQUOTE",
    "DL",
    "DIV",
    "IMG",
    "OL",
    "P",
    "PRE",
    "TABLE",
    "UL",
  ]),

  ALTER_TO_DIV_EXCEPTIONS: ["DIV", "ARTICLE", "SECTION", "P", "OL", "UL"],

  PRESENTATIONAL_ATTRIBUTES: [
    "align",
    "background",
    "bgcolor",
    "border",
    "cellpadding",
    "cellspacing",
    "frame",
    "hspace",
    "rules",
    "style",
    "valign",
    "vspace",
  ],

  DEPRECATED_SIZE_ATTRIBUTE_ELEMS: ["TABLE", "TH", "TD", "HR", "PRE"],

  // The commented out elements qualify as phrasing content but tend to be
  // removed by readability when put into paragraphs, so we ignore them here.
  PHRASING_ELEMS: [
    // "CANVAS", "IFRAME", "SVG", "VIDEO",
    "ABBR",
    "AUDIO",
    "B",
    "BDO",
    "BR",
    "BUTTON",
    "CITE",
    "CODE",
    "DATA",
    "DATALIST",
    "DFN",
    "EM",
    "EMBED",
    "I",
    "IMG",
    "INPUT",
    "KBD",
    "LABEL",
    "MARK",
    "MATH",
    "METER",
    "NOSCRIPT",
    "OBJECT",
    "OUTPUT",
    "PROGRESS",
    "Q",
    "RUBY",
    "SAMP",
    "SCRIPT",
    "SELECT",
    "SMALL",
    "SPAN",
    "STRONG",
    "SUB",
    "SUP",
    "TEXTAREA",
    "TIME",
    "VAR",
    "WBR",
  ],

  // These are the classes that readability sets itself.
  CLASSES_TO_PRESERVE: ["page"],

  // These are the list of HTML entities that need to be escaped.
  HTML_ESCAPE_MAP: {
    lt: "<",
    gt: ">",
    amp: "&",
    quot: '"',
    apos: "'",
  },

  /**
   * Run any post-process modifications to article content as necessary.
   *
   * @param Element
   * @return void
   **/
  _postProcessContent(articleContent) {
    // Readability cannot open relative uris so we convert them to absolute uris.
    this._fixRelativeUris(articleContent);

    this._simplifyNestedElements(articleContent);

    if (!this._keepClasses) {
      // Remove classes.
      this._cleanClasses(articleContent);
    }
  },

  /**
   * Iterates over a NodeList, calls `filterFn` for each node and removes node
   * if function returned `true`.
   *
   * If function is not passed, removes all the nodes in node list.
   *
   * @param NodeList nodeList The nodes to operate on
   * @param Function filterFn the function to use as a filter
   * @return void
   */
  _removeNodes(nodeList, filterFn) {
    // Avoid ever operating on live node lists.
    if (this._docJSDOMParser && nodeList._isLiveNodeList) {
      throw new Error("Do not pass live node lists to _removeNodes");
    }
    for (var i = nodeList.length - 1; i >= 0; i--) {
      var node = nodeList[i];
      var parentNode = node.parentNode;
      if (parentNode) {
        if (!filterFn || filterFn.call(this, node, i, nodeList)) {
          parentNode.removeChild(node);
        }
      }
    }
  },

  /**
   * Iterates over a NodeList, and calls _setNodeTag for each node.
   *
   * @param NodeList nodeList The nodes to operate on
   * @param String newTagName the new tag name to use
   * @return void
   */
  _replaceNodeTags(nodeList, newTagName) {
    // Avoid ever operating on live node lists.
    if (this._docJSDOMParser && nodeList._isLiveNodeList) {
      throw new Error("Do not pass live node lists to _replaceNodeTags");
    }
    for (const node of nodeList) {
      this._setNodeTag(node, newTagName);
    }
  },

  /**
   * Iterate over a NodeList, which doesn't natively fully implement the Array
   * interface.
   *
   * For convenience, the current object context is applied to the provided
   * iterate function.
   *
   * @param  NodeList nodeList The NodeList.
   * @param  Function fn       The iterate function.
   * @return void
   */
  _forEachNode(nodeList, fn) {
    Array.prototype.forEach.call(nodeList, fn, this);
  },

  /**
   * Iterate over a NodeList, and return the first node that passes
   * the supplied test function
   *
   * For convenience, the current object context is applied to the provided
   * test function.
   *
   * @param  NodeList nodeList The NodeList.
   * @param  Function fn       The test function.
   * @return void
   */
  _findNode(nodeList, fn) {
    return Array.prototype.find.call(nodeList, fn, this);
  },

  /**
   * Iterate over a NodeList, return true if any of the provided iterate
   * function calls returns true, false otherwise.
   *
   * For convenience, the current object context is applied to the
   * provided iterate function.
   *
   * @param  NodeList nodeList The NodeList.
   * @param  Function fn       The iterate function.
   * @return Boolean
   */
  _someNode(nodeList, fn) {
    return Array.prototype.some.call(nodeList, fn, this);
  },

  /**
   * Iterate over a NodeList, return true if all of the provided iterate
   * function calls return true, false otherwise.
   *
   * For convenience, the current object context is applied to the
   * provided iterate function.
   *
   * @param  NodeList nodeList The NodeList.
   * @param  Function fn       The iterate function.
   * @return Boolean
   */
  _everyNode(nodeList, fn) {
    return Array.prototype.every.call(nodeList, fn, this);
  },

  _getAllNodesWithTag(node, tagNames) {
    if (node.querySelectorAll) {
      return node.querySelectorAll(tagNames.join(","));
    }
    return [].concat.apply(
      [],
      tagNames.map(function (tag) {
        var collection = node.getElementsByTagName(tag);
        return Array.isArray(collection) ? collection : Array.from(collection);
      })
    );
  },

  /**
   * Removes the class="" attribute from every element in the given
   * subtree, except those that match CLASSES_TO_PRESERVE and
   * the classesToPreserve array from the options object.
   *
   * @param Element
   * @return void
   */
  _cleanClasses(node) {
    var classesToPreserve = this._classesToPreserve;
    var className = (node.getAttribute("class") || "")
      .split(/\s+/)
      .filter(cls => classesToPreserve.includes(cls))
      .join(" ");

    if (className) {
      node.setAttribute("class", className);
    } else {
      node.removeAttribute("class");
    }

    for (node = node.firstElementChild; node; node = node.nextElementSibling) {
      this._cleanClasses(node);
    }
  },

  /**
   * Tests whether a string is a URL or not.
   *
   * @param {string} str The string to test
   * @return {boolean} true if str is a URL, false if not
   */
  _isUrl(str) {
    try {
      new URL(str);
      return true;
    } catch {
      return false;
    }
  },
  /**
   * Converts each <a> and <img> uri in the given element to an absolute URI,
   * ignoring #ref URIs.
   *
   * @param Element
   * @return void
   */
  _fixRelativeUris(articleContent) {
    var baseURI = this._doc.baseURI;
    var documentURI = this._doc.documentURI;
    function toAbsoluteURI(uri) {
      // Leave hash links alone if the base URI matches the document URI:
      if (baseURI == documentURI && uri.charAt(0) == "#") {
        return uri;
      }

      // Otherwise, resolve against base URI:
      try {
        return new URL(uri, baseURI).href;
      } catch (ex) {
        // Something went wrong, just return the original:
      }
      return uri;
    }

    var links = this._getAllNodesWithTag(articleContent, ["a"]);
    this._forEachNode(links, function (link) {
      var href = link.getAttribute("href");
      if (href) {
        // Remove links with javascript: URIs, since
        // they won't work after scripts have been removed from the page.
        if (href.indexOf("javascript:") === 0) {
          // if the link only contains simple text content, it can be converted to a text node
          if (
            link.childNodes.length === 1 &&
            link.childNodes[0].nodeType === this.TEXT_NODE
          ) {
            var text = this._doc.createTextNode(link.textContent);
            link.parentNode.replaceChild(text, link);
          } else {
            // if the link has multiple children, they should all be preserved
            var container = this._doc.createElement("span");
            while (link.firstChild) {
              container.appendChild(link.firstChild);
            }
            link.parentNode.replaceChild(container, link);
          }
        } else {
          link.setAttribute("href", toAbsoluteURI(href));
        }
      }
    });

    var medias = this._getAllNodesWithTag(articleContent, [
      "img",
      "picture",
      "figure",
      "video",
      "audio",
      "source",
    ]);

    this._forEachNode(medias, function (media) {
      var src = media.getAttribute("src");
      var poster = media.getAttribute("poster");
      var srcset = media.getAttribute("srcset");

      if (src) {
        media.setAttribute("src", toAbsoluteURI(src));
      }

      if (poster) {
        media.setAttribute("poster", toAbsoluteURI(poster));
      }

      if (srcset) {
        var newSrcset = srcset.replace(
          this.REGEXPS.srcsetUrl,
          function (_, p1, p2, p3) {
            return toAbsoluteURI(p1) + (p2 || "") + p3;
          }
        );

        media.setAttribute("srcset", newSrcset);
      }
    });
  },

  _simplifyNestedElements(articleContent) {
    var node = articleContent;

    while (node) {
      if (
        node.parentNode &&
        ["DIV", "SECTION"].includes(node.tagName) &&
        !(node.id && node.id.startsWith("readability"))
      ) {
        if (this._isElementWithoutContent(node)) {
          node = this._removeAndGetNext(node);
          continue;
        } else if (
          this._hasSingleTagInsideElement(node, "DIV") ||
          this._hasSingleTagInsideElement(node, "SECTION")
        ) {
          var child = node.children[0];
          for (var i = 0; i < node.attributes.length; i++) {
            child.setAttributeNode(node.attributes[i].cloneNode());
          }
          node.parentNode.replaceChild(child, node);
          node = child;
          continue;
        }
      }

      node = this._getNextNode(node);
    }
  },

  /**
   * Get the article title as an H1.
   *
   * @return string
   **/
  _getArticleTitle() {
    var doc = this._doc;
    var curTitle = "";
    var origTitle = "";

    try {
      curTitle = origTitle = doc.title.trim();

      // If they had an element with id "title" in their HTML
      if (typeof curTitle !== "string") {
        curTitle = origTitle = this._getInnerText(
          doc.getElementsByTagName("title")[0]
        );
      }
    } catch (e) {
      /* ignore exceptions setting the title. */
    }

    var titleHadHierarchicalSeparators = false;
    function wordCount(str) {
      return str.split(/\s+/).length;
    }

    // If there's a separator in the title, first remove the final part
    if (/ [\|\-\\\/>»] /.test(curTitle)) {
      titleHadHierarchicalSeparators = / [\\\/>»] /.test(curTitle);
      let allSeparators = Array.from(origTitle.matchAll(/ [\|\-\\\/>»] /gi));
      curTitle = origTitle.substring(0, allSeparators.pop().index);

      // If the resulting title is too short, remove the first part instead:
      if (wordCount(curTitle) < 3) {
        curTitle = origTitle.replace(/^[^\|\-\\\/>»]*[\|\-\\\/>»]/gi, "");
      }
    } else if (curTitle.includes(": ")) {
      // Check if we have an heading containing this exact string, so we
      // could assume it's the full title.
      var headings = this._getAllNodesWithTag(doc, ["h1", "h2"]);
      var trimmedTitle = curTitle.trim();
      var match = this._someNode(headings, function (heading) {
        return heading.textContent.trim() === trimmedTitle;
      });

      // If we don't, let's extract the title out of the original title string.
      if (!match) {
        curTitle = origTitle.substring(origTitle.lastIndexOf(":") + 1);

        // If the title is now too short, try the first colon instead:
        if (wordCount(curTitle) < 3) {
          curTitle = origTitle.substring(origTitle.indexOf(":") + 1);
          // But if we have too many words before the colon there's something weird
          // with the titles and the H tags so let's just use the original title instead
        } else if (wordCount(origTitle.substr(0, origTitle.indexOf(":"))) > 5) {
          curTitle = origTitle;
        }
      }
    } else if (curTitle.length > 150 || curTitle.length < 15) {
      var hOnes = doc.getElementsByTagName("h1");

      if (hOnes.length === 1) {
        curTitle = this._getInnerText(hOnes[0]);
      }
    }

    curTitle = curTitle.trim().replace(this.REGEXPS.normalize, " ");
    // If we now have 4 words or fewer as our title, and either no
    // 'hierarchical' separators (\, /, > or ») were found in the original
    // title or we decreased the number of words by more than 1 word, use
    // the original title.
    var curTitleWordCount = wordCount(curTitle);
    if (
      curTitleWordCount <= 4 &&
      (!titleHadHierarchicalSeparators ||
        curTitleWordCount !=
          wordCount(origTitle.replace(/[\|\-\\\/>»]+/g, "")) - 1)
    ) {
      curTitle = origTitle;
    }

    return curTitle;
  },

  /**
   * Prepare the HTML document for readability to scrape it.
   * This includes things like stripping javascript, CSS, and handling terrible markup.
   *
   * @return void
   **/
  _prepDocument() {
    var doc = this._doc;

    // Remove all style tags in head
    this._removeNodes(this._getAllNodesWithTag(doc, ["style"]));

    if (doc.body) {
      this._replaceBrs(doc.body);
    }

    this._replaceNodeTags(this._getAllNodesWithTag(doc, ["font"]), "SPAN");
  },

  /**
   * Finds the next node, starting from the given node, and ignoring
   * whitespace in between. If the given node is an element, the same node is
   * returned.
   */
  _nextNode(node) {
    var next = node;
    while (
      next &&
      next.nodeType != this.ELEMENT_NODE &&
      this.REGEXPS.whitespace.test(next.textContent)
    ) {
      next = next.nextSibling;
    }
    return next;
  },

  /**
   * Replaces 2 or more successive <br> elements with a single <p>.
   * Whitespace between <br> elements are ignored. For example:
   *   <div>foo<br>bar<br> <br><br>abc</div>
   * will become:
   *   <div>foo<br>bar<p>abc</p></div>
   */
  _replaceBrs(elem) {
    this._forEachNode(this._getAllNodesWithTag(elem, ["br"]), function (br) {
      var next = br.nextSibling;

      // Whether 2 or more <br> elements have been found and replaced with a
      // <p> block.
      var replaced = false;

      // If we find a <br> chain, remove the <br>s until we hit another node
      // or non-whitespace. This leaves behind the first <br> in the chain
      // (which will be replaced with a <p> later).
      while ((next = this._nextNode(next)) && next.tagName == "BR") {
        replaced = true;
        var brSibling = next.nextSibling;
        next.remove();
        next = brSibling;
      }

      // If we removed a <br> chain, replace the remaining <br> with a <p>. Add
      // all sibling nodes as children of the <p> until we hit another <br>
      // chain.
      if (replaced) {
        var p = this._doc.createElement("p");
        br.parentNode.replaceChild(p, br);

        next = p.nextSibling;
        while (next) {
          // If we've hit another <br><br>, we're done adding children to this <p>.
          if (next.tagName == "BR") {
            var nextElem = this._nextNode(next.nextSibling);
            if (nextElem && nextElem.tagName == "BR") {
              break;
            }
          }

          if (!this._isPhrasingContent(next)) {
            break;
          }

          // Otherwise, make this node a child of the new <p>.
          var sibling = next.nextSibling;
          p.appendChild(next);
          next = sibling;
        }

        while (p.lastChild && this._isWhitespace(p.lastChild)) {
          p.lastChild.remove();
        }

        if (p.parentNode.tagName === "P") {
          this._setNodeTag(p.parentNode, "DIV");
        }
      }
    });
  },

  _setNodeTag(node, tag) {
    this.log("_setNodeTag", node, tag);
    if (this._docJSDOMParser) {
      node.localName = tag.toLowerCase();
      node.tagName = tag.toUpperCase();
      return node;
    }

    var replacement = node.ownerDocument.createElement(tag);
    while (node.firstChild) {
      replacement.appendChild(node.firstChild);
    }
    node.parentNode.replaceChild(replacement, node);
    if (node.readability) {
      replacement.readability = node.readability;
    }

    for (var i = 0; i < node.attributes.length; i++) {
      replacement.setAttributeNode(node.attributes[i].cloneNode());
    }
    return replacement;
  },

  /**
   * Prepare the article node for display. Clean out any inline styles,
   * iframes, forms, strip extraneous <p> tags, etc.
   *
   * @param Element
   * @return void
   **/
  _prepArticle(articleContent) {
    this._cleanStyles(articleContent);

    // Check for data tables before we continue, to avoid removing items in
    // those tables, which will often be isolated even though they're
    // visually linked to other content-ful elements (text, images, etc.).
    this._markDataTables(articleContent);

    this._fixLazyImages(articleContent);

    // Clean out junk from the article content
    this._cleanConditionally(articleContent, "form");
    this._cleanConditionally(articleContent, "fieldset");
    this._clean(articleContent, "object");
    this._clean(articleContent, "embed");
    this._clean(articleContent, "footer");
    this._clean(articleContent, "link");
    this._clean(articleContent, "aside");

    // Clean out elements with little content that have "share" in their id/class combinations from final top candidates,
    // which means we don't remove the top candidates even they have "share".

    var shareElementThreshold = this.DEFAULT_CHAR_THRESHOLD;

    this._forEachNode(articleContent.children, function (topCandidate) {
      this._cleanMatchedNodes(topCandidate, function (node, matchString) {
        return (
          this.REGEXPS.shareElements.test(matchString) &&
          node.textContent.length < shareElementThreshold
        );
      });
    });

    this._clean(articleContent, "iframe");
    this._clean(articleContent, "input");
    this._clean(articleContent, "textarea");
    this._clean(articleContent, "select");
    this._clean(articleContent, "button");
    this._cleanHeaders(articleContent);

    // Do these last as the previous stuff may have removed junk
    // that will affect these
    this._cleanConditionally(articleContent, "table");
    this._cleanConditionally(articleContent, "ul");
    this._cleanConditionally(articleContent, "div");

    // replace H1 with H2 as H1 should be only title that is displayed separately
    this._replaceNodeTags(
      this._getAllNodesWithTag(articleContent, ["h1"]),
      "h2"
    );

    // Remove extra paragraphs
    this._removeNodes(
      this._getAllNodesWithTag(articleContent, ["p"]),
      function (paragraph) {
        // At this point, nasty iframes have been removed; only embedded video
        // ones remain.
        var contentElementCount = this._getAllNodesWithTag(paragraph, [
          "img",
          "embed",
          "object",
          "iframe",
        ]).length;
        return (
          contentElementCount === 0 && !this._getInnerText(paragraph, false)
        );
      }
    );

    this._forEachNode(
      this._getAllNodesWithTag(articleContent, ["br"]),
      function (br) {
        var next = this._nextNode(br.nextSibling);
        if (next && next.tagName == "P") {
          br.remove();
        }
      }
    );

    // Remove single-cell tables
    this._forEachNode(
      this._getAllNodesWithTag(articleContent, ["table"]),
      function (table) {
        var tbody = this._hasSingleTagInsideElement(table, "TBODY")
          ? table.firstElementChild
          : table;
        if (this._hasSingleTagInsideElement(tbody, "TR")) {
          var row = tbody.firstElementChild;
          if (this._hasSingleTagInsideElement(row, "TD")) {
            var cell = row.firstElementChild;
            cell = this._setNodeTag(
              cell,
              this._everyNode(cell.childNodes, this._isPhrasingContent)
                ? "P"
                : "DIV"
            );
            table.parentNode.replaceChild(cell, table);
          }
        }
      }
    );
  },

  /**
   * Initialize a node with the readability object. Also checks the
   * className/id for special names to add to its score.
   *
   * @param Element
   * @return void
   **/
  _initializeNode(node) {
    node.readability = { contentScore: 0 };

    switch (node.tagName) {
      case "DIV":
        node.readability.contentScore += 5;
        break;

      case "PRE":
      case "TD":
      case "BLOCKQUOTE":
        node.readability.contentScore += 3;
        break;

      case "ADDRESS":
      case "OL":
      case "UL":
      case "DL":
      case "DD":
      case "DT":
      case "LI":
      case "FORM":
        node.readability.contentScore -= 3;
        break;

      case "H1":
      case "H2":
      case "H3":
      case "H4":
      case "H5":
      case "H6":
      case "TH":
        node.readability.contentScore -= 5;
        break;
    }

    node.readability.contentScore += this._getClassWeight(node);
  },

  _removeAndGetNext(node) {
    var nextNode = this._getNextNode(node, true);
    node.remove();
    return nextNode;
  },

  /**
   * Traverse the DOM from node to node, starting at the node passed in.
   * Pass true for the second parameter to indicate this node itself
   * (and its kids) are going away, and we want the next node over.
   *
   * Calling this in a loop will traverse the DOM depth-first.
   *
   * @param {Element} node
   * @param {boolean} ignoreSelfAndKids
   * @return {Element}
   */
  _getNextNode(node, ignoreSelfAndKids) {
    // First check for kids if those aren't being ignored
    if (!ignoreSelfAndKids && node.firstElementChild) {
      return node.firstElementChild;
    }
    // Then for siblings...
    if (node.nextElementSibling) {
      return node.nextElementSibling;
    }
    // And finally, move up the parent chain *and* find a sibling
    // (because this is depth-first traversal, we will have already
    // seen the parent nodes themselves).
    do {
      node = node.parentNode;
    } while (node && !node.nextElementSibling);
    return node && node.nextElementSibling;
  },

  // compares second text to first one
  // 1 = same text, 0 = completely different text
  // works the way that it splits both texts into words and then finds words that are unique in second text
  // the result is given by the lower length of unique parts
  _textSimilarity(textA, textB) {
    var tokensA = textA
      .toLowerCase()
      .split(this.REGEXPS.tokenize)
      .filter(Boolean);
    var tokensB = textB
      .toLowerCase()
      .split(this.REGEXPS.tokenize)
      .filter(Boolean);
    if (!tokensA.length || !tokensB.length) {
      return 0;
    }
    var uniqTokensB = tokensB.filter(token => !tokensA.includes(token));
    var distanceB = uniqTokensB.join(" ").length / tokensB.join(" ").length;
    return 1 - distanceB;
  },

  /**
   * Checks whether an element node contains a valid byline
   *
   * @param node {Element}
   * @param matchString {string}
   * @return boolean
   */
  _isValidByline(node, matchString) {
    var rel = node.getAttribute("rel");
    var itemprop = node.getAttribute("itemprop");
    var bylineLength = node.textContent.trim().length;

    return (
      (rel === "author" ||
        (itemprop && itemprop.includes("author")) ||
        this.REGEXPS.byline.test(matchString)) &&
      !!bylineLength &&
      bylineLength < 100
    );
  },

  _getNodeAncestors(node, maxDepth) {
    maxDepth = maxDepth || 0;
    var i = 0,
      ancestors = [];
    while (node.parentNode) {
      ancestors.push(node.parentNode);
      if (maxDepth && ++i === maxDepth) {
        break;
      }
      node = node.parentNode;
    }
    return ancestors;
  },

  /***
   * grabArticle - Using a variety of metrics (content score, classname, element types), find the content that is
   *         most likely to be the stuff a user wants to read. Then return it wrapped up in a div.
   *
   * @param page a document to run upon. Needs to be a full document, complete with body.
   * @return Element
   **/
  /* eslint-disable-next-line complexity */
  _grabArticle(page) {
    this.log("**** grabArticle ****");
    var doc = this._doc;
    var isPaging = page !== null;
    page = page ? page : this._doc.body;

    // We can't grab an article if we don't have a page!
    if (!page) {
      this.log("No body found in document. Abort.");
      return null;
    }

    var pageCacheHtml = page.innerHTML;

    while (true) {
      this.log("Starting grabArticle loop");
      var stripUnlikelyCandidates = this._flagIsActive(
        this.FLAG_STRIP_UNLIKELYS
      );

      // First, node prepping. Trash nodes that look cruddy (like ones with the
      // class name "comment", etc), and turn divs into P tags where they have been
      // used inappropriately (as in, where they contain no other block level elements.)
      var elementsToScore = [];
      var node = this._doc.documentElement;

      let shouldRemoveTitleHeader = true;

      while (node) {
        if (node.tagName === "HTML") {
          this._articleLang = node.getAttribute("lang");
        }

        var matchString = node.className + " " + node.id;

        if (!this._isProbablyVisible(node)) {
          this.log("Removing hidden node - " + matchString);
          node = this._removeAndGetNext(node);
          continue;
        }

        // User is not able to see elements applied with both "aria-modal = true" and "role = dialog"
        if (
          node.getAttribute("aria-modal") == "true" &&
          node.getAttribute("role") == "dialog"
        ) {
          node = this._removeAndGetNext(node);
          continue;
        }

        // If we don't have a byline yet check to see if this node is a byline; if it is store the byline and remove the node.
        if (
          !this._articleByline &&
          !this._metadata.byline &&
          this._isValidByline(node, matchString)
        ) {
          // Find child node matching [itemprop="name"] and use that if it exists for a more accurate author name byline
          var endOfSearchMarkerNode = this._getNextNode(node, true);
          var next = this._getNextNode(node);
          var itemPropNameNode = null;
          while (next && next != endOfSearchMarkerNode) {
            var itemprop = next.getAttribute("itemprop");
            if (itemprop && itemprop.includes("name")) {
              itemPropNameNode = next;
              break;
            } else {
              next = this._getNextNode(next);
            }
          }
          this._articleByline = (itemPropNameNode ?? node).textContent.trim();
          node = this._removeAndGetNext(node);
          continue;
        }

        if (shouldRemoveTitleHeader && this._headerDuplicatesTitle(node)) {
          this.log(
            "Removing header: ",
            node.textContent.trim(),
            this._articleTitle.trim()
          );
          shouldRemoveTitleHeader = false;
          node = this._removeAndGetNext(node);
          continue;
        }

        // Remove unlikely candidates
        if (stripUnlikelyCandidates) {
          if (
            this.REGEXPS.unlikelyCandidates.test(matchString) &&
            !this.REGEXPS.okMaybeItsACandidate.test(matchString) &&
            !this._hasAncestorTag(node, "table") &&
            !this._hasAncestorTag(node, "code") &&
            node.tagName !== "BODY" &&
            node.tagName !== "A"
          ) {
            this.log("Removing unlikely candidate - " + matchString);
            node = this._removeAndGetNext(node);
            continue;
          }

          if (this.UNLIKELY_ROLES.includes(node.getAttribute("role"))) {
            this.log(
              "Removing content with role " +
                node.getAttribute("role") +
                " - " +
                matchString
            );
            node = this._removeAndGetNext(node);
            continue;
          }
        }

        // Remove DIV, SECTION, and HEADER nodes without any content(e.g. text, image, video, or iframe).
        if (
          (node.tagName === "DIV" ||
            node.tagName === "SECTION" ||
            node.tagName === "HEADER" ||
            node.tagName === "H1" ||
            node.tagName === "H2" ||
            node.tagName === "H3" ||
            node.tagName === "H4" ||
            node.tagName === "H5" ||
            node.tagName === "H6") &&
          this._isElementWithoutContent(node)
        ) {
          node = this._removeAndGetNext(node);
          continue;
        }

        if (this.DEFAULT_TAGS_TO_SCORE.includes(node.tagName)) {
          elementsToScore.push(node);
        }

        // Turn all divs that don't have children block level elements into p's
        if (node.tagName === "DIV") {
          // Put phrasing content into paragraphs.
          var p = null;
          var childNode = node.firstChild;
          while (childNode) {
            var nextSibling = childNode.nextSibling;
            if (this._isPhrasingContent(childNode)) {
              if (p !== null) {
                p.appendChild(childNode);
              } else if (!this._isWhitespace(childNode)) {
                p = doc.createElement("p");
                node.replaceChild(p, childNode);
                p.appendChild(childNode);
              }
            } else if (p !== null) {
              while (p.lastChild && this._isWhitespace(p.lastChild)) {
                p.lastChild.remove();
              }
              p = null;
            }
            childNode = nextSibling;
          }

          // Sites like http://mobile.slate.com encloses each paragraph with a DIV
          // element. DIVs with only a P element inside and no text content can be
          // safely converted into plain P elements to avoid confusing the scoring
          // algorithm with DIVs with are, in practice, paragraphs.
          if (
            this._hasSingleTagInsideElement(node, "P") &&
            this._getLinkDensity(node) < 0.25
          ) {
            var newNode = node.children[0];
            node.parentNode.replaceChild(newNode, node);
            node = newNode;
            elementsToScore.push(node);
          } else if (!this._hasChildBlockElement(node)) {
            node = this._setNodeTag(node, "P");
            elementsToScore.push(node);
          }
        }
        node = this._getNextNode(node);
      }

      /**
       * Loop through all paragraphs, and assign a score to them based on how content-y they look.
       * Then add their score to their parent node.
       *
       * A score is determined by things like number of commas, class names, etc. Maybe eventually link density.
       **/
      var candidates = [];
      this._forEachNode(elementsToScore, function (elementToScore) {
        if (
          !elementToScore.parentNode ||
          typeof elementToScore.parentNode.tagName === "undefined"
        ) {
          return;
        }

        // If this paragraph is less than 25 characters, don't even count it.
        var innerText = this._getInnerText(elementToScore);
        if (innerText.length < 25) {
          return;
        }

        // Exclude nodes with no ancestor.
        var ancestors = this._getNodeAncestors(elementToScore, 5);
        if (ancestors.length === 0) {
          return;
        }

        var contentScore = 0;

        // Add a point for the paragraph itself as a base.
        contentScore += 1;

        // Add points for any commas within this paragraph.
        contentScore += innerText.split(this.REGEXPS.commas).length;

        // For every 100 characters in this paragraph, add another point. Up to 3 points.
        contentScore += Math.min(Math.floor(innerText.length / 100), 3);

        // Initialize and score ancestors.
        this._forEachNode(ancestors, function (ancestor, level) {
          if (
            !ancestor.tagName ||
            !ancestor.parentNode ||
            typeof ancestor.parentNode.tagName === "undefined"
          ) {
            return;
          }

          if (typeof ancestor.readability === "undefined") {
            this._initializeNode(ancestor);
            candidates.push(ancestor);
          }

          // Node score divider:
          // - parent:             1 (no division)
          // - grandparent:        2
          // - great grandparent+: ancestor level * 3
          if (level === 0) {
            var scoreDivider = 1;
          } else if (level === 1) {
            scoreDivider = 2;
          } else {
            scoreDivider = level * 3;
          }
          ancestor.readability.contentScore += contentScore / scoreDivider;
        });
      });

      // After we've calculated scores, loop through all of the possible
      // candidate nodes we found and find the one with the highest score.
      var topCandidates = [];
      for (var c = 0, cl = candidates.length; c < cl; c += 1) {
        var candidate = candidates[c];

        // Scale the final candidates score based on link density. Good content
        // should have a relatively small link density (5% or less) and be mostly
        // unaffected by this operation.
        var candidateScore =
          candidate.readability.contentScore *
          (1 - this._getLinkDensity(candidate));
        candidate.readability.contentScore = candidateScore;

        this.log("Candidate:", candidate, "with score " + candidateScore);

        for (var t = 0; t < this._nbTopCandidates; t++) {
          var aTopCandidate = topCandidates[t];

          if (
            !aTopCandidate ||
            candidateScore > aTopCandidate.readability.contentScore
          ) {
            topCandidates.splice(t, 0, candidate);
            if (topCandidates.length > this._nbTopCandidates) {
              topCandidates.pop();
            }
            break;
          }
        }
      }

      var topCandidate = topCandidates[0] || null;
      var neededToCreateTopCandidate = false;
      var parentOfTopCandidate;

      // If we still have no top candidate, just use the body as a last resort.
      // We also have to copy the body node so it is something we can modify.
      if (topCandidate === null || topCandidate.tagName === "BODY") {
        // Move all of the page's children into topCandidate
        topCandidate = doc.createElement("DIV");
        neededToCreateTopCandidate = true;
        // Move everything (not just elements, also text nodes etc.) into the container
        // so we even include text directly in the body:
        while (page.firstChild) {
          this.log("Moving child out:", page.firstChild);
          topCandidate.appendChild(page.firstChild);
        }

        page.appendChild(topCandidate);

        this._initializeNode(topCandidate);
      } else if (topCandidate) {
        // Find a better top candidate node if it contains (at least three) nodes which belong to `topCandidates` array
        // and whose scores are quite closed with current `topCandidate` node.
        var alternativeCandidateAncestors = [];
        for (var i = 1; i < topCandidates.length; i++) {
          if (
            topCandidates[i].readability.contentScore /
              topCandidate.readability.contentScore >=
            0.75
          ) {
            alternativeCandidateAncestors.push(
              this._getNodeAncestors(topCandidates[i])
            );
          }
        }
        var MINIMUM_TOPCANDIDATES = 3;
        if (alternativeCandidateAncestors.length >= MINIMUM_TOPCANDIDATES) {
          parentOfTopCandidate = topCandidate.parentNode;
          while (parentOfTopCandidate.tagName !== "BODY") {
            var listsContainingThisAncestor = 0;
            for (
              var ancestorIndex = 0;
              ancestorIndex < alternativeCandidateAncestors.length &&
              listsContainingThisAncestor < MINIMUM_TOPCANDIDATES;
              ancestorIndex++
            ) {
              listsContainingThisAncestor += Number(
                alternativeCandidateAncestors[ancestorIndex].includes(
                  parentOfTopCandidate
                )
              );
            }
            if (listsContainingThisAncestor >= MINIMUM_TOPCANDIDATES) {
              topCandidate = parentOfTopCandidate;
              break;
            }
            parentOfTopCandidate = parentOfTopCandidate.parentNode;
          }
        }
        if (!topCandidate.readability) {
          this._initializeNode(topCandidate);
        }

        // Because of our bonus system, parents of candidates might have scores
        // themselves. They get half of the node. There won't be nodes with higher
        // scores than our topCandidate, but if we see the score going *up* in the first
        // few steps up the tree, that's a decent sign that there might be more content
        // lurking in other places that we want to unify in. The sibling stuff
        // below does some of that - but only if we've looked high enough up the DOM
        // tree.
        parentOfTopCandidate = topCandidate.parentNode;
        var lastScore = topCandidate.readability.contentScore;
        // The scores shouldn't get too low.
        var scoreThreshold = lastScore / 3;
        while (parentOfTopCandidate.tagName !== "BODY") {
          if (!parentOfTopCandidate.readability) {
            parentOfTopCandidate = parentOfTopCandidate.parentNode;
            continue;
          }
          var parentScore = parentOfTopCandidate.readability.contentScore;
          if (parentScore < scoreThreshold) {
            break;
          }
          if (parentScore > lastScore) {
            // Alright! We found a better parent to use.
            topCandidate = parentOfTopCandidate;
            break;
          }
          lastScore = parentOfTopCandidate.readability.contentScore;
          parentOfTopCandidate = parentOfTopCandidate.parentNode;
        }

        // If the top candidate is the only child, use parent instead. This will help sibling
        // joining logic when adjacent content is actually located in parent's sibling node.
        parentOfTopCandidate = topCandidate.parentNode;
        while (
          parentOfTopCandidate.tagName != "BODY" &&
          parentOfTopCandidate.children.length == 1
        ) {
          topCandidate = parentOfTopCandidate;
          parentOfTopCandidate = topCandidate.parentNode;
        }
        if (!topCandidate.readability) {
          this._initializeNode(topCandidate);
        }
      }

      // Now that we have the top candidate, look through its siblings for content
      // that might also be related. Things like preambles, content split by ads
      // that we removed, etc.
      var articleContent = doc.createElement("DIV");
      if (isPaging) {
        articleContent.id = "readability-content";
      }

      var siblingScoreThreshold = Math.max(
        10,
        topCandidate.readability.contentScore * 0.2
      );
      // Keep potential top candidate's parent node to try to get text direction of it later.
      parentOfTopCandidate = topCandidate.parentNode;
      var siblings = parentOfTopCandidate.children;

      for (var s = 0, sl = siblings.length; s < sl; s++) {
        var sibling = siblings[s];
        var append = false;

        this.log(
          "Looking at sibling node:",
          sibling,
          sibling.readability
            ? "with score " + sibling.readability.contentScore
            : ""
        );
        this.log(
          "Sibling has score",
          sibling.readability ? sibling.readability.contentScore : "Unknown"
        );

        if (sibling === topCandidate) {
          append = true;
        } else {
          var contentBonus = 0;

          // Give a bonus if sibling nodes and top candidates have the example same classname
          if (
            sibling.className === topCandidate.className &&
            topCandidate.className !== ""
          ) {
            contentBonus += topCandidate.readability.contentScore * 0.2;
          }

          if (
            sibling.readability &&
            sibling.readability.contentScore + contentBonus >=
              siblingScoreThreshold
          ) {
            append = true;
          } else if (sibling.nodeName === "P") {
            var linkDensity = this._getLinkDensity(sibling);
            var nodeContent = this._getInnerText(sibling);
            var nodeLength = nodeContent.length;

            if (nodeLength > 80 && linkDensity < 0.25) {
              append = true;
            } else if (
              nodeLength < 80 &&
              nodeLength > 0 &&
              linkDensity === 0 &&
              nodeContent.search(/\.( |$)/) !== -1
            ) {
              append = true;
            }
          }
        }

        if (append) {
          this.log("Appending node:", sibling);

          if (!this.ALTER_TO_DIV_EXCEPTIONS.includes(sibling.nodeName)) {
            // We have a node that isn't a common block level element, like a form or td tag.
            // Turn it into a div so it doesn't get filtered out later by accident.
            this.log("Altering sibling:", sibling, "to div.");

            sibling = this._setNodeTag(sibling, "DIV");
          }

          articleContent.appendChild(sibling);
          // Fetch children again to make it compatible
          // with DOM parsers without live collection support.
          siblings = parentOfTopCandidate.children;
          // siblings is a reference to the children array, and
          // sibling is removed from the array when we call appendChild().
          // As a result, we must revisit this index since the nodes
          // have been shifted.
          s -= 1;
          sl -= 1;
        }
      }

      if (this._debug) {
        this.log("Article content pre-prep: " + articleContent.innerHTML);
      }
      // So we have all of the content that we need. Now we clean it up for presentation.
      this._prepArticle(articleContent);
      if (this._debug) {
        this.log("Article content post-prep: " + articleContent.innerHTML);
      }

      if (neededToCreateTopCandidate) {
        // We already created a fake div thing, and there wouldn't have been any siblings left
        // for the previous loop, so there's no point trying to create a new div, and then
        // move all the children over. Just assign IDs and class names here. No need to append
        // because that already happened anyway.
        topCandidate.id = "readability-page-1";
        topCandidate.className = "page";
      } else {
        var div = doc.createElement("DIV");
        div.id = "readability-page-1";
        div.className = "page";
        while (articleContent.firstChild) {
          div.appendChild(articleContent.firstChild);
        }
        articleContent.appendChild(div);
      }

      if (this._debug) {
        this.log("Article content after paging: " + articleContent.innerHTML);
      }

      var parseSuccessful = true;

      // Now that we've gone through the full algorithm, check to see if
      // we got any meaningful content. If we didn't, we may need to re-run
      // grabArticle with different flags set. This gives us a higher likelihood of
      // finding the content, and the sieve approach gives us a higher likelihood of
      // finding the -right- content.
      var textLength = this._getInnerText(articleContent, true).length;
      if (textLength < this._charThreshold) {
        parseSuccessful = false;
        // eslint-disable-next-line no-unsanitized/property
        page.innerHTML = pageCacheHtml;

        this._attempts.push({
          articleContent,
          textLength,
        });

        if (this._flagIsActive(this.FLAG_STRIP_UNLIKELYS)) {
          this._removeFlag(this.FLAG_STRIP_UNLIKELYS);
        } else if (this._flagIsActive(this.FLAG_WEIGHT_CLASSES)) {
          this._removeFlag(this.FLAG_WEIGHT_CLASSES);
        } else if (this._flagIsActive(this.FLAG_CLEAN_CONDITIONALLY)) {
          this._removeFlag(this.FLAG_CLEAN_CONDITIONALLY);
        } else {
          // No luck after removing flags, just return the longest text we found during the different loops
          this._attempts.sort(function (a, b) {
            return b.textLength - a.textLength;
          });

          // But first check if we actually have something
          if (!this._attempts[0].textLength) {
            return null;
          }

          articleContent = this._attempts[0].articleContent;
          parseSuccessful = true;
        }
      }

      if (parseSuccessful) {
        // Find out text direction from ancestors of final top candidate.
        var ancestors = [parentOfTopCandidate, topCandidate].concat(
          this._getNodeAncestors(parentOfTopCandidate)
        );
        this._someNode(ancestors, function (ancestor) {
          if (!ancestor.tagName) {
            return false;
          }
          var articleDir = ancestor.getAttribute("dir");
          if (articleDir) {
            this._articleDir = articleDir;
            return true;
          }
          return false;
        });
        return articleContent;
      }
    }
  },

  /**
   * Converts some of the common HTML entities in string to their corresponding characters.
   *
   * @param str {string} - a string to unescape.
   * @return string without HTML entity.
   */
  _unescapeHtmlEntities(str) {
    if (!str) {
      return str;
    }

    var htmlEscapeMap = this.HTML_ESCAPE_MAP;
    return str
      .replace(/&(quot|amp|apos|lt|gt);/g, function (_, tag) {
        return htmlEscapeMap[tag];
      })
      .replace(/&#(?:x([0-9a-f]+)|([0-9]+));/gi, function (_, hex, numStr) {
        var num = parseInt(hex || numStr, hex ? 16 : 10);

        // these character references are replaced by a conforming HTML parser
        if (num == 0 || num > 0x10ffff || (num >= 0xd800 && num <= 0xdfff)) {
          num = 0xfffd;
        }

        return String.fromCodePoint(num);
      });
  },

  /**
   * Try to extract metadata from JSON-LD object.
   * For now, only Schema.org objects of type Article or its subtypes are supported.
   * @return Object with any metadata that could be extracted (possibly none)
   */
  _getJSONLD(doc) {
    var scripts = this._getAllNodesWithTag(doc, ["script"]);

    var metadata;

    this._forEachNode(scripts, function (jsonLdElement) {
      if (
        !metadata &&
        jsonLdElement.getAttribute("type") === "application/ld+json"
      ) {
        try {
          // Strip CDATA markers if present
          var content = jsonLdElement.textContent.replace(
            /^\s*<!\[CDATA\[|\]\]>\s*$/g,
            ""
          );
          var parsed = JSON.parse(content);

          if (Array.isArray(parsed)) {
            parsed = parsed.find(it => {
              return (
                it["@type"] &&
                it["@type"].match(this.REGEXPS.jsonLdArticleTypes)
              );
            });
            if (!parsed) {
              return;
            }
          }

          var schemaDotOrgRegex = /^https?\:\/\/schema\.org\/?$/;
          var matches =
            (typeof parsed["@context"] === "string" &&
              parsed["@context"].match(schemaDotOrgRegex)) ||
            (typeof parsed["@context"] === "object" &&
              typeof parsed["@context"]["@vocab"] == "string" &&
              parsed["@context"]["@vocab"].match(schemaDotOrgRegex));

          if (!matches) {
            return;
          }

          if (!parsed["@type"] && Array.isArray(parsed["@graph"])) {
            parsed = parsed["@graph"].find(it => {
              return (it["@type"] || "").match(this.REGEXPS.jsonLdArticleTypes);
            });
          }

          if (
            !parsed ||
            !parsed["@type"] ||
            !parsed["@type"].match(this.REGEXPS.jsonLdArticleTypes)
          ) {
            return;
          }

          metadata = {};

          if (
            typeof parsed.name === "string" &&
            typeof parsed.headline === "string" &&
            parsed.name !== parsed.headline
          ) {
            // we have both name and headline element in the JSON-LD. They should both be the same but some websites like aktualne.cz
            // put their own name into "name" and the article title to "headline" which confuses Readability. So we try to check if either
            // "name" or "headline" closely matches the html title, and if so, use that one. If not, then we use "name" by default.

            var title = this._getArticleTitle();
            var nameMatches = this._textSimilarity(parsed.name, title) > 0.75;
            var headlineMatches =
              this._textSimilarity(parsed.headline, title) > 0.75;

            if (headlineMatches && !nameMatches) {
              metadata.title = parsed.headline;
            } else {
              metadata.title = parsed.name;
            }
          } else if (typeof parsed.name === "string") {
            metadata.title = parsed.name.trim();
          } else if (typeof parsed.headline === "string") {
            metadata.title = parsed.headline.trim();
          }
          if (parsed.author) {
            if (typeof parsed.author.name === "string") {
              metadata.byline = parsed.author.name.trim();
            } else if (
              Array.isArray(parsed.author) &&
              parsed.author[0] &&
              typeof parsed.author[0].name === "string"
            ) {
              metadata.byline = parsed.author
                .filter(function (author) {
                  return author && typeof author.name === "string";
                })
                .map(function (author) {
                  return author.name.trim();
                })
                .join(", ");
            }
          }
          if (typeof parsed.description === "string") {
            metadata.excerpt = parsed.description.trim();
          }
          if (parsed.publisher && typeof parsed.publisher.name === "string") {
            metadata.siteName = parsed.publisher.name.trim();
          }
          if (typeof parsed.datePublished === "string") {
            metadata.datePublished = parsed.datePublished.trim();
          }
        } catch (err) {
          this.log(err.message);
        }
      }
    });
    return metadata ? metadata : {};
  },

  /**
   * Attempts to get excerpt and byline metadata for the article.
   *
   * @param {Object} jsonld — object containing any metadata that
   * could be extracted from JSON-LD object.
   *
   * @return Object with optional "excerpt" and "byline" properties
   */
  _getArticleMetadata(jsonld) {
    var metadata = {};
    var values = {};
    var metaElements = this._doc.getElementsByTagName("meta");

    // property is a space-separated list of values
    var propertyPattern =
      /\s*(article|dc|dcterm|og|twitter)\s*:\s*(author|creator|description|published_time|title|site_name)\s*/gi;

    // name is a single value
    var namePattern =
      /^\s*(?:(dc|dcterm|og|twitter|parsely|weibo:(article|webpage))\s*[-\.:]\s*)?(author|creator|pub-date|description|title|site_name)\s*$/i;

    // Find description tags.
    this._forEachNode(metaElements, function (element) {
      var elementName = element.getAttribute("name");
      var elementProperty = element.getAttribute("property");
      var content = element.getAttribute("content");
      if (!content) {
        return;
      }
      var matches = null;
      var name = null;

      if (elementProperty) {
        matches = elementProperty.match(propertyPattern);
        if (matches) {
          // Convert to lowercase, and remove any whitespace
          // so we can match below.
          name = matches[0].toLowerCase().replace(/\s/g, "");
          // multiple authors
          values[name] = content.trim();
        }
      }
      if (!matches && elementName && namePattern.test(elementName)) {
        name = elementName;
        if (content) {
          // Convert to lowercase, remove any whitespace, and convert dots
          // to colons so we can match below.
          name = name.toLowerCase().replace(/\s/g, "").replace(/\./g, ":");
          values[name] = content.trim();
        }
      }
    });

    // get title
    metadata.title =
      jsonld.title ||
      values["dc:title"] ||
      values["dcterm:title"] ||
      values["og:title"] ||
      values["weibo:article:title"] ||
      values["weibo:webpage:title"] ||
      values.title ||
      values["twitter:title"] ||
      values["parsely-title"];

    if (!metadata.title) {
      metadata.title = this._getArticleTitle();
    }

    const articleAuthor =
      typeof values["article:author"] === "string" &&
      !this._isUrl(values["article:author"])
        ? values["article:author"]
        : undefined;

    // get author
    metadata.byline =
      jsonld.byline ||
      values["dc:creator"] ||
      values["dcterm:creator"] ||
      values.author ||
      values["parsely-author"] ||
      articleAuthor;

    // get description
    metadata.excerpt =
      jsonld.excerpt ||
      values["dc:description"] ||
      values["dcterm:description"] ||
      values["og:description"] ||
      values["weibo:article:description"] ||
      values["weibo:webpage:description"] ||
      values.description ||
      values["twitter:description"];

    // get site name
    metadata.siteName = jsonld.siteName || values["og:site_name"];

    // get article published time
    metadata.publishedTime =
      jsonld.datePublished ||
      values["article:published_time"] ||
      values["parsely-pub-date"] ||
      null;

    // in many sites the meta value is escaped with HTML entities,
    // so here we need to unescape it
    metadata.title = this._unescapeHtmlEntities(metadata.title);
    metadata.byline = this._unescapeHtmlEntities(metadata.byline);
    metadata.excerpt = this._unescapeHtmlEntities(metadata.excerpt);
    metadata.siteName = this._unescapeHtmlEntities(metadata.siteName);
    metadata.publishedTime = this._unescapeHtmlEntities(metadata.publishedTime);

    return metadata;
  },

  /**
   * Check if node is image, or if node contains exactly only one image
   * whether as a direct child or as its descendants.
   *
   * @param Element
   **/
  _isSingleImage(node) {
    while (node) {
      if (node.tagName === "IMG") {
        return true;
      }
      if (node.children.length !== 1 || node.textContent.trim() !== "") {
        return false;
      }
      node = node.children[0];
    }
    return false;
  },

  /**
   * Find all <noscript> that are located after <img> nodes, and which contain only one
   * <img> element. Replace the first image with the image from inside the <noscript> tag,
   * and remove the <noscript> tag. This improves the quality of the images we use on
   * some sites (e.g. Medium).
   *
   * @param Element
   **/
  _unwrapNoscriptImages(doc) {
    // Find img without source or attributes that might contains image, and remove it.
    // This is done to prevent a placeholder img is replaced by img from noscript in next step.
    var imgs = Array.from(doc.getElementsByTagName("img"));
    this._forEachNode(imgs, function (img) {
      for (var i = 0; i < img.attributes.length; i++) {
        var attr = img.attributes[i];
        switch (attr.name) {
          case "src":
          case "srcset":
          case "data-src":
          case "data-srcset":
            return;
        }

        if (/\.(jpg|jpeg|png|webp)/i.test(attr.value)) {
          return;
        }
      }

      img.remove();
    });

    // Next find noscript and try to extract its image
    var noscripts = Array.from(doc.getElementsByTagName("noscript"));
    this._forEachNode(noscripts, function (noscript) {
      // Parse content of noscript and make sure it only contains image
      if (!this._isSingleImage(noscript)) {
        return;
      }
      var tmp = doc.createElement("div");
      // We're running in the document context, and using unmodified
      // document contents, so doing this should be safe.
      // (Also we heavily discourage people from allowing script to
      // run at all in this document...)
      // eslint-disable-next-line no-unsanitized/property
      tmp.innerHTML = noscript.innerHTML;

      // If noscript has previous sibling and it only contains image,
      // replace it with noscript content. However we also keep old
      // attributes that might contains image.
      var prevElement = noscript.previousElementSibling;
      if (prevElement && this._isSingleImage(prevElement)) {
        var prevImg = prevElement;
        if (prevImg.tagName !== "IMG") {
          prevImg = prevElement.getElementsByTagName("img")[0];
        }

        var newImg = tmp.getElementsByTagName("img")[0];
        for (var i = 0; i < prevImg.attributes.length; i++) {
          var attr = prevImg.attributes[i];
          if (attr.value === "") {
            continue;
          }

          if (
            attr.name === "src" ||
            attr.name === "srcset" ||
            /\.(jpg|jpeg|png|webp)/i.test(attr.value)
          ) {
            if (newImg.getAttribute(attr.name) === attr.value) {
              continue;
            }

            var attrName = attr.name;
            if (newImg.hasAttribute(attrName)) {
              attrName = "data-old-" + attrName;
            }

            newImg.setAttribute(attrName, attr.value);
          }
        }

        noscript.parentNode.replaceChild(tmp.firstElementChild, prevElement);
      }
    });
  },

  /**
   * Removes script tags from the document.
   *
   * @param Element
   **/
  _removeScripts(doc) {
    this._removeNodes(this._getAllNodesWithTag(doc, ["script", "noscript"]));
  },

  /**
   * Check if this node has only whitespace and a single element with given tag
   * Returns false if the DIV node contains non-empty text nodes
   * or if it contains no element with given tag or more than 1 element.
   *
   * @param Element
   * @param string tag of child element
   **/
  _hasSingleTagInsideElement(element, tag) {
    // There should be exactly 1 element child with given tag
    if (element.children.length != 1 || element.children[0].tagName !== tag) {
      return false;
    }

    // And there should be no text nodes with real content
    return !this._someNode(element.childNodes, function (node) {
      return (
        node.nodeType === this.TEXT_NODE &&
        this.REGEXPS.hasContent.test(node.textContent)
      );
    });
  },

  _isElementWithoutContent(node) {
    return (
      node.nodeType === this.ELEMENT_NODE &&
      !node.textContent.trim().length &&
      (!node.children.length ||
        node.children.length ==
          node.getElementsByTagName("br").length +
            node.getElementsByTagName("hr").length)
    );
  },

  /**
   * Determine whether element has any children block level elements.
   *
   * @param Element
   */
  _hasChildBlockElement(element) {
    return this._someNode(element.childNodes, function (node) {
      return (
        this.DIV_TO_P_ELEMS.has(node.tagName) ||
        this._hasChildBlockElement(node)
      );
    });
  },

  /***
   * Determine if a node qualifies as phrasing content.
   * https://developer.mozilla.org/en-US/docs/Web/Guide/HTML/Content_categories#Phrasing_content
   **/
  _isPhrasingContent(node) {
    return (
      node.nodeType === this.TEXT_NODE ||
      this.PHRASING_ELEMS.includes(node.tagName) ||
      ((node.tagName === "A" ||
        node.tagName === "DEL" ||
        node.tagName === "INS") &&
        this._everyNode(node.childNodes, this._isPhrasingContent))
    );
  },

  _isWhitespace(node) {
    return (
      (node.nodeType === this.TEXT_NODE &&
        node.textContent.trim().length === 0) ||
      (node.nodeType === this.ELEMENT_NODE && node.tagName === "BR")
    );
  },

  /**
   * Get the inner text of a node - cross browser compatibly.
   * This also strips out any excess whitespace to be found.
   *
   * @param Element
   * @param Boolean normalizeSpaces (default: true)
   * @return string
   **/
  _getInnerText(e, normalizeSpaces) {
    normalizeSpaces =
      typeof normalizeSpaces === "undefined" ? true : normalizeSpaces;
    var textContent = e.textContent.trim();

    if (normalizeSpaces) {
      return textContent.replace(this.REGEXPS.normalize, " ");
    }
    return textContent;
  },

  /**
   * Get the number of times a string s appears in the node e.
   *
   * @param Element
   * @param string - what to split on. Default is ","
   * @return number (integer)
   **/
  _getCharCount(e, s) {
    s = s || ",";
    return this._getInnerText(e).split(s).length - 1;
  },

  /**
   * Remove the style attribute on every e and under.
   * TODO: Test if getElementsByTagName(*) is faster.
   *
   * @param Element
   * @return void
   **/
  _cleanStyles(e) {
    if (!e || e.tagName.toLowerCase() === "svg") {
      return;
    }

    // Remove `style` and deprecated presentational attributes
    for (var i = 0; i < this.PRESENTATIONAL_ATTRIBUTES.length; i++) {
      e.removeAttribute(this.PRESENTATIONAL_ATTRIBUTES[i]);
    }

    if (this.DEPRECATED_SIZE_ATTRIBUTE_ELEMS.includes(e.tagName)) {
      e.removeAttribute("width");
      e.removeAttribute("height");
    }

    var cur = e.firstElementChild;
    while (cur !== null) {
      this._cleanStyles(cur);
      cur = cur.nextElementSibling;
    }
  },

  /**
   * Get the density of links as a percentage of the content
   * This is the amount of text that is inside a link divided by the total text in the node.
   *
   * @param Element
   * @return number (float)
   **/
  _getLinkDensity(element) {
    var textLength = this._getInnerText(element).length;
    if (textLength === 0) {
      return 0;
    }

    var linkLength = 0;

    // XXX implement _reduceNodeList?
    this._forEachNode(element.getElementsByTagName("a"), function (linkNode) {
      var href = linkNode.getAttribute("href");
      var coefficient = href && this.REGEXPS.hashUrl.test(href) ? 0.3 : 1;
      linkLength += this._getInnerText(linkNode).length * coefficient;
    });

    return linkLength / textLength;
  },

  /**
   * Get an elements class/id weight. Uses regular expressions to tell if this
   * element looks good or bad.
   *
   * @param Element
   * @return number (Integer)
   **/
  _getClassWeight(e) {
    if (!this._flagIsActive(this.FLAG_WEIGHT_CLASSES)) {
      return 0;
    }

    var weight = 0;

    // Look for a special classname
    if (typeof e.className === "string" && e.className !== "") {
      if (this.REGEXPS.negative.test(e.className)) {
        weight -= 25;
      }

      if (this.REGEXPS.positive.test(e.className)) {
        weight += 25;
      }
    }

    // Look for a special ID
    if (typeof e.id === "string" && e.id !== "") {
      if (this.REGEXPS.negative.test(e.id)) {
        weight -= 25;
      }

      if (this.REGEXPS.positive.test(e.id)) {
        weight += 25;
      }
    }

    return weight;
  },

  /**
   * Clean a node of all elements of type "tag".
   * (Unless it's a youtube/vimeo video. People love movies.)
   *
   * @param Element
   * @param string tag to clean
   * @return void
   **/
  _clean(e, tag) {
    var isEmbed = ["object", "embed", "iframe"].includes(tag);

    this._removeNodes(this._getAllNodesWithTag(e, [tag]), function (element) {
      // Allow youtube and vimeo videos through as people usually want to see those.
      if (isEmbed) {
        // First, check the elements attributes to see if any of them contain youtube or vimeo
        for (var i = 0; i < element.attributes.length; i++) {
          if (this._allowedVideoRegex.test(element.attributes[i].value)) {
            return false;
          }
        }

        // For embed with <object> tag, check inner HTML as well.
        if (
          element.tagName === "object" &&
          this._allowedVideoRegex.test(element.innerHTML)
        ) {
          return false;
        }
      }

      return true;
    });
  },

  /**
   * Check if a given node has one of its ancestor tag name matching the
   * provided one.
   * @param  HTMLElement node
   * @param  String      tagName
   * @param  Number      maxDepth
   * @param  Function    filterFn a filter to invoke to determine whether this node 'counts'
   * @return Boolean
   */
  _hasAncestorTag(node, tagName, maxDepth, filterFn) {
    maxDepth = maxDepth || 3;
    tagName = tagName.toUpperCase();
    var depth = 0;
    while (node.parentNode) {
      if (maxDepth > 0 && depth > maxDepth) {
        return false;
      }
      if (
        node.parentNode.tagName === tagName &&
        (!filterFn || filterFn(node.parentNode))
      ) {
        return true;
      }
      node = node.parentNode;
      depth++;
    }
    return false;
  },

  /**
   * Return an object indicating how many rows and columns this table has.
   */
  _getRowAndColumnCount(table) {
    var rows = 0;
    var columns = 0;
    var trs = table.getElementsByTagName("tr");
    for (var i = 0; i < trs.length; i++) {
      var rowspan = trs[i].getAttribute("rowspan") || 0;
      if (rowspan) {
        rowspan = parseInt(rowspan, 10);
      }
      rows += rowspan || 1;

      // Now look for column-related info
      var columnsInThisRow = 0;
      var cells = trs[i].getElementsByTagName("td");
      for (var j = 0; j < cells.length; j++) {
        var colspan = cells[j].getAttribute("colspan") || 0;
        if (colspan) {
          colspan = parseInt(colspan, 10);
        }
        columnsInThisRow += colspan || 1;
      }
      columns = Math.max(columns, columnsInThisRow);
    }
    return { rows, columns };
  },

  /**
   * Look for 'data' (as opposed to 'layout') tables, for which we use
   * similar checks as
   * https://searchfox.org/mozilla-central/rev/f82d5c549f046cb64ce5602bfd894b7ae807c8f8/accessible/generic/TableAccessible.cpp#19
   */
  _markDataTables(root) {
    var tables = root.getElementsByTagName("table");
    for (var i = 0; i < tables.length; i++) {
      var table = tables[i];
      var role = table.getAttribute("role");
      if (role == "presentation") {
        table._readabilityDataTable = false;
        continue;
      }
      var datatable = table.getAttribute("datatable");
      if (datatable == "0") {
        table._readabilityDataTable = false;
        continue;
      }
      var summary = table.getAttribute("summary");
      if (summary) {
        table._readabilityDataTable = true;
        continue;
      }

      var caption = table.getElementsByTagName("caption")[0];
      if (caption && caption.childNodes.length) {
        table._readabilityDataTable = true;
        continue;
      }

      // If the table has a descendant with any of these tags, consider a data table:
      var dataTableDescendants = ["col", "colgroup", "tfoot", "thead", "th"];
      var descendantExists = function (tag) {
        return !!table.getElementsByTagName(tag)[0];
      };
      if (dataTableDescendants.some(descendantExists)) {
        this.log("Data table because found data-y descendant");
        table._readabilityDataTable = true;
        continue;
      }

      // Nested tables indicate a layout table:
      if (table.getElementsByTagName("table")[0]) {
        table._readabilityDataTable = false;
        continue;
      }

      var sizeInfo = this._getRowAndColumnCount(table);

      if (sizeInfo.columns == 1 || sizeInfo.rows == 1) {
        // single colum/row tables are commonly used for page layout purposes.
        table._readabilityDataTable = false;
        continue;
      }

      if (sizeInfo.rows >= 10 || sizeInfo.columns > 4) {
        table._readabilityDataTable = true;
        continue;
      }
      // Now just go by size entirely:
      table._readabilityDataTable = sizeInfo.rows * sizeInfo.columns > 10;
    }
  },

  /* convert images and figures that have properties like data-src into images that can be loaded without JS */
  _fixLazyImages(root) {
    this._forEachNode(
      this._getAllNodesWithTag(root, ["img", "picture", "figure"]),
      function (elem) {
        // In some sites (e.g. Kotaku), they put 1px square image as base64 data uri in the src attribute.
        // So, here we check if the data uri is too short, just might as well remove it.
        if (elem.src && this.REGEXPS.b64DataUrl.test(elem.src)) {
          // Make sure it's not SVG, because SVG can have a meaningful image in under 133 bytes.
          var parts = this.REGEXPS.b64DataUrl.exec(elem.src);
          if (parts[1] === "image/svg+xml") {
            return;
          }

          // Make sure this element has other attributes which contains image.
          // If it doesn't, then this src is important and shouldn't be removed.
          var srcCouldBeRemoved = false;
          for (var i = 0; i < elem.attributes.length; i++) {
            var attr = elem.attributes[i];
            if (attr.name === "src") {
              continue;
            }

            if (/\.(jpg|jpeg|png|webp)/i.test(attr.value)) {
              srcCouldBeRemoved = true;
              break;
            }
          }

          // Here we assume if image is less than 100 bytes (or 133 after encoded to base64)
          // it will be too small, therefore it might be placeholder image.
          if (srcCouldBeRemoved) {
            var b64starts = parts[0].length;
            var b64length = elem.src.length - b64starts;
            if (b64length < 133) {
              elem.removeAttribute("src");
            }
          }
        }

        // also check for "null" to work around https://github.com/jsdom/jsdom/issues/2580
        if (
          (elem.src || (elem.srcset && elem.srcset != "null")) &&
          !elem.className.toLowerCase().includes("lazy")
        ) {
          return;
        }

        for (var j = 0; j < elem.attributes.length; j++) {
          attr = elem.attributes[j];
          if (
            attr.name === "src" ||
            attr.name === "srcset" ||
            attr.name === "alt"
          ) {
            continue;
          }
          var copyTo = null;
          if (/\.(jpg|jpeg|png|webp)\s+\d/.test(attr.value)) {
            copyTo = "srcset";
          } else if (/^\s*\S+\.(jpg|jpeg|png|webp)\S*\s*$/.test(attr.value)) {
            copyTo = "src";
          }
          if (copyTo) {
            //if this is an img or picture, set the attribute directly
            if (elem.tagName === "IMG" || elem.tagName === "PICTURE") {
              elem.setAttribute(copyTo, attr.value);
            } else if (
              elem.tagName === "FIGURE" &&
              !this._getAllNodesWithTag(elem, ["img", "picture"]).length
            ) {
              //if the item is a <figure> that does not contain an image or picture, create one and place it inside the figure
              //see the nytimes-3 testcase for an example
              var img = this._doc.createElement("img");
              img.setAttribute(copyTo, attr.value);
              elem.appendChild(img);
            }
          }
        }
      }
    );
  },

  _getTextDensity(e, tags) {
    var textLength = this._getInnerText(e, true).length;
    if (textLength === 0) {
      return 0;
    }
    var childrenLength = 0;
    var children = this._getAllNodesWithTag(e, tags);
    this._forEachNode(
      children,
      child => (childrenLength += this._getInnerText(child, true).length)
    );
    return childrenLength / textLength;
  },

  /**
   * Clean an element of all tags of type "tag" if they look fishy.
   * "Fishy" is an algorithm based on content length, classnames, link density, number of images & embeds, etc.
   *
   * @return void
   **/
  _cleanConditionally(e, tag) {
    if (!this._flagIsActive(this.FLAG_CLEAN_CONDITIONALLY)) {
      return;
    }

    // Gather counts for other typical elements embedded within.
    // Traverse backwards so we can remove nodes at the same time
    // without effecting the traversal.
    //
    // TODO: Consider taking into account original contentScore here.
    this._removeNodes(this._getAllNodesWithTag(e, [tag]), function (node) {
      // First check if this node IS data table, in which case don't remove it.
      var isDataTable = function (t) {
        return t._readabilityDataTable;
      };

      var isList = tag === "ul" || tag === "ol";
      if (!isList) {
        var listLength = 0;
        var listNodes = this._getAllNodesWithTag(node, ["ul", "ol"]);
        this._forEachNode(
          listNodes,
          list => (listLength += this._getInnerText(list).length)
        );
        isList = listLength / this._getInnerText(node).length > 0.9;
      }

      if (tag === "table" && isDataTable(node)) {
        return false;
      }

      // Next check if we're inside a data table, in which case don't remove it as well.
      if (this._hasAncestorTag(node, "table", -1, isDataTable)) {
        return false;
      }

      if (this._hasAncestorTag(node, "code")) {
        return false;
      }

      // keep element if it has a data tables
      if (
        [...node.getElementsByTagName("table")].some(
          tbl => tbl._readabilityDataTable
        )
      ) {
        return false;
      }

      var weight = this._getClassWeight(node);

      this.log("Cleaning Conditionally", node);

      var contentScore = 0;

      if (weight + contentScore < 0) {
        return true;
      }

      if (this._getCharCount(node, ",") < 10) {
        // If there are not very many commas, and the number of
        // non-paragraph elements is more than paragraphs or other
        // ominous signs, remove the element.
        var p = node.getElementsByTagName("p").length;
        var img = node.getElementsByTagName("img").length;
        var li = node.getElementsByTagName("li").length - 100;
        var input = node.getElementsByTagName("input").length;
        var headingDensity = this._getTextDensity(node, [
          "h1",
          "h2",
          "h3",
          "h4",
          "h5",
          "h6",
        ]);

        var embedCount = 0;
        var embeds = this._getAllNodesWithTag(node, [
          "object",
          "embed",
          "iframe",
        ]);

        for (var i = 0; i < embeds.length; i++) {
          // If this embed has attribute that matches video regex, don't delete it.
          for (var j = 0; j < embeds[i].attributes.length; j++) {
            if (this._allowedVideoRegex.test(embeds[i].attributes[j].value)) {
              return false;
            }
          }

          // For embed with <object> tag, check inner HTML as well.
          if (
            embeds[i].tagName === "object" &&
            this._allowedVideoRegex.test(embeds[i].innerHTML)
          ) {
            return false;
          }

          embedCount++;
        }

        var innerText = this._getInnerText(node);

        // toss any node whose inner text contains nothing but suspicious words
        if (
          this.REGEXPS.adWords.test(innerText) ||
          this.REGEXPS.loadingWords.test(innerText)
        ) {
          return true;
        }

        var contentLength = innerText.length;
        var linkDensity = this._getLinkDensity(node);
        var textishTags = ["SPAN", "LI", "TD"].concat(
          Array.from(this.DIV_TO_P_ELEMS)
        );
        var textDensity = this._getTextDensity(node, textishTags);
        var isFigureChild = this._hasAncestorTag(node, "figure");

        // apply shadiness checks, then check for exceptions
        const shouldRemoveNode = () => {
          const errs = [];
          if (!isFigureChild && img > 1 && p / img < 0.5) {
            errs.push(`Bad p to img ratio (img=${img}, p=${p})`);
          }
          if (!isList && li > p) {
            errs.push(`Too many li's outside of a list. (li=${li} > p=${p})`);
          }
          if (input > Math.floor(p / 3)) {
            errs.push(`Too many inputs per p. (input=${input}, p=${p})`);
          }
          if (
            !isList &&
            !isFigureChild &&
            headingDensity < 0.9 &&
            contentLength < 25 &&
            (img === 0 || img > 2) &&
            linkDensity > 0
          ) {
            errs.push(
              `Suspiciously short. (headingDensity=${headingDensity}, img=${img}, linkDensity=${linkDensity})`
            );
          }
          if (
            !isList &&
            weight < 25 &&
            linkDensity > 0.2 + this._linkDensityModifier
          ) {
            errs.push(
              `Low weight and a little linky. (linkDensity=${linkDensity})`
            );
          }
          if (weight >= 25 && linkDensity > 0.5 + this._linkDensityModifier) {
            errs.push(
              `High weight and mostly links. (linkDensity=${linkDensity})`
            );
          }
          if ((embedCount === 1 && contentLength < 75) || embedCount > 1) {
            errs.push(
              `Suspicious embed. (embedCount=${embedCount}, contentLength=${contentLength})`
            );
          }
          if (img === 0 && textDensity === 0) {
            errs.push(
              `No useful content. (img=${img}, textDensity=${textDensity})`
            );
          }

          if (errs.length) {
            this.log("Checks failed", errs);
            return true;
          }

          return false;
        };

        var haveToRemove = shouldRemoveNode();

        // Allow simple lists of images to remain in pages
        if (isList && haveToRemove) {
          for (var x = 0; x < node.children.length; x++) {
            let child = node.children[x];
            // Don't filter in lists with li's that contain more than one child
            if (child.children.length > 1) {
              return haveToRemove;
            }
          }
          let li_count = node.getElementsByTagName("li").length;
          // Only allow the list to remain if every li contains an image
          if (img == li_count) {
            return false;
          }
        }
        return haveToRemove;
      }
      return false;
    });
  },

  /**
   * Clean out elements that match the specified conditions
   *
   * @param Element
   * @param Function determines whether a node should be removed
   * @return void
   **/
  _cleanMatchedNodes(e, filter) {
    var endOfSearchMarkerNode = this._getNextNode(e, true);
    var next = this._getNextNode(e);
    while (next && next != endOfSearchMarkerNode) {
      if (filter.call(this, next, next.className + " " + next.id)) {
        next = this._removeAndGetNext(next);
      } else {
        next = this._getNextNode(next);
      }
    }
  },

  /**
   * Clean out spurious headers from an Element.
   *
   * @param Element
   * @return void
   **/
  _cleanHeaders(e) {
    let headingNodes = this._getAllNodesWithTag(e, ["h1", "h2"]);
    this._removeNodes(headingNodes, function (node) {
      let shouldRemove = this._getClassWeight(node) < 0;
      if (shouldRemove) {
        this.log("Removing header with low class weight:", node);
      }
      return shouldRemove;
    });
  },

  /**
   * Check if this node is an H1 or H2 element whose content is mostly
   * the same as the article title.
   *
   * @param Element  the node to check.
   * @return boolean indicating whether this is a title-like header.
   */
  _headerDuplicatesTitle(node) {
    if (node.tagName != "H1" && node.tagName != "H2") {
      return false;
    }
    var heading = this._getInnerText(node, false);
    this.log("Evaluating similarity of header:", heading, this._articleTitle);
    return this._textSimilarity(this._articleTitle, heading) > 0.75;
  },

  _flagIsActive(flag) {
    return (this._flags & flag) > 0;
  },

  _removeFlag(flag) {
    this._flags = this._flags & ~flag;
  },

  _isProbablyVisible(node) {
    // Have to null-check node.style and node.className.includes to deal with SVG and MathML nodes.
    return (
      (!node.style || node.style.display != "none") &&
      (!node.style || node.style.visibility != "hidden") &&
      !node.hasAttribute("hidden") &&
      //check for "fallback-image" so that wikimedia math images are displayed
      (!node.hasAttribute("aria-hidden") ||
        node.getAttribute("aria-hidden") != "true" ||
        (node.className &&
          node.className.includes &&
          node.className.includes("fallback-image")))
    );
  },

  /**
   * Runs readability.
   *
   * Workflow:
   *  1. Prep the document by removing script tags, css, etc.
   *  2. Build readability's DOM tree.
   *  3. Grab the article content from the current dom tree.
   *  4. Replace the current DOM tree with the new one.
   *  5. Read peacefully.
   *
   * @return void
   **/
  parse() {
    // Avoid parsing too large documents, as per configuration option
    if (this._maxElemsToParse > 0) {
      var numTags = this._doc.getElementsByTagName("*").length;
      if (numTags > this._maxElemsToParse) {
        throw new Error(
          "Aborting parsing document; " + numTags + " elements found"
        );
      }
    }

    // Unwrap image from noscript
    this._unwrapNoscriptImages(this._doc);

    // Extract JSON-LD metadata before removing scripts
    var jsonLd = this._disableJSONLD ? {} : this._getJSONLD(this._doc);

    // Remove script tags from the document.
    this._removeScripts(this._doc);

    this._prepDocument();

    var metadata = this._getArticleMetadata(jsonLd);
    this._metadata = metadata;
    this._articleTitle = metadata.title;

    var articleContent = this._grabArticle();
    if (!articleContent) {
      return null;
    }

    this.log("Grabbed: " + articleContent.innerHTML);

    this._postProcessContent(articleContent);

    // If we haven't found an excerpt in the article's metadata, use the article's
    // first paragraph as the excerpt. This is used for displaying a preview of
    // the article's content.
    if (!metadata.excerpt) {
      var paragraphs = articleContent.getElementsByTagName("p");
      if (paragraphs.length) {
        metadata.excerpt = paragraphs[0].textContent.trim();
      }
    }

    var textContent = articleContent.textContent;
    return {
      title: this._articleTitle,
      byline: metadata.byline || this._articleByline,
      dir: this._articleDir,
      lang: this._articleLang,
      content: this._serializer(articleContent),
      textContent,
      length: textContent.length,
      excerpt: metadata.excerpt,
      siteName: metadata.siteName || this._articleSiteName,
      publishedTime: metadata.publishedTime,
    };
  },
};


return Readability})();

// Local workbench. No Telegram credentials or access to arbitrary system paths.
  let pane23='memory',stop23=null;
  function dispose23(){if(stop23)stop23();stop23=null}
  async function send23(method,body,choice=''){
   if(!isLoopback)throw Error('Запустите настольный Mango на ПК.');
   const url=standalone?'/lab23':'api/lab23';
   const res=await fetch(url,{method:'POST',headers:{'X-Mango':'1','X-Mango-Method':method,
    'X-Mango-Choice':choice,'Content-Type':'application/json'},body,cache:'no-store',signal});
   if(res.status===413)throw Error('Превышен размер файла.');
   if(res.status===403)throw Error('Откройте локальную версию через Start-Mango.cmd.');
   const data=await res.json();
   if(!res.ok)throw Error(data.detail||'Нет связи с локальной службой.');
   return data
  }
  const ask23=(op,extra={})=>send23('command',JSON.stringify({op,...extra}));
  const switch23=name=>{pane23=name;go('lab23')};
  const feature23=(tag,title,text)=>`<div class="feature22"><span class="eyebrow">${$esc(tag)}</span><h2>${$esc(title)}</h2><p>${$esc(text)}</p></div>`;
  const md23=(title,value)=>downloadFile(new Blob(['# '+title+'\n\n'+value],{type:'text/markdown;charset=utf-8'}),'Mango-'+title.replace(/[^\p{L}\d_-]+/gu,'-').slice(0,60)+'.md');
  const busy23=async(button,fn)=>{
   if(button.disabled)return;
   button.disabled=true;
   try{await fn()}finally{button.disabled=false}
  };
  async function lab23(){
   const pages={memory:'Память',telegram:'Telegram',voice:'Голос',copies:'Дубликаты',watch:'Наблюдение',article:'Статьи'};
   const content=$('body');
   content.innerHTML=`<div class="tabbar" id="bar23">${Object.entries(pages).map(([k,label])=>btn('to23-'+k,label,pane23===k?'on':'')).join('')}<button data-go="hub24">Источники</button><button data-go="work22">GitHub</button></div><div id="lab23" class="stack" aria-live="polite">Загрузка…</div>`;
   for(const k in pages)click('to23-'+k,()=>switch23(k));
   const panel=$('lab23');
   let config=null;
   if(isLoopback)try{config=await ask23('status')}catch{}
   if(!panel.isConnected)return;
   if(!config&&['voice','watch'].includes(pane23)){
    panel.innerHTML=feature23('На компьютере',pages[pane23],'Для этой функции запустите Start-Mango.cmd из комплекта Windows. Личная запись и настройки остаются на компьютере.')+`<div class="actions">${btn('local23','К локальным инструментам')}</div>`;
    click('local23',()=>switch23('memory'));return
   }
   return {memory:memory23,telegram:telegram23,voice:voice23,copies:copies23,watch:watch23,article:article23}[pane23](panel,config)
  }

  function editor23(panel,config,title,body){
   panel.innerHTML=`<div class="panel stack">
    <input id="docTitle23" maxlength="160" aria-label="Заголовок" placeholder="Название заметки">
    <textarea rows="6" id="docText23" aria-label="Текст" maxlength="100000" placeholder="Проверьте и при необходимости отредактируйте текст"></textarea>
    <div class="actions">${btn('docSave23',config?'В память Artex':'В блокнот','bright')}${btn('docMD23','Скачать .md')}</div>
    <small id="docStatus23">${config?'Сохранение создаст отдельный файл Markdown и запись в локальном поиске.':'Запись сохранится в блокноте этого браузера.'}</small></div>`;
   const name=$('docTitle23'),text=$('docText23'),status=$('docStatus23');
   name.value=title;text.value=body.slice(0,100000);
   click('docMD23',()=>md23(name.value||'Заметка',text.value));
   click('docSave23',e=>busy23(e.currentTarget,async()=>{
    if(!name.value.trim()||!text.value.trim())throw Error('Укажите название и текст.');
    if(config)await ask23('remember',{title:name.value,body:text.value,confirm:true});
    else addNote(name.value.slice(0,92)+'.md',text.value);
    status.textContent=config?'Заметка сохранена в памяти Artex.':'Заметка добавлена в блокнот.';
    if($('find23'))$('find23').click()
   }))
  }

  function results23(box,items,config){
   box.innerHTML=items.map((r,i)=>`<article class="panel stack">
    <div class="line"><b>${$esc(r.author||r.chat)}</b><small>${$esc(r.chat)} ${$esc((r.stamp||'').replace('T',' '))} ${r.mid&&r.mid.length<26?' · № '+$esc(r.mid):''}</small></div>
    <p class="excerpt23">${$esc(r.excerpt)}</p>${r.media?'<small>'+ $esc(r.media)+'</small>':''}
    <div class="row">${btn('file23-'+i,'В Markdown','mini')}${config?btn('artex23-'+i,'Для Artex','mini'):''}</div></article>`).join('')||'<p>Совпадений нет.</p>';
   items.forEach((r,i)=>{
    const value=[r.chat,r.author,r.stamp,r.mid&&r.mid.length<26?'№ '+r.mid:''].filter(Boolean).join(' · ')+'\n\n'+r.excerpt+(r.media?'\n\n'+r.media:'');
    click('file23-'+i,()=>md23(r.author||r.chat,value));
    click('artex23-'+i,()=>{
     const box=$('toArtex23');box.hidden=false;
     editor23(box,config,(r.author||r.chat).slice(0,160),value);
     box.insertAdjacentHTML('beforeend',`<div class="row"><input class="grow" id="question23" aria-label="Вопрос" placeholder="Что нужно узнать?" maxlength="300">${btn('query23','Спросить локальную модель')}</div><p id="reply23" class="excerpt23"></p>`);
     click('query23',e=>busy23(e.currentTarget,async()=>{
      const question=$('question23').value.trim(),excerpts=$('docText23').value.trim().slice(0,3000),reply=$('reply23');
      if(!question||!excerpts)throw Error('Введите вопрос и выдержку.');
      if(!confirm('Передать локальной модели вопрос и первые '+excerpts.length+' символов?'))return;
      reply.textContent='Artex читает текст…';
      try{const r=await api('context22',{confirm:true,question,excerpts});reply.textContent=r.answer||'Проверьте настройки модели.'}catch(err){reply.textContent=err.message}
     }));
     box.scrollIntoView({block:'nearest'})
    })
   })
  }

  async function memory23(panel,config){
   panel.innerHTML=feature23('Artex · локальный поиск','Найти в памяти',config?'Выберите источник и введите слово. Даты ограничивают выдачу. Отдельные выдержки можно передать локальной модели.':'MiniSearch ищет по заметкам этого браузера с учётом опечаток. Для поиска по сохранённым публикациям запустите Mango на ПК.')+
    `<div class="actions">${btn('write23','Новая заметка','mini')}${btn('importMD23','Добавить Markdown','mini')}${btn('openTG23','Импорт Telegram','mini')}<input id="readMD23" hidden type="file" accept=".md,.txt"></div>
    <div id="entry23"></div>
    <div class="panel stack"><div class="row"><select aria-label="Способ поиска" id="engine23">${config?'<option value="db">Локальная база</option>':''}<option value="mini">Блокнот · MiniSearch</option>${config?.qmd?'<option value="qmd">Markdown · QMD</option>':''}${config?.qmd&&config.semantic?'<option value="vec">По смыслу · QMD</option>':''}</select>
    <input class="grow" type="search" id="phrase23" aria-label="Запрос" placeholder="Название, текст, автор"><button id="find23" class="bright">Найти</button></div>
    <div id="filters23" class="row" hidden><select id="source23" aria-label="Источник"><option value="">Все источники</option></select>
    <label>С <input type="date" id="since23"></label><label>по <input type="date" id="until23"></label>
    <button class="mini" id="forget23" hidden>Убрать импорт</button></div>
    <small id="count23"></small></div><div id="toArtex23" class="stack" hidden></div>
    <div id="hits23" class="stack"></div><div id="pages23" class="actions" hidden>${btn('prev23','Назад')}${btn('next23','Далее')}</div>
    ${config?`<details class="panel"><summary>Где хранится память</summary><p>${$esc(config.folder)}</p><p>Откройте эту папку в Obsidian. Записи базы отражают текст на момент сохранения. ${config.qmd?'QMD обновляет индекс Markdown перед поиском.':'Для поиска по изменениям в Markdown запустите Setup-QMD.cmd. Встроенный поиск работает без него.'}</p></details>`:''}`;
   const phrase=$('phrase23'),engine=$('engine23'),source=$('source23'),status=$('count23');
   click('openTG23',()=>switch23('telegram'));
   click('write23',()=>editor23($('entry23'),config,'',''));
   click('importMD23',()=>$('readMD23').click());
   $('readMD23').onchange=guard(async e=>{
    const f=e.target.files[0];if(!f)return;
    if(f.size>400000)throw Error('Откройте текстовый файл до 400 КБ.');
    const body=await f.text();
    if(body.length>100000)throw Error('Разделите заметку на части до 100 000 символов.');
    if(panel.isConnected)editor23($('entry23'),config,f.name,body)
   });
   let page=0,version=0;
   async function searchPage(num=0){
    const id=++version,mode=engine.value,text=phrase.value.trim();
    const params={text,source:source.value,since:$('since23').value,until:$('until23').value,page:num};
    $('filters23').hidden=mode!=='db';$('pages23').hidden=true;
    $('hits23').replaceChildren();status.textContent='Поиск…';
    let items=[],total=0;
    if(mode==='mini'){
     const idx=new Mini23({fields:['title','text'],storeFields:['title','text']});
     idx.addAll(notes.map((n,id)=>({id,title:n.name,text:n.body})));
     const found=text?idx.search(text,{prefix:true,fuzzy:0.24}):notes.map(n=>({title:n.name,text:n.body}));
     items=found.map(r=>({author:r.title,chat:'Блокнот',excerpt:r.text.slice(0,1500)}));total=items.length
    }else{
     let answer;
     try{answer=mode==='db'?await ask23('search',params):await ask23('qmd',{text,semantic:mode==='vec'})}
     catch(err){if(id===version)status.textContent=err.message;return}
     if(!panel.isConnected||id!==version)return;
     items=answer.items;total=answer.total??items.length;
     if(mode==='db'){
      source.innerHTML='<option value="">Все источники</option>'+answer.sources.map(r=>`<option value="${$esc(r.source)}">${$esc(r.chat)} · ${r.count}</option>`).join('');
      source.value=params.source;
      $('forget23').hidden=!/^[a-f0-9]{64}$/.test(source.value)
     }
    }
    page=num;
    status.textContent='Найдено · '+total+(total>25?'  /  Страница '+(page+1)+' из '+Math.ceil(total/25):'');
    $('pages23').hidden=total<=25;$('next23').disabled=(page+1)*25>=total;$('prev23').disabled=!page;
    results23($('hits23'),items,config)
   }
   click('find23',()=>searchPage());click('prev23',()=>searchPage(page-1));click('next23',()=>searchPage(page+1));
   phrase.onkeydown=e=>{if(e.key==='Enter')$('find23').click()};
   for(const el of [source,engine,$('since23'),$('until23')])el.onchange=guard(()=>searchPage());
   click('forget23',async()=>{
    const key=source.value;
    if(!confirm('Убрать импорт «'+source.selectedOptions[0].textContent+'» из локального поиска? Исходный файл и заметки сохранятся.'))return;
    await ask23('forget',{source:key,confirm:true});source.value='';$('toArtex23').replaceChildren();await searchPage()
   });
   await searchPage()
  }

  function telegram23(panel,config){
   panel.innerHTML=feature23('Telegram Desktop · JSON','Выберите канал или чат','В Telegram Desktop выберите «Экспорт истории чата» и формат JSON. Откройте result.json. Перед импортом можно выбрать один источник.')+
   `<div class="panel stack"><input id="tgFile23" aria-label="Выгрузка Telegram" type="file" accept=".json">
    <small>${config?'До 256 МиБ. При просмотре файл временно читается локальным сервером. В базе сохраняются только тексты, даты, авторы и имена вложений выбранного чата.':'Быстрый просмотр до 16 МиБ в этой вкладке. Для постоянного индекса запустите Mango на ПК.'}</small>
    <div class="row" id="pickChat23" hidden><select class="grow" aria-label="Канал или чат" id="chat23"></select>${btn('load23',config?'Добавить в поиск':'Открыть в этой вкладке','bright')}</div>
    <p id="tgState23" role="status"></p><div class="row">${btn('searchTG23','К поиску в памяти') }<button class="mini" data-go="vault">Файлы и синхронизация</button></div></div>
    <div id="tgOffline23" class="stack"></div>`;
   const status=$('tgState23'),pick=$('chat23'),file=$('tgFile23'),line=$('pickChat23');
   let current,offline=[];
   click('searchTG23',()=>switch23('memory'));
   file.onchange=guard(async()=>{
    current=file.files[0];line.hidden=true;offline=[];$('tgOffline23').replaceChildren();
    if(!current)return;
    if(current.size>(config?256:16)*1024**2){status.textContent='Превышен размер. Выгрузите один чат за меньший период.';return}
    status.textContent='Читаю состав выгрузки…';file.disabled=true;
    try{
     let chats;
     if(config)chats=(await send23('preview',current)).chats;
     else{
      const obj=JSON.parse(await current.text());
      offline=Array.isArray(obj.messages)?[obj]:[...(obj.chats?.list||[]),...(obj.left_chats?.list||[])];
      chats=offline.map((g,i)=>({name:g.name,count:g.messages?.length||0,key:String(i),kind:g.type}))
     }
     if(!chats.length)throw Error('В файле нет чатов Telegram.');
     pick.innerHTML=chats.map(r=>`<option value="${$esc(r.key)}">${$esc(r.name)} · ${r.count}${String(r.kind).includes('channel')?' · канал':''}</option>`).join('');
     line.hidden=false;status.textContent='Источников · '+chats.length+'. Пока ничего не сохранено.'
    }catch(err){status.textContent=err instanceof SyntaxError?'Проверьте формат JSON.':err.message}finally{file.disabled=false}
   });
   click('load23',e=>busy23(e.currentTarget,async()=>{
    if(!config){
     const chat=offline[Number(pick.value)],box=$('tgOffline23');
     box.innerHTML='<input type="search" id="quickTG23" placeholder="Искать в чате" aria-label="Искать в чате"><div class="stack" id="localHits23"></div>';
     function match(){
      const list=[],q=tidy($('quickTG23').value);
      for(const m of chat.messages||[]){
       const body=Array.isArray(m.text)?m.text.map(x=>typeof x==='string'?x:x.text).join(''):String(m.text||'');
       if(!tidy([m.from,body,m.file].join(' ')).includes(q))continue;
       list.push({chat:chat.name,author:m.from,stamp:m.date,mid:String(m.id),excerpt:body.slice(0,1000),media:m.file});
       if(list.length===25)break
      }
      results23($('localHits23'),list,null);status.textContent='Показаны первые 25 совпадений. Постоянный индекс не создаётся.'
     }
     $('quickTG23').oninput=match;match();return
    }
    if(!confirm('Сохранить «'+pick.selectedOptions[0].textContent+'» в локальном поиске? База хранится на диске без шифрования.'))return;
    file.disabled=pick.disabled=true;status.textContent='Индексирую публикации…';
    try{
     const r=await send23('import',current,pick.value);
     status.textContent='Добавлено · '+r.added+'   Обновлено · '+r.updated+'   Без изменений · '+(r.count-r.added-r.updated)
    }catch(err){status.textContent=err.message}finally{file.disabled=pick.disabled=false}
   }))
  }


  function voice23(panel,config){
   panel.innerHTML=feature23('Vosk · русский язык','Голосовые команды','Запишите голос или выберите короткую аудиозапись. Распознавание выполняется на ПК. Аудио не сохраняется. Проверьте текст перед выполнением.')+
    `<div class="panel stack"><div class="row">${btn('speak23','Начать запись','bright')}<input type="file" id="audio23" accept="audio/*" aria-label="Файл записи"></div>
    <small id="voiceStatus23">${config.voice?'Голосовой комплект найден. Длительность до 60 секунд.':'Распакуйте голосовой комплект в папку Mango-Desktop и откройте раздел снова.'}</small>
    <input id="words23" aria-label="Распознанная команда" placeholder="Введите или произнесите команду">
    <div class="actions">${btn('do23','Выполнить команду','bright')}${btn('asNote23','В блокнот')}</div>
    <div class="row" id="examples23"></div></div>`;
   const speak=$('speak23'),audio=$('audio23'),status=$('voiceStatus23'),words=$('words23');
   const actions={'архив':()=>go('vault'),'память':()=>switch23('memory'),'телеграм':()=>switch23('telegram'),'дубликаты':()=>switch23('copies'),'наблюдение':()=>switch23('watch'),'блокнот':()=>go('notes'),'калькулятор':()=>go('calc'),'главная':()=>go('home')};
   for(const k of Object.keys(actions)){
    const b=document.createElement('button');b.className='mini';b.textContent=k;b.onclick=()=>{words.value='открой '+k};$('examples23').append(b)
   }
   click('do23',()=>{
    const key=tidy(words.value).replace(/[.!?,]/g,'').replace(/^(пожалуйста )?(открой |открыть |покажи )?(мой )?/,'');
    if(!Object.hasOwn(actions,key))throw Error('Выберите команду из списка или сохраните текст в блокнот.');
    actions[key]()
   });
   click('asNote23',()=>{if(!words.value.trim())throw Error('Нет текста.');addNote('Голосовая заметка',words.value);go('notes')});
   let recorder,stream,timer,abort=false;
   function release(){clearTimeout(timer);stream?.getTracks().forEach(t=>t.stop());stream=null}
   stop23=()=>{abort=true;if(recorder?.state==='recording')recorder.stop();release()};
   speak.disabled=audio.disabled=!config.voice;
   async function decode(file){
    if(abort)return;
    speak.disabled=audio.disabled=true;status.textContent='Распознаю речь на ПК…';words.value='';
    try{
     if(file.size>12*1024**2)throw Error('Выберите запись до 12 МиБ.');
     const ctx=new OfflineAudioContext(1,16000,16000);
     const buf=await ctx.decodeAudioData(await file.arrayBuffer());
     if(buf.duration>60||buf.duration<.1)throw Error('Нужна запись от 0,1 до 60 секунд.');
     const pcm=new DataView(new ArrayBuffer(buf.length*2));
     for(let channel=0;channel<buf.numberOfChannels;channel++){
      const samples=buf.getChannelData(channel);
      for(let i=0;i<buf.length;i++)pcm.setInt16(i*2,pcm.getInt16(i*2,true)+Math.max(-1,Math.min(1,samples[i]))*32767/buf.numberOfChannels,true)
     }
     if(abort)return;
     const r=await send23('voice',pcm.buffer);
     words.value=r.text;status.textContent=r.text?'Проверьте команду и нажмите «Выполнить».':'Речь не распознана. Попробуйте ещё раз.'
    }catch(e){status.textContent=e.message}finally{speak.disabled=audio.disabled=false}
   }
   audio.onchange=()=>{const f=audio.files[0];audio.value='';if(f)decode(f)};
   click('speak23',async()=>{
    if(recorder?.state==='recording'){recorder.stop();return}
    speak.disabled=true;audio.disabled=true;
    try{
     stream=await navigator.mediaDevices.getUserMedia({audio:true});
     if(abort){release();return}
     const blobs=[];recorder=new MediaRecorder(stream);
     recorder.ondataavailable=e=>blobs.push(e.data);
     recorder.onstop=()=>{release();speak.textContent='Начать запись';if(!abort)decode(new Blob(blobs,{type:recorder.mimeType}))};
     recorder.start();status.textContent='Идёт запись. Нажмите «Остановить» после команды.';speak.textContent='Остановить';speak.disabled=false;
     timer=setTimeout(()=>{if(recorder.state==='recording')recorder.stop()},55000)
    }catch{release();speak.disabled=audio.disabled=false;status.textContent='Микрофон недоступен. Дайте разрешение или выберите аудиофайл.'}
   })
  }

  async function photo23(file){
   const bmp=await createImageBitmap(file,{resizeWidth:9,resizeHeight:8,resizeQuality:'high'});
   const canvas=document.createElement('canvas');canvas.width=9;canvas.height=8;
   const ctx=canvas.getContext('2d');ctx.drawImage(bmp,0,0,9,8);bmp.close();
   const pixels=ctx.getImageData(0,0,9,8).data;
   let hash=0n,level=0;
   const light=i=>pixels[i]*.299+pixels[i+1]*.587+pixels[i+2]*.114;
   for(let y=0;y<8;y++)for(let x=0;x<8;x++){
    const i=(y*9+x)*4;level+=Math.abs(light(i)-light(i+4));
    hash=hash*2n+BigInt(light(i)>light(i+4))
   }
   return level<160?null:hash
  }
  function copies23(panel){
   panel.innerHTML=feature23('Без удаления','Дубликаты и похожие фото','У точных копий совпадают размер и SHA-256. Похожие изображения требуют визуальной проверки. Mango не изменяет оригиналы.')+
    `<div class="panel stack"><div class="row"><input aria-label="Выбор файлов" type="file" id="localFiles23" multiple>
    ${btn('scanVault23','Проверить «Мой архив»')}${btn('scanDir23','Выбрать папку')}<input id="localFolder23" type="file" webkitdirectory multiple hidden></div>
    <label class="row"><input type="checkbox" id="compare23" checked> Сравнивать фотографии по внешнему виду</label>
    <small>До 3000 файлов по 100 МиБ. Для фото — первые 300 изображений JPEG, PNG и WebP до 12 МиБ. Для больших папок на ПК есть Find-Duplicates.cmd.</small>
    <div class="line"><b id="dupeStatus23">Выберите файлы для сравнения</b>${btn('report23','Отчёт .md','mini')}</div></div>
    <div id="matches23" class="stack"></div>`;
   const status=$('dupeStatus23'),box=$('matches23'),report=$('report23');report.disabled=true;
   let list='',running=false;
   click('report23',()=>md23('Проверка файлов',list));
   async function scan(rows){
    if(running||!panel.isConnected)return;
    if(!rows.length||rows.length>3000)throw Error('Выберите от 1 до 3000 файлов.');
    const similar=$('compare23').checked;
    running=true;report.disabled=true;box.replaceChildren();list='';
    const counts=new Map(),groups=new Map(),photos=[],near=[];
    for(const {file} of rows)counts.set(file.size,(counts.get(file.size)||0)+1);
    let skipped=0,omitted=0,limit=0;
    try{
     for(const [i,row] of rows.entries()){
      if(!panel.isConnected)return;
      const f=row.file;status.textContent='Проверяю '+(i+1)+' из '+rows.length;
      if(f.size>100*1024**2){skipped++;continue}
      if(counts.get(f.size)>1){
       const digest=await hash22(await f.arrayBuffer()),key=f.size+'-'+digest;
       if(groups.has(key)){groups.get(key).push(row);continue}
       groups.set(key,[row])
      }
      if(similar&&/^(png|jpeg|jpg|webp)$/.test(ext(f.name))){
       if(f.size>12*1024**2||++limit>300){omitted++;continue}
       let h;
       try{h=await photo23(f)}catch{omitted++;continue}
       if(h==null){omitted++;continue}
       for(const prior of photos){
        let distance=0;
        for(let v=prior.h^h;v&&distance<=6;v&=v-1n)distance++;
        if(distance<=6){near.push([prior.row,row]);break}
       }
       photos.push({h,row})
      }
     }
     if(!panel.isConnected)return;
     let total=0,count=0;
     function show(label,files,pics){
      list+='\n## '+label+'\n'+files.map(x=>'- '+x.path+' · '+size(x.file.size)).join('\n')+'\n';
      if(box.children.length>=100)return;
      const el=document.createElement('div');el.className='stack panel';
      el.innerHTML=`<b>${$esc(label)}</b>`;
      for(const r of files.slice(0,30)){
       const line=document.createElement('div');line.className='row';
       if(pics&&box.children.length<12){
        const img=new Image();img.src=URL.createObjectURL(r.file);urls.push(img.src);img.width=74;img.height=56;img.style.objectFit='contain';line.append(img)
       }
       const name=document.createElement('span');name.className='grow';name.textContent=r.path+' · '+size(r.file.size);line.append(name);el.append(line)
      }
      box.append(el)
     }
     for(const g of groups.values())if(g.length>1){
      count+=g.length-1;total+=g[0].file.size*(g.length-1);show('Точные копии · '+g.length,g,false)
     }
     for(const pair of near)show('Похожее фото · проверьте вручную',pair,true);
     status.textContent='Лишних копий · '+count+'   Объём · '+size(total)+'   Похожих пар · '+near.length+'   Пропущено файлов · '+skipped+'   Без сравнения фото · '+omitted;
     list=status.textContent+'\n'+list;report.disabled=false
    }finally{running=false}
   }
   click('scanVault23',async()=>scan(await vaultTx('readonly',r=>r)));
   click('scanDir23',()=>$('localFolder23').click());
   for(const id of ['localFiles23','localFolder23'])$(id).onchange=guard(e=>{
    const rows=Array.from(e.target.files,file=>({file,path:file.webkitRelativePath||file.name}));e.target.value='';
    return scan(rows)
   })
  }

  function article23(panel,config){
   panel.innerHTML=feature23('Mozilla Readability','Со страницы в заметки','Выберите сохранённую страницу HTML. Mango извлечёт основной текст без выполнения скриптов и загрузки внешних ресурсов.')+
    `<div class="panel stack"><input type="file" id="html23" accept=".htm,.html" aria-label="Страница HTML"><small>HTML в UTF-8 до 4 МиБ. Проверьте текст перед сохранением.</small></div><div id="articleOut23"></div>`;
   $('html23').onchange=guard(async e=>{
    const f=e.target.files[0];if(!f)return;
    if(f.size>4*1024**2)throw Error('Максимум 4 МиБ.');
    const doc=document.implementation.createHTMLDocument('');
    const template=doc.createElement('template');
    template.innerHTML=await f.text();
    if(!panel.isConnected)return;
    template.content.querySelectorAll('script,style,link,iframe,frame,object,embed,base,img,video,audio,source,svg,meta').forEach(n=>n.remove());
    const title=template.content.querySelector('title')?.textContent||f.name;
    doc.title=title;doc.body.replaceChildren(template.content);
    const data=new Reader23(doc,{charThreshold:80,maxElemsToParse:30000,serializer:node=>[...node.querySelectorAll('h1,h2,h3,h4,p,pre,li')].map(n=>n.textContent.trim()).filter(Boolean).join('\n\n')}).parse();
    if(!data?.textContent?.trim())throw Error('Текст статьи не найден.');
    editor23($('articleOut23'),config,data.title||title,data.content||data.textContent.trim())
   })
  }

  async function watch23(panel,config){
   panel.innerHTML=feature23('Фоновая проверка','Изменения на сайтах','Пока запущен локальный сервер Mango, он сравнивает открытые страницы HTTPS без входа и JavaScript. Если указать фразу, проверяется только текст вокруг неё.')+
    `<div class="panel stack"><input id="site23" type="url" placeholder="https://example.org/news" aria-label="Публичный адрес">
    <div class="row"><input id="term23" class="grow" placeholder="Фраза на странице, необязательно" maxlength="120" aria-label="Фраза"><select id="mins23" aria-label="Интервал"><option value="15">15 минут</option><option value="60" selected>Каждый час</option><option value="360">6 часов</option><option value="1440">Раз в день</option></select>
    ${btn('addWatch23','Наблюдать','bright')}</div><small>Не указывайте адреса с токенами. В базе сохраняются URL и фрагменты текста. До 40 страниц.</small>
    ${config.external?btn('external23','Добавить URL в локальный changedetection.io'):'<small>Для дополнительной интеграции changedetection.io задайте ключ на сервере Mango.</small>'}</div>
    <div class="line"><b>Мои страницы</b>${btn('refresh23','Обновить список','mini')}</div><div id="list23" class="stack"></div>`;
   const box=$('list23');
   const stamp=seconds=>seconds?new Date(seconds*1000).toLocaleString('ru'):'—';
   let previous='';
   async function refreshList(){
    const {items}=await ask23('watchlist');
    if(!panel.isConnected||JSON.stringify(items)===previous)return;
    previous=JSON.stringify(items);
    box.innerHTML=items.map((r,i)=>`<div class="stack panel"><b>${$esc(r.url)}</b>
    <small>${r.active?'Каждые '+r.mins+' мин':'Пауза'} · Проверка ${stamp(r.checked)} · Изменения ${stamp(r.changed)}${r.term?' · '+$esc(r.term):''}</small>
    ${r.old?'<p>Было · '+$esc(r.old)+'</p>':''}<p>${$esc(r.sample||(!r.error?'Ожидает проверки':''))}</p>${r.error?'<b class="warning23">'+$esc(r.error)+'</b>':''}
    <div class="actions">${btn('toggle23-'+i,r.active?'Пауза':'Продолжить','mini')}${r.active?btn('check23-'+i,'Проверить','mini'):''}${btn('drop23-'+i,'Убрать','mini')}</div></div>`).join('')||'<p>Пока нет страниц под наблюдением.</p>';
    items.forEach((r,i)=>{
     const run=async op=>{await ask23(op,{id:r.id,enabled:!r.active,confirm:true});await refreshList()};
     click('toggle23-'+i,()=>run('pause'));
     click('check23-'+i,()=>{if(r.checked>Date.now()/1000-30)throw Error('Повторите через 30 секунд после последней проверки.');return run('check')});
     click('drop23-'+i,()=>{if(confirm('Удалить наблюдение и его историю?'))return run('remove')})
    })
   }
   for(const k of ['addWatch23','external23'])click(k,e=>busy23(e.currentTarget,async()=>{
    const url=$('site23').value.trim(),term=$('term23').value,minutes=+$('mins23').value,ext=k==='external23';
    if(!url)throw Error('Добавьте публичную ссылку.');
    if(!confirm((ext?'Передать URL локальному changedetection.io с его настройками?':'Разрешить Mango периодически запрашивать эту страницу?')+'\n'+url))return;
    await ask23(ext?'external':'watch',{url,term,minutes,confirm:true});
    if(ext)notice('Ссылка передана в changedetection.io.');
    if(panel.isConnected){$('site23').value='';$('term23').value='';await refreshList()}
   }));
   click('refresh23',refreshList);
   const timer=setInterval(()=>{if(panel.isConnected)refreshList().catch(()=>{});else clearInterval(timer)},6000);
   stop23=()=>clearInterval(timer);await refreshList()
  }


  const kinds24={rss:'RSS / Atom',github:'Релизы GitHub',youtube:'YouTube',page:'Страница',tgpublic:'Telegram без входа',telegram:'Telegram · мои подписки',local:'Файл или текст'};
  const times24=n=>n?new Date(n*1000).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'—';
  const size24=n=>n>=1048576?(n/1048576).toFixed(1)+' МиБ':Math.ceil(n/1024)+' КиБ';
  const options24=o=>Object.entries(o).map(([k,v])=>`<option value="${$esc(k)}">${$esc(v)}</option>`).join('');
  const mutate24=(op,args)=>ask23(op,{...args,confirm:true});
  const field24=(title,control)=>`<label><small>${title}</small>${control}</label>`;
  let page24='feed',select24='',filter24='',packet24=null;
  function show24(page='feed',id='',project=''){
   page24=page;select24=id;filter24=project;go('hub24')
  }
  async function hub24(){
   const box=$('body');
   box.innerHTML='<div id="center24" class="stack" aria-live="polite">Открываю источники…</div>';
   const root24=$('center24');
   let state=null;
   if(isLoopback)try{state=await ask23('hubState')}catch(err){notice(err.message,true)}
   if(!box.isConnected)return;
   const pages=state?{feed:'Сводка',list:'Источники',create:'＋ Добавить',downloads:'Загрузки',media:'Видео и торренты',options:'Настройки'}:{inbox:'Входящие'};
   if(!Object.hasOwn(pages,page24))page24=Object.keys(pages)[0];
   root24.innerHTML=`<div class="tabbar">${Object.entries(pages).map(([k,s])=>btn('hub-'+k,s,page24===k?'on':'')).join('')}<button data-go="lab23">Память</button></div><div id="hubPanel" class="stack"></div>`;
   for(const k in pages)click('hub-'+k,()=>show24(k));
   const panel=$('hubPanel');
   if(!state)return inbox24(panel);
   if(page24==='media')return media25(panel);
   if(page24==='downloads')return downloads24(panel);
   if(page24==='create')return create24(panel,state);
   if(page24==='options')return optionsHub24(panel,state);
   const sources=state.sources,errors=sources.filter(r=>r.error);
   const metrics=[['Источники',sources.length],['Новые',state.fresh],['Правки',state.edits],['Ошибки',errors.length]];
   panel.innerHTML=`<div class="metrics24">${metrics.map(([k,n],i)=>`<button id="m24-${i}" class="${i===3&&n?'warn24':''}"><small>${k}</small><b>${n}</b></button>`).join('')}</div>
    <div class="line"><small>${state.current?'Идёт сбор · '+$esc(sources.find(r=>r.id===state.current)?.name||''):'На этом компьютере · свободно '+size24(state.free)}${state.problem?' · '+$esc(state.problem):''}</small>
    <div class="row">${btn('reload24','Обновить экран','mini')}${btn('read24','Отметить всё прочитанным','mini')}</div></div>
    <div class="stack" id="stream24"></div>`;
   click('m24-0',()=>show24('list'));click('m24-3',()=>show24('list'));
   for(const i of [1,2])click('m24-'+i,()=>{if(page24==='feed'&&$('period24')){$('period24').value='new';$('go24').click()}else show24('feed')});
   click('reload24',()=>go('hub24'));
   click('read24',async()=>{await mutate24('hubRead',{latest:state.latest});go('hub24')});
   const list=$('stream24');
   if(page24==='list'){
    list.innerHTML=`<div class="line"><h2>Управление источниками</h2>${btn('watchOld24','Наблюдение · '+state.watches.length,'mini')}</div>`+sources.map(s=>`<article class="panel stack">
     <div class="line"><span class="eyebrow">${$esc(s.project)} · ${kinds24[s.kind]}</span><small class="${s.error?'warn24':''}">${s.error?'Ошибка':s.kind==='local'?'Импорт':s.active?'Каждые '+s.minutes+' мин':'На паузе'}</small></div>
     <h3>${$esc(s.name)}</h3>${s.kind==='local'?'':'<small>'+$esc(s.url)+' '+$esc(s.rule)+'</small>'}
     <p>${s.total} записей · ${s.unread} обновлений · ${size24(s.bytes)} текста</p>
     <small>Успешно · ${times24(s.success)} ${s.active?' / Следующая проверка · '+(s.due*1000<=Date.now()?'в очереди':times24(s.due)):''}</small>
     ${s.error?'<p class="warn24">'+$esc(s.error)+'</p>':''}${s.note?'<small>'+$esc(s.note)+'</small>':''}
     <div class="row">${btn('s24-'+s.id,'Записи','mini')}${s.kind==='telegram'?btn('auto25-'+s.id,s.auto25?'Вложения · вкл':'Вложения · выкл','mini'):''}${s.active?btn('check24-'+s.id,'Проверить','mini'):''}${s.kind!=='local'?btn('pause24-'+s.id,s.active?'Пауза':'Продолжить','mini'):''}${btn('drop24-'+s.id,'Убрать','mini')}</div></article>`).join('')+
      state.watches.map(r=>`<div class="panel"><b>Наблюдение</b><p>${$esc(r.url)}</p><small>${$esc(r.error||r.sample||'Нет проверки')}</small></div>`).join('');
    click('watchOld24',()=>switch23('watch'));
    for(const s of sources){
     click('auto25-'+s.id,async()=>{
      if(!s.auto25&&!confirm('Автоматически получать вложения из новых публикаций «'+s.name+'» после первой проверки? Лимит 100 МиБ на одно вложение.'))return;
      await mutate24('mediaAuto',{id:s.id,enabled:!s.auto25});go('hub24')
     });
     click('s24-'+s.id,()=>show24('feed',s.id));
     for(const [k,op] of [['check','hubCheck'],['pause','hubPause'],['drop','hubDrop']])click(k+'24-'+s.id,async()=>{
      if(k==='drop'&&!confirm('Удалить «'+s.name+'» и всю историю этого источника из базы? Отдельные заметки и резервные копии останутся.'))return;
      await mutate24(op,{id:s.id,enabled:!s.active});go('hub24')
     })
    }
    if(!sources.length)list.insertAdjacentHTML('beforeend','<p>Добавьте источник, чтобы начать сбор.</p>');
    return
   }
   const projects=[...new Set(sources.map(s=>s.project))];
   list.innerHTML=`<div class="row"><select id="proj24" aria-label="Проект"><option value="">Все проекты</option>${projects.map(p=>`<option>${$esc(p)}</option>`).join('')}</select>
    <select id="src24" aria-label="Источник"><option value="">Все источники</option>${sources.map(s=>`<option value="${s.id}">${$esc(s.name)}</option>`).join('')}</select>
    <select id="period24" aria-label="Период"><option value="">Всё время</option><option value="new">Непрочитанные</option><option value="24">Сутки</option><option value="168">Неделя</option><option value="720">Месяц</option></select>
    <input class="grow" type="search" id="q24" placeholder="Поиск по истории" aria-label="Поиск по истории">${btn('go24','Найти','bright')}</div>
    <div class="row" id="exports24">${btn('md24','Markdown','mini')}${btn('csv24','CSV','mini')}${btn('json24','JSON','mini')}${btn('print24','PDF · печать','mini')}<small>Экспорт текущей страницы · до 50 версий</small></div>
    <div id="askBox24" class="panel stack" hidden><label>Вопрос по выбранным цитатам<input id="ask24" maxlength="260" value="Что изменилось и какие источники это подтверждают?"></label><div class="row">${btn('artex24','Спросить Artex','bright')}<small id="marked24"></small></div><p id="reply24"></p></div>
    <div id="cards24" class="stack"></div><div class="row">${btn('back24','Назад')}${btn('next24','Дальше')}</div>`;
   $('src24').value=String(select24);$('proj24').value=filter24;
   const cards=$('cards24'),stack=[0];let rows=[],request=0;
   const header=r=>[r.title,r.name,r.project,r.stamp||times24(r.at),'v'+r.version].join(' · ');
   const cite=r=>header(r)+'\n'+(r.link||'Локальная запись № '+r.id)+'\n'+r.body;
   const selected=()=>Array.from(cards.querySelectorAll('input:checked'),el=>rows[+el.value]);
   function marks(){
    const n=selected().length;$('askBox24').hidden=!n;$('marked24').textContent='Выбрано · '+n+' из 5';
   }
   async function load(reset){
    if(reset)stack.splice(1);
    const seq=++request,period=$('period24').value;
    const result=await ask23('hubEvents',{id:$('src24').value,project:$('proj24').value,hours:period==='new'?0:period,unread:period==='new',q:$('q24').value,before:stack.at(-1)});
    if(!cards.isConnected||seq!==request)return;
    rows=result.items;
    $('reply24').textContent='';
    $('back24').hidden=stack.length<2;$('next24').hidden=!result.more;$('exports24').hidden=!rows.length;
    let previous=new Map();
    cards.innerHTML=rows.map((r,i)=>{
     const duplicate=previous.has(r.digest);previous.set(r.digest,r.id);
     const link=r.link&&r.link.startsWith('https://')?`<a target="_blank" rel="noreferrer noopener" href="${$esc(r.link)}">Источник ${ico("arrow",14)}</a>`:'';
     const item=`<article class="panel event24 stack"><div class="line"><span class="eyebrow">${$esc(r.project)} / ${$esc(r.name)}</span><small>${times24(r.at)} · ${r.version===1?'Новая запись':'Правка '+r.version}${r.id>state.read?' ●':''}</small></div>
      <div class="row"><input type="checkbox" id="pick24-${i}" value="${i}"><label for="pick24-${i}"><b>${$esc(r.title)}</b></label></div>
      ${r.previous!=null?'<details><summary>До изменения</summary><p>'+$esc(r.previous)+'</p></details>':''}
      <p>${$esc(r.body.slice(0,520))}</p>${r.body.length>520?'<details><summary>Продолжение</summary><p>'+$esc(r.body.slice(520))+'</p></details>':''}
      <small>${$esc(r.stamp)} ${$esc(r.media)} ${r.copies>1?' · Источников с совпадением '+r.copies:''}</small>
      <div class="row">${link}${isVideo25(r)||r.kind==='telegram'&&r.media?btn('card25-'+i,isVideo25(r)?'Скачать видео':'Получить вложение','mini'):''}${btn('save24-'+i,'В Obsidian','mini')}${btn('shelf24-'+i,'В блокнот','mini')}${standalone?'':btn('webShelf24-'+i,'На мою полку','mini')}</div></article>`;
     return duplicate?'<details><summary>Совпадение · '+$esc(r.name)+'</summary>'+item+'</details>':item
    }).join('')||feature23('Локальная коллекция',sources.length?'Нет записей по выбранным условиям':'Что отслеживать?',sources.length?'Проверьте фильтр или откройте «Источники», чтобы увидеть состояние сбора.':'Нажмите «＋ Добавить». Выберите ленту новостей, репозиторий GitHub, канал или файл. Здесь появятся новые записи и правки.');
    marks();
    rows.forEach((r,i)=>{
     const box=$('pick24-'+i);
     box.onchange=()=>{if(selected().length>5){box.checked=false;notice('Выберите до пяти цитат.')}marks()};
     click('card25-'+i,()=>fromCard25(r));
     click('save24-'+i,async()=>{
      const res=await mutate24('hubMD',{id:r.id});notice((res.conflict?'Исходная заметка сохранена. Версия · ':'Сохранено · ')+res.path)
     });
     click('webShelf24-'+i,async()=>{
      if(!confirm('Сохранить до 4000 символов на «Мою полку» в этом Web Agent?'))return;
      const data=await web24('shelf',JSON.stringify({title:(r.title.slice(0,135)+' · Mango '+r.id),tags:r.project,note:cite(r).slice(0,4000),online:false}),true);
      notice(data.duplicate?'Уже на полке':'Заметка сохранена на полке')
     });
     click('shelf24-'+i,()=>{addNote(r.title.slice(0,85)+'.md',cite(r));notice('В блокноте')})
    })
   }
   click('artex24',e=>busy23(e.target,async()=>{
    const docs=selected(),reply=$('reply24'),question=$('ask24').value.trim();
    if(!docs.length||!question)return;
    const excerpts=docs.map((r,i)=>'['+(i+1)+'] '+cite(r).slice(0,Math.floor(2940/docs.length))).join('\n');
    if(!confirm('Передать выбранные выдержки локальной модели?'))return;
    reply.textContent='Читаю выдержки…';
    try{
     const r=await api('context22',{confirm:true,question:question+' Укажи номера цитат. Не додумывай.',excerpts});
     reply.textContent=(r.answer||'Ответ не получен.')+'\n\n'+docs.map((x,i)=>'['+(i+1)+'] '+cite(x).slice(0,420)).join('\n')
    }catch(e){reply.textContent=e.message}
   }));
   click('go24',()=>load(true));click('next24',()=>{stack.push(rows.at(-1).id);return load(false)});
   click('back24',()=>{stack.pop();return load(false)});
   $('q24').onkeydown=e=>{if(e.key==='Enter')$('go24').click()};
   for(const key of ['proj24','src24','period24'])$(key).onchange=guard(()=>load(true));
   const save=(name,text)=>downloadFile(new Blob([text],{type:'text/plain;charset=utf-8'}),'Mango-Sources.'+name);
   click('json24',()=>save('json',JSON.stringify(rows,null,2)));
   click('md24',()=>save('md','# Сводка Mango\n\n'+rows.map(r=>'    '+cite(r).replaceAll('\n','\n    ')).join('\n\n')));
   click('csv24',()=>{
    const cell=s=>'"'+(/^\s*[=+\-@]/.test(String(s))?"'":'')+String(s).replaceAll('"','""')+'"';
    const keys=['id','project','name','title','body','link','stamp','version','at'];
    save('csv','\ufeff'+[keys.join(','),...rows.map(r=>keys.map(k=>cell(r[k])).join(','))].join('\r\n'))
   });
   click('print24',()=>window.print());
   await load(true)
  }
  function optionsHub24(panel,s){
   panel.innerHTML=feature23('Разрешения','Что может делать Mango','Читает только добавленные источники. Проверки идут при запущенном сервере. Клиент Telegram не отправляет сообщения при сборе. Архивный обмен настраивается отдельно.')+
   `<div class="panel stack"><label><input type="checkbox" id="daily24" ${s.digest?'checked':''}> Сохранять сводку в Markdown каждый день после 08:00 по часам ПК</label>
    <label><input type="checkbox" id="auto24" ${s.backup?'checked':''}> Ежедневно создавать копию базы на диске (пауза после 7 копий)</label><p>Папка Obsidian · ${$esc(s.folder)}</p>
    <small>Копии содержат тексты и адреса в открытом виде. Остаются на ПК до ручного удаления. Загрузки и файлы Markdown копируйте отдельно.</small>
    <div class="row">${btn('apply24','Сохранить','bright')}${btn('copy24','Копия базы сейчас')}</div><p id="info24"></p></div>
    <div class="line"><h3>Проекты и источники</h3><small>Нажмите на проект, чтобы отфильтровать сводку</small></div><div id="tree24" class="stack"></div>`;
   click('apply24',async()=>{await mutate24('hubSettings',{digest:$('daily24').checked,backup:$('auto24').checked});notice('Настройки сохранены')});
   click('copy24',e=>busy23(e.target,async()=>{const r=await mutate24('hubBackup');$('info24').textContent='Проверенная копия · '+r.count+' записей · '+r.path}));
   [...new Set(s.sources.map(v=>v.project))].forEach((name,i)=>{
    $('tree24').insertAdjacentHTML('beforeend',`<div class="row">${btn('tree24-'+i,$esc(name))} → ${s.sources.filter(v=>v.project===name).map(v=>$esc(v.name)).join(' · ')}</div>`);
    click('tree24-'+i,()=>show24('feed','',name))
   })
  }

  async function web24(route,body,json=false){
   const res=await fetch('api/'+route,{method:'POST',headers:{'X-Mango':'1',...(json?{'Content-Type':'application/json'}:{})},body,signal});
   const data=await res.json();if(!res.ok)throw Error(data.detail||'Не удалось получить данные');return data
  }
  function create24(panel,state){
   const names={rss:'https://blog.python.org/feeds/posts/default',github:'FortoGraphy/prism-download-manager',youtube:'@канал, UC… или ссылка на канал',tgpublic:'@telegram',telegram:'@имя_канала',page:'https://example.org/product',local:'Имя коллекции, например «Исследования»'};
   const tips={rss:'Прямая ссылка на RSS или Atom, до 500 записей. Подходит и для открытых лент других сервисов.',github:'При подключении появятся 5 последних релизов. Mango не запускает файлы.',youtube:'Собираются названия, описания и ссылки из публичной ленты, если она доступна в вашей сети.',tgpublic:'Последние публикации из открытой веб-ленты t.me/s без входа. Сохраняются текст и ссылки.',telegram:'Выполните Connect-Telegram.cmd на ПК. Пункт 3 позволяет читать каналы без архива. До 100 записей при подключении. Автозагрузку новых вложений можно включить в источниках.',page:'Статический HTML. Укажите один элемент и проверьте пример. Для цены нужна валюта после числа.',local:'Вставьте текст или выберите документ. Для JSON и CSV используйте поля id, title, body, url, date. Файлы остаются на устройстве.'};
   panel.innerHTML=`<div class="panel stack">
    <h2>Добавить источник</h2>
    <div class="builder22">${field24('Тип','<select id="kind24">'+options24(kinds24)+'</select>')}${field24('Проект','<input id="project24" maxlength="60" placeholder="Общее">')}</div>
    <div class="row" id="channels25" hidden>${btn('mine25','Мои подписки','mini')}<select id="sub25" aria-label="Доступные каналы" hidden></select></div>
    <p id="tip24"></p><input id="address24" aria-label="Адрес или имя" maxlength="1600">
    <div class="builder22">${field24('Название','<input id="name24" maxlength="100" placeholder="По адресу источника">')}${field24('Проверять','<select id="mins24"><option value="60">Каждый час</option><option value="15">Каждые 15 минут</option><option value="360">Каждые 6 часов</option><option value="1440">Раз в сутки</option></select>')}</div>
    <div id="pattern24" class="row" hidden><input id="rule24" class="grow" placeholder=".price, #version или h1" aria-label="Элемент"><select id="field24" aria-label="Тип значения">${options24({text:'Текст',version:'Версия',price:'Цена'})}</select>${btn('choose24','Выбрать со страницы')}${btn('preview24','Проверить образец')}</div>
    <select hidden id="samples24" aria-label="Пример со страницы"></select>
    <div id="file24" class="stack" hidden><div class="row"><input type="file" id="in24" class="grow"><select id="fmt24" aria-label="Формат">${options24({text:'Текст',feed:'RSS / Atom',json:'JSON',csv:'CSV'})}</select></div>
     <textarea rows="5" id="raw24" aria-label="Материал" placeholder="Вставьте текст или содержимое таблицы"></textarea>
     ${btn('fromNotes24','Взять заметки и документы архива','mini')}<small>В базу копируется только извлечённый текст. Проверьте данные перед импортом.</small></div>
    <div class="row">${btn('add24','Подключить','bright')}${btn('cancel24','Отмена')}</div><p id="sample24" role="status"></p></div>`;
   const kind=$('kind24'),sample=$('sample24'),addr=$('address24'),raw=$('raw24'),fmt=$('fmt24');
   const change=()=>{
    const local=kind.value==='local';$('samples24').hidden=true;
    $('pattern24').hidden=kind.value!=='page';$('file24').hidden=!local;$('mins24').parentElement.hidden=local;
    $('channels25').hidden=kind.value!=='telegram';
    $('tip24').textContent=tips[kind.value];addr.placeholder=names[kind.value];addr.value='';sample.textContent='';
    $('add24').textContent=local?'Импортировать':'Подключить'
   };
   kind.onchange=change;change();telegram25(kind,addr);
   $('in24').onchange=guard(async()=>{
    let f=$('in24').files[0];if(!f)return;
    addr.value=f.name;raw.value='';sample.textContent='Читаю файл…';
    if(/\.mango24\.json$/i.test(f.name)){
     const packet=await unpack24(f);
     sample.textContent='Целостность проверена. Файл · '+packet.name;
     if(standalone&&!plain(packet.name)&&!office(packet.name)&&ext(packet.name)!=='pdf'){
      if(confirm('Поместить '+packet.name+' в архив? При включённой синхронизации архив передаётся в Telegram.'))await saveVault([{path:packet.name,file:packet}],'inbox24');
      return
     }
     f=packet;addr.value=packet.name
    }
    if(/\.(png|jpe?g|webp|ogg|wav|mp3|mp4|webm|m4a)$/i.test(f.name)){
     if(standalone){sample.textContent='Для разбора медиа откройте локальный Web Agent с модулями OCR или Whisper.';return}
     if(!confirm('Обработать выбранный файл на локальном сервере Web Agent?')){sample.textContent='Отменено';return}
     const formData=new FormData();formData.append('file',f);formData.append('summarize','false');
     try{
      const result=await web24('knowledge/material',formData);
      const chunks=result.text.match(/[\s\S]{1,19000}/g)||[];
      raw.value=JSON.stringify(chunks.map((body,i)=>({id:'part-'+i,title:f.name+' · '+(i+1),media:f.name,body})));
      fmt.value='json';sample.textContent=result.detail
     }catch(err){sample.textContent=err.message}
     return
    }
    if(office(f.name)||ext(f.name)==='pdf'){
     const text=await extract(f),parts=[];
     const pages=ext(f.name)==='pdf'?text.trimEnd().split('\n'):[text];
     pages.forEach((body,i)=>{for(let j=0;j<body.length;j+=19000)parts.push({id:i+'-'+j,title:f.name+' · '+(ext(f.name)==='pdf'?'стр. ':'часть ')+(i+1),body:body.slice(j,j+19000)})});
     raw.value=JSON.stringify(parts);fmt.value='json';
    }else{
     if(f.size>1500000)throw Error('Файл больше 1,5 МБ.');
     raw.value=(await f.text()).replace(/^\uFEFF/,'');
     fmt.value=({rss:'feed',atom:'feed',xml:'feed',csv:'csv',json:'json'})[ext(f.name)]||'text'
    }
    sample.textContent='Готово к проверке · '+raw.value.length+' символов. PDF читается до 60 страниц.'
   });
   click('fromNotes24',e=>busy23(e.target,async()=>{
    const docs=notes.filter(n=>n.body.trim()).map(n=>({id:'note:'+n.name,title:n.name,body:n.body}));
    let skipped=0;
    for(const r of await vaultTx('readonly',r=>r)){
     if(!plain(r.name)&&!office(r.name)&&ext(r.name)!=='pdf')continue;
     try{const body=await extract(r.file);if(body)docs.push({id:'file:'+r.path,title:r.path,body})}catch{skipped++}
     if(docs.length>500||docs.reduce((a,d)=>a+d.body.length,0)>1500000)throw Error('Выберите документы по одному. Общий объём слишком большой.')
    }
    if(!docs.length)throw Error('Нет подходящих документов.');
    addr.value='Моя полка';raw.value=JSON.stringify(docs);fmt.value='json';
    sample.textContent='Для проверки · '+docs.length+' документов. Пропущено · '+skipped
   }));
   const form=()=>({kind:kind.value,address:addr.value,name:$('name24').value,project:$('project24').value,minutes:$('mins24').value,
    rule:$('rule24').value,field:$('field24').value,format:fmt.value,content:kind.value==='local'?raw.value:''});
   click('choose24',e=>busy23(e.target,async()=>{
    const menu=$('samples24');
    menu.hidden=true;sample.textContent='Ищу элементы…';
    try{
     const {samples}=await mutate24('hubSamples',form());
     if(!samples.length)throw Error('Нет подходящих элементов. Введите тег вручную.');
     menu.innerHTML='<option value="">Выберите пример текста</option>'+samples.map(([k,v])=>`<option value="${$esc(k)}">${$esc(k+' · '+v)}</option>`).join('');
     menu.hidden=false;sample.textContent='Выберите поле. Проверка покажет первое совпадение.';
     menu.onchange=()=>{$('rule24').value=menu.value;if(menu.value)$('preview24').click()}
    }catch(err){sample.textContent=err.message}
   }));
   click('preview24',e=>busy23(e.target,async()=>{
    sample.textContent='Читаю страницу…';
    try{sample.textContent=(await mutate24('hubPreview',form())).sample}catch(ex){sample.textContent=ex.message}
   }));
   click('add24',e=>busy23(e.target,async()=>{
    const d=form();
    if(d.kind!=='local'&&!confirm('Разрешить регулярное чтение '+d.address+' на этом ПК? Адрес сохранится в базе. Не используйте ссылки с паролями и токенами.'))return;
    try{
     const r=await mutate24('hubAdd',d);
     if(d.kind==='local'){show24('feed',r.id);notice('Добавлено · '+r.added+'   Правок · '+r.edited)}
     else{show24('list');notice('Источник добавлен в очередь. Обновите экран после проверки.')}
    }catch(err){sample.textContent=err.message}
   }));
   click('cancel24',()=>show24('list'))
  }

  async function downloads24(panel){
   panel.innerHTML=feature23('Менеджер загрузок','Скачать на этот компьютер','Прямая HTTPS-ссылка до 2 ГиБ. Докачка доступна при поддержке диапазонов и строгого ETag. Без них повтор начнётся с нуля.')+
    `<div class="panel stack"><input type="url" aria-label="Ссылка на файл" id="urlDL" placeholder="https://…/file.zip">
     <div class="row"><input class="grow" id="hashDL" aria-label="SHA-256" placeholder="Ожидаемый SHA-256, если есть" maxlength="64">
      <select id="lanesDL" aria-label="Соединения"><option value="1">1 поток</option><option value="2" selected>2 потока</option><option value="4">4 потока</option></select>
      ${btn('addDL','В очередь','bright')}</div><small id="folderDL"></small></div><div id="jobsDL" class="stack"></div>`;
   const box=$('jobsDL');
   const status={queued:'В очереди',running:'Загрузка',paused:'Пауза',error:'Ошибка',done:'Готово'};
   let timer,last='',loading=false;
   async function update(){
    if(!box.isConnected||loading)return;
    loading=true;
    try{
     const data=await ask23('dlList');
     if(!box.isConnected||last===JSON.stringify(data))return;
     last=JSON.stringify(data);
     $('folderDL').textContent=data.problem||'Папка · '+data.folder;
     box.innerHTML=data.items.map(j=>`<div class="panel stack">
      <div class="line"><b>${j.id}-${$esc(j.name)}</b><span class="eyebrow">${status[j.status]}</span></div>
      <progress value="${j.done}" max="${j.total||1}"></progress>
      <small>${size24(j.done)} / ${j.total?size24(j.total):'—'} · ${j.resume?'Доступна докачка · до '+j.threads+' соединений':'Без докачки'}</small>
      ${j.digest?'<small>SHA-256 · '+$esc(j.digest)+'</small>':''}${j.error?'<p class="warn24">'+$esc(j.error)+'</p>':''}
      <div class="row">${['queued','running'].includes(j.status)?btn('pauseDL'+j.id,'Пауза'):((j.status==='done'?'':btn('resumeDL'+j.id,j.resume?'Продолжить':'Начать заново'))+btn('dropDL'+j.id,'Убрать из очереди','mini'))}</div></div>`).join('')||'<p>Загрузок пока нет. Mango сохраняет файлы на диске и не запускает их.</p>';
     for(const j of data.items)for(const [key,op] of [['pause','dlPause'],['resume','dlResume'],['drop','dlForget']])click(key+'DL'+j.id,async()=>{
      if(key==='drop'&&!confirm('Убрать запись и незавершённую часть? Готовый файл останется на диске.'))return;
      await mutate24(op,{id:j.id});await update()
     })
    }finally{loading=false}
   }
   click('addDL',e=>busy23(e.target,async()=>{
    if(!confirm('Скачать файл? До завершения ссылка хранится локально. Не вводите секреты.'))return;
    await mutate24('dlAdd',{url:$('urlDL').value.trim(),sha:$('hashDL').value,threads:$('lanesDL').value});
    $('urlDL').value='';$('hashDL').value='';await update()
   }));
   timer=setInterval(guard(update),1600);stop23=()=>clearInterval(timer);await update()
  }

  const hash24=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
  async function unpack24(f){
   if(f.size>17000000)throw Error('Пакет слишком большой.');
   const data=JSON.parse(await f.text());
   if(data.version!==24||typeof data.name!=='string'||!validPath(data.name)||/[\\/]/.test(data.name))throw Error('Проверьте имя и формат пакета.');
   const bytes=Uint8Array.from(atob(data.content),c=>c.charCodeAt(0));
   if(await hash24(bytes)!==data.sha)throw Error('Пакет повреждён.');
   return new File([bytes],data.name,{type:'application/octet-stream'})
  }
  function inbox24(panel){
   panel.innerHTML=feature23('Локальные входящие','Передать на компьютер','Выберите файл до 12 МиБ или поделитесь им из Android. Сохраните пакет и откройте его в Mango на ПК через «Источники → Добавить → Файл или текст». Сетевой сбор и очередь загрузок доступны в локальном сервере ПК.')+
    `<div class="stack panel"><input type="file" id="inbox24"><p id="packet24"></p><div class="row">${btn('pack24','Выгрузить пакет','bright')}${btn('keep24','В мой архив')}</div></div>`;
   const state=()=>{$('packet24').textContent=packet24?packet24.name+' · '+size24(packet24.size):'Ничего не выбрано';$('pack24').disabled=$('keep24').disabled=!packet24};
   state();
   $('inbox24').onchange=()=>{packet24=$('inbox24').files[0];state()};
   click('keep24',async()=>{await saveVault([{path:packet24.name,file:packet24}],'inbox24')});
   click('pack24',async()=>{
    const f=packet24;
    if(f.size>12*1048576)throw Error('Предел пакета 12 МиБ.');
    const bytes=new Uint8Array(await f.arrayBuffer()),chunks=[];
    for(let i=0;i<bytes.length;i+=32768)chunks.push(String.fromCharCode(...bytes.subarray(i,i+32768)));
    const content=btoa(chunks.join('')),sha=await hash24(bytes);
    downloadFile(new Blob([JSON.stringify({version:24,sha,content,name:f.name})]),'Inbox.mango24.json')
   })
  }
  if(fileOnly&&window.MangoFiles)window.mangoReceive24=(name,encoded)=>{
   const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
   packet24=new File([bytes],name);show24('inbox')
  };


  let pending25='';
  const isVideo25=r=>r.kind==='youtube'||(r.kind==='local'&&/^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}$/.test(r.link));
  async function fromCard25(r){
    if(isVideo25(r))pending25=r.link;
    else{
      if(!confirm('Получить вложение «'+r.media+'» из этой записи Telegram на компьютер?'))return;
      await mutate24('mediaAdd',{kind:'telegram',event:r.id})
    }
    show24('media')
  }
  function telegram25(kind,addr){
    const box=$('channels25'),menu=$('sub25');
    click('mine25',e=>busy23(e.target,async()=>{
      const {channels}=await mutate24('mediaChannels');
      if(!box.isConnected||kind.value!=='telegram')return;
      if(!channels.length)throw Error('Нет доступных каналов без ограничения сохранения.');
      menu.innerHTML='<option value="">Выбрать канал · '+channels.length+'</option>'+channels.map(c=>`<option value="${$esc(c.url)}">${$esc(c.name)}</option>`).join('');
      menu.hidden=false;
      menu.onchange=()=>{addr.value=menu.value;$('name24').value=menu.value?menu.selectedOptions[0].textContent:''}
    }))
  }
  async function takeout25(file,label){
    if(!file)return;
    if(file.size>96*1024*1024)throw Error('Выберите JSON до 96 МиБ.');
    let list;
    try{list=JSON.parse((await file.text()).replace(/^\uFEFF/,''))}catch{}
    if(!Array.isArray(list))throw Error('Нужен файл watch-history.json из Google Takeout.');
    const rows=[];
    for(const item of list){
      let u;try{u=new URL(item?.titleUrl)}catch{continue}
      const vid=u.searchParams.get('v');
      if(u.protocol!=='https:'||!['www.youtube.com','m.youtube.com','youtube.com','music.youtube.com'].includes(u.hostname)||u.pathname!=='/watch'||!/^[\w-]{11}$/.test(vid||''))continue;
      const time=String(item.time||'').slice(0,40);
      rows.push({id:vid+'-'+time,url:'https://www.youtube.com/watch?v='+vid,title:String(item.title||vid).slice(0,250),body:String(item.subtitles?.[0]?.name||'').slice(0,150),date:time})
    }
    if(!rows.length)throw Error('Нет записей с адресами роликов.');
    if(!confirm('Сохранить историю YouTube в локальной базе и её резервных копиях? Записей со ссылками · '+rows.length))return;
    let id;
    for(let start=0;start<rows.length;start+=350){
      if(!label.isConnected)return;
      label.textContent='Импортирую · '+start+' из '+rows.length;
      const res=await mutate24('hubAdd',{kind:'local',name:'История YouTube',address:'YouTube Takeout',project:'YouTube',format:'json',content:JSON.stringify(rows.slice(start,start+350))});
      id=res.id
    }
    show24('feed',id)
  }
  async function media25(panel){
    panel.innerHTML=`<div class="panel stack media25">
      <div class="line"><h2>Видео и торренты</h2><small id="tools25">Проверяю модули…</small></div>
      <div class="row">${btn('video25','Видео и аудио','on')}${btn('torrent25','BitTorrent')}${btn('history25','История YouTube')}</div>
      <div class="stack" id="v25">
       <div class="row"><input class="grow" type="url" id="url25" aria-label="Адрес видео" placeholder="YouTube, Shorts или прямая ссылка HTTPS">
        <select aria-label="Формат" id="fmt25"><option value="video">Видео · до 1080p</option><option value="mp3">Аудио · MP3</option></select>
        ${btn('addV25','Скачать','bright')}</div>
       <small>Один открытый ролик YouTube или медиафайл до 2 ГиБ. Используйте материалы, которые вам разрешено сохранять. Без входа в аккаунт.</small>
      </div>
      <div id="t25" hidden class="stack">
       <input id="magnet25" aria-label="Magnet-ссылка" placeholder="magnet:?xt=urn:btih:…">
       <label>Или откройте файл .torrent до 1 МиБ<input type="file" id="file25" accept=".torrent"></label>
       <div id="pick25" class="stack"></div>
       <div class="line"><small>До 16 ГиБ. Для magnet загружается вся раздача.</small>${btn('addT25','Начать загрузку','bright')}</div>
      </div>
      <div id="h25" hidden class="stack">
       <p>Выберите watch-history.json из экспорта Google Takeout. Заголовки, каналы, время и ссылки попадут в поиск Mango. Видео автоматически не скачиваются.</p>
       <input type="file" id="takeout25" accept=".json" aria-label="История YouTube JSON"><small id="count25"></small>
      </div>
     </div>
     <div id="player25" class="stack" hidden></div>
     <div class="line"><h3 id="label25">Очередь</h3>${btn('refresh25','Обновить','mini')}</div>
     <small id="folder25"></small><div class="stack" id="jobs25"></div>`;
    const jobs=$('jobs25'),player=$('player25'),pick=$('pick25'),url=$('url25'),mag=$('magnet25'),file=$('file25');
    const tabs={video25:'v25',torrent25:'t25',history25:'h25'};
    for(const key in tabs)click(key,()=>{for(const k in tabs){$(tabs[k]).hidden=k!==key;$(k).classList.toggle('on',k===key)}});
    url.value=pending25;pending25='';
    $('takeout25').onchange=guard(e=>takeout25(e.target.files[0],$('count25')));
    const p2p=()=>confirm('Во время загрузки другие участники видят ваш IP и могут получать части файлов. После завершения обмен остановится. Разрешить P2P для этой раздачи?');
    let torrent='',busy=false,rendered='',seq=0,working=false;
    const reset=()=>{seq++;torrent='';pick.replaceChildren()};
    mag.oninput=()=>{reset();file.value=''};
    file.onchange=guard(async()=>{
      reset();const f=file.files[0],s=seq;if(!f)return;
      mag.value='';
      if(f.size>1024*1024)throw Error('Максимальный размер .torrent — 1 МиБ.');
      const bytes=new Uint8Array(await f.arrayBuffer());
      let raw='';for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
      const encoded=btoa(raw),{files}=await mutate24('mediaProbe',{torrent:encoded});
      if(!pick.isConnected||s!==seq)return;
      torrent=encoded;
      pick.innerHTML=`<div class="line"><b id="size25"></b><div class="row">${btn('all25','Все','mini')}${btn('none25','Снять выбор','mini')}</div></div><div class="files25">${files.map(f=>`<label class="row"><input type="checkbox" value="${f.id}" checked><span class="grow">${$esc(f.name)}</span><small>${size(f.size)}</small></label>`).join('')}</div>`;
      const checks=Array.from(pick.querySelectorAll('input'));
      const total=()=>{$('size25').textContent='Выбрано · '+checks.filter(c=>c.checked).length+' / '+files.length+' · '+size(checks.reduce((a,c,i)=>a+(c.checked?files[i].size:0),0))};
      for(const k of ['all','none'])click(k+'25',()=>{checks.forEach(c=>c.checked=k==='all');total()});
      pick.onchange=total;total()
    });
    click('addT25',e=>busy23(e.target,async()=>{
      const magnet=mag.value.trim(),files=torrent?Array.from(pick.querySelectorAll('input:checked'),x=>Number(x.value)):undefined;
      if(!magnet&&!files?.length)throw Error('Вставьте magnet или выберите файлы раздачи.');
      if(!p2p())return;
      await mutate24('mediaAdd',{kind:'torrent',magnet,torrent,files,p2p:true});
      mag.value='';file.value='';reset();await refresh()
    }));
    click('addV25',e=>busy23(e.target,async()=>{
      if(!url.value.trim())throw Error('Введите ссылку на видео.');
      await mutate24('mediaAdd',{kind:'video',url:url.value.trim(),fmt:$('fmt25').value});
      url.value='';await refresh()
    }));
    const names={running:'Загрузка',queued:'В очереди',done:'Готово',error:'Ошибка',paused:'Пауза'};
    const source=f=>(standalone?'/media25/':'media25/')+encodeURIComponent(f.token);
    async function refresh(){
      if(busy||!jobs.isConnected)return;
      busy=true;
      try{
        const {features:f,folder,jobs:list}=await ask23('mediaList');
        if(!jobs.isConnected)return;
        working=list.some(j=>['running','queued'].includes(j.state));
        $('tools25').textContent=[['torrent','BitTorrent'],['youtube','yt-dlp'],['ffmpeg','FFmpeg'],['js','JS']].map(([k,n])=>n+(f[k]?' ✓':' · нет')).join('   ');
        $('folder25').textContent=folder;
        $('label25').textContent='Очередь · '+list.length;
        const value=JSON.stringify(list);if(value===rendered)return;rendered=value;
        jobs.innerHTML=list.map((j,i)=>{
          const active=['running','queued'].includes(j.state);
          return `<article class="panel stack media25"><div class="line"><b>${$esc(j.name)}</b><span class="eyebrow">${names[j.state]}</span></div>
           <small class="${j.state==='error'?'warn24':''}">${$esc(j.note)} · ${size(j.got)}${j.total?' / '+size(j.total):''}</small>
           ${active?`<progress aria-label="Получено" ${j.total?'max="'+j.total+'" value="'+j.got+'"':''}></progress>`:''}
           ${j.state==='done'?`<small>Папка · ${$esc(j.id)}</small>`:''}
           ${j.files.map((v,n)=>`<div class="row">${v.mime?btn('play25-'+i+'-'+n,'Смотреть / слушать','mini'):''}<a download="${$esc(v.name.split(/[\\/]/).pop())}" href="${source(v)}">Сохранить копию · ${$esc(v.name)}</a></div>`).join('')}
           <div class="row">${active?btn('pause25-'+i,'Пауза','mini'):(j.state==='done'?'':btn('resume25-'+i,j.state==='error'?'Повторить':'Продолжить','mini'))+btn('forget25-'+i,'Убрать из списка','mini')}</div></article>`
        }).join('')||'<p>Здесь появятся загрузки. Файлы сохраняются в отдельной папке для каждого задания.</p>';
        list.forEach((j,i)=>{
          for(const k of ['Pause','Resume','Forget'])click(k.toLowerCase()+'25-'+i,async()=>{
            if(k==='Resume'&&j.kind==='torrent'&&!p2p())return;
            if(k==='Forget'&&!confirm('Убрать запись? Файлы на диске останутся.'))return;
            await mutate24('media'+k,{id:j.id,p2p:true});await refresh()
          });
          j.files.forEach((v,n)=>click('play25-'+i+'-'+n,()=>{
            player.hidden=false;
            const node=document.createElement(v.mime.startsWith('audio/')?'audio':'video');
            node.controls=true;node.playsInline=true;node.src=source(v);
            player.innerHTML=`<div class="line"><b>${$esc(v.name)}</b>${btn('close25','Закрыть','mini')}</div>`;
            player.append(node);player.scrollIntoView({block:'nearest'});
            node.onerror=()=>notice('Проверьте файл и поддержку кодека в браузере.',true);
            node.play().catch(()=>{});
            click('close25',()=>{player.replaceChildren();player.hidden=true})
          }))
        })
      }finally{busy=false}
    }
    click('refresh25',refresh);
    let ticks=0;
    const timer=setInterval(guard(()=>{if(working||++ticks%6===0)return refresh()}),1500);
    stop23=()=>{clearInterval(timer);player.replaceChildren()};
    await refresh()
  }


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
