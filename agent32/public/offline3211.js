(function(){
'use strict';
const $=id=>document.getElementById(id);
const examples={
 prices:['Сравнить цены','По одному предложению в строке. Укажите магазин, цену и доставку в рублях через точку с запятой. Для самовывоза укажите 0.','Лавка; 880; 200\nМаркет; 980; 0\nМастерская; 1 210,50; 99'],
 read:['Прочитать HTML или текст','Извлекает основной текст из файла без запуска сценариев. Значения полей форм исключаются.','<article><h1>Мастерская Mango</h1><p>Мы открыты с 10 до 19 часов.</p><p>Есть самовывоз.</p></article>'],
 diff:['Сравнить версии','Сравнивает строки с учётом порядка. Совпадающие начало и конец скрыты.','Доставка за один день\nЦена 980 ₽\nОплата при получении','Доставка за один день\nЦена 920 ₽\nСамовывоз бесплатно\nОплата при получении','Новая версия'],
 citations:['Проверить ссылки','Ищет ссылки HTTP и HTTPS на домен и его поддомены. Упоминания без ссылок не учитываются.','Источник https://shop.example.org/news и https://example.org.other.com/','example.org','Домен сайта'],
 schema:['Карточка товара','Вставьте HTML со встроенной разметкой JSON-LD либо JSON. Показывает цены Product и данные предложений.','<h1>Чай</h1><script type="application/ld+json">{"@type":"Product","name":"Чай","offers":{"price":790,"priceCurrency":"RUB","availability":"https://schema.org/InStock"}}<\/script>'],
 forms:['Проверить форму','По сохранённому HTML находит поля без постоянной подписи и кнопки без текста. Значения полей в отчёт не попадут.','<form><label for="name">Имя</label><input id="name"><input type="email" placeholder="Почта"><button>Записаться</button></form>'],
 speed:['Оценить скорость','Укажите LCP и INP в миллисекундах, CLS без единиц. Оценка одного предоставленного набора замеров.','LCP 2200\nINP 310\nCLS 0,27'],
 locale:['Проверить перевод','Сравнивает наборы чисел и подстановок в исходнике и переводе. Отмечает английские слова для ручной проверки.','Order {id}: 14 items','Заказ {id}: 15 items','Русский перевод'],
 cookies:['Баннер cookie','Ищет в тексте варианты согласия, отказа и настроек. Фактическую работу cookie проверьте отдельно.','Мы используем cookie. Принять все. Настроить выбор.'],
 json:['','', '{"товар":"Чай","цена":790}'],
 links:['','','https://example.org/guide и https://example.org/prices'],
 count:['','','Сегодня открылась новая мастерская.'],
 unique:['','','Кофе\nЧай\nЧай'],
 tasks:['','','- [ ] Прочитать\n- [x] Сохранить'],
 outline:['','','# Введение\n## Примеры'],
 csv:['','','Товар;Количество\nЧай;1\nКофе;2'],
 github:['','','https://github.com/mozilla/readability/blob/main/Readability.js']
};
for(const item of localTools){
 const option=examples[item[0]];
 option[0]=item[1];option[1]='Локальная обработка текста до 60 000 знаков.';
}
const group=document.createElement('optgroup');
group.label='Анализ сайтов';
const format=document.createElement('optgroup');
format.label='Текст и данные';
for(const id of Object.keys(examples)){
 const parent=localTools.some(s=>s[0]===id)?format:group;
 parent.append(new Option(examples[id][0],id));
}
$('tool').append(group,format);
const lines=s=>s.replace(/\r\n?/g,'\n').split('\n');
function fail(text){ throw new Error(text) }
function tree(s){
 // Template contents have an inert owner document. Never insert imported nodes in the live page.
 const temp=document.createElement('template');
 temp.innerHTML=s;
 const doc=temp.content;
 if(doc.querySelectorAll('*').length>30000)fail('Слишком много элементов. Возьмите один раздел.');
 return doc;
}
function textFrom(s){
 if(!/<[a-z][^>]*>/i.test(s))return s.trim();
 const d=tree(s);
 d.querySelectorAll('head,script,style,iframe,object,embed,noscript,template,svg,form,input,select,textarea,button,[contenteditable],[hidden],[aria-hidden=true],[data-private]').forEach(e=>e.remove());
 const root=d.querySelector('article,main,[role=main]')||d;
 root.querySelectorAll('p,br,li,h1,h2,h3,h4,h5,h6,div,section,tr,td,article').forEach(e=>e.after('\n'));
 const content=lines(root.textContent).map(v=>v.trim()).filter(Boolean).join('\n');
 if(!content)fail('В файле нет основного текста.');
 return content;
}
function priceReport(s){
 const entries=[],errors=[];
 const money=c=>(c/100).toLocaleString('ru-RU',{maximumFractionDigits:2})+' ₽';
 function amount(v){
   const clean=v.trim().replace(/\s*(₽|руб\.?|RUB)$/i,'');
   if(!/^(?:\d{1,10}|\d{1,3}(?:[ \u00a0\u202f]\d{3}){1,3})(?:[.,]\d{1,2})?$/.test(clean))return null;
   const parts=clean.replace(/\s/g,'').split(/[,.]/);
   return Number(parts[0])*100+Number(((parts[1]||'')+'00').slice(0,2));
 }
 lines(s).forEach((row,i)=>{
   if(!row.trim())return;
   const p=row.split(/[;\t]/).map(v=>v.trim());
   if(p.length!==3||!p[0]||amount(p[1])===null||amount(p[2])===null){
     errors.push(i+1);return;
   }
   const price=amount(p[1]),shipping=amount(p[2]);
   entries.push({name:p[0],price,shipping,total:price+shipping});
 });
 if(errors.length)fail('Проверьте строки '+errors.slice(0,8).join(', ')+'. Пример — Лавка; 880; 200. Доставка обязательна.');
 if(!entries.length)fail('Нужны цены и стоимость доставки.');
 entries.sort((x,y)=>x.total-y.total);
 const first=entries[0];
 return 'Минимум — '+money(first.total)+'\n'+entries.filter(v=>v.total===first.total).map(v=>v.name).join(', ')+'\n\n'+entries.map(v=>v.name+' — '+money(v.price)+' + '+money(v.shipping)+' = '+money(v.total)).join('\n');
}
function compare(a,b){
 const x=lines(textFrom(a)),y=lines(textFrom(b));
 let start=0,end=0;
 while(start<x.length&&start<y.length&&x[start]===y[start])start++;
 if(start===x.length&&start===y.length)return 'Изменений нет.';
 while(end<Math.min(x.length,y.length)-start&&x[x.length-1-end]===y[y.length-1-end])end++;
 return 'Первая разница в строке '+(start+1)+'\n\nБыло\n'+(x.slice(start,x.length-end).join('\n')||'—')+'\n\nСтало\n'+(y.slice(start,y.length-end).join('\n')||'—');
}
function product(s){
 let records=[];
 if(s.startsWith('<'))records=Array.from(tree(s).querySelectorAll('script[type="application/ld+json" i]'),n=>n.textContent);
 else records=[s];
 const found=[];let invalid=0;
 for(const entry of records){
   let obj;
   try{obj=JSON.parse(entry)}catch(e){invalid++;continue}
   const todo=[obj];
   while(todo.length){
     const item=todo.pop();
     if(!item||typeof item!=='object')continue;
     if([].concat(item['@type']).some(t=>/(?:^|\/)Product$/i.test(t))){
       const offers=[].concat(item.offers||[]);
       const name=typeof item.name==='string'?item.name:'Нет названия';
       found.push(name);
       if(!offers.length)found.push('Не указаны предложения.');
       for(const o of offers){
         if(!o||typeof o!=='object'){found.push('Неверный формат предложения.');continue}
         const price=o.price==null?o.lowPrice:o.price;
         found.push((price==null?'Нет цены':String(price))+' '+String(o.priceCurrency||'без валюты')+' · '+String(o.availability||'нет данных о наличии').split('/').pop());
       }
     }
     for(const value of Object.values(item))if(value&&typeof value==='object')todo.push(value);
   }
 }
 if(invalid)found.push('Блоков с ошибкой JSON — '+invalid);
 return found.join('\n')||'Карточек Product в JSON-LD нет.';
}
function analyse(kind,s,t){
 if(!s)fail('Добавьте материал для проверки.');
 if(examples[kind][4]&&!t)fail('Заполните поле «'+examples[kind][4]+'».');
 if(kind==='prices')return priceReport(s);
 if(kind==='read')return textFrom(s);
 if(kind==='diff')return compare(s,t);
 if(kind==='schema')return product(s);
 if(kind==='citations'){
   let target;
   try{target=new URL(/^https?:\/\//i.test(t)?t:'https://'+t)}catch(e){fail('Проверьте домен.')}
   if(target.username||target.password||!target.hostname.includes('.'))fail('Укажите домен без данных входа.');
   const host=target.hostname.replace(/\.$/,'');
   const urls=new Set();
   for(const raw of s.match(/https?:\/\/[^\s<>"']+/gi)||[]){
     try{
       const u=new URL(raw.replace(/[.,;!?)\]]+$/,''));
       const h=u.hostname.replace(/\.$/,'');
       if(!u.username&&!u.password&&(h===host||h.endsWith('.'+host)))urls.add(u.href);
     }catch(e){}
   }
   return 'Ссылок на '+host+' — '+urls.size+'\n'+Array.from(urls).join('\n');
 }
 if(kind==='forms'){
   const d=tree(s);
   const labels=new Set(Array.from(d.querySelectorAll('label[for]')).filter(l=>l.textContent.trim()).map(l=>l.htmlFor));
   const ids=new Set(Array.from(d.querySelectorAll('[id]')).filter(n=>n.textContent.trim()).map(n=>n.id));
   const named=n=>(n.getAttribute('aria-label')||'').trim()||(n.getAttribute('aria-labelledby')||'').split(/\s+/).some(id=>ids.has(id));
   const fields=Array.from(d.querySelectorAll('input:not([type=hidden]):not([type=submit]):not([type=reset]):not([type=button]):not([type=image]),select,textarea'));
   const missing=fields.map((n,i)=>named(n)||(n.id&&labels.has(n.id))||(n.closest('label')&&n.closest('label').textContent.trim())?0:i+1).filter(Boolean);
   const buttons=Array.from(d.querySelectorAll('button')).filter(b=>!named(b)&&!b.textContent.trim());
   return 'Полей — '+fields.length+'\nБез подписи — '+missing.length+(missing.length?' (номера '+missing.slice(0,40).join(', ')+')':'')+'\nКнопок без текста — '+buttons.length;
 }
 if(kind==='speed'){
   return [['LCP',2500,4000],['INP',200,500],['CLS',.1,.25]].map(m=>{
     const value=new RegExp('\\b'+m[0]+'\\s*[:=]?\\s*(\\d+(?:[.,]\\d+)?)\\s*(мс|ms|с|s)?','i').exec(s);
     if(!value)return m[0]+' — нет замера';
     let v=Number(value[1].replace(',','.'));
     if(value[2]&&/^[сs]$/i.test(value[2]))v*=1000;
     return m[0]+' '+v+(m[0]==='CLS'?'':' мс')+' — '+(v<=m[1]?'хорошо':v<=m[2]?'требует улучшения':'плохо');
   }).join('\n');
 }
 if(kind==='locale'){
   const tokens=v=>(v.match(/\{[^{}\n]{1,50}\}|%[sdi]|\d+(?:[.,]\d+)?/g)||[]).map(s=>s.replace(/(\d),(\d)/,'$1.$2')).sort().join(' · ');
   const a=tokens(s),b=tokens(t);
   return (a===b?'Подстановки и числа совпали.':'Проверьте числа и подстановки.\nОригинал — '+(a||'нет')+'\nПеревод — '+(b||'нет'))+'\nЛатиница — '+(Array.from(new Set(t.match(/[A-Za-z]{3,}/g)||[])).slice(0,30).join(', ')||'нет');
 }
 if(kind==='cookies'){
   return [['Согласие',/принять|согласен|accept/i],['Отказ',/отказ|отклон|только необходим|reject|decline/i],['Настройки',/настро|изменить выбор|manage|preferences/i]].map(x=>x[0]+' — '+(x[1].test(s)?'есть в тексте':'не найдено')).join('\n');
 }
 return run(kind,s);
}
// Results are saved only on request. One atomic, versioned localStorage record.
const storeKey='mango.webagent.offline.reports.v1',limit=1800000;
function notice(s){$('status').textContent=s}
function attempt(fn){
 return async function(){
   try{notice('');await fn()}catch(e){notice(e.message||'Не удалось выполнить операцию.')}
 };
}
function checkRows(input){
 if(!input||input.format!=='mango-reports-v1'||!Array.isArray(input.reports)||input.reports.length>150)fail('Нужна копия «Мои отчёты» в формате JSON.');
 return input.reports.map(r=>{
   if(!r||typeof r.title!=='string'||r.title.length>130||typeof r.text!=='string'||!r.text||r.text.length>1200000||
      !Number.isSafeInteger(r.date)||r.date<0||r.date>8640000000000000)fail('В копии есть повреждённая запись. Импорт отменён.');
   return {title:r.title,text:r.text,date:r.date};
 });
}
function saved(){
 let raw;
 try{raw=localStorage.getItem(storeKey)}catch(e){fail('Хранилище недоступно. Скачайте TXT или HTML.')}
 if(raw===null)return [];
 try{return checkRows(JSON.parse(raw))}catch(e){fail('Сохранённые данные не читаются. Изменения отменены.')}
}
function serialize(reports){return JSON.stringify({format:'mango-reports-v1',reports})}
function commit(reports){
 const next=serialize(checkRows({format:'mango-reports-v1',reports}));
 if(next.length>limit)fail('Достигнут лимит библиотеки. Скачайте отчёт как файл.');
 try{localStorage.setItem(storeKey,next)}catch(e){fail('Недостаточно места. Скачайте отчёт как файл.')}
}
function merge(incoming){
 const rows=saved(),seen=new Set(rows.map(r=>JSON.stringify(r))),added=[];
 for(const row of incoming){
   const key=JSON.stringify(row);
   if(!seen.has(key)){seen.add(key);added.push(row)}
 }
 if(added.length)commit(added.concat(rows));
 return added.length;
}
function saveFile(filename,text,type){
 const blob=new Blob([text],{type:type+';charset=utf-8'});
 if(blob.size>8*1024*1024)fail('Файл превышает 8 МиБ. Попробуйте TXT.');
 if(window.MangoWebFiles&&window.MangoWebFiles.save){
   window.MangoWebFiles.save(filename,text);return;
 }
 const link=document.createElement('a');
 link.href=URL.createObjectURL(blob);link.download=filename;
 document.body.appendChild(link);link.click();link.remove();
 setTimeout(()=>URL.revokeObjectURL(link.href),60000);
}
function exportRow(item,html){
 const raw=item.title+'\n\n'+item.text;
 if(!html)return saveFile('Mango-Report.txt',raw,'text/plain');
 const doc='<!doctype html><html lang="ru"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Mango Web Agent</title><pre style="max-width:760px;white-space:pre-wrap;overflow-wrap:anywhere;font:17px/1.6 system-ui;margin:5vh auto;padding:1em">'+raw.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')+'</pre></html>';
 saveFile('Mango-Report.html',doc,'text/html');
}
function element(tag,text){
 const el=document.createElement(tag);el.textContent=text||'';return el;
}
function library(){
 const area=$('saved');area.textContent='';
 const rows=saved();
 if(!rows.length)area.append(element('p','Сохранённых отчётов пока нет.'));
 for(const row of rows){
   const card=element('section'),actions=element('div'),pre=element('pre',row.text);
   actions.className='actions';pre.hidden=true;
   function button(title,op){const b=element('button',title);b.onclick=attempt(op);actions.append(b);return b}
   const show=button('Открыть',()=>{pre.hidden=!pre.hidden;show.textContent=pre.hidden?'Открыть':'Свернуть'});
   button('TXT',()=>exportRow(row,false));button('HTML',()=>exportRow(row,true));
   button('Удалить',()=>{
     if(!confirm('Удалить этот отчёт из локальной библиотеки?'))return;
     const key=JSON.stringify(row);
     commit(saved().filter(i=>JSON.stringify(i)!==key));library();
   });
   card.append(element('h2',row.title),element('p',new Date(row.date).toLocaleString('ru-RU')),actions,pre);area.append(card);
 }
}
function tab(history){
 $('edit').setAttribute('aria-pressed',String(!history));$('history').setAttribute('aria-pressed',String(history));
 $('workspace').hidden=history;$('library').hidden=!history;
 if(history)library();
}
$('edit').onclick=attempt(()=>tab(false));$('history').onclick=attempt(()=>tab(true));
$('backup').onclick=attempt(()=>{
 const records=saved();
 if(!records.length)fail('Сохраните хотя бы один отчёт.');
 saveFile('Mango-Reports.json',serialize(records),'application/json');
});
function readFile(file,bytes){
 if(!file||file.size>bytes)fail('Файл слишком большой. Лимит — '+bytes/1048576+' МиБ.');
 return new Promise((resolve,reject)=>{
   const reader=new FileReader();
   reader.onload=()=>{
     try{
       const text=new TextDecoder('utf-8',{fatal:true}).decode(reader.result);
       if(text.includes('\0'))throw Error();
       resolve(text);
     }catch(e){reject(Error('Откройте текстовый файл UTF-8.'))}
   };
   reader.onerror=reader.onabort=()=>reject(Error('Не удалось прочитать файл.'));
   reader.readAsArrayBuffer(file);
 });
}
$('restore').onclick=()=>$('load').click();
$('load').onchange=attempt(async()=>{
 const file=$('load').files[0];$('load').value='';
 if(!file)return;
 let content=await readFile(file,8*1048576),rows;
 try{rows=checkRows(JSON.parse(content))}catch(e){fail('Неверная копия отчётов. Ничего не изменено.')}
 if(!confirm('Добавить отчёты из копии ('+rows.length+')? Существующие сохранятся.'))return;
 const count=merge(rows);library();notice('Добавлено отчётов — '+count);
});
let current=null,version=0,pending;
function invalidate(){
 version++;current=null;
 $('report').textContent='';$('report').hidden=true;$('empty').hidden=false;$('exports').hidden=true;$('size').textContent='';notice('');
}
function configure(){
 invalidate();
 const spec=examples[$('tool').value];
 $('intro').textContent=spec[1];$('second').hidden=!spec[4];
 $('second-label').textContent=spec[4]||'';
 $('material').textContent=$('tool').value==='diff'?'Было':'Материал';
 $('other').hidden=$('tool').value==='citations';
 $('extra').rows=$('tool').value==='citations'?1:3;
}
$('tool').onchange=configure;
$('source').oninput=$('extra').oninput=invalidate;
function material(a,b){
 if(($('source').value||$('extra').value)&&!confirm('Заменить введённые материалы?'))return;
 invalidate();$('source').value=a;$('extra').value=b||'';
}
$('demo').onclick=()=>{const spec=examples[$('tool').value];material(spec[2],spec[3])};
$('clear').onclick=()=>material('','');
function pick(id){pending={id,version};$('pick').click()}
$('open').onclick=()=>pick('source');$('other').onclick=()=>pick('extra');
$('pick').onchange=attempt(async()=>{
 const file=$('pick').files[0],request=pending;$('pick').value='';
 if(!file||!request)return;
 const text=await readFile(file,2*1048576);
 if(text.length>500000)fail('Выберите до 500 000 знаков.');
 if(version!==request.version)fail('Материал изменился. Повторите выбор файла.');
 const target=$(request.id);
 if(target.value&&!confirm('Заменить содержимое этого поля файлом?'))return;
 invalidate();target.value=text;
});
$('run').onclick=attempt(()=>{
 invalidate();
 const kind=$('tool').value;
 const text=analyse(kind,$('source').value.trim(),$('extra').value.trim());
 if(!text)fail('Результат пуст.');
 if(text.length>1200000)fail('Слишком большой результат. Разделите материал.');
 current={title:examples[kind][0],text,date:Date.now()};
 $('size').textContent=text.length.toLocaleString('ru-RU')+' зн.';
 $('report').textContent=text;$('report').hidden=false;
 $('empty').hidden=true;$('exports').hidden=false;
 if(innerWidth<731)$('report').parentElement.scrollIntoView({block:'nearest'});
});
$('keep').onclick=attempt(()=>notice(merge([current])?'Сохранено в «Мои отчёты».':'Отчёт уже сохранён.'));
$('txt').onclick=attempt(()=>exportRow(current,false));
$('html').onclick=attempt(()=>exportRow(current,true));
configure();
})();
