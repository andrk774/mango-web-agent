'use strict';
window.BusinessCampaign=(()=>{
 const el=k=>$('bz'+k),canvas=el('Poster'),ctx=canvas.getContext('2d');
 const colors={jade:['#103e35','#93ddac','#ffcd71'],night:['#161d48','#a8bbff','#ffb6ae'],red:['#501a32','#ffb99d','#ffd975']};
 let photo=null,rec=null,frame=0,stopped=false,loading=0;
 const escape=s=>String(s).replace(/[<>&"']/g,x=>'&#'+x.charCodeAt(0)+';');
 const read=()=>Object.fromEntries(['Brand','Offer','Pitch','CTA','Color'].map(k=>[k,el(k).value.trim()]));
 const valid=()=>{
  const r=read();
  if(Object.values(r).some(v=>!v))throw Error('Заполните все поля кампании');
  return r
 };
 const plan=r=>['01   Знакомство · '+r.Brand+'\n'+r.Offer,'02   О предложении\n'+r.Pitch,'03   Приглашение\n'+r.Offer+' · '+r.CTA].join('\n\n');
 function circle(x,y,r,c){ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fillStyle=c;ctx.fill()}
 function line(s,x,y,width,size,weight,color){
  ctx.fillStyle=color;ctx.font=weight+' '+size+'px Arial, sans-serif';ctx.fillText(s,x,y,width)
 }
 function wrap(s,y,size,height,weight,color){
  const w=944;
  let lines=[];
  while(size>=16){
   ctx.font=weight+' '+size+'px Arial,sans-serif';
   lines=[''];
   for(const word of s.split(/\s+/)){
    const i=lines.length-1,chunk=(lines[i]+' '+word).trim();
    if(ctx.measureText(chunk).width<=w)lines[i]=chunk;
    else{
     if(lines[i])lines.push('');
     for(const char of word){
      if(ctx.measureText(lines.at(-1)+char).width>w)lines.push('');
      lines[lines.length-1]+=char
     }
    }
   }
   if(lines.length*size*1.16<=height)break;size-=2
  }
  for(const v of lines){line(v,68,y+size,w,size,weight,color);y+=size*1.16}
 }
 function draw(t=0,r=read()){
  if(stopped)return;
  const [base,light,warm]=colors[r.Color],a=Math.sin(t*Math.PI*2);
  ctx.fillStyle=base;ctx.fillRect(0,0,1080,1080);
  ctx.save();ctx.translate(776,186);ctx.rotate(.3+t*Math.PI/2);
  for(let i=0;i<8;i++){ctx.rotate(Math.PI/4);circle(158,0,82,i%2?light:warm)}
  circle(0,0,123,base);ctx.restore();
  if(photo){
   ctx.save();circle(776,186,161,warm);ctx.clip();
   const size=Math.min(photo.width,photo.height),w=322+14*a;
   ctx.drawImage(photo,(photo.width-size)/2,(photo.height-size)/2,size,size,776-w/2,186-w/2,w,w);ctx.restore()
  }
  circle(85,80,18,warm);line(r.Brand,125,95,388,35,700,'white');
  ctx.fillStyle=light;ctx.fillRect(68,355,140+45*a,8);
  wrap(r.Offer,428+10*a,96,268,700,'white');
  wrap(r.Pitch,720,37,181,400,light);
  ctx.fillStyle=warm;ctx.beginPath();ctx.roundRect(68,934,944,87,44);ctx.fill();
  line(r.CTA,113,991,846,37,700,base);
  if(!t)el('Smm').textContent=plan(r)
 }
 const png=()=>new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Не удалось создать PNG')),'image/png'));
 async function save(file,name){
  if(stopped)return;
  return download(name,new Uint8Array(await file.arrayBuffer()))
 }
 for(const k of ['Brand','Offer','Pitch','CTA','Color'])el(k).oninput=()=>draw();
 el('Avatar').onchange=guard(async()=>{
  const f=el('Avatar').files[0],token=++loading;
  photo?.close();photo=null;draw();
  if(!f)return;
  if(f.size>8*1024**2||!['image/jpeg','image/png','image/webp'].includes(f.type))throw Error('Выберите PNG, JPEG или WebP до 8 МиБ');
  const im=await createImageBitmap(f,{resizeWidth:720});
  if(stopped||token!==loading){im.close();return}
  photo=im;draw()
 });
 click('bzPost',async()=>{valid();draw();await save(await png(),'Mango-post.png')});
 click('bzTransfer',async()=>{
  valid();draw();const file=new File([await png()],'Mango-post.png',{type:'image/png'});
  if(!stopped)await MangoCreative.picture(file)
 });
 click('bzPosts',()=>txt('Mango-posts.txt',plan(valid())));
 click('bzCopywriter',()=>MangoBusiness.prepare('Придумай короткий рекламный текст до 160 знаков по предложению. Не добавляй цены и скидки.',plan(valid())));
 const page=(title,css,body,nonce='')=>'<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\';img-src data:;script-src '+(nonce?"'nonce-"+nonce+"'":"'none'")+';style-src \'unsafe-inline\';base-uri \'none\';form-action \'none\'"><title>'+escape(title)+'</title><style>*{box-sizing:border-box}body{margin:0;font:18px/1.5 system-ui;overflow-wrap:anywhere}h1,h2,p{margin:0 0 .5em}h1{font-size:clamp(33px,5.3vw,82px);line-height:1.07;letter-spacing:-.035em}p{white-space:pre-wrap}'+css+'</style><body>'+body+'</body></html>';
 // Kept independent of the desktop. Only the client can choose to export a request.
 function requestFile(){
  const form=document.querySelector('form');
  form.onsubmit=e=>{
   e.preventDefault();
   const data={format:'Mango-Request/1',service:document.querySelector('h1').textContent};
   for(const id of ['name','contact','start']){
    const input=document.getElementById(id);
    data[id]=input.value.trim();if(!data[id]){input.focus();return}
   }
   const a=document.createElement('a');
   a.download='Mango-request.json';a.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));
   a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
   form.querySelector('output').textContent='Передайте файл организатору лично или через защищённый канал. Дождитесь подтверждения времени.'
  }
 }
 click('bzSite',()=>{
  const r=valid(),[base,light,warm]=colors[r.Color];
  draw();
  const css='body{color:white;background:'+base+'}main{display:grid;grid-template-columns:1.12fr 1fr;gap:6vw;align-items:center;max-width:1500px;min-height:100vh;margin:auto;padding:7vw}b{display:block;margin:0 0 2em;color:'+light+'}img{width:100%;border-radius:32px;box-shadow:0 20px 70px #0004}footer{margin-top:2em;padding:20px;color:'+base+';background:'+warm+';border-radius:20px}@media(max-width:750px){main{grid-template-columns:1fr}}';
  const body='<main><div><b>'+escape(r.Brand)+'</b><h1>'+escape(r.Offer)+'</h1><p>'+escape(r.Pitch)+'</p><footer>Запись и вопросы<br><strong>'+escape(r.CTA)+'</strong></footer></div><img alt="Афиша" src="'+canvas.toDataURL('image/jpeg',.91)+'"></main>';
  const nonce=crypto.randomUUID().replaceAll('-','');
  const extra='form{max-width:680px;padding:5vw;margin:auto}label,output{display:block;margin:20px 0}input,button{display:block;background:white;padding:14px;border:none;width:100%;margin-top:5px;border-radius:10px;font:inherit}button{background:'+warm+';cursor:pointer}a{color:'+light+'}';
  const form='<form id="book"><h2>Заявка на запись</h2><p>Укажите удобное время. Данные останутся в файле на вашем устройстве. Автоматической отправки нет.</p><label>Имя<input required id="name" maxlength="100"></label><label>Способ связи<input required id="contact" maxlength="100"></label><label>Желаемое время<input type="datetime-local" id="start" required min="2000-01-01T00:00" max="2099-12-31T23:59"></label><button>Скачать заявку для Mango</button><output></output></form>';
  const source=body.replace('</footer>','</footer><br><a href="#book">Подготовить заявку ↓</a>')+form+'<script nonce="'+nonce+'">('+requestFile.toString()+')()</script>';
  return txt('Mango-site.html',page(r.Brand,css+extra,source,nonce))
 });
 // One short, silent VP8 track. Frames have explicit timestamps independent of UI paint speed.
 function webm(blocks){
  const be=(n,width)=>Uint8Array.from({length:width},(_,i)=>n>>>((width-1-i)*8)&255);
  const tag=(id,...payload)=>{
   const data=new Blob(payload);
   if(data.size>=0xfffffff)throw Error('Превышен размер WebM');
   const head=Uint8Array.from(id.match(/../g),s=>parseInt(s,16));
   return new Blob([head,be(0x10000000+data.size,4),data])
  };
  const u=(k,n,w=1)=>tag(k,be(n,w)),duration=new ArrayBuffer(8);
  new DataView(duration).setFloat64(0,6000);
  const header=tag('1a45dfa3',u('4286',1),u('42f7',1),u('42f2',4),u('42f3',8),tag('4282','webm'),u('4287',2),u('4285',2));
  const info=tag('1549a966',u('2ad7b1',1000000,3),tag('4d80','Mango'),tag('5741','Mango'),tag('4489',duration));
  const video=tag('e0',u('b0',1080,2),u('ba',1080,2));
  const tracks=tag('1654ae6b',tag('ae',u('d7',1),u('73c5',1),u('83',1),tag('86','V_VP8'),u('23e383',40000000,4),video));
  const cluster=tag('1f43b675',u('e7',0),...blocks.map(({t,key,buf})=>tag('a3',new Uint8Array([129,t>>8,t&255,key?128:0]),buf)));
  return new Blob([header,tag('18538067',info,tracks,cluster)],{type:'video/webm'})
 }
 async function encodeMovie(r){
  if(!window.VideoEncoder||!window.VideoFrame)return null;
  const config={codec:'vp8',width:1080,height:1080,bitrate:3500000,framerate:25,latencyMode:'quality'};
  if(!(await VideoEncoder.isConfigSupported(config).catch(()=>null))?.supported)return null;
  const blocks=[];
  let failure=null;
  const encoder=new VideoEncoder({
   output(chunk){
    const buf=new Uint8Array(chunk.byteLength);chunk.copyTo(buf);
    blocks.push({buf,key:chunk.type==='key',t:chunk.timestamp/1000})
   },error(err){failure=err}
  });
  try{
   encoder.configure(config);
   for(let i=0;i<150;i++){
    if(stopped)return null;
    if(failure)throw failure;
    draw(i/150,r);
    const f=new VideoFrame(canvas,{timestamp:i*40000,duration:40000});
    try{encoder.encode(f,{keyFrame:i%50===0})}finally{f.close()}
    if(i%10===9){
     el('RenderState').textContent='Создаём WebM · '+(i+1)+' / 150';
     await encoder.flush()
    }
   }
   if(failure||blocks.length!==150||blocks.some((v,i)=>v.t!==40*i))throw Error('Не удалось записать все кадры WebM');
   return webm(blocks)
  }finally{if(encoder.state!=='closed')encoder.close()}
 }
 click('bzMovie',async()=>{
  const r=valid();
  if(rec||stopped)return;
  const controls=[...el('Movie').closest('article').querySelectorAll('input,button,select,textarea')];
  let stream;
  rec={};
  try{
   controls.forEach(b=>b.disabled=true);
   el('RenderState').textContent='Подготовка WebM…';
   const clip=await encodeMovie(r);
   if(stopped)return;
   if(clip){await save(clip,'Mango-promo.webm');return}
   if(!window.MediaRecorder||!canvas.captureStream||!MediaRecorder.isTypeSupported('video/webm'))throw Error('Для экспорта WebM откройте Mango в Chromium.');
   stream=canvas.captureStream(25);
   const parts=[];
   const writer=rec=new MediaRecorder(stream,{mimeType:'video/webm',videoBitsPerSecond:3500000});
   controls.forEach(b=>b.disabled=true);
   el('RenderState').textContent='Создаём ролик · 6 секунд. Оставьте вкладку открытой.';
   await new Promise((resolve,reject)=>{
    writer.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};
    writer.onstop=resolve;writer.onerror=()=>reject(Error('Сбой записи WebM'));
    const start=performance.now();
    function paint(){
     if(stopped)return;
     const t=(performance.now()-start)/6000;
     if(t>=1){if(writer.state==='recording')writer.stop();return}
     draw(t,r);frame=requestAnimationFrame(paint)
    }
    writer.start(500);paint()
   });
   if(stopped)return;
   const blob=new Blob(parts,{type:'video/webm'});
   if(!blob.size)throw Error('Пустой ролик');
   await save(blob,'Mango-promo.webm')
  }finally{
   cancelAnimationFrame(frame);stream?.getTracks().forEach(s=>s.stop());rec=null;
   if(!stopped){controls.forEach(b=>b.disabled=false);draw();el('RenderState').textContent='Экспорт WebM · 6 секунд, без звука.'}
  }
 });
 function slides(rows,month){
  const css='html{scroll-snap-type:y proximity}section{scroll-snap-align:start;padding:7vw;min-height:100vh;background:#103f36;color:white;display:flex;flex-direction:column;justify-content:center}section:nth-child(even){color:#113e36;background:#ffe3a9}b{margin-bottom:2em}p{font-size:clamp(18px,2.4vw,38px)}a{color:inherit;margin-top:2em}@media print{@page{size:landscape;margin:0}section{print-color-adjust:exact;break-after:page;min-height:99vh;padding:6vw}section:last-child{break-after:auto}a{display:none}h1{font-size:4vw}p{font-size:1.7vw}}';
  const body=rows.map(([tag,title,body],i)=>'<section id="p'+i+'"><b>MANGO &nbsp; / &nbsp; 0'+(i+1)+' &nbsp; · &nbsp; '+escape(tag)+'</b><h1>'+escape(title)+'</h1><p>'+escape(body)+'</p><a href="#p'+((i+1)%rows.length)+'">'+(i+1===rows.length?'В начало':'Далее →')+'</a></section>').join('');
  return txt('Mango-sales-'+month+'.html',page('Продажи · '+month,css,body))
 }
 function stop(){stopped=true;cancelAnimationFrame(frame);if(rec?.state==='recording')rec.stop();photo?.close();canvas.width=1}
 return {draw,stop,slides}
})();

