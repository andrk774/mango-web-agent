// Compiled in the desktop closure. All tools operate on the current browser profile.
  const projects22=PROJECTS_HERE;
  let page22='github';
  function open22(page){page22=page;go('work22')}
  async function work22(){
   const body=$('body');
   body.innerHTML=`<div class="tabbar" id="wTabs">${[['github','Обзор GitHub'],['memory','Сценарии Artex'],['safe','Защита и корзина']].map(([k,v])=>btn('work-'+k,v,k===page22?'on':'')).join('')}<button data-go="lab23">Инструменты</button><button data-go="vault">${ico('vault',16)} Мой архив</button></div><div id="wMain" class="stack"></div>`;
   for(const p of ['github','memory','safe'])click('work-'+p,()=>open22(p));
   const panel=$('wMain');
   if(page22==='github')return github22(panel);
   if(page22==='memory')return workflow22(panel);
   return security22(panel)
  }
  function github22(panel){
   const stars=new Set(get('stars22',[]));
   panel.innerHTML=`<div class="feature22"><span class="eyebrow">Mango 25 · ${projects22.length} проектов</span><h2>Что пригодится для Mango</h2><p>Отметьте проекты и соберите список со ссылками для Artex или Obsidian. Справочник работает без сети. Ссылки ведут на GitHub.</p></div>
   <div class="row"><input type="search" id="repoSearch" class="grow" placeholder="Поиск" aria-label="Поиск по проектам"><select aria-label="Раздел" id="repoGroup"><option value="">Все разделы</option>${Array.from(new Set(projects22.map(r=>r[1]))).map(r=>'<option>'+$esc(r)+'</option>').join('')}</select></div>
   <div class="line"><label class="row"><input type="checkbox" id="repoStars"> Избранное <b id="repoStat"></b></label><div class="row">${btn('repoBrain','В блокнот','mini')}${btn('repoSave','Скачать Markdown','mini')}</div></div>
   <div id="repoGrid"></div>`;
   let visible=[];
   function cards(){
    const group=$('repoGroup').value,q=tidy($('repoSearch').value);
    visible=projects22.filter(([repo,section,hint,info])=>(!group||group===section)&&(!$('repoStars').checked||stars.has(repo))&&tidy([repo,section,hint,info].join(' ')).includes(q));
    $('repoStat').textContent='· '+stars.size;
    $('repoGrid').innerHTML=visible.map(([repo,section,hint,info],i)=>`<article class="panel stack"><div class="line"><span class="eyebrow">${$esc(section)}</span>
     <button class="sq mini" data-star22="${i}" aria-pressed="${stars.has(repo)}" aria-label="В избранное ${$esc(repo)}">${stars.has(repo)?'★':'☆'}</button></div>
     <h3>${$esc(repo)}</h3><p>${$esc(hint)}</p><small>${$esc(info)}</small><a href="https://github.com/${repo}" target="_blank" rel="noopener noreferrer">GitHub ${ico('arrow',15)}</a></article>`).join('')||'<p>Ничего не найдено. Измените фильтры.</p>';
    all('[data-star22]',b=>b.onclick=guard(()=>{
     const name=visible[+b.dataset.star22][0];
     if(stars.has(name))stars.delete(name);else stars.add(name);
     store('stars22',[...stars]);cards()
    }));
    $('repoSave').disabled=$('repoBrain').disabled=!visible.length;
    $('repoSave').textContent='Скачать Markdown · '+visible.length
   }
   const report=()=>['# Проекты для Mango',...visible.map(([id,part,why,note])=>`## [${id}](https://github.com/${id}) · ${part}\n\n${why}\n\n${note}`)].join('\n\n');
   for(const id of ['repoSearch','repoGroup','repoStars'])$(id).oninput=cards;
   click('repoSave',()=>downloadFile(new Blob([report()],{type:'text/markdown'}),'Mango-GitHub.md'));
   click('repoBrain',()=>{addNote('Mango-GitHub.md',report());go('notes')});cards()
  }

  function workflow22(panel){
   let result='',rules=get('flows22',[]);
   panel.innerHTML=`<div class="feature22"><span class="eyebrow">Artex · личная память</span><h2>Соберите контекст для задачи</h2><p>Ищите фрагменты в заметках, PDF и документах архива. Проверьте подборку перед передачей локальной модели или сохранением в Markdown.</p></div>
    <div class="row"><select id="recipe" class="grow" aria-label="Сценарии"></select>${btn('flowSave','Сохранить сценарий','mini')}${btn('flowRemove','Забыть','mini')}</div>
    <div class="builder22">
     <label><small>01 · Источник</small><select id="flowSource"><option value="notes">Блокнот</option><option value="archive">Мой архив</option><option value="both">Общая память</option></select></label>
     <label><small>02 · Условие</small><input type="search" id="flowQ" maxlength="160" placeholder="Слова или имя файла"></label>
     <label><small>03 · Результат</small><select id="flowAction"><option value="quotes">Фрагменты</option><option value="links">Ссылки</option><option value="tasks">Задачи и TODO</option></select></label>
    </div>
    <div class="line"><small>Все доступные документы · до 12 лучших результатов.</small>${btn('flowRun','Запустить','bright')}</div>
    <div id="flowStatus" role="status"></div>
    <div id="flowOutput" class="stack" hidden>
    <textarea id="excerpts" aria-label="Выдержки для модели" maxlength="12000" spellcheck="false"></textarea>
    <div class="actions">${btn('flowMD','Скачать .md') }${btn('flowNote','В блокнот')}${btn('flowCopy','Скопировать')}</div>
    <div class="panel stack"><h3>Спросить локальный Artex</h3>
     <p>В модель попадут только вопрос и первые 3000 символов из поля выше. Отправки в облачные ИИ нет.</p>
     <input id="flowPrompt" aria-label="Вопрос Artex" maxlength="300" value="Составь краткий конспект и укажи источники.">
     <div class="row">${btn('flowAsk','Спросить Artex','bright')}<small>Нужна локальная модель GGUF</small></div>
     <pre id="flowAnswer" role="status"></pre>
    </div></div>`;
   const fields=['flowSource','flowQ','flowAction'];
   function recipeList(){
    $('recipe').innerHTML='<option value="">Новый сценарий</option>'+rules.map((r,i)=>`<option value="${i}">${$esc(r[1]||'Все')} · ${$esc(r[2])}</option>`).join('');
    $('flowRemove').disabled=true
   }
   recipeList();
   $('recipe').onchange=()=>{
    const r=rules[$('recipe').value];$('flowRemove').disabled=!r;
    if(r)fields.forEach((key,i)=>$(key).value=r[i]);
    $('flowOutput').hidden=true
   };
   click('flowSave',()=>{
    const r=fields.map(k=>$(k).value);
    rules=[r,...rules.filter(it=>JSON.stringify(it)!==JSON.stringify(r))].slice(0,25);
    store('flows22',rules);recipeList();$('recipe').value='0';$('flowRemove').disabled=false;notice('Сохранены только настройки сценария.')
   });
   click('flowRemove',()=>{if($('recipe').value==='')return;rules.splice(+$('recipe').value,1);store('flows22',rules);recipeList()});
   click('flowRun',async()=>{
    const [where,q,action]=fields.map(k=>$(k).value),words=tidy(q).split(/\s+/).filter(Boolean);
    const current=()=>panel.isConnected&&!signal.aborted;
    $('flowOutput').hidden=true;$('flowAnswer').textContent='';$('flowRun').disabled=true;
    let skipped=0;
    try{
     const docs=where==='archive'?[]:notes.map(n=>({name:n.name,body:n.body}));
     if(where!=='notes'){
      const records=await vaultTx('readonly',r=>r);
      for(const r of records)if(plain(r.name)||office(r.name)||ext(r.name)==='pdf')docs.push({name:r.path,file:r.file})
     }
     const hits=[];
     for(const [i,d] of docs.entries()){
      if(!current())return;
      $('flowStatus').textContent='Проверяю · '+(i+1)+' / '+docs.length;
      let text;
      try{text=(d.file?await extract(d.file):d.body).slice(0,280000)}catch{skipped++;continue}
      const name=tidy(d.name),low=tidy(text),score=words.filter(w=>name.includes(w)||low.includes(w)).length;
      if(words.length&&!score)continue;
      const pos=Math.max(0,words.map(w=>low.indexOf(w)).filter(n=>n>=0).sort((a,b)=>a-b)[0]||0);
      let snippet=text.slice(Math.max(0,pos-90),pos+400).trim();
      if(action==='links')snippet=[...new Set(text.match(/https?:\/\/[^\s<>"')\]]{1,350}/gi)||[])].slice(0,12).join('\n');
      if(action==='tasks')snippet=text.split(/\n/).filter(x=>/^\s*(?:[-*]\s*\[ \]|todo\b|нужно\b|задач[аи]\b)/i.test(x)).slice(0,10).join('\n');
      if(snippet)hits.push({name:d.name,snippet:snippet.slice(0,760),score})
     }
     if(!current())return;
     hits.sort((a,b)=>b.score-a.score);
     result=hits.slice(0,12).map((h,i)=>`[${i+1}] ${h.name}\n${h.snippet}`).join('\n\n');
     $('flowStatus').textContent='Источников · '+hits.length+' · Пропущено · '+skipped;
     $('excerpts').value=result;$('flowOutput').hidden=!result
    }finally{if(current())$('flowRun').disabled=false}
   });
   const md=()=>'# Подборка Mango\n\n'+$('excerpts').value+($('flowAnswer').dataset.ready==='1'?'\n\n## Artex\n\n'+$('flowAnswer').textContent:'');
   click('flowMD',()=>downloadFile(new Blob([md()],{type:'text/markdown'}),'Mango-Context.md'));
   click('flowNote',()=>{addNote('Mango-Context.md',md());go('notes')});
   click('flowCopy',async()=>{await navigator.clipboard.writeText(md());notice('Контекст скопирован.')});
   $('flowAsk').disabled=!isLoopback;
   if(!isLoopback)$('flowAsk').textContent='Доступно на локальном ПК';
   click('flowAsk',async()=>{
    const answer=$('flowAnswer'),ask=$('flowAsk'),question=$('flowPrompt').value.trim(),excerpts=$('excerpts').value.trim().slice(0,3000);
    if(!excerpts||!question)throw Error('Укажите вопрос и выдержки.');
    if(!confirm('Передать локальной модели вопрос и выбранный текст ('+excerpts.length+' символов)?'))return;
    ask.disabled=true;answer.dataset.ready='0';answer.textContent='Artex читает подборку…';
    try{
     const reply=await api('context22',{confirm:true,question,excerpts});
     if(!reply.answer)throw Error('Включите локальный режим Desktop на ПК.');
     answer.textContent=reply.model+' · '+reply.backend+'\n'+reply.answer;answer.dataset.ready='1'
    }catch(e){answer.textContent=e.message}finally{ask.disabled=false}
   })
  }


  const lifetime22=30*86400000;
  async function trash22(restoreKey=''){
   let activeTrash=[],restored=false;
   await vaultTx('readwrite',(rows,files,trash)=>{
    const request=trash.getAll();
    request.onsuccess=()=>{
     const used=new Set(rows.map(r=>tidy(r.path)));
     for(const item of request.result){
      if(Date.now()-item.removed>=lifetime22){trash.delete(item.key);continue}
      if(item.key!==restoreKey){activeTrash.push(item);continue}
      const r=item.record;
      if(!rows.some(f=>f.digest===r.digest&&f.path===r.path)){
       const old=r.path;
       for(let i=1;used.has(tidy(r.path));i++)r.path='Восстановлено '+i+'/'+old;
       files.add(r)
      }
      trash.delete(item.key);restored=true
     }
    }
   });
   if(restored)notice('Файл восстановлен. Оригиналы не перезаписаны.');
   return activeTrash.sort((a,b)=>b.removed-a.removed)
  }
  const magic22=new TextEncoder().encode('MANGO22A');
  async function secure22(pass,header,bytes,read){
   const subtle=crypto.subtle;
   if(!subtle)throw Error('Нужен локальный адрес или HTTPS.');
   const password=await subtle.importKey('raw',new TextEncoder().encode(pass),'PBKDF2',false,['deriveKey']);
   const op=read?'decrypt':'encrypt';
   const key=await subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt:header.slice(8,24)},password,
     {name:'AES-GCM',length:256},false,[op]);
   return subtle[op]({name:'AES-GCM',iv:header.slice(24,36),additionalData:header},key,bytes)
  }
  async function encrypted22(records,pass){
   if(!records.length)throw Error('В архиве пока нет файлов.');
   const total=records.reduce((n,r)=>n+r.file.size,0);
   if(records.length>3000||total>batchLimit)throw Error('За одну копию допускается до 3000 файлов и до 100 МиБ. Выберите часть архива.');
   const meta=records.map(r=>[r.path,r.file.size,r.file.lastModified]);
   const encoded=new TextEncoder().encode(JSON.stringify(meta));
   if(encoded.length>3000000)throw Error('Слишком много длинных имён. Выберите меньше файлов.');
   const len=new Uint8Array(4);new DataView(len.buffer).setUint32(0,encoded.length);
   const data=await new Blob([len,encoded,...records.map(r=>r.file)]).arrayBuffer();
   const header=crypto.getRandomValues(new Uint8Array(36));header.set(magic22);
   const content=await secure22(pass,header,data,false);
   return new Blob([header,content],{type:'application/octet-stream'})
  }
  async function unpack22(file,pass){
   if(file.size<56||file.size>batchLimit+3000100)throw Error('Неподдерживаемый размер копии.');
   const bytes=new Uint8Array(await file.arrayBuffer()),head=bytes.slice(0,36);
   if(!magic22.every((v,i)=>head[i]===v))throw Error('Выберите копию Mango 22.');
   let data;
   try{data=await secure22(pass,head,bytes.subarray(36),true)}catch{throw Error('Неверный пароль или копия повреждена. Файлы не изменены.')}
   const n=new DataView(data).getUint32(0);let offset=4+n;
   if(n>3000000||offset>data.byteLength)throw Error('Некорректный каталог.');
   const meta=JSON.parse(new TextDecoder('utf8',{fatal:true}).decode(new Uint8Array(data,4,n)));
   if(!Array.isArray(meta)||!meta.length||meta.length>3000)throw Error('Некорректный состав копии.');
   const rows=[];
   for(const item of meta){
    if(!Array.isArray(item)||item.length!==3)throw Error('Ошибка списка файлов.');
    const [path,len,lastModified]=item;
    if(!validPath(path)||!Number.isSafeInteger(len)||len<0||len>data.byteLength-offset||!Number.isSafeInteger(lastModified))throw Error('Ошибочные данные файла.');
    rows.push({path,file:new File([new Uint8Array(data,offset,len)],path.split('/').at(-1),{lastModified})});offset+=len
   }
   if(offset!==data.byteLength)throw Error('Некорректная длина копии.');
   return rows
  }
  async function security22(panel){
   const records=await vaultTx('readonly',r=>r),trash=await trash22();
   if(!panel.isConnected)return;
   const chosen=records.slice(),groups=partList22(records);
   panel.innerHTML=`<div class="feature22"><span class="eyebrow">Локальная защита</span><h2>Резервная копия с паролем</h2>
    <p>Имена и содержимое файлов в копии шифруются AES-GCM. Архив в браузере и сообщения Telegram остаются без дополнительного шифрования. Храните пароль отдельно.</p></div>
    <div class="pair"><div class="stack panel"><h3>Создать · ${records.length} файлов</h3>
    <details><summary>Выбрать файлы</summary><div class="row">${btn('pickAll22','Все','mini')}${btn('pickNone22','Снять выбор','mini')}</div><div class="listing">${records.map((r,i)=>`<label><input data-keep22="${i}" type="checkbox" checked>${$esc(r.path)} · ${size(r.file.size)}</label>`).join('')}</div></details>
    <input id="new22" aria-label="Пароль копии" autocomplete="new-password" type="password" placeholder="Пароль от 12 символов">
    <input id="again22" aria-label="Повтор пароля" autocomplete="new-password" type="password" placeholder="Повторите пароль">
    ${btn('create22','Скачать .mango','bright')}</div>
    <div class="stack panel"><h3>Восстановить</h3>
    <input id="file22" aria-label="Резервная копия" type="file" accept=".mango">
    <input id="pass22" aria-label="Пароль восстановления" autocomplete="off" type="password" placeholder="Пароль копии">
    <small>Существующие версии сохранятся. Файлы попадут в «Мой архив» и при включённой синхронизации будут переданы в ваш Telegram.</small>
    ${btn('restore22','Проверить и восстановить')}</div></div><p role="status" id="backupState"></p>
    <div id="partGroups22" class="stack" hidden></div>
    <div class="line"><h3>Корзина · ${trash.length}</h3><small>Хранение 30 дней с момента удаления</small></div>
    <div class="listing" id="recycle22">${trash.map((x,i)=>`<div class="entry"><div>${$esc(x.record.path)}<small> · ${size(x.record.file.size)} · до ${new Date(x.removed+lifetime22).toLocaleDateString('ru')}</small></div>${btn('undo22-'+i,'Вернуть','mini')}</div>`).join('')||'<p>Нет удалённых файлов.</p>'}</div>`;
   if(groups.length){
    const box=$('partGroups22');
    box.hidden=false;box.innerHTML='<h3>Файлы по частям</h3>';
    groups.forEach((group,i)=>{
     const complete=!group.conflict&&group.items.size===group.count;
     const row=document.createElement('div');row.className='line panel';
     row.innerHTML=`<span class="name">${$esc(group.name)} · ${group.items.size} из ${group.count}</span>`;
     if(complete&&!window.MangoFiles){
      const join=document.createElement('button');join.className='mini';join.textContent='Собрать и скачать';
      join.onclick=guard(async()=>{join.disabled=true;try{await join22(group)}finally{join.disabled=false}});
      row.append(join)
     }else row.append(document.createTextNode(complete?'Соберите на ПК':'Дождитесь обмена или добавьте исходный файл снова.'));
     box.append(row)
    })
   }
   for(const id of ['pickAll22','pickNone22'])click(id,()=>all('[data-keep22]',el=>el.checked=id==='pickAll22'));
   trash.forEach((x,i)=>click('undo22-'+i,async()=>{await trash22(x.key);if(panel.isConnected)await security22(panel)}));
   async function run(job){
    const a=$('create22'),b=$('restore22'),status=$('backupState');
    a.disabled=b.disabled=true;status.textContent='Проверка…';
    try{status.textContent=await job()}catch(e){status.textContent=e.message}finally{a.disabled=b.disabled=false}
   }
   click('create22',()=>run(async()=>{
    const pw=$('new22').value;
    if(pw.length<12||pw!==$('again22').value)throw Error('Проверьте длину и совпадение паролей.');
    const picked=[];all('[data-keep22]:checked',n=>picked.push(chosen[+n.dataset.keep22]));
    $('new22').value=$('again22').value='';
    const data=await encrypted22(picked,pw);
    if(window.MangoFiles&&data.size>20*1024*1024)throw Error('На Android выберите файлы суммарно меньше 20 МиБ.');
    downloadFile(data,'Mango-'+new Date().toISOString().slice(0,10)+'.mango');
    return 'Копия подготовлена · '+picked.length+' файлов · '+size(data.size)
   }));
   click('restore22',()=>run(async()=>{
    const file=$('file22').files[0],pass=$('pass22').value;
    if(!file||!pass)throw Error('Выберите файл и введите пароль.');
    $('pass22').value='';
    const rows=await unpack22(file,pass);
    if(!panel.isConnected||!confirm('Проверка пройдена. Восстановить файлов · '+rows.length+'? При включённой синхронизации они попадут в Telegram.'))return 'Восстановление отменено.';
    await saveVault(rows,'Устройство');
    if(panel.isConnected)await security22(panel);
    return 'Копия восстановлена.'
   }))
  }


  // Address a set of parts by the hash of its original name and ordered SHA-256 digests.
  const partSize22=32*1024*1024;
  async function hash22(bytes){
   return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('')
  }
  const partsKey22=(name,hashes)=>hash22(new TextEncoder().encode(JSON.stringify([name,hashes])));
  async function split22(file,source,report){
   if(file.size>512*1024*1024||window.MangoFiles)throw Error('Для файла больше 100 МиБ нужен ПК. Максимум 512 МиБ.');
   if(!globalThis.crypto?.subtle)throw Error('Откройте Mango через HTTPS или на локальном ПК.');
   const name=file.name,count=Math.ceil(file.size/partSize22),hashes=[];
   if(!validPath(name)||name.includes('/')||new TextEncoder().encode(name).length>620)throw Error('Сократите имя файла.');
   if(!confirm('Разделить «'+name+'» на части ('+count+') и сохранить их в архиве? При включённой синхронизации они попадут в Telegram. Для сборки откройте «Защита и корзина».'))throw Error('Добавление отменено.');
   const part=i=>file.slice(i*partSize22,(i+1)*partSize22);
   for(let i=0;i<count;i++){
    report('Проверяю часть '+(i+1)+' из '+count);
    hashes.push(await hash22(await part(i).arrayBuffer()))
   }
   const id=await partsKey22(name,hashes);
   const known=await vaultTx('readonly',rows=>new Set(rows.map(r=>r.digest+r.path)));
   let saved=0;
   for(let i=0;i<count;i++){
    report('Сохраняю часть '+(i+1)+' из '+count);
    const path='Mango-Parts-v1/'+id+'/'+(i+1)+'-'+count+'/'+name+'.part';
    if(known.has(hashes[i]+path))continue;
    const piece=new File([part(i)],name+'.part');
    saved+=await saveVault([{path,file:piece}],source,null,hashes[i])
   }
   if(isLoopback&&get('sync-link',''))syncNow();
   notice('Частей в архиве · '+count+' · Добавлено · '+saved+'. Для сборки откройте «Защита и корзина».')
  }
  function partList22(records){
   const groups=new Map();
   for(const r of records){
    const match=/^Mango-Parts-v1\/([a-f0-9]{64})\/([1-9]\d?)-([1-9]\d?)\/([^/]+)\.part$/.exec(r.path);
    if(!match)continue;
    const [,id,index,total,name]=match;
    if(+total<4||+total>16||+index>+total||!validPath(name))continue;
    const group=groups.get(id)||{id,name,count:+total,items:new Map()};
    if(group.name!==name||group.count!==+total)group.conflict=true;
    group.items.set(+index,r);groups.set(id,group)
   }
   return [...groups.values()]
  }
  async function join22(group){
   const files=[],digests=[];
   for(let i=1;i<=group.count;i++){
    const r=group.items.get(i);
    if(!r||!r.file.size||r.file.size>partSize22||(i<group.count&&r.file.size!==partSize22))throw Error('Неполный комплект частей.');
    const hash=await hash22(await r.file.arrayBuffer());
    if(hash!==r.digest)throw Error('Повреждена часть '+i);
    digests.push(hash);files.push(r.file)
   }
   if(await partsKey22(group.name,digests)!==group.id)throw Error('Комплект не прошёл проверку SHA-256.');
   downloadFile(new Blob(files),group.name)
  }

