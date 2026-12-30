/* node tests/sales323.cjs — all data are fictional; no network or browser is needed. */
'use strict';
const assert=require('node:assert/strict');
global.window={};
require('../public/biz322/sales323.js');
const {rubles,parseQuotes,prices,stats,duplicates,csv,validate}=window.MangoSales;
const id=n=>n.toString(16).padStart(24,'0');
const day='2026-06-20';
const ad={id:id(1),title:'Кресло',category:'Мебель',city:'Барнаул',status:'listed',price:175050,
  cost:120000,spend:49900,views:90,quotes:[],condition:'',delivery:'',details:'',description:''};
const deal={id:id(2),buyer:'Ирина',contact:'',stage:'won',ad:ad.id,price:ad.price,cost:ad.cost,fee:4321,day,next:'',note:''};
const sales={ads:[ad],deals:[deal]};
assert.equal(validate({}),true);
assert.equal(validate(sales),true);
for(const value of [null,[],{ads:[ad]}, {ads:[ad,ad],deals:[]}, {ads:[],deals:[deal]},
                    {ads:[{...ad,price:0}],deals:[]},{ads:[ad],deals:[{...deal,stage:'toString'}]},
                    {ads:[ad],deals:[{...deal,id:ad.id}]},{ads:[ad],deals:[{...deal,day:'2026-02-29'}]}])
  assert.throws(()=>validate(value));
assert.equal(rubles(' 1 750,50 ₽ '),175050);
assert.equal(rubles('1000000000'),100000000000);
assert.equal(rubles('1.1'),110);
assert.equal(rubles('1\u202f233,04'),123304);
for(const value of ['1e3','1,000','-5','0','25.05.01','24 2','1000000000.01','',null])
  assert.throws(()=>rubles(value,'Цена',true));
const totals=stats(sales).total;
assert.equal(totals.profit,829);
assert.equal(totals.sold,1);
const changed=stats({ads:[{...ad,price:1,cost:1234,status:'archive'}],deals:[deal,{...deal,id:id(3),stage:'lost'}]}).total;
assert.equal(changed.profit,829);
assert.equal(changed.count,2);
assert.equal(changed.revenue,deal.price);
const similar={...ad,id:id(3),title:' КРЕСЛО! '};
assert.equal(duplicates([ad,similar]).size,2);
assert.equal(duplicates([ad,{...similar,status:'archive'}]).size,0);
const {fresh,skipped}=parseQuotes('Источник;Цена;Дата\n"Мебель; ""Центр""";1930,01;2026-06-19\nОкна;1980\nОКНА;1980',[],day);
assert.equal(fresh[0].source,'Мебель; "Центр"');
assert.equal(fresh[1].day,day);
assert.equal(skipped,1);
const known=fresh.map((q,i)=>({...q,id:id(i+5)}));
assert.equal(validate({ads:[{...ad,quotes:known}],deals:[deal]}),true);
assert.deepEqual(prices(known),{min:193001,max:198000,median:195501});
assert.equal(prices([]),null);
assert.equal(parseQuotes('Окна\t1980',known,day).skipped,1);
assert.equal(parseQuotes('"Конкурент, А",20.15',[],day).fresh[0].price,2015);
assert.equal(parseQuotes(csv([['Источник','Цена','Дата'],...known.map(q=>[q.source,q.price/100,q.day])]),known,day).skipped,2);
for(const text of ['Салон;-1','Салон;1;25.05','"Ошибочная строка;8','Нет цены',';15','Источник;цена'])
  assert.throws(()=>parseQuotes(text,[],day));
for(const value of [' =DDE()', '\t-5','+1','@unsafe'])assert.ok(csv([[value]]).includes("'"+value));
console.log('PASS Sales validation, duplicate detection, historical P&L, median, CSV quoting and formula safety.');
