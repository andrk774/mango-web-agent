'use strict';
const {_electron}=require('playwright');
const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict');
const out=process.argv[2],tmp=fs.mkdtempSync(path.join(out,'try-'));
const server=http.createServer((req,res)=>{
 res.setHeader('Content-Type','text/html;charset=utf-8');
 res.end('<title>Проверка Mango</title><h1>Локальный источник</h1><p>Материал для проверки поиска и сохранения.</p><a href="/2">Страница 2</a>');
});
async function run(second){
 const electron=await _electron.launch({args:['--ozone-platform=headless','--screen-info={1440x960}','--disable-gpu','--no-first-run','--user-data-dir='+tmp,'.'],executablePath:process.env.ELECTRON_BINARY,timeout:17000,env:{...process.env,HOME:tmp,XDG_CONFIG_HOME:tmp}});
 let page;
 try{
   page=await electron.firstWindow({timeout:9000});
   page.setDefaultTimeout(6000);
   const errors=[];
   page.on('pageerror',err=>errors.push(err.message));
   page.on('console',m=>{if(m.type()==='error')console.log('UI console',m.text().slice(0,170));});
   await page.waitForSelector('#quick button',{state:'attached'});
   await electron.evaluate(({BrowserWindow,dialog},tmp)=>{
     const win=BrowserWindow.getAllWindows()[0];
     win.setContentSize(1360,860);
     win.webContents.session.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},(_details,respond)=>respond({cancel:true}));
     dialog.showSaveDialog=async()=>({canceled:false,filePath:tmp+'/editor.py'});
     dialog.showOpenDialog=async()=>({canceled:false,filePaths:[tmp+'/editor.py']});
   },tmp);
   const click=key=>page.locator('[data-act="'+key+'"]').first().click();
   const command=async text=>{await page.fill('#prompt',text);await page.press('#prompt','Enter');await page.waitForSelector('#submit:enabled');};
   const visible=async id=>page.waitForSelector('#'+id+':visible');
   const url='http://127.0.0.1:'+server.address().port+'/';
   if(second){
     await page.waitForSelector('#surface:visible');
     await page.waitForFunction(()=>document.querySelector('#surface').offsetWidth&&document.querySelector('.tab.selected').textContent.includes('Проверка Mango'));
     assert.equal(await page.inputValue('#url'),url);
     const loaded=await electron.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].contentView.children[0]?.webContents.getURL());
     assert.equal(loaded,url);
     assert.equal(await page.locator('.tab').count(),2);
     await click('shelf');await visible('shelf');
     assert.match(await page.innerText('#noteList'),/Проверка Mango/);
     console.log('RESTORED URL, 2 TABS AND SHELF');return;
   }
   console.log('HOME',await page.title(),await page.evaluate(()=>[innerWidth,innerHeight]));
   if(!await page.isVisible('#assistant'))await click('artex');
   await page.screenshot({path:path.join(out,'home.png')});
   await command('Новая вкладка');
   assert.equal(await page.locator('.tab').count(),2);
   await page.fill('#url',url);await page.press('#url','Enter');
   await page.waitForFunction(()=>document.querySelector('.tab.selected')?.textContent.includes('Проверка Mango'));
   await page.waitForFunction(async()=>!(await window.mango.call('init')).browser.tabs[1].loading);
   const remote=await electron.evaluate(async({BrowserWindow})=>{
     const view=BrowserWindow.getAllWindows()[0].contentView.children[0];
     return [view.getBounds(),await view.webContents.executeJavaScript('typeof window.mango+" "+typeof window.require')];
   });
   assert.equal(remote[1],'undefined undefined');assert(remote[0].width>400);
   console.log('WEB',remote);
   const viewShot=await electron.evaluate(async({BrowserWindow})=>(await BrowserWindow.getAllWindows()[0].contentView.children[0].webContents.capturePage()).toPNG().toString('base64'));
   fs.writeFileSync(path.join(out,'web.png'),Buffer.from(viewShot,'base64'));
   await click('clip');await visible('note');
   assert.match(await page.inputValue('#noteText'),/Материал для проверки/);
   await page.click('#keep');await visible('shelf');
   await command('Найди на полке материал');assert.match(await page.innerText('#noteList'),/Проверка Mango/);
   await command('Вкладка один');await visible('home');await command('Следующая вкладка');await visible('surface');
   await page.keyboard.press('Control+w');await visible('home');await page.keyboard.press('Control+Shift+t');await visible('surface');
   console.log('SHELF, ARTex AND TAB SHORTCUTS OK');
   await click('editor');await page.locator('.cm-content').click();await page.keyboard.insertText('print("Mango")');
   await click('save');await page.waitForFunction(()=>document.querySelector('#fileName').textContent==='editor.py');
   assert.equal(fs.readFileSync(path.join(tmp,'editor.py'),'utf8'),'print("Mango")');
   await click('newDoc');await click('openDoc');
   await page.waitForFunction(()=>document.querySelector('.cm-content').innerText.includes('Mango'));
   console.log('EDITOR WRITE & READ OK');
   await click('terminal');await page.waitForSelector('.xterm-screen');
   await page.locator('.xterm-helper-textarea').focus();await page.keyboard.type('echo $((333+444))');await page.keyboard.press('Enter');
   await page.waitForFunction(()=>document.querySelector('#term').innerText.includes('777'));
   await page.screenshot({path:path.join(out,'terminal.png')});
   console.log('PTY OK');
   await page.evaluate(()=>window.mango.call('stopShell'));await page.waitForFunction(()=>document.querySelector('#term').innerText.includes('Сеанс завершён'));
   await click('settings');await visible('settings');await page.screenshot({path:path.join(out,'settings.png')});
   if(process.env.TEST_GGUF||process.env.TEST_BUNDLED){
     page.on('console',m=>{if(m.type()!=='debug')console.log(m.type(),m.text().slice(0,160));});
     if(process.env.TEST_GGUF){
     await page.setInputFiles('#modelFile',process.env.TEST_GGUF);
     await page.waitForFunction(()=>document.querySelector('#ggufInfo').textContent.includes('загружена')||document.querySelector('#ggufInfo').textContent.includes('удалось'),null,{timeout:90000});
     console.log('GGUF',await page.innerText('#ggufInfo'));
     await page.waitForFunction(()=>document.querySelector('#model').value==='@gguf');
     }else assert.equal(await page.inputValue('#model'),'@builtIn');
     await click('clear');
     await click('shelf');
     await page.fill('#prompt','Сколько будет 18 плюс 24? Напиши только число.');
     await page.press('#prompt','Enter');
     await page.waitForSelector('#submit:enabled:visible',{timeout:120000});
     const answer=await page.innerText('.answer');
     console.log('ARTEX RESPONSE',answer);assert.match(answer,/42/);
     await page.screenshot({path:path.join(out,'artex.png')});
     await click('settings');await page.click('#dropGGUF');
     await page.waitForSelector('#dropGGUF',{state:'hidden'});
     console.log('MODEL UNLOADED');
   }
   assert.equal(errors.length,0,errors.join(', '));console.log('NO RENDERER EXCEPTIONS');
 }catch(e){
   if(page){console.log('ERR STATE',(await page.innerText('body')).slice(-650));await page.screenshot({path:path.join(out,'error.png')});}
   throw e;
 }finally{
   await electron.evaluate(({dialog})=>{dialog.showMessageBoxSync=()=>1;}).catch(()=>{});
   await electron.close();
 }
}
server.listen(0,'127.0.0.1',()=>run(false).then(()=>run(true)).catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>server.close()));
