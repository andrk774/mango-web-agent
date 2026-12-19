'use strict';
const {_electron}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const output=process.argv[2],home=fs.mkdtempSync(path.join(output,'spaces-'));
const ext=path.join(home,'test-extension');
fs.mkdirSync(ext);
fs.writeFileSync(path.join(ext,'manifest.json'),JSON.stringify({
  manifest_version:3,version:'1.0',name:'Mango test',
  content_scripts:[{matches:['http://127.0.0.1/*'],js:['style.js'],run_at:'document_idle'}]
}));
fs.writeFileSync(path.join(ext,'style.js'),"document.documentElement.dataset.extension='loaded'");
const server=http.createServer((req,res)=>{
  const site=req.url.slice(1);
  res.setHeader('Content-Type','text/html;charset=utf-8');
  if(site==='login')res.setHeader('Set-Cookie','demo=yes; Max-Age=3600; HttpOnly; SameSite=Strict');
  const status=site==='login'||req.headers.cookie==='demo=yes'?'signed':'guest';
  res.end('<title>'+status+'</title><h1>Test profile</h1>'+(site==='form'?'<textarea>Draft</textarea>':'')+
    '<script>if(location.pathname==="/login")localStorage.setItem("status","personal");document.body.dataset.state=localStorage.getItem("status")||"none"</script>');
});
async function run(second){
  const app=await _electron.launch({args:['--ozone-platform=headless','--screen-info={1440x960}','--disable-gpu','--no-first-run','--user-data-dir='+home,'.'],executablePath:process.env.ELECTRON_BINARY,timeout:20000,env:{...process.env,HOME:home,XDG_CONFIG_HOME:home}});
  const p=await app.firstWindow();p.setDefaultTimeout(7500);
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  const call=(method,args)=>p.evaluate(([m,v])=>window.mango.call(m,v),[method,args]);
  const click=action=>p.locator('[data-act="'+action+'"]').first().click();
  const website=()=>app.evaluate(async({BrowserWindow})=>{
    const wc=BrowserWindow.getAllWindows()[0].contentView.children[0]?.webContents;
    if(!wc||wc.isLoading())return null;
    return wc.executeJavaScript('[document.title,document.body.dataset.state,document.documentElement.dataset.extension||"off"]');
  });
  async function check(expected){
    let state;
    for(let i=0;i<70;i++){
      try{state=await website();}catch{}
      if(JSON.stringify(state)===JSON.stringify(expected))return;
      await new Promise(r=>setTimeout(r,100));
    }
    assert.deepEqual(state,expected);
  }
  const base='http://127.0.0.1:'+server.address().port+'/';
  async function navigate(name){
    await p.fill('#url',base+name);await p.press('#url','Enter');
    await p.waitForFunction(url=>document.querySelector('#url').value===url,base+name);
    await p.waitForFunction(async url=>{
      const b=(await window.mango.call('init')).browser;
      return b.tabs.some(t=>t.id===b.id&&t.url===url&&!t.loading);
    },base+name);
  }
  async function profile(id){
    await p.selectOption('#profile',id);
    await p.waitForFunction(id=>!document.querySelector('#profile').disabled&&document.querySelector('#profile').value===id,id);
  }
  try{
    await p.waitForSelector('#quick button',{state:'attached'});
    await app.evaluate(({BrowserWindow,dialog},ext)=>{
      BrowserWindow.getAllWindows()[0].setContentSize(1360,860);
      dialog.showOpenDialog=async()=>({canceled:false,filePaths:[ext]});
      dialog.showMessageBox=async()=>({response:1});
    },ext);
    if(second){
      assert.equal(await p.inputValue('#profile'),'work');
      await check(['guest','none','off']);
      await profile('personal');await check(['signed','personal','loaded']);
      assert.equal((await call('init')).profiles.marks.length,2);
      console.log('RESTART: ACTIVE PROFILE, SESSION, LOCAL STORAGE, BOOKMARKS, EXTENSION OK');
      await click('spaces');await p.locator('#addons .outline').click();
      await p.waitForFunction(()=>document.querySelector('#addons .outline')?.textContent==='Включить');
      await click('browser');await navigate('disabled');await check(['signed','personal','off']);
      console.log('EXTENSION DISABLED OK');return;
    }
    await click('spaces');await p.waitForSelector('#usage:not(:empty)');await click('install');
    await p.waitForSelector('#addons .item');await p.screenshot({path:path.join(output,'profiles.png')});
    await click('browser');await navigate('login');await check(['signed','personal','loaded']);
    await navigate('private');await check(['signed','personal','loaded']);
    await click('star');await p.fill('#markTitle','Личное');await p.fill('#folder','Личное');
    await p.click('#saveMark');await p.waitForSelector('#markForm',{state:'hidden'});
    await p.locator('#bookmarks [data-act="addMark"]').click();
    await p.fill('#markTitle','Общее');await p.fill('#markLink',base+'common');await p.check('#share');
    await p.click('#saveMark');await p.waitForSelector('#markForm',{state:'hidden'});
    await call('note',{title:'Личная заметка',text:'Только личный профиль'});
    await profile('work');await navigate('work');await check(['guest','none','off']);
    const state=await call('init');assert.equal(state.notes.length,0);assert.equal(state.profiles.marks.length,1);
    assert.equal(state.profiles.marks[0].title,'Общее');assert.equal(state.profiles.extensions.length,0);
    await profile('personal');await check(['signed','personal','loaded']);
    assert.equal((await call('init')).notes.length,1);
    console.log('SEPARATE STORAGE, EXTENSIONS, NOTES, PRIVATE AND SHARED BOOKMARKS OK');
    const expected={profile:'personal',id:1,url:base+'private'};
    const req={model:'@gguf',prompt:'Текст',source:'page',expected};
    assert.match(await call('ask',req),/Test profile/);
    await assert.rejects(()=>call('ask',{...req,expected:{...expected,id:2}}));
    console.log('SELECTED TAB CONTEXT OK');
    await click('pin');await click('new');await navigate('form');
    await click('new');await navigate('sleep');await check(['signed','personal','loaded']);await click('new');
    await p.waitForFunction(async()=>(await window.mango.call('init')).browser.tabs.every(t=>!t.loading));
    const before=await call('memory');
    assert.equal(await call('sleep'),2);
    const after=await call('memory');
    assert.equal(before.loaded-after.loaded,2);
    console.log('RAM test',before,after);
    const tabs=(await call('init')).browser.tabs;
    assert.deepEqual(tabs.map(t=>t.asleep),[false,false,true,false]);
    await call('tab',{action:'select',value:tabs[2].id});await check(['signed','personal','loaded']);
    await call('tab',{action:'move',value:{from:tabs[2].id,to:tabs[0].id}});
    assert.equal((await call('init')).browser.tabs[0].url,base+'sleep');
    assert.ok(!errors.length,errors.join('\n'));
    console.log('IDLE TAB SLEEP / PROTECTED TAB & FORM / RESTORE / ORDER OK');
    await p.fill('#prompt','Профиль Работа');await p.press('#prompt','Enter');
    await p.waitForFunction(()=>document.querySelector('#profile').value==='work');
    await check(['guest','none','off']);
    assert.equal(await p.innerText('#messages'),'');
  }catch(e){
    console.error((await p.innerText('body')).slice(-680));
    await p.screenshot({path:path.join(output,'failure.png')});throw e;
  }finally{await app.close();}
}
server.listen(0,'127.0.0.1',()=>run(false).then(()=>run(true)).catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>server.close()));
