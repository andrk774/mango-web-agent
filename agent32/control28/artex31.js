/* Local desktop and Web Agent companion. Text from pages and models is never executed. */
(() => {
'use strict';
if (!['localhost','127.0.0.1','[::1]'].includes(location.hostname) || window.top!==window || document.querySelector('mango-artex')) return;
const page=location.pathname.endsWith('/control-deck/artex.html');
const get=id=>document.getElementById(id);
const api='/agent/control-deck/command';
async function send(body, signal, keepalive=false) {
  const r=await fetch(api,{method:'POST',cache:'no-store',keepalive,credentials:'omit',
    headers:{'Content-Type':'application/json','X-Mango':'1'},
    body:JSON.stringify(body),signal:signal||AbortSignal.timeout(12000)});
  const data=await r.json().catch(()=>({}));
  if (!r.ok) throw Error(data.detail||'Проверьте локальное соединение.');
  return data;
}
const ask=(op,args={},signal)=>send({target:'artex',op,...args},signal);
const norm=s=>String(s||'').toLowerCase().replace(/ё/g,'е').replace(/[«»"“”?!.,:]/g,' ').replace(/\s+/g,' ').trim();
function node(tag,text){const n=document.createElement(tag);n.textContent=text;return n}
let nativeTarget=null, revision=0;
if (page) {
 const doc=get('doc'), template=doc.cloneNode(true),info=get('info');
 function sample(){
   doc.replaceChildren(...template.cloneNode(true).childNodes);revision++;
   get('expand').onclick=()=>{
     get('formats').hidden=!get('formats').hidden;
     get('expand').setAttribute('aria-expanded',String(!get('formats').hidden));
     info.textContent=get('formats').hidden?'Список свёрнут':'Форматы открыты';
   };
   get('query').value=''; info.textContent='Локальный пример · Forma 3D';
 }
 sample();
 get('sample').onclick=sample;
 get('load').onclick=()=>get('file').click();
 get('file').onchange=async e=>{
   const f=e.target.files[0];e.target.value='';if(!f)return;
   if (f.size>2097152||!/\.(txt|md|json|csv)$/i.test(f.name)){info.textContent='Выберите текстовый файл до 2 МиБ.';return}
   const id=++revision;
   const txt=await f.text().catch(()=>null);
   if(id!==revision)return;
   if(!txt?.trim()||txt.includes('\0')){info.textContent='Файл пуст или не содержит обычный текст.';return}
   doc.replaceChildren(node('h2',f.name),node('p',txt));doc.scrollTop=0;info.textContent='Файл открыт в этой вкладке';
 };
 get('find').onclick=()=>{
   const q=get('query').value.trim();
   if(!q){info.textContent='Введите текст для поиска.';return}
   doc.querySelectorAll('mark').forEach(m=>m.replaceWith(m.textContent));doc.normalize();
   let count=0;
   for(const n of doc.querySelectorAll('p:not([hidden]),h2')){
     const text=n.textContent, exp=new RegExp(q.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&'),'giu');
     let prev=0;
     for(const m of text.matchAll(exp)){
       if(count>=200)break;
       if(!prev)n.replaceChildren();
       n.append(text.slice(prev,m.index),node('mark',m[0]));
       prev=m.index+m[0].length;count++;
     }
     if(prev)n.append(text.slice(prev));
   }
   const hit=doc.querySelector('mark');
   if(hit)doc.scrollTop+=hit.getBoundingClientRect().top-doc.getBoundingClientRect().top-55;
   info.textContent='Совпадений · '+count+(count===200?'+':'');
 };
 get('query').onkeydown=e=>{if(e.key==='Enter')get('find').click()};
 get('reset').onclick=()=>{doc.scrollTop=0;get('query').value='';doc.querySelectorAll('mark').forEach(m=>m.replaceWith(m.textContent));info.textContent='Начало текста'};
}
const host=document.createElement('mango-artex');
(page?get('mount'):document.body).append(host);
const ui=host.attachShadow({mode:'open'});
ui.innerHTML=`<style>
:host{all:initial;display:block;position:relative;z-index:1001;font:14px/1.45 "Segoe UI",system-ui,sans-serif;color:#163934}
*,*:after,*:before{box-sizing:border-box}button,input,textarea,select{font:inherit;color:inherit}button,summary,select{cursor:pointer}
[hidden]{display:none!important}button{border:1px solid #dbe6df;background:white;padding:10px 11px;border-radius:12px;font-weight:620}button:hover{background:#f0f8f3;border-color:#71ae99}button:disabled{opacity:.55;cursor:default}button:focus-visible,textarea:focus,select:focus{outline:3px solid #8fc8b8;outline-offset:1px}
#wrap{padding:20px;background:white;border:1px solid #d9e3de;border-radius:22px;box-shadow:0 6px 24px #0c362a08;max-width:100%}
:host(.float){position:fixed;bottom:17px;right:18px;z-index:2147483645}
:host(.float) #wrap{box-shadow:0 16px 60px #01281c30;width:min(368px,94vw);max-height:88vh;overflow:auto}
#open{background:#105c50;color:white;box-shadow:0 4px 12px #173f3733;border:1px solid #87c2ac;border-radius:24px;padding:11px 18px}
.row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
#top{margin-bottom:14px}.spark{background:#daf0e5;font-size:24px;color:#136650;width:39px;text-align:center;line-height:39px;border-radius:13px}
b{font-size:18px;letter-spacing:-.5px}.grow{flex:1}
small,.sub{display:block;color:#58716b;font-size:12px;font-weight:450;line-height:1.35}
#stop{background:#fff4ef;border:1px solid #f4dcd1;color:#a24334}#stop:hover{background:#ffdfd7}
#mode{display:grid;grid-template-columns:1fr 1fr;gap:7px}#mode button{text-align:left;padding:11px 12px;line-height:1.3}#mode small{margin-top:4px}
#mode button[aria-pressed=true]{background:#e7f5ed;color:#085847;border-color:#1a876c;box-shadow:inset 0 0 0 .5px #1a876c}
textarea,select,input{width:100%;border:1px solid #c8dad2;background:#fbfcfb;border-radius:11px;padding:10px;min-width:0}textarea{resize:vertical;min-height:65px;margin-top:7px}label{display:block;margin:14px 0 6px;font-size:13px;font-weight:650}
#go,#yes,#pair{color:white;background:#096454;border-color:#096454}#go:hover,#yes:hover,#pair:hover{background:#0c483e}
#go{flex:1}#mic.active{background:#ffdbbc}#examples,#choices{margin:6px 0 12px;display:flex;gap:5px;flex-wrap:wrap}#examples button,#choices button{border-radius:20px;font-size:12px;padding:6px 10px}
#answer{white-space:pre-wrap;overflow-wrap:anywhere;max-height:240px;overflow:auto;padding:13px;border-radius:13px;background:#f0f5f2;margin:14px 0;display:block}
#confirm{margin-bottom:12px}#confirm button{flex:1}
details{border-top:1px solid #e5ede8;padding:11px 0}details:last-of-type{padding-bottom:0}summary{font-weight:620;list-style:none}summary:after{content:'＋';float:right}details[open] summary:after{content:'−'}
details p{margin:8px 0;font-size:13px}#qr{width:100%;max-width:225px;margin:8px auto;display:block}#linkInfo{overflow-wrap:anywhere}
#history{padding-left:22px;font-size:13px;max-height:140px;overflow:auto}
#ring{position:fixed;pointer-events:none;border:3px solid #ee9936;border-radius:13px;box-shadow:0 0 0 3px white,0 4px 18px #a3551838;z-index:2147483646}
#ring span{position:absolute;bottom:calc(100% + 5px);left:-4px;font-weight:650;padding:4px 10px;background:#183735;color:white;border-radius:8px;white-space:nowrap;max-width:72vw;overflow:hidden;text-overflow:ellipsis}
#ring.low span{bottom:auto;top:calc(100% + 5px)}
@media(max-width:760px){#wrap{padding:14px}#mode button{padding:9px}#top{margin-bottom:10px}#examples button{font-size:11px}#answer{margin:10px 0}textarea{min-height:54px}}
</style>
<div id="ring" hidden><span></span></div>
<button id="open" hidden>✦ Artex</button>
<div id="wrap">
<div class="row" id="top"><div class="spark">✦</div><div class="grow"><b>Artex</b><small id="scope">Текущая вкладка</small></div><button id="stop" title="Дважды Esc">■ Стоп</button><button id="hide" title="Свернуть">×</button></div>
<div id="mode">
<button data-mode="guide">◎　Покажи<small>Выделить элемент</small></button>
<button data-mode="plan">≡　План<small>Только шаги</small></button>
<button data-mode="background">▤　В фоне<small>Без фокуса мыши</small></button>
<button data-mode="drive">↗　Выполни<small>С подтверждением</small></button>
</div>
<label for="task">Команда или вопрос</label>
<textarea id="task" rows="2" maxlength="480" autocomplete="off" placeholder="Где кнопка поиска?"></textarea>
<div id="examples"></div>
<div class="row"><button id="mic" title="Запись на этом устройстве до 4 секунд">Микрофон</button><button id="go">Показать</button></div>
<output id="answer" aria-live="polite"></output><div id="choices" hidden></div>
<div id="confirm" class="row" hidden><button id="yes">Разрешить шаг</button><button id="remote" hidden>На телефон</button><button id="no">Отмена</button></div>
<details id="phone"><summary>Подключить телефон</summary>
<p>Одна локальная сеть. В Mobile Bridge 0.12.12 откройте «Устройства», выберите «Artex · подсказки» и отсканируйте QR. Экран не передаётся.</p>
<label for="ip">Адрес ПК в домашней сети</label><input id="ip" inputmode="decimal" autocomplete="off">
<div class="row" style="margin-top:9px"><button id="pair">Создать QR</button><button id="unlink" hidden>Отключить</button></div>
<p id="linkInfo" role="status"></p><img id="qr" hidden alt="Приглашение для телефона">
<div id="codeBox" hidden><label for="code">Проверьте отпечаток и введите 6 цифр с телефона</label><input id="code" maxlength="6" inputmode="numeric" autocomplete="off"><button id="allow">Разрешить помощь</button></div>
</details>
<details><summary>Голос и модель</summary><label for="model">Ответы по открытому тексту</label><select id="model"><option value="">Встроенный поиск по тексту</option></select><p id="voice"></p><button id="read">Озвучить ответ</button><p>Только установленные голоса. Звук и действия не передаются во внешние сервисы. Дважды Esc отменяет очередь.</p></details>
<details><summary>Журнал сеанса</summary><ol id="history"></ol><small>Без текста команд и снимков. Хранится до обновления вкладки.</small><button id="clear">Очистить</button></details>
</div>`;
const $=id=>ui.getElementById(id),say=s=>{$('answer').textContent=s};
const modes={guide:'Показать',plan:'Составить план',background:'Выполнить в фоне',drive:'Подготовить шаг'};
let mode='guide',epoch=0,work=null,jobId='',recording=null,frame=0,expiry=0,paired=null,approval=null,pending=null;
const tips=page?['Показать форматы','Найди STL','О чём текст?']:['Где поиск?','Вниз','О чём текст?'];
const dirty=/(парол|код подтверж|плат[её]ж|сч[её]т|отправ|удал|оплат|купить|подпиш|войти|выход|перевести|токен|ключ доступа|разреш|вставить|password|delete|submit|reset account|log.?in|auth|token|send|pay\b|purchase|checkout|install|запусти скрипт|скачать|отключ|установить|\d{6}|@)/i;
const fresh=n=>{if(n!==epoch)throw new DOMException('Отменено','AbortError')};
function history(kind,t,result){
 const li=node('li',kind+' · '+result+' · '+Math.round(performance.now()-t)+' мс');
 $('history').prepend(li);if($('history').children.length>25)$('history').lastChild.remove();
}
$('clear').onclick=()=>$('history').replaceChildren();
function hideRing(){cancelAnimationFrame(frame);$('ring').hidden=true}
function stop(message='Остановлено. Новых действий не будет.',relay=true){
 epoch++; if(nativeTarget&&work)ask('win-stop',{approved:true}).catch(()=>{}); clearTimeout(expiry);hideRing();
 if(jobId){ask('cancel',{id:jobId}).catch(()=>{});jobId=''}
 work?.abort();work=null;recording?.();window.speechSynthesis?.cancel();
 if(relay&&paired?.live&&approval)peer('assist-stop').catch(()=>{});
 pending=null;approval=null;
 $('choices').replaceChildren();$('choices').hidden=$('confirm').hidden=true;
 $('yes').disabled=$('remote').disabled=false;$('go').disabled=false;
 if(message)say(message);
}
function choose(m,relay=true){
 if(!(m in modes))return;
 stop('',relay&&!!approval);mode=m;$('go').textContent=modes[m];
 ui.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
 say({guide:'Назовите элемент. Я выделю его без нажатия.',plan:'До шести строк. Покажу шаги без выполнения.',drive:'Перед каждым действием проверим цель.',background:'Разрешённые действия выполняются без перемещения системного указателя.'}[mode]);
}
for(const b of ui.querySelectorAll('[data-mode]'))b.onclick=()=>choose(b.dataset.mode);
for(const s of tips){
 const b=node('button',s);b.onclick=()=>{stop('');$('task').value=s;$('task').focus()};$('examples').append(b)
}
choose(mode);
function show(open){
 $('wrap').hidden=!open;$('open').hidden=open;
 if(!open){stop('');disconnect()}
}
if(!page){host.className='float';show(false)}
$('hide').hidden=page;
$('hide').onclick=()=>show(false);$('open').onclick=()=>show(true);
$('stop').onclick=()=>{stop();window.dispatchEvent(new Event('mango-artex-stop'))};$('no').onclick=()=>stop();
$('task').oninput=()=>stop('Команда изменена. Проверьте новый текст.');
$('task').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();$('go').click()}};
let esc=-2000;
addEventListener('keydown',e=>{
 if(e.altKey&&e.shiftKey&&e.code==='KeyA'){e.preventDefault();show(true);$('task').focus()}
 if(e.key==='Escape'){if(performance.now()-esc<1100)stop();esc=performance.now()}
},true);
for(const ev of ['pointerdown','keydown','wheel'])addEventListener(ev,e=>{
 if(e.isTrusted&&!e.composedPath().includes(host)&&(pending||work))stop('Вы взяли управление. Шаг отменён.');
},true);
addEventListener('blur',()=>{if(pending||recording)stop('Окно сменилось. Шаг отменён.')});
addEventListener('pagehide',()=>{stop('');disconnect()});
document.addEventListener('visibilitychange',()=>{if(document.hidden){stop('Вкладка скрыта. Задание остановлено.');disconnect()}});
const title=e=>(e.getAttribute('aria-label')||e.getAttribute('placeholder')||e.innerText||e.title||'').trim().replace(/\s+/g,' ').slice(0,100);
function controls(){
 return [...document.querySelectorAll('button,a[href],summary,[role=button],input[type=search]')].filter(e=>{
  const r=e.getBoundingClientRect();
  return e.isConnected&&!e.disabled&&r.width>3&&r.height>3&&getComputedStyle(e).visibility==='visible'&&
    !e.closest('[hidden],[inert],[aria-hidden=true]')&&!e.closest('form')?.querySelector('[type=password],[type=file]')&&title(e)&&!dirty.test(title(e))
 });
}
function guide(el,label){
 hideRing();
 const ring=$('ring'),until=performance.now()+12500;
 ring.querySelector('span').textContent=label;
 const update=()=>{
  if(!el.isConnected||performance.now()>until){hideRing();return}
  const r=el.getBoundingClientRect();
  if(!r.width||!r.height){hideRing();return}
  Object.assign(ring.style,{left:r.x-4+'px',top:r.y-4+'px',width:r.width+8+'px',height:r.height+8+'px'});
  ring.classList.toggle('low',r.top<42);
  ring.hidden=false;frame=requestAnimationFrame(update);
 };
 update()
}
function pageText(){
 const el=(page?get('doc'):document.querySelector('main')||document.body);
 return (el?.innerText||'').split('\n').filter(l=>!dirty.test(l)).join('\n').slice(0,6000)
}
function summarize(q,context){
 const words=norm(q).split(' ').filter(t=>t.length>2);
 const rows=context.split(/[\n]+|(?<=[.!?])\s+/u).map(s=>s.trim()).filter(s=>s.length>4);
 if(!rows.length)return 'Недостаточно открытого текста.';
 const rank=s=>words.filter(t=>norm(s).includes(t)).length;
 return rows.sort((a,b)=>rank(b)-rank(a)).slice(0,3).join('\n').slice(0,680);
}
function describe(q){
 const cmd=norm(q).replace(/^(?:артекс|artex) /,'');
 if(!cmd||dirty.test(q))throw Error('Для личных данных и важных операций используйте ручное управление.');
 if(/^(вверх|вниз|прокрути (вверх|вниз)|scroll (up|down))$/.test(cmd)){
   return {op:'scroll',dy:/вверх|up/.test(cmd)?-1:1,label:cmd}
 }
 if(/^(о чем|расскажи|объясни|ответь|кратко|что |какие |как |почему |вопрос |выдели главное|перескажи)/.test(cmd))
   return {op:'read',label:'Ответить по видимому тексту',q};
 const fill=q.trim().match(/^(?:введи|напечатай|найди|поищи|search|type)\s+(.+)$/iu);
 const want=fill?'поиск':cmd.replace(/^(?:(?:где|нажми|открой|выдели|подсвети|покажи где|кликни|кнопка|кнопку|на|раздел|click|open|show) )+/,'').replace(/^поиска$/,'поиск');
 let hits=controls().filter(e=>fill?e.type==='search':norm(title(e))===want);
 if(!hits.length&&!fill)hits=controls().filter(e=>norm(title(e)).includes(want));
 if(!hits.length)throw Error('Элемент не найден. Уточните название или откройте нужную панель.');
 const plans=hits.map(e=>({
    op:fill?'fill':'click',el:e,name:title(e),href:e.getAttribute('href'),value:e.value,
    query:fill?fill[1].trim().replace(/^[«"]|[»"]$/g,''):'',
    search:!!fill&&/^(найди|поищи|search)/i.test(cmd),
    label:fill?'Ввести в поиск «'+fill[1]+'»':'Нажать «'+title(e)+'»'
 }));
 return plans.length===1?plans[0]:{op:'choose',hits:plans,label:'Выберите один из '+hits.length+' элементов'};
}
function checkPlan(x){
 if(!x.el)return;
 if(!controls().includes(x.el)||title(x.el)!==x.name||x.href!==x.el.getAttribute('href')||
    (x.op==='fill'&&x.value!==x.el.value))throw Error('Элемент изменился. Проверьте цель заново.');
}
function permitted(x) {
 if(x.op==='native')return x.can; if(x.op==='scroll')return true;
 if(x.op==='fill')return page&&x.el===get('query');
 const e=x.el;
 if(page&&e.hasAttribute('data-artex-safe'))return true;
 if(e.tagName==='SUMMARY')return true;
 if(mode==='background')return false;
 if(e.tagName==='A'&&!e.download&&!e.hasAttribute('download')&&!e.target){
   const url=new URL(e.href,location.href);
   return url.origin===location.origin&&/^\/agent\/(?:control-deck\/(?:devices\.html|service\.html|artex\.html)?|)$/.test(url.pathname)&&!url.search;
 }
 return !!e.closest('#nav')||e.id==='rail-toggle'||e.id==='menu';
}
function fail(err,n){
 if(n!==epoch)return;
 stop(err.name==='AbortError'?'Действие отменено.':err.message||'Не удалось завершить шаг.');
}
function authorize(x,n){
 pending={x,n,url:location.href,revision,mode,until:performance.now()+30000};
 $('confirm').hidden=false;$('remote').hidden=!paired?.live||x.op==='native';
 $('yes').disabled=$('remote').disabled=false;
 say(x.label+'\nРазрешить один шаг? Осталось не более 30 секунд.');
 expiry=setTimeout(()=>{if(n===epoch)stop('Время истекло. Запросите шаг заново.')},30000);
}
async function commit(fromPhone=false){
 const p=pending;if(!p||(!fromPhone&&approval))return;
 const {x,n}=p;
 try{
  fresh(n);
  if(p.url!==location.href||p.revision!==revision||p.mode!==mode||document.hidden||p.until<=performance.now())throw Error('Цель или условия изменились.');
  if(fromPhone&&(!paired?.live||!approval))throw Error('Телефон отключён.');
  checkPlan(x);if(!permitted(x))throw Error('Для этого действия нужен ручной ввод.');
  clearTimeout(expiry);pending=null;approval=null;$('confirm').hidden=true;hideRing();
  if(x.op==='native'){
   const result=await native('win-act',{...x.ref,approved:true},work.signal);
   fresh(n);return next(n,result.message)
  }
  const e=x.el;
  if(mode==='drive'&&e){e.scrollIntoView({block:'nearest'});e.focus({preventScroll:true});fresh(n);checkPlan(x)}
  if(x.op==='scroll'){
   const area=page&&get('doc').scrollHeight>get('doc').clientHeight?get('doc'):document.scrollingElement;
   const before=area.scrollTop;area.scrollTop+=x.dy*Math.round(area.clientHeight*.72);
   return next(n,before===area.scrollTop?'Достигнут край страницы.':'Страница прокручена.')
  }
  if(x.op==='fill'){
   e.value=x.query;e.dispatchEvent(new Event('input',{bubbles:true}));
   if(e.value!==x.query)throw Error('Ввод не подтверждён.');
   if(x.search)get('find').click();
   return next(n,x.search?get('info').textContent:'Текст введён.')
  }
  const prior=e.getAttribute('aria-expanded');
  e.click();fresh(n);
  if(prior!==null&&e.isConnected&&prior===e.getAttribute('aria-expanded'))throw Error('Элемент не изменился. Повторять автоматически не буду.');
  next(n,page?get('info').textContent:'Нажатие передано. Проверьте результат.')
 }catch(e){fail(e,n)}
}
let lines=[],started,done=[],remoteTask=false;
function next(n,message){
 fresh(n);history(modes[mode],started,message.startsWith('Достигнут')?'край':'готово');
 done.push(message);
 if(lines.length){setTimeout(()=>{if(n===epoch)step(n)},130);return}
 work=null;$('go').disabled=false;say(done.join('\n'));
}
async function step(n,resolved){
 try{
  fresh(n);started=performance.now();
  const q=resolved?'':lines.shift();
  const x=resolved||(nativeTarget?await nativePlan(q,work.signal):describe(q));
  fresh(n);
  if(mode==='plan'){
   const steps=[x.label];
   for(const text of lines){
     try{steps.push(nativeTarget?'Проверить «'+text+'»':describe(text).label)}
     catch{steps.push('Проверить после предыдущего шага · '+text)}
   }
   lines=[];return next(n,'Только план · без нажатий\n'+steps.map((s,i)=>(i+1)+'. '+s).join('\n'))
  }
  if(x.op==='choose'){
   $('choices').replaceChildren();$('choices').hidden=false;
   x.hits.slice(0,10).forEach((y,i)=>{
    const b=node('button',(i+1)+' · '+y.name);b.onmouseenter=()=>{if(y.el)guide(y.el,y.name)};
    b.onclick=()=>{if(n!==epoch)return;$('choices').hidden=true;hideRing();step(n,y)};
    $('choices').append(b);
   });
   say(x.label);return
  }
  if(x.op==='read'){
   const content=pageText();
   if(!$('model').value||remoteTask)return next(n,summarize(x.q,content));
   if(!content)throw Error('Нет доступного текста.');
   say('Artex читает текст локально…');
   jobId=Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('');
   const answer=await ask('answer',{id:jobId,question:x.q,context:content,model:$('model').value,approved:true},work.signal);
   fresh(n);jobId='';return next(n,answer.answer)
  }
  checkPlan(x);
  if(mode==='guide'){
   lines=[];
   if(x.op==='native'){
    const r=await native('win-guide',{...x.ref,approved:true},work.signal);fresh(n);return next(n,r.message)
   }
   if(!x.el)return next(n,'Для прокрутки используйте колесо мыши или клавиши Page Up и Page Down.');
   const rect=x.el.getBoundingClientRect();
   guide(x.el,x.name);
   const pos=rect.top>innerHeight?'ниже видимой части экрана':rect.bottom<0?'выше видимой части экрана':'выделено на экране';
   return next(n,'«'+x.name+'» · '+pos+'. Нажатий не было.')
  }
  if(!permitted(x))throw Error('Могу показать этот элемент. Для нажатия нужен ручной ввод.');
  if(x.el&&mode!=='background')guide(x.el,x.name);
  authorize(x,n)
 }catch(e){fail(e,n)}
}
function run(phone=false){
 const q=$('task').value.trim();
 stop('',!phone&&!!approval);
 if(!q)return say('Введите команду или выберите пример.');
 if(/^(стоп|отмена|stop)$/i.test(q))return stop();
 lines=q.split(/\n+|,\s*затем\s+/i).map(s=>s.trim()).filter(Boolean);
 if(lines.length>6||lines.some(l=>l.length>220||dirty.test(l)))return say('До шести коротких команд. Личные данные и важные операции недоступны.');
 if(nativeTarget&&phone)return say('Команды телефона доступны только внутри Mango.');
 if(mode==='guide'&&lines.length>1)return say('Показываю по одному элементу. Для списка выберите «План».');
 done=[];remoteTask=phone;work=new AbortController();$('go').disabled=true;step(epoch);
}
$('go').onclick=()=>run();$('yes').onclick=()=>commit();$('model').onchange=()=>stop('Выбор модели изменён.');
$('mic').onclick=async()=>{
 if(recording){recording();return}
 stop('Разрешите микрофон для короткой записи.');
 const n=epoch;let stream,ctx,proc,timeout;
 const cleanup=()=>{
  clearTimeout(timeout);stream?.getTracks().forEach(t=>t.stop());
  if(proc){proc.onaudioprocess=null;proc.disconnect()}
  ctx?.close().catch(()=>{});
 };
 try{
  stream=await navigator.mediaDevices.getUserMedia({audio:true,video:false});fresh(n);
  ctx=new AudioContext({sampleRate:16000});
  if(ctx.sampleRate!==16000)throw Error('Нужна частота 16 кГц.');
  const bytes=new Int16Array(64000);
  let used=0;
  proc=ctx.createScriptProcessor(2048,1,1);
  proc.onaudioprocess=e=>{
   for(const sample of e.inputBuffer.getChannelData(0)){
    if(used>=bytes.length)break;
    bytes[used++]=Math.max(-32768,Math.min(32767,Math.round(sample*32767)));
   }
  };
  ctx.createMediaStreamSource(stream).connect(proc);proc.connect(ctx.destination);
  $('mic').textContent='Завершить';$('mic').classList.add('active');say('Слушаю до четырёх секунд. Для остановки нажмите «Стоп».');
  recording=async()=>{
   cleanup();recording=null;$('mic').classList.remove('active');$('mic').textContent='Микрофон';
   if(n!==epoch)return;
   if(used<1600)return say('Слишком короткая запись.');
   let raw='';const pcm=new Uint8Array(bytes.buffer,0,used*2);
   for(let i=0;i<pcm.length;i+=8192)raw+=String.fromCharCode(...pcm.subarray(i,i+8192));
   try{
    say('Распознаю на ПК…');
    const r=await ask('listen',{audio:btoa(raw)});fresh(n);
    if(/^(стоп|отмена)$/i.test(r.text))return stop();
    $('task').value=r.text;say(r.text?'Проверьте фразу и нажмите кнопку выбранного режима.':'Не удалось распознать фразу.')
   }catch(e){fail(e,n)}
  };
  timeout=setTimeout(recording,4000)
 }catch(e){cleanup();if(n===epoch)say('Запись недоступна. Проверьте разрешение микрофона или введите текст.')}
};
$('read').onclick=()=>{
 const voice=window.speechSynthesis?.getVoices().find(v=>v.localService&&/^ru/i.test(v.lang));
 if(!voice){$('voice').textContent='Русский системный голос не установлен.';return}
 speechSynthesis.cancel();const phrase=new SpeechSynthesisUtterance($('answer').textContent);
 phrase.voice=voice;phrase.lang=voice.lang;speechSynthesis.speak(phrase)
};
window.speechSynthesis?.getVoices();
function peer(op,args={},link=paired){
 if(!link)return Promise.reject(Error('Нет подключения.'));
 return send({target:'center',op,token:link.token,...args},AbortSignal.timeout(3500),op==='stop')
}
function disconnect(message=''){
 const prev=paired;paired=null;
 if(prev){peer('stop',{},prev).catch(()=>{});stop('Связь завершена. Очередь очищена.',false)}
 $('qr').hidden=$('codeBox').hidden=$('unlink').hidden=$('remote').hidden=true;
 $('qr').removeAttribute('src');$('code').value='';$('pair').hidden=false;$('linkInfo').textContent=message;
}
$('unlink').onclick=()=>disconnect('Отключено.');
$('phone').ontoggle=async()=>{
 if(!$('phone').open||paired||$('ip').value)return;
 try{const d=await send({cmd:'state',interfaces:true});$('ip').value=d.ips?.[0]||''}
 catch{$('linkInfo').textContent='Введите IPv4 вашего ПК вручную.'}
};
$('pair').onclick=async()=>{
 $('pair').disabled=true;
 try{
  const d=await send({target:'center',op:'new',approved:true,ip:$('ip').value.trim()});
  if(document.hidden||$('wrap').hidden){peer('stop',{},d).catch(()=>{});return}
  paired=d;$('qr').src=d.qr;$('qr').hidden=false;$('pair').hidden=true;$('unlink').hidden=false;
  $('linkInfo').textContent='Отпечаток · '+d.check;poll(d)
 }catch(e){$('linkInfo').textContent=e.message}
 finally{$('pair').disabled=false}
};
$('allow').onclick=async()=>{
 const link=paired;if(!link)return;
 try{
  const d=await peer('allow',{scopes:['assist'],code:$('code').value,approved:true});
  if(paired===link){link.serial=d.assist.serial;link.live=true;$('code').value='';$('codeBox').hidden=true}
 }catch(e){$('linkInfo').textContent=e.message}
};
$('remote').onclick=async()=>{
 if(!pending||!paired?.live||approval||pending.x.op==='native')return;
 const link=paired,n=epoch;
 $('yes').disabled=$('remote').disabled=true;
 try{
  const text=(document.title.slice(0,45)+' · '+pending.x.label).slice(0,220);
  const r=await peer('assist-preview',{mode,text,approved:true,serial:link.serial});
  fresh(n);approval=r.id;say('Сверьте и подтвердите на телефоне\n'+text);
 }catch(e){fail(e,n)}
};
async function poll(link){
 while(paired===link){
  try{
   const d=await peer('status',{},link);
   if(paired!==link)return;
   if(d.state==='ready'&&!link.live){
    $('qr').hidden=true;
    if(!d.offered.includes('assist'))return disconnect('Отметьте на телефоне «Artex · подсказки» и создайте новый QR.');
    $('codeBox').hidden=false;$('linkInfo').textContent=d.name+' · '+link.check;
   }else if(d.state==='live'){
    const a=d.assist;
    if(!a)return disconnect('Разрешение отозвано.');
    if(link.serial&&a.serial!==link.serial)stop('Запрос остановлен или устарел.',false);
    link.serial=a.serial;link.live=true;
    if(!a.fresh&&remoteTask&&work)stop('Телефон перестал отвечать. Задание остановлено.',false);
    $('linkInfo').textContent=d.name+' · подключено только управление Artex';
    if(a.kind==='task'||(a.kind==='preview'&&a.accepted&&a.id===approval)){
     const n=epoch;
     const r=await peer('assist-take',{serial:a.serial,id:a.id},link);
     if(link!==paired)return;
     link.serial=r.serial;
     if(n===epoch&&!document.hidden){
      if(a.kind==='task'){
       choose(a.mode,false);$('task').value=a.text;run(true)
      }else if(pending&&a.id===approval)await commit(true)
     }
    }
   }
  }catch{if(paired===link)disconnect('Соединение прервано. Подключитесь заново.');return}
  await new Promise(r=>setTimeout(r,450))
 }
}
const native=(op,data,signal)=>ask(op,{...data,approved:true},signal);
async function nativePlan(q,signal){
 const name=norm(q).replace(/^(?:(?:где|нажми|открой|подсвети|кнопка|кнопку|на) )+/,'');
 if(mode==='background')throw Error('Фоновый режим доступен только в Mango.');
 const window=nativeTarget;
 const list=await native('win-controls',{window},signal);
 const all=list.items.filter(x=>!dirty.test(x.name));
 get('winInfo').textContent='Кнопки · '+(all.slice(0,10).map(x=>x.name).join(' · ')||'нет доступных');
 let hits=all.filter(x=>norm(x.name)===name);
 if(!hits.length)hits=all.filter(x=>norm(x.name).includes(name));
 if(!hits.length)throw Error('Кнопка не найдена в выбранном окне.');
 const plans=hits.map(x=>({op:'native',name:x.name,can:x.can,label:'Windows · '+get('win').selectedOptions[0].text+' → '+x.name,
   ref:{window,button:x.id}}));
 return hits.length===1?plans[0]:{op:'choose',hits:plans,label:'Уточните кнопку'};
}
if(page){
 get('listWin').onclick=async()=>{
  stop('Обновляю список окон…');nativeTarget=null;
  const id=epoch;
  try{
   const result=await native('win-list',{});fresh(id);
   get('win').replaceChildren(new Option('Вкладка Mango',''),...result.items.map(x=>new Option(x.title,x.id)));
   get('win').hidden=false;say('Выберите окно. Названия не отправляются на телефон.')
  }catch(e){fail(e,id)}
 };
 get('win').onchange=()=>{
   stop('Цель изменена. Введите название кнопки.');nativeTarget=get('win').value;
   $('scope').textContent=nativeTarget?'Окно Windows':'Текущая вкладка';
   get('winInfo').textContent=nativeTarget?'Подсветка стандартных кнопок и разовая навигация.':'';
 };
}
ask('capabilities').then(d=>{
 $('voice').textContent=d.voice?'Vosk · распознавание на этом ПК.':'Микрофон требует комплекта Vosk для вашей системы. Текст доступен.';
 $('mic').disabled=!d.voice;
 for(const model of d.models)$('model').append(new Option(model,model));
 if(page)get('native').hidden=!d.windows;
}).catch(()=>{$('voice').textContent='Нет связи с локальным движком.'});
})();
