'use strict';

// The inventory is a document in memory. Only data typed here or selected via File is used.
const routerInventory7 = (() => {
  const fields = ['name', 'ip', 'mac', 'role', 'allocation', 'channel', 'rssi', ...net8.fields];
  const roles = { client: 'Устройство', router: 'Роутер', ap: 'Точка доступа' };
  const allocations = { '': 'Не указано', dhcp: 'DHCP', static: 'Вручную', reserved: 'Резерв DHCP' };
  const aliases = new Map(
    Object.entries({
      имя: 'name',
      устройство: 'name',
      название: 'name',
      hostname: 'name',
      'host name': 'name',
      'device name': 'name',
      'ip address': 'ip',
      'ip-адрес': 'ip',
      ipv4: 'ip',
      'mac address': 'mac',
      'mac-адрес': 'mac',
      роль: 'role',
      канал: 'channel',
      сигнал: 'rssi',
      'выдача ip': 'allocation',
    }),
  );
  function ipv4(value) {
    const parts = value.split('.');
    if (parts.length !== 4 || parts.some((s) => !/^(0|[1-9]\d{0,2})$/.test(s) || +s > 255))
      throw Error('Проверьте формат IPv4.');
    const [a, b] = parts.map(Number);
    if (!(a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)))
      throw Error('Укажите частный IPv4 домашней сети.');
    return parts.reduce((n, x) => 256 * n + Number(x), 0);
  }
  function number(value, min, max, label) {
    if (!/^-?\d+$/.test(value) || +value < min || +value > max) throw Error(`${label} от ${min} до ${max}.`);
    return +value;
  }
  function plain(v) {
    if (v == null) return '';
    if (typeof v !== 'string' && typeof v !== 'number') throw Error('Недопустимое значение поля.');
    return String(v).trim();
  }
  function device(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input))
      throw Error('Ожидается запись об устройстве.');
    const canonical = net8.aliases(input);
    const data = Object.fromEntries(fields.map((k) => [k, plain(canonical[k])]));
    if (input.photo) data.photo = net8.photo(input.photo);
    net8.attributes(data);
    ipv4(data.ip);
    if (data.name.length > 80 || /[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u.test(data.name))
      throw Error('Допустимое имя содержит до 80 символов в одной строке.');
    if (data.mac) {
      if (!/^(?:[0-9a-f]{12}|[0-9a-f]{2}([:-])[0-9a-f]{2}(?:\1[0-9a-f]{2}){4})$/i.test(data.mac))
        throw Error('Проверьте MAC-адрес. Пример 02:00:00:00:00:01.');
      data.mac = data.mac.replace(/[:-]/g, '').toUpperCase().match(/../g).join(':');
    }
    data.role ||= 'client';
    if (!Object.hasOwn(roles, data.role) || !Object.hasOwn(allocations, data.allocation))
      throw Error('Проверьте роль и способ выдачи IP по образцу CSV.');
    if (data.channel !== '') data.channel = number(data.channel, 1, 13, 'Канал 2,4 ГГц');
    if (data.rssi !== '') data.rssi = number(data.rssi, -120, -1, 'Сигнал в дБм');
    if (data.role === 'client' && (data.channel !== '' || data.rssi !== ''))
      throw Error('Для параметров Wi-Fi выберите роутер или точку доступа.');
    if (data.rssi !== '' && data.channel === '') throw Error('Укажите канал для измерения Wi-Fi.');
    return data;
  }
  function network(input) {
    const gateway = plain(input.gateway),
      start = plain(input.start),
      end = plain(input.end);
    const g = ipv4(gateway),
      prefix = number(
        plain(input.prefix),
        g >= ipv4('192.168.0.0') ? 16 : g >= ipv4('172.16.0.0') ? 12 : 8,
        30,
        'Префикс',
      );
    const size = 2 ** (32 - prefix),
      base = Math.floor(g / size) * size,
      last = base + size - 1;
    if (g === base || g === last)
      throw Error('Адрес сети или широковещательный адрес не подходит для шлюза.');
    if (start || end) {
      if (!start || !end) throw Error('Укажите обе границы DHCP или оставьте их пустыми.');
      const a = ipv4(start),
        b = ipv4(end);
      if (a <= base || b >= last || a > b)
        throw Error(
          'Границы DHCP должны идти по возрастанию в подсети шлюза. Исключите адрес сети и широковещательный адрес.',
        );
      if (a <= g && g <= b) throw Error('Исключите шлюз из диапазона DHCP.');
    }
    return { gateway, prefix, start, end };
  }
  function parse(text) {
    const s = text.replace(/^\uFEFF/, '').replace(/^[\r\n]+|[\r\n]+$/g, '');
    let rows,
      lan = null;
    if (/^\s*[\[{]/.test(s)) {
      let obj;
      try {
        obj = JSON.parse(s);
      } catch {
        throw Error('Не удалось разобрать JSON. Проверьте формат списка.');
      }
      if (Array.isArray(obj)) rows = obj;
      else {
        if (obj.format && !['mango-router/1', 'mango-router/2'].includes(obj.format))
          throw Error('Версия файла не поддерживается.');
        rows = obj.devices ?? obj.clients ?? obj.leases;
        if (obj.lan != null) lan = network(obj.lan);
      }
    } else if (/^\d+\s+[A-Fa-f\d:]{17}\s+[\d.]+\s+/.test(s)) {
      rows = net8.leases(s);
    } else {
      const delimiter = s.split(/[\n\r]/, 1)[0].match(/[\t;,]/)?.[0] || ',';
      const [header, ...body] = p6Parse(s, delimiter);
      const keys = (header || []).map((v) => v.trim().toLowerCase()).map((k) => aliases.get(k) || k);
      const known = keys
        .map((k) => Object.keys(net8.aliases({ [k]: '1' }))[0] || k)
        .filter((k) => fields.includes(k));
      if (!known.includes('ip') || new Set(known).size !== known.length)
        throw Error('Нужна таблица с колонкой ip и без повторяющихся заголовков.');
      rows = body
        .filter((r) => r.some((c) => c.trim()))
        .map((r, i) => {
          if (r.length !== keys.length) throw Error(`Строка ${i + 2}. Число полей отличается от заголовка.`);
          return Object.fromEntries(keys.map((k, j) => [k, r[j]]));
        });
    }
    if (!Array.isArray(rows) || (!rows.length && !lan) || rows.length > 1000)
      throw Error('Нужен список до 1 000 устройств или снимок Mango с настройками сети.');
    const entities = new Set();
    return {
      lan,
      devices: rows.map((r, i) => {
        try {
          const item = device(r);
          if (item.entity_id && entities.has(item.entity_id)) throw Error('Повтор сущности Home Assistant.');
          entities.add(item.entity_id);
          return item;
        } catch (e) {
          throw Error(`Запись ${i + 1}. ${e.message}`);
        }
      }),
    };
  }
  function csv(rows) {
    const safe = (v) => (typeof v === 'string' && /^[=+\-@＝＋－＠]/u.test(v) ? "'" + v : v);
    return '\uFEFF' + p6Csv([fields, ...rows.map((d) => fields.map((k) => safe(d[k])))]);
  }
  function counts(rows, key) {
    const out = new Map();
    for (const d of rows) if (d[key]) out.set(d[key], (out.get(d[key]) || 0) + 1);
    return out;
  }
  function check({ devices, lan }) {
    const ips = counts(devices, 'ip'),
      macs = counts(devices, 'mac');
    const size = lan && 2 ** (32 - lan.prefix);
    const base = lan && Math.floor(ipv4(lan.gateway) / size) * size;
    const first = lan?.start && ipv4(lan.start),
      last = lan?.end && ipv4(lan.end);
    const used = new Set();
    const { flags } = net8.topology(devices);
    const warnings = devices.map((d, i) => {
      const notes = flags[i];
      if (ips.get(d.ip) > 1) notes.push('Повтор IP');
      if (macs.get(d.mac) > 1) notes.push('Повтор MAC');
      if (lan) {
        const addr = ipv4(d.ip);
        if (addr < base || addr >= base + size) notes.push('Вне подсети');
        else if (addr === base || addr === base + size - 1) notes.push('Служебный адрес');
        if (d.ip === lan.gateway && d.role !== 'router') notes.push('Адрес шлюза');
        if (first) {
          if (addr >= first && addr <= last) {
            used.add(addr);
            if (d.allocation === 'static') notes.push('Ручной IP в пуле DHCP');
          } else if (d.allocation === 'dhcp') notes.push('Вне пула DHCP');
        }
      }
      return notes;
    });
    return { warnings, used: used.size, total: first ? last - first + 1 : 0 };
  }
  function wifi(rows) {
    const radios = rows.filter((d) => d.channel !== '');
    const measured = radios.filter((d) => d.rssi !== '');
    // Approximate overlap of 20 MHz channels, weighted by relative power.
    const strongest = Math.max(...measured.map((d) => d.rssi));
    const bars = [1, 6, 11].map((ch) => ({
      ch,
      weight: measured.reduce(
        (sum, d) => sum + Math.max(0, 1 - Math.abs(d.channel - ch) / 4) * 10 ** ((d.rssi - strongest) / 10),
        0,
      ),
    }));
    const peak = Math.max(...bars.map((b) => b.weight));
    const low = Math.min(...bars.map((b) => b.weight));
    return {
      radios,
      measured: measured.length,
      bars: bars.map((b) => ({ ...b, percent: peak ? Math.round((100 * b.weight) / peak) : 0 })),
      best: bars.filter((b) => b.weight === low).map((b) => b.ch),
    };
  }
  function compare(before, after) {
    function index(rows) {
      const map = new Map();
      for (const d of rows) {
        const key = d.mac || d.ip;
        if (map.has(key))
          throw Error(
            'Сравнение неоднозначно. Устраните повторы MAC и повторы IP у строк без MAC в обоих списках.',
          );
        map.set(key, d);
      }
      return map;
    }
    const a = index(before.devices),
      b = index(after.devices);
    const lines = [];
    const names = ['Имя', 'IP', 'MAC', 'Роль', 'Адресация', 'Канал', 'Сигнал', ...net8.labels];
    const printable = (k, v) =>
      k === 'role' ? roles[v] : k === 'allocation' ? allocations[v] : v === '' ? '—' : v;
    for (const [key, d] of b) {
      const old = a.get(key);
      if (!old) lines.push(['Добавлено', d.name || d.ip, [d.ip, d.mac].filter(Boolean).join(' · ')]);
      else {
        const changes = fields.flatMap((k, i) =>
          d[k] === old[k] ? [] : [`${names[i]}  ${printable(k, old[k])} → ${printable(k, d[k])}`],
        );
        if (changes.length) lines.push(['Изменено', d.name || d.ip, changes.join(' · ')]);
      }
    }
    for (const [key, d] of a)
      if (!b.has(key)) lines.push(['Убрано', d.name || d.ip, [d.ip, d.mac].filter(Boolean).join(' · ')]);
    if (before.lan && after.lan) {
      const label = (n) => `${n.gateway}/${n.prefix} · ${n.start ? n.start + ' – ' + n.end : 'без пула'}`;
      if (label(before.lan) !== label(after.lan))
        lines.push(['Изменено', 'Сеть и DHCP', label(before.lan) + ' → ' + label(after.lan)]);
    }
    return lines;
  }
  return { fields, roles, allocations, device, network, parse, csv, check, wifi, compare, ipv4 };
})();

