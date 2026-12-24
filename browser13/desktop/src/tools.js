import {EditorView,basicSetup} from 'codemirror';
import {oneDark} from '@codemirror/theme-one-dark';
import {javascript} from '@codemirror/lang-javascript';
import {html} from '@codemirror/lang-html';
import {css} from '@codemirror/lang-css';
import {python} from '@codemirror/lang-python';
import {markdown} from '@codemirror/lang-markdown';
import {json} from '@codemirror/lang-json';
import {Terminal} from '@xterm/xterm';
import {FitAddon} from '@xterm/addon-fit';

export function tools(call,notify){
  const $=id=>document.getElementById(id);
  let editor,dirty=false,file='main.js',term,fit,running=false;
  function name(){ $('fileName').textContent=(dirty?'●  ':'')+file; }
  function modified(v){if(v!==dirty){dirty=v;name();call('dirty',v);}}
  function load(doc){
    editor?.destroy();file=doc.name;modified(false);name();
    const ext=file.split('.').pop().toLowerCase();
    const syntax=({py:python,html,htm:html,css,json,md:markdown,js:javascript,cjs:javascript,mjs:javascript,jsx:()=>javascript({jsx:true}),ts:()=>javascript({typescript:true}),tsx:()=>javascript({typescript:true,jsx:true})});
    const language=Object.hasOwn(syntax,ext)?syntax[ext]():[];
    editor=new EditorView({parent:$('code'),doc:doc.text,extensions:[basicSetup,oneDark,language,EditorView.updateListener.of(v=>{if(v.docChanged)modified(true);})]});
    editor.focus();
  }
  const blank=()=>({name:'main.js',text:''});
  const text=()=>editor?.state.doc.toString()||'';
  async function fileAction(action){
    if(action==='openDoc'||action==='newDoc'){
      if(dirty&&!confirm('Отбросить несохранённые изменения в редакторе?'))return;
      const doc=await call(action);
      if(doc||action==='newDoc')load(doc||blank());
    }else if(editor){
      const before=text();
      const saved=await call('saveDoc',{text:before,as:action==='saveAs'});
      if(saved){file=saved;modified(before!==text());name();notify('Файл сохранён');}
    }
  }
  function size(){
    if(!term||!$('term').offsetWidth)return;
    fit.fit();if(running)call('termSize',{cols:term.cols,rows:term.rows});
  }
  async function shell(){
    if(!term){
      term=new Terminal({fontSize:14,fontFamily:'Consolas, monospace',cursorBlink:true,theme:{background:'#21252d',foreground:'#e3e7e8'},allowProposedApi:false,scrollback:5000});
      fit=new FitAddon();term.loadAddon(fit);term.open($('term'));
      term.onData(s=>{if(running)call('termInput',s);});
      new ResizeObserver(size).observe($('term'));
    }
    if(!running){await call('startShell');running=true;}
    size();term.focus();
  }
  function exit(){
    running=false;
    term?.writeln('\r\nСеанс завершён.');
  }
  return {text,fileAction,exit,shell,output:s=>term?.write(s),editor:()=>{if(!editor)load(blank());else editor.focus();}};
}
