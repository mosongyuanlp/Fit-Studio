import { fittedHair } from '../core/defaults.js';
import { preset } from './poses.js';
import { I, deg, mm, rot, xf } from '../core/math.js';
import { gasDyes } from '../equipment/standard.js';

// Side-canister colors and visibility only affect equipment built after dress().
function bodyKit(kit) {
  if (!kit) return kit;
  const copy = {...kit};
  for (const key of gasDyes) delete copy[key];
  delete copy.showCanister;
  // garmentColors refreshes the shoe materials on a cache hit.
  delete copy.bootColor;
  return copy;
}

function createCache(ctx) {
  const {
    makeBody
  } = ctx.body;
  const {
    bodyMaterial
  } = ctx.skin;
  const {
    garmentColors
  } = ctx.clothes;
  const {
    adjust,
    turns
  } = ctx.shapes;
  function dress(s) {
    const {points,...style}=s.hair;
    const sculptKey=JSON.stringify(points);
    let signature = JSON.stringify([s.sex, s.height, s.weight, s.bust, s.waistCm, s.hips, s.shoulders, s.grip && s.side, s.caseHands, style, s.shape, bodyKit(s.kit), bodyKit(s.variants), s.suit, s.skin, fittedHair(s)]);
    let data = ctx.previousBody?.key === signature ? ctx.previousBody : null;
    if (!data) {
      makeBody(s);
      ctx.previousBody = {
        key: signature, sculptKey,
        vertices: ctx.nodes.slice(),
        roots: {
          ...ctx.roots
        },
        hair: Object.fromEntries(Object.entries(ctx.mats).filter(([k]) => k.startsWith('Hair'))),
        handles: {
          ...ctx.handles
        }
      };
    } else {
      bodyMaterial(s);
      garmentColors(s);
      Object.assign(ctx.mats, data.hair);
      Object.assign(ctx.roots, data.roots);
      let rest = preset(s.stance, s.side);
      const sculpt=data.sculptKey!==sculptKey && !!ctx.roots.hairPoints;
      let hairStart=-1;
      for (let o of data.vertices) {
        if(sculpt && o.name.startsWith('Hair')){
          if(hairStart<0)hairStart=ctx.nodes.length;
          continue;
        }
        let n = o.joint ? ctx.roots.body[o.name] : o.name === 'Head' ? ctx.roots.skull : o;
        if (o.joint) n.t = xf(o.t.p, rot(...(s.joints[o.name] || rest[o.name]).map(v => v * deg)));
        if (data.handles[o.name]) {
          let h = data.handles[o.name];
          n.t = xf(adjust(o.name, h.base, o.up, h.label, h.category), mm(o.name === 'HairTail' ? rot(-s.hair.lift * deg, 0, s.hair.swing * deg) : I, turns(o.name)));
        }
        ctx.nodes.push(n);
      }
      if(sculpt){
        // Refresh only the locks while dragging. Preserve GLB node order and body buffers.
        const start=ctx.nodes.length;
        ctx.hair.makeHair(ctx.roots.skull,s);
        const fresh=ctx.nodes.splice(start);
        for(const n of fresh)n.avatar=true;
        ctx.nodes.splice(hairStart,0,...fresh);
        data.sculptKey=sculptKey;
        data.vertices=ctx.nodes.slice();
        data.roots.hairPoints=ctx.roots.hairPoints;
        data.handles={...ctx.handles};
      }
      // Keep all parent references from the same tree.
      let byName = Object.fromEntries(ctx.nodes.map(n => [n.name, n]));
      for (let n of ctx.nodes) if (n.up) n.up = byName[n.up.name];
      for (let h of Object.values(ctx.handles)) h.up = byName[h.up.name];
    }
  }
  return {
    dress
  };
}

export { createCache };
