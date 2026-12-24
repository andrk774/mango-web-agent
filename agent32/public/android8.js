'use strict';
// Read the ZIP directory and the manifest only. No filesystem extraction or execution.
const android8 = (() => {
  const fail = () => {
    throw Error('Повреждённый или неподдерживаемый файл Android.');
  };
  const android = 'http://schemas.android.com/apk/res/android';
  const decoder = new TextDecoder('utf-8', { fatal: true });
  function parseXML(text, source = false) {
    if (text.length > 2097152 || /<!DOCTYPE|<!ENTITY/i.test(text))
      throw Error('Допустим XML до 2 МиБ без DTD.');
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    const root = doc.documentElement;
    if (doc.querySelector('parsererror') || !['manifest', 'resources'].includes(root.nodeName))
      throw Error('Проверьте XML, пространства имён и корневой тег manifest или resources.');
    if (source && root.nodeName === 'resources') {
      const names = new Set();
      for (const e of root.children)
        if (e.tagName === 'string') {
          const name = e.getAttribute('name');
          if (!name || names.has(name)) throw Error('Проверьте пустые и повторяющиеся имена строк.');
          names.add(name);
        }
    }
    return doc;
  }
  // Android ResXMLTree, UTF-8 and UTF-16 string pools, scalar and reference attributes.
  function binaryXml(bytes) {
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
    const u = (p) => v.getUint32(p, true),
      s = (p) => v.getUint16(p, true);
    if (bytes.length < 8 || s(0) !== 3 || u(4) !== bytes.length) fail();
    const pool = [],
      ns = new Map([[android, 'android']]),
      stack = [];
    let emitted = 0,
      out = '',
      work = 0;
    const str = (i) => {
      if (i >= pool.length) fail();
      return pool[i];
    };
    const attrName = (n, k) => {
      const name = str(k),
        prefix = n === 0xffffffff ? '' : ns.get(str(n));
      if (!/^[\w.-]+$/.test(name)) fail();
      return (prefix ? prefix + ':' : '') + name;
    };
    function value(a) {
      if (u(a + 8) !== 0xffffffff) return str(u(a + 8));
      const kind = v.getUint8(a + 15),
        data = u(a + 16);
      if (kind === 3) return str(data);
      if (kind === 18) return data ? 'true' : 'false';
      if (kind === 16) return String(data | 0);
      return (kind === 1 ? '@' : kind === 2 ? '?' : '') + '0x' + data.toString(16).padStart(8, '0');
    }
    function push(line) {
      emitted += line.length;
      if (emitted > 2097152) fail();
      out += line;
    }
    for (let p = s(2); p < bytes.length; ) {
      const type = s(p),
        header = s(p + 2),
        end = p + u(p + 4),
        q = p + header;
      if (header < 8 || end > bytes.length || end < q || ++work > 4194304) fail();
      if (type === 1) {
        const count = u(p + 8),
          utf8 = u(p + 16) & 256,
          start = p + u(p + 20);
        if (count > 65535 || q + 4 * count > start || start > end) fail();
        const read = new TextDecoder(utf8 ? 'utf-8' : 'utf-16le', { fatal: true });
        for (let i = 0; i < count; i++) {
          let at = start + u(q + i * 4);
          if (at >= end) fail();
          let len;
          if (utf8) {
            at += bytes[at] & 128 ? 2 : 1;
            len = bytes[at++];
            if (len & 128) len = ((len & 127) << 8) + bytes[at++];
          } else {
            len = s(at);
            at += 2;
            if (len & 32768) {
              len = (len & 32767) * 65536 + s(at);
              at += 2;
            }
            len *= 2;
          }
          if (!Number.isInteger(len) || len > 65536 || at + len > end || (work += len) > 4194304) fail();
          pool.push(read.decode(bytes.subarray(at, at + len)));
        }
      } else if (type === 0x100) {
        const prefix = u(q) === 0xffffffff ? '' : str(u(q));
        if (prefix && /^[\w.-]{1,50}$/.test(prefix)) ns.set(str(u(q + 4)), prefix);
      } else if (type === 0x102) {
        if (stack.length > 100 || q + 20 > end) fail();
        const tag = attrName(u(q), u(q + 4)),
          start = q + s(q + 8),
          size = s(q + 10),
          count = s(q + 12);
        if (start < q + 20 || size < 20 || start + size * count > end) fail();
        push('  '.repeat(stack.length) + '<' + tag);
        if (!stack.length) for (const [uri, prefix] of ns) push(' xmlns:' + prefix + '="' + esc(uri) + '"');
        for (let i = 0; i < count; i++) {
          const a = start + size * i;
          push(' ' + attrName(u(a), u(a + 4)) + '="' + esc(value(a)) + '"');
        }
        push('>\n');
        stack.push(tag);
      } else if (type === 0x103) {
        const tag = attrName(u(q), u(q + 4));
        if (stack.pop() !== tag) fail();
        push('  '.repeat(stack.length) + '</' + tag + '>\n');
      }
      p = end;
    }
    if (stack.length) fail();
    return out;
  }
  function crc32(bytes) {
    let c = 0xffffffff;
    for (const b of bytes) {
      c ^= b;
      for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
    return ~c >>> 0;
  }
  async function read(file) {
    const size = file.size;
    if (size > 512 * 1024 ** 2 || size < 22) throw Error('Выберите APK до 512 МиБ.');
    const view = async (offset, n) => {
      if (offset < 0 || n < 0 || offset + n > size) fail();
      return new DataView(await file.slice(offset, offset + n).arrayBuffer());
    };
    const tail = await view(Math.max(size - 65557, 0), Math.min(size, 65557));
    let e = tail.byteLength - 22;
    while (
      e >= 0 &&
      !(tail.getUint32(e, true) === 0x06054b50 && e + 22 + tail.getUint16(e + 20, true) === tail.byteLength)
    )
      e--;
    if (e < 0 || tail.getUint32(e + 4, true)) fail();
    const count = tail.getUint16(e + 10, true),
      length = tail.getUint32(e + 12, true),
      off = tail.getUint32(e + 16, true);
    if (!count || count > 50000 || length > 12 * 1024 ** 2 || off + length > size - tail.byteLength + e)
      fail();
    const d = await view(off, length),
      items = new Map();
    let manifest;
    for (let p = 0, i = 0; i < count; i++) {
      if (p + 46 > length || d.getUint32(p, true) !== 0x02014b50) fail();
      const n = d.getUint16(p + 28, true);
      if (!n || n > 1024 || p + 46 + n > length) fail();
      const name = decoder.decode(new Uint8Array(d.buffer, p + 46, n));
      if (items.has(name) || name.includes('\0')) fail();
      const item = { name, bytes: d.getUint32(p + 24, true), crc: d.getUint32(p + 16, true) };
      items.set(name, item);
      if (name === 'AndroidManifest.xml') {
        if (d.getUint16(p + 8, true) & 1) fail();
        manifest = {
          ...item,
          method: d.getUint16(p + 10, true),
          length: d.getUint32(p + 20, true),
          at: d.getUint32(p + 42, true),
        };
      }
      p += 46 + n + d.getUint16(p + 30, true) + d.getUint16(p + 32, true);
      if (p > length) fail();
    }
    if (!manifest) throw Error('В пакете нет AndroidManifest.xml.');
    const m = manifest;
    if (m.bytes > 2 * 1024 ** 2 || m.length > 3 * 1024 ** 2 || ![0, 8].includes(m.method)) fail();
    const h = await view(m.at, 30);
    if (h.getUint32(0, true) !== 0x04034b50 || h.getUint16(8, true) !== m.method) fail();
    const start = m.at + 30 + h.getUint16(26, true) + h.getUint16(28, true);
    if (start + m.length > off) fail();
    const content = file.slice(start, start + m.length);
    let buf;
    if (m.method === 8) {
      const reader = content.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
      buf = new Uint8Array(m.bytes);
      let n = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (n + value.length > m.bytes) {
          await reader.cancel();
          fail();
        }
        buf.set(value, n);
        n += value.length;
      }
      if (n !== m.bytes) fail();
    } else buf = new Uint8Array(await content.arrayBuffer());
    if (buf.length !== m.bytes || crc32(buf) !== m.crc) fail();
    const xml = buf[0] === 3 ? binaryXml(buf) : decoder.decode(buf);
    const doc = parseXML(xml),
      root = doc.documentElement;
    if (root.tagName !== 'manifest') fail();
    const attr = (el, k) => el?.getAttributeNS(android, k) || '';
    const sdk = doc.querySelector('uses-sdk');
    const names = [...items.keys()];
    const info = {
      package: root.getAttribute('package') || '',
      version: attr(root, 'versionName'),
      code: attr(root, 'versionCode'),
      minSDK: attr(sdk, 'minSdkVersion'),
      targetSDK: attr(sdk, 'targetSdkVersion'),
      dex: names.filter((n) => /^classes\d*\.dex$/.test(n)),
      abi: [...new Set(names.map((n) => n.match(/^lib\/([^/]+)\/[^/]+\.so$/)?.[1]).filter(Boolean))],
      permissions: [
        ...new Set(
          [...doc.querySelectorAll('uses-permission,uses-permission-sdk-23')]
            .map((el) => attr(el, 'name'))
            .filter(Boolean),
        ),
      ],
      components: [...doc.querySelectorAll('activity,activity-alias,service,provider,receiver')].map(
        (el) => el.tagName + ' · ' + attr(el, 'name'),
      ),
      fileCount: items.size,
      bytes: size,
    };
    return { info, items, xml };
  }
  function difference(a, b) {
    const rows = [];
    for (const [key, v] of b.items) {
      const old = a.items.get(key);
      if (!old) rows.push(['Добавлен', key]);
      else if (old.crc !== v.crc || old.bytes !== v.bytes) rows.push(['Изменён', key]);
    }
    for (const k of a.items.keys()) if (!b.items.has(k)) rows.push(['Убран', k]);
    return rows;
  }
  return { read, parseXML, difference };
})();

