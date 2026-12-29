import { createShapes } from '../geometry/mesh.js';
import { createSkin } from '../actors/skin.js';
import { createFace } from '../actors/face.js';
import { createHair } from '../actors/hair.js';
import { createClothes } from '../equipment/clothes.js';
import { createBody } from '../actors/body.js';
import { createCache } from '../actors/cache.js';
import { createRespirator } from '../equipment/respirator.js';
import { createPack } from '../equipment/scba.js';
import { createDive } from '../equipment/dive.js';
import { createEquipment } from '../equipment/assemble.js';
import { createAnchors } from '../equipment/anchors.js';
import { createAssets } from '../project/actor-codec.js';
import { createModel } from '../geometry/assemble.js';
import { createRig } from '../io/rig.js';
import { createWriter } from '../io/export.js';
import { createSamples } from '../equipment/samples.js';

// Mesh buffers and mutable caches belong to exactly one actor or export job.
export function createEngine(store = { uid: 0, bank: new Map() }, stock = {}) {
  const ctx = { store, stock, previousBody: null };
  ctx.shapes = createShapes(ctx);
  ctx.skin = createSkin(ctx);
  ctx.face = createFace(ctx);
  ctx.hair = createHair(ctx);
  ctx.clothes = createClothes(ctx);
  ctx.body = createBody(ctx);
  ctx.cache = createCache(ctx);
  ctx.respirator = createRespirator(ctx);
  ctx.pack = createPack(ctx);
  ctx.dive = createDive(ctx);
  ctx.equipment = createEquipment(ctx);
  ctx.anchors = createAnchors(ctx);
  ctx.assets = createAssets(ctx);
  ctx.model = createModel(ctx);
  ctx.rig = createRig(ctx);
  ctx.writer = createWriter(ctx);
  ctx.samples = createSamples(ctx);
  return ctx;
}
