import { I, O, X, Y, Z, mm, mul } from '../core/math.js';
import { rigSettings } from '../equipment/registry.js';
import { normals } from './normals.js';

// A flexible collar is authored in the joint's neutral frame. Express the
// parent-driven end in joint coordinates so it stays put as the joint turns.
function bendCollar(mesh,r) {
  if(mesh.rotation?.every((axis,i)=>axis.every((x,j)=>x===r[i][j])))return mesh;
  const {rest,parentWeights}=mesh,v=Array.from(rest);
  for(let i=0;i<parentWeights.length;i++){
    const w=parentWeights[i],k=3*i;
    if(!w)continue;
    for(let j=0;j<3;j++){
      const axis=r[j];
      const p=rest[k]*axis[0]+rest[k+1]*axis[1]+rest[k+2]*axis[2];
      v[k+j]+=w*(p-rest[k+j]);
    }
  }
  // A new mesh identity also invalidates the renderer's cached vertex buffers.
  return {...mesh,v,rotation:r};
}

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
    for (let n of ctx.nodes) for (const key in n.data) {
      let d=n.data[key];
      if(d.parentWeights)d=n.data[key]=bendCollar(d,n.t.r);
      if(!(d.v instanceof Float32Array))normals(d);
    }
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
