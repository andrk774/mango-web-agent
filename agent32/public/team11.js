'use strict';
// Shared by Mango Web Agent and the desktop IDE. Credentials never enter saved UI state.
const team11=(()=>{
 const ide=typeof acquireVsCodeApi==='function';
 const vault=new Map();
 const remote=k=>['chat','anthropic','yandex'].includes(k);
 const safe=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
 const wait=n=>new Promise(r=>setTimeout(r,n));
 const ideApi=ide?acquireVsCodeApi():null, pending=new Map();
 if(ide)window.addEventListener('message',e=>{
   const p=pending.get(e.data?.id);if(!p)return;
   pending.delete(e.data.id);e.data.error?p.reject(Error(e.data.error)):p.resolve(e.data.value);
 });
 function bridge(action,data={}){
   if(!ide)return api('team11/'+action,action==='status'||action.startsWith('result/')?undefined:data);
   return new Promise((resolve,reject)=>{
     const id=crypto.randomUUID();pending.set(id,{resolve,reject});
     ideApi.postMessage({id,action,data});
     setTimeout(()=>{if(pending.delete(id))reject(Error('Время ожидания истекло.'))},250000);
   });
 }
 const localState='mango.11.projects';
 async function load(){
   if(ide)return bridge('load');
   try{return JSON.parse(localStorage.getItem(localState))||{}}catch{return {}}
 }
 function suggest(prompt,list,online){
   const coding=/код|функци|ошибк|тест|программ|typescript|python|javascript|refactor|sql/i.test(prompt);
   const order=coding?['coder','codestral','deepseek','kimi','native','qwen']: /источник|найди|новост/i.test(prompt)?['perplexity','qwen']:['native','qwen'];
   return order.find(id=>list.includes(id))||list[0];
 }
 const externalTools={copilot:['GitHub Copilot','https://github.com/features/copilot'],continue:['Continue','https://www.continue.dev/'],cline:['Cline','https://cline.bot/'],aider:['Aider','https://aider.chat/'],codex:['Codex','https://chatgpt.com/codex']};
 async function mount(parent,mozgStart=false){
   const view=document.createElement('div');view.className='m11';parent.replaceChildren(view);
   view.textContent='Проверяем подключённые модели…';
   let cfg,store;
   try{[cfg,store]=await Promise.all([bridge('status'),load()])}
   catch(err){view.textContent='Не удалось проверить подключение. '+err.message;return}
   let busy=false,stopped=false,section='chat',currentProject=store.project||'Основной',active=new Set(),recent=[];
   const checks=new Map();
   const entries=Object.entries(cfg.catalog),cat=id=>cfg.catalog[id],name=id=>cat(id)?.[0]||id;
   store.models??={};store.projects??={};
   const model=id=>store.models[id]||cat(id)?.[2]||'';
   const ready=id=>{
     const [,kind]=cat(id);
     if(kind==='base')return cfg.base;
     if(kind==='native')return cfg.native;
     if(remote(kind))return model(id)&& (ide?cfg.keys.includes(id):vault.has(id));
     return !!model(id)&&cfg.found[kind]?.includes(model(id));
   };
   const textIds=online=>entries.filter(([id,[,kind]])=>kind!=='image'&&ready(id)&&(online||!remote(kind)&&!(kind==='native'&&cfg.nativeRemote))).map(([id])=>id);
   const get=id=>view.querySelector('#m11-'+id);
   const val=id=>get(id).value;
   const note=s=>{get('note').textContent=s};
   const projectKey=()=>'/'+currentProject;
   const save=async()=>{
     store.project=currentProject;
     try{if(ide)await bridge('save',store);else localStorage.setItem(localState,JSON.stringify(store));return true}
     catch{note('Не удалось сохранить настройки. Проверьте место на диске.');return false}
   };
   const hasMozg=!ide&&!!cat('mozg');
   let mozgModels=null;
   const outIcon='<svg aria-hidden="true" width="13" height="13" viewBox="0 0 16 16" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7" fill="none"><path d="M4 12 12 4M4 4h8v8"/></svg>';
   const black=[['fast','Fast'],['standard','Standard'],['maximum','Maximum']];
   const plans=[['Старт','800','750'],['PRO','2 100','2 000'],['VIP','5 000','6 100'],['ULTRA','16 900','21 200']];
   const titleFor=id=>id==='mozg'?name(id)+' · '+model(id):name(id);
   const pill=(key,text)=>`<button type="button" data-section="${key}">${text}</button>`;
   const options=ids=>ids.map(id=>`<option value="${safe(id)}">${safe(titleFor(id))}</option>`).join('');
   view.innerHTML=`<div class="m11-head"><span class="m11-mark" aria-hidden="true">✦</span><div><small>MANGO</small><h1>Команда ИИ</h1></div><button id="m11-refresh" title="Проверить подключения">Обновить</button></div>
    <nav>${pill('chat','Задание')}${pill('models','Подключения')}${hasMozg?pill('mozg','Mozg AI'):''}${pill('memory','Память проекта')}</nav>
    <section id="m11-chat">
    <div class="m11-paper">
      <div class="m11-line"><label>Режим<select id="m11-mode"><option value="one">Один помощник</option>${ide?'':'<option value="json">JSON · Qwen</option>'}<option value="compare">Сравнить ответы</option><option value="team">Команда разработки</option><option value="research">Исследование</option><option value="image">Изображение</option></select></label>
      <label>Модель<select id="m11-first"></select></label>
      <label id="m11-alt">Второй участник<select id="m11-second"></select></label></div>
      <p id="m11-hint"></p>
      ${hasMozg?'<label id="m11-mozg-limit" hidden>Лимит ответа Mozg за вызов<select id="m11-tokens"><option value="256">256 токенов</option><option value="512" selected>512 токенов</option><option value="1100">1 100 токенов</option></select></label>':''}
      ${ide?'':'<div id="m11-format" hidden><label>Поля JSON (необязательно)<input id="m11-fields" placeholder="name:string, count:integer" maxlength="600" autocomplete="off"></label><small>До 12 полей. Типы — string, number, integer, boolean. Для неизвестных значений оставьте список пустым.</small></div>'}
      <textarea id="m11-task" maxlength="2200" rows="5" placeholder="Например, предложи два варианта реализации и проверь крайние случаи…" aria-label="Задание"></textarea>
      ${ide?'':'<div class="m11-controls"><button id="m11-draft">Сохранить черновик</button><button id="m11-clearDraft" hidden>Удалить черновик</button><small id="m11-draftState" role="status"></small></div>'}
      <div class="m11-controls"><label><input type="checkbox" id="m11-local" checked> Только локально</label><label><input type="checkbox" id="m11-memo"> Память · <span id="m11-project"></span></label>
      <label><input type="checkbox" id="m11-reserve" checked> Резервная модель</label></div>
      <div class="m11-controls"><label>Лимит вызовов <select id="m11-limit"><option>1</option><option>2</option><option selected>3</option><option>4</option><option>5</option></select></label>
      <button id="m11-stop" hidden>Остановить</button><button class="m11-primary" id="m11-start">Запустить ↗</button></div>
    </div>
    <div id="m11-out"></div>
    </section>
    ${hasMozg?`<section id="m11-mozg" hidden>
      <div class="mz-intro">
        <div class="mz-heading"><h2><svg width="21" height="24" viewBox="0 0 22 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="2" aria-hidden="true"><path d="M13 2 2 14h8l-1 8 11-13h-8z"/></svg>Mozg AI</h2>
        <a href="https://app.mozg.world/chat" target="_blank" rel="noopener noreferrer">Чат на сайте ${outIcon}</a></div>
        <p>На сайте доступен автовыбор модели в режимах «Быстрый», «Стандарт» и «Максимум».</p>
        <h3>Модель для заданий в Mango</h3>
        <div class="mz-picks">${black.map(([id,title])=>`<button type="button" data-mozg-model="mori/black-${id}" aria-pressed="false">Black ${title}</button>`).join('')}</div>
        <p id="m11-mozg-info" role="status">Выберите вариант Black или запросите список моделей своего тарифа.</p>
        <div class="mz-links"><details><summary>Тарифы за месяц</summary>
          <div class="mz-plans">${plans.map(([plan,price,credits])=>`<div><strong>${plan}</strong><b>${price} ₽</b><span>${credits} кредитов</span></div>`).join('')}</div>
          <small>Цены на 18.12.2026. <a href="https://mozg.world/" target="_blank" rel="noopener noreferrer">Проверить условия ${outIcon}</a></small>
        </details><a href="https://mozg.world/docs" target="_blank" rel="noopener noreferrer">Документация ${outIcon}</a></div>
      </div>
      <p>Создайте ключ в профиле Mozg в разделе «API-ключи». Доступен с тарифа «Старт». Ключ действует в Mango до перезагрузки страницы. Проверка и задания расходуют кредиты после подтверждения.</p>
    </section>`:''}
    <section id="m11-models" hidden>
      <h2>Подключения</h2>
      <p>Ключи действуют до ${ide?'закрытия панели':'перезагрузки страницы'}. Для облачных моделей укажите доступный в аккаунте ID. Сохранение настройки не вызывает модель.</p>
      <div class="m11-controls"><button id="m11-checklocal">Проверить локальные модели</button><button id="m11-checkall">Проверить все настроенные</button><button id="m11-cancelchecks" hidden>Остановить</button></div>
      <p id="m11-stats"></p><p id="m11-checkstatus" role="status"></p><div id="m11-list"></div>
      <h2>Инструменты разработки</h2><div id="m11-tools" class="m11-controls"></div>
      <p>${ide?'Расширения запускаются отдельно. Для Aider выберите установленную программу.':'Эти инструменты работают отдельно. Скопируйте результат для передачи в редактор.'}</p>
    </section>
    <section id="m11-memory" class="m11-paper" hidden>
      <h2>Общая память участников</h2>
      <p>Заметки хранятся ${ide?'в этой рабочей области IDE':'в этом браузере'}. Они попадут в запрос только при включении памяти. Не храните здесь ключи и пароли.</p>
      <label>Проект<input id="m11-name" maxlength="56" list="m11-projects"><datalist id="m11-projects"></datalist></label>
      <label>Контекст<textarea id="m11-context" rows="8" maxlength="2400" placeholder="Цель, правила проекта, важные решения"></textarea></label>
      <div class="m11-controls"><button id="m11-erase">Удалить заметку</button><button id="m11-save" class="m11-primary">Сохранить проект</button></div>
    </section>
    <p id="m11-note" role="status"></p><div id="m11-meter"></div>`;
   function meter(){
     const mb=n=>Math.round(n/1048576);
     get('meter').textContent=`Внешние вызовы за сутки  ${cfg.usage.calls} / ${cfg.cap}   ·   Токенов по отчётам  ${cfg.usage.tokens}   ·   Память  ${mb(cfg.ram)} МБ   ·   Свободно  ${mb(cfg.free)} МБ`;
   }
   function renderModels(){
     // A previous probe cannot confirm a connection that disappeared.
     for(const id of checks.keys())if(!ready(id))checks.delete(id);
     const opened=[...view.querySelectorAll('details[open][data-provider]')].map(x=>x.dataset.provider);
     const confirmed=entries.filter(([id])=>ready(id)&&checks.get(id)?.ok).length;
     const local=textIds(false).length;
     get('checkstatus').textContent='';
     get('stats').textContent='В каталоге '+entries.length+' · настроено '+entries.filter(([id])=>ready(id)).length+' · ответили в этой панели '+confirmed+'. Локальных текстовых моделей настроено '+local+'. Проверка использует короткий пример без задания и памяти проекта.';
     get('list').innerHTML=entries.map(([id,[title,kind]])=>{
       const available=ready(id),cloud=remote(kind),picks=cfg.found[kind]||[];
       const last=available&&checks.get(id);
       const issue=kind==='base'?'Нет файла модели':kind==='native'?'Настройте Mango IDE':
         ({empty:'Нет доступных моделей',invalid:'Ошибка списка моделей'})[cfg.engineStatus?.[kind]]||'Сервис недоступен';
       const label=last?(last.ok?'Есть ответ':'Сбой')+' · '+last.time:available?'Не проверена':cloud?(model(id)?'Нужен ключ':'Укажите ID и ключ'):picks.length?'Выберите модель':issue;
       const desc=kind==='image'?'Локальный Forge, порт 7860. Выберите соответствующий чекпойнт.':kind==='ollama'?'Ollama, порт 11434':kind==='studio'?'LM Studio, порт 1234':kind==='base'?'Локальная Qwen через Mango Web Agent':kind==='native'?'Настроенная модель Mango IDE':id==='yandex'?'Укажите полный modelUri и API-ключ':id==='gigachat'?'Используйте действующий токен доступа':new URL(cat(id)[3]).hostname;
       return `<details data-provider="${id}" ${opened.includes(id)?'open':''}><summary><b>${safe(title)}</b><span class="${last?.ok?'m11-ok':''}">${safe(label)}</span></summary><p>${safe(desc)}</p>${last?'<p>'+safe(last.info)+'</p>':''}
       ${cloud?'<label>ID модели<input data-model maxlength="160" autocomplete="off" value="'+safe(model(id))+'"></label>'+(ide?'':'<label>Ключ или токен<input data-key type="password" autocomplete="off" maxlength="5000"></label>'):picks.length?'<select aria-label="Модель" data-model>'+picks.map(x=>'<option '+(x===model(id)?'selected':'')+'>'+safe(x)+'</option>').join('')+'</select>':''}
       <div class="m11-controls">${!ide&&cfg.providersWithList?.includes(id)?'<button data-list="'+id+'">Получить список моделей</button>':''}${cloud||picks.length?'<button data-set="'+id+'">'+(cloud?'Настроить':'Выбрать')+'</button>':''}${cloud&&available?'<button data-drop="'+id+'">Забыть ключ</button>':''}${available?'<button data-test="'+id+'">Проверить</button><button data-choose="'+id+'">К заданию →</button>':''}</div></details>`;
     }).join('');
     get('tools').innerHTML=Object.entries(externalTools).map(([id,[title,url]])=>ide?`<button data-launch="${id}">${title}${cfg.installed?.includes(id)?' ✓':''}</button>`:`<a href="${url}" target="_blank" rel="noopener noreferrer">${title} ↗</a>`).join('');
     if(hasMozg){
       const detail=mozgDetail();
       if(mozgModels)attachList(detail,'mozg',mozgModels);
       detail.querySelector('[data-model]').oninput=syncMozg;
       detail.querySelector('[data-key]').oninput=()=>{
         mozgModels=null;
         detail.querySelector('[data-available]')?.remove();
         syncMozg();
       };
       syncMozg();
     }
     meter();
   }
   function attachList(detail,id,models){
     const field=detail.querySelector('[data-model]');
     const selector=document.createElement('select');
     selector.setAttribute('aria-label','Список моделей '+name(id));
     selector.add(new Option('Выберите ID модели',''));
     for(const m of models)selector.add(new Option(m,m));
     selector.onchange=()=>{
       if(selector.value)field.value=selector.value;
       if(id==='mozg')syncMozg();
     };
     detail.querySelector('[data-available]')?.remove();
     selector.dataset.available=id;
     field.after(selector);
     return selector;
   }
   function mozgDetail(){return get('list').querySelector('[data-provider=mozg]')}
   function syncMozg(){
     if(!hasMozg)return;
     const detail=mozgDetail(),field=detail.querySelector('[data-model]');
     const list=detail.querySelector('[data-available]'),value=field.value.trim();
     if(list)list.value=value;
     for(const b of get('mozg').querySelectorAll('[data-mozg-model]')){
       const mid=b.dataset.mozgModel;
       b.setAttribute('aria-pressed',String(mid===value));
       const missing=list&&![...list.options].some(o=>o.value===mid);
       b.disabled=busy||!!missing;
       b.title=missing?'Нет в полученном списке':mid;
     }
     get('mozg-info').textContent=ready('mozg')&&model('mozg')===value&& !detail.querySelector('[data-key]').value?'Модель настроена. Нажмите «К заданию», чтобы написать запрос.':
       list?'Получен список моделей. Варианты вне списка приглушены.':
       value?'Укажите ключ и нажмите «Настроить».':'Выберите вариант Black или запросите список моделей своего тарифа.';
   }
   function select(key){
     section=key;
     for(const b of view.querySelectorAll('[data-section]')){
       b.setAttribute('aria-pressed',String(key===b.dataset.section));
       get(b.dataset.section).hidden=b.dataset.section!==key;
     }
     if(hasMozg){
       const show=key==='mozg';
       get('models').classList.toggle('m11-only-mozg',show);
       if(show){
         get('models').hidden=false;
         mozgDetail().open=true;
       }
       if(show||location.hash==='#mozg')history.replaceState(null,'',show?'#mozg':'#team11');
     }
   }
   function renderPicks(){
     const mode=val('mode'),image=mode==='image',pair=['compare','team','research'].includes(mode);
     const ids=mode==='json'?(cfg.base?['qwen']:[]):image?entries.filter(([id,[,k]])=>k==='image'&&ready(id)).map(([id])=>id):textIds(!get('local').checked);
     const first=val('first'),second=val('second');
     get('first').innerHTML=(!image&&mode!=='json'?'<option value="auto">Автовыбор</option>':'')+options(ids);
     if(ids.includes(first))get('first').value=first;
     get('second').innerHTML=options(ids);
     get('second').value=ids.includes(second)?second:ids[1]||ids[0]||'';
     get('alt').hidden=!pair;
     if(!ide)get('format').hidden=mode!=='json';
     get('reserve').closest('label').hidden=mode==='json'||image;
     get('hint').textContent=!ids.length?'Нет доступных моделей. Проверьте раздел «Подключения».':({
       json:'Qwen вернёт JSON-объект локально. Перечислите поля и укажите типы значений.',
       one:'Автовыбор учитывает тему запроса и доступные модели.',
       compare:'Два независимых ответа. У одной модели можно сравнить два подхода.',
       team:'Mango и Artex работают параллельно. Затем редактор сверяет предложения. В IDE результат можно передать Codex.',
       research:'Исследователь и аналитик подготовят выводы, затем редактор объединит их.',
       image:'Генерация в локальном Forge. Укажите описание изображения.'})[mode];
     get('start').disabled=busy||!ids.length;
     showLimit();
   }
   function showLimit(){
     if(!hasMozg)return;
     get('mozg-limit').hidden=val('first')!=='mozg'&&(get('alt').hidden||val('second')!=='mozg');
     if(val('mode')==='one'&&val('first')){
       get('hint').textContent=val('first')==='mozg'?'За каждый запрос Mozg списывает кредиты по вашему тарифу.':
         val('first')==='auto'?'Автовыбор учитывает тему запроса и доступные модели.':'';
     }
   }
   const draftKey=()=>localState+'.draft'+projectKey();
   function updateDraft(restore=false){
     if(ide)return;
     try{
       const draft=localStorage.getItem(draftKey());
       if(restore)get('task').value=draft||'';
       get('clearDraft').hidden=draft===null;
       get('draftState').textContent=draft===null?'Только в этом браузере':draft===val('task')?'Черновик сохранён':'Изменения не сохранены';
     }catch{get('draftState').textContent='Хранилище браузера недоступно'}
   }
   if(!ide){
     get('task').oninput=()=>updateDraft();
     get('draft').onclick=async()=>{
       if(!val('task').trim())return note('Введите задание для черновика.');
       if(!await save())return;
       try{localStorage.setItem(draftKey(),val('task'));updateDraft();note('Черновик сохранён в этом браузере.')}
       catch{note('Не удалось сохранить черновик. Проверьте место в браузере.')}
     };
     get('clearDraft').onclick=()=>{
       try{localStorage.removeItem(draftKey());updateDraft();note('Сохранённая копия удалена. Текст остаётся в редакторе.')}
       catch{note('Не удалось удалить черновик.')}
     };
   }
   function projects(){
     get('project').textContent=currentProject;
     get('name').value=currentProject;
     get('context').value=store.projects[projectKey()]||'';
     get('projects').innerHTML=Object.keys(store.projects).map(k=>'<option>'+safe(k.slice(1))+'</option>').join('');
   }
   function block(on){
     busy=on;
     for(const el of view.querySelectorAll('select,input,textarea,button:not(#m11-stop)'))el.disabled=on;
     get('stop').hidden=!on;
     get('cancelchecks').hidden=!(on&&section==='models');
     get('cancelchecks').disabled=false;renderPicks();syncMozg();
   }
   get('name').onchange=()=>get('context').value=store.projects['/'+val('name').trim()]||'';
   get('save').onclick=async()=>{
     if(!val('name').trim())return note('Введите название проекта.');
     const changed=currentProject!==val('name').trim();
     if(changed&&!ide&&val('task').trim()){
       try{
         if(localStorage.getItem(draftKey())!==val('task')&&!confirm('Открыть другой проект? Несохранённый текст задания будет потерян.'))return;
       }catch{return note('Проверьте доступ к хранилищу перед сменой проекта.')}
     }
     currentProject=val('name').trim();store.projects[projectKey()]=val('context');
     projects();if(changed)updateDraft(true);
     if(await save())select('chat');
   };
   get('erase').onclick=async()=>{
     const key='/'+val('name').trim();
     if(!ide){
       try{localStorage.removeItem(localState+'.draft'+key);updateDraft()}
       catch{return note('Не удалось удалить черновик.')}
     }
     delete store.projects[key];projects();await save();
   };
   get('first').onchange=get('second').onchange=showLimit;
   get('mode').onchange=get('local').onchange=renderPicks;
   get('refresh').onclick=async()=>{
     try{cfg=await bridge('status');renderModels();renderPicks();note('Подключения обновлены.')}catch(e){note(e.message)}
   };
   const outside=id=>remote(cat(id)[1])||cat(id)[1]==='native'&&cfg.nativeRemote;
   function show(title){
     const card=document.createElement('article');
     card.innerHTML='<h3></h3><p>Ожидаем ответ…</p><div class="m11-controls"></div>';
     card.firstChild.textContent=title;get('out').append(card);return card;
   }
   function deliver(card,id,result){
     const p=card.querySelector('p');
     p.textContent=titleFor(id)+(result.tokens?' · '+result.tokens+' ток.':'');
     if(result.image){
       const img=document.createElement('img');img.alt='Результат генерации';
       img.src='data:image/'+(result.image.startsWith('iVBOR')?'png':'jpeg')+';base64,'+result.image;
       card.append(img);return;
     }
     const pre=document.createElement('pre');pre.textContent=result.text;
     const index=recent.push(result.text)-1;
     const bar=card.lastElementChild;
     card.insertBefore(pre,bar);
     bar.innerHTML=['Копировать','В память',...(ide?['В Artex','В Codex']:[])].map((s,i)=>`<button data-answer="${index}" data-op="${i}">${s}</button>`).join('');
   }


   view.addEventListener('click',async event=>{
     const b=event.target.closest('button');
     if(!b||b.disabled||busy)return;
     const d=b.dataset;
     try{
       if(d.section)select(d.section);
       if(d.mozgModel&&hasMozg){
         const detail=mozgDetail();
         detail.open=true;
         detail.querySelector('[data-model]').value=d.mozgModel;
         syncMozg();return;
       }
       if(d.list&&!ide){
         const id=d.list,detail=b.closest('details');
         const input=detail.querySelector('[data-key]');
         const credential=input.value.trim()||vault.get(id);
         if(!credential){get('checkstatus').textContent='Введите ключ для запроса списка моделей.';input.focus();return}
         if(!confirm('Получить список у '+new URL(cat(id)[3]).hostname+'? Mango передаст ключ этому провайдеру. Задание и файлы не отправляются.'))return;
         b.disabled=true;
         try{
           const {models}=await bridge('available',{provider:id,online:true,credential});
           if(!detail.isConnected||credential!==(input.value.trim()||vault.get(id)))return;
           const selector=attachList(detail,id,models);
           if(id==='mozg'){
             if(!input.value.trim())mozgModels=models;
             syncMozg();
           }
           get('checkstatus').textContent='Получено моделей — '+models.length+'. Выберите ID для чата, нажмите «Настроить» и проверьте ответ.';
           selector.focus();
         }catch(e){get('checkstatus').textContent=e.message}
         finally{b.disabled=false}
         return;
       }
       if(d.test){
         const control=b.closest('details').querySelector('[data-model]');
         if(control&&control.value.trim()!==model(d.test)){
           get('checkstatus').textContent='Сначала сохраните выбранную модель.';return;
         }
         await testProviders([d.test]);return;
       }
       if(d.launch)await bridge('launch',{tool:d.launch});
       if(d.answer!==undefined){
         const text=recent[Number(d.answer)];
         if(d.op==='0'){if(ide)await bridge('copy',{text});else await navigator.clipboard.writeText(text);note('Текст скопирован.')}
         if(d.op==='1'){get('context').value=text.slice(0,2400);select('memory');note('Проверьте заметку и сохраните проект.')}
         if(d.op==='2'||d.op==='3')await bridge('handoff',{tool:d.op==='2'?'artex':'codex',text:text.slice(0,5000)});
       }
       if(d.set){
         const id=d.set,detail=b.closest('details');
         const value=detail.querySelector('[data-model]').value.trim();
         if(!value)throw Error('Введите ID модели');
         if(remote(cat(id)[1])){
           if(ide){if(!await bridge('key',{provider:id}))return;cfg.keys.push(id)}
           else{
             const el=detail.querySelector('[data-key]');
             if(id==='mozg'&&(!/^[a-zA-Z0-9_./:@+-]{1,160}$/.test(value)||/^mori_sk_/i.test(value)||value===el.value.trim()||value===vault.get(id)))
               throw Error('В поле ID укажите название модели из списка Mozg. Ключ вводите отдельно.');
             if(!el.value.trim()&&!vault.has(id))throw Error('Введите ключ для текущего сеанса.');
             if(id==='mozg'){
               const list=detail.querySelector('[data-available]');
               mozgModels=list?[...list.options].slice(1).map(o=>o.value):null;
             }
             if(el.value.trim())vault.set(id,el.value.trim());el.value='';
           }
         }
         checks.delete(id);store.models[id]=value;const saved=await save();renderModels();renderPicks();if(saved)note(id==='mozg'?'Настройка сохранена. Можно перейти к заданию.':'Настройка сохранена. Нажмите «Проверить».');
       }
       if(d.drop){
         if(d.drop==='mozg')mozgModels=null;
         if(ide){await bridge('forget',{provider:d.drop});cfg.keys=cfg.keys.filter(id=>id!==d.drop)}
         checks.delete(d.drop);vault.delete(d.drop);renderModels();renderPicks();note('Сеансовый ключ удалён.');
       }
       if(d.choose){
         const detail=b.closest('details');
         if(d.choose==='mozg'&&(detail.querySelector('[data-model]').value.trim()!==model('mozg')||detail.querySelector('[data-key]').value.trim()))
           return note('Сначала нажмите «Настроить», чтобы применить изменения.');
         get('mode').value=cat(d.choose)[1]==='image'?'image':'one';
         get('local').checked=!outside(d.choose);renderPicks();get('first').value=d.choose;showLimit();select('chat');get('task').focus();
       }
     }catch(e){note(e.message)}
   });
   async function call(id,prompt,context,probe=false){
     const stamp=()=>new Date().toLocaleTimeString('ru-RU');
     try{
       const answer=await invokeProvider(id,prompt,context,probe);
       if(!answer?.image&&!answer?.text?.trim())throw Error('Пустой ответ.');
       if(!stopped)checks.set(id,{ok:true,time:stamp(),info:'Получен ответ · '+(model(id)||name(id))+(answer.tokens?' · '+answer.tokens+' ток.':'')});
       return answer;
     }catch(error){
       if(!stopped)checks.set(id,{ok:false,time:stamp(),info:error.message});
       throw error;
     }
   }
   async function testProviders(ids){
     if(busy)return;
     if(!ids.length){get('checkstatus').textContent='Нет настроенных моделей для проверки.';return}
     for(const id of ids){
       const detail=get('list').querySelector('[data-provider="'+id+'"]');
       const field=detail?.querySelector('[data-model]');
       if((field&&field.value.trim()!==model(id))||detail?.querySelector('[data-key]')?.value.trim()){
         get('checkstatus').textContent='Сначала сохраните настройки '+name(id)+'.';return;
       }
     }
     const cloud=ids.filter(outside);
     const images=ids.filter(id=>cat(id)[1]==='image');
     if(cloud.length||images.length){
       const warning=['Проверить настроенные модели? По одному запросу без файлов и памяти проекта.',
         cloud.length?'Внешних запросов — '+cloud.length+' ('+cloud.map(titleFor).join(', ')+'). Возможна оплата. Остаток дневного лимита Mango — '+Math.max(0,cfg.cap-cfg.usage.calls)+'.':'',
         images.length?'Будут созданы тестовые изображения в '+images.map(name).join(', ')+'. Это может занять несколько минут.':''].filter(Boolean).join(' ');
       if(!(ide?await bridge('confirm',{warning}):confirm(warning)))return;
     }
     if(busy)return;
     for(const id of ids)checks.delete(id);
     block(true);stopped=false;
     try{
       for(const id of ids){
         if(stopped||!view.isConnected)break;
         get('checkstatus').textContent='Проверяем '+name(id)+'…';
         try{await call(id,cat(id)[1]==='image'?'A small orange on white':'Ответь только словом «Готово».','',true)}catch{}
       }
       try{cfg=await bridge('status')}catch{}
     }finally{
       block(false);renderModels();
       if(stopped)get('checkstatus').textContent='Проверка остановлена.';
     }
   }
   get('checkall').onclick=()=>testProviders(entries.map(([id])=>id).filter(ready));
   get('checklocal').onclick=()=>testProviders(textIds(false));
   get('cancelchecks').onclick=()=>get('stop').click();
   async function invokeProvider(id,prompt,context,probe){
     const order={provider:id,model:model(id),prompt,context,limit:probe?128:cat(id)[1]==='base'?380:1100,online:!!outside(id)};
     if(ide)return bridge('run',order);
     if(id==='mozg'&&!probe)order.limit=Number(val('tokens'));
     if(!probe&&val('mode')==='json'){
       order.structured=true;
       if(val('fields').trim()){
         const pairs=val('fields').split(',').map(item=>item.split(':').map(x=>x.trim()));
         if(pairs.length>12||new Set(pairs.map(([key])=>key)).size!==pairs.length||
            pairs.some(pair=>pair.length!==2||!/^[a-zа-яё_][a-zа-яё_0-9]{0,39}$/i.test(pair[0])||!['number','integer','string','boolean'].includes(pair[1])))
           throw Error('Проверьте типы и уникальность полей. Пример — name:string, count:integer.');
         order.json_fields=Object.fromEntries(pairs);
       }
     }
     if(order.online)order.credential=vault.get(id);
     const job=await bridge('run',order);active.add(job.id);
     let failures=0;
     try{
       for(let i=0;i<360;i++){
         if(stopped||!view.isConnected){await bridge('stop/'+job.id);throw Error('Остановлено.')}
         await wait(740);
         let r;
         try{r=await bridge('result/'+job.id);failures=0}
         catch(e){if(++failures<4)continue;throw e}
         if(r.state==='error')throw Error(r.error);
         if(r.state==='done')return r;
       }
       throw Error('Время ожидания истекло.');
     }finally{active.delete(job.id)}
   }
   get('stop').onclick=async()=>{
     stopped=true;
     if(ide)await bridge('stop');else await Promise.allSettled([...active].map(id=>bridge('stop/'+id)));
     note('Остановка запрошена.');
   };
   get('start').onclick=async()=>{
     const q=val('task').trim(),m=val('mode'),online=!get('local').checked;
     if(!q||busy)return note('Введите задание.');
     if(m==='json'&&(!cfg.base||val('first')!=='qwen'))return note('Для JSON нужна локальная Qwen.');
     const mem=get('memo').checked?store.projects[projectKey()]||'':'';
     const first=val('first')==='auto'?suggest(q,textIds(online)):val('first'),second=val('second');
     const count=['one','image','json'].includes(m)?1:m==='compare'?2:3;
     const cap=Number(val('limit'));
     if(cap<count)return note('Для этого режима нужно минимум '+count+' вызова.');
     const targets=[...new Set([first,...(count>1?[second]:[])].filter(outside))];
     if(targets.length){
       if(!online)return note('Отключите локальный режим для внешнего запроса.');
       const warning='Передать задание'+(mem?' и память проекта':'')+(count===3?', а также промежуточные ответы':'')+' в '+targets.map(titleFor).join(', ')+'? До '+count+' платных запросов по тарифам сервисов.';
       if(!(ide?await bridge('confirm',{warning}):confirm(warning)))return;
     }
     block(true);stopped=false;recent=[];get('out').replaceChildren();
     let used=0;
     const stage=async(title,id,instruction,extra='')=>{
       const card=show(title),p=card.querySelector('p');
       async function invoke(target){
         if(stopped||!view.isConnected)throw Error('Задача остановлена.');
         if(used>=cap)throw Error('Лимит вызовов на задание.');
         used++;note('Вызов '+used+' из '+cap);p.textContent=name(target)+' · выполняется…';
         const reply=await call(target,instruction+'\n'+q, [mem,extra].filter(Boolean).join('\n').slice(0,6400));
         if(stopped)throw Error('Остановлено.');
         deliver(card,target,reply);return reply.text||'Изображение готово';
       }
       try{return await invoke(id)}
       catch(e){
         const fallback=textIds(false).find(k=>k!==id);
         if(!stopped&&m!=='image'&&m!=='json'&&get('reserve').checked&&fallback&&used<cap){
           card.querySelector('h3').textContent+=' · резерв';
           const reason=document.createElement('small');reason.textContent=name(id)+' · '+e.message;card.insertBefore(reason,p);
           try{return await invoke(fallback)}catch(err){p.textContent=err.message;return ''}
         }
         p.textContent=e.message;return '';
       }
     };
     try{
       let done;
       if(count===1)done=await stage(m==='image'?'Изображение':'Ответ',first,'');
       else{
         const dev=m==='team',duo=m==='compare';
         const [a,b]=await Promise.all([
           stage(dev?'Mango · план':duo?'Вариант A':'Исследователь',first,dev?'Составь план реализации и критерии готовности.':duo?'Дай прямой практический ответ.':'Выдели факты и укажи пробелы в источниках.'),
           stage(dev?'Artex · код':duo?'Вариант Б':'Аналитик',second,dev?'Предложи минимальный код и тесты. Не заявляй о запуске.':duo?'Предложи альтернативный подход и его ограничения.':'Оцени доводы и предложи альтернативы.')
         ]);
         done=a||b;
         if(!stopped&&count===3&&done)done=await stage('Итог · редактор',first,'Сопоставь предложения, исправь ошибки и составь итог. Не утверждай, что изменения применены.',[a,b].map(x=>x.slice(0,1900)).join('\n'));
         if(!a||!b)done='';
       }
       note(stopped?'Остановлено.':(done?'Готово':'Не все этапы завершены')+' · вызовов '+used+' из '+cap);
     }catch(e){note(e.message)}
     finally{
       block(false);
       try{cfg=await bridge('status');renderModels();meter()}catch{}
     }
   };
   projects();updateDraft(true);renderModels();renderPicks();select(mozgStart&&hasMozg?'mozg':'chat');
   if(ide&&cfg.selection){get('task').value=cfg.selection.slice(0,2200);note('Выделение добавлено в черновик. Проверьте текст перед отправкой.')}
 }
 if(ide)mount(document.body);
 else{
   modes.team11=['Команда ИИ','Команда ИИ'];paths.team11='M12 3l2.6 6.4L21 12l-6.4 2.6L12 21l-2.6-6.4L3 12l6.4-2.6zM3 2v5M.5 4.5h5';
 }
 // Diagnostic advice uses the same configured text providers, without exposing credentials.
 async function pcModels(){
   const [cfg,saved]=await Promise.all([bridge('status'),load()]);
   return Object.entries(cfg.catalog).filter(([,row])=>row[1]!=='image').map(([id,[label,kind,def]])=>{
     const model=saved.models?.[id]||def||'',external=remote(kind);
     const ready=kind==='base'?cfg.base:external?!!model&&vault.has(id):!!cfg.found[kind]?.includes(model);
     return {id,label,model,external,ready};
   });
 }
 async function pcAdvice(choice,prompt,context,alive){
   const match=(await pcModels()).find(m=>m.id===choice.id&&m.model===choice.model&&m.ready);
   if(!match||!alive())throw Error('Проверьте выбранную модель в разделе «Команда ИИ».');
   const where=match.external?'внешнему провайдеру '+match.label+' через сервер Mango. Возможен расход средств':'модели '+match.label+' на сервере Mango';
   if(!confirm('Передать вопрос и сводку '+where+'?\n\n'+context+'\n\nВопрос и ответ обрабатываются выбранной моделью. Команды не выполняются.'))return 'Передача отменена.';
   const job=await bridge('run',{provider:match.id,model:match.model,prompt,context,limit:370,online:match.external,...(match.external?{credential:vault.get(match.id)}:{})});
   for(let n=0;n<350;n++){
     await wait(750);
     if(!alive())break;
     const res=await bridge('result/'+job.id);
     if(res.state==='done')return res.text;
     if(res.state==='error')throw Error(res.error||'Модель не ответила.');
   }
   await bridge('stop/'+job.id);
   throw Error('Ожидание ответа остановлено.');
 }
 return {mount,pcModels,pcAdvice};
})();

