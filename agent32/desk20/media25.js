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

