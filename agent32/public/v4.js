'use strict';
Object.assign(modes,{
 integrations:['Интеграции','Интеграции','Выберите локальную модель, подключите инструменты и настройте передачу отчётов.'],
 auto:['Автозапуск','Автозапуск','Опишите цель. Агент выберет режим, соберёт материалы, проверит условие и сохранит файл в библиотеку.']
});
Object.assign(paths,{
 integrations:'M8 3v6m8-6v6M5 9h14v3a7 7 0 0 1-14 0V9M12 19v3',
 auto:'M4 12a8 8 0 1 0 8-8H8m-1-2L4 4l3 3 M10 9l5 3-5 3z'
});
const b4=(id,t,cls='small')=>'<button type="button" class="'+cls+'" data-four="'+id+'">'+esc(t)+'</button>';
const catalog4=[
 ['vidiq','vidIQ','ai','Необязательный сервис с отдельным балансом кредитов.','Подключить','vQ'],
 ['video','Video Understanding','ai','Кадры, распознавание речи и разбор видео.','В Mango','VU'],
 ['gemini','Gemini','ai','Создание текстур по промптам Steel Warden.','Мастерская','G'],
 ['ollama','Ollama','ai','Модели с локального сервера Ollama.','Локально','Ol'],
 ['deepseek','DeepSeek','ai','Анализ текста с установленной моделью DeepSeek.','Через Ollama','DS'],
 ['chatgpt','ChatGPT','ai','Работа с агентом через совместимый мост MCP.','Нужен мост','C'],
 ['claude','Claude','ai','Передача задач из Claude Desktop через MCP.','Шаблон MCP','Cl'],
 ['n8n','n8n','flow','Импорт сценария поиска для своего сервера.','Шаблон JSON','n8'],
 ['dify','Dify','flow','Запуск задач и чтение результата по OpenAPI.','Схема API','Di'],
 ['langchain','LangChain','flow','Поиск Mango как инструмент Python.','Пример Python','LC'],
 ['adk','Google ADK','flow','Инструмент поиска для ваших агентов.','Пример Python','AD'],
 ['webhook','Webhooks','flow','Передача статуса задачи по HTTPS.','Настройка','W'],
 ['sheets','Google Sheets','data','Добавление строк в таблицу.','','GS'],
 ['drive','Google Drive','data','Сохранение отчёта на диске.','','GD'],
 ['github','GitHub','data','Ветка по умолчанию, открытые задачи и PR.','Публичный API','GH'],
 ['telegram','Telegram','data','Отчёт в выбранный чат и команды бота.','','T'],
 ['gmail','Gmail','data','Письмо одному получателю после проверки.','','M'],
 ['notion','Notion','data','Новая страница в базе знаний.','','N'],
 ['ide','Mango IDE','mango','Инструменты браузера в MCP-клиенте.','Шаблон MCP','ID'],
 ['code','Mango Code','mango','Запуск проверок и чтение отчётов через MCP.','Шаблон MCP','MC'],
 ['social','SocialNet','mango','Черновик публикации по собранным материалам.','Вручную','SN'],
 ['messenger','Mango Messenger','mango','Подготовка сообщения для обмена.','Вручную','MM'],
 ['cloudbox','CloudBox','mango','Выгрузка отчёта для загрузки в облако.','Через файл','CB'],
 ['forma','Forma 3D','mango','Изображения из библиотеки в редактор 3D.','Через файлы','F'],
 ['steel','Steel Warden','mango','Очередь текстур и исходные материалы.','Мастерская','SW']
];
let info4,selected4='',category4='all',report4='',dispose4;
function stopFeed4(){dispose4?.();dispose4=null}
function connectStream4(j,v){
 const box=$('liveFeed'),label=$('feed4');
 let stop,timer,frames=0,failed=0,watchdog;
 const recover=document.createElement('button');
 recover.type='button';recover.className='small';recover.hidden=true;
 recover.textContent='Открыть заново';label.after(recover);
 recover.onclick=async()=>{
   recover.disabled=true;
   try{
     const url=browser93.address(j.screen.url);
     if(!url||browser93.personal(url))return go('browser');
     if(confirm('Открыть публичную страницу в новой вкладке Mango без повторения команд?'))await browser93.run(url,{container:j.config?.container||'',layout:j.config?.layout||''});
   }catch(e){notify(e.message)}finally{recover.disabled=false}
 };
 const live=()=>current===j&&v.isConnected&&!document.hidden&&box.checked;
 v.paintFrame=display;
 function display(s,force=false){
  if(!force&&(!live()||active||!s.image||$('suggestion').childElementCount))return;
  const changed=JSON.stringify(s.controls)!==JSON.stringify(j.screen.controls);
  j.screen=s;browser93.refresh(s.url);$('screen').src='data:image/jpeg;base64,'+s.image;
  v.querySelector('b').textContent=s.title;v.querySelector('p').innerHTML=safeLink(s.url);
  if(changed){
   const prev=$('control').selectedOptions[0]?.textContent;
   $('control').innerHTML=opts(Object.fromEntries(s.controls.map(x=>[x.id,({click:'Нажать',fill:'Ввести',select:'Выбрать'})[x.kind]+' · '+x.label])));
   const next=[...$('control').options].filter(o=>o.textContent===prev);
   if(next.length===1)$('control').value=next[0].value;else updateField()
  }
  label.dataset.frames=++frames;label.textContent=failed>1?'Отдельные кадры':'В эфире'
 }
 async function start(){
  stop?.abort();clearTimeout(timer);clearTimeout(watchdog);label.textContent='Пауза';
  if(!live())return;
  if(!navigator.onLine){label.textContent='Нет сети. Ожидаем подключение…';return}
  const own=stop=new AbortController();
  const arm=()=>{clearTimeout(watchdog);watchdog=setTimeout(()=>{
    if(own!==stop||!live())return;
    failed++;own.abort();label.textContent='Поток прерван. Подключение…';timer=setTimeout(start,1500);
  },18000)};
  arm();
  try{
   label.textContent='Подключение…';
   if(failed>1){
    const frame=await fetch('api/jobs/'+j.id+'/frame',{headers:{'X-Mango':'1'},signal:own.signal,cache:'no-store'});
    if(frame.status===400||frame.status===404){
      const response=await fetch('api/mosaic',{headers:{'X-Mango':'1'},signal:own.signal,cache:'no-store'});
      if(response.ok&&!(await response.json()).items.some(t=>t.id===j.id)&&live()&&!own.signal.aborted){
        box.checked=false;label.textContent='Вкладка закрыта на сервере';recover.hidden=false;return
      }
    }
    if(!frame.ok)throw Error();
    const snap=await frame.json();
    if(!own.signal.aborted&&live()){display(snap);failed=0}
    return
   }
   const res=await fetch('api/jobs/'+j.id+'/stream',{headers:{'X-Mango':'1'},signal:own.signal,cache:'no-store'});
   if(!res.ok)throw Error('Поток недоступен');
   const reader=res.body.getReader(),decode=new TextDecoder();
   let rest='';
   while(live()&&!own.signal.aborted){
    const {done,value}=await reader.read();if(done){failed++;break}
    if(own.signal.aborted)break;
    arm();
    if(rest.length>6*1024*1024){own.abort();failed++;timer=setTimeout(start,1500);return}
    const rows=(rest+decode.decode(value,{stream:true})).split('\n');rest=rows.pop();
    for(const row of rows)if(row&&!own.signal.aborted){failed=0;display(JSON.parse(row))}
   }
  }catch(e){if(!own.signal.aborted)failed++}
  finally{
    if(stop===own)clearTimeout(watchdog);
    if(!own.signal.aborted&&live()){
      if(failed>1)label.textContent='Восстанавливаем связь…';
      timer=setTimeout(start,failed>1?Math.min(20000,700*2**Math.min(failed,5)):800)
    }
  }
 }
 box.onchange=()=>{recover.hidden=true;failed=0;start()};
 window.addEventListener('online',start);window.addEventListener('offline',start);
 document.addEventListener('visibilitychange',start);
 dispose4=()=>{window.removeEventListener('online',start);window.removeEventListener('offline',start);clearTimeout(timer);clearTimeout(watchdog);stop?.abort();document.removeEventListener('visibilitychange',start)};
 start()
}
function nodes4(value=''){
 return '<label>Чтение страниц<select name="node">'+opts({'':'Основной браузер',...(state.nodes.length?{pool:'Распределять по узлам'}:{}),...Object.fromEntries(state.nodes.map(v=>[v.name,v.name+' · '+v.region]))},value)+'</select></label>'
}
function decorate4(k,c){
 if(['fetch','table','monitor','research'].includes(k)&&$('opts'))$('opts').insertAdjacentHTML('beforeend',nodes4(c.node));
 if(k==='profiles'){
  $('profile').querySelector('.formgrid').insertAdjacentHTML('beforeend',zones('UTC'));
  $('profile').insertAdjacentHTML('afterend','<section class="panel"><h3>Личный браузер</h3><p>Вход владельца проходит в отдельном окне. Профили задач хранят только язык, часовой пояс и размер экрана.</p>'+b4('owner','Открыть инструкцию')+'</section>')
 }
}
function enhance4(j){
 const r=j.result||{},bar=main.querySelector(':scope > .toolbar');if(!bar||j.state!=='done')return;
 bar.insertAdjacentHTML('beforeend',b4('share','Интеграции'));
 const used=[...new Set((r.docs||[]).filter(d=>d.worker).map(d=>d.worker+' · '+d.region))];
 if(used.length||r.archived)bar.insertAdjacentHTML('afterend','<section class="panel row" id="summary4">'+(r.archived?icon('save')+'<b>'+esc(r.archived.name)+'</b>'+btn('mode','В библиотеку','library','small','library'):'')+'<small>'+esc(used.join(' / '))+'</small></section>')
}
function automation4(c){
 return title('auto')+'<form id="auto4" class="composer column"><label>Задача<textarea required name="q" maxlength="600" rows="3" placeholder="Собери таблицу по страницам или сравни источники">'+esc(c.q)+'</textarea></label>'+url3(c)+
 '<div class="formgrid">'+input3('Обязательная фраза','goal',c.goal,'text','maxlength="220"')+'<label>Сохранить как<select name="archive">'+opts({pdf:'PDF',docx:'Word',xlsx:'Excel'},c.archive)+'</select></label>'+nodes4(c.node)+
 '<label>Профиль задачи<select name="profile">'+opts({'':'Стандартный',...Object.fromEntries(state.profiles.map(p=>[p.id,p.name]))},c.profile)+'</select></label>'+
 input3('Лимит времени, с','max_duration',420,'number','min="10" max="1200" required')+input3('До скольких шагов на страницу','max_steps',8,'number','min="1" max="20" required')+'</div>'+
 '<p class="hint">Без ссылок агент ищет источники в сети. «Собери таблицу» включает сбор строк, «нажми» запускает команды в основном браузере. Только публичные страницы. Оплата, вход и отправка сообщений не автоматизируются.</p>'+
 '<div class="row tools">'+b4('sample','Пример')+(state.ai?flag3('Анализ ИИ','ai',false):'')+(info4.hook?flag3('Статус в webhook','event_hook',false):'')+'<div class="grow"></div><button class="primary">Запустить '+icon('right')+'</button></div></form>'
}
function status4(id,def){
 const d=info4;
 if(d.services[id])return d.services[id].ready?'Настроено':'Не настроено';
 if(id==='vidiq')return d.vidiq?'Авторизован':'Отдельный вход';
 if(id==='webhook')return d.hook?'Адрес задан':'Нет адреса';
 if(id==='ollama')return d.ollama?'Доступен':'Нет связи';
 if(id==='deepseek')return d.ollama?.some(n=>/deepseek/i.test(n))?'Установлена':'Нет модели';
 if(id==='forma')return hub?'В Cloud':'Отдельно';
 return def
}
function cards4(){
 const query=$('filter4').value.trim().toLowerCase();
 const result=catalog4.filter(([id,n,k,desc])=>(category4==='all'||k===category4)&&(n+' '+desc).toLowerCase().includes(query));
 $('cards4').innerHTML=result.map(([id,n,k,desc,st,abbr])=>
  '<button class="service4 '+k+'4" data-four="service" data-svc="'+id+'"><span class="row"><span class="mark4">'+abbr+'</span><b>'+esc(n)+'</b>'+icon('next')+'</span><span>'+esc(desc)+'</span><small>'+esc(status4(id,st))+'</small></button>').join('')||'<p>Нет совпадений в этой категории.</p>'
}
function center4(){
 const d=info4,n=d.nodes.filter(x=>x.online),models=[...d.models.map(n=>['local/'+n,'GGUF · '+n]),...(d.ollama||[]).map(n=>['ollama/'+n,'Ollama · '+n])];
 const current=d.engine+'/'+d.model;
 if(!models.some(m=>m[0]===current))models.unshift([current,d.model+' · недоступна']);
 return title('integrations')+connections93.panel()+'<section class="strip model4"><div><small>Локальная модель</small><select aria-label="Модель" id="engine4">'+opts(Object.fromEntries(models),current)+'</select></div>'+
 b4('use','Применить','primary small')+b4('test','Проверить')+'<div class="node4"><small>Узлы Chromium</small><b>'+n.length+' из '+d.nodes.length+' доступны</b></div>'+b4('infra','Узлы и профили')+'<output id="modelResult4" hidden></output></section>'+
 '<div class="row quick4">'+btn('mode','Автозапуск','auto','small','auto')+btn('mode','Сценарии','flow','small','flow')+btn('mode','По расписанию','monitor','small','monitor')+'<div class="grow"></div>'+b4('reload','Обновить')+'</div>'+
 '<div class="row filter4"><div class="row" id="group4">'+Object.entries({all:'Все · '+catalog4.length,ai:'Нейросети',flow:'Автоматизация',data:'Данные',mango:'Mango'}).map(([k,n])=>'<button class="small" data-four="group" aria-pressed="'+(k===category4)+'" data-group="'+k+'">'+n+'</button>').join('')+'</div><label>'+icon('search')+'<input type="search" id="filter4" aria-label="Найти сервис" placeholder="Найти сервис"></label></div>'+
 '<section id="cards4"></section><p class="hint"><a href="INTEGRATIONS_RU.md" download>Скачать инструкцию по подключению</a></p><p class="hint">Запросы к платным моделям отключены. Шаблоны и ручной обмен не требуют подключения аккаунта к Mango.</p><dialog id="dialog4"></dialog>'
}
async function view4(k,c,v){
 const d=await api('integrations');if(v!==epoch)return;
 info4=d;category4=c.job?'data':'all';report4=c.job||'';
 if(k==='auto'){main.innerHTML=automation4(c);return}
 main.innerHTML=center4();$('filter4').oninput=cards4;cards4();
 connections93.mount(c);if(c.owner)infra4()
}

