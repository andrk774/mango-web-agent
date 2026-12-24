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

