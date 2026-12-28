// node qa/models375.cjs [--extended] · Requires Node 18+ and no packages or network.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const M = require('../app/models375.js');

function prompts() {
  function match(text, id, expected) {
    const m = M.parse(text);
    assert.equal(m.id, id);
    assert.deepEqual(m.warnings, [], text);
    for (const [k,v] of Object.entries(expected)) assert.equal(m.params[k], v, text + ' / ' + k);
  }
  match('Фланец диаметром 100 мм, толщиной 10 мм, с центральным отверстием 20 мм ' +
    'и 4 отверстиями диаметром 8 мм на окружности 75 мм', 'flange',
    {diameter:100, height:10, bore:20, count:4, hole:8, pcd:75});
  match('Корпус 14 × 8 × 3 см, стенка 2,4 мм и радиус 5', 'enclosure',
    {width:140,depth:80,height:30,wall:2.4,radius:5});
  match('Шайба Ø24,5, внутренний Ø14, толщина 2 мм', 'ring', {diameter:24.5,bore:14,height:2});
  match('Куб со стороной 25', 'box', {width:25,depth:25,height:25,radius:0});
  match('Пластина 100x80x4, 8 отверстий по 3 мм, отступ 6', 'plate', {count:8,hole:3,inset:6});
  match('Болт М6х1х30', 'bolt', {diameter:6,length:30,pitch:1,flats:10});
  match('Гайка M12×1,75, зазор 0,15', 'nut', {diameter:12,pitch:1.75,gap:0.15});
  match('Шестерня 26 зубьев, модуль 1,5, вал 4', 'gear', {teeth:26,module:1.5,bore:4});
  match('Усечённый конус 80х20х50', 'cone', {diameter:80,top:20,height:50});
  // Keep units local to a dimension unless the only unit follows the whole tuple.
  match('Корпус 12 см × 80 мм × 3 см, стенка 2 мм', 'enclosure', {width:120,depth:80,height:30});
  match('Цилиндр Ø5см×120 мм','cylinder',{diameter:50,height:120});
  match('Пластина 8 см на 5 см на 2 мм без отверстий','plate',{width:80,depth:50,height:2,count:0});
  match('Кольцо Ø80 мм, внутри Ø20 мм, толщина 4','ring',{diameter:80,bore:20,height:4});
  match('Шестерня 30×0,2×0,6 см','gear',{teeth:30,module:2,height:6});
  match('Фланец Ø90, под 4 болта Ø6, центр Ø30 на окружности 66','flange',{count:4,hole:6,bore:30});
  match('Гайка М12×1,75×8','nut',{diameter:12,pitch:1.75,height:8});
  match('Болт М6×3см','bolt',{diameter:6,length:30});
  assert.ok(M.parse('Шестерня -20 зубьев, модуль 2').warnings.length);
  assert.ok(M.parse('Гайка М8, шаг 0').warnings.length);
  assert.ok(M.parse('Брусок -25×30×5').warnings.length);
  assert.ok(M.parse('Дом с балконом','box').unsupported);
  assert.ok(M.parse('Куб 5 дюймов').unsupported);
  assert.ok(!M.parse('80×40×12','box').unsupported);
  assert.equal(M.parse('80×40×12','box').params.height,12);
  assert.ok(!M.parse('Ø60, высота 120','cylinder').unsupported);
  assert.ok(M.parse('Дом с балконом','box').warnings.length);
  assert.ok(M.parse('Фланец Ø60, 8 отверстий Ø12, центр 58').warnings.length);
  assert.ok(M.build('cup',{wall:0.5}).checks.some(c=>!c.ok));
  assert.ok(M.build('box',{width:260}).checks.some(c=>!c.ok));
  assert.throws(()=>M.build('__proto__'));
  for (const bad of [NaN,null,{},Infinity,'1) | load("x")']) {
    const model = M.build('cup',{wall:bad});
    assert.deepEqual(model.params,M.build('cup').params);
    assert.ok(model.warnings.length);
  }
  assert.doesNotMatch(M.parse('корпус 40×40×40 | load("file")').script,/load/);
}

