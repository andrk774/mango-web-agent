'use strict';
window.MangoOffline=(()=>{
 const call=(action,data={},binary=false)=>hub('offline',{request:{action,...data}},binary);
 const put=(id,t)=>$(id).textContent=t, el=(...args)=>{const div=node('div','','row');div.append(...args);return div};
 const size=n=>{let i=0;while(n>=1024&&i<4){n/=1024;i++}return n.toLocaleString('ru',{maximumFractionDigits:1})+' '+['Б','КиБ','МиБ','ГиБ','ТиБ'][i]};
 const selected=new Set(), headings={all:'Файлы',copies:'Точные копии',versions:'Разные версии',books:'Библиотека',atlas:'Карты',packages:'Пакеты данных',journal:'Журнал',protected:'Защищённые файлы'};
 const hints={all:'Отметьте файлы для переносного пакета. Для поиска по содержимому нажмите «Найти».',
  copies:'Содержимое проверено по SHA-256 и побайтно. Карантин обратим и занимает место на диске.',
  versions:'Одинаковое имя, разное содержимое. Эти файлы нужно сравнить вручную.',
  atlas:'Откройте региональный PMTiles v3 или GeoJSON. Нажмите на карту, чтобы выбрать центр.',
  books:'Текст, Office, изображения, PDF и энциклопедии ZIM. PDF попадает в поиск после открытия.',
  packages:'Добавьте .mango-pack или перетащите папку с пакетами на Start-Library.cmd.',
  protected:'Архивы, модели, установленные пакеты и специальные форматы нельзя переместить в карантин.'};
 let fallback=[],foundRevision,rankToken=0,page=0,group='all',state,serial=0,delay,timer,lastView='',matches=[],search='',view=0,pdf;
 function share(title,body){
  const box=el(button('В команду ИИ',()=>toTeam(body,'doc')),button('В Mango Почту',()=>MangoLocal.draftText(title,body)));
  for(const device of state37.devices.filter(x=>x.rights.clip)){
   box.append(button('Буфер · '+device.label,async()=>{
    const value=(title+'\n'+body).slice(0,12000);
    if(confirm('Передать на устройство «'+device.label+'» текст из '+value.length+' знаков?')){
     await call('send',{device:device.device,value});notice('Получите текст через Mobile Bridge')
    }
   }))
  }
  return box
 }
 function hide(){
  view++;$('oViewer').hidden=true;$('oContent').replaceChildren();
  if(pdf){pdf.destroy().catch(()=>{});pdf=null}
 }
 function panel(title){
  hide();put('oTitle',title);$('oViewer').hidden=false;$('oViewer').scrollIntoView({block:'nearest'});
  const box=node('div');$('oContent').append(box);return box
 }
 function article(box,title,body,cut=false){
  box.append(share(title,body),node('pre',body,'o-text'));
  if(cut)box.append(node('small','Показано начало текста.'))
 }
 async function previewPDF(box,api,title){
  const old=view,lib=await import('./pdf.min.mjs');lib.GlobalWorkerOptions.workerSrc='/pdf.worker.min.mjs';
  const doc=await lib.getDocument({data:await api('preview',{},true),isEvalSupported:false,disableAutoFetch:true,disableStream:true}).promise;
  if(view!==old){await doc.destroy();return}
  pdf=doc;
  let num=1,seq=0;
  const holder=node('div'),hint=node('small'),frag=node('div');
  async function paint(to){
   if(to<1||to>doc.numPages)return;
   num=to;const id=++seq,p=await doc.getPage(num),v=p.getViewport({scale:1}),canvas=node('canvas');
   const dims=p.getViewport({scale:Math.min(1280/v.width,1700/v.height,2)});
   canvas.width=dims.width;canvas.height=dims.height;
   await p.render({canvasContext:canvas.getContext('2d'),viewport:dims}).promise;
   if(id===seq&&old===view){holder.replaceChildren(canvas);hint.textContent=num+' из '+doc.numPages}
  }
  box.append(el(button('Назад',()=>paint(num-1)),hint,button('Далее',()=>paint(num+1))),frag,holder);
  await paint(1);
  let text='';
  for(let i=1;i<=Math.min(80,doc.numPages)&&text.length<120000;i++){
   if(view!==old)return;
   const part=await (await doc.getPage(i)).getTextContent();text+=part.items.map(t=>t.str).join(' ')+'\n'
  }
  text=text.replace(/[\x00-\x08\x0b-\x1f\u202a-\u202e\u2066-\u2069]/g,' ').trim().slice(0,120000);
  if(!text){frag.append(node('small','Нет извлекаемого текста'));return}
  if(view!==old)return;
  await api('pdf',{body:text});frag.append(share(title,text),node('small','Текст доступен для поиска в этом сеансе · до 80 страниц'))
 }
 async function open(r,rev=state.revision){
  const api=(op,params={},binary=false)=>call(op,{rev,id:r.id,...params},binary);
  const box=panel(r.name),kind=r.kind;
  try{
   if(kind==='zim'){
    const field=node('input'),results=node('div'),area=node('div');
    field.placeholder='Начало названия статьи';
    async function run(){
     const list=(await api('book',{query:field.value})).matches;
     results.replaceChildren(...list.map(item=>button(item.title,async()=>{
      const v=await api('book',{index:item.index});area.replaceChildren(node('h2',v.title));article(area,v.title,v.body,v.cut)
     })));
     if(!list.length)results.append(node('p','Нет статей с таким началом адреса. Попробуйте другое написание.'))
    }
    field.onkeydown=guard(async e=>{if(e.key==='Enter')await run()});
    box.append(el(field,button('Найти статью',run)),results,area);results.className='o-places';await run()
   }else if(['geojson','pmtiles'].includes(kind)){
    await MangoMaps.open(box,r,api,state,s=>{box.append(node('p',s),share('Координаты',s))})
   }else if(kind==='pdf')await previewPDF(box,api,r.name);
   else if(['jpg','jpeg','png','webp'].includes(kind)){
    const img=node('img');img.alt=r.name;img.src='data:image/'+(kind==='jpg'?'jpeg':kind)+';base64,'+b64(await api('preview',{},true));box.append(img)
   }else{
    const v=await api('preview');article(box,r.name,v.body,v.body.length>=200000)
   }
  }catch(e){box.append(node('p',e.message,'warn'))}
 }
 function choose(r){
  const c=node('input');c.type='checkbox';c.checked=selected.has(r.id);
  c.setAttribute('aria-label','В пакет · '+r.name);c.onchange=()=>{if(c.checked)selected.add(r.id);else selected.delete(r.id);counter()};
  return c
 }
 function counter(){put('oSelected',selected.size?'В пакет · '+selected.size:'')}
 function row(r,rev){
  const box=node('div','','o-entry'),file=node('div','','o-filename'),actions=el();
  const allowed=['pdf','md','txt','csv','docx','xlsx','pptx','webp','jpeg','jpg','png','pmtiles','geojson','zim'].includes(r.kind);
  if(allowed)box.append(choose(r));
  const type=node('span',(r.kind||'—').slice(0,7).toUpperCase(),'o-kind');
  box.append(type,file,actions);
  const caption=node('b',r.name),detail=node('small',[size(r.size),r.group?'Группа '+r.group:'',r.keep?'Сохраняем':r.state,r.version&&r.group?'Есть версии':''].filter(Boolean).join(' · '));
  file.append(caption,detail);
  if(r.digest)file.title=r.digest;
  if(allowed)actions.append(button('Открыть',()=>open(r)));
  if(['jpg','jpeg','png','webp'].includes(r.kind)&&r.size<=8*1024**2){
   actions.append(button('В студию',async()=>{
    const data=await call('preview',{id:r.id,rev},true);
    await MangoCreative.picture(new File([data],r.name,{type:'image/'+(r.kind==='jpg'?'jpeg':r.kind)}))
   }))
  }
  if(state.windows)actions.append(button('Папка',()=>call('folder',{id:r.id,rev}),'plain'));
  if(r.kind==='mango-pack')actions.append(button('Установить',async()=>{
    if(!confirm('Проверить пакет и распаковать новую версию в библиотеку?'))return;
    const p=await call('install',{id:r.id,rev,confirm:true});notice(p.name+' · установлено файлов '+p.count);await refreshPanel(true)
  }));
  if(r.original&&group==='copies')actions.append(button('В карантин',async()=>{
   if(!confirm('Переместить только эту точную копию в карантин?\n'+r.name+'\nОна продолжит занимать место.'))return;
   await call('quarantine',{rev,id:r.id,confirm:true});await refreshPanel(true)
  },'o-warn'));
  if(allowed&&r.size<=4194304)for(const dev of state37.devices.filter(v=>v.rights.file))actions.append(button('На '+dev.label,async()=>{
    if(!confirm('Передать файл '+r.name+' на устройство «'+dev.label+'» через Mobile Bridge?'))return;
    await call('sendFile',{rev,id:r.id,device:dev.device});notice('Файл ожидает получения на телефоне')
  }));
  return box
 }
 function draw(){
  const s=state;
  put('oCount',s.count.toLocaleString('ru'));put('oCopies',s.copies);put('oSize',size(s.potential));put('oFree',size(s.free));
  put('oStatus',s.errorText||(s.running?'Проверяю · '+s.scanned:'Последняя проверка · '+(s.last?when(s.last):'—')+(s.skipped?' · пропущено '+s.skipped:'')));
  put('oWatch',s.watch?'Отключить наблюдение':'Наблюдать');$('oWatch').setAttribute('aria-pressed',s.watch);$('oStop').hidden=!s.running;
  $('oFolder').hidden=!s.windows;put('oPaths',s.locations.join('\n'));$('oScan').disabled=s.running;
  $('oLog').hidden=group!=='journal';$('oBrowser').hidden=group==='journal';$('oPacks').hidden=group!=='packages';
  for(const btn of $('oTabs').children)btn.setAttribute('aria-pressed',btn.dataset.filter===group);
  const key=JSON.stringify([s.revision,s.running,group,s.page,$('oTerm').value,s.vault,s.events[0],s.packs,state37.devices.map(v=>[v.device,v.rights.file])]);
  if(key===lastView)return;lastView=key;
  if(group==='journal'){
   $('oVault').replaceChildren(...s.vault.map(v=>el(node('span',v.name+' · '+size(v.size)),button('Восстановить',async()=>{
    if(confirm('Вернуть файл на прежнее место?\n'+v.name)){await call('restore',{id:v.id,confirm:true});await refreshPanel(true)}
   }))));
   if(!s.vault.length)$('oVault').append(node('p','Карантин пуст.'));
   $('oEvents').replaceChildren(...s.events.map(r=>info(r.message,when(r.at))));return
  }
  if(group==='packages')$('oInstalled').replaceChildren(...s.packs.map(p=>info(p.name+' · '+p.version,p.count+' файлов')));
  put('oHeading',headings[group]+' · '+s.total);put('oHint',hints[group]);counter();
  $('oRows').replaceChildren(...s.rows.map(r=>row(r,s.revision)));
  if(!s.rows.length)$('oRows').append(node('div',s.running?'Идёт проверка…':group==='copies'?'Точных копий не найдено.':group==='all'&&!s.count?'Добавьте файл или откройте папку через Start-Library.cmd.':'Здесь пока нет файлов по выбранному фильтру.','o-empty'));
  $('oPager').replaceChildren();
  if(s.page)$('oPager').append(button('← Назад',()=>{page=s.page-1;return refreshPanel()}));
  if((s.page+1)*50<s.total)$('oPager').append(button('Ещё →',()=>{page=s.page+1;return refreshPanel()}))
 }
 async function refreshPanel(force=false){
  const token=++serial;clearTimeout(timer);
  if(!state37||section37!=='offline')return;
  const s=await call('state',{group,page,term:$('oTerm').value});
  if(token!==serial)return;
  if(force)lastView='';
  if(state&&state.revision!==s.revision)selected.clear();
  state=s;page=s.page;draw();
  if(s.running||s.watch)timer=setTimeout(guard(()=>refreshPanel()),s.running?450:4000)
 }
 function tab(next){
  group=next;page=0;$('oTerm').value='';$('oResults').hidden=true;hide();return refreshPanel()
 }
 for(const b of $('oTabs').children)b.onclick=guard(()=>tab(b.dataset.filter));
 click('oProtected',()=>tab('protected'));
 click('oFolder',()=>call('folder'));
 click('oHide',hide);
 click('oClose',()=>{$('oResults').hidden=true;$('oTerm').value='';return refreshPanel()});
 click('oScan',async()=>{await call('scan');await refreshPanel(true)});
 click('oStop',async()=>{await call('stop');await refreshPanel(true)});
 click('oWatch',async()=>{await call('watch',{on:!state.watch});await refreshPanel(true)});
 click('oXlsx',async()=>download('Mango.xlsx',await call('export',{excel:true},true)));
 click('oCsv',async()=>download('Mango.csv',await call('export',{},true)));
 click('oBuild',async()=>{
  if(!selected.size)throw Error('Отметьте нужные материалы в разделе «Файлы».');
  const title=prompt('Название пакета');if(!title)return;
  const version=prompt('Версия','1.0');if(!version)return;
  await download('Mango.mango-pack',await call('package',{ids:[...selected],rev:state.revision,title,version},true))
 });
 click('oAdd',()=>$('oImport').click());
 $('oImport').onchange=guard(async()=>{
  const files=[...$('oImport').files];$('oImport').value='';
  try{
   for(const file of files){
    if(file.size>12582912)throw Error('Свыше 12 МиБ используйте папку библиотеки или Start-Library.cmd.');
    await call('receive',{name:file.name,data:b64(new Uint8Array(await file.arrayBuffer()))})
   }
  }finally{await call('scan');await refreshPanel(true)}
 });
 $('oTerm').oninput=()=>{page=0;clearTimeout(delay);delay=setTimeout(guard(()=>refreshPanel()),280)};
 $('oTerm').onkeydown=guard(async e=>{if(e.key==='Enter')await find()});
 async function find(){
  if($('oFind').disabled)return;
  search=$('oTerm').value.trim();if(!search)return refreshPanel();
  hide();$('oFind').disabled=true;
  try{
   const v=await call('search',{query:search});matches=v.results;fallback=v.fallback;foundRevision=v.revision;
   $('oVector').hidden=!state37.models.length;fill('oModel',state37.models.map(v=>[v.index,v.name]),$('oModel').value);
   put('oRankInfo',state37.models.length?'Сравнение на CPU · до 12 найденных фрагментов. При пустой выдаче — первые доступные тексты.':'');
   $('oRank').disabled=!(matches.length||fallback.length);
   $('oResults').hidden=false;const list=$('oMatches');list.replaceChildren();
   if(v.skipped)list.append(node('p','Пропущено источников · '+v.skipped));
   for(const r of matches){
    const box=node('div','','o-hit');
    box.append(node('small',r.source),node('b',r.title),node('p',r.snippet));
    if(r.index!==undefined)box.append(button('Читать',async()=>{
     const a=await call('book',{id:r.id,rev:v.revision,index:r.index});
     article(panel(a.title),a.title,a.body,a.cut)
    }));
    else if(r.snippet)box.append(share(r.title,r.snippet));
    list.append(box)
   }
   if(!matches.length)list.append(node('p','Совпадений нет. Для ZIM укажите начало названия статьи.'));
   $('oAsk').disabled=!matches.length;
   put('oAsk',state37.models.length?'Ответить по источникам с GGUF':'Передать фрагменты в команду ИИ')
  }finally{$('oFind').disabled=false}
 }
 click('oFind',find);
 click('oCancel',async()=>{await call('rankCancel')});
 click('oRank',async()=>{
  const id=++rankToken;const items=(matches.length?matches:fallback).slice(0,12);
  for(const r of items)if(r.index!==undefined){
   r.snippet=(await call('book',{id:r.id,rev:foundRevision,index:r.index})).body.slice(0,340)
  }
  $('oFind').disabled=$('oRank').disabled=true;$('oCancel').hidden=false;
  try{
   let v=await call('rank',{query:search,items,model:Number($('oModel').value)});
   put('oRankInfo','Сравниваю смысл фрагментов на этом ПК…');
   while(v.status==='running'){
    await new Promise(r=>setTimeout(r,800));v=await call('rankStatus')
   }
   if(v.status!=='done'){put('oRankInfo',v.message||'Остановлено');return}
   if(rankToken!==id)return;
   matches=v.items;$('oMatches').replaceChildren();
   put('oRankInfo','Порядок по косинусному сходству · '+v.model);
   for(const r of matches){
    const box=node('div','','o-hit');box.append(node('small',r.source+' · '+r.similarity.toFixed(3)),node('b',r.title),node('p',r.snippet));
    if(r.snippet)box.append(share(r.title,r.snippet));$('oMatches').append(box)
   }
   $('oAsk').disabled=false
  }finally{$('oFind').disabled=$('oRank').disabled=false;$('oCancel').hidden=true}
 });
 click('oAsk',async()=>{
  const paragraphs=[];
  for(const r of matches.slice(0,4)){
   const snippet=r.index===undefined?r.snippet:(await call('book',{id:r.id,rev:foundRevision,index:r.index})).body;
   paragraphs.push('['+(paragraphs.length+1)+'] '+r.title.slice(0,65)+'\n'+snippet.slice(0,240))
  }
  const body=paragraphs.join('\n\n');
  if(!state37.models.length){toTeam(body,'doc');return}
  if(!confirm('Отправить фрагменты локальной модели '+$('oModel').selectedOptions[0].text+'? Задание сохранится в профиле.'))return;
  await hub('add',{kind:'doc',roles:[-1,Number($('oModel').value),-1],query:'Ответь только по приведённым фрагментам. Укажи источники [1], [2]. Если данных нет, скажи об этом. Вопрос — '+search,body});
  show('team');await refresh();$('jobs').scrollIntoView()
 });
 return {navigate:page=>{clearTimeout(timer);if(page==='offline')guard(()=>refreshPanel(true))();else{serial++;hide()}}}
})();
