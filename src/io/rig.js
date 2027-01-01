import { abs, at, clamp, cross, inverse, max, mv, norm, world, xf } from '../core/math.js';

function createRig(ctx) {
  const {
    group
  } = ctx.shapes;
  function deformPlan(list) {
    let root = group('PM_Rig', null),
      joints = new Set([root]),
      bind = new Map(),
      flex = new Map(),
      rigid = [];
    let children = [...list],
      l = children.filter(n => !n.up);
    for (let n of l) n.up = root;
    function join(n) {
      if (n && !joints.has(n)) {
        join(n.up);
        joints.add(n);
      }
      return n;
    }
    for (let n of children) if (n.avatar || ['HEAD_PM', 'BACK_SCBA', 'Rear', 'LDV', 'FILTER', 'SOCKET'].includes(n.name)) join(n);
    for (let n of children) {
      if (n.line) {
        let {
          start,
          end,
          pts
        } = n.line;
        join(start);
        join(end);
        flex.set(n, {
          bones: [start, end],
          weights: ([v]) => {
            let t = clamp((v - .27) / .7, 0, 1);
            t = t * t * (3 - 2 * t);
            return [1 - t, t];
          }
        });
      } else if (n.name.startsWith('Strap_')) {
        let control = join(group('CTRL_' + n.meta.hook, ctx.roots.mask, ctx.handles[n.meta.hook].q));
        let web = children.find(x => x.name == 'Rear');
        flex.set(n, {
          bones: [ctx.roots.mask, control, web],
          weights: ([m, r]) => [1 - m - r, m, r]
        });
      } else if (n.name == 'LP_HOSE') {
        let knots = n.meta.knots,
          inv = inverse(world(ctx.roots.pack));
        let ctrls = ['A', 'B', 'C'].map((tag, i) => join(group('CTRL_Hose_' + tag, ctx.roots.pack, at(inv, knots[knots.length - 5 + i]))));
        flex.set(n, {
          bones: [ctx.roots.pack, ...ctrls, ctx.roots.ldv],
          weights: ([t]) => {
            let u = clamp(t * (knots.length - 1) - (knots.length - 6), 0, 4);
            return [0, 1, 2, 3, 4].map(x => max(0, 1 - abs(x - u)));
          }
        });
      }
    }
    let bones = [...joints];
    for (let [n, plan] of flex) {
      let t = world(n),
        co = t.r.map((_, i) => cross(t.r[(i + 1) % 3], t.r[(i + 2) % 3]));
      for (let a of Object.values(n.data)) {
        let v = a.v,
          ns = a.n;
        a.joints = new Uint16Array(v.length / 3 * 4);
        a.weights = new Float32Array(a.joints.length);
        if (a.w.length != v.length / 3) throw Error('Weight count');
        for (let i = 0; i < v.length; i += 3) {
          v.set(at(t, v.subarray(i, i + 3)), i);
          ns.set(norm(mv(co, ns.subarray(i, i + 3))), i);
          let values = plan.weights(a.w[i / 3]),
            k = i / 3 * 4;
          values.forEach((weight, num) => {
            if (weight > .000001) {
              a.joints[k] = bones.indexOf(plan.bones[num]);
              a.weights[k++] = weight;
            }
          });
        }
      }
      n.t = xf();
      n.up = null;
    }
    for (let n of bones) {
      if (n.avatar && Object.keys(n.data).length) {
        let part = group(n.name + '_Body', null);
        part.data = Object.fromEntries(Object.entries(n.data).map(([k, b]) => [k, {
          ...b,
          v: b.v.slice(),
          n: b.n.slice()
        }]));
        n.data = {};
        rigid.push(part);
        flex.set(part, true);
        let t = world(n);
        for (let a of Object.values(part.data)) {
          let v = a.v,
            ns = a.n;
          a.joints = new Uint16Array(v.length / 3 * 4);
          a.weights = new Float32Array(a.joints.length);
          const joint=bones.indexOf(n),parent=a.parentWeights?bones.indexOf(n.up):0;
          for (let i = 0; i < v.length; i += 3) {
            v.set(at(t, v.subarray(i, i + 3)), i);
            ns.set(norm(mv(t.r, ns.subarray(i, i + 3))), i);
            const k=i / 3 * 4, w=a.parentWeights?.[i / 3]??0;
            a.joints[k] = joint;
            a.weights[k] = 1-w;
            if(w){
              a.joints[k+1]=parent;
              a.weights[k+1]=w;
            }
          }
        }
      }
      if (!Object.keys(n.data).length) continue;
      let child = group(n.name + '_Part', n);
      child.data = n.data;
      n.data = {};
      rigid.push(child);
    }
    let out = [...bones, ...children.filter(n => !joints.has(n)), ...rigid];
    return {
      list: out,
      bones,
      flex
    };
  }
  return {
    deformPlan
  };
}

export { createRig };
