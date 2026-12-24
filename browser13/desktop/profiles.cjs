'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {randomUUID} = require('node:crypto');
const {write} = require('./library.cjs');
const {webURL} = require('./core.cjs');

const defaults = {personal:'Личный', work:'Работа', dev:'Разработка', creative:'Творчество'};
const intervals = [0, 5, 15, 30, 60];
const valid = id => typeof id==='string' && (Object.hasOwn(defaults,id) || /^[a-f0-9-]{36}$/.test(id));
const label = (text,max) => {
  if(typeof text!=='string'||!text.trim()||text.length>max)throw Error('Проверьте название');
  return text.trim();
};
function profile(id,name){
  return {id,name,minutes:15,extensions:[]};
}
class Profiles {
  constructor(home){
    this.home=home;
    this.file=path.join(home,'spaces-v13.json');
    if(fs.existsSync(this.file)){
      this.data=JSON.parse(fs.readFileSync(this.file,'utf8'));
      const {spaces,active,marks}=this.data;
      if(!Array.isArray(spaces)||!spaces.some(s=>s.id===active)||new Set(spaces.map(s=>s.id)).size!==spaces.length||
         spaces.some(s=>!valid(s.id)||!intervals.includes(s.minutes)||!Array.isArray(s.extensions))||
         !Array.isArray(marks)||marks.some(m=>!webURL(m.url)))throw Error('Не удалось прочитать профили. Исходный файл сохранён.');
    }else{
      this.data={spaces:Object.entries(defaults).map(([id,name])=>profile(id,name)),active:'personal',marks:[]};
    }
  }
  get(id=this.data.active){
    const s=this.data.spaces.find(s=>s.id===id);
    if(!s)throw Error('Неизвестный профиль');
    return s;
  }
  dir(id){
    this.get(id);
    const dir=id==='personal'?this.home:path.join(this.home,'spaces',id);
    fs.mkdirSync(dir,{recursive:true,mode:0o700});
    return dir;
  }
  partition(id){
    this.get(id);
    return id==='personal'?'persist:mango-sites':'persist:mango-'+id;
  }
  snapshot(){
    const {spaces,active,marks}=this.data;
    return {active,spaces:spaces.map(({id,name})=>({id,name})),minutes:this.get().minutes,
      marks:marks.filter(m=>!m.owner||m.owner===active)};
  }
  commit(fn){
    const next=structuredClone(this.data);
    const result=fn(next,next.spaces.find(s=>s.id===next.active));
    write(this.file,JSON.stringify(next));
    this.data=next;
    return result;
  }
  select(id){
    this.get(id);
    this.commit(d=>{d.active=id;});
  }
  named(name,create=false){
    name=label(name,32);
    if(this.data.spaces.some(s=>(create||s.id!==this.data.active)&&s.name.toLowerCase()===name.toLowerCase()))throw Error('Такой профиль уже есть');
    return this.commit((d,s)=>{
      if(!create){s.name=name;return s.id;}
      if(d.spaces.length>=20)throw Error('В Mango можно создать до 20 профилей');
      const id=randomUUID();
      d.spaces.push(profile(id,name));return id;
    });
  }
  idle(minutes){
    if(!intervals.includes(minutes))throw Error('Выберите время ожидания');
    this.commit((_d,s)=>{s.minutes=minutes;});
  }
  extensions(items){
    this.commit((_d,s)=>{s.extensions=items;});
  }
  bookmark({id,title,url,folder,shared}){
    const address=webURL(url);
    if(!address)throw Error('Нужна ссылка HTTP или HTTPS');
    if(id&&!this.snapshot().marks.some(m=>m.id===id))throw Error('Закладка недоступна');
    const m={id:id||randomUUID(),title:label(title,350),url:address,
      folder:folder?.trim()?label(folder,45):'Избранное',owner:shared===true?null:this.data.active};
    this.commit(d=>{
      const index=d.marks.findIndex(b=>b.id===id);
      if(index>=0)d.marks[index]=m;
      else{
        if(d.marks.length>=3000)throw Error('Не более 3000 закладок');
        d.marks.unshift(m);
      }
    });
  }
  remove(id){
    if(!this.snapshot().marks.some(m=>m.id===id))throw Error('Закладка недоступна');
    this.commit(d=>{d.marks=d.marks.filter(b=>b.id!==id);});
  }
}
module.exports={Profiles};
