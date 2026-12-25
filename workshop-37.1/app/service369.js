'use strict';
(()=>{
const $=id=>document.getElementById(id);
const el=(name,text,cls='')=>{const n=document.createElement(name);n.textContent=text;n.className=cls;return n};
const key=location.hash.slice(1)||sessionStorage.workshop||'';
history.replaceState(null,'',location.pathname);
if(key)sessionStorage.workshop=key;
const tests={screen:'Экран',touch:'Сенсор',speaker:'Динамик',microphone:'Микрофон',front:'Передняя камера',rear:'Основная камера',wifi:'Wi-Fi',bt:'Bluetooth'};
const info={model:'Модель',maker:'Производитель',product:'Код устройства',build:'Сборка',android:'Android',patch:'Патч безопасности',chip:'Платформа',abi:'Архитектура',health:'Состояние батареи',level:'Заряд, %',temp:'Температура, °C',mv:'Напряжение, мВ',free:'Свободно, МиБ',storage:'Накопитель, МиБ',ram:'ОЗУ, МиБ'};
let data={},mode='',busy=false,revision=0,timer;
function feedback(text,bad=false){
 $('status').textContent=text;$('status').className=bad?'bad':'';
 clearTimeout(timer);$('alert').textContent='';
 if(bad||!$('status').checkVisibility?.()||$('status').getBoundingClientRect().top>innerHeight||$('status').getBoundingClientRect().bottom<0){
  $('alert').textContent=text;$('alert').className=bad?'err':'';
  timer=setTimeout(()=>$('alert').textContent='',4800);
 }
}
async function call(op,args={}){
 const r=await fetch('/api/mobileusb',{method:'POST',cache:'no-store',headers:{'X-Workshop':key,'Content-Type':'application/json'},
 body:JSON.stringify({op,approved:true,...args}),signal:AbortSignal.timeout(55000)});
 const value=await r.json();
 if(!r.ok||value.error)throw Error(value.error||'Откройте сервис из Mango.');
 return value;
}
function mark(){
 const obj={};
 for(const [id,title] of Object.entries(tests)){
  const v=$('test-'+id).value;
  if(v!=='skip')obj[id]=v;
  $('test-'+id).className=v==='ok'?'pass':v==='fail'?'fail':'';
 }
 const n=Object.keys(obj).length;
 $('score').textContent=n+' / '+Object.keys(tests).length;
 if(n)data.tests=obj;else delete data.tests;
 $('save').disabled=busy||!Object.keys(data).length;
}
for(const [id,title] of Object.entries(tests)){
 const label=el('label',title),select=el('select','');select.id='test-'+id;
 for(const [v,name] of [['skip','Не проверено'],['ok','Исправно'],['fail','Есть проблема']])select.add(new Option(name,v));
 select.onchange=mark;label.append(select);$('checks').append(label);
}
function clearDevice(){
 delete data.device;
 for(const id of Object.keys(tests))$('test-'+id).value='skip';
 $('source').textContent='Новый сеанс';$('fields').replaceChildren();$('findings').replaceChildren();
 $('devices').replaceChildren();$('phoneState').textContent='Поиск вручную';mode='';
 mark();renderDigest();
}
function showDetails(source,result){
 clearDevice();
 data.device={source,fields:result.fields,notes:result.notes||[],timestamp:new Date().toISOString()};
 $('source').textContent=source;$('phoneState').textContent='Снимок данных';
 for(const [label,value] of Object.entries(result.fields)){
  const pair=el('div','');pair.append(el('dt',label),el('dd',value));$('fields').append(pair);
 }
 for(const msg of data.device.notes)$('findings').append(el('div',msg,'hint warn'));
 for(const id of Object.keys(tests))if(['ok','fail'].includes(result.tests?.[id]))$('test-'+id).value=result.tests[id];
 mark();renderDigest();feedback('Данные получены. Для повторного чтения запустите новый поиск.');
 if(innerWidth<=800)$('report').scrollIntoView({block:'start'});
}
async function run(text,fn){
 if(busy)return;
 busy=true;
 function lock(){for(const n of document.querySelectorAll('.usb,#reset,#checks select'))n.disabled=busy;mark()}
 lock();feedback(text);
 try{await fn()}catch(e){feedback(e.message||'Проверка прервана.',true)}
 finally{busy=false;lock()}
}
let infRevision=0;
function clearInf(){
 infRevision++;delete data.inf;$('infResult').textContent='';$('infResult').className='';mark();
}
function inspectInf(bytes){
 const u=new Uint8Array(bytes);
 const enc=u[0]===255&&u[1]===254?'utf-16le':u[0]===254&&u[1]===255?'utf-16be':'utf-8';
 const s=new TextDecoder(enc).decode(u).replace(/^\uFEFF/,'');
 if(s.includes('\x00'))throw Error('Нужен текстовый файл INF.');
 const ids=new Set(),sections=new Map();
 let section='';
 for(const raw of s.split(/\r\n?|\n/)){
  const line=raw.split(';',1)[0].trim();
  if(!line)continue;
  if(line.startsWith('[')){
   section=line.endsWith(']')?line.slice(1,-1).trim().toLowerCase():'';
   if(section&&!sections.has(section))sections.set(section,[]);
  }else if(section&&line.includes('='))sections.get(section).push(line.slice(line.indexOf('=')+1).trim());
 }
 if(!sections.has('version')||!sections.has('manufacturer'))throw Error('Нужен INF с разделами Version и Manufacturer.');
 const groups=new Set();
 for(const manufacturer of sections.get('manufacturer')){
  const [name,...arch]=manufacturer.toLowerCase().split(',').map(x=>x.trim().replaceAll('"',''));
  if(!arch.length)groups.add(name);
  for(const a of arch)if(/^nt(?:amd64)?(?:\.|$)/.test(a))groups.add(name+'.'+a);
 }
 for(const group of groups){
  for(const row of sections.get(group)||[]){
   for(const id of row.toUpperCase().split(',').slice(1)){
    const m=id.trim().replaceAll('"','').match(/^USB\\(VID_[A-F0-9]{4}&PID_[A-F0-9]{4}(?:&MI_[0-9A-F]{2})?)$/);
    if(m)ids.add(m[1]);
   }
  }
 }
 return ids;
}
$('inf').onchange=async()=>{
 const f=$('inf').files[0];clearInf();if(!f)return;
 const rev=infRevision;
 try{
  if(!/\.inf$/i.test(f.name)||!f.size||f.size>2**21)throw Error('Выберите непустой .inf до 2 МиБ.');
  const ids=inspectInf(await f.arrayBuffer());
  if(rev!==infRevision)return;
  const items=data.windows?.items||[];
  const exact=Array.from(new Set(items.map(r=>r.hardware).filter(id=>ids.has(id))));
  const msg=exact.length?'Совпадения идентификаторов USB · '+exact.join(', '):!items.length?
    'Для сравнения проверьте драйверы Windows, затем выберите INF ещё раз.':'Точных совпадений не найдено. Проверьте модель, режим и версию Windows.';
  if(items.length&&ids.size)data.inf={recognizedIds:ids.size,exact};
  $('infResult').textContent=ids.size?'Распознано USB ID · '+ids.size+'. '+msg:'В разделах моделей x64 нет поддерживаемых явных USB ID.';
  $('infResult').className=exact.length?'':'warn';mark();
 }catch(e){if(rev===infRevision){$('infResult').textContent=e.message;$('infResult').className='warn'}}
};
for(const op of ['drivers','watch'])$(op).onclick=()=>run(op==='watch'?'Наблюдение запущено. Подключите телефон.':'Запрашиваем данные Windows…',async()=>{
 clearInf();$('inf').value='';$('pnpRows').replaceChildren();$('driverState').textContent='Нет результата';delete data.windows;
 const {items}=await call(op);
 data.windows={timestamp:new Date().toISOString(),items,observation:op==='watch'};
 $('driverState').textContent='Интерфейсов · '+items.length;
 for(const row of items){
  const n=el('div','','item');
  const sign=row.signed==null?'Подпись неизвестна':row.signed?'Подпись по данным Windows':'Подпись не подтверждена';
  n.append(el('strong',[row.kind,row.port,row.mtk&&!row.kind.includes('MTK')?'MTK':''].filter(Boolean).join(' · ')),
   el('small',row.hardware),el('div',[row.driver,row.version,row.inf].filter(Boolean).join(' · ')||'Нет данных о пакете драйвера'),
   el('small',sign),el('div',row.hint,row.code!==0||row.signed===false?'hint warn':''));
  $('pnpRows').append(n);
 }
 const msg=items.length?(op==='watch'?'Зафиксированы интерфейсы за время наблюдения. Часть уже могла отключиться.':'Проверка Windows завершена.'):'Подходящие устройства не обнаружены. Проверьте кабель и порт. Короткое подключение можно пропустить.';
 $('pnpRows').append(el('small',msg));feedback(msg);
});
$('manager').onclick=()=>run('Открываем диспетчер Windows…',async()=>{await call('manager');feedback('Запрос передан Windows.')});
const stateText={offline:'Не в сети. Переподключите телефон.',unauthorized:'Разрешите отладку на телефоне и повторите поиск.',sideload:'Режим Sideload. Чтение недоступно.',recovery:'Режим Recovery. Чтение недоступно.'};
for(const name of ['adb','fastboot'])$(name).onclick=()=>run('Поиск устройств…',async()=>{
 clearDevice();
 const {items}=await call('scan',{mode:name});mode=name;
 $('phoneState').textContent=name.toUpperCase()+' · '+items.length;
 if(!items.length)$('devices').append(el('div','Телефон не найден. Проверьте режим подключения, драйвер и кабель.','hint'));
 for(const [i,d] of items.entries()){
  const n=el('div','','item');n.append(el('strong',(i+1)+'. '+d.label));
  if(d.ready){
   const b=el('button','Прочитать сведения','usb');
   b.onclick=()=>run('Читаем параметры выбранного устройства…',async()=>{
    const selected=mode;$('devices').replaceChildren();$('phoneState').textContent='Повторите поиск';
    const result=await call('inspect',{mode:selected,token:d.token});showDetails(selected.toUpperCase(),result);
   });
   n.append(b);
  }else n.append(el('span',stateText[d.state]||'Неоднозначный выбор. Оставьте один телефон.'));
  $('devices').append(n);
 }
 feedback(items.length?'Выберите телефон. Список действует две минуты.':'Устройств не найдено.');
});
$('bridge').onchange=()=>{
 const f=$('bridge').files[0];$('bridge').value='';if(!f)return;
 run('Проверяем файл…',async()=>{
  const reject=()=>{throw Error('Нужен отчёт Mobile Bridge mango.mobile/1 до 64 КиБ.')};
  if(f.size>65536)reject();
  let r;try{r=JSON.parse(await f.text())}catch{reject()}
  if(r?.schema!=='mango.mobile/1'||typeof r.model!=='string'||!r.model.trim()||!Number.isSafeInteger(r.time)||r.time<1||r.time>1e14)reject();
  const fields={'Время отчёта':new Date(r.time).toLocaleString('ru')};
  for(const [key,title] of Object.entries(info)){
   if(!Object.hasOwn(r,key))continue;
   const value=r[key],range=({level:[0,100],temp:[-60,110],mv:[0,30000],free:[0,2**30],storage:[0,2**30],ram:[0,2**24]})[key];
   if(range?(!Number.isFinite(value)||value<range[0]||value>range[1]):(typeof value!=='string'||value.length>160||/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(value)))reject();
   fields[title]=String(value);
  }
  const notes=[];
  if(r.temp>=45)notes.push('Повышенная температура батареи.');
  if(r.level<15)notes.push('Низкий заряд.');
  if(r.free<r.storage*0.1)notes.push('Свободно менее 10% памяти.');
  showDetails('Mobile Bridge',{fields,tests:r.tests,notes});
 });
};
function renderDigest(){
 const f=data.package;
 if(!f){$('digest').textContent='';return}
 const code=data.device?.fields['Код устройства'];
 const matches=!f.product||!code?null:code===f.product;
 const verdict=f.matches===null?'Без эталона':f.matches?'SHA-256 совпал':'SHA-256 не совпал!';
 $('digest').textContent=verdict+'\n'+f.sha256+(matches===null?'':matches?'\nКод устройства совпал.':'\nКод устройства отличается!');
 $('digest').className=f.matches===false||matches===false?'warn':'';
}
function clearHash(){
 revision++;delete data.package;$('verify').disabled=false;$('cancel').hidden=true;$('progress').hidden=true;renderDigest();mark();
}
for(const id of ['firmware','expected','product'])$(id).oninput=clearHash;
$('cancel').onclick=clearHash;
$('verify').onclick=async()=>{
 clearHash();
 const rev=revision,file=$('firmware').files[0],expected=$('expected').value.trim().toLowerCase(),product=$('product').value.trim();
 if(!file?.size||expected&&!/^[0-9a-f]{64}$/.test(expected))return feedback('Выберите непустой файл. Для сверки нужны 64 знака SHA-256.',true);
 $('verify').disabled=true;$('cancel').hidden=false;$('progress').hidden=false;$('progress').value=0;
 try{
  const h=sha256.create(),chunk=2**20;
  for(let i=0;i<file.size;i+=chunk){
   const part=await file.slice(i,i+chunk).arrayBuffer();
   if(rev!==revision)return;
   h.update(new Uint8Array(part));$('progress').value=(i+part.byteLength)/file.size;
  }
  const hex=h.hex();data.package={bytes:file.size,sha256:hex,matches:expected?expected===hex:null,product};renderDigest();mark();
 }catch{if(rev===revision)feedback('Не удалось прочитать файл.',true)}
 finally{if(rev===revision){$('verify').disabled=false;$('cancel').hidden=true;$('progress').hidden=true}}
};
$('checkImei').onclick=()=>{
 const v=$('imei').value;$('imei').value='';
 let total=0;
 for(let i=0;i<v.length;i++){const t=Number(v[i])*(i%2?2:1);total+=t>9?t-9:t}
 $('validImei').textContent=!/^\d{15}$/.test(v)||/^0+$/.test(v)?'Проверьте 15 цифр':total%10?'Обнаружена ошибка':'Контрольная цифра верна';
};
$('imei').oninput=()=>$('validImei').textContent='';
$('save').onclick=()=>{
 const doc={schema:'mango.service/1',created:new Date().toISOString(),...data};
 const link=el('a','');link.download='Mango-Service-'+Date.now()+'.json';
 link.href=URL.createObjectURL(new Blob([JSON.stringify(doc,null,2)],{type:'application/json'}));
 link.click();setTimeout(()=>URL.revokeObjectURL(link.href),15000);
};
$('reset').onclick=()=>{
 data={};clearHash();clearDevice();clearInf();$('inf').value='';
 for(const id of ['imei','firmware','product','expected','bridge'])$(id).value='';
 $('validImei').textContent='';$('driverState').textContent='Ожидание';$('pnpRows').replaceChildren();
 feedback('Данные на экране очищены. Скачанные отчёты остались на диске.');
};
if(document.documentElement.dataset.center==='yes')$('center').hidden=$('deck').hidden=false;
if(!key)feedback('Запустите Mobile Service через Start-Service.cmd для доступа к USB.',true);
})();
