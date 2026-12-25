'use strict';
let libraryData=null,revision=0,pendingHash='',groupId='',groupJobs=[],scanning=false;
const localFmt=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:1});
const mem=v=>v==null?'—':v>=1024?localFmt.format(v/1024)+' ГиБ':localFmt.format(v)+' МиБ';
const config=()=>({budget:+$('budget').value,ctx:+$('ctx').value,tokens:+$('tokens').value,
 layers:$('device').value==='1'?+$('layers').value:+$('device').value,style:$('style').value});
const newId=()=>crypto.randomUUID().replaceAll('-','');
const byIndex=index=>models.find(m=>m.index===index);
const autoIndex=()=>libraryData?.selected;
const choice=n=>n===-2?autoIndex():n;
const labelFor=m=>m===-1?'Встроенный анализ':byIndex(m)?.name||'Модель недоступна';
const report=m=>m.reason||m.route+' · ОЗУ ≈ '+mem(m.need)+(m.gpu?' · VRAM ≈ '+mem(m.vram):'')+' · кэш и состояние '+mem(m.kvMiB);
function fillChoices(){
 const keep=['model','rival','third'].map(id=>$(id).value);
 const old=keep[0];
 for(const [i,id] of ['model','rival','third'].entries()){
  const el=$(id);el.replaceChildren();
  if(i===2)el.add(new Option('Без третьей модели',''));
  if(i===0){const auto=new Option('Автоподбор · '+(autoIndex()!=null?labelFor(autoIndex()):'нет подходящих GGUF'),'-2');auto.disabled=autoIndex()==null||!libraryData.runtime.ok;el.add(auto)}
  el.add(new Option('Встроенный анализ · без модели','-1'));
  for(const m of models){
   const opt=new Option(m.name+' · '+mem(m.mib),String(m.index));opt.disabled=!m.valid;el.add(opt)
  }
  if([...el.options].some(o=>o.value===keep[i]&&(!o.disabled||i===0&&keep[i]!=='-2')))el.value=keep[i];
  else el.value=i===2?'':'-1'
 }
 if(old!==undefined&&old!==''&&old!==$('model').value)notice('Выбор изменился. Проверьте модель перед запуском.',true);
 if(!$('compare').checked)pickOther();
}
function pickOther(){
 const first=choice(+$('model').value);
 const alt=first===-1?models.find(m=>m.ready)?.index:-1;
 $('rival').value=String(alt??-1);$('third').value=''
}
function drawDecision(){
 const i=choice(+$('model').value),m=byIndex(i===-1?autoIndex():i),el=$('decision');
 const ok=libraryData?.runtime.ok;
 let s=m?(i===-1?'Рекомендуемая модель · ':'')+m.name+' · '+report(m):'Для свободного диалога добавьте файл в GPU-Models. Встроенный анализ работает сразу.';
 if(!ok&&models.length)s='Движок недоступен. Проверьте установку llama-cpp-python. '+s;
 if(ok&&autoIndex()==null&&i===-1&&models.length)s='Нет подходящей модели. Откройте библиотеку, чтобы проверить файлы и память.';
 el.classList.toggle('amber',models.length>0&&(!m?.ready||!ok));
 el.textContent=scanning?'Проверяю файлы и бюджет памяти…':s;
}
function paintEntries(){
 const root=$('entries');root.replaceChildren();
 const filtered=models.filter(m=>(m.name+' '+(m.arch||'')+' '+(m.title||'')).toLowerCase().includes($('filter').value.trim().toLowerCase()));
 $('modelCount').textContent=models.length+(libraryData?.full?' · заполнено 64 позиции. После замены файлов перезапустите Центр.':'');
 if(!filtered.length)root.append(node('small',models.length?'Совпадений нет.':'Здесь появятся модели из папки GPU-Models.'));
 for(const m of filtered){
  const card=node('article','','modelCard stack'),top=node('div','','split');
  top.append(node('h3',m.name),node('span',m.valid?mem(m.mib):'Ошибка',m.ready?'tag on':'tag'));card.append(top);
  if(m.valid)card.append(node('small',m.arch+' · '+m.blocks+' слоёв · контекст модели до '+localFmt.format(m.context)+' · '+m.title));
  card.append(node('small',report(m)));
  if(m.valid){
   const actions=node('div','','row'),field=document.createElement('input');
   field.placeholder='Эталонный SHA-256 · необязательно';field.autocomplete='off';field.maxLength=64;
   field.setAttribute('aria-label','Эталон для '+m.name);
   if(m.reference){field.value=m.reference;field.readOnly=true}
   const pick=button('Выбрать',()=>{$('model').value=String(m.index);hint();drawDecision();pickOther();$('question').focus()});
   const verify=button('Проверить SHA-256',()=>verifyFile(m,field.value.trim()));
   pick.disabled=!m.ready||!libraryData.runtime.ok;verify.disabled=!!pendingHash;
   actions.append(pick,field,verify);card.append(actions);
   if(m.digest)card.append(node('code',(m.locked?'Несовпадение · ':m.matched?'Сумма совпала · ':'Сумма без эталона · ')+m.digest));
   else if(m.reference)card.append(node('small','Эталон известен. Сверка перед первым запуском обязательна.'))
  }
  root.append(card)
 }
}
async function verifyFile(m,expected){
 if(pendingHash||processing)throw Error('Дождитесь завершения текущей задачи.');
 if(expected&&!/^[a-f0-9]{64}$/i.test(expected))throw Error('Эталон должен содержать 64 знака SHA-256.');
 pendingHash=newId();$('cancelHash').hidden=false;$('hashStatus').hidden=false;$('submit').disabled=true;
 $('hashStatus').textContent='Читаю файл по частям…';
 try{
  const result=await call('hash',{id:pendingHash,name:m.name,stamp:m.stamp,model:m.index,expected});
  $('hashStatus').textContent=m.name+' · '+(result.matched?'совпадение':'без эталона')+' · '+result.digest
 }catch(e){$('hashStatus').textContent=e.message;throw e}
 finally{pendingHash='';$('cancelHash').hidden=true;await scanModels(false)}
}
async function scanModels(scan=false){
 const rev=++revision;
 scanning=true;drawDecision();$('submit').disabled=true;
 try{
  const v=await call('library',{scan,...config()});
  if(rev!==revision||!sameSession(v))return;
  libraryData=v;models=v.models;
  const plan=v.qwen;
  $('qwenExample').hidden=!plan;
  if(plan){
   $('qwenPlan').textContent=plan.route+' · ОЗУ ≈ '+mem(plan.need)+' · VRAM ≈ '+mem(plan.vram)+' · доступно для процесса '+mem(plan.cap)+' · резерв ОС '+mem(plan.reserve)+' · '+(plan.reason||(v.runtime.ok?'По оценке памяти достаточно':'Нет движка'));
   $('qwenPlan').classList.toggle('amber',!plan.ready||!v.runtime.ok)
  }
  $('engine').textContent=v.runtime.ok?'llama.cpp · '+v.runtime.detail:'Без движка';
  $('engine').className=v.runtime.ok?'tag on':'tag';
  fillChoices();paintEntries();hint()
 }finally{
  if(rev===revision){scanning=false;drawDecision();$('submit').disabled=!!pendingHash||!profile}
 }
}
function showMetrics(v){
 const gauge=(id,x)=>{$(id).value=Math.min(100,Math.max(0,x||0))};
 $('aRam').textContent=mem(v.free)+' из '+mem(v.total)+' свободно';gauge('memoryGauge',100*(1-v.free/v.total));
 $('aCpu').textContent=v.cpu==null?'Нет данных':localFmt.format(v.cpu)+' %';gauge('cpuGauge',v.cpu);
 const card=v.cards[0];$('aGpu').textContent=card?.free==null?'Нет данных':mem(card.free)+' из '+mem(card.total)+' свободно';
 gauge('gpuGauge',card?.total&&card?.free!=null?100*(1-card.free/card.total):0);
 $('aDevice').textContent=v.cards.map(c=>[c.name,c.load!=null?c.load+' %':'',c.temp!=null?c.temp+' °C':'',c.free!=null?mem(c.free)+' свободно':''].filter(Boolean).join(' · ')).join(' / ');
 const s=v.worker,h=v.hash;
 let desc=h.name?'SHA-256 · '+h.name+' · '+Math.floor(h.done*100/h.total)+' %':s.name?s.name+' · '+s.route+' · процесс '+mem(s.used)+' / '+mem(s.cap):'';
 $('activeRun').hidden=!desc;$('activeRun').textContent=desc
}
function compareView(){
 if(!groupId)return;
 const box=$('answers');box.replaceChildren();
 for(const j of groupJobs){
  const e=node('article'),r=j.result;
  e.append(node('strong',j.name||'Встроенный анализ'));
  if(r)e.append(node('small',r.backend+' · '+r.seconds+' с · пик '+mem(r.peak)+(r.generated?' · '+r.generated+' ток.':'')),node('pre',r.answer));
  else e.append(node('p',j.error||({run:'Генерация…',wait:'Ожидает',cancelling:'Отмена…',stop:'Отменено'}[j.status]||'Нет ответа')));
  box.append(e)
 }
 $('exportCompare').disabled=!groupJobs.some(j=>j.result);
}
function launchJobs(){
 if(pendingHash||scanning)throw Error('Дождитесь окончания проверки.');
 if($('device').value==='1'&&(!$('layers').value||!$('layers').checkValidity()))throw Error('Выберите от 1 до 256 слоёв.');
 const question=$('question').value.trim(),body=$('body').value;
 if(!(kind==='chat'?question:body.trim()))throw Error('Заполните задание');
 const selected=[choice(+$('model').value)],cfg=config();
 if($('compare').checked){
  selected.push(+$('rival').value);
  if($('third').value!=='')selected.push(+$('third').value)
 }
 if(new Set(selected).size!==selected.length)throw Error('Выберите разные модели для сравнения.');
 if(jobs.length+selected.length>24)throw Error('Уберите завершённые задания');
 const batch=selected.map(model=>{
  const m=byIndex(model);
  if(model!==-1){
   if(!m?.ready)throw Error(m?.reason||'Выберите доступную модель');
   if(!libraryData.runtime.ok)throw Error('Для запуска нужен локальный движок.');
   if(cfg.tokens+192>=cfg.ctx)throw Error('Увеличьте контекст или уменьшите лимит ответа.');
   if(question.length+body.length>cfg.ctx*3)throw Error('Увеличьте контекст или выберите фрагмент до '+(cfg.ctx*3)+' знаков.');
  }
  return {id:newId(),status:'wait',kind,question,body,model,name:m?.name||'',stamp:m?.stamp||'',save:profile!=='guest'&&$('save').checked,...cfg}
 });
 if(batch.length>1){
  groupId=newId();groupJobs=batch;$('trial').textContent=(question||body).slice(0,320);$('versus').hidden=false
 }
 batch.forEach(j=>jobs.unshift(j));render();pump()
}
for(const n of [0,1024,2048,4096,6144,8192,12288,16384,20480,24576,32768,49152,65536,98304,131072])$('budget').add(new Option(n?mem(n):'Авто · резерв ОС',String(n)));
for(const id of ['budget','ctx','device','layers'])$(id).onchange=guard(async()=>{
 $('layersLabel').hidden=$('device').value!=='1';
 if(!$('layersLabel').hidden&&!$('layers').checkValidity()){$('layers').value='1'}
 if(profile)await scanModels()
});
$('compare').onchange=()=>{$('compareOptions').hidden=!$('compare').checked;pickOther();hint();$('submit').textContent=$('compare').checked?'Сравнить ответы':'Добавить в очередь'};
$('filter').oninput=paintEntries;
click('cancelHash',async()=>{if(pendingHash)await call('stop',{id:pendingHash})});
click('rescan',()=>scanModels(true));
click('closeCompare',()=>{groupId='';groupJobs=[];$('versus').hidden=true;$('answers').replaceChildren();$('trial').textContent=''});
click('exportCompare',()=>txt('Mango-comparison.txt',[$('trial').textContent,...groupJobs.map(j=>[j.name||'Встроенный анализ',j.result?.answer||j.error||'Нет ответа'].join('\n'))].join('\n\n')));

