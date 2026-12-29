// Mango Защита 37.7. Purely local checks. Never opens links or runs/extracts file content.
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
    try{obj=JSON.parse(data)}catch{fail('Не удалось прочитать JSON базы.')}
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
const macroExt=/^(docm|xlsm|pptm|xlam|xltm|dotm|potm|ppsm)$/;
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
  if(macroExt.test(ext)||base==='vbaproject.bin')r.add('warn','Возможны макросы Office. Открывайте документ с отключёнными макросами.');
  return ext;
}
function inspectZip(bytes,r){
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
  const decoder=new TextDecoder();
  for(let i=0;i<count;i++){
    if(pos+46>end||u32(pos)!==0x02014b50)return invalid();
    const n=u16(pos+28), next=pos+46+n+u16(pos+30)+u16(pos+32);
    const packed=u32(pos+20), size=u32(pos+24), local=u32(pos+42);
    if(!n||n>4096||next>end||local+30>pos||u32(local)!==0x04034b50||
      u16(local+26)!==n||u16(local+6)!==u16(pos+8)||u16(local+8)!==u16(pos+10)||
      local+30+n+u16(local+28)+packed>u32(end+16))return invalid();
    const path=bytes.subarray(pos+46,pos+46+n);
    if(path.some((b,j)=>b!==bytes[local+30+j]))return invalid();
    const name=decoder.decode(path).replace(/\\/g,'/');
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
  r.add('info','Правила Mango проверили заголовки, пути и размеры ZIP. Результат сканирования ClamAV указан отдельно.');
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
    inspectZip(bytes,r);
    return;
  }
  if(has(82,97,114,33,26,7)||has(55,122,188,175,39,28)||has(31,139,8)){
    r.add('unknown','Вложенные файлы этого архива не проверены.');
    return;
  }
  if(has(208,207,17,224,161,177,26,225)){
    r.add('warn','Файл OLE может содержать макросы или встроенные объекты.');
    return;
  }
  const sample=bytes.subarray(0,MAX_TEXT);
  const encoding=has(255,254)?'utf-16le':has(254,255)?'utf-16be':'utf-8';
  if(!pdf&&encoding==='utf-8'&&sample.includes(0))return;
  const value=new TextDecoder(encoding).decode(sample);
  if(pdf){
    if(/\/(?:JS|JavaScript|OpenAction|Launch|EmbeddedFile)\b/i.test(value))
      r.add('warn','В PDF найдены признаки автоматических действий или вложений.');
    return;
  }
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
  else inspectBytes(bytes,ext,r,rules);
  return {...r.result(),hash};
}
root.MangoGuardCore376=Object.freeze({text,scan,parseRules,MAX_BYTES,MAX_RULES_BYTES});
})(globalThis);
