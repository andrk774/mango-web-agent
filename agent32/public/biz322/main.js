(function(){
'use strict';
const S=BizStore,L=BizLedger,E=BizExport,$=s=>document.querySelector(s),money=L.money;
const labels={RUB:'RUB · рубль',UZS:'UZS · сум',USD:'USD · доллар США',EUR:'EUR · евро'};
let reportCurrency='';
const escapeMap={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>escapeMap[c]);
const icons={
 tools:'M3 4h7v6H3zM14 4h7v6h-7zM3 14h7v6H3zM14 17h7M17.5 13.5v7',
 home:'M3 3h7v9H3zM14 3h7v5h-7zM3 16h7v5H3zM14 12h7v9h-7z',
 docs:'M5 3h14v18l-3.5-2-3.5 2-3.5-2L5 21zM9 8h6M9 12h6',
 files:'M2 7V4h7l3 3h10v13H2zM2 10h20',
 stats:'M3 20h18M5 16v-4M12 16V4M19 16V8',
 sync:'M3 7h17l-4-4M21 17H4l4 4',
 upload:'M12 16V3M6 9l6-6 6 6M3 15v6h18v-6',
 plus:'M12 4v16M4 12h16',
 camera:'M2 7h5l2-3h6l2 3h5v13H2zM16 13a4 4 0 1 0-8 0 4 4 0 1 0 8 0',
 wallet:'M20 9V6H3v14h17v-4M3 6l13-4v4M21 10h-6v5h6z',
 income:'M18 6 6 18M6 7v11h11',expense:'M6 18 18 6M7 6h11v11',
 time:'M21 12a9 9 0 1 0-18 0 9 9 0 1 0 18 0M12 7v5l3 2',remove:'M6 6l12 12M6 18 18 6'
};
const icon=k=>`<svg aria-hidden="true" width="20" height="20" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[k]}"/></svg>`;
const glyph=(k,c='')=>`<span class="glyph ${c}">${icon(k)}</span>`;
const button=(action,label,cls='',k='',id='')=>`<button type="button" data-do="${action}" data-id="${esc(id)}" class="${cls}">${k?icon(k):''}${esc(label)}</button>`;
const badge=(s,c='')=>`<span class="badge ${c}">${esc(s)}</span>`;
const opts=(obj,value)=>Object.entries(obj).map(([k,label])=>`<option value="${esc(k)}" ${k===value?'selected':''}>${esc(label)}</option>`).join('');
const empty=(title,desc,k='docs',action='')=>`<div class="empty">${glyph(k)}<h3>${title}</h3><p>${desc}</p>${action}</div>`;
function today(){const d=new Date();return new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)}
const date=d=>d?d.split('-').reverse().join('.'):'Без срока';
const live=group=>S.data[group].filter(r=>!r.archived);
const docs=()=>live('docs');
const lookup=(group,id)=>S.data[group].find(r=>r.id===id);
const nav={home:'Обзор',docs:'Учёт',files:'Файлы',stats:'Аналитика',sync:'Обмен',tools:'Ещё'};
let view='home',draft,opened,dirty=false,busy=false,timer,conversion=[],engine='builtin',sourcePreview='',cancel=false;
function toast(message){
  clearTimeout(timer);$('#toast').textContent=message;$('#toast').hidden=false;
  timer=setTimeout(()=>$('#toast').hidden=true,3400);
}
function error(ex){
  $('#alerts').textContent=String(ex.message||ex);$('#alerts').hidden=false;
  $('#alerts').scrollIntoView({block:'center'});
}
function leave(){
  if(busy||Suite323.busy){toast('Дождитесь завершения операции.');return false}
  return !dirty||confirm('Закрыть без сохранения изменений?');
}
window.MangoBusinessDirty=()=>dirty||busy||Suite323.busy;
function layout(tab,title,html,actions){
  Suite323.cleanup();view=tab;dirty=false;$('#alerts').hidden=true;
  $('#nav').innerHTML=Object.entries(nav).map(([k,v])=>button(k,v,'',k)).join('');
  $('#nav [data-do="'+tab+'"]').setAttribute('aria-current','page');
  $('#today').textContent='Mango Business   ·   '+new Date().toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:'numeric'});
  $('#title').textContent=title;
  $('#actions').innerHTML=actions??(button('upload','Загрузить','','upload')+button('new','Документ','primary','plus'));
  $('#page').innerHTML=html;window.scrollTo(0,0);
}
function reportScope(all){
  const codes=L.codes(all);
  if(!codes.includes(reportCurrency))reportCurrency=codes[0]||'RUB';
  const choices=Object.fromEntries(codes.map(c=>[c,labels[c]]));
  const selector=codes.length<2?'':`<section class="split"><label>Валюта отчёта<select id="reportCurrency">${opts(choices,reportCurrency)}</select></label><small>Итоги, долги и операции показаны в одной валюте. Пересчёта по курсу нет.</small></section>`;
  return {selector,items:all.filter(d=>L.currency(d)===reportCurrency)};
}
function metrics(s){
  const money=n=>L.money(n,s.currency);
  const card=(k,title,v,hint)=>`<section class="metric ${k==='wallet'?'lead':''}"><div class="split"><h3>${title}</h3>${glyph(k,k==='expense'?'amber':'')}</div><b>${money(v)}</b><span class="hint">${hint}</span></section>`;
  return `<div class="metrics">${card('wallet','Баланс по документам',s.balance,'Всего документов в расчёте · '+s.count)}${card('income','Доходы',s.income,'Ждём оплату · '+money(s.receivable))}${card('expense','Расходы',s.expense,'К оплате · '+money(s.payable))}</div>`;
}
function drop(){
  return `<div class="drop"><svg class="illus" aria-hidden="true" viewBox="0 0 120 120"><g transform="rotate(14 67 58)"><rect x="41" y="12" width="67" height="85" rx="8" fill="#a2d5ba"/></g><g transform="rotate(-9 57 54)"><rect x="16" y="15" width="66" height="86" rx="8" fill="white" stroke="#639a86" stroke-width="2"/><path d="M29 33h21M29 54h39M29 65h31M29 76h22" stroke="#157558" stroke-width="4" stroke-linecap="round"/><circle cx="66" cy="33" r="6" fill="#ffb24a"/></g><circle cx="85" cy="85" r="24" fill="#ffbf59"/><path d="m74 85 8 8 14-17" fill="none" stroke="#413413" stroke-width="4" stroke-linecap="round"/></svg>
  <h2>Разобрать документ</h2><p>${S.native?'Выберите файл или снимите счёт.':'Перетащите сюда файлы или папку.'}<br>Сначала проверьте текст, затем добавьте данные в учёт.</p>
  <div class="row">${button('upload','Файлы','primary','upload')}${button('camera','Фото','','camera')}${S.native?'':button('folder','Папка','','files')}</div>
  ${BizConvert.languagePicker?.()||''}
  ${S.addon?`<label>Конвертер<select id="engine">${opts({builtin:'Встроенный · документы и сканы',ms:'Microsoft MarkItDown · документы'},engine)}</select></label>`:''}
  </div>`;
}
function entries(list,reminder=false){
  return list.map(d=>{
    const t=L.totals(d),late=d.dueDate&&d.dueDate<today(),contract=d.kind==='contract',inward=d.direction==='income';
    return `<div class="entry">${glyph(reminder?'time':d.direction,inward?'':'amber')}<div class="grow">${button('openDoc',d.supplier,'link','',d.id)}<small>${esc(E.kinds[d.kind])} ${esc(d.number)} · ${date(d.date)}</small></div>
    <div class="right"><strong>${contract?'Договор':(reminder?'':inward?'+ ':'− ')+money(reminder?t.due:t.total,L.currency(d))}</strong><small>${d.archived?button('restoreDoc','Вернуть','text','',d.id):contract?'Вне учёта':!t.due?badge('Оплачено'):badge((inward?'Получить':'Оплатить')+(d.dueDate?' до '+date(d.dueDate):''),late?'red':'amber')}</small></div></div>`;
  }).join('');
}
function reminders(all){
  const unpaid=all.filter(d=>d.kind!=='contract'&&L.totals(d).due>0).sort((a,b)=>(a.dueDate||'~').localeCompare(b.dueDate||'~'));
  const late=unpaid.filter(d=>d.dueDate&&d.dueDate<today()).length;
  return `<section><div class="split"><h2>Ближайшие платежи</h2>${badge(late?'Просрочено · '+late:'Ожидают · '+unpaid.length,late?'red':'')}</div>
  ${unpaid.length?'<div class="list">'+entries(unpaid.slice(0,5),true)+'</div>'+button('debt','Все неоплаченные →','text'):empty('Нет открытых платежей','Укажите срок в документе, и здесь появится напоминание.','time')}</section>`;
}
function home(){
  const {items:all,selector}=reportScope(docs());
  layout('home','Обзор',Suite323.shortcuts()+selector+metrics(L.stats(all,today()))+
    `<div class="grid"><div class="stack">${drop()}<section><div class="split"><h2>Последние документы</h2>${button('docs','Весь реестр →','text')}</div>
    ${all.length?'<div class="list">'+entries(all.slice(0,5))+'</div>':empty('Здесь будет ваш реестр','Попробуйте разбор учебного счёта на три позиции. Сохранение только после проверки.','docs',button('sample','Открыть пример'))}</section></div>
    <div class="stack">${reminders(all)}<section><div class="split"><h2>База знаний</h2>${badge('Файлов · '+live('files').length)}</div><p>Сохраните текст из PDF и таблиц, расшифровку записи или заметку в формате Markdown.</p><div class="row">${button('files','Открыть библиотеку','','files')}</div></section></div></div>`);
}
function listing(group,filter='all'){
  const register=group==='docs';
  layout(group,register?'Реестр документов':'Библиотека',(!register?drop()+
    `<details><summary>Форматы и ограничения</summary><p>PDF, DOCX, XLSX, PPTX, EPUB, HTML, CSV, TSV, JSON, XML, ZIP, текст, Markdown, PNG и JPEG. OCR читает русский, английский и узбекский на латинице и кириллице. Whisper Tiny обрабатывает WAV и MP3 до 20 МиБ и 3 минут. Точность зависит от оригинала. Сохраняется извлечённый текст, оригинал остаётся на устройстве.</p><p>До 25 МиБ на документ, 80 страниц PDF, до 8 страниц со сканами. Для Windows доступно дополнение Microsoft MarkItDown, включая XLS.</p></details>`:'')+
    `<section><div class="split"><h2>${register?'Документы':'Тексты и заметки'}</h2>${button(register?'sample':'note',register?'Учебный счёт':'Новая заметка','text','plus')}</div>
    <div class="row"><input type="search" id="search" class="grow" placeholder="${register?'Номер, товар, ИНН, контрагент':'Поиск по названию и тексту'}" aria-label="Поиск">
    <select id="filter" aria-label="Фильтр">${opts({all:'Все активные',...register?{debt:'Не оплачено',late:'Просрочено',income:'Доходы',expense:'Расходы',...E.kinds}:{},archive:'Архив'},filter)}</select>
    ${register?`<select id="docCurrency" aria-label="Валюта реестра">${opts({'':'Все валюты',...labels},'')}</select>`:''}</div>
    <div class="list" id="results"></div></section>`);
  $('#search').oninput=$('#filter').onchange=refresh;
  if(register)$('#docCurrency').onchange=refresh;
  refresh();
}
function refresh(){
  const q=$('#search').value.trim().toLowerCase(),f=$('#filter').value,register=view==='docs';
  const filtered=S.data[view].filter(d=>{
    if(register&&$('#docCurrency').value&&$('#docCurrency').value!==L.currency(d))return false;
    if(d.archived!==(f==='archive'))return false;
    if(q&&!(register?[...S.textFields.map(k=>d[k]),...d.items.map(i=>i.name)].join(' '):d.name+' '+d.markdown).toLowerCase().includes(q))return false;
    if(f==='late'||f==='debt')return d.kind!=='contract'&&L.totals(d).due>0&&(f==='debt'||d.dueDate&&d.dueDate<today());
    return f==='all'||f==='archive'||f===d.direction||f===d.kind;
  });
  $('#results').innerHTML=(!filtered.length?empty('Нет записей',q?'Измените поиск или фильтр.':'В этой категории пока пусто.',view):
    register?entries(filtered):filtered.map(r=>`<div class="entry">${glyph('files')}<div class="grow">${button('openFile',r.name,'link','',r.id)}<small>${esc(r.markdown.slice(0,98))}…</small></div>
    ${r.archived?button('restoreFile','Вернуть','text','',r.id):button('recognize','В учёт','','',r.id)}</div>`).join(''));
}

