'use strict';
const office=(op,d={},binary=false)=>hub('office',{request:{op,...d}},binary);
let doc37=null,undo37=[],redo37=[],saveTimer,serial37=Promise.resolve(),dirty37=false,version37=0,offset37=0,pdf37=null,page37=1,pageData37,render37=0;
function changed(){
 version37++;dirty37=true;$('saved').textContent='Есть изменения';$('preview').hidden=true;
 clearTimeout(saveTimer);saveTimer=setTimeout(()=>persist37().catch(e=>notice(e.message,true)),850);
 $('undo').disabled=!undo37.length;$('redo').disabled=!redo37.length
}
async function shelf37(){
 const docs=await office('shelf');$('shelfNum').textContent='· '+docs.length;
 $('shelf').replaceChildren(...docs.map(d=>{
  const n=info(d.name,when(d.at));
  n.append(button('Открыть',()=>resume37(d.id)),
  button('Убрать копию',async()=>{if(!confirm('Удалить эту локальную копию и её правки? Исходный файл сохранится.'))return;
   if(doc37?.id===d.id){await persist37();d.revision=doc37.revision}
   await office('discard',{id:d.id,revision:d.revision,confirm:true});
   if(doc37?.id===d.id){doc37=null;$('editor').hidden=true}await shelf37()}));return n
 }))
}
function persist37(){
 clearTimeout(saveTimer);
 serial37=serial37.catch(()=>{}).then(async()=>{
  while(doc37&&dirty37){
   const d=doc37,k=version37;$('saved').textContent='Сохранение…';
   try{
    const v=await office('save',{name:d.name,id:d.id,body:d.revision?'':d.body,revision:d.revision,changes:d.changes,annotations:d.annotations});
    d.revision=v.revision;
    if(d===doc37&&k===version37){dirty37=false;$('saved').textContent='Сохранено на ПК';await shelf37()}
   }catch(e){$('saved').textContent='Не сохранено';throw e}
  }
 });return serial37
}
window.addEventListener('beforeunload',e=>{if(dirty37){e.preventDefault();e.returnValue=true}});
function plain37(){return doc37.rows.map(r=>doc37.changes[r.key]??r.value).join('\n')}
async function display37(d){
 let file=null;
 if(d.kind==='pdf'){
  const pdf=await import('./pdf.min.mjs');pdf.GlobalWorkerOptions.workerSrc='/pdf.worker.min.mjs';
  const options=MangoImport380.pdfOptions(Uint8Array.from(atob(d.body),c=>c.charCodeAt(0)));
  file=await pdf.getDocument({...options,useSystemFonts:true}).promise;
  if(!file.numPages||file.numPages>300){await file.destroy();throw Error('PDF до 300 страниц')}
 }
 if(pdf37)await pdf37.destroy();
 doc37=d;pdf37=file;page37=1;offset37=0;undo37=[];redo37=[];dirty37=false;$('drawer').open=false;
 $('preview').hidden=true;$('editor').hidden=false;$('pdf').hidden=!pdf37;$('textEdit').hidden=!!pdf37;
 $('match').value='';$('annotation').value='';$('docName').textContent=d.name;$('saved').textContent=d.revision?'Копия с ПК':'Документ открыт';
 $('undo').disabled=$('redo').disabled=true;$('diagram').hidden=!d.name.endsWith('.scheme.txt');
 if(pdf37)await renderPDF();else fields37();
 if(!d.revision){changed();await persist37()}
}
const officeType37=name=>/\.(docx|xlsx|pptx)$/i.exec(name)?.[1].toLowerCase();
async function checkOffice37(file,exporting=false){
 const kind=officeType37(file.name);
 if(!kind)return;
 const help='Для извлечения текста выберите файл в разделе «Защита → Проверка».';
 let result;
 try{result=await window.MangoGuard376.attachment(file)}
 catch{throw Error('Не удалось завершить проверку Office. '+help)}
 const {blocked,r}=result||{};
 if(blocked)throw Error('Копия файла уже в карантине. Откройте раздел «Защита».');
 if(r?.antivirus==='unknown')throw Error('ClamAV не завершил проверку. '+help);
 if(r?.level!=='info'||!r.document?.complete||r.document.format!==kind)
  throw Error((exporting?'Копия не выгружена. ':'Редактор не открыл документ. ')+'Проверка обнаружила риск или не подтвердила формат. '+help)
}
async function checkStoredOffice37(doc,exporting=false){
 if(!officeType37(doc.name))return;
 const data=Uint8Array.from(atob(doc.body),c=>c.charCodeAt(0));
 await checkOffice37(new File([data],doc.name),exporting);
}
let selection37=0;
async function open37(f){
 if(!f)return;
 if(f.size>8388608)throw Error('Файл больше 8 МиБ');
 const seq=++selection37,prev=doc37;
 const bytes=new Uint8Array(await f.arrayBuffer());
 if(bytes.length!==f.size)throw Error('Размер файла изменился. Выберите файл заново.');
 // Scan a snapshot and pass exactly those bytes to the editor.
 if(officeType37(f.name))await checkOffice37(new File([bytes],f.name,{type:f.type,lastModified:f.lastModified}));
 if(seq!==selection37||doc37!==prev)return;
 await persist37();
 if(seq!==selection37||doc37!==prev)return;
 const doc=await office('open',{name:f.name,body:b64(bytes)});
 if(seq===selection37&&doc37===prev&&!dirty37)await display37(doc)
}
async function resume37(id){
 const seq=++selection37,prev=doc37;
 await persist37();
 const doc=await office('resume',{id});
 await checkStoredOffice37(doc);
 if(seq===selection37&&doc37===prev&&!dirty37)await display37(doc)
}

