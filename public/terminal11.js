'use strict';
// Local project files are inert strings. Only the offline WASI worker executes source.
(()=>{
  const key='mango.project11.files', root='/project';
  let panel,shell='project',dir=root,editing=null,stopRun,back;
  const buffers={project:[],mango:[]}, commands={project:[],mango:[]}, drafts={project:'',mango:''};
  const hints={project:['ls','edit main.py','python main.py','import','help'],
    mango:['tabs','new','health','telegram','help']};
  const help={
    project:'ls [папка] · pwd · cd папка · mkdir папка\nedit файл · cat файл · echo текст > файл · import · download файл\npython пример.py · js пример.js · sql запрос.sql · remove файл · clear\nПрограммы запускаются по одному файлу в WebAssembly, без сети и доступа к диску сервера. Файлы хранятся в этом браузере.',
    mango:'tabs · new · switch 1 · minimize 1 · close 1 · telegram\nopen example.org · search запрос · health · clear\nai вопрос — только вопрос передаётся в центр ИИ и сохраняется в истории Mango.'
  };
  const get=id=>document.getElementById('t11-'+id);
  function log(text,type='',where=shell){
    const buffer=buffers[where];
    buffer.push({text:String(text).slice(0,32000),type});
    if(buffer.length>100)buffer.shift();
    if(shell===where)render();
  }
  function render(){
    const out=get('log');
    out.replaceChildren(...buffers[shell].map(({text,type})=>{
      const row=document.createElement('div'); row.className=type;row.textContent=text;return row;
    }));
    out.scrollTop=out.scrollHeight;
    get('path').textContent=shell==='project'?dir:'mango';
    get('stop').hidden=shell!=='project'||!stopRun;
  }
  function files(){
    const saved=localStorage.getItem(key);
    return saved===null?{[root]:null,[root+'/main.py']:'print("Привет из Mango!")\n'}:JSON.parse(saved);
  }
  function path(input){
    let parts=input.startsWith('/')?[]:dir.split('/').slice(1);
    for(const part of input.split('/')){
      if(!part||part==='.')continue;
      if(part==='..'){
        if(parts.length<=1)throw Error('Нельзя выйти за пределы /project');
        parts.pop();
      }else{
        if(!/^[\p{L}\p{N}._+@()-]{1,96}$/u.test(part))throw Error('Используйте имя без пробелов и специальных символов.');
        parts.push(part);
      }
    }
    if(parts[0]!=='project'||parts.length>16)throw Error('Укажите путь внутри /project.');
    return '/'+parts.join('/');
  }
  function read(name){
    const value=files()[name];
    if(typeof value!=='string')throw Error('Файл не найден. Введите ls для списка.');
    return value;
  }
  function save(name,value,prior){
    const tree=files();
    if(tree[name]===null||tree[name.slice(0,name.lastIndexOf('/'))]!==null)throw Error('Проверьте путь и имя файла.');
    if(tree[name]!==prior)throw Error('Имя занято или файл изменился в другой вкладке. Откройте файл заново.');
    tree[name]=value;
    const raw=JSON.stringify(tree);
    if(raw.length>1000000||value?.length>200000)throw Error('Лимит проекта — 1 млн символов, файла — 200 тысяч. Скачайте копию.');
    localStorage.setItem(key,raw);
    log('Сохранено · '+name,'success','project');
  }
  function edit(name){
    const prior=files()[name];
    if(prior===null)throw Error('Укажите имя файла.');
    editing={name,prior};get('file').textContent=name;
    get('code').value=prior??'';
    panel.classList.add('editing');get('code').focus();
  }
  function finish(saveChanges){
    if(!editing)return;
    const {name,prior}=editing;
    try{
      if(saveChanges)save(name,get('code').value,prior);
      else if(get('code').value!==(prior??'')&&!confirm('Закрыть редактор без сохранения?'))return;
    }catch(e){get('file').textContent=e.message;return}
    editing=null;panel.classList.remove('editing');get('line').focus();
  }
  async function run(lang,source){
    const worker=new Worker('academy-worker.js'), loader=new AbortController();
    let timer;
    const done=(msg,type='error')=>{
      if(stopRun!==stop)return;
      stopRun=null;clearTimeout(timer);loader.abort();worker.terminate();
      if(msg)log(msg,type,'project');
      render();
    };
    const stop=stopRun=()=>done('Остановлено');
    render();
    timer=setTimeout(()=>done('Не удалось вовремя загрузить среду.'),40000);
    worker.onerror=()=>done('Ошибка запуска среды.');
    worker.onmessage=({data})=>{
      if(stopRun!==stop)return;
      if(data.ready){clearTimeout(timer);timer=setTimeout(()=>done('Превышено время работы · 8 с'),8000)}
      if(data.error)return done(data.error);
      if(data.result){
        const {got,error,ms}=data.result;
        if(got)log(got,'','project');
        if(error)return done(error);
        done('Готово · '+Math.round(ms)+' мс','success');
      }
    };
    try{
      const [packed,lib]=await Promise.all((lang==='py'?['py','lib']:[lang]).map(async f=>{
        const res=await fetch('academy-'+f+'.bin',{signal:loader.signal});
        if(!res.ok||!res.headers.get('content-type')?.startsWith('application/octet-stream'))throw Error();
        return res.arrayBuffer();
      }));
      if(stopRun===stop)worker.postMessage({lang,source,packed,lib,tests:[{setup:'',call:'',expected:''}]});
    }catch{done('Среда недоступна. Проверьте соединение.')}
  }
  function project(cmd,arg){
    if(cmd==='pwd')return log(dir);
    if(cmd==='import')return get('load').click();
    if(cmd==='echo'){
      const match=arg.match(/^(.*?)\s+>\s*([^\s>]+)$/);
      if(!match)return log(arg);
      return save(path(match[2]),match[1].replace(/^(['"])(.*)\1$/,'$2'));
    }
    const name=path(arg),tree=files();
    if(cmd==='cd'||cmd==='ls'){
      if(tree[name]!==null)throw Error('Папка не найдена.');
      if(cmd==='cd'){dir=arg?name:root;return render()}
      return log(Object.keys(tree).filter(k=>k.slice(0,k.lastIndexOf('/'))===name)
        .map(k=>k.slice(name.length+1)+(tree[k]===null?'/':'')).sort().join('    ')||'Пустая папка');
    }
    if(cmd==='mkdir')return save(name,null);
    if(cmd==='edit')return edit(name);
    if(cmd==='cat')return log(read(name));
    if(cmd==='remove'){
      read(name);
      if(confirm('Удалить файл '+name+' из этого браузера?')){
        delete tree[name];localStorage.setItem(key,JSON.stringify(tree));log('Удалено · '+name);
      }
      return;
    }
    if(cmd==='download'){
      const link=document.createElement('a');
      link.download=name.split('/').pop();
      link.href=URL.createObjectURL(new Blob([read(name)],{type:'text/plain'}));
      link.click();setTimeout(()=>URL.revokeObjectURL(link.href),5000);return;
    }
    if(['python','py','js','sql'].includes(cmd))return run(cmd==='python'?'py':cmd,read(name));
    throw Error('Неизвестная команда. Введите help.');
  }
  async function mango(cmd,arg){
    const say=text=>log(text,'','mango');
    if(cmd==='health'){
      const start=performance.now(), r=await api('ready');
      if(!r.mango)throw Error('Нет ответа Mango.');
      return say('Сервер доступен · '+Math.round(performance.now()-start)+' мс');
    }
    if(cmd==='telegram'){toggle(false);return personal93.open()}
    if(cmd==='new')return go('browser');
    if(['open','search'].includes(cmd)){
      if(!arg)throw Error('Укажите адрес или запрос.');
      if(cmd==='open'&&!browser93.address(arg))throw Error('Проверьте адрес сайта.');
      return browser93.fromBar(arg);
    }
    if(['tabs','switch','minimize','close'].includes(cmd)){
      const tabs=[...main.querySelectorAll('.br-tabs [data-mx-tab]')];
      if(cmd==='tabs')return say(tabs.map((el,i)=>(i+1)+'  '+el.querySelector('[data-a=job]').title).join('\n')||'Нет открытых облачных вкладок.');
      const id=tabs[Number(arg)-1]?.dataset.mxTab;
      if(!id)throw Error('Нет такой вкладки. Введите tabs.');
      return cmd==='switch'?follow(id):browser93.manage(cmd,id);
    }
    if(cmd==='ai'){
      if(!arg||arg.length>1200)throw Error('Введите вопрос до 1200 символов.');
      const nonce=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
      let job=await api('brain/jobs',{question:arg,nonce});
      say('Задание в центре ИИ · '+job.id);
      for(let i=0;i<60&&['waiting','running'].includes(job.state);i++){
        await new Promise(resolve=>setTimeout(resolve,1500));
        job=await api('brain/jobs/'+job.id);
      }
      return say(job.answer||job.stage||'Смотрите историю центра ИИ.');
    }
    throw Error('Неизвестная команда. Введите help.');
  }
  let cursor=0;
  function select(next){
    drafts[shell]=get('line').value;shell=next;
    get('line').value=drafts[shell];cursor=commands[shell].length;
    for(const m of ['mango','project'])get(m).setAttribute('aria-pressed',String(m===shell));
    get('hint').textContent=shell==='project'?'Локальные файлы · Python, JS, SQL':'Команды браузера · ИИ сохраняет вопросы в Mango';
    get('short').replaceChildren(...hints[shell].map(text=>{
      const b=document.createElement('button');b.textContent=text;
      b.onclick=()=>{get('line').value=text;get('form').requestSubmit()};return b;
    }));
    render();get('line').focus();
  }
  function create(){
    panel=document.createElement('section');panel.id='t11';panel.hidden=true;
    panel.setAttribute('aria-label','Терминал Mango');
    panel.innerHTML=[
      '<div class="t11-head"><strong>›_</strong><button id="t11-project">Проект</button><button id="t11-mango">Mango</button>',
      '<small id="t11-hint"></small><button id="t11-stop" hidden>Стоп</button>',
      '<button id="t11-size" aria-label="Изменить высоту" title="Изменить высоту">↕</button>',
      '<button id="t11-hide" aria-label="Скрыть терминал" title="Скрыть · Esc">×</button></div>',
      '<div id="t11-log" role="log" aria-label="Вывод терминала"></div>',
      '<div id="t11-short"></div>',
      '<form id="t11-form"><label for="t11-line" id="t11-path"></label>',
      '<input id="t11-line" maxlength="3000" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Введите команду" aria-label="Команда">',
      '<button type="submit" aria-label="Выполнить команду">↵</button></form>',
      '<input hidden type="file" id="t11-load" accept=".txt,.py,.js,.sql,.json,.css,.html,.md">',
      '<div id="t11-edit"><div><span id="t11-file"></span><button id="t11-discard">Отмена</button><button id="t11-save">Сохранить</button></div>',
      '<textarea id="t11-code" aria-label="Код файла" spellcheck="false" autocapitalize="off"></textarea></div>'
    ].join('');
    document.body.append(panel);
    get('project').onclick=()=>select('project');
    get('mango').onclick=()=>select('mango');
    get('stop').onclick=()=>stopRun?.();
    get('size').onclick=()=>panel.classList.toggle('tall');
    get('hide').onclick=()=>toggle(false);
    get('discard').onclick=()=>finish(false);
    get('save').onclick=()=>finish(true);
    get('load').onchange=async e=>{
      const file=e.target.files[0];if(!file)return;
      e.target.value='';
      try{
        if(file.size>200000)throw Error('Выберите текстовый файл до 200 КБ.');
        const name=path(file.name);save(name,await file.text());
      }catch(err){log(err.message,'error','project')}
    };
    get('form').onsubmit=async e=>{
      e.preventDefault();
      const line=get('line'),raw=line.value.trim();if(!raw)return;
      const which=shell;
      if(which==='project'&&stopRun)return log('Дождитесь завершения или нажмите «Стоп».','error');
      const cmd=raw.split(/\s+/,1)[0],arg=raw.slice(cmd.length).trim();
      line.value='';line.focus();
      commands[shell].push(raw);if(commands[shell].length>80)commands[shell].shift();
      cursor=commands[shell].length;
      log('› '+raw,'command');
      try{
        if(cmd==='clear'){commands[shell]=[];cursor=0;buffers[shell]=[];return render()}
        if(cmd==='help')return log(help[shell]);
        if(shell==='mango')await mango(cmd,arg);else project(cmd,arg);
      }catch(err){log(err.message,'error',which)}
    };
    panel.onkeydown=e=>{
      if(e.key==='Escape'){e.preventDefault();editing?finish(false):toggle(false)}
      if(editing&&(e.ctrlKey||e.metaKey)&&e.code==='KeyS'){e.preventDefault();finish(true)}
      if(!editing&&e.ctrlKey&&e.code==='KeyC'&&shell==='project'&&!window.getSelection()?.toString())stopRun?.();
      if(e.target===get('line')&&['ArrowUp','ArrowDown'].includes(e.key)){
        e.preventDefault();cursor=Math.max(0,Math.min(commands[shell].length,cursor+(e.key==='ArrowUp'?-1:1)));
        e.target.value=commands[shell][cursor]||'';
      }
      e.stopPropagation();
    };
    log('Файлы сохраняются в этом браузере. Скачивайте важное командой download.','note','project');
    log('Управление вкладками Mango. Введите help для списка команд.','note','mango');
  }
  function toggle(on){
    if(!panel)create();
    if(on){
      back=document.activeElement;panel.hidden=false;
      if(editing)get('code').focus();else select(shell);
    }else{panel.hidden=true;back?.focus?.({preventScroll:true})}
    document.body.classList.toggle('t11-open',on);
  }
  document.addEventListener('click',e=>{
    if(e.target.closest('[data-terminal]'))toggle(!panel||panel.hidden);
  });
  document.addEventListener('keydown',e=>{
    if(e.ctrlKey&&e.code==='Backquote'&&!e.repeat&&!document.querySelector('dialog[open]')&&main.querySelector('.br-saved')){
      e.preventDefault();e.stopPropagation();toggle(!panel||panel.hidden);
    }
  },true);
  window.addEventListener('beforeunload',e=>{
    if(editing&&get('code').value!==(editing.prior??'')){e.preventDefault();e.returnValue=''}
  });
  new MutationObserver(()=>{
    if(panel&&!panel.hidden&&mode!=='browser')toggle(false);
  }).observe(main,{childList:true,subtree:true});
})();
