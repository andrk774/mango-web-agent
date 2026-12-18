'use strict';
function p6Diagnostics(root) {
  const tabs = {
    device: 'Устройства, GPU и .NET',
    paper: 'Редактор',
    python: 'Схема Python',
    speed: 'Задержки',
    qa: 'Тесты',
  };
  const button = (id, label, primary = false) =>
    `<button type="button" class="${primary ? 'primary' : 'small'}" id="d-${id}">${label}</button>`;
  const input = (id, title, accept) =>
    `<label>${title}<input type="file" id="d-${id}" accept="${accept}"></label>`;
  const stats = (rows) =>
    `<div class="dxStats">${rows.map(([a, b]) => `<div><small>${esc(a)}</small><strong>${esc(b)}</strong></div>`).join('')}</div>`;
  root.innerHTML = `<div class="dx"><div class="row dxTabs">${Object.entries(tabs)
    .map(([id, name]) => `<button data-dtab="${id}">${name}</button>`)
    .join('')}</div>
<div id="d-msg" class="dxNote" role="alert" hidden></div>
<div id="d-device">${p6Panel(`<div class="row"><h3 id="d-title">Сервер Mango</h3><div class="grow"></div>${button('refresh', 'Обновить')}${button('json', 'Отчёт JSON')}</div>
<div id="d-system" role="status">Проверяю компоненты…</div>
<details><summary>Сравнить с вашим компьютером</summary><p>Скачайте <a href="mango_doctor.py" download>mango_doctor.py</a>. Выполните в своём окружении Python 3.10 или новее.</p>
<pre>python mango_doctor.py --devices -o device.json</pre><p>Опция --devices считает последовательные порты и устройства Android через локальный ADB. Может запуститься служба ADB. Серийные номера в отчёт не входят.</p>${input('local', 'Показать отчёт вместо сервера · локально', '.json')}</details>
${p6Row(p6Button('open', 'Модели ИИ', 'ai') + p6Button('open', 'Разработка', 'developer'))}`)}
${p6Panel(`<h3>Перед звонком</h3><p>Проверьте камеру или микрофон этого устройства. Изображение и звук остаются в браузере. Проверка остановится через 30 секунд.</p>
<div class="row">${button('camera', 'Камера')}${button('microphone', 'Микрофон')}${button('stopMedia', 'Остановить')}</div>
<p id="d-media" role="status"></p><video id="d-preview" width="320" muted playsinline hidden></video>
<meter id="d-level" min="0" max="1" value="0" aria-label="Уровень микрофона" hidden></meter>`)}
${p6Panel(`<h3>Последовательный порт</h3><p>Выберите порт платы в окне браузера. Mango проверит доступность порта без открытия, чтения и записи.</p>${button('serial', 'Выбрать порт')}<p id="d-port" role="status"></p>`)}
${p6Panel(`<h3>Среда запуска .NET</h3><p>Сверьте требования приложения с выбранным устройством. Проверка учитывает ветку и номер исправления. Настройки rollForward и архитектуру приложения проверьте отдельно.</p>${input('dot', 'Файл приложения *.runtimeconfig.json · локально', '.json')}<div id="d-match"></div><h3>Публикация Native AOT</h3><p>Прочитать свойства MSBuild на устройстве. Импорт, условия и сборка не выполняются.</p>${input('proj', 'Проект .NET или профиль публикации', '.csproj,.pubxml')}<div id="d-aot"></div>`)}</div>
<div id="d-paper" hidden>${p6Row(`<a href="desk6.html" download="Mango-Desk.html">Скачать редактор HTML</a>${p6Link('desk6.html', 'Ещё одно окно')}`)}
<p>Только выбранные файлы. Содержимое остаётся в этом окне. Скачайте копии до выхода.</p><div id="d-frame"></div></div>
<div id="d-python" hidden>${p6Panel(`<h3>Карта исходника</h3><p>Кнопка «Построить» передаёт текст серверу Mango для разбора синтаксиса без запуска и записи в базу. Не вставляйте секреты.</p>
${input('py', 'Исходник .py · до 48 000 символов', '.py')}<textarea id="d-src" rows="8" aria-label="Исходный код Python" wrap="off" maxlength="48000" spellcheck="false"></textarea>${p6Row(button('build', 'Построить', true) + button('sample', 'Пример') + button('clear', 'Очистить'))}
<div id="d-map"></div>`)}</div>
<div id="d-speed" hidden>${p6Panel(`<h3>Время ответа</h3><p>Только длительность, коды HTTP и размер тел ответов из готового HAR. Файл остаётся в браузере.</p>${input('har', 'Журнал HAR до 12 МиБ', '.har,.json')}${p6Row(button('demo', 'Пример') + button('summary', 'Скачать сводку'))}<div id="d-timing"></div>`)}</div>
<div id="d-qa" hidden>${p6Panel(`<h3>Проверка сборки</h3><p>Откройте готовые отчёты CI. Они обрабатываются в браузере.</p>${input('junit', 'Результат тестов JUnit XML', '.xml')}<div id="d-origin" class="dxNote" hidden></div><div id="d-tests"></div>${input('coverage', 'Покрытие строк coverage.py JSON', '.json')}<div id="d-cover"></div>${p6Row(button('qaSample', 'Пример') + button('qaSave', 'Скачать сводку'))}`)}</div>
<div class="row">${p6Link('DIAGNOSTICS_RU.md', 'Форматы и ограничения')}</div></div>`;
  const el = (k) => $('d-' + k);
  const error = (msg) => {
    el('msg').textContent = msg;
    el('msg').hidden = !msg;
  };
  const safe = (fn) => async (e) => {
    error('');
    try {
      await fn(e);
    } catch (err) {
      if (root.isConnected) error(err instanceof SyntaxError ? 'Проверьте формат JSON.' : err.message);
    }
  };
  const on = (id, fn) => (el(id).onclick = safe(fn));
  const save = (data, name) =>
    mvDownload(JSON.stringify(data, null, 2), 'Mango-' + name + '.json', 'application/json');
  const reads = new Map();
  const read = (id, fn, limit = 2 * 1024 ** 2) =>
    (el(id).onchange = safe(async (e) => {
      const f = e.target.files[0];
      e.target.value = '';
      if (!f) return;
      const version = (reads.get(id) || 0) + 1;
      reads.set(id, version);
      if (f.size > limit) throw Error('Слишком большой файл.');
      const text = new TextDecoder('utf-8', { fatal: true }).decode(await f.arrayBuffer());
      if (text.includes('\0')) throw Error('Нужен текст UTF-8.');
      if (root.isConnected && reads.get(id) === version) fn(text, f.name);
    }));
  let dirty = false,
    edited = false;
  function message(e) {
    if (e.source && e.source === el('desk')?.contentWindow && e.data?.mangoDesk === true)
      dirty = e.data.dirty === true;
  }
  window.addEventListener('message', message);
  const preview = el('preview'), level = el('level'), mediaStatus = el('media');
  const stopButton = el('stopMedia');
  let stream, audio, frame, timeout, attempt = 0;
  function stopMedia(reason = 'Проверка завершена.') {
    if (stopButton.disabled) return;
    attempt++;
    clearTimeout(timeout);
    cancelAnimationFrame(frame);
    stream?.getTracks().forEach((track) => track.stop());
    stream = null;
    preview.srcObject = null;
    preview.hidden = level.hidden = stopButton.disabled = true;
    level.value = 0;
    audio?.close().catch(() => {});
    audio = null;
    mediaStatus.textContent = reason;
  }
  function stopOnHide() {
    if (document.hidden) stopMedia();
  }
  async function checkMedia(video) {
    stopMedia();
    if (!navigator.mediaDevices?.getUserMedia) {
      mediaStatus.textContent = 'Откройте Mango в отдельном окне через HTTPS или localhost.';
      return;
    }
    const id = ++attempt;
    stopButton.disabled = false;
    mediaStatus.textContent = 'Ожидаю разрешения браузера…';
    timeout = setTimeout(() => stopMedia('Время проверки истекло.'), 30000);
    try {
      if (!video) audio = new AudioContext();
      const input = await navigator.mediaDevices.getUserMedia({video, audio: !video});
      if (id !== attempt) {
        input.getTracks().forEach((t) => t.stop());
        return;
      }
      stream = input;
      stream.getTracks()[0].onended = () => {
        if (id === attempt) stopMedia('Устройство отключено.');
      };
      if (video) {
        preview.srcObject = input;
        preview.hidden = false;
        await preview.play();
        if (id === attempt) mediaStatus.textContent = 'Камера включена. Проверьте изображение.';
      } else {
        await audio.resume();
        if (id !== attempt) return;
        const meter = audio.createAnalyser();
        audio.createMediaStreamSource(input).connect(meter);
        const samples = new Float32Array(meter.fftSize);
        level.hidden = false;
        mediaStatus.textContent = 'Скажите несколько слов. Следите за уровнем сигнала.';
        function measure() {
          if (id !== attempt) return;
          meter.getFloatTimeDomainData(samples);
          let peak = 0;
          for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
          level.value = peak;
          frame = requestAnimationFrame(measure);
        }
        measure();
      }
    } catch (e) {
      if (id !== attempt) return;
      stopMedia(e.name === 'NotAllowedError'
        ? 'Нет разрешения. Проверьте доступ в браузере или откройте Mango в отдельной вкладке.'
        : e.name === 'NotFoundError' ? 'Устройство не обнаружено.' : 'Не удалось включить устройство. Проверьте подключение и занятость.');
    }
  }
  stopButton.disabled = true;
  on('camera', () => checkMedia(true));
  on('microphone', () => checkMedia(false));
  on('stopMedia', () => stopMedia());
  const stopOnExit = () => stopMedia();
  window.addEventListener('pagehide', stopOnExit);
  document.addEventListener('visibilitychange', stopOnHide);
  let selectedPort;
  const serial = navigator.serial;
  const portStatus = el('port');
  const explainSerial = 'Откройте Mango в отдельной вкладке Chrome или Edge через HTTPS или localhost. Если Web Serial недоступен, используйте отчёт с компьютера.';
  if (!serial?.requestPort) {
    el('serial').disabled = true;
    portStatus.textContent = explainSerial;
  }
  function disconnected(e) {
    if (e.target === selectedPort) {
      selectedPort = null;
      portStatus.textContent = 'Устройство отключено. Подключите его и выберите порт ещё раз.';
    }
  }
  serial?.addEventListener('disconnect', disconnected);
  on('serial', async () => {
    const btn = el('serial');
    btn.disabled = true;
    selectedPort = null;
    portStatus.textContent = 'Ожидаю выбора порта…';
    try {
      const port = await serial.requestPort();
      if (!root.isConnected) return;
      selectedPort = port;
      portStatus.textContent = port.connected === false
        ? 'Порт выбран, устройство сейчас отключено.'
        : 'Браузер разрешил доступ к выбранному порту. Обмен данными не запускался.';
    } catch (e) {
      portStatus.textContent = e.name === 'NotFoundError' ? 'Порт не выбран.' : explainSerial;
    } finally {
      btn.disabled = false;
    }
  });
  p6Cleanup = () => {
    stopMedia();
    window.removeEventListener('pagehide', stopOnExit);
    document.removeEventListener('visibilitychange', stopOnHide);
    window.removeEventListener('message', message);
    serial?.removeEventListener('disconnect', disconnected);
  };
  p6Dirty = () => dirty || edited;
  const buttons = root.querySelectorAll('[data-dtab]');
  for (const b of buttons)
    b.onclick = () => {
      const k = b.dataset.dtab;
      if (k !== 'device') stopMedia();
      error('');
      for (const t of buttons) t.setAttribute('aria-pressed', String(t === b));
      for (const key in tabs) el(key).hidden = k !== key;
      if (k === 'paper' && !el('desk'))
        el('frame').innerHTML =
          '<iframe id="d-desk" title="Изолированный редактор" sandbox="allow-scripts allow-downloads" src="desk6.html"></iframe>';
    };
  buttons[0].click();
  let report,
    conf,
    generation = 0;
  function match() {
    if (!report || !conf) return;
    const v = (s) => (/^\d{1,4}\.\d{1,4}\.\d{1,5}$/.test(s) ? s.split('.').map(Number) : null);
    const rows = conf.map((f) => {
      const x = v(f.version),
        available = report.runtimes.filter((r) => r.name === f.name);
      const ok =
        x &&
        available.some((r) => {
          const y = v(r.version);
          return y && x[0] === y[0] && x[1] === y[1] && y[2] >= x[2];
        });
      return [f.name, f.version, ok ? 'Есть подходящая версия' : 'Совпадение не подтверждено'];
    });
    el('match').innerHTML = p6Table([['Компонент', 'Требуется', 'Результат'], ...rows]);
  }
  read('dot', (s) => {
    el('match').replaceChildren();
    conf = null;
    const r = JSON.parse(s)?.runtimeOptions;
    if (r?.includedFrameworks) {
      el('match').textContent = 'Среда поставляется с приложением. Проверьте платформу сборки.';
      return;
    }
    const rows = r?.frameworks || [r?.framework];
    if (
      !Array.isArray(rows) ||
      !rows.length ||
      rows.length > 32 ||
      rows.some((x) => typeof x?.name !== 'string' || typeof x?.version !== 'string')
    )
      throw Error('Ожидается runtimeOptions.framework или frameworks.');
    conf = rows;
    match();
  });
  read('proj', (s) => {
    const target = el('aot');
    target.replaceChildren();
    if (/<!DOCTYPE|<!ENTITY/i.test(s)) throw Error('Нужен XML проекта без DTD.');
    const doc = new DOMParser().parseFromString(s, 'application/xml');
    if (doc.documentElement.localName !== 'Project' || doc.querySelector('parsererror'))
      throw Error('Не удалось прочитать XML проекта MSBuild.');
    const props = [
      'TargetFramework',
      'TargetFrameworks',
      'RuntimeIdentifier',
      'RuntimeIdentifiers',
      'PublishAot',
      'IsAotCompatible',
      'SelfContained',
      'PublishTrimmed',
      'PublishSingleFile',
      'PublishReadyToRun',
      'InvariantGlobalization',
    ];
    const rows = [],
      values = [];
    for (const group of doc.documentElement.children) {
      if (group.localName !== 'PropertyGroup') continue;
      for (const field of group.children) {
        const key = props.find((p) => p.toLowerCase() === field.localName.toLowerCase());
        if (!key) continue;
        const val = field.textContent.trim().slice(0, 160),
          condition = [group.getAttribute('Condition'), field.getAttribute('Condition')]
            .filter(Boolean)
            .join(' · ')
            .slice(0, 160);
        if (key === 'PublishAot') values.push(condition ? 'conditional' : val.toLowerCase());
        rows.push([key, val, condition || '—']);
        if (rows.length > 150) throw Error('Слишком много свойств для предпросмотра.');
      }
    }
    const mode = !values.length
      ? 'PublishAot не указан.'
      : values.length > 1 || !['true', 'false'].includes(values[0])
        ? 'Проверьте условия PublishAot в выбранной конфигурации.'
        : values[0] === 'true'
          ? 'Запрошена публикация Native AOT.'
          : 'PublishAot отключён в этом файле.';
    target.innerHTML =
      '<div class="dxNote">' +
      mode +
      ' Итоговые параметры могут измениться при публикации.</div>' +
      (rows.length ? p6Table([['Свойство', 'Значение', 'Условие'], ...rows]) : '') +
      '<p>Native AOT создаёт приложение под конкретную ОС и архитектуру. Заранее проверьте совместимость библиотек и динамической загрузки кода.</p>';
  });
  function hardware(h) {
    if (!h) return '';
    const n = (v) => Number.isSafeInteger(v) && v >= 0 ? v : 'Нет данных';
    const rows = [
      ['Устройства компьютера', 'Результат'],
      ['Последовательные порты', n(h.serial_ports)],
      ['Локальный ADB', h.adb === 'ok' ? 'Доступен' : h.adb === 'missing' ? 'Не установлен' : 'Нет ответа'],
    ];
    if (h.adb === 'ok') {
      const a = h.android || {};
      rows.push(
        ['Android по USB, доступ разрешён', n(a.usb)],
        ['Подключены, тип связи неизвестен', n(a.unconfirmed)],
        ['Эмуляторы', n(a.emulator)],
        ['Нужно разрешение на Android', n(a.unauthorized)],
        ['Нет связи', n(a.offline)],
        ['Другой статус', n(a.other)],
      );
    }
    return p6Table(rows);
  }
  function device(r, local) {
    if (
      r?.schema !== 'mango-device/1' ||
      !r.tools ||
      !r.probes ||
      ![r.runtimes, r.gpus].every(
        (a) => Array.isArray(a) && a.length < 500 && a.every((x) => x && typeof x === 'object'),
      )
    )
      throw Error('Нужен отчёт mango_doctor.py.');
    const m = local ? null : r.mango;
    const status = (v) => (v === true ? 'Да' : v === false ? 'Нет' : 'Нет данных');
    const metrics = [
      ['Система', r.os + ' · ' + r.arch],
      ['Python', r.python],
      ['GPU NVIDIA', r.gpus.length || 'Нет данных'],
    ];
    if (m) metrics.push(['Память Mango', bytes(m.rss)]);
    el('title').textContent = local ? 'Ваш компьютер' : 'Сервер Mango';
    el('system').innerHTML =
      stats(metrics) +
      (local ? hardware(r.hardware) : '') +
      (r.gpus.length
        ? p6Table([
            ['NVIDIA', 'Драйвер', 'Память, МиБ', 'Загрузка'],
            ...r.gpus.map((g) => [
              g.name,
              g.driver,
              (g.used ?? '—') + ' / ' + (g.total ?? '—'),
              g.util == null ? '—' : g.util + ' %',
            ]),
          ])
        : '<p>nvidia-smi не вернул данные. Наличие видеокарты определить не удалось.</p>') +
      (m
        ? `<div class="dxNote"><b>${esc(m.model)} · ${esc(m.engine)}</b><br>${m.engine === 'Ollama' ? 'Ускорением управляет Ollama.' : m.loaded ? (m.gpu_layers ? 'Запрошено слоёв GPU — ' + (m.gpu_layers === -1 ? 'все' : m.gpu_layers) : 'Загружено на CPU') : 'Модель пока не загружена.'} Потоков Mango — ${m.threads}. Время CPU — ${m.cpu_seconds} с.</div>`
        : '') +
      p6Table([
        ['Компонент', 'Доступность'],
        ['llama.cpp · перенос слоёв на GPU', status(r.probes.offload)],
        ['PyTorch · CUDA', status(r.probes.cuda)],
        ...['llama-cpp-python', 'torch', 'nvcc', 'rustc', 'cargo'].map((k) => [
          k,
          r.tools[k] || 'Нет данных',
        ]),
        ['llama-cli', status(r.tools['llama-cli'])],
        ['.NET', r.runtimes.map((x) => x.name + ' ' + x.version).join(' · ') || 'Нет данных'],
      ]);
    report = r;
    el('json').disabled = false;
    match();
  }
  read('local', (s) => {
    device(JSON.parse(s), true);
    generation++;
  });
  el('json').disabled = true;
  on('json', () => save(report, 'device'));
  on('refresh', async () => {
    const seq = ++generation;
    el('refresh').disabled = true;
    try {
      const r = await api('plugins/diagnostics/system');
      if (root.isConnected && seq === generation) device(r, false);
    } finally {
      if (root.isConnected) el('refresh').disabled = false;
    }
  });
  el('refresh').click();
  let timing;
  function speed(data) {
    const rows = data?.log?.entries;
    if (!Array.isArray(rows) || rows.length > 100000) throw Error('Проверьте log.entries в журнале HAR.');
    const times = rows
      .map((x) => x?.time)
      .filter((n) => Number.isFinite(n) && n >= 0 && n < 1e10)
      .sort((a, b) => a - b);
    if (!times.length) throw Error('В файле нет замеров времени.');
    const perc = (p) => Math.round(times[Math.ceil(times.length * p) - 1]);
    const count = rows.filter((x) => x?.response?.status >= 400 && x.response.status < 600).length;
    const size = rows.reduce(
      (a, x) =>
        a +
        (Number.isSafeInteger(x?.response?.bodySize) && x.response.bodySize > 0 ? x.response.bodySize : 0),
      0,
    );
    const bins = [0, 100, 300, 1000, 3000].map((n, i, a) => [
      n,
      times.filter((x) => x >= n && x < (a[i + 1] ?? Infinity)).length,
    ]);
    timing = {
      requests: rows.length,
      measurements: times.length,
      errors: count,
      bodyBytes: size,
      medianMs: perc(0.5),
      p95Ms: perc(0.95),
      binsMs: bins,
    };
    el('timing').innerHTML =
      stats([
        ['Запросы', rows.length],
        ['Медиана', perc(0.5) + ' мс'],
        ['95-й процентиль', perc(0.95) + ' мс'],
        ['HTTP 4xx и 5xx', count],
      ]) +
      bins
        .map(
          ([n, k], i) =>
            `<div class="dxBar"><span>${n}${bins[i + 1] ? '–' + bins[i + 1][0] : '+'} мс</span><progress max="${times.length}" value="${k}"></progress><b>${k}</b></div>`,
        )
        .join('') +
      `<small>Известные размеры тел ответов — ${bytes(size)}. Замеров — ${times.length}.</small>`;
    el('summary').disabled = false;
  }
  el('summary').disabled = true;
  read(
    'har',
    (s) => {
      el('summary').disabled = true;
      el('timing').replaceChildren();
      speed(JSON.parse(s));
    },
    12 * 1024 ** 2,
  );
  on('demo', () =>
    speed({
      log: {
        entries: [90, 80, 100, 410, 1200, 450, 600, 50, 32, 110].map((time, i) => ({
          time,
          response: { status: i ? 200 : 503 },
        })),
      },
    }),
  );
  on('summary', () => save(timing, 'timings'));
  let qa = {},
    demo = false,
    origins = {};
  function showOrigin() {
    el('origin').hidden = false;
    el('origin').textContent = demo
      ? 'Пример · демонстрационные данные'
      : 'Ваши файлы · ' + Object.values(origins).join(' · ');
  }
  function resetQa(sample) {
    qa = {};
    origins = {};
    demo = sample;
    el('tests').textContent = 'Нет данных о тестах';
    el('cover').textContent = 'Нет данных о покрытии';
    showOrigin();
  }
  function tests(xml) {
    if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw Error('Нужен JUnit без DTD.');
    const doc = new DOMParser().parseFromString(xml, 'application/xml'),
      all = [...doc.querySelectorAll('testcase')];
    if (doc.querySelector('parsererror') || !all.length || all.length > 10000)
      throw Error('Ожидается JUnit с 1–10 000 тестов.');
    const fails = all.filter((x) => x.querySelector('failure,error')),
      skips = all.filter((x) => x.querySelector('skipped') && !x.querySelector('failure,error')).length;
    qa.tests = {
      total: all.length,
      skips,
      failures: fails.length,
      passed: all.length - skips - fails.length,
    };
    el('tests').innerHTML =
      stats([
        ['Пройдено', qa.tests.passed],
        ['Ошибки', fails.length],
        ['Пропуски', skips],
      ]) +
      (fails.length
        ? p6Table([
            ['Тест', 'Тип'],
            ...fails
              .slice(0, 50)
              .map((x) => [
                x.getAttribute('name'),
                x.querySelector('failure,error').getAttribute('type') || 'Сбой',
              ]),
          ])
        : '');
  }
  function coverage(data) {
    const { num_statements: n, covered_lines: c } = data?.totals ?? {};
    if (![n, c].every(Number.isSafeInteger) || n <= 0 || c < 0 || c > n)
      throw Error('Ожидается отчёт coverage.py с totals.');
    qa.coverage = { total: n, covered: c, missing: n - c };
    el('cover').innerHTML = stats([
      ['Покрытие', ((c * 100) / n).toFixed(1) + ' %'],
      ['Без покрытия', n - c],
    ]);
  }
  read('junit', (s, name) => {
    if (demo || qa.tests) resetQa(false);
    if (!qa.coverage) el('cover').textContent = 'Нет данных о покрытии';
    delete qa.tests;
    el('tests').replaceChildren();
    delete origins.tests;
    showOrigin();
    tests(s);
    origins.tests = name;
    showOrigin();
  });
  read('coverage', (s, name) => {
    if (demo) resetQa(false);
    delete qa.coverage;
    el('cover').replaceChildren();
    delete origins.coverage;
    showOrigin();
    coverage(JSON.parse(s));
    origins.coverage = name;
    showOrigin();
  });
  on('qaSample', () => {
    if (!demo && Object.keys(qa).length && !confirm('Заменить загруженные отчёты демонстрационными?')) return;
    reads.delete('junit');
    reads.delete('coverage');
    resetQa(true);
    tests(
      '<testsuite><testcase name="load"/><testcase name="export"><failure type="AssertionError"/></testcase></testsuite>',
    );
    coverage({ totals: { covered_lines: 78, num_statements: 100 } });
  });
  on('qaSave', () => {
    if (!Object.keys(qa).length) throw Error('Сначала добавьте отчёт.');
    save({ ...qa, demo, origins }, 'qa');
  });

  const src = el('src'),
    map = el('map');
  const draft = recovery7(el('python'), 'python', (s) => change(s));
  let rev = 0;
  function change(text, custom = true) {
    rev++;
    edited = custom && !!text;
    if (edited) draft.update(text, 'Python');
    else draft.clear();
    map.replaceChildren();
    if (src.value !== text) src.value = text;
  }
  src.oninput = () => change(src.value);
  read(
    'py',
    (s) => {
      if (s.length > 48000) throw Error('Выберите меньший фрагмент.');
      if (!edited || confirm('Заменить текущий исходник содержимым файла?')) change(s);
    },
    200000,
  );
  on(
    'sample',
    () =>
      (!edited || confirm('Заменить введённый код примером?')) &&
      change(
        'def label(ms):\n    if ms < 100:\n        return "быстро"\n    else:\n        return "медленно"\n\ndef report(times):\n    for ms in times:\n        print(label(ms))\n\nreport([60, 140])',
        false,
      ),
  );
  on('clear', () => (!edited || confirm('Очистить редактор кода?')) && change('', false));
  on('build', async () => {
    const code = src.value,
      seq = ++rev;
    if (!code.trim()) throw Error('Добавьте исходный код или выберите пример.');
    map.textContent = 'Строю схему…';
    let result;
    try {
      result = await api('plugins/diagnostics/source', { source: code });
    } catch (e) {
      if (seq === rev) map.replaceChildren();
      throw e;
    }
    if (!root.isConnected || seq !== rev) return;
    const lines = code.split('\n'),
      all = result.scopes;
    const goto = (line, title) =>
      `<button data-line="${line}" class="small"><b>${line}</b> ${esc(title)}</button>`;
    map.innerHTML = `<label>Область<select id="d-fn">${all.map((x) => `<option value="${x.id}">${esc(x.name)} · ${x.line}</option>`).join('')}</select></label><div class="row">${button('prev', 'Назад')}${button('next', 'Далее')}<span id="d-step"></span></div><div id="d-flow"></div><small>Статическая схема по строкам. Связи предполагаются по имени. Реальный порядок исполнения зависит от данных.</small>`;
    const sel = el('fn'),
      flow = el('flow');
    let steps, index;
    function jump(n) {
      const start = n === 1 ? 0 : lines.slice(0, n - 1).join('\n').length + 1;
      src.focus({ preventScroll: true });
      src.setSelectionRange(start, start + (lines[n - 1]?.length || 0));
      src.scrollTop = Math.max(0, n - 3) * (parseFloat(getComputedStyle(src).lineHeight) || 20);
      index = steps.indexOf(n);
      el('step').textContent = 'Строка ' + n;
      el('prev').disabled = index <= 0;
      el('next').disabled = index === -1 || index >= steps.length - 1;
      flow
        .querySelectorAll('[data-line]')
        .forEach((b) => b.classList.toggle('dxSelected', +b.dataset.line === n));
    }
    function block(list) {
      return list
        .map(
          (
            t,
          ) => `<div class="dxNode">${goto(t.line, t.label + ' · ' + (lines[t.line - 1] || '').trim().slice(0, 78))}${t.target ? `<button class="small" data-scope="${t.target}">Открыть ↗</button>` : ''}
${t.yes ? `<div class="dxBranch"><div><small>${t.loop ? 'Итерация ↻' : 'Да'}</small>${block(t.yes)}</div><div><small>${t.loop ? 'Завершение' : 'Нет'}</small>${block(t.no) || ' ↓'}</div></div>` : ''}${t.body ? block(t.body) : ''}</div>`,
        )
        .join('');
    }
    function draw() {
      const f = all[+sel.value],
        name = f.name.split('.').pop(),
        calls = f.calls.map((c) => goto(c.line, c.name + '()')).join('');
      const refs = f.id
        ? all
            .flatMap((x) =>
              x.calls.filter((c) => c.name.replace(/^\./, '') === name).map((c) => goto(c.line, x.name)),
            )
            .join('')
        : '';
      flow.innerHTML = `<div class="dxTree">${block(f.flow) || 'Нет шагов'}</div><h4>Вызовы</h4>${p6Row(calls || 'Нет')}<h4>Кто вызывает</h4>${p6Row(refs || 'Нет')}`;
      steps = [
        ...new Set([f.line, ...[...flow.querySelectorAll('[data-line]')].map((b) => +b.dataset.line)]),
      ].sort((a, b) => a - b);
      jump(f.line);
    }
    sel.onchange = draw;
    sel.value = all.length > 1 ? '1' : '0';
    draw();
    flow.onclick = (e) => {
      const b = e.target.closest('button');
      if (b?.dataset.line) jump(+b.dataset.line);
      if (b?.dataset.scope) {
        sel.value = b.dataset.scope;
        draw();
      }
    };
    on('prev', () => jump(steps[index - 1]));
    on('next', () => jump(steps[index + 1]));
  });
}
