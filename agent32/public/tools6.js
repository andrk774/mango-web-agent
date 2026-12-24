'use strict';
const p6Load = async (name) => {
  const script = document.createElement('script');
  script.src = name;
  await new Promise((res, rej) => {
    script.onload = res;
    script.onerror = () => rej(Error('Не удалось загрузить ' + name));
    document.head.append(script);
  });
};
async function p6Blob(path, payload, name) {
  const res = await fetch('api/plugins/' + path, {
    method: 'POST',
    headers: { 'X-Mango': '1', 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const d = await res.json().catch(() => ({}));
    throw Error(typeof d.detail === 'string' ? d.detail : 'Проверьте размер и формат данных.');
  }
  mvDownload(await res.blob(), name);
}
const p6Field = (id, label, value = '', type = 'text') =>
  `<label>${esc(label)}<input id="p6${id}" type="${type}" value="${esc(value)}"></label>`;
const p6Area = (id, label, value = '', rows = 7) =>
  `<label>${esc(label)}<textarea id="p6${id}" rows="${rows}">${esc(value)}</textarea></label>`;
const p6Panel = (s) => '<section class="panel column">' + s + '</section>';
const p6Row = (s) => '<div class="row">' + s + '</div>';
const p6Table = (rows) =>
  '<div style="overflow:auto"><table>' +
  rows
    .map(
      (r, i) =>
        '<tr>' + r.map((v) => (i ? '<td>' + esc(v) + '</td>' : '<th>' + esc(v) + '</th>')).join('') + '</tr>',
    )
    .join('') +
  '</table></div>';
const p6val = (k) => $('p6' + k).value;
const p6Action = (a, n, k = '', cls = 'small') => p6Button(a, n, k, cls);
const p6Primary = (a, n, k) => p6Button(a, n, k, 'primary');
const p6File = (ext) =>
  `<label>Добавить в библиотеку<input id="p6upload" type="file" accept="${ext}"></label>`;
function p6Parse(s, delimiter = ',') {
  const rows = [];
  let line = [],
    field = '',
    quoted = false;
  s = s.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '"' && quoted && s[i + 1] === '"') {
      field += '"';
      i++;
    } else if (c === '"' && (quoted || !field)) quoted = !quoted;
    else if (!quoted && (c === delimiter || c === '\n')) {
      line.push(field);
      field = '';
      if (c === '\n') {
        rows.push(line);
        line = [];
      }
    } else field += c;
  }
  if (quoted) throw Error('Закройте кавычки в CSV.');
  if (line.length || field || s.endsWith('"')) rows.push([...line, field]);
  if (rows.length > 1001 || rows.some((r) => r.length > 50))
    throw Error('Максимум 1001 строка и 50 столбцов.');
  return rows;
}
const p6Csv = (rows) =>
  rows.map((r) => r.map((x) => '"' + String(x ?? '').replaceAll('"', '""') + '"').join(',')).join('\n');
const p6Slides = (s) =>
  s
    .split(/^---\s*$/m)
    .map((t) => t.trim())
    .filter(Boolean)
    .map((t) => {
      const [title, ...lines] = t.split('\n');
      return [title, lines.join('\n').trim()];
    });
