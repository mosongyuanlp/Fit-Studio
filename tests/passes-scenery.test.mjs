import test from 'node:test';
import assert from 'node:assert/strict';
import { createSession } from '../src/project/session.js';
import { newProject, addActor } from '../src/project/document.js';
import { addObject, landObject, objectPose, reparentObject } from '../src/project/objects.js';
import { standOnStep } from '../src/project/seating.js';
import { wearLook } from '../src/equipment/catalog.js';
import { assetOf } from '../src/io/mesh-reader.js';
import { depthBounds, segmentPalette, cameraManifest } from '../src/render/passes.js';
import { boundsOf } from '../src/render/framing.js';
import { loadUI } from './harness.mjs';

const readGLB = bytes => JSON.parse(new TextDecoder().decode(bytes.slice(20, 20 + new DataView(bytes.buffer).getUint32(12, true))));

function mockSurface(canvas) {
  const obj = {
    canvas, NO_ERROR: 0, getError: () => 0,
    get drawingBufferWidth() { return canvas.width; },
    get drawingBufferHeight() { return canvas.height; }
  };
  return new Proxy(obj, { get: (o, k) => (k in o ? o[k] : () => 1) });
}

test('wall and steps have exact bounds, stand on rotated/scaled steps, round-trip and export as world roots', () => {
  const session = createSession(), doc = newProject();
  const wall = addObject(doc, 'wall');
  const steps = addObject(doc, 'steps');
  const layers = session.objects(doc);
  const wallBox = boundsOf(layers.find(l => l.object.id === wall.id));
  const stepBox = boundsOf(layers.find(l => l.object.id === steps.id));
  assert.deepEqual(wallBox.size.map(Math.round), [2400, 2200, 140]);
  assert.deepEqual(stepBox.size.map(Math.round), [1200, 540, 960]);
  assert(Math.abs(wallBox.lo[1]) < 0.01);
  assert(Math.abs(stepBox.lo[1]) < 0.01);

  // Tilted landing precision for architectural props.
  doc.world.ground.y = 65;
  Object.assign(wall, { rotation: [12, 0, -8] });
  landObject(doc, wall, layers.find(l => l.object.id === wall.id).model);
  const tWall = objectPose(wall);
  let low = Infinity;
  for (const n of layers[0].model.nodes) for (const m of Object.values(n.data)) {
    for (let i = 0; i < m.v.length; i += 3) {
      low = Math.min(low, tWall.p[1] + tWall.r[0][1] * m.v[i] + tWall.r[1][1] * m.v[i + 1] + tWall.r[2][1] * m.v[i + 2]);
    }
  }
  assert(Math.abs(low - 65) <= 0.51);
  wall.rotation = [0, 0, 0];
  wall.position[1] = 0;
  doc.world.ground.y = 0;

  // Rotated and scaled steps place actors at exact scaled heights while preserving pose.
  Object.assign(steps, { position: [200, 0, -100], rotation: [0, 30, 0], scale: 120 });
  const a = doc.actors[0];
  a.state.stance = 'walk';
  const b = addActor(doc, 'M');
  standOnStep(a, steps, 1);
  standOnStep(b, steps, 3);
  assert.equal(a.position[1], 216);
  assert.equal(b.position[1], 648);
  assert.equal(a.rotation[1], 30);
  assert.equal(b.rotation[1], 30);
  assert.equal(a.state.stance, 'walk');

  // Round-trip save/load & GLB root nodes.
  assert.deepEqual(session.load(session.save(doc)).doc, doc);
  for (const rigged of [false, true]) {
    const glb = readGLB(session.exportGLB(doc, true, rigged, 'both', true));
    const roots = glb.scenes[0].nodes.map(i => glb.nodes[i]);
    assert(roots.some(r => r.extras?.object === wall.id && r.extras?.kind === 'wall'));
    assert(roots.some(r => r.extras?.object === steps.id && r.extras?.kind === 'steps'));
  }

  // Reject invalid states atomically.
  const bad = { ...steps, rotation: [10, 30, 0] };
  assert.throws(() => standOnStep(a, bad, 2));
  const actorLayers = session.layers(doc, true);
  const held = reparentObject(steps, { actor: 'p1', anchor: 'Belt' }, actorLayers);
  assert.throws(() => standOnStep(b, held, 1));
});

