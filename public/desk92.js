'use strict';
function desk92(root) {
  const demo = `public class Main {
    public static void main(String[] args) {
        String value = "Mango";
        System.out.println(value.substring(1));
    }
}
`;
  root.innerHTML = `<div id="d92">
 <nav aria-label="Инструменты Java"><button data-panel="java92" aria-pressed="true">Main.java</button><button data-panel="jadx92" aria-pressed="false">JADX</button><button data-panel="linux92" aria-pressed="false">Linux</button></nav>
 <div class="engines92" id="engines92" aria-live="polite">Проверяю инструменты…</div>
 <section id="java92" class="panel">
 <div class="row"><b class="grow">Neovim · NvChad</b><button class="small" id="open92">Открыть .java</button><input type="file" hidden id="local92" accept=".java"><button class="small" id="save92">Скачать</button></div>
 <p>Один файл до 48 000 символов. Действия отправляют текст в ваш Mango Cloud. Код не запускается.</p>
 <textarea id="src92" aria-label="Код Main.java" spellcheck="false" autocorrect="off" autocapitalize="off" wrap="off" maxlength="48000"></textarea>
 <div class="row"><small class="grow" id="cursor92"></small><button id="undo92" class="small" disabled>Вернуть текст</button></div>
 <div class="row actions92">
 <button data-op="complete" class="primary">Подсказки</button><button data-op="hover">Справка</button><button data-op="format">Формат</button><button data-op="indent">Отступы</button><button data-op="check">Проверить</button>
 </div><div id="choices92" class="row"></div>
 <pre id="result92" role="status">Напишите value.sub и нажмите «Подсказки» или Ctrl + Пробел. Первый запуск jdtls может занять до минуты.</pre>
 <button class="small" id="close92">Завершить сеанс Neovim</button>
 </section>
 <section id="jadx92" class="panel" hidden>
 <h2>Сравнение кода · Mango Offline</h2><p>JADX читает встроенную тестовую сборку APK. Сравните исходник MainActivity.java с результатом декомпиляции. Названия переменных и структура могут измениться.</p>
 <div class="row"><button class="primary" id="compare92">Сравнить через JADX</button><button id="get92" hidden>Скачать результат</button></div>
 <p role="status" id="jadxMsg92"></p><div class="compare92" hidden id="pair92"><div><b>Исходник</b><pre tabindex="0" id="before92"></pre></div><div><b>После сборки</b><pre tabindex="0" id="after92"></pre></div></div>
 </section>
 <section class="panel" id="linux92" hidden><h2>Hyprland и Waybar</h2>
 <p>Предпросмотр с примерными показателями. Профиль для отдельной сессии Linux x86-64. В облаке рабочий стол не переключается.</p>
 <div id="desktop92"><div id="bar92"><b class="grow">1　2　3</b><span>CPU 8%</span><span>RAM 41%</span><time></time></div>
 <div id="windows92"><div><b>Main.java</b><br>Neovim<br>NvChad</div><div>JADX</div><div>foot</div></div></div>
 <form id="form92"><div class="options92"><label>Тема<select name="theme"><option value="onedark">One Dark</option><option value="nord">Nord</option><option value="catppuccin">Catppuccin</option></select></label>
 <label>Панель<select name="position"><option value="top">Сверху</option><option value="bottom">Снизу</option></select></label>
 <label>Окна<select name="layout"><option value="dwindle">Dwindle</option><option value="master">Master</option></select></label>
 <label>Отступ <output id="gap92"></output><input type="range" min="0" max="24" name="gap" value="8"></label></div>
 <div class="row"><label><input type="checkbox" name="cpu" checked> CPU</label><label><input type="checkbox" name="memory" checked> RAM</label><label><input type="checkbox" name="clock" checked> Часы</label></div>
 <button class="primary">Скачать профиль ZIP</button></form>
 <p id="export92" role="status">В ZIP входят настройки, пример Java и установщик. Для рабочего стола нужны Hyprland с Hyprlang, Waybar и foot.</p>
 </section>
 <div class="row">${p6Link('movtobase92.html', 'Обзор @movtobase')}</div></div>`;
  const el = (id) => root.querySelector('#' + id + '92'),
    src = el('src'),
    msg = el('result'),
    choices = el('choices'),
    panels = [...root.querySelectorAll('[data-panel]')];
  const call = (op, body) => api('plugins/javadesk/' + op, body);
  for (const btn of panels)
    btn.onclick = () =>
      panels.forEach((b) => {
        b.setAttribute('aria-pressed', String(btn === b));
        root.querySelector('#' + b.dataset.panel).hidden = b !== btn;
      });
  let saved = demo,
    previous = null,
    busy = false;
  src.value = demo;
  src.setSelectionRange(demo.indexOf('substring') + 3, demo.indexOf('substring') + 3);
  p6Dirty = () => src.value !== saved;
  async function status() {
    try {
      const d = await call('status');
      if (!root.isConnected) return;
      el('engines').textContent =
        [
          ['nvim', 'Neovim + NvChad'],
          ['jdtls', 'jdtls'],
          ['javac', 'javac'],
          ['jadx', 'JADX'],
        ]
          .map(([k, v]) => v + (d[k] ? ' ✓' : ' отсутствует'))
          .join('   ·   ') + (d.running ? '   ·   Сеанс открыт' : '');
    } catch (e) {
      el('engines').textContent = e.message;
    }
  }
  function position() {
    const s = src.value.slice(0, src.selectionStart),
      line = s.split('\n').length - 1,
      column = s.length - s.lastIndexOf('\n') - 1;
    return { line, column };
  }
  function update() {
    const { line, column } = position();
    el('cursor').textContent = `Стр. ${line + 1} · Стлб. ${column + 1}${p6Dirty() ? ' · Изменено' : ''}`;
  }
  function replace(value, start = 0) {
    if (value !== src.value) {
      previous = { value: src.value, pos: src.selectionStart };
      el('undo').disabled = false;
      src.value = value;
    }
    src.setSelectionRange(start, start);
    choices.replaceChildren();
    update();
  }
  for (const k of ['keyup', 'click', 'select', 'focus']) src.addEventListener(k, update);
  src.oninput = () => {
    choices.replaceChildren();
    msg.textContent = '';
    update();
  };
  el('undo').onclick = () => {
    if (!previous) return;
    replace(previous.value, previous.pos);
    previous = null;
    el('undo').disabled = true;
    msg.textContent = 'Текст восстановлен.';
  };
  el('open').onclick = () => el('local').click();
  el('local').onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    e.target.value = '';
    const snapshot = src.value;
    try {
      if (f.size > 192000 || !f.name.toLowerCase().endsWith('.java'))
        throw Error('Выберите небольшой файл .java.');
      const text = new TextDecoder('utf-8', { fatal: true })
        .decode(await f.arrayBuffer())
        .replace(/\r\n?/g, '\n');
      if (text.includes('\0') || text.length > 48000) throw Error('Нужен файл UTF-8 до 48 000 символов.');
      if (snapshot !== src.value || (p6Dirty() && !confirm('Заменить несохранённый текст?'))) return;
      saved = text;
      replace(text);
      msg.textContent = 'Файл открыт как Main.java. Для javac публичный класс должен называться Main.';
    } catch (err) {
      msg.textContent = err.message;
    }
  };
  el('save').onclick = () => {
    mvDownload(src.value, 'Main.java', 'text/plain;charset=utf-8');
    saved = src.value;
    update();
  };
  const buttons = [...root.querySelectorAll('[data-op]'), el('close')];
  async function run(op) {
    if (busy) return;
    const source = src.value,
      caret = src.selectionStart,
      at = position(),
      base = caret - at.column;
    choices.replaceChildren();
    if (!source && op !== 'close') {
      msg.textContent = 'Введите код.';
      return;
    }
    busy = true;
    buttons.forEach((b) => (b.disabled = true));
    msg.textContent =
      { check: 'Проверка javac…', indent: 'Neovim обрабатывает отступы…', close: 'Завершение сеанса…' }[op] ||
      'Ожидание jdtls. Первый запуск может занять до минуты…';
    try {
      if (op === 'close') {
        await call('close', {});
        msg.textContent = 'Сеанс закрыт. Текст остался в редакторе.';
        return;
      }
      const r = await call('edit', { source, op, ...at });
      if (!root.isConnected) return;
      if (src.value !== source) {
        msg.textContent = 'Текст изменён. Повторите действие.';
        return;
      }
      const engine = r.lsp || r.engine;
      if (op === 'complete') {
        const items = Array.isArray(r.choices) ? r.choices : [];
        msg.textContent = items.length
          ? 'jdtls · Выберите вариант для вставки. Аргументы укажите вручную.'
          : 'jdtls · Нет вариантов в этой позиции.';
        for (const item of items) {
          const b = document.createElement('button');
          b.className = 'small';
          b.textContent = item.label;
          b.title = item.value;
          b.onclick = () => {
            if (src.value !== source) return;
            const end = base + item.to,
              value = item.value.endsWith('()') && source[end] === '(' ? item.value.slice(0, -2) : item.value;
            replace(
              source.slice(0, base + item.from) + value + source.slice(end),
              base + item.from + value.length - (value.endsWith('()') ? 1 : 0),
            );
            msg.textContent = 'jdtls · ' + item.label;
            src.focus();
          };
          choices.append(b);
        }
      } else if (op === 'check')
        msg.textContent =
          (r.ok ? 'javac · Проверка пройдена' : 'javac · Ошибка компиляции') +
          (r.output ? '\n' + r.output : '');
      else if (op === 'hover') msg.textContent = r.help || 'Установите курсор на имя метода или типа.';
      else {
        replace(r.source, Math.min(caret, r.source.length));
        msg.textContent = engine + (r.source === source ? ' · Изменений нет' : ' · Готово');
      }
    } catch (e) {
      msg.textContent = e.message;
    } finally {
      busy = false;
      buttons.forEach((b) => (b.disabled = false));
      if (root.isConnected) status();
    }
  }
  buttons.forEach((b) => (b.onclick = () => run(b.dataset.op || 'close')));
  src.onkeydown = (e) => {
    if (e.ctrlKey && e.code === 'Space') {
      e.preventDefault();
      run('complete');
    }
  };
  update();
  status();
  el('compare').onclick = async () => {
    const b = el('compare'),
      o = el('jadxMsg');
    b.disabled = true;
    o.textContent = 'Читаю тестовый APK…';
    el('pair').hidden = el('get').hidden = true;
    try {
      const r = await call('sample', {});
      el('before').textContent = r.original;
      el('after').textContent = r.source;
      el('get').onclick = () => mvDownload(r.source, 'MainActivity.java', 'text/plain');
      el('pair').hidden = el('get').hidden = false;
      o.textContent = r.engine + (r.warning ? ' · Возможны пропуски в результате' : ' · MainActivity.java');
    } catch (e) {
      o.textContent = e.message;
    } finally {
      b.disabled = false;
    }
  };
  const form = el('form'),
    bar = el('bar'),
    desk = el('desktop'),
    windows = el('windows');
  function preview() {
    const d = Object.fromEntries(new FormData(form));
    d.gap = Number(d.gap);
    ['cpu', 'memory', 'clock'].forEach((key, i) => {
      d[key] = form.elements[key].checked;
      bar.children[i + 1].hidden = !d[key];
    });
    bar.lastElementChild.textContent = new Date().toLocaleTimeString('ru', {
      hour: '2-digit',
      minute: '2-digit',
    });
    el('gap').textContent = d.gap + ' px';
    desk.style.setProperty(
      '--accent92',
      { onedark: '#61afff', nord: '#88c0d0', catppuccin: '#cba6f7' }[d.theme],
    );
    desk.style.flexDirection = d.position === 'top' ? 'column' : 'column-reverse';
    windows.style.gap = d.gap + 'px';
    windows.style.padding = d.gap + 'px';
    windows.dataset.layout = d.layout;
    return d;
  }
  form.oninput = preview;
  preview();
  const timer = setInterval(preview, 30000);
  p6Cleanup = () => clearInterval(timer);
  form.onsubmit = async (e) => {
    e.preventDefault();
    try {
      await p6Blob('javadesk/profile', preview(), 'Mango-Java.zip');
      el('export').textContent = 'Профиль собран. Инструкция в README.md.';
    } catch (e) {
      el('export').textContent = e.message;
    }
  };
}
