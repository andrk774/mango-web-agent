'use strict';
const workspace101 = (() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  Object.assign(paths, {
    panel: 'M3 4h18v16H3zM9 4v16m7-11-3 3 3 3',
    eye: 'M2 12q10-16 20 0-10 16-20 0M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
    hide: 'M3 3l18 18M9 5q8-2 13 7l-3 4M6 7l-4 5q5 9 14 6',
    moon: 'M21 14a9 9 0 1 1-11-11 9 9 0 0 0 11 11',
    sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
    tick: 'M4 12l5 5L20 6',
  });
  const toggle = $('rail-toggle'),
    theme = $('quick-theme');
  function label(el, str) {
    el.title = str;
    el.setAttribute('aria-label', str);
  }
  function fold(on) {
    document.body.classList.toggle('compact101', on);
    toggle.setAttribute('aria-expanded', String(!on));
    label(toggle, on ? 'Развернуть меню' : 'Свернуть меню');
  }
  toggle.innerHTML = icon('panel');
  fold(false);
  try {
    fold(localStorage.getItem('mango.compact') === '1');
  } catch {}
  toggle.onclick = () => {
    const on = !document.body.classList.contains('compact101');
    fold(on);
    try {
      localStorage.setItem('mango.compact', Number(on));
      control102.changed();
    } catch {
      notify('Браузер не сохранил ширину меню');
    }
    if (!reduced.matches && window.gsap)
      gsap.fromTo(toggle, { scale: 0.85 }, { scale: 1, duration: 0.3, clearProps: 'transform' });
  };
  function themeIcon() {
    const dark = document.body.classList.contains('dark');
    label(theme, dark ? 'Включить светлую тему' : 'Включить тёмную тему');
    theme.innerHTML = icon(dark ? 'sun' : 'moon');
  }
  themeIcon();
  theme.onclick = async () => {
    const target = document.body.classList.contains('dark') ? 'light' : 'dark';
    theme.disabled = true;
    try {
      const result = await api('theme/' + target, {});
      studio.settings.theme = result.theme;
      if ($('prefs')) $('prefs').elements.theme.value = result.theme;
      applyTheme();
      if (!reduced.matches && window.gsap)
        gsap.from(theme.firstChild, { rotate: -55, scale: 0.65, duration: 0.26 });
    } catch (e) {
      notify(e.message);
    } finally {
      theme.disabled = false;
    }
  };

  // Opt in only Mango's own connection forms. Never inspect embedded sites or read field values.
  let conceal = () => {};
  function decorate(root) {
    if (root.nodeType !== 1) return;
    const selector = 'input[type=password]:is(#cn-token,#cn-secret,#rt-nw-key)';
    for (const input of root.matches(selector) ? [root] : root.querySelectorAll(selector)) {
      if (input.closest('.m-secret')) continue;
      const button = document.createElement('button'),
        wrap = document.createElement('span');
      wrap.className = 'm-secret';
      input.before(wrap);
      wrap.append(input, button);

      button.type = 'button';
      button.className = 'icon';
      button.setAttribute('aria-controls', input.id);
      let timer;
      function show(on) {
        clearTimeout(timer);
        input.type = on ? 'text' : 'password';
        button.innerHTML = icon(on ? 'hide' : 'eye');
        button.setAttribute('aria-pressed', String(on));
        label(button, on ? 'Скрыть значение' : 'Показать значение');
        if (on) {
          conceal = hide;
          timer = setTimeout(conceal, 10000);
        } else if (conceal === hide) conceal = () => {};
      }
      const hide = () => show(false);
      show(false);
      button.onclick = (e) => {
        e.preventDefault();
        const reveal = input.type === 'password';
        conceal();
        show(reveal);
        if (!reduced.matches && window.gsap) gsap.from(button.firstChild, { scaleY: 0.1, duration: 0.22 });
      };
      wrap.addEventListener('focusout', (e) => {
        if (!wrap.contains(e.relatedTarget)) hide();
      });
      wrap.onkeydown = (e) => {
        if (e.key === 'Escape') hide();
      };
    }
  }
  new MutationObserver((rows) => {
    for (const row of rows) for (const el of row.addedNodes) decorate(el);
  }).observe(main, { childList: true, subtree: true });
  window.addEventListener('blur', () => conceal());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) conceal();
  });
  const tray = document.createElement('div');
  tray.id = 'downloads101';
  document.body.append(tray);
  async function download(path, name) {
    const controller = new AbortController(),
      item = document.createElement('div');
    item.className = 'm-transfer';
    item.innerHTML =
      '<svg viewBox="0 0 42 42" aria-hidden="true"><circle cx="21" cy="21" r="18"/><circle pathLength="100" cx="21" cy="21" r="18"/></svg><div><b></b><span role="status"></span></div><button class="icon" aria-label="Отменить загрузку">' +
      icon('close') +
      '</button>';
    item.querySelector('b').textContent = name;
    const status = item.querySelector('span'),
      stop = item.querySelector('button'),
      arc = item.querySelector('circle:last-child');
    status.textContent = 'Подготовка файла…';
    stop.onclick = () => controller.abort();
    tray.prepend(item);
    if (!reduced.matches && window.gsap) gsap.from(item, { y: 9, opacity: 0, duration: 0.2 });
    try {
      const r = await fetch('api/' + path, {
        headers: { 'X-Mango': '1' },
        cache: 'no-store',
        signal: controller.signal,
      });
      if (!r.ok) {
        const d = await r.json().catch(() => ({}));
        throw Error(typeof d.detail === 'string' ? d.detail : 'Не удалось скачать файл.');
      }
      if (r.redirected || !r.body) throw Error('Обновите доступ к Mango.');
      const total = r.headers.has('Content-Encoding') ? 0 : Number(r.headers.get('Content-Length'));
      const reader = r.body.getReader(),
        parts = [];
      let received = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        parts.push(value);
        received += value.byteLength;
        if (total > 0) {
          const pct = Math.min(99, Math.floor((100 * received) / total));
          arc.style.strokeDasharray = pct + ' 100';
          arc.style.animation = 'none';
          status.textContent = pct + '% · ' + bytes(received) + ' из ' + bytes(total);
        } else status.textContent = 'Получено ' + bytes(received);
      }
      if (total > 0 && received !== total) throw Error('Файл загружен не полностью.');
      if (controller.signal.aborted) throw new DOMException('', 'AbortError');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(
        new Blob(parts, { type: r.headers.get('Content-Type') || 'application/octet-stream' }),
      );
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      arc.style.animation = 'none';
      arc.style.strokeDasharray = '100 100';
      status.textContent = 'Передано браузеру · ' + bytes(received);
      item.classList.add('m-finished');
    } catch (e) {
      status.textContent = controller.signal.aborted ? 'Загрузка отменена' : 'Ошибка загрузки';
      item.classList.add('m-failed');
      if (controller.signal.aborted) throw Error('Загрузка отменена');
      throw e;
    } finally {
      stop.onclick = () => item.remove();
      label(stop, 'Закрыть');
      setTimeout(() => item.remove(), 3300);
    }
  }
  return { download, themeIcon };
})();
