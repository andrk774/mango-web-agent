'use strict';
// Keep only coarse event categories, timestamps and counts. No URLs or stack traces.
const mango8 = (() => {
  let log = [],
    panel;
  function record(kind) {
    const date = new Date().toLocaleTimeString('ru');
    log.unshift({ date, kind });
    log = log.slice(0, 40);
    refresh();
  }
  function refresh() {
    if (!panel?.isConnected) return;
    panel.querySelector('[data-events]').innerHTML = log.length
      ? log.map((l) => `<div class="rt-line"><span>${esc(l.date)}</span>${esc(l.kind)}</div>`).join('')
      : 'В этой вкладке ошибок пока нет.';
  }
  window.addEventListener('error', () => record('Ошибка страницы'));
  window.addEventListener('unhandledrejection', () => record('Необработанная ошибка операции'));
  window.addEventListener('offline', () => record('Соединение прервано'));
  function dashboard(parent) {
    panel = document.createElement('details');
    panel.className = 'n8 panel';
    parent.after(panel);
    panel.innerHTML = `<summary>Журнал ошибок и автономный режим</summary>
      <p>До 40 событий этой вкладки без содержимого запросов. После перезагрузки журнал очищается.</p>
      <div data-events></div><div class="row"><button type="button" class="small" data-save>Скачать</button>
      <button type="button" class="small" data-clear>Очистить</button></div>
      <a href="offline3211.html" download="Mango-Web-Agent-32.1.1.html">Скачать анализ файлов без сети</a> · <a href="router-offline.html" download="Mango-Offline.html">Скачать автономные Router, Android и Office</a>`;
    panel.querySelector('[data-save]').onclick = () =>
      mvDownload(JSON.stringify(log, null, 2), 'Mango-events.json', 'application/json');
    panel.querySelector('[data-clear]').onclick = () => {
      log = [];
      refresh();
    };
    refresh();
  }
  function updates(items) {
    const details = document.createElement('details');
    details.className = 'n8 panel';
    const mine = items.filter((x) => x.action);
    details.innerHTML = `<summary>Обновления и автономные инструменты</summary>
    <p>Встроенные плагины обновляются вместе с Mango. Для своих шаблонов выберите JSON новой версии и проверьте изменения перед подтверждением.</p>
    <div class="row">${p6Button('install', 'Обновить из JSON')}<button type="button" class="small" data-versions>Список версий</button>
    <a href="offline3211.html" download="Mango-Web-Agent-32.1.1.html">Скачать анализ файлов без сети</a> · <a href="router-offline.html" download="Mango-Offline.html">Скачать Router, Android и Office</a></div>
    ${mine.map((x) => `<div class="rt-line"><span>${esc(x.name)} · ${esc(x.version)}</span>${p6Button('open', 'Открыть', x.id)}</div>`).join('')}`;
    document.querySelector('#p6grid').after(details);
    details.querySelector('[data-versions]').onclick = () =>
      mvDownload(
        JSON.stringify(
          items.map(({ id, name, version }) => ({ id, name, version })),
          null,
          2,
        ),
        'Mango-versions.json',
        'application/json',
      );
  }
  return { record, dashboard, updates };
})();
