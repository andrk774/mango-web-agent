'use strict';
const control102 = (() => {
  modes.control = ['Пульт Mango','Пульт Mango'];
  paths.control = 'M3 3h7v9H3zM14 3h7v5h-7zM3 16h7v5H3zM14 12h7v9h-7z';
  const endpoint = 'plugins/control/';
  const device = 'mango.sync.102', library = 'mango.layouts.102', marks = 'mango.scores.102';
  const read = (k,f) => JSON.parse(localStorage.getItem(k)) ?? f;
  const get = id => $('c102-'+id);
  const projects = () => read(library,[]);
  const progress = () => {try{return read(marks,[])}catch{return []}};
  function combine(...sets){
    const unique = new Map();
    for (const r of sets.flat().sort((a,b)=>b.time-a.time)){
      const key=[r.lang,r.kind,r.id,!!r.exam].join('/');
      if(!unique.has(key))unique.set(key,r);
    }
    return [...unique.values()].slice(0,200);
  }
  function snapshot(){
    const history=combine(read('mango.academy.v1',{}).history||[],read(marks,[]));
    return {compact:localStorage.getItem('mango.compact')==='1', projects:projects(),history};
  }
  function save(name,data){
    const all=projects();
    const i=all.findIndex(p=>p.name===name);
    if(i<0&&all.length>=12)throw Error('Сохранено 12 проектов. Скачайте HTML или обновите один из них.');
    if(i>=0&&!confirm('Обновить проект «'+name+'»?'))return false;
    const {width,height,bg,lines,boxes}=data;
    const next={name,width,height,bg,lines,boxes};
    if(i>=0)localStorage.setItem(library+'.previous',JSON.stringify(all[i]));
    all.splice(i<0?0:i,i<0?0:1,next);
    localStorage.setItem(library,JSON.stringify(all));
    changed();
    return true;
  }
  let timeout, pending=false, stop=()=>{}, message='';
  function info(s){
    message=s;
    if(get('sync'))get('sync').textContent=s;
  }
  function changed(){
    const state=read(device,null);
    if(!state)return;
    localStorage.setItem(device,JSON.stringify({...state,dirty:true}));
    clearTimeout(timeout);
    timeout=setTimeout(()=>transfer(false),2300);
  }
  // Never overwrite divergent device data. Keep both named layouts on explicit merge.
  function merge(here,remote){
    const merged=[...here.projects];
    for(const other of remote.projects){
      const local=merged.find(p=>p.name===other.name);
      if(!local){merged.push(other);continue}
      const canonical=p=>JSON.stringify(p,(key,v)=>v && typeof v==='object'&&!Array.isArray(v)
        ?Object.fromEntries(Object.keys(v).sort().filter(k=>!(k==='button'&&!v[k]||k==='w'&&!v[k]||k==='action'&&!v[k]||k==='target'&&!v[k])).map(k=>[k,v[k]])):v);
      if(canonical(local)===canonical(other))continue;
      const base=other.name.slice(0,42)+' · копия ';
      let n=1;
      while(merged.some(p=>p.name===base+n))n++;
      merged.push({...other,name:base+n});
    }
    if(merged.length>12)throw Error('Объединение превысит 12 проектов. Версии остались на своих устройствах.');
    return {projects:merged,history:combine(here.history,remote.history),compact:remote.compact};
  }
  async function transfer(manual){
    if(pending)return;
    pending=true;
    try{
      const state=read(device,null);
      if(!manual&&!state)return;
      const before=JSON.stringify(state);
      if(!navigator.onLine)throw Error('Нет сети. Изменения на этом устройстве сохранены.');
      const remote=await api(endpoint+'sync');
      if(JSON.stringify(read(device,null))!==before)return;
      const local=snapshot();
      let data=local;
      if(remote.version!==(state?.version||0)){
        if(!manual) return info('Есть другая версия. Откройте пульт и нажмите «Объединить».');
        if(!confirm('Объединить прогресс и проекты? При совпадении названий разные макеты сохранятся отдельными копиями. Ширина меню будет взята с сервера.'))return;
        data=merge(local,remote.data);
        localStorage.setItem(device+'.previous',JSON.stringify(local));
      }else if(!manual&&!state?.dirty)return info('Сохранено на сервере · версия '+remote.version);
      const payload={version:remote.version,data};
      if(new Blob([JSON.stringify(payload)]).size>475000)throw Error('Размер копии превышает 475 КБ. Данные остались на устройстве.');
      const result=await api(endpoint+'sync',payload);
      if(JSON.stringify(snapshot())!==JSON.stringify(local)||JSON.stringify(read(device,null))!==before)
        return info('Данные изменились во время сохранения. Объедините версии.');
      if(data!==local){
        localStorage.setItem(library,JSON.stringify(data.projects));
        localStorage.setItem(marks,JSON.stringify(data.history));
        if(document.body.classList.contains('compact101')!==data.compact)$('rail-toggle').click();
      }
      localStorage.setItem(device,JSON.stringify({version:result.version,dirty:false}));
      info('Сохранено на сервере · версия '+result.version);
      if(get('off'))get('off').hidden=false;
      if(get('merge'))get('merge').textContent='Объединить';
    }catch(e){info(e.message||'Проверьте подключение к Mango.')}
    finally{pending=false}
  }
  window.addEventListener('online',()=>transfer(false));
  window.addEventListener('pageshow',()=>transfer(false));
  function mount(){
    main.innerHTML=`<section id="control102">
      <div class="row"><h1 class="grow">Пульт Mango</h1><button id="c102-refresh" class="small">${icon('repeat')} Обновить</button></div>
      <p id="c102-status" class="muted" role="status">Проверяю подключение…</p>
      <div class="c102-metrics">
        <div><span>Модули</span><b id="c102-modules">…</b></div>
        <div><span>Свободно на диске</span><b id="c102-disk">…</b></div>
        <div><span>Доступно ОЗУ</span><b id="c102-ram">…</b></div>
        <div><span>Вкладки</span><b id="c102-tabs">…</b></div>
      </div>
      <section class="panel c102-service">
        <div class="row"><h2 class="grow">Доступность за сутки</h2><span id="c102-host" class="c102-tag"></span></div>
        <p id="c102-uptime" role="status">Загружаю журнал…</p>
        <div id="c102-hours" aria-label="Почасовые проверки сервера"></div>
        <div class="c102-key"><span>24 часа назад</span><span>Сейчас</span></div>
        <p class="muted" id="c102-since"></p>
        <p id="c102-backup"></p>
        <details><summary>Как читать журнал</summary>
          <p>Каждый столбик показывает один час. Зелёным отмечены успешные проверки, оранжевым — ошибки, серым — время без замеров. Синяя полоса показывает неполный час без ошибок.</p>
          <p>Раз в минуту Mango проверяет локальный API и чтение базы. Во время сна Cloud остаются пропуски. Доступ к порталу с вашего устройства проверяется отдельно.</p>
          <div id="c102-lines"></div>
        </details>
      </section>
      <section class="panel c102-service">
        <div class="row"><h2 class="grow">Внешние подключения</h2><button id="c102-check" class="primary small">Проверить сервисы</button></div>
        <p class="muted">Проверяются публичные страницы, описание API Google, лента Bluesky, ссылки из Hacker News и анонимный поиск по слову Python в Reddit и Bluesky. Проверка выполняется без входа, ключей и платных запросов.</p>
        <p role="status" id="c102-connection"></p>
        <div id="c102-net"></div>
        <div class="row"><button class="small" id="c102-hardware">Камера, микрофон и USB</button>
        <a class="button small" href="#media/youtube">Открыть медиа</a><button id="c102-models" class="small">Проверка моделей ИИ</button>
        <button id="c102-export" class="small" hidden>Скачать отчёт JSON</button></div>
      </section>
      <div class="c102-grid"><section class="panel"><div class="row"><h2 class="grow">ИИ-агенты</h2><button class="primary small" id="c102-ask">${icon('plus')} Задача</button></div>
        <p id="c102-count" class="muted"></p><div id="c102-jobs"></div>
        <button id="c102-history" class="ghost small">Открыть ИИ-центр ${icon('right')}</button>
      </section>
      <section class="panel"><h2>Мои устройства</h2>
        <p>Можно синхронизировать ширину меню, 12 сохранённых макетов с текстом и до 200 результатов Академии через этот сервер Mango.</p>
        <p class="muted">Код решений, исходные снимки, профили и открытые страницы останутся на устройстве или в своём профиле.</p>
        <div class="row"><button id="c102-merge" class="small">Включить синхронизацию</button><button class="small ghost" id="c102-off" hidden>Отключить</button></div>
        <p role="status" id="c102-sync"></p>
      </section></div>
      <details class="panel"><summary>Диагностика модулей</summary>
        <p class="muted">Проверяем регистрацию и контрольные суммы файлов. Внешние подключения и входы в сервисы проверяйте в самих модулях.</p>
        <div id="c102-list"></div></details>
      </section>`;
    let timer, running=false;
    const root=$('control102');
    const alive=()=>root.isConnected;
    let measurements=null, services=null, polling=false;
    const formatDate=t=>new Date(t*1000).toLocaleString('ru',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
    get('hardware').onclick=()=>go('plugins',{id:'diagnostics'});
    get('models').onclick=()=>go('team11');
    function displayJournal(d){
      measurements=d;
      const j=d.journal;
      get('host').textContent=({cloud:'Cloud',systemd:'Служба Linux'})[d.mode]||'Локальный запуск';
      get('backup').textContent=({saved:'Последняя резервная копия · '+formatDate(d.saved),
        off:'Резервирование базы выключено',pending:'Создаётся резервная копия',
        error:'Не удалось обновить резервную копию'})[d.backup];
      get('backup').classList.toggle('c102-warn',d.backup==='error');
      get('hours').replaceChildren();
      get('lines').replaceChildren();
      get('since').textContent='';
      if(!j){
        get('uptime').textContent=d.error?'Не удалось прочитать журнал.':'Для регулярных проверок запустите Mango через run.py.';
        return;
      }
      get('uptime').textContent='Минут с ответом · '+j.ok+'　 С ошибкой · '+j.failed+'　 Без замеров · '+j.missing;
      get('since').textContent='Запуск API · '+formatDate(j.started)+'　'+(j.error?'Ошибка записи журнала':j.last?'Последний замер · '+formatDate(j.last):'Ожидается первый замер');
      for(const [i,h] of j.hours.entries()){
        const label=formatDate(j.start+3600*i)+' · ответ '+h.ok+' · ошибка '+h.failed+' · нет замера '+(60-h.ok-h.failed);
        const bar=document.createElement('span');
        bar.className=h.failed?'bad':h.ok===60?'complete':h.ok?'partial':'';
        bar.title=label;
        get('hours').append(bar);
        const line=document.createElement('div');
        line.textContent=label;
        get('lines').append(line);
      }
    }
    async function availability(){
      if(!alive()||polling||document.hidden)return;
      polling=true;
      try{
        const data=await api(endpoint+'availability');
        if(alive())displayJournal(data);
      }catch(e){
        if(alive())get('uptime').textContent='Нет свежего ответа от сервера. Повторю проверку.';
      }finally{polling=false}
    }
    const refreshWatch=setInterval(availability,60000);
    document.addEventListener('visibilitychange',availability);
    availability();
    get('check').onclick=async()=>{
      get('check').disabled=true;
      get('connection').textContent='Проверяю подключение к сервисам…';
      get('net').replaceChildren();
      get('export').hidden=true;
      try{
        const res=await api(endpoint+'connections',{confirm:true});
        if(!alive())return;
        services=res;
        const hits=res.services.filter(s=>s.state==='ok').length;
        get('connection').textContent='Ожидаемый ответ · '+hits+' из '+res.services.length+'　'+formatDate(res.checked)+'. Результат хранится минуту. Вход в аккаунты не проверялся.';
        for(const s of res.services){
          const reason={ok:'Доступен',unexpected:'Проверьте формат ответа',redirect:'Переход на другой сайт',
            network:'Нет ответа',proxy:'Отказ сетевого прокси',policy:'Проверьте сеть и правила доступа',
            http:({401:'Нужен вход',403:'Доступ ограничен',429:'Лимит запросов'})[s.code]||'Ошибка сервиса'};
          const item=document.createElement('div'),name=document.createElement('b'),status=document.createElement('span');
          name.textContent=s.name;
          status.textContent=(reason[s.state]||'Нет данных')+(s.code?' · '+s.code:'');
          if(s.state!=='ok')status.className='c102-warn';
          item.append(name,status);
          const page={youtube:'youtube',reddit:'reddit',bluesky:'bluesky',photos:'photos'}[s.key];
          if(page){
            const link=document.createElement('a');
            link.href='#media/'+page;
            link.textContent={youtube:'Видео и поиск',reddit:'Найти обсуждения',bluesky:'Авторы и ленты',photos:'Выбрать снимки'}[page];
            item.append(link);
          }
          get('net').append(item);
        }
        get('export').hidden=false;
      }catch(e){if(alive())get('connection').textContent=e.message}
      finally{if(alive())get('check').disabled=false}
    };
    get('export').onclick=()=>mvDownload(JSON.stringify({schema:'mango-availability/1',server:measurements,connections:services},null,2),'Mango-status.json','application/json');
    get('ask').onclick=get('history').onclick=()=>go('brain');
    get('merge').onclick=()=>transfer(true);
    get('off').onclick=()=>{
      clearTimeout(timeout);
      localStorage.removeItem(device);
      get('off').hidden=true;
      get('merge').textContent='Включить синхронизацию';
      info('Отключено на этом устройстве. Копия на сервере сохранена.');
    };
    try{
      if(read(device,null)){
        get('off').hidden=false;
        get('merge').textContent='Объединить';
        transfer(false);
      }
    }catch{}
    info(message||'Автосохранение на сервер выключено.');
    const size=n=>n<1024**3?Math.round(n/1024**2)+' МиБ':(n/1024**3).toFixed(1)+' ГиБ';
    async function health(force){
      try{
        const h=await api(endpoint+'health'+(force?'?refresh=true':''));
        if(!alive())return;
        const ok=h.items.filter(x=>!x.issues.length).length;
        get('modules').textContent=ok+' / '+h.items.length;
        get('ram').textContent=size(h.ram);
        get('disk').textContent=size(h.disk);
        get('tabs').textContent=h.tabs;
        get('status').textContent=(h.database?'База в порядке':'База требует проверки')+' · Память API '+size(h.rss)+' · Проверка в '+new Date(h.checked*1000).toLocaleTimeString('ru')+(h.disk<512*1024**2?' · Мало места на диске':'');
        get('list').innerHTML=h.items.map(m=>`<button class="ghost" data-module="${esc(m.id)}">${esc(m.name)}<small class="${m.issues.length?'c102-warn':''}">${esc(m.issues.join(', ')||(m.enabled?'Проверен':'Выключен'))}</small></button>`).join('');
      }catch(e){if(alive())get('status').textContent=e.message}
    }
    async function jobs(){
      if(!alive()||running)return;
      clearTimeout(timer);
      running=true;
      try{
        if(document.hidden)return;
        const res=await api(endpoint+'jobs');
        if(!alive())return;
        get('count').textContent='В работе '+res.running+' из 2 · В очереди '+res.waiting+' · Быстрые задачи '+res.daily+(res.parallel?'':' · Экономия памяти');
        const html=res.items.map(j=>{
          const live=['running','waiting'].includes(j.state);
          const tag=live?j.progress+' / '+j.total:j.warning?'Нужна проверка':j.state==='done'?'Готово':j.state==='stopped'?'Остановлено':'Ошибка';
          return `<div class="c102-job"><button class="jobmain" data-job="${j.id}"><b>${esc(j.title)}</b><small>${esc(j.stage)} · ${tag}</small></button>
            ${live?'<button data-stop="'+j.id+'" class="small">Стоп</button>':icon('right')}</div>`;
        }).join('')||'<div class="c102-empty">'+icon('brain')+'<b>Пока нет задач</b><p>Задайте вопрос или поручите команде ИИ проверить текст.</p></div>';
        if(html!==get('jobs').dataset.html){get('jobs').innerHTML=html;get('jobs').dataset.html=html;}
      }catch(e){if(alive())get('count').textContent='Нет связи. Повторю запрос.'}
      finally{running=false;if(alive())timer=setTimeout(jobs,6000)}
    }
    root.onclick=async e=>{
      const b=e.target.closest('button');
      if(!b)return;
      const d=b.dataset;
      if(d.job)go('brain',{job:d.job});
      if(d.module)go('plugins',{id:d.module});
      if(d.stop){
        try{await api('brain/jobs/'+d.stop+'/stop',{});jobs()}catch(err){notify(err.message)}
      }
    };
    get('refresh').onclick=()=>{health(true);jobs();availability()};
    document.addEventListener('visibilitychange',jobs);
    stop=()=>{clearInterval(refreshWatch);document.removeEventListener("visibilitychange",availability);clearTimeout(timer);document.removeEventListener('visibilitychange',jobs)};
    jobs();
    health(false);
  }
  return {mount,leave:()=>stop(),projects,save,changed,progress,combine};
})();
