import test from 'node:test';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { createSession } from '../src/project/session.js';
import { newProject, addActor } from '../src/project/document.js';
import { inventory, ownerOf } from '../src/equipment/inventory.js';
import { sampleLayer, gearGLB } from '../src/equipment/preview.js';
import { registerItems, items, itemsById } from '../src/equipment/registry.js';
import { validateItem, decodeGearMesh } from '../src/equipment/standard.js';
import { wardrobe, wearPiece, wearLook, looks } from '../src/equipment/catalog.js';
import { readPack } from '../scripts/assets.mjs';
import { boundsOf } from '../src/render/framing.js';
import { loadUI } from './harness.mjs';

const example=JSON.parse(fs.readFileSync('examples/gear/extra.beltPouch.fitgear.json'));
const browser=process.env.STUDIO_HTML||'dist/FitStudio_V5.html';

test('one source per selectable value, coverage of eight looks and declared mask pairings',()=>{
  assert.equal(Object.keys(looks).length,8);
  assert.equal(items.length,fs.readdirSync('assets/equipment').filter(k=>k.endsWith('.fitgear.json')).length);
  for(const [slot,[,choices]] of Object.entries(wardrobe))for(const [key,name] of Object.entries(choices)){
    const id=slot+'.'+key,entry=itemsById[id];
    assert.equal(name,entry.name);
    assert.deepEqual(entry,JSON.parse(fs.readFileSync('assets/equipment/'+id+'.fitgear.json')));
    if(slot==='air'&&key!=='none'){
      const s=newProject().actors[0].state;
      wearPiece(s,'air',key);
      assert(entry.compatibleMasks.includes(s.kit.mask));
    }
  }
  const copy={...itemsById['upper.jacket'],id:'upper.newJacket',name:'新夹克'};
  assert.equal(registerItems([...items,copy]).wardrobe.upper[1].newJacket,'新夹克');
  assert.throws(()=>registerItems([...items,items[0]]));
  assert.throws(()=>registerItems([...items,{...copy,model:{...copy.model,base:'missing'}}]));
});

test('all wearable primitives are isolatable, no actor skin or measurement leaks, old looks preserved',()=>{
  const session=createSession(readPack().stock),doc=newProject(),a=doc.actors[0],covered=new Set();
  for(const key of Object.keys(looks)){
    wearLook(a.state,key);
    const layer=session.isolated(a,{...a.state,separateParts:true,tape:true});
    const list=inventory(doc);
    for(const n of layer.model.nodes)for(const k of Object.keys(n.data)){
      if(n.measure||n.name==='Head'||k==='PM_Skin'||n.name.startsWith('Hair'))assert.equal(ownerOf(n,k),null);
    }
    for(const row of list){
      assert(boundsOf(layer,({n,key})=>ownerOf(n,key)===row.slot).size.some(v=>v>5),row.name);
      covered.add(row.id);
    }
    assert.deepEqual(session.load(session.save(doc)).doc,doc);
  }
  for(const rec of items.filter(r=>r.slot!=='extra'&&r.model.kind!=='empty'&&!covered.has(r.id))){
    const layer=sampleLayer(session,a,rec);
    assert(boundsOf(layer).size.some(v=>v>10));
    covered.add(rec.id);
  }
  const layer=sampleLayer(session,a,itemsById['mask.pro']);
  assert(layer.model.nodes.every(n=>!n.avatar&&!n.name.includes('LDV')&&!n.name.includes('FILTER')));
  const glb=gearGLB(layer);
  assert.equal(decodeGearMesh({...example,model:{kind:'glb',data:Buffer.from(glb).toString('base64')}}).count>200,true);
  for(const rec of items.filter(r=>r.slot!=='extra'&&r.model.kind!=='empty'))assert(covered.has(rec.id));
});

test('fitgear static package validates GLB dimensions and rejects invalid content',()=>{
  const mesh=decodeGearMesh(example);
  assert.equal(mesh.count,576);
  assert.deepEqual(mesh.dims.map(Math.round),[112,77,42]);
  for(const change of [d=>d.schema=2,d=>d.id='extra.__proto__',d=>d.anchor='Face',d=>d.slot='upper',
      d=>d.defaults.stretch[0]=0,d=>d.defaults.offset[1]=2001,d=>d.model.data='0000',d=>d.license='',
      d=>d.model.data=d.model.data.slice(0,-12),d=>d.model={kind:'script',url:'irrelevant'}]){
    const d=structuredClone(example);change(d);assert.throws(()=>decodeGearMesh(d));
  }
  const air=structuredClone(itemsById['air.ldv']);
  air.compatibleMasks=[];
  assert.throws(()=>validateItem(air));
});

test('import, share across actors, export list, undo and reload retain stable item ID and placement',()=>{
  const {app,$}=loadUI(browser);
  const before=app.history.historyList.length;
  assert.throws(()=>app.gearFiles.wear({...example,anchor:'Bad'},true));
  assert.equal(app.history.historyList.length,before);
  app.gearFiles.wear(example,true);
  const o=app.state.extras[0];
  assert.equal(o.gearId,example.id);
  assert.deepEqual(Array.from(app.state.offsets[o.id]),[62,0,8]);
  assert.deepEqual(Array.from(app.state.angles[o.id]),[0,14,0]);
  const saved=app.session.save(app.doc);
  const restored=app.session.load(saved).doc;
  assert.equal(restored.actors[0].state.extras[0].gearId,example.id);
  const b=addActor(restored,'copy');
  const entries=inventory(restored,true);
  assert.equal(entries.filter(r=>r.id===example.id).length,1);
  assert.equal(entries.find(r=>r.id===example.id).uses.length,2);
  b.state.extras[0].visible=false;
  assert.equal(inventory(restored,true).find(r=>r.id===example.id).uses.length,1);
  $('undo').click();
  assert.equal(app.state.extras.length,0);
});
