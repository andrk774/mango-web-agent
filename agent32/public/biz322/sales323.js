/* Mango Авитолог. The listing journal, price samples and CRM are local to this profile. */
(function(){
'use strict';
const tabs={ads:'Объявления',market:'Цены',deals:'Сделки',report:'Отчёты'};
const stages={lead:'Запрос',talk:'Переговоры',booked:'Бронь',won:'Продано',lost:'Отказ'};
const statuses={draft:'Черновик',listed:'Размещено',archive:'Архив'};
const amounts=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2});
const fractions=new Intl.NumberFormat('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2});
const money=v=>(v%100?fractions:amounts).format(v/100)+' ₽';
const asInput=v=>String(Math.floor(v/100))+(v%100?','+String(v%100).padStart(2,'0'):'');
const pct=(v,base)=>base?amounts.format(100*v/base)+' %':'—';
const uid=()=>Array.from(crypto.getRandomValues(new Uint8Array(12)),n=>n.toString(16).padStart(2,'0')).join('');
const own=(obj,k)=>Object.prototype.hasOwnProperty.call(obj,k);
const norm=s=>s.normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/[\s.,!?()«»"'_\\\/:–—-]+/g,' ').trim();
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const today=()=>{const d=new Date();return new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)};
const validDate=v=>typeof v==='string'&&/^[1-9]\d{3}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().startsWith(v);
const date=v=>v.split('-').reverse().join('.');
const MAX=100000000000,MAX_ROWS=3000;
const numeric=v=>Number.isSafeInteger(v)&&v>=0&&v<=MAX;
const ensure=(v,msg='Некорректная копия раздела «Авитолог».')=>{if(!v)throw Error(msg)};
function rubles(raw,label='Цена',required=false){
  let s=String(raw??'').trim().replace(/\s*(?:₽|руб\.?|RUB)$/i,'').trim();
  if(/^\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?:[.,]\d{1,2})?$/.test(s))s=s.replace(/\s/g,'');
  if(!required&&!s)return 0;
  const parts=/^(\d{1,10})(?:[.,](\d{1,2}))?$/.exec(s);
  const k=parts&&Number(parts[1])*100+Number((parts[2]||'').padEnd(2,'0'));
  ensure(numeric(k)&&(!required||k>0),label+' — укажите '+(required?'положительную сумму':'сумму от нуля')+' до 1 млрд ₽ с точностью до копеек.');
  return k;
}
function validate(data){
  ensure(data&&typeof data==='object'&&!Array.isArray(data));
  if(!Object.keys(data).length)return true;
  ensure(Object.keys(data).length===2&&Array.isArray(data.ads)&&Array.isArray(data.deals));
  const ids=new Set(),ads=new Set();
  function row(r){
    ensure(r&&typeof r.id==='string'&&/^[0-9a-f]{24}$/.test(r.id)&&!ids.has(r.id));ids.add(r.id);
  }
  function text(s,n,required=false){ensure(typeof s==='string'&&s.length<=n&&(!required||s.trim().length>0))}
  for(const list of [data.ads,data.deals])ensure(list.length<=MAX_ROWS,'До 3 000 объявлений и 3 000 сделок в базе.');
  for(const ad of data.ads){
    row(ad);ads.add(ad.id);text(ad.title,140,true);text(ad.city,90);text(ad.category,90);
    text(ad.condition,120);text(ad.delivery,240);text(ad.details,1800);text(ad.description,5000);
    ensure(typeof ad.status==='string'&&own(statuses,ad.status)&&numeric(ad.price)&&ad.price>0&&numeric(ad.cost)&&numeric(ad.spend));
    ensure(Number.isSafeInteger(ad.views)&&ad.views>=0&&ad.views<=99999999);
    ensure(Array.isArray(ad.quotes)&&ad.quotes.length<=500,'На объявление доступно до 500 сравнений цен.');
    for(const q of ad.quotes){row(q);text(q.source,180,true);ensure(validDate(q.day)&&numeric(q.price)&&q.price>0)}
  }
  for(const d of data.deals){
    row(d);text(d.buyer,100,true);text(d.contact,160);text(d.note,1800);
    ensure(ads.has(d.ad)&&typeof d.stage==='string'&&own(stages,d.stage)&&validDate(d.day)&&(d.next===''||validDate(d.next)));
    ensure(numeric(d.price)&&d.price>0&&numeric(d.cost)&&numeric(d.fee));
  }
  return true;
}
function duplicates(ads){
  const title=new Map(),description=new Map(),repeats=new Set();
  for(const a of ads){
    if(a.status==='archive')continue;
    const label=norm(a.title),body=norm(a.description);
    for(const [table,key] of [[title,label],[description,body.length>=45?body:'']]){
      if(!key)continue;
      if(table.has(key)){repeats.add(table.get(key));repeats.add(a.id)}else table.set(key,a.id);
    }
  }
  return repeats;
}
function stats(data){
  const rows=new Map(data.ads.map(a=>[a.id,{title:a.title,views:a.views,spend:a.spend,count:0,sold:0,revenue:0,cost:0,profit:-a.spend}]));
  for(const d of data.deals){
    const r=rows.get(d.ad);r.count++;
    // Prices and costs are captured per deal, not taken from the current advert.
    if(d.stage==='won'){r.sold++;r.revenue+=d.price;r.cost+=d.cost+d.fee;r.profit+=d.price-d.cost-d.fee}
  }
  const total={title:'Все объявления',views:0,spend:0,count:0,sold:0,revenue:0,cost:0,profit:0};
  for(const r of rows.values())for(const k of ['views','spend','count','sold','revenue','cost','profit'])total[k]+=r[k];
  return {total,rows:[...rows.values()].sort((a,b)=>b.profit-a.profit)};
}
function prices(quotes){
  const n=quotes.length;
  if(!n)return null;
  const p=quotes.map(q=>q.price).sort((a,b)=>a-b);
  return {min:p[0],max:p[n-1],median:Math.round((p[Math.floor((n-1)/2)]+p[Math.floor(n/2)])/2)};
}
function csv(rows){
  const cell=value=>{
    let v=String(value);
    if(typeof value==='string'&&/^[\s\u0000-\u001f]*[=+@-]/.test(v))v="'"+v;
    if(typeof value==='number')v=v.replace('.',',');
    return '"'+v.replace(/"/g,'""')+'"';
  };
  return '\ufeff'+rows.map(row=>row.map(cell).join(';')).join('\r\n');
}
// Each observation has a seller or a distinct label, a price in roubles and an optional date.
function parseQuotes(input,existing,day=today()){
  const lines=input.replace(/^\ufeff/,'').split(/\r\n?|\n/).filter(s=>s.trim());
  ensure(lines.length&&lines.length<=501,'Укажите от 1 до 500 предложений.');
  const sep=lines[0].includes('\t')?'\t':lines[0].includes(';')?';':',';
  const fresh=[],known=new Set(existing.map(q=>JSON.stringify([norm(q.source),q.price,q.day])));
  let skipped=0;
  lines.forEach((line,index)=>{
    const msg='Строка '+(index+1)+'. Нужны источник, цена и при желании дата ГГГГ-ММ-ДД.';
    let fields=[],quoted=false,closed=false,part='';
    for(let i=0;i<line.length;i++){
      const c=line[i];
      if(c==='"'){
        if(quoted&&line[i+1]==='"'){part+='"';i++}
        else if(quoted){quoted=false;closed=true}
        else {ensure(!closed&&!part.trim(),msg);quoted=true}
      }else if(!quoted&&c===sep){fields.push(part.trim());part='';closed=false}
      else {ensure(!closed||!c.trim(),msg);part+=c}
    }
    fields.push(part.trim());
    ensure(!quoted&&fields.length>=2&&fields.length<=3,msg);
    const [source,price,on]=fields;
    if(!index&&/^(источник|конкурент|продавец|название|source|seller)$/i.test(source)&&/^(цена(?:,? ₽)?|price)$/i.test(price))return;
    const q={source,price:rubles(price,'Строка '+(index+1),true),day:on||day};
    ensure(norm(source)&&source.length<=180&&validDate(q.day),msg);
    const key=JSON.stringify([norm(source),q.price,q.day]);
    if(known.has(key))skipped++;
    else{fresh.push(q);known.add(key)}
  });
  ensure(fresh.length||skipped,'В таблице только заголовки.');
  ensure(existing.length+fresh.length<=500,'Для одного объявления доступно 500 предложений.');
  return {fresh,skipped};
}
const btn=(action,label,style='',id='')=>`<button type="button" data-sale="${action}" data-key="${esc(id)}" class="${style}">${esc(label)}</button>`;
const badge=(title,style='')=>`<span class="badge ${style}">${esc(title)}</span>`;
const options=(items,selected)=>Object.entries(items).map(([k,v])=>`<option value="${esc(k)}" ${k===selected?'selected':''}>${esc(v)}</option>`).join('');
const field=(name,label,value='',max=90,type='text',wide=false)=>`<label class="${wide?'wide':''}">${esc(label)}<input name="${name}" value="${esc(value)}" maxlength="${max}" type="${type==='decimal'?'text':type}" ${type==='decimal'?'inputmode="decimal"':''}></label>`;
const amount=(name,label,value)=>field(name,label,value===undefined?'':asInput(value),20,'decimal');
const area=(name,label,value,max,rows)=>`<label class="space">${esc(label)}<textarea rows="${rows}" maxlength="${max}" name="${name}">${esc(value)}</textarea></label>`;
const select=(name,label,items,value)=>`<label>${esc(label)}<select name="${name}">${options(items,value)}</select></label>`;
const glyph=`<svg width="26" height="26" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="1.8"><path d="M3 4h12l6 7-10 10-8-8Z"/><circle cx="9" cy="10" r="2"/></svg>`;
const empty=(label,desc,actions='')=>`<div class="empty"><span class="glyph">${glyph}</span><h3>${label}</h3><p>${desc}</p><div class="row">${actions}</div></div>`;
const summary=(values)=>`<div class="summary">${values.map(([label,val])=>`<div><small>${label}</small><b>${esc(val)}</b></div>`).join('')}</div>`;
const initial=()=>({ads:[],deals:[]});
function render(){
  const host=document.getElementById('sales323'),A=window.Suite323;
  const get=sel=>host.querySelector(sel),control=k=>get('[name="'+k+'"]'),val=k=>control(k).value.trim();
  let state,adMap,tab='ads',key='',busy=false,changed=false;
  const current=()=>state.ads.find(a=>a.id===key);
  const byAd=id=>adMap.get(id);
  const mark=value=>{A.dirty(value);changed=value};
  const abandon=()=>!changed||confirm('Закрыть без сохранения изменений?');
  function reload(){
    state=A.data('sales')||{};
    validate(state);
    if(!Object.keys(state).length)state=initial();
    adMap=new Map(state.ads.map(a=>[a.id,a]));
  }
  async function save(next){
    validate(next);
    const fields=Array.from(host.querySelectorAll('input,textarea,select'));
    fields.forEach(field=>field.disabled=true);
    try {await A.save('sales',next);reload();mark(false)}
    finally{fields.forEach(field=>field.disabled=false)}

  }
  const saveAd=async ad=>save({...state,ads:[ad,...state.ads.filter(a=>a.id!==ad.id)]});
  function show(next,id='',edit=false){
    tab=next;key=id;mark(false);
    host.innerHTML=`<div class="s323-tabs">${Object.entries(tabs).map(([k,label])=>`<button type="button" data-sale="tab" data-key="${k}" aria-pressed="${k===tab}">${label}</button>`).join('')}</div>
      <div role="alert" class="note bad" hidden></div><div class="stack s323-body"></div>`;
    const body=get('.s323-body');
    if(next==='ads'){
      if(edit)body.innerHTML=adEditor(current()||{});
      else{
        body.innerHTML=adList();populateAds();
      }
    }else if(next==='market'){
      if(!byAd(key)&&state.ads.length)key=state.ads[0].id;
      body.innerHTML=market();
    }else if(next==='deals'){
      if(edit)body.innerHTML=dealEditor(state.deals.find(d=>d.id===key)||{});
      else {body.innerHTML=dealList();populateDeals()}
    }else body.innerHTML=report();
    if(window.scrollY>100)host.scrollIntoView({block:'start'});
  }
  function adList(){
    const counts=stats(state).total,active=state.ads.filter(a=>a.status==='listed').length;
    const due=state.deals.filter(d=>!['lost','won'].includes(d.stage)&&d.next&&d.next<=today()).length;
    return `<section class="s323-intro">
    <div class="split"><div><h2>Мои объявления</h2><p>Черновики, продажи и цены на вашем устройстве.</p></div>${btn('addAd','+ Объявление','primary')}</div>
    ${state.ads.length?summary([['Размещено',active],['Просмотры',counts.views],['Обращения',counts.count],['Продажи',counts.sold],['Прибыль',money(counts.profit)]]):''}
    ${due?'<div class="row">'+btn('due','Связаться сегодня или раньше · '+due,'s323-due')+'</div>':''}</section>
    <section><div class="split"><h2>Карточки</h2>${btn('studio','Подготовить фото →','text')}</div>
    ${state.ads.length?`<div class="row"><input type="search" class="grow" aria-label="Поиск объявлений" name="search" placeholder="Товар, город или категория">
    <select name="filter" aria-label="Статус объявления">${options({all:'Все, кроме архива',...statuses,repeat:'Возможные повторы'},'all')}</select></div>`:''}
    <div class="list s323-list"></div><p>Укажите просмотры и затраты вручную. Размещение объявления и переписка выполняются в Авито отдельно.</p></section>`;
  }
  function populateAds(){
    const repeat=duplicates(state.ads),query=control('search')?norm(val('search')):'',mode=control('filter')?val('filter'):'all';
    const rows=state.ads.filter(a=>(mode==='all'?a.status!=='archive':mode==='repeat'?repeat.has(a.id):a.status===mode)&&
      norm([a.title,a.category,a.city,a.description].join(' ')).includes(query));
    get('.s323-list').innerHTML=rows.map(a=>`<div class="s323-item"><div class="split"><h3>${btn('editAd',a.title,'link',a.id)}</h3><strong>${money(a.price)}</strong></div>
      <div class="row">${badge(statuses[a.status],a.status==='listed'?'':'amber')}${repeat.has(a.id)?badge('Возможный повтор','red'):''}<small>${esc([a.city,a.category,'Просмотры · '+a.views].filter(Boolean).join('  ·  '))}</small></div>
      <div class="row">${btn('editAd','Открыть','',a.id)}${btn('market','Цены','',a.id)}${btn('addDeal','+ Сделка','',a.id)}${btn('listing','Текст для Авито','text',a.id)}</div></div>`).join('')||
      (state.ads.length?empty('Нет подходящих объявлений','Проверьте поиск или измените статус.'):
      empty('Соберите первую карточку','Укажите цену и особенности товара. Mango подготовит описание, которое можно отредактировать.',btn('sample','Заполнить пример')));
  }
  function adEditor(a){
    return `<section><div class="split"><h2>${a.id?'Изменить объявление':'Новое объявление'}</h2>${btn('back','К списку','text')}</div>
    ${field('title','Название',a.title,140,'text',true)}
    <div class="fields">${field('category','Категория',a.category)}${field('city','Город',a.city)}
    ${select('status','Статус',statuses,a.status||'draft')}${amount('price','Цена, ₽',a.price)}${amount('cost','Себестоимость, ₽',a.cost)}
    ${amount('spend','Реклама за всё время, ₽',a.spend)}${field('views','Всего просмотров',a.views??'0',8)}</div>
    <p>Изменения цены и себестоимости применяются только к новым сделкам.</p></section>
    <section><h2>Конструктор описания</h2><div class="fields">${field('condition','Состояние',a.condition,120)}${field('delivery','Как получить',a.delivery,240)}</div>
    ${area('details','Особенности, комплектация и размеры',a.details||'',1800,3)}
    <div class="row">${btn('describe','Составить описание')}</div>
    ${area('description','Текст для покупателя',a.description||'',5000,5)}
    <div class="s323-repeat note space" hidden></div><div class="row">${btn('saveAd','Сохранить','primary')}${btn('back','Отмена')}</div>
    <p>Чтобы убрать карточку из списка и сохранить историю, выберите статус «Архив».</p></section>`;
  }
  function checkRepeat(){
    const list=state.ads.filter(a=>a.status!=='archive'&&a.id!==key);
    const t=norm(val('title')),desc=norm(val('description'));
    const found=val('status')!=='archive'&&list.find(a=>(t&&norm(a.title)===t)||(desc.length>=45&&norm(a.description)===desc));
    const node=get('.s323-repeat');
    node.hidden=!found;node.textContent=found?'Похожее объявление уже есть — '+found.title+' · '+money(found.price)+'. Сверьте текст и название перед сохранением.':'';
    return found;
  }
  function readAd(){
    ensure(val('title'),'Укажите название объявления.');
    ensure(/^\d{1,8}$/.test(val('views')||'0'),'Просмотры — целое число от 0 до 99 999 999.');
    const old=current(),ad={id:key||uid(),quotes:old?.quotes||[],views:Number(val('views'))};
    for(const k of ['title','city','category','condition','delivery','details','description','status'])ad[k]=val(k);
    ad.price=rubles(val('price'),'Цена',true);
    ad.cost=rubles(val('cost'),'Себестоимость');
    ad.spend=rubles(val('spend'),'Затраты на рекламу');
    return ad;
  }

  const pickAd=id=>select('ad','Объявление',Object.fromEntries(state.ads.map((a,i)=>[a.id,
    (i+1)+'. '+a.title+' · '+money(a.price)+(a.status==='archive'?' · архив':'')])),id);
  function market(){
    const a=current();
    if(!a)return '<section>'+empty('Сравнение цен','Создайте карточку, затем внесите предложения конкурентов.',btn('addAd','+ Объявление','primary'))+'</section>';
    const p=prices(a.quotes),delta=p?a.price-p.median:0;
    function scale(){
      const lo=Math.min(a.price,p.min),hi=Math.max(a.price,p.max);
      if(lo===hi)return '';
      const at=x=>4+92*(x-lo)/(hi-lo);
      return '<div class="s323-ruler" aria-hidden="true"><span style="left:'+at(p.min)+'%;width:'+(at(p.max)-at(p.min))+'%"></span><b style="left:'+at(p.median)+'%"></b><em style="left:'+at(a.price)+'%"></em></div>'+
        '<div class="row s323-legend"><small>Цены конкурентов</small><small>Медиана</small><small>Ваша цена</small></div>';
    }
    return `<section><div class="split"><h2>Цена среди конкурентов</h2>${btn('editAd','Изменить цену','text',a.id)}</div>
    ${pickAd(a.id)}
    ${summary([['Ваша цена',money(a.price)],['Предложений',a.quotes.length],['Минимум',p?money(p.min):'—'],['Медиана',p?money(p.median):'—'],['Максимум',p?money(p.max):'—']])}
    ${p?scale():''}
    ${p?`<div class="chat">${!delta?'Ваша цена совпадает с медианой.':'Ваша цена '+(delta>0?'выше':'ниже')+' медианы на '+money(Math.abs(delta))+' ('+pct(Math.abs(delta),p.median)+').'}${a.price<a.cost?' Цена ниже себестоимости.':''}</div>`:''}
    <p>Медиана учитывает все добавленные предложения. Для точного сравнения выбирайте одинаковые товары в одном регионе и удаляйте устаревшие цены.</p></section>
    <section><h2>Предложение конкурента</h2><div class="fields">${field('source','Продавец или название','',180)}${amount('quote','Цена, ₽')}${field('day','Дата',today(),10,'date')}</div>
    <div class="row">${btn('quote','Добавить цену','primary')}</div>
    <details><summary>Добавить из CSV или таблицы</summary>
    <p>До 500 строк в UTF-8. Разделители — точка с запятой, табуляция или запятая. По одной строке на предложение. Если дата не указана, берётся сегодняшняя.</p>
    <pre class="space">Источник;Цена;Дата
Магазин;2300,50;${today()}</pre>
    <div class="row">${btn('csvInput','Выбрать файл')}<input type="file" hidden accept=".csv,.tsv,.txt,text/csv" name="importPrices"></div>
    ${area('batch','Вставьте или проверьте строки','',150000,5)}
    <div class="row">${btn('quoteBatch','Проверить и добавить')}</div></details></section>
    ${a.quotes.length?`<section><div class="split"><h2>Сравнения</h2>${btn('quoteExport','Сохранить CSV')}</div>
      <div class="list">${a.quotes.map(q=>`<div class="entry"><div class="grow"><strong>${esc(q.source)}</strong><small>${date(q.day)}</small></div><strong>${money(q.price)}</strong>${btn('removeQuote','Убрать','text danger',q.id)}</div>`).join('')}</div></section>`:''}`;
  }
  function dealList(){
    if(!state.ads.length)return '<section>'+empty('Здесь появятся покупатели','Создайте объявление, чтобы записывать обращения и готовить ответы.',btn('addAd','+ Объявление','primary'))+'</section>';
    return `<section><div class="split"><h2>Покупатели и сделки</h2>${btn('addDeal','+ Сделка','primary')}</div>
    <div class="row"><input class="grow" name="search" type="search" placeholder="Клиент, контакт или товар" aria-label="Поиск сделок">
    <select name="filter" aria-label="Этап сделки">${options({all:'Все этапы',due:'Пора связаться',...stages},'all')}</select></div>
    <div class="s323-list list"></div></section>`;
  }
  function populateDeals(){
    if(!control('search'))return;
    const query=norm(val('search')),mode=val('filter'),day=today();
    const open=d=>!['won','lost'].includes(d.stage);
    const due=d=>open(d)&&d.next&&d.next<=day;
    const rows=state.deals.filter(d=>(mode==='all'||(mode==='due'?due(d):mode===d.stage))&&
      norm([byAd(d.ad).title,d.buyer,d.contact,d.note].join(' ')).includes(query));
    rows.sort((a,b)=>Number(!!due(b))-Number(!!due(a))||b.day.localeCompare(a.day));
    get('.s323-list').innerHTML=rows.map(d=>`<div class="s323-item"><div class="split"><h3>${btn('editDeal',d.buyer,'link',d.id)}</h3><strong>${money(d.price)}</strong></div>
    <div class="row">${badge(stages[d.stage],d.stage==='lost'?'amber':'')}<small>${esc(byAd(d.ad).title)} · ${date(d.day)}</small>
    ${open(d)&&d.next?badge('Связаться '+date(d.next),due(d)?'red':'amber'):''}</div>
    <div class="row">${btn('editDeal','Открыть','',d.id)}${btn('reply','Подготовить ответ','text',d.id)}</div></div>`).join('')||
    empty('Нет подходящих сделок',query||mode!=='all'?'Измените поиск или этап.':'Добавьте обращение, договорённости и дату следующего контакта.');
  }
  let selectedAd='';
  function dealEditor(d){
    const a=byAd(d.ad||selectedAd)||state.ads[0];
    return `<section><div class="split"><h2>${d.id?'Изменить сделку':'Новая сделка'}</h2>${btn('back','К списку','text')}</div>
    ${pickAd(a.id)}
    <div class="fields">${field('buyer','Имя или псевдоним',d.buyer,100)}${field('contact','Контакт для связи',d.contact,160)}
    ${select('stage','Этап',stages,d.stage||'lead')}${field('day','Дата обращения',d.day||today(),10,'date')}
    ${field('next','Связаться снова',d.next,10,'date')}</div>
    ${area('note','Договорённости',d.note||'',1800,3)}
    <p>Контакты остаются в локальной базе и её резервных копиях. Храните только необходимые сведения.</p></section>
    <section><h2>Суммы по всей сделке</h2><div class="fields">${amount('price','Цена сделки, ₽',d.price??a.price)}
    ${amount('cost','Себестоимость, ₽',d.cost??a.cost)}${amount('fee','Доставка и комиссии, ₽',d.fee??0)}</div>
    <p>Для прибыли учитываются только сделки на этапе «Продано». Расходы на рекламу указываются в объявлении.</p>
    <div class="row">${btn('saveDeal','Сохранить','primary')}${btn('back','Отмена')}</div></section>`;
  }
  function readDeal(){
    ensure(val('buyer'),'Укажите имя или псевдоним.');
    ensure(validDate(val('day')),'Укажите дату обращения.');
    ensure(!val('next')||validDate(val('next'))&&val('next')>=val('day'),'Дата следующего контакта не может быть раньше обращения.');
    const d={id:key||uid(),price:rubles(val('price'),'Цена сделки',true),cost:rubles(val('cost'),'Себестоимость'),fee:rubles(val('fee'),'Доставка и комиссии')};
    for(const k of ['buyer','contact','stage','day','next','note','ad'])d[k]=val(k);
    return d;
  }
  const replyTypes={price:'Цена и состояние',delivery:'Получение',negotiation:'Переговоры',thanks:'После покупки'};
  function reply(d,type){
    const a=byAd(d.ad),name='«'+a.title+'»';
    const sentence=s=>s&&(!/[.!?…]$/.test(s)?s+'.':s);
    const responses={
      price:`${name} — ${money(d.price)}.${a.condition?' Состояние — '+sentence(a.condition):''} Хотите уточнить детали?`,
      delivery:`Обсудим получение товара ${name}. ${sentence(a.delivery)||'Какой способ получения вам удобен?'}${a.city?' Город — '+a.city+'.':''}`,
      negotiation:`Сейчас цена за ${name} составляет ${money(d.price)}. Какую сумму вы предлагаете?`,
      thanks:`Спасибо за покупку ${name}! Если возникнут вопросы, напишите мне.`
    };
    return 'Здравствуйте, '+d.buyer+'!\n\n'+responses[type];
  }
  function prepare(action,id){
    const d=action==='reply'?state.deals.find(x=>x.id===id):null,a=d?byAd(d.ad):byAd(id);
    key=id;
    const text=d?reply(d,'price'):[a.title,[money(a.price),a.city].filter(Boolean).join(' · '),a.description].filter(Boolean).join('\n\n');
    get('.s323-body').innerHTML=`<section><div class="split"><h2>${d?'Ответ покупателю':'Текст для Авито'}</h2>${btn('back','К списку','text')}</div>
      ${d?select('replyType','Шаблон',replyTypes,'price'):''}
      ${area('output','Проверьте текст и внесите правки',text,8000,9)}
      <p>Отправки из Mango нет. Скопируйте текст или сохраните его в файл. Правки останутся здесь до закрытия формы.</p>
      <div class="row">${btn('copy','Скопировать','primary')}${btn('txt','Сохранить TXT')}${d?'':btn('studio','Подготовить фото','text',a.id)}</div></section>`;
    window.scrollTo(0,0);
  }
  const heads=['Объявление','Просмотры','Обращения','Продажи','Выручка, ₽','Себестоимость и сборы, ₽','Реклама, ₽','Прибыль, ₽','ROMI','ROAS'];
  const cells=r=>[r.title,r.views,r.count,r.sold,r.revenue/100,r.cost/100,r.spend/100,r.profit/100,pct(r.profit,r.spend),pct(r.revenue,r.spend)];
  function report(){
    const {total:s,rows}=stats(state);
    const metric=(label,value,sub,lead=false)=>`<section class="metric ${lead?'lead':''}"><h3>${label}</h3><b>${value}</b><small class="hint">${sub}</small></section>`;
    return `<div class="metrics">${metric('Прибыль',money(s.profit),'После расходов на рекламу',true)}${metric('Выручка',money(s.revenue),'Продаж · '+s.sold)}${metric('Реклама',money(s.spend),'ROMI · '+pct(s.profit,s.spend))}</div>
    <section><h2>От просмотра до продажи</h2>
    ${summary([['Просмотры',s.views],['Обращения',s.count],['Из просмотров в обращения',pct(s.count,s.views)],['Из обращений в продажи',pct(s.sold,s.count)],['ROAS',pct(s.revenue,s.spend)]])}
    <p>Считаются все записи за всё время, включая архив. Каждая сделка учитывается как обращение. Суммы в реестр документов автоматически не переносятся.</p>
    <details><summary>Как читать показатели</summary><p>Прибыль равна выручке за вычетом себестоимости, доставки, комиссий по продажам и затрат на рекламу. ROMI показывает отношение прибыли к расходам на рекламу, ROAS — выручки к этим расходам. Без затрат процент не рассчитывается. Показатели оценивают все продажи вместе.</p></details></section>
    <section><div class="split"><h2>По объявлениям</h2>${rows.length?btn('reportExport','Выгрузить CSV'):''}</div>
    ${rows.length?`<div class="flow"><table><thead><tr>${heads.map(x=>'<th>'+x+'</th>').join('')}</tr></thead><tbody>
      ${rows.map(r=>'<tr>'+cells(r).map((c,i)=>'<td>'+esc(i>=4&&i<=7?amounts.format(c):c)+'</td>').join('')+'</tr>').join('')}
      </tbody></table></div>`:empty('Пока нет данных','Добавьте объявление, просмотры и первую сделку.',btn('addAd','+ Объявление','primary'))}
    ${rows.length?`<div class="row">${btn('adExport','Объявления · CSV')}${state.deals.length?btn('dealExport','Сделки · CSV'):''}</div>`:''}</section>`;
  }

  async function act(action,id){
    const a=current();
    switch(action){
      case 'tab':if(abandon())show(id);break;
      case 'due':show('deals');control('filter').value='due';populateDeals();break;
      case 'back':if(abandon())show(tab);break;
      case 'editAd':case 'addAd':if(abandon())show('ads',id,true);break;
      case 'sample':
        show('ads','',true);
        for(const [k,v] of Object.entries({title:'Кресло из массива бука',price:'6200',cost:'3150',category:'Мебель',city:'Тула',
          condition:'Было в использовании',details:'Высота сиденья 46 см. Чехол снимается. На подлокотнике небольшая царапина.',delivery:'Самовывоз по договорённости'}))control(k).value=v;
        await act('describe','');A.toast('Учебный пример. Проверьте данные перед сохранением.');return;
      case 'studio':{
        if(!abandon())return;
        const ad=byAd(id);
        mark(false);A.open('studio',ad?{title:ad.title,price:money(ad.price)}:undefined);return;
      }
      case 'describe':{
        ensure(val('title'),'Сначала укажите название.');
        if(val('description')&&!confirm('Заменить текущий текст собранным описанием?'))return;
        const clauses=[val('title'),val('details'),...['condition','city','delivery'].map((k,i)=>val(k)&&['Состояние','Город','Получение'][i]+' — '+val(k))];
        control('description').value=clauses.filter(Boolean).join('\n\n');mark(true);checkRepeat();break;
      }
      case 'saveAd':{
        const ad=readAd();
        if(checkRepeat()&&!confirm('Сохранить похожее объявление отдельной карточкой?'))return;
        await saveAd(ad);show('ads');
        if(ad.status==='archive'){control('filter').value='archive';populateAds()}
        A.toast('Объявление сохранено на устройстве.');break;
      }
      case 'market':show('market',id);break;
      case 'csvInput':control('importPrices').click();break;
      case 'quote':case 'quoteBatch':{
        let extra=[];
        if(action==='quote'){
          ensure(norm(val('source')),'Введите продавца или название.');
          ensure(validDate(val('day')),'Укажите дату.');
          const q={day:val('day'),source:val('source'),price:rubles(val('quote'),'Цена',true)};
          ensure(!a.quotes.some(x=>norm(x.source)===norm(q.source)&&x.day===q.day&&x.price===q.price),'Такая цена уже записана.');
          extra.push(q);
          if(val('batch')&&!confirm('При добавлении одной цены несохранённые строки таблицы будут закрыты. Продолжить?'))return;
        }else{
          const {fresh,skipped}=parseQuotes(val('batch'),a.quotes);
          ensure(fresh.length,'Все предложения уже учтены.');
          if(!confirm('Добавить предложений · '+fresh.length+'\nПропустить повторов · '+skipped+
            (val('source')||val('quote')?'\nНесохранённое одиночное предложение в таблицу не войдёт.':'')))return;
          extra=fresh;
        }
        await saveAd({...a,quotes:[...extra.map(x=>({...x,id:uid()})),...a.quotes]});
        show('market',key);A.toast('Добавлено предложений · '+extra.length);break;
      }
      case 'removeQuote':
        if(abandon()&&confirm('Убрать это предложение из сравнения?')){
          await saveAd({...a,quotes:a.quotes.filter(q=>q.id!==id)});show('market',key);
        }
        break;
      case 'addDeal':selectedAd=id;show('deals','',true);break;
      case 'editDeal':show('deals',id,true);break;
      case 'saveDeal':{
        const d=readDeal();
        await save({...state,deals:[d,...state.deals.filter(r=>r.id!==d.id)]});show('deals');A.toast('Сделка сохранена.');break;
      }
      case 'listing':case 'reply':prepare(action,id);break;
      case 'copy':{
        const text=val('output');
        ensure(text,'Текст пуст.');
        try{await navigator.clipboard.writeText(text);A.toast('Скопировано.')}
        catch{control('output').focus();control('output').select();A.toast('Текст выделен. Выберите «Копировать» в меню устройства.')}
        break;
      }
      case 'txt':
        ensure(val('output'),'Текст пуст.');return A.download(control('replyType')?'Mango-Ответ.txt':'Mango-Объявление.txt',val('output'));
      case 'quoteExport':return A.download('Mango-Цены.csv',csv([['Источник','Цена','Дата'],...a.quotes.map(q=>[q.source,q.price/100,q.day])]));
      case 'reportExport':{
        const {rows,total}=stats(state);return A.download('Mango-Отчёт.csv',csv([heads,...rows.map(cells),cells(total)]));
      }
      case 'adExport':return A.download('Mango-Объявления.csv',csv([['Название','Статус','Город','Категория','Цена, ₽','Описание','Просмотры','Себестоимость, ₽','Реклама, ₽'],
        ...state.ads.map(a=>[a.title,statuses[a.status],a.city,a.category,a.price/100,a.description,a.views,a.cost/100,a.spend/100])]));
      case 'dealExport':
        if(confirm('Выгрузка содержит имена, контакты и заметки о покупателях. Сохранить CSV?'))return A.download('Mango-Сделки.csv',csv([['Объявление','Клиент','Контакт','Этап','Дата','Связаться','Сумма, ₽','Себестоимость, ₽','Комиссии и доставка, ₽','Заметка'],
          ...state.deals.map(d=>[byAd(d.ad).title,d.buyer,d.contact,stages[d.stage],d.day,d.next,d.price/100,d.cost/100,d.fee/100,d.note])]));
        break;
    }
  }
  function fail(error){
    const alert=get('[role=alert]');alert.textContent=String(error.message||error);
    alert.hidden=false;alert.scrollIntoView({block:'center'});
  }
  let previousReply='price';
  host.oninput=e=>{
    if(!e.target.matches('input,textarea,select'))return;
    get('[role=alert]').hidden=true;
    const k=e.target.name;
    if(['filter','search'].includes(k)){
      if(tab==='ads')populateAds();else populateDeals();
      return;
    }
    if(['importPrices','replyType'].includes(k)||k==='ad'&&tab==='market')return;
    mark(true);
    if(tab==='ads'&&control('title'))checkRepeat();
  };
  host.onchange=async e=>{
    const input=e.target,k=input.name;
    if(k==='importPrices')e.stopPropagation();
    try{
      if(k==='ad'){
        if(tab==='market'){
          if(abandon())show('market',input.value);else input.value=key;
        }else{
          const selected=byAd(input.value);
          if(confirm('Подставить цену и себестоимость из выбранного объявления?')){
            control('price').value=asInput(selected.price);control('cost').value=asInput(selected.cost);
          }
          mark(true);
        }
      }else if(k==='replyType'){
        if(changed&&!confirm('Заменить отредактированный ответ шаблоном?')){input.value=previousReply;return}
        previousReply=input.value;control('output').value=reply(state.deals.find(d=>d.id===key),input.value);mark(false);
      }else if(k==='importPrices'){
        const file=input.files[0];input.value='';if(!file)return;
        ensure(file.size>0&&file.size<=500000,'Выберите непустой файл CSV до 500 КБ.');
        const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
        if(!input.isConnected||busy)return;
        ensure(text.length<=150000,'Не более 150 000 символов за раз.');
        if(val('batch')&&!confirm('Заменить содержимое таблицы данными файла?'))return;
        control('batch').value=text;mark(true);A.toast('Проверьте строки перед добавлением.');
      }
    }catch(error){if(input.isConnected)fail(error instanceof TypeError?new Error('Не удалось прочитать файл. Сохраните таблицу в UTF-8.'):error)}
  };
  host.onclick=async e=>{
    const b=e.target.closest('button[data-sale]');
    if(!b||busy)return;
    get('[role=alert]').hidden=true;
    if(b.dataset.sale==='reply')previousReply='price';
    busy=true;
    try{await act(b.dataset.sale,b.dataset.key)}
    catch(error){fail(error)}
    finally{busy=false}
  };
  reload();show('ads');
}
window.MangoSales=Object.freeze({render,validate,stats,prices,duplicates,parseQuotes,rubles,csv});
})();