async function p6Pptx(title, text) {
  const pages = p6Slides(text);
  if (
    !pages.length ||
    pages.length > 40 ||
    pages.some(([h, b]) => h.length > 90 || b.length > 800 || b.split('\n').length > 13)
  )
    throw Error('До 40 слайдов. Заголовок до 90 знаков, текст до 800 знаков и 13 строк.');
  if (!window.PptxGenJS) await p6Load('pptxgen.bundle.js');
  const file = new window.PptxGenJS();
  file.author = 'Mango Slides';
  file.title = title;
  file.layout = 'LAYOUT_WIDE';
  pages.forEach(([h, b], i) => {
    const page = file.addSlide(),
      dark = i % 2 === 0;
    page.background = { color: dark ? '222548' : 'F4F3FD' };
    const put = (s, x, y, w, height, size, fg, bold = false) =>
      page.addText(s, {
        x,
        y,
        w,
        h: height,
        fontFace: 'Arial',
        fontSize: size,
        bold,
        color: fg,
        margin: 0,
        valign: 'middle',
        fit: 'shrink',
      });
    put(title.slice(0, 65), 0.83, 0.52, 10, 0.36, 14, dark ? '95E6D1' : '5548D4', true);
    put(
      String(i + 1).padStart(2, '0') + ' / ' + pages.length,
      11.27,
      0.52,
      1.4,
      0.36,
      14,
      dark ? '95E6D1' : '5548D4',
    );
    put(h, 0.83, 1.2, 11.5, 1.65, h.length > 55 ? 30 : 40, dark ? 'FFFFFF' : '222548', true);
    put(b, 0.85, 3, 11.3, 3.88, b.length > 430 ? 14 : 21, dark ? 'DCDEF7' : '404765');
  });
  await file.writeFile({ fileName: title + '.pptx' });
}
const p6Samples = {
  pages: [
    'План запуска',
    '# Что готово\n- Собрана первая версия\n- Открыт доступ к тестированию\n\n## Следующий шаг\nСобрать обратную связь.',
  ],
  office: ['Отчёт', 'Итоги работы\n\nОпишите изменения и укажите, как вы их проверили.'],
  slides: [
    'Mango Web Agent',
    'Рабочая платформа\nЛокальные инструменты в одном окне\n---\nПорядок работы\n01    Подготовить материалы\n02    Проверить результат\n03    Экспортировать файлы',
  ],
  sheets: ['План работ', 'Задача,План,Факт\nПрототип,8,6\nПроверка,4,5\nДокументация,3,3'],
  developer: [
    'План разработки',
    '[ ] Описать условие приёмки\n[ ] Написать тест и увидеть ожидаемую ошибку\n[ ] Реализовать минимальное решение\n[ ] Повторить тест и проверить регрессии\n[ ] Провести рефакторинг',
  ],
};
async function p6Editor(root, k, data, c) {
  const url = 'plugins/' + k + '/',
    b = p6Action,
    formats =
      k === 'sheets' ? ['xlsx', 'csv'] : k === 'slides' ? ['pptx', 'md'] : ['docx', 'odt', 'pdf', 'md'];
  const drafts = await api(url + 'drafts');
  if (!root.isConnected) return;
  let current = { id: '', revision: 0 },
    files = [],
    changed = false;
  const [title, source] = p6Samples[k];
  p6Dirty = () => changed || !!$('p6frame');
  root.innerHTML =
    p6Panel(
      p6Row(
        `<select id="p6items" aria-label="Сохранённые записи" class="grow"></select>` +
          b('load', 'Открыть') +
          b('new', 'Новая запись') +
          (k === 'pages'
            ? b('open', 'Pages Live', 'room')
            : ['slides', 'office', 'sheets'].includes(k)
              ? b('open', 'Визуальный редактор', 'office9')
              : ''),
      ) +
        '<div class="p6cols">' +
        p6Field('space', 'Пространство', 'Личное') +
        p6Field('title', 'Название', c.title || title) +
        '</div>' +
        (['office', 'sheets', 'pages'].includes(k)
          ? `<details><summary>Импорт из файла</summary>${p6File(k === 'sheets' ? '.csv,.xlsx' : '.docx,.md,.txt,.pdf')}<div class="row"><select id="p6filelist" aria-label="Файл"></select>${b('import', 'Загрузить текст')}</div>
 <small>${k === 'sheets' ? 'Импорт значений первого листа. Формулы и оформление не переносятся.' : 'Импортируется текст без исходного форматирования.'}</small></details>`
          : '') +
        p6Area(
          'text',
          {
            sheets: 'CSV с разделителем-запятой',
            slides: 'Первая строка — заголовок. Разделяйте слайды строкой ---',
            developer: 'По одной задаче на строку. Отмечайте готовые задачи ниже.',
            pages: 'Markdown · заголовки и списки',
          }[k] || 'Содержимое',
          c.text ?? source,
          8,
        ) +
        p6Row(
          p6Primary('save', 'Сохранить') +
            b('clone', 'Сохранить копию') +
            b('remove', 'Удалить') +
            '<small id="p6status">Новая запись</small>',
        ) +
        '<div id="p6versions"></div>',
    ) +
    p6Panel(
      p6Row(
        '<h3>Экспорт</h3>' +
          formats.map((f) => b('download', f.toUpperCase(), f)).join('') +
          (k !== 'slides' ? b('store', formats[0].toUpperCase() + ' в Drive') : '') +
          (k === 'pages' ? b('workspace', 'Все страницы в ZIP для AppFlowy') : '') +
          (k === 'office' ? b('sendDraft', 'Перенести в Mail') : ''),
      ) +
        (k === 'office'
          ? '<small>PDF · ' +
            (data.services.libreoffice ? 'LibreOffice' : 'ReportLab') +
            ' · ODT открывается в LibreOffice</small>'
          : '') +
        (k === 'developer'
          ? p6Row(
              b('mode', 'Playwright · браузер', 'browser') +
                b('mode', 'GitHub · задачи и PR', 'integrations') +
                b('assist', 'Проверить план с ИИ') +
                (data.services.git ? b('git', 'Сводка Git') : '<small>Git · каталог не выбран</small>'),
            ) +
            '<details><summary>Проверить текст на странице</summary><div class="column">' +
            p6Field('url', 'Публичный URL', 'https://demo.mango.example/') +
            p6Field('expected', 'Ожидаемый текст', 'Мастерская Mango') +
            '<label><input id="p6mobile" type="checkbox">Мобильное окно</label>' +
            b('assert', 'Запустить Playwright') +
            '</div></details><pre hidden id="p6answer"></pre>'
          : '') +
        (k === 'sheets'
          ? p6Row(
              b('grid', 'Редактировать в Univer') +
                '<small>Числа длиннее 15 значащих цифр в XLSX сохраняются как текст.</small>',
            ) + '<div id="p6sheet"></div>'
          : '') +
        '<div id="p6preview"></div>',
    );
  if (k === 'developer') {
    const codeDirty = mangoCode7(root, c.pageFiles);
    p6Dirty = () => changed || codeDirty();
  }
  const showList = (id) => {
    $('p6items').innerHTML =
      '<option value="">Сохранённые записи · ' +
      drafts.length +
      '</option>' +
      drafts
        .map((d) => `<option value="${d.id}">${esc(d.space)} / ${esc(d.title)} · v${d.revision}</option>`)
        .join('');
    $('p6items').value = id;
  };
  showList('');
  const preview = () => {
    const s = p6val('text'),
      el = $('p6preview');
    try {
      if (k === 'sheets') {
        const rows = p6Parse(s);
        const totals = (rows[0] || []).map((v, i) => {
          const nums = rows
            .slice(1)
            .map((r) => r[i])
            .filter((x) => x?.trim());
          return nums.length && nums.every((x) => Number.isFinite(Number(x)))
            ? nums.reduce((n, x) => n + Number(x), 0).toLocaleString('ru-RU')
            : '';
        });
        el.innerHTML =
          `<small>Строк данных · ${Math.max(0, rows.length - 1)}. Показаны первые 30 и суммы по всей таблице.</small>` +
          p6Table([...rows.slice(0, 31), ['Σ ' + (totals[0] || ''), ...totals.slice(1)]]);
      } else if (k === 'slides')
        el.innerHTML = p6Slides(s)
          .map(([h, t]) => `<div class="slide6"><h2>${esc(h)}</h2>${esc(t)}</div>`)
          .join('');
      else if (k === 'developer') {
        let done = 0,
          count = 0;
        const lines = s.split('\n').map((line, i) => {
          if (!line.trim()) return '';
          count++;
          const checked = /^\[x\]/i.test(line);
          if (checked) done++;
          return `<label><input type="checkbox" data-task="${i}" ${checked ? 'checked' : ''}>${esc(line.replace(/^\[[ xX]\]\s*/, ''))}</label>`;
        });
        el.innerHTML =
          `<p>Выполнено ${done} из ${count}</p><progress value="${done}" max="${count || 1}"></progress>` +
          lines.join('');
      } else
        el.innerHTML = s
          .split('\n')
          .map((line) =>
            line.startsWith('# ')
              ? '<h2>' + esc(line.slice(2)) + '</h2>'
              : line.startsWith('## ')
                ? '<h3>' + esc(line.slice(3)) + '</h3>'
                : '<div>' + esc(line.replace(/^- /, '• ') || ' ') + '</div>',
          )
          .join('');
    } catch (e) {
      el.textContent = e.message;
    }
  };
  preview();
  let changes = 0,
    action = 0;
  const recovery = recovery7(root, k, (v) => {
    current = { id: '', revision: 0 };
    showList('');
    $('p6versions').replaceChildren();
    populate(v);
    mark();
  });
  function mark() {
    changes++;
    recovery.update({ space: p6val('space'), title: p6val('title'), text: p6val('text') }, p6val('title'));
    changed = true;
    $('p6status').textContent = 'Есть несохранённые изменения';
    preview();
  }
  for (const id of ['p6title', 'p6text', 'p6space']) $(id).oninput = mark;
  $('p6preview').onchange = (e) => {
    if (!e.target.matches('[data-task]')) return;
    const rows = p6val('text').split('\n'),
      i = e.target.dataset.task;
    rows[i] = (e.target.checked ? '[x] ' : '[ ] ') + rows[i].replace(/^\[[ xX]\]\s*/, '');
    $('p6text').value = rows.join('\n');
    mark();
  };
  const listFiles = async () => {
    const result = await api('studio');
    if (!root.isConnected) return;
    files = result.files.filter((f) =>
      (k === 'sheets' ? /\.(csv|xlsx)$/i : /\.(txt|md|docx|pdf)$/i).test(f.name),
    );
    $('p6filelist').innerHTML = opts(Object.fromEntries(files.map((f) => [f.id, f.name])));
  };
  if ($('p6upload')) {
    const initial = listFiles();
    $('p6upload').onchange = async (e) => {
      try {
        const file = e.target.files[0];
        if (!file) return;
        const f = await binary('files', file);
        await initial.catch(()=>{});
        await listFiles();
        if (root.isConnected) $('p6filelist').value = f.id;
      } catch (err) {
        notify(err.message);
      }
    };
    await initial;
    if (!root.isConnected) return;
  }
  function populate(v) {
    for (const name of ['space', 'title', 'text']) $('p6' + name).value = v[name];
    preview();
  }
  function setCurrent(v) {
    current = v;
    populate(v);
    changed = false;
    recovery.clear();
    $('p6status').textContent = 'Сохранено · v' + v.revision;
    $('p6versions').innerHTML = v.history?.length
      ? '<small>Загрузить в редактор предыдущую версию</small> ' +
        v.history.map((h, i) => b('restore', 'v' + h.revision, i)).join(' ')
      : '';
    showList(v.id);
  }
  p6Bind(root, async (act, key) => {
    const title = p6val('title').trim(),
      text = p6val('text'),
      space = p6val('space').trim() || 'Личное';
    if ($('p6frame') && !['apply', 'closegrid'].includes(act))
      throw Error('Перенесите значения из Univer или закройте таблицу без переноса.');
    if (
      ['load', 'restore', 'import'].includes(act) &&
      changed &&
      !confirm('Заменить несохранённые изменения?')
    )
      return;
    const seq = ['load', 'restore', 'import', 'save', 'clone', 'remove'].includes(act) ? ++action : action;
    const version = changes;
    function mayReplace() {
      if (!root.isConnected || seq !== action) return false;
      if (version === changes && !$('p6frame')) return true;
      notify('Вы изменили документ во время загрузки. Правки остались в редакторе.');
      return false;
    }
    if (act === 'new') {
      go('plugins', { id: k, text: '', title: 'Без названия' });
      return;
    }
    if (act === 'load') {
      if (!p6val('items')) throw Error('Выберите сохранённую запись.');
      const v = await api(url + 'drafts/' + p6val('items'));
      if (mayReplace()) setCurrent(v);
    }
    if (act === 'restore') {
      populate(current.history[key]);
      mark();
    }
    if (act === 'save' || act === 'clone') {
      const v = await api(url + 'drafts', {
        title,
        text,
        space,
        id: act === 'clone' ? '' : current.id,
        revision: act === 'clone' ? 0 : current.revision,
      });
      const record = await api(url + 'drafts/' + v.id);
      if (!root.isConnected || seq !== action) return;
      const old = drafts.findIndex((d) => d.id === v.id);
      if (old !== -1) drafts.splice(old, 1);
      drafts.unshift(v);
      if (
        text === p6val('text') &&
        title === p6val('title').trim() &&
        space === (p6val('space').trim() || 'Личное')
      )
        setCurrent(record);
      else {
        current = record;
        showList(v.id);
        mark();
      }
    }
    if (act === 'remove') {
      if (!current.id) throw Error('Сначала откройте сохранённую запись.');
      if (!confirm('Удалить запись и историю версий?')) return;
      await api(url + 'drafts/' + current.id + '?revision=' + current.revision, null, 'DELETE');
      if (mayReplace()) {
        changed = false;
        recovery.clear();
        go('plugins', { id: k });
      }
    }
    if (act === 'import') {
      const file = p6val('filelist');
      if (!file) throw Error('Выберите файл.');
      const v = k === 'sheets' ? await api(url + 'import', { file }) : await api('files/' + file + '/text');
      if (!mayReplace()) return;
      if (v.text.length > 90000) throw Error('Текст больше 90 000 знаков.');
      $('p6text').value = v.text;
      mark();
    }
    if (act === 'workspace') return p6Blob('pages/workspace', { space }, 'Mango-Pages.zip');
    if (act === 'assert') {
      const result = await api(url + 'check', {
        url: p6val('url'),
        expected: p6val('expected'),
        mobile: $('p6mobile').checked,
      });
      if (root.isConnected) {
        $('p6answer').hidden = false;
        $('p6answer').textContent =
          (result.passed ? 'Текст найден' : 'Текст не найден') +
          ' · ' +
          result.title +
          ' · ' +
          (result.mobile ? '390 px' : '1180 px');
      }
    }
    if (act === 'download' || act === 'store') {
      const fmt = act === 'store' ? formats[0] : key;
      if (!title || !text.trim()) throw Error('Укажите заголовок и содержимое.');
      if (fmt === 'pptx') return p6Pptx(title, text);
      if (act === 'store') {
        await api(url + 'export', { title, text, fmt, store: true });
        notify('Файл сохранён в Drive.');
      } else await p6Blob(k + '/export', { title, text, fmt }, title + '.' + fmt);
    }
    if (act === 'sendDraft') go('plugins', { id: 'mail', title, text });
    if (act === 'assist' || act === 'git') {
      const response =
        act === 'git'
          ? await api(url + 'git')
          : await api(url + 'ask', {
              text,
              question: 'Каких проверок не хватает в этом плане? Ответь коротким списком.',
            });
      if (root.isConnected) {
        $('p6answer').hidden = false;
        $('p6answer').textContent = response.summary || response.answer;
      }
    }
    if (act === 'grid') {
      const rows = p6Parse(text);
      $('p6text').readOnly = true;
      $('p6sheet').innerHTML =
        '<iframe id="p6frame" title="Univer" src="sheet6.html"></iframe>' +
        p6Row(b('apply', 'Перенести значения в CSV') + b('closegrid', 'Закрыть без переноса'));
      $('p6frame').onload = () => {
        try {
          $('p6frame').contentWindow.startSheet(rows);
        } catch (e) {
          notify('Univer не запустился. ' + e.message);
        }
      };
    }
    if (act === 'apply') {
      const csv = p6Csv($('p6frame').contentWindow.readSheet());
      if (csv.length > 90000) throw Error('Слишком большая таблица.');
      $('p6text').value = csv;
      mark();
    }
    if (act === 'apply' || act === 'closegrid') {
      $('p6sheet').innerHTML = '';
      $('p6text').readOnly = false;
    }
  });
}

