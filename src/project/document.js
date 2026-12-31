import { defaultWorld, readWorld, readShots, readComposition, cameraOf, triplet } from './world.js';
import { MAX_ASSET_BYTES } from './limits.js';
import { startStudio, wearLook } from '../equipment/catalog.js';
import { measurements } from '../actors/measurements.js';
import { hairBase } from '../core/defaults.js';
import { imageAssetOf, MAX_BACKDROP_BYTES, need } from '../io/mesh-reader.js';
import { reparentObject } from './objects.js';

export const ACTOR_LIMIT = 4;
export const FORMAT = 'fit5';
const safeName = (v, fallback) => String(v || fallback).trim().slice(0, 60) || fallback;

export function newActor(id, sex = 'F') {
  const state = startStudio();
  Object.assign(state, measurements(sex), { sex, hair: hairBase(sex) });
  if (sex === 'M') wearLook(state, 'daily');
  return { id, name: '角色 ' + id.slice(1), position: [0, 0, 0], rotation: [0, 0, 0], state };
}

export function newProject() {
  return { title: '未命名场景', actors: [newActor('p1')], active: 'p1', world:defaultWorld(), shots:[] };
}

export function activeActor(doc) {
  const actor = doc.actors.find(a => a.id === doc.active);
  need(actor, '项目没有选中的角色');
  return actor;
}

export function addActor(doc, kind) {
  need(doc.actors.length < ACTOR_LIMIT, '当前版本每个项目最多四人');
  const prior = activeActor(doc);
  let index = 1;
  while (doc.actors.some(a => a.id === 'p' + index)) index++;
  const actor = newActor('p' + index, kind === 'M' ? 'M' : 'F');
  if (kind === 'copy') {
    actor.state = structuredClone(prior.state);
    actor.name = prior.name.slice(0, 49) + ' 副本 ' + index;
    actor.rotation = [...prior.rotation];
  }
  const offsets = [780, -780, 1560, -1560, 2340, -2340];
  const x = offsets.map(x => x + prior.position[0]).find(x =>
    Math.abs(x) <= 6000 && doc.actors.every(a => Math.abs(a.position[0] - x) >= 640));
  actor.position = [x ?? 0, doc.world.ground.y, prior.position[2]];
  doc.actors.push(actor);
  doc.active = actor.id;
  return actor;
}

export function removeActive(doc,layers) {
  need(doc.actors.length > 1, '至少保留一个角色');
  // Resolve hidden props too, before the actor ID can be reused.
  doc.world.objects=doc.world.objects.map(o=>o.parent?.actor===doc.active?reparentObject(o,null,layers):o);
  doc.actors = doc.actors.filter(a => a.id !== doc.active);
  doc.active = doc.actors.at(-1).id;
}

export function arrangeLine(doc) {
  doc.actors.forEach((a, i) => {
    a.position = [(i - (doc.actors.length - 1) / 2) * 780, doc.world.ground.y, 0];
    a.rotation = [0, 0, 0];
  });
}

// Migrate at the document boundary. Actor payloads reuse the validated fit4 decoder.
export function decodeDocument(d, codec, store = null) {
  need(d && typeof d === 'object', '请载入项目 JSON');
  let doc, group = false, camera = null;
  const scope = ['gear','body','both'].includes(d.scope) ? d.scope : 'both';
  if (d.format === FORMAT) {
    need(d.version === 1 && d.units === 'mm', '此项目需要兼容的新版本');
    need(Array.isArray(d.actors) && d.actors.length && d.actors.length <= ACTOR_LIMIT, '角色数量无效');
    const ids = new Set();
    const actors = d.actors.map(entry => {
      const { id, state } = entry;
      need(/^p[1-9][0-9]{0,6}$/.test(id) && typeof id === 'string' && !ids.has(id), '角色编号无效');
      ids.add(id);
      need(Number.isFinite(state?.shape?.neckDelta), '颈部参数缺失');
      return {
        id, name: safeName(entry.name, id),
        position: triplet(entry.position, 6000), rotation: triplet(entry.rotation, 180),
        state: codec.restoreProject({ format:'fit4', state, assets: d.assets })
      };
    });
    group = d.group === true;
    doc = { title: safeName(d.title, '新项目'), actors, active:d.active, ...readComposition(d,group,scope,actors) };
    if (doc.world.backdrop?.asset) {
      const bgAsset = doc.world.backdrop.asset;
      const blob = d.assets?.[bgAsset];
      need(store && typeof blob?.data === 'string' && blob.data.length <= 4 * Math.ceil(MAX_BACKDROP_BYTES / 3) && typeof blob.name === 'string', '背景图数据缺失或过大');
      need(!store.decoded?.has(bgAsset), '背景图不能引用挂件网格');
      const bytes = Uint8Array.from(atob(blob.data), c => c.charCodeAt(0));
      const img = imageAssetOf(bytes.buffer, blob.name);
      const key = 'asset' + ++store.uid;
      store.bank.set(key, img);
      doc.world.backdrop.asset = key;
      doc.world.backdrop.label = img.label;
    }
    activeActor(doc);
    camera = cameraOf(d.camera);
  } else {
    doc = newProject();
    doc.title = '旧版项目';
    doc.actors[0].state = codec.restoreProject(d);
  }
  const focus=group?'scene':['head','pack','all','full'].includes(d.focus)?d.focus:'full';
  return { doc, scope, group, focus, camera, legacy: d.format !== FORMAT };
}

export function encodeDocument(doc, options, store, encode) {
  const assets = Object.create(null);
  let size = 0;
  for (const actor of doc.actors) {
    for (const item of actor.state.extras) {
      if (Object.hasOwn(assets, item.asset)) continue;
      const entry = store.bank.get(item.asset);
      need(entry && (entry.kind || 'mesh') === 'mesh', '找不到附件网格');
      size += entry.bytes.length;
      need(size <= MAX_ASSET_BYTES, '此项目的独立配件已超过 96 MB，请先减少配件');
      assets[item.asset] = { name: entry.label, data: encode(entry.bytes) };
    }
  }
  const bgKey = doc.world?.backdrop?.asset;
  if (bgKey) {
    const entry = store.bank.get(bgKey);
    need(entry?.kind === 'image' && !Object.hasOwn(assets, bgKey), '找不到背景图资源');
    size += entry.bytes.length;
    need(size <= MAX_ASSET_BYTES, '此项目的独立配件与背景图已超过 96 MB，请先精简资源');
    assets[bgKey] = { name: entry.label, mime: entry.mime, data: encode(entry.bytes) };
  }
  return { format: FORMAT, version: 1, units: 'mm', ...structuredClone(doc), world:readWorld(doc.world,doc.actors), shots:readShots(doc.shots), assets,
    focus:options.group?'scene':options.focus||'full',camera: cameraOf(options.camera), group: !!options.group, scope: options.scope || 'both' };
}
