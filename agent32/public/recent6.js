'use strict';
function p6Recent(root) {
  const sources = {
    hn: 'Hacker News',
    github: 'GitHub',
    reddit: 'Reddit',
    youtube: 'YouTube · ссылки в Hacker News',
    stack: 'Stack Overflow',
    bluesky: 'Bluesky',
    jobs: 'Вакансии HN',
    market: 'Polymarket',
    dev:'DEV · один тег',openalex:'OpenAlex',arxiv:'arXiv',
  };
  root.innerHTML = `<div class="dx">${p6Panel(`<h3>Что обсуждают по вашей теме</h3><div>${p6Link('movtobase92.html', 'Обзор канала @movtobase')}</div><p>До десяти результатов на площадку. Отметьте источники, которым можно передать запрос.</p>
<label>Тема<input id="r-topic" placeholder="Например, Blender" maxlength="100" type="text"></label>
<div class="dxSources">${Object.entries(sources)
    .map(
      ([k, name]) =>
        `<label><input type="checkbox" value="${k}" ${['hn', 'github', 'reddit'].includes(k) ? 'checked' : ''}>${name}</label>`,
    )
    .join('')}</div>
<label class="row"><input type="checkbox" id="r-alternate">Если поиск недоступен, искать ссылки Reddit в Hacker News и читать ленты авторов Bluesky по теме</label>
<div class="row"><select id="r-days" aria-label="Период">${opts({ 1: 'За сутки', 7: 'За 7 дней', 14: 'За 14 дней', 30: 'За 30 дней' }, 30)}</select><button class="primary" id="r-go">Собрать отчёт</button><button id="r-demo">Пример</button></div>
<small>Период считается по датам публикаций в UTC. Доступность зависит от сети и правил источника.</small>`)}
<div id="r-status" role="status" hidden class="dxNote"></div>
<div id="r-body" hidden>${p6Panel(`<h3 id="r-head"></h3><small id="r-range"></small><div id="r-stats"></div>
<div id="r-digest"></div><div id="r-inventory" class="dxNote"></div><div class="row"><button id="r-retry" hidden>Повторить только ошибки</button><button id="r-transfer" hidden>Перенести предыдущие материалы</button></div>
<div class="row"><button id="r-md">Скачать Markdown</button><button id="r-json">JSON</button><button id="r-ai">Резюме с ИИ</button></div>
<small>Для резюме в настроенную модель Mango уйдут выдержки публичного поиска. Добавленные вручную материалы останутся в браузере.</small>
<div class="dxNote" id="r-result" hidden></div>
<div id="r-sources"></div>`)}</div>
${p6Panel(`<h3>Свои материалы</h3><p>Добавьте публикацию или полную расшифровку из YouTube, X, TikTok и других источников. В отчёт войдут материалы за выбранный период.</p>
<label>Заголовок<input id="r-title" maxlength="180" placeholder="Название выпуска или поста"></label>
<div class="p6cols"><label>Дата публикации UTC<input type="date" id="r-date"></label><label>Просмотры<input type="number" id="r-views" min="0" placeholder="Если известно"></label></div>
<label>Публичная ссылка (необязательно)<input id="r-link" type="url" maxlength="1500" placeholder="https://…"></label>
<label>Текст или файл до 1 МиБ<input type="file" id="r-file" accept=".txt,.srt,.vtt"></label><textarea aria-label="Расшифровка" id="r-text" rows="4" maxlength="1048576"></textarea>
<div class="row"><button id="r-add">Добавить к отчёту</button><button id="r-clear" hidden>Очистить свои материалы</button></div>
<small id="r-count"></small>`)}
${p6Row(p6Button('mode', 'Видео и расшифровки', 'video') + p6Link('DIAGNOSTICS_RU.md', 'Как читать отчёт'))}</div>`;
  const el = (id) => $('r-' + id),
    v = (id) => el(id).value.trim(),
    mine = [],
    archived = [];
  let data,
    summary = '',
    serial = 0;
  p6Dirty = () => !!(mine.length || archived.length || v('text'));
  const msg = (t) => {
    el('status').hidden = !t;
    el('status').textContent = t;
  };
  const on = (id, fn) =>
    (el(id).onclick = async () => {
      try {
        msg('');
        await fn();
      } catch (e) {
        if (root.isConnected) {
          msg(e.message);
          notify(e.message);
        }
      }
    });
  function alternative(s){
    if(!s.error||!['reddit','bluesky'].includes(s.key))return '';
    const caption=s.key==='reddit'?'Искать ссылки в Hacker News':'Найти авторов в Bluesky';
    return `<button class="small" data-media-site="${s.key}">${caption}</button>`;
  }
  el('sources').addEventListener('click',event=>{
    const b=event.target.closest('[data-media-site]');
    if(b)media12.open({site:b.dataset.mediaSite,q:data.topic});
  });
  function render() {
    const rows = mine
      .filter((r) => r.date >= data.start.slice(0, 10) && r.date <= data.end.slice(0, 10))
      .sort((a, b) => (b.score || 0) - (a.score || 0));
    const groups = [...data.sections];
    if (rows.length) groups.push({ key: 'local', name: 'Свои материалы', items: rows });
    const total = data.total + rows.length,
      failed = data.sections.filter((s) => s.error).length;
    el('head').textContent = data.topic;
    el('transfer').hidden = !archived.length;
    el('retry').hidden = !failed;
    el('inventory').textContent = [
      data.demo ? 'Пример' : 'Состав выгрузки',
      ...groups.map((g) => g.name + ' · ' + (g.error ? 'ошибка' : g.items.length)),
      ...rows.map((r) => '«' + r.title + '»'),
      summary ? 'Резюме ИИ' : '',
      archived.length ? 'Вне отчёта · ' + archived.length + ' из прошлых тем' : '',
    ]
      .filter(Boolean)
      .join(' / ');
    el('range').textContent = data.start.slice(0, 10) + ' — ' + data.end.slice(0, 10) + ' · UTC';
    el('stats').innerHTML =
      `<div class="dxStats"><div><small>Материалы</small><strong>${total}</strong></div><div><small>Ответили</small><strong>${data.sections.length - failed} из ${data.sections.length}</strong></div><div><small>Свои материалы</small><strong>${rows.length}</strong></div></div>`;
    el('count').textContent = mine.length
      ? `В отчёте ${rows.length} из ${mine.length}. При новом поиске материалы нужно перенести вручную.`
      : '';
    el('clear').hidden = !(mine.length + archived.length);
    el('ai').disabled = !data.total || !!data.demo;
    el('result').textContent = summary;
    el('result').hidden = !summary;
    el('sources').innerHTML = groups
      .map(
        (s) => `<section><h3>${esc(s.name)} · ${s.items.length}</h3>
${s.note ? `<p>${esc(s.note)}</p>` : ''}
${s.error ? `<p>Не удалось получить данные. ${esc(s.error)}</p>${alternative(s)}` : !s.items.length ? '<p>За период ничего не найдено.</p>' : ''}
${s.key === 'market' ? '<small>Цена исхода на момент запроса. Показаны только новые рынки.</small>' : ''}
${s.items
  .map(
    (r) => `<article class="dxStory">${r.url ? p6Link(esc(r.url), esc(r.title)) : `<b>${esc(r.title)}</b>`}
<small>${esc(r.date.slice(0, 10))} ${['market','arxiv'].includes(s.key) || r.score == null ? '' : `· ${esc(r.unit)} ${r.score}${s.key === 'local' ? '' : ' · ответы ' + r.replies}`}</small>
${s.key === 'local' ? `<details><summary>Показать текст</summary><pre>${esc(r.text)}</pre></details>` : `<p>${esc(r.text)}</p>`}
${(r.quotes || []).map((q) => `<blockquote>${esc(q.text)} · ${q.score}</blockquote>`).join('')}${r.commentError ? '<small>Комментарии недоступны</small>' : ''}</article>`,
  )
  .join('')}</section>`,
      )
      .join('');
    el('body').hidden = false;
    const digest=research93(el('digest'),groups,data.start,data.end);
    const report = { ...data, total, sections: groups, summary, digest };
    on('json', () => mvDownload(JSON.stringify(report, null, 2), 'Mango-recent.json', 'application/json'));
    const clean = (t) =>
      String(t ?? '')
        .replace(/([\\[\]#*<>!_`|~])/g, '\\$1')
        .replace(/\r?\n/g, '\n    ');
    on('md', () =>
      mvDownload(
        [
          '# ' + clean(data.topic),
          el('range').textContent,
          clean(summary),
          '## Сводка по темам',
          'Групп материалов — '+digest.length+'. Количество площадок не гарантирует независимость источников.',
          ...digest.map(g=>clean(g.title)+' · '+g.sources.length+' площадок\n'+g.refs.map(r=>'- '+clean(r.name)+' '+r.date.slice(0,10)+' '+(r.url?'<'+encodeURI(r.url)+'>':'')).join('\n')),
          ...groups.flatMap((s) => [
            '## ' + s.name,
            clean(s.note),
            clean(s.error) || (!s.items.length ? 'Нет результатов.' : ''),
            ...s.items.flatMap((r) => [
              '### ' + clean(r.title),
              r.date +
                ' ' +
                (['market','arxiv'].includes(s.key) || r.score == null
                  ? ''
                  : r.unit + ' ' + r.score + (s.key === 'local' ? '' : ' · ответы ' + r.replies)),
              r.url ? '<' + encodeURI(r.url) + '>' : '',
              clean(r.text),
              ...(r.quotes || []).map((x) => '> ' + clean(x.text) + ' · ' + x.score),
            ]),
          ]),
        ].join('\n\n'),
        'Mango-recent.md',
        'text/markdown',
      ),
    );
  }
  function period(topic) {
    const end = new Date();
    return {
      topic,
      start: new Date(+end - Number(v('days')) * 86400000).toISOString(),
      end: end.toISOString(),
      sections: [],
      total: 0,
    };
  }
  function set(r, newReport = false) {
    if (newReport && mine.length) archived.push(...mine.splice(0));
    serial++;
    data = r;
    summary = '';
    render();
  }
  el('days').onchange = () => {
    if (data && !data.sections.length) set(period(data.topic));
    else if (data) msg('Нажмите «Собрать отчёт», чтобы обновить период поиска.');
  };
  on('go', async () => {
    const topic = v('topic'),
      sources = [...root.querySelectorAll('.dxSources input:checked')].map((i) => i.value);
    if (topic.length < 2 || !sources.length) throw Error('Введите тему и отметьте хотя бы один источник.');
    const epoch = ++serial;
    el('demo').disabled = true;
    el('go').disabled = true;
    el('body').hidden = true;
    msg('Собираю публикации…');
    try {
      const r = await api('plugins/recent/search', { topic, days: Number(v('days')), sources, alternate:el('alternate').checked });
      if (root.isConnected && serial === epoch) {
        msg('');
        set(r, true);
      }
    } finally {
      if (root.isConnected) {
        el('go').disabled = false;
        el('demo').disabled = false;
        if (data && el('body').hidden) render();
      }
    }
  });
  on('demo', () => {
    const r = period('Пример · обсуждения экспорта 3D');
    r.demo = true;
    r.total = 1;
    r.sections.push({
      key: 'hn',
      name: 'Учебные данные',
      items: [
        {
          title: 'Как проверить масштаб модели?',
          date: r.end,
          score: 28,
          unit: 'баллы',
          replies: 4,
          text: 'Участники сравнивают настройки единиц в двух редакторах.',
        },
      ],
    });
    set(r, true);
  });
  on('transfer', () => {
    if (mine.length + archived.length > 10) throw Error('Можно включить до 10 материалов.');
    if (
      confirm(
        'Перенести в «' +
          data.topic +
          '» материалы из прошлых тем?\n' +
          archived.map((x) => x.title).join('\n'),
      )
    ) {
      mine.push(...archived.splice(0));
      render();
    }
  });
  on('retry', async () => {
    const sources = data.sections.filter((s) => s.error).map((s) => s.key);
    if (!sources.length) return;
    const epoch = ++serial;
    el('retry').disabled = true;
    try {
      const days = Math.round((Date.parse(data.end) - Date.parse(data.start)) / 86400000);
      const r = await api('plugins/recent/search', {
        topic: data.topic,
        days,
        sources,
        alternate:el('alternate').checked,
        until: Math.floor(Date.parse(data.end) / 1000),
      });
      if (!root.isConnected || epoch !== serial) return;
      data.sections = data.sections.map((s) => (s.error ? r.sections.find((t) => t.key === s.key) || s : s));
      data.total = data.sections.reduce((n, s) => n + s.items.length, 0);
      summary = '';
      render();
    } finally {
      if (root.isConnected) el('retry').disabled = false;
    }
  });
  on('ai', async () => {
    const seq = serial;
    el('ai').disabled = true;
    msg('Готовлю краткое резюме…');
    const parts = data.sections.flatMap((s) =>
      s.items.map(
        (r) => s.name + ' · ' + r.date.slice(0,10) + ' ' + r.url + ' · ' + r.title + ' ' + r.text.slice(0, 180) + ' ' + (r.quotes?.[0]?.text || ''),
      ),
    );
    try {
      const result = await api('plugins/recent/ask', {
        question:
          'Какие темы и разные мнения встречаются в публикациях про ' +
          data.topic +
          '? Называй источники. Сведения могут быть неполными.',
        text: parts.join('\n').slice(0, 15000),
      });
      if (root.isConnected && seq === serial) {
        summary = result.answer;
        msg('');
        render();
      }
    } finally {
      if (root.isConnected && seq === serial) el('ai').disabled = false;
    }
  });
  el('file').onchange = async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    if (f.size > 1048576 || !/\.(txt|srt|vtt)$/i.test(f.name))
      return notify('Нужен TXT, SRT или VTT до 1 МиБ.');
    const s = await f.text();
    if (!root.isConnected || s.includes('\0')) return;
    el('text').value = s;
    if (!v('title')) el('title').value = f.name.slice(0, 180);
  };
  el('date').max = new Date().toISOString().slice(0, 10);
  on('add', () => {
    if (el('go').disabled) throw Error('Дождитесь завершения поиска.');
    if (data && v('topic') && v('topic') !== data.topic && !data.demo)
      throw Error('Сначала соберите отчёт по введённой теме или верните исходное название.');
    if (
      mine.length + archived.length >= 10 ||
      !v('date') ||
      !v('title') ||
      !v('text') ||
      !el('date').validity.valid
    )
      throw Error('Укажите заголовок, дату и текст. До 10 материалов.');
    let url = '';
    if (v('link')) {
      const u = new URL(v('link'));
      if (u.protocol !== 'https:' || u.username || u.password) throw Error('Нужна публичная ссылка HTTPS.');
      url = u.href;
    }
    if (!el('views').validity.valid || !Number.isSafeInteger(Number(v('views'))))
      throw Error('Проверьте просмотры.');
    mine.push({
      title: v('title'),
      date: v('date'),
      score: v('views') ? Number(v('views')) : null,
      unit: 'просмотры',
      text: v('text'),
      url,
    });
    for (const id of ['title', 'date', 'views', 'text', 'link']) el(id).value = '';
    if (!data || !data.sections.length) set(period(v('topic') || 'Свои материалы'));
    else render();
  });
  on('clear', () => {
    if (el('go').disabled) throw Error('Дождитесь завершения поиска.');
    if (confirm('Убрать из отчёта все добавленные вручную тексты?')) {
      mine.length = 0;
      archived.length = 0;
      render();
    }
  });
}
