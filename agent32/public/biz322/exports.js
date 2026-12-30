(function(){
'use strict';
const L=BizLedger;
const kinds={invoice:'Счёт',receipt:'Чек',act:'Акт',delivery:'Накладная',contract:'Договор'};
async function base64(blob){
  const bytes=new Uint8Array(await blob.arrayBuffer()),chunks=[];
  for(let i=0;i<bytes.length;i+=24576)chunks.push(btoa(String.fromCharCode(...bytes.subarray(i,i+24576))));
  return chunks.join('');
}
async function save(name,content){
  name=name.replace(/[\\/:*?"<>|\x00-\x1F]/g,'_').replace(/^\.+/,'');
  if(name.length>100)name=name.slice(0,85)+name.slice(-14);
  const blob=content instanceof Blob?content:new Blob([content],{type:'text/plain;charset=utf-8'});
  if(BizStore.native){
    if(blob.size>24*1024*1024)throw Error('Файл больше 24 МиБ. Сохраните документы по отдельности.');
    if(!window.MangoBiz.save(name,await base64(blob)))throw Error('Сохранение недоступно. Закройте предыдущий диалог.');
  }else{
    const a=document.createElement('a'),url=URL.createObjectURL(blob);
    a.download=name;a.href=url;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
  }
}
async function pdf(title,lines){
  const doc=new window.jspdf.jsPDF({compress:true});
  const font=await fetch('print/DejaVuSans.ttf');
  if(!font.ok)throw Error('Не удалось прочитать шрифт отчёта.');
  doc.addFileToVFS('DejaVuSans.ttf',await base64(await font.blob()));
  doc.addFont('DejaVuSans.ttf','DejaVu','normal');doc.setFont('DejaVu');
  let y;
  function header(){
    y=30;
    doc.setFontSize(10).setTextColor(17,103,79).text('Mango Business    /    '+title,16,16);
    doc.text(String(doc.getNumberOfPages()),194,16,{align:'right'});
    doc.setDrawColor(193,210,199).line(16,21,194,21);
    doc.setTextColor(20,46,45).setFontSize(10);
  }
  header();
  for(const line of lines){
    for(const s of doc.splitTextToSize(String(line).replace(/\u00a0|\u202f/g,' '),176)){
      if(y>282){
        if(doc.getNumberOfPages()>=400)throw Error('Отчёт больше 400 страниц. Выберите Excel или CSV.');
        doc.addPage();header();
      }
      doc.text(s,16,y);y+=5.5;
    }
    y+=1.4;
  }
  return doc.output('blob');
}
function details(d){
  const t=L.totals(d),code=L.currency(d),money=n=>L.money(n,code);
  return [kinds[d.kind]+' № '+d.number+' от '+d.date+'   ·   '+d.supplier+'   ·   '+code,
    [d.inn&&'ИНН '+d.inn,d.kpp&&'КПП '+d.kpp,d.bik&&(L.region(d)==='UZ'?'МФО ':'БИК ')+d.bik,d.account&&'Р/с '+d.account,d.corrAccount&&'К/с '+d.corrAccount].filter(Boolean).join('   '),
    ...d.items.map((i,n)=>`${n+1}. ${i.name}   ${i.qty} ${i.unit} × ${i.price} ${code}   Скидка ${i.discount||0} ${code}   Сумма ${money(L.line(i).total)}`),
    d.kind==='contract'?'Вне финансового учёта':(d.direction==='income'?'Доход':'Расход')+'    '+money(t.total)+'    НДС '+money(t.vat)+'    Оплачено '+money(t.paid)+'    Остаток '+money(t.due),
    d.purchaseId&&'Заказ '+d.purchaseId,d.dueDate&&'Срок оплаты '+d.dueDate,d.notes,' '].filter(Boolean);
}
async function report(type,docs,single=false){
  if(!docs.length)throw Error('Нет записей для выгрузки.');
  const first=docs[0],name=single?kinds[first.kind]+'-'+(first.number||first.date):'Mango-Реестр';
  if(type==='xml')return save(name+'.xml',L.commerceML(first));
  if(type==='csv')return save(name+'.csv',L.csv(docs));
  if(type==='md')return save(name+'.md','# '+details(first).join('\n\n'));
  if(type==='pdf'){
    const head=single?[]:L.groupedStats(docs).map(s=>s.currency+'    Доходы '+L.money(s.income,s.currency)+
      '    Расходы '+L.money(s.expense,s.currency)+'    Баланс '+L.money(s.balance,s.currency)).concat(' ');
    return save(name+'.pdf',await pdf(single?'Карточка документа':'Реестр документов',head.concat(docs.flatMap(details))));
  }
  const rows=[['Дата','Тип','Номер','Контрагент','ИНН','Операция','До скидок','Скидка','НДС','Сумма','Оплачено','Остаток','Срок','Позиции','Комментарий','Валюта','Страна реквизитов','Код заказа']];
  for(const d of docs){
    const t=L.totals(d),contract=d.kind==='contract';
    rows.push([d.date,kinds[d.kind],d.number,d.supplier,d.inn,contract?'':d.direction==='income'?'Доход':'Расход',
      ...[t.subtotal,t.discount,t.vat,t.total,t.paid,t.due].map(v=>contract?'':v/100),d.dueDate,
      d.items.map(i=>i.name+' × '+i.qty+' '+i.unit).join(' / '),d.notes,L.currency(d),L.region(d),d.purchaseId||'']);
  }
  return save(name+'.xlsx',await BizConvert.xlsx(rows,'Документы'));
}
window.BizExport={save,report,kinds};
})();
