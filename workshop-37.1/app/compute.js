'use strict';
(() => {
  const titles={quiet:'Экономия',balanced:'Баланс',speed:'Скорость'};
  const precision=['FP16','BF16','TF32'];
  let profile='balanced',info,report,sequence=0,job=false,timer,initialized=false;
  let selected='',seen='';
  const format=(n,places=2)=>n.toLocaleString('ru',{maximumFractionDigits:places});
  const choice=()=>info?.models.find(m=>String(m.index)===$('modelChoice').value);
  const device=()=>info?.adapters.find(c=>c.id===selected);
  const budget=()=>Number($('budget').value);
  const options=()=>({profile,budget:budget()});
  const buttons=document.querySelectorAll('[data-preset]');
  function message(s,bad=false){
    text('computeMessage',s);$('computeMessage').classList.toggle('issue',bad);
  }
  function action(id,handler){
    $(id).onclick=async()=>{
      try {await handler();} catch(e){message(e.message,true);controls();}
    };
  }
  function controls(){
    const gpu=device();
    $('applyCompute').disabled=!info||job;
    $('clearCompute').disabled=job;
    $('refreshCompute').disabled=job;
    $('modelChoice').disabled=!info?.models.length||job;
    $('compareModel').disabled=!choice()?.ready||job;
    $('benchTensor').disabled=job||!gpu?.modes.length||!$('safety').hidden;
    $('stopCompute').hidden=!job;
    $('imageGraph').disabled=!info;
    for(const el of buttons)el.disabled=job;
  }
  function model(){
    const m=choice(),root=$('tunedModel');
    root.replaceChildren();
    const runtime=info?.runtime.detail||'Нет движка';
    text('llamaStatus',m?(m.ready?'llama.cpp · '+runtime:m.reason):'Положите GGUF в GPU-Models и перезапустите Mango.');
    if(m?.ready) {
      pair(root,'Вычисления',m.route,true);
      pair(root,'Контекст',format(m.ctx)+' ток.');
      pair(root,'Потоки · пакет',m.threads+' · '+m.batch);
      pair(root,'ОЗУ ≈',space(m.need));
      if(m.vram)pair(root,'VRAM ≈',space(m.vram));
    }
    controls();
  }
  function renderCard(){
    if(!info)return;
    const row=device(),root=$('modes');
    root.replaceChildren();
    text('adapterName',row?.name||'CUDA и cuBLAS');
    const note=info.cuda.note || (!row?.cc?'Нет совпадения по адресу PCI':
      'CUDA CC '+Math.floor(row.cc/10)+'.'+(row.cc%10)+' · cuBLAS');
    text('tensorStatus',note);
    for(const fmt of precision) {
      const ok=row?.modes.includes(fmt);
      pair(root,fmt,ok?'Доступен тест':row?.cc&&info.cuda.blas?'Не поддерживается':'Нет данных',ok);
    }
    controls();
  }
  function draw(){
    text('profileState',(info.active?'Применён профиль «'+titles[info.active]+'» · лимит ОЗУ '+(info.cap?space(info.cap):'авто'):'Сейчас действуют штатные настройки')+
      '. Предпросмотр · '+titles[profile]+' · свободно '+space(info.ram)+' ОЗУ.');
    $('clearCompute').hidden=!info.active;
    const currentValue=$('modelChoice').value;
    $('modelChoice').replaceChildren(...info.models.map(m=>new Option(m.name,String(m.index))));
    if(info.models.some(m=>String(m.index)===currentValue))$('modelChoice').value=currentValue;
    else if(info.models.length) {
      const qwen=info.models.find(m=>m.ready&&m.arch?.startsWith('qwen'));
      $('modelChoice').value=String((qwen||info.models.find(m=>m.ready)||info.models[0]).index);
    } else $('modelChoice').add(new Option('Нет локальной модели',''));
    const image=info.visual.image;
    text('tunedImage',image.hint+' · '+image.edge+' × '+image.edge+' · '+image.steps+' шагов · по одному изображению'+(image.tiles?' · VAE по частям':''));
    text('tunedForma',(info.visual.forma==='fast'?'Быстрый режим · без сглаживания':'Авто · адаптация к нагрузке')+' при следующем открытии из Мастерской.');
    model();renderCard();
  }
  async function update(refresh=false){
    const id=++sequence;
    const opts=options();
    $('applyCompute').disabled=$('compareModel').disabled=$('benchTensor').disabled=true;
    try {
      const next=await api('computeInfo',{...opts,refresh});
      if(id!==sequence)return;
      if(!initialized) {
        initialized=true;
        if(next.active){
          profile=next.active;$('budget').value=String(next.cap);
          for(const b of buttons)b.setAttribute('aria-pressed',String(profile===b.dataset.preset));
          if(profile!==opts.profile||next.cap!==opts.budget)return update();
        }
      }
      info=next;draw();
    } catch(e) {
      if(id===sequence){info=null;controls();message(e.message,true);}
    }
  }
  function download(name,data){
    const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download=name;a.click();
    setTimeout(()=>URL.revokeObjectURL(url),15000);
  }
  function resultCell(label,value,detail){
    const cell=create('div',label);
    cell.append(create('strong',value),create('small',detail));
    $('computeRows').append(cell);
  }
  function results(state){
    report=state;
    const {result:r,kind}=state;
    $('computeResult').hidden=false;
    text('runName',(kind==='tensor'?'Матрицы':'Сравнение · '+titles[r.profile])+' · '+r.name);
    $('computeRows').replaceChildren();
    if(kind==='tensor'){
      for(const sample of r.rows)resultCell(sample.mode,sample.error?'Нет замера':format(sample.tflops,3)+' TFLOPS',
        sample.error||format(sample.ms,5)+' мс · 1 024 × 1 024');
      text('runNote','Проверка контрольных элементов · PCI '+r.pci+' · '+clock(state.at));
    }else{
      for(const [field,label] of [['prefill','Обработка запроса'],['decode','Генерация']]) {
        const a=r.before.metrics[field],b=r.after.metrics[field];
        const percent=100*(b/a-1);
        resultCell(label,format(a)+' → '+format(b)+' ток/с',(percent>0?'+':'')+format(percent,1)+'%');
      }
      const summary=s=>[s.backend,s.metrics.batchThreads+' / '+s.metrics.threads+' пот. (запрос / ответ)',s.metrics.batch+' в пакете',s.context+' контекст',
        'пик '+space(s.peakMiB)].join(' · ');
      text('runNote','До — '+summary(r.before)+'. После — '+summary(r.after)+'. Запрос из '+r.after.metrics.tokens+
           ' токенов. Сравнение не меняет активный профиль.');
    }
  }
  function status(state){
    clearTimeout(timer);
    job=state.status==='running';
    controls();
    if(job){
      message(state.stage+'…'); timer=setTimeout(poll,900);
    } else if(state.status==='done'){
      message('Измерения завершены');results(state);
    } else if(state.status==='error')message(state.error,true);
    else if(state.status==='cancelled')message('Тест остановлен');
  }
  async function poll(){
    try {status(await api('computeStatus'));}
    catch(e){message(e.message,true);if(job)timer=setTimeout(poll,2500);}
  }
  async function startJob(op,extra){
    job=true;controls();message('Подготовка…');$('computeResult').hidden=true;
    try {status(await api(op,{...options(),...extra}));}
    catch(e){job=false;throw e;}
  }
  for(const b of buttons)b.onclick=async()=>{
    profile=b.dataset.preset;
    for(const other of buttons)other.setAttribute('aria-pressed',String(other===b));
    await update();
  };
  $('modelChoice').onchange=model;
  $('budget').addEventListener('change',()=>update());
  action('applyCompute',async()=>{
    const r=await api('computeApply',options());
    displayQuality(r.quality);
    message('Профиль применяется к следующим автоматическим запускам.');
    await update();
  });
  action('clearCompute',async()=>{
    const r=await api('computeReset');displayQuality(r.quality);
    message('Профиль отключён.');await update();
  });
  action('refreshCompute',async()=>{message('Проверяю оборудование…');await refresh();message('');await update(true);});
  action('compareModel',()=>startJob('computeCompare',{index:choice().index,stamp:choice().stamp}));
  action('benchTensor',()=>startJob('computeTensor',{pci:device().pci}));
  action('stopCompute',async()=>{await api('computeStop');message('Останавливаю тест…');await poll();});
  action('reportCompute',()=>download('Mango-compute.json',report));
  action('imageGraph',()=>{
    const graph=imageWorkflow(info.visual.image,$('checkpoint').value.trim(),$('positive').value);
    download('Mango-ComfyUI.json',graph);message('Схема подготовлена.');
  });
  function live(){
    const id=$('card').value||current?.cards[0]?.id||'';
    const alarms=current?.alarms?.[id]||[];
    $('safety').hidden=!alarms.length;
    text('safety',alarms.join(' · '));
    selected=id;renderCard();
    if(current&&current.at!==seen&&!job){
      if(seen&&info)update();
      seen=current.at;
    }
  }
  addEventListener('mangoGPU',live);
  live();update();poll();
})();
