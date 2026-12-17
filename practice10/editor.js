'use strict';
// Self-contained, injected only on a user action, never on page load.
function mangoEditor(op, code, expected) {
  const target = new URL(location.href);
  const site = target.protocol === 'https:' && /(^|\.)hh\.ru$/i.test(target.hostname);
  const mango =
    (['localhost', '127.0.0.1'].includes(target.hostname) ||
      (target.protocol === 'https:' && target.hostname.endsWith('--preview.chatgpt.site'))) &&
    target.pathname === '/agent/';
  const fail = (message) => ({ error: message });
  if (op === 'take' && mango) {
    if (document.querySelector('#b10-result[data-code="false"]'))
      return fail('Нужен ответ с выбранным языком без предупреждения о проверке.');
    const node = document.querySelector('#b10-result[data-code="true"],textarea#src7');
    const value = node?.value ?? node?.textContent;
    if (!value?.trim() || value.length > 30000)
      return fail('Откройте короткий ответ с выбранным языком в ИИ-центре или файл в Mango Code.');
    return { value };
  }
  if (!site || !code?.trim() || code.length > 30000)
    return fail('Откройте задание на hh.ru и проверьте код.');
  const visible = (el) =>
    el?.isConnected &&
    el.getClientRects().length > 0 &&
    getComputedStyle(el).visibility === 'visible' &&
    !el.closest('[hidden],[inert],[aria-hidden="true"]');
  const norm = (s) => s.replace(/\r\n?/g, '\n');
  const editors = [];
  for (const e of window.monaco?.editor?.getEditors?.() || []) {
    const node = e.getDomNode();
    if (visible(node) && !e.getRawOptions?.().readOnly && e.getModel())
      editors.push({ node, type: 'Monaco', get: () => e.getValue(), set: (v) => e.setValue(v) });
  }
  for (const node of document.querySelectorAll('.CodeMirror')) {
    const cm = node.CodeMirror;
    if (visible(node) && cm && !cm.getOption('readOnly'))
      editors.push({ node, type: 'CodeMirror', get: () => cm.getValue(), set: (v) => cm.setValue(v) });
  }
  for (const node of document.querySelectorAll('.cm-editor .cm-content[contenteditable="true"]')) {
    const view = node.cmView?.view;
    if (visible(node) && view?.state?.doc && view.dispatch)
      editors.push({
        node,
        type: 'CodeMirror 6',
        get: () => view.state.doc.toString(),
        set: (v) => view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: v } }),
      });
  }
  for (const node of document.querySelectorAll('textarea')) {
    if (
      !visible(node) ||
      node.disabled ||
      node.readOnly ||
      node.closest('.CodeMirror,.monaco-editor,.cm-editor,.ace_editor')
    )
      continue;
    const tag = [
      node.name,
      node.id,
      node.getAttribute('data-qa'),
      node.getAttribute('aria-label'),
      node.placeholder,
      node.closest('[data-qa]')?.getAttribute('data-qa'),
    ].join(' ');
    if (
      !/(source.?code|solution|code.editor|код решения|исходный код|редактор кода|(?:^|\s)code(?:$|\s))/i.test(
        tag,
      )
    )
      continue;
    editors.push({
      node,
      type: 'Поле кода',
      get: () => node.value,
      set: (v) => {
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(node, v);
        node.dispatchEvent(new Event('input', { bubbles: true }));
        node.dispatchEvent(new Event('change', { bubbles: true }));
      },
    });
  }
  if (editors.length !== 1)
    return fail('Нужен один видимый редактор кода. Если редактор не поддерживается, вставьте код вручную.');
  const editor = editors[0];
  const heading = document.querySelector('h1,[data-qa="task-title"]')?.innerText || document.title;
  const matches = () => norm(editor.get()) === norm(code);
  if (op === 'fill') {
    if (!matches()) editor.set(code);
    return { type: editor.type };
  }
  if (!matches()) return fail('Текст в редакторе отличается. Отправка отменена.');
  const buttons = [...document.querySelectorAll('button,[role="button"],input[type="submit"]')].filter(
    (el) => {
      if (!visible(el) || el.disabled || el.getAttribute('aria-disabled') === 'true') return false;
      const text = (el.innerText || el.value || el.getAttribute('aria-label') || '')
        .trim()
        .replace(/\s+/g, ' ');
      return (
        /^(отправить решение|отправить на проверку|сдать решение|submit solution)$/i.test(text) ||
        (/^(отправить|submit)$/i.test(text) &&
          /solution|code-submit|submit-code/i.test(el.getAttribute('data-qa') || ''))
      );
    },
  );
  if (buttons.length !== 1)
    return fail('Код вставлен. Однозначную кнопку отправки найти не удалось. Проверьте страницу вручную.');
  const button = buttons[0];
  const stamp = JSON.stringify([
    location.href,
    heading,
    editor.type,
    button.innerText,
    button.getAttribute('data-qa'),
    document.querySelector('[data-qa*="language"],select[name="language"]')?.value || '',
  ]);
  if (op === 'verify') return { stamp, heading: heading.slice(0, 135), type: editor.type };
  if (op !== 'submit' || !expected || stamp !== expected || !matches())
    return fail('Страница изменилась. Проверьте задачу заново.');
  button.click();
  return { clicked: true };
}
