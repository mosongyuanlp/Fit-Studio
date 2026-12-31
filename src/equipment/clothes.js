import { hoodColor, itemsById } from './registry.js';
import { rainTrim, jacketFront, workBoot, workGlove, workwearColors, workwearModels } from './workwear.js';
import { I, O, PI, X, abs, add, atan2, clamp, cos, curve, max, mul, orient, rot, round, sample, sin, sp, tau, tint } from '../core/math.js';

function createClothes(ctx) {
  const {
    ball,
    box,
    cyl,
    grid,
    group,
    local,
    material,
    pipe,
    ring,
    sectionMesh,
    use
  } = ctx.shapes;
  function garmentColors(s) {
    const c=s.kit,u=c.upper;
    if (s.separateParts) {
      material('GloveTrim', c.trim, .38);
      material('BootTrim', c.trim, .38);
    }
    const models=workwearModels(s);
    workwearColors(material,s,models);
    const r=models.upper.roughness,p=models.lower.roughness;
    for (let [id, color, a] of [['PM_Suit', s.suit, r], ['PM_Panel', tint(s.suit, .82), r + .025], ['PM_Seam', tint(s.suit, u === 'haz' ? .73 : .52), r + .025], ['PM_Stitch', c.trim, .4], ['Inlay', c.trim, .38], ['Pant', c.pants, p], ['PantTrim', tint(c.pants, .68), p + .034], ['Overlay', tint(s.suit, 1.13), r], ['SuitLip', '#242b37', .42], ['MaskHood', hoodColor(s), u === 'haz' ? .415 : r], ['Piping', tint(c.trim, .84), .37]]) material(id, color, a);
  }
  function padSuit(t,slot='upper') {
    return itemsById[slot+'.'+t]?.model.padding ?? 0;
  }
  function tailor(s,thighSegments) {
    garmentColors(s);
    const models=workwearModels(s),jacket=models.upper.detail,pants=models.lower.detail;
    let c = s.kit,
      t = ctx.roots.fit,
      b = ctx.roots.body,
      h = t.u,
      k = t.k,
      w = t.ar,
      u = c.upper,
      l = c.lower,
      p = padSuit(s.variants?.upper || u),
      r = padSuit(s.variants?.lower || l,'lower'),
      hood = c.head === 'hood',
      loose = p > 6;
    function change(n, tags) {
      let data = {};
      for (let [m, d] of Object.entries(n.data)) {
        let id = tags[m] ?? m;
        if (id) data[id] = d;
      }
      n.data = data;
    }
    function move(n, fn) {
      for (let [key, d] of Object.entries(n.data)) {
        if (key === 'PM_Skin' || key === 'PM_Lid') continue;
        for (let i = 0; i < d.v.length; i += 3) {
          let [x, y, z] = fn(d.v[i], d.v[i + 1], d.v[i + 2], key);
          d.v[i] = x;
          d.v[i + 1] = y;
          d.v[i + 2] = z;
        }
      }
    }
    const bandY = (m, y, rx, rz, depth, zc = 0) => sectionMesh(m, [[-.5, .97], [-.48, 1], [-.37, 1.01], [.37, 1.01], [.48, 1], [.5, .97]].map(([a, v]) => [y + a * depth, rx * v, rz * v, zc]), null, 44, 2);
    function inflate(x, y, z) {
      let level = y / h,
        rel = clamp((350 - level) / 53, 0, 1),
        wave = loose ? (1.88 * sin(y * .141 + atan2(z, x) * 2.1) + 1.16 * sin(.217 * y + x * .027)) * clamp((142 - level) * .015, 0, 1) : 0;
      let extra = p * rel + (loose ? 9 : 1) * Math.exp(-(((level - 33) / 68) ** 2)) * rel + wave;
      return [x * (1 + extra / 135), y, z + extra * clamp(z / 68, -1, 1)];
    }
    if (u === 'tee') {
      delete b.Spine.data.PM_Seam;
      delete b.Spine.data.PM_Stitch;
      delete b.Spine.data.PM_Panel;
      delete b.Spine.data.Trim;
      delete b.Spine.data.PM_Trim;
    }
    if (p) move(b.Spine, inflate);
    function surface(a, v, extra = 1) {
      let rows = t.chestRows,
        lo = 0;
      while (lo < rows.length - 2 && rows[lo + 1][0] < v * h) lo++;
      let z = lo + (v * h - rows[lo][0]) / (rows[lo + 1][0] - rows[lo][0]),
        [y, rx, rz, zc] = curve(rows, z / (rows.length - 1)),
        q = t.contour([rx * sin(a), y, zc + rz * cos(a)], cos(a));
      return add(p ? inflate(...q) : q, [extra * sin(a), 0, extra * cos(a)]);
    }
    use(b.Spine);
    const area = (m, a0, a1, y0, y1, fn = null, dist = 1.83) => grid(m, 24, max(15, round((y1 - y0) * .358)), (a, v) => {
      let y = y0 + v * (y1 - y0);
      return surface(a0 + (a1 - a0) * a + (fn ? fn(v, a) : 0), y, dist);
    }, false);
    if (u === 'tee') {
      bandY('PM_Seam', 350 * h, t.neck * 1.235, t.neck * 1.198, 19, -6);
      let y = 247;
      for (let i = 0; i < 3; i++) pipe('Inlay', sample([surface(.56 + i * .067, y - 15, 2), surface(.61 + i * .067, y + 4, 2), surface(.67 + i * .067, y + 13, 2)]), 2.82, 8);
    }
    if (loose) {
      bandY('SuitLip', 347 * h, t.neck * 1.37, t.neck * 1.34, 26, -6);
      bandY('Overlay', 358 * h, t.neck * 1.34, t.neck * 1.33, 8, -6);
      for (let a of [-1, 1]) {
        let mid = a * .512;
        if (u !== 'dry' && jacket!=='shell') {
          area('PM_Panel', mid - .291, mid + .291, 125, 212, null, 3.9);
          area('Overlay', mid - .302, mid + .302, 193, 220, null, 6);
          for (let i of [-1, 1]) pipe('PM_Seam', Array.from({
            length: 26
          }, (_, j) => surface(mid + i * .293, 126 + j * 3.5, 5)), 1.18, 7);
          pipe('Inlay', Array.from({
            length: 22
          }, (_, j) => surface(mid - .255 + j * .024, 205, 7.39)), 1.91, 8);
        }
        if (u === 'haz') {
          area('Trim', mid - .444, mid + .444, 250, 268, null, 3);
          area('Inlay', mid - .444, mid + .444, 241, 246, null, 3);
        }
      }
      if(jacket)jacketFront(ctx,jacket,area,surface);
      if (u === 'dry' || u === 'haz') {
        let line = Array.from({
          length: 97
        }, (_, i) => {
          let q = i / 96;
          return surface(-.931 + 1.834 * q, 289 - 195 * q - 27 * q * q, 6);
        });
        pipe('Carbon', line, 6.2, 12);
        pipe('Metal', line.map(e => add(e, [0, 0, 5.54])), 1.66, 8);
        box('Trim', add(line[3], [0, 0, 5]), [17, 23, 6], 1.64, .39);
        if (u === 'dry') local(surface(.09, 235, 5), I, () => {
          cyl('SuitLip', O, 27, 15);
          ring('Inlay', [0, 0, 8], 22, 2, 3);
          cyl('Frame', [0, 0, 11], 17, 9);
          box('Carbon', [13, -14, 13], [14, 27, 12], 2.1);
        });
      }
    }
    if (['wet', 'active', 'latex'].includes(u)) for (let a of [-1, 1]) {
      let offset = v => a * (.39 - .55 * Math.sin(v * PI) + .29 * v);
      area('PM_Panel', a > 0 ? .95 : -1.41, a > 0 ? 1.41 : -.95, 9, 307, offset);
      if (u !== 'latex') area('Inlay', a > 0 ? .955 : -1.017, a > 0 ? 1.017 : -.955, 10, 302, offset, 2.5);
      if (u === 'wet') {
        area('Inlay', a > 0 ? .72 : -1.62, a > 0 ? 1.62 : -.72, 270, 311, v => a * (.33 - .81 * v));
        for (let j = 0; j < 2; j++) area('Piping', a > 0 ? 1.33 : -1.66, a > 0 ? 1.66 : -1.33, 204 + j * 12, 211 + j * 12);
      }
    }
    use(b.Pelvis);
    change(b.Pelvis, {
      PM_Panel: 'Pant',
      PM_Seam: 'PantTrim'
    });
    if (r) move(b.Pelvis, (x, y, z) => [x * (1 + r / 139), y, z * (1 + r / 121)]);
    if (['cargo', 'haz', 'dry'].includes(l)) {
      bandY('PantTrim', 184 * h, t.wx + 14 + r, t.wz + 9 + r, 31);
      box('Buckle', [0, 185 * h, t.wz + r + 10], [58, 28, 14], 4);
      for (let i of [-1, 1]) box('Trim', [i * 14, 185 * h, t.wz + r + 18], [5, 15, 3], .82);
    }
    for (let a of [-1, 1]) {
      let id = a === 1 ? 'L' : 'R',
        arm = b['Arm_' + id],
        fore = b['Elbow_' + id],
        hand = b['Hand_' + id],
        thigh = b['Thigh_' + id],
        knee = b['Knee_' + id],
        boot = b['Foot_' + id];
      function bulk(n, offset, rx, len) {
        move(n, (x, y, z) => {
          let f = 1 + (offset + (offset > 5 ? 2.16 * sin(y * .148 + .65 * atan2(x, z)) + 1.47 * cos(y * .23 + z * .039) : 0)) / rx;
          return [x * f, y, z * f];
        });
      }
      use(arm);
      if (u === 'tee') {
        change(arm, {
          PM_Suit: 'PM_Skin',
          PM_Seam: ''
        });
        change(fore, {
          PM_Panel: 'PM_Skin',
          PM_Seam: 'PM_Lid',
          PM_Stitch: ''
        });
        delete fore.data.PM_Lid;
        use(fore);
        ball('PM_Skin', O, [w * .802, w * .852, w * .862]);
        use(arm);
        sectionMesh('PM_Suit', [[-119 * k, 1.03], [-116 * k, 1.18], [-68 * k, 1.192], [-13, 1.26], [w * .5, 1.126], [w * .771, .895], [w * .912, .493], [w * .96, .005]].map(([y, f]) => [y, w * f, w * f * 1.1, -1, -a * w * .52 * clamp(y / w, 0, 1) ** 2]), null, 56, 5);
        bandY('PM_Seam', -110 * k, w * 1.19, w * 1.32, 9);
      } else {
        if (p) {
          bulk(arm, p, w, 294 * k);
          bulk(fore, p * .84, w * .83, 246 * k);
        }
        if (loose || u === 'wet') {
          bandY(u === 'haz' ? 'Trim' : 'Inlay', -107 * k, w * .993 + p + 2, w * 1.134 + p * 1.04, loose ? 18 : 9);
          bandY('PM_Seam', -126 * k, w * .98 + p, w * 1.106 + p, 6);
          if(jacket==='shell')bandY('JacketBand',-132*k,w+p+3,w*1.13+p+3,8);
          if ((u === 'jacket' && jacket!=='shell') || u === 'dry') local([a * (w + p), -68 * k, 0], orient(mul(X, a)), () => {
            box('PM_Panel', O, [61, 65, 11], 5);
            box('Inlay', [0, 7, 6.5], [34, 6, 3]);
            box('Trim', [0, -5, 6.5], [20, 3, 3]);
          });
        }
        use(fore);
        if(jacket==='canvas')ball('PM_Seam',[0,-23*k,-w*.65-p],[w*.67,w*1.32,w*.27],.73,24);
        if (loose) bandY('SuitLip', -230 * k, w * .71 + p * .72, w * .71 + p * .72, 29);
      }
      if (c.hands !== 'none') {
        change(hand, {
          PM_Skin: 'Gauntlet',
          PM_Lid: ''
        });
        move(hand, (x, y, z) => [x * 1.09, y * 1.02, z * 1.041]);
        if(models.hands.detail)workGlove(ctx,models.hands.detail,fore,hand,a,p,bandY);
        else{
          use(fore);
          let long = c.hands === 'rubber';
          sectionMesh('Gauntlet', [[-254, .52], [-245, .66], [-220, .67], [-187, .726], [-169, .816], [-157, .861], ...(long ? [[-115, .932], [-82, .994]] : [])].map(([y, v]) => [y * k, w * v + p * .95, w * v * 1.12 + p, -1]));
          bandY(s.separateParts ? 'GloveTrim' : 'Inlay', (long ? -89 : -162) * k, w * (long ? 1.015 : .864) + p, w * (long ? 1.114 : .959) + p, 7, -1);
        }
      }
      change(thigh, {
        PM_Suit: 'Pant',
        PM_Panel: 'PantTrim'
      });
      change(knee, {
        PM_Panel: 'Pant',
        PM_Seam: 'PantTrim',
        PM_Stitch: 'Inlay'
      });
      if (r) {
        bulk(thigh, r, 74, t.L);
        bulk(knee, r * .77, 52, t.B);
      }
      use(thigh);
      if(pants==='storm'){
        rainTrim(ctx,thigh.data.Pant.v,thighSegments,a);
      }else if (l === 'cargo' || l === 'dry' || l === 'haz') {
        let girth = t.hx * .458 + r;
        local([a * girth, -t.L * .416, 3], orient(mul(X, a)), () => {
          box('PantTrim', O, [111, 134, 23], 6);
          box('Pant', [0, 45, 11], [117, 49, 13], 4);
          box('Inlay', [0, 44, 18], [57, 6, 3]);
        });
        if (l === 'haz') bandY('Trim', -t.L * .688, girth * .92, girth * 1.115, 25);
      }
      if (l === 'wet' || l === 'active') {
        let r0 = t.hx * .515;
        for (let i of [0, 1]) pipe(i ? 'PantTrim' : 'Inlay', sample([[a * r0 * .955, -72, r0 * .49], [a * r0 * .87, -t.L * .38, r0 * .46], [a * r0 * .777, -t.L * .62, r0 * .36], [a * 43, -t.L * .903, 23]].map(([x, y, z]) => [x + i * a * 2, y, z - i * 6])), i ? 3 : 3.5, 8);
      }
      change(boot, {
        PM_Panel: 'FootRubber'
      });
      if(pants==='canvas'){
        use(knee);
        const kn=k**.67*t.mass**.42;
        ball('PantTrim',[0,-5,42*kn+r],[41*kn,66*kn,19*kn],.72,28);
        for(const z of [-18,0,18])box('Pant',[0,z,60*kn+r],[56*kn,9,5],2);
      }
      if(models.feet.detail)workBoot(ctx,models.feet.detail,knee,boot,a,r,bandY);
      else if (c.feet === 'high') {
        use(knee);
        let u0 = k ** .67 * t.mass ** .42;
        sectionMesh('FootRubber', [[-t.B - 18, 35, 39, 3], [-t.B + 9, 40, 49, 3], [-t.B + 74, 44, 49, -2], [-t.B * .59, 53, 61, -6], [-t.B * .36, 61, 69, -9], [-t.B * .27, 63, 71, -9]].map(([y, x, z, d]) => [y, x * u0 + r * .72, z * u0 + r * .78, d]));
        bandY('SuitLip', -t.B * .27, 64 * u0 + r * .74, 73 * u0 + r * .78, 22, -9);
        bandY(s.separateParts ? 'BootTrim' : 'Inlay', -t.B * .301, 64 * u0 + r * .74, 72 * u0 + r * .78, 5, -9);
      }
      if (c.feet === 'fins') makeFin(boot, a, k);
    }
    if (hood) makeHood(s);
  }
  function makeFin(foot, a, k) {
    use(foot);
    local([0, -52, 103], rot(-.014, a * .11, 0), () => {
      let arch = (x, u) => [(61 + 29 * u + 10 * sin(u * PI)) * x, 8 * x * x + 4 * sin(PI * u * 2.3) + 8 * u, (-24 + 433 * u - 35 * u ** 4 * (1 - x * x)) * k];
      grid('Inlay', 40, 34, (u, v) => arch(u * 2 - 1, v), false);
      for (let x of [-1, -.63, 0, .63, 1]) {
        let path = Array.from({
          length: 35
        }, (_, j) => arch(x, j / 34));
        pipe(abs(x) == 1 ? 'FootRubber' : 'SuitLip', path, v => (abs(x) == 1 ? 10 : 4.2) * (1 - .56 * v), 10);
      }
      for (let i of [-1, 1]) grid('PantTrim', 9, 27, (u, v) => add(arch(i * (.693 + .281 * u), v * .92), [0, 1.6, 0]), false);
      box('FootRubber', [0, 2, 5], [111, 27, 145], 9, .52);
      for (let i = 0; i < 3; i++) box('SuitLip', [0, 24 - i * 4, 48 + i * 18], [88, 11, 8], 2.6);
    });
  }
  function makeHood(s) {
    let root = use(group('Hood', ctx.roots.skull)),
      bulk = s.kit.upper === 'haz' ? 7 : 5;
    root.avatar = true;
    const edge = a => [76 * sp(sin(a), .8), -17 + 94 * sp(cos(a), .85), 45 + 29 * cos(a) ** 2 + 18 * max(-cos(a), 0)];
    grid('MaskHood', 96, 32, (u, v) => {
      let a = tau * u,
        w = PI * v,
        pt = edge(a),
        x = pt[0] + bulk * sin(a),
        y = pt[1] + bulk * cos(a);
      let z = pt[2];
      let list = [pt, [x * 1.02, y + 5, z - 4], [x * 1.024, y * 1.203 + 14, 11], [x * .997, y * 1.187 + 19, -40], [x * .84, y * 1.02 + 18, -82 - bulk], [x * .47, y * .63 + 12, -103 - bulk], [0, 2, -110 - bulk]];
      return curve(list, v);
    });
    let rim = Array.from({
      length: 96
    }, (_, i) => edge(tau * i / 96));
    pipe('SuitLip', rim, 5.5, 12, true);
    pipe('Inlay', rim.map(([x, y, z]) => [x * 1.068, y * 1.061, z - 3]), 2.26, 10, true);
    sectionMesh('MaskHood', [[-197, 68, 64, -4], [-178, 72, 67, -4], [-154, 66, 60, -8], [-125, 65, 62, -13], [-94, 75, 73, -13], [-72, 79, 77, -12]].map(([y, ...rest]) => [ctx.roots.fit.neckProfile.hood(y), ...rest]), null, 64);
  }
  return {
    tailor,
    garmentColors,
    padSuit
  };
}

export { createClothes };
