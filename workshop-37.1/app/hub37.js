'use strict';
function openForma375(text=''){
 if(text.startsWith('Деталь · '))text=text.split('\n')[0].slice('Деталь · '.length);
 if(text.length>1000)throw Error('Сократите описание детали до 1000 знаков.');
 const win=window.open('forma375.html'+(text?'#text='+encodeURIComponent(text):''),'_blank');
 if(win)win.opener=null;
 else notice('Разрешите открыть вкладку Forma 3D Pro.',true);
}
document.querySelectorAll('[data-solid]').forEach(b=>b.onclick=guard(()=>openForma375()));
function openMotion374(text='',video=false){
 if(text.length>6000)throw Error('Сократите текст до 6 000 знаков.');
 const win=window.open('motion374.html'+(video?'#video':text?'#text='+encodeURIComponent(text):''),'_blank');
 if(win)win.opener=null;
 else notice('Разрешите открыть вкладку Студии анимации.',true);
}
document.querySelectorAll('[data-video382]').forEach(b=>b.onclick=guard(()=>openMotion374('',true)));
document.querySelectorAll('[data-motion]').forEach(b=>b.onclick=guard(()=>openMotion374()));
let state37,ctx37={},lastTick=0,section37='home',moving=false,skills37=[],custom37=[],view37,qr37='',pending37=null,jobRev='',roleRev='',phoneRev='';
async function hub(op,body={},binary=false){
 const r=await fetch('/api/hub',{method:'POST',headers:{'Content-Type':'application/json','X-Workshop':key367},body:JSON.stringify({op,...ctx37,...body}),signal:AbortSignal.timeout(90000)});
 if(r.ok&&binary)return new Uint8Array(await r.arrayBuffer());
 const v=await r.json();if(/^Сеанс (изменился|закрыт)/.test(v.error)){window.center383Controller?.lock();window.MangoLocal?.lockProfile();window.MangoGuard376?.lock();}if(!r.ok||v.error)throw Error(v.error||'Откройте через Start-Mango-37');return v
}
const gb=v=>v==null?'—':(v/1073741824).toLocaleString('ru',{maximumFractionDigits:1})+' ГиБ';
const when=t=>new Date(t).toLocaleString('ru');
const fill=(id,options,selected)=>{const s=$(id);s.replaceChildren(...options.map(([v,t])=>new Option(t,v)));if(options.some(([v])=>String(v)===String(selected)))s.value=selected};
const info=(s,t)=>{const n=node('div','','item');n.append(node('span',s),node('small',t));return n};
function show(page){
 if(section37==='center383'&&page!=='center383')window.center383Controller?.suspend();
 document.querySelectorAll('main>section').forEach(el=>el.hidden=el.id!==page);
 for(const b of $('tabs').children)b.classList.toggle('current',b.dataset.page===page);
 section37=page;window.MangoDesk378?.navigate(page);window.desktop373?.navigate(page);window.MangoFlow?.navigate(page);window.MangoBusiness?.navigate(page);window.MangoCreative?.navigate(page);window.MangoOffline?.navigate(page);window.MangoLocal?.navigate(page);window.scrollTo(0,0);if(page==='speed'&&state37&&!$('ip').value)loadAddresses().catch(e=>notice(e.message,true));if(['assist','team'].includes(page)&&state37)refreshMemory().catch(e=>notice(e.message,true))
}
function cards(){
 const s=state37,d=s.disk,r=s.ram,g=s.gpu.cards[0],job=s.jobs[0];
 const props={cpu:['Процессор',s.cpu==null?'—':Math.round(s.cpu)+' %','Нагрузка',s.cpu],
 disk:['Диск · свободно',gb(d[0]),'из '+gb(d[1]),100*d[0]/d[1]],
 ram:['ОЗУ · доступно',r[1]?gb(r[0]):'—',r[1]?'из '+gb(r[1]):'Нет данных',r[1]?100*r[0]/r[1]:null],
 gpu:['Видеокарта',g?.load==null?'—':g.load+' %',g?.name||'Нет показаний',g?.load],
 job:['Задание',s.running||job?.status||'Свободно',job?.title.slice(0,48)||'Очередь пуста',null]};
 let order=s.layout.order||['disk','ram','job','cpu','gpu'];
 const move=async(i,k)=>{const a=[...order];a.splice((i+k+a.length)%a.length,0,a.splice(i,1)[0]);await hub('layout',{values:{order:a}});state37.layout.order=a;cards()};
 $('cards').replaceChildren(...order.map((item,i)=>{
   const [title,v,sub,pct]=props[item],n=node('div','','card');n.append(node('span',title),node('b',v),node('small',sub));
   if(pct!=null){const p=node('progress');p.max=100;p.value=pct;p.setAttribute('aria-label',title);n.append(p)}
   if(moving){const controls=node('div','','row');controls.append(button('←',()=>move(i,-1)),button('→',()=>move(i,1)));n.append(controls)}
   return n
 }));
 $('warning').textContent=[d[0]<1024**3?'На диске меньше 1 ГиБ.':'',r[1]&&r[0]<800*1024**2?'Мало доступной памяти.':'',Date.now()-Date.parse(s.gpu.at)>15000?'Показания GPU устарели.':''].filter(Boolean).join(' ')
}
function metrics(el,v){
 el.replaceChildren();if(!v)return;
 for(const [k,name] of [['down','Приём'],['up','Отдача'],['ping','Задержка'],['jitter','Джиттер'],['busy','Под нагрузкой']])
 el.append(info(name,v[k].toFixed(2)+(['down','up'].includes(k)?' Мбит/с':' мс')))
}
function speedStatus(v){
 if(v.code!==qr37){
  qr37=v.code;
  if(qr37){const q=qrcode(0,'Q');q.addData(qr37);q.make();$('qr').src=q.createDataURL(6,24)}
  else $('qr').removeAttribute('src');
  $('qr').hidden=!qr37;$('url').textContent=qr37||''
 }
 $('stopSpeed').disabled=!v.active;$('disableLan').disabled=!state37.lan;
 $('countdown').textContent=v.active?(v.code?'Сканируйте QR':'Телефон подключён')+' · '+v.left+' с':v.result?'Замер телефона · '+when(v.result.at):'Канал закрыт';
 metrics($('results'),v.result);
 if(v.result)$('network').textContent='Приём '+v.result.down.toFixed(1)+' · отдача '+v.result.up.toFixed(1)+' Мбит/с'
}
function render(s){
 if(!state37&&section37==='offline')setTimeout(()=>window.MangoOffline?.navigate(section37),0);
 if(state37&&(state37.epoch!==s.epoch||state37.user!==s.user))window.center383Controller?.lock();
 if(state37?.lan&&!s.lan)window.MangoMesh383?.lock();
 state37=s;window.desktop373?.sync(s);window.MangoBusiness?.sync(s);window.MangoCreative?.sync(s);lastTick=Date.now();$('profile').textContent=s.user==='guest'?'Гостевой профиль':'Mango ID · '+s.user;
 $('connection').textContent=s.lan?'Разрешена локальная сеть':'Только этот ПК';
 $('fresh').textContent=(s.lan?'Домашняя сеть':'Локальный режим')+'  ·  обновлено в '+new Date(s.now).toLocaleTimeString('ru');
 if(!moving)cards();speedStatus(s.speed);
 $('devices').replaceChildren(...s.devices.map(a=>info(a.label+' · '+(a.last>45?'давно нет ответа':a.last+' с назад'),Object.entries(a.rights).filter(x=>x[1]).map(([k])=>({file:'файлы',clip:'буфер',input:'указка',torrent:'торренты',mail:'почта'})[k]).join(' · ')||'Каналы закрыты')));
 if(!s.devices.length)$('devices').append(node('p','Нет подключённых телефонов. Связь можно разрешить через локальный Mango ID.'));
 $('events').replaceChildren(...s.events.slice(0,8).map(e=>info(e.message,when(e.at))));
 if(!s.events.length)$('events').append(node('p','Здесь появятся результаты задач и проверок.'));
 const rs=JSON.stringify(s.models);
 if(rs!==roleRev){roleRev=rs;for(let i=0;i<3;i++)fill('role'+i,[[-1,'Правила без модели'],...s.models.map(m=>[m.index,m.name])],$('role'+i).value)}
 const phones=s.devices.filter(a=>a.rights.clip).map(a=>[a.device,a.label]),ps=JSON.stringify(phones);
 if(ps!==phoneRev){phoneRev=ps;fill('mobile',[['','Запустить на ПК сразу'],...phones],$('mobile').value);$('mobile').onchange()}
 const js=JSON.stringify([s.jobs,phones]);
 if(js!==jobRev){jobRev=js;renderJobs(s.jobs,phones)}
}
function renderJobs(jobs,phones){
 const opened=[...$('jobs').querySelectorAll('details[open]')].map(e=>e.id);
 $('jobs').replaceChildren(...jobs.map(j=>{
  const a=node('article'),bar=node('div','','row'),isLive=['в очереди','в работе','ожидает телефон'].includes(j.status);
  a.append(info(j.status+' · '+j.id.slice(0,8),when(j.at)),node('h2',j.title));
  if(j.factory&&j.steps.length)bar.append(button('В базу знаний',()=>MangoLocal.result(j)));if(j.factory){a.append(node('p','Команда · '+j.factory.name));bar.append(button('Скачать Markdown',()=>MangoFactory.markdown(j)))}
  if(j.error)a.append(node('p',j.error,'warn'));
  for(const n of j.notes)a.append(node('p','Уточнение · '+n));
  j.steps.forEach((part,i)=>{
   const d=node('details');d.id='step'+j.id+i;d.open=opened.includes(d.id);
   d.append(node('summary',part.role+' · '+part.source+' · '+part.seconds+' с'),node('pre',part.answer),
   button('Скачать TXT',()=>txt(j.id.slice(0,8)+'-'+i+'.txt',part.answer)),
   button('В Студию анимации',()=>openMotion374(part.answer)),
   button('В Forma 3D',()=>openForma375(part.answer)),
   button('В автоматизацию',()=>MangoFlow.intake(part.answer)),button('В материал',()=>{$('material').value=part.answer;window.scrollTo(0,0)}));a.append(d)
  });
  if(isLive)bar.append(button('Остановить',async()=>{await hub('cancel',{id:j.id});await refresh()}));
  if(isLive&&j.status!=='ожидает телефон')bar.append(button('Уточнить',async()=>{const note=prompt('Для следующей роли');if(note)await hub('note',{id:j.id,note})}));
  bar.append(button('Заполнить заново',async()=>{const v=await hub('rerun',{id:j.id});if(v.factory)return MangoFactory.reopen(v);$('query').value=v.query;$('material').value=v.body;$('kind').value=v.kind;v.roles.forEach((k,i)=>$('role'+i).value=k);$('skill').value='off';skillInfo();window.scrollTo(0,0)}));
  if(!isLive)bar.append(button('Убрать из истории',async()=>{if(confirm('Удалить эту запись истории? Отдельные заметки останутся.')){await hub('forgetJob',{id:j.id,approved:true});await refresh()}}));
  for(const [device,name] of phones)bar.append(button('Статус → '+name,async()=>{if(confirm('Передать название и состояние задания на телефон?')){await hub('send',{device,id:j.id});notice('Получите статус в разделе «Буфер»')}}));
  a.append(bar);return a
 }));
 if(!jobs.length)$('jobs').append(node('p','Заданий пока нет.'))
}
function refresh(){
 // A second caller (e.g. a fast click on Factory) also needs the loaded profile.
 if(!pending37){
  pending37=hub(state37?'state':'init').then(s=>{
   ctx37={user:s.user,epoch:s.epoch};render(s)
  }).finally(()=>{pending37=null});
 }
 return pending37
}
function selected(){return MangoSkills.resolve([...skills37,...custom37],$('skill').value,$('query').value)}
function skillInfo(){
 const item=selected();
 $('skillHelp').textContent=(item?.tool?'Инструмент без модели. ':item?.text||'')+'  Встроено '+skills37.length+' · из них инструментов '+skills37.filter(i=>i.tool).length+' · своих '+custom37.length;
 $('runTool').hidden=!item?.tool;$('removeTemplate').hidden=!item?.external;$('useSkill').hidden=!item?.text||!!item?.tool;
}
function catalog(){
 const q=$('skillFind').value.trim().toLowerCase();
 fill('skill',[['off','Без навыка'],['auto','Автовыбор'],...[...custom37,...skills37].filter(s=>(s.category+' '+s.name).toLowerCase().includes(q)).map(s=>[s.id,s.category+' · '+s.name])],$('skill').value);skillInfo()
}
function toTeam(body,kind){
 if($('material').value&&!confirm('Заменить материал текущей задачи?'))return;
 $('material').value=body.slice(0,60000);$('kind').value=kind;show('team');if(body.length>60000)notice('Вставлены первые 60 000 символов')
}
$('mobile').onchange=()=>{$('approvalHint').hidden=!$('mobile').value};
$('skillFind').oninput=catalog;$('skill').onchange=skillInfo;$('query').oninput=skillInfo;
click('runTool',()=>{$('toolResult').textContent=MangoSkills.run(selected().tool,$('material').value||$('query').value);$('toolResult').hidden=false});
click('saveTemplate',async()=>{const name=prompt('Название промпта');if(name){custom37=await hub('template',{name,text:$('query').value});catalog();notice('Сохранено в профиле')}});
click('removeTemplate',async()=>{if(confirm('Удалить выбранный промпт?')){custom37=await hub('removeTemplate',{id:selected().id});catalog()}});
click('useSkill',()=>{const s=selected().text+'\n'+$('query').value;if(s.length>6000)throw Error('Сократите задание');$('query').value=s;$('skill').value='off';skillInfo()});
click('add',async()=>{
 let query=$('query').value.trim();const sk=selected(),roles=[0,1,2].map(i=>Number($('role'+i).value));
 if(sk?.tool){$('runTool').click();return}
 if(sk?.text&&!query.startsWith(sk.text))query=sk.text+'\n'+query;
 if(!query.trim())throw Error('Введите задание');
 if(sk?.text&&roles[1]===-1)throw Error('Для выполнения промпта выберите GGUF у исполнителя. Для поиска по правилам выберите «Без навыка».');
 $('add').disabled=true;
 try{await hub('add',{kind:$('kind').value,query,roles,body:$('material').value,device:$('mobile').value,keep:$('keep').checked,memo:$('memo').value});$('keep').checked=false;$('memo').value='';await refresh();$('jobs').scrollIntoView()}finally{$('add').disabled=false}
});
click('reorder',()=>{moving=!moving;$('reorder').textContent=moving?'Готово':'Настроить порядок';cards()});
async function backup(op='backup'){
 const b=await hub(op);$('getBackup').disabled=$('checkBackup').disabled=!b.count;
 $('backInfo').textContent=b.count?(op==='checkBackup'?'Проверено · ':'')+b.count+' файлов · '+Math.ceil(b.size/1024)+' КиБ · '+when(b.at):'Пока нет копии';
}
click('createBackup',async()=>{if($('getBackup').disabled||confirm('Заменить последнюю копию? Сохранённые на диск ZIP останутся.'))await backup('createBackup')});
click('checkBackup',()=>backup('checkBackup'));click('getBackup',async()=>download('Mango-'+Date.now()+'.zip',await hub('getBackup',{},true)));
async function loadAddresses(){
 const ips=await hub('addresses');$('ips').replaceChildren(...ips.map(ip=>new Option(ip,ip)));if(!$('ip').value)$('ip').value=ips[0]||''
}
click('startSpeed',async()=>{
 if(!$('ip').value)await loadAddresses();
 if(!$('ip').value)throw Error('Укажите локальный IPv4 ПК');
 if(!state37.lan){if(!confirm('Разрешить локальную сеть Mango для теста? Это также разрешит другие настроенные локальные подключения. Сеть можно отключить после замера.'))return;await api('mode',{lan:true})}
 speedStatus(await hub('startSpeed',{ip:$('ip').value.trim(),approved:true}));await refresh()
});
click('stopSpeed',async()=>{await hub('stopSpeed');await refresh()});
click('disableLan',async()=>{if(confirm('Закрыть локальные подключения, выйти из профиля и прервать активные задания?')){await api('mode',{lan:false});location.reload()}});
async function branches(id){
 const b=await hub('branches');$('gitStatus').textContent=b.git?'Git · '+b.work.length+' рабочих папок':'Нужен локально установленный Git';
 $('fork').disabled=!b.git;
 fill('branch',b.work.map(a=>[a.id,a.title+' · '+a.branch]),id);$('branch').disabled=!b.work.length;
 await inspect()
}
async function inspect(){
 const id=$('branch').value;$('source').hidden=true;
 if(!id)return;const w=(await hub('branches')).work.find(x=>x.id===id),v=await hub('inspect',{id});if(id!==$('branch').value)return;
 $('status').textContent=v.changes||'Нет правок';$('path').textContent=w.folder;
 fill('names',v.files.map(f=>[f,f]),$('names').value);
 if(v.files.length)await readCode()
}
async function readCode(op='view'){
 const id=$('branch').value,name=$('names').value;
 if(op==='edit'&&(view37?.id!==id||view37?.name!==name))throw Error('Заново выберите файл');
 $('apply').disabled=true;
 const v=await hub(op,{id,name,rev:view37?.rev,value:$('codeText').value});
 if(id!==$('branch').value||name!==$('names').value)return;
 view37={id,name,...v};$('codeText').value=v.value;$('diff').textContent=v.diff||'Совпадает с проектом';
 $('testResult').textContent=(v.conflict?'Конфликт. Оба варианта сохранены. ':'')+v.test;
 $('source').hidden=false;$('apply').disabled=!v.ready;
 if(op==='edit')$('status').textContent=(await hub('inspect',{id})).changes||'Нет правок'
}
click('reloadBranches',()=>branches($('branch').value));
click('fork',async()=>{if(!confirm('Открывать только доверенный проект. Git создаст копию файлов HEAD и новую ветку. Продолжить?'))return;
 $('fork').disabled=true;try{const a=await hub('fork',{title:$('branchName').value,approved:true});await branches(a.id)}finally{$('fork').disabled=false}});
