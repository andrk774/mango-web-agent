// Only bounded numbers and fixed identifiers can enter a Sculta script.
// Dimensions and hole diameters are in mm. Sculta's cyl() and gear(bore=) take radii.
'use strict';
(function (root) {
  const field = (key, label, value, min, max, step = 0.1, unit = 'мм') =>
    ({key, label, value, min, max, step, unit});
  const diameter = value => field('diameter', 'Наружный Ø', value, 10, 400);
  const bore = value => field('bore', 'Внутренний Ø', value, 1, 390);
  const thick = value => field('height', 'Толщина', value, 0.5, 100);
  const height = value => field('height', 'Высота', value, 2, 400);
  const width = value => field('width', 'Длина', value, 12, 500);
  const depth = value => field('depth', 'Ширина', value, 12, 500);
  const wall = value => field('wall', 'Стенка и дно', value, 0.5, 50);
  const radius = value => field('radius', 'Радиус углов', value, 0, 150);
  const holes = n => field('count', 'Отверстия', n, 0, 12, 1, 'шт');
  const hole = value => field('hole', 'Ø отверстий', value, 1, 80);
  const thread = () => [
    field('diameter', 'Ø резьбы', 8, 3, 40),
    field('pitch', 'Шаг', 1.25, 0.4, 5, 0.05),
    field('flats', 'Под ключ', 13, 5, 80)
  ];
  const presets = [
    {id:'flange', name:'Фланец', example:'Фланец Ø90, толщина 8, центр 30, 6 отверстий Ø6 на окружности 66',
      fields:[diameter(90), thick(8), bore(30), holes(6), hole(6), field('pcd', 'Ø окружности', 66, 4, 399)]},
    {id:'plate', name:'Пластина', example:'Пластина 120×60×5, 4 отверстия Ø5, отступ 10',
      fields:[width(120), depth(60), thick(5), holes(4), hole(5), field('inset', 'Отступ до оси', 10, 1, 200)]},
    {id:'enclosure', name:'Корпус', example:'Корпус 100×60×25, стенка 2, радиус 8',
      fields:[width(100), depth(60), height(25), wall(2), radius(8)]},
    {id:'bolt', name:'Болт', example:'Болт М8×25, шаг 1,25, под ключ 13, головка 5,3',
      fields:[...thread(), field('length', 'Длина стержня', 25, 3, 160), field('head', 'Головка', 5.3, 1, 45)]},
    {id:'nut', name:'Гайка', example:'Гайка М8, шаг 1,25, под ключ 13, высота 6,5, зазор 0,2',
      fields:[...thread(), height(6.5), field('gap', 'Радиальный зазор', 0.2, 0, 1, 0.05)]},
    {id:'box', name:'Брусок', example:'Брусок 80×44×18 со скруглением 5',
      fields:[width(80), depth(44), height(18), radius(5)]},
    {id:'cup', name:'Стакан', example:'Стакан Ø76, высота 90, стенка 3',
      fields:[diameter(76), height(90), wall(3)]},
    {id:'ring', name:'Кольцо', example:'Кольцо 60×40×8',
      fields:[diameter(60), bore(40), thick(8)]},
    {id:'gear', name:'Шестерня', example:'Шестерня 20 зубьев, модуль 2, толщина 8, отверстие 8',
      fields:[field('teeth', 'Зубья', 20, 10, 96, 1, 'шт'), field('module', 'Модуль', 2, 0.5, 6), thick(8), bore(8)]},
    {id:'cylinder', name:'Цилиндр', example:'Цилиндр Ø40, высота 20',
      fields:[diameter(40), height(20)]},
    {id:'cone', name:'Конус', example:'Конус Ø60, высота 80, верхний Ø0',
      fields:[field('diameter','Ø основания',60,10,400),height(80),field('top','Верхний Ø',0,0,400)]}
  ];
  const round = x => Number(x.toFixed(6));
  const mm = x => String(Number(x.toFixed(2))).replace('.', ',');
  const find = id => presets.find(p => p.id === id);
  function build(id, source = {}) {
    const preset = find(id);
    if (!preset) throw Error('Неизвестный тип детали.');
    const params = {}, warnings = [], checks = [];
    function set(key, low, high, reason) {
      const f = preset.fields.find(v => v.key === key);
      const n = params[key];
      const value = round(Math.max(low, Math.min(high, Math.round(n / f.step + 1e-9) * f.step)));
      if (Math.abs(value - n) > 1e-8)
        warnings.push('Параметр «' + f.label + '» изменён с ' + mm(n) + ' до ' + mm(value) + ' ' + f.unit + '. ' + reason);
      params[key] = value;
    }
    function constrain(key, low, high, reason) {
      // Round inward so re-opening the corrected project yields identical dimensions.
      const step = preset.fields.find(f => f.key === key).step;
      set(key, Math.ceil(low / step - 1e-7) * step, Math.floor(high / step + 1e-7) * step, reason);
    }
    for (const f of preset.fields) {
      const raw = source && Object.prototype.hasOwnProperty.call(source, f.key) ? source[f.key] : f.value;
      const value = typeof raw === 'string' && raw.trim() ? Number(raw.replace(',', '.')) : raw;
      if (!Number.isFinite(value)) warnings.push('Параметр «' + f.label + '» задан по образцу.');
      params[f.key] = Number.isFinite(value) ? value : f.value;
      set(f.key, f.min, f.max, 'Диапазон ' + mm(f.min) + '–' + mm(f.max) + ', шаг ' + mm(f.step) + '.');
    }
    const p = params;
    const {diameter:d, width:w, depth:b, height:h, count:n} = p;
    const check = (ok, text) => checks.push({ok, text});
    const shaft = (diam, length, z = 0) => 'cyl(' + round(diam / 2) + ',' + round(length) + ',z0=' + round(z) + ',segs=64)';
    const script = ['units("mm")'];
    let size, minWall;
    if (id === 'ring' || id === 'flange') {
      constrain('bore', 1, d - (id === 'ring' ? 1.6 : 6), 'Для обода требуется запас материала.');
      minWall = Math.min(h, (d - p.bore) / 2);
      size = [d, d, h];
      script.push('part = ' + shaft(d, h), '  | cut(' + shaft(p.bore, h + 2, -1) + ')');
      if (id === 'flange' && n) {
        // Keep through cuts clear of the bore, polygonal rim, and one another.
        const sine = Math.sin(Math.PI / Math.max(n, 2));
        const maxHole = Math.min((d - p.bore) / 2 - 2, ((d - 2) * sine - 0.5) / (1 + sine));
        constrain('hole', 1, maxHole, 'Оставлен зазор до границ детали и соседних отверстий.');
        constrain('pcd', Math.max(p.bore + p.hole + 2, (p.hole + 0.5) / sine), d - p.hole - 2,
          'Центры отверстий должны лежать на ободе.');
        const r = round(p.pcd / 2), a = '2*pi*i/' + n;
        script.push('  | cut(cyl(' + round(p.hole / 2) + ',' + round(h + 2) +
          ',segs=24), at=[(' + r + '*cos(' + a + '),' + r + '*sin(' + a + '),' + round(h / 2) + ') for i in range(' + n + ')])');
        minWall = Math.min(h, (d - p.pcd - p.hole) / 2, (p.pcd - p.hole - p.bore) / 2, p.pcd * sine - p.hole);
        check(true, 'Отверстия Ø' + mm(p.hole) + ' мм по окружности Ø' + mm(p.pcd) + ' мм, ' + n + ' шт.');
      }
      check(true, 'Центральный проход Ø' + mm(p.bore) + ' мм.');
    } else if (id === 'plate' && !n) {
      size = [w,b,h];
      minWall = Math.min(...size);
      script.push('part = box(' + size.join(',') + ',z0=0)');
      check(true, 'Сплошная пластина. Отступ и диаметр отверстий не используются.');
    } else if (id === 'plate') {
      const rows = n <= 2 ? 1 : 2, cols = Math.ceil(n / rows);
      const xGap = cols > 1 ? (w - 2 * (cols - 1)) / 2 : w / 2;
      const yGap = rows > 1 ? b / 2 - 1 : b / 2;
      constrain('inset', 1, Math.min(xGap, yGap), 'Оставлен промежуток между отверстиями.');
      const dx = cols === 1 ? w : (w - 2 * p.inset) / (cols - 1);
      const dy = rows === 1 ? b : b - 2 * p.inset;
      const edge = n === 1 ? Math.min(w, b) / 2 : p.inset;
      constrain('hole', 1, Math.min(2 * edge - 1, dx - 0.5, dy - 0.5), 'Отверстия должны остаться раздельными.');
      const points = [];
      for (let i = 0; i < n; i++) {
        const row = i < cols ? 0 : 1;
        const nx = row ? n - cols : cols;
        const x = nx === 1 ? 0 : ((i % cols) / (nx - 1) - 0.5) * (w - 2 * p.inset);
        points.push('(' + [x, rows === 1 ? 0 : dy * (row - 0.5), h / 2].map(round).join(',') + ')');
      }
      script.push('part = box(' + [w,b,h].join(',') + ',z0=0)',
        '  | cut(cyl(' + round(p.hole / 2) + ',' + round(h + 2) + ',segs=32), at=[' + points.join(',') + '])');
      size = [w,b,h];
      minWall = Math.min(h, edge - p.hole / 2, dx - p.hole, dy - p.hole);
      check(true, n === 1 ? 'Отверстие по центру, отступ не применяется.' :
        'Отверстий в первом ряду ' + cols + (rows > 1 ? ', во втором ' + (n - cols) : '') + '.');
    } else if (id === 'box' || id === 'enclosure') {
      constrain('radius', 0, Math.min(w,b) / 2 - 0.5, 'Скругления ограничены размерами основания.');
      const rect = (x,y,r,z0,z1) => 'rect2d(' + [x,y].map(round).join(',') + ',r=' + round(r) +
        ',segs=8) | extrude2d(' + [z0,z1].map(round).join(',') + ')';
      script.push('part = ' + rect(w,b,p.radius,0,h));
      minWall = Math.min(w,b,h);
      size = [w,b,h];
      if (id === 'enclosure') {
        constrain('wall', 0.5, Math.min(Math.min(w,b) / 2 - 1,h - 1), 'В корпусе должна остаться полость.');
        const inside = [w - 2*p.wall, b - 2*p.wall, h - p.wall];
        script.push('  | cut(' + rect(inside[0], inside[1], Math.max(0,p.radius - p.wall), p.wall, h + 1) + ')');
        minWall = p.wall;
        check(true, 'Полость ' + inside.map(mm).join(' × ') + ' мм, сверху открыта.');
      }
    } else if (id === 'cone' || id === 'cylinder') {
      const top = id === 'cone' ? p.top : d;
      const outer = Math.max(top,d);
      size = [outer,outer,h];
      minWall = Math.min(h,d,top);
      script.push('part = ' + (id === 'cone' ?
        'cone(' + [d/2,top/2,h].map(round).join(',') + ',segs=64,z0=0)' : shaft(d,h)));
      check(top <= d, top > d ? 'Верх шире основания. Проверьте необходимость поддержек.' :
        'Диаметр основания ' + mm(d) + ' мм.');
      if (top < 1.2) check(false, 'Вершина тоньше 1,2 мм. Проверьте её в слайсере.');
    } else if (id === 'cup') {
      constrain('wall', 0.5, Math.min(d / 2 - 1, h - 1), 'Проверьте размер полости.');
      script.push('part = ' + shaft(d,h), '  | cut(' + shaft(d-2*p.wall,h-p.wall+1,p.wall) + ')');
      size = [d,d,h];
      minWall = p.wall;
      check(true, 'Вместимость примерно ' + mm(Math.PI * (d/2 - p.wall)**2 * (h - p.wall) / 1000) + ' мл.');
    } else if (id === 'gear') {
      const rootDiameter = (p.teeth - 2.5) * p.module;
      constrain('bore', 1, rootDiameter - 1.6, 'Оставлен обод под зубьями.');
      script.push('part = gear(' + p.teeth + ',module=' + p.module + ',h=' + h + ',bore=' + round(p.bore/2) + ',z0=0)');
      const outer = round((p.teeth + 2) * p.module);
      size = [outer,outer,h]; // Circumscribed envelope, not the mesh bounds for odd tooth counts.
      minWall = Math.min(h,(rootDiameter-p.bore)/2);
      check(p.teeth >= 17, 'Делительный Ø' + mm(p.teeth*p.module) + ' мм. ' +
        (p.teeth < 17 ? 'При малом числе зубьев проверьте подрезание.' : 'Угол давления 20°.'));
    } else {
      const bolt = id === 'bolt', gap = bolt ? 0 : p.gap;
      constrain('flats', d + 2*gap + 1.6, 80, 'Оставлен материал под ключ.');
      constrain('pitch', 0.4, d/3, 'Шаг ограничен диаметром резьбы.');
      if (bolt) constrain('length', Math.max(3,p.pitch*2), 40*p.pitch, 'Для модели допустимы от 2 до 40 витков.');
      else constrain('height', Math.max(2,p.pitch*2), 40*p.pitch, 'Для модели допустимы от 2 до 40 витков.');
      const major = d/2 + gap, minor = major - 0.55*p.pitch;
      const overlap = bolt ? 0.1 : p.pitch;
      const total = bolt ? p.length + overlap : p.height + 2*overlap;
      const offset = bolt ? p.head - overlap : -overlap;
      const hex = 'cyl(' + p.flats + '/sqrt(3),' + (bolt ? p.head : p.height) + ',segs=6,z0=0)';
      const screw = 'thread(' + [minor,major,p.pitch,total].map(round).join(',') + '/' + p.pitch + ')';
      script.push('part = ' + hex, '  | ' + (bolt ? 'add' : 'cut') + '(' + screw + ' | align_z0(' + round(offset) + '))');
      size = [round(2*p.flats/Math.sqrt(3)),p.flats,bolt ? round(p.head + p.length) : p.height];
      minWall = bolt ? Math.min(p.head,2*minor) : (p.flats - 2*major)/2;
      check(p.pitch >= 0.8, 'Модель резьбы с шагом ' + mm(p.pitch) + ' мм. Проверьте посадку на пробной печати.');
      if (!bolt) check(gap >= 0.15, 'Радиальный зазор ' + mm(gap) + ' мм.');
    }
    check(minWall >= 1.2 - 1e-7, 'Расчётный запас материала ' + mm(minWall) + ' мм. ' +
      (minWall < 1.2 - 1e-7 ? 'Для сопла 0,4 мм желательно от 1,2 мм.' : 'Ориентир для сопла 0,4 мм соблюдён.'));
    const fits = size[0] <= 220 && size[1] <= 220 && size[2] <= 250;
    check(fits, (fits ? 'Помещается в объём' : 'Выходит за пределы объёма') + ' 220 × 220 × 250 мм.');
    return {id,name:preset.name,params,script:script.join('\n'),warnings,checks,size};
  }

  const names = {
    flange:/флан[ец]|flange/, plate:/пластин|плит[акуы]|plate/,
    enclosure:/корпус|коробк|коробоч|контейнер|enclosure/,
    nut:/гайк|гаек|гайч|\bnut\b/, bolt:/болт|винт|bolt|screw/,
    cup:/стакан|чаш[ак]|cup/, ring:/кольц|шайб|втулк|трубк|washer|ring/,
    gear:/шестер|колес[оа]|gear/, box:/брус[ок]|куб|параллелепипед|блок|box|cube/,
    cylinder:/цилиндр|cylinder/, cone:/конус|cone/
  };
  const metric = {3:0.5,4:0.7,5:0.8,6:1,8:1.25,10:1.5,12:1.75,14:2,16:2,18:2.5,20:2.5,22:2.5,24:3,27:3,30:3.5,33:3.5,36:4,39:4};
  const acrossFlats = {3:5.5,4:7,5:8,6:10,8:13,10:17,12:19,14:22,16:24,18:27,20:30,22:32,24:36,27:41,30:46,33:50,36:55,39:60};
  // A bounded grammar supports Russian labels, decimal commas, triples and metric thread notation.
  // It never treats text supplied by a person or a local agent as an executable expression.
  function parse(input, fallbackId = 'flange') {
    let text = String(input || '').slice(0,1000).toLowerCase().replace(/ё/g,'е')
      .replace(/(\d),(?=\d)/g,'$1.').replace(/\s+/g,' ').trim();
    const requested = Object.keys(names).find(id => names[id].test(text));
    const id = requested || (find(fallbackId) ? fallbackId : 'flange');
    const fields = find(id).fields, has = key => fields.some(f=>f.key === key);
    const params = {}, notes = [];
    const unsupportedUnit = /\d\s*(?:метр[а-я]*|дюйм[а-я]*|in(?:ch(?:es)?)?|\u2033|["”]|[мm](?![а-яa-z]))(?![а-яa-z])/i.test(text);
    const number = '(-?\\d+(?:\\.\\d+)?)';
    const unit = '\\s*([сcmм][mм])?';
    const dim = number + unit;
    const times = '\\s*(?:[xх×*]|на)\\s*';
    const sep = '\\s*[:=]?\\s*';
    const dia = '(?:диаметр[а-я]*|diameter|[ø⌀∅фd])';
    const holesWord = '(?:болт[а-я]*|отверсти[а-я]*|дыр[а-я]*|отв\\.?|holes?)';
    const scale = u => u && /[сc]/.test(u[0]) ? 10 : 1;
    function take(re, assign) {
      text = text.replace(re, (match,...parts) => {assign(...parts.slice(0,-2)); return ' ';});
    }
    function label(key, pattern) {
      if (!has(key)) return;
      take(new RegExp('(?:' + pattern + ')' + sep + number + unit),
        (value, u) => { params[key] = Number(value) * (['count','teeth'].includes(key) ? 1 : scale(u)); });
    }
    if (!requested) {
      take(new RegExp('^'+dim+'$'), (v,u)=>{params[fields[0].key]=+v*(fields[0].unit==='шт' ? 1 : scale(u));});
    }
    if (id === 'bolt' || id === 'nut') {
      take(new RegExp('(?:^|[^а-яa-z])[мm]\\s*' + number + '(?:' + times + dim + ')?(?:' + times + dim + ')?'),
        (major, middle, u, length, v) => {
          params.diameter = +major;
          if (middle === undefined) return;
          const size = +middle * scale(u);
          if (id === 'nut' || length !== undefined || size < 3) params.pitch = size;
          else params.length = size;
          if (length !== undefined) params[id === 'nut' ? 'height' : 'length'] = +length * scale(v);
        });
      label('head', '(?:высот[а-я]* )?(?:головк[а-я]*|шляпк[а-я]*)');
      label('gap', 'зазор[а-я]*');
      label('pitch', 'шаг[а-я]*|pitch');
      label('flats', 'под ключ|ключ');
      label('length', 'длин[а-я]*|length');
    } else {
      const order = {
        ring:['diameter','bore','height'], cup:['diameter','height','wall'],
        cylinder:['diameter','height'], cone:['diameter','top','height'],
        flange:['diameter','bore','height'], gear:['teeth','module','height']
      }[id] || ['width','depth','height'];
      // A shared suffix scales the entire tuple (12×8×3 см). Explicit units belong
      // only to their dimensions (12 см×80 мм×30). A tooth count is dimensionless.
      take(new RegExp('(?:[ø⌀∅фd]\\s*)?' + dim + times + dim + '(?:' + times + dim + ')?'),
        (a,u,b,v,c,w) => {
          const keys = ['flange','cone'].includes(id) && !c ? ['diameter','height'] : order;
          const common = !u && (!c || !v) ? (c ? w : v) : undefined;
          [a,b,c].forEach((value,i)=>{
            if (value === undefined) return;
            const key = keys[i];
            if (!key) notes.push('Лишний размер пропущен.');
            else params[key] = Number(value) * (key === 'teeth' ? 1 : scale([u,v,w][i] || common));
          });
        });
      if (id === 'box' && /куб|cube/.test(text)) {
        params.radius = 0;
        take(new RegExp('(?:куб[а-я]*|cube)\\s*(?:со стороной |с ребром )?' + dim),
          (a,u) => { params.width = params.depth = params.height = +a * scale(u); });
      }
      if (has('count')) {
        take(new RegExp('без ' + holesWord),()=>{params.count = 0;});
        take(new RegExp(number+'\\s*(?=' + holesWord + ')'), n=>{params.count = +n;});
        label('count', '(?:количество|число) ' + holesWord);
        label('pcd', '(?:диаметр[а-я]* )?(?:окружност[а-я]*|pcd|круг[а-я]*|разболтовк[а-я]*) ?' + dia + '?');
        label('inset', 'отступ[а-я]*|от края');
      }
      label('bore', '(?:внутри|внутренн[а-я]*|центр[а-я]*|проход[а-я]*|ось|вал[а-я]*|bore) ?(?:' + holesWord + ' ?)?' + dia + '?');
      label(has('hole') ? 'hole' : 'bore', holesWord + ' ?(?:по )?' + dia + '?');
      label('wall', '(?:толщин[а-я]* )?стенк[а-я]*|wall');
      label('top', 'верх[а-я]* ?' + dia + '?');
      label('radius', 'радиус[а-я]*|скруглени[а-я]*|закруглени[а-я]*|radius|r');
      if (has('radius') && /без (?:с|за)круглен/.test(text)) params.radius = 0;
      if (/глубин|depth/.test(text)) {
        label('width', 'длин[а-я]*|ширин[а-я]*|length|width');
        label('depth', 'глубин[а-я]*|depth');
      } else {
        label('width', 'длин[а-я]*|length');
        label('depth', 'ширин[а-я]*|width');
      }
      label('module', 'модул[а-я]*|module|[mм]');
      if (id === 'gear') {
        label('teeth', 'зуб[а-я]*|teeth|z');
        take(new RegExp(number + '\\s*(?:зуб[а-я]*|teeth)'), n=>{params.teeth = +n;});
        label('height', 'ширин[а-я]*');
      }
      if (id === 'ring' || id === 'cylinder') label('height','длин[а-я]*|length');
    }
    label('height','высот[а-я]*|толщин[а-я]*|height|thickness');
    label('diameter','(?:наружн[а-я]* |внешн[а-я]* |нижн[а-я]* )?' + dia + '(?: резьбы| основания)?');
    if (has('diameter') && params.diameter === undefined) {
      const match = text.match(names[id]);
      if (match) label('diameter',match[0] + '[а-я]*');
    }
    if (id === 'flange' && params.pcd === undefined && (params.diameter || params.bore)) {
      params.pcd = Math.round(((params.diameter || 90) + (params.bore || 30)) / 2);
    }
    if ((id === 'bolt' || id === 'nut') && params.diameter) {
      const d = params.diameter;
      if (params.pitch === undefined && metric[d]) params.pitch = metric[d];
      if (params.flats === undefined) params.flats = acrossFlats[d] || round(1.6*d);
      if (id === 'bolt' && params.head === undefined) params.head = d === 8 ? 5.3 : Math.round(6.5*d)/10;
      if (id === 'nut' && params.height === undefined) params.height = d === 8 ? 6.5 : Math.round(8*d)/10;
    }
    const unsupported = !requested && (!Object.keys(params).length || /[а-яa-z]{3,}/.test(text));
    if (unsupported) notes.push('Тип детали не распознан. Выберите образец и укажите размеры.');
    if (unsupportedUnit) notes.push('Укажите размеры в миллиметрах или сантиметрах.');
    if (/\d/.test(text)) notes.push('Часть чисел не распознана. Сверьте параметры с описанием.');
    if (!Object.keys(params).length && requested) notes.push('Размеры взяты из образца. Измените их в параметрах.');
    const result = build(id,params);
    if (unsupported || unsupportedUnit) result.unsupported = true;
    result.warnings.unshift(...notes);
    return result;
  }

  const api = {presets,parse,build};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MangoModels375 = api;
})(globalThis);
