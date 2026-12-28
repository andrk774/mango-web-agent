'use strict';
window.MangoFlows373=(()=>{
 const labels={clean:'Убрать пробелы и пустые строки',unique:'Удалить повторы строк',sort:'По алфавиту',tasks:'Выделить задачи',links:'Собрать ссылки',plain:'Ясный русский',voice:'Бережная правка RU / EN',lint:'Найти штампы',count:'Статистика текста',csv:'Таблица CSV в JSON',json:'Проверить и оформить JSON',table:'Проверить и сохранить CSV'};
 const formats={csv:'json',json:'json',table:'csv'};
 const ensure=(ok,msg='Проверьте данные сценария')=>{if(!ok)throw Error(msg)};
 const material=s=>{
  ensure(typeof s==='string'&&s.length<=60000&&s.trim()&&!/[\0-\x08\x0b\x0c\x0e-\x1f\u202a-\u202e\u2066-\u2069]/.test(s),'Нужен непустой текст до 60 000 знаков без управляющих символов');
  return s.replace(/\r\n?/g,'\n')
 };
 function plan(steps){
  ensure(Array.isArray(steps)&&steps.length>0&&steps.length<=8,'Выберите от 1 до 8 шагов');
  ensure(new Set(steps).size===steps.length,'Шаги не должны повторяться');
  let fmt='txt';
  for(const step of steps){
   ensure(typeof step==='string'&&Object.hasOwn(labels,step),'Недопустимый шаг');
   ensure(fmt==='txt','Оставьте преобразование таблицы или JSON последним шагом');
   fmt=formats[step]||'txt'
  }
  return fmt
 }
 function table(text){
  const first=text.split('\n').find(s=>s.trim())||'';
  const separators=[',',';','\t'],counts=[0,0,0];
  let quoted=false;
  for(const c of first){if(c==='"')quoted=!quoted;else if(!quoted&&separators.includes(c))counts[separators.indexOf(c)]++}
  const sep=separators[counts.indexOf(Math.max(...counts))];
  const rows=[];let row=[],cell='',inside=false,closed=false;
  for(let i=0;i<=text.length;i++){
   const c=text[i]??'\n';
   if(inside){
    if(c!=='"')cell+=c;
    else if(text[i+1]==='"'){cell+='"';i++}
    else{inside=false;closed=true}
   }else if(c===sep||c==='\n'){
    row.push(cell);cell='';closed=false;
    ensure(row.length<=80,'В CSV допустимо до 80 столбцов');
    if(c==='\n'){
     if(row.length>1||row[0].trim())rows.push(row);
     row=[]
    }
   }else if(!cell&&!closed&&c==='"')inside=true;
   else{ensure(!closed&&c!=='"','Проверьте кавычки в CSV');cell+=c}
  }
  ensure(!inside,'В CSV не закрыты кавычки');
  ensure(rows.length>1,'В CSV нужны заголовки и хотя бы одна запись');
  const keys=rows.shift().map(k=>k.trim());
  ensure(keys.length>1&&keys.every(Boolean)&&new Set(keys).size===keys.length,'Нужны разные непустые заголовки от 2 до 80 столбцов');
  ensure(keys.join('').length*rows.length<=160000,'Слишком большая таблица');
  rows.forEach((r,i)=>ensure(r.length===keys.length,'CSV · проверьте количество полей в записи '+(i+2)));
  return {keys,rows}
 }
 function checkedJson(text){
  // Reject duplicate keys before JSON.parse can silently overwrite them.
  const levels=[];
  for(let i=0;i<text.length;i++){
   const c=text[i];
   if(c==='['||c==='{'){
    ensure(levels.length<32,'В JSON допускается до 32 уровней');
    levels.push(c==='{'?new Set():null)
   }else if(c===']'||c==='}')levels.pop();
   else if(c==='"'){
    const start=i++;
    while(i<text.length&&text[i]!=='"'){if(text[i]==='\\')i++;i++}
    let next=i+1;while(next<text.length&&/\s/.test(text[next]))next++;
    const keys=levels[levels.length-1];
    if(keys&&text[next]===':'){
     let key;
     try{key=JSON.parse(text.slice(start,i+1))}catch{throw Error('Проверьте имена полей JSON')}
     ensure(!keys.has(key),'В JSON есть повторяющиеся ключи');
     keys.add(key)
    }
   }
  }
  try{return JSON.parse(text,(k,v)=>{
   if(typeof v==='number')ensure(Number.isFinite(v)&&(!Number.isInteger(v)||Number.isSafeInteger(v)));
   return v
  })}catch{throw Error('Проверьте синтаксис или числа в JSON')}
 }
 const phraseMap={'на данный момент':'сейчас','в настоящее время':'сейчас','имеется возможность':'можно','в случае если':'если','на регулярной основе':'регулярно','по причине того, что':'потому что','in order to':'to','due to the fact that':'because','at this point in time':'now','prior to':'before'};
 const simplify=(line,bilingual)=>{
  if(/https?:\/\/|@|[|«»\x60]|^([#>]|[-*]\s)/i.test(line))return line;
  const pattern=/(^|[^\p{L}])(на данный момент|в настоящее время|имеется возможность|в случае если|на регулярной основе|по причине того, что|in order to|due to the fact that|at this point in time|prior to)(?!\p{L})/giu;
  return line.replace(pattern,(part,prefix,phrase)=>{
   if(!bilingual&&/[a-z]/i.test(phrase))return part;
   const replacement=phraseMap[phrase.toLowerCase()];
   if(!replacement)return part;
   return prefix+(phrase[0]===phrase[0].toUpperCase()?replacement[0].toUpperCase()+replacement.slice(1):replacement)
  })
 };
 function apply(step,s){
  const lines=s.split('\n');
  switch(step){
   case 'clean':return lines.map(t=>t.trim().replace(/\s+/g,' ')).filter(Boolean).join('\n');
   case 'unique':return Array.from(new Set(lines)).join('\n');
   case 'sort':return lines.sort(new Intl.Collator('ru',{sensitivity:'base'}).compare).join('\n');
   case 'tasks':return lines.filter(t=>/^\s*(?:[-*+]\s|\[ \]|\d+[.)] )|(?:^|\s)(?:todo|нужно|задача)(?:\s|:|$)/i.test(t)).join('\n');
   case 'links':return [...new Set(s.match(/https?:\/\/[^\s<>"']+/gi)||[])].join('\n');
   case 'count':return ['Строк · '+lines.length,'Слов · '+(s.match(/\S+/g)||[]).length,'Знаков · '+s.length].join('\n');
   case 'plain':case 'voice':return lines.map(t=>simplify(t,step==='voice')).join('\n');
   case 'lint':return lines.map((t,i)=>/важно отметить|стоит отметить|в современном мире|эксперты считают|it is important to note|great question/i.test(t)?'Строка '+(i+1)+' · '+t:'').filter(Boolean).join('\n')||'Штампы из словаря не найдены.';
   case 'json':return JSON.stringify(checkedJson(s),null,2);
   case 'csv':{
    const {keys,rows}=table(s);
    return JSON.stringify(rows.map(row=>Object.fromEntries(keys.map((key,i)=>[key,row[i]]))),null,2)
   }
   case 'table':{
    const {keys,rows}=table(s);
    const escape=v=>'"'+(/^\s*[=+@-]/.test(v)?"'":'')+v.replace(/"/g,'""')+'"';
    return [keys,...rows].map(r=>r.map(escape).join(',')).join('\n')
   }
  }
  throw Error('Неизвестное действие')
 }
 function compose(steps,body){
  const fmt=plan(steps);
  let result=material(body);
  for(const step of steps){
   const next=apply(step,result);
   ensure(next.trim(),labels[step]+' · нет подходящих строк');
   result=material(next)
  }
  return {fmt,result}
 }
 function entry(x,run){
  ensure(x&&typeof x.id==='string'&&/^[a-f0-9]{32}$/.test(x.id));
  ensure(typeof x.name==='string'&&x.name.length<=70&&x.name.trim()&&!/[\r\n]/.test(x.name),'Назовите сценарий');
  const fmt=plan(x.steps),v={id:x.id,name:x.name.trim(),steps:[...x.steps]};
  if(!run)return v;
  ensure(x.fmt===fmt&&typeof x.at==='string'&&new Date(x.at).toISOString()===x.at);
  const input=material(x.input),result=material(x.result);
  if(fmt==='json')checkedJson(result);
  if(fmt==='csv')table(result);
  return {...v,fmt,input,result,at:x.at}
 }
 function validatedBackup(b){
  const {flows=[],runs=[]}=b;
  ensure(Array.isArray(flows)&&flows.length<=30&&Array.isArray(runs)&&runs.length<=12);
  return {flows:flows.map(x=>entry(x,false)),runs:runs.map(x=>entry(x,true))}
 }
 function mount({root,data,node,note,btn,row,card,field,get,notice,guard,leave,changed,persist}){
  let steps=['clean','unique'],saved='',format='',busy=false;
  const heading=node('h2','Автоматизация'),stepList=node('div'),count=note(''),library=node('div'),log=node('div'),trace=node('div','','flow-list');
  const name=field('Название сценария','flowName','Новый сценарий','text',70);
  const input=field('Исходный текст или таблица','flowInput','','area',60000);
  const out=field('Результат','flowOutput','','area',60000);
  const source=input.querySelector('textarea'),result=out.querySelector('textarea'),title=name.querySelector('input');
  const status=note('');status.setAttribute('role','status');
  const add=btn('Добавить шаг',()=>setSteps([...steps,get('flowStep')]));
  const addAction=add.onclick;
  add.onclick=async e=>{await addAction(e);add.disabled=selector.disabled};
  const choice=field('Следующее действие','flowStep','sort',labels),selector=choice.querySelector('select');
  const file=node('input');file.type='file';file.accept='.txt,.csv,text/plain,text/csv';file.setAttribute('aria-label','Импорт TXT или CSV');
  const trial=btn('Проба без записи',()=>execute(false));
  const run=btn('Запустить',()=>execute(true),'primary');
  const save=btn('Сохранить шаблон',async()=>{
   const item=entry({id:saved||id(),name:title.value,steps},false);
   await commit(b=>{
    const list=b.flows||[];
    ensure(list.some(x=>x.id===item.id)||list.length<30,'Лимит 30 шаблонов. Сначала удалите ненужный.');
    b.flows=[item,...list.filter(x=>x.id!==item.id)]
   });
   saved=item.id;changed(Boolean(source.value));notice('Шаблон сохранён без исходного текста')
  });
  const summary=node('div','','flow-summary');summary.setAttribute('role','status');
  const keep=btn('Сохранить правки',()=>record());
  const exportFile=btn('Скачать',()=>{
   const value=validatedOutput();
   return mangoSaveFile('Mango-flow.'+format,format==='csv'?'\uFEFF'+value:value,({json:'application/json',csv:'text/csv',txt:'text/plain'})[format])
  });
  const output=card(summary,out,trace,row(keep,exportFile,btn('В письмо',()=>draft373(title.value,validatedOutput())),btn('В анимацию',()=>openMotion374(validatedOutput()))),
   row(btn('В исходный текст',()=>{
    const value=validatedOutput();
    if(confirm('Заменить исходный текст результатом?')){source.value=value;invalidate();source.focus()}
   })));
  output.hidden=true;
  const examples=row(btn('Список задач',()=>load({name:'Список задач',steps:['clean','tasks','unique'],input:'TODO Обновить прайс\nЗапуск в мае\nTODO Проверить письма\nTODO Обновить прайс'})),
   btn('Прайс в JSON',()=>load({name:'Проверка прайса',steps:['csv'],input:'Артикул;Товар;Цена\n001;Альбом;400\n002;Блокнот;250'})));
  const work=card(heading,note('До 8 локальных шагов. Можно проверить результат без записи в историю.'),examples,name,stepList,count,choice,row(add,save));
  const entryBox=card(node('h3','Материал'),note('TXT или CSV в UTF-8 · до 60 000 знаков'),file,input,status,row(trial,run));
  root.append(work,entryBox,output,card(node('h3','Шаблоны'),library),card(node('h3','История'),log));
  function invalidate(){
   output.hidden=true;format='';trace.replaceChildren();changed(true);
   status.textContent=source.value.length+' / 60 000'
  }
  function setSteps(next){
   if(next.length)plan(next);
   steps=next;invalidate();draw()
  }
  function draw(){
   const terminal=steps.length&&plan(steps)!=='txt';
   count.textContent=steps.length+' / 8'+(steps.length?' · итог '+plan(steps).toUpperCase():'');
   stepList.replaceChildren();
   steps.forEach((key,i)=>{
    const move=(index)=>{
     const next=[...steps];next.splice(i,1);next.splice(index,0,key);setSteps(next)
    };
    const up=btn('↑',()=>move(i-1)),down=btn('↓',()=>move(i+1)),remove=btn('×',()=>setSteps(steps.filter((_,j)=>i!==j)));
    up.disabled=i===0;down.disabled=i===steps.length-1;
    for(const [el,caption] of [[up,'Поднять'],[down,'Опустить'],[remove,'Удалить']])el.setAttribute('aria-label',caption+' шаг '+(i+1));
    const line=node('div','','flow-step');
    line.append(node('span',(i+1)+'. '+labels[key]),up,down,remove);stepList.append(line)
   });
   const valid=Object.keys(labels).filter(k=>!steps.includes(k));
   selector.replaceChildren(...valid.map(k=>new Option(labels[k],k)));
   add.disabled=selector.disabled=Boolean(terminal)||steps.length===8;
   trial.disabled=run.disabled=save.disabled=!steps.length;
   if(terminal)count.textContent+=' · завершающее преобразование';
   if(!steps.length)count.textContent+=' · добавьте первый шаг'
  }
  function load(x){
   if(!leave())return;
   title.value=x.name;steps=[...x.steps];saved=x.input===undefined?x.id:'';
   source.value=x.input??source.value;
   invalidate();draw();changed(!x.at&&!!source.value);
   if(x.at)show(x.result,x.fmt,'Версия из истории');
   work.scrollIntoView({block:'start'})
  }
  function validatedOutput(){
   const text=material(result.value);
   if(format==='json')checkedJson(text);
   if(format==='csv')return apply('table',text);
   ensure(format==='txt'||format==='json','Выполните сценарий заново');
   return text
  }
  async function commit(change){
   ensure(!busy,'Дождитесь окончания сохранения');
   busy=true;const previous=root.inert;root.inert=true;
   try{await persist(change);if(work.isConnected)drawLibrary()}
   finally{busy=false;root.inert=previous}
  }
  async function record(){
   const item=entry({id:id(),name:title.value,steps,input:source.value,result:validatedOutput(),fmt:format,at:new Date().toISOString()},true);
   await commit(b=>{
    ensure((b.runs||[]).length<12,'В истории 12 записей. Удалите ненужную версию после экспорта.');
    b.runs=[item,...(b.runs||[])]
   });
   result.value=item.result;changed(false);summary.textContent='Сохранено в истории · '+format.toUpperCase()
  }
  function show(text,fmt,caption){
   format=fmt;output.hidden=false;result.value=text;trace.replaceChildren();
   summary.textContent=caption+' · '+fmt.toUpperCase()+' · '+text.length+' зн.';
   const before=source.value.split('\n'),after=text.split('\n');
   if(fmt==='txt'&&before.length===after.length&&before.length<=500){
    const indices=before.map((v,i)=>v!==after[i]?i:-1).filter(i=>i!==-1);
    if(indices.length&&indices.length<=60&&steps.every(k=>['plain','voice','clean'].includes(k))){
     trace.append(note('Снимите отметку, чтобы вернуть исходную строку.'));
     const final=after.slice();
     for(const i of indices){
      const label=node('label','','flow-choice'),box=node('input'),pair=node('span');
      box.type='checkbox';box.checked=true;
      pair.append(node('del',before[i]),node('ins',after[i]));label.append(box,pair);trace.append(label);
      box.onchange=()=>{final[i]=box.checked?after[i]:before[i];result.value=final.join('\n');changed(true)}
     }
    }
   }
  }
  async function execute(saveRun){
   const {result,fmt}=compose(steps,source.value);
   show(result,fmt,saveRun?'Результат':'Проба · без записи');
   if(saveRun)await record();
   output.scrollIntoView({block:'nearest'})
  }
  function drawLibrary(){
   const empty=(el,arr,msg)=>el.replaceChildren(...(arr.length?[]:[note(msg)]));
   for(const [key,box,emptyLabel] of [['flows',library,'Пока нет сохранённых шаблонов'],['runs',log,'Выполненные сценарии появятся здесь']]){
    const list=data()[key]||[];empty(box,list,emptyLabel);
    for(const v of list){
     const open=btn(v.name,()=>load(v),'mcard');
     open.append(node('small',(v.at?new Date(v.at).toLocaleString('ru')+' · ':'')+v.steps.map(x=>labels[x]).join(' → ')));
     const remove=btn('Удалить',async()=>{
      if(!confirm('Удалить «'+v.name+'»?'))return;
      await commit(b=>{b[key]=b[key].filter(x=>x.id!==v.id)});
      if(saved===v.id)saved=''
     },'bad');
     remove.setAttribute('aria-label','Удалить · '+v.name);box.append(row(open,remove))
    }
   }
  }
  source.oninput=invalidate;title.oninput=()=>changed(true);
  result.oninput=()=>{trace.replaceChildren();changed(true);summary.textContent='Ручная правка · '+result.value.length+' зн.'};
  file.onchange=guard(async()=>{
   const f=file.files[0];file.value='';
   if(!f)return;
   ensure(/\.(csv|txt)$/i.test(f.name)&&f.size<=240000,'Откройте TXT или CSV до 60 000 знаков');
   const text=material(new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer()));
   if(!file.isConnected||source.value&&!confirm('Заменить текущий материал содержимым файла?'))return;
   source.value=text;invalidate();
   if(/\.csv$/i.test(f.name)){steps=['csv'];saved='';title.value='Проверка таблицы';draw()}
  });
  draw();drawLibrary()
 }
 return {mount,validatedBackup}
})();
