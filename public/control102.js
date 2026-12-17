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
    get('refresh').onclick=()=>{health(true);jobs()};
    document.addEventListener('visibilitychange',jobs);
    stop=()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',jobs)};
    jobs();
    health(false);
  }
  return {mount,leave:()=>stop(),projects,save,changed,progress,combine};
})();
