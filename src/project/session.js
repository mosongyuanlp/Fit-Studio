import { objectLayers } from '../geometry/scenery.js';
import { groundLayer } from './world.js';
import { MAX_ASSET_BYTES } from './limits.js';
import { createEngine } from '../core/engine.js';
import { O, add, at, deg, mul, mv, rot, world, xf } from '../core/math.js';
import { b64, need } from '../io/mesh-reader.js';
import { sceneGLB } from '../io/scene-glb.js';
import { activeActor, encodeDocument, decodeDocument } from './document.js';

// The lowest foot in a pose defines floor height before the user offsets the actor.
export function floorOrigin(model) {
  const hip = model.roots.body?.Pelvis;
  if (!hip) return O;
  let bottom = Infinity;
  for (const n of model.nodes) {
    if (!n.avatar || !/^Foot_|^Fin/.test(n.name)) continue;
    const t = world(n);
    for (const mesh of Object.values(n.data)) {
      const v = mesh.v;
      for (let i = 0; i < v.length; i += 3) {
        const y = t.p[1] + v[i]*t.r[0][1] + v[i+1]*t.r[1][1] + v[i+2]*t.r[2][1];
        if (y < bottom) bottom = y;
      }
    }
  }
  return [0, Number.isFinite(bottom) ? bottom : -1500, 0];
}

export function placement(actor, origin) {
  const r = rot(...actor.rotation.map(a => a * deg));
  return xf(add(actor.position, mv(r, mul(origin, -1))), r);
}

export function createSession(stock = {}) {
  const store = { uid:0, bank:new Map() };
  const slots = new Map();
  const objects=objectLayers();
  const engine = id => {
    if (!slots.has(id)) slots.set(id, { model:createEngine(store,stock) });
    return slots.get(id).model;
  };
  function layers(doc, group = false) {
    for (const id of slots.keys()) if (!doc.actors.some(a => a.id === id)) slots.delete(id);
    const list = group ? doc.actors : [activeActor(doc)];
    return list.map(actor => {
      const model = engine(actor.id);
      const slot = slots.get(actor.id);
      // Equipment-only editing is local to a single-actor view.
      const settings = group ? {...actor.state, guide:true, tape:false} : actor.state;
      const key = JSON.stringify(settings);
      if (slot.key !== key) {
        model.model.build(settings);
        slot.key = key;
        slot.origin = floorOrigin(model);
      }
      return {actor, model, origin:slot.origin, transform: group ? placement(actor, slot.origin) : xf()};
    });
  }
  function load(input) {
    // Parse into a fresh asset bank. A bad file can't corrupt an open scene.
    const temp = { uid:store.uid, bank:new Map(), decoded:new Map() };
    const codec = createEngine(temp,stock).assets;
    const next = decodeDocument(input,codec);
    let size = 0;
    for (const mesh of temp.bank.values()) size += mesh.bytes.length;
    need(size <= MAX_ASSET_BYTES, '导入配件超过 96 MB');
    for (const [key, mesh] of temp.bank) store.bank.set(key,mesh);
    store.uid = temp.uid;
    slots.clear();
    return next;
  }
  function save(doc, options={}) { return encodeDocument(doc,options,store,b64); }
  function exportGLB(doc, group, rigged=true, scope='both', includeGround=doc.world?.ground.includeGLB) {
    // An exporter can mutate vertices and hierarchy. Keep it off the live stage.
    const outputs = layers(doc,group).map(layer => {
      const model = createEngine(store,stock);
      model.model.build(layer.model.settings);
      return {...layer, model};
    });
    if (group) outputs.push(...objects(doc));
    if (group && includeGround) outputs.push(groundLayer(doc.world.ground));
    return group ? sceneGLB(outputs,rigged) : outputs[0].model.writer.glb(rigged,scope);
  }
  // An independent renderer can read the bank without taking over live body caches.
  function isolated(actor, settings) {
    const model=createEngine(store,stock);
    model.model.build(structuredClone(settings));
    const origin=floorOrigin(model);
    return {actor,model,origin,transform:placement({...actor,position:O,rotation:O},origin)};
  }
  return { engine, layers, objects, isolated, save, load, exportGLB, clear:()=>slots.clear() };
}