function androidStudio8(root) {
  root.innerHTML = `<div class="n8">
    <div class="panel">
      <h2>Состав сборки</h2>
      <p>Выберите собственный APK до 512 МиБ. Чтение выполняется в браузере. Проверка подписи и запуск приложения не выполняются.</p>
      <div class="p6cols"><label>Основной APK<input type="file" id="apk-main" accept=".apk"></label>
      <label>Следующая сборка<input type="file" id="apk-next" accept=".apk"></label></div>
      <p role="status" id="apk-status"></p><div id="apk-info"></div>
      <div id="apk-diff"></div>
      <div id="apk-files" hidden><h3>Файлы и ресурсы</h3>
      <div class="row"><select id="apk-group" aria-label="Категория"><option value="">Все разделы</option>${['res/', 'assets/', 'lib/', 'META-INF/', 'classes', 'resources.arsc'].map((s) => `<option>${s}</option>`).join('')}</select>
      <input type="search" placeholder="Поиск по имени файла" aria-label="Поиск в APK" id="apk-search"></div>
      <div id="apk-tree"></div><div class="row"><button id="apk-more">Показать ещё</button><button id="apk-json">Отчёт JSON</button><button id="apk-xml">Манифест XML</button></div></div>
    </div>
    <div class="panel"><h2>Редактор исходных ресурсов</h2>
    <p>Откройте исходный AndroidManifest.xml или XML из папки res/values своего проекта. Сохраняется отдельная копия. Сборка и подпись остаются в Android Studio.</p>
    <label>Исходный XML UTF-8 до 2 МиБ<input id="apk-source" type="file" accept=".xml"></label>
    <div class="row"><button id="apk-readlines">Показать строки</button><button id="apk-demo">Пример strings.xml</button></div>
    <div id="apk-translations" hidden>
      <label>Имя строки<select id="apk-key"></select></label>
      <label>Новое значение<textarea id="apk-value" rows="2" maxlength="4000"></textarea></label>
      <button id="apk-apply">Применить к XML</button><small> Изменится открытый текст. Сохраните результат отдельным файлом.</small>
    </div>
    <label>Редактирование XML<textarea id="apk-editor" rows="12" spellcheck="false"></textarea></label>
    <div class="row"><button id="apk-check">Проверить XML</button><button id="apk-restore">Вернуть исходный</button><button class="primary" id="apk-save">Скачать копию</button></div>
    <p role="status" id="apk-note"></p></div>
    </div>`;
  const el = (k) => root.querySelector('#apk-' + k);
  const data = {},
    seq = { main: 0, next: 0 };
  let limit = 80,
    base = '',
    fileName = '',
    dirty = false,
    editSeq = 0;
  p6Dirty = () => dirty;
  p6Cleanup = () => {
    seq.main++;
    seq.next++;
    editSeq++;
  };
  const list = (label, items) =>
    `<details><summary>${label} · ${items.length}</summary>${items
      .slice(0, 500)
      .map((t) => `<div>${esc(t)}</div>`)
      .join('')}${items.length > 500 ? 'Первые 500 записей. Полный перечень в JSON.' : ''}</details>`;
  function tree() {
    const q = el('search').value.trim().toLowerCase(),
      group = el('group').value;
    const files = [...data.main.items.values()].filter(
      (f) => f.name.startsWith(group) && f.name.toLowerCase().includes(q),
    );
    const folders = new Map();
    for (const f of files.slice(0, limit)) {
      const dir = f.name.includes('/') ? f.name.slice(0, f.name.indexOf('/')) : 'Корень';
      if (!folders.has(dir)) folders.set(dir, []);
      folders.get(dir).push(f);
    }
    el('tree').innerHTML =
      `<p>Показано ${Math.min(limit, files.length)} из ${files.length}</p>` +
      [...folders]
        .map(
          ([name, items]) =>
            `<details open><summary>${esc(name)}</summary>${items.map((f) => `<div class="rt-line"><span>${esc(f.name)}</span><small>${f.bytes.toLocaleString('ru')} Б</small></div>`).join('')}</details>`,
        )
        .join('');
    el('more').hidden = files.length <= limit;
  }
  function render() {
    const a = data.main,
      b = data.next;
    el('info').textContent = '';
    el('diff').textContent = '';
    el('files').hidden = !a;
    if (!a) {
      if (b) el('diff').textContent = 'Выберите основной APK для сравнения.';
      return;
    }
    const i = a.info;
    el('info').innerHTML =
      `<h3>${esc(i.package)} · ${esc(i.version || 'без версии')}${i.code ? ' (' + esc(i.code) + ')' : ''}</h3>
      <p>SDK min ${esc(i.minSDK) || '—'} · target ${esc(i.targetSDK) || '—'} · ABI ${esc(i.abi.join(', ')) || '—'}</p>
      <div class="n8-stats"><div><small>Размер</small><strong>${i.bytes < 10486 ? i.bytes + ' Б' : (i.bytes / 1048576).toFixed(2) + ' МиБ'}</strong></div>
      <div><small>Файлов</small><strong>${i.fileCount}</strong></div><div><small>DEX</small><strong>${i.dex.length}</strong></div></div>
      ${list('Разрешения', i.permissions)}${list('Компоненты', i.components)}${list('DEX', i.dex)}
      <details><summary>AndroidManifest.xml</summary><p>Восстановленное представление. Ссылки на ресурсы могут быть числовыми.</p><pre>${esc(a.xml)}</pre></details>`;
    if (b) {
      const j = b.info,
        rows = android8.difference(a, b);
      const add = j.permissions.filter((k) => !i.permissions.includes(k)),
        remove = i.permissions.filter((k) => !j.permissions.includes(k));
      el('diff').innerHTML = `<h3>Сравнение · ${esc(i.version)} → ${esc(j.version)}</h3>
        <p>${i.package !== j.package ? 'Имена пакетов отличаются. ' : ''}Разница в размере · ${(j.bytes - i.bytes).toLocaleString('ru')} Б. Файлы сопоставлены по пути, размеру и CRC32.</p>
        ${list('Добавлены разрешения', add)}${list('Убраны разрешения', remove)}${list(
          'Изменения файлов',
          rows.map((x) => x.join(' · ')),
        )}`;
    }
    tree();
  }
  for (const k of ['main', 'next'])
    el(k).onchange = async () => {
      const file = el(k).files[0],
        id = ++seq[k];
      data[k] = null;
      render();
      limit = 80;
      if (!file) return;
      el('status').textContent = 'Читаю APK…';
      try {
        const v = await android8.read(file);
        if (id !== seq[k]) return;
        data[k] = v;
        render();
        el('status').textContent = 'Готово · ' + file.name;
      } catch (e) {
        if (id === seq[k]) el('status').textContent = 'Не удалось прочитать APK. ' + e.message;
      }
    };
  el('group').onchange = el('search').oninput = () => {
    limit = 80;
    tree();
  };
  el('more').onclick = () => {
    limit += 80;
    tree();
  };
  el('json').onclick = () =>
    mvDownload(
      JSON.stringify(
        {
          current: data.main.info,
          next: data.next?.info,
          changes: data.next ? android8.difference(data.main, data.next) : undefined,
        },
        null,
        2,
      ),
      'Mango-build.json',
      'application/json',
    );
  el('xml').onclick = () => mvDownload(data.main.xml, 'AndroidManifest-view.xml', 'application/xml');
  const editor = el('editor');
  const translations = el('translations');
  editor.oninput = () => {
    editSeq++;
    dirty = base !== editor.value;
    el('note').textContent = '';
    translations.hidden = true;
  };
  el('demo').onclick = () => {
    if (dirty && !confirm('Заменить черновик примером?')) return;
    fileName = 'strings.xml';
    base = editor.value =
      '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n  <string name="app_name">Mango</string>\n  <string name="welcome">Добро пожаловать</string>\n</resources>';
    editor.oninput();
    el('readlines').click();
  };
  el('readlines').onclick = () => {
    try {
      const doc = android8.parseXML(editor.value, true);
      const entries = [...doc.documentElement.children].filter(
        (x) => x.tagName === 'string' && x.children.length === 0,
      );
      if (!entries.length)
        throw Error(
          'Для простой правки выберите файл ресурсов с текстовыми элементами string. Разметку и манифест редактируйте в поле XML.',
        );
      const menu = el('key');
      menu.replaceChildren(
        ...entries.slice(0, 3000).map((node, i) => new Option(node.getAttribute('name'), i)),
      );
      menu.onchange = () => {
        el('value').value = entries[+menu.value].textContent;
      };
      menu.onchange();
      translations.hidden = false;
      el('note').textContent =
        'Доступно строк · ' + menu.length + '. Элементы со вложенной разметкой редактируются в XML.';
      el('apply').onclick = () => {
        entries[+menu.value].textContent = el('value').value;
        const declaration = editor.value.match(/^\s*<\?xml[^>]*>\s*/i)?.[0] || '';
        editor.value = declaration + new XMLSerializer().serializeToString(doc);
        editor.oninput();
        el('check').click();
      };
    } catch (e) {
      el('note').textContent = e.message;
    }
  };
  el('source').onchange = async () => {
    const f = el('source').files[0];
    el('source').value = '';
    if (!f || (dirty && !confirm('Заменить правки в редакторе?'))) return;
    const id = ++editSeq;
    try {
      if (f.size > 2097152) throw Error('Выберите XML до 2 МиБ.');
      const text = new TextDecoder('utf-8', { fatal: true }).decode(await f.arrayBuffer());
      if (id !== editSeq) return;
      base = editor.value = text;
      dirty = false;
      translations.hidden = true;
      fileName = f.name;
      el('check').click();
    } catch (e) {
      if (id === editSeq) el('note').textContent = e.message;
    }
  };
  el('restore').onclick = () => {
    if (!dirty || confirm('Отменить изменения?')) {
      editor.value = base;
      editor.oninput();
    }
  };
  el('save').onclick = el('check').onclick = (e) => {
    try {
      const doc = android8.parseXML(editor.value, true);
      const manifest = doc.documentElement.tagName === 'manifest';
      if (/<\?xml[^>]*encoding\s*=\s*["'](?!UTF-8["'])/i.test(editor.value))
        throw Error('Укажите кодировку UTF-8 в объявлении XML.');
      el('note').textContent =
        'XML корректен · ' +
        doc.documentElement.tagName +
        ' · элементов ' +
        doc.getElementsByTagName('*').length +
        '. Для полной проверки соберите свой проект.';
      if (e.currentTarget === el('save')) {
        const filename = manifest
          ? 'AndroidManifest.xml'
          : /^[\w-]+\.xml$/i.test(fileName) && fileName !== 'AndroidManifest.xml'
            ? fileName
            : 'strings.xml';
        mvDownload(editor.value, filename, 'application/xml');
        dirty = false;
      }
    } catch (e) {
      el('note').textContent = e.message;
    }
  };
}
