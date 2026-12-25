'use strict';
const $=id=>document.getElementById(id),id=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
let state,version,serial=0,channel='',current='',tab='in',busy=false,lock=Promise.resolve(),turn=0;
const calls=new Map();
function receive(n,v){if(calls.has(n))calls.get(n)(v)}
function native(op,values={}){
 return new Promise((ok,fail)=>{
  const n=++serial,t=setTimeout(()=>{calls.delete(n);fail(Error('Истекло время ожидания'))},40000);
  calls.set(n,v=>{calls.delete(n);clearTimeout(t);v.error?fail(Error(v.error)):ok(v)});
  MangoPost.request(n,JSON.stringify({op,...values}))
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
let selected='',editing='',saving=false;
const profiles=()=>state.nodes,display=n=>n?n.label+' · '+n.id.slice(0,6):'Только на телефоне';
function report(msg,ok=false){$('status').textContent=msg;$('status').className=ok?'ready':''}
function render(){
 const pc=$('pc'),n=profiles().find(v=>v.id===selected);
 pc.replaceChildren(...[...profiles().map(x=>new Option(display(x),x.id)),new Option(display(null),'')]);pc.value=selected;
 $('monogram').textContent=(n?.label||'M')[0].toUpperCase();
 $('leave').hidden=!channel;$('instructions').hidden=!!channel;$('scan').hidden=!!channel;
 $('retry').title=channel?'Синхронизировать':'Как подключить ПК';
 for(const k of ['in','out','draft']){$(k).className=tab===k?'on':'';$(k).setAttribute('aria-pressed',String(tab===k))}
 const local=state.rows.filter(r=>(r.node||'')===selected),items=local.filter(r=>r.kind===tab);
 const waiting=local.filter(r=>r.kind==='out'&&!r.delivered).length;
 $('queued').textContent=waiting?'Ждут связи · '+waiting:current&&selected===current?'Очередь пуста':'Локально';
 $('summary').textContent=$(tab).textContent+' · '+items.length;
 const rows=$('rows');rows.replaceChildren();
 const add=(parent,tag,text,cls='')=>{const a=document.createElement(tag);a.textContent=text;a.className=cls;parent.append(a);return a};
 if(!items.length){
  const blank=add(rows,'section','','empty');add(blank,'div','✉','avatar');
  add(blank,'b',tab==='in'?'Здесь появятся письма':tab==='draft'?'Нет черновиков':'Пока нет отправлений');
  add(blank,'p',!selected?'Можно сохранить черновик или подключить ПК по QR.':tab==='in'?'Откройте почту на компьютере и отправьте себе сообщение.':'Нажмите «Написать», чтобы начать.')
 }
 for(const r of items){
  const a=add(rows,'article','',!r.delivered&&tab==='out'?'waiting':''),h=add(a,'div','','line');
  const who=r.sender||'Вы',status=tab==='draft'?'Черновик':tab==='out'?(r.delivered?'Доставлено':'Ждёт связи'):'Получено';
  add(h,'div',who.trim().slice(0,1).toUpperCase(),'avatar');const meta=add(h,'div','','who');add(meta,'b',who);
  add(meta,'small',status+(r.room?' · '+r.room:''));
  if(r.at)add(h,'time',new Date(r.at).toLocaleString('ru',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}));
  add(a,'h3',r.title);add(a,'pre',r.body);const buttons=add(a,'div','','line');
  add(buttons,'button',tab==='in'?'Ответить':'В редактор').onclick=()=>openEditor(r);
  if(tab==='draft'||(tab==='out'&&r.delivered)||tab==='in'&&!state.acks.some(x=>x.id===r.id&&x.node===r.node)){
   add(buttons,'button','Удалить','quiet').onclick=()=>{
    if(confirm('Удалить только эту запись с телефона?'))update(d=>{d.rows=d.rows.filter(x=>!(x.kind===r.kind&&x.id===r.id&&x.node===r.node))}).catch(e=>$('error').textContent=e.message)
   }
  }
 }
}
function openEditor(r){
 editing=r?.node||selected;
 $('subject').value=(r?.kind==='in'?'Re · ':'')+(r?.title||'');$('room').value=r?.room||'';
 $('body').value=r?.kind==='in'?'':(r?.body||'');
 $('composeError').textContent='';$('address').textContent='Кому · '+display(profiles().find(n=>n.id===editing));
 $('compose').hidden=false;document.body.classList.add('writing');$('compose').scrollTop=0
}
function hide(){document.body.classList.remove('writing');$('compose').hidden=true}
bind('new',()=>openEditor());
bind('close',()=>{if(!saving&&(!$('body').value&&!$('subject').value||confirm('Закрыть редактор без сохранения?')))hide()});
$('pc').onchange=()=>{selected=$('pc').value;tab=selected?'in':'draft';render()};
function scanned(qr){$('qr').value=qr;$('join').click()}
bind('scan',()=>MangoPost.scan());
bind('join',async()=>{
 if(channel)throw Error('Закройте прежний сеанс');
 const qr=$('qr').value.trim();$('qr').value='';
 if(!/^mangobridge:\/\/hub\/[0-9.]+\/\d+\/[0-9a-f]{64}\/[\w-]{43}$/.test(qr))throw Error('Проверьте код');
 if(!confirm('Подключить почту к '+qr.split('/')[3]+'? После выдачи разрешения компьютер получит адресованные ему исходящие.'))return;
 const v=await native('join',{qr});channel=v.label;current='';turn++;render();report('Проверка разрешений…');sync()
});
bind('leave',async()=>{turn++;channel=current='';render();report('Сеанс завершён');await native('leave').catch(()=>{})});
bind('retry',()=>{if(channel)return sync();$('instructions').open=true;$('instructions').scrollIntoView({block:'nearest'})});
for(const k of ['in','draft','out'])bind(k,()=>{tab=k;render()});
for(const k of ['save','send'])bind(k,async()=>{
 if(saving)return;
 const v={id:id(),node:editing,title:$('subject').value.trim(),room:$('room').value.trim(),body:$('body').value.trim(),at:new Date().toISOString(),kind:k==='save'?'draft':'out'};
 if(!v.title||!v.body||v.title.length>150||v.body.length>12000)throw Error('Нужны тема до 150 знаков и текст до 12 000 знаков');
 if(/[\0-\x08\x0b-\x1f\u202a-\u202e\u2066-\u2069]/.test(v.title+v.body))throw Error('Уберите управляющие символы из текста');
 if(k==='send'&&!v.node){
  if(!current)throw Error('Подключите нужный ПК по QR или сохраните черновик');
  if(!confirm('Передать локальный черновик в '+display(profiles().find(x=>x.id===current))+'?'))return;
  v.node=current
 }
 saving=true;
 try{await update(d=>{d.rows.unshift(v);d.last=v.node});selected=v.node;tab=v.kind;hide();render();sync()}
 finally{saving=false}
});
async function sync(){
 if(!state||!channel||busy||document.hidden)return;
 busy=true;const ticket=turn;
 try{
  const v=await native('status');if(ticket!==turn)return;
  if(!v.rights.mail){current='';report('Разрешите «Почта» на ПК');render();return}
  const generation=v.generation.mail;
  if(!current){
   const info=await native('exchange',{generation,probe:true});if(ticket!==turn)return;
   if(!/^[0-9a-f]{32}$/.test(info.node))throw Error('Проверьте профиль на ПК');
   const label=info.account?[info.account,info.project].filter(Boolean).join(' / '):'Компьютер';
   await update(d=>{
    let item=d.nodes.find(x=>x.id===info.node);
    if(item&&item.profile&&item.profile!==info.profile)throw Error('Mango ID этого проекта изменился');
    const fields={id:info.node,label,profile:info.profile||''};
    if(!item)d.nodes.push(fields);else Object.assign(item,fields);d.last=info.node
   });
   if(ticket!==turn)return;
   current=selected=info.node;tab='in';render()
  }
  const node=current,ack=state.acks.filter(x=>x.node===node).slice(0,100).map(x=>x.id);
  const send=state.rows.filter(r=>r.kind==='out'&&r.node===node&&!r.delivered).reverse().slice(0,12);
  const res=await native('exchange',{node,generation,send,ack});
  if(ticket!==turn)return;
  if(res.node!==node)throw Error('Выбран другой профиль');
  if(res.ack.length||res.items.length||ack.length)await update(d=>{
   d.acks=d.acks.filter(x=>x.node!==node||!ack.includes(x.id));
   for(const r of d.rows)if(r.kind==='out'&&r.node===node&&res.ack.includes(r.id))r.delivered=true;
   for(const m of res.items){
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
 if(!selected&&state.rows.length)tab='draft';render();setInterval(sync,4500);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()})
}).catch(e=>$('error').textContent=e.message);
