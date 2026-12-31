import test from 'node:test';
import assert from 'node:assert/strict';
import { assetOf, imageAssetOf, MAX_BACKDROP_BYTES } from '../src/io/mesh-reader.js';
import { createSession } from '../src/project/session.js';
import { newProject, addActor } from '../src/project/document.js';
import { cameraOf, defaultBackdrop, defaultLighting, defaultWorld, lightingPresets, lightDirection, recordShot } from '../src/project/world.js';
import { cameraManifest, depthBounds } from '../src/render/passes.js';
import { loadUI } from './harness.mjs';

function mockSurface(canvas) {
  const obj = {
    canvas, NO_ERROR: 0, getError: () => 0,
    get drawingBufferWidth() { return canvas.width; },
    get drawingBufferHeight() { return canvas.height; }
  };
  return new Proxy(obj, { get: (o, k) => (k in o ? o[k] : () => 1) });
}

function makePng(w, h) {
  const b = new Uint8Array(33);
  const dv = new DataView(b.buffer);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  dv.setUint32(8, 13, false);
  b.set([0x49, 0x48, 0x44, 0x52], 12);
  dv.setUint32(16, w, false);
  dv.setUint32(20, h, false);
  b[24] = 8; b[25] = 6;
  return b;
}

function makeJpeg(w, h) {
  const b = new Uint8Array(32);
  const dv = new DataView(b.buffer);
  b.set([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0], 0);
  dv.setUint16(10, 17, false);
  b[12] = 8;
  dv.setUint16(13, h, false);
  dv.setUint16(15, w, false);
  b.set([0xff, 0xd9], 30);
  return b;
}

function makeWebpVP8L(w, h) {
  const b = new Uint8Array(28);
  const dv = new DataView(b.buffer);
  b.set([0x52, 0x49, 0x46, 0x46], 0);
  dv.setUint32(4, 20, true);
  b.set([0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x4c], 8);
  dv.setUint32(16, 8, true);
  b[20] = 0x2f;
  dv.setUint32(21, ((w - 1) & 0x3fff) | (((h - 1) & 0x3fff) << 14), true);
  return b;
}

test('imageAssetOf parses PNG, JPEG and WebP headers and rejects invalid formats', () => {
  const png = imageAssetOf(makePng(320, 180).buffer, 'studio.png');
  assert.equal(png.kind, 'image');
  assert.equal(png.mime, 'image/png');
  assert.equal(png.width, 320);
  assert.equal(png.height, 180);

  const jpg = imageAssetOf(makeJpeg(1024, 768).buffer, 'ref.jpg');
  assert.equal(jpg.mime, 'image/jpeg');
  assert.equal(jpg.width, 1024);
  assert.equal(jpg.height, 768);

  const webp = imageAssetOf(makeWebpVP8L(64, 48).buffer, 'bg.webp');
  assert.equal(webp.mime, 'image/webp');
  assert.equal(webp.width, 64);
  assert.equal(webp.height, 48);

  const badInputs = [
    new ArrayBuffer(8),
    new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>').buffer,
    new Uint8Array(40).buffer,
    makePng(0, 10).buffer,
    makePng(9000, 10).buffer
  ];
  for (const buf of badInputs) assert.throws(() => imageAssetOf(buf, 'bad.png'));
});

