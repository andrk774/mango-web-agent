'use strict';
const el=id=>document.getElementById(id);
let mode='pair', view, lan, pc, selected=0, ticket=null, busy=false, serial=0;
const labels={
 media:'Плеер',volume:'Громкость',microphone:'Микрофон',clock:'Часы',stat:'Датчик',pagebuttons:'Панели',trackpad:'Тачпад',numpad:'Цифры',shortcuts:'Быстрые действия',desktops:'Рабочие столы','system-keys':'Клавиши','audio-mixer':'Микшер','audio-outputs':'Выходы','media-remote':'Управление',presentation:'Слайды','meeting-timer':'Таймер',note:'Заметки',processes:'Процессы',chart:'График'};
const descriptions={
 home:'Переключайте треки и регулируйте звук на компьютере.',
 touch:'Двигайте курсор, прокручивайте страницы и вводите цифры.',
 work:'Открывайте программы и переключайтесь между рабочими столами.',
 audio:'Настраивайте уровень звука приложений и выбирайте аудиовыход.',
 talk:'Листайте слайды, следите за временем и держите план перед глазами.',
 stats:'Следите за загрузкой процессора, памятью и запущенными процессами.'};
const icons={
 default:'M3 3h7v7H3z M14 3h7v7h-7z M14 14h7v7h-7z M3 14h7v7H3z',
 media:'M8 5v14l11-7z', previous:'M19 5v14L8 12z M5 5v14',next:'M5 5v14l11-7z M19 5v14',
 volume:'M3 9h4l5-5v16l-5-5H3z M16 8q4 4 0 8 M19 5q7 7 0 14',
 microphone:'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0z M5 10v2a7 7 0 0 0 14 0v-2 M12 19v3',
 clock:'M12 2a10 10 0 1 0 .01 0 M12 6v6l4 2',
 trackpad:'M4 3h16q2 0 2 2v14q0 2-2 2H4q-2 0-2-2V5q0-2 2-2 M2 15h20 M12 15v6 M8 8l6 3-3 1z',
 desktops:'M3 4h18v13H3z M12 17v4 M7 21h10',
 'audio-mixer':'M5 3v8m0 5v5M12 3v3m0 5v10M19 3v10m0 5v3 M3 11h4v5H3z M10 6h4v5h-4z M17 13h4v5h-4z',
 presentation:'M2 3h20M4 3v13h16V3 M12 16v5m-4 1 4-4 4 4 M7 12l3-3 3 2 4-4',
 note:'M5 3h14v12l-6 6H5z M13 21v-6h6 M8 8h8 M8 11h5',
 chart:'M2 13h5l3-9 4 16 3-10 2 3h3',processes:'M4 19v-6M10 19V6m6 13V9m5 10V3'};
