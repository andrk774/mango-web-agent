'use strict';
const {dialog}=require('electron');
const fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
function manifest(dir){
  const file=path.join(dir,'manifest.json');
  if(!fs.existsSync(file)||fs.statSync(file).size>2**20)throw Error('Укажите папку с manifest.json');
  const raw=fs.readFileSync(file);
  const m=JSON.parse(raw.toString('utf8'));
  if(m.manifest_version!==3||typeof m.name!=='string')throw Error('Требуется распакованное расширение Manifest V3');
  const grants=[...(m.permissions||[]),...(m.host_permissions||[]),...(m.content_scripts||[]).flatMap(s=>s.matches||[])];
  return {name:m.name.slice(0,100),hash:createHash('sha256').update(raw).digest('hex'),grants:[...new Set(grants)].join(', ')};
}
class Addons {
  constructor(session,items){
    this.api=session.extensions;
    this.items=items.map(item=>({...item}));
  }
  async load(item){
    try{
      if(manifest(item.path).hash!==item.hash)throw Error('Манифест изменился. Подключите расширение заново.');
      const ext=await this.api.loadExtension(item.path,{allowFileAccess:false});
      item.id=ext.id;item.name=ext.name;item.version=ext.version;delete item.error;
    }catch(e){item.error=e.message;}
  }
  async restore(){
    for(const item of this.items)if(item.enabled)await this.load(item);
  }
  async install(win){
    const result=await dialog.showOpenDialog(win,{title:'Распакованное расширение Chromium',properties:['openDirectory']});
    if(result.canceled)return;
    const dir=result.filePaths[0];
    if(this.items.some(i=>i.path===dir))throw Error('Эта папка уже подключена');
    const {name,hash,grants}=manifest(dir);
    const ok=await dialog.showMessageBox(win,{type:'warning',message:'Подключить «'+name+'» в текущем профиле?',
      detail:dir+'\n\nЗапрошенный доступ — '+(grants||'не указан')+'\n\nРасширение может читать и менять страницы. Доверяйте только проверенным папкам и их обновлениям.',
      buttons:['Отмена','Подключить'],defaultId:0,cancelId:0});
    if(ok.response!==1)return;
    const item={name,path:dir,hash,enabled:true};
    await this.load(item);
    if(item.error)throw Error(item.error);
    this.items.push(item);
  }
  async edit(action,index,win){
    if(action==='install')return this.install(win);
    const item=this.items[index];
    if(!Number.isInteger(index)||!item)throw Error('Расширение не найдено');
    if(action==='enable'){
      if(!item.enabled||item.error){item.enabled=true;await this.load(item);}
    }else if(action==='disable'||action==='forget'){
      if(item.enabled&&!item.error)this.api.removeExtension(item.id);
      item.enabled=false;
      if(action==='forget')this.items.splice(index,1);
    }else throw Error('Неизвестное действие');
  }
}
module.exports=Addons;
