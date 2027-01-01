'use strict';
(()=>{
 const states={new:'Заявка',contact:'Нужен контакт',wait:'Лист ожидания',book:'Запись',done:'Выполнено',cancel:'Отмена'};
 const conditions={all:'Всегда',known:'Есть контакт',missing:'Нет контакта',paid:'Сумма больше нуля'};
 const actions={clarify:'Уточнить контакт',remind:'Напомнить за … мин',owner:'Назначить сотрудника',draft:'Черновик ответа',task:'Задача'};
 const rule=(event,condition,action,value='')=>({event,condition,action,value});
 const defaults=()=>({cards:[],texts:[],rules:[rule('new','missing','clarify'),rule('book','all','remind','60'),rule('done','all','draft','Спасибо за визит! Будем рады обратной связи.')]});
 const now=()=>new Date().toISOString(),local=d=>new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,16);
 const today=()=>local(new Date()).slice(0,10),date=s=>s?s.split('T').join(' · '):'Без даты';
 const money=n=>(n/100).toLocaleString('ru-RU',{maximumFractionDigits:2})+' ₽';
 const ns=()=>selected||'local',data=()=>state.business373?.[ns()]||defaults();
 const due=b=>b.cards.filter(x=>x.status==='book'&&x.reminder&&!x.ack&&x.reminder<=local(new Date()));
 const root=$('bPage'),notice=s=>$('bNotice').textContent=s;
 const keys=v=>/^[0-9a-f]{32}$/.test(v);
 const check=(ok,message='Проверьте формат данных')=>{if(!ok)throw Error(message)};
 const value=(v,max,required=false)=>{
  check(typeof v==='string'&&v.length<=max&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\u202a-\u202e\u2066-\u2069]/.test(v));
  check(!required||v.trim(),'Заполните обязательные поля');return v.trim()
 };
 const validTime=s=>/^20\d\d-\d\d-\d\dT\d\d:\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&local(new Date(s))===s;
 function checkedRule(r){
  check(r&&Object.hasOwn(states,r.event)&&Object.hasOwn(conditions,r.condition)&&Object.hasOwn(actions,r.action),'Проверьте правило');
  const v=value(r.value,r.action==='owner'?70:400,r.action!=='clarify');
  if(r.action==='remind')check(r.event==='book'&&/^\d{1,5}$/.test(v)&&+v<=10080,'Выберите «Запись» и укажите от 0 до 10 080 минут');
  if(r.action==='clarify')check(r.event==='new','Уточнение контакта можно включить для новой заявки');
  return rule(r.event,r.condition,r.action,r.action==='clarify'?'':v)
 }
 function build(item,old,rules){
  check(item&&Object.hasOwn(states,item.status),'Проверьте статус');
  const r={id:old?.id||id(),status:item.status,changed:now(),reminder:'',ack:false,draft:'',tasks:[],completed:''};
  for(const [k,max] of Object.entries({name:100,contact:120,service:120,source:70,owner:70,note:1000}))r[k]=value(item[k]??'',max,k==='name'||k==='service');
  const amt=value(item.amount,12,true).replace(',','.');
  check(/^\d{1,9}(\.\d{1,2})?$/.test(amt),'Введите сумму в рублях, не больше двух знаков после запятой');
  r.cents=Math.round(Number(amt)*100);
  r.duration=item.duration;check(Number.isInteger(r.duration)&&r.duration>=5&&r.duration<=480,'Длительность от 5 до 480 минут');
  r.start=value(item.start||'',16);
  check(!r.start||validTime(r.start),'Проверьте дату и время');
  r.end=r.start?local(new Date(+new Date(r.start)+60000*r.duration)):'';
  if(r.status==='book')check(r.contact&&r.start,'Для записи укажите контакт, дату и время');
  if(r.status==='done')r.completed=old?.completed||today();
  if(old&&old.status===r.status&&old.start===r.start){
   for(const k of ['reminder','ack','tasks','draft'])r[k]=old[k]
  }else{
   for(const t of rules){
    if(t.event!==item.status||!({all:true,known:r.contact,missing:!r.contact,paid:r.cents>0})[t.condition])continue;
    if(t.action==='clarify'){if(!r.contact)r.status='contact'}
    else if(t.action==='remind')r.reminder=local(new Date(Date.parse(r.start)-Number(t.value)*60000));
    else if(t.action==='task')r.tasks.push(t.value);
    else if(t.action==='draft'||t.action==='owner')r[t.action]=t.value
   }
  }
  return r
 }
 function transferable(r){
  const {name,service,contact,source,owner,note,status,start,duration}=r;
  return {name,service,contact,source,owner,note,status,start,duration,amount:(r.cents/100).toFixed(2)}
 }
 function checkSlot(b,r){
  check(r.status!=='book'||!b.cards.some(x=>x.id!==r.id&&x.status==='book'&&x.start<r.end&&r.start<x.end),'Время занято. Выберите свободный интервал или лист ожидания.')
 }
 function guard(fn){return async e=>{
  const button=e?.currentTarget;
  if(button?.tagName==='BUTTON')button.disabled=true;
  notice('');
  try{await fn(e)}catch(err){notice(err.message);$('bNotice').scrollIntoView({block:'nearest'})}
  finally{if(button?.tagName==='BUTTON')button.disabled=false}
 }}
 function node(tag,txt='',cls=''){
  const el=document.createElement(tag);el.className=cls;el.textContent=txt;return el
 }
 const btn=(text,fn,cls='')=>{
  const x=node('button',text,cls);x.type='button';x.onclick=guard(fn);return x
 };
 const row=(...nodes)=>{const el=node('div','','brow');el.append(...nodes);return el};
 const grid=(...nodes)=>{const el=node('div','','bgrid');el.append(...nodes);return el};
 const card=(...nodes)=>{const s=node('section');s.append(...nodes);return s};
 const note=text=>node('div',text,'dim');
 function field(label,key,initial='',type='text',max=120){
  const l=node('label',label);
  const x=node(typeof type==='object'?'select':type==='area'?'textarea':'input');
  if(typeof type==='object')for(const [k,v] of Object.entries(type))x.append(new Option(v,k));
  else if(type==='area')x.rows=5;else x.type=type;
  x.id='mb-'+key;x.value=initial;x.maxLength=max;l.append(x);return l
 }
 const get=k=>$('mb-'+k).value.trim();
 let scope='',tab='clients',dirty=false,editing='',pending='';
 const leave=()=>!dirty||confirm('Забыть несохранённые изменения?');
 async function write(fn,message='Сохранено',dest=tab) {
  const target=ns(),epoch=epoch380,view=root.firstElementChild;
  await update(d=>{
   check(epoch===epoch380&&target===ns(),'Профиль изменился. Повторите сохранение.');
   d.business373=d.business373||{};
   const b=d.business373[target]||defaults();
   fn(b);
   check(b.cards.length<=2000&&b.rules.length<=24&&b.texts.length<=500,'Достигнут предел профиля: 2000 заявок, 24 правила, 500 текстов.');
   d.business373[target]=b
  });
  if(epoch===epoch380&&target===ns()&&view===root.firstElementChild){dirty=false;page(dest);notice(message)}
 }
 function badge(){
  if(!state)return;
  const n=due(data()).length;
  $('dueCount').textContent=n;$('dueCount').hidden=!n;
  const box=$('mb-due');if(!box)return;
  box.replaceChildren();
  for(const r of due(data()))box.append(card(node('strong','Пора напомнить · '+r.name),note(r.service+' · '+date(r.start)),
   row(btn('В письмо',()=>remind(r)),btn('Просмотрено',()=>write(b=>{b.cards.find(c=>c.id===r.id).ack=true},'Напоминание отмечено')))))
 }
 const remind=r=>draft373('Напоминание о записи','Здравствуйте, '+r.name+'! Напоминаем о записи на '+date(r.start)+' — '+r.service+'. Подтвердите удобное время ответным сообщением.');
 const itemButton=r=>{
  const a=btn('',()=>edit(r),'mcard');
  a.append(node('strong',r.name),node('b',r.service+' · '+money(r.cents)),node('small',states[r.status]+(r.start?' · '+date(r.start):'')+(r.tasks.length?' · задач '+r.tasks.length:'')));return a
 };
 function list(){
  const items=node('div'),boxes=node('div');boxes.id='mb-due';
  const draw=()=>{
   const q=get('query').toLowerCase(),stage=get('stage');
   const rows=data().cards.filter(r=>(!stage||r.status===stage)&&[r.name,r.service,r.contact,r.owner,r.source].join(' ').toLowerCase().includes(q));
   items.replaceChildren(note(rows.length?'Найдено · '+rows.length:'Создайте заявку или измените фильтр'),...rows.map(itemButton))
  };
  root.append(boxes,row(btn('＋ Заявка',()=>edit(),'primary'),btn('Новая запись',()=>edit(null,{status:'book'}))),grid(field('Поиск','query','','search'),field('Статус','stage','',{'':'Все',...states})),items);
  $('mb-query').oninput=draw;$('mb-stage').onchange=draw;draw();badge()
 }
 function edit(r=null,initial=null,importId=''){
  if(!leave())return;
  dirty=!!initial;editing=r?.id||'';pending=importId;root.replaceChildren();
  const x=initial||(r?transferable(r):{});
  const pane=card(node('h2',r?'Карточка клиента':'Новая заявка'),note('Поля со звёздочкой обязательны. Время местное.'),
   field('Имя *','name',x.name,'text',100),field('Услуга или товар *','service',x.service),
   field('Контакт','contact',x.contact),
   grid(field('Статус','status',x.status||'new',states),field('Сумма, ₽','amount',x.amount||'0','text',12)),
   field('Дата и время','start',x.start,'datetime-local'),
   grid(field('Минут','duration',x.duration||30,'number'),field('Ответственный','owner',x.owner,'text',70)),
   field('Источник','source',x.source,'text',70),field('Заметка','note',x.note,'area',1000),
   row(btn('Сохранить',save,'primary'),btn('Отмена',()=>page('clients'))));
  pane.oninput=()=>dirty=true;root.append(pane);$('mb-amount').inputMode='decimal';
  if(r){
   const info=card(node('h3','Действия'));
   const clean=fn=>()=>{check(!dirty,'Сначала сохраните изменения');return fn()};
   if(r.reminder)info.append(note('Напомнить · '+date(r.reminder)+(r.ack?' · просмотрено':'')));
   if(r.status==='book')info.append(row(btn('В календарь',clean(()=>calendarFile(r))),btn('Напомнить',clean(()=>remind(r)))));
   if(r.draft)info.append(node('pre',r.draft),btn('Подготовить письмо',clean(()=>draft373('Сообщение',r.draft))));
   r.tasks.forEach((t,i)=>info.append(row(note(t),btn('Готово',clean(()=>write(b=>{b.cards.find(v=>v.id===r.id).tasks.splice(i,1)},'Задача выполнена'))))));
   info.append(row(btn('Передать в Mango',clean(()=>draft373('Mango CRM · '+r.name,'Mango CRM 37.3\n'+JSON.stringify({id:r.id,item:transferable(r)})))),
     btn('Повторить',clean(()=>edit(null,{...transferable(r),status:'new',start:''})))));
   info.append(row(btn('Завершить продажу',clean(()=>{ $('mb-status').value='done';return save() })),btn('Удалить',clean(()=>{if(confirm('Удалить заявку «'+r.name+'»?'))return write(b=>{b.cards=b.cards.filter(c=>c.id!==r.id)},'Заявка удалена','clients')}),'bad')));
   root.append(info)
  }
  root.scrollIntoView({block:'start'})
 }
 function save(){
  const input={duration:Number(get('duration'))};
  for(const k of ['name','service','contact','owner','source','status','start','note','amount'])input[k]=get(k);
  const key=editing,source=pending;
  return write(b=>{
   const old=b.cards.find(x=>x.id===key);check(!key||old,'Заявка уже удалена');
   const r=build(input,old,b.rules);
   if(source){check(!b.cards.some(x=>x.id===source),'Эта заявка уже есть в профиле');r.id=source}
   checkSlot(b,r);
   if(old)b.cards[b.cards.indexOf(old)]=r;else b.cards.unshift(r)
  },'Заявка сохранена','clients')
 }
 window.importCard373=async body=>{
  showArea373('biz');
  await guard(()=>{
   const payload=MangoImport380.readCard(body);check(keys(payload.id));
   const row=build(payload.item,null,[]);
   check(!data().cards.some(c=>c.id===payload.id),'Заявка уже добавлена');
   if(!leave())return;
   dirty=false;page('clients');edit(null,transferable(row),payload.id);
   notice('Проверьте заявку из письма и нажмите «Сохранить».')
  })()
 };
 function calendarFile(r){
  const stamp=s=>s.replace(/[-:]/g,'')+'00';
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Mango//37.3//RU','BEGIN:VEVENT','UID:'+r.id+'@mango.local','DTSTAMP:'+now().replace(/[-:]/g,'').slice(0,15)+'Z','DTSTART:'+stamp(r.start),'DTEND:'+stamp(r.end),'SUMMARY:Запись Mango','CLASS:PRIVATE'];
  if(r.reminder)lines.push('BEGIN:VALARM','TRIGGER:-PT'+Math.round((Date.parse(r.start)-Date.parse(r.reminder))/60000)+'M','ACTION:DISPLAY','DESCRIPTION:Запись Mango','END:VALARM');
  return mangoSaveFile('Mango-'+r.id.slice(0,8)+'.ics',[...lines,'END:VEVENT','END:VCALENDAR',''].join('\r\n'),'text/calendar')
 }
 function schedule(){
  const box=node('div'),alarms=node('div');alarms.id='mb-due';
  function refresh(){
   const day=get('day'),all=data().cards;
   const rows=all.filter(r=>r.status==='book'&&r.start.startsWith(day)).sort((a,b)=>a.start.localeCompare(b.start));
   const waiting=all.filter(r=>r.status==='wait');
   box.replaceChildren(note(rows.length?'Записей · '+rows.length:'На эту дату записей нет'),...rows.map(itemButton),node('h3','Лист ожидания · '+waiting.length),...waiting.map(itemButton))
  }
  root.append(alarms,card(field('Расписание','day',today(),'date'),btn('Новая запись',()=>edit(null,{status:'book',start:get('day')+'T10:00'}),'primary'),note('Напоминания отображаются при открытом приложении. Для системного уведомления добавьте запись в календарь через ICS.')),box);
  $('mb-day').onchange=refresh;refresh();badge()
 }
 function sales(){
  const box=node('div');
  function draw(){
   const m=get('month');check(/^20\d\d-\d\d$/.test(m),'Выберите месяц');
   const prev=local(new Date(+m.slice(0,4),+m.slice(5)-2,1)).slice(0,7);
   const rows=p=>data().cards.filter(x=>x.status==='done'&&x.completed.startsWith(p));
   const sum=p=>rows(p).reduce((a,b)=>a+b.cents,0),selected=rows(m),group=new Map();
   for(const r of selected)group.set(r.service,(group.get(r.service)||0)+r.cents);
   const top=Array.from(group).sort((a,b)=>b[1]-a[1]).map(([s,n])=>s+' · '+money(n));
   const report=['Продажи · '+m,money(sum(m)),selected.length+' продаж','За '+prev+' · '+money(sum(prev)),...top].join('\n');
   const hero=node('div','Выручка · '+m,'bmetric');hero.append(node('strong',money(sum(m))),node('div','Продаж · '+selected.length+'   /   '+prev+' · '+money(sum(prev))));
   const csv=()=>mangoSaveFile('Mango-'+m+'.csv','\uFEFFдата,услуга,сумма\r\n'+selected.map(r=>r.completed+',"'+r.service.replace(/^[=+@-]/,"'$&").replace(/"/g,'""')+'",'+(r.cents/100).toFixed(2)).join('\r\n'),'text/csv');
   box.replaceChildren(hero,...top.map(t=>note(t)),row(btn('Скачать CSV',csv),btn('В письмо',()=>draft373('Продажи · '+m,report))),...selected.map(itemButton))
  }
  root.append(card(node('h2','Продажи'),note('Учитываются выполненные заявки по дате завершения.'),field('Отчёт за месяц','month',today().slice(0,7),'month'),btn('＋ Продажа',()=>edit(null,{status:'done'}),'primary')),box);
  $('mb-month').onchange=guard(draw);draw()
 }
 function rules(){
  const updateRule=(r,i=-1)=>write(b=>{
   const checked=checkedRule(r);
   check(!b.rules.some((v,j)=>i!==j&&JSON.stringify(v)===JSON.stringify(checked)),'Правило уже есть');
   if(i<0)b.rules.push(checked);else b.rules[i]=checked
  },'Правило сохранено');
  const form=(r=rule('book','all','remind','60'),i=-1)=>{
   const x=card(node('h3',i<0?'Добавить правило':'Изменить правило'),field('При переходе в статус','event',r.event,states),field('Условие','condition',r.condition,conditions),field('Действие','action',r.action,actions),field('Минуты, имя или текст','value',r.value,'area',400),
    row(btn('Сохранить правило',()=>updateRule(rule(get('event'),get('condition'),get('action'),get('value')),i),'primary'),btn('Отмена',()=>page('rules'))));
   root.replaceChildren(x);x.oninput=()=>dirty=true;root.scrollIntoView({block:'start'})
  };
  root.append(card(node('h2','Автоматизация'),note('Правила срабатывают при создании заявки, изменении статуса или времени. Письма отправляете вы. При совпадении нескольких назначений действует последнее.'),btn('＋ Правило',()=>form(),'primary'),
   row(btn('После оплаты · задача',()=>updateRule(rule('done','paid','task','Выдать чек клиенту'))),btn('Подтверждение записи',()=>updateRule(rule('book','known','draft','Подтвердите, пожалуйста, запись ответным сообщением.'))))));
  data().rules.forEach((r,i)=>root.append(card(node('h3',states[r.event]+' · '+conditions[r.condition]),note(actions[r.action]+' '+r.value),row(btn('Изменить',()=>form(r,i)),btn('Убрать',()=>{if(confirm('Убрать правило из новых сценариев?'))return write(b=>b.rules.splice(i,1),'Правило удалено')},'bad')))))
 }
 function editor(t){
  const form=card(node('h2','Редактор'),field('Название','title',t?.title,'text',150),field('Текст','body',t?.body,'area',12000));
  const body=()=>get('body'),title=()=>get('title'),items=node('div');
  let old=null;
  const stats=()=>{items.textContent='Слов · '+(body().match(/\S+/g)||[]).length+'   /   знаков · '+body().length};
  const rewrite=(fn)=>{
   const x=$('mb-body');old=x.value;x.value=fn(old);dirty=true;stats()
  };
  const clean=s=>s.replace(/[ \t]+/g,' ').replace(/ *(\n+) */g,'$1').replace(/\n{3,}/g,'\n\n').trim();
  const concise=s=>clean(s).replace(/(^|[.!?]\s+)(важно отметить, что |стоит отметить, что |следует отметить, что )([а-яё])/giu,(_,p,f,c)=>p+c.toUpperCase())
   .replace(/на данный момент/giu,'сейчас').replace(/в целях осуществления/giu,'для').replace(/в связи с тем, что/giu,'потому что').replace(/осуществить оплату/giu,'оплатить').replace(/in order to/gi,'to').replace(/at this point in time/gi,'now');
  form.oninput=()=>{dirty=true;stats()};
  form.append(items,row(btn('Пробелы',()=>rewrite(clean)),btn('Упростить',()=>rewrite(concise)),btn('Отменить правку',()=>{check(old!==null,'Нет предыдущей правки');const v=old;rewrite(()=>v)})));
  form.append(row(btn('Сохранить текст',()=>{
   const entry={id:t?.id||id(),title:value(title(),150,true),body:value(body(),12000,true)};
   return write(b=>{b.texts=[entry,...b.texts.filter(x=>x.id!==entry.id)]},'Текст сохранён')
  },'primary'),btn('В письмо',()=>draft373(title(),body())),btn('Скачать TXT',()=>mangoSaveFile('Mango-текст.txt',body()))));
  if(t)form.append(row(btn('Новый текст',()=>page('editor')),btn('Удалить',()=>{if(confirm('Удалить документ?'))return write(b=>{b.texts=b.texts.filter(x=>x.id!==t.id)},'Текст удалён')},'bad')));
  root.append(form);stats();
  for(const saved of data().texts)root.append(btn(saved.title,()=>{if(leave()){dirty=false;root.replaceChildren();editor(saved);root.scrollIntoView({block:'start'})}},'mcard'))
 }
 function restored(r){
  check(r&&keys(r.id)&&typeof r.ack==='boolean'&&Number.isSafeInteger(r.cents)&&r.cents>=0);
  const row=build(transferable(r),null,[]);row.id=r.id;
  check(row.cents===r.cents&&row.status===r.status&&row.end===r.end);
  if(r.reminder)check(r.status==='book'&&validTime(r.reminder)&&r.reminder<=r.start);
  if(r.status==='done')check(validTime(r.completed+'T12:00'));
  check(Array.isArray(r.tasks)&&r.tasks.length<=24&&typeof r.changed==='string'&&new Date(r.changed).toISOString()===r.changed);
  return {...row,ack:r.ack,reminder:r.reminder||'',draft:value(r.draft,400),tasks:r.tasks.map(t=>value(t,400,true)),changed:r.changed,completed:r.completed||''}
 }
 function flows(){
  const target=ns();
  window.MangoFlows373.mount({root,data,node,note,btn,row,card,field,get,notice,guard,leave,
   changed:v=>{dirty=v},
   persist:fn=>update(d=>{
    check(target===ns(),'Выбран другой профиль');
    d.business373=d.business373||{};
    const b=d.business373[target]||defaults();fn(b);d.business373[target]=b
   })
  })
 }
 function backup(){
  const file=node('input');file.type='file';file.accept='.json,application/json';file.setAttribute('aria-label','Резервная копия JSON');
  const names={cards:'заявок',texts:'текстов',rules:'правил'};
  const counts=b=>Object.entries(names).map(([k,n])=>n+' · '+b[k].length).concat('шаблонов · '+(b.flows?.length||0),'запусков · '+(b.runs?.length||0)).join(', ');
  const save=()=>mangoSaveFile('Mango-Business-'+today()+'.json',JSON.stringify({format:'Mango.Business.373',created:now(),data:data()}),'application/json');
  const restore=async()=>{
   const source=file.files[0],target=ns(),epoch=epoch380;check(source,'Выберите файл JSON');check(source.size<=10*1024**2,'Файл больше 10 МиБ');
   const doc=await MangoImport380.readJSON(source,10*1024**2);check(epoch===epoch380&&target===ns()&&file.isConnected&&file.files[0]===source,'Профиль или выбранный файл изменился. Выберите копию заново.');
   check(doc?.format==='Mango.Business.373'&&doc.data,'Выберите копию «Бизнес» 37.3');
   const b=doc.data;for(const k in names)check(Array.isArray(b[k]));
   check(b.cards.length<=2000&&b.texts.length<=500&&b.rules.length<=24);
   const cards=b.cards.map(restored),rules=b.rules.map(checkedRule),texts=b.texts.map(x=>{
    check(keys(x.id));return {id:x.id,title:value(x.title,150,true),body:value(x.body,12000,true)}
   });
   const extra=window.MangoFlows373.validatedBackup(b);
   const merge=current=>{
    for(const [key,entries] of Object.entries({cards,texts,...extra})){
     current[key]=current[key]||[];
     for(const item of entries){
      const old=current[key].find(v=>v.id===item.id);
      if(old){
       check(Object.keys(item).every(k=>JSON.stringify(item[k])===JSON.stringify(old[k])),'Найдены разные версии записи. Изменения не применены.');
      }else{if(key==='cards')checkSlot(current,item);current[key].push(item)}
     }
    }
    check(current.cards.length<=2000&&current.texts.length<=500,'Недостаточно места для объединения заявок или текстов');
    check(current.flows.length<=30&&current.runs.length<=12,'Недостаточно места для объединения шаблонов или истории');
    if(!state.business373?.[target])current.rules=rules;
    else for(const r of rules)if(!current.rules.some(x=>JSON.stringify(x)===JSON.stringify(r)))current.rules.push(r)
    check(current.rules.length<=24,'Недостаточно места для объединения правил');
   };
   merge(JSON.parse(JSON.stringify(data())));
   if(confirm('Добавить данные из файла в текущий профиль? '+counts(b)+'. Существующие записи сохранятся. Правила будут применяться к новым изменениям.'))await write(merge,'Копия восстановлена')
  };
  root.append(card(node('h2','Резервная копия'),note(counts(data())),node('p','Копия содержит заявки, продажи, правила, тексты, шаблоны и историю сценариев только выбранного профиля. JSON не зашифрован и содержит контакты. Храните его в надёжном месте.'),btn('Сохранить копию',save,'primary')),card(node('h3','Восстановление'),note('Совпадения пропускаются. Конфликт записей или времени отменяет весь импорт. Почта и другие профили сохраняются.'),file,btn('Восстановить',restore)))
 }
 function page(name){
  if(!leave())return;
  tab=name;editing=pending='';dirty=false;notice('');root.replaceChildren();
  for(const button of document.querySelectorAll('[data-btab]'))button.setAttribute('aria-pressed',String(button.dataset.btab===tab));
  ({clients:list,calendar:schedule,sales,rules,editor,backup,flows})[name]()
 }
 for(const button of document.querySelectorAll('[data-btab]'))button.onclick=guard(()=>page(button.dataset.btab));
 window.businessPending373=()=>dirty;
 window.mobileBusinessRefresh=key=>{
  if(scope!==key){
   scope=key;dirty=false;root.replaceChildren();tab='clients'
  }
  if(currentArea==='biz'&&!root.childElementCount)page(tab);
  badge()
 };
 $('pc').addEventListener('change',e=>{
  if(dirty&&!leave()){e.stopImmediatePropagation();$('pc').value=selected}
 },true);
 setInterval(()=>{if(!document.hidden)badge()},30000);
})();
