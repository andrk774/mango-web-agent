'use strict';
const el=id=>document.getElementById(id);
let session=null,chosen=[],busy=false;
const tabs=()=>chrome.tabs.query({active:true,currentWindow:true});
const reset=()=>{
  session=null;chosen=[];
  el('items').hidden=false;el('items').replaceChildren();el('origin').textContent='';
  el('actions').hidden=el('confirm').hidden=true;
  el('review').hidden=false;el('review').disabled=true;
  el('selection').textContent='';
};
function message(text){el('status').textContent=text;}
async function run(task){
  if(busy)return;
  busy=true;
  el('scan').disabled=el('cancel').disabled=el('erase').disabled=true;
  try{await task();}catch{
    reset();
    message('Операция прервана. Закройте окно и снова откройте расширение на нужной HTTPS-вкладке.');
  }finally{
    busy=false;
    el('scan').disabled=el('cancel').disabled=el('erase').disabled=false;
  }
}
function resultOf(list){
  if(list.length!==1||list[0].frameId!==0||!list[0].documentId||!list[0].result)throw Error();
  return list[0];
}
function changed(){
  chosen=session.items.filter((item,index)=>item.stamp&&el('i'+index).checked);
  el('review').disabled=!chosen.length;
  el('review').textContent='Проверить выбор · '+chosen.length;
}
function labelOf(item){
  return !item.key||item.key.length>180||/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(item.key)
    ?'Нестандартное имя':item.key;
}
el('scan').onclick=()=>run(async()=>{
  reset();message('Проверка…');
  const [tab]=await tabs();
  const page=new URL(tab.url);
  if(page.protocol!=='https:'||page.username||page.password){
    message('Перейдите на внешнюю HTTPS-страницу.');return;
  }
  const salt=crypto.randomUUID();
  const {documentId,result}=resultOf(await chrome.scripting.executeScript({
    target:{tabId:tab.id,frameIds:[0]},world:'ISOLATED',func:inspectSite,args:[tab.url,salt]
  }));
  if(result.error){message(result.error);return;}
  if(result.origin!==page.origin)throw Error();
  session={documentId,tabId:tab.id,url:tab.url,salt,items:result.items};
  el('origin').textContent=result.origin;
  let previous='';
  result.items.forEach((item,i)=>{
    if(previous!==item.type){
      const heading=document.createElement('h2');heading.textContent=previous=item.type;el('items').append(heading);
    }
    const row=document.createElement('label'),input=document.createElement('input'),name=document.createElement('bdi');
    input.id='i'+i;input.type='checkbox';input.disabled=!item.stamp;input.checked=false;
    input.onchange=changed;
    name.textContent=labelOf(item)+(item.stamp?'':' · защищено');
    row.append(input,name);el('items').append(row);
  });
  const count=result.items.filter(i=>i.stamp).length;
  el('actions').hidden=!count;
  message(!result.items.length?'Хранилища пусты.':count?'Отметьте нужные записи. Отмеченных по умолчанию нет.':'Все записи защищены.');
  changed();
});
el('review').onclick=()=>{
  if(!chosen.length||busy)return;
  el('selection').textContent=el('origin').textContent+'\n'+chosen.map(i=>i.type+' · '+labelOf(i)).join('\n');
  el('items').hidden=el('review').hidden=true;
  el('confirm').hidden=false;
  message('Изменения затронут все вкладки этого источника, кроме сеансовых настроек.');
};
el('cancel').onclick=()=>{
  el('items').hidden=el('review').hidden=false;el('confirm').hidden=true;
  message('Удаление отменено.');
};
el('erase').onclick=()=>run(async()=>{
  if(!session||el('confirm').hidden||!chosen.length)throw Error();
  const [tab]=await tabs();
  if(tab.id!==session.tabId||tab.url!==session.url||tab.pendingUrl)throw Error();
  const {documentId,result}=resultOf(await chrome.scripting.executeScript({
    target:{tabId:tab.id,documentIds:[session.documentId]},world:'ISOLATED',func:inspectSite,
    args:[session.url,session.salt,chosen]
  }));
  if(documentId!==session.documentId)throw Error();
  reset();
  message('Удалено записей · '+result.removed+'. '+(result.error||'Проверьте вкладку повторно.'));
});
