/* Mango Business. Read local documents without inserting their markup into the live page. */
(() => {
  'use strict';
  const vendor = new URL('vendor/', document.currentScript.src);
  if (vendor.origin !== location.origin) throw new Error('Ожидалась локальная установка Mango');
  const asset = name => new URL(name, vendor).href;
  const MiB = 1024 * 1024;
  const MAX_FILE = 25 * MiB;
  const MAX_CHARS = 2000000;
  const MAX_CELLS = 100000;
  const scripts = new Map();
  const check = (condition, message) => { if (!condition) throw new Error(message); };
  const ext = name => (name.split('.').pop() || '').toLowerCase();
  const clean = s => String(s ?? '').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\u202a-\u202e\u2066-\u2069]/g, '');
  const compact = s => clean(s).trim().replace(/\s+/g, ' ');
  // Escape Markdown links/images and literal HTML even when the source is Markdown.
  const safe = s => clean(s).replace(/\\/g, '\\\\').replace(/([<>\[\]|])/g, '\\$1');
  function library(name, global) {
    if (!scripts.has(name)) {
      scripts.set(name, new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = asset(name);
        const fail = () => {
          scripts.delete(name);
          reject(new Error('Не удалось загрузить локальный модуль ' + name));
        };
        script.onload = () => window[global] ? resolve(window[global]) : fail();
        script.onerror = fail;
        document.head.appendChild(script);
      }));
    }
    return scripts.get(name);
  }
  const zipLib = () => library('fflate.js', 'fflate');
  // Never use arbitrary language IDs from imported data in a model URL.
  const languages = [
    {key:'default',label:'Русский и английский',models:['rus','eng']},
    {key:'uzb',label:'Узбекский · латиница',models:['uzb']},
    {key:'uzb_cyrl',label:'Узбекский · кириллица',models:['uzb_cyrl']},
    {key:'mixed',label:'Узбекский и русский · обе азбуки',models:['uzb','uzb_cyrl','rus']}
  ];
  let language = languages[0];
  function languagePicker() {
    const choices=languages.map(v=>'<option value="'+v.key+'"'+(language===v?' selected':'')+'>'+v.label+'</option>');
    return '<label>Язык сканов и фото<select id="ocrLanguage324">'+choices.join('')+'</select></label>';
  }
  document.addEventListener('change',e=>{
    if (e.target.id==='ocrLanguage324') {
      language=languages.find(v=>v.key===e.target.value)||languages[0];
    }
  });

  class Output {
    constructor(progress) {
      this.markdown = [];
      this.text = [];
      this.warnings = new Set();
      this.progress = progress;
      this.language = language;
      this.size = this.cells = this.scanCount = this.entries = this.expanded = 0;
    }
    add(text, md = safe(text)) {
      text = clean(text).trim();
      if (!text) return;
      this.size += Math.max(text.length, md.length) + 2;
      check(this.size <= MAX_CHARS, 'В документе больше двух миллионов знаков. Разделите его на части.');
      this.text.push(text);
      this.markdown.push(md.trim());
    }
    heading(title, level = 2) {
      this.add(title, '#'.repeat(level) + ' ' + safe(compact(title)));
    }
    table(rows) {
      const width = rows.reduce((n, r) => Math.max(n, r.length), 0);
      if (!width) return;
      this.cells += width * rows.length;
      check(width <= 512 && this.cells <= MAX_CELLS, 'Слишком большая таблица. Предел 512 столбцов и 100 000 ячеек.');
      const plain = [], lines = [];
      let count = 0;
      for (const row of rows) {
        const values = Array.from({length:width}, (_,i) => compact(row[i]));
        const line = '| ' + values.map(safe).join(' | ') + ' |';
        count += line.length;
        check(count <= MAX_CHARS, 'Таблица слишком велика для просмотра.');
        plain.push(values.join('\t'));
        lines.push(line);
        if (lines.length === 1) lines.push('|' + ' --- |'.repeat(width));
      }
      this.add(plain.join('\n'), lines.join('\n'));
    }
    finish() {
      check(this.text.length, 'Читаемый текст не найден. Проверьте формат или качество скана.');
      return {markdown:this.markdown.join('\n\n'), text:this.text.join('\n'), warnings:[...this.warnings]};
    }
  }

  function deadline(promise, ms, message) {
    let timer;
    const expiry = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(message)), ms);
    });
    return Promise.race([promise, expiry]).finally(() => clearTimeout(timer));
  }
  async function recognize(canvas, out) {
    if (!out.worker) {
      out.progress('Словари на устройстве · '+out.language.label+'…');
      const engine = await library('tesseract.min.js', 'Tesseract');
      const startup = engine.createWorker(out.language.models.slice(), 1, {
        workerPath:asset('worker.min.js'), corePath:asset('tesseract-core-lstm.wasm.js'),
        langPath:vendor.href.slice(0,-1), workerBlobURL:false, cacheMethod:'none', gzip:true,
        errorHandler:() => {},
        logger:message => {
          if (message.status === 'recognizing text') out.progress('Распознаю текст · ' + Math.round(100*message.progress) + '%');
        }
      });
      try {
        out.worker = await deadline(startup, 45000, 'Не удалось запустить OCR.');
      } catch (_) {
        startup.then(w => w.terminate(), () => {});
        throw new Error('Локальное распознавание недоступно. Проверьте файлы OCR и поддержку WebAssembly.');
      }
      await out.worker.setParameters({tessedit_pageseg_mode:'6', preserve_interword_spaces:'1'});
    }
    const {data} = await deadline(out.worker.recognize(canvas), 120000, 'Распознавание заняло больше двух минут. Уменьшите снимок.');
    out.warnings.add('Распознавание по снимку. Сверьте суммы, даты и реквизиты с оригиналом.');
    const result = data.text.trim();
    if (result) addLines(result.split(/\r?\n/).map(line => line.trim().split(/[ \t]{3,}/)), out);
    return Boolean(result);
  }

  // Read dimensions before decoding. Do not accept disguised SVG or HTML.
  function dimensions(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (bytes.length >= 24 && view.getUint32(0) === 0x89504e47 && view.getUint32(4) === 0x0d0a1a0a) {
      return [view.getUint32(16), view.getUint32(20), 'image/png'];
    }
    if (bytes.length >= 12 && view.getUint16(0) === 0xffd8) {
      let i = 2;
      while (i + 8 < bytes.length && bytes[i] === 0xff) {
        while (bytes[i] === 0xff) i++;
        const marker = bytes[i++];
        if (marker >= 0xc0 && marker <= 0xcf && ![0xc4,0xc8,0xcc].includes(marker) && i+7 <= bytes.length) {
          return [view.getUint16(i+5), view.getUint16(i+3), 'image/jpeg'];
        }
        if (i+2 > bytes.length || marker === 0xda || marker === 0xd9) break;
        const length = view.getUint16(i);
        if (length < 2) break;
        i += length;
      }
    }
    throw new Error('Не удалось прочитать снимок. Поддерживаются JPEG и PNG.');
  }
  function scaleFor(w,h) {
    check(w>0 && h>0 && Number.isFinite(w*h), 'Некорректные размеры страницы.');
    return Math.min(3, Math.sqrt(4500000/(w*h)), 3100/Math.max(w,h));
  }
  function newCanvas(width,height) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1,Math.round(width));
    canvas.height = Math.max(1,Math.round(height));
    return canvas;
  }
  async function photoCanvas(bytes,upscale=true) {
    const [w,h,type] = dimensions(bytes);
    check(w>0 && h>0 && w*h<=32000000 && Math.max(w,h)<=16000, 'Снимок больше 32 Мп или 16 000 пикселей по стороне. Уменьшите его.');
    const bitmap = await createImageBitmap(new Blob([bytes], {type}));
    const scale = Math.min(scaleFor(bitmap.width,bitmap.height), upscale?Math.max(1,1800/Math.max(bitmap.width,bitmap.height)):1);
    const canvas = newCanvas(bitmap.width * scale, bitmap.height * scale);
    const ctx = canvas.getContext('2d', {alpha:false});
    try {
      ctx.fillStyle = 'white';
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
    } finally { bitmap.close(); }
    return canvas;
  }
  async function image(bytes,out) {
    check(++out.scanCount <= 8, 'Предел распознавания за один раз — 8 страниц.');
    const canvas=await photoCanvas(bytes);
    try { check(await recognize(canvas,out),'На снимке не найден текст. Проверьте резкость и освещение.'); }
    finally { canvas.width = canvas.height = 0; }
  }

  // A group of equal-width rows with visible column gaps suggests a table.
  function addLines(lines,out) {
    let paragraph = [];
    const flush = () => { out.add(paragraph.join('\n')); paragraph = []; };
    for (let i=0;i<lines.length;) {
      const width = lines[i].length;
      let end=i+1;
      while (width>1 && end<lines.length && lines[end].length===width) end++;
      if (end-i>1) {
        flush();
        out.table(lines.slice(i,end));
      } else paragraph.push(lines[i].join('  '));
      i=end;
    }
    flush();
  }
  function pdfLines(items) {
    const lines = [];
    let y, right, row;
    for (const item of items) {
      if (!item.str) continue;
      const x = item.transform[4], baseline = item.transform[5];
      const h = Math.max(5,Math.abs(item.height || item.transform[3]));
      if (!row || Math.abs(baseline-y) > h*.45) {
        row=[''];
        lines.push(row);
        right=x;
        y=baseline;
      }
      if (item.str.trim() && x-right>h*1.35 && row[row.length-1].trim()) row.push('');
      else if (x-right>h*.12 && row[row.length-1] && !row[row.length-1].endsWith(' ')) row[row.length-1]+=' ';
      row[row.length-1]+=item.str;
      if (item.str.trim()) right=x+item.width;
      if (item.hasEOL) row=null;
    }
    return lines.map(r => r.map(compact)).filter(r => r.some(Boolean));
  }
  async function pdf(bytes,out) {
    const lib = await import(asset('pdf.min.mjs'));
    lib.GlobalWorkerOptions.workerSrc = asset('pdf.worker.min.mjs');
    const task = lib.getDocument({
      data:bytes, isEvalSupported:false, enableXfa:false, disableAutoFetch:true,
      enableHWA:false, maxImageSize:32000000, canvasMaxAreaInBytes:24000000,
      cMapUrl:asset('cmaps/'), cMapPacked:true, standardFontDataUrl:asset('standard_fonts/'),
      wasmUrl:asset('wasm/'), useWorkerFetch:true
    });
    let content = false;
    try {
      const doc = await task.promise;
      if (doc.numPages>80) out.warnings.add('Взяты первые 80 страниц PDF.');
      for (let p=1;p<=Math.min(doc.numPages,80);p++) {
        out.progress('Читаю PDF · ' + p + ' из ' + doc.numPages);
        const page = await doc.getPage(p);
        try {
          const lines = pdfLines((await page.getTextContent()).items);
          let scanned = false;
          const sparse = lines.slice(0,4).flat().join('').length < 24 && lines.length <= 3;
          if (!lines.length || sparse) {
            const ops = (await page.getOperatorList()).fnArray;
            scanned = ops.some(n => [lib.OPS.paintImageXObject,lib.OPS.paintInlineImageXObject,lib.OPS.paintImageXObjectRepeat].includes(n));
          }
          const before = out.text.length;
          out.heading('Страница ' + p);
          let found=false;
          if (scanned && out.scanCount < 8) {
            out.scanCount++;
            const base=page.getViewport({scale:1});
            const viewport=page.getViewport({scale:scaleFor(base.width,base.height)});
            const canvas = newCanvas(viewport.width,viewport.height);
            try {
              await page.render({canvasContext:canvas.getContext('2d'), viewport, annotationMode:lib.AnnotationMode.DISABLE}).promise;
              found = await recognize(canvas,out);
            } catch (error) {
              out.warnings.add('Страница ' + p + '. ' + error.message);
            } finally { canvas.width=canvas.height=0; }
          } else if (scanned) out.warnings.add('Распознаны только первые 8 сканов. Разделите большой PDF на части.');
          if (!found && lines.length) { addLines(lines,out); found=true; }
          if (!found) {
            out.markdown.length=out.text.length=before;
            out.warnings.add('Нет текста на странице ' + p + '.');
          } else content=true;
        } finally { page.cleanup(); }
      }
      check(content,[...out.warnings].slice(0,2).join(' ') || 'В PDF не найден текст.');
    } catch (error) {
      if (error.name==='PasswordException') throw new Error('Этот PDF защищён паролем. Откройте незашифрованную копию.');
      if (error.name==='InvalidPDFException') throw new Error('Повреждённый PDF или неверный формат.');
      throw error;
    } finally { await task.destroy(); }
  }

  function decode(bytes,allow1251 = false) {
    check(bytes.length<=10*MiB, 'Текстовый файл больше 10 МиБ.');
    if (bytes[0]===255 && bytes[1]===254) return new TextDecoder('utf-16le').decode(bytes);
    if (bytes[0]===254 && bytes[1]===255) return new TextDecoder('utf-16be').decode(bytes);
    try { return new TextDecoder('utf-8',{fatal:true}).decode(bytes); }
    catch (_) {
      check(allow1251, 'Укажите кодировку UTF-8 или UTF-16 для документа.');
      return new TextDecoder('windows-1251').decode(bytes);
    }
  }
  function parseXML(text) {
    check(!/<!\s*(DOCTYPE|ENTITY)\b/i.test(text), 'XML с DTD или объявлениями сущностей не поддерживается.');
    // Bound the number of DOM allocations before parsing tiny repeated elements.
    check((text.match(/<[^\s/!?]/g)||[]).length<=200000, 'В документе больше 200 000 XML-элементов.');
    const doc = new DOMParser().parseFromString(text,'application/xml');
    check(!doc.getElementsByTagName('parsererror').length, 'Ошибка структуры XML.');
    return doc;
  }
  const all = (node,tag) => Array.from(node.getElementsByTagNameNS('*',tag));
  const first = (node,tag) => node?.getElementsByTagNameNS('*',tag)[0];
  const byTag = (node,tag) => Array.from(node.children).filter(n => n.localName===tag);
  const attr = (node,name) => node?.getAttribute(name) || '';
  const localAttr = (node,name) => node ? Array.from(node.attributes).find(x=>x.localName===name)?.value || '' : '';
  function packageXML(files,path) {
    check(Object.hasOwn(files,path), 'Нет обязательной части документа ' + path);
    return parseXML(decode(files[path]));
  }

  async function html(text,out) {
    check(text.length<=4*MiB && (text.match(/</g)||[]).length<150000, 'Слишком большая HTML-страница.');
    // Use a data-only syntax tree. No DOM elements, inline handlers or resource requests.
    const {parseFragment}=await import(asset('parse-html.mjs'));
    const doc=parseFragment(text);
    const skip=n=> /^(script|style|link|title|base|svg|math|noscript|object|iframe|embed|template|button|select|textarea)$/.test(n.nodeName)
      || n.attrs?.some(a=>a.name==='hidden' || (a.name==='aria-hidden' && a.value==='true'));
    const children=n=>(n.childNodes||[]).filter(c=>!skip(c));
    const limit=depth=>check(depth<=160,'Слишком много вложенных тегов HTML.');
    function value(n,depth=0) {
      limit(depth);
      if (n.nodeName==='#text') return n.value;
      return children(n).map(c=>value(c,depth+1)).join('');
    }
    let buffer = '';
    const flush = () => { out.add(compact(buffer)); buffer=''; };
    function walk(n,depth=0) {
      limit(depth);
      const tag=n.nodeName;
      if (tag==='#text') { buffer+=n.value; return; }
      if (tag==='table') {
        flush();
        const rows=[];
        for (const section of children(n)) {
          if (section.nodeName==='caption') out.add(compact(value(section)));
          for (const row of section.nodeName==='tr'?[section]:children(section)) {
            if (row.nodeName==='tr') rows.push(children(row).filter(cell=>/^(td|th)$/.test(cell.nodeName)).map(c=>value(c)));
          }
        }
        out.table(rows);
      } else if (/^h[1-6]$/.test(tag)) {
        flush(); out.heading(compact(value(n)),Number(tag[1]));
      } else if (tag==='li') {
        flush();
        const item=compact(value(n));
        out.add(item,'- '+safe(item));
      } else {
        const block=/^(p|div|br|article|section|address|pre|footer|header|main|blockquote|ul|ol|dd|dt|hr)$/.test(tag);
        if (block) flush();
        for (const child of children(n)) walk(child,depth+1);
        if (block) flush();
      }
    }
    walk(doc);
    flush();
  }
  function csv(text,out,tsv) {
    const head = text.split(/\r?\n/,1)[0].replace(/"(?:[^"]|"")*"/g, '');
    const sep=tsv?'\t':[';',',','\t','|'].sort((a,b)=>head.split(b).length-head.split(a).length)[0];
    const rows=[];
    let field='',quoted=false,row=[],cells=0;
    const pushField=()=>{
      check(++cells<=MAX_CELLS && row.length<512,'Слишком много ячеек в CSV.');
      row.push(field); field='';
    };
    for (let i=0;i<text.length;i++) {
      const c=text[i];
      if (quoted) {
        if (c==='"' && text[i+1]==='"') { field+='"'; i++; }
        else if (c==='"') quoted=false;
        else field+=c;
      } else if (c==='"' && !field) quoted=true;
      else if (c===sep) pushField();
      else if (c==='\r' || c==='\n') {
        if (field || row.length) { pushField(); rows.push(row); row=[]; }
        if (c==='\r' && text[i+1]==='\n') i++;
      } else field+=c;
    }
    check(!quoted, 'В CSV пропущена закрывающая кавычка.');
    if (field || row.length) { pushField(); rows.push(row); }
    out.table(rows);
  }
  function json(text,out) {
    let data;
    try { data=JSON.parse(text); } catch (_) { throw new Error('Ошибка структуры JSON.'); }
    const record = x => x!==null && typeof x==='object' && !Array.isArray(x);
    const value = x => typeof x==='string' ? x : JSON.stringify(x);
    if (Array.isArray(data) && data.length && data.every(record)) {
      const keys=[...new Set(data.flatMap(Object.keys))];
      check(keys.length*(data.length+1)<=MAX_CELLS,'В JSON слишком много ячеек для таблицы.');
      out.table([keys,...data.map(r=>keys.map(k=>Object.hasOwn(r,k)?value(r[k]):''))]);
    } else if (record(data) && Object.keys(data).length) {
      out.table([['Поле','Значение'],...Object.entries(data).map(([k,v])=>[k,value(v)])]);
    } else out.add(value(data));
  }
  function xml(text,out) {
    const root=parseXML(text).documentElement;
    const rows=[['Элемент','Значение']];
    function walk(n,path,depth) {
      check(depth<=64 && path.length<=1000 && rows.length<=MAX_CELLS/2,'Слишком сложная структура XML.');
      for (const a of n.attributes) if (!a.name.startsWith('xmlns')) rows.push([path+'/@'+a.name,a.value]);
      for (const child of n.childNodes) {
        if (child.nodeType===1) walk(child,path+'/'+child.nodeName,depth+1);
        if ((child.nodeType===3 || child.nodeType===4) && child.data.trim()) rows.push([path,child.data]);
      }
    }
    walk(root,root.nodeName,0);
    if (rows.length>1) out.table(rows);
  }

  // fflate returns inflated bytes without checking the ZIP CRC. Validate each member,
  // including parts skipped by the document reader, before publishing any text.
  const crcTable=Uint32Array.from({length:256},(_,i)=>{
    let c=i;
    for (let b=0;b<8;b++) c=(c>>>1) ^ ((c&1)?0xedb88320:0);
    return c;
  });
  function checksum(data) {
    let c=0xffffffff;
    for (let i=0;i<data.length;i++) c=(c>>>8)^crcTable[(c^data[i])&255];
    return (c^0xffffffff)>>>0;
  }
  function zipDirectory(bytes,out) {
    const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    const short=i=>view.getUint16(i,true);
    const word=i=>view.getUint32(i,true);
    const invalid='Повреждён каталог ZIP.';
    let end=bytes.length-22;
    const limit=Math.max(0,end-65535);
    while (end>=limit && (word(end)!==0x06054b50 || end+22+short(end+20)!==bytes.length)) end--;
    check(end>=limit,invalid);
    const n=short(end+10);
    check(!short(end+4) && !short(end+6) && short(end+8)===n,'Многотомные архивы не поддерживаются.');
    check(out.entries+n<=1200,'Слишком много файлов в ZIP. Предел 1 200.');
    let p=word(end+16);
    check(p+word(end+12)===end,invalid);
    const checks=[];
    let compressed=0;
    for (let i=0;i<n;i++) {
      check(p+46<=end && word(p)===0x02014b50,invalid);
      const local=word(p+42);
      check(local+30<=end && word(local)===0x04034b50,invalid);
      check(!((short(p+8)|short(local+6))&1),'Архив защищён паролем.');
      check((compressed+=word(p+20))<=bytes.length,invalid);
      checks.push(word(p+16));
      p+=46+short(p+28)+short(p+30)+short(p+32);
    }
    check(p===end,invalid);
    return checks;
  }
  async function unpack(bytes,out) {
    const fflate=await zipLib();
    const expected=new Map();
    check(bytes.length>21 && bytes[0]===80 && bytes[1]===75, 'Ожидался ZIP-контейнер Office или EPUB.');
    const checks=zipDirectory(bytes,out);
    let files;
    try {
      files=fflate.unzipSync(bytes, {filter(entry) {
        const {name,size,originalSize,compression,attrs}=entry;
        check(++out.entries<=1200,'Слишком много файлов в ZIP. Предел 1 200.');
        check(name.length<=500 && !expected.has(name) && !/[\0\\:]|^\/|(^|\/)\.\.(\/|$)/.test(name), 'Небезопасный или повторный путь в ZIP.');
        check(((attrs>>>16)&0xf000)!==0xa000,'Ссылки в ZIP не поддерживаются.');
        check(compression===0 ? originalSize===size : compression===8, 'Неподдерживаемое сжатие в ZIP.');
        check(originalSize<=16*MiB && (out.expanded+=originalSize)<=48*MiB,'Слишком большой ZIP. Предел 16 МиБ на элемент и 48 МиБ всего после распаковки.');
        expected.set(name,{size:originalSize,crc:checks[expected.size]});
        return !name.endsWith('/');
      }});
    } catch (error) {
      if (typeof error.code==='number') throw new Error('Не удалось распаковать файл. Проверьте формат и целостность ZIP.');
      throw error;
    }
    for (const [path,data] of Object.entries(files)) {
      const {size,crc}=expected.get(path);
      check(data.length===size && checksum(data)===crc,'Ошибка контрольной суммы в ZIP.');
    }
    return files;
  }
  // Resolve only internal document references. Never interpret targets as request URLs.
  function resolvePart(from,target) {
    if (!target || /[\\:\0]/.test(target)) return '';
    const base = target.startsWith('/') ? [] : from.split('/').slice(0,-1);
    for (const part of target.split('#')[0].split('/')) {
      if (part==='..') { if (!base.length) return ''; base.pop(); }
      else if (part && part!=='.') base.push(part);
    }
    return base.join('/');
  }
  function relationships(files,path) {
    const relPath=path.replace(/([^/]+)$/,'_rels/$1.rels');
    const index=new Map();
    if (files[relPath]) {
      for (const r of all(packageXML(files,relPath),'Relationship')) {
        if (attr(r,'TargetMode')!=='External') index.set(attr(r,'Id'),resolvePart(path,attr(r,'Target')));
      }
    }
    return index;
  }
  const runs = node => all(node,'t').map(t=>t.textContent).join('');
  function wordText(node) {
    return all(node,'*').map(c=>c.localName==='t'?c.textContent:c.localName==='tab'?'\t':c.localName==='br'?'\n':'').join('');
  }
  function officeTable(node,out) {
    out.table(byTag(node,'tr').map(row=>byTag(row,'tc').map(cell=>all(cell,'p').map(wordText).join(' '))));
  }
  function word(files,out) {
    const body=first(packageXML(files,'word/document.xml'),'body');
    check(body,'В DOCX отсутствует основной текст.');
    for (const node of body.children) {
      if (node.localName==='tbl') officeTable(node,out);
      else if (node.localName==='p') {
        const value=wordText(node);
        const level=localAttr(first(node,'pStyle'),'val').match(/^(?:Heading|Заголовок)\s*([1-6])/i);
        if (level) out.heading(value,Number(level[1]));
        else if (first(node,'numPr')) out.add(value,'- '+safe(value));
        else out.add(value);
      } else if (node.localName==='sdt') out.add(wordText(node));
    }
  }
  function slides(files,out) {
    const path='ppt/presentation.xml';
    const rels=relationships(files,path);
    let order=[];
    if (files[path]) {
      order=all(packageXML(files,path),'sldId').map(n=>rels.get(attr(n,'r:id'))).filter(Boolean);
    }
    if (!order.length) order=Object.keys(files).filter(k=>/^ppt\/slides\/slide\d+\.xml$/.test(k)).sort((a,b)=>a.localeCompare(b,'en',{numeric:true}));
    check(order.length && order.length<=200,'Нет слайдов или их больше 200.');
    const unique=new Set(order);
    check(unique.size===order.length, 'В презентации повторяются ссылки на слайды.');
    for (const [i,key] of order.entries()) {
      const slide=packageXML(files,key);
      const hasText = all(slide,'t').some(t=>t.textContent.trim());
      if (!hasText) { out.warnings.add('В презентации есть слайды без текстового слоя.'); continue; }
      out.heading('Слайд '+(i+1));
      for (const n of all(slide,'*')) {
        if (n.localName==='tbl') officeTable(n,out);
        else if (n.localName==='p' && !n.closest('tbl')) out.add(wordText(n));
      }
    }
  }
  async function epub(files,out) {
    const path=attr(first(packageXML(files,'META-INF/container.xml'),'rootfile'),'full-path');
    const book=packageXML(files,path);
    const targets=new Map();
    for (const item of all(book,'item')) {
      if (/html/.test(attr(item,'media-type'))) targets.set(attr(item,'id'),resolvePart(path,decodeURIComponent(attr(item,'href'))));
    }
    const done=new Set();
    for (const ref of all(book,'itemref')) {
      const key=targets.get(attr(ref,'idref'));
      if (key && files[key] && !done.has(key)) {
        done.add(key);
        await html(decode(files[key]),out);
      }
    }
  }
  function columnIndex(ref) {
    const letters=ref.toUpperCase().match(/^[A-Z]+/);
    let n=0;
    for (const c of letters?.[0] || '') n=n*26+c.charCodeAt(0)-64;
    return n-1;
  }
  const dateStyles = new Set([14,15,16,17,22,27,28,29,30,31,34,35,36,50,51,52,53,54,55,56,57,58]);
  function sheets(files,out) {
    const path='xl/workbook.xml';
    const book=packageXML(files,path);
    const rels=relationships(files,path);
    const strings=files['xl/sharedStrings.xml'] ? all(packageXML(files,'xl/sharedStrings.xml'),'si').map(runs) : [];
    const use1904=/^(?:true|1)$/.test(attr(first(book,'workbookPr'),'date1904'));
    const dates=new Set(dateStyles);
    let styles=[];
    if (files['xl/styles.xml']) {
      const style=packageXML(files,'xl/styles.xml');
      for (const format of all(style,'numFmt')) {
        if (/[dy]/i.test(attr(format,'formatCode').replace(/"[^"]*"/g,''))) dates.add(+attr(format,'numFmtId'));
      }
      const xf=first(style,'cellXfs');
      if (xf) styles=byTag(xf,'xf').map(n=>dates.has(+attr(n,'numFmtId')));
    }
    const seen=new Set();
    const worksheets=all(book,'sheet');
    check(worksheets.length<=100,'В книге более 100 листов.');
    for (const [i,meta] of worksheets.entries()) {
      const sheet=rels.get(attr(meta,'r:id')) || 'xl/worksheets/sheet'+(i+1)+'.xml';
      if (!files[sheet] || seen.has(sheet)) continue;
      seen.add(sheet);
      const rows=[];
      let count=0;
      for (const row of all(packageXML(files,sheet),'row')) {
        const cells=[];
        for (const cell of byTag(row,'c')) {
          const col=attr(cell,'r')?columnIndex(attr(cell,'r')):cells.length;
          check(++count<=MAX_CELLS && col>=0 && col<512,'В таблице слишком много ячеек или столбцов.');
          const type=attr(cell,'t');
          let value=first(cell,'v')?.textContent ?? '';
          if (type==='s') value=strings[Number(value)] ?? '';
          else if (type==='inlineStr') value=runs(cell);
          else if (type==='b') value=value==='1'?'Да':'Нет';
          else if (styles[Number(attr(cell,'s'))] && value && Number.isFinite(+value)) {
            const days=+value;
            const t=new Date((days-(use1904?24107:days<60?25568:25569))*86400000);
            if (Number.isFinite(+t)) value=t.toISOString().slice(0,Number.isInteger(days)?10:19).replace('T',' ');
          }
          if (first(cell,'f')) {
            out.warnings.add('Формулы не выполнялись. Для них показаны только сохранённые значения.');
            if (!value) value='[формула без результата]';
          }
          cells[col]=value;
        }
        if (cells.some(v=>v!=='')) rows.push(cells);
      }
      if (rows.length) {
        out.heading(attr(meta,'name') || 'Лист '+(i+1));
        out.table(rows);
      }
    }
  }

  const formats = new Set(['txt','md','markdown','csv','tsv','json','xml','html','htm','xhtml',
    'png','jpg','jpeg','pdf','docx','xlsx','pptx','epub','zip']);
  async function archive(files,out) {
    let skipped=0, processed=0;
    for (const [path,bytes] of Object.entries(files)) {
      const kind=ext(path);
      if (kind==='zip' || kind==='epub' || !formats.has(kind) || !bytes.length || processed>=30) {
        skipped++;
        continue;
      }
      processed++;
      out.progress('В ZIP · '+path);
      const before=out.text.length;
      out.heading(path,1);
      try {
        await parse(bytes,kind,out);
        check(out.text.length>before+1,'Нет текста.');
      } catch (error) {
        out.text.length=out.markdown.length=before;
        out.warnings.add(path+' — '+clean(error.message || 'Ошибка чтения'));
      }
    }
    if (skipped) out.warnings.add('Пропущено файлов в ZIP — '+skipped+'. Берём до 30 документов без вложенных ZIP и EPUB.');
    check(out.text.length,'В архиве нет читаемых документов. Вложенные ZIP и EPUB пропускаются.');
  }
  async function parse(bytes,kind,out) {
    check(formats.has(kind),'Формат не поддерживается. Выберите PDF, файл Office, изображение, текст, EPUB или ZIP.');
    if (kind==='pdf') return pdf(bytes,out);
    if (['png','jpg','jpeg'].includes(kind)) return image(bytes,out);
    const containers={docx:word,xlsx:sheets,pptx:slides,epub,zip:archive};
    if (Object.hasOwn(containers,kind)) return containers[kind](await unpack(bytes,out),out);
    const text=decode(bytes,true);
    check(!text.includes('\x00'),'Ожидался текстовый документ.');
    if (['html','htm','xhtml'].includes(kind)) await html(text,out);
    else if (kind==='csv' || kind==='tsv') csv(text,out,kind==='tsv');
    else if (kind==='json') json(text,out);
    else if (kind==='xml') xml(text,out);
    else out.add(text);
  }
  async function convert(file,progress = () => {}) {
    check(file && file.size>0,'Выберите непустой файл.');
    check(file.size<=MAX_FILE,'Предел размера файла — 25 МиБ.');
    const out=new Output(typeof progress==='function'?progress:()=>{});
    out.progress('Читаю файл на устройстве…');
    try {
      await parse(new Uint8Array(await file.arrayBuffer()),ext(file.name || ''),out);
      return out.finish();
    } finally { if (out.worker) await out.worker.terminate(); }
  }

  function columnName(n) {
    let name='';
    while (n>0) {
      n--;
      name=String.fromCharCode(65+n%26)+name;
      n=Math.floor(n/26);
    }
    return name;
  }
  function escapeXML(value) {
    return clean(value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }
  async function xlsx(rows,sheetName='Данные') {
    check(Array.isArray(rows) && rows.length && rows.length<=MAX_CELLS, 'Передайте строки таблицы для экспорта.');
    const fflate=await zipLib();
    const name=compact(sheetName).replace(/[:\\/?*\[\]]/g,' ').slice(0,31).replace(/^'+|'+$/g,'').trim() || 'Данные';
    const xml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    const relationships='http://schemas.openxmlformats.org/package/2006/relationships';
    const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
    const mime='application/vnd.openxmlformats-officedocument.spreadsheetml';
    const enc=new TextEncoder();
    const files={};
    const put=(path,value)=>{ files[path]=enc.encode(xml+value); };
    put('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'+
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'+
      '<Default Extension="xml" ContentType="application/xml"/>'+
      '<Override PartName="/xl/workbook.xml" ContentType="'+mime+'.sheet.main+xml"/>'+
      '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="'+mime+'.worksheet+xml"/></Types>');
    put('_rels/.rels','<Relationships xmlns="'+relationships+'"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>');
    put('xl/workbook.xml','<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets><sheet name="'+escapeXML(name)+'" sheetId="1" r:id="rId1"/></sheets></workbook>');
    put('xl/_rels/workbook.xml.rels','<Relationships xmlns="'+relationships+'"><Relationship Id="rId1" Type="'+rel+'/worksheet" Target="worksheets/sheet1.xml"/></Relationships>');
    let cells=0,size=0;
    const body=rows.map((row,i)=>{
      check(Array.isArray(row) && row.length<=512 && (cells+=row.length)<=MAX_CELLS, 'Предел экспорта — 512 столбцов и 100 000 ячеек.');
      const values=row.map((value,j)=>{
        const ref=columnName(j+1)+(i+1);
        if (Number.isFinite(value)) return '<c r="'+ref+'"><v>'+value+'</v></c>';
        // Inline strings prevent spreadsheet formula execution for user-controlled text.
        const str=String(value ?? '');
        check(str.length<=32767 && (size+=str.length)<=MAX_CHARS,'Слишком много текста для экспорта в XLSX.');
        return '<c r="'+ref+'" t="inlineStr"><is><t xml:space="preserve">'+escapeXML(str)+'</t></is></c>';
      });
      return '<row r="'+(i+1)+'">'+values.join('')+'</row>';
    });
    put('xl/worksheets/sheet1.xml','<worksheet xmlns="'+ns+'"><sheetData>'+body.join('')+'</sheetData></worksheet>');
    return new Blob([fflate.zipSync(files,{level:4})],{type:mime+'.sheet'});
  }
  window.BizConvert=Object.freeze({convert,xlsx,photoCanvas,languagePicker});
})();
