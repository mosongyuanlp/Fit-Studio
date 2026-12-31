import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createSession} from '../src/project/session.js';
import {newProject,addActor,removeActive} from '../src/project/document.js';
import {addObject,anchorPose,objectPose,objectTypes,reparentObject} from '../src/project/objects.js';
import {at,compose,inverse,world,xf} from '../src/core/math.js';
import {loadUI} from './harness.mjs';

test('alpha.4 props stay free, optional parent survives save/load and invalid links fail atomically',()=>{
  const session=createSession(),old=JSON.parse(readFileSync('examples/Staging.fit.json'));
  const doc=session.load(old).doc;
  assert.deepEqual(session.save(doc).world.objects,old.world.objects);
  const box=doc.world.objects[1];
  box.parent={actor:'p2',anchor:'Hand_R'};
  const saved=session.save(doc,{group:true});
  assert.deepEqual(saved.world.objects[1].parent,box.parent);
  saved.actors.reverse();
  const restored=session.load(saved).doc;
  assert.deepEqual(restored.world.objects,doc.world.objects);
  assert.deepEqual(session.load(session.save(restored)).doc,restored);
  const before=structuredClone(restored);
  for(const parent of [null,{},[],false,{actor:'p3',anchor:'Hand_R'},{actor:'p1',anchor:'Head'},
    {actor:'p2',anchor:'__proto__'},{actor:['p2'],anchor:'Belt'},{actor:'p2',anchor:['Hand_R']}]){
    saved.world.objects[1].parent=parent;
    assert.throws(()=>session.load(saved));
    assert.deepEqual(restored,before);
  }
  box.parent.actor='p3';
  assert.throws(()=>session.save(doc));
});

function close(a,b){
  assert.equal(a.length,b.length);
  for(let i=0;i<a.length;i++)assert(Math.abs(a[i]-b[i])<1e-8,'component '+i+': '+a[i]+' vs '+b[i]);
}
function samePose(a,b){
  close(a.p,b.p);
  close(a.r.flat(),b.r.flat());
}
const left={actor:'p1',anchor:'Hand_L'},right={actor:'p1',anchor:'Hand_R'},belt={actor:'p2',anchor:'Belt'};
function pair(){
  const doc=newProject(),session=createSession();
  const other=addActor(doc,'M');
  Object.assign(other,{rotation:[-8,65,11],position:[810,47,-455]});
  other.state.stance='walk';
  doc.actors[0].rotation=[15,-50,24];
  const box=addObject(doc,'case');
  Object.assign(box,{scale:63,position:[140,460,200],rotation:[34,-29,11]});
  return {session,doc,box,other};
}
test('keep world pose across hands, handoff, belt and release, including both Euler poles',()=>{
  const {session,doc,box}=pair(),layers=session.layers(doc,true);
  for(const y of [-90,-89.999,89.999,90,127]){
    box.rotation[1]=y;
    const start=objectPose(box);
    let o=box;
    for(const parent of [left,right,belt,{actor:'p2',anchor:'Hand_R'},null]){
      o=reparentObject(o,parent,layers);
      samePose(objectPose(o,layers),start);
      assert.equal(o.scale,63);
      assert.deepEqual(o.parent,parent||undefined);
    }
  }
  assert.equal(box.parent,undefined);
  assert.throws(()=>reparentObject(box,{actor:'p3',anchor:'Hand_L'},layers));
});

test('snap keeps grip fixed during scale, follows only its owner and reloads with the same pose',()=>{
  const {session,doc,box,other}=pair();
  const layers=session.layers(doc,true);
  const held=doc.world.objects[0]=reparentObject(box,left,layers,true);
  const initial=objectPose(held,layers);
  const grip=objectTypes.case.grip;
  const [node,offset]=layers[0].model.anchors.mount('Hand_L');
  const target=at(compose(layers[0].transform,world(node)),offset);
  close(at(initial,grip),target);
  held.scale=138;
  const before=session.objects(doc)[0].transform;
  close(at(before,grip),target);
  other.position[0]+=260;
  other.state.joints.Elbow_R=[-65,0,12];
  samePose(session.objects(doc)[0].transform,before);
  const local=compose(inverse(anchorPose(left,layers)),before);
  doc.actors[0].state.joints.Elbow_L=[-85,10,0];
  const raised=session.objects(doc)[0].transform;
  assert(Math.abs(raised.p[1]-before.p[1])>100);
  samePose(raised,compose(anchorPose(left,session.layers(doc,true)),local));
  const saved=session.save(doc,{group:true});
  const second=createSession();
  samePose(second.objects(second.load(saved).doc)[0].transform,raised);
  assert.equal(doc.actors[0].state.extras.length,0);
  const copy=addObject(doc,'case',held,session.layers(doc,true));
  assert(!copy.parent);
  assert(held.parent);
  close(objectPose(copy).r.flat(),raised.r.flat());
});

test('deletion freezes visible and hidden props before reusing an actor ID',()=>{
  const {session,doc,box}=pair(),layers=session.layers(doc,true);
  const spare=addObject(doc,'block'),other=addObject(doc,'bench');
  doc.world.objects=[reparentObject(box,belt,layers,true),reparentObject(spare,belt,layers),reparentObject(other,right,layers)];
  doc.world.objects[1].visible=false;
  const poses=doc.world.objects.map(o=>objectPose(o,layers));
  removeActive(doc,layers);
  assert.equal(addActor(doc,'copy').id,'p2');
  for(const [i,o] of doc.world.objects.entries()){
    assert.equal(o.parent?.actor,i===2?'p1':undefined);
    samePose(objectPose(o,session.layers(doc,true)),poses[i]);
  }
  assert.equal(session.objects(doc).length,2);
  assert.deepEqual(session.load(session.save(doc)).doc,doc);
});

