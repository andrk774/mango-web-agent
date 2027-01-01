// File cards are references, never copies. Native pickers are the only source of folder access.
(function(){
'use strict';
const MiB=1048576;
const uid=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
const clone=data=>JSON.parse(JSON.stringify(data));
const size=n=>n<0?'Размер неизвестен':n>=MiB?(n/MiB).toFixed(1)+' МиБ':n>=1024?Math.ceil(n/1024)+' КиБ':n+' Б';
const ext=name=>/\.([^. ]{1,14})$/.exec(name)?.[1].toLowerCase()||'';
const tidy=value=>String(value).replace(/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,'·').slice(0,330);
const words=value=>value.toLowerCase().replace(/ё/g,'е').trim().split(/\s+/).filter(Boolean);
const defaults=()=>({v:1,theme:'pine',compact:false,economy:false,groups:[
 {id:'work',name:'Работа',types:'doc docx xls xlsx ppt pptx pdf md txt csv odt odp ods rtf'},
 {id:'downloads',name:'Загрузки',types:''},
 {id:'check',name:'На проверку',types:'exe msi cmd vbs scr bat jar js apk zip 7z rar iso gz tar ps1 com dll'}],
 pins:{},shots:[]});
function classify(groups,name){
 const type=ext(name);
 // User rules override defaults. All unmatched entries go to the permanent inbox.
 return [...groups].reverse().find(g=>type&&g.types.split(' ').includes(type))?.id||'downloads';
}
function validate(data){
 if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Данные рабочего стола повреждены.');
 if(!Object.keys(data).length)return defaults();
 const valid=g=>Array.isArray(g)&&g.length>=1&&g.length<=12&&g.some(x=>x.id==='downloads')&&
  new Set(g.map(x=>x.id)).size===g.length&&g.every(x=>/^(work|downloads|check|[a-f0-9]{32})$/.test(x.id)&&
  typeof x.name==='string'&&x.name.length<=40&&typeof x.types==='string'&&x.types.length<=230);
 const layout=s=>valid(s.groups)&&s.pins&&typeof s.pins==='object'&&!Array.isArray(s.pins)&&Object.keys(s.pins).every(id=>/^[a-f0-9]{32}$/.test(id)&&s.groups.some(g=>g.id===s.pins[id]));
 if(data.v!==1||!layout(data)||!['pine','apricot','dusk'].includes(data.theme)||!Array.isArray(data.shots)||data.shots.length>6||!data.shots.every(layout))
  throw Error('Раскладка повреждена. Запись остановлена для сохранности данных.');
 return data;
}
const icons={
 pulse:'M3 12h4l3-9 4 18 3-9h4',
 space:'M3 7l3-3h12l3 3v12H3z M3 11h18 M7 15h3',
 folder:'M3 6a2 2 0 0 1 2-2h5l2.5 3H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM3 10h19',
 file:'M5 3h9l5 5v13H5z M14 3v6h5M9 13h6M9 17h4',
 scan:'M12 2l8 3v6q0 7-8 11-8-4-8-11V5zM8 11l3 3 5-6',
 search:'M17 17l5 5M19 10.5A8.5 8.5 0 1 1 2 10.5a8.5 8.5 0 1 1 17 0',
 photo:'M3 6h5l2-3h4l2 3h5v14H3z M16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
 safe:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
 add:'M12 4v16M4 12h16',board:'M3 3h7v8H3zM14 3h7v5h-7zM3 15h7v6H3zM14 12h7v9h-7z',
 layout:'M3 5h18v14H3zM3 10h18M14 10v9',reload:'M20 4v6h-6M4 20v-6h6 M20 10a8 8 0 0 0-15-2M4 14a8 8 0 0 0 15 2',
 download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',star:'M12 2q0 10 10 10-10 0-10 10 0-10-10-10 10 0 10-10',
 sliders:'M3 6h7m4 0h7M3 17h10m4 0h4M10 3v6M17 14v6'
};
function icon(key){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),p=document.createElementNS(svg.namespaceURI,'path');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('class','d-icon');
 p.setAttribute('d',icons[key]);svg.append(p);return svg;
}
const el=(tag,cls='',value='')=>{const n=document.createElement(tag);n.className=cls;n.textContent=value;return n};
const box=(cls,...nodes)=>{const n=el('div',cls);n.append(...nodes);return n};
const row=(...nodes)=>box('d-row',...nodes),hint=t=>el('p','d-hint',t),title=t=>el('h3','d-title',t);
const input=(name,value='',len=40)=>{const n=el('input','d-in');n.type='text';n.value=value;n.placeholder=name;n.setAttribute('aria-label',name);n.maxLength=len;return n};
function select(name,list,chosen){
 const n=el('select','d-in');n.setAttribute('aria-label',name);
 for(const [id,t] of list)n.add(new Option(t,id));
 n.value=chosen;return n;
}
let active;
function lock(){
 if(!active)return;
 const s=active;
 s.dispose?.();active=null;
 s.root.removeAttribute('aria-busy');s.root.classList.remove('d-vault');s.root.replaceChildren();document.body.classList.remove('desk-mobile');
}
function navigate(page,profile){
 if(page!=='desk378'){lock();return}
 if(active&&active.profile===(profile||ctx37.user))return;
 lock();
 const root=document.getElementById('desk378');
 const s=active={root,profile:profile||ctx37.user,mobile:!!profile};
 document.body.classList.toggle('desk-mobile',s.mobile);
 root.replaceChildren(hint('Открываю рабочий стол…'));
 mount(s).catch(err=>{
  if(active!==s)return;
  const b=el('button','d-button','Повторить');b.onclick=()=>{lock();navigate(page,profile)};
  root.replaceChildren(hint(err.message||'Не удалось открыть рабочий стол.'),b)
 });
}
async function mount(s){
 const {root,mobile}=s;
 if(!mobile){
  if(!state37)await refresh();
  s.profile=ctx37.user;
 }
 if(s!==active)return;
 const profile=s.profile,ctx=mobile?null:{...ctx37};
 const request=(op,action,data={},binary=false)=>mobile?
   native(op,{profile,request:{...data,action}}):hub(op,{...ctx,request:{...data,action}},binary);
 const desk=(op,data,binary)=>request('desk378',op,data,binary);
 const current=()=>{if(s!==active)throw Error('Рабочий стол закрыт.')};
 const rev={},queue={};
 const storeKey=k=>'mango378:desk:'+profile+':'+k;
 async function get(key){
  const r=mobile?JSON.parse(localStorage.getItem(storeKey(key))||'{"rev":0,"data":{}}'):await desk('get',{key});
  if(!Number.isSafeInteger(r.rev)||!r.data)throw Error('Не удалось загрузить настройки.');
  rev[key]=r.rev;return r.data;
 }
 function put(key,data){
  const snapshot=clone(data);
  const run=async()=>{
   if(mobile){
    const previous=JSON.parse(localStorage.getItem(storeKey(key))||'{"rev":0}');
    if(previous.rev!==rev[key])throw Error('Откройте рабочий стол заново. Данные изменились.');
    localStorage.setItem(storeKey(key),JSON.stringify({rev:rev[key]+1,data:snapshot}));
    rev[key]++;
   }else rev[key]=(await desk('put',{key,data:snapshot,rev:rev[key]})).rev;
  };
  return queue[key]=(queue[key]||Promise.resolve()).catch(()=>{}).then(run);
 }
 let board=validate(await get('board')),wall=await get('wall');
 current();
 let page='files',files=[],folders=[],temporary=[],query='',kind='',visible=36,busy=false,widgetsDispose,vaultDispose,spaceDispose,monitorDispose,pro,metrics;
 const monitor=(action,params)=>{current();return request('monitor379',action,params)};
 const scene=box('d-scene'),tools=box('d-tools'),content=box('d-body'),side=box('d-side'),message=el('div','d-msg');
 message.setAttribute('role','status');
 const notify=(text,bad=false)=>{
  if(s!==active)return;
  message.textContent=text;pro?.notice(text,bad);message.classList.toggle('d-bad',bad);
  if(bad)message.scrollIntoView({block:'nearest'});
 };
 const run=async fn=>{
  if(s!==active||busy)return;
  busy=true;root.setAttribute('aria-busy','true');notify('');
  try{await fn()}catch(e){notify(e.name==='AbortError'?'Действие отменено.':e.message||'Не удалось выполнить действие.',e.name!=='AbortError')}
  finally{busy=false;if(s===active)root.removeAttribute('aria-busy')}
 };
 function btn(text,fn,key='',glyph='',cls=''){
  const b=el('button','d-button '+cls,text);b.type='button';
  if(key)b.dataset.d=key;
  if(glyph)b.prepend(icon(glyph));
  b.onclick=()=>run(fn);return b;
 }
 function picker(label,key,multiple,handler,accept=''){
  const field=el('input');field.type='file';field.multiple=multiple;field.hidden=true;field.dataset.d=key;field.accept=accept;
  field.onchange=()=>{const list=Array.from(field.files);field.value='';if(list.length)run(()=>handler(list))};
  return box('d-picker',btn(label,()=>field.click(),'choose'+key,'add'),field)
 }
 function theme(){
  root.dataset.theme=board.theme;
  root.classList.toggle('d-compact',!!board.compact);
  root.classList.toggle('d-saving',!!board.economy);
  if(typeof wall.src==='string'&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(wall.src))scene.style.backgroundImage='linear-gradient(90deg,#102d34ec,#102d3480),url("'+wall.src+'")';
  else scene.style.backgroundImage='';
 }
 function hero(){
  // Fixed, original scenery. File names and all other user content use textContent.
  scene.innerHTML='<svg class="d-hills" viewBox="0 0 630 200" preserveAspectRatio="xMaxYMax slice" aria-hidden="true"><circle cx="453" cy="99" r="67" fill="#ffc26b"/><path d="M0 168L140 126 208 138 296 65 366 95 415 122 511 67 560 95 630 58V200H0" fill="#78b2a2"/><path d="m0 160 176-24 155-40 97 52 127-44 75-6v102H0" fill="#438b80"/><path d="m0 151 184-24 163 36 141-35 142 4v68H0" fill="#235b57"/><path d="m0 147 168-12 128 31 92 19 156-34 86 3v46H0" fill="#163e40"/><path d="M480 200q-78-17 15-35t-22-36q130 17 35 37t31 34" fill="#9bdfc1"/><path d="M245 44q9-5 16 2 5-8 14-7M349 31q7-2 12 3 4-5 10-4" fill="none" stroke="#f6f2cd" stroke-width="2"/></svg>';
  scene.append(box('d-heading',el('span','d-kicker','MANGO   /   38.1.1 r3'),el('h2','','Рабочий стол Pro'),
   row(btn('Подключить папку',attach,'attach','folder','d-sun'),picker('Добавить файлы','single',true,addFiles))));
  theme();
 }
 function fileGroup(f){return board.pins[f.id]||'downloads'}
 function setList(data){
  current();
  folders=data.folders;files=data.files;
 }
 async function sync(){
  setList(await desk('list'));
  if(folders.some(f=>!f.available||f.limited))
   notify('Некоторые папки недоступны или показаны частично. Откройте «Папки».');
 }
 async function attach(){
  if(mobile){
   const picked=await native('pick378',{profile});
   current();
   if(picked.cancelled)return notify('Выбор отменён.');
   await sync();
  }else{
   const {ticket}=await desk('pick');
   notify('Выберите папку в системном окне Windows.');
   while(true){
    await new Promise(resolve=>setTimeout(resolve,400));current();
    const r=await desk('selected',{ticket});
    if(r.cancelled)return notify('Выбор отменён.');
    if(!r.waiting){setList(r);break}
   }
  }
  query='';kind='';draw('files');
  notify('Папка подключена. Проверьте распределение по группам перед применением.');preview();
 }
 const all=()=>files.concat(temporary);
 function addFiles(list){
  if(temporary.length+list.length>100)throw Error('Можно добавить до 100 отдельных файлов за сеанс.');
  for(const file of list)temporary.push({id:uid(),name:file.name,file,size:file.size});
  query='';kind='';draw('files');preview();
  notify('Отдельные файлы доступны до выхода с рабочего стола. Для постоянного доступа подключите папку.');
 }
 async function fileBytes(f){
  if(f.size>32*MiB)throw Error('Выберите файл до 32 МиБ.');
  if(f.file)return f.file;
  if(!mobile){
   const bytes=await desk('read',{id:f.id},true);
   current();return new File([bytes],f.name);
  }
  let bytes=0,parts=[],action='read';
  try{
   while(true){
    current();const result=await desk(action,{id:f.id});
    const block=Uint8Array.from(atob(result.data),c=>c.charCodeAt(0));
    bytes+=block.length;
    if(bytes>32*MiB||(!block.length&&!result.done))throw Error('Не удалось прочитать файл целиком.');
    parts.push(block);
    if(result.done)break;
    action='more';
   }
  }catch(e){await desk('end',{id:f.id}).catch(()=>{});throw e}
  if(f.size>=0&&bytes!==f.size)throw Error('Размер изменился. Обновите список.');
  return new File(parts,f.name);
 }
 async function guard(file){
  current();
  return mobile?openGuard376('',file):MangoGuard376.desktop(file?{file}:{});
 }
 async function save(name,blob){
  current();
  if(mobile)return name.endsWith('.bin')?saveGuard376(name,blob):mangoSaveFile(name,blob);
  await download(name,blob);return true;
 }
 function persistent(layout){
  const copy=clone(layout);
  for(const f of temporary)delete copy.pins[f.id];
  return copy;
 }
 async function change(fn,msg,view=page){
  const copy=clone(board);
  fn(copy);validate(copy);
  await put('board',persistent(copy));current();board=copy;
  theme();draw(view);if(msg)notify(msg);
 }
 function matching(f){
  const g=board.groups.find(x=>x.id===fileGroup(f)),tokens=words([f.name,f.path||'',g?.name||''].join(' '));
  return (!kind||ext(f.name)===kind)&&words(query).every(q=>tokens.some(word=>word.includes(q)));
 }
 function fileRow(f){
  const sub=box('d-fileInfo',el('b','',tidy(f.name)),el('small','',size(f.size)+' · '+(f.folder?tidy(folders.find(x=>x.id===f.folder)?.name+'/'+f.path):'До выхода')));
  const group=select('Группа для '+f.name,board.groups.map(g=>[g.id,g.name]),fileGroup(f));group.dataset.d='move';
  group.onchange=()=>run(()=>change(b=>{b.pins[f.id]=group.value},'Ярлык перемещён.'));
  const action=btn('Проверить',async()=>{
   try{const file=await fileBytes(f);await guard(file)}
   catch(e){if(!f.file){await sync();draw('files')}throw e}
  },'scan','scan');
  const panel=row(group,action);
  if(f.file)panel.append(btn('Убрать',()=>{temporary=temporary.filter(v=>v!==f);delete board.pins[f.id];draw('files')},'unpin'));
  const tag=el('span','d-fileType',ext(f.name).slice(0,5).toUpperCase()||'ФАЙЛ');
  return box('d-file',box('d-fileTop',tag,sub),panel)
 }
 let searchArea;
 function groupsView(){
  const filtered=all().filter(matching);
  searchArea.replaceChildren();
  if((query||kind)&&!filtered.length){searchArea.append(hint('Совпадений нет. Измените запрос или сбросьте фильтр.'));return}
  const grid=box('d-groups');
  for(const g of board.groups){
   const subset=filtered.filter(f=>fileGroup(f)===g.id);
   if(!subset.length&&(query||kind))continue;
   const head=box('d-groupHead',icon(g.id==='check'?'scan':g.id==='downloads'?'download':'folder'),title(g.name),el('span','d-count',String(subset.length)));
   const card=box('d-card d-group',head);
   card.dataset.group=g.id;
   if(!subset.length)card.append(hint(g.id==='downloads'?'Здесь появятся добавленные файлы.':g.id==='check'?'Архивы и программы можно проверить в ClamAV.':g.types?'Правило · '+g.types.split(' ').slice(0,6).join(', '):'Переместите сюда нужные ярлыки.'));
   for(const f of subset.slice(0,visible))card.append(fileRow(f));
   if(subset.length>visible)card.append(btn('Показать ещё',()=>{visible+=36;groupsView()},'more'));
   grid.append(card);
  }
  searchArea.append(grid);
 }
 function filesView(){
  const q=input('Поиск по имени, пути или группе',query,160);q.type='search';q.dataset.d='search';
  const types=[...new Set(all().map(f=>ext(f.name)).filter(Boolean))].sort();
  if(!types.includes(kind))kind='';
  const pick=select('Тип файла',[['','Все типы'],...types.map(x=>[x,x.toUpperCase()])],kind);pick.dataset.d='type';
  pick.onchange=()=>{kind=pick.value;visible=36;groupsView()};
  q.oninput=()=>{query=q.value;visible=36;groupsView()};
  const filters=box('d-filters',box('d-search',icon('search'),q),pick,btn('Обновить',async()=>{await sync();draw('files')},'reload','reload'));
  const bar=box('d-bar',title('Файлы · '+all().length),row(btn('Настроить',()=>draw('layout'),'edit','sliders'),btn('Разложить',preview,'sort','layout','d-primary')));
  searchArea=box('d-output');
  content.append(filters,bar,searchArea);
  groupsView();
  if(!all().length)content.append(hint('Подключите папку для постоянного доступа или добавьте файлы на один сеанс. Оригиналы не перемещаются.'));
 }
 function preview(){
  const changes=all().map(f=>({f,to:classify(board.groups,f.name)})).filter(x=>x.to!==fileGroup(x.f));
  if(!changes.length){notify('Все ярлыки уже распределены по правилам. Изменить правила можно в «Раскладке».');return}
  const card=box('d-card',title('Предпросмотр · '+changes.length),hint('Будут перемещены только ярлыки. Расположение файлов на диске сохранится.'));
  const list=box('d-plan');
  for(const {f,to} of changes)list.append(box('d-planRow',el('span','',tidy(f.name)),el('b','','→ '+board.groups.find(g=>g.id===to).name)));
  card.append(list,row(btn('Применить',()=>change(b=>{for(const {f,to} of changes)b.pins[f.id]=to},'Ярлыки распределены.','files'),'apply','layout','d-primary'),btn('Отмена',()=>draw('files'),'cancel')));
  content.replaceChildren(card);
  s.cancel=()=>draw('files');
 }
 function sources(){
  content.append(box('d-card',title('Папки на устройстве'),hint('Сохраняются ссылки на выбранные папки. В одном списке до 500 файлов, глубина просмотра до 8 уровней. Имена, начинающиеся с точки, пропускаются. Для отдельных файлов действует доступ до выхода с рабочего стола.'),
   row(btn('Подключить',attach,'pickFolder','folder','d-primary'),btn('Обновить',async()=>{await sync();draw('sources')},'refreshFolders','reload'))));
  if(!folders.length)content.append(hint('Папок пока нет.'));
  for(const f of folders){
   const remove=btn('Отключить',async()=>{
    if(!confirm('Убрать из поиска и рабочего стола папку «'+tidy(f.name)+'»? Файлы останутся на месте.'))return;
    const ids=files.filter(x=>x.folder===f.id).map(x=>x.id);
    setList(await desk('detach',{id:f.id}));draw('sources');
    await change(b=>{for(const layout of [b,...b.shots])for(const id of ids)delete layout.pins[id]},'Папка отключена.');
   },'detach');
   content.append(box('d-card',box('d-bar',row(icon('folder'),title(tidy(f.name))),remove),
    hint(!f.available?'Папка не прочитана. Проверьте доступ и лимит в 500 файлов.':'В поиске · '+files.filter(x=>x.folder===f.id).length+(f.limited?' · Список неполный. Выберите папку меньшего размера.':''))));
  }
 }
 function editor(group){
  const name=input('Название группы',group?.name||''),types=input('Расширения через пробел',group?.types||'',200);
  const card=box('d-card',title(group?'Настроить группу':'Новая группа'),name);
  if(group?.id!=='downloads')card.append(hint('Расширения без точек, например pdf docx txt. При совпадении действует последняя группа в списке.'),types);
  else card.append(hint('В эту группу попадают все файлы без подходящего правила.'));
  const actions=row(btn('Сохранить',async()=>{
   const label=name.value.trim();
   if(!label||board.groups.some(g=>g.id!==group?.id&&g.name.toLowerCase()===label.toLowerCase()))throw Error('Укажите неповторяющееся название.');
   const parts=[...new Set(types.value.toLowerCase().split(/[.,;\s]+/).filter(Boolean))];
   if(parts.some(p=>!/[a-z0-9а-яё]/.test(p)||!/^[a-z0-9а-яё+-]{1,14}$/.test(p)))throw Error('Проверьте расширения.');
   await change(b=>{
    const data={id:group?.id||uid(),name:label,types:parts.join(' ')};
    if(group)b.groups[b.groups.findIndex(x=>x.id===group.id)]=data;
    else b.groups.push(data);
   },'Группа сохранена. Для сортировки выберите «Разложить».');
  },'saveGroup','','d-primary'),btn('Отмена',()=>draw('layout'),'cancel'));
  if(group&&group.id!=='downloads')actions.append(btn('Удалить группу',async()=>{
   if(confirm('Убрать группу и вернуть её ярлыки в основную папку?'))await change(b=>{
    b.groups=b.groups.filter(x=>x.id!==group.id);
    for(const [id,g] of Object.entries(b.pins))if(g===group.id)delete b.pins[id];
   },'Группа удалена. Файлы остались на месте.');
  },'deleteGroup'));
  card.append(actions);content.replaceChildren(card);s.cancel=()=>draw('layout');name.focus();
 }
 function layout(){
  const area=box('d-card',title('Порядок и правила'),hint('Стрелки меняют порядок карточек. Если расширение встречается несколько раз, при сортировке действует последняя группа.'));
  board.groups.forEach((g,i)=>{
   function move(n){
    const b=btn(n>0?'↓':'↑',()=>change(b=>{
     const [entry]=b.groups.splice(i,1);b.groups.splice(i+n,0,entry)
    }),n>0?'down':'up');
    b.disabled=!board.groups[i+n];b.setAttribute('aria-label',(n>0?'Ниже · ':'Выше · ')+g.name);return b;
   }
   const edit=btn(g.name,()=>editor(g),'editGroup','folder');
   area.append(box('d-order',row(edit,move(-1),move(1)),hint(g.id==='downloads'?'Остальные файлы':g.types||'Только вручную')));
  });
  if(board.groups.length<12)area.append(btn('Новая группа',()=>editor(),'addGroup','add'));
  const restore=box('d-card',title('Снимки раскладки'),hint('Сохраняются порядок, правила и распределение ярлыков подключённых папок на этом устройстве. До шести снимков. Содержимое файлов в снимок не входит.'));
  const label=input('Имя снимка','Мой стол '+new Date().toLocaleDateString('ru'));
  if(board.shots.length<6)restore.append(label,btn('Запомнить раскладку',()=>{
   if(!label.value.trim())throw Error('Назовите снимок.');
   return change(b=>{
    b.shots.unshift({name:label.value.trim(),groups:clone(b.groups),pins:persistent(b).pins,compact:b.compact,at:Date.now()})
   },'Раскладка сохранена.');
  },'snapshot','layout','d-primary'));
  for(const [i,shot] of board.shots.entries()){
   restore.append(box('d-order',el('b','',shot.name),hint(new Date(shot.at).toLocaleString('ru')),row(
    btn('Восстановить',async()=>{
     if(!confirm('Заменить текущую раскладку снимком «'+shot.name+'»?'))return;
     await change(b=>{b.groups=clone(shot.groups);b.pins=clone(shot.pins);b.compact=shot.compact},'Раскладка восстановлена.','files')
    },'restore'),
    btn('Убрать снимок',()=>{if(confirm('Удалить снимок раскладки?'))return change(b=>b.shots.splice(i,1),'Снимок удалён.')},'forget'))));
  }
  content.append(area,restore);
 }
 async function background(list){
  const file=list[0];
  if(!/^image\/(png|jpeg|webp)$/.test(file.type)||file.size>6*MiB)throw Error('Выберите PNG, JPEG или WebP до 6 МиБ.');
  const img=await createImageBitmap(file,{resizeWidth:1000,resizeQuality:'high'});
  let data;
  try{
   if(img.height>4000||img.height<80)throw Error('Выберите изображение с обычными пропорциями.');
   const c=document.createElement('canvas');c.width=img.width;c.height=Math.min(img.height,1100);
   c.getContext('2d').drawImage(img,0,(c.height-img.height)/2);
   data={src:c.toDataURL('image/jpeg',.8)};
   if(data.src.length>1360000)throw Error('Изображение слишком велико.');
  }finally{img.close()}
  current();await put('wall',data);current();wall=data;theme();draw('style');notify('Обои обновлены на этом устройстве.');
 }
 function style(){
  const palettes=row();
  for(const [key,label] of [['pine','Хвоя'],['apricot','Абрикос'],['dusk','Сумерки']]){
   const b=btn(label,()=>change(d=>d.theme=key),'theme');
   b.dataset.color=key;b.setAttribute('aria-pressed',String(board.theme===key));palettes.append(b);
  }
  const panel=box('d-card',title('Оформление'),palettes,hint('Обои для верхней части рабочего стола · PNG, JPEG или WebP до 6 МиБ.'));
  const set=row(picker('Выбрать фото','wall',false,background,'image/jpeg,image/webp,image/png'));
  if(wall.src)set.append(btn('Вернуть пейзаж',async()=>{await put('wall',{});current();wall={};theme();draw('style')},'resetWall'));
  panel.append(set);
  for(const [id,label] of [['compact','Компактные карточки'],['economy','Энергосбережение · без анимации']]){
   const toggle=btn(label,()=>change(b=>b[id]=!b[id]),id);
   toggle.setAttribute('aria-pressed',String(!!board[id]));panel.append(toggle)
  }
  panel.append(hint('В режиме энергосбережения отключаются эффекты движения. Системная настройка уменьшения анимации имеет приоритет.'));
  content.append(panel);
 }
 async function capture(){
  if(page==='vault')return;
  if(mobile){
   if(!confirm('Сохранить снимок видимой части Mango? На нём могут быть названия файлов или заметки.'))return;
   const saved=await captureDesk378(profile);
   notify(saved?'Снимок сохранён.':'Сохранение отменено.');return;
  }
  if(!navigator.mediaDevices?.getDisplayMedia)throw Error('Для снимка используйте браузер с поддержкой захвата экрана.');
  const stream=await navigator.mediaDevices.getDisplayMedia({video:true,audio:false,preferCurrentTab:true});
  try{
   current();
   const v=document.createElement('video');v.muted=true;v.srcObject=stream;
   await v.play();
   const c=document.createElement('canvas');c.width=v.videoWidth;c.height=v.videoHeight;
   c.getContext('2d').drawImage(v,0,0);
   const shot=await new Promise(r=>c.toBlob(r,'image/png'));
   if(!shot)throw Error('Снимок не создан.');
   await save('Mango-Desktop.png',shot);
  }finally{stream.getTracks().forEach(t=>t.stop())}
 }
 function assistant(){
  const q=input('Например, найти документы или показать архивы','',160);
  const results=box('d-results');
  function search(){
   const text=q.value.trim();
   if(!text)throw Error('Введите запрос.');
   if(/^(?:открой |покажи |проверить )?(?:монитор|нагрузку|загрузку|процессы|автозагрузку|нагрузка|память|диспетчер задач)[.!?]?$/i.test(text))return draw('monitor');
   if(/(?:дубликат|занима[ею]т место|освободи.*место|очист[ик].*кэш|место на диске)/i.test(text))return draw('space',/дубликат/i.test(text)?'dups':/очист|освободи/i.test(text)?'clean':'size');
   let list=all(),description='Результаты поиска';
   const rules=[[/архив/i,['zip','7z','rar','gz','tar']], [/документ/i,words(defaults().groups[0].types)], [/фото|картин|изображ/i,['jpg','jpeg','gif','png','webp','svg']], [/музык|аудио/i,['mp3','wav','flac','m4a','ogg']]];
   const category=rules.find(([re])=>re.test(text));
   if(category){description='Файлы выбранного типа';list=list.filter(f=>category[1].includes(ext(f.name)))}
   else if(/провер|опасн/i.test(text)){description='По расширению · результат проверки даст ClamAV';list=list.filter(f=>classify(defaults().groups,f.name)==='check')}
   else{const tokens=words(text).filter(t=>!['найти','покажи','показать','файл','файлы','найди'].includes(t));list=list.filter(f=>tokens.every(t=>words(f.name).some(x=>x.includes(t))))}
   results.replaceChildren(hint(description+' · '+list.length));
   for(const f of list.slice(0,24))results.append(fileRow(f));
   if(list.length>24)results.append(hint('Показаны первые 24. Уточните поиск.'));
  }
  const panel=box('d-card',title('Локальный помощник'),hint('Быстрый поиск использует правила и имена файлов. Содержимое не читается.'),q,
   row(btn('Найти',search,'ask','search','d-primary'),btn('Найти архивы',()=>{q.value='архивы';search()},'archives')));
  q.onkeydown=e=>{if(e.key==='Enter')run(search)};
  if(!mobile){
   const models=state37.models||[];
   if(models.length){
    const pick=select('Локальная модель',models.map(m=>[m.index,m.name]),models[0].index);
    panel.append(pick,btn('Передать вопрос локальной модели',()=>{
     if(!q.value.trim())throw Error('Введите вопрос.');
     if(($('query').value||$('material').value)&&!confirm('Заменить текст в редакторе команды?'))return;
     $('mobile').value='';$('mobile').onchange();$('skill').value='off';
     $('kind').value='chat';$('material').value='';$('query').value=q.value;
     for(let i=0;i<3;i++)$('role'+i).value=pick.value;
     show('team');$('query').focus();
    },'model','star'),hint('В редактор попадёт только ваш вопрос. Запуск на ПК подтвердите после просмотра.'));
   }else panel.append(hint('Для ответов локальной модели подключите GGUF в разделе «Модели». Поиск работает и без неё.'));
  }
  panel.append(row(btn('Проверить нагрузку',()=>draw('monitor'),'helpMonitor','pulse'),btn('Найти дубликаты',()=>draw('space','dups'),'helpSpace','space')));
  content.append(panel,results);
 }
 function draw(which,spaceMode='size'){
  current();
  spaceDispose?.();spaceDispose=null;monitorDispose?.();monitorDispose=null;
  page=which;s.cancel=null;vaultDispose?.();vaultDispose=null;
  pro?.switchPage(page);metrics?.navigate(page,!!board.economy);
  const vault=which==='vault';
  const wide=['monitor','space'].includes(which);
  root.classList.toggle('p379-wide',wide);
  scene.hidden=vault;side.hidden=vault||wide;root.classList.toggle('d-vault',vault);
  tools.replaceChildren();content.replaceChildren();
  for(const [key,label,glyph] of [['files','Файлы','board'],['monitor','Монитор','pulse'],['space','Место','space'],['sources','Папки','folder'],['layout','Раскладка','layout'],['style','Вид','sliders'],['assistant','Помощник','star'],['vault','Сейф','safe']]){
   const b=btn(label,()=>draw(key),key,glyph);b.setAttribute('aria-pressed',String(key===which));tools.append(b);
  }
  if(!vault)tools.append(btn('Снимок',capture,'capture','photo'));
  if(vault){
   vaultDispose=MangoVault378.mount(content,{profile,notify,save,call:(op,params)=>{current();return request('vault378',op,params)}});
  }else if(which==='space'){
   spaceDispose=MangoSpace379.mount(content,{mode:spaceMode,mobile,all,folders:()=>folders,fileBytes,guard,notify,sync,save,desk,
    locks:file=>monitor('locks',{id:file.id}),cancel:fn=>{s.cancel=fn},
    removeTemporary:ids=>{temporary=temporary.filter(f=>!ids.includes(f.id));for(const id of ids)delete board.pins[id]}});
  }else if(which==='monitor'){
   monitorDispose=metrics.view(content);
  }else ({files:filesView,sources,layout,style,assistant})[which]();
 }
 function back(){
  if(busy){notify('Дождитесь окончания действия.');return true}
  if(pro?.back())return true;
  if(s.cancel){s.cancel();return true}
  if(page!=='files'){draw('files');return true}
  return false;
 }
 s.back=back;
 const onKey=e=>{if(e.key==='Escape'&&document.getElementById('guard376').hidden&&back()){e.preventDefault();e.stopPropagation()}};
 const onVisible=()=>{if(!document.hidden&&s===active&&!busy&&folders.length&&!['vault','space','monitor'].includes(page)&&!s.cancel)run(async()=>{await sync();if(page==='files'||page==='sources')draw(page)})};
 document.addEventListener('keydown',onKey);
 document.addEventListener('visibilitychange',onVisible);
 s.dispose=()=>{
  document.removeEventListener('keydown',onKey);document.removeEventListener('visibilitychange',onVisible);
  vaultDispose?.();spaceDispose?.();monitorDispose?.();metrics?.dispose();pro?.dispose();
  widgetsDispose?.();temporary=[];files=[];
 };
 hero();root.replaceChildren(scene,tools,message,box('d-columns',content,side));
 const go=page=>run(()=>{draw(page);tools.scrollIntoView({block:'nearest'})});
 pro=MangoPro379.mount(root,{scene,side,mobile,go,notify,profile,guard:()=>run(()=>guard())});
 metrics=MangoMonitor379.create({mobile,monitor,notify,go,save,load:()=>get('metrics379'),
   persist:data=>put('metrics379',data),indicator:data=>pro.indicator(data)});
 widgetsDispose=MangoWidgets378.mount(side,{profile,mobile,load:()=>get('widgets'),save:data=>put('widgets',data),notify,focusChange:(end,left)=>pro.focus(end,left),openGuard:()=>guard()});
 draw('files');
 await run(async()=>{await sync();draw('files')});
}
window.MangoDesk378=Object.freeze({navigate,lock,back:()=>!!active?.back?.()});
})();
