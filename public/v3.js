'use strict';
Object.assign(modes,{
 agent:['Агент','Задача для агента','Укажите цель и публичные адреса. Агент выполнит команды в отдельных вкладках, сохранит результат и закроет вкладки.'],
 deep:['Обзор источников','Обзор источников','Соберите отчёт с цитатами по вопросу или указанным страницам. Продолжить исследование можно с предыдущими источниками.'],
 dataset:['Наборы данных','Наборы данных','Сохраните структуру таблицы, собирайте новые строки с веб-страниц и проверяйте источники.']
});
Object.assign(paths,{
 agent:'M12 3v4M6 7h12a3 3 0 013 3v8H3v-8a3 3 0 013-3M8 11v2m8-2v2M8 18v3m8-3v3',
 deep:'M3 4l8 2v14l-8-2zM11 6l9-2v6M15 15a3 3 0 116 0 3 3 0 11-6 0m5 2 3 3',
 dataset:'M4 6a8 3 0 1016 0 8 3 0 10-16 0M4 6v12a8 3 0 0016 0V6M4 12a8 3 0 0016 0'
});
const op3=(a,t,id='',cls='small')=>'<button type="button" class="'+cls+'" data-op="'+a+'" data-ref="'+esc(id)+'">'+esc(t)+'</button>';
const input3=(label,k,v='',type='text',rest='')=>'<label>'+label+'<input name="'+k+'" type="'+type+'" value="'+esc(v)+'" '+rest+'></label>';
const flag3=(text,k,checked)=>'<label class="row"><input type="checkbox" name="'+k+'" '+(checked?'checked':'')+'>'+text+'</label>';
const url3=c=>'<label>Публичные ссылки · по одной в строке<textarea name="urls" rows="2" placeholder="https://example.org/">'+esc(c.urls?.join('\n'))+'</textarea></label>';
let sets3=[];
const channels3={all:'Все источники',web:'Веб-поиск',news:'Hacker News',wiki:'Википедия',papers:'Crossref'};
const tbl3={string:'Текст',url:'Ссылка',number:'Число',date:'Дата',boolean:'Да / нет'};
function agent3(c){
 const deep=mode==='deep';
 const previous=Object.fromEntries(state.jobs.filter(v=>['deep','research'].includes(v.mode)&&v.state==='done').map(v=>[v.id,v.title]));
 return title(mode)+'<form class="composer column" id="task3"><label>'+(deep?'Вопрос исследования':'Цель или команда')+'<textarea name="q" maxlength="600" placeholder="'+(deep?'Какие форматы поддерживает редактор?':'Нажми «Показать форматы»')+'">'+esc(c.q)+'</textarea></label>'+url3(c)+(deep?
 '<div class="formgrid"><label>Охват<select name="depth">'+opts({deep:'До 10 страниц',max:'До 20 страниц'},c.depth)+'</select></label><label>Поиск<select name="channel">'+opts(channels3,c.channel||'all')+'</select></label>'+input3('Домены поиска','domains',c.domains,'text','placeholder="python.org, -wiki.org"')+'<label class="span">Продолжить исследование<select name="prior">'+opts({'':'Новое исследование',...previous},c.prior)+'</select></label></div>':
 '<div class="formgrid">'+input3('Проверить фразу','goal',c.goal)+input3('Лимит шагов на страницу','max_steps',c.max_steps||10,'number','min="1" max="60" required')+input3('Лимит времени, с','max_duration',c.max_duration||420,'number','min="1" max="1200" required')+'</div><div class="row">'+flag3('Строгий режим','strict',c.strict??true)+flag3('Снимки и HTML шагов','capture',c.capture??false)+flag3('Искать фразу с переходами внутри сайта','navigate',c.navigate??false)+'</div><small>Команды «нажми», «введи» и «вниз» можно разделять точкой с запятой. Для вопроса по странице включите ИИ. Без команд агент читает страницу. В строгом режиме первая ошибка завершает задание.</small>'+details('Команды и формат результата','<div class="column"><label>Команды вместо действий из цели<textarea name="steps" placeholder="Введи «Forma»&#10;Нажми «Найти»">'+esc(c.steps?.join('\n'))+'</textarea></label><label>Схема ответа JSON<textarea name="schema" class="mono" rows="5" placeholder="Необязательно">'+esc(c.output_schema&&Object.keys(c.output_schema).length?JSON.stringify(c.output_schema,null,2):'')+'</textarea></label>'+op3('schema','Пример схемы')+'<small>Поля страницы — title, url, heading, description, lang, text, links. Сложные поля ИИ требуют проверки.</small></div>'))+
 '<div class="row tools">'+op3('example','Пример')+(state.ai?flag3('Анализ ИИ','ai',c.ai??deep):'')+'<div class="grow"></div><button id="send" class="primary">Запустить '+icon('right')+'</button></div></form>'+
 (deep?'<h2 class="sectionhead">Исследования</h2>'+jobs(state.jobs.filter(v=>['deep','research'].includes(v.mode)).slice(0,8)):'<h2 class="sectionhead">Последние запуски</h2>'+jobs(state.jobs.filter(v=>v.mode==='agent').slice(0,5)))
}
function column3(c={}){
 return '<div class="col3"><input class="cname" required maxlength="55" aria-label="Поле" placeholder="Название" value="'+esc(c.name)+'"><select class="ctype" aria-label="Тип">'+opts(tbl3,c.type)+'</select><input class="css3" placeholder="CSS или @text" list="meta3" aria-label="Откуда взять" maxlength="180" value="'+esc(c.selector||'@text')+'"><label class="row"><input type="radio" name="keyfield" '+(c.is_primary_key?'checked':'')+'>Ключ</label><label class="row"><input type="checkbox" class="unique3" '+(c.is_unique?'checked':'')+'>Уник.</label>'+op3('dropcol','×')+'</div>'
}
function decision7(d){
 const p=d.proposal;
 return '<p class="hint">Было '+p.before+' · станет '+p.after+' · новых '+p.added+' · исчезнет '+p.removed+' · предупреждений '+p.warnings+'. Исходные строки сохранены.</p>'+op3('accept','Принять замену',d.id,'small primary')+op3('reject','Оставить исходные',d.id);
}
function dataset3(){
 return title('dataset')+'<section class="strip"><div><b>'+sets3.length+' / 40</b><small>Сохранено наборов</small></div><div><b>'+sets3.reduce((n,x)=>n+x.count,0)+'</b><small>Всего строк</small></div>'+op3('newset','Создать набор','','primary')+'</section>'+
 '<form id="newset3" class="composer column" '+(sets3.length?'hidden':'')+'><div class="row"><input name="prompt" class="line" maxlength="600" placeholder="Например, сайты компаний и даты публикации">'+op3('plan','Предложить поля')+op3('datasetdemo','Пример')+'</div>'+
 '<div class="formgrid">'+input3('Название','name','','text','required maxlength="90"')+input3('До скольких строк собрать','target_rows',25,'number','min="1" max="250" required')+'</div>'+url3({})+'<p class="hint">Без ссылок используем описание как поисковый запрос. Для нескольких строк с одной страницы укажите CSS-селектор строки.</p>'+input3('Селектор строки','row','','text','placeholder="Например, article или li"')+
 '<div class="row"><h3>Поля</h3><div class="grow"></div>'+op3('addcol','Добавить поле')+'</div><div id="columns3">'+column3({name:'Название',selector:'@title',is_primary_key:true})+column3({name:'Описание',selector:'@summary'})+'</div><datalist id="meta3">'+['@text','@title','@url','@date','@host','@heading','@summary'].map(s=>'<option value="'+s+'"></option>').join('')+'</datalist><small>Для каждого поля задайте источник — CSS-селектор или значение из списка. Если ключ пуст или повторяется, строка пропускается. Ссылка на источник добавляется автоматически.</small>'+input3('Оставить строки, где это поле равно «Да»','keep_when','','text','placeholder="Имя логического столбца, необязательно"')+'<button class="primary">Создать и заполнить</button></form>'+
 '<div id="sets3">'+sets3.map(d=>'<section class="panel"><div class="row"><h3>'+esc(d.spec.name)+'</h3><div class="grow"></div><span class="pill '+(d.pending?'running':'')+'">'+(d.pending?'Обновление':d.count+' строк')+'</span></div><p class="hint">'+esc(d.spec.columns.map(v=>v.name).join(' · '))+'</p><div class="row toolbar">'+op3('rows','Строки',d.id)+(d.pending?btn('job','Ход работы','history','small',d.pending):(d.proposal?decision7(d):op3('refill','Обновить',d.id)+(d.rollback?op3('rollback','Откат · '+d.rollback.count+' строк',d.id):''))+op3('delset','Удалить',d.id,'small danger'))+(state.jobs.some(j=>j.id===d.job)&&!d.pending?btn('job','Отчёт и экспорт','save','small',d.job):'')+'</div><div id="set-'+d.id+'"></div></section>').join('')+'</div>'
}
async function view3(k,c,v){
 if(k==='dataset'){
  const res=await api('datasets');if(v!==epoch)return;sets3=res.items;
  main.innerHTML=dataset3()
 }else{
  main.innerHTML=agent3(c);
  if(k==='deep')$('task3').querySelector('.tools').insertAdjacentHTML('beforebegin',nodes4(c.node))
 }
}
async function usage3(){
 const f=$('prefs'),d=await api('usage').catch(()=>null);
 if(d&&f?.isConnected)f.insertAdjacentHTML('beforebegin','<div class="hint usage3">Сохранённые задачи · '+d.runs+' &nbsp; Наборы · '+d.datasets+' &nbsp; Снимки шагов · '+d.captures+' &nbsp; Страницы в кэше · '+d.cached+' &nbsp; Webhook · '+(d.hook?'настроен':'выключен')+'</div>')
}
function decorate3(k,c){
 if(k==='history'){
  $('filter').insertAdjacentHTML('afterend','<div class="row toolbar">'+op3('batch','Пакетный запуск')+op3('refresh','Обновить')+'</div><form class="composer column" hidden id="batch3">'+url3({})+'<label>Действие<select name="mode">'+opts({fetch:'Извлечь данные',table:'Таблица',agent:'Агент'})+'</select></label>'+input3('Команда для агента','q')+'<small>До 10 адресов. Каждый адрес создаёт отдельную задачу.</small><button class="primary">Запустить пакет</button></form><div id="batchResult"></div>')
 }
 if(!$('opts'))return;
 let html='';
 if(['search','research','monitor','table'].includes(k)){
  html+=input3('Страница с нуля','page',c.page||0,'number','min="0" max="10"')+input3('Страна веб-поиска','location',c.location,'text','maxlength="2" placeholder="US"')+input3('Последний год публикации','year_max',c.year_max||'','number','max="2100" min="0"')+input3('Дата начала','after',c.after,'date')+input3('Дата окончания','before',c.before,'date')+input3('Свежесть новостей, мин','recency',c.recency||'','number','min="0" max="5256000"')+'<small class="span">Для веб-поиска и новостей выберите период или даты. Для Crossref укажите годы, для новостей можно задать минуты.</small>'
 }
 if(k==='fetch')html+=input3('Использовать кэш, с','ttl',c.ttl||0,'number','min="0" max="86400"')+input3('Ожидание страницы, с','timeout',c.timeout||45,'number','min="1" max="120"')+input3('If-None-Match','if_none_match',c.if_none_match)+input3('If-Modified-Since','if_modified_since',c.if_modified_since);
 if(['monitor','fetch'].includes(k))html+=input3('Выделить цитаты по теме','purpose',c.purpose,'text','maxlength="300"');
 $('opts').insertAdjacentHTML('beforeend',html);
 if(k==='monitor'||k==='fetch'){
  const host=$('opts');
  api('usage').then(d=>{if(d.hook&&host.isConnected)host.insertAdjacentHTML('beforeend',flag3('Отправлять статус на настроенный webhook','event_hook',!!c.event_hook))}).catch(()=>{})
 }
}
function enhance3(j){
 if(j.mode==='dataset'){main.querySelector('[data-a=edit]')?.remove();main.querySelector('[data-a=again]')?.remove()}
 const bar=main.querySelector(':scope > .toolbar');if(!bar)return;
 let h='',r=j.result||{};
 if(j.mode==='deep')h+=op3('continue','Продолжить исследование',j.id);
 if(j.mode==='dataset')h+=btn('mode','Все наборы','dataset','small','dataset');
 if(j.mode==='search'&&j.config.page<10&&j.config.channel!=='all')h+=op3('nextpage','Следующая страница');
 if(r.preview)h+='<p class="hint">Предложена замена · '+r.preview.before+' → '+r.preview.after+'. Для подтверждения откройте «Все наборы».</p>';
 if(r.dataset_id)h+='<p class="hint">Пропущено повторов и неподходящих строк · '+r.discarded+'</p>';
 if(r.structured)h+=details('Структурированный результат',pre(JSON.stringify(r.structured,null,2))+op3('json3','Скачать результат'));
 if(j.captures?.length)h+='<div class="panel"><h3>Шаги агента</h3>'+j.captures.map(x=>'<div class="row toolbar"><b>'+(x.index+1)+'</b><span class="grow">'+esc(x.action)+'</span>'+op3('snap','Снимок',x.index)+op3('html','HTML',x.index)+'</div>').join('')+'<div id="trace3"></div></div>';
 for(const d of r.docs||[]){
  if(d.highlights?.length)h+='<div class="result"><h3>'+safeLink(d.url,d.title)+'</h3>'+d.highlights.map(t=>'<blockquote>'+esc(t)+'</blockquote>').join('')+'</div>';
  if(d.cached||d.not_modified)h+='<p class="hint">'+(d.cached?'Из кэша · '+d.age+' с':'HTTP 304 · без изменений')+' · '+esc(d.url)+'</p>'
 }
 if(j.delivery)h+='<p>Webhook · '+esc(j.delivery)+'</p>';
 bar.insertAdjacentHTML('afterend',h)
}
function csv3(rows,name){
 const headers=Object.keys(rows[0]||{});
 if(!headers.length)return notify('Строк пока нет.');
 const quote=s=>{s=String(s??'');return '"'+(/^\s*[=+@-]/.test(s)?"'":'')+s.replaceAll('"','""')+'"'};
 save3('\ufeff'+[headers,...rows.map(r=>headers.map(k=>r[k]))].map(r=>r.map(quote).join(',')).join('\r\n'),name+'.csv')
}
function save3(text,name){
 const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'})),a=document.createElement('a');
 a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)
}
async function rows3(id,offset=0,q=''){
 const el=$('set-'+id),p=await api('datasets/'+id+'/rows?limit=20&offset='+offset+'&q='+encodeURIComponent(q));
 if(!el?.isConnected)return;
 const keys=Object.keys(p.rows[0]||{});
 el.innerHTML='<form class="row search3" data-set="'+id+'"><input class="line" name="q" value="'+esc(q)+'" maxlength="120" placeholder="Фильтр строк"><button>Найти</button>'+op3('csv','Скачать все CSV',id)+'</form><div class="tablewrap"><table><thead><tr>'+keys.map(k=>'<th>'+esc(k)+'</th>').join('')+'</tr></thead><tbody>'+p.rows.map(r=>'<tr>'+keys.map(k=>'<td>'+(k==='URL'?safeLink(r[k]):esc(r[k]))+'</td>').join('')+'</tr>').join('')+'</tbody></table></div><div class="row toolbar"><small>Найдено · '+p.total+'</small>'+(offset?op3('prevrows','Назад',id+'-'+(offset-20)):'')+(offset+20<p.total?op3('nextrows','Дальше',id+'-'+(offset+20)):'')+'</div>'
}