function mangoRouter7(root, monitorFirst = false) {
  const R = routerInventory7;
  const blank = () => ({ devices: [], lan: null });
  let doc = blank(),
    previous = null,
    modified = false,
    demo = false,
    edit = -1,
    revision = 0;
  let draft = false,
    lanDraft = false,
    shown = 50,
    report = '';
  const dirty = () => modified || draft || lanDraft;
  p6Dirty = dirty;
  p6Cleanup = () => {
    revision++;
    doc = blank();
    previous = null;
    extra.destroy();
  };
  const button = (id, text, cls = 'small') =>
    `<button type="button" id="rt-${id}" class="${cls}">${text}</button>`;
  const choices = (obj) =>
    Object.entries(obj)
      .map(([value, label]) => `<option value="${value}">${label}</option>`)
      .join('');
  const tabs = {
    monitor: 'Мониторинг',
    devices: 'Устройства',
    map: 'Карта',
    lan: 'Сеть и DHCP',
    wifi: 'Wi-Fi',
    stats8: 'Трафик',
    events: 'Журнал',
    advice: 'Помощник',
    diff: 'Сравнение',
    history: 'История',
    services: 'Интеграции',
  };
  const $r = (id) => root.querySelector('#rt-' + id);
  root.innerHTML = `<section id="router7">
    <div class="rt-intro">
      <div><strong>Моя сеть</strong> <span id="rt-demo" hidden>Пример</span>
      <div>Список остаётся в браузере. Сохраните JSON или включите автоархив в истории.</div></div>
      <div class="row">${button('example', 'Пример')}${button('load', 'Импорт списка')}
      ${button('add', icon('plus') + 'Добавить', 'primary')}</div>
    </div>
    <input hidden id="rt-file" type="file" accept=".csv,.tsv,.json,.leases,.txt">
    <input hidden id="rt-old" type="file" accept=".csv,.tsv,.json,.leases,.txt">
    <div id="rt-alert" role="alert" tabindex="-1" hidden></div>
    <div id="rt-stats"></div>
    <div class="rt-tabs" role="group" aria-label="Разделы роутера">
    ${Object.entries(tabs)
      .map(
        ([id, label]) =>
          `<button type="button" data-rt-tab="${id}" aria-controls="rt-${id}">${label}</button>`,
      )
      .join('')}</div>
    <section id="rt-monitor" hidden></section>
    <section id="rt-devices">
      <form id="rt-entry" class="panel" autocomplete="off" hidden>
        <h3 id="rt-title"></h3>
        <div class="rt-fields">
          <label>Имя устройства<input name="name" placeholder="Например, кухня" maxlength="80"></label>
          <label>Частный IPv4 *<input required name="ip" placeholder="192.168.1.20" maxlength="15" inputmode="decimal"></label>
          <label>MAC-адрес<input name="mac" maxlength="17" placeholder="02:00:00:00:00:01"></label>
          <label>Роль<select name="role">${choices(R.roles)}</select></label>
          <label>Выдача IP<select name="allocation">${choices(R.allocations)}</select></label>
          ${net8.fields
            .map(
              (
                k,
                i,
              ) => `<label ${['channel5', 'rssi5', 'width5'].includes(k) ? 'hidden' : ''}>${net8.labels[i]}
              ${
                k === 'width5'
                  ? '<select name="width5"><option value="">Авто · 20 МГц</option>' +
                    [20, 40, 80, 160].map((v) => '<option>' + v + '</option>').join('') +
                    '</select>'
                  : `<input name="${k}" maxlength="80" ${k === 'vendor' ? 'list="rt-brands"' : k === 'parent' ? 'list="rt-uplinks" placeholder="IP роутера или точки"' : k === 'channel5' ? 'list="rt-channels"' : k === 'entity_id' ? 'list="rt-entities" placeholder="camera.door"' : k === 'sensor' ? 'placeholder="Например, 22 °C"' : ''}>`
              }
            </label>`,
            )
            .join('')}
          <datalist id="rt-brands">${Object.keys(net8.support)
            .map((v) => `<option value="${esc(v)}">`)
            .join('')}</datalist>
          <datalist id="rt-channels">${net8.channels.map((v) => `<option value="${v}">`).join('')}</datalist>
          <datalist id="rt-uplinks"></datalist><datalist id="rt-entities"></datalist>
          <label>Фото устройства<input type="file" id="rt-photo" accept="image/png,image/jpeg,image/webp"></label>
          <div id="rt-thumb"></div>
          <label hidden>Канал 2,4 ГГц<input name="channel" type="number" min="1" max="13" placeholder="1–13"></label>
          <label hidden>Сигнал, дБм<input name="rssi" type="number" min="-120" max="-1" placeholder="−62"></label>
        </div>
        <div class="row"><button class="primary" type="submit">Сохранить запись</button>${button('cancel', 'Отмена')}</div>
      </form>
      <div id="rt-start" class="panel">
        <div class="rt-emblem">${pluginIcon('routers')}</div>
        <h2>Соберите список своих устройств</h2>
        <p>Выберите CSV или JSON из панели роутера или добавьте записи вручную. Можно начать с примера.</p>
        <div class="row">${button('template', 'Скачать образец CSV')}${button('try', 'Посмотреть пример', 'primary')}</div>
      </div>
      <div class="panel" id="rt-inventory" hidden>
        <div class="row rt-filter">
          <input type="search" id="rt-search" aria-label="Поиск по имени, IP или MAC" placeholder="Имя, IP или MAC">
          <select id="rt-filter" aria-label="Отбор устройств">
            <option value="all">Все устройства</option><option value="warnings">Есть замечания</option>${choices(R.roles)}
          </select>
          <select id="rt-sort" aria-label="Сортировка">
            <option value="ip">По IP</option><option value="name">По имени</option><option value="order">По вводу</option>
          </select>
        </div>
        <div id="rt-rows"></div>
        <div class="row"><small id="rt-found" class="grow" aria-live="polite"></small>${button('more', 'Показать ещё')}</div>
      </div>
      <details class="rt-help"><summary>Формат списка и конфиденциальность</summary>
      <p>Таблица UTF-8 с заголовком или массив JSON, до 1 000 записей. JSON до 8 МиБ, таблицы и аренды dnsmasq до 1 МиБ. Обязателен только частный адрес <code>ip</code>. Остальные поля есть в образце.</p>
      <p>Роли <code>client</code>, <code>router</code> и <code>ap</code>. Выдача IP через <code>dhcp</code>, <code>static</code> или <code>reserved</code>. Канал и сигнал указывайте только для роутеров и точек доступа.</p>
      <p>Импорт заменяет текущий список. Выбирайте только таблицу устройств, без паролей и резервных копий конфигурации. Файлы обрабатываются в браузере. Плагин не опрашивает сеть.</p>
      ${button('sample', 'Скачать образец CSV')}</details>
    </section>
    <section id="rt-lan" hidden>
      <form class="panel" id="rt-net" autocomplete="off">
        <h2>Параметры домашней сети</h2>
        <p>Укажите текущие значения из панели роутера. Проверка выполняется по списку и не меняет настройки роутера.</p>
        <div class="rt-fields">
        <label>Адрес шлюза<input name="gateway" required maxlength="15" placeholder="192.168.1.1" inputmode="decimal"></label>
        <label>Префикс подсети<input name="prefix" required type="number" min="8" max="30" value="24"></label>
        <label>Начало DHCP<input name="start" maxlength="15" placeholder="Необязательно" inputmode="decimal"></label>
        <label>Конец DHCP<input name="end" maxlength="15" placeholder="Необязательно" inputmode="decimal"></label>
        </div>
        <div class="row"><button type="submit" class="primary">Проверить список</button>${button('unset', 'Убрать параметры')}</div>
      </form>
      <div id="rt-checks" class="panel" aria-live="polite"></div>
    </section>
    <section id="rt-wifi" class="panel" hidden>
      <h2>Перекрытие каналов · 2,4 ГГц</h2>
      <p>Оценка для дополнительной точки доступа при ширине 20 МГц. Введите данные своих точек, измеренные в одном месте.</p>
      <div id="rt-bars"></div><div id="rt-5g"></div>
      ${button('radio', 'Добавить точку доступа')}
    </section>
    <section id="rt-diff" class="panel" hidden>
      <h2>Что изменилось в сети</h2>
      <p>Сравните текущий список с предыдущим CSV или JSON. Устройства сопоставляются по MAC, а записи без MAC между собой по IP. Случайный MAC может выглядеть как новое устройство.</p>
      <div class="row">${button('compare', 'Выбрать прошлый список', 'primary')}${button('forget', 'Убрать прошлый список')}${button('report', 'Скачать отчёт')}</div>
      <div id="rt-changes" aria-live="polite"></div>
    </section>
    <section id="rt-map" hidden></section><section id="rt-stats8" hidden></section>
    <section id="rt-events" hidden></section><section id="rt-advice" hidden></section>
    <section id="rt-history" hidden></section><section id="rt-services" hidden></section>
    <div class="row rt-save">
      ${button('json', 'Снимок JSON')}${button('csv', 'Список CSV')}${button('print', 'PDF / печать')}
      <span class="grow"></span>${button('clear', 'Очистить', 'small ghost')}
    </div>
    <div id="rt-paper" hidden></div><small>Снимок включает список и применённые параметры сети. Фото входят только в JSON. Храните файлы в защищённом месте.</small>
  </section>`;
  const entry = $r('entry'),
    net = $r('net');
  const field = (form, k) => form.elements.namedItem(k);
  const alert = $r('alert');
  function message(text = '') {
    alert.hidden = !text;
    alert.textContent = text;
    if (text) alert.focus();
  }
  function tab(k) {
    for (const el of root.querySelectorAll('[data-rt-tab]')) {
      const id = el.dataset.rtTab;
      el.setAttribute('aria-pressed', id === k);
      $r(id).hidden = id !== k;
    }
    extra.selectTab(k);
    message();
  }
  root.querySelector('.rt-tabs').onclick = (e) => {
    const k = e.target.closest('[data-rt-tab]')?.dataset.rtTab;
    if (k) tab(k);
  };
  function example() {
    const devices = [
      ['Дом', '1', 'router', 'static', 1, -53],
      ['Гостиная', '2', 'ap', 'static', 6, -67],
      ['Кабинет', '3', 'ap', 'static', 5, -71],
      ['Ноутбук', '102', 'client', 'dhcp'],
      ['Принтер', '110', 'client', 'static'],
      ['Телефон', '114', 'client', 'dhcp'],
    ].map(([name, ip, role, allocation, channel, rssi], i) =>
      R.device({
        name,
        ip: '192.168.1.' + ip,
        mac: '02:00:00:00:00:0' + (i + 1),
        role,
        parent: i === 0 ? '' : i === 4 ? '192.168.1.2' : '192.168.1.1',
        room: ['Прихожая', 'Гостиная', 'Кабинет', 'Кабинет', 'Гостиная', 'Кухня'][i],
        vendor: i === 0 ? 'Keenetic' : '',
        channel5: [36, 100, 149][i],
        rssi5: [-54, -61, -76][i],
        width5: [80, 40, 20][i],
        rx: [null, null, null, 628, 2, 184][i],
        tx: [null, null, null, 105, 12, 68][i],
        allocation,
        channel,
        rssi,
      }),
    );
    return {
      devices,
      lan: R.network({ gateway: '192.168.1.1', prefix: 24, start: '192.168.1.100', end: '192.168.1.199' }),
    };
  }
  const resetFilter = () => {
    $r('search').value = '';
    $r('filter').value = 'all';
    shown = 50;
  };
  function setRadio() {
    const hidden = field(entry, 'role').value === 'client';
    for (const key of ['channel', 'rssi', 'channel5', 'width5', 'rssi5']) {
      const el = field(entry, key);
      el.disabled = hidden;
      el.parentElement.hidden = hidden;
    }
  }
  function closeEntry() {
    extra.resetPhoto();
    entry.reset();
    entry.hidden = true;
    draft = false;
    edit = -1;
  }
  function showEntry(i = -1, role = 'client') {
    if (draft && !confirm('Отменить правки открытой записи?')) return;
    closeEntry();
    edit = i;
    const values = doc.devices[i] || { role };
    for (const [k, v] of Object.entries(values)) if (k !== 'photo') field(entry, k).value = v;
    extra.resetPhoto(values.photo);
    $r('uplinks').innerHTML = doc.devices
      .filter((d) => d.role !== 'client' && d.ip !== values.ip)
      .map((d) => `<option value="${d.ip}">${esc(d.name)}</option>`)
      .join('');
    setRadio();
    $r('title').textContent = i === -1 ? 'Новое устройство' : 'Изменить запись';
    entry.hidden = false;
    tab('devices');
    field(entry, 'name').focus();
  }
  function setNetwork() {
    net.reset();
    for (const [k, v] of Object.entries(doc.lan || {})) field(net, k).value = v;
    lanDraft = false;
  }
  function replace(next, isDemo = false) {
    if (
      (doc.devices.length || doc.lan || previous || dirty()) &&
      !confirm('Заменить список и параметры сети? Несохранённые правки и сравнение будут потеряны.')
    )
      return;
    revision++;
    extra.reset();
    doc = next;
    previous = null;
    modified = false;
    demo = isDemo;
    closeEntry();
    setNetwork();
    resetFilter();
    tab('devices');
    draw();
    return true;
  }
  function editGuard() {
    if (!draft && !lanDraft) return true;
    message('Сначала сохраните запись или примените параметры сети. Можно также отменить правки.');
    return false;
  }
  function saveCsv(rows, name) {
    mvDownload(R.csv(rows), name, 'text/csv;charset=utf-8');
  }
  function downloadSample() {
    saveCsv(example().devices, 'mango-router-example.csv');
  }
  for (const id of ['try', 'example']) $r(id).onclick = () => replace(example(), true);
  for (const id of ['template', 'sample']) $r(id).onclick = downloadSample;
  $r('clear').onclick = () => replace(blank());
  $r('add').onclick = () => showEntry();
  $r('radio').onclick = () => showEntry(-1, 'ap');
  $r('cancel').onclick = () => {
    closeEntry();
    message();
  };
  $r('csv').onclick = () => {
    if (editGuard()) saveCsv(doc.devices, 'mango-devices.csv');
  };
  $r('json').onclick = () => {
    if (!editGuard()) return;
    mvDownload(extra.encode(doc), 'mango-router.json', 'application/json');
    modified = false;
    message();
  };
  function choose(id, prior) {
    const input = $r(id);
    input.onchange = async () => {
      const file = input.files[0];
      input.value = '';
      if (!file) return;
      const ticket = ++revision;
      try {
        if (file.size > (/\.json$/i.test(file.name) ? 8 : 1) * 1024 ** 2)
          throw Error('До 8 МиБ для JSON и 1 МиБ для таблиц.');
        if (!/\.(csv|tsv|json|leases|txt)$/i.test(file.name))
          throw Error('Выберите CSV, TSV, JSON или текстовый файл аренд.');
        const raw = await file.arrayBuffer();
        if (ticket !== revision || !root.isConnected) return;
        let text;
        try {
          text = new TextDecoder('utf-8', { fatal: true }).decode(raw);
        } catch {
          throw Error('Сохраните таблицу в кодировке UTF-8.');
        }
        const data = R.parse(text);
        extra.encode(data);
        if (prior) {
          previous = data;
          message();
          drawComparison();
        } else replace(data);
      } catch (e) {
        if (ticket === revision) {
          if (prior) {
            previous = null;
            drawComparison();
          }
          message(e.message);
        }
      }
    };
    return () => input.click();
  }
  $r('load').onclick = choose('file', false);
  $r('compare').onclick = choose('old', true);
  $r('forget').onclick = () => {
    revision++;
    previous = null;
    message();
    drawComparison();
  };
  $r('report').onclick = () => {
    if (editGuard() && report) mvDownload(report, 'mango-router-report.txt');
  };
  entry.oninput = () => {
    draft = true;
    revision++;
  };
  field(entry, 'role').onchange = setRadio;
  entry.onsubmit = (e) => {
    e.preventDefault();
    try {
      const d = R.device({ ...Object.fromEntries(new FormData(entry)), photo: extra.photo() });
      if (d.entity_id && doc.devices.some((other, i) => i !== edit && other.entity_id === d.entity_id))
        throw Error('Эта сущность Home Assistant уже связана с устройством.');
      const proposed = doc.devices.slice();
      proposed[edit === -1 ? proposed.length : edit] = d;
      extra.encode({ ...doc, devices: proposed });
      if (edit === -1) {
        if (doc.devices.length >= 1000) throw Error('В списке уже 1 000 устройств.');
        doc.devices.push(d);
      } else doc.devices[edit] = d;
      revision++;
      modified = true;
      closeEntry();
      message();
      resetFilter();
      draw();
    } catch (e) {
      message(e.message);
    }
  };
  net.oninput = () => {
    lanDraft = true;
    revision++;
    $r('checks').textContent = 'Примените изменения для новой проверки.';
  };
  net.onsubmit = (e) => {
    e.preventDefault();
    try {
      doc.lan = R.network(Object.fromEntries(new FormData(net)));
      revision++;
      modified = true;
      lanDraft = false;
      message();
      draw();
    } catch (e) {
      message(e.message);
    }
  };
  $r('unset').onclick = () => {
    if (doc.lan && !confirm('Удалить параметры сети из снимка?')) return;
    modified ||= !!doc.lan;
    doc.lan = null;
    revision++;
    setNetwork();
    message();
    draw();
  };
  $r('rows').onclick = (e) => {
    const b = e.target.closest('[data-rt-index]');
    if (!b) return;
    const i = +b.dataset.rtIndex;
    if (b.dataset.rtAction === 'edit') return showEntry(i);
    if (!confirm('Удалить запись ' + doc.devices[i].ip + '?')) return;
    if (i === edit) closeEntry();
    else if (i < edit) edit--;
    doc.devices.splice(i, 1);
    revision++;
    modified = true;
    message();
    draw();
  };
  for (const id of ['search', 'filter', 'sort'])
    $r(id).oninput = () => {
      shown = 50;
      drawRows();
    };
  $r('more').onclick = () => {
    shown += 50;
    drawRows();
  };

  let checks;
  const noteTags = (notes) => notes.map((x) => `<span class="rt-note">${esc(x)}</span>`).join(' ');
  function drawRows() {
    const q = $r('search').value.toLowerCase().trim(),
      filter = $r('filter').value;
    const rows = doc.devices
      .map((d, i) => ({ d, i }))
      .filter(
        ({ d, i }) =>
          (filter === 'all' || filter === d.role || (filter === 'warnings' && checks.warnings[i].length)) &&
          [d.name, d.ip, d.mac, d.vendor, d.model, d.room, d.sensor].some((v) => v.toLowerCase().includes(q)),
      );
    if ($r('sort').value === 'ip') rows.sort((a, b) => R.ipv4(a.d.ip) - R.ipv4(b.d.ip));
    if ($r('sort').value === 'name') rows.sort((a, b) => a.d.name.localeCompare(b.d.name, 'ru'));
    $r('rows').innerHTML =
      rows
        .slice(0, shown)
        .map(
          ({ d, i }) => `
      <article class="rt-device">
        <div class="rt-who">
          <span class="rt-mark">${d.photo ? `<img class="n8-photo" src="${d.photo}" alt="">` : pluginIcon(d.role === 'client' ? 'browser' : 'routers')}</span>
          <div><b>${esc(d.name || R.roles[d.role])}</b><small>${esc([d.vendor, d.model].filter(Boolean).join(' ') || R.roles[d.role])}${d.channel ? ' · канал ' + d.channel : ''}</small></div>
        </div>
        <div><b>${esc(d.ip)}</b><small>${esc(d.mac) || 'MAC не указан'}</small></div>
        <div><span>${d.allocation ? R.allocations[d.allocation] : '—'}</span><div>${noteTags(checks.warnings[i])}</div></div>
        <div class="row">
          <button type="button" class="small" data-rt-action="edit" data-rt-index="${i}">Изменить</button>
          <button type="button" class="small ghost" aria-label="Удалить ${esc(d.ip)}" data-rt-action="delete" data-rt-index="${i}">${icon('trash')}</button>
        </div>
      </article>`,
        )
        .join('') || '<p>По выбранным условиям устройств нет.</p>';
    $r('found').textContent = `Показано ${Math.min(rows.length, shown)} из ${rows.length}`;
    $r('more').hidden = rows.length <= shown;
  }
  function drawNetwork(issues) {
    if (lanDraft) return;
    const { used, total } = checks;
    const title = doc.lan ? esc(doc.lan.gateway) + '/' + doc.lan.prefix : 'Подсеть не задана';
    const pool = total
      ? `<p>В списке встречается ${used} из ${total} адресов пула DHCP. Число действующих аренд может отличаться.</p>`
      : '';
    $r('checks').innerHTML = `<h3>${title}</h3>${pool}
       ${
         issues.length
           ? `<p>Записи с замечаниями · ${issues.length}</p>` +
             issues
               .slice(0, 50)
               .map(
                 ({ d, notes }) =>
                   `<div class="rt-line"><b>${esc(d.name || 'Устройство')} · ${esc(d.ip)}</b> <div>${noteTags(notes)}</div></div>`,
               )
               .join('') +
             (issues.length > 50 ? '<p>Остальные записи доступны по фильтру «Есть замечания».</p>' : '')
           : `<p>${!doc.devices.length ? 'Добавьте устройства для проверки.' : doc.lan ? 'Замечаний по списку нет.' : 'Повторов IP и MAC нет. Для проверки подсети укажите параметры выше.'}</p>`
       }`;
  }
  function drawWifi(w) {
    const heading = !w.measured
      ? 'Нет измерений'
      : w.best.length === 3
        ? 'Одинаковая оценка для трёх каналов'
        : 'Меньше всего перекрытий на ' + (w.best.length === 1 ? 'канале ' : 'каналах ') + w.best.join(' и ');
    $r('bars').innerHTML =
      `<h3>${heading}</h3>` +
      (w.measured
        ? `
    ${w.bars.map((b) => `<div class="rt-bar"><span>Канал ${b.ch}</span><div><i style="width:${b.percent}%"></i></div><b>${b.percent}</b></div>`).join('')}
    <p>Относительный индекс от 0 до 100. Чем он ниже, тем меньше перекрытие. Учитываются только введённые каналы и уровни сигнала. Это не замер загрузки эфира.</p>`
        : '<p>Укажите канал и сигнал хотя бы у одной точки доступа или роутера.</p>') +
      w.radios
        .slice(0, 50)
        .map(
          (d) =>
            `<div class="rt-line"><b>${esc(d.name || d.ip)}</b><span>Канал ${d.channel} · ${d.rssi === '' ? 'нет сигнала в списке' : d.rssi + ' дБм'}</span></div>`,
        )
        .join('') +
      (w.radios.length > 50 ? '<p>Показаны первые 50 точек.</p>' : '');
  }
  function drawComparison() {
    $r('forget').hidden = !previous;
    $r('report').hidden = true;
    $r('compare').disabled = !doc.devices.length && !doc.lan;
    report = '';
    const node = $r('changes');
    if (!previous) {
      node.textContent = $r('compare').disabled ? 'Сначала добавьте текущий список.' : '';
      return;
    }
    try {
      const lines = R.compare(previous, doc);
      const heading = `Было устройств — ${previous.devices.length}. Сейчас — ${doc.devices.length}. Изменений — ${lines.length}.`;
      const note =
        !!previous.lan !== !!doc.lan
          ? 'Параметры сети есть только в одном снимке и в сравнение не вошли.'
          : '';
      report = ['Mango Router', heading, note, ...lines.map((a) => a.join(' · '))].filter(Boolean).join('\n');
      node.innerHTML =
        `<h3>${heading}</h3>${note ? '<p>' + note + '</p>' : ''}` +
        lines
          .slice(0, 100)
          .map(
            ([kind, name, details]) =>
              `<div class="rt-line"><b>${kind} · ${esc(name)}</b><span>${esc(details)}</span></div>`,
          )
          .join('') +
        (lines.length > 100 ? '<p>Показаны первые 100 изменений. Полный список доступен в отчёте.</p>' : '');
      $r('report').hidden = false;
    } catch (e) {
      node.textContent = e.message;
    }
  }
  function draw() {
    checks = R.check(doc);
    const issues = doc.devices
      .map((d, i) => ({ d, notes: checks.warnings[i] }))
      .filter((x) => x.notes.length);
    const w = R.wifi(doc.devices);
    const n = doc.devices.length;
    $r('demo').hidden = !demo;
    $r('stats').innerHTML = [
      [n, 'Всего записей'],
      [doc.devices.filter((d) => d.role !== 'client').length, 'Роутеры и точки'],
      [issues.length, 'С замечаниями'],
      [w.measured + doc.devices.filter((d) => d.rssi5 !== '').length, 'Замеры Wi-Fi'],
    ]
      .map(
        ([v, label], i) =>
          `<div><b class="${i === 2 && v ? 'rt-amber' : ''}">${v}</b><small>${label}</small></div>`,
      )
      .join('');
    $r('start').hidden = !!n;
    $r('inventory').hidden = !n;
    $r('csv').disabled = !n;
    $r('json').disabled = !n && !doc.lan;
    drawRows();
    drawNetwork(issues);
    drawWifi(w);
    drawComparison();
    extra.render(doc, checks, demo, modified);
  }
  const extra = mountNetwork8({
    root,
    r: $r,
    button,
    showEntry,
    replace,
    editGuard,
    message,
    tab,
    modified: () => modified,
    save: () => {
      modified = false;
    },
    draft: () => {
      draft = true;
      revision++;
    },
    compare: (old) => {
      previous = old;
      tab('diff');
      drawComparison();
    },
  });
  draw();
  tab(monitorFirst ? 'monitor' : 'devices');
}
