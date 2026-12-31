// Shared Windows / Android security view. No document contents are added to the log.
(function(root){
'use strict';
const imports=root.MangoImport380, zip=root.MangoGuardZip376, MiB=1024*1024;

async function inspect({mobile,profile,store,engine,hash}){
 const tests=imports.selfTest();
 const secure=root.isSecureContext&&root.top===root&&(
  mobile?location.origin==='https://post.mango.invalid':location.hostname==='127.0.0.1');
 const checks=[
  {id:'context',ok:secure,label:'Окно приложения',detail:mobile?'Локальная страница Mango Почты.':'Локальный адрес этого ПК, отдельное окно.'},
  {id:'import',ok:tests.ok,label:'Импорт документов',detail:'Контрольных примеров для JSON, ZIP и PDF · '+tests.checks},
  {id:'digest',label:'Контрольные суммы',ok:await hash(new Blob([]))==='e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
   detail:'Проверка SHA-256 на известном образце.'},
  {id:'av',label:'Движок ClamAV',ok:!!engine.ready&&engine.full&&!engine.stale,
   detail:[engine.reason,engine.ready&&!engine.full?'Установлен неполный комплект. Нужны main, daily и bytecode.':'',
    engine.ready&&engine.stale?(engine.dated?'Обновите daily.':'Проверьте наличие daily и дату устройства.'):'',
    'Самопроверка движка доступна в разделе «Базы».'].filter(Boolean).join(' ')}
 ];
 try{
  const data=mobile?await native('security380',{profile,request:{action:'status'}}):await store('securityStatus');
  if(!Array.isArray(data.checks)||!data.checks.length)throw Error();
  return {...data,checks:checks.concat(data.checks)};
 }catch{
  checks.push({id:'host',ok:false,label:'Проверка установки',detail:'Не удалось получить данные от приложения. Повторите проверку.'});
  return {checks};
 }
}

function render(pane,ui){
 const {el,div,heading,note,row,button,picker,save,parse,assert,badge,state,hash,record,store,
  say,log,current,mobile,profile,report,refresh,show}=ui;
 const card=(name,...parts)=>div('g-card s380-card',heading(name),...parts);
 const bad=report.checks.filter(x=>!x.ok).length;
 const head=div('s380-head',heading('Самопроверка'),badge(bad?'warn':'info',bad?'Требуют внимания · '+bad:'Все проверки пройдены'),
  button('Проверить ещё раз',()=>refresh(),'g-main','recheck380'));
 const list=div('s380-checks');
 for(const check of report.checks){
  const entry=el('details','','s380-check');
  entry.dataset.check=check.id;
  const label=el('summary');
  const icon=el('span',check.ok?'✓':'!',check.ok?'s380-ok':'s380-warn');
  icon.setAttribute('aria-label',check.ok?'Пройдено':'Требует внимания');
  label.append(icon,el('span',check.label));
  entry.append(label,note(check.detail));
  if(!check.ok)entry.open=true;
  list.append(entry);
 }
 pane.append(div('g-card s380-card',head,list));
 const access=card(mobile?'Разрешения Mango':'Доступ в этом профиле');
 if(mobile&&Array.isArray(report.permissions)){
  for(const p of report.permissions)access.append(div('s380-line',el('span',p.label),badge('info',p.granted?'Разрешено':'Закрыто')));
  access.append(note('Измените права в настройках Android. После возврата повторите проверку.'),
   button('Настройки приложения',async()=>{
    if(confirm('Открыть системные настройки Mango Почты?'))
     await native('monitor379',{profile,request:{action:'settings',target:'app',approved:true}});
   },'','settings380'));
 }else if(!mobile&&report.policy){
  access.append(note('Действует для новых запросов Mango. Уже начатые вычисления могут завершиться.'));
  for(const [key,title,detail] of [
   ['model','Локальные модели','Запросы к GGUF и ранжирование. Встроенные правила остаются доступны.'],
   ['web','Web Agent и Artex','Связь с агентом, доступ к внешней странице и команды Artex.']]){
   const before=report.policy[key];
   const toggle=button(before?'Разрешено':'Закрыто',async()=>{
    if(!confirm((before?'Закрыть доступ':'Разрешить доступ')+' для «'+title+'» в этом профиле?'))return;
    await store('access380',{key,expected:before,enabled:!before,approved:true});
    await refresh(false);
    say('Изменено разрешение «'+title+'».');
   },'s380-toggle','access-'+key);
   toggle.setAttribute('role','switch');toggle.setAttribute('aria-checked',String(before));
   toggle.setAttribute('aria-label',title);
   access.append(div('s380-line',div('s380-copy',el('b',title),note(detail)),toggle));
  }
 }else access.append(note('Статус доступа недоступен. Проверьте подключение к приложению.'));

 const result=div('s380-result');
 result.setAttribute('aria-live','polite');
 const inspectFile=picker('Выбрать документ','inspect380',false,async ([file])=>{
  result.replaceChildren(note('Читаю структуру…'));
  try{
   const doc=await imports.preview(file);
   current();
   const level=doc.warnings.length?'warn':'info';
   result.replaceChildren(row(badge(level,doc.type),el('b',doc.summary)));
   for(const warning of doc.warnings)result.append(el('p',warning,'s380-alert'));
   if(doc.items.length){
    const ul=el('ul');
    for(const item of doc.items)ul.append(el('li',item));
    result.append(ul);
   }
   await log(level,'Просмотр структуры · '+doc.type+' · предупреждений '+doc.warnings.length);
  }catch(error){
   result.replaceChildren();
   await log('warn','Просмотр структуры остановлен');
   throw error;
  }
 },'g-main');
 const files=card('Проверка перед импортом',note('JSON до 4 МиБ. PDF, ZIP, документы Office, OpenDocument и EPUB до 32 МиБ. Текст и создание копии доступны на вкладке «Проверка».'),
  note('Показывает структуру без запуска содержимого. Для поиска вредоносных файлов откройте «Проверка».'),inspectFile,result);
 pane.append(div('s380-grid',access,files));

 async function replace(value,message){
  const parsed=parse(value);
  assert(value!==state.rules,'В профиле уже действуют эти правила.');
  const count=parsed.domains.length+parsed.hashes.length;
  assert(!value||count,'В списке нет правил.');
  current();
  if(!confirm(message+' '+(value?'Домены · '+parsed.domains.length+', SHA-256 · '+parsed.hashes.length+'.':'Останутся встроенные правила.')+
              ' Текущий список сохранится для отмены.'))return;
  await store('rules',{value});
  await log('info','Восстановлены правила защиты · записей '+count);
  await show('security');say('Правила восстановлены. Повторите проверку файлов.');
 }
 const exportRules=button('Сохранить правила',async()=>{
  assert(state.rules,'Сначала добавьте собственный список в разделе «Базы».');
  parse(state.rules);
  if(!confirm('Сохранить локальные домены и SHA-256 без шифрования? Храните копию в надёжном месте.'))return;
  const raw=new Blob([state.rules]);
  const bytes=new Uint8Array(await raw.arrayBuffer());
  let data='';
  for(let i=0;i<bytes.length;i+=8192)data+=String.fromCharCode(...bytes.subarray(i,i+8192));
  const out={format:'MangoRules/1',sha256:await hash(raw),data:btoa(data)};
  if(await save('Mango-Security.json',new Blob([JSON.stringify(out)],{type:'application/json'}))){
   await log('info','Выгружена копия локальных правил');say('Копия передана для сохранения.');
  }else say('Сохранение отменено.');
 },'','saveRules380');
 const importRules=picker('Из копии JSON','restore380',false,async ([file])=>{
  let value;
  try{
   const b=await imports.readJSON(file,4*MiB);
   assert(b?.format==='MangoRules/1'&&Object.keys(b).length===3&&typeof b.data==='string'&&
    /^[a-f0-9]{64}$/.test(b.sha256)&&b.data.length<=4*Math.ceil(2*MiB/3));
   const bytes=Uint8Array.from(atob(b.data),c=>c.charCodeAt(0));
   const raw=new Blob([bytes]);
   assert(raw.size&&raw.size<=2*MiB&&await hash(raw)===b.sha256);
   value=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);
   parse(value);
  }catch{
   await log('warn','Отклонена копия правил');
   throw Error('Проверьте формат и контрольную сумму Mango-Security.json. Правила не изменены.');
  }
  await replace(value,'Восстановить правила из доверенной копии?');
 });
 const actions=row(exportRules,importRules);
 if(typeof state.previous==='string'&&state.previous!==state.rules)
  actions.append(button('Вернуть предыдущие',()=>replace(state.previous,'Вернуть предыдущие правила?'),'','undo380'));
 const backup=card('Копия правил',note('Сохраняются только добавленные домены и SHA-256. Разрешения, пароли и письма в копию не входят.'),actions);
 const restore=card('Восстановление файлов',note('Выберите ZIP подборки из «Проектов» до 12 МиБ. Mango сверит файлы с описью и сохранит отдельную копию.'),
  picker('Из подборки ZIP','recover380',false,async ([file])=>{
   let restored;
   try{restored=await zip.restore(file)}catch(e){
    await log('warn','Отклонена копия файлов');throw e;
   }
   const {blob,manifest}=restored;
   current();
   if(!confirm('Проверено файлов · '+manifest.length+'. Добавить отдельную копию в «Проекты»?'))return;
   await record('backup','Восстановлено · '+manifest.length+' · '+manifest[0].name,blob,manifest);
   await log('info','Восстановлена подборка · файлов '+manifest.length);
   await show('projects');say('Копия добавлена. Для распаковки сохраните ZIP в новую папку.');
  }));
 pane.append(div('s380-grid',backup,restore),note('Контрольная сумма помогает обнаружить повреждение данных. Используйте копии из доверенного источника.'));
}
root.MangoSecurity380=Object.freeze({inspect,render});
})(window);

