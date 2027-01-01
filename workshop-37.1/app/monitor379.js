// Local sampling, no service or system changes. Only hourly peaks are persisted, by opt-in.
(()=>{
'use strict';
const {el,btn,box,line}=window.MangoPro379;
const hour=3600000,number=Number.isFinite,now=()=>Math.floor(Date.now()/hour);
const hint=t=>el('p','d-hint',t),pct=x=>number(x)?Math.round(x)+' %':'—';
const ratio=(n,d)=>number(n)&&d>0?100*n/d:null;
function bytes(x){
 if(!number(x)||x<0)return '—';
 const units=['Б','КиБ','МиБ','ГиБ','ТиБ'];let i=0;
 while(x>=1024&&i<units.length-1){x/=1024;i++}
 return x.toLocaleString('ru',{maximumFractionDigits:x<10?1:0})+' '+units[i]
}
const rate=n=>number(n)?bytes(n)+'/с':'—';
const max=(...nums)=>nums.some(number)?Math.max(...nums.filter(number)):null;
function clean(raw){
 if(!Object.keys(raw).length)return {enabled:false,rows:[]};
 if(typeof raw.enabled!=='boolean'||!Array.isArray(raw.rows)||raw.rows.length>720||
    !raw.rows.every(row=>Array.isArray(row)&&row.length===5&&Number.isSafeInteger(row[0])&&row.slice(1).every(n=>n===null||number(n)&&n>=0&&n<=100)))
  throw Error('История повреждена. Запись остановлена.');
 return {enabled:raw.enabled,rows:raw.rows.filter(row=>row[0]>now()-720&&row[0]<=now())}
}
function add(history,values){
 const h=now(),old=history.rows.at(-1),prev=old?.[0]===h?history.rows.pop():[];
 history.rows.push([h,...values.map((n,i)=>max(prev[i+1],number(n)?Math.min(100,Math.max(0,Math.round(n))):null))]);
 history.rows=history.rows.filter(row=>row[0]>h-720&&row[0]<=h).slice(-720)
}
function chart(canvas,values){
 const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
 ctx.clearRect(0,0,w,h);
 const color=getComputedStyle(canvas).color;
 ctx.strokeStyle=color;ctx.lineWidth=3;ctx.lineJoin='round';ctx.lineCap='round';
 const step=w/Math.max(18,values.length-1);
 let prev=false;
 for(let i=0;i<values.length;i++){
  const n=values[i],x=w-3-(values.length-1-i)*(step*.98);
  if(!number(n)){prev=false;continue}
  const y=h-4-Math.min(1,Math.max(0,n/100))*(h-8);
  if(!prev){ctx.beginPath();ctx.moveTo(x-1,y)}
  ctx.lineTo(x,y);ctx.stroke();ctx.beginPath();ctx.moveTo(x,y);prev=true;
  ctx.globalAlpha=.12;ctx.fillStyle=color;ctx.fillRect(x-step/2,y+3,step,h-y);ctx.globalAlpha=1
 }
}
function create({mobile,monitor,notify,indicator,load,persist,save}){
 let live=true,active=false,page='files',slow=false,paused=false,busy=false,job,ui,history,sample,buffer=[],warned=false,pressure=[];
 let writing=false,dirty=false,lastSave=0,writeError='';
 async function flush(force=false){
  if(!history||!dirty||writing||writeError||(!force&&Date.now()-lastSave<60000))return;
  writing=true;dirty=false;
  try{await persist(history);lastSave=Date.now()}
  catch(e){writeError=e.message||'Ошибка записи истории';if(live)notify(writeError,true)}
  finally{writing=false;if(dirty)flush(true);if(live)ui?.controls()}
 }
 load().then(raw=>{
  if(!live)return;
  history=clean(raw);
  if(history.rows.length!==raw.rows?.length&&raw.rows){dirty=true;flush(true)}
  ui?.controls();schedule(true)
 }).catch(e=>{writeError=e.message;if(live){notify(writeError,true);ui?.controls()}});
 function allowed(){return live&&page!=='vault'&&!paused&&!document.hidden&&(active||history?.enabled&&!writeError)}
 function schedule(immediate=false){
  clearTimeout(job);
  if(allowed()&&!busy)job=setTimeout(poll,immediate?0:active?(slow?5000:2000):20000)
 }
 async function poll(){
  if(!allowed()||busy)return;
  busy=true;const detail=active;
  try{
   const d=await monitor('snapshot',{detail});
   if(!allowed()||detail!==active)return;
   if(!d||!Array.isArray(d.processes))throw Error('Нет данных мониторинга.');
   const values=[d.cpu,ratio(d.ramUsed,d.ramTotal),d.gpu,ratio(d.diskUsed,d.diskTotal)];
   sample={...d,values,time:Date.now()};
   indicator(sample);
   buffer.push(values);if(buffer.length>45)buffer.shift();
   if(history?.enabled&&!writeError){add(history,values);dirty=true;flush()}
   const high=values.map((n,i)=>number(n)&&n>=(i===3?95:90));
   pressure=high.map((yes,i)=>yes?(pressure[i]||0)+1:0);
   const hot=['ЦП','память','ГП','занято на диске'].filter((_,i)=>pressure[i]>=3);
   const alert=hot.length?'Высокая нагрузка · '+hot.join(', '):'';
   if(alert&&warned!==alert)notify(alert);
   warned=alert;
   ui?.render(sample,alert)
  }catch(e){if(allowed()){indicator(null);ui?.error(e.message||'Показатели недоступны.')}}
  finally{busy=false;schedule(detail!==active)}
 }
 const visibility=()=>{if(document.hidden){flush(true);pressure=[];buffer=[]}schedule(true)};
 document.addEventListener('visibilitychange',visibility);
 function view(content){
  const shell=box('p379-monitor'),status=el('span','d-hint','Собираю показатели…'),alarm=el('p','p379-alarm');
  const cards=box('p379-meters'),traffic=box('p379-traffic'),nav=line(),pane=box('d-card p379-pane');
  let tab='processes',gone=false,limit=30,search='',order='ram',list,more,detail,switchHistory,clear,historyList,info;
  const pause=btn('pause','Пауза',()=>{
   paused=!paused;pause.textContent=paused?'Продолжить':'Пауза';pause.setAttribute('aria-pressed',String(paused));
   if(paused){flush(true);pressure=[];warned=false;status.textContent='Обновление приостановлено'}
   else status.textContent='Обновляю…';
   schedule(true)
  });
  const views=[['processes','Процессы'],['history','История'],['startup',mobile?'Приложение':'Автозагрузка']];
  for(const [id,name] of views)nav.append(btn(id,name,()=>choose(id)));
  alarm.hidden=true;alarm.setAttribute('role','status');
  const meters=[mobile?'ЦП Mango':'Процессор','Память','Графика',mobile?'Хранилище':'Системный диск'].map(label=>{
   const value=el('strong','','—'),plot=el('canvas'),summary=el('small','','Нет данных');
   plot.width=360;plot.height=76;plot.setAttribute('aria-hidden','true');
   cards.append(box('p379-meter',el('span','',label),value,plot,summary));
   return {value,plot,summary}
  });
  shell.append(box('p379-row p379-head',box('',el('h3','d-title','Монитор ресурсов'),status),pause),alarm,cards,traffic,nav,pane);
  content.append(shell);
  function processes(){
   if(!sample||!list)return;
   const rows=sample.processes.filter(r=>(r.name+' '+r.pid).toLowerCase().includes(search.toLowerCase()))
    .sort((a,b)=>order==='name'?a.name.localeCompare(b.name,'ru'):(b[order]??-1)-(a[order]??-1)||a.pid-b.pid);
   const header=box('p379-process p379-labels',...['Процесс','PID','ЦП','ОЗУ'].map(title=>el('span','',title)));
   const visible=rows.slice(0,limit).map(r=>box('p379-process',el('span','',r.name),el('span','',r.pid),el('span','',pct(r.cpu)),el('span','',bytes(r.ram))));
   list.replaceChildren(header,...visible);
   more.hidden=rows.length<=limit;
   detail.textContent='Показано '+visible.length+' из '+rows.length+(sample.processCount>sample.processes.length?' · Всего в системе '+sample.processCount:'');
   if(!rows.length)list.append(hint(search?'Совпадений нет.':'Нет доступных процессов.'))
  }
  function controls(){
   if(gone||tab!=='history')return;
   const rows=history?.rows||[];
   info.textContent=writeError||(!history?'Загрузка…':history.enabled?'Запись включена · часовых интервалов '+rows.length:'Запись выключена · сохранено интервалов '+rows.length);
   switchHistory.disabled=!history||!!writeError||writing;
   switchHistory.textContent=history?.enabled?'Остановить запись':'Включить запись';
   clear.disabled=!rows.length||writing||!!writeError;
   const show=rows.slice(-limit).reverse().map(([t,...values])=>{
    const label=new Date(t*hour).toLocaleString('ru',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
    return box('p379-hour',el('span','',label),...values.map(n=>el('span','',pct(n))))
   });
   more.hidden=rows.length<=limit;
   historyList.replaceChildren(...(rows.length?[box('p379-hour p379-labels',...['Начало','ЦП','ОЗУ','ГП','Диск'].map(x=>el('span','',x))),...show]:[hint('Здесь появятся максимумы за каждый час наблюдений.')]))
  }
  async function settings(target){
   if(!confirm(target==='tasks'?'Открыть системный диспетчер задач?':mobile?'Открыть настройки приложения?':'Открыть параметры автозагрузки Windows?'))return;
   try{const result=await monitor('settings',{target,approved:true});if(result?.opened===false)throw Error('Системное окно недоступно.')}
   catch(e){if(!gone)notify(e.message,true)}
  }
  function choose(id){
   tab=id;limit=30;list=null;
   for(const b of nav.children)b.setAttribute('aria-pressed',String(b.dataset.pro===id));
   pane.replaceChildren();
   more=btn('more','Показать ещё',()=>{limit+=50;tab==='processes'?processes():controls()});more.hidden=true;
   if(tab==='processes'){
    const q=el('input','d-in'),sort=el('select','d-in');
    q.type='search';q.placeholder='Имя или PID';q.setAttribute('aria-label','Найти процесс');q.value=search;
    sort.setAttribute('aria-label','Сортировка процессов');
    for(const [key,text] of [['ram','По памяти'],['cpu','По ЦП'],['name','По имени']])sort.add(new Option(text,key));
    sort.value=order;sort.onchange=()=>{order=sort.value;processes()};
    q.oninput=()=>{search=q.value.trim();limit=30;processes()};
    detail=hint('');list=box('p379-list');
    pane.append(box('p379-filter',q,sort),detail,list,more);
    if(mobile)pane.append(hint('Android показывает процессы Mango. ОЗУ и хранилище показаны для устройства, ЦП и трафик для приложения.'));
    else pane.append(btn('tasks','Диспетчер задач Windows',()=>settings('tasks')));
    processes()
   }else if(tab==='history'){
    info=hint('');historyList=box('p379-list');
    switchHistory=btn('record','Включить запись',()=>{
     history.enabled=!history.enabled;dirty=true;flush(true);controls();schedule(true)
    });
    clear=btn('clearHistory','Удалить историю',()=>{
     if(!confirm('Удалить часовые показатели этого профиля?'))return;
     history.rows=[];history.enabled=false;dirty=true;flush(true);controls();schedule()
    });
    const exportBtn=btn('report','Сохранить CSV',async()=>{
     if(!history?.rows.length){notify('Пока нет измерений.');return}
     const data=['Начало UTC;ЦП %;ОЗУ %;ГП %;Диск %',...history.rows.map(([h,...r])=>[new Date(h*hour).toISOString(),...r].join(';'))];
     try{const ok=await save('Mango-38.2.1.csv',new Blob(['\ufeff'+data.join('\r\n')],{type:'text/csv'}));if(!gone)notify(ok?'Отчёт сохранён.':'Сохранение отменено.')}
     catch(e){if(!gone)notify(e.message,true)}
    });
    pane.append(el('h3','d-title','Часовые пики за 30 дней'),hint('Только на устройстве, без имён процессов. Наблюдение идёт при открытом рабочем столе. В фоне, на паузе и в сейфе измерений нет.'),info,line(switchHistory,exportBtn,clear),historyList,more);controls()
   }else if(mobile){
    pane.append(el('h3','d-title','Mango Почта'),hint('Управление разрешениями, батареей и фоновой работой доступно в настройках Android. Доступные пункты зависят от устройства.'),btn('settings','Настройки приложения',()=>settings('app')))
   }else{
    const out=box('p379-list',hint('Получаю список…'));
    pane.append(el('h3','d-title','Запуск при входе в Windows'),hint('Показаны записи Run. Команды и пути скрыты. Изменить запуск можно в параметрах Windows.'),line(btn('settings','Управлять в Windows',()=>settings('startup')),btn('retry','Обновить',()=>choose('startup'))),out);
    monitor('startup').then(r=>{
     out.replaceChildren(...r.items.map(i=>box('p379-start',el('strong','',i.name),el('span','',i.source),el('span','',i.enabled==null?'Нет данных':i.enabled?'Включено':'Выключено'))));
     if(!r.items.length)out.append(hint(r.supported===false?'Раздел доступен в Windows.':'Записей Run не найдено.'))
    }).catch(e=>out.replaceChildren(hint(e.message)))
   }
  }
  ui={controls,error(msg){status.textContent=msg+' Повторю автоматически.'},render(d,alert){
   status.textContent=(mobile?'Android':d.platform==='windows'?'Windows':'Система')+' · '+new Date(d.time).toLocaleTimeString('ru')+' · '+(slow?5:2)+' с';
   alarm.hidden=!alert;alarm.textContent=alert;
   const descriptions=[mobile?'Процесс Mango':'Все ядра',bytes(d.ramUsed)+' / '+bytes(d.ramTotal),'Пиковая нагрузка',bytes(d.diskUsed)+' / '+bytes(d.diskTotal)];
   meters.forEach(({value,plot,summary},i)=>{
    const n=d.values[i];value.textContent=pct(n);
    summary.textContent=number(n)?descriptions[i]:'Нет данных';chart(plot,buffer.map(row=>row[i]))
   });
   traffic.replaceChildren(...[[mobile?'Принято Mango':'Получено',d.rxBps],[mobile?'Отправлено Mango':'Отправлено',d.txBps],...mobile?[]:[['Чтение',d.readBps],['Запись',d.writeBps]]].map(([name,v])=>box('',el('span','',name),el('strong','',rate(v)))));
   if(tab==='processes')processes();if(tab==='history'&&history?.enabled)controls()
  }};
  choose(tab);if(sample)ui.render(sample,'');
  if(paused){pause.textContent='Продолжить';status.textContent='Обновление приостановлено'}
  return ()=>{gone=true;ui=null}
 }
 return {view,navigate(next,economy){
  page=next;active=page==='monitor';slow=economy;
  if(!active){flush(true);if(!history?.enabled||paused){indicator(null);pressure=[];warned=false}}
  if(page==='vault'){buffer=[];sample=null;pressure=[];indicator(null)}
  schedule(true)
 },dispose(){live=false;clearTimeout(job);document.removeEventListener('visibilitychange',visibility);flush(true)}}
}
window.MangoMonitor379={create};
})();
