/* Shared, local-only navigation. Untrusted catalogs are data, never links or commands. */
'use strict';
(() => {
 const LIMIT=512*1024*1024, FORMAT='MangoUpdates/1';
 const check=(ok,message='Не удалось прочитать каталог Mango. Проверьте JSON.')=>{if(!ok)throw Error(message)};
 function validate(raw){
   const files=raw?.files;
   check(raw?.format===FORMAT&&Array.isArray(files)&&files.length>0&&files.length<=64);
   const names=new Set();
   return files.map(({name,sha256,size})=>{
     check(typeof name==='string'&&/^[\p{L}\p{N}][\p{L}\p{N} _().-]{0,138}\.(?:zip|apk)$/iu.test(name)
       &&!name.includes('..')&&!names.has(name.toLowerCase()));
     check(typeof sha256==='string'&&/^[a-f0-9]{64}$/i.test(sha256)&&Number.isSafeInteger(size)&&size>0&&size<=LIMIT);
     names.add(name.toLowerCase());return {name,sha256:sha256.toLowerCase(),size};
   });
 }
 async function digest(file,signal){
   check(file.size>0&&file.size<=LIMIT,'Допустимы непустые файлы до 512 МиБ.');
   const h=window.sha256.create();
   for(let i=0;i<file.size;i+=1048576){
     if(signal.aborted)throw new DOMException('Отменено','AbortError');
     h.update(new Uint8Array(await file.slice(i,i+1048576).arrayBuffer()));
   }
   return h.hex();
 }
 function mount(host,opts){
   const voice=window.MangoVoice383,mobile=opts.mobile;
   let controller,finish,choice,tab;
   const el=(parent,tag,text,cls)=>{
     const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;parent.append(n);return n;
   };
   const btn=(parent,title,fn,cls)=>{
     const b=el(parent,'button',title,cls);b.type='button';b.onclick=async()=>{
       try{await fn()}catch(e){report(e.message||'Не удалось выполнить действие.',true)}
     };return b;
   };
   function pick(box,label,accept,fn,multiple=false){
     const input=el(box,'input');input.type='file';input.accept=accept;input.hidden=true;input.multiple=multiple;
     input.onchange=()=>{const files=[...input.files];input.value='';if(files.length)fn(files)};
     return btn(box,label,()=>input.click());
   }
   host.replaceChildren();host.classList.add('mc383');
   const head=el(host,'div',null,'mc-head');
   el(head,'div','MANGO   /   38.3','mc-mark');el(head,'h1','Связь и команды');
   el(head,'p',mobile?'Данные обрабатываются на телефоне. Приложения открываются отдельно.':
     'Локальные инструменты, команды и обмен с телефоном.');
   const nav=el(host,'div',null,'mc-row mc-nav'),msg=el(host,'div',null,'mc-message');
   msg.setAttribute('role','status');
   const report=(text,bad=false)=>{msg.textContent=text;msg.classList.toggle('mc-warn',bad)};
   const pages=new Map();
   const page=(key,title)=>{
     const panel=el(host,'div',null,'mc-panel');panel.hidden=true;
     pages.set(key,{panel,b:btn(nav,title,()=>select(key))});return panel;
   };
   const home=page('home','Сервисы'),speech=page('speech','Команды'),mesh=page('mesh','Mesh'),updates=page('updates','Обновления');
   function select(key){
     if(key===tab)return;
     suspend();tab=key;
     for(const [name,{b,panel}] of pages){panel.hidden=name!==key;b.setAttribute('aria-pressed',String(name===key))}
   }
   const entries=[
     ['video','Видеомонтаж','Ролики и субтитры',['видео','студия видео']],
     ['guard','Защита','Проверка файлов и баз ClamAV',['защиту','антивирус']],
     ['mail','Почта','Входящие сообщения',['почту','входящие']],
     ['mesh','Mesh','Комната без интернета',['комнату','комната','чат','связь']],
     ['desk','Рабочий стол','Виджеты и приложения',[]],
     ['business','Бизнес','Документы и задачи',['документы бизнеса']],
     ['updates','Обновления','Сверка с каталогом NAS',['каталог','обновление']],
     ['motion','Анимация','Сцены и озвучка',['анимацию']],
     ['forma','Forma 3D','Модели и чертежи',['форма','три дэ','модели']],
     ...(mobile?[
       ['atlas','Атлас','Открыть Atlas One',['атлас один']],
       ['apk','Проверить APK','Сравнить с установленной версией',['проверить приложение','пакет']],
       ['messenger','Messenger','Открыть Mango Messenger',['мессенджер']]
     ]:[
       ['team','Команда ИИ','Модели и очередь заданий',['команду','команда','команду ии','агенты']],
       ['factory','Фабрика агентов','Создание и запуск сценариев',['фабрику','фабрику агентов']],
       ['automation','Автоматизация','Настройка действий',['автоматизацию']],
       ['offline','Автономный центр','Карты, книги и пакеты',['карты','книги']]
     ])
   ].map(([key,title,detail,alias])=>({key,title,detail,alias}));
   const open=entry=>pages.has(entry.key)?select(entry.key):opts.open(entry.key);
   const grid=el(home,'div',null,'mc-grid');
   for(const entry of entries){
     const b=btn(grid,entry.title,()=>open(entry),'mc-tile');
     b.dataset.service=entry.key;el(b,'span',entry.detail);
   }
   el(speech,'h2','Команда на русском');
   el(speech,'p','Например, «Открой почту», «Видеомонтаж» или «Открой защиту». После распознавания проверьте текст и подтвердите переход.');
   const form=el(speech,'div',null,'mc-row'),query=el(form,'input');
   query.type='text';query.placeholder='Введите команду';query.maxLength=140;query.autocomplete='off';query.setAttribute('aria-label','Команда');
   const execute=btn(form,'Перейти',()=>{if(choice)return open(choice)},'mc-primary');
   function preview(){
     choice=voice.match(query.value,entries);
     execute.textContent=choice?'Открыть · '+choice.title:'Перейти';
     execute.disabled=!choice||!!controller;
     report(choice||!query.value.trim()?'':'Команда не найдена. Выберите название из списка.');
   }
   query.oninput=preview;
   const actions=el(speech,'div',null,'mc-row');
   const mic=mobile?null:btn(actions,'Записать команду',()=>{
     if(finish){finish();finish=null;mic.disabled=true;return}
     return listen();
   });
   const audio=pick(actions,'Выбрать запись','audio/*',([file])=>listen(file));
   const cancel=btn(actions,'Отменить',suspend);
   el(speech,'p','Запись до 12 секунд и 2 МиБ. Звук обрабатывается моделью Vosk на устройстве.'+(mobile?' Выберите файл из диктофона.':' Микрофон отключается через 7 секунд.'));
   el(speech,'p','Доступные команды · '+entries.map(e=>e.title).join(', '));
   if(!mobile){
     const draft=btn(speech,'Передать текст в задание ИИ',()=>{
       check(query.value.trim()&&!controller,'Сначала введите или распознайте текст.');
       return opts.open('draft',query.value.trim());
     });
     draft.title='Только заполнить поле. Задание запускается отдельно.';
   }
   function reset(){
     query.disabled=audio.disabled=false;cancel.hidden=true;
     if(mic){mic.textContent='Записать команду';mic.disabled=false}
     finish=null;execute.disabled=!choice;
   }
   async function listen(file){
     if(controller)return;
     query.value='';preview();controller=new AbortController();const {signal}=controller;
     cancel.hidden=false;audio.disabled=query.disabled=true;
     if(mic)mic.disabled=true;
     let result;
     try{
       report(file?'Открываем запись…':'Запрашиваем доступ к микрофону…');
       const blob=file||await voice.record(signal,stop=>{
         finish=stop;mic.textContent='Завершить запись';mic.disabled=false;report('Идёт запись…');
       });
       if(mic&&!signal.aborted)mic.disabled=true;
       result=await voice.transcribe(blob,signal,t=>{if(!signal.aborted)report(t)},!file);
     }catch(e){
       if(!signal.aborted)report(e.name==='NotAllowedError'?'Нет доступа к микрофону. Можно выбрать запись.':e.message,true);
     }finally{
       if(!signal.aborted){controller=null;reset();if(result){query.value=result;preview()}}
     }
   }
   if(mobile){
     el(mesh,'h2','Комната без интернета');
     el(mesh,'p','В Mango Messenger выберите «Общаться без интернета» на экране входа или «Настройки → Люди рядом → Без интернета». Создайте комнату. Передайте код и адрес на ПК лично.');
     btn(mesh,'Открыть Messenger',()=>opts.open('messenger'),'mc-primary');
     el(mesh,'p','Для связи с ПК оставьте экран комнаты открытым. Блокировка телефона завершает пересылку. Пока доступны только текстовые сообщения.');
   }else{
     mesh.classList.add('mesh383');
     opts.mesh(mesh);
   }
   el(updates,'h2','Каталог обновлений');
   el(updates,'p','Откройте mango-updates.json из доверенной папки или с подключённого NAS. Сверьте SHA-256 по независимому источнику. Совпадение с каталогом подтверждает целостность файла, но не его происхождение.');
   const controls=el(updates,'div',null,'mc-row'),list=el(updates,'div',null,'mc-files');
   const tools=[];
   function display(items){
     list.replaceChildren();
     for(const item of items){
       const card=el(list,'div',null,'mc-package');
       el(card,'strong',item.name);el(card,'span',(item.size/1048576).toFixed(2)+' МиБ');
       el(card,'code',item.sha256);
       if(mobile){
         if(/\.apk$/i.test(item.name))btn(card,'Выбрать APK и проверить',()=>opts.open('apk',item));
         else el(card,'span','Проверьте ZIP на ПК.');
       }else{
         pick(card,'Сверить файл','.zip,.apk',([file])=>job(async signal=>{
           check(file.size===item.size&&await digest(file,signal)===item.sha256,'Размер или SHA-256 не совпадает. Не устанавливайте файл.');
           if(!signal.aborted)report('Совпадают размер и SHA-256 · '+item.name);
         }));
       }
     }
   }
   async function job(action){
     if(controller){report('Дождитесь окончания проверки.');return}
     controller=new AbortController();const {signal}=controller;
     tools.forEach(b=>b.disabled=true);
     try{report('Проверяем файлы…');await action(signal)}
     catch(e){if(!signal.aborted)report(e.message,true)}
     finally{if(!signal.aborted){controller=null;tools.forEach(b=>b.disabled=false)}}
   }
   tools.push(pick(controls,'Открыть каталог','.json',([file])=>job(async signal=>{
     check(file.size<=1048576,'Размер каталога превышает 1 МиБ.');
     let data;try{data=JSON.parse(await file.text())}catch{throw Error('Не удалось прочитать каталог Mango.')}
     const items=validate(data);if(signal.aborted)return;
     display(items);report('Файлов в каталоге · '+items.length);
   })));
   if(!mobile){
     tools.push(pick(controls,'Создать каталог','.zip,.apk',files=>job(async signal=>{
       const data={format:FORMAT,files:files.map(f=>({name:f.name,sha256:'0'.repeat(64),size:f.size}))};
       validate(data);
       for(let i=0;i<files.length;i++){
         if(signal.aborted)return;
         report('Вычисляем SHA-256 · '+(i+1)+' из '+files.length);
         data.files[i].sha256=await digest(files[i],signal);
       }
       if(signal.aborted)return;
       display(data.files);
       const a=document.createElement('a');a.download='mango-updates.json';
       a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
       a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
       report('Каталог подготовлен. Поместите JSON и выбранные файлы в одну папку на NAS.');
     }),true));
     el(updates,'p','Выберите до 64 архивов ZIP или APK по 512 МиБ. Загрузка с внешнего сервера и автоматическая установка отключены.');
   }
   function suspend(){
     controller?.abort();controller=null;choice=null;query.value='';reset();report('');
     tools.forEach(b=>b.disabled=false);
   }
   function lock(){suspend();list.replaceChildren();window.MangoMesh383?.lock()}
   const quiet=()=>{if(document.hidden&&tab==='speech')suspend()};
   document.addEventListener('visibilitychange',quiet);
   window.addEventListener('pagehide',lock);
   select('home');
   return {suspend,lock,destroy(){
     lock();document.removeEventListener('visibilitychange',quiet);window.removeEventListener('pagehide',lock);
   }};
 }
 window.MangoCenter383=Object.freeze({mount,validate});
})();
