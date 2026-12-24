'use strict';
const connections93 = (() => {
  const names = {telegram:'Telegram', google:'Google', github:'GitHub'};
  const details = {telegram:'Бот, отчёты и архив канала', google:'Диск, Документы, Таблицы, Gmail, Календарь, Фото и YouTube', github:'Проекты, задачи, PR и Actions'};
  const scopes = {drive:'Диск и Документы · файлы Mango',catalog:'Поиск по названиям на всём Диске',sheets:'Таблицы · чтение и запись',gmail:'Gmail · отправка писем',calendar:'Календарь · чтение событий',photos:'Фото · выбранные вами материалы',youtube:'YouTube · чтение подписок, лайков и плейлистов'};
  const exports = {telegram:'Сообщение в Telegram', issue:'Новая задача GitHub', drive:'Текстовый файл на Диске',docs:'Документ Google',sheets:'Строки в Google Таблицах',gmail:'Письмо Gmail'};
  const callback = location.origin + '/agent/google-return.html';
  const action = (key, label, cls='') => `<button type="button" data-ca="${key}" class="${cls}">${esc(label)}</button>`;
  const field = (k,label,tip='',type='text') => `<label>${label}<input id="cn-${k}" type="${type}" placeholder="${esc(tip)}" autocomplete="off" spellcheck="false"></label>`;
  const input = key => $('cn-'+key)?.value || '';
  const call = (key, body={}) => {
    let tab = sessionStorage.getItem('mango.connections.tab');
    if (!tab) {
      tab = Array.from(crypto.getRandomValues(new Uint8Array(32)), x=>x.toString(16).padStart(2,'0')).join('');
      sessionStorage.setItem('mango.connections.tab',tab);
    }
    return api('integrations/connect/'+key,{...body,tab});
  };
  const panel = () => `<section class="conn93"><div class="row"><h2>Мои подключения</h2><div class="grow"></div>
    ${action('refresh','Обновить','small')}</div><div class="cn-grid">${Object.keys(names).map(k=>`<button type="button" data-open-cn="${k}">
      <span class="cn-mark ${k}">${{telegram:'➤',google:'G',github:'GH'}[k]}</span><strong>${names[k]}</strong>
      <small>${details[k]}</small><span data-status-cn="${k}">Открыть</span></button>`).join('')}</div>
    <small id="cn-hint">Личные подключения этой вкладки · до 60 минут. Ключи сервисов не записываются на диск.</small>
    <dialog id="cn-modal"></dialog></section>`;
  const entry = id => `<button data-open-cn="${['telegram','github'].includes(id)?id:'google'}" class="primary">Подключить или открыть ${names[id]||'Google'}</button>`;
  function update(info){
    for (const [name,c] of Object.entries(names)){
      const badge = main.querySelector('[data-status-cn="'+name+'"]');
      if (!badge) continue;
      const a=info.accounts[name];
      badge.classList.toggle('linked',!!a);
      badge.textContent=a?'Подключено · '+Math.ceil(a.seconds/60)+' мин':name==='github'?'Публичное чтение':'Подключить';
    }
  }
  async function mount(c={}){
    const root=$('cn-modal');
    if (!root) return;
    root.onclose=()=>{clearTimeout(root._data?.pickerTimer);root.replaceChildren();root._data=null};
    try {
      const info=await call('status');
      if(!root.isConnected)return;
      update(info);
      if(sessionStorage.getItem('mango.connections.return')==='google'){
        sessionStorage.removeItem('mango.connections.return');
        const query=sessionStorage.getItem('mango.youtube.resume');
        sessionStorage.removeItem('mango.youtube.resume');
        if(query!==null&&info.accounts.google?.scopes?.includes('youtube')){
          return go('browser',{media:{site:'youtube',method:'google',q:query}});
        }
        open('google',info);
      } else if (Object.hasOwn(names,c.connect)) {
        open(c.connect,info);
        if(c.scope==='youtube')root._data.youtubeQuery=c.youtubeQuery;
        if(c.connect==='google'&&['media','photos','youtube'].includes(c.scope)){
          const current=info.accounts.google?.scopes||[];
          const chosen=c.scope==='media'?['photos','youtube']:[c.scope];
          const requested=new Set([...current.filter(x=>!info.mediaRedirect||['photos','youtube'].includes(x)),...chosen]);
          for(const option of root.querySelectorAll('[name=cn-scope]'))option.checked=requested.has(option.value);
          const setup=root.querySelector('[name=cn-scope]').closest('details');
          setup.open=!chosen.every(x=>current.includes(x));
          $('cn-feedback').textContent=c.scope==='media'?'Разрешения можно выбрать по отдельности.':c.scope==='photos'?'Google Фото · доступ только к выбранным фотографиям и видео.':'YouTube · чтение и поиск видео.';
        }
        if(c.archive && $('cn-archive'))$('cn-archive').closest('details').open=true;
      }
    } catch { if(root.isConnected)$('cn-hint').textContent='Проверьте доступность сервера и хранилища вкладки.' }
  }
  function googleForm(info,a){
    if(info.mediaRedirect){
      const ready=callback===info.mediaRedirect&&window.self===window.top;
      const existing=a?.scopes||[];
      const media=existing.filter(x=>['photos','youtube'].includes(x));
      const start=info.mediaRedirect.replace(/google-return\.html$/,'#google-media');
      return `<details id="cn-google-media" ${media.length?'':'open'}><summary>Google Фото и YouTube</summary>
        <p>Выберите доступ для этой вкладки. Mango сможет читать данные до часа. Снимки вы выбираете сами.</p>
        ${['photos','youtube'].map(k=>`<label class="cn-check"><input type="checkbox" name="cn-scope" value="${k}" ${!media.length||media.includes(k)?'checked':''}>${esc(scopes[k])}</label>`).join('')}
        ${ready?`<p>${action('oauth','Войти через Google','primary')}</p>`:
          `<p>Откройте Mango в отдельной вкладке браузера, чтобы Google смог вернуть вас сюда.</p>${linkBtn(start,'Открыть Mango для входа')}`}
        <small>Доступ к остальным фотографиям и полной истории просмотров не предоставляется.</small></details>
        <details><summary>Другие сервисы Google</summary>
        <p>Для каждого подключения используется один клиент. Новый вход заменит текущее подключение Google в этой вкладке.</p>
        ${info.otherGoogleConfigured?'':`<code>${esc(callback)}</code>${action('copy','Скопировать адрес','small')}
           ${field('client','Client ID','…apps.googleusercontent.com')}${field('secret','Client secret','','password')}`}
        ${Object.entries(scopes).filter(([k])=>!['photos','youtube'].includes(k)).map(([k,t])=>`<label class="cn-check"><input type="checkbox" name="cn-other-scope" value="${k}" ${existing.includes(k)?'checked':''}>${esc(t)}</label>`).join('')}
        <p>${action('oauth-other','Подключить другой сервис')}</p></details>`;
    }
    return `<details ${a?'':'open'}><summary>${a?'Изменить разрешения':'Настроить вход Google'}</summary>
      ${info.oauthConfigured?'<p>Приложение OAuth настроено на сервере.</p>':`<p>Нужен ваш клиент OAuth типа «Веб-приложение». В Google Cloud включите нужные API и добавьте точный адрес возврата.</p>
      <code>${esc(callback)}</code>${action('copy','Скопировать адрес','small')}
      <p>${linkBtn('https://console.cloud.google.com/auth/clients','Клиенты Google Cloud')}</p>
      ${field('client','Client ID','…apps.googleusercontent.com')}${field('secret','Client secret','','password')}`}
      <p>Выберите права. Для Фото нужен Google Photos Picker API, для YouTube — YouTube Data API v3. История просмотров доступна только у Google.</p>
      ${Object.entries(scopes).map(([k,t])=>`<label class="cn-check"><input type="checkbox" name="cn-scope" value="${k}" ${(a?.scopes||['drive']).includes(k)?'checked':''}>${esc(t)}</label>`).join('')}
      <p>${action('oauth','Войти через Google','primary')}</p>
      <small>Вход откроется в этой вкладке. Сохраните несохранённый текст перед переходом.</small></details>`;
  }
  function setup(k,info,a){
    if(k==='telegram')return `<details><summary>Изучить архив канала без бота</summary>
      <p>В Telegram Desktop откройте нужный канал → ⋮ → Экспорт истории чата → JSON. Выберите файл result.json только этого канала. До 50 МБ, разбор в браузере без загрузки на сервер.</p>
      <input type="file" id="cn-archive" accept=".json,application/json"><div id="cn-analysis"></div></details>
      ${a?`<p>Чат · ${esc(a.chat)}</p>${a.chat.startsWith('-')?'':`<details><summary>Команды личного бота</summary><p>Отвечать на /status и /jobs в личном чате. В ответ попадут число активных задач и названия пяти последних. Используйте выделенного бота. Опрос его очереди продолжится даже после закрытия вкладки до отключения или истечения доступа.</p>
      ${action(a.listening?'stop':'listen',a.listening?'Остановить опрос':'Включить ответы')} ${esc(a.note)}</details>`}`:
      `<p>Для сообщений создайте бота у ${linkBtn('https://t.me/BotFather','BotFather')} и начните с ним чат. Бот не получает вашу историю Telegram.</p>
      ${field('token','Токен бота','','password')}${field('chat','Числовой ID чата','Например, 123456789')}${action('connect','Проверить бота и чат','primary')}`}`;
    if(k==='github')return `${a?action('repos','Мои репозитории'):`<details><summary>Личные проекты и создание задач</summary>
      <p>Создайте токен fine-grained для выбранных репозиториев. Для записи нужна только привилегия Issues · Read and write. Выбирайте остальные права по необходимости.</p>
      ${linkBtn('https://github.com/settings/personal-access-tokens','Настройки GitHub')}
      ${field('token','Токен GitHub','','password')}${action('connect','Проверить GitHub','primary')}</details>`}
      ${field('repo','Репозиторий','owner/repository или https://github.com/…')}
      <div class="row">${action('issues','Задачи')}${action('pulls','PR')}${action('commits','Коммиты')}${action('runs','Actions')}</div>`;
    const has=s=>a?.scopes.includes(s);
    return googleForm(info,a)+(!a?'':`<p>${a.scopes.map(x=>esc(scopes[x])).join(' · ')}</p>
      ${has('drive')||has('catalog')?field('query','Поиск файлов','Часть названия или пустое поле')+action('drive','Найти на Диске'):''}
      ${has('sheets')?field('sheet','Ссылка или ID таблицы')+field('page','Лист','По умолчанию первый')+action('sheets','Прочитать A1:J20'):''}
      <div class="row">${has('calendar')?action('calendar','Ближайшие события'):''}
      ${has('youtube')?action('yt-open','Поиск на YouTube')+action('subscriptions','Подписки YouTube')+action('liked','Понравившиеся')+action('playlists','Плейлисты')+linkBtn('https://myactivity.google.com/product/youtube','История на устройстве'):''}
      ${has('photos')?action('select','Выбрать в Google Фото')+action('list','Загрузить список выбранного'):''}</div>`);
  }
  function editor(k,a){
    if(!a)return '';
    const keys=k==='google'?['docs','drive','sheets','gmail'].filter(v=>a.scopes.includes(v==='docs'?'drive':v)):[k==='github'?'issue':'telegram'];
    if(!keys.length)return '';
    const jobs=Object.fromEntries(state.jobs.filter(j=>j.state==='done').map(j=>[j.id,j.title]));
    return `<details id="cn-editor" ${k==='telegram'||report4?'open':''}><summary>Подготовить текст или отчёт</summary>
      <label>Действие<select id="cn-kind">${opts(Object.fromEntries(keys.map(key=>[key,exports[key]])))}</select></label>
      <div id="cn-to">${field('email','Кому','name@example.org','email')}</div>
      <div id="cn-subject">${field('title','Название или тема','Mango')}</div>
      ${Object.keys(jobs).length?`<label>Завершённая задача<select id="cn-job">${opts(jobs,report4)}</select></label>${action('report','Вставить отчёт','small')}`:''}
      <label>Содержание<textarea rows="6" id="cn-text" maxlength="12000"></textarea></label>
      <small id="cn-tip"></small><div>${action('preview','Проверить перед отправкой','primary')}</div>
      </details><section id="cn-check" hidden></section>`;
  }
  function editKind(){
    if(!$('cn-kind'))return;
    const kind=input('kind');
    $('cn-to').hidden=kind!=='gmail';
    $('cn-subject').hidden=['telegram','sheets'].includes(kind);
    $('cn-tip').textContent=({sheets:'Строки разделяйте переносом, столбцы табуляцией. Укажите таблицу выше.',issue:'Проверьте репозиторий выше. Задачу увидят все, у кого есть доступ.',telegram:'До 4096 символов. Получатель указан выше.'})[kind]||'Проверьте содержание перед отправкой.';
  }
  function open(k,info){
    const modal=$('cn-modal');
    if(!modal)return;
    update(info);
    const a=info.accounts[k];
    modal._data={k,info,rows:[]};
    modal.innerHTML=`<div class="row"><h2>${names[k]}</h2><div class="grow"></div>${action('close','Закрыть','small')}</div>
      ${a?`<div class="cn-account"><b>${esc(a.label)}</b><small>До ${Math.ceil(a.seconds/60)} мин</small>${action('disconnect','Отключить','small')}</div>`:k==='google'&&info.mediaRedirect?'<small>Клиент Google настроен · чтение по вашему разрешению</small>':'<small>Вводите ключи только на своём личном сервере Mango.</small>'}
      ${setup(k,info,a)}<section id="cn-output" hidden></section>${editor(k,a)}
      <output id="cn-feedback" role="status"></output>`;
    if($('cn-kind'))$('cn-kind').onchange=editKind;
    if($('cn-archive'))$('cn-archive').onchange=archive;
    editKind();
    if(!modal.open)modal.showModal();
    modal.scrollTop=0;
  }


  function results(result){
    const out=$('cn-output'), rows=result.rows||[], data=$('cn-modal')._data;
    data.rows=rows;
    data.view=result.view;data.page=result.page;
    out.hidden=false;
    out.innerHTML=`<div class="row"><b>${esc(result.label||'Результаты')} · ${rows.length}</b>${rows.length&&!['liked','subscriptions','playlists'].includes(result.view)?action('download','Скачать JSON','small'):''}</div>
      ${rows.length?'<input id="cn-search" type="search" placeholder="Найти в результатах" aria-label="Найти в результатах">':''}
      ${result.view==='photos'?`<div class="row"><label>Месяц (UTC)<input type="month" id="cn-month"></label><label>Показать<select id="cn-media"><option value="">Все файлы</option><option value="image/">Фото</option><option value="video/">Видео</option></select></label></div>`:''}
      <div id="cn-list"></div><div class="row" id="cn-paging"></div>
      ${result.more?action('more','Следующие файлы Google Фото'):result.page?action('yt-next','Далее в YouTube'):''}`;
    const list=$('cn-list');
    let offset=0;
    function draw(){
      let html='';
      const q=input('search').toLowerCase();
      const visible=rows.filter(r=>String(r.Дата||'').startsWith(input('month'))&&String(r.Тип||'').startsWith(input('media'))&&Object.values(r).join(' ').toLowerCase().includes(q));
      for(const r of visible.slice(offset,offset+50)){
        const extra=r.url&&/^https:\/\/(github\.com|drive\.google\.com|www\.youtube\.com)\//.test(r.url)?linkBtn(r.url,'Открыть'):'';
        const choose=r.Репозиторий?`<button data-ca="choose" data-repo="${esc(r.Репозиторий)}">Выбрать</button>`:'';
        const photo=r.imageKey?`<button data-ca="photo" data-key="${esc(r.imageKey)}">Миниатюра</button><button data-ca="layout" data-key="${esc(r.imageKey)}">Снимок в код</button>`:'';
        html+='<article>'+Object.entries(r).filter(([key])=>!['imageKey','url'].includes(key)).map(([key,v])=>
          '<div><small>'+esc(key)+'</small> '+esc(v)+'</div>').join('')+extra+choose+photo+'</article>';
      }
      list.innerHTML=html||'Нет записей.';
      const paging=$('cn-paging');
      paging.innerHTML=visible.length?`${offset?'<button id="cn-prev">Назад</button>':''} ${offset+1}–${Math.min(offset+50,visible.length)} из ${visible.length} ${offset+50<visible.length?'<button id="cn-next">Далее</button>':''}`:'';
      if($('cn-prev'))$('cn-prev').onclick=()=>{offset-=50;draw();list.scrollTop=0};
      if($('cn-next'))$('cn-next').onclick=()=>{offset+=50;draw();list.scrollTop=0};
    }
    for(const key of ['cn-search','cn-month','cn-media'])if($(key))$(key).oninput=()=>{offset=0;draw()};
    draw();
  }
  async function archive(e){
    const file=e.target.files[0], box=$('cn-analysis');
    if(!file)return;
    box.textContent='Читаем архив…';
    try{
      if(file.size>50*1024**2)throw Error('Выберите файл JSON до 50 МБ.');
      const data=JSON.parse(await file.text());
      if(!box.isConnected||file!==e.target.files[0])return;
      if(!Array.isArray(data.messages)||data.chats)throw Error('Выберите экспорт одного канала.');
      const rows=[], months=new Map();
      for(const m of data.messages){
        if(m?.type!=='message')continue;
        const text=Array.isArray(m.text)?m.text.map(x=>typeof x==='string'?x:x?.text||'').join(''):String(m.text||'');
        const date=String(m.date||'').slice(0,10);
        const month=date.slice(0,7)||'Без даты';
        months.set(month,1+(months.get(month)||0));
        rows.push({Номер:m.id,Дата:date,Тип:m.photo?'Фото':m.media_type|| (m.file?'Файл':m.poll?'Опрос':'Текст'),Текст:text||m.poll?.question||'Без подписи'});
      }
      rows.sort((a,b)=>b.Дата.localeCompare(a.Дата));
      box.textContent=Array.from(months,([k,n])=>k+' · '+n).sort().reverse().join(' / ')||'Нет публикаций.';
      results({rows,label:String(data.name||'Архив Telegram')});
    } catch(e){box.textContent=e instanceof SyntaxError?'Ошибка чтения JSON. Нужен result.json.':e.message}
  }
  main.addEventListener('click', async event=>{
    const button=event.target.closest('[data-ca],[data-open-cn]');
    if(!button||button.disabled||!$('cn-modal'))return;
    const modal=$('cn-modal'), key=button.dataset.ca, data=modal._data;
    const feedback=$('cn-feedback');
    const valid=()=>modal.isConnected&&modal.open&&data===modal._data;
    const note=t=>{if(valid())feedback.textContent=t};
    button.disabled=true;
    try{
      if(button.dataset.openCn||key==='refresh'){
        const info=await call('status');
        if(!modal.isConnected)return;
        if(key==='refresh'){update(info);return}
        if($('dialog4').open)$('dialog4').close();
        open(button.dataset.openCn,info);
        return;
      }
      if(key==='close'){modal.close();return}
      const service=data.k;
      note('Выполняется…');
      const showInfo=info=>{if(valid())open(service,info);else update(info)};
      if(key==='connect'){
        const payload={service,token:input('token'),chat:input('chat')};
        $('cn-token').value='';
        showInfo(await call('connect',payload));return;
      }
      if(key==='disconnect'){showInfo(await call('disconnect',{service}));return}
      if(key==='copy'){await navigator.clipboard.writeText(callback);note('Адрес скопирован.');return}
      if(key==='yt-open'){modal.close();return go('browser',{media:{site:'youtube',method:'google',q:data.youtubeQuery}})}
      if(key==='oauth'||key==='oauth-other'){
        const selector=key==='oauth'?'cn-scope':'cn-other-scope';
        const scopes=Array.from(modal.querySelectorAll(`[name="${selector}"]:checked`),i=>i.value);
        if(!scopes.length)throw Error('Выберите хотя бы одно разрешение.');
        const payload={redirect:callback,scopes};
        if(key==='oauth-other'||!data.info.mediaRedirect)Object.assign(payload,{client:input('client'),secret:input('secret')});
        if($('cn-secret'))$('cn-secret').value='';
        const r=await call('oauth',payload);
        if(valid()&&new URL(r.url).origin==='https://accounts.google.com'){
          sessionStorage.removeItem('mango.youtube.resume');
          const q=data.youtubeQuery;
          if(scopes.includes('youtube')&&typeof q==='string'&&q.length<=100&&!q.includes('://'))
            sessionStorage.setItem('mango.youtube.resume',q);
          location.assign(r.url);
        }
        return;
      }
      if(key==='listen'||key==='stop'){
        if(key==='listen'&&!confirm('Разрешить ответы на /jobs, /status и /help в этом личном чате до конца подключения? Бот покажет названия задач.')){note('Отменено.');return}
        showInfo(await call('listen',{enabled:key==='listen',approved:true}));return;
      }
      if(key==='choose'){$('cn-repo').value=button.dataset.repo;note('Репозиторий выбран.');return}
      if(key==='layout'){
        const r=await call('photos',{view:'image',key:button.dataset.key});
        if(!valid())return;
        const bytes=Uint8Array.from(atob(r.image.split(',')[1]),c=>c.charCodeAt(0));
        modal.close();return go('layout',{file:new File([bytes],'photos-preview',{type:r.image.split(';')[0].slice(5)})});
      }
      if(key==='photo'){
        const r=await call('photos',{view:'image',key:button.dataset.key});
        if(valid()){const image=new Image();image.src=r.image;image.alt='Выбранное фото';button.replaceWith(image)}
      }
      if(key==='download'){
        const rows=data.rows.map(({imageKey,...r})=>r);
        const url=URL.createObjectURL(new Blob([JSON.stringify(rows,null,2)],{type:'application/json'}));
        const a=document.createElement('a');a.href=url;a.download='Mango-'+service+'.json';a.click();
        setTimeout(()=>URL.revokeObjectURL(url),30000);
      }
      if(['liked','playlists','subscriptions','yt-next'].includes(key)){
         const r=await call('read',key==='yt-next'?{view:data.view,page:data.page}:{view:key});
         if(valid())results(r)
      }
      if(['select','list','more'].includes(key)){
        clearTimeout(data.pickerTimer);
        data.pickerRun=(data.pickerRun||0)+1;
      }
      if(['repos','issues','pulls','commits','runs','drive','calendar','sheets','select','list','more'].includes(key)){
        const params={view:key};
        if(service==='github')params.repo=input('repo');
        if(key==='drive')params.query=input('query');
        if(key==='sheets')Object.assign(params,{sheet:input('sheet'),page:input('page')});
        const r=await call(['select','list','more'].includes(key)?'photos':'read',params);
        if(!valid())return;
        if(r.picker){
          const out=$('cn-output');out.hidden=false;
          out.innerHTML=linkBtn(r.picker,'Открыть Google Фото')+'<p>Отметьте снимки и завершите выбор. Когда вернётесь в Mango, список загрузится автоматически. Можно также нажать «Загрузить список выбранного».</p>';
          const run=data.pickerRun;
          const expires=Date.now()+1000*(r.timeout??180);
          const delay=Math.max(3000,1000*(r.interval||5));
          const current=()=>valid()&&run===data.pickerRun;
          async function poll(){
            if(!current())return;
            if(Date.now()>=expires)return note('Автопроверка завершена. Нажмите «Загрузить список выбранного».');
            if(document.hidden){data.pickerTimer=setTimeout(poll,delay);return}
            try{
              const result=await call('photos',{view:'pending'});
              if(!current())return;
              if(result.waiting)data.pickerTimer=setTimeout(poll,delay);
              else{results(result);note('Выбранные материалы загружены.')}
            }catch(err){if(current())note(err.message+' Можно загрузить список вручную.')}
          }
          if(delay<expires-Date.now())data.pickerTimer=setTimeout(poll,delay);
          out.scrollIntoView({block:'nearest'});
        } else results(r);
      }
      if(key==='report'){
        const r=await call('report',{job:input('job')});
        if(!valid())return;
        $('cn-title').value=r.title;
        $('cn-text').value=r.text;
        note(r.truncated?'Показаны первые 12 000 символов. Проверьте текст.':'Отчёт вставлен. Проверьте текст.');return;
      }
      if(key==='preview'){
        const kind=input('kind');
        const payload={kind,text:input('text'),title:input('title')};
        for (const k of ({issue:['repo'],sheets:['sheet','page'],gmail:['email']}[kind]||[]))payload[k]=input(k);
        const r=await call('preview',payload);
        if(!valid())return;
        const box=$('cn-check');
        data.ticket=r.ticket;
        $('cn-editor').hidden=true;
        box.hidden=false;
        box.innerHTML=`<h3>${esc(exports[r.kind])}</h3><p>${esc(r.account)} → <b>${esc(r.destination)}</b></p>
          <b>${esc(r.title)}</b><pre>${esc(typeof r.body==='string'?r.body:JSON.stringify(r.body,null,2))}</pre>
          <small>Подтверждение действует 2 минуты. Запись произойдёт один раз.</small>
          <div class="row">${action('cancel','Изменить')}${action('send','Подтвердить и отправить','primary')}</div>`;
        box.scrollIntoView({block:'nearest'});
      }
      if(key==='cancel'||key==='send'){
        const ticket=data.ticket;
        if(!ticket)return;
        data.ticket='';
        $('cn-check').replaceChildren();
        $('cn-check').hidden=true;
        $('cn-editor').hidden=false;
        const r=await call(key,key==='send'?{ticket,approved:true}:{ticket});
        note(r.receipt||'Отправка отменена.');
        if(valid()&&r.url&&/^https:\/\/(github\.com|docs\.google\.com|drive\.google\.com)\//.test(r.url)){
          feedback.insertAdjacentHTML('beforeend',linkBtn(r.url,'Открыть результат'));
        }
        return;
      }
      note('');
    } catch(err){
      if(valid()&&feedback){note(err.message);feedback.scrollIntoView({block:'nearest'})}
      else notify(err.message);
    } finally{button.disabled=false}
  });
  return {panel,mount,entry,status:()=>call('status'),mediaSearch:body=>call('media-search',body)};
})();
