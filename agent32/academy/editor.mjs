import { EditorView, keymap, lineNumbers, highlightActiveLine, drawSelection } from '@codemirror/view';
import { EditorState } from '@codemirror/state';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { StreamLanguage, bracketMatching, syntaxHighlighting, HighlightStyle, indentUnit } from '@codemirror/language';
import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
import { tags as t } from '@lezer/highlight';
import { python } from '@codemirror/lang-python';
import { javascript } from '@codemirror/lang-javascript';
import { sql, SQLite } from '@codemirror/lang-sql';

const typedLanguage = StreamLanguage.define({
  startState: () => ({block:false}),
  token(s,state) {
    if (state.block || s.match('/*')) {
      state.block = true;
      if (s.skipTo('*/'.charAt(0))) {
        while (!s.eol()) {
          if (s.match('*/')) {state.block=false;break;}
          s.next();
        }
      } else s.skipToEnd();
      return 'comment';
    }
    if (s.eatSpace()) return null;
    if (s.match(/^\/\/.*/)) return 'comment';
    if (s.match(/^(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')/)) return 'string';
    if (s.match(/^(?:int|float|double|bool|boolean|long|char|string|public|static|class|new|void|var|for|foreach|range|break|continue|return|func|function|if|else|while|import|package|switch|case|true|false|const|null|auto|using|vector)\b/)) return 'keyword';
    if (s.match(/^\d+(\.\d+)?/)) return 'number';
    if (s.match(/^[$\w]+/)) return 'variableName';
    s.next();
    return 'operator';
  }
});
const palette = HighlightStyle.define([
  { tag: t.keyword, color: '#c4a6ff' },
  { tag: [t.number, t.bool, t.null], color: '#ffb778' },
  { tag: [t.function(t.variableName), t.definition(t.variableName)], color: '#81d6ff' },
  { tag: [t.string, t.regexp], color: '#7fe7c8' },
  { tag: t.comment, color: '#97a5c5', fontStyle: 'italic' },
  { tag: t.operator, color: '#f2ade4' },
]);
export function editor(parent, lang, doc, onChange, run, assist) {
  const view = new EditorView({
    parent,
    doc,
    extensions: [
      { py: python, js: javascript, sql: () => sql({ dialect: SQLite }) }[lang]?.() ?? typedLanguage,
      lineNumbers(),
      highlightActiveLine(),
      drawSelection(),
      bracketMatching(),
      history(),
      closeBrackets(),
      EditorState.tabSize.of(4),
      indentUnit.of(lang === 'py' ? '    ' : '  '),
      syntaxHighlighting(palette),
      EditorView.lineWrapping,
      EditorView.contentAttributes.of({
        'aria-label': 'Редактор решения',
        spellcheck: 'false',
        autocorrect: 'off',
        autocapitalize: 'off',
      }),
      EditorView.theme(
        {
          '&': { backgroundColor: '#141b30', color: '#e7edff' },
          '.cm-gutters': { backgroundColor: '#141b30', color: '#8591b1', border: 'none', paddingLeft: '8px' },
          '.cm-scroller': {
            fontFamily: '"SFMono-Regular",Consolas,"Liberation Mono",monospace',
            lineHeight: '1.75',
          },
          '.cm-content': { padding: '16px 0', caretColor: '#fff' },
          '.cm-line': { padding: '0 13px' },
          '.cm-cursor': { borderLeftColor: '#fff' },
          '.cm-activeLine': { backgroundColor: '#ffffff09' },
          '&.cm-focused .cm-selectionBackground, .cm-selectionBackground': {
            backgroundColor: '#424e76 !important',
          },
        },
        { dark: true },
      ),
      EditorState.changeFilter.of((tr) => tr.newDoc.length <= 16000),
      EditorView.updateListener.of((v) => {
        if (v.docChanged) onChange(v.state.doc.toString());
      }),
      keymap.of([
        {
          key: 'Mod-Enter',
          run: () => {
            run();
            return true;
          },
        },
        {
          key: 'Ctrl-Space',
          run: () => {
            assist?.();
            return true;
          },
        },
        ...closeBracketsKeymap,
        ...defaultKeymap,
        ...historyKeymap,
        indentWithTab,
      ]),
    ],
  });
  return {
    destroy: () => view.destroy(),
    focus: () => view.focus(),
    selection: () => view.state.selection.main,
    replace: (from, to, insert) => {
      view.dispatch({
        changes: { from, to, insert },
        selection: { anchor: from + insert.length },
        scrollIntoView: true,
      });
      view.focus();
    },
  };
}
