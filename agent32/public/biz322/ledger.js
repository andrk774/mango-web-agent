/* Mango Business. Pure calculations over the supplied records. No network or storage. */
(function () {
'use strict';
const Q = 1000000n, PERCENT = 10000n, LIMIT = BigInt(Number.MAX_SAFE_INTEGER);
const clean = v => String(v == null ? '' : v).trim();
const key = v => clean(v).toLowerCase().replace(/ё/g,'е').replace(/[«»"'“”]/g,'').replace(/\s+/g,' ');
const digits = v => clean(v).replace(/\s/g,'');
const kindNames = {invoice:'Счёт',receipt:'Чек',delivery:'Накладная',contract:'Договор',act:'Акт'};
const kinds = Object.keys(kindNames);
const units = {шт:['796','Штука'],кг:['166','Килограмм'],г:['163','Грамм'],л:['112','Литр'],м:['006','Метр'],ч:['356','Час'],упак:['778','Упаковка'],компл:['839','Комплект']};
const unitKey = s => key(s).replace(/\.$/,'');
const pairKey = item => JSON.stringify([key(item.name),unitKey(item.unit)]);
const fmt = (n,places=2) => {
  const s=BigInt(n).toString().padStart(places+1,'0');
  return s.slice(0,-places)+'.'+s.slice(-places);
};
// Optional fields preserve 32.2 and 32.3 snapshots without rewriting revisions.
const currencies=Object.freeze({RUB:'₽',UZS:'сум',USD:'USD',EUR:'EUR'});
const currency=d=>d.currency===undefined?'RUB':d.currency;
const region=d=>d.country||(currency(d)==='UZS'?'UZ':currency(d)==='RUB'?'RU':'OTHER');
const codes=docs=>Object.keys(currencies).filter(c=>docs.some(d=>currency(d)===c));
function money(n,code='RUB') {
  if(!Number.isSafeInteger(n))return '—';
  const [rub,coins]=fmt(Math.abs(n)).split('.');
  return (n<0?'−':'')+rub.replace(/\B(?=(\d{3})+(?!\d))/g,' ')+(coins==='00'?'':','+coins)+' '+(currencies[code]||'');
}
function decimal(raw, places=2, type='rub') {
  let s=clean(raw);
  if(s.length>64)return null;
  if(type==='rub')s=s.replace(/\s*(?:₽|р\.|руб(?:ля|ль|лей|\.)?|RUB)$/i,'').trim();
  if(type==='rate')s=s.replace(/\s*%$/,'');
  if(s.length>48)return null;
  if(/^\d{1,3}(?:\s+\d{3})+(?:[.,]\d+)?$/.test(s))s=digits(s);
  if(/^\d{1,3}(?:\.\d{3})+,\d+$/.test(s))s=s.replace(/\./g,'');
  if(/^\d{1,3}(?:,\d{3})+\.\d+$/.test(s))s=s.replace(/,/g,'');
  if(!/^\d+(?:[.,]\d+)?$/.test(s))return null;
  const [whole,fraction='']=s.split(/[.,]/);
  if(fraction.length>places)return null;
  const value=BigInt(whole+fraction.padEnd(places,'0'));
  return value<=LIMIT?value:null;
}
const round = (n,d) => (n+d/2n)/d;
const value = n => n<=LIMIT ? Number(n) : 0;
const rows = doc => Array.isArray(doc.items)?doc.items:[];
function rowAmounts(item, error) {
  const qty=decimal(item.qty,6,'qty'), price=decimal(item.price);
  let discount=decimal(clean(item.discount)||'0');
  if(!qty)error('Введите положительное количество с точностью до 6 знаков.');
  if(price===null)error('Проверьте цену. Укажите сумму от нуля с точностью до двух знаков.');
  if(discount===null){error('Проверьте скидку. Укажите сумму в валюте документа.');discount=0n}
  const subtotal=round((qty||0n)*(price||0n),Q);
  if(subtotal>LIMIT)error('Сумма позиции слишком велика.');
  if(discount>subtotal){error('Скидка превышает стоимость позиции.');discount=0n}
  return {subtotal,discount,total:subtotal-discount};
}
function line(item) {
  const r=rowAmounts(item||{},()=>{});
  return {subtotal:value(r.subtotal),discount:value(r.discount),total:value(r.total)};
}
// Round each position first and compute VAT once on the discounted invoice.
function calculate(doc,error) {
  let subtotal=0n,discount=0n;
  rows(doc).forEach((item,i)=>{
    const amounts=rowAmounts(item||{},s=>error('Позиция '+(i+1)+'. '+s));
    subtotal+=amounts.subtotal;
    discount+=amounts.discount;
  });
  let rate=decimal(clean(doc.vatRate)||'0',2,'rate');
  if(rate===null||rate>PERCENT){error('Ставка НДС должна быть от 0 до 100 %.');rate=0n}
  const net=subtotal-discount;
  const vat=round(net*rate,doc.vatIncluded?PERCENT+rate:PERCENT);
  const total=net+(doc.vatIncluded?0n:vat);
  const paid=decimal(clean(doc.paid)||'0');
  if(paid===null)error('Проверьте сумму оплаты. Укажите сумму от нуля с точностью до двух знаков.');
  if(paid>total&&doc.kind!=='contract')error('Оплата превышает сумму документа.');
  if(subtotal>LIMIT||total>LIMIT)error('Сумма документа слишком велика.');
  return {subtotal:value(subtotal),discount:value(discount),vat:value(vat),total:value(total),
          paid:value(paid||0n),due:value(paid>total?0n:total-(paid||0n))};
}
function totals(doc){return calculate(doc||{},()=>{})}

function validDate(s) {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||s<'0001-01-01')return false;
  const d=new Date(s+'T00:00:00Z');
  return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===s;
}
function validINN(s) {
  if(!/^\d{10}(?:\d{2})?$/.test(s)||/^(\d)\1+$/.test(s))return false;
  const match=w=>w.reduce((a,b,i)=>a+Number(s[i])*b,0)%11%10===Number(s[w.length]);
  return s.length===10 ? match([2,4,10,3,5,9,4,6,8])
    : match([7,2,4,10,3,5,9,4,6,8])&&match([3,7,2,4,10,3,5,9,4,6,8]);
}
function bankCheck(prefix,account) {
  return [...prefix+account].reduce((n,c,i)=>n+Number(c)*[7,1,3][i%3],0)%10===0;
}
const numberKey = n => key(n).replace(/^(?:№|n[oо]?\.?(?=\s*\d))/,'').replace(/\s+/g,'');
// The comparison uses the stated unit price before line discounts and VAT adjustments.
function priceWarnings(doc,history,warnings) {
  const show=n=>money(n,currency(doc));
  if(doc.direction!=='expense'||doc.kind==='contract'||doc.archived||!validDate(doc.date))return;
  const wanted=new Set(rows(doc).filter(i=>i&&clean(i.name)&&clean(i.unit)).map(pairKey));
  if(!wanted.size)return;
  const previous=new Map();
  for(const d of history){
    if(currency(d)!==currency(doc)||d.kind==='contract'||!validDate(d.date)||d.date>doc.date)continue;
    for(const item of rows(d)){
      if(!item)continue;
      const id=pairKey(item);
      if(!wanted.has(id))continue;
      const old=previous.get(id);
      if(old&&(old.date>d.date||old.date===d.date&&old.updated>=(d.updated||0)))continue;
      const price=decimal(item.price);
      if(price!==null)previous.set(id,{date:d.date,updated:d.updated||0,price});
    }
  }
  rows(doc).forEach((item,i)=>{
    if(!item)return;
    const old=previous.get(pairKey(item)),now=decimal(item.price);
    if(!old||now===null||now===old.price)return;
    warnings.push('Позиция '+(i+1)+'. Цена за '+clean(item.unit)+' '+(now>old.price?'выросла':'снизилась')+
      ' с '+show(Number(old.price))+' до '+show(Number(now))+'. Предыдущая закупка у этого контрагента — '+old.date+'. Сравнение до скидок.');
  });
}
function validate(doc,docs=[]) {
  const errors=[],warnings=[];
  if(!doc||typeof doc!=='object')return {errors:['Документ не заполнен.'],warnings};
  const code=currency(doc);
  if(typeof code!=='string'||!Object.hasOwnProperty.call(currencies,code))errors.push('Проверьте валюту документа. Укажите одну валюту для всех позиций.');
  if(doc.country!==undefined&&!['','RU','UZ','OTHER'].includes(doc.country))errors.push('Укажите страну реквизитов.');
  if(doc.purchaseId!==undefined){
    if(typeof doc.purchaseId!=='string'||(doc.purchaseId&&!/^[a-f0-9]{24}$/.test(doc.purchaseId)))errors.push('Проверьте ссылку на заказ.');
    else if(doc.purchaseId&&(doc.direction!=='expense'||doc.kind==='contract'))errors.push('С заказом связывается только расходный документ на товар.');
    else if(doc.purchaseId&&doc.stock)errors.push('Приёмка по заказу отдельно меняет склад. Уберите отметку учёта на складе.');
  }
  if(code!=='RUB'&&[doc.declaredTotal,doc.paid,...rows(doc).flatMap(i=>[i?.price,i?.discount])]
    .some(v=>/(?:₽|р\.|руб(?:ля|ль|лей|\.)?|RUB)$/i.test(clean(v))))errors.push('Уберите рублёвые обозначения или выберите RUB.');
  const t=calculate(doc,s=>errors.push(s));
  const contract=doc.kind==='contract';
  if(!kinds.includes(doc.kind))errors.push('Выберите вид документа.');
  if(!['expense','income'].includes(doc.direction))errors.push('Выберите доход или расход.');
  if(!clean(doc.supplier))errors.push('Укажите контрагента.');
  if(!clean(doc.number))(doc.kind==='receipt'?warnings:errors).push('Укажите номер документа.');
  if(!validDate(doc.date))errors.push('Проверьте дату документа.');
  if(doc.dueDate&&(!validDate(doc.dueDate)||doc.dueDate<doc.date))errors.push('Проверьте срок оплаты. Он не может быть раньше даты документа.');
  if(!contract&&!rows(doc).length)errors.push('Добавьте хотя бы одну позицию.');
  rows(doc).forEach((item,i)=>{
    const label='Позиция '+(i+1)+'. ';
    if(!item||!clean(item.name))errors.push(label+'Укажите наименование.');
    if(!item||!clean(item.unit))(doc.stock?errors:warnings).push(label+'Укажите единицу измерения.');
    if(item&&decimal(item.price)===0n)warnings.push(label+'Нулевая цена. Проверьте, что товар бесплатный.');
  });
  if(clean(doc.declaredTotal)){
    const declared=decimal(doc.declaredTotal);
    if(declared===null)errors.push('Проверьте итоговую сумму из документа.');
    else if((!contract||rows(doc).length)&&Number(declared)!==t.total)
      errors.push('Итог документа '+money(Number(declared),code)+' расходится с расчётом '+money(t.total,code)+'. Проверьте позиции, скидки и НДС.');
  }
  if(contract&&doc.stock)warnings.push('Договор не влияет на склад и финансовые показатели.');
  const rate=decimal(clean(doc.vatRate)||'0',2,'rate');
  if(region(doc)==='RU'&&rate!==null&&![0n,500n,700n,1000n,1800n,2000n,2200n].includes(rate))warnings.push('Необычная ставка НДС. Сверьте с оригиналом.');
  const inn=digits(doc.inn),kpp=digits(doc.kpp),bik=digits(doc.bik);
  if(region(doc)==='UZ'){
    if(inn&&!/^(?:\d{9}|\d{14})$/.test(inn))errors.push('Для Узбекистана укажите ИНН из 9 цифр или ПИНФЛ из 14.');
    if(bik&&!/^\d{5}$/.test(bik))errors.push('Проверьте МФО банка. Требуется 5 цифр.');
    if(digits(doc.account)&&!/^\d{20}$/.test(digits(doc.account)))errors.push('Р/с должен содержать 20 цифр.');
    warnings.push('Сверьте реквизиты Узбекистана вручную. Проверен только формат ИНН, МФО и расчётного счёта.');
  }else if(region(doc)==='OTHER'){
    warnings.push('Сверьте иностранные реквизиты вручную. Автоматическая проверка не выполняется.');
  }else{
    if(!inn)warnings.push('ИНН не указан. Сверьте контрагента вручную.');
    else if(!validINN(inn))errors.push('Неверный ИНН. Проверьте длину и контрольные цифры.');
    if(kpp&&!/^\d{4}[0-9A-Za-z]{2}\d{3}$/.test(kpp))errors.push('Неверный формат КПП.');
    if(!kpp&&inn.length===10)warnings.push('У организации не указан КПП.');
    const bikOk=/^[012]\d{8}$/.test(bik)&&!/^0+$/.test(bik);
    if(bik&&!bikOk)errors.push('Проверьте БИК российского банка. Требуется 9 цифр.');
    const missing=[];
    if(!bik)missing.push('БИК');
    for(const [field,label,code] of [['account','Р/с',bik.slice(-3)],['corrAccount','К/с','0'+bik.slice(4,6)]]){
      const s=digits(doc[field]);
      if(!s)missing.push(label);
      else if(!/^\d{20}$/.test(s)||/^0+$/.test(s))errors.push(label+' должен содержать 20 цифр.');
      else if(bikOk&&!bankCheck(code,s))errors.push(label+' не проходит проверку по БИК.');
    }
    if(missing.length)warnings.push('Не заполнены банковские реквизиты — '+missing.join(', ')+'.');
  }
  const history=docs.filter(d=>d&&!d.archived&&d!==doc&&!(doc.id&&doc.id===d.id)&&d.direction===doc.direction&&
    (inn&&digits(d.inn)?inn===digits(d.inn):key(doc.supplier)&&key(doc.supplier)===key(d.supplier)));
  priceWarnings(doc,history,warnings);
  const other=history.filter(d=>d.kind===doc.kind);
  const num=numberKey(doc.number);
  if(num&&other.some(d=>num===numberKey(d.number)&&doc.date===d.date))errors.push('Дубликат. Такой номер уже есть у этого контрагента на указанную дату.');
  else if(num&&other.some(d=>num===numberKey(d.number)))warnings.push('У этого контрагента встречается такой же номер с другой датой.');
  else if(!num&&other.some(d=>code===currency(d)&&doc.date===d.date&&t.total===totals(d).total))warnings.push('Возможный повтор документа на ту же сумму за этот день.');
  return {errors,warnings};
}

function sample(){
  return [
    'Учебный счёт на оплату № М-218 от 14.05.2026',
    'Реквизиты вымышлены. Не использовать для платежа.',
    'Поставщик: ООО «Учебная мастерская»',
    'ИНН 9900000017 КПП 000001001',
    'БИК 040000000   Р/с 40702810600000000000   К/с 30101810800000000000',
    'Оплатить до 28.05.2026',
    '| № | Наименование | Кол-во | Ед. | Цена | Скидка | Сумма |',
    '|---|---|---|---|---|---|---|',
    '| 1 | Бумага А4 | 4 | упак | 385,00 | 40,00 | 1 500,00 |',
    '| 2 | Папка для документов | 10 | шт | 45,00 | 0 | 450,00 |',
    '| 3 | Кофе в зёрнах | 1,5 | кг | 900,00 | 0 | 1 350,00 |',
    'Итого: 3 300,00 ₽','В том числе НДС 10%: 300,00 ₽','Оплачено: 800,00 ₽'
  ].join('\n');
}

const dateExpr=/(?:\d{4}-\d{2}-\d{2}|\d{1,2}[./-]\d{1,2}[./-]\d{4}|\d{1,2}\s+[а-яё]+\s+\d{4})/i;
const monthNames=['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
function asDate(text) {
  const found=clean(text).match(dateExpr);
  if(!found)return '';
  if(/^\d{4}-/.test(found[0]))return found[0];
  let [day,month,year]=found[0].toLowerCase().split(/[./\s-]+/);
  if(!/^\d+$/.test(month))month=String(monthNames.indexOf(month)+1);
  return year+'-'+month.padStart(2,'0')+'-'+day.padStart(2,'0');
}
const denomination=/(?:₽|руб(?:ля|ль|лей|\.)?|RUB|UZS|с[уў]м|so[‘’ʻʼ'`]?m|USD|\$|EUR|€)/iu;
const cellMoney=v=>clean(v).replace(/^(?:\$|€|USD|EUR|UZS|RUB)\s*/i,'')
  .replace(new RegExp('(?:р\\.|'+denomination.source+')$','iu'),'').trim();
function detectCurrency(text){
  const found=new Set();
  const tokens=new RegExp('(?:^|[^\\p{L}])('+denomination.source+')(?!\\p{L})','giu');
  for(const match of text.matchAll(tokens)){
    const v=match[1].toUpperCase();
    found.add(/^(?:₽|РУБ|RUB)/.test(v)?'RUB':/^(?:USD|\$)/.test(v)?'USD':/^(?:EUR|€)/.test(v)?'EUR':'UZS');
  }
  return found.size>1?'':found.size?[...found][0]:'RUB';
}
function splitCells(s){
  const sep=s.includes('|')?'|':s.includes('\t')?'\t':s.includes(';')?';':null;
  if(!sep)return [];
  const parts=s.replace(/\\\|/g,'\x01').split(sep).map(v=>clean(v).replace(/\x01/g,'|'));
  if(sep==='|'&&!parts[0])parts.shift();
  if(sep==='|'&&!parts[parts.length-1])parts.pop();
  return parts;
}
function positions(lines){
  const result=[];
  let columns=null;
  for(const s of lines){
    if(result.length>500)break;
    if(!s||/^[-|: \t]+$/.test(s)||/^(?:итого|jami|total|всего|ндс|сумма к|к оплате|оплачено)/i.test(s.replace(/^\|\s*/,'')))continue;
    const cells=splitCells(s);
    if(cells.length>=3){
      const headers=cells.map(key);
      const find=r=>headers.findIndex(c=>r.test(c));
      const name=find(/mahsulot|nomi|наименован|описание|товар|услуг|продукт|материал/);
      const qty=find(/кол[- .]*во|колич|объ[ёе]м|qty|miqdor/);
      const price=find(/цен[ау]|тариф|стоимость за|price|narx/);
      if(name>=0&&qty>=0&&price>=0){
        columns={name,qty,price,unit:find(/^ед(?:\.|иниц| |$)|^unit|birlig/),discount:find(/скидк|chegirma/),percent:headers.some(v=>/скидк.*%/.test(v))};
        continue;
      }
      const offset=/^\d+\.?$/.test(cells[0])?1:0;
      const unitCol=cells[offset+2]&&/^[а-яёa-z]/i.test(cells[offset+2])?offset+2:-1;
      const c=columns||{name:offset,qty:offset+1,unit:unitCol,price:offset+(unitCol<0?2:3),discount:-1};
      const quantity=clean(cells[c.qty]).match(/^([+\-]?\d[\d\s,.]*)\s*([а-яёa-z][а-яёa-z.²³0-9]*)?$/i);
      if(!quantity||!cells[c.name]||cells[c.price]===undefined)continue;
      const item={name:cells[c.name],qty:quantity[1].trim(),unit:cells[c.unit]||quantity[2]||'',price:cellMoney(cells[c.price]),discount:cellMoney(cells[c.discount])||'0'};
      if(c.percent||item.discount.endsWith('%')){
        const pct=decimal(item.discount,2,'rate');
        if(pct!==null&&pct<=PERCENT)item.discount=fmt(round(BigInt(line(item).subtotal)*pct,PERCENT));
        else item.discount+=' %';
      }
      result.push(item);
      continue;
    }
    // Free-form lines require either an explicit multiplication sign or a unit.
    if(s.length>1000)continue;
    const plain=s.replace(/ +/g,' ').replace(/(\d)\s*(?:UZS|с[уў]м|so[‘’ʻʼ'`]?m|USD|\$|EUR|€|RUB)(?=$| +[=])/ig,'$1').replace(/^(?:[-•]\s+|\d+[.)]?\s+)/,'');
    const normalized=plain.replace(/([×хx*]\s*)(?:USD|UZS|EUR|RUB|\$|€)\s*/i,'$1').replace(/([×хx*]\s*)(\d{1,3}(?: \d{3})+)(?=[,.]|$| =)/i,(_,sign,amount)=>sign+amount.replace(/ /g,''));
    const match=normalized.match(/^(.+?)\s+(\d+(?:[.,]\d+)?)\s*(шт\.?|кг|м|ч|л|упак\.?|компл\.?|усл\.?|dona|kg|pcs)?\s*([×хx*])?\s*(\d+(?:[.,]\d{1,2})?)(?:\s*(?:₽|руб\.?))?(?:\s*(?:=|\s)\s*[\d ,.]+(?:₽|руб\.?)?)?$/i);
    if(match&&(match[3]||match[4]))result.push({name:clean(match[1]),qty:match[2],unit:match[3]||'',price:match[5],discount:'0'});
  }
  if(result.length>500)throw Error('Слишком много позиций. Разделите документ на части до 500 строк.');
  return result;
}
function sourceLine(s) {
  // BizConvert escapes every pipe in plain text and MD. Real table cells,
  // however, escape just literal pipes while separators remain unescaped.
  if(s.includes('\\|')&&!/(^|[^\\])\|/.test(s))s=s.replace(/\\([\\|])/g,'$1');
  return s.replace(/^\s*#{1,6}\s+/,'').replace(/\*\*|__|\x60/g,'').trim();
}
function parse(raw) {
  const lines=clean(raw).replace(/\r\n?/g,'\n').replace(/[\u00a0\u202f]/g,' ').split('\n')
    .map(sourceLine).filter(Boolean);
  const text=lines.map(l=>l.replace(/[|\t]/g,' ').replace(/ +/g,' ').trim()).join('\n');
  const code=detectCurrency(text);
  const pick=(re,src=text)=>clean((src.match(re)||[])[1]);
  const heading=text.split('\n').find(s=>/^(?:учебный |кассовый |товарная )?(hisob[- ]?faktura|invoice|сч[её]т|договор|акт |чек|накладная)/i.test(s))||'';
  const title=key(heading);
  const kind=/накладная/.test(title)?'delivery':/договор/.test(title)?'contract':/чек/.test(title)?'receipt':/^(?:учебный )?акт/.test(title)?'act':'invoice';
  const direction=/(?:^|\n)(?:направление\s*[:–-]?\s*)?(?:доход|продажа|исходящий|выставленный)/i.test(text)?'income':'expense';
  const when=pick(/(?:^|\n)(?:срок оплаты|оплатить(?: сч[её]т)?|оплата|действителен)\s*(?::|не позднее)?\s*(?:до|по)?\s*:?\s*([^\n]+)/i);
  const issued=pick(/(?:^|\n)(?:дата|sana|date)(?: документа| сч[её]та| выставления)?\s*:?\s*([^\n]+)/i);
  const who=direction==='income'?/(?:^|\n)(?:покупатель|заказчик|клиент|плательщик|контрагент)\s*(?:\([^)]*\))?\s*:?\s*([^\n]+)/i:
    /(?:^|\n)(?:поставщик|исполнитель|продавец|магазин|контрагент|yetkazib beruvchi|sotuvchi|supplier)\s*(?:\([^)]*\))?\s*:?\s*([^\n]+)/i;
  // A one-word «Получатель» is often a bank grid caption directly above the invoice title.
  const recipient=direction==='expense'?pick(/(?:^|\n)получатель(?:[ \t]*:[ \t]*|[ \t]+)([^\n]+)/i):'';
  const supplier=(pick(who)||recipient).split(/[,;]?\s+(?:ИНН|STIR|МФО|MFO|КПП|БИК|адрес\s*:|тел\.)/i)[0].replace(/[,;]+$/,'');
  const party=text.split(/\n(?=(?:поставщик|исполнитель|покупатель|заказчик|плательщик|клиент|продавец|контрагент)(?=\s|:))/i);
  const target=party.find(s=>who.test(s))||text;
  const section=party.length>1?target+'\n'+(!who.test(party[0])?party[0]:''):text;
  const number=pick(/(?:№|#|номер\s*:?|\bNo?\.?)\s*([^\s,;]+)/i,heading)||pick(/(?:^|\n)номер(?: документа| сч[её]та)?\s*:?\s*([^\s,;]+)/i);
  const amount=prefix=>pick(new RegExp('(?:^|\\n)(?:'+prefix+')\\s*[:=–-]?\\s*(?:USD|UZS|EUR|RUB|\\$|€)?\\s*((?:\\d[\\d .,]*\\d|\\d))','i'));
  const rate=pick(/(?:ндс|qqs)\s*[:(]?\s*(\d+(?:[.,]\d+)?)\s*%/i)||pick(/(\d+(?:[.,]\d+)?)\s*%\s*ндс/i);
  const vatRate=rate||'0';
  const doc={id:'',currency:code,kind,direction,number,date:asDate(heading)||asDate(issued),dueDate:asDate(when),supplier,
    inn:pick(/(?:инн|STIR|JSHSHIR|ПИНФЛ)(?:\s*\/\s*кпп)?\s*[:№]?\s*(\d+)/i,section),
    kpp:pick(/кпп\s*[:№]?\s*(?:\d{10,12}\s*\/\s*)?([0-9a-z]+)/i,section),
    bik:pick(/(?:бик|мфо|MFO)(?: банка)?\s*[:№]?\s*(\d+)/i,section),
    account:pick(/(?:h\s*\/\s*r|р\s*\/\s*с|расч[её]тный сч[её]т|расч\. сч\.)\s*[:№]?\s*(\d+)/i,section)||
      pick(/сч\.?[ \t]*№[ \t]*((?:405|406|407|408)\d{17})(?!\d)/i,section),
    corrAccount:pick(/(?:к\s*\/\s*с|корр?(?:еспондентский)?\.?\s*сч(?:[её]т|\.)?)\s*[:№]?\s*(\d+)/i,section)||
      pick(/сч\.?[ \t]*№[ \t]*(301\d{17})(?!\d)/i,section),
    items:positions(lines),vatRate,vatIncluded:!/(?:ндс сверху|плюс ндс|сверх суммы|дополнительно ндс|сумма без ндс)/i.test(text),
    declaredTotal:amount('всего к оплате|итого к оплате|сумма к оплате|к оплате|всего с ндс|итого с ндс')||amount('итого|всего|сумма документа|jami|total'),
    paid:amount('оплачено|уплачено|получено|внесено|paid|to[‘’ʻʼ\\x27]?langan')||'0',stock:false,notes:/учебный/i.test(heading)?'Учебный документ. Не использовать для платежа.':''};
  if(rate&&doc.declaredTotal&&!/(?:в том числе|в т\.ч\.|включая)\s*ндс/i.test(text)){
    const declared=decimal(doc.declaredTotal);
    if(declared!==null&&totals(doc).total!==Number(declared)&&totals({...doc,vatIncluded:!doc.vatIncluded}).total===Number(declared))
      doc.vatIncluded=!doc.vatIncluded;
  }
  return doc;
}

const dateNow = () => {
  const d=new Date();
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
};
function previousMonth(month){
  const year=Number(month.slice(0,4)),n=Number(month.slice(5,7));
  return String(n===1?year-1:year).padStart(4,'0')+'-'+String(n===1?12:n-1).padStart(2,'0');
}
const ledgerRows=docs=>docs.filter(d=>d&&d.kind!=='contract'&&['income','expense'].includes(d.direction));
const overdue=(d,today)=>validDate(d.dueDate)&&d.dueDate<today;
function groupedStats(docs,todayISO=dateNow()){
  return codes(docs).map(code=>stats(docs,todayISO,code));
}
function stats(docs,todayISO=dateNow(),code){
  const selection=code===undefined?codes(docs):[code];
  if(selection.length>1)throw Error('Выберите валюту для отчёта.');
  code=selection[0]||'RUB';
  docs=docs.filter(d=>currency(d)===code);
  const vendors=new Map(),products=new Map(),stock=new Map(),prices=new Map();
  const month=todayISO.slice(0,7),last=previousMonth(month);
  const s={currency:code,count:0,expense:0,income:0,balance:0,payable:0,receivable:0,overdue:0,overdueCount:0,monthExpense:0,monthIncome:0};
  for(const d of ledgerRows(docs)){
    const t=totals(d),cost=d.direction==='expense',debt=cost?'payable':'receivable';
    s.count++;
    s[d.direction]+=t.total;
    s[debt]+=t.due;
    const period=clean(d.date).slice(0,7);
    if(period===month)s[cost?'monthExpense':'monthIncome']+=t.total;
    if(t.due&&overdue(d,todayISO)){s.overdue+=t.due;s.overdueCount++}
    const who=digits(d.inn)||key(d.supplier);
    const vendor=vendors.get(who)||{name:clean(d.supplier),count:0,expense:0,income:0,payable:0,receivable:0};
    vendor.count++;
    vendor[d.direction]+=t.total;
    vendor[debt]+=t.due;
    vendors.set(who,vendor);
    let cumulative=0n,lastGross=0n;
    for(const item of rows(d)){
      if(!item)continue;
      const id=pairKey(item),unit=clean(item.unit),name=clean(item.name);
      const product=products.get(id)||{name,unit,qty:0n,expense:0,income:0};
      const qty=decimal(item.qty,6,'qty')||0n;
      product.qty+=qty;
      cumulative+=BigInt(line(item).total);
      const net=t.subtotal-t.discount;
      const gross=d.vatIncluded||!net?cumulative:round(cumulative*BigInt(t.total),BigInt(net));
      product[d.direction]+=Number(gross-lastGross);
      lastGross=gross;
      products.set(id,product);
      if(d.stock===true){
        const r=stock.get(id)||{name,unit,qty:0n};
        r.qty+=cost?qty:-qty;
        stock.set(id,r);
      }
      if(cost&&(period===month||period===last)){
        const p=prices.get(id)||{name,unit};
        const k=period===month?'current':'previous';
        if(!p[k]||p[k].date<=d.date)p[k]={date:d.date,price:Number(decimal(item.price)||0n)};
        prices.set(id,p);
      }
    }
  }
  s.balance=s.income-s.expense;
  s.suppliers=[...vendors.values()].sort((a,b)=>b.expense+b.income-a.expense-a.income);
  const quantities=map=>[...map.values()].map(r=>({...r,qty:Number(r.qty)/Number(Q)}));
  s.products=quantities(products).sort((a,b)=>b.expense+b.income-a.expense-a.income);
  s.stock=quantities(stock);
  s.prices=[];
  for(const p of prices.values()){
    if(!p.previous||!p.current||p.previous.price===0)continue;
    const previous=p.previous.price,current=p.current.price;
    const changePct=Math.sign(current-previous)*Number(round(BigInt(Math.abs(current-previous))*10000n,BigInt(previous)))/100;
    s.prices.push({name:p.name,unit:p.unit,current,previous,changePct});
  }
  s.prices.sort((a,b)=>b.changePct-a.changePct);
  return s;
}
const help='Спросите «Кому мы должны?», «Кто должен нам?», «Что просрочено?», «Расходы за прошлый месяц», «Доходы за 2026-05», «У кого покупали?», «Какие товары подорожали за месяц?», «Остатки на складе», «Какие товары купили?», «Баланс» или «НДС». Учитываются суммы документов, а не только платежей. Договоры исключены.';
const displayQty=v=>v.toLocaleString('ru-RU',{maximumFractionDigits:6});
function ask(query,docs,todayISO=dateNow()){
  const q=key(query);
  if(!q||/помощ|что уме|пример|подсказ|как спрос|запрос|справк/.test(q))return help;
  const available=codes(docs);
  if(available.length>1)return available.map(code=>code+'\n'+ask(query,docs.filter(d=>currency(d)===code),todayISO)).join('\n\n');
  const amount=n=>money(n,available[0]);
  let period=(q.match(/\d{4}-(?:0[1-9]|1[012])(?!\d)/)||[])[0]||'';
  const month=todayISO.slice(0,7);
  if(/прошл\S* месяц|предыдущ\S* месяц/.test(q))period=previousMonth(month);
  else if(/за (?:этот |текущ\S* )?месяц|в (?:этом|текущем) месяце/.test(q))period=month;
  const all=ledgerRows(docs),selected=all.filter(d=>(!period||clean(d.date).startsWith(period))&&(!q.includes('сегодня')||d.date===todayISO));
  const when=period?' за '+period:q.includes('сегодня')?' за сегодня':'';
  const list=(header,lines,empty)=>lines.length?[header,...lines.slice(0,40),...(lines.length>40?['Ещё '+(lines.length-40)+' поз.']:[])].join('\n'):empty;
  if(/подорож|рост цен|вырос\S* цен|дешев|цен[аыуе]|динамик.*цен/.test(q)){
    const current=period||month,previous=previousMonth(current);
    const result=stats(all,current+'-01').prices.filter(p=>/подорож|рост цен|вырос/.test(q)?p.current>p.previous:/дешев/.test(q)?p.current<p.previous:true);
    return list('Закупочные цены за единицу до скидок, '+previous+' → '+current,
      result.map(p=>p.name+' ('+p.unit+') — '+amount(p.previous)+' → '+amount(p.current)+' ('+(p.changePct>0?'+':'')+displayQty(p.changePct)+' %)'),
      'Нет подходящих пар закупочных цен за '+previous+' и '+current+'. Сравнивается последняя покупка за каждый месяц.');
  }
  const s=stats(selected,todayISO);
  if(/склад|остат[ок]|в наличии/.test(q)){
    const stock=s.stock.filter(r=>!/отрицател|дефицит/.test(q)||r.qty<0);
    return list((when?'Движение склада'+when:'Остатки по отмеченным документам'),stock.map(r=>r.name+' — '+displayQty(r.qty)+' '+r.unit),
      'Нет подходящих движений. Отметьте документы, которые меняют склад.');
  }
  if(!selected.length)return 'Нет финансовых документов'+when+'. Договоры в расчёт не входят.';
  if(/дол[гж]|просроч|задолж|неоплач|не оплач|дебитор|кредитор|к оплате/.test(q)){
    const ours=/мы должны|кому|кредитор|долги постав|к оплате/.test(q);
    const theirs=/нам долж|долж\S* нам|кто долж|дебитор|долги клиент/.test(q);
    const late=q.includes('просроч');
    const debt=selected.filter(d=>totals(d).due&&(!late||overdue(d,todayISO))&&
      (ours===theirs||d.direction===(ours?'expense':'income'))).sort((a,b)=>clean(a.dueDate||'9999').localeCompare(clean(b.dueDate||'9999')));
    const t=stats(debt,todayISO);
    const title=(late?'Просрочено. ':'')+(ours===theirs?'Мы должны '+amount(t.payable)+', нам должны '+amount(t.receivable)
      :ours?'Мы должны '+amount(t.payable):'Нам должны '+amount(t.receivable))+'.';
    return list(title,debt.map(d=>(d.direction==='expense'?'К оплате':'К получению')+' · '+d.supplier+' № '+d.number+' — '+amount(totals(d).due)+
      (d.dueDate?' до '+d.dueDate:'')+(overdue(d,todayISO)?' · просрочено':'')),'Таких долгов'+when+' нет.');
  }
  if(/поставщик|контрагент|у кого|клиент|покупател/.test(q)){
    const group=s.suppliers.filter(v=>q.includes('поставщик')||q.includes('у кого')?v.expense>0:/клиент|покупател/.test(q)?v.income>0:true);
    return list('Контрагенты'+when,group.map(v=>v.name+' — расходы '+amount(v.expense)+', доходы '+amount(v.income)+', документов '+v.count),'Нет подходящих контрагентов.');
  }
  if(/товар|позиц|номенклат|что куп|что прод/.test(q)){
    const group=s.products.filter(v=>/куп|закуп/.test(q)?v.expense>0:/прод/.test(q)?v.income>0:true);
    return list('Товары и услуги'+when,group.map(v=>v.name+' ('+v.unit+') — закупки '+amount(v.expense)+', продажи '+amount(v.income)), 'Нет позиций.');
  }
  if(/ндс/.test(q)){
    const tax=dir=>amount(selected.filter(d=>d.direction===dir).reduce((a,d)=>a+totals(d).vat,0));
    return 'НДС по расходам'+when+' — '+tax('expense')+'. По доходам — '+tax('income')+'.';
  }
  if(/расход|потрат|затрат|доход|выруч|прибыл|баланс|итог|сводк|заработ|закуп|продаж/.test(q))
    return 'Доходы'+when+' — '+amount(s.income)+'. Расходы — '+amount(s.expense)+'. Разница — '+amount(s.balance)+'. Документов — '+s.count+'.';
  return help;
}

function csv(docs) {
  function cell(value) {
    let s=clean(value).replace(/[\x00-\x1f\x7f]/g,' ');
    // Spreadsheet formula prefixes can follow invisible or bidirectional characters.
    if(/^[\s\u200b-\u200f\u202a-\u202e\u2060-\u206f]*[=+@\-＝＋－＠]/.test(s)||/^(?:0\d+|\d{15,})$/.test(s))s="'"+s;
    return '"'+s.replace(/"/g,'""')+'"';
  }
  const data=[['Документ','Направление','Номер','Дата','Срок оплаты','Контрагент','ИНН','КПП','БИК','Р/с','К/с','До скидок','Скидка','НДС','Итого','Оплачено','Долг','Склад','Позиции','Примечание','Валюта','Страна реквизитов','Код заказа']];
  for(const d of docs){
    const t=totals(d);
    const amounts=d.kind==='contract'?Array(6).fill(''):[t.subtotal,t.discount,t.vat,t.total,t.paid,t.due].map(v=>fmt(v).replace('.',','));
    data.push([kindNames[d.kind],d.direction==='income'?'Доход':'Расход',d.number,d.date,d.dueDate,d.supplier,d.inn,d.kpp,d.bik,d.account,d.corrAccount,
      ...amounts,d.stock===true&&d.kind!=='contract'?'Да':'Нет',rows(d).map(i=>i.name+' × '+i.qty+' '+i.unit).join(' / '),d.notes,currency(d),region(d),d.purchaseId]);
  }
  return '\uFEFF'+data.map(row=>row.map(cell).join(';')).join('\r\n')+'\r\n';
}

function commerceML(doc){
  if(doc.kind!=='invoice')throw Error('CommerceML доступен для счёта.');
  const {errors}=validate(doc);
  if(errors.length)throw Error(errors.join(' '));
  const t=totals(doc),cost=doc.direction==='expense';
  const esc=s=>clean(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g,'')
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
  const el=(name,v)=>'<'+name+'>'+esc(v)+'</'+name+'>';
  const optional=(name,v)=>clean(v)?el(name,v):'';
  const extra=(name,v)=>clean(v)?'<ЗначениеРеквизита>'+el('Наименование',name)+el('Значение',v)+'</ЗначениеРеквизита>':'';
  const rate=decimal(clean(doc.vatRate)||'0',2,'rate');
  const tax=v=>rate?'<Налоги><Налог>'+el('Наименование','НДС')+el('УчтеноВСумме','true')+
    el('Сумма',fmt(v))+el('Ставка',fmt(rate))+'</Налог></Налоги>':'';
  const partyId=digits(doc.inn)||key(doc.supplier);
  const id=clean(doc.id)||[partyId,doc.direction,doc.date,doc.number].join('-');
  let partial=0n,distributed=0n;
  const items=rows(doc).map(i=>{
    const l=line(i);
    partial+=BigInt(l.total);
    const base=BigInt(t.subtotal-t.discount);
    const through=base?round(partial*BigInt(t.vat),base):0n;
    const share=through-distributed;
    distributed=through;
    const amount=BigInt(l.total)+(doc.vatIncluded?0n:share);
    const code=unitKey(i.unit), unit=Object.prototype.hasOwnProperty.call(units,code)?units[code]:null;
    const attr=unit?' Код="'+unit[0]+'" НаименованиеПолное="'+unit[1]+'"':'';
    const discount=l.discount?'<Скидки><Скидка>'+el('Наименование','Скидка')+el('Сумма',fmt(l.discount))+el('УчтеноВСумме','true')+'</Скидка></Скидки>':'';
    return '<Товар>'+el('Ид','mango-'+[key(i.name),unitKey(i.unit)].map(v=>v.length+'-'+v).join('-'))+el('Наименование',i.name)+
      '<БазоваяЕдиница'+attr+'>'+esc(i.unit)+'</БазоваяЕдиница>'+el('ЦенаЗаЕдиницу',fmt(decimal(i.price)))+
      el('Количество',fmt(decimal(i.qty,6,'qty'),6))+el('Сумма',fmt(amount))+discount+tax(share)+'</Товар>';
  }).join('\n');
  const account=region(doc)==='RU'&&clean(doc.account)?'<РасчетныеСчета><РасчетныйСчет>'+el('НомерСчета',digits(doc.account))+
    (doc.bik?'<Банк>'+el('БИК',digits(doc.bik))+optional('СчетКорреспондентский',digits(doc.corrAccount))+'</Банк>':'')+'</РасчетныйСчет></РасчетныеСчета>':'';
  return '<?xml version="1.0" encoding="UTF-8"?>\n<КоммерческаяИнформация xmlns="urn:1C.ru:commerceml_2" ВерсияСхемы="2.05" ДатаФормирования="'+new Date().toISOString()+'">\n'+
    '<Документ>'+el('Ид',id)+el('Номер',doc.number)+el('Дата',doc.date)+el('ХозОперация','Счет на оплату')+el('Роль',cost?'Покупатель':'Продавец')+
    el('Валюта',currency(doc))+(currency(doc)==='RUB'?el('Курс','1'):'')+el('Сумма',fmt(t.total))+'\n<Контрагенты><Контрагент>'+el('Ид',partyId)+el('Наименование',doc.supplier)+
    el('Роль',cost?'Продавец':'Покупатель')+el('ПолноеНаименование',doc.supplier)+optional('ИНН',digits(doc.inn))+optional('КПП',digits(doc.kpp))+
    account+'</Контрагент></Контрагенты>\n'+optional('Комментарий',doc.notes)+tax(t.vat)+'<Товары>\n'+items+'\n</Товары>\n<ЗначенияРеквизитов>'+
    extra('Заказ Mango',doc.purchaseId)+
    (region(doc)!=='RU'?extra('Страна реквизитов',region(doc))+extra('Код банка',doc.bik)+extra('Расчётный счёт',doc.account)+extra('Корр. счёт',doc.corrAccount):'')+
    extra('Срок оплаты',doc.dueDate)+extra('Оплачено',fmt(t.paid))+extra('Сумма включает НДС',doc.vatIncluded?'Да':'Нет')+
    '</ЗначенияРеквизитов></Документ>\n</КоммерческаяИнформация>';
}
window.BizLedger=Object.freeze({parse,validate,totals,line,stats,ask,commerceML,csv,sample,money,currency,currencies,codes,groupedStats,region});
})();
