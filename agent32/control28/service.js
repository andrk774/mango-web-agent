'use strict';
const $=id=>document.getElementById(id),show=(id,on=true)=>$(id).hidden=!on;
const tag=(name,s,cls='')=>{let e=document.createElement(name);e.textContent=s;e.className=cls;return e};
const button=(s,fn)=>{const e=tag('button',s);e.onclick=fn;return e};
const message=(id,s)=>{$(id).textContent=s;show(id,!!s)};
const error=e=>message('notice',e?.message||'');
function bind(id,fn){
 $(id).onclick=async()=>{
  $(id).disabled=true;error();
  try{await fn()}catch(e){error(e);$('notice').scrollIntoView({block:'nearest'})}
  finally{$(id).disabled=false}
 };
}
function download(name,data){
 const a=document.createElement('a');a.download=name;
 a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)
}
async function read(file,max=65536){
 if(!file||file.size>max)throw Error('Проверьте размер и формат файла.');
 try{return JSON.parse(await file.text())}catch{throw Error('Нужен корректный JSON.')}
}
async function call(args,exit=false){
 const r=await fetch('command',{method:'POST',cache:'no-store',keepalive:exit,headers:{'X-Mango':'1','Content-Type':'application/json'},
   body:JSON.stringify(args),signal:exit?undefined:AbortSignal.timeout(args.target==='service'?45000:12000)});
 const data=await r.json();if(!r.ok)throw Error(data.detail||'Операция не выполнена.');return data
}
function tab(id){
 for(const e of document.querySelectorAll('.tab'))e.hidden=e.id!==id;
 for(const e of document.querySelectorAll('[data-for]')){
  e.classList.toggle('selected',e.dataset.for===id);e.setAttribute('aria-pressed',String(e.dataset.for===id))
 }
 error();if(id==='log')historyList();if(id==='rom')catalog();
}
for(const e of document.querySelectorAll('[data-for]'))e.onclick=()=>tab(e.dataset.for);
function fields(id,obj){
 $(id).replaceChildren();
 for(const [name,value] of Object.entries(obj)){
  const pair=tag('div','');pair.append(tag('dt',name),tag('dd',value??'—'));$(id).append(pair)
 }
}
const tests={screen:'Экран',touch:'Сетка касаний',speaker:'Динамик',microphone:'Микрофон',rear:'Задняя камера',front:'Передняя камера',sensor:'Датчики',wifi:'Wi-Fi',bt:'Bluetooth',gps:'GPS'};
const spec={maker:'Производитель',product:'Код устройства',build:'Сборка',android:'Android',patch:'Патч безопасности',chip:'Платформа',abi:'Архитектура',cores:'Доступно ядер',display:'Экран',sensors:'Датчиков',power:'Питание',health:'Статус батареи',mv:'Напряжение, мВ',cycles:'Циклов',ram:'Всего ОЗУ, МиБ',available:'Доступно ОЗУ, МиБ',storage:'Накопитель, МиБ',free:'Свободно, МиБ',wifi:'Wi-Fi',bluetooth:'Bluetooth',gps:'GPS',root:'Root',magisk:'Magisk'};
const limits={level:[0,100],temp:[-60,110],cores:[1,1024],ram:[0,16777216],available:[0,16777216],storage:[0,1073741824],free:[0,1073741824],sensors:[0,10000],cycles:[0,100000],mv:[0,30000],time:[1,1e14]};
let report=null;
function valid(d){
 if(!d||d.schema!=='mango.mobile/1'||typeof d.model!=='string'||!d.model.trim()||!d.time)return false;
 for(const [k,v] of Object.entries(d)){
  if(k==='tests'){
   if(!v||typeof v!=='object'||Array.isArray(v)||Object.entries(v).some(([n,t])=>!Object.hasOwn(tests,n)||!['ok','fail','skip'].includes(t)))return false;
  }else if(Object.hasOwn(limits,k)){
   if(typeof v!=='number'||!(limits[k][0]<=v&&v<=limits[k][1]))return false;
  }else if(!(Object.hasOwn(spec,k)||['schema','model','artex'].includes(k))||typeof v!=='string'||v.length>(k==='artex'?1500:160))return false;
 }
 return true
}
function load(d){
 if(!valid(d))throw Error('Нужен одиночный отчёт Mobile Service версии 1 без посторонних полей.');
 report=d;
 show('intro',false);show('result');$('state').textContent='Отчёт · '+d.model;$('model').textContent=d.model;
 $('when').textContent=new Date(d.time).toLocaleString('ru')+' · Разовая проверка';
 $('stats').replaceChildren();
 for(const [label,v] of [['Заряд',d.level==null?'—':d.level+' %'],['Батарея',d.temp==null?'—':d.temp+' °C'],['Свободно',d.free==null?'—':(d.free/1024).toFixed(1)+' ГиБ']]){
  const item=tag('div','','tile');item.append(tag('small',label),tag('b',v));$('stats').append(item)
 }
 const t=d.tests||{},failed=Object.keys(t).filter(k=>t[k]==='fail'),findings=[];
 if(d.temp>=45||d.health==='Перегрев')findings.push('Повышенная температура. Отключите зарядку и дайте телефону остыть.');
 if(d.level<15)findings.push('Зарядите батарею перед длительной проверкой.');
 if(d.free<d.storage*.1)findings.push('Свободно менее 10% места. Сохраните копию перед очисткой.');
 if(failed.length)findings.push('Повторите проверки — '+failed.map(k=>tests[k]).join(', ')+'.');
 $('findings').className=findings.length?'warn':'hint';
 $('findings').textContent='Artex · '+(findings.join('\n')||'По доступным показателям предупреждений нет. Проверьте также компоненты вручную.');
 fields('tests',Object.fromEntries(Object.entries(tests).map(([k,name])=>[name,({ok:'Исправно',fail:'Проблема',skip:'Пропущено'})[t[k]]||'Не проверено'])));
 fields('specs',Object.fromEntries(Object.entries(spec).map(([k,name])=>[name,d[k]])));
 $('product').value=d.product||'';$('alias').value=d.model;clearDigest();
}
bind('reset',()=>{report=null;show('intro');show('result',false);$('state').textContent='Нет отчёта';$('alias').value='';$('product').value='';clearDigest();
 for(const k of ['stats','specs','tests','model','when','findings','attachment'])$(k).replaceChildren()});
