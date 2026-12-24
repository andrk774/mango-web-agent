'use strict';
const $ = (id) => document.getElementById(id);
let tab, prepared;
function reset() {
  prepared = null;
  $('accept').checked = false;
  $('review').hidden = true;
  $('send').disabled = true;
}
function tell(text) {
  $('note').textContent = text;
}
async function run(op, doc, stamp) {
  const active = (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
  if (active.id !== tab.id || active.url !== tab.url)
    throw Error('Вкладка изменилась. Откройте расширение заново.');
  const target = doc ? { tabId: tab.id, documentIds: [doc] } : { tabId: tab.id };
  const [r] = await chrome.scripting.executeScript({
    target,
    world: 'MAIN',
    func: mangoEditor,
    args: [op, op === 'take' ? '' : $('code').value, stamp || ''],
  });
  if (!r?.result || r.result.error) throw Error(r?.result?.error || 'Нет доступа к редактору.');
  return { ...r.result, doc: r.documentId };
}
function action(id, fn) {
  $(id).onclick = async () => {
    $(id).disabled = true;
    try {
      await fn();
    } catch (e) {
      reset();
      tell(e.message + ' Проверьте страницу перед повтором.');
    } finally {
      if (id !== 'send') $(id).disabled = false;
    }
  };
}
async function openTab() {
  tab = (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
  const u = new URL(tab.url);
  const hh = u.protocol === 'https:' && /(^|\.)hh\.ru$/.test(u.hostname);
  const mango =
    u.pathname === '/agent/' &&
    (['localhost', '127.0.0.1'].includes(u.hostname) || u.hostname.endsWith('--preview.chatgpt.site'));
  $('where').textContent = hh
    ? 'Редактор на ' + u.hostname
    : mango
      ? 'Возьмите решение и откройте это расширение на странице задачи hh.ru.'
      : 'Откройте ИИ-центр Mango или задачу на hh.ru.';
  $('take').hidden = !mango;
  $('fill').hidden = !hh;
  $('code').value = (await chrome.storage.session.get('solution')).solution || '';
  $('code').oninput = () => {
    reset();
    tell('Код изменён. Для отправки вставьте его заново.');
  };
  action('clear', async () => {
    reset();
    $('code').value = '';
    await chrome.storage.session.remove('solution');
    tell('Копия удалена из расширения.');
  });
  action('take', async () => {
    reset();
    $('code').value = '';
    await chrome.storage.session.remove('solution');
    const { value } = await run('take');
    $('code').value = value;
    await chrome.storage.session.set({ solution: value });
    tell('Код сохранён в расширении до закрытия браузера.');
  });
  action('fill', async () => {
    reset();
    if (!$('code').value.trim()) return tell('Добавьте решение.');
    if (!confirm('Заменить содержимое редактора на hh.ru этим кодом?')) return;
    const text = $('code').value;
    const r = await run('fill');
    await new Promise((resolve) => setTimeout(resolve, 400));
    const checked = await run('verify', r.doc);
    if ($('code').value !== text) throw Error('Проверьте изменения.');
    prepared = { ...checked, text };
    tell('Код совпадает · ' + checked.type + ' · ' + checked.heading);
    $('review').hidden = false;
  });
  $('accept').onchange = () => {
    $('send').disabled = !prepared || !$('accept').checked;
  };
  action('send', async () => {
    const p = prepared;
    if (!p || p.text !== $('code').value || !$('accept').checked) return;
    reset();
    const result = await run('submit', p.doc, p.stamp);
    if (result.clicked) {
      await chrome.storage.session.remove('solution');
      tell('Нажата кнопка отправки. Проверьте ответ и результат на hh.ru. Повторной отправки не будет.');
    }
  });
}
openTab().catch(() => tell('Откройте расширение на странице Mango или hh.ru.'));
