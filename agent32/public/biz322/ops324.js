/* Mango Business 32.4. Each stock lot is an order line with an append-only journal.
 * Merge follows shared history, never timestamps. Orders and moves are indivisible. */
(function(){
'use strict';
const fmt='mango-procurement-324',currencies=['RUB','UZS','USD','EUR'];
const kinds={receive:'Приёмка',issue:'Выдача',transfer:'Перемещение',writeoff:'Списание',count:'Пересчёт'};
const esc=s=>String(s??'').replace(/[<>"'&]/g,c=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[c]));
const uid=()=>Array.from(crypto.getRandomValues(new Uint8Array(12)),x=>x.toString(16).padStart(2,'0')).join('');
const test=(ok,msg='Проверьте поля заказа или формат файла.')=>{if(!ok)throw Error(msg)};
const text=(v,max=100)=>typeof v==='string'&&v.length>0&&v.length<=max&&v.trim()===v&&!/[\x00-\x1f\x7f]/.test(v);
const norm=x=>x.trim().replace(/\s+/g,' ').toLowerCase();
const int=(v,lo=1,hi=1e6)=>Number.isSafeInteger(v)&&v>=lo&&v<=hi;
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v);
const fields=(v,s)=>obj(v)&&Object.keys(v).sort().join(' ')===s;
const id=v=>typeof v==='string'&&/^[0-9a-f]{24}$/.test(v);
const money=(v,c)=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2}).format(v/100)+' '+c;
const day=v=>new Date(v).toLocaleDateString('ru-RU');
function cost(n,b){
  test(int(n)&&int(b.pack)&&int(b.price,1,1e12)&&int(b.shipping,0,1e12)&&int(b.days,0,3650),'Проверьте количество, цену, доставку и срок.');
  const boxes=Math.ceil(n/b.pack),units=boxes*b.pack,total=boxes*b.price+b.shipping;
  test(total<=1e14,'Итог превышает лимит одного заказа.');
  return {boxes,units,total};
}
function stock(o){
  const places=new Map(),refs=new Set();
  let received=0;
  function add(loc,n){
    const k=norm(loc),prev=places.get(k),qty=(prev?.qty||0)+n;
    test(int(qty,0,1e8),'Проверьте место хранения и доступный остаток.');
    places.set(k,{place:prev?.place||loc,qty});
  }
  for(const m of o.moves){
    test(fields(m,'id place qty ref time to type')&&id(m.id)&&int(m.time,1,8640000000000000));
    test(typeof m.type==='string'&&Object.hasOwn(kinds,m.type)&&text(m.place,60)&&text(m.ref,80)&&int(m.qty,m.type==='count'?0:1,2000000),'Укажите документ, количество и место хранения.');
    const k=norm(m.place),key=m.type+'|'+norm(m.ref);
    test(!refs.has(key),'Такая операция по этому документу уже записана. Для другой поставки укажите другой номер.');
    refs.add(key);
    test(m.type==='transfer'?text(m.to,60)&&norm(m.to)!==k:m.to==='','Места отправления и получения должны различаться.');
    if(m.type==='receive'){
      received+=m.qty;
      test(received<=cost(o.qty,o.offers[o.pick]).units,'Количество больше остатка по заказу. Сверьте накладную.');
      add(m.place,m.qty);
    }else{
      if(m.type==='count')add(m.place,m.qty-(places.get(k)?.qty||0));
      else add(m.place,-m.qty);
      if(m.type==='transfer')add(m.to,m.qty);
    }
  }
  const lots=[...places.values()];
  return {received,pending:cost(o.qty,o.offers[o.pick]).units-received,available:lots.reduce((n,x)=>n+x.qty,0),lots};
}
function validate(data){
  test(obj(data));
  if(!Object.keys(data).length)return;
  test(fields(data,'orders')&&Array.isArray(data.orders)&&data.orders.length<=2000);
  const ids=new Set(),refs=new Set(),skus=new Map();
  for(const o of data.orders){
    test(fields(o,'currency id moves name offers pick qty ref sku time')&&id(o.id)&&int(o.time,1,8640000000000000)&&currencies.includes(o.currency));
    test(text(o.ref,80)&&text(o.name,160)&&text(o.sku,128),'Заполните номер заказа, название и код товара.');
    test(!refs.has(norm(o.ref)),'Такой номер заказа уже есть. Для разных позиций используйте суффикс, например /2.');
    refs.add(norm(o.ref));
    test(!skus.has(o.sku)||skus.get(o.sku)===norm(o.name),'За этим кодом уже закреплён другой товар.');
    skus.set(o.sku,norm(o.name));
    test(Array.isArray(o.offers)&&o.offers.length<=12&&int(o.pick,0,o.offers.length-1),'Выберите поставщика.');
    const names=new Set();
    for(const b of o.offers){
      test(fields(b,'days pack price shipping vendor')&&text(b.vendor,120),'Укажите название поставщика.');
      test(!names.has(norm(b.vendor)),'Названия предложений повторяются. Добавьте к ним условия поставки.');
      names.add(norm(b.vendor));cost(o.qty,b);
    }
    test(Array.isArray(o.moves)&&o.moves.length<=3000);
    stock(o);
    for(const r of [o,...o.moves]){test(!ids.has(r.id),'Повтор номера операции.');ids.add(r.id)}
  }
}
function same(a,b){
  if(a===b)return true;
  if(!a||!b||typeof a!=='object'||typeof b!=='object')return false;
  return Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&same(a[k],b[k]));
}
function merge(base,file){
  test(fields(file,'format orders')&&file.format===fmt,'Выберите файл обмена закупками 32.4.');
  validate({orders:file.orders});validate(base);
  const next=[...(base.orders||[])],conflicts=[];
  let added=0,extended=0,skipped=0;
  for(const order of file.orders){
    const pos=next.findIndex(r=>r.id===order.id);
    if(pos<0){
      if(next.some(r=>norm(r.ref)===norm(order.ref)||r.sku===order.sku&&norm(r.name)!==norm(order.name))){conflicts.push(order.ref);continue}
      next.push(order);added++;continue;
    }
    const old=next[pos],n=Math.min(old.moves.length,order.moves.length);
    if(!same({...order,moves:order.moves.slice(0,n)},{...old,moves:old.moves.slice(0,n)})){conflicts.push(order.ref);continue}
    if(order.moves.length<=old.moves.length){skipped++;continue}
    next[pos]=order;extended++;
  }
  validate({orders:next});
  return {next:{orders:next},conflicts,added,extended,skipped};
}
const orders=()=>window.Suite323?.available?Suite323.data('ops').orders||[]:[];
function billPanel(d){
  const all=orders(),key=d.purchaseId||'';
  if(!all.length&&!key)return '';
  const option=(v,t)=>`<option value="${esc(v)}" ${key===v?'selected':''}>${esc(t)}</option>`;
  return `<label>Заказ поставщику<select name="purchaseId">${option('','Без связи')}${key&&!all.some(o=>o.id===key)?option(key,'Нет в базе закупок'):''}${all.map(o=>option(o.id,o.ref+' · '+o.name+' · '+o.currency)).join('')}</select><small>Товар приходуется в «Закупки и склад». Документ учитывает только деньги.</small></label>`;
}
function validateBill(d,order){
  if(!d.purchaseId)return '';
  const o=order||orders().find(o=>o.id===d.purchaseId);
  if(!o)return 'Нет заказа. Перенесите закупки или выберите другой заказ.';
  if(d.direction!=='expense'||d.kind==='contract')return 'К заказу можно привязать только расходный документ на товар.';
  if((d.currency||'RUB')!==o.currency)return 'Валюта заказа — '+o.currency+'. Проверьте валюту счёта.';
  if(d.stock)return 'Поступление вносится через приёмку.';
  return '';
}
function reconcile(o,docs){
  const linked=docs.filter(d=>!d.archived&&d.purchaseId===o.id),b=o.offers[o.pick],deal=cost(o.qty,b),s=stock(o);
  const issues=[];
  if(!linked.length)issues.push('Нет связанного счёта.');
  if(linked.length>1)issues.push('К заказу привязано несколько документов. Проверьте повторы и частичные счета.');
  let billed=0n,quantity=0n;
  for(const d of linked){
    const warn=validateBill(d,o);
    if(warn){issues.push(warn);continue}
    if(norm(d.supplier)!==norm(b.vendor))issues.push('Поставщик отличается от выбранного.');
    billed+=BigInt(BizLedger.totals(d).total);
    const items=d.items.filter(r=>norm(r.name)===norm(o.name)&&/^шт\.?$/i.test(r.unit.trim()));
    if(items.length!==1)issues.push('Для сверки нужна одна позиция с точным названием и единицей «шт».');
    else if(!/^\d+$/.test(items[0].qty.trim()))issues.push('Проверьте целое количество в штуках.');
    else quantity+=BigInt(items[0].qty);
  }
  if(linked.length&&billed!==BigInt(deal.total))issues.push('Сумма счетов расходится с заказом. Проверьте доставку и налоги.');
  if(linked.length&&quantity!==BigInt(deal.units))issues.push('Количество по документам расходится с заказом.');
  if(linked.length&&quantity!==BigInt(s.received))issues.push('Фактическая приёмка отличается от документов.');
  if(s.pending)issues.push('Ожидается ещё '+s.pending+' шт.');
  return {issues:[...new Set(issues)],linked,quantity,billed};
}

