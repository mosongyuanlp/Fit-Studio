// Offline static reference snapshots for independently opening built-in pieces.
// Dynamic procedural gear remains fitted at runtime; snapshot is not a new rig.
import fs from 'node:fs';
import path from 'node:path';
import { equipmentEntries } from '../src/equipment/items/index.js';
import { newProject } from '../src/project/document.js';
import { createSession } from '../src/project/session.js';
import { wearPiece, wearLook } from '../src/equipment/catalog.js';
import { entryGLB } from '../src/equipment/export-entry.js';
import { wornEntries } from '../src/equipment/selection.js';
import { assetOf } from '../src/io/mesh-reader.js';
import { readPack } from './assets.mjs';
const root=path.resolve(process.argv[2]||'dist/equipment');
const stock=readPack().stock;
let count=0;
for(const entry of equipmentEntries.filter(e=>!e.empty)){
  const session=createSession(stock),actor=newProject().actors[0],s=actor.state;
  if(entry.slot==='prop'){
    const samples=session.engine(actor.id).samples.examples();
    const sampleKey={lamp:'Brow',watch:'Wrist_L'}[entry.key]||entry.key;
    const item=session.engine(actor.id).assets.addMesh(s,assetOf(samples[sampleKey].buffer,entry.label+'.glb'),entry.anchors[0]);
    item.center=false;s.offsets[item.id]=entry.defaults.offset;
  }else {
    // Include compatible breathing systems when rendering their components.
    if(entry.slot==='air'&&entry.key==='ldv')wearLook(s,'rescue');
    if(entry.slot==='air'&&entry.key==='sas')wearLook(s,'dive');
    if(entry.slot==='air'&&entry.key==='full')wearLook(s,'ocean');
    wearPiece(s,entry.slot,entry.key);
  }
  const selected=wornEntries([actor]).find(e=>e.id===entry.id);
  if(!selected)throw Error('Missing '+entry.id);
  const bytes=entryGLB(session.referenceLayer(actor),selected);
  const dir=path.join(root,entry.id);
  fs.mkdirSync(dir,{recursive:true});
  fs.writeFileSync(path.join(dir,'reference.glb'),bytes);
  fs.writeFileSync(path.join(dir,'entry.json'),JSON.stringify({...entry,reference:'reference.glb',referenceOrigin:'bounds-center'},null,2)+'\n');
  count++;
  console.log(entry.id,bytes.length);
}
console.log(count+' independent reference meshes exported to '+root);
