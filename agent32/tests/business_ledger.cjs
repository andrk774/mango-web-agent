/* node tests/business_ledger.cjs — isolated browser globals, no accounts, no network. */
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const vm=require('node:vm');
const {readFileSync}=require('node:fs');
const window={};
vm.runInNewContext(readFileSync(path.join(__dirname,'../public/biz322/ledger.js'),'utf8'),{window});
const {parse,validate,line,totals,stats,ask,commerceML,csv,sample,money}=window.BizLedger;
const eq=(a,b)=>assert.deepEqual(JSON.parse(JSON.stringify(a)),b);
const d=parse(sample());
// Plain text and .md from BizConvert have escaped table separators.
eq(parse(sample().replace(/\|/g,'\\|')),JSON.parse(JSON.stringify(d)));
assert.equal(parse(sample().replace('Бумага А4','Бумага \\| А4')).items[0].name,'Бумага | А4');
assert.throws(()=>parse('Строка 2 шт. × 100\n'.repeat(501)),/500 строк/);
eq(validate(d),{errors:[],warnings:[]});
eq(totals(d),{subtotal:334000,discount:4000,vat:30000,total:330000,paid:80000,due:250000});
assert.equal(d.date,'2026-05-14'); assert.equal(d.dueDate,'2026-05-28');assert.equal(d.items[1].qty,'10');
assert.equal(d.supplier,'ООО «Учебная мастерская»');
const check=(patch,rx)=>assert.match(validate({...d,...patch}).errors.join(' '),rx);
for(const [field,bad,rx] of [
  ['inn','9900000018',/ИНН/],['inn','000000000000',/ИНН/],['kpp','123',/КПП/],
  ['bik','123',/БИК/],['account','40702810600000000001',/Р\/с/],
  ['corrAccount','30101810800000000001',/К\/с/],['date','2026-02-29',/дат/],
  ['dueDate','2025-02-28',/срок/],['paid','3300,01',/Оплат/],
  ['paid','0.009',/оплат/],['declaredTotal','3300.01',/Итог/],['vatRate','100.01',/НДС/]
])check({[field]:bad},rx);
const missing=validate({...d,inn:'',kpp:'',bik:'',account:'',corrAccount:''});
assert.equal(missing.errors.length,0);assert.ok(missing.warnings.length);
assert.equal(validate({...d,id:'a'},[{...d,id:'a'}]).errors.length,0);
assert.match(validate({...d,id:'b',number:' № М-218 '},[{...d,id:'a'}]).errors.join(' '),/Дубликат/);
assert.equal(validate({...d,direction:'income'},[d]).errors.length,0);
const item={name:'Чай',qty:'1',unit:'шт.',price:'10',discount:'0'};
for(const [key,val,rx] of [['qty','0',/количество/],['qty','0.0000001',/количество/],['price','-1',/цену/],['price','1e99',/цену/],['discount','10.01',/Скидка/]])
  check({items:[{...item,[key]:val}]},rx);
eq(line({...item,qty:'0.5',price:'0.01'}),{subtotal:1,discount:0,total:1});
eq(line({...item,qty:'0.3',price:'0.10'}),{subtotal:3,discount:0,total:3});
eq(line({...item,qty:'1,005',price:'1'}),{subtotal:101,discount:0,total:101});
eq(totals({...d,items:[{...item,price:'1 234,50',discount:'34.50'}],vatRate:'20',vatIncluded:false,paid:'0'}),
  {subtotal:123450,discount:3450,vat:24000,total:144000,paid:0,due:144000});
