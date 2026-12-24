import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { STLExporter } from 'three/addons/exporters/STLExporter.js';

const MiB = 1024 ** 2;
class ModelError extends Error {}
function requireModel(ok, message = 'Модель слишком сложная или повреждена.') {
  if (!ok) throw new ModelError(message);
}

// Cap decoded pixels before passing embedded images to the browser.
function pixels(view, type) {
  function area(w, h) {
    requireModel(w && h && w <= 4096 && h <= 4096, 'Текстура больше 4096 × 4096.');
    return w * h;
  }
  if (type === 'image/png' && view.getUint32(0) === 0x89504e47)
    return area(view.getUint32(16), view.getUint32(20));
  if (type === 'image/jpeg' && view.getUint16(0) === 0xffd8) {
    for (let i = 2; i + 9 <= view.byteLength && view.getUint8(i) === 255;) {
      const marker = view.getUint8(i + 1);
      if ([192, 193, 194].includes(marker)) return area(view.getUint16(i + 7), view.getUint16(i + 5));
      if (marker === 218) break;
      i += 2 + view.getUint16(i + 2);
    }
  }
  throw new ModelError('Нужны встроенные текстуры PNG или JPEG.');
}

function checkGLB(buffer) {
  const view = new DataView(buffer);
  const u32 = i => view.getUint32(i, true);
  requireModel(view.byteLength >= 28 && u32(0) === 0x46546c67 && u32(4) === 2 &&
    u32(8) === view.byteLength && u32(16) === 0x4e4f534a, 'Выберите файл GLB 2.0.');
  const length = u32(12), bin = 28 + length;
  requireModel(length <= 3 * MiB && u32(bin - 4) === 0x004e4942 && bin + u32(bin - 8) === view.byteLength);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, length)));
  const {buffers, bufferViews, accessors, nodes, images = [], textures = [], materials = []} = json;
  requireModel(buffers.length === 1 && !('uri' in buffers[0]) &&
    images.every(img => !('uri' in img) && Number.isInteger(img.bufferView)),
    'Внешние ссылки отключены. Встройте файлы в GLB.');
  requireModel(!json.extensionsUsed?.some(k =>
    ['KHR_draco_mesh_compression', 'EXT_meshopt_compression', 'EXT_mesh_gpu_instancing'].includes(k)),
    'Нужен GLB без сжатия геометрии и GPU-инстансинга.');
  requireModel(nodes.length <= 2000 && images.length <= 24 && textures.length <= 48 && materials.length <= 256);
  let bytes = 0, elements = 0, faces = 0, parts = 0, texels = 0, morphs = 0;
  for (const b of bufferViews) {
    const offset = b.byteOffset ?? 0;
    requireModel(Number.isSafeInteger(offset) && offset >= 0 && Number.isSafeInteger(b.byteLength) &&
      b.byteLength > 0 && offset + b.byteLength <= buffer.byteLength - bin && !b.extensions?.EXT_meshopt_compression);
    requireModel((bytes += b.byteLength) <= 48 * MiB);
  }
  for (const img of images) {
    const b = bufferViews[img.bufferView];
    texels += pixels(new DataView(buffer, bin + (b.byteOffset ?? 0), b.byteLength), img.mimeType);
    requireModel(texels <= 16 * MiB, 'Суммарное разрешение текстур больше 16 Мп.');
  }
  for (const a of accessors)
    requireModel(Number.isSafeInteger(a.count) && a.count > 0 && (elements += a.count) <= 4000000);
  for (const node of nodes) {
    requireModel(!node.extensions?.EXT_mesh_gpu_instancing);
    if (node.mesh == null) continue;
    for (const p of json.meshes[node.mesh].primitives) {
      requireModel(++parts <= 2000 && (p.mode ?? 4) === 4 &&
        (p.targets?.length || 0) <= 32 && !p.extensions?.KHR_draco_mesh_compression);
      const vertices = accessors[p.attributes.POSITION].count;
      const count = p.indices == null ? vertices : accessors[p.indices].count;
      requireModel(count % 3 === 0 && (faces += count / 3) <= 600000);
      requireModel((morphs += vertices * (p.targets?.length || 0)) <= 1000000);
    }
  }
}

