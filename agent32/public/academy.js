'use strict';
const academy = (() => {
  modes.academy = ['Академия', 'Академия'];
  Object.assign(paths, {
    academy: 'M2 9l10-5 10 5-10 5zM6 11v6q6 5 12 0v-6M22 9v7',
    acPlay: 'M6 4l13 8-13 8z',
    acStats: 'M4 20v-7m8 7V4m8 16V9',
    acClock: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2',
  });
  const { make, seed, topics, list, languages } = academyBank;
  const key = 'mango.academy.v1';
  const $a = (k) => $('ac-' + k);
  const option = (key, name, value) =>
    '<option value="' + esc(key) + '" ' + (key === value ? 'selected' : '') + '>' + esc(name) + '</option>';
  const button = (key, name, glyph = '', cls = '') =>
    '<button type="button" id="ac-' +
    key +
    '" class="' +
    cls +
    '">' +
    (glyph ? icon(glyph) : '') +
    esc(name) +
    '</button>';
  const fresh = (lang, kind) => ({ lang, kind, id: seed() });
  const valid = (d) =>
    d && Object.hasOwn(languages, d.lang) && list(d.lang).includes(d.kind) && Number.isInteger(d.id);
  const initial = () => ({ practice: fresh('py', 'median'), history: [], drafts: {} });
  let cache,
    dispose = () => {},
    memory;
  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(key));
      if (
        valid(s?.practice) &&
        Array.isArray(s.history) &&
        s.drafts &&
        (!s.exam ||
          (s.exam.tasks?.length === 3 &&
            s.exam.tasks.every(valid) &&
            s.exam.tasks[s.exam.pos] &&
            Number.isFinite(s.exam.end)))
      )
        return s;
    } catch {}
    return memory || initial();
  }
  let warn = false;
  function persist(s) {
    memory = s;
    try {
      localStorage.setItem(key, JSON.stringify(s));
      control102.changed();
    } catch {
      if (!warn) notify('Хранилище недоступно. Прогресс сохранится только до перезагрузки.');
      warn = true;
    }
  }
  function mount() {
    dispose();
    const s = load();
    const synced=control102.progress();
    if (synced.length) s.history=control102.combine(s.history,synced);
    let view = s.exam ? 'exam' : 'practice',
      current,
      editor,
      worker,
      alarm,
      loader,
      revision = 0,
      request,
      running = false;
    let active = true;
    const box = document.createElement('section');
    box.id = 'academy';
    main.replaceChildren(box);
    const alive = (n) => active && n === revision && box.isConnected;
    const d = () => (s.exam ? s.exam.tasks[s.exam.pos] : s.practice);
    const selected = (lang) =>
      Object.entries(languages)
        .map(([k, v]) => option(k, v, lang))
        .join('');
    const dec = (n) => String(n).padStart(2, '0');
    function stop() {
      worker?.terminate();
      worker = null;
      loader?.abort();
      loader = null;
      clearTimeout(alarm);
      running = false;
    }
    function clear() {
      revision++;
      editor?.destroy();
      editor = null;
      stop();
      if (request) request.abort();
      request = null;
    }
    function tick() {
      if (!s.exam) return;
      const sec = Math.max(0, Math.ceil((s.exam.end - Date.now()) / 1000));
      if (!sec) return finish(true);
      if ($a('clock')) $a('clock').textContent = dec(Math.floor(sec / 60)) + ':' + dec(sec % 60);
    }
    const clock = setInterval(tick, 500);
    const update = (e) => {
      if (e.key !== key || !active) return;
      const latest = load();
      if (latest.exam || s.exam) {
        Object.assign(s, { exam: null }, latest);
        view = s.exam ? 'exam' : 'progress';
        render();
      } else s.history = latest.history;
    };
    window.addEventListener('storage', update);
    document.addEventListener('visibilitychange', tick);
    dispose = () => {
      active = false;
      clear();
      clearInterval(clock);
      window.removeEventListener('storage', update);
      document.removeEventListener('visibilitychange', tick);
    };
    function switchPractice(lang, kind, renew = false) {
      const prior = s.practice;
      s.drafts[prior.lang + prior.kind] = prior;
      const old = s.drafts[lang + kind];
      s.practice = renew || !valid(old) ? fresh(lang, kind) : old;
      view = 'practice';
      persist(s);
      render();
    }
    function render() {
      clear();
      const exam = s.exam;
      const tabs = [
        ['practice', 'Практика', 'layout'],
        ['exam', 'Экзамен', 'acClock'],
        ['progress', 'Прогресс', 'acStats'],
      ];
      box.innerHTML =
        '<div class="ac-heading"><h1><span>' +
        icon('academy') +
        '</span>Mango Academy</h1>' +
        (!exam ? '<a href="/agent/academy365.html" target="_blank" rel="noopener">Карточки</a>' : '') +
        (exam
          ? '<div class="ac-time">' +
            icon('acClock') +
            '<b id="ac-clock"></b>' +
            button('finish', 'Завершить', '', 'small') +
            '</div>'
          : '<div class="ac-tabs">' +
            tabs.map(([k, t, i]) => button(k, t, i, k === view ? 'on' : '')).join('') +
            '</div>') +
        '</div><div id="ac-body"></div>';
      const body = $a('body');
      if (!exam) {
        for (const [tab] of tabs) {
          $a(tab).setAttribute('aria-pressed', String(view === tab));
          $a(tab).onclick = () => {
            view = tab;
            render();
          };
        }
        if (view === 'progress') return progress(body);
        if (view === 'exam') return setup(body);
      } else {
        $a('finish').onclick = () => {
          if (confirm('Завершить экзамен? В зачёт идут проверенные решения.')) finish(false);
        };
        if (exam.end <= Date.now()) return finish(true);
        tick();
      }
      const item = d(),
        { lang, kind, id } = item;
      current = make(lang, kind, id);
      const { schema, starter, tests, prompt, hint } = current;
      const [title, tag, level] = topics[kind];
      const native = !['py','js','sql'].includes(lang);
      const cold = native ? languages[lang] + ' · сервер Mango' : lang === 'py' ? 'Python 3.11' : lang === 'js' ? 'JavaScript · QuickJS' : 'SQLite';
      const example = (t) =>
        '<div class="ac-example"><div><small>' +
        (schema ? 'id | shop | amount' : 'Аргументы') +
        '</small><pre>' +
        esc(t.input) +
        '</pre></div><div><small>Результат</small><pre>' +
        esc(t.expected || 'Нет строк') +
        '</pre></div></div>';
      const options = list(lang)
        .map((k) => option(k, topics[k][0], kind))
        .join('');
      const controls = exam
        ? '<div class="ac-row"><b>' +
          languages[lang] +
          '</b>' +
          exam.tasks
            .map((t, i) =>
              button(
                'task' + i,
                'Задача ' + (i + 1),
                t.passed ? 'tick' : '',
                i === exam.pos ? 'primary' : '',
              ),
            )
            .join('') +
          '<span class="grow"></span><small>Без подсказок · зачёт после проверки</small></div>'
        : '<div class="ac-row"><select id="ac-lang" aria-label="Язык">' +
          selected(lang) +
          '</select><select id="ac-topic" aria-label="Задача">' +
          options +
          '</select>' +
          button('new', 'Новый вариант', 'repeat', 'ghost') +
          '<span class="grow"></span><span class="ac-save" id="ac-save"></span></div>';
      body.innerHTML =
        controls +
        '<div class="ac-grid"><section class="ac-question"><div class="ac-meta"><span>' +
        level +
        '</span>' +
        tag +
        '</div>' +
        '<h2>' +
        title +
        '</h2><p>' +
        esc(prompt) +
        '</p>' +
        (schema
          ? '<code>' + schema + '</code>'
          : '<p>Напишите функцию <code>solve</code>. Верните ответ через <code>return</code>, без вывода на экран.</p>') +
        '<h3>Примеры</h3>' +
        example(tests[0]) +
        example(tests[1]) +
        (exam ? '' : '<details><summary>Подсказка</summary><p>' + esc(hint) + '</p></details>') +
        '</section><div class="ac-work"><section class="ac-editor"><div class="ac-filename">' +
        icon('layout') +
        'solution.' +
        lang +
        '<span class="grow"></span>' +
        button('reset', 'Сбросить', 'repeat', 'ghost small') +
        button('export', '', 'save', 'icon') +
        '</div>' +
        '<div id="ac-code">Загрузка редактора…</div><footer>' +
        cold +
        '<span class="grow"></span><span id="ac-size"></span></footer></section>' +
        '<div class="ac-controls">' +
        button('run', 'Проверить', 'acPlay', 'primary') +
        button('halt', 'Остановить', 'close') +
        (exam ? '' : button('complete', 'Дополнить', 'ai') + button('explain', 'Разобрать', 'brain')) +
        '</div>' +
        '<div class="ac-feedback" id="ac-feedback" aria-live="polite" hidden></div>' +
        '<div class="ac-results" id="ac-results" role="status"></div>' +
        '<p class="ac-privacy">' +
        (native ? 'При проверке функция solve отправляется в изолированную среду сервера Mango. ' : 'Код выполняется в браузере. ') +
        (exam
          ? 'Экзамен учебный. Время продолжает идти, даже если закрыть вкладку.'
          : '«Дополнить» и «Разобрать» передают условие и код в ИИ-центр, где сохраняется запрос. Не вводите секреты.') +
        '</p></div></div>';
      $a('export').title = 'Скачать код';
      $a('export').setAttribute('aria-label', 'Скачать код');
      if (exam)
        exam.tasks.forEach((t, i) => {
          $a('task' + i).onclick = () => {
            exam.pos = i;
            persist(s);
            render();
          };
        });
      else {
        $a('lang').onchange = (e) => switchPractice(e.target.value, list(e.target.value)[0]);
        $a('topic').onchange = (e) => switchPractice(lang, e.target.value);
        $a('new').onclick = () => {
          if (
            !item.code ||
            item.code === starter ||
            confirm('Заменить черновик новым вариантом? Прогресс сохранится.')
          )
            switchPractice(lang, kind, true);
        };
        $a('complete').onclick = () => ask(true);
        $a('explain').onclick = () => ask(false);
        $a('complete').title = 'Предложить код · Ctrl + пробел';
      }
      $a('run').title = 'Проверить решение · Ctrl + Enter';
      $a('run').onclick = () => run();
      $a('halt').onclick = () => {
        stop();
        buttons();
        ($a('verdict') && $a('apply').hidden ? $a('verdict') : $a('results')).textContent =
          'Проверка остановлена.';
      };
      $a('reset').onclick = () => {
        if (!item.code || confirm('Вернуть начальный код?')) {
          delete item.code;
          delete item.last;
          delete item.passed;
          persist(s);
          render();
        }
      };
      $a('export').onclick = () => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([item.code ?? starter], { type: 'text/plain' }));
        a.download = kind + '.' + lang;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 10000);
      };
      const n = revision;
      const saved = () => {
        $a('size').textContent = (item.code ?? starter).length + ' / 16 000';
        if (!exam)
          $a('save').textContent = warn
            ? 'Только в этой вкладке'
            : item.code !== undefined
              ? 'Черновик в этом браузере'
              : '';
      };
      const changed = (code) => {
        if (!alive(n)) return;
        item.code = code;
        delete item.passed;
        delete item.last;
        stop();
        if (request) {
          request.abort();
          request = null;
        }
        $a('feedback').hidden = true;
        persist(s);
        saved();
        results();
        buttons();
      };
      saved();
      results();
      buttons();
      import('./academy-editor.js')
        .then((module) => {
          if (!alive(n)) return;
          const parent = $a('code');
          parent.replaceChildren();
          editor = module.editor(
            parent,
            lang,
            item.code ?? starter,
            changed,
            run,
            exam ? null : () => ask(true),
          );
          buttons();
        })
        .catch(() => {
          if (!alive(n)) return;
          $a('code').innerHTML =
            '<textarea maxlength="16000" aria-label="Редактор решения" spellcheck="false"></textarea>';
          const area = $a('code').firstChild;
          area.value = item.code ?? starter;
          area.oninput = () => changed(area.value);
          editor = {
            destroy() {},
            selection: () => ({ from: area.selectionStart, to: area.selectionEnd }),
            replace: (a, b, v) => {
              area.setRangeText(v, a, b);
              changed(area.value);
            },
          };
          buttons();
        });
    }
    function buttons() {
      $a('run').disabled = !editor || running || !!request;
      $a('halt').hidden = !running;
      if (!s.exam)
        for (const id of ['complete', 'explain']) $a(id).disabled = !editor || !!request || running;
    }
    function results() {
      const last = d().last,
        el = $a('results');
      if (!last) {
        el.innerHTML =
          '<strong>' +
          icon('acPlay') +
          ' Проверка решения</strong><p>Запустите ' +
          current.tests.length +
          ' тестов. Здесь появятся результаты, время и память.</p>';
        return;
      }
      const failed = last.first;
      el.innerHTML =
        '<div class="ac-row"><b class="' +
        (last.ok ? 'ac-ok' : 'ac-err') +
        '">' +
        (last.ok ? 'Все тесты пройдены' : last.passed + ' из ' + current.tests.length + ' пройдено') +
        '</b>' +
        '<span class="grow"></span><small title="С учётом запуска среды и компиляции. Для сервера показана оценка пика RSS, для браузера — линейная память WASM.">' +
        last.ms +
        ' мс · ' +
        (['py','js','sql'].includes(current.lang) ? last.mb+' МБ WASM' : Number(last.mb) ? last.mb+' МБ RSS' : 'RSS без замера') + '</small></div>' +
        '<div class="ac-dots">' +
        current.tests
          .map((t, i) => '<span class="' + (last.status[i] || '') + '">' + (i + 1) + '</span>')
          .join('') +
        '</div>';
      if (failed) {
        const t = current.tests[failed.index];
        el.innerHTML +=
          '<b>Тест ' +
          (failed.index + 1) +
          '</b><pre>' +
          esc(
            failed.error ||
              'Вход · ' +
                t.input +
                '\nОжидалось · ' +
                (t.expected || 'нет строк') +
                '\nПолучено · ' +
                (failed.got || 'нет вывода'),
          ) +
          '</pre>';
        if (!s.exam) el.innerHTML += '<p>' + esc(reason(failed)) + '</p>';
      }
    }
    function reason(failure) {
      const msg = failure.error || '';
      if (/IndentationError/.test(msg)) return 'Проверьте отступы внутри функции и циклов.';
      if (/SyntaxError|syntax error/i.test(msg))
        return 'Проверьте синтаксис рядом с указанным местом, парность скобок и кавычек.';
      if (/not defined|NameError|no such/.test(msg))
        return 'Имя не найдено. Проверьте его написание и область видимости.';
      if (/TypeError/.test(msg)) return 'Проверьте типы данных в операции на указанной строке.';
      if (['None', 'undefined'].includes(failure.got))
        return 'Функция не вернула значение. Проверьте return во всех ветках.';
      return current.hint;
    }
    async function run(candidate) {
      if (running || !editor || (request && !candidate)) return;
      if (s.exam && Date.now() >= s.exam.end) return finish(true);
      const item = d(),
        n = revision,
        el = $a(candidate ? 'verdict' : 'results'),
        { lang, tests, starter } = current;
      const source = candidate?.source ?? item.code ?? starter;
      if (!source.trim()) return notify('Введите решение.');
      const native = !['py','js','sql'].includes(lang);
      const w = (worker = native ? {terminate(){}} : new Worker('academy-worker.js'));
      loader = new AbortController();
      running = true;
      buttons();
      const ok = () => alive(n) && w === worker;
      const fail = (message) => {
        if (ok()) {
          stop();
          buttons();
          el.textContent = message;
        }
      };
      const timeout = (ms, message) => {
        clearTimeout(alarm);
        alarm = setTimeout(() => fail(message), ms);
      };
      timeout(45000, 'Среда не загрузилась вовремя. Проверьте подключение и повторите.');
      w.onerror = () => fail('Среда недоступна. Обновите страницу и попробуйте ещё раз.');
      const rows = [];
      w.onmessage = ({ data }) => {
        if (!ok()) return;
        if (s.exam && Date.now() >= s.exam.end) return finish(true);
        if (data.error) return fail(data.error);
        if (data.ready || data.result) {
          if (data.result) rows.push(data.result);
          el.textContent = 'Проверено ' + rows.length + ' из ' + tests.length + '…';
          timeout(3500, 'Превышено время теста (3,5 с). Проверьте условие выхода из цикла.');
        }
        if (!data.done) return;
        stop();
        buttons();
        const passed = rows.filter((r) => r.ok).length,
          index = rows.findIndex((r) => !r.ok);
        const first =
          index < 0
            ? null
            : { index, got: rows[index].got.slice(0, 700), error: rows[index].error.slice(-1200) };
        if (candidate) {
          el.className = first ? 'ac-err' : 'ac-ok';
          el.textContent = first
            ? 'Предложение не прошло тест ' +
              (index + 1) +
              '. ' +
              (first.error || 'Ожидалось «' + tests[index].expected + '», получено «' + first.got + '».') +
              ' Ваш код сохранён.'
            : 'Предложение прошло все ' + tests.length + ' тестов.';
          if (!first && passed === tests.length) $a('apply').hidden = false;
          return;
        }
        item.passed = passed === tests.length;
        item.last = {
          ok: item.passed,
          passed,
          first,
          status: rows.map((r) => (r.ok ? 'yes' : 'no')),
          ms: Math.round(rows.reduce((v, r) => v + r.ms, 0)),
          mb: (Math.max(...rows.map((r) => r.memory)) / 1048576).toFixed(1),
        };
        if (!s.exam) record([{ ...summary(item), time: Date.now() }]);
        persist(s);
        results();
      };
      try {
        if (native) {
          cache = null;
          el.textContent = 'Проверяю функцию на сервере Mango…';
          const response = await fetch('api/academy/run', {
            method:'POST', signal:loader.signal, headers:{'X-Mango':'1','Content-Type':'application/json'},
            body:JSON.stringify({lang,source, cases:tests.map(t=>t.values), triple:item.kind==='median'})
          });
          const answer = await response.json();
          if (!ok()) return;
          if (!response.ok) return fail(typeof answer.detail==='string'?answer.detail:'Не удалось проверить функцию.');
          if (answer.values?.length!==tests.length) return fail('Неполный результат проверки.');
          tests.forEach((t,i)=>{
            const got=answer.values[i].trim();
            rows.push({ok:got===t.expected, got,error:'',ms:i?0:answer.ms,memory:answer.memory});
          });
          return w.onmessage({data:{done:true}});
        }
        if (cache?.lang !== lang) {
          el.textContent = 'Загружаю ' + languages[lang] + ' для браузера…';
          const [packed, lib] = await Promise.all(
            (lang === 'py' ? ['py', 'lib'] : [lang]).map(async (f) => {
              const r = await fetch('academy-' + f + '.bin', { signal: loader.signal });
              if (!r.ok || !r.headers.get('content-type')?.startsWith('application/octet-stream'))
                throw Error();
              return r.arrayBuffer();
            }),
          );
          if (!ok()) return;
          cache = { lang, packed, lib };
        }
        el.textContent = 'Запускаю изолированную среду…';
        w.postMessage({ ...cache, source, tests });
      } catch {
        fail('Не удалось загрузить среду. Проверьте связь и повторите.');
      }
    }
    function summary(t) {
      return { lang: t.lang, kind: t.kind, id: t.id, ok: !!t.passed, passed: t.last?.passed || 0 };
    }
    function record(rows) {
      s.history = [
        ...rows,
        ...s.history.filter(
          (r) =>
            !rows.some(
              (v) => !!v.exam === !!r.exam && v.id === r.id && v.lang === r.lang && v.kind === r.kind,
            ),
        ),
      ].slice(0, 200);
    }
    async function ask(complete) {
      if (s.exam || !editor || request || running) return;
      const item = d(),
        n = revision,
        panel = $a('feedback'),
        job = (request = {});
      const { from, to } = editor.selection(),
        { lang, starter, prompt, tests, schema } = current;
      const source = item.code ?? starter;
      const aliveJob = () => alive(n) && request === job && !job.cancelled;
      buttons();
      panel.hidden = false;
      panel.innerHTML =
        '<div class="ac-row"><b>ИИ готовит ответ…</b><span class="grow"></span>' +
        button('stopAI', 'Остановить', '', 'small') +
        '</div>';
      const cancel = async () => {
        if (job.id && !job.stopping) {
          job.stopping = true;
          await api('brain/jobs/' + job.id + '/stop', {}).catch(() => {});
        }
      };
      job.abort = () => {
        job.cancelled = true;
        cancel();
      };
      $a('stopAI').onclick = () => {
        job.abort();
        request = null;
        buttons();
        panel.hidden = true;
      };
      try {
        const nonce = Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) =>
          x.toString(16).padStart(2, '0'),
        ).join('');
        const part = complete && from !== to;
        const instruction = complete
          ? part
            ? 'Верни только код для замены выделения в блоке Markdown. Сохрани отступы.'
            : lang === 'sql'
              ? 'Напиши только SELECT для SQLite, без создания таблицы.'
              : 'Return ONLY the complete solve function. No examples, no print, no console.log, no calls, no tests.'
          : item.last?.ok
            ? 'Этот код успешно прошёл все 6 тестов. Кратко и по-русски объясни данный алгоритм на примере. Не предлагай исправлений и не переписывай код.'
            : item.last
              ? 'Объясни, почему не пройден тест, и дай один совет на русском.'
              : 'Объясни подход к задаче на русском, приведи один пограничный пример. Код пока не проверен.';
        const failure = item.last?.first;
        const test = tests[failure?.index ?? 0];
        const text =
          (failure ? 'Ошибка или вывод: ' + (failure.error || failure.got).slice(-500) + '\n' : '') +
          (part
            ? source.slice(Math.max(0, from - 1800), from) +
              '<выделено>' +
              source.slice(from, to) +
              '</выделено>' +
              source.slice(to, to + 1600)
            : source);
        const response = await api('brain/jobs', {
          nonce,
          question: (
            'Mango Academy, ' +
            languages[lang] +
            '. ' +
            instruction +
            '\n' +
            prompt +
            ' Алгоритм: ' +
            current.hint +
            ' ' +
            (schema || (complete ? starter : '')) +
            '\nПример: ' +
            test.input +
            ' → ' +
            test.expected
          ).slice(0, 1200),
          text: text.slice(0, 8000),
          format: complete && !part ? { py: 'python', js: 'JavaScript', sql: 'SQL' }[lang] || languages[lang] : 'text',
        });
        job.id = response.id;
        if (!aliveJob()) {
          await cancel();
          return;
        }
        let row = response;
        while (['waiting', 'running'].includes(row.state)) {
          await new Promise((resolve) => setTimeout(resolve, 1100));
          if (!aliveJob()) {
            await cancel();
            return;
          }
          row = await api('brain/jobs/' + job.id);
        }
        if (!aliveJob()) return;
        if (row.state !== 'done' || !row.answer) throw Error(row.stage || 'Ответ недоступен');
        const answer = part
          ? (/\x60{3}[^\n]*\n([\s\S]*?)\x60{3}/.exec(row.answer)?.[1] || row.answer).trimEnd()
          : row.answer;
        const apply =
          complete && !row.warning && answer.length + (part ? source.length - (to - from) : 0) <= 16000;
        panel.innerHTML =
          '<div class="ac-row"><strong>' +
          icon('brain') +
          (complete ? ' Предложение ИИ' : ' Разбор решения') +
          '</strong><span class="grow"></span>' +
          button('dismiss', '', 'close', 'icon') +
          '</div>' +
          (complete
            ? ''
            : '<p>' +
              (item.last?.ok
                ? '<strong class="ac-ok">Пройдены все 6 тестов.</strong> '
                : failure
                  ? 'Проверка выявила расхождение. '
                  : 'Решение ещё не проверено. ') +
              'Комментарий ИИ может содержать ошибки.</p>') +
          '<pre>' +
          esc(answer) +
          '</pre>' +
          (row.warning ? '<p>' + esc(row.check || 'Проверьте ответ вручную.') + '</p>' : '') +
          (apply
            ? '<p id="ac-verdict" role="status"></p>' +
              button('apply', part ? 'Заменить выделение' : 'Применить к файлу', 'tick', 'small')
            : '');
        $a('dismiss').setAttribute('aria-label', 'Закрыть ответ');
        $a('dismiss').onclick = () => {
          if (running && $a('verdict') && $a('apply').hidden) {
            stop();
            buttons();
          }
          panel.hidden = true;
        };
        if (apply) {
          $a('apply').hidden = true;
          run({ source: part ? source.slice(0, from) + answer + source.slice(to) : answer });
        }
        if (apply)
          $a('apply').onclick = () => {
            if (!alive(n) || s.exam || (item.code ?? starter) !== source) return;
            editor.replace(part ? from : 0, part ? to : source.length, answer);
          };
      } catch (e) {
        if (aliveJob()) panel.textContent = e.message + ' Проверьте доступ к модели в ИИ-центре.';
      } finally {
        if (aliveJob()) {
          request = null;
          buttons();
        }
      }
    }
    function setup(el) {
      el.innerHTML =
        '<section class="ac-intro"><span class="ac-big">' +
        icon('acClock') +
        '</span><h2>Пробный экзамен</h2>' +
        '<p>Три задачи от базовой до продвинутой. Без подсказок и автодополнения ИИ. Проверять код можно несколько раз. В зачёт идёт последняя проверенная версия каждой задачи.</p>' +
        '<div class="ac-row"><select id="ac-choose" aria-label="Язык">' +
        selected(s.practice.lang) +
        '</select><select id="ac-minutes" aria-label="Длительность"><option value="5">5 минут</option><option value="15" selected>15 минут</option><option value="30">30 минут</option></select></div>' +
        button('start', 'Начать экзамен', 'right', 'primary') +
        '<small>Таймер не останавливается при выходе. Результат остаётся в этом браузере и не передаётся работодателям.</small></section>';
      $a('start').onclick = () => {
        const lang = $a('choose').value,
          bank = list(lang);
        const kinds = [...new Set(bank.map((k) => topics[k][2]))].map((level) => {
          const valid = bank.filter((k) => topics[k][2] === level);
          return valid[seed() % valid.length];
        });
        s.exam = {
          end: Date.now() + Number($a('minutes').value) * 60000,
          pos: 0,
          tasks: kinds.map((k) => fresh(lang, k)),
        };
        persist(s);
        render();
      };
    }
    function finish(expired) {
      const tasks = s.exam.tasks;
      const time = Date.now();
      s.review = { time, expired, tasks };
      record(tasks.map((t) => ({ ...summary(t), exam: true, time })));
      s.exam = null;
      view = 'progress';
      persist(s);
      render();
    }
    function progress(el) {
      const history = s.history.filter(valid),
        solved = history.filter((r) => r.ok).length;
      const review = s.review;
      const plan = new Map();
      for (const r of history) {
        const k = r.lang + r.kind;
        if (!plan.has(k)) plan.set(k, r);
      }
      const repeat = [...plan.values()].filter((r) => !r.ok);
      const lang = s.practice.lang;
      const next = list(lang).find((k) => !plan.has(lang + k));
      if (next) repeat.push({ lang, kind: next });
      if (!repeat.length) repeat.push({ lang, kind: list(lang).at(-1) });
      const stamp = (dt) =>
        new Date(dt).toLocaleString('ru-RU', {
          day: 'numeric',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        });
      el.innerHTML =
        '<div class="ac-numbers">' +
        [
          ['Проверено вариантов', history.length],
          ['Решено', solved],
          ['Успешно', history.length ? Math.round((100 * solved) / history.length) + '%' : '—'],
        ]
          .map(([title, value]) => '<div><small>' + title + '</small><b>' + value + '</b></div>')
          .join('') +
        '</div>' +
        (review
          ? '<section class="ac-block"><h2>' +
            (review.expired ? 'Время вышло' : 'Экзамен завершён') +
            ' · ' +
            review.tasks.filter((t) => t.passed).length +
            ' из 3</h2><p>' +
            stamp(review.time) +
            ' · ' +
            languages[review.tasks[0].lang] +
            '</p>' +
            review.tasks
              .map(
                (t, i) =>
                  '<details><summary>' +
                  topics[t.kind][0] +
                  ' · ' +
                  (t.passed ? 'Зачёт' : t.last ? t.last.passed + ' из 6 тестов' : 'Нет проверки') +
                  '</summary><p>' +
                  esc(make(t.lang, t.kind, t.id).hint) +
                  '</p>' +
                  button('review' + i, 'Разобрать в практике', 'right', 'small') +
                  '</details>',
              )
              .join('') +
            '</section>'
          : '') +
        '<section class="ac-block"><h2>План занятий</h2><p>Сначала повторите темы с ошибками, затем переходите к новой задаче.</p>' +
        repeat
          .slice(0, 3)
          .map(
            (r, i) =>
              '<div class="ac-plan"><span>' +
              icon('academy') +
              '</span><div><b>' +
              topics[r.kind][1] +
              '</b><small>' +
              languages[r.lang] +
              ' · ' +
              topics[r.kind][0] +
              '</small></div><span class="grow"></span>' +
              button('plan' + i, r.id !== undefined ? 'Повторить' : 'Начать', 'right', 'small') +
              '</div>',
          )
          .join('') +
        '</section>' +
        '<section class="ac-block"><h2>История</h2><p>Последние 200 вариантов хранятся в этом браузере. Повторная проверка обновляет результат варианта.</p>' +
        (history
          .slice(0, 15)
          .map(
            (r) =>
              '<div class="ac-plan"><div><b>' +
              topics[r.kind][0] +
              '</b><small>' +
              languages[r.lang] +
              ' · ' +
              stamp(r.time) +
              (r.exam ? ' · Экзамен' : '') +
              '</small></div><span class="grow"></span><b class="' +
              (r.ok ? 'ac-ok' : 'ac-err') +
              '">' +
              Number(r.passed) +
              ' / 6</b></div>',
          )
          .join('') || '<p>Проверьте первое решение, чтобы увидеть результат.</p>') +
        '</section>';
      repeat.slice(0, 3).forEach((r, i) => {
        $a('plan' + i).onclick = () => switchPractice(r.lang, r.kind);
      });
      review?.tasks.forEach((t, i) => {
        $a('review' + i).onclick = () => {
          const old = s.drafts[t.lang + t.kind];
          if (
            (old?.code || (s.practice.kind === t.kind && s.practice.code)) &&
            !confirm('Заменить черновик этой темы решением с экзамена?')
          )
            return;
          s.drafts[s.practice.lang + s.practice.kind] = s.practice;
          s.practice = { ...t, review: true };
          view = 'practice';
          persist(s);
          render();
        };
      });
    }
    render();
  }
  return {
    mount,
    leave() {
      dispose();
      dispose = () => {};
      cache = null;
    },
  };
})();
