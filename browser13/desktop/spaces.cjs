'use strict';
const path=require('node:path');
const {app}=require('electron');
const {Profiles}=require('./profiles.cjs');
const {Shelf}=require('./library.cjs');
const Browser=require('./browser.cjs');
const Addons=require('./addons.cjs');

class Spaces {
  constructor(home,win,send,shortcut){
    this.store=new Profiles(home);
    this.win=win;this.send=send;this.shortcut=shortcut;
    this.open=new Map();
    this.busy=false;
  }
  snapshot(){
    return {...this.store.snapshot(),extensions:this.current.addons.items};
  }
  async switchTo(id=this.store.data.active){
    let target=this.open.get(id);
    if(!target){
      const dir=this.store.dir(id);
      const shelf=new Shelf(dir);
      const browser=new Browser(this.win,path.join(dir,'tabs-v1.json'),(topic,value)=>{
        if(browser.foreground)this.send(topic,value);
      },this.shortcut,this.store.partition(id));
      const addons=new Addons(browser.session,this.store.get(id).extensions);
      await addons.restore();
      target={browser,shelf,addons};
      this.open.set(id,target);
    }
    if(this.current!==target){
      if(this.current){
        this.current.browser.save();
        this.store.select(id);
        this.current.browser.suspend();
      }
      this.current=target;
      target.browser.activate();
    }
    return target;
  }
  async change({action,value},switchProfile){
    if(this.busy)throw Error('Подождите окончания операции с профилем');
    this.busy=true;
    try{
      switch(action){
        case 'select':await switchProfile(value);break;
        case 'create':await switchProfile(this.store.named(value,true));break;
        case 'rename':this.store.named(value);break;
        case 'idle':this.store.idle(value);break;
        case 'bookmark':this.store.bookmark(value);break;
        case 'remove':this.store.remove(value);break;
        case 'install':case 'enable':case 'disable':case 'forget':
          await this.current.addons.edit(action,value,this.win);
          this.store.extensions(this.current.addons.items);break;
        default:throw Error('Неизвестная операция с профилем');
      }
      return this.snapshot();
    }finally{this.busy=false;}
  }
  stats(){
    const stats=[...this.open.values()].map(x=>x.browser.stats());
    return {mb:Math.round(app.getAppMetrics().reduce((s,p)=>s+p.memory.workingSetSize,0)/1024),
      total:stats.reduce((n,t)=>n+t.total,0),loaded:stats.reduce((n,t)=>n+t.loaded,0)};
  }
  async sleep(force){
    if(this.sleeping)return 0;
    this.sleeping=true;
    let total=0;
    try{
      for(const [id,{browser}] of this.open){
        const {minutes}=this.store.get(id);
        if(minutes||force)total+=await browser.sleep(force,minutes);
      }
      return total;
    }finally{this.sleeping=false;}
  }
  flush(){
    for(const {browser} of this.open.values())browser.save();
  }
  shutdown(){
    for(const {browser} of this.open.values())browser.shutdown();
  }
}
module.exports=Spaces;
