'use strict';
const fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
const {digest,size}=require('./download.cjs');
const file=path.join(__dirname,'models','qwen.gguf');
const available=()=>fs.existsSync(file)&&fs.statSync(file).size===size;
let handle;
async function close(){
  const h=handle;handle=null;
  if(h)await h.close();
}
async function open(){
  await close();
  const h=await fs.promises.open(file,'r');
  try{
    const hash=createHash('sha256');
    for await(const part of h.createReadStream({autoClose:false,highWaterMark:1024*1024}))hash.update(part);
    if(hash.digest('hex')!==digest)throw Error('Модель не прошла проверку SHA-256. Распакуйте полную сборку заново.');
    handle=h;
    return size;
  }catch(e){await h.close();throw e;}
}
async function read({start,end}){
  if(!handle||!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||end>size||
      start>=end||end-start>32*1024*1024)throw Error('Недопустимый блок модели');
  const result=new Uint8Array(end-start);
  let offset=0;
  while(offset<result.length){
    const {bytesRead}=await handle.read(result,offset,result.length-offset,start+offset);
    if(!bytesRead)throw Error('Не удалось прочитать блок модели');
    offset+=bytesRead;
  }
  return result;
}
module.exports={available,open,read,close};
