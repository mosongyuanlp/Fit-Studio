import { I, O, X, Y, Z, mm, mul } from '../core/math.js';
import { rigSettings } from '../equipment/registry.js';
import { normals } from './normals.js';

function createModel(ctx) {
  const {
    palette,
    pivot
  } = ctx.shapes;
  const {
    dress
  } = ctx.cache;
  const {
    padSuit
  } = ctx.clothes;
  const {
    makeEquipment
  } = ctx.equipment;
  const {
    makeTapes,
    mountAll
  } = ctx.anchors;
  function build(s) {
    ctx.nodes = [];
    ctx.handles = {};
    s=rigSettings(s);
    ctx.settings = s;
    palette(s);
    ctx.roots = {};
    if (s.guide) dress(s);
    let fit = ctx.roots.fit,
      mask = ctx.roots.mask = pivot('HEAD_PM', ctx.roots.skull || null, O, I, '面罩整体', 'fit'),
      pack = ctx.roots.pack = pivot('BACK_SCBA', s.guide ? ctx.roots.body.Spine : null, s.guide ? [0, 133 * fit.u, -fit.back - padSuit(s.variants?.upper || s.kit.upper) * .76] : [0, -400, -118], I, '背架整体', 'fit');
    mask.t.r = mm(mask.t.r, [mul(X, s.fitX / 100), mul(Y, s.fitY / 100), mul(Z, s.fitZ / 100)]);
    pack.t.r = pack.t.r.map(v => mul(v, s.packSize / 100));
    makeEquipment(s, mask, pack);
    if (s.guide) {
      if (s.tape) makeTapes();
      if (s.extras?.length) mountAll(s);
    }
    for (let n of ctx.nodes) for (let d of Object.values(n.data)) if (!(d.v instanceof Float32Array)) normals(d);
    return {
      nodes: ctx.nodes,
      mats: ctx.mats,
      handles: ctx.handles
    };
  }
  return {
    build
  };
}

export { createModel };
