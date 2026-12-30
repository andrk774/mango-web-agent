/* Local, uncompressed ZIP32 archives. Source paths are never stored. */
'use strict';
globalThis.MangoGuardZip376=(()=>{
 const MAX_FILES=128,MAX_BYTES=11*1024*1024;
 const utf8=new TextEncoder();
 const key=name=>name.normalize('NFC').toUpperCase();
 function validate(items){
  if(!Array.isArray(items)||items.length>MAX_FILES)throw Error('Выберите до 128 файлов.');
  const names=new Set();
  let total=0;
  for(const item of items){
   const name=item?.name,size=item?.size;
   if(typeof name!=='string'||!name||name.length>255||utf8.encode(name).length>255||
      /[\\/:*?"<>|\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069\ufffd]|[. ]$/.test(name)||
      /^(?:CON|NUL|PRN|AUX|CONIN\$|CONOUT\$|(?:COM|LPT)[1-9¹²³]) *(?:\.|$)/i.test(name))
    throw Error('Переименуйте файл. Нужно безопасное имя без пути длиной до 255 байт.');
   if(names.has(key(name)))throw Error('Повторяется имя «'+name+'». Для копии нужны уникальные имена.');
   names.add(key(name));
   if(!Number.isSafeInteger(size)||size<0||(total+=size)>MAX_BYTES)
    throw Error('Общий размер файлов для копии не должен превышать 11 МиБ.');
  }
 }

 const table=Uint32Array.from({length:256},(_,value)=>{
  for(let i=0;i<8;i++)value=(value>>>1)^((value&1)?0xedb88320:0);
  return value;
 });
 function crc32(data){
  let crc=0xffffffff;
  for(let i=0;i<data.length;i++)crc=table[(crc^data[i])&255]^(crc>>>8);
  return (crc^0xffffffff)>>>0;
 }

 function writer(){
  const local=[],central=[];
  let offset=0,length=0;
  function add(name,bytes,modified){
   const path=utf8.encode(name);
   // ZIP method 0, UTF-8 filename, local DOS timestamp. Header fields
   // from "version needed" through "extra length" are shared by both records.
   const stamp=new Date(modified);
   const valid=stamp.getFullYear()>=1980&&stamp.getFullYear()<=2107;
   const header=new DataView(new ArrayBuffer(30));
   header.setUint32(0,0x04034b50,true);
   header.setUint16(4,20,true);
   header.setUint16(6,0x0800,true);
   header.setUint16(10,valid?stamp.getHours()<<11|stamp.getMinutes()<<5|stamp.getSeconds()>>1:0,true);
   header.setUint16(12,valid?(stamp.getFullYear()-1980)<<9|(stamp.getMonth()+1)<<5|stamp.getDate():33,true);
   header.setUint32(14,crc32(bytes),true);
   header.setUint32(18,bytes.length,true);
   header.setUint32(22,bytes.length,true);
   header.setUint16(26,path.length,true);
   local.push(header.buffer,path,bytes);
   const record=new DataView(new ArrayBuffer(46));
   record.setUint32(0,0x02014b50,true);
   record.setUint16(4,20,true);
   new Uint8Array(record.buffer,6,26).set(new Uint8Array(header.buffer,4));
   record.setUint32(42,offset,true);
   central.push(record.buffer,path);
   offset+=header.byteLength+path.length+bytes.length;
   length+=record.byteLength+path.length;
  }
  function finish(){
   const end=new DataView(new ArrayBuffer(22));
   end.setUint32(0,0x06054b50,true);
   end.setUint16(8,central.length/2,true);
   end.setUint16(10,central.length/2,true);
   end.setUint32(12,length,true);
   end.setUint32(16,offset,true);
   return new Blob([...local,...central,end.buffer],{type:'application/zip'});
  }
  return {add,finish};
 }

 async function collect(files,archive){
  const list=Array.from(files);
  validate(list);
  const manifest=[];
  for(const file of list){
   const {name,size,lastModified}=file;
   const data=new Uint8Array(await file.arrayBuffer());
   if(data.length!==size)throw Error('Размер файла изменился. Выберите его ещё раз.');
   const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',data));
   const hash=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
   manifest.push({name,size,hash});
   if(archive)archive.add('files/'+name,data,lastModified);
  }
  return manifest;
 }

 async function create(files){
  const archive=writer(),manifest=await collect(files,archive);
  if(!manifest.length)throw Error('Сначала выберите файлы для копии.');
  archive.add('index.json',utf8.encode(JSON.stringify(manifest)),Date.now());
  return {blob:archive.finish(),manifest};
 }

 async function compare(files,manifest){
  validate(manifest);
  const previous=new Map();
  for(const item of manifest){
   if(typeof item.hash!=='string'||!/^[a-f0-9]{64}$/.test(item.hash))
    throw Error('Контрольная таблица повреждена.');
   previous.set(key(item.name),item);
  }
  const added=[],changed=[];
  let same=0;
  for(const item of await collect(files)){
   const k=key(item.name),old=previous.get(k);
   if(!old)added.push(item.name);
   else if(item.hash!==old.hash||item.size!==old.size)changed.push(item.name);
   else same++;
   previous.delete(k);
  }
  return {added,changed,removed:Array.from(previous.values(),row=>row.name),same};
 }
 // Recognise Mango copies, including 37.x. Check only bounded, stored entries
 // against the copy's own index. This does not authenticate the sender.
 async function checkedCopy(entries){
  const index=entries.find(entry=>entry.name==='index.json');
  if(!index||!entries.some(entry=>entry.name.startsWith('files/')))return 0;
  if(entries.length>MAX_FILES+1||!index.stored||index.size>128*1024||
     entries.some(entry=>entry.flags!==0x0800||!entry.stored||entry.crc!==crc32(entry.stored)))
    throw Error('Неподдерживаемая опись Mango.');
  const manifest=MangoImport380.parseJSON(new TextDecoder('utf-8',{fatal:true}).decode(index.stored),128*1024);
  validate(manifest);
  const files=new Map(entries.map(entry=>[entry.name,entry]));
  if(manifest.length!==entries.length-1||files.size!==entries.length)throw Error('Проверьте состав копии.');
  for(const item of manifest){
   const file=files.get('files/'+item.name);
   if(!file?.stored||file.size!==item.size||file.stored.length!==item.size)
     throw Error('Проверьте размеры файлов в копии.');
   const sum=await crypto.subtle.digest('SHA-256',file.stored);
   const hash=Array.from(new Uint8Array(sum),b=>b.toString(16).padStart(2,'0')).join('');
   if(hash!==item.hash)throw Error('Опись не совпадает с файлами копии.');
  }
  return {manifest:manifest.map(({name,size,hash})=>({name,size,hash})),files};
 }
 async function verifyManifest(entries){
  const copy=await checkedCopy(entries);
  return copy?copy.manifest.length:0;
 }
 async function restore(file){
  const copy=await checkedCopy(await MangoImport380.readCopy(file));
  if(!copy)throw Error('Нужен ZIP, созданный в разделе «Защита» Mango.');
  const archive=writer();
  for(const item of copy.manifest){
   const entry=copy.files.get('files/'+item.name),{date,time}=entry;
   const modified=new Date(1980+(date>>>9),((date>>>5)&15)-1,date&31,time>>>11,(time>>>5)&63,(time&31)*2);
   archive.add('files/'+item.name,entry.stored,modified);
  }
  archive.add('index.json',utf8.encode(JSON.stringify(copy.manifest)),Date.now());
  return {blob:archive.finish(),manifest:copy.manifest};
 }
 // Only the freshly generated, fixed Office parts supplied by documents381.js.
 function office(parts){
  const archive=writer();
  for(const [name,body] of Object.entries(parts)){
   if(!['[Content_Types].xml','_rels/.rels','word/document.xml'].includes(name))throw Error('Недопустимая часть DOCX.');
   archive.add(name,utf8.encode(body),Date.now());
  }
  return archive.finish();
 }
 return {create,compare,verifyManifest,restore,office,crc32};
})();
