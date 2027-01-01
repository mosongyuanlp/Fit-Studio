import { assetOf } from '../io/mesh-reader.js';
import { I, O, PI, X, Y, Z, abs, add, at, cos, curve, hypot, mul, orient, rot, sample, sin, sqrt, sub, tau, tint, world } from '../core/math.js';
import { strapSpace } from '../core/defaults.js';
import { divator, divatorInlet } from './divator.js';

function createDive(ctx) {
  const {
    adjust,
    ball,
    band,
    box,
    cyl,
    grid,
    group,
    lathe,
    local,
    material,
    pipe,
    pivot,
    ring,
    sectionMesh,
    use
  } = ctx.shapes;
  const {
    mirror
  } = ctx.respirator;
  const stockByKey = new Map();
  function stock(name) {
    if (!stockByKey.has(name)) {
      let bytes = Uint8Array.from(atob(ctx.stock[name]), c => c.charCodeAt(0));
      stockByKey.set(name, assetOf(bytes.buffer, name, true));
    }
    return stockByKey.get(name);
  }
  function linkPart(parent, kind, index = -1) {
    if (!ctx.stock[kind]) return referencePart(parent, kind, index);
    let name = kind + '_' + index,
      off = kind === 'sas' ? [[146, 106, 1], [142, -3, 0], [130, -109, 0], [-126, 35, 2], [-177, -102, 0]][index] : O;
    let n = group(name, parent, mul(off, -1)),
      list = stock(kind).parts;
    for (let i = 0; i < list.length; i++) {
      let d = list[i];
      if (index !== -1 && d.unit !== index) continue;
      let tintKey = d.title,
        k = name + '_' + i,
        c = d.color;
      if (tintKey === 'Sakura' || tintKey === '04 Rose silicone' && index === 0) c = ctx.settings.kit.equip;
      if (tintKey === 'Rose lip') c = tint(ctx.settings.kit.equip, .85);
      if (tintKey === 'Rose shadow') c = tint(ctx.settings.kit.equip, .58);
      if (tintKey === 'Lens') k = 'Visor';
      if (k !== 'Visor') material(k, c, d.rough, d.metal, d.alpha);
      n.data[k] = d;
    }
    return n;
  }
  function strapDive(root, deep = false) {
    if (!ctx.settings.showStrap) return;
    let lift = strapSpace(ctx.settings);
    for (let i of [-1, 1]) {
      let id = 'DiverWeb' + (i > 0 ? 'Top' : 'Base');
      use(group(id, root));
      let path = Array.from({
        length: 39
      }, (_, j) => {
        let t = j / 38,
          x = cos(t * PI),
          z = sin(t * PI);
        return [(80 + lift) * x, 2 + i * (7 + 23 * z) + 10 * z, 23 - (124 + lift) * z ** .81];
      });
      pipe('Graphite', path, 0, 12, false, deep ? 18 : 11, 2.75, Y);
    }
    for (let a of [-1, 1]) {
      use(group('Buckle_' + (a > 0 ? 'L' : 'R'), root, [a * 80, 2, 28], orient([a, 0, 0])));
      box('BlackRubber', O, [48, 32, 8], 3.1);
      box('Frame', [6, 0, 4], [31, 27, 8], 1.4);
      for (let j of [-1, 1]) box('EQ', [j * 7 + 6, 0, 8], [3, 18, 2], .6);
      cyl('Metal',[-13,0,4],2.4,26,Y,.35,16);
      for(let k=-2;k<=2;k++)box('Cap',[6,k*3.5,8.2],[9,1.7,1.6],.36);
    }
  }
  function twinLens(root) {
    use(group('Dive_Twin', root));
    for (let a of [-1, 1]) {
      let rim = sample([[6, 14], [14, 31], [41, 35], [64, 32], [77, 22], [76, -7], [60, -28], [34, -34], [20, -28], [14, -11]], 7, true);
      const loc = (x, y, z = 0) => [a * x, y, 112 - .0037 * x * x + z];
      let outline = rim.map(p => loc(...p));
      grid('Visor', rim.length, 10, (u, v, i) => loc(39 + (rim[i][0] - 39) * v, rim[i][1] * v), true, false, a === 1);
      pipe('EQ', outline, 5.13, 10, true);
      pipe('Carbon', rim.map(([x, y]) => loc(39 + (x - 39) * .916, y * .914, -1)), 2.7, 10, true);
      grid('SuitLip', rim.length, 9, (u, v, i) => {
        let [x, y] = rim[i];
        return loc(x * (1 - v * .065), y * (1 + .31 * v), -v * (31 + x * .17));
      });
      pipe('Frame', outline.map(p => add(p, [0, 0, -6])), 6, 12, true);
      pipe('Carbon', sample([[a * 75, 20, 90], [a * 78, 20, 58], [a * 78, 4, 31]]), 0, 12, false, 21, 6, Y);
    }
    box('EQ', [0, 16, 110], [24, 11, 9], 3);
    box('Frame', [0, 11, 109], [22, 5, 7]);
    sectionMesh('BlackRubber', [[-47, 3, 2, 101], [-43, 19, 17, 100], [-35, 22, 25, 98], [-20, 16, 24, 93], [-5, 12, 20, 90], [13, 7, 17, 90], [19, 4, 4, 95]], null, 44);
    strapDive(root);
  }
  function panoramicDive(root) {
    use(group('Ocean_Full', root));
    let rim = sample(mirror([[0, 63], [28, 62], [56, 55], [77, 40], [83, 13], [80, -22], [67, -44], [39, -53], [0, -56]]), 7, true);
    const glass = (x, y, z = 0) => [x, y, 129 - x * x * .0068 - y * .087 + z];
    grid('Visor', rim.length, 29, (u, v, i) => glass(rim[i][0] * v, rim[i][1] * v), true, false, true);
    pipe('EQ', rim.map(p => glass(...p,1.8)), 5.45, 16, true);
    pipe('Frame', rim.map(p => glass(...p, -4)), 8.66, 12, true);
    pipe('Trim', rim.map(([x, y]) => glass(.944*x,y*.938,5.2)), 1.3, 10, true);
    let base = sample(mirror([[0, 72], [27, 70], [50, 58], [72, 21], [76, -20], [62, -66], [43, -102], [18, -123], [0, -126]]), 8, true);
    grid('BlackRubber', rim.length, 25, (u, v, i) => {
      let p = glass(...rim[i], -7),
        [x, y] = curve(base, u, true);
      return curve([p, add(p, [p[0] * .035, 0, -11]), [x * 1.12, y + 1, 119 - x * x * .008 - abs(y) * .11], [x * 1.08, y - 2, 65 - x * x * .006], [x, y, 21 - x * x * .003]], v);
    });
    pipe('Frame', base.map(([x, y]) => [x, y, 21 - x * x * .003]), 5, 12, true);
    sectionMesh('Silicone', [[-91, 11, 6, 83], [-78, 52, 33, 81], [-46, 46, 28, 87], [-30, 26, 24, 89], [-9, 15, 19, 91], [-4, 3, 6, 94]]);
    box('Carbon', [0, -74, 116], [98, 39, 19], 5, .6);
    for (let a of [-1, 1]) local([a * 48, -71, 108], orient([a * .51, 0, .88]), () => {
      cyl('Frame', O, 19, 18);
      ring('Trim', [0, 0, 11], 17, 2, 5);
      cyl('PortBlack', [0, 0, 12], 14, 3);
      for (let j = -2; j <= 2; j++) box('Cap', [0, j * 4, 14], [23 - abs(j) * 2, 2, 3], .74);
    });
    cyl('SuitLip', [0, -88, 121], 32, 25);
    ring('Metal', [0, -88, 135], 27, 4, 9);
    ring('LipShadow',[0,-88,132],32.5,3,4);
    cyl('PortBlack',[0,-88,134],22,2);
    for(let a=0;a<6;a++)local([0,-88,134],rot(0,0,a*tau/6),()=>box('Cap',[0,11,2],[2.2,22,2],.4));
    if(ctx.settings.showStrap)for (let a of [-1, 1]) band('Carbon', [[a * 41, -94, 73], [a * 63, -72, 28], [a * 73, -59, -18], [a * 63, -48, -59], [a * 38, -28, -86], [0, -15, -103]], 21, 3, Y);
    strapDive(root, true);
  }
  function dualFace(root) {
    const face=use(group('Industrial_Dual', root));
    sectionMesh('SuitLip', [[-113, 18, 7, 67], [-104, 46, 29, 78], [-84, 62, 43, 75], [-64, 64, 46, 80], [-41, 49, 39, 82], [-11, 23, 24, 85], [0, 8, 11, 81]]);
    for (let a of [-1, 1]) {
      const joint=[a*60,-74,97],basis=orient([a*.765,-.236,.614]);
      local(joint,basis,()=>{
        cyl('Carbon',O,25,23);
        ring('LipShadow',[0,0,10],25.8,3,3);
        ring('Frame',[0,0,12],19,2.7,3);
        cyl('PortBlack',[0,0,11.7],16,.9);
        for(let j=-2;j<=2;j++)box('Cap',[0,5*j,12.5],[2*sqrt(246-25*j*j),2,1],.25);
      });
      const key=a>0?'Cartridge_L':'Cartridge_R';
      use(pivot(key,face,joint,basis,a>0?'左滤罐':'右滤罐','dive'));
      local(O,I,()=>{
        cyl('Graphite',[0,0,7.5],15,9);
        cyl('EQ', [0, 0, 31], 45, 42, Z, 5);
        ring('BlackRubber', [0, 0, 17], 45.5, 3, 6);
        for(let j=0;j<32;j++)local(O,rot(0,0,j*tau/32),()=>box('EQ',[0,45,33],[3.5,1.9,22],.75));
        ring('LipShadow',[0,0,50],44.9,2,3);
        cyl('Graphite', [0, 0, 53], 43, 8);
        cyl('Dark', [0, 0, 57], 37, 2);
        for (let j = -4; j <= 4; j++) box('Grille', [0, j * 7, 59], [2 * sqrt(1340 - 49 * j * j), 3.75, 5], 1.2);
        box('Grille', [0, 0, 60], [4.5, 69, 5]);
      });
      use(face);
      if (ctx.settings.showStrap) for (let i of [-1, 1]) band('Graphite', [[a * 53, -57, 82], [a * 72, -44 + i * 24, 39], [a * 78, -25 + i * 45, -9], [a * 62, -20 + i * 55, -62], [a * 37, -17 + i * 54, -87], [0, -15 + i * 49, -103]], 13, 2.6, Y);
    }
    cyl('EQ', [0, -76, 126], 22, 10);
    cyl('Carbon', [0, -76, 133], 17, 8);
    for (let j = -2; j <= 2; j++) box('Grille', [0, -76 + 5 * j, 137], [27, 2.4, 4]);
  }
  function makeSnorkel(root) {
    use(pivot('Snorkel', root, [0, -55, 92], I, '呼吸管', 'dive'));
    let a = ctx.settings.side,
      pipePts = [[0, 0, -14], [0, -9, 20], [a * 24, -24, 26], [a * 61, -30, 20], [a * 89, -16, -13], [a * 91, 44, -53], [a * 94, 116, -74], [a * 101, 221, -119]];
    pipe('EQ', sample(pipePts, 9), 10.7, 16);
    pipe('BlackRubber', sample(pipePts.slice(0, 3)), 10.9, 16);
    for (let i = 0; i < 9; i++) cyl('Frame', [a * (90 + i * .12), -4 + i * 5, -22 - i * 3.44], 12, 2, [0, 1, -.68], .6, 22);
    local(pipePts.at(-1), orient([a * .07, 1, -.43]), () => {
      cyl('Frame', O, 14, 34);
      cyl('Inlay', [0, 0, 13], 14.5, 15);
      cyl('Dark', [0, 0, 21], 9, 2);
    });
  }
  function scubaPack(p, s) {
    let t = ctx.roots.fit,
      u = t?.u || 1,
      span = t?.ax || 155,
      b = t?.back || 118,
      front = t?.front || 114,
      tankZ = -113,
      far = b + front;
    use(group('Buoyancy_Cell', p));
    box('Carbon', [0, 16, -8], [224, 443, 46], 15, .48);
    for (let a of [-1, 1]) {
      let x = a * (.675 * span + s.shoulder);
      ball('BlackRubber', [a * 101, -3, -46], [61, 207, 55], .8);
      let id = a > 0 ? 'L' : 'R',
        ar = adjust('BCDShoulder' + id, [x, 216 * u, b + 1], p, '浮力背心 · ' + (a > 0 ? '左肩' : '右肩'), 'pack'),
        cp = adjust('BCDBuckle' + id, [x, 21 * u, far + 8], p, '浮力背心 · ' + (a > 0 ? '左扣' : '右扣'), 'pack');
      let pts = [[a * 78, 168, 0], [x, 207, 47], ar, [x, 189 * u, b + 66], [x, 125 * u, far - 8], cp, [a * 144, -70, b + 76], [a * 156, -105, b + 47]];
      band('Nylon', pts, 69, 20, X, 9);
      band('Frame', pts.map(([x, y, z]) => [x, y + 4, z + 6]), 42, 18, X, 8);
      for (let j of [-1, 1]) pipe('EQ', sample(pts.map(([x, y, z]) => [x + j * 25, y + 5, z + 7])), 1.88, 8);
      local(cp, I, () => {
        box('Carbon', [0, 0, 13], [60, 52, 24], 6);
        box('Buckle', [0, 0, 25], [48, 42, 11], 4);
        box('Nylon', [0, 0, 32], [39, 24, 4]);
        box('EQ', [0, 0, 36], [23, 4, 2]);
      });
      let beltFront = b + (t?.wz || 94) + 18 + s.waist,
        W = (t?.wx || 127) + 22 + s.waist;
      band('Carbon', [[a * 70, -134, -12], [a * 142, -134, b * .53], [a * W, -134, b], [a * W * .78, -134, beltFront - 26], [a * 40, -134, beltFront], [0, -134, beltFront]], 106, 15, Y);
      local([a * (W + 8), -105, b + 22], orient([a, 0, .32]), () => {
        box('Graphite', O, [128, 136, 59], 16, .64);
        box('Nylon', [0, 0, 28], [119, 115, 13], 4);
        box('Frame', [0, 39, 35], [129, 51, 12], 4);
        box('EQ', [0, 21, 43], [112, 6, 4]);
        box('Carbon', [0, -17, 41], [28, 47, 12]);
      });
      box('Buckle', [0, -134, beltFront + 12], [77, 52, 16], 6);
    }
    use(group('ScubaCylinder', p, [0, -16, tankZ]));
    lathe('DiveMetal', O, [[0, -294], [63, -294], [79, -285], [86, -266], [86, 197], [81, 218], [69, 234], [51, 246], [26, 253], [22, 268], [0, 268]], 64, Y);
    cyl('Carbon', [0, -264, 0], 89, 73, Y, 6);
    for (let j of [-139, 88]) {
      ring('Nylon', [0, j, 0], 89, 5, 49, Y);
      ring('Edge', [0, j, 0], 89.8, 1.6, 3, Y);
      box('Frame', [79, j, -18], [19, 62, 58], 4);
    }
    for (let y of [143, 161]) ring(y === 143 ? 'EQ' : 'White', [0, y, 0], 86.9, 2, 13, Y);
    cyl('Metal', [0, 278, 0], 20, 63, Y);
    cyl('Metal', [0, 298, 0], 17, 92, X);
    cyl('Carbon', [52, 298, 0], 24, 34, X);
    for(let j=0;j<12;j++)local([52,298,0],rot(j*tau/12,0,0),()=>box('Frame',[0,23,0],[30,4,5],1));
    ring('Trim',[0,270,0],23,4,7,Y);
    ring('BlackRubber',[0,261,0],22,4,5,Y);
    let stage = use(pivot('FirstStage', p, [0, 289, tankZ - 31], rot(0, PI, 0), '潜水一级头', 'dive'));
    linkPart(stage, 'sas', 3);
    ctx.roots.stage = stage;
    let oct = use(pivot('Octopus', p, [-138, -74, far + 35], rot(0, -.4, 1.13), '备用二级头', 'dive'));
    linkPart(oct, 'sas', 1);
    let gauge = use(pivot('Console', p, [143, -114, far + 23], rot(.05, .15, -1.26), '潜水仪表', 'dive'));
    linkPart(gauge, 'sas', 2);
    for (let [name, n, origin, port, via, mat] of [['Spare', oct, [56.86, 28.8, 3], [-99.31, 4.3, -10.2], [[-133, 133, -127], [-209, -89, -76], [-204, -257, 66], [-163, -253, far]], 'Gold'], ['Console', gauge, [54.28, -24, -3.11], [-120.4, 0, 0], [[90, 108, -169], [187, -73, -24], [217, -187, b], [194, -100, far]], 'BlackRubber']]) {
      if(!s.showHose)continue;
      const label=name==='Spare'?'备用二级头':'仪表';
      via[1]=adjust(name+'RouteA',via[1],p,label+' · 侧腰','hose');
      via[2]=adjust(name+'RouteB',via[2],p,label+' · 下弧','hose');
      let ps = [at(world(stage), origin), ...via.map(q => at(world(p), q)), at(world(n), port)];
      airLine(name, ps, mat, stage, n);
    }
    let tube = [[76, 172, 0], [92, 200, 81], [102, 185, b + 51], [120, 144, far], [140, 50, far + 39]];
    use(group('Inflator', p));
    pipe('BlackRubber', sample(tube, 12), 13, 12);
    let route = sample(tube, 10);
    for (let i = 0; i < route.length - 1; i++) cyl('Frame', route[i], 14.1, 3.4, sub(route[i + 1], route[i]), .6, 14);
    box('Frame', add(tube.at(-1), [0, -21, 0]), [34, 64, 36], 7);
    cyl('Red', add(tube.at(-1), [0, -12, 21]), 9, 7);
  }
  function airLine(key, pts, m, start, end) {
    let n = use(group('Flex_' + key, null));
    n.line = {
      start,
      end,
      pts
    };
    ctx.track = (p, v) => [v];
    pipe(m, sample(pts, 9), 6.25, 14);
    // The fittings are rigid at their respective ends of the skinned hose.
    for(const t of [0,1]){
      const origin=t?pts.at(-1):pts[0],next=t?pts.at(-2):pts[1];
      const axis=sub(next,origin),length=hypot(...axis);
      if(length<1)continue;
      const k=Math.min(1,length/68);
      ctx.track=()=>[t];
      local(origin,orient(axis),()=>{
        cyl('Metal',[0,0,5*k],9.3,11*k,Z,.5,6);
        cyl('Graphite',[0,0,14*k],8.4,10*k,Z,.7,24);
        for(const z of [17,21,25])ring(m==='Gold'?'Gold':'Cap',[0,0,z*k],8.2,2.4,2.4*k,Z,24);
      });
    }
    ctx.track = null;
  }
  function diveMask(s, p) {
    const {
      mask,
      air
    } = s.kit;
    if (mask === 'sakura') {
      let sak = use(group('Sakura', p, [0, 2, 100], [[1.01, 0, 0], Y, [0, 0, 1.096 + strapSpace(s) * .0029]]));
      let part = linkPart(sak, 'sakura');
      if (!s.showStrap) for (let k of Object.keys(part.data)) if (part.data[k].unit >= 28) delete part.data[k];
    }
    if (mask === 'twin') twinLens(p);
    if (mask === 'ocean') panoramicDive(p);
    if (mask === 'divator') {
      ctx.roots.primary = divator(ctx, p, s);
      return;
    }
    if (mask === 'dual') dualFace(p);
    if (air === 'snorkel') makeSnorkel(p);
    if (air === 'sas' || air === 'full') {
      let second = use(pivot('Primary', p, air === 'full' ? [0, -88, 158] : [0, s.sex === 'M' ? -68 : -64, 130], rot(.022, 0, 0), '主二级头', 'dive'));
      if (air === 'sas') linkPart(second, 'sas', 0);else {
        cyl('BlackRubber', [0, 0, -12], 26, 26);
        cyl('Carbon', O, 39, 29, Z, 6);
        ring('EQ', [0, 0, 16], 36, 5, 8);
        cyl('Grille', [0, 0, 19], 30, 7);
        for (let i = 0; i < 16; i++) local(O, rot(0, 0, tau * i / 16), () => box('Dark', [0, 22, 23], [4, 10, 3], 1));
        cyl('EQ', [0, 0, 23], 13, 4);
        cyl('Metal', [-42, 0, 0], 11, 33, X);
      }
      ctx.roots.primary = second;
    }
  }
  function scubaHose(s) {
    if (!s.showHose || !ctx.roots.stage || !ctx.roots.primary) return;
    let pack = ctx.roots.pack,
      ts = world(pack),
      stage = ctx.roots.stage,
      p = ctx.roots.primary,
      mouth = world(p),
      integrated = s.kit.mask === 'divator',
      port = integrated ? divatorInlet : s.kit.air === 'full' ? [-59, 0, 0] : [-99.31, 4.3, -10.2];
    let start = at(world(stage), [42, 59, 0]),
      end = at(mouth, port),
      t = ctx.roots.fit;
    if (integrated) {
      // Approach the left-hand inlet axially and keep clear of the purge cap.
      const a = adjust('AirLoopA', [175, 274, 94], pack, '潜水软管 · 肩上', 'hose');
      const b = adjust('AirLoopB', [228, 81 - s.hoseDrop, (t ? t.front + t.back : 220) + 85], pack, '潜水软管 · 胸前', 'hose');
      const c = adjust('AirLoopC', add(port, [74, -15, 3]), p, '潜水软管 · 接头', 'hose');
      airLine('Primary', [start, at(ts,[94,326,-97]), at(ts,a), at(ts,add(a,[53,-79,116])),
        at(ts,b), at(ts,add(b,[-45,-7,17])), at(mouth,add(c,[37,-54,13])), at(mouth,c),
        at(mouth,add(port,[32,0,0])), end], 'BlackRubber', stage, p);
      return;
    }
    let a = adjust('AirLoopA', [-164, 210, 111], pack, '潜水软管 · 肩上', 'hose');
    let b = adjust('AirLoopB', [-207, 44 - s.hoseDrop, (t ? t.front + t.back : 220) + 53], pack, '潜水软管 · 胸前', 'hose');
    let c = adjust('AirLoopC', add(port, [-54, -29, 3]), p, '潜水软管 · 接头', 'hose');
    airLine('Primary', [start, at(ts, [-113, 290, -71]), at(ts, a), at(ts, add(a, [-41, -113, 101])), at(ts, b), at(ts, add(b, [30, 28, 26])), at(mouth, c), end], 'SoftCupHose', stage, p);
  }

  // Offline reference meshes are used when an optional personal asset pack is absent.
  // Origins are the same mounting points used for the full-resolution components.
  function referencePart(parent, kind, index) {
    const part = use(group("Reference_" + kind + "_" + index, parent));
    if (kind === "sakura") {
      let rim = sample([[0, 33], [42, 32], [71, 24], [77, 12], [74, -14], [58, -26], [28, -28], [14, -14], [0, -5], [-14, -14], [-28, -28], [-58, -26], [-74, -14], [-77, 12], [-71, 24], [-42, 32]], 6, true);
      let edge = ([x, y], d = 0) => [x, y, 11 - .0033 * x * x + d];
      pipe("EQ", rim.map(p => edge(p)), 5.8, 14, true);
      pipe("SuitLip", rim.map(p => edge(p, -6)), 6.5, 12, true);
      grid('Visor', rim.length, 8, (u, v, i) => edge([rim[i][0] * v, 10 + (rim[i][1] - 10) * v], -2), true, false, true);
      sectionMesh('SuitLip', [[-44, 15, 8, -2], [-39, 22, 16, -3], [-23, 19, 17, -5], [-5, 10, 9, -7]]);
      strapDive(parent.up);
    } else if (index === 3) {
      cyl('Metal', O, 26, 77, Y, 5);
      ring('Graphite', O, 28, 8, 41, Y);
      for (let tip of [[42, 59, 0], [56.86, 28.8, 3], [54.28, -24, -3.11]]) {
        cyl('Metal', mul(tip, .5), 12, hypot(...tip), tip, 1);
        cyl('Frame', tip, 10, 13, tip, 1);
      }
      cyl('Metal', [0, 0, -20], 11, 40, Z);
    } else if (index === 2) {
      box('Carbon', [-18, 0, 0], [112, 69, 34], 10, .73);
      cyl('Edge', [-93, 0, 0], 11, 55, X);
      for (let x of [-42, 9]) {
        cyl('Graphite', [x, 0, 17], 24, 10);
        cyl('White', [x, 0, 23], 19, 3);
        local([x, 0, 26], rot(0, 0, -.7), () => box('Red', [0, 6, 0], [2, 20, 2]));
      }
    } else {
      cyl('Carbon', O, 37, 42, Z, 7);
      ring(index ? 'Gold' : 'EQ', [0, 0, 19], 34, 8, 9);
      cyl('Metal', [0, 0, 20], 22, 9);
      for (let i = -2; i <= 2; i++) box('Grille', [0, i * 6, 25], [26, 2.4, 3], .7);
      cyl('Carbon', [-60, 4, -10], 12, 80, X);
      ring('Metal', [-86, 4, -10], 13, 4, 8, X);
      box('BlackRubber', [0, 0, -33], [34, 19, 35], 5);
      box('Graphite', [0, -14, -4], [103, 25, 24], 6);
    }
    return part;
  }
  return {
    diveMask,
    scubaPack,
    scubaHose
  };
}

export { createDive };