const icon=key=>{
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 for(const [k,v] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linejoin':'round','stroke-linecap':'round','aria-hidden':'true'}))svg.setAttribute(k,v);
 const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',icons[key]||icons.default);svg.append(path);return svg;
};
icons.stat=icons.chart;icons['meeting-timer']=icons.clock;icons['audio-outputs']=icons.volume;icons['media-remote']=icons.media;
function showPage(n){
 const pages=view.pages;
 selected=pages.length ? (n+pages.length)%pages.length : 0;
 el('pages').replaceChildren();
 pages.forEach((p,i)=>{
   const b=document.createElement('button'),text=document.createElement('b'),sub=document.createElement('span');
   b.setAttribute('aria-pressed',i===selected);b.onclick=()=>showPage(i);
   text.textContent=p.title||p.id;sub.textContent='Элементов · '+(p.widgets||[]).length;
   text.append(sub);b.append(icon(p.widgets?.[0]?.type),text);el('pages').append(b);
 });
 const page=pages[selected];
 el('counter').textContent=page?('МАКЕТ  /  '+(selected+1)+' ИЗ '+pages.length):'МАКЕТ';
 el('panelTitle').textContent=page?.title||page?.id||'Нет панелей';
 el('description').textContent=descriptions[page?.id.replace(/^mango-/,'')]||'Состав панели можно изменить в редакторе.';
 el('layout').replaceChildren();
 const list=page?.widgets||[], rows=Math.max(6,...list.map(w=>w.y+w.h));
 el('layout').style.gridTemplateRows='repeat('+rows+',minmax(0,1fr))';
 for(const w of list){
  const tile=document.createElement('div'), label=document.createElement('span');
  tile.className='tile';tile.style.gridArea=[w.y+1,w.x+1,'span '+w.h,'span '+w.w].join(' / ');
  tile.title=label.textContent=(w.type==='stat'&&({cpu:'Процессор',ram:'Память',gpu:'Видеокарта'})[w.metric])||labels[w.type]||w.type;
  if(w.type==='media'){
    const m=document.createElement('div');m.className='media';m.append(icon('previous'),icon('media'),icon('next'));tile.append(m);
  }else tile.append(icon(w.type));
  if(w.w>=2&&w.h>=2)tile.append(label);
  if(w.type==='volume')tile.append(document.createElement('i'));
  el('layout').append(tile);
 }
 el('next').disabled=el('prev').disabled=pages.length<2;
 el('send').disabled=!pc?.connected||!page;
}
async function request(url,post=false,extra={}){
 const r=await fetch('/api/'+url,{method:post?'POST':'GET',cache:'no-store',headers:extra,signal:AbortSignal.timeout(4500)});
 if(!r.ok)throw Error(r.status===409?'Настройки изменились. Повторите действие.':'Ошибка подключения к Mango ('+r.status+').');
 const s=await r.text();return s?JSON.parse(s):null;
}
function error(s=''){el('message').textContent=s;el('message').hidden=!s}
function status(s){el('status').textContent=s}
function render(){
 el('machine').textContent=view.machine;
 el('next').disabled=el('prev').disabled=view.pages.length<2;
 el('online').textContent=pc.connected?'Телефон на связи · '+(pc.via||'USB'):'Телефон не подключён';
 el('online').classList.toggle('on',pc.connected);
 el('lan').textContent=lan.active&&lan.configured?'Wi-Fi включён':'Wi-Fi выключен';
 el('lan').classList.toggle('on',lan.active&&lan.configured);
 el('network').textContent=lan.active?'Адреса ПК · '+lan.hosts.join(', ')+' · порт '+lan.port:'Доступ по Wi-Fi закрыт.';
 el('options').hidden=false;el('wifiOff').hidden=!lan.configured;
 el('browserOff').hidden=!view.browser;
 el('external').textContent=view.external?'Отключить интеграции':'Разрешить интеграции';
 el('privacy').textContent=(view.runningExternal?'Разрешены':'Отключены')+' погода, мониторинг квот ИИ, GitHub, Steam, Discord, Slack и Trello. Другие источники данных настраиваются в редакторе.';
 el('send').disabled=!pc.connected||!view.pages.length;
 el('guide').hidden=!!ticket;el('qrBox').hidden=!ticket;
 const btn=el('connect');btn.hidden=!!ticket;btn.disabled=busy;
 if(ticket)return;
 if(lan.portProblem&&mode!=='usb')status('Порт Wi-Fi недоступен. Измените его в настройках сети.');
 const help={
 pair:[['Установите APK','Перенесите Mango-Control-Deck.apk из архива на Android. Root и USB-отладка не требуются.'],['Подключитесь к одной сети','ПК может быть подключён к роутеру кабелем. Используйте доверенную домашнюю сеть.'],['Сканируйте код','Откройте Mango на телефоне и нажмите «Сканировать QR». Сверьте код перед подтверждением.']],
 browsers:[['Без установки приложения','Откройте панель в браузере телефона по домашней сети. Часть функций доступна только в приложении.'],['Проверьте подключение','У ПК собственный сертификат. Сверьте код с экраном ПК до ввода пароля.'],['Подтвердите вход','QR содержит адрес панели. Одноразовый пароль вводится отдельно.']],
 usb:[['Соедините устройства','Подключите Android кабелем с передачей данных.'],['Проверьте ADB',pc.adb?'ADB найден на ПК.':'Нужны Android SDK Platform Tools на ПК. Укажите путь к adb в настройках.'],['Подтвердите доверие','Включите отладку по USB только для своего ПК. Проверьте запрос на телефоне и разрешите устройство в редакторе.']]
 };
 const ol=document.createElement('ol');
 for(const [a,b] of help[mode]){const li=document.createElement('li'),strong=document.createElement('strong'),p=document.createElement('p');strong.textContent=a;p.textContent=b;li.append(strong,p);ol.append(li)}
 el('guide').replaceChildren(ol);
 btn.textContent=mode==='usb'?'Настроить USB ↗':lan.portProblem?'Настроить порт ↗':lan.restartNeeded?'Перезапустить Mango':!lan.active?'Включить Wi-Fi в Mango':mode==='browsers'&&!view.browser?'Разрешить доступ из браузера':'Показать QR-код';
}
async function poll(force=false){
 if(busy&&!force)return;
 const seq=++serial;
 const [v,l,p]=await Promise.all(['mango','lan','info'].map(url=>request(url)));
 if(seq!==serial)return;
 const redraw=!view||view.version!==v.version, update=redraw||JSON.stringify(lan)!==JSON.stringify(l)||pc?.connected!==p.connected||pc?.adb!==p.adb||pc?.via!==p.via;
 view=v;lan=l;pc=p;
 if(redraw)showPage(selected);
 if(ticket&&(!lan.active||!lan.configured||(ticket.kind==='browsers'&&!v.browser)))clearQR();
 if(force||update)render();
 if(ticket){
   const now=ticket, state=await request(now.kind==='pair'?'pair/status':'browsers');
   if(now===ticket&&state.claims>now.claims){clearQR();status('Запрос принят. Откройте панель на телефоне.')}
 }
}
async function run(fn){
 if(busy)return;
 busy=true;++serial;el('connect').disabled=true;
 error();status('');
 try{await fn()}catch(e){error(e.message)}
 finally{busy=false;if(view)render()}
}
function confirmAction(title,body,label){
 const box=el('ask');el('askTitle').textContent=title;el('askText').textContent=body;el('yes').textContent=label;
 return new Promise(resolve=>{box.returnValue='';box.onclose=()=>resolve(box.returnValue==='yes');box.showModal()});
}
async function change(action){
 await request('mango/'+action,true,{'X-Mango-Deck':'1','X-Config-Version':view.version});
 await poll(true);
}
function clearQR(){
 ticket=null;el('qr').removeAttribute('src');el('check').textContent='';el('match').textContent='';el('countdown').textContent='';render()
}
async function cancel(){
 if(!ticket)return;
 const old=ticket;
 await request(old.kind+'/cancel?attempt='+old.attempt,true);
 clearQR()
}
async function pair(){
 if(!lan.hosts.length&&mode==='pair')throw Error('Адрес для подключения не найден. Включите сеть на ПК и обновите страницу.');
 const t=await request(mode+'/start',true);
 if(!t?.enabled||!t.qr)throw Error('Сеть не готова. Проверьте адрес и настройки Wi-Fi.');
 ticket={...t,kind:mode};
 el('qr').src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(t.qr);
 el('scan').textContent=mode==='pair'?'Сканируйте в приложении Mango Control Deck':'Откройте '+t.urls[0];
 el('check').textContent=mode==='pair'?t.check:t.code;
 el('match').textContent=mode==='pair'?'Сверьте код с телефоном и подтвердите вход.':'Пароль для входа. Код ПК для сверки — '+t.check;
 el('copy').hidden=mode!=='pair';
 timer();render();
}
function timer(){
 if(!ticket)return;
 const secs=Math.max(0,Math.ceil((ticket.expiresAt-Date.now())/1000));
 if(!secs){clearQR();status('Код истёк. Создайте новый.');return}
 el('countdown').textContent='Код действует ещё '+Math.floor(secs/60)+':'+String(secs%60).padStart(2,'0');
}
async function restart(reopen=false){
 await cancel();
 status('Перезапускаю локальный агент…');
 try{await request('restart',true)}catch{}
 for(let i=0;i<25;i++){
  await new Promise(r=>setTimeout(r,850));
  try{await poll(true)}catch{continue}
  if(lan.restartNeeded||view.runningExternal!==view.external)continue;
  status('Настройки применены.');
  if(reopen&&lan.active&&(mode==='pair'||view.browser))await pair();
  return
 }
 throw Error('Не удалось дождаться запуска. Откройте Mango снова с компьютера.');
}
el('connect').onclick=()=>run(async()=>{
 if(mode==='usb'||lan.portProblem){location.href=mode==='usb'?'/#s/system/conn':'/#s/system/wifi';return}
 if(lan.restartNeeded){await restart(true);return}
 if(!lan.active){
  if(!await confirmAction('Включить Wi-Fi в Mango?','Mango перезапустится и откроет порт HTTPS '+lan.port+' для устройств в сети. Привязанный телефон сможет управлять мышью, звуком и быстрыми действиями. В брандмауэре разрешите только частную сеть.','Включить'))return;
  await change('enable');await restart(true);return;
 }
 if(mode==='browsers'&&!view.browser){
  if(!await confirmAction('Включить веб-панель?','Браузер сохранит свой ключ после ввода одноразового кода. Доступ можно отозвать в настройках сети.','Разрешить'))return;
  await change('browser-on')
 }
 await pair()
});
el('cancel').onclick=()=>run(cancel);
el('copy').onclick=()=>run(async()=>{
 if(!ticket?.link)return;
 await navigator.clipboard.writeText(ticket.link);status('Ссылка скопирована. Передавайте её только на свой телефон.')
});
for(const b of document.querySelectorAll('[data-mode]'))b.onclick=()=>run(async()=>{
 if(mode===b.dataset.mode)return;
 await cancel();mode=b.dataset.mode;
 document.querySelectorAll('[data-mode]').forEach(tab=>tab.setAttribute('aria-selected',String(tab===b)))
});
el('prev').onclick=()=>view&&showPage(selected-1);
el('next').onclick=()=>view&&showPage(selected+1);
el('send').onclick=()=>run(async()=>{
 const page=view.pages[selected];if(!page||!pc.connected)return;
 await request('goto/'+encodeURIComponent(page.id),true);status('Команда отправлена. Панель «'+page.title+'».')
});
el('wifiOff').onclick=()=>run(async()=>{
 if(await confirmAction('Отключить Wi-Fi в Mango?','Все сетевые подключения прервутся. После повторного включения сохранённые ключи останутся действительны.','Отключить')){
  await cancel();await change('disable');await restart()
 }
});
el('rotate').onclick=()=>run(async()=>{
 if(await confirmAction('Сменить ключ приложения?','Все приложения, подключённые по Wi-Fi, потребуется привязать снова. Браузеры и доверенные USB-устройства сохранят свои разрешения.','Сменить ключ')){
   await cancel();await change('rotate');status('Ключ Android заменён.')
 }
});
el('browserOff').onclick=()=>run(async()=>{await cancel();await change('browser-off');status('Веб-панель выключена. Сохранённые ключи можно отозвать в настройках сети.')});
el('external').onclick=()=>run(async()=>{
 if(await confirmAction(view.external?'Отключить интеграции?':'Разрешить внешние интеграции?', 'Агент перезапустится. При включении интеграции смогут использовать уже настроенные на ПК аккаунты и обращаться к внешним сервисам. Для пульта это не требуется.','Применить')){
  await cancel();await change(view.external?'external-off':'external-on');await restart()
 }
});
window.addEventListener('pagehide',()=>{if(ticket)fetch('/api/'+ticket.kind+'/cancel?attempt='+ticket.attempt,{method:'POST',keepalive:true}).catch(()=>{})});
setInterval(timer,500);
let lost=false;
async function refresh(){
 if(busy)return;
 try{await poll(lost);if(lost)error();lost=false}
 catch{if(busy)return;lost=true;el('send').disabled=true;el('connect').disabled=true;el('online').classList.remove('on');el('online').textContent='Нет связи с ПК';error('Локальный агент не отвечает. Проверьте, запущен ли Mango Control Deck.')}
}
refresh();setInterval(refresh,3200);
