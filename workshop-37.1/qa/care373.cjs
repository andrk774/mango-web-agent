// node qa/care373.cjs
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
  p.setDefaultTimeout(3500);
  const errors=[],requests=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>{
    if(r.request().url()==='http://offline.test/')return r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><main><div id="root"></div></main>'});
    requests.push(r.request().url());return r.abort();
  });
  await p.goto('http://offline.test/');
  await p.addStyleTag({content:read(variant==='mobile'?(fs.existsSync(path.join(__dirname,'../android/assets/post.css'))?'android/assets/post.css':'Source/mango-mail/assets/post.css'):'app/hub37.css')+read('app/care373.css')});
  await p.addScriptTag({content:read('app/care373.js')});
  await p.evaluate(()=>{
    window.mangoSaveFile=async(name,blob)=>{
      const image=await createImageBitmap(blob);
      const c=document.createElement('canvas');c.width=image.width;c.height=image.height;
      const x=c.getContext('2d');x.drawImage(image,0,0);
      window.saved={name,type:blob.type,w:image.width,h:image.height,alpha:x.getImageData(1,1,1,1).data[3]};
      image.close();return true;
    };
    window.cleanup=mountCare373(document.querySelector('#root'));
  });
  const el=id=>p.locator('[data-care="'+id+'"]');
  const click=id=>el(id).click();
  const set=(id,v)=>el(id).evaluate((element,v)=>{
    element.value=String(v);
    for(const type of ['input','change'])element.dispatchEvent(new Event(type));
  },v);
  const input=async(type,w=160,h=100)=>{
    const data=await p.evaluate(({type,w,h})=>{
      const c=document.createElement('canvas');c.width=w;c.height=h;
      const x=c.getContext('2d');x.fillStyle='#ffffff';x.fillRect(0,0,w,h);
      x.fillStyle='#904c36';x.fillRect(45,25,70,50);
      return c.toDataURL('image/'+type).split(',')[1];
    },{type,w,h});
    await el('file').setInputFiles({name:'фото.'+type,mimeType:'image/'+type,buffer:Buffer.from(data,'base64')});
    await p.waitForFunction(type=>document.querySelector('[data-care=meta]').textContent.includes('фото.'+type)||document.querySelector('.c373-error'),type);assert.equal(await p.locator('.c373-error').count(),0,await el('notice').textContent());
  };
  const pixel=(x,y)=>el('image').evaluate((c,[x,y])=>Array.from(c.getContext('2d').getImageData(x,y,1,1).data),[x,y]);
  const exportImage=async type=>{
    await el('format').selectOption(type);
    await p.evaluate(()=>{window.saved=null;});
    await click('prepare');await p.waitForFunction(()=>document.querySelector('[data-care=size]').textContent.includes('Готовый файл'));
    await click('save');await p.waitForFunction(()=>window.saved);
    return p.evaluate(()=>saved);
  };
  await input('png');await el('tools').waitFor();
  assert.equal((await pixel(2,2))[3],255);
  await el('image').click({position:{x:7,y:7}});
  assert.equal((await pixel(2,2))[3],0);
  assert.equal((await pixel(80,50))[3],255);
  await click('erase');await el('image').click();assert.equal((await pixel(80,50))[3],0);
  await click('restore');await el('image').click();assert.equal((await pixel(80,50))[3],255);
  await click('undo');assert.equal((await pixel(80,50))[3],0);
  await click('undo');assert.equal((await pixel(80,50))[3],255);
  await click('compare');assert.equal(await el('split').inputValue(),'50');
  await set('sharp',80);assert.notEqual((await pixel(45,40))[0],144);
  await set('scale',50);
  const out=await exportImage('PNG');
  assert.deepEqual([out.w,out.h,out.alpha,out.type],[80,50,0,'image/png']);
  assert.equal((await exportImage('JPEG')).alpha,255);
  assert.equal((await exportImage('WebP')).type,'image/webp');
  assert(await p.evaluate(()=>document.body.scrollWidth<=innerWidth+1));
  await click('reset');assert.equal((await pixel(2,2))[3],255);
  await input('jpeg');await input('webp',1600,1200);
  await set('scale',200);assert(await el('save').isDisabled());
  await el('file').setInputFiles({name:'spoof.png',mimeType:'image/png',buffer:Buffer.from('<svg onload="throw 1"/>')});
  await p.waitForFunction(()=>document.querySelector('[data-care=notice]').textContent.includes('Не удалось'));
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
  await p.evaluate(()=>cleanup());
  console.log(variant,'OK');await p.close();
 }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
