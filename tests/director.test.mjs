import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { shotPlans, composePlan, fitShotView } from '../src/ai/shot-plans.js';
import { aspectRatio, formats, groundLayer, recordShot } from '../src/project/world.js';
import { newProject, activeActor, addActor } from '../src/project/document.js';
import { createSession } from '../src/project/session.js';
import { cameraAxes } from '../src/render/framing.js';
import { projection } from '../src/render/webgl.js';
import { dot, sub } from '../src/core/math.js';
import { wearLook } from '../src/equipment/catalog.js';
import { loadUI } from './harness.mjs';

const json=JSON.stringify;
function fixture(hash=''){
  function context(canvas){
    const gl={canvas,NO_ERROR:0,getError:()=>0,
      get drawingBufferWidth(){return canvas.width},get drawingBufferHeight(){return canvas.height}};
    return new Proxy(gl,{get:(t,k)=>k in t?t[k]:()=>1});
  }
  return loadUI(process.env.STUDIO_HTML||'dist/FitStudio_V5.html',context,hash);
}
function project(point,c){
  const [x,y,z]=cameraAxes(c),v=sub(point,c.target),w=1-dot(v,z)*projection(c)[2];
  assert(w>0 && Math.abs(dot(v,z)/20000)<w);
  return [dot(v,x)/(c.span*w*aspectRatio(c.aspect,1)),dot(v,y)/(c.span*w)];
}

test('perspective bounds and thirds placement hold for every film gate including landscape, portrait and orthographic',()=>{
  const points=[[-740,20,310],[730,1820,-900],[1200,100,350],[-190,900,-60],[75,600,980]];
  for(const aspect of Object.keys(formats).filter(k=>k!=='auto'))for(const focal of [0,24,35,50,85,135]){
    for(const placement of ['center','left','right']){
      const c=fitShotView(points,{yaw:.65,pitch:-.4,aspect,focal,fill:.86,placement});
      const offset=placement==='left'?-1/6:placement==='right'?1/6:0;
      for(const p of points){
        const [x,y]=project(p,c);
        assert(Math.abs(x-offset)<=(.5-Math.abs(offset))*.86+1e-7);
        assert(Math.abs(y)<=.43+1e-7);
      }
    }
  }
  assert.throws(()=>fitShotView([],{yaw:0,pitch:0,aspect:'4:3',focal:50}));
});

test('held props, masks, packs and body-only views drive the plan and the floor does not change framing',()=>{
  for(const sample of ['Carry','Camera_Study']){
    const session=createSession(),doc=session.load(JSON.parse(readFileSync('examples/'+sample+'.fit.json'))).doc;
    const layers=session.layers(doc,true);
    const visible=[...layers,...session.objects(doc,layers)];
    const plans=shotPlans(visible,doc.active);
    assert.deepEqual(plans.map(p=>p.id),['wide','detail',sample==='Carry'?'action':'pack','layout']);
    assert.equal(plans[1].name,'面罩特写');
    const same=shotPlans([...visible,groundLayer({...doc.world.ground,width:30000})],doc.active);
    assert.deepEqual(plans.map(p=>composePlan(p)),same.map(p=>composePlan(p)));
    for(const plan of plans){
      const {camera}=composePlan(plan);
      for(const p of plan.points)assert(project(p,camera).every(v=>Math.abs(v)<.5));
    }
    const body=shotPlans(layers,doc.active,({n})=>n.avatar);
    assert.equal(body[1].name,'头肩肖像');assert.equal(body[2].id,'profile');
    assert.throws(()=>shotPlans(layers,doc.active,()=>false));
  }
});

test('scene placement and pose change recommendations, and all four characters remain inside the wide frame',()=>{
  const session=createSession(),doc=newProject();
  for(let i=1;i<4;i++)addActor(doc,'copy');
  doc.actors.forEach((a,i)=>{a.position=[0,i*45,i*930]});
  const first=shotPlans(session.layers(doc,true),doc.active);
  const wide=composePlan(first[0]).camera;
  assert(Math.abs(wide.yaw)>.38);
  for(const p of first[0].points)assert(project(p,wide).every(v=>Math.abs(v)<.5));
  const actor=activeActor(doc);
  actor.position[0]=1800;actor.state.joints.Neck=[10,35,0];
  const second=shotPlans(session.layers(doc,true),doc.active);
  assert.notDeepEqual(composePlan(first[1]).camera,composePlan(second[1]).camera);
});

test('single camera review, original comparison and cancel keep scene, camera, bank and undo unchanged',()=>{
  const {app,$}=fixture();
  wearLook(app.state,'rescue');app.camera.rebuild();app.compose.open();
  Object.assign(app.renderer.viewState,{dof:59,focus:33,roll:.05});
  const snap=()=>json([app.doc,app.renderer.viewState,app.session.assetStats(),app.history.historyList,app.history.future]);
  const before=snap(),nodes=app.engine.nodes,parts=app.renderer.parts;
  $('directorOpen').click();
  assert.equal($('directorApply').disabled,false,$('directorStatus').textContent);
  assert.equal($('directorChoices').children.length,4);
  $('directorChoices').children[2].click();
  $('directorOriginal').click();
  assert($('directorBatch').disabled);assert($('directorApply').disabled);
  $('directorProposed').click();
  $('directorLens').value='135';$('directorLens').onchange();
  $('directorFill').value='62';$('directorFill').oninput();
  $('directorYaw').value='38';$('directorYaw').oninput();
  $('directorChoices').children[0].click();$('directorChoices').children[2].click();
  assert.equal($('directorLens').value,'135');assert.equal(+$('directorFill').value,62);
  $('directorReset').click();assert.equal($('directorLens').value,'50');
  $('directorClose').click();
  assert.equal(snap(),before);assert.equal(app.engine.nodes,nodes);assert.equal(app.renderer.parts,parts);
});

