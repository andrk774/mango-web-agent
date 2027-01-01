/* Mango Messenger MMS1. Key and text stay in this tab. Only framed ciphertext
   and a tab-specific lease go to the local TCP adapter. */
'use strict';
(() => {
  const check=(condition,message='Неверный пакет. Проверьте код комнаты и часы на обоих устройствах.')=>{
    if(!condition)throw Error(message);
  };
  const random=n=>crypto.getRandomValues(new Uint8Array(n));
  const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
  const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  const utf8=new TextEncoder();
  const valid=(name,text)=>{
    check(name.trim()&&name.length<=32,'Нужно имя до 32 символов.');
    check(text.trim()&&text.length<=4096&&utf8.encode(text).length<=4096,
      'Напишите непустое сообщение до 4096 байт в UTF-8.');
  };

  // Kotlin DataOutputStream.writeUTF uses modified UTF-8, including two
  // three-byte sequences for each supplementary Unicode character.
  function writeUTF(out,s){
    const start=out.length;
    out.push(0,0);
    for(let i=0;i<s.length;i++){
      const u=s.charCodeAt(i);
      if(u&&u<=127)out.push(u);
      else if(u<=2047)out.push(192|(u>>6),128|(u&63));
      else out.push(224|(u>>12),128|((u>>6)&63),128|(u&63));
    }
    const n=out.length-start-2;
    out[start]=n>>8;
    out[start+1]=n&255;
  }
  function readMessage(data){
    let at=0;
    function readUTF(){
      check(at+2<=data.length);
      const end=at+2+data[at]*256+data[at+1];
      at+=2;
      check(end<=data.length);
      const next=()=>{
        check(at<end&&(data[at]&192)===128);
        return data[at++]&63;
      };
      let s='';
      while(at<end){
        const c=data[at++];
        let u=c;
        if((c&224)===192){
          u=((c&31)<<6)|next();
          check(u===0||u>=128);
        }else if((c&240)===224){
          u=((c&15)<<12)|(next()<<6)|next();
          check(u>=2048);
        }else check(c<=127);
        s+=String.fromCharCode(u);
      }
      return s;
    }
    const name=readUTF(),text=readUTF();
    check(at===data.length);
    valid(name,text);
    return {name,text};
  }

  async function codec(code){
    check(globalThis.crypto?.subtle,'Откройте Mango в актуальном Edge на этом ПК.');
    check(/^[a-zA-Z0-9_-]{43}$/.test(code),'Вставьте 43 символа кода комнаты с телефона.');
    const raw=bytes(code.replace(/-/g,'+').replace(/_/g,'/')+'=');
    const key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt']);
    raw.fill(0);
    const seen=new Map();
    function remember(id,issued){
      const cutoff=Date.now()-120000;
      for(const [k,t] of seen)if(t<cutoff)seen.delete(k);
      check(seen.size<2048,'Превышен лимит сообщений комнаты.');
      seen.set(id,issued);
    }
    function algorithm(data){
      return {name:'AES-GCM',iv:data.slice(32,44),additionalData:data.slice(0,28),tagLength:128};
    }
    async function create(name,text){
      valid(name,text);
      const plain=[];
      writeUTF(plain,name);
      writeUTF(plain,text);
      check(plain.length+16<=4608,'Сократите сообщение. Некоторые эмодзи занимают больше места при передаче.');
      const data=new Uint8Array(48+plain.length+16);
      const view=new DataView(data.buffer),issued=Date.now();
      view.setUint32(0,0x4d4d5331);
      data.set(random(16),4);
      data[10]=(data[10]&15)|64;
      data[12]=(data[12]&63)|128;
      view.setBigInt64(20,BigInt(issued));
      view.setUint32(28,4);
      data.set(random(12),32);
      view.setUint32(44,data.length-48);
      const sealed=await crypto.subtle.encrypt(algorithm(data),key,new Uint8Array(plain));
      data.set(new Uint8Array(sealed),48);
      remember(hex(data.slice(4,20)),issued);
      return btoa(String.fromCharCode(...data));
    }
    async function accept(frame){
      check(frame.length<=6208);
      const data=bytes(frame),view=new DataView(data.buffer);
      check(data.length>=65&&data.length<=4656&&view.getUint32(0)===0x4d4d5331);
      check(view.getUint32(28)<=4&&view.getUint32(44)===data.length-48);
      const issued=Number(view.getBigInt64(20)),now=Date.now(),id=hex(data.slice(4,20));
      check(issued>=now-120000&&issued<=now+30000);
      if(seen.has(id))return null;
      let opened;
      try{opened=await crypto.subtle.decrypt(algorithm(data),key,data.slice(48))}
      catch{throw Error('Пакет не прошёл проверку. Сверьте код комнаты на устройствах.')}
      const msg=readMessage(new Uint8Array(opened));
      remember(id,issued);
      return msg;
    }
    return {create,accept};
  }

  if(typeof module!=='undefined'&&module.exports){module.exports={codec};return}

  let cleanup=()=>{},lock=()=>{};
  function mount(container,call){
    cleanup();
    container.replaceChildren();
    const add=(parent,tag,text='',cls='')=>{
      const el=document.createElement(tag);
      el.textContent=text;
      el.className=cls;
      parent.append(el);
      return el;
    };
    const field=(parent,title,id,placeholder,max,type='text')=>{
      const el=add(add(parent,'label',title),type==='textarea'?'textarea':'input');
      if(type!=='textarea')el.type=type;
      el.id='mesh383'+id;
      el.placeholder=placeholder;
      el.autocomplete='off';
      el.spellcheck=false;
      el.maxLength=max;
      return el;
    };
    const panel=add(container,'div');
    const top=add(panel,'div','','line');
    add(top,'h2','Комната без интернета');
    const exit=add(top,'button','Выйти и очистить');
    exit.type='button';
    exit.hidden=true;
    const setup=add(panel,'div');
    add(setup,'p','В Mango Messenger на Android выберите «Общаться без интернета». Создайте комнату и оставьте её открытой. Подключите оба устройства к одной домашней сети Wi-Fi или точке доступа телефона.');
    const grid=add(setup,'div','','twos');
    const address=field(grid,'Адрес телефона','Address','192.168.1.8:43210',21);
    const alias=field(grid,'Ваше имя','Alias','Например, Анна',32);
    const code=field(setup,'Код комнаты с телефона','Code','43 символа',64,'password');
    code.autocomplete='new-password';
    add(setup,'p','Все участники с кодом могут читать сообщения и выбирать любое имя. Передавайте код только доверенным людям.');
    const join=add(setup,'button','Подключиться по Wi-Fi','mc-primary');
    join.type='button';
    const status=add(panel,'p','Только текст. При выходе история очищается.');
    status.setAttribute('role','status');
    const chat=add(panel,'div');
    chat.hidden=true;
    const log=add(chat,'div');
    log.setAttribute('role','log');
    log.setAttribute('aria-label','Сообщения комнаты');
    log.style.cssText='max-height:22rem;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere';
    const message=field(chat,'Сообщение','Text','Enter для отправки, Shift + Enter для новой строки',4096,'textarea');
    message.rows=2;
    const row=add(chat,'div','','row');
    const send=add(row,'button','Отправить','mc-primary');
    send.type='button';
    const receipt=add(row,'small','Получение адресатом не подтверждается.');
    receipt.setAttribute('role','status');
    add(chat,'p','В памяти вкладки остаются последние 100 сообщений. При выходе или закрытии страницы они исчезнут. Участники с кодом могут использовать любое имя.');

    let active=null;
    function display(text,bad=false){
      status.textContent=text;
      status.className=bad?'mc-message mc-warn':'';
    }
    function release(session){
      if(session?.room)call({action:'close',room:session.room}).catch(()=>{});
    }
    function leave(reason='Соединение закрыто. История очищена.',bad=false){
      const s=active;
      active=null;
      if(s){
        clearTimeout(s.timer);
        s.codec=null;
        release(s);
      }
      message.value=code.value='';
      log.replaceChildren();
      receipt.textContent='Получение адресатом не подтверждается.';
      chat.hidden=exit.hidden=true;
      setup.hidden=join.disabled=false;
      display(reason,bad);
    }
    function line(name,text,mine){
      const el=add(log,'div');
      el.style.cssText='border-left:3px solid '+(mine?'#198273':'#e6b363')+';padding:6px 12px;margin:6px 0';
      add(add(el,'strong'),'bdi',mine?'Вы · '+name:name);
      add(el,'div',text).dir='auto';
      while(log.children.length>100)log.firstChild.remove();
      log.scrollTop=log.scrollHeight;
    }
    async function poll(s){
      try{
        const result=await call({action:'poll',room:s.room,ack:s.ack});
        if(s!==active)return;
        if(result.state==='closed')return leave('Комната закрыта. Проверьте адрес и подключение телефона.',true);
        s.connection=result.state==='connected'?result.connection:0;
        send.disabled=!s.connection||s.sending;
        for(const [number,frame] of result.frames){
          const item=await s.codec.accept(frame);
          if(s!==active)return;
          if(item){s.received=true;line(item.name,item.text,false)}
          s.ack=number;
        }
        const label=s.connection ? (s.received
          ? 'Связь установлена. Получено сообщение с кодом этой комнаты.'
          : 'Связь с телефоном установлена. Код проверяется при получении сообщения.')
          : result.state==='retry'?'Связь прервалась. Повторяем подключение…':'Подключаемся…';
        if(status.textContent!==label)display(label);
        s.timer=setTimeout(()=>poll(s),result.frames.length===24?50:750);
      }catch(e){
        if(active===s)leave(e.message,true);
      }
    }
    join.onclick=async()=>{
      if(active)return;
      const name=alias.value.trim(),host=address.value.trim();
      if(!name)return display('Введите имя.',true);
      if(!/^[0-9.]{7,15}:[0-9]{4,5}$/.test(host))return display('Укажите IPv4 и порт с экрана телефона.',true);
      const s={name,ack:0,connection:0,sending:false};
      active=s;
      join.disabled=true;
      try{
        s.codec=await codec(code.value.trim());
        if(s!==active)return;
        s.room=hex(random(16));
        if(typeof state37!=='undefined'&&state37&&!state37.lan){
          if(!confirm('Разрешить домашнюю сеть Mango? Это также разрешит другие настроенные локальные подключения.'))return leave();
          await api('mode',{lan:true});
          if(s!==active)return;
        }
        display('Подключаемся…');
        await call({action:'open',approved:true,room:s.room,address:host});
        if(s!==active){release(s);return}
        code.value='';
        setup.hidden=send.disabled=true;
        chat.hidden=exit.hidden=false;
        message.focus();
        poll(s);
      }catch(e){
        if(active===s)leave(e.message,true);
      }
    };
    send.onclick=async()=>{
      const s=active;
      if(!s?.connection||s.sending)return;
      const text=message.value,connection=s.connection;
      s.sending=send.disabled=true;
      receipt.textContent='Отправляем…';
      try{
        const frame=await s.codec.create(s.name,text);
        if(s!==active)return;
        await call({action:'send',room:s.room,connection,frame});
        if(s!==active)return;
        line(s.name,text,true);
        if(message.value===text)message.value='';
        receipt.textContent='Передано в соединение. Получение адресатом не подтверждено.';
      }catch(e){
        if(s===active)receipt.textContent=e.message;
      }finally{
        if(s===active){
          s.sending=false;
          send.disabled=!s.connection;
          message.focus();
        }
      }
    };
    message.onkeydown=e=>{
      if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();send.click()}
    };
    exit.onclick=()=>leave();
    const reset=()=>{leave();alias.value=address.value=''};
    lock=reset;
    window.addEventListener('pagehide',reset);
    cleanup=()=>{
      window.removeEventListener('pagehide',reset);
      if(lock===reset){reset();lock=cleanup=()=>{};container.replaceChildren()}
    };
    return cleanup;
  }
  window.MangoMesh383={mount,lock:()=>lock()};
})();
