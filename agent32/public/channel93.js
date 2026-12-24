'use strict';
// Convert the chosen report on this Mango server without creating a job.
function documentButtons11(host,title,getText,cleanup){
  const urls=[], row=document.createElement('span'), links=document.createElement('span'), status=document.createElement('small');
  row.className='kb-docs';status.setAttribute('role','status');
  const release=()=>{for(const url of urls.splice(0))URL.revokeObjectURL(url)};
  cleanup(release);
  async function save(fmt){
    if(row.getAttribute('aria-busy')==='true')return;
    row.setAttribute('aria-busy','true');
    release();links.replaceChildren();
    status.textContent='Готовим документ…';
    try{
      let text=await getText();
      if(!text.trim())throw Error('Нет текста для экспорта.');
      const chunks=[];
      while(text.length>110000){
        const split=text.lastIndexOf('\n',110000);
        const end=split>60000?split+1:110000;
        chunks.push(text.slice(0,end));text=text.slice(end);
      }
      chunks.push(text);
      for(const [i,chunk] of chunks.entries()){
        if(!host.isConnected)return;
        const part=chunks.length>1?' · '+(i+1)+' из '+chunks.length:'';
        const controller=new AbortController();
        const timeout=setTimeout(()=>controller.abort(),30000);
        let blob;
        try{
          const res=await fetch('api/knowledge/report/'+fmt,{method:'POST',signal:controller.signal,
            headers:{'X-Mango':'1','Content-Type':'application/json'},redirect:'error',
            body:JSON.stringify({title:title.slice(0,260)+part,text:chunk})});
          if(!res.ok)throw Error('Не удалось создать документ (HTTP '+res.status+').');
          blob=await res.blob();
          if(!blob.size||!blob.type.includes(fmt==='pdf'?'application/pdf':'wordprocessingml'))throw Error('Сервер не вернул документ.');
        }finally{clearTimeout(timeout)}
        if(!host.isConnected)return;
        const a=document.createElement('a');
        a.href=URL.createObjectURL(blob);urls.push(a.href);
        a.download='Mango-report'+(part?'-'+(i+1):'')+'.'+fmt;
        a.textContent='Скачать '+fmt.toUpperCase()+part;
        links.append(a);
        if(!part)a.click();
      }
      status.textContent=(chunks.length>1?'Скачайте части по ссылкам. ':'Файл готов. ')+
        'Если предпросмотр блокирует загрузку, используйте TXT для копирования.';
    }catch(e){status.textContent=(e.name==='AbortError'?'Истекло время ожидания.':e.message)+' Повторите попытку или выберите TXT.'}
    finally{row.removeAttribute('aria-busy')}
  }
  for(const [fmt,label] of [['pdf','PDF'],['docx','Word']]){
    const b=document.createElement('button');
    b.type='button';b.className='small';b.dataset.doc=fmt;
    b.textContent=label;b.onclick=()=>save(fmt);
    row.append(b);
  }
  row.append(links,status);
  host.append(row);
}

