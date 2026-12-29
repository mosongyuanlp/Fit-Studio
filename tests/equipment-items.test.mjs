import test from 'node:test';
import assert from 'node:assert/strict';
import { equipmentEntries } from '../src/equipment/items/index.js';
import { wardrobe, looks, wearLook } from '../src/equipment/catalog.js';
import { equipmentList, isolatedEntry, wornEntries } from '../src/equipment/selection.js';
import { gearManifest, gearMesh } from '../src/equipment/package.js';
import { entryGLB } from '../src/equipment/export-entry.js';
import { createSession } from '../src/project/session.js';
import { newProject, addActor } from '../src/project/document.js';
import { loadUI } from './harness.mjs';
import { assetOf } from '../src/io/mesh-reader.js';

test('individual equipment entries drive the complete existing wardrobe; every look key remains valid',()=>{
  assert.equal(new Set(equipmentEntries.map(e=>e.id)).size,equipmentEntries.length);
  for(const [slot,[,options]] of Object.entries(wardrobe))for(const [key,label] of Object.entries(options)){
    assert(equipmentEntries.some(e=>e.slot===slot&&e.key===key&&e.label===label));
  }
  for(const look of Object.values(looks))Object.keys(wardrobe).forEach((slot,i)=>assert(Object.hasOwn(wardrobe[slot][1],look[i+1])));
});
test('worn list deduplicates across actors, isolates each slot and exports a single static GLB',()=>{
  const session=createSession(),doc=newProject(),actor=doc.actors[0];
  wearLook(actor.state,'rescue');
  addActor(doc,'copy');
  const entries=wornEntries(doc.actors);
  assert.equal(entries.length,7);
  assert.equal(equipmentList(doc.actors).entries.length,7);
  const layer=session.referenceLayer(actor);
  for(const entry of entries){
    const isolated=isolatedEntry(layer,entry);
    assert(isolated.model.nodes.length>0,entry.id);
    assert(!isolated.model.nodes.some(n=>n.measure),entry.id);
  }
  const mask=entries.find(e=>e.id==='mask.pro'),before=layer.model.nodes.length;
  const bytes=entryGLB(layer,mask);
  const mesh=assetOf(bytes.buffer,'promask.glb');
  assert(mesh.count>500);
  assert.equal(layer.model.nodes.length,before);
  assert.equal(isolatedEntry(layer,mask).model.nodes.some(n=>n.name==='LDV'),false);
});
test('fitgear manifest validates local GLB and preserves the registered gear id on save/reopen',()=>{
  const session=createSession(),doc=newProject(),actor=doc.actors[0],engine=session.engine(actor.id);
  const manifest={format:'fitgear',version:1,id:'example.radio',revision:1,label:'示例',units:'m',axis:'Y-up,+Z-front',anchor:'Chest',model:{file:'radio.glb'},offsetMm:[2,3,4]};
  const data=gearManifest(manifest,engine.anchors.anchors);
  const mesh=gearMesh(data,engine.samples.examples().radio.buffer);
  const item=engine.assets.addMesh(actor.state,mesh,data.anchor);
  item.gearId=data.id;item.gearRevision=data.revision;item.center=false;
  actor.state.offsets[item.id]=data.offset;
  const next=session.load(session.save(doc)).doc;
  assert.equal(next.actors[0].state.extras[0].gearId,'example.radio');
  assert.deepEqual(next.actors[0].state.offsets[item.id],[2,3,4]);
  assert(wornEntries(next.actors).some(e=>e.id==='example.radio@1'));
  for(const bad of [{...manifest,anchor:'Unknown'},{...manifest,model:{file:'../radio.glb'}},{...manifest,units:'mm'},{...manifest,id:'BAD'}])assert.throws(()=>gearManifest(bad,engine.anchors.anchors));
});

test('equipment package import consumes selected local GLB exactly once',async()=>{
  const {app,$,click}=loadUI('dist/FitStudio_V5.html');
  click('tab','addons');
  const bytes=app.engine.samples.examples().radio;
  const manifest={format:'fitgear',version:1,id:'example.radio',revision:2,label:'测试装备',units:'m',axis:'Y-up,+Z-front',anchor:'Chest',model:{file:'radio.glb'},offsetMm:[1,2,3],rotationDeg:[5,0,0]};
  const files=[{name:'item.fitgear.json',size:200,text:async()=>JSON.stringify(manifest)},
    {name:'radio.glb',size:bytes.length,arrayBuffer:async()=>bytes.buffer}];
  await $('importFile').onchange({target:{files,value:''}});
  assert.equal(app.state.extras.length,1);
  const item=app.state.extras[0];
  assert.equal(item.gearId,'example.radio');
  assert.equal(item.gearRevision,2);
  assert.equal(item.center,false);
  assert.deepEqual(Array.from(app.state.offsets[item.id]),[1,2,3]);
  assert.deepEqual(Array.from(app.state.angles[item.id]),[5,0,0]);
});
