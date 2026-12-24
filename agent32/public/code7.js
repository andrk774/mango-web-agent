'use strict';
function mangoCode7(root, pageFiles) {
  const panel = document.createElement('section');
  panel.id = 'code7';
  panel.className = 'panel column';
  panel.innerHTML = `<div class="row"><h2 class="grow">Mango Code</h2>
 <span class="model7" id="model7">Модель Mango</span>
 <button type="button" class="small" data-p6="mode" data-key="integrations">Выбор модели</button></div>
 <div class="row"><button id="add7" class="small">+ Файл</button><button id="import7" class="small">Открыть файлы</button>
 <input hidden type="file" id="files7" multiple accept=".py,.cs,.js,.ts,.tsx,.kt,.java,.cpp,.c,.rs,.go,.html,.css,.jsx,.sql,.swift,.lua,.php,.rb,.h,.mango">
 <button class="small" id="save7">Скачать файл</button><button class="small" id="project7">Скачать проект</button>
 <button class="small" id="undo7" disabled>Отменить правку ИИ</button></div>
 <div class="code7space"><div id="tabs7" class="row"></div><div class="editor7"><div aria-hidden="true" id="lines7"></div>
 <div class="area7"><pre id="ghost7" aria-hidden="true" hidden></pre><textarea aria-label="Исходный код" maxlength="90000" autocorrect="off" autocapitalize="off" autocomplete="off" spellcheck="false" wrap="off" id="src7"></textarea></div></div>
 <div class="row foot7"><span id="pos7" class="grow"></span><span id="state7" role="status"></span></div></div>
 <div class="row"><button id="line7" class="primary">Дополнить</button><button id="func7" class="small">Функция</button>
 <button id="check7" class="small">Проверить Python</button><button id="fix7" class="small">Исправить</button><label class="row"><input type="checkbox" id="auto7" checked> Автоподсказки</label></div>
 <div id="preview7" hidden><div class="row"><b id="proposal7" class="grow"></b><button id="accept7" class="primary">Принять · Tab</button>
 <button id="reject7" class="small">Отклонить · Esc</button></div><div id="diff7"></div></div>
 <div class="row" id="task7"><input id="prompt7" class="grow" aria-label="Задание для ИИ" placeholder="Например, напиши функцию сложения двух чисел" maxlength="600">
 <button type="button" class="primary" id="create7">Написать код</button>
 <button type="button" class="small" id="example7">Пример</button></div>
 <small>ИИ предложит новый код для текущего файла. Сначала проверьте результат. Ctrl + Enter — написать код.</small>
 <div class="row"><select aria-label="Область изменений" id="scope7"><option value="one">Выделение или файл</option><option value="all">Все файлы</option></select><button class="small" id="edit7">Предложить правки</button></div>
 <output hidden id="checkResult7"></output><small><a href="MANGO7_RU.md" target="_blank" rel="noopener">Руководство</a> · <a href="editor-guide.md" target="_blank" rel="noopener">VS Code и LSP</a></small>
 <small>Ctrl + пробел — подсказка. Выделите код для исправления. Модель на сервере Mango видит фрагменты открытых файлов. Черновики сохраняются в этом браузере. Не добавляйте секреты.</small>`;
  root.prepend(panel);
  const topRow=panel.firstElementChild;
  const task=panel.querySelector('#task7');
  topRow.after(task,task.nextElementSibling);
  const el = (k) => panel.querySelector('#' + k + '7'),
    src = el('src');
  let files = [{ name: 'main.py', text: 'def add(a, b):\n    return a + ' }],
    index = 0,
    rev = 0,
    dirty = false,
    undo = null,
    timer,
    changes = [],
    controller;
  const current = () => files[index],
    status = (text) => (el('state').textContent = text);
  const validName = (name) =>
    typeof name === 'string' &&
    /^[\p{L}\d_ .()+-]{1,90}\.(py|js|ts|cs|kt|java|cpp|c|h|rs|go|html|css|tsx|jsx|sql|swift|lua|php|rb)$/iu.test(
      name,
    );
  const allowed = (list) =>
    Array.isArray(list) &&
    list.length > 0 &&
    list.length <= 12 &&
    list.every(
      (f) =>
        validName(f?.name) &&
        (f.path === undefined || (typeof f.path === 'string' && f.path.length <= 420)) &&
        typeof f.text === 'string' &&
        f.text.length <= 90000 &&
        !f.text.includes('\0'),
    ) &&
    new Set(list.map((x) => x.name.toLowerCase())).size === list.length;
  const explorer = document.createElement('details');
  explorer.className = 'index9';
  explorer.innerHTML = `<summary>Индекс проекта</summary><div class="column">
  <small>Локальный поиск по 500 исходникам до 8 МиБ суммарно. В контекст модели попадают только открытые вкладки. Выбирайте папку без секретов.</small>
  <input type="file" multiple webkitdirectory id="folder9" aria-label="Папка исходников">
  <input type="search" id="query9" aria-label="Поиск по проекту" placeholder="Файл, класс, функция или строка">
  <small role="status" id="summary9"></small><div id="indexList9"></div></div>`;
  panel.querySelector('.code7space').before(explorer);
  let sourceIndex = [],
    scan = 0;
  const searchIndex = () => {
    const q = $('query9').value.trim().toLowerCase(),
      list = $('indexList9');
    list.replaceChildren();
    let n = 0;
    for (const file of sourceIndex) {
      const open = files.find((f) => f.sourceId === file.sourceId);
      const text = open?.text ?? file.text;
      const pos = q ? text.toLowerCase().indexOf(q) : -1;
      if (pos < 0 && !file.path.toLowerCase().includes(q)) continue;
      if (++n > 40) continue;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'small';
      button.textContent =
        file.path +
        (pos < 0
          ? ''
          : ' · ' +
            text.slice(0, pos).split('\n').length +
            '\n' +
            text.slice(Math.max(text.lastIndexOf('\n', pos - 1) + 1, pos - 45), pos + 75).split('\n')[0]);
      button.onclick = () => {
        let ix = files.findIndex((f) => f.sourceId === file.sourceId);
        if (ix < 0) {
          let name = file.name,
            suffix = 1;
          const extension = name.slice(name.lastIndexOf('.'));
          while (files.some((x) => x.name.toLowerCase() === name.toLowerCase()))
            name = file.name.split('.').slice(0, -1).join('.').slice(0, 80) + '_' + ++suffix + extension;
          const next = [...files, { ...file, name }];
          if (!allowed(next)) return notify('Открыто до 12 вкладок. Сохраните проект, чтобы продолжить.');
          ix = files.length;
          files = next;
          undo = null;
        }
        invalidate();
        index = ix;
        show();
        record();
        src.focus();
        if (pos >= 0) {
          src.setSelectionRange(pos, pos + q.length);
          src.scrollTop = Math.max(
            0,
            (text.slice(0, pos).split('\n').length - 4) *
              (parseFloat(getComputedStyle(src).lineHeight) || 20),
          );
          position();
        }
      };
      list.append(button);
    }
    $('summary9').textContent =
      `В индексе · ${sourceIndex.length}   /   совпадений · ${n}${n > 40 ? '   /   показаны первые 40' : ''}`;
  };
  $('query9').oninput = searchIndex;
  $('folder9').onchange = async (e) => {
    const id = ++scan,
      collected = [];
    let used = 0;
    const picked = Array.from(e.target.files);
    $('summary9').textContent = 'Индексируем…';
    try {
      for (const f of picked) {
        if (!root.isConnected || scan !== id) return;
        if (collected.length === 500) break;
        const path = f.webkitRelativePath || f.name;
        if (
          !validName(f.name) ||
          path.length > 420 ||
          path
            .split('/')
            .some((k) =>
              /^(?:\.|node_modules$|dist$|build$|target$|vendor$|library$|temp$|obj$|bin$|venv$)|(?:secrets?|credentials?|password|privatekey)/i.test(
                k,
              ),
            ) ||
          f.size > 360000 ||
          used + f.size > 8388608
        )
          continue;
        const text = (await f.text()).replace(/\r\n?/g, '\n');
        if (text.length > 90000 || text.includes('\x00')) continue;
        // A relative path can recur in a different picked folder. Symbols stay out of saved projects.
        collected.push({ path, name: f.name, text, sourceId: Symbol() });
        used += f.size;
      }
      if (root.isConnected && scan === id) {
        sourceIndex = collected;
        searchIndex();
      }
    } catch (err) {
      notify('Не удалось прочитать выбранную папку.');
    }
  };

  const recovery = recovery7(panel, 'code', (data) => {
    if (!allowed(data)) {
      notify('Некорректный проект.');
      return false;
    }
    files = data;
    index = 0;
    undo = null;
    show();
    record();
  });
  function invalidate() {
    ++rev;
    clearTimeout(timer);
    controller?.abort();
    changes = [];
    el('ghost').hidden = true;
    el('preview').hidden = true;
    el('checkResult').hidden = true;
    el('create').disabled=false;
    el('create').textContent='Написать код';
    status('');
  }
  function record() {
    dirty = true;
    recovery.update(files, current().name);
    el('undo').disabled = !undo;
  }
  function position() {
    const s = src.value.slice(0, src.selectionStart);
    el('pos').textContent = `Стр. ${s.split('\n').length} · Столб. ${s.length - s.lastIndexOf('\n')}`;
  }
  function lineNos() {
    el('lines').textContent = Array.from({ length: src.value.split('\n').length }, (_, i) => i + 1).join(
      '\n',
    );
    el('lines').scrollTop = src.scrollTop;
    position();
  }
  function show() {
    invalidate();
    src.value = current().text;
    el('check').hidden=!current().name.toLowerCase().endsWith('.py');
    src.setSelectionRange(src.value.length, src.value.length);
    el('tabs').replaceChildren();
    files.forEach((f, i) => {
      const b = document.createElement('button');
      b.textContent = f.name;
      b.setAttribute('aria-pressed', i === index);
      b.onclick = () => {
        index = i;
        show();
      };
      el('tabs').append(b);
    });
    el('undo').disabled = !undo;
    lineNos();
  }
  function schedule() {
    if (el('auto').checked && src.selectionStart === src.selectionEnd && src.value.trim())
      timer = setTimeout(() => suggest('line'), 1150);
  }
  src.oninput = () => {
    invalidate();
    current().text = src.value;
    undo = null;
    record();
    lineNos();
    schedule();
  };
  src.onscroll = () => {
    el('lines').scrollTop = src.scrollTop;
    el('ghost').scrollTop = src.scrollTop;
    el('ghost').scrollLeft = src.scrollLeft;
  };
  src.onselect = () => {
    position();
    if (src.selectionStart !== src.selectionEnd) invalidate();
  };
  src.onclick = () => {
    invalidate();
    position();
  };
  src.onkeyup = position;
  el('auto').onchange = () => {
    invalidate();
    schedule();
  };
  el('prompt').oninput = invalidate;
  el('prompt').onkeydown = e => {
    if (e.key==='Enter' && (e.ctrlKey||e.metaKey) && !e.isComposing) {
      e.preventDefault();
      el('create').click();
    }
  };
  el('example').onclick=()=>{
    invalidate();
    el('prompt').value='Напиши функцию add(a, b), которая возвращает сумму двух чисел. Только функция.';
    el('prompt').focus();
  };
  el('check').onclick=async()=>{
    const text=current().text, id=rev;
    const box=el('checkResult');
    if(!text.trim()||text.length>30000)return notify('Введите код Python до 30 000 символов.');
    try{
      const r=await api('plugins/developer/python-syntax',{text});
      if(id!==rev||text!==current().text)return;
      box.textContent=r.valid?'Синтаксис Python в порядке. Код не запускался.':
        'Строка '+r.line+', позиция '+(r.column||1)+' · '+r.message;
      box.hidden=false;
    }catch(err){notify(err.message)}
  };
  el('scope').onchange = invalidate;
  el('add').onclick = () => {
    const name = prompt('Имя файла с расширением', 'helper.py')?.trim();
    if (!name) return;
    const next = [...files, { name, text: '' }];
    if (!allowed(next)) return notify('Проверьте имя, расширение и повторы. До 12 файлов.');
    files = next;
    index = files.length - 1;
    undo = null;
    show();
    record();
    src.focus();
  };
  el('import').onclick = () => el('files').click();
  el('files').onchange = async (e) => {
    const list = [...e.target.files];
    e.target.value = '';
    if (!list.length) return;
    invalidate();
    const id = rev;
    try {
      const project = list.length === 1 && list[0].name.endsWith('.mango');
      if (list.length > 12 || list.some((f) => f.size > (project ? 4500000 : 360000)))
        throw Error('До 12 файлов по 90 000 знаков.');
      const batch = project
        ? JSON.parse(await list[0].text()).files
        : await Promise.all(
            list.map(async (f) => ({ name: f.name, text: (await f.text()).replace(/\r\n?/g, '\n') })),
          );
      if (!allowed(batch))
        throw Error('Нужны разные имена с расширением кода и текст UTF-8 до 90 000 знаков.');
      if (id !== rev || !root.isConnected) return;
      const append =
        !project &&
        dirty &&
        !batch.some((f) => files.some((x) => f.name.toLowerCase() === x.name.toLowerCase()));
      if (append && files.length + batch.length > 12) throw Error('Допустимо до 12 файлов.');
      if (!append && dirty && !confirm('Заменить текущий проект? Скачайте его перед заменой.')) return;
      index = append ? files.length : 0;
      files = append ? [...files, ...batch] : batch;
      undo = null;
      show();
      record();
    } catch (err) {
      notify(err.message);
    }
  };
  el('save').onclick = () => mvDownload(current().text, current().name, 'text/plain');
  el('project').onclick = () => {
    mvDownload(JSON.stringify({ version: 1, files }, null, 2), 'Mango-Code.mango', 'application/json');
    recovery.clear();
    dirty = false;
    status('Проект передан браузеру');
  };
  function preview() {
    const first = changes[0];
    if (
      changes.length === 1 &&
      !first.old &&
      !first.base.slice(first.a).split('\n')[0] &&
      !first.next.includes('\n')
    ) {
      const ghost = el('ghost'),
        before = document.createElement('span');
      before.textContent = first.base.slice(0, first.a);
      ghost.replaceChildren(before, document.createTextNode(first.next));
      ghost.hidden = false;
      src.onscroll();
    }
    el('preview').hidden = false;
    el('proposal').textContent = 'Предложение · ' + changes.length + ' из ' + files.length;
    el('diff').replaceChildren();
    for (const change of changes) {
      const box = document.createElement('div');
      box.innerHTML =
        '<label class="row"><input type="checkbox" checked><strong></strong></label><pre class="old7"></pre><pre class="new7"></pre>';
      box.querySelector('strong').textContent = files[change.i].name;
      const old = box.querySelector('.old7');
      old.hidden = !change.old;
      old.textContent = change.old;
      box.querySelector('.new7').textContent = change.next;
      change.checked = box.querySelector('input');
      el('diff').append(box);
    }
  }
  async function suggest(task) {
    invalidate();
    const id = rev,
      begin = src.selectionStart,
      end = src.selectionEnd,
      instruction = el('prompt').value.trim();
    if(task==='edit'&&!current().text.trim()&&el('scope').value==='one')task='create';
    if(task==='create'&&!instruction){el('prompt').focus();return notify('Опишите, какой код написать.')}
    if(pageFiles&&task==='create'&&current().text.length>4000)
      return status('Для точной правки выделите до 4 000 знаков и нажмите «Предложить правки».');
    const all = task === 'edit' && el('scope').value === 'all';
    if (task === 'edit' && !instruction) return status('Опишите изменение');
    const targets = all ? files.map((f, i) => i) : [index];
    if (all && files.some((f) => f.text.length > 4000 || !f.text.trim()))
      return notify('Для общей правки нужен текст до 4 000 знаков в каждом файле.');
    if (!current().text.trim() && !instruction) return status('Введите код или задачу');
    if(task==='create'){el('create').disabled=true;el('create').textContent='Пишу код…'}
    controller = new AbortController();
    const signal = controller.signal,
      pending = [];
    try {
      for (const i of targets) {
        const f = files[i],
          whole = task==='create' || all || ((task === 'edit' || task === 'fix') && begin === end);
        const a = whole ? 0 : begin,
          b = whole ? f.text.length : end,
          old = f.text.slice(a, b);
        if (task!=='create' && old.length > 4000) throw Error('Выделите фрагмент до 4 000 знаков.');
        const prefix = f.text.slice(Math.max(0, a - 3500), a),
          suffix = f.text.slice(b, b + 1300);
        const related = files
          .filter((x) => x !== f)
          .map((x) => x.name + '\n' + x.text.slice(0, Math.floor(2300 / files.length)))
          .join('\n')
          .slice(0, 4900);
        status('Модель работает · ' + f.name);
        const response = await fetch('api/plugins/developer/complete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Mango': '1' },
          body: JSON.stringify(pageFiles&&task==='create'&&old.trim()
            ? {file:f.name,task:'edit',selected:old.slice(0,4000),instruction:'Edit SELECTED according to the USER REQUEST below. Return only the complete modified code.',related:'USER REQUEST: '+instruction}
            : {file:f.name,prefix,suffix,selected:task==='create'?'':old,related:task==='create'?'':related,task,instruction}),
          signal,
        });
        const reply = await response.json();
        if (!panel.isConnected || id !== rev) return;
        if (src.selectionStart !== begin || src.selectionEnd !== end) return invalidate();
        if (!response.ok)
          throw Error(
            typeof reply.detail === 'string' ? reply.detail : 'Проверьте выделение и размер файла.',
          );
        el('model').textContent = reply.engine + ' · ' + reply.model;
        if (reply.suggestion && reply.suggestion !== old)
          pending.push({ i, a, b, old, next: reply.suggestion, base: f.text });
      }
      if (!pending.length) return status('Нет новых предложений');
      changes = pending;
      preview();
      status('Ожидает проверки');
      if(task==='create')el('preview').scrollIntoView({block:'nearest'});
    } catch (err) {
      if (id === rev && err.name !== 'AbortError') status(err.message);
    } finally {
      if(id===rev){el('create').disabled=false;el('create').textContent='Написать код'}
    }
  }
  el('accept').onclick = () => {
    const selected = changes.filter((c) => c.checked.checked);
    if (!selected.length) return notify('Отметьте хотя бы один файл.');
    if (selected.some((c) => files[c.i].text !== c.base)) return invalidate();
    if (selected.some((c) => c.base.length - c.old.length + c.next.length > 90000))
      return notify('Результат длиннее 90 000 знаков.');
    undo = files.map((f) => ({ ...f }));
    let caret = src.selectionStart;
    for (const c of selected) {
      files[c.i].text = c.base.slice(0, c.a) + c.next + c.base.slice(c.b);
      if (index === c.i) caret = c.a + c.next.length;
    }
    show();
    record();
    src.focus();
    src.setSelectionRange(caret, caret);
    position();
    status('Применено · ' + selected.length);
  };
  el('undo').onclick = () => {
    if (undo) {
      files = undo;
      undo = null;
      show();
      record();
      status('Правка отменена');
    }
  };
  el('reject').onclick = () => {
    invalidate();
    src.focus();
  };
  for (const [id, task] of Object.entries({ create: 'create', line: 'line', func: 'function', edit: 'edit', fix: 'fix' }))
    el(id).onclick = () => suggest(task);
  src.onkeydown = (e) => {
    if (e.key === 'Tab' && changes.length && !e.shiftKey) {
      e.preventDefault();
      el('accept').click();
    } else if (e.key === 'Escape') invalidate();
    else if (e.ctrlKey && e.code === 'Space') {
      e.preventDefault();
      suggest('line');
    } else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key))
      invalidate();
  };
  p6Cleanup = invalidate;
  show();
  if(pageFiles&&allowed(pageFiles)){
    files=pageFiles;index=0;dirty=true;
    el('auto').checked=false;
    show();
    el('prompt').value='Сделай похожий адаптивный блок на HTML и CSS. Используй выделенный код как образец. Без скриптов и внешних ресурсов.';
    status('Из браузера Mango · проверьте код перед отправкой ИИ. Для создания используется до 4 000 знаков активного файла.');
  }else status('Пример · попробуйте «Дополнить»');
  api('plugins')
    .then((d) => {
      const route = d.task_models.code;
      el('model').textContent = route.engine + ' · ' + route.model;
    })
    .catch(() => {});
  return () => dirty;
}
