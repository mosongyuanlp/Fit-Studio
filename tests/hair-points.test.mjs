import test from 'node:test';
import assert from 'node:assert/strict';
import { newProject } from '../src/project/document.js';
import { createSession } from '../src/project/session.js';
import { cuts } from '../src/core/defaults.js';
import { loadUI } from './harness.mjs';

test('hair points are optional, bounded per cut and round-trip independently',()=>{
  const session=createSession(),doc=newProject(),s=doc.actors[0].state;
  const reload=()=>session.load(session.save(doc)).doc.actors[0].state;
  assert.deepEqual(reload(),s);
  s.hair.style='wave';
  s.hair.points={fringeL:[1,-3,4],sideR:[-3,4,2]};
  assert.deepEqual(reload().hair,s.hair);
  s.hair.points={fringeL:[900,-900,2],sideR:[null,3,0],tip:[1,2,3],foo:[2,3,4],back:[0,0,0]};
  assert.deepEqual(reload().hair.points,{fringeL:[32,-32,2]});
  s.hair.style='none';
  assert.equal(reload().hair.points,undefined);
});

test('all seven styles deform at guide knots, keeping roots, body buffers and other actors stable',()=>{
  const session=createSession(),doc=newProject(),s=doc.actors[0].state;
  s.guide=true;
  doc.actors.push({...structuredClone(doc.actors[0]),id:'p2'});
  const model=()=>session.layers(doc,true)[0].model;
  const other=session.layers(doc,true)[1].model;
  const otherPoints=other.roots.hairPoints;
  for(const style of Object.keys(cuts)){
    s.hair.style=style;
    const m=model(),p=m.roots.hairPoints;
    if(style==='none'){assert.equal(p,undefined);continue}
    assert(Object.keys(p).length>=5);
    const spine=m.roots.body.Spine,order=m.nodes.map(n=>n.name);
    const id=style==='bun'?'bun':style==='pony'?'tip':'sideL';
    const old=p[id],mesh=old.node.data.Hair.v;
    const first=p.sideR.node.data.Hair.v;
    s.hair.points={[id]:[9,-7,5]};
    const moved=model().roots.hairPoints;
    assert.deepEqual(moved[id].local.map((v,i)=>Math.round(v-old.local[i])),[9,-7,5]);
    assert.notDeepEqual(moved[id].node.data.Hair.v,mesh);
    assert.deepEqual(moved.sideR.node.data.Hair.v,first);
    assert.equal(m.roots.body.Spine,spine);
    assert.deepEqual(m.nodes.map(n=>n.name),order);
    assert.equal(other.roots.hairPoints,otherPoints);
    delete s.hair.points;
    assert.deepEqual(model().roots.hairPoints[id].node.data.Hair.v,mesh);
  }
});

test('offline hair controls drag in local coordinates, undo once, reopen, hide for hood and isolate whole zones',()=>{
  const {app,$,click}=loadUI(process.env.STUDIO_HTML||'dist/FitStudio_V5.html',undefined,'#hair-edit');
  const point=key=>$('pins').children.find(el=>el.dataset.knot===key);
  const stage=$('stage');
  const drag=(dx,dy,shiftKey=false)=>{
    const ev={target:point('sideL'),isTrusted:false,pointerId:1,clientX:300,clientY:220,shiftKey,preventDefault(){}};
    stage.onpointerdown(ev);
    stage.onpointermove({...ev,clientX:300+dx/2,clientY:220+dy/2});
    stage.onpointermove({...ev,clientX:300+dx,clientY:220+dy});
    stage.onpointerup(ev);
  };
  assert.equal(app.tab,'hair');
  assert(point('sideL'));
  drag(0,0);
  assert.equal(app.history.historyList.length,0);
  drag(37,-28);
  const v=app.state.hair.points.sideL;
  assert.equal(app.history.historyList.length,1);
  assert(v[0]>0 && v[1]>0);
  assert.equal(app.state.offsets.HairSide_L,undefined);
  const saved=app.session.save(app.doc);
  $('undo').click();assert.equal(app.state.hair.points,undefined);
  $('redo').click();assert.deepEqual([...app.state.hair.points.sideL],[...v]);
  $('knotReset').click();assert.equal(app.state.hair.points,undefined);
  drag(37,-28,true);
  assert(Math.abs(app.state.hair.points.sideL[0]*5-v[0])<.4);
  app.saves.openProject(saved,false);click('tab','hair');
  assert.deepEqual([...app.state.hair.points.sideL],[...v]);
  $('hpin').checked=true;$('hpin').onchange();assert(!point('sideL'));
  assert($('pins').children.some(el=>el.dataset.pin==='HairFront'));
  $('hairDots').checked=true;$('hairDots').onchange();assert(point('sideL'));
  app.state.kit.head='hood';app.camera.rebuild();
  assert(!point('sideL'));assert($('hairEdit').hidden);
  $('unhood').click();assert(point('sideL'));
  $('cuts').children[1].click();
  assert.equal(app.state.hair.points,undefined);
  $('undo').click();assert.deepEqual([...app.state.hair.points.sideL],[...v]);
  $('knotsReset').click();assert.equal(app.state.hair.points,undefined);
});

test('edited crown and tail reach static and rigged GLB without editor gizmos',()=>{
  const session=createSession(),doc=newProject(),s=doc.actors[0].state;
  s.guide=true;s.hair.style='pony';
  const extract=(rigged)=>{
    const bytes=session.exportGLB(doc,false,rigged,'body');
    const size=new DataView(bytes.buffer,bytes.byteOffset).getUint32(12,true);
    const gltf=JSON.parse(new TextDecoder().decode(bytes.subarray(20,20+size)));
    const parts={};
    for(const n of gltf.nodes){
      assert(!/hairDot|fitMarker|knot/i.test(n.name));
      const name=n.name.replace(/_(Body|Part)$/,'');
      if(n.mesh===undefined||!['HairRoot','HairTail'].includes(name))continue;
      const mesh=gltf.meshes[n.mesh];
      parts[name]=mesh.primitives.map(p=>{
        const a=gltf.accessors[p.attributes.POSITION],v=gltf.bufferViews[a.bufferView];
        const start=28+size+(v.byteOffset||0)+(a.byteOffset||0);
        return bytes.slice(start,start+a.count*12);
      });
    }
    assert(parts.HairRoot && parts.HairTail);
    return parts;
  };
  const before=extract(false);
  s.hair.points={crown:[0,9,0],tip:[18,-6,3]};
  const changed=extract(false);
  for(const k of Object.keys(before))assert.notDeepEqual(changed[k],before[k]);
  const saved=session.save(doc);
  const rigged=extract(true);
  delete s.hair.points;
  assert.notDeepEqual(extract(true).HairTail,rigged.HairTail);
  Object.assign(doc,session.load(saved).doc);
  assert.deepEqual(extract(false),changed);
});
