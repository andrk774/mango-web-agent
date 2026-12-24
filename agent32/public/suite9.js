'use strict';
async function modelView9(root, file) {
  if (!window.startModel9) await p6Load('modelview9.js');
  if (root.isConnected) window.startModel9(root, file);
}
const suite9 = (() => {
  const b = p6Button,
    open = (key, label) => b('open', label, key),
    row = p6Row,
    panel = p6Panel;
  const action = (id, label, cls = 'small') =>
    `<button type="button" class="${cls}" id="${id}">${esc(label)}</button>`;
  const run = (fn) => async (e) => {
    const target = e.currentTarget;
    target.disabled = true;
    try {
      await fn(e);
    } catch (err) {
      notify(err.message);
    } finally {
      target.disabled = false;
    }
  };
  function render(root, html) {
    root.classList.add('suite9');
    root.innerHTML = html;
  }
  async function dashboard(root, data) {
    const tools = [
      ['widgets','Мои виджеты','plugins'],
      ['recent','За 30 дней','recent'],
      ['sculpt','Sculta 3D','unity'],
      ['tripo','Tripo3D','unity'],
      ['assets','Ресурсы Unity','unity'],
      ['autocut','Автомонтаж','video'],
      ['office9', 'Документы и слайды', 'slides'],
      ['developer', 'Редактор кода', 'developer'],
      ['modelview', 'Модели Unity', 'unity'],
      ['javadesk', 'Java и Linux', 'developer'],
      ['builder', 'Проект Android', 'android'],
      ['timeline', 'Главы видео', 'video'],
      ['room', 'Страницы', 'pages'],
      ['sync', 'Копии Drive', 'drive'],
      ['mail', 'Почта', 'mail'],
      ['routers', 'Моя сеть', 'routers'],
      ['store', 'Магазин', 'plugins'],
    ];
    render(
      root,
      `<div class="status9"><div class="row"><b class="grow" id="state9" role="status">Связь с сервером…</b>${action('refresh9', 'Обновить')}</div>
 <div id="metrics9"></div></div><div class="grid9">${tools.map(([id, label, key]) => b('open', label, id, 'tile9', Object.hasOwn(paths, key) ? key : 'box')).join('')}</div>` +
        panel(
          `<div class="row"><h2 class="grow">Вкладки браузера</h2>${b('mode', 'Новая вкладка', 'browser', 'primary')}${b('mode', 'История', 'history')}</div><div id="tabs9"></div>`,
        ) +
        panel(`<div class="row"><h2 class="grow">Модели по задачам</h2>${b('mode', 'Интеграции', 'integrations')}</div>
 <small>По умолчанию используется ${esc(data.model)}. Изменения действуют со следующего запроса.</small><div class="form9" id="routes9"></div>`) +
        panel(
          `<div class="row">${b('mode', 'Система и резервные копии', 'settings')}<a href="movtobase92.html" target="_blank" rel="noopener">Обзор @movtobase</a><a href="MANGO93_RU.md" target="_blank" rel="noopener">Что нового</a>${hub ? '<a download href="/Mango-Web-Agent.zip">Исходный код</a>' : ''}</div>`,
        ),
    );
    const el = (id) => root.querySelector('#' + id + '9');
    mango8.dashboard(root.lastElementChild);
    let busy = false;
    async function refresh() {
      if (busy || !root.isConnected) return;
      busy = true;
      try {
        const [r, s, h] = await Promise.all([
          api('plugins/dashboard/runtime'),
          api('state'),
          api('health-panel'),
        ]);
        if (!root.isConnected) return;
        el('state').textContent =
          'Сервер на связи · ' +
          new Date().toLocaleTimeString('ru') +
          ' · работает ' +
          Math.floor(r.uptime / 60) +
          ' мин';
        el('metrics').innerHTML = [
          [h.files, 'файлов'],
          [bytes(h.free), 'свободно'],
          [h.workers + ' / ' + h.queued, 'в работе / в очереди'],
          [h.nodes.filter((n) => n.online).length + ' / ' + h.nodes.length, 'узлов онлайн'],
        ]
          .map(([v, k]) => `<div><strong>${esc(String(v))}</strong><span>${k}</span></div>`)
          .join('');
        const list = s.jobs.filter((j) => r.live.includes(j.id));
        if (!el('tabs').contains(document.activeElement))
          el('tabs').innerHTML =
            list
              .map((j) =>
                row(
                  `<span class="grow">${esc(j.title)}</span>${b('follow9', 'Перейти', j.id)}${b('close9', 'Закрыть', j.id)}`,
                ),
              )
              .join('') || '<small>Нет открытых вкладок. Список обновляется автоматически.</small>';
      } catch {
        if (root.isConnected) el('state').textContent = 'Связь прервана. Повторная проверка через 15 секунд.';
      } finally {
        busy = false;
      }
    }
    const t = setInterval(() => {
      if (!document.hidden) refresh();
    }, 15000);
    p6Cleanup = () => clearInterval(t);
    el('refresh').onclick = refresh;
    p6Bind(root, async (act, key) => {
      if (act === 'follow9') await follow(key);
      if (act === 'close9' && confirm('Закрыть вкладку браузера?')) {
        await api('jobs/' + key + '/cancel', {});
        el('tabs').innerHTML = '';
        await refresh();
      }
    });
    await refresh();
    if (!root.isConnected) return;
    const settings = await api('integrations');
    if (!root.isConnected) return;
    for (const [task, title] of Object.entries({
      general: 'Общий анализ',
      code: 'Код',
      video: 'Видео',
      documents: 'Документы',
      mail: 'Письма',
    })) {
      const label = document.createElement('label');
      label.textContent = title;
      const select = document.createElement('select');
      select.id = 'route9-' + task;
      const choices = [
        ['default', ''],
        ...settings.models.map((m) => ['local', m]),
        ...(settings.ollama || []).map((m) => ['ollama', m]),
      ];
      const old = data.routes[task];
      if (old && !choices.some(([e, m]) => e === old[0] && m === old[1])) choices.push(old);
      for (const [i, [engine, model]] of choices.entries()) {
        const opt = new Option(
          i ? (engine === 'local' ? 'GGUF' : 'Ollama') + ' · ' + model : 'По умолчанию',
          i,
        );
        select.add(opt);
        if (old?.[0] === engine && old?.[1] === model) opt.selected = true;
      }
      let prev = select.value;
      select.onchange = run(async () => {
        const [engine, model] = choices[select.value];
        try {
          await api('plugins/ai/route', { task, engine, model });
          prev = select.value;
          notify('Сохранено · ' + title);
        } catch (e) {
          select.value = prev;
          throw e;
        }
      });
      label.append(select);
      el('routes').append(label);
    }
  }
  function store(root, data) {
    const packs = [
      [
        'release',
        'План выпуска',
        'Зафиксируйте изменения и порядок проверки.',
        '# {{version}}\nИзменения — {{changes}}\nПроверки — {{tests}}\nВозврат — {{rollback}}',
      ],
      [
        'video-series',
        'Сценарий ролика',
        'Спланируйте вступление, демонстрацию и финал.',
        '# {{topic}}\n00:00 {{hook}}\nДемонстрация — {{demo}}\nФинал — {{ending}}',
      ],
      [
        'asset-card',
        'Паспорт ресурса Unity',
        'Ведите учёт форматов и разрешений на использование.',
        'Ресурс — {{asset}}\nИсточник — {{author}}\nЛицензия — {{license}}\nПараметры импорта — {{settings}}',
      ],
      [
        'standup',
        'Итоги дня',
        'Подготовьте сводку работы над проектом.',
        'Проект — {{project}}\nГотово — {{done}}\nПрепятствия — {{issues}}\nДалее — {{next}}',
      ],
      [
        'letter',
        'Ответ клиенту',
        'Соберите вежливый ответ со сроком.',
        'Здравствуйте, {{name}}!\n\n{{answer}}\n\nВернусь с результатом {{deadline}}.\n{{signature}}',
      ],
      [
        'experiment',
        'План эксперимента',
        'Запишите гипотезу и критерии успеха.',
        'Гипотеза — {{idea}}\nПроверка — {{method}}\nМетрика — {{goal}}\nРезультат — {{result}}',
      ],
    ].map(([id, name, summary, template]) => ({
      id: 'user-' + id,
      name,
      summary,
      template,
      license: 'MIT',
      action: 'template',
      version: '1.0.0',
    }));
    render(
      root,
      '<p>Пакеты с открытым текстом. Работают без подключения сторонних сервисов.</p><div class="cards9">' +
        packs
          .map((p, i) =>
            panel(`<small>MIT · ${p.version}</small><h2>${p.name}</h2><p>${p.summary}</p>
 <details><summary>Исходный шаблон</summary><pre>${esc(p.template)}</pre></details>${row((data.items.some((x) => x.id === p.id) ? open(p.id, 'Уже установлен') : b('get9', 'Установить', i + '', 'primary')) + b('pkg9', 'JSON', i + ''))}`),
          )
          .join('') +
        '</div>',
    );
    p6Bind(root, async (act, id) => {
      const p = packs[id];
      if (act === 'pkg9') return p6Download(p);
      if (act === 'get9') {
        const review = await api('plugins/review', p);
        if (
          root.isConnected &&
          confirm(p.name + '\n\n' + p.template + '\n\n' + review.permissions.join(', ') + '\nУстановить?')
        ) {
          await api('plugins/install', { package: p, digest: review.digest, approved: true });
          if (root.isConnected) go('plugins', { id: p.id });
        }
      }
    });
  }
  function builder(root, data) {
    render(
      root,
      `<section class="panel column"><div class="row"><h2 class="grow">Mango Offline</h2><a class="button" id="offline91" href="Mango-Offline-debug.apk" download>Скачать APK</a></div><p>Office, Router и просмотр APK на Android 8 и новее. Работает без интернета. Файлы выбираются через системное окно.</p><small>Отладочная сборка · пакет app.mango.offline</small></section>
        <div class="build9">${panel(`<h2>Новое приложение</h2>${p6Field('package', 'Имя пакета', 'app.mango.hello')}${p6Field('name', 'Название', 'Mango')}${p6Area('text', 'Приветствие', 'Мой первый экран', 4)}
 <div class="row"><label>Акцент <input id="accent9" type="color" value="#5448e9"></label><label class="grow">Минимальный Android<select id="api9"><option value="23">6.0</option><option value="26" selected>8.0</option><option value="29">10</option><option value="31">12</option></select></label></div>
 <div class="row">${data.apk_ready ? action('build91', 'Собрать APK', 'primary') : ''}${action('zip9', 'Скачать проект ZIP')}</div><small role="status" id="buildStatus91">${data.apk_ready ? 'Сервер соберёт экран из формы и проверит отладочную подпись.' : 'Сборка APK на сервере не настроена. Доступен проект.'}</small><small>Java · Android SDK 35 · JDK 17 · Gradle 8.9</small>`)}
 <div class="device9"><div id="screen9"><b></b><div></div></div></div></div>` +
        panel(
          `<h2>Сборка на компьютере</h2><p>Распакуйте MangoApp. Установите SDK и Gradle, укажите ANDROID_HOME. В папке проекта запустите <code>sh build-debug.sh</code> или <code>build-debug.bat</code> в Windows. APK появится в app/build/outputs/apk/debug. Первый запуск загружает зависимости. Подробности в README.txt.</p>${row(open('android', 'Просмотр своего APK'))}`,
        ),
    );
    const read = () => ({
      name: p6val('name'),
      text: p6val('text'),
      package: p6val('package'),
      minimum: Number($('api9').value),
      color: $('accent9').value,
    });
    root.oninput = () => {
      const d = read();
      const title = $('screen9').firstChild;
      title.textContent = d.name;
      title.style.color = d.color;
      title.nextSibling.textContent = d.text;
    };
    root.oninput();
    if (data.apk_ready) {
      const status = $('buildStatus91');
      $('build91').onclick = run(async () => {
        const body = read();
        status.textContent = 'Собираем APK для ' + body.package + '…';
        try {
          const response = await fetch('api/plugins/builder/apk', {
            method: 'POST',
            headers: { 'X-Mango': '1', 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          });
          if (!response.ok) {
            const reply = await response.json().catch(() => ({}));
            throw Error(
              typeof reply.detail === 'string'
                ? reply.detail
                : 'Проверьте поля. Пример имени пакета — app.mango.hello.',
            );
          }
          const apk = await response.blob();
          const digest = Array.from(
            new Uint8Array(await crypto.subtle.digest('SHA-256', await apk.arrayBuffer())),
            (n) => n.toString(16).padStart(2, '0'),
          ).join('');
          if (digest !== response.headers.get('X-Mango-APK-SHA256'))
            throw Error('Контрольная сумма APK не совпала.');
          if (root.isConnected) {
            mvDownload(apk, body.package + '-debug.apk');
            status.textContent = 'Подпись проверена · ' + body.package + ' · SHA-256 ' + digest;
          }
        } catch (err) {
          status.textContent = err.message;
          throw err;
        }
      });
    }
    $('zip9').onclick = run(() => p6Blob('builder/project', read(), 'MangoApp.zip'));
  }

  async function room(root) {
    const url = 'plugins/pages/drafts',
      docs = await api(url);
    if (!root.isConnected) return;
    render(
      root,
      panel(`<div class="row"><select class="grow" aria-label="Страница" id="rooms9"></select>${action('read9', 'Открыть')}${open('pages', 'Все версии')}</div>
 <small>Общий черновик для устройств с доступом к этой личной среде. Сначала создайте страницу, затем откройте её на втором устройстве. Сохранение изменений вручную.</small>
 ${p6Field('name', 'Заголовок', 'Новая страница')}${p6Area('text', 'Содержимое', '', 12)}
 <div class="row">${action('saveRoom9', 'Сохранить', 'primary')}${action('copyRoom9', 'Сохранить копию')}<small role="status" id="rev9"></small></div>
 <div class="warning9" id="conflict9" hidden><h3>На сервере есть изменения</h3><pre></pre>${action('latest9', 'Загрузить с сервера')}${action('merge9', 'Объединить тексты')}</div>`),
    );
    const el = (id) => root.querySelector('#' + id + '9'),
      title = $('p6name'),
      text = $('p6text');
    let base = null,
      remote = null,
      seq = 0,
      dirty = false,
      reading = false,
      polling = false,
      saving = false;
    p6Dirty = () => dirty;
    const options = () => {
      el('rooms').innerHTML =
        '<option value="">Создать страницу</option>' +
        docs.map((d) => `<option value="${esc(d.id)}">${esc(d.space)} / ${esc(d.title)}</option>`).join('');
      el('rooms').value = base?.id || '';
    };
    function clear() {
      el('conflict').hidden = true;
      remote = null;
    }
    function show(d) {
      seq++;
      base = d;
      dirty = false;
      clear();
      title.value = d?.title || 'Новая страница';
      text.value = d?.text || '';
      el('rev').textContent = d ? 'Версия ' + d.revision : 'Без сохранения';
      if (d) docs.splice(0, docs.length, d, ...docs.filter((v) => v.id !== d.id));
      options();
    }
    show(null);
    title.oninput = text.oninput = () => {
      dirty = true;
      el('rev').textContent = 'Есть изменения';
    };
    async function poll() {
      if (!root.isConnected || reading || saving || polling || document.hidden) return;
      polling = true;
      const v = seq,
        doc = base,
        stale = () => v !== seq || doc !== base || !root.isConnected || reading || saving;
      try {
        const current = await api(url);
        if (stale()) return;
        if (!doc) {
          if (document.activeElement !== el('rooms') && !el('rooms').value) {
            docs.splice(0, docs.length, ...current);
            options();
          }
          return;
        }
        const latest = current.find((d) => d.id === doc.id);
        if (!latest) {
          el('rev').textContent = 'Страница удалена. Сохраните копию.';
          return;
        }
        if (latest.revision <= doc.revision) return;
        const d = await api(url + '/' + doc.id);
        if (stale()) return;
        if (d.id !== doc.id || d.revision <= doc.revision || d.revision <= remote?.revision) return;
        if (!dirty) return show(d);
        remote = d;
        el('conflict').hidden = false;
        el('conflict').querySelector('pre').textContent = d.title + '\n' + d.text;
      } catch {
        if (!stale()) el('rev').textContent = 'Не удалось сверить версии. Повторяем…';
      } finally {
        polling = false;
      }
    }
    const timer = setInterval(poll, 2600);
    p6Cleanup = () => {
      seq++;
      clearInterval(timer);
    };
    el('read').onclick = run(async () => {
      if (saving) return;
      const id = el('rooms').value,
        v = ++seq;
      reading = true;
      try {
        const next = id ? await api(url + '/' + id) : null;
        if (
          v === seq &&
          root.isConnected &&
          (!dirty || confirm('Загрузить выбранную версию вместо текущей?'))
        )
          show(next);
      } finally {
        reading = false;
      }
    });
    el('latest').onclick = () => {
      if (reading || saving || !remote || remote.id !== base?.id) return;
      if (confirm('Заменить текущие правки последней версией?')) show(remote);
    };
    el('merge').onclick = () => {
      if (reading || saving || !remote || remote.id !== base?.id) return;
      const merged = remote.text + '\n\n' + text.value;
      if (merged.length > 90000) return notify('Тексты слишком длинные. Сохраните отдельную копию.');
      seq++;
      base = remote;
      text.value = merged;
      clear();
      text.oninput();
    };
    for (const copy of [false, true])
      el(copy ? 'copyRoom' : 'saveRoom').onclick = run(async () => {
        if (reading || saving) return;
        if (!copy && remote) return notify('Сравните версии ниже или сохраните копию.');
        const d = {
          title: title.value.trim(),
          text: text.value,
          space: base?.space || 'Общее',
          id: copy ? '' : base?.id || '',
          revision: copy ? 0 : base?.revision || 0,
        };
        if (copy) d.title = d.title.slice(0, 100) + ' · копия';
        const v = ++seq;
        saving = true;
        title.disabled = text.disabled = true;
        try {
          const result = await api(url, d);
          if (root.isConnected && v === seq) show({ ...d, ...result });
        } finally {
          saving = false;
          title.disabled = text.disabled = false;
        }
      });
  }
  async function sync(root, data) {
    let files = (await api('studio')).files;
    if (!root.isConnected) return;
    render(
      root,
      panel(`<div class="row"><h2 class="grow">Библиотека файлов</h2>${open('drive', 'Добавить файлы')}</div>
 <small>До 20 файлов и 32 МиБ за раз. Копии создаются под новыми именами. Для WebDAV учитываются подтверждённые отправки на этот сервер.</small><div id="inventory9"></div>
 <div class="row">${action('bundle9', 'Скачать ZIP', 'primary')}${data.services.cloudbox ? action('sync9', 'План CloudBox') : '<small>CloudBox не подключён</small>'}</div><div id="plan9" role="status"></div>${data.local_box ? '<small>Отдельный CloudBox в этой среде · 150 МиБ. При первом запуске подождите до минуты. Перед записью файлы проверит ClamAV. Для хранения вне Cloud скачайте ZIP.</small><div id="copies91" class="column"></div>' : ''}`) +
        panel(
          `<h2>Восстановить файлы</h2><p>Распакуйте копию и выберите файлы из подпапок. Идентичные копии будут пропущены. Существующие версии сохранятся.</p><input type="file" multiple id="restoreFiles9" accept=".md,.txt,.csv,.json,.docx,.xlsx,.pdf,.jpg,.png,.webp"><div class="row">${action('restore9', 'Добавить в Drive')}</div><pre id="report9"></pre>`,
        ),
    );
    const inv = $('inventory9'),
      plan = $('plan9'),
      report = $('report9'),
      picker = $('restoreFiles9');
    function draw() {
      inv.innerHTML =
        files
          .map(
            (f, i) =>
              `<label class="row"><input type="checkbox" value="${i}"><span class="grow">${esc(f.name)}</span><small>${bytes(f.size)} · ${esc(f.sha256.slice(0, 10))}</small></label>`,
          )
          .join('') || 'Добавьте файлы в Drive.';
      plan.replaceChildren();
    }
    draw();
    inv.onchange = () => plan.replaceChildren();
    function selection() {
      const list = Array.from(inv.querySelectorAll(':checked'), (n) => files[n.value]);
      if (!list.length || list.length > 20 || list.reduce((s, f) => s + f.size, 0) > 33554432)
        throw Error('Выберите от 1 до 20 файлов общим размером до 32 МиБ.');
      return list;
    }
    async function sha(blob) {
      const hash = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
      return Array.from(new Uint8Array(hash), (v) => v.toString(16).padStart(2, '0')).join('');
    }
    $('bundle9').onclick = run(async () => {
      const list = selection();
      if (!window.JSZip) await p6Load('pptxgen.bundle.js');
      const z = new JSZip(),
        index = [];
      for (const [i, f] of list.entries()) {
        const blob = await binary('files/' + f.id);
        if ((await sha(blob)) !== f.sha256) throw Error('Контрольная сумма не совпала. Обновите список.');
        // Keep portable punctuation and Unicode, replacing only unsafe path components.
        const name = f.name
          .replace(/[\x00-\x1f<>:"/\\|?*]/g, '_')
          .replace(/[ .]+$/g, '_')
          .replace(/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?=\.|$)/i, '_$&');
        const path = 'Drive/' + (i + 1) + '/' + name;
        z.file(path, blob);
        index.push({ path, name: f.name, sha256: f.sha256, size: f.size });
      }
      z.file('Mango-Drive.manifest', JSON.stringify(index, null, 2));
      mvDownload(await z.generateAsync({ type: 'blob' }), 'Mango-Drive.zip');
    });
    $('restore9').onclick = run(async () => {
      const list = Array.from(picker.files);
      if (!list.length || list.length > 20 || list.reduce((s, f) => s + f.size, 0) > 33554432)
        throw Error('Выберите до 20 файлов общим размером до 32 МиБ.');
      report.textContent = '';
      for (const f of list) {
        if (!root.isConnected) break;
        try {
          if (!/\.(md|txt|csv|json|docx|xlsx|pdf|jpe?g|png|webp)$/i.test(f.name) || f.size > 12582912)
            throw Error('неподходящий файл');
          const hash = await sha(f);
          if (files.some((x) => x.sha256 === hash && x.name === f.name)) {
            report.textContent += f.name + ' · уже в Drive\n';
            continue;
          }
          const body = new FormData();
          body.append('file', f);
          const response = await fetch('api/files', { method: 'POST', body, headers: { 'X-Mango': '1' } });
          const x = await response.json();
          if (!response.ok) throw Error(x.detail || 'не удалось загрузить');
          files.unshift(x);
          report.textContent += f.name + ' · добавлен\n';
          draw();
        } catch (err) {
          report.textContent += f.name + ' · ' + err.message + '\n';
        }
      }
    });
    async function receipts() {
      if (!data.local_box) return;
      const el = root.querySelector('#copies91');
      if (!el) return;
      try {
        const list = await api('plugins/sync/copies');
        el.innerHTML =
          '<h3>Последние копии в CloudBox</h3>' +
          (list
            .map(
              (r, i) =>
                `<div class="row"><span class="grow">${esc(r.name.slice(17))}<br><small>${bytes(r.size)} · ${esc(r.sha256.slice(0, 10))}</small></span>${action('download91-' + i, 'Скачать')}</div>`,
            )
            .join('') || '<small>Подтверждённых копий пока нет.</small>');
        list.forEach((r, i) => {
          el.querySelector('#download91-' + i).onclick = run(async () => {
            const f = await binary('plugins/sync/copies/' + r.id);
            if ((await sha(f)) !== r.sha256) throw Error('Копия не прошла проверку.');
            mvDownload(f, r.name.slice(17));
          });
        });
      } catch (e) {
        el.textContent = e.message;
      }
    }
    await receipts();
    if (!root.isConnected) return;
    if (data.services.cloudbox)
      $('sync9').onclick = run(async () => {
        const picked = selection().map((f) => f.id);
        const r = await api('plugins/sync/plan', { files: picked });
        if (!root.isConnected || JSON.stringify(selection().map((f) => f.id)) !== JSON.stringify(picked))
          return;
        if (!r.rows.length) {
          plan.textContent = 'Все выбранные файлы уже отправлялись.';
          return;
        }
        plan.innerHTML = `<pre>${esc(r.rows.map((x) => x.name + ' · ' + bytes(x.size)).join('\n'))}</pre>${action('send9', 'Подтверждаю передачу в CloudBox')}`;
        $('send9').onclick = run(async () => {
          plan.textContent = 'Сохраняем выбранные файлы в CloudBox…';
          let result;
          try {
            result = await api('plugins/sync/send', { ticket: r.ticket, approved: true });
          } catch (e) {
            plan.textContent = e.message;
            return;
          }
          await receipts();
          plan.textContent = result.map((r) => r.name + ' · ' + r.status).join('\n');
        });
      });
  }

  function timeline(root) {
    render(
      root,
      panel(`<div class="row"><label class="grow">Видео с устройства<input type="file" accept="video/*" id="movie9"></label>${action('sample9', 'Пример')}${b('mode', 'Полный анализ', 'video')}</div><small>Анализ в текущем браузере. Сравним до 300 кадров по цвету и яркости. Проверьте предложенные границы.</small>
 <video id="player9" controls playsinline preload="auto"></video><div class="row"><label>Порог изменения <input type="range" id="threshold9" value="24" min="5" max="75"></label>${action('analyse9', 'Найти сцены', 'primary')}${action('addChapter9', 'Добавить здесь')}</div>
 <div id="track9"></div><small role="status" id="progress9">Выберите файл или пример.</small>
 <div class="column" id="cuts9"></div><div class="row">${action('vtt9', 'Главы WebVTT')}${action('yt9', 'Метки TXT')}</div>`),
    );
    const v = $('player9'),
      prog = $('progress9'),
      list = $('cuts9'),
      track = $('track9');
    let cuts = [],
      url = '',
      token = 0,
      busy = false,
      dirty = false;
    p6Dirty = () => dirty;
    const stamp = (t) => mvTime(t, true).replace(',', '.');
    function draw() {
      cuts.sort((a, b) => a.t - b.t);
      list.innerHTML = cuts
        .map((c, i) =>
          row(
            b('seek9', stamp(c.t), String(i)) +
              `<input class="grow" aria-label="Глава ${i + 1}" maxlength="120" value="${esc(c.name)}" data-index="${i}">` +
              (i ? b('remove9', 'Убрать', String(i)) : ''),
          ),
        )
        .join('');
      track.innerHTML = cuts
        .map(
          (c, i) =>
            `<button data-p6="seek9" data-key="${i}" style="flex:${(cuts[i + 1]?.t ?? v.duration) - c.t}" title="${esc(c.name)}" aria-label="Глава ${i + 1}"></button>`,
        )
        .join('');
    }
    list.oninput = (e) => {
      cuts[e.target.dataset.index].name = e.target.value;
      dirty = true;
    };
    p6Bind(root, async (act, k) => {
      if (act === 'seek9' && !busy) v.currentTime = cuts[k].t;
      if (act === 'remove9' && !busy && Number(k) > 0) {
        cuts.splice(Number(k), 1);
        dirty = true;
        draw();
      }
    });
    function release() {
      ++token;
      v.pause();
      v.removeAttribute('src');
      v.load();
      if (url) URL.revokeObjectURL(url);
      url = '';
    }
    p6Cleanup = release;
    function pick(f) {
      if (!f || busy || (dirty && !confirm('Заменить видео и разметку?'))) return;
      release();
      cuts = [];
      dirty = false;
      draw();
      prog.textContent = 'Читаем видео…';
      v.src = typeof f === 'string' ? f : (url = URL.createObjectURL(f));
    }
    $('movie9').onchange = (e) => pick(e.target.files[0]);
    $('sample9').onclick = () => pick('video-demo.mp4');
    v.onerror = () => {
      prog.textContent = 'Браузер не смог открыть этот формат.';
    };
    v.onloadedmetadata = () => {
      if (!Number.isFinite(v.duration) || v.duration < 0.01) return;
      cuts = [{ t: 0, name: 'Начало' }];
      draw();
      prog.textContent = 'Длительность · ' + stamp(v.duration);
    };
    function seek(t) {
      return new Promise((ok, fail) => {
        const timeout = setTimeout(() => done(Error('Кадр недоступен. Попробуйте другое видео.')), 4500);
        function done(err) {
          clearTimeout(timeout);
          v.onseeked = null;
          if (err) fail(err);
          else ok();
        }
        v.onseeked = () => done();
        v.currentTime = t;
      });
    }
    $('analyse9').onclick = run(async () => {
      if (!cuts.length) throw Error('Откройте видео.');
      if (dirty && !confirm('Заново определить главы?')) return;
      const owner = ++token,
        old = v.currentTime,
        threshold = Number($('threshold9').value);
      busy = true;
      v.pause();
      v.controls = false;
      list.inert = true;
      const canvas = document.createElement('canvas');
      canvas.width = 64;
      canvas.height = 36;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      const step = Math.max(0.5, v.duration / 300),
        found = [{ t: 0, name: 'Начало' }];
      try {
        let last;
        for (let i = 0; i < 300 && i * step < v.duration - 0.001; i++) {
          if (owner !== token || !root.isConnected) return;
          const t = i * step;
          await seek(t);
          if (owner !== token) return;
          ctx.drawImage(v, 0, 0, 64, 36);
          const pix = ctx.getImageData(0, 0, 64, 36).data;
          if (last) {
            let diff = 0;
            for (let j = 0; j < pix.length; j += 4)
              diff +=
                Math.abs(pix[j] - last[j]) +
                Math.abs(pix[j + 1] - last[j + 1]) +
                Math.abs(pix[j + 2] - last[j + 2]);
            if ((diff * 100) / (64 * 36 * 3 * 255) >= threshold && t - found.at(-1).t >= 1)
              found.push({ t, name: 'Сцена ' + (found.length + 1) });
          }
          last = pix;
          prog.textContent = 'Анализ · ' + Math.floor((t * 100) / v.duration) + ' %';
        }
        cuts = found;
        dirty = true;
        draw();
        prog.textContent = 'Глав · ' + cuts.length + '   /   интервал анализа · ' + step.toFixed(2) + ' с';
      } finally {
        busy = false;
        v.controls = true;
        list.inert = false;
        if (owner === token) v.currentTime = old;
      }
    });
    $('addChapter9').onclick = () => {
      if (busy || !cuts.length) return;
      const t = v.currentTime;
      if (t + 0.01 >= v.duration || cuts.some((c) => Math.abs(t - c.t) < 0.01))
        return notify('Выберите другую позицию.');
      cuts.push({ t, name: 'Глава ' + (cuts.length + 1) });
      dirty = true;
      draw();
    };
    for (const format of ['yt', 'vtt'])
      $(format + '9').onclick = run(() => {
        if (!cuts.length || busy) throw Error('Сначала откройте видео и дождитесь окончания анализа.');
        const clean = (c) => c.name.replaceAll('-->', '→').replaceAll('<', '‹').trim() || 'Глава';
        if (format === 'yt')
          mvDownload(cuts.map((c) => mvTime(Math.floor(c.t)) + ' ' + clean(c)).join('\n'), 'chapters.txt');
        else
          mvDownload(
            'WEBVTT\n\n' +
              cuts
                .map(
                  (c, i) =>
                    stamp(c.t) + ' --> ' + stamp(cuts[i + 1]?.t ?? v.duration) + '\n' + clean(c) + '\n',
                )
                .join('\n'),
            'chapters.vtt',
            'text/vtt',
          );
        dirty = false;
      });
  }
  return { dashboard, room, store, sync, builder, timeline };
})();

function mail9(root) {
  const el = document.createElement('section');
  el.className = 'panel column suite9';
  el.innerHTML = `<h2>Чтение писем</h2><label>Открыть EML в Mango до 450 КБ<input type="file" id="eml9" accept=".eml"></label><small>Письмо передаётся на сервер Mango для чтения. Отображается только текст, без загрузки внешних изображений.</small><div id="messages9"></div><div id="letter9"></div>`;
  root.append(el);
  const messages = $('messages9'),
    letter = $('letter9');
  let rev = 0;
  function display(d) {
    letter.innerHTML = `<h3>${esc(d.subject)}</h3><small>${esc(d.sender)} · ${esc(d.date)}</small><pre>${esc(d.text || 'Текстовая часть отсутствует.')}</pre><small>${d.attachments.length ? 'Вложения · ' + esc(d.attachments.join(', ')) : ''}</small><div class="row"><button id="reply9" class="small">Ответить</button></div>`;
    $('reply9').onclick = () => {
      if (p6Dirty() && !confirm('Заменить открытый черновик?')) return;
      $('p6to').value = d.sender;
      $('p6title').value = 'Re: ' + d.subject.replace(/^re:\s*/i, '');
      $('p6text').value =
        '\n\n' +
        d.text
          .slice(0, 12000)
          .split('\n')
          .map((s) => '> ' + s)
          .join('\n');
      root.oninput();
      $('p6text').focus();
      $('p6text').setSelectionRange(0, 0);
    };
  }
  $('eml9').onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    const turn = ++rev;
    try {
      if (f.size > 450000) throw Error('Максимальный размер 450 КБ.');
      const r = await fetch('api/plugins/mail/eml/read', {
        method: 'POST',
        body: f,
        headers: { 'X-Mango': '1', 'Content-Type': 'message/rfc822' },
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.detail || 'Ошибка EML');
      if (turn === rev && root.isConnected) display(d);
    } catch (err) {
      notify(err.message);
    }
  };
  return (rows) => {
    messages.innerHTML =
      '<input type="search" aria-label="Поиск в почте" placeholder="Имя или тема"><div></div>';
    const q = messages.firstChild;
    q.oninput = () => {
      messages.lastChild.innerHTML =
        rows
          .filter((r) => (r.sender + ' ' + r.subject).toLowerCase().includes(q.value.toLowerCase()))
          .map(
            (r) =>
              `<div class="row"><span class="grow">${esc(r.sender)} · ${esc(r.subject)}</span>${r.uid ? p6Button('read9', 'Прочитать', r.uid) : ''}</div>`,
          )
          .join('') || 'Писем нет';
    };
    q.oninput();
    messages.onclick = async (e) => {
      const key = e.target.closest('[data-key]')?.dataset.key;
      if (!key) return;
      const turn = ++rev;
      try {
        const d = await api('plugins/mail/message/' + key, {});
        if (turn === rev && root.isConnected) display(d);
      } catch (err) {
        notify(err.message);
      }
    };
    el.scrollIntoView({ block: 'nearest' });
  };
}

function drafts91(root) {
  const key = 'mango-mail91',
    names = ['to', 'title', 'text'];
  const read = () => Object.fromEntries(names.map((k) => [k, p6val(k)]));
  const snap = () => JSON.stringify(read());
  let saved = p6val('text') || p6val('to') ? null : snap(),
    active = '';
  p6Dirty = () => snap() !== saved;
  const box = document.createElement('section');
  box.className = 'panel column suite9';
  box.innerHTML = `<h2>Черновики на устройстве</h2>
    <small>По кнопке сохраним до 20 писем в этом браузере. На общем устройстве они доступны другим пользователям браузера. Очистка данных сайта удалит черновики.</small>
    <div class="row"><button id="newDraft91" class="primary">Сохранить копию</button><button id="updateDraft91" class="small" disabled>Обновить</button></div>
    <label>Сохранённые письма<select id="draft91"></select></label>
    <div class="row"><button id="loadDraft91" class="small">Открыть</button><button id="dropDraft91" class="small">Удалить</button></div><small id="mailNote91" role="status"></small>`;
  root.insertBefore(box, root.querySelector('#eml9').closest('section'));
  const select = $('draft91'),
    note = $('mailNote91'),
    update = $('updateDraft91'),
    load = $('loadDraft91'),
    drop = $('dropDraft91'),
    add = $('newDraft91');
  function records() {
    const list = JSON.parse(localStorage.getItem(key) || '[]');
    if (
      !Array.isArray(list) ||
      list.some((r) => !r || typeof r.id !== 'string' || names.some((n) => typeof r[n] !== 'string'))
    )
      throw Error();
    return list;
  }
  function draw(list, choose) {
    select.replaceChildren(
      ...list.map(
        (r) =>
          new Option(
            (r.title.trim() || 'Без темы').slice(0, 60) + ' · ' + new Date(r.time).toLocaleString('ru-RU'),
            r.id,
          ),
      ),
    );
    if (choose) select.value = choose;
    if (!list.length) select.add(new Option('Нет черновиков', ''));
    load.disabled = drop.disabled = select.disabled = !list.length;
    update.disabled = !active || select.value !== active;
  }
  select.onchange = () => {
    update.disabled = !active || select.value !== active;
    note.textContent = '';
  };
  function operate(fn) {
    return () => {
      try {
        fn(records());
      } catch {
        note.textContent =
          'Не удалось открыть или сохранить черновики. Проверьте место и разрешения браузера. Скачайте письмо в EML.';
      }
    };
  }
  function save(list, edit) {
    if (edit && (!active || select.value !== active || !list.some((r) => r.id === active))) return draw(list);
    if (!edit && list.length >= 20) {
      note.textContent = 'Сохранено 20 черновиков. Удалите ненужное письмо или обновите открытое.';
      return;
    }
    const fields = read();
    if (!fields.to.trim() && !fields.text.trim()) {
      note.textContent = 'Добавьте получателя или текст.';
      return;
    }
    const r = { ...fields, id: edit ? active : crypto.randomUUID(), time: Date.now() };
    const next = [r, ...list.filter((x) => x.id !== r.id)];
    localStorage.setItem(key, JSON.stringify(next));
    active = r.id;
    saved = snap();
    draw(next, active);
    note.textContent = 'Сохранено в браузере.';
  }
  add.onclick = operate((list) => save(list, false));
  update.onclick = operate((list) => save(list, true));
  load.onclick = operate((list) => {
    const r = list.find((x) => x.id === select.value);
    if (!r) return draw(list);
    if (p6Dirty() && !confirm('Заменить несохранённый текст?')) return;
    names.forEach((k) => {
      $('p6' + k).value = r[k];
    });
    root.oninput();
    active = r.id;
    saved = snap();
    draw(list, active);
    note.textContent = 'Черновик открыт.';
    $('p6text').focus();
  });
  drop.onclick = operate((list) => {
    const id = select.value;
    if (!id || !confirm('Удалить выбранную копию из браузера?')) return;
    const keep = list.filter((x) => x.id !== id);
    localStorage.setItem(key, JSON.stringify(keep));
    if (active === id) {
      active = '';
      saved = null;
    }
    draw(keep);
    note.textContent = 'Копия удалена. Текст в редакторе сохранён до закрытия.';
  });
  operate(draw)();
}
