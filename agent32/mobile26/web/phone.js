'use strict';
if (['127.0.0.1','localhost','[::1]'].includes(location.hostname)) {
  const localDeck=document.getElementById('localDeck');
  if (localDeck) localDeck.hidden=false;
  if (!location.hash && !location.search) location.replace('/agent/control-deck/#screen');
}
const $ = id => document.getElementById(id);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const localURL = 'http://127.0.0.1:38371/step';
let token, key, role, invitation, ended = false, selection = 0;
let busy = false, presenting = false, revoked = false;
const modes = ['start','invite','confirm','pair','manualPanel','joining','relay','desktop','closed'];

function message(text = '') {
  $('message').textContent = text;
  $('message').hidden = !text;
}
let manual = false, screenLock, pendingLock = false;
const pad = n => String(n).padStart(2, '0');
function formatTime(seconds, elapsed=false) {
  if (seconds == null) return '';
  const hours = Math.floor(seconds/3600);
  return (hours || elapsed ? pad(hours) + ':' : '') + pad(Math.floor(seconds/60)%60) + ':' + pad(seconds%60);
}

function theme(dark) {
  document.documentElement.classList.toggle('dark',dark);
  $('theme').firstElementChild.firstElementChild.setAttribute('href',dark?'#sun':'#moon');
  $('theme').setAttribute('aria-label',dark?'Включить светлую тему':'Включить тёмную тему');
  document.querySelector('meta[name=theme-color]').content = dark ? '#112729' : '#ffffff';
}
let preference;
try { preference = localStorage.getItem('bridge.theme'); } catch {}
theme(preference ? preference === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches);
$('theme').onclick = () => {
  const dark = !document.documentElement.classList.contains('dark');
  theme(dark);
  try { localStorage.setItem('bridge.theme',dark ? 'dark' : 'light'); } catch {}
};
$('help').onclick = () => $('guide').showModal();
$('closeHelp').onclick = () => $('guide').close();
$('choose').onclick = () => $('file').click();

function exitLargeView() {
  if (document.fullscreenElement === $('stage')) document.exitFullscreen().catch(()=>{});
  $('stage').classList.remove('theater');
  syncExpand();
}
function syncExpand() {
  const large = !!document.fullscreenElement || $('stage').classList.contains('theater');
  $('expandBtn').setAttribute('aria-label',large ? 'Свернуть' : 'На весь экран');
  $('expandBtn').title = $('expandBtn').getAttribute('aria-label');
}
$('expandBtn').onclick = async () => {
  if (document.fullscreenElement || $('stage').classList.contains('theater')) return exitLargeView();
  try { await $('stage').requestFullscreen(); }
  catch { if (!ended) $('stage').classList.add('theater'); }
  syncExpand();
};
document.addEventListener('fullscreenchange',syncExpand);
window.addEventListener('keydown',e=>{if (e.key==='Escape' && $('stage').classList.contains('theater')) exitLargeView();});

function shouldStayAwake() {
  return !ended && role==='phone' && presenting && $('awake').checked && !document.hidden;
}
async function updateLock() {
  if (!shouldStayAwake()) {
    if (screenLock) screenLock.release().catch(()=>{});
    screenLock = null;
    return;
  }
  if (pendingLock || screenLock) return;
  pendingLock = true;
  try {
    const lock = await navigator.wakeLock.request('screen');
    if (!shouldStayAwake()) { await lock.release(); return; }
    screenLock=lock;
    lock.addEventListener('release',()=>{
      if (screenLock !== lock) return;
      screenLock=null;
      if (shouldStayAwake()) $('awake').checked=false;
    });
  } catch {
    $('awake').checked=false;
    if (!ended) message('Браузер не смог оставить экран включённым. Проверьте энергосбережение телефона.');
  } finally { pendingLock=false; }
}
$('awake').onchange = () => { message(); updateLock(); };
document.addEventListener('visibilitychange',updateLock);