bind('export',()=>download('Mango-Mobile.json',report));
bind('register',()=>tab('log'));
bind('import',()=>$('file').click());
$('file').onchange=async()=>{try{load(await read($('file').files[0]))}catch(e){error(e)}finally{$('file').value=''}};
let live=null;
function end(exit=false){
 let old=live;live=null;if(old)call({target:'center',op:'stop',token:old.token},exit).catch(()=>{});
 $('qr').removeAttribute('src');$('proof').textContent='';$('code').value='';$('info').textContent='';
 show('qr',false);show('verify',false);show('pair',false);show('address');show('start')
}
addEventListener('pagehide',()=>end(true));
bind('start',async()=>{
 show('pair');show('start',false);$('pair').scrollIntoView({block:'nearest'});
 const d=await call({cmd:'state',interfaces:true});$('ips').replaceChildren();
 for(const ip of d.ips||[])$('ips').append(new Option(ip,ip));
 $('ip').value=d.ips?.[0]||''
});
bind('stop',()=>end());
const rpc=(s,op,args={})=>call({target:'center',token:s.token,op,...args});
async function poll(s){
 if(live!==s)return;
 try{
  const d=await rpc(s,'status');if(live!==s)return;
  const ready=d.state==='ready';show('qr',d.state==='invite');show('verify',ready);
  if(ready){
   if(!d.offered.includes('service'))throw Error('Выберите разрешение диагностики в Bridge 0.8 и создайте новый QR.');
   $('info').textContent=d.name+' · сверьте отпечаток и введите код телефона.'
  }
  if(d.state==='live')$('info').textContent='Разрешён только отчёт. На телефоне нажмите «Отправить отчёт».';
  if(d.report){load(d.report);end();$('result').scrollIntoView({block:'nearest'});return}
  setTimeout(()=>poll(s),700)
 }catch(e){if(live===s){end();error(e)}}
}
bind('create',async()=>{
 const s=await call({target:'center',op:'new',ip:$('ip').value.trim(),approved:true});
 live=s;if($('pair').hidden){end();return}
 show('address',false);show('qr');$('qr').src=s.qr;$('proof').textContent='Отпечаток · '+s.check;
 $('info').textContent='Сканируйте в Bridge в течение двух минут. Используйте только свою домашнюю сеть.';poll(s)
});
bind('confirm',async()=>{
 const code=$('code').value;if(!live||!/^\d{6}$/.test(code))throw Error('Введите шесть цифр.');
 await rpc(live,'allow',{scopes:['service'],approved:true,code});$('code').value='';show('verify',false)
});
function words(s){return new Set(s.toLowerCase().replaceAll('ё','е').split(/[^a-zа-я0-9]+/).filter(w=>w.length>1&&!['не','на','за','от','то','как','мне','или','что','очень','быстро'].includes(w)).map(w=>w.slice(0,5)))}
bind('ask',async()=>{
 const samples=await (await fetch('artex30.json')).json(),q=words($('question').value);
 let best=0,answer='Уточните симптом. Например, «греется» или «тихий динамик».';
 for(const [title,example,tip] of samples){
  const group=words(example),score=[...q].filter(w=>group.has(w)).length/Math.sqrt(Math.max(1,group.size*q.size));
  if(score>best){answer=title+'\n'+tip;best=score}
 }
 message('answer',answer)
});
for(const b of document.querySelectorAll('[data-q]'))b.onclick=()=>{$('question').value=b.dataset.q;$('ask').click()};
$('question').onkeydown=e=>{if(e.key==='Enter')$('ask').click()};
let usbGeneration=0;
for(const mode of ['adb','fastboot'])bind(mode,async()=>{
 const generation=++usbGeneration;
 const box=$('usbList');box.replaceChildren();fields('usbData',{});
 const cmd=(op,serial)=>call({target:'service',mode,op,serial,approved:true});
 const data=await cmd('scan');if(generation!==usbGeneration)return;
 if(!data.items.length)box.append(tag('p','Устройств в этом режиме не найдено. Проверьте кабель и драйвер.'));
 for(const row of data.items){
  const item=tag('div','','item');item.append(tag('b',row.label+' · '+row.state),tag('small',row.serial));
  if(row.ready)item.append(button('Прочитать параметры',async ()=>{
   for(const b of box.querySelectorAll('button'))b.disabled=true;error();fields('usbData',{});
   try{const d=await cmd('inspect',row.serial);if(generation===usbGeneration)fields('usbData',{'Устройство':row.label,...d.fields})}
   catch(err){error(err)}finally{for(const b of box.querySelectorAll('button'))b.disabled=false}
  }));else item.append(tag('p','Разрешите подключение на телефоне и повторите поиск.'));
  box.append(item)
 }
});
function imei(id){
 return /^\d{15}$/.test(id)&&id!=='000000000000000'&&[...id].reduce((sum,n,i)=>{
  const v=Number(n)*(1+i%2);return sum+Math.trunc(v/10)+v%10
 },0)%10===0
}
function iso(s){return typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!isNaN(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s}
bind('example',()=>download('Mango-Reference-Format.json',{source:'ПРИМЕР, замените своими данными',date:'2026-01-01',items:[{imei:'ЗАМЕНИТЕ',status:'listed',warrantyUntil:'2026-12-31'}]}));
for(const id of ['number','reference'])$(id).oninput=()=>message('lookup','');
bind('validate',async()=>{
 const id=$('number').value.replace(/[ -]/g,''),file=$('reference').files[0];$('number').value='';message('lookup','');
 if(!imei(id)){message('lookup','Ошибка формата или контрольной цифры IMEI.');return}
 let result='Формат и контрольная цифра верны.';
 if(file){
  const r=await read(file,16*1024*1024);
  if(!r||typeof r.source!=='string'||!r.source.trim()||r.source.length>120||!iso(r.date)||!Array.isArray(r.items)||r.items.length>100000||
   r.items.some(row=>!row||typeof row.imei!=='string'||!imei(row.imei)||!['listed','clear'].includes(row.status)||row.warrantyUntil!=null&&!iso(row.warrantyUntil)))throw Error('Проверьте источник, дату и записи справочника.');
  const rows=r.items.filter(x=>x.imei===id);if(rows.length>1)throw Error('В справочнике несколько записей с этим IMEI.');
  const item=rows[0];result+='\n'+r.source+' · '+r.date+'\n'+(!item?'Нет записи. Статус неизвестен.':item.status==='listed'?'В этом списке есть ограничение.':'Согласно этой выгрузке ограничений нет.');
  if(item?.warrantyUntil)result+='\nГарантия по выгрузке до '+item.warrantyUntil+'.'
 }else result+='\nЛокальный справочник не выбран. Статус неизвестен.';
 message('lookup',result+'\nОнлайн-проверка не выполнялась.')
});
for(const k of ['months','purchased'])$(k).oninput=()=>message('warranty','');
bind('estimate',()=>{
 const date=$('purchased').value,n=Number($('months').value);message('warranty','');
 if(!iso(date)||!Number.isInteger(n)||n<1||n>240)throw Error('Укажите дату покупки и срок от 1 до 240 месяцев.');
 const d=new Date(date),day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+n+1,0);d.setUTCDate(Math.min(day,d.getUTCDate()));
 message('warranty','Расчётная дата окончания · '+d.toLocaleDateString('ru',{timeZone:'UTC'}))
});
const store=(k,x)=>localStorage.setItem('mango.service.1.'+k,JSON.stringify(x));
const list=k=>JSON.parse(localStorage.getItem('mango.service.1.'+k)||'[]');
const sources=[
 ['Google Pixel · OTA','pixel nexus google','https://developers.google.com/android/ota','Полные пакеты обновлений Pixel и Nexus.'],
 ['Google Pixel · Factory Images','google nexus pixel','https://developers.google.com/android/images','Заводские образы. Сверьте код устройства и сборку.'],
 ['Samsung · Smart Switch','samsung galaxy','https://www.samsung.com/us/support/owners/app/smart-switch','Официальная программа обслуживания Galaxy.'],
 ['Xiaomi · Поддержка','xiaomi redmi poco','https://www.mi.com/global/support/','Подбор обновления по модели и региону.'],
 ['Motorola · Software Fix','motorola moto lenovo','https://en-us.support.motorola.com/app/softwarefix','Восстановление и обновление у производителя.'],
 ['Sony · Xperia Companion','sony xperia','https://www.sony.com/electronics/support/articles/00236877','Поддержка устройств Xperia.']
];
function catalog(){
 const area=$('catalog'),q=$('filter').value.trim().toLowerCase();area.replaceChildren();
 const match=x=>!q||x.toLowerCase().includes(q);
 for(const [title,brands,url,note] of sources){
  if(!match(brands+' '+title))continue;
  const item=tag('div','','item'),link=tag('a','Открыть у производителя ↗');
  link.href=url;link.target='_blank';link.rel='noopener noreferrer';
  item.append(tag('b',title),tag('p',note),link);area.append(item)
 }
 const roms=list('roms');
 roms.forEach((r,i)=>{
  if(!match(r.product+' '+r.name))return;
  const item=tag('div','','item');
  item.append(tag('b',r.product+' · '+r.name),tag('small','Локальная запись · SHA-256'),tag('code',r.hash),
   button('Убрать запись',()=>{if(confirm('Удалить запись о файле из каталога?')){roms.splice(i,1);store('roms',roms);catalog()}}));
  area.append(item)
 });
 if(!area.childElementCount)area.append(tag('p','В локальном каталоге совпадений нет.'))
}
$('filter').oninput=catalog;
let matchFile=null,revision=0;
function clearDigest(){revision++;matchFile=null;show('remember',false);message('digest','');show('progress',false)}
for(const id of ['firmware','expected','product'])$(id).oninput=clearDigest;
bind('hash',async()=>{
 clearDigest();const rev=revision,file=$('firmware').files[0],product=$('product').value.trim(),expected=$('expected').value.trim().toLowerCase();
 if(!file?.size||!product||!/^[0-9a-f]{64}$/.test(expected))throw Error('Нужны код устройства, файл и SHA-256 из 64 символов.');
 const h=sha256.create();show('progress');$('progress').value=0;
 for(let i=0;i<file.size;i+=4194304){
  h.update(await file.slice(i,i+4194304).arrayBuffer());if(rev!==revision)return;
  $('progress').value=Math.min(1,(i+4194304)/file.size)
 }
 const hash=h.hex(),ok=hash===expected;
 const same=!report?.product||report.product.toLowerCase()===product.toLowerCase();
 message('digest',(ok?'SHA-256 совпал.':'Контрольная сумма отличается!')+'\n'+hash+(same?'':'\nКод отличается от кода телефона в отчёте.'));
 $('digest').className=ok&&same?'hint':'warn';
 if(ok){matchFile={product,hash,name:file.name};show('remember')}
});
bind('remember',()=>{
 if(!matchFile)return;const roms=list('roms').filter(r=>r.hash!==matchFile.hash);
 if(roms.length>=100)throw Error('Сначала удалите лишние записи из каталога.');
 store('roms',[matchFile,...roms]);show('remember',false);$('filter').value='';catalog()
});
function historyList(){
 const area=$('entries'),q=$('search').value.trim().toLowerCase(),items=list('history');area.replaceChildren();
 $('attachment').textContent=report?'Приложен отчёт · '+report.model:'Запись без отчёта';
 items.forEach((x,i)=>{
  if(!(x.name+' '+x.note).toLowerCase().includes(q))return;
  const item=tag('div','','item'),row=tag('div','','buttons');
  item.append(tag('b',x.name),tag('small',new Date(x.time).toLocaleString('ru')),tag('p',x.note));
  if(x.report)row.append(button('Открыть отчёт',()=>{load(x.report);tab('overview')}));
  row.append(button('Удалить',()=>{if(confirm('Удалить эту запись из журнала?')){items.splice(i,1);store('history',items);historyList()}}));
  item.append(row);area.append(item)
 });
 if(!area.childElementCount)area.append(tag('p','Нет записей по этому запросу.'))
}
$('search').oninput=historyList;
bind('save',()=>{
 const name=$('alias').value.trim(),note=$('note').value.trim();
 if(!name||(!report&&!note))throw Error('Укажите устройство и добавьте заметку или откройте отчёт.');
 const items=list('history');if(items.length>=100)throw Error('Сохраните копию и удалите старые записи.');
 store('history',[{name,note,time:Date.now(),report},...items]);$('note').value='';$('search').value='';historyList()
});
bind('saveLog',()=>download('Mango-History.json',list('history')));
