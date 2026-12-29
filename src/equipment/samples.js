import { props } from '../extensions/props.js';
import { defaults } from '../core/defaults.js';
import { I, O, X, Y, orient, rot, tau } from '../core/math.js';
import { normals } from '../geometry/normals.js';

function createSamples(ctx) {
  const {
    box,
    cyl,
    group,
    local,
    material,
    palette,
    ring,
    use
  } = ctx.shapes;
  const {
    glb
  } = ctx.writer;
  // Two sample GLBs. The same loader is used for these and for local files.
  function examples() {
    let s = defaults(),
      out = {};
    for (let name of ['Brow', 'Wrist_L']) {
      palette(s);
      ctx.nodes = [];
      ctx.settings = s;
      use(group(name == 'Brow' ? 'Field_Lamp' : 'Field_Watch', null));
      material('LED', '#9de0e8', .18, .21);
      if (name == 'Brow') {
        box('Carbon', [0, 0, 4], [78, 38, 12], 2.54, .45);
        box('Grille', [0, 0, 13], [71, 34, 15], 2.2, .38);
        for (let a of [-1, 1]) local([a * 24, 0, 21], I, () => {
          box('Edge', O, [17, 26, 6], 1.23);
          for (let i of [-1, 0, 1]) box('LED', [0, i * 6, 4], [11, 4, 3], 1);
        });
        cyl('BlackRubber', [0, 0, 23], 18, 13);
        ring('Gold', [0, 0, 27], 17.9, 1.54, 5);
        cyl('Metal', [0, 0, 28], 15, 4);
        ring('Frame', [0, 0, 30], 15.6, 2.3, 3);
        cyl('LED', [0, 0, 30], 12.9, 2);
        cyl('White', [0, 0, 31.3], 7, 1);
        for (let i of [-1, 1]) cyl(i > 0 ? 'Orange' : 'BlackRubber', [9 * i, 17, 11], 5.68, 5, Y);
      } else {
        ring('Carbon', [0, 0, 0], 33, 5, 26, Y);
        for (let i of [-1, 1]) ring('Edge', O.map((v, j) => j === 1 ? i * 10 : v), 33.49, 1, 1.2, Y);
        local([29, 0, 0], orient(X), () => {
          box('BlackRubber', O, [48, 46, 15], 4, .65);
          cyl('Metal', [0, 0, 8], 23, 5);
          ring('Grille', [0, 0, 11], 22.7, 4, 5);
          cyl('PortBlack', [0, 0, 12], 19.8, 2);
          for (let i = 0; i < 12; i++) local([0, 0, 13], rot(0, 0, tau * i / 12), () => box(i % 3 ? 'White' : 'Orange', [0, 16, .3], [1.28, 3.56, 1], .21));
          for (let [i, len] of [[-.89, 12], [.23, 15]]) local([0, 0, 14], rot(0, 0, i), () => box('White', [0, len / 2, .2], [1.5, len, 1], .4));
          cyl('Orange', [0, 0, 15], 1.94, 1);
          cyl('Orange', [24, 0, 6], 4, 5, X);
        });
      }
      for (let d of Object.values(ctx.g.data)) normals(d);
      out[name] = glb(false);
    }
    for (const {id, draw, anchor} of props) {
      if (!Object.hasOwn(ctx.anchors.anchors,anchor) || Object.hasOwn(out,id)) {
        throw new Error('Invalid prop definition: ' + id);
      }
      palette(s);
      ctx.nodes=[];
      ctx.settings=s;
      use(group(id,null));
      draw(ctx.shapes);
      for(const d of Object.values(ctx.g.data)) normals(d);
      out[id]=glb(false);
    }
    return out;
  }
  return {
    examples
  };
}

export { createSamples };
