// Mango Защита 38.1. Purely local checks. Never opens links or runs/extracts file content.
(function(root){
'use strict';
const MAX_BYTES=32*1024*1024, MAX_RULES_BYTES=2*1024*1024, MAX_RULES=30000;
const MAX_TEXT=65536, MAX_URLS=128;
const TEST_SHA256='275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f';
const bidi=/[\u202a-\u202e\u2066-\u2069]/;
const hidden=/[\u200b-\u200f\u2060\ufeff]/;
const digest=/^[a-f0-9]{64}$/i;
const fail=m=>{throw new Error(m)};
const unknown=message=>({level:'unknown',reasons:[message]});
const rank={info:0,unknown:1,warn:2,high:3};
function report(){
  const notes=new Map();
  return {
    add(level,message){notes.set(message,level)},
    remove(message){notes.delete(message)},
    result(){
      const sorted=[...notes].sort((a,b)=>rank[b[1]]-rank[a[1]]);
      return sorted.length ? {level:sorted[0][1],reasons:sorted.map(item=>item[0])} :
        {level:'info',reasons:['Признаков риска по локальным правилам не найдено. Это не гарантирует безопасность.']};
    }
  };
}
function domain(input){
  const raw=input.toLowerCase().replace(/\.$/,'');
  if(!raw||raw.length>253||/[\s\x00-\x1f\x7f@?#:/\\%\[\]]/.test(raw)||hidden.test(raw)||bidi.test(raw))return '';
  let host;
  try{host=new URL('https://'+raw).hostname}catch{return ''}
  if(host.length>253||!host.includes('.')||host.split('.').some(label=>
    !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)))return '';
  if(/^[\d.]+$/.test(host)&&host!==raw)return '';
  return host;
}
function parseRules(raw){
  if(typeof raw!=='string'||raw.length>MAX_RULES_BYTES||new TextEncoder().encode(raw).length>MAX_RULES_BYTES)
    fail('Выберите текстовую базу до 2 МиБ.');
  const data=raw.trim(), hashes=new Set(), domains=new Set();
  let name='Локальная база',count=0;
  function add(value,kind,where){
    if(++count>MAX_RULES)fail('Допускается до 30 000 записей в одной базе.');
    if(typeof value!=='string'||value.length>512||/[\r\n]/.test(value))fail('Ошибочная запись в базе. '+where);
    value=value.trim();
    if(kind!=='domain'&&digest.test(value)){hashes.add(value.toLowerCase());return}
    if(kind!=='hash'){
      const host=domain(value);
      if(host){domains.add(host);return}
    }
    fail('Ожидается SHA-256 или домен без пути и протокола. '+where);
  }
  if(data.startsWith('{')){
    let obj;
    try{obj=parseJSON(data,MAX_RULES_BYTES)}catch{fail('Не удалось прочитать JSON базы.')}
    if(Object.keys(obj).some(k=>!['name','hashes','domains'].includes(k))||
      ['hashes','domains'].some(k=>k in obj&&!Array.isArray(obj[k])))fail('Допустимы name и массивы hashes, domains.');
    if('name' in obj){
      if(typeof obj.name!=='string'||!obj.name.trim()||obj.name.length>100||bidi.test(obj.name)||hidden.test(obj.name)||
        /[\x00-\x1f]/.test(obj.name))fail('Название базы должно содержать от 1 до 100 знаков.');
      name=obj.name.trim();
    }
    (obj.hashes||[]).forEach((v,i)=>add(v,'hash','hashes № '+(i+1)));
    (obj.domains||[]).forEach((v,i)=>add(v,'domain','domains № '+(i+1)));
  }else{
    // Plain SHA-256/domain lines or the SHA-256 subset of ClamAV HSB. Never evaluate patterns.
    let lineNo=0;
    for(const row of data.split(/\r?\n/)){
      lineNo++;
      const line=row.trim();
      if(!line||line.startsWith('#'))continue;
      const hsb=/^([a-f0-9]{64}):(?:\d{1,16}|\*):[^:\r\n]{1,200}(?::\d{1,8}){0,2}$/i.exec(line);
      add(hsb?hsb[1]:line,'either','Строка '+lineNo+'.');
    }
  }
  if(!count)fail('База пуста. Добавьте SHA-256 или домены.');
  const parsed={name,hashes:[...hashes],domains:[...domains]};
  if(new TextEncoder().encode(JSON.stringify(parsed)).length>MAX_RULES_BYTES)
    fail('После обработки база превышает 2 МиБ. Уменьшите список.');
  return parsed;
}
function matches(host,domains){
  while(host.includes('.')){
    if(domains.has(host))return true;
    if(/^[\d.]+$/.test(host))break;
    host=host.slice(host.indexOf('.')+1);
  }
  return false;
}
const redirects=new Set(['bit.ly','t.co','clck.ru','tinyurl.com','is.gd','goo.gl','rb.gy','t.ly','tiny.cc','cutt.ly']);
function checkLinks(value,rules,r){
  const domains=new Set(rules?.domains||[]);
  if(/(?:^|[\s"'=(])(?:javascript:|vbscript:|file:|intent:|data:\s*text\/html)/i.test(value))
    r.add('high','Ссылка может запустить действие, открыть локальный файл или встроенную страницу.');
  let count=0,found=false;
  for(let token of value.split(/[\s<>"'(){}=«»\u201c\u201d\u2014]+/)){
    if(!token.includes('.')&&!token.includes('://')&&!token.startsWith('//'))continue;
    if(token.length>4096){r.add('unknown','Слишком длинная ссылка пропущена.');continue}
    const start=token.search(/https?:\/\//i);
    if(start>0)token=token.slice(start);
    const absolute=start!==-1||token.startsWith('//');
    token=token.replace(/[,;!?]+$/,'');
    if(!absolute){
      const at=token.lastIndexOf('@');
      if(at!==-1)token=token.slice(at+1);
      if(!/^[^:/?#]+\.[^:/?#]+/.test(token))continue;
    }
    if(++count>MAX_URLS){r.add('unknown','Проверены только первые 128 ссылок.');break}
    let url;
    try{url=new URL(start!==-1?token:token.startsWith('//')?'https:'+token:'https://'+token)}
    catch{if(absolute)r.add('warn','Некорректный адрес. Проверьте его вручную.');continue}
    found=true;
    const host=url.hostname.replace(/\.$/,'');
    if(matches(host,domains))r.add('high','Домен или его родитель есть в локальном списке риска.');
    if(url.username||url.password)r.add('high','В ссылке есть учётные данные перед «@». Рядом может быть ложное имя сайта.');
    if(url.protocol==='http:')r.add('warn','HTTP передаёт данные без шифрования.');
    if(absolute&&(/^[\d.]+$/.test(host)||host.startsWith('[')))r.add('warn','В ссылке указан IP-адрес. Проверьте получателя.');
    if(host.split('.').some(s=>s.startsWith('xn--')))r.add('warn','В адресе есть национальные символы. Проверьте похожие буквы.');
    if(matches(host,redirects))r.add('warn','Сокращённая ссылка скрывает конечный адрес.');
    if(/\.(?:exe|apk|cmd|bat|js|ps1|scr|msi|vbs|lnk)$/i.test(url.pathname))r.add('warn','Ссылка ведёт на программу или сценарий.');
  }
  return found;
}
function checkText(value,rules,r){
  if(bidi.test(value)||hidden.test(value))r.add('warn','В тексте есть невидимые или меняющие направление символы.');
  const s=value.normalize('NFKC').replace(/[\u200b-\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/g,'');
  const link=checkLinks(s,rules,r);
  const words=s.toLowerCase().replace(/\s+/g,' ');
  // Keep word lengths bounded even for a long, delimiter-free input.
  const ask=/(?:^|[^а-яё])(?:пришл|присл|отправ|подтверд|покаж|введ|назов|переда|сообщ|продикту|скин|скаж)[а-яё]{1,8}(?![а-яё])|\b(?:send|tell|share|enter|confirm|verify|give|provide)\b/;
  const secret=/(?:парол|код (?:из|для|подтверждения|доступа)|смс.?(?:код|парол)|код смс|пин.?код|\b(?:cvv|cvc|pin|otp|password|passcode|verification code|seed phrase)\b)/;
  const requests=words.replace(/(?:^|\s)(?:не (?:никому )?(?:сообща|отправля|передава|говори|называ|показыва|ввод|присыла)[а-яё]{1,8}|(?:do not|don.t|never) (?:send|tell|share|enter|give|provide))\s/g,' ');
  if(ask.test(requests)&&secret.test(requests))r.add('high','Просят секретные данные. Не сообщайте пароли, коды или данные карты.');
  if(link&&/заблокир|приостанов|подтверди(?:те|ть) (?:плат[её]ж|аккаунт|личность)|\b(?:verify|suspended|locked)\b/.test(words))
    r.add('warn','В сообщении ссылка для подтверждения или снятия блокировки. Откройте официальное приложение сами.');
  else if(/срочно|немедленно|urgent|immediately/.test(words)&&/заблокир|перевед|аккаунт|приостанов|по ссылке|перейд|blocked|suspend|click|transfer/.test(words))
    r.add('warn','Вас торопят или угрожают блокировкой. Проверьте сообщение через знакомый канал связи.');
  if(/выигра|розыгрыш|подарок|\b(?:won|prize|lottery)\b/.test(words)&&(link||/оплат|комисси|взнос|перевед|\b(?:fee|pay|payment)\b/.test(words)))
    r.add('warn','Проверьте сообщение о выигрыше. Не оплачивайте комиссию за получение приза.');
  if(/безопасн[а-я]* сч[её]т|safe account/.test(words)&&/перев|деньг|средств|transfer|money/.test(words))
    r.add('high','Предлагают перевести деньги на «безопасный счёт». Свяжитесь с банком самостоятельно.');
}
function text(value,rules){
  if(typeof value!=='string'||value.length>MAX_TEXT||!value.trim())return unknown('Введите текст или ссылку до 65 536 знаков.');
  const r=report();
  checkText(value,rules,r);
  return r.result();
}

const runnable=/^(exe|dll|sys|com|msi|msp|mst|scr|cpl|sh|ps1|psm1|vbs|vbe|bat|cmd|js|jse|mjs|wsf|wsh|hta|reg|lnk|url|jar|apk|apks|dex|aab|chm|pif|scf)$/;
const zipExt=/^(zip|apk|apks|aab|jar|docx|xlsx|pptx|docm|xlsm|pptm|odt|ods|odp|epub|xps|kmz)$/;
const macroNotice='Возможны макросы Office. Открывайте документ с отключёнными макросами.';
const macroExt=/^(docm|xlsm|pptm|xlam|xltm|dotm|potm|ppsm|ppam|sldm|xlsb)$/;
function checkName(name,r,inside=false){
  if(bidi.test(name)||hidden.test(name))r.add('high','Скрытые символы в имени файла могут маскировать расширение.');
  const clean=name.normalize('NFKC').toLowerCase().replace(/[ .]+$/,'');
  const base=clean.split(/[\\/]/).pop();
  const ext=base.includes('.')?base.slice(base.lastIndexOf('.')+1):'';
  if(runnable.test(ext)){
    if(/\.(?:pdf|jpe?g|png|gif|docx?|xlsx?|txt|csv|mp[34]|zip|rtf|pptx?)\s*\.[^.]+$/.test(base))
      r.add('high','Двойное расширение скрывает программу или сценарий.');
    else r.add('warn',inside?'Архив содержит программу или сценарий.':'Файл может запускать код или открывать внешние ресурсы.');
  }
  if(macroExt.test(ext)||base==='vbaproject.bin')r.add('warn',macroNotice);
  return ext;
}
function inspectZip(bytes,r,collect=false){
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.length);
  const u16=i=>v.getUint16(i,true), u32=i=>v.getUint32(i,true);
  let end=bytes.length-22;
  const first=Math.max(0,end-65535);
  while(end>=first&&(u32(end)!==0x06054b50||end+22+u16(end+20)!==bytes.length))end--;
  if(end<first||u16(end+4)||u16(end+6)||u16(end+8)!==u16(end+10)){
    r.add('unknown','Не удалось проверить каталог ZIP. Файл может быть повреждён или разделён на части.');
    return;
  }
  const count=u16(end+10);
  let pos=u32(end+16), total=0;
  if(count>8192||pos+u32(end+12)!==end){
    r.add('unknown','Каталог ZIP повреждён, содержит более 8192 записей или использует ZIP64.');
    return;
  }
  const invalid=()=>r.add('warn','Структура ZIP противоречива. Не извлекайте содержимое без проверки.');
  // Inspect metadata only. Never inflate untrusted entries or allocate from declared sizes.
  const decoder=new TextDecoder(), strict=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
  const names=new Set(),ranges=[],entries=[];
  let nameBytes=0;
  for(let i=0;i<count;i++){
    if(pos+46>end||u32(pos)!==0x02014b50)return invalid();
    const n=u16(pos+28), next=pos+46+n+u16(pos+30)+u16(pos+32);
    const packed=u32(pos+20), size=u32(pos+24), local=u32(pos+42);
    if(!n||n>4096||next>end||local+30>pos||u32(local)!==0x04034b50||
      u16(local+26)!==n||u16(local+6)!==u16(pos+8)||u16(local+8)!==u16(pos+10)||
      local+30+n+u16(local+28)+packed>u32(end+16))return invalid();
    const path=bytes.subarray(pos+46,pos+46+n);
    if(path.some((b,j)=>b!==bytes[local+30+j]))return invalid();
    const flags=u16(pos+8),method=u16(pos+10),start=local+30+n+u16(local+28);
    if(u16(pos+34)||(nameBytes+=n)>2*1024*1024)return invalid();
    if(!(flags&8)&&(u32(local+14)!==u32(pos+16)||u32(local+18)!==packed||u32(local+22)!==size))return invalid();
    if(method===0&&!(flags&1)&&size!==packed)return invalid();
    if(![0,8].includes(method))r.add('unknown','Необычный метод сжатия ZIP. Проверен только каталог.');
    ranges.push([local,start+packed]);
    let name;
    try{name=strict.decode(path)}
    catch{
      if(flags&0x0800)return invalid();
      name=decoder.decode(path);
      r.add('unknown','Не удалось точно определить кодировку имён ZIP.');
    }
    name=name.replace(/\\/g,'/');
    const key=name.normalize('NFC').toUpperCase();
    if(names.has(key))r.add('warn','В ZIP повторяются имена файлов.');
    names.add(key);
    if(collect)entries.push({name,size,method,packedBytes:bytes.subarray(start,start+packed),crc:u32(pos+16),flags,time:u16(pos+12),date:u16(pos+14),
      stored:method===0&&!(flags&1)?bytes.subarray(start,start+packed):null});
    if(/(?:^\/|^[a-z]:|(?:^|\/)\.\.(?:\/|$)|\0)/i.test(name))
      r.add('high','Путь внутри ZIP может выходить за пределы папки назначения.');
    if((u16(pos+40)&0xf000)===0xa000)r.add('warn','В ZIP есть символическая ссылка. Проверьте путь назначения.');
    if(u16(pos+8)&1)r.add('warn','В ZIP есть зашифрованные файлы.');
    checkName(name,r,true);
    total+=size;
    if(total>512*1024*1024||(size>1024*1024&&size>200*Math.max(1,packed)))
      r.add('warn','После распаковки архив может занять слишком много места.');
    pos=next;
  }
  if(pos!==end)return invalid();
  ranges.sort((a,b)=>a[0]-b[0]);
  for(let i=1;i<ranges.length;i++)if(ranges[i][0]<ranges[i-1][1])return invalid();
  r.add('info','Правила Mango проверили заголовки, пути и размеры ZIP. Результат сканирования ClamAV указан отдельно.');
  return {entries,total};
}
function inspectBytes(bytes,ext,r,rules){
  const has=(...prefix)=>prefix.every((byte,i)=>bytes[i]===byte);
  const zip=has(80,75,3,4)||has(80,75,5,6)||has(80,75,7,8);
  const executable=has(77,90)||has(127,69,76,70)||has(100,101,120,10);
  if(executable&&!runnable.test(ext))r.add('high','Заголовок исполняемого файла не соответствует расширению.');
  const pdf=has(37,80,68,70,45);
  if((zipExt.test(ext)&&!zip)||(ext==='pdf'&&!pdf)||
    (/^jpe?g$/.test(ext)&&!has(255,216,255))||(ext==='png'&&!has(137,80,78,71,13,10,26,10))||
    (ext==='gif'&&!has(71,73,70,56)))r.add('warn','Заголовок файла не совпадает с расширением. Возможно повреждение или переименование.');
  if(zip){
    if(!zipExt.test(ext)&&!macroExt.test(ext))r.add('warn','Под этим расширением обнаружен архив ZIP.');
    return inspectZip(bytes,r,!!root.MangoDocuments381);
  }
  if(has(82,97,114,33,26,7)||has(55,122,188,175,39,28)||has(31,139,8)){
    r.add('unknown','Вложенные файлы этого архива не проверены.');
    return;
  }
  if(has(208,207,17,224,161,177,26,225)){
    r.add('warn','Файл OLE может содержать макросы или встроенные объекты.');
    return;
  }
  if(pdf){inspectPdf(bytes,r);return}
  if(ext==='json'){
    if(bytes.length>DEFAULT_JSON_BYTES)r.add('unknown','Разбор JSON доступен до 4 МиБ.');
    else try{parseJSON(utf8(bytes))}catch(error){r.add('warn',error.message)}
  }
  const sample=bytes.subarray(0,MAX_TEXT);
  const encoding=has(255,254)?'utf-16le':has(254,255)?'utf-16be':'utf-8';
  if(encoding==='utf-8'&&sample.includes(0))return;
  const value=new TextDecoder(encoding).decode(sample);
  if(/^#!\s*\//.test(value)||/<script[\s>]|<iframe[\s>]|\b(?:powershell(?:\.exe)?|wscript\.shell|cmd\.exe)\b/i.test(value))
    r.add('warn','В начале файла найден сценарий, вставка страницы или вызов командной оболочки.');
  checkText(value,rules,r);
  if(bytes.length>sample.length)r.add('info','Текстовые правила применены к первым 64 КиБ файла.');
}
async function scan(file,rules){
  if(!file||!Number.isSafeInteger(file.size)||file.size<0)return unknown('Файл недоступен.');
  if(file.size>MAX_BYTES)return unknown('Файл не проверен. Выберите файл до 32 МиБ.');
  let bytes;
  try{
    bytes=new Uint8Array(await file.arrayBuffer());
    if(bytes.byteLength!==file.size)return unknown('Файл изменился при чтении. Выберите его заново.');
  }catch{return unknown('Не удалось прочитать выбранный файл.')}
  const r=report();
  let hash;
  try{
    const sum=await root.crypto.subtle.digest('SHA-256',bytes);
    hash=Array.from(new Uint8Array(sum),b=>b.toString(16).padStart(2,'0')).join('');
    if(hash===TEST_SHA256)r.add('high','Обнаружен стандартный тестовый файл EICAR. Это безопасная проверка срабатывания.');
    if(rules?.hashes?.includes(hash))r.add('high','SHA-256 файла есть в локальном списке риска.');
  }catch{r.add('unknown','Недоступен SHA-256. Совпадения по контрольной сумме не проверены.')}
  const ext=checkName(String(file.name||''),r);
  if(!bytes.length)r.add('info','Файл пуст.');
  const zip=bytes.length?inspectBytes(bytes,ext,r,rules):null;
  const result={hash};
  if(root.MangoDocuments381){
    const doc=await root.MangoDocuments381.analyze(bytes,ext,zip,r.result().level);
    if(doc){
      if(doc.findings.some(item=>['vba','xlm','macro'].includes(item.code)))r.remove(macroNotice);
      for(const issue of doc.findings)r.add(issue.level,issue.message);
      if(doc.text){
        // Avoid treating ordinary spreadsheet decimals as web addresses.
        const urls=doc.text.slice(0,MAX_TEXT).match(/https?:\/\/[^\s<>"']+/gi);
        if(urls)checkLinks(urls.join(' '),rules,r);
      }
      result.document=doc;
    }
  }
  return {...r.result(),...result};
}
// Shared by the desktop hub and the Android WebView. Bound work before JSON.parse.
// Keep duplicate handling consistent with Mango's desktop JSON data imports.
const DEFAULT_JSON_BYTES=4*1024*1024;
function checkSize(size,limit){
  if(!Number.isSafeInteger(limit)||limit<1||limit>MAX_BYTES)fail('Проверьте ограничение размера файла.');
  if(!Number.isSafeInteger(size)||size<0||size>limit)
    fail('Файл недоступен или превышает лимит '+Math.ceil(limit/1024)+' КиБ.');
}
async function readBytes(file,limit){
  checkSize(file?.size,limit);
  const bytes=new Uint8Array(await file.arrayBuffer());
  if(bytes.length!==file.size)fail('Размер файла изменился. Выберите его заново.');
  return bytes;
}
function utf8(bytes){
  try{return new TextDecoder('utf-8',{fatal:true}).decode(bytes)}
  catch{fail('Проверьте кодировку файла. Поддерживается UTF-8.')}
}
async function readText(file,limit=DEFAULT_JSON_BYTES){
  return utf8(await readBytes(file,limit));
}
function parseJSON(text,limit=DEFAULT_JSON_BYTES){
  if(typeof text!=='string')fail('Нужен текст JSON.');
  checkSize(text.length,limit);
  checkSize(new TextEncoder().encode(text).length,limit);
  if(text.charCodeAt(0)===0xfeff)text=text.slice(1);
  const levels=[];
  let fields=1;
  for(let i=0;i<text.length;i++){
    const ch=text[i];
    if(ch==='['||ch==='{'){
      if(levels.length>=32)fail('В JSON допускается до 32 уровней.');
      levels.push(ch==='{'?new Set():null);
    }else if(ch===']'||ch==='}')levels.pop();
    else if(ch===','||ch===':'){
      if(++fields>250000)fail('В файле слишком много полей JSON.');
    }else if(ch==='"'){
      const start=i++;
      while(i<text.length&&text[i]!=='"'){if(text[i]==='\\')i++;i++}
      const keys=levels[levels.length-1];
      if(!keys)continue;
      let next=i+1;
      while(next<text.length&&/\s/.test(text[next]))next++;
      if(text[next]!==':')continue;
      let key;
      try{key=JSON.parse(text.slice(start,i+1))}catch{fail('Проверьте имена полей JSON.')}
      if(keys.has(key))fail('В JSON есть повторяющиеся ключи.');
      keys.add(key);
    }
  }
  try{
    return JSON.parse(text,(_,value)=>{
      if(typeof value==='number'&&(!Number.isFinite(value)||Number.isInteger(value)&&!Number.isSafeInteger(value)))
        fail('Число вне диапазона.');
      return value;
    });
  }catch{fail('Проверьте синтаксис или числа в JSON.')}
}
async function readJSON(file,limit=DEFAULT_JSON_BYTES){
  return parseJSON(await readText(file,limit),limit);
}
function readCard(body){
  const prefix='Mango CRM 37.3\n';
  if(typeof body!=='string'||!body.startsWith(prefix))fail('Выберите письмо с заявкой Mango.');
  const card=parseJSON(body.slice(prefix.length),128*1024);
  if(!card||typeof card.id!=='string'||!card.item||typeof card.item!=='object'||Array.isArray(card.item))
    fail('Проверьте карточку заявки.');
  return card;
}
function pdfHeader(bytes){
  const decoder=new TextDecoder('latin1');
  const header=/^%PDF-(1\.[0-7]|2\.0)(?:[\r\n \t]|$)/.exec(decoder.decode(bytes.subarray(0,12)));
  const complete=/%%EOF[\s\0]*$/.test(decoder.decode(bytes.subarray(-1024)));
  return {version:header?.[1],complete};
}
function pdfOptions(data){
  // Course files and offline library have a 64 MiB cap. Their document readers
  // and the smaller 8/32 MiB editors all render from local bytes only.
  if(!(data instanceof Uint8Array)||data.length>64*1024*1024)fail('Выберите PDF до 64 МиБ.');
  const {version,complete}=pdfHeader(data);
  if(!version||!complete)fail('Неверный или неполный PDF.');
  return {data,isEvalSupported:false,disableAutoFetch:true,disableStream:true,
    maxImageSize:12000000,canvasMaxAreaInBytes:48000000,enableXfa:false};
}
function inspectPdf(bytes,r){
  const decoder=new TextDecoder('latin1');
  const {version,complete}=pdfHeader(bytes);
  if(!version||!complete)
    r.add('warn','Нет ожидаемого заголовка или конца PDF. Документ может быть повреждён.');
  // Only look for plain metadata markers. Do not render the document or open links.
  for(let start=0;start<bytes.length;start+=MAX_TEXT){
    const sample=decoder.decode(bytes.subarray(Math.max(0,start-24),start+MAX_TEXT));
    if(/\/(?:JS|JavaScript|OpenAction|Launch|EmbeddedFile|RichMedia)\b/i.test(sample))
      r.add('warn','В PDF найдены признаки автоматических действий или вложений.');
    if(/\/Encrypt\b/.test(sample))r.add('warn','В PDF есть признак шифрования. Содержимое может быть недоступно.');
  }
  return version;
}
function label(text){
  return text.slice(0,160).replace(/[\x00-\x1f\x7f-\x9f\u061c\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g,'�')+(text.length>160?'…':'');
}
// Pass bounded slices of stored ZIP data to the backup checker.
// Always rebuild an archive from verified entries, never reuse the source blob.
async function readCopy(file){
  const bytes=await readBytes(file,12*1024*1024),r=report();
  const zip=inspectZip(bytes,r,true),result=r.result();
  if(!zip||result.level!=='info')fail(result.reasons[0]);
  return zip.entries;
}
async function preview(file){
  const warnings=[],r={add(level,note){if(level!=='info'&&!warnings.includes(note))warnings.push(note)}};
  const ext=checkName(String(file?.name||''),r);
  const items=[];
  if(ext==='json'){
    const value=await readJSON(file);
    const array=Array.isArray(value),object=value!==null&&typeof value==='object';
    const keys=object&&!array?Object.keys(value):[];
    const summary=array?'Записей в массиве · '+value.length:object?'Полей верхнего уровня · '+keys.length:'Одно значение';
    for(const key of keys.slice(0,12))items.push(label(key));
    return {type:'JSON',summary,items,warnings};
  }
  if(root.MangoDocuments381?.supports(ext)){
    const value=await scan(file);
    if(!value.document)fail('Проверка недоступна. Выберите документ до 32 МиБ.');
    const doc=value.document;
    return {type:doc.format.toUpperCase(),summary:doc.summary,items:['Для чтения текста и создания копии откройте «Проверка» и выберите этот файл.'],
      warnings:value.level==='info'?[]:value.reasons};
  }
  if(ext!=='pdf'&&!/^(zip|docx|xlsx|pptx|odt|ods|odp|epub)$/.test(ext))
    fail('Выберите JSON до 4 МиБ или PDF, ZIP, DOCX, XLSX, PPTX, ODT, ODS, ODP, EPUB до 32 МиБ.');
  const bytes=await readBytes(file,MAX_BYTES);
  if(ext==='pdf'){
    const version=inspectPdf(bytes,r);
    if(!version)fail('Заголовок PDF не распознан.');
    items.push('Проверены открытые метки. Страницы, ссылки и вложения не открывались.');
    return {type:'PDF',summary:'Версия '+version+' · '+bytes.length+' байт',items,warnings};
  }
  if(![0x04034b50,0x06054b50].includes(bytes.length>=4&&new DataView(bytes.buffer).getUint32(0,true)))
    fail('Заголовок ZIP не распознан.');
  const zip=inspectZip(bytes,r,true);
  if(!zip)fail(warnings.join(' ')||'Не удалось прочитать каталог ZIP.');
  for(const entry of zip.entries.slice(0,12))items.push(label(entry.name)+' · '+entry.size+' байт');
  const summary='Записей · '+zip.entries.length+'  /  Объём по каталогу · '+zip.total+' байт';
  if(!warnings.length&&root.MangoGuardZip376?.verifyManifest){
    try{
      const verified=await root.MangoGuardZip376.verifyManifest(zip.entries);
      if(verified)items.unshift('Копия Mango · SHA-256 совпадает с описью для файлов · '+verified);
    }catch{warnings.push('Не удалось подтвердить совпадение файлов с описью Mango.')}
  }
  return {type:ext.toUpperCase(),summary,items,warnings};
}
function selfTest(){
  const rejects=(input,limit)=>{try{parseJSON(input,limit);return false}catch{return true}};
  const tests=[
    ()=>parseJSON('{"a":[1]}').a[0]===1,
    ()=>rejects('{"a":1,"a":2}'),
    ()=>rejects('['.repeat(33)+']'.repeat(33)),
    ()=>rejects('"ё"',3),
    ()=>inspectPdf(new TextEncoder().encode('%PDF-1.7\n%%EOF'),report())==='1.7',
    ()=>{const empty=new Uint8Array(22);empty.set([80,75,5,6]);return inspectZip(empty,report(),true)?.entries.length===0}
  ];
  let ok=true;
  for(const test of tests)try{if(!test())ok=false}catch{ok=false}
  return {ok,checks:tests.length};
}
root.MangoImport380=Object.freeze({parseJSON,readJSON,readText,readCard,readCopy,pdfOptions,preview,selfTest});
root.MangoGuardCore376=Object.freeze({text,scan,parseRules,MAX_BYTES,MAX_RULES_BYTES});
})(globalThis);
