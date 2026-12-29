import { O, PI, abs, add, clamp, cos, curve, max, min, mix, rot, sample, sin, sqrt, tau } from '../core/math.js';
import { normals } from '../geometry/normals.js';

function createFace(ctx) {
  const {
    ball,
    grid,
    local,
    pipe
  } = ctx.shapes;
  function cranial(f) {
    const source = [[-111, .1, 1, 58], [-108, 13, 18, 49], [-103, 24, 34, 39], [-95, 34, 48, 29], [-82, 45, 59, 22], [-69, 53, 66, 16], [-53, 59, 73, 10], [-34, 65, 82, 4], [-17, 69, 86, 1], [0, 70, 90, -3], [16, 71, 93, -4], [43, 72, 88, -7], [69, 65, 78, -8], [90, 49, 61, -9], [104, 25, 34, -8], [108, .15, .2, -7]].map(([y, x, d, z]) => [y, x * (f ? .983 : 1.008) * (1 + (f ? -.073 : .107) * Math.exp(-(((y + 83) / 29) ** 2))), d, z]);
    const rows = sample(source, 8),
      sections = [];
    for (let i = 0, j = 0; i <= 219; i++) {
      let y = i - 111;
      while (j < rows.length - 2 && rows[j + 1][0] < y) j++;
      sections.push(mix(rows[j], rows[j + 1], clamp((y - rows[j][0]) / (rows[j + 1][0] - rows[j][0]), 0, 1)));
    }
    function row(y) {
      return curve(sections, clamp(((y < 0 ? y / (f ? .89 : .948) : y) + 111) / 219, 0, 1));
    }
    function front(x, y, r = row(y)) {
      let [_, rx, rz, z0] = r,
        X = abs(x),
        c = sqrt(max(0, 1 - (x / rx) ** 2)),
        ga = (a, b, s, t) => Math.exp(-(((X - a) / s) ** 2 + ((y - b) / t) ** 2));
      let planes = (f ? 1.83 : 3.5) * ga(30, 13, 25, 12) - 4.36 * ga(30, -1, 21, 12) + 5.16 * ga(38, -24, 24, 21) + 3.67 * ga(0, -58, 36, 16) + 2.08 * ga(0, -90, 21, 13) - 1.39 * ga(0, -72, 15, 8) - .89 * ga(55, -55, 18, 18) + .8 * ga(5, -48, 3, 7) + (f ? 8.5 : 11.8) * ga(0, -18, 9.1, 23) + (f ? 10.7 : 12.5) * ga(0, -31, 8.6, 8.15) + (f ? 4.4 : 6.6) * ga(9.6, -35, 5.5, 5.3) + 3.2 * ga(0, -39, 3.7, 4.8);
      return z0 + rz * c + c * planes;
    }
    return {
      row,
      front
    };
  }
  function makeHead(f, s) {
    const {
      row,
      front
    } = ctx.roots.cranium = cranial(f);
    grid('PM_Skin', 152, 142, (u, v) => {
      let height = 111 * (f ? .89 : .948),
        y = (108 + height) * v - height,
        r = row(y),
        a = (u - .5) * tau,
        x = r[1] * sin(a);
      return [x, y, cos(a) >= 0 ? front(x, y, r) : r[3] + r[2] * cos(a)];
    });
    let eyeColor = '#504039';
    for (let a of [-1, 1]) {
      const pt = (x, y, offset = 0) => [a * x, y, front(x, y) + offset];
      let ear = [a * (f ? 66.1 : 68.1), -17, -3];
      local(ear, rot(0, a * .24, a * -.16), () => {
        ball('PM_Skin', O, [10, 27, 15], .92, 30);
        ball('PM_Lid', [a * 7.7, 1.3, .5], [3.4, 18, 10]);
        pipe('PM_Skin', sample([[a * 6, -16, -5], [a * 8, -4, -11], [a * 9, 14, -11], [a * 8.1, 21, -4], [a * 7.1, 20, 5], [a * 7, 11, 9], [a * 9, 7, 6]]), 2.44, 10);
        pipe('PM_Skin', sample([[a * 10, -8, 4], [a * 10, -4, -3], [a * 10, 7, -4], [a * 10, 11, 1]]), 2, 10);
        ball('PM_Detail', [a * 10.35, -2, 4], [1.39, 6, 3.66]);
        ball('PM_Skin', [a * 10.06, -6, 7], [2.46, 4.9, 4.24]);
      });
      let xx = 7.01,
        yy = f ? -33.1 : -35.6;
      grid('PM_Detail', 28, 3, (u, v) => {
        let x = xx + 2.86 * cos(tau * u) * v,
          y = yy + 1.01 * sin(tau * u) * v + .11 * (x - xx);
        return pt(x, y, .34);
      }, true, false, a > 0);
      let eyeW = f ? 16.56 : 15.22,
        hu = f ? 7.12 : 5.43,
        hd = f ? 5.51 : 4.27;
      const edges = x => {
        let t = clamp((x - 30.5) / eyeW, -1, 1),
          b = (1 - t * t) ** .878;
        return [1.51 * t + hu * b * (1 + .14 * t), 1.51 * t - hd * b * (1 - .14 * t)];
      };
      function eyePoint(x, y, o = 0) {
        let [l, r] = edges(x),
          t = clamp((x - 30.5) / eyeW, -1, 1);
        return pt(x, y, .21 + o + (1 - t * t) * (2.21 + 2.57 * (1 - min(1, ((y - .35) / 7.8) ** 2))));
      }
      grid('PM_Sclera', 44, 14, (u, v) => {
        let x = 30.5 + eyeW * (2 * u - 1),
          [hi, lo] = edges(x);
        return eyePoint(x, lo + (hi - lo) * v);
      }, false, false, a < 0);
      function iris(m, rad, shift, h = 0, d = 0) {
        grid(m, 40, 7, (u, v) => {
          let x = 29.4 + h + rad * v * cos(tau * u),
            y = .78 + d + rad * v * sin(tau * u),
            [hi, lo] = edges(x);
          return eyePoint(x, clamp(y, lo, hi), shift);
        }, true, false, a > 0);
      }
      let R = f ? 7.63 : 6.34;
      iris('PM_Liners', R, .17);
      iris('PM_Iris', R * .89, .34);
      iris('PM_Honey', R * .708, .47, 0, -.56);
      iris('PM_Pupil', R * .567, .59);
      iris('White', 1.54, .81, -2.7 * a, 2.05);
      iris('White', .74, .92, a * 2.48, -1.65);
      for (let j of [0, 1]) {
        let ar = Array.from({
          length: 36
        }, (_, i) => {
          let x = 30.5 + eyeW * (2 * i / 35 - 1);
          return eyePoint(x, edges(x)[j], .67);
        });
        pipe(j ? 'PM_Lid' : 'PM_Liners', ar, t => (j ? .62 : f ? 1.17 : .79) * (.31 + .86 * sin(t * PI)), 9);
        grid('PM_Skin', 35, 10, (u, v, i) => {
          let [x, y, z] = ar[i],
            w = sin(PI * u) ** .71;
          y += (j ? -1 : 1) * v * 8 * w;
          return [x, y, mix([z - .2], [front(x, y) - .36], v)[0] + 1.09 * w * sin(PI * v)];
        }, false, false, j === 1 === a > 0);
      }
      let crease = Array.from({
        length: 23
      }, (_, i) => {
        let t = i / 22,
          x = 18 + 26 * t,
          y = edges(x)[0] + sin(t * PI) * 2.8 + 1.22;
        return eyePoint(x, y, .82);
      });
      pipe('PM_Lid', crease, t => .39 * sin(PI * t) + .06, 7);
      if (f) for (let i = 0; i < 7; i++) {
        let t = i / 6,
          x = 40.7 + t * 5.65,
          y = edges(x)[0],
          p = eyePoint(x, y, 1);
        pipe('PM_Liners', sample([p, add(p, [a * 1.14, 1.11, 1.2]), add(p, [a * (2.41 + t * 1.71), 2.07, 1.97])], 3), k => .58 * (1 - k) + .01, 6);
      }
      let brow = sample(f ? [[13, 15.2], [20, 17.29], [29, 19.29], [39, 19.41], [45, 18.1], [52, 14]] : [[13, 14.5], [22, 15.3], [31, 17.1], [40, 17.5], [45, 16.6], [51, 13.3]], 6);
      grid('PM_Eye', brow.length - 1, 6, (u, v, i) => {
        let [x, y] = brow[i];
        y += (v - .5) * (f ? 3.44 : 5.42) * (.45 + .64 * sin((.11 + u * .92) * PI)) * (1 - u ** 4);
        return pt(x, y, .55 + .33 * sin(v * PI));
      }, false, false, a < 0);
    }
    function lip(u) {
      let t = 2 * u - 1;
      return [t * (f ? 21.23 : 23.4), (f ? -52.5 : -56.8) + (f ? 3.13 : .88) * t * t - .64 * Math.exp(-(t * t / .033)), 1 - t * t];
    }
    for (let a of [-1, 1]) {
      grid(a > 0 ? 'PM_Lip' : 'PM_Gloss', 56, 9, (u, v) => {
        let [x, y, b] = lip(u),
          ht = (a > 0 ? 3.95 + 1.57 * Math.exp(-(((abs(x) - 5) / 3.8) ** 2)) : 5.9) * b;
        y += a * v * ht;
        return [x, y, front(x, y) + b * (2.3 * (1 - v) + 1.9 * sin(PI * v)) + .24];
      }, false, false, a < 0);
    }
    pipe('PM_Mouth', Array.from({
      length: 37
    }, (_, i) => {
      let [x, y, b] = lip(i / 36);
      return [x, y, front(x, y) + 2.43 * b + .41];
    }), t => .12 + .46 * sin(PI * t), 9);
  }

  // Reuse local-space vertices, but keep transforms and the export buffers independent.
  const faces = new Map();
  function cachedFace(f, s) {
    if (!faces.has(f)) {
      makeHead(f, s);
      for (let d of Object.values(ctx.g.data)) normals(d);
      faces.set(f, [ctx.g.data, ctx.roots.cranium]);
    } else [ctx.g.data, ctx.roots.cranium] = faces.get(f);
  }
  return {
    cachedFace
  };
}

export { createFace };
