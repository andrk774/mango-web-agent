'use strict';
const {app,BrowserWindow,Menu,ipcMain,dialog}=require('electron');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const Spaces=require('./spaces.cjs');
const modelFile=require('./model.cjs');
const {Sync,write}=require('./library.cjs');
const {rank,command,sites}=require('./core.cjs');
const artex=require('./artex.cjs');
const UI=pathToFileURL(path.join(__dirname,'src/index.html')).href;
let spaces,win,browser,shelf,sync,terminal,doc,dirty=false,draft=false,closing=false,working=false,lastSync='',voiceBusy=false;
// Preserve the previous desktop profile when upgrading in place.
const legacy=path.join(app.getPath('appData'),'Mango Desktop');
if(!app.commandLine.hasSwitch('user-data-dir')&&fs.existsSync(legacy)){
  app.setPath('userData',legacy);
  app.setPath('sessionData',legacy);
}
const home=app.getPath('userData');
function send(topic,payload){
  if(win&&!win.isDestroyed()&&!win.webContents.isDestroyed())win.webContents.send('mango:event',topic,payload);
}
function shortcut(event,input){
  if(input.type!=='keyDown'||input.isAutoRepeat)return;
  const action=require('./core.cjs').hotkey(input);
  if(action){event.preventDefault();win.webContents.focus();send('action',action);}
}
const notes=()=>rank(shelf.items);
const syncStatus=()=>({folder:sync?.dir||'',last:lastSync,running:working});
async function reconcile(){
  if(!sync||working)return;
  const current=sync;working=true;
  try{
    await current.run(shelf);
    if(current===sync){lastSync=new Date().toLocaleTimeString('ru-RU');send('notes',notes());}
  }catch(e){sync=null;lastSync='';throw e;}
  finally{working=false;send('sync',syncStatus());}
}
async function openDoc(){
  const result=await dialog.showOpenDialog(win,{title:'Открыть текстовый файл UTF-8',properties:['openFile']});
  if(result.canceled)return;
  const p=result.filePaths[0];
  const stat=fs.statSync(p);
  if(!stat.isFile()||stat.size>2*1024*1024)throw Error('Поддерживаются файлы до 2 МиБ');
  const text=new TextDecoder('utf8',{fatal:true,ignoreBOM:true}).decode(fs.readFileSync(p));
  if(text.includes('\0'))throw Error('Выберите текстовый файл UTF-8');
  doc={p,mtime:stat.mtimeMs};dirty=false;
  return {name:path.basename(p),text};
}
async function saveDoc({text,as}){
  if(typeof text!=='string'||Buffer.byteLength(text)>2*1024*1024)throw Error('Файл больше 2 МиБ');
  let p=doc?.p;
  if(!as&&p&&(!fs.existsSync(p)||fs.statSync(p).mtimeMs!==doc.mtime))throw Error('Файл изменён вне Mango. Сохраните копию через «Сохранить как».');
  if(!p||as){
    const result=await dialog.showSaveDialog(win,{title:'Сохранить код',defaultPath:p||'main.js',properties:['showOverwriteConfirmation']});
    if(result.canceled)return;
    p=result.filePath;
  }
  if(fs.existsSync(p)&&!fs.lstatSync(p).isFile())throw Error('Выберите обычный файл');
  const mode=fs.existsSync(p)?fs.statSync(p).mode:null;
  write(p,text);
  if(mode!==null&&process.platform!=='win32')fs.chmodSync(p,mode);
  doc={p,mtime:fs.statSync(p).mtimeMs};dirty=false;
  return path.basename(p);
}
function startShell(){
  if(terminal)return;
  const windows=process.platform==='win32';
  const pty=require('node-pty');
  const term=pty.spawn(windows?artex.powershell():'/bin/bash',windows?['-NoLogo','-NoProfile']:['--noprofile','--norc'],{
    name:'xterm-256color',cols:90,rows:22,cwd:doc?path.dirname(doc.p):app.getPath('home'),env:{...process.env,TERM:'xterm-256color'}
  });
  terminal=term;
  term.onData(data=>{if(term===terminal)send('output',data);});
  term.onExit(()=>{if(term===terminal){terminal=null;send('exit');}});
}
let downloading=false;
async function downloadQwen(){
  if(downloading)return;
  downloading=true;
  const status=(busy,msg)=>send('modelDownload',{busy,msg});
  try{
    const output=await dialog.showSaveDialog(win,{title:'Сохранить локальную модель',defaultPath:path.join(app.getPath('downloads'),'qwen2.5-1.5b-instruct-q4_k_m.gguf')});
    if(output.canceled)return;
    status(true,'Подключение к Hugging Face…');
    const resp=await require('electron').net.fetch(require('./download.cjs').url,{signal:AbortSignal.timeout(30*60*1000)});
    if(!resp.ok||!resp.body)throw Error('Сервер загрузки вернул HTTP '+resp.status);
    await require('./download.cjs').saveModel(resp.body,output.filePath,n=>status(true,'Загружено '+n+'%'));
    status(false,'Файл проверен. Нажмите «Выбрать GGUF» и откройте сохранённую модель.');
  }catch(e){status(false,'Загрузка прервана. '+e.message);}
  finally{downloading=false;}
}
let torLauncher;
const api={
  tor:action=>{
    torLauncher ||= require('./tor.cjs').createLauncher(require('electron'),win,home,process.platform,undefined,n=>send('torProgress',n));
    return torLauncher(action);
  },
  downloadQwen,
  spaces:args=>spaces.change(args,async id=>{
    if(working)throw Error('Дождитесь завершения обмена полки');
    const next=await spaces.switchTo(id);
    if(sync)sync.cancelled=true;
    sync=null;lastSync='';
    ({browser,shelf}=next);
  }),
  memory:()=>spaces.stats(),
  modelOpen:modelFile.open,modelRead:modelFile.read,modelClose:modelFile.close,
  sleep:()=>spaces.sleep(true),
  init:()=>({browser:browser.state(),profiles:spaces.snapshot(),bundled:modelFile.available(),notes:notes(),sync:syncStatus(),sites,platform:process.platform}),
  tab:({action,value})=>browser.action(action,value),
  layout:b=>browser.layout(b),
  command, clip:expected=>browser.text(expected),
  note:n=>{shelf.put(n);return notes();},
  remove:id=>{shelf.put({id},true);return notes();},
  search:q=>rank(shelf.items,q),
  syncOn:async pass=>{
    if(working||sync)throw Error('Сначала отключите текущую папку');
    const r=await dialog.showOpenDialog(win,{title:'Папка обмена в OneDrive или другом облачном диске',properties:['openDirectory','createDirectory']});
    if(r.canceled)return syncStatus();
    sync=new Sync(r.filePaths[0],pass);
    await reconcile();return syncStatus();
  },
  syncNow:async()=>{await reconcile();return syncStatus();},
  syncOff:()=>{if(sync)sync.cancelled=true;sync=null;lastSync='';return syncStatus();},
  draft:value=>{draft=Boolean(value);},
  openDoc,saveDoc,dirty:value=>{dirty=Boolean(value);},newDoc:()=>{dirty=false;doc=null;},
  startShell,termInput:s=>{if(typeof s==='string'&&s.length<65536)terminal?.write(s);},
  termSize:({cols,rows})=>{if(Number.isInteger(cols)&&Number.isInteger(rows)&&cols>=2&&rows>=1&&cols<=1000&&rows<=500)terminal?.resize(cols,rows);},
  stopShell:()=>terminal?.kill(),
  models:artex.models,
  ask:async({prompt,source,code,model,history,expected})=>{
    let context='';
    if(source==='page'){
      if(!expected||spaces.store.data.active!==expected.profile)throw Error('Выберите вкладку для разбора');
      context=(await browser.text(expected)).text;
    }
    if(source==='editor')context=String(code||'').slice(0,10000);
    if(source==='shelf')context=rank(shelf.items,prompt).slice(0,4).map(n=>n.title+'\n'+n.text.slice(0,2100)).join('\n\n');
    if(source!=='none'&&!context)throw Error('Нет текста в выбранном источнике');
    if(model==='@gguf')return context;
    return model?artex.ask(prompt,context,model,history):artex.local(prompt,context,shelf.items);
  },
  voice:async()=>{if(voiceBusy)return;voiceBusy=true;try{return await artex.listen();}finally{voiceBusy=false;}}
};
async function start(){
  Menu.setApplicationMenu(null);
  win=new BrowserWindow({width:1390,height:900,minWidth:960,minHeight:640,show:false,title:'Mango Browser 13',
    icon:path.join(__dirname,'src/mango.png'),backgroundColor:'#f7f8fa',
    webPreferences:{spellcheck:false,preload:path.join(__dirname,'preload.cjs'),nodeIntegration:false,sandbox:true,contextIsolation:true,webviewTag:false,navigateOnDragDrop:false}});
  const root=win.webContents;
  root.on('will-navigate',e=>e.preventDefault());
  root.setWindowOpenHandler(()=>({action:'deny'}));

  root.on('context-menu',(_e,p)=>{
    if(p.isEditable||p.selectionText)Menu.buildFromTemplate(p.isEditable?[{role:'cut'},{role:'copy'},{role:'paste'},{role:'selectAll'}]:[{role:'copy'}]).popup({window:win});
  });
  spaces=new Spaces(home,win,send,shortcut);
  ({browser,shelf}=await spaces.switchTo());
  win.on('resize',()=>browser.place());
  const sleepTimer=setInterval(()=>spaces.sleep(false).catch(e=>send('notice',e.message)),60000);
  ipcMain.handle('mango:call',async(e,method,args)=>{
    if(e.sender!==root||e.senderFrame!==root.mainFrame||e.senderFrame.url!==UI||!Object.hasOwn(api,method))throw Error('Действие недоступно');
    return api[method](args);
  });
  const timer=setInterval(()=>reconcile().catch(e=>send('notice',e.message)),30000);
  win.on('close',e=>{
    if(closing)return;
    if((dirty||draft||terminal||downloading||torLauncher?.downloading())&&dialog.showMessageBoxSync(win,{type:'warning',buttons:['Остаться','Выйти'],cancelId:0,defaultId:0,
      message:'Закрыть Mango?',detail:[draft?'Заметка не сохранена.':'',downloading?'Загрузка модели прервётся.':'',torLauncher?.downloading()?'Загрузка Tor Browser прервётся.':'',dirty?'Изменения в редакторе не сохранены.':'',terminal?'Сеанс терминала завершится.':''].join('\n').trim()})!==1){e.preventDefault();return;}
    try{spaces.flush();}
    catch(error){
      const exit=dialog.showMessageBoxSync(win,{type:'warning',buttons:['Остаться','Выйти без сохранения'],defaultId:0,cancelId:0,
        message:'Не удалось сохранить вкладки',detail:error.message});
      if(exit!==1){e.preventDefault();return;}
    }
    closing=true;torLauncher?.('cancel');clearInterval(timer);if(sync)sync.cancelled=true;
    clearInterval(sleepTimer);
    spaces.shutdown();terminal?.kill();
  });
  win.once('ready-to-show',()=>win.show());
  win.loadURL(UI);
}
if(!app.requestSingleInstanceLock())app.quit();
else {
  app.on('second-instance',()=>{if(win){win.restore();win.focus();}});
  app.on('window-all-closed',()=>app.quit());
  app.whenReady().then(start).catch(e=>{dialog.showErrorBox('Не удалось открыть Mango',e.message);app.quit();});
}
