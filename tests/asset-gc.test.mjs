import test from 'node:test';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { createSession } from '../src/project/session.js';
import { newProject, addActor } from '../src/project/document.js';
import { assetOf } from '../src/io/mesh-reader.js';
import { loadUI } from './harness.mjs';

const beltPouch = JSON.parse(fs.readFileSync(new URL('../examples/gear/extra.beltPouch.fitgear.json', import.meta.url), 'utf8'));
const browser = process.env.STUDIO_HTML || 'dist/FitStudio_V5.html';

test('session bank deduplicates identical meshes, reuses on reload, fails atomically and prunes safely', () => {
  const session = createSession(), doc = newProject(), engine = session.engine('p1');
  const samples = engine.samples.examples();
  const radioA = assetOf(samples.radio.buffer, 'radio.glb');
  const radioB = assetOf(samples.radio.buffer.slice(0), 'radio.glb');
  const caseMesh = assetOf(samples.fieldCase.buffer, 'case.glb');

  const p1 = engine.assets.addMesh(doc.actors[0].state, radioA, 'Chest');
  const p2 = engine.assets.addMesh(doc.actors[0].state, radioB, 'Belt');
  assert.equal(p1.asset, p2.asset);
  assert.equal(session.assetStats().count, 1);

  const p3 = engine.assets.addMesh(doc.actors[0].state, caseMesh, 'Hand_R');
  assert.notEqual(p3.asset, p1.asset);
  const before = session.assetStats();
  assert.equal(before.count, 2);

  const saved = session.save(doc);
  const reloaded = session.load(saved);
  assert.deepEqual(session.assetStats(), before);
  assert.equal(reloaded.doc.actors[0].state.extras[0].asset, p1.asset);
  assert.equal(reloaded.doc.actors[0].state.extras[2].asset, p3.asset);

  const corrupt = structuredClone(saved);
  delete corrupt.assets[p3.asset];
  assert.throws(() => session.load(corrupt));
  assert.deepEqual(session.assetStats(), before);

  // Retain via live doc, object snapshot, and serialized JSON snapshot.
  const prunedDoc = newProject();
  const objSnap = structuredClone(doc);
  objSnap.actors[0].state.extras = [p1];
  const jsonSnap = JSON.stringify({ actors: [{ state: { extras: [p3] } }] });
  assert.equal(session.prune(prunedDoc, [objSnap, jsonSnap]), 0);
  assert.equal(session.assetStats().count, 2);
  assert.equal(session.prune(prunedDoc, [objSnap]), 1);
  assert.deepEqual(session.assetStats().keys, [p1.asset]);
  assert.equal(session.prune(prunedDoc, []), 1);
  assert.equal(session.assetStats().count, 0);
});

test('editor retains assets for undo/redo, frees cleared redo and evicted history, keeps shared actor meshes', () => {
  const { app, $, click } = loadUI(browser);
  const cleanDoc = app.session.save(app.doc);

  app.gearFiles.wear(beltPouch, true);
  $('prop_radio').click();
  assert.equal(app.session.assetStats().count, 2);
  const pouchId = app.state.extras[0].id;
  const radioAsset = app.state.extras[1].asset;

  // Remove belt pouch: still kept because historyList references it.
  app.pieceId = pouchId;
  $('remove').click();
  assert.equal(app.session.assetStats().count, 2);
  $('undo').click();
  assert.equal(app.state.extras.length, 2);
  assert(app.session.save(app.doc));
  $('redo').click();
  assert.equal(app.state.extras.length, 1);

  // Install headlamp, undo (lives only in redo stack -> kept), redo, undo, then branch history -> reclaimed.
  $('sample').click();
  assert.equal(app.session.assetStats().count, 3);
  $('undo').click();
  assert.equal(app.session.assetStats().count, 3);
  $('redo').click();
  assert.equal(app.state.extras.length, 2);
  $('undo').click();
  click('tab', 'figure');
  click('neck', '-22');
  assert.equal(app.session.assetStats().count, 2);

  // Duplicate actor so radio is shared, remove radio from actor 1, then evict history past 50 steps.
  click('tab', 'scene');
  click('spawn', 'copy');
  app.cast.select('p1');
  app.pieceId = app.state.extras[0].id;
  $('remove').click();
  for (let i = 0; i < 51; i++) {
    app.history.record();
    app.doc.actors[0].position[0] = i * 5;
  }
  assert.equal(app.session.assetStats().count, 1);
  assert.deepEqual([...app.session.assetStats().keys], [radioAsset]);
  assert(app.session.exportGLB(app.doc, true, false).byteLength > 100);

  // Clearing history and opening a clean project reclaims the last unused asset.
  app.history.historyList.length = 0;
  app.history.future.length = 0;
  app.saves.openProject(cleanDoc, false);
  assert.equal(app.session.assetStats().count, 0);
});
