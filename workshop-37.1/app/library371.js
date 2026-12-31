'use strict';
window.MangoLocal=(()=>{
 const op=(op,data={},binary=false)=>hub('local',{request:{op,...data}},binary);
 const val=k=>$(k).value.trim(),put=(k,t)=>$(k).textContent=t;
 const tag=t=>node('span',t,'l-tag'),row=(...items)=>{const r=node('div','','row');r.append(...items);return r};
 const empty=(title,s='')=>{const n=node('div','','l-empty');n.append(node('b',title),node('span',s));return n};
 const card=(title,hint,fn,active=false)=>{const b=button(title,fn,'l-card'+(active?' active':''));b.append(node('small',hint));return b};
 const choice=(title,hint='',checked=false)=>{
  const label=node('label','','l-check'),c=node('input'),span=node('span',title);c.type='checkbox';c.checked=checked;
  if(hint)span.append(node('small',hint));label.append(c,span);return [label,c]
 };
 const edit=(title,multi=false)=>{const n=node(multi?'textarea':'input');n.placeholder=title;n.setAttribute('aria-label',title);if(multi)n.rows=4;return n};
 const only=(s,needle)=>s.toLowerCase().includes(needle.toLowerCase());
 const reader=async(f,limit)=>{if(!f||f.size>limit)throw Error('Проверьте размер файла');return b64(new Uint8Array(await f.arrayBuffer()))};
 const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
 let data,version=0,currentPage='',writing=false;
 const sections=['library','lessons','inbox'];
 async function refreshData(){
  if(!state37){for(let t=0;!state37&&t<80;t++)await new Promise(r=>setTimeout(r,75))}
  if(!state37)throw Error('Нет соединения с центром');
  const v=++version,next=await op('state');if(v===version)data=next;return next
 }
 function navigate(page){
  if(currentPage==='lessons'&&page!=='lessons')pauseMedia();
  currentPage=page;if(!sections.includes(page))return;
  guard(async()=>{await refreshData();if(page!==currentPage||!data)return;
   if(page==='library')drawNotes();else if(page==='inbox')mail();else courses()
  })()
 }
 function safeClick(k,fn){
  click(k,async()=>{if(writing||!data)return;writing=true;$(k).disabled=true;
   try{await fn()}finally{writing=false;$(k).disabled=false}
  })
 }
 let active='',dirty=false,base='',clips=[];
 const title=n=>n.path.replace(/\.md$/i,'');
 function tags(t){return [...new Set(Array.from(t.matchAll(/(?:^|\s)#([\p{L}\p{N}_/-]+)/gu),m=>m[1]))]}
 let graphFor=null,edges,byPath,byTitle;
 function indexNotes(){
  if(graphFor===data.notes)return;
  graphFor=data.notes;edges=new Map();byPath=new Map();byTitle=new Map();
  for(const a of data.notes){
   const key=title(a).toLowerCase(),name=key.split('/').pop();
   byPath.set(key,a.id);byTitle.set(name,byTitle.has(name)?null:a.id)
  }
 }
 function links(n){
  indexNotes();if(edges.has(n.id))return edges.get(n.id);
  const result=new Set();
  for(const m of n.body.matchAll(/\[\[([^\]\n|#]+)[^\]\n]*\]\]|\]\(([^)\n]+\.md)(?:#[^)\n]*)?\)/gi)){
   let k=m[1]||m[2];try{k=decodeURIComponent(k)}catch{}
   const name=k.trim().replace(/\.md$/i,'').toLowerCase(),path=title(n).split('/').slice(0,-1);
   for(const segment of name.split('/')){if(segment==='..')path.pop();else if(segment!=='.')path.push(segment)}
   const relative=path.join('/').toLowerCase();
   const dest=byPath.get(relative)||byPath.get(name)||byTitle.get(name);
   if(dest)result.add(dest)
  }
  edges.set(n.id,result);return result
 }
 function chooseNote(n,force=false){
  if(!force&&dirty&&!confirm('Закрыть несохранённый текст заметки?'))return false;
  active=n?.id||'';base=n?.rev||'';dirty=false;
  $('lPath').value=n?.path||'';$('lBody').value=n?.body||'';
  put('lHeading',n?'Редактор заметки':'Новая заметка');put('lStatus',n?when(n.at):'');
  drawNotes();return true
 }
 function drawNotes(){
  if(!data)return;
  const notes=data.notes,q=val('lFind'),filtered=notes.filter(n=>only(n.path+'\n'+n.body,q));
  const current=notes.find(n=>n.id===active);
  if(!dirty&&current&&base!==current.rev){chooseNote(current,true);return}
  put('lCount',filtered.length+' / '+notes.length);
  $('lList').replaceChildren(...filtered.map(n=>card(title(n),when(n.at),()=>{if(chooseNote(n))$('lEditor').scrollIntoView({block:'nearest'})},active===n.id)));
  if(!filtered.length)$('lList').append(empty(q?'Совпадений нет':'Первый документ','Создайте заметку или выберите папку с Markdown.'));
  $('lTags').replaceChildren(...[...new Set(notes.flatMap(n=>tags(n.body)))].slice(0,70).map(t=>button('#'+t,()=>{$('lFind').value=q==='#'+t?'':'#'+t;drawNotes()})));
  const box=$('lLinks');box.replaceChildren();
  if(current){
   const direct=links(current);
   for(const [label,items] of [['Из этой заметки',notes.filter(n=>direct.has(n.id))],['Обратные ссылки',notes.filter(n=>links(n).has(current.id))]]){
    box.append(node('h3',label+' · '+items.length),...items.map(n=>button(title(n),()=>chooseNote(n),'l-card')))
   }
  }else box.append(node('p','Откройте заметку, чтобы увидеть входящие и исходящие ссылки.'));
  clips=[];$('lClips').replaceChildren();
  for(const n of (q?filtered:current?[current]:[])){
   const parts=n.body.split(/\n(?=#{1,6}\s)/g);
   for(const part of parts){
    if(clips.length>=120)break;
    if(q&&!only(n.path+'\n'+part,q))continue;
    const h=part.match(/^#{1,6}\s+([^\n]+)/)?.[1]||'Начало';
    for(let i=0;i<part.length&&clips.length<120;i+=2000){
     const chunk=part.slice(i,i+2000);if(q&&!only(n.path+'\n'+h+'\n'+chunk,q))continue;
     const ref=n.path+' · '+h+(part.length>2000?' · '+(1+i/2000):'');
     const [item,c]=choice(ref,chunk.slice(0,210)+(chunk.length>210?'…':''));
     if(chunk.length>210){const details=node('details');details.append(node('summary','Показать фрагмент полностью'),node('pre',chunk));$('lClips').append(item,details)}
     else $('lClips').append(item);
     clips.push([c,ref+'\n'+chunk])
    }
   }
  }
  if(!clips.length)$('lClips').append(node('p','Откройте заметку или найдите фрагмент в базе.'));
  if(clips.length===120)$('lClips').append(node('small','Показаны первые 120 фрагментов. Уточните поиск.'));
  $('lEvents').replaceChildren(...data.log.map(x=>info(x.message,when(x.at))));
  if(!data.log.length)$('lEvents').append(node('p','Здесь появятся записи проекта.'));
 }
 $('lFind').oninput=drawNotes;
 for(const k of ['lPath','lBody'])$(k).oninput=()=>{dirty=true;put('lStatus','Есть несохранённые изменения')};
 window.addEventListener('beforeunload',e=>{if(dirty||mailDirty||uploading){e.preventDefault();e.returnValue=true}});
 safeClick('lSave',async()=>{
  const path=val('lPath'),body=$('lBody').value;
  const v=await op('note',{path,body,base:data.notes.find(n=>n.id===active)?.path===path?base:''});
  await refreshData();
  if(body===$('lBody').value&&path===val('lPath'))chooseNote(data.notes.find(n=>n.id===v.id),true);
  notice(v.conflict?'Заметка менялась в другой копии. Обе версии сохранены.':'Заметка сохранена')
 });
 click('lDownload',()=>{const path=val('lPath').split('/').pop()||'Заметка';return txt(path.replace(/\.md$/i,'')+'.md',$('lBody').value)});
 click('lNew',()=>{if(data&&chooseNote(null))$('lPath').focus()});
 click('lForward',()=>MangoFactory.intake('Обработай выбранные материалы и укажи источники',clips.filter(([c])=>c.checked).map(x=>x[1]).join('\n\n')));
 click('lJournal',()=>txt('Mango-журнал.md','# Журнал проекта\n\n'+data.log.map(x=>'- '+when(x.at)+' · '+x.message).join('\n')));
 for(const [b,k] of [['lImport','lFiles'],['lFolder','lDir']]){
  click(b,()=>$(k).click());$(k).onchange=guard(async()=>{
   const files=[...$(k).files];$(k).value='';
   const accepted=files.filter(f=>/\.md$/i.test(f.name)&&!(f.webkitRelativePath||f.name).split('/').some(p=>/^\.|^(?:private|личное|секреты|приватное|node_modules|secrets|__pycache__)$/i.test(p)));
   if(!accepted.length||accepted.length>500||accepted.reduce((s,f)=>s+f.size,0)>8*1024**2)throw Error('Выберите до 500 открытых файлов Markdown общим размером до 8 МиБ.');
   if(!confirm('Импортировать '+accepted.length+' файлов в базу? Пропущено '+(files.length-accepted.length)+'. Исходники останутся на месте.'))return;
   const items=[];
   for(const f of accepted){
    const path=f.webkitRelativePath?f.webkitRelativePath.split('/').slice(1).join('/'):f.name;
    const body=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer());
    if(body.trim())items.push({path,body})
   }
   if(!items.length)throw Error('Все заметки пустые');
   const r=await op('vault',{items});await refreshData();drawNotes();notice(r.message)
  })
 }
 async function result(j){
  const name='Итоги/'+j.id.slice(0,12)+'.md',body='# '+j.factory.name+'\n\n'+j.title+'\n\n'+j.steps.map(s=>'## '+s.role+'\n\n'+s.answer).join('\n\n');
  if(!confirm('Сохранить показанные ответы в базе знаний проекта?'))return;
  const v=await op('note',{path:name,body});
  await refreshData();if(chooseNote(data.notes.find(n=>n.id===v.id)))show('library')
 }
 const cats=['Личные','Проекты','Согласование'],tabs=['Все',...cats,'Конференции','Исходящие','Черновики','Контакты','Календарь','Фильтры'];
 let checking=false;
 function mayPoll(){return data&&currentPage==='inbox'&&!writing&&!pending&&!document.hidden&&$('pWrite').hidden&&tabs.indexOf(tab)<7}
 setInterval(async()=>{
  if(checking||!mayPoll())return;
  checking=true;
  try{
   const stamp=data.stamp;
   if((await op('changed',{stamp})).changed&&mayPoll()&&stamp===data.stamp){
    await refreshData();if(mayPoll())mail()
   }
  }catch(e){if(mayPoll())notice(e.message,true)}finally{checking=false}
 },4200);
 let tab='Все',chosen='',draft=null,mailDirty=false,pending,checks=[];
 const stateName=m=>({in:m.cat,draft:'Черновик',out:'Ожидает доставки',sent:'Доставлено'})[m.state];
 function strictTime(m){return m.date||when(m.at)}
 function delivery(){
  if(!data||!state37||currentPage!=='inbox')return;
  const phones=state37.devices.filter(a=>a.rights.mail&&a.last<16);
  const pending=data.mail.filter(m=>m.state==='out'&&m.device).length;
  const received=data.mail.filter(m=>m.state==='in'&&!m.seen).length;
  const text=phones.length?'Почта на связи · '+phones.map(v=>v.label).join(', '):state37.user==='guest'?'Локальная почта · войдите для связи с телефоном':!state37.lan?'Только на этом ПК':'Ожидаем телефон';
  const bar=$('pDelivery');
  bar.classList.toggle('online',!!phones.length);
  const line=[text,'Не прочитано · '+received,pending?'Ждут связи · '+pending:'Очередь телефона пуста'];
  const paired=phones.filter(a=>a.mailId&&data.devices.some(x=>x.id===a.mailId));
  const key=JSON.stringify([line,paired.map(a=>a.mailId),!$('pWrite').hidden]);
  if(bar.dataset.last!==key){
   bar.dataset.last=key;
   bar.replaceChildren(...line.map(t=>node('span',t)));
   if($('pWrite').hidden)for(const a of paired){
    const nonce=Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
    const test=button(paired.length===1?'Отправить тест':'Тест · '+a.label+' '+a.mailId.slice(0,5),async()=>{
     if(writing||!$('pWrite').hidden)return;
     const name=a.label+' · '+a.mailId.slice(0,7);
     if(!confirm('Отправить проверочное письмо на '+name+'?'))return;
     writing=true;test.disabled=true;
     try{
      const v=await op('submit',{nonce,device:a.mailId,requireConnected:a.device,title:'Проверка доставки',sender:'Mango 37.1',body:'Связь с компьютером работает. Это письмо сохранено на телефоне. Для проверки обратного направления нажмите «Ответить».'});
      chosen=v.id;tab='Исходящие';$('pRoom').value='';$('pFind').value='';
      bar.dataset.last='';await refreshMail()
     }finally{writing=false;test.disabled=false}
    });
    bar.append(test)
   }
  }
 }
 function mail(){
  delivery();
  const group=$('pRoom').value;
  fill('pRoom',[['','Все темы'],...data.rooms.map(r=>[r,r])],group);
  $('pTabs').replaceChildren(...tabs.map(t=>button(t,()=>{tab=t;chosen='';$('pRoom').value='';$('pFind').value='';mail()},tab===t?'active':'')));
  $('pAreas').replaceChildren(...data.rooms.map(r=>new Option(r,r)));
  $('pToList').replaceChildren(...data.contacts.map(c=>new Option(c.name,c.address)));
  const other=tabs.indexOf(tab)>=7;
  $('pGrid').hidden=other;$('pOther').hidden=!other;
  if(other)tools();else renderMail()
 }
 const belongs=m=>tab==='Исходящие'?['sent','out'].includes(m.state):tab==='Черновики'?m.state==='draft':tab==='Конференции'?!!m.room&&m.state!=='draft':m.state==='in'&&(tab==='Все'||tab===m.cat);
 function renderMail(){
  const q=val('pFind'),area=$('pRoom').value;
  const items=data.mail.filter(m=>belongs(m)&&(!area||m.room===area)&&only([m.title,m.sender,m.to,m.body,m.room].join('\n'),q));
  const current=items.find(m=>m.id===chosen)||items[0];chosen=current?.id||'';
  const box=$('pList');box.replaceChildren(...items.map(m=>{
   const btn=button('',async()=>{
    chosen=m.id;
    if(!m.seen&&m.state==='in'){await op('mark',{id:m.id,seen:true});m.seen=true;delivery()}
    renderMail()
   },'l-card message'+(chosen===m.id?' active':''));
   const title=node('b',m.title),sender=node('span',m.sender),who=node('div','','from');
   who.append(sender,node('time',new Date(m.at).toLocaleTimeString('ru',{hour:'2-digit',minute:'2-digit'})));
   const line=node('span','','subject');
   line.append(who,title,node('small',(m.room?'#'+m.room+' · ':'')+stateName(m)));
   const avatar=node('span',m.sender.slice(0,1).toUpperCase(),'initial');
   btn.append(avatar,line);btn.classList.toggle('unread',!m.seen);btn.setAttribute('aria-pressed',String(chosen===m.id));
   return btn
  }));
  if(!items.length)box.append(empty('Здесь пока пусто','Откройте пакет или создайте сообщение.'));
  const panel=$('pRead');panel.replaceChildren();
  if(!current){panel.append(empty('Локальная почта','Входящие, черновики и подтверждения хранятся в этом проекте.'));return}
  const m=current;
  panel.append(row(tag(stateName(m)),node('small',strictTime(m))),node('h2',m.title),node('p',m.sender+(m.to?' → '+m.to:'')+(m.room?' · #'+m.room:'')),node('pre',m.body));
  if(m.state==='out'&&m.device)panel.append(node('p','Письмо уйдёт автоматически, когда на телефоне будет открыта «Mango Почта» с разрешением на обмен.','p-tip'));
  const actions=row(button('В фабрику',()=>MangoFactory.intake(m.title,m.body||m.title)),button('В заметки',async()=>{
   const v=await op('note',{path:'Почта/'+m.id.slice(0,12)+'.md',body:'# '+m.title+'\n\n'+m.sender+'\n\n'+m.body});
   await refreshData();if(chooseNote(data.notes.find(n=>n.id===v.id)))show('library')
  }));
  if(m.state==='in'){
   if(m.body?.startsWith('Mango CRM 37.3\n'))actions.prepend(button('Проверить заявку',()=>MangoBusiness.receive(m.body)));
   actions.prepend(button('Ответить',()=>compose(null,m),'primary'));
   const s=node('select');s.setAttribute('aria-label','Переместить в папку');s.replaceChildren(...cats.map(x=>new Option(x,x)));s.value=m.cat;
   s.onchange=guard(async()=>{await op('mark',{id:m.id,cat:s.value,seen:true});await refreshMail()});actions.append(s);
   if(m.ref)actions.append(button('Выгрузить квитанцию',()=>exportPost([m.id])));
   if(m.address)actions.append(button('В контакты',async()=>{await op('contact',{name:m.sender.slice(0,100),address:m.address});await refreshMail();notice('Контакт добавлен')}));
  }else if(m.state==='draft'){
   actions.prepend(button('Редактировать',()=>compose(m),'primary'));
   actions.append(button('Удалить черновик',async()=>{
    if(confirm('Удалить только этот черновик?')){await op('dropDraft',{id:m.id,rev:m.rev,confirm:true});await refreshMail()}
   }))
  }else if(!m.device)actions.append(button('Скачать пакет',()=>exportPost([m.id])));
  actions.append(button('Проверить письмо',()=>MangoGuard376.desktop({text:[m.title,m.body].join('\n')})));
  if(m.delivered)panel.append(node('p','Подтверждено · '+when(m.delivered)));
  panel.append(actions);
  m.files.forEach((f,i)=>attach(panel,f,()=>op('attachment',{id:m.id,index:i})));
 }
 async function exportPost(ids){
  if(!ids.length)throw Error('Нет ожидающих пакетных сообщений');
  await download('Mango-'+Date.now()+'.mpost',await op('export',{ids},true))
 }
 function attach(box,f,load){
  const details=node('details'),summary=node('summary',f.name+' · '+f.size+' Б');
  const result=node('small','');result.setAttribute('aria-live','polite');result.dataset.verdict='pending';
  summary.append(result);details.append(summary);
  const session={...ctx37};
  const current=()=>details.isConnected&&session.user===ctx37.user&&session.epoch===ctx37.epoch;
  let pending;
  function scan(){
   if(!pending)pending=(async()=>{
    result.textContent=' · Проверяю…';
    try{
     const file=await load();
     if(!current())return;
     const b=bytes(file.data),input=new File([b],f.name),verdict=await MangoGuard376.attachment(input);
     if(!current())return;
     if(!verdict.r.hash||verdict.r.hash!==file.digest||file.digest!==f.digest)throw Error('Вложение изменилось. Откройте письмо повторно.');
     const status=verdict.blocked?'blocked':verdict.r.level;
     result.dataset.verdict=status;
     result.textContent=' · '+({blocked:'Карантин',high:'Высокий риск',warn:'Нужна проверка',unknown:'Неполная проверка',info:'Нет совпадений'})[status];
     return {file,b,input,verdict};
    }catch(e){
     if(current()){result.dataset.verdict='unknown';result.textContent=' · Не проверено'}
     throw e;
    }
   })().finally(()=>{pending=null});
   return pending;
  }
  details.ontoggle=guard(async()=>{
   if(!details.open){details.replaceChildren(details.firstElementChild);return}
   if(details.children.length>1)return;
   const checked=await scan();
   if(!checked||!details.open||!current()||details.children.length>1)return;
   const {file,b,input,verdict}=checked;
   details.append(button('Проверить вложение',()=>MangoGuard376.desktop({file:input})));
   if(verdict.blocked){details.append(node('p','Карантин · доступ к вложению заблокирован.'));return}
   if(verdict.r.level!=='info'){
    details.append(node('p','Предпросмотр отключён. '+verdict.r.reasons.join(' ')));
    return;
   }
   if(verdict.r.document?.text)details.append(node('pre',verdict.r.document.text.slice(0,8000),'p-document381'));
   else if(b.length<=500000&&/\.(txt|md|csv|log|json)$/i.test(f.name))details.append(node('pre',new TextDecoder().decode(b).slice(0,8000)));
   else if(b.length<=2*1024**2&&(/\.(png|jpe?g)$/i.test(f.name))&&(file.data.startsWith('iVBORw0KGgo')||file.data.startsWith('/9j/'))){
    const img=node('img');img.alt=f.name;img.src='data:image/'+(file.data.startsWith('/9j/')?'jpeg':'png')+';base64,'+file.data;details.append(img)
   }else details.append(node('p','Предпросмотр содержимого недоступен. Проверьте отправителя перед сохранением.'));
   details.append(node('small','SHA-256 · '+file.digest),button('Сохранить как .bin',async()=>{
    const v=await MangoGuard376.attachment(input);
    if(!current()||!details.open||v.blocked||v.r.level!=='info'||v.r.hash!==file.digest)
     throw Error('Доступ ограничен. Повторите проверку вложения.');
    await download(f.name+'.bin',b)
   }))
  });
  box.append(details);
  // Scan a selected message, not every entry in a large imported mailbox.
  // Discard stale callbacks when the user changes the visible letter or profile.
  if(box===$('pRead'))setTimeout(()=>{
   if(current()&&currentPage==='inbox'&&result.dataset.verdict==='pending'&&!details.open)
    scan().catch(()=>{ /* Status is shown on the closed attachment. */ });
  },200);
 }
 async function refreshMail(){await refreshData();mail()}
 $('pFind').oninput=renderMail;$('pRoom').onchange=()=>{if($('pRoom').value)tab='Конференции';mail()};
 click('pRefresh',refreshMail);click('pImport',()=>$('pFile').click());
 click('pPack',()=>exportPost(data.mail.filter(m=>m.state==='out'&&!m.device).map(m=>m.id)));
 click('pAddRoom',async()=>{const name=prompt('Название конференции');if(name){await op('room',{name});tab='Конференции';await refreshMail();$('pRoom').value=name.trim();renderMail()}});
 let nonce='';
 function compose(m=null,reply=null){
  if(mailDirty&&!confirm('Заменить несохранённый текст сообщения?'))return;
  draft=m;mailDirty=false;nonce="";
  const area=$('pRoom').value;tab='Все';mail();
  $('pWrite').hidden=false;$('pRead').hidden=true;delivery();
  fill('pCat',cats.map(c=>[c,c]),m?.cat||reply?.cat||(area?'Проекты':cats[0]));
  fill('pDest',[['','Пакет для другого ПК'],...data.devices.map(x=>[x.id,x.label+' · '+x.id.slice(0,7)])],m?.device||reply?.origin||'');
  $('pFrom').value=m?.sender||'Mango';$('pTo').value=m?.to||reply?.address||reply?.sender||'';
  $('pTitle').value=m?.title||(reply?'Re · '+reply.title:'');$('pBody').value=m?.body||'';
  $('pArea').value=m?.room||reply?.room||area;$('pAttach').value='';
  attachmentLabel();$('pWrite').scrollIntoView({block:'nearest'})
 }
 function attachmentLabel(){
  const phone=!!$('pDest').value,previous=draft?.files[0]?.name,selected=$('pAttach').files[0]?.name;
  $('pAttachLabel').hidden=phone;
  put('pOld',phone?
   'На телефон передаётся только текст.'+(selected||previous?' Файл «'+(selected||previous)+'» не будет включён.':'')+
    (previous?' Исходный черновик с вложением останется на ПК.':''):
   previous?(selected?'Будет заменено вложение «'+previous+'».':'Вложение · '+previous):'');
 }
 function closeWriter(){$('pWrite').hidden=true;$('pRead').hidden=false;draft=null;mailDirty=false;delivery()}
 $('pWrite').oninput=()=>{mailDirty=true;nonce=''};
 $('pDest').onchange=$('pAttach').onchange=attachmentLabel;
 async function draftText(title,body){
  if(mailDirty&&!confirm('Заменить несохранённый текст открытого письма?'))return;
  await refreshData();mailDirty=false;show('inbox');compose();
  $('pTitle').value=title.slice(0,150);$('pBody').value=body.slice(0,12000);mailDirty=true;
  if(body.length>12000)notice('В письмо включены первые 12 000 знаков')
 }
 click('pNew',()=>compose());click('pCancel',()=>{if(!mailDirty||confirm('Закрыть сообщение без сохранения?'))closeWriter()});
 async function write(send){
  const f=$('pAttach').files[0],device=val('pDest');
  // Switching to phone delivery must not erase the only draft containing an attachment.
  const separate=device&&draft?.files.length;
  if(device&&(f||separate)&&!confirm((send?'Добавить в исходящие':'Сохранить')+' только текст без файла?'+
    (separate?' Исходный черновик с вложением останется на ПК.':'')))return;
  const source=separate?null:draft;
  const params={draft:source?.id,rev:source?.rev,device,to:val('pTo'),sender:val('pFrom'),room:val('pArea'),cat:val('pCat'),title:val('pTitle'),body:val('pBody')};
  $('pWrite').inert=true;$('pNew').disabled=true;
  try{
   if(f&&!device)params.file={name:f.name,data:await reader(f,4194304)};
   else if(source?.files.length&&!device)params.copyFiles=source.id;
   if(!nonce)nonce=Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
   const v=send?await op('submit',{...params,nonce}):await op('draft',params);
   tab=send?'Исходящие':'Черновики';chosen=v.id;$('pRoom').value='';$('pFind').value='';closeWriter();await refreshMail();notice(send?'Добавлено в исходящие':'Черновик сохранён')
  }finally{$('pWrite').inert=false;$('pNew').disabled=false}
 }
 safeClick('pSave',()=>write(false));safeClick('pSend',()=>write(true));
 async function preview(){
  const packet=pending;if(!packet)return;
  const encoding=packet.encoding=val('pCodec');checks=[];$('pItems').replaceChildren();$('pApply').disabled=true;
  const items=await op('preview',packet);if(encoding!==packet.encoding||packet!==pending)return;
  $('pApply').disabled=false;
  if(packet!==pending)return;
  $('pPreview').hidden=false;$('pCharset').hidden=!/\.(zip|qwk)$/i.test(packet.name);
  put('pSummary',packet.name+' · записей '+items.length+'. Примите только доверенные сообщения и квитанции.');
  checks=[];$('pItems').replaceChildren();
  for(const m of items){
   const [line,c]=choice(m.title,[m.sender,m.date,m.room,m.place,m.body?.slice(0,320)].filter(Boolean).join(' · '),true);
   checks.push(c);$('pItems').append(line);
   for(const f of m.files||[])attach($('pItems'),f,async()=>f)
  }
  $('pPreview').scrollIntoView({block:'nearest'})
 }
 function resetPreview(){pending=null;checks=[];$('pItems').replaceChildren();$('pPreview').hidden=true}
 $('pFile').onchange=guard(async()=>{const f=$('pFile').files[0];$('pFile').value='';if(!f)return;resetPreview();pending={name:f.name,payload:await reader(f,8388608)};await preview()});
 $('pCodec').onchange=guard(preview);click('pClose',resetPreview);click('pNone',()=>checks.forEach(c=>c.checked=false));
 safeClick('pApply',async()=>{
  const selected=checks.flatMap((c,i)=>c.checked?[i]:[]);
  if(!selected.length)throw Error('Отметьте записи для импорта');
  const v=await op('import',{...pending,selected});tab=/\.ics$/i.test(pending.name)?'Календарь':'Все';chosen='';$('pRoom').value='';$('pFind').value='';
  resetPreview();await refreshMail();notice(v.count?v.message:'Новых записей нет. Повторы пропущены.')
 });
 function tools(){
  const box=$('pOther');box.replaceChildren(node('h2',tab));
  const a=edit(tab==='Контакты'?'Имя':tab==='Календарь'?'Событие':'Слово или фраза');
  const b=edit('Адрес или имя узла'),picker=node('select'),desc=edit('Описание',true),existing=choice('Применить также к полученным сообщениям');
  if(tab==='Календарь')b.type='datetime-local';
  const kind=tab==='Фильтры'?'rules':tab==='Календарь'?'calendar':'contacts';
  if(kind==='rules'){
   picker.replaceChildren(...cats.map(x=>new Option(x,x)));box.append(node('p','Поиск по отправителю, теме, тексту и конференции. Первым срабатывает последнее добавленное правило.'),a,picker,existing[0])
  }else{box.append(row(a,b));if(kind==='calendar')box.append(desc)}
  box.append(button('Добавить',async()=>{
   const args=kind==='rules'?['rule',{word:a.value,cat:picker.value,existing:existing[1].checked}]:kind==='calendar'?['event',{title:a.value,date:b.value,body:desc.value}]:['contact',{name:a.value,address:b.value}];
   await op(...args);await refreshMail()
  },'primary'));
  const list=[...data[kind]];if(kind==='calendar')list.sort((a,b)=>a.date.localeCompare(b.date));
  for(const item of list){
   const n=node('div','','l-entry');
   if(kind==='rules')n.append(node('b',item.word+' → '+item.cat));
   if(kind==='contacts')n.append(node('b',item.name),node('p',item.address),button('Написать',()=>compose({to:item.address,files:[]})));
   if(kind==='calendar')n.append(tag(item.date),node('h3',item.title),node('p',[item.place,item.end&&'Окончание · '+item.end,item.body,item.repeat&&'Правило повторения · '+item.repeat].filter(Boolean).join('\n')),button('В фабрику',()=>MangoFactory.intake(item.title,item.date+'\n'+item.body)));
   n.append(button('Удалить',async()=>{if(confirm('Удалить эту запись?')){await op('remove',{list:kind,id:item.id,confirm:true});await refreshMail()}},'plain'));
   box.append(n)
  }
 }
 let course='',lesson='',pdf=null,media=null,pg=1,session=0,renderId=0,uploading=false,abort=false;
 const selectedCourse=()=>data?.courses.find(x=>x.id===course);
 const currentLesson=()=>selectedCourse()?.lessons.find(x=>x.id===lesson);
 const courseArgs=()=>({course,lesson,position:media?Math.floor(media.currentTime):pg});
 function point(n,isPDF){return isPDF?'Стр. '+n:[Math.floor(n/3600),Math.floor(n%3600/60),n%60].map(x=>String(x).padStart(2,'0')).join(':')}
 function pauseMedia(){if(media)media.pause()}
 function closeMedia(){
  ++session;++renderId;
  if(pdf)pdf.destroy().catch(()=>{});pdf=null;
  if(media){const v=media;media=null;v.onpause=v.ontimeupdate=v.onerror=null;v.pause();v.removeAttribute('src');v.load()}
  lesson='';pg=1;put('cTitle','Выберите урок');put('cAt','');
  $('cPlayer').replaceChildren();$('cForm').replaceChildren();$('cActions').hidden=true
 }
 function courses(){
  if(!selectedCourse()){closeMedia();course=data.courses[0]?.id||''}
  const c=selectedCourse();
  const sources=data.courses.filter(v=>v.id!==course).flatMap(v=>v.lessons.map(l=>[v.id+'/'+l.id,v.name+' · '+l.name]));
  fill('cReuse',sources,$('cReuse').value);$('cCopy').disabled=!c||!sources.length;
  const done=c?.lessons.filter(l=>l.done).length||0;
  $('cMeter').max=c?.lessons.length||1;$('cMeter').value=done;
  put('cFinished','Завершено '+done+' из '+(c?.lessons.length||0));
  put('cDone',currentLesson()?.done?'Возобновить':'Завершить урок');
  fill('cPick',data.courses.map(v=>[v.id,v.name]),course);$('cAdd').disabled=!c;
  $('cList').replaceChildren(...(c?.lessons||[]).map(l=>card((l.done?'✓ ':'')+l.name,(l.blob?'Общий файл · ':'')+point(l.position,l.kind==='pdf')+' · '+(l.size/1048576).toFixed(1)+' МиБ',()=>openMedia(l),l.id===lesson)));
  if(!c?.lessons.length)$('cList').append(empty(c?'Загрузите первый урок':'Создайте первый курс','Используйте свои материалы. Сеть не требуется.'));
  if(!currentLesson())$('cPlayer').replaceChildren(empty('Ваше место для занятий','Добавьте видео или PDF. Главы, заметки и карточки будут связаны с местом в уроке.'));
  const cards=data.cards.filter(x=>x.course===course),due=cards.filter(x=>x.due<=Date.now()/1000);
  put('cDue','На сегодня · '+due.length+' из '+cards.length);$('cReview').disabled=!due.length;$('cDeck').disabled=!cards.length;
  const l=currentLesson();if(!l)return;
  $('cChapters').replaceChildren(...[...l.marks].sort((x,y)=>x.at-y.at).map(m=>{
   const n=row(button(point(m.at,l.kind==='pdf')+' · '+m.title,()=>jump(m.at)));
   if(m.note)n.append(button('К заметке',()=>{if(chooseNote(data.notes.find(v=>v.id===m.note)))show('library')},'plain'));
   return n
  }))
 }
 async function storePosition(){
  if(!lesson)return;
  const p=courseArgs(),v=currentLesson();
  if(v&&Number.isFinite(p.position)&&v.position!==p.position){await op('position',p);v.position=p.position}
 }
 async function jump(position){
  if(media){media.currentTime=position;put('cAt',point(position,false));await storePosition();return}
  if(!pdf)return;
  const n=Math.max(1,Math.min(position||1,pdf.numPages)),rev=++renderId,doc=pdf;
  const page=await doc.getPage(n);if(rev!==renderId)return;
  const unit=page.getViewport({scale:1}),scale=Math.min(1.8,1500/Math.max(unit.width,unit.height));
  const view=page.getViewport({scale}),canvas=node('canvas');canvas.width=view.width;canvas.height=view.height;
  await page.render({canvasContext:canvas.getContext('2d'),viewport:view}).promise;
  if(rev!==renderId)return;pg=n;
  const field=edit('Страница');field.type='number';field.min=1;field.max=doc.numPages;field.value=pg;
  field.onchange=guard(()=>jump(+field.value));
  const bar=row(button('Назад',()=>jump(pg-1)),field,node('small','из '+doc.numPages),button('Дальше',()=>jump(pg+1)));
  bar.classList.add('l-pager');$('cPlayer').replaceChildren(bar,canvas);put('cAt',point(pg,true));
  await storePosition()
 }
 async function openMedia(l){
  if(currentLesson())await storePosition();
  closeMedia();const stamp=session;lesson=l.id;courses();put('cTitle',l.name);put('cPlayer','Загрузка…');
  const args={course,id:l.id};
  try{
   if(l.kind==='pdf'){
    const lib=await import('./pdf.min.mjs');lib.GlobalWorkerOptions.workerSrc='/pdf.worker.min.mjs';
    const raw=await op('mediaOpen',args,true);
    const doc=await lib.getDocument(MangoImport380.pdfOptions(raw)).promise;
    if(stamp!==session){await doc.destroy();return}
    pdf=doc;await jump(l.position)
   }else{
    const v=await op('mediaOpen',args);if(stamp!==session)return;
    const player=node('video');media=player;player.controls=true;player.preload='metadata';player.playsInline=true;
    let last=0;
    player.onloadedmetadata=()=>{if(l.position<player.duration)player.currentTime=l.position};
    player.onerror=()=>notice('Видео не открылось. Проверьте кодек или откройте урок заново.',true);
    player.ontimeupdate=()=>{if(media!==player)return;put('cAt',point(Math.floor(player.currentTime),false));if(Date.now()-last>12000){last=Date.now();guard(storePosition)()}};
    player.onpause=guard(storePosition);player.src=v.url;$('cPlayer').replaceChildren(player)
   }
   if(stamp===session)$('cActions').hidden=false
  }catch(e){if(stamp===session){closeMedia();put('cPlayer','Материал недоступен или защищён паролем. Проверьте формат.');throw e}}
 }
 safeClick('cCopy',async()=>{
  const [source,original]=val('cReuse').split('/');
  await op('reference',{source,original,course});await refreshData();courses();notice('Добавлено без копирования файла')
 });
 safeClick('cDone',async()=>{
  await op('completion',{course,lesson,done:!currentLesson().done});await refreshData();courses()
 });
 $('cPick').onchange=guard(async()=>{await storePosition();closeMedia();course=val('cPick');$('cTest').replaceChildren();courses()});
 safeClick('cNew',async()=>{const name=prompt('Название курса');if(name){const v=await op('course',{name});await storePosition();closeMedia();course=v.id;$('cTest').replaceChildren();await refreshData();courses()}});
 click('cAdd',()=>$('cFile').click());click('cAbort',()=>{abort=true});
 $('cFile').onchange=guard(async()=>{
  const file=$('cFile').files[0];$('cFile').value='';if(!file||uploading)return;
  uploading=true;abort=false;$('cUpload').hidden=false;$('cPick').disabled=$('cNew').disabled=$('cAdd').disabled=true;
  let id;const target=course;
  try{
   $('cProgress').value=0;id=(await op('mediaStart',{name:file.name,size:file.size,course})).id;
   let offset=0;
   while(offset<file.size&&!abort){
    const data=await reader(file.slice(offset,offset+1048576),1048576);
    offset=(await op('mediaBlock',{id,offset,data})).offset;$('cProgress').value=100*offset/file.size
   }
   if(abort){notice('Копирование отменено');return}
   const v=await op('mediaFinish',{id});id=null;await refreshData();courses();
   if(v.reused)notice(v.cleanup===false?'Урок сохранён. Не удалось убрать временный файл.':'Материал уже есть в библиотеке. Место на диске сохранено.',v.cleanup===false);
   if(course===target&&section37==='lessons')await openMedia(selectedCourse().lessons.find(x=>x.id===v.id))
  }finally{if(id)await op('mediaCancel',{id}).catch(()=>{});uploading=false;$('cUpload').hidden=true;$('cPick').disabled=$('cNew').disabled=$('cAdd').disabled=false}
 });
 for(const [k,mode] of [['cMark','chapter'],['cNote','linkNote'],['cFlash','card']])click(k,()=>{
  pauseMedia();const args=courseArgs(),form=$('cForm'),title=edit(mode==='card'?'Вопрос':'Название'),body=edit(mode==='card'?'Ответ':'Заметка',true);
  form.replaceChildren(tag(point(args.position,!!pdf)),title);
  if(mode!=='chapter')form.append(body);
  form.append(row(button('Сохранить',async e=>{
   e.currentTarget.disabled=true;
   try{
    await op(mode,{...args,title:title.value,body:body.value,q:title.value,answer:body.value});
    form.replaceChildren();await refreshData();courses();notice('Сохранено')
   }finally{e.target.disabled=false}
  },'primary'),button('Закрыть',()=>form.replaceChildren())));title.focus()
 });
 function testCard(){
  const v=data.cards.find(x=>x.course===course&&x.due<=Date.now()/1000),box=$('cTest');
  if(!v){box.replaceChildren(node('p','На сегодня всё готово.'));return}
  async function rate(ok){
   await op('review',{id:v.id,due:v.due,ok,position:v.at,lesson:v.lesson,course:v.course});await refreshData();courses();testCard()
  }
  box.replaceChildren(node('h3',v.q),button('Показать ответ',()=>box.replaceChildren(node('h3',v.q),node('p',v.answer),row(button('Снова',()=>rate(false)),button('Помню',()=>rate(true),'primary')))))
 }
 click('cReview',testCard);
 click('cDeck',async()=>{if(confirm('Создать в Академии колоду самопроверки из карточек этого курса?')){await op('academy',{course});notice('Колода сохранена в Академии')}});
 function lockProfile(){
  window.MangoGuard376?.lock();
  window.MangoDesk378?.lock();
  window.desktop373?.lock();
  window.MangoFlow?.lock();
  window.MangoBusiness?.lock();
  window.MangoCreative?.lock();
  if(document.getElementById('localLock'))return;
  abort=true;currentPage='';pauseMedia();data=null;version++;
  const panel=node('main');panel.id='localLock';
  const b=node('button','Открыть текущий профиль','primary');b.onclick=()=>location.reload();
  panel.append(node('h1','Профиль изменился'),node('p','Предыдущий сеанс закрыт. При перезагрузке несохранённый текст будет потерян.'),b);
  for(const item of document.body.children){item.hidden=true;item.inert=true}
  document.body.append(panel)
 }
 if(location.search==='?courses=1')show('lessons');if(location.search==='?mail=1')show('inbox');
 if(location.search)queueMicrotask(()=>navigate(section37));
 const icons={
  suite:'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 17h6m-3-3v6',
  automation:'M3 4h18v16H3zM7 9l3 3-3 3m6 0h4',
  business:'M3 7h18v13H3zM8 7V4h8v3M3 12q9 3 18 0M12 12v3',
  creative:'M3 5h18v14H3zM3 16l6-6 6 6 3-3 3 3M15 9a1 1 0 1 0 2 0 1 1 0 1 0-2 0',
  home:'M3 11 12 3l9 8v10h-6v-7H9v7H3Z',
  library:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5Q17 3 12 6v14',
  inbox:'M3 5h18v14H3ZM3 6l9 7 9-7',
  lessons:'m2 9 10-5 10 5-10 5zM6 12v5q6 5 12 0v-5m4-3v8',
  office:'M5 3h9l5 5v13H5zM14 3v6h5M9 13h6m-6 4h5',
  team:'M12 21v-3q0-5-5-5t-5 5v3M10 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0M17 10a3 3 0 1 1 0-6 3 3 0 1 1 0 6m-2 4q7-2 7 5v2',
  factory:'M7 8 5 3m12 5 2-5M3 8h18v12H3zm5 5v2m8-2v2',
  assist:'m12 2 9 4v5q0 7-9 11-9-4-9-11V6zM8 12l3 3 5-6',
  speed:'M3 18a10 10 0 1 1 18 0zM12 14l5-6'
 };
 for(const btn of document.querySelectorAll('#tabs [data-page]')){
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
  path.setAttribute('d',icons[btn.dataset.page]||'M3 7h7l2 2h9v11H3ZM3 7V4h7l2 3h8');svg.append(path);btn.prepend(svg)
 }
 setInterval(delivery,2400);
 return {navigate,result,lockProfile,draftText}
})();
