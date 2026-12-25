'use strict';
const labels={chat:'Чат',doc:'Документ',code:'Код'},jobs=[];
let kind='chat',profile='',epoch='',models=[],busy=false,processing=false;
let refreshSeq=0,contextRev=0;
function sameSession(v){
 if(!profile||profile===v.profile&&epoch===v.epoch)return true;
 jobs.length=0;$('closeCompare').click();$('past').replaceChildren();$('body').value=$('question').value='';$('save').checked=false;
 render();$('submit').disabled=true;location.reload();return false
}
const call=(action,values={})=>api('taskpanel',{action,profile,epoch,...values});
function hint(){
 const llm=+$('model').value!==-1;$('styleLabel').hidden=!llm&&!$('compare').checked;
 $('hint').textContent=llm?'Локальная генерация · вопрос и текст вместе до '+(config().ctx*3).toLocaleString('ru')+' знаков. Проверяется также число токенов.':{
 chat:'Поиск ответов по словам в справке Mango или в вашем тексте. Свободный диалог доступен с локальной моделью.',
 doc:'Выбор до пяти ключевых предложений. Можно указать приоритетную тему.',code:'Объявления, пометки TODO, стиль и поиск строк. Код не запускается.'}[kind];
 $('questionLabel').textContent=kind==='chat'?'Вопрос':llm?'Инструкция':kind==='code'?'Поиск в коде · необязательно':'Тема · необязательно';
 $('question').placeholder={chat:'Как подключить телефон?',doc:'Сроки проекта',code:llm?'Проверь функцию':'Название функции'}[kind];
 $('bodyLabel').textContent={chat:'Свой контекст · необязательно',doc:'Текст документа',code:'Исходный код'}[kind];
 $('body').className=kind==='code'?'code':'';count()
}
function count(){$('counter').textContent=($('question').value.length+$('body').value.length).toLocaleString('ru')+' зн.'}
choices('kinds',k=>{kind=k;hint()});$('model').onchange=()=>{hint();drawDecision();pickOther()};$('question').oninput=count;$('body').oninput=()=>{contextRev++;count()};
click('empty',()=>{contextRev++;$('question').value=$('body').value='';count()});
click('pick',()=>$('upload').click());
$('upload').onchange=guard(async e=>{
 const f=e.target.files[0];e.target.value='';if(!f)return;
 if(f.size>400000)throw Error('Файл слишком большой');
 const rev=++contextRev;
 const src=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer());
 if(src.length>100000||src.includes('\0'))throw Error('Нужен текст UTF-8 до 100 000 знаков');
 if(rev===contextRev){$('body').value=src;count()}
});
click('example',()=>{contextRev++;
 $('question').value={chat:'Как передать файл?',doc:'Сроки',code:'part'}[kind];
 $('body').value={chat:'',doc:'Проект маяка согласован. Сроки доставки уточнят 12 мая. До спуска нужно проверить питание. Поставщик подтвердил наличие оптики.',code:'def check_part(mesh):\n    # TODO проверить UV\n    return len(mesh)'}[kind];count()
});
function result(v,parent,history=false){
 const pre=node('pre',v.answer,v.kind==='code'?'code':'');
 const actions=node('div','','row');
 actions.append(button('Сохранить .txt',()=>txt('Mango-'+v.kind+'.txt',v.answer)),button('В контекст',()=>{
  contextRev++;$('body').value=v.answer;$('question').value='';count();$('question').focus()
 }));
 if(history)actions.append(button('Убрать',async()=>{await call('forget',{id:v.id});await refresh()},'danger'));
 const details=node('details');details.open=!history;
 details.append(node('summary',labels[v.kind]+' · '+v.name),node('small',new Date(v.at).toLocaleString('ru')+' · '+v.backend+' · '+v.seconds+' с · пик '+(v.peak??'—')+' МиБ'),pre,actions);
 parent.append(details);if(v.warning)parent.append(node('p',v.warning,'paper'))
}
function render(){
 compareView();
 const root=$('jobs');root.replaceChildren();
 $('count').textContent=jobs.filter(j=>['wait','run','cancelling'].includes(j.status)).length+' в работе';
 if(!jobs.length)root.append(node('div','Добавьте задание или выберите пример.','empty'));
 for(const j of jobs){
  const item=node('article','','line stack'),r=node('div','','split');
  const state={cancelling:'Отмена…',wait:'В очереди',run:'Выполняется',done:'Готово',fail:'Ошибка',stop:'Отменено'}[j.status];
  r.append(node('strong',labels[j.kind]+' · '+(j.question||j.body).trim().slice(0,40)),node('span',state,'tag'+(j.status==='done'?' on':'')));
  item.append(r);if(j.result)result(j.result,item);if(j.error)item.append(node('p',j.error));
  if(j.status==='run'||j.status==='wait')item.append(button('Отменить',async()=>{
   if(j.status==='wait'){j.status='stop';render();return}
   j.status='cancelling';render();
   try{
    const ack=await call('stop',{id:j.id});
    if(j.status==='cancelling')j.status=ack.stopped?'stop':'run'
   }catch(err){if(j.status==='cancelling')j.status='run';throw err}finally{render()}
  },'danger'));
  else if(j.status!=='cancelling'){
   const row=node('div','','row');row.append(button('Повторить',()=>enqueue({...j,result:null,error:''})),button('Убрать',()=>{jobs.splice(jobs.indexOf(j),1);render()}));
   if(j.status==='done'&&j.kind==='chat'&&j.model>=0)row.append(button('Продолжить диалог',()=>{
    if(!models.some(m=>m.index===j.model&&m.name===j.name&&m.stamp===j.stamp))throw Error('Модель недоступна. Проверьте GPU-Models.');
    contextRev++;$('kinds').querySelector('button').click();$('model').value=String(j.model);hint();drawDecision();
    $('body').value=(j.body+'\nВопрос\n'+j.question+'\nОтвет\n'+j.result.answer).slice(-1850).replace(/^[\uDC00-\uDFFF]/,'');$('question').value='';count();$('question').focus()
   }));item.append(row)
  }
  root.append(item)
 }
}
async function refresh(){
 const seq=++refreshSeq,data=await call('info');
 if(seq!==refreshSeq||!sameSession(data))return;
 profile=data.profile;epoch=data.epoch;
 $('account').textContent=profile==='guest'?'Гость':'ID · '+profile.slice(0,6);
 $('saveLabel').hidden=profile==='guest';
 if(!libraryData)await scanModels();
 if(seq!==refreshSeq)return;
 $('save').disabled=!!data.warning;if(data.warning||profile==='guest')$('save').checked=false;
 const past=$('past');past.replaceChildren();
 for(const v of data.history.reverse())result(v,past,true);
 if(data.warning)past.append(node('p',data.warning,'paper'));
 else if(!data.history.length)past.append(node('small',profile==='guest'?'Для сохранения ответов войдите через локальный Mango ID.':'Сохранённых ответов пока нет.'));
 hint()
}
function enqueue(job){
 if(jobs.length>=24)throw Error('Уберите завершённые задания');
 jobs.unshift({...job,id:crypto.randomUUID().replaceAll('-',''),status:'wait'});render();pump()
}
async function pump(){
 if(processing)return;
 processing=true;
 try{
  let j;
  while((j=jobs.slice().reverse().find(task=>task.status==='wait'))){
   j.status='run';render();
   try{
    const r=await call('run',j);
    if(j.status!=='stop'){
     j.status='done';j.result=r;
     $('peak').textContent='Последняя задача · пик '+(r.peak??'—')+' МиБ · '+r.name
    }
    if(j.save)await refresh().catch(e=>notice(e.message,true))
   }catch(e){if(j.status==='cancelling')j.status='stop';else if(j.status!=='stop'){j.status='fail';j.error=e.message}}
   render()
  }
 }finally{processing=false}
}
click('submit',launchJobs);
async function metrics(){
 if(busy||document.hidden)return;
 busy=true;
 try{
  const v=await call('metrics');if(!sameSession(v))return;showMetrics(v)
  $('ram').textContent='Свободно '+v.free.toLocaleString('ru')+' МиБ';
  $('rss').textContent='Пик Mango · '+(v.process??'—')+' МиБ'
 }finally{busy=false}
}
click('refresh',refresh);render();hint();$('submit').disabled=true;
guard(refresh)();guard(metrics)();setInterval(guard(metrics),1800);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)guard(metrics)()});
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
