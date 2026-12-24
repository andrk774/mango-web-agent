// Only the local server talks to Telegram. The HTML edition never calls this endpoint.
  let syncState=null,syncBusy=false,repeatSync=false,syncError='',syncBlocked=0;
  const syncURL=standalone?'/archive-sync':'api/archive-sync';
  const syncTimer=isLoopback?setInterval(()=>{
   if(get('sync-link','')||$('syncBox'))syncNow()
  },10000):null;
  const sourcePath=row=>row.original||row.path;
  const fingerprint=row=>row.digest+sourcePath(row);
  const hiddenKey=()=>'hidden-'+get('sync-link','');
  function hideLocal(rows){
   const ignored=new Set(get(hiddenKey(),[]));
   for(const row of rows)ignored.add(fingerprint(row));
   store(hiddenKey(),[...ignored])
  }
  async function syncAPI(op,link='',row=null){
   const headers={'X-Mango':'1','X-Mango-Op':op,'Content-Type':'application/octet-stream'};
   if(link)headers['X-Mango-Link']=link;
   if(op==='get')headers['X-Mango-File']=row.id;
   if(op==='put'){
    headers['X-Mango-File']=row.digest;
    headers['X-Mango-Path']=encodeURIComponent(sourcePath(row))
   }
   const r=await fetch(syncURL,{method:'POST',headers,body:op==='put'?row.file:new Uint8Array(),signal,cache:'no-store'});
   if(r.status===403&&op==='status')return {local:false};
   if(!r.ok)throw Error(r.status===503?'Проверьте место на диске и доступ к архиву.':'Локальный обмен прерван. Проверьте настройки подключения.');
   return op==='get'?r.blob():r.json()
  }
  function showSync(){
   const box=$('syncBox');
   if(!box||signal.aborted)return;
   const state=syncState,activeHere=state?.configured&&state.link===get('sync-link','')&&!!state.enabled;
   const ready=isLoopback&&state?.configured;
   const heading=activeHere?'Синхронизация включена':ready?'Готово к подключению':'Автосинхронизация с Telegram';
   const status=!isLoopback||state?.local===false?'Для автоматического обмена запустите локальный комплект Mango на ПК. Здесь доступны ручной импорт и передача.':
    !state?'Проверка локального подключения…':!ready?'Остановите локальный сервер, запустите Connect-Telegram.cmd и войдите по QR. Затем снова запустите Mango.':
    'Закрытый канал № '+state.channel+' · '+(activeHere?'В очереди · '+state.pending+' · '+(state.synced?'Последний обмен · '+new Date(state.synced*1000).toLocaleString('ru'):'Ожидаю первый обмен'):'Требуется подтверждение в этом браузере.');
   const error=syncError||state?.error;
   const warning=ready&&state.skipped?'Пропущено вложений · '+state.skipped+'. Проверьте размер и контрольную сумму.':'';
   box.className='syncCard stack';
   box.innerHTML=`<div class="line"><h3>${ico('plane')} ${heading}</h3>
    <div class="actions">${activeHere?btn('syncUpdate','Проверить сейчас','mini')+btn('syncOff','Пауза','mini'):ready?btn('syncOn','Включить синхронизацию','tgButton'):!standalone?download():''}</div></div>
    <p id="syncStatus" role="status">${$esc(status)}</p>
    ${error?'<span class="syncError">'+$esc(error)+'</span>':''}
    ${warning?'<span class="syncError">'+$esc(warning)+'</span>':''}
    ${syncBlocked?'<span class="syncError">Не удалось передать · '+syncBlocked+'. Проверьте размер и длину пути.</span>':''}
    ${ready?'<small>Все текущие и новые файлы архива ↔ личный канал. Новые версии сохраняются отдельно. Удаления не переносятся. Файлы до 100 МиБ. Не добавляйте подписчиков.</small>':''}`;
   if(!ready)return;
   click('syncOn',async()=>{
    if(!confirm('Разрешить отправку всех файлов из «Моего архива», включая ранее сохранённые и имена папок, в ваш закрытый канал № '+state.channel+' и загрузку вложений обратно? Telegram хранит их в облаке без сквозного шифрования. Остальные чаты не синхронизируются.'))return;
    await syncAPI('enable',state.link);
    store('sync-link',state.link);syncNow()
   });
   click('syncOff',async()=>{
    await syncAPI('pause',state.link);
    syncNow()
   });
   click('syncUpdate',async()=>{await syncAPI('refresh',state.link);syncNow()})
  }
  async function syncNow(){
   if(!isLoopback||signal.aborted)return;
   if(syncBusy){repeatSync=true;return}
   syncBusy=true;
   let imported=0;
   try{
    const state=syncState=await syncAPI('status');
    syncError='';syncBlocked=0;
    if(!state.enabled||!state.configured||get('sync-link','')!==state.link)return;
    const link=state.link,local=await vaultTx('readonly',r=>r);
    const remote=(await syncAPI('list',link)).files;
    const theirs=new Set(remote.map(fingerprint)),ours=new Set(local.map(fingerprint));
    const hidden=new Set(get(hiddenKey(),[]));
    for(const row of local){
     if(theirs.has(fingerprint(row)))continue;
     if(!row.file.size||row.file.size>100*1024*1024||new TextEncoder().encode(sourcePath(row)).length>760){syncBlocked++;continue}
     await syncAPI('put',link,row)
    }
    for(const row of remote){
     if(ours.has(fingerprint(row))||hidden.has(fingerprint(row)))continue;
     if(!validPath(row.path)||row.length>100*1024*1024)throw Error('Неверные сведения о файле.');
     const blob=await syncAPI('get',link,row),path=row.path;
     const file=new File([blob],path.split('/').at(-1));
     imported+=await saveVault([{path,file}],'Telegram',row)
    }
    syncState=await syncAPI('status')
   }catch(e){
    if(!signal.aborted)syncError=e.name==='TypeError'?'Нет связи с локальным сервером Mango. Повтор через 10 секунд.':e.message
   }finally{
    syncBusy=false;
    if(!signal.aborted){
     showSync();
     if(imported){notice('Из Telegram получено файлов · '+imported);$('body')?.onarchive?.()}
     if(repeatSync){repeatSync=false;setTimeout(syncNow,250)}
    }
   }
  }