$('branch').onchange=guard(inspect);$('names').onchange=guard(()=>readCode());$('codeText').oninput=()=>{$('apply').disabled=true;$('testResult').textContent='Сохраните в ветке для проверки'};
click('edit',()=>readCode('edit'));click('checkCode',()=>toTeam($('codeText').value,'code'));
click('apply',async()=>{if(!confirm('Применить только показанный файл без коммита? Исходное содержимое будет сохранено отдельно.'))return;
 const a=await hub('apply',{id:view37.id,name:view37.name,ticket:view37.ticket,approved:true});await readCode();notice('Копия оригинала · '+a.backup)});
click('design',()=>{
 document.body.classList.add('inspecting');notice('Нажмите на элемент этой страницы. Esc для отмены.');
 function done(){document.body.classList.remove('inspecting');document.removeEventListener('click',choose,true);document.removeEventListener('keydown',esc)}
 function esc(e){if(e.key==='Escape')done()}
 function choose(e){e.preventDefault();e.stopImmediatePropagation();done();const n=e.target,s=getComputedStyle(n),r=n.getBoundingClientRect();
 const html=n.cloneNode(false);for(const f of [...html.attributes])if(!['id','class','role','type'].includes(f.name))html.removeAttribute(f.name);
 $('element').hidden=false;$('element').textContent=html.outerHTML+'\n'+Math.round(r.width)+' × '+Math.round(r.height)+' px\n'+['font','color','background-color','border','padding','display'].map(k=>k+' = '+s.getPropertyValue(k)).join('\n')}
 document.addEventListener('keydown',esc);document.addEventListener('click',choose,true)
});
for(const b of document.querySelectorAll('[data-go],[data-page]'))b.onclick=()=>show(b.dataset.go||b.dataset.page);
guard(async()=>{
 await refresh();
 setInterval(()=>refresh().catch(e=>{$('connection').textContent=e.message;$('strip373').hidden=true;$('fresh').textContent='Показания устарели · '+e.message;$('qr').hidden=true;$('url').textContent='';qr37=''}),2300);
 setInterval(()=>{if(Date.now()-lastTick>12000)$('fresh').textContent='Нет свежих показаний. Проверьте подключение.'},3000);
 skills37=await (await fetch('skills14.json')).json();custom37=await hub('templates');catalog();

 await Promise.all([backup(),branches(),shelf37(),refreshMemory()])
})()
let memoryRev=0,auditResult=null;
async function refreshMemory(){
 const id=++memoryRev,all=await hub('memory'),q=$('memoFind').value,
 items=q.trim()?await hub('memory',{q}):all;
 if(id!==memoryRev)return;
 fill('memo',[['','Без заметки'],...all.map(m=>[m.id,m.value.slice(0,74)])],$('memo').value);
 $('memories').replaceChildren(...items.map(m=>{
  const n=node('details');n.append(node('summary',m.value.slice(0,65)),node('small',m.source+' · '+when(m.at)),node('pre',m.value),
  button('В задание',()=>{$('memo').value=m.id;$('memoryOptions').open=true;show('team');notice('Заметка добавлена к следующему заданию')}),
  button('Забыть',async()=>{if(confirm('Удалить эту заметку? Копии в выполненных заданиях и на диске сохранятся.')){await hub('forget',{id:m.id,approved:true});await refreshMemory()}}));return n
 }));
 if(!items.length)$('memories').append(node('p',all.length?'Совпадений нет.':'Здесь появятся заметки и выбранные итоги.'))
}
let findTimer;
$('memoFind').oninput=()=>{clearTimeout(findTimer);findTimer=setTimeout(guard(refreshMemory),180)};
click('remember',async()=>{await hub('remember',{value:$('memoText').value});$('memoText').value='';$('memoFind').value='';await refreshMemory()});
click('exportMemory',async()=>txt('Mango-memory.md',(await hub('memory')).map(m=>'## '+m.source+' · '+m.at+'\n\n'+m.value).join('\n\n')));
click('sourceFind',async()=>{
 const q=$('sourceQuery').value.trim();if(!q)throw Error('Укажите текст');
 const v=await hub('audit',{q});
 $('hits').replaceChildren(node('p','Совпадений · '+v.hits.length),...v.hits.map(x=>info(x.file+' · '+x.line,x.excerpt)))
});
click('audit',async()=>{
 $('audit').disabled=true;$('scanned').textContent='Проверяем файлы…';
 try{
  const r=await hub('audit');auditResult=r;$('saveAudit').disabled=false;
  $('scanned').textContent='Проверено файлов · '+r.count+' · пропущено по ограничениям · '+r.skipped+' · '+when(r.at)+'. До 1 500 доступных текстовых файлов, до 400 КБ каждый, всего до 16 МиБ.';
  $('advice').replaceChildren(node('h2','Подходящие навыки'));
  for(const [id,why] of Object.entries(r.skills)){
   const item=skills37.find(s=>s.id===id);if(!item)continue;
   const n=info(item.name,why);
   n.append(button(item.tool?'Инструмент':'Промпт',()=>{$('skillFind').value='';catalog();$('skill').value=id;skillInfo();show('team')}));
   $('advice').append(n)
  }
  $('signals').replaceChildren(node('h2','Проверки · '+r.issues.length),...r.issues.map(a=>info(a.file+(a.line?' · '+a.line:''),a.reason)));
  if(!r.issues.length)$('signals').append(node('p','Совпадений по этим правилам нет. Полная безопасность не подтверждена.'));
  $('geo').replaceChildren(node('h2','GEO · структура HTML'));
  $('geo').append(node('p','Проверяются до 40 локальных страниц. Фактическая выдача поисковиков и доступность сайта извне не измеряются.'));
  for(const p of r.pages){const n=node('details');n.append(node('summary',p.file+' · '+p.notes.length),node('pre',p.notes.join('\n')||'Нет замечаний по структуре'));$('geo').append(n)}
  if(!r.pages.length)$('geo').append(node('p','HTML не найден.'))
 }finally{$('audit').disabled=false}
});
click('saveAudit',()=>txt('Mango-checks.json',JSON.stringify(auditResult,null,2)));