async function tools6(item, data, c, version) {
  const root = $('p6tool'),
    k = item.id;
  if (k === 'assets') return assets93(root);
  if (Object.hasOwn(studio93,k)) return studio93[k](root,data);
  if (k === 'javadesk') return desk92(root);
  if (k === 'office9') return officeStudio9(root);
  if (k === 'tripo') {
    if (!window.tripo11) await p6Load('tripo11.js');
    if (version === epoch && root.isConnected) return window.tripo11(root, data);
    return;
  }
  if (k === 'modelview') return modelView9(root, c.modelFile);
  if (Object.hasOwn(suite9, k)) return suite9[k](root, data);
  if (Object.hasOwn(p6Samples, k)) return p6Editor(root, k, data, c);
  if (k === 'pdf' || k === 'drive') return p6Library(root, k, data);
  if (k === 'mail' || k === 'ai') return p6Assistant(root, k, data, c);
  if (k === 'health' || k === 'finance') return p6Personal(root, k, data);
  if (k === 'recent') return p6Recent(root);
  if (k === 'android') return androidStudio8(root);
  if (k === 'routers') return mangoRouter7(root, location.hash === '#plugins/network');
  if (k === 'diagnostics') return p6Diagnostics(root);
  if (k === 'unity') return p6Unity(root, c);
  if (k === 'pets') return p6Pets(root);
}

