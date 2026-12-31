import { O, abs, at, clamp, compose, cross, dot, max, min, mix, mul, round, sub, xf } from '../core/math.js';
import { normals } from '../geometry/normals.js';

function need(ok, msg = '模型格式不受支持，或网格数据不完整') {
  if (!ok) throw Error(msg);
}
function assetOf(buffer, label, rawStock = false) {
  let bytes = new Uint8Array(buffer),
    dv = new DataView(buffer),
    decoder = new TextDecoder(),
    parts = [],
    count = 0,
    total = 0;
  need(buffer.byteLength <= 24000000 && buffer.byteLength > 12, '请选择小于 24 MB 的模型');
  function part(v, i, mat = {}) {
    need(v.length && v.length % 3 === 0 && i.length && i.length % 3 === 0 && v.every(x => Number.isFinite(x) && abs(x) < 1e9) && i.every(x => Number.isInteger(x) && x >= 0 && x < v.length / 3));
    count += i.length / 3;
    total += v.length / 3;
    need(count <= 520000 && total <= 640000 && parts.length < 600, '请先简化网格，单件上限为 52 万三角面');
    let c = mat.baseColorFactor || [.32, .37, .44, 1],
      color = '#' + c.slice(0, 3).map(v => clamp(round(255 * (v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055)), 0, 255).toString(16).padStart(2, '0')).join('');
    let d = {
      v,
      i,
      w: [],
      color,
      rough: mat.roughnessFactor ?? .46,
      metal: mat.metallicFactor ?? .06,
      alpha: c[3] ?? 1
    };
    normals(d);
    parts.push(d);
  }
  if (dv.getUint32(0, true) == 0x46546c67) {
    let u = i => dv.getUint32(i, true);
    need(u(4) == 2 && u(16) == 0x4e4f534a);
    let doc = JSON.parse(decoder.decode(bytes.subarray(20, 20 + u(12)))),
      bin = 28 + u(12);
    need(u(bin - 4) == 0x004e4942, '请导出嵌入网格的 GLB 2.0');
    function read(id, n) {
      let a = doc.accessors[id],
        b = doc.bufferViews[a.bufferView],
        method = {
          5121: 'getUint8',
          5123: 'getUint16',
          5125: 'getUint32',
          5126: 'getFloat32'
        }[a.componentType],
        size = method == 'getUint8' ? 1 : method == 'getUint16' ? 2 : 4;
      need(!a.sparse && method && b.buffer == 0 && a.type == (n === 3 ? 'VEC3' : 'SCALAR') && a.count < 1600000 && !b.extensions?.EXT_meshopt_compression, '只支持未压缩的 GLB 三角网格');
      let off = bin + (b.byteOffset || 0) + (a.byteOffset || 0),
        step = b.byteStride || size * n,
        arr = [];
      need(off >= bin && off + (a.count - 1) * step + size * n <= bytes.length);
      for (let i = 0; i < a.count; i++) for (let j = 0; j < n; j++) arr.push(dv[method](off + i * step + size * j, true));
      return arr;
    }
    function transform(n) {
      let m = n.matrix;
      if (m) return xf(m.slice(12, 15), [0, 4, 8].map(i => m.slice(i, i + 3)));
      let [x, y, z, w] = n.rotation || [0, 0, 0, 1],
        s = n.scale || [1, 1, 1];
      return xf(n.translation || O, [[1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)], [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)], [2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)]].map((v, i) => mul(v, s[i])));
    }
    let seen = new Set();
    function walk(k, par, depth) {
      need(!seen.has(k) && depth < 128);
      seen.add(k);
      let n = doc.nodes[k],
        t = compose(par, rawStock && label === "sas" ? xf(n.translation || O) : transform(n));
      need(n.skin == null, '请把绑定模型先烘焙成静态 GLB 或 OBJ');
      if (n.mesh != null) for (let p of doc.meshes[n.mesh].primitives) {
        need(!p.extensions?.KHR_draco_mesh_compression && (p.mode ?? 4) == 4, '只支持未压缩的 GLB 三角网格');
        let pos = read(p.attributes.POSITION, 3),
          ix = p.indices == null ? Array.from({
            length: pos.length / 3
          }, (_, i) => i) : read(p.indices, 1),
          v = [];
        for (let i = 0; i < pos.length; i += 3) v.push(...mul(at(t, pos.slice(i, i + 3)), 1000));
        if (dot(t.r[0], cross(t.r[1], t.r[2])) < 0) ix.reverse();
        part(v, ix, doc.materials?.[p.material]?.pbrMetallicRoughness);
        parts.at(-1).unit = n.mesh;
        parts.at(-1).title = doc.materials?.[p.material]?.name || '';
      }
      for (let c of n.children || []) walk(c, t, depth + 1);
    }
    for (let k of doc.scenes[doc.scene ?? 0].nodes) walk(k, xf(), 0);
  } else {
    let v = [],
      i = [];
    for (let line of decoder.decode(bytes).split(/\r?\n/)) {
      let t = line.split('#')[0].trim().split(/\s+/);
      if (t[0] == 'v') {
        need(t.length >= 4);
        v.push(...t.slice(1, 4).map(Number));
      }
      if (t[0] == 'f') {
        let f = t.slice(1).map(x => {
          let n = Number(x.split('/')[0]);
          return n < 0 ? v.length / 3 + n : n - 1;
        });
        for (let k = 2; k < f.length; k++) i.push(f[0], f[k - 1], f[k]);
      }
      need(v.length <= 1920000 && i.length <= 1560000, '网格过大，请先简化');
    }
    part(v, i);
  }
  let lo = O.map(() => Infinity),
    hi = lo.map(() => -Infinity);
  need(parts.length > 0);
  for (let p of parts) for (let i = 0; i < p.v.length; i++) {
    let k = i % 3;
    lo[k] = min(lo[k], p.v[i]);
    hi[k] = max(hi[k], p.v[i]);
  }
  let dims = sub(hi, lo);
  need(max(...dims) > 0);
  return {
    parts,
    bytes,
    label: String(label).slice(0, 87),
    count,
    center: mix(lo, hi, .5),
    dims
  };
}
function b64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 16384) s += String.fromCharCode(...bytes.subarray(i, i + 16384));
  return btoa(s);
}
const MAX_BACKDROP_BYTES = 8 * 1024 * 1024;
function imageAssetOf(buffer, label = 'backdrop') {
  const err = '请选择不超过 8 MB 的 PNG、JPG 或 WebP 背景图';
  need(buffer && buffer.byteLength > 24 && buffer.byteLength <= MAX_BACKDROP_BYTES, err);
  const bytes = new Uint8Array(buffer), dv = new DataView(buffer);
  let mime = '', width = 0, height = 0;
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
      bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a &&
      bytes[12] === 0x49 && bytes[13] === 0x48 && bytes[14] === 0x44 && bytes[15] === 0x52) {
    mime = 'image/png';
    width = dv.getUint32(16, false);
    height = dv.getUint32(20, false);
  } else if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let pos = 2;
    while (pos + 4 < bytes.length) {
      if (bytes[pos] !== 0xff) break;
      while (pos < bytes.length && bytes[pos] === 0xff) pos++;
      if (pos >= bytes.length) break;
      const m = bytes[pos++];
      if (m === 0x01 || (m >= 0xd0 && m <= 0xd9)) continue;
      if (pos + 2 > bytes.length) break;
      const segLen = dv.getUint16(pos, false);
      if (segLen < 2 || pos + segLen > bytes.length) break;
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc && segLen >= 7) {
        mime = 'image/jpeg';
        height = dv.getUint16(pos + 3, false);
        width = dv.getUint16(pos + 5, false);
        break;
      }
      pos += segLen;
    }
  } else if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
      bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50 &&
      bytes[12] === 0x56 && bytes[13] === 0x50 && bytes[14] === 0x38) {
    const tag = bytes[15];
    if (tag === 0x20 && bytes.length >= 30 && bytes[23] === 0x9d && bytes[24] === 0x01 && bytes[25] === 0x2a) {
      mime = 'image/webp';
      width = dv.getUint16(26, true) & 0x3fff;
      height = dv.getUint16(28, true) & 0x3fff;
    } else if (tag === 0x4c && bytes.length >= 25 && bytes[20] === 0x2f) {
      mime = 'image/webp';
      const bits = dv.getUint32(21, true);
      width = (bits & 0x3fff) + 1;
      height = ((bits >>> 14) & 0x3fff) + 1;
    } else if (tag === 0x58 && bytes.length >= 30) {
      mime = 'image/webp';
      width = 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16));
      height = 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16));
    }
  }
  need(mime, err);
  need(Number.isInteger(width) && Number.isInteger(height) && width >= 1 && width <= 8192 && height >= 1 && height <= 8192, '背景图宽高须为 1–8192 像素');
  return { kind: 'image', mime, width, height, bytes, label: String(label || 'backdrop').trim().slice(0, 87) || 'backdrop' };
}

export { assetOf, b64, need, imageAssetOf, MAX_BACKDROP_BYTES };
