'use strict';
(()=>{
const $=id=>document.getElementById(id),agent=location.pathname.startsWith('/agent/'),fields=['up','down','begin','end','slots'];
let auth={},view,allowed=false,locked=false,busy=false,rev=0,cancel=false,timer;
if(!agent&&location.hash){sessionStorage.workshop=location.hash.slice(1);history.replaceState(null,'',location.pathname)}
function note(message,bad=false){
 clearTimeout(timer);$('alert').textContent=message;$('alert').className=bad?'error':'';
 timer=setTimeout(()=>$('alert').textContent='',7000)
}
function guard(fn){return async ev=>{try{await fn(ev)}catch(e){
 if($('detail').open)alert(e.message);else note(e.message,true)
}}}
function bind(id,fn){$(id).onclick=guard(fn)}
function el(tag,txt='',cls=''){const n=document.createElement(tag);n.textContent=txt;n.className=cls;return n}
function btn(label,fn,cls=''){const n=el('button',label,cls);n.onclick=guard(fn);return n}
function encode(bytes){let a='';for(let i=0;i<bytes.length;i+=16384)a+=String.fromCharCode(...bytes.subarray(i,i+16384));return btoa(a)}
function size(n){let u=0;while(n>=1024&&u<4){n/=1024;u++}return n.toLocaleString('ru',{maximumFractionDigits:1})+' '+['Б','КиБ','МиБ','ГиБ','ТиБ'][u]}
async function call(op,values={},url=''){
 const headers={'Content-Type':'application/json'};
 if(agent)headers['X-Mango']='1';else headers['X-Workshop']=sessionStorage.workshop||'';
 const r=await fetch(url||(agent?'/agent/api/torrent':'/api/torrent'),{method:'POST',headers,body:JSON.stringify(url?values:{...values,op,...auth}),signal:AbortSignal.timeout(op==='finish'?3600000:90000)});
 const v=await r.json();
 if(!r.ok||v.error){
  if(agent&&op!=='pair'&&(op==='state'||/заново|устарел/.test(v.error||''))){auth={};$('body').hidden=true;$('pair').hidden=false;$('detail').close();$('list').replaceChildren();$('list')._rev='';$('inside').replaceChildren();$('root').textContent='';view=null}
  throw Error(v.error||v.detail||'Откройте Mango Torrent из рабочего центра')
 }
 return v
}
function render(v,init=false){
 view=v;$('body').hidden=false;$('pair').hidden=true;
 if(init){
  for(const k of fields)$(k).value=v.prefs[k];
  if(!agent){
   allowed=v.allowed;locked=v.locked;$('ip').value=v.ip||v.addresses[0]||'';
   $('addresses').replaceChildren(...v.addresses.map(s=>new Option(s,s)));
   $('dht').checked=v.public
  }
 }
 $('root').textContent=v.root;$('counter').textContent=v.rows.length;
 $('mode').textContent=v.online?(v.public?'Домашняя сеть и DHT':'Домашняя сеть'):'Локальная очередь';
 $('subtitle').textContent=v.online?'Прямой обмен · '+v.ip+':'+v.port:locked?'Режим «Только на устройстве». Для обмена запустите обычный Mango.':agent?'Сеть можно включить в Mango 37 на ПК.':'Для обмена с другим ПК разрешите прямое соединение.';
 $('publicLine').hidden=!v.public;if(!v.public)$('public').checked=false;
 $('connect').textContent=v.online?'Отключить обмен':'Включить обмен';$('connect').disabled=locked;
 for(const k of ['dht','ip','port'])$(k).disabled=v.online||locked;
 const sum=k=>v.rows.reduce((s,x)=>s+x[k],0);
 $('rx').textContent=size(sum('down'))+'/с';$('tx').textContent=size(sum('up'))+'/с';$('free').textContent=size(v.free);$('peers').textContent=sum('peers');list()
}
async function refresh(){const r=++rev,v=await call('state');if(r===rev)render(v)}
async function act(op,params={},message=''){const v=await call(op,params);await refresh();if(message)note(message);return v}
function open(x){$('title').textContent=x.name;$('inside').replaceChildren();$('detail').showModal();return $('inside')}
async function share(x){
 const v=await call('share',{id:x.id}),box=open(x),q=qrcode(0,'M'),img=el('img'),a=el('a','Скачать .torrent'),text=el('textarea');
 q.addData(v.magnet);q.make();img.src=q.createDataURL(4,20);img.alt='QR-код Magnet';
 text.readOnly=true;text.rows=4;text.value=v.magnet;a.download=x.name+'.torrent';
 const url=URL.createObjectURL(new Blob([Uint8Array.from(atob(v.body),c=>c.charCodeAt(0))],{type:'application/x-bittorrent'}));
 a.href=url;$('detail').addEventListener('close',()=>URL.revokeObjectURL(url),{once:true});
 box.append(el('p',v.path),a,img,el('p',v.magnet.includes('&x.pe=')?'В ссылке есть адрес этого ПК. Передавайте её только доверенным людям.':'Адрес пира не указан. Для прямого обмена включите домашнюю сеть на ПК.'),text,btn('Копировать Magnet',async()=>{text.select();await navigator.clipboard.writeText(v.magnet);$('detail').close();note('Ссылка скопирована')}))
}
async function files(x){
 const v=await call('files',{id:x.id}),box=open(x),selected=new Set(v.files.filter(f=>f.selected).map(f=>f.i));
 if(!x.seed)box.append(btn('Сохранить выбор',async()=>{await act('select',{id:x.id,selected:[...selected]});$('detail').close()},'prime'));
 for(const f of v.files){
  const label=el('label','','check'),n=el('input');n.type='checkbox';n.checked=f.selected;n.disabled=x.seed;
  n.onchange=()=>n.checked?selected.add(f.i):selected.delete(f.i);
  label.append(n,el('span',f.name+' · '+size(f.done)+' / '+size(f.size)));box.append(label)
 }
}
function list(){
 if(!view)return;
 const filter=$('filter').value,q=$('find').value.toLowerCase().trim();
 const rows=view.rows.filter(x=>(!filter||filter===x.status)&&x.name.toLowerCase().includes(q));
 const key=JSON.stringify(rows);if($('list')._rev===key)return;$('list')._rev=key;
 $('list').replaceChildren(...rows.map(x=>{
  const r=el('div','','row'),id=x.id,bar=el('div','','line'),h=el('div','','line split'),p=el('progress');
  h.append(el('h3',x.name),el('span',x.status,'tag'));p.max=x.size||1;p.value=x.done;p.setAttribute('aria-label','Прогресс');
  r.append(h,p,el('p',(x.public?'DHT':'Локально')+' · '+size(x.done)+' / '+size(x.size)+' · ↓ '+size(x.down)+'/с · ↑ '+size(x.up)+'/с · пиров '+x.peers));
  if(x.error)r.append(el('p',x.error));
  if(x.review)r.append(el('p','Запрос с телефона · '+id));
  const run=(label,op)=>btn(label,()=>act(op,{id}));
  if(x.review&&agent)bar.append(el('p','Откройте Mango 37 для подтверждения'));
  else if(x.review)bar.append(btn('Подтвердить',async()=>{if(confirm('Разрешить добавленную с телефона раздачу в домашней сети?'))await act('resume',{id,approve:true})},'prime'));
  else bar.append(x.paused||x.error?run('Продолжить','resume'):run('Пауза','pause'));
  if(x.ready&&!x.review)bar.append(btn('Файлы',()=>files(x)),btn('Поделиться',()=>share(x)));
  bar.append(btn('Ещё',()=>{
   const box=open(x),line=el('div','','line'),ip=el('input');ip.placeholder='IPv4:порт';ip.setAttribute('aria-label','Адрес пира');
   box.append(el('p','BTIH · '+id),el('p','Отдано в сеансе · '+size(x.sent)),ip,btn('Задать пира',async()=>{await act('peer',{id,peer:ip.value.trim()});$('detail').close()}),el('p','Пустое поле убирает сохранённый адрес.'),line);
   const action=(label,op)=>btn(label,async()=>{await act(op,{id});$('detail').close()});
   line.append(action('В начало','first'),action('Перепроверить','recheck'));
   if(!x.seed)line.append(action(x.sequence?'Обычный порядок':'Загружать по порядку','sequence'));
   if(!agent)line.append(btn('Убрать из очереди',async()=>{if(confirm('Убрать задачу? Файлы останутся на ПК.')){await act('forget',{id,confirm:true});$('detail').close()}}))
  }));
  r.append(bar);return r
 }))
}
$('find').oninput=list;$('filter').onchange=list;bind('close',()=>$('detail').close());
bind('connect',async()=>{
 if(view.online){await act('disable');return}
 if(!$('ip').value.trim())throw Error('Введите IPv4 вашего ПК в домашней сети');
 const pub=$('dht').checked;
 if(!confirm((allowed?'':'Разрешить локальную сеть для проекта Mango? ')+(pub?'Будет включён публичный DHT с выходом в интернет. Ваш IP будет виден участникам. ':'')+'Запустить обмен активных раздач?'))return;
 if(!allowed){await call('',{lan:true},'/api/mode');allowed=true}
 await act('enable',{confirm:true,ip:$('ip').value.trim(),port:Number($('port').value),public:pub})
});
bind('settings',()=>act('settings',Object.fromEntries(fields.map(k=>[k,$(k).valueAsNumber])),'Ограничения сохранены'));
bind('grant',async()=>{const v=await call('grant');$('code').hidden=false;$('code').value=location.port+'-'+v.code;$('code').select();const k=$('code').value;setTimeout(()=>{if($('code').value===k){$('code').value='';$('code').hidden=true}},120000)});
bind('revoke',async()=>{await call('revoke');$('code').value='';$('code').hidden=true;note('Доступ Web Agent отозван')});
async function submit(d){
 await act('submit',{...d,peer:$('peer').value.trim(),public:$('public').checked},'Задача добавлена');$('uri').value='';$('peer').value='';$('public').checked=false
}
bind('add',async()=>{const magnet=$('uri').value.trim();if(!magnet)throw Error('Вставьте Magnet-ссылку');await submit({magnet})});
bind('choose',()=>$('input').click());
$('input').onchange=guard(async()=>{const f=$('input').files[0];$('input').value='';if(!f)return;if(f.size>2097152)throw Error('До 2 МиБ');await submit({body:encode(new Uint8Array(await f.arrayBuffer()))})});
bind('create',()=>$('source').click());bind('cancel',()=>{cancel=true});
$('source').onchange=guard(async()=>{
 const f=$('source').files[0];$('source').value='';if(!f)return;
 if(!confirm('Создать копию '+f.name+' и поставить в очередь домашней сети? При включённом обмене она будет доступна пирам.'))return;
 let upload;cancel=false;$('create').disabled=true;$('progress').hidden=$('cancel').hidden=false;$('progress').value=0;
 try{
  upload=(await call('begin',{name:f.name,size:f.size})).upload;
  let offset=0;
  while(offset<f.size&&!cancel){
   const bytes=new Uint8Array(await f.slice(offset,offset+1048576).arrayBuffer());
   offset=(await call('chunk',{upload,offset,body:encode(bytes)})).offset;$('progress').value=100*offset/f.size
  }
  if(cancel){note('Отменено');return}
  $('cancel').hidden=true;note('Проверяю блоки файла…');await call('finish',{upload});upload=null;await refresh();note('Раздача создана')
 }finally{
  if(upload)await call('abort',{upload}).catch(()=>{});$('create').disabled=false;$('progress').hidden=$('cancel').hidden=true
 }
});
if(agent){
 $('agent').hidden=$('lan').hidden=$('phone').hidden=true;$('pair').hidden=false;$('home').href=$('back').href='/agent/';$('back').textContent='В Web Agent ›';
 bind('login',async()=>{
  const m=/^(\d{4,5})-([\w-]{43})$/.exec($('key').value.trim());$('key').value='';if(!m)throw Error('Проверьте код');
  auth={port:Number(m[1]),token:m[2]};const v=await call('pair');auth.token=v.token;render(v,true)
 })
}else guard(async()=>{const v=await call('init');auth.session=v.session;render(v,true)})();
setInterval(guard(async()=>{if(view&&!busy&&!document.hidden){busy=true;try{await refresh()}finally{busy=false}}}),2300)
})();
