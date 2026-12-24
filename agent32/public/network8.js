'use strict';
// Router 3.0 uses local documents. Only a confirmed Drive export shares the inventory.
const net8 = (() => {
  const fields = [
    'vendor',
    'model',
    'firmware',
    'room',
    'parent',
    'channel5',
    'rssi5',
    'width5',
    'rx',
    'tx',
    'sensor',
    'entity_id',
  ];
  const labels = [
    'Производитель',
    'Модель',
    'Прошивка',
    'Комната',
    'Подключение к IP',
    'Канал 5 ГГц',
    'Сигнал 5 ГГц, дБм',
    'Ширина 5 ГГц',
    'Принято, МиБ',
    'Передано, МиБ',
    'Датчик и значение',
    'Сущность Home Assistant',
  ];
  const support = {
    Keenetic: 'https://help.keenetic.com/',
    MikroTik: 'https://mikrotik.com/download',
    OpenWrt: 'https://firmware-selector.openwrt.org/',
    'TP-Link': 'https://www.tp-link.com/ru/support/download/',
    ASUS: 'https://www.asus.com/support/download-center/',
    Xiaomi: 'https://www.mi.com/global/support/',
    Huawei: 'https://consumer.huawei.com/en/support/',
    'D-Link': 'https://www.dlink.com/en/support',
    'Ubiquiti UniFi': 'https://ui.com/download',
  };
  const channels = [
    36, 40, 44, 48, 52, 56, 60, 64, 100, 104, 108, 112, 116, 120, 124, 128, 132, 136, 140, 144, 149, 153, 157,
    161, 165,
  ];
  const num = (x, min, max, label) => {
    if (!/^-?\d{1,12}(\.\d{1,3})?$/.test(x) || +x < min || +x > max)
      throw Error(label + ' вне допустимого диапазона.');
    return Number(x);
  };
  function attributes(row) {
    for (const k of fields)
      if (row[k].length > 80 || /[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u.test(row[k]))
        throw Error('До 80 символов в каждом поле устройства.');
    if (row.entity_id && !network93.entity(row.entity_id))
      throw Error('Укажите идентификатор Home Assistant, например camera.door или binary_sensor.router.');
    if (row.parent) {
      routerInventory7.ipv4(row.parent);
      if (row.parent === row.ip) throw Error('Устройство не может подключаться к себе.');
    }
    for (const key of ['rx', 'tx']) if (row[key] !== '') row[key] = num(row[key], 0, 1e9, 'Трафик');
    if (row.channel5 !== '') {
      row.channel5 = Number(row.channel5);
      if (!channels.includes(row.channel5) || row.role === 'client')
        throw Error('Проверьте роль и номер канала 5 ГГц.');
      row.width5 = Number(row.width5 || 20);
      if (![20, 40, 80, 160].includes(row.width5) || !block(row.channel5, row.width5))
        throw Error('Канал и ширина 5 ГГц несовместимы.');
      if (row.rssi5 !== '') row.rssi5 = num(row.rssi5, -120, -1, 'Сигнал 5 ГГц');
    } else if (row.rssi5 !== '' || row.width5 !== '')
      throw Error('Для ширины и сигнала укажите канал 5 ГГц.');
  }
  function block(channel, width) {
    const base = channel < 100 ? 36 : channel < 149 ? 100 : 149;
    const first = base + 4 * Math.floor((channel - base) / (width / 5)) * (width / 20);
    const list = Array.from({ length: width / 20 }, (_, i) => first + 4 * i);
    return list.every((x) => channels.includes(x)) && !(width === 160 && base === 149) ? list : null;
  }
  function spectrum(rows) {
    const series = rows.filter((d) => d.channel5 && d.rssi5 !== '');
    const values = channels.map(() => 0);
    const strongest = Math.max(...series.map((d) => d.rssi5));
    for (const d of series) {
      const band = block(d.channel5, d.width5);
      for (const ch of band) values[channels.indexOf(ch)] += 10 ** ((d.rssi5 - strongest) / 10) / band.length;
    }
    const top = Math.max(...values);
    return values.map((v, i) => ({ ch: channels[i], value: top ? Math.round((v * 100) / top) : 0 }));
  }
  function topology(rows) {
    // Only explicit parent connections, never guesses from address order.
    const byIP = new Map();
    rows.forEach((d, i) => byIP.set(d.ip, byIP.has(d.ip) ? -1 : i));
    const flags = rows.map(() => []),
      children = rows.map(() => []),
      roots = [],
      links = [];
    rows.forEach((d, i) => {
      const parent = byIP.get(d.parent);
      if (!d.parent) links[i] = -1;
      else if (parent == null || parent < 0 || rows[parent].role === 'client') {
        flags[i].push('Проверьте подключение к IP');
        links[i] = -1;
      } else links[i] = parent;
    });
    const visited = new Set();
    for (let i = 0; i < rows.length; i++) {
      let j = i;
      const seen = new Set();
      while (j >= 0 && !visited.has(j)) {
        if (seen.has(j)) {
          let k = j;
          do {
            flags[k].push('Кольцо связей');
            k = links[k];
          } while (k !== j);
          links[j] = -1;
          break;
        }
        seen.add(j);
        j = links[j];
      }
      for (const k of seen) visited.add(k);
    }
    links.forEach((p, i) => {
      if (p === -1) roots.push(i);
      else children[p].push(i);
    });
    return { roots, children, flags };
  }
  function classify(text) {
    const levels = { critical: 0, warning: 0, normal: 0 };
    const categories = { line: 0, dns: 0, dhcp: 0, wifi: 0, other: 0 };
    const entries = [];
    for (const line of text.split(/\r?\n/)) {
      if (!line.trim()) continue;
      if (entries.length >= 10000) throw Error('Разрешено до 10 000 событий.');
      const type = /error|fail|critical|fatal|ошиб|сбой|отказ|авари/i.test(line)
        ? 'critical'
        : /warning|warn|timeout|disconnect|link down|предупрежд|разрыв|тайм.?аут/i.test(line)
          ? 'warning'
          : 'normal';
      const category = /dhcp/i.test(line)
        ? 'dhcp'
        : /dns/i.test(line)
          ? 'dns'
          : /wi-?fi|wlan|802\.11/i.test(line)
            ? 'wifi'
            : /wan|pppoe|link (up|down)/i.test(line)
              ? 'line'
              : 'other';
      levels[type]++;
      categories[category]++;
      const time = line.match(/\b\d{2}:\d{2}:\d{2}\b/)?.[0] || '—';
      entries.push({ time, type, category });
    }
    if (!entries.length) throw Error('В журнале нет строк.');
    return { levels, categories, entries };
  }
  function aliases(input) {
    const result = {};
    const map = {
      manufacturer: 'vendor',
      производитель: 'vendor',
      модель: 'model',
      комната: 'room',
      прошивка: 'firmware',
      'host-name': 'name',
      hostname: 'name',
      host: 'name',
      'device name': 'name',
      device_name: 'name',
      client: 'name',
      clientname: 'name',
      'ip-address': 'ip',
      ip_address: 'ip',
      ipaddress: 'ip',
      address: 'ip',
      'active-address': 'ip',
      ipv4: 'ip',
      ipaddr: 'ip',
      'mac-address': 'mac',
      mac_address: 'mac',
      macaddress: 'mac',
      hwaddr: 'mac',
      macaddr: 'mac',
      'active-mac-address': 'mac',
      rx_mib: 'rx',
      tx_mib: 'tx',
      parent_ip: 'parent',
      signal5: 'rssi5',
      'передано, миб': 'tx',
      'принято, миб': 'rx',
    };
    for (const [k, v] of Object.entries(input)) {
      const key = k.trim().toLowerCase();
      if (Object.hasOwn(map, key)) result[map[key]] = v;
    }
    for (const k of ['name', 'ip', 'mac', ...fields, 'role', 'allocation', 'rssi', 'channel'])
      if (Object.hasOwn(input, k)) result[k] = input[k];
    for (const k of ['rx', 'tx']) {
      const bytes = input[k + '_bytes'] ?? input[k + '-bytes'];
      if ((result[k] == null || result[k] === '') && bytes != null && bytes !== '') {
        if (!/^\d{1,16}$/.test(bytes)) throw Error('Проверьте счётчик байтов.');
        result[k] = +(Number(bytes) / 1048576).toFixed(3);
      }
    }
    return result;
  }
  function photo(src) {
    if (!src) return '';
    if (
      typeof src !== 'string' ||
      src.length > 50000 ||
      !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(src)
    )
      throw Error('Проверьте миниатюру JPEG.');
    return src;
  }
  async function thumbnail(f) {
    if (!f || f.size > 5 * 1024 * 1024 || !['image/png', 'image/jpeg', 'image/webp'].includes(f.type))
      throw Error('Выберите JPEG, PNG или WebP до 5 МиБ.');
    const bitmap = await createImageBitmap(f);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 120;
      const w = Math.min(bitmap.width, bitmap.height);
      canvas
        .getContext('2d')
        .drawImage(bitmap, (bitmap.width - w) / 2, (bitmap.height - w) / 2, w, w, 0, 0, 120, 120);
      return photo(canvas.toDataURL('image/jpeg', 0.78));
    } finally {
      bitmap.close();
    }
  }
  function leases(text) {
    return text
      .trim()
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => {
        const [, mac, ip, name] = line.trim().split(/\s+/);
        if (!mac || !ip) throw Error('Проверьте список аренд dnsmasq.');
        return { name: name === '*' ? '' : name, mac, ip, allocation: 'dhcp' };
      });
  }
  return {
    fields,
    labels,
    support,
    channels,
    attributes,
    topology,
    spectrum,
    classify,
    aliases,
    photo,
    thumbnail,
    leases,
  };
})();

