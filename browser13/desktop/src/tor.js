'use strict';
(()=>{
  const card=document.querySelector('#torCard');
  const status=card.querySelector('[role=status]'),location=card.querySelector('output');
  const button=op=>card.querySelector('[data-tor='+op+']');
  const actions=card.querySelectorAll('button[data-tor]');
  const transfer=card.querySelector('.tor-transfer'),meter=transfer.querySelector('progress');
  const cancel=transfer.querySelector('button');
  let busy=false,found=false;
  window.mango.listen((topic,n)=>{
    if(topic!=='torProgress'||!busy)return;
    transfer.hidden=false;
    meter.value=n;
    cancel.disabled=n===100;
    status.textContent=n===0?'Проверяю выпуск Tor Project…':n===100?'Файл проверен':'Загружаю Tor Browser · '+n+'%';
  });
  cancel.addEventListener('click',async()=>{
    cancel.disabled=true;
    try{await window.mango.call('tor','cancel');}
    catch{status.textContent='Не удалось отменить загрузку.';cancel.disabled=false;}
  });
  async function manage(op){
    if(busy)return;
    busy=true;
    actions.forEach(b=>b.disabled=true);
    status.textContent=op==='start'?'Ожидаю запуска…':op==='get'?'Выберите папку для загрузки…':'Проверяю установку…';
    try{
      const result=await window.mango.call('tor',op);
      found=result.found;
      location.textContent=result.path;
      location.hidden=!found;
      button('forget').hidden=!result.saved;
      button('start').hidden=!found;
      button('get').hidden=found||!result.package;
      if(result.package)button('get').textContent='Скачать Tor Browser '+result.package.version+' · '+result.package.mb+' МБ';
      status.textContent=result.message||(result.started?'Запуск запрошен. Проверьте подключение в окне Tor Browser.':
        found?'Приложение найдено':'Укажите папку установленного Tor Browser или скачайте его с сайта проекта.');
    }catch(e){
      status.textContent=e.message.replace(/^Error invoking remote method '.*?': Error: /,'');
    }finally{
      transfer.hidden=true;
      actions.forEach(b=>b.disabled=false);
      button('start').disabled=!found;
      busy=false;
    }
  }
  for(const btn of actions)btn.addEventListener('click',()=>manage(btn.dataset.tor));
  const settings=document.getElementById('settings');
  document.getElementById('torAccess').addEventListener('click',()=>{
    document.querySelector('#rail [data-act=settings]').click();
    if(settings.hidden)return;
    card.scrollIntoView({block:'start'});card.focus({preventScroll:true});
  });
  document.querySelector('#rail [data-act=settings]').addEventListener('click',()=>{
    if(!settings.hidden)manage('status');
  });
})();
