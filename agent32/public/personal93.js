'use strict';
const personal93 = (() => {
  const endpoint='personal/telegram/';
  const hex=buffer=>Array.from(new Uint8Array(buffer),v=>v.toString(16).padStart(2,'0')).join('');
  const encoder=new TextEncoder();
  const home='https://web.telegram.org/';
  const matches=url=>[home,home+'a/',home+'a'].includes(url);
  const profiles=new Map();
  let nonce=null, serial=Promise.resolve(), screen=null;
  // This key only identifies the device to Mango. Chromium manages Telegram itself.
  async function device(group){
    const slot=!group||group==='personal'?'telegram':'telegram-'+group;
    if(profiles.has(slot))return profiles.get(slot);
    if(!window.isSecureContext||!crypto.subtle||!window.indexedDB)
      throw Error('Нужны HTTPS и разрешение хранить данные сайта Mango.');
    const db=await new Promise((resolve,reject)=>{
      const req=indexedDB.open('mango-private-view-v1',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('device');
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(Error('Откройте Mango в обычной вкладке с доступом к хранилищу.'));
    });
    try{
      const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify']);
      const chosen=await new Promise((resolve,reject)=>{
        const tx=db.transaction('device','readwrite'),store=tx.objectStore('device');
        const item=store.get(slot);
        item.onsuccess=()=>{if(!item.result)store.add(pair,slot)};
        tx.oncomplete=()=>resolve(item.result||pair);
        tx.onabort=()=>reject(Error('Не удалось сохранить привязку браузера к Mango.'));
      });
      const owner=hex(await crypto.subtle.exportKey('raw',chosen.publicKey));
      const result={owner,privateKey:chosen.privateKey};
      profiles.set(slot,result);
      return result;
    }finally{db.close()}
  }
  // A preview gateway can return an access page, an empty body or a truncated
  // response. Never show its HTML, and never retry a click, key or consent.
  const repeatable=new Set(['frame','studyCheck','studyPosts','studyNotes','studyStatus','studyStep']);
  const closing=new Set(['close','forget','studyStop']);
  const delay=ms=>new Promise(done=>setTimeout(done,ms));
  function offline(message,status=0,access=false,retryAfter=0){
    return Object.assign(Error(message),{transport:true,status,access,retryAfter});
  }
  async function post(path,payload,op){
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),op==='open'||op==='reload'?42000:16000);
    try{
      const r=await fetch('api/'+endpoint+path,{
        method:'POST',headers:{'X-Mango':'1','Content-Type':'application/json',Accept:'application/json'},
        body:JSON.stringify(payload),cache:'no-store',credentials:'same-origin',
        redirect:'manual',signal:controller.signal
      });
      const code=r.status;
      const json=(r.headers.get('Content-Type')||'').toLowerCase().includes('application/json');
      if(r.type==='opaqueredirect'||code===401||(!json&&code===403)){
        throw offline('Портал Cloud требует входа'+(code?' (HTTP '+code+')':'')+'. Откройте Mango в обычной вкладке браузера и войдите в тот же аккаунт ChatGPT. Затем вернитесь сюда и повторите попытку. Сбрасывать профиль Telegram не нужно.',code,true);
      }
      const retry=r.headers.get('Retry-After')||'';
      const wait=/^\d+$/.test(retry)?Number(retry)*1000:Math.max(0,(Date.parse(retry)||0)-Date.now());
      if([502,503,504].includes(code)||code>=520&&code<=527){
        const message=op==='open'?'Не удалось открыть Telegram Web через Mango':'Прервалась связь с сервером Mango';
        throw offline(message+' (HTTP '+code+'). Подождите несколько секунд и повторите попытку. Сбрасывать профиль Telegram не нужно.',code,false,wait);
      }
      if(!json || code===204){
        if(code===429)throw offline('Облако временно ограничило частоту запросов (HTTP 429).',code,false,wait||4000);
        if(r.ok)throw offline('Вместо данных Mango пришла страница или пустой ответ (HTTP '+code+'). Проверьте доступ к Mango.',code,false,wait);
        throw offline('Не удалось получить ответ от Mango (HTTP '+code+').',code,false,wait);
      }
      let data;
      try{data=await r.json()}
      catch{throw offline('Ответ Mango прервался при загрузке (HTTP '+code+').',code)}
      if(!r.ok){
        const message=typeof data?.detail==='string'?data.detail:'Ошибка Mango (HTTP '+code+').';
        if(code>=500||code===408||code===429&&!data?.detail)throw offline(message,code);
        throw Object.assign(Error(message),{status:code});
      }
      if(!data||typeof data.nonce!=='string'||(op==='open'&&!data.view)||(op==='frame'&&!data.frame&&data.unchanged!==true)){
        throw offline('Mango вернул неполный ответ (HTTP '+code+').',code);
      }
      return data;
    }catch(e){
      if(controller.signal.aborted)throw offline('Истекло время ожидания ответа Mango.');
      if(e instanceof TypeError)throw offline('Прервалось соединение с Mango. Проверьте подключение к сети.');
      throw e;
    }finally{clearTimeout(timeout)}
  }
  function request(op,arg={},origin=screen){
    const generation=origin?.generation;
    const run=async()=>{
      const pair=await device(origin?.group);
      let attempts=0, renewed=false;
      for(;;){
        if(!closing.has(op) &&
            (!origin||origin!==screen||generation!==origin.generation))throw Error('Действие отменено.');
        let sent=false;
        try{
          if(!nonce)nonce=(await post('challenge',{},'challenge')).nonce;
          const body=JSON.stringify([nonce,op,arg]);
          nonce=null;
          const proof=hex(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},pair.privateKey,encoder.encode(body)));
          if(!closing.has(op) &&
              (origin!==screen||generation!==origin.generation))throw Error('Действие отменено.');
          sent=true;
          const data=await post('view',{device:pair.owner,proof,request:body},op);
          nonce=data.nonce;
          return data;
        }catch(e){
          nonce=null;
          // The server rejects an expired challenge before performing the action.
          if(!renewed&&e.status===409&&e.message==='Запрос истёк.'){renewed=true;continue}
          if(!e.transport||e.access||attempts>=3||(sent&&!repeatable.has(op))||
              !origin||origin!==screen||document.hidden||e.retryAfter>12000)throw e;
          const wait=Math.max(e.retryAfter||0,[650,1800,4800][attempts++]);
          const status=origin.studying?$('ch-network'):origin.status;
          if(status){status.hidden=false;status.textContent='Восстанавливаем связь с Mango… '+attempts+' из 3'}
          await delay(wait);
          if(origin===screen&&generation===origin.generation&&origin.studying&&$('ch-network'))$('ch-network').hidden=true;
          if(document.hidden)throw e;
        }
      }
    };
    const task=serial.then(run);
    serial=task.catch(()=>{});
    return task;
  }
  function tile(){
    return `<section id="pt-card">
      <div class="ya-name"><svg class="ya-mark" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18" fill="#229dde"/><path d="M9 19 29 11q2-1 1.5 1.5L27 29q-.3 2-2.6.7l-6-4.3q-1.3-1 .2-2.4l7-7q.6-1-.6-.3l-10 6.5q-1 .6-2 .2L9 21q-2-1 0-2Z" fill="white"/></svg><h2>Личный Telegram</h2></div>
      <small>Личный профиль в Mango. Вход сохраняется для этого браузера.</small>
      <button type="button" class="primary small" data-br="personal">Открыть Telegram</button></section>`;
  }
  function stop(s){
    clearTimeout(s.timer);
    s.image.removeAttribute('src');
    s.field.value='';
  }
  function end(s,forget=false,minimize=false){
    if(screen!==s)return;
    screen=null;
    s.study.clear();
    stop(s);
    s.box.close();s.box.remove();
    if(location.hash==='#personal-telegram')history.replaceState(null,'',location.pathname+s.returnHash);
    if(forget){
      request('forget',{confirm:true},s).then(()=>{
        notify('Данные личного профиля удалены. Управляйте сеансами в Telegram → Устройства.');
      }).catch(e=>notify(e.message));
    }else if(minimize){
      notify('Mango следит за каналом. Для возврата откройте «Личный Telegram».');
    }else if(s.id){
      request('close',{view:s.id},s).catch(()=>{});
    }
  }
  function fail(s,e){
    if(screen!==s)return;
    if(s.studying||s.checking)return;
    stop(s);s.paused=true;s.generation++;
    $('pt-hint').hidden=true;
    $('pt-cloud').hidden=!e.access;
    s.resume=Boolean(s.id && e.transport);
    s.retry.textContent=s.resume?'Восстановить связь':'Открыть снова';
    s.status.textContent=e.message||'Пропала связь с Telegram.';
    s.retry.hidden=false;
    s.stage.hidden=true;
    $('pt-read').hidden=$('pt-channels').hidden=true;
    s.box.querySelector('.pt-note').hidden=true;
  }
  function refresh(s,delay=0){
    if(screen!==s||s.paused||s.studying||s.checking||!s.id)return;
    clearTimeout(s.timer);
    const generation=s.generation;
    s.timer=setTimeout(async()=>{
      if(screen!==s||s.paused||s.studying||s.checking||document.hidden||s.busy)return;
      s.busy=true;
      try{
        // Only advertise an image still present on this device.
        const known=s.image.hasAttribute('src')?s.digest:undefined;
        const r=await request('frame',{view:s.id,known});
        if(screen!==s||s.paused||s.studying||s.checking||document.hidden)return;
        if(r.unchanged===true){
          if(!known||!s.image.hasAttribute('src')){s.digest=null;return}
          s.unchanged=(s.unchanged||0)+1;
        }else{
          s.image.src='data:image/jpeg;base64,'+r.frame;
          s.digest=r.digest;
          s.unchanged=0;
        }
        s.stage.hidden=false;
        const labels={
          login:'Telegram просит войти',chats:'Telegram открыт · выберите канал',
          channel:'Открыта лента канала',protected:'Канал защищён от копирования',
          loading:'Ожидаем загрузку Telegram…'
        };
        $('pt-read').hidden=r.state!=='channel';
        $('pt-channels').hidden=!['chats','protected','channel'].includes(r.state);
        s.status.textContent=labels[r.state]||labels.loading;
        const note=s.box.querySelector('.pt-note');
        note.hidden=false;
        note.textContent=r.state==='login'?
          'На телефоне откройте Telegram → Настройки → Устройства → Подключить устройство. Используйте только код в окне Telegram.':
          r.state==='protected'?'Тексты этого канала недоступны для разбора.':
          r.state==='loading'?'Если экран остался пустым, обновите вкладку Telegram.':
          'Закройте окно крестиком, чтобы сохранить профиль. Для разбора выберите канал и подтвердите доступ.';
      }catch(e){if(generation===s.generation)fail(s,e)}
      finally{
        s.busy=false;
        if(screen===s&&!s.paused)refresh(s,performance.now()-s.last<2800?450:(s.unchanged>3?3200:1500));
      }
    },delay);
  }
  function send(s,op,arg={}){
    if(!s.id||s.paused||s.studying||s.checking||screen!==s)return;
    s.last=performance.now();
    const generation=s.generation;
    request(op,{...arg,view:s.id}).then(()=>refresh(s)).catch(e=>{
      if(generation!==s.generation)return;
      if(e.transport&&!e.access)e.message+=' Действие не повторялось. Сначала проверьте экран.';
      fail(s,e);
    });
  }
  async function connect(s){
    s.retry.hidden=true;
    $('pt-cloud').hidden=true;
    $('pt-hint').hidden=true;
    if(s.resume&&s.id){
      s.paused=false;s.status.textContent='Восстанавливаем связь…';
      refresh(s);return;
    }
    s.status.textContent='Открываем личный профиль…';
    try{
      const data=await request('open',{mobile:innerWidth<700});
      if(screen!==s){
        request('close',{view:data.view},s).catch(()=>{});
        return;
      }
      s.id=data.view;
      s.paused=false;s.last=performance.now();
      if(data.background){s.study.attach(data.background);return}
      refresh(s);
    }catch(e){fail(s,e)}
  }
  function open(group='personal',label=''){
    if(screen)return;
    if(!/^[a-z0-9_-]{1,32}$/.test(group))return;
    const returnHash=location.hash==='#mosaic'?'#mosaic':'#browser';
    const box=document.createElement('dialog');
    box.id='pt-view';
    box.setAttribute('aria-label','Личный Telegram');
    const url=home+'a/';
    box.innerHTML=`<div class="br-tabs" aria-label="Вкладки">
      <div class="br-tab current"><span class="br-plane">➤</span><b>Личный Telegram</b>
      <button type="button" class="icon" id="pt-close" title="Закрыть и сохранить профиль" aria-label="Закрыть и сохранить профиль">${icon('close')}</button></div>
      <button type="button" class="icon" id="pt-new" title="Новая вкладка" aria-label="Новая вкладка">${icon('plus')}</button></div>
      <div class="br-livebar">
      <button type="button" class="icon" id="pt-back" title="Назад" aria-label="Назад">${icon('back')}</button>
      <button type="button" class="icon" id="pt-forward" title="Вперёд" aria-label="Вперёд">${icon('right')}</button>
      <button type="button" class="icon" id="pt-reload" title="Обновить" aria-label="Обновить">${icon('repeat')}</button>
      <input id="pt-url" aria-label="Адрес личного профиля" value="${url}" readonly>
      <button type="button" class="br-star" id="pt-star" title="Закладка Telegram" aria-label="Закладка Telegram">${browser93.starIcon(browser93.stars().includes(url))}</button>
      </div>
      <div class="pt-controls"><small id="pt-status" role="status" class="grow"></small>
      <button class="small" id="pt-channels" hidden>Мои каналы</button>
      <button class="small primary" id="pt-read" hidden>${icon('ai')} Изучить канал</button></div>
      <small id="pt-hint" role="alert" hidden></small>
      <section id="pt-study" aria-label="Разбор канала" hidden></section>
      <a id="pt-cloud" href="/agent/" target="_blank" rel="noopener noreferrer" hidden>Проверить доступ к Mango</a>
      <button class="primary small" id="pt-retry" hidden>Открыть снова</button>
      <div id="pt-stage" hidden><img id="pt-frame" alt="Окно Telegram Web" tabindex="0" draggable="false"></div>
      <div class="pt-tools"><button id="pt-keyboard" class="small">Клавиатура</button>
      <button id="pt-fit" class="small">Увеличить</button>
      <div class="grow"></div><button class="small ghost" id="pt-remove">Забыть профиль</button></div>
      <div id="pt-typing" hidden><input type="password" id="pt-field" placeholder="Ввод в выбранное поле Telegram" autocomplete="off" autocapitalize="off" spellcheck="false">
      <button class="small" id="pt-erase" aria-label="Стереть символ">⌫</button><button class="small" id="pt-enter">Enter</button></div>
      <small class="pt-note" hidden>Для входа откройте Telegram на телефоне → Настройки → Устройства → Подключить устройство. Закрытие окна сохраняет вход в этом браузере.</small>`;
    document.body.append(box);
    if(label)box.querySelector('.br-tab b').textContent='Telegram · '+label;
    const s=screen={box,group,returnHash,generation:0,image:$('pt-frame'),stage:$('pt-stage'),field:$('pt-field'),status:$('pt-status'),retry:$('pt-retry')};
    s.study=mountChannelStudy(s,request,refresh,fail);
    s.minimize=()=>end(s,false,true);
    box.oncancel=e=>{e.preventDefault();end(s)};
    $('pt-close').onclick=()=>end(s);
    $('pt-new').onclick=async()=>{
      end(s);await go('browser');$('br-omni')?.focus();
    };
    $('pt-star').onclick=()=>{
      try{browser93.toggle(url,false);$('pt-star').innerHTML=browser93.starIcon(browser93.stars().includes(url))}
      catch(e){s.status.textContent=e.message}
    };
    $('pt-url').onfocus=e=>e.target.select();
    $('pt-back').onclick=()=>send(s,'back');
    $('pt-forward').onclick=()=>send(s,'forward');
    $('pt-remove').onclick=()=>{
      if(confirm('Удалить личный профиль Telegram с этого сервера Mango? При следующем открытии понадобится новый вход. Для завершения сеанса в самом Telegram используйте «Настройки → Устройства».'))end(s,true);
    };
    $('pt-reload').onclick=()=>{
      if(s.paused && !s.retry.hidden)connect(s);
      else send(s,'reload');
    };
    $('pt-fit').onclick=e=>{
      const big=s.stage.classList.toggle('pt-big');
      e.currentTarget.textContent=big?'Вписать':'Увеличить';
    };
    s.retry.onclick=()=>connect(s);
    const point=e=>{
      const r=s.image.getBoundingClientRect();
      const clip=n=>Math.max(0,Math.min(1,n));
      return {x:clip((e.clientX-r.left)/r.width),y:clip((e.clientY-r.top)/r.height)};
    };
    let origin, turns=0, wheel;
    s.image.onpointerdown=e=>{
      if(!e.isPrimary||e.button!==0)return;
      origin={...point(e),y0:e.clientY,x0:e.clientX};
      s.image.setPointerCapture(e.pointerId);
      s.image.focus({preventScroll:true});
    };
    s.image.onpointercancel=()=>{origin=null};
    s.image.onpointerup=e=>{
      if(!origin||!e.isPrimary)return;
      const {x,y,x0,y0}=origin;origin=null;
      if(Math.hypot(e.clientX-x0,e.clientY-y0)<8)send(s,'tap',{x,y});
      else send(s,'wheel',{x,y,dy:Math.max(-1400,Math.min(1400,Math.round((y-point(e).y)*s.image.naturalHeight)))});
    };
    s.image.onwheel=e=>{
      e.preventDefault();turns+=e.deltaY*(e.deltaMode?30:1);
      const pos=point(e);
      if(!wheel)wheel=setTimeout(()=>{
        send(s,'wheel',{...pos,dy:Math.max(-1400,Math.min(1400,Math.round(turns)))});
        turns=0;wheel=null;
      },90);
    };
    const key=e=>{
      if(e.ctrlKey||e.altKey||e.metaKey||e.isComposing)return;
      if(['Backspace','Enter','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Delete'].includes(e.key)){
        e.preventDefault();send(s,'press',{key:e.key});
      }else if(e.currentTarget===s.image&&e.key.length===1){
        e.preventDefault();send(s,'type',{text:e.key});
      }
    };
    s.image.onkeydown=s.field.onkeydown=key;
    s.field.oninput=e=>{
      if(e.isComposing)return;
      const text=s.field.value;s.field.value='';
      if(text)send(s,'type',{text});
    };
    $('pt-keyboard').onclick=()=>{
      const f=$('pt-typing');f.hidden=!f.hidden;
      if(!f.hidden)s.field.focus();
    };
    $('pt-erase').onclick=()=>send(s,'press',{key:'Backspace'});
    $('pt-enter').onclick=()=>send(s,'press',{key:'Enter'});
    box.showModal();
    if(group==='personal')history.replaceState(null,'',location.pathname+'#personal-telegram');
    connect(s);
  }
  document.addEventListener('visibilitychange',()=>{
    if(screen&&!document.hidden){screen.study.resume();refresh(screen)}
    if(screen&&document.hidden)screen.image.removeAttribute('src');
  });
  window.addEventListener('pagehide',()=>{if(screen){if(!screen.study.background())screen.study.revoke();stop(screen)}});
  window.addEventListener('online',()=>{if(screen&&!document.hidden)refresh(screen)});
  window.addEventListener('pageshow',()=>{if(screen){screen.study.resume();refresh(screen)}});
  return {open,tile,matches,leave:()=>{if(screen)end(screen,false,screen.study.background())}};
})();
