import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createSession} from '../src/project/session.js';
import {newProject, addActor} from '../src/project/document.js';
import {inventory} from '../src/equipment/inventory.js';
import {loadUI} from './harness.mjs';

const html=process.env.STUDIO_HTML||'dist/FitStudio_V5.html';
const raw=fs.readFileSync('examples/gear/beltPouch.glb');
const glb={name:'beltPouch.glb',size:raw.length,arrayBuffer:async()=>Uint8Array.from(raw).buffer};
const draft={format:'fitgear',version:1,id:'example.tool-pouch',revision:4,label:'巡检包',units:'m',axis:'Y-up,+Z-front',
  anchor:'Belt',model:{file:glb.name},dimensionsMm:[112,77,42],offsetMm:[56,0,4],rotationDeg:[0,12,0],scalePercent:95};
const json=d=>({name:'equipment.fitgear.json',size:1000,text:async()=>JSON.stringify(d)});

test('top-level ground and camera draft imports without mutating the source or changing placement',()=>{
  const session=createSession(),doc=newProject();
  addActor(doc,'M').position=[100,50,400];
  const src=session.save(doc,{group:true,scope:'gear'});
  delete src.world;delete src.shots;
  src.ground={width:5000,depth:7000,color:'#bbccee',grid:false,rotation:14,y:50,spacing:460,metalness:.4,roughness:.3};
  const camera={yaw:.3,pitch:.11,roll:-.22,span:1210,target:[11,900,10],oblique:[.1,.1,0]};
  src.cameras=[{id:'c1',name:'开场',camera},{id:'c2',name:'背负',camera:{...camera,yaw:3}}];
  const original=JSON.stringify(src),next=session.load(src).doc;
  assert.equal(next.world.ground.yaw,14);
  assert.equal(next.world.ground.step,460);
  assert.equal(next.world.ground.metal,.4);
  assert.equal(next.world.ground.rough,.3);
  assert.equal(next.world.ground.grid,false);
  assert.equal(next.shots[1].name,'背负');
  assert.equal(next.shots[0].group,true);
  assert.equal(next.shots[0].scope,'gear');
  assert.deepEqual(next.shots[0].camera,camera);
  assert.deepEqual(next.actors,doc.actors);
  assert.deepEqual(session.load(session.save(next)).doc,next);
  next.shots[0].camera.target[0]=0;
  assert.equal(JSON.stringify(src),original);
  assert.throws(()=>session.load({...src,ground:{spacing:-1}}));
  assert.throws(()=>session.load({...src,cameras:[src.cameras[0],src.cameras[0]]}));
});

test('two-file gear draft preserves the original reference, and mismatches leave history untouched',async()=>{
  const {app,$}=loadUI(html);
  const submit=files=>$('recordFile').onchange({target:{files}});
  const count=app.history.historyList.length;
  for(const files of [[json(draft)],[json(draft),{...glb,name:'wrong.glb'}],[glb,glb,json(draft)],
    [json({...draft,axis:'Z-up'}),glb],[json({...draft,dimensionsMm:[11,77,42]}),glb],
    [json({...draft,model:{file:'../beltPouch.glb'}}),glb]]){
    await submit(files);
    assert.equal(app.state.extras.length,0);
    assert.equal(app.history.historyList.length,count);
  }
  await submit([glb,json(draft)]);
  assert.equal(app.state.extras.length,1);
  const item=app.state.extras[0];
  assert.equal(item.gearId,draft.id);
  assert.equal(item.gearRevision,4);
  assert.equal(item.center,false);
  assert.equal(item.scale,95);
  assert.deepEqual(Array.from(app.state.offsets[item.id]),[56,0,4]);
  assert.deepEqual(Array.from(app.state.angles[item.id]),[0,12,0]);
  const data=app.session.save(app.doc);
  const old=data.actors[0].state.extras[0];
  delete old.gearVersion;delete old.license;delete old.source;
  const next=app.session.load(data).doc;
  assert.equal(next.actors[0].state.extras[0].gearRevision,4);
  assert.equal(inventory(next).find(r=>r.id==='draft.'+draft.id).name,'巡检包');
  assert.equal(app.session.load(app.session.save(next)).doc.actors[0].state.extras[0].gearId,draft.id);
  $('undo').click();
  assert.equal(app.state.extras.length,0);
});

test('offline importer accepts native metadata with GLB and self-contained JSON, checks stated size',async()=>{
  const {app,$}=loadUI(html);
  const meta=JSON.parse(fs.readFileSync('examples/gear/beltPouch.meta.json'));
  const standalone=JSON.parse(fs.readFileSync('examples/gear/extra.beltPouch.fitgear.json'));
  const submit=files=>$('recordFile').onchange({target:{files}});
  await submit([json({...standalone,dimensionsMm:[22,22,22]})]);
  assert.equal(app.state.extras.length,0);
  await submit([json({...meta,dimensionsMm:[112,77,41.5]}),glb]);
  assert.equal(app.state.extras[0].gearId,meta.id);
  await submit([json(standalone)]);
  assert.equal(app.state.extras[1].gearId,meta.id);
});
