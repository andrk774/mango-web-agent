// The only destructive operation targets a native, previewed list of Mango scratch files.
// Connected folders are read-only. Temporary references are kept in the parent workspace.
(function(){
'use strict';
const MiB=1024*1024;
const categories=[
 ['Документы','pdf doc docx xls xlsx ods csv md txt rtf ppt pptx odt odp'],
 ['Фото','jpg jpeg png webp heic gif tiff bmp raw avif'],
 ['Видео','mkv avi mov webm mp4 mpg m4v'],
 ['Аудио','flac mp3 ogg wav m4a opus aac'],
 ['Архивы','zip gz tgz tar rar 7z bz2 xz'],
 ['Программы','apk exe dll msi jar'],
 ['Прочее','']
];
const types=new Map(categories.flatMap(([label,exts],i)=>exts.split(' ').map(ext=>[ext,i])));
const extension=f=>/\.([a-z0-9]{1,12})$/i.exec(f.name)?.[1].toLowerCase()||'';
const category=f=>types.get(extension(f))??categories.length-1;
const photo=f=>['jpg','jpeg','png','webp'].includes(extension(f));
const clean=s=>String(s).replace(/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,'·');
const lower=s=>s.toLowerCase().replace(/ё/g,'е');
const known=f=>Number.isSafeInteger(f.size)&&f.size>=0;
const weight=f=>known(f)?f.size:0;
const total=files=>files.reduce((a,f)=>a+weight(f),0);
const largest=(a,b)=>weight(b)-weight(a)||a.name.localeCompare(b.name,'ru');
function bytes(n){
 if(!Number.isFinite(n)||n<0)return 'Размер неизвестен';
 const i=Math.min(4,Math.floor(Math.log2(Math.max(1,n))/10));
 return (n/1024**i).toLocaleString('ru-RU',{maximumFractionDigits:1})+' '+['Б','КиБ','МиБ','ГиБ','ТиБ'][i];
}
const el=(tag,cls='',str='')=>{const n=document.createElement(tag);n.className=cls;n.textContent=str;return n};
const box=(cls,...kids)=>{const n=el('div',cls);n.append(...kids);return n};
const row=(...kids)=>box('d-row',...kids);
const hint=t=>el('p','d-hint',t);
const title=t=>el('h3','d-title',t);
function chip(text,fn,key,glyph=''){
 const b=el('button','d-button '+glyph,text);
 b.type='button';b.dataset.space=key;b.onclick=fn;return b;
}
function groups(files,by){
 const index=new Map();
 for(const f of files){
  const key=by(f);
  if(!index.has(key))index.set(key,[]);
  index.get(key).push(f);
 }
 return index;
}
async function hash(file,read){
 const bytes=await read(file);
 if(bytes.size!==file.size)throw Error('Изменился размер.');
 const digest=await crypto.subtle.digest('SHA-256',await bytes.arrayBuffer());
 return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
}

function mount(container,ctx){
 const root=box('sp379');
 container.append(root);
 const modes=[['size','Карта места'],['dups','Дубликаты'],['clean','Очистка']];
 let alive=true,mode='size',epoch=0,query='',source='',kind=-1,visible=20,selection=null;
 const current=id=>alive&&epoch===id;
 const folder=f=>f.folder?clean(ctx.folders().find(d=>d.id===f.folder)?.name||'Папка'):'Разовые файлы';
 const path=f=>folder(f)+' / '+clean(f.path||f.name);
 const matches=()=>{
  const terms=lower(query.trim()).split(/\s+/);
  return ctx.all().filter(f=>(!source||source===(f.folder||'single'))&&
   terms.every(t=>lower(path(f)).includes(t))).sort(largest);
 };
 function reset(){
  epoch++;ctx.cancel(null);selection=null;
 }
 function change(key){
  reset();mode=key;kind=-1;visible=20;draw();
 }
 function draw(){
  const nav=row();
  nav.classList.add('sp-nav');
  for(const [id,label] of modes){
   const button=chip(label,()=>change(id),id);
   button.setAttribute('aria-pressed',String(id===mode));
   nav.append(button);
  }
  root.replaceChildren(nav);
  if(mode==='clean'){cleanup();return}
  const fields=box('sp-fields');
  const search=el('input','d-in');
  search.type='search';search.maxLength=160;search.value=query;
  search.placeholder='Имя, путь или расширение';search.dataset.space='search';
  search.setAttribute('aria-label','Поиск в подключённых папках');
  const choose=el('select','d-in');
  choose.dataset.space='folders';choose.setAttribute('aria-label','Источник файлов');
  choose.add(new Option('Все источники',''));
  for(const d of ctx.folders())choose.add(new Option(clean(d.name),d.id));
  if(ctx.all().some(f=>!f.folder))choose.add(new Option('Разовые файлы','single'));
  choose.value=source;
  if(choose.selectedIndex<0)choose.value=source='';
  const result=box('sp-result');
  const render=()=>{
   reset();query=search.value;source=choose.value;visible=20;kind=-1;
   const files=matches();
   result.replaceChildren();
   if(mode==='dups')duplicates(result,files);
   else map(result,files);
  };
  const update=chip('Обновить',async()=>{
   const id=++epoch;update.disabled=true;
   try{await ctx.sync();if(current(id))change(mode)}
   catch(e){if(current(id))ctx.notify(e.message,true)}
   finally{update.disabled=false}
  },'refresh');
  search.oninput=choose.onchange=render;
  fields.append(search,choose,update);
  root.append(fields);
  if(ctx.folders().some(d=>!d.available||d.limited)){
   root.append(hint('Есть недоступные или неполные папки. Вкладка «Папки» покажет подробности.'));
  }
  root.append(result);
  render();
 }
 function map(result,files){
  const sum=total(files),unknown=files.filter(f=>!known(f)).length;
  const overview=box('d-card sp-map',box('d-bar',
    box('sp-total',el('span','sp-caption','Размер файлов'),el('strong','',bytes(sum))),
    el('span','sp-count','Найдено · '+files.length)));
  result.append(overview);
  if(!files.length){
   overview.append(hint(ctx.all().length?'Ничего не найдено. Измените запрос или источник.':
    'Подключите папку или добавьте файлы вверху рабочего стола.'));
   return;
  }
  const tiles=box('sp-tiles'),bar=box('sp-meter');
  const listing=box('d-card sp-list');
  const slices=Array.from(groups(files,category),([i,list])=>({i,list,n:total(list)})).sort((a,b)=>b.n-a.n);
  for(const {i,list,n} of slices){
   const tile=chip('',()=>{
    kind=kind===i?-1:i;visible=20;reset();refresh();
   },'category','sp-tile');
   tile.dataset.part=i;
   tile.append(el('span','sp-dot'),el('span','sp-lbl',categories[i][0]+' · '+list.length),el('b','',bytes(n)));
   tiles.append(tile);
   if(n){
    const piece=el('span','sp-piece');
    piece.dataset.part=i;piece.style.flexGrow=String(n/sum*100);
    piece.title=categories[i][0]+' · '+bytes(n);
    bar.append(piece);
   }
  }
  if(sum)overview.append(bar);
  overview.append(tiles,hint('Сумма по ярлыкам. Один файл из пересекающихся папок может учитываться дважды.'+
    (unknown?' Без размера · '+unknown+'.':'')));
  result.append(listing);
  function refresh(){
   for(const btn of tiles.children)btn.setAttribute('aria-pressed',String(+btn.dataset.part===kind));
   for(const piece of bar.children)piece.classList.toggle('sp-dim',kind!==-1&&+piece.dataset.part!==kind);
   const selected=kind===-1?files:files.filter(f=>category(f)===kind);
   const header=box('d-bar',title(kind===-1?'По размеру':categories[kind][0]),el('span','sp-count',String(selected.length)));
   listing.replaceChildren(header);
   listRows(listing,selected,refresh);
  }
  refresh();
 }
 function listRows(target,files,refresh){
  for(const file of files.slice(0,visible))target.append(fileRow(file));
  if(files.length>visible)target.append(chip('Показать ещё',()=>{visible+=20;reset();refresh()},'more'));
 }

 function fileRow(f){
  const info=box('sp-info',el('b','',clean(f.name)),el('small','',path(f)));
  const actions=row(),detail=box('sp-detail');
  const panel=box('sp-file',box('sp-item',info,el('strong','sp-amount',known(f)?bytes(f.size):'Нет размера')),actions,detail);
  async function detailView(load){
   if(selection)selection();
   const id=++epoch;
   function close(){
    epoch++;detail.replaceChildren();selection=null;ctx.cancel(null);
   }
   selection=close;ctx.cancel(close);
   const view=box('sp-view',hint('Чтение…'));
   detail.append(view,chip('Закрыть',close,'close'));
   try{const node=await load(id);if(current(id))view.replaceChildren(node)}
   catch(e){if(current(id))view.replaceChildren(hint(e.message||'Файл недоступен. Обновите список.'))}
  }
  if(photo(f))actions.append(chip('Посмотреть',()=>detailView(async id=>{
   if(f.size>16*MiB)throw Error('Для просмотра выберите фото до 16 МиБ.');
   const file=await ctx.fileBytes(f);
   if(!current(id))return;
   if(file.size>16*MiB)throw Error('Для просмотра выберите фото до 16 МиБ.');
   // Reuse the photo editor's header checks before decoding. No SVG or URL loading.
   window.mountCare373.dimensions(await file.arrayBuffer());
   const img=await createImageBitmap(file);
   try{
    if(!current(id))return;
    const canvas=el('canvas','sp-photo'),scale=Math.min(1,1600/Math.max(img.width,img.height));
    canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));
    canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
    canvas.setAttribute('aria-label',clean(f.name));
    return box('sp-preview',canvas,hint(img.width+' × '+img.height+' пикс.'));
   }finally{img.close()}
  }),'photo'));
  if(f.folder&&!ctx.mobile&&ctx.locks)actions.append(chip('Кто использует',()=>detailView(async()=>{
   const data=await ctx.locks(f);
   if(!data.supported)return hint('Список процессов доступен в Windows.');
   const result=box('sp-processes');
   if(!data.items.length)result.append(hint('Windows не нашла приложений, удерживающих этот файл.'));
   for(const item of data.items)result.append(hint(clean(item.name)+' · PID '+item.pid));
   return result;
  }),'locks'));
  const scan=chip('Проверить',async()=>{
   const id=epoch;
   scan.disabled=true;
   try{
    const file=await ctx.fileBytes(f);
    if(current(id))await ctx.guard(file);
   }catch(e){if(current(id))ctx.notify(e.message,true)}
   finally{scan.disabled=false}
  },'scan');
  if(f.size>32*MiB){scan.disabled=true;scan.textContent='Проверка до 32 МиБ'}
  actions.append(scan);
  return panel;
 }

 function duplicates(result,files){
  const panel=box('d-card',title('Совпадающее содержимое'),
   hint('Сравним SHA-256 у файлов одного размера до 32 МиБ. Читаем по одному, только на этом устройстве. Результаты не сохраняются.'));
  result.append(panel);
  if(!globalThis.crypto?.subtle){
   panel.append(hint('В этом браузере сравнение недоступно. Обновите браузер или Android System WebView.'));
   return;
  }
  const available=files.filter(f=>known(f)&&f.size<=32*MiB);
  const candidates=[...groups(available,weight).values()].filter(batch=>batch.length>1).flat();
  const omitted=files.length-available.length;
  const label=hint('Для сравнения · '+candidates.length+' из '+files.length+' ('+bytes(total(candidates))+').'+
   (omitted?' Пропущено из-за размера · '+omitted+'.':''));
  panel.append(label);
  if(!candidates.length){
   panel.append(hint(files.length?'Подходящих пар нет. Измените фильтры или добавьте файлы.':'Нет файлов для сравнения.'));
   return;
  }
  const status=box('sp-progress'),output=box('sp-result');
  const start=chip('Сравнить файлы',compare,'compare','d-primary');
  status.setAttribute('role','status');
  panel.append(start,status);result.append(output);
  async function compare(){
   reset();const id=epoch;
   start.disabled=true;output.replaceChildren();
   const progress=el('progress','sp-gauge'),report=hint('');
   progress.max=candidates.length;progress.value=0;progress.setAttribute('aria-label','Сравнение файлов');
   const stop=()=>{
    reset();start.disabled=false;status.replaceChildren(hint('Сравнение остановлено. Файлы остались на месте.'));
   };
   ctx.cancel(stop);
   status.replaceChildren(progress,row(report,chip('Остановить',stop,'stop')));
   const index=new Map();
   let failed=0;
   for(const f of candidates){
    if(!current(id))return;
    report.textContent=progress.value+' из '+candidates.length+' · '+clean(f.name);
    try{
     const digest=await hash(f,ctx.fileBytes);
     if(!current(id))return;
     const key=f.size+':'+digest;
     if(!index.has(key))index.set(key,[]);
     index.get(key).push(f);
    }catch(e){failed++}
    progress.value++;
   }
   if(!current(id))return;
   ctx.cancel(null);start.disabled=false;
   const found=[...index.values()].filter(g=>g.length>1);
   status.replaceChildren(hint('Проверено · '+(candidates.length-failed)+' из '+candidates.length+
    '. Групп совпадений · '+found.length+'.'+(failed?' Не удалось прочитать · '+failed+'. Обновите список.':'')));
   if(!found.length)return;
   output.append(hint('Один файл может быть доступен из нескольких папок. Проверьте пути. Оригиналы остаются на месте.'));
   const display=()=>{
    output.querySelectorAll('.sp-dups, [data-space=more]').forEach(n=>n.remove());
    for(const [i,list] of found.slice(0,visible).entries()){
     const group=box('d-card sp-dups',box('d-bar',title('Совпадение '+(i+1)),el('span','sp-count',list.length+' × '+bytes(list[0].size))));
     for(const file of list)group.append(fileRow(file));
     output.append(group);
    }
    if(found.length>visible)output.append(chip('Показать ещё',()=>{visible+=20;reset();display()},'more'));
   };
   display();
  }
 }

 function cleanup(){
  const panel=box('d-card',title('Временные файлы Mango'),
   hint((ctx.mobile?'Остатки рендера и антивирусной проверки':'Остатки 3D-конвертации и антивирусной проверки')+
        ' старше суток. Документы, подключённые папки, карантин и настройки не затрагиваются.'));
  const preview=chip('Найти временные файлы',find,'preview','d-primary');
  const result=box('sp-result');
  result.setAttribute('role','status');
  panel.append(preview,result);
  root.append(panel);
  const temporary=ctx.all().filter(f=>f.file);
  if(temporary.length){
   const refs=box('d-card',title('Разовые ярлыки'),
    hint('Выбранные ярлыки исчезнут из текущего сеанса. Файлы останутся на устройстве, место на диске не изменится.'));
   refs.append(selectionForm(temporary.map(f=>({...f,name:clean(f.name)})),true));
   root.append(refs);
  }
  async function find(){
   reset();const id=epoch;preview.disabled=true;
   result.replaceChildren(hint('Проверяем кэш Mango…'));
   try{
    const data=await ctx.desk('cachePreview');
    if(!current(id))return;
    result.replaceChildren(data.supported===false?hint('Кэш в этой среде недоступен.'):
      data.items.length?selectionForm(data.items,false):hint(data.limited?'Подходящих файлов в проверенной части кэша нет.':'Старых временных файлов нет.'));
    if(data.limited)result.prepend(hint('Список неполный. За раз доступны до 100 файлов и 256 МиБ. Занятые файлы могут быть пропущены.'));
   }catch(e){if(current(id))result.replaceChildren(hint(e.message||'Не удалось проверить кэш.'))}
   finally{preview.disabled=false}
  }
  function selectionForm(list,refs){
   const controls=box('sp-picks'),choices=[];
   const form=box('sp-result',controls);
   const summary=hint(''),review=chip('Проверить выбор',confirm,'review');
   for(const item of list){
    const label=el('label','sp-pick'),box=el('input');
    box.type='checkbox';box.dataset.space=refs?'ref':'cache';
    choices.push([box,item]);
    box.onchange=tally;
    label.append(box,el('span','',clean(item.name)),el('b','',bytes(item.size)));
    controls.append(label);
   }
   const chosen=()=>choices.filter(([input])=>input.checked).map(([,item])=>item);
   function tally(){
    const picked=chosen();
    summary.textContent='Выбрано · '+picked.length+' из '+list.length+' ('+bytes(total(picked))+')';
    review.disabled=!picked.length;
   }
   function restore(){
    ctx.cancel(null);
    form.replaceChildren(controls,box('d-bar',summary,review));tally();
   }
   function confirm(){
    const picked=chosen();
    if(!picked.length)return;
    const names=box('sp-picks');
    for(const item of picked)names.append(hint(clean(item.name)+' · '+bytes(item.size)));
    const confirmButton=chip(refs?'Убрать ярлыки':'Удалить временные файлы',apply,'confirm','d-primary');
    const back=chip('Отмена',restore,'cancel');
    ctx.cancel(restore);
    form.replaceChildren(hint(refs?'Убрать ярлыки из этого сеанса?':
      'Безвозвратно удалить выбранные временные файлы ('+bytes(total(picked))+')?'),names,row(back,confirmButton));
    async function apply(){
     if(confirmButton.disabled)return;
     confirmButton.disabled=back.disabled=true;
     const ids=picked.map(f=>f.id);
     reset();
     if(refs){
      ctx.removeTemporary(ids);change('clean');ctx.notify('Убрано ярлыков · '+ids.length+'. Файлы сохранены.');return;
     }
     const id=epoch;
     preview.disabled=true;
     try{
      const data=await ctx.desk('cacheClean',{ids});
      if(!current(id))return;
      result.replaceChildren(hint('Удалено временных файлов · '+data.count+' ('+bytes(data.bytes)+').'+
       (data.count===ids.length?'':' Изменённые или недоступные файлы пропущены.')));
     }catch(e){if(current(id))result.replaceChildren(hint(e.message||'Не удалось удалить файлы. Обновите список.'))}
     finally{preview.disabled=false}
    }
   }
   restore();return form;
  }
 }
 change(ctx.mode==='clean'||ctx.mode==='dups'?ctx.mode:'size');
 return ()=>{alive=false;reset();root.remove()};
}

window.MangoSpace379=Object.freeze({mount});
})();
