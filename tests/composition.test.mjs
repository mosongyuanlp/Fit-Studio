import test from 'node:test';
import assert from 'node:assert/strict';
import { createSession } from '../src/project/session.js';
import { newProject, addActor } from '../src/project/document.js';
import { defaultWorld, cameraOf, recordShot, groundLayer } from '../src/project/world.js';
import { loadUI } from './harness.mjs';

const view={yaw:1, pitch:.06, span:1600, target:[50,780,-155], roll:.29, oblique:[.02,0,.00006], aspect:'4:5', focal:50};

test('fit5 v1 without world or shots retains actor position, exports optional unskinned ground',()=>{
  const session=createSession(), doc=newProject();
  doc.actors[0].position=[88,142,-200];
  const old=session.save(doc);
  delete old.world; delete old.shots;
  const d=session.load(old).doc;
  assert.deepEqual(d.world,defaultWorld());
  assert.deepEqual(d.actors[0].position,[88,142,-200]);
  assert.deepEqual(d.shots,[]);
  Object.assign(d.world.ground,{y:142,x:530,z:-250,yaw:26,width:2500,depth:5000,step:200,major:'#007755',color:'#dedede',metal:.15});
  const p=groundLayer(d.world.ground);
  assert.deepEqual(p.transform.p,[530,142,-250]);
  assert.deepEqual(session.load(session.save(d)).doc,d);
  const data=session.exportGLB(d,true,true,'both',true);
  const j=JSON.parse(new TextDecoder().decode(data.slice(20,20+new DataView(data.buffer).getUint32(12,true))));
  const roots=j.scenes[0].nodes.map(i=>j.nodes[i]);
  assert.equal(roots.length,2);
  assert.equal(roots[1].name,'Ground');
  assert(Math.abs(roots[1].matrix[13]-.142)<1e-8);
  assert.equal(j.skins.length,1);
  assert.equal(j.nodes[roots[1].children[0]].skin,undefined);
});

test('shots deep copy view, including oblique, roundtrip, reject malformed files and over-capacity',()=>{
  const session=createSession(), doc=newProject();
  const source=structuredClone(view);
  recordShot(doc,'广角',source,true);
  source.target[1]=3;
  assert.deepEqual(doc.shots[0].camera,view);
  addActor(doc,'M');
  for(let i=1;i<12;i++) recordShot(doc,'机位 '+i,view,false);
  assert.throws(()=>recordShot(doc,'第十三个',view,true));
  const data=session.save(doc,{camera:view});
  assert.deepEqual(session.load(data).doc,doc);
  assert.deepEqual(session.load(data).camera,view);
  assert.throws(()=>cameraOf({...view,oblique:[NaN,0,1]}));
  for(const corrupt of [p=>p.world.ground.step=0,p=>p.world.ground.color='red',p=>p.shots.push(p.shots[0]),p=>p.shots[1].camera=null]){
    const p=structuredClone(data); corrupt(p);
    assert.throws(()=>session.load(p));
  }
});

import { imageSize, planViews, cleanFilename } from '../src/render/framing.js';
import { projection } from '../src/render/webgl.js';
import { storeZip } from '../src/io/zip.js';

test('framing math shares a scale, center and ground baseline, PNG ZIP keeps binary bytes',()=>{
  assert.deepEqual(imageSize(2560,9/16),[1440,2560]);
  assert.deepEqual(imageSize(1080,1),[1080,1080]);
  assert.throws(()=>imageSize(16384,1));
  const views=planViews({size:[950,1800,350],center:[153,900,-347]},.42);
  assert.equal(views.length,3);
  for(const c of views){
    assert.equal(c.span,views[0].span);
    assert(c.span*.42>950);
    assert.equal(c.target[1],900);
    assert.equal(c.focal,0);
  }
  assert.deepEqual(projection(view),[.02,0,12/(1600*50)]);
  assert.equal(cleanFilename(['A:B','视角/42'],new Date(2026,11,30)),'A_B_视角_42_2026-12-30');
  const raw=Uint8Array.of(137,80,78,71,255,0,255);
  const bytes=storeZip({'正面.png':raw}),offset=30+new TextEncoder().encode('正面.png').length;
  assert.deepEqual(bytes.slice(offset,offset+raw.length),raw);
});

