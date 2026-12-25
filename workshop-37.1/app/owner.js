'use strict';
const syncCall=(op,d={})=>api('sync',{op,...d});
async function account(stillOpen){
 const a=await syncCall('status');
 if(typeof stillOpen==='function'&&!stillOpen())return;
 const textMode=()=>a.lan?'Локальная сеть':'Только на устройстве';
 const textButton=()=>a.lan?'Выключить сеть':'Разрешить локальную сеть';
 const badge=tag(textMode()),toggle=btn(textButton(),mode);
 async function mode(){
  const controls=[...slot.querySelectorAll('button:not(:disabled)')];
  controls.forEach(v=>v.disabled=true);
  try{
   const next=await api('mode',{lan:!a.lan});
   a.lan=state.lan=next.lan;state.agent=state.lan&&state.configured;
   $('local').textContent=badge.textContent=textMode();toggle.textContent=textButton();
   if(a.active&&!a.lan&&modal.open&&toggle.isConnected)await account()
  }finally{controls.forEach(v=>v.disabled=false)}
 }
 const ui=[row(badge,toggle)];
 if(a.offline||a.locked)toggle.disabled=true;
 if(a.offline)ui.push(sub('Автономный запуск. Сеть недоступна до перезапуска в обычном режиме.'));
 else ui.push(btn(a.locked?'Снять общий запрет LAN':'Только на устройстве для всех Мастерских',async()=>{
  if(!a.locked&&!confirm('Остановить общий доступ в Мастерских этого профиля и запретить локальную сеть до снятия запрета?'))return;
  const next=await syncCall('policy',{locked:!a.locked});state.lan=next.lan;state.agent=state.configured&&next.lan;$('local').textContent='Только на устройстве';await account()
 }));
 ui.push(btn('Открыть проект с другого ПК',()=>{location.href='/peer.html'}));
 if(!a.active){
  if(!a.kind||a.kind==='local'){
   const name=input(a.name),pass=input('','password','Минимум 12 знаков');
   name.disabled=!!a.kind||!!a.existing;
   ui.push(panel(title('Профиль на этом ПК'),sub('Для работы без сервера учётных записей. Пароль защищает выдачу сетевого доступа, файлы проекта остаются на диске.'),field('Имя',name),field('Пароль',pass),btn(a.kind||a.existing?'Войти':'Создать локальный профиль',async()=>{
    await syncCall('register',{create:!a.kind&&!a.existing,name:name.value,password:pass.value});pass.value='';await account()
   },'primary')))
  }
  if(a.linked){
   const secret=input('','password','Минимум 12 знаков');
   ui.push(panel(title('Этот компьютер принадлежит мне'),sub('Профиль '+a.linked+'. Сверьте код на первом ПК. Будет включён двусторонний обмен разрешёнными базами. Задайте пароль этого ПК. Он не передаётся по сети.'),
    field('Пароль на втором ПК',secret),btn('Привязать мой Mango ID',async()=>{
     if(!confirm('Использовать на этом ПК профиль '+a.linked+' и включить обмен его базами?'))return;
     await syncCall('pairlocal',{account:a.linked,password:secret.value});secret.value='';await account()
    })))
  }
  if(!a.kind||a.kind==='oidc'){
   const origin=input(a.origin||'https://id.mango.home.arpa:8443');
   ui.push(panel(title('Свой сервер Mango ID'),sub('Первый подтверждённый вход привязывает проект к этому профилю. Вход откроется у вашего локального сервера.'),field('Адрес сервера',origin),row(btn('Войти через Mango ID',async()=>{
    if(!a.lan)throw Error('Сначала разрешите локальную сеть');
    const {url}=await syncCall('login',{origin:origin.value});
    const link=el('a','tag','Открыть вход в браузере');link.href=url;link.target='_blank';link.rel='noopener noreferrer';slot.append(link);link.click()
   }),btn('Обновить профиль',account))))
  }
 }else{
  ui.push(panel(row(title(a.name),tag(a.kind==='oidc'?'Mango ID':'Локальный профиль')),sub(a.id+' · '+state.name),btn('Завершить сеанс',async()=>{await syncCall('logout');return account()})));
  ui.push(row(btn('Папки приложений',()=>folders(),'primary'),btn('Базы приложений',()=>records())));
  const ip=input(a.ip,'text','Частный IPv4 этого ПК'),port=input(a.port,'number');
  if(!a.online)ui.push(panel(title('Раздать этот проект'),sub('На ПК владельца откройте локальную сеть. Для повторного подключения выберите прежний адрес и порт.'),grid(field('Адрес ПК',ip),field('Порт',port)),btn('Запустить синхронизацию',async()=>{await syncCall('start',{ip:ip.value,port:Number(port.value)});await account()},'primary')));
  else{
   const briefs=await api('studio',{op:'choices'});
   const studio=select([['','Не передавать'],...briefs.map(x=>[x.root,x.name+' · '+x.root.slice(0,6)])]);
   const groups=await api('academy',{op:'choices'});
   const academy=select([['','Не передавать'],...groups.map(x=>[x.root,x.name+' · '+x.root.slice(0,6)])]);
   const rights=rightsPanel(a.spaces),database=databasePanel(a.spaces),gpu=input('','checkbox'),enroll=input('','checkbox'),approve=input('','checkbox');
   const role=select([['read','Чтение'],['comment','Комментарии'],['edit','Изменение карточек']]),label=input('','text','Например, мой Android'),files=input('','checkbox');
   ui.push(panel(title('Синхронизация включена'),sub(a.ip+' · '+a.port),sub('Карточек в проекте — '+tasks().length+'. Устройство получит планы, комментарии, проверки, кадры и вложения. Сохранённые копии останутся после отзыва.'),field('Устройство',label),field('Права',role),el('label','check',files,'Также передавать выбранные в задачах исходные файлы'),pre([...new Set(tasks().flatMap(t=>[...t.files,t.route].filter(Boolean)))].join('\n')||'Нет исходных файлов'),rights.choices,database.choices,...(briefs.length?[field('Студия · все версии одного брифа и заметки. Запись только для редактора',studio)]:[]),...(groups.length?[field('Академия · разрешить обмен всеми версиями колоды, ключами и попытками',academy)]:[]),el('label','check',gpu,'Показывать GPU этого ПК · только текущие показатели'),...(a.kind==='local'?[el('label','check',enroll,'Мой второй ПК · разрешить тот же локальный Mango ID'),sub('Только для своего компьютера без профиля. Выберите изменение и нужные базы. После привязки данные останутся на втором ПК даже при отзыве доступа.')]:[]),el('label','check',approve,'Разрешить подтверждать действия с этого устройства'),sub('Последние решения'),pre(state.audit.slice(-4).map(r=>r.action).join('\n')),row(btn('Создать QR',async()=>{
    const {code,fp}=await syncCall('invite',{studio:studio.value,academy:academy.value,label:label.value,role:role.value,files:files.checked,spaces:rights.selected(),dbs:database.selected(),gpu:gpu.checked,enroll:enroll.checked,approve:approve.checked});
    const matrix=qrcode(0,'Q');matrix.addData(code);matrix.make();
    const img=el('img','qr');img.src=matrix.createDataURL(5,20);img.alt='Одноразовый QR';
    const manual=input(code,'area');manual.readOnly=true;
    popup('Привязка · '+fp,sub('В Mobile Bridge откройте «Синхронизация задач». На другом ПК откройте Mango ID и выберите проект с другого ПК. Сверьте отпечаток.'),img,field('Код для второго ПК · 120 секунд',manual),sub('Код даёт доступ к проекту. Показывайте его только выбранному устройству.'),btn('Завершить привязку',async()=>{await syncCall('cancel');return account()}));
    modal.addEventListener('close',()=>{if(manual.isConnected)syncCall('cancel',{code}).catch(()=>{})},{once:true});
    const timer=setInterval(async()=>{if(!modal.open||!manual.isConnected){clearInterval(timer);return}try{const v=await syncCall('status');if(v.devices.length!==a.devices.length){clearInterval(timer);await account(()=>modal.open&&manual.isConnected)}}catch{clearInterval(timer)}},2000)
   },'primary'),btn('Остановить',async()=>{await syncCall('off');return account()}))));
  }
  for(const v of a.devices)ui.push(panel(row(tag(({read:'Чтение',comment:'Комментарии',edit:'Редактор'})[v.role]),title(v.label)),sub(v.since+(v.files?' · с исходниками':'')+(v.dbs?.length?' · Базы — '+v.dbs.join(', '):'')+(v.academy?' · колода и попытки':'')+(v.gpu?' · просмотр GPU':'')+(v.approve?' · подтверждения':'')+(v.spaces?.length?' · '+v.spaces.join(', '):'')),btn('Отозвать',async()=>{await syncCall('revoke',{key:v.key});return account()},'danger')))
 }
 popup('Mango ID · проекты',...ui)
}
bind('account',account);
let touched=false,watching=false;
document.addEventListener('input',e=>{if(root.contains(e.target))touched=true});
bind('updates',async()=>{if(touched&&!confirm('Сбросить несохранённый ввод и получить изменения?'))return;touched=false;$('updates').hidden=true;await refresh()});
setInterval(async()=>{
 if(!state?.lan||state.role!=='owner'||watching||modal.open||!$('busy').hidden||document.hidden)return;
 watching=true;
 try{
  const next=await api('state');
  if(JSON.stringify(next.tasks)===JSON.stringify(state.tasks)){$('updates').hidden=true;return}
  if(touched||['Код','Страница'].includes(tab)||root.contains(document.activeElement))$('updates').hidden=false;
  else{state=next;if(!task())active=tasks()[0]?.id;render();$('updates').hidden=true}
 }catch{}finally{watching=false}
},3500);

