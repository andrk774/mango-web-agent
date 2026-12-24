'use strict';
const network93 = (() => {
  const entity = (id) =>
    typeof id === 'string' && /^(camera|sensor|binary_sensor|device_tracker)\.[a-z0-9_]{1,65}$/.test(id);
  const labels = { up: 'На связи', down: 'Отключено', value: 'Показание', unknown: 'Нет данных' };
  const sources = {
    file: 'Снимок из файла',
    live: 'Home Assistant',
    demo: 'Пример · без подключения',
    '': 'Нет источника данных',
  };
  const clean = (s) =>
    String(s ?? '')
      .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/gu, ' ')
      .slice(0, 80);
  const date = (t) => (t ? new Date(t).toLocaleString('ru') : '—');
  // Presence, motion and lighting are not connectivity signals.
  function parse(items) {
    if (!Array.isArray(items)) throw Error('Нужен массив состояний Home Assistant.');
    const out = new Map();
    for (const item of items) {
      const id = item?.entity_id;
      if (!entity(id)) continue;
      if (out.has(id)) throw Error('В снимке повторяется идентификатор устройства.');
      if (out.size >= 1000) throw Error('До 1 000 устройств в одном снимке.');
      if (!item.error && !['string', 'number'].includes(typeof item.state))
        throw Error('У устройства нет состояния.');
      const a = item.attributes || {},
        camera = id.startsWith('camera.'),
        s = clean(item.state).trim();
      let status = 'unknown',
        detail = 'Нет показания';
      if (item.error)
        detail =
          item.error === 'access' ? 'Доступ закрыт' : item.error === 'missing' ? 'Не найдено' : 'Нет ответа';
      else if (s && !['unavailable', 'unknown'].includes(s)) {
        if (camera) {
          status = ['on', 'idle', 'streaming', 'recording'].includes(s)
            ? 'up'
            : s === 'off'
              ? 'down'
              : 'unknown';
          detail = s === 'streaming' ? 'Трансляция' : s === 'recording' ? 'Запись' : 'Камера';
        } else if (id.startsWith('binary_sensor.') && a.device_class === 'connectivity') {
          status = s === 'on' ? 'up' : s === 'off' ? 'down' : 'unknown';
          detail = 'Подключение';
        } else {
          status = 'value';
          detail = id.startsWith('device_tracker.')
            ? s === 'home'
              ? 'Дома'
              : 'Вне дома'
            : (s + ' ' + clean(a.unit_of_measurement).slice(0, 12)).trim();
        }
      }
      out.set(id, { id, camera, status, detail, name: clean(a.friendly_name) || id });
    }
    if (!out.size) throw Error('В файле нет камер, датчиков или трекеров Home Assistant.');
    return out;
  }
  const sample = (up) =>
    parse([
      {
        entity_id: 'binary_sensor.gateway',
        state: 'on',
        attributes: { device_class: 'connectivity', friendly_name: 'Домашний роутер' },
      },
      { entity_id: 'camera.entrance', state: 'idle', attributes: { friendly_name: 'Камера у входа' } },
      {
        entity_id: 'binary_sensor.office',
        state: up ? 'on' : 'off',
        attributes: { device_class: 'connectivity', friendly_name: 'Кабинет · Wi-Fi' },
      },
      {
        entity_id: 'sensor.hall',
        state: '22.4',
        attributes: { friendly_name: 'Гостиная', unit_of_measurement: '°C' },
      },
    ]);
  async function spreadsheet(sheets) {
    if (!window.JSZip) await p6Load('pptxgen.bundle.js');
    const { ns, rel, pack, xml } = officePackage9,
      base = ns + 'spreadsheetml/2006/main';
    const table = sheets
      .map(([name], i) => `<sheet name="${xml(name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
      .join('');
    const parts = sheets.map(([, rows], i) => {
      // Every imported value is literal text, including values beginning with '='.
      const body = rows
        .map(
          (row, n) =>
            `<row r="${n + 1}">${row
              .map(
                (v, j) =>
                  `<c r="${String.fromCharCode(65 + j)}${n + 1}" t="inlineStr"><is><t xml:space="preserve">${xml(String(v))}</t></is></c>`,
              )
              .join('')}</row>`,
        )
        .join('');
      return [
        'worksheets/sheet' + (i + 1),
        'worksheet',
        `<worksheet xmlns="${base}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="8" width="30" customWidth="1"/></cols><sheetData>${body}</sheetData><autoFilter ref="A1:${String.fromCharCode(64 + rows[0].length)}${rows.length}"/></worksheet>`,
      ];
    });
    return pack(false, [
      [
        'workbook',
        'sheet.main',
        `<workbook xmlns="${base}" xmlns:r="${rel}"><sheets>${table}</sheets></workbook>`,
      ],
      ...parts,
    ]);
  }

  function mount({ r, tab, button, showEntry, map, current, logs, online, editGuard }) {
    const root = r('monitor'),
      get = (k) => r('nw-' + k),
      b = (k, s, cls) => button('nw-' + k, s, cls);
    root.innerHTML = `<div class="nw-bar">
      <div><h2>Состояние сети</h2><small id="rt-nw-when" role="status"></small></div>
      <div class="row">${b('demo', 'Пример')}${b('open', 'Открыть JSON')}${b('connect', icon('routers') + 'Home Assistant', 'primary small')}</div>
    </div>
    <input type="file" id="rt-nw-file" accept=".json" hidden>
    <div id="rt-nw-setup" class="panel" hidden>
      <div class="row"><h3 class="grow">Подключение Home Assistant</h3>${b('hide', 'Закрыть')}</div>
      <p id="rt-nw-config" role="status"></p>
      <form id="rt-nw-auth" hidden autocomplete="off"><label>Код доступа Mango Network<input type="password" id="rt-nw-key" required minlength="16" maxlength="256" autocomplete="off"></label><button type="submit" class="primary">Подключить</button></form>
      <details><summary>Настройка своего сервера</summary>
      <p>На компьютере с доступом к Home Assistant задайте переменные окружения и перезапустите Mango. Облачный сервер не видит домашнюю сеть.</p>
      <ul><li><code>MANGO_HA_URL</code> — адрес HTTPS или <code>http://127.0.0.1:8123</code> на том же компьютере.</li>
      <li><code>MANGO_HA_TOKEN</code> — токен Home Assistant. Храните его только на сервере.</li>
      <li><code>MANGO_HA_ENTITIES</code> — до 32 разрешённых идентификаторов через запятую, например <code>camera.door,binary_sensor.router</code>.</li>
      <li><code>MANGO_HA_ACCESS</code> — отдельный случайный код доступа Mango Network от 16 символов. Вводите здесь только этот код на личном сервере.</li></ul></details>
    </div>
    <div class="nw-metrics" id="rt-nw-counts"></div>
    <div class="row" id="rt-nw-controls">
      ${b('refresh', icon('repeat') + 'Обновить')}${b('pause', 'Приостановить')}${b('disconnect', 'Отключить')}
      ${b('simulate', 'Изменить связь в примере')}
      <span class="grow"></span>${b('alerts', icon('monitor') + 'Уведомления')}
    </div>
    <div id="rt-nw-notice" role="status" hidden></div>
    <div id="rt-nw-player" hidden>
      <div class="row"><b id="rt-nw-title" class="grow"></b>${b('full', 'На весь экран')}${b('still', 'Сохранить кадр')}${b('stop', 'Остановить')}</div>
      <img id="rt-nw-image" alt="Кадр с выбранной камеры" hidden><span id="rt-nw-stream" role="status"></span>
    </div>
    <div class="nw-columns">
      <section class="panel">
        <div class="row"><h3 class="grow">Устройства</h3>${b('add', '+ Добавить')}${b('map', 'Карта')}</div>
        <div class="row nw-search"><input id="rt-nw-search" type="search" placeholder="Имя, адрес или комната" aria-label="Найти устройство">
        <select id="rt-nw-filter" aria-label="Фильтр состояний"><option value="">Все</option><option value="camera">Камеры</option><option value="up">На связи</option><option value="down">Отключены</option><option value="value">Датчики</option><option value="unknown">Нет данных</option></select></div>
        <div id="rt-nw-list"></div>${b('more', 'Показать ещё')}
        <details><summary>Откуда берутся состояния</summary><p>Чтобы связать устройство с картой, нажмите на его имя и укажите частный IP. Для связи используйте двоичный датчик класса connectivity. Выключенный свет, движение или отсутствие человека дома не считаются потерей связи.</p>
        <p>«Открыть JSON» читает снимок состояний Home Assistant на этом устройстве и сравнивает его с предыдущим файлом. Видео доступно только при прямом подключении. Файлы не обновляются в реальном времени.</p></details>
      </section>
      <section class="panel nw-events"><div class="row"><h3 class="grow">События</h3>${b('clear', 'Очистить', 'ghost small')}</div>
        <div id="rt-nw-events"></div>
        <label class="nw-check"><input id="rt-nw-keep" type="checkbox"> Хранить историю в браузере</label>
        <small>До 300 изменений. Без видео и IP-адресов.</small>
      </section>
    </div>
    <div class="panel nw-report"><div class="row"><h3 class="grow">Отчёт сети</h3>${b('pdf', 'PDF / печать')}${b('excel', 'Excel .xlsx')}</div>
      <p id="rt-nw-summary"></p>
      <div class="row">${b('journal', 'Открыть журнал')}${b('ai', icon('ai') + 'Разобрать с ИИ', 'primary small')}</div>
      <div id="rt-nw-answer" role="status"></div>
    </div>`;
    const historyKey = 'mango.network93.history';
    let items = new Map(),
      events = [],
      demoEvents = [],
      beforeDemo = null,
      source = '',
      sampled = 0,
      stale = false,
      alerts = false,
      cap = 40;
    let access = '',
      live = false,
      paused = false,
      timer,
      refresh,
      viewer,
      watching,
      active = false,
      destroyed = false;
    let generation = 0,
      analysis = 0,
      lastSummary = '',
      fileTask = 0,
      setupTask = 0;
    const ready = () => !destroyed && root.isConnected;
    function note(text = '') {
      get('notice').textContent = text;
      get('notice').hidden = !text;
    }
    const visibleEvents = () => (source === 'demo' ? demoEvents : events);
    function saveHistory() {
      if (!get('keep').checked) return;
      try {
        localStorage.setItem(historyKey, JSON.stringify(events));
      } catch {
        get('keep').checked = false;
        note('История не сохранена. Проверьте доступ к хранилищу браузера.');
      }
    }
    try {
      const raw = localStorage.getItem(historyKey);
      if (raw) {
        const loaded = JSON.parse(raw);
        events = loaded
          .slice(0, 300)
          .filter(
            (e) =>
              entity(e?.id) &&
              Number.isFinite(e.time) &&
              Object.hasOwn(labels, e.from) &&
              Object.hasOwn(labels, e.to) &&
              ['file', 'live'].includes(e.source),
          );
        get('keep').checked = true;
      }
    } catch {
      note('Не удалось открыть историю браузера.');
    }
    get('keep').onchange = () => {
      if (get('keep').checked) return saveHistory();
      if (!confirm('Удалить сохранённую историю с этого устройства? Текущие события останутся до выхода.')) {
        get('keep').checked = true;
        return;
      }
      try {
        localStorage.removeItem(historyKey);
      } catch {
        get('keep').checked = true;
        note('Не удалось очистить историю.');
      }
    };
    get('clear').onclick = () => {
      if (source === 'demo' || !events.length || !confirm('Убрать историю изменений из панели и браузера?'))
        return;
      events = [];
      saveHistory();
      render();
    };
    function badge(id, insideMonitor = false) {
      if (!id || (source === 'demo' && !insideMonitor)) return '';
      const item = items.get(id),
        status = stale || !item ? 'unknown' : item.status;
      const label = stale ? 'Устарело' : status === 'value' ? item.detail : labels[status];
      return `<span class="nw-pill nw-${status}">${esc(label)}</span>`;
    }
    function rows() {
      const seen = new Set(),
        data = (source === 'demo' ? [] : current().devices).map((d, index) => {
          const id = d.entity_id,
            item = items.get(id);
          if (id) seen.add(id);
          return {
            ...item,
            id,
            index,
            name: d.name || item?.name || d.ip,
            ip: d.ip,
            room: d.room,
            camera: id?.startsWith('camera.'),
            role: d.role,
            status: stale || !item ? 'unknown' : item.status,
          };
        });
      for (const item of items.values())
        if (!seen.has(item.id)) data.push({ ...item, status: stale ? 'unknown' : item.status, index: -1 });
      return data;
    }
    function showList(data = rows()) {
      const kind = get('filter').value,
        q = get('search').value.trim().toLowerCase();
      const filtered = data.filter(
        (d) =>
          (kind === 'camera' ? d.camera : !kind || kind === d.status) &&
          [d.name, d.id, d.ip, d.room].join(' ').toLowerCase().includes(q),
      );
      get('list').innerHTML =
        filtered
          .slice(0, cap)
          .map((d) => {
            const detail = [d.room, d.ip, d.id || 'Без привязки', d.status !== 'value' && !stale && d.detail]
              .filter(Boolean)
              .join(' · ');
            const view = d.camera && live && !stale && d.status === 'up' && items.has(d.id);
            return `<div class="nw-device"><span class="n8-glyph">${icon(d.camera ? 'video' : d.role && d.role !== 'client' ? 'routers' : d.status === 'value' ? 'diagnostics' : 'box')}</span>
        <button class="ghost nw-name" ${source === 'demo' ? 'disabled' : ''} data-nw-index="${d.index}" data-entity="${esc(d.id)}" type="button" title="${source === 'demo' ? 'Пример' : d.index < 0 ? 'Привязать к карте' : 'Изменить устройство'}"><b>${esc(d.name)}</b><small>${esc(detail)}</small></button>
        <div class="nw-state">${d.id ? badge(d.id, true) : '<small>Нет данных</small>'}
        ${view ? `<button class="small" data-nw-view="${esc(d.id)}" type="button">Смотреть</button>` : ''}</div></div>`;
          })
          .join('') ||
        (data.length
          ? '<p>Нет совпадений. Измените фильтр.</p>'
          : `<div class="nw-empty">${icon('routers')}<b>Добавьте свои устройства</b>
        <p>Подключите Home Assistant или посмотрите на примере, как меняется связь с точкой Wi-Fi.</p>${b('example', 'Посмотреть пример', 'small')}</div>`);
      get('more').hidden = filtered.length <= cap;
    }
    function counts(data) {
      const count = (v) => data.filter((d) => d.status === v).length;
      return [data.length, count('up'), count('down'), data.filter((d) => d.camera).length];
    }
    function render() {
      const data = rows();
      get('counts').innerHTML = counts(data)
        .map(
          (n, i) =>
            `<div><small>${['Всего', 'На связи', 'Отключено', 'Камеры'][i]}</small><strong>${n}</strong></div>`,
        )
        .join('');
      const mode = live
        ? paused
          ? 'Пауза'
          : 'Обновление каждые 30 с'
        : source === 'live'
          ? 'Остановлено'
          : '';
      get('when').textContent = [
        sources[source],
        mode,
        stale ? 'Данные устарели' : '',
        sampled ? date(sampled) : '',
      ]
        .filter(Boolean)
        .join(' · ');
      for (const k of ['refresh', 'pause', 'disconnect', 'alerts']) get(k).hidden = !live;
      get('refresh').disabled = !!refresh || paused;
      get('pause').textContent = paused ? 'Продолжить' : 'Приостановить';
      get('connect').hidden = !online || live;
      get('simulate').hidden = source !== 'demo';
      const demo = source === 'demo';
      get('demo').hidden = live;
      get('demo').textContent = demo ? 'Закрыть пример' : 'Пример';
      for (const k of ['add', 'map', 'clear', 'journal']) get(k).hidden = demo;
      get('keep').closest('label').hidden = demo;
      get('keep').closest('label').nextElementSibling.hidden = demo;
      get('list').parentElement.querySelector('details').hidden = demo;
      get('open').hidden = live;
      get('clear').disabled = !events.length;
      get('ai').hidden = !online;
      get('events').innerHTML =
        visibleEvents()
          .slice(0, 40)
          .map(
            (e) => `<div class="nw-event nw-${e.to}"><b>${esc(e.id)}</b>
        <span>${esc(labels[e.from])} → ${esc(labels[e.to])}</span><small>${sources[e.source]} · ${date(e.time)}</small></div>`,
          )
          .join('') || '<p>Здесь появятся изменения после следующего обновления.</p>';
      r('entities').innerHTML = demo
        ? ''
        : Array.from(items.keys(), (id) => `<option value="${id}"></option>`).join('');
      showList(data);
      updateLogs();
    }
    function updateLogs() {
      const [total, up, down, cameras] = counts(rows()),
        log = source === 'demo' ? null : logs();
      const summary = [
        sources[source],
        stale ? 'Данные устарели.' : '',
        `Устройств ${total}, на связи ${up}, отключено ${down}, камер ${cameras}.`,
        `В истории ${visibleEvents().filter((e) => e.source === source && e.to === 'down').length} отключений для этого типа источника.`,
        log
          ? `Журнал${log.demo ? ' (пример)' : ''} · ошибок ${log.levels.critical}, предупреждений ${log.levels.warning}. DNS ${log.categories.dns}, DHCP ${log.categories.dhcp}, Wi-Fi ${log.categories.wifi}, линия ${log.categories.line}.`
          : 'Журнал роутера не загружен.',
      ]
        .filter(Boolean)
        .join(' ');
      get('summary').textContent = summary;
      if (lastSummary !== summary) {
        lastSummary = summary;
        analysis++;
        get('answer').textContent = '';
        get('ai').disabled = !total && !log;
      }
      get('excel').disabled = get('pdf').disabled = !total && !visibleEvents().length && !log;
    }
    function observe(next, kind) {
      const now = Date.now(),
        changes = [];
      if (kind === source)
        for (const d of next.values()) {
          const old = items.get(d.id);
          if (old && d.status !== old.status)
            changes.push({ id: d.id, from: old.status, to: d.status, time: now, source: kind });
        }
      if (kind !== 'demo') {
        demoEvents = [];
        beforeDemo = null;
      }
      if (changes.length) {
        if (kind === 'demo') demoEvents = [...changes, ...demoEvents].slice(0, 300);
        else {
          events = [...changes, ...events].slice(0, 300);
          saveHistory();
        }
      }
      if (watching && (kind !== 'live' || next.get(watching)?.status !== 'up')) stopVideo();
      source = kind;
      items = next;
      sampled = now;
      stale = false;
      const lost = changes.filter((e) => e.from === 'up' && e.to === 'down').length;
      const back = changes.filter((e) => e.from === 'down' && e.to === 'up').length;
      if (lost || back) {
        const title = [lost ? 'Отключено · ' + lost : '', back ? 'Снова на связи · ' + back : '']
          .filter(Boolean)
          .join('   ');
        note(`${sources[kind]} · ${title} · ${date(now)}`);
        if (kind === 'live' && alerts && window.Notification?.permission === 'granted') {
          try {
            new Notification('Mango Network', { body: title, tag: 'mango-network' });
          } catch {
            note(title + ' · Системные уведомления недоступны.');
          }
        }
      } else if (Array.from(next.values()).some((d) => d.status === 'unknown'))
        note('Часть устройств не передала показания.');
      else note();
      render();
      map();
    }
    function stopVideo() {
      viewer?.abort();
      viewer = watching = null;
      if (document.fullscreenElement === get('player')) document.exitFullscreen().catch(() => {});
      get('player').hidden = true;
      get('image').removeAttribute('src');
      get('image').hidden = true;
      get('stream').textContent = '';
      get('still').disabled = true;
    }
    function disconnect() {
      generation++;
      fileTask++;
      setupTask++;
      clearTimeout(timer);
      refresh?.abort();
      refresh = null;
      access = '';
      live = paused = false;
      get('key').value = '';
      get('setup').hidden = true;
      stopVideo();
      stale = source === 'live';
    }
    function reset() {
      disconnect();
      analysis++;
      items.clear();
      source = '';
      demoEvents = [];
      beforeDemo = null;
      sampled = 0;
      stale = false;
      cap = 40;
      get('filter').value = get('search').value = '';
      get('answer').textContent = lastSummary = '';
      note();
    }
    async function post(path, payload, signal) {
      const res = await fetch('api/plugins/routers/home/' + path, {
        method: 'POST',
        headers: { 'X-Mango': '1', 'Content-Type': 'application/json' },
        cache: 'no-store',
        redirect: 'error',
        signal,
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const msg = (await res.json().catch(() => null))?.detail;
        const err = Error(typeof msg === 'string' ? msg : 'Сервер Mango временно недоступен.');
        err.terminal = [403, 409, 429].includes(res.status);
        throw err;
      }
      return res;
    }
    async function poll() {
      if (!live || paused || refresh || !ready()) return;
      clearTimeout(timer);
      const ticket = generation,
        ctrl = (refresh = new AbortController());
      const timeout = setTimeout(() => ctrl.abort(), 16000);
      get('refresh').disabled = true;
      try {
        const result = await (await post('states', { access }, ctrl.signal)).json();
        if (ready() && ticket === generation) observe(parse(result.items), 'live');
      } catch (e) {
        if (!ready() || ticket !== generation) return;
        stale = true;
        stopVideo();
        if (e.terminal) disconnect();
        note(
          (e instanceof TypeError || e.name === 'AbortError' ? 'Нет ответа от Mango.' : e.message) +
            (live ? ' Повтор через 30 секунд.' : ''),
        );
        map();
      } finally {
        clearTimeout(timeout);
        if (ticket === generation && ready()) {
          refresh = null;
          if (live && !paused) timer = setTimeout(poll, 30000);
        }
        if (ready()) render();
      }
    }
    get('connect').onclick = async () => {
      const ticket = ++setupTask;
      get('setup').hidden = false;
      get('auth').hidden = true;
      get('config').textContent = 'Проверяем настройки сервера…';
      try {
        const { configured } = await api('plugins/routers/home/status');
        if (ticket !== setupTask || !ready()) return;
        const allow =
          configured &&
          (location.protocol === 'https:' || ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname));
        get('config').textContent = !configured
          ? 'На этом сервере подключение не настроено. Здесь можно открыть JSON со своими состояниями.'
          : !allow
            ? 'Откройте Mango по HTTPS или через localhost.'
            : 'Обновление каждые 30 секунд, пока открыт модуль. Код хранится в памяти до отключения.';
        get('auth').hidden = !allow;
        get('setup').querySelector('details').open = !configured;
        if (allow) get('key').focus();
      } catch {
        if (ticket === setupTask) get('config').textContent = 'Сервер Mango недоступен. Попробуйте позже.';
      }
    };
    get('hide').onclick = () => {
      setupTask++;
      get('setup').hidden = true;
      get('key').value = '';
    };
    get('auth').onsubmit = (e) => {
      e.preventDefault();
      if (get('auth').hidden || !online) return;
      const code = get('key').value;
      reset();
      live = true;
      access = code;
      source = 'live';
      note('Запрашиваем состояния…');
      render();
      map();
      poll();
    };
    get('disconnect').onclick = () => {
      disconnect();
      note('Обновление остановлено. Последний снимок остался в этой вкладке.');
      render();
      map();
    };
    get('pause').onclick = () => {
      paused = !paused;
      if (paused) {
        generation++;
        clearTimeout(timer);
        refresh?.abort();
        refresh = null;
        stale = true;
        stopVideo();
        map();
      } else poll();
      render();
    };
    get('refresh').onclick = poll;
    get('alerts').onclick = async () => {
      if (alerts) alerts = false;
      else {
        try {
          alerts = window.Notification && (await Notification.requestPermission()) === 'granted';
        } catch {
          alerts = false;
        }
      }
      get('alerts').innerHTML = icon('monitor') + (alerts ? 'Уведомления включены' : 'Уведомления');
      note(
        alerts
          ? 'Mango сообщит об отключениях и восстановлении связи, пока открыт модуль.'
          : 'Изменения видны в панели. Системные уведомления отключены.',
      );
    };
    get('open').onclick = () => get('file').click();
    get('file').onchange = async (e) => {
      const f = e.target.files[0];
      e.target.value = '';
      if (!f || live) return;
      const ticket = ++fileTask;
      try {
        if (f.size > 2097152) throw Error('Размер JSON не должен превышать 2 МиБ.');
        const text = await f.text();
        if (ticket !== fileTask || !ready()) return;
        const parsed = parse(JSON.parse(text));
        get('hide').click();
        observe(parsed, 'file');
      } catch (err) {
        if (ticket === fileTask)
          note(err instanceof SyntaxError ? 'Не удалось прочитать JSON. Проверьте файл.' : err.message);
      }
    };
    get('demo').onclick = () => {
      if (live) return;
      if (source === 'demo') {
        const previous = beforeDemo;
        reset();
        if (previous) ({ source, items, sampled, stale } = previous);
        render();
        map();
        return;
      }
      const previous = { source, items: new Map(items), sampled, stale };
      reset();
      beforeDemo = previous;
      observe(sample(true), 'demo');
      observe(sample(false), 'demo');
    };
    get('simulate').onclick = () => {
      if (source === 'demo') observe(sample(items.get('binary_sensor.office').status === 'down'), 'demo');
    };
    get('add').onclick = () => showEntry();
    get('map').onclick = () => tab('map');
    get('journal').onclick = () => tab('events');
    get('search').oninput = get('filter').onchange = () => {
      cap = 40;
      showList();
    };
    get('more').onclick = () => {
      cap += 40;
      showList();
    };
    get('list').onclick = (e) => {
      const target = e.target.closest('button');
      if (!target) return;
      const { nwIndex, nwView, entity } = target.dataset;
      if (nwView) return view(nwView);
      if (target.id === 'rt-nw-example') return get('demo').click();
      if (nwIndex == null || !editGuard()) return;
      showEntry(+nwIndex);
      if (+nwIndex < 0 && items.has(entity)) {
        const form = r('entry');
        form.elements.namedItem('entity_id').value = entity;
        form.elements.namedItem('name').value = items.get(entity).name;
        form.dispatchEvent(new Event('input'));
        form.elements.namedItem('ip').focus();
      }
    };
    get('stop').onclick = stopVideo;
    get('full').onclick = async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await get('player').requestFullscreen();
      } catch {
        note('Полноэкранный режим недоступен в этом браузере.');
      }
    };
    get('still').onclick = () => {
      if (!watching || get('image').hidden) return;
      const a = document.createElement('a');
      a.href = get('image').src;
      a.download = 'Mango-camera-' + Date.now() + '.jpg';
      a.click();
    };
    async function view(id) {
      const d = items.get(id);
      if (!live || stale || !d?.camera || d.status !== 'up' || !active) return;
      stopVideo();
      watching = id;
      const ctrl = (viewer = new AbortController()),
        img = get('image');
      get('title').textContent = d.name;
      get('player').hidden = false;
      get('stream').textContent = 'Подключение к камере…';
      get('player').scrollIntoView({ block: 'nearest' });
      try {
        const res = await post('view', { access, entity: id }, ctrl.signal);
        if (!res.headers.get('content-type')?.startsWith('application/x-ndjson'))
          throw Error('Проверьте доступ к Mango.');
        const reader = res.body.getReader(),
          decoder = new TextDecoder();
        let tail = '';
        while (viewer === ctrl) {
          const { value, done } = await reader.read();
          if (done || viewer !== ctrl) break;
          const lines = (tail + decoder.decode(value, { stream: true })).split('\n');
          tail = lines.pop();
          if (tail.length > 3000000) throw Error('Слишком большой кадр.');
          for (const line of lines) {
            if (!line) continue;
            const event = JSON.parse(line);
            if (event.error) throw Error(event.error);
            if (typeof event.jpeg !== 'string' || !event.jpeg.startsWith('/9j/'))
              throw Error('Кадр недоступен.');
            img.src = 'data:image/jpeg;base64,' + event.jpeg;
            img.hidden = false;
            get('still').disabled = false;
            get('stream').textContent = 'MJPEG · ' + new Date().toLocaleTimeString('ru');
          }
        }
        if (viewer === ctrl) throw Error('Трансляция завершена.');
      } catch (err) {
        if (viewer === ctrl) {
          stopVideo();
          note(err instanceof TypeError ? 'Нет связи с камерой.' : err.message);
        }
      }
    }
    const hideVideo = () => {
      if (document.hidden) stopVideo();
    };
    document.addEventListener('visibilitychange', hideVideo);
    get('ai').onclick = async () => {
      const text = lastSummary;
      if (!online || !confirm('Передать модели Mango только эту сводку?\n\n' + text)) return;
      const id = ++analysis;
      get('ai').disabled = true;
      get('answer').textContent = 'Анализируем сводку…';
      try {
        const result = await api('plugins/ai/ask', {
          question:
            'Кратко по-русски объясни состояние домашней сети. Отдели факты из сводки от предположений. Предложи владельцу две проверки связи и питания. Не делай выводов о причинах без данных.',
          text,
        });
        if (id === analysis) get('answer').textContent = result.answer;
      } catch (err) {
        if (id === analysis) get('answer').textContent = err.message;
      } finally {
        if (id === analysis) get('ai').disabled = false;
      }
    };
    function report() {
      const devices = rows().map((d) => [
        d.name,
        d.ip || '',
        d.room || '',
        d.id || '',
        labels[d.status],
        stale ? 'Устарело' : d.detail || '',
      ]);
      return [
        [
          'Сводка',
          [
            ['Показатель', 'Значение'],
            ['Создано', date(Date.now())],
            ['Источник', sources[source]],
            ['Обновлено', date(sampled)],
            ['Состояние', lastSummary],
          ],
        ],
        ['Устройства', [['Название', 'IPv4', 'Комната', 'Home Assistant', 'Состояние', 'Детали'], ...devices]],
        [
          'События',
          [
            ['Время наблюдения', 'Источник', 'Устройство', 'Было', 'Стало'],
            ...visibleEvents().map((e) => [
              date(e.time),
              sources[e.source],
              e.id,
              labels[e.from],
              labels[e.to],
            ]),
          ],
        ],
      ];
    }
    get('excel').onclick = async () => {
      if (!editGuard()) return;
      get('excel').disabled = true;
      try {
        mvDownload(await spreadsheet(report()), 'Mango-Network.xlsx');
      } catch {
        note('Не удалось сформировать Excel. Проверьте загрузку модуля Office.');
      } finally {
        get('excel').disabled = false;
      }
    };
    get('pdf').onclick = () => {
      if (!editGuard()) return;
      r('paper').innerHTML =
        '<h1>Mango Network</h1>' +
        report()
          .map(
            ([title, rows]) =>
              `<h2>${title}</h2><table>${rows.map((row) => '<tr>' + row.map((v) => '<td>' + esc(v) + '</td>').join('') + '</tr>').join('')}</table>`,
          )
          .join('');
      window.print();
    };
    return {
      render,
      reset,
      badge,
      updateLogs,
      selectTab(k) {
        active = k === 'monitor';
        root.closest('#router7').classList.toggle('nw-selected', active);
        if (!active) stopVideo();
      },
      destroy() {
        destroyed = true;
        document.removeEventListener('visibilitychange', hideVideo);
        reset();
      },
    };
  }
  return { mount, entity, parse };
})();
