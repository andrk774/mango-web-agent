'use strict';
function CreativeMedia({C,on,pick,saveFile,pdf,base,book,activeSession}){
 const D=CreativeDraw,{check}=D;
 function number(id,lo,hi){
  const v=C(id).valueAsNumber;check(v>=lo&&v<=hi,'Допустимо от '+lo+' до '+hi);return v
 }
 let current='',ac,raw,output;
 const context=()=>ac??=new AudioContext();
 function url(el,blob){
  if(el.src.startsWith('blob:'))URL.revokeObjectURL(el.src);
  el.removeAttribute('src');if(blob)el.src=URL.createObjectURL(blob)
 }
 function audioFrame(buf){
  const w=C('Wave'),g=w.getContext('2d'),a=buf?.getChannelData(0);
  g.fillStyle='#133e37';g.fillRect(0,0,w.width,w.height);g.fillStyle='#8ee3c4';
  for(let x=0;x<w.width;x+=3){
   let amp=0;
   if(a){
    const end=Math.min(a.length,Math.ceil((x+3)*a.length/w.width));
    for(let i=Math.floor(x*a.length/w.width);i<end;i++)amp=Math.max(amp,Math.abs(a[i]))
   }
   const h=Math.max(2,w.height*.9*amp);g.fillRect(x,(w.height-h)/2,2,h)
  }
 }
 function wav(buf){
  const n=buf.numberOfChannels,len=buf.length*n*2,v=new DataView(new ArrayBuffer(44+len));
  const word=(i,text)=>[...text].forEach((c,k)=>v.setUint8(i+k,c.charCodeAt(0)));
  const u32=(i,x)=>v.setUint32(i,x,true),u16=(i,x)=>v.setUint16(i,x,true);
  word(0,'RIFF');u32(4,len+36);word(8,'WAVEfmt ');u32(16,16);u16(20,1);u16(22,n);
  u32(24,buf.sampleRate);u32(28,buf.sampleRate*n*2);u16(32,n*2);u16(34,16);word(36,'data');u32(40,len);
  for(let c=0;c<n;c++){
   const a=buf.getChannelData(c);
   for(let i=0;i<a.length;i++)v.setInt16(44+2*(i*n+c),Math.round(Math.max(-1,Math.min(1,a[i]))*32767),true)
  }
  return new Blob([v.buffer],{type:'audio/wav'})
 }
 on('Audio',()=>pick('audio/*',async f=>{
  check(f.size<64*1024**2,'Запись до 64 МиБ');
  const data=await context().decodeAudioData(await f.arrayBuffer());activeSession();
  check(data.duration<=300&&data.numberOfChannels<=2,'До 5 минут и двух каналов');
  raw=data;output=null;url(C('Before'),f);url(C('After'));audioFrame(raw);
  C('Stats').textContent=f.name+' · '+raw.duration.toFixed(1)+' с · '+raw.sampleRate+' Гц';C('Wav').disabled=true
 }));
 on('Process',()=>{
  check(raw,'Сначала откройте запись');
  const threshold=10**(number('Gate',-80,-15)/20),top=10**(number('Gain',-24,0)/20);
  const rate=raw.sampleRate,r=Math.exp(-2*Math.PI*number('High',0,350)/rate);
  const out=context().createBuffer(raw.numberOfChannels,raw.length,rate);
  let peak=0;
  for(let c=0;c<raw.numberOfChannels;c++){
   const a=raw.getChannelData(c),b=out.getChannelData(c);
   let prev=0,hp=0,env=0,gain=0;
   for(let i=0;i<a.length;i++){
    hp=r*(hp+a[i]-prev);prev=a[i];
    env=Math.max(Math.abs(hp),env*(1-22/rate));
    const gate=Math.min(1,(env/threshold)**2);
    gain+=(gate-gain)*(gate>gain?650:65)/rate;
    b[i]=hp*gain;peak=Math.max(peak,Math.abs(b[i]))
   }
  }
  const k=peak?Math.min(12,top/peak):1;
  for(let c=0;c<out.numberOfChannels;c++){const b=out.getChannelData(c);for(let i=0;i<b.length;i++)b[i]*=k}
  output=wav(out);url(C('After'),output);audioFrame(out);C('Wav').disabled=false;
  C('Stats').textContent='Изменение усиления · '+(20*Math.log10(k)).toFixed(1)+' дБ. Сравните обе записи.'
 });
 on('Wav',()=>saveFile(base()+'.wav',output));
 for(const k of ['After','Before'])C(k).onplay=()=>C(k==='After'?'Before':'After').pause();

 const clips=[],movie=C('Movie');
 let selected=0,playing=false,abort=false,renderId=0;
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 function ready(el,event,run){
  return new Promise((resolve,reject)=>{
   const finish=err=>{clearTimeout(timer);el.removeEventListener(event,ok);el.removeEventListener('error',fail);err?reject(err):resolve()};
   const timer=setTimeout(()=>fail(),12000);
   const ok=()=>finish(),fail=()=>finish(Error('Проверьте кодек и длительность файла'));
   el.addEventListener(event,ok);el.addEventListener('error',fail);run()
  })
 }
 function frame(image,progress,caption){
  const w=movie.width,h=movie.height,g=movie.getContext('2d'),motion=C('Motion').selectedIndex;
  const iw=image.videoWidth||image.width,ih=image.videoHeight||image.height;
  if(!iw||!ih)return;
  const ratio=Math.min(w/iw,h/ih)*(motion===0?1+.1*progress:1);
  g.fillStyle='#102521';g.fillRect(0,0,w,h);g.save();
  if(motion===1)g.globalAlpha=Math.max(0,Math.min(1,progress*10,(1-progress)*10));
  g.drawImage(image,(w-iw*ratio)/2,(h-ih*ratio)/2,iw*ratio,ih*ratio);
  if(caption){
   g.fillStyle='#001e21bd';g.fillRect(0,.76*h,w,h*.15);
   g.fillStyle='#fff';g.textAlign='center';g.font='bold '+Math.round(Math.min(w,h)*.064)+'px sans-serif';
   g.fillText(caption,w/2,h*.86,w*.9)
  }
  g.restore()
 }
 async function seek(v,s){
  if(Math.abs(v.currentTime-s)>.002||v.readyState<2)await ready(v,'seeked',()=>v.currentTime=s)
 }
 function sizes(){[movie.width,movie.height]=[[960,540],[540,960],[720,720]][C('Aspect').selectedIndex]}
 async function timeline(){
  if(playing)return;
  const order=++renderId,item=clips[selected];sizes();
  C('From').disabled=C('To').disabled=C('DelFilm').disabled=!item;
  C('Earlier').disabled=!selected;C('Later').disabled=selected>=clips.length-1;
  C('Seconds').disabled=!!item;
  C('Clips').replaceChildren(...clips.map((v,i)=>{
   const b=button((i+1)+' · '+v.name+' · '+(v.end-v.start).toFixed(2)+' с',()=>{if(!playing){selected=i;return timeline()}});
   b.setAttribute('aria-pressed',String(i===selected));return b
  }));
  C('FilmInfo').textContent=item?'Клип '+(selected+1)+' · '+item.v.duration.toFixed(2)+' с. Укажите начало и конец.':'Слайд-шоу из страниц макета · '+book().pages.length;
  C('From').value=item?.start??'';C('To').value=item?.end??'';
  if(item)await seek(item.v,item.start);
  const source=item?.v||await D.raster(book().pages[0]);
  if(order===renderId&&!playing)frame(source,.18,C('Caption').value)
 }
 on('AddFilm',()=>pick('video/*',async files=>{
  check(files.length+clips.length<=12,'Не больше 12 клипов');
  for(const f of files){
   const v=node('video');v.playsInline=true;v.preload='auto';
   try{
    await ready(v,'loadeddata',()=>url(v,f));activeSession();
    check(Number.isFinite(v.duration)&&v.duration>.08,'Нужен ролик с известной длительностью');
    clips.push({v,name:f.name,start:0,end:v.duration});selected=clips.length-1
   }catch(err){url(v);await timeline();throw err}
  }
  await timeline()
 },true));
 for(const id of ['From','To'])C(id).onchange=guard(async()=>{
  const cut=clips[selected],a=C('From').valueAsNumber,b=C('To').valueAsNumber;
  if(a>=0&&b-a>.05&&b<=cut.v.duration+.0001){cut.start=a;cut.end=Math.min(cut.v.duration,b)}
  else notice('Проверьте границы фрагмента',true);
  await timeline()
 });
 for(const k of ['Aspect','Motion','Caption'])C(k).onchange=guard(timeline);
 function shift(i){clips.splice(selected+i,0,clips.splice(selected,1)[0]);selected+=i;return timeline()}
 on('Earlier',()=>shift(-1));on('Later',()=>shift(1));
 on('DelFilm',()=>{url(clips.splice(selected,1)[0].v);selected=Math.max(0,selected-1);return timeline()});
 async function play(record){
  if(playing)return;
  const seconds=number('Seconds',1,15);
  const queue=clips.length?clips.slice():book().pages.map(p=>({page:p,start:0,end:seconds}));
  const duration=queue.reduce((n,x)=>n+x.end-x.start,0);
  check(duration<=180,'Ограничьте общую длительность тремя минутами');
  check(!record||window.MediaRecorder?.isTypeSupported('video/webm'),'Для WebM нужен MediaRecorder');
  const title=C('Caption').value,parts=[],locks=[...C('Film').querySelectorAll('button,input,select')].filter(el=>!el.disabled&&el!==C('Stop'));
  playing=true;abort=false;renderId++;sizes();C('Stop').hidden=false;locks.forEach(el=>el.disabled=true);
  let dest,stream,rec,done,error;
  try{
   if(clips.length){
    const ctx=context();await ctx.resume();dest=ctx.createMediaStreamDestination()
   }
   if(record){
    stream=movie.captureStream(30);if(dest)stream.addTrack(dest.stream.getAudioTracks()[0]);
    rec=new MediaRecorder(stream,{mimeType:'video/webm',videoBitsPerSecond:3000000});
    done=new Promise(resolve=>rec.onstop=resolve);
    rec.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};
    rec.onerror=()=>{abort=true;error=Error('Ошибка записи WebM')}
   }
   for(const [i,q] of queue.entries()){
    if(abort)break;
    const v=q.v;
    if(v){
     await seek(v,q.start);
     q.source??=context().createMediaElementSource(v);
     q.source.connect(record?dest:context().destination)
    }
    const src=v||await D.raster(q.page);if(abort)break;
    frame(src,0,title);
    if(i===0&&rec)rec.start(500);
    if(v)await v.play();
    const start=performance.now(),len=q.end-q.start;
    while(!abort){
     const t=v?v.currentTime-q.start:(performance.now()-start)/1000;
     if(t>=len||v?.ended)break;
     check(!v?.error&&(performance.now()-start)<(len+12)*1000,'Воспроизведение прервано');
     frame(src,t/len,title);C('Timing').textContent=(record?'Запись':'Просмотр')+' · '+(i+1)+' / '+queue.length+' · '+t.toFixed(1)+' с';await wait(30)
    }
    if(v){v.pause();q.source.disconnect()}
   }
   if(rec){
    if(rec.state!=='inactive')rec.stop();
    await done;if(error)throw error;
    if(!abort){check(parts.length,'Нет данных для экспорта');await saveFile(base()+'.webm',new Blob(parts,{type:'video/webm'}))}
   }
   C('Timing').textContent=abort?'Остановлено':'Готово · '+duration.toFixed(1)+' с'
  }finally{
   if(rec&&rec.state!=='inactive')rec.stop();
   stream?.getTracks().forEach(t=>t.stop());dest?.stream.getTracks().forEach(t=>t.stop());
   for(const q of clips){q.v.pause();q.source?.disconnect()}
   playing=false;locks.forEach(el=>el.disabled=false);C('Stop').hidden=true
  }
 }
 on('Play',()=>play(false));on('Record',()=>play(true));on('Stop',()=>{abort=true});

 let pages=[],pos=0,cam=null,worker=null,reading=false,ocrLib;
 const shot=C('Page'),live=C('Live');
 function stopCamera(){
  cam?.getTracks().forEach(t=>t.stop());cam=null;live.srcObject=null;live.hidden=true;
  C('Shot').hidden=true;C('Camera').textContent='Камера';shot.hidden=false
 }
 function scanView(){
  const sheet=pages[pos];C('Ocr').disabled=!sheet||reading;C('Ocr').value=sheet?.text||'';
  const list=pages.map((_,i)=>[i,'Страница '+(i+1)]);fill('crPages',list,pos);
  for(const key of ['Paper','Camera','Shot','Pages','Recognize','Turn','Bw','Left','Right','Remove','Pdf','Office','TextOut','ToAI']){
   C(key).disabled=reading||(!sheet&&!['Paper','Camera','Shot'].includes(key))
  }
  C('Left').disabled=reading||pos===0;C('Right').disabled=reading||pos+1>=pages.length;
  shot.width=sheet?.canvas.width||600;shot.height=sheet?.canvas.height||360;
  const g=shot.getContext('2d');g.fillStyle='white';g.fillRect(0,0,shot.width,shot.height);
  if(sheet)g.drawImage(sheet.canvas,0,0);
  else{g.fillStyle='#316154';g.font='22px sans-serif';g.textAlign='center';g.fillText('Добавьте фото или PDF',300,186)}
  searchScans()
 }
 function addScan(c,text=''){
  check(pages.length<12,'Не более 12 страниц');pages.push({canvas:c,text});pos=pages.length-1
 }
 async function importPdf(file){
  check(file.size<=32*1024**2,'PDF до 32 МиБ');
  const lib=await import('./pdf.min.mjs');lib.GlobalWorkerOptions.workerSrc='/pdf.worker.min.mjs';
  const doc=await lib.getDocument(MangoImport380.pdfOptions(new Uint8Array(await file.arrayBuffer()))).promise;
  try{
   check(doc.numPages+pages.length<=12,'Всего до 12 страниц');
   const imported=[];
   for(let i=1;i<=doc.numPages;i++){
    const p=await doc.getPage(i),v=p.getViewport({scale:1}),view=p.getViewport({scale:2000/Math.max(v.width,v.height)});
    const canvas=D.canvas(Math.ceil(view.width),Math.ceil(view.height));
    await p.render({canvasContext:canvas.getContext('2d'),viewport:view}).promise;
    imported.push({canvas,text:(await p.getTextContent()).items.map(s=>s.str).join(' ').trim().slice(0,100000)});p.cleanup()
   }
   for(const {canvas,text} of imported)addScan(canvas,text)
  }finally{await doc.destroy()}
 }
 on('Paper',()=>pick('image/jpeg,image/png,image/webp,.pdf',async files=>{
  check(!reading,'Идёт обработка');reading=true;stopCamera();scanView();
  try{
   for(const f of files){
    if(/\.pdf$/i.test(f.name))await importPdf(f);else addScan(await D.decode(f,2100))
   }
  }finally{reading=false;scanView()}
 },true));
 on('Camera',async()=>{
  if(cam)return stopCamera();
  check(navigator.mediaDevices?.getUserMedia,'Камера недоступна');
  const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1920}},audio:false});
  if(current!=='Scan'){stream.getTracks().forEach(t=>t.stop());return}
  cam=stream;live.srcObject=stream;live.hidden=false;shot.hidden=true;C('Shot').hidden=false;C('Camera').textContent='Выключить'
 });
 on('Shot',()=>{
  check(live.videoWidth>0,'Дождитесь изображения');const c=D.canvas(live.videoWidth,live.videoHeight);
  c.getContext('2d').drawImage(live,0,0);addScan(c);stopCamera();scanView()
 });
 C('Pages').onchange=()=>{pos=+C('Pages').value;scanView()};
 C('Ocr').oninput=()=>{pages[pos].text=C('Ocr').value;searchScans()};
 function reorder(i){pages.splice(pos+i,0,pages.splice(pos,1)[0]);pos+=i;scanView()}
 on('Left',()=>reorder(-1));on('Right',()=>reorder(1));
 on('Remove',()=>{pages.splice(pos,1);pos=Math.max(0,pos-1);scanView()});
 on('Turn',()=>{
  const c=D.canvas(shot.height,shot.width),g=c.getContext('2d');
  g.translate(shot.height,0);g.rotate(Math.PI/2);g.drawImage(shot,0,0);pages[pos].canvas=c;scanView()
 });
 on('Bw',()=>{
  const c=D.canvas(shot.width,shot.height),g=c.getContext('2d');
  g.filter='grayscale(1) contrast(1.7) brightness(1.08)';g.drawImage(shot,0,0);
  pages[pos].canvas=c;scanView()
 });
 on('Recognize',async()=>{
  check(!reading);if(pages.some(p=>p.text)&&!confirm('Заменить текст страниц результатом распознавания?'))return;
  stopCamera();reading=true;scanView();C('Progress').textContent='Загрузка OCR с диска…';
  try{
   const path=n=>new URL('ocr365/'+n,location.href).href;
   if(!ocrLib)ocrLib=new Promise((ok,no)=>{const s=node('script');s.src=path('tesseract.min.js');s.onload=ok;s.onerror=()=>no(Error('Нет модуля OCR'));document.head.append(s)});
   await ocrLib;
   worker=await Tesseract.createWorker('rus+eng',1,{workerPath:path('worker.min.js'),corePath:path('tesseract-core-lstm.wasm.js'),langPath:path('').slice(0,-1),cacheMethod:'none',workerBlobURL:false,errorHandler:()=>{}});
   const results=[];
   for(const [i,p] of pages.entries()){
    activeSession();C('Progress').textContent='Страница '+(i+1)+' из '+pages.length;
    const r=await worker.recognize(p.canvas);results.push(r.data.text.trim())
   }
   results.forEach((v,i)=>pages[i].text=v);C('Progress').textContent='Готово · проверьте текст'
  }catch(e){C('Progress').textContent='Распознавание прервано';throw e}
  finally{worker?.terminate();worker=null;reading=false;if(current==='Scan')scanView()}
 });
 function searchScans(){
  const q=C('Search').value.trim().toLowerCase(),el=C('Matches');el.replaceChildren();
  if(!q)return;
  pages.forEach((p,i)=>{
   const at=p.text.toLowerCase().indexOf(q);
   if(at>=0)el.append(button('Стр. '+(i+1)+' · '+p.text.slice(Math.max(0,at-24),at+45),()=>{if(!reading){pos=i;scanView();C('Ocr').focus();C('Ocr').setSelectionRange(at,at+q.length)}},'plain'))
  });
  if(!el.childElementCount)el.textContent='Совпадений нет'
 }
 C('Search').oninput=searchScans;
 const scanText=()=>{check(pages.some(p=>p.text),'Сначала распознайте текст');return pages.map((p,i)=>'Страница '+(i+1)+'\n'+p.text).join('\n\n')};
 const scanPdf=()=>pdf(pages.map(p=>()=>p.canvas));
 on('Pdf',async()=>saveFile(base()+'-scan.pdf',await scanPdf()));
 on('Office',async()=>{
  const blob=await scanPdf();check(blob.size<=8*1024**2,'Для документов максимум 8 МиБ. Скачайте PDF.');
  await open37(new File([blob],'Scan-'+Date.now()+'.pdf',{type:'application/pdf'}));show('office')
 });
 on('TextOut',()=>txt(base()+'-scan.txt',scanText()));on('ToAI',()=>toTeam(scanText(),'doc'));
 function navigate(k){
  current=k;
  if(k!=='Scan')stopCamera();else scanView();
  if(k!=='Film')abort=true;else guard(timeline)();
  if(k!=='Sound'){C('Before').pause();C('After').pause()}else if(!raw)audioFrame()
 }
 function close(){
  navigate('');worker?.terminate();ac?.close();
  for(const q of clips){q.v.pause();url(q.v)}
  url(C('Before'));url(C('After'))
 }
 return {navigate,close}
}