async function p6Library(root, k, data) {
  const pdf = k === 'pdf',
    b = p6Action;
  let files = [],
    parts = [],
    pdfDoc = null,
    page = 1;
  const draw = () => {
    const q = p6val('search').toLowerCase();
    $('p6files').innerHTML =
      files
        .filter((f) => f.name.toLowerCase().includes(q))
        .map((f) =>
          p6Row(
            `<b class="grow">${esc(f.name)}</b><small>${bytes(f.size)}</small>` +
              b('text', 'Текст', f.id) +
              (pdf
                ? b('preview', 'Смотреть', f.id) + b('add', 'В сборку', f.id)
                : b('download', 'Скачать', f.id) +
                  (['image/jpeg', 'image/png'].includes(f.type) ? b('unityFile', 'В Unity', f.id) : '') +
                  (data.services.cloudbox ? b('cloud', 'В CloudBox', f.id) : '')),
          ),
        )
        .join('') || '<small>Файлов нет. Загрузите файл в библиотеку или измените поиск.</small>';
  };
  const refresh = async () => {
    const d = await api('studio');
    if (!root.isConnected) return;
    files = d.files.filter((f) => !pdf || f.type === 'application/pdf');
    draw();
  };
  root.innerHTML =
    p6Panel(
      p6File(pdf ? '.pdf' : '.md,.txt,.csv,.json,.docx,.xlsx,.pdf,.jpg,.png,.webp') +
        '<small>Файлы до 12 МБ хранятся на сервере Mango до удаления в библиотеке.</small>' +
        p6Row(
          b('mode', 'Управление файлами и поиск по тексту', 'library') +
            (pdf ? '' : b('open', 'Синхронизация и копии', 'sync')) +
            (pdf
              ? b('open', 'Создать PDF в Office', 'office')
              : '<small>CloudBox · ' +
                (data.services.cloudbox ? 'настроен, запись по подтверждению' : 'не настроен') +
                '</small>'),
        ) +
        p6Field('search', 'Фильтр по имени') +
        '<div class="column" id="p6files"></div><pre hidden id="p6extracted"></pre>',
    ) +
    (pdf
      ? p6Panel(
          '<h3>Сборка PDF</h3><small>Добавьте файлы в нужном порядке. Поле страниц можно оставить пустым для всего документа. Пример — 1-3,5,4. Аннотации и формы не переносятся.</small><div id="p6parts" class="column"></div>' +
            p6Row(p6Primary('merge', 'Скачать PDF') + b('store', 'Сохранить в Drive')),
        ) +
        '<section id="p6reader" class="panel column" hidden>' +
        p6Row(b('prev', 'Назад') + '<span id="p6number"></span>' + b('next', 'Вперёд')) +
        '<canvas id="p6canvas"></canvas></section>'
      : '');
  // A file can be selected while the initial library request is still in flight.
  const initial = refresh();
  $('p6search').oninput = draw;
  $('p6upload').onchange = async (e) => {
    try {
      if (e.target.files[0]) {
        await binary('files', e.target.files[0]);
        await initial.catch(()=>{});
        await refresh();
        notify('Файл добавлен.');
      }
    } catch (err) {
      notify(err.message);
    }
  };
  await initial;
  if (!root.isConnected) return;
  const drawParts = () => {
    $('p6parts').innerHTML = parts
      .map((p, i) =>
        p6Row(
          `<label class="grow">${i + 1}. ${esc(p.name)}<input placeholder="Все страницы" data-idx="${i}" value="${esc(p.pages)}"></label>` +
            b('drop', 'Убрать', i),
        ),
      )
      .join('');
  };
  if (pdf)
    $('p6parts').oninput = (e) => {
      parts[e.target.dataset.idx].pages = e.target.value;
    };
  const render = async () => {
    const doc = pdfDoc;
    const sheet = await doc.getPage(page);
    if (!root.isConnected || pdfDoc !== doc) return;
    const view = sheet.getViewport({ scale: 1 }),
      scale = Math.min(1.6, 1450 / Math.max(view.width, view.height));
    const vp = sheet.getViewport({ scale }),
      canvas = document.createElement('canvas');
    canvas.id = 'p6canvas';
    canvas.width = vp.width;
    canvas.height = vp.height;
    await sheet.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
    if (!root.isConnected || pdfDoc !== doc || sheet.pageNumber !== page) return;
    $('p6canvas').replaceWith(canvas);
    $('p6reader').hidden = false;
    $('p6number').textContent = page + ' / ' + doc.numPages;
    $('p6reader').scrollIntoView({ block: 'nearest' });
  };
  p6Cleanup = () => {
    pdfDoc?.destroy();
    pdfDoc = null;
  };
  p6Bind(root, async (act, key) => {
    const f = files.find((t) => t.id === key);
    if (act === 'text') {
      const r = await api('files/' + key + '/text');
      if (root.isConnected) {
        $('p6extracted').hidden = false;
        $('p6extracted').textContent = r.text || 'В файле нет текстового слоя.';
      }
    }
    if (act === 'unityFile') return go('plugins', { id: 'unity', file: key });
    if (act === 'download') await download('files/' + key, f.name);
    if (act === 'cloud') {
      const r = await api('plugins/drive/preview', { file: key });
      if (
        root.isConnected &&
        confirm('Создать файл в CloudBox?\n' + r.name + ' · ' + bytes(r.size) + '\nSHA-256 ' + r.sha256)
      ) {
        await api('plugins/drive/confirm', { ticket: r.ticket, approved: true });
        notify('Файл создан.');
      }
    }
    if (act === 'add') {
      parts.push({ file: key, pages: '', name: f.name });
      drawParts();
    }
    if (act === 'drop') {
      parts.splice(Number(key), 1);
      drawParts();
    }
    if (act === 'merge' || act === 'store') {
      if (!parts.length) throw Error('Сначала добавьте хотя бы один файл в сборку.');
      const body = { parts: parts.map(({ file, pages }) => ({ file, pages })) };
      if (act === 'store') {
        await api('plugins/pdf/assemble', { ...body, store: true });
        await refresh();
        notify('Файл сохранён в Drive.');
      } else await p6Blob('pdf/assemble', body, 'Mango.pdf');
    }
    if (act === 'preview') {
      const lib = await import('./pdf.min.mjs');
      lib.GlobalWorkerOptions.workerSrc = './pdf.worker.min.mjs';
      const bytes = await (await binary('files/' + key)).arrayBuffer();
      const d = await lib.getDocument({
        data: bytes,
        isEvalSupported: false,
        useWasm: false,
        disableFontFace: true,
        useSystemFonts: true,
      }).promise;
      if (!root.isConnected) return d.destroy();
      await pdfDoc?.destroy();
      pdfDoc = d;
      page = 1;
      await render();
    }
    if (act === 'prev' || act === 'next') {
      page = Math.min(pdfDoc.numPages, Math.max(1, page + (act === 'prev' ? -1 : 1)));
      await render();
    }
  });
}
function p6Assistant(root, k, data, c) {
  const b = p6Action,
    mail = k === 'mail',
    s = data.services;
  const usage = (u) => `Вызовы из плагинов · ${u.calls || 0} &nbsp; Входящие символы · ${u.characters || 0}`;
  const route = data.task_models[mail ? 'mail' : 'general'];
  const status = `<small>${esc(route.engine)} · ${esc(route.model)} · ${route.available ? 'настроено' : 'модель не найдена'}</small>`;
  root.innerHTML =
    p6Panel(
      mail
        ? p6Field('to', 'Получатель') +
            p6Field('title', 'Тема', c.title || 'Отчёт') +
            p6Area('text', 'Текст письма', c.text || '') +
            p6Row(
              p6Primary('eml', 'Скачать черновик EML') +
                b('ask', 'Улучшить с ИИ') +
                (s.smtp ? b('preview', 'Проверить перед отправкой') : '') +
                (s.imap ? b('inbox', 'Последние 10 писем') : ''),
            ) +
            `<small>IMAP · ${s.imap ? 'настроен' : 'не подключён'} &nbsp; SMTP · ${s.smtp ? 'настроен' : 'не подключён'}</small>${status}<div id="p6letter"></div>`
        : p6Row(status + b('mode', 'Выбрать модель', 'integrations')) +
            p6Field('question', 'Запрос', 'Составь краткий итог по материалу.') +
            p6Area('text', 'Материал для анализа', c.text || '') +
            p6Row(p6Primary('ask', 'Запустить') + '<small id="p6usage">' + usage(data.usage) + '</small>') +
            '<small>Счётчик учитывает успешные запросы новых плагинов на этом сервере. Денежные расходы и токены внешних API не учитываются.</small>',
    ) +
    '<div hidden class="panel column" id="p6out"><pre id="p6answer"></pre>' +
    p6Row(
      b('copy', 'Копировать') + (mail ? b('use', 'Вставить в черновик') : b('pages', 'Перенести в Pages')),
    ) +
    '</div>';
  const inbox9 = mail ? mail9(root) : null;
  let ticket = '';
  if (mail) drafts91(root);
  root.oninput = () => {
    if (mail) {
      ticket = '';
      $('p6letter').innerHTML = '';
    }
  };
  p6Bind(root, async (act) => {
    const text = p6val('text');
    const letter = mail ? { to: p6val('to').trim(), title: p6val('title'), text } : null;
    if (act === 'eml') return p6Blob('mail/eml', letter, 'Mango.eml');
    if (act === 'ask') {
      if (!text.trim()) throw Error('Добавьте материал.');
      const question = mail ? 'Перепиши письмо в деловом стиле без новых фактов.' : p6val('question');
      const r = await api('plugins/' + k + '/ask', { question, text });
      if (!root.isConnected) return;
      $('p6out').hidden = false;
      $('p6answer').textContent = r.answer;
      if (!mail) $('p6usage').innerHTML = usage(r.usage);
    }
    if (act === 'inbox') {
      const rows = await api('plugins/mail/inbox', {});
      if (!root.isConnected) return;
      ticket = '';
      $('p6letter').replaceChildren();
      inbox9(rows);
    }
    if (act === 'preview') {
      const r = await api('plugins/mail/preview', letter);
      if (!root.isConnected) return;
      if (letter.to !== p6val('to').trim() || letter.title !== p6val('title') || text !== p6val('text'))
        throw Error('Письмо уже изменилось. Повторите проверку.');
      ticket = r.ticket;
      $('p6letter').innerHTML =
        `<h3>Проверьте письмо</h3><pre>${esc(r.to)}\n${esc(r.title)}\n\n${esc(r.text)}</pre>${p6Primary('send', 'Подтвердить отправку по SMTP')}`;
    }
    if (act === 'send' && ticket) {
      const id = ticket;
      ticket = '';
      $('p6letter').innerHTML = '';
      await api('plugins/mail/confirm', { ticket: id, approved: true });
      notify('SMTP принял письмо.');
    }
    if (act === 'copy') await copy($('p6answer').textContent);
    if (act === 'use') {
      $('p6text').value = $('p6answer').textContent;
      root.oninput();
    }
    if (act === 'pages') go('plugins', { id: 'pages', text: $('p6answer').textContent });
  });
}

