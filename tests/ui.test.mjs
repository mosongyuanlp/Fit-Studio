import test from 'node:test';
import assert from 'node:assert/strict';
import { loadUI } from './harness.mjs';
const file = process.env.STUDIO_HTML || 'dist/FitStudio_V5_Core.html';

test('offline UI · neck, history, independent characters, positions and save', () => {
  const {app, $, click, downloads}=loadUI(file);
  assert.equal(app.state.shape.neckDelta, -12);
  click('tab','figure');
  $('checkNeck').click();
  click('neck','-22');
  assert.equal(app.engine.roots.fit.neckProfile.delta,-22);
  $('undo').click();
  assert.equal(app.state.shape.neckDelta,-12);
  $('redo').click();
  assert.equal(app.state.shape.neckDelta,-22);
  $('faceCheck').click();
  assert.equal(app.profileView,true);
  $('bodyAll').click();
  click('tab','scene');
  click('spawn','M');
  assert.equal(app.doc.actors.length,2);
  assert.equal(app.state.sex,'M');
  const slider=$('offsetRows').children[0].children[1];
  slider.value=1234; slider.oninput();
  assert.equal(app.layers[1].transform.p[0],1234);
  $('editActor').click();
  click('neck','12');
  assert.equal(app.doc.actors[0].state.shape.neckDelta,-22);
  assert.equal(app.doc.actors[1].state.shape.neckDelta,12);
  click('tab','scene'); $('save').click();
  assert(downloads[0].endsWith('.fit.json'));
  $('dropActor').click();
  assert.equal(app.doc.actors.length,1);
  $('undo').click();assert.equal(app.doc.actors.length,2);
});

test('offline UI · fit, equipment, hair, presets and personal shelf', () => {
  const {app, $, click} = loadUI(file);
  app.closet.lookBtns.rescue.click();click('tab','gear');
  $('release').click();assert.equal(app.state.mode,'loose');
  $('snap').click();assert.equal(app.state.mode,'scba');
  click('tab','hair');$('cuts').children[1].click();
  assert.equal(app.state.hair.style,'pony');
  click('tab','pose');click('pose','walk');assert.equal(app.state.stance,'walk');
  click('tab','library');app.closet.lookBtns.dive.click();
  assert(app.engine.roots.primary);assert(app.engine.roots.stage);
  $('pinLook').click();
  click('tab','addons');$('watch').click();$('collect').click();
  assert.equal(app.state.extras.length,1);
  assert.equal(app.shelf.catalogue.size,2);
});

test('registered prop buttons attach to the intended actor and survive a round trip',()=>{
  const {app,$,click}=loadUI(file);
  click('tab','addons');
  $('prop_radio').click();
  $('prop_fieldCase').click();
  const actor=app.state;
  assert.equal(actor.extras.length,2);
  assert.equal(actor.extras[0].anchor,'Chest');
  assert.equal(actor.extras[1].anchor,'Hand_R');
  assert.equal(actor.offsets[actor.extras[0].id][0],-66);
  const {doc}=app.session.load(app.session.save(app.doc));
  assert.equal(doc.actors[0].state.extras[1].anchor,'Hand_R');
  assert.equal(app.session.layers(doc)[0].model.nodes.some(n=>n.name===actor.extras[0].id),true);
});