test('object panel shows step alignment controls only for steps and supports single-step undo', () => {
  const { app, $, click } = loadUI(process.env.STUDIO_HTML || 'dist/FitStudio_V5.html');
  click('tab', 'scene');
  click('create', 'wall');
  assert.equal($('stepLevels').hidden, true);
  click('create', 'steps');
  assert.equal($('stepLevels').hidden, false);
  const startY = app.doc.actors[0].position[1];
  click('step', '2');
  assert.equal(app.doc.actors[0].position[1], 360);
  $('undo').click();
  assert.equal(app.doc.actors[0].position[1], startY);
});

test('depthBounds, segmentPalette and fit-camera v1 manifest cover orthographic/perspective and all print routes', () => {
  const session = createSession(), doc = newProject();
  const a = doc.actors[0];
  wearLook(a.state, 'rescue');
  const engine = session.engine('p1');
  engine.assets.addMesh(a.state, assetOf(engine.samples.examples().radio.buffer, '对讲机.glb'), 'Chest');
  const b = addActor(doc, 'M');
  wearLook(b.state, 'daily');
  b.position = [820, 0, -240];
  addObject(doc, 'wall');
  addObject(doc, 'steps');

  const actors = session.layers(doc, true);
  const layers = [...actors, ...session.objects(doc, actors)];
  const orthoView = { yaw: 0, pitch: 0.1, roll: 0, span: 2200, target: [0, 900, 0], aspect: '4:3', focal: 0 };
  const perspView = { ...orthoView, focal: 50 };
  const eye = [0, 0, 1];
  const oBounds = depthBounds(layers, null, orthoView, eye);
  const pBounds = depthBounds(layers, null, perspView, eye);
  assert(oBounds.nearMm > 0 && oBounds.farMm > oBounds.nearMm && oBounds.auto);
  assert(pBounds.nearMm > 0 && pBounds.farMm > pBounds.nearMm && pBounds.auto);
  const manual = depthBounds(layers, null, orthoView, eye, { autoDepth: false, nearMm: 900, farMm: 4200 });
  assert.equal(manual.auto, false);
  assert.equal(manual.nearMm, 900);
  assert.equal(manual.farMm, 4200);

  const pal = segmentPalette(layers, null);
  const colors = new Set(pal.segments.map(s => s.color));
  assert.equal(colors.size, pal.segments.length);
  assert(!colors.has('#000000'));
  assert(pal.segments.some(s => s.kind === 'actor'));
  assert(pal.segments.some(s => s.kind === 'hair'));
  assert(pal.segments.some(s => s.kind === 'gear'));
  assert(pal.segments.some(s => s.kind === 'extra'));
  assert(pal.segments.some(s => s.kind === 'object' && s.objectKind === 'wall'));
  assert(pal.segments.some(s => s.kind === 'object' && s.objectKind === 'steps'));

  const manifest = cameraManifest(doc, '全景', 640, 480, false, perspView, pBounds, pal.segments);
  assert.equal(manifest.format, 'fit-camera');
  assert.equal(manifest.version, 1);
  assert.equal(manifest.camera.projection, 'perspective');
  assert.equal(manifest.segments.length, pal.segments.length);
  assert(manifest.segments.every(s => !('rgb' in s)));

  // All 3 new print routes run cleanly without altering live state or history.
  const { app, $ } = loadUI(process.env.STUDIO_HTML || 'dist/FitStudio_V5.html', mockSurface, '#staging');
  const snapshot = () => JSON.stringify([app.doc, app.renderer.viewState, app.history.historyList]);
  const before = snapshot();
  const cfg = { ...app.compose.prints.options(), px: 640, ratio: 4 / 3, range: 'scene', floor: true, alpha: false };
  const depthOut = app.compose.prints.generate({ ...cfg, mode: 'depth' });
  assert.equal(depthOut.pages.length, 1);
  assert.equal(depthOut.camera.depth.nearMm > 0, true);
  const idOut = app.compose.prints.generate({ ...cfg, mode: 'idmap' });
  assert.equal(idOut.pages.length, 1);
  assert(idOut.camera.segments.length >= 6);
  const packOut = app.compose.prints.generate({ ...cfg, mode: 'passes' });
  assert.equal(packOut.pages.length, 4);
  assert.equal(packOut.camera.image.width, 640);
  assert.equal(packOut.camera.image.height, 480);
  assert.equal(snapshot(), before);

  // Manual range toggle & invalid range validation in print panel.
  $('picture').click();
  $('printMode').value = 'passes';
  $('printMode').onchange();
  assert.equal($('depthOptions').hidden, false);
  $('depthAuto').checked = false;
  $('depthAuto').onchange();
  assert.equal($('depthFields').hidden, false);
  assert.equal($('makePNG').textContent, '导出 ZIP ↓');
});
