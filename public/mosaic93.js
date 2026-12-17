'use strict';
// The board contains only public browser jobs. Private viewers are intentionally separate.
const mosaic93 = (() => {
  paths.mosaic = 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z';
  paths.expand = 'M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6';
  paths.pause = 'M8 5v14M16 5v14';
  paths.play = 'M6 4l13 8-13 8z';
  paths.dots = 'M5 12h.5m6.5 0h.5m6.5 0h.5';
  const key = 'mango.mosaic.1';
  const layouts = {
    desktop: 'Компьютер · 1180×740',
    laptop: 'Ноутбук · 1440×900',
    tablet: 'Планшет · 820×1080',
    phone: 'Телефон · 390×780',
  };
  const colors = ['#316ae8', '#128466', '#7553d9', '#d16428', '#b94580', '#667085', '#0084a1'];
  const presets = [
    ['personal', 'Личный'],
    ['work', 'Работа'],
    ['study', 'Исследования'],
    ['social', 'Соцсети'],
    ['shopping', 'Покупки'],
    ['', 'Временный'],
  ];
  const pref = {
    cols: 2,
    groups: presets.map(([id, name], i) => ({ id, name, color: colors[i], ai: id !== 'personal' })),
    rules: [],
    spaces: [],
    resume: '',
    resumeLatest: false,
    auto: true,
    latest: null,
    skills: [],
  };
  const gid = (id) => typeof id === 'string' && /^[a-z0-9_-]{0,32}$/.test(id);
  const group = (id) => pref.groups.find((g) => g.id === id);
  const validURL = (input) => {
    const url = browser93.address(input);
    if (!url) throw Error('Укажите адрес сайта.');
    if (browser93.personal(url)) throw Error('Для этого сервиса используйте личное окно или браузер устройства.');
    return url;
  };
  try {
    const p = JSON.parse(localStorage.getItem(key)) || {};
    pref.auto = p.auto !== false;
    if(pref.auto && Array.isArray(p.latest?.pages) && p.latest.pages.length<=25 &&
       p.latest.pages.every(x=>x.container && x.container!=='personal') && [2,3,4,5].includes(p.latest.cols))
      pref.latest=p.latest;
    if ([2, 3, 4, 5].includes(p.cols)) pref.cols = p.cols;
    for (const g of (p.groups || []).slice(0, 16)) {
      if (!gid(g.id) || typeof g.name !== 'string' || !colors.includes(g.color) || !g.name.trim()) continue;
      const item = { id: g.id, name: g.name.slice(0, 25), color: g.color, ai: g.ai === true };
      if (group(g.id)) Object.assign(group(g.id), item);
      else pref.groups.push(item);
    }
    pref.skills = (p.skills || [])
      .filter((r) => typeof r.name === 'string' && typeof r.text === 'string' && r.text.length <= 260)
      .slice(0, 30);
    pref.rules = (p.rules || []).filter((r) => group(r.id) && typeof r.host === 'string').slice(0, 100);
    pref.resume = typeof p.resume === 'string' ? p.resume : '';
    pref.resumeLatest = !!(pref.auto && !pref.resume && p.resumeLatest === true);
    pref.spaces = (p.spaces || [])
      .filter((s) => typeof s.name === 'string' && Array.isArray(s.pages) && [2, 3, 4, 5].includes(s.cols))
      .slice(0, 16);
  } catch {}
  function save() {
    try {
      localStorage.setItem(key, JSON.stringify(pref));
      return true;
    } catch {
      notify('Не удалось сохранить настройки на устройстве. Проверьте доступ к хранилищу.');
      return false;
    }
  }
  const rule = (url) => pref.rules.find((r) => r.host === new URL(url).hostname);
  function defaults(url) {
    const r = rule(url);
    return r ? { container: r.id } : {};
  }
  function telegram(id) {
    const g = group(id);
    if (!g?.id) throw Error('Выберите постоянный контейнер для Telegram.');
    personal93.open(g.id, g.id === 'personal' ? '' : g.name);
  }
  const telegramFor = (url) => telegram(rule(url)?.id || 'personal');
  const entry = () =>
    `<button type="button" class="mx-entry" data-mx-open title="Мозаика вкладок" aria-label="Мозаика">${icon('mosaic')}<span>Мозаика</span></button>`;
  const dot = (g) => `<i class="mx-dot" aria-hidden="true" style="background:${g.color}"></i>`;
  function groupTag(j) {
    const g = group(j.config?.container);
    return g?.id ? `<span title="${esc(g.name)}">${dot(g)}</span>` : '';
  }
  function options(selected, privateOnly = false) {
    return pref.groups
      .filter((g) => !privateOnly || g.id)
      .map((g) => `<option value="${g.id}" ${g.id === selected ? 'selected' : ''}>${esc(g.name)}</option>`)
      .join('');
  }
  function button(op, title, ico = '', kind = 'small', label = title) {
    return `<button type="button" data-mx="${op}" class="${kind}" aria-label="${esc(title)}" title="${esc(title)}">${ico ? icon(ico) : ''}${esc(label)}</button>`;
  }
  const ib = (op, title, ico) => button(op, title, ico, 'mx-ib', '');
  const select = (id, title, body) =>
    `<select id="mx-${id}" aria-label="${title}" title="${title}">${body}</select>`;
  const get = (id) => $('mx-' + id);
  const wait = (n) => new Promise((r) => setTimeout(r, n));
  let board = null;
  const memory = { order: [], active: '', watch: new Set(), range: null, name: '', page: 0 };
  function dialog(title, body) {
    const el = document.createElement('dialog');
    el.className = 'mx-dialog';
    el.setAttribute('aria-label', title);
    el.innerHTML = `<div class="mx-row"><h2>${esc(title)}</h2>${ib('dismiss', 'Закрыть', 'close')}</div>${body}<div class="mx-feedback" role="status"></div>`;
    document.body.append(el);
    el.onclose = () => el.remove();
    el.querySelector('[data-mx=dismiss]').onclick = () => el.close();
    el.showModal();
    return el;
  }
  const feedback = (d, text) => (d.querySelector('.mx-feedback').textContent = text);
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-mx-open]')) go('browser', { mosaic: true }).catch((err) => notify(err.message));
  });
  document.addEventListener('contextmenu', (e) => {
    const el = e.target.closest('[data-mx-tab]');
    if (!el) return;
    e.preventDefault();
    const id = el.dataset.mxTab;
    const j = current?.id === id ? current : state.jobs.find((v) => v.id === id);
    if (!j) return;
    const d = dialog(
      'Вкладка',
      `<p>${esc(j.screen?.title || j.title)}</p><form><label>Открыть копию в контейнере${select('copy', 'Контейнер', options(j.config?.container || ''))}</label><button class="primary">Открыть копию</button></form><div class="mx-row">${entry()}${button('settings', 'Контейнеры', 'profiles')}</div>`,
    );
    d.querySelector('[data-mx-open]').onclick = () => d.close();
    d.querySelector('[data-mx=settings]').onclick = () => {
      d.close();
      settings();
    };
    d.querySelector('form').onsubmit = async (ev) => {
      ev.preventDefault();
      try {
        const url = validURL(j.screen?.url || (await api('jobs/' + id)).screen?.url || '');
        const container = get('copy').value;
        d.close();
        await submit({ mode: 'browser', urls: [url], container, ai: false });
      } catch (err) {
        if (d.open) feedback(d, err.message);
        else notify(err.message);
      }
    };
  });
  function settings(id = 'personal') {
    const g = group(id) || group('personal');
    const d = dialog(
      'Контейнеры',
      `
    <div class="mx-row">${select('edit', 'Контейнер', options(g.id))}${button('create', 'Создать', 'plus')}</div>
    <form id="mx-groupform"><label>Название<input id="mx-name" required maxlength="25" value="${esc(g.name)}"></label>
    <div class="mx-colors">${colors.map((c) => `<label style="--mx-tint:${c}"><input type="radio" name="color" value="${c}" aria-label="Цвет ${c}" ${g.color === c ? 'checked' : ''}><i></i></label>`).join('')}</div>
    <label class="mx-check"><input id="mx-permit" type="checkbox" ${g.ai ? 'checked' : ''}> Разрешить выбор страниц для ИИ в мозаике</label>
    <label>Всегда открывать здесь по адресу сайта<input id="mx-host" placeholder="Например, example.org" maxlength="240"></label>
    <div class="mx-rules">${pref.rules
      .filter((r) => r.id === g.id)
      .map((r) => `<button type="button" data-remove="${esc(r.host)}">${esc(r.host)} ×</button>`)
      .join('')}</div>
    <button class="primary">Сохранить настройки</button></form>
    <small>Публичные страницы используют отдельное хранилище каждого контейнера до закрытия его последней вкладки. Временные вкладки изолированы друг от друга. История задач Mango общая.</small>
    <div class="mx-row">${button('clean', 'Закрыть вкладки контейнера', 'trash')}${g.id ? button('tg', 'Telegram', 'profiles') : ''}</div>
    <small>Вход в Telegram хранится в отдельном личном профиле. Для удаления откройте Telegram и выберите «Забыть профиль».</small>`,
    );
    get('edit').onchange = (e) => {
      const v = e.target.value;
      d.close();
      d.remove();
      settings(v);
    };
    const refresh = () => {
      save();
      board?.groups();
      board?.draw();
      const strip = main.querySelector('.br-tabs');
      if (strip) strip.outerHTML = browser93.tabs();
    };
    d.querySelector('[data-mx=create]').onclick = () => {
      if (pref.groups.length >= 16) return feedback(d, 'Можно создать до 16 контейнеров.');
      const item = {
        id: 'c' + crypto.randomUUID().replaceAll('-', '').slice(0, 15),
        name: 'Контейнер ' + (pref.groups.length + 1),
        color: colors[pref.groups.length % colors.length],
        ai: false,
      };
      pref.groups.push(item);
      refresh();
      d.close();
      d.remove();
      settings(item.id);
      get('name').select();
    };
    d.querySelectorAll('[data-remove]').forEach(
      (b) =>
        (b.onclick = () => {
          pref.rules = pref.rules.filter((r) => r.host !== b.dataset.remove);
          b.remove();
          refresh();
        }),
    );
    get('groupform').onsubmit = (e) => {
      e.preventDefault();
      try {
        const name = get('name').value.trim();
        if (!name || pref.groups.some((v) => v !== g && v.name === name))
          throw Error('Задайте уникальное название.');
        const address = get('host').value.trim();
        if (address) {
          const url = browser93.address(address);
          if (!url) throw Error('Проверьте адрес сайта.');
          const host = new URL(url).hostname;
          if (host === 'web.telegram.org' && !g.id) throw Error('Для Telegram нужен постоянный контейнер.');
          if (!rule(url) && pref.rules.length >= 100) throw Error('Удалите одно из 100 правил.');
          pref.rules = [{ host, id: g.id }, ...pref.rules.filter((r) => r.host !== host)];
        }
        Object.assign(g, { name, ai: get('permit').checked, color: e.target.elements.color.value });
        refresh();
        d.close();
      } catch (err) {
        feedback(d, err.message);
      }
    };
    const tg = d.querySelector('[data-mx=tg]');
    if (tg)
      tg.onclick = () => {
        d.close();
        telegram(g.id);
      };
    d.querySelector('[data-mx=clean]').onclick = async () => {
      try {
        const list = (await api('mosaic')).items.filter((t) => t.container === g.id);
        if (!list.length) return feedback(d, 'Нет открытых публичных вкладок.');
        if (
          !confirm(
            'Закрыть публичные вкладки «' +
              g.name +
              '» (' +
              list.length +
              ') и очистить их хранилище сайтов? Личный Telegram сохранится.',
          )
        )
          return;
        for (const t of list) await api('jobs/' + t.id + '/act', { op: 'finish' });
        d.close();
        if (board) await board.sync();
        else await go('browser');
      } catch (err) {
        feedback(d, err.message);
      }
    };
  }

  function mount() {
    const items = new Map(),
      selected = new Set(),
      autoPaused = new Set();
    let direct = false,
      clickTimer,
      session,
      timer,
      scan,
      busy = 0,
      saving = false,
      eco = false,
      dragged = '',
      boot = '',
      recovering = false,
      retryAfter = 0,
      failed = 0,
      cycle = 0;
    const valid = () => board === session && root.isConnected;
    main.innerHTML = `<section id="mosaic93">
      <div class="mx-row mx-head">${ib('back', 'К браузеру', 'back')}<h1>Мозаика</h1>
      <span id="mx-counter"></span><span class="mx-grow"></span>
      ${button('spaces', 'Пространства', 'save')}${button('settings', 'Контейнеры', 'profiles')}
      ${button('ai', 'ИИ-помощник', 'ai', 'primary small')}</div>
      <form id="mx-open" class="mx-row">${icon('globe')}
      <input id="mx-url" type="text" autocomplete="off" maxlength="2400" aria-label="Адрес сайта" placeholder="Адрес публичной страницы" required>
      ${select('group', 'Контейнер для новой вкладки', options('study'))}
      ${select('layout', 'Экран новой вкладки', opts(layouts, 'desktop'))}
      <button class="primary small">${icon('plus')} Открыть</button></form>
      <div class="mx-row mx-bar"><div class="mx-switch" role="group" aria-label="Размер сетки">
      ${[2, 3, 4, 5].map((n) => `<button type="button" data-grid="${n}" aria-pressed="${pref.cols === n}">${n}×${n}</button>`).join('')}</div>
      ${button('refresh', 'Обновить кадры', 'repeat', 'ghost small')}${button('direct', 'Управлять', 'browser', 'ghost small')}${button('eco', 'Экономия', 'pause', 'ghost small')}
      <span class="mx-grow"></span>${button('tg', 'Telegram', 'profiles', 'ghost small')}${ib('wide', 'На весь экран', 'expand')}</div>
      <div class="mx-row mx-line"><b id="mx-space"></b><span id="mx-note" role="status">Подключаемся…</span>
      <span class="mx-grow"></span><div id="mx-pages"></div></div>
      <div class="mx-row" id="mx-recovery" hidden><span id="mx-connection" role="status"></span>${button('retry', 'Повторить', 'repeat')}</div>
      <div id="mx-grid"></div>
      <div class="mx-row mx-bottom"><small>Нажмите на окно, чтобы выбрать. Двойной щелчок откроет вкладку для работы. Перетащите заголовок, чтобы поменять окна местами.</small>${button('demo', 'Открыть демо', 'browser', 'small')}</div>
      <details><summary>Обновление, наблюдение и приватность</summary>
      <p>Выбранное окно показывает живой кадр. Остальные получают миниатюры примерно раз в 20 секунд. Скрытые страницы сетки кадров не запрашивают. Режим экономии приостанавливает фоновые страницы Chromium. Наблюдение перезагружает выбранный сайт раз в минуту, пока мозаика видна, и отмечает изменения текста. При этом введённые данные могут пропасть.</p>
      <p>В мозаике открываются публичные сайты. Для Telegram используется отдельное личное окно, которое не попадает в сетку и анализ. Сервисы Google с личным входом открываются на устройстве. Вкладки без активности закрываются сервером через 15 минут. Сохраните пространство для повторного открытия.</p></details>
      </section>`;
    const root = $('mosaic93');
    const note = (text) => {
      if (valid()) get('note').textContent = text;
    };
    const visible = () => memory.order.filter((id) => items.has(id) && (!memory.range || memory.range.has(id)));
    const size = () => pref.cols ** 2;
    const pageIds = () => visible().slice(memory.page * size(), (memory.page + 1) * size());
    const tile = (id) => root.querySelector('[data-slot="' + id + '"]');
    const groupOf = (t) => group(t.container) || group('');
    const apiTile = (t, op, args = {}) => api('mosaic/' + t.id, { op, ...args });
    function snapshot(){
      if (!valid() || !pref.auto || saving || recovering || failed) return;
      // Keep a pre-restart snapshot intact until every requested page has reopened.
      if (pref.resumeLatest && pref.latest) {
        try { if (!boot || localStorage.getItem(bootKey) !== boot) return; }
        catch { return; }
      }
      const pages=[];
      let active=0;
      for(const id of visible()){
        const t=items.get(id);
        if (!t.container || t.container==='personal' || !group(t.container)) continue;
        try{
          const u=new URL(validURL(t.url));
          if (!['https:','http:'].includes(u.protocol) || u.username || u.password) continue;
          if (id===memory.active) active=pages.length;
          pages.push({url:u.origin+u.pathname,container:t.container,layout:t.layout});
        }catch{}
      }
      if (!pages.length) return;
      const next={name:'Последний сеанс',pages,cols:pref.cols,active};
      if (JSON.stringify(pref.latest)!==JSON.stringify(next)) {
        pref.latest=next;
        save();
      }
    }
    function groups() {
      const prev = get('group').value;
      get('group').innerHTML = options(prev);
      for (const id of selected) if (!items.has(id) || !groupOf(items.get(id)).ai) selected.delete(id);
    }
    function paint(t) {
      const el = tile(t.id);
      if (!el) return;
      const active = t.id === memory.active,
        g = groupOf(t);
      el.classList.toggle('mx-active', active);
      el.classList.toggle('mx-sleep', !!t.paused);
      el.style.setProperty('--accent', g.color);
      const image = el.querySelector('img');
      if (t.src && image.getAttribute('src') !== t.src) image.src = t.src;
      image.hidden = !t.src;
      el.querySelector('.mx-title').textContent = t.title || new URL(t.url).hostname;
      el.querySelector('.mx-title').title = t.url;
      el.querySelector('.mx-label').textContent = g.name;
      const label = el.querySelector('.mx-status');
      label.textContent =
        t.error ||
        (t.paused
          ? 'Пауза'
          : t.changed
            ? 'Изменения'
            : !t.src
              ? 'Загрузка…'
              : active
                ? 'В эфире'
                : t.watch
                  ? 'Наблюдение'
                  : new Date(t.time).toLocaleTimeString('ru'));
      label.title = t.error || (t.changed ? 'Изменился текст страницы' : '');
      label.classList.toggle('mx-attention', !!(t.changed || t.error));
      const checkbox = el.querySelector('input');
      checkbox.disabled = !g.ai || t.paused;
      checkbox.checked = selected.has(t.id);
      checkbox.title = !g.ai ? 'ИИ выключен для этого контейнера' : 'Выбрать для ИИ';
    }
    function draw() {
      if (!valid()) return;
      const all = visible(),
        n = size(),
        last = Math.max(0, Math.ceil(all.length / n) - 1);
      memory.page = Math.min(last, Math.max(0, memory.page));
      const ids = pageIds();
      if (!ids.includes(memory.active)) memory.active = ids[0] || '';
      snapshot();
      get('counter').textContent = items.size + ' / 25';
      get('space').textContent = memory.name || 'Все вкладки';
      get('pages').innerHTML = last
        ? ib('prev', 'Предыдущие окна', 'back') +
          `<span>${memory.page + 1} / ${last + 1}</span>` +
          ib('next', 'Следующие окна', 'right')
        : '';
      root
        .querySelectorAll('[data-grid]')
        .forEach((b) => b.setAttribute('aria-pressed', +b.dataset.grid === pref.cols));
      root.querySelector('[data-mx=eco]').setAttribute('aria-pressed', eco);
      const grid = get('grid');
      grid.style.setProperty('--cols', pref.cols);
      grid.innerHTML = Array.from({ length: n }, (_, i) => {
        const id = ids[i],
          number = memory.page * n + i + 1;
        if (!id)
          return `<button class="mx-empty" type="button" data-mx="add" aria-label="Добавить вкладку ${number}"><span>${icon('plus')}</span>${i === ids.length ? 'Добавить вкладку' : ''}</button>`;
        const t = items.get(id);
        return `<article data-slot="${id}">
        <div class="mx-row mx-caption" draggable="true"><input type="checkbox" aria-label="Вкладка ${number} для ИИ"><button type="button" data-mx="select" class="mx-title"></button>
        ${ib('menu', 'Действия со вкладкой', 'dots')}${ib('close', 'Закрыть вкладку', 'close')}</div>
        <button type="button" class="mx-preview" data-mx="select" aria-label="Выбрать вкладку ${number}"><img alt="" draggable="false" hidden></button>
        <div class="mx-row mx-foot"><span class="mx-label"></span><span class="mx-status"></span>
        ${t.watch ? ib('watch', 'Остановить наблюдение', 'monitor') : ''}
        ${ib('pause', t.paused ? 'Продолжить' : 'Пауза', t.paused ? 'play' : 'pause')}${ib('expand', 'Развернуть вкладку', 'expand')}</div></article>`;
      }).join('');
      for (const id of ids) paint(items.get(id));
      pulse();
    }
    let syncing = false;
    async function sync() {
      while (syncing && valid()) await wait(60);
      if (!valid()) return;
      syncing = true;
      try {
        const response = await api('mosaic');
        if (!valid()) return;
        const before = memory.order.join(',');
        let stale = false;
        for (const t of response.items) {
          if (items.has(t.id)) {
            const old = items.get(t.id);
            if (!old.loading && old.paused !== t.paused) {
              old.paused = t.paused;
              old.due = 0;
              stale = true;
            }
            continue;
          }
          items.set(t.id, { ...t, due: 0, watch: memory.watch.has(t.id), reload: Date.now() + 60000 });
          if (!memory.order.includes(t.id)) memory.order.push(t.id);
        }
        for (const id of items.keys())
          if (!response.items.some((t) => t.id === id)) {
            items.delete(id);
            selected.delete(id);
            memory.watch.delete(id);
            autoPaused.delete(id);
          }
        memory.order = memory.order.filter((id) => items.has(id));
        if (stale || !get('grid').children.length || memory.order.join(',') !== before || !cycle) draw();
        if (!cycle) note(items.size ? 'Выберите окно для работы' : 'Откройте сайт или попробуйте демо');
        boot = response.boot;
        if (failed) note('Связь восстановлена');
        failed = 0;
        get('recovery').hidden = true;
        cycle++;
        snapshot();
        if (!saving && !recovering && (pref.resume || pref.resumeLatest)) queueMicrotask(resumeAfterRestart);
      } catch (err) {
        if (valid()) {
          failed++;
          get('recovery').hidden = false;
          get('connection').textContent = 'Нет связи с Mango. Сохраняем окна на экране и пробуем снова.';
        }
        throw err;
      } finally {
        syncing = false;
      }
    }
    async function update(t, op = 'frame', args = {}) {
      if (!valid() || !t) return;
      if (t.loading) {
        if (op === 'frame') return;
        await t.loading.catch(() => {});
        if (!valid() || !items.has(t.id)) return;
      }
      const focus = t.id === memory.active;
      const req = apiTile(t, op, { known: t.hash || '', focus, watch: !!t.watch, ...args });
      t.loading = req;
      busy++;
      try {
        const r = await req;
        if (!valid() || !items.has(t.id)) return;
        t.error = '';
        t.paused = r.paused;
        t.time = Date.now();
        if (r.image) t.src = 'data:image/jpeg;base64,' + r.image;
        if (r.hash) t.hash = r.hash;
        if (r.layout) t.layout = r.layout;
        if (r.title) t.title = r.title;
        if (r.url && r.url!==t.url) {t.url=r.url;snapshot();}
        if (t.watch && r.digest) {
          if (t.digest && t.digest !== r.digest) {
            t.changed = true;
            note('Изменился текст · ' + t.title);
          }
          t.digest = r.digest;
        }
        if (t.paused) selected.delete(t.id);
        if (op === 'pause' || op === 'resume' || op === 'resize') draw();
        else paint(t);
      } catch (e) {
        t.error = e.message;
        paint(t);
        if (op !== 'frame') note(e.message);
      } finally {
        if (t.loading === req) t.loading = null;
        t.due = Date.now() + (t.error ? 10000 : t.id === memory.active ? 1200 : 20000);
        if (t.paused && !t.src && !t.error) t.due = 0;
        busy--;
      }
    }
    function pulse() {
      if (!valid() || document.hidden || !navigator.onLine || failed || $('pt-view') || busy >= 2) return;
      const now = Date.now(),
        ids = pageIds();
      for (const t of items.values()) {
        if (!ids.includes(t.id) && !t.loading && t.src && t.id !== memory.active && now - t.time > (eco ? 5000 : 18000)) {
          t.src = '';
          t.hash = '';
          t.due = 0;
        }
        if (t.loading || busy >= 2) continue;
        if (!visible().includes(t.id)) {
          if (t.paused && autoPaused.delete(t.id)) update(t, 'resume');
          continue;
        }
        const sleep = eco && t.id !== memory.active && !t.watch && !selected.has(t.id);
        if (sleep && !t.paused && t.src) {
          autoPaused.add(t.id);
          update(t, 'pause');
        } else if (!sleep && t.paused && autoPaused.delete(t.id)) update(t, 'resume');
        else if (t.watch && !t.paused && now >= t.reload) {
          t.reload = now + 60000;
          update(t, 'reload');
        }
      }
      const candidates = ids
        .map((id) => items.get(id))
        .filter((t) => !t.loading && (!t.paused || !t.src) && t.due <= now);
      candidates.sort((a, b) => Number(b.id === memory.active) - Number(a.id === memory.active) || a.due - b.due);
      for (const t of candidates.slice(0, Math.max(0, 2 - busy))) update(t);
    }
    function choose(id) {
      const t = items.get(id);
      if (!t) return;
      const old = items.get(memory.active);
      memory.active = id;
      snapshot();
      t.due = 0;
      if (old && old !== t) {
        old.due = 0;
        paint(old);
      }
      t.changed = false;
      paint(t);
      pulse();
      note(layouts[t.layout] + ' · ' + new URL(t.url).hostname);
    }
    function reorder(id, other) {
      const a = memory.order.indexOf(id),
        b = memory.order.indexOf(other);
      if (a < 0 || b < 0) return;
      [memory.order[a], memory.order[b]] = [other, id];
      draw();
    }
    async function launch(input, container, layout, forced = false) {
      const url = browser93.address(input);
      if (!url) throw Error('Введите адрес сайта. Для поиска откройте «Браузер».');
      const id = forced ? container : (rule(url)?.id ?? container);
      if (personal93.matches(url)) {
        telegram(id || 'personal');
        return;
      }
      if (browser93.personal(url)) {
        if (forced) throw Error('Личные сервисы не восстанавливаются автоматически.');
        return browser93.run(url);
      }
      if (items.size >= 25) throw Error('Открыто 25 вкладок. Закройте одну из них.');
      const job = await api('jobs', {
        mode: 'browser',
        urls: [url],
        container: id,
        layout,
        ai: false,
        name: url === demo ? 'Мастерская Mango · демо' : '',
      });
      let state = job.state;
      for (let i = 0; i < 110 && valid(); i++) {
        await wait(420);
        if (!valid()) return;
        const j = await api('jobs/' + job.id);
        state = j.state;
        if (state === 'error' || state === 'cancelled') throw Error(j.message);
        if (state === 'live') {
          memory.range?.add(j.id);
          await sync();
          return j.id;
        }
      }
      if (valid()) throw Error('Открытие продолжается. Обновите список через минуту.');
    }
    function jump(id) {
      if (!id) return;
      memory.active = id;
      memory.page = Math.max(0, Math.floor(visible().indexOf(id) / size()));
      draw();
    }
    async function openOne(input, groupId, layout, forced = false) {
      if (saving) return;
      saving = true;
      get('open').querySelector('button').disabled = true;
      note('Открываем страницу…');
      try {
        const id = await launch(input, groupId, layout, forced);
        if (valid()) {
          get('url').value = '';
          if (id) {
            jump(id);
            note('Вкладка открыта');
          } else note('');
        }
      } catch (err) {
        note(err.message);
      } finally {
        saving = false;
        if (valid()) get('open').querySelector('button').disabled = false;
      }
    }
    get('open').onsubmit = (e) => {
      e.preventDefault();
      openOne(get('url').value, get('group').value, get('layout').value);
    };
    get('url').oninput = (e) => {
      try {
        const u = browser93.address(e.target.value);
        if (u && rule(u)) get('group').value = rule(u).id;
      } catch {}
    };

    async function closeTab(t) {
      if (!confirm('Закрыть вкладку «' + t.title + '»?')) return;
      await api('jobs/' + t.id + '/act', { op: 'finish' });
      await sync();
    }
    async function expand(t) {
      if (!t) return;
      if (document.fullscreenElement) await document.exitFullscreen();
      autoPaused.delete(t.id);
      await follow(t.id);
    }
    async function watch(t) {
      if (!t.watch) {
        if (
          !confirm('Проверять текст этой страницы с перезагрузкой раз в минуту? Введённые данные могут пропасть.')
        )
          return;
        if (t.paused) await update(t, 'resume');
        if (t.paused) return;
        t.watch = true;
        memory.watch.add(t.id);
        t.digest = '';
        t.reload = Date.now() + 60000;
        t.due = 0;
        note('Наблюдение включено · ' + t.title);
      } else {
        t.watch = t.changed = false;
        memory.watch.delete(t.id);
        note('Наблюдение выключено');
      }
      draw();
    }
    function menu(t) {
      const d = dialog(
        'Действия со вкладкой',
        `<p>${esc(t.title)}</p>
      <div class="mx-row">${button('expand', 'Развернуть', 'expand')}${button('reload', 'Перезагрузить', 'repeat')}${button('watch', t.watch ? 'Отключить наблюдение' : 'Следить за текстом', 'monitor')}</div>
      <label>Размер экрана${select('size', 'Размер экрана', opts(layouts, t.layout))}</label>
      <div class="mx-row">${button('left', 'Переместить влево', 'back')}${button('right', 'Переместить вправо', 'right')}</div>
      <label>Открыть копию в контейнере${select('duplicate', 'Контейнер', options(t.container))}</label>
      <div class="mx-row">${button('copy', 'Открыть копию', 'plus')}${button('prefs', 'Настройки контейнера', 'tune')}</div>`,
      );
      get('size').onchange = (e) => {
        d.close();
        update(t, 'resize', { layout: e.target.value });
      };
      d.onclick = async (e) => {
        const op = e.target.closest('[data-mx]')?.dataset.mx;
        if (!op || op === 'dismiss') return;
        const id = get('duplicate').value;
        d.close();
        try {
          if (op === 'watch') await watch(t);
          if (op === 'expand') await expand(t);
          if (op === 'reload') await update(t, 'reload');
          if (op === 'copy') await openOne(t.url, id, t.layout, true);
          if (op === 'prefs') settings(t.container);
          if (op === 'left' || op === 'right') {
            const ids = visible(),
              other = ids[ids.indexOf(t.id) + (op === 'left' ? -1 : 1)];
            reorder(t.id, other);
            jump(t.id);
          }
        } catch (err) {
          note(err.message);
        }
      };
    }
    const bootKey = 'mango.resume.boot.1';
    async function resumeAfterRestart() {
      if (!valid() || !boot || !(pref.resume || pref.resumeLatest) || saving || recovering || Date.now()<retryAfter) return;
      recovering = true;
      async function restore() {
        const s = pref.resumeLatest ? pref.latest : pref.spaces.find((x) => x.name === pref.resume);
        if (!valid() || !s || saving || localStorage.getItem(bootKey) === boot) return;
        if (
          !s.pages.every(
            (p) =>
              p.container &&
              p.container !== 'personal' &&
              !new URL(validURL(p.url)).search &&
              !new URL(p.url).hash,
          )
        ) {
          note('Проверьте адреса и контейнеры сохранённого пространства.');
          return;
        }
        const originalBoot = boot;
        // A transient failure must not be recorded as a successful restore.
        retryAfter=Date.now()+60000;
        if (await restoreSpace(s) && originalBoot === boot) {
          localStorage.setItem(bootKey, boot);
          retryAfter=0;
        }
      }
      try {
        if (navigator.locks) await navigator.locks.request('mango-mosaic-restore', restore);
        else await restore();
      } catch (err) {
        note(err.message);
      } finally {
        recovering = false;
      }
    }
    function spaces() {
      const d = dialog(
        'Рабочие пространства',
        `
      <label class="mx-check"><input type="checkbox" id="mx-auto" ${pref.auto?'checked':''}>Автосохранение последнего набора на этом устройстве</label>
      ${pref.auto && pref.latest?'<button type="button" data-latest>Последний сеанс · '+pref.latest.pages.length+'</button>':''}
      ${pref.auto?'<label class="mx-check"><input id="mx-resume-latest" type="checkbox" '+(pref.resumeLatest?'checked':'')+'>После перезапуска сервера открывать последний набор при входе в «Мозаику»</label>':''}
      <small>Автокопия включает только публичные вкладки рабочих контейнеров. После закрытия всех окон остаётся последний непустой набор. Отключение удаляет автокопию.</small>
      <form id="mx-save"><label>Название<input maxlength="40" required placeholder="Мои исследования" value="${esc(memory.name)}"></label>
      <label class="mx-check"><input type="checkbox" id="mx-resume" ${pref.resume && memory.name === pref.resume ? 'checked' : ''}>Открывать этот набор после перезапуска сервера при входе в «Мозаику»</label>
      <button class="primary">Сохранить расположение</button></form>
      ${pref.resume ? `<div class="mx-row">Автовосстановление · ${esc(pref.resume)} <button type="button" data-forget>Отключить</button></div>` : ''}
      <small>В этом браузере сохранятся порядок, размеры окон, контейнеры и публичные адреса без параметров и фрагментов. Временные и личные окна, данные ввода и изображения не сохраняются. Наблюдение после перезапуска включается вручную.</small>
      <div class="mx-stack"><button data-all type="button">Показать все вкладки</button>
      ${pref.spaces.map((s, i) => `<div class="mx-row"><button data-restore="${i}">${esc(s.name)} · ${s.pages.length} · ${s.cols}×${s.cols}</button><button data-del="${i}" aria-label="Удалить пространство">${icon('trash')}</button></div>`).join('')}</div>`,
      );
      get('auto').onchange = e => {
        pref.auto=e.target.checked;
        if (!pref.auto) {pref.latest=null;pref.resumeLatest=false;}
        else snapshot();
        save();
        d.close();
        d.remove();
        spaces();
      };
      if (get('resume-latest')) get('resume-latest').onchange = e => {
        const enable=e.target.checked;
        try {
          if(enable) {
            if(!boot) throw Error('Дождитесь соединения с сервером.');
            localStorage.setItem(bootKey,boot);
            pref.resume='';
            get('resume').checked=false;
            d.querySelector('[data-forget]')?.parentElement.remove();
          }
          pref.resumeLatest=enable;
          if(save())feedback(d, enable?'Восстановление последнего набора включено.':'Восстановление выключено.');
        } catch(err) {e.target.checked=false;feedback(d,err.message)}
      };
      get('save').onsubmit = (e) => {
        e.preventDefault();
        try {
          const name = e.target.querySelector('input').value.trim();
          if (!name) throw Error('Введите название.');
          const pages = visible()
            .map((id) => items.get(id))
            .filter((t) => t.container)
            .map((t) => {
              const u = new URL(validURL(t.url));
              return { id: t.id, url: u.origin + u.pathname, container: t.container, layout: t.layout };
            });
          if (!pages.length) throw Error('Откройте публичную страницу в постоянном контейнере.');
          const index = pref.spaces.findIndex((s) => s.name === name);
          if (index >= 0 && !confirm('Обновить сохранённое пространство?')) return;
          if (index < 0 && pref.spaces.length >= 16)
            throw Error('Сохранено 16 пространств. Удалите одно из них.');
          const entry = { name, pages, cols: pref.cols, active: pages.findIndex((t) => t.id === memory.active) };
          if (get('resume').checked) {
            if (pages.some((p) => p.container === 'personal'))
              throw Error('Для автовосстановления используйте публичные рабочие контейнеры без личного.');
            localStorage.setItem(bootKey, boot);
            pref.resumeLatest = false;
            pref.resume = name;
          } else if (name === pref.resume) pref.resume = '';
          pref.spaces = [entry, ...pref.spaces.filter((s) => s.name !== name)];
          if (save()) {
            d.close();
            note('Сохранено · ' + name);
          }
        } catch (err) {
          feedback(d, err.message);
        }
      };
      d.onclick = async (e) => {
        const target = e.target.closest('button');
        if (!target || saving) return;
        if(target.hasAttribute('data-latest')) return restoreSpace(pref.latest,d);
        if (target.hasAttribute('data-forget')) {
          pref.resume = '';
          save();
          d.close();
          note('Автовосстановление отключено');
          return;
        }
        if (target.hasAttribute('data-all')) {
          memory.name = '';
          memory.range = null;
          memory.page = 0;
          selected.clear();
          d.close();
          draw();
          return;
        }
        if (target.hasAttribute('data-del') && confirm('Удалить сохранённое расположение?')) {
          if (pref.resume === pref.spaces[+target.dataset.del]?.name) pref.resume = '';
          pref.spaces.splice(+target.dataset.del, 1);
          save();
          d.close();
          d.remove();
          spaces();
          return;
        }
        if (!target.hasAttribute('data-restore')) return;
        const s = pref.spaces[+target.dataset.restore];
        await restoreSpace(s, d);
      };
    }
    async function restoreSpace(s, d) {
      if (!s || s.pages.length > 25) return;
      const complaint = (text) => (d ? feedback(d, text) : note(text));
      const ids = [],
        missing = [];
      try {
        for (const p of s.pages) {
          if (!group(p.container)?.id || !Object.hasOwn(layouts, p.layout))
            throw Error('Проверьте настройки контейнеров.');
          const url = validURL(p.url);
          const match = [...items.values()].find(
            (t) => !ids.includes(t.id) && t.container === p.container && t.url === url && t.layout === p.layout,
          );
          ids.push(match?.id);
          if (!match) missing.push({ index: ids.length - 1, url, p });
        }
      } catch (err) {
        complaint(err.message);
        return;
      }
      if (items.size + missing.length > 25)
        return complaint('Для восстановления закройте лишние вкладки. Лимит — 25.');
      if (d && missing.length && !confirm('Повторно открыть публичные страницы (' + missing.length + ')?'))
        return;
      saving = true;
      d?.close();
      const errors = [];
      try {
        for (let i = 0; i < missing.length && valid(); i += 3) {
          note('Восстанавливаем вкладки · ' + (i + 1) + ' из ' + missing.length);
          await Promise.all(
            missing.slice(i, i + 3).map(async ({ index, url, p }) => {
              try {
                ids[index] = await launch(url, p.container, p.layout, true);
              } catch (err) {
                errors.push(err.message);
              }
            }),
          );
        }
        if (!valid()) return;
        await sync();
        const restored = ids.filter((id) => items.has(id));
        if (restored.length) {
          memory.range = new Set(restored);
          memory.name = s.name;
          memory.order = [...restored, ...memory.order.filter((id) => !memory.range.has(id))];
          pref.cols = s.cols;
          save();
          selected.clear();
          jump(ids[s.active] || restored[0]);
        }
        note('Восстановлено ' + restored.length + ' из ' + ids.length + (errors.length ? ' · ' + errors[0] : ''));
        return restored.length === ids.length;
      } finally {
        saving = false;
      }
    }
    const skillSet = {
      team: ['Два агента · план и проверка', 'Проанализируй материалы и укажи номера источников.'],
      compare: ['Сравнение', 'Сопоставь факты и различия. Укажи номера источников.'],
      summary: ['Краткий обзор', 'Составь краткую сводку по каждому источнику.'],
      question: ['Вопрос по страницам', 'Ответь на вопрос по материалам. Сошлись на номера источников.'],
      table: ['Таблица', 'Извлеки данные в таблицу Markdown с заголовками и номерами источников.'],
      translate: ['Перевод', 'Переведи текст на русский или на язык, указанный пользователем.'],
      facts: [
        'Проверка утверждений',
        'Найди противоречия между источниками, укажи, чего недостаточно для проверки.',
      ],
      changes: ['Изменения', 'Сравни предыдущий и текущий текст. Перечисли конкретные изменения.'],
      topics: ['Группировка', 'Сгруппируй страницы по темам, укажи номера страниц каждой группы.'],
      plan: ['План действий', 'Составь план действий по прочитанному с приоритетами.'],
      ocr: ['Текст со снимков · OCR', 'Структурируй распознанный текст с экрана, укажи сомнительные места.'],
      links: ['Ссылки и разделы', 'Опиши навигацию и сгруппируй публичные ссылки по назначению.'],
      seo: [
        'Обзор публикаций',
        'Сопоставь заголовки, описание и рубрики, предложи конкретные улучшения для читателей.',
      ],
      extract: [
        'Извлечь данные в JSON',
        'Извлеки запрошенные сведения в JSON. При отсутствии данных ставь null.',
      ],
      command: ['Действие во вкладке', 'Выбери действие на каждой отмеченной странице.'],
    };
    function assistant() {
      const eligible = () =>
        visible()
          .map((id) => items.get(id))
          .filter((t) => !t.paused && groupOf(t).ai);
      const choices = eligible();
      if (!selected.size) for (const t of choices.slice(0, 2)) selected.add(t.id);
      const skills = {
        ...skillSet,
        ...Object.fromEntries(pref.skills.map((k, i) => ['mine' + i, ['Мой · ' + k.name, k.text]])),
      };
      const d = dialog(
        'ИИ-помощник',
        `<div class="mx-row">${select('skill', 'Навык ИИ', opts(Object.fromEntries(Object.entries(skills).map(([k, v]) => [k, v[0]])), selected.size > 1 ? 'compare' : 'summary'))}
      ${button('all', 'Выбрать все')}</div>
      <details><summary>Мои навыки</summary>
      <p>Сохраните инструкцию для повторного использования в этом браузере. Вводите только задание без личных данных.</p>
      <label>Название<input id="mx-custom-name" maxlength="35" placeholder="Сравнить условия доставки"></label>
      <label>Что сделать<textarea id="mx-custom-text" maxlength="260" rows="3"></textarea></label>
      <div class="mx-row">${button('remember', 'Сохранить навык', 'save')}${button('remove', 'Удалить выбранный', 'trash')}</div></details>
      <div class="mx-stack mx-choices">${choices.map((t) => `<label class="mx-check"><input type="checkbox" data-id="${t.id}" ${selected.has(t.id) ? 'checked' : ''}>${dot(groupOf(t))}${esc(t.title || t.url)}</label>`).join('') || 'Нет доступных страниц. Откройте вкладку или разрешите анализ для её контейнера.'}</div>
      <small>Доступны только активные публичные вкладки с разрешением. Личные окна исключены. Для анализа берутся фрагменты текста, без изображений и полей ввода.</small>
      <label>Задание<textarea id="mx-prompt" rows="2" maxlength="290" placeholder="Что важно учесть?"></textarea></label>
      <div class="mx-row">${button('preview', 'Подготовить текст', 'fetch', 'primary small')}${button('send', 'Передать ИИ', 'ai', 'primary small')}</div>
      <div id="mx-before" hidden><label>Текст для модели · можно сократить<textarea id="mx-context" rows="7" maxlength="15000"></textarea></label></div>
      <div id="mx-answer" role="status"></div><div id="mx-tools" class="mx-row" hidden>${button('copy', 'Копировать', 'box')}${button('download', 'Скачать .md', 'save')}</div>`,
      );
      const find = (op) => d.querySelector('[data-mx="' + op + '"]'),
        send = find('send'),
        preview = find('preview');
      const output = get('answer'),
        input = get('context'),
        before = get('before'),
        result = get('tools'),
        skill = get('skill'),
        prompt = get('prompt');
      let revision = 0,
        agents;
      d.addEventListener('close', () => agents?.abort());
      function custom() {
        const i = skill.value.startsWith('mine') ? +skill.value.slice(4) : -1;
        return pref.skills[i];
      }
      find('remember').onclick = () => {
        const name = get('custom-name').value.trim(),
          text = get('custom-text').value.trim();
        if (!name || !text) return feedback(d, 'Введите название и инструкцию.');
        const found = pref.skills.findIndex((s) => s.name === name);
        if (found < 0 && pref.skills.length >= 30) return feedback(d, 'Уже сохранено 30 навыков.');
        if (found >= 0 && !confirm('Обновить навык «' + name + '»?')) return;
        const i = found >= 0 ? found : pref.skills.length;
        pref.skills[i] = { name, text };
        save();
        skills['mine' + i] = ['Мой · ' + name, text];
        if (found >= 0) skill.querySelector('[value="mine' + i + '"]').textContent = 'Мой · ' + name;
        else skill.add(new Option('Мой · ' + name, 'mine' + i));
        skill.value = 'mine' + i;
        skill.closest('.mx-dialog').querySelector('details').open = false;
        reset();
      };
      find('remove').onclick = () => {
        if (!custom() || !confirm('Удалить этот навык?')) return;
        pref.skills.splice(+skill.value.slice(4), 1);
        save();
        d.close();
        d.remove();
        assistant();
      };
      api('brain/skills').then((items) => {
        if (!d.open) return;
        for (const row of items) {
          const key = 'server-' + row.id;
          skills[key] = ['Сервер · ' + row.name, row.text];
          skill.add(new Option(skills[key][0], key));
        }
      }).catch(() => feedback(d, 'Серверные навыки временно недоступны.'));
      const chosen = () => eligible().filter((t) => selected.has(t.id));
      function reset() {
        agents?.abort();
        revision++;
        send.hidden = before.hidden = result.hidden = true;
        input.value = output.textContent = '';
        feedback(d, '');
        preview.disabled = !chosen().length;
        const action = skill.value === 'command';
        find('remove').disabled = !custom();
        get('custom-name').value = custom()?.name || '';
        get('custom-text').value = custom()?.text || '';
        if (skill.value === 'ocr')
          feedback(d, 'Распознаётся видимый кадр. Перед отправкой проверьте и удалите личные данные.');
        preview.textContent = action ? 'Подобрать действие' : 'Подготовить текст';
        prompt.placeholder = action ? 'Например, нажми «Показать форматы»' : 'Что важно учесть?';
      }
      reset();
      d.onchange = (e) => {
        if (e.target.matches('[data-id]')) {
          const id = e.target.dataset.id;
          if (e.target.checked) selected.add(id);
          else selected.delete(id);
          paint(items.get(id));
        }
        if (e.target === skill || e.target.matches('[data-id]')) reset();
      };
      prompt.oninput = reset;
      find('all').onclick = () => {
        const add = chosen().length !== choices.length;
        d.querySelectorAll('[data-id]').forEach((c) => {
          c.checked = add;
          const id = c.dataset.id;
          if (add) selected.add(id);
          else selected.delete(id);
          paint(items.get(id));
        });
        reset();
      };
      preview.onclick = async () => {
        reset();
        const id = revision,
          list = chosen(),
          action = skill.value === 'command',
          task = prompt.value.trim();
        if (!list.length) return;
        if (skill.value === 'compare' && list.length < 2) return feedback(d, 'Выберите хотя бы две страницы.');
        if ((action || skill.value === 'question') && !task) return feedback(d, 'Введите задание.');

        if (action && task.length > 220) return feedback(d, 'Сократите команду до 220 символов.');
        preview.disabled = true;
        try {
          if (action) {
            if (
              !confirm(
                'Для подбора действия Mango может передать модели названия доступных элементов страницы и вашу команду. Продолжить?',
              )
            )
              return;
            const actions = [],
              errors = [];
            for (const [index, t] of list.entries()) {
              if (!d.open || id !== revision) return;
              feedback(d, 'Подбор действия · ' + (index + 1) + ' из ' + list.length);
              const page = t.url;
              try {
                const { suggestion: s } = await api('jobs/' + t.id + '/act', { op: 'suggest', value: task });
                const label = { down: 'Вниз', up: 'Вверх', click: 'Нажать', fill: 'Ввести' }[s.op];
                if (!label) throw Error('Действие недоступно.');
                actions.push({ t, page, s, details: [label, s.label, s.value].filter(Boolean).join(' · ') });
              } catch (e) {
                errors.push(t.title + ' · ' + e.message);
              }
            }
            if (!d.open || id !== revision) return;
            feedback(d, '');
            output.textContent = errors.join('\n');
            if (
              !actions.length ||
              !confirm(
                actions.map(({ t, details }) => (t.title || t.url).slice(0, 60) + ' → ' + details).join('\n') +
                  '\nВыполнить перечисленные действия?',
              )
            )
              return;
            const done = [];
            for (const { t, page, s, details } of actions) {
              if (!d.open || id !== revision) return;
              try {
                if (!chosen().includes(t) || t.url !== page) throw Error('Выбор или страница изменились.');
                await api('jobs/' + t.id + '/act', {
                  op: s.op,
                  id: s.id,
                  value: s.value,
                  expected: s.label,
                  page,
                });
                t.due = 0;
                done.push('Готово · ' + t.title + ' · ' + details);
              } catch (e) {
                errors.push(t.title + ' · ' + e.message);
              }
              output.textContent = [...done, ...errors].join('\n');
            }
            return;
          }
          const chunks = [],
            limit = Math.min(4800, Math.floor(4600 / list.length));
          for (const [index, t] of list.entries()) {
            if (!d.open || id !== revision) return;
            feedback(d, 'Читаем ' + (index + 1) + ' из ' + list.length);
            const { text, title } = await apiTile(
              t,
              ['ocr', 'links', 'seo'].includes(skill.value) ? skill.value : 'read',
            );
            let body = text.slice(0, limit);
            if (skill.value === 'changes') {
              const prev = t.baseline;
              t.baseline = text;
              if (prev === undefined) {
                chunks.push('[' + (index + 1) + '] ' + title + ' · Сохранён первый снимок.');
                continue;
              }
              let pos = 0;
              while (pos < prev.length && prev[pos] === text[pos]) pos++;
              const start = Math.max(0, pos - 60);
              body =
                prev === text
                  ? 'Текст совпадает'
                  : 'Было: ' +
                    prev.slice(start, start + limit / 2) +
                    '\nСтало: ' +
                    text.slice(start, start + limit / 2);
            } else t.baseline = text;
            chunks.push('[' + (index + 1) + '] ' + title.slice(0, 70) + '\n' + body);
          }
          if (!d.open || id !== revision) return;
          input.value = chunks.join('\n\n');
          before.hidden = false;
          send.hidden = skill.value === 'changes' && chunks.every((c) => c.endsWith('· Сохранён первый снимок.'));
          feedback(
            d,
            send.hidden
              ? 'Первый снимок сохранён в памяти. После изменения страницы подготовьте текст ещё раз.'
              : 'Проверьте текст перед отправкой. Длинные страницы сокращены.',
          );
        } catch (err) {
          feedback(d, err.message);
        } finally {
          if (id === revision) preview.disabled = false;
        }
      };
      send.onclick = async () => {
        if (!input.value.trim() || send.hidden) return;
        const id = revision;
        const question = skills[skill.value][1] + ' ' + prompt.value.trim();
        if (question.trim().length > 600) return feedback(d, 'Сократите задание и инструкцию до 600 символов.');
        send.disabled = true;
        result.hidden = true;
        feedback(d, 'Модель готовит ответ…');
        try {
          if (skill.value === 'team') {
            agents = new AbortController();
            feedback(d, 'Готовятся план и независимая проверка. Закройте окно для остановки.');
            await daily94.pair(question, input.value, agents.signal, (v) => {
              if (d.open && id === revision) output.textContent = v;
            });
            if (d.open && id === revision) {
              result.hidden = false;
              feedback(d, '');
            }
            return;
          }
          const answer = await api('plugins/ai/ask', { question, text: input.value });
          if (id !== revision || !d.open) return;
          output.textContent = answer.answer;
          result.hidden = false;
          feedback(d, '');
        } catch (err) {
          feedback(d, err.message);
        } finally {
          send.disabled = false;
        }
      };
      find('copy').onclick = () => copy(output.textContent);
      find('download').onclick = () => mvDownload(output.textContent, 'Mango-Mosaic.md');
    }

    root.onclick = async (e) => {
      const el = e.target.closest('[data-mx],[data-grid]');
      if (!el) return;
      const op = el.dataset.mx,
        t = items.get(el.closest('[data-slot]')?.dataset.slot);
      try {
        if (el.dataset.grid) {
          pref.cols = +el.dataset.grid;
          save();
          memory.page = Math.floor(Math.max(0, visible().indexOf(memory.active)) / size());
          draw();
          return;
        }
        if (op === 'select') {
          if (direct && t.id === memory.active && el.matches('.mx-preview') && e.detail === 1) {
            const pt = coords(t, e);
            clearTimeout(clickTimer);
            if (pt) clickTimer = setTimeout(() => interact(t, 'click', pt), 330);
          } else choose(t.id);
        }
        if (op === 'direct') {
          direct = !direct;
          clearTimeout(clickTimer);
          el.setAttribute('aria-pressed', direct);
          root.classList.toggle('mx-control', direct);
          note(
            direct
              ? 'В выбранном окне работают щелчок и колесо мыши. Двойной щелчок разворачивает вкладку.'
              : 'Щелчок выбирает вкладку.',
          );
        }
        if (op === 'expand') await expand(t);
        if (op === 'menu') menu(t);
        if (op === 'back') await go('browser');
        if (op === 'demo') await openOne(demo, get('group').value, get('layout').value);
        if (op === 'add') {
          get('url').focus();
          get('url').select();
        }
        if (op === 'settings') settings(get('group').value);
        if (op === 'close') await closeTab(t);
        if (op === 'pause') {
          autoPaused.delete(t.id);
          if (t.paused) choose(t.id);
          if (t.watch && !t.paused) {
            t.watch = false;
            memory.watch.delete(t.id);
          }
          await update(t, t.paused ? 'resume' : 'pause');
        }
        if (op === 'watch') await watch(t);
        if (op === 'refresh') {
          await sync();
          for (const id of pageIds()) items.get(id).due = 0;
          draw();
          note('Запрошены свежие кадры');
        }
        if (op === 'prev' || op === 'next') {
          memory.page += op === 'prev' ? -1 : 1;
          draw();
        }
        if (op === 'eco') {
          eco = !eco;
          draw();
          note(eco ? 'Фоновые окна на паузе, кроме наблюдения и выбора ИИ' : 'Фоновые окна возобновляются');
        }
        if (op === 'spaces') spaces();
        if (op === 'retry') return retrySync();
        if (op === 'ai') assistant();
        if (op === 'tg') {
          const d = dialog(
            'Личный Telegram',
            `<p>Выберите профиль. Переписка останется в отдельном окне и не попадёт в мозаику.</p>${select('profile', 'Профиль Telegram', options(rule('https://web.telegram.org/')?.id || 'personal', true))}<button class="primary" type="button" id="mx-go-tg">Открыть Telegram</button>`,
          );
          get('go-tg').onclick = () => {
            const id = get('profile').value;
            d.close();
            telegram(id);
          };
        }
        if (op === 'wide') {
          if (document.fullscreenElement) await document.exitFullscreen();
          else await root.requestFullscreen();
        }
      } catch (err) {
        note(err.message);
      }
    };
    function coords(t, e) {
      const img = tile(t.id)?.querySelector('img');
      if (t.paused || !img?.naturalWidth || !img.clientWidth) return;
      const r = img.getBoundingClientRect();
      const ratio = Math.min(r.width / img.naturalWidth, r.height / img.naturalHeight);
      const x = 0.5 + (e.clientX - r.left - r.width / 2) / (ratio * img.naturalWidth);
      const y = 0.5 + (e.clientY - r.top - r.height / 2) / (ratio * img.naturalHeight);
      if (x >= 0 && x <= 1 && y >= 0 && y <= 1) return { x, y, page: t.url };
    }
    async function interact(t, op, params) {
      if (!valid() || !direct || memory.active !== t.id || t.paused || t.inputBusy || !tile(t.id)) return;
      t.inputBusy = true;
      try {
        const result = await api('jobs/' + t.id + '/pointer', { op, ...params });
        if (!valid()) return;
        if (result.field) {
          note('Чтобы ввести текст, разверните вкладку двойным щелчком.');
        }
        t.due = 0;
      } catch (err) {
        note(err.message);
      } finally {
        t.inputBusy = false;
      }
    }
    root.addEventListener(
      'wheel',
      (e) => {
        const id = e.target.closest('.mx-preview')?.closest('[data-slot]')?.dataset.slot;
        if (!direct || id !== memory.active || e.ctrlKey) return;
        const t = items.get(id),
          point = coords(t, e);
        if (!point) return;
        e.preventDefault();
        const amount = (n) => Math.round(Math.min(1500, Math.max(-1500, n * (e.deltaMode === 1 ? 20 : 1))));
        interact(t, 'wheel', { ...point, dx: amount(e.deltaX), dy: amount(e.deltaY) });
      },
      { passive: false },
    );
    root.ondblclick = (e) => {
      clearTimeout(clickTimer);
      const el = e.target.closest('[data-mx=select]');
      if (el) expand(items.get(el.closest('[data-slot]').dataset.slot)).catch((err) => note(err.message));
    };
    root.oncontextmenu = (e) => {
      const el = e.target.closest('[data-slot]');
      if (!el) return;
      e.preventDefault();
      menu(items.get(el.dataset.slot));
    };
    root.onchange = (e) => {
      if (!e.target.matches('[data-slot] input')) return;
      const id = e.target.closest('[data-slot]').dataset.slot;
      if (e.target.checked) selected.add(id);
      else selected.delete(id);
      note('Выбрано для ИИ · ' + selected.size);
    };
    root.ondragstart = (e) => {
      const el = e.target.closest('.mx-caption');
      if (!el) return;
      dragged = el.parentElement.dataset.slot;
      e.dataTransfer.setData('text/plain', dragged);
    };
    root.ondragover = (e) => {
      if (dragged && e.target.closest('[data-slot]')) e.preventDefault();
    };
    root.ondrop = (e) => {
      const el = e.target.closest('[data-slot]');
      if (!el || !dragged) return;
      e.preventDefault();
      reorder(dragged, el.dataset.slot);
      dragged = '';
    };
    root.ondragend = () => {
      dragged = '';
    };
    function visibility(){
      if (!document.hidden) retrySync();
      else snapshot();
    }
    document.addEventListener('visibilitychange',visibility);
    const cleanup = () => {
      snapshot();
      document.removeEventListener('visibilitychange',visibility);
      clearTimeout(clickTimer);
      clearInterval(timer);
      clearTimeout(scan);
      window.removeEventListener('online', retrySync);
      for (const id of autoPaused) api('mosaic/' + id, { op: 'resume' }).catch(() => {});
      autoPaused.clear();
      document.querySelectorAll('.mx-dialog').forEach((d) => d.close());
    };
    session = board = { cleanup, groups, draw, sync };
    timer = setInterval(pulse, 400);
    async function retrySync() {
      clearTimeout(scan);
      if (!valid()) return;
      if (!document.hidden && navigator.onLine && !saving && !$('pt-view'))
        try {
          await sync();
        } catch (err) {
          if (valid() && !cycle) draw();
          note(err.message);
        }
      clearTimeout(scan);
      if (valid()) scan = setTimeout(retrySync, failed ? Math.min(30000, 1000 * 2 ** failed) : 16000);
    }
    window.addEventListener('online', retrySync);
    retrySync();
  }
  function leave() {
    board?.cleanup();
    board = null;
  }
  return { mount, leave, entry, groupTag, defaults, telegramFor };
})();