async function parse(file) {
  const obj = /\.obj$/i.test(file.name);
  requireModel(obj || /\.glb$/i.test(file.name), 'Выберите .glb или .obj.');
  requireModel(file.size <= (obj ? 6 : 24) * MiB, 'Допустимый размер GLB до 24 МиБ, OBJ до 6 МиБ.');
  if (obj) {
    const text = (await file.text()).replace(/^[ \t]*(?:#|mtllib(?:[ \t]|$)).*$/gm, '');
    requireModel((text.match(/\n/g)?.length || 0) <= 350000);
    let parts = 0, triangles = 0;
    for (const line of text.split('\n')) {
      requireModel(line.length <= 8192 && !line.trimEnd().endsWith('\\'));
      if (/^\s*(o|g|usemtl)\s/.test(line)) requireModel(++parts <= 2000);
      if (/^\s*f\s/.test(line)) {
        const corners = line.trim().split(/\s+/).length - 1;
        requireModel(corners >= 3 && (triangles += corners - 2) <= 200000);
      }
    }
    requireModel(triangles > 0, 'В OBJ не найдены грани.');
    return {scene: new OBJLoader().parse(text), animations: []};
  }
  const buffer = await file.arrayBuffer();
  checkGLB(buffer);
  const manager = new T.LoadingManager();
  manager.setURLModifier(url => {
    requireModel(url.startsWith('blob:'), 'Загрузка внешних ресурсов отключена.');
    return url;
  });
  const loader = new GLTFLoader(manager);
  // TextureLoader uses img-src blob: instead of fetching the texture via connect-src.
  loader.register(parser => {
    parser.textureLoader = new T.TextureLoader(manager);
    return {name: 'MangoEmbeddedImages'};
  });
  return loader.parseAsync(buffer, '');
}

function dispose(model) {
  for (const scene of model.scenes || [model.scene]) scene.traverse(node => {
    node.geometry?.dispose();
    node.skeleton?.dispose();
    for (const mat of [].concat(node.material || [])) {
      for (const prop of Object.values(mat)) if (prop?.isTexture) prop.dispose();
      mat.dispose();
    }
  });
}

window.startModel9 = function(root, initialFile) {
  root.innerHTML = `<style>
    #m9status{overflow-wrap:anywhere}
    #m9stage{position:relative;height:clamp(280px,47vh,540px);background:radial-gradient(ellipse at 45% 35%,#384673,#151b36 78%);border-radius:14px;overflow:hidden}
    #m9stage canvas{width:100%;height:100%;cursor:grab}
    #m9stage canvas:active{cursor:grabbing}
    #m9stage small{position:absolute;left:16px;bottom:12px;color:#dce3ff;pointer-events:none}
    #m9controls{gap:16px}
    #plugins6 #m9controls label{display:flex;align-items:center;gap:6px}
    #plugins6 #m9controls input{margin:0;padding:2px;accent-color:var(--brand)}
    #plugins6 #m9color{width:48px;height:34px;cursor:pointer}
    #plugins6 #m9light{width:105px}
    #plugins6 #m9clip{width:auto;max-width:100%}
    #m9stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(105px,100%),1fr));gap:10px}
    #m9stats strong{display:block;font-size:19px;font-variant-numeric:tabular-nums}
    #m9stats div{padding:10px 14px;background:var(--soft);border-radius:12px}
  </style>
  <div class="column">
    <div class="row">
      <button id="m9open" class="primary">${icon('plus')} Открыть модель</button>
      <input type="file" hidden id="m9file" accept=".glb,.obj">
      <button id="m9demo">${icon('box')} Пример</button>
      <span class="grow"></span>
      <a download href="Mango-Crystal.glb">Скачать пример GLB</a>
    </div>
    <small>GLB со встроенными ресурсами до 24 МиБ или OBJ без MTL до 6 МиБ. Файл остаётся на устройстве.</small>
    <div id="m9status" role="status"></div>
    <div id="m9tools" class="column" hidden>
      <div id="m9stage"><small>Поворот пальцем или мышью · масштаб щипком или колесом</small></div>
      <div class="row" id="m9controls">
        <button id="m9reset" class="small">${icon('repeat')} Сбросить ракурс</button>
        <label>Свет<input type="range" id="m9light" min="0" max="200" value="100"></label>
        <label>Цвет<input type="color" id="m9color"></label>
        <button class="small" id="m9restore">Исходные цвета</button>
        <label><input type="checkbox" id="m9wire">Каркас</label>
      </div>
      <div class="row" id="m9animation" hidden>
        <select id="m9clip" aria-label="Клип анимации"></select>
        <button id="m9play">Играть</button><button id="m9stop">Стоп</button>
        <input class="grow" type="range" min="0" step="0.001" id="m9seek" aria-label="Позиция клипа">
      </div>
    </div>
    <div id="m9info" class="column" hidden>
      <div id="m9stats"></div>
      <div class="row">
        <button id="m9png">${icon('save')} Снимок PNG</button>
        <button id="m9stl">${icon('save')} Скачать STL</button>
        <small>STL сохраняет геометрию без материалов и анимации.</small>
      </div>
    </div>
  </div>`;
  const el = key => root.querySelector('#m9' + key);
  const lifetime = new AbortController();
  let cleanup = () => {};
  function mount(model, file) {
    const group = model.scene, clips = model.animations.filter(clip => clip.duration > 0);
    function bounds() {
      group.updateMatrixWorld(true);
      return new T.Box3().setFromObject(group, true).getBoundingSphere(new T.Sphere());
    }
    const colors = new Map();
    let meshes = 0, vertices = 0, triangles = 0;
    group.traverse(obj => {
      if (!obj.isMesh) return;
      meshes++;
      const g = obj.geometry;
      vertices += g.attributes.position.count;
      triangles += (g.index || g.attributes.position).count / 3;
      for (const mat of [].concat(obj.material)) colors.set(mat, mat.color.clone());
    });
    requireModel(meshes > 0 && triangles > 0 && triangles <= 600000 && Number.isInteger(triangles));
    const events = new AbortController();
    const on = (key, handler, event = 'click') => el(key).addEventListener(event, handler, {signal: events.signal});
    let renderer, controls, observer, mixer, frame;
    cleanup = () => {
      events.abort();
      cancelAnimationFrame(frame);
      observer?.disconnect();
      controls?.dispose();
      mixer?.stopAllAction();
      dispose(model);
      renderer?.dispose();
      renderer?.forceContextLoss();
      renderer?.domElement.remove();
    };
    const stem = file.name.slice(0, -4);
    on('stl', () => {
      group.updateMatrixWorld(true);
      mvDownload(new STLExporter().parse(group, {binary: true}), stem + '.stl', 'model/stl');
    });
    el('stats').innerHTML = Object.entries({Сеток: meshes, Вершин: vertices, Треугольников: triangles,
      Материалов: colors.size, Клипов: clips.length})
      .map(([label, value]) => `<div><small>${label}</small><strong>${value.toLocaleString('ru')}</strong></div>`).join('');
    el('info').hidden = false;
    el('status').innerHTML = `<strong>${esc(file.name)}</strong>`;
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-label', 'Трёхмерная модель');
    const context = canvas.getContext('webgl2', {alpha: true, antialias: true});
    el('png').hidden = !context;
    if (!context) {
      const {radius} = bounds();
      requireModel(Number.isFinite(radius) && radius > 0, 'Нет видимой геометрии.');
      el('status').append(' · Включите WebGL 2 для просмотра. Сводка и экспорт STL доступны.');
      return;
    }
    renderer = new T.WebGLRenderer({canvas, context, alpha: true, antialias: true});
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    el('tools').hidden = false;
    const stage = el('stage');
    stage.append(canvas);
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(38);
    const sky = new T.HemisphereLight(0xffffff, 0xbbc4ff, 1.6);
    const key = new T.DirectionalLight(0xfff5df, 2.5), rim = new T.DirectionalLight(0x95caff, 2);
    key.position.set(3, 4, 4);
    rim.position.set(-3, 2, -4);
    scene.add(group, sky, key, rim);
    controls = new OrbitControls(camera, canvas);
    function render() { renderer.render(scene, camera); }
    const restPose = bounds();
    let framed = false;
    function reset() {
      const pose = bounds();
      const {center, radius} = !framed && pose.radius === 0 ? restPose : pose;
      if (!Number.isFinite(radius) || radius <= 0) {
        if (framed) return notify('В этом кадре нет видимой геометрии.');
        throw new ModelError('Нет видимой геометрии.');
      }
      framed = true;
      camera.near = radius / 100;
      camera.far = radius * 100;
      camera.updateProjectionMatrix();
      controls.minDistance = radius * .15;
      controls.maxDistance = radius * 40;
      controls.target.copy(center);
      camera.position.set(.65, .38, 1).setLength(3.3 * radius / Math.min(1, camera.aspect)).add(center);
      controls.update();
      render();
    }
    function resize() {
      if (!stage.clientWidth) return;
      camera.aspect = stage.clientWidth / stage.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(stage.clientWidth, stage.clientHeight, false);
    }
    resize();
    controls.addEventListener('change', render);
    observer = new ResizeObserver(() => { resize(); render(); });
    observer.observe(stage);
    on('reset', reset);
    el('wire').checked = false;
    el('light').value = 100;
    el('color').value = '#' + colors.values().next().value.getHexString();
    on('wire', () => {
      for (const mat of colors.keys()) mat.wireframe = el('wire').checked;
      render();
    }, 'change');
    on('light', () => {
      const scale = el('light').value / 100;
      sky.intensity = 1.6 * scale;
      key.intensity = 2.5 * scale;
      rim.intensity = 2 * scale;
      render();
    }, 'input');
    on('color', () => {
      for (const mat of colors.keys()) mat.color.set(el('color').value);
      render();
    }, 'input');
    on('restore', () => {
      for (const [mat, color] of colors) mat.color.copy(color);
      el('color').value = '#' + colors.values().next().value.getHexString();
      render();
    });
    on('png', () => {
      render();
      canvas.toBlob(blob => blob ? mvDownload(blob, stem + '.png') : notify('Не удалось сохранить снимок.'));
    });
    el('animation').hidden = !clips.length;
    if (!clips.length) return reset();
    mixer = new T.AnimationMixer(group);
    const seek = el('seek');
    let action, last;
    function tick(time) {
      mixer.update(Math.max(0, Math.min(.1, (time - last) / 1000)));
      last = time;
      seek.value = action.time;
      render();
      frame = requestAnimationFrame(tick);
    }
    function pause() {
      cancelAnimationFrame(frame);
      frame = null;
      el('play').textContent = 'Играть';
    }
    function stop(refit) {
      pause();
      mixer.stopAllAction();
      const clip = clips[el('clip').selectedIndex];
      action = mixer.clipAction(clip).reset().play();
      seek.max = clip.duration;
      seek.value = 0;
      mixer.update(0);
      if (refit) reset();
      else render();
    }
    el('clip').replaceChildren(...clips.map((c, i) => new Option(c.name || 'Клип ' + (i + 1), i)));
    on('clip', () => stop(true), 'change');
    on('stop', () => stop(false));
    on('play', () => {
      if (frame != null) return pause();
      el('play').textContent = 'Пауза';
      last = performance.now();
      frame = requestAnimationFrame(tick);
    });
    on('seek', () => {
      pause();
      action.time = Math.min(+seek.value, +seek.max - 1e-7);
      mixer.update(0);
      render();
    }, 'input');
    stop(true);
  }

  async function open(file) {
    cleanup();
    cleanup = () => {};
    el('tools').hidden = el('info').hidden = true;
    el('open').disabled = el('demo').disabled = el('file').disabled = true;
    el('status').textContent = 'Чтение модели…';
    try {
      if (!file) {
        const response = await fetch('Mango-Crystal.glb', {signal: lifetime.signal});
        requireModel(response.ok, 'Пример недоступен. Откройте свой файл.');
        file = new File([await response.blob()], 'Mango-Crystal.glb');
      }
      const model = await parse(file);
      cleanup = () => dispose(model);
      if (lifetime.signal.aborted) return dispose(model);
      mount(model, file);
    } catch (error) {
      if (lifetime.signal.aborted) return;
      cleanup();
      cleanup = () => {};
      el('tools').hidden = el('info').hidden = true;
      el('status').textContent = error instanceof ModelError ? error.message : 'Не удалось открыть модель. Проверьте формат файла.';
    } finally {
      if (!lifetime.signal.aborted) el('open').disabled = el('demo').disabled = el('file').disabled = false;
    }
  }
  const options = {signal: lifetime.signal};
  el('open').addEventListener('click', () => el('file').click(), options);
  el('demo').addEventListener('click', () => open(), options);
  el('file').addEventListener('change', e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (file) open(file);
  }, options);
  p6Cleanup = () => { lifetime.abort(); cleanup(); };
  open(initialFile);
};
