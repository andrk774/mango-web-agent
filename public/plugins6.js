'use strict';
Object.assign(modes, { plugins: ['Плагины', 'Каталог плагинов', 'Mango Web Agent 9.3'] });
Object.assign(paths, {
  plugins: 'M3 3h7v7H3zM14 14h7v7h-7zM3 14h7v7H3zM17.5 3v7M14 6.5h7',
  pages: 'M4 4h11a3 3 0 0 1 3 3v14H7a3 3 0 0 1-3-3zM4 18a3 3 0 0 1 3-3h11M8 8h6',
  mail: 'M3 5h18v14H3zM3 6l9 7 9-7',
  recent: 'M3 4v16h18M6 15l5-6 4 3 6-8m-6 0h6v6',
  android:
    'M7 2h10a2 2 0 012 2v16a2 2 0 01-2 2H7a2 2 0 01-2-2V4a2 2 0 012-2M9 5h6M11 19h2M10 10l-2 2 2 2M14 10l2 2-2 2',
  routers:
    'M3 13h18a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1zM5 13V8m14 5V8M5 16.5h1m3 0h1m5 0h4M8 5Q12 1 16 5M10 8q2-2 4 0M12 10v.1',
  diagnostics: 'M2 12h5l3-9 4 18 3-9h5',
  unity: 'M12 2 3 7v10l9 5 9-5V7zM3 7l9 5 9-5M12 12v10M8 5l9 5v5',
  developer: 'M7 7l-5 5 5 5M17 7l5 5-5 5M14 4l-4 16',
  health: 'M12 21S2 14 2 8a5 5 0 0 1 10-1 5 5 0 0 1 10 1c0 6-10 13-10 13M3 12h5l2-3 3 6 2-3h6',
  finance: 'M3 6l14-3v4M3 6v13h18V7H3M21 11h-6v4h6',
  pets: 'M6 19c-2-3 2-8 6-8s8 5 6 8-4 0-6 0-4 3-6 0M8 3a2 2 0 1 0 .01 0M16 3a2 2 0 1 0 .01 0M3 8a1.5 1.5 0 1 0 .01 0M21 8a1.5 1.5 0 1 0 .01 0',
  slides: 'M2 4h20M4 4v12h16V4M12 16v5M8 21h8M8 12l3-3 2 2 3-3',
  star6: 'M12 2l3.1 6.5 7 .9-5.1 5 .9 7-5.9-3.3-6.2 3.3 1.1-7-5-5 7-.9z',
  drive: 'M7 18h-1a4 4 0 1 1 0-8 6 6 0 0 1 12 0 4 4 0 1 1 0 8h-1M12 13v8m-3-3 3 3 3-3',
  pdf: 'M5 12V3h10l4 4v5M14 3v5h5M4 21v-6h2a1.5 1.5 0 0 1 0 3H4M10 15v6h1a3 3 0 1 0 0-6zM17 21v-6h4m-4 3h3',
});
const pluginIcon = (k) =>
  icon(
    {
      dashboard: 'tune',
      builder: 'android',
      modelview: 'unity',
      tripo: 'unity',
      store: 'plugins',
      sync: 'drive',
      room: 'pages',
      timeline: 'video',
      office9: 'slides',
      web: 'globe',
      links: 'tune',
      templates: 'plugins',
      office: 'fetch',
      sheets: 'table',
      creator: 'research',
    }[k] || (Object.hasOwn(paths, k) ? k : 'box'),
  );
const p6Button = (act, label, id = '', cls = 'small', symbol = '') =>
  `<button type="button" class="${cls}" data-p6="${act}" data-key="${esc(id)}">${symbol ? icon(symbol) : ''}${esc(label)}</button>`;
paths.javadesk = paths.developer;
Object.assign(paths,{assets:paths.unity,sculpt:paths.unity,autocut:paths.video,widgets:paths.plugins});
const p6Link = (href, text) => `<a href="${href}" target="_blank" rel="noopener">${text} ${icon('ext')}</a>`;
const p6Download = (pkg) => mvDownload(JSON.stringify(pkg, null, 2), pkg.id + '.json', 'application/json');
let p6Filter = { q: '', tab: 'Все' };
let p6Cleanup = () => {},
  p6Dirty = () => false;
