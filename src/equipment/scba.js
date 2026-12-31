import { I, O, PI, X, Y, Z, add, at, cos, deg, max, min, mix, orient, rot, sample, sin, world } from '../core/math.js';

function createPack(ctx) {
  const {
    padSuit
  } = ctx.clothes;
  const {
    adjust,
    band,
    bolt,
    box,
    cyl,
    grid,
    group,
    label,
    lathe,
    local,
    pipe,
    ribs,
    ring,
    use
  } = ctx.shapes;
  function backpack(pack, s) {
    const fit = ctx.roots.fit,
      sx = s.shoulder + (fit ? (fit.ax - 154) * .65 : 0),
      wx = s.waist + (fit ? fit.wx - 123 : 0),
      dz = fit ? fit.back + fit.front - 213 + padSuit(s.variants?.upper || s.kit.upper) : 0,
      hy = fit ? 153 * (fit.u - 1) : 0,
      wd = fit ? fit.back + fit.wz - 213 : 0;
    let plate = use(group('SC_01_Backplate', pack));
    box('Frame', [0, -4, -2], [155, 425, 24], 10, .4);
    box('BlackRubber', [0, -132, 12], [186, 135, 25], 9, .49);
    box('Buckle', [0, 140, 9], [187, 111, 26], 8, .54);
    for (let a of [-1, 1]) {
      let rail = [[a * 76, 186, 0], [a * 100, 145, 3], [a * 82, 42, 9], [a * 88, -67, 10], [a * 122, -149, 7], [a * 98, -196, -5], [a * 56, -210, -9]];
      pipe('Frame', sample(rail), 13, 12);
      band('Nylon', rail.slice(1, -1), 22, 11, X);
      for (let y of [-184, -124, 141]) bolt([a * (y < 0 ? 93 : 82), y, 18], 6);
      box('BlackRubber', [a * 59, 55, -23], [36, 285, 25], 8, .38);
    }
    band('Nylon', [[-68, 175, 0], [-45, 218, -3], [0, 226, -1], [45, 218, -3], [68, 175, 0]], 24, 9, Z);
    let tank = use(group('SC_02_Cylinder', pack, [0, 0, -104], rot(0, PI, 0)));
    let profile = [[0, -240], [19, -240], [29, -237], [46, -229], [61, -213], [70, -195], [73, -177], [73, 163], [72, 182], [66, 200], [55, 216], [40, 227], [24, 234], [10, 237], [0, 237]];
    lathe('Bottle', O, profile, 80, Y);
    if (s.tank == 'silver') {
      lathe('BlackRubber', O, [[72, 147], [74, 150], [74, 169], [72.5, 187], [67, 203], [56, 219], [41, 230], [23, 237], [0, 240]], 72, Y);
      lathe('White', O, [[0, -243], [22, -242], [32, -238], [48, -230], [62, -214], [71, -196], [74, -178], [74, -150], [72, -147]], 72, Y);
      ring('Frame', [0, 149, 0], 74.6, 2, 4, Y, 72);
    }
    ring('White', [0, -99, 0], 73.7, 1.3, 92, Y, 80);
    ring('Red', [0, -135, 0], 74.1, 1.5, 2, Y, 80);
    function curved(text, y, h, mat, b = .075, sl = .12) {
      for (let [i, c] of [...text].entries()) local(O, rot(0, (i - (text.length - 1) / 2) * 1.24 * h / 74, 0), () => label(mat, c, [0, y, 74.6], h, b, sl));
    }
    curved('FIELD', -76, 12, 'Red', .122, .25);
    curved('300 BAR', -109, 12, 'Frame', .095, 0);
    for (let i of [0, 1, 2]) ring('Thread', [0, -121 - i * 3, 0], 73.95, 1.3, .7, Y, 80);
    grid('White', 40, 1, (u, v) => {
      let t = (u - .5) * 1.8;
      return [73.7 * sin(t), 78 + 56 * v, 73.7 * cos(t)];
    }, false);
    curved('FIELD', 105, 18.4, 'Red', .112, .22);
    use(group('SC_03_Cinch', tank));
    ring('Nylon', [0, 29, 0], 79, 7, 46, Y, 80);
    for (let y of [11, 47]) ring('Frame', [0, y, 0], 79.5, 3, 3, Y, 80);
    ring('Gold', [0, 29, 0], 79.42, 2, .92, Y, 80);
    local(O, rot(0, -.57, 0), () => {
      box('BlackRubber', [0, 29, 80], [56, 55, 12], 4);
      box('Buckle', [0, 29, 88], [40, 44, 8], 3);
      box('Red', [14, 29, 92], [7, 22, 4]);
      for (let x of [-22, 22]) cyl('Frame', [x, 29, 88], 5, 58, Y, 1, 18);
    });
    use(group('SC_04_Valve', tank, [0, -267, 0]));
    cyl('Metal', [0, 20, 0], 17, 33, Y, 1, 12);
    ring('White', [0, 27, 0], 20, 3, 9, Y);
    cyl('Metal', O, 17, 96, X, 1.1, 8);
    box('Trim', O, [39, 36, 36], 4);
    cyl('Frame', [43, 0, 0], 23, 19, X, 2);
    local([65, 0, 0], orient(X), () => {
      cyl('BlackRubber', O, 23, 35, Z, 3);
      ribs('Frame', 23, 0, 30, 14, 6, 4);
      cyl('Buckle', [0, 0, 18], 15, 3);
    });
    cyl('Frame', [-42, 0, 0], 22, 24, X);
    cyl('Metal', [-65, 0, 0], 19, 32, X, 1.1, 8);
    cyl('Metal', [-87, 0, 0], 16, 25, X);
    cyl('BlackRubber', [0, -25, 0], 14, 31, Y, 4);
    cyl('BlackRubber', [0, 0, 21], 15, 22, Z, 4);
    cyl('Metal', [-67, 20, 0], 10, 20, Y);
    cyl('Frame', [-67, 32, 0], 9, 9, Y);
    cyl('BlackRubber', [-29, 0, -33], 10, 54, Z);
    cyl('Metal',[-29,0,-45],13.5,12,Z,.8,6);
    ring('Edge',[-29,0,-54],12.4,3.8,5);
    ring('Gold',[-29,0,-39],11.8,2.6,2.1);
    for(const x of [-96,-92,-88])ring('Frame',[x,0,0],16.8,2.6,2,X,32);
    for (let a of [-1, 1]) {
      let tag = a > 0 ? 'L' : 'R',
        x = a * (115 + sx),
        y = a * (131 + wx);
      let ar = adjust('Shoulder_' + tag, [x, 202 + hy, 112 + dz * .4], pack, (a > 0 ? '左' : '右') + '肩带', 'pack'),
        ch = adjust('Chest_' + tag, [x, 71, 232 + dz], pack, (a > 0 ? '左' : '右') + '胸前扣', 'pack');
      let q = [a * 83, 154, 9],
        u = [a * 92, 199, 43],
        v = mix(ar, ch, .49);
      v = add(v, [a * 4, 31, 27]);
      let path = [q, u, ar, v, ch, add(ch, [a * 6, -36, -6])];
      use(group('SC_Pad_' + tag, pack));
      band('Nylon', path, t => 40 + 18 * sin(PI * t), 16);
      for (let k of [-1, 1]) pipe('Thread', sample(path).map((p, i, arr) => add(p, [k * (16 + 8 * sin(PI * i / (arr.length - 1))), 7 * cos(PI * (i / (arr.length - 1) - .34)), 7 * sin(PI * (i / (arr.length - 1) - .28))])), .94, 6);
      let badge = mix(ch, v, .48);
      local(add(badge, [0, 0, 18]), rot(-.51, 0, 0), () => {
        box('BlackRubber', O, [33, 63, 6]);
        local([0, 0, 3.5], rot(0, 0, -PI / 2), () => {
          box('Red', [-21, 0, 0], [10, 12, 1.5]);
          label('White', 'FIELD', [6, 0, .8], 5.9, .1, .17);
        });
      });
      let adjuster = add(ch, [a * 7, -32, 1]),
        anchor = [a * (160 + wx), -132, 84];
      use(group('SC_Webbing_' + tag, pack));
      band('BlackRubber', [adjuster, add(adjuster, [a * 15, -42, -10]), [a * (162 + wx), -90, 166], anchor, [a * 126, -148, 43]], 32, 5, (p, t) => [1, .32 * a * t, -.15 * a]);
      box('Buckle', adjuster, [50, 34, 17], 3.8);
      box('Dark', add(adjuster, [0, 0, 7]), [36, 17, 6]);
      cyl('Trim', add(adjuster, [0, 0, 9]), 3.4, 44, X, .4, 12);
      band('Nylon', [add(adjuster, [0, 0, 10]), add(adjuster, [a * 4, -16, 19]), add(adjuster, [a * 8, -66, 27]), add(adjuster, [a * 23, -116, 23])], 30, 3.5);
      use(group('SC_Hip_' + tag, pack));
      let belt = [[a * 63, -157, 19], [y, -157, 40], [a * (158 + wx), -157, 95], [a * (155 + wx), -157, 163], [a * (118 + wx * .7), -157, 207 + wd], [a * 53, -157, 227 + wd], [a * 10, -157, 231 + wd]];
      band('Nylon', belt.slice(0, 5), t => 74 + 14 * sin(t * PI), 18, Y);
      band('BlackRubber', belt.map((p, i) => add(p, [a * (i < 4 ? 10 : 0), 0, i >= 4 ? 6 : 0])), 47, 6, Y);
      for (let k of [-1, 1]) pipe('Thread', sample(belt).map((p, i) => add(p, [a * (i < 20 ? 13 : 0), k * 20, i >= 22 ? 9 : 0])), .7, 6);
      box('Buckle', [a * 57, -157, 237 + wd], [15, 60, 13], 3);
      if (a > 0) {
        use(group('SC_05_HP_Hose', pack));
        let hp = [[67, -232, -104], [81, -183, -88], [92, -116, -14], [96, 44, -4], q, add(u, [25, 8, 0]), add(ar, [28, 7, 0]), add(v, [27, 4, 7]), add(ch, [30, 0, 5]), add(ch, [31, -42, 10])];
        pipe('BlackRubber', sample(hp), 6.6, 12);
        let gp = add(ch, [31, -78, 19]);
        use(group('SC_06_Gauge', pack, gp, rot(-.09, .16, 0)));
        cyl('Metal', [0, 34, -3], 10, 27, Y, 1, 8);
        cyl('BlackRubber', O, 32, 26, Z, 3);
        ring('Buckle', [0, 0, 12], 29, 5.5, 10);
        cyl('White', [0, 0, 14], 24, 2);
        for (let i = 0; i <= 32; i++) local(O, rot(0, 0, (135 - 270 * i / 32) * deg), () => box(i < 6 ? 'Red' : i > 18 ? 'Green' : 'Frame', [0, 20, 15.5], [i % 4 ? 1 : 1.6, i % 4 ? 3 : 5, 1], .15));
        local(O, rot(0, 0, -.74), () => box('Frame', [0, 6, 16], [2, 24, 1.6]));
        cyl('Red', [0, 0, 17], 2.8, 3);
        label('Dark', 'BAR', [0, -10, 16], 4);
        cyl('Metal', [0, -37, 0], 9, 19, Y, .7, 8);
        cyl('Frame', [0, -48, 0], 7, 10, Y);
        cyl('Metal', [0, -61, 0], 5, 18, Y);
      } else {
        ctx.roots.feed = [[29, -267, -48], [8, -241, -42], [-69, -204, -36], [-93, -93, -19], [-97, 44, -6], add(q, [-20, 0, 2]), add(u, [-24, 11, 0]), add(ar, [-27, 12, 0]), add(v, [-28, 10, 12]), add(ch, [-27, 13, 15])];
      }
    }
    use(group('SC_07_BeltLatch', pack, [0, -157, 237 + wd]));
    box('Frame', O, [91, 61, 19], 4);
    box('Buckle', [-10, 0, 10], [61, 43, 7], 3);
    box('Dark', [23, 0, 11], [21, 37, 6]);
    box('Red', [23, 0, 15], [11, 22, 4]);
    for (let a of [-1, 1]) bolt([a * 38, 20, 10], 3.2);
  }
  function supply(s) {
    let bp = world(ctx.roots.pack),
      ld = world(ctx.roots.ldv),
      start = ctx.roots.feed.map(p => at(bp, p)),
      end = at(ld, [0, -57, 24]),
      q = start[start.length - 1],
      d = at(ld, [0, -100, 24]),
      loose = s.mode == 'loose';
    let a = adjust('Hose_A', add(q, [2, -74, 38]), null, '软管 · 肩下', 'hose'),
      b = adjust('Hose_B', [(a[0] + end[0]) * .5, min((ctx.roots.fit ? -448 * ctx.roots.fit.u : -448) - s.hoseDrop - (loose ? 47 : 0), end[1] - 115 - s.hoseDrop), max(q[2] + 61, end[2] + 21)], null, '软管 · 下弧', 'hose'),
      c = adjust('Hose_C', add(mix(b, d, .61), [loose ? 15 : 47, 0, 24]), null, '软管 · 胸前', 'hose');
    if (s.mode == 'pack') {
      let mid = mix(q, d, .5);
      a = adjust('Hose_A', add(mix(q, d, .23), [-1, 0, 4]), null, '软管 · 肩下', 'hose');
      b = adjust('Hose_B', add(mid, [-3, -s.hoseDrop, 6]), null, '软管 · 中段', 'hose');
      c = adjust('Hose_C', add(mix(q, d, .8), [-1, 0, 3]), null, '软管 · 末端', 'hose');
    }
    let pts = [...start, a, b, c, d, end];
    let h = use(group('LP_HOSE', null, O, I, {
      hook: 'HOSE',
      count: pts.length,
      knots: pts
    }));
    ctx.track = (p, v) => [v];
    pipe('BlackRubber', sample(pts, 9), 6, 14);
    ctx.track = null;
  }
  return {
    backpack,
    supply
  };
}

export { createPack };