function show(name, title, seconds, elapsed) {
  if (ended && name !== 'closed') return;
  if (document.body.dataset.mode !== name) {
    document.body.dataset.mode = name;
    for (const id of modes) $(id).hidden = id !== name;
    window.scrollTo(0,0);
  }
  const standby = name === 'start' || name === 'closed';
  $('apk').hidden = !standby;
  $('indicator').hidden = standby || name === 'pair' || name === 'manualPanel';
  $('stop').hidden = standby || name === 'pair';
  $('status').textContent = title;
  $('time').textContent = formatTime(presenting && manual ? elapsed : seconds, presenting && manual);
  $('time').title = presenting && manual ? 'Время в эфире' : 'Оставшееся время';
  document.body.classList.toggle('live',presenting);
  $('indicator').classList.toggle('on',presenting);
  $('tools').hidden = !presenting;
  $('stopLabel').textContent = presenting ? 'Остановить показ' : 'Отменить';
  $('awakeBox').hidden = !presenting || role !== 'phone' || !navigator.wakeLock;
}
async function cloud(op, data = {}) {
  const polling = presenting && (op==='status' || op==='poll');
  const send = () => fetch('exchange',{
    method:'POST', headers:{'Content-Type':'application/json','X-Mango':'1'},
    mode:'cors', redirect:'error', cache:'no-store',signal:AbortSignal.timeout(polling ? 4500 : 6500),
    body:JSON.stringify({op, token, ...data})
  });
  let response;
  try {
    response = await send();
    if (polling && [502,503,504].includes(response.status)) throw new TypeError();
  } catch (err) {
    // Retry only idempotent screen updates, inside the disconnect watchdog.
    if (!polling || ended || !(err instanceof TypeError || err.name==='TimeoutError')) throw err;
    await sleep(350);
    if (ended) throw err;
    response = await send();
  }
  if (response.status === 410) {
    token = null;
    throw new Error('Сеанс завершён. Для нового подключения создайте QR-код.');
  }
  const r = await response.json().catch(() => ({}));
  if (!response.ok || !r || (!r.state && !r.token && !r.ok)) {
    throw new Error(r.detail || 'Проверьте вход в личный Cloud на обоих устройствах.');
  }
  return r;
}
async function phone(body, close = false) {
  const res = await fetch(localURL,{
    method:'POST', headers:{'Content-Type':'application/json','X-Mango-Local':key},
    mode:'cors', credentials:'omit', redirect:'error', cache:'no-store',
    signal:AbortSignal.timeout(close ? 1000 : 4000),keepalive:close,
    body:JSON.stringify(body)
  });
  if (!res.ok) throw new Error('Локальное соединение недоступно.');
  return res.json();
}
function finish(reason = '') {
  if (ended) return;
  ended = true;
  bridgeTools.clear();
  helpTools.clear();
  exitLargeView();
  updateLock();
  if (token) fetch('exchange',{method:'POST',keepalive:true,redirect:'error',mode:'cors',
    headers:{'Content-Type':'application/json','X-Mango':'1'},
    body:JSON.stringify({op:'stop',token})}).catch(()=>{});
  if (key) phone({stop:true},true).catch(()=>{});
  key = token = invitation = null;
  $('file').value = '';
  presenting = false;
  for (const id of ['display','qr','preview','still']) $(id).removeAttribute('src');
  $('digits').textContent = $('code').value = '';
  $('launch').removeAttribute('href');
  message(reason);
  show('closed','Отключено');
}
function explain(error) {
  return error instanceof TypeError || error.name === 'TimeoutError'
    ? (key ? 'Связь прервана. Проверьте разрешение Chrome на локальную сеть.' : 'Проверьте подключение к Cloud.') : error.message;
}
function rights(r) {
  manual = r.manual === true;
  bridgeTools.render(r);
  helpTools.render(r);
  $('mode').textContent = r.actions ? 'Действия с подтверждением' : 'Только просмотр';
  $('duration').textContent = manual ? 'До ручной остановки' : 'До 10 минут';
  $('durationHint').textContent = manual ? 'Счётчик показывает время в эфире' : 'Счётчик показывает остаток времени';
  $('result').textContent = role==='owner' ? 'Управление на телефоне' : 'Управление остаётся у вас';
  $('aiState').textContent = !revoked && r.assistant ? 'Доступ ИИ включён' : 'Доступ ИИ выключен';
  $('revoke').hidden = revoked || !r.assistant;
}
function updateOwner(r) {
  if (ended) return;
  presenting = r.state === 'live';
  if (r.state === 'invite') return show('invite','Ожидаем телефон',r.seconds);
  $('qr').removeAttribute('src');
  if (r.state === 'joined') {
    $('progress').textContent = 'Телефон найден';
    $('localHint').textContent = 'Ожидаем подтверждения с телефона.';
    return show('joining','Сопряжение',r.seconds);
  }
  if (r.state === 'ready') {
    manual = r.manual === true;
    $('rights').textContent = manual ? 'Показ до ручной остановки. Дополнительные разрешения действуют только в этом сеансе.' : 'Только просмотр до 10 минут.';
    if (r.support) $('rights').textContent += ' На телефоне можно отдельно включить чат и метки.';
    $('analysisOption').hidden = !r.analysis;
    $('actionsOption').hidden = !r.actions;
    $('actionScope').textContent = r.apps
      ? 'Принимать запросы с ПК и от разрешённого ИИ на запуск приложений, открытие настроек и смену громкости. Подтверждаю на телефоне'
      : 'Предлагать действия с ПК и через разрешённого ИИ. Выполнение подтверждаю на телефоне';
    $('aiOption').hidden = !r.assistant;
    return show('confirm','Подтверждение',r.seconds);
  }
  if (!presenting) return finish();
  rights(r);
  show('desktop',r.support?.paused?'Пауза':'Подключено',r.seconds,r.elapsed);
  $('waiting').textContent = r.support?.paused?'Передача приостановлена на телефоне':'Ждём изображение…';
  const screen = $('display');
  if (r.support?.paused) {
    screen.removeAttribute('src');
    delete screen.dataset.version;
  }
  if (r.fresh && r.frame && screen.dataset.version !== String(r.version)) {
    screen.dataset.version = String(r.version);
    screen.src = 'data:image/jpeg;base64,' + r.frame;
  }
  const fresh = r.fresh && screen.dataset.version === String(r.version);
  screen.hidden = !fresh;
  $('waiting').hidden = fresh;
  $('expandBtn').hidden = !fresh;
}
async function controller() {
  while (!ended) {
    if (!busy) {
      const r = await cloud('status',{known:Number($('display').dataset.version)||undefined});
      if (!busy && !(presenting && r.state !== 'live')) updateOwner(r);
    }
    await sleep(presenting ? 480 : 800);
  }
}
$('new').onclick = () => connect(false);
$('newSupport').onclick = () => connect(true);
async function connect(support) {
  $('newSupport').disabled = $('new').disabled = true;
  message();
  try {
    const r = await cloud('new',{approved:true,support});
    if (support) $('inviteText').textContent = 'Удалённая помощь · Войдите на телефоне в свой аккаунт. После сопряжения можно включить чат и подсказки на снимках.';
    token = r.token;
    role = 'owner';
    $('qr').src = r.qr;
    show('invite','Ожидаем телефон',r.seconds);
    await controller();
  } catch (e) {
    if (role || token) finish(explain(e));
    else { message(explain(e)); $('newSupport').disabled = $('new').disabled = false; }
  }
};
async function ownerAction(op,data) {
  if (busy || ended) return;
  busy = true;
  message();
  try {
    const r = await cloud(op,data);
    if (r.state) updateOwner(r);
    if (op === 'accept') $('code').value = '';
  } catch (e) { message(explain(e)); }
  finally { busy = false; }
}
$('accept').onclick = () => {
  const code = $('code').value;
  if (!/^[0-9]{6}$/.test(code)) return message('Введите шесть цифр с экрана телефона.');
  ownerAction('accept',{approved:true,code,manual,assistant:$('ai').checked,
    analysis:$('allowAnalysis').checked,actions:$('allowActions').checked,apps:$('allowActions').checked});
};
$('code').onkeydown = e => { if (e.key==='Enter') $('accept').click(); };
$('stop').onclick = () => finish();
$('revoke').onclick = async () => {
  revoked = true;
  $('revoke').hidden = true;
  try {
    const result = await cloud('disableAssistant');
    if (!ended) rights(result);
  } catch { finish('Не удалось подтвердить отзыв прав. Сеанс остановлен.'); }
};
async function prepareImage(file) {
  if (!file || !['image/jpeg','image/png','image/webp'].includes(file.type) || file.size>15*1024*1024)
    throw new Error('Выберите JPEG, PNG или WebP размером до 15 МБ.');
  const image = await createImageBitmap(file);
  try {
    if (!image.width || !image.height || image.width*image.height>25000000)
      throw new Error('Слишком большое изображение. Обрежьте его до нужной части.');
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d',{alpha:false});
    for (const limit of [1540,1160,870,630]) {
      const scale = Math.min(1,limit/Math.max(image.width,image.height));
      canvas.width = Math.max(1,Math.round(image.width*scale));
      canvas.height = Math.max(1,Math.round(image.height*scale));
      ctx.fillStyle = 'white';
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(image,0,0,canvas.width,canvas.height);
      for (const quality of [.89,.73,.53]) {
        const jpeg = canvas.toDataURL('image/jpeg',quality);
        if (jpeg.startsWith('data:image/jpeg;base64,') && jpeg.length<184000) return jpeg;
      }
    }
    throw new Error('Снимок не удалось сжать. Выберите его фрагмент.');
  } finally { image.close(); }
}