const raw='## Счет № 7 от 1 января 2026\nПоставщик: Учебный отдел\nИНН 9900000017\nПокупатель: Другая компания\nИНН 0000000000\nНаименование;Ед.;Кол-во;Цена;Скидка %;Сумма\nЧай;шт;2;125;10;225\nНДС 20%: 45,00\nВсего к оплате: 270 руб.\nОплачено: 200';
const p=parse(raw);
assert.equal(p.inn,'9900000017');assert.equal(p.items[0].discount,'25.00');assert.equal(p.date,'2026-01-01');
assert.equal(p.vatIncluded,false);assert.equal(totals(p).due,7000);assert.equal(validate(p).errors.length,0);
assert.equal(parse('Мыло 2 шт. × 100 = 200').items[0].price,'100');
const base={...d,date:'2026-01-01',dueDate:'2026-01-10',items:[item],stock:true,paid:'2',vatRate:'0',declaredTotal:''};
const oldBill={...base,id:'previous',kind:'delivery',number:'1',date:'2025-12-25',items:[{...item,price:'6'}]};
const currentBill={...base,id:'now'};
const warn=(history,patch={})=>validate({...currentBill,...patch},history).warnings.join(' ');
assert.match(warn([oldBill]),/Цена за шт. выросла с 6 ₽ до 10 ₽.*2025-12-25/);
const todayBill={...oldBill,id:'other',date:base.date,items:[{...item,unit:'ШТ',price:'12.00'}]};
assert.match(warn([todayBill,oldBill]),/снизилась с 12 ₽ до 10 ₽/);
for(const patch of [{id:'now'},{kind:'contract'},{archived:true},{date:'2026-01-02'},{direction:'income'},
  {inn:'other'},{items:[{...item,price:'6',unit:'кг'}]},{items:[{...item,price:'10.00'}]}])
  assert.doesNotMatch(warn([{...oldBill,...patch}]),/Предыдущая закупка/);
for(const patch of [{direction:'income'},{kind:'contract'},{archived:true}])
  assert.doesNotMatch(warn([oldBill],patch),/Предыдущая закупка/);
const docs=[base,{...base,date:'2025-12-31',items:[{...item,price:'8'}],stock:false,paid:'8'},
  {...base,direction:'income',items:[{...item,qty:'0,25',price:'20'}]}, {...base,kind:'contract'}];
const today='2026-01-11';
const s=stats(docs,today);
assert.equal(s.count,3);assert.equal(s.expense,1800);assert.equal(s.income,500);assert.equal(s.balance,-1300);
assert.equal(s.monthExpense,1000);assert.equal(s.monthIncome,500);assert.equal(s.receivable,300);assert.equal(s.payable,800);
assert.equal(s.overdueCount,2);assert.equal(s.overdue,1100);assert.equal(stats(docs,'2026-01-10').overdueCount,0);
assert.equal(s.stock[0].qty,.75);assert.equal(s.prices[0].changePct,25);assert.equal(s.suppliers.length,1);
assert.equal(stats([docs[2]],today).stock[0].qty,-.25);
for(const [q,re] of [['что подорожало за месяц',/\+25 %/],['кто должен нам',/3 ₽/],['склад',/0,75/],['итог за прошлый месяц',/8 ₽/],['ндс',/НДС/],['помощь',/Кому мы должны/],['поставщики',/мастерская/],['товары',/Чай/]])
  assert.match(ask(q,docs,today),re);
assert.doesNotMatch(ask('Кто нам должен?',docs,today),/Мы должны 0/);
const unsafe={...d,notes:'  =HYPERLINK("x")\n@x',supplier:'+123',items:[{...item,name:'<товар> & "цитата"'}],declaredTotal:'',paid:''};
const table=csv([unsafe]);
assert.ok(table.startsWith('\uFEFF'));assert.match(table,/"'=HYPERLINK/);assert.match(table,/"'\+123"/);
const xml=commerceML(unsafe);
assert.ok(!xml.includes('<товар>'));assert.ok(xml.includes('&lt;товар&gt; &amp;'));
assert.match(xml,/ВерсияСхемы="2.05"/);
assert.throws(()=>commerceML({...d,kind:'contract'}));
assert.equal(money(101),'1,01 ₽');
if(process.argv.includes('--xml'))process.stdout.write(commerceML({...d,vatIncluded:false,declaredTotal:''}));
else console.log('PASS ledger: documents, bank checks, duplicate and edit, amounts, VAT, discounts, stock, queries, CommerceML and safe CSV');
