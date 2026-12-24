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

