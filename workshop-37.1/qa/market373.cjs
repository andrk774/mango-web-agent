// Run with node qa/market373.cjs. No app service, credentials or external sites needed.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',args:['--disable-gpu']});
 try{
 for(const variant of ['mobile','desktop']){
  const p=await b.newPage({viewport:{width:variant==='mobile'?355:1280,height:850}});
  const errors=[];
  p.setDefaultTimeout(2200);
  p.on('pageerror',e=>errors.push(e.message));
  const requests=[];
  await p.route('**/*',r=>{
    if(r.request().url()==='http://offline.test/')return r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><main><div id="root"></div></main>'});
    requests.push(r.request().url());return r.abort();
  });
  await p.goto('http://offline.test/');
  await p.addStyleTag({content:read(variant==='mobile'?(fs.existsSync(path.join(__dirname,'../android/assets/post.css'))?'android/assets/post.css':'Source/mango-mail/assets/post.css'):'app/hub37.css')+read('app/market373.css')});
  await p.addScriptTag({content:read('app/guard-core376.js')});
  await p.addScriptTag({content:read('app/market373.js')});
  await p.evaluate(variant=>{
    window.mangoSaveFile=async(name,data)=>{window.saved={name,data};return true};
    if(variant==='desktop')window.mangoStore373=localStorage;else window.MangoPost={};
  },variant);
  const mount=(mode,ns=variant)=>p.evaluate(([mode,ns])=>mountMarket373(document.querySelector('#root'),mode,ns),[mode,ns]);
  const el=id=>p.locator('[data-m3="'+id+'"]');
  const fill=(id,text)=>el(id).fill(text);
  const click=id=>el(id).click();
  const content=id=>el(id).innerText();
  const overflow=async()=>assert.ok(await p.evaluate(()=>document.body.scrollWidth<=innerWidth+1));
  const send=(id,data)=>el(id).setInputFiles(Object.entries(data).map(([name,body])=>({name,mimeType:'text/plain',buffer:Buffer.from(body)})));
  await mount('geo');
  await fill('url','https://example.org/article');
  await fill('brand','Манго');
  await send('pages',{
    'index.html':'<title>Главная</title><img src="http://blocked.test/image"><iframe src="http://blocked.test/"></iframe><script>throw new Error("unsafe")</script><a href="article.html#x">ok</a><a href="gone.html">missing</a>',
    'article.html':'<title>Дубль</title><a href="http://example.org.evil.test/missing">External</a>',
    'orphan.htm':'<title>дубль</title>',
    'robots.txt':'User-agent: *\nDisallow: /*.html$\nAllow: /article.html$\nUser-agent: OAI-SearchBot\nDisallow: /\nUser-agent: Claude-SearchBot\nDisallow: /article',
    'sitemap.xml':'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://example.org/article</loc></url><url><loc>https://example.org/no.html</loc></url></urlset>'
  });
  await click('downloadReport');
  const report=await p.evaluate(()=>JSON.parse(saved.data));
  await click('saveBundle');
  const copy=await p.evaluate(()=>saved.data);
  await send('bundle',{'mango-site.json':copy});
  await p.waitForFunction(()=>document.querySelector('.m3-msg').textContent.includes('Готово'));
  await click('downloadReport');
  assert.deepEqual(await p.evaluate(()=>JSON.parse(saved.data)),report);
  assert.equal(await el('url').inputValue(),'https://example.org/article');
  assert.equal(report.pages.length,3);
  assert.deepEqual(report.missing,['/no.html']);
  const page=report.pages.find(d=>d.path==='/article.html');
  assert.equal(page.incoming,1);assert(page.inMap&&page.duplicate&&!page.orphan);
  assert.deepEqual(page.robots.map(r=>r.allow),[false,false,true,true]);
  assert.deepEqual(report.pages.find(d=>d.path==='/').broken,['/gone.html']);
  assert(report.pages.find(d=>d.path==='/orphan.htm').orphan);
  await overflow();
  await send('pages',{'index.html':'<h1>x</h1>'});
  await p.waitForFunction(()=>document.querySelector('[data-m3=report]').textContent.includes('Не проверено'));
  await click('journal');
  await fill('source','ChatGPT');await fill('query','Где?');
  await fill('answer','Манговый https://example.org.evil.test/article https://example.org@other.test/article');
  await click('add');
  assert.equal((await content('metrics')).match(/0\s?%/g).length,3);
  const data={'answers.csv':'Дата;Источник;Вопрос;Ответ;Ссылки\n2026-03-18;Claude;"Вопрос; ""А""";"Манго!\nДалее";https://example.org/article#section\n2026-04-17;Gemini;Другой;Без ссылки;https://example.org/article?a=3'};
  await send('importRows',data);
  await p.waitForFunction(()=>document.querySelectorAll('[data-m3=log] details').length===3);
  await send('importRows',data);
  await click('export');
  const exported=await p.evaluate(()=>saved.data);
  assert.match(exported,/"Да";"Да";"Да"/);
  assert.match(exported,/"Нет";"Да";"Нет"/);
  assert.match(exported,/"Нет";"Нет";"Нет"/);
  await mount('geo'); await click('journal');
  assert.equal(await el('log').locator('details').count(),3);
  await overflow();
  await mount('prices');
  await fill('input','sku;barcode;name;cost;price;qty\n01;0005;Товар;20,50;30;10\n02;0006;Товар 2;12;15;1');
  await click('preview');
  assert.match(await content('catalog'),/После подтверждения/);
  await click('confirm');assert.match(await content('totals'),/98,00/);
  await send('priceFile',{'price.csv':'sku;barcode;price\n01;0006;10\n;0005;32\n03;;4'});
  await el('confirm').waitFor();
  assert.match(await content('review'),/разным товарам/);
  assert.match(await content('review'),/На проверку · 2/);
  await overflow();
  await click('confirm');
  await mount('prices');
  assert.match(await content('totals'),/118,00/);
  await fill('input','sku,price\n01,99\n01,88\n02,-1');
  await click('preview');assert(await el('confirm').isDisabled());
  await fill('input','sku,price\n01,99');
  assert.equal(await el('confirm').count(),0);
  await click('preview');await click('cancel');
  assert.match(await content('totals'),/118,00/);
  await click('export');assert.match(await p.evaluate(()=>saved.data),/"0005"/);
  await mount('prices','other');assert.match(await content('catalog'),/После подтверждения/);
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
  console.log(variant,'OK');await p.close();
 }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