function fillColumns3(cols){$('columns3').innerHTML=cols.map(column3).join('')}
const sampleSchema={type:'object',properties:{title:{type:'string'},url:{type:'string'},heading:{type:'string'}},required:['title','url']};
main.addEventListener('click',async e=>{
 const b=e.target.closest('[data-op]');if(!b||b.disabled)return;
 const a=b.dataset.op,id=b.dataset.ref,f=$('newset3')?.elements,t=$('task3')?.elements;
 b.disabled=true;
 try{
  if(a==='newset'){$('newset3').hidden=!$('newset3').hidden;if(!$('newset3').hidden)f.prompt.focus()}
  if(a==='datasetdemo'){
   f.name.value='Материалы Mango';f.urls.value=demo;f.row.value='li';f.target_rows.value=3;f.keep_when.value='';
   fillColumns3([{name:'Материал',type:'string',selector:'@text',is_primary_key:true}])
  }
  if(a==='addcol'){
   if($('columns3').childElementCount>=10)return notify('До 10 полей.');
   $('columns3').insertAdjacentHTML('beforeend',column3())
  }
  if(a==='dropcol'&&$('columns3').childElementCount>1)b.closest('.col3').remove();
  if(a==='plan'){
   if(f.prompt.value.trim().length<3)return notify('Опишите набор.');
   const spec=await api('datasets/plan',{prompt:f.prompt.value});
   if(b.isConnected){f.name.value=spec.name;f.row.value='';fillColumns3(spec.columns)}
  }
  if(a==='rows')return await rows3(id);
  if(a==='nextrows'||a==='prevrows'){const [sid,n]=id.split('-');return await rows3(sid,Number(n),$('set-'+sid).querySelector('[name=q]').value)}
  if(['accept','reject','rollback'].includes(a)){
   const d=sets3.find(x=>x.id===id);
   if(a!=='reject'&&!confirm(a==='rollback'?'Вернуть предыдущую версию набора?':'Подтвердить замену строк?'))return;
   await api('datasets/'+id+'/decision',{action:a,token:a==='rollback'?d.rollback.token:d.proposal.job});
   return go('dataset')
  }
  if(a==='csv')return csv3((await api('datasets/'+id+'/rows?limit=250')).rows,'Mango-'+id);
  if(a==='refill'){
   const d=sets3.find(o=>o.id===id);
   $('set-'+id).innerHTML='<form class="refill3 column" data-set="'+id+'">'+input3('Целевое количество строк','target_rows',Math.min(250,d.count+10),'number','min="1" max="250" required')+input3('Дополнительный запрос для поиска','instruction','','text','maxlength="450"')+url3({})+'<small>Пустые поля сохраняют исходный источник. Строки с прежними ключами пропускаются.</small>'+flag3('Пересобрать с заменой строк','reset',false)+'<button class="primary">Запустить обновление</button></form>'
  }
  if(a==='delset'&&confirm('Удалить набор? Отчёты в истории сохранятся.')){await api('datasets/'+id,null,'DELETE');return await go('dataset')}
  if(a==='schema')t.schema.value=JSON.stringify(sampleSchema,null,2);
  if(a==='example'){
   t.urls.value=demo;
   if(t.ai)t.ai.checked=false;
   if(mode==='agent'){t.q.value='Нажми «Показать форматы»';t.goal.value='GLB';t.steps.value='';t.strict.checked=true;t.capture.checked=true;t.schema.value=JSON.stringify(sampleSchema,null,2)}
   else t.q.value='Что входит в мастерскую Mango?'
  }
  if(a==='continue')return await go('deep',{prior:id,urls:current.config.urls,depth:current.config.depth});
  if(a==='nextpage')return await submit({...current.config,page:current.config.page+1});
  if(a==='json3')save3(JSON.stringify(current.result.structured,null,2),'Mango-structured.json');
  if(a==='snap'||a==='html'){
   const box=$('trace3'),data=await binary('jobs/'+current.id+'/steps/'+id+'/'+(a==='snap'?'image':'html'));
   if(!box.isConnected)return;
   if(a==='snap'){const url=URL.createObjectURL(data);blobs.push(url);box.innerHTML='<img src="'+url+'" alt="Снимок шага">'}
   else box.innerHTML=pre(await data.text())
  }
  if(a==='editmonitor'){
   const m=await api('monitors/'+id),c=m.config;
   $('editMonitor3')?.remove();
   $('watch').insertAdjacentHTML('beforebegin','<form id="editMonitor3" class="panel column" data-id="'+id+'"><h3>Изменить наблюдение</h3>'+input3('Название','name',m.name)+input3('Расписание · cron','cron',c.cron)+zones(c.zone)+input3('Выделить цитаты по теме','purpose',c.purpose)+'<button class="primary">Сохранить изменения</button></form>');
   $('editMonitor3').scrollIntoView({block:'center'})
  }
  if(a==='batch')$('batch3').hidden=!$('batch3').hidden;
  if(a==='refresh')return $('filter')?.reloadHistory?.();
  if(a==='stopgroup'&&confirm('Остановить незавершённые задачи пакета?')){
   await api('runs/cancel',{ids:id.split(',')});return await go('history')
  }
 }catch(e){notify(e.message)}finally{b.disabled=false}
});
main.addEventListener('submit',async e=>{
 const formEl=e.target,id=formEl.id;
 if(!['batch3','newset3','task3','editMonitor3'].includes(id)&&!formEl.matches('.search3,.refill3'))return;
 e.preventDefault();const d=Object.fromEntries(new FormData(formEl)),b=e.submitter;
 if(b)b.disabled=true;
 try{
  if(id==='task3'){
   d.mode=mode;d.urls=lines(d.urls);d.ai=!!d.ai;
   if(mode==='agent'){
    d.steps=lines(d.steps);d.strict=!!d.strict;d.capture=!!d.capture;d.navigate=!!d.navigate;
    d.max_steps=Number(d.max_steps);d.max_duration=Number(d.max_duration);
    if(d.schema.trim()){try{d.output_schema=JSON.parse(d.schema)}catch{throw Error('Проверьте синтаксис схемы JSON.')}}
    delete d.schema
   }
   return await submit(d)
  }
  if(id==='newset3'){
   const cols=[...formEl.querySelectorAll('.col3')].map(el=>({name:el.querySelector('.cname').value,type:el.querySelector('.ctype').value,selector:el.querySelector('.css3').value,is_primary_key:el.querySelector('[name=keyfield]').checked,is_unique:el.querySelector('.unique3').checked}));
   const spec={name:d.name,description:d.prompt,columns:cols,row:d.row,keep_when:d.keep_when};
   const j=await api('datasets',{spec,urls:lines(d.urls),target_rows:+d.target_rows});return await follow(j.id)
  }
  if(formEl.matches('.search3'))return await rows3(formEl.dataset.set,0,d.q);
  if(formEl.matches('.refill3')){
   if(d.reset&&!confirm('Подготовить замену и показать разницу перед сохранением?'))return;
   const j=await api('datasets/'+formEl.dataset.set+'/populate',{urls:lines(d.urls),instruction:d.instruction,target_rows:+d.target_rows,reset:!!d.reset,preview:!!d.reset});return await follow(j.id)
  }
  if(id==='editMonitor3'){await api('monitors/'+formEl.dataset.id+'/edit',d);return await go('monitor')}
  if(id==='batch3'){
   const tasks=lines(d.urls).map(url=>({mode:d.mode,urls:[url],q:d.q}));
   if(!tasks.length||tasks.length>10)throw Error('Укажите от 1 до 10 ссылок.');
   const {ids}=await api('batch',{tasks});await sync();
   if(!$('batchResult'))return;
   $('filter').firstPage();$('batch3').hidden=true;$('batchResult').innerHTML='<div class="row toolbar"><b>Принято · '+ids.length+'</b>'+op3('stopgroup','Остановить пакет',ids.join(','),'small danger')+'</div>'
  }
 }catch(e){notify(e.message)}finally{if(b)b.disabled=false}
});

