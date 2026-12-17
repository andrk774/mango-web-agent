'use strict';

// All activity data lives in this view. No access to another tab, storage or the network.
const activity102 = (() => {
  const youtube = 'https://myactivity.google.com/product/youtube';
  const links = [
    ['Лайки и дизлайки','https://myactivity.google.com/page?page=youtube_likes'],
    ['Подписки','https://myactivity.google.com/page?page=youtube_subscriptions'],
    ['YouTube','https://www.youtube.com/'],
    ['Хранилище Google One','https://one.google.com/storage']
  ];
  const outbound = (label,url) => `<a href="${url}" target="_blank" rel="noreferrer noopener">${label} ${icon('ext')}</a>`;
  const mark = '<svg class="ya-mark" aria-hidden="true" viewBox="0 0 40 40"><rect x="2" y="7" width="36" height="26" rx="8" fill="#f12b40"/><path fill="white" d="M17 14 27 20 17 26Z"/></svg>';

  function card() {
    return `<section id="yt-links">
      <div class="ya-name">${mark}<h2>Мой YouTube</h2>
      <details><summary aria-label="Ещё сервисы Google" title="Ещё сервисы Google"><svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor" width="22"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg></summary>
      <nav aria-label="Ещё в Google">${links.map(([name,url])=>outbound(name,url)).join('')}</nav></details></div>
      <div class="ya-actions">${outbound('История просмотров',youtube)}
        <button type="button" id="ya-toggle" aria-expanded="false" aria-controls="ya-panel">${icon('table')} Разобрать</button>
      </div>
    </section>`;
  }

  function layout() {
    return `<section id="ya-panel" aria-labelledby="ya-title" hidden>
      <div class="ya-name"><h2 id="ya-title">Разбор просмотров</h2>
        <span class="ya-private">${icon('browser')} Только в этой вкладке</span>
        <button type="button" class="icon" id="ya-close" aria-label="Закрыть и очистить разбор" title="Закрыть и очистить">${icon('close')}</button>
      </div>
      <div id="ya-entry">
        <div class="ya-guide">
          <div><i>1</i><div>${outbound('Откройте историю Google',youtube)}<small>Войдите в свой аккаунт и выберите период.</small></div></div>
          <div><i>2</i><div><strong>Скопируйте нужные записи</strong><small>Выделите текст с заголовками, каналами и датами. Вставьте его в поле или перетащите сюда.</small></div></div>
        </div>
        <div class="ya-input">
          <textarea id="ya-text" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" aria-label="Текст истории просмотров" placeholder="Вставьте текст из «Моих действий» Google" rows="4"></textarea>
          <div class="ya-tools"><button type="button" class="ghost small" id="ya-demo">Пример</button>
            <button type="button" class="ghost small" id="ya-clear" hidden>Очистить</button>
            <button type="button" class="primary small" id="ya-run" disabled>Разобрать ${icon('right')}</button></div>
        </div>
      </div>
      <output id="ya-message" role="status"></output>
      <div id="ya-report" hidden>
        <div class="ya-tools"><div class="ya-find">${icon('search')}<input type="search" id="ya-key" aria-label="Найти в просмотрах" placeholder="Видео или канал" autocomplete="off" spellcheck="false"></div>
          <select id="ya-day" aria-label="Дата просмотра"></select>
          <button type="button" class="small" id="ya-reset">Сбросить фильтры</button>
          <button type="button" class="small" id="ya-again">Новый разбор</button>
        </div>
        <div class="ya-columns">
          <div><h3>Часто смотрели</h3><div id="ya-top"></div></div>
          <div><h3>Просмотры <span id="ya-count"></span></h3><ol id="ya-list"></ol>
          <button type="button" class="small" id="ya-more">Ещё 10</button></div>
        </div>
      </div>
      <p class="ya-explain">Mango учитывает только выбранные записи. Данные не отправляются на сервер. При закрытии панели разбор очищается.</p>
      <details class="ya-optional"><summary>Автоматическая прокрутка в личном Chrome</summary>
        <p>Управляемый Chromium в Cloud блокирует установку расширений. На компьютере, где установка разрешена, можно использовать <a href="Mango-YouTube.zip" download>расширение Mango ↓</a>.</p>
        <p>Распакуйте ZIP. В <code>chrome://extensions</code> включите режим разработчика и выберите «Загрузить распакованное расширение». На странице истории Google нажмите значок Mango.</p>
      </details>
    </section>`;
  }

  const watch = /^(?:YouTube\s+)?(?:Просмотрено видео|Вы посмотрели видео|Вы смотрели видео|Watched)(?:\s*[:–—]\s*|\s+|$)/i;
  const date = /^(?:сегодня|вчера|today|yesterday|\d{1,2}\s+(?:янв|фев|мар|апр|ма[яй]|июн|июл|авг|сен|окт|ноя|дек)[а-я.]*?(?:[\s,]+\d{4}\s*г?\.?)?|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z.]*\s+\d{1,2}(?:,\s*\d{4})?)$/i;
  const boundary = /^(?:\d{1,2}:\d{2}|YouTube(?: Music)?$|подробные сведения|подробнее|удалить|сведения|вы искали|поисковый запрос|просмотрена|вы посетили|details|delete|searched for|visited|viewed|https?:\/\/|@[\w-]+@)|@.*[.]\w+$/i;
  const clean = s => s.replace(/\s+/g,' ').trim();
  const lower = s => clean(s).toLowerCase().replace(/ё/g,'е');
  const example = [
    'Сегодня','YouTube','Просмотрено видео Путешествие на Алтай','Другие маршруты','16:42 • Подробные сведения',
    'YouTube','Просмотрено видео Основы композиции','Фотошкола','14:09 • Подробные сведения',
    'Вчера','YouTube','Просмотрено видео Поездка на Байкал','Другие маршруты','20:13 • Подробные сведения',
    'YouTube','Просмотрено видео Пишем первое приложение','Код по шагам','18:00 • Подробные сведения',
    'YouTube','Просмотрено видео Путешествие на Алтай','Другие маршруты','15:12 • Подробные сведения'
  ].join('\n');

  function parse(input) {
    if (input.length > 2_000_000) throw Error('Выделите меньший фрагмент истории, до двух миллионов знаков.');
    const lines = input.split(/[\r\n\t]+/).map(clean).filter(Boolean);
    const rows = [];
    const content = line => line && !watch.test(line) && !date.test(line) && !boundary.test(line);
    let day = '';
    for (let i=0; i<lines.length; i++) {
      const line = lines[i];
      if (date.test(line)) { day = line; continue; }
      if (!watch.test(line)) continue;
      let title = line.replace(watch,'').trim();
      if (!title && content(lines[i+1])) title = lines[++i];
      if (!title) continue;
      const channel = content(lines[i+1]) && lines[i+1].length <= 150 ? lines[++i] : '';
      rows.push({day, title:title.slice(0,500), channel});
    }
    return rows;
  }
  function mount(open=false) {
    const panel=$('ya-panel'), toggle=$('ya-toggle'), entry=$('ya-entry'), report=$('ya-report');
    const input=$('ya-text'), term=$('ya-key'), day=$('ya-day'), message=$('ya-message');
    const more=$('ya-more'), list=$('ya-list'), top=$('ya-top'), count=$('ya-count');
    const run=$('ya-run'), clear=$('ya-clear'), menu=$('yt-links').querySelector('details');
    let rows=[], hits=[], shown=0, demo=false, channel='';
    const node = (parent, name, value) => {
      const n=document.createElement(name);
      n.textContent=value;
      parent.append(n);
      return n;
    };
    function append() {
      for (const r of hits.slice(shown,shown+10)) {
        const item=node(list,'li',r.title);
        node(item,'small',[r.channel,r.day].filter(Boolean).join(' · '));
        shown++;
      }
      more.hidden=shown>=hits.length;
    }
    function draw() {
      const q=lower(term.value), selected=day.value;
      const rank=new Map();
      const filtered=rows.filter(r=>(!selected||r.day===selected) && (!q||lower(r.title+' '+r.channel).includes(q)));
      for (const r of filtered) if (r.channel) rank.set(r.channel,(rank.get(r.channel)||0)+1);
      if (!rank.has(channel)) channel='';
      hits=channel ? filtered.filter(r=>r.channel===channel) : filtered;
      const groups=[...rank].sort((a,b)=>b[1]-a[1]).slice(0,7);
      top.replaceChildren();
      for (const [name,n] of groups) {
        const button=node(top,'button','');
        button.type='button';
        button.setAttribute('aria-pressed',String(channel===name));
        node(button,'span',name);
        node(button,'b',n);
        const progress=node(button,'meter','');
        progress.min=0;
        progress.max=groups[0][1];
        progress.value=n;
        progress.setAttribute('aria-hidden','true');
        button.onclick=()=>{
          channel=channel===name?'':name;
          draw();
          [...top.children].find(b=>b.firstChild.textContent===name)?.focus({preventScroll:true});
        };
      }
      if (!groups.length) node(top,'small',filtered.length?'Названия каналов не распознаны.':'Нет совпадений.');
      count.textContent=hits.length;
      list.replaceChildren();
      list.scrollTop=0;
      if (!hits.length) node(list,'li','По этим условиям ничего не найдено.');
      shown=0;
      append();
      message.textContent=(demo?'Пример · ':'')+'Распознано просмотров — '+rows.length+
        '   ·   Найдено — '+hits.length+'   ·   Каналов в выборке — '+new Set(hits.map(r=>r.channel).filter(Boolean)).size;
      $('ya-reset').disabled=!(channel||term.value||selected);
    }
    function changed() {
      run.disabled=!input.value.trim();
      clear.hidden=!input.value;
      $('ya-demo').hidden=!!input.value;
      message.textContent='';
    }
    function wipe() {
      rows=[]; hits=[]; channel=''; shown=0; demo=false;
      input.value=term.value=count.textContent='';
      day.replaceChildren();
      top.replaceChildren();
      list.replaceChildren();
      report.hidden=true;
      entry.hidden=false;
      changed();
    }
    function show(value) {
      panel.hidden=!value;
      toggle.setAttribute('aria-expanded',String(value));
      menu.open=false;
      toggle.title=value?'Закрыть и очистить разбор':'Разобрать выбранные записи';
      if (!value) wipe();
      if (location.hash==='#browser'||location.hash==='#youtube')
        history.replaceState(null,'',location.pathname+(value?'#youtube':'#browser'));
      if (value) {
        panel.scrollIntoView({block:'nearest'});
        if (matchMedia('(pointer:fine)').matches) input.focus({preventScroll:true});
      } else toggle.focus({preventScroll:true});
    }
    function analyze(isDemo=false) {
      try { rows=parse(isDemo?example:input.value); }
      catch (e) { message.textContent=e.message; return; }
      if (!rows.length) {
        message.textContent='Просмотры не найдены. Скопируйте записи со строками «Просмотрено видео» или «Watched».';
        return;
      }
      demo=isDemo;
      input.value='';
      entry.hidden=true;
      report.hidden=false;
      day.replaceChildren(new Option('Все даты',''));
      for(const value of new Set(rows.map(r=>r.day).filter(Boolean))) day.add(new Option(value,value));
      day.disabled=day.length<2;
      draw();
      term.focus({preventScroll:true});
      panel.scrollIntoView({block:'nearest'});
    }
    menu.addEventListener('focusout',e=>{
      if(!menu.contains(e.relatedTarget)) setTimeout(()=>{if(!menu.contains(document.activeElement)) menu.open=false;},0);
    });
    menu.onkeydown=e=>{if(e.key==='Escape'){ menu.open=false; menu.querySelector('summary').focus(); }};
    menu.onclick=e=>{if(e.target.closest('a')) menu.open=false;};
    toggle.onclick=()=>show(panel.hidden);
    $('ya-close').onclick=()=>show(false);
    clear.onclick=$('ya-again').onclick=()=>{wipe();input.focus();};
    input.oninput=changed;
    input.onkeydown=e=>{ if ((e.ctrlKey||e.metaKey)&&e.key==='Enter'&&!e.isComposing) run.click(); };
    input.ondragover=e=>e.preventDefault();
    input.ondrop=e=>{
      e.preventDefault();
      const text=e.dataTransfer.getData('text/plain');
      if (!text) return;
      input.value=text;
      changed();
    };
    run.onclick=()=>analyze();
    $('ya-demo').onclick=()=>analyze(true);
    term.oninput=day.onchange=()=>{channel='';draw();};
    $('ya-reset').onclick=()=>{term.value=day.value=channel='';draw();};
    more.onclick=append;
    if(open) show(true);
  }
  return {card,layout,mount};
})();
