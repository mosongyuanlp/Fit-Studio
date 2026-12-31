import test from 'node:test';
import assert from 'node:assert/strict';
import { addActor, newProject, activeActor } from '../src/project/document.js';
import { localAdvisor, startProposal, requestEdits } from '../src/ai/proposals.js';
import { loadUI } from './harness.mjs';

test('offline sample only sees allowed scalars, preview is isolated and acceptance is single-use',async()=>{
  const doc=newProject();addActor(doc,'copy');
  const before=structuredClone(doc),ticket=startProposal(doc,'sample');
  const {request}=ticket;
  assert.deepEqual(Object.keys(request.values),['setNeckDelta','setFringe']);
  assert.deepEqual(Object.keys(request).sort(),['actorId','documentVersion','requestId','schema','units','values']);
  const data=await requestEdits(localAdvisor,request);
  const review=ticket.review(doc,data);
  const copy=review.preview(doc,['setNeckDelta']);
  assert.equal(activeActor(copy).state.shape.neckDelta,-16);
  assert.equal(activeActor(copy).state.hair.fringe,0);
  assert.deepEqual(doc,before);
  let undo=0;
  review.accept(doc,['setNeckDelta','setFringe'],()=>{assert.deepEqual(doc,before);undo++});
  assert.equal(undo,1);
  assert.equal(activeActor(doc).state.hair.fringe,8);
  assert.deepEqual(doc.actors[0],before.actors[0]);
  assert.throws(()=>review.accept(doc,['setNeckDelta'],()=>undo++));
  assert.equal(undo,1);
});

test('unknown, duplicate, stale and hidden changes cannot reach a project',()=>{
  const doc=newProject(),before=structuredClone(doc),ticket=startProposal(doc,'a');
  const data=localAdvisor.proposeEdits(ticket.request);
  const attempt=x=>ticket.review(doc,x);
  for(const patch of [{actorId:'p42'},{units:'cm'},{schema:2},{documentVersion:7},{requestId:'old'},{path:'shape'},{changes:[]},{changes:[data.changes[0],data.changes[0]]}]){
    assert.throws(()=>attempt({...data,...patch}));
  }
  for(const patch of [{before:0},{after:25},{after:-27},{after:'-16'},{after:Infinity},{reason:''},{op:'__proto__'},{op:'adjustHeight'},{code:'ignored'}]){
    assert.throws(()=>attempt({...data,changes:[{...data.changes[0],...patch}]}));
  }
  const old=attempt(data),latest=attempt(data);
  assert.throws(()=>old.preview(doc,['setNeckDelta']));
  assert.throws(()=>latest.preview(doc,['setFringe','setFringe']));
  assert.throws(()=>latest.preview(structuredClone(doc),['setNeckDelta']));
  assert.deepEqual(doc,before);
  doc.actors[0].state.shape.neckDelta=-14;
  assert.throws(()=>latest.accept(doc,['setNeckDelta'],()=>assert.fail('recorded stale edit')));
  doc.actors.length=0;
  assert.throws(()=>latest.preview(doc,['setNeckDelta']));
  const hood=newProject();activeActor(hood).state.kit.head='hood';
  const t=startProposal(hood,'a');
  assert.equal(localAdvisor.proposeEdits(t.request).changes.length,1);
  assert.throws(()=>t.review(hood,data));
});

test('provider capability, offline failure, cancellation, timeout and unsolicited images',async()=>{
  const doc=newProject(),t=startProposal(doc,'b'),req=t.request;
  const disabled={capabilities:['generateMesh'],proposeEdits:()=>assert.fail('unsupported call')};
  await assert.rejects(requestEdits(disabled,req),/不支持/);
  await assert.rejects(requestEdits(localAdvisor,{...req,image:'reference'}),/参考图/);
  await assert.rejects(requestEdits({...localAdvisor,proposeEdits:async()=>{throw Error('offline')}},req),/offline/);
  let aborted=0;
  const stalled={...localAdvisor,proposeEdits:(_,signal)=>new Promise(()=>signal.addEventListener('abort',()=>aborted++))};
  await assert.rejects(requestEdits(stalled,req,{timeout:12}),/超时/);
  const c=new AbortController(),job=requestEdits(stalled,req,{signal:c.signal});
  c.abort();await assert.rejects(job,/取消/);
  assert.equal(aborted,2);
  assert.deepEqual(doc,newProject());
  t.cancel();assert.throws(()=>t.review(doc,localAdvisor.proposeEdits(req)));
});

function fixture(){
  function ctx(canvas){
    const gl={canvas,NO_ERROR:0,getError:()=>0,
      get drawingBufferWidth(){return canvas.width},get drawingBufferHeight(){return canvas.height}};
    return new Proxy(gl,{get:(t,k)=>k in t?t[k]:()=>1});
  }
  return loadUI(process.env.STUDIO_HTML||'dist/FitStudio_V5.html',ctx);
}
test('advice panel retains the original document, mesh caches and camera, with partial apply, undo and reopen',async()=>{
  const {app,$,click}=fixture();
  $('prop_radio').click();click('tab','figure');
  const original=JSON.stringify(app.doc),camera=JSON.stringify(app.renderer.viewState);
  const depth=app.history.historyList.length,stats=app.session.assetStats(),nodes=app.engine.nodes;
  await app.advisor.open();
  assert.equal($('adviceApply').disabled,false);
  const hair=$('adviceItems').children[1].children[0];
  hair.checked=false;hair.onchange();
  assert.equal(app.engine.nodes,nodes);
  assert.equal(JSON.stringify(app.doc),original);
  assert.equal(JSON.stringify(app.renderer.viewState),camera);
  assert.deepEqual(app.session.assetStats(),stats);
  assert.equal(app.history.historyList.length,depth);
  $('adviceApply').click();
  assert.equal(app.state.shape.neckDelta,-16);assert.equal(app.state.hair.fringe,0);
  assert.equal(app.history.historyList.length,depth+1);
  const saved=app.session.save(app.doc);
  $('undo').click();assert.equal(JSON.stringify(app.doc),original);
  $('redo').click();assert.equal(app.state.shape.neckDelta,-16);
  await app.saves.openProject(saved,false);
  assert.equal(app.state.shape.neckDelta,-16);
  assert.equal(app.state.extras.length,1);
});
test('editing JSON invalidates approval, stale and cancelled suggestions cannot write',async()=>{
  const {app,$,click}=fixture();click('tab','figure');
  const original=JSON.stringify(app.doc);
  await app.advisor.open();
  const text=$('adviceJSON'),sample=JSON.parse(text.value);
  text.value='{';text.oninput();$('adviceParse').click();
  assert($('adviceApply').disabled);
  $('adviceApply').click();
  assert.equal(JSON.stringify(app.doc),original);
  sample.changes[0].after=-18;text.value=JSON.stringify(sample);
  $('adviceParse').click();assert(!$('adviceApply').disabled);
  $('adviceClose').click();assert.equal(app.history.historyList.length,0);
  const pending=app.advisor.open();app.advisor.close();await pending;
  assert.equal(JSON.stringify(app.doc),original);
  await app.advisor.open();
  app.state.shape.neckDelta=-9;app.camera.rebuild();
  assert($('adviceApply').disabled);
  $('adviceApply').click();assert.equal(app.state.shape.neckDelta,-9);
  assert.equal(app.history.historyList.length,0);
});
