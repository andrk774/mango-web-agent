'use strict';
const $=id=>document.getElementById(id),root=$('main'),modal=$('modal'),slot=$('contents');
const key=location.hash.slice(1)||sessionStorage.workshop||'';
if(location.hash){sessionStorage.workshop=key;history.replaceState(null,'','/')}
let state,active,tab='Задача',toastTimeout,heartbeat,checkTimer,serial=0;
const labels={open:'Открыто',active:'В работе',review:'На проверке',verified:'Проверено',outdated:'Устарело'};
function show(message){
 if(modal.open){$('err').textContent=message;return}
 $('toast').textContent=message;$('toast').hidden=false;clearTimeout(toastTimeout);toastTimeout=setTimeout(()=>$('toast').hidden=true,5000);
}
const act=f=>async(...args)=>{try{await f(...args)}catch(e){show(e.message)}};
const bind=(id,fn)=>$(id).onclick=act(fn);
bind('gpuCenter',()=>window.open('/gpu.html#'+key,'_blank','noopener,noreferrer'));
async function api(op,d={},binary=false){
 const r=await fetch('/api/'+op,{method:'POST',headers:{'X-Workshop':key,'Content-Type':'application/octet-stream'},body:d instanceof Blob?d:JSON.stringify(d)});
 if(!r.ok)throw Error((await r.json()).error||'Проверьте ссылку запуска');
 return binary?r.blob():r.json()
}
function el(tag,cls,...content){let n=document.createElement(tag);n.className=cls;n.append(...content);return n}
const row=(...c)=>el('div','row',...c),grid=(...c)=>el('div','grid',...c),panel=(...c)=>el('section','panel stack',...c),title=t=>el('h2','',t),sub=t=>el('div','sub',t),pre=v=>el('pre','',typeof v==='string'?v:JSON.stringify(v,null,2)),tag=t=>el('span','tag',t);
function btn(t,fn,cls=''){let n=el('button',cls,t);n.onclick=act(fn);return n}
function input(v='',type='text',ph=''){let n=el(type==='area'?'textarea':'input','');if(type!=='area')n.type=type;n.value=v;n.placeholder=ph;return n}
function select(options,v){let n=el('select','');for(const item of options){let [value,label]=typeof item==='string'?[item,item]:item;n.add(new Option(label,value))}if(v!=null)n.value=v;return n}
const field=(label,n)=>el('label','',label,n);
function picker(accept,fn){let n=input('','file');n.accept=accept;n.onchange=act(async()=>{if(n.files[0])await fn(n.files[0]);n.value=''});return n}
function popup(text,...parts){$('err').textContent='';$('caption').textContent=text;slot.replaceChildren(...parts);if(!modal.open)modal.showModal();modal.scrollTop=0}
function close(){modal.close()}
bind('close',close);modal.onclose=()=>{$('err').textContent=''};
async function download(op,d,name){
 const blob=await api(op,d,true),url=URL.createObjectURL(blob),a=el('a','');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)
}
const task=()=>state.tasks[active],tasks=()=>Object.values(state.tasks).sort((a,b)=>b.at.localeCompare(a.at));
function choose(id,view='Задача'){active=id;tab=view;localStorage['last-'+state.id]=id;if(id&&state.role==='owner')act(()=>api('focus',{id}))();render();if(innerWidth<821)root.scrollIntoView()}
async function refresh(id=active,view=tab){
 if(typeof touched!=='undefined')touched=false;
 state=await api('state');active=id||state.recent||localStorage['last-'+state.id];if(!task())active=tasks()[0]?.id;
 if(state.role==='owner'&&active&&state.recent!==active)await api('focus',{id:active});
 tab=view;render()
}
function overdue(t){return t.due&&t.status!=='verified'&&new Date(t.due+'T23:59:59')<new Date()}
function tile(t){
 const b=btn(t.title.slice(0,90),()=>choose(t.id),'task'+(t.id===active?' current':''));
 b.append(el('small',overdue(t)?'warn':'',[(t.priority==='high'?'↑ ':'')+labels[t.status],t.owner,t.due].filter(Boolean).join(' · ')));
 return b
}
function rail(){
 $('folder').textContent=state.name;
 for(const id of ['access','account','connect','import','queue','stop','gpuCenter'])$(id).hidden=state.role!=='owner';
 $('add').hidden=!['owner','edit'].includes(state.role);
 const f=$('filter').value;
 $('list').replaceChildren(...tasks().filter(t=>f==='all'||(f==='due'?overdue(t):f==='open'?t.status!=='verified':t.status===f)).map(tile));
 $('queue').textContent='Передача файлов · '+Object.values(state.outbox).filter(v=>!v.received).length;
 $('local').textContent=state.role==='owner'?(state.lan?'Локальная сеть':'Только на устройстве'):({read:'Чтение',edit:'Редактор карточек',comment:'Комментарии'}[state.role])
}
$('filter').onchange=rail;
function create(v=''){
 const name=input(v,'area','Что нужно сделать?');
 popup('Новая задача',field('Описание',name),btn('Создать задачу',async()=>{let r=await api('create',{title:name.value});close();await refresh(r.id,'Задача')},'primary'));name.focus()
}
bind('add',()=>create());
async function clip(file){
 if(file.size>26000)throw Error('Выберите заметку Mango .mclip');
 const raw=JSON.parse(await file.text()),url=new URL(raw.origin);
 if(raw.format!=='MangoClip/1'||url.protocol!=='https:'||url.origin!==raw.origin||typeof raw.note!=='string'||raw.note.length>2000)throw Error('Проверьте формат заметки');
 const note=input(raw.note,'area'),heading=input('Замечание · '+url.hostname);
 popup('Заметка со страницы',sub('Текст и адрес добавятся в карточку. Сайт не открывается.'),sub(url.origin),field('Название',heading),field('Выдержка',note),btn('В проект',async()=>{
  const r=await api('clip',{title:heading.value,origin:url.origin,note:note.value});close();await refresh(r.id,'Задача')
 },'primary'))
}
function importer(){
 popup('Замечания из Mango Review',btn('Разовое чтение сайта',reviewSite),sub('Выберите пакет .mreview или заметку .mclip из Mango для браузера. Для Review сохраняются выбранные карточки и весь исходный пакет.'),picker('.mreview,.mclip',async f=>{
  if(/\.mclip$/i.test(f.name))return clip(f);
  return reviewNotes(await api('scan',f))
 }))
}
function reviewNotes(info){
  const box=el('div','scroll'),items=info.notes.map(n=>{const c=input(n.id,'checkbox');c.checked=true;box.append(el('label','check',c,n.page+' · '+n.title));return c});
  popup(info.name,sub('SHA-256 · '+info.key),box,btn('Импортировать выбранные',async()=>{
   const ids=items.filter(c=>c.checked).map(c=>c.value),r=await api('import',{key:info.key,ids});close();await refresh(ids[0],'Задача');show('Добавлено '+r.added+' · изменено '+r.changed)
  },'primary'))
}
bind('import',importer);
function render(){
 serial++;rail();root.replaceChildren();
 if(tab==='Доска'||tab==='Календарь'){
  root.append(row(...['Доска','Календарь'].map(v=>btn(v,()=>{tab=v;render()},tab===v?'primary':'')),btn('Список',()=>choose(active))));
  const list=tasks(),by=tab==='Доска'?t=>labels[t.status]:t=>t.due||'Без даты';
  let groups=tab==='Доска'?Object.values(labels):[...new Set(list.map(by))].sort();
  root.append(el('h1','',tab),grid(...groups.map(k=>panel(title(k),...list.filter(t=>by(t)===k).map(tile)))));return
 }
 let t=task();
 if(!t){
  root.append(el('section','hero',el('div','over','MANGO  /  36.4'),el('h1','','От замечания до проверки'),el('p','','Соберите план, правки и снимки страницы в одной папке. Для начала добавьте задачу или выберите файл Mango Review.'),row(btn('Создать задачу',()=>create()),btn('Открыть .mreview',importer))),
  el('div','features',...[['01 · План','Выберите файлы и запишите, как оценить результат.'],['02 · Правка','Сравните версии до записи. Ручные изменения защищены при откате.'],['03 · Проверка','Сверьте страницу на трёх ширинах и передайте отчёт автору.']].map(([a,b])=>el('article','panel',title(a),sub(b)))));return
 }
 const views={'Задача':card,'Код':code,'Страница':screenTab,'Проверка':checks,'Помощник':assistant,'История':historyTab};
 if(state.role==='owner')views['Версии']=versions;
 else for(const key of ['Код','Проверка','Помощник','История','Страница'])delete views[key];
 if(!views[tab])tab='Задача';
 root.append(row(tag(labels[t.status]),sub('№ '+t.id.slice(0,8)),sub(t.page||''),sub(t.due||'')),el('h1','',t.title),el('nav','tabs',...Object.keys(views).map(k=>btn(k,()=>choose(t.id,k),k===tab?'active':''))));
 if(state.role==='owner'&&(Object.keys(t.conflicts||{}).length||Object.keys(t.proposals||{}).length)&&tab!=='Версии')root.append(btn('Разобрать изменения с устройств',()=>choose(t.id,'Версии'),'primary'));
 if(t.stale)root.append(el('p','warn','Код изменился. Результат проверки устарел.'));
 views[tab](t)
}
bind('board',()=>{tab='Доска';render()});
function fileList(names,checked){
 const box=el('div','scroll'),items=names.map(f=>{let c=input(f,'checkbox');c.checked=checked.includes(f);box.append(el('label','check',c,f));return c});
 return {box,values:()=>items.filter(c=>c.checked).map(c=>c.value)}
}
async function save(t,props){await api('save',{id:t.id,token:t.token,...props});await refresh();show('Сохранено')}
function card(t){
 const name=input(t.title),plan=input(t.plan,'area','Опишите шаги'),criteria=input(t.criteria,'area','Например, нет горизонтальной прокрутки при 390 px'),owner=input(t.owner),due=input(t.due,'date'),priority=select([['normal','Обычный'],['high','Высокий'],['low','Низкий']],t.priority||'normal'),route=select([['','Без страницы'],...state.files.filter(f=>/\.html?$/i.test(f))],t.route),files=fileList(state.files,t.files);
 const data=()=>({title:name.value,owner:owner.value,due:due.value,plan:plan.value,criteria:criteria.value,priority:priority.value,files:files.values(),route:route.value});
 const preview=()=>{const change=Object.entries(data()).filter(([k,v])=>JSON.stringify(v)!==JSON.stringify(t[k]??(k==='priority'?'normal':'')));
  popup('Изменения перед сохранением',sub('Сохранение останавливает текущую проверку задачи и отзывает разрешения.'),...change.map(([k,v])=>panel(title(names36[k]||k),grid(pre(t[k]??'—'),pre(v)))),change.length?btn('Применить изменения',async()=>{await save(t,data());close()},'primary'):sub('Изменений нет'))};
 const form=panel(title('План работы'),field('Задача',name),grid(field('Ответственный',owner),field('Срок',due),field('Приоритет',priority)),field('План',plan),field('Как проверить',criteria),field('Страница для снимков',route),sub('Отметьте файлы для редактирования и проверок, включая стили страницы.'),files.box,row(btn('Сохранить карточку',()=>save(t,data()),'primary'),btn('Сравнить план',preview),btn('Голосовой черновик',()=>voice(plan))));
 if(state.role!=='owner')form.querySelectorAll('button,input,textarea,select').forEach(n=>{n.disabled=state.role!=='edit'||n.textContent==='Голосовой черновик'});
 if(t.package){const pic=el('figure','');root.append(grid(form,panel(title('Исходное замечание'),sub(t.page+' · версия '+t.version),pic,sub('Область · '+t.r.join(', ')),btn('Текст снимка · OCR',()=>{
   const lang=select([['rus+eng','Русский и английский'],['rus','Русский'],['eng','Английский']]),draft=input(t.ocr||'','area');
   popup('Текст снимка для поиска',sub('Укажите текст вручную или распознайте оригинал локально с Tesseract. Проверьте результат перед сохранением.'),lang,btn('Распознать',async()=>{draft.value=(await api('ocr',{id:t.id,lang:lang.value})).text}),draft,btn('Сохранить текст',async()=>{await save(t,{ocr:draft.value});close()}))
  }))));act(()=>image(t,pic,'original',t.page))()}
 else root.append(form);
 const comment=input('','area','Комментарий');
 const discussion=panel(title('Обсуждение'),...Object.values(t.comments).map(pre));
 if(state.role!=='read')discussion.append(comment,row(btn('Добавить',async()=>{await api('comment',{id:t.id,body:comment.value});await refresh()})));
 if(state.role==='owner')discussion.append(row(btn('Продиктовать комментарий',()=>voice(comment)),btn('Сравнение и обмен',()=>choose(t.id,'Версии'))));
 root.append(discussion)
}
const names36={title:'Задача',owner:'Ответственный',due:'Срок',criteria:'Критерий',plan:'План',ocr:'Текст снимка',priority:'Приоритет',files:'Файлы',steps:'Сценарий',route:'Страница'};
async function as64(file){
 if(file.size>8*1024**2)throw Error('Выберите вложение до 8 МиБ');
 return new Promise((resolve,reject)=>{const r=new FileReader();r.onerror=()=>reject(Error('Ошибка чтения'));r.onload=()=>resolve(r.result.split(',')[1]);r.readAsDataURL(file)})
}
function versions(t){
 const ref={id:t.id,token:t.token};
 async function change(op,props){await api(op,{...ref,...props});await refresh()}
 root.append(panel(title('Обмен карточками'),sub('Обмен между копиями одного проекта. В JSON входят поля, обсуждение и все версии вложений общим объёмом до 10 МиБ. Сверьте данные перед передачей.'),row(btn('Сохранить JSON',()=>download('share',ref,t.id+'.json'),'primary'),field('Сравнить с файлом',picker('.json',async f=>{
  if(f.size>17*1024**2)throw Error('Файл больше 17 МиБ');
  const data=JSON.parse(await f.text());
  popup('Сверка копий',sub('Добавятся новые комментарии и версии файлов. Изменения полей вы выберете отдельно.'),pre(Object.keys(data.fields||{}).map(k=>names36[k]||k).join(' · ')),sub((data.attachments||[]).length+' вложений'),btn('Объединить',async()=>{await change('combine',{data});close()},'primary'))
 })))));
 for(const [key,p] of Object.entries(t.proposals||{}))root.append(panel(title('Правка от '+p.author),sub(p.name+' · '+p.at),row(btn('Сверить файлы',async()=>{
  const r=await api('proposal',{id:t.id,key});
  popup(r.name,sub(r.changed?'Локальный файл изменился. Скопируйте нужные строки вручную.':'Сравните две версии и проверьте разницу перед записью.'),grid(panel(sub('Здесь'),pre(r.local)),panel(sub('Предложение'),pre(r.body))),r.changed?'':btn('К проверке правки',()=>prepare(t,'patch',{files:{[r.name]:{from:r.base,body:r.body}}})))
 }),btn('Закрыть предложение',async()=>{await api('proposal',{...ref,key,dismiss:true});await refresh()}))));
 const conflicts=Object.entries(t.conflicts||{});
 root.append(row(title('Различия полей'),tag(String(conflicts.length))));
 for(const [conflict,item] of conflicts){
  const value=input(item.local,'area'),pick=take=>change('resolve',{conflict,take,value:value.value});
  const proposal=MangoDirect.suggest(item);
  const merge=proposal===null?sub('Выберите версию или составьте свой вариант.'):panel(title('Предложение Mango Direct'),sub('Изменения в разных местах текста. Сверьте общий вариант перед сохранением.'),pre(proposal),btn('Вставить объединённый текст',()=>{value.value=proposal;value.focus()}));
  root.append(panel(title(names36[item.field]||item.field),grid(panel(sub('Здесь'),pre(item.local||'—'),btn('Оставить своё',()=>pick('local'))),panel(sub('Вторая копия'),pre(item.other||'—'),btn('Принять второе',()=>pick('other')))),merge,field('Свой вариант',value),row(btn('Сохранить свой вариант',()=>pick('edit'),'primary'))))
 }
 root.append(panel(title('Версии вложений'),sub('До 8 МиБ на файл. При одинаковом имени обе версии сохраняются. Повторный файл с тем же содержимым пропускается.'),picker('.png,.pdf,.glb,.stl,.3mf,.onnx,.gguf',async f=>change('attach',{body:await as64(f),name:f.name}))));
 for(const [name,items] of Object.entries(t.attachments||{})){
  const group=grid();root.append(panel(title(name),group));
  items.forEach(({hash,at,size},i)=>{
   const d={...ref,name,hash},box=panel(tag('Версия '+(i+1)),sub(at+' · '+size.toLocaleString('ru')+' байт'),pre(hash),btn('Скачать',()=>download('binary',d,name)));group.append(box);
   if(/\.png$/i.test(name))act(async()=>{const pic=el('img','');pic.alt=name;pic.src='data:image/png;base64,'+await as64(await api('binary',d,true));pic.onclick=()=>popup(name,pic.cloneNode());box.append(pic)})()
  })
 }
 if(t.fieldHistory?.length)root.append(panel(title('Предыдущие варианты'),...t.fieldHistory.slice(-20).reverse().map(i=>panel(sub(names36[i.field]+' · '+i.at),grid(pre(i.local),pre(i.other))))))
}
async function image(t,node,k,caption){
 let img=el('img','');img.alt=caption;img.src=(await api('picture',{id:t.id,key:k})).img;await img.decode();
 if(k==='original'&&t.r[2]){
  const canvas=el('canvas','');canvas.width=img.width;canvas.height=img.height;const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0);ctx.strokeStyle='#f47629';ctx.lineWidth=4;ctx.strokeRect(...t.r);img=canvas
 }
 img.onclick=()=>popup(caption,img.cloneNode(true));if(img.tagName==='CANVAS')img.onclick=()=>{let a=el('img','');a.src=img.toDataURL();popup(caption,a)};
 node.append(img,el('figcaption','',caption))
}
function code(t){
 const f=select(t.files),body=input('','area'),staged=new Map();body.className='code';body.spellcheck=false;
 if(!t.files.length){root.append(panel(title('Файлы не выбраны'),btn('К карточке',()=>choose(t.id))));return}
 let current='',stamp='';
 const remember=()=>{if(current&&body.value!==stamp.body.replaceAll('\r\n','\n'))staged.set(current,{from:stamp.hash,body:stamp.body.includes('\r\n')?body.value.replaceAll('\n','\r\n'):body.value});else if(current)staged.delete(current)};
 async function load(){
  remember();body.disabled=true;let name=f.value;let r=await api('read',{name});if(f.value!==name)return;if(staged.has(name)&&staged.get(name).from!==r.hash)throw Error('Файл изменён вне редактора. Проверьте рабочую копию.');stamp=r;current=name;
  body.value=staged.get(name)?.body??r.body;body.disabled=false
 }
 f.onchange=act(load);act(load)();
 root.append(panel(title('Правки файлов'),f,body,sub('Перед переходом в другой раздел сохраните правки. Можно менять несколько файлов в этом списке и записать их вместе.'),row(btn('Посмотреть изменения',()=>{remember();return prepare(t,'patch',{files:Object.fromEntries(staged)})},'primary'),btn('Откатить запись · '+t.undo.length,()=>prepare(t,'undo')),btn('Исправить без модели',()=>prepare(t,'punctuation',{file:f.value})),state.models.length?btn('Исправить с GGUF',()=>prepare(t,'repair',{file:f.value})):'')));
}

