'use strict';
(()=>{
 let suiteKey='',mounted,finish;
 const notice=t=>{$('exportNotice').textContent=t;clearTimeout(notice.timer);notice.timer=setTimeout(()=>$('exportNotice').textContent='',6200)};
 window.finishExport373=result=>{
  if(!finish)return;
  const resolve=finish;finish=null;
  notice(result===1?'Файл сохранён':result===0?'Сохранение отменено':'Не удалось записать файл. Проверьте формат и свободное место.');
  resolve(result===1)
 };
 window.mangoSaveFile=async(name,value,mime='text/plain')=>{
  if(finish||document.hidden)return false;
  const file=value instanceof Blob?value:new Blob([value],{type:mime});
  if(file.size>24*1024*1024){notice('Для экспорта выберите файл до 24 МиБ');return false}
  if(!confirm('Сохранить «'+name+'» на устройстве?'))return false;
  return new Promise(resolve=>{
   finish=resolve;
   const reader=new FileReader();
   reader.onerror=()=>finishExport373(-1);
   reader.onload=()=>{try{MangoPost.saveFile(String(name),reader.result.split(',')[1])}catch{finishExport373(-1)}};
   reader.readAsDataURL(file)
  })
 };
 // Detached anchors are common in export helpers. Start reading before the URL is revoked.
 const link=a=>{
  if(!a.hasAttribute('download')||!(/^(blob:|data:)/.test(a.href)))return false;
  const name=a.download;
  fetch(a.href).then(v=>v.blob()).then(b=>mangoSaveFile(name,b)).catch(()=>notice('Файл недоступен'));return true
 };
 const click=HTMLAnchorElement.prototype.click;
 HTMLAnchorElement.prototype.click=function(){if(!link(this))click.call(this)};
 document.addEventListener('click',e=>{const a=e.target.closest('a[download]');if(a&&link(a))e.preventDefault()},true);
 window.openMotion374=script=>{
  if(typeof window.MangoPost?.openMotion!=='function')return notice('Откройте студию в Mango Почте 1.5.1');
  if(script.length>6000)return notice('Для анимации выберите текст до 6000 знаков');
  if(!state)return notice('Дождитесь загрузки профиля');
  MangoPost.openMotion(script,selected||'')
 };
 $('openMotion').onclick=()=>openMotion374('');
 $('openForma').onclick=()=>{
  if(!state)return notice('Дождитесь загрузки профиля');
  if(typeof window.MangoPost?.openForma!=='function')return notice('Откройте Forma 3D в Mango Почте 1.5.1');
  MangoPost.openForma(selected||'')
 };
 window.currentArea='mail';
 window.showArea373=area=>{
  if(!state)return;
  window.currentArea=area;
  for(const btn of document.querySelectorAll('#areas button')){
   const active=btn.dataset.area===area;
   btn.setAttribute('aria-pressed',String(active));$(btn.dataset.area).hidden=!active;
   if(active)$('areaTitle').textContent=btn.firstChild.textContent.trim()
  }
  $('error').textContent='';refreshMobile();
 };
 window.refreshMobile=()=>{
  if(!state)return;
  const ns='mango373:mobile:'+(selected||'local');
  if(suiteKey&&suiteKey!==ns){
   if(typeof mounted==='function')mounted();else mounted?.destroy?.();
   $('suite').replaceChildren();suiteKey=''
  }
  if(currentArea==='suite'&&suiteKey!==ns){
   if(typeof window.mountSuite373!=='function'){$('suite').textContent='Модули не включены в эту сборку.';return}
   mounted=window.mountSuite373($('suite'),'mobile',ns);suiteKey=ns
  }
  window.mobileBusinessRefresh?.(ns);
 };
 for(const btn of document.querySelectorAll('#areas button'))btn.onclick=()=>showArea373(btn.dataset.area);
 window.back373=()=>{
  if(!$('compose').hidden){$('close').click();return true}
  if(currentArea!=='mail'){showArea373('mail');return true}
  return false
 };
 window.draft373=(title,body)=>{
  if(!title||!body||title.length>150||body.length>12000)throw Error('Укажите тему до 150 символов и текст до 12 000 символов.');
  openEditor({title,body,node:selected});
 };
})();
