

const {
    sin,
    cos,
    PI,
    sqrt,
    hypot,
    abs,
    pow,
    max,
    min,
    round,
    sign,
    atan2
  } = Math,
  tau = 2 * PI,
  deg = PI / 180,
  X = [1, 0, 0],
  Y = [0, 1, 0],
  Z = [0, 0, 1],
  O = [0, 0, 0],
  I = [X, Y, Z],
  add = (a, b) => a.map((v, i) => v + b[i]),
  sub = (a, b) => a.map((v, i) => v - b[i]),
  mul = (a, b) => a.map(v => v * b),
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross = ([a, b, c], [d, e, f]) => [b * f - c * e, c * d - a * f, a * e - b * d],
  norm = a => mul(a, 1 / (hypot(...a) || 1)),
  mix = (a, b, t) => add(a, mul(sub(b, a), t)),
  sp = (x, p) => sign(x) * pow(abs(x), p),
  clamp = (x, l, h) => min(h, max(l, x)),
  mv = (m, v) => [0, 1, 2].map(i => m[0][i] * v[0] + m[1][i] * v[1] + m[2][i] * v[2]),
  mm = (a, b) => b.map(x => mv(a, x)),
  rot = (x, y, z) => mm([[1, 0, 0], [0, cos(x), sin(x)], [0, -sin(x), cos(x)]], mm([[cos(y), 0, -sin(y)], Y, [sin(y), 0, cos(y)]], [[cos(z), sin(z), 0], [-sin(z), cos(z), 0], Z])),
  orient = (v, b = Y) => {
    let z = norm(v),
      x = norm(cross(abs(dot(z, b)) > .999 ? Z : b, z));
    return [x, cross(z, x), z];
  },
  xf = (p = O, r = I) => ({
    p,
    r
  }),
  at = (a, p) => add(a.p, mv(a.r, p)),
  compose = (a, b) => xf(at(a, b.p), mm(a.r, b.r)),
  world = g => g.up ? compose(world(g.up), g.t) : g.t,
  curve = (a, t, loop = false) => {
    let n = a.length,
      u = t * (loop ? n : n - 1),
      k = Math.floor(u),
      f = u - k,
      h = i => a[loop ? (n + i) % n : clamp(i, 0, n - 1)],
      p = h(k - 1),
      q = h(k),
      r = h(k + 1),
      s = h(k + 2);
    return q.map((x, i) => x + .5 * f * (r[i] - p[i] + f * (2 * p[i] - 5 * x + 4 * r[i] - s[i] + f * (3 * x - p[i] - 3 * r[i] + s[i]))));
  },
  sample = (pts, m = 6, loop = false) => Array.from({
    length: (pts.length - (loop ? 0 : 1)) * m + (loop ? 0 : 1)
  }, (_, i) => curve(pts, i / ((pts.length - (loop ? 0 : 1)) * m), loop));
const colorRgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255);
function tint(c, k, p = [1, 1, 1]) {
  return '#' + colorRgb(c).map((v, i) => clamp(round(255 * v * k * p[i]), 0, 255).toString(16).padStart(2, '0')).join('');
}
function inv3(m) {
  let d = dot(m[0], cross(m[1], m[2]));
  let rows = m.map((v, i) => mul(cross(m[(i + 1) % 3], m[(i + 2) % 3]), 1 / d));
  return rows.map((v, i) => rows.map(q => q[i]));
}
function inverse(t) {
  let r = inv3(t.r);
  return xf(mv(r, mul(t.p, -1)), r);
}
function matrix4(t) {
  return [...t.r.flatMap(v => [...v, 0]), ...mul(t.p, .001), 1];
}

export { clamp, max, min, round, hypot, sub, sin, cos, PI, tau, abs, xf, O, mul, compose, at, dot, cross, mix, I, Z, orient, sp, X, norm, Y, add, sample, rot, deg, mm, tint, curve, sqrt, atan2, sign, inv3, world, mv, inverse, colorRgb, matrix4 };