async function prepare(t,action,data={}){
 if(!$('busy').hidden)throw Error('Дождитесь окончания проверки или остановите её');
 const a=await api('prepare',{action,id:t.id,expected:t.token,...data});
 const parts=[sub(t.title),sub('Версия · '+a.rev),pre(a.names.join('\n')||'Без файлов')];
 if(a.summary)parts.push(pre(a.summary));if(a.context)parts.push(title('Запрос локальной модели'),pre(a.context));
 const run=async phone=>{
  if(!$('busy').hidden)return;close();$('busy').hidden=false;$('busy').textContent='Подготовка…';
  let awaiting='',watching=true,polling=false;
  heartbeat=setInterval(act(async()=>{
   if(polling)return;polling=true;let p;
   try{p=await api('progress')}finally{polling=false}
   if(!watching)return;
   if(p.last)$('busy').textContent=p.last;
   const c=p.challenge;
   if(c&&c.token!==awaiting){
    awaiting=c.token;
    const cancel=async()=>{await api('stop');close()};
    modal.oncancel=act(cancel);$('close').onclick=act(cancel);
    popup('Подтвердите шаг '+c.index,sub(c.route+' · '+c.width+' px · '+c.rev),title((c.step.op==='fill'?'Ввести в поле «':'Нажать «')+c.step.name+'»'+(c.step.which?' № '+c.step.which:'')),c.step.value?pre(c.step.value):'',sub(c.step.expected?'Ожидается текст «'+c.step.expected+'»':''),sub('Цель '+c.target+' · разрешение на один шаг · 45 с'),row(btn('Разрешить шаг',async()=>{await api('grant',{token:c.token});close()},'primary'),btn('Остановить всё',cancel,'danger')))
   }
  }),330);
  let r;
  try{r=await api('run',{nonce:a.nonce,phone})}
  finally{watching=false;clearInterval(heartbeat);if(awaiting){close();modal.oncancel=null;bind('close',close)}try{await refresh()}finally{$('busy').hidden=true}}
  if(r.problems?.length)show(r.problems.join(' · '));
  else if(r.conflicts?.length)show('Сохранены ручные правки · '+r.conflicts.join(', '));
  else if(r.checks?.some(c=>!c.ok))show('Есть ошибки. Откройте «Проверка».')
  else if(r.answers)popup('Локальный ответ',...r.answers.map(item=>panel(title(item.model+' · '+item.kind),pre(item.error||item.body||'Пустой ответ'),sub((item.seconds||0)+' с · '+(item.tokens?.completion_tokens||0)+' токенов · пик '+(item.peakMiB||'—')+' МиБ'+(item.passed==null?'':item.passed?' · тест пройден':' · тест не пройден')))));
  else if(r.attempts)popup('Попытки исправления',pre(r.original),pre(r.attempts),r.body?btn('Сравнить перед записью',()=>prepare(task(),'patch',{files:{[r.file]:{from:r.original.sha,body:r.body}}})):'Проверка не пройдена. Рабочие файлы сохранены без изменений.');
  else show('Готово')
 };
 const buttons=row(btn('Разрешить один раз',()=>run(false),'primary'),btn('Отмена',close));
 if(state.lan&&['test','before','after','dry','build'].includes(action))buttons.append(btn('Подтвердить через Mango ID',()=>run('direct')));
 if(state.agent&&['test','before','after','dry','build'].includes(action))buttons.append(btn('Подтвердить с телефона',()=>run(true)));
 popup(a.label,...parts,sub('Начать можно в течение двух минут. Каждое нажатие или ввод на странице подтверждается отдельно для каждой ширины.'),buttons)
}
bind('stop',async()=>{await api('stop');show('Остановка запрошена. Новые шаги отменены.')});
function screenTab(t){
 if(!t.route){root.append(panel(title('Нужна локальная HTML-страница'),btn('Выбрать в карточке',()=>choose(t.id))));return}
 const steps=structuredClone(t.steps),stepList=el('div','stack');
 const routeInput=picker('.mroute',async file=>{
  if(file.size>32000)throw Error('Файл больше 32 КБ');
  const data=JSON.parse(await file.text());
  if(data.format!=='MangoRoute/1'||!Array.isArray(data.steps)||!data.steps.length||data.steps.length>12)throw Error('Проверьте формат и число шагов');
  popup('Импорт сценария',sub(data.origin+' → '+t.route),sub('Будет заменён черновик шагов. Для запуска сохраните шаги и проверьте подсветку.'),pre(data.steps),btn('Заменить черновик',()=>{steps.splice(0,steps.length,...data.steps);draw();close()},'primary'))
 });
 function draw(){stepList.replaceChildren(...steps.map((s,i)=>row(tag(String(i+1)),sub((s.op==='fill'?'Ввести · ':'Нажать · ')+s.name+(s.which?' № '+s.which:'')+(s.expected?' → '+s.expected:'')),btn('Изменить',()=>{
  const control=input(s.expected||''),data=input(s.value||'');
  popup('Шаг '+(i+1),sub(s.name),field('Ожидаемая строка',control),s.op==='fill'?field('Только тестовое значение',data):'',btn('Применить',()=>{if(control.value.trim())s.expected=control.value.trim();else delete s.expected;if(s.op==='fill')s.value=data.value.trim();draw();close()}))
 }),btn('Убрать',()=>{steps.splice(i,1);draw()}))))}
 draw();
 const role=select(['button','link','textbox','checkbox']),name=input('','text','Точное название'),value=input('','text','Только учебные данные');
 const which=input('','number','Порядковый номер'),expected=input('','text','Видимая строка после действия');
 const options=el('div','stack',...(t.options||[]).map(c=>{
  const chooseTarget=()=>{role.value=c.role;name.value=c.name;which.value=c.which||''};
  const view=row(btn('#'+c.number+' · '+c.name+(c.which?' № '+c.which:''),chooseTarget),sub(c.role));
  if(c.replace!=null&&steps[c.replace])view.append(btn('Заменить шаг '+(c.replace+1)+' · '+c.rank+'%',()=>{const s=steps[c.replace];if(!s||s.role!==c.role)throw Error('Обновите сценарий');s.name=c.name;if(c.which)s.which=c.which;else delete s.which;draw()}));
  return view
 }));
 root.append(panel(title(t.route),sub('Статичный HTML и выбранные стили. Без внешних адресов, скриптов и переходов. Поля закрыты на снимках. Проверьте остальные данные перед передачей.'),
 field('Сценарий из расширения · .mroute',routeInput),stepList,grid(field('Роль',role),field('Подпись',name),field('Значение для textbox',value)),grid(field('Если подписи совпали',which),field('Проверить после шага',expected)),options,row(btn('Добавить шаг',()=>{if(!name.value)throw Error('Введите подпись');let s={name:name.value,role:role.value,op:'click'};if(role.value==='textbox'){s.op='fill';s.value=value.value}if(which.value)s.which=Number(which.value);if(expected.value)s.expected=expected.value;steps.push(s);draw()}),btn('Сохранить шаги',()=>save(t,{steps}))),
 sub('Сначала сохраните шаги и проверьте подсветку целей. Пробный запуск также показывает доступные элементы страницы.'),
 row(btn('Подсветить цели',()=>prepare(t,'dry')),btn('Снять до',()=>prepare(t,'before')),btn('Снять после',()=>prepare(t,'after'),'primary'))));
 if(t.problems?.length)root.append(el('p','warn',t.problems.join(' · ')+' · Выберите другую подпись выше и сохраните шаги.'));
 for(let [side,label] of [['before','До'],['after','После'],['dry','Подсветка']]){
  const frames=side==='dry'?t.preview:t.captures[side];if(!frames||!Object.keys(frames).length)continue;
  const box=grid();root.append(panel(title(label),box));
  for(let [w,e] of Object.entries(frames)){
   const fig=el('figure','');box.append(fig);
   act(()=>image(t,fig,side+'-'+w,w+' × '+e.height+(e.overflow?' · выход на '+e.overflow+' px':' · в границах')))()
  }
 }
}
function checks(t){
 const proof=input(t.proof||'','area','Что вы проверили?');
 root.append(panel(title('Проверки'),sub('Синтаксис Python, разбор JSON и CSV, наличие тегов HTML. Остальные файлы проверяются на UTF-8 и маркеры конфликтов. Код проекта не запускается.'),row(btn('Проверить файлы',()=>prepare(t,'test'),'primary'),btn('Сборка и тесты',()=>prepare(t,'build')),t.artifact&&t.revision===t.artifact.revision&&!t.stale?btn('Скачать сборку',()=>download('artifact',{id:t.id},'Mango-'+t.id+'.zip')):'',btn('Добавить лог',()=>{
  const cmd=input(),log=input('','area'),code=input('0','number');popup('Внешняя проверка · ручной ввод',sub(t.revision||'Сначала проверьте файлы'),field('Команда',cmd),field('Код завершения',code),field('Журнал',log),btn('Прикрепить',async()=>{await api('log',{id:t.id,name:cmd.value,log:log.value,code:code.value,rev:t.revision});close();await refresh()}))
 }),btn('Собрать таблицы',()=>download('compare',{id:t.id},'Mango-tables.csv'))),
 sub('Ревизия · '+(t.revision||'не проверялась')),...t.checks.map(c=>el('div','stack',el('strong',c.ok?'':'warn',(c.ok?'✓ ':'× ')+c.file+' · '+c.test+' · '+c.code),pre(c.log)))),
 panel(title('Приёмка'),sub(t.criteria||'Заполните критерий в карточке'),proof,row(btn('Подтверждаю результат',async()=>{await api('verify',{id:t.id,proof:proof.value});await refresh()},'primary'),btn('Вернуть в Review',async()=>{let r=await api('result',{id:t.id});await refresh();await download('get',r,'Mango-'+r.hash.slice(0,10)+'.mreview')}))))
}
function historyTab(t){
 const labels={waiting:'Ожидает',current:'Идёт',done:'Выполнено',skipped:'Пропущено',cancelled:'Отменено',failed:'Ошибка',conflict:'Конфликт'};
 for(const r of [...(t.runs||[])].reverse())root.append(panel(row(tag(labels[r.status]),sub(r.time+' · '+r.action)),...r.steps.map(s=>row(sub(s.label),tag(labels[s.state])))));
 for(const a of [...(t.events||[])].reverse())root.append(panel(sub(a.at+' · '+a.kind),pre(a.detail)));
 root.append(panel(title('Журнал'),sub('Последний шаг · '+(t.last||'пока нет')),...state.audit.filter(r=>!r.id||r.id===t.id).reverse().map(r=>row(sub(new Date(r.time).toLocaleString('ru')),r.action))))}
