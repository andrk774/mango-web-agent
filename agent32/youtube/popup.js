'use strict';
(async () => {
  const [tab] = await chrome.tabs.query({active:true, currentWindow:true});
  const url = new URL(tab.url || 'about:blank');
  const home = 'https://myactivity.google.com/product/youtube';
  if (url.origin === 'https://myactivity.google.com' && /^\/(?:u\/\d+\/)?product\/youtube\/?$/.test(url.pathname)) {
    await chrome.scripting.executeScript({target:{tabId:tab.id}, files:['history.js']});
    window.close();
    return;
  }
  const open = document.querySelector('button');
  open.hidden = false;
  open.onclick = () => {
    if (['https://www.youtube.com','https://youtube.com','https://m.youtube.com'].includes(url.origin))
      chrome.tabs.update(tab.id,{url:home});
    else chrome.tabs.create({url:home});
    window.close();
  };
})().catch(() => {
  document.querySelector('p').textContent = 'Не удалось открыть панель. Обновите страницу истории Google и повторите.';
});
