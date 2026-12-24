'use strict';
const shelf95 = (() => {
  modes.shelf = ['Моя полка', 'Mango Полка'];
  paths.shelf = 'M3 4h4v16H3zm5 0h4v16H8zm6 2 4-1 4 14-4 1z';
  paths.s95star = 'M12 2l3 6.5 7 1-5 5 1.2 7L12 18l-6.2 3.5 1.2-7-5-5 7-1z';
  const kinds = { topic: 'Название', link: 'Ссылка', image: 'Скриншот', batch: 'Список' };
  const glyph = { topic: 'shelf', link: 'globe', image: 'layout', batch: 'table' };
  const button = (id, label, symbol = '', cls = 'small') =>
    `<button id="s95-${id}" class="${cls}" type="button">${symbol ? icon(symbol) : ''}${esc(label)}</button>`;
  const get = (id) => $('s95-' + id);
  const pending = (i) => ['queued', 'running'].includes(i.status);
  const dest = (url, title) =>
    `<button class="s95-url" type="button" data-source="${esc(url)}">${esc(title)} ${icon('right')}</button>`;
  const host = (url) => new URL(url).hostname.replace(/^www\./, '');
  function tiles(i) {
    return `<button type="button" class="s95-card s95-${i.type}" data-card="${i.id}">
      <span class="s95-top"><i>${icon(glyph[i.type])}</i><span>${esc(i.url ? host(i.url) : i.channel ? 'Telegram' : i.type === 'topic' ? 'Тема' : 'Скриншот')}</span>${i.pinned ? icon('s95star') : ''}</span>
      ${i.type === 'image' ? `<img data-photo="${i.id}" alt="">` : ''}
      <strong>${esc(i.title)}</strong>
      ${i.trashed || i.reading === 'later' || i.reading === 'read' ? `<span class="s96-reading">${i.trashed ? 'В корзине' : i.reading === 'later' ? 'На потом' : 'Прочитано'}</span>` : ''}<span class="s95-excerpt">${esc(i.note || i.preview || i.tags || i.message)}</span>
      <span class="s95-foot">${i.status === 'done' ? `${i.count ? 'Источники · ' + i.count : 'Сохранено'}` : `<b class="${pending(i) ? '' : 'warn'}">${pending(i) ? esc(i.message) + '…' : 'Есть замечание'}</b>`}
      <span>${new Date(i.created * 1000).toLocaleDateString('ru', { day: 'numeric', month: 'short' })}</span></span>
    </button>`;
  }
  async function upload(file, title) {
    if (file.size > 12 * 1024 ** 2) throw Error('Один снимок должен быть не больше 12 МБ.');
    const body = new FormData();
    body.append('file', file);
    body.append('shelf', 'true');
    body.append('title', title);
    const r = await fetch('api/files', { method: 'POST', headers: { 'X-Mango': '1' }, body });
    const data = await r.json().catch(() => null);
    if (!r.ok || !data?.item)
      throw Error(typeof data?.detail === 'string' ? data.detail : 'Снимок не сохранён. Проверьте связь.');
    return data;
  }
  function toFile(data) {
    const { item: i, text, sources, searched } = data;
    const lines = [
      i.title,
      i.url,
      i.tags,
      i.note,
      text,
      searched ? 'Поиск — ' + searched : '',
      ...sources.map((s, n) => [`[${n + 1}] ${s.title}`, s.url, s.summary, s.excerpt].filter(Boolean).join('\n')),
    ];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(
      new Blob([lines.filter(Boolean).join('\n\n')], { type: 'text/plain;charset=utf-8' }),
    );
    a.download = i.title.slice(0, 75) + '.txt';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  let cleanup = () => {},
    dirty = () => false;
  function leave() {
    cleanup();
    cleanup = () => {};
    dirty = () => false;
  }
  function mount(c = {}) {
    main.innerHTML = `<section class="daily94 s95" id="s95-root">
    <div id="s95-home">
    <div class="d94-row s95-head"><h1>Mango Полка</h1><span class="grow"></span>${button('ask', 'Спросить полку', 'ai')}${button('book', 'Скачать HTML', 'save')}</div>
    <form id="s95-askForm" class="d94-box" hidden>
      <h2>Вопрос по сохранённым материалам</h2>
      <div class="d94-row s95-input"><input id="s95-question" aria-label="Вопрос по полке" required maxlength="500" placeholder="Какие платы подойдут для домашнего сервера?"><button id="s95-askSubmit" class="primary">Спросить</button>${button('stop96', 'Стоп')}</div>
      <small>Локальный ИИ использует до четырёх карточек с учётом фильтров. Проверьте ответ по отрывкам.</small>
      <p id="s95-answer96" role="status"></p>${button('copy96', 'Скопировать ответ')}
      <div id="s95-refs"></div></form>
    <form id="s95-add" class="d94-box">
    <div class="d94-row s95-switch">${Object.keys(kinds)
      .map((k) => button(k, kinds[k], glyph[k]))
      .join('')}</div>
    <input id="s95-url" aria-label="Ссылка" type="text" inputmode="url" placeholder="https://…" maxlength="2400" autocomplete="off" hidden>
    <input id="s95-file" type="file" accept="image/png,image/jpeg,image/webp" multiple hidden>
    <button type="button" id="s95-drop" hidden>${icon('layout')}<span id="s95-filename">Выберите, вставьте или перетащите снимки</span></button>
    <div id="s95-bulk" hidden>
      <textarea id="s95-lines" rows="4" aria-label="Список ссылок и тем" placeholder="Одна тема или публичная ссылка на строку&#10;Raspberry Pi&#10;https://www.raspberrypi.com/"></textarea>
      <input id="s95-common" aria-label="Метки списка" maxlength="160" placeholder="Общие метки через запятую">
      <label><input type="checkbox" id="s95-batchOnline">Искать дополнительные источники для каждой строки</label>
      <details id="s95-batchReport" hidden></details></div>
    <div class="d94-row s95-input"><input id="s95-title"  aria-label="Название" maxlength="180" autocomplete="off">
    <button id="s95-submit" class="primary">${icon('plus')}На полку</button></div>
    <label id="s95-network"><input type="checkbox" id="s95-online" checked>Найти материалы в интернете по названию</label>
    <small id="s95-info"></small>
    </form>
    <div id="s95-views" class="d94-row">${['all', 'unread', 'later', 'read', 'trash'].map((k) => button('view-' + k, '…')).join('')}</div>
    <div class="d94-row s95-tools"><label>${icon('search')}<input id="s95-q" type="search" maxlength="180" placeholder="Искать на полке" aria-label="Искать на полке"></label>
    <select id="s95-kind" aria-label="Вид материала"><option value="">Все материалы</option><option value="topic">Темы</option><option value="link">Ссылки</option><option value="image">Снимки</option></select>
    <select id="s95-tag" aria-label="Фильтр по метке"><option value="">Все метки</option></select>
    <select id="s95-sort" aria-label="Сортировка"><option value="new">Сначала новые</option><option value="changed">По изменению</option><option value="title">По названию</option><option value="sources">По числу источников</option></select>
    <button type="button" class="small" id="s95-filters" aria-label="Фильтры и сортировка" aria-expanded="false">${icon('tune')}</button>
    <button type="button" class="small" id="s95-stars" aria-label="Избранное">${icon('s95star')}<span>Избранное</span></button></div>
    <div class="d94-row s95-caption"><h2 id="s95-count">Мои материалы</h2><small id="s95-status" role="status"></small>${button('reset', 'Сбросить', 'close', 'ghost small')}<span class="grow"></span><small id="s95-meter"></small></div>
    <div id="s95-grid"></div>
    <div class="d94-row" id="s95-pager" hidden>${button('prev', 'Назад', 'back')}<span id="s95-page"></span>${button('next', 'Дальше', 'right')}</div></div>
    <div id="s95-detail" hidden></div></section>`;
    const root = get('root'),
      home = get('home'),
      grid = get('grid'),
      detail = get('detail'),
      form = get('add'),
      submit = get('submit'),
      url = get('url'),
      title = get('title'),
      input = get('file'),
      q = get('q'),
      stars = get('stars');
    let type = 'topic',
      files = [],
      offset = 0,
      starred = false,
      tick,
      delay,
      version = 0,
      open = '',
      cancel,
      signature = '',
      pos = 0,
      adding = false;
    const alive = () => root.isConnected && mode === 'shelf';
    const guard =
      (fn) =>
      async (...args) => {
        try {
          await fn(...args);
        } catch (e) {
          if (alive() && e.name !== 'AbortError') notify(e.message);
        }
      };
    function schedule(fn, ms = 2100) {
      clearTimeout(tick);
      tick = setTimeout(() => {
        if (alive()) fn();
      }, ms);
    }

    const sort = get('sort'),
      tag = get('tag'),
      batch = get('lines'),
      batchReport = get('batchReport'),
      askForm = get('askForm'),
      askBtn = get('ask'),
      refs = get('refs'),
      response = get('answer96'),
      question = get('question'),
      exportBtn = get('book');
    let view = 'all',
      selectedTag = '',
      assistant;
    const filters = () => ({
      q: q.value.trim(),
      kind: get('kind').value,
      pinned: starred,
      view,
      tag: selectedTag,
      sort: sort.value,
    });
    const filterButton = get('filters');
    filterButton.onclick = () => {
      const expanded = filterButton.parentNode.classList.toggle('s96-expanded');
      filterButton.setAttribute('aria-expanded', String(expanded));
    };
    const viewLabels = { all: 'Все', unread: 'Новые', later: 'На потом', read: 'Прочитано', trash: 'Корзина' };
    function buttons(data) {
      for (const [key, label] of Object.entries(viewLabels)) {
        const b = get('view-' + key);
        b.setAttribute('aria-pressed', String(key === view));
        b.setAttribute('aria-label', label + ' · ' + (data.views[key] || 0));
        b.innerHTML =
          (key === 'trash' ? icon('trash') + '<span class="s96-label">Корзина</span>' : esc(label)) +
          ' <span>' +
          (data.views[key] || 0) +
          '</span>';
      }
      const tags = data.tags.map((t) => t.name);
      if (selectedTag && !tags.includes(selectedTag)) tags.push(selectedTag);
      const choices =
        '<option value="">Все метки</option>' +
        tags.map((v, i) => `<option value="${esc(v)}">${esc(v)} · ${data.tags[i]?.count || 0}</option>`).join('');
      if (tag.dataset.options !== choices) {
        tag.dataset.options = choices;
        tag.innerHTML = choices;
        tag.value = selectedTag;
      }
      exportBtn.disabled = !data.total || view === 'trash';
      exportBtn.title = 'Скачать все отфильтрованные карточки · ' + data.total;
      get('reset').hidden = !(
        view !== 'all' ||
        selectedTag ||
        sort.value !== 'new' ||
        starred ||
        get('kind').value ||
        q.value
      );
      filterButton.classList.toggle('s96-filtered', !!(selectedTag || sort.value !== 'new' || get('kind').value));
      askBtn.disabled = view === 'trash';
      if (view === 'trash') toggleAsk(false);
    }
    function invalidate() {
      assistant?.abort();
      refs.replaceChildren();
      response.textContent = '';
      get('copy96').hidden = true;
      get('askSubmit').disabled = false;
      get('stop96').hidden = true;
    }
    function changed() {
      invalidate();
      offset = 0;
      refresh();
    }
    get('reset').onclick = () => {
      reset();
      refresh();
    };
    sort.onchange = changed;
    tag.onchange = () => {
      selectedTag = tag.value;
      changed();
    };
    for (const key of Object.keys(viewLabels))
      get('view-' + key).onclick = () => {
        view = key;
        changed();
      };
    exportBtn.onclick = guard(async () => {
      if (view === 'trash') return;
      exportBtn.disabled = true;
      try {
        const blob = await binary('shelf/offline/export?' + new URLSearchParams(filters()));
        if (!blob.type.includes('application/octet-stream'))
          throw Error('Не удалось получить файл полки. Обновите страницу.');
        if (!alive()) return;
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'Mango-Shelf.html';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      } finally {
        if (alive()) exportBtn.disabled = view === 'trash';
      }
    });
    function toggleAsk(on) {
      askBtn.setAttribute('aria-expanded', String(on));
      askForm.hidden = !on;
      if (on) question.focus();
      else invalidate();
    }
    askBtn.onclick = () => toggleAsk(askForm.hidden);
    get('stop96').onclick = invalidate;
    get('copy96').onclick = guard(() => copy(response.textContent));
    question.oninput = invalidate;
    askForm.onsubmit = guard(async (e) => {
      e.preventDefault();
      invalidate();
      const query = question.value.trim();
      if (query.length < 2) return notify('Введите вопрос по материалам.');
      const controller = (assistant = new AbortController());
      const active = () => alive() && !controller.signal.aborted;
      get('askSubmit').disabled = true;
      get('stop96').hidden = false;
      response.textContent = 'Подбираю отрывки…';
      try {
        const { matches } = await api('shelf/matches', { question: query, filters: filters() });
        if (!active()) return;
        if (!matches.length) {
          response.textContent = 'Подходящих карточек нет. Уточните тему или снимите фильтры.';
          return;
        }
        refs.innerHTML = matches
          .map(
            (m, n) =>
              `<button type="button" data-ref="${esc(m.id)}"><b>[${n + 1}] ${esc(m.title)} ${icon('right')}</b><small>${esc(m.origin)}</small><span>${esc(m.excerpt)}</span></button>`,
          )
          .join('');
        response.textContent = 'Готовлю ответ локально. Отрывки уже можно открыть.';
        const context = matches.map((m, n) => `[${n + 1}] ${m.title}\n${m.excerpt}`).join('\n\n');
        const text = await daily94.ask('shelf', query, context, controller.signal);
        if (active()) {
          response.textContent = text;
          get('copy96').hidden = false;
        }
      } catch (err) {
        if (active()) response.textContent = err.message;
      } finally {
        if (active()) {
          get('askSubmit').disabled = false;
          get('stop96').hidden = true;
        }
      }
    });
    async function importList() {
      const lines = batch.value
        .split(/\r?\n/)
        .map((v) => v.trim())
        .filter(Boolean);
      if (!lines.length || lines.length > 30) return notify('Нужно от 1 до 30 непустых строк.');
      if (new TextEncoder().encode(JSON.stringify(lines)).length > 58000)
        return notify('Список слишком длинный. Разделите его на несколько частей.');
      adding = submit.disabled = batch.disabled = true;
      try {
        const { results } = await api('shelf/batch', {
          lines,
          tags: get('common').value,
          online: get('batchOnline').checked,
        });
        if (!alive()) return;
        const states = { new: 'Добавлено', duplicate: 'Уже есть', trash: 'В корзине', error: 'Ошибка' };
        const failed = results.filter((v) => v.state === 'error');
        const saved = results.filter((v) => v.state === 'new').length;
        batch.value = failed.map((v) => lines[v.line - 1]).join('\n');
        batchReport.innerHTML =
          `<summary>Добавлено · ${saved}   /   Повторы · ${results.length - saved - failed.length}   /   Ошибки · ${failed.length}</summary>` +
          results
            .map(
              (r) =>
                `<div>${r.line}. ${states[r.state]} — ${r.id ? `<button type="button" data-ref="${esc(r.id)}">${esc(lines[r.line - 1])}</button>` : esc(r.message)}</div>`,
            )
            .join('');
        batchReport.open = !!failed.length;
        batchReport.hidden = false;
        reset();
        await refresh();
      } finally {
        adding = submit.disabled = batch.disabled = false;
      }
    }
    for (const parent of [refs, batchReport])
      parent.onclick = guard(async (e) => {
        const btn = e.target.closest('[data-ref]');
        if (btn && !adding) await show(btn.dataset.ref);
      });
    form.addEventListener('paste', (e) => {
      if (e.target !== title && e.target !== url) return;
      const value = e.clipboardData.getData('text/plain').trim();
      if (!adding && value.includes('\n')) {
        e.preventDefault();
        pick('batch');
        batch.value = value;
        batch.focus();
      }
    });
    if (c.openAsk || c.question) {
      question.value = (c.question || '').slice(0, 500);
      toggleAsk(true);
    }

    invalidate();
    const photos = new Map();
    function revoke() {
      photos.forEach((u) => URL.revokeObjectURL(u));
      photos.clear();
    }
    async function thumbnails(node) {
      for (const image of node.querySelectorAll('img[data-photo]')) {
        if (!image.isConnected) return;
        try {
          const key = image.dataset.photo;
          const blob = await binary('shelf/' + key + '/image?preview=true');
          if (!image.isConnected) continue;
          if (!photos.has(key)) photos.set(key, URL.createObjectURL(blob));
          image.src = photos.get(key);
        } catch {
          image.alt = 'Миниатюра недоступна';
        }
      }
    }
    function pick(k) {
      if (adding) return;
      type = k;
      for (const n of Object.keys(kinds)) get(n).setAttribute('aria-pressed', String(n === k));
      url.hidden = k !== 'link';
      url.required = !url.hidden;
      get('drop').hidden = k !== 'image';
      get('network').hidden = k === 'image' || k === 'batch';
      get('bulk').hidden = k !== 'batch';
      title.hidden = k === 'batch';
      title.required = k === 'topic';
      title.disabled = k === 'image' && files.length > 1;
      title.placeholder = title.disabled
        ? 'У каждого снимка будет своё название'
        : k === 'topic'
          ? 'Что сохранить? Например, Raspberry Pi'
          : 'Название · можно оставить пустым';
      get('info').textContent = {
        batch:
          'До 30 строк. Mango прочитает публичные страницы. Без дополнительного поиска темы сохранятся как заметки.',
        topic: 'Без поиска можно сохранить тему и добавить заметку.',
        link: 'Mango прочитает доступный текст публичной страницы без входа.',
        image: 'PNG, JPEG, WebP до 12 МБ. Текст распознаётся в Mango. Запрос для поиска вы проверите в карточке.',
      }[k];
    }
    function choose(list) {
      if (!list?.length || adding) return;
      files = Array.from(list);
      get('filename').textContent = files.length === 1 ? files[0].name : 'Выбрано снимков — ' + files.length;
      pick('image');
    }
    for (const k of Object.keys(kinds))
      get(k).onclick = () => {
        pick(k);
        (k === 'batch' ? batch : k === 'link' ? url : k === 'image' ? get('drop') : title).focus();
      };
    get('drop').onclick = () => input.click();
    input.onchange = () => choose(input.files);
    form.ondragover = (e) => e.preventDefault();
    form.ondrop = (e) => {
      e.preventDefault();
      choose(e.dataTransfer.files);
    };
    const paste = (e) => {
      if (!home.hidden && e.clipboardData.files.length) {
        e.preventDefault();
        choose(e.clipboardData.files);
      }
    };
    document.addEventListener('paste', paste);
    const beforeUnload = (e) => {
      if (dirty() || adding) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    window.addEventListener('beforeunload', beforeUnload);
    cleanup = () => {
      clearTimeout(tick);
      clearTimeout(delay);
      assistant?.abort();
      cancel?.abort();
      revoke();
      document.removeEventListener('paste', paste);
      window.removeEventListener('beforeunload', beforeUnload);
    };
    title.oninput = () => {
      if (type === 'topic' && /^https?:\/\/\S+$/i.test(title.value.trim())) {
        url.value = title.value.trim();
        title.value = '';
        pick('link');
        url.focus();
      }
    };
    if (c.url) {
      url.value = c.url;
      title.value = (c.title || '').slice(0, 180);
    }
    pick(c.url ? 'link' : 'topic');
    if (c.file) choose([c.file]);
    form.onsubmit = guard(async (e) => {
      e.preventDefault();
      if (adding) return;
      if (type === 'batch') return importList();
      if (type === 'image' && !files.length) return input.click();
      adding = true;
      submit.disabled = true;
      const name = title.value.trim(),
        list = type === 'image' ? files.slice() : [null],
        errors = [],
        failed = [],
        results = [];
      try {
        for (const file of list) {
          submit.textContent =
            list.length > 1 ? `${results.length + failed.length + 1} из ${list.length}` : 'Сохраняю…';
          try {
            results.push(
              file
                ? await upload(file, list.length === 1 ? name : '')
                : await api('shelf', {
                    title: name,
                    url: type === 'link' ? url.value.trim() : '',
                    online: get('online').checked,
                  }),
            );
          } catch (err) {
            errors.push(err.message);
            failed.push(file);
          }
          if (!alive()) return;
        }
      } finally {
        adding = false;
        submit.disabled = false;
        submit.innerHTML = icon('plus') + 'На полку';
      }
      if (errors.length) {
        notify((list.length > 1 ? `Сохранено ${results.length} из ${list.length}. ` : '') + errors[0]);
        if (type === 'image') choose(failed);
      } else {
        title.value = '';
        url.value = '';
        if (type === 'image') {
          files = [];
          input.value = '';
          get('filename').textContent = 'Выберите, вставьте или перетащите снимки';
          pick(type);
        }
      }
      if (!results.length) return;
      reset();
      if (list.length === 1) {
        if (results[0].item.trashed) notify('Карточка в корзине. Её можно восстановить.');
        else if (results[0].duplicate) notify('Уже на полке. Открыта сохранённая карточка.');
        await show(results[0].item.id);
      } else await refresh();
    });
    function reset() {
      offset = 0;
      q.value = '';
      starred = false;
      stars.setAttribute('aria-pressed', 'false');
      get('kind').value = '';
      sort.value = 'new';
      selectedTag = '';
      tag.value = '';
      view = 'all';
      invalidate();
    }
    async function refresh() {
      if (!alive() || open) return;
      const id = ++version;
      try {
        const data = await api('shelf?' + new URLSearchParams({ ...filters(), offset }));
        if (id !== version || !alive() || open) return;
        if (offset && offset >= data.total) {
          offset = 0;
          return refresh();
        }
        buttons(data);
        get('meter').textContent = `Снимки и обзоры · ${data.used ? bytes(data.used) : '0 МБ'} из ${bytes(data.limit || 200*1024**2)}${data.available==null?'':data.available>0?' · Доступно '+bytes(data.available):' · Нет места для новых материалов'}`;
        get('count').textContent =
          (q.value || selectedTag || view !== 'all' || starred || get('kind').value
            ? 'Найдено'
            : 'Мои материалы') +
          ' · ' +
          data.total;
        get('status').textContent = data.pending ? 'В обработке · ' + data.pending : '';
        const html =
          data.items.map(tiles).join('') ||
          `<div class="s95-empty">${icon('shelf')}<h2>${data.count ? 'Совпадений нет' : 'Сохраните первую идею'}</h2><p>${data.count ? 'Попробуйте другие слова или снимите фильтры.' : 'Добавьте название, ссылку или скриншот. Здесь можно будет искать даже по тексту со снимков.'}</p>${button('sample', data.count ? 'Сбросить фильтры' : 'Пример · Practical Networking')}</div>`;
        if (signature !== html) {
          signature = html;
          revoke();
          grid.innerHTML = html;
          thumbnails(grid);
          if (get('sample'))
            get('sample').onclick = () => {
              if (data.count) {
                reset();
                refresh();
              } else {
                pick('topic');
                title.value = 'Practical Networking';
                title.focus();
              }
            };
        }
        get('pager').hidden = data.total <= 24;
        get('prev').disabled = !offset;
        get('next').disabled = offset + 24 >= data.total;
        get('page').textContent = `${offset + 1}–${offset + data.items.length} из ${data.total}`;
        if (data.pending) schedule(refresh);
      } catch (e) {
        if (alive() && !open && id === version) {
          get('status').textContent = e.message + ' Повторяю…';
          schedule(refresh, 5000);
        }
      }
    }
    grid.onclick = guard(async (e) => {
      const b = e.target.closest('[data-card]');
      if (b && !adding) await show(b.dataset.card);
    });
    q.oninput = () => {
      offset = 0;
      version++;
      invalidate();
      clearTimeout(delay);
      delay = setTimeout(refresh, 230);
    };
    stars.onclick = () => {
      starred = !starred;
      invalidate();
      stars.setAttribute('aria-pressed', String(starred));
      offset = 0;
      refresh();
    };
    stars.setAttribute('aria-pressed', 'false');
    get('kind').onchange = changed;
    for (const [k, n] of [
      ['prev', -24],
      ['next', 24],
    ])
      get(k).onclick = () => {
        offset += n;
        get('count').scrollIntoView();
        refresh();
      };
    function back(force = false) {
      if (!force && dirty() && !confirm('Закрыть карточку без сохранения правок?')) return;
      cancel?.abort();
      dirty = () => false;
      clearTimeout(tick);
      open = '';
      version++;
      detail.hidden = true;
      detail.innerHTML = '';
      detail.onclick = null;
      home.hidden = false;
      signature = '';
      refresh().then(() => window.scrollTo(0, pos));
    }
    async function show(id) {
      clearTimeout(tick);
      clearTimeout(delay);
      pos = window.scrollY;
      version++;
      open = id;
      home.hidden = true;
      detail.hidden = false;
      window.scrollTo(0, 0);
      detail.innerHTML = button('back', 'К полке', 'back') + '<p>Загружаю…</p>';
      get('back').onclick = () => back();
      try {
        const data = await api('shelf/' + id);
        if (alive() && open === id) render(data);
      } catch (e) {
        if (alive() && open === id) back(true);
        throw e;
      }
    }

    function render(initial) {
      let data = initial,
        item = data.item;
      const path = 'shelf/' + item.id,
        isImage = item.type === 'image';
      const controller = (cancel = new AbortController());
      const valid = () => alive() && !controller.signal.aborted;
      if (item.trashed) {
        detail.innerHTML = `${button('back', 'К полке', 'back')}<section class="d94-box s96-trash"><small>Корзина</small><h2>${esc(item.title)}</h2><p>${esc(item.note || item.preview)}</p>
          <p>Карточка сохранится здесь до восстановления или окончательного удаления.</p>
          <div class="d94-row">${button('restore', 'Восстановить', 'repeat', 'primary')}${button('purge', 'Удалить навсегда', 'trash')}</div></section>`;
        get('back').onclick = () => back();
        get('restore').onclick = guard(async () => {
          await api(path + '/move', { action: 'restore' });
          if (valid()) {
            reset();
            back(true);
            notify('Карточка возвращена на полку.');
          }
        });
        get('purge').onclick = guard(async () => {
          if (!confirm('Удалить карточку, все источники и оригинал навсегда? Отменить это действие нельзя.'))
            return;
          await api(path, null, 'DELETE');
          if (valid()) {
            invalidate();
            back(true);
          }
        });
        return;
      }
      detail.innerHTML = `<div class="d94-row">${button('back', 'К полке', 'back')}<span class="grow"></span>${button('export', 'Скачать текст', 'save')}</div>
      <div class="d94-box s95-edit">
        <div class="d94-row"><small>${kinds[item.type]} · ${time(item.created)}</small><span class="grow"></span><select id="s95-reading" aria-label="Статус чтения"><option value="unread">Новое</option><option value="later">На потом</option><option value="read">Прочитано</option></select>${button('pin', 'Избранное', 's95star')}</div>
        <label>Название<input id="s95-name" maxlength="180" value="${esc(item.title)}"></label>
        ${item.url ? dest(item.url, item.url) : ''}
        ${isImage ? `<div class="d94-row"><img data-photo="${item.id}" alt="Сохранённый снимок">${button('original', 'Скачать оригинал', 'save')}${button('layout', 'Снимок в код', 'layout')}</div>` : ''}
        <label>Заметка<textarea id="s95-note" rows="3" maxlength="4000" placeholder="Что важно запомнить?">${esc(item.note)}</textarea></label>
        <label>Метки<input id="s95-tags" maxlength="160" placeholder="Например, проекты, электроника" value="${esc(item.tags)}"></label>
        <div class="d94-row">${button('save', 'Сохранить правки', '', 'primary')}<small id="s95-saved" role="status"></small><span class="grow"></span>${button('remove', 'В корзину', 'trash')}</div>
      </div>
      <div class="s95-read" id="s95-read"></div>
      <form id="s95-find" class="d94-box"><h2>Поиск в интернете</h2>
        <div class="d94-row s95-input"><input aria-label="Запрос для поиска" id="s95-query" required maxlength="180" value="${esc(item.query || data.searched || item.title)}"><button id="s95-run" class="primary">${icon('search')}Найти</button></div>
        <small>Проверьте запрос. Поисковикам передаётся текст из этой строки. Не указывайте личные данные.</small>
        <div id="s95-message" role="status"></div>
      </form>
      <div id="s95-results"></div>
      <div id="s95-ai" class="d94-box"><div class="d94-row">${button('brief', 'Сводка ИИ', 'ai')}<small>Локальная модель · проверьте выводы по источникам</small></div><p id="s95-answer" role="status"></p><div id="s95-use" hidden>${button('insert', 'Добавить в заметку', 'plus')}</div></div>`;
      if(item.channel){
        get('find').hidden=true;
        documentButtons11(get('export').parentElement,item.title,()=>[
          item.note,data.text,...data.sources.map(r=>r.summary+' · '+r.url)
        ].filter(Boolean).join('\n\n'),release=>controller.signal.addEventListener('abort',release,{once:true}));
      }
      const name = get('name'),
        note = get('note'),
        tags = get('tags'),
        pin = get('pin'),
        save = get('save'),
        saved = get('saved'),
        query = get('query'),
        message = get('message'),
        ask = get('brief'),
        answer = get('answer'),
        use = get('use');
      let touched = false,
        asking = false;
      pin.setAttribute('aria-pressed', String(item.pinned));
      const fields = () => ({
        title: name.value.trim(),
        note: note.value.trim(),
        tags: tags.value.trim(),
        pinned: pin.getAttribute('aria-pressed') === 'true',
      });
      dirty = () => {
        const v = fields();
        return Object.keys(v).some((k) => v[k] !== item[k]);
      };
      const track = () => {
        saved.textContent = dirty() ? 'Есть правки' : '';
        save.disabled = !dirty();
      };
      query.oninput = () => (touched = true);
      name.oninput = () => {
        if (!touched) query.value = name.value;
        track();
      };
      note.oninput = tags.oninput = track;
      get('back').onclick = () => back();
      get('export').onclick = () => toFile({ ...data, item: fieldsWithUrl() });
      function fieldsWithUrl() {
        return { ...item, ...fields() };
      }
      async function persist() {
        if (!name.value.trim()) throw Error('Введите название.');
        save.disabled = true;
        try {
          const result = await api(path + '/edit', fields());
          if (!valid()) return;
          item = result;
          track();
          if (!dirty()) saved.textContent = 'Сохранено';
        } finally {
          if (valid()) save.disabled = !dirty();
        }
      }
      const reading = get('reading');
      reading.value = item.reading || 'unread';
      reading.onchange = guard(async () => {
        reading.disabled = true;
        try {
          await api(path + '/move', { action: reading.value });
          if (valid()) {
            item.reading = reading.value;
            notify('Статус чтения сохранён.');
          }
        } catch (err) {
          reading.value = item.reading || 'unread';
          throw err;
        } finally {
          reading.disabled = false;
        }
      });
      save.onclick = guard(persist);
      pin.onclick = guard(async () => {
        const edits = dirty();
        pin.setAttribute('aria-pressed', String(pin.getAttribute('aria-pressed') !== 'true'));
        track();
        if (!edits) await persist();
      });
      if (isImage) {
        thumbnails(detail);
        get('original').onclick = guard(() => download(path + '/image', item.filename || 'screenshot'));
        get('layout').onclick = guard(async () => {
          const blob = await binary(path + '/image');
          if (valid()) go('layout', { file: new File([blob], item.filename, { type: blob.type }) });
        });
      }
      get('remove').onclick = guard(async () => {
        if (dirty() && !confirm('Есть несохранённые правки. Переместить в корзину без них?')) return;
        await api(path + '/move', { action: 'trash' });
        if (valid()) {
          invalidate();
          back(true);
          notify('Карточка в корзине. Её можно восстановить.');
        }
      });
      detail.onclick = guard(async (e) => {
        const b = e.target.closest('[data-source]');
        if (!b) return;
        const url = b.dataset.source;
        await go('browser');
        if (mode === 'browser') await browser93.run(url);
      });
      function results() {
        const { text, sources, searched, searched_at } = data;
        get('read').innerHTML =
          `${text ? `<details ${isImage || item.channel ? 'open' : ''}><summary>${isImage ? 'Распознанный текст' : item.channel ? 'Обзор канала' : 'Текст страницы'} · ${text.length} зн.</summary><div class="s95-text">${esc(text)}</div>${button('copy', 'Копировать')}</details>` : ''}
        ${item.type !== 'topic' ? button('retry', isImage ? 'Распознать заново' : 'Обновить страницу', 'repeat') : ''}`;
        if (text) get('copy').onclick = guard(() => copy(text));
        if (get('retry')) get('retry').onclick = guard(() => search(false));
        get('results').innerHTML = sources.length
          ? `<div class="d94-row"><h2>Источники · ${sources.length}</h2><small>«${esc(searched)}» · ${time(searched_at)}</small></div>
        ${sources
          .map(
            (s, n) => `<article>
          <small>${n + 1} · ${esc(host(s.url))}</small>
          ${dest(s.url, s.title)}
          <p>${esc(s.summary)}</p>
          ${s.excerpt ? `<details><summary>Сохранённый фрагмент</summary><div class="s95-text">${esc(s.excerpt)}</div></details>` : ''}
        </article>`,
          )
          .join('')}`
          : '';
        get('ai').hidden = !text && !sources.length && !item.note;
        update();
      }
      function update() {
        const busy = pending(item);
        get('run').disabled = busy;
        if (get('retry')) get('retry').disabled = busy;
        ask.disabled = busy || asking;
        message.className = item.status === 'partial' ? 'warn' : '';
        message.textContent = busy ? item.message + '…' : item.message;
        if (busy) schedule(poll);
      }
      async function poll() {
        if (!valid()) return;
        try {
          const next = await api(path);
          if (!valid()) return;
          if (name.value === item.title) name.value = next.item.title;
          if (!touched) query.value = next.item.query || next.searched || name.value;
          data = next;
          item = data.item;
          if (pending(item)) update();
          else {
            results();
            track();
          }
        } catch (e) {
          if (valid()) {
            message.textContent = e.message + ' Повторяю…';
            schedule(poll, 5000);
          }
        }
      }
      async function search(online) {
        if (online && !query.value.trim()) throw Error('Введите запрос.');
        get('run').disabled = true;
        try {
          item = await api(path + '/find', { online, query: online ? query.value.trim() : '' });
          if (valid()) update();
        } finally {
          if (valid()) get('run').disabled = pending(item);
        }
      }
      get('find').onsubmit = guard(async (e) => {
        e.preventDefault();
        await search(true);
      });
      ask.onclick = guard(async () => {
        asking = ask.disabled = true;
        answer.textContent = 'Готовлю сводку…';
        use.hidden = true;
        const excerpts = data.sources.slice(0, 5).map((s, n) => {
          const snippet = [s.title, s.summary, s.excerpt?.split('\n\n')[0]]
            .filter(Boolean)
            .join(' ')
            .replace(/\s+/g, ' ');
          return '[' + (n + 1) + '] ' + snippet.slice(0, 480);
        });
        const context = [note.value.slice(0, 500), data.text.slice(0, excerpts.length ? 1400 : 5000), ...excerpts]
          .filter(Boolean)
          .join('\n\n');
        try {
          const text = await daily94.ask('summary', name.value.trim() || item.title, context, controller.signal);
          if (valid()) {
            answer.textContent = text;
            use.hidden = false;
          }
        } catch (e) {
          answer.textContent = e.message;
        } finally {
          asking = false;
          ask.disabled = pending(item);
        }
      });
      get('insert').onclick = () => {
        const s = [note.value, answer.textContent].filter(Boolean).join('\n\n');
        if (s.length > 4000) return notify('В заметке недостаточно места. Скопируйте нужный фрагмент.');
        note.value = s;
        track();
        note.focus();
        use.hidden = true;
      };
      results();
      track();
    }
    refresh();
  }
  return { mount, leave, dirty: () => dirty() };
})();