function assistant(t){
 const q=input(t.title,'area'),files=fileList(t.files,[]),model=select([...state.models.map((m,i)=>[String(i),m]),['auto','Авто · по доступной памяти']]),skill=select([['','Без навыка'],...Object.keys(state.skills)]);
 const memory=select([0,1024,2048,4096,8192,16384,20480,24576,32768,49152,65536,98304,131072].map(n=>[String(n),n?n+' МиБ':'Авто']),'0');
 function ask(kind,suite=false){return prepare(t,kind,{memory:Number(memory.value),suite,include:files.values(),model:model.value,q:q.value,skill:skill.value})}
 root.append(panel(title('Локальный помощник'),sub(state.models.length?'Модель получит только запрос и выбранные фрагменты после просмотра.':'Модель не загружена. Доступны поиск по источникам, навыки и работа с карточками.'),q,row(btn('Поиск в проекте',()=>search(q.value)),btn('Диктовка',()=>voice(q))),field('Навык',skill),btn('Импорт SKILL.md',()=>popup('Текстовый навык',sub('Файлы сценариев и вложения не запускаются.'),picker('.md',async f=>{
  const raw=await f.text(),s=await api('skill',{raw});popup(s.name,sub(f.name+' · '+s.hash),sub(s.warning?'Обнаружены ссылки или команды. Проверьте текст.':'Только текст'),grid(panel(sub('Было'),pre(s.previous)),panel(sub('Предлагается'),pre(s.meta))),pre(s.diff||s.body),btn('Сохранить навык',async()=>{await api('skill',{raw,accept:s.accept});close();await refresh()}))
 }))),sub('По 650 символов из каждого выбранного файла'),files.box));
 if(state.models.length)root.append(panel(grid(field('Модель на этом ПК',model),field('Оценка памяти',memory)),sub('Для GGUF учитываем доступную ОЗУ, видеопамять, контекст и резерв системы. Контрольный набор проверяет термин и выражение в команде return.'),row(btn('Посмотреть запрос',()=>ask('ask'),'primary'),btn('Сравнить на этом вопросе',()=>ask('bench')),btn('Контрольный набор',()=>ask('bench',true))),...(t.bench?[pre(t.bench)]:[])))
}
function search(v=''){
 const q=input(v,'text','Слово, /команда или @файл'),results=el('div','stack');
 async function hit(path,line){
  if(path.startsWith('@')){close();choose(path.slice(1));return}
  const {body}=await api('read',{name:path});const lines=body.split('\n');
  popup(path+' · '+line,pre(lines.slice(Math.max(0,line-4),line+3).map((x,i)=>(Math.max(1,line-3)+i)+'   '+x).join('\n')))
 }
 async function go(){
  let value=q.value.trim();
  if(value.startsWith('@')){results.replaceChildren(...state.files.filter(f=>f.includes(value.slice(1))).slice(0,60).map(f=>btn(f,()=>hit(f,1),'hit')));return}
  if(value.startsWith('/')||!value){
   const names={'/review':'Задача','/test':'Проверка','/explain':'Помощник · модель','/docs':'Поиск по документам','/check':'Страница'};
   results.replaceChildren(...Object.entries(names).filter(([k])=>k.startsWith(value)).map(([k,x])=>btn(k+' · '+x,()=>{
    if(k==='/review')return importer();if(k==='/docs'){q.value='@';return go()}if(!task())throw Error('Выберите задачу');close();choose(active,x.split(' · ')[0])
   },'hit')));return
  }
  if(state.role!=='owner'){
   const v=await api('search',{q:value});results.replaceChildren(...v.map(([path,n,line])=>btn(path+' · '+n+'\n'+line,()=>hit(path,n),'hit')));return
  }
  const hits=await api('lookup',{q:value});
  results.replaceChildren(...(hits.length?[title('Ответ по материалам проекта'),pre('«'+hits[0].quote+'»'),sub('Дословная выдержка. Выберите источник, чтобы сверить контекст.'),...hits.map(item=>{
   const id=item.path.startsWith('@')?item.path.slice(1):null;
   return btn((id?state.tasks[id].title.slice(0,40)+' · ':'')+item.label+(item.cell?' · '+item.cell:' · строка '+item.line)+'\n'+item.quote,async()=>{
    const context=await api('cite',item);
    popup(context.label+' · '+(item.cell||context.line),...context.rows.map(([n,s])=>pre((n===context.line?'→ ':'  ')+n+'   '+s)),row(btn('К результатам',()=>search(value)),id?btn('К задаче',()=>{close();choose(id)}):''))
   },'hit')
  })]:[sub('В доступном тексте подтверждения нет. Уточните слова или добавьте документ и текст снимка.')]))
 }
 q.onkeydown=act(e=>{if(e.key==='Enter')return go()});popup('Поиск и команды',q,row(btn('Найти',go,'primary'),btn('Голос',()=>voice(q,()=>search(q.value)))),results);q.focus();return go()
}
bind('search',()=>search());
bind('export',()=>popup('Отчёт по проекту',sub('Сверьте снимки и текст перед передачей другим людям.'),btn('Отчёт со снимками',()=>download('report',{},'Mango-report.html')),btn('Таблица задач',()=>download('table',{},'Mango-report.csv'))));
bind('queue',()=>popup('Передача через Mango Direct или файл',sub('Скачайте пакет, передайте его в Direct и сравните полную сумму с показанной при импорте на втором ПК. Копия сохранена в проекте.'),...Object.entries(state.outbox).reverse().map(([hash,r])=>panel(sub(r.created+' · '+({sending:'Передача не завершена',ready:'Готово',sent:'Предложено',retry:'Нужна повторная отправка',received:'Сверено'}[r.stage]||'Сохранено')+' · попыток '+(r.tries||0)),pre(hash),row(btn('Скачать ещё раз',()=>download('get',{hash},hash.slice(0,10)+'.mreview')),state.agent&&!r.received?btn('На телефон',()=>popup('Отправить полный пакет на телефон?',pre(hash),btn('Передать по локальной сети',async()=>{try{await api('push',{hash})}finally{await refresh()}close();show('Пакет предложен телефону. Сверьте сумму после получения.')}))):'',r.received?tag('Сверено'):btn('Сверить',()=>{const h=input();popup('Сумма на принимающем ПК',h,btn('Подтвердить',async()=>{await api('ack',{hash,receipt:h.value.trim()});close();await refresh()}))}))))));
bind('access',()=>{
 const mins=select([['5','5 минут'],['15','15 минут'],['30','30 минут']],'30');
 const role=select([['read','Чтение'],['comment','Комментарии'],['edit','Правка карточек']]);
 popup('Гостевой доступ на этом ПК',sub('Только локальный адрес. Гость видит текстовые файлы проекта, снимки, отчёты и комментарии. Уже сохранённые копии останутся после отзыва.'),sub(state.files.length+' файлов · '+tasks().length+' задач'),pre(state.files.join('\n')),sub('Последние решения владельца'),pre(state.audit.slice(-5).map(x=>x.action).join('\n')),grid(role,mins),btn('Создать гостевую ссылку',async()=>{
  const r=await api('invite',{role:role.value,minutes:Number(mins.value)}),link=input(location.origin+'/#'+r.key);link.readOnly=true;await refresh();popup('Откройте в отдельном окне этого ПК',link);link.select()
 }),...state.invites.map(v=>row(v.id+' · '+v.role,btn('Отозвать',async()=>{await api('revoke',{key:v.id});close();await refresh()}))))
});

