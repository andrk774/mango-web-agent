function connectOBS({reportRecording,el,click,guard,esc,btn,options,single}){
 const allowed=location.protocol==='file:'||['localhost','127.0.0.1','[::1]'].includes(location.hostname);
 const pane=el('proPane');
 pane.innerHTML=`<div class="panel"><h2>Пульт OBS Studio · Windows x64</h2>
 <p>Для полных возможностей используйте комплект Mango Live Portable. Он запускает официальную OBS из папки. Приложение работает отдельным процессом, настройки хранятся рядом с ним.</p>
 <details ${allowed?'':'open'}><summary>Как подключить</summary><p>Распакуйте полный комплект в доступную для записи папку. Откройте Start-Portable.cmd. В OBS выберите «Сервис → Настройки сервера WebSocket», включите сервер и аутентификацию. Оставьте порт 4455. Используйте пароль из окна настроек только в локальной студии. Не открывайте доступ в брандмауэре для чужих сетей.</p><p>Драйвер виртуальной камеры в переносимой версии может отсутствовать. Потоки на внешние платформы требуют интернета и настройки в OBS. Для локальной записи ключи вещания не нужны.</p></details>
 ${allowed?'<div class="row" id="login"><input type="password" id="password" placeholder="Пароль OBS WebSocket" aria-label="Пароль OBS WebSocket" autocomplete="off" maxlength="256">'+btn('connect','Подключить','bright')+'</div>':'<p>Управление доступно из локального файла или локальной установки Mango. Облачная страница не подключается к устройствам.</p>'}
 <div class="row"><small class="grow">127.0.0.1 · 4455 · WebSocket 5</small><button id="disconnect" hidden>Отключить пульт</button></div>
 <div role="status" id="log"></div></div>
 <div id="desk" hidden>
 <div class="pgrid"><div class="panel"><div class="head">Программа<span class="grow"></span>${btn('photo','Обновить кадр')}</div><img id="shot" hidden alt="Последний запрошенный кадр из OBS"><div id="pg" class="row"></div><div id="pr" class="row"></div><div class="row">${btn('switch','Перейти')}${btn('mode','Режим студии')}</div><div class="row" id="fx"></div><div class="row"><input id="sceneName" class="grow" maxlength="60" placeholder="Новая сцена">${btn('create','Создать')}</div>
 <div class="head">Источники в программе</div><div id="layers"></div></div>
 <div class="panel"><div class="head">Управление<span class="grow"></span>${btn('sync','Обновить')}</div><p id="report"></p>
 <div class="row">${btn('record','Запись','rec')}${btn('hold','Пауза')}${btn('split','Разделить')}</div>
 <div class="row">${btn('cam','Виртуальная камера')}${btn('buffer','Буфер')}${btn('clip','Повтор')}</div>
 <div class="row">${btn('stream','Трансляция')}</div><p id="out"></p><div class="head">Аудиомикшер OBS</div><div id="inputs"></div>
 </div></div></div>`;
 let socket,ready=false,seq=0,timer,checkTimer,cur,version,reqs,studioMode=false;
 const pending=new Map(),state={};
 const log=s=>el('log').textContent=s;
 const failure=e=>log(e.message||'Ошибка связи с OBS.');
 const action=fn=>guard(async()=>{try{await fn()}catch(e){failure(e)}});
 function disconnect(){
  reportRecording(false);ready=false;clearInterval(timer);clearTimeout(checkTimer);
  if(socket){const s=socket;socket=null;s.close()}
  for(const p of pending.values()){clearTimeout(p.timeout);p.reject(Error('Пульт отключён.'))}
  pending.clear();el('shot').removeAttribute('src');el('shot').hidden=true;
  el('desk').hidden=el('disconnect').hidden=true;
  if(allowed){el('password').value='';el('login').hidden=false}
  log('Пульт отключён. Выполняемые в OBS действия продолжаются.')
 }
 if(!allowed)return {disconnect};
 const digest=async text=>btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)))));
 function request(requestType,requestData={}){
  if(!ready||!socket)return Promise.reject(Error('Подключите OBS.'));
  if(reqs&&!reqs.includes(requestType))return Promise.reject(Error(requestType+' не поддерживается этой версией OBS.'));
  return new Promise((resolve,reject)=>{
   const requestId=String(++seq);
   const timeout=setTimeout(()=>{pending.delete(requestId);reject(Error('OBS не ответила на '+requestType))},6500);
   pending.set(requestId,{resolve,reject,timeout,requestType});
   socket.send(JSON.stringify({op:6,d:{requestId,requestType,requestData}}))
  })
 }
 const optional=(method,data)=>request(method,data).catch(()=>null);
 function bind(id,fn){el(id).onclick=action(fn)}
 async function run(type,args){
  const r=await request(type,args);
  log('Команда принята · '+type);
  if(r.outputPath)el('out').textContent='Файл · '+r.outputPath;
  await update();
  if(type==='StartRecord'&&ready&&!state.record?.outputActive){
   const active=socket;
   await new Promise(resolve=>setTimeout(resolve,1200));
   if(socket!==active)return;
   await poll();
   if(!state.record?.outputActive)log('Запись не подтверждена. Проверьте путь к файлу и кодировщик в OBS.')
  }
 }
 function select(id,k,a,current,key,method){
  el(id).innerHTML='<select aria-label="'+k+'">'+options(Object.fromEntries(a.map(v=>[v[key],v[key]])),current)+'</select>';
  el(id).firstChild.onchange=action(()=>run(method,{[key]:el(id).firstChild.value}))
 }
 async function poll(){
  const active=socket;
  const [record,stream,buffer,cam,stats]=await Promise.all(['GetRecordStatus','GetStreamStatus','GetReplayBufferStatus','GetVirtualCamStatus','GetStats'].map(n=>optional(n)));
  if(!ready||socket!==active)return;
  Object.assign(state,{record,stream,buffer,cam});
  reportRecording(!!record?.outputActive&&!record.outputPaused);
  const status=(id,v,a,b)=>{el(id).disabled=!v;el(id).textContent=v?.outputActive?a:b};
  status('record',record,'■ Стоп','● Записать');
  status('stream',stream,'Остановить эфир','Начать эфир');
  status('buffer',buffer,'Отключить буфер','Включить буфер');
  status('cam',cam,'Остановить камеру','Виртуальная камера');
  el('hold').disabled=el('split').disabled=!record?.outputActive;
  el('hold').textContent=record?.outputPaused?'Продолжить':'Пауза';el('clip').disabled=!buffer?.outputActive;
  el('report').textContent='OBS '+version+(record?.outputActive?' · Запись '+record.outputTimecode:'')+(stream?.outputActive?' · Эфир '+stream.outputTimecode:'')+(stats?' · '+Math.round(stats.activeFps)+' кадр/с · ЦП '+Math.round(stats.cpuUsage)+'% · пропущено '+stats.outputSkippedFrames:'')
 }
 async function update(){
  const active=socket;
  const [s,sm,fx,inputs]=await Promise.all([request('GetSceneList'),optional('GetStudioModeEnabled'),optional('GetSceneTransitionList'),optional('GetInputList'),poll()]);
  if(!ready||socket!==active)return;
  studioMode=!!sm?.studioModeEnabled;
  if(cur!==s.currentProgramSceneName)el('shot').hidden=true;
  cur=s.currentProgramSceneName;
  select('pg','Программа',s.scenes,cur,'sceneName','SetCurrentProgramScene');
  el('mode').setAttribute('aria-pressed',studioMode);
  el('pr').hidden=el('switch').hidden=!studioMode;
  if(studioMode)select('pr','Предпросмотр',s.scenes,s.currentPreviewSceneName,'sceneName','SetCurrentPreviewScene');
  if(fx)select('fx','Переход',fx.transitions,fx.currentSceneTransitionName,'transitionName','SetCurrentSceneTransition');
  const sceneName=cur,items=await optional('GetSceneItemList',{sceneName});
  if(!ready||socket!==active||cur!==sceneName)return;
  const layers=el('layers');layers.replaceChildren();
  for(const l of items?.sceneItems||[]){
   const row=document.createElement('div');row.className='row';
   row.innerHTML='<b class="grow">'+esc(l.sourceName)+'</b><button>'+(l.sceneItemEnabled?'Скрыть':'Показать')+'</button>';
   row.lastChild.onclick=action(()=>run('SetSceneItemEnabled',{sceneName,sceneItemId:l.sceneItemId,sceneItemEnabled:!l.sceneItemEnabled}));layers.append(row)
  }
  const mix=el('inputs');mix.replaceChildren();
  for(const {inputName} of inputs?.inputs||[]){
   const [vol,mute]=await Promise.all([optional('GetInputVolume',{inputName}),optional('GetInputMute',{inputName})]);
   if(!ready||socket!==active)return;
   if(!vol||!mute)continue;
   const row=document.createElement('div');row.className='row';
   row.innerHTML=`<b class="grow">${esc(inputName)}</b><input type="range" style="width:34%" aria-label="Громкость OBS" max="150" value="${Math.round(vol.inputVolumeMul*100)}"><button>${mute.inputMuted?'Вкл.':'Выкл.'}</button>`;
   row.lastChild.onclick=action(()=>run('SetInputMute',{inputName,inputMuted:!mute.inputMuted}));
   row.querySelector('input').onchange=action(()=>request('SetInputVolume',{inputName,inputVolumeMul:row.querySelector('input').value/100}));mix.append(row)
  }
 }
 function connect(){
  let pass=el('password').value;
  if(!pass)throw Error('Введите пароль из настроек локальной OBS.');
  if(!window.crypto?.subtle)throw Error('Откройте локальную студию в защищённом контексте.');
  disconnect();el('login').hidden=true;el('disconnect').hidden=false;log('Подключение к локальной OBS…');
  reqs=null;cur=null;el('out').textContent='';
  let ws;
  try{ws=socket=new WebSocket('ws://127.0.0.1:4455')}catch(e){disconnect();throw e}
  ws.onclose=e=>{if(socket===ws){disconnect();log(e.code===4009?'Пароль не принят.':'Нет соединения. Откройте OBS Portable и проверьте порт 4455.')}};
  checkTimer=setTimeout(()=>{if(!ready&&socket===ws){disconnect();log('OBS не ответила на подключение.')}},9000);
  ws.onmessage=async e=>{
   if(socket!==ws)return;
   try{
    const {op,d}=JSON.parse(e.data);
    if(op===0&&!ready&&pass){
     if(!d.authentication)throw Error('Включите аутентификацию сервера в OBS.');
     const secret=await digest(pass+d.authentication.salt);pass='';
     const authentication=await digest(secret+d.authentication.challenge);
     if(socket===ws)ws.send(JSON.stringify({op:1,d:{rpcVersion:1,eventSubscriptions:0,authentication}}))
    }else if(op===2&&!ready){
     ready=true;clearTimeout(checkTimer);const v=await request('GetVersion');
     if(socket!==ws)return;
     reqs=v.availableRequests;version=v.obsVersion;
     await update();if(socket!==ws)return;
     el('desk').hidden=false;log('Подключено к OBS Studio '+version);
     let running=false;
     timer=setInterval(async()=>{if(running)return;running=true;try{await poll()}finally{running=false}},2500)
    }else if(op===7&&ready){
     const p=pending.get(d.requestId);if(!p||p.requestType!==d.requestType)return;
     clearTimeout(p.timeout);pending.delete(d.requestId);
     if(d.requestStatus.result)p.resolve(d.responseData||{});
     else p.reject(Error(d.requestType+' · '+(d.requestStatus.comment||'Недоступно в текущей конфигурации OBS.')))
    }
   }catch(err){if(socket===ws){disconnect();failure(err)}}
  }
 }
 bind('connect',connect);bind('disconnect',disconnect);bind('sync',update);
 bind('record',()=>run(state.record.outputActive?'StopRecord':'StartRecord'));
 bind('hold',()=>run(state.record.outputPaused?'ResumeRecord':'PauseRecord'));
 bind('split',()=>run('SplitRecordFile'));
 bind('buffer',()=>run(state.buffer.outputActive?'StopReplayBuffer':'StartReplayBuffer'));
 bind('clip',()=>run('SaveReplayBuffer'));
 bind('cam',()=>run(state.cam.outputActive?'StopVirtualCam':'StartVirtualCam'));
 bind('stream',()=>{
  const live=state.stream.outputActive;
  if(confirm(live?'Завершить текущую трансляцию?':'Начать настоящую трансляцию на платформу из настроек OBS? Зрители увидят программу и услышат звук.'))return run(live?'StopStream':'StartStream')
 });
 bind('switch',()=>run('TriggerStudioModeTransition'));
 bind('mode',()=>run('SetStudioModeEnabled',{studioModeEnabled:!studioMode}));
 bind('create',async()=>{const sceneName=el('sceneName').value.trim();if(sceneName){await run('CreateScene',{sceneName});el('sceneName').value=''}});
 bind('photo',async()=>{
  const {imageData}=await request('GetSourceScreenshot',{sourceName:cur,imageFormat:'jpg',imageWidth:800,imageCompressionQuality:80});
  if(!/^data:image\/(jpeg|jpg|png);base64,/.test(imageData))throw Error('Не удалось получить кадр.');
  el('shot').src=imageData;el('shot').hidden=false
 });
 return {disconnect}
}
