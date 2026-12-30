/* Mango 32.3 · local tools share one atomic snapshot, separate from the 32.2 ledger. */
(function(){
'use strict';
const format='mango-suite-323', limit=8*1024**2;
const names={ops:'Закупки и склад',sales:'Авитолог',studio:'Фотостудия',docs:'Справочник',projects:'Веб-проекты',tables:'Таблицы',browser:'Чтение'};
const about={ops:'Поставщики, приёмка товара и штрихкоды',sales:'Объявления, конкуренты, сделки и прибыль',studio:'Снимки товаров, текст и видеокарточки',docs:'Поиск в документации и примеры для агента',projects:'Проверка страниц, версии и сборка сайта',tables:'Локальные базы, структура и правка CSV',browser:'Сохранённые страницы без скриптов и рекламы'};
const paths={ops:'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M7 5l9 5',sales:'M3 4h3l3 11h10l2-8H7M10 20h.1M18 20h.1',studio:'M3 5h18v14H3zM3 17l6-7 5 6 3-4 4 5M16 8h.1',docs:'M12 6Q6 3 2 5v15q4-2 10 0 6-2 10 0V5q-4-2-10 1v14',projects:'M7 6l-5 6 5 6M17 6l5 6-5 6M14 3l-4 18',tables:'M3 4h18v16H3zM3 9h18M3 15h18M10 9v11',browser:'M3 4h18v16H3zM3 9h18M6 6.5h.1M7 13h10M7 16h7',hub:'M4 12h.1M12 12h.1M20 12h.1'};
const keys=Object.keys(names), native=window.MangoSuite;
const clone=v=>JSON.parse(JSON.stringify(v));
const size=v=>new Blob([JSON.stringify(v)]).size;
const uid=()=>Array.from(crypto.getRandomValues(new Uint8Array(12)),v=>v.toString(16).padStart(2,'0')).join('');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=k=>`<span class="mark323 ${k}"><svg viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" stroke-width="${k==='hub'?3.3:1.9}" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]}"/></svg></span>`;
const card=(k,full=false)=>`<button type="button" data-do="tools" data-id="${k}">${icon(k)}<span>${names[k]||'Все инструменты'}${full?'<small>'+about[k]+'</small>':''}</span></button>`;
const btn=(a,label,id='',c='')=>`<button type="button" data-task="${a}" data-key="${esc(id)}" class="${c}">${esc(label)}</button>`;
const ensure=(ok,msg='Повреждён файл инструментов. Запись отменена.')=>{if(!ok)throw Error(msg)};
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v);
const str=(v,max=500000)=>typeof v==='string'&&v.length<=max;
const nonempty=(v,max=160)=>str(v,max)&&v.trim().length;
const date=t=>new Date(t).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
const $=s=>document.querySelector(s);
let state,rev,ui,opened='',busy=false,failure='',focusRow,margin;
function check(s){
  ensure(obj(s)&&s.format===format&&Object.keys(s).length===(s.ops===undefined?7:8)&&keys.every(k=>obj(s[k])||k==='ops'&&s.ops===undefined));
  ensure(size(s)<=limit,'Суммарный объём инструментов превышает 8 МиБ. Сохраните копию и уменьшите объём записей.');
  if(s.ops)MangoOps.validate(s.ops);
  if(Object.keys(s.sales).length){ensure(window.MangoSales?.validate,'Модуль продаж не загружен.');MangoSales.validate(s.sales)}
  if(Object.keys(s.studio).length&&window.MangoStudio?.validate)MangoStudio.validate(s.studio);
  for(const k of ['docs','browser','tables','projects']){
    if(!Object.keys(s[k]).length)continue;
    const rows=s[k].items;
    ensure(Array.isArray(rows)&&rows.length<=1000);
    const ids=new Set();
    for(const r of rows){
      ensure(obj(r)&&typeof r.id==='string'&&/^[a-f0-9]{24}$/.test(r.id)&&!ids.has(r.id)&&nonempty(r.title)&&Number.isSafeInteger(r.time)&&r.time>0&&r.time<=8640000000000000);
      ids.add(r.id);
      if(k==='tables'){
        ensure(Array.isArray(r.columns)&&r.columns.length>0&&r.columns.length<=50&&r.columns.every(v=>nonempty(v,120))&&new Set(r.columns.map(x=>x.trim().toLowerCase())).size===r.columns.length,'Нужны уникальные заголовки для 1–50 столбцов.');
        ensure(Array.isArray(r.rows)&&r.rows.length<=10000&&r.rows.every(row=>Array.isArray(row)&&row.length===r.columns.length&&row.every(v=>str(v,20000))),'Проверьте число полей. До 10 000 строк и 20 000 символов в ячейке.');
      }else{
        ensure(nonempty(r.body,500000),'Текст должен содержать от 1 до 500 000 символов.');
        if(k==='docs')ensure(str(r.version,80));
        if(k==='projects')ensure(Array.isArray(r.versions)&&r.versions.length<=8&&r.versions.every(v=>obj(v)&&nonempty(v.body,500000)&&nonempty(v.title)&&Number.isSafeInteger(v.time)));
      }
    }
  }
  return s;
}
async function init(){
  try{
    if(native){
      const raw=native.read();
      ensure(typeof raw==='string','Хранилище инструментов недоступно.');
      state=check(raw?JSON.parse(raw):{format,...Object.fromEntries(keys.map(k=>[k,{}]))});
    }else{
      ensure(!BizStore.native,'Обновите Mobile Bridge до 0.12.12.');
      const data=await BizStore.request('/suite');state=check(data.state);rev=data.revision;
    }
  }catch(e){failure=e.message;state=null}
}
async function commit(next){
  ensure(state&&!busy,'Дождитесь окончания записи.');busy=true;
  try{
    const encoded=JSON.stringify(check(next));
    if(native)ensure(native.write(encoded)===true,'База изменилась или запись недоступна. Откройте раздел заново.');
    else{
      const result=await BizStore.request('/suite',{method:'POST',headers:{'If-Match':String(rev),'Content-Type':'application/json'},body:encoded});
      rev=result.revision;
    }
    state=next;
  }finally{busy=false}
}
async function save(k,val){ensure(keys.includes(k));await commit({...state,[k]:clone(val)})}
function cleanup(){
  if(opened==='studio')window.MangoStudio?.destroy?.();
  opened='';focusRow=null;margin=null;
}
function open(k='hub',params={}){
  if(!ui.leave())return;
  if(!state){ui.error(Error(failure||'Раздел не загружен.'));return}
  if(!keys.includes(k))k='hub';
  const bar=k==='hub'?btn('back','К обзору'):btn('hub','Все инструменты');
  ui.layout('tools',names[k]||'Инструменты',`<div class="suitePane" id="${k}323"></div>`,bar);
  opened=k;
  if(k==='ops'){document.querySelector('#ops323').id='ops324';return MangoOps.render()}
  if(k==='sales')return MangoSales.render();
  if(k==='studio')return MangoStudio.render(params);
  if(k==='hub'){
    $('#hub323').innerHTML=`<div class="catalog323">${keys.map(k=>card(k,true)).join('')}</div>
    <section><div class="split"><h2>Локальное хранение</h2><span class="badge">${(size(state)/1048576).toFixed(2)} из 8 МиБ</span></div>
    <p>Объявления, проекты и таблицы хранятся в отдельной базе. Для переноса используйте копию инструментов.</p><div class="row">${btn('backupLink','Обмен и копии')}</div></section>`;
    return;
  }
  listing(k);
}
function backupPanel(){
  if(!state)return '<section><h2>Инструменты</h2><p>'+esc(failure)+'</p></section>';
  return `<section id="suiteBackup"><div class="split"><h2>Продажи и инструменты</h2><span class="badge">${(size(state)/1048576).toFixed(2)} из 8 МиБ</span></div>
  <p>Отдельный файл для закупок, склада, объявлений, сделок, таблиц, проектов, справочника, чтения и настроек студии. Документы и библиотека сохраняются выше. Копии содержат открытые данные.</p>
  <div class="row">${btn('backup','Сохранить инструменты','','primary')}${btn('restore','Восстановить инструменты')}<input type="file" id="suiteRestore" hidden accept=".json"></div>
  <div id="suitePlan"></div></section>`;
}
let plan;
function summary(s){
  const amounts=[s.ops?.orders?.length||0,s.sales.ads?.length||0,s.sales.deals?.length||0,...['tables','docs','browser','projects'].map(k=>s[k].items?.length||0)];
  return ['Заказы','Объявления','Сделки','Таблицы','Справочник','Страницы','Проекты'].map((x,i)=>x+' · '+amounts[i]).join(' / ');
}
function list(k=opened){return state[k].items||[]}
function byId(id,k=opened){const r=list(k).find(x=>x.id===id);ensure(r,'Запись недоступна.');return r}
async function put(k,values){
  const row={...values,id:values.id||uid(),time:Date.now()};
  await save(k,{items:[row,...list(k).filter(x=>x.id!==row.id)]});
  ui.dirty(false);ui.toast('Сохранено на устройстве.');return row;
}
const filename=name=>name.replace(/\.[a-zA-Z0-9]{1,9}$/,'').slice(0,130);
const down=(name,data)=>BizExport.save(name,data);
const preview=s=>esc(s.slice(0,95).replace(/\s+/g,' '))+(s.length>95?'…':'');
const area=()=>$('#'+opened+'323');
const placeholder={browser:'Вставьте HTML или обычный текст страницы',projects:'Вставьте HTML страницы',docs:'Документация, заметка или пример кода',tables:'Название;Количество;Цена\nСтол;2;5000'};
const starter={
 browser:'<article><h1>Как проверить товар перед продажей</h1><p>Сверьте комплектацию и состояние.</p><aside>Реклама</aside><h2>Фотографии</h2><p>Снимите товар при дневном свете. Покажите следы использования.</p><img alt="Стол" src="external.jpg"></article>',
 projects:'<main>\n  <h1>Мастерская мебели</h1>\n  <p>Столы из дуба под заказ.</p>\n  <a href="#contacts">Узнать срок</a>\n  <h2 id="contacts">Контакты</h2>\n  <p>Оставьте сообщение продавцу.</p>\n</main>',
 tables:placeholder.tables+'\nСтул;5;3200',docs:'Откройте документ, проверьте номер и сумму. Сохраните копию перед обменом.'};
const samples={docs:'Проверка счёта',projects:'Мастерская',tables:'Товары',browser:'Памятка продавца'};
const accept={docs:'.txt,.md,.markdown,.html,.docx,.pdf,.json',tables:'.csv,.tsv,.txt',browser:'.html,.htm,.txt',projects:'.html,.htm,.txt'};
const texts={docs:'Ищите по версии, тексту или названию. В поиск включены активные тексты библиотеки. Справочник обновляется вручную.',projects:'Загрузите HTML. Проверьте кнопки и ссылки, соберите автономную страницу или вернитесь к сохранённой версии.',tables:'Первая строка задаёт названия полей. Поддерживаются CSV и TSV, в том числе поля в кавычках и переносы строк.',browser:'Откройте сохранённый HTML или текст. Только выбранная страница отображается в памяти. Картинки, формы и скрипты из файла не запускаются.'};
const refs=[
 ['Context7','Документация и примеры по версии библиотеки. Сохраните нужные материалы в справочнике с номером версии.','https://github.com/upstash/context7'],
 ['Chrome DevTools MCP','Диагностика браузера. В «Веб-проектах» проверьте структуру, доступность кнопок и переходы по якорям. Для сетевых метрик можно разобрать локальный HAR.','https://github.com/ChromeDevTools/chrome-devtools-mcp'],
 ['Supabase MCP','Схема таблиц, запросы и миграции в Postgres. В «Таблицах» проверьте поля, типы, пропуски и повторы в своей выгрузке CSV.','https://supabase.com/docs/guides/ai-tools/mcp'],
 ['Vercel MCP','Проекты и развёртывания. В «Веб-проектах» есть локальная сборка статической страницы, журнал версий и возврат.','https://vercel.com/docs/agent-resources/vercel-mcp'],
 ['Adobe Firefly и Kling','Модели генерации видео. Для подготовки карточек без облака откройте «Фотостудию» и выберите свой снимок.','https://helpx.adobe.com/firefly/web/firefly-video-editor/generate-videos/generate-videos-using-kling.html'],
 ['B2BHELP','Работа с объявлениями на Авито. Подготовьте описание в «Авитологе», сравните цены и учтите расходы на продвижение. Для размещения потребуется сам Авито.','https://b2bhelp.ru/'],
 ['Obscura','Браузерный движок для агентов. Для экономного просмотра сохранённых страниц откройте «Чтение». Проверяйте производительность на своём наборе данных.','https://github.com/typerobot/obscura'],
 ['PhotoCraft и Photoshop','Обработка снимков. Сохраните исходник и делайте отдельную копию для объявлений.','https://photocraft.im/'],
 ['RustDesk и TeamViewer','Программы удалённой поддержки. RustDesk поддерживает собственный сервер. Для обмена между своими устройствами в Mango можно использовать USB. Не передавайте коды доступа незнакомым людям.','https://github.com/rustdesk/rustdesk']
];
function sources(){
  return [...list('docs'),...BizStore.data.files.filter(f=>!f.archived).map(f=>({id:'f'+f.id,title:f.name,body:f.markdown,version:'Библиотека',fixed:true})),
   ...refs.map(([title,body,url],i)=>({id:'r'+i,title,body:body+'\n\nИсточник\n'+url,version:'Обзор',fixed:true}))];
}
function listing(k){
  focusRow=null;ui.dirty(false);
  area().innerHTML=`<section><h2>${k==='docs'?'Документация и примеры':k==='tables'?'Мои таблицы':k==='projects'?'Страницы и сборки':'Личные страницы'}</h2>
    <p>${texts[k]}</p>
    <div class="row">${btn('new','Создать','','primary')}${btn('upload','Открыть файл')}${btn('sample','Пример')}<input type="file" id="src323" hidden accept="${accept[k]}"></div>
    ${k==='projects'?'<details><summary>Производительность по файлу HAR</summary><p>Выберите экспорт журнала сети своего браузера. В отчёт попадут только количества, объёмы и время. Файл не сохраняется.</p><input id="trace323" type="file" accept=".har,.json"><div id="performance323"></div></details>':''}</section>
    <section><div class="row"><input type="search" id="find323" class="grow" aria-label="Поиск" placeholder="Поиск по тексту и названию">${k==='docs'?'<select id="version323" aria-label="Версия"><option value="">Все версии</option>'+Array.from(new Set(sources().map(x=>x.version).filter(Boolean))).map(v=>'<option>'+esc(v)+'</option>').join('')+'</select>':''}</div>
    <div class="list" id="results323"></div></section>`;
  $('#find323').oninput=results;
  if($('#version323'))$('#version323').onchange=results;
  $('#src323').onchange=async e=>{
    const file=e.target.files[0];e.target.value='';if(!file||busy)return;
    busy=true;
    try{
      ensure(file.size<=(k==='docs'?25*1048576:2*1048576),'Слишком большой файл для этого раздела.');
      let body;
      if(k==='docs'&&!/\.(txt|md|markdown)$/i.test(file.name))body=(await BizConvert.convert(file,ui.toast)).markdown;
      else body=await file.text();
      ensure(body.length<=500000,'Откройте текст объёмом до 500 000 символов.');
      if(k==='tables'&&/\.tsv$/i.test(file.name))body=body.replace(/^\uFEFF/,'');
      edit({title:filename(file.name),body});ui.dirty(true);
      if(k==='browser')await inspect();
    }catch(e){ui.error(e)}finally{busy=false}
  };
  if($('#trace323'))$('#trace323').onchange=trace;
  results();
}
function results(){
  const k=opened,words=$('#find323').value.toLowerCase().trim().split(/\s+/).filter(Boolean).slice(0,12);
  const version=$('#version323')?.value;
  const rows=(k==='docs'?sources():list()).filter(r=>{
    if(version&&version!==r.version)return false;
    if(!words.length)return true;
    const text=[r.title,r.version,k==='tables'?r.columns.join(' '):r.body].join(' ').toLowerCase();
    return words.every(w=>text.includes(w));
  });
  $('#results323').innerHTML=rows.length?rows.map(r=>`<div class="entry">${icon(k)}<div class="grow">${btn('read',r.title,r.id,'link')}<small>${esc(r.version||date(r.time))} · ${k==='tables'?r.rows.length+' строк':k==='projects'?r.versions.length+' прошлых версий':preview(r.body)}</small></div>${btn('read','Открыть',r.id)}</div>`).join(''):'<div class="empty"><p>Записей нет. Добавьте файл или откройте пример.</p></div>';
}
function edit(row){
  focusRow=row;
  const k=opened,fixed=row.fixed;
  ui.dirty(false);
  let body=k==='tables'&&row.rows?asCSV(row,false):row.body||'';
  const actions=btn('list','К списку')+(fixed?'':btn('save','Сохранить','','primary'))+
    (k==='tables'?btn('analyze','Открыть таблицу'):k==='docs'?btn('context','Для агента'):btn('analyze',k==='projects'?'Проверить страницу':'Читать'))+
    (row.id&&!fixed?btn('delete','Удалить','','danger'):'');
  const versions=k==='projects'&&row.versions?.length?`<details><summary>Предыдущие версии · ${row.versions.length}</summary>${row.versions.map((v,i)=>`<div class="split entry"><span>${esc(v.title)} · ${date(v.time)}</span>${btn('revision','В черновик',i)}</div>`).join('')}</details>`:'';
  area().innerHTML=`<section id="edit323"><div class="row"><label class="grow">Название<input id="title323" maxlength="160" value="${esc(row.title)}" ${fixed?'readonly':''}></label>
  ${k==='docs'?`<label>Версия или источник<input id="ver323" maxlength="80" value="${esc(row.version)}" ${fixed?'readonly':''}></label>`:''}</div>
  <label class="space">${k==='tables'?'Строки CSV':k==='projects'?'HTML страницы':'Исходный текст'}<textarea id="body323" class="mono" rows="${k==='browser'?4:8}" placeholder="${esc(placeholder[k])}" ${fixed?'readonly':''}></textarea></label>
  <div class="row">${actions}</div>${versions}</section><div id="output323" class="stack"></div>`;
  $('#body323').value=body;
  $('#edit323').oninput=e=>{ui.dirty(true);if(e.target.id!=='body323')return;$('#output323').replaceChildren();margin=null};
}
function values(){
  const title=$('#title323').value.trim(),body=$('#body323').value;
  ensure(nonempty(title),'Укажите название.');
  ensure(nonempty(body,focusRow.fixed?2000000:500000),'Введите текст до 500 000 символов.');
  return {title,body};
}
function context(){
  const {title,body}=values(),ver=$('#ver323').value.trim();
  const text='# '+title+(ver?' · '+ver:'')+'\n\n'+body;
  $('#output323').innerHTML=`<section><h2>Материал для агента</h2><p>Проверьте содержимое перед передачей. Внешние команды не выполняются.</p><pre>${esc(text)}</pre><div class="row">${btn('md','Сохранить Markdown')}</div></section>`;
  margin={text};
}


function parseTable(text){
  const raw=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
  const head=raw.split('\n',1)[0].replace(/"(?:[^"]|"")*"/g,'');
  const sep=[';','\t',','].sort((a,b)=>head.split(b).length-head.split(a).length)[0];
  const rows=[];
  let row=[],v='',quoted=false,closed=false;
  for(let i=0;i<=raw.length;i++){
    const c=raw[i]??'\n';
    if(quoted){
      if(c!=='"')v+=c;
      else if(raw[i+1]==='"'){v+='"';i++}
      else {quoted=false;closed=true}
    }else if(c===sep||c==='\n'){
      row.push(v);v='';closed=false;
      ensure(row.length<=50,'Более 50 полей в строке.');
      if(c==='\n'){
        if(row.length>1||row[0]!==''||raw[i-1]==='"')rows.push(row);
        row=[];ensure(rows.length<=10001,'Более 10 000 строк данных.');
      }
    }else if(c==='"'&&v===''&&!closed)quoted=true;
    else{ensure(!closed&&c!=='"','Проверьте кавычки в CSV.');v+=c}
  }
  ensure(!quoted&&rows.length,'Нет заголовков или не закрыты кавычки CSV.');
  const columns=rows.shift().map(v=>v.trim());
  ensure(columns.every(v=>nonempty(v,120))&&new Set(columns.map(v=>v.toLowerCase())).size===columns.length,'Нужны уникальные названия столбцов.');
  const bad=rows.findIndex(r=>r.length!==columns.length);
  ensure(bad<0,'Число полей отличается от заголовка в записи '+(bad+1)+'.');
  return {columns,rows};
}
function asCSV(t,safe=true){
  const field=value=>{
    if(safe&&/^\s*[=+\-@]/.test(value)&&!/^[-+]?\d+([,.]\d+)?$/.test(value))value="'"+value;
    return '"'+value.replace(/"/g,'""')+'"';
  };
  return [t.columns,...t.rows].map(r=>r.map(field).join(';')).join('\r\n');
}
function tableView(){
  const t=margin.table,{columns,rows}=t;
  const structure=columns.map((name,i)=>{
    const used=rows.map(row=>row[i].trim()).filter(Boolean);
    const type=used.length&&used.every(v=>/^-?(?:0|[1-9]\d*)([,.]\d+)?$/.test(v))?'Число':used.length&&used.every(v=>/^\d{4}-\d\d-\d\d$/.test(v))?'Дата':'Текст';
    return `<tr><td>${esc(name)}</td><td>${type}</td><td>${rows.length-used.length}</td><td>${used.length-new Set(used).size}</td></tr>`;
  }).join('');
  const dup=rows.length-new Set(rows.map(row=>JSON.stringify(row))).size;
  $('#output323').innerHTML=`<section><div class="split"><h2>Структура</h2><span class="badge">Строк · ${rows.length} / Повторов строк · ${dup}</span></div>
  <p>Тип определён по заполненным ячейкам. Значения хранятся как текст.</p>
  <div class="flow"><table><thead><tr><th>Поле</th><th>Тип</th><th>Пусто</th><th>Повторы</th></tr></thead><tbody>${structure}</tbody></table></div>
  <div class="row">${btn('csv','Скачать CSV')}${btn('xlsx','Excel')}${btn('row','Добавить строку','','primary')}</div></section>
  <section><div class="row"><input type="search" class="grow" aria-label="Фильтр строк" id="filter323" placeholder="Найти строку"><select id="sort323" aria-label="Сортировка"><option value="">Как в файле</option>${columns.map((x,i)=>`<option value="${i}">${esc(x)} ↑</option><option value="-${i+1}">${esc(x)} ↓</option>`).join('')}</select></div><div id="cells323"></div><div id="record323"></div></section>`;
  $('#filter323').oninput=$('#sort323').onchange=()=>cells(0);cells(0);
}
function cells(page){
  const {columns,rows}=margin.table;
  const filter=$('#filter323').value.toLowerCase().trim(),sort=$('#sort323').value;
  const subset=rows.map((r,i)=>({r,i})).filter(({r})=>!filter||r.some(v=>v.toLowerCase().includes(filter)));
  if(sort!==''){
    const n=Number(sort),index=n<0?-n-1:n;
    const cmp=new Intl.Collator('ru',{numeric:true});
    subset.sort((a,b)=>cmp.compare(a.r[index],b.r[index])*(n<0?-1:1));
  }
  const start=page*25;
  $('#cells323').innerHTML=`<div class="flow"><table><thead><tr><th>Строка</th>${columns.map(n=>'<th>'+esc(n)+'</th>').join('')}</tr></thead>
    <tbody>${subset.slice(start,start+25).map(({r,i})=>`<tr><td>${btn('row','№ '+(i+1),i,'text')}</td>${r.map(v=>'<td>'+esc(v.slice(0,220))+'</td>').join('')}</tr>`).join('')}</tbody></table></div>
    <div class="row"><small>Найдено · ${subset.length}</small>${page?btn('page','Назад',page-1):''}${start+25<subset.length?btn('page','Далее',page+1):''}</div>`;
}
function editRecord(id){
  const t=margin.table,fields=id===''?t.columns.map(()=> ''):t.rows[id];
  const dirtyBefore=window.MangoBusinessDirty();
  $('#record323').innerHTML=`<div class="fields">${fields.map((v,i)=>`<label>${esc(t.columns[i])}<textarea maxlength="20000" rows="2">${esc(v)}</textarea></label>`).join('')}</div>
    <div class="row">${btn('applyRow','Внести в черновик',id,'primary')}${btn('cancelRow','Отмена')}${id!==''?btn('removeRow','Удалить строку',id,'danger'):''}</div>`;
  $('#record323').oninput=()=>{
    if(!margin.pending)margin.pending={dirtyBefore};
    $('#body323').readOnly=true;
    ui.dirty(true);
  };
  $('#record323 textarea').focus();
}
function applyRecord(id,remove){
  if(remove&&!confirm('Убрать эту строку из черновика?'))return;
  const t=clone(margin.table),fields=Array.from(document.querySelectorAll('#record323 textarea'),el=>el.value);
  if(remove)t.rows.splice(Number(id),1);
  else if(id==='')t.rows.push(fields);else t.rows[id]=fields;
  const text=asCSV(t,false);
  ensure(text.length<=500000&&t.rows.length<=10000,'Превышен размер таблицы.');
  $('#body323').readOnly=false;$('#body323').value=text;margin={table:t};tableView();ui.dirty(true);ui.toast('Строка внесена в черновик. Нажмите «Сохранить».');
}
async function trace(e){
  const file=e.target.files[0];e.target.value='';
  if(!file)return;
  try{
    ensure(file.size<=10*1048576,'Откройте журнал до 10 МиБ.');
    const entries=JSON.parse(await file.text()).log.entries;
    ensure(Array.isArray(entries)&&entries.length<=30000);
    let bytes=0,slow=0,max=0,failed=0,known=0;
    for(const entry of entries){
      const duration=Number(entry.time),n=entry.response?.bodySize,status=Number(entry.response?.status);
      if(status>=400||!status)failed++;
      if(duration>1000)slow++;
      if(Number.isFinite(duration))max=Math.max(max,duration);
      if(Number.isSafeInteger(n)&&n>=0){bytes+=n;known++}
    }
    const el=$('#performance323');
    if(el)el.innerHTML=`<div class="chat">Запросов · ${entries.length}   /   Ошибок · ${failed}   /   Дольше 1 с · ${slow}
Максимум · ${Math.round(max)} мс   /   Тела ответов · ${(bytes/1048576).toFixed(2)} МиБ по ${known} записям</div>`;
  }catch{ui.error(Error('Откройте корректный файл HAR до 10 МиБ.'))}
}
// Convert untrusted saved pages into a small, static allowlist. No raw nodes, CSS,
// target URLs, forms, event handlers or scripts ever enter a browser document.
async function analyse(text,reading){
  const {parseFragment}=await import('./vendor/parse-html.mjs');
  const start=performance.now();
  const doc=parseFragment(text);
  const safe=new Set('article main header footer nav div span p b strong em i u small blockquote ul ol li h1 h2 h3 h4 h5 h6 table tr td th thead tbody section pre code br hr figure figcaption'.split(' '));
  const omitted=new Set('script style iframe object embed template link meta noscript svg canvas video audio source base title head input textarea select option math'.split(' '));
  const counters={nodes:0,scripts:0,media:0,trimmed:0,interactive:0};
  const problems=[],anchors=new Map(),actions=[],allText=[];
  let h1=0;
  function render(node,depth){
    ensure(depth<120&&++counters.nodes<=30000,'Страница слишком сложная. Выберите отдельный фрагмент.');
    if(node.nodeName==='#text'){allText.push(node.value);return esc(node.value)}
    const tag=node.tagName;
    if(!tag)return '';
    const attr=name=>node.attrs?.find(a=>a.name===name)?.value||'';
    if(tag==='script')counters.scripts++;
    if(omitted.has(tag))return '';
    if(reading&&(/^(aside|nav|footer|form|button)$/.test(tag)||/(^|[\s_-])(ads?|advert|banner|cookie|promo|sponsored|реклама)([\s_-]|$)/i.test(attr('class')+' '+attr('id')))){
      counters.trimmed++;return '';
    }
    if(tag==='img'){
      counters.media++;
      if(!node.attrs.some(a=>a.name==='alt'))problems.push('Изображение без атрибута alt.');
      return !reading&&attr('alt')?'<small>［'+esc(attr('alt'))+'］</small>':'';
    }
    if(tag==='h1')h1++;
    let anchor='';
    const ident=attr('id');
    if(ident){
      if(anchors.has(ident))problems.push('Повторяющийся id · '+ident);
      else{anchor='mango-target-'+anchors.size;anchors.set(ident,anchor)}
    }
    const children=(node.childNodes||[]).map(n=>render(n,depth+1)).join('');
    const at=anchor?' id="'+anchor+'"':'';
    if(!reading&&(tag==='a'||tag==='button')){
      counters.interactive++;
      const href=attr('href');
      const label=children.replace(/<[^>]*>/g,'').trim()||esc(attr('aria-label'));
      if(!label)problems.push('Интерактивный элемент без названия.');
      const target=href.startsWith('#')?href.slice(1):'';
      actions.push({target,tag,valid:false,label:label||'Без названия'});
      if(!target&&tag==='a')problems.push(href?'Внешняя или относительная ссылка отключена в локальной сборке.':'Ссылка без адреса.');
      if(tag==='button')problems.push('Кнопка требует ручной проверки логики. Скрипты отключены.');
      return '<span'+at+'></span><mango-link-'+String(actions.length-1)+'>';
    }
    return safe.has(tag)?'<'+tag+at+'>'+children+(tag==='br'||tag==='hr'?'':'</'+tag+'>'):'<span'+at+'>'+children+'</span>';
  }
  let html=doc.childNodes.map(n=>render(n,0)).join('');
  // Internal destinations are generated identifiers, never imported strings.
  for(const a of actions){
    a.valid=anchors.get(a.target);
    if(a.target&&!a.valid)problems.push('Нет цели для перехода #'+a.target);
  }
  html=html.replace(/<mango-link-(\d+)>/g,(_,i)=>{
    const {valid:target,label:text}=actions[i];
    return target?'<a href="#'+target+'">'+text+'</a>':'<span class="inactive">'+text+'</span>';
  });
  if(h1!==1)problems.push('Заголовков первого уровня · '+h1+'. Рекомендуется один.');
  const plain=allText.join(' ').replace(/[ \t]+/g,' ').trim();
  return {html,plain,actions,counters,problems,duration:Math.round(performance.now()-start)};
}
const paperStyle='*{box-sizing:border-box;overflow-wrap:anywhere}body,.paper{font:17px/1.65 system-ui,sans-serif;color:#183e36;background:white;margin:auto;max-width:840px;padding:24px}h1,h2{line-height:1.18;letter-spacing:-.04em}h1{font-size:2em}h2{margin-top:1.7em}a,.inactive{display:inline-block;padding:9px 14px;border-radius:9px;background:#11674f;color:white;text-decoration:none}.inactive{background:#e5ebe9;color:#485c56}pre{white-space:pre-wrap}table{border-collapse:collapse}td,th{padding:8px;border:1px solid #ccd9d4}blockquote{border-left:3px solid #eba43f;padding-left:16px;margin-left:0}';
function buildPage(){
  const {title}=values();
  return `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline';base-uri 'none';form-action 'none'"><title>${esc(title)}</title><style>${paperStyle}</style></head><body>${margin.html}</body></html>`;
}
function display(){
  const host=$('#page323'),shadow=host.attachShadow({mode:'open'});
  shadow.innerHTML=`<style>${paperStyle}</style><div class="paper">${margin.html}</div>`;
  shadow.addEventListener('click',e=>{
    const a=e.target.closest('a');if(!a)return;
    e.preventDefault();shadow.getElementById(a.getAttribute('href').slice(1))?.scrollIntoView({block:'center'});
    ui.toast('Переход по странице работает.');
  });
}
async function inspect(){
  const {body}=values();
  if(opened==='tables'){margin={table:parseTable(body)};tableView();return}
  const reading=opened==='browser';
  const source=$('#body323');
  const m=await analyse(body,reading);
  if(source!==$('#body323')||source.value!==body)return;
  margin=m;
  const c=m.counters,problems=Array.from(new Set(m.problems)).slice(0,24);
  ensure(m.plain||m.html,'После очистки в документе не осталось текста.');
  $('#output323').innerHTML=`<section><div class="split"><h2>${reading?'Чистая страница':'Проверка HTML'}</h2><span class="badge">${m.duration} мс · ${c.nodes} узлов</span></div>
  <p>Скриптов отключено · ${c.scripts}. Изображений пропущено · ${c.media}. ${reading?'Убрано блоков · '+c.trimmed+'.':'Кнопок и ссылок · '+c.interactive+'. Проверяется статическая версия. Исходные стили и обработчики не запускаются.'}</p>
  ${!reading&&problems.length?'<div class="note space">'+esc(problems.join('\n'))+'</div>':''}
  <div class="row">${reading?btn('txt','Сохранить текст'):btn('narrow','Экран телефона')+btn('wide','Экран ПК')+btn('html','Страница HTML')+btn('build','Собрать ZIP','','primary')}</div>
  <div class="preview323" id="page323"></div></section>`;
  display();
}


async function handle(a,id){
  if(busy)return;
  $('#alerts').hidden=true;
  if(a==='back')return $('#nav [data-do=home]').click();
  if(a==='hub')return open('hub');
  if(a==='backupLink')return $('#nav [data-do=sync]').click();
  if(a==='backup')return down('Mango-Tools-323-'+Date.now()+'.json',JSON.stringify(state));
  if(a==='restore')return $('#suiteRestore').click();
  if(a==='apply'){
    ensure(plan&&plan.target===$('#suitePlan')&&plan.base===state,'Проверьте копию ещё раз.');
    if(!confirm('Заменить данные инструментов выбранной копией, включая закупки и склад, если они есть в копии? Сохраните текущие данные в отдельном файле перед заменой.'))return;
    await commit({...state,...plan.next});plan=null;ui.exchange();ui.toast('Инструменты восстановлены.');return;
  }
  if(a==='upload')return $('#src323').click();
  if(a==='list'){if(ui.leave())listing(opened);return}
  if(a==='read'){
    const row=opened==='docs'?sources().find(r=>r.id===id):byId(id);
    edit(row);
    if(opened==='browser'||opened==='tables')await inspect();
    return;
  }
  if(a==='sample'||a==='new'){
    const demo=a==='sample';
    edit({title:demo?samples[opened]:'',body:demo?starter[opened]:'',version:demo?'Пример':''});
    if(demo&&opened!=='docs')await inspect();return;
  }
  if(a==='cancelRow'){
    if(margin.pending)ui.dirty(margin.pending.dirtyBefore);
    delete margin.pending;
    $('#body323').readOnly=false;
    $('#record323').replaceChildren();return;
  }
  if(margin?.pending&&['save','analyze','row','csv','xlsx'].includes(a)){
    $('#record323 textarea').focus();
    throw Error('Сначала нажмите «Внести в черновик» или «Отмена» под строкой.');
  }
  if(a==='analyze')return inspect();
  if(a==='save'){
    const {title,body}=values(),k=opened;
    let next={id:focusRow.id,title,body};
    if(k==='tables')next={id:focusRow.id,title,...parseTable(body)};
    if(k==='docs')next.version=$('#ver323').value.trim();
    if(k==='projects'){
      const old=focusRow;
      const changed=old.id&&(title!==old.title||old.body!==body);
      const prior=changed?[{title:old.title,body:old.body,time:old.time}]:[];
      next.versions=[...prior,...(old.versions||[])].slice(0,8);
    }
    await put(k,next);listing(k);return;
  }
  if(a==='delete'){
    if(confirm('Удалить выбранную запись вместе с сохранёнными версиями?')){
      await save(opened,{items:list().filter(x=>x.id!==focusRow.id)});listing(opened);
    }
    return;
  }
  if(a==='revision'){
    if(!ui.leave())return;
    const target=focusRow.versions[Number(id)];
    $('#title323').value=target.title;$('#body323').value=target.body;
    ui.dirty(true);ui.toast('Проверьте черновик перед сохранением.');return inspect();
  }
  if(a==='context')return context();
  if(a==='row')return editRecord(id);
  if(a==='applyRow'||a==='removeRow')return applyRecord(id,a==='removeRow');
  if(a==='page')return cells(Number(id));
  if(a==='wide'||a==='narrow'){
    $('#page323').classList.toggle('narrow',a==='narrow');return;
  }
  const {title}=values();
  if(a==='md')return down(title+'.md',margin.text);
  if(a==='csv')return down(title+'.csv','\uFEFF'+asCSV(margin.table));
  if(a==='xlsx')return down(title+'.xlsx',await BizConvert.xlsx([margin.table.columns,...margin.table.rows],title));
  if(a==='txt')return down(title+'.txt',margin.plain);
  if(a==='html')return down(title+'.html',buildPage());
  if(a==='build'){
    const report={title,time:new Date().toISOString(),...margin.counters,issues:margin.problems};
    const data=fflate.zipSync({'index.html':fflate.strToU8(buildPage()),'report.json':fflate.strToU8(JSON.stringify(report,null,2))});
    return down(title+'.zip',new Blob([data],{type:'application/zip'}));
  }
}
document.addEventListener('click',async e=>{
  const el=e.target.closest('[data-task]');
  if(!el||!el.closest('#suiteBackup,#hub323,#browser323,#docs323,#tables323,#projects323,#actions'))return;
  try{el.disabled=true;await handle(el.dataset.task,el.dataset.key)}catch(e){ui.error(e)}finally{el.disabled=false}
});
document.addEventListener('change',async e=>{
  if(e.target.id!=='suiteRestore')return;
  const file=e.target.files[0];e.target.value='';const target=$('#suitePlan');plan=null;target.replaceChildren();
  if(!file)return;
  try{
    ensure(file.size<=limit,'Предел файла инструментов 8 МиБ.');
    const next=check(JSON.parse(await file.text()));
    if(next.ops===undefined&&state.ops)next.ops=state.ops;
    if(target!==$('#suitePlan'))return;
    plan={next,target,base:state};
    target.innerHTML=`<div class="note space">В базе сейчас\n${esc(summary(state))}\n\nВ выбранной копии\n${esc(summary(next))}\n\nЗаменяются только инструменты. Документы и библиотека остаются на месте.</div><div class="row">${btn('apply','Заменить инструменты из копии','','danger')}</div>`;
  }catch(e){ui.error(Error('Копия инструментов повреждена или имеет другой формат. Данные сохранены.'))}
});
window.Suite323=Object.freeze({
  bind:uiHooks=>{ui=uiHooks},init,cleanup,open,save,backupPanel,
  data:k=>clone(state[k]||{}),dirty:v=>ui.dirty(v),error:e=>ui.error(e),toast:t=>ui.toast(t),download:down,
  get busy(){return busy},get available(){return !!state},
  shortcuts:()=>`<div class="quick323">${['ops','sales','studio','hub'].map(k=>card(k)).join('')}</div>`
});
})();
