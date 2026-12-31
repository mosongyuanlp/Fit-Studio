import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadUI } from './harness.mjs';
import { createSession } from '../src/project/session.js';
import { newProject } from '../src/project/document.js';
import { inspectFit, surfaceCrossing } from '../src/geometry/intersections.js';
import { cross, norm, sub } from '../src/core/math.js';

const browser=process.env.STUDIO_HTML||'dist/FitStudio_V5.html';
const fileEvent=files=>({target:{files,value:'chosen'}});

test('a slow attachment import cannot spill over to the newly selected actor',async()=>{
  const {app,$}=loadUI(browser,undefined,'#duo');
  const doc=JSON.stringify(app.doc.actors.map(a=>a.state.extras));
  const next=app.doc.actors.find(a=>a.id!==app.doc.active).id;
  const input=app.engine.samples.examples().radio.buffer;
  const file={name:'对讲机.glb',size:input.byteLength,arrayBuffer:async()=>input};
  const pending=$('importFile').onchange(fileEvent([file]));
  app.cast.select(next);
  await pending;
  assert.equal(app.state.extras.length,0);
  assert.equal(JSON.stringify(app.doc.actors.map(a=>a.state.extras)),doc);
  assert.equal(app.history.historyList.length,0);
});

test('a gear file read started in another project cannot equip its replacement',async()=>{
  const {app,$}=loadUI(browser);
  const json=readFileSync('examples/gear/extra.beltPouch.fitgear.json','utf8');
  const action=$('recordFile').onchange(fileEvent([{name:'pouch.fitgear.json',size:json.length,text:async()=>json}]));
  app.saves.openProject(app.session.save(app.doc),false);
  await action;
  assert.equal(app.state.extras.length,0);
  assert.equal(app.history.historyList.length,0);
});

test('the full fit scan sees real glove and trouser surfaces below each elbow and knee',()=>{
  const session=createSession(),doc=newProject();
  Object.assign(doc.actors[0].state.kit,{hands:'gauntlet',lower:'storm'});
  const {nodes}=session.layers(doc)[0].model;
  const missing=[];
  for(const side of ['L','R'])for(const [part,mat] of [['Hand_','Gauntlet'],['Knee_','Pant']]){
    const n=nodes.find(n=>n.name===part+side),mesh=n.data[mat];
    // Place a small transverse accessory through the centre of a real triangle.
    const {v,i}=mesh;
    const [a,b,c]=[0,1,2].map(j=>Array.from(v.slice(i[j]*3,i[j]*3+3)));
    const axis=norm(cross(sub(b,a),sub(c,a)));
    const mid=a.map((x,j)=>(x+b[j]+c[j])/3);
    const piece={v:[...mid.map((x,j)=>x+axis[j]*4),...mid.map((x,j)=>x-axis[j]*4),...a],i:[0,1,2]};
    const prop={name:'Extra1',extra:true,t:n.t,up:n.up,data:{piece}};
    assert(surfaceCrossing(n,mesh,prop,piece),n.name+' fixture misses the surface');
    if(!inspectFit({nodes:[n,prop]}).some(h=>h.names.includes(n.name)))missing.push(n.name);
  }
  assert.deepEqual(missing,[]);
});

test('multiple local meshes commit together, reuse geometry and undo once',async()=>{
  const {app,$}=loadUI(browser);
  const bytes=app.engine.samples.examples().radio.buffer;
  const file={name:'对讲机.glb',size:bytes.byteLength,arrayBuffer:async()=>bytes};
  await $('importFile').onchange(fileEvent([file,file]));
  assert.equal(app.state.extras.length,2);
  assert.equal(app.session.assetStats().count,1);
  assert.equal(app.history.historyList.length,1);
  $('undo').click();
  assert.equal(app.state.extras.length,0);
  $('redo').click();
  assert.equal(app.state.extras.length,2);
});
