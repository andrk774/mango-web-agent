'use strict';
// Launch the separately installed Tor Browser. The renderer can neither pass
// a URL nor choose an executable through IPC. Only the native picker selects a path.
const fs=require('node:fs'),path=require('node:path');
const {spawn}=require('node:child_process');
const {write}=require('./library.cjs');
const {release,download}=require('./tor-release.cjs');

function locate(root,os=process.platform){
  if(typeof root!=='string'||!path.isAbsolute(root)||/[\r\n\0]/.test(root)||/^[/\\]{2}/.test(root))return null;
  try{
    const real=fs.realpathSync(root);
    if(!fs.statSync(real).isDirectory()||/^[/\\]{2}/.test(real))return null;
    const file=name=>{
      const f=path.join(real,name);
      if(!fs.existsSync(f)||!fs.lstatSync(f).isFile()||fs.realpathSync(f)!==f)return false;
      if(os!=='win32')fs.accessSync(f,fs.constants.X_OK);
      return true;
    };
    if(os==='darwin'){
      if(!/^Tor Browser\.app$/i.test(path.basename(real))||!file('Contents/MacOS/firefox'))return null;
      if(!['Contents/Resources/TorBrowser/Tor/tor','Contents/MacOS/Tor/tor','Contents/MacOS/TorBrowser/Tor/tor'].some(file))return null;
      return {root:real,program:real};
    }
    if(!['win32','linux'].includes(os))return null;
    const suffix=os==='win32'?'.exe':'';
    const dir=path.basename(real).toLowerCase()==='browser'?'':'Browser/';
    if(!file(dir+'firefox'+suffix)||!file(dir+'TorBrowser/Tor/tor'+suffix))return null;
    const launcher=dir+(os==='win32'?'firefox.exe':'start-tor-browser');
    if(!file(launcher))return null;
    return {root:real,program:path.join(real,launcher)};
  }catch{return null;}
}
function detect(app,settings,os){
  if(fs.existsSync(settings)){
    try{
      const saved=JSON.parse(fs.readFileSync(settings,'utf8'));
      if(saved.root)return locate(saved.root,os);
    }catch{return null;}
  }
  const home=app.getPath('home'),desktop=app.getPath('desktop');
  const roots=os==='darwin'?['/Applications/Tor Browser.app',path.join(home,'Applications/Tor Browser.app')]:
    [desktop,home].flatMap(d=>['Tor Browser','tor-browser'].map(n=>path.join(d,n)));
  for(const dir of roots){
    const result=locate(dir,os);
    if(result)return result;
  }
  return null;
}
async function launch(target,os,shell,spawnImpl=spawn){
  const fresh=locate(target.root,os);
  if(!fresh||fresh.program!==target.program)throw Error('Установка Tor Browser изменилась. Выберите её заново.');
  if(os==='darwin'){
    const error=await shell.openPath(fresh.program);
    if(error)throw Error('Не удалось открыть Tor Browser.');
    return;
  }
  await new Promise((resolve,reject)=>{
    const child=spawnImpl(fresh.program,[],{cwd:path.dirname(fresh.program),shell:false,detached:true,stdio:'ignore'});
    // Even a failed desktop startup (for example, no display) can emit spawn.
    // A clean exit may mean the request was forwarded to a running instance.
    let timer;
    const finish=ok=>{
      clearTimeout(timer);
      child.removeListener('exit',onExit);
      child.unref();
      if(ok)resolve();
      else reject(Error('Tor Browser не открылся. Проверьте установку и доступ к рабочему столу.'));
    };
    const onExit=code=>finish(code===0);
    child.once('error',()=>finish(false));
    child.once('exit',onExit);
    child.once('spawn',()=>{timer=setTimeout(()=>finish(true),1500);});
  });
}
function createLauncher({app,dialog,shell,net},win,home,os=process.platform,start=launch,notify=()=>{}){
  const settings=path.join(home,'tor-browser-location.json');
  const pkg=release(os);
  let busy=false,controller;
  async function manage(action){
    if(action==='cancel'){
      controller?.abort();return;
    }
    if(busy)throw Error('Дождитесь завершения действия с Tor Browser.');
    busy=true;
    try{
      let target=detect(app,settings,os);
      let started=false,message='';
      if(action==='choose'){
        const result=await dialog.showOpenDialog(win,{title:'Укажите установленный Tor Browser',
          properties:[os==='darwin'?'openFile':'openDirectory']});
        if(!result.canceled&&result.filePaths.length===1){
          const chosen=locate(result.filePaths[0],os);
          if(!chosen)throw Error('В этой папке не найдены компоненты Tor Browser. Выберите папку установки целиком.');
          write(settings,JSON.stringify({root:chosen.root}));target=chosen;
        }
      }else if(action==='start'){
        if(!target)throw Error('Tor Browser не найден. Укажите папку приложения.');
        const result=await dialog.showMessageBox(win,{type:'question',message:'Открыть отдельный Tor Browser?',
          detail:target.program+'\n\nПроверьте путь к установленной программе. Mango проверяет структуру папки, но не цифровую подпись. Адреса страниц и данные профиля передаваться не будут.',
          buttons:['Отмена','Открыть Tor Browser'],defaultId:0,cancelId:0});
        if(result.response===1){await start(target,os,shell);started=true;}
      }else if(action==='get'){
        if(!pkg)throw Error('Для этой платформы используйте сайт Tor Project.');
        const picker=await dialog.showOpenDialog(win,{title:'Сохранить '+pkg.name,
          defaultPath:app.getPath('downloads'),properties:['openDirectory','createDirectory']});
        if(picker.canceled||picker.filePaths.length!==1)message='Загрузка отменена.';
        else{
          controller=new AbortController();
          try{
            notify(0);
            const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(10*60*1000)]);
            const dest=await download(pkg,picker.filePaths[0],(url,opts)=>net.fetch(url,opts),signal,notify);
            message=os==='win32'?'SHA-256 совпал. Запустите скачанный установщик и нажмите «Проверить снова».':
              'SHA-256 совпал. Распакуйте архив и укажите папку tor-browser.';
            try{shell.showItemInFolder(dest);}catch{message+=' Файл в выбранной папке.';}
          }catch(e){
            if(controller.signal.aborted)message='Загрузка отменена.';
            else if(e.code==='ENOSPC')throw Error('Недостаточно места в выбранной папке.');
            else if(e.name==='AbortError'||e.name==='TimeoutError')throw Error('Истекло время загрузки.');
            else throw e;
          }finally{controller=null;}
        }
      }else if(action==='download'){
        await shell.openExternal('https://www.torproject.org/download/');
      }else if(action==='forget'){
        write(settings,'{}');target=detect(app,settings,os);
      }else if(action!=='status')throw Error('Неизвестное действие Tor Browser.');
      let saved=false;
      try{saved=!!JSON.parse(fs.readFileSync(settings,'utf8')).root;}catch{}
      return {found:!!target,path:target?.program||'',started,saved,message,package:pkg?{version:pkg.version,mb:Math.ceil(pkg.size/1e6)}:null};
    }finally{busy=false;}
  }
  manage.downloading=()=>!!controller;
  return manage;
}
module.exports={locate,detect,launch,createLauncher};
