'use strict';

// One run belongs to this exact viewer. No queued steps survive a switch or reconnect.
function tabAgent(view, anchor, job) {
  const box = document.createElement('section');
  box.className = 'tab-agent';
  box.innerHTML = `
    <form>
      <label for="ta-task">${icon('ai')} Агент во вкладке</label>
      <textarea id="ta-task" rows="1" maxlength="1300" autocomplete="off" required
        placeholder="Найди «Forma» и опиши результат"></textarea>
      <button class="primary small" type="submit">Выполнить</button>
      <button type="button" class="small" data-stop hidden>Стоп</button>
    </form>
    <div class="ta-examples" data-modes>
      <label>Режим Artex <select aria-label="Режим Artex" data-mode>
       <option value="auto">Агент вкладки</option><option value="guide">Покажи</option>
       <option value="plan">План</option><option value="background">В фоне</option>
       <option value="drive">Выполни по шагам</option>
      </select></label>
    </div>
    <div class="ta-examples">
      <button type="button">О чём страница?</button>
      <button type="button">Выдели главное</button>
      <button type="button">Код страницы</button>
      <button type="button">Вниз</button>
      <span>До 6 шагов, каждый с новой строки · Только публичные данные</span>
    </div>
    <div class="ta-result" hidden><ol></ol><output role="status"></output>
      <button class="small" type="button" data-yes hidden>Подтвердить переход</button>
    </div>`;
  anchor.before(box);
  const el = s => box.querySelector(s);
  const task = el('textarea'), form = el('form'), go = el('[type=submit]'), stop = el('[data-stop]');
  const yes = el('[data-yes]'), result = el('.ta-result'), log = el('ol'), note = el('output');
  const here = () => box.isConnected && current === job;
  const resize = () => {
    task.style.height = 'auto';
    task.style.height = Math.min(135, task.scrollHeight + 2) + 'px';
  };
  const examples = el('.ta-examples:not([data-modes])');
  if (job.screen.url === demo) {
    const example = document.createElement('button');
    example.type = 'button';
    example.textContent = 'Пример с форматами';
    example.dataset.example = 'Нажми «Показать форматы»\nКакие форматы экспорта доступны?';
    examples.prepend(example);
  }
  for (const b of examples.querySelectorAll('button')) b.onclick = () => {
    task.value = b.dataset.example || b.textContent;
    resize();
    task.focus();
  };
  task.oninput = resize;
  task.onkeydown = e => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      form.requestSubmit();
    }
  };
  const chooser = el('[data-mode]');
  let clearGuide = ()=>{};
  function highlight(target) {
    const frame=view.querySelector('#screen'), shot=job.screen;
    if(!frame||!shot.viewport||!target)return;
    const ring=document.createElement('div');
    Object.assign(ring.style,{position:'fixed',pointerEvents:'none',zIndex:'2147483640',
      border:'3px solid #ffaf3a',borderRadius:'9px',boxShadow:'0 0 0 2px white'});
    ring.dataset.artexGuide='';document.body.append(ring);
    const until=performance.now()+10000;
    let id;
    clearGuide=()=>{cancelAnimationFrame(id);ring.remove()};
    const move=()=>{
      if(!here()||job.screen!==shot||job.screen.url!==shot.url||performance.now()>until)return clearGuide();
      const r=frame.getBoundingClientRect(), sx=r.width/shot.viewport.width, sy=r.height/shot.viewport.height;
      Object.assign(ring.style,{left:r.x+target.x*sx+'px',top:r.y+target.y*sy+'px',
        width:target.w*sx+'px',height:target.h*sy+'px'});
      id=requestAnimationFrame(move);
    };
    move();
  }
  chooser.onchange=()=>{clearGuide();stop.click()};
  form.onsubmit = async e => {
    e.preventDefault();
    if (go.hidden || !here()) return;
    const steps = task.value.split(/\n+|,?\s+(?:затем|потом)\s+|\s+и\s+(?=(?:опиши|расскажи|покажи|объясни|нажми|выдели|открой|перечисли)\s)/i)
      .map(v => v.trim().replace(/,$/, '')).filter(Boolean);
    result.hidden = false;
    log.replaceChildren();
    if (!steps.length || steps.length > 6 || steps.some(s => s.length > 260)) {
      note.textContent = 'Введите от 1 до 6 команд по 260 символов.';
      return;
    }
    clearGuide();
    const mode=chooser.value;
    if(mode==='plan'||mode==='guide'){
      const targets=job.screen.controls||[];
      for(const line of steps){
        const words=line.replace(/[«»"?!]/g,'').replace(/^(?:(?:где|нажми|открой|кнопку|кнопка|подсвети|на) +)+/i,'').trim().toLowerCase();
        let hits=targets.filter(x=>x.label.toLowerCase()===words);
        if(!hits.length)hits=targets.filter(x=>x.label.toLowerCase().includes(words));
        if(/^(найди|введи|поищи) /i.test(words))hits=targets.filter(x=>x.kind==='fill'&&/поиск|искать|search/i.test(x.label));
        const label=hits.length===1?hits[0].label:hits.length?'Уточните кнопку':'Проверьте после предыдущего шага';
        const li=document.createElement('li');li.textContent=line+' → '+label;log.append(li);
        if(mode==='guide'&&hits.length===1){highlight(hits[0]);break}
      }
      note.textContent='Предпросмотр. На странице ничего не выполнено.';
      return;
    }
    const controller = new AbortController(), {signal} = controller;
    const cancel = () => controller.abort();
    const observer = new MutationObserver(() => { if (!here()) cancel(); });
    observer.observe(main, {childList:true, subtree:true});
    window.addEventListener('pagehide', cancel, {signal});
    const interrupt = event => {
      if (!box.contains(event.target) && event.target.closest('.br-stage,.br-livebar,.br-tabs,.br-actions,.br-extra')) cancel();
    };
    for (const event of ['pointerdown','wheel','keydown']) view.addEventListener(event, interrupt, {capture:true, signal});
    go.hidden = task.readOnly = examples.hidden = true;
    stop.hidden = false;
    stop.onclick = cancel;
    window.addEventListener('mango-artex-stop',cancel,{signal});
    let escTime=-2000;
    window.addEventListener('keydown',ev=>{
      if(ev.key==='Escape'){if(performance.now()-escTime<1100)cancel();escTime=performance.now()}
    },{signal});
    if(mode!=='auto')window.addEventListener('blur',cancel,{signal});
    let page = job.screen.url;
    const origin = new URL(page).origin;
    function check() {
      if (!here() || signal.aborted) throw new DOMException('Стоп','AbortError');
      if (job.screen.url !== page || new URL(page).origin !== origin)
        throw Error('Адрес изменился. Проверьте страницу перед продолжением.');
    }
    async function send(path, body) {
      check();
      const response = await fetch('api/jobs/' + job.id + '/' + path, {
        method:'POST', headers:{'X-Mango':'1','Content-Type':'application/json'},
        body: JSON.stringify({...body, page}), signal, cache:'no-store'
      });
      const data = await response.json();
      if (!response.ok) throw Error(typeof data.detail === 'string' ? data.detail : 'Mango не смог выполнить шаг.');
      if (!here() || signal.aborted) throw new DOMException('Стоп','AbortError');
      return data;
    }
    function add(text) {
      const li = document.createElement('li');
      li.textContent = text;
      log.append(li);
      result.scrollTop = result.scrollHeight;
    }
    try {
      let n = 0, readOnly = false;
      while (steps.length) {
        check();
        const line = steps.shift();
        note.textContent = 'Шаг ' + (++n) + ' · ' + line + '…';
        if (/^(?:(?:покажи|открой|посмотри)\s+)?(?:исходный\s+)?код страницы[.!]?$/i.test(line)) {
          await view.showMarkup();
          check();
          add('Разметка публичной страницы открыта в DevTools');
          continue;
        }
        const plan = await send('tab-agent', {task:line, read_only:readOnly});
        readOnly = false;
        check();
        if (plan.answer) {
          add('Ответ ИИ · ' + plan.answer);
          continue;
        }
        const action = plan.action;
        if (!['up','down','fill','click'].includes(action?.op)) throw Error('Недоступная команда.');
        const label = {up:'Вверх', down:'Вниз', click:'Нажать «' + action.expected + '»',
          fill:'Ввести «' + action.value + '» в поле «' + action.expected + '»'}[action.op];
        if (mode==='background' && (plan.confirm||action.target)) throw Error('Переход требует режима по шагам.');
        if (plan.confirm || mode==='drive') {
          note.textContent = label + (action.target ? ' → ' + action.target : '') + '?';
          yes.hidden = false;
          result.scrollTop = result.scrollHeight;
          await new Promise(resolve => {
            const expiry=setTimeout(cancel,30000);
            yes.onclick = ()=>{clearTimeout(expiry);resolve()};
            signal.addEventListener('abort',()=>clearTimeout(expiry),{once:true});
            signal.addEventListener('abort', resolve, {once:true});
          });
          yes.hidden = true;
        }
        check();
        note.textContent = label + '…';
        const data = await send('act', action);
        if (!data.screen || data.id !== job.id) throw Error('Вкладка больше недоступна.');
        job.result = data.result;
        view.paintFrame(data.screen, true);
        page = data.screen.url;
        add(label + ' ✓');
        if (plan.search) steps.unshift('Нажми кнопку поиска');
        if (plan.follow_up) {
          readOnly = true;
          steps.unshift(line);
        }
      }
      note.textContent = 'Готово · шагов выполнено ' + n;
    } catch (err) {
      note.textContent = signal.aborted ? 'Остановлено. Уже отправленный шаг может завершиться.' :
        err instanceof TypeError || err instanceof SyntaxError ? 'Связь прервалась. Проверьте страницу. Команды автоматически не повторяются.' : err.message;
    } finally {
      observer.disconnect();
      cancel();
      stop.hidden = yes.hidden = true;
      go.hidden = examples.hidden = task.readOnly = false;
      yes.onclick = stop.onclick = null;
    }
  };
}