test('lighting and backdrop migrate cleanly, validate atomically and round-trip embedded images', () => {
  const session = createSession(), doc = newProject();
  const legacy = session.save(doc);
  delete legacy.world.lighting;
  delete legacy.world.backdrop;
  const migrated = session.load(legacy).doc;
  assert.deepEqual(migrated.world.lighting, defaultLighting());
  assert.deepEqual(migrated.world.backdrop, defaultBackdrop());

  const png = makePng(64, 32);
  const { asset } = session.addBackdrop(png.buffer, 'sky.png', migrated);
  assert.equal(session.addBackdrop(png.buffer.slice(0), 'sky.png', migrated).asset, asset);
  assert.equal(session.assetStats().count, 1);

  migrated.world.lighting = structuredClone(lightingPresets.cinema);
  Object.assign(migrated.world.backdrop, { mode: 'image', asset, label: 'sky.png', fit: 'contain', opacity: 0.72 });

  const saved = session.save(migrated);
  assert.equal(saved.assets[asset].mime, 'image/png');
  const reloaded = session.load(saved).doc;
  assert.deepEqual(reloaded.world.lighting, lightingPresets.cinema);
  assert.equal(reloaded.world.backdrop.mode, 'image');
  assert.equal(reloaded.world.backdrop.fit, 'contain');
  assert.equal(reloaded.world.backdrop.opacity, 0.72);
  assert.equal(reloaded.world.backdrop.asset, asset);
  assert.equal(session.assetStats().count, 1);

  const dir = lightDirection(-90, 0);
  assert(Math.abs(dir[0] + 1) < 1e-6 && Math.abs(dir[1]) < 1e-6 && Math.abs(dir[2]) < 1e-6);

  const corruptions = [
    p => { p.world.lighting.space = 'solar'; },
    p => { p.world.lighting.key = 9; },
    p => { p.world.lighting.keyColor = 'orange'; },
    p => { p.world.lighting.shadows = 'yes'; },
    p => { p.world.backdrop.mode = 'video'; },
    p => { p.world.backdrop.fit = 'stretch'; },
    p => { p.world.backdrop.opacity = 1.5; },
    p => { p.world.backdrop.top = 'blue'; },
    p => { delete p.assets[asset]; }
  ];
  for (const mutate of corruptions) {
    const bad = structuredClone(saved);
    mutate(bad);
    assert.throws(() => session.load(bad));
  }
  assert.equal(session.assetStats().count, 1);
  // Backdrop image asset must not be accepted as an actor extra mesh.
  const cross = structuredClone(saved);
  cross.actors[0].state.extras.push({
    asset, id: 'Extra1', label: 'sky.png', anchor: 'Chest',
    visible: true, center: true, scale: 100, stretch: [100, 100, 100], tint: false, color: '#ffffff'
  });
  assert.throws(() => session.load(cross));
});

test('a pending project image is isolated until commit and cannot replace a newer resource', () => {
  const source = createSession(), next = newProject();
  const png = makePng(32, 64).buffer;
  const { asset } = source.addBackdrop(png, 'next.png', next);
  Object.assign(next.world.backdrop, { mode: 'image', asset });
  const data = source.save(next);
  const session = createSession(), current = newProject();
  const engine = session.engine('p1');
  const pending = session.prepareLoad(data);
  assert.equal(pending.backdrop.width, 32);
  assert.equal(session.assetStats().count, 0);
  assert.equal(session.engine('p1'), engine);
  const actual = session.addBackdrop(makePng(8, 8).buffer, 'current.png', current);
  assert.throws(() => pending.commit());
  assert.equal(session.getAsset(actual.asset), actual.entry);
  const valid = session.prepareLoad(data);
  const decoded = { width: 32, height: 64 };
  valid.backdrop.image = decoded;
  const applied = valid.commit();
  assert.equal(session.getAsset(applied.doc.world.backdrop.asset).image, decoded);
  assert.equal(session.assetStats().count, 2);

  const active = session.engine('p1');
  const mesh = assetOf(active.samples.examples().radio.buffer, 'radio.glb');
  const prop = active.assets.addMesh(current.actors[0].state, mesh, 'Chest');
  current.world.backdrop.asset = prop.asset;
  assert.throws(() => session.save(current), /背景图/);
});

test('camera focus and DoF persist in bookmarks, omit zeros, and export in fit-camera v1', () => {
  const session = createSession(), doc = newProject();
  const base = { yaw: 0.2, pitch: 0.05, span: 2000, target: [0, 900, 0], roll: 0, aspect: '4:3', focal: 50, focus: 0, dof: 0 };
  const cleaned = cameraOf(base);
  assert.equal('focus' in cleaned, false);
  assert.equal('dof' in cleaned, false);
  assert.throws(() => cameraOf({ ...base, focus: 20000 }));
  assert.throws(() => cameraOf({ ...base, dof: 120 }));

  const focused = { ...base, focus: -450, dof: 72 };
  recordShot(doc, '前景虚化', focused, true);
  const reloaded = session.load(session.save(doc, { camera: focused, group: true }));
  assert.equal(reloaded.doc.shots[0].camera.focus, -450);
  assert.equal(reloaded.doc.shots[0].camera.dof, 72);
  assert.equal(reloaded.camera.focus, -450);
  assert.equal(reloaded.camera.dof, 72);

  const b = addActor(doc, 'M');
  b.position = [800, 0, -450];
  const bounds = depthBounds(session.layers(doc, true), null, focused, [0, 0, 1]);
  const manifest = cameraManifest(doc, '前景虚化', 640, 480, false, focused, bounds, []);
  assert.equal(manifest.camera.focusOffsetMm, -450);
  assert.equal(manifest.camera.focusDistanceMm, Math.round((bounds.refD - 450) * 100) / 100);
  assert.equal(manifest.camera.dof, 72);
});

