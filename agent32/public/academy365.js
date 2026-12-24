'use strict';
(()=>{
const C=MangoCards,$=id=>document.getElementById(id),page=$('page'),tabs=$('tabs');
const mobile=document.body.dataset.mode==='mobile',desktop=document.body.dataset.mode==='workshop';
const stats={version:'36.5',started:Date.now(),events:[]},events=stats.events;
const log=(code,start=Date.now())=>{events.push({at:Date.now(),code,ms:Date.now()-start});if(events.length>40)events.shift()};
const el=(tag,cls='',...kids)=>{const n=document.createElement(tag);n.className=cls;n.append(...kids);return n};
const box=(...v)=>el('div','card',...v),row=(...v)=>el('div','row',...v),sub=t=>el('p','sub',t);
function note(s='',bad=false){$('notice').textContent=s;$('notice').hidden=!s;$('notice').className=bad?'error':''}
function fail(e){note(e.message||'Ошибка. Повторите действие.',true);$('notice').scrollIntoView({block:'nearest'})}
function button(t,fn,cls=''){
 const b=el('button',cls,t);b.type='button';
 b.onclick=async()=>{if(b.disabled)return;b.disabled=true;try{await fn(b)}catch(e){log('ACTION_FAILED');fail(e)}finally{b.disabled=false}};return b;
}
const link=(t,url)=>{const a=el('a','link',t);a.href=url;return a};
const input=(type,v='')=>{const a=el('input');a.type=type;a.value=v;return a};
const tag=(t,warm=false)=>el('span','pill'+(warm?' warm':''),t);
const date=ms=>new Date(ms).toLocaleDateString('ru',{day:'numeric',month:'short'});
let profile='',access='',info={},data=C.empty(),ticket='',seq=0,job,worker,version=0,writing=false,syncing=false,run=null,tab=0,epoch=0,stopped=false;
let days=[1,3,7,14],model=0,gpu=false,last='Запросов пока нет',syncState='';
const cache='mango.academy365.guest',pending=new Map();
function bridge(action,payload={}){
 return new Promise((resolve,reject)=>{
  const id=++seq;
  pending.set(id,{resolve,reject});
  try{MangoNative.request(id,JSON.stringify({action,...payload}))}catch(e){pending.delete(id);reject(e)}
 });
}
window.nativeResult=(id,res)=>{const p=pending.get(id);if(!p)return;pending.delete(id);if(res.error)p.reject(Error(res.error));else p.resolve(res)};
async function api(op,params={},signal){
 const r=await fetch('/api/academy',{method:'POST',headers:{'X-Workshop':ticket,'Content-Type':'application/json'},body:JSON.stringify({profile,op,...params}),signal});
 const v=await r.json();if(!r.ok||v.error)throw Error(v.error||'Откройте Академию из Мастерской');return v;
}
async function save(delta){
 C.check(!writing&&!stopped,'Дождитесь сохранения');writing=true;
 try{
  let next=C.merge(data,delta);
  if(mobile){
   const saved=await bridge('academySave',{data:next,profile,version,days});version=saved.version;
  }else if(desktop)next=C.validate(await api('update',{data:delta}));
  else {
   const write=()=>{next=C.merge(JSON.parse(localStorage.getItem(cache)||'null')||C.empty(),next);localStorage.setItem(cache,JSON.stringify(next))};
   if(navigator.locks)await navigator.locks.request(cache,write);else write();
  }
  if(!stopped)data=next;
 }finally{writing=false}
}
async function sync(){
 if(!access||writing||syncing||stopped)return;
 syncing=true;const start=Date.now();
 try{
  const remote=C.validate(await bridge('send',{profile,request:{op:'academy',data:C.subset(data,access)}}));
  C.check(remote.decks.length&&remote.decks.every(d=>d.root===access));
  if(!writing&&!stopped){
   const next=C.merge(data,remote);
   const changed=next.decks.length!==data.decks.length||next.tries.length!==data.tries.length;
   if(changed)await save(remote);
   syncState='Обмен по Wi-Fi · '+new Date().toLocaleTimeString('ru');log('SYNC_OK',start);
   if(changed&&!run&&tab===0)library();
  }
 }catch(e){log('SYNC_FAILED',start);syncState='Обмен не выполнен. Проверьте сеть и разрешение на ПК. Данные остались на телефоне.'}
 finally{syncing=false;status()}
}
function status(){
 $('storage').textContent=stopped?'Сеанс закрыт':(syncState||(mobile?'Хранилище телефона':desktop?(profile?'Хранилище проекта · Mango ID':'Гостевые колоды этого проекта'):'Локально в этом браузере'));
}
function cancel(){
 epoch++;
 if(job){job.abort.abort();api('cancel',{job:job.id}).catch(()=>{});job=null;log('CANCELLED')}
 if(worker){worker.terminate();worker=null}
}
function lock(){
 page.hidden=false;stopped=true;cancel();run=null;data=C.empty();info={};profile='';tabs.replaceChildren();$('profile').textContent='Сеанс закрыт';status();note();
 page.replaceChildren(box(el('h2','','Проверьте сеанс Mango ID'),sub('Профиль изменился или Мастерская недоступна.'),button('Обновить',()=>location.reload())));
}
async function refresh(){
 if(stopped||document.hidden||writing||!desktop)return;
 try{
  const next=await api('info');
  if(next.profile!==profile){lock();return}
  info=next;
  if(!run&&tab===0&&!writing){
   const diff=C.validate(await api('update'));
   if(!stopped&&!writing&&!run&&tab===0&&(diff.tries.length>data.tries.length||diff.decks.length>data.decks.length)){
    data=C.merge(data,diff);library();
   }
  }
 }catch(e){lock()}
}
function view(index){
 C.check(!stopped);cancel();tab=index;note();page.replaceChildren();tabs.replaceChildren();
 if(!run){
  ['Колоды','Импорт','Настройки'].forEach((s,i)=>{
   const b=button(s,()=>[library,editor,settings][i]());
   if(i===index)b.setAttribute('aria-current','page');tabs.append(b)
  });
 }
 tabs.hidden=!!run;$('home').hidden=!!run||(!desktop&&!mobile);
 window.scrollTo(0,0);page.focus({preventScroll:true});
}
function timeline(deck,c){return data.tries.filter(t=>t.rev===deck.id&&t.card===c.id).sort((a,b)=>a.at-b.at||a.id.localeCompare(b.id))}
function summary(d){
 const all=d.cards.map(c=>{const tries=timeline(d,c),last=tries.at(-1);return {c,last,ok:last?C.answer(c,last.picks):null,next:C.schedule(tries,c,days)}});
 const due=all.filter(x=>x.next&&x.next<=Date.now()).map(x=>x.c);
 const errors=all.filter(x=>x.ok===false).map(x=>x.c);
 const good=all.filter(x=>x.ok===true).length;
 const upcoming=all.map(x=>x.next).filter(t=>t>Date.now()).sort((a,b)=>a-b);
 return {due,errors,good,seen:all.filter(x=>x.last).length,upcoming};
}
function library(){
 run=null;view(0);
 const heads=C.heads(data).reverse(),due=heads.map(d=>[d,summary(d)]).find(x=>x[1].due.length);
 const recent=data.tries.reduce((a,t)=>!a||t.at>a.at?t:a,null);
 const active=due?.[0]||heads.find(d=>d.id===recent?.rev)||heads[0];
 const hero=el('div','hero',el('div','art'),el('div','eyebrow',due?'Пора повторить':'Личная библиотека'),
 el('h1','',active?.name||'Учитесь в своём темпе'),
 el('p','',due?'К повторению сегодня — '+due[1].due.length+'. Начните с короткого занятия.':active?'Занимайтесь с подсказками или проверьте себя в режиме экзамена.':'Создайте колоду из своих заметок или начните с пяти вопросов по программированию.'));
 const actions=row();
 if(active)actions.append(button(due?'Повторить →':'Тренировка →',()=>start(active,false,due?.[1].due),'gold'),button('Экзамен',()=>start(active,true)));
 else actions.append(button('Попробовать пример →',async()=>{const doc=C.parse(C.demoText,'Основы программирования');await save(doc);library()},'gold'),button('Своя колода',()=>editor()));
 hero.append(actions);page.append(hero);
 if(desktop&&!profile)page.append(sub('Гостевые колоды видны всем, кто открывает этот проект на данном ПК. Для личной библиотеки и QR войдите в Mango ID через Мастерскую.'));
 if(access)page.append(row(button('Обмен с ПК',()=>sync()),sub('Синхронизируется только выбранная на ПК колода.')));
 page.append(el('div','row spread title',el('h2','','Мои колоды · '+heads.length),button('+ Добавить',()=>editor(),'primary')));
 const grid=el('div','grid');page.append(grid);
 if(!heads.length)grid.append(box(el('h3','','С чего начать'),sub('Вставьте текст, выберите файл или откройте пример. Правильные ответы проверяются на устройстве. Интернет и модель не нужны.')));
 for(const d of heads){
  const s=summary(d),family=C.subset(data,d.root).decks.slice().reverse(),other=heads.filter(v=>v.root===d.root);
  const a=row(tag(d.cards.length+' карт.'),tag('Верных · '+s.good));
  if(other.length>1)a.append(tag('Параллельная версия · '+d.id.slice(0,6),true));
  if(access===d.root)a.append(tag('Обмен с ПК'));
  const p=el('progress');p.max=d.cards.length;p.value=s.seen;p.setAttribute('aria-label','Пройдено');
  const controls=row(button('Тренировка',()=>start(d,false),'primary'),button('Экзамен',()=>start(d,true)));
  if(s.errors.length)controls.append(button('Ошибки · '+s.errors.length,()=>start(d,false,s.errors)));
  if(s.due.length)controls.append(button('Повторить · '+s.due.length,()=>start(d,false,s.due)));
  const panel=box(a,el('h3','title',d.name),sub('Пройдено '+s.seen+' из '+d.cards.length+(s.upcoming.length?' · повтор '+date(s.upcoming[0]):'')),p,controls);
  const more=el('details','',el('summary','','Версии и экспорт'),row(button('Править',()=>editor(d)),button('JSON',()=>download('Mango-deck.json',JSON.stringify(C.subset(data,d.root))))));
  for(const v of family){
   const n=data.tries.filter(t=>t.rev===v.id).length;
   const line=el('div','list',sub(v.name+' · '+v.id.slice(0,6)+' · попыток '+n));
   if(v.id!==d.id)line.append(button('Восстановить как новую версию',async()=>{await save({decks:[...C.subset(data,d.root).decks,C.make(v.name,v.cards,d)],tries:[]});library()}));
   if(n)line.append(button('Конспект ошибок',()=>mistakes(v)));
   more.append(line)
  }
  panel.append(more);grid.append(panel)
 }
}
function start(d,exam,cards=d.cards){
 run={d,exam,cards,i:0,attempts:[],done:false};question();
}
function exitRun(){
 if(writing)return;
 if(run.exam&&!run.done&&run.attempts.length&&!confirm('Выйти без сохранения незавершённого экзамена?'))return;
 library()
}
function labels(c,ids){return c.options.filter(o=>ids.includes(o.id)).map(o=>o.label).join(', ')}
function feedback(c,t){
 const ok=C.answer(c,t.picks),result=el('div','feedback'+(ok===false?' bad':''),el('strong','',ok===null?'Самопроверка · без оценки':ok?'Верно':'Нужно повторить'));
 result.append(el('div','','Ваш ответ — '+labels(c,t.picks)));
 if(!ok&&c.correct.length)result.append(el('div','','По ключу — '+labels(c,c.correct)));
 if(c.note)result.append(el('p','',c.note));
 if(desktop&&info.runtime&&info.models[model]?.cpu){
  const out=el('div');
  const b=button('Объяснить с Artex',async()=>{
   if(job||run?.exam&&!run.done)return;
   cancel();const stamp=epoch,id=C.uid(),abort=new AbortController(),started=Date.now();
   job={id,abort};out.textContent='Локальная модель готовит разбор…';
   const material=[c.prompt,'Выбрано — '+labels(c,t.picks),'Ключ — '+(labels(c,c.correct)||'нет'),c.note].join('\n').slice(0,4800);
   try{
    const r=await api('explain',{material,model,gpu,job:id},abort.signal);
    if(epoch===stamp&&out.isConnected&&!document.hidden){
     last=r.backend+' · '+r.seconds+' с';out.textContent=r.note+'\n'+last;log('MODEL_OK',started);
    }
   }catch(e){if(epoch===stamp){last='MODEL_FAILED';out.textContent='Разбор недоступен. Проверьте модель в GPU Center.';log(last,started)}}
   finally{if(job?.id===id)job=null;if(epoch!==stamp)out.textContent='Разбор отменён'}
  });result.append(b,out)
 }
 return result;
}
function question(){
 const r=run,c=r.cards[r.i];view(0);
 const meter=el('progress');meter.max=r.cards.length;meter.value=r.i+1;
 const options=el('div','list');
 for(const o of c.options){
  const pick=input(c.correct.length===1?'radio':'checkbox',o.id);pick.name='pick';
  options.append(el('label','choice',pick,o.label))
 }
 const answer=el('div'),action=button(r.exam?'Записать ответ':'Проверить',async()=>{
  const picks=Array.from(options.querySelectorAll(':checked'),n=>n.value);
  C.check(picks.length,'Выберите вариант ответа');note();
  const t={id:C.uid(),card:c.id,rev:r.d.id,picks,at:Date.now()};
  if(!r.exam)await save({decks:[...C.subset(data,r.d.root).decks],tries:[t]});
  if(run!==r||stopped)return;
  r.attempts.push(t);
  for(const n of options.querySelectorAll('input'))n.disabled=true;
  const next=button(r.i+1===r.cards.length?'Завершить':'Дальше →',async()=>{
   if(r.i+1<r.cards.length){r.i++;question();return}
   if(r.exam)await save({decks:C.subset(data,r.d.root).decks,tries:r.attempts});
   if(run!==r||stopped)return;
   r.done=true;results();
  },'primary');
  if(!r.exam)answer.append(feedback(c,t));
  else answer.append(sub('Ответ записан. Разбор появится после завершения экзамена.'));
  action.replaceWith(next);next.focus();
 },'primary');
 const exit=button('Выйти',exitRun);
 const wrap=box(el('div','row spread',tag(r.exam?'Экзамен':'Тренировка'),sub((r.i+1)+' / '+r.cards.length),exit),meter,
 el('h2','prompt',c.prompt),sub(c.correct.length===1?'Выберите один вариант':'Отметьте все подходящие варианты'),options,answer,action);
 page.append(el('div','question',wrap))
}
function results(){
 const r=run;view(0);
 const review=r.cards.map((c,i)=>({c,t:r.attempts[i],ok:C.answer(c,r.attempts[i].picks)})),errors=review.filter(o=>o.ok===false);
 const scored=review.filter(o=>o.ok!==null);
 const actions=row(button('К колодам',library,'primary'));
 if(errors.length)actions.append(button('Разобрать ошибки',()=>start(r.d,false,errors.map(o=>o.c))));
 page.append(box(el('div','eyebrow','Занятие завершено'),el('h1','',scored.length?'Верно '+(scored.length-errors.length)+' из '+scored.length:'Самопроверка'),
 sub('Без оценки · '+(review.length-scored.length)),actions));
 for(const {c,t} of review)page.append(box(el('h3','',c.prompt),feedback(c,t)))
}
async function download(name,text){
 const bytes=new TextEncoder().encode(text);
 if(mobile){
  let binary='';for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
  return bridge('export',{name,body:btoa(binary)})
 }
 const a=el('a');a.href=URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
function mistakes(d){
 view(0);const list=el('div','list'),items=[];
 const escape=t=>t.replace(/[\\*_\x60~[\]<>!#|&]/g,'\\$&').replace(/\s+/g,' ');
 for(const c of d.cards){
  const t=timeline(d,c).reverse().find(t=>C.answer(c,t.picks)===false);
  if(!t)continue;
  const check=input('checkbox');check.checked=true;
  list.append(el('label','choice',check,c.prompt));
  items.push({check,md:'## '+escape(c.prompt)+'\n\nОтвет — '+escape(labels(c,t.picks))+'\n\nКлюч — '+escape(labels(c,c.correct))+'\n\n'+escape(c.note)});
 }
 page.append(box(el('h2','','Конспект ошибок'),sub(items.length?'Отметьте вопросы для переноса в Mango Memory. Для каждого будет сохранена последняя ошибка.':'В этой версии ошибок нет.'),list,
 row(button('Назад',library),button('Скачать Markdown',()=>{
  const chosen=items.filter(x=>x.check.checked);C.check(chosen.length,'Выберите хотя бы один вопрос');
  return download('Mango-Memory.md','# '+escape(d.name)+'\n\n'+chosen.map(x=>x.md).join('\n\n'))
 },'primary'))))
}
let ocrLib;
async function recognize(file,stamp){
 const time=Date.now();C.check(file.size<=16*1024**2&&/^image\/(jpeg|png|webp)$/.test(file.type),'Выберите PNG, JPEG или WebP до 16 МиБ');
 note('Распознавание на устройстве…');
 try{
  const img=await createImageBitmap(file);
  const scale=Math.min(1,2600/Math.max(img.width,img.height));
  const canvas=el('canvas');canvas.width=Math.round(img.width*scale);canvas.height=Math.round(img.height*scale);
  canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);img.close();
  const path=n=>new URL('ocr365/'+n,location.href).href;
  if(!ocrLib)ocrLib=new Promise((resolve,reject)=>{const s=el('script');s.src=path('tesseract.min.js');s.onload=resolve;s.onerror=reject;document.head.append(s)});
  await ocrLib;
  const w=await Tesseract.createWorker('rus+eng',1,{workerPath:path('worker.min.js'),corePath:path('tesseract-core-lstm.wasm.js'),langPath:path('').slice(0,-1),cacheMethod:'none',workerBlobURL:false,errorHandler:()=>{}});
  if(epoch!==stamp){w.terminate();return}
  worker=w;
  const r=await w.recognize(canvas);log('OCR_OK',time);
  return r.data.text.trim()
 }catch(e){log('OCR_FAILED',time);if(epoch===stamp)throw Error('Не удалось распознать снимок. Проверьте локальный пакет OCR и формат изображения.')}
 finally{if(epoch===stamp&&worker){worker.terminate();worker=null}}
}
function editor(prev){
 view(1);
 const name=input('text',prev?.name||'Моя колода'),area=el('textarea'),preview=el('div'),file=input('file');
 name.maxLength=100;file.accept='.md,.txt,.json';
 area.value=prev?C.source(prev):'';area.placeholder='Вопрос\n[x] Верный ответ\n[ ] Другой вариант\n> Пояснение';
 const clear=()=>preview.replaceChildren();
 name.oninput=area.oninput=clear;
 const controls=row(button('Пример',()=>{if(!area.value||confirm('Заменить текст в редакторе примером?')){area.value=C.demoText;clear()}}));
 file.onchange=async()=>{
  const f=file.files[0];if(!f)return;
  try{C.check(f.size<=6*1024**2,'Файл больше 6 МиБ');area.value=await f.text();clear()}catch(e){fail(e)}
 };
 const tools=box(el('h2','',prev?'Новая версия':'Добавить колоду'),sub('Разделяйте вопросы строкой --- . Перед ответами пишите [ ] или [x]. Пояснение начинайте с >. Вопросы без ключа не влияют на оценку.'),
 el('label','','Название',name),el('label','','TXT, Markdown или резервная копия JSON',file));
 if(mobile||desktop){
  const image=input('file');image.accept='image/png,image/jpeg,image/webp';
  image.onchange=async()=>{
   const f=image.files[0];if(!f)return;
   const stamp=epoch,before=area.value;image.disabled=true;
   try{
    const text=await recognize(f,stamp);
    if(epoch!==stamp)return;
    C.check(text,'На снимке не найден текст');
    if(before!==area.value){note('Редактор изменился. Скопируйте распознанный текст ниже.');tools.append(el('pre','',text));return}
    area.value+=(area.value?'\n\n---\n\n':'')+text;clear();note('Сверьте текст со снимком и отметьте варианты. Снимок не сохранён.')
   }catch(e){if(epoch===stamp)fail(e)}
   finally{image.disabled=false;image.value=''}
  };
  tools.append(el('label','','Снимок · распознавание на устройстве',image))
 }
 const review=button('Предпросмотр',()=>{
  clear();note();let doc=C.parse(area.value,name.value.trim());
  if(prev){C.check(!area.value.trim().startsWith('{'),'Для JSON откройте «Импорт» отдельно');doc={decks:[C.revise(name.value.trim(),doc.decks[0].cards,prev)],tries:[]}}
  const payload=prev?{decks:[...C.subset(data,prev.root).decks,...doc.decks],tries:[]}:doc;
  C.merge(data,payload);
  const saveBtn=button('Сохранить',async()=>{
   await save(payload);library();note('Колода сохранена. История ответов доступна в разделе «Версии и экспорт».')
  },'primary');
  preview.append(box(el('h2','','Предпросмотр'),sub('Версий · '+doc.decks.length+'   Попыток · '+doc.tries.length),saveBtn));
  for(const d of C.heads(doc)){
   const panel=box(el('h3','',d.name));
   for(const c of d.cards)panel.append(el('details','',el('summary','',c.prompt),el('pre','',C.source({cards:[c]}))));
   preview.append(panel)
  }
  preview.scrollIntoView({block:'start'})
 },'primary');
 controls.append(review);tools.append(el('label','','Текст колоды',area),controls);page.append(tools,preview)
}
function settings(){
 view(2);
 const intervals=input('text',days.join(', '));
 const panel=box(el('h2','','Повторение'),sub('После ошибки отсчёт начинается с первого интервала. Каждый верный ответ увеличивает интервал до последнего в списке.'),
 el('label','','Интервалы в днях',intervals),button('Применить',async()=>{
  const values=intervals.value.trim().split(/[,\s]+/).map(Number);
  C.check(validDays(values),'Укажите от 1 до 8 возрастающих интервалов от 1 до 365 дней');
  const previous=days;days=values;
  try{
   if(mobile)await save(C.empty());
   else if(desktop)await api('intervals',{days});
   else localStorage.setItem(cache+'.days.'+profile,JSON.stringify(days));
   note('Интервалы сохранены для этого устройства.')
  }catch(e){days=previous;throw e}
 },'primary'));
 page.append(panel);
 if(desktop){
  const models=box(el('h2','','Локальный разбор · Artex'),sub('Свободная память · '+info.availableMiB+' МиБ. '+(info.runtime?'Движок llama.cpp доступен.':'Для разбора нужен установленный llama-cpp-python.')));
  if(info.models.length){
   const pick=el('select');
   info.models.forEach((m,i)=>pick.add(new Option(m.name+' · '+m.mib+' МиБ · '+(m.cpu?'доступна':m.valid?'мало памяти':'проверьте GGUF'),i)));
   pick.value=String(model);pick.onchange=()=>{model=Number(pick.value)};
   const mode=input('checkbox');mode.checked=gpu;mode.onchange=()=>{gpu=mode.checked};
   models.append(el('label','','Модель для этого сеанса',pick),el('label','choice',mode,'Автоматически выбирать CPU или GPU в GPU Center'))
  }else models.append(sub('Нет моделей GGUF. Тренировки и экзамен работают без них.'));
  models.append(sub('Последний запрос · '+last),link('GPU Center','/gpu.html'));
  page.append(models);
 }
 const method=mobile?'В «Проектах» отсканируйте приглашение Мастерской. Открыв Академию, дождитесь обмена. Гостевые колоды переносятся через JSON.':desktop?
 'В Мастерской откройте Mango ID, войдите в локальный профиль и выберите колоду при создании QR. Телефон также получает доступ к проекту по выбранным правам. Для обмена только учебными материалами используйте отдельный пустой проект.':
 'Для распознавания снимков, обмена по QR и разбора GGUF откройте Мастерскую. Перенесите колоды через файл JSON.';
 page.append(box(el('h2','','Устройства и резервная копия'),sub(method),sub('В JSON входят вопросы, ключи и попытки. Храните файл в личной папке CloudBox. Для восстановления откройте «Импорт».'),
 row(button('Скачать JSON',()=>download('Mango-Academy.json',JSON.stringify(data)),'primary'),button('Восстановить',()=>editor()))),
 box(el('h2','','Диагностика'),sub('В отчёт включены версия, счётчики, время и коды событий.'),
 button('Скачать отчёт',()=>download('Mango-Diagnostics.json',JSON.stringify({...stats,versions:data.decks.length,attempts:data.tries.length},null,2)))))
}
function validDays(v){return Array.isArray(v)&&v.length&&v.length<=8&&v.every((x,i)=>Number.isInteger(x)&&x>0&&x<=365&&(!i||x>v[i-1]))}
async function boot(){
 let saved;
 if(desktop){
  ticket=location.hash.slice(1)||sessionStorage.workshop||'';
  if(location.hash){sessionStorage.workshop=ticket;history.replaceState(null,'',location.pathname)}
  info=await api('info');profile=info.profile;model=info.models.findIndex(m=>m.cpu);if(model<0)model=0;
  $('home').onclick=()=>location.assign('/');
 }
 if(mobile){
  const v=await bridge('academyRead');profile=v.profile;access=v.root;version=v.version;saved=v.days;data=C.validate(v.data);
  $('home').textContent='Проекты';$('home').onclick=()=>{if(!writing)MangoNative.projects()};
 }else{
  data=C.validate(desktop?await api('update'):JSON.parse(localStorage.getItem(cache)||'null')||C.empty());
  saved=desktop?info.days:JSON.parse(localStorage.getItem(cache+'.days.'+profile)||'null')
 }
 if(validDays(saved))days=saved;
 $('profile').textContent=mobile?(access?'Обмен с ПК':profile==='guest'?'Гость':'На телефоне'):info.name||'Локальный режим';
 status();library();
 if(desktop)setInterval(refresh,4500);
 if(mobile&&access){sync();setInterval(()=>{if(!document.hidden)sync()},15000)}
 if(!desktop&&!mobile)window.addEventListener('storage',e=>{
  if(e.key===cache&&e.newValue&&!writing)try{data=C.merge(data,JSON.parse(e.newValue));if(!run&&tab===0)library()}catch(e){fail(e)}
 });
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden){cancel();if(desktop)page.hidden=true}
  else if(desktop)refresh().finally(()=>page.hidden=false);else if(mobile)sync()
 });
 window.addEventListener('pagehide',cancel);
 window.addEventListener('pageshow',e=>{if(e.persisted&&desktop)location.reload()})
}
boot().catch(e=>{log('BOOT_FAILED');fail(e);page.append(box(el('h2','','Не удалось открыть библиотеку'),sub('Проверьте доступ к хранилищу и откройте страницу из приложения.'),button('Повторить',()=>location.reload())))})
})();

