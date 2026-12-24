'use strict';
const fs=require('node:fs'), path=require('node:path'),crypto=require('node:crypto');
const {webURL}=require('./core.cjs');
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const LIMIT=16*1024*1024, header=Buffer.from('MANGO01');
function write(file,data){
  const t=file+'.'+crypto.randomUUID()+'.tmp';
  fs.writeFileSync(t,data,{mode:0o600,flag:'wx',flush:true});
  fs.renameSync(t,file);
}
function check(items){
  if(!Array.isArray(items)||items.length>25000)throw Error('Неверный формат полки или слишком много записей');
  for(const n of items){
    if(!n||!uuid.test(n.id)||!Number.isSafeInteger(n.time)||n.time<0||n.time>8640000000000000||
       typeof n.title!=='string'||!n.title||n.title.length>350||typeof n.text!=='string'||n.text.length>60000||
       typeof n.url!=='string'||(n.url&&!webURL(n.url))||typeof n.deleted!=='boolean')throw Error('Повреждена запись полки');
  }
  if(Buffer.byteLength(JSON.stringify(items))>LIMIT)throw Error('Полка заполнена (16 МиБ). Сократите несколько заметок.');
  return items;
}
function merge(...lists){
  const result=new Map();
  for(const list of lists)for(const n of check(list)){
    const old=result.get(n.id);
    if(!old||old.time<n.time||(old.time===n.time&&JSON.stringify(old)<JSON.stringify(n)))result.set(n.id,n);
  }
  return check([...result.values()].sort((a,b)=>a.id.localeCompare(b.id)));
}
class Shelf {
  constructor(dir) {
    this.file=path.join(dir,'shelf-v1.json');
    const data=fs.existsSync(this.file)?JSON.parse(fs.readFileSync(this.file,'utf8')):{device:crypto.randomUUID(),items:[]};
    if(!uuid.test(data.device))throw Error('Не удалось прочитать идентификатор полки');
    this.device=data.device;this.items=check(data.items);
  }
  commit(items) {
    check(items);
    write(this.file,JSON.stringify({device:this.device,items}));
    this.items=items;
  }
  put({id,title,text='',url=''},deleted=false) {
    const old=this.items.find(x=>x.id===id);
    if(id&&!old)throw Error('Заметка не найдена');
    if(deleted&&!old)throw Error('Заметка не найдена');
    if(url&&!webURL(url))throw Error('Укажите ссылку с https:// или http://');
    const n={id:old?.id||crypto.randomUUID(),time:Math.max(Date.now(),(old?.time||0)+1),deleted,
      title:deleted?'Удалено':String(title||'').trim(),text:deleted?'':String(text),url:deleted?'':webURL(url)};
    if(!n.title)throw Error('Введите название');
    this.commit(merge(this.items,[n]));return n;
  }
}
function keyFor(pass,salt){
  return new Promise((res,rej)=>crypto.scrypt(pass,salt,32,{N:32768,r:8,p:1,maxmem:64*1024*1024},(err,key)=>err?rej(err):res(key)));
}
class Sync {
  constructor(dir,pass){
    if(typeof pass!=='string'||pass.length<10||pass.length>500)throw Error('Введите пароль длиной от 10 символов');
    this.dir=dir;this.pass=pass;this.keys=new Map();this.salt=crypto.randomBytes(16);
  }
  async key(salt){
    const id=salt.toString('hex');
    if(!this.keys.has(id))this.keys.set(id,await keyFor(this.pass,salt));
    return this.keys.get(id);
  }
  async encode(items){
    const iv=crypto.randomBytes(12);
    const cipher=crypto.createCipheriv('aes-256-gcm',await this.key(this.salt),iv);
    cipher.setAAD(header);
    const body=Buffer.concat([cipher.update(JSON.stringify(check(items)),'utf8'),cipher.final()]);
    return Buffer.concat([header,this.salt,iv,cipher.getAuthTag(),body]);
  }
  async decode(data){
    if(data.length<51||!data.subarray(0,7).equals(header))throw Error('Файл синхронизации не распознан');
    const key=await this.key(data.subarray(7,23));
    const decipher=crypto.createDecipheriv('aes-256-gcm',key,data.subarray(23,35));
    decipher.setAAD(header);decipher.setAuthTag(data.subarray(35,51));
    try{return check(JSON.parse(Buffer.concat([decipher.update(data.subarray(51)),decipher.final()]).toString('utf8')));}
    catch {throw Error('Неверный пароль или повреждённый файл. Полка не изменена.');}
  }
  async run(shelf){
    const files=fs.readdirSync(this.dir).filter(n=>n.endsWith('.mangoshelf')&&uuid.test(n.slice(0,-11)));
    if(files.length>20)throw Error('Слишком много устройств в папке');
    let combined=[],mine;
    const filename=shelf.device+'.mangoshelf';
    for(const name of files){
      const file=path.join(this.dir,name),stat=fs.lstatSync(file);
      if(!stat.isFile()||stat.size>LIMIT+51)throw Error('Недопустимый файл полки');
      let items=await this.decode(fs.readFileSync(file));
      if(name===filename)mine=items;
      combined=merge(combined,items);
    }
    await this.key(this.salt);
    if(this.cancelled)return;
    const union=merge(shelf.items,combined);
    if(JSON.stringify(union)!==JSON.stringify(shelf.items))shelf.commit(union);
    if(JSON.stringify(union)!==JSON.stringify(mine)){
      const data=await this.encode(union);
      if(!this.cancelled)write(path.join(this.dir,filename),data);
    }
  }
}
module.exports={write,merge,Shelf,Sync};
