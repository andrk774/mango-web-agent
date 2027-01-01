/* Mango Mail 2.3 — native, explicitly-selected packages and links between installed apps. */
'use strict';
(()=>{
 const host=$('center383');
 let center,owner,active=false,dialog,inspecting=false;
 const text=value=>String(value).replace(/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,'�');
 function add(parent,tag,value,cls=''){
  const el=document.createElement(tag);
  if(value!==null)el.textContent=text(value);
  el.className=cls;parent.append(el);return el
 }
 function report({candidate:a,installed:b,size,sha256,deviceSdk,matched},name){
  dialog?.close();
  const panel=document.createElement('dialog');dialog=panel;panel.id='apk383';
  panel.setAttribute('aria-labelledby','apk383title');
  const header=add(panel,'div',null,'apk-header');
  add(header,'h2','Проверка APK').id='apk383title';
  const close=add(header,'button','Закрыть');
  close.onclick=()=>panel.close();
  panel.onclose=()=>{if(dialog===panel)dialog=null;panel.remove()};
  if(matched)add(panel,'p','Размер и SHA-256 совпали с записью «'+name+'».','apk-ok');
  add(panel,'strong',a.id);
  add(panel,'p','Файл · '+a.version+' (код '+a.code+') · '+(size/1024/1024).toFixed(2)+' МиБ');
  if(a.minSdk>deviceSdk)add(panel,'p','Нужен Android API '+a.minSdk+' или выше. На устройстве API '+deviceSdk+'.','apk-alert');
  if(b){
   add(panel,'p','Установлено · '+b.version+' (код '+b.code+')');
   // Android versionCode can have a high 32-bit part. Compare positive decimal strings exactly.
   const older=a.code.length!==b.code.length?a.code.length<b.code.length:a.code<b.code;
   add(panel,'p',a.code===b.code?'Коды версий совпадают.':older?'В файле более старая версия.':'В файле более новая версия.',older?'apk-alert':'');
   const same=JSON.stringify(a.signers)===JSON.stringify(b.signers);
   add(panel,'p',same?'Сертификаты подписантов совпадают.':
    'Сертификаты подписантов различаются. Проверьте источник и возможную смену ключа. Не удаляйте установленное приложение.',same?'apk-ok':'apk-alert');
  } else add(panel,'p','Android не показал установленный пакет. Он может отсутствовать или быть скрыт системой.');
  function permissions(label,names,expanded){
   const block=add(panel,'details',null);
   add(block,'summary',label+' · '+names.length);
   block.open=expanded&&names.length>0;
   const list=add(block,'ul',null);
   for(const p of names)add(list,'li',p);
  }
  if(b){
   const before=new Set(b.permissions),after=new Set(a.permissions);
   permissions('Новые разрешения',a.permissions.filter(p=>!before.has(p)),true);
   permissions('Убраны из запроса',b.permissions.filter(p=>!after.has(p)),false)
  }
  permissions('Все запрошенные разрешения',a.permissions,false);
  const fingerprints=add(panel,'details',null);
  add(fingerprints,'summary','Контрольные суммы SHA-256');
  add(fingerprints,'p','Файл APK');add(fingerprints,'code',sha256);
  for(const [title,info] of [['Сертификаты файла',a],['Сертификаты приложения',b]]){
   if(!info)continue;
   add(fingerprints,'p',title);
   for(const digest of info.signers)add(fingerprints,'code',digest);
  }
  add(panel,'p','Сравнение метаданных не гарантирует безопасность, совместимость или сохранность данных. APK не устанавливался.');
  document.body.append(panel);panel.showModal()
 }
 async function open(key,item){
  if(!active||owner!==epoch380||document.hidden)throw Error('Вернитесь в выбранный профиль.');
  const profile=selected||'local',epoch=epoch380;
  switch(key){
   case 'mail':case 'business':case 'desk':
    showArea373({mail:'mail',business:'biz',desk:'desk378'}[key]);return;
   case 'guard':return openGuard376();
   case 'video':case 'motion':case 'forma':
    $({video:'openVideo',motion:'openMotion',forma:'openForma'}[key]).click();return;
   case 'messenger':case 'atlas':
    return native('partner383',{profile,key});
   case 'apk':{
    if(inspecting)throw Error('Дождитесь завершения проверки APK.');
    const request={profile};
    if(item!=null){
     if(!/^[0-9a-f]{64}$/i.test(item.sha256)||!Number.isSafeInteger(item.size)||item.size<1||item.size>512*1024**2)
      throw Error('Нужны SHA-256 и размер APK от 1 байта до 512 МиБ.');
     request.catalog={sha256:item.sha256,size:item.size};
    }
    inspecting=true;
    try{
     const result=await native('apk383',request);
     if(!result.cancelled&&active&&owner===epoch)
      report(result,item?.name||'Каталог');
     return result
    }finally{inspecting=false}
   }
   default:throw Error('Этот раздел недоступен на телефоне.')
  }
 }
 window.mobileCenter383={
  navigate(area){
   const visible=area==='center383';
   if(active&&(!visible||owner!==epoch380)){
    dialog?.close();center?.suspend();active=false
   }
   if(!visible)return;
   if(!center||owner!==epoch380){
    center?.destroy?.();
    owner=epoch380;
    host.replaceChildren();
    center=window.MangoCenter383.mount(host,{mobile:true,open})
   }
   active=true;
  },
  back(){
   if(!dialog?.open)return false;
   dialog.close();return true
  }
 };
})();
