import test from 'node:test';
import assert from 'node:assert/strict';
import {createSession} from '../src/project/session.js';
import {newProject,addActor,removeActive} from '../src/project/document.js';
import {addObject,landObject,objectLimit,objectPose} from '../src/project/objects.js';
import {at} from '../src/core/math.js';
import {loadUI} from './harness.mjs';

const readGLB=bytes=>JSON.parse(new TextDecoder().decode(bytes.slice(20,20+new DataView(bytes.buffer).getUint32(12,true))));
test('world objects migrate, stay independent, validate atomically and never enter the actor kit',()=>{
  const session=createSession(), old=session.save(newProject());
  delete old.world.objects;
  const doc=session.load(old).doc;
  assert.deepEqual(doc.world.objects,[]);
  doc.world.ground.y=90;
  const o=addObject(doc,'case');
  assert.equal(o.position[1],90);
  const copy=addObject(doc,'case',o);
  copy.rotation[2]=23;
  assert.equal(o.rotation[2],0);
  const stable=structuredClone(doc.world.objects);
  addActor(doc,'copy');
  doc.actors[0].position[0]=500;
  removeActive(doc);
  assert.deepEqual(doc.world.objects,stable);
  assert.equal(doc.actors[0].state.extras.length,0);
  const data=session.save(doc);
  assert.deepEqual(session.load(data).doc,doc);
  for (const bad of [arr=>arr[1].id=o.id,arr=>arr[0].kind='unknown',arr=>arr[0].scale=0,
    arr=>arr[0].rotation[0]=Infinity,arr=>arr[0].color='white',arr=>arr[0].position.pop(),arr=>arr[0].visible='true',
    arr=>arr.push(...Array(objectLimit).fill(o))]){
    const corrupt=structuredClone(data);
    bad(corrupt.world.objects);
    assert.throws(()=>session.load(corrupt));
    assert.deepEqual(doc.world.objects,stable);
  }
});

test('tilted props land by their transformed lowest vertex, hidden props stay out of scene GLB',()=>{
  const session=createSession(),doc=newProject();
  doc.world.ground.y=105;
  for(const k of ['case','bench','block']){
    const o=addObject(doc,k);
    Object.assign(o,{rotation:[32,17,-15],scale:118});
    const layer=session.objects(doc).find(l=>l.object.id===o.id);
    landObject(doc,o,layer.model);
    let low=Infinity;
    const t=objectPose(o);
    for(const n of layer.model.nodes)for(const m of Object.values(n.data)){
      for(let i=0;i<m.v.length;i+=3)low=Math.min(low,at(t,m.v.subarray(i,i+3))[1]);
    }
    assert(Math.abs(low-105)<=.51);
  }
  doc.world.objects[2].visible=false;
  assert.equal(session.objects(doc).length,2);
  const glb=readGLB(session.exportGLB(doc,true,true,'both',true));
  const roots=glb.scenes[0].nodes.map(i=>glb.nodes[i]);
  assert.equal(roots.length,4);
  assert.equal(glb.skins.length,1);
  for(const o of doc.world.objects.slice(0,2)){
    const prop=roots.find(r=>r.extras.object===o.id);
    assert.equal(prop.extras.kind,o.kind);
    assert.equal(prop.matrix[13],o.position[1]/1000);
    assert(prop.children.every(i=>glb.nodes[i].skin===undefined));
  }
  const single=readGLB(session.exportGLB(doc,false,false));
  assert(!single.nodes.some(n=>n.name.includes('World_')));
});

import {seatActor} from '../src/project/seating.js';
import {world} from '../src/core/math.js';
test('seating targets a rotated bench, with separate hips and feet close to the floor',()=>{
  const session=createSession(),doc=newProject();
  const bench=addObject(doc,'bench');
  bench.rotation[1]=25;
  const right=addActor(doc,'M');
  for(const actor of doc.actors){
    const dir=actor===right?1:-1;
    seatActor(session,actor,bench,doc.world.ground,dir);
    assert(actor.position.every(Number.isFinite));
    assert.equal(actor.rotation[1],25);
    assert(Math.abs(actor.position[1])<=3,'floor delta '+actor.position[1]);
    assert.deepEqual(session.load(session.save(doc)).doc,doc);
  }
  const layers=session.layers(doc,true);
  for(const l of layers){
    const pelvis=at(l.transform,world(l.model.roots.body.Pelvis).p);
    assert(pelvis[1]>520 && pelvis[1]<610);
  }
  const initial=structuredClone(doc.actors);
  bench.rotation[0]=20;
  assert.throws(()=>seatActor(session,right,bench,doc.world.ground));
  assert.deepEqual(doc.actors,initial);
});

test('scene UI lets a selected prop move in map view independently and survive undo',()=>{
  const {app,$,click}=loadUI(process.env.STUDIO_HTML||'dist/FitStudio_V5.html');
  click('tab','scene');click('create','case');
  const map=$('stageMap'),o=app.objects.current(),actor=structuredClone(app.doc.actors[0].position);
  const before=Array.from(o.position),count=app.history.historyList.length;
  const evt={pointerId:4,clientX:80,clientY:80,preventDefault(){},target:map.children.find(n=>n.dataset.object===o.id)};
  map.setPointerCapture=()=>{};
  map.onpointerdown(evt);
  map.onpointermove({...evt,clientX:124});
  map.onpointermove({...evt,clientX:125,clientY:40});
  map.onpointerup(evt);
  assert.equal(app.history.historyList.length,count+1);
  assert.notDeepEqual(Array.from(o.position),before);
  assert.deepEqual(Array.from(app.doc.actors[0].position),actor);
  $('undo').click();
  assert.deepEqual(Array.from(app.objects.current().position),before);
  $('redo').click();
  $('objectCopy').click();
  assert.equal(app.session.objects(app.doc).length,2);
  $('objectVisible').onchange({target:{checked:false}});
  assert.equal(app.session.objects(app.doc).length,1);
  $('objectDelete').click();
  assert.equal(app.doc.world.objects.length,1);
  const file=app.session.save(app.doc,{group:true});
  app.saves.openProject(file);
  assert.equal(app.stageLayers.filter(l=>l.object).length,1);
  click('tab','pose');
  assert.equal(app.stageLayers.filter(l=>l.object).length,0);
});

test('offline staging demo restores bench, kit, camera and one-click left/right seats',()=>{
  const {app,$,click}=loadUI(process.env.STUDIO_HTML||'dist/FitStudio_V5.html',undefined,'#staging');
  assert.equal(app.tab,'scene');
  assert.equal(app.doc.shots.length,3);
  assert.equal(app.doc.world.objects.length,2);
  assert.equal(app.state.kit.mask,'pro');
  assert.equal(app.objects.current().kind,'bench');
  assert.equal($('pins').children.filter(b=>b.dataset.joint).length,15);
  const start=JSON.stringify(app.doc),prior=app.doc.actors[0].position[0];
  click('seat','-1');
  assert(app.doc.actors[0].position[0]<prior);
  $('undo').click();
  assert.equal(JSON.stringify(app.doc),start);
  $('redo').click();
  app.cast.select('p2');
  click('seat','1');
  assert(app.doc.actors[1].position[0]>prior);
  const copy=app.session.save(app.doc,{group:true});
  app.saves.openProject(copy);
  assert.equal(app.doc.world.objects.length,2);
});