const blank=()=>({name:'',qty:'1',unit:'шт',price:'',discount:'0'});
const asPrice=n=>Math.floor(n/100)+'.'+String(n%100).padStart(2,'0');
function newDocument(orderId){
  const d={...L.parse(''),date:today()};
  if(!orderId)return review(d);
  const order=Suite323.data('ops').orders?.find(o=>o.id===orderId);
  if(!order)throw Error('Заказ недоступен. Откройте список заново.');
  const bid=order.offers[order.pick],{total,units}=MangoOps.cost(order.qty,bid);
  // Preserve exact minor units. A non-divisible amount must be verified, never rounded automatically.
  const divisible=total%units===0;
  const item={...blank(),name:order.name,qty:String(units),price:divisible?asPrice(total/units):''};
  const notice=divisible?'Цена за штуку включает доставку.':'Цена за штуку требует больше двух знаков. Введите данные из счёта вручную.';
  review({...d,purchaseId:order.id,currency:order.currency,supplier:bid.vendor,
    items:[item],declaredTotal:asPrice(total)},'Заказ '+order.ref+'. Сумма с доставкой '+money(total,order.currency)+'. '+notice);
  $('#currencyInfo').insertAdjacentHTML('afterend','<p class="note">'+esc(notice)+' Сверьте количество, НДС и сумму по оригиналу.</p>');
}
function review(d,raw=''){
  draft={country:'',...d,currency:L.currency(d),source:d.source||'',items:d.items.map(i=>({...i}))};
  sourcePreview=raw;
  if(!draft.items.length&&draft.kind!=='contract')draft.items.push(blank());
  editor();
}
function field(k,title,data=draft,type='text',extra=''){
  const value=data[k]??'';
  return `<label>${esc(title)}<input name="${k}" maxlength="512" type="${type}" value="${esc(value)}" ${extra}></label>`;
}
const check=(k,t)=>`<label class="check"><input type="checkbox" name="${k}" ${draft[k]?'checked':''}>${t}</label>`;
const option=(k,t,obj)=>`<label>${t}<select name="${k}">${opts(obj,draft[k])}</select></label>`;
function line(i,n){
  return `<div class="line">${field('name','Позиция '+(n+1),i,'text','list="goods"')}${field('qty','Кол-во',i)}${field('unit','Ед.',i)}${field('price','Цена',i)}${field('discount','Скидка',i)}<button data-do="remove" title="Убрать позицию" aria-label="Убрать позицию ${n+1}" type="button" class="danger" data-id="${n}">${icon('remove')}</button></div>`;
}
function downloadBar(d){
  return `<div class="row">${['pdf','xlsx','csv','md',...d.kind==='invoice'?['xml']:[]].map(t=>button('single',t==='xml'?'1С · XML':t.toUpperCase(),'','',t)).join('')}</div>`;
}
function editor(){
  const d=draft,source=lookup('files',d.source);
  const raw=sourcePreview||(source&&d.sourceRev&&d.sourceRev!==source.rev?
    'После создания карточки исходный текст менялся. Сверьте данные с оригинальным файлом.':source?.markdown)||'';
  const unique=values=>Array.from(new Set(values)).slice(0,1000).map(v=>`<option value="${esc(v)}"></option>`).join('');
  layout('docs',d.archived?'Архив':d.id?'Карточка документа':'Проверка документа',
    (raw?`<section><h2>Сверьте данные с оригиналом</h2><p>Проверьте реквизиты, даты, ставки и суммы. Ошибки распознавания можно исправить ниже.</p><details><summary>Извлечённый текст</summary><pre>${esc(raw)}</pre></details></section>`:'')+
    `<form class="stack" id="bill" autocomplete="off"><section><h2>Реквизиты</h2><div class="fields">
    ${option('kind','Вид документа',E.kinds)}${option('direction','Операция',{expense:'Расход',income:'Доход'})}
    ${option('currency','Валюта',{'':'Выберите валюту',...labels})}
    ${option('country','Проверка реквизитов',{'':'По валюте',RU:'Россия',UZ:'Узбекистан',OTHER:'Другая страна'})}
    ${field('number','Номер')+field('date','Дата',d,'date')+field('dueDate','Срок оплаты',d,'date')}
    ${field('supplier','Контрагент',d,'text','list="parties"')+field('inn','ИНН / ПИНФЛ')+field('kpp','КПП')+field('bik','БИК / МФО')+field('account','Расчётный счёт')+field('corrAccount','Корр. счёт')}
    </div><datalist id="parties">${unique(docs().map(r=>r.supplier))}</datalist><datalist id="goods">${unique(docs().flatMap(r=>r.items.map(i=>i.name)))}</datalist>
    <div class="row">${button('fillParty','Подставить реквизиты по названию','text')}</div></section>
    ${window.MangoOps?.billPanel?.(d)||''}
    <section><div class="split"><h2>Товары и услуги</h2>${button('addLine','Позиция','','plus')}</div>
    <p id="currencyInfo"></p><p>Скидка указывается на всю строку. Для договора без позиций удалите пустую строку.</p>
    <div id="lines">${d.items.map(line).join('')}</div>
    <div class="fields">${field('vatRate','НДС, %')+field('declaredTotal','Итого по оригиналу')+field('paid','Уже оплачено')}</div>
    <div class="row">${check('vatIncluded','НДС в цене')}${check('stock','Учитывать на складе')}${button('paid','Оплачено полностью','text')}</div>
    <p>Покупка увеличивает остаток, продажа уменьшает. Договор не меняет баланс и склад.</p>
    <div class="summary" id="totals"></div>
    <label class="space">Примечание<textarea maxlength="20000" name="notes" rows="2">${esc(d.notes)}</textarea></label></section>
    <section><h2>Проверка</h2><div id="validation" class="space" aria-live="polite"></div>
    <div class="row">${button('saveDoc',d.id?'Сохранить изменения':'Подтвердить и записать','primary')}${button('docs','Отмена')}${d.id?button('archiveDoc','В архив','danger','',d.id):''}</div></section></form>
    ${d.id?'<section><h2>Экспорт сохранённой версии</h2>'+downloadBar(d)+'</section>':''}`,button('docs','К реестру'));
  $('#bill').onsubmit=e=>e.preventDefault();
  $('#bill').oninput=()=>{dirty=true;calc()};
  if(d.archived){
    document.querySelectorAll('#bill input,#bill textarea,#bill select,#bill button').forEach(el=>el.disabled=true);
    $('#actions').insertAdjacentHTML('beforeend',button('restoreDoc','Вернуть','primary','',d.id));
  }
  calc();
}
function calc(){
  const form=$('#bill');
  for(const k of S.textFields)if(k!=='source')draft[k]=form.elements.namedItem(k).value.trim();
  draft.currency=form.elements.namedItem('currency').value;
  draft.country=form.elements.namedItem('country').value;
  const purchase=form.elements.namedItem('purchaseId');
  if(purchase)draft.purchaseId=purchase.value;
  const stock=form.elements.namedItem('stock');
  stock.disabled=!!draft.purchaseId||!!draft.archived;
  if(draft.purchaseId)stock.checked=false;
  $('#currencyInfo').textContent=draft.currency?'Все суммы в '+draft.currency+'. Изменение валюты не пересчитывает цены.':'Проверьте все суммы и выберите одну валюту.';
  for(const k of ['vatIncluded','stock'])draft[k]=form.elements.namedItem(k).checked;
  draft.items=Array.from(form.querySelectorAll('.line'),row=>Object.fromEntries(S.itemFields.map(k=>[k,row.querySelector('[name="'+k+'"]').value.trim()])));
  const t=L.totals(draft),validation=L.validate(draft,docs());
  $('#totals').innerHTML=Object.entries({subtotal:'До скидок',discount:'Скидки',vat:'НДС',total:'Итого',due:'Остаток'}).map(([k,label])=>`<div><small>${label}</small><b>${money(t[k],draft.currency)}</b></div>`).join('');
  const {errors,warnings}=validation;
  const problem=window.MangoOps?.validateBill?.(draft);
  if(problem)errors.push(problem);
  $('#validation').innerHTML=(errors.length?'<div class="note bad">'+esc(errors.slice(0,10).join('\n'))+'</div>':badge('Ошибок расчёта не найдено'))+
    (warnings.length?'<div class="note space">'+esc(warnings.slice(0,8).join('\n'))+'</div>':'');
  return validation;
}
function fileView(row){
  opened=row;
  const others=live('files').filter(r=>r.id!==row.id);
  layout('files',row.archived?'Архив':row.id?'Текст документа':'Новая заметка',
    `<section><label>Название<input id="filename" maxlength="512" value="${esc(row.name)}"></label>
    <div class="split space"><h2>Markdown</h2>${badge('Только на устройстве')}</div>
    <textarea id="markdown" rows="14" maxlength="2000000" class="mono" aria-label="Markdown" spellcheck="false">${esc(row.markdown)}</textarea>
    <div class="row">${row.archived?button('restoreFile','Вернуть','primary','',row.id)+button('clearText','Удалить текст навсегда','danger','',row.id):button('saveFile','Сохранить','primary')+button('toBill','Разобрать для учёта')+(row.id?button('archiveFile','В архив','danger','',row.id):'')}</div>
    <div class="row">${button('md','MD · Obsidian')+button('txt','TXT')}${button('preview','Предпросмотр')}</div><div id="preview" hidden></div></section>
    ${others.length?`<section><h2>Сравнить тексты</h2><p>Показываем добавленные и удалённые строки с учётом повторов. Перестановки не учитываются.</p>
    <div class="row"><select class="grow" id="other" aria-label="Второй документ">${opts(Object.fromEntries(others.map(r=>[r.id,r.name+' · '+new Date(r.updated).toLocaleString('ru-RU')])),'')}</select>${button('compare','Сравнить')}</div><pre id="diff" hidden></pre></section>`:''}`,button('files','К библиотеке'));
  for(const k of ['#filename','#markdown']){
    $(k).readOnly=!!row.archived;$(k).oninput=()=>{dirty=true;$('#preview').hidden=true;if($('#diff'))$('#diff').hidden=true};
  }
}
function compare(){
  const from=lookup('files',$('#other').value).markdown,to=$('#markdown').value;
  const counts=new Map();
  for(const [s,n] of [[from,-1],[to,1]])for(const l of s.split(/\r?\n/))if(l.trim())counts.set(l,(counts.get(l)||0)+n);
  const deltas=[];
  for(const [l,n] of counts)if(n)deltas.push((n>0?'+ ':'− ')+(Math.abs(n)>1?Math.abs(n)+' × ':'')+l);
  $('#diff').textContent=deltas.join('\n')||'Состав строк совпадает.';$('#diff').hidden=false;
}
function preview(){
  const area=$('#preview');area.hidden=!area.hidden;
  if(area.hidden)return;
  // Render a safe Markdown subset. Links, HTML and pictures stay inert.
  const lines=$('#markdown').value.split(/\r?\n/);
  area.innerHTML=lines.slice(0,4000).map(s=>{
    const h=s.match(/^(#{1,6})\s+(.+)/);
    return h?'<h3 class="space">'+esc(h[2])+'</h3>':'<p>'+esc(s).replace(/^[-*] /,'• ').replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>')+'</p>';
  }).join('')+(lines.length>4000?'<p>Предпросмотр ограничен 4000 строками.</p>':'');
}
async function saveFile(){
  const name=$('#filename').value.trim(),markdown=$('#markdown').value;
  if(!name||!markdown.trim())throw Error('Введите название и текст.');
  opened=await S.save('files',{...opened,name,markdown});dirty=false;
  return opened;
}
function stats(){
  const {items:all,selector}=reportScope(docs()),s=L.stats(all,today());
  const money=n=>L.money(n,reportCurrency);
  const table=(title,heads,rows,hint='')=>`<section><h2>${title}</h2>${hint?'<p>'+hint+'</p>':''}${rows.length?`<div class="flow"><table><thead><tr>${heads.map(x=>'<th>'+x+'</th>').join('')}</tr></thead><tbody>${rows.map(r=>'<tr>'+r.map(c=>'<td>'+esc(c)+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`:'<p>Пока нет данных для этого отчёта.</p>'}</section>`;
  const suggest=['Баланс','Кому мы должны?','Что просрочено?','Остатки на складе','Какие товары подорожали за месяц?'];
  layout('stats','Аналитика',selector+metrics(s)+
    `<section><div class="split"><h2>Спросить по реестру</h2>${badge('Локальный расчёт')}</div><p>Помощник понимает вопросы о суммах, долгах, ценах и складе.</p>
    <div class="row"><input class="grow" id="question" aria-label="Вопрос" placeholder="Сколько мы потратили за месяц?" maxlength="400">${button('ask','Спросить','primary')}</div>
    <div class="row">${suggest.map(q=>button('ask',q,'text','',q)).join('')}</div><div class="chat" id="answer" hidden aria-live="polite"></div></section>
    <section><h2>Выгрузить реестр</h2><p>Все активные записи во всех валютах. Для 1С откройте отдельный счёт и выберите XML.</p><div class="row">${['xlsx','csv','pdf'].map(t=>button('export',t==='xlsx'?'Excel · XLSX':t.toUpperCase(),'','',t)).join('')}</div></section>`+
    table('Контрагенты',['Название','Документов','Доходы','Расходы','Мы должны','Нам должны'],s.suppliers.map(r=>[r.name,r.count,...[r.income,r.expense,r.payable,r.receivable].map(money)]))+
    table('Товары и услуги',['Название','Оборот, ед.','Доходы','Расходы'],s.products.map(r=>[r.name,r.qty+' '+r.unit,money(r.income),money(r.expense)]),'Суммы после скидок с учётом НДС.')+
    table('Изменения закупочных цен',['Товар','Прошлый месяц','Этот месяц','Изменение'],s.prices.map(r=>[r.name+' · '+r.unit,money(r.previous),money(r.current),r.changePct+'%']),'Последние цены до скидки за два соседних месяца.')+
    table('Остатки на складе',['Позиция','Количество'],s.stock.map(r=>[r.name,r.qty+' '+r.unit]),'Учитываются только документы с отметкой склада.')+reminders(all));
  $('#question').onkeydown=e=>{if(e.key==='Enter')$('#page [data-do=ask]').click()};
}
function exchange(){
  layout('sync','Обмен и копии',`<section><div class="split"><h2>Документы и библиотека</h2>${badge((new Blob([JSON.stringify(S.data)]).size/1048576).toFixed(2)+' из 12 МиБ')}</div>
  <p>Данные в новых валютах и связи с заказами переносите только между версиями 32.4 и новее. Для возврата к старой версии сохраните отдельную копию прежнего профиля.</p>
  <p>Документов с архивом · ${S.data.docs.length}. Текстов · ${S.data.files.length}. Перед обновлением сохраните копию отдельно от приложения.</p>
  <div class="row">${button('backup','Сохранить JSON','primary')}${button('restore','Открыть копию')}</div></section>
  <section><h2>С телефона на ПК и обратно</h2><ol><li>Сохраните копии обеих баз.</li><li>Перенесите нужный JSON по USB на другое устройство.</li><li>Нажмите «Открыть копию». Проверьте список изменений и подтвердите объединение.</li></ol>
  <p>Переносятся карточки, тексты и отметки архива. Исходные файлы остаются на устройстве. Более старые версии пропускаются. При независимых правках Mango сохраняет местную запись и показывает конфликт. Сверьте такие документы вручную.</p>
  <div class="note space">Копия содержит открытый текст, в том числе банковские реквизиты. Храните её в защищённом месте и передавайте только между своими устройствами.</div><div id="changes"></div></section>`+Suite323.backupPanel(),'');
}
async function restore(file){
  if(!file)return;
  if(file.size>12*1048576)throw Error('Копия больше 12 МиБ.');
  let parsed;
  try{parsed=JSON.parse(await file.text())}catch{throw Error('Не удалось прочитать копию JSON. Изменения отменены.')}
  const plan=S.mergePlan(parsed),s=plan.stats;
  const report=`Новых записей · ${s.added}\nОбновлений · ${s.updated}\nПропущено · ${s.skipped}\nКонфликтов · ${s.conflicts.length}`;
  if(s.added+s.updated&&confirm(report+'\nОбъединить данные? Изменения могут включать перенос в архив.')){
    await plan.apply();exchange();toast('Копия применена.');
  }else if(s.added+s.updated) return toast('Импорт отменён.');
  $('#changes').innerHTML='<pre class="space">'+esc(report+'\n'+s.conflicts.join('\n'))+'</pre>';
}

async function convert(file,progress){
  const ext=file.name.toLowerCase().split('.').pop();
  if(['mp3','wav'].includes(ext)){
    const markdown=await BizSpeech.transcribe(file,progress);
    return {markdown,warnings:['Whisper Tiny · сверьте расшифровку с записью.']};
  }
  let fallback='';
  if(S.addon&&(engine==='ms'||ext==='xls')&&['pdf','docx','xlsx','xls','pptx','html','htm','epub'].includes(ext)){
    progress('Microsoft MarkItDown · обработка на компьютере…');
    try{
      const {markdown}=await S.request('/convert/'+ext,{method:'POST',body:file,headers:{'Content-Type':'application/octet-stream'}});
      if(markdown.trim())return {markdown,warnings:['Microsoft MarkItDown']};
    }catch(ex){if(ext==='xls')throw ex}
    fallback='Microsoft MarkItDown не извлёк текст. Использован встроенный конвертер.';
  }
  const result=await BizConvert.convert(file,progress);
  return {...result,warnings:[fallback,...result.warnings].filter(Boolean)};
}
async function batch(files){
  if(!files.length||!leave())return;
  if(files.length>100)throw Error('Выберите до 100 файлов за раз.');
  layout('files','Обработка файлов',`<section><h2 id="job">Читаем файлы…</h2><progress class="progress" max="${files.length}" value="0"></progress><p id="status"></p><div class="row">${button('cancel','Остановить после файла')}</div></section><section id="batch"></section>`,'');
  busy=true;cancel=false;conversion=[];
  let size=0;
  try{
    for(const file of files){
      if(cancel)break;
      const name=file.webkitRelativePath||file.name;
      $('#job').textContent=(conversion.length+1)+' / '+files.length+'   ·   '+name;
      try{
        const {markdown,warnings}=await convert(file,msg=>$('#status').textContent=msg);
        if(!markdown.trim())throw Error('Не удалось извлечь текст.');
        if(markdown.length>2000000||name.length>512)throw Error('Слишком длинное имя или текст.');
        size+=new Blob([markdown]).size;
        if(size>12*1048576){cancel=true;throw Error('Свыше 12 МиБ текста. Обработайте файлы по частям.')}
        conversion.push({name,markdown,warnings});
      }catch(ex){conversion.push({name,error:ex.message||String(ex)})}
      $('.progress').value=conversion.length;
      $('#batch').textContent='Обработано файлов · '+conversion.length;
    }
    const successful=conversion.filter(r=>r.markdown).length;
    $('#job').textContent=(cancel?'Остановлено. ':'')+'Получено текстов · '+successful+' из '+files.length;
    $('#status').textContent='Проверьте результат. Для учёта откройте текст и подтвердите данные в карточке.';
    $('[data-do=cancel]').hidden=true;
    $('#batch').innerHTML=`<div class="split"><h2>Результаты</h2>${successful?button('addBatch','Сохранить в библиотеку','primary'):''}</div>`+
      conversion.map((r,i)=>`<div class="entry"><div class="grow"><strong>${esc(r.name)}</strong><small>${esc(r.error||r.warnings.join(' · '))}</small>${r.markdown?'<details><summary>Предпросмотр Markdown</summary><pre>'+esc(r.markdown.slice(0,12000))+'</pre></details>':''}</div>
      ${r.markdown?button('converted','Открыть','','',i):badge('Пропущен','red')}</div>`).join('')+
      '<div class="row">'+button('files','К библиотеке')+button('upload','Ещё файлы')+'</div>';
    dirty=!!successful;
  }finally{busy=false}
}
async function dropped(data){
  const items=Array.from(data.items||[]),roots=items.map(i=>i.webkitGetAsEntry?.()).filter(Boolean);
  if(!roots.length)return batch([...data.files]);
  const files=[];
  async function read(entry,depth){
    if(depth>12||files.length>=100)throw Error('Выберите до 100 файлов, не глубже 12 подпапок.');
    if(entry.isFile)files.push(await new Promise((ok,fail)=>entry.file(ok,fail)));
    else if(entry.isDirectory){
      const reader=entry.createReader();
      for(;;){
        const next=await new Promise((ok,fail)=>reader.readEntries(ok,fail));
        if(!next.length)break;
        for(const child of next)await read(child,depth+1);
      }
    }
  }
  for(const root of roots)await read(root,0);
  return batch(files);
}
async function act(a,id){
  if(a==='cancel'){cancel=true;toast('Остановка после текущего файла.');return}
  if(busy||Suite323.busy)return toast('Дождитесь завершения операции.');
  if(['upload','camera','folder','restore'].includes(a))return $('#'+a).click();
  if(a==='tools')return Suite323.open(id||'hub');
  if(Object.hasOwnProperty.call(nav,a)){
    if(leave())({home,docs:()=>listing('docs'),files:()=>listing('files'),stats,sync:exchange})[a]();
    return;
  }
  switch(a){
    case 'debt':return listing('docs','debt');
    case 'sample':if(leave())review(L.parse(L.sample()),L.sample());return;
    case 'new':if(leave())newDocument(id);return;
    case 'openDoc':return review(lookup('docs',id));
    case 'openFile':return fileView(lookup('files',id));
    case 'note':return fileView({name:'',markdown:''});
    case 'archiveFile':case 'archiveDoc':case 'restoreFile':case 'restoreDoc':{
      const group=a.endsWith('Doc')?'docs':'files',archived=a.startsWith('archive');
      if(!leave()||!confirm(archived?'Перенести сохранённую запись в архив? Она исчезнет из отчётов.':'Вернуть запись из архива?'))return;
      await S.save(group,{...lookup(group,id),archived});listing(group);toast(archived?'Перенесено в архив.':'Запись восстановлена.');return;
    }
    case 'addLine':case 'remove':
      calc();
      if(a==='remove')draft.items.splice(Number(id),1);
      else if(draft.items.length<500)draft.items.push(blank());
      else throw Error('До 500 позиций в одном документе.');
      $('#lines').innerHTML=draft.items.map(line).join('');dirty=true;calc();
      if(a==='addLine')$('#lines .line:last-child input').focus();
      return;
    case 'fillParty':{
      calc();
      const known=docs().filter(d=>d.supplier.toLowerCase()===draft.supplier.toLowerCase()&&d.id!==draft.id&&L.region(d)===L.region(draft)&&L.currency(d)===draft.currency);
      if(!known.length)throw Error('Проверьте название контрагента, страну и валюту в реестре.');
      if(new Set(known.map(d=>d.inn)).size>1)throw Error('По этому названию несколько ИНН. Сверьте реквизиты вручную.');
      if(confirm('Заменить реквизиты из последней сохранённой записи? Перед оплатой сверьте их с оригиналом.')){
        for(const k of ['inn','kpp','account','corrAccount','bik'])$('#bill').elements.namedItem(k).value=known[0][k];
        dirty=true;calc();
      }
      return;
    }
    case 'paid':calc();$('#bill [name=paid]').value=asPrice(L.totals(draft).total);dirty=true;calc();return;
    case 'saveDoc':{
      const {errors,warnings}=calc();
      if(errors.length)return $('#validation').scrollIntoView({block:'center'});
      if(!confirm([draft.supplier,draft.kind==='contract'?'Договор вне расчётов':money(L.totals(draft).total,draft.currency),...warnings.slice(0,5),'Сохранить в реестр?'].join('\n')))return;
      busy=true;
      try{await S.save('docs',draft);reportCurrency=draft.currency;listing('docs');toast('Документ сохранён.')}finally{busy=false}
      return;
    }
    case 'export':return E.report(id,docs());
    case 'single':
      if(dirty)throw Error('Сначала сохраните изменения в карточке.');
      return E.report(id,[lookup('docs',draft.id)],true);
    case 'ask':{
      const q=id||$('#question').value.trim();if(!q)return $('#question').focus();
      $('#question').value=q;$('#answer').hidden=false;$('#answer').textContent=L.ask(q,reportScope(docs()).items,today());return;
    }
    case 'saveFile':await saveFile();fileView(opened);toast('Сохранено в библиотеке.');return;
    case 'md':case 'txt':return E.save(($('#filename').value.trim()||'Mango').replace(/\.[^./\\]+$/,'')+'.'+a,$('#markdown').value);
    case 'preview':return preview();
    case 'compare':return compare();
    case 'clearText':{
      const r=lookup('files',id);
      if(!r?.archived)return;
      if(!confirm('Безвозвратно удалить этот текст из архива на этом устройстве? Проверьте, что сохранили резервную копию.'))return;
      await S.purgeText(r);listing('files','archive');toast('Архивный текст удалён с устройства.');return;
    }
    case 'toBill':
      if(dirty||!opened.id){
        if(!confirm('Сохранить текст в библиотеке перед разбором?'))return;
        await saveFile();
      }
      id=opened.id;
      // Continue with the exact saved text.
    case 'recognize':{
      const source=lookup('files',id);
      if(source.markdown.length>300000)throw Error('Для разбора выделите нужные страницы в отдельную заметку до 300 000 символов.');
      return review({...L.parse(source.markdown),source:id,sourceRev:source.rev});
    }
    case 'backup':return E.save('Mango-Business-'+today()+'.json',S.backup());
    case 'addBatch':{
      const n=await S.addFiles(conversion.filter(r=>r.markdown));
      conversion=[];listing('files');toast('Сохранено новых текстов · '+n);return;
    }
    case 'converted':{
      const r=conversion[Number(id)];
      if(conversion.filter(x=>x.markdown).length>1&&!confirm('Открыть только этот текст? Чтобы сохранить все, отмените и нажмите «Сохранить в библиотеку».'))return;
      fileView({name:r.name,markdown:r.markdown});conversion=[];dirty=true;return;
    }
  }
}
document.addEventListener('click',async e=>{
  const el=e.target.closest('button[data-do]');if(!el||el.disabled)return;
  $('#alerts').hidden=true;
  try{el.disabled=true;await act(el.dataset.do,el.dataset.id)}catch(ex){error(ex)}finally{el.disabled=false}
});
document.addEventListener('change',async e=>{
  const t=e.target;
  if(t.id==='reportCurrency'){reportCurrency=t.value;return view==='stats'?stats():home()}
  if(t.id==='engine'){engine=t.value;return}
  if(t.type!=='file'||!['upload','camera','folder','restore'].includes(t.id))return;
  const files=[...t.files];t.value='';
  try{if(t.id==='restore')await restore(files[0]);else await batch(files)}catch(ex){error(ex)}
});
document.addEventListener('dragover',e=>{e.preventDefault();$('.drop')?.classList.add('active')});
document.addEventListener('dragleave',()=>$('.drop')?.classList.remove('active'));
document.addEventListener('drop',e=>{
  e.preventDefault();$('.drop')?.classList.remove('active');
  if(S.data&&!busy&&view!=='tools')dropped(e.dataTransfer).catch(error);
});
window.addEventListener('beforeunload',e=>{if(dirty||busy||Suite323.busy){e.preventDefault();e.returnValue=''}});
Suite323.bind({layout,leave,toast,error,dirty:value=>{dirty=!!value},exchange});
S.open().then(async()=>{
  await Suite323.init();
  $('#device').textContent=S.native?'База на телефоне':S.addon?'ПК · MarkItDown подключён':'База на компьютере';
  home();
}).catch(ex=>{$('#page').textContent='Сохранение заблокировано. Откройте раздел заново после проверки базы.';error(ex)});
})();
