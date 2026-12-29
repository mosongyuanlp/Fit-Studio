import { hypot } from '../core/math.js';

function normals(a) {
  let v = a.v,
    f = a.i,
    n = new Float32Array(v.length);
  for (let i = 0; i < f.length; i += 3) {
    let u = 3 * f[i],
      t = 3 * f[i + 1],
      w = 3 * f[i + 2],
      dx = v[t] - v[u],
      dy = v[t + 1] - v[u + 1],
      dz = v[t + 2] - v[u + 2],
      ex = v[w] - v[u],
      ey = v[w + 1] - v[u + 1],
      ez = v[w + 2] - v[u + 2],
      x = dy * ez - dz * ey,
      y = dz * ex - dx * ez,
      z = dx * ey - dy * ex,
      d = 1 / (hypot(x, y, z) || 1);
    for (let l of [u, t, w]) {
      n[l] += x * d;
      n[l + 1] += y * d;
      n[l + 2] += z * d;
    }
  }
  for (let i = 0; i < n.length; i += 3) {
    let d = hypot(n[i], n[i + 1], n[i + 2]);
    if (d < .00001) {
      n[i] = 0;
      n[i + 1] = 0;
      n[i + 2] = 1;
    } else {
      n[i] /= d;
      n[i + 1] /= d;
      n[i + 2] /= d;
    }
  }
  a.n = a.analytic || n;
  a.v = new Float32Array(v);
  a.i = v.length / 3 <= 65535 ? new Uint16Array(f) : new Uint32Array(f);
}

export { normals };