$('manual').onclick = () => {
  role = 'manual';
  $('launch').removeAttribute('href');
  show('manualPanel','Выбор снимка');
};
$('file').onchange = async () => {
  const file = $('file').files[0];
  const seq = ++selection;
  $('sendPhoto').disabled = true;
  $('preview').removeAttribute('src');
  $('preview').hidden = true;
  $('shareAI').checked = false;
  message();
  if (!file) return;
  try {
    const image = await prepareImage(file);
    if (ended || seq!==selection) return;
    $('preview').src = image;
    $('preview').hidden = false;
    $('sendPhoto').disabled = false;
  } catch (e) {
    if (seq===selection && !ended) message(e instanceof DOMException ? 'Не удалось открыть снимок.' : e.message);
  }
};

async function shareStill() {
  if (ended || !invitation || $('sendPhoto').disabled || $('preview').hidden) return;
  const assistant = $('shareAI').checked;
  const photo = $('preview').src;
  const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6,'0');
  $('sendPhoto').disabled = true;
  $('file').disabled = true;
  $('shareAI').disabled = true;
  const joined = await cloud('join',{token:invitation,code});
  invitation = null;
  token = joined.token;
  if (ended) return;
  $('digits').textContent = joined.code;
  $('still').src = photo;
  $('still').hidden = false;
  $('preview').removeAttribute('src');
  $('file').value = '';
  $('phoneHelp').textContent = 'Пока снимок виден только вам. Введите код на своём ПК и подтвердите показ.';
  let sent = 0;
  while (!ended) {
    // Hold the local preview until the owner has entered the phone's code.
    const frame = presenting && Date.now()-sent>=2400 ? photo.split(',')[1] : undefined;
    const r = await cloud('poll',{ready:true,source:'still',control:false,assistant:assistant && !revoked,frame});
    if (ended || r.state==='closed') return finish();
    presenting = r.state==='live';
    if (presenting) {
      if (frame) sent = Date.now();
      $('digits').textContent = '';
      $('phoneTitle').textContent = sent ? 'Снимок показан' : 'Передаём снимок…';
      $('phoneHelp').textContent = 'Доступен только этот снимок. Нажмите «Остановить сеанс», чтобы завершить показ.';
      rights(r);
    }
    show('relay',presenting ? 'Снимок' : 'Подтверждение',r.seconds);
    await sleep(presenting && !sent ? 0 : 800);
  }
}
$('sendPhoto').onclick = () => shareStill().catch(e=>finish(explain(e)));


