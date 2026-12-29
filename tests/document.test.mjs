import test from 'node:test';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { createSession } from '../src/project/session.js';
import { newProject, addActor, removeActive } from '../src/project/document.js';
import { assetOf } from '../src/io/mesh-reader.js';
import { wearLook } from '../src/equipment/catalog.js';

test('V4 projects retain their original neck when migrated',()=>{
  const v4=JSON.parse(fs.readFileSync(new URL('./fixtures/v4.json',import.meta.url)));
  const session=createSession();
  const loaded=session.load(v4);
  assert.equal(loaded.legacy,true);
  const s=loaded.doc.actors[0].state;
  assert.equal(s.shape.neckDelta,0);
  assert.deepEqual(s.kit,v4.state.kit);
  const round=session.save(loaded.doc);
  assert.equal(round.format,'fit5');
  assert.deepEqual(session.load(round).doc,loaded.doc);
});

test('project round trip preserves positions, neck, active actor and camera',()=>{
  const session=createSession(), doc=newProject();
  const b=addActor(doc,'M');
  b.rotation=[-3,60,0];b.position=[650,124,20];b.state.shape.neckDelta=-22;
  wearLook(b.state,'rescue');
  const camera={yaw:.7,pitch:.06,span:1300,target:[100,1100,0],roll:0};
  const payload=session.save(doc,{camera,group:true});
  const restored=session.load(JSON.parse(JSON.stringify(payload)));
  assert.deepEqual(restored.doc,doc);
  assert.deepEqual(restored.camera,camera);
  assert.equal(restored.group,true);
});

test('unknown format and duplicate ids are rejected before applying any state',()=>{
  const session=createSession(),doc=newProject();
  addActor(doc,'copy');
  const original=session.layers(doc)[0].model;
  for (const bad of [{format:'fit9'},{...session.save(doc),version:4}]){
    assert.throws(()=>session.load(bad));
  }
  const bad=session.save(doc);
  bad.actors[1].id='p1';
  assert.throws(()=>session.load(bad));
  assert.equal(session.engine(doc.active),original);
  assert.equal(doc.actors[1].id,'p2');
  addActor(doc,'F');addActor(doc,'M');
  assert.throws(()=>addActor(doc,'M'));
  while(doc.actors.length>1)removeActive(doc);
  assert.throws(()=>removeActive(doc));
});

test('prop geometry is embedded once, placement remains independent after cloning',()=>{
  const session=createSession(),doc=newProject(),engine=session.engine('p1');
  const samples=engine.samples.examples();
  for (const key of ['radio','fieldCase','Brow','Wrist_L'])assert(samples[key].length>100);
  const prop=engine.assets.addMesh(doc.actors[0].state,assetOf(samples.radio.buffer,'radio'),'Chest');
  const clone=addActor(doc,'copy');
  clone.state.offsets[prop.id]=[120,30,0];
  const file=session.save(doc), next=session.load(file).doc;
  assert.equal(Object.keys(file.assets).length,1);
  assert.equal(Object.keys(session.save(next).assets).length,1);
  assert.deepEqual(next.actors[1].state.offsets[prop.id],[120,30,0]);
  assert(!next.actors[0].state.offsets[prop.id]);
});

test('missing attachment bytes cannot replace an open project',()=>{
  const session=createSession(),doc=newProject(),engine=session.engine('p1');
  const samples=engine.samples.examples();
  const item=engine.assets.addMesh(doc.actors[0].state,assetOf(samples.radio.buffer,'radio.glb'));
  const file=session.save(doc);
  delete file.assets[item.asset];
  assert.throws(()=>session.load(file),/挂件/);
  assert.equal(session.engine('p1'),engine);
  assert.equal(Object.keys(session.save(doc).assets).length,1);
});
