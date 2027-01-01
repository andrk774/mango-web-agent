'use strict';
const $=id=>document.getElementById(id),id=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
let state,version,serial=0,channel='',current='',tab='in',busy=false,lock=Promise.resolve(),turn=0;
const calls=new Map();
let scope380='',epoch380=0;
function receive(n,v){if(calls.has(n))calls.get(n)(v)}
function native(op,values={}){
 return new Promise((ok,fail)=>{
  const scoped=values.profile!==undefined,epoch=epoch380;
  if(scoped&&values.profile!==scope380)return fail(Error('Профиль изменился'));
  const n=++serial,t=setTimeout(()=>{calls.delete(n);fail(Error('Истекло время ожидания'))},(op==='pick378'||op==='apk383')?600000:40000);
  calls.set(n,v=>{
   calls.delete(n);clearTimeout(t);
   if(scoped&&epoch!==epoch380)return fail(Error('Профиль изменился'));
   v.error?fail(Error(v.error)):ok(v)
  });
  try{MangoPost.request(n,JSON.stringify({...values,op}))}
  catch(e){calls.delete(n);clearTimeout(t);fail(e)}
 })
}
function bind(k,fn){$(k).onclick=async()=>{if(!state)return;$(k).disabled=true;$('error').textContent=$('composeError').textContent='';try{await fn()}catch(e){$($('compose').hidden?'error':'composeError').textContent=e.message}finally{$(k).disabled=false}}}
function update(fn){
 const task=lock.then(async()=>{
  const data=JSON.parse(JSON.stringify(state));if(fn(data)===false)return;
  const saved=await native('save',{version,data});state=data;version=saved.version;render()
 });
 lock=task.catch(()=>{});return task
}
let selected='',editing='',draft=null,saving=false;
const profiles=()=>state.nodes,display=n=>n?n.label+' · '+n.id.slice(0,6):'Только на телефоне';
function report(msg,ok=false){$('status').textContent=msg;$('status').className=ok?'ready':''}
// Sync can prepend mail, and legacy rows can lack IDs. Match just one unchanged snapshot.
function rowIndex(rows,original){
 const snapshot=JSON.stringify(original);
 const i=rows.findIndex(r=>r.kind===original.kind&&r.node===original.node&&r.id===original.id&&JSON.stringify(r)===snapshot);
 if(i<0)throw Error('Запись изменилась. Скопируйте нужный текст и откройте запись заново.');
 return i
}
function render(){
 const id380=selected||'local';
 if(id380!==scope380){
  epoch380++;
  if(MangoPost.selectProfile380?.(id380)===false){
   scope380='';throw Error('Профиль недоступен. Откройте Почту заново.')
  }
  scope380=id380
  // Changing the active profile must not rewrite the mailbox or send a message.
  try{localStorage.setItem('mango.post.activeProfile',selected)}catch{}
 }
 window.refreshMobile?.();
 const pc=$('pc'),n=profiles().find(v=>v.id===selected);
 pc.replaceChildren(...[...profiles().map(x=>new Option(display(x),x.id)),new Option(display(null),'')]);pc.value=selected;
 $('monogram').textContent=(n?.label||'M')[0].toUpperCase();
 $('leave').hidden=!channel;$('instructions').hidden=!!channel;$('scan').hidden=!!channel;
 $('retry').title=channel?'Синхронизировать':'Как подключить ПК';
 for(const k of ['in','out','draft','shelf']){$(k).className=tab===k?'on':'';$(k).setAttribute('aria-pressed',String(tab===k))}
 const library=tab==='shelf',books=(state.books||[]).filter(x=>x.node===selected);
 $('learning').hidden=!library;
 $('progress').textContent='Прочитано '+books.filter(x=>x.done).length+' из '+books.length+' · на устройстве';
 const local=state.rows.filter(r=>(r.node||'')===selected),items=library?books.filter(x=>(x.title+' '+x.body).toLowerCase().includes($('bookQuery').value.trim().toLowerCase())):local.filter(r=>r.kind===tab);
 const waiting=local.filter(r=>r.kind==='out'&&!r.delivered).length;
 $('queued').textContent=waiting?'Ждут связи · '+waiting:current&&selected===current?'Очередь пуста':'Локально';
 $('summary').textContent=$(tab).textContent+' · '+items.length;
 const rows=$('rows');rows.replaceChildren();
 const add=(parent,tag,text,cls='')=>{const a=document.createElement(tag);a.textContent=text;a.className=cls;parent.append(a);return a};
 if(!items.length){
  const blank=add(rows,'section','','empty');add(blank,'div','✉','avatar');
  if(library){add(blank,'b',books.length?'Совпадений нет':'Ваша полка пуста');add(blank,'p','Откройте письмо или черновик и нажмите «В книги».');return}
  add(blank,'b',tab==='in'?'Здесь появятся письма':tab==='draft'?'Нет черновиков':'Пока нет отправлений');
  add(blank,'p',!selected?'Можно сохранить черновик или подключить ПК по QR.':tab==='in'?'Откройте почту на компьютере и отправьте себе сообщение.':'Нажмите «Написать», чтобы начать.')
 }
 for(const r of items){
  const a=add(rows,'article','',!r.delivered&&tab==='out'?'waiting':''),h=add(a,'div','','line');
  const who=r.sender||'Вы',status=library?(r.done?'Прочитано':'В подборке'):tab==='draft'?'Черновик':tab==='out'?(r.delivered?'Доставлено':'Ждёт связи'):'Получено';
  add(h,'div',who.trim().slice(0,1).toUpperCase(),'avatar');const meta=add(h,'div','','who');add(meta,'b',who);
  add(meta,'small',status+(r.room?' · '+r.room:''));
  if(r.at)add(h,'time',new Date(r.at).toLocaleString('ru',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}));
  add(a,'h3',r.title);
  if(!library||!routeMap(a,r.body))add(a,'pre',r.body);
  const buttons=add(a,'div','','line');
  add(buttons,'button',tab==='in'?'Ответить':'В редактор').onclick=()=>openEditor(r);
  buttons.classList.add('bookActions');
  const check=add(buttons,'button','Проверить');
  check.setAttribute('data-guard-message','');
  check.onclick=()=>window.openGuard376([r.title,r.body].join('\n'));
  if(r.body?.startsWith('Mango CRM 37.3\n'))add(buttons,'button','Открыть в CRM').onclick=()=>window.importCard373(r.body);
  if(library){
   add(buttons,'button',r.done?'Повторить':'Прочитано').onclick=()=>update(d=>{
    const item=d.books[rowIndex(d.books,r)];item.done=!item.done
   }).catch(e=>$('error').textContent=e.message);
   add(buttons,'button','Снять с полки','quiet').onclick=()=>{
    if(confirm('Убрать сохранённый материал? Переписка сохранится.'))update(d=>{
     d.books.splice(rowIndex(d.books,r),1)
    }).catch(e=>$('error').textContent=e.message)
   };
   continue
  }
  if(r.body)add(buttons,'button','В книги').onclick=()=>update(d=>{
    const key=r.node||'';
    d.books=d.books||[];
    if(!d.books.some(b=>b.node===key&&b.body===r.body)){
     d.books.unshift({node:key,id:id(),title:r.title,body:r.body,sender:r.sender,at:r.at,done:false})
    }
    tab='shelf';$('bookQuery').value=''
  }).catch(e=>$('error').textContent=e.message);
  if(tab==='draft'||(tab==='out'&&r.delivered)||tab==='in'&&!state.acks.some(x=>x.id===r.id&&x.node===r.node)){
   add(buttons,'button','Удалить','quiet').onclick=()=>{
    if(confirm('Удалить только эту запись с телефона?'))update(d=>{d.rows.splice(rowIndex(d.rows,r),1)}).catch(e=>$('error').textContent=e.message)
   }
  }
 }
}
$('bookQuery').oninput=()=>{if(state)render()};
function routeMap(parent,body){
 if(!body.startsWith('Mango GeoJSON\n'))return false;
 try{
  const data=window.MangoImport380.parseJSON(body.slice(14),64*1024),items=data.type==='FeatureCollection'?data.features:[data];
  const paths=[],pins=[];
  for(const item of items){
   const g=item.geometry||item;
   if(g.type==='Point')pins.push({point:g.coordinates,name:String(item.properties?.name||'').slice(0,36)});
   if(g.type==='LineString')paths.push(g.coordinates);
   if(g.type==='MultiLineString'||g.type==='Polygon')paths.push(...g.coordinates)
  }
  const all=paths.flat().concat(pins.map(p=>p.point));
  if(!all.length||all.some(p=>!Array.isArray(p)||!Number.isFinite(p[0])||!Number.isFinite(p[1])))return false;
  const xs=all.map(p=>p[0]),ys=all.map(p=>p[1]),x=Math.min(...xs),y=Math.min(...ys);
  const w=Math.max(...xs)-x,h=Math.max(...ys)-y;
  const scale=Math.min(530/(w||.0001),290/(h||.0001));
  const project=p=>[320+(p[0]-x-w/2)*scale,180-(p[1]-y-h/2)*scale];
  const canvas=document.createElement('canvas');canvas.width=640;canvas.height=360;const c=canvas.getContext('2d');
  c.fillStyle='#e5efe4';c.fillRect(0,0,640,360);
  c.strokeStyle='#176756';c.lineWidth=4;
  for(const a of paths){c.beginPath();a.forEach((p,i)=>i?c.lineTo(...project(p)):c.moveTo(...project(p)));c.stroke()}
  c.font='bold 24px sans-serif';c.fillStyle='#94470f';
  for(const pin of pins){
   const [a,b]=project(pin.point);c.beginPath();c.arc(a,b,8,0,Math.PI*2);c.fill();
   c.fillText(pin.name,Math.max(2,Math.min(460,a+12)),b-12,178)
  }
  parent.append(canvas);return true
 }catch(e){return false}
}
function openEditor(r){
 if(saving)return;
 editing=r?.node??selected;
 draft=r?.kind==='draft'?r:null;
 $('compose').querySelector('h2').textContent=draft?'Черновик':'Новое письмо';
 $('pc').disabled=true;
 $('subject').value=(r?.kind==='in'?'Re · ':'')+(r?.title||'');$('room').value=r?.room||'';
 $('body').value=r?.kind==='in'?'':(r?.body||'');
 $('composeError').textContent='';$('address').textContent='Кому · '+display(profiles().find(n=>n.id===editing));
 $('compose').hidden=false;document.body.classList.add('writing');$('compose').scrollTop=0
}
function hide(){
 document.body.classList.remove('writing');$('compose').hidden=true;
 $('pc').disabled=false;draft=null
}
function setSaving(value){
 saving=value;
 for(const k of ['subject','body','room'])$(k).readOnly=value;
 for(const k of ['save','send','close'])$(k).disabled=value
}
bind('new',()=>openEditor());
bind('close',()=>{if(!saving&&(!$('body').value&&!$('subject').value||confirm('Закрыть редактор без сохранения?')))hide()});
$('pc').onchange=()=>{selected=$('pc').value;$('bookQuery').value='';tab=selected?'in':'draft';render()};
function scanned(qr){$('qr').value=qr;$('join').click()}
bind('scan',()=>MangoPost.scan());
bind('join',async()=>{
 if(channel)throw Error('Закройте прежний сеанс');
 const qr=$('qr').value.trim();$('qr').value='';
 const match=/^mangobridge:\/\/hub\/([0-9.]{7,15})\/([0-9]{4,5})\/[0-9a-f]{64}\/[\w-]{43}$/.exec(qr);
 if(!match||MangoPost.validPair380?.(qr)===false)throw Error('Проверьте код и адрес ПК в локальной сети');
 if(!confirm('Подключить почту к '+match[1]+':'+match[2]+'? Сверьте адрес с компьютером. После выдачи разрешения он получит адресованные ему исходящие.'))return;
 const v=await native('join',{qr,approved:true});channel=v.label;current='';turn++;render();report('Проверка разрешений…');sync()
});
bind('leave',async()=>{turn++;channel=current='';render();report('Сеанс завершён');await native('leave').catch(()=>{})});
bind('retry',()=>{if(channel)return sync();$('instructions').open=true;$('instructions').scrollIntoView({block:'nearest'})});
for(const k of ['in','draft','out','shelf'])bind(k,()=>{tab=k;render()});
for(const k of ['save','send'])bind(k,async()=>{
 if(saving)return;
 const v={id:id(),node:editing,title:$('subject').value.trim(),room:$('room').value.trim(),body:$('body').value.trim(),at:new Date().toISOString(),kind:k==='save'?'draft':'out'};
 if(!v.title||!v.body||v.title.length>150||v.body.length>12000||v.room.length>70)throw Error('Нужны тема до 150 знаков, текст до 12 000 знаков и название конференции до 70 знаков');
 if(/[\0-\x08\x0b-\x1f\u202a-\u202e\u2066-\u2069]/.test(v.title+v.body+v.room))throw Error('Уберите управляющие символы из текста');
 if(k==='send'&&!v.node){
  const destination=current||profiles().find(n=>n.id===selected)?.id;
  if(!destination)throw Error('Подключите нужный ПК по QR или сохраните черновик');
  if(!confirm('Передать локальный черновик в '+display(profiles().find(x=>x.id===destination))+'?'))return;
  v.node=destination
 }
 const original=k==='save'?draft:null;
 setSaving(true);
 try{
  await update(d=>{
   if(original){
    const i=rowIndex(d.rows,original);
    d.rows[i]={...d.rows[i],...v,id:original.id||v.id}
   }else d.rows.unshift(v);
   d.last=v.node
  });
  const held=window.businessPending373?.()&&v.node!==selected;
  if(!held){selected=v.node;tab=v.kind}
  hide();window.showArea373('mail');render();
  if(held)$('error').textContent='Письмо сохранено в выбранном профиле. Сначала завершите правки в «Бизнес».';
  sync()}
 finally{setSaving(false)}
});
function mailBatch380(res,send){
 const invalid=()=>{throw Error('Проверьте формат писем на ПК. Очередь сохранена.')};
 const ids=new Set(send.map(m=>m.id));
 if(!Array.isArray(res.ack)||res.ack.length>ids.size||res.ack.some(k=>!ids.delete(k))
    ||!Array.isArray(res.items)||res.items.length>12)invalid();
 const seen=new Set();
 const text=(s,max)=>typeof s==='string'&&s.length<=max*2&&[...s].length<=max
   &&!/[\0-\x08\x0b\x0c\x0e-\x1f\u202a-\u202e\u2066-\u2069]/.test(s);
 return res.items.map(m=>{
  if(typeof m?.id!=='string'||!/^[0-9a-f]{32}$/.test(m.id)||seen.has(m.id)
     ||!text(m.title,150)||!text(m.body,12000)||!text(m.sender,160)
     ||!text(m.room,70)||!text(m.at,64))invalid();
  seen.add(m.id);
  const {id,title,body,sender,room,at}=m;
  return {id,title,body,sender,room,at}
 })
}
async function sync(){
 if(!state||!channel||busy||document.hidden)return;
 busy=true;const ticket=turn;
 try{
  const v=await native('status');if(ticket!==turn)return;
  if(v.rights?.mail!==true){current='';report('Разрешите «Почта» на ПК');render();return}
  const generation=v.generation?.mail;
  if(!Number.isSafeInteger(generation)||generation<0)throw Error('Проверьте разрешения на ПК');
  if(!current){
   const info=await native('exchange',{generation,probe:true});if(ticket!==turn)return;
   if(typeof info.node!=='string'||!/^[0-9a-f]{32}$/.test(info.node)||
      [info.account,info.project,info.profile].some(v=>v!=null&&(typeof v!=='string'||v.length>512)))throw Error('Проверьте профиль на ПК');
   const label=info.account?[info.account,info.project].filter(Boolean).join(' / '):'Компьютер';
   await update(d=>{
    if(ticket!==turn)return false;
    let item=d.nodes.find(x=>x.id===info.node);
    if(item&&item.profile&&item.profile!==info.profile)throw Error('Mango ID этого проекта изменился');
    const fields={id:info.node,label,profile:info.profile||''};
    if(!item)d.nodes.push(fields);else Object.assign(item,fields);d.last=info.node
   });
   if(ticket!==turn)return;
   current=info.node;if(window.currentArea==='mail'&&$('guard376').hidden&&$('compose').hidden&&!window.businessPending373?.()){selected=info.node;tab='in'}render()
  }
  const node=current,ack=state.acks.filter(x=>x.node===node).slice(0,100).map(x=>x.id);
  const send=state.rows.filter(r=>r.kind==='out'&&r.node===node&&!r.delivered).reverse().slice(0,12);
  const res=await native('exchange',{node,generation,send,ack});
  if(ticket!==turn)return;
  if(res.node!==node)throw Error('Выбран другой профиль');
  const items=mailBatch380(res,send);
  if(res.ack.length||items.length||ack.length)await update(d=>{
   if(ticket!==turn)return false;
   d.acks=d.acks.filter(x=>x.node!==node||!ack.includes(x.id));
   for(const r of d.rows)if(r.kind==='out'&&r.node===node&&res.ack.includes(r.id)){r.delivered=true;r.ack=new Date().toISOString()}
   for(const m of items){
    if(!d.rows.some(x=>x.node===node&&x.kind==='in'&&x.id===m.id))d.rows.unshift({...m,node,kind:'in'});
    if(!d.acks.some(x=>x.node===node&&x.id===m.id))d.acks.push({node,id:m.id})
   }
  });
  if(ticket===turn)report('На связи · '+node.slice(0,6)+' · '+new Date().toLocaleTimeString('ru'),true)
 }catch(e){if(ticket===turn)report(e.message)}
 finally{busy=false}
}
native('load').then(v=>{
 state=v.data||{rows:[],acks:[],nodes:[]};version=v.version;selected=state.last??state.nodes[0]?.id??'';
 try{selected=localStorage.getItem('mango.post.activeProfile')??selected}catch{}
 if(selected&&!state.nodes.some(n=>n.id===selected))selected='';
 if(!selected&&state.rows.length)tab='draft';render();setInterval(sync,4500);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()})
}).catch(e=>$('error').textContent=e.message);
window.mangoCache373=()=>native('cache373');
window.mangoDelivery373=()=>{
 const rows=state?.rows.filter(r=>(r.node||'')===selected&&r.kind==='out')||[];
 const sent=rows.filter(r=>r.delivered).length;
 return {queued:rows.length-sent,delivered:sent,last:rows.map(r=>r.ack||'').sort().pop()||'',
  recent:rows.slice(0,12).map(r=>({at:r.at,ack:r.ack||'',delivered:!!r.delivered})),
  online:Number(Boolean(current&&current===selected&&$('status').classList.contains('ready')))}
};
