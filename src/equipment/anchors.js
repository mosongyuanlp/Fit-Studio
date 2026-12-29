import { I, O, Y, at, mm, mul, rot, tau } from '../core/math.js';

function createAnchors(ctx) {
  const {
    dock
  } = ctx.respirator;
  const {
    box,
    group,
    local,
    material,
    pipe,
    pivot,
    use
  } = ctx.shapes;
  const anchors = {
    Head: '头部中心',
    Top: '头顶',
    Brow: '额头',
    Eyes: '眼前',
    Chin: '下颌',
    Socket: '面罩侧口',
    Back: '背部',
    Chest: '胸前',
    Belt: '腰前',
    Pelvis: '骨盆',
    Shoulder_L: '左肩',
    Shoulder_R: '右肩',
    Wrist_L: '左腕',
    Wrist_R: '右腕',
    Hand_L: '左手掌',
    Hand_R: '右手掌',
    Thigh_L: '左大腿外侧',
    Thigh_R: '右大腿外侧',
    Knee_L: '左膝',
    Knee_R: '右膝',
    Ankle_L: '左踝',
    Ankle_R: '右踝'
  };
  function mount(id) {
    const b = ctx.roots.body,
      h = ctx.roots.skull,
      t = ctx.roots.fit,
      a = id.endsWith('_L') ? 1 : -1,
      d = a === 1 ? 'L' : 'R',
      u = t.u;
    let dict = {
      Head: [h, O],
      Top: [h, [0, 110, -5]],
      Brow: [h, [0, 38, 85]],
      Eyes: [h, [0, 0, 99]],
      Chin: [h, [0, -91, 86]],
      Chest: [b.Spine, [0, t.cy * u, t.front + 6]],
      Belt: [b.Spine, [0, 0, t.wz + 5]],
      Back: [b.Spine, [0, 145 * u, -t.back]],
      Pelvis: [b.Pelvis, O],
      Shoulder: [b['Arm_' + d], [0, t.ar * 1.24, 0]],
      Hand: [b['Hand_' + d], [-a * 21, -68 * t.k, 19]],
      Wrist: [b['Elbow_' + d], [0, -245 * t.k + 32, 0]],
      Knee: [b['Knee_' + d], [0, 0, 43 * t.mass ** .42]],
      Thigh: [b['Thigh_' + d], [a * 72 * t.mass ** .49, -t.L * .43, 0]],
      Ankle: [b['Foot_' + d], O]
    };
    if (id == 'Socket') {
      let p = dock(ctx.settings.side);
      return [ctx.roots.mask, at(p, [0, 0, 6.75]), p.r];
    }
    return dict[id.split('_')[0]];
  }
  function makeTapes() {
    let colors = {
      bust: '#f08a41',
      waistCm: '#00b596',
      hips: '#5694ff'
    };
    for (let [id, [node, p]] of Object.entries(ctx.roots.fit.measurement)) {
      let k = 'Band_' + id;
      material(k, colors[id], .74);
      let n = use(group(k, node));
      n.avatar = n.measure = true;
      let path = p.map(([x, y, z]) => [x * 1.022, y, z * 1.024]);
      pipe(k, path, 0, 8, true, 8, 1.4, Y);
      for (let i = 0; i < p.length; i += 2) {
        let [x, y, z] = path[i];
        local([x, y, z], rot(0, tau * i / p.length, 0), () => box('White', [0, 1, .8], [1, i % 12 ? 2 : 5, .53], .16));
      }
    }
  }
  function mountAll(s) {
    for (let o of s.extras) {
      let mesh = ctx.store.bank.get(o.asset);
      if (!o.visible || !mesh) continue;
      let [n, p, r = I] = mount(o.anchor),
        scale = o.scale / 100;
      let item = use(pivot(o.id, n, p, r, o.label, 'extra'));
      item.extra = true;
      item.t.r = mm(item.t.r, I.map((a, i) => mul(a, scale * o.stretch[i] / 100)));
      let part = use(group(o.id + '_Mesh', item, o.center ? mul(mesh.center, -1) : O));
      part.extra = true;
      for (let [i, a] of mesh.parts.entries()) {
        let k = o.id + '_' + i;
        material(k, o.tint ? o.color : a.color, a.rough, a.metal, a.alpha);
        part.data[k] = a;
      }
    }
  }
  return {
    anchors,
    makeTapes,
    mountAll
  };
}

export { createAnchors };
