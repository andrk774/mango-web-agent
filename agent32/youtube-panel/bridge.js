'use strict';
(()=>{
  if(window!==window.top||location.pathname!=='/agent/')return;
  document.documentElement.dataset.mangoYoutube='panel';
  window.addEventListener('mango-open-youtube',async event=>{
    if(!navigator.userActivation.isActive||typeof event.detail!=='string')return;
    let ok=false;
    try{
      const result=await chrome.runtime.sendMessage({type:'open-youtube',url:event.detail});
      ok=result?.ok===true;
    }catch{delete document.documentElement.dataset.mangoYoutube}
    window.dispatchEvent(new CustomEvent('mango-youtube-result',{detail:ok}));
  });
})();