test('composition UI handles lighting presets, backdrop GC across undo/redo, and one-click actor focus', async () => {
  const { app, $, click } = loadUI(process.env.STUDIO_HTML || 'dist/FitStudio_V5.html', mockSurface, '#duo');
  $('composeOpen').click();
  click('pane', 'stageLook');
  const startCount = app.history.historyList.length;
  click('light', 'rim');
  assert.deepEqual({ ...app.doc.world.lighting }, lightingPresets.rim);
  assert.equal(app.history.historyList.length, startCount + 1);
  $('light_space').value = 'world';
  $('light_space').onchange();
  assert.equal(app.doc.world.lighting.space, 'world');

  // Invalid backdrop import leaves history and bank untouched.
  const beforeBad = app.history.historyList.length;
  await assert.rejects(() => app.compose.installBackdrop(new Uint8Array(32).buffer, 'bad.png'));
  assert.equal(app.history.historyList.length, beforeBad);
  assert.equal(app.session.assetStats().count, 0);

  // Valid backdrop import -> clear -> undo -> redo -> branch overwrite reclaims asset.
  const { asset } = await app.compose.installBackdrop(makePng(48, 24).buffer, 'ref.png');
  assert.equal(app.doc.world.backdrop.mode, 'image');
  assert.equal(app.doc.world.backdrop.asset, asset);
  assert.equal(app.session.assetStats().count, 1);
  $('clearBackdrop').click();
  assert.equal(app.doc.world.backdrop.mode, 'gradient');
  assert.equal(app.session.assetStats().count, 1);
  $('undo').click();
  assert.equal(app.doc.world.backdrop.asset, asset);
  $('redo').click();
  assert.equal(app.doc.world.backdrop.mode, 'gradient');
  // Step back past the import: the asset now lives only in the redo stack and must survive.
  $('undo').click();
  $('undo').click();
  assert.equal(app.doc.world.backdrop.asset, undefined);
  assert.equal(app.session.assetStats().count, 1);
  // A new edit drops the redo branch, which releases the unreferenced image.
  click('light', 'noon');
  assert.equal(app.session.assetStats().count, 0);

  // One-click focus aligns camera focal plane with foreground vs background actor.
  click('pane', 'shots');
  app.doc.actors[0].position = [0, 0, 450];
  app.doc.actors[0].rotation = [0, 0, 0];
  app.doc.actors[1].position = [0, 0, -450];
  app.doc.actors[1].rotation = [0, 0, 0];
  app.camera.rebuild();
  app.renderer.setCamera(0, 0, 2400, [0, 900, 0]);
  app.cast.select('p1');
  const hBefore = app.history.historyList.length;
  $('focusActor').click();
  const f1 = app.renderer.viewState.focus;
  assert(f1 < -300, 'Expected negative focus offset for foreground actor, got ' + f1);
  app.cast.select('p2');
  $('focusActor').click();
  const f2 = app.renderer.viewState.focus;
  assert(f2 > 300, 'Expected positive focus offset for background actor, got ' + f2);
  assert.equal(app.history.historyList.length, hBefore);
  $('focusTarget').click();
  assert.equal(app.renderer.viewState.focus, undefined);

  // Technical outputs stay isolated from live lighting/backdrop/focus state.
  const snap = () => JSON.stringify([app.doc, app.renderer.viewState, app.history.historyList]);
  const s0 = snap();
  app.compose.prints.generate({ ...app.compose.prints.options(), px: 640, ratio: 4 / 3, range: 'scene', mode: 'shot', floor: false, alpha: false });
  assert.equal(snap(), s0);
});

