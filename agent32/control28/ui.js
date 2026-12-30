'use strict';
const $=id=>document.getElementById(id);
const show=(id,on)=>$(id).hidden=!on;
const say=(id,text)=>$(id).textContent=text;
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const report=text=>{say('alert',text);show('alert',!!text)};
let screenMode=location.hash==='#screen', desk={}, session=null, busy=false, polling=false, epoch=0;
let known=-1, frames=0,rate=0,measured=0;
let draft=null, state='idle', seq=-1, expires=0;
const actions={youtube:'YouTube',ytmusic:'YouTube Music',telegram:'Telegram',whatsapp:'WhatsApp',photos:'Google Фото',maps:'Карты',chrome:'Chrome',firefox:'Firefox',gmail:'Gmail',spotify:'Spotify',vlc:'VLC',playstore:'Google Play',calculator:'Калькулятор',calendar:'Календарь',wifi:'Настройки Wi-Fi',bluetooth:'Bluetooth',display:'Экран',sound:'Звук',louder:'Увеличить громкость',quieter:'Уменьшить громкость'};
for(const [k,v] of Object.entries(actions))$('action').add(new Option(v,k));
if(location.port==='37820'||location.search==='?desktop')$('back').href=$('home').href='/';
async function call(data,leaving=false){
 const response=await fetch('command',{method:'POST',headers:{'X-Mango':'1','Content-Type':'application/json'},cache:'no-store',body:JSON.stringify(data),keepalive:leaving,signal:leaving?undefined:AbortSignal.timeout(8500)});
 const result=await response.json().catch(()=>({}));
 if(!response.ok)throw Object.assign(Error(result.detail||'Не удалось выполнить действие. Откройте Mango на своём ПК.'),{status:response.status});
 return result;
}
const deck=(cmd,data={})=>call({cmd,...data});
const bridge=(op,data={})=>call({target:'bridge',op,token:session?.token,...data});
function confirm(title,detail){
 const dialog=$('confirm');dialog.returnValue='';say('confirmTitle',title);say('confirmText',detail);
 return new Promise(resolve=>{dialog.onclose=()=>resolve(dialog.returnValue==='yes');dialog.showModal()});
}
function online(text,ok){
 say('online',text);$('online').classList.toggle('on',ok);
}
function view(mode){
 state=mode;
 const live=mode==='live';
 document.body.classList.toggle('live',live);
 show('stage',live);show('diagram',!live);show('active',live);show('accept',mode==='ready');
 show('guide',mode==='idle');show('pair',mode==='pair');show('stop',mode!=='idle');
 say('stop',live?'Завершить показ':'Отменить подключение');
 if(mode!=='pair')$('qr').removeAttribute('src');
 if(mode==='idle'){
  known=-1;rate=frames=0;measured=performance.now();session=null;draft=null;seq=-1;expires=0;
  $('shot').removeAttribute('src');$('history').replaceChildren();$('text').value='';$('digits').value='';$('grant').checked=false;
  show('pin',false);$('drawing').classList.remove('marking');
 }
}
function render(){
 $('deckTab').setAttribute('aria-pressed',!screenMode);
 $('screenTab').setAttribute('aria-pressed',screenMode);
 show('adapter',screenMode);show('links',!screenMode&&desk.running);show('pills',!screenMode&&desk.running);
 say('title',screenMode?'Экран телефона на ПК':'Управление ПК');
 say('machine',screenMode?'Mobile Bridge':desk.pc||'Этот компьютер');
 say('appStep',screenMode?'В Mobile Bridge 0.12.12 нажмите «Показать экран телефона на ПК».':'Установите Mobile Bridge 0.12.12 на Android. Нажмите «Control Deck · Управлять ПК».');
 say('verifyStep',screenMode?'Сканируйте QR, сравните отпечаток и разрешите показ в Android. Введите цифры с телефона на ПК.':'Откройте сканер пульта. Сравните код на компьютере и телефоне, затем подтвердите вход.');
 say('caption',screenMode?'Покажите одно окно или экран целиком. Доступ к действиям можно выдать отдельно.':'Переключайте музыку, меняйте громкость, используйте тачпад и запускайте приложения со смартфона.');
 say('tip',screenMode?'Перед показом скройте пароли и личные уведомления. Блокировка телефона завершает сеанс.':desk.connected?'Выберите панель, чтобы открыть её на подключённом устройстве.':'Панели можно переключать с этого компьютера после подключения.');
 say('note',screenMode?'Передача по HTTPS в вашей сети. Кадры хранятся в памяти на время показа.':'Пульт работает без Cloud, root и показа экрана. Wi-Fi включается с вашего согласия.');
 if(screenMode){
  online('Нет трансляции',false);say('primary','Создать QR для показа');
 }else{
  online(!desk.running?'Пульт выключен':desk.connected?'Телефон на связи':desk.active?'Wi-Fi включён':'Wi-Fi выключен',desk.connected||desk.active);
  const base='http://127.0.0.1:'+desk.port;
  $('editor').href=base+'/#pages';$('prefs').href=base+'/deck';
  say('primary',!desk.running?'Запустить пульт':desk.active?'Показать QR пульта':'Включить Wi-Fi в Mango');
  $('pills').replaceChildren();
  for(const [i,p] of (desk.pages||[]).entries()){
   const b=document.createElement('button'),n=document.createElement('span');
   n.textContent=String(i+1).padStart(2,'0');b.append(n,p.title||p.id);b.disabled=!desk.connected;
   b.onclick=()=>run(async()=>{await deck('goto',{id:p.id});say('flash','Открываю «'+p.title+'» на телефоне.')});
   $('pills').append(b)
  }
 }
 $('primary').disabled=busy;
}
function clock(){
 if(state!=='pair')return;
 const secs=Math.max(0,Math.ceil((expires-Date.now())/1000));
 say('clock','Код для входа · '+Math.floor(secs/60)+':'+String(secs%60).padStart(2,'0'));
 if(!secs){view('idle');render();say('flash','Код истёк. Запросите новый.')}
}
function pair(d){
 session=d;view('pair');
 $('qr').src=screenMode?d.qr:'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(d.qr);
 say('proof',(screenMode?'Отпечаток ':'Код ПК ')+d.check);
 say('scan',screenMode?'Показ экрана · '+d.host:'Управление ПК · '+desk.pc);
 expires=screenMode?Date.now()+d.seconds*1000:d.expiresAt;
 clock()
}
async function refresh(initial=false){
 const revision=epoch;
 const next=await deck('state',{interfaces:initial});
 if(revision!==epoch)return;
 if(initial&&next.ips){
  $('ips').replaceChildren();
  for(const ip of next.ips)$('ips').append(new Option(ip,ip));
  if(!$('ip').value)$('ip').value=next.ips[0]||'';
 }
 const diff=initial||JSON.stringify(desk)!==JSON.stringify(next);
 desk=next;
 if(diff&&state==='idle')render()
}
async function run(fn){
 if(busy)return;
 busy=true;epoch++;report('');say('flash','');$('primary').disabled=true;
 try{await fn()}catch(e){report(e.message||'Проверьте локальное соединение.')}
 finally{busy=false;$('primary').disabled=false}
}
async function end(leaving=false){
 if(session){
  const body=screenMode?{target:'bridge',op:'stop',token:session.token}:{cmd:'cancel',attempt:session.attempt};
  await call(body,leaving).catch(()=>{})
 }
 if(!leaving){view('idle');render()}
}
function tab(want){
 if(screenMode===want)return;
 run(async()=>{
  if(session&&!await confirm('Закрыть текущий сеанс?','При переключении режима активный показ или приглашение будут закрыты.'))return;
  await end();screenMode=want;history.replaceState(null,'',want?'#screen':'#deck');render();await refresh(true)
 })
}
$('deckTab').onclick=()=>tab(false);$('screenTab').onclick=()=>tab(true);
$('stop').onclick=()=>run(()=>end());
$('primary').onclick=()=>run(async()=>{
 if(screenMode){
  if(!await confirm('Начать подключение телефона?','Откроется временный порт HTTPS только на выбранном адресе. Сканируйте код со своего телефона в доверенной сети.'))return;
  pair(await bridge('new',{approved:true,ip:$('ip').value.trim()}));return
 }
 if(!desk.running||!desk.active){
  const starting=!desk.running;
  if(!starting&&!await confirm('Включить Wi-Fi в Mango?','Агент перезапустится и откроет порт HTTPS '+desk.lanPort+'. В брандмауэре выберите только частную сеть. Подключённый телефон получит управление компьютером.'))return;
  await deck(starting?'start':'enable',{approved:true});
  say('flash',starting?'Запуск движка…':'Применяю настройки…');
  for(let i=0;i<34;i++){
   await delay(750);
   await refresh();
   if(desk.running&&(starting||desk.active))break;
  }
  say('flash','');
  if(!desk.running)throw Error('Пульт не запустился. Проверьте содержимое папки control28/engine и занятость порта.');
  if(!desk.active){
   render();if(!starting)throw Error('Проверьте порт Wi-Fi в настройках пульта.');return
  }
 }
 pair(await deck('pair'))
});
$('accept').onsubmit=e=>{
 e.preventDefault();run(async()=>{
  const allow=$('grant').checked;
  const data=await bridge('accept',{approved:true,code:$('digits').value,actions:allow,apps:allow,manual:true});
  $('digits').value='';live(data)
 })
};
function resetDraft(){
 known=-1;
 draft=null;show('pin',false);$('drawing').classList.remove('marking');say('mark','Отметить на кадре');
}
function live(d){
 view('live');
 const h=d.support;
 const paused=h?.paused;
 online(paused?'Пауза':d.fresh?'В эфире':'Ожидание',!paused&&d.fresh);
 if(d.frame&&!draft){known=d.version;frames++}
 const now=performance.now();if(now-measured>1000){rate=Math.round(frames*1000/(now-measured));frames=0;measured=now}
 say('elapsed',rate+' кадр/с · '+Math.floor(d.elapsed/60)+' мин '+d.elapsed%60+' с');
 if(draft&&h?.editing!==draft.id)resetDraft();
 if(d.frame&&!draft)$('shot').src='data:image/jpeg;base64,'+d.frame;
 show('drawing',!paused&&(d.fresh||!!draft));show('waiting',paused||(!draft&&!d.fresh));
 if(!draft&&!d.fresh){known=-1;$('shot').removeAttribute('src')}
 say('waiting',paused?'Телефон приостановил показ':'Ожидаю кадр…');
 show('requests',d.actions);$('suggest').disabled=paused||!d.fresh||!!d.proposal;
 say('result',d.notice||'Каждое действие подтверждается на телефоне.');
 show('talk',h?.active);show('enableChat',!h?.active);$('mark').disabled=paused||!d.fresh;
 if(h?.active&&h.serial!==seq){
  $('history').replaceChildren();
  for(const msg of h.messages){
   const p=document.createElement('p');p.textContent=(msg.author==='owner'?'Вы · ':'Телефон · ')+msg.text;$('history').append(p)
  }
  $('history').scrollTop=$('history').scrollHeight;seq=h.serial;
 }
}
$('suggest').onclick=()=>run(async()=>{await bridge('suggest',{action:$('action').value});$('suggest').disabled=true});
$('revoke').onclick=()=>run(async()=>{await bridge('disableActions');show('requests',false)});
const help=(task,params={})=>bridge('help',{task,...params});
$('mark').onclick=()=>run(async()=>{
 if(draft){await help('discard',{id:draft.id});resetDraft();return}
 draft=await help('freeze');
 $('shot').src='data:image/jpeg;base64,'+draft.frame;$('drawing').classList.add('marking');say('mark','Отмена метки');
 say('flash','Выберите точку на кадре и напишите подсказку.')
});
$('shot').onclick=e=>{
 if(!draft)return;
 const b=$('shot').getBoundingClientRect();draft.x=(e.clientX-b.left)/b.width;draft.y=(e.clientY-b.top)/b.height;
 $('pin').style.left=draft.x*100+'%';$('pin').style.top=draft.y*100+'%';show('pin',true)
};
$('talk').onsubmit=e=>{
 e.preventDefault();
 run(async()=>{
  const text=$('text').value.trim();if(!text)return;
  if(draft){
   if(draft.x==null)throw Error('Выберите место на снимке.');
   await help('send',{id:draft.id,x:draft.x,y:draft.y,text});resetDraft()
  }else await help('say',{text});
  $('text').value=''
 })
};
let last=0;
async function poll(){
 if(busy||polling)return;
 polling=true;
 const revision=epoch;
 try{
  if(!session){
   if(Date.now()-last>4000){last=Date.now();await refresh()}
  }else if(screenMode){
   const d=await bridge('status',{known,wait:state==='live'&&known>=0});
   if(revision!==epoch)return;
   if(d.state==='ready'&&state!=='ready'){
    view('ready');show('consent',d.actions);$('digits').focus();online('Сверьте код',true)
   }
   if(d.state==='live')live(d)
  }else{
   const data=await deck('claims');
   if(revision===epoch&&session&&data.claims>session.claims){
    view('idle');say('flash','Код принят. Откройте пульт на телефоне.');await refresh(true)
   }
  }
 }catch(e){
  if(revision===epoch){
   if(session&&[403,410].includes(e.status)){view('idle');render()}
   report(e.message)
  }
 }finally{polling=false}
}
addEventListener('pagehide',()=>{if(session)end(true)});
addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
view('idle');render();run(()=>refresh(true));setInterval(clock,500);async function watch(){
 await poll();
 setTimeout(watch,state==='live'?(known<0?100:16):450)
}
watch();