let seed = 110717;
function random() {
  seed = seed * 16807 % 2147483647;
  return seed / 2147483647;
}
function inputFor(f, i) {
  if (!i) return f.value;
  if (i === 1) return f.min;
  if (i === 2) return f.max;
  if (i < 7) return random() < .5 ? f.min : f.max;
  return f.min + random() * (f.max - f.min);
}

function checkGeometry(engine, model, allFormats) {
  const session = engine.createSession();
  try {
    const info = session.eval(model.script,{strict:true});
    assert.ok(info.ok, model.id);
    assert.deepEqual(Object.keys(info.parts),['part']);
    const p = info.parts.part;
    assert.ok(p.volume > 0 && p.watertight && p.consistent_winding && p.components === 1, info.text);
    for (const key of ['non_manifold_edges','non_manifold_verts','degenerate_faces','nan_verts','boundary_edges'])
      assert.equal(p[key],0,info.text);
    assert.ok(p.tris > 0 && p.tris <= 90000);
    assert.ok(Math.abs(p.bbox_min[2]) < 1e-5, 'Build plate contact');
    for (const [i,value] of p.size.entries()) {
      // An asymmetric arrangement of teeth can be narrower than its nominal outside diameter.
      if (i < 2 && model.id === 'gear') assert.ok(value <= model.size[i] + 1e-5);
      else assert.ok(Math.abs(value-model.size[i]) < 1e-5, model.script);
    }
    const openings = {flange:model.params.count + 1,plate:model.params.count,nut:1,ring:1,gear:1};
    assert.equal(p.genus,openings[model.id] || 0,model.script);
    const stl = session.exportBytes('stl',{part:'part'});
    assert.equal(stl.length,84 + 50*p.tris);
    if (allFormats) {
      const asText = ext => Buffer.from(session.exportBytes(ext,{part:'part'})).toString('utf8');
      assert.match(asText('obj'),/^v /m);
      assert.match(asText('step'),/^ISO-10303-21;[\s\S]*MILLI/);
      assert.match(asText('svg'),/^<svg[\s\S]*mm/);
      const glb = Buffer.from(session.exportBytes('glb',{part:'part'}));
      assert.equal(glb.toString('ascii',0,4),'glTF');
      const data = JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12)));
      const position = data.accessors[data.meshes[0].primitives[0].attributes.POSITION];
      assert.ok(Math.abs((position.max[1] - position.min[1])*1000 - p.size[2]) < 0.001, 'GLB metres, Y-up');
    }
  } finally { session.free(); }
}

async function test() {
  prompts();
  const code = fs.readFileSync(path.join(__dirname,'../app/sculta375.js'),'utf8');
  const engine = await vm.runInThisContext(code+'\nloadMangoSculta()', {filename:'sculta375.js'});
  const runs = process.argv.includes('--extended') ? 24 : 3;
  let tested = 0;
  for (const preset of M.presets) {
    const example = M.parse(preset.example);
    assert.deepEqual(example,M.build(preset.id));
    for (let i=0;i<runs;i++) {
      const source = Object.fromEntries(preset.fields.map(f=>[f.key,inputFor(f,i)]));
      const model = M.build(preset.id,source);
      const reopened = M.build(model.id,model.params);
      assert.deepEqual(reopened.warnings,[]);
      assert.equal(model.script,reopened.script);
      for (const f of preset.fields) {
        const v = model.params[f.key];
        assert.ok(v >= f.min && v <= f.max && Number.isFinite(v),preset.id+' / '+f.key);
      }
      checkGeometry(engine,model,!i);
      tested++;
    }
  }
  console.log('OK · '+tested+' strict Sculta WASM models · '+M.presets.length+' presets × STL, OBJ, STEP, GLB, SVG');
}
test().catch(err=>{ console.error(err);process.exitCode=1; });
