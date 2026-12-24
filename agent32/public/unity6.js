'use strict';

async function p6Unity(root, context) {
  const { samples, files } = await api('plugins/unity/sources');
  if (!root.isConnected) return;
  const sources = { demo: 'Кристалл · демо', files: 'С устройства', drive: 'Mango Drive' };
  if (samples.includes('forma')) sources.forma = 'Forma 3D · 4 модели';
  if (samples.includes('paints')) sources.paints = 'Steel Warden · 30 окрасок';
  const folders = {
    demo: 'Crystal',
    files: 'MyAssets',
    drive: 'Textures',
    forma: 'Forma3D',
    paints: 'SteelWarden',
  };
  const descriptions = {
    demo: 'Тестовая модель с двумя материалами. Можно сразу скачать и импортировать в Unity.',
    files: 'Выберите OBJ вместе с MTL и текстурами или один ZIP из Forma 3D. До 80 ресурсов и 40 МБ.',
    drive: 'Выберите изображения из библиотеки. Исходные файлы останутся в Drive.',
    forma: 'Курьер, робот, корги и гриб из набора Forma 3D. Сохраняются материалы и текстуры.',
    paints: 'Оригинальные PNG из архива Steel Warden. Упаковка в отдельную папку с новыми метаданными.',
  };
  const id = (k) => $('u-' + k);
  root.innerHTML = `<div class="u6">
    <div class="u6-hero">
      <div><small>UNITY 2021.3 &nbsp; / &nbsp; ASSETS</small>
      <h2>Сборка ресурсов</h2>
      <p>Соберите модели и текстуры в один пакет для импорта в проект.</p></div>
      <svg viewBox="0 0 222 145" aria-hidden="true">
       <g fill="none" stroke="#817bd4" stroke-width=".75">
        <path d="M8 104 115 48 216 96 107 145Z M36 119 143 62 M63 131 168 74 M89 141 196 87 M33 90 135 134 M59 77 165 120 M89 62 191 107"/>
        <path d="M115 9V133" stroke-dasharray="3 4"/></g>
       <path d="M54 104 112 80 177 103 114 128Z" fill="#1a1d4a" opacity=".65"/>
       <path d="M112 7 57 68 113 91Z" fill="#90f3db"/><path d="M112 7 113 91 171 65Z" fill="#4acbb8"/>
       <path d="M57 68 113 124 113 91Z" fill="#9b94fe"/><path d="M113 91 113 124 171 65Z" fill="#7067f4"/>
       <path d="M112 7 85 79 113 91Z" fill="#c4fff0" opacity=".59"/>
       <path d="M112 7 57 68 113 124 171 65Z M57 68 113 91 171 65 M112 7 113 124" fill="none" stroke="#f0f6ff" opacity=".77"/>
       <path d="M188 22v18m-9-9h18M53 28v12m-6-6h12" stroke="#bbb5ff" stroke-width="2"/>
      </svg>
    </div>
    <details class="u6-block" id="u-inspect"><summary>Просмотр моделей, анимаций и текстур · структура проекта</summary><div id="u-viewer"></div></details>
    <form id="u-form">
    <div class="u6-layout">
     <fieldset class="u6-block" id="u-config">
      <h3>Что импортировать</h3>
      <label>Источник<select id="u-source">${opts(sources, context.file ? 'drive' : 'demo')}</select></label>
      <small id="u-hint"></small>
      <div id="u-device" hidden><input type="file" aria-label="Файлы для Unity" id="u-files" multiple accept=".zip,.obj,.mtl,.png,.jpg,.jpeg"></div>
      <div id="u-drive" hidden><div class="u6-list">${files.map((f) => `<label><input type="checkbox" value="${esc(f.id)}" ${f.id === context.file ? 'checked' : ''}>${esc(f.name)} <small>${bytes(f.size)}</small></label>`).join('') || '<small>В библиотеке нет PNG или JPG.</small>'}</div>${p6Button('open', 'Открыть Drive', 'drive')}</div>
      <label>Имя папки<input id="u-folder" type="text" maxlength="48" required value="Crystal" autocomplete="off"></label>
      <div class="u6-path" id="u-path"></div>
      <details id="u-settings">
       <summary>Настройки импорта</summary>
       <div class="u6-fields">
        <label id="u-model">Масштаб OBJ<input id="u-scale" type="number" min=".001" max="1000" step="any" value="1" required></label>
        <div id="u-textures" class="u6-fields">
         <label>Назначение текстур<select id="u-type">${opts({ color: 'Цвет · sRGB', normal: 'Карта нормалей', data: 'Маска · Linear', sprite: 'Спрайт · 2D' })}</select></label>
         <div class="p6cols">
         <label>Размер в Unity<select id="u-size">${opts(Object.fromEntries([256, 512, 1024, 2048, 4096, 8192].map((v) => [v, v + ' px'])), 2048)}</select></label>
         <label>По краям<select id="u-wrap">${opts({ repeat: 'Повтор · Repeat', clamp: 'Ограничить · Clamp' })}</select></label></div>
         <label><input type="checkbox" id="u-mips" checked>Уровни детализации · Mip Maps</label>
         <small>Один профиль на все текстуры. Исходные пиксели сохраняются.</small>
        </div>
       </div>
      </details>
     </fieldset>
     <div class="u6-block">
      <h3>Экспорт</h3>
      <div class="u6-status" id="u-status" role="status" aria-live="polite"></div>
      <div id="u-stats"></div>
      <button type="button" id="u-check">${icon('search')} Проверить состав</button>
      <button type="submit" class="primary" id="u-build">${icon('save')} Скачать .unitypackage</button>
      <button type="button" id="u-zip">${icon('box')} Скачать ZIP с Assets</button>
      <button type="button" id="u-project">Проект Unity 2021.3 · ZIP</button>
      <small>Распакуйте проект и выберите папку ExportedProject в Unity Hub. В проект войдут только выбранные ресурсы.</small>
      <small>Для .unitypackage в Unity откройте Assets → Import Package → Custom Package. Перед повторным импортом проверьте список заменяемых файлов.</small>
     </div>
    </div>
    <details id="u-compare" class="u6-block"><summary>Сравнить две версии проекта</summary><div id="u-versions"></div></details><div id="u-report" hidden></div>
    </form>
    <div class="u6-block u6-end">
     <div><h3>Меню Tools → Mango</h3><p>Отдельное расширение для создания материалов и префабов в Unity Editor. Для импорта ресурсов устанавливать его необязательно.</p></div>
     <div class="row">${p6Button("open","Проверка ресурсов","assets")}${p6Button("open","Sculta 3D","sculpt")}<a class="button" download href="Mango-Unity-Editor.unitypackage">${icon('save')} Скачать расширение</a>${p6Link('UNITY_RU.md', 'Инструкция')}${hub ? p6Link('/forma/', 'Открыть Forma 3D') : ''}</div>
    </div>
  </div>`;
  const config = id('config'),
    status = id('status'),
    form = id('form');
  const controller = new AbortController();
  let viewer;
  const inspect = id('inspect');
  inspect.ontoggle = async () => {
    if(!inspect.open) {
      if (viewer) id('viewer').hidden = true;
      return;
    }
    id('viewer').hidden = false;
    if (viewer) return;
    try {
      const { mount } = await import('./inspect6.mjs');
      if (root.isConnected && inspect.open && !viewer)
        viewer = mount(id('viewer'), {esc,bytes,table:p6Table,download:mvDownload});
    } catch {
      if(root.isConnected) id('viewer').textContent = 'Не удалось загрузить просмотрщик. Откройте раздел ещё раз.';
    }
  };
  p6Cleanup = () => { controller.abort(); viewer?.(); };
  function invalidate() {
    id('stats').replaceChildren();
    id('report').hidden = true;
    status.classList.remove('u6-bad');
    status.textContent = 'При сборке Mango проверит файлы и ссылки на материалы.';
    id('path').textContent = 'Assets/MangoImports/' + id('folder').value + '/';
  }
  function updateSource() {
    const k = id('source').value;
    id('hint').textContent = descriptions[k];
    id('folder').value = folders[k];
    id('drive').hidden = k !== 'drive';
    id('device').hidden = k !== 'files';
    id('model').hidden = ['drive', 'paints'].includes(k);
    id('scale').disabled = id('model').hidden;
    id('textures').hidden = k === 'demo';
    id('settings').open = k !== 'demo';
    invalidate();
  }
  let wrap = 'repeat',
    mips = true;
  function handleType() {
    const sprite = id('type').value === 'sprite';
    if (sprite) {
      wrap = id('wrap').value;
      mips = id('mips').checked;
    } else if (id('wrap').disabled) {
      id('wrap').value = wrap;
      id('mips').checked = mips;
    }
    id('wrap').disabled = sprite;
    id('mips').disabled = sprite;
    if (sprite) {
      id('wrap').value = 'clamp';
      id('mips').checked = false;
    }
  }
  config.addEventListener('input', invalidate);
  id('source').onchange = updateSource;
  id('type').onchange = handleType;
  updateSource();
  comparisons7(id('versions'),true);
  function showReport(report) {
    const count = report.assets.length,
      total = report.assets.reduce((n, x) => n + x.size, 0);
    const triangles = report.assets.reduce((n, x) => n + (x.triangles || 0), 0);
    status.textContent = 'Проверка завершена. Можно скачать пакет.';
    id('stats').innerHTML =
      `<b>Файлов · ${count} &nbsp; ${bytes(total)}</b>${triangles ? '<br>Треугольников · ' + triangles.toLocaleString('ru-RU') : ''}${report.ignored ? '<br>Пропущено служебных файлов · ' + report.ignored : ''}`;
    id('report').hidden = false;
    id('report').innerHTML = `<section class="u6-block"><h3>Состав пакета</h3>
   ${report.warnings.map((w) => '<small>' + esc(w) + '</small>').join('')}
   <div class="u6-table">${p6Table([['Файл', 'Содержимое', 'Размер'], ...report.assets.map((x) => [x.name, x.width ? x.width + ' × ' + x.height : x.triangles ? x.triangles.toLocaleString('ru-RU') + ' треуг.' : 'Материалов · ' + x.materials, bytes(x.size)])])}</div>
   <div><button type="button" id="u-json" class="small">Скачать отчёт с GUID и SHA-256</button></div></section>`;
    id('json').onclick = () =>
      mvDownload(
        JSON.stringify(report, null, 2),
        'Mango-' + report.settings.folder + '.json',
        'application/json',
      );
  }
  async function build(fmt) {
    if (config.disabled) return;
    invalidate();
    const source = id('source').value,
      folder = id('folder').value.trim();
    const fields = new FormData();
    const buttons = [id('build'), id('zip'), id('project'), id('check')];
    const ids =
      source === 'drive' ? [...id('drive').querySelectorAll('input:checked')].map((i) => i.value) : [];
    try {
      if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/.test(folder))
        throw Error(
          'Папка может содержать латинские буквы, цифры, дефис и подчёркивание. Начните с буквы или цифры.',
        );
      if (!id('scale').checkValidity()) throw Error('Укажите масштаб от 0,001 до 1000.');
      if (source === 'drive' && !ids.length) throw Error('Выберите хотя бы одно изображение из Drive.');
      if (source === 'files') {
        const list = Array.from(id('files').files);
        if (!list.length || list.length > 80 || list.reduce((n, f) => n + f.size, 0) > 40 * 1024 * 1024)
          throw Error('Выберите от 1 до 80 файлов до 40 МБ суммарно.');
        for (const file of list) fields.append('files', file);
      }
      fields.append(
        'options',
        JSON.stringify({
          source,
          folder,
          ids,
          scale: id('model').hidden ? 1 : Number(id('scale').value),
          texture: id('type').value,
          size: Number(id('size').value),
          wrap: id('wrap').value,
          mipmaps: id('mips').checked,
        }),
      );
      status.textContent = fmt === 'report' ? 'Проверяем состав…' : 'Собираем и проверяем файлы…';
      for (const b of buttons) b.disabled = true;
      config.disabled = true;
      const r = await fetch('api/plugins/unity/export/' + fmt, {
        method: 'POST',
        headers: { 'X-Mango': '1' },
        body: fields,
        signal: controller.signal,
      });
      if (!r.ok) {
        const err = await r.json().catch(() => ({}));
        throw Error(
          typeof err.detail === 'string' ? err.detail : 'Набор не собран. Проверьте размер и формат файлов.',
        );
      }
      if (!root.isConnected) return;
      if (fmt === 'report') {
        const report = await r.json();
        if (root.isConnected) showReport(report);
      } else {
        const blob = await r.blob();
        if (!root.isConnected) return;
        mvDownload(blob, fmt === 'project' ? 'ExportedProject.zip' : 'Mango-' + folder + '.' + fmt);
        status.textContent = 'Пакет готов · ' + bytes(blob.size) + '. Загрузка передана браузеру.';
      }
    } catch (err) {
      if (err.name !== 'AbortError') {
        status.classList.add('u6-bad');
        status.textContent = err.message;
      }
    } finally {
      config.disabled = false;
      for (const b of buttons) b.disabled = false;
    }
  }
  form.noValidate = true;
  form.onsubmit = (e) => {
    e.preventDefault();
    build('unitypackage');
  };
  id('check').onclick = () => build('report');
  id('zip').onclick = () => build('zip');
  id('project').onclick = () => build('project');
}
