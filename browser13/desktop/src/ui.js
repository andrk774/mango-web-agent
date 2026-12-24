import {tabShelf} from './tab-shelf.js';
import {organizer} from './organizer.js';
import {loadBundled} from './bundled.js';
import * as gguf from './gguf.js';
import {hotkey} from '../core.cjs';
import './ui.css';
import './skills14.css';
import skills from './skills14.js';
import mountSkills from './skill-panel14.js';
import catalog from './skills14.json';
import {icon,logos} from './icons.js';
import {tools} from './tools.js';
const $=id=>document.getElementById(id);
const one=a=>document.querySelector('[data-act="'+a+'"]');
const make=(tag,cl='',text='')=>{const n=document.createElement(tag);n.className=cl;n.textContent=text;return n;};
const call=window.mango.call;
let tabs,notes,sites,mode='browser',noteID,noticeTimeout,searchNo=0,history=[],pending=false,asked=0,noteDirty=false;
function toast(msg){
  const el=$('toast');
  el.textContent=String(msg?.message||msg).replace(/^Error invoking remote method '.*?': Error: /,'');
  el.hidden=false;clearTimeout(noticeTimeout);noticeTimeout=setTimeout(()=>el.hidden=true,5200);
}
window.addEventListener('unhandledrejection',e=>{toast(e.reason);e.preventDefault();});
for(const el of document.querySelectorAll('[data-icon]')){
  el.append(icon(el.dataset.icon));
  if(el.title)el.setAttribute('aria-label',el.title);
}
const work=tools(call,toast);
const active=()=>tabs.tabs.find(t=>t.id===tabs.id);
const shortButton=(title,symbol,click)=>{
  const b=make('button');b.title=title;b.setAttribute('aria-label',title);b.append(icon(symbol));b.onclick=click;return b;
};
let hub;
function skillChoices(){
  const picker=$('skillPick');
  picker.replaceChildren(new Option('Навык · автоподбор','auto'),new Option('Без навыка','off'));
  for(const s of hub.enabled())picker.add(new Option(s.name,s.id));
  picker.value=hub.selection();
  picker.onchange=()=>{try{hub.select(picker.value);}catch(e){picker.value=hub.selection();toast(e);}};
}
function profileSkills(id){
  $('skillsRoot').replaceChildren();
  hub=skills.create(catalog,'browser.'+id,localStorage,toast);
  skillChoices();
}
async function downloadSkill(url){
  const response=await fetch(skills.github(url),{credentials:'omit',redirect:'error',
    referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw Error('GitHub вернул HTTP '+response.status);
  const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
  let source='',size=0;
  try{
    while(true){
      const {value,done}=await reader.read();
      if(done)return source+decoder.decode();
      size+=value.byteLength;
      if(size>260000)throw Error('Файл больше 260 КБ');
      source+=decoder.decode(value,{stream:true});
    }
  }finally{await reader.cancel();}
}
function showSkills(){
  if(!page('skills'))return;
  const root=make('div');
  $('skillsRoot').replaceChildren(root);
  const current=hub;
  mountSkills(root,skills,hub,{
    changed:skillChoices,download:downloadSkill,maximum:4500,
    choose:id=>{
      if(current!==hub)return;
      hub.select(id);skillChoices();
      if(document.body.classList.contains('noAside'))act('artex');
      $('prompt').focus();
    }
  });
}
const spaces=organizer({$,make,call,go,page,active,toast,shortButton,canSwitch:()=>!pending||switchCommand,
  reset:state=>{
    $('messages').replaceChildren();$('intro').hidden=false;$('prompt').value='';$('source').value='none';
    for(const id of ['filter','search','noteTitle','noteText','noteUrl'])$(id).value='';
    $('url').blur();$('noteList').replaceChildren();searchNo++;noteDirty=false;noteID=null;
    profileSkills(state.profiles.active);history=[];asked++;setNotes(state.notes);syncState(state.sync);renderTabs(state.browser);
  }
});
let switchCommand=false,dragId;
function draft(value){
  noteDirty=value;
  call('draft',value);
}
function layout(){
  const b=$('surface').getBoundingClientRect();
  call('layout',mode==='browser'&&b.width&&b.height?{x:Math.round(b.x),y:Math.round(b.y),width:Math.floor(b.width),height:Math.floor(b.height)}:null);
}
function display(){
  const t=active();
  $('surface').hidden=!t.url||!!t.error;$('home').hidden=!!t.url;$('problem').hidden=!t.error;
  $('error').textContent=t.error;
  $('urlIcon').replaceChildren(icon(t.url?t.url.startsWith('https:')?'lock':'warn':'search'));
  if(document.activeElement!==$('url'))$('url').value=t.url;
  one('back').disabled=!tabs.back;one('forward').disabled=!tabs.forward;
  one('pin').classList.toggle('lit',!!t.pinned);
  one('pin').title=t.pinned?'Разрешить выгрузку вкладки':'Не выгружать эту вкладку';
  spaces.updateStar();
  one('external').disabled=one('reload').disabled=!t.url;
  layout();
}
let filterTabs;
function renderTabs(state){
  const changed=tabs?.id!==state.id;
  if(tabs&&$('source').value==='page'&&(changed||active().url!==state.tabs.find(t=>t.id===state.id)?.url))$('source').value='none';
  tabs=state;
  const bar=$('tabs'),scroll=bar.scrollLeft,top=bar.scrollTop;bar.replaceChildren();
  for(const t of state.tabs){
    const item=make('div','tab'+(t.id===state.id?' selected':''));
    item.dataset.tabSearch=(t.title+' '+t.url).toLocaleLowerCase();
    item.draggable=true;
    item.ondragstart=e=>{dragId=t.id;e.dataTransfer.setData('text/plain','Mango');};
    item.ondragover=e=>{if(dragId)e.preventDefault();};
    item.ondrop=e=>{e.preventDefault();if(dragId)go('move',{from:dragId,to:t.id});dragId=null;};
    item.ondragend=()=>{dragId=null;};
    item.onauxclick=e=>{if(e.button===1)go('close',t.id);};
    const label=shortButton(t.asleep?'Выгружено · '+t.title:t.title,t.pinned?'pin':t.asleep?'moon':t.loading?'load':t.url?'globe':'plus',()=>go('select',t.id));
    label.append(make('span','ellipsis',t.title));
    item.append(label,shortButton('Закрыть вкладку','x',()=>go('close',t.id)));
    bar.append(item);
  }
  filterTabs?.();bar.scrollTop=top;bar.scrollLeft=scroll;if(changed)bar.querySelector('.selected')?.scrollIntoView({inline:'nearest'});
  display();
}
function page(next){
  if(mode==='note'&&noteDirty&&next!=='note'&&!confirm('Закрыть заметку без сохранения?'))return false;
  if(mode==='note'&&next!=='note')draft(false);
  mode=next;
  for(const s of document.querySelectorAll('main>section'))s.hidden=s.id!==mode;
  for(const b of document.querySelectorAll('#rail button'))b.classList.toggle('active',b.dataset.act===(mode==='note'?'shelf':mode));
  layout();
  if(mode==='editor')work.editor();
  if(mode==='terminal')work.shell();
  if(mode==='shelf')filterNotes();
  if(mode==='settings')modeLabel();
  return true;
}
async function go(action,value){
  if(!page('browser'))return;
  if(action==='navigate')$('url').blur();
  await call('tab',{action,value});
  if(action==='new'&&!value){$('url').focus();$('url').select();}
}
function quick(){
  const names={youtube:'YouTube',telegram:'Telegram',photos:'Google Фото',github:'GitHub'};
  for(const key of Object.keys(names)){
    const btn=make('button');
    btn.innerHTML='<svg viewBox="0 0 32 32" aria-hidden="true">'+logos[key]+'</svg>';
    btn.append(names[key]);btn.onclick=()=>go('navigate',sites[key]);
    $('quick').append(btn);
  }
}
function edit(n={}){
  if(mode==='note'&&noteDirty&&!confirm('Отбросить изменения в заметке?'))return;
  noteID=n.id;draft(false);
  $('noteTitle').value=n.title||'';$('noteText').value=n.text||'';$('noteUrl').value=n.url||'';
  $('noteHeading').textContent=n.id?'Изменить запись':'Новая запись';
  $('deleteNote').hidden=!n.id;page('note');$('noteTitle').focus();
}
function cards(el,items){
  el.replaceChildren();
  if(!items.length){
    const empty=make('div','empty'),symbol=make('span','emblem'),desc=make('div');
    symbol.append(icon('bookmark'));
    desc.append(make('h3','',notes.length?'Совпадений нет':'Сохраните первую запись'),make('p','',notes.length?'Измените запрос или создайте заметку.':'Добавьте страницу с помощью Ctrl + D или напишите заметку.'));
    empty.append(symbol,desc,shortButton('Создать заметку','plus',()=>edit()));el.append(empty);
  }
  for(const n of items){
    const card=make('div','card'),symbol=make('span','emblem'),desc=make('div');
    symbol.append(icon(n.url?'link':'file'));
    desc.append(make('h3','ellipsis',n.title),make('p','ellipsis',n.url||n.text.slice(0,160)||new Date(n.time).toLocaleDateString('ru-RU')));
    card.tabIndex=0;card.setAttribute('role','button');card.onclick=()=>edit(n);
    card.onkeydown=e=>{if(e.target===card&&e.key==='Enter')edit(n);};
    card.append(symbol,desc);
    if(n.url)card.append(shortButton('Открыть ссылку','arrow',e=>{e.stopPropagation();go('new',n.url);}));
    el.append(card);
  }
}
async function filterNotes(){
  const query=$('filter').value.trim(),version=++searchNo;
  const list=query?await call('search',query):notes;
  if(version===searchNo)cards($('noteList'),list);
}
function setNotes(data){notes=data;cards($('recent'),notes.slice(0,3));if(mode==='shelf')filterNotes();}
$('noteForm').oninput=()=>draft(true);
$('noteForm').onsubmit=async e=>{
  e.preventDefault();
  const items=await call('note',{id:noteID,title:$('noteTitle').value,text:$('noteText').value,url:$('noteUrl').value.trim()});
  draft(false);setNotes(items);$('filter').value='';page('shelf');toast('Запись на полке');
};
$('deleteNote').onclick=async()=>{
  if(!confirm('Удалить эту запись с полки и синхронизированных устройств?'))return;
  setNotes(await call('remove',noteID));draft(false);page('shelf');
};
$('filter').oninput=filterNotes;
function syncState(s){
  $('syncInfo').textContent=s.folder?'Папка «'+s.folder+'» · '+(s.running?'обмен…':s.last):'Выключено. Записи хранятся на этом компьютере.';
  $('connected').hidden=!s.folder;$('connect').hidden=!!s.folder;
}
$('connect').onsubmit=async e=>{
  e.preventDefault();const pass=$('pass').value;$('pass').value='';
  syncState(await call('syncOn',pass));
};
let modelVersion=0,localName='',bundled=false,builtInReady=false,aiTimer;
const qwen='Qwen2.5 · 1.5B';
let ollamaNames=[],loadingModel=false;
function pauseModel(){
  clearTimeout(aiTimer);
  if(builtInReady)aiTimer=setTimeout(async()=>{
    if(pending)return pauseModel();
    if(builtInReady){await gguf.unload();builtInReady=false;$('dropGGUF').hidden=true;modeLabel();}
  },10*60*1000);
}
$('getQwen').onclick=async()=>{
  if(!confirm('Скачать Qwen2.5 1.5B Instruct с huggingface.co? Понадобится 1,12 ГБ трафика и места на диске.'))return;
  await call('downloadQwen');
};

$('chooseGGUF').onclick=()=>$('modelFile').click();
$('dropGGUF').onclick=async()=>{
  if(pending)return toast('Дождитесь окончания ответа');
  await gguf.unload();localName='';history=[];builtInReady=false;clearTimeout(aiTimer);
  localStorage.setItem('ai','');$('dropGGUF').hidden=true;
  $('ggufInfo').textContent='Модель выгружена.';await refreshModels();
};
$('modelFile').onchange=async()=>{
  if(pending)return toast('Дождитесь окончания ответа');
  const input=$('modelFile'),file=input.files[0];if(!file)return;
  loadingModel=true;$('submit').disabled=$('model').disabled=true;input.value='';$('ggufInfo').textContent='Загружаю модель…';$('chooseGGUF').disabled=$('dropGGUF').disabled=true;
  try{
    clearTimeout(aiTimer);builtInReady=false;localName='';
    await gguf.load(file);history=[];localName=file.name;
    $('ggufInfo').textContent='Модель загружена · '+localName;
    $('dropGGUF').hidden=false;localStorage.setItem('ai','@gguf');
    await refreshModels();document.body.classList.remove('noAside');layout();
  }catch(e){await refreshModels();$('ggufInfo').textContent='Не удалось открыть файл. '+e.message;}
  finally{loadingModel=false;$('submit').disabled=$('model').disabled=$('chooseGGUF').disabled=$('dropGGUF').disabled=false;}
};
$('stopAI').onclick=()=>gguf.stop();
function modeLabel(){
  const value=$('model').value;
  $('aiMode').textContent=value==='@builtIn'?'Локально · '+qwen+(builtInReady?' · в памяти':''):value==='@gguf'?'GGUF · '+localName:value?'Ollama · '+value:'Локальные команды';
  if(bundled&&!localName)$('ggufInfo').textContent=builtInReady?'Qwen загружена в память.':'Qwen2.5 включена в сборку. Интернет и ключи не нужны.';
}
async function refreshModels(discover=false){
  const model=$('model'),saved=localStorage.getItem('ai');
  const version=++modelVersion;
  if(discover){
    try{
      const models=await call('models');if(version!==modelVersion)return;
      ollamaNames=models;
      $('modelInfo').textContent=models.length?'Доступно моделей — '+models.length:'Ollama запущена. Загрузите модель.';
    }catch{if(version!==modelVersion)return;ollamaNames=[];$('modelInfo').textContent='Ollama на этом компьютере не отвечает.';}
  }
  model.replaceChildren(new Option('Команды и поиск',''));
  if(bundled)model.add(new Option(qwen+' · встроенная','@builtIn'));
  if(localName)model.add(new Option('GGUF · '+localName,'@gguf'));
  for(const name of ollamaNames)model.add(new Option(name,name));
  model.value=[...model.options].some(opt=>opt.value===saved)?saved:bundled?'@builtIn':'';
  modeLabel();
}
$('model').onchange=async()=>{
  const selected=$('model').value;
  localStorage.setItem('ai',selected);history=[];
  if((builtInReady&&selected!=='@builtIn')||(localName&&selected!=='@gguf')){
    await gguf.unload();builtInReady=false;localName='';clearTimeout(aiTimer);
    $('dropGGUF').hidden=true;await refreshModels();
  }
  modeLabel();
};
function message(role,txt){
  $('intro').hidden=true;
  const box=make('div','msg '+role);
  if(role!=='user')box.append(make('small','','Artex'));
  const body=make('div','',txt);box.append(body);$('messages').append(box);bottom();return body;
}
function bottom(){$('chat').scrollTop=$('chat').scrollHeight;}
async function ask(){
  const prompt=$('prompt').value.trim();
  if(!prompt||pending||loadingModel)return;
  pending=true;$('submit').disabled=true;$('prompt').value='';
  const index=++asked;
  const expected=spaces.expected();
  $('model').disabled=$('chooseGGUF').disabled=true;
  message('user',prompt);const reply=message('answer','Обрабатываю…');
  try{
    const choice=hub.selection();
    const skill=hub.lookup(prompt,choice);
    const cmd=choice==='auto'||choice==='off'?await call('command',prompt):null;
    if(cmd){
      const [action,value]=cmd;
      if(action==='find'){
        $('filter').value=value;if(!page('shelf'))throw Error('Действие отменено');
        reply.textContent='Ищу на полке «'+value+'».';
      }else{
        switchCommand=action==='profile';
        await act(action,value);
        reply.textContent=action==='clip'?'Проверьте запись и нажмите «Сохранить».':action==='open'?'Открываю вкладку.':'Команда принята.';
      }
    }else{
      const source=$('source').value,model=$('model').value;
      let answer;
      if(skill&&(model||skill.tool||choice!=='auto'))reply.parentElement.querySelector('small').textContent='Artex · '+skill.name;
      const input=skill&&model?skill.text+'\nЗадание пользователя\n'+prompt:prompt;
      if(skill?.tool){
        const context=source==='none'?'':await call('ask',{prompt,source,expected,model:'@gguf',history:[],code:source==='editor'?work.text():''});
        answer=skills.run(skill.tool,skills.material(prompt,context));
      }else if(skill&&!model&&choice!=='auto'){
        answer='Для этой инструкции выберите локальную модель в настройках. Инструменты обработки текста доступны без модели.';
      }else if(model==='@gguf'||model==='@builtIn'){
        if(input.length>1800)throw Error('Сократите вопрос вместе с инструкцией до 1800 символов для встроенного движка.');
        const context=await call('ask',{prompt,source,expected,model:'@gguf',history:[],code:source==='editor'?work.text():''});
        if(model==='@builtIn'&&!builtInReady){
          reply.textContent='Проверяю и загружаю Qwen с диска…';
          await loadBundled();builtInReady=true;localName='';modeLabel();$('dropGGUF').hidden=false;
          reply.textContent='Формирую ответ…';
        }
        $('stopAI').hidden=false;$('submit').hidden=true;
        answer=await gguf.complete(input,context,history,text=>{reply.textContent=text;bottom();});
      }else answer=await call('ask',{prompt:input,source,expected,model,history,code:source==='editor'?work.text():''});
      if(model&&!skill?.tool&&index===asked)history=[...history,{role:'user',content:prompt},{role:'assistant',content:answer}].slice(-4);
      reply.textContent=answer;
    }
  }catch(e){reply.textContent=e.message.replace(/^Error invoking remote method '.*?': Error: /,'');}
  finally{switchCommand=false;pauseModel();$('model').disabled=$('chooseGGUF').disabled=false;$('stopAI').hidden=true;$('submit').hidden=false;pending=false;$('submit').disabled=false;bottom();}
}
$('ask').onsubmit=e=>{e.preventDefault();ask();};
$('prompt').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();ask();}};
async function act(action,value){
  switch(action){
    case 'addMark':case 'star':case 'bookmarks':case 'profile':case 'spaces':case 'install':case 'sleep':
      await spaces.act(action,value);break;
    case 'skills':showSkills();break;
    case 'home':if(active().url)await go('new');else page('browser');break;
    case 'browser':case 'terminal':case 'editor':case 'settings':page(action);break;
    case 'shelf':$('filter').value='';page('shelf');break;
    case 'artex':document.body.classList.toggle('noAside');localStorage.setItem('closedAside',document.body.classList.contains('noAside')?'1':'0');layout();break;
    case 'address':$('url').focus();$('url').select();break;
    case 'clip':if(!active().url)edit();else edit(await call('clip',spaces.expected()));break;
    case 'addNote':edit();break;
    case 'cancelNote':page('shelf');break;
    case 'clear':$('messages').replaceChildren();$('intro').hidden=false;history=[];asked++;break;
    case 'voice':{
      const btn=one('voice');btn.disabled=true;
      $('prompt').focus();toast('Слушаю одну команду…');
      try{const phrase=await call('voice');if(phrase){$('prompt').value=phrase;toast('Проверьте команду и нажмите Enter');}}
      finally{btn.disabled=false;}
      break;
    }
    case 'summary':
      if(!active().url){toast('Сначала откройте страницу');break;}
      $('source').value='page';$('prompt').value='Кратко перескажи эту страницу';$('prompt').focus();break;
    case 'lookup':$('prompt').value='Найди на полке ';$('prompt').focus();break;
    case 'hint':message('answer','Попробуйте «Открой YouTube», «Вкладка два», «Следующая вкладка», «Профиль Работа», «Добавь в закладки», «Сохрани страницу» или «Открой редактор».\\n\\nДля диктовки нажмите микрофон или Win + H в поле ввода.'.replaceAll('\\n','\n'));break;
    case 'open':await go('new',value);break;
    case 'openDoc':case 'newDoc':case 'saveAs':await work.fileAction(action);break;
    case 'save':if(mode==='editor')await work.fileAction('save');else if(mode==='note')$('noteForm').requestSubmit();break;
    case 'startShell':await work.shell();break;
    case 'stopShell':if(confirm('Завершить процессы терминала?'))await call(action);break;
    case 'syncOff':case 'syncNow':syncState(await call(action));break;
    case 'models':await refreshModels(true);break;
    case 'getModel':await go('new','https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/tree/main');break;
    case 'ollama':await go('new','https://ollama.com/download/windows');break;
    default:if(/^\d$/.test(action))await go('index',Number(action));else await go(action,value);
  }
}
for(const btn of document.querySelectorAll('button[data-act]'))btn.onclick=()=>act(btn.dataset.act);
$('urlform').onsubmit=e=>{e.preventDefault();go('navigate',$('url').value);};
$('url').onkeydown=e=>{if(e.key==='Escape'){$('url').value=active().url;$('url').blur();}};
$('searchForm').onsubmit=e=>{e.preventDefault();go('navigate',$('search').value);$('search').value='';};
$('tabs').onwheel=e=>{$('tabs').scrollLeft+=e.deltaY;};
document.addEventListener('keydown',e=>{
  if(mode==='terminal'&&e.target.closest('#term'))return;
  const a=hotkey(e);if(a){e.preventDefault();e.stopPropagation();act(a);}
},true);
window.mango.listen((topic,v)=>{
  if(topic==='tabs'&&tabs)renderTabs(v);
  if(topic==='modelDownload'){
    $('getQwen').disabled=v.busy;
    $('getQwen').textContent=v.busy?v.msg:'Скачать Qwen2.5 · 1,12 ГБ';
    $('ggufInfo').textContent=v.msg;
    if(!v.busy)toast(v.msg);
  }
  if(topic==='action')act(v);
  if(topic==='notes')setNotes(v);
  if(topic==='sync')syncState(v);
  if(topic==='notice')toast(v);
  if(topic==='output')work.output(v);
  if(topic==='exit')work.exit();
});
async function init(){
  const initial=await call('init');sites=initial.sites;
  $('termName').textContent=initial.platform==='win32'?'PowerShell':'Bash';
  bundled=initial.bundled;$('getQwen').hidden=bundled;
  filterTabs=tabShelf(layout);
  renderTabs(initial.browser);spaces.init(initial.profiles);profileSkills(initial.profiles.active);quick();setNotes(initial.notes);syncState(initial.sync);
  page('browser');new ResizeObserver(layout).observe($('surface'));
  if(localStorage.getItem('closedAside')==='1'||(!localStorage.getItem('closedAside')&&innerWidth<1060))document.body.classList.add('noAside');
  await refreshModels();
}
init();
