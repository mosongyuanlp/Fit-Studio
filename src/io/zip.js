// ZIP container for UTF-8 files and binary PNGs, stored without compression.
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
      buf = typeof txt === 'string' ? enc.encode(txt) : txt,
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
export { storeZip };
