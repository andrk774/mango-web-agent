'use strict';
(()=>{
 let suiteKey='',mounted,finish;
 const notice=t=>{$('exportNotice').textContent=t;clearTimeout(notice.timer);notice.timer=setTimeout(()=>$('exportNotice').textContent='',6200)};
 window.finishExport373=result=>{
  if(!finish)return;
  const resolve=finish;finish=null;
  notice(result===1?'Файл сохранён':result===0?'Сохранение отменено':'Не удалось записать файл. Проверьте формат и свободное место.');
  resolve(result===1,result)
 };
 window.captureDesk378=profile=>new Promise((resolve,reject)=>{
  if(finish||guardJob||document.hidden){reject(Error('Дождитесь завершения сохранения.'));return}
  const done=(ok,status)=>status<0?reject(Error('Не удалось записать снимок. Проверьте свободное место.')):resolve(ok);
  finish=done;
  native('capture378',{profile}).catch(e=>{if(finish===done){finish=null;reject(e)}});
 });
 window.mangoSaveFile=async(name,value,mime='text/plain')=>{
  if(finish||guardJob||document.hidden)return false;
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
  if(typeof window.MangoPost?.openMotion!=='function')return notice('Откройте студию в Mango Почте 1.8');
  if(script.length>6000)return notice('Для анимации выберите текст до 6000 знаков');
  if(!state)return notice('Дождитесь загрузки профиля');
  MangoPost.openMotion(script,selected||'')
 };
 $('openMotion').onclick=()=>openMotion374('');
 $('openForma').onclick=()=>{
  if(!state)return notice('Дождитесь загрузки профиля');
  if(typeof window.MangoPost?.openForma!=='function')return notice('Откройте Forma 3D в Mango Почте 1.8');
  MangoPost.openForma(selected||'')
 };
 const guardRoot=$('guard376');
 const profile=()=>selected||'local';
 let activeGuard,guardJob;
 function closeGuard(){
  if(!activeGuard)return;
  const old=activeGuard;activeGuard=null;
  guardRoot.hidden=true;guardRoot.replaceChildren();
  document.body.classList.remove('guard-open');
  for(const el of old.behind)el.inert=false;
  if(old.focus?.isConnected)old.focus.focus({preventScroll:true})
 }
 window.openGuard376=async(text='',file=null)=>{
  if(activeGuard)return;
  if(!state)return notice('Дождитесь загрузки профиля');
  const session={profile:profile(),focus:document.activeElement,behind:document.querySelectorAll('body>main,body>header')};
  activeGuard=session;
  for(const el of session.behind)el.inert=true;
  document.body.classList.add('guard-open');
  guardRoot.hidden=false;guardRoot.focus({preventScroll:true});guardRoot.scrollTop=0;
  try{
   await window.MangoGuard376.open({root:guardRoot,profile:session.profile,text,file,
    close(){if(activeGuard===session)closeGuard()}
   })
  }catch(e){
   if(activeGuard===session){window.MangoGuard376?.lock?.();closeGuard();notice('Не удалось открыть раздел защиты. Обновите Mango Почту.')}
  }
 };
 $('openGuard').onclick=()=>openGuard376();
 window.guardExportDone376=result=>{
  if(!guardJob?.resolve)return;
  if(result<0)guardJob.reject(Error('Не удалось записать файл. Проверьте доступ и свободное место.'));
  else guardJob.resolve(result===1)
 };
 window.saveGuard376=async(name,blob)=>{
  const message='Не удалось подготовить копию. Проверьте имя файла, разрешения и свободное место.';
  if(guardJob||finish)throw Error('Дождитесь завершения сохранения.');
  if(!(blob instanceof Blob)||blob.size>32*1024*1024)throw Error('Предел экспорта — 32 МиБ.');
  const native=window.MangoPost,chunk=96*1024;
  if(!native?.guardStart?.(String(name),blob.size))throw Error(message);
  guardJob={};
  const owner=activeGuard;
  try{
   for(let i=0;i<blob.size;i+=chunk){
    const bytes=new Uint8Array(await blob.slice(i,i+chunk).arrayBuffer());
    if(owner!==activeGuard)throw Error('Закрыт профиль защиты.');
    let part='';
    for(let j=0;j<bytes.length;j+=8192)part+=String.fromCharCode(...bytes.subarray(j,j+8192));
    if(!native.guardChunk(btoa(part)))throw Error(message);
   }
   return await new Promise((resolve,reject)=>{
    guardJob={resolve,reject};
    if(!native.guardFinish())throw Error(message)
   })
  }catch(e){native.guardAbort();throw e}
  finally{guardJob=null}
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
  window.MangoDesk378?.navigate(currentArea,profile());
  if(activeGuard&&activeGuard.profile!==profile()){
   try{window.MangoGuard376?.lock?.()}finally{closeGuard()}
  }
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
  if(activeGuard){
   try{
    if(typeof window.MangoGuard376?.back==='function')window.MangoGuard376.back();
    else closeGuard()
   }catch(e){closeGuard()}
   return true
  }
  if(window.MangoDesk378?.back())return true;
  if(!$('compose').hidden){$('close').click();return true}
  if(currentArea!=='mail'){showArea373('mail');return true}
  return false
 };
 window.draft373=(title,body)=>{
  if(!title||!body||title.length>150||body.length>12000)throw Error('Укажите тему до 150 символов и текст до 12 000 символов.');
  openEditor({title,body,node:selected});
 };
})();
