// Never persist the password, WebCrypto key, clear file names or unlocked session in the browser.
(function(root){
'use strict';
const utf8=new TextEncoder();
const read=new TextDecoder('utf-8',{fatal:true});
const random=n=>crypto.getRandomValues(new Uint8Array(n));
const text=s=>utf8.encode(s);
function concat(a,b){
 const joined=new Uint8Array(a.length+b.length);joined.set(a);joined.set(b,a.length);return joined;
}
function b64(data){
 const chunks=[];
 for(let i=0;i<data.length;i+=32768)chunks.push(String.fromCharCode(...data.subarray(i,i+32768)));
 return btoa(chunks.join(''));
}
function decode(encoded){
 const raw=atob(encoded),bytes=new Uint8Array(raw.length);
 for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
 return bytes;
}
function assert(ok,message='Не удалось проверить целостность копии.'){if(!ok)throw Error(message)}
async function derive(password,salt){
 const material=await crypto.subtle.importKey('raw',text(password),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt},material,
  {name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function seal(key,label,bytes){
 const iv=random(12);
 return concat(iv,new Uint8Array(await crypto.subtle.encrypt(
  {name:'AES-GCM',iv,additionalData:text('Mango/Vault378/'+label)},key,bytes)));
}
async function open(key,label,bytes){
 assert(bytes.length>=28);
 return new Uint8Array(await crypto.subtle.decrypt(
  {name:'AES-GCM',iv:bytes.subarray(0,12),additionalData:text('Mango/Vault378/'+label)},key,bytes.subarray(12)));
}
function el(tag,content,cls){
 const n=document.createElement(tag);
 if(content)n.textContent=content;
 if(cls)n.className=cls;
 return n;
}
function group(cls,...children){const n=el('div','',cls);n.append(...children);return n}
function button(label,id,fn,cls){
 const b=el('button',label,cls);b.type='button';b.dataset.vault=id;b.onclick=fn;return b;
}
function mount(host,{call,save}){
 const mobile=!!root.MangoPost;
 const limit=mobile?384*1024:4*1024*1024;
 const platform=mobile?'Android Keystore':'Windows DPAPI';
 const panel=el('section','','v378'),state=el('span','','v378-state');
 const area=el('div','','v378-body'),status=el('p','','v378-status');
 const frame=group('v378-row',el('h3','Личная папка'),state);
 panel.setAttribute('aria-label','Личная папка');
 status.setAttribute('role','status');
 panel.append(frame,status,area);
 host.replaceChildren(panel);
 let alive=true,epoch=0,session=null,expires=0,timer,picker=false,busy=false;
 function say(msg,error=false){
  status.textContent=msg;status.classList.toggle('v378-error',error);
 }
 function checkTurn(turn){assert(alive&&turn===epoch,'Папка закрыта.')}
 function handle(fn){
  if(!alive||busy)return;
  const turn=epoch;
  busy=true;panel.setAttribute('aria-busy','true');say('Выполняю…');
  Promise.resolve().then(()=>fn(turn)).catch(e=>{
   if(!alive||turn!==epoch)return;
   say(e instanceof DOMException?'Не удалось проверить или сохранить данные.':e.message||'Не удалось завершить действие.',true);
  }).finally(()=>{
   if(turn===epoch){busy=false;panel.removeAttribute('aria-busy')}
  });
 }
 async function request(turn,op,params={}){
  checkTurn(turn);
  const value=await call(op,params);
  checkTurn(turn);
  if(!value||value.error)throw Error(value?.error||'Защищённая папка недоступна.');
  return value;
 }
 function expire(){
  if(!session)return;
  clearTimeout(timer);expires=Date.now()+120000;
  timer=setTimeout(()=>lock('Папка закрыта после двух минут бездействия.'),120000);
 }
 function lock(message='Папка закрыта.'){
  epoch++;session=null;picker=false;clearTimeout(timer);busy=false;
  panel.removeAttribute('aria-busy');panel.classList.remove('v378-away');
  area.replaceChildren();state.textContent='Закрыта';
  if(alive){credentials(false);say(message)}
 }
 function hide(){
  if(!alive)return;
  if(document.hidden){
   if(picker){panel.classList.add('v378-away');return}
   if(session||busy)lock();
   else for(const input of area.querySelectorAll('input'))input.value='';
  }else{
   panel.classList.remove('v378-away');picker=false;
   if(session&&Date.now()>=expires)lock();
  }
 }
 function keydown(e){
  if(e.key==='Escape'&&session){e.stopPropagation();e.preventDefault();lock();return}
  expire();
 }
 panel.addEventListener('keydown',keydown);
 panel.addEventListener('pointerdown',expire);
 document.addEventListener('visibilitychange',hide);
 root.addEventListener('pagehide',hide);

 function credentials(create){
  state.textContent=create?'Новая папка':'Закрыта';
  const intro=el('p',create?'Придумайте пароль от 10 символов. Для каждой копии нужны этот пароль и ключ текущего устройства.':
   'Введите пароль, чтобы открыть копии в этом профиле.');
  const hint=el('p','Забытый пароль и потерянный системный ключ восстановить нельзя. Сохраните оригиналы отдельно.','v378-alert');
  const form=el('form');
  const password=(label,id)=>{
   const field=el('input');field.type='password';field.minLength=10;field.maxLength=256;field.required=true;
   field.autocomplete=create?'new-password':'current-password';field.dataset.vault=id;
   const wrapper=el('label',label);wrapper.append(field);form.append(wrapper);return field;
  };
  const input=password('Пароль','password');
  const again=create?password('Повторите пароль','repeat'):null;
  const action=button(create?'Создать папку':'Открыть папку','unlock',null,'v378-primary');
  action.type='submit';form.append(action);
  form.onsubmit=e=>{
   e.preventDefault();handle(async turn=>{
    const pass=input.value;assert(pass.trim().length>=10,'Введите не менее 10 символов.');
    assert(!again||again.value===pass,'Пароли не совпадают.');
    input.value='';if(again)again.value='';
    const {header}=await request(turn,'header');
    if(create!== (header===null)){
     credentials(header===null);
     throw Error('Состояние папки изменилось. Повторите вход.');
    }
    const bytes=create?random(16):decode(header);
    assert(create||bytes.length===76,'Повреждён заголовок папки.');
    const salt=bytes.subarray(0,16),key=await derive(pass,salt);
    let proof;
    if(create){
     const token=random(32);proof=b64(token);
     const packed=b64(concat(salt,await seal(key,'access',token)));
     await request(turn,'create',{proof,header:packed});
    }else{
     try{proof=b64(await open(key,'access',bytes.subarray(16)))}
     catch{throw Error('Не удалось открыть папку. Проверьте пароль и профиль.')}
    }
    checkTurn(turn);session={proof,key};expire();
    try{await showItems(turn)}
    catch(e){if(turn===epoch)lock(e.message);return}
    say(create?'Папка создана.':'Папка открыта.');
   });
  };
  area.replaceChildren(intro,form,hint,el('small',platform+' · AES‑256‑GCM · Автоблокировка через 2 мин'));
 }
 async function showItems(turn){
  const {proof,key}=session;
  const {items}=await request(turn,'list',{proof});
  assert(Array.isArray(items)&&items.length<=64);
  const list=el('div','','v378-list');
  let used=0;
  for(const item of items){
   const id=item.id;assert(/^[0-9a-f]{32}$/.test(id));
   const meta=JSON.parse(read.decode(await open(key,id+'/meta',decode(item.meta))));
   checkTurn(turn);
   assert(typeof meta.name==='string'&&meta.name.length<=180&&Number.isSafeInteger(meta.size)&&meta.size>=0&&meta.size<=limit);
   used+=meta.size;
   const info=group('v378-info',el('strong',meta.name),el('small',meta.size.toLocaleString('ru')+' Б · '+new Date(meta.at).toLocaleString('ru')));
   const exportFile=button('Выгрузить .bin','export',()=>handle(async t=>{
    if(!confirm('Сохранить расшифрованную копию вне папки? Расширение .bin не обезвреживает файл.')){say('Выгрузка отменена.');return}
    const result=await request(t,'get',{id,proof});
    const bytes=await open(key,id+'/body',decode(result.data));
    assert(meta.size===bytes.length);
    checkTurn(t);
    const safe='Mango-'+meta.name.replace(/[^-0-9A-Za-zА-Яа-яЁё. _()]/g,'_').slice(0,115)+'.bin';
    const done=await save(safe,new Blob([bytes],{type:'application/octet-stream'}));
    checkTurn(t);say(done?'Копия передана для сохранения.':'Выгрузка отменена.');
   }));
   const remove=button('Удалить копию','remove',()=>handle(async t=>{
    if(!confirm('Безвозвратно удалить копию «'+meta.name+'» из личной папки? Исходный файл останется на месте.')){
     say('Копия сохранена.');return;
    }
    await request(t,'remove',{id,proof,approved:true});
    await showItems(t);say('Копия удалена из личной папки.');
   }),'v378-danger');
   list.append(group('v378-row v378-file',info,exportFile,remove));
  }
  const input=el('input');input.type='file';input.hidden=true;input.dataset.vault='file';
  input.oncancel=()=>{picker=false};
  input.onchange=()=>{
   picker=false;const file=input.files[0];input.value='';
   if(!file)return;
   if(Date.now()>=expires){lock();return}
   handle(async t=>{
    assert(file.size<=limit,'Превышен лимит файла. Выберите меньший файл.');
    assert(file.name.length<=180,'Сократите имя файла до 180 знаков.');
    const content=new Uint8Array(await file.arrayBuffer());
    checkTurn(t);assert(content.length===file.size,'Файл изменился. Выберите его снова.');
    const id=Array.from(random(16),n=>n.toString(16).padStart(2,'0')).join('');
    const title=file.name.replace(/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,'·');
    const meta=text(JSON.stringify({name:title,size:file.size,at:Date.now()}));
    const payload={id,proof,meta:b64(await seal(key,id+'/meta',meta)),data:b64(await seal(key,id+'/body',content))};
    await request(t,'put',payload);await showItems(t);say('Зашифрованная копия добавлена. Оригинал остался на месте.');
   });
  };
  const add=button('Добавить копию','add',()=>{if(!busy){picker=true;input.click()}},'v378-primary');
  const close=button('Закрыть папку','lock',()=>lock());
  const top=group('v378-row',add,close,input);
  const caption=el('small','До 64 копий · файл до '+(mobile?'384 КиБ':'4 МиБ')+' · занято данными '+Math.ceil(used/1024)+' КиБ');
  if(!items.length)list.append(el('p','Здесь появятся зашифрованные копии.'));
  state.textContent='Открыта';area.replaceChildren(top,caption,list,
   el('small','При добавлении исходный файл не удаляется. Выгружайте данные перед сменой устройства или удалением приложения.'));
 }
 handle(async turn=>{
  try{
   assert(root.crypto?.subtle,'Защищённая папка требует поддержку WebCrypto.');
   const {header}=await request(turn,'header');
   assert(header===null||typeof header==='string','Хранилище устройства недоступно.');
   credentials(header===null);say('');
  }catch(e){
   if(turn!==epoch)return;
   state.textContent='Недоступна';
   say(e.message||'Системный ключ недоступен.',true);
  }
 });
 return ()=>{
  alive=false;lock();document.removeEventListener('visibilitychange',hide);
  root.removeEventListener('pagehide',hide);panel.remove();
 };
}
root.MangoVault378=Object.freeze({mount});
})(globalThis);
