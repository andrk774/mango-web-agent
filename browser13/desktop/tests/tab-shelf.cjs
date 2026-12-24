'use strict';
// Chromium component test. No Electron bridge, local files or sites exposed to the renderer.
const { chromium }=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||'/usr/bin/chromium'});
  try {
    const p=await browser.newPage({viewport:{width:1300,height:820}});
    const body=fs.readFileSync('src/index.html','utf8').replace(/<script[^]*$/,'</body></html>').replace(/<meta http-equiv=.*?>/,'').replace(/<link rel="stylesheet".*?>/g,'');
    await p.route('**/*',route=>route.request().isNavigationRequest()?route.fulfill({body,contentType:'text/html'}):route.abort());
    await p.goto('http://127.0.0.1/mango');
    const mount=async()=>{
      await p.addStyleTag({path:'dist/ui.css'});
      await p.addScriptTag({content:fs.readFileSync('src/tab-shelf.js','utf8').replace('export function','function')});
      await p.evaluate(()=>{
        const tabs=document.getElementById('tabs');
        for (const text of ['Книги','Музыка','Задачи']) {
          const div=document.createElement('div');
          div.className='tab';div.dataset.tabSearch=text.toLowerCase()+' https://example.org/'+tabs.children.length;
          const b=document.createElement('button'); b.textContent=text;b.onclick=()=>window.selected=text;
          div.append(b);tabs.append(div);
        }
        window.refreshTabs=tabShelf(()=>{});
      });
    };
    await mount();
    const width=()=>p.locator('main').evaluate(n=>n.offsetWidth);
    const original=await width();
    await p.click('#vertical22');
    assert.ok(await width()<original);
    assert.equal(await p.locator('#tabShelf22 .tab').count(),3);
    await p.fill('#tabSearch22','МУЗ');
    assert.equal(await p.locator('.tab:visible').count(),1);
    await p.press('#tabSearch22','Enter');
    assert.equal(await p.evaluate(()=>window.selected),'Музыка');
    await p.fill('#tabSearch22','org/2');
    assert.equal(await p.locator('.tab:visible').textContent(),'Задачи');
    await p.fill('#tabSearch22','absent');
    assert.ok(await p.isVisible('#tabEmpty22'));
    await p.press('#tabSearch22','Escape');
    assert.equal(await p.locator('.tab:visible').count(),3);
    await p.reload();await mount();
    assert.ok(await p.isVisible('#tabShelf22'));
    await p.click('#vertical22');
    assert.equal(await p.locator('#titlebar .tab').count(),3);
    assert.equal(await width(),original);
    console.log('PASS vertical tabs / title + URL / no result / reset / reload / layout');
  }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
