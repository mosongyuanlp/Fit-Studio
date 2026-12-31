import { I, O, PI, X, Y, Z, abs, add, atan2, clamp, cos, cross, curve, deg, dot, hypot, inv3, max, min, mix, mm, mul, mv, norm, orient, rot, sample, sign, sin, sp, sqrt, sub, tau, world, xf } from '../core/math.js';
import { initialChin, strapSpace } from '../core/defaults.js';

function createRespirator(ctx) {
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
    pivot,
    ribs,
    ring,
    use
  } = ctx.shapes;
  function mirror(row) {
    return row.concat(row.slice(1, -1).reverse().map(([x, ...v]) => [-x, ...v]));
  }
  // V2. Local coordinates in mm, +Z towards the wearer’s front.
  const rimXY = mirror([[0, 1], [.19, 1], [.38, .997], [.56, .99], [.72, .975], [.84, .94], [.927, .882], [.982, .765], [1, .56], [1.003, .24], [1, -.12], [.996, -.456], [.965, -.704], [.897, -.872], [.758, -.965], [.54, -.997], [.28, -1], [0, -1]]);
  function glassXY(u, v) {
    let a = 1.339 * u,
      h = .5 * (v + 1);
    return [(82.7 - 1.2 * v) * sin(a), -1.1 + 53.7 * v - u * u * (9.7 * h - 3.4 * (1 - h)), 37 + cos(a) * (80 - 8.4 * v + 3.3 * v * v) + .14 * v];
  }
  const lensN = (x, y) => norm(cross(sub(glassXY(x + .001, y), glassXY(x - .001, y)), sub(glassXY(x, y + .001), glassXY(x, y - .001))));
  function frameAt(t) {
    let edge = u => curve(rimXY, (u + 1) % 1, true),
      a = edge(t),
      p = glassXY(...a),
      n = lensN(...a),
      d = norm(sub(glassXY(...edge(t + .0002)), glassXY(...edge(t - .0002))));
    return [p, norm(cross(n, d)), n];
  }
  const dock = a => xf([a * 45.7, -93.7, 109.9], orient([a * .93, -.29, .272]));
  const exhaust=xf([0,-129.1,116.67],orient([0,-.526,.85]));
  let fixedParts;
  function face(mask) {
    if (fixedParts) {
      // Recreate the parent chain, sharing only immutable buffers and rest transforms.
      const nodes=[];
      for(const f of fixedParts){
        const node=group(f.name,nodes[f.parent]||mask,f.p,f.r);
        node.data=f.data;
        nodes.push(node);
      }
      return;
    }
    const first = ctx.nodes.length,
      N = 204;
    use(group('PM_01_Skirt', mask));
    let layers = [rimXY.map(q => glassXY(...q)), mirror([[0, 58, 109], [21, 58, 107], [40, 57, 100], [56, 54, 89], [68, 51, 76], [75, 48, 65], [80, 43, 56], [83, 35, 50], [84, 22, 49], [85, 7, 50], [86, -10, 52], [86, -27, 54], [84, -41, 59], [81, -52, 68], [73, -57, 88], [57, -60, 111], [32, -60, 126], [0, -60, 132]]), mirror([[0, 63, 98], [21, 63, 97], [40, 61, 92], [56, 57, 81], [68, 51, 67], [76, 47, 53], [80, 41, 43], [84, 34, 37], [86, 21, 36], [86, 6, 35], [86, -11, 35], [85, -32, 38], [82, -49, 44], [76, -63, 56], [66, -71, 82], [53, -75, 107], [30, -74, 127], [0, -74, 134]]), mirror([[0, 64, 89], [21, 63, 87], [39, 60, 82], [54, 55, 72], [65, 50, 56], [73, 43, 42], [78, 37, 32], [81, 30, 25], [83, 19, 24], [83, 5, 23], [82, -14, 23], [81, -38, 27], [78, -57, 34], [70, -74, 48], [58, -89, 76], [48, -96, 106], [29, -97, 125], [0, -99, 133]]), mirror([[0, 60, 82], [20, 60, 80], [37, 57, 75], [52, 52, 65], [63, 44, 49], [71, 38, 35], [76, 32, 26], [79, 25, 21], [80, 15, 19], [80, 2, 19], [79, -17, 19], [75, -44, 23], [71, -64, 30], [62, -83, 43], [52, -99, 67], [40, -116, 95], [27, -126, 114], [0, -130, 126]]), mirror([[0, 56, 78], [19, 55, 77], [36, 52, 71], [50, 47, 63], [61, 40, 49], [69, 34, 35], [74, 28, 27], [76, 21, 23], [77, 11, 21], [76, -2, 21], [74, -23, 22], [70, -47, 25], [64, -65, 31], [57, -84, 42], [47, -99, 61], [35, -117, 82], [24, -129, 96], [0, -136, 108]]), mirror([[0, 52, 77], [18, 51, 76], [35, 48, 71], [49, 41, 64], [59, 35, 51], [67, 30, 39], [71, 23, 31], [72, 16, 27], [73, 7, 25], [72, -6, 25], [70, -25, 26], [66, -48, 28], [60, -66, 34], [53, -84, 43], [43, -99, 58], [31, -111, 71], [19, -118, 79], [0, -121, 82]])].map(l => sample(l, 6, true));
    let cs = layers[0].map((_, i) => layers.map(l => l[i]));
    let inside = cs.map(l => l.map(([x, y, z], k) => [x * .966, (y + 20) * .961 - 20, z + (k / 6 - .48) * 5.8]));
    let socket = dock(1),
      sn = socket.r[2],
      ease = a => {
        let t = clamp(a, 0, 1);
        return t * t * (3 - 2 * t);
      };
    function seat(p, depth) {
      if (p[1] > -45 || p[2] < 60) return p;
      let d = sub([abs(p[0]), p[1], p[2]], socket.p),
        z = dot(d, sn),
        r = hypot(...sub(d, mul(sn, z)));
      let h = (depth - z - min(4, max(0, 21 - r) * 1.1)) * ease((41 - r) / 17) * ease((z + 29) / 10) * ease((-p[1] - 55) / 9);
      const q=add(p,mul([sn[0]*sign(p[0]),sn[1],sn[2]],h));
      // Seat both walls behind the exposed valve, feathering into the skirt.
      const delta=sub(q,exhaust.p),axis=exhaust.r[2],out=dot(delta,axis);
      const radius=hypot(...sub(delta,mul(axis,out)));
      return add(q,mul(axis,min(0,depth-out)*ease((34-radius)/10)));
    }
    grid('Mask_Elastomer', N, 48, (u, v, i) => seat(curve(cs[i], v), -.39));
    grid('Mask_Elastomer', N, 36, (u, v, i) => seat(curve(inside[i], 1 - v), -3.87));
    let skin = ctx.g.data.Mask_Elastomer,
      within = [],
      ix = [];
    for (let j = 0; j < skin.v.length; j += 3) {
      let d = sub([abs(skin.v[j]), skin.v[j + 1], skin.v[j + 2]], socket.p),
        z = dot(d, sn);
      within.push(z > -24 && hypot(...sub(d, mul(sn, z))) < 19);
    }
    for (let j = 0; j < skin.i.length; j += 3) {
      let a = skin.i[j],
        b = skin.i[j + 1],
        c = skin.i[j + 2];
      if (!within[a] && !within[b] && !within[c]) ix.push(a, b, c);
    }
    skin.i = ix;
    let seal = sample(mirror([[0, 44, 84], [18, 43, 83], [33, 40, 79], [46, 36, 71], [55, 31, 60], [62, 24, 48], [65, 18, 42], [67, 11, 37], [67, 4, 35], [66, -8, 34], [63, -25, 34], [59, -45, 36], [54, -64, 40], [47, -79, 47], [37, -93, 57], [25, -103, 65], [15, -108, 71], [0, -110, 73]]), 6, true);
    let back = seal.map((q, i) => {
      let a = cs[i].at(-1),
        d = norm([q[0] - a[0], q[1] - a[1], 0]),
        round = (t, z) => add(add(q, mul(d, t)), [0, 0, z]);
      return [a, add(mix(a, q, .28), [0, 0, -1.16]), add(mix(a, q, .76), [0, 0, -.42]), round(0, -.38), round(1.07, .04), round(1.46, 1.19), round(1.17, 2.28), round(0, 2.87), add(mix(a, q, .74), [0, 0, 2.94]), inside[i].at(-1)];
    });
    grid('Mask_Elastomer', N, 27, (u, v, i) => curve(back[i], v));
    let frames = Array.from({
      length: N
    }, (_, i) => frameAt(i / N));
    function sweep(m, section, n = N, st = 0, len = 1) {
      let coords = n == N ? frames : Array.from({
        length: n + 1
      }, (_, i) => frameAt(st + i * len / n));
      grid(m, n, section.length, (u, v, i, j) => {
        let [p, o, b] = coords[i],
          [x, y] = section[j];
        return add(p, add(mul(o, x), mul(b, y)));
      }, n == N, true);
    }
    use(group('PM_02_Panoramic', mask));
    let normals = new Float32Array(N * 29 * 3);
    grid('Visor', N, 28, (u, v, i, j) => {
      let p = mul(curve(rimXY, u, true), v);
      normals.set(lensN(...p), 3 * (i + j * N));
      return glassXY(...p);
    });
    ctx.g.data.Visor.analytic = normals;
    sweep('GlassEdge', [[-6, -.55], [-6, .26], [-5.4, 1.18], [-4.4, 1.73], [-2.2, 1.75], [.45, .74], [.5, -1]]);
    sweep('Polished', [[-4.95, .8], [-4.95, 1.65], [-4.78, 1.95], [-4.46, 1.95], [-4.2, 1.61], [-4.2, .6]]);
    use(group('PM_03_Frame', mask));
    sweep('BlackRubber', [[-1.7, -4.9], [-2.1, -2], [-1.8, 0], [-.4, 1.7], [4.3, 2.1], [5, 0], [5, -2.3], [3.5, -4.5]]);
    sweep('Graphite', [[-2.1, .8], [-2.1, 1.45], [-1.74, 2.55], [-1.04, 3.17], [-.15, 3.41], [1.95, 3.44], [2.82, 3.28], [3.72, 2.91], [4.46, 2], [4.82, .37], [4.81, -1.36], [4.31, -1.68], [4.05, -3.8], [-.8, -3.8]]);
    sweep('LensSeal', [[-2.9, .96], [-2.8, 1.91], [-2.45, 2.17], [-2.08, 2.1], [-2, 1.5], [-2, .95]]);
    sweep('Carbon', [[3.9, -2], [4.9, -2.1], [5.1, -2.8], [4.73, -4.3], [3.9, -4.3]]);
    for (let t of [0, .5]) {
      let len = t === 0 ? .032 : .026,
        clip = [[-3.65, -.8], [-3.48, 1.8], [-2.2, 3.7], [-.88, 4.18], [2.15, 4.18], [4.43, 3.64], [5.18, 2.3], [5.34, -2.3], [3.98, -4.4], [-.66, -4.28]];
      sweep('Frame', clip, 24, t - len / 2, len);
      for (let a of [-1, 1]) sweep('Dark', clip.map(p => mul(p, 1.004)), 2, t + a * len / 2 - .00064, .00128);
    }
    cupPM(mask);
    voicePM(mask);
    chinPM(mask);
    const parts=ctx.nodes.slice(first);
    fixedParts = parts.map(n => ({
      name: n.name,
      parent: parts.indexOf(n.up),
      p: n.t.p,
      r: n.t.r,
      data: n.data
    }));
  }
  function cupPM(mask) {
    use(group('PM_04_Oronasal', mask));
    let outer = mirror([[0, -3.4, 105.7], [7, -4.8, 102.8], [12, -10, 96], [17, -17, 89], [23, -21, 86], [34, -24, 79], [44, -28, 71], [49, -37, 66], [48, -51, 64], [41, -65, 65], [29, -76, 73], [14, -82, 79], [0, -83, 80]]);
    let inside = outer.map(([x, y, z]) => [x * .90, (y + 35) * .92 - 35, z - (y < -22 ? 7 : 2)]);
    let fl = mirror([[0, -9.6, 108.8], [8, -11, 105.2], [13, -16, 99], [18, -22, 94], [25, -25, 92], [35, -27, 88], [45, -31, 81], [51, -40, 76], [50, -51, 75], [43, -64, 76], [31, -74, 86], [15, -81, 90], [0, -82, 91]]);
    let fc = mirror([[0, -24, 113.4], [8, -25, 111], [14, -28, 109], [18, -31, 106], [24, -34, 103], [30, -35, 101], [38, -39, 97], [43, -45, 94], [42, -53, 91], [36, -64, 94], [25, -72, 100], [13, -77, 104], [0, -78, 105]]);
    let mouth = outer.map(([x, y, z]) => [x * .37, (y + 42) * .43 - 57, 117 - x * x * .0016]);
    let ls = [inside, outer, fl, fc, mouth].map(l => sample(l, 6, true)),
      cs = ls[0].map((p, i) => ls.map(l => l[i]));
    grid('SoftCup', 144, 20, (u, v, i) => curve(cs[i], 1 - v));
    pipe('SiliconeLip', ls[1], 1.39, 12, true);
    pipe('SoftCup', ls[0], 1.14, 10, true);
    for (let a of [-1, 1]) local([a * 39, -44.5, 96.5], orient([a * .58, .025, .815]), () => {
      lathe('SiliconeLip', O, [[11, -15], [14.6, -15], [17.35, -9.5], [17.25, -4], [16, 1], [14.75, 3.03], [13.25, 3.8], [12, 3.35], [11.5, 2.62], [11.5, .7]], 48, Z, 1, true);
      cyl('Carbon', [0, 0, -5.9], 13.8, 3.5);
      cyl('Dark', [0, 0, .6], 12.4, 1);
      ring('Silicone', [0, 0, 1.5], 13.1, 1.2, 2);
      ring('GlassEdge', [0, 0, 2.8], 12.5, .56, .8);
      for (let j = 0; j < 3; j++) local(O, rot(0, 0, j * PI / 3), () => box('Silicone', [0, 0, 2.13], [.88, 24, 1.32], .27));
      cyl('Silicone', [0, 0, 2.4], 2.45, 2, Z, .3, 20);
      cyl('Trim', [0, 0, 3.5], .93, .65, Z, .14, 12);
    });
    local([0, -57, 117], rot(-.2, 0, 0), () => {
      ring('SiliconeLip', O, 18.5, 3.4, 8);
      ring('Trim', [0, 0, 4], 16.6, 1.8, 2);
      cyl('Graphite', [0, 0, 4], 15.2, 1);
      cyl('Silicone', [0, 0, -3], 15.1, 1);
      for (let [r, n] of [[0, 1], [5, 7], [10.3, 13]]) for (let i = 0; i < n; i++) cyl('Dark', [r * sin(i * tau / n), r * cos(i * tau / n), -3.62], 1.35, .42, Z, .14, 10);
    });
    let path = sample([[-59, -38, 79], [-55, -42, 91], [-48, -45, 101], [-33, -46.5, 115], [-16, -46.8, 123], [0, -46.8, 125], [16, -46.8, 123], [33, -46.5, 115], [48, -45, 101], [55, -42, 91], [59, -38, 79]], 8);
    grid('Tray', path.length - 1, 6, (u, v, i) => {
      let [x, y, z] = path[i];
      return [x * (1 - .15 * v), y - 20 * v, z - 3 * v];
    }, false, false, true);
    pipe('SiliconeLip', path, .72, 10);
  }
  function voicePM(mask) {
    const speech=use(group('PM_05_Speech', mask, [0, -82.9, 140.14], rot(.071, 0, 0)));
    let bore = sample(mirror([[0, 19], [14, 19], [24, 19], [29, 18.2], [32.9, 15.6], [34.05, 11.6], [33.85, 7.4], [31, 0], [28, -9], [25.7, -14.4], [22.2, -17.6], [17.85, -18.85], [11, -19], [0, -19]]), 4, true),
      sag = (x, y) => -.00352 * x * x - .002 * y * y;
    function plate(m, rs, loop = true) {
      grid(m, bore.length, rs.length - !loop, (u, v, i, j) => {
        let [w, h, z] = rs[j],
          [x, y] = bore[i];
        x *= w / 34 * .915;
        y *= h / 19;
        return [x * (1 + y * .0021), y * .95, z + sag(x, y)];
      }, true, loop, true);
    }
    plate('Carbon', [[0, 0, -12], [32.5, 18.6, -12], [35, 19.9, -7.8], [35.5, 20, -2.9], [35.4, 19.8, -1], [34.9, 19.55, .8], [34.3, 19.2, 1.55], [29, 16, 1.68], [0, 0, 1.62]], false);
    plate('Dark', [[33, 17.9, 1.1], [34.7, 19.4, 1.1], [34.6, 19.3, 1.75], [33.7, 18.8, 2.6], [31, 16.5, 2.7]]);
    // A fine recessed screen remains on the facepiece behind the curved grille.
    plate('PortBlack', [[29,16,1.8],[29,16,2],[14,8,2],[0,0,2]],false);
    for(let j=-6;j<=6;j++){
      const y=j*1.9,half=23.4*sqrt(1-(y/13.6)**2);
      pipe('LipShadow',Array.from({length:16},(_,i)=>{
        const x=half*(2*i/15-1);
        return [x,y,2.12+sag(x,y)];
      }),.19,6);
    }
    for(const x of [-16,-8,0,8,16]){
      const h=12*sqrt(1-(x/24)**2);
      pipe('Frame',sample([ [x,-h,2.26+sag(x,h)],[x,0,2.26+sag(x,0)],[x,h,2.26+sag(x,h)] ]),.37,7);
    }
    use(group('PM_05_Grille',speech));
    plate('Cap', [[28, 13, 1.6], [34.5, 19, 1.5], [34.55, 19.1, 2.2], [34.1, 18.93, 3.55], [33.4, 18.41, 4.76], [32.43, 17.84, 5.4], [30.9, 16.9, 5.71], [29.25, 15.8, 5.75], [28.11, 14.83, 5.48], [27.26, 14, 4.33], [27.12, 13.87, 3.51], [26.95, 13.6, 2.3]]);
    for (let row = -2; row <= 2; row++) {
      let y = 5.34 * row,
        ct = [5, 6, 8, 6, 5][row + 2];
      for (let a of [-1, 1]) for (let k = 0; k < ct; k++) {
        let x = a * (2.38 + k * 3.03);
        grid('Grille', 16, 5, (u, v, i, j) => {
          let t = tau * u,
            fw = [1, 1.24, 1.37, 1.46, 1.53, 1.54][j],
            fh = [1.57, 1.8, 1.94, 2.09, 2.25, 2.73][j],
            xp = x + fw * sp(cos(t), j == 5 ? .18 : .77),
            yp = y + fh * sp(sin(t), j == 5 ? .18 : .77);
          return [xp, yp, [2, 3.18, 3.65, 3.9, 4.05, 4.1][j] + sag(xp, yp)];
        }, true, false, true);
      }
    }
    for (let i of [-3, -1, 1, 3]) {
      let y = i * 2.67,
        l = 25.4 + .27 * y;
      pipe('Grille', Array.from({
        length: 22
      }, (_, j) => {
        let x = (j / 21 * 2 - 1) * l;
        return [x, y, 4.12 + sag(x, y)];
      }), 0, 12, false, 1.17, 1.91, Y);
    }
    pipe('Grille', sample([[0, -14, 4.4], [0, 0, 4.85], [0, 14, 4.4]]), 0, 12, false, 1.84, 2.1, X);
    for (let a of [-1, 1]) for (let k of [-1, 1]) {
      let x = a * (19.9 + 2.51 * k),
        y = k * 7.13;
      local([x, y, sag(x, y)], orient([.00548 * x, .0032 * y, 1]), () => {
        cyl('Graphite', [0, 0, 3], 4.51, 3.7, Z, .55, 32);
        ring('Dark', [0, 0, 4.7], 3.92, .69, 1.1, Z, 32);
        lathe('LipShadow', O, [[0, 4.5], [3.3, 4.5], [3.28, 5.2], [2.86, 5.75], [2.25, 6.21], [1.84, 6.31], [1.6, 6.27], [0, 6.19]], 28);
        grid('Dark', 36, 1, (u, v) => {
          let angle = tau * u,
            r = (1.41 + .33 * cos(6 * angle)) * (1 - v);
          return [r * cos(angle), r * sin(angle), 6.35];
        });
        cyl('Graphite', [0, 0, 6.4], .48, .08, Z, .025, 10);
      });
      local([10 * a, 17.75 * k, 5.02 + sag(10, 17.75)], I, () => {
        box('Carbon', O, [6.65, 1.45, .87], .25);
        box('Buckle', [0, -.18 * k, .35], [4.55, .9, .51], .18);
      });
    }
    for (let a of [-1, 1]) local([a * 28.55, 0, 2.85], rot(0, a * .14, -a * .33), () => {
      box('Dark', O, [1.46, 6, .62], .25);
      box('Buckle', [a * .26, 0, .4], [1.1, 4.45, .52], .18);
    });
  }
  function chinPM(mask) {
    const valve=use(group('PM_06_Exhale',mask,exhaust.p,exhaust.r));
    lathe('Carbon', O, [[0, -20], [23, -20], [24, -16], [25.8, -9], [26, -4], [27, -3.2], [27.4, 0], [0, .5]], 64);
    ring('Dark', [0, 0, 1.75], 27.8, 4.8, 3.1, Z, 64);
    ring('LipShadow',[0,0,3],23.4,2.8,1.65);
    cyl('BlackRubber',[0,0,2.6],20.6,4);
    lathe('Cap',O,[[0,4],[18,4],[19.8,5.1],[19,5.8],[14,6.1],[6,7.4],[0,7.4]],64);
    ring('Edge',[0,0,6.1],14.6,1,.7);
    ring('LipShadow',[0,0,7],8.4,1.4,.85);
    ring('Polished',[0,0,8.1],5.3,1.4,.72);
    cyl('Carbon',[0,0,7.7],4.4,2.2);
    bolt([0,0,8.6],1.7);
    use(group('PM_06_Cover',valve));
    lathe('Graphite', O, [[19, 1], [25.8, .65], [27.75, 1.92], [28.74, 3.9], [29.21, 6.5], [29.22, 8.7], [28.84, 11.35], [28.18, 14.09], [27.11, 16.85], [25.66, 19.5], [24.39, 21.1], [22.67, 22.45], [21.6, 22.93], [20.84, 22.92], [20.29, 22.59], [20.05, 21.72], [20.01, 19.3], [20.09, 11], [20.3, 5]], 96, Z, .925, true);
    ring('PortBlack',[0,0,13.48],21.65,2.4,1.2,Z,56);
    ring('Dark',[0,0,14.21],21.69,2,.73,Z,60);
    for (let i = -2; i <= 2; i++) {
      let y = i * 7.24,
        len = sqrt(20.35 ** 2 - y * y);
      pipe('Buckle', Array.from({
        length: 25
      }, (_, j) => {
        let t = 2 * j / 24 - 1;
        return [len * t, y + 2.12 * t * t - 1.06 - .16 * i, 23.48 - 3.25 * t * t - .27 * abs(i)];
      }), 0, 16, false, 2.15, 3.01, Y);
    }
    pipe('Graphite', sample([[0, -21, 21.4], [0, -17, 23.87], [0, -10, 24.88], [0, 0, 25.27], [0, 10, 24.88], [0, 17, 23.87], [0, 21, 21.4]], 4), 0, 14, false, 1.82, 3.19, X);
    for (let a of [-1, 1]) local(O, rot(0, 0, 2.02 * a), () => box('Frame', [0, 28.8, 5.25], [6.8, 4.4, 6.5], 1.24));
    use(group('PM_06_Catch', mask, [0, -107.54, 137.31], rot(-.12, 0, 0)));
    box('Mask_Elastomer', [0, 0, -3], [13.5, 9.5, 12.1], 1.98, .47);
    box('Mask_Elastomer', [0, .15, 1], [11.5, 6.8, 4.5], 1.22, .44);
    cyl('Mask_Elastomer', [0, -3.1, 2.86], 1.74, 12.35, X, .64, 24);
    box('Carbon', [0, -5.65, .91], [10.6, .95, 3.5], .3);
  }
  function ports(mask, s) {
    for (let a of [-1, 1]) {
      let d = dock(a),
        base = use(group('Port_' + (a > 0 ? 'L' : 'R'), mask, d.p, d.r));
      lathe('Mask_Elastomer', O, [[20, -6], [22.9, -4], [23.42, -1.7], [23.46, -.61], [23.41, -.41], [23.3, -.25], [22.8, .22], [20.4, .15], [20, -.12]], 72, Z, 1, true);
      lathe('BlackRubber', O, [[0, -10], [18.54, -10], [20, -9.5], [21.12, -8], [21.4, -5], [22.68, -4], [22.4, .65], [19, 1.6], [18.5, -6], [0, -6]], 72, Z, 1, true);
      ring('Graphite', [0, 0, -10], 18.9, 2.15, 1.4);
      cyl('Carbon', [0, 0, -10.42], 15.2, 1.25);
      ring('Carbon', [0, 0, 1.02], 23.06, 5, 2.61, Z, 72);
      ring('PortBlack', [0, 0, 2.01], 22.72, 3.7, 1.26, Z, 64);
      if (a != s.side) {
        cyl('Graphite', O, 20, 5);
        lathe('Graphite', O, [[0, 2.34], [21, 2.34], [22.7, 2.65], [23, 3.47], [22.91, 4.9], [22.62, 6.42], [21.84, 7.38], [20.7, 7.73], [18.92, 7.91], [15, 8.03], [12, 8.12], [0, 8.2]], 76);
        local([0, 0, 8.2], rot(0, 0, .54 * a), () => {
          const grip = (m, border, z, th) => {
            let b = sample(border, 4, true);
            grid(m, b.length, 5, (u, v, i, j) => {
              let [x, y] = b[i],
                r = [0, .99, 1, .97, .9, 0][j];
              return [r * x, r * y, [z - 1.1, z - 1.1, z, z + .67 * th, z + th, z + th][j]];
            }, true, false, true);
          };
          let path = [[0, 14], [8, 12.5], [13, 9], [14, 5.1], [11.75, 3.5], [7, 3.9], [3, 5.8], [0, 6.1], [-2.5, 5.5], [-5.5, 4], [-13, 4.65], [-13.9, 7], [-11, 10.4], [-6.2, 13]];
          grip('Dark', path, .04, .21);
          grip('PortBlack', path.map(([x, y]) => [x * .95, 10 + (y - 10) * .83]), .21, .18);
          grip('Graphite', [[0, 2.9], [5.1, .81], [8.6, -.3], [13, -.75], [16, -2.1], [13, -7.45], [8, -11], [0, -14], [-7, -12.5], [-13, -8.37], [-16, -3], [-12, -1], [-6, -.78]], 0, 1);
          pipe('Carbon', sample([[-12, 5.8, .1], [-6, 5.3, .1], [0, 7.7, .1], [6, 5.3, .1], [12, 5.8, .1]]), .74, 10);
          for (let m of [-1, 1]) local([m * 6, 14.6, -.18], rot(0, 0, -m * .34), () => box('Frame', O, [4, 1.15, .78], .27));
        });
        continue;
      }
      ring('LipShadow',[0,0,-1],18.7,1.2,2.4);
      for(let i=0;i<6;i++)local(O,rot(0,0,i*tau/6),()=>box('Graphite',[0,10,-4],[1.7,15,2],.42));
      cyl('Cap',[0,0,-4],4.1,3);
      ring('Edge',[0,0,-2.5],4.4,1,.7,Z,32);
      bolt([0,0,-2.1],1.6);
      const insert=use(group('PM_Port_Insert',base,[0,0,s.separation?.port||0]));
      lathe('Graphite', O, [[17.6, -9], [22, -8], [22.97, 1.86], [23.07, 2.8], [23.03, 4.5], [22.74, 5.49], [21.19, 6.48], [19.32, 6.96], [18.73, 6.61], [18.27, 5.82], [18.27, -7]], 76, Z, 1, true);
      ring('BlackRubber',[0,0,-5.5],22.85,2,2.1);
      for(let i=0;i<20;i++)local(O,rot(0,0,i*tau/20),()=>box('Cap',[0,23.15,4.1],[2.2,1.5,3.1],.43));
      ring('Cap', [0, 0, 6.33], 22.31, 3.42, 1.13, Z, 80);
      cyl('Dark', [0, 0, -5.6], 18.31, 1.4, Z, .18, 52);
      pipe('LipShadow', Array.from({
        length: 259
      }, (_, i) => {
        let t = i / 60 * tau;
        return [17.84 * cos(t), 17.84 * sin(t), -5 + 10.49 * i / 258];
      }), .895, 10);
      ring('Graphite', [0, 0, -3.95], 16, 1.95, 2.22, Z, 60);
      const socket=group('SOCKET',insert,[0,0,6.75]);
      if (s.mode == 'filter') {
        use(pivot('FILTER', socket, O, I, '滤毒罐', 'attach'));
        filter(a);
      }
      if (s.mode == 'scba' || s.mode == 'loose') {
        let grip = s.guide && s.grip,
          hand = grip ? ctx.roots.body['Grip_' + (a > 0 ? 'L' : 'R')] : null;
        ctx.roots.ldv = use(pivot('LDV', grip ? hand[0] : socket, grip ? hand[1] : s.mode == 'loose' ? [a * 24, -104, 77] : O, grip ? mm(inv3(world(hand[0]).r), rot(.06, a * 1.06, 0)) : I, '调节器', 'attach'));
        regulator(a);
      }
    }
  }
  function straps(mask) {
    let hPad = ctx.settings.kit.head === 'hood' ? 1 : 0;
    let lift = strapSpace(ctx.settings),
      rearCenter = adjust('Rear', [0, 0, -103 - lift], mask, '后脑固定片', 'strap'),
      web = use(group('Rear', mask, rearCenter));
    function rear(x, y, z = 0) {
      return [x, y, .0092 * x * x + .00795 * max(0, 8 - y) ** 2 + .0055 * max(0, y - 21) ** 2 + z];
    }
    let lower = mirror([[0, 24], [9, 24], [12.14, 23.38], [14.15, 20.7], [15.8, 13], [18.5, .5], [22, -14], [24.28, -28], [23.4, -31], [19.3, -31.8], [11, -31.8], [0, -31.8]]),
      upper = mirror([[0, 56.6], [13, 56], [21, 51], [27, 43.2], [39, 41.75], [35.5, 14], [39, -8], [44.1, -27], [49.5, -40.6], [38.6, -49.8], [16, -49.63], [0, -49.63]]);
    let li = sample(lower, 6, true),
      lo = sample(upper, 6, true);
    let ts = [[0, -.68], [.014, -1.14], [.072, -1.44], [.345, -1.51], [.641, -1.52], [.959, -1.38], [.996, -.9], [1, .4], [.98, 1.15], [.936, 1.33], [.654, 1.44], [.31, 1.44], [.05, 1.37], [.011, .95], [0, .18]];
    grid('BlackRubber', li.length, ts.length, (u, v, i, j) => {
      let [t, z] = ts[j];
      return rear(...mix(li[i], lo[i], t), z);
    }, true, true, true);
    let cap = sample(mirror([[0, 54], [9, 54], [13.24, 53], [14, 49], [13.25, 36.8], [10.15, 31], [4.6, 28.4], [0, 27.56]]), 6, true);
    grid('Carbon', cap.length, 7, (u, v, i, j) => {
      let [x, y] = cap[i],
        t = [.02, .95, 1, 1, .955, .89, .62, 0][j];
      return rear(x * t, 42 + (y - 42) * t, [-.9, -.91, -1.48, -2.15, -2.75, -2.84, -2.48, -2.63][j]);
    }, true, false, true);
    pipe('Graphite', cap.map(([x, y]) => rear(x * .918, 42 + (y - 42) * .92, -2.78)), .32, 9, true);
    for (let i = 0; i < 4; i++) pipe('Frame', Array.from({
      length: 12
    }, (_, j) => rear((j - 5.5) * (1.49 + i * .11), 33.85 + i * 1.59, -2.6)), .38, 8);
    local(rear(0, -40, -1.73), rot(-.68, 0, 0), () => {
      for (let j of [-1, 1]) box('Carbon', [0, 5.29 * j, 0], [23, .35, .57], .08);
      local(O, rot(0, PI, 0), () => {
        label('Graphite', 'F-01', [0, 1.4, .13], 2.62, .061, .12);
        label('Carbon', 'FIELD', [0, -2.34, .32], 1.71, .08, .16);
      });
    });
    function fix(id, title, pass, end, pre, p, r, w, top = false, low = false) {
      let mid = adjust(id, pass, mask, title, 'strap');
      use(group('Anchor_' + id, mask, p, r));
      let begin = pre.map(q => mv(inv3(r), sub(q, p))),
        go = q => add(p, mv(r, q));
      band('Mask_Elastomer', [...begin, [0, -12, 0], [0, -4, 0]], v => w + 1 + (top ? 32 : low ? 14 : 19) * Math.exp(-v * v * 14), top ? 3.9 : 3.17, X, 8);
      let half = w / 2 + 3.25;
      box('Graphite', [0, -.1, 1], [2 * half, 22.87, 6.61], 1.46, .36);
      box('Dark', [0, -2.6, 4.1], [w + 1.35, 17.7, 1], .41, .33);
      box('Mask_Elastomer', [0, -7.88, 4.43], [w - .8, 5.46, 1.86], .5, .28);
      cyl('Mask_Elastomer', [0, -5, 4.22], 1.53, w - .6, X, .48, 12);
      for (let j of [-1, 1]) {
        box('Frame', [j * (half - 1.24), .41, 2.35], [2.57, 19.45, 5.17], .76, .46);
        cyl('LipShadow', [j * (half - .38), -1, 2.04], 1.59, .8, X, .28, 16);
      }
      box('Carbon', [0, 2.1, 4.89], [w + .56, 10.52, 2.73], .86, .26);
      box('Buckle', [0, 2.5, 6.17], [w - 1.2, 8.24, 1.83], .66, .31);
      for (let i of [-1, 1, 3, 5]) box('Graphite', [0, i, 7.04], [w - 3.7, .83, .75], .3, .42);
      let tr = top ? -.0101 : low ? -.0024 : -.0041,
        tail = t => [0, t, 5.08 + tr * t * t + .18 * t],
        L = top ? 53 : low ? 41.2 : 48;
      band('BlackRubber', [[0, 3.6, 5.57], tail(10), tail(19), tail(28), tail(L - 9), tail(L - 3), tail(L - 1), tail(L)], v => w * (.974 + .157 * sin(v * PI) - .73 * v ** 9), 2.23, X, 6);
      for (let t = 12; t < L-8; t += 2.32) local(add(tail(t), [0, 0, 1.31]), rot(atan2(.18 + 2 * tr * t, 1), 0, 0), () => box('Frame', O, [w - 2.2, .865, .59], .24));
      for(const sign of [-1,1]){
        const shaft=[sign*(half+.12),-1,2.04];
        ring('Edge',shaft,1.82,.53,.48,X,20);
        cyl('Polished',shaft,.87,.55,X,.12,16);
      }
      use(group('Strap_' + id, mask, O, I, {
        hook: id,
        target: 'Rear'
      }));
      let path = [go([0, 3, -.73]), go([0, 14, top ? .37 : -.79]), mid, ...end.map(q => add(q, rearCenter))],
        n = path.length - 1;
      ctx.track = (p, v) => {
        let t = v * n;
        return [clamp(1 - abs(t - 2), 0, 1), clamp(t - 2, 0, 1)];
      };
      let eye = top ? X : (p, t) => [.09 * sign(p[0]) * (low ? 1 : -1) * sin(PI * t), 1, low ? -.79 * t : 0];
      band('BlackRubber', path, v => w - 1.47 + v ** 6 * (top ? 10 : 4.27), 2.86, eye, 12);
      ctx.track = null;
    }
    fix('Top', '头顶带', [0, 110.88 + lift * 1.16, -10], [[0, 100 + lift * .96, 52], [0, 87 + lift * .82, 28], [0, 70 + lift * .42, 13], [0, 50, 5]], [[0, 60, 87], [0, 69 + lift * .67, 78 + lift * .78], [0, 80 + lift, 67 + lift * .66]], [0, 100.1 + lift * 1.27, 37 + lift * .51], rot(-1.075, 0, 0), 23.32, true);
    for (let a of [-1, 1]) {
      let id = a > 0 ? 'L' : 'R',
        lab = a > 0 ? '左' : '右',
        basis = [mul(Y, -a), [0, 0, -1], mul(X, a)];
      fix('Temple_' + id, lab + '侧上带', [a * (76.9 + lift + 2 * hPad), 28.6, -42], [[a * (61 + lift * .76), 30, 37], rear(a * 47, 31), rear(a * 34, 31)], [[a * 82.1, 17, 38], [a * 83, 18.4, 31], [a * (83.7 + 7 * hPad), 19.6, 24]], [a * (83.4 + hPad * 10), 22, 4], mm(basis, rot(-.101, 0, -a * .118)), 18.3);
      fix('Jaw_' + id, lab + '侧下带', [a * (61.5 + 25 * hPad), -62, -33], [[a * (52 + 20 * hPad), -53, 52], rear(a * 45, -46), rear(a * 36, -41)], [[a * (63.8 + 19 * hPad), -63, 52], [a * (66.33 + 14 * hPad), -67, 38], [a * (70.3 + 16 * hPad), -69.1, 26]], [a * (71.7 + 17 * hPad), -71.3, 1], mm(basis, rot(-.172, 0, -a * .072)), 19, false, true);
    }
  }
  function filter() {
    local(O, rot(.056, 0, 0), () => {
      lathe('Carbon', O, [[0, -9], [15.5, -9], [16.8, -7.85], [16.8, .29], [18, 1.03], [19, 1.88], [19.44, 3.31], [20.8, 4.44], [23, 5.03], [28, 5.51], [40, 6.8], [45, 7.75], [47.6, 8.69], [48.48, 9.72], [48.76, 11.35], [48.55, 12.54], [48.39, 13.19], [48.61, 15.14], [48.66, 63.27], [48.4, 65.4], [48.68, 66.8], [48.51, 68.78], [47.6, 70], [45, 70.75], [42, 71], [30, 71], [28, 70.7], [26, 69.68], [24, 68.75], [0, 68.7]], 96);
      ring('BlackRubber', [0, 0, 1.8], 20.3, 2.49, 2.1);
      for (let z of [11, 66.6]) {
        ring('Graphite', [0, 0, z], 49.13, 1, 2.26, Z, 96);
        ring('Dark', [0, 0, z - 1.3], 48.82, .95, .39, Z, 96);
      }
      for (let [z, d, m] of [[33.02, 4.2, 'Orange'], [43.1, 15.99, 'PortBlack'], [51.08, .88, 'Gold'], [54.9, 6.8, 'Green'], [60.6, 4.6, 'White']]) ring(m, [0, 0, z], 49, .7, d, Z, 96);
      function wrapText(m, str, z, size, theta, weight = .083) {
        let adv = k => (k == 'r' ? .62 : k == ' ' ? .52 : k == 'o' ? .8 : k == '0' ? .94 : 1.04) * size,
          x = -Array.from(str).reduce((n, c) => n + adv(c), 0) / 2;
        for (let k of str) {
          let w = adv(k),
            base = theta - (x + w / 2) / 49;
          local(O, rot(0, 0, base), () => local([0, 49.18, z], rot(-PI / 2, 0, 0), () => {
            let h = size * (k == 'o' || k == 'r' ? .66 : 1),
              sy = (h - size) / 2;
            if (k == '0' || k == 'o' || k == 'O') pipe(m, Array.from({
              length: 24
            }, (_, i) => {
              let t = tau * i / 24;
              return [.315 * size * sp(cos(t), .89) + .055 * size * sin(t), .49 * h * sp(sin(t), .89) + sy, 0];
            }), size * weight, 7, true);else if (k == 'r') pipe(m, [[-.13 * h, sy - .5 * h, 0], [-.1 * h, sy + .21 * h, 0], [.1 * h, sy + .47 * h, 0], [.36 * h, sy + .46 * h, 0]], size * weight, 7);else if (k == '2' || k == 'P') {
              let pts = k == '2' ? [[-.32, .31], [-.21, .46], [0, .5], [.24, .44], [.31, .28], [.23, .05], [-.31, -.46], [.29, -.46]] : [[-.34, -.5], [-.26, .49], [.12, .49], [.28, .44], [.34, .28], [.29, .08], [.12, 0], [-.29, -.02]];
              pipe(m, pts.map(([x, y]) => [x * h, y * h, 0]), size * weight, 7);
            } else label(m, k, O, size * .87, weight, .061);
          }));
          x += w;
        }
      }
      for (let k = 0; k < 2; k++) {
        let t = k * PI - .99;
        wrapText('White', 'P-2000', 40.16, 7.18, t, .094);
        wrapText('White', 'F I L T E R S', 47.12, 2.72, t, .094);
        wrapText('White', 'CF32   A2B2E2K2 P3', 42.34, 3.38, t - 1.133);
        wrapText('Carbon', 'FIELD    2000     CF32', 60.46, 2.07, t - .37);
        for (let i = 0; i < 24; i++) local(O, rot(0, 0, t + .68 + i * .01588), () => box('White', [0, 49.12, 43.3], [i % 3 == 1 ? .59 : .23, .28, 8.28 + .68 * (i % 5 == 0)], .04));
      }
      for (let [r, w] of [[41.85, 2.06], [31, .97], [26, 2.4]]) ring('Graphite', [0, 0, 70.67], r, w, 1.36, Z, 80);
      cyl('PortBlack', [0, 0, 69], 25, 1);
      for (let i = -6; i <= 6; i++) {
        let w = 2 * sqrt(25 ** 2 - (3.81 * i) ** 2);
        box('Graphite', [0, 3.81 * i, 70], [w, 1.11, 1.67], .29);
        box('Graphite', [3.81 * i, 0, 69.85], [1.19, w, 1.57], .29);
      }
    });
  }
  function regulator(a) {
    lathe('BlackRubber', O, [[0, -7.5], [15.7, -7.5], [16.3, -6], [16.3, -.2], [21, .08], [22.55, .92], [22.74, 5], [19.17, 7], [18.68, 13], [0, 13]], 64);
    ring('Graphite', [0, 0, 4.2], 23.19, 3.2, 6.81, Z, 64);
    ring('LipShadow', [0, 0, 6.73], 23.39, 2, 1, Z, 64);
    ring('Dark', [0, 0, 8.1], 20.93, 2.2, 2, Z, 64);
    for (let j = 0; j < 8; j++) local(O, rot(0, 0, j * tau / 8), () => box('Frame', [0, 22.83, 3.79], [5.41, 1.23, 3.75], .41));
    let section = [[7, 0, 17.5, 19], [9, 0, 20.5, 21.4], [12, -.16, 22, 22.2], [17, -1.04, 23.45, 22.42], [21, -1.91, 24.65, 22.18], [26, -3.7, 25, 21.51], [31, -6.34, 24.71, 20.2], [35, -9, 23.5, 18.62], [38.6, -11, 21, 16.35], [42, -13, 17, 13], [44, -14.66, 11.88, 10.61], [46, -15.61, 0, 0]];
    const axis=rot(.573,0,0),hub=[0,-16.75,32.21];
    grid('LDVBody', 64, 30, (u, v) => {
      let [z, y, r, h] = curve(section, v),
        t = tau * u;
      const p=[r*sp(cos(t),.89),y+h*sp(sin(t),.89),z];
      return sub(p,mul(axis[2],max(0,dot(sub(p,hub),axis[2]))));
    });
    local(hub,axis,() => {
      lathe('LDVBody', O, [[0, -17], [15, -17], [22, -14.87], [24.75, -11.7], [26.42, -8], [27.18, -5.47], [27.6, -2.51], [27.51, 0], [27.1, 1.82], [19, 1.94], [0, 1.94]], 68, Z, .86);
      ring('Carbon',[0,0,2.18],25.8,3.8,1.54);
      cyl('Graphite',[0,0,2.45],21.7,1.6);
      for(const radius of [11,15,19])ring('LipShadow',[0,0,3.2],radius,1.45,.9);
      ring('Polished',[0,0,3.6],8.3,1.9,1);
      cyl('BlackRubber',[0,0,3.8],6.4,1.6);
      bolt([0,0,4.5],2);
    });
    use(group('LDV_Cover',ctx.roots.ldv,add(hub,mul(axis[2],ctx.settings.separation?.lid||0)),axis));
    ring('LipShadow',[0,0,-.3],25.9,2.2,.9);
    local(O,I,()=>{
      lathe('Buckle', O, [[0, -.5], [25, -.5], [27.51, .4], [28.19, 1.52], [28.62, 3.78], [28.49, 7.26], [28.04, 9.51], [26.8, 11.9], [25.38, 12.65], [21, 12.9], [0, 12.96]], 80, Z, .86);
      lathe('Frame', O, [[0, 11], [25.61, 11.4], [26.32, 12.56], [26.04, 13.35], [24, 14.92], [20, 16.73], [16, 17.5], [12, 17.97], [5, 18.42], [0, 18.45]], 76, Z, .88);
      lathe('Carbon', O, [[26.9, 10.52], [27.59, 10.52], [27.61, 11.2], [26.71, 11.6]], 76, Z, .86, true);
      for (let k of [-1, 1]) for (let i = -4; i <= 4; i++) {
        let t = (k > 0 ? 0 : PI) + i * .109;
        pipe('Cap', [[2, 28.24], [3.4, 28.65], [7, 28.59], [9, 28.28], [10.47, 27.66]].map(([z, r]) => [r * sp(cos(t), .86), r * sp(sin(t), .86), z]), .725, 9);
      }
      ring('BlackRubber', [0, 0, 17.9], 12.3, 1.29, 1.36);
      cyl('Graphite', [0, 0, 18.21], 10.96, 1.71, Z, .69);
      ring('Cap', [0, 0, 18.99], 9.17, .54, .36);
      for (let i = 0; i < 3; i++) local(O, rot(0, 0, i * tau / 3), () => bolt([0, 18.78, 16.21], 1.43));
    });
    use(ctx.roots.ldv);
    local([0, 18.64, 24.7], rot(-1.23, 0, 0), () => {
      lathe('Carbon', O, [[0, -4], [11.31, -4], [11.31, 1], [10.84, 2.49], [9.71, 2.98], [6.15, 3.1], [0, 3.12]], 52);
      lathe('Blue', O, [[0, 2.2], [9.04, 2.2], [9.1, 3.13], [8.24, 4.29], [6.73, 4.96], [4.17, 5.3], [0, 5.45]], 56);
      for (let j of [-1, 0, 1]) box('Release', [0, j * 2.01, 5.36], [5.08 - .51 * abs(j), .8, .53], .24);
    });
    for (let k of [-1, 1]) {
      local([k * 23.5, 1.63, 18.8], orient([k, .1, -.026]), () => {
        lathe('LDVBody', O, [[0, -4], [11.5, -4], [11.25, -1], [10.58, .3], [9.51, 1.5], [8.48, 1.79], [8, 1.31], [0, 1.31]], 52);
        cyl('Dark', [0, 0, 1.39], 8.33, 1.22, Z, .32);
        lathe('Frame', O, [[0, 1.7], [7.09, 1.7], [7.12, 2.28], [6.39, 3.34], [5.37, 3.9], [3.66, 4.13], [0, 4.23]], 52);
      });
      local([k * 25.34, -11.45, 20.07], orient([k, -.21, .015]), () => local(O, rot(0, 0, k * .15), () => {
        box('Silicone', O, [12.89, 4.81, 1.64], .69, .56);
        label('Frame', 'FIELD', [0, 0, .86], 1.93, .100, .24);
      }));
    }
    local([0, -37, 24], orient([0, -1, 0]), () => {
      cyl('Graphite', O, 11.6, 15.23, Z, 1.8);
      cyl('Red', [0, 0, 9], 10.7, 12.9, Z, 1.02);
      ribs('Red', 10.62, 9, 11.6, 16, 2.24, 1.92);
      cyl('Carbon', [0, 0, 17.84], 7.8, 7, Z, .9);
      ring('BlackRubber', [0, 0, 20.46], 7.8, 2.13, 2.2);
    });
  }
  function refineChin(s) {
    let c = s.lower || initialChin(),
      gs = c.gridWidth / 100,
      vs = c.ventSize / 100,
      du = c.ventUp + 22.5 * (vs - 1) + 1.65 * c.ventPitch * deg;
    for (let n of ctx.nodes) {
      let {
        p,
        r
      } = n.t;
      if (n.name === 'PM_05_Speech') n.t = xf(add(p, [0, c.gridUp, 0]), mm(r, [mul(X, gs), Y, Z]));
      if(n.name==='PM_05_Grille')n.t=xf([0,0,s.separation?.grille||0]);
      if(n.name==='PM_06_Cover')n.t=xf([0,0,s.separation?.valve||0]);
      if (n.name === 'PM_06_Exhale') n.t = xf(add(p, [0, c.ventUp, c.ventOut]), mm(rot(c.ventPitch * deg, 0, 0), r).map(v => mul(v, vs)));
      if (n.name === 'PM_06_Catch') {
        let stretch = clamp(1 + (c.gridUp - du) / 10, .43, 1.96),
          shift = c.ventOut * .48 + vs - 1;
        n.t = xf(add(p, [0, .51 * (c.gridUp + du), shift]), mm(mm(r, rot(-.078 * c.ventOut, 0, 0)), [X, mul(Y, stretch), Z]));
      }
    }
  }
  return {
    mirror,
    face,
    refineChin,
    straps,
    ports,
    regulator,
    dock
  };
}

export { createRespirator };
