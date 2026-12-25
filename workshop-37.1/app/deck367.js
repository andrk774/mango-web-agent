'use strict';
let listKey='',chooserDevice='',sessionRevision=0;
let ticket='',loadTicket=0,snapshot=0,identityRequest=0,picking=null;
const stamp=cap=>latest?.generation?.[cap];
function binding(cap){return {id:current,rev:sessionRevision,generation:stamp(cap),cap}}
function valid(link){return link.id&&current===link.id&&sessionRevision===link.rev&&stamp(link.cap)===link.generation&&latest?.rights[link.cap]}
function verify(link){check(valid(link),'Устройство или разрешения изменились. Повторите действие.')}
let me=null,current='',devices=[],latest=null,rightSet='',incoming=null,busy=false,trial=null,qrUntil=0;
const names={clip:'Буфер',file:'Файлы',input:'Указка',torrent:'Торренты',mail:'Почта'};
const sync=(op,params={})=>api('sync',{op,...params});
const desk=(action,params={})=>api('deskpanel',{action,...params});
const send=(action,params={})=>{
 const request={action,...params};
 if(params.cap)request.generation=stamp(params.cap);
 return phone?native('deskSend',{request}):desk(action,{device:current,...request})
};
const check=(ok,s)=>{if(!ok)throw Error(s)};
const hash=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
function clearQR(){ticket='';$('ticket').hidden=true;$('qrImg').removeAttribute('src');qrUntil=0}
function resetFile(){incoming=null;$('receive').hidden=true;$('filename').textContent=$('digest').textContent='';$('choose').value=''}
function reset(){
 if(!phone){$('postGuide').hidden=true;$('guide').hidden=false}btReset();
 sessionRevision++;chooserDevice='';picking=null;rightSet='';latest=null;toSend=null;resetFile();$('text').value='';$('caps').replaceChildren();$('channels').hidden=true;paint(500,500)
}
function progress(n,msg){$('step').textContent=n+' / 5';$('bar').value=n;$('tip').textContent=msg}
async function account(){
 const seq=++identityRequest;
 const v=await sync('status');if(seq!==identityRequest)return;
 me=v;listKey='';++snapshot;++serialRefresh;
 const local=v.kind==='local'||!v.kind;
 $('entry').hidden=v.active||!local;$('network').hidden=!v.active||!local;
 $('state').textContent=v.active?v.name:local?'Нет входа':'Внешний профиль';
 $('wrapUser').hidden=!!(v.kind||v.existing);$('login').textContent=$('wrapUser').hidden?'Войти · '+v.name:'Создать локальный ID';
 $('lan').disabled=v.locked||v.offline;$('lan').textContent=v.lan?'Выключить сеть и выйти':'Разрешить локальную сеть';
 $('policy').textContent=v.locked||v.offline?'Режим «Только на устройстве». Для телефона нужен обычный запуск с разрешением локальной сети.':v.lan?'Укажите адрес ПК в домашней сети. Остановка сети закроет и другие сеансы этого проекта.':'Для телефона нужен общий Wi-Fi. Интернет не требуется.';
 $('listener').hidden=!v.lan||v.online;$('offer').hidden=!v.online;
 $('ip').value=v.ip||'';
 if(v.active&&v.lan&&!v.online&&local){
  const ips=await desk('addresses').catch(()=>[]);
  if(seq!==identityRequest)return;
  $('localIPs').replaceChildren(...ips.map(ip=>new Option(ip,ip)));
  if(ips.length===1&&(!v.ip||!ips.includes(v.ip)))$('ip').value=ips[0]
 }
 $('port').value=v.port||38610;$('address').textContent=v.ip+' · '+v.port;
 if(!v.online||!v.active||!local){current='';++loadTicket;clearQR();reset();devices=[];trial=null}
 $('history').replaceChildren();$('list').replaceChildren(node('small','Нет активных устройств'));$('all').disabled=true;
 if(v.active&&local){progress(1,'Создайте QR и подключите телефон.');await info(true)}
 else progress(0,local?'Войдите с локальным Mango ID.':'Выберите проект с локальным Mango ID.')
}
$('password').onkeydown=e=>{if(e.key==='Enter')$('login').click()};
click('login',async()=>{
 const password=$('password').value;$('password').value='';
 await sync('register',{name:$('user').value.trim(),password,create:!$('wrapUser').hidden});await account()
});
click('logout',async()=>{await sync('logout');await account()});
click('lan',async()=>{await api('mode',{lan:!me.lan});await account()});
click('start',async()=>{await sync('start',{ip:$('ip').value.trim(),port:+$('port').value});await account()});
click('off',async()=>{await sync('off');await account()});
click('issue',async()=>{
 const seq=++loadTicket;
 $('issue').disabled=true;
 let v;
 try{v=await desk('invite',{label:$('label').value.trim()})}finally{$('issue').disabled=false}
 if(seq!==loadTicket)return;
 ++snapshot;ticket=v.ticket;
 const q=qrcode(0,'Q');q.addData(v.code);q.make();$('qrImg').src=q.createDataURL(5,20);qrUntil=Date.now()+120000;$('ticket').hidden=false;
 await info(true)
});
click('discard',async()=>{const old=ticket;++loadTicket;await desk('discard',{ticket:old});if(ticket===old)clearQR()});
function select(id){
 if(id===current)return;
 current=id;reset();
 if(!trial&&id)progress(2,'Устройство подключено. Разрешите канал «Файлы» для проверки.');
}
async function info(journal=false){
 const seq=++snapshot;
 const v=await desk('info',{journal});
 if(seq!==snapshot)return false;
 if(v.online!==me.online||v.lan!==me.lan){await account();return false}
 if(ticket&&v.ticket!==ticket)clearQR();
 if(!v.left||Date.now()>qrUntil)clearQR();
 else $('discard').textContent='Закрыть QR · '+v.left+' с';
 devices=v.devices;
 $('all').disabled=!devices.length&&!v.left;
 if(!devices.some(a=>a.device===current))select(devices[0]?.device||'');
 if(trial&&!devices.some(a=>a.device===trial.id)){
  const ok=trial.matched;trial=null;progress(ok?5:1,ok?'SHA-256 совпал. Устройство удалено из списка и доступ закрыт.':'Связь прервана до завершения проверки.')
 }
 const stamp=JSON.stringify([current,devices.map(a=>[a.device,a.last<7?0:a.last])]);
 if(listKey!==stamp){
 listKey=stamp;
 const list=$('list');list.replaceChildren();
 if(!devices.length)list.append(node('small','Нет активных устройств'));
 for(const a of devices){
  const row=node('div','','split');
  const b=button(a.label+' · '+a.device.slice(0,5),async()=>{select(a.device);await refresh()});
  b.setAttribute('aria-pressed',String(a.device===current));
  row.append(b,node('small',a.last<7?'На связи':'Ответ '+a.last+' с назад'),button('Отключить',()=>remove(a.device),'danger'));list.append(row)
 }
 }
 if(journal){
  const h=$('history');h.replaceChildren();
  if(v.failed)h.append(node('p','Журнал недоступен или часть событий не записалась. Управление устройствами доступно.'));
  for(const r of v.history.reverse())h.append(node('div',new Date(r.at).toLocaleString('ru')+' · '+r.label+' · '+r.event,'event'))
 }
 if(!current){$('test').disabled=true;if($('bar').value===2)progress(1,'Подключите телефон через QR.')}
}
async function remove(device){await desk('leave',{device});await refresh(true)}
click('revoke',()=>remove(current));click('all',async()=>{await desk('endAll');clearQR();await refresh(true)});
click('reload',()=>refresh(true));
function channel(v){
 const key=JSON.stringify([v.rights,v.generation,v.post]);
 if(!phone){
  $('postGuide').hidden=!v.post;$('guide').hidden=!!v.post;
  $('postInfo').textContent=v.rights.mail?'Канал открыт. Исходящие отправляются автоматически, пока на телефоне открыта почта.':'Разрешите «Почта» в разделе каналов для этого телефона. Другие права не нужны.'
 }
 if(latest&&latest.generation&&v.generation){
  if(Object.keys(names).some(c=>v.generation[c]<stamp(c)))return;
  for(const c of Object.keys(names))if(stamp(c)!==v.generation[c]){
   if(c==='file'){resetFile();chooserDevice='';picking=null;if(trial?.id===current){trial=null;progress(2,'Право на файлы изменилось. Повторите проверку.')}}
   if(c==='clip')$('text').value='';
   if(c==='input'){toSend=null;paint(500,500)}
  }
 }
 if(latest&&stamp('torrent')!==v.generation?.torrent)btReset();
 latest=v;
 if(incoming&&v.pendingIds&&incoming.id!==v.pendingIds.file)resetFile();
 $('withdrawClip').hidden=!v.outgoingIds?.clip;
 $('withdrawFile').hidden=!v.outgoingIds?.file;
 $('echo').disabled=v.outgoing.includes('file');
 if(key!==rightSet){
  rightSet=key;$('caps').replaceChildren();
  for(const [cap,label] of Object.entries(names)){
   if(v.post&&cap!=='mail'){$(cap).hidden=true;continue}
   const on=v.rights[cap];$(cap).hidden=!on;
   if(!on){if(cap==='file'){chooserDevice='';resetFile()}if(cap==='clip')$('text').value='';if(cap==='input')paint(500,500)}
   const b=phone?node('span',label+' · '+(on?'вкл':'выкл'),'tag'+(on?' on':'')):button(label,async()=>{
    await send('grant',{cap,on:!on});await refresh(true)
   });
   b.dataset.cap=cap;b.setAttribute('aria-pressed',String(on));$('caps').append(b)
  }
 }
 $('channels').hidden=false;$('selected').textContent=phone?'Каналы':devices.find(a=>a.device===current)?.label||'Связь';
 $('closed').hidden=Object.values(v.rights).some(Boolean);
 $('pull').disabled=!v.pending.includes('clip');$('push').disabled=v.outgoing.includes('clip');
 $('fetchFile').disabled=!v.pending.includes('file');
 $('sendFile').disabled=v.outgoing.includes('file');
 if(trial&&!v.rights.file&&trial.id===current){trial=null;progress(2,'Канал закрыт. Начните проверку заново.')}
 $('test').disabled=!v.rights.file||v.outgoing.includes('file')||v.pending.includes('file')||!!trial;
}
let serialRefresh=0;
async function refresh(journal=false){
 const t=++serialRefresh;
 if(!phone){
  if(!me?.active||me.kind!=='local')return;
  if(await info(journal)===false)return
 }
 if(!current||t!==serialRefresh)return;
 const target=current,rev=sessionRevision,v=await send('status');
 if(t!==serialRefresh||!current||target!==current||rev!==sessionRevision)return;
 channel(v);
 if(!phone&&v.pending.includes('input')){
  const point=await send('get',{cap:'input'});if(t===serialRefresh&&target===current&&rev===sessionRevision&&latest?.rights.input)paint(point.x,point.y)
 }
 if(phone)$('message').textContent='Соединение активно'
}
function closed(){
 ++serialRefresh;current='';reset();$('scan').hidden=false;$('leave').hidden=true;$('message').textContent='Сеанс завершён';$('phoneName').textContent='Связь с Центром'
}
window.onScan=guard(async code=>{
 if(!phone||current)return;
 const v=await native('deskJoin',{code});current='phone';
 $('phoneName').textContent=v.label;$('scan').hidden=true;$('leave').hidden=false;await refresh()
});
click('scan',()=>MangoNative.scan());
click('leave',async()=>{
 try{await send('leave');closed()}catch(err){
  if(confirm('ПК не подтвердил отключение. Удалить ключ на телефоне? Также отзовите доступ на ПК.')){await native('deskForget');closed()}else throw err
 }
});
click('paste',async()=>{const checkClip=binding('clip');const text=phone?(await native('deskPaste')).value:await navigator.clipboard.readText();verify(checkClip);check(text.length<=16000,'До 16 000 символов');$('text').value=text});
click('copy',async()=>{
 const value=$('text').value;check(value,'Нет текста');
 if(phone)await native('deskCopy',{value});else await navigator.clipboard.writeText(value);notice('Скопировано')
});
click('push',async()=>{
 const value=$('text').value;check(value,'Введите текст');
 await send('put',{cap:'clip',value});notice('Текст отправлен');await refresh()
});
click('pull',async()=>{
 const target=binding('clip'),v=await send('get',{cap:'clip'});verify(target);
 await send('ack',{cap:'clip',id:v.id});verify(target);$('text').value=v.value;await refresh()
});
async function put(name,bytes){
 const target=binding('file'),signature=await hash(bytes);verify(target);
 await send('put',{cap:'file',name,body:b64(bytes),hash:signature});
 verify(target);
 $('digest').textContent='Отправлено · SHA-256 '+signature;
 return signature
}
async function withdraw(cap){
 const id=latest?.outgoingIds?.[cap],target=binding(cap);
 check(id,'Отправление уже получено');
 await send('withdraw',{cap,id});verify(target);
 if(cap==='file'){
  $('digest').textContent='';
  if(trial?.id===current){trial=null;progress(2,'Тестовая отправка снята. Можно повторить.')}
 }
 notice('Отправка снята. Ранее сохранённые копии остаются у получателя.');await refresh()
}
click('withdrawFile',()=>withdraw('file'));click('withdrawClip',()=>withdraw('clip'));
click('sendFile',()=>{chooserDevice=current;picking=binding('file');$('choose').click()});
$('choose').onchange=guard(async e=>{
 const f=e.target.files[0];e.target.value='';if(!f)return;
 check(f.size<=4194304,'Файл больше 4 МиБ');const target=picking;picking=null;check(target&&chooserDevice===current,'Устройство сменилось');const data=new Uint8Array(await f.arrayBuffer());
 verify(target);await put(f.name,data);await refresh()
});
click('fetchFile',async()=>{
 const target=binding('file'),v=await send('get',{cap:'file'}),bytes=Uint8Array.from(atob(v.body),x=>x.charCodeAt(0));
 check(v.size===bytes.length&&v.hash===await hash(bytes),'Ошибка SHA-256');verify(target);
 const status=await send('status');verify(target);channel(status);verify(target);
 check(!status.pendingIds||status.pendingIds.file===v.id,'Файл снят с отправки');
 incoming={...v,bytes};$('filename').textContent=v.name+' · '+v.size+' Б · SHA-256 проверен · '+v.hash;
 $('receive').hidden=false;$('echo').hidden=!(phone&&v.name==='Mango-check.bin'&&bytes.length===2048);
 if(!phone&&trial?.id===current&&v.hash===trial.hash){
  trial.matched=true;progress(4,'Хеши совпали. Отзовите доступ этого телефона для завершения проверки.')
 }
});
click('saveFile',async()=>{
 const item=incoming,target=binding('file'),status=await send('status');
 verify(target);channel(status);verify(target);check(item&&item===incoming,'Получите файл заново');
 await download(item.name,item.bytes)
});
async function ack(item,target){
 verify(target);check(item&&item===incoming,'Получите файл заново');
 await send('ack',{cap:'file',id:item.id});
 if(valid(target)&&incoming===item)resetFile();
 await refresh()
}
click('done',()=>ack(incoming,binding('file')));
click('echo',async()=>{
 const item=incoming,target=binding('file');
 await put(item.name,item.bytes);await ack(item,target);notice('Тест возвращён')
});
click('test',async()=>{
 const id=current,signature=await put('Mango-check.bin',crypto.getRandomValues(new Uint8Array(2048)));
 trial={id,hash:signature};progress(3,'На телефоне нажмите «Проверить входящий» и «Вернуть тест на ПК». Затем проверьте входящий на ПК.');await refresh()
});
click('restart',async()=>{trial=null;progress(current?2:me?.active?1:0,current?'Готово к новой проверке. Завершите приём предыдущего файла.':'Войдите и подключите телефон.');await refresh()});
const pad=$('pad'),ctx=pad.getContext('2d');
let pointer={x:500,y:500},toSend=null;
function paint(x,y){
 pointer={x,y};ctx.clearRect(0,0,600,320);ctx.fillStyle='#4c776b';
 for(let i=20;i<600;i+=40)for(let j=20;j<320;j+=40)ctx.fillRect(i,j,3,3);
 ctx.fillStyle='#ffbf5a';ctx.beginPath();ctx.arc(x*.56+20,y*.28+20,15,0,Math.PI*2);ctx.fill()
}
function move(x,y){
 if(!phone||!latest?.rights.input)return;
 const clamp=v=>Math.max(0,Math.min(1000,Math.round(v)));paint(clamp(x),clamp(y));toSend=pointer
}
pad.onpointerdown=e=>{pad.setPointerCapture(e.pointerId);pad.onpointermove(e)};
pad.onpointermove=e=>{if(pad.hasPointerCapture(e.pointerId)){const r=pad.getBoundingClientRect();move(1000*(e.clientX-r.x)/r.width,1000*(e.clientY-r.y)/r.height)}};
pad.onkeydown=e=>{const d={ArrowUp:[0,-40],ArrowDown:[0,40],ArrowLeft:[-40,0],ArrowRight:[40,0]}[e.key];if(d){e.preventDefault();move(pointer.x+d[0],pointer.y+d[1])}};
let btState='',btBusy=false;
function btReset(){
 btState='';$('btList').replaceChildren();$('btLink').value='';$('btFile').value='';$('btStatus').textContent=''
}
async function btCall(op,params={}){
 const link=binding('torrent');verify(link);
 const value=await send('torrent',{cap:'torrent',fileGeneration:stamp('file'),task:{op,...params}});
 verify(link);check(!value.error,value.error);return value
}
async function btLoad(){
 if(!phone||!latest?.rights.torrent||btBusy)return;
 btBusy=true;
 try{
 const data=await btCall('state');
 $('btStatus').textContent=(data.online?'ПК в сети':'Обмен приостановлен')+' · '+data.rows.length+' в очереди';
 const tag=JSON.stringify([stamp('file'),data.rows.map(x=>[x.id,x.status,x.ready])]);
 if(btState!==tag){
  btState=tag;$('btList').replaceChildren();
  for(const x of data.rows){
   const area=node('div','','line stack'),txt=node('small');txt.id='bt-'+x.id;
   const row=node('div','','row'),files=node('div','','stack');area.append(node('strong',x.name),txt,row,files);
   if(!x.review)row.append(button(x.paused?'Продолжить':'Пауза',async()=>{await btCall(x.paused?'resume':'pause',{id:x.id});await btLoad()}));
   if(x.ready)row.append(button('Файлы',async()=>{
    const res=await btCall('files',{id:x.id});files.replaceChildren();
    for(const f of res.files){
     const box=node('div','','stack');box.append(node('small',f.name+' · '+(f.size/1048576).toFixed(2)+' МиБ'));
     if(latest.rights.file&&f.size&&f.size===f.done)box.append(button('Сохранить на телефон',async()=>{
      const token=binding('torrent');verify(token);check(latest.rights.file,'Разрешите файлы');
      await native('torrentSave',{id:x.id,index:f.i,name:f.name.split('/').pop(),size:f.size,generation:stamp('torrent'),fileGeneration:stamp('file')})
     }));
     files.append(box)
    }
   }));
   $('btList').append(area)
  }
 }
 for(const x of data.rows){const n=$('bt-'+x.id);if(n)n.textContent=x.status+' · '+(x.size?Math.floor(x.done*100/x.size)+'%':'—')+' · '+(x.down/1024).toFixed(0)+' КиБ/с'}
 }finally{btBusy=false}
}
$('btPhone').hidden=!phone;$('btDesktop').hidden=phone;$('btUpdate').hidden=!phone;
click('btUpdate',btLoad);
click('btAdd',async()=>{const magnet=$('btLink').value.trim();check(magnet,'Вставьте ссылку');await btCall('submit',{magnet});$('btLink').value='';await btLoad()});
click('btPick',()=>$('btFile').click());
$('btFile').onchange=guard(async()=>{const f=$('btFile').files[0];$('btFile').value='';if(!f)return;check(f.size<=2097152,'До 2 МиБ');await btCall('submit',{body:b64(new Uint8Array(await f.arrayBuffer()))});await btLoad()});
if(phone)setInterval(()=>{if(!document.hidden)btLoad().catch(()=>{btReset()})},3300);

async function tick(){
 if(!busy&&!document.hidden&&(phone?current:me?.active)){
  busy=true;
  try{
   if(toSend&&current&&phone&&latest?.rights.input){const p=toSend;toSend=null;await send('put',{cap:'input',...p})}
   else await refresh()
  }catch(e){
   if(phone&&!current)return void setTimeout(tick,1100);
   if(phone){
    if(e.message.includes('отозван')||e.message.includes('Сеанс закрыт'))closed();
    else {reset();$('message').textContent='Связь прервана. Восстанавливаем локальное подключение…'}
   }
   else if(me?.active){try{const v=await sync('status');if(!v.active||v.online!==me.online)await account()}catch{reset()}}
  }finally{busy=false}
 }
 setTimeout(tick,toSend?60:latest?.rights.input?175:1100)
}
guard(async()=>{
 $('pcMode').hidden=phone;$('phoneMode').hidden=!phone;$('revoke').hidden=phone;
 $(phone?'phoneMode':'slot').append($('channels'));paint(500,500);
 if(!phone)await account();else {const v=await native('deskResume');if(v.label){current='phone';$('phoneName').textContent=v.label;$('scan').hidden=true;$('leave').hidden=false}}
 tick()
})();
