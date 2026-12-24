'use strict';
const fs=require('node:fs');
const {randomUUID,createHash}=require('node:crypto');
const {pipeline}=require('node:stream/promises');
const {Transform}=require('node:stream');
const url='https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/91cad51170dc346986eccefdc2dd33a9da36ead9/qwen2.5-1.5b-instruct-q4_k_m.gguf';
const digest='6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e';
const size=1117320736;
async function saveModel(body,output,progress){
  if(!output.toLowerCase().endsWith('.gguf'))throw Error('Укажите расширение .gguf');
  if(fs.existsSync(output))throw Error('Выберите новое имя файла, чтобы сохранить имеющуюся модель.');
  const tmp=output+'.'+randomUUID()+'.part';
  const hash=createHash('sha256');
  let bytes=0,percent=-1;
  const meter=new Transform({transform(chunk,_,cb){
    bytes+=chunk.length;
    if(bytes>size)return cb(Error('Неверный размер файла'));
    hash.update(chunk);
    const n=Math.floor(bytes*100/size);
    if(n!==percent){percent=n;progress(n);}
    cb(null,chunk);
  }});
  const cleanup=()=>{try{fs.unlinkSync(tmp);}catch{}};
  process.once('exit',cleanup);
  try{
    await pipeline(body,meter,fs.createWriteStream(tmp,{flags:'wx',mode:0o600}));
    if(bytes!==size||hash.digest('hex')!==digest)throw Error('Контрольная сумма модели не совпала.');
    if(fs.existsSync(output))throw Error('Файл уже существует');
    await fs.promises.rename(tmp,output);
  }finally{process.removeListener('exit',cleanup);cleanup();}
}
module.exports={saveModel,url,digest,size};