test('composition sidebar handles ground undo and redo, camera changes stay outside undo',()=>{
  const {app,$,click}=loadUI(process.env.STUDIO_HTML || 'dist/FitStudio_V5.html');
  assert(app.stageLayers.at(-1).ground);
  $('composeOpen').click(); click('pane','floor');
  const y=$('floorFields').children[4].children[0];
  y.value=88; y.onchange();
  assert.equal(app.doc.world.ground.y,88);
  assert.equal(app.doc.actors[0].position[1],0);
  $('landActor').click();assert.equal(app.doc.actors[0].position[1],88);
  $('undo').click();assert.equal(app.doc.actors[0].position[1],0);
  $('redo').click();assert.equal(app.doc.actors[0].position[1],88);
  click('pane','shots');
  Object.assign(app.renderer.viewState,structuredClone(view));
  $('shotName').value='A';$('storeShot').click();
  app.renderer.viewState.yaw=-1;
  $('shotName').value='B';$('storeShot').click();
  const count=app.history.historyList.length;
  app.compose.recall(app.doc.shots[0]);
  assert.equal(app.history.historyList.length,count);
  assert.equal(app.compose.current().name,'A');
  assert.deepEqual(structuredClone(app.renderer.viewState),view);
  const action=k=>$('shotList').children[0].children[2].children[k].click();
  action(2);
  assert.equal(app.doc.shots.length,3);
  action(3);
  assert.equal(app.doc.shots.length,2);
  $('undo').click();
  assert.equal(app.doc.shots[0].name,'A');
  const data=app.session.save(app.doc,{camera:app.renderer.viewState});
  app.saves.openProject(data);
  assert.equal(app.doc.shots.length,3);
  assert.deepEqual(structuredClone(app.renderer.viewState),view);
  assert.equal(app.doc.world.ground.y,88);
});

// Only tests routing, dimensions and state isolation. Real pixel checks run in browser-ci.
function mockSurface(canvas,kind){
  const obj={canvas,NO_ERROR:0,getError:()=>0,
    get drawingBufferWidth(){return canvas.width},get drawingBufferHeight(){return canvas.height}};
  return new Proxy(obj,{get:(o,k)=>k in o?o[k]:()=>1});
}

test('all seven print routes keep the live document, engine, viewport and undo buffer intact',()=>{
  const {app,$}=loadUI(process.env.STUDIO_HTML || 'dist/FitStudio_V5.html',mockSurface);
  app.closet.lookBtns.rescue.click();
  app.state.tape=true;
  app.camera.rebuild();
  $('picture').click();
  const print=app.compose.prints,cv=app.renderer.cv;
  const state=()=>JSON.stringify([app.doc,app.renderer.viewState,cv.width,cv.height,app.history.historyList,app.tab,app.focus]);
  const initial=state(),spine=app.engine.roots.body.Spine;
  const gen=(mode,extra={})=>print.generate({...print.options(),px:800,mode,item:'mask.pro',...extra});
  assert.equal(gen('shot',{ratio:4/5}).pages[0].canvas.width,640);
  assert.equal(gen('triptych',{base:true,split:true}).pages.length,3);
  assert.equal(gen('card').pages[0].canvas.height,608);
  assert.equal(gen('list').manifest.items.length,7);
  assert.equal(gen('atlas').pages.length,1);
  assert.equal(gen('item').pages[0].canvas.width,800);
  assert.equal(gen('itemViews').pages.length,1);
  assert.equal(state(),initial);
  assert.equal(app.engine.roots.body.Spine,spine);
});
