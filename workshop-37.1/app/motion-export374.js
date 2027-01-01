// Mango 37.4 — local canvas encoders. No external codecs or network access.
(() => {
  'use strict';

  const videoTypes = {
    mp4: ['avc1.42E01F,mp4a.40.2', 'avc1.42E01F,opus', 'vp9,opus', ''],
    webm: ['vp8,opus', 'vp9,opus', '']
  };
  function candidates(format, audio) {
    if (!window.MediaRecorder?.isTypeSupported || !HTMLCanvasElement.prototype.captureStream) return [];
    return [...new Set(videoTypes[format].map(pair => {
      const codecs = audio ? pair : pair.split(',')[0];
      return 'video/' + format + (codecs ? ';codecs=' + codecs : '');
    }))].filter(type => MediaRecorder.isTypeSupported(type));
  }
  function formats(audio=false) {
    return ['png', 'gif', ...Object.keys(videoTypes).filter(f => candidates(f, audio).length)];
  }
  function guard(signal) {
    if (signal?.aborted) throw new DOMException('Экспорт остановлен', 'AbortError');
  }
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

  // Quantize each frame to a local palette. Split populous color buckets first.
  function indexed(rgba) {
    const counts = new Uint32Array(32768);
    const palette = new Uint8Array(768);
    const table = new Uint8Array(32768);
    const bins = new Uint16Array(rgba.length / 4);
    const used = [];
    for (let p = 0, i = 0; i < rgba.length; p++, i += 4) {
      const key = ((rgba[i] & 248) << 7) | ((rgba[i+1] & 248) << 2) | (rgba[i+2] >> 3);
      if (!counts[key]++) used.push(key);
      bins[p] = key;
    }
    function bucket(keys) {
      let weight = 0;
      const low = [31,31,31], high = [0,0,0];
      for (const key of keys) {
        weight += counts[key];
        for (let c = 0; c < 3; c++) {
          const value = key >> (10 - c*5) & 31;
          low[c] = Math.min(low[c], value);
          high[c] = Math.max(high[c], value);
        }
      }
      const ranges = high.map((v,i) => v - low[i]);
      const range = Math.max(...ranges);
      return {keys, weight, shift:10 - ranges.indexOf(range) * 5, priority: range * Math.sqrt(weight)};
    }
    const parts = [bucket(used)];
    while (parts.length < 256) {
      let n = 0;
      for (let i = 1; i < parts.length; i++) if (parts[i].priority > parts[n].priority) n = i;
      const {keys,weight,shift,priority} = parts[n];
      if (!priority) break;
      keys.sort((a,b) => (a >> shift & 31) - (b >> shift & 31));
      let half = 0, cut = 0;
      while (cut < keys.length - 1 && half < weight / 2) half += counts[keys[cut++]];
      parts[n] = bucket(keys.slice(0,cut));
      parts.push(bucket(keys.slice(cut)));
    }
    const totals = new Float64Array(768);
    parts.forEach(({keys}, i) => { for (const key of keys) table[key] = i; });
    const pixels = new Uint8Array(bins.length);
    for (let p=0; p<bins.length; p++) {
      const idx = pixels[p] = table[bins[p]];
      for (let c=0; c<3; c++) totals[idx*3+c] += rgba[p*4+c];
    }
    parts.forEach(({weight}, i) => {
      for (let c=0; c<3; c++) palette[i*3+c] = Math.round(totals[i*3+c]/weight);
    });
    return {pixels, palette};
  }

  // GIF89a, 8-bit color indices. Encoder dictionary grows one entry ahead of decoder.
  function lzw(pixels, dictionary, inserted) {
    const buf = new Uint8Array(pixels.length * 2 + 16);
    let pos = 0, bits = 0, word = 0, width = 9, next = 258;
    function put(code) {
      word |= code << bits;
      bits += width;
      while (bits >= 8) {
        buf[pos++] = word & 255;
        word >>>= 8;
        bits -= 8;
      }
    }
    function reset() {
      for (let i = 258; i < next; i++) dictionary[inserted[i]] = 0;
      width = 9;
      next = 258;
    }
    put(256);
    let prefix = pixels[0];
    for (let i=1; i<pixels.length; i++) {
      const key = prefix << 8 | pixels[i];
      if (dictionary[key]) {
        prefix = dictionary[key];
        continue;
      }
      put(prefix);
      if (next === 4096) {
        put(256);
        reset();
      } else {
        if (next === 1 << width) width++;
        inserted[next] = key;
        dictionary[key] = next++;
      }
      prefix = pixels[i];
    }
    put(prefix);
    if (next === 1 << width && width < 12) width++;
    put(257);
    if (bits) buf[pos++] = word;
    reset();
    const blocks = new Uint8Array(pos + Math.ceil(pos/255) + 1);
    let n = 0;
    for (let offset=0; offset<pos; offset+=255) {
      const length = Math.min(255,pos-offset);
      blocks[n++] = length;
      blocks.set(buf.subarray(offset,offset+length),n);
      n += length;
    }
    return blocks;
  }

  async function gif({canvas,duration,draw,signal,onProgress}) {
    const frame = document.createElement('canvas');
    const scale = Math.min(1,420/Math.max(canvas.width,canvas.height));
    const w = frame.width = Math.max(1,Math.round(canvas.width * scale));
    const h = frame.height = Math.max(1,Math.round(canvas.height * scale));
    const ctx = frame.getContext('2d',{willReadFrequently:true,alpha:false});
    const u8 = (...bytes) => new Uint8Array(bytes);
    const le = value => [value & 255, value >> 8];
    const parts = ['GIF89a',u8(...le(w),...le(h),0x70,0,0,33,255,11),'NETSCAPE2.0',u8(3,1,0,0,0)];
    const dictionary = new Uint16Array(1 << 20), inserted = new Uint32Array(4096);
    const count = Math.min(900,Math.max(2,Math.round(duration * 10)));
    const centiseconds = i => Math.round(i * duration * 100 / count);
    for (let i=0; i<count; i++) {
      guard(signal);
      await draw(i * duration / count);
      ctx.fillStyle = '#000';
      ctx.fillRect(0,0,w,h);
      ctx.drawImage(canvas,0,0,w,h);
      const {pixels,palette} = indexed(ctx.getImageData(0,0,w,h).data);
      const delay = Math.max(2,centiseconds(i+1)-centiseconds(i));
      parts.push(u8(33,249,4,4,...le(delay),0,0,44,0,0,0,0,...le(w),...le(h),135),
        palette,u8(8),lzw(pixels,dictionary,inserted));
      onProgress((i+1)/count);
      await wait(0);
    }
    guard(signal);
    return new Blob([...parts,u8(59)],{type:'image/gif'});
  }

  // MediaRecorder may report success for a header-only file or an audio-only MP4
  // when canvas capture has not initialized. Check the first decoded frame.
  class EmptyVideo extends Error {}
  async function playable(input) {
    const preview = document.createElement('video');
    preview.muted = true;
    preview.playsInline = true;
    preview.preload = 'auto';
    let url, timer;
    try {
      await new Promise((resolve,reject) => {
        function failed() { reject(new EmptyVideo('Не удалось записать видеокадры. Повторите экспорт или выберите другой формат.')); }
        timer = setTimeout(failed,input instanceof Blob ? 5000 : 1800);
        preview.onloadeddata = () => preview.videoWidth && preview.videoHeight ? resolve() : failed();
        preview.onerror = failed;
        if (input instanceof Blob) preview.src = url = URL.createObjectURL(input);
        else {
          preview.srcObject = input;
          preview.play().catch(failed);
        }
      });
    } finally {
      clearTimeout(timer);
      preview.pause();
      preview.srcObject = null;
      preview.removeAttribute('src');
      preview.load();
      if (url) URL.revokeObjectURL(url);
    }
  }

  async function video({canvas,format,duration,draw,audio,onProgress,signal}) {
    const fps = 24;
    let ctx, source, stream, recorder, stop;
    const chunks = [];
    try {
      if (document.hidden) throw new Error('Откройте вкладку студии для записи видео');
      if (audio) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) throw new Error('Запись звука в этом браузере недоступна');
        ctx = new AC();
        await Promise.race([ctx.resume(),wait(1800)]);
        guard(signal);
        if (ctx.state !== 'running') throw new Error('Разрешите звук и повторите экспорт');
      }
      await draw(0);
      stream = canvas.captureStream();
      const warm = playable(stream);
      await draw(0);
      await warm;
      guard(signal);
      if (audio) {
        const output = ctx.createMediaStreamDestination();
        source = ctx.createBufferSource();
        source.buffer = audio;
        source.connect(output);
        stream.addTrack(output.stream.getAudioTracks()[0]);
      }
      const done = new Promise(resolve => { stop = resolve; });
      let failure = null;
      for (const mimeType of candidates(format,!!audio)) {
        try {
          recorder = new MediaRecorder(stream,{mimeType,videoBitsPerSecond:canvas.width*canvas.height>=1800000?6200000:3500000,audioBitsPerSecond:128000});
          recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
          recorder.onerror = e => { failure = e.error || new Error('Ошибка кодирования видео'); stop(); };
          recorder.onstop = () => stop();
          recorder.start();
          break;
        } catch (_) { recorder = null; }
      }
      if (!recorder) throw new Error('Браузер не поддерживает запись ' + format.toUpperCase() + (audio ? ' со звуком' : ''));
      await draw(0);
      source?.start();
      const start = performance.now();
      let frame = 0;
      while (true) {
        guard(signal);
        if (failure) throw failure;
        if (document.hidden || recorder.state !== 'recording') throw new Error('Запись прервана. Оставьте вкладку студии открытой');
        const elapsed = (performance.now()-start)/1000;
        if (elapsed >= duration) break;
        await draw(elapsed, true);
        onProgress(elapsed/duration);
        frame = Math.max(frame+1,Math.floor(elapsed*fps)+1);
        await wait(Math.max(1,Math.min(duration,frame/fps)*1000+start-performance.now()));
      }
      // Flush the last video frame and audio packets before finishing the file.
      await draw(Math.max(0,duration-0.001));
      await wait(audio ? 90 : 45);
      recorder.stop();
      let timer;
      try {
        await Promise.race([done,new Promise((_,reject) => {
          timer = setTimeout(()=>reject(new Error('Запись не завершилась вовремя')),10000);
        })]);
      } finally { clearTimeout(timer); }
      guard(signal);
      if (failure) throw failure;
      if (!chunks.length || chunks.some(c=>c.type && !c.type.startsWith('video/'+format))) {
        throw new Error('Браузер не смог записать ' + format.toUpperCase());
      }
      const blob = new Blob(chunks,{type:'video/'+format});
      const signature = new Uint8Array(await blob.slice(0,12).arrayBuffer());
      const valid = format === 'mp4' ? String.fromCharCode(...signature.slice(4,8)) === 'ftyp'
        : signature[0] === 0x1a && signature[1] === 0x45 && signature[2] === 0xdf && signature[3] === 0xa3;
      if (!valid) throw new Error('Повреждён заголовок видео');
      await playable(blob);
      guard(signal);
      onProgress(1);
      return blob;
    } finally {
      if (recorder?.state === 'recording') recorder.stop();
      stream?.getTracks().forEach(track => track.stop());
      if (ctx && ctx.state !== 'closed') await ctx.close();
    }
  }

  async function render(opts) {
    const {format,canvas,draw,duration,signal} = opts;
    const onProgress = opts.onProgress || (()=>{});
    guard(signal);
    if (!formats(!!opts.audio).includes(format)) throw new Error('Формат недоступен в этом браузере');
    if (!canvas?.width || !canvas.height) throw new Error('Нет кадра для экспорта');
    if (format === 'png') {
      const blob = await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      guard(signal);
      if (!blob) throw new Error('Не удалось сохранить PNG');
      onProgress(1);
      return blob;
    }
    if (!Number.isFinite(duration) || duration <= 0 || typeof draw !== 'function') throw new Error('Проверьте длительность и сцены');
    if (format === 'gif') return gif({...opts,onProgress});
    try {
      return await video({...opts,onProgress});
    } catch (error) {
      guard(signal);
      if (!(error instanceof EmptyVideo) || duration > 2) throw error;
      // Some Chromium builds need an extra attempt after cold codec startup.
      return video({...opts,onProgress});
    }
  }
  window.MangoExport374 = Object.freeze({formats,render});
})();
