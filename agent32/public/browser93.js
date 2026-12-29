'use strict';
const browser93 = (() => {
  const storage = 'mango.browser.stars.v1';
  const sources={yandex:'Яндекс',google:'Google',web:'DuckDuckGo',all:'Все источники',wiki:'Википедия',news:'Hacker News',papers:'Crossref',images:'Изображения',video:'Видео'};
  const external={google:'https://www.google.com/search?q=',yandex:'https://yandex.ru/search/?text='};
  const preference='mango.browser.source.v1';
  function selected(){
    try{const key=localStorage.getItem(preference);if(Object.hasOwn(sources,key))return key}catch{}
    return 'yandex';
  }
  const sections={
    search:['Поиск',external.yandex],
    images:['Картинки','https://yandex.ru/images/search?text='],
    video:['Видео','https://yandex.ru/video/search?text='],
    maps:['Карты','https://yandex.ru/maps/?text='],
    products:['Товары','https://market.yandex.ru/search?text='],
    translate:['Переводчик','https://translate.yandex.ru/?text=']
  };
  const directSites=new Set(['web.telegram.org','accounts.google.com','mail.google.com','drive.google.com','photos.google.com']);
  // Google account data must stay in the browser where the user signed in.
  const deviceHosts=new Set(['youtube.com','www.youtube.com','m.youtube.com','music.youtube.com','studio.youtube.com','youtu.be','myactivity.google.com','one.google.com']);
  // Personal pages stay on the device. Only public YouTube home/search can use the cloud job.
  function onDevice(url){
    if(!url)return false;
    const u=new URL(url),host=u.hostname.replace(/\.$/,'');
    return deviceHosts.has(host)&&!media12.youtubeHome(u);
  }
  function inline(url){
    const data=media12.address(url);
    return data&&(data.video||data.site==='photos')?data:null;
  }
  async function openYouTube(url){
    const target=media12.address(url);
    if(target?.site!=='youtube'||target.video)return false;
    const version=epoch;
    if(document.documentElement.dataset.mangoYoutube==='panel'&&await media12.native(url))return true;
    if(version!==epoch)return true;
    let check;
    try{check=await api('plugins/control/youtube-site',{})}catch{return version!==epoch}
    if(version!==epoch)return true;
    if(check.state!=='proxy'||check.code!==403)return false;
    await media12.open({...target,sourcePage:url,blocked:true,method:'google'});
    return true;
  }
  function optionsFor(url){
    const rule=media12.address(url);
    if(rule)return rule;
    const host=new URL(url).hostname.replace(/^www\./,'');
    if(host==='reddit.com')return {site:'reddit'};
    if(host==='bsky.app')return {site:'bluesky'};
    return null;
  }
  const personal=url=>url&&(onDevice(url)||directSites.has(new URL(url).hostname));
  let previous=null,section='search',searchId=0;
  const button=(op,caption,ico='',value='',cls='small')=>
    `<button type="button" data-br="${op}" data-value="${esc(value)}" class="${cls}">${ico?icon(ico):''}${esc(caption)}</button>`;
  const mozgChat=url=>url==='https://app.mozg.world/chat'||url==='https://app.mozg.world/chat/';
  function address(source){
    const text=source.trim();
    if(!text)throw Error('Введите адрес сайта или запрос.');
    if(/^[a-z][a-z0-9+.-]*:/i.test(text)&&!/^https?:\/\//i.test(text)&&!/^site:/i.test(text))
      throw Error('Для сайта нужен публичный адрес HTTPS.');
    if(!/^https?:\/\//i.test(text)&&!/^[^\s./@?#:]+\.[^\s/@?#]+(?:[\/?#]\S*)?$/u.test(text)){
      if(/(?:password|access_token|api_key|client_secret|token)\s*=/i.test(text))throw Error('Не вводите пароли или ключи.');
      if(!/\s/.test(text)&&text.includes('@')&&text.indexOf('@')>0)throw Error('Не вводите адреса почты и пароли.');
      if(text.length>600)throw Error('Сократите поисковую фразу до 600 символов.');
      return '';
    }
    if(/[\s\\]/.test(text))throw Error('Проверьте адрес. Вставьте одну ссылку без пробелов.');
    let url;
    try{url=new URL(/^https?:\/\//i.test(text)?text:'https://'+text)}
    catch{throw Error('Проверьте адрес сайта.')}
    if(url.username||url.password||url.port||!url.hostname.includes('.')||url.href.length>2400||
      /(?:^|[?&#])(access_token|token|api_key|password|client_secret|code)=/i.test(url.href))
      throw Error('Используйте общедоступную ссылку без ключей и данных входа.');
    url.protocol='https:';
    return url.href;
  }
  function label(url){
    if(url===demo)return 'Мастерская Mango';
    try{return new URL(url).hostname.replace(/^www\./,'')}catch{return 'Страница'}
  }
  function stars(){
    try{
      const items=JSON.parse(localStorage.getItem(storage)||'[]');
      return Array.isArray(items)?items.filter(v=>typeof v==='string'&&address(v)===v).slice(0,36):[];
    }catch{return []}
  }
  function recent(){
    const seen=new Set(), list=[];
    for(const j of state.jobs){
      if(!['browser','fetch'].includes(j.mode)||!['live','done'].includes(j.state))continue;
      const src=j.config?.urls?.[0];
      if(!src||src===demo||seen.has(src))continue;
      try{if(address(src)!==src)continue}catch{continue}
      seen.add(src);list.push(src);
      if(list.length===5)break;
    }
    return list;
  }
  const starIcon=filled=>`<svg viewBox="0 0 24 24" aria-hidden="true" width="18" height="18" fill="${filled?'currentColor':'none'}" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="m12 3 2.8 5.9 6.5.9-4.7 4.6 1.1 6.5-5.7-3.1-5.7 3.1 1.1-6.5-4.7-4.6 6.5-.9Z"/></svg>`;
  function star(url,saved){
    const name=saved?'Убрать из закладок':'В закладки';
    return `<button type="button" class="br-star" data-br="star" data-value="${esc(url)}" title="${name}" aria-label="${name}" aria-pressed="${saved}">${starIcon(saved)}</button>`;
  }
  function list(urls,empty){
    const bookmarks=stars();
    return urls.map(url=>`<div class="br-link"><button type="button" data-br="open" data-value="${esc(url)}" title="${esc(url)}">${icon('globe')}<span><b>${esc(label(url))}</b><small>${esc(url.slice(8))}</small></span></button>${star(url,bookmarks.includes(url))}</div>`).join('')||`<p class="br-empty">${empty}</p>`;
  }
  let vpnState=null;
  function paintVpn(info){
    vpnState=info;
    const b=main.querySelector('[data-br=vpn]');
    if(!b)return;
    b.classList.toggle('vpn-active',!!info.selected&&!info.blocked);
    b.classList.toggle('vpn-blocked',info.blocked);
    b.textContent=info.blocked?'VPN · стоп':info.selected?'VPN · '+info.selected:'VPN';
    b.title=info.reason||'Системный VPN на сервере Mango';
  }
  function torDialog(){
    const modal=document.createElement('dialog');
    modal.className='br-vpn11';
    modal.setAttribute('aria-labelledby','tor-title');
    modal.innerHTML='<form method="dialog"><h2 id="tor-title">Tor Browser</h2><button aria-label="Закрыть">×</button></form>'+
      '<p>Для приватного просмотра запустите Tor Browser на своём устройстве. В обновлённом Mango Browser 13 нажмите «Tor» на панели, чтобы скачать приложение или указать папку установки.</p>'+
      '<strong>Облачные вкладки Web Agent используют обычную сеть сервера.</strong>'+
      '<p>Откройте check.torproject.org в самом Tor Browser, чтобы проверить подключение. Кнопка ниже только копирует адрес.</p>'+
      '<div class="row"><button type="button" data-tor-copy>Скопировать адрес проверки</button></div>'+
      '<p role="status" aria-live="polite"></p>'+
      '<a href="https://www.torproject.org/download/" target="_blank" rel="noreferrer noopener">Сайт Tor Project в обычной вкладке</a>';
    modal.querySelector('[data-tor-copy]').onclick=async()=>{
      const state=modal.querySelector('[role=status]');
      try{
        await navigator.clipboard.writeText('https://check.torproject.org/');
        state.textContent='Скопировано. Вставьте адрес в Tor Browser.';
      }catch{state.textContent='Скопируйте вручную — https://check.torproject.org/';}
    };
    document.body.append(modal);
    modal.onclose=()=>modal.remove();
    modal.showModal();
  }
  async function vpnDialog(){
    const modal=document.createElement('dialog');
    modal.className='br-vpn11';
    modal.setAttribute('aria-labelledby','vpn-title');
    modal.innerHTML=`<form method="dialog"><h2 id="vpn-title">VPN на сервере</h2><button aria-label="Закрыть настройки VPN">×</button></form>
      <p>Настройка действует на публичные вкладки и встроенный поиск Mango. Для личного Telegram, запросов к ИИ и внешних вкладок действуют их собственные настройки сети.</p>
      <strong role="status">Проверяем сеть…</strong>
      <label>Сетевой интерфейс<select aria-label="Сетевой интерфейс" disabled></select></label>
      <details><summary>Поддерживаемые протоколы</summary><p data-options></p><p>Туннель должен быть подключён в Linux. Дополнительные интерфейсы задаются в MANGO_VPN_DEVICES. Системный DNS настраивается отдельно. Mango не хранит ключи VPN.</p></details>
      <div class="row"><button type="button" data-recheck>Обновить</button><button class="primary" type="button" data-apply disabled>Применить</button></div>`;
    document.body.append(modal);
    modal.onclose=()=>modal.remove();
    modal.showModal();
    const pick=modal.querySelector('select'),apply=modal.querySelector('[data-apply]'),refresh=modal.querySelector('[data-recheck]');
    const state=modal.querySelector('strong');
    async function check(save){
      if(save&&!pick.value&&vpnState?.selected&&!confirm('Отключить привязку к VPN? Новые запросы пойдут через обычную сеть сервера.'))return;
      pick.disabled=apply.disabled=refresh.disabled=true;
      try{
        const info=await api('vpn',save?{device:pick.value}:undefined);
        paintVpn(info);
        modal.querySelector('[data-options]').textContent=info.protocols.join(' · ');
        state.textContent=info.blocked?'Запросы остановлены. '+info.reason:info.selected?'Выбран интерфейс '+info.selected+'. При потере туннеля запросы остановятся.':info.reason||'Обычная сеть сервера. Выберите подключённый туннель.';
        pick.replaceChildren(new Option('Обычная сеть сервера',''));
        for(const [device,type] of Object.entries(info.devices))pick.add(new Option(type+' · '+device,device));
        if(info.selected&&!info.devices[info.selected])pick.add(new Option(info.selected+' · недоступен',info.selected));
        pick.value=info.selected;
        pick.disabled=pick.options.length<2;
        pick.onchange=()=>{apply.disabled=pick.value===info.selected};
      }catch(e){state.textContent=e.message}
      finally{refresh.disabled=false}
    }
    refresh.onclick=()=>check(false);apply.onclick=()=>check(true);
    await check(false);
  }
  function favorites(){
    queueMicrotask(()=>{
      if(vpnState)paintVpn(vpnState);
      api('vpn').then(paintVpn).catch(()=>{});
    });
    const saved=stars().slice(0,12).map(url=>button('open',label(url),'globe',url,'ghost small')).join('');
    return `<nav class="br-saved" aria-label="Панель закладок">
      <button type="button" data-terminal class="small ghost" title="Терминал · Ctrl + &#96;"><b aria-hidden="true">›_</b> Терминал</button>
      <button type="button" data-br="tor" class="small ghost" title="Tor Browser на устройстве">Tor</button>
      <button type="button" data-br="vpn" class="small ghost" title="Системный VPN на сервере Mango">VPN</button>
      <button type="button" data-br="media" class="small ghost">Медиа</button>
      <button type="button" data-br="google-media" class="small ghost">Фото и YouTube</button>
      <button type="button" data-br="mozg" class="small ghost">Mozg AI</button>
      <button type="button" data-br="personal" class="small ghost"><span class="br-plane">➤</span>Личный Telegram</button>
      <a class="br-yt-shortcut" href="#youtube"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect fill="#ec3041" x="1" y="4" width="22" height="16" rx="5"/><path fill="white" d="M10 8l7 4-7 4Z"/></svg>Мой YouTube</a>
      ${saved}${btn('mode','История','repeat','small ghost','history')}</nav>`;
  }
  function omnibox(){
    const last=state.jobs.find(j=>j.mode==='browser'&&j.state==='live');
    return `<form class="br-livebar br-homebar" id="br-top">
      <button type="button" class="icon" title="Вернуться к вкладке" aria-label="Вернуться к вкладке" ${last?'data-a="job" data-id="'+esc(last.id)+'"':'disabled'}>${icon('back')}</button>
      <button type="button" class="icon" title="Вперёд" aria-label="Вперёд" disabled>${icon('right')}</button>
      <button type="button" class="icon" data-a="mode" data-id="browser" title="Обновить" aria-label="Обновить">${icon('repeat')}</button>
      <input id="br-omni" autocomplete="off" spellcheck="false" placeholder="Поиск или адрес" aria-label="Адрес новой вкладки" enterkeyhint="go" maxlength="2400" required>
      <button type="button" class="br-star" data-br="save-omni" aria-label="Сохранить адрес" title="Сохранить адрес">${starIcon(false)}</button>
      <button type="submit" class="icon" aria-label="Перейти" title="Перейти">${icon('right')}</button>
    </form>${favorites()}`;
  }
  function panel(c,adv){
    const advanced=c.q||c.steps?.length;
    return `<div class="br93">${omnibox()}
      <div class="br-launch">
      <div class="title br-head"><h1>Браузер Mango</h1>
        <span><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 19a5.5 5.5 0 0 1-1-10.9A7.5 7.5 0 0 1 20 10.5 4.5 4.5 0 0 1 18.2 19Z"/></svg> Chromium в Cloud</span>
      </div>
      <form class="composer br-form" id="compose">
        <div class="br-bar">${icon('search')}<input id="urls" name="urls" type="text" autocomplete="off" maxlength="2400" enterkeyhint="go" aria-label="Поиск или адрес сайта" placeholder="Поиск или адрес сайта" required value="${esc(c.urls?.[0]||'')}">
          <button type="button" data-br="clear" class="icon" aria-label="Очистить" hidden>${icon('close')}</button><button id="send" class="primary"><span>Найти</span>${icon('right')}</button></div>
        <div class="br-sections" id="br-sections" role="group" aria-label="Раздел Яндекса">
          ${Object.entries(sections).map(([id,[name]])=>button('section',name,'',id,'ghost small')).join('')}
        </div>
        <a id="br-telegram" hidden href="#personal-telegram">
          <span class="cn-mark telegram">➤</span><span><b>Telegram Web</b><small>web.telegram.org/a/</small></span>
          <span>Открыть в Mango ${icon('right')}</span>
        </a>
        <div class="br-options"><select id="br-source" aria-label="Где искать">${opts(sources,selected())}</select>
          <button type="button" data-br="bookmark" class="ghost small" hidden>${starIcon(false)} В закладки</button>
          ${studio.voice?xbtn('voice','Голос','urls','ghost small','mic'):''}
          <small class="br-tip" id="br-tip"></small>
          ${button('demo','Открыть демо','browser','','ghost small')}</div>
        <details class="br-more" ${advanced?'open':''}><summary>${icon('ai')} Задание для ИИ</summary>
          <p class="hint">Укажите адрес публичного сайта в поисковой строке. На открытой странице задание можно дать и позже.</p>
          <label>Вопрос о странице<input id="q" name="q" maxlength="600" placeholder="Что главное на этой странице?" value="${esc(c.q)}"></label>
          <label>Команды · по одной на строку<textarea name="steps" id="steps" rows="2" placeholder="Введи «Forma»&#10;Нажми «Найти»">${esc((c.steps||[]).join('\n'))}</textarea></label>
          <div class="formgrid" id="opts" hidden>${adv}</div>
          <div class="row tools">${btn('options','Фильтры','tune','ghost')}<div class="grow"></div>${state.ai?`<label class="check"><input type="checkbox" name="ai" ${c.ai===false?'':'checked'}>${icon('ai')}ИИ</label>`:''}</div>
        </details>
      </form></div>
      <section id="br-results" hidden></section>
      <div class="br-personal">
        ${activity102.card()}
        ${personal93.tile()}
      </div>
      ${activity102.layout()}
      <div class="br-sectionhead"><h2>Быстрый доступ</h2>${btn('mode','Интеграции','integrations','ghost small','integrations')}</div>
      <div class="br-services">
        <div><a target="_blank" rel="noreferrer noopener" href="https://web.telegram.org/a/"><span class="cn-mark telegram">➤</span>Telegram на устройстве ${icon('ext')}</a>${btn('telegram-archive','Разобрать архив','','ghost small')}</div>
        <div><a target="_blank" rel="noreferrer noopener" href="https://www.google.com/"><span class="cn-mark google">G</span>Google ${icon('ext')}</a>${button('connect','Сервисы Google','','google','ghost small')}</div>
        <div><a target="_blank" rel="noreferrer noopener" href="https://github.com/"><span class="cn-mark github">GH</span>GitHub ${icon('ext')}</a>${button('connect','Репозитории','','github','ghost small')}</div>
      </div><small class="br-hint">Ссылки со значком ${icon('ext')} открываются в обычном браузере.</small>
      <div class="br-columns"><section><div class="br-sectionhead"><h2>Недавние</h2>${btn('mode','История','','ghost small','history')}</div><div id="br-recent">${list(recent(),'Здесь появятся адреса открытых страниц.')}</div></section>
      <section><div class="br-sectionhead"><h2>Закладки</h2>${starIcon(false)}</div><div id="br-stars">${list(stars(),'Нажмите звезду рядом со страницей, чтобы сохранить её на этом устройстве.')}</div></section></div>
    </div>`;
  }
  function update(){
    const el=$('urls'), value=el.value.trim();
    let url='';
    try{url=address(value)}catch{}
    const label=url?'Открыть':'Найти';
    $('send').querySelector('span').textContent=label;
    $('send').setAttribute('aria-label',label);
    $('br-source').disabled=!!url;
    main.querySelector('[data-br="clear"]').hidden=!value;
    main.querySelector('[data-br="bookmark"]').hidden=!url;
    const source=$('br-source').value;
    const ya=source==='yandex'&&!url;
    $('compose').classList.toggle('br-ya',ya);
    $('br-sections').hidden=!ya;
    for(const tab of $('br-sections').children)tab.setAttribute('aria-pressed',tab.dataset.value===section);
    el.placeholder=ya?(section==='search'?'Поиск Яндекса':'Яндекс · '+sections[section][0]):'Поиск или адрес сайта';
    $('br-telegram').hidden=!/^(?:(?:веб|web)\s*)?(?:telegram|телеграмм?|тг|tg)(?:\s*(?:web|веб|онлайн|вход))?$/i.test(value);
    $('br-tip').textContent=url?
      inline(url)?'Откроется в Mango. Видео и фотографии загружаются только с вашего разрешения.':personal93.matches(url)?'Откроется личный Telegram в Mango. Вход сохранится для этого браузера.':(personal(url)?'Откроется на вашем устройстве. Вход остаётся в вашем браузере.':'Откроется в облачном Chromium. Только публичные страницы без входа.'):
      (external[source]?'Результаты откроются в новой вкладке.':'Результаты появятся в Mango.');
  }
  function openExternal(href,title){
    const el=$('br-results');
    if(el){
      previous=null;
      el.hidden=false;
      el.innerHTML='<p>'+safeLink(href,title+' ↗')+'</p>';
    }
    window.open(href,'_blank','noopener,noreferrer');
  }
  function display(j){
    const el=$('br-results');
    el.hidden=false;
    const items=j.result?.sources||[], saved=stars();
    el.innerHTML=`<div class="br-sectionhead"><h2>${esc(j.config.q)} · ${items.length}</h2>${button('dismiss','Скрыть')}</div>`+
      items.map(x=>`<article class="br-hit"><div class="row"><small class="grow">${esc(x.source)} · ${esc(label(x.url))}</small>${star(x.url,saved.includes(x.url))}</div>
        <button type="button" class="br-name" data-br="open" data-value="${esc(x.url)}">${esc(x.title||x.url)}</button>
        <p>${esc(x.summary)}</p><div class="row">${onDevice(x.url)?safeLink(x.url,'Открыть на устройстве ↗'):button('open','Открыть в Mango','browser',x.url)+button('read','Прочитать','fetch',x.url)+safeLink(x.url,'В новой вкладке')}</div></article>`).join('')+
      (items.length?`<div class="br-end">${btn('job','Полный отчёт и экспорт','save','small',j.id)}</div>`:'<p>Ничего не найдено. Выберите другой источник или уточните запрос.</p>');
  }
  function clearResults(){
    ++searchId;
    $('send').disabled=false;
    previous=null;
    $('br-results').hidden=true;
  }
  function initAddress(){
    completeAddress($('br-omni'));
    $('br-top').onsubmit=e=>{
      e.preventDefault();
      const q=$('br-omni').value.trim();
      fromBar(q).catch(err=>notify(err.message));
    };
    $('br-omni').onfocus=e=>e.target.select();
    $('br-omni').oninput=()=>{
      let url='';
      try{url=address($('br-omni').value)}catch{}
      const el=main.querySelector('[data-br=save-omni]');
      el.innerHTML=starIcon(stars().includes(url));
      el.disabled=!url;
    };
    $('br-omni').oninput();
  }
  function mount(youtube){
    activity102.mount(youtube);
    initAddress();
    $('urls').oninput=()=>{
      update();
      clearResults();
    };
    $('br-source').onchange=e=>{
      section='search';
      clearResults();
      try{localStorage.setItem(preference,e.target.value)}catch{}
      update();
    };
    if(previous&&!$('urls').value){
      $('urls').value=previous.config.q;
      $('br-source').value=previous.config.channel;
      display(previous);
    }
    update();
  }
  // The address bar stays in Mango. External search engines are explicit on the start page.
  async function fromBar(raw){
    if(address(raw))return run(raw);
    if(!$('br-results'))await go('browser');
    if(!$('br-results'))return;
    const source=$('br-source');
    if(external[source.value])source.value='web';
    $('urls').value=raw.trim();
    $('urls').dispatchEvent(new Event('input'));
    $('br-omni').value=raw.trim();$('br-omni').oninput();
    return run(raw);
  }
  async function run(raw,options={}) {
    const url=address(raw);
    const media=inline(url);
    if(media&&!options.steps?.length&&!options.q)return media12.open(media);
    if(url&&!options.steps?.length&&!options.q&&!options.actions?.length&&media12.address(url)?.site==='youtube'&&await openYouTube(url))return;
    if(mozgChat(url)&&!options.steps?.length&&!options.q)return go('team11',{mozg:true});
    if(personal93.matches(url))return mosaic93.telegramFor(url);
    if(personal(url)){
      if(options.steps?.length||options.q)throw Error('Для прямого входа уберите команды и вопрос. Личная страница доступна только на вашем устройстве.');
      return openExternal(url,'Открыть '+label(url));
    }
    if(url)return submit({...options,...mosaic93.defaults(url),mode:'browser',urls:[url]});
    if(options.steps?.length||options.q)throw Error('Для команд укажите адрес сайта или очистите команды и вопрос.');
    const q=raw.trim(),source=$('br-source')?.value||selected();
    if(external[source]){
      const prefix=source==='yandex'?sections[section][1]:external[source];
      return openExternal(prefix+encodeURIComponent(q),'Повторно открыть · '+sources[source]);
    }
    const results=$('br-results');
    if(!results){
      await go('browser');
      if(!$('br-results'))return;
      $('urls').value=q;
      $('br-source').value=source;
      update();
      return run(q);
    }
    const send=$('send');
    if(send.disabled)return;
    const id=++searchId;
    send.disabled=true;
    previous=null;
    results.hidden=false;
    results.innerHTML='<p class="br-wait" role="status">Идёт поиск…</p>';
    try{
      let j=await api('jobs',{mode:'search',q,lang:options.lang||'ru',channel:source,ai:false,limit:8});
      const deadline=Date.now()+90000;
      while(['running','queued'].includes(j.state)){
        await new Promise(resolve=>setTimeout(resolve,450));
        if(!results.isConnected||searchId!==id)return;
        if(Date.now()>deadline)throw Error('Поиск продолжается. Результат будет доступен в истории.');
        j=await api('jobs/'+j.id);
      }
      if(!results.isConnected||searchId!==id)return;
      if(j.state!=='done')throw Error(j.message||'Не удалось получить результаты.');
      previous=j;
      display(j);
    }catch(err){
      if(searchId===id)results.textContent=err.message;
    }finally{if(searchId===id)send.disabled=false}
  }
  function bindMouse(view,stage,frame,nav){
    const job=current, center={x:.5,y:.5};
    let dragging=null, hover=null, scroll=null, running=false;
    const queue=[];
    const connected=()=>frame.isConnected&&current===job;
    function coord(e){
      const rect=frame.getBoundingClientRect();
      const unit=v=>Math.max(0,Math.min(1,v));
      return {x:unit((e.clientX-rect.left-frame.clientLeft)/frame.clientWidth),
              y:unit((e.clientY-rect.top-frame.clientTop)/frame.clientHeight)};
    }
    const dev=attachDevTools(view,stage,frame,nav,send,coord);
    view.resetTools=dev.reset;
    view.showMarkup=dev.markup;
    function dismiss(){stage.querySelector('.br-overlay')?.remove()}
    function showField(item,point,text){
      dismiss();
      const form=document.createElement('form');
      form.className='br-overlay';
      const field=item.kind==='select'?'<select>'+opts(Object.fromEntries(item.options.map(v=>[v,v])))+'</select>':
        `<input aria-label="Текст для страницы" maxlength="200" autocomplete="off" value="${esc(text)}" placeholder="${esc(item.label)}">`;
      form.innerHTML=field+'<button class="primary small" aria-label="Применить">'+icon('right')+'</button><button type="button" class="icon" aria-label="Отмена">'+icon('close')+'</button>';
      stage.append(form);
      const fit=(v,edge)=>Math.max(1,Math.min(v,edge));
      const x=frame.offsetLeft+item.x/job.screen.viewport.width*frame.clientWidth;
      const y=frame.offsetTop+item.y/job.screen.viewport.height*frame.clientHeight;
      form.style.left=(stage.scrollLeft+fit(x-stage.scrollLeft,stage.clientWidth-form.offsetWidth-2))+'px';
      form.style.top=(stage.scrollTop+fit(y-stage.scrollTop,stage.clientHeight-form.offsetHeight-2))+'px';
      const input=form.firstElementChild;
      input.focus();input.select?.();
      form.onsubmit=e=>{
        e.preventDefault();
        send('field',point,{value:input.value,label:item.label,enter:item.kind==='fill'});
        dismiss();
      };
      form.lastElementChild.onclick=dismiss;
      form.onkeydown=e=>{if(e.key==='Escape'){dismiss();frame.focus({preventScroll:true})}};
    }
    async function pump(){
      if(running||!connected())return;
      running=true;
      try{
        while(connected()&&(queue.length||scroll||hover)){
          let event;
          if(queue.length)event=queue.shift();
          else if(scroll){event=scroll;scroll=null}
          else {event=hover;hover=null}
          if(event.page!==job.screen.url)continue;
          try{
            const r=await api('jobs/'+job.id+'/pointer',event);
            if(!connected())return;
            if(r.link){await run(r.link);return}
            if(event.op==='find')view.findResult?.(r,event.value);
            if(r.field)showField(r.field,{x:event.x,y:event.y},r.text);
            if(r.screen){
              if(r.report){
                Object.assign(job.result,r.report);
                delete job.result.answer;
                main.querySelectorAll(':scope > .result').forEach(n=>n.hidden=true);
              }
              view.paintFrame(r.screen,true);
              view.querySelector('.br-tab.current .br-tab-name').textContent=r.screen.title||label(r.screen.url);
            }
            if(event.op==='selection'){
              if(r.text){await copy(r.text)}
              else notify('Сначала выделите текст мышью.');
            }
          }catch(err){
            if(connected()&&event.op!=='move')notify(err.message);
          }
        }
      }finally{running=false}
    }
    function send(op,point=center,extra={}){
      if(!connected())return;
      if(!$('liveFeed').checked&&op!=='selection'){
        $('liveFeed').click();
        notify('Живой просмотр включён. Повторите действие на обновлённом кадре.');
        return;
      }
      if(op!=='move')dev.clear();
      const event={op,...point,...extra,page:job.screen.url};
      if(op==='move')hover=event;
      else if(op==='wheel'){
        const clamp=v=>Math.round(Math.max(-3000,Math.min(3000,v)));
        event.dx=clamp(extra.dx+(scroll?.dx||0));
        event.dy=clamp(extra.dy+(scroll?.dy||0));
        scroll=event;hover=null;
      }else{
        hover=null;
        if(scroll){queue.push(scroll);scroll=null}
        if(queue.length>5)return notify('Дождитесь обновления страницы.');
        queue.push(event);
      }
      pump();
    }
    view.querySelectorAll('[data-pointer]').forEach(b=>b.onclick=()=>{dismiss();send(b.dataset.pointer)});
    frame.tabIndex=0;
    frame.draggable=false;
    frame.onpointerdown=e=>{
      if(!e.isPrimary)return;
      if(e.button===3||e.button===4){e.preventDefault();send(e.button===3?'back':'forward');return}
      if(e.button===1||e.button===0&&(e.ctrlKey||e.metaKey)){
        e.preventDefault();send('link',coord(e));return;
      }
      if(e.button!==0)return;
      dismiss();
      if(dev.select(coord(e))){dragging=null;e.preventDefault();return}
      dragging={...coord(e),id:e.pointerId,x0:e.clientX,y0:e.clientY,px:e.clientX,py:e.clientY,swipe:false};
      frame.setPointerCapture(e.pointerId);
      frame.focus({preventScroll:true});
    };
    frame.onpointermove=e=>{
      if(!e.isPrimary)return;
      if(dev.picking)return;
      const p=coord(e);
      if(dragging&&dragging.id===e.pointerId){
        if(Math.hypot(e.clientX-dragging.x0,e.clientY-dragging.y0)>5)dragging.swipe=true;
        if(e.pointerType==='touch'&&dragging.swipe){
          const dx=dragging.px-e.clientX,dy=dragging.py-e.clientY;
          dragging.px=e.clientX;dragging.py=e.clientY;
          if(stage.classList.contains('zoom93'))stage.scrollBy(dx,dy);
          else send('wheel',p,{dx:dx*job.screen.viewport.width/frame.clientWidth,dy:dy*job.screen.viewport.height/frame.clientHeight});
        }
        return;
      }
      const hit=job.screen.controls.find(i=>p.x*job.screen.viewport.width>=i.x&&p.x*job.screen.viewport.width<i.x+i.w&&p.y*job.screen.viewport.height>=i.y&&p.y*job.screen.viewport.height<i.y+i.h);
      frame.style.cursor=hit?(hit.kind==='fill'?'text':'pointer'):'default';
      if(e.pointerType==='mouse'&&$('liveFeed').checked)send('move',p);
    };
    frame.onpointerup=e=>{
      if(!dragging||dragging.id!==e.pointerId)return;
      const start=dragging,p=coord(e);
      dragging=null;
      if(start.swipe){
        if(e.pointerType!=='touch')send('drag',{x:start.x,y:start.y},{end_x:p.x,end_y:p.y});
      }else send('click',p);
    };
    frame.ondblclick=e=>{e.preventDefault();send('double',coord(e))};
    frame.onlostpointercapture=frame.onpointercancel=()=>{dragging=null};
    frame.addEventListener('wheel',e=>{
      if(e.ctrlKey||e.metaKey||e.altKey||!$('liveFeed').checked)return;
      if(stage.classList.contains('zoom93')&&!e.shiftKey&&
          ((e.deltaY>0&&stage.scrollTop+stage.clientHeight<stage.scrollHeight-1)||(e.deltaY<0&&stage.scrollTop>0)))return;
      e.preventDefault();
      dismiss();
      const scale=e.deltaMode===1?24:e.deltaMode===2?job.screen.viewport.height:1;
      send('wheel',coord(e),{dx:(e.shiftKey?e.deltaY:e.deltaX)*scale,dy:e.shiftKey?0:e.deltaY*scale});
    },{passive:false});
    let activeControl=null;
    function clearRing(){activeControl=null;stage.querySelector('.br-focus11')?.remove()}
    frame.addEventListener('pointerdown',clearRing);
    frame.addEventListener('blur',clearRing);
    frame.addEventListener('wheel',clearRing);
    frame.onkeydown=e=>{
      if(e.key==='Escape'){clearRing();frame.blur();return}
      if(e.key==='Tab'&&!e.ctrlKey&&!e.altKey){
        const {viewport:v,controls}=job.screen;
        const visible=controls.filter(o=>o.x+o.w/2>=0&&o.x+o.w/2<v.width&&o.y+o.h/2>=0&&o.y+o.h/2<v.height);
        const prev=visible.findIndex(o=>o.id===activeControl?.id);
        const item=visible[prev<0?(e.shiftKey?visible.length-1:0):prev+(e.shiftKey?-1:1)];
        clearRing();if(!item)return;
        e.preventDefault();activeControl=item;
        const ring=document.createElement('span');ring.className='br-focus11';
        Object.assign(ring.style,{position:'absolute',pointerEvents:'none',outline:'3px solid #5b50ff',borderRadius:'4px',
          left:(frame.offsetLeft+item.x*frame.clientWidth/v.width)+'px',top:(frame.offsetTop+item.y*frame.clientHeight/v.height)+'px',
          width:item.w*frame.clientWidth/v.width+'px',height:item.h*frame.clientHeight/v.height+'px'});
        stage.append(ring);ring.scrollIntoView({block:'nearest',inline:'nearest'});return;
      }
      if(activeControl?.kind==='fill'&&e.key.length===1&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.isComposing){
        const {viewport:v,controls}=job.screen;
        const item=controls.find(o=>['id','label','kind','x','y','w','h'].every(k=>o[k]===activeControl[k]));
        e.preventDefault();clearRing();if(!item)return notify('Выберите поле заново.');
        showField(item,{x:(item.x+item.w/2)/v.width,y:(item.y+item.h/2)/v.height},'');
        const input=stage.querySelector('.br-overlay input');
        input.value=e.key;input.setSelectionRange(1,1);return;
      }
      if((e.key==='Enter'||e.key===' '&&activeControl?.kind==='click')&&activeControl){
        e.preventDefault();
        const {viewport:v,controls}=job.screen;
        const target=controls.find(o=>['id','label','kind','x','y','w','h'].every(k=>o[k]===activeControl[k]));
        clearRing();if(!target)return notify('Страница изменилась. Выберите элемент заново.');
        send('click',{x:(target.x+target.w/2)/v.width,y:(target.y+target.h/2)/v.height});return;
      }
      if(e.altKey&&['ArrowLeft','ArrowRight'].includes(e.key)){
        e.preventDefault();send(e.key==='ArrowLeft'?'back':'forward');return;
      }
      if(e.ctrlKey||e.metaKey){
        if(e.code==='KeyC'){e.preventDefault();send('selection')}
        return;
      }
      const dy={ArrowUp:-90,ArrowDown:90,PageDown:600,PageUp:-600,' ':e.shiftKey?-500:500}[e.key];
      if(dy){clearRing();e.preventDefault();send('wheel',center,{dx:0,dy})}

    };
    return send;
  }
  // Selection, ordering and the address edit are independent of the live frame.
  const orderKey='mango.tabOrder11';
  function order(){
    try{const v=JSON.parse(sessionStorage.getItem(orderKey));return Array.isArray(v)?v:[]}catch{return []}
  }
  function saveOrder(ids){try{sessionStorage.setItem(orderKey,JSON.stringify(ids))}catch{}}
  function completeAddress(input){
    const focus=document.createElement('button');
    focus.type='button';focus.className='icon br-wide11';
    const root=input.closest('.br93,.br-live');
    function wide(on){
      root.classList.toggle('br-wide-mode',on);
      focus.setAttribute('aria-pressed',String(on));
      focus.title=on?'Вернуть меню Mango':'Только браузер';
      focus.setAttribute('aria-label',focus.title);
      focus.innerHTML=on?'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9h6V3m6 0v6h6M3 15h6v6m6 0v-6h6"/></svg>':'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6"/></svg>';
    }
    focus.onclick=()=>{
      wide(!root.classList.contains('br-wide-mode'));
      try{sessionStorage.setItem('mango.wide11',focus.getAttribute('aria-pressed'))}catch{}
      window.scrollTo(0,0);
    };
    input.form.append(focus);
    wide(false);
    try{wide(sessionStorage.getItem('mango.wide11')==='true')}catch{}
    const suggestions=document.createElement('datalist');
    suggestions.id='br-address-list';
    for(const url of new Set([...stars(),...recent()])){
      const item=document.createElement('option');item.value=url;suggestions.append(item);
    }
    input.setAttribute('list',suggestions.id);input.form.append(suggestions);
    input.title='Адрес или запрос · Alt+D · Alt+Enter открывает новую вкладку';
    input.addEventListener('keydown',e=>{
      if(e.altKey&&e.key==='Enter'){
        e.preventDefault();
        fromBar(input.value).catch(err=>notify(err.message));
      }
    });
    if(!input.closest('.br-live'))main.querySelector('.br-tab.current')?.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  main.addEventListener('auxclick',e=>{
    const tab=e.target.closest('[data-mx-tab]');
    if(!tab||e.button!==1)return;
    e.preventDefault();tab.querySelector('[data-br=close]')?.click();
  });
  main.addEventListener('dragstart',e=>{
    const tab=e.target.closest('.br-tab[data-mx-tab]');
    if(tab)e.dataTransfer.setData('application/x-mango-tab',tab.dataset.mxTab);
  });
  for(const name of ['dragover','drop'])main.addEventListener(name,e=>{
    const tab=e.target.closest('.br-tab[data-mx-tab]');
    if(!tab||!e.dataTransfer.types.includes('application/x-mango-tab'))return;
    e.preventDefault();
    if(name==='drop'){
      const ids=order(),a=ids.indexOf(e.dataTransfer.getData('application/x-mango-tab')),b=ids.indexOf(tab.dataset.mxTab);
      if(a<0||b<0||a===b)return;
      ids.splice(b,0,ids.splice(a,1)[0]);saveOrder(ids);
      tab.closest('.br-tabs').outerHTML=tabs();
    }
  });
  document.addEventListener('keydown',e=>{
    if(e.defaultPrevented||e.isComposing||mode!=='browser'||document.querySelector('dialog[open]'))return;
    const bar=$('br-address')||$('br-omni');
    if(!bar||!bar.isConnected)return;
    const mod=e.ctrlKey||e.metaKey;
    if((mod&&e.code==='KeyF'||e.key==='F3')&&$('br-find11')&&!e.target.closest('textarea,.br-overlay,[contenteditable]')){
      e.preventDefault();$('br-find11').click();return;
    }
    if((e.altKey&&e.code==='KeyD')||(mod&&e.code==='KeyL')||e.key==='F6'){
      e.preventDefault();bar.focus();bar.select();return;
    }
    if(e.altKey&&e.code==='KeyT'&&e.shiftKey){
      e.preventDefault();const url=closed.pop();
      if(url)run(url).catch(err=>{closed.push(url);notify(err.message)});
      else notify('Нет недавно закрытых страниц.');
      return;
    }
    if(e.altKey&&e.code==='KeyN'){e.preventDefault();main.querySelector('.br-new')?.click();return}
    if(e.altKey&&e.code==='KeyW'){e.preventDefault();main.querySelector('.br-tab.current [data-br=close],.br-close-home')?.click();return}
    if(e.altKey&&/^Digit[1-9]$/.test(e.code)){
      const list=main.querySelectorAll('.br-tab button[data-a=job]');
      const dest=list[Number(e.code.slice(5))-1];if(dest){e.preventDefault();dest.click()}return;
    }
    if(e.altKey&&['ArrowLeft','ArrowRight'].includes(e.key)&&e.target!==bar){
      const b=main.querySelector('[data-pointer='+(e.key==='ArrowLeft'?'back':'forward')+']');
      if(b){e.preventDefault();b.click()}
    }
  });

  const minimized=new Set(),closed=[];
  function tabs(){
    const active=current?.screen?current:null;
    if(active)minimized.delete(active.id);
    const jobs=state.jobs.filter(j=>j.state==='live'&&j.id!==current?.id);
    if(active)jobs.unshift(active);
    const ids=order().filter(id=>jobs.some(j=>j.id===id));
    for(const j of jobs.slice().reverse())if(!ids.includes(j.id))ids.push(j.id);
    saveOrder(ids);
    jobs.sort((a,b)=>ids.indexOf(a.id)-ids.indexOf(b.id));
    const blank=active?'':`<div class="br-tab current br-start-tab"><button type="button" data-br="focus" aria-current="page">${icon('globe')}Новая вкладка</button>${jobs.length?'<button type="button" class="br-close-home" data-a="job" data-id="'+esc(jobs[0].id)+'" title="Закрыть новую вкладку" aria-label="Закрыть новую вкладку">×</button>':''}</div>`;
    const item=j=>{
      const group=mosaic93.groupTag(j);
      const title=j.screen?.title||j.title||'Вкладка';
      const folded=minimized.has(j.id);
      return `<div draggable="true" data-mx-tab="${esc(j.id)}" class="br-tab ${j===active?'current':folded?'folded':''}">
        <button type="button" data-a="job" data-id="${esc(j.id)}" title="${esc(title)}" ${j===active?'aria-current="page"':''}>${group||icon(folded?'up':'globe')}<span class="br-tab-name">${esc(folded?'Вернуть · ':'')}${esc(title)}</span></button>
        ${folded?'':`<button type="button" data-br="minimize" data-value="${esc(j.id)}" aria-label="Свернуть вкладку" title="Свернуть вкладку">−</button>`}
        <button type="button" data-br="close" ${j===active?'data-id="finish"':''} data-value="${esc(j.id)}" aria-label="Закрыть вкладку" title="Закрыть вкладку">×</button>
      </div>`;
    };
    return `<div class="br-tabs" aria-label="Вкладки">${mosaic93.entry()}${jobs.map(item).join('')}${blank}<button class="small br-new" data-br="new" title="Новая вкладка" aria-label="Новая вкладка">${icon('plus')}<span>Новая вкладка</span></button></div>`;
  }
  async function manage(op,id){
    if(op==='close'){
      if(!confirm('Закрыть облачную вкладку? Её сеанс завершится.'))return;
      const job=current?.id===id?current:state.jobs.find(j=>j.id===id);
      const url=job?.screen?.url||job?.config?.urls?.[0];
      await api('jobs/'+id+'/act',{op:'finish'});
      try{if(url&&address(url)===url&&!personal(url)){
        closed.push(url);if(closed.length>10)closed.shift();
      }}catch{}
      minimized.delete(id);
    }else minimized.add(id);
    if(current?.id===id){
      if(document.fullscreenElement)await document.exitFullscreen();
      await sync();
      const ids=order(),at=ids.indexOf(id);
      const next=ids.slice(at+1).concat(ids.slice(0,at).reverse()).map(key=>state.jobs.find(j=>j.id===key))
        .find(j=>j?.state==='live'&&!minimized.has(j.id));
      if(next)await follow(next.id);else await go('browser');
    }else{
      await sync();
      const strip=main.querySelector('.br-tabs');
      if(strip)strip.outerHTML=tabs();
    }
    notify(op==='close'?'Вкладка закрыта':'Вкладка свёрнута. Через 15 минут бездействия сеанс завершится.');
  }

  function live(s){
    const view=main.querySelector('.viewer');
    view.classList.add('br-live');
    const old=view.querySelector('p');
    old.hidden=true;
    const bar=document.createElement('form');
    bar.className='br-livebar';
    bar.innerHTML=`<button type="button" data-pointer="back" title="Назад" aria-label="Назад" class="icon">${icon('back')}</button>
      <button type="button" data-pointer="forward" title="Вперёд" aria-label="Вперёд" class="icon">${icon('right')}</button>
      <button type="button" data-pointer="reload" title="Обновить страницу" aria-label="Обновить страницу" class="icon">${icon('repeat')}</button><input id="br-address" aria-label="Адрес сайта или поисковый запрос" autocomplete="off" value="${esc(s.url)}">
      ${star(s.url,stars().includes(s.url))}<button class="primary small" title="Перейти">${icon('right')}<span>Открыть</span></button>`;
    bar.querySelector('input').dataset.page=s.url;
    bar.querySelector('input').oninput=e=>{
      let url='';
      try{url=address(e.target.value)}catch{}
      bar.querySelector('button.primary span').textContent=url?'Открыть':'Найти';
    };
    const field=bar.querySelector('input');
    field.onkeydown=e=>{
      if(e.key==='Escape'){field.value=field.dataset.page;field.oninput();field.blur();frame.focus({preventScroll:true})}
    };
    bar.onsubmit=e=>{
      e.preventDefault();
      try{
        const dest=address(field.value);
        if(dest&&media12.address(dest)?.site==='youtube'){
          fromBar(dest).catch(err=>notify(err.message));return;
        }
        if(dest&&!personal(dest)){
          field.blur();
          field.value=field.dataset.page;
          if(dest===field.dataset.page)send('reload');
          else send('navigate',undefined,{destination:dest});
        }else fromBar(field.value).catch(err=>notify(err.message));
      }catch(err){notify(err.message)}
    };
    bar.querySelector('input').onfocus=e=>e.target.select();
    view.querySelector('.br-tabs').after(bar);
    completeAddress(field);
    bar.insertAdjacentHTML('afterend',favorites());
    view.querySelector('[data-a=act][data-id=finish]').remove();
    const nav=view.querySelector('[data-id="up"]').parentElement;
    nav.querySelector('[data-id="back"]').remove();
    nav.classList.add('br-actions');
    const zoom=button('zoom','Увеличить','search');
    nav.insertAdjacentHTML('beforeend',zoom);
    const frame=$('screen'),stage=document.createElement('div');
    stage.className='br-stage';
    frame.before(stage);stage.append(frame);
    frame.alt='Открытая страница. Нажмите ссылку или элемент управления.';
    view.querySelector('[data-id="snapshot"]').textContent='Обновить кадр';
    nav.insertAdjacentHTML('beforeend','<button type="button" class="small" data-pointer="selection">Копировать выделение</button>');
    const tip=document.createElement('small');
    tip.className='br-mouse-hint';
    tip.textContent='Tab и Enter — выбор на странице · Alt+D — адрес · Alt+N — новая вкладка · Alt+1…9 — переход · Alt+W — закрыть · Alt+Shift+T — снова открыть адрес · Ctrl+клик — открыть ссылку в новой вкладке.';
    nav.before(tip);
    const livebar=view.querySelector('.livebar');
    const info=view.querySelector('.dot').parentElement;
    info.classList.add('br-caption');
    livebar.querySelector('[data-x="full"]').before(info.querySelector('[data-a="shot"]'));
    const extra=document.createElement('details');
    extra.className='br-extra';
    extra.innerHTML='<summary>Инструменты и команды</summary>';
    const quick=document.createElement('div');
    quick.className='row';
    const layoutButton=document.createElement('button');
    layoutButton.type='button';layoutButton.textContent='Снимок в код';layoutButton.className='small';
    const sendFrame=target=>{
      if(!frame.src.startsWith('data:image/jpeg;base64,'))return notify('Обновите кадр.');
      const bytes=Uint8Array.from(atob(frame.src.split(',')[1]),x=>x.charCodeAt(0));
      go(target,{file:new File([bytes],'browser.jpg',{type:'image/jpeg'})})
    };
    layoutButton.onclick=()=>sendFrame('layout');
    const snapshotButton=document.createElement('button');
    snapshotButton.type='button';snapshotButton.textContent='Снимок на полку';snapshotButton.className='small';
    snapshotButton.onclick=()=>sendFrame('shelf');
    const shelfButton=document.createElement('button');
    shelfButton.type='button';shelfButton.textContent='Сохранить на полку';shelfButton.className='small';
    shelfButton.onclick=()=>go('shelf',{url:current.screen.url,title:current.screen.title});
    quick.append(shelfButton,snapshotButton,layoutButton);
    quick.append(...livebar.querySelectorAll('[data-x]:not([data-x=full])'));
    extra.append(quick,tip);
    const controlRow=$('control').parentElement;
    const instruction=$('instruction').parentElement.parentElement;
    extra.append(controlRow,controlRow.nextElementSibling||document.createTextNode(''));
    extra.append(instruction,$('suggestion'));
    nav.after(extra);
    tabAgent(view,livebar,current);
    const send=bindMouse(view,stage,frame,nav);
    const box=view.querySelector('.tab-agent');
    const head=document.createElement('div');
    head.className='br-chrome11';
    const strip=view.querySelector('.br-tabs');
    strip.before(head);head.append(strip,bar);
    const find=document.createElement('button');
    find.type='button';find.id='br-find11';find.className='icon';find.innerHTML=icon('search');
    find.title='Найти на странице · Ctrl+F';find.setAttribute('aria-label','Найти на странице');
    bar.append(find);
    const lookup=document.createElement('form');
    lookup.className='br-findrow11';lookup.hidden=true;
    lookup.innerHTML='<input aria-label="Найти текст" maxlength="200" type="search" autocomplete="off" placeholder="Найти на странице"><output aria-live="polite"></output><button type="button" aria-label="Предыдущее совпадение">↑</button><button type="submit" aria-label="Следующее совпадение">↓</button><button type="button" aria-label="Закрыть поиск">×</button>';
    head.append(lookup);
    const query=lookup.querySelector('input'),counter=lookup.querySelector('output');
    let index=-1,term='';
    view.findResult=(r,value)=>{
      if(query.value!==value||lookup.hidden)return;
      index=r.index;
      counter.textContent=r.matches?(index+1)+' / '+r.matches+(r.matches===500?'+':''):'Нет совпадений';
    };
    const locate=back=>{
      if(!query.value.trim())return query.focus();
      const match=term===query.value&&index>=0?index+(back?-1:1):back?-1:0;
      term=query.value;
      send('find',undefined,{value:term,match});
    };
    const hide=()=>{
      lookup.hidden=true;find.setAttribute('aria-expanded','false');
      if(term)send('find',undefined,{value:''});
      term=query.value=counter.textContent='';index=-1;frame.focus({preventScroll:true});
    };
    query.oninput=()=>{index=-1;counter.textContent=''};
    lookup.onsubmit=e=>{e.preventDefault();locate(false)};
    lookup.onkeydown=e=>{
      if(e.key==='Escape'){e.preventDefault();hide()}
      if(e.key==='Enter'&&e.shiftKey){e.preventDefault();locate(true)}
    };
    lookup.querySelector('button').onclick=()=>locate(true);
    lookup.lastElementChild.onclick=hide;
    find.onclick=()=>{
      if(!lookup.hidden&&query.value)return locate(false);
      lookup.hidden=false;find.setAttribute('aria-expanded','true');query.focus();query.select();
    };
    const toggle=document.createElement('button');
    toggle.type='button';toggle.className='small br-agent11';toggle.textContent='✦ ИИ';
    toggle.setAttribute('aria-label','Показать или скрыть агента');
    function agentMode(on){
      box.hidden=!on;
      toggle.setAttribute('aria-pressed',String(on));
      if(on)head.after(box);
    }
    bar.append(toggle);
    // Keep a new page unobstructed. The first prompt remains reachable below the page.
    window.webTools33.mount(view,head,current);
    const setting=sessionStorage.getItem('mango.agent11');
    if(setting===null){stage.after(box);toggle.setAttribute('aria-pressed','false')}
    else agentMode(setting==='1');
    toggle.onclick=()=>{
      const on=toggle.getAttribute('aria-pressed')!=='true';
      agentMode(on);sessionStorage.setItem('mango.agent11',on?'1':'0');
      if(on)box.querySelector('textarea').focus({preventScroll:true});
    };
    const tools=document.createElement('button');
    tools.type='button';tools.className='small br-tools11';tools.textContent='⋮';
    tools.title='Инструменты и быстрые клавиши';
    tools.setAttribute('aria-label',tools.title);
    tools.onclick=()=>{extra.open=true;extra.scrollIntoView({block:'center'})};bar.append(tools);
    strip.querySelector('.current')?.scrollIntoView({block:'nearest',inline:'nearest'});
    frame.focus({preventScroll:true});
    window.scrollTo(0,0);
  }
  function refresh(url){
    const el=$('br-address');
    if(!el||el.dataset.page===url)return;
    if(document.activeElement!==el&&el.value===el.dataset.page)el.value=url;
    main.querySelector('.br-overlay')?.remove();
    main.querySelector('.br-live')?.resetTools?.();
    el.dataset.page=url;
    const b=el.nextElementSibling;
    b.outerHTML=star(url,stars().includes(url));
  }
  function toggle(url,add){
    const valid=address(url);
    if(!valid)throw Error('Сначала введите адрес сайта.');
    const old=stars(), chosen=add||!old.includes(valid);
    const next=old.filter(u=>u!==valid);
    if(chosen)next.unshift(valid);
    if(next.length>36)throw Error('Можно сохранить до 36 закладок.');
    localStorage.setItem(storage,JSON.stringify(next));
    if($('br-stars'))$('br-stars').innerHTML=list(next,'Чтобы сохранить страницу, нажмите звезду рядом с её адресом.');
    for(const node of main.querySelectorAll('[data-br=star]'))if(node.dataset.value===valid)node.outerHTML=star(valid,chosen);
    const strip=main.querySelector('.br-saved');
    if(strip)strip.outerHTML=favorites();
    if($('br-omni'))$('br-omni').oninput();
    notify(chosen?'Закладка сохранена':'Закладка удалена');
  }
  main.addEventListener('click',async e=>{
    const b=e.target.closest('[data-br]');
    if(!b||b.disabled)return;
    const op=b.dataset.br, value=b.dataset.value;
    try{
      if(op==='minimize'||op==='close')return await manage(op,value);
      if(op==='section'){
        section=value;
        update();
        if($('urls').value.trim())$('compose').requestSubmit();
        else $('urls').focus();
      }
      if(op==='new'||op==='focus'){
        if(op==='new')await go('browser');
        $('br-omni')?.focus();
        return;
      }
      if(op==='save-omni')return toggle($('br-omni').value,false);
      if(op==='tor')return torDialog();
      if(op==='vpn')return await vpnDialog();
      if(op==='google-media')return go('integrations',{connect:'google',scope:'media'});
      if(op==='media'){
        const src=current?.screen?.url||$('br-omni')?.value||$('urls')?.value||'';
        let target;
        try{target=optionsFor(address(src))}catch{}
        return media12.open(target||{site:'youtube'});
      }
      if(op==='mozg')return go('team11',{mozg:true});
      if(op==='personal')return personal93.open();
      if(op==='open'){
        // Keep saved public pages in Mango. Account-only destinations use their own viewer.
        const url=address(value);
        if(!url)throw Error('Проверьте адрес сайта.');
        const media=inline(url);
        if(media)return media12.open(media);
        if(media12.address(url)?.site==='youtube')return await run(url);
        if(mozgChat(url))return go('team11',{mozg:true});
        if(personal93.matches(url))return mosaic93.telegramFor(url);
        if(onDevice(url))return openExternal(url,'Открыть '+label(url));
        b.disabled=true;
        try{await submit({mode:'browser',urls:[url],...mosaic93.defaults(url)})}finally{b.disabled=false}
      }
      if(op==='read')await submit({mode:'fetch',urls:[address(value)]});
      if(op==='connect')await go('integrations',{connect:value});
      if(op==='demo')await run(demo);
      if(op==='clear'||op==='dismiss'){
        clearResults();
        if(op==='clear'){$('urls').value='';$('urls').focus();update()}
      }
      if(op==='star'||op==='bookmark')toggle(value||$('urls').value,op==='bookmark');
      if(op==='zoom'){
        const zoom=main.querySelector('.br-stage').classList.toggle('zoom93');
        b.textContent=zoom?'По ширине':'Увеличить';
      }
    }catch(err){notify(err.message)}
  });
  function bar(root,url){
    const strip=document.createElement('div');
    strip.className='br93 br-pagebar';
    strip.innerHTML=tabs()+omnibox();
    const heading=strip.querySelector('.br-start-tab [data-br=focus]');
    if(heading)heading.textContent=label(url);
    root.prepend(strip);
    $('br-omni').value=url;
    initAddress();
    const reload=strip.querySelector('[title="Обновить"]');
    reload.removeAttribute('data-a');
    reload.onclick=()=>fromBar(url).catch(e=>notify(e.message));
  }
  function recovery(job){
    let url;
    try{url=address(job.config.urls[0])}catch{return}
    if(!url)return;
    bar(main,url);
    const media=optionsFor(url);
    const reason=String(job.message||'');
    const msg=/прокси.*403/i.test(reason)?'Сеть Cloud не разрешила соединение с сайтом. Вход в аккаунт не меняет этот сетевой запрет.':
      /проверку браузера/i.test(reason)?'Проверка сайта требует вашего участия. В облачном окне Mango она не поддерживается.':
      /403/.test(reason)?'Сайт отказал в загрузке. Для некоторых страниц требуется вход или разрешение сервиса.':
      'Попробуйте другой адрес или откройте страницу на своём устройстве.';
    const box=document.createElement('section');
    box.className='br-recover';
    box.innerHTML=`<strong>${esc(label(url))}</strong><p>${esc(msg)}</p><div class="row">
      ${media?'<button class="primary" data-recover="media">Инструменты '+({youtube:'YouTube',photos:'Google Фото',bluesky:'Bluesky',reddit:'Reddit'})[media.site]+'</button>':''}
      ${media?.site==='youtube'?'<button data-recover="google">Подключить YouTube</button>':''}
      <a href="${esc(url)}" target="_blank" rel="noopener noreferrer">Открыть на устройстве ↗</a></div>`;
    const toolbar=main.querySelector('.toolbar');
    if(toolbar)toolbar.before(box);else main.append(box);
    box.querySelector('[data-recover=media]')?.addEventListener('click',()=>media12.open(media));
    box.querySelector('[data-recover=google]')?.addEventListener('click',()=>go('integrations',{connect:'google',scope:'youtube'}));
  }
  return {panel,mount,live,refresh,run,fromBar,manage,tabs,toggle,stars,starIcon,address,personal,bar,recovery};

})();

// Local panel for the public viewer. The personal viewer never binds these controls.
function attachDevTools(view,stage,frame,nav,send,coord){
  const job=current;
  let chosen='elements', pos={x:.5,y:.5}, pick=false, serial=0, data, source, output='', scope='page';
  const toggle=document.createElement('button');
  toggle.className='small';toggle.id='dt-toggle';toggle.type='button';
  toggle.innerHTML=icon('developer')+' DevTools';
  toggle.setAttribute('aria-expanded','false');
  nav.append(toggle);
  const panel=document.createElement('section');
  panel.id='dt-panel';panel.hidden=true;
  const tabs={elements:'Элементы',overview:'Обзор UI',styles:'Стили',network:'Сеть',console:'Консоль',source:'Код',ai:'✦ ИИ Mango'};
  panel.innerHTML=`<div class="dt-bar">
    <button type="button" id="dt-pick" title="Выбрать элемент на странице" aria-pressed="false">⌖ Выбрать</button>
    <button type="button" id="dt-refresh" title="Обновить данные" aria-label="Обновить данные">${icon('repeat')}</button>
    <button type="button" id="dt-close" aria-label="Закрыть DevTools">${icon('close')}</button></div>
    <nav class="dt-bar" aria-label="DevTools">${Object.entries(tabs).map(([k,n])=>`<button data-dt="${k}" type="button">${n}</button>`).join('')}</nav>
    <div id="dt-info" role="status"></div><div id="dt-output"></div>
    <div id="dt-source" hidden>
      <div class="dt-bar"><select id="dt-scope" aria-label="Область кода"><option value="page">Страница</option><option value="element">Выбранный блок</option></select>
      <label><input type="checkbox" id="dt-defaults"> Флажки и ползунки</label>
      <label><input type="checkbox" id="dt-scripts"> Публичный JS</label></div>
      <small id="dt-note"></small>
      <details open><summary id="dt-summary">HTML и CSS</summary><pre id="dt-html"></pre></details>
      <div id="dt-js"></div>
      <div id="dt-question" hidden>
        <label>Задание для ИИ<input id="dt-prompt" maxlength="360" value="Создай похожий адаптивный блок с собственным оформлением. Сохрани назначение и измени палитру и размер."></label>
        <small>По кнопке модель Mango Code получит показанный фрагмент HTML и CSS. JavaScript не отправляется.</small>
        <button type="button" class="primary small" id="dt-create">Сделать по образцу</button>
        <div id="dt-result" hidden><label>Предложение ИИ · можно исправить перед передачей<textarea id="dt-response" maxlength="90000" spellcheck="false" rows="7"></textarea></label></div>
      </div>
      <div id="dt-actions" class="dt-bar">
        <button type="button" class="primary" id="dt-transfer">Передать в Mango Code</button>
        <button type="button" id="dt-copy">Копировать HTML</button>
        <button type="button" id="dt-preview">Предпросмотр</button>
      </div><div id="dt-example"></div>
    </div>`;
  nav.after(panel);
  const menu=document.createElement('div');
  menu.id='dt-menu';menu.hidden=true;
  const options=[
    ['back','Назад','Alt + ←'],['forward','Вперёд','Alt + →'],['reload','Перезагрузить',''],
    ['ai','✦  Спросить ИИ Mango',''],['save','Сохранить снимок',''],
    ['source','Просмотр кода страницы','Ctrl + U'],['elements','Просмотреть код',''],
  ];
  menu.innerHTML=options.map(([id,name,key])=>`<button type="button" data-menu="${id}">${name}<kbd>${key}</kbd></button>`).join('');
  view.append(menu);
  const tag=document.createElement('div');
  tag.id='dt-tag';tag.hidden=true;stage.append(tag);
  const get=id=>panel.querySelector('#dt-'+id);
  const valid=id=>view.isConnected&&job===current&&serial===id;
  const text=(id,str)=>{get(id).textContent=str};
  const pickMode=on=>{
    pick=on;
    get('pick').setAttribute('aria-pressed',String(on));
    frame.classList.toggle('dt-cross',on);
  };
  function box(){
    tag.hidden=true;
    if(!data?.element||panel.hidden||!['elements','styles'].includes(chosen))return;
    const {rect:[x,y,w,h],viewport:[vw,vh]}=data.element;
    const sx=frame.clientWidth/vw,sy=frame.clientHeight/vh;
    if(w<=0||h<=0)return;
    Object.assign(tag.style,{left:(frame.offsetLeft+frame.clientLeft+Math.max(0,x)*sx)+'px',top:(frame.offsetTop+frame.clientTop+Math.max(0,y)*sy)+'px',
      width:Math.min(vw-Math.max(0,x),x+w,w)*sx+'px',height:Math.min(vh-Math.max(0,y),y+h,h)*sy+'px'});
    tag.hidden=false;
  }
  function render(){
    const el=data.element, out=get('output');
    const row=(k,v)=>`<div><b>${esc(k)}</b> <code>${esc(v)}</code></div>`;
    text('info',el?`Окно ${el.viewport.join(' × ')} · Страница ${el.page.join(' × ')} · DOM ${el.load} мс`:'Снимок вкладки');
    if(chosen==='overview'){
      const summary=data.overview;
      if(!summary){text('info','Обновите сервер Mango для обзора интерфейса.');return}
      const labels={links:'Ссылки',buttons:'Кнопки',fields:'Поля',headings:'Заголовки',images:'Изображения',
        noAlt:'Изображения без alt',noName:'Проверить подписи',small:'Размер меньше 24 px',overflow:'Выход за ширину окна, px'};
      const rows=Object.entries(labels).map(([key,label])=>[label,summary[key]]);
      text('info','Ширина '+summary.width+' px · Проверено элементов '+summary.checked+(summary.limited?' · Первые 3 000 элементов':''));
      out.innerHTML='<div class="dt-bar"><button type="button" id="dt-save-csv">Скачать CSV</button><button type="button" id="dt-save-json">Скачать JSON</button></div>'+
        rows.map(([name,count])=>row(name,count)).join('')+
        '<p>Предварительная проверка текущей страницы без перехода по ссылкам. Отчёт содержит только счётчики. Скрытые элементы и встроенные страницы исключены.</p>';
      const exportSummary=(format)=>{
        const csv=format==='csv';
        const content=csv?'\uFEFF'+[['Показатель','Количество'],['Ширина окна',summary.width],['Проверено',summary.checked],['Ограниченная выборка',summary.limited],...rows].map(([k,v])=>'"'+k+'";'+v).join('\r\n'):JSON.stringify(summary,null,2);
        const a=document.createElement('a');
        const href=URL.createObjectURL(new Blob([content],{type:csv?'text/csv;charset=utf-8':'application/json'}));
        a.href=href;a.download='Mango-UI.'+format;out.append(a);a.click();a.remove();
        setTimeout(()=>URL.revokeObjectURL(href),60000);
      };
      get('save-csv').onclick=()=>exportSummary('csv');
      get('save-json').onclick=()=>exportSummary('json');
      return;
    }
    if(chosen==='network'){
      out.innerHTML='<table><thead><tr><th>Домен</th><th>Тип</th><th>Статус</th><th>Байт</th><th>мс</th></tr></thead><tbody>'+
        data.network.slice().reverse().map(r=>'<tr>'+[r.host,r.kind,r.status,r.size??'—',r.ms??'—'].map(v=>`<td>${esc(v)}</td>`).join('')+'</tr>').join('')+'</tbody></table>';
      text('info','Последние 100 запросов · Размер ответа после распаковки');
    }else if(chosen==='console'){
      out.innerHTML=data.console.map(r=>row(r.level,r.category+(r.line?' · строка '+r.line:''))).join('')||'Нет сообщений об ошибках или предупреждений.';
      text('info','До 60 сообщений · Только тип ошибки и строка');
    }else if(!el)out.textContent='Выберите элемент на странице.';
    else if(chosen==='styles')out.innerHTML=row('Элемент',el.name)+Object.entries(el.props).map(([k,v])=>row(k,v)).join('');
    else out.innerHTML=`<small>${el.parents.map(esc).join(' › ')}</small>${row(el.name,el.rect.slice(2).join(' × ')+' px')}
      <pre>${esc(el.children.map(s=>'  ↳ '+s).join('\n'))}</pre>
      <button type="button" class="small" id="dt-code">Код элемента</button> <button type="button" class="small" id="dt-like">✦ Сделать похожий</button>`;
    if(get('code'))get('code').onclick=()=>open('source','element');
    if(get('like'))get('like').onclick=()=>open('ai','element');
    box();
  }
  function renderSource(){
    const ai=chosen==='ai',html=ai?source.source.slice(0,4000):source.source;
    get('source').hidden=false;get('question').hidden=!ai;
    get('scripts').parentElement.hidden=ai;
    text('html',html);
    text('summary',ai?'Фрагмент для ИИ · '+html.length+' знаков':'HTML и CSS · '+html.length+' знаков');
    text('note','Копия видимой структуры со стилями. Без данных входа, текста полей и внешних загрузок.'+
      (source.truncated||html.length<source.source.length?' Показана часть. Выберите блок для большей точности.':''));
    get('js').replaceChildren();
    if(!ai&&get('scripts').checked){
      if(!source.scripts.length)text('js','Нет подходящих небольших публичных скриптов с этого сайта.');
      for(const [i,js] of source.scripts.entries()){
        const item=document.createElement('details');
        item.innerHTML=`<summary>script-${i+1}.js · только текст</summary><pre>${esc(js)}</pre>`;
        get('js').append(item);
      }
    }
  }
  async function open(tab=chosen,area=scope,focus=true){
    const id=++serial;
    scope=area;chosen=tab;
    const code=['ai','source'].includes(tab);
    panel.hidden=false;toggle.setAttribute('aria-expanded','true');
    get('scope').value=scope;
    menu.hidden=true;pickMode(false);source=null;output='';data=null;tag.hidden=true;
    get('create').disabled=false;get('response').value='';
    get('source').hidden=get('result').hidden=true;
    get('example').replaceChildren();
    get('output').hidden=code;
    text('output','');text('info','Получаем данные…');
    for(const b of panel.querySelectorAll('[data-dt]'))b.setAttribute('aria-pressed',String(b.dataset.dt===tab));
    if(focus)panel.scrollIntoView({block:'nearest'});
    const page=job.screen.url;
    try{
      const r=await api('jobs/'+job.id+'/pointer',{op:'inspect',page,...pos,scope:code?scope:tab==='overview'?'overview':'inspect',
        defaults:get('defaults').checked,scripts:tab==='source'&&get('scripts').checked});
      if(!valid(id)||page!==job.screen.url)return;
      if(r.unavailable)throw Error('Этот блок недоступен. Выберите другой элемент или страницу.');
      text('info','');
      if(code){source=r;renderSource()}else{data=r;render()}
    }catch(e){if(valid(id))text('info',e.message)}
  }
  function close(){
    serial++;panel.hidden=menu.hidden=tag.hidden=true;
    toggle.setAttribute('aria-expanded','false');
    pickMode(false);source=data=null;output='';get('response').value='';
    for(const name of ['html','response','js','example','output'])get(name).replaceChildren();
  }
  function popup(x,y,point){
    pos=point;menu.hidden=false;
    menu.style.left=Math.max(5,Math.min(x,innerWidth-menu.offsetWidth-6))+'px';
    menu.style.top=Math.max(5,Math.min(y,innerHeight-menu.offsetHeight-6))+'px';
    menu.querySelector('button').focus({preventScroll:true});
  }
  menu.onfocusout=e=>{if(!menu.contains(e.relatedTarget))menu.hidden=true};
  menu.onkeydown=e=>{if(e.key==='Escape'){menu.hidden=true;frame.focus({preventScroll:true})}};
  menu.onclick=e=>{
    const op=e.target.closest('button')?.dataset.menu;
    menu.hidden=true;
    if(op==='save')return view.querySelector('[data-a=shot]')?.click();
    if(['back','forward','reload'].includes(op))return send(op);
    if(op)open(op,op==='source'?'page':'element');
  };
  frame.oncontextmenu=e=>{e.preventDefault();popup(e.clientX,e.clientY,coord(e))};
  frame.addEventListener('keydown',e=>{
    if((e.ctrlKey||e.metaKey)&&e.code==='KeyU'){e.preventDefault();open('source','page')}
    if(e.key==='Escape')close();
  });
  toggle.onclick=()=>panel.hidden?open('elements'):close();
  get('close').onclick=close;
  get('refresh').onclick=()=>open();
  get('pick').onclick=()=>{
    pickMode(!pick);
    text('info',pick?'Нажмите на элемент в окне страницы.':'Выбор отключён.');
    if(pick)frame.scrollIntoView({block:'nearest'});
  };
  for(const b of panel.querySelectorAll('[data-dt]'))b.onclick=()=>open(b.dataset.dt);
  for(const name of ['scope','defaults','scripts'])get(name).onchange=()=>open(chosen,get('scope').value,false);
  get('create').onclick=async()=>{
    const prompt=get('prompt').value.trim();
    if(!prompt||!source)return text('info','Опишите нужный результат.');
    const id=++serial;
    get('create').disabled=true;
    output='';get('result').hidden=true;get('example').replaceChildren();
    text('info','Модель Mango Code готовит вариант…');
    try{
      const selected=get('html').textContent;
      const r=await api('plugins/developer/complete',{file:'index.html',task:'edit',selected,
        instruction:'Modify SELECTED according to USER REQUEST below. Return one short, original HTML fragment with inline CSS only. No scripts, forms or external assets. Use named CSS colors, for example green for зелёный. Apply text and style changes. Do not repeat the input unchanged.',
        related:'USER REQUEST: '+prompt});
      if(!valid(id))return;
      if(!r.suggestion?.trim())throw Error('Модель не вернула код.');
      const refined=refineLayout(r.suggestion,prompt);
      if(refined.html.replace(/\s+/g,' ').trim()===selected.replace(/\s+/g,' ').trim()){
        throw Error('ИИ повторил исходный код. Уточните, что изменить, или выберите меньший блок.');
      }
      output=refined.html;get('result').hidden=false;get('response').value=output;
      text('info','Сверьте результат с заданием · '+r.model+(refined.applied?' · Уточнений по заданию: '+refined.applied:''));
      preview(output);
    }catch(e){if(valid(id))text('info',e.message)}
    finally{if(valid(id))get('create').disabled=false}
  };
  get('response').oninput=()=>{
    output=get('response').value;
    get('example').replaceChildren();
    text('info','Код изменён. Нажмите «Предпросмотр», чтобы проверить его перед передачей.');
  };
  const currentCode=()=>!get('result').hidden?output:source?.source||'';
  get('copy').onclick=()=>copy(currentCode()).catch(e=>notify(e.message));
  get('transfer').onclick=()=>{
    if(!source)return;
    if(!currentCode().trim())return text('info','Добавьте HTML для передачи.');
    const pageFiles=[{name:'index.html',text:currentCode()}];
    if(chosen==='source')source.scripts.forEach((s,i)=>pageFiles.push({name:'script-'+(i+1)+'.js',text:s}));
    go('plugins',{id:'developer',pageFiles});
  };
  function preview(html){
    // Rebuild static elements only. Scripts and remote assets are never inserted.
    const template=document.createElement('template');
    template.innerHTML=html;
    const target=document.createElement('div');
    let left=500;
    function visit(el,parent,depth){
      if(--left<0||depth>20)return;
      if(el.nodeType===3){parent.append(el.textContent);return}
      if(el.nodeType!==1||!/^(main|section|article|aside|header|nav|footer|div|span|p|pre|code|small|strong|em|b|i|h[1-6]|ul|ol|li|table|thead|tbody|th|tr|td|label|button|figure|figcaption|blockquote|br|input)$/i.test(el.localName))return;
      const tag=document.createElement(el.localName);
      if(el.localName==='input')tag.disabled=true;
      for(const key of ['display','padding','margin','gap','color','background-color','font-size',
        'font-weight','border-radius','text-align','justify-content','align-items','flex-direction','line-height',
        'border','width','max-width','height']){
        const val=el.style.getPropertyValue(key);
        if(/^[a-z0-9.,%#() -]{1,64}$/i.test(val)&&!/url|image|var\(/i.test(val))tag.style.setProperty(key,val);
      }
      parent.append(tag);
      for(const child of el.childNodes)visit(child,tag,depth+1);
    }
    for(const node of template.content.childNodes)visit(node,target,0);
    const example=document.createElement('iframe');
    example.title='Статический предпросмотр';example.setAttribute('sandbox','');
    example.srcdoc=`<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline';form-action 'none'"><style>body{font:16px system-ui;overflow-wrap:anywhere}</style>`+target.innerHTML;
    get('example').replaceChildren(example);
  }
  get('preview').onclick=()=>preview(currentCode());
  return {async markup(){
      await open('source','page');
      if(!source)throw Error('Не удалось показать разметку. Проверьте DevTools.');
      panel.scrollIntoView({block:'nearest'});
    },select(point){if(!pick)return false;pos=point;open('elements','element');return true},
    get picking(){return pick},reset:close,clear:()=>{tag.hidden=true}};
}

// Apply explicit visual requirements to a single unambiguous element.
// Models sometimes swap foreground and background or keep the old caption.
function refineLayout(html,instruction){
  const template=document.createElement('template');
  template.innerHTML=html;
  const src=instruction.toLowerCase().replaceAll('ё','е');
  const button=/кнопк/.test(src);
  const choices=button?template.content.querySelectorAll('button'):template.content.children;
  if(choices.length!==1||!choices[0].style)return {html,applied:0};
  const item=choices[0];
  const colors={красн:'red',син:'blue',бел:'white',сер:'gray',зелен:'green',черн:'black',желт:'yellow',фиолетов:'purple',голуб:'skyblue',оранжев:'orange',розов:'pink',бирюзов:'teal'};
  const tokens=src.match(/#[a-f0-9]{6}\b|[a-zа-я]+|[,.!;:]/g)||[];
  const wanted={};
  for(const [i,t] of tokens.entries()){
    const name=Object.keys(colors).find(stem=>t.startsWith(stem)&&/^(?:ый|ий|ой|ая|яя|ое|ее|ого|ую|юю|ым|им|ом|ем|ым|ые|ие|ых|их)?$/.test(t.slice(stem.length)));
    const color=name?colors[name]:t.startsWith('#')?t:null;
    if(!color||tokens[i-1]==='не')continue;
    const keyOf=v=>/^фон|^заливк|^кнопк/.test(v)?'backgroundColor':
      /^(текст|шрифт|букв|надпис)/.test(v)?'color':/^(рамк|границ|обводк)/.test(v)?'borderColor':'';
    const key=keyOf(tokens[i+1])||keyOf(tokens[i-1])||
      (tokens[i-1]==='цвет'||tokens[i-1]===':'?keyOf(tokens[i-2]):'');
    if(key)wanted[key]=color;
  }
  const round=src.match(/(?:скруглени[ея]|радиус(?:ом)?|border-radius)\s*[:=]?\s*(\d{1,3})\s*(?:px|пиксел|пкс)/);
  if(round)wanted.borderRadius=round[1]+'px';
  for(const [k,v] of Object.entries(wanted))item.style[k]=v;
  let applied=Object.keys(wanted).length;
  const caption=instruction.match(/(?:надпис(?:ью|ь)|текст(?:ом)?|назван(?:ие|ием))\s*:?\s*[«"“]([^»"”\n]{1,100})[»"”]/iu);
  if(caption&&!item.children.length&&['BUTTON','SPAN','P','H1','H2','H3','LABEL'].includes(item.tagName)){
    item.textContent=caption[1];applied++;
  }
  return {html:applied?template.innerHTML:html,applied};
}
