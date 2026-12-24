'use strict';
const {WebContentsView,Menu,session,dialog,shell}=require('electron');
const {webURL,address}=require('./core.cjs');
const {write}=require('./library.cjs');
const fs=require('node:fs');
class Browser {
  constructor(win,file,send,shortcut,partition){
    this.win=win;this.file=file;this.send=send;this.shortcut=shortcut;
    this.tabs=[];this.seq=0;this.closed=[];this.active=null;this.bounds=null;
    this.session=session.fromPartition(partition);
    this.foreground=false;
    this.session.setPermissionRequestHandler((_wc,_type,cb)=>cb(false));
    this.session.setPermissionCheckHandler(()=>false);
    this.session.setDevicePermissionHandler(()=>false);
    this.session.on('will-download',(_evt,item)=>{
      item.on('done',(_,state)=>this.send('notice',state==='completed'?'Загружено в '+item.getSavePath():'Загрузка прервана'));
    });
    for(const candidate of [file,file+'.bak']){
      if(!fs.existsSync(candidate))continue;
      try{
        const state=JSON.parse(fs.readFileSync(candidate,'utf8'));
        if(!Array.isArray(state.tabs))throw Error('Неверный формат');
        for(const item of state.tabs.slice(0,40)){
          const t=this.add(webURL(item?.url),false,String(item?.title||'').slice(0,100));
          t.pinned=!!item?.pinned;
        }
        this.active=this.tabs[state.active]||this.tabs[0];
        this.closed=Array.isArray(state.closed)?state.closed.map(webURL).filter(Boolean).slice(-12):[];
        this.recovered=candidate!==file;
        break;
      }catch{
        this.tabs=[];
        if(candidate!==file||!fs.existsSync(file+'.bak'))throw Error('Файл вкладок повреждён. Данные сохранены на диске.');
      }
    }
    if(!this.tabs.length)this.add('',false);
    this.active ||= this.tabs[0];
  }
  activate(){
    this.foreground=true;
    for(const t of this.tabs)t.view?.webContents.setAudioMuted(false);
    this.change(false);
  }
  suspend(){
    this.foreground=false;this.bounds=null;this.place();
    this.active.idleSince=Date.now();
    for(const t of this.tabs)t.view?.webContents.setAudioMuted(true);
  }
  async sleep(all=false,minutes=0){
    let count=0;
    for(const t of this.tabs){
      const wc=t.view?.webContents;
      const eligible=()=>!this.stopped&&t.view?.webContents===wc&&!wc.isDestroyed()&&
        !(this.foreground&&t===this.active)&&!t.loading&&!t.pinned&&!t.error&&
        !wc.isCurrentlyAudible()&&(all||Date.now()-t.idleSince>=minutes*60000);
      if(!wc||!eligible())continue;
      try{
        const busy=await wc.executeJavaScriptInIsolatedWorld(1001,[{code:
          "!!document.querySelector('iframe, textarea, [contenteditable], input:not([type=hidden]), select') || [...document.querySelectorAll('video,audio')].some(e=>!e.paused)"}]);
        if(!busy&&eligible()){this.dispose(t);count++;}
      }catch{/* Пропускаем страницу, если она изменилась. */}
    }
    if(count)this.change(false);
    return count;
  }
  stats(){
    return {loaded:this.tabs.filter(t=>t.view).length,total:this.tabs.length};
  }
  state(){
    const t=this.active,w=t?.view?.webContents;
    return {tabs:this.tabs.map(({id,title,url,loading,error,pinned,view})=>({id,title,url,loading,error,pinned,asleep:!!url&&!view&&!error})),
      id:t?.id,back:w?.navigationHistory.canGoBack(),forward:w?.navigationHistory.canGoForward()};
  }
  change(save=true){
    if(this.stopped)return;
    if(this.foreground)this.send('tabs',this.state());
    if(save){
      clearTimeout(this.timer);
      this.timer=setTimeout(()=>{try{this.save();}catch{this.send('notice','Не удалось записать вкладки на диск');}},400);
    }
  }
  save(){
    const raw=JSON.stringify({active:this.tabs.indexOf(this.active),closed:this.closed,tabs:this.tabs.map(({title,url,pinned})=>({title,url,pinned}))});
    if(!this.recovered&&fs.existsSync(this.file)){
      const prior=fs.readFileSync(this.file,'utf8');
      if(prior===raw)return;
      write(this.file+'.bak',prior);
    }
    write(this.file,raw);this.recovered=false;
    this.session.flushStorageData();
  }
  place(){
    if(this.stopped)return;
    const t=this.active,b=this.bounds,view=t?.view;
    if(this.attached&&(this.attached!==view||!b||t.error)){
      this.win.contentView.removeChildView(this.attached);this.attached=null;
    }
    if(!b||!view||t.error)return;
    const [w,h]=this.win.getContentSize();
    const {x,y,width,height}=b;
    view.setBounds({x,y,width:Math.max(1,Math.min(width,w-x)),height:Math.max(1,Math.min(height,h-y))});
    if(!this.attached){this.win.contentView.addChildView(view);this.attached=view;}
  }
  layout(b){
    if(b&&(['x','y','width','height'].some(k=>!Number.isInteger(b[k])||b[k]<0||b[k]>20000)||b.x<48||b.y<80||b.width<10||b.height<10))return;
    this.bounds=b;
    if(b&&this.foreground&&this.active.url&&!this.active.view&&!this.active.error)this.navigate(this.active,this.active.url);
    this.place();
  }
  add(url='',select=true,title=''){
    if(this.tabs.length>=40)throw Error('Открыто 40 вкладок. Закройте лишнюю.');
    const t={id:++this.seq,idleSince:Date.now(),pinned:false,title:url?title||new URL(url).hostname:'Новая вкладка',url,loading:false,error:''};
    this.tabs.push(t);
    if(select)this.select(t);
    return t;
  }
  select(t){
    if(!t)throw Error('Такой вкладки нет');
    if(this.active)this.active.idleSince=Date.now();
    this.active=t;t.idleSince=Date.now();
    if(t.url&&!t.view)this.navigate(t,t.url);
    this.place();this.change();
  }
  dispose(t){
    const v=t.view;t.view=null;
    if(v===this.attached&&v){this.win.contentView.removeChildView(v);this.attached=null;}
    if(v&&!v.webContents.isDestroyed())v.webContents.close({waitForBeforeUnload:false});
  }
  close(t){
    const pos=this.tabs.indexOf(t);
    if(pos<0)return;
    if(t.url){this.closed.push(t.url);if(this.closed.length>12)this.closed.shift();}
    this.tabs.splice(pos,1);this.dispose(t);
    if(!this.tabs.length)this.add();
    else if(t===this.active)this.select(this.tabs[Math.min(pos,this.tabs.length-1)]);
    else this.change();
  }
  navigate(t,url){
    if(!webURL(url))throw Error('Адрес недоступен');
    t.url=url;t.error='';t.loading=true;
    if(!t.view){
      const v=new WebContentsView({webPreferences:{spellcheck:false,session:this.session,sandbox:true,nodeIntegration:false,
        contextIsolation:true,webSecurity:true,webviewTag:false,allowRunningInsecureContent:false,navigateOnDragDrop:false}});
      t.view=v;
      const wc=v.webContents;
      wc.setWindowOpenHandler(({url})=>{
        if(this.foreground&&t.view===v&&webURL(url)&&this.tabs.length<40){this.add(url);this.send('action','browser');}
        return {action:'deny'};
      });
      const guard=(event,target)=>{if(!webURL(event.url||target))event.preventDefault();};
      wc.on('will-navigate',guard);
      wc.on('will-redirect',(event,target,_inPage,main)=>{if(event.isMainFrame??main)guard(event,target);});
      wc.on('before-input-event',(e,input)=>{if(this.foreground&&this.active===t)this.shortcut(e,input);});
      wc.on('context-menu',(_event,p)=>{
        const menu=[];
        if(webURL(p.linkURL))menu.push({label:'Открыть в новой вкладке',click:()=>this.action('new',p.linkURL)});
        if(p.selectionText)menu.push({label:'Копировать',click:()=>wc.copy()});
        if(p.isEditable)menu.push({label:'Вставить',click:()=>wc.paste()});
        menu.push({label:'Обновить страницу',click:()=>wc.reload()});
        Menu.buildFromTemplate(menu).popup({window:this.win});
      });
      const update=(fn,save=true)=>(...args)=>{
        if(this.stopped||t.view!==v)return;
        fn(...args);this.change(save);
      };
      wc.on('page-title-updated',update((_e,s)=>{t.title=s.slice(0,100);}));
      wc.on('did-start-loading',update(()=>{t.loading=true;},false));
      wc.on('did-stop-loading',update(()=>{t.loading=false;},false));
      const commit=update((_e,u,main)=>{if(main!==false&&webURL(u)){t.url=u;t.error='';this.place();}});
      wc.on('did-navigate',commit);wc.on('did-navigate-in-page',commit);
      wc.on('did-fail-load',update((_e,code,why,u,main)=>{
        if(main&&code!==-3){t.error=why||'Ошибка соединения';t.loading=false;this.place();}
      }));
      wc.on('render-process-gone',update(()=>{t.error='Вкладка остановилась';this.place();this.dispose(t);}));
    }
    this.place();this.change();
    const wc=t.view.webContents;
    wc.loadURL(url).catch(e=>{
      if(e.code==='ERR_ABORTED'||t.view?.webContents!==wc||this.stopped||t.url!==url)return;
      t.error=e.code||'Страница недоступна';t.loading=false;this.place();this.change();
    });
  }
  async external(){
    const url=webURL(this.active.url);
    if(!url)return;
    const answer=await dialog.showMessageBox(this.win,{message:'Открыть ссылку в системном браузере?',detail:url,buttons:['Открыть','Отмена'],cancelId:1,defaultId:1});
    if(answer.response===0)await shell.openExternal(url);
  }
  async text(expected){
    const t=this.active,w=t.view?.webContents;
    if(!this.foreground||(expected&&(expected.id!==t.id||expected.url!==t.url)))throw Error('Проверьте выбранную вкладку');
    if(!w||t.error||t.loading||!webURL(w.getURL()))throw Error('Сначала дождитесь загрузки сайта');
    const url=w.getURL();
    const text=await w.executeJavaScriptInIsolatedWorld(1001,[{code:"(window.getSelection()?.toString().trim() || document.body?.innerText || '').slice(0, 50000)"}]);
    if(!this.foreground||t!==this.active||w.isDestroyed()||w.getURL()!==url)throw Error('Страница изменилась, попробуйте снова');
    return {text:String(text),url,title:t.title};
  }
  action(action,value){
    const t=this.active,w=t.view?.webContents,get=id=>this.tabs.find(tab=>tab.id===id);
    switch(action){
      case 'new':this.add(value?address(value):'');break;
      case 'select':this.select(get(value));break;
      case 'close':this.close(value?get(value):t);break;
      case 'navigate':this.navigate(t,address(value));break;
      case 'next':case 'prev':this.select(this.tabs[(this.tabs.indexOf(t)+(action==='next'?1:-1)+this.tabs.length)%this.tabs.length]);break;
      case 'index':this.select(this.tabs[value-1]);break;
      case 'back':w?.navigationHistory.goBack();break;
      case 'forward':w?.navigationHistory.goForward();break;
      case 'reload':if(t.url)this.navigate(t,t.url);break;
      case 'restore':if(this.closed.length){this.add(this.closed.at(-1));this.closed.pop();}break;
      case 'pin':t.pinned=!t.pinned;this.change();break;
      case 'move':{
        const from=this.tabs.indexOf(get(value.from)),to=this.tabs.indexOf(get(value.to));
        if(from>=0&&to>=0&&from!==to){this.tabs.splice(to,0,this.tabs.splice(from,1)[0]);this.change();}
        break;
      }
      case 'external':return this.external();
      default:throw Error('Неизвестное действие');
    }
  }
  shutdown(){
    this.stopped=true;clearTimeout(this.timer);
    for(const t of this.tabs)this.dispose(t);
  }
}
module.exports=Browser;
