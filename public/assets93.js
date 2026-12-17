'use strict';
// All Unity project data stays in this tab. We only inspect source files and text references.
async function assets93(root) {
  root.innerHTML = `<div class="lab93">
 <section class="panel stack93">
 <div class="row"><b class="grow">Состав Assets</b>${p6Button('open', 'Экспорт Unity', 'unity', 'small')}</div>
 <p>Выберите папку Assets со всеми файлами .meta или ZIP с этой папкой. Анализ в браузере, до 3 000 файлов и 128 МБ после распаковки.</p>
 <div class="fields93"><label>Папка Assets<input id="folder93" type="file" multiple webkitdirectory></label><label>ZIP до 64 МБ<input id="zip93" type="file" accept=".zip"></label></div>
 <div class="row"><button id="fixture93" class="small">Проверить пример</button><span role="status" id="auditMsg93"></span></div>
 <small>Проверяются GUID в текстовых сценах, материалах, префабах и настройках. Отсылки к пакетам вне Assets могут попасть в список для ручной проверки. Бинарные зависимости не читаются.</small></section>
 <section class="panel stack93" id="report93" hidden>
 <div class="pulse93" id="totals93"></div>
 <div class="row"><button class="primary" id="auditSave93">Скачать отчёт JSON</button><button id="auditCsv93">Файлы CSV</button></div>
 <details open><summary id="warn93"></summary><div id="issues93" class="results93"></div></details>
 <div class="row"><input type="search" id="find93" aria-label="Фильтр ресурсов" placeholder="Имя файла или GUID"><span id="foundAssets93"></span></div>
 <div class="results93" id="assets93"></div>
 <label>Сравнить с предыдущим JSON-отчётом<input id="base93" type="file" accept=".json"></label>
 <div class="results93" role="status" id="changes93"></div><small>Сравниваются имена, GUID и SHA-256 файлов. Изменения в настройках импорта учитываются по .meta. Оценка памяти для PNG дана как RGBA32 без сжатия и mip-уровней.</small></section></div>`;
  const e = (id) => root.querySelector('#' + id + '93'),
    MiB = 1024 ** 2;
  let report,
    version = 0;
  const pretty = (n) =>
    n >= MiB ? (n / MiB).toFixed(2) + ' МБ' : n >= 1024 ? (n / 1024).toFixed(1) + ' КБ' : n + ' Б';
  const hash = async (buffer) =>
    Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', buffer)), (x) =>
      x.toString(16).padStart(2, '0'),
    ).join('');
  const download = (value, name, type) => mvDownload(value, 'Mango-Assets.' + name, type);
  const issueList = (target, items) => {
    target.replaceChildren();
    for (const t of items) {
      const p = document.createElement('p');
      p.textContent = t;
      target.append(p);
    }
  };
  async function unpack(f) {
    if (f.size > 64 * MiB) throw Error('ZIP больше 64 МБ.');
    if (!window.fflate) await p6Load('zip93.js');
    const names = new Set();
    let total = 0;
    const files = window.fflate.unzipSync(new Uint8Array(await f.arrayBuffer()), {
      filter: (r) => {
        if (r.name.endsWith('/')) return false;
        if (
          !r.name ||
          r.name.length > 512 ||
          r.name.split(/[\\/]/).some((n) => ['__proto__', '..', 'constructor', 'prototype'].includes(n)) ||
          names.has(r.name)
        )
          throw Error('Проверьте имена и повторы в ZIP.');
        names.add(r.name);
        if ((total += r.originalSize) > 128 * MiB || names.size > 3000) throw Error('Превышен лимит ZIP.');
        return true;
      },
    });
    return Object.entries(files).map(([name, data]) => ({
      name,
      size: data.byteLength,
      arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
    }));
  }
  function example() {
    const guid = 'ca'.repeat(16);
    return [
      ['Style.mat', '%YAML 1.1\nMaterial:\n m_Name: Mango'],
      ['Style.mat.meta', 'guid: ' + guid],
      [
        'Room.unity',
        '%YAML 1.1\n- {fileID: 1, guid: ' +
          guid +
          ', type: 2}\n- {fileID: 2, guid: ' +
          'b7'.repeat(16) +
          ', type: 2}',
      ],
      ['Room.unity.meta', 'guid: ' + '31'.repeat(16)],
      ['Bench.obj', 'o Bench\n'],
    ].map(([path, t]) => new File([t], 'Assets/' + path));
  }
  async function audit(files, seq) {
    const list = files.map((f) => ({ f, path: (f.webkitRelativePath || f.name).replaceAll('\\', '/') }));
    if (list.length > 3000 || list.reduce((n, x) => n + x.f.size, 0) > 128 * MiB)
      throw Error('Выберите меньшую папку или архив.');
    const nested = list.some((x) => /(^|\/)Assets\//.test(x.path));
    const entries = new Map(),
      known = new Map(),
      metadata = new Map(),
      dirs = new Set(),
      issues = [],
      assets = [];
    for (let { path, f } of list) {
      const hit = path.match(/(?:^|\/)Assets\/(.+)$/);
      if (nested && !hit) continue;
      if (hit) path = hit[1];
      if (
        !path ||
        path.startsWith('/') ||
        path.includes('\0') ||
        path.length > 512 ||
        path.split('/').includes('..') ||
        entries.has(path)
      )
        throw Error('Некорректный или повторяющийся путь в Assets.');
      if (path.split('/').some((n) => n.startsWith('.'))) continue;
      entries.set(path, f);
      for (let n = path.indexOf('/'); n > 0; n = path.indexOf('/', n + 1)) dirs.add(path.slice(0, n));
    }
    if (!entries.size) throw Error('Не найдены файлы Assets.');
    let size = 0,
      memory = 0,
      count = 0;
    const dec = new TextDecoder();
    for (const [path, f] of entries) {
      if (!root.isConnected || seq !== version) return;
      if (++count % 20 === 0) e('auditMsg').textContent = 'Обработано ' + count + ' из ' + entries.size;
      const data = await f.arrayBuffer(),
        sha = await hash(data);
      if (path.endsWith('.meta')) {
        const base = path.slice(0, -5),
          guid = dec
            .decode(data.slice(0, 65536))
            .match(/^guid:\s*([a-f0-9]{32})\s*$/im)?.[1]
            ?.toLowerCase();
        if (!entries.has(base) && !dirs.has(base)) issues.push('Нет ресурса для ' + path);
        if (!guid) issues.push('Нет корректного GUID в ' + path);
        else if (known.has(guid)) issues.push('Повтор GUID · ' + path + ' и ' + known.get(guid));
        else if (entries.has(base) || dirs.has(base)) known.set(guid, base);
        metadata.set(base, { guid: guid || '', meta: sha });
        continue;
      }
      size += f.size;
      const asset = { path, size: f.size, hash: sha, refs: [] };
      if (
        /\.(unity|asset|prefab|mat|anim|controller|playable|overridecontroller|spriteatlas|terrainlayer)$/i.test(
          path,
        )
      ) {
        if (f.size > 6 * MiB || new Uint8Array(data, 0, Math.min(data.byteLength, 256)).includes(0)) {
          issues.push('Зависимости пропущены · ' + path);
        } else {
          const refs = new Set();
          for (const m of dec.decode(data).matchAll(/\bguid:\s*([0-9a-f]{32})\b/gi)) {
            const id = m[1].toLowerCase();
            if (!/^0{16}[0def]0{15}$/.test(id)) refs.add(id);
            if (refs.size > 512) {
              issues.push('Учтены первые 512 ссылок · ' + path);
              break;
            }
          }
          asset.refs = [...refs].slice(0, 512);
        }
      }
      if (/\.png$/i.test(path) && data.byteLength >= 24) {
        const v = new DataView(data),
          w = v.getUint32(16),
          h = v.getUint32(20);
        if (
          v.getUint32(0) === 0x89504e47 &&
          v.getUint32(4) === 0x0d0a1a0a &&
          w > 0 &&
          w <= 65536 &&
          h > 0 &&
          h <= 65536
        ) {
          asset.png = [w, h];
          memory += w * h * 4;
          if (Math.max(w, h) > 4096) issues.push('Крупная текстура · ' + path + ' · ' + w + '×' + h);
        } else issues.push('Проверьте заголовок PNG · ' + path);
      }
      assets.push(asset);
    }
    if (!assets.length) throw Error('Выберите ресурсы вместе с .meta.');
    for (const a of assets) {
      Object.assign(a, metadata.get(a.path) || { guid: '', meta: '' });
      if (!metadata.has(a.path)) issues.push('Нет .meta · ' + a.path);
      const missing = a.refs.filter((id) => !known.has(id));
      if (missing.length)
        issues.push(
          'GUID вне набора · ' + a.path + ' · ' + missing.length + ' · ' + missing.slice(0, 4).join(', '),
        );
    }
    if (seq !== version || !root.isConnected) return;
    assets.sort((a, b) => b.size - a.size);
    report = { schema: 'mango-assets/1', assets, size, memory, issues };
    e('report').hidden = false;
    e('base').value = '';
    e('find').value = '';
    e('changes').replaceChildren();
    e('totals').innerHTML = [
      [assets.length, 'Файлов'],
      [pretty(size), 'На диске'],
      [pretty(memory), 'PNG в памяти'],
    ]
      .map(([v, k]) => `<div><strong>${v}</strong>${k}</div>`)
      .join('');
    e('warn').textContent = 'Проверить · ' + issues.length;
    issueList(e('issues'), issues.length ? issues : ['Замечаний в проверенной части нет.']);
    e('auditMsg').textContent = 'Проверка завершена.';
    show();
  }
  function show() {
    const q = e('find').value.toLowerCase();
    const found = report.assets.filter((a) => [a.path, a.guid, ...a.refs].join(' ').toLowerCase().includes(q));
    e('foundAssets').textContent = 'Найдено ' + found.length;
    e('assets').innerHTML =
      found
        .slice(0, 150)
        .map(
          (a) =>
            `<details><summary>${esc(a.path)} · ${pretty(a.size)}</summary><small>GUID · ${a.guid || 'нет'}${a.png ? ' · PNG ' + a.png.join('×') : ''}<br>Связи · ${a.refs.join(' · ') || 'нет'}</small></details>`,
        )
        .join('') + (found.length > 150 ? '<p>Первые 150. Уточните запрос или скачайте полный отчёт.</p>' : '');
  }
  async function start(load) {
    const seq = ++version;
    e('report').hidden = true;
    e('auditMsg').textContent = 'Читаю ресурсы…';
    try {
      await audit(await load(), seq);
    } catch (err) {
      if (seq === version) e('auditMsg').textContent = 'Не удалось прочитать набор. ' + err.message;
    }
  }
  e('fixture').onclick = () => start(example);
  for (const k of ['folder', 'zip'])
    e(k).onchange = (ev) => {
      const files = [...ev.target.files];
      ev.target.value = '';
      if (files.length) start(() => (k === 'zip' ? unpack(files[0]) : files));
    };
  e('find').oninput = show;
  e('auditSave').onclick = () => download(JSON.stringify(report, null, 2), 'json', 'application/json');
  e('auditCsv').onclick = () => {
    const cell = (v) =>
      '"' +
      String(v)
        .replace(/^[\s]*[=+@-]/, "'$&")
        .replaceAll('"', '""') +
      '"';
    download(
      '\ufeff' +
        [
          ['Файл', 'Байт', 'GUID', 'SHA-256', 'Связи'],
          ...report.assets.map((a) => [a.path, a.size, a.guid, a.hash, a.refs.join(' ')]),
        ]
          .map((line) => line.map(cell).join(';'))
          .join('\r\n'),
      'csv',
      'text/csv;charset=utf-8',
    );
  };
  e('base').onchange = async (ev) => {
    const file = ev.target.files[0],
      seq = version;
    if (!file) return;
    try {
      if (file.size > 32 * MiB) throw Error();
      const prev = JSON.parse(await file.text());
      if (seq !== version) return;
      if (
        prev.schema !== 'mango-assets/1' ||
        !Array.isArray(prev.assets) ||
        prev.assets.length > 3000 ||
        prev.assets.some((a) => typeof a.path !== 'string' || typeof a.hash !== 'string')
      )
        throw Error();
      const old = new Map(prev.assets.map((a) => [a.path, a])),
        changes = [];
      for (const a of report.assets) {
        const p = old.get(a.path);
        if (!p) changes.push('Добавлен · ' + a.path);
        else if (p.hash !== a.hash || p.meta !== a.meta || p.guid !== a.guid)
          changes.push('Изменён · ' + a.path);
        old.delete(a.path);
      }
      old.forEach((a) => changes.push('Удалён · ' + a.path));
      issueList(e('changes'), ['Изменений · ' + changes.length, ...changes]);
    } catch {
      e('changes').textContent = 'Нужен предыдущий отчёт Mango Assets JSON.';
    }
  };
}
