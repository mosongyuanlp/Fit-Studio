import { I, O, PI, X, Y, Z, abs, add, at, compose, cos, cross, deg, hypot, max, min, mm, mul, norm, orient, rot, sample, sin, sp, sub, tau, xf } from '../core/math.js';

function createShapes(ctx) {
  function group(name, up, p = O, r = I, meta = {}) {
    let n = {
      name,
      up,
      t: xf(p, r),
      data: {},
      meta
    };
    ctx.nodes.push(n);
    return n;
  }
  function use(n) {
    ctx.g = n;
    ctx.tf = xf();
    ctx.track = null;
    return ctx.g;
  }
  function local(p, r, fn) {
    let prev = ctx.tf;
    ctx.tf = compose(ctx.tf, xf(p, r));
    fn();
    ctx.tf = prev;
  }
  function material(k, c, rough = .47, metal = 0, alpha = 1) {
    ctx.mats[k] = {
      c,
      rough,
      metal,
      alpha
    };
  }
  function palette(s) {
    ctx.mats = {};
    material('Mask_Elastomer', s.color, .43);
    material('LDVBody', '#464b51', .36, .05);
    material('Release', '#659ffc', .26, .2);
    material('SiliconeLip', '#e4e6e0', .26, 0, .70);
    material('Tray', '#dbe3e5', .31, 0, .74);
    material('GlassEdge', '#cbd6dc', .2, .20, .69);
    material('LipShadow', '#444952', .27, .25);
    material('Graphite', '#292a30', .42, .07);
    material('Carbon', '#17191d', .47);
    material('Cap', '#353740', .39);
    material('Grille', '#282b32', .35, .12);
    material('PortBlack', '#0f1014', .52);
    material('LensSeal', '#555764', .3, .21);
    material('Polished', '#818894', .21, .45);
    material('Frame', '#282932', .37);
    material('BlackRubber', '#191b21', .54);
    material('Nylon', '#242731', .75);
    material('Buckle', '#343843', .38, .21);
    material('Dark', '#0b0d13', .65);
    material('Edge', '#565c67', .32, .35);
    material('Trim', '#adb4bd', .26, .5);
    material('Metal', '#c4cbd3', .24, .82);
    material('SoftCup', '#efefe8', .3, 0, .585);
    material('Silicone', '#dcded8', .38);
    material('Visor', '#cee1f0', .095, .02, s.glass / 100);
    material('Blue', '#1565ee', .25, .18);
    material('Red', '#db3322', .34);
    material('White', '#f3f1ea');
    material('Gold', '#c2a573', .48, .2);
    material('Bottle', s.tank == 'silver' ? '#abb1b4' : '#98a799', .33, s.tank == 'silver' ? .38 : .12);
    material('Thread', '#727780', .68);
    material('Orange', '#e37234');
    material('Green', '#09966f');
    material('Guide', '#a4aab3', .88);
  }
  function grid(m, nu, nv, fn, wrap = true, loop = false, flip = false) {
    let a = ctx.g.data[m] ??= {
        v: [],
        n: [],
        i: [],
        w: []
      },
      v = a.v,
      ix = a.i,
      st = v.length / 3,
      U = nu + !wrap,
      V = nv + !loop;
    for (let j = 0; j < V; j++) for (let k = 0; k < U; k++) {
      let p = at(ctx.tf, fn(k / nu, j / nv, k, j));
      v.push(...p);
      if (ctx.track) a.w.push(ctx.track(p, j / nv));
    }
    let tri = (x, y, z) => {
      let u = 3 * x,
        t = 3 * y,
        w = 3 * z,
        dx = v[t] - v[u],
        dy = v[t + 1] - v[u + 1],
        dz = v[t + 2] - v[u + 2],
        ex = v[w] - v[u],
        ey = v[w + 1] - v[u + 1],
        ez = v[w + 2] - v[u + 2];
      if ((dy * ez - dz * ey) ** 2 + (dz * ex - dx * ez) ** 2 + (dx * ey - dy * ex) ** 2 > 1e-14) flip ? ix.push(x, z, y) : ix.push(x, y, z);
    };
    for (let j = 0; j < nv; j++) for (let k = 0; k < nu; k++) {
      let x = st + j * U + k,
        y = st + j * U + (k + 1) % U,
        w = st + (j + 1) % V * U + k,
        z = st + (j + 1) % V * U + (k + 1) % U;
      tri(x, y, z);
      tri(x, z, w);
    }
  }
  function lathe(m, p, rings, n = 48, axis = Z, pwr = 1, loop = false) {
    local(p, orient(axis), () => grid(m, n, rings.length - !loop, (u, v, i, j) => {
      let [rad, z, ry = rad] = rings[j],
        t = u * tau;
      return [rad * sp(cos(t), pwr), ry * sp(sin(t), pwr), z];
    }, true, loop));
  }
  function cyl(m, p, r, d, axis = Z, b = .45, n = 40) {
    let h = d / 2;
    b = min(b, r * .5, h * .89);
    lathe(m, p, [[0, -h], [r - b, -h], [r - b * .28, -h + b * .24], [r, -h + b], [r, h - b], [r - b * .28, h - b * .24], [r - b, h], [0, h]], n, axis);
  }
  function ring(m, p, r, w, d, axis = Z, n = 52) {
    let h = d * .5,
      a = r - w,
      b = min(w * .33, h * .64, 1.2);
    lathe(m, p, [[a, -h + b], [a + b, -h], [r - b, -h], [r, -h + b], [r, h - b], [r - b, h], [a + b, h], [a, h - b]], n, axis, 1, true);
  }
  function ball(m, p, r, pr = 1, n = 32) {
    let [x, y, z] = r;
    grid(m, n, n / 2, (u, v) => {
      let t = tau * u,
        w = PI * (v - .5);
      return [p[0] + x * sp(cos(t) * cos(w), pr), p[1] + y * sp(sin(t) * cos(w), pr), p[2] + z * sp(sin(w), pr)];
    });
  }
  function box(m, p, d, b = 1.1, q = .26) {
    let [x, y, z] = d.map(v => v / 2);
    b = min(b, z * .8, x * .4, y * .4);
    lathe(m, p, [[0, -z, 0], [x - b, -z, y - b], [x, -z + b, y], [x, z - b, y], [x - b, z, y - b], [0, z, 0]], 24, Z, q);
  }
  function pipe(m, path, r, n = 10, loop = false, width = null, h = 0, wide = X) {
    let a = path.length,
      x,
      ps = path.map((p, i) => {
        let z = norm(sub(path[loop ? (i + 1) % a : min(i + 1, a - 1)], path[loop ? (a + i - 1) % a : max(0, i - 1)])),
          w = width ? typeof wide == 'function' ? wide(p, i / (a - 1)) : wide : x || (abs(z[0]) > .9 ? Y : X),
          y = norm(cross(z, w));
        x = cross(y, z);
        return [x, y];
      });
    grid(m, n, a - !loop, (u, v, i, j) => {
      let [x, y] = ps[j],
        t = u * tau,
        rr = typeof r == 'function' ? r(v) : r,
        w = typeof width == 'function' ? width(v) : width;
      return add(path[j], add(mul(x, width ? w * .5 * sp(cos(t), .25) : rr * cos(t)), mul(y, width ? h * .5 * sp(sin(t), .35) : rr * sin(t))));
    }, true, loop);
    let pt = ctx.track;
    if (!loop) for (let j of [0, a - 1]) {
      if (pt) ctx.track = (p, v) => pt(p, j / (a - 1));
      grid(m, n, 1, (u, v) => {
        let [x, y] = ps[j],
          t = u * tau,
          rr = typeof r == 'function' ? r(j / (a - 1)) : r,
          w = typeof width == 'function' ? width(j / (a - 1)) : width;
        return add(path[j], mul(add(mul(x, width ? w * .5 * sp(cos(t), .25) : rr * cos(t)), mul(y, width ? h * .5 * sp(sin(t), .35) : rr * sin(t))), j ? v ? 0 : 1 : v));
      });
    }
    ctx.track = pt;
  }
  function band(m, path, w, h, x = X, steps = 5) {
    pipe(m, sample(path, steps), 0, 16, false, w, h, x);
  }
  function ribs(m, r, z, len, k, w = 2, h = 2) {
    for (let i = 0; i < k; i++) local(O, rot(0, 0, tau * i / k), () => box(m, [0, r, z], [w, h, len], .5));
  }
  const glyphs = {
    'S': '400002424404',
    'C': '40000444',
    'O': '0004444000',
    'T': '0040 2024',
    'P': '0400404202',
    'R': '0400404202 2244',
    'A': '040110304144 0242',
    'F': '040040 0232',
    'E': '40000444 0232',
    'Y': '002240 2224',
    'B': '040030413202 32433404',
    '0': '0004444000',
    '1': '112024 1434',
    '2': '004042020444',
    '3': '00404404 0242',
    '4': '000242 4044',
    '5': '400002424404',
    '6': '400004444202',
    '7': '004014',
    '8': '0004444000 0242',
    '9': '440404 4440000242',
    'I': '0020 1014 0424',
    'L': '000444',
    'D': '04003041433404',
    '-': '0242',
    'M': '0400224044',
    'K': '0004 400244',
    'V': '002440',
    'N': '04004440'
  };
  function label(m, txt, p, h, l = .078, slant = 0) {
    let unit = h / 4;
    for (let [i, k] of [...txt].entries()) for (let stroke of (glyphs[k] || '').split(' ')) {
      let pts = [];
      for (let j = 0; j < stroke.length; j += 2) {
        let x = +stroke[j],
          y = +stroke[j + 1];
        pts.push(add(p, [(i - (txt.length - 1) / 2) * 1.28 * h + (x - 2) * unit * .87 + (2 - y) * slant * unit, (2 - y) * unit, 0]));
      }
      for (let j = 1; j < pts.length; j++) {
        let a = pts[j - 1],
          b = pts[j];
        if (hypot(...sub(a, b)) > 0) pipe(m, [a, b], l * h, 6);
      }
    }
  }
  function adjust(name, p, up, label, category) {
    let q = add(p, ctx.settings.offsets[name] || O);
    ctx.handles[name] = {
      base: p,
      q,
      up,
      label,
      category
    };
    return q;
  }
  function turns(name) {
    return rot(...(ctx.settings.angles[name] || O).map(a => a * deg));
  }
  function pivot(name, up, p, r, label, category) {
    return group(name, up, adjust(name, p, up, label, category), mm(r, turns(name)));
  }
  function bolt(p, r = 2) {
    cyl('Dark', p, r, 1.4, Z, .3, 20);
    cyl('Edge', add(p, [0, 0, .72]), r * .72, .5, Z, .16, 14);
    for (let i of [-1, 1]) local(add(p, [0, 0, 1]), rot(0, 0, i * .785), () => box('Dark', O, [r, .22 * r, .21], .05));
  }
  function sectionMesh(m, rows, detail = null, n = 40, steps = 4) {
    let ls = sample(rows, steps);
    grid(m, n, ls.length - 1, (u, v, i, j) => {
      let [y, rx, rz, cz = 0, cx = 0] = ls[j],
        x = sin(u * tau) * max(.02, rx),
        z = cos(u * tau) * max(.02, rz) + cz;
      let p = [x + cx, y, z];
      return detail ? detail(p, cos(u * tau), v) : p;
    });
  }
  return {
    material,
    grid,
    local,
    ball,
    pipe,
    use,
    pivot,
    cyl,
    ring,
    sectionMesh,
    box,
    group,
    adjust,
    turns,
    lathe,
    label,
    band,
    bolt,
    ribs,
    palette
  };
}

export { createShapes };
