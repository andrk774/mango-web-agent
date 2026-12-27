'use strict';
// No imported SVG or HTML. Construct SVG solely from validated primitives and local bitmap data.
const CreativeDraw=(()=>{
 const sizes=['1440x960','1080x1080','1080x1920','1920x1080','1240x1754'];
 const dims=p=>p.size.split('x').map(Number);
 const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 const color=s=>typeof s==='string'&&/^#[0-9a-f]{6}$/i.test(s);
 const check=(b,s='Повреждён проект или превышен лимит')=>{if(!b)throw Error(s)};
 const range=(v,l,h)=>Number.isFinite(v)&&v>=l&&v<=h;
 const integer=(v,l,h)=>Number.isInteger(v)&&range(v,l,h);
 const str=(s,n)=>typeof s==='string'&&s.length<=n;
 const layer=(kind,hex,x=.5,y=.5,extra={})=>({kind,hex,x,y,scale:100,alpha:100,visible:true,bright:100,contrast:100,sat:100,mask:'none',...extra});
 const label=(s,x,y,size,hex='#fff8dc')=>layer('text',hex,x,y,{text:s,font:size});
 const presets=[
  ['#123e42','#ff8150','#ffca68'],['#292953','#914657','#f89a62'],['#193a65','#217970','#c0ead2'],['#1f2946','#4960a9','#f4beb9']
 ];
 function template(i=0,title='',colors=presets[0],seed=12){
  const [dark,mid,light]=colors;
  const p={size:sizes[[0,1,3,4,0][i]],layers:[layer('background',i===4?'#ffffff':dark)]};
  if(i===4)return p;
  if(i===0)p.layers.push(layer('scene',light,.5,.5,{mid,dark,seed}),
   label('M   /   0 1      •      П У Т Е В О Д И Т Е Л Ь',.5,.10,.019),
   label(title||'СЕВЕР',.5,.212,.117),label('М Е С Т А ,   Г Д Е   Т И Х О',.5,.946,.019));
  if(i===1)p.layers.push(layer('ellipse',mid,.8,.1,{scale:240}),layer('ellipse',light,.87,.21,{scale:196}),
   label('НОВАЯ  СЕРИЯ     /     01',.35,.13,.035),label(title||'В движении',.5,.63,.124),label('Заметки из путешествий',.5,.755,.045,light));
  if(i===2)p.layers.push(layer('rect',mid,.80,.5,{scale:180}),layer('ellipse',light,.82,.48,{scale:94}),
   label('MANGO   /   ИДЕИ',.24,.18,.027,light),label(title||'Новый проект',.34,.48,.077),label('Концепция и план',.25,.64,.032));
  if(i===3)p.layers.push(layer('ellipse',mid,.5,.42,{scale:230}),layer('ellipse',dark,.5,.48,{scale:210}),
   label('1 8    /    0 7',.5,.18,.05),label(title||'ЛЕТО',.5,.56,.216,light),label('Открытая сцена',.5,.84,.058));
  return p
 }
 function validate(p){
  check(p?.schema==='mango-creative-1'&&Array.isArray(p.pages)&&integer(p.pages.length,1,24));
  let total=0,count=0,images=0;
  for(const page of p.pages){
   check(sizes.includes(page.size)&&Array.isArray(page.layers)&&integer(page.layers.length,1,70));
   let special=0;
   for(const l of page.layers){
    check(color(l.hex)&&range(l.x,-4,5)&&range(l.y,-4,5)&&range(l.scale,10,350)&&range(l.alpha,0,100)
     &&range(l.bright,20,200)&&range(l.contrast,20,200)&&range(l.sat,0,200)&&typeof l.visible==='boolean'
     &&['none','round','circle'].includes(l.mask));
    count++;
    switch(l.kind){
     case 'scene':check(color(l.mid)&&color(l.dark)&&integer(l.seed,0,4294967295));break;
     case 'text':check(str(l.text,110)&&range(l.font,.01,.5));break;
     case 'image':
      check(str(l.data,16*1024*1024)&&/^data:image\/(?:jpeg|png);base64,[A-Za-z0-9+/]+=*$/.test(l.data)&&integer(l.w,1,4096)&&integer(l.h,1,4096));images++;break;
     case 'soft':case 'erase':special++; // fall through
     case 'curve':case 'pen':
      check(range(l.width,1,140)&&Array.isArray(l.pts)&&integer(l.pts.length,1,2048));
      check(l.pts.every(a=>Array.isArray(a)&&a.length===2&&a.every(v=>range(v,-1,2))));
      total+=l.pts.length;break;
     default:check(['rect','ellipse','background'].includes(l.kind))
    }
   }
   check(special<=6,'На странице доступно шесть операций ретуши и ластика')
  }
  check(count<=440&&total<=60000&&images<=36,'Слишком много слоёв или точек');
  check(Array.isArray(p.tasks)&&p.tasks.length<=120&&p.tasks.every(t=>str(t.text,140)&&str(t.owner,70)&&str(t.due,10)&&integer(t.stage,0,2)));
  check(Array.isArray(p.history)&&p.history.length<=60&&p.history.every(s=>str(s,300)));
  check(Array.isArray(p.steps)&&p.steps.length<=12&&p.steps.every(o=>['mono','warm','vivid','mirror','square','wide','mark'].includes(o)));
  return p
 }
 function scene(l,w,h){
  let state=l.seed,rand=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296);
  const a=l.hex,b=l.mid,d=l.dark;
  let s='<rect width="1000" height="800" fill="'+d+'"/><path fill="'+b+'" d="M0 270 Q250 305 465 250 T1000 227V660H0Z"/>';
  for(let i=0;i<60;i++)s+='<circle fill="#fff7cc" cx="'+Math.round(rand()*1000)+'" cy="'+Math.round(rand()*310)+'" r="'+(i%3+1)*.55+'"/>';
  s+='<circle cx="508" cy="408" r="137" fill="'+a+'"/>';
  for(let j=0;j<3;j++){
   let path='M-20 800';
   for(let i=-20;i<=1040;i+=25){
    const y=400+j*65+Math.sin(i*.013+j*1.6)*26+rand()*35-90*Math.abs(i-500)/500;
    path+='L'+i+' '+Math.round(y)
   }
   s+='<path d="'+path+'V800Z" fill="'+d+'" opacity="'+[.46,.7,1][j]+'"/>'
  }
  s+='<path d="M0 547H1000V800H0Z" fill="'+a+'" opacity=".8"/>';
  for(let i=0;i<76;i++){
   const y=Math.round(rand()*220);
   s+='<rect x="'+Math.round(520+(rand()-.5)*(155+y*1.2))+'" y="'+(547+y)+'" width="'+Math.round(rand()*92+5)+'" height="'+(2+i%3)+'" rx="2" fill="'+[b,d,'#fff3b3'][i%3]+'" opacity=".56"/>'
  }
  for(const side of [1,-1]){
   s+='<g transform="translate('+(side===1?0:1000)+' 0) scale('+side+' 1)" fill="'+d+'">';
   s+='<path d="M0 509L460 660 215 700 700 762 1000 800H0Z"/>';
   for(let i=0;i<47;i++){
    const x=rand()*342,y=570+x*.26,k=(395-x)*(.24+rand()*.6);
    s+='<path transform="translate('+Math.round(x)+' '+Math.round(y)+') scale('+(k/100).toFixed(2)+')" d="M0-100L-12-65H-7L-20-41H-12L-27-8H-3V6H3V-8H27L12-41H20L7-65H12Z"/>'
   }s+='</g>'
  }
  return '<g transform="scale('+w/1000+' '+h/800+')">'+s+'</g>'
 }
 function svg(p){
  const [w,h]=dims(p),u=Math.min(w,h);
  let defs='',body='<rect width="100%" height="100%" fill="white"/>';
  for(const [i,l] of p.layers.entries()){
   if(!l.visible)continue;
   const transform='translate('+((l.x-.5)*w)+' '+((l.y-.5)*h)+') translate('+w/2+' '+h/2+') scale('+l.scale/100+') translate('+-w/2+' '+-h/2+')';
   let item='';
   if(l.kind==='background')item='<rect width="100%" height="100%" fill="'+l.hex+'"/>';
   else if(l.kind==='scene')item=scene(l,w,h);
   else if(l.kind==='ellipse')item='<circle cx="50%" cy="50%" r="'+u*.24+'" fill="'+l.hex+'"/>';
   else if(l.kind==='rect')item='<rect x="25%" y="36%" width="50%" height="28%" rx="18" fill="'+l.hex+'"/>';
   else if(l.kind==='text'){
    const font=Math.min(w*l.font,w*1.45/Math.max(1,l.text.length));
    item='<text x="50%" y="50%" text-anchor="middle" dy=".34em" fill="'+l.hex+'" font-family="Arial,sans-serif" font-weight="bold" font-size="'+font+'">'+esc(l.text)+'</text>'
   }else if(l.kind==='image'){
    item='<image href="'+l.data+'" x="0" y="0" width="100%" height="100%" preserveAspectRatio="xMidYMid meet"/>'
   }else{
    const a=l.pts.map(([x,y])=>Math.round(x*w)+' '+Math.round(y*h));
    let path='M'+a[0]+'l.01 .01';
    if(l.kind==='curve'&&a.length>2)path+='Q'+a[Math.floor(a.length/2)]+' '+a.at(-1);
    else if(a.length>1)path+='L'+a.slice(1).join(' ');
    const stroke=hex=>'<path transform="'+transform+'" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="'+l.width+'" stroke="'+hex+'" d="'+path+'"/>';
    if(l.kind==='erase'||l.kind==='soft'){
     const blur=l.kind==='soft';
     defs+='<mask id="m'+i+'"><rect width="100%" height="100%" fill="'+(blur?'black':'white')+'"/>'+stroke(blur?'white':'black')+'</mask>';
     if(blur){
      defs+='<filter id="b'+i+'"><feGaussianBlur stdDeviation="8"/></filter>';
      body='<g id="prior'+i+'">'+body+'</g><g opacity="'+l.alpha/100+'" mask="url(#m'+i+')"><use href="#prior'+i+'" filter="url(#b'+i+')"/></g>'
     }else body='<g mask="url(#m'+i+')">'+body+'</g>';
     continue
    }
    item=stroke(l.hex)
   }
   let attr='';
   if(l.mask!=='none'){
    defs+='<clipPath id="c'+i+'">'+(l.mask==='circle'?'<circle cx="50%" cy="50%" r="'+u*.46+'"/>':'<rect x="5%" y="5%" width="90%" height="90%" rx="'+u*.10+'"/>')+'</clipPath>';
    attr+=' clip-path="url(#c'+i+')"'
   }
   if(l.bright!==100||l.contrast!==100||l.sat!==100){
    const slope=l.bright*l.contrast/10000,bias=(1-l.contrast/100)*.5;
    defs+='<filter id="f'+i+'" color-interpolation-filters="sRGB"><feColorMatrix type="saturate" values="'+l.sat/100+'"/><feComponentTransfer>'+['R','G','B'].map(c=>'<feFunc'+c+' type="linear" slope="'+slope+'" intercept="'+bias+'"/>').join('')+'</feComponentTransfer></filter>';
    attr+=' filter="url(#f'+i+')"'
   }
   body+='<g opacity="'+l.alpha/100+'" '+(l.pts?'':'transform="'+transform+'"')+attr+'>'+item+'</g>'
  }
  return '<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'"><defs>'+defs+'</defs>'+body+'</svg>'
 }
 function canvas(w,h){const c=node('canvas');c.width=w;c.height=h;return c}
 async function raster(p){
  const [w,h]=dims(p),im=new Image(),out=canvas(w,h);
  im.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg(p));
  await im.decode();out.getContext('2d').drawImage(im,0,0);return out
 }
 function bitmapLayer(c){return layer('image','#ffffff',.5,.5,{w:c.width,h:c.height,data:c.toDataURL('image/png')})}

 // Bounded uncompressed, 16-bit, single-sample Bayer DNG. Never alter the source.
 function dng(bytes){
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),le=v.getUint16(0)===0x4949;
  const u16=i=>v.getUint16(i,le),u32=i=>v.getUint32(i,le);
  if(![0x4949,0x4d4d].includes(u16(0))||u16(2)!==42)return;
  const offsets=[u32(4)];
  for(let j=0;j<Math.min(offsets.length,12);j++){
   const start=offsets[j],n=u16(start),tag=new Map();
   check(n<1024);
   for(let k=0;k<n;k++){
    const p=start+2+k*12,id=u16(p),type=u16(p+2),num=u32(p+4),size=[0,1,0,2,4][type];
    if(!size||!num||num>8192||![256,257,258,259,262,273,277,278,279,330,33422,50714,50717].includes(id))continue;
    const base=num*size<=4?p+8:u32(p+8);
    tag.set(id,Array.from({length:num},(_,i)=>size===1?v.getUint8(base+i):size===2?u16(base+i*2):u32(base+i*4)))
   }
   const val=(k,d)=>tag.get(k)?.[0]??d;
   if(!j)offsets.push(...(tag.get(330)||[]).slice(0,11));
   const w=val(256),h=val(257),strips=tag.get(273),counts=tag.get(279),rows=val(278,h),pattern=tag.get(33422);
   if(val(262)!==32803||val(258)!==16||val(259,1)!==1||val(277,1)!==1)continue;
   check(w>1&&h>1&&w*h<=48e6&&rows>0&&strips?.length===Math.ceil(h/rows)&&counts?.length===strips.length);
   check(pattern?.length===4&&[...pattern].sort().join('')==='0112');
   const white=val(50717,65535),black=val(50714,0),cw=Math.floor(w/2),ch=Math.floor(h/2);
   check(white>black);
   for(let i=0;i<strips.length;i++)check(counts[i]>=Math.min(rows,h-i*rows)*w*2&&strips[i]+counts[i]<=bytes.length);
   const c=canvas(cw,ch),ctx=c.getContext('2d'),img=ctx.createImageData(cw,ch),data=img.data;
   const pixel=(x,y)=>Math.pow(Math.max(0,(u16(strips[Math.floor(y/rows)]+2*(y%rows*w+x))-black)/(white-black)),1/2.2)*255;
   for(let y=0;y<ch;y++)for(let x=0;x<cw;x++){
    const i=4*(y*cw+x);
    for(let k=0;k<4;k++)data[i+pattern[k]]+=pixel(2*x+k%2,2*y+(k>>1))/(pattern[k]===1?2:1);
    data[i+3]=255
   }
   ctx.putImageData(img,0,0);return c
  }
 }
 async function decode(file,max=2048){
  check(file&&file.size>0&&file.size<=100*1024**2,'Фото до 100 МиБ');
  let image;
  if(/\.(dng|arw|cr2|nef|raf|rw2)$/i.test(file.name)){
   const bytes=new Uint8Array(await file.arrayBuffer());
   if(/\.dng$/i.test(file.name))try{image=dng(bytes)}catch{}
   if(image)notice('DNG · базовая проявка Bayer в половинном разрешении');
   else{
    const starts=[],candidates=[];
    for(let i=0;i<bytes.length-2;i++){
     if(bytes[i]!==255)continue;
     if(bytes[i+1]===216&&bytes[i+2]===255&&starts.length<16)starts.push(i);
     if(bytes[i+1]===217&&starts.length){
      const from=starts.pop();if(i-from>512&&candidates.length<60)candidates.push([from,i+2])
     }
    }
    for(const [start,end] of candidates.sort((a,b)=>(b[1]-b[0])-(a[1]-a[0])).slice(0,6)){
     try{image=await createImageBitmap(file.slice(start,end,'image/jpeg'));break}catch{}
    }
    check(image,'RAW без доступного JPEG-превью. Поддерживается также несжатый 16-битный Bayer DNG.');
    notice('RAW · используется встроенное JPEG-превью')
   }
  }else{
   check(/\.(jpg|jpeg|png|webp|bmp)$/i.test(file.name),'Выберите JPEG, PNG, WebP, BMP или RAW');
   image=await createImageBitmap(file)
  }
  try{
   const k=Math.min(1,max/Math.max(image.width,image.height));
   const out=canvas(Math.max(1,Math.round(k*image.width)),Math.max(1,Math.round(k*image.height)));
   out.getContext('2d').drawImage(image,0,0,out.width,out.height);return out
  }finally{image.close?.()}
 }
 function sequence(src,steps,title){
  for(const op of steps){
   let {width:w,height:h}=src,tw=w,th=h;
   if(op==='square')tw=th=Math.min(w,h);
   if(op==='wide'){tw=Math.min(w,Math.round(h*16/9));th=Math.round(tw*9/16)}
   const dst=canvas(tw,th),g=dst.getContext('2d');
   g.filter=({mono:'grayscale(1)',vivid:'saturate(1.3) contrast(1.18)',warm:'sepia(.35) saturate(1.3)'})[op]||'none';
   if(op==='mirror'){g.translate(tw,0);g.scale(-1,1)}
   g.drawImage(src,(tw-w)/2,(th-h)/2);
   if(op==='mark'){
    g.fillStyle='#052d2ca8';g.fillRect(0,.89*th,tw,.11*th);g.fillStyle='#fff';
    g.font='bold '+Math.round(th*.046)+'px sans-serif';g.fillText(title,.04*tw,th*.96,.92*tw)
   }
   src=dst
  }
  return src
 }
 return {check,validate,sizes,dims,canvas,raster,layer,template,label,svg,bitmapLayer,decode,dng,sequence,presets}
})();
