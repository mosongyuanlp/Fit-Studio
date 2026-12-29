import { at, colorRgb, cross, inverse, matrix4, max, min, mul, mv, norm, round, world } from '../core/math.js';

function createWriter(ctx) {
  const {
    build
  } = ctx.model;
  const {
    deformPlan
  } = ctx.rig;
  function activeNodes(scope = 'both') {
    let good = new Set();
    for (let n of ctx.nodes) if ((scope == 'both' || scope == 'body' == !!n.avatar) && !n.measure && n.name != 'FIT_ONLY' && (Object.keys(n.data).length || n.name == 'SOCKET')) for (let k = n; k; k = k.up) good.add(k);
    return ctx.nodes.filter(n => good.has(n));
  }
  function glb(rigged = false, scope = 'both') {
    if (rigged) ctx.previousBody = null;
    let original;
    if (rigged || scope != 'both') {
      original = {
        nodes: ctx.nodes,
        mats: ctx.mats,
        handles: ctx.handles,
        roots: ctx.roots
      };
      build(ctx.settings);
      if (rigged) ctx.previousBody = null;
    }
    if (scope == 'gear') {
      for (let n of ctx.nodes) if (!n.avatar && n.up?.avatar) {
        n.t = world(n);
        n.up = null;
      }
    }
    let list = activeNodes(scope),
      j = {
        asset: {
          version: '2.0',
          generator: 'Fit Studio 5.0'
        },
        scene: 0,
        scenes: [{
          name: 'FIT_STUDIO',
          nodes: []
        }],
        nodes: [],
        materials: [],
        meshes: [],
        accessors: [],
        bufferViews: []
      },
      chunks = [],
      len = 0,
      ids = {};
    let rig;
    if (rigged) {
      rig = deformPlan(list);
      list = rig.list;
    }
    function append(v, target, type) {
      let size = {
          SCALAR: 1,
          VEC3: 3,
          VEC4: 4,
          MAT4: 16
        }[type],
        acc = {
          bufferView: j.bufferViews.length,
          componentType: v instanceof Float32Array ? 5126 : v instanceof Uint16Array ? 5123 : 5125,
          count: v.length / size,
          type
        };
      if (!v.length || !Number.isInteger(acc.count)) throw Error('Empty geometry');
      let lo = Array(size).fill(Infinity),
        hi = lo.map(x => -x);
      for (let i = 0; i < v.length; i++) {
        let k = i % size,
          x = v[i];
        if (!Number.isFinite(x)) throw Error('Invalid vertex');
        lo[k] = min(lo[k], x);
        hi[k] = max(hi[k], x);
      }
      if (type != 'MAT4') {
        acc.min = lo;
        acc.max = hi;
      }
      j.bufferViews.push({
        buffer: 0,
        target,
        byteOffset: len,
        byteLength: v.byteLength
      });
      chunks.push([len, new Uint8Array(v.buffer, v.byteOffset, v.byteLength)]);
      len += v.byteLength;
      len = len + 3 & ~3;
      return j.accessors.push(acc) - 1;
    }
    function mat(k) {
      if (ids[k] !== undefined) return ids[k];
      let a = ctx.mats[k],
        m = {
          name: k,
          pbrMetallicRoughness: {
            baseColorFactor: [...colorRgb(a.c).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4), a.alpha],
            roughnessFactor: a.rough,
            metallicFactor: a.metal
          },
          doubleSided: true
        };
      if (a.alpha < 1) m.alphaMode = 'BLEND';
      return ids[k] = j.materials.push(m) - 1;
    }
    for (let [i, n] of list.entries()) {
      let x = {
        name: n.name,
        matrix: [...n.t.r.flatMap(v => [...v, 0]), ...mul(n.t.p, .001), 1],
        extras: {
          pm_part: n.name
        }
      };
      if (n.meta.hook) x.extras.pm_hook = n.meta.hook;
      if (n.meta.knots) x.extras.pm_path = JSON.stringify(n.meta.knots);
      if (n.name.startsWith('Strap_')) x.extras.pm_mid = JSON.stringify(ctx.handles[n.meta.hook].q);
      j.nodes.push(x);
      if (n.up) (j.nodes[list.indexOf(n.up)].children ??= []).push(i);else j.scenes[0].nodes.push(i);
      let p = [];
      for (let [k, a] of Object.entries(n.data)) {
        let pos = append(a.v.map(v => v * .001), 34962, 'VEC3'),
          no = append(a.n, 34962, 'VEC3'),
          idx = append(a.i, 34963, 'SCALAR');
        let attr = {
          POSITION: pos,
          NORMAL: no
        };
        if (a.joints) {
          attr.JOINTS_0 = append(a.joints, 34962, 'VEC4');
          attr.WEIGHTS_0 = append(a.weights, 34962, 'VEC4');
          x.skin = 0;
        }
        p.push({
          attributes: attr,
          indices: idx,
          material: mat(k)
        });
      }
      if (p.length) x.mesh = j.meshes.push({
        name: n.name,
        primitives: p
      }) - 1;
    }
    if (rigged) {
      let matrices = new Float32Array(rig.bones.flatMap(n => matrix4(inverse(world(n)))));
      if (rig.flex.size) j.skins = [{
        name: 'Promask_Fit',
        joints: rig.bones.map(n => list.indexOf(n)),
        skeleton: 0,
        inverseBindMatrices: append(matrices, undefined, 'MAT4')
      }];
    }
    ;
    if (original) ({
      nodes: ctx.nodes,
      mats: ctx.mats,
      handles: ctx.handles,
      roots: ctx.roots
    } = original);
    j.buffers = [{
      byteLength: len
    }];
    let txt = new TextEncoder().encode(JSON.stringify(j)),
      sz = txt.length + 3 & ~3,
      bytes = new Uint8Array(28 + sz + len),
      v = new DataView(bytes.buffer);
    let write = (i, x) => v.setUint32(i, x, true);
    write(0, 0x46546c67);
    write(4, 2);
    write(8, bytes.length);
    write(12, sz);
    write(16, 0x4e4f534a);
    bytes.fill(32, 20, 20 + sz);
    bytes.set(txt, 20);
    write(20 + sz, len);
    write(24 + sz, 0x004e4942);
    for (let [off, data] of chunks) bytes.set(data, 28 + sz + off);
    return bytes;
  }
  function obj(scope = 'both') {
    let lines = ['# PM Fit Studio | millimetres | Y up, +Z front', 'mtllib Promask.mtl'],
      mtls = [],
      used = new Set(),
      offset = 1;
    for (let n of activeNodes(scope)) {
      if (scope == 'gear' && n.avatar) continue;
      let w = world(n);
      if (!Object.keys(n.data).length) continue;
      lines.push('o ' + n.name);
      for (let [k, a] of Object.entries(n.data)) {
        if (!used.has(k)) {
          let m = ctx.mats[k];
          mtls.push('newmtl ' + k, 'Kd ' + colorRgb(m.c).join(' '), 'Ks 0.16 0.16 0.16', 'Ns ' + round(120 * (1 - m.rough)), 'd ' + m.alpha, 'illum 2', '');
          used.add(k);
        }
        lines.push('usemtl ' + k);
        let co = [cross(w.r[1], w.r[2]), cross(w.r[2], w.r[0]), cross(w.r[0], w.r[1])];
        for (let i = 0; i < a.v.length; i += 3) lines.push('v ' + at(w, a.v.subarray(i, i + 3)).map(v => v.toFixed(4)).join(' '));
        for (let i = 0; i < a.n.length; i += 3) lines.push('vn ' + norm(mv(co, a.n.subarray(i, i + 3))).map(v => v.toFixed(6)).join(' '));
        for (let i = 0; i < a.i.length; i += 3) {
          let [a0, b, c] = Array.from(a.i.subarray(i, i + 3), x => x + offset);
          lines.push('f ' + a0 + '//' + a0 + ' ' + b + '//' + b + ' ' + c + '//' + c);
        }
        offset += a.v.length / 3;
      }
    }
    return [lines.join('\n'), mtls.join('\n')];
  }

  // ZIP container for current-pose Wavefront files, stored without compression.
  function storeZip(files) {
    let entries = [],
      size = 0,
      enc = new TextEncoder(),
      lut = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let x = i;
      for (let j = 0; j < 8; j++) x = x >>> 1 ^ (x & 1 ? 0xedb88320 : 0);
      lut[i] = x;
    }
    for (let [name, txt] of Object.entries(files)) {
      let n = enc.encode(name),
        buf = enc.encode(txt),
        crc = 0xffffffff;
      for (let x of buf) crc = crc >>> 8 ^ lut[(crc ^ x) & 255];
      crc = (crc ^ 0xffffffff) >>> 0;
      entries.push({
        n,
        buf,
        crc,
        offset: size
      });
      size += 30 + n.length + buf.length;
    }
    let total = size + entries.reduce((n, e) => n + 46 + e.n.length, 0) + 22,
      v = new Uint8Array(total),
      w = new DataView(v.buffer),
      i = 0,
      u16 = x => {
        w.setUint16(i, x, true);
        i += 2;
      },
      u32 = x => {
        w.setUint32(i, x, true);
        i += 4;
      },
      put = x => {
        v.set(x, i);
        i += x.length;
      };
    for (let central of [false, true]) for (let {
      n,
      buf,
      crc,
      offset
    } of entries) {
      u32(central ? 0x02014b50 : 0x04034b50);
      if (central) u16(20);
      u16(20);
      u16(0x800);
      u16(0);
      u16(0);
      u16(0x5d9d);
      u32(crc);
      u32(buf.length);
      u32(buf.length);
      u16(n.length);
      u16(0);
      if (central) {
        u16(0);
        u16(0);
        u16(0);
        u32(0);
        u32(offset);
      }
      put(n);
      if (!central) put(buf);
    }
    u32(0x06054b50);
    u16(0);
    u16(0);
    u16(entries.length);
    u16(entries.length);
    u32(total - 22 - size);
    u32(size);
    u16(0);
    return v;
  }
  function wave(scope) {
    let [m, t] = obj(scope);
    return storeZip({
      'Promask.obj': m,
      'Promask.mtl': t
    });
  }
  return {
    glb,
    wave
  };
}

export { createWriter };
