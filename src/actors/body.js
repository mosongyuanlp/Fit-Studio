import { autoFigure, chestBase, circumference, fitSection, hipBase, measurements } from './measurements.js';
import { I, O, PI, Y, abs, add, clamp, cos, deg, max, min, mul, orient, rot, sample, sin, sqrt, tau } from '../core/math.js';
import { neckProfile } from './neck.js';
import { preset } from './poses.js';

function createBody(ctx) {
  const {
    bodyMaterial
  } = ctx.skin;
  const {
    ball,
    box,
    cyl,
    group,
    local,
    pipe,
    ring,
    sectionMesh,
    use
  } = ctx.shapes;
  const {
    cachedFace
  } = ctx.face;
  const {
    makeHair
  } = ctx.hair;
  const {
    tailor
  } = ctx.clothes;
  function makeBody(s) {
    const thighSegments=40;
    bodyMaterial(s);
    let f = s.sex == 'F',
      h = s.height * 10,
      k = h / 1700,
      u = 1 + (k - 1) * .84,
      base = measurements(s.sex),
      buildMass = clamp(s.weight / base.weight / (s.height / base.height) ** 2, .59, 2.34),
      mass = buildMass ** .5,
      headK = 1 + .21 * (k - 1) + .033 * (mass - 1),
      sh = s.shoulders * 5,
      ar = (f ? 38 : 47) * k ** .42 * mass ** .66,
      ax = sh - ar * 1.041,
      ws = -533 * u,
      hs = -742 * u,
      sy = -247 * u,
      neckRig = neckProfile(s.shape, u, headK),
      leg = (h - 108 * headK + hs - 69 + neckRig.legAdjustment) / cos(3 * deg),
      L = leg * .515,
      B = leg - L,
      neck = (f ? 39 : 49) * headK * mass ** .43;
    let body = ctx.roots.body = {},
      rest = preset(s.stance, s.side),
      joint = (id, par, p) => {
        let a = s.joints[id] || rest[id],
          n = group(id, par, p, rot(...a.map(x => x * deg)));
        n.joint = true;
        body[id] = n;
        return use(n);
      };
    let hip = joint('Pelvis', null, [0, hs, 0]),
      spine = joint('Spine', hip, [0, ws - hs, 0]);
    // The rib cage is independent of the full bust. Only the anterior surface is solved.
    // A separate posterior surface is solved for the hip measurement.
    let ga = (d, w) => Math.exp(-((d / w) ** 2)),
      auto = autoFigure(s),
      shape = s.shape;
    const rib = chestBase(s),
      seat = hipBase(s);
    let cy = 182 + shape.level,
      metric = 128,
      waistM = fitSection(s.waistCm, .727 + .088 * (mass - 1), 0, 0, p => p),
      wx = waistM.x,
      wz = waistM.z;
    const thorax = fitSection(rib, (f ? .742 : .751) + .04 * (mass - 1), cy * u, 0, p => p),
      baseHip = fitSection(seat, (f ? .722 : .716) + .042 * (mass - 1), 19 * u, -4, p => p);
    let bx = thorax.x,
      bz = thorax.z,
      hx = baseHip.x,
      hz = baseHip.z;
    const feather = (x, l, h) => {
      let w = clamp((x - l) / (h - l), 0, 1);
      return w * w * (3 - 2 * w);
    };
    function frontControl([x, y, z], c, q) {
      if (c < .00001) return [x, y, z];
      let t = y / u,
        d = t - cy,
        X = abs(x),
        r = bx / 142;
      let gap = clamp((f ? 55 : 62) * r + shape.gap, 32, 90),
        trans = clamp(shape.round / 100, .7, 1.45);
      let half = (f ? 52 : 83) * r * trans,
        dx = ga(Math.sqrt(x * x + 48) - gap, half),
        merge = ga(x, half * 1.04);
      let center = (f ? .288 : .46) * merge;
      let blend = clamp(1 - feather(X / bx, .65, 1), 0, 1);
      let lift = (f ? .92 : .9) * dx + center;
      let win = feather(d, -111, -70) * (1 - feather(d, 92, 136));
      let size = clamp(q / 72, .2, 1.38),
        rad = u ** .2 * (d < 0 ? f ? 48 + size * 22 : 63 : f ? 69 + size * 18 : 78) * trans ** .48;
      let proj = lift * Math.exp(-((abs(d) / rad) ** (f ? d < 0 ? 3.11 : 2.32 : 2.65)));
      let spread = q * (f ? .369 : .352) * ga(X - bx * .79, bx * .45) * ga(d, 75) * min(1, sqrt(c) * 1.47) * Math.tanh(x / 33);
      let web = 1 - .02 * ga(x, 17) * ga(d + 21, 31);
      let addZ = feather(c, 0, .27) * q * (proj * web + .226 * ga(x, bx) * ga(d, 81)) * blend ** .61 * win;
      return [x + spread * win, y, z + addZ + 2.25 * ga(x, 48) * ga(t - 67, 41) * feather(t, 18, 46)];
    }
    function rearControl([x, y, z], c, q) {
      if (c >= 0) return [x, y, z];
      let t = y / u,
        dy = t - 19;
      let b = -c,
        k = ga(dy, 68) * feather(t, -74, -18) * (1 - feather(t, 110, 185));
      let push = (.48 + .72 * ga(abs(x) - hx * .44, hx * .48) - .074 * ga(x, 13)) * b ** .76 * k;
      return [x + q * .25 * Math.sqrt(b) * (x / hx) * k, y, z - q * push];
    }
    function solve(m, fn, goal) {
      let base = m.points,
        cc = base.map((_, i) => cos(tau * i / metric)),
        a = 0,
        b = 435;
      let profile = q => base.map((p, i) => fn(p, cc[i], q));
      for (let j = 0; j < 23; j++) {
        let q = (a + b) * .5;
        if (circumference(profile(q)) < 10 * goal) a = q;else b = q;
      }
      let q = (a + b) * .5;
      return {
        points: profile(q),
        q
      };
    }
    let chestM = solve(thorax, frontControl, s.bust),
      hipM = solve(baseHip, rearControl, s.hips);
    const bot = (p, c) => rearControl(p, c, hipM.q),
      contour = (p, c) => frontControl(p, c, chestM.q);
    let front = max(...chestM.points.map(p => p[2]));
    ctx.roots.fit = {
      neckProfile: neckRig,
      u,
      k,
      sh,
      ax,
      bx,
      bz,
      hx,
      hz,
      wx,
      wz,
      cy,
      back: max(wz, bz) + 26,
      front,
      headK,
      L,
      B,
      ar,
      neck,
      hs,
      ws,
      sy,
      mass,
      rib,
      seat,
      measurement: {
        bust: [spine, chestM.points],
        waistCm: [spine, waistM.points],
        hips: [hip, hipM.points]
      }
    };
    let pelvisRows = [[-78, .2, .3, 6], [-57, hx * .58, hz * .729, 1], [-22, hx * .929, hz * .963, -4], [19, hx, hz, -4], [51, hx * .992, hz * .997, -4], [82, hx * .963, hz * .971, -3], [131, .714 * hx + .286 * wx, .738 * hz + .262 * wz, 1], [160, .32 * hx + .68 * wx, wz * 1.044, 1], [184, wx * 1.032, wz * 1.01, 0], [209, wx * .998, wz * .999, 0], [212, wx * .89, wz * .87, 0], [222, .1, .1, 0]];
    use(hip);
    sectionMesh('PM_Panel', pelvisRows.map(([y, ...v]) => [y * u, ...v]), bot, metric, 6);
    sectionMesh('PM_Seam', [[182, wx * 1.02, wz, 0], [183, wx * 1.051, wz * 1.038, 0], [190, wx * 1.043, wz * 1.038, 0], [199, wx * 1.026, wz * 1.026, 0], [201, wx, wz, 0]].map(([y, ...v]) => [y * u, ...v]), null, 64);
    use(spine);
    let chest = [[-28, .1, .1, 0], [-18, .88 * wx, .9 * wz, 0], [-5, wx * .996, wz * .999, 0], [0, wx, wz, 0], [23, wx + (bx - wx) * .06, wz + (bz - wz) * .034, 0], [65, wx + (bx - wx) * .405, wz + (bz - wz) * .39, 0], [107, .81 * bx + .19 * wx, .78 * bz + .22 * wz, 0], [133, .945 * bx + .055 * wx, .947 * bz + .053 * wz, 0], [cy, bx, bz, 0], [222, bx * .998, bz * .975, -.32], [247, ax * .3 + bx * .681, bz * .935, -2], [271, ax * .602 + bx * .383, bz * .88, -3], [294, ax * 1.069, bz * .781, -4], [310, ax * 1.014, bz * .743, -5], [325, ax * .843, bz * .649, -4], [339, neck * 1.755, neck * 1.32, -6], [349, neck * 1.199, neck * 1.126, -6], [360, neck * .97, neck, -6], [369, 1, 1, -6]];
    let chestRows = chest.map(([y, ...v]) => [y * u, ...v]);
    sectionMesh('PM_Suit', chestRows, contour, metric, 9);
    ctx.roots.fit.chestRows = chestRows;
    ctx.roots.fit.contour = contour;
    sectionMesh('PM_Seam', [[335, neck, neck, -6], [339, neck * 1.27, neck * 1.18, -6], [346, neck * 1.155, neck * 1.13, -6], [365, neck * 1.1, neck * 1.112, -6], [369, neck * 1.065, neck * 1.09, -6], [370, neck * .94, neck * .95, -6]].map(([y, ...v]) => [y * u, ...v]), null, 56);
    function runSeam(m, from, to, angle, rad, lift = .5) {
      let path = sample(chestRows, 12).filter(p => p[0] >= from * u && p[0] <= to * u).map(([y, rx, rz, cz]) => {
        let a = angle(y / u);
        return add(contour([rx * sin(a), y, cz + rz * cos(a)], cos(a)), [lift * sin(a), 0, lift * cos(a)]);
      });
      pipe(m, path, rad, 7);
      return path;
    }
    runSeam('PM_Seam', 47, 340, () => 0, 2.9, .2);
    let up = runSeam('PM_Stitch', 47, 341, () => 0, .84, 2.97);
    box('Trim', add(up.at(-4), [0, -3, 2]), [6, 12, 2], .7);
    box('PM_Trim', add(up.at(-4), [0, -7, 3]), [4, 8, 2], .8);
    for (let a of [-1, 1]) {
      runSeam('PM_Panel', 5, 333, y => a * (1.02 - .36 * ga(y - 70, 100) + .103 * ga(y - 238, 42)), 2.15, 0);
      runSeam('PM_Stitch', 5, 333, y => a * (1.06 - .36 * ga(y - 70, 100) + .103 * ga(y - 238, 42)), .58, .45);
      runSeam('PM_Seam', 8, 330, y => a * (2.42 - .39 * ga(y - 200, 87)), 1.23);
      runSeam('PM_Seam', 207, 332, y => a * (1.47 - .86 * clamp((y - 219) / 109, 0, 1)), 1.73);
    }
    let head = joint('Neck', spine, [0, neckRig.pivot - ws, -7]);
    use(spine);
    sectionMesh('PM_Skin', [[-207 * u, neck * .82, neck * .75, -5], [-181 * u, neck * 1.116, neck * 1.002, -7], [-155 * headK, neck * .977, neck * .977, -7], [-132 * headK, neck * .925, neck * .955, -6], [-104 * headK, neck * .921, neck * .99, -6], [-81 * headK, neck * .946, neck * 1.056, -8], [-60 * headK, neck * .81, neck * .942, -13], [-44 * headK, 1, 1, -16]].map(([y, ...a]) => [neckRig.skin(y) - ws, ...a]), ([x, y, z], c) => {
      let v = clamp((y + ws + 165) / (105 + neckRig.delta), 0, 1),
        muscle = ga(c - .856 + v * .71, .13) * sin(PI * v) * 1.22;
      return [x * (1 + muscle / 41), y, z + muscle * c];
    }, 84, 6);
    let skull = ctx.roots.skull = use(group('Head', head, [0, 80 * headK, 7], I.map(e => mul(e, headK))));
    cachedFace(f, s);
    if (s.hair.style !== 'none' && s.kit.head !== 'hood') makeHair(skull, s);
    for (let a of [-1, 1]) {
      let kx = a > 0 ? 'L' : 'R',
        al = 294 * k,
        fl = 246 * k,
        hand = (f ? .97 : 1.024) * k ** .62 * mass ** .12,
        w = ar;
      let upper = joint('Arm_' + kx, spine, [a * ax, sy - ws, 0]);
      sectionMesh('PM_Suit', [[-al - 26, 2, 2, 0], [-al - 10, w * .682, w * .694, 0], [-al + 22, w * .828, w * .852, -3], [-al * .6, w * .88, w, 2], [-al * .39, w * .94, w * 1.09, 3], [-al * .19, w * 1.08, w * 1.14, 0], [-4, w * 1.12, w * 1.19, -1], [w * .47, w * 1.009, w * 1.063, -2, -a * w * .105], [w * .717, w * .748, w * .81, -2, -a * w * .29], [w * .849, w * .445, w * .51, -2, -a * w * .433], [w * .911, .1, .1, -2, -a * w * .47]].map(v => [...v.slice(0, 4), v[4] || 0]), null, 56, 5);
      for (let j of [-1, 1]) {
        let path = [[.1, 1.03], [.22, 1.04], [.42, .89], [.58, .87], [.8, .74]].map(([t, r]) => [a * r * w * .92, -al * t, w * j * .35]);
        pipe('PM_Seam', sample(path), 1.81, 8);
      }
      let elbow = joint('Elbow_' + kx, upper, [0, -al, 0]);
      ball('PM_Seam', O, [w * .794, w * .89, w * .86]);
      sectionMesh('PM_Panel', [[-fl - 7, 3, 3, 0], [-fl + 1, w * .49, w * .58, 0], [-fl * .84, w * .56, w * .66, 0], [-fl * .56, w * .66, w * .82, 0], [-fl * .31, w * .84, w * .97, 0], [-fl * .16, w * .86, w * .9, 0], [-17, w * .73, w * .75, 0], [-7, w * .66, w * .69, 0], [9, 2, 2, 0]]);
      cyl('PM_Seam', [0, -fl + 9, 0], w * .585, 20, Y, 2);
      ring('PM_Stitch', [0, -fl + 9, 0], w * .598, 2.7, 2, Y, 32);
      local([a * w * .665, -fl * .43, -1], orient([a, 0, 0]), () => {
        box('PM_Seam', O, [w * .94, 52, w * .28], 2, .58);
        for (let j of [-1, 0, 1]) box('PM_Stitch', [0, j * 9, w * .15], [w * .54, 1.63, 1.52], .42);
      });
      let palm = joint('Hand_' + kx, elbow, [0, -fl, 0]);
      body['Grip_' + kx] = [palm, [-a * 50, -100 * hand, 37]];
      sectionMesh('PM_Skin', [[-102, 2, 2, 4], [-87, 14, 34, 3], [-58, 17, 40, 3], [-27, 18, 32, 0], [0, 17, 23, 0], [13, 12, 18, 0], [17, 2, 2, 0]].map(row => row.map(v => v * hand)));
      const holding=s.caseHands?.includes(kx);
      let bent = holding || (s.grip && a == s.side);
      for (let i = 0; i < 4; i++) {
        let z = 29 - 18 * i,
          le = [67, 78, 73, 55][i];
        let q = ([x, y, z]) => mul([x * a, y, z], hand);
        const curl=[[5,-73,z],[0,-91,z],[-19,-96,z-1],[-39,-84,z-2],[-42,-69,z-2],[-36,-61+(78-le)*.38,z-2]];
        let pts = (holding ? curl : [[4, -80, z], [3, -98, z], [bent ? -14 : -3, -92 - le * .44, z - 1], [bent ? -41 : -9, bent ? -110 : -88 - le * .8, z - 2], [bent ? -56 : -12, bent ? -88 : -88 - le, z - 2]]).map(q);
        pipe('PM_Skin', sample(pts, 6), t => (8.9 - t * 2.15 + .56 * cos(t * PI * 6)) * hand, 14);
        ball('PM_Skin', pts.at(-1), mul([6.68, 7, 6.6], hand), 1, 16);
        if (!bent) ball('PM_Lid', add(pts.at(-1), mul([a * 6, 3, 0], hand)), mul([1.15, 5.84, 4.57], hand), .8, 16);
      }
      const thumbPath=holding?[[-8,-23,18],[-21,-37,37],[-38,-51,42],[-48,-68,31]]:[[-8, -23, 18], [-18, -38, 37], [-26, -57, 49], [-32, -79, 49]];
      let thumb = thumbPath.map(([x, y, z]) => mul([a * x, y, z], hand));
      pipe('PM_Skin', sample(thumb), t => hand * (14 - 5 * t), 12);
      ball('PM_Skin', thumb.at(-1), [9, 10, 9], 1, 14);
      let tr = hx * .515,
        thigh = joint('Thigh_' + kx, hip, [a * hx * .499, 0, -2]);
      sectionMesh('PM_Suit', [[-L - 29, 1, 1, 0], [-L - 12, 38 * k ** .62, 39 * mass ** .31, 5], [-L + 25, 46 * k ** .65 * mass ** .45, 50 * k ** .65 * mass ** .45, 3], [-L * .74, tr * .72, tr * .84, 2], [-L * .48, tr * .84, tr * 1.08, 1], [-L * .25, tr * .96, tr * 1.22, -3], [-L * .08, tr * 1.01, tr * 1.28, -6], [17, tr * .97, tr * 1.17, -6], [53, tr * .71, tr * .9, -5], [72, 2, 2, 0]],null,thighSegments);
      pipe('PM_Panel', sample([[a * tr * .93, -L * .11, -4], [a * tr * .947, -L * .25, 2], [a * .844 * tr, -L * .48, 3], [a * .72 * tr, -L * .74, -.2], [a * 45 * mass ** .42, -L + 37, 0]]), 2.24, 9);
      let knee = joint('Knee_' + kx, thigh, [0, -L, 0]);
      let kn = k ** .67 * mass ** .42;
      ball('PM_Seam', O, mul([45, 47, 50], kn));
      sectionMesh('PM_Panel', [[-B - 9, 1, 1, 0], [-B, 29, 33, -3], [-B * .85, 30, 34, -4], [-B * .65, 35, 43, -6], [-B * .41, 47, 57, -10], [-B * .28, 53, 62, -8], [-B * .15, 49, 55, -4], [-18, 44, 47, 0], [-8, 5, 5, 0]].map(([y, x, z, d]) => [y, x * kn, z * kn, d]));
      local([0, -7, 42 * kn], rot(.094, 0, 0), () => {
        ball('PM_Panel', O, mul([34, 42, 13], kn), .78, 32);
        for (let j of [-1, 1]) pipe('PM_Seam', sample([[-23, 22 * j, 9], [0, 25 * j, 11.2], [23, 22 * j, 9]].map(p => mul(p, kn))), 1.13, 8);
      });
      for (let i = 0; i < 2; i++) cyl('PM_Seam', [0, -B + 27 + i * 10, -3], 33 * kn, 7, Y, 1.5, 32);
      let foot = joint('Foot_' + kx, knee, [0, -B, 0]);
      ball('PM_Sole', O, [31, 36, 35]);
      let sz = hand * .97;
      sectionMesh('PM_Panel', [[-62, 2, 2, 65], [-59, 43, 114, 67], [-49, 46, 123, 68], [-30, 47, 121, 67], [-17, 44, 103, 51], [1, 36, 66, 23], [26, 31, 40, 0], [36, 2, 2, -3]].map(([y, x, z, w]) => [y, x * sz, z * sz, w * sz]));
      sectionMesh('PM_Sole', [[-69, 2, 2, 68], [-68, 42, 115, 68], [-64, 47, 123, 67], [-53, 48, 124, 67], [-50, 41, 112, 67]].map(([y, x, z, w]) => [y, x * sz, z * sz, w * sz]));
      for (let i = 0; i < 4; i++) {
        let z = 43 + 16 * i,
          y = 9 - 7.12 * i;
        pipe('PM_Seam', sample([[-24 * sz, y - 6, (z - 5) * sz], [0, y + 2, z * sz], [24 * sz, y - 6, (z + 5) * sz]]), 1.7, 8);
      }
    }
    for (let n of ctx.nodes) n.avatar = true;
    tailor(s,thighSegments);
  }
  return {
    makeBody
  };
}

export { createBody };
