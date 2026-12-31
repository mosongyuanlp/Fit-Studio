import { compose, inverse, matrix4, world } from '../core/math.js';

// Combine only the GLBs written by our actor exporter. Each actor keeps its own
// skeleton, inverse bind matrices, materials, accessory hierarchy and mesh space.
export function sceneGLB(layers, rigged) {
  const out = { asset: { version:'2.0', generator:'Fit Studio 5' }, scene:0,
    scenes:[{name:'Ensemble', nodes:[]}], nodes:[], meshes:[], skins:[],
    materials:[], bufferViews:[], accessors:[], buffers:[] };
  const chunks = [];
  let length = 0;
  for (const { actor, object, transform, model, kind } of layers) {
    const bytes = model.writer.glb(actor ? rigged : false, 'both');
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const end = 20 + view.getUint32(12, true);
    const src = JSON.parse(new TextDecoder().decode(bytes.subarray(20, end)));
    const bin = bytes.subarray(end + 8);
    const b = out.bufferViews.length, a = out.accessors.length,
      m = out.materials.length, g = out.meshes.length, s = out.skins.length;
    const base = out.nodes.length + 1;
    const toNode = n => n + base;
    let pose=transform;
    // Actors precede props. A carried prop is one rigid child, never a skin or a
    // second scene root. Its static export still uses the resolved world matrix.
    if(rigged && object?.parent){
      const {actor:id,anchor}=object.parent;
      const owner=layers.find(l=>l.actor?.id===id);
      const [bone]=owner.model.anchors.mount(anchor);
      const joint=out.nodes.find(n=>n.name===id+'_'+bone.name && n.extras?.pm_part===bone.name);
      if(!joint)throw Error('找不到物件的导出骨骼');
      pose=compose(inverse(compose(owner.transform,world(bone))),transform);
      (joint.children??=[]).push(out.nodes.length);
    }else out.scenes[0].nodes.push(out.nodes.length);
    out.nodes.push({
      name: actor ? actor.id + ' · ' + actor.name : object ? object.id+' · '+object.name : 'Ground',
      extras: actor ? {actor:actor.id} : object ? {world:kind,object:object.id,kind:object.kind} : {world:kind},
      matrix: matrix4(pose),
      children:src.scenes[src.scene].nodes.map(toNode)
    });
    for (const n of src.nodes) {
      if (actor || object) n.name = (actor || object).id + '_' + n.name;
      if (n.mesh != null) n.mesh += g;
      if (n.skin != null) n.skin += s;
      if (n.children) n.children = n.children.map(toNode);
      out.nodes.push(n);
    }
    for (const skin of src.skins || []) {
      skin.name = actor.id + '_Rig';
      skin.joints = skin.joints.map(toNode);
      skin.skeleton += base;
      skin.inverseBindMatrices += a;
      out.skins.push(skin);
    }
    for (const mesh of src.meshes) {
      for (const p of mesh.primitives) {
        for (const key of Object.keys(p.attributes)) p.attributes[key] += a;
        p.indices += a;
        p.material += m;
      }
      out.meshes.push(mesh);
    }
    for (const acc of src.accessors) {
      acc.bufferView += b;
      out.accessors.push(acc);
    }
    for (const buf of src.bufferViews) {
      buf.byteOffset = (buf.byteOffset || 0) + length;
      out.bufferViews.push(buf);
    }
    out.materials.push(...src.materials);
    chunks.push(bin);
    length += bin.length;
  }
  if (!out.skins.length) delete out.skins;
  out.buffers.push({byteLength:length});
  const json = new TextEncoder().encode(JSON.stringify(out));
  const padded = (json.length + 3) & ~3;
  const bytes = new Uint8Array(28 + padded + length);
  const dv = new DataView(bytes.buffer);
  const write = (offset, value) => dv.setUint32(offset, value, true);
  write(0,0x46546c67); write(4,2); write(8,bytes.length);
  write(12,padded); write(16,0x4e4f534a);
  bytes.fill(32,20,20+padded); bytes.set(json,20);
  write(20+padded,length); write(24+padded,0x004e4942);
  let offset = 28 + padded;
  for (const bin of chunks) { bytes.set(bin, offset); offset += bin.length; }
  return bytes;
}
