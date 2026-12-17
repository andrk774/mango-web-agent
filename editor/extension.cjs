'use strict';
const v = require('vscode'),
  { request } = require('./client.cjs');
const config = () => v.workspace.getConfiguration('mangoCode');
const languages = [
  'python',
  'csharp',
  'javascript',
  'typescript',
  'javascriptreact',
  'typescriptreact',
  'java',
  'kotlin',
  'cpp',
  'c',
  'rust',
  'go',
  'swift',
  'ruby',
  'lua',
  'php',
  'html',
  'css',
  'sql',
];
const supported = (doc) =>
  v.workspace.isTrusted && doc.uri.scheme === 'file' && languages.includes(doc.languageId);
function payload(doc, range, task) {
  const text = doc.getText(),
    start = doc.offsetAt(range.start),
    end = doc.offsetAt(range.end);
  return {
    file: require('node:path').basename(doc.fileName),
    prefix: text.slice(Math.max(0, start - 3500), start),
    suffix: text.slice(end, end + 1300),
    selected: text.slice(start, end),
    task,
  };
}
function activate(ctx) {
  const provider = {
    async provideInlineCompletionItems(doc, pos, context, token) {
      if (!supported(doc) || !config().get('enabled') || !doc.getText().trim()) return [];
      const version = doc.version;
      const abort = new AbortController();
      const cancel = token.onCancellationRequested(() => abort.abort());
      const timer = setTimeout(() => abort.abort(), 60000);
      try {
        await new Promise((r) => setTimeout(r, 650));
        if (token.isCancellationRequested || doc.version !== version) return [];
        const range = new v.Range(pos, pos);
        const text = await request(payload(doc, range, 'line'), config().get('port'), abort.signal);
        return text && !token.isCancellationRequested && doc.version === version
          ? [new v.InlineCompletionItem(text, range)]
          : [];
      } catch {
        return [];
      } finally {
        clearTimeout(timer);
        cancel.dispose();
      }
    },
  };
  ctx.subscriptions.push(
    v.languages.registerInlineCompletionItemProvider(
      languages.map((language) => ({ scheme: 'file', language })),
      provider,
    ),
  );
  for (const [cmd, task] of [
    ['complete', 'function'],
    ['fix', 'fix'],
  ]) {
    ctx.subscriptions.push(
      v.commands.registerCommand('mangoCode.' + cmd, async () => {
        const editor = v.window.activeTextEditor;
        if (!editor || !supported(editor.document))
          return v.window.showWarningMessage('Выберите исходный файл доверенного проекта.');
        const doc = editor.document,
          version = doc.version;
        const target =
          task === 'fix' ? editor.selection : new v.Range(editor.selection.active, editor.selection.active);
        if (task === 'fix' && (target.isEmpty || doc.getText(target).length > 4000))
          return v.window.showWarningMessage('Выделите до 4 000 знаков.');
        try {
          const answer = await request(
            payload(doc, target, task),
            config().get('port'),
            AbortSignal.timeout(180000),
          );
          if (!answer) return v.window.showInformationMessage('Нет предложений.');
          if (
            (await v.window.showInformationMessage(
              'Предложение Mango Code',
              { modal: true, detail: answer },
              'Применить',
            )) !== 'Применить'
          )
            return;
          if (doc.version !== version || editor.document !== doc || v.window.activeTextEditor !== editor)
            return v.window.showWarningMessage('Документ изменился. Запросите подсказку снова.');
          await editor.edit((e) => e.replace(target, answer));
        } catch (err) {
          v.window.showErrorMessage('Проверьте локальный сервер Mango. ' + err.message);
        }
      }),
    );
  }
}
module.exports = { activate };
