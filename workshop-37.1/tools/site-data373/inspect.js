'use strict';
// A single self-contained function runs only in the main frame's isolated world.
// No page contents or storage values are returned to the popup.
async function inspectSite(expectedURL, salt, selected = null) {
  const error = message => { throw new Error(message); };
  const protectedName = /mango|манго|auth|token|session|identit|passw|private|secret|login|bearer|access|cookie|account|profile|credential|secure|refresh|csrf|oauth|jwt|vault|sso|user|парол|токен|учет|профил/i;
  const unsafeHost = /(^|\.)(localhost|local|internal|lan|localdomain|home|corp|intranet|private|test|onion|invalid|alt|arpa|example|nip\.io|sslip\.io|lvh\.me|localtest\.me|localhost\.direct)$/i;
  const maxBytes = 12*1024*1024;
  let consumed = 0, removed = 0;
  const safeKey = key => key.length>0 && key.length<=180 && !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(key);
  const normal = key => key.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
  const mango = key => /mango|манго/.test(normal(key));
  const same = () => {
    if (window.top !== window || location.href !== expectedURL || document.visibilityState !== 'visible')
      error('Вкладка изменилась. Выполните проверку заново.');
  };
  const hash = async data => {
    const bytes = typeof data==='string' ? new TextEncoder().encode(data) : data;
    const digest = await crypto.subtle.digest('SHA-256',bytes);
    return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
  };
  // Deliberately support only unambiguous presentation preferences, never application state.
  function preference(key,value) {
    if (!safeKey(key) || protectedName.test(normal(key)) || typeof value!=='string')return false;
    if (/^(?:ui[.:-])?(theme|color[-_]?scheme|appearance|mode)$/i.test(key))
      return /^(light|dark|system|auto|high-contrast|default)$/i.test(value);
    if (/^(?:ui[.:-])?(lang|locale|language)$/i.test(key))return /^[a-z]{2,3}([-_][A-Z]{2})?$/.test(value);
    return /^(?:ui[.:-])?(dark[-_]?mode|sidebar[-_]?collapsed|compact|reduced[-_]?motion|show[-_]?tips)$/i.test(key)
      && /^(true|false|0|1)$/.test(value);
  }
  function storageRows() {
    const list=[];
    for(const [type,store] of [['localStorage',localStorage],['sessionStorage',sessionStorage]]){
      if(store.length>500)error('Слишком много ключей для безопасной проверки.');
      for(let i=0;i<store.length;i++)list.push({type,key:store.key(i),store});
    }
    return list;
  }
  function guard(rows,names){
    if([...rows.map(x=>x.key),...names].some(mango))
      error('Обнаружены данные Mango. Очистка запрещена.');
  }
  async function snapshot(name) {
    if(!safeKey(name)||protectedName.test(normal(name))||!await caches.has(name))return null;
    const cache=await caches.open(name);
    const requests=await cache.keys();
    if(!requests.length||requests.length>80)return null;
    const list=[];
    for(const req of requests){
      const u=new URL(req.url);
      if(u.origin!==location.origin||req.method!=='GET'||u.search||u.hash||u.username||u.password||
         protectedName.test(normal(decodeURIComponent(u.pathname)))||
         !/\.(css|woff2?|png|jpe?g|webp|gif|avif|ico)$/i.test(u.pathname)||
         req.headers.has('authorization')||req.headers.has('cookie'))return null;
      const res=await cache.match(req);
      if(!res||res.status!==200||res.redirected||res.url!==req.url||res.headers.has('vary')||
         !/^(text\/css|font\/woff2?|image\/(png|jpeg|webp|gif|avif|x-icon|vnd\.microsoft\.icon))$/i.test((res.headers.get('content-type')||'').split(';')[0]))return null;
      const reader=res.body?.getReader();
      if(!reader)return null;
      const chunks=[];
      while(true){
        const {value,done}=await reader.read();
        if(done)break;
        consumed+=value.byteLength;
        if(consumed>maxBytes){await reader.cancel();return null;}
        chunks.push(value);
      }
      list.push([u.href,[...req.headers],[...res.headers],await hash(await new Blob(chunks).arrayBuffer())]);
    }
    return hash(JSON.stringify([salt,list]));
  }
  try{
    same();
    const url=new URL(expectedURL),host=url.hostname;
    if(url.protocol!=='https:'||url.username||url.password||url.origin!==location.origin||
       !/^(?:[a-z0-9-]+\.)+[a-z]{2,63}$/.test(host)||unsafeHost.test(host)||mango(host)||host.includes('xn--')||
       /(?:^|[.-])(?:127|10|169[.-]254|192[.-]168|172[.-](?:1[6-9]|2\d|3[01]))(?:[.-]|$)/.test(host))
      error('Доступны только внешние HTTPS-сайты. Локальные адреса и Mango защищены.');
    const rows=storageRows(),names=await caches.keys();
    guard(rows,names);
    if(names.length>60)error('Слишком много кэшей для безопасной проверки.');
    const items=[];
    for(const {type,key,store} of rows){
      if(selected&&!selected.some(s=>s.type===type&&s.key===key))continue;
      let stamp=null;
      if(safeKey(key)&&/^(ui[.:-])?(theme|color[-_]?scheme|appearance|mode|lang|locale|language|dark[-_]?mode|sidebar[-_]?collapsed|compact|reduced[-_]?motion|show[-_]?tips)$/i.test(key)){
        const value=store.getItem(key);
        if(preference(key,value))stamp=await hash(salt+value);
      }
      items.push({type,key,stamp});
    }
    for(const key of names){
      if(selected&&!selected.some(s=>s.type==='Cache Storage'&&s.key===key))continue;
      let stamp=null;
      try{stamp=await snapshot(key);}catch{/* Unreadable content remains locked. */}
      items.push({type:'Cache Storage',key,stamp});
    }
    same();
    if(!selected)return {items,origin:url.origin};
    const changed=()=>error('Данные изменились. Повторите проверку.');
    if(!selected.length||selected.length!==items.length||!items.every(i=>i.stamp&&selected.some(s=>s.type===i.type&&s.key===i.key&&s.stamp===i.stamp)))changed();
    guard(storageRows(),await caches.keys());
    // Check a cache again immediately before removing it. Caches go first, so a late
    // cache write cannot cause an earlier preference deletion during revalidation.
    consumed=0;
    for(const i of items.slice().reverse()){
      same();
      if(i.type==='Cache Storage'){
        if(await snapshot(i.key)!==i.stamp)changed();
        same();
        if(!await caches.delete(i.key))changed();
      }else{
        const store=i.type==='localStorage'?localStorage:sessionStorage;
        const current=store.getItem(i.key);
        if(!preference(i.key,current)||await hash(salt+current)!==i.stamp)changed();
        same();
        if(store.getItem(i.key)!==current)changed();
        store.removeItem(i.key);
      }
      removed++;
    }
    return {removed};
  }catch(e){
    return {removed,error:e.message?.match(/^(Вкладка|Данные|Доступны|Обнаружены|Слишком)/)?e.message:'Браузер не разрешил операцию. Проверьте вкладку.'};
  }
}