window.addEventListener('beforeunload', (e) => {
  if (p6Dirty()) {
    e.preventDefault();
    e.returnValue = '';
  }
});
function p6Wrap(title, item, body) {
  return `<section id="plugins6"><div class="row p6back">${p6Button('home', 'Все плагины', '', 'ghost small', 'back')}${item?.id === 'dashboard' ? '' : p6Button('open', 'Обзор', 'dashboard', 'small')}<div class="grow"></div>${p6Link(['autocut','sculpt','widgets','assets','recent'].includes(item?.id) ? 'MANGO93_RU.md' : item?.id === 'javadesk' ? 'MANGO92_RU.md' : 'PLUGINS_RU.md', 'Инструкция')}</div>
 <div class="row p6head"><div class="p6badge" data-tone="${item?.group || ''}">${pluginIcon(item?.id || 'plugins')}</div><div><h1>${esc(title)}</h1><small>${esc(item?.license || 'Mango Web Agent')} · ${esc(item?.version || '9')}</small></div></div>${body}</section>`;
}
async function pluginsView(c, version) {
  const data = await api('plugins');
  if (version !== epoch) return;
  const network = c.id === 'network';
  const item = data.items.find((x) => x.id === (network ? 'routers' : c.id));
  if (c.id && !item) notify('Плагин не найден.');
  if (item && !item.enabled) notify('Сначала включите плагин в каталоге.');
  if (item?.shortcut) return go(item.shortcut);
  if (item?.enabled) {
    main.innerHTML = p6Wrap(network ? 'Mango Network' : item.name, item, '<div id="p6tool"></div>');
    if (item.action === 'template') p6Custom(item);
    else if (item.id === 'templates') p6Install(true);
    else await tools6(item, data, c, version);
    if (version === epoch && ['unity','modelview','sculpt'].includes(item.id) &&
        data.items.some(i => i.id === 'tripo' && i.enabled)) {
      $('p6tool').insertAdjacentHTML('beforebegin', p6Button('open', 'Tripo3D', 'tripo', 'small', 'unity'));
    }
    const links = {
      timeline: ['autocut', 'Автомонтаж'],
      modelview: ['sculpt', 'Создать в Sculta'],
      unity: ['modelview', 'Открыть 3D-просмотр'],
      builder: ['javadesk', 'Java и Linux'],
      developer: ['javadesk', 'Java и Linux'],
      android: ['builder', 'Создать Android-проект'],
      ai: ['dashboard', 'Модели по задачам'],
    };
    if (version === epoch && Object.hasOwn(links, item.id)) {
      const [key, title] = links[item.id];
      $('p6tool').insertAdjacentHTML('beforebegin', p6Button('open', title, key, 'small'));
    }
  } else if (c.install) {
    main.innerHTML = p6Wrap('Установка пакета', null, '<div id="p6tool"></div>');
    p6Install(false);
  } else p6Catalog(data);
}
function p6Catalog(data) {
  const groups = [
    'Все',
    'Избранное',
    'Офис',
    'Личное',
    'Разработка',
    'Файлы и связь',
    'Интернет',
    'Мои',
    'Выключены',
  ];
  main.innerHTML = `<section id="plugins6">
 <div class="row p6top"><div><div class="p6eyebrow">MANGO WEB AGENT &nbsp; / &nbsp; 9.3</div><h1>Каталог плагинов</h1></div>
 <div class="grow"></div>${p6Button('open', 'Обзор', 'dashboard', 'small')}${p6Button('open', 'Магазин', 'store', 'small')}${p6Button('install', 'Установить JSON', '', 'primary', 'plus')}</div>
 <div class="row p6bar"><label class="p6query">${icon('search')}<input type="search" id="p6q" aria-label="Найти плагин" placeholder="Поиск по названию или функции" value="${esc(p6Filter.q)}"></label>
 ${p6Button('open', 'Создать шаблон', 'templates', 'small', 'plugins')}</div>
 <div id="p6tabs" class="row">${groups.map((g) => p6Button('tab', g, g)).join('')}</div>
 <div class="row p6meta"><span id="p6count" aria-live="polite"></span><div class="grow"></div>${p6Link('PLUGINS_RU.md', 'Как подключить сервисы')}</div>
 <div id="p6grid"></div>
 <div class="row p6foot">${p6Link('LICENSE', 'Лицензия MIT')} ${p6Link('THIRD_PARTY.md', 'Компоненты')} ${hub ? '<a href="/Mango-Web-Agent.zip" download>Исходный код ZIP</a>' : ''}</div></section>`;
  mango8.updates(data.items);
  const draw = () => {
    const { q, tab } = p6Filter;
    for (const b of $('p6tabs').children) b.setAttribute('aria-pressed', b.dataset.key === tab);
    const shown = data.items
      .filter(
        (t) =>
          (tab === 'Все' ||
            tab === t.group ||
            (tab === 'Избранное' && t.pinned) ||
            (tab === 'Выключены' && !t.enabled)) &&
          [t.id, t.name, t.summary, t.group].join(' ').toLowerCase().includes(q.toLowerCase().trim()),
      )
      .sort((a, b) => Number(b.pinned) - Number(a.pinned));
    $('p6count').textContent =
      `Показано ${shown.length} из ${data.items.length} · ${data.items.filter((x) => x.action).length} своих`;
    $('p6grid').innerHTML =
      shown
        .map(
          (t) => `<article class="p6card ${t.enabled ? '' : 'p6off'}" data-plugin="${esc(t.id)}">
  <div class="row"><span class="p6badge" data-tone="${esc(t.group)}">${pluginIcon(t.id)}</span>
  <div class="grow"><h3>${esc(t.name)}</h3><small>${esc(t.group)} · ${t.shortcut ? 'ярлык' : t.action ? esc(t.version) : 'встроен'}</small></div>
  <button class="ghost p6pin" aria-label="Избранное · ${esc(t.name)}" aria-pressed="${t.pinned}" data-p6="pin" data-key="${esc(t.id)}">${icon('star6')}</button></div>
  <p>${esc(t.summary)}</p><div class="row">${t.enabled ? p6Button('open', 'Открыть', t.id, 'small p6open', 'right') : '<small>Выключен</small>'}<div class="grow"></div>
  ${t.action ? p6Button('uninstall', 'Удалить', t.id, 'small ghost') : ''}
  ${t.shortcut ? '' : `<button class="p6switch" role="switch" aria-checked="${t.enabled}" aria-label="Включить ${esc(t.name)}" data-p6="toggle" data-key="${esc(t.id)}"></button>`}</div></article>`,
        )
        .join('') ||
      `<div class="panel"><h3>Здесь пока пусто</h3><p>${tab === 'Мои' ? 'Создайте шаблон или загрузите готовый пакет JSON.' : tab === 'Избранное' ? 'Нажмите звёздочку у нужного плагина.' : 'Выберите другую категорию или измените запрос.'}</p>${p6Button('reset', 'Показать все')}</div>`;
  };
  $('p6q').oninput = (e) => {
    p6Filter.q = e.target.value;
    draw();
  };
  $('plugins6').addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-p6]');
    if (!b) return;
    const { p6: act, key } = b.dataset;
    const t = data.items.find((t) => t.id === key);
    try {
      if (act === 'reset') {
        p6Filter = { q: '', tab: 'Все' };
        $('p6q').value = '';
      } else if (act === 'tab') p6Filter.tab = key;
      else if (act === 'uninstall') {
        if (!confirm('Удалить пакет «' + t.name + '»?')) return;
        await api('plugins/' + key, null, 'DELETE');
        data.items = data.items.filter((t) => t.id !== key);
      } else if (['pin', 'toggle'].includes(act)) {
        b.disabled = true;
        Object.assign(
          t,
          await api(
            'plugins/' + key + '/settings',
            act === 'pin' ? { pinned: !t.pinned } : { enabled: !t.enabled },
          ),
        );
      } else return;
      if ($('p6grid')) draw();
    } catch (err) {
      b.disabled = false;
      notify(err.message);
    }
  });
  draw();
}
main.addEventListener('click', (e) => {
  const b = e.target.closest('[data-p6]');
  if (!b) return;
  const { p6: act, key } = b.dataset;
  if (act === 'home') go('plugins');
  if (act === 'open') go('plugins', { id: key });
  if (act === 'install') go('plugins', { install: true });
  if (act === 'mode') go(key);
});
function p6Bind(root, run) {
  root.addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-p6]');
    if (!b || ['home', 'open', 'install', 'mode'].includes(b.dataset.p6)) return;
    b.disabled = true;
    try {
      await run(b.dataset.p6, b.dataset.key, b);
    } catch (err) {
      notify(err.message);
    } finally {
      b.disabled = false;
    }
  });
}
function p6Install(create) {
  const root = $('p6tool');
  root.innerHTML = `<section class="panel column">
 ${
   create
     ? `<div class="p6cols"><label>Название<input id="p6name" value="Краткий бриф"></label><label>Идентификатор<input id="p6key" value="user-brief"></label>
 <label>Версия<input id="p6version" value="1.0.0"></label><label>Лицензия<select id="p6license">${['MIT', 'Apache-2.0', 'BSD-3-Clause', 'CC0-1.0'].map((v) => '<option>' + v + '</option>').join('')}</select></label></div>
 <label>Описание<input id="p6summary" value="Соберите бриф для команды из трёх полей."></label>
 <label>Шаблон<textarea rows="6" id="p6template"># {{topic}}\n\nЦель — {{goal}}\n\nРезультат — {{result}}</textarea></label>
 <small>От 1 до 12 полей в двойных фигурных скобках. Используйте строчные латинские буквы, цифры и знак подчёркивания.</small>`
     : `<p>Пакет содержит текст и поля для заполнения. Перед установкой проверьте содержимое и лицензию.</p>
 <input type="file" id="p6file" accept=".json,application/json"><div class="row">${p6Button('sample', 'Загрузить пример')}<a download href="example.json">Пример JSON</a><a download href="plugin.schema.json">Схема JSON</a></div>`
 }
 <div>${p6Button('review', 'Проверить пакет', '', 'primary')}</div></section><section id="p6review" aria-live="polite"></section>`;
  let pkg,
    checked,
    changed = false,
    seq = 0;
  const fields = ['p6name', 'p6key', 'p6version', 'p6license', 'p6summary', 'p6template'];
  const recovery =
    create &&
    recovery7(root, 'templates', (values) => {
      for (const id of fields) $(id).value = values[id];
      root.oninput();
    });
  if (create) p6Dirty = () => changed;
  const invalidate = () => {
    checked = null;
    $('p6review').innerHTML = '';
  };
  root.oninput = () => {
    invalidate();
    seq++;
    if (create) {
      changed = true;
      recovery.update(Object.fromEntries(fields.map((id) => [id, $(id).value])), $('p6name').value);
    }
  };
  if (!create)
    $('p6file').onchange = async (e) => {
      invalidate();
      pkg = null;
      const f = e.target.files[0];
      if (!f) return;
      if (f.size > 32000) return notify('Пакет больше 32 КБ.');
      try {
        pkg = JSON.parse(await f.text());
      } catch {
        notify('Не удалось прочитать JSON.');
      }
    };
  p6Bind(root, async (act) => {
    if (act === 'sample') {
      invalidate();
      $('p6file').value = '';
      pkg = await (await fetch('example.json')).json();
      act = 'review';
    }
    if (act === 'review') {
      invalidate();
      if (create)
        pkg = {
          id: $('p6key').value,
          name: $('p6name').value,
          license: $('p6license').value,
          version: $('p6version').value,
          summary: $('p6summary').value,
          template: $('p6template').value,
          action: 'template',
        };
      if (!pkg) throw Error('Выберите пакет или загрузите пример.');
      const version = seq;
      const reviewed = await api('plugins/review', pkg);
      if (!root.isConnected || version !== seq) return;
      checked = reviewed;
      const t = checked.package;
      $('p6review').innerHTML =
        `<div class="panel column"><h2>${esc(t.name)} · ${checked.previous ? esc(checked.previous) + ' → ' : ''}${esc(t.version)}</h2><small>${esc(t.id)} · ${esc(t.license)}</small><p>${esc(t.summary)}</p>
    <pre>${esc(t.template)}</pre><div>Разрешено только подставлять введённый текст. Сеть и библиотека недоступны шаблону.</div>
    <div class="row">${p6Button('approve', checked.previous ? 'Подтвердить обновление' : 'Подтвердить установку', '', 'primary')}${p6Button('download', 'Скачать JSON')}</div></div>`;
      $('p6review').scrollIntoView({ block: 'nearest' });
    }
    if (act === 'download' && checked) p6Download(checked.package);
    if (act === 'approve' && checked) {
      const version = seq;
      const item = await api('plugins/install', {
        package: checked.package,
        digest: checked.digest,
        approved: true,
      });
      if (version !== seq || !root.isConnected) return;
      changed = false;
      if (create) recovery.clear();
      p6Filter = { q: '', tab: 'Мои' };
      notify('Установлен пакет ' + item.name);
      if (root.isConnected) go('plugins', { id: item.id });
    }
  });
}
function p6Custom(t) {
  const root = $('p6tool');
  root.innerHTML = `<div class="panel column">${t.fields.map((f) => `<label>${esc(f)}<textarea rows="2" maxlength="4000" id="field-${esc(f)}"></textarea></label>`).join('')}
 <div class="row">${p6Button('run', 'Заполнить шаблон', '', 'primary')}${p6Button('download', 'Скачать пакет')}</div>
 <small>Подстановка на сервере Mango без сохранения полей в базе.</small></div><div class="panel column" id="p6done" hidden><pre id="p6result"></pre><div class="row">${p6Button('copy', 'Копировать')}${p6Button('pages', 'Открыть в Pages')}</div></div>`;
  p6Bind(root, async (act) => {
    if (act === 'run') {
      const output = await api('plugins/' + t.id + '/run', {
        values: Object.fromEntries(t.fields.map((f) => [f, $('field-' + f).value])),
      });
      if (!root.isConnected) return;
      $('p6done').hidden = false;
      $('p6result').textContent = output.text;
    }
    if (act === 'copy') await copy($('p6result').textContent);
    if (act === 'pages') go('plugins', { id: 'pages', text: $('p6result').textContent, title: t.name });
    if (act === 'download')
      p6Download(
        Object.fromEntries(
          ['id', 'name', 'version', 'summary', 'license', 'action', 'template'].map((k) => [k, t[k]]),
        ),
      );
  });
}
