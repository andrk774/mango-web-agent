'use strict';
window.MangoBusiness=(()=>{
 const el=k=>$('bz'+k), val=k=>el(k).value.trim(), put=(k,t)=>el(k).textContent=t;
 const set=(k,v)=>el(k).value=v, today=(dt=new Date())=>localTime(dt).slice(0,10);
 const localTime=dt=>new Date(+dt-dt.getTimezoneOffset()*60000).toISOString().slice(0,16);
 const pretty=t=>t?new Date(t).toLocaleString('ru',{dateStyle:'short',timeStyle:'short'}):'Без времени';
 const currency=n=>(n/100).toLocaleString('ru-RU',{style:'currency',currency:'RUB',minimumFractionDigits:0,maximumFractionDigits:2});
 const labels={new:'Заявка',contact:'Нужен контакт',wait:'Лист ожидания',book:'Запись',done:'Выполнено',cancel:'Отмена'};
 const conditions={all:'Всегда',known:'Есть контакт',missing:'Нет контакта',paid:'Сумма больше нуля'};
 const actions={clarify:'Запросить контакт',remind:'Напомнить за…',owner:'Назначить сотрудника',task:'Добавить задачу',draft:'Черновик ответа'};
 const fields=['Name','Service','Contact','Start','Source','Owner','Note','Status','Amount','Duration'];
 let foreign=null,data=null,key=null,locked=false,writing=false,dirty=false,flowDirty=false,tab='crm',job='',chatFor='',lastDue=0,modelKey='',reportData;
 function check(cond,msg){if(!cond)throw Error(msg)}
 function message(t='',bad=false){put('Message',t);el('Message').dataset.error=String(bad);if(bad)notice(t,true)}
 const on=(id,fn)=>el(id).onclick=async e=>{
  if(locked)return;
  try{message();await fn(e)}catch(error){if(!locked)message(error.message,true)}
 };
 async function call(action,params={}){
  check(!locked&&ctx37.user,'Дождитесь загрузки профиля');
  const v=await hub('business',{request:{action,...params}});
  check(!locked,'Сеанс закрыт');return v
 }
 const row=(...items)=>{const r=node('div','','row');r.append(...items);return r};
 const metric=(label,v)=>{const box=node('div');box.append(node('small',label),node('b',v));return box};
 function panel(name){
  tab=name;
  for(const n of $('business').querySelectorAll('[data-panel]'))n.hidden=n.dataset.panel!==tab;
  for(const b of el('Tabs').children)b.setAttribute('aria-pressed',b.dataset.bz===name);
  if(name==='agent')library();
  if(name==='calendar'&&data)calendar();
  if(name==='promo')window.BusinessCampaign?.draw()
 }
 for(const b of el('Tabs').children)b.onclick=()=>{message();panel(b.dataset.bz)};
 function clearEditor(person){
  foreign=null;key=null;dirty=false;put('Title','Новая заявка');put('Ref','');
  for(const k of fields)set(k,({Status:'new',Duration:30,Amount:'0'})[k]??'');
  if(person){
   for(const k of ['Name','Contact','Service','Owner','Source'])set(k,person[k.toLowerCase()]);
   set('Amount',person.cents/100);set('Duration',person.duration);dirty=true
  }
  el('Copy').hidden=el('Delete').hidden=true;el('Details').replaceChildren()
 }
 function item(){
  const obj={};
  for(const k of fields)obj[k.toLowerCase()]=val(k);
  obj.duration=Number(obj.duration);return obj
 }
 function discard(){return !dirty||confirm('Закрыть несохранённые изменения заявки?')}
 function editStart(start=''){
  if(!data||writing||!discard())return;
  clearEditor();panel('crm');list();
  if(start){set('Start',start);set('Status','book');dirty=true}
  el('Name').focus();el('Editor').scrollIntoView({block:'nearest'})
 }
 for(const k of fields)el(k).addEventListener('input',()=>dirty=true);
 function calendarFile(r){
  const compact=s=>s.replace(/[-:]/g,'')+'00';
  const fields=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Mango//Business 37.2//RU',
   'BEGIN:VEVENT','UID:'+r.id+'@mango.local','SEQUENCE:'+data.rev,
   'DTSTAMP:'+new Date(r.changed).toISOString().replace(/[-:]/g,'').slice(0,15)+'Z',
   'DTSTART:'+compact(r.start),'DTEND:'+compact(r.end),'SUMMARY:Запись Mango','CLASS:PRIVATE'];
  if(r.reminder){
   const minutes=(Date.parse(r.start+'Z')-Date.parse(r.reminder+'Z'))/60000;
   fields.push('BEGIN:VALARM','TRIGGER:-PT'+minutes+'M','ACTION:DISPLAY','DESCRIPTION:Запись Mango','END:VALARM')
  }
  return txt('Mango-'+r.id.slice(0,7)+'.ics',[...fields,'END:VEVENT','END:VCALENDAR',''].join('\r\n'))
 }
 async function edit(r,scroll=true){
  if(!discard()||(writing&&scroll))return;
  panel('crm');clearEditor();key=r.id;
  for(const k of fields)set(k,r[k.toLowerCase()]??'');
  set('Amount',r.cents/100);put('Title','Карточка клиента');put('Ref','№ '+key.slice(0,7));
  el('Copy').hidden=el('Delete').hidden=false;
  const box=el('Details');
  box.append(button('Карточка → в письмо',()=>{
   check(!dirty,'Сохраните изменения перед отправкой');
   if(!confirm('В черновик попадут контакт, сумма и примечание. Продолжить?'))return;
   const packet=JSON.stringify({id:r.foreign||r.id,item:item()});
   return MangoLocal.draftText('Mango CRM · '+r.name,'Mango CRM 37.3\n'+packet)
  }));
  list();
  if(scroll)el('Editor').scrollIntoView({block:'start'});
  const draft=(title,body)=>MangoLocal.draftText(title,body);
  if(r.reminder)box.append(node('p','Напоминание · '+pretty(r.reminder)+(r.ack?' · просмотрено':'')));
  if(r.start&&r.status==='book'){
   box.append(button('В календарь · ICS',()=>calendarFile(r)));
   box.append(button('Напоминание → в письмо',()=>draft('Напоминание','Ваша запись · '+pretty(r.start)+'. Подтвердите удобное время ответным сообщением.')))
  }
  if(r.draft)box.append(node('p',r.draft),button('Подготовить письмо',()=>draft('Сообщение',r.draft)));
  r.tasks.forEach((task,index)=>box.append(row(node('span',task),button('Выполнено',()=>update('task',{id:r.id,index})))));
  const same=data.rows.filter(x=>x.id!==r.id&&r.contact&&x.contact.toLowerCase()===r.contact.toLowerCase());
  if(same.length){
   const prev=node('details');prev.append(node('summary','Другие обращения · '+same.length));
   for(const v of same)prev.append(card(v));box.append(prev)
  }
  const history=node('div');box.append(node('hr'),node('h2','История заявки'),history);
  const h=await call('history',{id:r.id});
  if(key!==r.id||!history.isConnected)return;
  for(const x of h){
   history.append(info(x.label,when(x.at)),node('p',[x.service,currency(x.cents),x.start?pretty(x.start):'',x.owner,x.note,x.trace.length?'Шаги '+x.trace.join(', '):''].filter(Boolean).join(' · ')))
  }
 }
 function card(r){
  const b=button('',()=>edit(r),'bz-record'),title=node('span');
  b.dataset.status=r.status;b.setAttribute('aria-pressed',r.id===key);
  title.append(node('b',r.name),node('strong',labels[r.status]));
  b.append(title,node('span',r.service+' · '+currency(r.cents)),node('small',[pretty(r.start),r.owner,r.tasks.length?'Задач · '+r.tasks.length:''].filter(Boolean).join(' · ')));return b
 }
 function cardsAt(k,rows,empty){
  el(k).replaceChildren(...rows.map(card));
  if(!rows.length)el(k).append(node('p',empty,'bz-empty'))
 }
 function list(){
  if(!data)return;
  const q=val('Filter').toLowerCase(),stage=val('FilterStage');
  const rows=data.rows.filter(r=>(!stage||r.status===stage)&&[r.name,r.contact,r.service,r.owner,r.source].join(' ').toLowerCase().includes(q));
  put('Count',rows.length+' из '+data.rows.length);
  cardsAt('Rows',rows,!data.rows.length?'Создайте первую заявку. Если нет контакта, сценарий предложит его уточнить.':'По этому фильтру заявок нет.')
 }
 function calendar(){
  const day=val('Day')||today();
  const reserved=data.rows.filter(r=>r.status==='book').sort((a,b)=>a.start.localeCompare(b.start));
  cardsAt('Plan',reserved.filter(r=>r.start<day+'T23:59:59'&&r.end>day+'T00:00'),'На этот день записей нет.');
  cardsAt('Wait',data.rows.filter(r=>r.status==='wait'),'Лист ожидания пуст.');
  const box=el('Slots');box.replaceChildren();
  const stamp=i=>day+'T'+String(Math.floor(i/2)).padStart(2,'0')+(i%2?':30':':00');
  for(let i=18;i<40;i++){
   const start=stamp(i),b=button(start.slice(-5),()=>editStart(start));
   b.disabled=reserved.some(r=>start<r.end&&r.start<stamp(i+1));box.append(b)
  }
 }
 function badge(n){el('Badge').hidden=!n;put('Badge',n||'')}
 function reminders(){
  const t=localTime(new Date()),r=data.rows.filter(x=>x.reminder&&!x.ack&&x.reminder<=t&&x.status==='book');
  badge(r.length);
  const box=el('Reminders');box.hidden=!r.length;box.replaceChildren();
  if(r.length)box.append(node('b','Пора напомнить · '+r.length));
  for(const x of r.slice(0,6)){
   box.append(row(button(x.name+' · '+pretty(x.start),()=>edit(x)),button('Просмотрено',()=>update('ack',{id:x.id}))))
  }
 }
 function render(){
  const rows=data.rows,day=today();
  el('Totals').replaceChildren(metric('В работе',rows.filter(r=>['new','wait','contact'].includes(r.status)).length),
   metric('Записи сегодня',rows.filter(r=>r.status==='book'&&r.start.startsWith(day)).length),
   metric('Выручка за месяц',currency(rows.filter(r=>r.status==='done'&&r.completed.startsWith(day.slice(0,7))).reduce((s,r)=>s+r.cents,0))));
  list();calendar();reminders();
  if(!flowDirty)renderSteps(data.rules);
  clearReport()
 }
 async function load(){
  if(writing||((dirty||flowDirty)&&!confirm('Обновить данные и сбросить несохранённые изменения формы и сценария?')))return;
  writing=true;
  try{data=await call('state');flowDirty=false;clearEditor();render()}
  finally{writing=false}
 }
 async function update(action,params={}){
  check(!writing&&data,'Дождитесь загрузки заявок');
  if(['task','ack'].includes(action)&&dirty&&params.id===key)throw Error('Сначала сохраните изменения карточки');
  writing=true;
  el('Editor').inert=true;el('Steps').inert=true;
  try{
   const res=await call(action,{rev:data.rev,...params});
   data=res;
   if(action==='rules')flowDirty=false;
   if(action==='delete')clearEditor();
   if(action==='save'){dirty=false;set('Filter','');set('FilterStage','')}
   render();
   if(action==='save'||(res.saved&&res.saved===key))await edit(data.rows.find(r=>r.id===res.saved),false);
   const msg={rules:'Сценарий сохранён',save:'Заявка сохранена',delete:'Карточка удалена',ack:'Отмечено',task:'Задача выполнена'}[action];
   message(msg);notice(msg)
  }finally{writing=false;el('Editor').inert=false;el('Steps').inert=false}
 }
 fill('bzStatus',Object.entries(labels));fill('bzFilterStage',[['','Все этапы'],...Object.entries(labels)]);
 set('Day',today());set('Month',today().slice(0,7));
 el('Filter').oninput=el('FilterStage').onchange=list;
 el('Day').onchange=()=>{if(data)calendar()};
 on('Today',()=>{set('Day',today());calendar()});
 for(const [name,k] of [['Prev',-1],['Next',1]])on(name,()=>{const d=new Date((val('Day')||today())+'T12:00');d.setDate(d.getDate()+k);set('Day',today(d));calendar()});
 on('Request',()=>{el('RequestFile').value='';el('RequestFile').click()});
 el('RequestFile').onchange=guard(async()=>{
  const f=el('RequestFile').files[0];
  if(!f)return;
  check(f.size<=8192,'Заявка до 8 КиБ');
  const v=JSON.parse(await f.text());
  if(locked)return;
  check(data&&!writing,'Дождитесь загрузки заявок');
  check(v?.format==='Mango-Request/1'&&['name','contact','service','start'].every(k=>
   typeof v[k]==='string'&&v[k].trim()&&v[k].length<=100&&!/[\x00-\x1f]/.test(v[k])),'Проверьте формат заявки Mango');
  const date=el('Start').cloneNode(false);
  date.value=v.start;
  check(/^20\d\d-\d\d-\d\dT\d\d:\d\d$/.test(v.start)&&date.value===v.start,'Проверьте дату и время в файле (2000–2099)');
  if(!discard())return;
  clearEditor();panel('crm');list();
  set('Name',v.name);set('Contact',v.contact);set('Service',v.service);
  set('Source','Сайт');set('Start',v.start);set('Status','book');dirty=true;
  message('Проверьте время, цену и контакт. Заявка попадёт в календарь после сохранения.');
  el('Editor').scrollIntoView({block:'nearest'})
 });
 on('Suggest',()=>{
  const duration=Number(val('Duration'));
  check(data&&Number.isInteger(duration)&&duration>=5&&duration<=480,'Укажите длительность от 5 до 480 минут');
  const target=Math.max(Date.now(),val('Start')?+new Date(val('Start')):0);
  const d=new Date(Math.ceil(target/1800000)*1800000);
  const busy=data.rows.filter(r=>r.status==='book'&&r.id!==key);
  for(let i=0;i<48*31;i++,d.setMinutes(d.getMinutes()+30)){
   if(d.getHours()<9||d.getHours()*60+d.getMinutes()+duration>1200)continue;
   const start=localTime(d),end=localTime(new Date(+d+duration*60000));
   if(!busy.some(r=>start<r.end&&r.start<end)){
    set('Start',start);set('Status','book');dirty=true;
    message('Ближайшее время · '+pretty(start)+'. Подтвердите кнопкой «Сохранить».');return
   }
  }
  throw Error('На ближайший месяц нет мест с 9 до 20 часов')
 });
 on('Save',()=>update('save',{id:key,foreign,item:item()}));on('Reload',load);on('New',()=>editStart());
 on('Copy',()=>{if(discard()){clearEditor(data.rows.find(x=>x.id===key));list()}});
 on('Delete',()=>{if(key&&confirm('Удалить эту карточку и историю заявки из текущего профиля?'))return update('delete',{id:key,approved:true})});
 function steps(){
  return [...el('Steps').children].map(box=>Object.fromEntries([...box.querySelectorAll('input,select')].map(n=>[n.name,n.value])))
 }
 function renderSteps(values){
  el('Steps').replaceChildren();
  values.forEach((rule,i)=>{
   const box=node('div','','bz-step');
   box.append(node('b',String(i+1)));
   for(const [name,title,options] of [['event','Событие',labels],['condition','Условие',conditions],['action','Действие',actions],['value','Значение',null]]){
    const wrap=node('label',title),input=node(options?'select':'input');
    if(options)for(const [v,label] of Object.entries(options))input.add(new Option(label,v));
    input.name=name;input.value=rule[name];input.maxLength=400;
    input.oninput=()=>{flowDirty=true;el('Trace').hidden=true};
    wrap.append(input);box.append(wrap)
   }
   const select=box.querySelector('[name=action]'),value=box.querySelector('[name=value]');
   const adjust=()=>{
    value.parentElement.hidden=select.value==='clarify';
    value.placeholder=select.value==='remind'?'Минут до начала':select.value==='owner'?'Имя':'Текст'
   };
   select.onchange=()=>{value.value=select.value==='remind'?'60':'';adjust()};adjust();
   function move(delta){
    const a=steps(),[s]=a.splice(i,1);if(delta)a.splice(i+delta,0,s);
    flowDirty=true;renderSteps(a)
   }
   const up=button('↑',()=>move(-1)),down=button('↓',()=>move(1));
   up.disabled=i===0;down.disabled=i===values.length-1;
   up.title='Выше';down.title='Ниже';box.append(row(up,down,button('Убрать',()=>move(0))));el('Steps').append(box)
  })
 }
 on('AddRule',()=>{check(steps().length<24,'До 24 шагов');flowDirty=true;renderSteps([...steps(),{event:'new',condition:'all',action:'task',value:'Перезвонить'}])});
 on('RulesSave',()=>update('rules',{rules:steps()}));
 on('Try',async()=>{
  const r=item(),demo=!r.name&&!r.service;
  if(demo)Object.assign(r,{name:'Пример',service:'Консультация'});
  const {result:x,trace}=await call('simulate',{item:r,rules:steps()});
  put('Trace',[demo?'Пример без сохранения':'Предпросмотр без сохранения','Шаги · '+(trace.join(' → ')||'нет совпадений'),labels[x.status],x.owner,x.draft,...x.tasks,x.reminder&&pretty(x.reminder)].filter(Boolean).join('\n'));el('Trace').hidden=false
 });
 function library(){
  const q=val('SkillFind').toLowerCase();
  const all=[...custom37,...skills37].filter(s=>s.text&&!s.tool&&(s.name+' '+s.category+' '+s.text).toLowerCase().includes(q));
  fill('bzSkill',all.map(s=>[s.id,s.category+' · '+s.name]),val('Skill'));skillInfoBiz()
 }
 function skillInfoBiz(){
  const r=[...custom37,...skills37].find(s=>s.id===val('Skill'));
  put('SkillText',r?.text||'Нет совпадений');el('Use').disabled=!r
 }
 function prepare(q,body){
  if((val('Question')||val('Material'))&&!confirm('Заменить вопрос и материал в помощнике?'))return;
  panel('agent');set('Question',q);set('Material',body);el('Question').focus()
 }
 el('SkillFind').oninput=library;el('Skill').onchange=skillInfoBiz;
 on('Factory',()=>MangoFactory.openPage());on('Index',()=>show('offline'));
 on('Learn',()=>prepare('Сколько стоит курс керамики?','Студия «Север». Курс керамики стоит 750 рублей. Встречи проходят по средам в 17:00. Цена одной чашки — 320 рублей.'));
 on('Use',()=>{
  const s=el('SkillText').textContent;
  check(s.length<=850,'Длинный промпт можно использовать в «Команде ИИ»');
  set('Question',s);el('Question').focus()
 });
 on('SaveSkill',async()=>{
  check(val('Question'),'Заполните вопрос');
  const name=prompt('Название промпта');if(!name)return;
  custom37=await hub('template',{name,text:val('Question')});catalog();set('SkillFind','');library();
  set('Skill',custom37.at(-1).id);skillInfoBiz();message('Сохранено в общей библиотеке профиля')
 });
 on('Find',async()=>{
  const query=val('Question');check(query&&query.length<=180,'Для поиска введите до 180 знаков');
  const box=el('Hits');box.replaceChildren();el('Find').disabled=true;
  try{
   const v=await hub('offline',{request:{action:'search',query}});
   if(locked)return;
   box.append(node('small','Найдено · '+v.results.length+' · пропущено · '+v.skipped));
   const parts=[];
   for(const [i,r] of v.results.slice(0,8).entries()){
    const s='['+(i+1)+'] '+r.title+' · '+(r.snippet||'');
    const d=node('details');d.append(node('summary',r.title),node('p',r.snippet||'Откройте книгу в Автономном центре.'));
    if(r.snippet){
     parts.push(s);d.append(button('В материал',()=>set('Material',(val('Material')+'\n'+s).trim().slice(0,12000))))
    }
    box.append(d)
   }
   if(parts.length)box.append(button('Использовать найденные фрагменты',()=>set('Material',parts.join('\n').slice(0,12000))));
   else box.append(node('p','Проверьте заметки или добавьте документы в Автономный центр.'))
  }finally{if(!locked)el('Find').disabled=false}
 });
 const ruleNames={chat:'Поиск по тексту',doc:'Краткая выжимка'};
 function models(s){
  const key=JSON.stringify(s.models);if(modelKey===key)return;
  const options=[...Object.entries(ruleNames),...s.models.map(m=>['file:'+m.name,m.name])];
  fill('bzModelA',options,val('ModelA')||'chat');fill('bzModelB',options,val('ModelB')||'doc');modelKey=key
 }
 function busy(v){el('AgentStop').hidden=!v;el('Compare').disabled=el('Ask').disabled=v}
 async function ask(compare){
  const query=val('Question'),body=val('Material'),choices=compare?[val('ModelA'),val('ModelB')]:[val('ModelA')];
  check(!job&&query&&query.length<=850,'Задайте вопрос до 850 знаков');
  check(choices.every(c=>c.startsWith('file:'))||body,'Для локальных правил нужен материал.');
  check(!compare||choices[0]!==choices[1],'Выберите разные варианты');
  const agents=choices.map((choice,i)=>({
   role:i?'Вариант Б':'Вариант А',previous:false,
   ...(choice.startsWith('file:')?{model:choice.slice(5),instruction:'Выполни задачу по-русски. Если есть источники, покажи их номера. Не придумывай факты.'}:{model:'',skill:choice})
  }));
  busy(true);
  try{
   const v=await hub('factoryRun',{query,body,team:{name:compare?'Сравнение · Бизнес':'Помощник · Бизнес',agents}});
   job=v.id;chatFor=query;put('Job','Задание в очереди')
  }catch(e){busy(false);throw e}
 }
 function answer(s){
  if(!job)return;
  const j=s.jobs.find(it=>it.id===job);if(!j)return;
  put('Job','Ответы · '+j.status);
  if(['в очереди','в работе'].includes(j.status))return;
  job='';busy(false);
  const turn=node('div'),results=node('div','',j.steps.length>1?'bz-two':'');
  turn.append(node('h3',chatFor),results);
  if(j.error)turn.append(node('p',j.error,'warn'));
  for(const part of j.steps){
   const a=node('article'),body=part.answer;
   a.append(node('small',part.source+' · '+part.seconds+' с'),node('p',body),
    row(button('Продолжить с ответом',()=>{set('Material',body.slice(0,12000));set('Question','');el('Question').focus()}),
    button('В письмо',()=>MangoLocal.draftText(chatFor,body)),button('В рекламу',()=>{set('Pitch',body.slice(0,160));panel('promo')})));
   results.append(a)
  }
  el('Chat').prepend(turn)
 }
 on('Ask',()=>ask(false));on('Compare',()=>ask(true));
 on('AgentStop',()=>job&&hub('cancel',{id:job}));
 on('ClearChat',()=>{el('Chat').replaceChildren();set('Material','');set('Question','');el('Hits').replaceChildren();message('История заданий остаётся в «Команде ИИ».')});
 const summary=r=>{
  const a=r.totals[r.month],b=r.totals[r.prev],change=a.cents-b.cents;
  return [[r.month,'Продажи · '+r.source,'Ежемесячный отчёт'],
   ['Выручка',currency(a.cents),'За '+r.prev+' — '+currency(b.cents)],
   ['Изменение', (change>0?'+':'')+currency(change), b.cents?(100*change/b.cents).toFixed(1)+' % к предыдущему месяцу':'Сравнение в процентах недоступно при нулевой базе'],
   ['Объём',a.count+' операций','Средний чек · '+(a.count?currency(Math.round(a.cents/a.count)):'—')],
   ['Лидеры','Выручка по позициям',r.top.slice(0,5).map(([n,v])=>n+' — '+currency(v)).join('\n')||'Нет продаж за этот месяц']]
 };
 function reportText(){return summary(reportData).map(slide=>slide.join('\n')).join('\n\n')}
 let reportSeq=0;
 function clearReport(){
  reportSeq++;el('Stats').hidden=true;reportData=null
 }
 async function report(fromFile){
  clearReport();
  const tick=reportSeq,d={month:val('Month')};
  let r;
  try{
   if(fromFile){
    const f=el('CSV').files[0];check(f&&f.size<=4000000,'Выберите CSV размером до 4 МБ');
    d.csv=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer())
   }
   if(tick!==reportSeq)return;
   r=await call('report',d)
  }catch(e){if(tick===reportSeq)throw e;return}
  if(tick!==reportSeq||d.month!==val('Month'))return;
  r.source=fromFile?'CSV':'CRM';reportData=r;
  put('ReportTitle',r.source+' · '+r.month);
  const a=r.totals[r.month],b=r.totals[r.prev];
  el('CompareStats').replaceChildren(metric(r.month+' · '+a.count+' шт.',currency(a.cents)),metric(r.prev+' · '+b.count+' шт.',currency(b.cents)),metric('Изменение',currency(a.cents-b.cents)));
  const box=el('Top');box.replaceChildren();
  if(!r.top.length)box.append(node('p','Нет завершённых продаж за выбранный месяц.'));
  for(const [title,v] of r.top){
   const bar=node('progress');bar.max=Math.max(r.top[0][1],1);bar.value=v;
   box.append(info(title,currency(v)),bar)
  }
  el('Stats').hidden=false
 }
 on('Report',()=>report(false));on('Import',()=>report(true));
 el('Month').onchange=el('CSV').onchange=clearReport;
 on('Example',()=>{
  const m=val('Month')||today().slice(0,7),p=new Date(m+'-01T12:00');p.setMonth(p.getMonth()-1);
  return txt('Mango-sales.csv','\ufeffдата;услуга;сумма\n'+today(p)+';Курс;500\n'+m+'-03;Курс;750\n'+m+'-05;Чашка;320')
 });
 on('Slides',()=>window.BusinessCampaign.slides(summary(reportData),reportData.month));
 on('Discuss',()=>prepare('Сравни периоды. Предложи три действия и способ проверить каждое.',reportText()));
 on('MailReport',()=>MangoLocal.draftText('Продажи · '+reportData.month,reportText()));
 function navigate(page){
  if(page!=='business'||locked)return;
  if(!data&&!writing&&state37)guard(load)();
  if(data)reminders()
 }
 function sync(s){
  if(locked)return;
  put('Scope',s.user==='guest'?'Гость · общий профиль на этом ПК':'Mango ID · '+s.user);
  models(s);answer(s);
  if(section37==='business'&&!data&&!writing)navigate('business');
  if(Date.now()-lastDue>30000){
   lastDue=Date.now();
   call('due').then(v=>{
    if(data&&v.rev>data.rev&&!writing){
     if(!dirty&&!flowDirty&&!key&&tab==='calendar')guard(load)();
     else message('Данные изменились в другой вкладке. Обновите список.')
    }else if(data)reminders();
    badge(v.count)
   }).catch(e=>{if(!locked&&section37==='business')message(e.message,true)})
  }
 }
 function lock(){
  locked=true;job='';data=null;key=null;chatFor='';reportData=null;
  window.BusinessCampaign?.stop();$('business').replaceChildren()
 }
 window.addEventListener('beforeunload',e=>{if(!locked&&(dirty||flowDirty)){e.preventDefault();e.returnValue=true}});
 async function receive(body){
  const packet=JSON.parse(body.slice('Mango CRM 37.3\n'.length));
  check(!writing&&!locked,'Дождитесь сохранения карточки');
  const r=await call('previewCard',{item:packet.item,foreign:packet.id});
  check(!r.existing,'Заявка уже есть в списке. Повторно создавать её не требуется.');
  if(!data)await load();
  if(!data||writing||!discard())return;
  clearEditor();panel('crm');list();foreign=packet.id;
  for(const k of fields)set(k,packet.item[k.toLowerCase()]??'');
  dirty=true;show('business');el('Name').focus();
  message('Проверьте данные из письма. Сохранение запустит правила и проверку времени.')
 }
 return {navigate,sync,lock,prepare,receive}
})();
