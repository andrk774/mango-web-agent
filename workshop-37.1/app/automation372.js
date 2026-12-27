'use strict';
window.MangoFlow=(()=>{
 const el=k=>$('ax'+k),put=(k,v)=>el(k).textContent=v;
 let data,locked=false,selected='',rev='',steps=[],dirty=false,tab='make',timer,seq=0,busy=false,seen='';
 const warn=(s,bad=false)=>{put('Note',s);el('Note').classList.toggle('bad',bad)};
 const row=(...nodes)=>{const r=node('div','','row');r.append(...nodes);return r};
 const size=n=>n<1024?n+' Б':(n/1024).toFixed(1)+' КиБ';
 const modes={job:'Windows Job Object',process:'Рабочий процесс',landlock:'Landlock','landlock+tcp':'Landlock · TCP закрыт'};
 function ensure(ok,s){if(!ok)throw Error(s)}
 async function call(action,body={},binary=false){
  ensure(ctx37.user&&!locked,'Перезагрузите профиль');
  const v=await hub('automation',{request:{action,...body}},binary);
  ensure(!locked,'Сеанс закрыт');return v
 }
 const on=(id,fn)=>el(id).onclick=guard(async()=>{
  if(busy||locked||!data)return;
  busy=true;warn('');
  try{await fn()}catch(e){if(!locked)warn(e.message,true)}finally{busy=false}
 });
 function openTab(value){
  tab=value;
  for(const k of ['Make','Write','Past','Safe'])el(k).hidden=tab!==k.toLowerCase();
  for(const b of document.querySelectorAll('[data-ax]'))b.setAttribute('aria-pressed',String(b.dataset.ax===tab))
 }
 for(const b of document.querySelectorAll('[data-ax]'))b.onclick=guard(async()=>{openTab(b.dataset.ax);if(data)await update()});
 let bodyDirty=false,editNo=0,trialId='';
 const leave=(replaceBody=true)=>!(dirty||(replaceBody&&bodyDirty))||
  confirm(replaceBody?'Заменить несохранённый сценарий и исходный текст?':'Заменить несохранённый сценарий? Текст останется.');
 const retry='Проверьте текущий сценарий и текст пробным запуском.';
 function changed(){
  editNo++;trialId='';
  if(data?.job?.state==='test')put('Out',retry)
 }
 function editBody(){bodyDirty=true;changed();chars()}
 function editSteps(){dirty=true;changed();editor()}
 window.addEventListener('beforeunload',e=>{
  if(!locked&&(dirty||bodyDirty||el('Original').value||el('Sample').value)){e.preventDefault();e.returnValue=true}
 });
 const spec=()=>({name:el('Name').value,timeout:el('Time').valueAsNumber,steps:[...steps]});
 function chars(){put('Chars',el('Body').value.length.toLocaleString('ru')+' из 60 000')}
 function load(r,body,id='',version=''){
  selected=id;rev=version;steps=[...r.steps];el('Name').value=r.name;el('Time').value=r.timeout;
  if(body!==undefined){el('Body').value=body;bodyDirty=false}
  dirty=false;changed();chars();editor()
 }
 function startNew(){load({name:'Новый сценарий',timeout:60,steps:[]},'')}
 function editor(){
  fill('axSaved',[['','Новый сценарий'],...data.flows.map(f=>[f.id,f.recipe.name])],selected);
  el('Remove').disabled=!selected;
  put('Count',steps.length+' / 8');
  let format='txt',problem='';
  el('Steps').replaceChildren(...steps.map((id,i)=>{
   const t=data.tools[id],n=node('div','','ax-step'),desc=node('div');
   if(!t.ready&&!problem)problem='Для запуска нужен '+t.tool;
   if(t.source!==format&&!problem)problem='Проверьте порядок шагов. Нужен '+t.source.toUpperCase();
   format=t.target;
   desc.append(node('strong',t.label),node('small',(t.tool||'Mango CLI')+' · '+t.source.toUpperCase()+' → '+format.toUpperCase()+(t.ready?'':' · не найден')));
   const remove=button('×',()=>{
    const input=i?data.tools[steps[i-1]].target:'txt';
    let end=i+1;
    while(end<steps.length&&data.tools[steps[end]].source!==input)end++;
    if(end>i+1){
     const dependents=steps.slice(i+1,end).map(k=>data.tools[k].label);
     if(!confirm('Убрать шаг «'+t.label+'» и зависимые шаги «'+dependents.join('», «')+'»?'))return
    }
    steps.splice(i,end-i);editSteps()
   });
   remove.setAttribute('aria-label','Убрать шаг '+(i+1));
   n.classList.toggle('missing',!t.ready);
   n.append(node('b',String(i+1).padStart(2,'0')),desc,remove);return n
  }));
  const options=Object.entries(data.tools).filter(([key,t])=>t.source===format&&!steps.includes(key))
     .map(([k,t])=>[k,(t.tool?t.tool+' · ':'')+t.label+(t.ready?'':' (не найден)')]);
  fill('axPick',options.length?options:[['','Конец цепочки']],el('Pick').value);
  el('Add').disabled=el('Pick').disabled=!options.length||steps.length>=8;
  const live=data.job?.state==='run';
  el('Run').disabled=el('Test').disabled=live||!steps.length||!!problem;
  el('Stop').hidden=!live;
  put('Hint',problem||(steps.length?'На выходе · '+format.toUpperCase()+'   /   до 4 МиБ':'Добавьте первый шаг или откройте пример.'));
  el('Hint').classList.toggle('bad',!!problem)
 }
 function paintCatalog(){
  el('Examples').replaceChildren(...data.examples.map(({recipe,body})=>{
   const b=button(recipe.name,()=>{if(leave()){warn('');load(recipe,body);dirty=true}});
   const ready=recipe.steps.every(s=>data.tools[s].ready);
   b.append(node('small',data.tools[recipe.steps.at(-1)].target.toUpperCase()+' · '+(ready?recipe.steps.length+(['',' шаг',' шага',' шага',' шага'][recipe.steps.length]||' шагов'):'нужна программа')));
   return b
  }));
  const tools=Object.values(data.tools).filter(x=>x.tool);
  put('Health','●  '+tools.filter(t=>t.ready).length+' из '+tools.length+' программ найдено');
  el('Tools').replaceChildren(...tools.map(t=>info(t.tool,t.ready?'Файл найден':'Не найден')))
 }
 async function download(id){
  const h=data.history.find(r=>r.id===id);
  ensure(h,'Обновите историю');
  const bytes=await call('download',{id},true),a=node('a');
  a.href=URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'}));
  a.download='Mango-'+id.slice(0,8)+'.'+h.fmt;
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),15000)
 }
 function output(v){
  const box=el('Out');
  box.replaceChildren(node('span','ГОТОВО  /  '+v.fmt.toUpperCase(),'cap'),node('h2',v.spec.recipe.name),
    node('p',(modes[v.mode]||v.mode)+' · '+v.seconds+' с · SHA-256 '+v.digest.slice(0,12)+'…'));
  const buttons=row(button('Скачать '+v.fmt.toUpperCase(),()=>download(v.id),'primary'));
  if(v.preview){
   box.append(node('pre',v.preview));
   buttons.append(button('В Фабрику агентов',()=>MangoFactory.intake('Проверь результат автоматизации',v.preview)))
  }
  box.append(buttons)
 }
 function renderLog(){
  el('History').replaceChildren(...data.history.map(h=>{
   const block=node('div','','ax-entry'),head=node('div');
   head.append(node('strong',h.name+' · '+h.fmt.toUpperCase()),node('small',h.kind+' · '+when(h.at)+' · '+size(h.size)));
   block.append(head,row(button('Скачать',()=>download(h.id)),button('Восстановить',async()=>{
    ensure(data.job?.state!=='run','Дождитесь завершения задания');
    if(!confirm('Открыть исходные данные и создать новую версию результата? Черновик редактора будет заменён.'))return;
    const v=await call('restore',{id:h.id});await update();load(v.spec.recipe,v.spec.body);output(v);openTab('make');warn('Сохранена новая версия без повторного запуска')
   })));return block
  }));
  if(!data.history.length)put('History','Здесь появятся результаты обычных запусков.');
  el('Events').replaceChildren(...data.events.map(e=>{
   const block=info(e.detail,when(e.at));block.classList.toggle('bad',['error','alert'].includes(e.kind));return block
  }));
  if(!data.events.length)put('Events','Событий пока нет.')
 }
 async function update(){
  if(locked||section37!=='automation')return;
  const tick=++seq;
  clearTimeout(timer);
  if(!ctx37.user){await refresh();if(!ctx37.user){timer=setTimeout(guard(update),500);return}}
  let v;
  try{v=await call('state')}
  catch(err){
   if(!locked&&tick===seq&&data?.job?.state==='run')timer=setTimeout(guard(update),2500);
   throw err
  }
  if(tick!==seq||locked)return;
  const first=!data,prev=data?.job?.state;
  data=v;
  if(first){const ex=v.examples[0];load(ex.recipe,ex.body);openTab(tab)}
  if(first||v.job?.state!=='run'||prev!=='run'){paintCatalog();editor();renderLog()}
  const j=v.job;
  if(!j){
   put('Out','Запустите сценарий, чтобы увидеть результат.');
   return
  }
  if(j.state==='run'){
   el('Out').replaceChildren(node('h2',j.recipe.name),node('p','Шаг '+j.step+' из '+j.recipe.steps.length+' · '+j.seconds+' / '+j.recipe.timeout+' с'));
   const p=node('progress');p.max=j.recipe.timeout;p.value=j.seconds;el('Out').append(p);
   timer=setTimeout(guard(update),450)
  }else if(seen!==j.id){
   if(j.state==='done'){
    const result=await call('read',{id:j.result});if(tick!==seq)return;output(result)
   }else if(j.state==='test'){
    if(j.id!==trialId)put('Out',retry);
    else{
     el('Out').replaceChildren(node('h2','Тест пройден'),node('p',j.fmt.toUpperCase()+' · '+size(j.size)+' · '+j.seconds+' с · '+modes[j.mode]));
     if(j.preview)el('Out').append(node('pre',j.preview))
    }
   }else{put('Out',j.error);warn(j.error,true)}
   seen=j.id
  }
 }
 el('Saved').onchange=()=>{
  const f=data.flows.find(x=>x.id===el('Saved').value);
  if(!leave(!f)){el('Saved').value=selected;return}
  if(f)load(f.recipe,undefined,f.id,f.rev);else startNew()
 };
 for(const k of ['Name','Time'])el(k).oninput=()=>{dirty=true;changed()};
 el('Body').oninput=editBody;
 on('Add',()=>{if(el('Pick').value){steps.push(el('Pick').value);editSteps()}});
 on('Copy',()=>{load({...spec(),name:el('Name').value.slice(0,60)+' · копия'});dirty=true});
 on('Save',async()=>{
  const make=el('Make');
  make.inert=true;
  try{
   const r=spec(),v=await call('save',{recipe:r,id:selected,rev});await update();
   const f=data.flows.find(f=>f.id===v.id);ensure(f,'Откройте вкладку снова');
   selected=f.id;rev=f.rev;el('Name').value=f.recipe.name;dirty=false;editor();
   warn('Сохранены название, шаги и лимит. Исходный текст остаётся в редакторе.')
  }finally{make.inert=false}
 });
 on('Remove',async()=>{if(confirm('Удалить шаблон? История останется.')){
  await call('remove',{id:selected,rev,approved:true});await update();selected=rev='';editor()
 }});
 for(const op of ['Test','Run'])on(op,async()=>{
  ensure(el('Body').value.trim(),'Добавьте исходный текст');
  ensure(el('Time').checkValidity()&&el('Time').value,'Укажите целое число секунд от 1 до 180');
  el('Run').disabled=el('Test').disabled=true;
  const startEdit=editNo;
  try{
   const state=await call(op.toLowerCase(),{recipe:spec(),body:el('Body').value});
   trialId=op==='Test'&&startEdit===editNo?state.job.id:'';
   await update()
  }
  finally{if(!locked)editor()}
 });
 on('Stop',async()=>{await call('cancel',{id:data.job.id});await update()});
 on('Reload',update);
 on('Probe',async()=>{await call('probe');await update();warn('Тест пройден. Shield заметил изменение контрольного файла.')});
 on('FileOpen',()=>el('File').click());
 el('File').onchange=guard(async()=>{
  const f=el('File').files[0];el('File').value='';if(!f)return;
  ensure(f.size<=240003&&/\.(csv|txt|md|json)$/i.test(f.name),'Выберите небольшой текстовый файл UTF-8');
  const s=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer());
  if(!locked)await intake(s)
 });
 on('Import',()=>intake($('fBody').value));
 async function intake(body){
  ensure(body.trim()&&body.length<=60000,'Нужен текст до 60 000 знаков');
  if(bodyDirty&&!confirm('Заменить исходный текст?'))return;
  if(section37!=='automation')show('automation');
  await update();if(!data||locked)return;
  openTab('make');el('Body').value=body;editBody();el('Body').focus()
 }
 let reviewSeq=0;
 function invalidate(){
  reviewSeq++;put('Stats','Проверьте текст, чтобы увидеть правки.');
  el('SampleBox').hidden=el('Mode').value!=='voice';
  el('Diff').replaceChildren();el('Revision').value='';
  for(const k of ['Apply','WriteDownload','WriteFactory'])el(k).disabled=true
 }
 for(const id of ['Mode','Sample','Original'])el(id).oninput=invalidate;
 el('Mode').onchange=invalidate;
 function replaceSource(s){
  if(el('Original').value&&!confirm('Заменить исходный текст в редакторе?'))return;
  el('Original').value=s;invalidate()
 }
 on('WriteFrom',()=>replaceSource(el('Body').value));
 on('WriteDemo',()=>replaceSource('Отличный вопрос! В настоящее время приложение проходит проверку.\nНа данный момент у нас 12 заявок.\nЭксперты считают, что это уникальный результат.\nIn order to review the draft, open the file.'));
 on('Review',async()=>{
  invalidate();
  const tick=reviewSeq,body=el('Original').value,mode=el('Mode').value;
  const v=await call('preview',{mode,body,sample:mode==='voice'?el('Sample').value:''});
  if(tick!==reviewSeq)return;
  const original=body.split('\n'),lines=v.value.split('\n'),box=el('Diff');
  const editable=v.changes.filter(c=>c.value!==original[c.index]).length;
  put('Stats','Замечаний по строкам · '+v.changes.length+'   /   замен · '+editable+'   /   слов в оригинале · '+v.before.words+
    (v.changes.length>60?' · По умолчанию выбраны все замены. Для проверки остальных строк нажмите «Ещё замечания».':'')+
    (v.target?'   /   слов на предложение в образце · '+v.target.mean+'   /   в тексте · '+v.before.mean:''));
  const renderText=()=>{el('Revision').value=lines.join('\n')};
  const display=(from=0)=>{
   for(const c of v.changes.slice(from,from+60)){
    const block=node('article'),i=c.index;
    block.append(node('b','Строка '+(i+1)),node('p',c.reasons.join(' ')),node('pre',original[i]));
    if(c.value!==original[i]){
     const cb=node('input'),label=node('label','','check');
     cb.type='checkbox';cb.checked=true;
     cb.onchange=()=>{lines[i]=cb.checked?c.value:original[i];renderText()};
     label.append(cb,node('span','Принять замену'));
     block.append(node('pre',c.value,'ax-after'),label)
    }
    box.append(block)
   }
   renderText();
   if(from+60<v.changes.length){
    const b=button('Ещё замечания',()=>{b.remove();display(from+60)});
    box.append(b)
   }
  };
  display();
  for(const k of ['Apply','WriteDownload','WriteFactory'])el(k).disabled=false
 });
 on('Apply',async()=>{
  ensure(el('Revision').value.length<=60000,'Сократите вариант до 60 000 знаков');
  if(el('Body').value&&!confirm('Заменить текст сценария проверенным вариантом?'))return;
  el('Body').value=el('Revision').value;editBody();openTab('make');warn('Текст перенесён. Проверьте шаги перед запуском.')
 });
 on('WriteDownload',()=>txt('Mango-Text.txt',el('Revision').value));
 on('WriteFactory',()=>MangoFactory.intake('Проверь смысл и факты, сохрани авторский стиль.',el('Revision').value));
 click('fToFlow',()=>intake($('fBody').value));
 return {intake,navigate(page){clearTimeout(timer);seq++;if(page==='automation')guard(update)()},
  lock(){locked=true;clearTimeout(timer);data=null;seq++;$('automation').replaceChildren()}}
})();
