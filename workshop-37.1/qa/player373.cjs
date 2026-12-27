'use strict';
// NODE_PATH must include Playwright. Set CHROME_PATH to use an installed Chromium.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const app=path.join(__dirname,'../app');
const read=file=>fs.readFileSync(path.join(app,file),'utf8');
const out=process.env.QA_OUTPUT;
if(out)fs.mkdirSync(out,{recursive:true});
function sound(name){
  const size=8000*177;
  const b=Buffer.alloc(44+size,128);
  b.write('RIFF');b.writeUInt32LE(36+size,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);
  b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(8000,24);b.writeUInt32LE(8000,28);
  b.writeUInt16LE(1,32);b.writeUInt16LE(8,34);b.write('data',36);b.writeUInt32LE(size,40);
  return {name:name+'.wav',mimeType:'audio/wav',buffer:b};
}
function lyrics(name,raw){return {name:name+'.lrc',mimeType:'text/plain',buffer:Buffer.from(raw)}}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true});
  try {
    const page=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:390,height:820}});
    const errors=[],web=[];
    page.setDefaultTimeout(7000);
    page.on('pageerror',e=>errors.push(String(e)));
    const body='<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>'+
      read('hub37.css')+'\n'+read('player373.css')+'</style><div style="padding:12px" id="host"></div><script>'+read('player373.js')+
      '</script><script>window.api=mountPlayer373(document.getElementById("host"))</script></html>';
    await page.route('**/*',r=>{
      if(r.request().url()==='https://local.test/')return r.fulfill({contentType:'text/html',body});
      if(r.request().url().startsWith('blob:'))return r.continue();
      web.push(r.request().url());return r.abort();
    });
    await page.goto('https://local.test/');
    const root=page.locator('.mp373');
    const $=x=>root.locator(x);
    const button=name=>root.getByRole('button',{name,exact:true});
    const waitForTrack=title=>page.waitForFunction(t=>document.querySelector('.mp-meta h2').textContent===t&&document.querySelector('audio').duration===177,title);
    const art=$('.mp-rail'),slider=$('[type=range]'),select=$('select');
    const grab=async name=>{if(out)await page.screenshot({path:path.join(out,'player-'+name+'.png'),fullPage:true})};
    const shot=async()=>page.evaluate(()=>document.querySelector('canvas').toDataURL());
    const wait=ms=>page.waitForTimeout(ms);
    await root.waitFor();
    assert(await page.evaluate(()=>window.api===mountPlayer373(document.getElementById('host'))));
    assert(await slider.isDisabled());await grab('empty');
    const open=page.waitForEvent('filechooser');await button('Выбрать треки').tap();
    const chooser=await open;assert(chooser.isMultiple());
    await chooser.setFiles([sound('Выходной'),sound('Летний вечер'),sound('Море'),lyrics('Летний вечер','[ar:Local]\n[00:00.00]Начало\n[00:49.00][00:51.00]Метка 49\n[01:17.25]Метка 77')]);
    await waitForTrack('Выходной');
    await button('Следующий трек').tap();await waitForTrack('Летний вечер');await button('Пауза').tap();
    await slider.fill('49');await wait(330);
    assert.equal(await $('.mp-clocks span').first().innerText(),'0:49');
    assert.equal(await $('.mp-clocks span').last().innerText(),'−2:08');
    await grab('mobile');
    for(const width of [300,320,390,668,768,1024,1440]){
      await page.setViewportSize({width,height:900});
      assert(await root.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
      const w=await art.boundingBox();
      const main=await $('.mp-current').boundingBox();
      assert(Math.abs(main.width/w.width-.705)<.012);
      for(const sel of ['.mp-prev','.mp-next']){
        const h=await $(sel+' button').boundingBox();
        const side=await $(sel).boundingBox();
        assert(Math.abs(side.width/main.width-.86)<.02);
        assert(h.x>=w.x-1&&h.x+h.width<=w.x+w.width+1);
        assert(Math.abs(h.width/w.width-.09)<.01);
      }
      if(width===1024)await grab('desktop');
    }
    await page.setViewportSize({width:390,height:820});
    await button('Текст').tap();
    assert.equal(await $('.mp-words button').count(),4);
    assert.equal(await $('.mp-words [aria-current]').innerText(),'Метка 49');
    await grab('lyrics');
    await button('Метка 77').tap();
    assert(Math.abs(Number(await slider.inputValue())-77.25)<.1);
    await slider.fill('49');
    await button('Изменить').tap();
    await $('textarea').fill('<script>строка текста</script>');
    await select.selectOption('pulse');
    await button('Очередь').tap();await grab('queue');
    await button('Текст').tap();
    assert.equal(await $('textarea').inputValue(),'<script>строка текста</script>');
    await button('Готово').tap();
    assert.equal(await $('.mp-words').textContent(),'<script>строка текста</script>');
    assert.equal(await $('.mp-words script').count(),0);
    await button('Плеер').tap();assert.equal(await select.inputValue(),'pulse');
    assert.equal(await slider.inputValue(),'49');
    for(const id of ['wave','glow','gradient','spectrum','pulse','line']){
      await select.selectOption(id);
      if(id!=='line'){
        await button('Воспроизвести').tap();await button('Пауза').waitFor();
        const frame=await shot();await wait(280);assert.notEqual(await shot(),frame);
        await button('Пауза').tap();await button('Воспроизвести').waitFor();
        const paused=await shot();await wait(160);assert.equal(await shot(),paused);
      }
    }
    await select.selectOption('wave');
    await page.emulateMedia({reducedMotion:'reduce'});
    await button('Воспроизвести').tap();await button('Пауза').tap();
    await page.emulateMedia({reducedMotion:'no-preference'});
    await button('Увеличить обложку').tap();await button('Уменьшить обложку').tap();
    await $('.mp-next .mp-edge').tap();await waitForTrack('Море');await wait(380);
    assert.equal(await $('.mp-next').count(),0);
    await $('.mp-prev .mp-edge').tap();await waitForTrack('Летний вечер');await wait(380);
    const cdp=await page.context().newCDPSession(page);
    const box=await $('.mp-current').boundingBox();
    for(let n=0;n<9;n++){
      await cdp.send('Input.dispatchTouchEvent',{type:n?'touchMove':'touchStart',touchPoints:[{x:box.x+box.width/2+n*13,y:box.y+box.height/2}]});
    }
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await cdp.detach();
    await waitForTrack('Выходной');await wait(370);
    await $('.mp-zoom').focus();await page.keyboard.press('ArrowRight');await waitForTrack('Летний вечер');
    await button('Пауза').tap();
    const image=Buffer.from(await page.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=64;const ctx=c.getContext('2d');ctx.fillStyle='#2c848c';ctx.fillRect(0,0,64,64);return c.toDataURL().split(',')[1]}),'base64');
    await $('[data-in="art"]').setInputFiles({name:'обложка.png',mimeType:'image/png',buffer:image});
    await page.waitForFunction(()=>document.querySelector('.mp-current img')?.naturalWidth===64);
    await button('Очередь').tap();await button('Поднять трек 2').tap();
    assert.equal(await $('.mp-pick').first().innerText(),'Летний вечер');
    await button('Перемешать').tap();await button('Перемешать').tap();
    assert.equal(await $('.mp-pick').first().innerText(),'Летний вечер');
    await button('Без повтора').tap();await button('Повтор очереди').tap();await button('Повтор трека').tap();
    for(let n=0;n<3;n++)await button('Убрать из очереди трек 1').tap();
    assert(await slider.isDisabled());assert(await button('Воспроизвести').isDisabled());
    await page.evaluate(()=>window.api.destroy());
    assert.equal(await root.count(),0);
    await page.reload();assert.equal(await select.inputValue(),'wave');
    assert.deepEqual(web,[]);assert.deepEqual(errors,[]);
    console.log('PASS: local files, WAV, PNG, LRC, six styles, pause, seek, draft, queue, cover edges, touch swipe, keyboard, 7 widths, no network.');
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