async function voice(target,back){
 if(!state.configured)throw Error('Для диктовки подключите локальный Web Agent с Vosk');
 const stream=await navigator.mediaDevices.getUserMedia({audio:true});let audio;
 try{
  audio=new AudioContext();const src=audio.createMediaStreamSource(stream),node=audio.createScriptProcessor(4096,1,1),parts=[];
  src.connect(node);node.connect(audio.destination);node.onaudioprocess=e=>parts.push(...e.inputBuffer.getChannelData(0));
  show('Говорите · запись 4 секунды');await new Promise(r=>setTimeout(r,4000));node.disconnect();src.disconnect();stream.getTracks().forEach(t=>t.stop());
  const data=new Int16Array(Math.min(64000,Math.floor(parts.length*16000/audio.sampleRate)));
  for(let i=0;i<data.length;i++)data[i]=Math.round(32767*Math.max(-1,Math.min(1,parts[Math.floor(i*audio.sampleRate/16000)])));
  let str='';for(let b of new Uint8Array(data.buffer))str+=String.fromCharCode(b);
  const r=await api('listen',{audio:btoa(str)}),draft=input(r.text,'area');
  popup('Проверьте расшифровку',draft,btn('Вставить',()=>{target.value=draft.value;close();if(back)return back()}),btn('Найти задачу',()=>{
   const found=tasks().filter(t=>t.title.toLocaleLowerCase().includes(draft.value.trim().toLocaleLowerCase()));
   popup('Выберите задачу',...(found.length?found.map(t=>btn(t.title,()=>{close();choose(t.id)})):[sub('Подходящих задач нет')]))
  }),btn('В новую задачу',()=>create(draft.value)))
 }finally{stream.getTracks().forEach(t=>t.stop());if(audio)await audio.close()}
}
bind('connect',()=>{
 const mode=async lan=>{clearInterval(checkTimer);await api('mode',{lan});close();await refresh();$('connect').textContent='Устройства';if(lan)$('connect').click()};
 if(state.configured&&!state.agent)return popup('Только на устройстве',sub('Локальные модели и диктовка работают на ПК. Для подключения телефона по QR разрешите локальную сеть на этот сеанс.'),btn('Разрешить локальную сеть',()=>mode(true),'primary'));
 if(!state.configured)return popup('Локальные устройства',btn('Mango ID · синхронизация',()=>account()),sub('По умолчанию разрешена работа только на этом ПК. Для QR и диктовки запустите с параметром --agent-port и номером порта своего Mango Web Agent 34.'));
 const ip=input('','text','IPv4 этого компьютера'),img=el('img',''),code=input('','text','Код телефона'),info=sub('Выберите Artex · подсказки на телефоне.'),finger=sub('');
 const files=input('','checkbox'),incoming=el('div','row');
 async function link(op){return api('pair',{op,ip:ip.value,files:files.checked,code:code.value})}
 async function poll(){try{const r=await link('status');info.textContent=r.state==='live'&&r.live?'Телефон подключён. Оставьте Bridge открытым.':r.state==='ready'?'Сверьте отпечаток, введите код телефона.':'Ожидание телефона';if(r.state==='live'){img.hidden=true;$('connect').textContent='Телефон · подключён'}
 incoming.replaceChildren();if(r.incoming)incoming.replaceChildren(btn('Прочитать '+r.incoming.name,async()=>reviewNotes(await api('pull',{ref:r.incoming.id}))))}catch(e){clearInterval(checkTimer);$('connect').textContent='Устройства';info.textContent=e.message}}
 const unpair=btn('Отключить',async()=>{clearInterval(checkTimer);await link('stop');$('connect').textContent='Устройства';close()});
 popup('Mobile Bridge · локальная сеть',btn('Отключить сеть и пару',()=>mode(false),'danger'),info,ip,btn('Создать QR',async()=>{
  const r=await link('new');img.src=r.qr;img.hidden=false;finger.textContent=r.check;clearInterval(checkTimer);checkTimer=setInterval(poll,1100)
 }),img,finger,code,el('label','check',files,'Дополнительно разрешить передачу файлов'),incoming,row(btn('Разрешить выбранное',async()=>{await link('allow');code.value='';await poll()}),unpair))
});
act(()=>refresh())();


