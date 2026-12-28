'use strict';
const MangoFactory=(()=>{
 let data,team,selectedId='',version='',ready=false,dirty=false;
 const starter=()=>({name:'План работ',agents:[
  {role:'Редактор',model:'',skill:'unique'},
  {role:'Координатор',model:'',skill:'tasks',previous:true},
  {role:'Проверяющий',model:'',skill:'count',previous:true}
 ]});
 function select(items,value,fn){
  const n=node('select');n.replaceChildren(...items.map(([v,t])=>new Option(t,v)));n.value=value;
  n.onchange=()=>{dirty=true;fn(n.value)};return n
 }
 function field(title,control){const n=node('label',title);n.append(control);return n}
 function render(){
  fill('fTeams',[['','Черновик'],...data.teams.map(t=>[t.id,t.name])],selectedId);
  $('fDelete').disabled=!selectedId;$('fName').value=team.name;
  $('fLimit').value=team.timeout??900;const list=team.agents;$('fAdd').disabled=list.length===6;$('fTotal').textContent=list.length+' из 6';
  $('fSteps').replaceChildren(...list.map((x,i)=>{
   const a=node('article'),head=node('div','','line'),bar=node('div','','row'),cols=node('div','','three');
   const move=k=>{list.splice(i+k,0,list.splice(i,1)[0]);dirty=true;render()};
   if(i)bar.append(button('Выше',()=>move(-1)));
   if(i<list.length-1)bar.append(button('Ниже',()=>move(1)));
   if(list.length>1)bar.append(button('Убрать',()=>{list.splice(i,1);dirty=true;render()}));
   head.append(node('h2','0'+(i+1)+'  ·  '+(i&&x.previous?'Результат предыдущего шага':'Исходный материал')),bar);
   const name=node('input');name.maxLength=64;name.value=x.role;name.oninput=()=>{x.role=name.value;dirty=true};
   const models=[['','Правила без модели'],...state37.models.map(m=>[m.name,m.name])];
   if(x.model&&!models.some(m=>m[0]===x.model))models.push([x.model,'Недоступна · '+x.model]);
   const model=select(models,x.model,v=>{x.model=v;if(!v&&!data.rules[x.skill])x.skill='doc';render()});
   const options=[['body','Материал задания']];if(i)options.push(['previous','Предыдущий шаг']);else x.previous=false;
   const input=select(options,x.previous?'previous':'body',v=>{x.previous=v==='previous';render()});
   cols.append(field('Роль',name),field('Исполнитель',model),field('Источник',input));a.append(head,cols);
   if(x.model){
    const templates=[...custom37,...skills37].filter(t=>t.text&&!t.tool);
    const instruction=node('textarea');instruction.rows=3;instruction.maxLength=2000;instruction.value=x.instruction||'';
    instruction.oninput=()=>{x.instruction=instruction.value;dirty=true};
    a.append(field('Вставить инструкцию из каталога',select([['','Своя инструкция'],...templates.map((v,k)=>[String(k),v.name])],'',v=>{
     if(v!==''){x.instruction=templates[+v].text;instruction.value=x.instruction}
    })),field('Инструкция для локальной модели',instruction))
   }else a.append(field('Навык',select(Object.entries(data.rules),x.skill,v=>x.skill=v)));
   return a
  }));
  fill('fDevice',[['','Сразу на ПК'],...state37.devices.filter(d=>d.rights.clip).map(d=>[d.device,d.label])],$('fDevice').value)
 }
 function open(t){selectedId=t.id||'';version=t.rev||'';team=structuredClone(t);dirty=false;render()}
 function leave(){return !dirty||confirm('Закрыть черновик без сохранения?')}
 // A list, save or delete response can replace the current team, including all roles.
 // Leave the task text editable and let the 3D shortcut await the first load.
 let loading=null,running=false;
 function syncEditor(){
  const locked=!ready||!!loading;
  for(const id of ['fNew','fName','fTeams','fSave','fCopy','fLimit','fDevice'])$(id).disabled=locked;
  for(const input of $('fSteps').querySelectorAll('input,select,button,textarea'))input.disabled=locked;
  $('fAdd').disabled=locked||team.agents.length===6;
  $('fDelete').disabled=locked||!selectedId;
  $('f3D').disabled=ready&&locked;
  $('fRun').disabled=locked||running;
 }
 function update(message,fn){
  if(loading)return loading;
  loading=Promise.resolve().then(fn).finally(()=>{
   loading=null;$('fBusy').textContent='';syncEditor()
  });
  $('fBusy').textContent=message;syncEditor();
  return loading
 }
 function load(){return update('Загружаю команды…',loadTeams)}
 async function loadTeams(){
  if(!state37)await refresh();
  if(!state37)throw Error('Дождитесь загрузки профиля');
  data=await hub('factoryList');if(!ready){open(data.teams[0]||starter());ready=true}else render()
 }
 const tab=document.querySelector('[data-page="factory"]');
 tab.addEventListener('click',guard(load));
 $('fTeams').onchange=()=>{if(leave())open(data.teams.find(t=>t.id===$('fTeams').value)||starter());else $('fTeams').value=selectedId};
 $('fName').oninput=()=>{team.name=$('fName').value;dirty=true};
 $('fLimit').oninput=()=>{team.timeout=$('fLimit').value===''?'':$('fLimit').valueAsNumber;dirty=true};
 click('fNew',()=>{if(leave())open({name:'Новая команда',agents:[{role:'Автор',model:'',skill:'doc'}]})});
 if($('f3D'))click('f3D',async()=>{
  if(!ready)await load();
  if(dirty)throw Error('Сначала сохраните текущий черновик команды. Текст задания останется в редакторе.');
  open({name:'Деталь для Forma 3D',agents:[
   {role:'Конструктор 3D',model:'',skill:'solid_design'},
   {role:'Инженер',model:'',skill:'solid_engineer',previous:true},
   {role:'Проверяющий',model:'',skill:'solid_check',previous:true}
  ]});
  dirty=true;
  const query=$('fQuery'),body=$('fBody');
  if(!query.value.trim()&&!body.value.trim())
   body.value='Фланец Ø90, толщина 8, центр 30, 6 отверстий Ø6 на окружности 66';
  if(!query.value.trim())query.value='Проверь размеры детали перед построением в Forma 3D.';
  body.scrollIntoView({block:'center'});
  notice('Команда 3D готова. Укажите одну деталь в миллиметрах и поставьте задачу в очередь.');
 });
 click('fAdd',()=>{if(team.agents.length<6){team.agents.push({role:'Проверяющий',model:'',skill:'review',previous:true});dirty=true;render()}});
 click('fCopy',()=>{selectedId=version='';team.name=team.name.slice(0,70)+' · копия';dirty=true;render()});
 click('fSave',()=>update('Сохраняю команду…',async()=>{
  data=await hub('factorySave',{id:selectedId,rev:version,team});open(data.teams[0]);notice('Команда сохранена')
 }));
 click('fDelete',()=>{
  if(!selectedId||!confirm('Удалить сохранённую команду? Задания останутся.'))return;
  return update('Удаляю команду…',async()=>{
   data=await hub('factoryDelete',{id:selectedId,rev:version,approved:true});open(data.teams[0]||starter())
  })
 });
 function acceptInput(query,body){
  const prevQuery=$('fQuery').value,prevBody=$('fBody').value;
  return (!prevQuery&&!prevBody)||(prevQuery===query&&prevBody===body)||
   confirm('Заменить текст задания и материал в редакторе фабрики?')
 }
 click('fImport',()=>{
  const query=$('query').value,body=$('material').value;
  if(!query.trim()&&!body.trim())throw Error('В «Команде ИИ» пока нет задания и материала.');
  if(!acceptInput(query,body))return;
  $('fQuery').value=query;$('fBody').value=body
 });
 click('fRun',async()=>{
  running=true;syncEditor();
  try{
   await hub('factoryRun',{team,query:$('fQuery').value,body:$('fBody').value,device:$('fDevice').value,keep:$('fKeep').checked});
   $('fKeep').checked=false;await refresh();show('team');$('jobs').scrollIntoView()
  }finally{running=false;syncEditor()}
 });
 return {async openPage(){await load();show('factory')},
 async intake(query,body){
  if(!body.trim()||body.length>60000)throw Error('Выберите до 60 000 знаков материала');
  await load();if(!acceptInput(query,body))return;
  show('factory');$('fQuery').value=query;$('fBody').value=body;
  $('fQuery').scrollIntoView({block:'center'});notice('Проверьте материал и выберите команду перед запуском')
 },async reopen(v){await load();if(!leave()||!acceptInput(v.query,v.body))return;show('factory');open(v.factory);$('fQuery').value=v.query;$('fBody').value=v.body},
 markdown(j){
  const block=s=>'    '+s.replaceAll('\n','\n    ');
  return txt('Mango-'+j.id.slice(0,8)+'.md','# Итоги команды Mango\n\n'+block(j.factory.name+'\n'+j.title+'\n'+j.status)+'\n\n'+j.steps.map((s,i)=>'## Шаг '+(i+1)+'\n\n'+block(s.role+' · '+s.source+'\n\n'+s.answer)).join('\n\n'))
 }}
})();
