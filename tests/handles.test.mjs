import test from 'node:test';
import assert from 'node:assert/strict';
import {jointHandles,makeRotation,screenPoint} from '../src/actors/handles.js';
import {preset,jointNames} from '../src/actors/poses.js';
import {newProject,addActor} from '../src/project/document.js';
import {createSession} from '../src/project/session.js';
import {createRenderer} from '../src/render/webgl.js';
import {at,world} from '../src/core/math.js';
import {loadUI} from './harness.mjs';

const html=process.env.STUDIO_HTML||'dist/FitStudio_V5.html';
test('all 15 targets follow the skeleton in every view, with camera roll and perspective',()=>{
  const session=createSession(),doc=newProject(),actor=doc.actors[0];
  addActor(doc,'M');
  actor.position=[-218,45,171];actor.rotation=[0,-26,0];
  actor.state.shape.neckDelta=-24;
  const layers=session.layers(doc,true);
  const cv={clientWidth:960,clientHeight:900,getContext:()=>new Proxy({},{get:()=>()=>1})};
  const renderer=createRenderer(null,cv);
  for(const [yaw,pitch] of [[0,0],[Math.PI,0],[Math.PI/2,0],[.3,.17],[0,Math.PI/2]]){
    renderer.setCamera(yaw,pitch,3300,[0,900,0]);
    Object.assign(renderer.viewState,{roll:.13,focal:65,oblique:[.02,-.05,0]});
    const dots=jointHandles(renderer,layers,actor.id);
    assert.equal(dots.length,Object.keys(jointNames).length);
    for(const p of dots){
      const n=layers[0].model.roots.body[p.id];
      const v=screenPoint(renderer,at(layers[0].transform,world(n).p));
      assert.equal(p.x,v.x);assert.equal(p.y,v.y);
      assert(!dots.some(q=>q!==p && Math.hypot(q.left-p.left,q.top-p.top)<28));
    }
  }
  renderer.setCamera(0,0,2000,[0,0,0]);
  assert.deepEqual(screenPoint(renderer,[100,100,0]),{x:525,y:405,z:0,scale:.45});
  renderer.viewState.focal=24;
  assert.equal(screenPoint(renderer,[0,0,5000]),null);
});
test('dragging right turns the arm towards screen right from opposite views',()=>{
  const session=createSession(),doc=newProject(),layer=session.layers(doc)[0];
  const cv={clientWidth:900,clientHeight:800,getContext:()=>new Proxy({},{get:()=>()=>1})};
  const renderer=createRenderer(null,cv),base=preset('stand').Arm_L;
  for(const yaw of [0,Math.PI,Math.PI/2,-Math.PI/2]){
    renderer.setCamera(yaw,0,2000,[0,-600,0]);
    const elbow=()=>screenPoint(renderer,world(layer.model.roots.body.Elbow_L).p).x;
    const before=elbow();
    const pose=makeRotation(renderer,layer,'Arm_L',base,'screen',.6)(32,0);
    doc.actors[0].state.joints.Arm_L=pose;
    session.layers(doc);
    assert(elbow()>before+8,'screen direction '+yaw);
    doc.actors[0].state.joints={};
    session.layers(doc);
  }
  assert.deepEqual(makeRotation(renderer,layer,'Arm_L',base,'x',1)(1000,0),[180,base[1],base[2]]);
});
function events($,id){
  const stage=$('stage');
  const target=$('pins').children.find(el=>el.dataset.joint===id);
  assert(target,id+' should be on screen');
  const e={pointerId:10,button:0,isTrusted:false,clientX:0,clientY:0,target,preventDefault(){}};
  stage.onpointerdown(e);
  return {move:(x,y)=>stage.onpointermove({...e,clientX:x,clientY:y}),up:()=>stage.onpointerup(e)};
}
test('click selects, one gesture is one undo, angles and output match numeric edits',()=>{
  const {app,$,click}=loadUI(html);
  click('tab','pose');click('view','side');
  assert.equal($('pins').children.filter(p=>p.dataset.joint).length,15);
  assert($('pins').children.some(p=>p.className.includes('far')));
  const before=app.history.historyList.length,initial=JSON.stringify(app.state.joints);
  const camera=JSON.stringify(app.renderer.viewState);
  const id='Elbow_L';
  events($,id).up();
  assert.equal($('joint').value,id);
  assert.equal(app.history.historyList.length,before);
  $('jointAxis').value='x';$('jointSpeed').value='.6';
  const drag=events($,id);
  drag.move(-10,0);drag.move(-25,0);drag.up();
  const next=JSON.stringify(app.state.joints);
  const angle=preset(app.state.stance)[id][0]-15;
  assert.equal(app.state.joints[id][0],angle);
  assert.equal(+$('jrot').children[0].children[2].value,angle);
  assert.equal(app.history.historyList.length,before+1);
  $('undo').click();
  assert.equal(JSON.stringify(app.state.joints),initial);
  $('redo').click();
  assert.equal(JSON.stringify(app.state.joints),next);
  assert.equal(JSON.stringify(app.renderer.viewState),camera);
  const data=app.session.save(app.doc);
  const bytes=app.session.exportGLB(app.doc,false,false);
  $('undo').click();
  const input=$('jrot').children[0].children[2];
  input.value=angle;input.oninput();
  assert(Buffer.from(bytes).equals(Buffer.from(app.session.exportGLB(app.doc,false,false))));
  assert.equal(JSON.stringify(app.session.load(data).doc.actors[0].state.joints),next);
  $('jointVisible').checked=false;$('jointVisible').onchange();
  assert.equal($('pins').children.length,0);
  const stage=$('stage'),e={isTrusted:false,target:$('cv'),pointerId:2,button:0,clientX:0,clientY:0};
  stage.onpointerdown(e);stage.onpointermove({...e,clientX:33});stage.onpointerup(e);
  assert.notEqual(JSON.stringify(app.renderer.viewState),camera);
});

test('scene pins affect just the selected actor and disappear while composing',()=>{
  const {app,$,click}=loadUI(html);
  click('tab','scene');click('spawn','M');
  $('jointVisible').checked=true;$('jointVisible').onchange();
  const first=JSON.stringify(app.doc.actors[0]);
  $('jointAxis').value='y';
  const drag=events($,'Neck');
  drag.move(32,0);drag.up();
  assert.equal(app.state.joints.Neck[1],19);
  assert.equal(JSON.stringify(app.doc.actors[0]),first);
  $('composeOpen').click();
  assert.equal($('pins').children.length,0);
  $('closeComposition').click();
  assert($('pins').children.length>=15);
});

test('renderer reuses mesh buffers on pose-only updates and releases stale data',()=>{
  let allocations=0,deletions=0;
  const gl=new Proxy({createBuffer:()=>++allocations,deleteBuffer:()=>deletions++},{get:(t,k)=>t[k]||(()=>1)});
  const renderer=createRenderer(null,{getContext:()=>gl});
  const session=createSession(),doc=newProject();
  const layers=session.layers(doc);
  renderer.upload(layers);
  const prior=allocations;
  assert(prior>0);
  renderer.upload(layers);
  assert.equal(allocations,prior);
  doc.actors[0].state.joints.Neck=[9,12,14];
  renderer.upload(session.layers(doc));
  assert(allocations<2*prior);
  renderer.upload([]);
  assert.equal(deletions,allocations);
});
