/* One transaction for the complete snapshot. No background network replication. */
(function(){
'use strict';
const api='/agent/api/business322', format='mango-business-322';
const native=window.MangoBiz;
const textFields='kind direction number date dueDate supplier inn kpp bik account corrAccount vatRate declaredTotal paid notes source'.split(' ');
const itemFields=['name','qty','unit','price','discount'];
const uuid=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
const check=(x,msg='Копия содержит повреждённые данные. Изменения отменены.')=>{if(!x)throw Error(msg)};
const initial=()=>({format,docs:[],files:[]});
let current,revision,addon=false,busy=false;
const sizeLimit=12*1024*1024;
function validate(obj) {
  check(obj&&obj.format===format&&Array.isArray(obj.docs)&&Array.isArray(obj.files)&&Object.keys(obj).length===3);
  const ids=new Set(),key=s=>typeof s==='string'&&/^[a-f0-9]{32}$/.test(s);
  for(const group of ['docs','files']){
    check(obj[group].length<=5000,'Лимит — 5000 записей каждого типа.');
    for(const r of obj[group]){
      check(r&&key(r.id)&&key(r.rev)&&!ids.has(r.id)&&Array.isArray(r.history)&&r.history.length<=32&&r.history.every(key));
      check(typeof r.archived==='boolean'&&Number.isSafeInteger(r.updated)&&r.updated>0&&r.updated<=8640000000000000);
      ids.add(r.id);
      if(group==='files'){
        check(typeof r.name==='string'&&r.name.length>0&&r.name.length<=512&&typeof r.markdown==='string'&&r.markdown.length<=2000000&&r.markdown.trim());
      }else{
        check(textFields.every(k=>typeof r[k]==='string'&&r[k].length<=(k==='notes'?20000:512)));
        check(typeof r.vatIncluded==='boolean'&&typeof r.stock==='boolean'&&Array.isArray(r.items)&&r.items.length<=500);
        for(const line of r.items)check(line&&itemFields.every(k=>typeof line[k]==='string'&&line[k].length<=512));
        const result=BizLedger.validate(r);
        check(result.errors.length===0,'Ошибка в документе '+r.number+'. '+result.errors.slice(0,3).join(' '));
      }
    }
  }
  check(new Blob([JSON.stringify(obj)]).size<=sizeLimit,'Больше 12 МиБ данных. Выгрузите материалы и освободите место в библиотеке.');
  return obj;
}
async function request(path,options={}) {
  let response;
  try{
    response=await fetch(api+path,{...options,headers:{'X-Mango':'1',...options.headers},cache:'no-store',redirect:'error'});
  }catch{throw Error('Нет связи с локальным Mango. Проверьте, запущен ли сервер на этом ПК.')}
  let data;
  try{data=await response.json()}catch{throw Error('Сервер вернул неверный ответ. Проверьте версию приложения.')}
  check(response.ok,data.detail||'Операция завершилась с ошибкой.');return data;
}
async function open(){
  if(native){
    const raw=native.read();
    check(typeof raw==='string','Не удалось прочитать локальную базу. Запись заблокирована.');
    current=validate(raw?JSON.parse(raw):initial());
  }else{
    const data=await request('');
    current=validate(data.state);revision=data.revision;addon=data.markitdown;
  }
}
async function commit(next) {
  check(current&&!busy,'Дождитесь сохранения данных.');
  busy=true;
  try{
    const raw=JSON.stringify(validate(next));
    if(native)check(native.write(raw)===true,'База изменилась или недоступна. Проверьте место и откройте раздел повторно.');
    else {
      const result=await request('',{method:'POST',headers:{'If-Match':String(revision),'Content-Type':'application/json'},body:raw});
      revision=result.revision;
    }
    current=next;
  }finally{busy=false}
}
function version(record,old) {
  return {...record,id:old?old.id:uuid(),rev:uuid(),updated:Date.now(),
    history:old?[old.rev,...old.history].slice(0,32):[],archived:!!record.archived};
}
async function save(group,record) {
  const data=current[group],old=data.find(r=>r.id===record.id);
  check(!record.id||old&&old.rev===record.rev,'Данные изменились. Откройте запись заново.');
  if(group==='docs'&&!record.archived){
    const {errors}=BizLedger.validate(record,current.docs.filter(r=>!r.archived));
    check(!errors.length,errors.join('\n'));
    const issue=window.MangoOps?.validateBill?.(record);
    check(!issue,issue);
  }
  const row=version(record,old);
  await commit({...current,[group]:[row,...data.filter(r=>r.id!==row.id)]});
  return row;
}
async function purgeText(row){
  check(current.files.includes(row)&&row.archived,'Повторно откройте текст в архиве.');
  check(!current.docs.some(d=>d.source===row.id),'С этим текстом связан документ в реестре или архиве. Удаление заблокировано.');
  await commit({...current,files:current.files.filter(r=>r!==row)});
}
async function addFiles(files){
  const insert=[],existing=new Map();
  for(const row of current.files)if(!row.archived)existing.set(row.name+'\n'+row.markdown,row);
  for(const file of files){
    const key=file.name+'\n'+file.markdown;
    if(!existing.has(key)){
      const row=version({name:file.name,markdown:file.markdown});
      existing.set(key,row);insert.push(row);
    }
  }
  if(insert.length)await commit({...current,files:[...insert,...current.files]});
  return insert.length;
}
// Prevent a 32.2/32.3 client silently importing a 32.4-only backup as RUB.
// This marker only changes the exported file, never an existing SQLite row.
const portable='mango-business-324';
function backup(){
  const extended=current.docs.some(d=>BizLedger.currency(d)!=='RUB'||d.purchaseId||BizLedger.region(d)!=='RU');
  return JSON.stringify(extended?{...current,format:portable}:current);
}
function mergePlan(incoming){
  if(incoming?.format===portable)incoming={...incoming,format};
  validate(incoming);
  const next={format,docs:current.docs.slice(),files:current.files.slice()};
  const stats={added:0,updated:0,skipped:0,conflicts:[]};
  for(const group of ['docs','files']){
    const arr=next[group],index=new Map(arr.map((r,i)=>[r.id,i]));
    for(const item of incoming[group]){
      const pos=index.get(item.id),old=arr[pos];
      const name=group==='docs'?item.supplier+' № '+item.number:item.name;
      if(old){
        if(old.rev===item.rev){
          check(JSON.stringify(old)===JSON.stringify(item),'Различные данные с одной версией. Импорт отменён.');
          stats.skipped++;continue;
        }
        if(old.history.includes(item.rev)){stats.skipped++;continue}
        if(!item.history.includes(old.rev)){stats.conflicts.push(name);continue}
      }
      if(group==='docs'&&!item.archived&&BizLedger.validate(item,arr.filter(r=>!r.archived)).errors.length){
        stats.conflicts.push(name);continue;
      }
      if(group==='files'&&!old&&arr.some(r=>r.name===item.name&&r.markdown===item.markdown&&r.archived===item.archived)){stats.skipped++;continue}
      if(old){arr[pos]=item;stats.updated++}else{arr.push(item);stats.added++}
    }
    arr.sort((a,b)=>b.updated-a.updated);
  }
  validate(next);
  const source=current;
  return {stats,apply:async()=>{check(source===current,'Содержимое изменилось. Повторите импорт.');await commit(next)}};
}
window.BizStore={open,save,backup,addFiles,purgeText,mergePlan,validate,textFields,itemFields,request,
  get native(){return !!native},get addon(){return addon}, get data(){return current}};
})();
