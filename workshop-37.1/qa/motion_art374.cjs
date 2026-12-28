'use strict';
// From workshop-37.1: CHROME_PATH=/usr/bin/chromium node qa/motion_art374.cjs
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const app = process.env.MOTION_APP || path.join(__dirname,'../app');

async function run(){
  const browser = await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
  try {
    const page = await browser.newPage();
    const issues = [];
    page.on('request',request=>issues.push(request.url()));
    page.on('pageerror',error=>issues.push(String(error)));
    await page.context().setOffline(true);
    for (const name of ['motion-art374.js','motion-core374.js'])
      await page.addScriptTag({path:path.join(app,name)});
    const result = await page.evaluate(()=>{
      const art=window.MangoArt374, core=window.Motion374;
      function check(ok,msg){if(!ok)throw new Error(msg)}
      function rejects(fn,msg){
        try {fn()} catch {return}
        throw new Error('Invalid input accepted: '+msg);
      }
      const canvas=document.createElement('canvas');
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      function size(w,h){canvas.width=w;canvas.height=h}
      function stamp(){
        const px=ctx.getImageData(0,0,canvas.width,canvas.height).data;
        let hash=2166136261;
        for(let i=0;i<px.length;i+=4){
          check(px[i+3]===255,'Unpainted pixel '+i/4);
          hash=Math.imul(hash^(px[i]<<16|px[i+1]<<8|px[i+2]),16777619);
        }
        check(ctx.getTransform().isIdentity,'Leaked camera transform');
        return hash;
      }
      size(160,90);
      check(art.styles.length===83 && new Set(art.styles.map(s=>s.id)).size===83,'Style IDs');
      check(art.subjects.length>=8 && art.suggest('Маяк у моря')==='sea','Subject matching');
      const styles=new Set();
      let count=0;
      for (const style of art.styles){
        for (const {id:subject} of art.subjects){
          const frame={style:style.id,subject,values:[12,29],motion:'pan',seed:107};
          ctx.clearRect(0,0,canvas.width,canvas.height);
          art.draw(ctx,frame,.61);
          const hash=stamp();
          if(subject==='mountain')styles.add(hash);
          ++count;
        }
      }
      check(styles.size===83,'Some landscape presets are identical');
      for(const {id:subject} of art.subjects){
        for(const motion of Object.keys(core.motions)){
          const scene={motion,subject,style:art.styles[0].id,seed:29,values:[21,28]};
          art.draw(ctx,scene,.24);const a=stamp();
          art.draw(ctx,scene,.96);const b=stamp();
          art.draw(ctx,scene,.24);
          check(a===stamp(),'Non-deterministic seeking: '+subject+' '+motion);
          check((a===b)===(motion==='still'),'Motion: '+subject+' '+motion);
        }
      }
      const params={subject:'chart',style:'sunset-film',motion:'still'};
      const labels=[];
      const original=ctx.fillText.bind(ctx);
      ctx.fillText=(text,...args)=>{labels.push(text);original(text,...args)};
      function plot(values){
        labels.length=0;
        art.draw(ctx,{...params,values},1);
        return stamp();
      }
      const first=plot([11,37]);
      check(labels.join('/')==='11/37','User chart labels');
      check(first!==plot([37,11]),'Reversed data did not change the chart');
      plot([]);
      check(labels.join('/')==='Добавьте значения','Missing chart data must not invent values');
      plot([0]);check(labels.join('/')==='0','Zero is valid data');
      plot([-4,7.5]);check(labels.join('/')==='-4/7,5','Signed decimal data');

      const scenes=core.plan('Продажи | Продажи выросли с 11 до 37.\nМаяк у моря.');
      check(scenes.length===2 && scenes[0].subject==='chart' && scenes[0].values.join(',')==='11,37','Plan chart');
      check(scenes[1].subject==='sea','Plan illustration');
      scenes[0].keys=[{t:1,x:1,y:0,z:2}];
      const project={version:1,name:'Проверка',ratio:'16:9',captions:true,scenes};
      const roundtrip=core.validate(JSON.parse(JSON.stringify(project)));
      check(core.at(roundtrip,core.start(roundtrip,1)).i===1,'Scene boundary');
      check(core.at(roundtrip,core.duration(roundtrip)).u===1,'Last frame');
      check(core.camera(scenes[0].keys,.5).z===1.5,'Keyframe interpolation');
      rejects(()=>core.validate({...project,ratio:'4:3'}),'ratio');
      rejects(()=>core.validate({...project,scenes:[{...scenes[0],seconds:121}]}),'time');
      rejects(()=>core.validate({...project,scenes:[{...scenes[0],values:[Infinity]}]}),'numbers');
      rejects(()=>core.validate({...project,scenes:[{...scenes[0],keys:scenes[0].keys.concat(scenes[0].keys)}]}),'duplicate key time');
      rejects(()=>core.plan('  '),'empty text');
      const ratios=['16:9','9:16','1:1'];
      for(const ratio of ratios){
        size(...core.ratios[ratio]);
        const p=core.validate({...roundtrip,ratio});
        for(const time of [0,core.start(p,1)*.85,core.start(p,1),core.duration(p)]){
          ctx.clearRect(0,0,canvas.width,canvas.height);
          core.frame(ctx,p,time);
          stamp();
        }
        labels.length=0;
        const blank={...p,scenes:[{...p.scenes[0],values:[],motion:'still',keys:[],text:'',title:''}]};
        core.frame(ctx,blank,0);
        check(labels.includes('Добавьте значения'),'Empty project chart must not invent numeric data');
      }
      return {frames:count,styles:styles.size,subjects:art.subjects.length,ratios};
    });
    assert.deepEqual(issues,[]);
    console.log('PASS motion art and timeline',result);
  } finally {await browser.close()}
}
run().catch(err=>{console.error(err);process.exitCode=1});
