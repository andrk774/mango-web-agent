/* Mango Skills Hub. Only static markup, imported text never becomes HTML. */
(function(root, mount){
  if(typeof module==='object'&&module.exports)module.exports=mount;
  else root.mountMangoSkills=mount;
})(globalThis, function mount(root,api,hub,options){
  'use strict';
  const {choose,changed,download,maximum=16000}=options;
  const node=(tag,str,cls)=>{
    const n=document.createElement(tag);n.textContent=str;if(cls)n.className=cls;return n;
  };
  const get=k=>root.querySelector('[data-h="'+k+'"]');
  root.classList.add('mh14');
  root.innerHTML='<div class="mh-head"><div><small>MANGO SKILLS HUB</small><h2>Навыки помощника</h2></div><strong data-h="total"></strong></div>'+
    '<p>Автоподбор по запросу включён по умолчанию. Инструменты обрабатывают текст на устройстве. Инструкции добавляются к запросу модели и не дают доступа к сервисам.</p>'+
    '<div class="mh-row"><input data-h="q" type="search" placeholder="Найти навык, тему или автора" aria-label="Найти навык"><select data-h="cat" aria-label="Раздел навыков"></select><button type="button" data-h="auto">Автоподбор</button></div>'+
    '<button type="button" data-h="sites" aria-pressed="false">Анализ сайтов · 8 навыков</button>'+
    '<details data-h="add"><summary>Свой навык и импорт</summary>'+
    '<p>Вставьте инструкцию с заголовком, SKILL.md, OpenAPI 3 в JSON или ответ MCP tools/list. Для API и MCP создаются шаблоны запросов. Импортированные инструкции выбираются вручную. Не добавляйте ключи и пароли. До 16 000 символов на инструкцию. Для длинной инструкции может потребоваться модель с большим контекстом.</p>'+
    '<input data-h="file" type="file" accept=".md,.json,.txt" aria-label="Файл навыка">'+
    '<textarea rows="3" data-h="raw" aria-label="Текст навыка" placeholder="# Название навыка&#10;Опишите задачу и нужный формат ответа"></textarea>'+
    '<div class="mh-row"><button type="button" data-h="parse">Проверить текст</button><input type="url" data-h="url" aria-label="Публичный SKILL.md" placeholder="https://github.com/…/SKILL.md"><button type="button" data-h="fetch">Прочитать GitHub</button></div>'+
    '<label><input type="checkbox" data-h="watch"> Проверять обновления GitHub при открытии каталога</label>'+
    '<div data-h="preview" hidden><pre data-h="before"></pre><pre data-h="after"></pre><button type="button" data-h="save" class="mh-go">Сохранить в этом профиле</button></div></details>'+
    '<div data-h="status" role="status"></div><div class="mh-grid" data-h="grid"></div><button type="button" data-h="more">Показать ещё</button>';
  if(typeof window!=='undefined')window.webTools33?.catalog?.(root);
  const report=msg=>{get('status').textContent=msg;};
  const guard=fn=>async()=>{try{await fn();}catch(e){report(e.message);}};
  const button=(name,fn,cls)=>{
    const el=node('button',name,cls);el.type='button';el.onclick=guard(fn);return el;
  };
  let limit=6,pending=null,ticket=0;
  const clear=()=>{ticket++;pending=null;get('preview').hidden=true;};
  function review(items,url='',old){
    clear();
    const tooLong=items.some(s=>s.text.length>maximum);
    pending=tooLong?null:{items,url};
    get('save').disabled=tooLong;
    if(tooLong&&items.length===1)get('raw').value='# '+items[0].name+'\n'+items[0].text;
    get('before').hidden=!old;
    get('before').textContent=old?'Сейчас · '+old.name+'\n'+old.text:'';
    get('after').textContent=items.map(i=>i.name+' · '+i.category+'\n'+i.text).join('\n\n');
    get('preview').hidden=false;get('add').open=true;
    if(tooLong){report('Лимит инструкции — '+maximum+' символов. Сократите текст и снова нажмите «Проверить текст».');return;}
    report('Готово к просмотру · '+items.length+'. Сохранение заменит совпадающие инструкции.');
  }
  async function remote(url){
    const source=await download(url);
    const items=api.parse(source);
    if(items.length!==1||items[0].category!=='SKILL.md')throw Error('Ожидается один файл SKILL.md');
    return items;
  }
  function draw(){
    const cat=get('cat'),group=cat.value;
    cat.replaceChildren(new Option('Все разделы',''),new Option('Мои импорты','@user'),new Option('Выключенные','@hidden'));
    for(const title of [...new Set(hub.all().map(s=>s.category))].sort())cat.add(new Option(title,title));
    cat.value=group;if(cat.selectedIndex<0)cat.selectedIndex=0;
    const active=new Set(hub.enabled().map(s=>s.id));
    get('sites').setAttribute('aria-pressed',String(cat.value==='Анализ сайтов'));
    const query=api.searchText(get('q').value);
    const filtered=hub.all().filter(s=>
      (!cat.value||cat.value===s.category||cat.value==='@user'&&s.external||cat.value==='@hidden'&&!active.has(s.id))&&
      api.searchText([s.name,s.id,s.text,s.category,s.repo,...(s.terms||[])].join(' ')).includes(query));
    get('total').textContent='Включено '+active.size+' из '+hub.all().length;
    const grid=get('grid');grid.replaceChildren();
    for(const s of filtered.slice(0,limit)){
      const enabled=active.has(s.id);
      const card=node('div','','mh-item'),row=node('div','','mh-row');
      card.append(node('small',s.category+' · '+(s.tool?'без модели':s.external?'вручную':'инструкция')),node('strong',s.name));
      if(s.example)card.append(node('p','«'+s.example+'»','mh-example'));
      const detail=node('details','');
      detail.append(node('summary',s.tool?'Как запустить':'Показать инструкцию'),node('p',s.tool?'Выберите инструмент и вставьте данные в чат или в поле материала.':s.text));
      if(s.url)detail.append(node('small',s.url));
      if(s.repo)detail.append(node('p','Русский шаблон по теме из '+s.repo+'. Исходный пакет отдельно.'));
      card.append(detail);
      if(enabled){
        row.append(button('В чат',()=>choose(s.id),'mh-go'));
        if(s.example)row.append(button('С примером',()=>choose(s.id,s.example)));
      }
      row.append(button(enabled?'Выключить':'Включить',()=>{hub.toggle(s.id,!enabled);changed();draw();}));
      if(s.external)row.append(button('Удалить',()=>{hub.remove(s.id);changed();draw();}));
      card.append(row);grid.append(card);
    }
    if(!filtered.length)grid.append(node('p','Ничего не найдено. Попробуйте другую тему.'));
    get('more').hidden=filtered.length<=limit;
    get('more').textContent='Показать ещё · осталось '+Math.max(0,filtered.length-limit);
  }
  get('q').oninput=get('cat').onchange=()=>{limit=6;draw();};
  get('sites').onclick=()=>{
    const cat=get('cat');
    cat.value=cat.value==='Анализ сайтов'?'':'Анализ сайтов';
    get('q').value='';limit=cat.value?8:6;draw();
  };
  get('auto').onclick=guard(()=>choose('auto'));
  get('more').onclick=()=>{limit+=12;draw();};
  get('watch').checked=hub.watch();
  get('watch').onchange=guard(()=>{hub.setWatch(get('watch').checked);ticket++;});
  get('raw').oninput=get('url').oninput=clear;
  get('parse').onclick=guard(()=>{clear();review(api.parse(get('raw').value));});
  get('file').onchange=guard(async()=>{
    clear();const id=ticket,file=get('file').files[0];if(!file)return;
    if(file.size>260000)throw Error('Файл больше 260 КБ');
    const text=await file.text();if(id!==ticket)return;
    get('raw').value=text;review(api.parse(text));
  });
  get('fetch').onclick=guard(async()=>{
    clear();const id=ticket,url=api.github(get('url').value.trim());report('Проверяю GitHub…');
    const items=await remote(url);if(id!==ticket)return;
    review(items,url,hub.all().find(s=>s.external&&s.url===url));
  });
  get('save').onclick=guard(()=>{
    if(!pending)return;
    hub.install(pending.items,pending.url);clear();get('cat').value='@user';get('q').value='';
    get('raw').value=get('url').value=get('file').value='';get('add').open=false;
    changed();draw();report('Инструкции сохранены. Выберите «В чат» для запуска.');
  });
  draw();
  if(hub.watch())guard(async()=>{
    const id=ticket;let failed=0,checked=0;
    for(const s of hub.all().filter(s=>s.external&&s.url)){
      if(id!==ticket||!root.isConnected||get('add').open)return;
      try{
        const items=await remote(api.github(s.url));
        if(id!==ticket||!root.isConnected||get('add').open)return;
        checked++;
        if(items[0].text!==s.text||items[0].name!==s.name){review(items,s.url,s);return;}
      }catch{failed++;}
    }
    if(id===ticket&&(checked||failed))report('Без изменений — '+checked+'. Не удалось проверить — '+failed+'.');
  })();
});
