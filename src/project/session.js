import { objectLayers } from '../geometry/scenery.js';
import { caseHands } from './objects.js';
import { groundLayer } from './world.js';
import { MAX_ASSET_BYTES } from './limits.js';
import { createEngine } from '../core/engine.js';
import { O, add, at, deg, mul, mv, rot, world, xf } from '../core/math.js';
import { b64, imageAssetOf, need } from '../io/mesh-reader.js';
import { sceneGLB } from '../io/scene-glb.js';
import { activeActor, encodeDocument, decodeDocument } from './document.js';
import { findBankEntry } from './actor-codec.js';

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
  const buildObjects=objectLayers();
  function objects(doc,actors){
    if(!actors && doc.world.objects.some(o=>o.visible && o.parent))actors=layers(doc,true);
    return buildObjects(doc,actors);
  }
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
      const settings = group ? {...actor.state, guide:true, tape:false, caseHands:caseHands(doc,actor.id)} : actor.state;
      const key = JSON.stringify(settings);
      if (slot.key !== key) {
        model.model.build(settings);
        slot.key = key;
        slot.origin = floorOrigin(model);
      }
      return {actor, model, origin:slot.origin, transform: group ? placement(actor, slot.origin) : xf()};
    });
  }
  function collectAssets(source, keep) {
    if (!source) return;
    if (typeof source === 'string') {
      for (const m of source.matchAll(/"asset"\s*:\s*"(asset\d+)"/g)) keep.add(m[1]);
    } else if (typeof source === 'object') {
      for (const actor of source.actors || []) {
        for (const item of actor.state?.extras || []) {
          if (typeof item?.asset === 'string') keep.add(item.asset);
        }
      }
      if (typeof source.world?.backdrop?.asset === 'string') keep.add(source.world.backdrop.asset);
    }
  }
  function prune(doc, snapshots = []) {
    if (!store.bank.size) return 0;
    const keep = new Set();
    collectAssets(doc, keep);
    for (const snap of snapshots) collectAssets(snap, keep);
    let removed = 0;
    for (const key of [...store.bank.keys()]) {
      if (!keep.has(key)) { store.bank.delete(key); removed++; }
    }
    return removed;
  }
  function assetStats() {
    let bytes = 0;
    for (const entry of store.bank.values()) bytes += entry.bytes.length;
    return { count: store.bank.size, bytes, keys: [...store.bank.keys()] };
  }
  // Image decoding can yield to other edits. Keep the candidate out of the
  // bank until it is ready, then check capacity against the current document.
  function prepareBackdrop(buffer, label) {
    const backdrop = imageAssetOf(buffer, label);
    return { backdrop, commit:doc => storeBackdrop(backdrop, doc) };
  }
  function addBackdrop(buffer, label, doc = null) {
    return prepareBackdrop(buffer, label).commit(doc);
  }
  function storeBackdrop(img, doc) {
    const existing = findBankEntry(store.bank, img.label, img.bytes, 'image');
    const actual = existing ? existing[1] : img;
    if (doc) {
      const assets = new Set();
      for (const actor of doc.actors || []) {
        for (const item of actor.state?.extras || []) {
          const m = store.bank.get(item.asset);
          if (m) assets.add(m);
        }
      }
      assets.add(actual);
      need([...assets].reduce((n, m) => n + m.bytes.length, 0) <= MAX_ASSET_BYTES, '全场挂件与背景图超过 96 MB');
    }
    const key = existing ? existing[0] : 'asset' + ++store.uid;
    if (!existing) store.bank.set(key, img);
    else if (img.image && !actual.image) actual.image = img.image;
    return { asset: key, entry: actual };
  }
  function getAsset(key) {
    return key ? store.bank.get(key) || null : null;
  }
  function prepareLoad(input) {
    // Parse into a fresh asset bank. A bad file can't corrupt an open scene.
    const startUid = store.uid;
    const temp = { uid:startUid, bank:new Map(), decoded:new Map() };
    const codec = createEngine(temp,stock).assets;
    const next = decodeDocument(input,codec,temp);
    let size = 0;
    for (const entry of temp.bank.values()) size += entry.bytes.length;
    need(size <= MAX_ASSET_BYTES, '导入资源超过 96 MB');
    return {
      backdrop:temp.bank.get(next.doc.world.backdrop.asset),
      commit() {
        need(store.uid === startUid, '载入期间资源已变更，请重新打开项目');
        return activate(temp, next);
      }
    };
  }
  function load(input) {
    return prepareLoad(input).commit();
  }
  function activate(temp, next) {
    const remap = new Map();
    for (const [key, entry] of temp.bank) {
      const existing = findBankEntry(store.bank, entry.label, entry.bytes, entry.kind || 'mesh');
      if (existing) {
        if (entry.image && !existing[1].image) existing[1].image = entry.image;
        remap.set(key, existing[0]);
      }
      else store.bank.set(key, entry);
    }
    if (remap.size) {
      for (const actor of next.doc.actors) {
        for (const item of actor.state.extras) {
          if (remap.has(item.asset)) item.asset = remap.get(item.asset);
        }
      }
      const bg = next.doc.world?.backdrop?.asset;
      if (bg && remap.has(bg)) next.doc.world.backdrop.asset = remap.get(bg);
    }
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
    if (group) outputs.push(...objects(doc,outputs));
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
  // Separate scene slots, transforms and asset map. Only immutable mesh
  // sources used by this actor are needed for the neutral studio preview.
  function previewActor(copy,source=store.bank){
    const actor=activeActor(copy),session=createSession(stock);
    const bank=session.engine(actor.id).store.bank;
    for(const o of actor.state.extras)if(o.visible){
      const entry=source.get(o.asset);
      need(entry && entry.kind!=='image','预览缺少挂件网格');
      bank.set(o.asset,entry);
    }
    actor.state.guide=true;
    actor.state.tape=false;
    return session.layers(copy)[0];
  }
  return { engine, layers, objects, isolated, previewActor, save, load, prepareLoad, exportGLB, prune, assetStats, addBackdrop, prepareBackdrop, getAsset, clear:()=>slots.clear() };
}