test('focus readout follows the exported reference plane, including tightly cropped orthographic shots', () => {
  const { app, $ } = loadUI(process.env.STUDIO_HTML || 'dist/FitStudio_V5.html', mockSurface, '#duo');
  const prints = app.compose.prints;
  app.doc.actors[0].position = [0, 0, 450];
  app.camera.rebuild();
  app.renderer.setCamera(0, 0, 320, [0, 1500, 0]);
  $('useFloor').checked = false;
  app.compose.open('shots');
  function checkDistance() {
    const out = prints.generate({ ...prints.options(), mode: 'passes', px: 640 });
    const { distanceMm, focusDistanceMm } = out.camera.camera;
    assert.equal($('focusReadout').textContent, `观察 ${Math.round(distanceMm)} · 对焦 ${Math.round(focusDistanceMm)} mm`);
    return distanceMm;
  }
  const initial = checkDistance();
  assert(initial > 320, 'the nearest subject must stay in front of the orthographic reference plane');
  app.cast.select('p1');
  app.doc.actors[0].position[2] += 600;
  app.cast.updatePlacement();
  assert(checkDistance() > initial + 500, 'moving the foreground actor must invalidate the projected bounds');
  $('focusActor').click();
  assert(app.renderer.viewState.focus < 0);
  checkDistance();
  app.compose.open('prints');
  $('printMode').value = 'passes';
  $('printMode').onchange();
  const prior = $('printHint').textContent;
  $('useFloor').checked = true;
  $('useFloor').onchange();
  assert.notEqual($('printHint').textContent, prior);
  const { depth } = prints.generate({ ...prints.options(), px: 640 }).camera;
  assert($('printHint').textContent.includes(`${depth.nearMm} – ${depth.farMm} mm`));
  app.compose.open('shots');
  checkDistance();
  $('lens').value = '50';
  $('lens').onchange();
  assert.equal(checkDistance(), 1333.33);
});

test('DoF slider and numeric field follow bookmarks without leaking blur into a project without a camera', () => {
  const { app, $ } = loadUI(process.env.STUDIO_HTML || 'dist/FitStudio_V5.html', mockSurface);
  const old = app.session.save(app.doc);
  app.compose.open('shots');
  const slider = $('dofRange'), field = $('dofFields').children[1].children[0];
  assert(slider, 'missing live depth-of-field control');
  const before = app.history.historyList.length;
  slider.value = '85';
  slider.oninput();
  assert.equal(app.renderer.viewState.dof, 85);
  assert.equal(+field.value, 85);
  field.value = '42';
  field.onchange();
  assert.equal(+slider.value, 42);
  assert.equal(app.history.historyList.length, before);
  $('storeShot').click();
  $('clearDof').click();
  assert.equal(+slider.value, 0);
  assert.equal(app.renderer.viewState.dof, undefined);
  app.compose.recall(app.doc.shots[0]);
  assert.equal(+slider.value, 42);
  app.saves.openProject(old, false);
  assert.equal(app.renderer.viewState.dof, undefined);
  assert.equal(+slider.value, 0);
});

test('file selection rejects oversized images before reading and ignores late background imports', async () => {
  const { app, $ } = loadUI(process.env.STUDIO_HTML || 'dist/FitStudio_V5.html', mockSurface);
  const importFile = file => $('backdropFile').onchange({ target: { files: [file] } });
  let read = false;
  await importFile({ name: 'large.png', size: MAX_BACKDROP_BYTES + 1, arrayBuffer() { read = true; } });
  assert.equal(read, false);
  const start = app.history.historyList.length;
  const pending = () => {
    let finish;
    const data = new Promise(resolve => { finish = resolve; });
    const done = importFile({ name: 'slow.png', size: 33, arrayBuffer: () => data });
    return () => { finish(makePng(64, 32).buffer); return done; };
  };
  const first = pending();
  app.saves.openProject(app.session.save(app.doc), false);
  await first();
  assert.equal(app.doc.world.backdrop.asset, undefined);
  assert.equal(app.session.assetStats().count, 0);
  assert.equal(app.history.historyList.length, start);
  const second = pending();
  await importFile({ name: 'new.png', size: 33, arrayBuffer: () => makePng(8, 8).buffer });
  await second();
  assert.equal(app.doc.world.backdrop.label, 'new.png');
  assert.equal(app.session.assetStats().count, 1);
  assert.equal(app.history.historyList.length, start + 1);
  assert.doesNotThrow(() => app.session.save(app.doc));
});
