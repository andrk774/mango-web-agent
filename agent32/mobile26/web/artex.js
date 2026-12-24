'use strict';
// Audio can only select a menu item. Sending and accepting it are separate user actions.
const bridgeTools = (() => {
  const el = id => document.getElementById(id);
  const applications = [
    ['youtube','Открыть YouTube',/(?:you[\s-]*tube|ю[\s-]*т[ую]б)(?![\s-]*(?:music|м[ь]?юзик|музык))/],
    ['ytmusic','Открыть YouTube Music',/(?:you[\s-]*tube|ю[\s-]*т[ую]б)[\s-]*(?:music|м[ь]?юзик|музык)/],
    ['telegram','Открыть Telegram',/телеграм|telegram/],
    ['whatsapp','Открыть WhatsApp',/whats[\s-]*app|ва[тц]с?ап|вотсап/],
    ['photos','Открыть Google Фото',/(?:google|гугл)[\s-]*(?:photos|фото)/],
    ['maps','Открыть Google Карты',/(?:google|гугл)[\s-]*(?:maps|карт[ыау])|(?:^|\s)карты(?:$|[\s.,!])/],
    ['chrome','Открыть Chrome',/chrome|хром/],
    ['firefox','Открыть Firefox',/firefox|фа[йе]рфокс/],
    ['gmail','Открыть Gmail',/g[\s-]*mail|джи[\s-]*м[эе]йл/],
    ['spotify','Открыть Spotify',/spotify|спотиф[аэ]й/],
    ['vlc','Открыть VLC',/vlc|ви[\s-]*эл[\s-]*си/],
    ['playstore','Открыть Google Play',/(?:google|гугл)[\s-]*(?:play|плей)|плей[\s-]*маркет/]
  ];
  const actions = [
    ['calculator','Открыть калькулятор',/калькулятор|calculator/],
    ['calendar','Открыть календарь',/календар|calendar/],
    ['wifi','Открыть настройки Wi-Fi',/вай[\s‐‑-]*фай|wi[\s‐‑-]*fi/],
    ['bluetooth','Открыть настройки Bluetooth',/блюту[зс]|bluetooth/],
    ['display','Открыть настройки экрана',/экран|диспле|display|screen/],
    ['sound','Открыть настройки звука',/настройк[а-яё]* звука|^звук[.!?]?$|(?:открой|открыть) звук|sound settings/],
    ['louder','Медиа на шаг громче',/громче|прибав|увелич[а-яё]* (?:громк|звук)|louder|volume up/],
    ['quieter','Медиа на шаг тише',/тише|убав|уменьш[а-яё]* (?:громк|звук)|quieter|volume down/]
  ];
  const menu = el('actionCode'), speak = el('speak'), voice = el('voiceText');
  const shortcuts = el('launchShortcuts');
  const quick = shortcuts.querySelectorAll('button');
  let options = [], withApps = null;
  function configureMenu(enabled) {
    if (withApps===enabled) return;
    withApps = enabled;
    options = enabled ? applications.concat(actions) : actions;
    menu.replaceChildren(new Option('Выберите действие',''));
    const group = (name,items)=>{
      const g = document.createElement('optgroup');
      g.label = name;
      for (const [key,title] of items) g.append(new Option(title,key));
      menu.append(g);
    };
    if (enabled) group('Приложения', applications);
    group('Инструменты и настройки',actions);
    shortcuts.hidden = !enabled;
    hint = enabled ? 'Скажите «Открой YouTube». До 6 секунд звука обрабатывает Whisper в вашем Cloud.'
      : 'Скажите «Открой калькулятор». Для запуска других приложений обновите Bridge до 0.5.';
    cancelVoice();
  }
  let hint = '';

  let mic = null, pending = null, sending = false, available = false;
  let actionsOff = false, analysisOff = false, withdrawn = '';
  const label = code => options.find(([key]) => key===code)?.[1];
  function sync() {
    menu.disabled = !!mic || sending || !available;
    for (const button of quick) {
      button.disabled = menu.disabled;
      button.setAttribute('aria-pressed', String(button.dataset.app===menu.value));
    }
    el('suggest').disabled = menu.disabled || !label(menu.value);
    speak.disabled = !available || sending || (!!mic && mic.recorder?.state!=='recording');
    speak.classList.toggle('recording', !!mic);
    el('micLabel').textContent = mic ? (speak.disabled ? 'Ждите' : 'Стоп') : 'Голос';
    speak.title = mic ? 'Закончить запись' : 'Записать команду';
  }
  function release(job) {
    clearTimeout(job.timer);
    if (job.recorder?.state==='recording') job.recorder.stop();
    job.stream?.getTracks().forEach(track=>track.stop());
  }
  function cancelVoice() {
    const job = mic;
    mic = null;
    if (job) {
      job.abort.abort();
      release(job);
    }
    voice.textContent = hint;
    menu.value = '';
    sync();
  }
  function toWav(audio) {
    const samples = audio.getChannelData(0);
    if (audio.sampleRate!==16000 || !samples.length || samples.length>16000*8) throw Error();
    const size = samples.length*2;
    const buf = new DataView(new ArrayBuffer(44+size));
    function word(offset,s) { for (let i=0;i<s.length;i++) buf.setUint8(offset+i,s.charCodeAt(i)); }
    word(0,'RIFF'); buf.setUint32(4,36+size,true); word(8,'WAVEfmt ');
    buf.setUint32(16,16,true); buf.setUint16(20,1,true); buf.setUint16(22,1,true);
    buf.setUint32(24,16000,true); buf.setUint32(28,32000,true);
    buf.setUint16(32,2,true); buf.setUint16(34,16,true); word(36,'data');
    buf.setUint32(40,size,true);
    for (let i=0;i<samples.length;i++) buf.setInt16(44+i*2,32767*Math.max(-1,Math.min(1,samples[i])),true);
    return new Blob([buf],{type:'audio/wav'});
  }
  async function decode(job, chunks) {
    release(job);
    if (job!==mic) return;
    sync();
    voice.textContent = 'Распознаю команду…';
    try {
      const audio = await new OfflineAudioContext(1,1,16000).decodeAudioData(await new Blob(chunks).arrayBuffer());
      if (job!==mic) return;
      const data = new FormData();
      data.append('file', toWav(audio),'command.wav');
      job.timer = setTimeout(()=>job.abort.abort(),25000);
      const res = await fetch('/agent/api/speech',{method:'POST',headers:{'X-Mango':'1'},
        body:data,signal:job.abort.signal,redirect:'error',cache:'no-store'});
      if (!res.ok) throw Error();
      const text = String((await res.json()).text || '').trim().slice(0,180);
      if (job!==mic) return;
      const normalized = text.toLowerCase();
      const matches = options.filter(([, ,pattern])=>pattern.test(normalized));
      if (matches.length===1 && !/(^|\s)(не|нет|отмена|cancel|don't|do not)(\s|$)/.test(normalized)) {
        menu.value = matches[0][0];
        voice.textContent = '«'+text+'» · Проверьте выбор и нажмите «Предложить».';
      } else voice.textContent = (text ? '«'+text+'» · ' : '')+'Выберите одно действие или повторите запись.';
    } catch {
      if (job===mic) voice.textContent = 'Не удалось распознать речь. Выберите действие в списке.';
    } finally {
      clearTimeout(job.timer);
      if (job===mic) { mic=null; sync(); }
    }
  }
  speak.onclick = async () => {
    if (!available || sending) return;
    if (mic) { release(mic); sync(); return; }
    const job = mic = {abort:new AbortController()};
    menu.value = '';
    voice.textContent = 'Разрешите микрофон для одной команды.';
    sync();
    try {
      job.stream = await navigator.mediaDevices.getUserMedia({audio:true});
      if (job!==mic || !available || document.hidden) { release(job); return; }
      const rec = job.recorder = new MediaRecorder(job.stream);
      const chunks = [];
      rec.ondataavailable = e=>{ if (job===mic && e.data.size) chunks.push(e.data); };
      rec.onstop = ()=>decode(job,chunks);
      rec.onerror = ()=>{ if (job===mic) cancelVoice(); };
      rec.start();
      job.timer = setTimeout(()=>release(job),6000);
      voice.textContent = 'Говорите. Запись продлится до 6 секунд.';
      sync();
    } catch {
      release(job);
      if (job===mic) {
        mic=null;
        voice.textContent = 'Микрофон недоступен. Проверьте разрешение браузера или выберите действие вручную.';
        sync();
      }
    }
  };
  el('expandBtn').addEventListener('click',()=>{ if (mic) cancelVoice(); });
  document.addEventListener('visibilitychange',()=>{ if (document.hidden && mic) cancelVoice(); });
  for (const button of quick) button.onclick = () => {
    if (!withApps || menu.disabled) return;
    menu.value = button.dataset.app;
    voice.textContent = label(menu.value)+' · Нажмите «Предложить», затем проверьте запрос на телефоне.';
    sync();
  };
  menu.onchange = ()=>{ voice.textContent = hint; sync(); };
  el('suggest').onclick = async () => {
    if (!available || sending || mic || !label(menu.value)) return;
    sending = true;
    sync();
    try {
      await cloud('suggest',{action:menu.value});
      if (!ended) cancelVoice();
    } catch (err) { if (!ended) message(explain(err)); }
    finally { sending=false; sync(); }
  };
  function allowed(proposal,revoke) {
    if (actionsOff || !proposal || proposal.id===withdrawn || (revoke && proposal.actor==='ai')) return;
    return proposal;
  }
  function render(r) {
    const owner = role==='owner';
    actionsOff ||= !r.actions;
    analysisOff ||= !r.analysis;
    configureMenu(!!r.apps && !actionsOff);
    el('artex').hidden = actionsOff && analysisOff;
    el('requests').hidden = actionsOff;
    el('analysisBox').hidden = analysisOff;
    pending = allowed(r.proposal,revoked);
    if (role==='phone') {
      el('phoneTitle').textContent = pending ? 'Запрос на действие' : 'Экран в эфире';
      el('phoneHelp').textContent = pending ? label(pending.action)+' · Нажмите «Проверить» в уведомлении Mango.'
        : 'Оставьте Chrome открытым рядом с выбранным приложением.';
    }
    available = !actionsOff && owner && !pending && r.fresh===true;
    if (!available && (mic || menu.value)) cancelVoice();
    el('compose').hidden = !owner || !!pending;
    el('pending').hidden = !pending;
    el('pendingTitle').textContent = pending ? label(pending.action) : '';
    el('pendingInfo').textContent = pending ? (pending.actor==='ai'?'От ИИ':'С компьютера')+
      ' · '+pending.ttl+' с. Нажмите «Проверить» в уведомлении Mango на телефоне.' : '';
    el('outcome').textContent = pending || actionsOff ? '' :
      owner && !r.fresh ? 'Ждём свежий кадр…' : r.notice || 'Каждый запрос нужно подтвердить на телефоне.';
    const report = !analysisOff && owner && r.fresh && r.report;
    el('reportKind').textContent = analysisOff ? '' : !owner ? 'Результаты доступны на компьютере.' :
      !report ? 'Ждём распознавание…' : report.error || (report.kind+' · кадр '+report.version+
      (report.version!==r.version?' · обновляется':''));
    const text = report && !report.error ? report.text || 'Текст не найден' : '';
    if (el('report').textContent!==text) el('report').textContent=text;
    sync();
  }
  async function revokeOption(op) {
    if (ended) return;
    const id = pending?.id;
    if (op==='disableActions') { actionsOff=true; available=false; cancelVoice(); }
    if (op==='disableAnalysis') analysisOff=true;
    if (op==='cancelProposal') withdrawn=id;
    try {
      const result = await cloud(op,{id});
      if (!ended) rights(result);
    } catch { finish('Не удалось подтвердить отмену. Сеанс остановлен.'); }
  }
  el('offAnalysis').onclick = ()=>revokeOption('disableAnalysis');
  el('offActions').onclick = ()=>revokeOption('disableActions');
  el('withdraw').onclick = ()=>revokeOption('cancelProposal');
  function clear() {
    available=false;
    pending=null;
    cancelVoice();
    el('artex').hidden=true;
    for (const id of ['report','reportKind','outcome','voiceText','pendingTitle','pendingInfo']) el(id).textContent='';
  }
  return {render,clear,allowed};
})();
