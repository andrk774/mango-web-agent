'use strict';
window.tripo11 = async function (root, catalog) {
  const canView = catalog.items.some(x => x.id === 'modelview' && x.enabled);
  const prefix = 'plugins/tripo/', storage = 'mango.tripo.lastTask';
  const idPattern = /^[A-Za-z0-9_-]{1,96}$/;
  const $t = id => root.querySelector('#tr-' + id);
  const link = (url, name) => '<a href="' + url + '" target="_blank" rel="noopener noreferrer">' + name + ' <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 13 13 3M3 3h10v10" stroke="currentColor" stroke-width="1.6" fill="none"/></svg></a>';
  root.innerHTML = `<div class="tr11">
    <div class="tr11-banner">
      <svg viewBox="0 0 90 90" width="76" height="76" aria-hidden="true">
        <path fill="#978bff" d="M44 3 82 24 45 45 8 24Z"/><path fill="#6148df" d="M8 24 45 45 45 87 8 65Z"/>
        <path fill="#3327a5" d="M82 24 45 45 45 87 82 65Z"/>
        <path stroke="#fff" stroke-opacity=".75" fill="none" d="M8 24 45 45 82 24M45 45V87M8 24 45 3 82 24 82 65 45 87 8 65ZM8 24 45 87 82 24 8 24M45 3V45"/>
      </svg>
      <div class="grow"><strong>Создание 3D-моделей</strong><p id="tr-config" role="status">Проверяю настройки Mango…</p></div>
      ${link('https://www.tripo3d.ai/ru','Сайт Tripo3D')}
    </div>
    <div class="tr11-grid">
      <section class="panel"><h2>Новая модель</h2>
        <div class="tr11-mode"><button id="tr-text" aria-pressed="true">По тексту</button><button id="tr-photo" aria-pressed="false">По фото</button></div>
        <div id="tr-textbox">
          <label for="tr-prompt">Опишите один объект</label>
          <textarea id="tr-prompt" rows="5" maxlength="500" placeholder="Например, керамический чайник с деревянной ручкой, матовая глазурь цвета шалфея"></textarea>
          <div class="row"><button class="small" id="tr-copy">Скопировать описание</button><small id="tr-count">0 / 500</small></div>
        </div>
        <div id="tr-imagebox" hidden>
          <label for="tr-file">PNG или JPEG до 20 МБ</label>
          <input id="tr-file" type="file" accept="image/png,image/jpeg">
          <img id="tr-img" alt="Изображение для Tripo" hidden>
          <small id="tr-size">Фотография будет уменьшена до 1536 пикселей и 480 КиБ, если нужно. Прозрачность может смениться белым фоном.</small>
        </div>
        <div id="tr-sendbox" hidden>
          <small>Tripo получит выбранное описание или подготовленную копию фото. Генерация расходует кредиты API.</small>
          <button id="tr-send" class="primary" disabled>Создать в Tripo</button>
        </div>
        <div class="tr11-help" id="tr-help">Для генерации внутри Mango нужен <code>TRIPO_API_KEY</code> на сервере. Кредиты API оплачиваются отдельно от подписки Studio. Можно скопировать описание и использовать его на сайте Tripo.</div>
        <div class="row">${link('https://developers.tripo3d.ai/ru/docs','Документация API')}
          <button id="tr-check" class="small" hidden>Проверить ключ</button></div>
        <div id="tr-note" role="status"></div>
      </section>
      <div class="tr11-right">
        <section class="panel" id="tr-task" hidden>
          <h2>Задача Tripo</h2>
          <label for="tr-id">Номер задачи API</label>
          <input id="tr-id" placeholder="task_id" autocomplete="off" maxlength="96" spellcheck="false">
          <div class="row"><button id="tr-status" disabled>Проверить статус</button><button class="small" id="tr-pause" hidden>Пауза</button></div>
          <progress id="tr-progress" aria-label="Готовность модели" max="100" hidden></progress>
          <div role="status" id="tr-state">Здесь появится ход генерации.</div>
          <div id="tr-result" class="row" hidden>
            <button id="tr-preview" class="primary" ${canView?'':'disabled'}>Открыть в 3D</button><button id="tr-save">Скачать GLB</button>
          </div>
          <small>Последний номер сохраняется в этом браузере. Скачайте модель в течение 7 дней. Лимит скачивания в Mango — 48 МиБ.</small>
        </section>
        <section class="panel">
          <h2>Готовая модель</h2>
          <p>Откройте файл из Tripo Studio или Humanoit на этом устройстве. Загрузка на сервер и ключ API не нужны.</p>
          <button id="tr-import" ${canView?'':'disabled'}>${icon('unity')} Открыть GLB или OBJ</button>
          <button id="tr-demo" ${canView?'':'hidden'}>Посмотреть пример Mango</button>
          <input type="file" id="tr-local" accept=".glb,.obj" hidden>
          <small>${canView?'Просмотрщик поддерживает GLB 2.0 до 24 МиБ и OBJ до 6 МиБ. Сжатие Draco и Meshopt не поддерживается.':'Включите плагин «Unity · просмотр 3D» в каталоге.'}</small>
          <details id="tr-humanoit"><summary>Персонаж из Humanoit</summary>
            <p>${link('https://humanoit.dev/','Открыть редактор Humanoit')} · ${link('https://github.com/azakhary/humanoit/blob/main/docs/editor.md','Руководство')}</p>
            <p>Сохраните редактируемый проект .humanoit. Выберите Export → Rigged model для GLB с одеждой в текущей позе или Surface model для геометрии OBJ. Откройте результат кнопкой выше.</p>
            <small>Здесь доступен просмотр модели. Редактирование проекта, симуляция ткани и анимация остаются в Humanoit.</small>
          </details>
          <div id="tr-localerror" role="status"></div>
        </section>
      </div>
    </div>
  </div>`;
  let imageMode = false, image = null, url = '', preparing = 0, configured = false, submitting = false;
  let generation = 0, timeout, completed = '';
  function stop() {
    generation++;
    clearTimeout(timeout);
    $t('pause').hidden = true;
    $t('status').disabled = !configured || submitting;
  }
  p6Cleanup = () => { stop(); preparing++; if (url) URL.revokeObjectURL(url); };
  function update() {
    $t('send').disabled = submitting || !configured || !(imageMode ? image : $t('prompt').value.trim());
    $t('count').textContent = $t('prompt').value.length + ' / 500';
  }
  function mode(next) {
    imageMode = next;
    $t('textbox').hidden = next;
    $t('imagebox').hidden = !next;
    $t('text').setAttribute('aria-pressed',String(!next));
    $t('photo').setAttribute('aria-pressed',String(next));
    $t('note').textContent = !configured && next ? 'Без API загрузите оригинал самостоятельно на сайте Tripo.' : '';
    update();
  }
  $t('text').onclick = () => mode(false);
  $t('photo').onclick = () => mode(true);
  $t('prompt').oninput = update;
  $t('copy').onclick = () => copy($t('prompt').value).catch(e => notify(e.message));
  async function prepare(source) {
    if (!source || !['image/png','image/jpeg'].includes(source.type) || source.size > 20000000)
      throw Error('Выберите PNG или JPEG до 20 МБ.');
    const bitmap = await createImageBitmap(source);
    try {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      const toBlob = (type, q) => new Promise(resolve => canvas.toBlob(resolve,type,q));
      for (let scale = Math.min(1,1536/Math.max(bitmap.width,bitmap.height)); scale > 0; scale *= 0.75) {
        canvas.width = Math.max(1,Math.round(bitmap.width * scale));
        canvas.height = Math.max(1,Math.round(bitmap.height * scale));
        if (source.type === 'image/png') {
          ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
          const png = await toBlob('image/png');
          if (png && png.size <= 480*1024) return png;
        }
        ctx.fillStyle = 'white';
        ctx.fillRect(0,0,canvas.width,canvas.height);
        ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
        const jpeg = await toBlob('image/jpeg',0.9);
        if (jpeg && jpeg.size <= 480*1024) return jpeg;
        if (Math.max(canvas.width, canvas.height) < 300) break;
      }
      throw Error('Не удалось уменьшить изображение.');
    } finally { bitmap.close(); }
  }
  $t('file').onchange = async e => {
    const serial = ++preparing;
    image = null;
    if (url) URL.revokeObjectURL(url);
    $t('img').hidden = true;
    $t('size').textContent = 'Подготовка фото на устройстве…';
    update();
    try {
      const blob = await prepare(e.target.files[0]);
      if (serial !== preparing) return;
      image = blob;
      url = URL.createObjectURL(image);
      $t('img').src = url;
      $t('img').hidden = false;
      $t('size').textContent = 'К отправке — ' + (image.type === 'image/png' ? 'PNG' : 'JPEG') + ', ' + Math.ceil(image.size/1024) + ' КиБ. Проверьте изображение.';
    } catch (err) {
      if (serial === preparing) $t('size').textContent = 'Не удалось подготовить фото. Выберите PNG или JPEG до 20 МБ.';
    }
    update();
  };
  function openFile(file) {
    if (root.isConnected && canView) go('plugins',{id:'modelview',modelFile:file});
  }
  $t('demo').onclick = () => openFile();
  $t('import').onclick = () => $t('local').click();
  $t('local').onchange = e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const max = /\.glb$/i.test(file.name) ? 24 : /\.obj$/i.test(file.name) ? 6 : 0;
    if (!file.size || file.size > max*1024**2) {
      $t('localerror').textContent = 'Выберите GLB до 24 МиБ или OBJ до 6 МиБ.';
      return;
    }
    openFile(file);
  };
  function reset() {
    stop();
    completed = '';
    $t('result').hidden = $t('progress').hidden = true;
    $t('state').textContent = '';
  }
  const labels = {queued:'В очереди',running:'Создаётся модель',success:'Модель готова',failed:'Генерация не удалась',cancelled:'Задача отменена',expired:'Срок хранения истёк',banned:'Задача отклонена',unknown:'Tripo пока не сообщил состояние'};
  function watch(id) {
    reset();
    if (!idPattern.test(id)) { $t('state').textContent='Укажите номер задачи Tripo.'; return; }
    const run = generation;
    const until = Date.now()+10*60*1000;
    $t('pause').hidden = false;
    $t('status').disabled = true;
    $t('state').textContent = 'Проверяю задачу…';
    async function poll() {
      try {
        const r = await api(prefix+'tasks/'+id);
        if (run !== generation) return;
        $t('state').textContent = labels[r.status] || 'Неизвестный статус.';
        if (['queued','running','unknown'].includes(r.status)) {
          $t('progress').hidden = false;
          $t('progress').value = r.progress;
          $t('state').textContent += ' · '+r.progress+'%';
          if (Date.now() < until) { timeout = setTimeout(poll,3000); return; }
          $t('state').textContent += '. Автопроверка приостановлена через 10 минут.';
        } else if (r.ready) {
          completed = id;
          $t('result').hidden = false;
        } else if (r.status === 'success') $t('state').textContent = 'В ответе нет ссылки на модель.';
      } catch (e) {
        if (run !== generation) return;
        $t('state').textContent = e.message+' Можно снова проверить статус по номеру.';
      }
      $t('progress').hidden = true;
      stop();
    }
    poll();
  }
  $t('id').oninput = reset;
  $t('pause').onclick = () => { stop(); $t('state').textContent = 'Проверка приостановлена. Задача в Tripo продолжает выполняться.'; };
  $t('status').onclick = () => watch($t('id').value.trim());
  async function request(path, body) {
    const r = await fetch('api/'+prefix+path,{method:body?'POST':'GET',headers:{'X-Mango':'1'},body,cache:'no-store',redirect:'error'});
    if (!r.ok) {
      const d = await r.json().catch(()=>({}));
      throw Error(typeof d.detail === 'string' ? d.detail : 'Сервер не ответил (HTTP '+r.status+').');
    }
    return r;
  }
  $t('send').onclick = async () => {
    if (submitting || $t('send').disabled) return;
    if (!confirm('Передать '+(imageMode?'подготовленное фото':'описание')+' в Tripo3D и запустить одну генерацию? Tripo спишет кредиты API по вашему тарифу.')) return;
    const body = new FormData();
    body.set('confirm','yes');
    if (imageMode) body.set('file', image, image.type==='image/png'?'reference.png':'reference.jpg');
    else body.set('prompt',$t('prompt').value.trim());
    submitting = true;
    reset();
    $t('id').disabled = true;
    $t('note').textContent = 'Отправляю в Tripo…';
    update();
    try {
      const response = await request('generate',body);
      const r = await response.json();
      if (typeof r.task_id !== 'string' || !idPattern.test(r.task_id)) throw Error('Нет номера задачи.');
      try { localStorage.setItem(storage, r.task_id); } catch {}
      if (!root.isConnected) return;
      $t('id').value = r.task_id;
      $t('note').textContent = 'Задача создана. Сохраните её номер.';
      watch(r.task_id);
    } catch (e) {
      $t('note').textContent = e.message+' Перед повторным запуском проверьте кабинет Tripo во избежание двойного списания.';
    } finally {
      submitting = false;
      $t('id').disabled = false;
      $t('status').disabled = !$t('pause').hidden;
      update();
    }
  };
  $t('save').onclick = () => download(prefix+'tasks/'+completed+'/model','Tripo-'+completed+'.glb');
  $t('preview').onclick = async e => {
    const id = completed, run = generation, button = e.currentTarget;
    button.disabled = true;
    try {
      const res = await request('tasks/'+id+'/model');
      if (!res.headers.get('content-type')?.includes('model/gltf-binary')) throw Error('Модель недоступна.');
      const blob = await res.blob();
      if (blob.size > 24*1024**2) throw Error('Для просмотра нужна модель до 24 МиБ. Скачайте GLB.');
      if (run===generation) openFile(new File([blob],'Tripo-'+id+'.glb'));
    } catch (err) { if (run===generation) $t('state').textContent = err.message; }
    finally { button.disabled = false; }
  };
  $t('check').onclick = async e => {
    const button = e.currentTarget;
    button.disabled = true;
    try { await api(prefix+'check'); $t('note').textContent='Tripo подтвердил доступ к API.'; }
    catch(err) { $t('note').textContent=err.message; }
    finally { button.disabled=false; }
  };
  try { $t('id').value = localStorage.getItem(storage) || ''; } catch {}
  try {
    const cfg = await api(prefix+'config');
    configured = cfg.configured;
    $t('task').hidden = !configured;
    $t('config').textContent = configured ? 'Ключ задан · '+cfg.model+' · можно проверить подключение' : 'Ключ API не задан · доступен локальный просмотр';
    $t('check').hidden = $t('sendbox').hidden = !configured;
    $t('help').hidden = configured;
    $t('status').disabled = !configured;
    $t('state').textContent = !configured ? 'Для проверки нужен ключ API на сервере.' : 'Введите номер или запустите новую задачу.';
    update();
  } catch (err) { $t('config').textContent = err.message; }
};
