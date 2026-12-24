'use strict';
// File bytes never pass through HTML and incoming documents are never executed.
const block64=1024*1024;
function encodePart(data){
 let tmp='';for(let i=0;i<data.length;i+=32768)tmp+=String.fromCharCode(...data.subarray(i,i+32768));
 return btoa(tmp)
}
const fingerprint=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
async function downloadFrom(space,name,entry){
 const bytes=new Uint8Array(entry[1]);
 for(let offset=0;offset<entry[1];offset+=block64){
  let part=Uint8Array.from(atob((await space({op:'fetch',name,offset})).data),c=>c.charCodeAt(0));
  if(part.length!==Math.min(block64,entry[1]-offset))throw Error('Повторите получение');
  bytes.set(part,offset)
 }
 if(await fingerprint(bytes)!==entry[0])throw Error('Файл изменился. Сверьте список ещё раз.');
 return bytes
}
async function uploadTo(space,name,base,file){
 if(file.size>134217728)throw Error('Размер больше 128 МиБ');
 const bytes=new Uint8Array(await file.arrayBuffer()),hash=await fingerprint(bytes);
 for(let offset=0;offset<bytes.length||!offset;offset+=block64){
  const r=await space({op:'publish',name,base,hash,size:bytes.length,offset,data:encodePart(bytes.subarray(offset,offset+block64))});
  if(r.ok)return;
  if(r.offset!==offset+block64)throw Error('Не удалось передать блок')
 }
 throw Error('Передача прервалась')
}
async function folders(selected='Shared'){
 const info=await syncCall('library'),meta=await syncCall('status');
 const send=d=>syncCall(d.op,d);
 const all=Object.entries(info.items);
 const list=el('div','stack'),folder=select(meta.spaces.map(k=>[k,k+' · '+all.filter(([n])=>n.startsWith(k+'/')).length]),selected);
 const filter=input('','search','Найти файл');
 const drawList=()=>{
  const prefix=folder.value+'/';
  const items=all.filter(([n])=>n.startsWith(prefix)&&n.toLowerCase().includes(filter.value.toLowerCase()));
  list.replaceChildren();
  if(!items.length)list.append(sub('Здесь пока нет файлов. Сохраните документ в папку приложения или добавьте его ниже.'));
  for(const [name,v] of items.slice(0,150)){
   const download=btn('Получить',async()=>{
    const a=el('a','');a.download=name.split('/').at(-1);a.href=URL.createObjectURL(new Blob([await downloadFrom(send,name,v)]));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
   });
   list.append(panel(title(name.slice(prefix.length)),sub(v[1].toLocaleString('ru')+' байт · '+v[0].slice(0,12)),row(download,btn('В архив',async()=>{
    if(!confirm('Убрать '+name+' у подключённых устройств и сохранить в архиве на ПК?'))return;
    await send({op:'archive',base:v[0],name,hash:''});return folders(folder.value)
   }))))
  }
  if(items.length>150)list.append(sub('Показаны первые 150 файлов. Уточните поиск.'))
 };
 folder.onchange=filter.oninput=drawList;drawList();
 const add=picker('',async file=>{
  const target=folder.value,name=target+'/'+file.name,old=info.items[name]?.[0]||'';
  if(old&&!confirm('Обновить файл? Прежняя версия останется в архиве.'))return;
  await uploadTo(send,name,old,file);return folders(target)
 });
 const hist=el('details','stack',el('summary','','Архив · последние 100 изменений'));
 for(const v of info.history)hist.append(row(sub(v.name+' · '+v.time),btn('Восстановить',async()=>{await syncCall('restore',{key:v.key});return folders(v.name.split('/')[0])})));
 popup('Папки приложений',row(tag(meta.name),tag(all.length+' файлов'),btn('К профилю',account)),sub('Сохраняйте проекты и экспорт приложений в эти папки. Доступ другим устройствам выдаётся отдельно по QR.'),pre(info.path),
 row(btn('Использовать для приложений',async()=>{await syncCall('select');show('Выбран профиль для запуска Web Agent')}),btn('Сохранить отчёт Мастерской',async()=>{await syncCall('resultfile');return folders('Workshop')})),
 grid(field('Приложение',folder),field('Поиск',filter)),panel(field('Добавить файл до 128 МиБ',add),sub('Пропущено неподдерживаемых файлов и ссылок — '+info.skips)),row(btn('Обновить список',()=>folders(folder.value))),list,hist)
}
function rightsPanel(spaces){
 const all=input('','checkbox'),checks=spaces.map(k=>[k,input('','checkbox')]);
 all.onchange=()=>{for(const [,c] of checks)c.checked=all.checked};
 const choices=el('details','stack',el('summary','','Папки приложений · выбрать доступ'),sub('Доступ к текущим и будущим файлам профиля, включая вложенные папки. Редактор может передавать новые версии и переносить файлы в архив.'),el('label','check',all,'Все папки этого профиля'));
 const box=el('div','perms');
 for(const [k,c] of checks){c.onchange=()=>all.checked=checks.every(([,n])=>n.checked);box.append(el('label','check',c,k))}
 choices.append(box);
 return {choices,selected:()=>checks.filter(([,c])=>c.checked).map(([k])=>k)}
}