function mountChannelStudy(view,request,refresh,fail){
  const panel=$('pt-study'), launch=$('pt-read'), hint=$('pt-hint');
  let grant=null, timer, cycle=0, result=null, postPage=0, notePage=-1, filter='';
  const send=(op,args={})=>request(op,{view:view.id,ticket:grant?.ticket,...args});
  const alive=id=>id===cycle && view.box.isConnected;
  let interrupted=false, releaseDocuments=()=>{};
  const choices=[
    '<label class="kb-check"><input type="checkbox" id="ch-curate" checked>Убирать повторы и вероятную рекламу</label>',
    '<label class="kb-check"><input type="checkbox" id="ch-autosave">Автоматически сохранять на «Мою полку»</label>',
    '<small>Обзоры, конспекты и ссылки на полке доступны другим окнам Mango и ИИ по разрешению. Они входят в резервные копии. Полные тексты публикаций остаются в памяти только до закрытия разбора.</small>'
  ].join('');
  function options(){
    return {saveKnowledge:$('ch-autosave').checked,filterFeed:$('ch-curate').checked};
  }
  function sourceLines(data){
    return [
      'Убрано повторов — '+data.duplicates+', вероятной рекламы — '+data.skippedAds+'.',
      ...data.links.map(r=>(r.github?'GitHub · ':'')+'№ '+r.post+' · '+r.url),
      data.moreLinks?'Список ссылок сокращён.':''
    ].filter(Boolean).join('\n');
  }
  function insights(data){
    const kb=data.knowledge, watch=data.watch;
    $('ch-store-label').textContent=kb.error||(!kb.id?'Отчёт доступен до закрытия разбора.':
      'Сохранено на «Мою полку». '+(kb.initial?'Первая запись. ':'Новых публикаций с прошлой проверки — '+kb.added+'. ')+
      'Ссылок в карточке — '+kb.links+'.'+(kb.capped?' Список сокращён.':''));
    $('ch-store').textContent=kb.error?'Повторить сохранение':kb.id?'Обновить карточку':'Сохранить на полку';
    $('ch-store').disabled=data.count===data.empty;
    $('ch-follow').textContent=watch.active?'Остановить отслеживание':'Следить за новыми';
    $('ch-follow').setAttribute('aria-pressed',String(watch.active));
    $('ch-follow').disabled=!data.latest;
    $('ch-refresh').hidden=!watch.active;
    $('ch-refresh').disabled=watch.busy||data.thinking;
    $('ch-watch-info').textContent=!data.latest?'Для отслеживания нужно подтвердить конец ленты.':
      (watch.active?'За сеанс добавлено — '+watch.new+'. '+(watch.checked?'Проверено в '+new Date(watch.checked*1000).toLocaleTimeString('ru')+'. ':''):'')+
      (watch.message||'')+(watch.backgroundUntil?' Сервер проверяет канал до '+new Date(1000*watch.backgroundUntil).toLocaleTimeString('ru')+'.':' Проверка раз в минуту, пока открыт этот разбор в активной вкладке и модель свободна.');
    $('ch-background').hidden=!!watch.backgroundUntil;
    $('ch-background').disabled=!data.latest||!kb.id||!!kb.error;
    $('ch-minimize').hidden=!watch.backgroundUntil;
    $('ch-bg-hint').textContent=watch.backgroundUntil?
      'Можно свернуть разбор или закрыть страницу Mango. Чтобы вернуться, откройте «Личный Telegram» в этом браузере. Крестик в Mango остановит проверку.':
      'Сначала сохраните обзор на полку. В фоне сервер обновляет карточку, пока работает Mango. Закрытие личного окна крестиком или перезапуск сервера завершит доступ.';
    const list=$('ch-links'), refs=data.links;
    $('ch-counts').textContent='Повторы · '+data.duplicates+'   /   Возможная реклама · '+data.skippedAds;
    $('ch-totals').textContent='Ссылки · '+refs.length+'   /   GitHub · '+refs.filter(r=>r.github).length+(data.moreLinks?' · список сокращён':'');
    if(list.dataset.count!==String(refs.length+data.moreLinks)){
      list.dataset.count=refs.length+data.moreLinks;
      list.replaceChildren();
      for(const ref of refs.slice().sort((a,b)=>Number(b.github)-Number(a.github)||b.post-a.post)){
        const a=document.createElement('a');
        a.textContent=(ref.github?'GitHub · ':'')+ref.title+' · № '+ref.post+' ↗';
        a.href=ref.url;a.target='_blank';a.rel='noreferrer noopener';
        list.append(a);
      }
      if(!refs.length)list.textContent='Публичные HTTPS-ссылки не найдены.';
    }
  }

  // Keep local export available if the signed transport is busy or disconnected.
  let fileUrl='', pendingSave=0;
  function clearFile(){
    if(fileUrl)URL.revokeObjectURL(fileUrl);
    fileUrl='';
    panel.querySelector('#ch-file')?.remove();
  }
  function present(text,filename,notice,download=true){
    clearFile();
    const area=document.createElement('section');
    area.id='ch-file';area.className='ch-box';
    area.innerHTML=[
      '<div class="row" style="flex-wrap:wrap"><strong class="grow"></strong>',
      '<button class="small" id="ch-hide-file" type="button">Скрыть текст</button></div>',
      '<div class="row" style="flex-wrap:wrap"><a id="ch-link">Скачать TXT</a>',
      '<button class="small" type="button" id="ch-copy-file">Копировать весь текст</button>',
      '<button class="small" type="button" id="ch-select">Выделить всё</button></div>',
      '<small role="status" id="ch-file-status"></small>',
      '<textarea id="ch-txt" spellcheck="false" readonly rows="7" aria-label="Текст отчёта" style="width:100%;max-width:100%;min-width:0;resize:vertical;line-height:1.5"></textarea>'
    ].join('');
    ($('ch-saved')||$('ch-export').parentElement).after(area);
    const box=$('ch-txt'),status=$('ch-file-status'),link=$('ch-link');
    box.value=text;
    area.querySelector('strong').textContent=filename;
    status.textContent=notice;
    $('ch-hide-file').onclick=clearFile;
    function select(){
      box.focus();box.select();box.setSelectionRange(0,box.value.length);
      status.textContent='Текст выделен. Нажмите Ctrl+C или выберите «Копировать» в меню устройства.';
    }
    $('ch-select').onclick=select;
    $('ch-copy-file').onclick=async()=>{
      try{
        await navigator.clipboard.writeText(box.value);
        status.textContent='Текст скопирован.';
      }catch{if(area.isConnected)select()}
    };
    try{
      fileUrl=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
      link.href=fileUrl;link.download=filename;
      if(download)link.click();
    }catch{
      link.hidden=true;status.textContent='Файл недоступен. Скопируйте текст ниже.';
    }
    return status;
  }
  const saveHint='Если файла нет в загрузках, скопируйте текст ниже.';
  function networkControls(value){
    if(!result){$('ch-main').inert=value;return}
    for(const box of panel.querySelectorAll('#ch-main > .ch-box:not(#ch-file)'))box.inert=value;
  }
  function dismiss(revoke=true){
    clearFile();releaseDocuments();pendingSave=0;
    if(grant||view.studying||view.checking)view.generation++;
    interrupted=false;
    ++cycle;
    clearTimeout(timer);
    if(revoke&&grant)send('studyStop').catch(()=>{});
    grant=null;result=null;postPage=0;notePage=-1;filter='';
    view.studying=false;view.checking=false;
    view.box.classList.remove('pt-studying');
    panel.replaceChildren();panel.hidden=true;
    launch.disabled=false;
  }
  function leave(msg=''){
    dismiss();
    hint.textContent=msg;
    hint.hidden=!msg;
    refresh(view);
    launch.focus();
  }
  function recover(e,resume){
    if(!e.transport){
      if(e.status===410){dismiss();return fail(view,e)}
      if(e.status===409&&e.message.includes('Разрешение больше не действует')){
        leave('Разовый доступ к каналу завершён. Повторный вход в Telegram не требуется. ');
        const retry=document.createElement('button');
        retry.className='small';
        retry.textContent='Проверить канал и подтвердить снова';
        retry.onclick=()=>launch.click();
        hint.append(retry);
        return;
      }
      if(result&&e.status===400){
        $('ch-network').hidden=false;
        $('ch-network').textContent=e.message;
        next(1500);
        return;
      }
      return leave(e.message);
    }
    if(!grant){
      launch.disabled=false;
      return fail(view,e);
    }
    // Keep the active grant and report while the preview reconnects.
    interrupted=true;
    clearTimeout(timer);
    const banner=$('ch-network');
    banner.hidden=false;
    banner.innerHTML='<span></span> <button type="button" class="small">Восстановить связь</button>';
    banner.querySelector('span').textContent=e.message+' Допустимая пауза без связи — '+(grant.pauseMinutes||2)+' мин.';
    if(e.access){
      const link=document.createElement('a');
      link.href='/agent/';link.target='_blank';link.rel='noopener noreferrer';
      link.textContent='Проверить доступ к Mango';
      banner.append(' ',link);
    }
    networkControls(true);
    banner.querySelector('button').onclick=()=>{
      interrupted=false;
      banner.hidden=true;
      networkControls(false);
      resume();
    };
    panel.scrollTop=0;
  }
  function next(delay){
    clearTimeout(timer);
    timer=setTimeout(()=>update(result?'studyStatus':'studyStep'),delay);
  }
  // The directory and summaries exist only inside this signed viewer.
  const directory=$('pt-channels');
  directory.onclick=async()=>{
    if(!view.id||view.paused||view.studying||view.checking)return;
    const id=++cycle;
    view.checking=true;
    clearTimeout(view.timer);
    hint.hidden=true;directory.disabled=true;launch.disabled=true;
    view.status.textContent='Проверяем раздел «Мои каналы»…';
    try{
      const {rows}=await send('channels');
      if(!alive(id))return;
      if(!rows?.length)throw Error('Telegram не показал список подписок. Выберите канал вручную.');
      view.studying=true;
      view.box.classList.add('pt-studying');
      view.image.removeAttribute('src');view.field.value='';
      panel.hidden=false;
      layout('Мои каналы');
      choose(rows,id);
    }catch(e){
      if(alive(id))e.transport?recover(e,()=>directory.click()):leave(e.message);
    }finally{
      view.checking=false;directory.disabled=false;launch.disabled=false;
    }
  };
  function choose(rows,id){
    $('ch-main').innerHTML=[
      '<p id="ch-verified" role="status">Telegram Web A · загружено подписок — '+rows.length+' · '+new Date().toLocaleTimeString('ru')+'</p>',
      '<small>Показаны каналы из раздела «Мои каналы». Telegram мог загрузить только часть списка. Выберите каналы для обзора.</small>',
      '<div class="row"><input id="ch-filter" type="search" placeholder="Поиск по названию" aria-label="Поиск по названию"><button class="small" id="ch-oplot">Оплот</button></div>',
      '<div class="row"><button class="small" id="ch-all">Выбрать все</button><button class="small" id="ch-none">Снять выбор</button>',
      '<button class="small primary" id="ch-batch" disabled>Обзор выбранных</button></div>',
      choices, '<div id="ch-directory"></div>'
    ].join('');
    const picked=new Set(), filter=$('ch-filter'), batch=$('ch-batch');
    const items=rows.map(row=>{
      const item=document.createElement('div');
      item.innerHTML='<label><input type="checkbox"><span></span></label><button class="small">Открыть</button>';
      item.querySelector('span').textContent=row.title;
      const box=item.querySelector('input');
      box.onchange=()=>{if(box.checked)picked.add(row);else picked.delete(row);count()};
      const open=item.querySelector('button');
      open.onclick=async()=>{
        $('ch-main').inert=true;
        open.textContent='Открываем…';
        try{
          await send('channelOpen',row);
          if(alive(id))leave();
        }catch(e){if(alive(id))leave(e.message)}
      };
      return item;
    });
    $('ch-directory').replaceChildren(...items);
    function count(){
      batch.disabled=!picked.size;
      batch.textContent='Обзор выбранных · '+picked.size;
      const total=items.filter(item=>!item.hidden).length;
      $('ch-all').textContent='Выбрать все · '+total;
      $('ch-all').disabled=!total;
    }
    filter.oninput=()=>{
      const q=filter.value.toLowerCase().trim();
      items.forEach((item,i)=>{item.hidden=!rows[i].title.toLowerCase().includes(q)});
      count();
    };
    $('ch-oplot').onclick=()=>{filter.value='Оплот';filter.oninput();filter.focus()};
    function mark(on){
      items.forEach((item,i)=>{
        if(on&&item.hidden)return;
        if(on)picked.add(rows[i]);else picked.delete(rows[i]);
        item.querySelector('input').checked=on;
      });
      count();
    }
    $('ch-all').onclick=()=>mark(true);
    $('ch-none').onclick=()=>mark(false);
    batch.onclick=()=>{
      if(!picked.size)return;
      const selected=[...picked], prefs=options();
      const names=selected.slice(0,6).map(row=>row.title).join('\n');
      if(confirm('Разрешить разовый обзор выбранных каналов ('+picked.size+')?\n'+names+
        (picked.size>6?'\n…':'')+'\n\nMango откроет каждую ленту. Telegram может отметить записи прочитанными. '+
        'Будут обработаны доступные тексты и подписи. Для краткого обзора локальная модель получит статистику и примеры. '+
        'Другие чаты, комментарии и медиа не включаются. '+(prefs.saveKnowledge?'Обзоры и ссылки сохранятся на полке.':'Закрытие удалит отчёт.')))review(selected,id,prefs);
    };
    count();
  }
  async function review(rows,id,prefs){
    const reports=[];
    let stopped=false;
    $('ch-main').innerHTML=[
      '<h3 id="ch-stage" role="status"></h3><progress id="ch-meter" value="0"></progress>',
      '<div class="row"><button id="ch-stop">Остановить</button><button id="ch-export" class="primary" disabled>Скачать общий TXT</button></div>',
      '<small>Оставьте вкладку открытой. Отчёт содержит обзор по примерам и статистике. Число каналов зависит от загруженного списка подписок.</small>',
      '<div id="ch-results"></div>'
    ].join('');
    const stage=$('ch-stage'),meter=$('ch-meter'),save=$('ch-export'),stop=$('ch-stop');
    meter.max=rows.length;
    stop.onclick=()=>{stopped=true;stop.disabled=true;stage.textContent='Останавливаем чтение…'};
    save.onclick=()=>present('Обзор Telegram · '+reports.length+' из '+rows.length+'\n\n'+
        reports.join('\n\n'),'Mango-channels.txt',saveHint);
    documentButtons11(save.parentElement,'Обзор каналов Telegram',()=>reports.join('\n\n'),fn=>releaseDocuments=fn);
    const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
    async function active(){
      while(alive(id)&&!stopped&&document.hidden)await delay(500);
      return alive(id)&&!stopped;
    }
    for(const row of rows){
      if(!await active())break;
      const prefix=(reports.length+1)+' / '+rows.length+' · '+row.title;
      stage.textContent=prefix;
      let text='';
      try{
        await send('channelOpen',row);
        if(!await active())break;
        const meta=await send('studyCheck');
        if(!alive(id))return;
        grant=meta;
        if(meta.peer!==row.peer||meta.title!==row.title)throw Error('Канал изменился. Чтение отменено.');
        if(!await active())break;
        let data=await send('studyBegin',{...row,...prefs,consent:true,pauseMinutes:15});
        while(await active()){
          const reading=['latest','history'].includes(data.phase);
          if(!reading&&!data.thinking)break;
          stage.textContent=prefix+' · '+(reading?'Собрано '+data.count:'Готовим обзор…');
          await delay(reading?850:1500);
          if(!await active())break;
          data=await send(reading?'studyStep':'studyStatus');
        }
        if(!alive(id)||stopped)break;
        text=[data.phase==='bounded'?'Достигнуты обе границы ленты':'Частичный обзор',
          data.reason,'Публикаций — '+data.count+', с текстом — '+(data.count-data.empty),
          ...data.topics.map(([name,n])=>name+' — '+n),data.answer||'Нет ответа модели.',sourceLines(data),
          data.knowledge.error||(data.knowledge.id?'Сохранено на полку.':'')].join('\n');
      }catch(e){
        if(!alive(id))return;
        text='Разбор не завершён. '+e.message;
        if(e.transport||e.status===410)stopped=true;
      }finally{
        if(alive(id)&&grant){
          const done=send('studyStop');grant=null;
          try{await done}catch{stopped=true}
        }
      }
      if(!alive(id))return;
      reports.push(row.title+'\n'+text);
      const card=document.createElement('article');
      card.textContent=reports.at(-1);
      $('ch-results').append(card);
      meter.value=reports.length;save.disabled=false;
    }
    if(!alive(id))return;
    stop.hidden=true;
    stage.textContent=(stopped?'Остановлено':'Готово')+' · отчётов '+reports.length+' из '+rows.length;
  }
  function layout(title=grant.title){
    panel.innerHTML=`
      <div class="ch-head"><div class="grow"><small>Личный Telegram · разовый доступ</small>
      <h2>${esc(title)}</h2></div><button class="small" id="ch-clear">Закрыть и очистить</button></div>
      <p id="ch-network" role="status" hidden></p>
      <div id="ch-main"></div>`;
    $('ch-clear').onclick=()=>leave();
  }
  launch.onclick=async()=>{
    if(!view.id||view.paused||view.studying||view.checking)return;
    launch.disabled=true;hint.hidden=true;
    clearTimeout(view.timer);
    view.checking=true;
    const id=++cycle;
    try{
      const meta=await send('studyCheck');
      if(!alive(id))return;
      view.checking=false;
      grant=meta;
      view.studying=true;
      clearTimeout(view.timer);
      view.box.classList.add('pt-studying');
      view.image.removeAttribute('src');view.field.value='';
      panel.hidden=false;
      layout();
      $('ch-main').innerHTML=`
        <div class="ch-confirm">
          <h3>Разрешить ИИ изучить этот канал?</h3>
          <p>Канал ${esc(meta.peer)} · только в этой вкладке</p>
          <p>Агент прокрутит ленту от новых публикаций к старым. Telegram может отметить их прочитанными.</p>
          <p>Тексты, даты и подписи обрабатываются в памяти вашего сервера Mango. Внешние ИИ и общая история задач не используются. Комментарии и другие чаты остаются вне разбора.</p>
          <p>Для обзора Qwen получает статистику и примеры. Полный проход модели по всем собранным текстам можно запустить из отчёта.</p>
          ${choices}
          ${meta.supportsAttachments?`<label class="kb-check"><input type="checkbox" id="ch-auto-files">Автоматически разобрать вложения из этой ленты</label>
          <small>Только при первом проходе. До 6 уже загруженных файлов по 6 МиБ, всего до 16 МиБ. Защищённые материалы пропускаются. Обработка на сервере Mango, без сохранения на полку. Фрагменты войдут в отчёт.</small>`:''}
          <label>Хранить разбор при потере связи
            <select id="ch-pause"><option value="2">2 минуты</option><option value="15" selected>15 минут</option><option value="30">30 минут</option></select>
          </label>
          <div class="row"><button id="ch-allow" class="primary">Разрешить один раз</button>
          <button id="ch-cancel">Отмена</button></div>
          <small>Оставьте вкладку открытой. После выбранной паузы разовый доступ истечёт. Сохранённые карточки останутся на полке.</small>
        </div>`;
      $('ch-cancel').onclick=()=>leave();
      $('ch-allow').onclick=()=>{
        const prefs=options();
        prefs.attachments=!!$('ch-auto-files')?.checked;
        meta.pauseMinutes=Number($('ch-pause').value);
        clearTimeout(timer);
        $('ch-main').innerHTML=`<div class="ch-confirm"><h3 role="status" id="ch-progress">Проверяем канал…</h3>
        <progress aria-label="Чтение истории"></progress><p id="ch-range"></p>
        <p>${prefs.attachments?'Ищем загруженные вложения и читаем текст.':'Читаем только тексты и подписи.'} Оставьте вкладку активной.</p>
        <button id="ch-finish" disabled>Остановить и показать собранное</button>
        <small>Чтобы отозвать доступ и очистить временные данные, нажмите «Закрыть и очистить».</small></div>`;
        $('ch-finish').onclick=()=>{ ++cycle;view.generation++; clearTimeout(timer);$('ch-finish').disabled=true;update('studyFinish') };
        update('studyBegin',{...prefs,peer:meta.peer,title:meta.title,consent:true,pauseMinutes:meta.pauseMinutes});
      };
      $('ch-cancel').focus();
      timer=setTimeout(()=>leave('Время подтверждения истекло. Выберите канал заново.'),59000);
    }catch(e){
      view.checking=false;
      if(alive(id))recover(e,()=>launch.click());
    }
  };
  function reportShell(){
    $('ch-main').innerHTML=`
      <h3 id="ch-title"></h3><p id="ch-reason"></p>
      <div id="ch-stats"></div><small>Одна публикация может относиться к нескольким темам. Числа рассчитаны по ключевым словам.</small>
      <div class="row" style="flex-wrap:wrap"><button type="button" class="small primary" id="ch-save">Скачать отчёт TXT</button>
      <button class="small" id="ch-copy">Скопировать сводку</button></div>
      <small id="ch-saved" role="status">В файл войдут сводка и готовые части конспекта. Отправки в чат нет.</small>
      <section class="ch-box kb-insights">
        <h3>Знания канала</h3>
        <small id="ch-counts"></small>
        <details><summary id="ch-totals"></summary><div id="ch-links"></div></details>
        <div class="row"><button type="button" class="small primary" id="ch-store">Сохранить на полку</button>
          <small role="status" id="ch-store-label"></small></div>
        <div class="row"><button type="button" class="small" id="ch-follow">Следить за новыми</button>
          <button type="button" class="small" id="ch-refresh" hidden>Проверить сейчас</button></div>
        <small id="ch-watch-info" role="status"></small>
        <div class="row"><button type="button" class="small" id="ch-background">В фоне на 1 час</button>
          <button type="button" class="small primary" id="ch-minimize" hidden>Свернуть разбор</button>
          <small id="ch-bg-hint"></small></div>
      </section>
      <section class="ch-box" id="ch-automatic" hidden>
        <h3>Вложения из Telegram</h3>
        <p id="ch-file-count" role="status"></p><div id="ch-file-items"></div>
        <small>В отчёт входят первые 1 200 знаков каждого результата. Для звука и видео обрабатываются первые 2 минуты. Остальные файлы можно выбрать вручную ниже.</small>
      </section>
      <details class="ch-box" id="ch-material">
        <summary>Разобрать вложение или текст комментариев</summary>
        <p>Выберите файл, который вы сохранили сами. Mango обработает его на сервере без внешних моделей. Вложение и результат не добавляются в историю или на полку.</p>
        <small>MP4, MOV, WebM, OGG, OPUS, WAV, MP3, M4A до 24 МиБ · первые 2 минуты. Документы PDF, DOCX, XLSX, TXT, CSV, JSON, MD и изображения до 10 МиБ. Текст комментариев можно открыть из TXT.</small>
        <input type="file" id="ch-upload" aria-label="Вложение для разбора" accept=".mp4,.mov,.webm,.ogg,.oga,.opus,.wav,.mp3,.m4a,.txt,.md,.json,.csv,.pdf,.docx,.xlsx,.png,.jpg,.jpeg,.webp">
        <label class="kb-check"><input id="ch-local-summary" type="checkbox" checked>Составить конспект с локальной Qwen</label>
        <div class="row"><button type="button" class="small primary" id="ch-process" disabled>Разобрать файл</button>
        <button type="button" class="small" id="ch-material-txt" hidden>Скачать разбор TXT</button></div>
        <small id="ch-material-status" role="status"></small>
        <textarea id="ch-extracted" rows="8" readonly hidden aria-label="Разбор вложения"></textarea>
      </details>
      <section class="ch-box"><h3>Обзор · локальная Qwen</h3>
      <p id="ch-answer" role="status"></p><small id="ch-sources"></small>
      <div class="row"><input id="ch-question" aria-label="Задать вопрос о канале" maxlength="350" placeholder="О чём говорили в канале?">
      <button id="ch-ask" class="small primary">Спросить</button></div></section>
      <section class="ch-box"><h3>Подробный разбор</h3>
      <p>Qwen прочитает все собранные тексты по частям. Для большого канала это может занять много часов. Оставьте вкладку активной.</p>
      <div class="row"><button id="ch-deep" class="small">Прочитать все тексты в Qwen</button><span id="ch-detail"></span></div>
      <div id="ch-notes" hidden><p id="ch-note"></p><div class="row">
      <button id="ch-prev" class="small">Назад</button><small id="ch-num"></small><button id="ch-next" class="small">Далее</button>
      <button id="ch-last" class="small">К последней части</button></div></div></section>
      <section class="ch-box"><h3>Публикации</h3>
      <div class="row"><input id="ch-query" maxlength="100" aria-label="Поиск по публикациям" placeholder="Слово или номер"><button class="small" id="ch-find">Найти</button></div>
      <div id="ch-posts"></div><div class="row"><button class="small" id="ch-back">Назад</button>
      <small id="ch-page"></small><button class="small" id="ch-forward">Вперёд</button></div></section>
      <small>Проверяйте выводы модели по первоисточнику. Закрытие остановит отслеживание и очистит временные записи. Карточка на полке сохранится.</small>`;
    function attachmentLines(media){
      if(!media)return ['Медиа и комментарии не анализировались.'];
      return ['Вложения из Telegram · '+fileCount(media),...media.items.map(item=>
        '№ '+item.post+' · '+item.format+' · '+item.detail+'\n'+item.text+(item.truncated?'…':''))];
    }
    function summary(data){
      return [grant.title, data.phase==='bounded'?'Достигнуты обе границы ленты':'Частичный обзор',
        data.reason, 'Всего собрано — '+data.count+', с текстом — '+(data.count-data.empty),
        ...attachmentLines(data.attachments), ...data.topics.map(([k,n])=>k+' — '+n),
        sourceLines(data), 'Локальная Qwen · последний ответ', data.answer||'Нет готового ответа',
        'Подробный разбор · '+data.processed+' из '+(data.count-data.empty)].join('\n');
    }
    documentButtons11($('ch-save').parentElement,grant.title,async()=>{
      const snap=result;
      const parts=snap.notes>1?(await send('studyReport')).parts:snap.recent?[snap.recent]:[];
      return [summary(snap),...parts.map((n,i)=>'Часть '+(i+1)+' · № '+n.ids.join(', ')+'\n'+n.text)].join('\n\n');
    },fn=>releaseDocuments=fn);
    $('ch-store').onclick=()=>{
      if(!result.knowledge.id&&!confirm('Сохранить обзор, конспекты и ссылки на «Мою полку»? Они будут доступны другим окнам этого Mango, поиску ИИ по разрешению и резервному копированию.'))return;
      $('ch-store').disabled=true;
      update('studyShelf',{consent:true});
    };
    $('ch-follow').onclick=()=>{
      $('ch-follow').disabled=true;
      update('studyWatch',{enable:!result.watch.active});
    };
    const input=$('ch-upload'), process=$('ch-process'), output=$('ch-extracted'),
      download=$('ch-material-txt'), status=$('ch-material-status');
    input.onchange=()=>{
      process.disabled=!input.files.length;output.hidden=download.hidden=true;
      output.value='';status.textContent='';
    };
    download.onclick=()=>present(output.value,'Mango-material.txt',saveHint);
    process.onclick=async()=>{
      const file=input.files[0];
      if(!file)return;
      if(file.size>24*1024**2){status.textContent='Выберите файл до 24 МиБ.';return}
      process.disabled=input.disabled=true;
      status.textContent='Извлекаем данные на сервере Mango…';
      const form=new FormData();
      form.append('file',file);form.append('summarize',String($('ch-local-summary').checked));
      const controller=new AbortController();
      const timer=setTimeout(()=>controller.abort(),235000);
      try{
        const resp=await fetch('api/knowledge/material',{method:'POST',headers:{'X-Mango':'1'},body:form,signal:controller.signal,cache:'no-store'});
        const r=await resp.json().catch(()=>({}));
        if(!resp.ok||!r.text)throw Error(typeof r.detail==='string'?r.detail:'Сервер не вернул содержимое вложения.');
        if(!output.isConnected)return;
        status.textContent=r.detail;
        output.value=(r.summary?('Конспект Qwen'+(r.partial?' по фрагментам':'')+'\n'+r.summary+'\n\n'):'')+r.text;
        output.hidden=download.hidden=false;
      }catch(e){status.textContent=e.name==='AbortError'?'Время ожидания истекло. Попробуйте меньший файл.':e.message}
      finally{clearTimeout(timer);input.disabled=process.disabled=false}
    };
    $('ch-background').onclick=()=>{
      if(!confirm('Разрешить Mango в течение часа проверять только канал «'+grant.title+'» и обновлять «Мою полку» даже после закрытия страницы? Telegram может отметить публикации прочитанными.'))return;
      $('ch-background').disabled=true;
      update('studyBackground',{consent:true,enable:true});
    };
    $('ch-minimize').onclick=()=>{if(result?.watch.backgroundUntil)view.minimize()};
    $('ch-refresh').onclick=()=>{ $('ch-refresh').disabled=true;update('studyRefresh') };
    $('ch-copy').onclick=async()=>{
      const id=cycle, label=$('ch-saved'), text=summary(result);
      try{
        await navigator.clipboard.writeText(text);
        label.textContent='Сводка скопирована.';
      }catch{
        if(!alive(id))return;
        present(text,'Mango-summary.txt','Сводка для копирования.',false);
        $('ch-select').click();
      }
    };
    $('ch-save').onclick=async()=>{
      const id=cycle, snapshot=result, label=$('ch-saved');
      if(pendingSave){
        label.textContent='Конспекты ещё загружаются. Сводка доступна ниже.';
        if(!$('ch-file'))present(summary(snapshot),'Mango-summary.txt',saveHint,false);
        return;
      }
      const write=(data,parts)=>{
        const lines=[summary(data),...parts.map((n,i)=>'Часть '+(i+1)+' · № '+n.ids.join(', ')+'\n'+n.text)];
        label.textContent='Текст готов · частей конспекта '+parts.length+'.';
        present(lines.join('\n\n'),'Mango-report.txt',saveHint);
      };
      // The progress payload already contains the complete summary and the newest note.
      if(!snapshot.notes)return write(snapshot,[]);
      if(snapshot.notes===1&&snapshot.recent)return write(snapshot,[snapshot.recent]);
      pendingSave=id;
      label.textContent='Загружаем готовые части конспекта…';
      present(summary(snapshot),'Mango-summary.txt','Пока доступна сводка. Полный отчёт готовится.',false);
      let deadline;
      try{
        const limit=new Promise((_,reject)=>{
          deadline=setTimeout(()=>reject(Error('Истекло время ожидания конспектов.')),12000);
        });
        const data=await Promise.race([send('studyReport'),limit]);
        if(!alive(id))return;
        if(!Array.isArray(data.parts)||data.parts.length!==data.summary?.notes)throw Error('Получены не все части.');
        write(data.summary,data.parts);
      }catch(e){
        if(!alive(id))return;
        label.textContent=e.message+' Нажмите «Скачать отчёт TXT» для повторной попытки.';
        present(summary(snapshot),'Mango-summary.txt','Можно сохранить сводку без конспектов.',false);
      }finally{
        clearTimeout(deadline);
        if(pendingSave===id)pendingSave=0;
      }
    };
    $('ch-ask').onclick=()=>{
      const question=$('ch-question').value.trim();
      if(!question)return;
      $('ch-ask').disabled=true;
      update('studyAsk',{question});
    };
    $('ch-question').onkeydown=e=>{if(e.key==='Enter')$('ch-ask').click()};
    $('ch-deep').onclick=()=>{
      $('ch-deep').disabled=true;
      update(result.detail==='running'?'studyPause':'studyDeep');
    };
    $('ch-find').onclick=()=>{filter=$('ch-query').value.trim();posts(0)};
    $('ch-query').onkeydown=e=>{if(e.key==='Enter')$('ch-find').click()};
    $('ch-back').onclick=()=>posts(postPage-1);
    $('ch-forward').onclick=()=>posts(postPage+1);
    $('ch-prev').onclick=()=>note(currentNote()-1);
    $('ch-next').onclick=()=>note(currentNote()+1);
    $('ch-last').onclick=()=>{notePage=-1;displayNote(result.recent)};
  }
  async function posts(page){
    const id=cycle;
    try{
      const data=await send('studyPosts',{query:filter,offset:page*12});
      if(!alive(id))return;
      postPage=page;
      $('ch-posts').innerHTML=data.rows.map(r=>`<article><b>№ ${esc(r.id)} · ${esc(r.date||'Дата неизвестна')}</b>
        <p>${esc(r.text||'Нет текста или подписи')}${r.text.length===450?'…':''}</p></article>`).join('')||'<p>Совпадений нет.</p>';
      $('ch-page').textContent=data.total?`${page*12+1}–${page*12+data.rows.length} из ${data.total}`:'0 записей';
      $('ch-back').disabled=page<=0;
      $('ch-forward').disabled=(page+1)*12>=data.total;
    }catch(e){if(alive(id))recover(e,()=>{posts(page);next(1500)})}
  }
  const currentNote=()=>notePage<0?result.notes-1:notePage;
  function displayNote(data){
    if(data)$('ch-note').textContent='№ '+data.ids.join(', ')+'\n'+data.text;
    $('ch-num').textContent=`Часть ${currentNote()+1} из ${result.notes}`;
    $('ch-prev').disabled=currentNote()<=0;
    $('ch-next').disabled=currentNote()>=result.notes-1;
  }
  async function note(index){
    const id=cycle;
    if(index<0||index>=result.notes)return;
    try{
      const data=await send('studyNotes',{index});
      if(!alive(id))return;
      notePage=index;displayNote(data);
    }catch(e){if(alive(id))recover(e,()=>{note(index);next(1500)})}
  }
  function fileCount(media){
    const read=media.items.filter(row=>row.text).length;
    if(!media.pending&&!media.items.length&&!media.skipped)return 'Доступных загруженных файлов не найдено.';
    return 'Разобрано — '+read+' · в очереди — '+media.pending+' · пропущено — '+
      (media.skipped+media.items.length-read)+(media.limited?' · достигнут лимит':'');
  }
  function showAttachments(media){
    if(!media)return;
    $('ch-automatic').hidden=false;
    $('ch-file-count').textContent=fileCount(media);
    const list=$('ch-file-items');
    for(let index=list.childElementCount;index<media.items.length;index++){
      const item=media.items[index], box=document.createElement('details');
      const label=document.createElement('summary'), body=document.createElement('p');
      label.textContent='№ '+item.post+' · '+item.format+' · '+item.detail;
      body.textContent=item.text+(item.truncated?'…':'');
      body.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere';
      box.append(label,body);
      if(item.text){
        const button=document.createElement('button'), id=cycle;
        button.className='small';button.textContent='Скачать текст вложения';
        button.onclick=async()=>{
          button.disabled=true;
          try{
            const row=item.truncated?await send('studyAttachment',{index}):item;
            if(alive(id))present(row.text,'Telegram-'+item.post+'-'+(index+1)+'.txt',saveHint);
          }catch(e){if(alive(id))$('ch-file-count').textContent=e.message}
          finally{button.disabled=false}
        };
        box.append(button);
      }
      list.append(box);
    }
  }
  function paint(data){
    if(!result){
      reportShell();
    }
    if(!result||data.count!==result.count){
      $('ch-title').textContent=data.phase==='bounded'?'Достигнуты обе границы ленты':'Частичный обзор';
      $('ch-reason').textContent=data.reason+' Записей без текста или подписи — '+data.empty+(data.attachments?'. Вложения показаны отдельно. Комментарии не читались.':'. Медиа и комментарии не анализировались.');
      const stats=[['Публикации',data.count],['С текстом',data.count-data.empty],...data.topics];
      $('ch-stats').innerHTML=stats.map(([label,n])=>`<span>${esc(label)} <b>${n}</b></span>`).join('');
      posts(0);
    }
    result=data;
    insights(data);
    showAttachments(data.attachments);
    const deep=data.detail==='running', size=data.count-data.empty;
    $('ch-answer').textContent=data.answer||(data.thinking?'Qwen готовит ответ…':'Нет данных для обзора.');
    $('ch-sources').textContent='Обзор по статистике и примерам. Для вопроса выбираются фрагменты по совпадениям.'+(data.sources.length?' Записи № '+data.sources.join(', '):'');
    $('ch-ask').disabled=data.thinking||!size;
    $('ch-deep').textContent=deep?'Пауза':data.detail==='done'?'Все тексты прочитаны':data.detail?'Продолжить разбор':'Прочитать все тексты в Qwen';
    $('ch-deep').disabled=(!deep&&data.thinking)||!size||data.detail==='done';
    $('ch-detail').textContent=(data.detail==='error'?'Модель прервалась. ':data.detail==='paused'?'Пауза. ':'')+`Прочитано ${data.processed} из ${size}`;
    $('ch-notes').hidden=!data.notes;
    if(data.notes)displayNote(notePage<0?data.recent:null);
  }
  async function update(op,args={}){
    const id=cycle;
    clearTimeout(timer);
    if(interrupted || (document.hidden && (op==='studyStep'||op==='studyStatus')))return;
    try{
      const data=await send(op,args);
      if(!alive(id))return;
      if(['latest','history'].includes(data.phase)){
        $('ch-finish').disabled=false;
        $('ch-progress').textContent=data.waiting|| (data.phase==='latest'?'Ищем последние публикации…':`Собрано публикаций · ${data.count}`);
        $('ch-range').textContent=data.count?`От № ${data.first} до № ${data.last} · Без текста ${data.empty} · Пропущено ${data.skipped||0}`:'Дожидаемся загрузки ленты.';
        if(data.attachments)$('ch-range').textContent+=' · Вложений '+data.attachments.pending;
        next(850);
      }else{
        paint(data);
        next(data.watch.busy||data.attachments?.busy?900:data.thinking?1800:data.watch.active?15000:35000);
      }
    }catch(e){
      if(!alive(id))return;
      if(e.transport && !e.access && ['studyBegin','studyDeep','studyAsk','studyPause','studyShelf','studyWatch','studyRefresh','studyBackground'].includes(op)){
        // The response may have been lost after processing. Poll the state
        // instead of issuing the permission or model command a second time.
        return update(op==='studyBegin'?'studyStep':'studyStatus');
      }
      recover(e,()=>update(result?'studyStatus':op==='studyFinish'?'studyFinish':'studyStep'));
    }
  }
  return {clear:()=>dismiss(false),revoke:()=>dismiss(true),
    background:()=>result?!!result.watch?.backgroundUntil:!!grant?.reattaching,
    attach:meta=>{
      grant={...meta,reattaching:true};view.studying=true;
      launch.disabled=true;clearTimeout(view.timer);
      view.box.classList.add('pt-studying');
      panel.hidden=false;layout();
      $('ch-main').textContent='Восстанавливаем фоновый разбор…';
      update('studyStatus');
    },resume:()=>{
    if(!interrupted&&view.studying&&($('ch-progress')||result))next(100);
    else if(!interrupted&&view.studying&&grant?.reattaching&&!result)update('studyStatus');
  }};
}
