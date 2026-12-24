// Bundle with three@0.180.0 and esbuild@0.25.10. Everything runs in the browser.
import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';

function release(obj) {
  obj?.traverse((n) => {
    n.geometry?.dispose();
    for (const m of [].concat(n.material || [])) {
      for (const v of Object.values(m))
        if (v?.isTexture) {
          v.source?.data?.close?.();
          v.dispose();
        }
      m.dispose();
    }
  });
}
function checkGLB(buf) {
  const v = new DataView(buf);
  if (
    buf.byteLength < 24 ||
    v.getUint32(0, true) !== 0x46546c67 ||
    v.getUint32(4, true) !== 2 ||
    v.getUint32(8, true) !== buf.byteLength ||
    v.getUint32(16, true) !== 0x4e4f534a
  )
    throw Error('Выберите GLB 2.0.');
  const size = v.getUint32(12, true);
  if (size > 4 * 1024 ** 2 || size + 20 > buf.byteLength) throw Error('Слишком большое описание модели.');
  const d = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, size)));
  if (
    d.buffers?.length !== 1 ||
    d.buffers[0].uri != null ||
    d.images?.some((i) => i.uri != null || !['image/jpeg', 'image/png'].includes(i.mimeType)) ||
    d.extensionsUsed?.some((k) =>
      ['EXT_meshopt_compression', 'KHR_draco_mesh_compression', 'EXT_mesh_gpu_instancing'].includes(k),
    )
  )
    throw Error('Нужен несжатый GLB со встроенными данными и текстурами PNG или JPEG.');
  if (
    (d.nodes?.length || 0) > 2500 ||
    (d.images?.length || 0) > 32 ||
    (d.accessors || []).reduce(
      (sum, a) => sum + (Number.isSafeInteger(a.count) && a.count >= 0 ? a.count : Infinity),
      0,
    ) > 5000000
  )
    throw Error('Модель слишком сложная для просмотра.');
}
export function mount(root, { esc, bytes, table, download }) {
  const el = (id) => root.querySelector('#ua-' + id);
  root.innerHTML = `<h3>Просмотр ресурсов</h3>
<p>Модели OBJ и GLB, анимации GLB, текстуры PNG и JPEG. Выбранные файлы остаются на устройстве.</p>
<div class="row"><button id="ua-demo">Пример с анимацией</button><a href="Mango-Crystal.glb" download>Скачать GLB</a></div>
<label>Открыть файл до 24 МиБ<input id="ua-file" type="file" accept=".glb,.obj,.png,.jpg,.jpeg,.json"></label>
<div id="ua-info" role="status"></div><div id="ua-preview"></div>
<div id="ua-controls" hidden><div class="row"><button id="ua-center">Сбросить ракурс</button><label><input type="checkbox" id="ua-wire"> Сетка</label></div>
<div id="ua-animation" hidden><label>Клип<select id="ua-clip"></select></label><div class="row"><button id="ua-play">Пауза</button><input id="ua-time" aria-label="Позиция в клипе" type="range" min="0" step=".001" value="0"><small id="ua-sec"></small></div></div></div>
<div id="ua-list"></div><button id="ua-save" hidden>Скачать отчёт JSON</button>
<details><summary>Изучить структуру проекта и пакетов Unity</summary>
<p>Скачайте <a href="mango_assets.py" download>mango_assets.py</a>, выполните команду для своего проекта и откройте полученный JSON в поле выше.</p><pre>python mango_assets.py Assets -o assets.json</pre>
<p>Также можно указать .unitypackage. Для своих .assets и .bundle дополнительно установите UnityPy. Доступна сводка по типам и размерам.</p></details>`;
  let stop = () => {},
    serial = 0,
    report;
  function reset() {
    serial++;
    stop();
    stop = () => {};
    el('preview').replaceChildren();
    el('controls').hidden = el('save').hidden = true;
    el('list').replaceChildren();
    el('info').textContent = 'Читаю данные…';
  }
  function ready(value, label) {
    report = value;
    el('save').hidden = false;
    el('info').textContent = label;
  }
  function inventory(data) {
    const rows = data?.items;
    if (
      data?.schema !== 'mango-assets/1' ||
      !Array.isArray(rows) ||
      rows.length > 5000 ||
      !rows.length ||
      rows.some(
        (x) =>
          typeof x?.kind !== 'string' ||
          typeof x?.name !== 'string' ||
          !Number.isSafeInteger(x.size) ||
          x.size < 0 ||
          typeof x.guid !== 'string',
      )
    )
      throw Error('Нужен JSON из mango_assets.py.');
    const keys = [...new Set(rows.map((x) => x.kind))].sort(),
      guids = rows.map((x) => x.guid).filter(Boolean);
    ready(
      data,
      `Ресурсов — ${rows.length} · ${bytes(rows.reduce((a, x) => a + x.size, 0))} · повторов GUID — ${guids.length - new Set(guids).size}${data.mode === 'project' ? ' · без GUID — ' + (rows.length - guids.length) : ''}`,
    );
    el('list').innerHTML =
      `<label>Тип<select id="ua-kind"><option value="">Все типы</option>${keys.map((k) => `<option>${esc(k)}</option>`).join('')}</select></label><label>Фильтр по имени или GUID<input id="ua-q" type="search"></label><div id="ua-rows"></div>`;
    const draw = () => {
      const q = el('q').value.trim().toLowerCase(),
        kind = el('kind').value;
      const found = rows.filter(
        (x) => (!kind || x.kind === kind) && (x.name + ' ' + x.guid).toLowerCase().includes(q),
      );
      el('rows').innerHTML =
        `<small>Показано ${Math.min(found.length, 150)} из ${found.length}</small>` +
        table([
          ['Путь или объект', 'Тип', 'Размер', 'GUID'],
          ...found.slice(0, 150).map((x) => [x.name, x.kind, bytes(x.size), x.guid]),
        ]);
    };
    el('kind').onchange = el('q').oninput = draw;
    draw();
  }
  function model(group, clips) {
    const frame = el('preview'),
      box = new T.Box3().setFromObject(group),
      size = box.getSize(new T.Vector3()).length(),
      center = box.getCenter(new T.Vector3());
    if (!Number.isFinite(size) || size < 1e-7) {
      release(group);
      throw Error('В модели нет видимой геометрии.');
    }
    const scene = new T.Scene(),
      cam = new T.PerspectiveCamera(36, 1, 0.01, 250);
    const stage = new T.Group();
    stage.add(group);
    stage.scale.setScalar(3 / size);
    stage.position.copy(center).multiplyScalar(-3 / size);
    scene.add(stage);
    const hemi = new T.HemisphereLight(0xf1f7ff, 0x7777aa, 2.1);
    scene.add(hemi);
    for (const [color, x, z] of [
      [0xfff5df, 3, 5],
      [0x78bcff, -4, -4],
    ]) {
      const light = new T.DirectionalLight(color, 2.3);
      light.position.set(x, 4, z);
      scene.add(light);
    }
    const grid = new T.GridHelper(9, 18, 0x7176bc, 0x343d68);
    grid.position.y = stage.position.y + (box.min.y * 3) / size - 0.08;
    scene.add(grid);
    let renderer;
    try {
      renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      release(scene);
      throw Error('Для просмотра 3D включите WebGL 2 в браузере.');
    }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    frame.append(renderer.domElement);
    const orbit = new OrbitControls(cam, renderer.domElement);
    orbit.enableDamping = true;
    orbit.maxDistance = 20;
    orbit.minDistance = 0.45;
    const home = () => {
      cam.position.set(3, 2.3, 5);
      orbit.target.set(0, 0, 0);
      orbit.update();
    };
    home();
    el('center').onclick = home;
    const resize = new ResizeObserver(() => {
      if (frame.clientWidth) {
        cam.aspect = frame.clientWidth / frame.clientHeight;
        cam.updateProjectionMatrix();
        renderer.setSize(frame.clientWidth, frame.clientHeight, false);
      }
    });
    resize.observe(frame);
    const mixer = new T.AnimationMixer(group);
    let action,
      clip,
      raf,
      last = performance.now();
    stop = () => {
      cancelAnimationFrame(raf);
      resize.disconnect();
      mixer.stopAllAction();
      mixer.uncacheRoot(group);
      orbit.dispose();
      release(scene);
      renderer.dispose();
      renderer.forceContextLoss();
      for (const name of ['play', 'wire', 'time', 'clip', 'center'])
        el(name).onclick = el(name).oninput = el(name).onchange = null;
    };
    const meshes = [];
    group.traverse((o) => {
      if (o.isMesh)
        meshes.push({
          name: o.name || 'Mesh',
          vertices: o.geometry.attributes.position.count,
          triangles: Math.floor((o.geometry.index || o.geometry.attributes.position).count / 3),
        });
    });
    el('wire').checked = false;
    el('wire').onchange = () =>
      group.traverse((o) => {
        if (o.isMesh) for (const m of [].concat(o.material)) m.wireframe = el('wire').checked;
      });
    el('controls').hidden = false;
    el('animation').hidden = !clips.length;
    const tracks = clips.map((c, i) => ({
      name: c.name || 'Клип ' + (i + 1),
      seconds: c.duration,
      tracks: c.tracks.length,
    }));
    el('clip').replaceChildren(...tracks.map((c, i) => new Option(c.name, i)));
    function play(running) {
      action.paused = !running;
      el('play').textContent = running ? 'Пауза' : 'Играть';
    }
    function change() {
      mixer.stopAllAction();
      clip = clips[+el('clip').value];
      action = mixer.clipAction(clip).reset().play();
      el('time').max = clip.duration;
      play(true);
    }
    if (clips.length) {
      el('clip').onchange = change;
      change();
      el('play').onclick = () => play(action.paused);
      el('time').oninput = () => {
        play(false);
        action.time = +el('time').value;
        mixer.update(0);
      };
    }
    const tick = (t) => {
      raf = requestAnimationFrame(tick);
      if (!frame.clientWidth) return;
      mixer.update(Math.min(0.1, Math.max(0, (t - last) / 1000)));
      last = t;
      orbit.update();
      renderer.render(scene, cam);
      if (action) {
        el('time').value = action.time;
        el('sec').textContent = action.time.toFixed(2) + ' / ' + clip.duration.toFixed(2) + ' с';
      }
    };
    tick(last);
    ready(
      { meshes, tracks },
      `Сеток — ${meshes.length} · треугольников — ${meshes.reduce((a, b) => a + b.triangles, 0)} · клипов — ${clips.length}`,
    );
    el('list').innerHTML =
      '<details><summary>Геометрия и клипы</summary>' +
      table([
        ['Сетка', 'Вершины', 'Треугольники'],
        ...meshes.slice(0, 100).map((o) => [o.name, o.vertices, o.triangles]),
      ]) +
      (tracks.length
        ? table([
            ['Клип', 'Длина, с', 'Дорожки'],
            ...tracks.slice(0, 100).map((o) => [o.name, o.seconds, o.tracks]),
          ])
        : '') +
      '</details>';
  }
  async function open(file) {
    reset();
    const seq = serial;
    try {
      if (!file) {
        const r = await fetch('Mango-Crystal.glb');
        if (!r.ok) throw Error('Пример недоступен.');
        file = new File([await r.blob()], 'Crystal.glb');
      }
      if (file.size > 24 * 1024 ** 2) throw Error('Выберите файл до 24 МиБ.');
      const ext = file.name.split('.').pop().toLowerCase(),
        buf = await file.arrayBuffer();
      if (seq !== serial) return;
      if (ext === 'json') return inventory(JSON.parse(new TextDecoder().decode(buf)));
      if (['jpg', 'jpeg', 'png'].includes(ext)) {
        const img = new Image(),
          url = URL.createObjectURL(file);
        stop = () => URL.revokeObjectURL(url);
        img.src = url;
        await img.decode();
        if (seq !== serial) return;
        img.alt = 'Текстура';
        el('preview').append(img);
        img.onclick = () => img.classList.toggle('uaPixel');
        ready(
          { width: img.naturalWidth, height: img.naturalHeight, bytes: file.size },
          `${img.naturalWidth} × ${img.naturalHeight} · ${bytes(file.size)} · нажмите для просмотра 1:1`,
        );
        return;
      }
      if (ext === 'obj') {
        const text = new TextDecoder('utf-8', { fatal: true }).decode(buf);
        if (text.includes('\0') || text.length > 9000000) throw Error('Нужен OBJ до 9 млн символов.');
        return model(new OBJLoader().parse(text), []);
      }
      if (ext !== 'glb') throw Error('Формат не поддерживается.');
      checkGLB(buf);
      const manager = new T.LoadingManager();
      manager.setURLModifier((u) => {
        if (!u.startsWith('blob:')) throw Error('Загрузка внешних файлов отключена.');
        return u;
      });
      const gltf = await new GLTFLoader(manager).parseAsync(buf, '');
      if (seq !== serial) {
        release(gltf.scene);
        return;
      }
      model(
        gltf.scene,
        gltf.animations.filter((c) => c.duration > 0),
      );
    } catch (e) {
      if (seq === serial) {
        reset();
        el('info').textContent = 'Не удалось открыть. ' + e.message.slice(0, 160);
      }
    }
  }
  el('demo').onclick = () => open();
  el('file').onchange = (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (file) open(file);
  };
  el('save').onclick = () =>
    download(JSON.stringify(report, null, 2), 'Mango-assets.json', 'application/json');
  return reset;
}
