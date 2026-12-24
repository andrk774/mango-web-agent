'use strict';
const media12=(()=>{
  const services={
    youtube:['YouTube','https://www.youtube.com/','YouTube'],
    reddit:['Reddit','https://www.reddit.com/','Обсуждения'],
    bluesky:['Bluesky','https://bsky.app/','Авторы и ленты'],
    photos:['Google Фото','https://photos.google.com/','Снимки']
  };
  const methods={
    links:['Ссылки из Hacker News','Тема или слово из заголовка','Mango ищет ссылки в Hacker News. Оставьте поле пустым для свежих публикаций.'],
    web:['Веб-поиск','Слова для поиска','Публичные ссылки и описания ищет DuckDuckGo.'],
    actors:['Поиск авторов','Имя или тема','Bluesky вернёт подходящие профили. Выберите автора, чтобы открыть ленту.'],
    feed:['Лента автора','@bsky.app','Mango загрузит последние публичные публикации автора из Bluesky.'],
    google:['YouTube','Что посмотреть? Введите запрос или ссылку','Для поиска и подборки популярных видео Mango использует YouTube Data API.'],
    reddit:['Reddit Data API','Название или тема обсуждения','Для прямого поиска нужен одобренный доступ Reddit и OAuth-токен с правом read.']
  };
  let stopPlayer=null;
  function stop(){
    stopPlayer?.();
    stopPlayer=null;
  }
  function native(url){
    if(document.documentElement.dataset.mangoYoutube!=='panel'||!navigator.userActivation?.isActive)return Promise.resolve(false);
    return new Promise(resolve=>{
      const finish=event=>{
        clearTimeout(timeout);
        window.removeEventListener('mango-youtube-result',finish);
        resolve(event?.detail===true);
      };
      const timeout=setTimeout(finish,2500);
      window.addEventListener('mango-youtube-result',finish);
      window.dispatchEvent(new CustomEvent('mango-open-youtube',{detail:url}));
    });
  }
  // The player is cross-origin. Accept only its own YouTube IFrame messages.
  function monitor(frame,status,origin,position){
    let last=null,played=0,mode=-1,ready=false,lastChange=performance.now();
    const tell=(message,playing=false)=>{
      if(status.textContent!==message)status.textContent=message;
      status.dataset.playing=String(playing);
    };
    const listen=()=>frame.contentWindow?.postMessage(JSON.stringify({event:'listening',id:'mango'}),origin);
    const notify=event=>{
      if(!frame.isConnected||event.source!==frame.contentWindow||event.origin!==origin)return;
      let data=event.data;
      if(typeof data==='string'){
        if(data.length>500000)return;
        try{data=JSON.parse(data)}catch{return}
      }
      if(!data||typeof data!=='object')return;
      if(data.event==='onError'){
        ready=true;mode=-2;played=0;last=null;
        tell('YouTube не разрешил показ. Откройте ролик на сайте.');
        return;
      }
      if(!['initialDelivery','infoDelivery','onReady','onStateChange'].includes(data.event))return;
      ready=true;
      const info=data.info;
      const newMode=data.event==='onStateChange'?info:info?.playerState;
      if(typeof newMode==='number'&&newMode!==mode){
        mode=newMode;last=null;played=0;lastChange=performance.now();
      }
      if(mode!==1){
        tell(({0:'Видео завершено',2:'Пауза',3:'Буферизация…',5:'Нажмите ▶ в плеере'})[mode]||'Нажмите ▶ в плеере');
        return;
      }
      const t=info?.currentTime;
      if(!Number.isFinite(t)||t<0)return;
      const now=performance.now();
      if(t<86400)position(Math.floor(t));
      if(last){
        const delta=t-last.time,elapsed=(now-last.clock)/1000;
        if(delta<0||elapsed>4||delta>elapsed*3+0.35)played=0;
        else if(delta>0)played+=Math.min(elapsed,delta);
        if(delta!==0)lastChange=now;
      }
      last={time:t,clock:now};
      if(now-lastChange>6000){played=0;tell('Воспроизведение остановилось. Проверьте соединение.')}
      else if(played>=1.6)tell('Идёт воспроизведение',true);
      else tell('Проверяем воспроизведение…');
    };
    window.addEventListener('message',notify);
    frame.addEventListener('load',listen);
    let attempts=0;
    const timer=setInterval(()=>{
      if(!ready&&attempts++<12)listen();
      const idle=performance.now()-lastChange;
      if(!ready&&idle>12000)tell('Нет ответа от плеера. Попробуйте другой режим.');
      if((mode===3||mode===1)&&idle>10000){
        played=0;last=null;
        tell('Видео не движется. Проверьте доступ к YouTube на устройстве.');
      }
    },1000);
    stopPlayer=()=>{
      clearInterval(timer);
      window.removeEventListener('message',notify);
      frame.removeEventListener('load',listen);
    };
  }
  const files=[];
  const leave=()=>{stop();for(const url of files.splice(0))URL.revokeObjectURL(url)};
  const route=key=>key==='media/youtube/test'?{site:'youtube',video:'jNQXAC9IVRw',test:true}:/^media\/(youtube|bluesky|reddit|photos)$/.test(key)?{site:key.split('/')[1]}:null;
  const open=opts=>go('browser',{media:opts});
  const external=(u,t)=>`<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(t)} ${icon('ext')}</a>`;
  function videoId(raw){
    let u;
    try{u=new URL(raw)}catch{return ''}
    if(u.protocol!=='https:'||u.username||u.password||u.port)return '';
    const id=u.hostname==='youtu.be'?u.pathname.slice(1):
      ['youtube.com','www.youtube.com','m.youtube.com','music.youtube.com'].includes(u.hostname)?
      u.pathname==='/watch'?u.searchParams.get('v'):u.pathname.match(/^\/(?:shorts|live|embed)\/([\w-]{11})\/?$/)?.[1]:'';
    return /^[\w-]{11}$/.test(id||'')?id:'';
  }
  function youtubeHome(u){
    return ['www.youtube.com','youtube.com','m.youtube.com'].includes(u.hostname)&&
      ['/', '/results','/results/','/feed/trending'].includes(u.pathname);
  }
  function offset(raw){
    const params=new URL(raw).searchParams;
    const value=params.get('t')||params.get('start')||'';
    const parts=value.match(/^(?:(\d{1,2})h)?(?:(\d{1,4})m)?(?:(\d{1,5})s?)?$/);
    if(!parts)return 0;
    const seconds=3600*Number(parts[1]||0)+60*Number(parts[2]||0)+Number(parts[3]||0);
    return seconds<86400?seconds:0;
  }
  function address(raw){
    if(!raw)return null;
    const u=new URL(raw);
    const host=u.hostname.replace(/^www\./,'');
    const id=videoId(raw);
    if(id)return {site:'youtube',video:id,start:offset(raw)};
    if(host==='photos.google.com'&&/^\/(?:u\/\d+\/)?(?:photos\/?)?$/.test(u.pathname))return {site:'photos'};
    if(youtubeHome(u))return {site:'youtube',q:u.searchParams.get('search_query')};
    if(host==='reddit.com'&&['/','/search','/search/'].includes(u.pathname))return {site:'reddit',q:u.searchParams.get('q')};
    if(host==='bsky.app'){
      const author=u.pathname.match(/^\/profile\/([a-z0-9.-]+)\/?$/i);
      if(author)return {site:'bluesky',method:'feed',q:author[1]};
      if(['/', '/search'].includes(u.pathname))return {site:'bluesky',q:u.searchParams.get('q')};
    }
    return null;
  }
  function mount({site,q='',method,video,start=0,blocked=false,sourcePage='',test=false}){
    const [name,url,heading]=services[site];
    const yt=site==='youtube',sky=site==='bluesky',photos=site==='photos';
    const box=document.createElement('section');
    box.id='media12';
    const get=id=>box.querySelector('#md-'+id);
    const choices=sky?['actors','feed','web']:yt?['google','links','web']:['links','web','reddit'];
    const action=(id,t,cls='')=>`<button type="button" class="${cls}" id="md-${id}">${t}</button>`;
    const panel=document.documentElement.dataset.mangoYoutube==='panel';
    box.innerHTML=`<div id="md-player" hidden></div><div class="md-head">${action('back',icon('back')+' Браузер','ghost')}<h1>Медиа</h1></div>
      <nav aria-label="Медиасервисы">${Object.entries(services).map(([key,[title]])=>`<a href="#media/${key}" ${key===site?'aria-current="page"':''}><i class="md-${key}"></i>${title}</a>`).join('')}</nav>
      <section class="md-pane">
       <div class="md-row"><h2>${heading}</h2><span class="grow"></span>${external(sourcePage||url,'Открыть сайт')}</div>
       ${blocked?'<p id="md-route">Сайт недоступен из Cloud. Плеер использует сеть вашего устройства.</p>':''}
       ${yt?`<div class="md-row md-choices">
         ${action('check','▶ Проверить видео · 0:19','small')}
         ${panel?action('native','Открыть с панелью Mango','small'):'<a id="md-panel" download="Mango-YouTube-Panel.zip" href="Mango-YouTube-Panel.zip?origin='+encodeURIComponent(location.origin)+'">Панель для Chrome ↓</a>'}
        </div>`:''}
       ${photos?`<p>Выберите снимки в Google Фото или откройте файлы на этом устройстве.</p>
         <div class="md-row">${action('google','Подключить Google Фото','primary')}${action('device','Выбрать на устройстве')}
           <input id="md-files" type="file" multiple accept="image/jpeg,image/png,image/webp" hidden></div>
         <p>Для подключения нужен Google Photos Picker API. В Mango попадут только выбранные снимки. На Android в системном окне выбора может быть доступен Google Фото.</p>
         <small>До 12 фото JPEG, PNG или WebP, по 12 МБ каждое. Локальный просмотр выполняется в браузере. При выходе подборка очищается.</small>
         <div class="md-row">${action('clear','Очистить просмотр','small')}</div>`:
       `<form id="md-form">
        <div class="md-row"><select id="md-method" aria-label="Способ поиска">${choices.map(k=>`<option value="${k}">${methods[k][0]}</option>`).join('')}</select>
         <input type="search" aria-label="Запрос" id="md-query" maxlength="253" autocomplete="off">
         <button id="md-find" type="submit" class="primary">Найти</button></div>
         <p id="md-hint"></p>
        </form>
        <label id="md-token-wrap" hidden>Временный OAuth-токен Reddit<input id="md-token" autocomplete="off" spellcheck="false" maxlength="4096" type="password"></label>
        <div class="md-row">${yt?action('google','Войти через Google')+action('activity','Моя история'):sky?action('official','Лента @bsky.app'):''}<div id="md-external"></div></div>
        ${yt?`<small>Для просмотра вставьте ссылку на видео. ${panel?'Для полного сайта введите youtube.com в адресную строку Mango.':'Для полного сайта установите панель Mango в Chrome на компьютере.'}</small>`:''}`}
      </section>
      <p id="md-state" role="status"></p>
      <div id="md-results"></div>
      <button id="md-more" type="button" hidden>Показать ещё</button>`;
    main.replaceChildren(box);
    const page=video?'https://www.youtube.com/watch?v='+video:url;
    browser93.bar(main,sourcePage||page+(start?'&t='+start:''));
    const out=get('results'),state=get('state');
    get('back').onclick=()=>go('browser');
    if(get('google'))get('google').onclick=()=>{
      const search=yt&&!video&&get('method').value==='google'?get('query').value.trim():undefined;
      return go('integrations',{connect:'google',scope:site,youtubeQuery:search});
    };
    if(photos){
      const clear=()=>{out.replaceChildren();leave();get('files').value='';state.textContent='';get('clear').hidden=true};
      clear();
      get('device').onclick=()=>get('files').click();
      get('clear').onclick=clear;
      get('files').onchange=()=>{
        const selected=Array.from(get('files').files);
        if(!selected.length)return;
        if(selected.length>12||selected.some(f=>!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>12000000)){
          get('files').value='';state.textContent='Выберите до 12 файлов JPEG, PNG или WebP не больше 12 МБ каждый.';return;
        }
        clear();
        out.className='md-tiles';
        get('clear').hidden=false;
        state.textContent='Выбрано файлов · '+selected.length;
        for(const f of selected){
          const item=document.createElement('article'),image=new Image();
          image.src=URL.createObjectURL(f);files.push(image.src);
          image.alt=f.name;image.loading='lazy';
          const caption=document.createElement('b');
          caption.textContent=f.name;
          image.onerror=()=>{caption.textContent='Не удалось открыть '+f.name;image.remove()};
          const a=document.createElement('a');
          a.href=image.src;a.target='_blank';a.rel='noopener noreferrer';a.textContent='В полном размере';
          item.append(image,caption,a);out.append(item);
        }
      };
      return;
    }
    const query=get('query'),select=get('method'),find=get('find'),player=get('player');
    const more=get('more');
    let serial=0,ready=null;
    const prompt='Войдите через Google для поиска и популярных видео. По ссылке можно смотреть без входа.';
    function offer(id,title,seconds=0){
      if(!/^[\w-]{11}$/.test(id))return;
      stop();
      player.hidden=false;
      const u='https://www.youtube.com/watch?v='+id+(seconds?'&t='+seconds:'');
      player.innerHTML=`<div class="md-row"><strong>${esc(title)}</strong>${action('close','Закрыть','small')}</div>
       <div id="md-screen"></div>
       <div class="md-row"><span role="status" id="md-status"></span>${['127.0.0.1','localhost'].includes(location.hostname)?action('save25','Скачать в Mango','small'):''}${action('switch','Сменить плеер','small')}${panel?action('site','С панелью Mango','small'):external(u,'На YouTube')}</div>`;
      get('close').onclick=()=>{stop();player.hidden=true;player.replaceChildren()};
      if(get('save25'))get('save25').onclick=()=>go('desktop',{mediaVideo:id});
      let position=seconds;
      if(panel)get('site').onclick=async()=>{
        const target='https://www.youtube.com/watch?v='+id+(position?'&t='+position:'');
        if(await native(target))get('close')?.click();
        else get('status').textContent='Откройте панель через значок расширения Mango в Chrome.';
      };
      function load(privacy){
        stop();
        const origin=privacy?'https://www.youtube-nocookie.com':'https://www.youtube.com';
        const src=new URL('/embed/'+id,origin);
        src.searchParams.set('enablejsapi','1');
        src.searchParams.set('origin',location.origin);
        src.searchParams.set('playsinline','1');
        if(position)src.searchParams.set('start',String(position));
        const frame=document.createElement('iframe');
        frame.src=src.href;
        frame.title='Плеер YouTube';
        frame.allow='encrypted-media; picture-in-picture; fullscreen';
        frame.referrerPolicy='strict-origin';
        frame.allowFullscreen=true;
        const status=get('status');
        status.dataset.playing='false';
        status.textContent='Загружаем плеер…';
        get('switch').textContent=privacy?'Стандартный плеер':'Приватный плеер';
        get('switch').onclick=()=>load(!privacy);
        monitor(frame,status,origin,t=>{position=t});
        get('screen').replaceChildren(frame);
      }
      load(true);
      player.scrollIntoView({block:'center'});
    }
    function show(data,append,kind,topic){
      if(!append)out.replaceChildren();
      const gallery=kind==='google';
      out.classList.toggle('md-videos',gallery);
      for(const row of data.items){
        const item=document.createElement('article');
        item.innerHTML=`<div><h3>${esc(row.title)}</h3>${row.when?'<small>'+esc(row.when)+'</small>':''}<p>${esc(row.text||'')}</p></div><div class="md-row">${external(row.url,'Открыть')}</div>`;
        if(yt||row.handle){
          const b=document.createElement('button');
          b.type='button';b.className='small';
          if(gallery){
            const id=videoId(row.url);
            if(!id)continue;
            const poster=new Image();
            poster.alt='';poster.loading='lazy';poster.referrerPolicy='no-referrer';
            poster.onerror=()=>poster.remove();
            poster.src='https://i.ytimg.com/vi/'+id+'/mqdefault.jpg';
            item.prepend(poster);
          }
          b.textContent=yt?'Смотреть':'Лента @'+row.handle;
          b.onclick=()=>{if(yt){offer(videoId(row.url),row.title)}
            else{select.value='feed';query.value=row.handle;change();get('form').requestSubmit()}};
          item.lastElementChild.prepend(b);
        }
        out.append(item);
      }
      state.textContent=data.note+(out.childElementCount?' · '+out.childElementCount:' Совпадений нет.');
      more.hidden=!(gallery&&data.nextPage);
      more.onclick=()=>search(kind,topic,data.nextPage);
    }
    function direct(){
      const q=query.value.trim(),link=get('external');
      link.innerHTML='';
      if(!q||q.includes('://'))return;
      const base=yt?'https://www.youtube.com/results?search_query=':sky?'https://bsky.app/search?q=':'https://www.reddit.com/search/?q=';
      link.innerHTML=external(base+encodeURIComponent(q),'Искать на '+name);
    }
    function label(){
      const kind=select.value;
      const value=query.value.trim();
      find.textContent=kind==='feed'?'Читать':kind==='links'&&!value?'Показать':
        yt&&videoId(value)?'К видео':kind==='google'&&!value?'Популярное':
        kind==='google'&&ready===false?'Войти и найти':'Найти';
      direct();
    }
    function change(){
      serial++;find.disabled=false;
      const kind=select.value;
      query.placeholder=methods[kind][1];
      get('hint').textContent=methods[kind][2];
      get('hint').hidden=kind==='google'&&blocked;
      get('token-wrap').hidden=kind!=='reddit';get('token').value='';
      state.textContent='';out.replaceChildren();more.hidden=true;label();
    }
    select.onchange=change;
    query.oninput=()=>{
      serial++;find.disabled=false;more.hidden=true;label();
      if(state.textContent==='Получаю результаты…')state.textContent='';
    };
    get('form').onsubmit=async e=>{
      e.preventDefault();
      const topic=query.value.trim(),kind=select.value;
      if(yt&&videoId(topic)){offer(videoId(topic),'Видео YouTube',offset(topic));return}
      if(topic.includes('://')){state.textContent='Введите слова для поиска или адрес профиля без ссылки.';return}
      if(!topic&&!['links','google'].includes(kind)){query.focus();state.textContent='Введите запрос.';return}
      if(kind==='reddit'&&(!get('token').value||!confirm('Передать временный токен через сервер Mango в официальный Reddit Data API для одного запроса?'))){
        get('token').value='';state.textContent='Для поиска без токена выберите «Ссылки из Hacker News».';return;
      }
      if(kind==='google'&&topic.length>100){state.textContent='Сократите запрос до 100 символов.';return}
      if(kind==='google'&&ready===false){get('google').click();return}
      await search(kind,topic);
    };
    async function search(kind,topic,page=''){
      const stamp=++serial;
      find.disabled=true;more.disabled=true;state.textContent='Получаю результаты…';
      if(!page){out.replaceChildren();more.hidden=true}

      try{
        let data;
        if(kind==='google'||kind==='reddit'){
          const body={site,query:topic};
          if(page)body.page=page;
          if(kind==='reddit'){body.token=get('token').value;body.approved=true;get('token').value=''}
          data=await connections93.mediaSearch(body);
        }else data=await api('media/search',{site,method:kind,query:topic});
        if(box.isConnected&&stamp===serial)show(data,!!page,kind,topic);
      }catch(err){if(box.isConnected&&stamp===serial)state.textContent=err.message+' Можно выбрать другой источник или открыть сайт.'}
      finally{if(stamp===serial){find.disabled=false;more.disabled=false}}
    }
    if(yt){
      get('activity').onclick=()=>go('browser',{youtube:true});
      get('check').onclick=()=>offer('jNQXAC9IVRw','Me at the zoo · проверка видео');
      if(panel)get('native').onclick=async()=>{
        if(!await native(page))state.textContent='Откройте панель через значок расширения Mango в Chrome.';
      };
    }
    if(sky)get('official').onclick=()=>{select.value='feed';query.value='bsky.app';change();get('form').requestSubmit()};
    if(choices.includes(method))select.value=method;
    query.value=(q||'').slice(0,253);
    change();
    if(yt&&video)offer(video,test?'Me at the zoo · проверка видео':'Видео YouTube',start);
    if(yt){
      connections93.status().then(info=>{
        if(!box.isConnected||box.inert)return;
        const signed=info.accounts.google?.scopes?.includes('youtube');
        ready=!!signed;label();
        if(signed)get('google').textContent='Мой YouTube';
        if(video||serial!==1||select.value!=='google')return;
        if(ready)get('form').requestSubmit();
        else state.textContent=prompt;
      }).catch(()=>{});
    }
  }
  return {mount,route,address,youtubeHome,open,leave,native};
})();
