import { createHairSculpt } from './hair-points.js';
import { fittedHair } from '../core/defaults.js';
import { I, O, PI, X, Y, Z, abs, add, atan2, clamp, cos, cross, deg, hypot, max, min, mul, norm, rot, sample, sin, sub, tau, tint } from '../core/math.js';

function createHair(ctx) {
  const {
    ball,
    cyl,
    grid,
    local,
    material,
    pipe,
    pivot,
    ring,
    use
  } = ctx.shapes;
  function makeHair(head, s) {
    const h = s.hair,
      f = s.sex === 'F',
      cut = h.style,
      short = cut == 'sweep' || cut == 'crop',
      tied = cut === 'pony' || cut === 'bun',
      open = !tied && !short,
      bob = cut === 'bob',
      tuck = fittedHair(s),
      vol = h.volume / 54,
      fill = (tuck ? 3.2 : 9.2) * vol,
      ln = h.length / 100,
      sidepart = cut === 'sweep' ? -25 : cut === 'wave' ? -16 : 0;
    const root = use(pivot('HairRoot', head, O, I, '整头', 'hair'));
    const sculpt=createHairSculpt(ctx,h);
    let base = h.color;
    for (let [k, t, r] of [['Hair', 1, .51], ['HairB', .8, .58], ['HairA', 1.15, .48], ['HairC', 1.31, .45]]) material(k, tint(base, t), r);
    const shade = i => ['Hair', 'HairA', 'Hair', 'HairB', 'Hair', 'HairA', 'Hair', 'Hair'][abs(i) % 8],
      st = ctx.roots.cranium.row;
    const point=sculpt.cap((a, y, pad = 0) => {
      let [_, rx, rz, cz] = st(min(y, 108)),
        d = fill + 1.5 + pad,
        t = clamp((y - 55) / 53, 0, 1),
        q = d * (1 - t ** 4);
      return [(rx + q) * sin(a), y + t ** 1.38 * d, cz + (rz + q) * cos(a)];
    });
    function edge(a) {
      let b = abs(atan2(sin(a), cos(a)));
      return 53 + 5.1 * sin(4 * b) - 38 * clamp((b - .56) / .89, 0, 1) - 66 * clamp((b - 1.7) / .98, 0, 1) + 1.25 * sin(13 * a) + 3 * (tuck ? 1 : 0);
    }
    grid('Hair', 112, 34, (u, v, i, j) => {
      let a = u * tau,
        y = edge(a);
      return point(a, 108 - (108 - y) * (1 - max(0, (j - 1) / 33)) ** 1.9, j ? .39 * sin(a * 57 + v * 4) * sin(PI * v) : -(fill + 4.4));
    });
    // Elliptic tapered locks with an optional fine ridge.
    function lock(m, path, w, d, axis, accent = false) {
      const pts = sample(path, 4),
        frames = [];
      let xn = axis;
      for (let i = 0; i < pts.length; i++) {
        let z = norm(sub(pts[min(pts.length - 1, i + 1)], pts[max(0, i - 1)])),
          y = norm(cross(z, xn));
        if (hypot(...y) < .05) y = norm(cross(z, abs(z[1]) < .9 ? Y : X));
        xn = cross(y, z);
        let v = i / (pts.length - 1),
          k = (.9 + .115 * sin(PI * v)) * clamp((1 - v) * 2.22, .006, 1) ** .89 * clamp(v * 6, .012, 1) ** .66;
        frames.push([mul(xn, k * w), mul(y, k * d)]);
      }
      grid(m, 10, pts.length - 1, (u, v, i, j) => {
        let [x, y] = frames[j];
        return add(pts[j], add(mul(x, cos(tau * u)), mul(y, sin(tau * u))));
      });
      if (accent) {
        let path = pts.map((p, i) => add(p, mul(frames[i][1], -.978)));
        pipe('HairC', path, t => .05 + .33 * sin(t * PI), 5);
      }
    }
    function zone(id, center, label, fn) {
      use(pivot(id, root, center, I, label, 'hair'));
      local(mul(center, -1), I, fn);
    }
    zone('HairFront', [0, 79, 44], '刘海', () => {
      for (let a of [-1, 1]) {
        let N = cut === 'crop' ? 14 : tied ? 16 : 12;
        for (let i = 0; i < N; i++) {
          let t = i / (N - 1),
            b = a * ((tied ? .04 : .22) + t * (tied ? 1.05 : .99)),
            sp = sidepart + h.part;
          let k = cut === 'crop' ? 1 : 0;
          let aa = sp * .014 * (1 - .96 * t),
            len = tied ? 3 : cut === 'crop' ? 27 : open ? 23 : 30;
          let endy = (tuck ? 58 : 52) - (tuck ? .071 : 1) * len * (1 - .42 * t) * ln - t * t * (tuck ? 16 : 24) + h.fringe + 3 * sin(i * 2.28 + a);
          let dest = b + aa + (k ? -.15 : .02) * a,
            src = sp * .012 + a * (.055 + (k ? 1.01 : .61) * t),
            sag = tied ? 2 : 8;
          let path = [point(src, 92 - 8 * t, -4), point(.87 * src + .13 * dest, 84 - 14 * t, (tuck ? .56 : 2.7) * vol), point(.55 * src + .45 * dest, 69 - 15 * t + max(0, h.fringe * .36), (tuck ? .85 : 5) * vol), point(.25 * src + .75 * dest, endy * .56 + .44 * (64 - 18 * t), sag * .86 * vol), point(dest, endy, sag * .47 + 1)];
          if (tied) {
            let line = edge(dest) + h.fringe - 1 + (tuck ? 5 : 0) - 1.6 * sin(i);
            path = [point(dest, line - 1, -3.4), point(dest * 1.06, line + 3.5, -1), point(dest * 1.15 + .081, line * .68 + 30, .28), point(dest * 1.38 + .129, 86 - 25 * t, .32), point(dest * 1.72, 100 - 32 * t, .5), point(dest * 2.08, 105 - 35 * t, -3)];
          }
          if (cut === 'wave' || cut === 'long') {
            let short = cut === 'sweep',
              d0 = sp / 62 + a * .062,
              strand = short ? .9 : 1.17,
              d1 = dest + .21 * a;
            let high = (tuck ? 22 : 0) + h.fringe,
              depth = (tuck ? .38 : 1) * vol;
            let l = short ? 13 * ln : cut === 'wave' ? 25 * ln : 20 * ln;
            let low = 42 - l * (.47 + .67 * t) + high - t * t * (short ? 3 : 12);
            let hand = tuck ? 1.21 : 1;
            path = [point(d0, 90 + t * 10, -2), point(d0 + a * (.08 + .27 * t), 85 + 5 * t, 4 * depth), point(d0 + a * (.16 + .53 * t), 53 + 23 * t + high * .46, 8 * depth), point(d0 + a * (.31 + .77 * t), 34 + 14 * t + high * .66, 9 * depth), point(d0 + a * (.68 + .69 * t), low + 6 + 26 * t, 5 * depth), point(d0 + a * (1.06 + .65 * t) * hand, low + 17 * t, .6)];
          }
          sculpt.front(path,a,i,N,tied);
          lock(shade(i), path, (k ? 8.8 : 13.2) * (tied ? .43 : .86), tuck ? 1.91 : tied ? 1.34 : 3.9, [cos(b * .57), 0, -sin(b * .57)], i % 2 === 0);
        }
      }
    });
    for (let a of [-1, 1]) {
      let key = a === 1 ? 'L' : 'R',
        off = h['temple' + key],
        c = tuck ? 1.64 : tied ? 1.39 : 1.27;
      zone('HairSide_' + key, [a * 68, 40, 8], (a === 1 ? '左' : '右') + '鬓发', () => {
        for (let i = 0; i < 7; i++) {
          let b = c + (i - 2) * .097,
            k = tuck ? 9 : 0,
            len = tied ? i < 2 ? 31 : 19 : short ? cut == 'sweep' ? 26 : 18 : bob ? 119 : 222;
          let z = cos(b) * 93 - 4 - off,
            end = 12 - len * ln + 3 * cos(i * 3.5) + k;
          let p0 = point(a * b, 70, -5),
            p1 = point(a * b, 49, 1),
            p2 = point(a * b, 23, 2.4);
          let path = [p0, p1, p2, [a * (73 + fill), 12, z - 2], [a * (71 + fill), end, z + 2]];
          if (open) {
            let back = tuck ? 1 : 0,
              outer = 73 + fill + 4 * back;
            path = [p0, p1, p2, [a * (outer + 2), 2, z], [a * (outer + 1), -38, z - 3], [a * (outer - 3 + h.curl * .3), end * .75, z - 10 + back * -20], [a * (outer - 4 - h.curl * .34 + i * .39) + h.swing * .58, end + 9 * sin(i * 6.9), z + 5 + back * -31 - h.lift]];
          } else if (tuck || tied) path = [p0, p1, p2, point(a * b, 14, 1), [a * (68 + fill), end + 6, z - 17]];
          if (cut === 'wave') {
            let x = 75 + fill + i * .725,
              sw = h.swing * .42;
            path = [p0, p1, p2, [a * (x + 1), -7, z - 2], [a * (x - 7), -65, z + 5 - off * .16], [a * (x + 5) + sw * .32, -88 * ln, z - 8], [a * (x + 11) + sw * .56, -129 * ln, z - 31], [a * (x - 4 - h.curl * .3) + sw * .86, -156 * ln, z - 37 - h.lift * .5], [a * (x + 8 - h.curl * .47) + sw, -181 * ln + 11 * sin(i), z - 52 - h.lift]];
          }
          if (tied && !tuck && f && i === 0) {
            path = [p0, point(a * .99, 57, 1), point(a * 1.02, 24, 5), [a * 67, 4, 55 - off], [a * 62, -24, 48 - off], [a * 66, -46 * ln, 40 - off]];
          }
          sculpt.side(path,key,i,open);
          lock(shade(i + 2), path, 10.1, open ? 5.2 : 2.45, Z, i % 3 == 0);
        }
      });
    }
    zone('HairBack', [0, 53, -75], '后发', () => {
      for (let i = 0; i <= 28; i++) {
        let q = (i - 14) / 14,
          a = q * 1.54 + PI;
        let y = edge(a),
          end = -(bob ? 121 : cut === 'wave' ? 197 : 275) * ln + 6 * cos(i * 4) + q * q * 17,
          z = cos(a) * 95;
        let path = [point(a, 95, -4), point(a, 74, 1), point(a, 44, 1.6), point(a, y + 7, 2), point(a, y - (short ? 8 * ln : 2), 1)];
        if (tied) path = [point(a, y, -2), point(a, (y + 45) * .5, 1), point(a, 49, 1.6), point(PI + q, 68, 1.2), point(PI + .4 * q, 67, 1)];
        if (open) {
          let x = sin(a) * (75 + fill);
          path = [point(a, 92, -4), point(a, 64, 1.45), point(a, 26, 2), [x, -23, z - fill - 10], [x * 1.02, -78 * ln, z - fill - 13], [x * 1.05 + h.swing * .4, end * .71, z - fill - 15 - h.lift * .4], [x * .957 + h.swing, end - 9 * sin(i * 1.43), z - fill - 21 - h.lift + h.curl * .58 + 4 * cos(i)]];
        }
        sculpt.back(path,i,open,tied);
        lock(shade(i + 1), path, open ? 9.2 : 8.7, open ? 6.33 : tuck ? 1.72 : 2.31, [cos(a), 0, -sin(a)], i % 3 == 1);
      }
    });
    if (tied) {
      let p = [0, 62 + h.tie + (tuck ? 10 : 0), -82 - fill + .39 * h.tie];
      use(pivot('HairTail', root, p, rot(-h.lift * deg, 0, h.swing * deg), cut === 'bun' ? '发髻' : '马尾', 'hair'));
      ball('HairB', [0, 0, -9], [24, 25, 23]);
      cyl('PM_Seam', [0, 0, -22], 22, 13, Z, 2);
      ring('PM_Trim', [0, 0, -23], 22.4, 2, 2.6, Z, 44);
      if (cut === 'bun') {
        let r = (33 + 7 * vol) * ln ** .45;
        const shift=sculpt.bun();
        ball('Hair', add([0, 3, -40],shift), [r * 1.03, r, r * .86]);
        for (let i = 0; i < 19; i++) {
          let b = tau * i / 19;
          let path = Array.from({
            length: 10
          }, (_, j) => {
            let w = (j - .5) * PI / 8;
            return [r * sin(w) * sin(b + w * .59), 3 + r * sin(w) * cos(b + w * .59), -40 + r * .85 * cos(w)];
          });
          lock(shade(i), path.map(p=>add(p,shift)), .185 * r, .102 * r, [cos(b), -sin(b), 0], i % 3 === 0);
        }
      } else for (let i = 0; i < 22; i++) {
        let a = i * tau / 22,
          q = sin(a),
          u = cos(a),
          l = (214 + 24 * cos(i * 5.1) + 17 * q) * ln;
        const path=[[q * 10, u * 14, -19], [q * 16, 7 + u * 13, -39], [q * 22, -4 + u * 16, -64], [q * 23, -l * .28, -77 - u * 21], [q * 19 + 5, -l * .6, -76 - u * 23], [q * 17 + .41 * h.curl, -l * .84, -80 - u * 19], [q * 12 - 4, -l, -82 - u * 12 - h.curl]];
        lock(shade(i), sculpt.tail(path,i), 10, 6.3, [cos(a), -sin(a), 0], i % 3 == 1);
      }
    }
  }
  return {
    makeHair
  };
}

export { createHair };
