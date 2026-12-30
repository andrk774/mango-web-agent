/* Read the ledger from the verified APK or Windows ZIP through stdin, see README. */
'use strict';
const assert=require('node:assert/strict');
const window={};
require('node:vm').runInNewContext(require('node:fs').readFileSync(0,'utf8'),{window});
const {parse,validate,totals,sample}=window.BizLedger;
const d=parse(sample());
const eq=(a,b)=>assert.deepEqual(JSON.parse(JSON.stringify(a)),b);
// A text-layer PDF exported as a bank grid, two identical labels and a stand-alone caption.
const pdfGrid=[
  '## Страница 1','| АО «Учебный банк» | БИК | 040000000 |',
  '| --- | --- | --- |','| Банк получателя | Сч. № | 30101810800000000000 |',
  'ИНН 9900000017  КПП 000001001  Сч. №  40702810600000000000',
  'ООО «Учебная мастерская»','Получатель','Счёт на оплату № Т-901 от 14 мая 2026 г.',
  'Поставщик (Исполнитель): ООО «Учебная мастерская», ИНН 9900000017, КПП 000001001',
  'Покупатель (Заказчик): ООО «Школа примеров», ИНН 0000000000',
  'Срок оплаты: до 28.05.2026','| № | Товары (работы, услуги) | Кол-во | Ед. | Цена | Сумма |',
  '| --- | --- | --- | --- | --- | --- |','| 1 | Бумага А4 | 4 | упак | 385,00 | 1 540,00 |',
  '| 2 | Папка для документов | 10 | шт. | 45,00 | 450,00 |',
  '| 3 | Кофе в зёрнах | 1,5 | кг | 900,00 | 1 350,00 |','| Итого: | 3 340,00 |',
  '| В том числе НДС 20%: | 556,67 |','| Всего к оплате: | 3 340,00 |'
].join('\n');
const bank=parse(pdfGrid);
eq(validate(bank),{errors:[],warnings:[]});
for(const key of ['date','dueDate','supplier','inn','kpp','bik','account','corrAccount'])
  assert.equal(bank[key],d[key],key);
assert.equal(bank.number,'Т-901');assert.equal(bank.items.length,3);assert.equal(totals(bank).vat,55667);
assert.equal(parse('Получатель:ООО «Образец»').supplier,'ООО «Образец»');
assert.equal(parse('Получатель\nСчёт на оплату № 1').supplier,'');
assert.equal(parse(pdfGrid.replace('40702810600000000000','99902810600000000000')).account,'');
assert.equal(parse(pdfGrid.replace('30101810800000000000','301018108000000000001')).corrAccount,'');
assert.equal(parse(pdfGrid+'\nР/с 40702810600000000001').account,'40702810600000000000');
assert.equal(parse('Р/с 40702810600000000001\n'+pdfGrid).account,'40702810600000000001');
console.log('PASS supplier, accounts, document totals and bank grid');
