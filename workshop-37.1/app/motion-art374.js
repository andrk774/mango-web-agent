/* Mango 37.4 • локальные иллюстрации. Один и тот же кадр не зависит от порядка вызова draw. */
(() => {
  'use strict';
  const subjects = [
    ['mountain','Горный перевал'], ['city','Ночной город'], ['space','Звёздная система'],
    ['plant','Рост растения'], ['sea','Маяк у моря'], ['chart','Динамика показателей'],
    ['diagram','Связи и процессы'], ['board','Доска с идеями']
  ].map(([id,label]) => ({id,label}));
  const rules = [
    ['chart', /график|продаж|прибы|показател|финанс|статистик|выручк|процент|динамик|\d\s*%|chart|revenue|sales/i],
    ['diagram', /схем|связ|алгоритм|этап|процесс|узл|структур|цепоч|сет[ьи]|поток|diagram|workflow|network/i],
    ['board', /доск|замет|иде[яиюй]|планир|обуч|объясн|урок|задач|проект|презентац|brainstorm|lesson|board/i],
    ['space', /зв[её]зд|ракет|космо|орбит|галакт|планет|астрон|лун[аеуы]|спутник|вселен|space|orbit|planet|star/i],
    ['sea', /мор[еяюск]|океан|маяк|кораб|волн|яхт|берег|прилив|парус|портов|ocean|sea\b|wave/i],
    ['plant', /растени|ботан|сад[ау]?\s|цвето|цвет[её]|листь|семе?н|росток|дерев[оаь]|корн|эколог|plant|leaf|grow|tree/i],
    ['city', /город|метро|улиц|башн|небоскр|здани|столиц|ночн|дорог|транспорт|офис|city|skyline|urban/i]
  ];
  const suggest = text => rules.find(([,pattern]) => pattern.test(String(text)))?.[0] || 'mountain';
  // Палитры подобраны от цвета неба к ближней кромке пейзажа.
  const palettes = [
    ['sunset','Медовый закат','615193 ffb371 fff3b4 ff875b c76572 633f68 181a3b'],
    ['fjord','Северный фьорд','123962 96decd fff2cb f2ba74 45949f 1e607e 09243c'],
    ['orchid','Ночная орхидея','201445 e48ec5 ffe8c7 ff7298 975598 553475 170f36'],
    ['ink','Тушь и рисовая бумага','afbbc1 faf0d7 fffbe7 d25137 8a9794 556064 21282e'],
    ['citrus','Цитрус','099796 fce89b fffbdc ff792f e99d4f 28756e 093940'],
    ['arctic','Полярный лёд','425dbf a8e3ff f9fcff 8cf1e4 758cc3 365595 0b1b4f'],
    ['earth','Терракота','91344c fbc071 fff1cc f46236 bb513d 652941 2d1129']
  ];
  const techniques = [
    ['film','Кинопейзаж'], ['paper','Бумажная аппликация'], ['print','Трафарет'],
    ['pen','Линер'], ['neon','Неоновый свет'], ['comic','Комикс'],
    ['etch','Гравюра'], ['pixels','Пиксельная графика'], ['wash','Акварель'],
    ['grid','Чертёж'], ['riso','Ризография'], ['glass','Витраж']
  ];
  const styles = [];
  for (const [tech,group] of techniques) {
    for (const [name,tone,hex] of palettes) {
      if (tech==='glass' && name==='ink') continue;
      styles.push({id:name+'-'+tech, label:tone+' · '+group, group, colors:hex.split(' ').map(c=>'#'+c)});
    }
  }
  const lookup = new Map(styles.map(style => [style.id,style]));
  const clamp = n => Math.max(0, Math.min(1,n));
  const ease = n => { n=clamp(n); return n*n*(3-2*n); };
  const tau = Math.PI*2, {sin,cos}=Math;
  function rng(seed) {
    let v=seed>>>0;
    return () => {v=(Math.imul(v,1664525)+1013904223)>>>0;return v/4294967296;};
  }

  function draw(ctx,scene={},progress=1) {
    const w=Number(scene.width)||ctx.canvas.width, h=Number(scene.height)||ctx.canvas.height;
    if (!(w>0 && h>0 && isFinite(w+h))) return;
    const style=lookup.get(scene.style)||styles[0];
    const tech=style.id.split('-')[1];
    const kind=subjects.some(s=>s.id===scene.subject)?scene.subject:suggest(scene.text);
    const motion=scene.motion||'pan', t=motion==='still'?1:clamp(Number(progress)||0);
    const seed=Number(scene.seed)||0;
    ctx.save();
    try {
      ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip();
      if (tech==='pixels') {
        const pixels=typeof OffscreenCanvas==='function'?new OffscreenCanvas(1,1):document.createElement('canvas');
        const ratio=Math.min(1,200/Math.max(w,h));
        pixels.width=Math.max(1,Math.round(w*ratio));pixels.height=Math.max(1,Math.round(h*ratio));
        const sub=pixels.getContext('2d');
        sub.scale(pixels.width/w,pixels.height/h);
        paint(sub,w,h,kind,seed,style.colors,tech,motion,t,scene.values);
        ctx.imageSmoothingEnabled=false;
        ctx.drawImage(pixels,0,0,w,h);
      } else paint(ctx,w,h,kind,seed,style.colors,tech,motion,t,scene.values);
    } finally {ctx.restore();}
  }

  function paint(c,w,h,kind,seed,colors,tech,motion,t,input) {
    const [sky,horizon,light,accent,far,mid,ink]=colors;
    const s=Math.max(Math.min(w,h), Math.max(w,h)/8), phase=t*tau, direction=(seed&1)?-1:1;
    const data=['chart','diagram','board'].includes(kind);
    const flat=['paper','comic','riso','glass','pen','print','pixels'].includes(tech);
    const line=tech==='comic'||tech==='glass'||tech==='pen';
    const neon=tech==='neon', glass=tech==='glass', wash=tech==='wash';
    const rnd=rng(seed);
    c.lineJoin='round';c.lineCap='round';
    const path=()=>c.beginPath();
    const at=(x,y)=>c.moveTo(x,y), to=(x,y)=>c.lineTo(x,y);
    const stroke=(color,width=1)=>{c.strokeStyle=color;c.lineWidth=width;c.stroke();};
    function fill(color,edge=false){
      c.fillStyle=color;c.fill();
      if (edge&&line) stroke(ink,s*(glass?.006:tech==='pen'?.002:.004));
      if (edge&&neon) stroke(light+'9e',s*.002);
    }
    function rect(x,y,width,height,color) {
      c.fillStyle=color;c.fillRect(x,y,width,height);
    }
    function circle(x,y,r,color,edge=false) {
      path();c.arc(x,y,Math.max(r,0),0,tau);fill(color,edge);
    }
    function poly(points,color,edge=false) {
      path();for(let i=0;i<points.length;i+=2) i?to(points[i],points[i+1]):at(points[i],points[i+1]);
      c.closePath();fill(color,edge);
    }
    function segment(x,y,X,Y,col,width) {path();at(x,y);to(X,Y);stroke(col,width);}
    function grad(y1,y2,...colors) {
      const g=c.createLinearGradient(0,y1,0,y2);
      colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
      return g;
    }
    function glow(x,y,r,color) {
      const g=c.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,color+'ba');g.addColorStop(.48,color+'44');g.addColorStop(1,color+'00');
      rect(x-r,y-r,r*2,r*2,g);
    }
    function panel(x,y,W,H,r,color,edge) {
      const q=Math.max(0,Math.min(r,W*.5,H*.5));
      path();at(x+q,y);c.arcTo(x+W,y,x+W,y+H,q);c.arcTo(x+W,y+H,x,y+H,q);
      c.arcTo(x,y+H,x,y,q);c.arcTo(x,y,x+W,y,q);c.closePath();fill(color,edge);
    }
    const drift=n=>motion==='pan'?(t-.5)*w*.085*n*direction:0;
    const animated=(start,end)=>motion==='still'?1:ease((t-start)/(end-start));
    const cx=w*(.655+.055*(rnd()-.5)), cy=h*.299;
    function sun(x,y,r) {
      if (!flat) glow(x,y,r*2.9,neon?accent:light);
      if (tech==='print'||glass) {
        for(let i=0;i<32;i++){
          const a=i*tau/32;
          poly([x,y,x+cos(a)*w*3,y+sin(a)*w*3,x+cos(a+.09)*w*3,y+sin(a+.09)*w*3],light+'26');
        }
      }
      circle(x,y,r*1.12,light+'24');
      circle(x,y,r,flat?light:grad(y-r,y+r,'#fffdec',light),true);
      if(neon||tech==='riso')for(let j=1;j<=6;j++){
        const v=j/7;
        const half=r*Math.sqrt(1-v*v);
        rect(x-half,y+r*v,half*2,r*(.016+.06*v),accent);
      }
    }
    function clouds() {
      const r=rng(500+seed);
      for(let i=0;i<16;i++){
        const x=w*(r()*1.25-.12)+drift(.22)+w*.03*t,y=h*(.05+r()*.36);
        const a=(r()*.18+.025)*w,b=(r()*.008+.0016)*h;
        poly([x-a,y,x-a*.37,y-b*.6,x-a*.21,y-b*1.6,x+a*.38,y-b*.45,x+a,y,x+a*.1,y+b,x-a*.15,y+b*.9],light+(i%2?'39':'23'));
      }
    }
    function birds(x,y) {
      for(let i=0;i<5;i++){
        const X=x+s*(i*.043+t*.055),Y=y+s*(.018*(i%3)-i*.019),l=s*(.017-i*.0014);
        const tilt=l*(.4+.32*sin(phase*2-i));
        path();at(X-l,Y-tilt);c.quadraticCurveTo(X-l*.36,Y-tilt*.93,X,Y);
        c.quadraticCurveTo(X+l*.25,Y-tilt*1.19,X+l,Y-tilt*.9);stroke(ink+'d8',s*.0027);
      }
    }
    function water(level) {
      const r=rng(seed+782);
      rect(-w*.2,level,w*1.4,h-level+20,flat?far:grad(level,h,horizon,far,mid,ink));
      for(let i=0;i<200;i++){
        const v=r(),X=(r()*1.4-.2)*w+s*.009*sin(phase+55*v);
        const Y=level+(h-level)*v;
        const len=(.01+r()*.083)*w;
        segment(X,Y,X+len,Y,i%2?light+'28':ink+'22',s*.0033);
      }
      for(let i=0;i<75;i++){
        const v=r(),X=cx+(r()-.5)*s*(.1+v*.38)+s*.015*sin(phase*2+v*22);
        const Y=level+(h-level)*v;
        const len=(.006+r()*.081)*s;
        segment(X-len,Y,X+len,Y,light+(i%2?'ba':'70'),s*(.001+r()*.005));
      }
    }
    function pine(x,y,size,color) {
      rect(x-size*.009,y-size,size*.018,size,color);
      for(let j=0;j<6;j++){
        const hw=(.05+.018*j)*size,Y=y-size*(1-.112*j);
        poly([x,Y,x-hw,Y+size*.31,x-hw*.47,Y+size*.296,x,Y+size*.33,x+hw,Y+size*.31],color);
      }
    }
    function mountain() {
      sun(cx,cy,.138*s);clouds();
      const level=.626*h;
      for(let j=0;j<3;j++){
        const r=rng(288+seed+j*3057);
        const points=[],ridges=[],color=[far,mid,ink][j];
        const n=glass?22:55;
        for(let i=-10;i<=n+10;i++) {
          const u=i/n, x=u*w+drift(.22+j*.33);
          const big=1-Math.min(1,Math.abs(u-[.21,.915,.027][j])*[2.75,2.85,3.1][j]);
          const second=1-Math.min(1,Math.abs(u-[.85,.08,1.02][j])*3.1);
          const y=h*(.495+j*.068-.282*big-.153*second+.028*sin(u*22+j)+.018*sin(u*50+j)+(r()-.5)*.044);
          points.push(x,y); ridges.push({x,y});
        }
        const shade=flat?color:grad(h*.22,level,color,[accent,far,mid][j]);
        if(tech==='paper'){c.shadowColor=ink+'a9';c.shadowOffsetY=-s*.008;c.shadowBlur=s*.017;}
        poly(points.concat([w*1.3,level,-.3*w,level]),shade,true);
        c.shadowColor='transparent';
        for (let i=1;i<ridges.length;i++){
          const p=ridges[i-1],q=ridges[i];
          const length=(level-p.y)*(.2+r()*.6);
          if(p.y>level||q.y>level)continue;
          const x=p.x+length*(p.x<cx?.65:-.65);
          poly([p.x,p.y,q.x,q.y,x,p.y+length],(q.y-p.y)*(cx-p.x)>0?light+'20':ink+'21',glass);
          if(j===0 && p.y<h*.35 && q.y>p.y)
            poly([p.x,p.y,q.x,q.y,q.x+s*.041,q.y+s*.06,p.x+s*.019,p.y+s*.034,p.x+s*.013,p.y+s*.044],light+'bb');
        }
      }
      water(level);
      // Неровные кромки и группы деревьев на переднем плане дают параллакс.
      for(const side of [-1,1]){
        const r=rng(seed+49+side);
        for(let j=0;j<2;j++){
          const color=[mid,ink][j],edge=side<0?0:w;
          const a=edge-side*w*((j?.283:.407)+side*(j?-.016:.025))+drift(1.1);
          const y=h*((j?.795:.684)+side*.019);
          const coast=(u)=>[
            edge+side*.125*w+(a-edge-side*.125*w)*u,
            y-h*(1-u)*((j?.156:.095)+.034*sin(u*16+side+j)+.012*cos(u*35))
          ];
          const points=[];
          for(let k=0;k<=60;k++)points.push(...coast(k/60));
          poly(points.concat([edge+side*.125*w,y+h*.048]),color,true);
          const trees=Math.min(100,Math.ceil(52*w/h));
          for(let k=0;k<trees;k++){
            const u=(k+r())/trees,[x,Y]=coast(u);
            pine(x,Y+.005*s,s*(.007+(1-u)*(.032+r()*(j?.17:.081))),color);
          }
        }
      }
      for(let i=0;i<25;i++){
        const x=w*(i*.008-.06+rnd()*.014)+drift(1.5);
        pine(x,h*1.05,s*(.357+rnd()*.21-i*.01),ink);
      }
      birds(w*.34,h*.265);
    }
    function city() {
      sun(cx,cy,s*.154); clouds();
      for(let layer=0;layer<3;layer++){
        const color=[far,mid,ink][layer],bw=s*(.064+layer*.037);
        for(let x=-w*.23+drift(layer*.48);x<w*1.2;x+=bw){
          const y=h*(.285+layer*.141+rnd()*.29),units=4+layer;
          const Y=y-s*.041*rnd();
          rect(x+bw*.2,Y,bw*.57,y-Y+1,color);segment(x+bw*.35,Y,x+bw*.35,Y-.064*s,color,s*.003);
          rect(x,y,bw*.95,h*1.15,flat?color:grad(y,h,color,ink));
          rect(x,y,bw*.14,h*1.15,horizon+'30');
          for(let i=0;i<units;i++)for(let k=0;k<9;k++){
            const u=x+bw*(.07+.9*i/units),v=y+s*(.023+.031*k);
            if(rnd()<.48) rect(u,v,bw*.55/units,s*.011,i%2?light+'ac':accent+'ce');
          }
        }
      }
      for(let i=0;i<7;i++){
        const X=((i*.27+t*.53)%1.3-.2)*w;
        segment(X,h*.725,X+s*.154,h*.725,light,s*.004);
      }
      rect(-w*.15,h*.73,w*1.3,h*.31,ink+'e0');
      birds(w*.14,h*.22);
    }
    function space(){
      rect(-w,-h,w*3,h*3,grad(0,h,ink,sky,mid));
      for(let i=0;i<180;i++){
        const x=rnd()*w,y=rnd()*h,r=(.001+rnd()*.0025)*s;
        circle(x+drift(.5),y,r,light+(i%3?'8c':'e5'));
        if(i%17===0){segment(x-r*4,y,x+r*4,y,light,.0012*s);segment(x,y-r*4,x,y+r*4,light,.0012*s);}
      }
      c.save();c.translate(w*.52,h*.385);c.rotate(-.32);const r=s*.206;
      if(!flat)glow(0,0,r*1.78,accent);
      for(let side=0;side<2;side++){
        for(let j=0;j<12;j++){
          path();c.ellipse(0,0,r*(1.28+j*.073),r*(.264+j*.019),0,side?0:Math.PI,side?Math.PI:tau);
          stroke(j%3?light+'cb':accent+'a6',r*(j%3?.016:.052));
        }
        if(!side){
          circle(0,0,r,grad(-r,r,light,horizon,accent,mid),true);
          c.save();path();c.arc(0,0,r,0,tau);c.clip();
          for(let j=-12;j<=12;j++){
            path();at(-r,r*j/12);c.quadraticCurveTo(r*.2,r*(j/12+.4),r,r*j/12+.04*s);
            stroke(j%3?ink+'15':light+'55',r*(.013+.08*rnd()));
          }
          c.restore();
        }
      }
      const a=phase*.8-.7;
      circle(cos(a)*r*2.16,sin(a)*r*.64,r*.145,light,true);c.restore();
    }
    function sea(){
      sun(cx,cy,.124*s);clouds();water(h*.48);
      const X=w*.31,Y=h*.566;
      poly([X-s*.063,Y,X-s*.035,Y-s*.275,X+s*.035,Y-s*.275,X+s*.063,Y],light,true);
      for(let i=0;i<3;i++){
        const y=Y-s*(.059+.08*i),a=s*(.057-i*.008);
        poly([X-a,y,X-a+.004*s,y-s*.047,X+a-.004*s,y-s*.047,X+a,y],accent);
      }
      rect(X-.06*s,Y-.285*s,s*.12,.018*s,ink);
      rect(X-.035*s,Y-.343*s,s*.07,.058*s,ink);
      rect(X-.026*s,Y-.336*s,s*.052,.044*s,light);
      poly([X-.055*s,Y-.34*s,X,Y-.39*s,X+.055*s,Y-.34*s],ink);
      const y=Y-s*.313,v=y+.08*s*sin(phase);
      poly([X,y,w*1.2,v-.05*s,w*1.2,v+.05*s],light+'4a');
      glow(X,y,s*.074,light);
      poly([-w*.14,Y-s*.04,X,Y-.03*s,X+.16*s,Y+s*.027,-.15*w,Y+s*.061],ink,true);
      for(let i=0;i<4;i++){
        const pts=[];
        for(let j=-10;j<=60;j++)pts.push(j*w/50,h*(.645+i*.087)+s*(.028*sin(.28*j+phase+i)+.006*cos(.72*j)));
        poly(pts.concat([1.2*w,1.25*h,-.2*w,1.25*h]),[far,mid,ink,mid][i],true);
        stroke(light+'84',s*.004);
      }
      birds(w*.68,h*.21);
    }
    function plant(){
      const x=w*.5,y=h*.719;
      sun(x+s*.14,h*.28,.185*s);
      for(let i=0;i<4;i++){
        const r=h*(.31+i*.06);
        circle(w*(i%2),h*1.11,r,[far,far,mid,mid][i]);
      }
      const length=h*.567;
      const stem=u=>[x+s*(.05*sin(4.5*u)+.023*u*sin(phase)),y-length*u];
      const k=motion==='still'?1:.1+.9*animated(0,.82);
      path();for(let j=0;j<=35;j++){const p=stem(k*j/35); j?to(...p):at(...p);}
      stroke(ink,s*.012);
      for(let j=0;j<7;j++){
        const f=.147+j*.123,side=j%2?1:-1,l=s*(.253-.014*j)*ease((k-f+.02)*6);
        if(!l)continue;
        c.save();c.translate(...stem(f));c.scale(side,1);c.rotate(-.47+.13*sin(phase+j));
        path();at(0,0);c.bezierCurveTo(l*.24,-l*.68,l*.78,-l*.19,l,0);
        c.bezierCurveTo(l*.675,l*.27,l*.47,l*.49,0,0);
        fill(j%3?mid:ink,true);segment(0,0,l*.85,0,light+'86',.007*s);
        for(let b=1;b<=4;b++)segment(l*b*.14,0,l*(b*.14+.11),l*(b%2?1:-1)*.14,light+'66',.003*s);
        c.restore();
      }
      poly([x-s*.127,y,x+s*.127,y,x+s*.085,y+s*.15,x-s*.085,y+s*.15],accent,true);
      panel(x-s*.14,y-s*.03,s*.28,.048*s,s*.01,ink);
    }
    function chart(){
      const values=Array.isArray(input)?input.filter(Number.isFinite).slice(0,24):[];

      // Нулевой уровень виден и для отрицательных показателей. Масштабирование
      // до -1…1 исключает переполнение при разности очень больших чисел.
      const scale=Math.max(...values.map(Math.abs))||1;
      const norm=values.map(v=>v/scale);
      const hi=Math.max(0,...norm),lo=Math.min(0,...norm);
      const v=y=>h*(.651-.477*(y-lo)/((hi-lo)||1));
      const start=w*.12,end=w*.88,gap=(end-start)/norm.length;
      const zero=v(0);
      for(let i=0;i<=4;i++){
        const y=h*(.651-.477*i/4);
        segment(start,y,end,y,light+'2d',s*.002);
      }
      segment(start,zero,end,zero,light+'9d',s*.003);
      if (!values.length) {
        c.font='600 '+s*.046+'px Arial, sans-serif';
        c.textAlign='center';c.textBaseline='middle';
        panel(w*.21,h*.348,w*.58,h*.112,s*.025,ink);
        c.fillStyle=light;
        c.fillText('Добавьте значения',w*.5,h*.404,w*.52);
        return;
      }
      const coords=[];
      norm.forEach((n,i)=>{
        const k=animated(.03+.43*i/norm.length,.47+.43*i/norm.length);
        const x=start+gap*(i+.5), y=v(n*k),bar=.55*gap, height=Math.abs(y-zero);
        const color=n<0?accent:far;
        if(height>0)panel(x-bar/2,Math.min(y,zero),bar,height,s*.01,flat?color:grad(y,zero,color,color+'48'),line);
        coords.push({x,y,k});
      });
      coords.forEach(({x,y,k},i)=>{
        if(!i||!k)return;
        const prev=coords[i-1];
        segment(prev.x,prev.y,prev.x+(x-prev.x)*k,prev.y+(y-prev.y)*k,light,.006*s);
      });
      coords.forEach(({x,y,k},i)=>{
        if (!k)return;
        const featured=i===coords.length-1;
        if(featured&&neon)glow(x,y,s*.07,light);
        circle(x,y,s*k*(featured?.022:.014),light);
        circle(x,y,s*k*(featured?.013:.007),featured?accent:ink);
        if (values.length<=6 && k>.65) {
          c.save();
          c.globalAlpha*=ease((k-.65)/.35);
          c.font='600 '+s*.034+'px Arial, sans-serif';
          c.textAlign='center'; c.textBaseline='middle'; c.fillStyle=light;
          c.strokeStyle=ink;c.lineWidth=s*.006;
          const value=String(values[i]).replace('.',',');
          const yy=y+(values[i]<0?1:-1)*s*.05;
          c.strokeText(value,x,yy,gap*.91);
          c.fillText(value,x,yy,gap*.91);
          c.restore();
        }
      });
    }
    function diagram(){
      const x=i=>w*(.16+i*.34), y=h*.4,delta=Math.min(h*.16,w*.18);
      const r=Math.min(w*.078,h*.079);
      const pathLine=(sx,sy,tx,ty,offset)=>{
        const k=animated(offset,offset+.29), d=tx-sx;
        const point=u=>[sx+d*u, sy+(ty-sy)*ease(u)];
        path();at(sx,sy);
        for(let i=1;i<=24;i++)to(...point(k*i/24));
        stroke(light+'aa',s*.006);
        if(k>0)circle(...point(k*((t*2+.2+offset)%1)),s*.009,light);
        if(k===1)poly([tx,ty,tx-r*.24,ty-r*.12,tx-r*.24,ty+r*.12],light);
      };
      for(let j=-1;j<=1;j++){
        const yy=y+delta*j;
        pathLine(x(0)+r,y,x(1)-r,yy,.09+(j+1)*.06);
        pathLine(x(1)+r,yy,x(2)-r,y,.42+(j+1)*.05);
      }
      const a=animated(0,.22),b=animated(.67,.9);
      if(a>0){
        circle(x(0),y,r*a,light,true);
        poly([x(0)-r*a*.31,y-r*a*.48,x(0)+r*a*.48,y,x(0)-r*a*.31,y+r*a*.48],ink);
      }
      for(let j=-1;j<=1;j++){
        const yy=y+delta*j,u=r*.82*animated(.19+(j+1)*.08,.44+(j+1)*.08);
        if(!u)continue;
        panel(x(1)-u,yy-u*.68,2*u,1.36*u,u*.3,j?far:accent,true);
        for(let i=0;i<3;i++)circle(x(1)+(i-1)*.42*u,yy,u*.116,light);
      }
      if(b>0){
        const R=b*r;
        circle(x(2),y,R,accent,true);
        path();at(x(2)-R*.45,y);to(x(2)-R*.12,y+R*.36);to(x(2)+R*.48,y-R*.39);stroke(ink,R*.19);
      }
    }
    function board() {
      const x=w*.25, y=h*.377, r=s*.083;
      const k=animated(0,.4);
      if(k){
        circle(x,y,r*k,light,true);
        rect(x-r*.42*k,y+r*.8*k,r*.84*k,r*.55*k,accent);
        segment(x-r*.33*k,y+r*1.58*k,x+r*.33*k,y+r*1.58*k,light,s*.009);
        for(let j=0;j<9;j++){
          const a=(j+2)*tau/12;
          segment(x+cos(a)*r*1.36*k,y+sin(a)*r*1.36*k,x+cos(a)*r*1.76*k,y+sin(a)*r*1.76*k,light,s*.008);
        }
      }
      for(let i=0;i<3;i++){
        const q=animated(.11+.16*i,.39+.16*i);
        if(!q)continue;
        const Y=y+(i-1)*h*.166,X=w*(.47+.066*(1-q));
        c.save();c.globalAlpha*=q;
        panel(X,Y-h*.065,w*.397,h*.13,h*.018,light,true);
        const xx=X+w*.053;
        circle(xx,Y,s*.031,mid);
        path();at(xx-.014*s,Y);to(xx-.003*s,Y+.011*s);to(xx+.015*s,Y-.014*s);stroke(light,.006*s);
        for(let k=0;k<2;k++){
          const yy=Y+(k-.5)*s*.036;
          segment(X+w*.11,yy,X+w*(.11+.235*q*(k?.7:1)),yy,k?far:ink,.013*s);
        }
        c.restore();
      }
    }

    function texture(){
      const r=rng(seed+493);
      if (tech==='comic'||tech==='riso') {
        const step=s/(tech==='riso'?91:62);
        path();
        for(let j=0;j<h/step;j++){
          const y=j*step;
          for(let i=0;i<w/step;i++){
            const x=step*(i+(j%2)*.5);
            const R=step*(.09+.18*(y/h));
            at(x+R,y);c.arc(x,y,R,0,tau);
          }
        }
        fill(tech==='comic'?ink+'45':light+'92');
      }
      if(tech==='grid') {
        const g=s/20;
        path();
        for(let x=0;x<w;x+=g){at(x,0);to(x,h);}
        for(let y=0;y<h;y+=g){at(0,y);to(w,y);}
        stroke(light+'44',s*.0013);
        for(let i=1;i<=4;i++){
          const x=w*.2*i, y=h*.28;
          segment(x-g*.22,y,x+g*.22,y,light,s*.0022);
          segment(x,y-g*.22,x,y+g*.22,light,s*.0022);
        }
      }
      if (tech==='etch'||tech==='pen'){
        const g=s/(tech==='pen'?175:201);
        path();
        for(let d=-h;d<w;d+=g){
          const y=h*r()*.58;
          at(d+y,y);to(d+h,h);
          if(tech==='etch'){at(d+h*.3,h);to(d+h,h*.3);}
        }
        stroke(tech==='pen'?ink+'42':light+'53',s*.0017);
      }
      if (wash){
        for(let i=0;i<135;i++){
          circle(r()*w,r()*h,s*(.012+r()*.088),i%2?light+'0e':far+'0c');
          stroke(light+'1b',s*.002);
        }
      }
      if (tech==='paper'||tech==='riso'||tech==='wash'||tech==='film'){
        const n=tech==='film'?440:1900;
        const grainW=s*(tech==='paper'?.004:.0018);
        for(let pass=0;pass<2;pass++){
          c.fillStyle=pass?light+'31':ink+'24';
          for(let i=0;i<n;i++)c.fillRect(r()*w,r()*h,grainW,s*.0018);
        }
      }
      if (neon){
        for(let y=s/175;y<h;y+=s/175)rect(0,y,w,s/575,ink+'36');
      }
      if(glass){
        path();
        for(let i=0;i<12;i++){
          const a=i*tau/12;
          at(w*.5+cos(a)*s*.37,h*.4+sin(a)*s*.37);
          to(w*.5+cos(a)*w*2,h*.4+sin(a)*h*2);
        }
        stroke(ink+'92',s*.005);
      }
    }

    const backdrop=grad(0,h*.72,neon?ink:sky,neon?mid:far,neon?sky:horizon);
    rect(0,0,w,h,backdrop);
    c.save();
    if(motion==='draw' && !data && kind!=='plant' && t<.9){
      // Прорисовка грубой диагональной кистью с постоянной фактурой края.
      const edge=w*(ease(t/.9)*1.19-.095), r=rng(seed+817);
      path();at(0,0);
      for(let j=0;j<=80;j++)to(edge+w*((r()-.5)*.037+.14*(.5-j/80)),j*h/80);
      to(0,h);c.closePath();c.clip();
    }
    const rise=motion==='rise'?(1-ease(t))*.097:0;
    const scale=motion==='zoom'?1+.165*ease(t):1+rise*2;
    c.translate(w*.5,h*(.5+rise));c.scale(scale,scale);c.translate(-w*.5,-h*.5);
    if(data){
      rect(0,0,w,h,grad(0,h,sky,ink));
      if (!flat)glow(w*.1,h*.11,h*.8,mid);
      if(tech==='print'||tech==='paper'||tech==='riso'){
        for(let i=0;i<8;i++){
          const left=i*w/8;
          poly([left,0,left+w/17,0,left+w*.3,h,left+w*.23,h],(tech==='paper'?light:accent)+'1f');
        }
      }
      const X=drift(.24);
      c.translate(X,0);
      panel(w*.056,h*.067,w*.888,h*.675,s*.04,ink+'b5');
      stroke(light+'60',s*.002);
      if(kind==='chart')chart();
      if(kind==='diagram')diagram();
      if(kind==='board')board();
    } else {
      if(flat)rect(0,0,w,h,horizon);
      if(tech==='pen')rect(0,0,w,h,light);
      if(wash)rect(0,0,w,h,light+'4a');
      if(kind==='mountain')mountain();
      if(kind==='city')city();
      if(kind==='space')space();
      if(kind==='sea')sea();
      if(kind==='plant')plant();
    }
    c.restore();
    texture();
  }

  window.MangoArt374={styles,subjects,suggest,draw};
})();
