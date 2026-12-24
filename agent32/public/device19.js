'use strict';
const device19=(()=>{
 const single=document.getElementById('mango-devices');
 let end;
 const paths19={
  devices:'M2 4h20v12H2zM8 20h8M12 16v4M5 8h6m-6 4h3m7-2h4m-2-2v4',
  mouse:'M5 9a7 7 0 0 1 14 0v6a7 7 0 0 1-14 0zM12 2v8M5 10h14',
  keyboard:'M2 5h20v14H2zM6 9h.1M10 9h.1M14 9h.1M18 9h.1M6 12h.1M10 12h.1M14 12h.1M18 12h.1M8 15h8',
  audioendpoint:'M3 15v-3a9 9 0 0 1 18 0v3M3 14h4v6H3zM17 14h4v6h-4z',
  chroma:'M12 2a10 10 0 1 0 10 10c0-1-.3-2-2-2h-6a2 2 0 0 1-2-2l2-4q1-2-2-2M6 11h.1M8 7h.1M9 16h.1m6 0h.1',
  artex:'M11 3q0 8-8 9 8 1 8 9 1-8 9-9-8-1-9-9M19 2v5m-2-2h4',
  refresh:'M20 10a8 8 0 1 0-2 7M20 4v6h-6',download:'M12 3v13m-5-5 5 5 5-5M4 16v5h16v-5',
  live:'M2 5h14v14H2zM16 10l6-4v12l-6-4z',logo:'M3 19V5l9 10 9-10v14M8 18l4 4 4-4'
 };
 if(!single){modes.devices=['Устройства и RGB','Mango Device Center'];paths.devices=paths19.devices}
 const icon=(key,n=18)=>`<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${paths19[key]||paths19.devices}"/></svg>`;
 const esc=v=>String(v??'').replace(/[<>"&']/g,c=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[c]));
 const btn=(id,text,cls='')=>`<button id="${id}" class="${cls}">${text}</button>`;
 const check=(id,label,on=false)=>`<label><input type="checkbox" id="${id}" ${on?'checked':''}>${label}</label>`;
 const options=(opts,now)=>Object.entries(opts).map(([k,v])=>`<option value="${esc(k)}" ${k==String(now)?'selected':''}>${esc(v)}</option>`).join('');
 const actions={back:'Назад',forward:'Вперёд',middle:'Средняя кнопка','key:ctrl+c':'Копировать','key:ctrl+v':'Вставить','key:ctrl+z':'Отменить',true:'Вкл.',false:'Выкл.'};
 const names={dpi:'Чувствительность · DPI',poll:'Частота опроса · Гц',speed:'Скорость указателя',repeat:'Скорость повтора',delay:'Задержка повтора',game:'Игровой режим',button4:'Кнопка 4',button5:'Кнопка 5',button6:'Кнопка 6',button7:'Кнопка 7'};
 const modesRGB={static:'Постоянный',pulse:'Дыхание',cycle:'Спектр',audio:'Музыка',screen:'Экран'};
 function demoDevices(){
  return [
   {id:'mouse',kind:'mouse',name:'Mango Pulse',source:'Демо',battery:78,rgb:true,motion:true,values:{dpi:1600,poll:1000,button4:'back',button5:'forward'},limits:{dpi:{min:100,max:26000},poll:[125,500,1000],button4:Object.keys(actions).slice(0,6),button5:Object.keys(actions).slice(0,6)}},
   {id:'keyboard',kind:'keyboard',name:'Mango Keys',source:'Демо',battery:19,rgb:true,motion:true,values:{game:false,repeat:18,delay:1},limits:{game:[false,true],repeat:{min:0,max:31},delay:{min:0,max:3}}}
  ]
 }
 function art(kind){
  const keys=Array.from({length:5},(_,y)=>Array.from({length:14},(_,x)=>{
   if(y===4&&x>3&&x<10)return '';
   return `<rect x="${20+x*16}" y="${44+y*17}" width="${y===4&&x===3?109:13}" height="14" rx="2.6" fill="url(#button)" stroke="var(--light)" stroke-width=".85"/>`
  }).join('')).join('');
  return `<svg class="art" viewBox="0 0 260 166" aria-hidden="true"><defs>
   <linearGradient id="shell19" x2=".82" y2="1"><stop stop-color="#435168"/><stop offset=".37" stop-color="#252e42"/><stop offset="1" stop-color="#070d17"/></linearGradient>
   <linearGradient id="button" x2="0" y2="1"><stop stop-color="#354159"/><stop offset="1" stop-color="#141a28"/></linearGradient>
   <filter id="glow"><feGaussianBlur stdDeviation="5"/></filter></defs>${kind==='mouse'?`<g transform="rotate(26 130 84)">
   <rect x="85" y="11" width="90" height="148" rx="44" fill="var(--light)" filter="url(#glow)"/>
   <rect x="84" y="7" width="92" height="149" rx="46" fill="url(#shell19)" stroke="#66748b"/>
   <path d="M85 85q7-11 3-38Q97 8 130 8t42 40q-5 18 3 37" fill="url(#button)"/>
   <path d="M130 8v72m-39-4q39 11 78 0" stroke="#080d18" stroke-width="3" fill="none"/>
   <rect x="122" y="26" width="16" height="37" rx="8" fill="#090f18"/>
   <rect x="126" y="28" width="8" height="26" rx="4" stroke="var(--light)" stroke-width="2" fill="url(#button)"/>
   <path d="M85 75q8 34 4 45m86-45q-8 34-4 45m-51 9v-15l10 10 10-10v15" fill="none" stroke="var(--light)" stroke-width="2.5" stroke-linecap="round"/>
   <path stroke="#556987" d="M82 69v13M82 86v12" stroke-width="3" stroke-linecap="round"/></g>`:`<g transform="rotate(-11 130 83)"><rect x="11" y="40" width="238" height="98" fill="var(--light)" rx="10" filter="url(#glow)"/><rect x="11" y="34" width="238" height="100" fill="url(#shell19)" stroke="#687693" rx="10"/>${keys}</g>`}</svg>`
 }
 function mount(parent){
  end?.();
  const host=document.createElement('div');host.id='device19';parent.replaceChildren(host);
  const root=host.attachShadow({mode:'open'}),$=id=>root.getElementById(id);
  const endpoint=single?'/device-action':'api/devices';
  const here=location.hostname==='127.0.0.1'||location.hostname==='localhost';
  const profilesKey='mango-profiles-19';
  let devices=[],selected='',tab='devices',demo=false,local=false,openrgb=false,notes=[],busy=false,dead=false,engine,channel,profile='work';
  let active=null,preview,baseColor='#8e83ff',brightness=85,effect='static',liveAlert=true,lowAlert=false;
  const group=new Set(),studios=new Map(),undo=new Map(),profiles=new Map();
  const current=()=>devices.find(d=>d.id===selected);
  const note=(v,err=false)=>{if(!dead){$('notice').textContent=v;$('notice').className=err?'err':''}};
  const guard=fn=>async e=>{try{await fn(e)}catch(ex){note(ex.message||'Действие не выполнено.',true)}};
  const click=(id,fn)=>{if($(id))$(id).onclick=guard(fn)};
  async function api(op,body={},keepalive=false){
   const res=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json','X-Mango':'1'},body:JSON.stringify({op,...body}),keepalive,signal:keepalive?undefined:AbortSignal.timeout(op==='advice'?190000:35000)});
   const data=await res.json();if(!res.ok)throw Error(data.detail||'Нет связи с Mango.');return data
  }
  root.innerHTML=`<style>:host{display:block;--ink:#f3f6ff;--sub:#a6b2ca;--accent:#77f1cc;--border:#2c3648;--panel:#161e2b;--light:#8e83ff;color:var(--ink);font:14px/1.5 "Segoe UI",Arial,sans-serif;color-scheme:dark;container:desk / inline-size}
*{box-sizing:border-box}button,input,select,a{font:inherit;accent-color:var(--accent)}button,a,select,input:not([type=checkbox],[type=range]){border:1px solid #344158;border-radius:10px;background:#202a3b;color:var(--ink);padding:9px 13px;max-width:100%}button,a{cursor:pointer;display:inline-flex;justify-content:center;align-items:center;gap:8px;font-weight:550;transition:background .16s,border-color .16s;text-decoration:none}button:hover,a:hover,select:hover{border-color:#90a4c6;background:#2b374d}button:disabled{opacity:.45;cursor:default}button:focus-visible,select:focus-visible,a:focus-visible,input:focus-visible{outline:2px solid #86e3ff;outline-offset:3px}
[hidden]{display:none!important}h1,h2,h3,p{margin:0}h1{font-size:clamp(19px,2.7cqw,27px);line-height:1.2;letter-spacing:-.7px}h2{font-size:19px;line-height:1.3;letter-spacing:-.3px}h3{font-size:15px}p,small,.muted{color:var(--sub)}small{font-size:12px}svg{flex:none;vertical-align:middle}label{display:flex;align-items:center;gap:8px}input[type=checkbox]{width:17px;height:17px;margin:0;flex:none}input,select{min-width:0}input[type=range]{margin:0;width:100%;height:22px}input[type=color]{height:45px;width:68px;padding:4px!important}input[type=number]{width:96px}input[type=text]{flex:1;min-width:150px}select{cursor:pointer}b,strong{font-weight:600}p,h2,h3,b,#notice{overflow-wrap:anywhere}
#shell{background:#0d131d;padding:clamp(12px,2.3cqw,28px);border-radius:22px;min-height:560px}header,.row,.actions,nav{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.between,header{justify-content:space-between}.brand{background:var(--accent);border-radius:13px;width:44px;height:44px;display:grid;place-items:center;color:#0a2430}.over{font-size:10px;letter-spacing:2.2px;font-weight:700;color:var(--accent);text-transform:uppercase}.pill,.tag{display:inline-flex;align-items:center;gap:7px;background:#192e30;color:var(--accent);border-radius:30px;padding:5px 11px;font-size:12px}.pill:before{content:"";width:7px;height:7px;border-radius:50%;background:currentColor}.demo,.warn{color:#ffce93;background:#392b23}nav{margin:24px 0 19px;border-bottom:1px solid var(--border);gap:16px}nav button{position:relative;border:0;color:var(--sub);background:transparent;border-radius:6px 6px 0 0;padding:12px 6px}nav button[aria-selected=true]{color:var(--accent)}nav button[aria-selected=true]:after{position:absolute;content:"";bottom:-1px;height:3px;border-radius:3px;width:100%;background:var(--accent)}
.grid{display:grid;grid-template-columns: minmax(244px,29%) minmax(0,1fr);gap:18px;align-items:start}.panel,.banner{background:var(--panel);border:1px solid var(--border);padding:clamp(15px,2cqw,23px);border-radius:17px;min-width:0}.stack{display:grid;gap:16px;min-width:0;grid-template-columns:minmax(0,1fr)}.banner{background:linear-gradient(114deg,#1c3340,#1d2541);margin-bottom:18px}.banner p{max-width:610px;margin-top:6px}.primary{background:var(--accent);color:#092c29;border-color:transparent;font-weight:650}.primary:hover{background:#a4ffe3}.stop{background:#532839;color:#ffd7db}.plain{background:transparent}.box{padding:9px}.item{border:1px solid transparent;display:flex;text-align:left;justify-content:flex-start;background:#111824;width:100%;gap:12px;padding:13px 10px;border-radius:12px}.item.on{border-color:#58c9b3;background:#173338}.item span{min-width:0}.item b,.item small{display:block}.item svg{color:var(--sub)}.item.on svg{color:var(--accent)}.devices{display:grid;gap:8px;max-height:400px;overflow:auto}
.tile{display:flex;align-items:center;gap:8px;padding:12px;background:#101722;border-radius:10px}.tiles{display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(min(184px,100%),1fr))}.hero{position:relative;overflow:hidden;min-height:191px;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:18px 24px;border-radius:14px;background:radial-gradient(ellipse at 76% 64%,color-mix(in srgb,var(--light) 20%,transparent),transparent 47%),linear-gradient(110deg,#141b28,#0d1421);border:1px solid var(--border)}
.hero:before{content:"";position:absolute;inset:0;background-image:radial-gradient(#97acf53b .8px,transparent .9px);background-size:15px 15px;mask-image:linear-gradient(to left,black,transparent 85%)}.hero>div{z-index:1;min-width:0}.hero h2{font-size:clamp(20px,2.5cqw,28px);margin:7px 0 12px}.art{width:min(45%,290px);height:162px;z-index:1;overflow:visible;filter:drop-shadow(0 14px 8px #070b16aa)}
.control{display:grid;gap:8px;min-width:0}.control output{color:var(--accent);font-weight:600}.rule{border-top:1px solid var(--border);padding-top:16px}.switches{display:flex;gap:6px;flex-wrap:wrap}.switches button{flex:1}.switches .on{color:var(--accent);border-color:#58c9b3;background:#173338}.grow{flex:1}.small{font-size:12px;padding:7px 10px}.swatches button{border-radius:100%;width:27px;height:27px;background:var(--c);padding:0;border:2px solid #ffffff54}.swatches button:hover{outline:2px solid white}.signal{height:9px;border-radius:20px;background:var(--light);box-shadow:0 0 24px color-mix(in srgb,var(--light) 54%,transparent)}
#notice{color:var(--accent);margin-top:16px}#notice.err{color:#ffbd9e}.highlight{font-size:21px}.foot{margin-top:16px}.line{height:6px;border-radius:4px;background:#293445;overflow:hidden}.line div{height:100%;background:var(--accent)}#answer{white-space:pre-wrap;overflow-wrap:anywhere}.accent{color:var(--accent)}
@container desk (max-width:800px){.grid{grid-template-columns:1fr}.devices{grid-template-columns:repeat(auto-fit,minmax(min(190px,100%),1fr));max-height:229px}.art{height:134px}.hero{min-height:154px;padding:15px}.panel,.stack{gap:12px}nav{gap:8px}}
@container desk (max-width:510px){nav{justify-content:space-between;gap:0;margin:14px 0}nav button{font-size:13px;padding:12px 3px;gap:5px}nav svg{display:none}.hero{padding:12px;min-height:140px}.art{height:107px;width:39%}.brand{width:36px;height:36px}.hero h2{font-size:18px}.actions>*{flex:1}.grid{gap:12px}.over{letter-spacing:1.5px}.row{gap:8px}.panel{padding:12px}button,a,select{padding:9px 10px}.tile{flex-wrap:wrap}#shell{padding:10px}h2{font-size:17px}.item{padding:10px}.devices{max-height:181px}}
</style><div id="shell">
   <header><div class="row"><span class="brand">${icon('logo',28)}</span><div><div class="over">Mango</div><h1>Device Center</h1></div></div>
   <div class="row"><span id="connection" class="pill">Загрузка</span><a href="${single?'/live':'#live'}" rel="noopener" target="_blank">${icon('live')} Mango Live</a></div></header>
   <nav>${[['devices','Устройства'],['chroma','Chroma RGB'],['artex','Artex AI']].map(([k,n])=>btn(k,icon(k)+n)).join('')}</nav>
   <div id="banner"></div><div id="view"></div><div id="notice" role="status" aria-live="polite"></div>
   <div class="row between foot"><small>Профили хранятся в этом браузере</small><div class="row">${btn('export','Скачать копию','small plain')}${btn('import','Восстановить','small plain')}<input type="file" id="file" accept=".json" hidden></div></div>
  </div>`;
  const idKey=()=>selected+'/'+profile;
  function validate(doc){
   if(doc?.version!==1||!Array.isArray(doc.items)||doc.items.length>256)throw Error('Нужна копия профилей Mango Device Center.');
   const result=new Map();
   for(const [key,p] of doc.items){
    if(!/^(mouse|keyboard|[a-f0-9]{24})\/(work|game|studio)$/.test(key)||typeof p?.values!=='object'||!p.values||Array.isArray(p.values)||!/^#[0-9a-fA-F]{6}$/.test(p.color)||!(Number.isInteger(p.brightness)&&p.brightness>=0&&p.brightness<=100)||!Object.hasOwn(modesRGB,p.effect))throw Error('Неверная настройка профиля.');
    for(const [k,v] of Object.entries(p.values)){
     if(!Object.hasOwn(names,k)||!(k==='game'?typeof v==='boolean':k.startsWith('button')?Object.hasOwn(actions,v)&&typeof v==='string':Number.isInteger(v)&&v>=0&&v<=100000))throw Error('Неизвестная команда в профиле.')
    }
    result.set(key,{values:p.values,color:p.color,brightness:p.brightness,effect:p.effect})
   }
   return result
  }
  const dump=()=>JSON.stringify({version:1,items:[...profiles]},null,2);
  function persist(){localStorage.setItem(profilesKey,dump())}
  try{for(const [k,v] of validate(JSON.parse(localStorage.getItem(profilesKey)||'{"version":1,"items":[]}')))profiles.set(k,v)}catch{note('Не удалось загрузить локальные профили.',true)}
  click('export',()=>{
   const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([dump()],{type:'application/json'}));a.download='Mango-Profiles.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)
  });
  click('import',()=>$('file').click());
  $('file').onchange=guard(async()=>{
   const f=$('file').files[0];$('file').value='';if(!f)return;
   if(f.size>160000)throw Error('Файл слишком большой.');
   const incoming=validate(JSON.parse(await f.text()));
   if(!confirm('Восстановить профили ('+incoming.size+')? Совпадающие записи будут заменены. Устройства останутся без изменений.'))return;
   for(const [k,v] of incoming)profiles.set(k,v);persist();note('Сохранено профилей из копии — '+incoming.size)
  });
  function show(){
   if(dead)return;
   $('connection').textContent=demo?'Деморежим':local?'Локально':'Веб-версия';
   $('connection').className='pill'+(demo?' demo':'');
   for(const t of ['devices','chroma','artex'])$(t).setAttribute('aria-selected',String(tab===t));
   $('banner').innerHTML=demo?`<div class="banner row between"><p>Тестовые устройства. Настройки не меняют ваш ПК.</p>${btn('exit','Выйти из демо','small')}</div>`:!local?`<div class="banner row between"><div><h2>Подключите оборудование Windows</h2><p>Распакуйте архив и откройте Start-Mango.cmd на своём ПК. Устройства и локальные модели доступны только в запущенной на компьютере версии.</p></div>${single?'':`<a class="primary" href="Mango-Devices.zip" download>${icon('download')} Windows x64</a>`}</div>`:'';
   click('exit',()=>scan(false));
   if(tab==='devices')deviceView();else if(tab==='chroma')rgbView();else aiView();
  }
  async function scan(simulate){
   if(busy)return;
   await halt();busy=true;note('Поиск устройств…');$('connection').textContent='Поиск…';
   try{
    const data=simulate?{devices:demoDevices()}:here?await api('scan',{openrgb}):{desktop:false};
    demo=simulate;local=!simulate&&data.desktop!==false;
    devices=data.devices||[];notes=data.notes||[];
    if(!current())selected=devices[0]?.id||'';
    group.clear();for(const d of devices)if(d.motion)group.add(d.id);
    if(!group.size&&current()?.rgb)group.add(selected);
    tab='devices';show();note(notes.join(' '),notes.length>0)
   }catch(e){show();note('Не удалось обновить список. '+e.message,true)}finally{busy=false}
  }
  for(const t of ['devices','chroma','artex'])click(t,async()=>{if(t===tab||busy)return;await halt();tab=t;note('');show()});
  function inputs(d,values){
   return Object.entries(d.limits).map(([k,lim])=>{
    const value=values[k];
    if(Array.isArray(lim))return `<label class="between"><span>${names[k]}</span><select id="f-${k}">${options(Object.fromEntries(lim.map(x=>[x,actions[x]||x])),value)}</select></label>`;
    return `<div class="control"><label class="between" for="f-${k}"><b>${names[k]}</b><input type="number" aria-label="${names[k]}" id="n-${k}" min="${lim.min}" max="${lim.max}" value="${value}"></label><input type="range" id="f-${k}" min="${lim.min}" max="${lim.max}" value="${value}"></div>`
   }).join('')
  }
  function read(d){
   return Object.fromEntries(Object.keys(d.limits).map(k=>{
    let v=($('n-'+k)||$('f-'+k)).value;
    if(v==='')throw Error('Укажите значение '+names[k]);
    v=k==='game'?v==='true':k.startsWith('button')?v:Number(v);
    if(!allowed(d,k,v))throw Error('Вне диапазона устройства — '+names[k]);return [k,v]
   }))
  }
  function allowed(d,k,v){
   const l=d.limits[k];return !!l&&(Array.isArray(l)?l.includes(v):Number.isInteger(v)&&v>=l.min&&v<=l.max)
  }
  function deviceView(draft){
   const d=current(),editable=d&&Object.keys(d.limits).length>0;
   const battery=d?.battery!=null?`<span class="tag ${d.battery<=20?'warn':''}">Заряд ${Math.round(d.battery)}%</span>`:'';
   $('view').innerHTML=`<div class="grid">
    <aside class="panel stack"><div class="row between"><h2>Устройства · ${devices.length}</h2>${btn('scan',icon('refresh'),'box')}</div>
     <div class="devices">${devices.map((x,i)=>`<button class="item ${d===x?'on':''}" data-i="${i}">${icon(x.kind,24)}<span><b>${esc(x.name)}</b><small>${esc(x.source)}${x.battery!=null?' · '+Math.round(x.battery)+'%':''}${x.rgb?' · RGB':''}</small></span></button>`).join('')||'<p>Нет подключённых устройств.</p>'}</div>
     ${local?check('openrgb','OpenRGB · порт 6742',openrgb):''}
     ${demo?'':btn('try','Попробовать демо','plain')}
     ${local?'<small>После подключения или отключения устройств обновите список. Показания заряда считываются при обновлении.</small>':''}
    </aside>
    <div class="stack">${d?`<div class="hero"><div><div class="over">${esc(d.source)} · ${esc(d.kind)}</div><h2>${esc(d.name)}</h2><div class="row">${battery}${d.rgb?btn('light','Настроить RGB','small'):''}</div></div>${['mouse','keyboard'].includes(d.kind)?art(d.kind):icon(d.kind,58)}</div>
     ${editable||d.rgb?`<div class="panel stack"><div class="row between"><h2>Настройки</h2><div class="switches">${[['work','Работа'],['game','Игра'],['studio','Студия']].map(([v,n])=>btn('profile-'+v,n,profile===v?'on':'')).join('')}</div></div>
      <div class="stack rule" id="controls">${inputs(d,draft||d.values)}</div>
      ${d.source==='Windows'?'<small>Системные параметры действуют на все устройства этого типа до выхода из Windows или следующего изменения.</small>':''}
      ${Object.keys(d.values).some(k=>k.startsWith('button'))?'<small>Боковые кнопки записываются в активный профиль памяти мыши.</small>':''}
      <div class="actions">${editable?btn('apply','Применить','primary'):''}${btn('save','Сохранить профиль')}${undo.has(d.id)?btn('undo','Откатить','plain'):''}</div></div>`:
      '<div class="panel stack"><h2>Только просмотр</h2><p>Windows и Linux сообщают о подключении. Для изменения параметров выберите системный профиль Windows, совместимое устройство Razer или подключите OpenRGB.</p></div>'}`:
     `<div class="hero"><div><div class="over">Mango Chroma</div><h2>Подсветка и профили</h2><p>Проверьте цвета, режим записи и команды Artex на двух тестовых устройствах.</p></div>${art('keyboard')}</div>`}</div></div>`;
   $('scan').title='Обновить список';$('scan').setAttribute('aria-label','Обновить список');
   click('scan',()=>scan(demo));click('try',()=>scan(true));
   if($('openrgb'))$('openrgb').onchange=guard(()=>{openrgb=$('openrgb').checked;return scan(false)});
   for(const el of root.querySelectorAll('[data-i]'))el.onclick=()=>{if(busy)return;selected=devices[+el.dataset.i].id;note('');deviceView()};
   if(!d)return;
   click('light',()=>{group.clear();group.add(d.id);$('chroma').click()});
   for(const k of Object.keys(d.limits))if($('n-'+k)){
    $('f-'+k).oninput=()=>$('n-'+k).value=$('f-'+k).value;
    $('n-'+k).oninput=()=>$('f-'+k).value=$('n-'+k).value
   }
   for(const p of ['work','game','studio'])click('profile-'+p,()=>{
    profile=p;
    const saved=profiles.get(idKey()),defaults={work:{dpi:1200,poll:500,game:false},game:{dpi:800,poll:1000,game:true},studio:{dpi:1600,poll:500,game:false}}[p];
    const values={...d.values};
    for(const [k,v] of Object.entries(saved?.values||defaults))if(allowed(d,k,v))values[k]=v;
    baseColor=saved?.color||({work:'#8e83ff',game:'#59f2cb',studio:'#ff7669'})[p];brightness=saved?.brightness??85;effect=saved?.effect||'static';
    host.style.setProperty('--light',baseColor);deviceView(values);
    note('Профиль загружен в редактор. Настройки и подсветка применяются отдельно.')
   });
   click('save',()=>{profiles.set(idKey(),{values:read(d),color:baseColor,brightness,effect});persist();note('Профиль сохранён на этом устройстве.')});
   click('apply',()=>apply(d,read(d)));click('undo',()=>apply(d,undo.get(d.id)))
  }
  async function apply(d,values){
   if(busy||current()!==d)return;
   const diff=Object.fromEntries(Object.entries(values).filter(([k,v])=>v!==d.values[k]));
   const list=Object.entries(diff).map(([k,v])=>names[k]+' → '+(actions[v]||v)).join('\n');
   if(!list)return note('Изменений нет.');
   if(!confirm(d.name+'\n'+list+'\n\n'+(demo?'Применить в деморежиме?':'Применить на этом компьютере?')))return;
   busy=true;
   try{
    const old={...d.values};
    const result=demo?{values:{...old,...diff}}:await api('apply',{id:d.id,values:diff,confirm:true});
    undo.set(d.id,old);d.values=result.values;show();note(demo?'Изменения видны в деморежиме.':'Параметры записаны и проверены.')
   }finally{busy=false}
  }
  const hex=rgb=>'#'+rgb.map(x=>Math.max(0,Math.min(255,Math.round(x))).toString(16).padStart(2,'0')).join('');
  const solid=()=>baseColor.slice(1).match(/../g).map(x=>parseInt(x,16)*brightness/100);
  function live(){const now=Date.now();for(const [id,t] of studios)if(now-t>6500)studios.delete(id);return studios.size>0}
  try{
   channel=new BroadcastChannel('mango-live-record-19');
   channel.onmessage=({data:x})=>{
    if(typeof x?.studioId!=='string'||typeof x.recording!=='boolean')return;
    if(x.recording)studios.set(x.studioId,Date.now());else studios.delete(x.studioId)
   }
  }catch{}
  function rgbView(){
   const targets=devices.filter(d=>d.rgb);
   $('view').innerHTML=`<div class="grid"><div class="panel stack">
    <h2>Синхронизация</h2>${targets.map((d,i)=>check('target'+i,esc(d.name)+(d.motion?'':' · только цвет'),group.has(d.id))).join('')||'<p>Нет устройств с управлением RGB. Для теста откройте деморежим.</p>'}
    <div class="stack rule"><h3>Оповещения</h3>${check('liveAlert','Красный при записи',liveAlert)}${check('lowAlert','Янтарный при заряде ≤ 20%',lowAlert)}<small>Запустите Mango Live сверху в новой вкладке. Оставьте этот центр открытым. Приоритет у записи.</small></div>
   </div><div class="stack">
    <div class="hero"><div><div class="over">Предпросмотр</div><h2 id="effectName"></h2><span class="tag" id="hex"></span></div>${art(targets.find(x=>group.has(x.id))?.kind==='mouse'&&group.size===1?'mouse':'keyboard')}</div>
    <div class="panel stack"><div class="row between"><h2>Редактор света</h2><select aria-label="Эффект" id="effect">${options(modesRGB,effect)}</select></div>
     <div class="row swatches"><input type="color" aria-label="Цвет" id="color" value="${baseColor}">${['#8e83ff','#42d8ff','#59f2cb','#ffe17c','#ff7669','#ed7abe','#ffffff'].map(c=>`<button data-c="${c}" style="--c:${c}" aria-label="${c}"></button>`).join('')}</div>
     <label for="brightness" class="between">Яркость <output id="lightness">${brightness}%</output></label><input id="brightness" type="range" value="${brightness}" min="0" max="100">
     <div class="signal"></div><p id="help"></p><div class="actions">${btn('run','Запустить','primary')}${btn('off','Остановить','stop')}</div>
    </div></div></div>`;
   const sync=()=>effect!=='static'||liveAlert||lowAlert;
   const refresh=()=>{
    $('run').textContent=sync()?'Запустить':'Применить цвет';$('run').disabled=!!active||!group.size;
    $('off').hidden=!active;
    for(const el of root.querySelectorAll('#view input,#view select,#view [data-c]'))el.disabled=!!active;
    $('help').textContent=({screen:'Выберите экран или окно. Рассчитывается средний цвет, кадры не сохраняются.',audio:'Используется микрофон с вашего разрешения. Громкость меняет яркость. Звук не записывается.'})[effect]||(sync()?'После остановки вернётся выбранный цвет. Для статичных устройств отключите оповещения.':'Задаёт постоянный цвет без синхронизации.')
   };
   targets.forEach((d,i)=>$('target'+i).onchange=e=>{if(e.target.checked)group.add(d.id);else group.delete(d.id);refresh()});
   for(const b of root.querySelectorAll('[data-c]'))b.onclick=()=>{baseColor=$('color').value=b.dataset.c};
   $('color').oninput=e=>baseColor=e.target.value;
   $('brightness').oninput=e=>{brightness=+e.target.value;$('lightness').textContent=brightness+'%'};
   $('effect').onchange=e=>{effect=e.target.value;refresh()};
   $('liveAlert').onchange=e=>{liveAlert=e.target.checked;refresh()};
   $('lowAlert').onchange=e=>{lowAlert=e.target.checked;refresh()};
   click('off',async()=>{await halt();if(tab==='chroma')rgbView()});
   click('run',async()=>{
    if(active||!group.size)return;
    const ids=[...group],list=targets.filter(d=>group.has(d.id));
    if(sync()&&list.some(d=>!d.motion))throw Error('Для этого устройства выберите постоянный цвет и отключите оповещения.');
    if(!demo&&!confirm('Подсветка изменится на устройствах\n'+list.map(x=>x.name).join('\n')+'\nПродолжить?'))return;
    const color=hex(solid());
    if(!sync()){
     if(!demo)checkPaint(await api('paint',{ids,color,confirm:true}));note(demo?'Цвет применён в деморежиме.':'Команда отправлена устройствам.');return
    }
    const a=active={};refresh();
    try{
     if(effect==='screen'||effect==='audio')await capture(a);
     if(active!==a){release(a);return}
     if(!demo){
      const result=await api('sync',{ids,color,confirm:true});checkPaint(result);a.key=result.key;
      if(active!==a){await api('stop',{key:a.key},true);return}
     }
     note(demo?'Демосинхронизация включена.':'Синхронизация включена.')
    }catch(e){await halt();if(!dead&&tab==='chroma')rgbView();throw e}
   });
   refresh();clearInterval(preview);preview=setInterval(tick,250);tick()
  }
  function checkPaint(result){if(result.failed?.length)throw Error('Нет подтверждения для '+result.failed.join(', '))}
  function release(a){
   a?.stream?.getTracks().forEach(t=>t.stop());a?.ctx?.close().catch(()=>{});
   if(a?.video)a.video.srcObject=null
  }
  async function halt(){
   clearInterval(preview);const a=active;active=null;release(a);
   try{
    if(a?.key)checkPaint(await api('stop',{key:a.key},true));
    if(a&&!dead)note('Синхронизация остановлена.')
   }catch{note('Захват остановлен. Возврат базового цвета не подтверждён.',true)}
  }
  async function capture(a){
   const screen=effect==='screen';
   a.stream=await (screen?navigator.mediaDevices.getDisplayMedia({video:{frameRate:4},audio:false}):navigator.mediaDevices.getUserMedia({audio:true,video:false}));
   if(active!==a)return release(a);
   a.stream.getTracks()[0].onended=guard(async()=>{if(active===a){await halt();if(!dead)rgbView()}});
   if(screen){
    const v=a.video=document.createElement('video');v.muted=true;v.srcObject=a.stream;await v.play();
    const c=document.createElement('canvas');c.width=c.height=12;const cx=c.getContext('2d',{willReadFrequently:true});
    a.sample=()=>{cx.drawImage(v,0,0,12,12);const data=cx.getImageData(0,0,12,12).data,avg=[0,0,0];for(let i=0;i<data.length;i+=4)for(let k=0;k<3;k++)avg[k]+=data[i+k]/144;return avg.map(x=>x*brightness/100)}
   }else{
    const ctx=a.ctx=new AudioContext(),meter=ctx.createAnalyser();meter.fftSize=512;
    ctx.createMediaStreamSource(a.stream).connect(meter);await ctx.resume();const data=new Uint8Array(meter.frequencyBinCount);
    a.sample=()=>{meter.getByteFrequencyData(data);const gain=Math.min(1,.06+data.reduce((s,v)=>s+v,0)/data.length/90);return solid().map(v=>v*gain)}
   }
  }
  async function tick(){
   if(dead||tab!=='chroma'||!$('hex'))return;
   const a=active,t=performance.now()/1000;
   try{
    if(a?.key&&lowAlert&&Date.now()-(a.readAt||0)>60000){
     a.readAt=Date.now();
     api('battery').then(result=>{if(active===a)for(const d of devices)if(Object.hasOwn(result,d.id))d.battery=result[d.id]}).catch(()=>{})
    }
    let label=modesRGB[effect],rgb=solid();
    if(liveAlert&&live()){rgb=[255,20,30].map(v=>v*brightness/100);label='Идёт запись'}
    else if(lowAlert&&devices.some(d=>group.has(d.id)&&d.battery!=null&&d.battery<=20)){rgb=[255,147,18].map(v=>v*brightness/100);label='Низкий заряд'}
    else if(effect==='pulse')rgb=rgb.map(v=>v*(.62+.38*Math.sin(t*2)));
    else if(effect==='cycle')rgb=[0,1,2].map(i=>(.5+.5*Math.sin(t+i*2.094))*255*brightness/100);
    else if(a?.sample)rgb=a.sample();
    const color=hex(rgb);host.style.setProperty('--light',color);
    $('hex').textContent=color.toUpperCase();$('effectName').textContent=label;
    if(a?.key&&!a.sending&&(a.color!==color||Date.now()-a.at>1750)){
     a.sending=true;a.color=color;a.at=Date.now();
     const result=await api('frame',{key:a.key,color});a.sending=false;if(active===a)checkPaint(result)
    }
   }catch(e){if(a&&active===a){await halt().catch(()=>{});if(!dead&&tab==='chroma')rgbView();note(e.message,true)}}
  }
  function aiView(){
   const d=current();
   $('view').innerHTML=`<div class="grid"><aside class="panel stack"><div class="row between"><h2>AI Engine</h2>${btn('reload',icon('refresh'),'box')}</div><div id="resources" class="stack" hidden></div><div class="stack" id="gpu"></div></aside>
    <div class="panel stack"><div class="row"><span class="brand">${icon('artex',26)}</span><div><div class="over">Локальный помощник</div><h2>Artex AI</h2></div></div>
    <p>${d?'Выбрано устройство · '+esc(d.name):local?'Устройство не выбрано. Можно задать общий вопрос локальной модели.':'Откройте локальную версию или выберите деморежим.'}</p>
    <div class="row">${['Настрой для игры','1200 DPI','Поставь 500 Гц','Подсветка синяя','Что с зарядом?'].map(q=>`<button class="small plain" data-q="${q}">${q}</button>`).join('')}</div>
    <div class="row"><input type="text" id="question" maxlength="500" placeholder="Задайте вопрос или укажите настройку" aria-label="Запрос Artex">${btn('ask','Предложить','primary')}</div>
    <p id="answer" role="status">Быстрые команды работают по локальным правилам. Для свободного вопроса доступна отдельная кнопка модели. Изменения требуют подтверждения.</p>
    <div class="row">${btn('propose','Проверить и применить')}${btn('model','Спросить GGUF','plain')}</div></div></div>`;
   if(!d){$('ask').hidden=true;for(const chip of root.querySelectorAll('[data-q]'))chip.hidden=true}
   $('propose').hidden=true;$('reload').setAttribute('aria-label','Проверить память и модели');
   const pane=$('gpu');
   const mb=n=>(n/1024).toFixed(1)+' ГиБ';
   if(local){
    const card=$('resources');
    let reading=false;
    const monitor=async()=>{
     if(dead||reading||document.hidden||card!==$('resources'))return;
     reading=true;
     try{
      const r=await api('monitor');if(dead||card!==$('resources'))return;
      card.hidden=false;
      card.innerHTML=`<div class="stack"><div><div class="row between"><small>Процессор</small><b>${r.cpu==null?'Замер…':r.cpu+'%'}</b></div><div class="line"><div style="width:${r.cpu||0}%"></div></div></div>
      <div class="row between"><small>ОЗУ свободно</small><b>${mb(r.ram)}</b></div><div><div class="row between"><small>Диск · свободно</small><b>${mb(r.free)}</b></div><div class="line"><div style="width:${r.total?100*r.free/r.total:0}%"></div></div></div></div>`
     }catch{card.textContent='Показания временно недоступны.'}finally{reading=false}
    };
    clearInterval(preview);preview=setInterval(monitor,2000);monitor()
   }
   async function stats(){
    $('model').disabled=true;
    if(!local){if(!d){$('question').hidden=$('model').hidden=true;$('answer').textContent='Для проверки быстрых команд откройте «Устройства» и нажмите «Попробовать демо».'}pane.innerHTML='<p>В этом режиме системные параметры и нейросети компьютера недоступны.</p>';$('reload').hidden=true;return}
    pane.textContent='Определение видеокарт и моделей…';
    engine=await api('engine');if(pane!==$('gpu'))return;
    const c=engine.choice;
    pane.innerHTML=`<small>Доступная ОЗУ при подборе · ${mb(engine.free)}</small>${engine.cards.map(g=>`<div><b>${esc(g.name)}</b><p>${g.estimate?'Оценка Windows · '+mb(g.total):'Свободно '+mb(g.free)+' из '+mb(g.total)}</p>${g.total&&!g.estimate?`<div class="line"><div style="width:${100*g.free/g.total}%"></div></div>`:''}</div>`).join('')||'<p>Нет данных о видеокарте. Доступен выбор по ОЗУ.</p>'}
    <div class="rule"><small>Найдено GGUF · ${engine.files}</small>${c?`<h3>${esc(c.model)}</h3><p>${c.backend} · ${mb(c.size)}</p>${c.split.length?'Доли GPU по памяти · '+c.split.map(v=>Math.round(v*100/c.split.reduce((a,b)=>a+b))+'%').join(' / '):''}`:'<p>Добавьте совместимую чат-модель GGUF в models и проверьте память.</p>'}</div>
    ${engine.runtime?'':engine.vcomp?'<p>Для GGUF в Windows нужен Microsoft Visual C++ Redistributable x64 (VCOMP140). Ссылка в инструкции.</p>':'<p>Для ответов нейросети нужен llama-cpp-python. Быстрые команды доступны.</p>'}`;
    $('model').disabled=!engine.runtime||!c
   }
   click('reload',stats);guard(stats)();
   const answer=$('answer');
   const question=()=>$('question').value.trim();
   const propose=$('propose');
   $('question').oninput=()=>propose.hidden=true;
   $('question').onkeydown=e=>{if(e.key==='Enter')$(d?'ask':'model').click()};
   for(const b of root.querySelectorAll('[data-q]'))b.onclick=()=>{$('question').value=b.dataset.q;$('ask').click()};
   click('model',async()=>{
    const q=question();if(!q)return answer.textContent='Введите вопрос.';
    const button=$('model');button.disabled=true;propose.hidden=true;
    answer.textContent='Локальная модель готовит ответ…';
    try{const r=await api('advice',{id:selected,question:q});if(q===question())answer.textContent=r.model+' · '+r.backend+'\n'+r.answer}
    catch(e){answer.textContent=e.message}finally{button.disabled=false}
   });
   click('ask',()=>{
    const q=question().toLowerCase();
    propose.hidden=true;
    if(!d)return answer.textContent='Выберите устройство.';
    if(/заряд|батаре/.test(q))return answer.textContent=d.battery==null?'Устройство не передало данные о заряде.':'Последнее показание — '+Math.round(d.battery)+'%.';
    const palette={син:'#4377ff',красн:'#ff2222',зелён:'#00ff77',зелен:'#00ff77',бел:'#ffffff',фиолет:'#8e83ff'};
    const c=q.match(/#[\da-f]{6}\b/)?.[0]||Object.entries(palette).find(([word])=>q.includes(word))?.[1];
    if(c&&d.rgb){
     answer.textContent='Открыть цвет '+c+' для '+d.name+'? Для отправки нажмите «Применить цвет».';
     propose.hidden=false;propose.textContent='Открыть редактор';click('propose',()=>{baseColor=c;group.clear();group.add(d.id);liveAlert=lowAlert=false;effect='static';$('chroma').click()});return
    }
    const diff={};
    const dpi=(q.match(/(\d+)\s*(?:dpi|дпи)/)||q.match(/(?:дпи|dpi)\s*(\d+)/))?.[1];
    const poll=q.match(/(\d+)\s*(?:гц|hz)/)?.[1];
    const speed=q.match(/скорост[ьи]\s+(?:указателя\s+)?(\d+)/)?.[1];
    if(/игр|работ/.test(q)){
     const game=q.includes('игр');
     for(const [k,v] of Object.entries({game,dpi:game?800:1200,poll:game?1000:500,speed:game?9:10,repeat:game?28:18}))if(allowed(d,k,v))diff[k]=v
    }
    if(dpi)diff.dpi=+dpi;if(poll)diff.poll=+poll;if(speed)diff.speed=+speed;
    if(!Object.keys(diff).length||Object.entries(diff).some(([k,v])=>!allowed(d,k,v)))return answer.textContent='Нет подходящей команды. Проверьте поддерживаемые параметры выбранного устройства.';
    answer.textContent='Предлагаю\n'+Object.entries(diff).map(([k,v])=>names[k]+' → '+(actions[v]||v)).join('\n');
    propose.hidden=false;propose.textContent='Проверить и применить';click('propose',()=>apply(d,diff))
   })
  }
  end=()=>{if(dead)return;dead=true;window.removeEventListener('pagehide',end);channel?.close();halt().catch(()=>{})};
  window.addEventListener('pagehide',end);
  $('view').innerHTML='<div class="panel stack"><h2>Ищем устройства</h2><p>Читаем доступные параметры оборудования. Это может занять несколько секунд.</p></div>';
  scan(false)
 }
 if(single){mount(single);window.addEventListener('pageshow',e=>{if(e.persisted)mount(single)})}
 return {mount,leave:()=>end?.()}
})();