// Keep each network snapshot as a separate IndexedDB record. No implicit persistence.
function net8History() {
  let db;
  function open() {
    if (db) return db;
    db = new Promise((resolve, reject) => {
      const request = indexedDB.open('mango-router-v2', 1);
      request.onupgradeneeded = () =>
        request.result.createObjectStore('snapshots', { keyPath: 'id', autoIncrement: true });
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
    return db;
  }
  async function run(callback) {
    const store = await open();
    return new Promise((resolve, reject) => {
      const tx = store.transaction('snapshots', 'readwrite');
      const data = tx.objectStore('snapshots');
      tx.onerror = tx.onabort = () => reject(tx.error);
      let result;
      tx.oncomplete = () => resolve(result);
      callback(data, (x) => {
        result = x;
      });
    });
  }
  return {
    list: () =>
      run((s, done) => {
        const list = [];
        const req = s.openCursor(null, 'prev');
        req.onsuccess = () => {
          const c = req.result;
          if (!c) return done(list);
          const { id, name, at, count, automatic } = c.value;
          list.push({ id, name, at, count, automatic });
          c.continue();
        };
      }),
    get: (id) =>
      run((s, done) => {
        const q = s.get(id);
        q.onsuccess = () => done(q.result);
      }),
    remove: (id) => run((s) => s.delete(id)),
    clear: () => run((s) => s.clear()),
    save: (obj) =>
      run((s, done) => {
        const q = s.getAll();
        q.onsuccess = () => {
          const existing = q.result;
          const autos = existing.filter((o) => o.automatic);
          if (obj.automatic && autos.at(-1)?.data === obj.data && autos.at(-1)?.name === obj.name)
            return done(true);
          if (!obj.automatic && existing.length - autos.length >= 15) return done(false);
          if (obj.automatic && autos.length >= 5) s.delete(autos[0].id);
          s.add(obj);
          done(true);
        };
      }),
    close: () =>
      db?.then(
        (d) => d.close(),
        () => {},
      ),
  };
}
function mountNetwork8({
  root,
  r,
  button,
  showEntry,
  replace,
  editGuard,
  message,
  tab,
  modified,
  save,
  draft,
  compare,
}) {
  const R = routerInventory7,
    online = typeof api === 'function';
  const history = net8History();
  const format = (n) => n.toLocaleString('ru', { maximumFractionDigits: 3 });
  const labels = {
    critical: 'Ошибки',
    warning: 'Предупреждения',
    normal: 'Прочее',
    dns: 'DNS',
    dhcp: 'DHCP',
    wifi: 'Wi-Fi',
    line: 'Линия',
    other: 'Система',
  };
  const devicesName = (d) => esc(d.name || d.model || R.roles[d.role]);
  const title = (text, info) => `<h2>${text}</h2><p>${info}</p>`;
  const stat = (name, n) => `<div><small>${esc(name)}</small><strong>${esc(n)}</strong></div>`;
  const options = (items) => items.map((v) => `<option>${esc(v)}</option>`).join('');
  const photoImg = (d) =>
    d.photo
      ? `<img class="n8-photo" alt="" src="${d.photo}">`
      : `<span class="n8-glyph">${pluginIcon(d.role === 'client' ? 'browser' : 'routers')}</span>`;
  const box = (k, html) => {
    r(k).innerHTML = `<div class="panel n8">${html}</div>`;
  };
  let current,
    checks,
    demo,
    logs = null,
    speed = null,
    photoValue = '',
    photoTask = 0,
    logTask = 0,
    revision = 0,
    generation = 0,
    pending = false,
    destroyed = false,
    transfer = null;
  let tree,
    traffic,
    hidden = new Set();
  function encode(doc) {
    const text = JSON.stringify({ format: 'mango-router/2', ...doc });
    if (new Blob([text]).size > 8 * 1024 ** 2 - 512)
      throw Error('Снимок слишком большой. Сократите число фото или записей.');
    return text;
  }
  function resetPhoto(value = '') {
    photoValue = value;
    pending = false;
    photoTask++;
    r('photo').value = '';
    r('thumb').innerHTML = value ? photoImg({ photo: value }) + button('no-photo', 'Убрать фото') : '';
    if (value)
      r('no-photo').onclick = () => {
        resetPhoto();
        draft();
      };
  }
  r('photo').onchange = async () => {
    const f = r('photo').files[0];
    if (!f) return;
    const n = ++photoTask;
    pending = true;
    draft();
    try {
      const value = await net8.thumbnail(f);
      if (n === photoTask) {
        resetPhoto(value);
        message();
      }
    } catch (e) {
      if (n === photoTask) message(e.message);
    } finally {
      if (n === photoTask) pending = false;
    }
  };
  box(
    'map',
    title(
      'Карта подключений',
      'Выберите устройство для редактирования. Укажите в карточке IP родительского роутера или точки доступа.',
    ) +
      `
    <div class="row">${button('expand', 'Раскрыть всё')}${button('collapse', 'Свернуть ветки')}${button('new-device', 'Добавить устройство')}</div>
    <div id="rt-tree"></div>`,
  );
  function map() {
    const rows = current.devices;
    const stack = tree.roots.map((i) => [i, 0]).reverse();
    let html = '';
    while (stack.length) {
      const [i, depth] = stack.pop(),
        d = rows[i];
      const children = tree.children[i];
      const detail = [d.vendor, d.model, d.room, d.ip, d.sensor].filter(Boolean).join(' · ');
      html += `<div class="n8-node" style="--level:${Math.min(depth, 6)}">
        ${children.length ? `<button type="button" data-fold="${i}" aria-expanded="${!hidden.has(i)}" aria-label="Ветка ${devicesName(d)}">${hidden.has(i) ? '+' : '−'} ${children.length}</button>` : ''}
        <button type="button" class="n8-card" data-device="${i}">${photoImg(d)}<span><b>${devicesName(d)}</b><small>${esc(detail)}</small>${monitor.badge(d.entity_id)}
        ${d.parent && depth === 0 ? '<small class="rt-amber">Связь не установлена</small>' : !d.parent && d.role !== 'router' ? '<small>Связь не указана</small>' : ''}
        ${checks.warnings[i].map((n) => `<span class="rt-note">${esc(n)}</span>`).join('')}</span></button></div>`;
      if (!hidden.has(i)) for (let j = children.length - 1; j >= 0; j--) stack.push([children[j], depth + 1]);
    }
    r('tree').innerHTML = html || '<p>Добавьте устройства или загрузите пример.</p>';
  }
  r('tree').onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.device != null) return showEntry(+b.dataset.device);
    const i = +b.dataset.fold;
    if (hidden.has(i)) hidden.delete(i);
    else hidden.add(i);
    map();
  };
  r('expand').onclick = () => {
    hidden.clear();
    map();
  };
  r('collapse').onclick = () => {
    hidden = new Set(current.devices.map((_, i) => i));
    map();
  };
  r('new-device').onclick = () => showEntry();
  function spectrum() {
    const five = current.devices.filter((d) => d.channel5);
    r('5g').innerHTML =
      `<h2>Диапазон 5 ГГц</h2>
    <p>Перекрытие по сегментам 20 МГц с учётом ширины каждого канала. Более длинный столбец означает более сильный суммарный сигнал. Доступность каналов зависит от страны и оборудования.</p>` +
      (five.some((d) => d.rssi5 !== '')
        ? `<div class="n8-freq">${net8
            .spectrum(five)
            .map(
              (x) =>
                `<div title="${x.ch} · ${x.value}" aria-label="Канал ${x.ch}, индекс ${x.value}"><span><i style="height:${x.value}%"></i></span>${x.ch}</div>`,
            )
            .join('')}</div>`
        : '<p>Укажите канал и сигнал 5 ГГц в карточке точки.</p>') +
      five
        .slice(0, 50)
        .map(
          (d) =>
            `<div class="rt-line"><b>${devicesName(d)}</b><span>${d.channel5} · ${d.width5} МГц · ${d.rssi5 !== '' ? d.rssi5 + ' дБм' : 'нет замера'}</span></div>`,
        )
        .join('');
  }
  box(
    'stats8',
    title(
      'Трафик устройств',
      'Укажите в карточках принятые и переданные МиБ за один период. Сумма включает только заполненные поля. Не учитывайте одни и те же данные на клиенте и его роутере.',
    ) +
      `<div id="rt-traffic"></div><hr><h2>Скорость до Mango</h2>
    <p>Проверка задержки, загрузки и отдачи между браузером и этим сервером. До 6 МиБ тестовых данных. На результат влияют облачный шлюз и браузер.</p>
    <div class="row">${button('speed', 'Начать замер', 'primary')}${button('stop', 'Остановить')}</div>
    <div id="rt-result" role="status"></div>`,
  );
  function drawTraffic() {
    const items = current.devices
      .filter((d) => d.rx !== '' || d.tx !== '')
      .map((d) => ({ d, total: +d.rx + +d.tx }))
      .sort((a, b) => b.total - a.total);
    const sum = (k) => items.reduce((s, t) => s + +t.d[k], 0);
    traffic = { rx: sum('rx'), tx: sum('tx'), n: items.length };
    const max = items[0]?.total || 1;
    r('traffic').innerHTML =
      `<div class="n8-stats">${stat('Записей', items.length)}${stat('Принято, МиБ', format(traffic.rx))}${stat('Передано, МиБ', format(traffic.tx))}</div>` +
      items
        .slice(0, 50)
        .map(
          ({ d }) => `<div class="n8-usage">
      <div class="rt-line"><b>${devicesName(d)}</b><span>↓ ${d.rx === '' ? '—' : format(d.rx)} · ↑ ${d.tx === '' ? '—' : format(d.tx)} МиБ</span></div>
      <div><i style="width:${(100 * d.rx) / max}%"></i><i style="width:${(100 * d.tx) / max}%"></i></div></div>`,
        )
        .join('') +
      (items.length > 50 ? '<small>Показаны 50 крупнейших значений.</small>' : '');
  }
  r('stop').hidden = true;
  r('stop').onclick = () => transfer?.abort();
  if (!online) {
    r('speed').disabled = true;
    r('result').textContent = 'Откройте веб-версию Mango для замера.';
  }
  r('speed').onclick = async () => {
    if (transfer || !online) return;
    const ctrl = new AbortController(),
      started = generation;
    transfer = ctrl;
    speed = null;
    r('speed').disabled = true;
    r('stop').hidden = false;
    const timeout = setTimeout(() => ctrl.abort(), 45000);
    const request = async (path, body) => {
      const start = performance.now();
      const res = await fetch('api/plugins/routers/speed/' + path, {
        method: body ? 'POST' : 'GET',
        body,
        headers: { 'X-Mango': '1' },
        cache: 'no-store',
        signal: ctrl.signal,
      });
      if (!res.ok) throw Error('Сервер недоступен или проверка ограничена. Повторите через минуту.');
      const bytes = await res.arrayBuffer();
      if (bytes.byteLength !== (path === 'down' ? 1048576 : 0)) throw Error('Получен неполный ответ.');
      return performance.now() - start;
    };
    try {
      r('result').textContent = 'Измеряю задержку…';
      const times = [];
      for (let i = 0; i < 4; i++) times.push(await request('ping'));
      const ms = times.slice(1).sort((a, b) => a - b)[1];
      const measure = async (up) => {
        const chunk = up ? new Uint8Array(262144) : null;
        if (up)
          for (let i = 0; i < chunk.length; i += 65536) crypto.getRandomValues(chunk.subarray(i, i + 65536));
        let elapsed = 0;
        for (let i = 0; i < 4; i++) {
          r('result').textContent = (up ? 'Отдача' : 'Загрузка') + ' · ' + (i + 1) + ' / 4';
          elapsed += await request(up ? 'up' : 'down', chunk);
        }
        return +((4 * (up ? 262144 : 1048576) * 8) / Math.max(1, elapsed) / 1000).toFixed(2);
      };
      const down = await measure(false),
        up = await measure(true);
      if (started !== generation) return;
      speed = { ms: Math.round(ms), down, up };
      r('print').disabled = false;
      r('result').innerHTML =
        `<div class="n8-stats">${stat('Задержка, мс', speed.ms)}${stat('Загрузка, Мбит/с', down)}${stat('Отдача, Мбит/с', up)}</div>`;
    } catch (e) {
      if (started === generation)
        r('result').textContent = ctrl.signal.aborted ? 'Замер остановлен или истекло время.' : e.message;
    } finally {
      clearTimeout(timeout);
      transfer = null;
      r('speed').disabled = false;
      r('stop').hidden = true;
    }
  };
  box(
    'events',
    title(
      'Журнал роутера',
      'Выберите текстовую выгрузку UTF-8 до 2 МиБ. Классификация по ключевым словам приблизительна. Исходные строки не сохраняются.',
    ) +
      `<label>Журнал<input type="file" id="rt-log" accept=".log,.txt,.csv"></label>
    <div class="row">${button('logdemo', 'Пример журнала')}${button('logclear', 'Очистить журнал')}
    <select id="rt-level" aria-label="Уровень"><option value="">Все события</option><option value="critical">Ошибки</option><option value="warning">Предупреждения</option><option value="normal">Прочее</option></select></div><div id="rt-logrows"></div>`,
  );
  function journal() {
    r('print').disabled = !speed && !logs && !current.lan && !current.devices.length;
    const selected = r('level').value;
    r('logrows').innerHTML = logs
      ? `<div class="n8-stats">${Object.entries(logs.levels)
          .map(([k, v]) => stat(labels[k], v))
          .join('')}</div>
    <p>${logs.demo ? 'Пример · ' : ''}${Object.entries(logs.categories)
      .map(([k, v]) => labels[k] + ' ' + v)
      .join(' · ')}</p>
    <small>Последние 100 подходящих событий в обратном порядке</small>` +
        logs.entries
          .filter((e) => !selected || e.type === selected)
          .slice(-100)
          .reverse()
          .map(
            (e) =>
              `<div class="rt-line"><span>${e.time} · ${labels[e.category]}</span><b>${labels[e.type]}</b></div>`,
          )
          .join('')
      : '<p>Журнал не загружен.</p>';
    tips();
    monitor.updateLogs();
  }
  r('level').onchange = journal;
  r('logdemo').onclick = () => {
    logTask++;
    logs = {
      ...net8.classify(
        '12:08:05 WAN link down\n12:09:11 DNS error\n12:10:01 DHCP ready\n12:10:05 WLAN connected',
      ),
      demo: true,
    };
    journal();
  };
  r('logclear').onclick = () => {
    logTask++;
    logs = null;
    journal();
  };
  r('log').onchange = async () => {
    const file = r('log').files[0];
    r('log').value = '';
    if (!file) return;
    const ticket = ++logTask;
    try {
      if (file.size > 2097152) throw Error('Выберите журнал до 2 МиБ.');
      const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
      if (ticket !== logTask) return;
      logs = net8.classify(text);
      message();
      journal();
    } catch (e) {
      if (ticket === logTask) {
        logs = null;
        journal();
        message(e.message);
      }
    }
  };

  box(
    'advice',
    title(
      'Mango Network AI',
      'Сначала Mango формирует подсказки в браузере. По кнопке модели Mango передаются только выбранная тема и сводные числа, которые видны ниже.',
    ) +
      `<label>Что проверить<select id="rt-topic">${options(['Ошибки подключения', 'Размещение точек Wi-Fi', 'Каналы Wi-Fi', 'Параметры DHCP и DNS', 'Родительский контроль'])}</select></label>
    <div id="rt-tips"></div><details><summary>Что получит модель</summary><pre id="rt-context"></pre></details>
    <div class="row">${button('ask', 'Объяснить с ИИ', 'primary')}${button('notes', 'Скачать рекомендации')}</div><div role="status" id="rt-answer"></div>`,
  );
  function tips() {
    revision++;
    r('answer').textContent = '';
    if (!current) return;
    const rows = current.devices,
      w = R.wifi(rows),
      issueCount = checks.warnings.filter((v) => v.length).length;
    const weak = rows.filter((d) => [d.rssi, d.rssi5].some((x) => x !== '' && x < -70)).length;
    const topic = r('topic').selectedIndex;
    const lines = [
      [
        'Проверьте питание и индикатор подключения. Сравните соединение на двух своих устройствах. Сверьте время разрыва с журналом роутера.',
        logs
          ? `В журнале ошибок — ${logs.levels.critical}, предупреждений — ${logs.levels.warning}. Событий DNS — ${logs.categories.dns}.${logs.demo ? ' Это демонстрационные записи.' : ''}`
          : 'Добавьте журнал из панели роутера для подсчёта событий.',
      ],
      [
        'Поставьте точку ближе к центру комнаты, выше мебели и вдали от металлических поверхностей.',
        weak
          ? `Есть слабые замеры ниже −70 дБм у ${weak} точек. Сравните сигнал в том же месте после перестановки.`
          : 'Сделайте замеры в нескольких комнатах и сравните снимки.',
      ],
      [
        'Сравните введённые значения на вкладке Wi-Fi. Они не учитывают посторонние помехи.',
        w.measured
          ? `При ширине 20 МГц наименьшее перекрытие у каналов ${w.best.join(', ')} по данным 2,4 ГГц.`
          : 'Для сравнения 2,4 ГГц укажите канал и сигнал.',
      ],
      [
        'DHCP выдаёт устройствам адреса. DNS помогает находить сайты по именам. Проверьте шлюз и параметры DNS у провайдера.',
        checks.total
          ? `В списке встречается ${checks.used} адресов пула из ${checks.total}.`
          : 'Укажите диапазон в разделе «Сеть и DHCP».',
      ],
      [
        'Заведите детский профиль в штатной панели вашего роутера. Привяжите семейные устройства, задайте расписание и проверьте доступ к учебным сайтам вместе с ребёнком.',
      ],
    ][topic];
    if (issueCount)
      lines.push('Откройте фильтр «Есть замечания» и проверьте записи со специальными отметками.');
    r('tips').innerHTML = lines.map((t) => `<p>${esc(t)}</p>`).join('');
    r('context').textContent = [
      r('topic').value,
      `Записей ${rows.length}, замечаний по устройствам ${issueCount}, слабых точек ${weak}.`,
      ...lines,
    ].join('\n');
    if (!online) {
      r('ask').disabled = true;
      r('answer').textContent = 'В автономном режиме доступны подсказки без модели.';
    }
  }
  r('topic').onchange = tips;
  r('notes').onclick = () =>
    mvDownload(r('context').textContent + '\n' + r('answer').textContent, 'Mango-advice.txt');
  r('ask').onclick = async () => {
    const id = revision;
    const prompt = r('context').textContent;
    if (!online || !confirm('Передать встроенной модели Mango эту сводку?\n\n' + prompt)) return;
    r('ask').disabled = true;
    r('answer').textContent = 'Модель готовит ответ…';
    try {
      const result = await api('plugins/ai/ask', {
        question:
          'Кратко объясни по-русски эти рекомендации для владельца домашней сети. Используй только приведённые сведения.',
        text: prompt,
      });
      if (id === revision) r('answer').textContent = result.answer;
    } catch (e) {
      if (id === revision) r('answer').textContent = e.message;
    } finally {
      r('ask').disabled = false;
    }
  };
  box(
    'history',
    title(
      'Локальная история',
      'Снимки хранятся в этом браузере. До 15 ручных и 5 автоматических копий. Очистка данных сайта удалит историю. Храните важные файлы отдельно.',
    ) +
      `<label>Название сети<input id="rt-label" maxlength="60" placeholder="Моя сеть"></label>
    <div class="row">${button('save', 'Сохранить снимок', 'primary')}${button('purge', 'Удалить историю')}</div>
    <label><input type="checkbox" id="rt-auto"> Автоархив подтверждённых изменений до выхода из модуля</label>
    <p id="rt-saved" role="status"></p><div id="rt-shelf"></div>`,
  );
  let libraryRevision = 0,
    hasHistory = true;
  async function library() {
    const ticket = ++libraryRevision;
    try {
      const rows = await history.list();
      if (ticket !== libraryRevision || destroyed) return;
      r('shelf').innerHTML =
        rows
          .map(
            (x) => `<div class="rt-line">
        <div><b>${esc(x.name)} · ${x.count}</b><small> ${new Date(x.at).toLocaleString('ru')} ${x.automatic ? '· авто' : ''}</small></div>
        <div class="row" data-snap="${+x.id}">${['Открыть', 'Сравнить', 'Скачать', 'Удалить'].map((v, i) => `<button type="button" class="small" data-op="${i}">${v}</button>`).join('')}</div></div>`,
          )
          .join('') || '<small>Сохранённых снимков пока нет.</small>';
    } catch {
      hasHistory = false;
      r('auto').disabled = r('save').disabled = r('purge').disabled = true;
      r('saved').textContent = 'Локальное хранилище недоступно. Скачайте снимок JSON.';
    }
  }
  async function archive(automatic) {
    if (!hasHistory || (!automatic && !editGuard())) return;
    const token = generation;
    try {
      const data = encode(current);
      const saved = await history.save({
        data,
        name: r('label').value.trim() || (demo ? 'Пример' : 'Моя сеть'),
        count: current.devices.length,
        at: Date.now(),
        automatic,
      });
      if (token !== generation || destroyed) return;
      if (!saved) throw Error('Удалите один из ручных снимков.');
      if (encode(current) === data) save();
      r('saved').textContent = 'Снимок сохранён в этом браузере.';
      await library();
    } catch (e) {
      if (!destroyed) message('Не удалось сохранить снимок. Скачайте JSON. ' + e.message);
    }
  }
  r('auto').onchange = () => {
    if (
      r('auto').checked &&
      !confirm('Хранить в этом браузере пять последних изменений списка, включая фото и адреса?')
    )
      r('auto').checked = false;
    if (r('auto').checked && modified() && (current.lan || current.devices.length)) archive(true);
  };
  r('save').onclick = () => archive(false);
  r('purge').onclick = async () => {
    if (!confirm('Безвозвратно удалить все снимки Router в этом браузере?')) return;
    try {
      r('auto').checked = false;
      await history.clear();
      r('saved').textContent = 'История очищена.';
      library();
    } catch {
      message('Не удалось очистить историю.');
    }
  };
  r('shelf').onclick = async (e) => {
    const b = e.target.closest('[data-op]');
    if (!b) return;
    const id = +b.parentElement.dataset.snap;
    try {
      const record = await history.get(id);
      if (!record) throw Error('Обновите историю.');
      const restored = R.parse(record.data);
      switch (+b.dataset.op) {
        case 0:
          if (replace(restored)) r('label').value = record.name;
          break;
        case 1:
          compare(restored);
          break;
        case 2:
          mvDownload(encode(restored), 'Mango-router-' + id + '.json', 'application/json');
          break;
        case 3:
          if (confirm('Удалить снимок из этого браузера?')) {
            await history.remove(id);
            library();
          }
          break;
      }
    } catch (e) {
      message(e.message);
    }
  };
  library();
  box(
    'services',
    title(
      'Роутеры и прошивки',
      'Выберите производителя, чтобы открыть его официальный раздел. Сверьте модель, регион и аппаратную ревизию. Прошивка не устанавливается автоматически.',
    ) +
      `<div class="row"><select id="rt-vendor" aria-label="Производитель">${options(Object.keys(net8.support))}</select>
    <a id="rt-support" rel="noopener noreferrer" target="_blank">Поддержка производителя ↗</a></div><div id="rt-models"></div>
    <hr><h2>Перенос данных</h2>
    <p>Импортируйте таблицу клиентов или JSON из панели своего роутера. Поддерживаются аренды dnsmasq / OpenWrt и поля MikroTik. Универсальный формат показан в образце CSV. Снимок JSON можно передать в Mango Drive и при настройке WebDAV сохранить в CloudBox.</p>
    <div class="row">${button('example8', 'Образец CSV')}${button('prom', 'Метрики Prometheus')}${button('share', 'Поделиться сводкой')}${button('send', 'В Mango Drive')}</div>
    <pre id="rt-summary"></pre><small id="rt-sent"></small>
    <hr><h2>Журнал изменений · Router 3</h2>
    <p>Выберите файлы из панели своего роутера. Сравним первый с текущей картой, остальные по времени изменения файла. Карта сохранится без изменений. В браузерах с доступом к файлам доступно повторное чтение выбранного файла каждые 15 секунд при открытой вкладке.</p>
    <label>Снимки DHCP, CSV или JSON<input id="rt-observe9" type="file" multiple accept=".txt,.leases,.csv,.json"></label>
    <div class="row">${button('source9', 'Наблюдать за файлом')}${button('stop9', 'Остановить')}${button('download9', 'Скачать журнал')}${button('reset9', 'Очистить журнал')}</div>
    <pre id="rt-feed9" role="status"></pre><small>Только на устройстве. До 300 последних событий. Смена источника продолжает сравнение до очистки журнала.</small>
    <hr><h2>Умный дом</h2><p>Добавьте значение датчика в карточку устройства или загрузите JSON со значениями Home Assistant. Обрабатываются только состояния датчиков. Значения из файла доступны до замены списка.</p>
    <label>Состояния датчиков<input type="file" id="rt-ha" accept=".json"></label><div id="rt-sensors"></div>`,
  );
  let compare9 = null,
    watch9,
    scan9 = 0,
    events9 = [];
  const live9 = r('feed9');
  function stop9() {
    clearTimeout(watch9);
    scan9++;
    r('stop9').disabled = true;
    r('source9').disabled = false;
  }
  function reset9() {
    stop9();
    events9 = [];
    compare9 = null;
    live9.replaceChildren();
    r('download9').disabled = true;
  }
  async function update9(file, turn) {
    if (file.size > 2097152) throw Error('Снимок должен быть до 2 МиБ.');
    const parsed = R.parse(await file.text());
    if (turn !== scan9 || destroyed) return;
    const old = compare9 || current;
    const delta = R.compare(old, parsed);
    const now = new Date().toLocaleTimeString('ru');
    if (delta.length) events9.unshift(...delta.map((row) => [now, ...row]));
    events9 = events9.slice(0, 300);
    compare9 = parsed;
    r('download9').disabled = !events9.length;
    r('feed9').textContent =
      `${now} · устройств ${parsed.devices.length} · изменений ${delta.length}\n` +
      events9
        .slice(0, 12)
        .map((line) => line.join(' · '))
        .join('\n');
  }
  r('observe9').onchange = async (e) => {
    const files = Array.from(e.target.files);
    e.target.value = '';
    if (!files.length) return;
    stop9();
    const turn = scan9;
    if (files.length > 30) return message('До 30 снимков за раз.');
    try {
      for (const f of files.sort((a, b) => a.lastModified - b.lastModified)) {
        if (scan9 !== turn) return;
        await update9(f, turn);
      }
    } catch (err) {
      message(err.message);
    }
  };
  r('source9').hidden = typeof window.showOpenFilePicker !== 'function';
  r('source9').onclick = async () => {
    stop9();
    const turn = scan9;
    try {
      const [h] = await window.showOpenFilePicker({
        multiple: false,
        types: [
          { description: 'Список устройств', accept: { 'text/plain': ['.csv', '.json', '.txt', '.leases'] } },
        ],
      });
      if (turn !== scan9 || destroyed) return;
      r('stop9').disabled = false;
      r('source9').disabled = true;
      async function observe() {
        if (turn !== scan9 || destroyed) return;
        try {
          if (!document.hidden) await update9(await h.getFile(), turn);
          if (turn === scan9) watch9 = setTimeout(observe, 15000);
        } catch (err) {
          if (turn === scan9) {
            stop9();
            message('Наблюдение остановлено. ' + err.message);
          }
        }
      }
      observe();
    } catch (err) {
      if (err.name !== 'AbortError') message('Выберите файлы вручную в поле выше.');
    }
  };
  r('stop9').onclick = stop9;
  r('reset9').onclick = reset9;
  r('download9').onclick = () =>
    mvDownload(
      JSON.stringify(
        events9.map(([time, event, device, change]) => ({ time, event, device, change })),
        null,
        2,
      ),
      'Router-changes.json',
      'application/json',
    );

  reset9();
  function vendor() {
    const vendor = r('vendor').value;
    r('support').href = net8.support[vendor];
    const list = current.devices.filter(
      (d) =>
        d.vendor.toLowerCase() === vendor.toLowerCase() ||
        (vendor === 'Ubiquiti UniFi' && /^(unifi|ubiquiti)$/i.test(d.vendor)),
    );
    r('models').innerHTML =
      list
        .map(
          (d) =>
            `<div class="rt-line"><b>${devicesName(d)}</b><span>${esc(d.model || 'Модель не указана')} · ${esc(d.firmware || 'Версия не указана')}</span></div>`,
        )
        .join('') || '<p>В списке нет моделей этого производителя.</p>';
  }
  r('vendor').onchange = vendor;
  r('example8').onclick = () => r('sample').click();
  r('prom').onclick = () => {
    const metrics = {
      devices: current.devices.length,
      devices_with_notes: checks.warnings.filter((a) => a.length).length,
      dhcp_pool_addresses: checks.total,
      listed_pool_addresses: checks.used,
      received_mib: traffic.rx,
      sent_mib: traffic.tx,
    };
    mvDownload(
      Object.entries(metrics)
        .map(([k, v]) => `# TYPE mango_${k} gauge\nmango_${k} ${v}\n`)
        .join(''),
      'mango.prom',
    );
  };
  r('share').onclick = async () => {
    const text = r('summary').textContent;
    try {
      if (navigator.share) await navigator.share({ title: 'Mango Router', text });
      else mvDownload(text, 'mango-summary.txt');
    } catch (e) {
      if (e.name !== 'AbortError') mvDownload(text, 'mango-summary.txt');
    }
  };
  r('send').hidden = !online;
  r('send').onclick = async () => {
    if (
      !online ||
      !editGuard() ||
      !confirm('Отправить снимок с адресами, полями и фото на личный сервер Mango в Drive?')
    )
      return;
    const token = generation;
    r('send').disabled = true;
    try {
      const form = new FormData();
      form.append('file', new Blob([encode(current)], { type: 'application/json' }), 'Mango-Router.json');
      const resp = await fetch('api/files', { method: 'POST', headers: { 'X-Mango': '1' }, body: form });
      if (!resp.ok) throw Error('Не удалось загрузить файл. Проверьте лимиты Drive.');
      if (generation === token) r('sent').textContent = 'Снимок отправлен в Mango Drive.';
    } catch (e) {
      message(e.message);
    } finally {
      r('send').disabled = false;
    }
  };
  let sensorTask = 0;
  r('ha').onchange = async () => {
    const f = r('ha').files[0];
    r('ha').value = '';
    if (!f) return;
    const t = ++sensorTask;
    r('sensors').innerHTML = '';
    try {
      if (f.size > 2097152) throw Error('До 2 МиБ.');
      const items = JSON.parse(await f.text());
      if (t !== sensorTask) return;
      if (!Array.isArray(items)) throw Error();
      const sensors = items.filter(
        (item) =>
          /^(binary_)?sensor\./.test(item?.entity_id) && ['string', 'number'].includes(typeof item.state),
      );
      if (!sensors.length) throw Error();
      r('sensors').innerHTML =
        `<p>Найдено датчиков · ${sensors.length}. Показаны первые 100.</p>` +
        sensors
          .slice(0, 100)
          .map(
            (item) =>
              `<div class="rt-line"><b>${esc(String(item.attributes?.friendly_name || item.entity_id).slice(0, 90))}</b><span>${esc(String(item.state).slice(0, 80))} ${esc(String(item.attributes?.unit_of_measurement || '').slice(0, 12))}</span></div>`,
          )
          .join('');
      message();
    } catch {
      if (t === sensorTask) message('Выберите JSON с массивом состояний Home Assistant до 2 МиБ.');
    }
  };
  r('print').onclick = () => {
    if (!editGuard()) return;
    const paper = r('paper');
    paper.innerHTML = `<h1>Mango Router · ${demo ? 'Пример' : 'Отчёт'}</h1><p>${esc(new Date().toLocaleString('ru'))}</p>
      <p>${esc(r('summary').textContent)}</p>${current.lan ? `<p>Шлюз ${current.lan.gateway}/${current.lan.prefix} · DHCP ${current.lan.start} – ${current.lan.end}</p>` : ''}
      <table><thead><tr><th>Устройство</th><th>Адрес</th><th>Каналы</th><th>↓ / ↑ МиБ</th><th>Замечания</th></tr></thead><tbody>${current.devices.map((d, i) => `<tr><td>${devicesName(d)}<br>${esc([d.vendor, d.model, d.room].join(' '))}</td><td>${d.ip}</td><td>${d.channel || '—'} / ${d.channel5 || '—'}</td><td>${d.rx === '' ? '—' : d.rx} / ${d.tx === '' ? '—' : d.tx}</td><td>${checks.warnings[i].join(', ')}</td></tr>`).join('')}</tbody></table>
      <p>${logs ? `Журнал${logs.demo ? ' (пример)' : ''} · ошибок ${logs.levels.critical}, предупреждений ${logs.levels.warning}` : ''}</p>
      <p>${speed ? `До Mango · ${speed.ms} мс · ↓ ${speed.down} Мбит/с · ↑ ${speed.up} Мбит/с` : ''}</p>`;
    window.print();
  };
  const monitor = network93.mount({r, tab, button, showEntry, map, current: () => current,
    logs: () => logs, online, message, editGuard});
  function reset() {
    monitor.reset();
    reset9();
    generation++;
    revision++;
    sensorTask++;
    logTask++;
    transfer?.abort();
    speed = null;
    logs = null;
    for (const k of ['sensors', 'answer', 'logrows', 'paper', 'sent', 'saved']) r(k).textContent = '';
    if (online) r('result').textContent = '';
    r('label').value = '';
    r('level').value = '';
  }
  function render(doc, check, sample, changed) {
    current = doc;
    checks = check;
    demo = sample;
    hidden.clear();
    tree = net8.topology(doc.devices);
    monitor.render();
    const present = !!doc.devices.length || !!doc.lan;
    r('save').disabled = !hasHistory || !present;
    r('send').disabled = !present;
    r('print').disabled = !present && !speed && !logs;
    map();
    drawTraffic();
    spectrum();
    vendor();
    journal();
    r('summary').textContent =
      `Mango Router${demo ? ' · пример' : ''}\nУстройства · ${current.devices.length}   С замечаниями · ${checks.warnings.filter((x) => x.length).length}\nТрафик, МиБ · ↓ ${format(traffic.rx)}  ↑ ${format(traffic.tx)}`;
    if (changed && present && r('auto').checked) archive(true);
  }
  return {
    encode,
    selectTab: monitor.selectTab,
    render,
    reset,
    resetPhoto,
    photo: () => {
      if (pending) throw Error('Дождитесь обработки фотографии.');
      return photoValue;
    },
    destroy() {
      monitor.destroy();
      stop9();
      destroyed = true;
      generation++;
      revision++;
      photoTask++;
      logTask++;
      sensorTask++;
      transfer?.abort();
      history.close();
      current = null;
    },
  };
}