test('one-click batch preserves existing shots, selects the edited candidate and restores the viewport on undo and redo',async()=>{
  const {app,$}=fixture('#director');
  const start=json([app.doc,app.renderer.viewState]),existing=json(app.doc.shots);
  $('directorChoices').children[1].click();
  $('directorAspect').value='16:9';$('directorAspect').onchange();
  $('directorLens').value='135';$('directorLens').onchange();
  $('directorPosition').value='right';$('directorPosition').onchange();
  $('directorBatch').click();
  assert.equal(app.doc.shots.length,7);assert.equal(json(app.doc.shots.slice(0,3)),existing);
  assert.equal(new Set(app.doc.shots.map(s=>s.id)).size,7);
  assert.equal(app.compose.current().name,'面罩特写');
  assert.equal(app.renderer.viewState.focal,135);assert.equal(app.renderer.viewState.aspect,'16:9');
  const after=json([app.doc,app.renderer.viewState]),camera=json(app.renderer.viewState);
  const saved=app.session.save(app.doc,{group:true,focus:'scene',camera:app.renderer.viewState});
  assert.equal(app.history.historyList.length,1);
  $('undo').click();assert.equal(json([app.doc,app.renderer.viewState]),start);
  $('redo').click();assert.equal(json([app.doc,app.renderer.viewState]),after);
  await app.saves.openProject(saved,false);
  assert.equal(app.doc.shots.length,7);assert.equal(json(app.renderer.viewState),camera);
  app.compose.recall(app.doc.shots[0]);app.compose.recall(app.doc.shots[4]);
  assert.equal(json(app.renderer.viewState),camera);
});

test('single-view adoption can undo across an ordinary edit without leaving history metadata in saved documents',()=>{
  const {app,$}=fixture();
  app.compose.open();app.history.record();app.doc.title='单人';
  const before=json(app.renderer.viewState);
  $('directorOpen').click();$('directorApply').click();
  assert.equal(app.doc.shots.length,1);assert.equal(app.doc.shots[0].group,false);
  assert.equal(app.history.historyList.length,2);
  $('undo').click();assert.equal(json(app.renderer.viewState),before);assert.equal(app.doc.shots.length,0);
  $('undo').click();assert.notEqual(app.doc.title,'单人');
  $('redo').click();$('redo').click();assert.equal(app.doc.shots.length,1);
  const saved=app.session.save(app.doc);assert(!saved.viewport&&!saved.project);
});

test('hand accessories are included, and a failed later thumbnail cannot expose a partial batch',()=>{
  const {app,$}=fixture();
  $('prop_fieldCase').click();
  const views=shotPlans(app.stageLayers,app.doc.active,app.tools.showPart);
  assert.equal(views[2].id,'action');
  const before=json(app.doc);
  let count=0;
  app.compose.prints.shotStudio=()=>({
    draw(){if(++count===3)throw Error('显卡分配失败')},
    release(){}
  });
  app.compose.open();$('directorOpen').click();
  assert.equal($('directorChoices').children.length,0);
  assert($('directorBatch').disabled);
  $('directorBatch').click();$('directorClose').click();
  assert.equal(json(app.doc),before);
});

test('capacity, stale scene, invalid batch and rejected GPU draws never commit partial shots',()=>{
  const {app,$}=fixture();
  app.compose.open();
  for(let i=0;i<10;i++)recordShot(app.doc,'机位 '+i,app.renderer.viewState,false);
  const before=json(app.doc);
  $('directorOpen').click();
  assert($('directorBatch').disabled);assert(!$('directorApply').disabled);
  $('directorBatch').click();assert.equal(json(app.doc),before);
  app.renderer.viewState.yaw+=.2;
  $('directorApply').click();assert.equal(json(app.doc),before);
  $('directorClose').click();
  assert.throws(()=>app.compose.adoptShots([{name:'好',camera:app.renderer.viewState},{name:'错',camera:null}],0));
  assert.equal(json(app.doc),before);
  for(let i=10;i<12;i++)recordShot(app.doc,'机位 '+i,app.renderer.viewState,false);
  $('directorOpen').click();assert($('directorApply').disabled);assert(!$('directorSheet').disabled);
  $('directorClose').click();
  app.doc.shots=[];let released=0;
  $('directorOpen').click();app.doc.title='另一个版本';app.camera.rebuild();
  assert($('directorApply').disabled);$('directorClose').click();
  app.compose.prints.shotStudio=()=>({draw(){throw Error('模拟显卡失败')},release(){released++}});
  $('directorOpen').click();assert($('directorApply').disabled);$('directorClose').click();
  assert.equal(released,1);assert.equal(app.history.historyList.length,0);
});
