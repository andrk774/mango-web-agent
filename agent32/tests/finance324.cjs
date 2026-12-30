/* node tests/finance324.cjs — independent formats, currency separation and native round-trip. */
'use strict';
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
if(!global.crypto)global.crypto=crypto.webcrypto;
const oldDoc={id:'1'.repeat(32),rev:'2'.repeat(32),history:[],updated:1,archived:false,source:''};
let snapshot='';
global.window={MangoBiz:{read:()=>snapshot,write:s=>{snapshot=s;return true}}};
require('../public/biz322/ledger.js');
const L=window.BizLedger;
Object.assign(oldDoc,L.parse(L.sample()),{id:'1'.repeat(32)});
delete oldDoc.currency;
const legacy={format:'mango-business-322',docs:[oldDoc],files:[]};
snapshot=JSON.stringify(legacy);
global.BizLedger=L;
require('../public/biz322/store.js');
const store=window.BizStore;
const local=`Hisob-faktura № T-0007
Sana: 2026-11-13
Yetkazib beruvchi: Ustaxona
STIR 123456789
MFO 01001
H/r 20208000999999999999
Mahsulot;Miqdor;Birligi;Narx;Chegirma
Stol;2;dona;1 250 000 so'm;0
Jami: 2 500 000 so'm
To'langan: 500 000 so'm`;
const doc={...L.parse(local),source:''};
assert.equal(doc.currency,'UZS');
assert.equal(doc.date,'2026-11-13');
assert.equal(doc.number,'T-0007');
assert.equal(doc.supplier,'Ustaxona');
assert.equal(doc.inn,'123456789');
assert.equal(doc.bik,'01001');
assert.equal(doc.account,'20208000999999999999');
assert.deepEqual(L.validate(doc).errors,[]);
assert.equal(doc.items[0].unit,'dona');
assert.equal(L.totals(doc).due,200000000);
assert.match(L.commerceML(doc),/<Валюта>UZS<\/Валюта>/);
assert.doesNotMatch(L.commerceML(doc),/<Курс>|<БИК>|>RUB</);
assert.match(L.commerceML(oldDoc),/<Валюта>RUB<\/Валюта>/);
for(const suffix of ['so‘m','soʻm','so’m','сум','сўм','UZS']){
  const bill=L.parse('Деталь 2 шт × 2 000 '+suffix+'\nИтого: 4000 '+suffix);
  assert.equal(bill.currency,'UZS');
  assert.equal(L.totals(bill).total,400000);
}
assert.equal(L.parse('Итого USD 25.00').declaredTotal,'25.00');
assert.equal(L.parse('Итого EUR 25,00').currency,'EUR');
assert.equal(L.parse('Итого 125 сум\nОплачено 10 USD').currency,'');
assert.equal(L.parse('Итого 100 руб.').currency,'RUB');
const invalid=patch=>assert.ok(L.validate({...doc,...patch}).errors.length);
for(const currency of ['CHF','',null,[],1])invalid({currency});
for(const bad of [{paid:'1 ₽'},{country:'RU'},{bik:'100'},{inn:'12345678'},{purchaseId:'x'},
  {purchaseId:'a'.repeat(24),stock:true},{purchaseId:'a'.repeat(24),direction:'income'}])invalid(bad);
const us={...doc,currency:'USD',number:'U-10',country:'UZ',declaredTotal:'20',items:[{...doc.items[0],price:'10'}],paid:'0'};
assert.deepEqual(L.validate(us,[doc]).errors,[]);
assert.doesNotMatch(L.validate(us,[doc]).warnings.join(' '),/цена за/i);
assert.match(L.validate({...us,number:doc.number},[doc]).errors.join(' '),/Дубликат/);
const docs=[oldDoc,doc,us];
assert.throws(()=>L.stats(docs),/валют/);
assert.equal(L.stats(docs,'2026-12-01','UZS').expense,250000000);
assert.equal(L.stats(docs,'2026-12-01','RUB').expense,330000);
assert.equal(L.stats(docs,'2026-12-01','USD').expense,2000);
assert.equal(L.groupedStats(docs).length,3);
assert.match(L.ask('Баланс',docs),/RUB[\s\S]+UZS[\s\S]+USD/);
assert.match(L.csv(docs),/"Валюта"/);
assert.match(L.csv(docs),/"UZS"/);
(async()=>{
  await store.open();
  assert.equal(snapshot,JSON.stringify(legacy));
  assert.equal(JSON.parse(store.backup()).format,'mango-business-322');
  const saved=await store.save('docs',{...doc,purchaseId:'a'.repeat(24)});
  await store.open();
  assert.equal(store.data.docs[0].purchaseId,saved.purchaseId);
  assert.equal(store.data.docs[0].currency,'UZS');
  assert.deepEqual(store.data.docs[1],oldDoc);
  const backup=JSON.parse(store.backup());
  assert.equal(backup.format,'mango-business-324');
  snapshot=JSON.stringify(legacy);
  await store.open();
  await store.mergePlan(backup).apply();
  assert.equal(store.data.docs[0].currency,'UZS');
  assert.equal(store.mergePlan(backup).stats.added,0);
  const dirty=JSON.parse(snapshot);
  dirty.docs[0].stock=true;
  assert.throws(()=>store.mergePlan(dirty),/склад/);
  if(process.argv.includes('--snapshot'))return process.stdout.write(snapshot);
  console.log('PASS legacy RUB, Uzbek extraction, USD/EUR, separate financial totals, XML, CSV, orders and backup');
})().catch(err=>{console.error(err);process.exitCode=1});
