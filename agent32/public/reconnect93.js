'use strict';
(() => {
  const get=id=>document.getElementById(id);
  const status=get('status'), retry=get('retry');
  const tools=['routers','android','office9'];
  let delay=2000,timer,active=false,leaving=false;
  function target(){
    const key=location.hash.slice(1);
    if(key.startsWith('plugins/')&&tools.includes(key.slice(8))){
      leaving=true;
      return location.replace('./router-offline.html'+location.hash);
    }
    const tg=key==='personal-telegram';
    get('reconnect-title').textContent=tg?'Личный Telegram':key==='browser'?'Браузер Mango':'Связь с Mango прервалась';
    get('hint').textContent=tg?'Сервер Mango недоступен. Когда связь вернётся, откроем личный профиль на этом устройстве. Сбрасывать вход не нужно.':'Когда сервер ответит, откроем запрошенный раздел автоматически.';
    retry.href='./'+location.search+location.hash;
  }
  async function check(manual=false){
    if(active||leaving||document.hidden&&!manual)return;
    clearTimeout(timer);
    active=true;
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),4500);
    let auth=false;
    try{
      if(!navigator.onLine&&!manual)throw Error();
      status.textContent='Проверяем подключение…';
      const r=await fetch('./api/ready',{cache:'no-store',redirect:'manual',headers:{'X-Mango':'1'},signal:controller.signal});
      auth=r.type==='opaqueredirect'||[401,403].includes(r.status);
      if(r.ok&&r.headers.get('Content-Type')?.startsWith('application/json')&&(await r.json()).mango===true){
        leaving=true;
        status.textContent='Связь восстановлена';
        if(location.pathname.endsWith('/offline.html'))location.replace(retry.href);
        else location.reload();
        return;
      }
    }catch{}finally{clearTimeout(timeout);active=false}
    if(auth){
      status.textContent='Откройте Mango снова и подтвердите доступ к облаку.';
      retry.onclick=null;
      retry.textContent='Открыть Mango';
      retry.href='./?reconnect=1'+location.hash;
      return;
    }
    const msg=navigator.onLine?'Сервер пока не отвечает.':'Нет сети.';
    status.textContent=msg+' Следующая проверка через '+delay/1000+' с.';
    timer=setTimeout(()=>check(),delay);
    delay=Math.min(delay*2,30000);
  }
  retry.onclick=e=>{e.preventDefault();delay=2000;check(true)};
  window.addEventListener('online',()=>{delay=2000;check()});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)check()});
  window.addEventListener('hashchange',target);
  window.addEventListener('pageshow',e=>{if(e.persisted){leaving=false;check()}});
  target();
  check();
})();