function dialog4(title,body){
 const dialog=$('dialog4');
 dialog.innerHTML='<div class="row"><h2>'+esc(title)+'</h2><div class="grow"></div>'+b4('close','Закрыть')+'</div>'+body+'<output id="response4" role="status"></output>';
 if(!dialog.open)dialog.showModal()
}
function infra4(){
 dialog4('Узлы и профили','<p>Группы задаёт владелец сервера. Для других стран нужны собственные узлы в этих регионах.</p>'+
 info4.nodes.map(n=>'<div class="row server4"><i class="'+(n.online?'ok4':'')+'"></i><b>'+esc(n.name)+'</b><small>'+esc(n.region)+'</small><div class="grow"></div>'+esc(n.online?(n.busy?'Читает':'Готов')+' · страниц '+n.completed:'Недоступен')+'</div>').join('')+
 '<p>'+b4('profiles','Профили задач')+'</p><h3>Отдельный профиль владельца</h3><p>Выполните команду в терминале графического рабочего стола, затем войдите на сайте лично. Нужен Chromium. Состояние входа остаётся только в этом профиле. Агент не читает его и не показывает окно в трансляции.</p>'+
 '<div class="formgrid"><label>Имя профиля<input id="owner4" value="personal" maxlength="32"></label><label>Сайт<select id="site4">'+opts(Object.fromEntries(Object.keys(info4.sites).map(s=>[s,s])),'gemini')+'</select></label></div><pre id="cmd4"></pre>'+b4('copycmd','Копировать команду'));
 function change(){
  const name=$('owner4').value;
  $('cmd4').textContent=/^[a-z][a-z0-9-]{0,31}$/.test(name)?info4.ownerLauncher+' '+name+' '+$('site4').value:'';
  $('response4').textContent=$('cmd4').textContent?'':'Имя должно начинаться с латинской буквы. Используйте маленькие буквы, цифры и дефис.'
 }
 $('owner4').oninput=change;$('site4').onchange=change;change()
}
function service4(id){
 selected4=id;
 const [,title,,desc,def]=catalog4.find(x=>x[0]===id),svc=info4.services[id];
 let html='<p>'+esc(desc)+' <b>'+esc(status4(id,def))+'</b></p>';
 const jobs=state.jobs.filter(j=>j.state==='done'),pick=jobs.length?'<label>Завершённая задача<select id="job4">'+opts(Object.fromEntries(jobs.map(j=>[j.id,j.title])),report4)+'</select></label>':'<p>Для обмена нужен готовый отчёт.</p>'+b4('auto','Подготовить отчёт');
 if(svc){
  html+='<p>Владелец задаёт переменные на сервере и перезапускает Mango. Не вставляйте ключи в чат или в запрос агента.</p><pre>'+esc(svc.variables.join('\n'))+'</pre>';
  if(id==='telegram')html+='<p>Для команд /status и /find отдельно запустите telegram_bot.py в том же окружении. Поддерживается один личный чат.</p>';
  if(svc.ready){
   if(id!=='gmail')html+=b4('probe','Проверить доступ');
   html+=pick;
   if(jobs.length)html+=(id==='gmail'?'<label>Получатель<input type="email" id="mail4" maxlength="255"></label>':'')+'<p>Проверьте адресата и содержимое. Передача произойдёт только после подтверждения.</p>'+b4('preview','Посмотреть перед отправкой','primary')
  }else html+='<p>Пока подключение не настроено, можно скачать готовый файл.</p>'+pick+(jobs.length?b4('file',id==='sheets'?'Скачать XLSX':'Скачать PDF'):'')
 }else if(id==='github'){
  html+='<label>Владелец и репозиторий<input id="repo4" placeholder="owner/repository"></label>'+b4('readrepo','Проверить и прочитать')+'<div id="repoList4"></div>'
 }else if(['gemini','steel','forma'].includes(id)){
  const forma=id==='forma';
  html+='<p>'+(forma?'Выберите изображение в библиотеке и нажмите «В Forma 3D».':'Скопируйте промпт в мастерской и прикрепите оригинал PNG после генерации в Gemini. Вход выполняется вручную.')+'</p><div class="row">'+b4(forma?'library':'studio',forma?'Открыть файлы':'В мастерскую','primary')+(forma?(hub?linkBtn('/forma/','Forma 3D'):''):linkBtn(id==='steel'&&hub?'/':'https://gemini.google.com/app',id==='steel'&&hub?'Архивы игры':'Gemini'))+'</div>'
 }else if(['cloudbox','social','messenger'].includes(id)){
  html+=pick+(jobs.length?b4(id==='cloudbox'?'file':'draft',id==='cloudbox'?'Скачать PDF':'Подготовить черновик'):'')+'<div id="draft4"></div>'
 }else if(id==='webhook'){
  html+='<p>Задайте MANGO_EVENT_URL на сервере. Нужен публичный HTTPS-адрес без параметров. Включайте отправку отдельно в форме запуска. Передаются идентификатор, время, режим и состояние без текста страниц.</p>'+b4('auto','Настроить задачу')
 }else if(['ollama','deepseek'].includes(id)){
  html+='<p>Запустите Ollama на том же компьютере. Установите локальную модель и нажмите «Обновить». Для использования только локальных моделей установите OLLAMA_NO_CLOUD=1 на сервере Ollama.</p><pre>'+esc((info4.ollama||[]).filter(n=>id==='ollama'||/deepseek/i.test(n)).join('\n')||'Нет доступных моделей')+'</pre>'+b4('reload','Обновить')
 }else{
  const py=['adk','langchain'].includes(id),mcp=['chatgpt','claude','ide','code'].includes(id);
  html+='<p>'+(py?'Положите файл рядом с mango.py. Установите '+(id==='adk'?'google-adk':'langchain-core')+' и укажите MANGO_PORT вашего сервера.':mcp?'Шаблон для локального MCP-клиента. Установите mcp-requirements.txt и скорректируйте пути к Python и mango_mcp.py. Для ChatGPT нужен отдельный совместимый защищённый мост. Прямого подключения к этому чату нет.':'Импортируйте файл в свою установку рядом с Mango. Проверьте локальный адрес и порт. '+(id==='dify'?'Задайте значение 1 для заголовка X-Mango.':'Запускайте сценарий вручную.'))+'</p><p>Не открывайте локальный API в общий интернет.</p>'+b4('recipe','Скачать '+(py?'Python':'JSON'),'primary')
 }
 if(['google','sheets','gmail','drive','github','telegram'].includes(id))html=connections93.entry(id)+html;
 dialog4(title,html)
}
main.addEventListener('click',async e=>{
 const b=e.target.closest('[data-four]');if(!b||b.disabled)return;
 const action=b.dataset.four,svc=selected4,answer=$('response4');
 b.disabled=true;
 try{
  if(action==='group'){category4=b.dataset.group;for(const el of $('group4').children)el.setAttribute('aria-pressed',el===b);cards4()}
  if(action==='service'){
   if(['vidiq','video'].includes(b.dataset.svc))return await go(b.dataset.svc);
   service4(b.dataset.svc)
  }
  if(action==='close')$('dialog4').close();
  if(action==='owner')await go('integrations',{owner:true});
  if(action==='share')await go('integrations',{job:current.id});
  if(action==='reload')await go('integrations',{job:report4});
  if(['auto','library','studio','profiles'].includes(action))await go(action);
  if(action==='infra')infra4();
  if(action==='copycmd')await copy($('cmd4').textContent);
  if(action==='sample'){
   const f=$('auto4').elements;
   f.q.value='Собери таблицу материалов Mango';f.urls.value=demo;f.goal.value='Forma 3D';f.archive.value='xlsx';f.node.value=state.nodes.length?'pool':''
  }
  if(['use','test'].includes(action)){
   const value=$('engine4').value,i=value.indexOf('/'),engine=value.slice(0,i),model=value.slice(i+1),out=$('modelResult4');
   out.hidden=false;out.textContent='Проверка…';
   if(action==='use'){
    await api('integrations/model',{engine,model});out.textContent='Выбрано · '+model;info4.engine=engine;info4.model=model;await sync()
   }else{
    if(info4.engine!==engine||info4.model!==model){out.textContent='Сначала примените выбор модели.';return}
    const d=await api('integrations/test',{});out.textContent=d.model+' · ответ за '+d.seconds+' с · '+d.sample
   }
  }
  if(action==='probe'){await api('integrations/check/'+svc,{});answer.textContent='Сервис ответил. Отправка не проверялась.'}
  if(action==='readrepo'){
   const box=$('repoList4');box.innerHTML='';answer.textContent='Запрос к GitHub…';
   const d=await api('integrations/github',{name:$('repo4').value});answer.textContent='';
   box.innerHTML='<h3>'+esc(d.repo)+' · '+esc(d.branch)+'</h3>'+d.issues.map(x=>'<p>'+linkBtn('https://github.com/'+d.repo+(x.pr?'/pull/':'/issues/')+x.number,(x.pr?'PR ':'')+'#'+x.number+' '+x.title)+'</p>').join('')
  }
  if(action==='file'){
   const ext=svc==='sheets'?'xlsx':'pdf',job=$('job4').value;
   await download('jobs/'+job+'/export/'+ext,'Mango-'+job+'.'+ext)
  }
  if(action==='draft'){
   const box=$('draft4'),d=await api('jobs/'+$('job4').value+'/draft',{});
   box.innerHTML='<textarea id="text4" rows="6">'+esc(d.text)+'</textarea>'+b4('copydraft','Скопировать')
  }
  if(action==='copydraft')await copy($('text4').value);
  if(action==='recipe')await download('integrations/recipe/'+svc,'mango-'+svc+(['adk','langchain'].includes(svc)?'.py':'.json'));
  if(action==='preview'){
   const result=await api('integrations/preview',{service:svc,job:$('job4').value,to:$('mail4')?.value||''});
   if(!answer.isConnected)return;
   dialog4('Подтвердите отправку','<p>'+esc(svc)+' → '+esc(result.to)+'</p><b>'+esc(result.title)+'</b><pre>'+esc(typeof result.content==='string'?result.content:JSON.stringify(result.content,null,2))+'</pre><p>Подтверждение действует две минуты.</p>'+b4('deliver','Подтверждаю отправку','primary'));
   $('dialog4').querySelector('[data-four=deliver]').onclick=async ev=>{
    ev.stopPropagation();const send=ev.currentTarget,status=$('response4');send.disabled=true;
    try{await api('integrations/send',{ticket:result.ticket,approved:true});status.textContent='Сервис принял отчёт.'}catch(e){status.textContent=e.message}
   }
  }
 }catch(err){
  if(answer?.isConnected)answer.textContent=err.message;
  else if(['test','use'].includes(action)&&$('modelResult4'))$('modelResult4').textContent=err.message;
  else notify(err.message)
 }finally{b.disabled=false}
});
main.addEventListener('submit',async e=>{
 if(e.target.id!=='auto4')return;
 e.preventDefault();
 const f=e.target,d=Object.fromEntries(new FormData(f)),b=e.submitter;
 d.urls=lines(d.urls);d.ai=!!d.ai;d.event_hook=!!d.event_hook;b.disabled=true;
 try{const j=await api('autopilot',d);if(f.isConnected)await follow(j.id)}catch(err){notify(err.message)}finally{b.disabled=false}
});

