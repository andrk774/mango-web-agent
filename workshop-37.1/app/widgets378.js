// One instance per open desktop. All persistence belongs to the caller's profile.
(function(){
'use strict';
const labels={clock:'Часы',calendar:'Календарь',focus:'Фокус',notes:'Заметка',guard:'Базы защиты',weather:'Погода'};
const minutes=[5,10,15,25,45,60,90];
const pad=n=>String(n).padStart(2,'0');
const ymd=date=>[String(date.getFullYear()).padStart(4,'0'),pad(date.getMonth()+1),pad(date.getDate())].join('-');
const today=()=>ymd(new Date());
const atNoon=day=>new Date(day+'T12:00');
const validDay=day=>typeof day==='string'&&/^\d{4}-\d\d-\d\d$/.test(day)&&ymd(atNoon(day))===day;
const dateText=(day,options={day:'numeric',month:'long',year:'numeric'})=>atNoon(day).toLocaleDateString('ru',options);
const fullTimer=m=>({minutes:m,running:false,left:m*60000,end:0});
const text=(str,max)=>typeof str==='string'&&str.length<=max;

function readState(data){
 const base={v:1,shown:['clock','focus','notes','guard'],timer:fullTimer(25),note:'',events:[],weather:null};
 if(data==null||(!Array.isArray(data)&&typeof data==='object'&&!Object.keys(data).length))return base;
 const {v,shown,timer:t,note,events,weather:w}=data;
 if(v!==1||!Array.isArray(shown)||shown.some(id=>!Object.prototype.hasOwnProperty.call(labels,id))||
    !t||!minutes.includes(t.minutes)||typeof t.running!=='boolean'||
    !Number.isSafeInteger(t.left)||t.left<0||t.left>t.minutes*60000||
    !Number.isSafeInteger(t.end)||t.end<0||!text(note,2000)||
    !Array.isArray(events)||events.length>64||events.some(e=>!e||!validDay(e.day)||
      !text(e.title,100)||!(e.time===''||/^([01]\d|2[0-3]):[0-5]\d$/.test(e.time))||
      typeof e.fired!=='boolean'||typeof e.done!=='boolean')||
    w!==null&&(!w||!validDay(w.day)||!text(w.place,60)||!text(w.summary,140))){
  throw Error('Неверный формат виджетов.');
 }
 // Never mutate the object returned from storage in place.
 return JSON.parse(JSON.stringify({v,shown,timer:t,note,events,weather:w}));
}

function el(tag,cls='',content){
 const n=document.createElement(tag);
 if(cls)n.className='w378-'+cls;
 if(content!==undefined)n.textContent=content;
 return n;
}
function box(cls,...children){const n=el('div',cls);n.append(...children);return n}
function button(title,key,fn,cls=''){
 const b=el('button',cls,title);
 b.type='button';b.dataset.w=key;b.onclick=fn;
 return b;
}
function field(type,label,key,max){
 const input=el(type==='textarea'?'textarea':'input');
 if(type!=='textarea')input.type=type;
 input.dataset.w=key;input.setAttribute('aria-label',label);input.placeholder=label;
 if(max)input.maxLength=max;
 return input;
}
function removal(label,key,onRemove){
 const b=button(label,key,()=>{
  if(b.dataset.sure==='yes')return onRemove();
  b.dataset.sure='yes';b.textContent='Подтвердить';
  b.onblur=()=>{b.dataset.sure='no';b.textContent=label};
 },'link');
 return b;
}
const hint=str=>el('div','hint',str);
const title=str=>el('strong','title',str);

function mount(root,{load,save,notify,openGuard,focusChange}){
 const panel=box('panel');
 panel.classList.add('w378');
 panel.setAttribute('aria-label','Виджеты рабочего стола');
 root.replaceChildren(panel);
 let state,disposed=false,scheduled,saving=false,dirty=false,failed=false,loading=false;
 let timerId,tickClock,tickFocus,tickCalendar,tickGuard;
 const live=()=>!disposed&&panel.parentNode===root;
 const message=(s,error=false)=>{if(live())notify(s,error)};
 const status=hint('Загружаю виджеты…');
 status.setAttribute('role','status');
 const retry=button('Повторить запись','retry',()=>flush());
 const failure=box('failure',hint('Изменения не сохранены. Проверьте доступное место.'),retry);
 failure.hidden=true;
 panel.append(status);

 // Serialize writes, coalescing quick edits. Later edits must not be replaced by a slower save.
 function changed(later=false){
  if(!live())return;
  dirty=true;clearTimeout(scheduled);
  status.textContent='Сохраняю…';
  if(later)scheduled=setTimeout(flush,350);
  else flush();
 }
 async function flush(){
  if(!dirty||saving)return;
  dirty=false;saving=true;
  try{
   await save(JSON.parse(JSON.stringify(state)));
   failed=false;
   if(live()){failure.hidden=true;status.textContent=''}
  }catch{
   dirty=true;failed=true;
   if(live()){failure.hidden=false;status.textContent=''}
  }finally{
   saving=false;
   if(dirty&&!failed)flush();
  }
 }
 const visible=id=>state.shown.includes(id);
 const controls=box('options');
 const cards={},switches={};
 const settings=button('Настроить','settings',()=>{
  controls.hidden=!controls.hidden;
  settings.setAttribute('aria-expanded',String(!controls.hidden));
 },'link');
 settings.setAttribute('aria-expanded','false');
 controls.hidden=true;
 const empty=hint('Добавьте нужные виджеты в настройках.');
 function show(id,enabled){
  if(enabled!==visible(id)){
   state.shown=enabled?[...state.shown,id]:state.shown.filter(k=>k!==id);
   changed();
  }
  switches[id].checked=enabled;cards[id].hidden=!enabled;
  empty.hidden=!!state.shown.length;
  if(id==='guard'&&enabled)refreshGuard();
  tick();
 }

 function clock(){
  const time=el('div','time'),date=el('div','date');
  const landscape=el('div','landscape');
  landscape.setAttribute('aria-hidden','true');
  landscape.innerHTML='<svg viewBox="0 0 300 118" preserveAspectRatio="none"><circle cx="238" cy="36" r="21" fill="#ffcb72"/><path fill="#ecffdf" fill-opacity=".17" d="M85 118L180 66Q200 53 217 68L249 94L300 61V118Z"/><path fill="#082e34" fill-opacity=".4" d="M94 118Q161 103 197 79T248 75L300 42V118Z"/><path fill="#92deba" fill-opacity=".33" d="M160 118Q198 109 231 89T300 76V118Z"/></svg>';
  const n=box('clock',landscape,time,date);
  let shown='';
  tickClock=now=>{
   const h=now.getHours(),key=ymd(now)+h+':'+now.getMinutes();
   if(key===shown)return;
   shown=key;time.textContent=pad(h)+':'+pad(now.getMinutes());
   date.textContent=dateText(ymd(now),{weekday:'long',day:'numeric',month:'long'});
   n.classList.toggle('w378-night',h<6||h>=20);
  };
  return n;
 }

 function focus(){
  const select=el('select'),display=el('div','counter');
  select.setAttribute('aria-label','Длительность фокуса');select.dataset.w='duration';
  for(const m of minutes)select.add(new Option(m+' мин',String(m)));
  select.value=String(state.timer.minutes);
  const progress=el('progress');progress.setAttribute('aria-label','Прошло времени');
  const start=button('Начать','start',()=>{
   const t=state.timer,now=Date.now();
   if(t.running){
    t.left=Math.max(0,t.end-now);t.running=false;t.end=0;
   }else{
    if(!t.left)t.left=t.minutes*60000;
    t.end=now+t.left;t.running=true;
   }
   changed();tick();
  },'primary');
  function reset(){state.timer=fullTimer(+select.value);changed();tick()}
  select.onchange=reset;
  const restart=button('Сбросить','reset',reset);
  const done=hint('Готово. Пора отдохнуть.');
  done.setAttribute('role','status');
  tickFocus=now=>{
   const t=state.timer,duration=t.minutes*60000;
   const left=t.running?Math.max(0,Math.min(duration,t.end-now.getTime())):t.left;
   if(!left&&t.running){
    t.running=false;t.end=0;t.left=0;changed();
    if(visible('focus'))message('Время фокусировки закончилось.');
   }
   focusChange?.(t.running?t.end:0,left);
   const seconds=Math.ceil(left/1000);
   display.textContent=pad(Math.floor(seconds/60))+':'+pad(seconds%60);
   progress.max=duration;progress.value=duration-left;
   select.disabled=t.running;
   start.textContent=t.running?'Пауза':!left?'Повторить':left===duration?'Начать':'Продолжить';
   restart.disabled=!t.running&&left===duration;
   done.hidden=left!==0;
  };
  return box('card',box('head',title('Фокус'),select),display,progress,
   box('row',start,restart),done);
 }

 function note(){
  const input=field('textarea','Быстрая заметка','note',2000);
  input.rows=4;input.value=state.note;
  const counter=hint(input.value.length+' / 2000');
  input.oninput=()=>{state.note=input.value;counter.textContent=input.value.length+' / 2000';changed(true)};
  input.onblur=()=>flush();
  return box('card',box('head',title('Заметка'),counter),input,hint('Сохраняется в этом профиле.'));
 }

 function calendar(){
  let day=today(),drawnDay='';
  const caption=title(''),summary=hint('');
  const now=button('Сегодня','today',()=>choose(today()),'link');
  const grid=box('month');
  const entries=box('entries');
  const name=field('text','Событие или заметка','event',100);
  const time=field('time','Время напоминания','time');
  const upcoming=box('entries');
  function choose(value){
   if(!validDay(value))return;
   day=value;paint();
  }
  function advance(num){
   const d=atNoon(day);d.setDate(1);d.setMonth(d.getMonth()+num);
   choose(ymd(d));
  }
  function arrow(num,label){
   const b=button(num>0?'›':'‹',num>0?'next':'previous',()=>advance(num),'arrow');
   b.setAttribute('aria-label',label);return b;
  }
  function paint(){
   drawnDay=today();
   caption.textContent=dateText(day,{month:'long',year:'numeric'});
   summary.textContent=dateText(day,{weekday:'long',month:'long',day:'numeric'});
   grid.replaceChildren(...'пн вт ср чт пт сб вс'.split(' ').map(s=>el('span','weekday',s)));
   const d=atNoon(day);
   d.setDate(1);
   const offset=(d.getDay()+6)%7;
   const month=d.getMonth();
   while(d.getMonth()===month){
    const value=ymd(d);
    const b=button(d.getDate(),value,()=>choose(value),'day');
    if(d.getDate()===1)b.style.gridColumnStart=String(1+offset);
    const marked=state.events.some(e=>e.day===value&&!e.done);
    b.classList.toggle('w378-marked',marked);
    b.setAttribute('aria-pressed',String(value===day));
    b.setAttribute('aria-label',dateText(value)+(marked?', есть записи':''));
    if(value===drawnDay)b.setAttribute('aria-current','date');
    grid.append(b);d.setDate(d.getDate()+1);
   }
   const sorted=[...state.events].sort((a,b)=>(a.day+a.time).localeCompare(b.day+b.time));
   entries.replaceChildren();upcoming.replaceChildren();
   for(const item of sorted.filter(e=>e.day===day)){
    const label=el('label','event');
    const check=el('input');check.type='checkbox';check.checked=item.done;
    check.onchange=()=>{item.done=check.checked;changed();paint()};
    const remove=removal('Удалить','delete',()=>{
     state.events=state.events.filter(e=>e!==item);changed();paint();
    });
    label.append(check,el('span','',[(item.fired&&!item.done?'Напоминание':''),item.time,item.title].filter(Boolean).join(' · ')));
    entries.append(box('entry',label,remove));
   }
   if(!entries.children.length)entries.append(hint('Записей нет.'));
   const others=sorted.filter(e=>e.day!==day&&!e.done&&(e.day>=drawnDay||e.fired));
   if(others.length){
    upcoming.append(hint('Другие даты'));
    for(const item of others.slice(0,4)){
     const b=button([dateText(item.day,{month:'short',day:'numeric'}),item.time,item.title].filter(Boolean).join(' · '),'upcoming',()=>choose(item.day),'link');
     upcoming.append(b);
    }
   }
  }
  const add=button('Добавить','add',()=>{
   const content=name.value.trim();
   if(!content){name.focus();return message('Введите событие или заметку.',true)}
   if(state.events.length>=64)return message('В календаре уже 64 записи. Удалите ненужные.',true);
   const t=time.value;
   const when=new Date(day+'T'+t);
   if(!time.validity.valid||(t&&(!/^\d\d:\d\d$/.test(t)||ymd(when)!==day||
       pad(when.getHours())+':'+pad(when.getMinutes())!==t)))return message('Проверьте время напоминания.',true);
   if(t&&when.getTime()+60000<=Date.now())return message('Выберите будущее время или оставьте поле пустым.',true);
   state.events.push({day,time:t,title:content,done:false,fired:false});
   name.value='';time.value='';changed();paint();tick();
  },'primary');
  name.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();add.click()}};
  tickCalendar=now=>{
   if(!visible('calendar'))return;
   const due=state.events.filter(e=>e.time&&!e.done&&!e.fired&&new Date(e.day+'T'+e.time)<=now);
   if(due.length){
    for(const e of due)e.fired=true;
    changed();paint();
    message(due.length===1?'Напоминание · '+due[0].title:'Напоминания · '+due.length);
   }else if(drawnDay!==ymd(now)){
    if(day===drawnDay&&!name.value&&!time.value)day=ymd(now);
    paint();
   }
  };
  paint();
  return box('card',box('head',title('Календарь'),now),
   box('head',arrow(-1,'Предыдущий месяц'),caption,arrow(1,'Следующий месяц')),grid,summary,entries,
   name,box('row',time,add),hint('Укажите время для напоминания. Оно появится в открытом виджете.'),upcoming);
 }

 function weather(){
  const place=field('text','Место','place',60),day=field('date','Дата прогноза','day');
  const summary=field('text','Погода и температура','summary',140);
  const preview=box('entries');
  const edit=button('Изменить','editWeather',()=>paint(true),'link');
  const store=button('Сохранить','saveWeather',()=>{
   if(!place.value.trim()||!summary.value.trim()||!validDay(day.value))
    return message('Укажите место, дату и погоду.',true);
   state.weather={day:day.value,place:place.value.trim(),summary:summary.value.trim()};
   changed();paint(false);
  },'primary');
  const cancel=button('Отмена','cancelWeather',()=>paint(false));
  const form=box('entries',place,day,summary,box('row',store,cancel));
  function paint(editing){
   const w=state.weather;
   form.hidden=!!w&&!editing;edit.hidden=!form.hidden;preview.hidden=!form.hidden;cancel.hidden=!w;
   place.value=w?.place||'';day.value=w?.day||today();summary.value=w?.summary||'';
   if(w)preview.replaceChildren(title(w.place),el('span','',w.summary),hint(dateText(w.day)),
    removal('Удалить запись','clearWeather',()=>{state.weather=null;changed();paint(false)}));
  }
  paint(false);
  return box('card',box('head',title('Погода'),edit),preview,form,hint('Ручная запись без загрузки из сети.'));
 }

 let refreshGuard;
 function guard(){
  const grade=el('div','grade'),date=hint('');
  const open=button('Открыть защиту','openGuard',async()=>{
   if(refresh.disabled)return;
   try{await openGuard()}catch{message('Не удалось открыть защиту.',true)}
  });
  const refresh=button('Сверить статус','checkGuard',()=>refreshGuard(),'link');
  refresh.setAttribute('aria-label','Перечитать сведения о базах');
  let current;
  function display(){
   const s=current;
   grade.classList.remove('w378-yellow');
   if(!s?.ready){
    grade.textContent='Статус недоступен';grade.classList.add('w378-yellow');
    date.textContent=s?.reason||'Проверьте установку ClamAV.';return;
   }
   const at=Number(s.dailyAt)*1000;
   if(!Number.isFinite(at)||at<=0||at>Date.now()){
    grade.textContent='Возраст базы неизвестен';grade.classList.add('w378-yellow');
    date.textContent=s.reason||'Нет данных о daily.';return;
   }
   const days=Math.floor((Date.now()-at)/86400000);
   grade.textContent='База daily · '+(days?days+' дн.':'меньше суток');
   const stale=s.stale||Date.now()-at>7*86400000;
   grade.classList.toggle('w378-yellow',!!stale);
   date.textContent=new Date(at).toLocaleDateString('ru',{timeZone:'UTC'})+
    (s.full?' · Полный набор':' · Базовый набор')+(stale?' · Обновите базу':'');
  }
  tickGuard=()=>{if(current)display()};
  refreshGuard=async()=>{
   if(refresh.disabled||!live())return;
   current=null;refresh.disabled=open.disabled=true;
   grade.textContent='Проверяю базы…';date.textContent='';
   try{current=await window.MangoAV377.status()}catch{}
   if(!live())return;
   refresh.disabled=open.disabled=false;display();
  };
  return box('card',box('head',title('ClamAV'),refresh),grade,date,open);
 }

 function tick(){
  clearTimeout(timerId);
  if(!live()||!state||document.hidden)return;
  const now=new Date();
  if(visible('clock'))tickClock(now);
  tickCalendar(now);
  if(visible('focus')||state.timer.running)tickFocus(now);
  if(visible('guard'))tickGuard();
  const step=state.timer.running&&visible('focus')?1000:60000;
  const delay=step-Date.now()%step;
  timerId=setTimeout(tick,Math.max(50,Math.min(delay,state.timer.running?state.timer.end-Date.now():delay)));
 }

 function visibility(){
  if(document.hidden){if(!failed)flush()}
  tick();
 }
 async function init(){
  if(loading)return;
  loading=true;
  try{
   const data=await load();
   if(!live())return;
   state=readState(data);
  }catch{
   loading=false;
   if(live())panel.replaceChildren(hint('Не удалось загрузить виджеты.'),button('Повторить','reload',init));
   return;
  }
  const bar=box('head',title('Виджеты'),status,settings);
  status.textContent='';panel.replaceChildren(bar,controls,failure,empty);
  const make={clock,calendar,focus,notes:note,guard,weather};
  for(const [id,name] of Object.entries(labels)){
   const label=el('label','switch');
   const choice=el('input');choice.type='checkbox';choice.checked=visible(id);choice.dataset.w='show-'+id;
   choice.onchange=()=>show(id,choice.checked);
   label.append(choice,el('span','',name));controls.append(label);switches[id]=choice;
   cards[id]=make[id]();cards[id].dataset.widget=id;cards[id].hidden=!visible(id);
   panel.append(cards[id]);
  }
  empty.hidden=!!state.shown.length;
  if(visible('guard'))refreshGuard();
  document.addEventListener('visibilitychange',visibility);
  tick();
 }
 init();
 return ()=>{
  disposed=true;
  clearTimeout(timerId);clearTimeout(scheduled);
  document.removeEventListener('visibilitychange',visibility);
  if(!failed)flush();
  panel.remove();
 };
}

window.MangoWidgets378=Object.freeze({mount});
})();