async function relay(invite, localKey) {
  role = 'phone';
  key = localKey;
  show('joining','Подключаем');
  let device;
  const deadline = Date.now()+40000;
  while (!ended && Date.now()<deadline) {
    try { device = await phone({live:false}); if (device.ready) break; }
    catch { $('progress').textContent = 'Проверьте разрешение Chrome на локальную сеть'; }
    await sleep(600);
  }
  if (ended) return;
  if (!device?.ready) return finish('Приложение не ответило. Проверьте уведомление Mango и разрешения Chrome.');
  const joined = await cloud('join',{token:invite,code:device.code});
  token = joined.token;
  if (ended) return;
  $('digits').textContent = joined.code;
  if (joined.support) $('phoneHelp').textContent = 'Запрошена удалённая помощь. После начала показа вы сможете отдельно включить чат и метки.';
  let response, lastImage;
  while (!ended) {
    const {ready,assistant,actions,apps,analysis,decision} = device;
    const frame = helpTools.transmitting(response) ? device.frame : undefined;
    if (!frame) lastImage = undefined;
    if (!ready) return finish();
    // A frame reference is valid only after the device confirms an unchanged image.
    const same = response?.manual && frame && frame === lastImage ? response.version : undefined;
    response = await cloud('poll',{ready,source:'screen',epoch:response?.support?.epoch,manual:device.manual===true,control:false,actions,apps,analysis,decision,
      assistant:assistant && !revoked,frame:same ? undefined : frame,same});
    if (frame) lastImage = frame;
    if (ended || response.state === 'closed') return finish();
    presenting = response.state === 'live';
    if (presenting) {
      $('digits').textContent = '';
      rights(response);
    }
    show('relay',response.support?.paused ? 'Пауза' : presenting ? 'Эфир' : 'Подтверждение',response.seconds,response.elapsed);
    await sleep(presenting ? 420 : 850);
    if (ended) return;
    const revoke = presenting && (revoked || !response.assistant);
    device = await phone({live:presenting,revoke,actions:response.actions,apps:response.apps,analysis:response.analysis,
      proposal:bridgeTools.allowed(response.proposal,revoke)});
  }
}
function openLink() {
  const hash = location.hash;
  if (!hash) return;
  if (ended) return location.reload();
  history.replaceState(null,'',location.pathname);
  if (role || ended) return;
  const pair = /^#pair=([A-Za-z0-9_-]{43})$/.exec(hash);
  const link = /^#relay=([A-Za-z0-9_-]{43})\.([A-Za-z0-9_-]{43})$/.exec(hash);
  if (pair) {
    invitation = pair[1];
    $('launch').href = 'intent://pair/'+pair[1]+'#Intent;scheme=mangobridge;package=app.mango.bridge;end';
    show('pair','Приглашение');
  } else if (link) {
    $('launch').removeAttribute('href');
    relay(link[1],link[2]).catch(e=>finish(explain(e)));
  } else finish('Приглашение не распознано.');
}
window.addEventListener('pagehide',()=>{if (token || key || invitation) finish();});
window.addEventListener('hashchange',openLink);
openLink();