const p6DemoHealth = [
  {
    header: { schema_id: { namespace: 'omh', name: 'step-count', version: '2.0' } },
    body: {
      step_count: 4200,
      effective_time_frame: { time_interval: { start_date_time: '2026-01-01T12:00:00Z' } },
    },
  },
  {
    header: { schema_id: { namespace: 'omh', name: 'step-count', version: '2.0' } },
    body: {
      step_count: 5800,
      effective_time_frame: { time_interval: { start_date_time: '2026-01-02T12:00:00Z' } },
    },
  },
  {
    header: { schema_id: { namespace: 'omh', name: 'sleep-duration', version: '1.0' } },
    body: {
      sleep_duration: { value: 7.5, unit: 'h' },
      effective_time_frame: { date_time: '2026-01-02T07:00:00Z' },
    },
  },
];
function p6Date(day) {
  if (!/^\d{4}-\d\d-\d\d$/.test(day)) return false;
  const d = new Date(day + 'T00:00:00Z');
  return Number.isFinite(d.valueOf()) && d.toISOString().slice(0, 10) === day;
}
function p6Wellbeing(text) {
  const input = JSON.parse(text),
    list = Array.isArray(input) ? input : [input],
    groups = new Map();
  let skipped = 0;
  for (const row of list) {
    const body = row?.body || {},
      frame = body.effective_time_frame || {},
      schema = row?.header?.schema_id;
    const day = String(
      frame.date_time || frame.time_interval?.start_date_time || frame.time_interval?.date || '',
    ).slice(0, 10);
    const steps = schema?.name === 'step-count',
      sleep = body.sleep_duration;
    const value = steps
      ? body.step_count
      : typeof sleep?.value === 'number'
        ? sleep.value * ({ h: 1, min: 1 / 60, s: 1 / 3600 }[sleep.unit] || NaN)
        : NaN;
    if (
      schema?.namespace !== 'omh' ||
      (!steps && schema.name !== 'sleep-duration') ||
      !p6Date(day) ||
      !Number.isFinite(value) ||
      value < 0 ||
      (steps && !Number.isInteger(value))
    ) {
      skipped++;
      continue;
    }
    const d = groups.get(day) || [null, null],
      idx = steps ? 0 : 1;
    d[idx] = (d[idx] || 0) + value;
    groups.set(day, d);
  }
  if (!groups.size) throw Error('Нет подходящих записей Open mHealth с датой.');
  const days = [...groups.keys()].sort(),
    values = days.map((d) => groups.get(d));
  const fmt = (n) => (n == null ? '—' : n.toLocaleString('ru-RU', { maximumFractionDigits: 2 }));
  const mean = (i) => {
    const n = values.map((r) => r[i]).filter((v) => v != null);
    return n.length ? n.reduce((a, b) => a + b, 0) / n.length : null;
  };
  return (
    `<h3>Среднее за дни с записями</h3><p>Шаги · ${fmt(mean(0))} &nbsp; Сон · ${fmt(mean(1))} ч</p><small>Дней · ${days.length} · Пропущено записей · ${skipped}. Показаны последние 90 дней. Пересекающиеся интервалы суммируются.</small>` +
    p6Table([
      ['Дата начала', 'Шаги', 'Сон, ч'],
      ...days.slice(-90).map((d) => [d, ...groups.get(d).map(fmt)]),
    ])
  );
}
function p6Budget(text) {
  const rows = p6Parse(text);
  if (rows.length < 2 || rows[0].join(',') !== 'Дата,Категория,Сумма,Валюта')
    throw Error('Нужны колонки Дата,Категория,Сумма,Валюта и хотя бы одна операция.');
  const totals = new Map(),
    byGroup = new Map();
  rows.slice(1).forEach(([day, category, s, currency, ...extra], i) => {
    if (
      !p6Date(day) ||
      !category?.trim() ||
      !/^[-+]?\d{1,10}(\.\d{1,2})?$/.test(s) ||
      !/^[A-Z]{3}$/.test(currency) ||
      extra.length
    )
      throw Error('Проверьте строку ' + (i + 2) + '. Сумма с точкой, код валюты из трёх букв.');
    const amount = Math.round(Number(s) * 100),
      pair = totals.get(currency) || [0, 0];
    pair[amount < 0 ? 1 : 0] += Math.abs(amount);
    totals.set(currency, pair);
    const key = category + ' · ' + currency;
    byGroup.set(key, (byGroup.get(key) || 0) + amount);
  });
  const f = (n) => (n / 100).toFixed(2);
  return (
    p6Table([
      ['Валюта', 'Доходы', 'Расходы', 'Остаток'],
      ...[...totals].map(([currency, [a, b]]) => [currency, f(a), f(b), f(a - b)]),
    ]) + p6Table([['Категория', 'Итого'], ...[...byGroup].map(([k, n]) => [k, f(n)])])
  );
}
function p6Personal(root, k, data) {
  const health = k === 'health',
    b = p6Action;
  const sample = health
    ? JSON.stringify(p6DemoHealth, null, 2)
    : 'Дата,Категория,Сумма,Валюта\n2026-01-03,Доход,50000,RUB\n2026-01-04,Транспорт,-2400,RUB\n2026-01-05,Питание,-6300,RUB';
  root.innerHTML = p6Panel(
    '<p>' +
      (health
        ? 'Open mHealth · step-count и sleep-duration. Описательная статистика без медицинских заключений.'
        : 'Учёт бюджета. Расходы вводите со знаком минус. Не вводите платёжные реквизиты.') +
      '</p>' +
      '<small>Расчёт в браузере. Введённые данные не отправляются на сервер и исчезнут при выходе из раздела.</small>' +
      `<label>Импорт ${health ? 'JSON' : 'CSV'}<input type="file" id="p6local" accept="${health ? '.json' : '.csv'}"></label>` +
      p6Area('text', health ? 'Записи Open mHealth' : 'Операции CSV', '', 6) +
      p6Row(
        p6Primary('analyze', 'Рассчитать') +
          b('sample', 'Заполнить пример') +
          b('clear', 'Очистить') +
          b('download', 'Скачать данные'),
      ) +
      (!health
        ? data.services.firefly
          ? b('firefly', 'Прочитать 100 последних групп из Firefly III')
          : '<small>Firefly III · не подключён</small>'
        : '') +
      '<div id="p6preview" hidden></div>',
  );
  const compute = () => {
    $('p6preview').hidden = true;
    try {
      $('p6preview').innerHTML = (health ? p6Wellbeing : p6Budget)(p6val('text'));
      $('p6preview').hidden = false;
    } catch (err) {
      throw Error(err instanceof SyntaxError ? 'Проверьте JSON.' : err.message);
    }
  };
  $('p6text').oninput = () => {
    $('p6preview').hidden = true;
  };
  $('p6local').onchange = async (e) => {
    try {
      const f = e.target.files[0];
      if (!f) return;
      if (f.size > 1000000) throw Error('Файл больше 1 МБ.');
      const v = await f.text();
      if (root.isConnected) {
        $('p6text').value = v.replace(/^\uFEFF/, '');
        compute();
      }
    } catch (err) {
      notify(err.message);
    }
  };
  p6Bind(root, async (act) => {
    const raw = p6val('text');
    if (['sample', 'firefly'].includes(act) && raw.trim() && !confirm('Заменить текущие данные?')) return;
    if (act === 'sample') {
      $('p6text').value = sample;
      compute();
    }
    if (act === 'clear') {
      $('p6text').value = '';
      $('p6local').value = '';
      $('p6preview').hidden = true;
      $('p6preview').innerHTML = '';
    }
    if (act === 'analyze') compute();
    if (act === 'firefly') {
      const list = await api('plugins/finance/import', {});
      if (!root.isConnected) return;
      $('p6text').value = p6Csv([
        ['Дата', 'Категория', 'Сумма', 'Валюта'],
        ...list.map((r) => [
          r.date,
          r.category,
          (r.kind === 'deposit' ? 1 : -1) * Number(r.amount),
          r.currency,
        ]),
      ]);
      compute();
    }
    if (act === 'download') {
      compute();
      if (health) mvDownload(raw, 'health.json', 'application/json');
      else
        mvDownload(
          '\uFEFF' +
            p6Csv(p6Parse(raw).map((r) => r.map((s, i) => (i !== 2 && /^\s*[=+\-@]/.test(s) ? "'" + s : s)))),
          'budget.csv',
          'text/csv',
        );
    }
  });
}
function p6Pets(root) {
  const key = 'mango6.pet';
  let pet = { name: 'Манго', end: 0, rounds: 0, minutes: 25 };
  try {
    Object.assign(pet, JSON.parse(localStorage.getItem(key) || '{}'));
  } catch {}
  root.innerHTML = p6Panel(
    `<div class="p6pet"><svg viewBox="0 0 160 134" aria-label="Бирюзовый котёнок" role="img">
 <ellipse cx="80" cy="122" rx="52" ry="8" fill="#97aacb" opacity=".25"/>
 <path d="M31 74 Q8 88 28 104T58 101" stroke="#309b90" stroke-width="14" fill="none" stroke-linecap="round"/>
 <path d="M38 58 L36 15 Q36 7 45 12 L67 30 Q80 27 96 30 L119 12 Q126 9 125 19 L122 59 Q141 120 105 120 L58 120 Q19 120 38 58Z" fill="#49cdb6" stroke="#226b70" stroke-width="3"/>
 <ellipse cx="81" cy="93" rx="28" ry="22" fill="#b8f5dc"/><g fill="#172a47"><ellipse cx="63" cy="56" rx="5" ry="7"/><ellipse cx="100" cy="56" rx="5" ry="7"/></g>
 <path d="M74 62q4 9 8 0q5 9 9 0" fill="none" stroke="#172a47" stroke-width="3" stroke-linecap="round"/>
 <circle cx="52" cy="66" r="5" fill="#ffa6a2"/><circle cx="111" cy="66" r="5" fill="#ffa6a2"/></svg>
 <h2 id="p6petName"></h2><strong id="p6clock"></strong><span id="p6rounds"></span></div>` +
      '<div class="p6cols">' +
      p6Field('pet', 'Имя', pet.name) +
      p6Field('minutes', 'Минуты · 1–120', pet.minutes, 'number') +
      '</div>' +
      p6Row(
        p6Primary('start', 'Начать') +
          p6Action('rest', 'Перерыв 5 минут') +
          p6Action('stop', 'Остановить') +
          '<a href="Mango-Pets.zip" download>Проект Godot 4</a>',
      ) +
      '<small>Таймер и счётчик сохранены в этом браузере. Проект Godot запускается отдельно.</small>',
  );
  const save = () => localStorage.setItem(key, JSON.stringify(pet));
  const tick = () => {
    if (!root.isConnected) return;
    if (pet.end && pet.end <= Date.now()) {
      if (!pet.rest) pet.rounds++;
      pet.end = 0;
      save();
      notify('Время вышло.');
    }
    const sec = pet.end ? Math.ceil((pet.end - Date.now()) / 1000) : pet.minutes * 60;
    $('p6clock').textContent = [Math.floor(sec / 60), sec % 60]
      .map((x) => String(x).padStart(2, '0'))
      .join(':');
    $('p6petName').textContent = pet.name;
    $('p6rounds').textContent =
      (pet.end ? (pet.rest ? 'Перерыв' : 'Фокус') : 'Готово к работе') + ' · Завершено ' + pet.rounds;
  };
  $('p6pet').onchange = () => {
    pet.name = p6val('pet').trim().slice(0, 30) || 'Манго';
    save();
    tick();
  };
  p6Bind(root, (act) => {
    if (act === 'stop') pet.end = 0;
    else {
      const n = Number(p6val('minutes'));
      if (!Number.isInteger(n) || n < 1 || n > 120) throw Error('Выберите от 1 до 120 минут.');
      pet.minutes = n;
      pet.rest = act === 'rest';
      pet.end = Date.now() + (pet.rest ? 5 : n) * 60000;
    }
    save();
    tick();
  });
  tick();
  const timer = setInterval(tick, 500);
  p6Cleanup = () => clearInterval(timer);
}
