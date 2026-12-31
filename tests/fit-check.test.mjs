import test from 'node:test';
import assert from 'node:assert/strict';
import { newProject } from '../src/project/document.js';
import { createSession } from '../src/project/session.js';
import { wearLook } from '../src/equipment/catalog.js';
import { assetOf } from '../src/io/mesh-reader.js';
import { inspectFit, surfaceCrossing } from '../src/geometry/intersections.js';
import { xf } from '../src/core/math.js';
import { loadUI } from './harness.mjs';

test('surface check respects transforms and skips separated, coplanar and degenerate faces',()=>{
  const root={t:xf([100,0,1])},node={up:root,t:xf([-100,0,-1])};
  const face=v=>({v,i:[0,1,2]});
  const a=face([-4,-4,0, 4,-4,0, 0,4,0]);
  const hit=b=>surfaceCrossing(node,a,{t:xf()},b);
  const b=face([0,0,1, 0,0,-1, 0,3,1]);
  assert.deepEqual(hit(b),[0,0,0]);
  assert.equal(hit(a),null);
  assert.equal(hit(face([0,0,0,0,0,0,0,0,0])),null);
  assert.equal(hit(face([3,3,1,3,3,-1,3,4,0])),null);
  root.t.p[0]+=10;assert.equal(hit(b),null);
});

test('scan follows hair, straps, hose visibility, outfit scope and the current pose',()=>{
  const session=createSession(),doc=newProject(),s=doc.actors[0].state;
  wearLook(s,'rescue');s.hair.style='long';s.hair.tuck=false;
  const scan=scope=>inspectFit(session.layers(doc)[0].model,scope);
  const hits=scan(),docBefore=JSON.stringify(doc);
  assert(hits.some(h=>h.kind==='hair' && h.names[1].startsWith('Strap_')));
  assert(hits.some(h=>h.kind==='strap' && h.names[1]==='Spine'));
  assert(scan('body').every(h=>h.kind==='hair' && h.names[1]==='Spine'));
  assert.equal(JSON.stringify(doc),docBefore);
  s.showStrap=false;s.joints.Neck=[4,19,8];
  assert(!scan().some(h=>h.names[1].startsWith('Strap_')));
  wearLook(s,'dive');
  assert(scan().some(h=>h.kind==='hose'));
  s.showHose=false;assert(!scan().some(h=>h.kind==='hose'));
  wearLook(s,'daily');s.hair.style='none';
  assert.deepEqual(scan(),[]);
});

test('offline check locates a real intersection, is non-destructive and clears stale markers',()=>{
  const {app,$,click}=loadUI(process.env.STUDIO_HTML||'dist/FitStudio_V5.html',undefined,'#hair-edit');
  $('hairScope').click();
  const marker=()=>$('pins').children.find(e=>e.dataset.crossing);
  const original=JSON.stringify(app.doc);
  $('fitScan').click();
  assert(marker());
  const first=marker().dataset.crossing;
  $('fitNext').click();assert.notEqual(marker().dataset.crossing,first);
  assert(Math.abs(parseFloat(marker().style.left)-$('cv').clientWidth/2)<.01);
  $('fitPrev').click();assert.equal(marker().dataset.crossing,first);
  $('fitGroup').value='strap';$('fitGroup').onchange();
  assert($('fitPair').options.length>0);
  assert.equal(JSON.stringify(app.doc),original);
  assert.equal(app.history.historyList.length,0);
  app.state.hair.length+=3;app.camera.rebuild(false);
  assert(!marker());assert($('fitResult').hidden);
  click('tab','gear');$('fitScan').click();assert(marker());
  $('fitClear').click();assert(!marker());
});

test('multi-region clustering separates rear hair crossings, detects extra props and filters shallow contacts',()=>{
  const session=createSession(),doc=newProject(),s=doc.actors[0].state;
  wearLook(s,'rescue');s.hair.style='long';s.hair.tuck=false;
  const full=inspectFit(session.layers(doc)[0].model);
  const rear=full.filter(h=>h.pair==='后发 × 上衣');
  assert.equal(rear.length,2,'expected two rear hair crossing clusters');
  assert.equal(rear[0].regions,2);
  assert(rear[0].point[0]*rear[1].point[0]<0,'expected opposite X sides for rear hair clusters');
  assert(full.some(h=>h.contact && h.kind==='strap'),'expected flush strap x cloth contact hits');

  const noContact=inspectFit(session.layers(doc)[0].model,'both',{ignoreContact:true});
  assert(noContact.every(h=>!h.contact));
  assert(noContact.some(h=>h.pair==='后发 × 上衣'));

  const engine=session.engine('p1');
  const prop=engine.assets.addMesh(s,assetOf(engine.samples.examples().radio.buffer,'对讲机.glb'),'Chest');
  s.offsets[prop.id]=[0,0,-45];
  const withExtra=inspectFit(session.layers(doc)[0].model);
  assert(withExtra.some(h=>h.kind==='extra' && h.names[1]==='Spine'));
});

test('UI renders sibling region markers, occlusion dashed state and contact filter without polluting history',()=>{
  const {app,$,click}=loadUI(process.env.STUDIO_HTML||'dist/FitStudio_V5.html',undefined,'#hair-edit');
  $('hairScope').click();
  $('fitScan').click();
  const marker=()=>$('pins').children.find(e=>e.dataset.crossing);
  const siblings=()=>$('pins').children.filter(e=>e.dataset.siblingRegion);
  const multiIdx=$('fitPair').options.findIndex(o=>o.textContent.includes('· 1/'));
  assert(multiIdx>=0,'expected a multi-region pair option');
  $('fitPair').value=String(multiIdx);
  $('fitPair').onchange();
  assert(marker());
  assert(siblings().length>=1,'expected sibling region marker');
  assert(!marker().dataset.occluded);

  app.renderer.viewState.yaw+=Math.PI;
  app.camera.pins();
  assert.equal(marker().dataset.occluded,'true');
  assert(marker().className.includes('far'));

  const allCount=$('fitPair').options.length;
  $('fitIgnoreContact').checked=true;
  $('fitIgnoreContact').onchange();
  assert($('fitPair').options.length<allCount);
  $('fitIgnoreContact').checked=false;
  $('fitIgnoreContact').onchange();
  assert.equal($('fitPair').options.length,allCount);
  assert.equal(app.history.historyList.length,0);
});
