'use strict';
// This module is embedded only in the Windows executable.
const pcRemote=(()=>{
 let active='',destroy=()=>{},busy=false;
 const api=async(action,remote={},keepalive=false)=>{
  const res=await fetch('cmd',{method:'POST',keepalive,headers:{'Content-Type':'application/json','X-Mango-PC':'1',...action==='upload'?{'X-Mango-Transfer':'1'}:{}},body:JSON.stringify({action,remote})});
  if(!res.ok){const info=await res.json().catch(()=>({}));throw Error(info.error||'Не удалось выполнить запрос.')}
  return res.json();
 };
 const decode=s=>Uint8Array.from(atob(s||''),c=>c.charCodeAt(0));
 const encode=a=>{
  let text='';
  for(let i=0;i<a.length;i+=8192)text+=String.fromCharCode(...a.subarray(i,i+8192));
  return btoa(text);
 };
 const bytes=n=>n<1024?n+' Б':n<1048576?(n/1024).toFixed(1)+' КиБ':(n/1048576).toFixed(1)+' МиБ';
 const finish=()=>{
  const id=active;active='';destroy();destroy=()=>{};
  if(id)api('disconnect',{id},true).catch(()=>{});
 };
 window.addEventListener('pagehide',finish);
 function leave(){
  if(busy)return false;
  if(active&&!confirm('Закрыть соединение SSH и SFTP? Несохранённая работа в терминале может быть потеряна.'))return false;
  finish();return true;
 }
 function mount(view){
  view.insertAdjacentHTML('beforeend',`<div class="pcHead"><small>MANGO　/　СЕРВЕРЫ</small><h1>SSH и файлы</h1><p>Терминал и SFTP используют одно защищённое соединение с вашего ПК.</p></div>
  <article class="pcCard" id="srProfiles"><div class="pcRow"><h2>Подключение</h2><select id="srSites" aria-label="Сохранённые профили"></select></div>
  <form id="srFields" autocomplete="off"><div class="pcGrid">
  <label>Название профиля<input id="srLabel" maxlength="54" placeholder="Мой сервер"></label>
  <label>Адрес<input required id="srHost" maxlength="253" placeholder="server.example.org"></label>
  <label>Пользователь<input required id="srUser" maxlength="63" placeholder="Имя для входа"></label>
  <label>Порт<input required type="number" min="1" max="65535" id="srPort" value="22"></label></div>
  <div class="pcActions"><button type="submit" class="pcPrimary">Подключиться</button>
  <button type="button" id="srSave">Сохранить профиль</button><button type="button" id="srForget" hidden>Убрать профиль</button>
  <button type="button" id="srSystem">Системный SSH</button></div></form>
  <p>Первый вход или вход по паролю — через «Системный SSH». Сверьте отпечаток ключа с администратором. Для встроенного подключения нужен известный сервер и ключ в агенте OpenSSH. В профиль входят только название, адрес, порт и логин.</p></article>
  <div id="srStatus" role="status"></div>
  <article class="pcCard" id="srConnected" hidden>
   <div class="pcRow"><strong id="srPeer"></strong><button id="srQuit">Отключиться</button></div>
   <div class="pcActions"><button id="srTty">Терминал SSH</button><button id="srFiles">Файлы SFTP</button></div>
   <div id="srTerm" hidden></div>
   <div id="srBrowser">
    <form class="pcActions" id="srPath"><button type="button" id="srUp" aria-label="На уровень выше">↑</button><input id="srDir" aria-label="Каталог сервера" placeholder="Начальная папка"><button>Открыть</button><button type="button" id="srNew">Создать папку</button></form>
    <div class="pcGrid"><section><h3>На компьютере</h3><input id="srInput" aria-label="Локальные файлы" type="file" multiple><div class="pcFiles" id="srLocal"></div></section>
    <section><h3>На сервере</h3><input id="srFilter" type="search" aria-label="Поиск файлов" placeholder="Поиск в папке"><div class="pcFiles" id="srRemote"></div></section></div>
    <p id="srInfo"></p><p>Зелёная метка означает совпадение названия и размера. Содержимое может отличаться. До 24 МиБ на файл, без замены существующих файлов. Скачивание в папку загрузок браузера.</p>
   </div></article>`);
  const el=k=>view.querySelector('#sr'+k),msg=s=>el('Status').textContent=s;
  const on=(k,f)=>el(k).onclick=()=>task(f);
  async function task(f){
   if(busy){msg('Дождитесь конца операции.');return}
   busy=true;msg('');
   try{await f()}catch(err){msg(err.message)}finally{busy=false}
  }
  let sites=[],dir='',rows=[],hidden=0,loaded=false,term,observer,timer;
  const site=()=>({host:el('Host').value.trim(),user:el('User').value.trim(),port:Number(el('Port').value),label:el('Label').value.trim()});
  const describe=s=>s.user+'@'+s.host+' · '+s.port;
  const fill=()=>{
   const s=sites[el('Sites').selectedIndex-1];
   for(const k of ['Host','User','Port','Label'])el(k).value=s?s[k.toLowerCase()]:k==='Port'?22:'';
   el('Forget').hidden=!s;
  };
  function render(data,saved=false){
   sites=data.sites||[];el('Sites').replaceChildren(new Option('Новое подключение',''),...sites.map(s=>new Option((s.label?s.label+' · ':'')+describe(s))));
   el('Sites').selectedIndex=saved?1:0;fill();
  }
  api('sites').then(data=>{if(!el('Host').value&&!el('User').value)render(data)}).catch(err=>msg(err.message));
  el('Sites').onchange=fill;
  on('Save',async()=>{if(el('Fields').reportValidity()){render(await api('saveSite',{site:site()}),true);msg('Профиль сохранён на ПК.')}});
  on('Forget',async()=>{const s=sites[el('Sites').selectedIndex-1];if(s&&confirm('Убрать из списка '+describe(s)+'?'))render(await api('forgetSite',{site:s}))});
  on('System',async()=>{if(el('Fields').reportValidity())await api('systemSSH',{site:site()})});
  const call=(action,q={})=>api(action,{id:active,...q});
  function reset(){
   observer?.disconnect();clearTimeout(timer);term?.dispose();term=null;el('Term').replaceChildren();
   el('Input').value='';rows=[];dir='';loaded=false;el('Remote').replaceChildren();el('Local').replaceChildren();
   el('Connected').hidden=true;el('Profiles').hidden=false;
  }
  on('Quit',async()=>{if(confirm('Завершить сеанс?')){finish();msg('Соединение закрыто.')}});
  function poll(id){
   if(!active||active!==id)return;
   call('poll').then(r=>{
    if(active!==id)return;
    if(r.data)term?.write(decode(r.data));
    if(r.ended&&term&&!term.options.disableStdin){term.options.disableStdin=true;msg('Оболочка завершена. Для нового терминала подключитесь повторно.')}
    timer=setTimeout(()=>poll(id),!term||el('Term').hidden?4500:r.data?35:170);
   }).catch(()=>{if(active===id){finish();msg('Соединение закрыто. Подключитесь заново.')}});
  }
  function show(files){
   el('Term').hidden=files;el('Browser').hidden=!files;
   el('Tty').classList.toggle('pcPrimary',!files);el('Files').classList.toggle('pcPrimary',files);
  }
  async function shell(){
   show(false);
   if(term){term.focus();return}
   const node=el('Term'),size=()=>Math.min(200,Math.max(14,Math.floor((node.clientWidth-38)/8.5)));
   const tty=new Terminal({fontSize:13,fontFamily:'Consolas, monospace',cols:size(),rows:21,scrollback:1500,convertEol:false,theme:{background:'#111624'}});
   tty.open(node);
   const id=active;
   try{await call('shell',{rows:tty.rows,cols:tty.cols})}catch(e){tty.dispose();node.replaceChildren();throw e}
   if(id!==active){tty.dispose();return}
   term=tty;term.focus();
   let queue=Promise.resolve();
   tty.onData(text=>{
    const data=new TextEncoder().encode(text);
    if(data.length>65536){msg('Вставляйте текст объёмом до 64 КиБ.');return}
    queue=queue.then(()=>active===id&&api('input',{id,data:encode(data)})).catch(err=>msg(err.message));
   });
   observer=new ResizeObserver(()=>{
    if(active!==id||node.hidden||tty.cols===size())return;
    tty.resize(size(),tty.rows);
    call('resize',{rows:tty.rows,cols:tty.cols}).catch(e=>msg(e.message));
   });observer.observe(node);
   clearTimeout(timer);poll(id);
  }
  on('Tty',shell);
  function paint(){
   const local=Array.from(el('Input').files);
   const remote=rows.filter(f=>f.name.toLowerCase().includes(el('Filter').value.toLowerCase())).sort((a,b)=>Number(b.folder)-Number(a.folder)||a.name.localeCompare(b.name));
   const matched=new Map(local.map(f=>[f.name,f.size]));
   const listing=new Map(rows.map(f=>[f.name,f]));
   const draw=(node,files,left)=>{
    node.replaceChildren();
    for(const f of files){
     const entry=document.createElement('div'),name=document.createElement('span'),b=document.createElement('button');
     const other=listing.get(f.name),same=!f.folder&&matched.get(f.name)===other?.size&&matched.has(f.name);
     name.textContent=(f.folder?'▸ ':'')+f.name+(f.folder?'':' · '+bytes(f.size));
     if(same)name.className='pcMatch';
     b.type='button';b.textContent=left?other?'Уже есть':'Передать':f.folder?'Открыть':'Скачать';
     b.disabled=left&&(!loaded||!!other)||!f.folder&&f.size>24*1048576;
     b.onclick=()=>task(async()=>{
      if(left){
       if(!confirm('Передать '+f.name+' в '+dir+' на '+el('Peer').textContent+'?'))return;
       msg('Передача…');await call('upload',{dir,name:f.name,data:encode(new Uint8Array(await f.arrayBuffer()))});
       await browse(dir);msg('Файл передан.');
      }else if(f.folder)await browse((dir==='/'?'':dir)+'/'+f.name);
      else{
       msg('Скачивание…');const data=await call('download',{dir,name:f.name});
       const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([decode(data.data)],{type:'application/octet-stream'}));a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);msg('Файл передан браузеру.');
      }
     });
     entry.append(name,b);node.append(entry);
    }
    if(!files.length)node.textContent=left?'Выберите файлы для передачи.':'Список пуст.';
   };
   draw(el('Local'),local,true);draw(el('Remote'),remote,false);
   el('Info').textContent='В папке показано '+remote.length+' из '+rows.length+'. Пропущено объектов '+hidden+'.';
  }
  async function browse(next){
   msg('Чтение папки…');const id=active;
   try{
    const data=await call('ls',{dir:next});if(id!==active)return;
    dir=data.dir;rows=data.rows;hidden=data.hidden;loaded=true;el('Dir').value=dir;el('Filter').value='';paint();msg('');
   }catch(err){el('Dir').value=dir;throw err}
  }
  el('Dir').oninput=()=>{loaded=false;paint()};
  el('Input').onchange=paint;el('Filter').oninput=paint;
  el('Path').onsubmit=e=>{e.preventDefault();task(()=>browse(el('Dir').value))};
  on('Up',()=>browse(dir.slice(0,dir.lastIndexOf('/'))||'/'));
  on('New',async()=>{if(!loaded)throw Error('Сначала откройте папку.');const name=prompt('Имя новой папки');if(name){await call('mkdir',{dir,name});await browse(dir)}});
  on('Files',async()=>{show(true);await browse(dir)});
  el('Fields').onsubmit=e=>{
   e.preventDefault();
   task(async()=>{
    const s=site();msg('Подключение…');
    const data=await api('connect',{site:s});active=data.id;destroy=reset;
    el('Peer').textContent=describe(s);el('Profiles').hidden=true;el('Connected').hidden=false;msg('');
    show(true);poll(active);await browse('');
   });
  };
 }
 return {mount,leave};
})();

