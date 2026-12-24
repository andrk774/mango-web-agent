'use strict';
function recovery7(root, type, restore) {
  const prefix = 'mango.recovery.' + type + '.',
    slot = prefix + Date.now() + Math.random();
  const box = document.createElement('div');
  box.className = 'recovery7 row';
  root.prepend(box);
  let failed = false;
  function draw() {
    try {
      const ids = Object.keys(localStorage)
        .filter((id) => id.startsWith(prefix) && id !== slot)
        .sort()
        .reverse();
      box.hidden = !ids.length;
      if (box.hidden) {
        box.remove();
        return;
      }
      box.innerHTML =
        '<select class="grow" aria-label="Черновики на устройстве"></select><button type="button" class="small">Восстановить копию</button><button type="button" class="small">Удалить черновик</button>';
      const [menu, load, remove] = box.children;
      for (const id of ids) {
        const d = JSON.parse(localStorage.getItem(id));
        menu.add(new Option('Черновик · ' + d.title + ' · ' + new Date(d.time).toLocaleString('ru'), id));
      }
      load.onclick = () => {
        const d = JSON.parse(localStorage.getItem(menu.value));
        if (!d) return draw();
        if (!confirm('Восстановить черновик вместо текущего содержимого?')) return;
        if (restore(d.data) !== false && !failed) localStorage.removeItem(menu.value);
        draw();
      };
      remove.onclick = () => {
        if (confirm('Удалить этот локальный черновик?')) {
          localStorage.removeItem(menu.value);
          draw();
        }
      };
    } catch {
      box.hidden = true;
    }
  }
  draw();
  return {
    update(data, title) {
      try {
        localStorage.setItem(
          slot,
          JSON.stringify({ data, title: String(title || 'Без названия').slice(0, 50), time: Date.now() }),
        );
        failed = false;
      } catch {
        if (!failed) notify('Черновик недоступен. Сохраните работу вручную.');
        failed = true;
      }
    },
    clear() {
      try {
        localStorage.removeItem(slot);
      } catch {}
    },
  };
}
async function mangoHealth7(root) {
  root.textContent = 'Проверяю состояние…';
  try {
    const h = await api('health-panel');
    if (!root.isConnected) return;
    root.innerHTML = `<div class="row"><h3 class="grow">Состояние Mango</h3><button type="button" class="small">Обновить</button></div>
   <div class="dxStats"><div><small>Библиотека</small><strong>${h.files} / 100</strong>${bytes(h.used)} из 100 МиБ</div>
   <div><small>Сервер</small><strong>${bytes(h.free)}</strong>${h.free < 268435456 ? 'Загрузка отключена' : 'Порог загрузки · 256 МиБ'}</div>
   <div><small>В очереди</small><strong>${h.queued}</strong>Всего задач · ${h.workers}</div></div>
   <p>Модель · ${esc(h.model)} ${h.available ? '' : '(недоступна)'} · Снимков шагов · ${h.captures}</p>
   ${p6Table([['Браузер', 'Состояние'], ...h.nodes.map((n) => [n.name, n.online ? 'В сети' : 'Недоступен'])])}
   <details><summary>Последние обращения к источникам</summary>
   ${p6Table([['Источник', 'Результат', 'Проверка'], ...h.sources.map((s) => [s.name, s.time ? (s.ok ? 'Ответил' : 'Ошибка') : 'Нет данных', s.time ? new Date(s.time * 1000).toLocaleString('ru') : '—'])])}</details>`;
    root.querySelector('button').onclick = () => mangoHealth7(root);
  } catch (err) {
    root.textContent = err.message;
  }
}