bind('artex',()=>{window.open('/artex.html#'+key,'_blank','noopener,noreferrer')});

function reviewSite(){
 const u=input('','text','https://example.org/article');
 const consent=btn('Разрешить один просмотр',async()=>{
  const address=new URL(u.value.trim());
  if(address.protocol!=='https:'||address.username||address.password||address.search||address.hash)throw Error('Укажите HTTPS-адрес без параметров и фрагмента');
  if(!confirm('Получить текст одного документа с '+address.origin+'? Сайт увидит сетевой адрес ПК. Доступ закроется через минуту или при смене вкладки.'))return;
  const result=await api('tabgrant',{url:address.href});
  window.open('/reading.html#'+result.token,'_blank','noopener,noreferrer')
 },'primary');
 consent.disabled=!state.publicReview||!state.lan;
 popup('Разовая вкладка',sub('Без cookies, браузерного профиля, входа и загрузки внешних вложений. Выделение можно сохранить как заметку Mango.'),
  field('Адрес открытой страницы',u),row(consent,btn('Отозвать доступ',async()=>{await api('tabdrop');show('Доступ закрыт')})),
  ...(consent.disabled?[sub('Внешнее чтение выключено. Для него нужен отдельный запуск с --public-review и разрешение сети в Mango ID. Файлы Review и заметки доступны автономно.')]:[]))
}