function set37(key,v){
 if(key==='pdf'){doc37.annotations=v;return}
 if(doc37.rows[Number(key)].value===v)delete doc37.changes[key];else doc37.changes[key]=v
}
function record37(key,v){
 const old=key==='pdf'?doc37.annotations:doc37.changes[key]??doc37.rows[Number(key)].value;
 if(old===v)return;
 const p=undo37.at(-1),t=Date.now();
 if(key!=='pdf'&&p?.key===key&&t-p.t<950){p.v=v;p.t=t}
 else undo37.push({key,old,v,t});
 if(undo37.length>60)undo37.shift();
 redo37=[];set37(key,v);changed()
}
async function revert37(src,dest,field){
 const r=src.pop();if(!r)return;
 set37(r.key,r[field]);r.t=0;dest.push(r);changed();
 if(pdf37)await renderPDF();else fields37()
}
function fields37(){
 const q=$('match').value.toLowerCase(),rows=doc37.rows.filter(r=>(r.label+'\n'+(doc37.changes[r.key]??r.value)).toLowerCase().includes(q));
 if(offset37>=rows.length)offset37=0;
 $('matches').textContent=rows.length?(offset37+1)+'–'+Math.min(offset37+20,rows.length)+' из '+rows.length:'Ничего не найдено';
 $('prevRow').disabled=!offset37;$('nextRow').disabled=offset37+20>=rows.length;
 $('fields').replaceChildren(...rows.slice(offset37,offset37+20).map(r=>{
  const l=node('label',r.label),f=node('textarea');f.value=doc37.changes[r.key]??r.value;
  f.readOnly=!r.edit;f.maxLength=doc37.rows.length===1&&['md','txt','html'].includes(doc37.kind)?1000000:50000;
  f.rows=['md','txt','html'].includes(doc37.kind)?11:Math.min(7,1+Math.floor(f.value.length/80));
  f.oninput=()=>{record37(r.key,f.value);if(!$('diagram').hidden)scheme37()};l.append(f);return l
 }));
 if(!$('diagram').hidden)scheme37()
}
function scheme37(){
 const rows=plain37().split(/\n|→/).map(v=>v.trim()).filter(Boolean).slice(0,60),c=$('scheme'),g=c.getContext('2d');
 c.width=740;c.height=Math.max(110,rows.length*95);g.fillStyle='#eef7f3';g.fillRect(0,0,c.width,c.height);g.textAlign='center';g.font='bold 23px sans-serif';
 rows.forEach((v,i)=>{g.fillStyle=i?'#174d45':'#ffbf57';g.beginPath();g.roundRect(65,14+i*95,610,60,14);g.fill();
 g.fillStyle=i?'white':'#173a32';g.fillText(v,370,52+i*95,575);if(i+1<rows.length){g.fillStyle='#24665a';g.fillText('↓',370,99+i*95)}})
}
function mark37(text){
 const c=document.createElement('canvas');c.width=1450;c.height=84;
 const g=c.getContext('2d');g.fillStyle='#ffdf84';g.fillRect(0,0,c.width,c.height);g.fillStyle='#153630';g.font='bold 45px sans-serif';g.fillText(text,20,58,1410);return c
}
async function renderPDF(){
 const id=++render37;const pg=await pdf37.getPage(page37);
 const angle=(pg.rotate+doc37.annotations.filter(a=>a.page===page37&&a.turn).length*90)%360;
 const v=pg.getViewport({scale:1,rotation:angle});
 const vp=pg.getViewport({scale:Math.min(1500/v.width,2300/v.height),rotation:angle});
 const c=document.createElement('canvas');c.width=vp.width;c.height=vp.height;
 const g=c.getContext('2d');await pg.render({canvasContext:g,viewport:vp}).promise;
 const text=(await pg.getTextContent()).items.map(x=>x.str+(x.hasEOL?'\n':' ')).join('');
 if(id!==render37||!pdf37)return;
 pageData37={vp,angle};$('pageText').textContent=text||'Нет текстового слоя';
 $('pageNo').textContent=page37+' / '+pdf37.numPages;$('prevPage').disabled=page37===1;$('nextPage').disabled=page37===pdf37.numPages;
 for(const a of doc37.annotations.filter(a=>a.page===page37&&a.text)){
  g.drawImage(mark37(a.text),a.x*c.width,a.y*c.height,c.width*.43,c.width*.43*84/1450)
 }
 const out=$('page');out.width=c.width;out.height=c.height;out.getContext('2d').drawImage(c,0,0)
}
async function pdfExport37(){
 if(!window.PDFLib)await new Promise((ok,fail)=>{const s=node('script');s.src='pdf-lib.min.js';s.onload=ok;s.onerror=()=>fail(Error('Не загружен PDF-модуль'));document.head.append(s)});
 const out=await PDFLib.PDFDocument.load(doc37.body,{updateMetadata:false});
 for(const n of new Set(doc37.annotations.map(a=>a.page))){
  const page=out.getPage(n-1),pg=await pdf37.getPage(n);
  const angle=(pg.rotate+doc37.annotations.filter(a=>a.page===n&&a.turn).length*90)%360;
  page.setRotation(PDFLib.degrees(angle));
  const v=pg.getViewport({scale:1,rotation:angle}),w=v.width*.43,h=w*84/1450;
  for(const a of doc37.annotations.filter(a=>a.page===n&&a.text)){
   const img=await out.embedPng(mark37(a.text).toDataURL());
   const [x,y]=v.convertToPdfPoint(a.x*v.width,a.y*v.height+h);
   page.drawImage(img,{x,y,width:w,height:h,rotate:PDFLib.degrees(angle)})
  }
 }
 return out.save()
}
click('pick',()=>$('file').click());$('file').onchange=guard(async()=>{const f=$('file').files[0];$('file').value='';await open37(f)});
click('newMd',()=>open37(new File(['# Заметка\n'], 'Заметка-'+Date.now()+'.md')));
click('newDiagram',()=>open37(new File(['Замысел → Макет → Проверка'], 'Схема-'+Date.now()+'.scheme.txt')));
click('schemeSave',()=>$('scheme').toBlob(async b=>download('Mango.png',new Uint8Array(await b.arrayBuffer()))));
click('undo',()=>revert37(undo37,redo37,'old'));click('redo',()=>revert37(redo37,undo37,'v'));
$('match').oninput=()=>{offset37=0;fields37()};
click('prevRow',()=>{offset37-=20;fields37()});click('nextRow',()=>{offset37+=20;fields37()});
click('prevPage',async()=>{if(page37>1){page37--;await renderPDF()}});click('nextPage',async()=>{if(page37<pdf37.numPages){page37++;await renderPDF()}});
click('rotate',async()=>{record37('pdf',[...doc37.annotations,{page:page37,turn:1}]);await renderPDF()});
click('extract',()=>txt('page-'+page37+'.txt',$('pageText').textContent));
click('page',async e=>{
 const text=$('annotation').value.trim();if(!text)throw Error('Сначала введите пометку');
 const r=e.target.getBoundingClientRect();
 record37('pdf',[...doc37.annotations,{page:page37,text,x:Math.min(.57,Math.max(0,(e.clientX-r.left)/r.width)),y:Math.max(0,Math.min(1-.43*r.width/r.height*84/1450,(e.clientY-r.top)/r.height))}]);
 $('annotation').value='';await renderPDF()
});
click('toTeam',()=>toTeam(pdf37?$('pageText').textContent:plain37(),'doc'));
click('review',async()=>{
 await persist37();const list=pdf37?doc37.annotations.map(a=>'Страница '+a.page+' · '+(a.turn?'Поворот на 90°':a.text)):
 Object.entries(doc37.changes).map(([k,v])=>{const r=doc37.rows[Number(k)];return r.label+'\n− '+r.value+'\n+ '+v});
 $('delta').textContent=list.join('\n\n')||'Нет изменений';$('preview').hidden=false
});
click('exportDoc',async()=>{
 const target=$('exportDoc'),label=target.textContent;
 if(target.disabled||!doc37)return;
 const d=doc37,session={...ctx37},version=version37;
 target.disabled=true;
 const unchanged=()=>{
  if(doc37!==d||dirty37||version!==version37||ctx37.user!==session.user||ctx37.epoch!==session.epoch)
   throw Error('Изменения обновились. Проверьте их ещё раз.');
 };
 try{
  await persist37();unchanged();
  const revision=d.revision;
  // Quarantine, local rules and the engine can change while a document is open.
  if(officeType37(d.name)){
   target.textContent='Проверяю документ…';
   await checkStoredOffice37(d,true);unchanged();
  }
  const b=pdf37?await pdfExport37():await office('export',{id:d.id,revision},true);
  unchanged();
  if(revision!==d.revision)throw Error('Копия изменилась. Повторите проверку.');
  await download('Mango-'+d.name,b)
 }finally{target.disabled=false;target.textContent=label}
});
