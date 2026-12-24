'use strict';
const daily94 = (() => {
  modes.today = ['Главная', 'Главная'];
  modes.layout = ['Снимок в код', 'Снимок в код'];
  paths.today = 'M3 10l9-7 9 7v11h-6v-7H9v7H3z';
  paths.layout = 'M8 4H4v5m12-5h4v5M4 15v5h4m8 0h4v-5M9 9l-3 3 3 3m6-6 3 3-3 3';
  const roles = { assistant: 'Помощник', plan: 'Планировщик', review: 'Редактор' };
  const shortcuts = [
    ['brain', 'brain', 'ИИ-центр', 'Чат и навыки'],
    ['browser', 'browser', 'Браузер', 'Открыть сайт'],
    ['mosaic', 'mosaic', 'Мозаика', 'Вкладки и ИИ'],
    ['telegram', 'profiles', 'Telegram', 'Личное окно'],
    ['google', 'box', 'Google', 'Фото и YouTube'],
    ['layout', 'layout', 'Снимок в код', 'Макет HTML и CSS'],
    ['academy', 'academy', 'Академия', 'Тренажёр кода'],
    ['library', 'library', 'Файлы', 'Документы и поиск'],
  ];
  const samples = [
    ['План дня', 'Составь план на день. Расставь приоритеты и оставь перерывы. Вот мои дела — '],
    ['Написать письмо', 'Напиши короткое деловое письмо. Кому, по какому поводу и что попросить — '],
    ['Сократить текст', 'Выдели главную мысль и три ключевых пункта из этого текста. '],
    ['Сравнить варианты', 'Сравни варианты по цене, удобству и ограничениям. Что выбрать, если '],
  ];
  const get = (id) => $('d94-' + id);
  const button = (id, label, glyph = '', cls = 'small') =>
    `<button type="button" class="${cls}" id="d94-${id}">${glyph ? icon(glyph) : ''}${esc(label)}</button>`;
  let cleanup = () => {},
    last = '',
    draft = '',
    team = false;
  const draftKey = 'mango.daily.draft';
  let saveDraft = false;
  try {
    const saved = JSON.parse(localStorage.getItem(draftKey));
    if (typeof saved?.text === 'string') {
      draft = saved.text.slice(0, 12000);
      team = saved.team === true;
      saveDraft = true;
    }
  } catch {}
  const leave = () => {
    cleanup();
    cleanup = () => {};
  };
  async function ask(role, question, text = '', signal) {
    const response = await fetch('api/daily/ask', {
      method: 'POST',
      headers: { 'X-Mango': '1', 'Content-Type': 'application/json' },
      body: JSON.stringify({ role, question, text }),
      signal,
    });
    let data;
    try {
      data = await response.json();
    } catch {
      throw Error('Связь прервалась. Текст остался на странице.');
    }
    if (!response.ok) throw Error(typeof data.detail === 'string' ? data.detail : 'Не удалось получить ответ.');
    return data.answer;
  }
  async function pair(question, text, signal, progress, first = 'plan') {
    const values = {};
    const show = () =>
      [first, 'review'].map((k) => roles[k] + '\n' + (values[k] || 'Готовит ответ…')).join('\n\n');
    progress(show());
    await Promise.all(
      [first, 'review'].map(async (role) => {
        try {
          values[role] = await ask(role, question, text, signal);
        } catch (e) {
          values[role] = signal?.aborted ? 'Остановлено' : e.message;
        }
        if (!signal?.aborted) progress(show());
      }),
    );
    return show();
  }
  function today() {
    const date = new Intl.DateTimeFormat('ru', { weekday: 'long', day: 'numeric', month: 'long' }).format(
      new Date(),
    );
    main.innerHTML = `<section class="daily94" id="d94-home">
     <div class="d94-top"><span>${esc(date)}</span>${button('check', 'Проверяю связь', 'monitor', 'ghost small')}</div>
     <h1>Чем помочь сегодня?</h1>
     <form id="compose" class="d94-box">
       <textarea id="d94-task" placeholder="Задайте вопрос, вставьте текст или опишите задачу…" aria-label="Задача для ИИ" rows="3" maxlength="12000" required></textarea>
       <div class="d94-row"><label class="d94-pick">${icon('ai')}<select id="d94-agent" aria-label="Исполнитель">
        <option value="one">Помощник</option><option value="pair">Помощник и редактор</option></select></label>
        <span class="grow"></span>${button('shelfAsk','По полке','shelf','ghost small')}${button('search', 'Веб-поиск', 'search', 'ghost small')}
        <button id="d94-ask" class="primary">Спросить ${icon('right')}</button>${button('stop', 'Стоп')}</div>
     </form>
     <div class="d94-row d94-ideas">${samples.map(([label], i) => button('p' + i, label)).join('')}</div>
     <div class="d94-row"><label class="d94-keep"><input type="checkbox" id="d94-keep"> Сохранять черновик на этом устройстве</label></div>
     <section id="d94-result" class="d94-result" hidden><div class="d94-row"><strong>${icon('ai')} Ответ ИИ</strong><span class="grow"></span>${button('revise', 'Уточнить', 'ai')}${button('copy', 'Копировать', 'box')}${button('clear', 'Очистить', 'trash')}</div><div id="d94-output" role="status"></div></section>
     <div class="d94-row d94-heading"><h2>Быстрый доступ</h2><span class="grow"></span>${btn('mode','Моя полка','shelf','small','shelf')}${btn('mode', 'Все инструменты', 'next', 'ghost small', 'plugins')}</div>
     <div class="d94-links">${shortcuts.map(([key, glyph, title, subtitle]) => `<button id="d94-${key}"><span>${icon(glyph)}</span><div><b>${title}</b><small>${subtitle}</small></div></button>`).join('')}</div>
     <div class="d94-row d94-heading"><h2>Продолжить работу</h2><span class="grow"></span>${btn('mode', 'История', 'history', 'ghost small', 'history')}</div>
     <div id="recent">${state.jobs.length ? jobs(state.jobs.slice(0, 4)) : '<p>Здесь появятся недавние задачи и вкладки браузера.</p>'}</div>
     <form id="d94-desktop" class="d94-box" hidden><h2>Личные окна на этом компьютере</h2>
      <p>Выберите профиль или задайте новое имя латиницей. Вход и расширения остаются на устройстве. Для установки расширения Mango откройте «Расширения», включите режим разработчика и загрузите распакованную папку shortcuts94 из архива.</p>
      <div class="d94-row"><label>Профиль<input required list="d94-profiles" maxlength="30" pattern="[a-z][a-z0-9_\\-]{0,29}" value="personal" id="d94-profile"></label><datalist id="d94-profiles"></datalist>
      <label>Открыть<select id="d94-site"><option value="home">Mango</option><option value="youtube">YouTube</option><option value="photos">Google Фото</option><option value="telegram">Telegram</option><option value="extensions">Расширения</option></select></label>
      <button class="primary">Открыть Chromium</button></div></form>
     <details id="d94-tools"><summary>Состояние системы и личные профили</summary><p id="d94-status" role="status">Подключение…</p>
     <p>Вопросы с главной страницы обрабатывает Qwen на сервере Mango. Ответ остаётся в памяти вкладки. Если включить сохранение, черновик будет доступен в этом браузере до отключения опции или очистки данных. Не вводите ключи и пароли.</p>
     <p>В «Мозаике» можно сохранить набор публичных вкладок и включить восстановление. Для личных сайтов используйте отдельный профиль Chromium на своём компьютере. Инструкция находится в файле DAILY94_RU.md архива Mango.</p>
     ${linkBtn('https://www.youtube.com/feed/history', 'История YouTube на устройстве')} ${linkBtn('https://photos.google.com/', 'Google Фото на устройстве')}</details></section>`;
    const view = get('home'),
      q = get('task'),
      send = get('ask'),
      stop = get('stop'),
      agent = get('agent'),
      out = get('output'),
      result = get('result'),
      status = get('status'),
      check = get('check');
    let controller,
      clock,
      failures = 0,
      probing = false;
    const keep = get('keep');
    keep.checked = saveDraft;
    const persist = () => {
      try {
        if (saveDraft) localStorage.setItem(draftKey, JSON.stringify({ text: draft, team }));
        else localStorage.removeItem(draftKey);
      } catch {
        notify('Проверьте доступ к локальному хранилищу. Не удалось обновить черновик.');
      }
    };
    const remember = () => {
      draft = q.value;
      team = agent.value === 'pair';
      if (saveDraft) persist();
    };
    keep.onchange = () => {
      saveDraft = keep.checked;
      persist();
    };
    get('revise').onclick = () => {
      if (controller || !last) return;
      q.value = ('Уточни ответ с учётом следующего пожелания — \n\nПредыдущий ответ\n' + last).slice(0, 12000);
      q.focus();
      q.setSelectionRange(q.value.indexOf('\n'), q.value.indexOf('\n'));
      remember();
    };
    q.value = draft;
    agent.value = team ? 'pair' : 'one';
    q.oninput = agent.onchange = remember;
    result.hidden = !last;
    out.textContent = last;
    stop.hidden = true;
    for (const [key] of shortcuts)
      get(key).onclick = () => {
        if (key === 'brain') return go('brain', { draft: q.value });
        if (key === 'mosaic') return go('browser', { mosaic: true });
        if (key === 'telegram')
          return go('browser').then(() => {
            if (mode === 'browser') personal93.open();
          });
        if (key === 'google') return go('integrations', { connect: 'google', archive: true });
        return go(key);
      };
    samples.forEach(
      ([, value], i) =>
        (get('p' + i).onclick = () => {
          q.value = (value + q.value).slice(0, 12000);
          remember();
          q.focus();
          q.setSelectionRange(q.value.length, q.value.length);
        }),
    );
    get('shelfAsk').onclick = () => {
      if(q.value.trim().length>500)return notify('Сократите вопрос по полке до 500 символов.');
      go('shelf',{question:q.value.trim(),openAsk:true});
    };
    get('search').onclick = () => {
      if (q.value.trim().length > 600) return notify('Сократите запрос для веб-поиска до 600 символов.');
      go('search', { q: q.value.trim() });
    };
    get('copy').onclick = () => copy(out.textContent).catch((e) => notify(e.message));
    get('clear').onclick = () => {
      controller?.abort();
      controller = null;
      last = draft = q.value = out.textContent = '';
      result.hidden = stop.hidden = true;
      send.hidden = false;
      remember();
      q.focus();
    };
    stop.onclick = () => controller?.abort();
    q.onkeydown = (e) => {
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        q.form.requestSubmit();
      }
    };
    q.form.onsubmit = async (e) => {
      e.preventDefault();
      if (controller || !q.value.trim()) return;
      const current = (controller = new AbortController());
      const prompt = q.value.trim(),
        question = prompt.length <= 450 ? prompt : prompt.slice(0, 450),
        text = prompt.slice(450);
      remember();
      last = '';
      send.hidden = true;
      stop.hidden = false;
      result.hidden = false;
      out.textContent = 'Готовлю ответ…';
      try {
        const output = team
          ? await pair(question, text, current.signal, (v) => (out.textContent = v), 'assistant')
          : await ask('assistant', question, text, current.signal);
        if (controller === current && !current.signal.aborted) out.textContent = last = output;
      } catch (e) {
        if (controller === current) out.textContent = e.name === 'AbortError' ? 'Остановлено' : e.message;
      } finally {
        if (controller === current) {
          if (current.signal.aborted) out.textContent = 'Остановлено';
          controller = null;
          send.hidden = false;
          stop.hidden = true;
        }
      }
    };
    get('desktop').onsubmit = async (e) => {
      e.preventDefault();
      const button = e.target.querySelector('button');
      button.disabled = true;
      try {
        await api('daily/desktop', { name: get('profile').value, site: get('site').value });
        notify('Команда отправлена в Chromium');
        health();
      } catch (e) {
        notify(e.message);
      } finally {
        button.disabled = false;
      }
    };
    async function health() {
      if (probing || !view.isConnected) return;
      clearTimeout(clock);
      probing = true;
      try {
        const r = await fetch('api/daily/status', {
          headers: { 'X-Mango': '1' },
          cache: 'no-store',
          signal: AbortSignal.timeout(5700),
        });
        if (!r.ok) throw Error();
        const s = await r.json();
        if (!view.isConnected || !s.boot) throw Error();
        get('desktop').hidden = !s.desktop;
        if (s.desktop) get('profiles').replaceChildren(...s.profiles.map((name) => new Option(name, name)));
        const ok = s.database && s.model && s.ocr && s.space > 100 && !s.backup?.error && !s.backup?.restored;
        check.classList.toggle('warn', !ok);
        check.innerHTML = '<i></i>' + (ok ? 'Mango на связи' : 'Проверить систему');
        status.textContent = [
          s.database ? 'База доступна' : 'Ошибка базы',
          ...(s.backup?.saved ? ['Последняя копия базы на диске Cloud — ' +
            new Date(s.backup.saved * 1000).toLocaleString('ru-RU')] : []),
          ...(s.backup?.error ? ['Не удалось создать резервную копию. Проверьте свободное место.'] : []),
          ...(s.backup?.restored ? ['База восстановлена из резервной копии. Проверьте последние изменения.'] : []),
          s.model ? 'Qwen доступна' : 'Нет модели Qwen',
          s.ocr ? 'OCR доступен' : 'Нет Tesseract',
          s.tabs + ' вкладок',
          s.processes + ' задач',
          s.agents + ' ответов в работе',
          s.ram + ' МБ памяти API',
          s.space + ' МБ свободно на диске',
          s.parallel ? 'Доступны два исполнителя' : 'Экономия памяти, задачи по очереди',
        ].join(' · ');
        if (failures) {
          notify('Связь восстановлена');
          sync().catch(() => {});
        }
        failures = 0;
      } catch {
        failures++;
        check.classList.add('warn');
        check.innerHTML = '<i></i>Нет связи · повторить';
        status.textContent = 'Проверяю подключение автоматически. Черновик сохранён в памяти вкладки.';
      } finally {
        probing = false;
        if (view.isConnected)
          clock = setTimeout(health, failures ? Math.min(30000, 1500 * 2 ** failures) : 30000);
      }
    }
    check.onclick = () => {
      if (failures) return health();
      get('tools').open = true;
      get('tools').scrollIntoView({ block: 'nearest' });
      health();
    };
    window.addEventListener('online', health);
    health();
    cleanup = () => {
      controller?.abort();
      controller = null;
      clearTimeout(clock);
      window.removeEventListener('online', health);
    };
  }

  async function compress(file) {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 16 * 1024 * 1024)
      throw Error('Выберите PNG, JPEG или WebP до 16 МБ.');
    const pic = await createImageBitmap(file);
    try {
      const c = document.createElement('canvas'),
        ctx = c.getContext('2d');
      for (let side = 1800; side >= 500; side = Math.floor(side * 0.78)) {
        const k = Math.min(1, side / Math.max(pic.width, pic.height));
        c.width = Math.round(pic.width * k);
        c.height = Math.round(pic.height * k);
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(pic, 0, 0, c.width, c.height);
        const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.91));
        if (blob?.size < 490000) return new File([blob], 'layout.jpg', { type: 'image/jpeg' });
      }
      throw Error('Не удалось уменьшить снимок.');
    } finally {
      pic.close();
    }
  }
  function interact(frame,event){
    const b=event.target.closest('button');
    if(!b||!frame.contains(b))return;
    if(b.dataset.action==='theme'){
      frame.style.filter=frame.style.filter?'':'invert(1) hue-rotate(180deg)';
      b.setAttribute('aria-pressed',String(!!frame.style.filter));
    }
    if(b.dataset.action==='toggle'){
      const target=frame.children[Number(b.dataset.target)-1];
      if(target&&target!==b){
        target.hidden=!target.hidden;
        b.setAttribute('aria-expanded',String(!target.hidden));
      }
    }
  }
  function render(data) {
    // Generate a fixed vocabulary of elements and properties; OCR output is plain text.
    const frame = document.createElement('div');
    frame.className = 'mock';
    frame.style.cssText = `max-width:${data.width}px;aspect-ratio:${data.width}/${data.height};background:${data.bg};position:relative;overflow:hidden;container-type:inline-size;margin:auto;`;
    const pc = (v, dim) => ((100 * v) / dim).toFixed(3) + '%';
    [...data.boxes, ...data.lines].forEach((item, i) => {
      const text = item.text !== undefined;
      const el = document.createElement(!text ? 'div' : item.button ? 'button' : 'span');
      let styles = `position:absolute;left:${pc(item.x, data.width)};top:${pc(item.y, data.height)};`;
      if (text) {
        styles += `color:${item.ink};font:${item.h > data.width * 0.035 ? 600 : 400} ${((Math.max(1, item.h) * 112) / data.width).toFixed(3)}cqw/1 Arial,sans-serif;white-space:pre;padding:0;border:0;background:none;min-height:0;transform:translateY(-10%);`;
        el.textContent = item.text;
        if (item.button) {
          el.type='button';
          if(item.action==='theme')el.dataset.action='theme';
          if(item.action==='toggle' && item.target && item.target!==i+1){
            el.dataset.action='toggle';
            el.dataset.target=String(Number(item.target));
          }
        }
      } else
        styles += `width:${pc(item.w, data.width)};height:${pc(item.h, data.height)};background:${item.bg};border-radius:${Math.min(0.9, (item.h * 16) / data.width)}cqw;`;
      el.style.cssText = styles;
      frame.append(el);
    });
    return frame;
  }
  function layout(config) {
    main.innerHTML = `<section class="daily94" id="d94-layout">
      <div class="d94-row"><h1>Снимок в код</h1><div class="grow"></div>${button('homebtn', 'На главную', 'today')}</div>
      <p>Соберите черновик интерфейса из текста и цветных блоков. Проверьте подписи, расположение и скачайте HTML со стилями.</p>
      <div id="d94-workspace" class="d94-row">
        <label>Сохранённые макеты<select id="d94-projects"></select></label>
        <button id="d94-open">Открыть</button><button id="d94-blank">Чистый холст</button>
      </div>
      <form id="d94-upload" class="d94-box"><label for="d94-file">Выберите снимок, перетащите его сюда или вставьте из буфера</label>
      <input type="file" id="d94-file" accept="image/png,image/jpeg,image/webp">
      <div class="d94-row"><small id="d94-name">PNG, JPEG или WebP · до 16 МБ</small><span class="grow"></span>${button('shelf','На полку','shelf')}<button id="d94-build"  class="primary" disabled>${icon('layout')} Собрать макет</button></div></form>
      <p id="d94-info" role="status">Снимок отправится на ваш сервер Mango только после нажатия кнопки. Скройте личные данные. Файлы не сохраняются в библиотеке.</p>
      <div class="d94-preview"><section id="d94-source" hidden><h2>Оригинал</h2><img id="d94-snap" alt="Исходный снимок"></section>
       <section id="d94-after" hidden><h2>Макет</h2><div id="d94-frame"></div></section></div>
      <section id="d94-edit" hidden>
      <div class="d94-row d94-heading"><h2>Слои</h2><span class="grow"></span>${button('add', 'Добавить текст', 'plus')}${button('remove', 'Удалить', 'trash')}</div>
      <div class="d94-row d94-fields">
      <label>Элемент<select id="d94-layer"></select></label><label>Цвет<input type="color" id="d94-color"></label>
      <label>X<input type="number" min="0" id="d94-x"></label><label>Y<input type="number" min="0" id="d94-y"></label>
      <label>Высота<input type="number" min="1" id="d94-h"></label>
      <label id="d94-toggle"><input id="d94-button" type="checkbox"> Кнопка</label></div>
      <input id="d94-text" aria-label="Текст слоя" maxlength="500">
      <div class="d94-row d94-actions">
        <label id="d94-event">При нажатии<select id="d94-action">
          <option value="">Без действия</option><option value="theme">Сменить тему</option><option value="toggle">Скрыть или показать слой</option></select></label>
        <label id="d94-target-wrap">Целевой слой<select id="d94-target"></select></label>
        <button id="d94-preview" aria-pressed="false">Проверить кнопки</button>
      </div>
      <div class="d94-row d94-actions">
        <label>Имя проекта<input id="d94-title" maxlength="60" placeholder="Мой макет"></label>
        <button id="d94-store">Сохранить проект</button>
      </div>
      <div class="d94-row d94-heading"><h2>HTML + CSS</h2><span class="grow"></span>${button('copy', 'Копировать', 'box')}${button('save', 'Скачать HTML', 'save', 'primary small')}</div>
      <textarea rows="7" id="d94-code" aria-label="Сгенерированный HTML" spellcheck="false" readonly></textarea>
      <small>Проверьте текст перед сохранением. HTML использует только выбранные действия. Скрипты сайта не копируются. Проект включает подписи и координаты слоёв без исходного снимка.</small></section></section>`;
    let file,
      url,
      data,
      rev = 0;
    const form = get('upload'),
      msg = get('info'),
      build = get('build'),
      source = get('source'),
      after = get('after'),
      edit = get('edit'),
      code = get('code'),
      layer = get('layer');
    const items = () => [data, ...data.boxes, ...data.lines];
    const current = () => items()[Number(layer.value)];
    let preview=false;
    function listProjects(){
      try{
        const saved=control102.projects();
        get('projects').replaceChildren(...(saved.length?saved.map((x,i)=>new Option(x.name,i)):[new Option('Пока нет проектов','')]));
        get('open').disabled=!saved.length;
      }catch{get('open').disabled=true}
    }
    listProjects();
    function showProject(obj){
      rev++;
      if(url) URL.revokeObjectURL(url);
      file=null;
      form.reset();
      build.disabled=source.hidden=true;
      get('name').textContent='PNG, JPEG или WebP · до 16 МБ';
      edit.hidden=after.hidden=false;
      get('title').value=obj.name||'';
      preview=false;
      data=obj;
      refresh(0);
      msg.textContent='Выберите слой или добавьте текст. Включите «Кнопка», чтобы назначить действие.';
    }
    get('open').onclick=()=>showProject(control102.projects()[get('projects').value]);
    get('blank').onclick=()=>showProject({width:800,height:480,bg:'#edf0fe',lines:[],boxes:[]});
    get('store').onclick=()=>{
      const name=get('title').value.trim();
      if(!name){get('title').focus();return notify('Введите название макета.')}
      try{
        if(!control102.save(name,data))return;
        listProjects();
        get('projects').value=String(control102.projects().findIndex(p=>p.name===name));
        notify('Макет сохранён на этом устройстве');
      }catch(e){notify(e.message)}
    };
    get('preview').onclick=()=>{preview=!preview;paint();get('frame').scrollIntoView({block:'nearest'})};
    get('action').onchange=()=>{
      const t=current();
      t.action=get('action').value;
      t.target=0;
      pick();
      paint();
    };
    get('target').onchange=()=>{current().target=Number(get('target').value);paint()};
    function paint() {
      const frame = render(data);
      get('preview').textContent=preview?'К редактированию':'Проверить кнопки';
      get('preview').setAttribute('aria-pressed',String(preview));
      const script=frame.querySelector('[data-action]')
        ? '<script>const frame=document.querySelector(".mock");frame.addEventListener("click",e=>('+interact.toString()+')(frame,e));</script>':'';

      code.value =
        '<!doctype html>\n<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Макет Mango</title><style>body{margin:0}</style></head>\n<body>\n' +
        frame.outerHTML.replace(/><(span|button|div) /g, '>\n<$1 ') +
        script+'\n</body></html>';
      frame.onclick = (e) => {
        if(preview)return interact(frame,e);
        layer.value = String([...frame.children].indexOf(e.target) + 1);
        pick();
      };
      get('frame').replaceChildren(frame);
    }
    function pick() {
      const item = current(),
        isText = item.text !== undefined;
      get('remove').disabled = item === data;
      get('color').value = item.ink || item.bg;
      get('text').hidden = get('toggle').hidden = !isText;
      get('button').checked = !!item.button;
      get('event').hidden=!item.button;
      get('action').value=item.action||'';
      get('target-wrap').hidden=!item.button||item.action!=='toggle';
      get('target').replaceChildren(new Option('Выберите слой','0'),
        ...[...layer.options].filter(o=>+o.value && o.value!==layer.value).map(o=>new Option(o.text,o.value)));
      get('target').value=String(item.target||0);
      get('text').value = item.text || '';
      for (const v of ['x', 'y', 'h']) {
        get(v).disabled = item === data;
        get(v).value = item[v] ?? '';
      }
    }
    function refresh(i) {
      layer.replaceChildren(
        ...items().map(
          (item, id) =>
            new Option(
              id === 0 ? 'Фон' : item.text === undefined ? 'Блок ' + id : item.text.slice(0, 38) || 'Без текста',
              String(id),
            ),
        ),
      );
      layer.value = String(i);
      pick();
      paint();
    }
    layer.onchange = pick;
    get('add').onclick = () => {
      if(data.lines.length>=260)return notify('Лимит — 260 текстовых слоёв.');
      data.lines.push({
        x: 20,
        y: 20,
        h: Math.max(10, Math.round(data.width / 35)),
        text: 'Новый текст',
        ink: '#333333',
      });
      refresh(items().length - 1);
      get('text').select();
    };
    get('remove').onclick = () => {
      const item = current();
      if (item === data) return;
      const a = item.text === undefined ? data.boxes : data.lines;
      const removed=items().indexOf(item);
      for(const line of data.lines){
        if(line.target===removed)line.target=0;
        else if(line.target>removed)line.target--;
      }
      a.splice(a.indexOf(item), 1);
      refresh(0);
    };
    for (const v of ['color', 'text', 'x', 'y', 'h', 'button'])
      get(v).oninput = (e) => {
        const item = current(),
          value = e.target.value;
        if (v === 'color') item[item.ink ? 'ink' : 'bg'] = value;
        else if (v === 'text') {
          item.text = value;
          layer.selectedOptions[0].text = value.slice(0, 38) || 'Без текста';
        } else if (v === 'button') {item.button = e.target.checked;pick();}
        else item[v] = Math.max(v === 'h' ? 1 : 0, Math.min(Number(value), v === 'x' ? data.width : data.height));
        paint();
      };
    get('copy').onclick = () => copy(code.value).catch((e) => notify(e.message));
    get('save').onclick = () => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([code.value], { type: 'text/html;charset=utf-8' }));
      a.download = 'Mango-layout.html';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    };
    get('homebtn').onclick = () => go('today');
    get('shelf').onclick=()=>file?go('shelf',{file}):go('shelf');
    function choose(f) {
      if (!f) return;
      rev++;
      file = null;
      build.disabled = true;
      edit.hidden = after.hidden = source.hidden = true;
      if (url) URL.revokeObjectURL(url);
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(f.type) || f.size > 16 * 1024 * 1024) {
        msg.textContent = 'Выберите PNG, JPEG или WebP до 16 МБ.';
        return;
      }
      file = f;
      get('name').textContent = f.name;
      get('snap').src = url = URL.createObjectURL(file);
      source.hidden = false;
      build.disabled = false;
      msg.textContent =
        'Проверьте, что на снимке нет личных данных. Обработка на сервере Mango без сторонних сервисов.';
    }
    get('file').onchange = (e) => choose(e.target.files[0]);
    form.ondragover = (e) => e.preventDefault();
    form.ondrop = (e) => {
      e.preventDefault();
      choose(e.dataTransfer.files[0]);
    };
    const paste = (e) => {
      if (e.clipboardData.files.length) {
        e.preventDefault();
        choose(e.clipboardData.files[0]);
      }
    };
    document.addEventListener('paste', paste);
    if (config.file) choose(config.file);
    cleanup = () => {
      rev++;
      if (url) URL.revokeObjectURL(url);
      document.removeEventListener('paste', paste);
    };
    form.onsubmit = async (e) => {
      e.preventDefault();
      if (!file || build.disabled) return;
      const id = ++rev;
      build.disabled = true;
      msg.textContent = 'Распознаю надписи и цветные блоки…';
      try {
        const image = await compress(file);
        if (id !== rev) return;
        const r = await binary('plugins/daily/layout', image);
        if (id !== rev) return;
        data = r;
        preview=false;
        get('title').value='';
        edit.hidden = after.hidden = false;
        refresh(data.lines.length ? data.boxes.length + 1 : 0);
        msg.textContent = `${r.width} × ${r.height} · Строки — ${r.lines.length}, блоки — ${r.boxes.length}. ${r.warning || 'Нажмите на элемент макета, чтобы его изменить.'}`;
      } catch (err) {
        if (id === rev) msg.textContent = err.message;
      } finally {
        if (id === rev) build.disabled = false;
      }
    };
  }
  return { mount: (key, c) => (key === 'today' ? today() : layout(c)), leave, pair, ask };
})();