function unityDiff7(oldData, newData) {
  function index(info) {
    const rows = info?.assets;
    if (!Array.isArray(rows) || !rows.length || rows.length > 5000)
      throw Error('Выберите два отчёта Mango Unity с GUID и SHA-256.');
    const map = new Map();
    for (const x of rows) {
      if (
        !/^[\da-f]{32}$/i.test(x?.guid) ||
        !Number.isSafeInteger(x.size) ||
        x.size < 0 ||
        typeof x.path !== 'string' ||
        !/^[\da-f]{64}$/i.test(x.sha256)
      )
        throw Error('Проверьте поля GUID, path, size и SHA-256.');
      const id = x.guid.toLowerCase();
      if (map.has(id)) throw Error('Повторяется GUID ' + x.guid);
      map.set(id, x);
    }
    return map;
  }
  const a = index(oldData),
    b = index(newData),
    changes = [];
  const missing = new Map([...a].filter(([k]) => !b.has(k))),
    added = new Map([...b].filter(([k]) => !a.has(k)));
  function match(x, y, byHash = false) {
    const flags = [];
    if (x.path !== y.path) flags.push(byHash ? 'Вероятный перенос по SHA-256' : 'Перенос');
    if (x.sha256 !== y.sha256 || x.size !== y.size) flags.push('Изменение');
    if (!flags.length && byHash) flags.push('Новый GUID');
    if (flags.length) changes.push([flags.join(' + '), x.path, y.path, y.size - x.size]);
  }
  for (const [k, x] of a) if (b.has(k)) match(x, b.get(k));
  const unique = (items) => {
    const hashes = new Map();
    for (const [k, x] of items) hashes.set(x.sha256, hashes.has(x.sha256) ? null : k);
    return hashes;
  };
  const before = unique(missing),
    after = unique(added);
  for (const [hash, k] of before) {
    const dest = after.get(hash);
    if (k && dest) {
      match(missing.get(k), added.get(dest), true);
      missing.delete(k);
      added.delete(dest);
    }
  }
  for (const x of missing.values()) changes.push(['Удалён', x.path, '—', -x.size]);
  for (const x of added.values()) changes.push(['Добавлен', '—', x.path, x.size]);
  const textures = (m) =>
    [...m.values()].reduce(
      (n, x) => n + (x.width || /\.(png|jpe?g|tga|webp)$/i.test(x.path) ? x.size : 0),
      0,
    );
  return {
    summary:
      'Изменений · ' + changes.length + '  /  Текстуры · ' + bytes(textures(a)) + ' → ' + bytes(textures(b)),
    rows: [['Изменение', 'Было', 'Стало', 'Разница, байт'], ...changes],
  };
}
function videoDiff7(a, b, dates, channel) {
  const [from, to, next, end] = dates.map((d) => Date.parse(d));
  if (![from, to, next, end].every(Number.isFinite) || to < from || next <= to || end - next !== to - from)
    throw Error('Укажите два последовательных непересекающихся периода одинаковой длительности.');
  const sets = [a, b].map((x) => x.rows.filter((r) => r.channel === channel));
  if (sets.some((g) => !g.length)) throw Error('Такого канала нет в одной из выборок.');
  const rows = [['Метрика', 'Было', 'Стало', 'Разница']];
  for (const [key, label] of Object.entries({
    views: 'Просмотры',
    watch: 'Часы просмотра',
    subs: 'Подписчики',
    likes: 'Лайки',
    comments: 'Комментарии',
  })) {
    const values = sets.map((group) =>
      group.every((x) => Number.isFinite(x[key])) ? group.reduce((n, x) => n + x[key], 0) : null,
    );
    const [x, y] = values;
    const fmt = (v) => (v == null ? 'Неполные данные' : v.toLocaleString('ru', { maximumFractionDigits: 2 }));
    rows.push([label, fmt(x), fmt(y), x == null || y == null ? '—' : fmt(y - x)]);
  }
  return {
    summary:
      channel +
      ' · ' +
      (1 + (to - from) / 86400000) +
      ' дн. · ' +
      dates.join(' / ') +
      ' · пропущено строк ' +
      (a.skipped + b.skipped),
    rows,
  };
}
function comparisons7(host, unity) {
  host.innerHTML = `<h3>${unity ? 'Сравнение ресурсов' : 'Сравнение периодов канала'}</h3>
 <p>${unity ? 'Два JSON из «Состав пакета». Перенос определяем по GUID или уникальному совпадению SHA-256.' : 'Загрузите выгрузки за два равных периода. Даты задаются вручную. При отсутствии названия канала проверьте, что оба файла относятся к одному каналу.'}</p>
 <div class="p6cols">${['Было', 'Стало'].map((label) => `<div class="column"><label>${label}<input type="file" accept="${unity ? '.json' : '.csv,.zip'}"></label>${unity ? '' : '<label>С<input type="date"></label><label>По<input type="date"></label>'}</div>`).join('')}</div>
 <div class="row"><select aria-label="Канал" hidden></select><button type="button" class="small">Сравнить</button><button type="button" class="small" hidden>Скачать JSON</button></div>
 <div role="status"></div>`;
  const [run, save] = host.querySelectorAll('button'),
    menu = host.querySelector('select'),
    result = host.lastElementChild;
  let seq = 0;
  host.onchange = (e) => {
    seq++;
    result.replaceChildren();
    save.hidden = true;
    if (e.target.type === 'file') {
      menu.hidden = true;
      menu.replaceChildren();
    }
  };
  run.onclick = async () => {
    const n = ++seq;
    save.hidden = true;
    run.disabled = true;
    result.textContent = 'Читаю файлы…';
    try {
      const [a, b] = await Promise.all(
        [...host.querySelectorAll('input[type=file]')].map(async (input) => {
          const f = input.files[0];
          if (!f || f.size > 4000000) throw Error('Нужны два файла до 4 МБ каждый.');
          return unity ? JSON.parse(await f.text()) : binary('creator/csv', f);
        }),
      );
      if (seq !== n || !host.isConnected) return;
      if (!unity && menu.hidden) {
        const channels = a.channels.filter((c) => b.channels.some((t) => t.name === c.name));
        if (!channels.length) throw Error('Общего канала нет.');
        channels.forEach((c) => menu.add(new Option(c.name, c.name)));
        menu.hidden = false;
      }
      const diff = unity
        ? unityDiff7(a, b)
        : videoDiff7(
            a,
            b,
            [...host.querySelectorAll('input[type=date]')].map((i) => i.value),
            menu.value,
          );
      result.innerHTML =
        '<p>' +
        esc(diff.summary) +
        '</p>' +
        p6Table(diff.rows.slice(0, 201)) +
        (diff.rows.length > 201 ? 'Первые 200 строк. Полный список в JSON.' : '');
      save.hidden = false;
      save.onclick = () =>
        mvDownload(JSON.stringify(diff, null, 2), 'Mango-comparison.json', 'application/json');
    } catch (err) {
      if (n === seq) result.textContent = err.message;
    } finally {
      run.disabled = false;
    }
  };
}
