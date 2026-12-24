// Compiled inside the desktop instance. No API or account is needed for storage.
  const batchLimit=100*1024*1024;
  const vaultPath=file=>file.webkitRelativePath?file.webkitRelativePath.split('/').slice(1).join('/'):file.name;
  function validPath(path){
   return typeof path==='string'&&path.length<=1800&&!/[\\:\u0000-\u001f]/.test(path)&&
    path.split('/').every(s=>!['','..','.','__proto__','constructor','prototype'].includes(s))
  }
  async function vaultTx(mode,action){
   const db=await new Promise((ok,fail)=>{
    if(!globalThis.indexedDB)return fail(Error('Хранилище недоступно. Откройте Mango в обычном окне браузера.'));
    const req=indexedDB.open('mango-desktop-files',2);
    req.onupgradeneeded=()=>{
     if(!req.result.objectStoreNames.contains('files'))req.result.createObjectStore('files',{keyPath:'path'});
     if(!req.result.objectStoreNames.contains('trash'))req.result.createObjectStore('trash',{keyPath:'key'})
    };
    req.onblocked=()=>fail(Error('Закройте остальные вкладки Mango и откройте архив снова.'));
    req.onsuccess=()=>ok(req.result);
    req.onerror=()=>fail(Error('Не удалось открыть архив. Проверьте разрешения браузера.'))
   });
   try{
    return await new Promise((ok,fail)=>{
     const tx=db.transaction(['files','trash'],mode),store=tx.objectStore('files');
     const req=store.getAll();let value;
     req.onsuccess=()=>{
      try{value=action(req.result,store,tx.objectStore('trash'))}
      catch(err){tx.abort();fail(err)}
     };
     tx.oncomplete=()=>ok(value);
     tx.onabort=()=>fail(Error(tx.error?.name==='QuotaExceededError'?'В хранилище браузера недостаточно места.':'Изменения в архиве отменены. Проверьте доступное место.'))
    })
   }finally{db.close()}
  }
  async function saveVault(batch,source,remote=null,expectedPart=null){
   if(!batch.length)throw Error('Сначала выберите файлы.');
   if(batch.length>3000||batch.reduce((n,r)=>n+r.file.size,0)>batchLimit)throw Error('Выберите до 3000 файлов общим размером до 100 МиБ за раз.');
   if(!globalThis.crypto?.subtle)throw Error('Для архива откройте Mango через HTTPS или по локальному адресу.');
   const copies=[];
   for(const {path,file} of batch){
    if(!validPath(path))throw Error('Неподдерживаемое имя файла. Проверьте названия папок и файлов.');
    const bytes=await file.arrayBuffer();
    const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
    if(expectedPart&&digest!==expectedPart)throw Error('Файл изменён во время чтения. Выберите его заново.');
    if(remote&&(path!==remote.path||remote.digest!==digest||file.size!==remote.length))throw Error('Контрольная сумма полученного файла не совпала.');
    copies.push({path,original:path,digest,source,added:Date.now(),name:file.name,
     file:new File([bytes],file.name,{type:file.type,lastModified:file.lastModified})})
   }
   const saved=await vaultTx('readwrite',(records,store)=>{
    const paths=new Set(records.map(r=>tidy(r.path)));
    const known=new Set(records.flatMap(r=>[r.digest+r.original,r.digest+r.path]));
    let n=0;
    for(const r of copies){
     if(known.has(r.digest+r.original))continue;
     const index=r.original.lastIndexOf('.'),at=index>r.original.lastIndexOf('/')+1?index:r.original.length;
     let i=1;
     while(paths.has(tidy(r.path)))r.path=r.original.slice(0,at)+' ('+(++i)+')'+r.original.slice(at);
     r.name=r.path.split('/').at(-1);
     known.add(r.digest+r.original);known.add(r.digest+r.path);paths.add(tidy(r.path));
     store.add(r);n++
    }
    return n
   });
   if(remote||expectedPart)return saved;
   if(isLoopback&&get('sync-link',''))syncNow();
   notice('В архиве сохранено · '+saved+'  ·  Повторов пропущено · '+(copies.length-saved))
  }
  async function telegramAttachments(files){
   const map=new Map(files.map(file=>[vaultPath(file),file]));
   const json=map.get('result.json');
   if(!json||json.size>32*1024*1024)throw Error('Выберите папку экспорта Telegram Desktop с result.json до 32 МиБ в её корне.');
   let obj;
   try{obj=JSON.parse((await json.text()).replace(/^\uFEFF/,''))}
   catch{throw Error('Не удалось прочитать result.json. Выберите формат JSON в Telegram Desktop.')}
   const paths=new Set();
   const scan=list=>{
    if(!Array.isArray(list))return;
    for(const chat of list)if(Array.isArray(chat?.messages))for(const m of chat.messages){
     for(const key of ['file','photo']){
      const path=m?.[key];
      if(!validPath(path)||path==='result.json'||path.startsWith('(')&&path.endsWith(')'))continue;
      paths.add(path)
     }
    }
   };
   scan([obj]);scan(obj?.chats?.list);scan(obj?.left_chats?.list);
   const batch=[...paths].filter(path=>map.has(path)).map(path=>({path,file:map.get(path)}));
   if(!batch.length)throw Error('Вложений в папке не найдено. При экспорте JSON включите фотографии или файлы.');
   return {batch,missing:paths.size-batch.length}
  }
  async function vault(){
   const panel=$('body');
   panel.innerHTML='<p>Открываю локальный архив…</p>';
   const here=()=>!signal.aborted&&$('body')===panel;
   const records=await vaultTx('readonly',rows=>rows.sort((a,b)=>b.added-a.added||a.path.localeCompare(b.path,'ru')));
   if(!here())return;
   const total=list=>list.reduce((n,r)=>n+r.file.size,0);
   const tg=ico('plane',19);
   panel.innerHTML=`<div class="line"><div class="row"><span class="eyebrow">На этом устройстве</span>
    <b id="vaultStats">Файлов · ${records.length} · ${size(total(records))}</b></div>
    <button id="vaultRefresh" class="mini">${ico('refresh',15)} Обновить</button></div>
    <div class="actions"><button data-go="lab23">Поиск и импорт Telegram</button>${btn('openTools',ico('work22')+' Artex и сценарии','mini')}${btn('vSecurity','Защита и корзина','mini')}</div>
    <div id="syncBox"></div>
    <div id="vaultAdd" class="panel stack">
     <div class="actions">${btn('vAdd',ico('plus')+' Добавить файлы','bright')}${btn('vFolder',ico('files')+' Папка')}${btn('vTelegram',tg+' Из Telegram','tgButton')}</div>
     <input hidden type="file" id="vPicker" multiple><input hidden type="file" id="vDir" multiple webkitdirectory>
     <input hidden type="file" id="vExport" multiple webkitdirectory>
     <p>Перетащите файлы сюда или выберите их на устройстве. За раз до 100 МиБ. Один большой файл на ПК до 512 МиБ можно сохранить по частям. Для сборки откройте «Защита и корзина». Копии хранятся в этом браузере. Для резервной копии скачайте ZIP.</p>
     <div id="tgHelp" class="stack" hidden><h3>Вложения Telegram Desktop</h3>
     <p>В меню чата выберите «Экспорт истории чата», отметьте нужные вложения и формат JSON. Откройте папку с result.json. Можно использовать и общий экспорт. Вы сами выберете вложения для сохранения. Текст переписки в архив не попадёт.</p>
     <div class="actions">${btn('tgPick','Выбрать папку экспорта','tgButton')}${btn('tgSingle','Файлы из загрузок')}</div></div></div>
    <div id="vNotice" role="status" hidden></div>
    <div class="line"><input class="grow" id="vFilter" type="search" aria-label="Поиск в архиве" placeholder="Название или папка">
    <select id="vCategory" aria-label="Тип файла"><option value="">Все типы</option><option value="photos">Фото</option><option value="music">Аудио и видео</option><option value="notes">Документы</option><option value="file">Прочее</option></select>
    <select id="vSource" aria-label="Источник"><option value="">Все источники</option><option>Telegram</option><option>Устройство</option><option>Проводник</option></select></div>
    <div id="vPending" class="tip" hidden></div>
    <div class="line"><div class="row">${btn('vAll','Выбрать найденные','mini')}${btn('vNone','Снять выбор','mini')}</div><small id="vCount"></small></div>
    <div class="listing" id="vList"></div><div class="line" id="vPages" hidden></div>
    <div id="vManage" class="actions">${btn('vSend',tg+' Передать в Telegram','tgButton')}${btn('vZip',ico('download')+' Скачать ZIP')}${btn('vUse','В проводник') }${btn('vDelete','Удалить копии','mini')}</div>
    <div id="vCommit" class="actions" hidden>${btn('vSave','Сохранить выбранные','bright')}${btn('vCancel','Отмена')}</div>
    <div id="outgoing" class="panel stack" hidden></div><div id="preview" hidden></div>
    <small>Важные файлы храните также вне браузера. При очистке данных сайта локальный архив удалится. Данные архива и ZIP не защищены паролем.</small>`;
   let source='',pool=records,values=[],selected=new Set(),page=0,transfer=0,busy=false;
   const pending=()=>!!source;
   click('vSecurity',()=>open22('safe'));click('openTools',()=>open22('memory'));
   showSync();
   if(isLoopback)syncNow();
   panel.onarchive=()=>{
    if(!here()||pending()||busy)return;
    if(selected.size||$('vFilter').value||$('vSource').value||$('vCategory').value||!$('preview').hidden||!$('tgHelp').hidden){
     report('В архиве есть новые файлы. Нажмите «Обновить» для просмотра.');return
    }
    go('vault')
   };
   const picked=()=>Array.from(selected);
   const report=message=>{if(here()){$('vNotice').hidden=false;$('vNotice').textContent=message}};
   function counts(){
    const n=selected.size;
    $('vCount').textContent='Выбрано · '+n+' из '+pool.length+' · '+size(total(picked()));
    for(const key of ['vSend','vUse','vDelete','vZip','vSave'])$(key).disabled=!n;
    transfer++;
    $('outgoing').replaceChildren();$('outgoing').hidden=true
   }

   function list(){
    const q=tidy($('vFilter').value),category=$('vCategory').value,src=$('vSource').value;
    const categoryOf=name=>ext(name)==='pdf'?'notes':kind(name);
    values=pool.filter(r=>(!category||categoryOf(r.file.name)===category)&&(!src||src===r.source)&&tidy(r.path).includes(q));
    const pages=Math.ceil(values.length/80);
    page=Math.max(0,Math.min(page,pages-1));
    $('vList').innerHTML=values.slice(page*80,page*80+80).map((r,i)=>`<div class="row vaultItem">
     <input aria-label="Выбрать ${$esc(r.path)}" type="checkbox" data-vcheck="${page*80+i}" ${selected.has(r)?'checked':''}>
     <button class="clear grow" data-view="${page*80+i}">${ico(categoryOf(r.file.name),21)}<span class="name">${$esc(r.path)}
     <small>${size(r.file.size)} · ${$esc(source||r.source)}${r.added?' · '+new Date(r.added).toLocaleDateString('ru'):''}</small></span></button>
     <button class="sq clear" data-vload="${page*80+i}" aria-label="Скачать ${$esc(r.path)}">${ico('download')}</button></div>`).join('')||
     (pool.length?'<p>Нет совпадений.</p>':'<div class="empty"><h3>Здесь появятся ваши файлы</h3><p>Добавьте документы, фото или вложения Telegram.</p></div>');
    $('vPages').hidden=pages<=1;
    $('vPages').innerHTML=btn('vPrev','Назад')+(page+1)+' / '+pages+btn('vNext','Далее');
    click('vPrev',()=>{page--;list()});click('vNext',()=>{page++;list()});
    all('[data-vcheck]',el=>el.onchange=()=>{const r=values[+el.dataset.vcheck];if(el.checked)selected.add(r);else selected.delete(r);counts()});
    all('[data-view]',el=>el.onclick=guard(()=>{const r=values[+el.dataset.view];return preview({file:r.file,name:r.name||r.file.name})}));
    all('[data-vload]',el=>el.onclick=()=>{const r=values[+el.dataset.vload];downloadFile(r.file,r.name||r.file.name)});
    $('vList').scrollTop=0;counts()
   }
   function prepare(batch,label,missing=0){
    if(!here()||!batch.length||busy)return;
    source=label;pool=batch;selected.clear();page=0;
    $('vFilter').value=$('vCategory').value=$('vSource').value='';
    $('vSource').hidden=$('vManage').hidden=$('vaultAdd').hidden=$('vaultRefresh').hidden=true;
    $('vPending').hidden=$('vCommit').hidden=false;
    $('vPending').textContent='Импорт · '+source+' · файлов '+batch.length+' · '+size(total(batch))+(missing?' · Нет в папке · '+missing:'')+'. Отметьте, что сохранить.';
    $('vNotice').hidden=true;
    cleanup();$('preview').hidden=true;list()
   }
   const restart=()=>{if(here())go('vault')};
   async function save(batch,label){
    if(busy)return;
    busy=true;report('Сохраняю локальные копии…');
    $('vCommit').inert=$('vaultAdd').inert=true;
    try{
     if(batch.length===1&&batch[0].file.size>batchLimit)await split22(batch[0].file,label,report);
     else await saveVault(batch,label);
     restart()
    }
    catch(err){if(here()){report(err.message);$('vCommit').inert=$('vaultAdd').inert=false}}
    finally{busy=false}
   }
   let from='Устройство';
   click('vAdd',()=>{from='Устройство';$('vPicker').click()});
   click('tgSingle',()=>{from='Telegram';$('vPicker').click()});
   click('vFolder',()=>$('vDir').click());
   click('vTelegram',()=>{$('tgHelp').hidden=!$('tgHelp').hidden});
   click('tgPick',()=>$('vExport').click());
   for(const key of ['vPicker','vDir','vExport'])$(key).onchange=guard(async e=>{
    const files=Array.from(e.target.files);e.target.value='';
    if(!files.length||busy)return;
    if(key==='vExport'){
     report('Ищу вложения в папке…');
     try{const result=await telegramAttachments(files);prepare(result.batch,'Telegram',result.missing)}
     catch(err){report(err.message)}
     return
    }
    const batch=files.map(file=>({path:vaultPath(file),file}));
    if(key==='vDir')prepare(batch,'Устройство');
    else await save(batch,from)
   });
   const drop=$('vaultAdd');
   drop.ondragover=e=>{e.preventDefault();drop.classList.add('on')};
   drop.ondragleave=()=>drop.classList.remove('on');
   drop.ondrop=guard(e=>{
    e.preventDefault();drop.classList.remove('on');
    if(Array.from(e.dataTransfer.items).some(item=>item.webkitGetAsEntry?.()?.isDirectory))return report('Для каталогов используйте кнопку «Папка».');
    const batch=Array.from(e.dataTransfer.files,file=>({path:file.name,file}));
    if(batch.length)return save(batch,'Устройство')
   });
   click('vSave',()=>save(picked(),source));click('vCancel',restart);click('vaultRefresh',restart);
   for(const id of ['vFilter','vCategory','vSource'])$(id).oninput=()=>{selected.clear();page=0;list()};
   click('vAll',()=>{selected=new Set(values);list()});
   click('vNone',()=>{selected.clear();list()});
   click('vZip',async()=>downloadFile(await zipFiles(picked()),'Mango-Archive.zip'));
   click('vUse',()=>{
    const rows=picked();resetFiles(rows.map(r=>r.file),'Мой архив');
    rows.forEach((r,i)=>Object.assign(items[i],{name:r.name,path:r.path,lower:tidy(r.path)}));
    go('files')
   });
   click('vDelete',async()=>{
    const batch=picked();
    if(!confirm('Переместить в корзину на 30 дней ('+batch.length+')? Оригиналы на диске и в Telegram сохранятся.'))return;
    if(isLoopback&&get('sync-link',''))hideLocal(batch);
    const removed=await vaultTx('readwrite',(rows,store,trash)=>{
     const targets=new Map(batch.map(r=>[r.path,r]));let count=0;
     for(const row of rows){
      const old=targets.get(row.path);
      if(old&&row.digest===old.digest&&row.added===old.added){
       trash.add({key:crypto.randomUUID(),removed:Date.now(),record:row});
       store.delete(row.path);count++
      }
     }
     return count
    });
    notice('В корзине · '+removed);restart()
   });
   click('vSend',async()=>{
    const batch=picked(),version=++transfer,box=$('outgoing');
    box.hidden=false;box.textContent='Готовлю файлы для передачи…';
    let files;
    try{
     files=batch.length===1?[new File([batch[0].file],batch[0].name,{type:batch[0].file.type})]:[await zipFiles(batch)]
    }catch(err){box.textContent=err.message;return}
    if(!here()||version!==transfer)return;
    const file=files[0];
    const accepts=arr=>{
     try{return !!(navigator.share&&navigator.canShare?.({files:arr}))}catch{return false}
    };
    let canShare=accepts(files),separate=false;
    // Many operating systems offer sharing photos but do not accept ZIP files.
    if(!canShare&&batch.length>1&&batch.length<=10&&new Set(batch.map(r=>tidy(r.name))).size===batch.length){
     const originals=batch.map(r=>new File([r.file],r.name,{type:r.file.type}));
     if(accepts(originals)){files=originals;canShare=separate=true}
    }
    box.innerHTML=`<div class="line"><h3>${tg} Telegram · ${$esc(file.name)} · ${size(file.size)}</h3>${btn('stopSend',ico('close'),'sq','Отмена')}</div>
    <details><summary>Проверить состав · ${batch.length}</summary><div class="listing">${batch.map(r=>'<span>'+$esc(r.path)+'</span>').join('')}</div></details>
    <p id="sending" role="status">${canShare?'Нажмите «Поделиться» и выберите Telegram, затем чат или «Избранное». Если его нет в списке, используйте Telegram Web.':'Скачайте файл, откройте Telegram Web и прикрепите его скрепкой в чате или в «Избранном».'} Отправку подтвердите в Telegram.</p>
    <div class="actions">${canShare?btn('systemShare',separate?'Поделиться файлами по отдельности':'Поделиться','tgButton'):''}${btn('saveShare',ico('download')+' Скачать '+(batch.length===1?'файл':'ZIP'))}
    <a id="webTelegram" href="https://web.telegram.org/a/" target="_blank" rel="noopener noreferrer">Открыть Telegram Web ${ico('arrow',16)}</a></div>
    <small>${separate?'В системное меню попадут отдельные файлы. Для Telegram Web доступен ZIP. ':''}При открытии Telegram Web файлы не передаются автоматически. ${batch.length>1?'ZIP содержит имена папок и файлов.':''}</small>`;
    const status=$('sending');
    click('stopSend',counts);
    click('saveShare',()=>downloadFile(file,file.name));
    click('systemShare',async e=>{
     const button=e.currentTarget;
     button.disabled=true;
     try{
      await navigator.share({files});
      status.textContent='Проверьте передачу в выбранном приложении. Mango не получает подтверждения доставки.'
     }catch(err){
      status.textContent=err.name==='AbortError'?'Выбор приложения отменён.':'Браузер не разрешил передачу. Скачайте файл и прикрепите его в Telegram Web.'
     }finally{button.disabled=false}
    });
    box.scrollIntoView({block:'nearest'})
   });
   list()
  }

