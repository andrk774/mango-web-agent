// Structural inspection only. Never open Office, run code, follow a target or mount imported XML.
(function(root){
'use strict';
const MiB=1024*1024;
const word=/^(docx|docm|dotx|dotm)$/,book=/^(xlsx|xlsm|xltx|xltm|xlam|xlsb)$/,
      slides=/^(pptx|pptm|potx|potm|ppsx|ppsm|sldx|sldm|ppam)$/;
const legacy=/^(doc|dot|xls|xlt|xla|ppt|pot|pps|ppa)$/;
const family=ext=>word.test(ext)?'docx':book.test(ext)?'xlsx':slides.test(ext)?'pptx':'';
const supports=ext=>!!family(ext)||legacy.test(ext);
const invalid='Не удалось проверить структуру документа. Возможны повреждение, шифрование или неподдерживаемый формат.';
function verify(value,message=invalid){if(!value)throw Error(message)}
const messages={
 vba:['high','Обнаружены признаки проекта VBA. Макросы могут выполнять действия при открытии.'],
 macro:['warn','Формат допускает макросы. Эта отметка сама по себе не доказывает их наличие.'],
 xlm:['high','Обнаружены признаки листа макросов Excel 4.0 (XLM).'],
 embedded:['warn','Есть встроенный объект OLE или вложенный пакет. Его содержимое не открывалось.'],
 control:['high','Обнаружен элемент ActiveX. Его код не запускался.'],
 external:['warn','Есть внешняя связь. При открытии в Office возможен запрос к другому файлу или сайту.'],
 field:['warn','Есть признаки команд или внешних данных в полях и формулах. Значения не вычислялись.'],
 action:['high','Есть действие для запуска программы или макроса. Действие не выполнялось.'],
 protected:['unknown','Зашифрованное содержимое недоступно для структурной проверки.'],
 mismatch:['warn','Семейство документа и его расширение не совпадают.'],
 binary:['unknown','Проверены только доступные имена и признаки бинарного формата. Текст и код не извлекались.'],
 truncated:['info','Показана только часть текста. В копию попадёт ровно этот фрагмент.']
};
const oleStart=[208,207,17,224,161,177,26,225];
// Only follow the bounded directory chain in small compound files. Never read macro stream bodies.
function compound(bytes,flag){
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const u16=i=>view.getUint16(i,true), u32=i=>view.getUint32(i,true);
 verify(bytes.length>=512&&u16(28)===0xfffe);
 const sector=2**u16(30),count=u32(44);
 verify((sector===512||sector===4096)&&bytes.length%sector===0&&count>0&&count<=109);
 const offset=n=>{verify(n<bytes.length/sector-1);return (n+1)*sector};
 const fat=Array.from({length:count},(_,i)=>offset(u32(76+4*i)));
 const seen=new Set(),names=new Set(),decode=new TextDecoder('utf-16le',{fatal:true});
 let id=u32(48);
 while(id!==0xfffffffe){
  verify(!seen.has(id)&&seen.size<2048);seen.add(id);
  const start=offset(id);
  for(let i=start;i<start+sector;i+=128){
   if(![1,2,5].includes(bytes[i+66]))continue;
   const length=u16(i+64);
   verify(length>=4&&length<=64&&length%2===0);
   const name=decode.decode(bytes.subarray(i,i+length-2)).toLowerCase();
   if(['vba','_vba_project','_vba_project_cur','macros'].includes(name))flag('vba');
   if(['encryptedpackage','encryptioninfo'].includes(name))flag('protected');
   if(/^(objectpool|ole10native|package|embeddings)$/.test(name.replace(/^\W/,'')))flag('embedded');
   names.add(name);
  }
  const block=Math.floor(id*4/sector);
  verify(block<fat.length);
  id=u32(fat[block]+(id*4)%sector);
 }
 verify(seen.size&&names.has('root entry'));
}

// Only inflate selected metadata and text parts, never binary objects, images or nested packages.
async function readPart(entry,budget){
 const limit='Документ превышает предел проверки XML. Попробуйте меньший файл.';
 const {size,method,packedBytes,flags}=entry;
 verify(!(flags&0x41)&&[0,8].includes(method));
 verify(++budget.parts<=384&&size<=2*MiB&&(budget.size+=size)<=12*MiB,limit);
 let bytes=packedBytes;
 if(method===8){
  verify(typeof DecompressionStream==='function','Для сжатых документов нужен современный браузер или Android System WebView.');
  const reader=new Blob([packedBytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  bytes=new Uint8Array(size);
  let used=0;
  try{
   for(;;){
    const {done,value}=await reader.read();
    if(done)break;
    verify(used+value.length<=size);
    bytes.set(value,used);used+=value.length;
   }
   verify(used===size);
  }finally{await reader.cancel().catch(()=>{})}
 }
 verify(bytes.length===size&&root.MangoGuardZip376.crc32(bytes)===entry.crc);
 const encoding=bytes[0]===0xff&&bytes[1]===0xfe?'utf-16le':bytes[0]===0xfe&&bytes[1]===0xff?'utf-16be':'utf-8';
 const xml=new TextDecoder(encoding,{fatal:true}).decode(bytes);
 verify(!/<!\s*(?:doctype|entity)|<\?(?!xml\s)|\0/i.test(xml),'Часть документа содержит недопустимое объявление XML.');
 for(let i=xml.indexOf('<');i!==-1;i=xml.indexOf('<',i+1))verify(++budget.tags<=240000,limit);
 const doc=new DOMParser().parseFromString(xml,'application/xml');
 verify(doc.documentElement&&!doc.getElementsByTagNameNS('*','parsererror').length);
 // Limit traversal cost, including maliciously nested repeated paragraph/cell elements.
 let depth=0,at=doc.documentElement;
 while(at){
  if(at.firstElementChild){verify(++depth<=64);at=at.firstElementChild;continue}
  while(at&&!at.nextElementSibling){depth--;at=at.parentElement}
  at=at?.nextElementSibling;
 }
 return doc;
}
const mainPart=name=>name==='word/document.xml'?'docx':
 /^xl\/(workbook\.xml|workbook\.bin|worksheets\/sheet\d+\.xml)$/.test(name)?'xlsx':
 /^ppt\/(presentation\.xml|slides\/slide\d+\.xml)$/.test(name)?'pptx':'';
function classify(name,flag){
 if(/(^|\/)(?:vbaproject(?:signature)?\.bin|vbadata\.xml)$/.test(name))flag('vba');
 if(/(^|\/)activex\//.test(name))flag('control');
 if(/(^|\/)(embeddings|oleobjects)\//.test(name))flag('embedded');
 if(/^xl\/(intl)?macrosheets\//.test(name))flag('xlm');
 if(/^(xl\/(externallinks\/|connections\.xml|querytables\/)|word\/webextensions\/)/.test(name))flag('external');
}
function inspectTags(doc,flag){
 let instruction='';
 for(const node of doc.getElementsByTagName('*')){
  const tag=node.localName.toLowerCase();
  if(tag==='relationship'||tag==='override'||tag==='default'){
   const type=(node.getAttribute('Type')||node.getAttribute('ContentType')||'').toLowerCase();
   const path=(node.getAttribute('Target')||'').trim();
   if(type.includes('vbaproject'))flag('vba');
   if(type.includes('macroenabled'))flag('macro');
   if(type.includes('macrosheet'))flag('xlm');
   if(/oleobject|\/package$/.test(type))flag('embedded');
   if(/activex|\/control$/.test(type))flag('control');
   if(/externallink|attachedtemplate/.test(type)||/^external$/i.test(node.getAttribute('TargetMode')?.trim())||
      /^(?:[a-z][a-z\d+.-]*:|[/\\]{2})/i.test(path))flag('external');
  }
  if(['oleobject','oleobj','object','embeddedobject','embeddedpackage'].includes(tag))flag('embedded');
  if(/macro|program|launch|file|ole/i.test(node.getAttribute('action')||''))flag('action');
  if(tag==='control')flag('control');
  if(['ddelink','olelink','externalbook'].includes(tag))flag('field');
  if(['instrtext','delinstrtext','fldsimple','f','formula','formula1','formula2','definedname','calculatedcolumnformula','totalsrowformula'].includes(tag)){
   let code=tag==='fldsimple'?Array.from(node.attributes).find(a=>a.localName==='instr')?.value||'':node.textContent;
   if(tag.endsWith('instrtext')){code=instruction+code;instruction=code.slice(-32)}
   if(/\b(?:dde(?:auto)?|includepicture|includetext|link|webservice|hyperlink|call|register\.id|rtd|exec|importxml|macrobutton|database|embed)\b|\[[^\]]{1,512}\][^!]{0,255}!/i.test(code))flag('field');
  }
 }
}
function lines(){
 let text='',limited=false;
 return {
  add(value){
   if(limited)return;
   const line=value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u202a-\u202e\u2066-\u2069]/g,' ').trimEnd();
   if(!line.trim())return;
   const content=(text?'\n':'')+line;
   if(text.length+content.length>180000){
    text+=content.slice(0,180000-text.length).replace(/[\ud800-\udbff]$/,'');limited=true;
   }else text+=content;
  },
  get full(){return limited},
  result(flag){if(limited)flag('truncated');return text}
 };
}
const elements=(node,name)=>Array.from(node.getElementsByTagNameNS('*',name));
function collectText(doc,name,out,strings){
 const rootName=doc.documentElement.localName;
 if(name==='xl/sharedstrings.xml'){
  verify(rootName==='sst');
  for(const si of elements(doc,'si'))strings.push(elements(si,'t').map(t=>t.textContent).join(''));
  return;
 }
 if(/^xl\/worksheets\/sheet\d+\.xml$/.test(name)){
  verify(rootName==='worksheet');
  out.add('Лист '+name.match(/\d+/)[0]);
  for(const row of elements(doc,'row')){
   if(out.full)break;
   const values=[];
   // OOXML omits blank cells. Keep totals under their original headers even when
   // the first or an intermediate column is blank. Do not expand entire grids.
   let length=0,column=0,lastWritten=0;
   for(const cell of row.children){
    if(cell.localName!=='c')continue;
    const address=cell.getAttribute('r');
    if(address){
     const ref=/^([A-Z]{1,3})[1-9]\d{0,6}$/i.exec(address);
     verify(ref);
     let next=0;
     for(const c of ref[1].toUpperCase())next=next*26+c.charCodeAt(0)-64;
     verify(next>column);
     column=next;
    }else column++;
    verify(column<=16384);
    const kind=cell.getAttribute('t');
    let value=elements(cell,'v')[0]?.textContent||'';
    if(kind==='s'){verify(/^\d+$/.test(value)&&Number(value)<strings.length);value=strings[Number(value)]}
    if(kind==='inlineStr')value=elements(cell,'t').map(t=>t.textContent).join('');
    if(!value)continue;
    const gap=column-lastWritten-1;
    // A cell may itself contain tabs or newlines. Keep it within its column.
    const part=value.slice(0,180001).replace(/[\t\r\n]/g,' ');
    values.push('\t'.repeat(gap)+part);
    length+=gap+part.length+(lastWritten?1:0);
    lastWritten=column;
    if(length>180000)break;
   }
   out.add(values.join('\t'));
  }
  return;
 }
 if(name==='word/document.xml')verify(rootName==='document');
 else if(/^ppt\/slides\/slide\d+\.xml$/.test(name)){
  verify(rootName==='sld');out.add('Слайд '+name.match(/\d+/)[0]);
 }else return;
 for(const p of elements(doc,'p')){
  if(out.full)break;
  const text=[];
  for(const token of p.getElementsByTagName('*')){
   if(token.localName==='t')text.push(token.textContent);
   else if(token.localName==='tab')text.push('\t');
   else if(token.localName==='br')text.push('\n');
  }
  out.add(text.join(''));
 }
}

async function analyze(bytes,ext,zip,level){
 const ole=oleStart.every((n,i)=>bytes[i]===n);
 const entries=zip?.entries||[];
 const names=entries.map(e=>e.name.toLowerCase());
 if(!supports(ext)&&!ole&&!names.some(n=>mainPart(n)||/(?:^|\/)vbaproject\.bin$/.test(n)))return null;
 const findings=new Map();
 const flag=(code,pair=messages[code])=>findings.set(code,{code,level:pair[0],message:pair[1]});
 const formats=new Set(names.map(mainPart).filter(Boolean));
 const format=ole?'ole':formats.values().next().value||family(ext)||'office';
 const info={format,text:'',complete:false,parts:entries.length};
 const out=lines();
 if(family(ext)&&/(m|b)$/.test(ext))flag('macro');
 try{
  if(ole){
   flag('binary');compound(bytes,flag);
   if(!legacy.test(ext)&&!family(ext))flag('mismatch');
  }else{
   for(const name of names){
    let decoded;
    try{decoded=decodeURIComponent(name).toLowerCase()}catch{decoded=name}
    classify(decoded,flag);
   }
   if(entries.some(e=>e.flags&0x41))flag('protected');
   verify(entries.length&&formats.size===1&&names.includes('[content_types].xml')&&names.includes('_rels/.rels'));
   if(format!==family(ext))flag('mismatch');
   verify(!findings.has('protected')&&level!=='high'&&level!=='unknown'&&new Set(names).size===names.length);
   verify(!entries.some(e=>e.flags&0x41||e.size>MiB&&e.size>200*Math.max(e.packedBytes.length,1)));
   if(names.includes('xl/workbook.bin'))flag('binary');
   const strings=[],budget={size:0,parts:0,tags:0};
   const order=name=>name==='xl/sharedstrings.xml'?-1:Number(name.match(/(\d+)\.xml$/)?.[1]||0);
   const parts=entries.map((entry,i)=>({name:names[i],entry})).filter(p=>/\.(?:xml|rels)$/i.test(p.name));
   verify(parts.length<=384&&parts.reduce((n,p)=>n+p.entry.size,0)<=12*MiB,'Слишком много частей XML для полной проверки.');
   parts.sort((a,b)=>order(a.name)-order(b.name));
   let content=false;
   for(const {name,entry} of parts){
    const xml=await readPart(entry,budget);
    const tag=xml.documentElement.localName;
    if(name==='[content_types].xml')verify(tag==='Types');
    if(name.endsWith('.rels'))verify(tag==='Relationships');
    inspectTags(xml,flag);
    if(name==='word/document.xml'||/^xl\/worksheets\/sheet\d+\.xml$|^ppt\/slides\/slide\d+\.xml$/.test(name))content=true;
    collectText(xml,name,out,strings);
   }
   verify(content||findings.has('binary'));
   info.complete=!findings.has('binary');
   if(info.complete)info.text=out.result(flag);
  }
 }catch(e){
  flag('incomplete',['unknown',e instanceof Error&&/^(?:Документ превышает|Для сжатых|Часть документа|Слишком много частей)/.test(e.message)?e.message:invalid]);
 }
 if(findings.has('vba')||findings.has('xlm'))findings.delete('macro');
 info.findings=Array.from(findings.values());
 const label={docx:'Word',xlsx:'Excel',pptx:'PowerPoint',ole:'Контейнер OLE',office:'Office'}[format];
 info.summary=label+' · '+(info.complete?'структура проверена':'проверка неполная');
 return info;
}

function cleanWord(text){
 verify(text&&text.length<=180000);
 // Rebuild a new document from escaped text. No source XML, file names or relationship targets are copied.
 const ns='http://schemas.openxmlformats.org/';
 const content='application/vnd.openxmlformats-officedocument.wordprocessingml.document';
 const escaped=text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,' ')
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
 const paragraphs=escaped.split('\n');
 verify(paragraphs.length<=14000,'В тексте много строк. Сохраните копию в TXT.');
 // Preserve spreadsheet separators as Word tabs, without emitting empty text
 // runs for every skipped cell. Apply the reader's limits to the expanded XML.
 const body=paragraphs.map(s=>'<w:p><w:r>'+s.replace(/\t+|[^\t]+/g,part=>
    part[0]==='\t'?'<w:tab/>'.repeat(part.length):'<w:t xml:space="preserve">'+part+'</w:t>')+'</w:r></w:p>').join('');
 const main='<w:document xmlns:w="'+ns+'wordprocessingml/2006/main"><w:body>'+body+'<w:sectPr/></w:body></w:document>';
 verify(main.length<=2*MiB&&new TextEncoder().encode(main).length<=2*MiB&&
        (main.match(/</g)||[]).length<239900,'Для DOCX слишком много текста или столбцов. Сохраните копию в TXT.');
 const blob=root.MangoGuardZip376.office({
  '[Content_Types].xml':'<Types xmlns="'+ns+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="'+content+'.main+xml"/></Types>',
  '_rels/.rels':'<Relationships xmlns="'+ns+'package/2006/relationships"><Relationship Id="rId1" Type="'+ns+'officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  'word/document.xml':main
 });
 return new Blob([blob],{type:content});
}

function report(r){
 const doc=r.document;
 const states={info:'признаки риска не обнаружены',warn:'требуется внимание',high:'высокий риск',unknown:'проверка неполная'};
 return ['Mango 38.2.1 · Проверка документа',doc.summary,'Оценка · '+states[r.level],
  'ClamAV · '+(states[r.antivirus]||'недоступен'),'SHA-256 · '+(r.hash||'недоступна'),'',
  ...r.reasons.map(x=>'• '+x),'','Анализ без запуска макросов и переходов по ссылкам.',
  'Отсутствие совпадений не гарантирует безопасность файла.'].join('\r\n');
}
root.MangoDocuments381=Object.freeze({supports,analyze,cleanWord,report});
})(globalThis);