function render(){
  const api=Suite323,root=document.querySelector('#ops324'),q=s=>root.querySelector(s);
  const btn=(op,label,k='',css='')=>`<button type="button" data-op="${op}" data-key="${esc(k)}" class="${css}">${esc(label)}</button>`;
  const input=(name,label,value='',limit=100,mode='text')=>`<label>${esc(label)}<input id="${name}" inputmode="${mode}" maxlength="${limit}" value="${esc(value)}" autocomplete="off"></label>`;
  const val=s=>q('#'+s).value.trim();
  const get=k=>{const o=orders().find(x=>x.id===k);test(o,'Заказ не найден.');return o};
  const number=s=>{test(/^\d{1,8}$/.test(s),'Введите целое количество и срок в днях.');return Number(s)};
  const amount=s=>{
    const parts=/^(\d{1,11})(?:[.,](\d{1,2}))?$/.exec(s.replace(/\s/g,''));
    test(parts,'Введите цену и доставку с точностью до двух знаков.');
    return Number(parts[1])*100+Number((parts[2]||'').padEnd(2,'0'));
  };
  const back=()=>btn('orders','К заказам');
  const tabs={orders:'Заказы',stock:'Склад',control:'Сверка',exchange:'Перенос'};
  let selected,changed=false,writing=false,plan=null,request=0;
  const dirty=v=>{changed=v;api.dirty(v)};
  const top=()=>window.scrollTo(0,0);
  function show(tab,body){
    plan=null;dirty(false);
    root.innerHTML=`<div class="op-tabs">${Object.entries(tabs).map(([k,v])=>btn(k,v,'',tab===k?'primary':'')).join('')}</div>${body}`;
    top();
  }
  const totals=rows=>rows.reduce((s,o)=>{
    const v=stock(o);
    s.waiting+=Number(v.pending>0);s.available+=v.available;s.received+=v.received;return s;
  },{waiting:0,available:0,received:0});
  const card=(o,check=false)=>{
    const b=o.offers[o.pick],v=stock(o),t=cost(o.qty,b);
    const notes=check?reconcile(o,BizStore.data.docs).issues:[];
    return `<div class="op-item"><div class="split"><div><h3>${esc(o.name)} <small>· ${esc(o.ref)}</small></h3><small>${esc(o.sku)} · ${esc(b.vendor)} · ${day(o.time)}</small></div>
      <strong>${money(t.total,o.currency)}</strong></div>
      <div class="op-progress"><div style="width:${100*v.received/t.units}%"></div></div>
      <div class="split"><span>Принято ${v.received} из ${t.units} шт. · ${v.pending?'Ждём '+v.pending:'Получено полностью'}</span>
      <div class="row">${btn('open','Открыть',o.id)}${v.pending?btn('move','Принять',o.id,'primary'):''}</div></div>
      ${check?`<p class="${notes.length?'note':'ok'}">${esc(notes.join(' ')||'Сумма, поставщик и количество совпадают.')}</p>`:''}</div>`;
  };
  function list(tab='orders'){
    const all=orders(),v=totals(all),control=tab==='control';
    const missing=BizStore.data.docs.filter(d=>!d.archived&&d.purchaseId&&!all.some(o=>o.id===d.purchaseId));
    show(tab,`<section class="op-intro"><div class="split"><div><small>${control?'Контроль документов':'Закупки'}</small><h2>${control?'Заказ, счёт и приёмка':all.length?'Ожидаем поставок · '+v.waiting:'Сравните предложения'}</h2>
       <p>${control?'При создании расходного документа выберите заказ. Склад изменяется только при приёмке.':'Учитывайте размер упаковки, доставку и сроки.'}</p></div><div class="row">${btn('sample','Пример')+btn('new','+ Заказ','','primary')}</div></div></section>
       ${control&&missing.length?`<div class="note">Нет заказа для документов · ${esc(missing.slice(0,10).map(d=>d.number).join(', '))}. Перенесите закупки.</div>`:''}
       <section><div class="split"><h2>${control?'Результаты':'Заказы'} · ${all.length}</h2><input id="opsFilter" type="search" class="grow" placeholder="Номер, код, товар, поставщик" aria-label="Поиск по заказам"></div>
       <div id="orders324"></div></section>`);
    const filter=()=>{
      const term=norm(val('opsFilter'));
      const rows=all.filter(o=>[o.ref,o.sku,o.name,o.offers[o.pick].vendor].some(s=>norm(s).includes(term)));
      q('#orders324').innerHTML=rows.slice(0,60).map(o=>card(o,control)).join('')+(rows.length>60?'<p>Показаны первые 60. Уточните поиск.</p>':'')||
        '<div class="empty">Нет заказов. Откройте пример или создайте заказ на одну товарную позицию.</div>';
    };
    q('#opsFilter').oninput=filter;filter();
  }
  function offer(i,a={}){
    return `<div class="op-bid">
      <label class="check"><input name="choice" type="radio" value="${i}" ${i?'':'checked'}> Поставщик ${i+1}</label>
      <div class="fields">
      ${input('vendor'+i,'Название',a.vendor,120)}
      ${input('pack'+i,'Штук в упаковке',a.pack??1,7,'numeric')}
      ${input('price'+i,'Цена упаковки',a.price,14,'decimal')}
      ${input('shipping'+i,'Доставка за заказ',a.shipping??0,14,'decimal')}
      ${input('days'+i,'Срок в днях',a.days??1,4,'numeric')}</div>
      <div class="op-value" id="bid${i}"></div></div>`;
  }
  function draft(){
    const offers=Array.from(root.querySelectorAll('.op-bid'),(_,i)=>({vendor:val('vendor'+i),pack:number(val('pack'+i)),price:amount(val('price'+i)),shipping:amount(val('shipping'+i)),days:number(val('days'+i))}));
    return {id:uid(),time:Date.now(),ref:val('ref'),name:val('product'),sku:val('sku'),qty:number(val('qty')),currency:val('currency'),offers,pick:+q('[name=choice]:checked').value,moves:[]};
  }
  function calculate(){
    for(const p of root.querySelectorAll('.op-value'))p.textContent='';
    try{
      const o=draft(),costs=o.offers.map(b=>cost(o.qty,b)),min=Math.min(...costs.map(v=>v.total));
      costs.forEach((v,i)=>q('#bid'+i).textContent=money(v.total,o.currency)+' · упаковок '+v.boxes+' · лишних штук '+(v.units-o.qty)+(v.total===min?' · минимум':''));
      const diff=costs[o.pick].total-min;
      q('#choice324').textContent='Выбрано на '+money(costs[o.pick].total,o.currency)+(diff?' · переплата '+money(diff,o.currency):'');
    }catch(e){q('#choice324').textContent=e.message}
  }
  function editor(demo){
    show('orders',`<section id="editOrder"><div class="split"><h2>Сравнение предложений</h2>${back()}</div>
    <p>Одна позиция на заказ. Для нескольких позиций добавьте к номеру /1, /2 и так далее. Все цены должны включать одинаковые налоги.</p>
    <div class="fields">${input('ref','Номер заказа',(demo?'ПРИМЕР-':'З-')+uid().slice(-6),80)}
    ${input('product','Товар',demo?'Кофейная чашка':'',160)}
    ${input('sku','Штрихкод или артикул',demo?'MANGO-CUP':'',128)}
    ${input('qty','Нужно штук',demo?100:1,7,'numeric')}
    <label>Валюта<select id="currency">${currencies.map(c=>`<option ${demo&&c==='UZS'?'selected':''}>${c}</option>`).join('')}</select></label></div>
    ${scan('sku')}<div id="bids324">${demo?offer(0,{vendor:'Мастерская А',price:100000,pack:10,shipping:120000,days:2})+offer(1,{vendor:'Мастерская Б',price:208000,pack:20,shipping:20000,days:3}):offer(0)}</div>
    <div class="row">${btn('add','+ Предложение')+btn('remove','Убрать последнее')}</div>
    <div class="op-summary"><b id="choice324" role="status"></b>${btn('saveOrder','Создать заказ','','primary')}</div>
    <small>Будет заказано целое число упаковок. После подтверждения условия фиксируются. Выбор поставщика остаётся за вами.</small></section>`);
    if(demo)q('[value="1"][name=choice]').checked=true;
    calculate();
  }
  const scan=key=>`<div class="row op-scan" data-field="${key}">
    ${btn('camera','Снять код')+btn('scan','Код с фото')}
    <input type="file" hidden accept="image/*" capture="environment" id="scanFile">
    <input type="file" hidden accept="image/png,image/jpeg" id="scanPhoto">
    <small id="scanMessage">QR, EAN, Code 128, Data Matrix · до 20 МиБ</small></div>`;
  function warehouse(){
    const all=orders(),v=totals(all);
    show('stock',`<section><div class="split"><h2>Остатки по партиям</h2>${btn('csv','Движения CSV')}</div>
      <p>На складе закупок · ${v.available} шт. Здесь учитываются только движения по заказам. Отдельные документы с флажком склада остаются в аналитике.</p>
      <div class="space">${input('barInput','Код, артикул или название','',160)}</div>${scan('barInput')}
      <div id="lots324"></div></section>`);
    const filter=()=>{
      const code=val('barInput'),exact=all.some(o=>o.sku===code);
      const rows=all.filter(o=>exact?o.sku===code:!code||norm(o.sku+' '+o.name+' '+o.ref).includes(norm(code)));
      q('#lots324').innerHTML=rows.slice(0,60).map(o=>{
        const s=stock(o);
        return `<div class="op-item"><div class="split"><div><h3>${esc(o.name)} · ${s.available} шт.</h3>
          <small>${esc(o.ref)} · ${esc(o.sku)}</small></div>${btn('open','Открыть',o.id)}</div>
          <p>${esc(s.lots.map(l=>l.place+' · '+l.qty).join(' / ')||'Приёмок пока нет.')}</p></div>`;
      }).join('')+(rows.length>60?'<small>Показаны первые 60 партий.</small>':'')||'<p class="space">По этому коду партии не найдены.</p>';
    };
    q('#barInput').oninput=filter;
    q('#barInput').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();filter()}};
    filter();
  }
  function detail(o){
    selected=o.id;
    const s=stock(o),r=reconcile(o,BizStore.data.docs),b=o.offers[o.pick],t=cost(o.qty,b);
    show('orders',`<section><div class="split"><div><small>${esc(o.ref)} · ${esc(o.sku)}</small><h2>${esc(o.name)}</h2></div>${back()}</div>
      <div class="op-overview"><div><small>Принято</small><b>${s.received} из ${t.units}</b></div><div><small>Ожидается</small><b>${s.pending} шт.</b></div><div><small>Остаток</small><b>${s.available} шт.</b></div></div>
      <p>${esc(b.vendor)} · ${money(t.total,o.currency)} · ${t.boxes} уп. по ${b.pack} шт. · срок в днях ${b.days}</p>
      <details><summary>Все предложения · ${o.offers.length}</summary>${o.offers.map(v=>`<p>${esc(v.vendor)} · ${money(v.price,o.currency)} за ${v.pack} шт. · доставка ${money(v.shipping,o.currency)} · ${v.days} дн. · итого ${money(cost(o.qty,v).total,o.currency)}</p>`).join('')}</details>
      <div class="row">${s.pending?btn('move','Принять товар',o.id,'primary'):''}${btn('adjust','Движение товара',o.id)}${btn('share','Передать заказ',o.id)}${btn('qr','Показать QR',o.id)}</div><div id="orderCode" hidden></div>
      <p>${esc(s.lots.map(x=>x.place+' · '+x.qty+' шт.').join(' / '))}</p></section>
      <section><div class="split"><h2>Сверка со счётом</h2><button data-do="new" data-id="${esc(o.id)}">Создать документ</button></div>
      <p>В расходном документе выберите заказ ${esc(o.ref)}. Сверьте название и количество в штуках. В новом черновике доставка включена в цену. Не добавляйте её дважды.</p>
      ${r.linked.map(d=>`<button class="text" data-do="openDoc" data-id="${esc(d.id)}">№ ${esc(d.number)} · ${esc(d.supplier)}</button>`).join('')}
      <div class="${r.issues.length?'note':'ok'} space">${esc(r.issues.join('\n')||'Сумма, поставщик и количество совпадают.')}</div></section>
      <section><h2>История · ${o.moves.length}</h2>${o.moves.slice(-80).reverse().map(m=>`<div class="op-item"><b>${kinds[m.type]} · ${m.qty} шт.</b>
        <p>${esc(m.place+(m.to?' → '+m.to:''))} · № ${esc(m.ref)} · ${day(m.time)}</p></div>`).join('')||'<p>Операций ещё нет.</p>'}
        ${o.moves.length>80?'<p>Показаны последние 80. Полная история доступна в CSV на складе.</p>':''}</section>`);
  }
  function movement(o,receive){
    selected=o.id;
    const s=stock(o);
    show('orders',`<section id="moveOrder"><div class="split"><h2>${esc(o.name)}</h2>${btn('open','К заказу',o.id)}</div>
      <p>${esc(o.ref)} · к приёмке ${s.pending} шт. · на складе ${s.available} шт.</p>
      <div class="fields"><label>Операция<select id="kindMove">${Object.keys(kinds).map(k=>`<option value="${k}" ${k==='receive'&&!s.pending?'disabled':''} ${k===(receive?'receive':'issue')?'selected':''}>${kinds[k]}</option>`).join('')}</select></label>
      ${input('moveRef','Номер накладной или акта','',80)}
      ${input('moveQty','Количество, шт.',receive?s.pending:1,7,'numeric')}
      ${input('movePlace','Место хранения',s.lots[0]?.place||'Основной',60)}
      <div id="to324" hidden>${input('moveTo','Куда переместить','',60)}</div></div>
      <p>${esc(s.lots.map(x=>x.place+' · '+x.qty+' шт.').join(' / '))}</p><div id="delta324" class="note space"></div>
      <div class="row">${btn('saveMove','Проверить и записать','','primary')}</div></section>`);
    q('#kindMove').onchange=()=>{q('#to324').hidden=val('kindMove')!=='transfer';preview()};
    function preview(){
      let msg=val('kindMove')==='count'?'Пересчёт заменяет остаток в указанном месте фактическим количеством. ':'';
      try{
        const m=moveValue();
        if(!m.ref)m.ref='preview-'+m.id;
        const v=stock({...o,moves:[...o.moves,m]});
        msg+='После операции на складе '+v.available+' шт. Ожидается ещё '+v.pending+' шт.';
      }catch(e){msg+=e.message}
      q('#delta324').textContent=msg;
    }
    q('#moveOrder').oninput=preview;preview();
  }
  const moveValue=()=>({id:uid(),type:val('kindMove'),qty:number(val('moveQty')),place:val('movePlace'),ref:val('moveRef'),to:val('kindMove')==='transfer'?val('moveTo'):'',time:Date.now()});
  function codePanel(o){
    const panel=q('#orderCode');
    if(!panel.hidden){panel.hidden=true;panel.replaceChildren();return}
    const raw=new TextEncoder().encode(JSON.stringify(o));
    test(raw.length<=1000,'Заказ с историей больше 1 000 байт. Используйте «Передать заказ» для файла JSON.');
    const qr=qrcode(0,'M');
    qr.addData('MANGO324:'+btoa(String.fromCharCode(...raw)),'Byte');
    qr.make();
    panel.innerHTML='<p>На втором устройстве откройте «Перенос → Снять QR заказа». Код содержит цены и историю в открытом виде. Показывайте его только получателю.</p><canvas aria-label="QR заказа"></canvas>';
    panel.hidden=false;
    const c=panel.querySelector('canvas'),n=qr.getModuleCount(),scale=7;
    c.width=c.height=(n+8)*scale;
    const ctx=c.getContext('2d');
    ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle='#000';
    for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(qr.isDark(y,x))ctx.fillRect((x+4)*scale,(y+4)*scale,scale,scale);
    panel.scrollIntoView({block:'center'});
  }
  function exchange(){
    show('exchange',`<section><h2>Заказы между устройствами</h2>
    <p>Передайте файл через USB, локальную папку или системный обмен. Внутри есть названия, цены и история. Храните его в защищённом месте. Для передачи одной партии откройте её и выберите «Передать заказ».</p>
    <p>Изменения добавляются, если история на другом устройстве продолжает вашу. Если были независимые правки, сравните документы вручную. Счета переносите отдельно через «Обмен».</p>
    <div class="row">${btn('transferOut','Сохранить заказы','','primary')+btn('transferIn','Проверить файл')}
    <input type="file" id="opsImport" hidden accept=".json,application/json"></div>
    <h3 class="space">Один заказ по QR</h3><p>Выберите заказ на другом устройстве и нажмите «Показать QR». Сверьте источник, товар и сумму перед записью.</p>
    <div class="row">${btn('captureQR','Снять QR заказа')+btn('loadQR','QR из файла')}
    <input type="file" id="readQR" hidden accept="image/*" capture="environment"><input type="file" id="fileQR" hidden accept="image/png,image/jpeg"></div><div id="plan324"></div></section>`);
  }
  async function write(next){
    validate(next);
    writing=true;
    try{await api.save('ops',next);dirty(false)}finally{writing=false}
  }
  async function act(a,k){
    if(writing||api.busy)return;
    if(['orders','control','exchange','stock','open'].includes(a)&&changed&&!confirm('Закрыть без сохранения изменений?'))return;
    if(a==='orders'||a==='control')return list(a);
    if(a==='stock')return warehouse();
    if(a==='new'||a==='sample')return editor(a==='sample');
    if(a==='open')return detail(get(k));
    if(a==='move'||a==='adjust')return movement(get(k),a==='move');
    if(a==='camera'||a==='scan')return q(a==='camera'?'#scanFile':'#scanPhoto').click();
    if(a==='add'||a==='remove'){
      const n=root.querySelectorAll('.op-bid').length;
      if(a==='add'){test(n<12,'До 12 предложений.');q('#bids324').insertAdjacentHTML('beforeend',offer(n))}
      else{
        test(n>1,'Нужен хотя бы один поставщик.');
        if(!confirm('Убрать последнее предложение?'))return;
        q('#bids324').lastElementChild.remove();
        if(!q('[name=choice]:checked'))q('[name=choice]').checked=true;
      }
      dirty(true);calculate();return;
    }
    if(a==='saveOrder'){
      const order=draft(),next={orders:[order,...orders()]};
      validate(next);
      const b=order.offers[order.pick],t=cost(order.qty,b);
      if(!confirm('Создать заказ у '+b.vendor+' на '+t.units+' шт. за '+money(t.total,order.currency)+'? Проверьте упаковку и цену.'))return;
      await write(next);detail(order);api.toast('Заказ создан. Товары ещё не поступили.');return;
    }
    if(a==='saveMove'){
      const m=moveValue(),o=get(selected);o.moves.push(m);
      const next={orders:orders().map(r=>r.id===o.id?o:r)};
      validate(next);
      if(!confirm(kinds[m.type]+' · '+m.qty+' шт. · '+m.place+(m.to?' → '+m.to:'')+'. Подтвердить запись?'))return;
      await write(next);detail(o);api.toast('Операция записана.');return;
    }
    if(a==='csv'){
      const rows=[['Заказ','Код','Товар','Операция','Документ','Дата','Количество, шт.','Место','Куда']];
      for(const o of orders())for(const m of o.moves)rows.push([o.ref,o.sku,o.name,kinds[m.type],m.ref,day(m.time),m.qty,m.place,m.to]);
      return api.download('Mango-Stock.csv',MangoSales.csv(rows));
    }
    if(a==='exchange')return exchange();
    if(a==='transferOut'||a==='share')return api.download('Mango-Orders-'+Date.now()+'.json',JSON.stringify({format:fmt,orders:a==='share'?[get(k)]:orders()}));
    if(a==='qr')return codePanel(get(k));
    if(a==='loadQR'||a==='captureQR')return q(a==='loadQR'?'#fileQR':'#readQR').click();
    if(a==='transferIn')return q('#opsImport').click();
    if(a==='merge'){
      test(plan&&!plan.conflicts.length&&plan.base===JSON.stringify(orders()),'Повторите проверку файла.');
      if(!confirm('Добавить новые заказы и операции?'))return;
      await write(plan.next);exchange();api.toast('Изменения приняты.');return;
    }
  }
  root.onclick=e=>{
    const el=e.target.closest('[data-op]');if(!el)return;
    document.querySelector('#alerts').hidden=true;
    act(el.dataset.op,el.dataset.key).catch(api.error);
  };
  root.oninput=e=>{
    if(e.target.type==='file')return;
    if(q('#editOrder')){dirty(true);calculate()}
    if(q('#moveOrder'))dirty(true);
  };
  root.onchange=async e=>{
    const el=e.target,file=el.files?.[0];if(!file)return;
    el.value='';
    try{
      const turn=++request;
      if(['opsImport','fileQR','readQR'].includes(el.id)){
        plan=null;q('#plan324').replaceChildren();
        let fileData;
        if(el.id==='opsImport'){
          test(file.size<=8388608,'Размер файла больше 8 МиБ.');
          fileData=JSON.parse(await file.text());
        }else{
          const code=await MangoScan.read(file,true);
          test(code.startsWith('MANGO324:')&&code.length<=1359,'Нужен QR заказа Mango 32.4.');
          const bytes=Uint8Array.from(atob(code.slice(9)),ch=>ch.charCodeAt(0));
          fileData={format:fmt,orders:[JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))]};
        }
        if(!el.isConnected||turn!==request)return;
        const base=orders();
        const p=merge({orders:base},fileData);
        plan={...p,base:JSON.stringify(base)};
        const preview=fileData.orders.slice(0,10).map(o=>{
          const b=o.offers[o.pick];
          return esc(o.ref+' · '+o.name+' · '+b.vendor+' · '+money(cost(o.qty,b).total,o.currency)+' · операций '+o.moves.length);
        }).join('<br>');
        q('#plan324').innerHTML=`<p class="space">${preview}</p><div class="note space">Новых заказов · ${p.added}. Дополнено · ${p.extended}. Пропущено · ${p.skipped}.
          ${p.conflicts.length?'Есть расхождения · '+esc(p.conflicts.slice(0,8).join(', '))+'. Ничего не записано. Сравните заказы вручную.':''}</div>${!p.conflicts.length&&(p.added||p.extended)?btn('merge','Принять изменения','','primary'):''}`;
      }else{
        const msg=q('#scanMessage'),target=q('#'+q('[data-field]').dataset.field);
        const before=target.value;
        msg.textContent='Распознаём код…';
        try{
          const code=await MangoScan.read(file);
          if(!el.isConnected||turn!==request||target.value!==before)return;
          test(text(code,128),'Не удалось прочитать код. Проверьте его вручную.');
          target.value=code;target.dispatchEvent(new Event('input',{bubbles:true}));
          msg.textContent='Сверьте код с этикеткой. Для записи подтвердите операцию.';
        }catch(err){if(el.isConnected)msg.textContent=err.message+' Можно ввести код вручную.'}
      }
    }catch(err){if(el.isConnected)api.error(err instanceof SyntaxError?Error('Файл или QR заказа повреждён. Данные не изменены.'):err)}
  };
  list();
}
window.MangoOps=Object.freeze({render,validate,cost,stock,merge,billPanel,validateBill,reconcile});
})();
