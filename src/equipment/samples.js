import { props } from '../extensions/props.js';
import { defaults } from '../core/defaults.js';
import { normals } from '../geometry/normals.js';

function createSamples(ctx) {
  const {group,palette,use}=ctx.shapes;
  const {glb}=ctx.writer;
  function examples() {
    const s=defaults(),out={};
    for (const {id, draw, anchor,record} of props) {
      if(record?.model.kind==='glb')continue;
      if (!Object.hasOwn(ctx.anchors.anchors,anchor) || Object.hasOwn(out,id)) {
        throw new Error('Invalid prop definition: ' + id);
      }
      palette(s);
      ctx.nodes=[];
      ctx.settings=s;
      use(group(({Brow:'Field_Lamp',Wrist_L:'Field_Watch'})[id]||id,null));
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
