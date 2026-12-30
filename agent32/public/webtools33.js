/* Local tools for public tabs only. Page data and catalog descriptions are plain text. */
window.webTools33=(()=>{
  'use strict';
  const node=(tag,cls='',label='')=>{
    const el=document.createElement(tag);el.className=cls;el.textContent=label;return el;
  };
  const icons={
    read:'M12 6C9 4 5 4 2 5v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1v14',
    archive:'M3 4h18v5H3z M5 9v11h14V9 M10 13h4',
    watch:'M3 13h4l3-9 4 16 3-7h4',
    audit:'M8 4H5v17h14V4h-3 M9 3h6v4H9z M9 13l2 2 4-5',
    close:'M6 6l12 12M18 6L6 18'
  };
  function glyph(key){
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
    const path=document.createElementNS(svg.namespaceURI,'path');
    path.setAttribute('d',icons[key]);svg.append(path);return svg;
  }
  const row=(...items)=>{const r=node('div','wt-row');r.append(...items);return r};
  const desc=text=>node('p','wt-desc',text);
  function button(label,handler,kind='',key=''){
    const b=node('button',kind,label);b.type='button';b.onclick=handler;
    if(key){b.prepend(glyph(key));b.dataset.web=key}
    return b;
  }
  function picker(label,items,defaultValue){
    const el=node('select');el.setAttribute('aria-label',label);
    for(const [id,title] of items)el.add(new Option(title,id));
    el.value=defaultValue;return el;
  }
  function download(blob,filename){
    const a=node('a');a.href=URL.createObjectURL(blob);a.download=filename;
    document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }
  function modal(owner,title,subtitle){
    const dlg=node('dialog','wt-dialog'),body=node('div','wt-body'),msg=node('p','wt-error');
    const top=node('div','wt-top'),heading=node('div'),close=button('',()=>dlg.close(),'wt-close','close');
    heading.append(node('small','',subtitle),node('h2','',title));
    close.setAttribute('aria-label','Закрыть');close.autofocus=true;
    dlg.setAttribute('aria-label',title);msg.setAttribute('role','alert');
    top.append(heading,close);dlg.append(top,msg,body);
    dlg.addEventListener('close',()=>dlg.remove(),{once:true});
    owner.append(dlg);dlg.showModal();
    async function run(fn){
      if(dlg.hasAttribute('aria-busy'))return;
      dlg.setAttribute('aria-busy','true');msg.textContent='';body.inert=true;
      try{await fn()}catch(err){
        msg.textContent=err.message||'Не удалось выполнить действие.';
        if(dlg.isConnected)dlg.scrollTop=0;
      }finally{body.inert=false;dlg.removeAttribute('aria-busy')}
    }
    return {dlg,body,run};
  }
  function mount(view,head,job){
    const tray=node('div','wt-tray');
    tray.setAttribute('aria-label','Инструменты страницы');
    const labels={read:'Читать',archive:'Сохранить',watch:'Следить',audit:'Проверить'};
    let scenario='';
    for(const key of Object.keys(labels)){
      tray.append(button(labels[key],()=>open(key),'',key));
    }
    head.append(tray);
    function open(key){
      const page=job.screen.url;
      const titles={read:'Режим чтения',archive:'Автономная копия',watch:'Следить за изменениями',audit:'Проверка страницы'};
      const {dlg,body,run}=modal(view,titles[key],new URL(page).host);
      const check=()=>{
        if(!dlg.open||!view.isConnected||job.id!==current?.id||job.screen.url!==page)
          throw Error('Страница изменилась. Повторите действие в нужной вкладке.');
      };
      async function call(action,params={}){
        check();
        const path='jobs/'+job.id+'/web-tools',data={action,page,...params};
        if(action!=='archive'){
          const answer=await api(path,data);
          check();return answer;
        }
        const response=await fetch('api/'+path,{method:'POST',headers:{'Content-Type':'application/json','X-Mango':'1'},
          body:JSON.stringify(data),cache:'no-store',redirect:'error'});
        if(!response.ok)throw Error((await response.json()).detail||'Не удалось сохранить страницу.');
        if(!response.headers.get('Content-Disposition')?.startsWith('attachment;'))
          throw Error('Сервер не вернул архив.');
        const blob=await response.blob();check();return blob;
      }
      if(key==='read'){
        const load=()=>run(async()=>{
          const data=await call('read');
          const full=[data.title,data.author,data.text].filter(Boolean).join('\n\n');
          const words=data.text.split(/\s+/).length;
          body.replaceChildren(
            node('h2','wt-story',data.title||'Страница'),
            desc([data.author,Math.ceil(words/200)+' мин чтения',data.reader?'Mozilla Readability':'Основной текст',data.partial?'Фрагмент':''].filter(Boolean).join(' · ')),
            row(button('Скачать TXT',()=>download(new Blob([full],{type:'text/plain;charset=utf-8'}),'Mango-Article.txt'),'wt-action'),
              button('В ИИ-центр',()=>{
                if(confirm('Открыть текст в черновике ИИ-центра? Будет вставлено до 8 000 знаков. Перед отправкой проверьте выбранную модель.')){
                  dlg.close();go('brain',{article:full});
                }
              })),node('article','wt-story',data.text));
        });
        body.append(button('Прочитать страницу',load));load();
      }else if(key==='archive'){
        body.append(node('h3','','Один файл HTML'),
          desc('Сохраните доступный текст и до 40 загруженных изображений. Файл откроется в браузере без сети.'),
          desc('Формы, скрипты, ссылки и встроенные окна исключаются. Некоторые изображения могут быть недоступны. Проверьте содержимое перед передачей файла.'),
          button('Скачать HTML',()=>run(async()=>{
            const blob=await call('archive');download(blob,'Mango-Page.html');dlg.close();
          }),'wt-action'));
      }else if(key==='watch'){
        const mode=picker('Что отслеживать',[['text','Текст страницы'],['prices','Цены с валютой']],'text');
        const period=picker('Проверять',[['quarter','Каждые 15 минут'],['hour','Каждый час'],['six','Каждые 6 часов'],['day','В 09:00 UTC']],'hour');
        const css=node('input');css.placeholder='CSS-селектор, например .price';css.maxLength=180;css.setAttribute('aria-label','Блок страницы');
        const preview=node('div','wt-result');
        const reset=()=>preview.replaceChildren();
        css.oninput=mode.onchange=reset;
        const start=()=>run(async()=>{
          reset();
          const params={selector:css.value.trim(),mode:mode.value};
          const data=await call('preview',params);
          const save=()=>run(async()=>{
            await call('watch',{...params,period:period.value,revision:data.revision});
            dlg.close();await go('monitor');
          });
          preview.append(node('h3','',data.partial?'Начало выбранного текста':'Будем сравнивать'),
            node('pre','wt-clip',data.preview),button('Включить наблюдение',save,'wt-action'));
          preview.scrollIntoView({block:'nearest'});
        });
        body.append(desc('Проверки выполняются при запущенном Web Agent. Каждая проверка открывает адрес заново, без действий и входа в аккаунт.'),
          row(mode,period),css,desc('Оставьте поле пустым для всей страницы. Показатели сохраняются в истории Mango. Цены сравниваются в порядке появления. Например, 980 ₽ и 980,00 RUB считаются одной ценой.'),
          row(button('Предпросмотр',start),button('Мои наблюдения',()=>{dlg.close();go('monitor')})),preview);
      }else{
        const input=node('textarea');input.rows=3;input.maxLength=2000;input.value=scenario;
        input.oninput=()=>{scenario=input.value;report.replaceChildren()};
        input.placeholder='Заголовок: Мастерская\nПоле: Поиск материалов\nКнопка: Найти';
        input.setAttribute('aria-label','Сценарий проверки');
        const report=node('div','wt-result');
        const inspect=()=>run(async()=>{
          report.replaceChildren();
          const result=await call('audit',{scenario:input.value.trim()});
          const labels={pass:'Успешно',warn:'Внимание',fail:'Ошибки',skip:'Пропущено'};
          const count=node('div','wt-count');
          for(const [status,label] of Object.entries(labels)){
            const n=node('div','wt-'+status,label);n.prepend(node('strong','',String(result.summary[status])));count.append(n);
          }
          report.append(count);
          if(result.partial)report.append(desc('Страница проверена частично. Отсутствие элемента могло остаться незамеченным.'));
          const lines=[new URL(page).host,new Date().toISOString()];
          for(const [group,rows] of [['Сценарий',result.steps],['Страница',result.checks]]){
            if(!rows.length)continue;
            report.append(node('h3','',group));lines.push('\n'+group);
            for(const entry of rows){
              const info=node('div','wt-check');
              info.append(node('span','wt-'+entry.status,({pass:'OK',warn:'Внимание',fail:'Ошибка',skip:'Пропуск'})[entry.status]),
                node('b','',entry.name),desc(entry.detail));
              report.append(info);lines.push([entry.status,entry.name,entry.detail].join(' · '));
            }
          }
          report.append(button('Скачать отчёт TXT',()=>download(new Blob([lines.join('\n')],{type:'text/plain;charset=utf-8'}),'Mango-Check.txt')));
        });
        body.append(desc('Playwright проверит текущую страницу без кликов и отправки форм. Для своего сценария добавьте до 12 строк. Доступны текст, заголовок, кнопка, поле и ссылка.'),
          input,button('Проверить',inspect,'wt-action'),report);
        inspect();
      }
    }
  }
  function catalog(root){
    const open=()=>{
      const {body,run,dlg}=modal(main,'Подборка GitHub','Mango Skills Hub');
      run(async()=>{
        const r=await fetch('webskills33.json',{cache:'no-store'});
        if(!r.ok)throw Error('Каталог недоступен.');
        const data=await r.json(),items=node('div','wt-grid');
        const filter=node('input');filter.type='search';filter.placeholder='Найти по теме, автору или названию';filter.setAttribute('aria-label',filter.placeholder);
        function render(){
          items.replaceChildren();
          const term=filter.value.trim().toLowerCase();
          for(const e of data.filter(e=>(e.title+' '+e.desc+' '+e.url).toLowerCase().includes(term))){
            const card=node('section','wt-ref'),source=node('a','','Исходник на GitHub');
            source.href=e.url;source.target='_blank';source.rel='noopener noreferrer';
            const title=e.url.split('/')[3]+' / '+e.url.split('/').at(-2);
            const actions=row(source);
            if(e.ok)actions.append(button('К импорту',()=>{
              const url=root.querySelector('[data-h=url]'),add=root.querySelector('[data-h=add]');
              add.open=true;url.value=e.url;url.dispatchEvent(new Event('input'));dlg.close();url.focus();
            }));
            card.append(node('small','',title),node('h3','',e.title),desc(e.desc),
              node('b',e.ok?'wt-pass':'wt-warn',e.ok?'Формат проверен':'Сократите до 16 000 знаков'),actions);
            items.append(card);
          }
          if(!items.childElementCount)items.append(desc('Совпадений нет.'));
        }
        filter.oninput=render;
        body.append(desc('Из 24 файлов проверку формата прошли 19. Содержимое на GitHub может измениться. Просмотрите инструкцию перед сохранением. Отдельные программы и зависимости не устанавливаются.'),
          desc('Каталог доступен локально. Для чтения исходника с GitHub нужен интернет.'),filter,items);
        render();
      });
    };
    const b=button('Подборка GitHub',open,'wt-catalog');root.querySelector('.mh-head').after(b);
  }
  document.addEventListener('click',async event=>{
    const b=event.target.closest?.('[data-watch-history],[data-watch-export]');
    if(!b)return;
    if(b.hasAttribute('data-watch-export')){
      const urls=[...new Set(state.monitors.flatMap(m=>m.config.urls||[]).filter(s=>s.startsWith('https://')&&!s.startsWith('https://demo.mango.example/')))];
      if(!urls.length)return notify('Нет публичных адресов для экспорта.');
      if(confirm('Сохранить '+urls.length+' адресов для импорта в changedetection.io? Файл содержит URL со всеми параметрами, без правил и истории.')){
        download(new Blob([urls.join('\n')+'\n'],{type:'text/plain;charset=utf-8'}),'Mango-Watches.txt');
      }
      return;
    }
    const {body,run}=modal(main,'История изменений','Мониторинг');
    run(async()=>{
      const data=await api('watch-history/'+b.dataset.watchHistory);
      body.append(node('h3','',data.name));
      if(data.status)body.append(desc(data.status));
      const stamp=data.checked?'Последняя успешная проверка · '+new Date(data.checked*1000).toLocaleString('ru-RU'):'Сохранённые данные';
      body.append(desc(stamp+(data.partial?' · фрагмент':'')),node('pre','wt-clip',data.baseline));
      if(!data.history.length)body.append(desc('Изменений пока нет.'));
      else body.append(desc('Последние изменения · до 12 записей'));
      for(const h of data.history)body.append(node('b','',new Date(h.at*1000).toLocaleString('ru-RU')+(h.short?' · фрагмент':'')),node('pre','wt-clip',h.diff));
    });
  });
  return {mount,catalog};
})();
