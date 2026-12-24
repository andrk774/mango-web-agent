'use strict';

// All three editors share one portable project. Only plain values enter its schema.
function officeStudio9(root) {
  const get = (id) => root.querySelector('#o9-' + id);
  const button = (id, label, symbol = '', primary = false) =>
    `<button type="button" class="small ${primary ? 'primary' : ''}" id="o9-${id}">${symbol ? icon(symbol) : ''}${label}</button>`;
  const action = (id, fn) => (get(id).onclick = fn);
  const tabs = [['doc', 'Документ', 'fetch'], ['deck', 'Слайды', 'slides'], ['sheet', 'Таблица', 'table']];
  const commands = [
    ['undo', '↶', 'Отменить'], ['redo', '↷', 'Повторить'],
    ['p', '¶', 'Абзац'], ['h1', 'H1', 'Заголовок'], ['h2', 'H2', 'Подзаголовок'],
    ['bold', '<b>Ж</b>', 'Полужирный'], ['italic', '<i>К</i>', 'Курсив'],
    ['underline', '<u>Ч</u>', 'Подчёркивание'], ['strikeThrough', '<s>А</s>', 'Зачеркнуть'],
    ['insertUnorderedList', '• —', 'Маркированный список'], ['insertOrderedList', '1. —', 'Нумерованный список'],
    ['removeFormat', 'Т×', 'Снять выделение шрифтом'],
  ];
  const themes = [
    ['Индиго', '212145', 'FFFFFF', '94E8D1'],
    ['Бумага', 'F9F7F2', '232D46', '5F4ACB'],
    ['Хвоя', '0E4144', 'F2FCF7', 'F0CA75'],
    ['Персик', 'FFE9DF', '3D2534', 'BB4423'],
  ];
  const layouts = ['Обложка', 'Тезисы', 'Две колонки'];
  const options = (items) => items.map((s, i) => `<option value="${i}">${s}</option>`).join('');
  root.innerHTML = `<div id="o9-studio">
    <div class="o9-bar o9-top">
      <div class="o9-tabs">${tabs.map(([id, label, glyph]) => button('tab-' + id, label, glyph)).join('')}</div>
      <div class="grow"></div>${button('open', 'Открыть проект')}${button('save', 'Скачать проект', 'save')}
      <input id="o9-file" type="file" accept=".json" hidden>
    </div>
    <div class="o9-bar o9-meta">
      <input id="o9-name" value="План запуска" maxlength="70" aria-label="Название проекта">
      <small id="o9-status" role="status"></small>
    </div>
    <section id="o9-doc">
      <div class="o9-bar"><div id="o9-tools">
        ${commands.map(([key, label, name]) => `<button class="small" type="button" data-o9="${key}" title="${name}" aria-label="${name}">${label}</button>`).join('')}
      </div><div class="grow"></div>${button('print', 'Печать / PDF')}${button('docx', 'DOCX', 'save', true)}</div>
      <div class="o9-desk"><article id="o9-paper" contenteditable="true" role="textbox" aria-label="Текст документа" aria-multiline="true"><h1>План запуска</h1><p>Цель проекта — <b>открыть запись</b> на первую встречу.</p><h2>До встречи</h2><ul><li>Подготовить программу</li><li>Согласовать бюджет</li><li>Разослать приглашения</li></ul></article></div>
      <small id="o9-count"></small>
    </section>
    <section id="o9-deck" hidden>
      <div class="o9-bar">${button('add', 'Слайд', 'plus')}${button('copy', 'Копия')}${button('prev', 'Раньше', 'up')}${button('next', 'Позже', 'down')}${button('delete', 'Удалить', 'trash')}
      <div class="grow"></div>${button('pptx', 'PPTX', 'save', true)}</div>
      <div class="o9-layout"><div id="o9-strip" aria-label="Порядок слайдов"></div>
        <div class="o9-view"><div id="o9-canvas"></div><small id="o9-fit"></small></div>
        <div class="o9-fields">
          <label>Макет<select id="o9-layout">${options(layouts)}</select></label>
          <label>Палитра<select id="o9-theme">${options(themes.map(t => t[0]))}</select></label>
          <label>Заголовок<input id="o9-title" maxlength="90"></label>
          <label>Текст<textarea id="o9-body" rows="6" maxlength="600"></textarea></label>
        </div>
      </div>
    </section>
    <section id="o9-sheet" hidden>
      <div class="o9-bar">${button('bold', '<b>Ж</b> Полужирный')}
        <select id="o9-format" aria-label="Формат ячейки">${options(['Общий', 'Число', 'Проценты'])}</select>
        <div class="grow"></div>${button('xlsx', 'XLSX', 'save', true)}
      </div>
      <div class="o9-bar"><strong id="o9-ref"></strong><i>ƒx</i><input id="o9-fx" maxlength="500" aria-label="Значение или формула"></div>
      <div id="o9-grid"></div>
      <small>12 × 50 · Вставка из таблицы · =B2*C2 · =SUM(D2:D4) · AVERAGE, MIN, MAX, COUNT · Дробная часть через точку</small>
    </section>
    <small>Проект JSON хранит все три вкладки. Скачайте его, чтобы вернуться к работе. Данные остаются в браузере до выхода.</small>
  </div>`;

  let dirty = false, mode = 'doc', index = 0, address = 'A1';
  let slides = [
    {title: 'План запуска', body: 'Первая встреча клуба', layout: 0, theme: 0},
    {title: 'Программа', body: '01   Знакомство\n02   Презентация проекта\n03   Вопросы и обсуждение', layout: 2, theme: 1},
  ];
  let cells = {};
  const rows = Array.from({length: 50}, (_, i) => i + 1);
  const cols = Array.from('ABCDEFGHIJKL');
  const validRef = (key) => /^[A-L](?:[1-9]|[1-4]\d|50)$/.test(key);
  [
    ['Статья', 'Количество', 'Цена', 'Сумма'], ['Зал', '1', '6000', '=B2*C2'],
    ['Кофе', '15', '180', '=B3*C3'], ['Печать', '20', '45', '=B4*C4'], ['Итого', '', '', '=SUM(D2:D4)'],
  ].forEach((line, i) => line.forEach((raw, j) => {
    cells[cols[j] + (i + 1)] = {raw, bold: i === 0 || i === 4, format: j === 3 && i > 0 ? 1 : 0};
  }));
  const status = (message, error = false) => {
    get('status').textContent = message;
    get('status').classList.toggle('error', error);
  };
  const change = () => {
    dirty = true;
    status('Есть изменения · скачайте проект');
  };
  p6Dirty = () => dirty;
  const events = new AbortController();
  p6Cleanup = () => events.abort();
  get('name').oninput = change;
  const filename = () => get('name').value.trim().replace(/[\\/:*?"<>|]/g, '-') || 'Mango';
  function show(tab) {
    mode = tab;
    for (const [key] of tabs) {
      get(key).hidden = key !== mode;
      get('tab-' + key).setAttribute('aria-pressed', key === mode);
    }
    if (mode === 'deck') drawSlides();
    if (mode === 'sheet') drawSheet();
  }
  for (const [key] of tabs) action('tab-' + key, () => show(key));

  // Native editing retains the browser's selection and undo stack. Paste only text.
  const paper = get('paper'), tools = get('tools');
  const count = () => {
    const text = paper.textContent;
    get('count').textContent = `Слов в документе: ${(paper.innerText.match(/\S+/g) || []).length} · Знаков: ${text.length}`;
  };
  paper.oninput = () => { count(); change(); };
  paper.ondrop = (e) => e.preventDefault();
  paper.onpaste = (e) => {
    e.preventDefault();
    document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
  };
  tools.onmousedown = (e) => e.preventDefault();
  tools.onclick = (e) => {
    const cmd = e.target.closest('button')?.dataset.o9;
    if (!cmd) return;
    paper.focus();
    if (['p','h1','h2'].includes(cmd)) document.execCommand('formatBlock', false, cmd);
    else document.execCommand(cmd);
  };
  document.addEventListener('selectionchange', () => {
    if (!paper.contains(window.getSelection()?.anchorNode)) return;
    for (const key of ['bold', 'italic', 'underline', 'strikeThrough', 'insertOrderedList', 'insertUnorderedList']) {
      tools.querySelector('[data-o9="' + key + '"]').setAttribute('aria-pressed', document.queryCommandState(key));
    }
  }, {signal: events.signal});
  action('print', () => window.print());

  // Portable allowlisted tree, shared by JSON and Word. Never parse imported HTML.
  const tags = ['p','div','h1','h2','ul','ol','li','b','i','u','s','br','strong','em','strike'];
  function readNode(node) {
    if (node.nodeType === Node.TEXT_NODE) return node.data;
    const tag = tags.includes(node.localName) ? node.localName : 'span';
    let kids = Array.from(node.childNodes, readNode);
    const style = node.style;
    if (style?.fontWeight === 'bold' || Number(style?.fontWeight) >= 600) kids = [['b', kids]];
    if (style?.fontStyle === 'italic') kids = [['i', kids]];
    if (style?.textDecoration.includes('underline')) kids = [['u', kids]];
    if (style?.textDecoration.includes('line-through')) kids = [['s', kids]];
    return [tag, kids];
  }
  const documentTree = () => Array.from(paper.childNodes, readNode);
  function check(ok) {
    if (!ok) throw Error('Проверьте формат проекта Mango Office и размеры полей.');
  }
  function makeNode(value, depth = 0) {
    check(depth <= 60);
    if (typeof value === 'string') return document.createTextNode(value);
    check(Array.isArray(value) && (value[0] === 'span' || tags.includes(value[0])) && Array.isArray(value[1]));
    const node = document.createElement(value[0]);
    value[1].forEach((child) => node.append(makeNode(child, depth + 1)));
    return node;
  }

  // Slide rectangles in hundredths of the slide width, for both preview and PPTX.
  function scene(s, i) {
    const [, bg, fg, accent] = themes[s.theme], split = s.layout === 2;
    const parts = [
      ['', 6, 6, 9, 0.65, 0, accent],
      [String(i + 1).padStart(2, '0'), 90, 5, 6, 4, 2, accent, true],
    ];
    const large = s.title.length > 40 ? 3.7 : 5;
    const bodySize = s.body.length > 260 ? 1.8 : 2.5;
    if (split) parts.push(['', 44, 14, 0.25, 34, 0, accent]);
    parts.push([s.title, 6, s.layout === 1 ? 10 : 13, split ? 35 : 88, split ? 35 : 16,
      split ? Math.min(large, 4) : large, fg, true]);
    const y = [31, 27, 14][s.layout];
    parts.push([s.body, split ? 49 : 6, y, split ? 45 : 88, 51 - y, bodySize, fg]);
    return {bg, parts};
  }
  function preview(s, i) {
    const {bg, parts} = scene(s, i);
    return `<div class="o9-slide" style="background:#${bg}">${parts.map(([text,x,y,w,h,size,color,bold]) =>
      `<span style="left:${x}%;top:${y}cqw;width:${w}%;height:${h}cqw;font-size:${size}cqw;font-weight:${bold ? 700 : 400};${size ? 'color' : 'background'}:#${color}">${esc(text)}</span>`).join('')}</div>`;
  }
  function renderSlide() {
    const html = preview(slides[index], index);
    get('canvas').innerHTML = html;
    get('strip').children[index].innerHTML = html;
    const clipped = [...get('canvas').querySelectorAll('span')].some((el) => el.scrollHeight > el.clientHeight + 1);
    get('fit').textContent = clipped ? 'Текст выходит за рамки. Сократите его или смените макет.' : `Слайд ${index + 1} из ${slides.length} · 16:9`;
    get('fit').classList.toggle('error', clipped);
  }
  const fields = ['layout','theme','title','body'];
  function drawSlides() {
    get('strip').innerHTML = slides.map((s,i) =>
      `<button type="button" aria-label="Слайд ${i + 1}" data-slide="${i}" aria-pressed="${index === i}">${preview(s,i)}</button>`).join('');
    for (const field of fields) get(field).value = slides[index][field];
    get('prev').disabled = index === 0;
    get('next').disabled = index === slides.length - 1;
    get('add').disabled = get('copy').disabled = slides.length >= 40;
    get('delete').disabled = slides.length === 1;
    renderSlide();
    get('strip').children[index].scrollIntoView({block: 'nearest', inline: 'nearest'});
  }
  get('strip').onclick = (e) => {
    const btn = e.target.closest('button');
    if (btn) { index = +btn.dataset.slide; drawSlides(); }
  };
  for (const field of fields) get(field).oninput = (e) => {
    slides[index][field] = e.target.tagName === 'SELECT' ? +e.target.value : e.target.value;
    change();
    renderSlide();
  };
  for (const cmd of ['add', 'copy', 'prev', 'next', 'delete']) action(cmd, () => {
    const current = slides[index];
    if (cmd === 'delete') {
      if (!confirm('Удалить текущий слайд?')) return;
      slides.splice(index, 1);
      index = Math.min(index, slides.length - 1);
    } else if (cmd === 'add' || cmd === 'copy') {
      slides.splice(++index, 0, cmd === 'copy' ? {...current} :
        {title: 'Новый слайд', body: '', theme: current.theme, layout: 1});
    } else {
      slides.splice(index, 1);
      index += cmd === 'prev' ? -1 : 1;
      slides.splice(index, 0, current);
    }
    drawSlides();
    change();
  });
  async function powerpoint() {
    const file = new window.PptxGenJS();
    file.layout = 'LAYOUT_WIDE';
    file.author = 'Mango Office';
    file.title = filename();
    slides.forEach((s, i) => {
      const page = file.addSlide(), {bg, parts} = scene(s, i);
      page.background = {color: bg};
      for (const [text,x,y,w,h,size,color,bold] of parts) {
        const box = {x: x / 7.5, y: y / 7.5, w: w / 7.5, h: h / 7.5};
        if (size) page.addText(clean(text), {...box, fontFace: 'Arial', fontSize: size * 9.6,
          color, bold: !!bold, valign: 'top', margin: 0, fit: 'shrink', paraSpaceAfter: 0});
        else page.addShape(file.ShapeType.rect, {...box, fill: {color}, line: {transparency: 100}});
      }
    });
    return file.write({outputType: 'blob'});
  }

  // Parse the entire expression before allowing an XLSX formula. No script engine.
  const number = /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/;
  function cellValue(raw) {
    if (!number.test(raw)) return raw || null;
    // Excel preserves at most 15 significant digits. Keep longer identifiers verbatim.
    const digits = raw.replace(/[-.]/g, '').replace(/^0+/, '');
    if (digits.length > 15 || (+raw === 0 && digits.length)) return raw;
    return +raw;
  }
  function formula(raw, lookup) {
    const tokens = raw.slice(1).toUpperCase().match(/[A-Z]+\d*|\d+(?:\.\d+)?|\S/g) || [];
    check(tokens.length <= 100);
    let i = 0;
    const take = (s) => tokens[i] === s && ++i;
    function finite(n) {
      check(Number.isFinite(n));
      return n;
    }
    function atom() {
      if (take('-')) return -atom();
      if (take('(')) {
        const n = sum();
        check(take(')'));
        return n;
      }
      const token = tokens[i++];
      if (number.test(token)) return finite(+token);
      if (validRef(token)) {
        const value = lookup(token) ?? 0;
        check(typeof value === 'number');
        return value;
      }
      check(['SUM','MIN','MAX','AVERAGE','COUNT'].includes(token) && take('('));
      const start = tokens[i++], end = take(':') ? tokens[i++] : start;
      check(validRef(start) && validRef(end) && take(')'));
      const values = [];
      check(start[0] <= end[0] && +start.slice(1) <= +end.slice(1));
      for (let r = +start.slice(1); r <= +end.slice(1); r++) {
        for (let c = cols.indexOf(start[0]); c <= cols.indexOf(end[0]); c++) {
          const v = lookup(cols[c] + r);
          if (typeof v === 'number') values.push(v);
        }
      }
      if (token === 'COUNT') return values.length;
      if (token === 'MIN') return values.length ? Math.min(...values) : 0;
      if (token === 'MAX') return values.length ? Math.max(...values) : 0;
      const total = values.reduce((a,b) => finite(a+b), 0);
      if (token === 'SUM') return total;
      check(values.length);
      return finite(total / values.length);
    }
    function product() {
      let v = atom();
      while (true) {
        if (take('*')) v = finite(v * atom());
        else if (take('/')) {
          const divisor = atom();
          check(divisor !== 0);
          v = finite(v / divisor);
        } else return v;
      }
    }
    function sum() {
      let v = product();
      while (true) {
        if (take('+')) v = finite(v + product());
        else if (take('-')) v = finite(v - product());
        else return v;
      }
    }
    const result = sum();
    check(i === tokens.length && Number.isFinite(result));
    return {value: result, fx: tokens.join('')};
  }
  function calculate() {
    const cache = {};
    function read(key) {
      if (cache[key]) {
        check(!cache[key].error);
        return cache[key].value;
      }
      const raw = cells[key]?.raw || '';
      cache[key] = {error: true}; // also detects circular references
      if (raw.startsWith('=')) cache[key] = formula(raw, read);
      else cache[key] = {value: cellValue(raw)};
      return cache[key].value;
    }
    for (const key of Object.keys(cells)) {
      try { read(key); } catch { cache[key] = {error: true}; }
    }
    return cache;
  }
  const grid = get('grid'), fx = get('fx');
  grid.innerHTML = `<table><thead><tr><th></th>${cols.map(c => '<th>' + c + '</th>').join('')}</tr></thead>
    <tbody>${rows.map(r => '<tr><th>' + r + '</th>' + cols.map(c =>
      `<td><input maxlength="500" data-cell="${c+r}" aria-label="${c+r}" autocomplete="off"></td>`).join('') + '</tr>').join('')}</tbody></table>`;
  const inputs = Object.fromEntries([...grid.querySelectorAll('input')].map(el => [el.dataset.cell, el]));
  const cell = () => cells[address] ??= {raw: '', bold: false, format: 0};
  function drawSheet() {
    const data = calculate();
    for (const [key, el] of Object.entries(inputs)) {
      const item = cells[key], value = data[key]?.value, error = !!data[key]?.error;
      let label = value ?? '';
      if (typeof value === 'number' && item.format === 1) label = value.toFixed(2);
      if (typeof value === 'number' && item.format === 2) label = (value*100).toFixed(2) + '%';
      if (document.activeElement !== el) el.value = error ? '#ОШИБКА!' : label;
      el.classList.toggle('o9-active', key === address);
      el.classList.toggle('o9-strong', !!item?.bold);
      el.classList.toggle('o9-bad', error);
      el.title = error ? 'Проверьте формулу, ссылки и деление на ноль' : item?.raw || '';
    }
    get('ref').textContent = address;
    get('bold').setAttribute('aria-pressed', !!cells[address]?.bold);
    get('format').value = cells[address]?.format || 0;
    if (document.activeElement !== fx) fx.value = cells[address]?.raw || '';
  }
  grid.addEventListener('focusin', (e) => {
    address = e.target.dataset.cell;
    e.target.value = cells[address]?.raw || '';
    e.target.select();
    drawSheet();
  });
  grid.addEventListener('focusout', drawSheet);
  grid.oninput = fx.oninput = (e) => {
    cell().raw = e.target.value;
    change();
    drawSheet();
  };
  grid.onkeydown = fx.onkeydown = (e) => {
    if (e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault();
    const next = address[0] + (+address.slice(1) + (e.shiftKey ? -1 : 1));
    inputs[next]?.focus();
  };
  grid.onpaste = (e) => {
    const raw = e.clipboardData.getData('text/plain');
    if (!/[\t\n]/.test(raw)) return;
    e.preventDefault();
    const lines = raw.replace(/\r/g, '').replace(/\n$/, '').split('\n').map(line => line.split('\t'));
    const col = cols.indexOf(address[0]), row = +address.slice(1);
    if (row + lines.length > 51 || lines.some(line => col + line.length > 12 || line.some(v => v.length > 500)))
      return status('Вставка не помещается. Лист 12 × 50, до 500 знаков на ячейку.', true);
    lines.forEach((line, i) => line.forEach((raw, j) => {
      const key = cols[col+j] + (row+i);
      cells[key] = {bold: false, format: 0, ...cells[key], raw};
    }));
    e.target.blur();
    change();
    drawSheet();
  };
  action('bold', () => { cell().bold = !cell().bold; change(); drawSheet(); });
  get('format').onchange = () => { cell().format = +get('format').value; change(); drawSheet(); };

  const {pack, xml, ns, rel, clean} = officePackage9;
  function excel() {
    const data = calculate(), sheetNS = ns + 'spreadsheetml/2006/main';
    const body = rows.map(r => `<row r="${r}">${cols.map(c => {
      const key = c+r, item = cells[key];
      if (!item) return '';
      const {value, fx, error} = data[key];
      if (error) throw Error('Проверьте формулу в ' + key + '. Для текста уберите знак = в начале.');
      const attrs = `r="${key}" s="${item.format + (item.bold ? 3 : 0)}"`;
      if (typeof value === 'number')
        return `<c ${attrs}>${fx ? '<f>' + xml(fx) + '</f>' : ''}<v>${value}</v></c>`;
      return `<c ${attrs} t="inlineStr"><is><t xml:space="preserve">${xml(item.raw)}</t></is></c>`;
    }).join('')}</row>`).join('');
    const formats = [0,4,10,0,4,10].map((num,i) =>
      `<xf numFmtId="${num}" fontId="${i >= 3 ? 1 : 0}" fillId="0" borderId="0" xfId="0" applyFont="1" applyNumberFormat="1"/>`).join('');
    return pack(false, [
      ['workbook','sheet.main',`<workbook xmlns="${sheetNS}" xmlns:r="${rel}"><sheets><sheet name="Лист 1" sheetId="1" r:id="rId1"/></sheets><calcPr fullCalcOnLoad="1"/></workbook>`],
      ['worksheets/sheet1','worksheet',`<worksheet xmlns="${sheetNS}"><cols><col min="1" max="12" width="20" customWidth="1"/></cols><sheetData>${body}</sheetData></worksheet>`],
      ['styles','styles',`<styleSheet xmlns="${sheetNS}">
        <fonts count="2"><font><name val="Arial"/><sz val="11"/></font><font><name val="Arial"/><b/><sz val="11"/></font></fonts>
        <fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>
        <borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
        <cellXfs count="6">${formats}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
    ]);
  }
  function word() {
    const w = ns + 'wordprocessingml/2006/main';
    let body = '', runs = '', props = '', lists = '', count = 0;
    function flush(force = false) {
      if (runs || force) body += `<w:p><w:pPr>${props}</w:pPr>${runs}</w:p>`;
      props = runs = '';
    }
    const inline = {b:'b',strong:'b',i:'i',em:'i',u:'u w:val="single"',s:'strike',strike:'strike'};
    function emit(node, styles = [], list = 0) {
      if (typeof node === 'string' || node[0] === 'br') {
        const text = typeof node === 'string' ? xml(node).split('\n').map(s =>
          `<w:t xml:space="preserve">${s}</w:t>`).join('<w:br/>') : '<w:br/>';
        runs += `<w:r><w:rPr>${[...new Set(styles)].map(k => '<w:' + k + '/>').join('')}</w:rPr>${text}</w:r>`;
        return;
      }
      const [tag,kids] = node, block = ['div','p','h1','h2','ul','ol','li'].includes(tag);
      if (block && runs) flush();
      if (tag === 'h1' || tag === 'h2') props += `<w:pStyle w:val="Heading${tag[1]}"/>`;
      if (tag === 'li' && list) props += `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${list}"/></w:numPr>`;
      if (tag === 'ul' || tag === 'ol') {
        list = ++count;
        lists += `<w:num w:numId="${list}"><w:abstractNumId w:val="${tag === 'ul' ? 0 : 1}"/></w:num>`;
      }
      if (inline[tag]) styles = [...styles,inline[tag]];
      kids.forEach(k => emit(k, styles, list));
      if (block) flush(!kids.length);
    }
    documentTree().forEach(node => emit(node));
    flush(!body);
    const headings = [1,2].map(i => `<w:style w:type="paragraph" w:styleId="Heading${i}"><w:name w:val="heading ${i}"/><w:pPr><w:spacing w:before="220" w:after="120"/><w:outlineLvl w:val="${i-1}"/></w:pPr><w:rPr><w:b/><w:sz w:val="${i === 1 ? 42 : 32}"/></w:rPr></w:style>`).join('');
    const bullets = ['bullet','decimal'].map((fmt,i) => `<w:abstractNum w:abstractNumId="${i}"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="${fmt}"/><w:lvlText w:val="${i ? '%1.' : '•'}"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum>`).join('');
    return pack(true, [
      ['document','document.main',`<w:document xmlns:w="${w}"><w:body>${body}<w:sectPr/></w:body></w:document>`],
      ['styles','styles',`<w:styles xmlns:w="${w}"><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>${headings}</w:styles>`],
      ['numbering','numbering',`<w:numbering xmlns:w="${w}">${bullets}${lists}</w:numbering>`],
    ]);
  }
  for (const [ext, fn] of Object.entries({docx:word,pptx:powerpoint,xlsx:excel})) action(ext, async () => {
    get(ext).disabled = true;
    try {
      if (!window.PptxGenJS) await p6Load('pptxgen.bundle.js');
      const blob = await fn();
      if (!events.signal.aborted) {
        mvDownload(blob, filename() + '.' + ext);
        status('Экспорт готов. Для дальнейших правок скачайте проект.');
      }
    } catch (e) { status(e.message, true); }
    finally { if (!events.signal.aborted) get(ext).disabled = false; }
  });

  const maxBytes = 4000000;
  action('save', () => {
    const data = {version:'office9-1', name:get('name').value, mode, index, slides, cells, doc:documentTree()};
    const json = JSON.stringify(data);
    if (new Blob([json]).size > maxBytes) return status('Проект больше 4 МБ. Сократите текст.', true);
    mvDownload(json, filename() + '.mango.json', 'application/json');
    dirty = false;
    status('Проект подготовлен для скачивания');
  });
  action('open', () => get('file').click());
  get('file').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    e.target.value = '';
    try {
      if (file.size > maxBytes) throw Error('До 4 МБ на проект.');
      const data = JSON.parse(await file.text());
      if (events.signal.aborted) return;
      const string = (s, max) => typeof s === 'string' && s.length <= max;
      check(data.version === 'office9-1' && string(data.name, 70) && tabs.some(([id]) => id === data.mode));
      check(Array.isArray(data.slides) && data.slides.length > 0 && data.slides.length <= 40);
      check(Number.isInteger(data.index) && data.slides[data.index]);
      for (const s of data.slides) check(string(s.title,90) && string(s.body,600) &&
        Number.isInteger(s.theme) && themes[s.theme] && Number.isInteger(s.layout) && layouts[s.layout]);
      check(data.cells && typeof data.cells === 'object' && !Array.isArray(data.cells));
      for (const [key,c] of Object.entries(data.cells)) check(validRef(key) && string(c.raw,500) &&
        typeof c.bold === 'boolean' && [0,1,2].includes(c.format));
      check(Array.isArray(data.doc));
      const fragment = document.createDocumentFragment();
      for (const node of data.doc) fragment.append(makeNode(node));
      if (dirty && !confirm('Заменить все вкладки открываемым проектом? Несохранённые изменения будут потеряны.')) return;
      if (root.contains(document.activeElement)) document.activeElement.blur();
      paper.replaceChildren(fragment);
      get('name').value = data.name;
      ({slides,cells,index} = data);
      address = 'A1';
      show(data.mode);
      count();
      dirty = false;
      status('Проект открыт');
    } catch (err) { status(err instanceof SyntaxError ? 'Выберите проект .mango.json' : err.message, true); }
  };
  show(mode);
  count();
  status('Пример · можно редактировать');
}

// Shared by the offline editors and the Network report.
const officePackage9 = (() => {
  // Minimal Open XML packages using the existing local PptxGenJS bundle's JSZip.
  const clean = (s) => s.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, '');
  const xml = (s) => esc(clean(s)).replaceAll('&#39;', '&apos;');
  const ns = 'http://schemas.openxmlformats.org/';
  const rel = ns + 'officeDocument/2006/relationships';
  function pack(word, parts) {
    const zip = new window.JSZip(), dir = word ? 'word' : 'xl';
    const mime = 'application/vnd.openxmlformats-officedocument.' + (word ? 'wordprocessingml' : 'spreadsheetml');
    const put = (path, data) => zip.file(path, '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + data);
    const links = (items) => `<Relationships xmlns="${ns}package/2006/relationships">${items.map(([type, target], i) =>
      `<Relationship Id="rId${i+1}" Type="${rel}/${type}" Target="${target}"/>`).join('')}</Relationships>`;
    const main = parts[0][0] + '.xml';
    put('_rels/.rels', links([['officeDocument', dir + '/' + main]]));
    put(dir + '/_rels/' + main + '.rels', links(parts.slice(1).map(([path, type]) => [type, path + '.xml'])));
    let types = `<Types xmlns="${ns}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>`;
    for (const [path, type, content] of parts) {
      put(dir + '/' + path + '.xml', content);
      types += `<Override PartName="/${dir}/${path}.xml" ContentType="${mime}.${type}+xml"/>`;
    }
    put('[Content_Types].xml', types + '</Types>');
    return zip.generateAsync({type:'blob', mimeType: mime + (word ? '.document' : '.sheet'), compression:'DEFLATE'});
  }
  return {pack, xml, ns, rel, clean};
})();
