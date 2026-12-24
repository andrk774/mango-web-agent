'use strict';
// The helper annotates a separate image. No pointer data is sent to Android.
const helpTools = (() => {
  const node = id => document.getElementById(id);
  const box=node('supportBox'), editor=node('pinEditor'), history=node('history');
  let active=null, draft=null, markId=null, point=null, serial=-1;
  let freezing=false, muted=false, changing=false;
  const call=(task,data={})=>cloud('help',{task,...data});
  function error(text='') {
    node('aidError').hidden=!text;
    node('aidError').textContent=text;
  }
  function failure(e) { if (!ended) error(explain(e)); }
  function resetEditor(){
    draft=null;
    point=null;
    if (editor.open) editor.close();
    node('editImage').removeAttribute('src');
    node('editDot').hidden=true;
    node('hintText').value='';
    node('sendHint').disabled=true;
  }
  function removeMark() {
    markId=null;
    node('hintImage').removeAttribute('src');
    node('hintCard').hidden=true;
    node('hintNote').textContent='';
  }
  function clear(){
    active=null;
    muted=false;
    resetEditor();
    removeMark();
    serial=-1;
    history.replaceChildren();
    node('aidText').value='';
    box.hidden=true;
    error();
  }
  function dot(id,{x,y}) {
    const circle=node(id);
    circle.style.left=(100*x)+'%';
    circle.style.top=(100*y)+'%';
    circle.hidden=false;
  }
  async function displayMark(mark) {
    if (!mark) { removeMark(); return; }
    if (mark.id===markId) return;
    removeMark();
    markId=mark.id;
    try {
      const data=await call('image',{id:mark.id});
      if (ended || markId!==mark.id) return;
      node('hintImage').src='data:image/jpeg;base64,'+data.frame;
      node('hintNote').textContent=mark.text;
      dot('hintDot',mark);
      node('hintCard').hidden=false;
    } catch(e) {
      if (markId===mark.id) { removeMark(); failure(e); }
    }
  }
  function render(r) {
    if (!r.support) { if (active) clear(); return; }
    const owner=role==='owner', s=active=r.support;
    box.hidden=false;
    node('optIn').hidden=s.active;
    node('aidActive').hidden=!s.active;
    node('acceptAid').hidden=owner;
    node('aidConsent').textContent=owner ? 'Ждём согласия на чат и метки на телефоне.' :
      'Показ уже начался. Разрешить обмен сообщениями и снимками с метками в этой вкладке?';
    if (!s.active) return;
    const pause=node('pauseShare');
    pause.hidden=owner || !r.manual;
    pause.textContent=s.paused?'Возобновить передачу':'Приостановить передачу';
    node('leaveAid').hidden=s.paused;
    if (!changing) muted=s.paused;
    node('aidTip').textContent=s.paused?
      'Передача кадров на паузе. Чат работает.' :
      owner?'Отметьте на снимке, куда посмотреть.':'На снимке появится подсказка с компьютера. Действия выполняете вы.';
    if (s.paused && !owner) {
      node('phoneTitle').textContent='Передача на паузе';
      node('phoneHelp').textContent='Кадры не отправляются в Cloud. Системный захват Android остаётся включённым.';
    }
    if (draft && (draft.id!==s.editing || s.paused)) resetEditor();
    node('placeHint').hidden=!owner || s.paused;
    node('placeHint').disabled=!r.fresh || freezing || !!draft;
    node('quickReply').hidden=owner;
    displayMark(s.mark);
    if (serial!==s.serial) {
      serial=s.serial;
      const mine=owner?'owner':'device';
      history.replaceChildren();
      for (const item of s.messages) {
        const row=document.createElement('div');
        row.classList.toggle('mine',item.author===mine);
        const caption=document.createElement('b');
        caption.textContent=item.author===mine?'Вы':item.author==='owner'?'Компьютер':'Телефон';
        row.append(caption,document.createTextNode(item.text));
        history.append(row);
      }
      history.scrollTop=history.scrollHeight;
    }
  }
  function action(id,task,data) {
    const button=node(id);
    button.onclick=async()=>{
      button.disabled=true;
      error();
      try { await call(task,data); }
      catch(e) { failure(e); }
      finally { button.disabled=false; }
    };
  }
  action('acceptAid','accept',{approved:true});
  action('skipAid','leave');
  action('leaveAid','leave');
  action('clearHint','clear');
  node('pauseShare').onclick=async()=>{
    if (changing || !active || role!=='phone') return;
    changing=true;
    muted=true;
    const pause=!active.paused;
    node('pauseShare').disabled=true;
    try {
      await call(pause?'pause':'resume');
    } catch(e) {
      if (pause) finish('Не удалось приостановить передачу. Сеанс остановлен.');
      else failure(e);
    } finally {
      changing=false;
      node('pauseShare').disabled=false;
    }
  };
  async function send(text,fromInput=false){
    const field=node('aidText');
    if (!text.trim() || field.disabled || !active?.active) return;
    field.disabled=true;
    error();
    try {
      await call('say',{text});
      if (fromInput) field.value='';
    } catch(e) { failure(e); }
    finally { field.disabled=false; }
  }
  node('sendText').onclick=()=>send(node('aidText').value,true);
  node('aidText').onkeydown=e=>{ if(e.key==='Enter' && !e.isComposing) node('sendText').click(); };
  for (const button of node('quickReply').querySelectorAll('button')) button.onclick=()=>send(button.textContent);
  node('placeHint').onclick=async()=>{
    if (freezing || draft || !active?.active || active.paused) return;
    error();
    freezing=true;
    try {
      const data=await call('freeze');
      if (ended || !active?.active || active.paused) return;
      draft=data;
      node('editImage').src='data:image/jpeg;base64,'+data.frame;
      editor.showModal();
      node('editFrame').focus();
    } catch(e) { resetEditor(); failure(e); }
    finally { freezing=false; }
  };
  function select(x,y) {
    const clamp=v=>Math.min(1,Math.max(0,v));
    point={x:clamp(x),y:clamp(y)};
    dot('editDot',point);
    node('sendHint').disabled=false;
  }
  node('editFrame').onclick=e=>{
    const b=node('editImage').getBoundingClientRect();
    if (b.width && b.height) select((e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height);
  };
  node('editFrame').onkeydown=e=>{
    const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1],Enter:[0,0],' ':[0,0]}[e.key];
    if (!delta) return;
    e.preventDefault();
    select((point?.x??.5)+delta[0]*.025,(point?.y??.5)+delta[1]*.025);
  };
  function discard(){
    const id=draft?.id;
    resetEditor();
    if(id && !ended) call('discard',{id}).catch(failure);
  }
  editor.oncancel=e=>{ e.preventDefault(); discard(); };
  node('discardHint').onclick=discard;
  node('endFromEdit').onclick=()=>finish();
  node('sendHint').onclick=async()=>{
    if (!point || !draft) return;
    const info={id:draft.id,...point,text:node('hintText').value.trim()||'Посмотрите на отмеченное место'};
    resetEditor();
    try { await call('send',info); } catch(e) { failure(e); }
  };
  return {render,clear,transmitting:r=>!muted && !r?.support?.paused};
})();
