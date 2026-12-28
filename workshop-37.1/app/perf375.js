/* Standalone render settings shared by GPU Center and the offline Forma Pro viewer.
   All timings are from the current device. They only affect the preview. */
'use strict';
window.MangoPerf375=(()=>{
  const key='mango.forma375.performance', width=320, height=180;
  const acceptable=n=>Number.isFinite(n)&&n>=0;
  const pretty=n=>n.toLocaleString('ru',{maximumFractionDigits:2});
  const memory=n=>n>=1024?pretty(n/1024)+' ГиБ':pretty(n)+' МиБ';
  const available=(free,total)=>acceptable(free)?memory(free)+(total>0?' из '+memory(total):''):'нет данных';
  const label={low:'низкое',medium:'среднее',high:'высокое'};
  function preferences(){
    let p;
    try{p=JSON.parse(localStorage.getItem(key))}catch{}
    const bench=p?.bench;
    const recent=acceptable(bench?.at)&&bench.at<=Date.now()&&Date.now()-bench.at<86400000;
    return {
      backend:['gpu','cpu'].includes(p?.backend)?p.backend:'auto',
      quality:Object.keys(label).includes(p?.quality)?p.quality:'auto',
      saving:p?.saving===true,
      bench:recent&&acceptable(bench.cpu)&&(bench.gpu===null||acceptable(bench.gpu))?
        {at:bench.at,cpu:bench.cpu,gpu:bench.gpu}:null
    };
  }

  // Compare the same diffuse sphere and centre pixel read-back on both paths.
  function cpuRenderer(canvas){
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    if(!ctx)throw Error('Не удалось создать холст');
    const image=ctx.createImageData(width,height);
    return phase=>{
      const dx=Math.cos(phase)*.6, dy=Math.sin(phase)*.6;
      for(let j=0,k=0;j<height;j++){
        const y=(height/2-j-.5)/80;
        for(let i=0;i<width;i++){
          const x=(i+.5-width/2)/80,z=1-x*x-y*y;
          const v=z<0?0:Math.max(0,x*dx+y*dy+.8*Math.sqrt(z));
          image.data[k++]=24+v*88;image.data[k++]=42+v*194;
          image.data[k++]=53+v*133;image.data[k++]=255;
        }
      }
      ctx.putImageData(image,0,0);
      return ctx.getImageData(width/2,height/2,1,1).data[1];
    };
  }
  function context(){
    const canvas=document.createElement('canvas');
    canvas.width=width;canvas.height=height;
    return canvas;
  }
  function glContext(){
    try{return context().getContext('webgl2',{antialias:false,alpha:false})}catch{return null}
  }
  function release(gl){gl?.getExtension('WEBGL_lose_context')?.loseContext()}
  function probe(){
    const gl=glContext();
    if(!gl)return {ready:false};
    try{
      const ext=gl.getExtension('WEBGL_debug_renderer_info');
      const name=gl.getParameter(ext?ext.UNMASKED_RENDERER_WEBGL:gl.RENDERER);
      return {ready:!gl.isContextLost(),software:/swiftshader|llvmpipe|software|lavapipe|warp|basic render/i.test(name)};
    }finally{release(gl)}
  }
  function glRenderer(gl){
    const program=gl.createProgram();
    for(const [type,body] of [
      [gl.VERTEX_SHADER,'void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}'],
      [gl.FRAGMENT_SHADER,`precision highp float;
        uniform float phase;
        out vec4 color;
        void main(){
          vec2 p=(gl_FragCoord.xy-vec2(160.,90.))/80.;
          float z=1.-dot(p,p);
          float v=z<0.?0.:max(0.,dot(p,vec2(cos(phase),sin(phase))*.6)+.8*sqrt(z));
          color=vec4((vec3(24.,42.,53.)+v*vec3(88.,194.,133.))/255.,1.);
        }`]
    ]){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,'#version 300 es\n'+body);
      gl.compileShader(shader);gl.attachShader(program,shader);gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('Не удалось собрать шейдер');
    gl.useProgram(program);
    const angle=gl.getUniformLocation(program,'phase'),pixel=new Uint8Array(4);
    return phase=>{
      gl.uniform1f(angle,phase);gl.drawArrays(gl.TRIANGLES,0,3);
      gl.readPixels(width/2,height/2,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
      if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error('Ошибка WebGL 2');
      return pixel[1];
    };
  }
  async function median(draw,interrupted){
    const times=[];
    for(let i=-2;i<7;i++){
      await new Promise(resolve=>setTimeout(resolve,4));
      if(interrupted())return null;
      const start=performance.now();
      const value=draw(i*.25);
      const elapsed=performance.now()-start;
      if(value<193||value>201)throw Error('Кадр не прошёл проверку');
      if(i>=0)times.push(elapsed);
    }
    return times.sort((a,b)=>a-b)[3];
  }
  function choose(p,cap,stats){
    const gpuTime=p.bench?.gpu;
    const better=acceptable(gpuTime)?gpuTime<p.bench.cpu:!cap.software;
    const gpu=cap.ready&&(p.backend==='gpu'||(p.backend==='auto'&&better));
    const backend=gpu?'gpu':'cpu';
    const time=p.bench?.[backend];
    const limited=(acceptable(stats.ram)&&stats.ram<768)||
      (gpu&&((acceptable(stats.free)&&stats.free<512)||stats.temp>=82||stats.load>=90));
    let quality=p.quality;
    if(p.saving)quality='low';
    else if(quality==='auto'){
      if(limited||time>=8)quality='low';
      else if(acceptable(time)&&time<2&&gpu&&!cap.software)quality='high';
      else quality='medium';
    }
    return {backend,quality,saving:p.saving};
  }
  function mount(root,callback=()=>{},options={}){
    let prefs=preferences(),stats={},applied,disposed=false,polling=false;
    const cap=probe();
    root.classList.add('perf375');
    root.innerHTML=`
      <div class="pfControls">
        <label>Отрисовка<select class="pfBackend">
          <option value="auto">Авто</option><option value="cpu">CPU</option><option value="gpu">WebGL 2</option>
        </select></label>
        <label>Качество<select class="pfQuality">
          <option value="auto">Авто</option><option value="low">Низкое</option>
          <option value="medium">Среднее</option><option value="high">Высокое</option>
        </select></label>
        <label class="pfSave"><input type="checkbox"> Экономия энергии</label>
        <button type="button" class="pfTest">Тест скорости</button>
      </div>
      <div class="pfStatus" role="status"></div>
      <div class="pfNotice"></div>
      <div class="pfMemory"></div>
      <div class="pfResult" aria-live="polite"></div>
      <div class="pfLocal" hidden>Настройки действуют только в этой вкладке.</div>
      <details><summary>Как выбирается режим</summary>
        В режиме «Авто» после теста используется более быстрый способ отрисовки.
        Тест сравнивает медиану семи кадров сферы 320 × 180 с чтением пикселя после прогрева. Результат хранится сутки.
        Браузер сам выбирает адаптер для WebGL 2, в том числе программный.
        При дефиците памяти или нагрузке автоматическое качество снижается. Экономия всегда включает низкое качество.
        Эти настройки влияют на предпросмотр Forma 3D Pro в этом браузере. Размер модели при экспорте сохраняется.
      </details>`;
    const get=selector=>root.querySelector(selector);
    const backend=get('.pfBackend'), quality=get('.pfQuality'), saving=get('input');
    const test=get('.pfTest'), result=get('.pfResult');
    function update(){
      const next=choose(prefs,cap,stats);
      backend.value=!cap.ready&&prefs.backend==='gpu'?'cpu':prefs.backend;quality.value=prefs.quality;saving.checked=prefs.saving;
      backend.querySelector('[value=gpu]').disabled=!cap.ready;
      quality.disabled=prefs.saving;
      const name=next.backend==='gpu'?'WebGL 2':'CPU';
      get('.pfStatus').textContent=name+' · '+label[next.quality]+' качество';
      get('.pfNotice').textContent=!cap.ready?'WebGL 2 недоступен. Включён CPU.':
        cap.software?'Браузер использует программный WebGL 2.':'';
      const mem=['Свободная ОЗУ · '+available(stats.ram,stats.ramTotal),'Видеопамять · '+available(stats.free,stats.total)];
      get('.pfMemory').textContent=mem.join('   /   ');
      if(test.disabled===false){
        const ms=n=>n<.01?'< 0,01 мс':pretty(n)+' мс';
        const b=prefs.bench;
        result.textContent=b?'CPU · '+ms(b.cpu)+(cap.ready&&b.gpu!==null?'    /    WebGL 2 · '+ms(b.gpu):''):'';
      }
      if(next.backend!==applied?.backend||next.quality!==applied?.quality||next.saving!==applied?.saving){
        applied=next;callback({...next});
      }
    }
    function save(){
      try{localStorage.setItem(key,JSON.stringify(prefs))}catch{get('.pfLocal').hidden=false}
      update();
    }
    function sync(e){
      if(!e.key||e.key===key){prefs=preferences();update()}
    }
    backend.onchange=()=>{prefs.backend=backend.value;save()};
    quality.onchange=()=>{prefs.quality=quality.value;save()};
    saving.onchange=()=>{prefs.saving=saving.checked;save()};
    test.onclick=async()=>{
      const interrupted=()=>disposed||document.hidden;
      test.disabled=true;
      let gl;
      try{
        result.textContent='Проверяем CPU…';
        const cpu=await median(cpuRenderer(context()),interrupted);
        if(cpu===null)throw Error('Тест прерван');
        let gpu=null;
        if(cap.ready){
          result.textContent='Проверяем WebGL 2…';
          try{
            gl=glContext();
            if(!gl)cap.ready=false;
            else gpu=await median(glRenderer(gl),interrupted);
          }catch{cap.ready=false}
          if(interrupted()||(cap.ready&&gpu===null))throw Error('Тест прерван');
        }
        prefs.bench={at:Date.now(),cpu,gpu};
        test.disabled=false;save();
      }catch(e){result.textContent=e.message}
      finally{release(gl);test.disabled=false}
    };
    function sample(data){
      if(disposed)return;
      stats=data||{};update();
    }
    async function poll(){
      if(document.hidden||disposed||polling)return;
      polling=true;
      try{
        const mobile=window.StudioBridge;
        if(mobile?.availableRamMiB){
          sample({ram:mobile.availableRamMiB(),ramTotal:mobile.totalRamMiB()});
        }else if(!mobile&&location.protocol.startsWith('http')&&sessionStorage.workshop){
          const response=await fetch('/api/gpu',{method:'POST',headers:{'X-Workshop':sessionStorage.workshop},
            body:'{"op":"sample"}',signal:AbortSignal.timeout(9000)});
          if(!response.ok)throw Error();
          const data=await response.json();
          sample({ram:data.ram,ramTotal:data.ramTotal,...data.cards[0]});
        }
      }catch{sample({})}
      finally{polling=false}
    }
    const timer=options.poll===false?null:setInterval(poll,5000);
    window.addEventListener('storage',sync);
    update();
    if(timer!==null)poll();
    return {
      sample,
      disableGPU(){cap.ready=false;update()},
      destroy(){disposed=true;clearInterval(timer);window.removeEventListener('storage',sync)}
    };
  }
  return {mount};
})();