function glbTree(bytes){
  const size=new DataView(bytes.buffer,bytes.byteOffset).getUint32(12,true);
  const glb=JSON.parse(new TextDecoder().decode(bytes.subarray(20,20+size)));
  const tree=new Map();
  function walk(i,parent,frame){
    assert(!tree.has(i),'duplicate GLB child');
    const node=glb.nodes[i],m=node.matrix;
    const local=xf(m.slice(12,15).map(x=>x*1000),[0,4,8].map(j=>m.slice(j,j+3)));
    const pose=compose(frame,local);
    tree.set(i,{node,parent,pose});
    for(const child of node.children||[])walk(child,node,pose);
  }
  for(const i of glb.scenes[0].nodes)walk(i,null,xf());
  assert.equal(tree.size,glb.nodes.length);
  return [...tree.values()];
}

test('static GLB bakes world poses, rigged GLB parents each prop to the right joint without drift',()=>{
  const {session,doc,box}=pair(),layers=session.layers(doc,true);
  const block=addObject(doc,'block'),bench=addObject(doc,'bench');
  doc.world.objects=[reparentObject(box,left,layers,true),reparentObject(block,belt,layers),bench];
  doc.actors[0].state.joints.Hand_L=[-2,8,16];
  const before=structuredClone(doc),props=session.objects(doc);
  for(const rigged of [false,true]){
    const tree=glbTree(session.exportGLB(doc,true,rigged));
    for(const [i,l] of props.entries()){
      const found=tree.filter(t=>t.node.extras?.object===l.object.id);
      assert.equal(found.length,1);
      samePose(found[0].pose,l.transform);
      assert.equal(found[0].parent?.name,rigged?['p1_Hand_L','p2_Spine',undefined][i]:undefined);
    }
  }
  doc.world.objects[0].visible=false;
  assert(!glbTree(session.exportGLB(doc,true,true)).some(t=>t.node.extras?.object===box.id));
  doc.world.objects[0].visible=true;
  assert.deepEqual(doc,before);
});

test('offline scene keeps held props in sync while dragging the map, handing over and undoing',()=>{
  const {app,$}=loadUI(process.env.STUDIO_HTML||'dist/FitStudio_V5.html',undefined,'#staging');
  const item=()=>app.objects.current();
  const pose=()=>app.stageLayers.find(l=>l.object?.id===item().id).transform;
  const box=app.doc.world.objects.find(o=>o.kind==='case');
  app.objects.select(box.id);
  $('carryAnchor').value='Hand_L';
  $('objectSnap').click();
  assert.deepEqual({...item().parent},left);
  const held=pose();
  app.doc.actors[0].position[0]+=150;
  app.cast.updatePlacement();
  close(pose().p,[held.p[0]+150,held.p[1],held.p[2]]);
  const map=$('stageMap'),before=pose(),count=app.history.historyList.length;
  const evt={pointerId:8,clientX:10,clientY:20,preventDefault(){},target:map.children.find(n=>n.dataset.object===box.id)};
  map.setPointerCapture=()=>{};
  map.onpointerdown(evt);
  map.onpointermove({...evt,clientX:59,clientY:72});
  map.onpointerup(evt);
  assert(Math.abs(pose().p[0]-before.p[0])>10);
  assert(Math.abs(pose().p[1]-before.p[1])<1e-8);
  assert.equal(app.history.historyList.length,count+1);
  const after=pose();
  $('carryActor').value='p2';
  $('carryAnchor').value='Belt';
  $('objectBind').click();
  samePose(pose(),after);
  assert.deepEqual({...item().parent},belt);
  $('undo').click();
  assert.deepEqual({...item().parent},left);
  $('redo').click();
  samePose(pose(),after);
  app.cast.select('p2');
  $('dropActor').click();
  samePose(pose(),after);
  assert(!item().parent);
  $('undo').click();
  assert.deepEqual({...item().parent},belt);
  $('objectRelease').click();
  samePose(pose(),after);
  assert(!item().parent);
  $('undo').click();
  $('objectLand').click();
  assert(!item().parent);
  assert.notEqual(pose().p[1],after.p[1]);
  $('undo').click();
  samePose(pose(),after);
  $('objectCopy').click();
  assert(!item().parent);
  assert.equal(app.doc.world.objects.length,3);
});

test('standalone carry exercise targets the partner, holds the handle and keeps grip out of character data',()=>{
  const {app,$}=loadUI(process.env.STUDIO_HTML||'dist/FitStudio_V5.html',undefined,'#carry');
  const hands=()=>app.layers.map(l=>l.model.settings.caseHands).join('/');
  assert.equal(app.tab,'scene');
  assert.equal(app.doc.shots.length,3);
  assert.equal(hands(),'L/');
  assert.equal($('carryActor').value,'p2');
  assert.equal($('carryAnchor').value,'Hand_R');
  $('objectSnap').click();
  assert.equal(hands(),'/R');
  assert.equal(app.doc.active,'p1');
  assert.equal(app.objects.current().parent.actor,'p2');
  $('objectVisible').onchange({target:{checked:false}});
  assert.equal(hands(),'/R');
  assert(!app.stageLayers.some(l=>l.object));
  const saved=app.session.save(app.doc,{group:true});
  assert(saved.actors.every(a=>!('caseHands' in a.state) && !a.state.grip));
  app.saves.openProject(saved);
  $('objectVisible').onchange({target:{checked:true}});
  assert.equal(hands(),'/R');
  $('objectRelease').click();
  assert.equal(hands(),'/');
});
