'use strict';
// Count platforms separately from independent evidence. Do not mix votes and views.
function research93(root, sections, start, end) {
  const groups = [],
    byTitle = new Map(),
    byUrl = new Map();
  for (const s of sections)
    for (const r of s.items) {
      let key = '';
      try {
        const u = new URL(r.url);
        u.hash = '';
        for (const k of [...u.searchParams.keys()])
          if (/^(utm_|fbclid|gclid)/i.test(k)) u.searchParams.delete(k);
        u.searchParams.sort();
        key = u.href.replace(/\/$/, '');
      } catch {}
      const title = r.title
        .toLowerCase()
        .normalize('NFKC')
        .replace(/[^\p{L}\p{N}+#]+/gu, ' ')
        .trim();
      const label = title.length >= 18 ? title : '';
      let g = (key && byUrl.get(key)) || (label && byTitle.get(label));
      if (!g) {
        g = { title: r.title, sources: [], refs: [], last: '', replies: 0 };
        groups.push(g);
      }
      if (key) byUrl.set(key, g);
      if (label) byTitle.set(label, g);
      if (!g.sources.includes(s.name)) g.sources.push(s.name);
      g.refs.push({ date: r.date, url: r.url || '', name: s.name, title: r.title, replies: r.replies || 0 });
      g.replies = Math.max(g.replies, r.replies || 0);
      if (r.date > g.last) g.last = r.date;
    }
  groups.sort(
    (a, b) => b.sources.length - a.sources.length || b.replies - a.replies || b.last.localeCompare(a.last),
  );
  const refs = groups.flatMap((g) => g.refs);
  const days = Math.max(1, Math.round((Date.parse(end) - Date.parse(start)) / 86400000));
  const bars = Array.from({ length: days }, () => 0);
  for (const g of groups) {
    let date = g.last.length === 10 ? g.last + 'T12:00:00Z' : g.last;
    const index = Math.floor((Date.parse(date) - Date.parse(start)) / 86400000);
    bars[Math.max(0, Math.min(days - 1, index))]++;
  }
  const max = Math.max(...bars, 1);
  root.innerHTML = `<div class="digest93"><div class="row"><b class="grow">Групп материалов · ${groups.length}</b><span>Повторов · ${refs.length - groups.length}</span></div>
 <div class="bars93" aria-label="Группы по времени последней публикации">${bars.map((n, i) => `<i style="height:${Math.max(5, (n / max) * 100)}%" title="${new Date(Date.parse(start) + 86400000 * i).toISOString().slice(0, 16)} UTC · ${n}" class="${n ? 'filled93' : ''}"></i>`).join('')}</div>
 <small>По последней публикации в группе · от ${esc(start.slice(0, 10))} до ${esc(end.slice(0, 10))}. Совпадения по ссылке или заголовку могут быть перепечатками.</small>
 <div class="row"><input type="search" aria-label="Фильтр сводки" placeholder="Найти в сводке"><select aria-label="Порядок тем"><option value="sources">Больше площадок</option><option value="new">Сначала новые</option><option value="answers">Больше ответов</option></select></div><div class="results93"></div></div>`;
  function list() {
    let result = groups.filter((g) =>
      g.refs.some((r) =>
        (r.title + ' ' + r.name).toLowerCase().includes(root.querySelector('input').value.toLowerCase()),
      ),
    );
    const order = root.querySelector('select').value;
    if (order === 'new') result.sort((a, b) => b.last.localeCompare(a.last));
    if (order === 'answers') result.sort((a, b) => b.replies - a.replies);
    root.querySelector('.results93').innerHTML =
      result
        .map(
          (g) =>
            `<details><summary>${esc(g.title)} <small>· площадок ${g.sources.length} · записей ${g.refs.length}</small></summary>${g.refs.map((r) => `<p>${r.url ? p6Link(esc(r.url), esc(r.name)) : esc(r.name)} · ${esc(r.date.slice(0, 10))} · ${esc(r.title)}</p>`).join('')}</details>`,
        )
        .join('') || '<small>Нет подходящих материалов.</small>';
  }
  root.querySelector('select').onchange = list;
  root.querySelector('input').oninput = list;
  list();
  return groups;
}
const studio93 = (() => {
  const B = p6Button;
  const frame = (root, content) => {
    root.innerHTML = `<div class="lab93">${content}</div>`;
    return (id) => root.querySelector('#' + id + '93');
  };
  const save = (b64, name, mime) =>
    mvDownload(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: mime }), name);
  function sculpt(root) {
    const e = frame(
      root,
      `<section class="panel stack93"><div class="row"><strong class="grow">Sculta 0.4.7</strong>${B('open', 'Модели Unity', 'modelview', 'small')}</div>
 <p>Выберите форму или опишите её словами. Размеры задаются в метрах. Текст разбирается по ключевым словам в браузере.</p>
 <form id="prompt93" class="row"><input id="description93" aria-label="Описание формы" maxlength="180" placeholder="Например, синяя ваза из металла"><button class="small">Подобрать</button></form>
 <form id="shape93" class="stack93"><div class="fields93">
 <label>Форма<select name="shape">${opts({ vase: 'Ваза', ring: 'Кольцо', gear: 'Шестерня', plate: 'Пластина', arch: 'Арка', crystal: 'Кристалл' }, 'vase')}</select></label>
 <label>Цвет<input name="color" type="color" value="#5878e5"></label>
 <label>Ширина, м<input type="number" name="size" min=".1" max="6" step=".01" value="1.2" required></label>
 <label>Высота, м<input type="number" name="depth" min=".05" max="4" step=".01" value="1.6" required></label>
 <label>Сегменты или зубья<input type="number" name="sides" min="8" max="48" value="16" required></label>
 <label>Материал<select name="finish">${opts({ ceramic: 'Керамика', alloy: 'Металл', matte: 'Матовый' }, 'ceramic')}</select></label></div>
 <button class="primary" id="make93">Построить модель</button></form>
 <p role="status" id="notice93"></p>
 <div id="output93" class="stack93" hidden><img id="scene93" alt="Предпросмотр модели Sculta"><b id="measure93"></b>
 <div class="row"><button id="forma93" class="primary">Открыть в Forma 3D</button><button id="glb93">GLB</button><button id="file93">Forma JSON</button><button id="pipe93">Sculta Pipe</button></div></div></section>`,
    );
    const form = e('shape'),
      f = form.elements,
      out = e('output'),
      msg = e('notice');
    let seq = 0;
    const invalidate = () => {
      seq++;
      out.hidden = true;
      msg.textContent = 'Параметры изменены. Постройте модель заново.';
    };
    form.oninput = invalidate;
    e('prompt').onsubmit = (event) => {
      event.preventDefault();
      const t = e('description').value.toLowerCase(),
        shape = Object.entries({
          vase: /ваз|vase/,
          plate: /пластин|plate/,
          arch: /арк|arch/,
          ring: /кольц|ring/,
          gear: /шестер|gear/,
          crystal: /кристал|crystal/,
        }).find(([, r]) => r.test(t))?.[0];
      if (!shape) {
        msg.textContent = 'Укажите одну из шести форм из списка.';
        return;
      }
      f.shape.value = shape;
      const color = Object.entries({
        '#3363cd': /син|blue/,
        '#33af89': /зел[её]н|green/,
        '#f98338': /оранж|orange/,
        '#ca4646': /красн|red/,
        '#e9e2d2': /бел|white/,
        '#5036ae': /фиолет|purple/,
      }).find(([, r]) => r.test(t))?.[0];
      if (color) f.color.value = color;
      f.finish.value = /металл|сталь|metal|steel/.test(t)
        ? 'alloy'
        : /матов|matte/.test(t)
          ? 'matte'
          : 'ceramic';
      f.depth.value = ['plate', 'gear', 'ring'].includes(shape) ? '.28' : '1.6';
      invalidate();
      form.requestSubmit();
    };
    form.onsubmit = async (event) => {
      event.preventDefault();
      const ticket = ++seq;
      const { shape, color, size, depth, sides, finish } = Object.fromEntries(new FormData(form));
      const [metal, rough] = { ceramic: [0.04, 0.28], alloy: [0.86, 0.26], matte: [0, 0.85] }[finish];
      e('make').disabled = true;
      out.hidden = true;
      msg.textContent = 'Sculta строит геометрию…';
      try {
        const ans = await api('plugins/sculpt/build', {
          shape,
          color,
          metal,
          rough,
          size: +size,
          depth: +depth,
          sides: +sides,
        });
        if (!root.isConnected || seq !== ticket) return;
        msg.textContent = 'Готово · размеры по осям X, Y, Z';
        e('measure').textContent = ans.size.join(' × ') + ' м · треугольников ' + ans.triangles;
        e('scene').src = 'data:image/png;base64,' + ans.image;
        e('glb').onclick = () => save(ans.glb, shape + '.glb', 'model/gltf-binary');
        e('file').onclick = () =>
          mvDownload(JSON.stringify(ans.forma), shape + '.forma.json', 'application/json');
        e('pipe').onclick = () => mvDownload(ans.script, shape + '.pipe');
        e('forma').hidden = !hub;
        e('forma').onclick = () => {
          try {
            sessionStorage.setItem('mango.forma93', JSON.stringify(ans.forma));
            location.assign('/forma/#sculta93');
          } catch {
            msg.textContent = 'Скачайте Forma JSON и откройте его в редакторе Forma 3D.';
          }
        };
        out.hidden = false;
      } catch (err) {
        msg.textContent = err.message;
      } finally {
        e('make').disabled = false;
      }
    };
  }
  function widgets(root, data) {
    const tools = data.items.filter((x) => x.enabled && !x.action && x.id !== 'widgets');
    const defaults = ['recent', 'sculpt', 'autocut', 'assets', 'javadesk', 'dashboard'].filter((id) =>
      tools.some((x) => x.id === id),
    );
    let prefs = defaults;
    try {
      const x = JSON.parse(localStorage.getItem('mango.pins93'));
      if (Array.isArray(x)) prefs = x.filter((id) => tools.some((t) => t.id === id)).slice(0, 8);
    } catch {}
    const e = frame(
      root,
      `<section class="panel stack93"><div class="row"><b class="grow">Задачи агента</b><button class="small" id="refresh93">Обновить</button></div>
 <div id="pulse93" class="pulse93"></div><div id="tasks93"></div><small id="clock93" role="status"></small>
 <div class="row">${B('mode', 'Новая задача', 'search', 'primary')}${B('mode', 'Вся история', 'history')}<label class="line93"><input id="auto93" type="checkbox" checked> Каждые 20 с</label></div></section>
 <section class="panel stack93"><b>Быстрый запуск</b><div id="pins93" class="tiles93"></div>
 <details><summary>Настроить панель</summary><p>Выберите до восьми модулей. Настройки сохраняются в этом браузере.</p><div class="fields93">${tools.map((t) => `<label class="line93"><input type="checkbox" data-pin="${esc(t.id)}" ${prefs.includes(t.id) ? 'checked' : ''}>${esc(t.name)}</label>`).join('')}</div></details></section>
 <section class="panel stack93"><b>Главный экран Android</b><p>Установите тестовый APK, откройте Mango Widgets и вставьте ссылку ниже. Сохраните адрес и добавьте виджет через меню главного экрана. Кнопки открывают Mango в браузере. Состояние задач видно в веб-панели.</p>
 <div class="row"><input readonly id="url93" aria-label="Адрес панели"><button id="copy93">Скопировать</button></div>
 <div><a href="Mango-Widgets-debug.apk" download>Скачать виджет Android 7+ ↓</a></div><small>Можно также сохранить эту страницу на главном экране через меню браузера.</small></section>`,
    );
    e('url').value = new URL('./', location.href).href + '#plugins/widgets';
    e('copy').onclick = async () => {
      try {
        await navigator.clipboard.writeText(e('url').value);
        notify('Ссылка скопирована.');
      } catch {
        e('url').select();
        notify('Скопируйте выделенный адрес.');
      }
    };
    function draw() {
      e('pins').innerHTML =
        prefs.map((id) => B('open', tools.find((x) => x.id === id).name, id, 'tile93')).join('') ||
        '<small>Выберите модули в настройках.</small>';
    }
    root.querySelectorAll('[data-pin]').forEach(
      (c) =>
        (c.onchange = () => {
          if (c.checked && prefs.length >= 8) {
            notify('Доступно восемь мест.');
            c.checked = false;
            return;
          }
          prefs = c.checked ? [...prefs, c.dataset.pin] : prefs.filter((id) => id !== c.dataset.pin);
          try {
            localStorage.setItem('mango.pins93', JSON.stringify(prefs));
          } catch {
            notify('Настройки действуют до закрытия страницы.');
          }
          draw();
        }),
    );
    draw();
    let busy = false;
    async function refresh() {
      if (busy || !root.isConnected) return;
      busy = true;
      try {
        const live = await api('state');
        if (!root.isConnected) return;
        const active = live.jobs.filter((j) => ['queued', 'running', 'live'].includes(j.state));
        e('pulse').innerHTML = [
          [active.length, 'В работе'],
          [live.jobs.filter((j) => j.state === 'done').length, 'Готово'],
          [live.monitors.filter((m) => m.active).length, 'Наблюдения'],
        ]
          .map(([count, label]) => `<div><strong>${count}</strong>${label}</div>`)
          .join('');
        const list = [...active, ...live.jobs.filter((j) => !active.includes(j))].slice(0, 5);
        e('tasks').innerHTML = jobs(list, false);
        for (const row of e('tasks').querySelectorAll('.job')) {
          const id = row.querySelector('[data-a="job"]')?.dataset.id;
          if (!active.some((j) => j.id === id)) continue;
          const b = document.createElement('button');
          b.className = 'small';
          b.textContent = 'Стоп';
          b.onclick = async () => {
            if (!confirm('Остановить эту задачу?')) return;
            try {
              await api('jobs/' + id + '/cancel', {});
              await refresh();
            } catch (err) {
              notify(err.message);
            }
          };
          row.append(b);
        }
        e('clock').textContent =
          'Обновлено ' +
          new Date().toLocaleTimeString('ru') +
          ' · учтены последние ' +
          live.jobs.length +
          ' задач';
      } catch (err) {
        e('clock').textContent = 'Данные устарели. ' + err.message;
      } finally {
        busy = false;
      }
    }
    e('refresh').onclick = refresh;
    refresh();
    const timer = setInterval(() => {
      if (root.isConnected && !document.hidden && e('auto').checked) refresh();
    }, 20000);
    p6Cleanup = () => clearInterval(timer);
  }

  function autocut(root) {
    const e = frame(
      root,
      `<section class="panel stack93">
 <div class="row"><b class="grow">Монтаж по паузам</b>${B('open', 'Поиск сцен', 'timeline', 'small')}</div>
 <p>Выберите MP4, MOV или WebM до 64 МБ и 120 секунд. По кнопке ролик передаётся во временную папку сервера Mango. Оригинал не изменяется.</p>
 <div class="row"><input type="file" id="movie93" accept=".mp4,.mov,.webm" aria-label="Исходник"><button class="small" id="example93">Пример</button></div>
 <form class="stack93" id="scan93">
 <video id="original93" hidden controls playsinline preload="metadata" aria-label="Оригинал"></video>
 <div class="fields93"><label>Порог тишины, дБ<input required type="number" name="level" min="-70" max="-12" value="-38"></label>
 <label>Мин. пауза, с<input required type="number" name="minimum" min=".2" max="5" step=".01" value=".65"></label>
 <label>Запас с краёв, с<input required type="number" name="pad" min="0" max=".5" step=".01" value=".12"></label></div>
 <button class="primary" id="analyze93" disabled>Найти паузы</button></form>
 <p id="message93" role="status"></p></section>
 <section id="edit93" class="panel stack93" hidden>
 <b id="timing93"></b><div id="track93" class="track93"></div>
 <small>Отмеченные части будут вырезаны. Проверьте каждый фрагмент. Вариант «До склейки» запускает оригинал за секунду до выреза.</small>
 <div class="row"><button id="all93" class="small">Отметить все</button><button id="none93" class="small">Оставить всё</button></div>
 <div class="stack93" id="clips93"></div>
 <form id="add93" class="row"><label>С секунды<input type="number" name="from" step=".001" min="0" required></label><label>До секунды<input name="to" type="number" step=".001" min="0" required></label><button>Добавить вырез</button></form>
 <div class="row"><button class="primary" id="render93">Собрать MP4</button><button id="pack93">Проект HyperFrames ZIP</button></div><small>В ZIP входят исходный ролик, таймкоды и индекс HTML для HyperFrames. MP4 до 1280 пикселей по длинной стороне, 25 кадров/с.</small>
 <p role="status" id="progress93"></p><div id="final93" class="stack93" hidden><b>После монтажа</b><video controls playsinline id="after93"></video><a id="download93" download="Mango.mp4">Скачать MP4</a></div>
 </section>`,
    );
    let file,
      original,
      result,
      controller,
      meta,
      cuts = [],
      ticket = 0;
    const msg = e('message'),
      progress = e('progress');
    function clearResult() {
      e('after').pause();
      e('after').removeAttribute('src');
      e('final').hidden = true;
      if (result) URL.revokeObjectURL(result);
      result = null;
      progress.textContent = '';
    }
    function cleanup() {
      ticket++;
      controller?.abort();
      clearResult();
      e('original').pause();
      if (original) URL.revokeObjectURL(original);
      original = null;
    }
    p6Cleanup = cleanup;
    function pick(f) {
      if (!f) return;
      cleanup();
      meta = null;
      file = null;
      e('edit').hidden = e('original').hidden = true;
      e('analyze').disabled = true;
      if (f.size > 64 * 1024 ** 2 || !f.size) {
        msg.textContent = 'Проверьте размер видео.';
        return;
      }
      file = f;
      original = URL.createObjectURL(f);
      e('original').src = original;
      e('original').hidden = false;
      e('analyze').disabled = false;
      msg.textContent = f.name + ' · ' + (f.size / 1048576).toFixed(2) + ' МБ';
    }
    e('movie').onchange = (ev) => pick(ev.target.files[0]);
    e('example').onclick = async () => {
      const id = ticket;
      try {
        const r = await fetch('video-demo.mp4');
        if (!r.ok) throw Error('Пример не загружен.');
        const blob = await r.blob();
        if (id === ticket && root.isConnected) {
          e('movie').value = '';
          pick(new File([blob], 'Пример.mp4', { type: 'video/mp4' }));
          e('scan').requestSubmit();
        }
      } catch (err) {
        msg.textContent = err.message;
      }
    };
    function selected() {
      return cuts.filter((c) => c.keepOut).map((c) => [c.a, c.b]);
    }
    function timing() {
      clearResult();
      const removed = selected().reduce((t, [a, b]) => t + b - a, 0);
      e('timing').textContent =
        meta.duration.toFixed(2) +
        ' с → ' +
        (meta.duration - removed).toFixed(2) +
        ' с · вырезано ' +
        removed.toFixed(2) +
        ' с';
      e('track').innerHTML = selected()
        .map(
          ([a, b]) =>
            `<i style="left:${(a / meta.duration) * 100}%;width:${((b - a) / meta.duration) * 100}%"></i>`,
        )
        .join('');
    }
    function play(video, t) {
      video.currentTime = Math.max(0, t);
      video.scrollIntoView({ block: 'center' });
      video.play().catch(() => {});
    }
    function draw() {
      e('clips').innerHTML = cuts
        .map(
          (c, i) =>
            `<div class="row clip93"><label class="line93 grow"><input type="checkbox" data-i="${i}" ${c.keepOut ? 'checked' : ''}>${c.a.toFixed(3)}–${c.b.toFixed(3)} с</label><button data-preview="${i}" class="small">До склейки</button><button data-delete="${i}" class="small">Удалить вырез</button></div>`,
        )
        .join('');
      e('clips')
        .querySelectorAll('[data-i]')
        .forEach(
          (c) =>
            (c.onchange = () => {
              cuts[c.dataset.i].keepOut = c.checked;
              timing();
            }),
        );
      e('clips')
        .querySelectorAll('[data-preview]')
        .forEach(
          (b) =>
            (b.onclick = () => {
              e('after').pause();
              play(e('original'), cuts[b.dataset.preview].a - 1);
            }),
        );
      e('clips')
        .querySelectorAll('[data-delete]')
        .forEach(
          (b) =>
            (b.onclick = () => {
              cuts.splice(+b.dataset.delete, 1);
              draw();
            }),
        );
      timing();
    }
    e('all').onclick = () => {
      cuts.forEach((x) => (x.keepOut = true));
      draw();
    };
    e('none').onclick = () => {
      cuts.forEach((x) => (x.keepOut = false));
      draw();
    };
    e('add').onsubmit = (ev) => {
      ev.preventDefault();
      const { from, to } = ev.target.elements,
        a = from.valueAsNumber,
        b = to.valueAsNumber;
      if (
        !(a >= 0 && b - a >= 0.05 && b <= meta.duration) ||
        cuts.length >= 24 ||
        cuts.some((c) => a < c.b && b > c.a)
      ) {
        progress.textContent = 'Нужен интервал от 0,05 с без пересечений в пределах видео. Максимум 24 выреза.';
        return;
      }
      cuts.push({ a, b, keepOut: true });
      cuts.sort((x, y) => x.a - y.a);
      ev.target.reset();
      draw();
    };
    function busy(value) {
      for (const c of root.querySelectorAll(
        '#edit93 input,#edit93 button,#scan93 input,#scan93 button,#example93,#movie93',
      ))
        c.disabled = value;
    }
    async function action(kind) {
      const scan = kind === 'analyze',
        target = scan ? msg : progress;
      const body = new FormData(e('scan'));
      body.append('file', file);
      body.append('action', kind);
      body.append('intervals', JSON.stringify(scan ? [] : selected()));
      const id = ++ticket;
      controller = new AbortController();
      if (scan) {
        e('edit').hidden = true;
        clearResult();
      }
      busy(true);
      target.textContent = scan ? 'Проверяю звук…' : 'Собираю файл…';
      try {
        const r = await fetch('api/video/cut', {
          method: 'POST',
          headers: { 'X-Mango': '1' },
          body,
          signal: controller.signal,
        });
        if (!r.ok) {
          const j = await r.json().catch(() => ({}));
          throw Error(
            typeof j.detail === 'string' ? j.detail : 'Не удалось обработать видео. Проверьте параметры.',
          );
        }
        const out = await (scan ? r.json() : r.blob());
        if (!root.isConnected || ticket !== id) return;
        if (scan) {
          meta = out;
          cuts = out.cuts.map(([a, b]) => ({ a, b, keepOut: true }));
          msg.textContent = !out.audio
            ? 'Нет аудио. Добавьте вырезы вручную.'
            : out.silent
              ? 'Весь ролик тише порога. Понизьте порог или добавьте вырез вручную.'
              : out.truncated
                ? 'Выбраны первые 24 паузы.'
                : 'Найдено пауз · ' + cuts.length;
          e('edit').hidden = false;
          draw();
        } else if (kind === 'project') {
          mvDownload(out, 'Mango-HyperFrames.zip');
          target.textContent = 'Проект собран.';
        } else {
          clearResult();
          result = URL.createObjectURL(out);
          e('after').src = result;
          e('download').href = result;
          e('final').hidden = false;
          e('original').pause();
          target.textContent = 'Готово. Посмотрите результат перед скачиванием.';
        }
      } catch (err) {
        if (ticket === id) target.textContent = err.message;
      } finally {
        if (ticket === id) busy(false);
      }
    }
    e('scan').onsubmit = (ev) => {
      ev.preventDefault();
      if (file) action('analyze');
    };
    e('render').onclick = () => action('mp4');
    e('pack').onclick = () => action('project');
  }
  return { sculpt, widgets, autocut };
})();
