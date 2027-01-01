import test from 'node:test';
import assert from 'node:assert/strict';
import { newProject, activeActor, addActor } from '../src/project/document.js';
import { autoFigure } from '../src/actors/measurements.js';

import { startFigureProposal, phraseFigure, parseFigureResult } from '../src/ai/figure-advisor.js';
import { figurePrompt, requestFigure } from '../src/ai/figure-model.js';
import { loadUI } from './harness.mjs';

test('figure phrases edit height and girths with the same locks and links as manual sliders',()=>{
  const doc=newProject(),actor=addActor(doc,'copy');
  const backup=structuredClone(doc),t=startFigureProposal(doc,'figure');
  const apply=text=>{
    const review=t.review(doc,phraseFigure(t.request,text));
    const copy=review.preview(doc,review.changes.map(e=>e.op));
    assert.deepEqual(copy.actors[0],doc.actors[0]);
    return activeActor(copy).state;
  };
  const tall=apply('身高172，肩宽加2');
  assert.equal(tall.height,172);
  assert.equal(tall.shoulders,actor.state.shoulders+2);
  assert.equal(tall.locks.shoulders,true);
  assert.equal(tall.bust,autoFigure(tall).bust);
  const slim=apply('体重减4，腰围减小');
  assert.equal(slim.weight,actor.state.weight-4);
  assert.equal(slim.waistCm,actor.state.waistCm-2);
  assert.equal(slim.locks.waistCm,true);
  const neck=apply('颈长缩短4');
  assert.equal(neck.shape.neckDelta,actor.state.shape.neckDelta-4);
  assert.throws(()=>phraseFigure(t.request,'身高170，身高172'));
  assert.throws(()=>phraseFigure(t.request,'改成男性'));
  assert.throws(()=>phraseFigure(t.request,''));
  assert.deepEqual(doc,backup);
  actor.state.locks.bust=true;
  const locked=startFigureProposal(doc,'locked');
  const kept=activeActor(locked.review(doc,phraseFigure(locked.request,'身高170')).preview(doc,['setHeight'])).state;
  assert.equal(kept.height,170);
  assert.equal(kept.bust,actor.state.bust);
});

test('figure review rejects stale ids, extra fields, out of range values and partial unknown ops',()=>{
  const doc=newProject(),backup=structuredClone(doc),t=startFigureProposal(doc,'this');
  const data=phraseFigure(t.request,'身高170'),entry=data.changes[0];
  const invalid=[{schema:2},{documentVersion:2},{actorId:'p2'},{requestId:'old'},{units:'cm'},{changes:[]},
    {code:'run'},{changes:[entry,entry]},{changes:[{...entry,extra:1}]},{changes:[{...entry,op:'setSex'}]},
    {changes:[{...entry,after:168}]},{changes:[{...entry,after:300}]},{changes:[{...entry,reason:''}]}];
  for(const patch of invalid)assert.throws(()=>t.review(doc,{...data,...patch}));
  const old=t.review(doc,data),review=t.review(doc,data);
  assert.throws(()=>old.preview(doc,['setHeight']));
  for(const keys of [[],['setHeight','setHeight'],['setWeight']])assert.throws(()=>review.preview(doc,keys));
  data.changes[0].after=190;
  assert.equal(activeActor(review.preview(doc,['setHeight'])).state.height,170);
  assert.deepEqual(doc,backup);
  addActor(doc,'copy');
  assert.throws(()=>review.accept(doc,['setHeight'],()=>assert.fail('stale')));
  const next=startFigureProposal(doc,'new'),chosen=next.review(doc,phraseFigure(next.request,'短颈'));
  let recorded=0;
  chosen.accept(doc,['setNeckDelta'],()=>recorded++);
  assert.equal(activeActor(doc).state.shape.neckDelta,-22);
  assert.throws(()=>chosen.accept(doc,['setNeckDelta'],()=>recorded++));
  assert.equal(recorded,1);
});

test('figure prompts omit private titles and image consent is required',async()=>{
  const doc=newProject();doc.title='PRIVATE';activeActor(doc).name='PRIVATE';
  const t=startFigureProposal(doc,'model'),prompt=figurePrompt({...t.request,debug:'PRIVATE'},'taller');
  assert(!prompt.includes('PRIVATE'));assert(prompt.includes('taller'));
  assert(prompt.includes('cannot accurately measure'));
  const result=phraseFigure(t.request,'肩宽加宽'),json=JSON.stringify(result);
  const marker=String.fromCharCode(96).repeat(3);
  assert.deepEqual(parseFigureResult(marker+'json\n'+json+'\n'+marker),result);
  for(const text of ['text '+json,' '.repeat(8193),'{',json+json])assert.throws(()=>parseFigureResult(text));
  let destroyed=0,calls=0;
  const image={pixels:true};
  const model={
    availability(config){calls++;assert.equal(config.expectedInputs[1].type,'image');return 'available'},
    create({signal}){return {
      prompt(messages,options){
        const [text,photo]=messages[0].content;
        assert.equal(options.signal,signal);assert.equal(photo.value,image);
        assert(!text.value.includes('PRIVATE'));
        return json;
      },
      destroy(){destroyed++}
    }}
  };
  await assert.rejects(requestFigure(t.request,'',{model,image}),/允许/);
  assert.equal(calls,0);
  const data=await requestFigure(t.request,'',{model,image,approved:true});
  assert.equal(t.review(doc,data).changes[0].op,'setShoulders');
  assert.equal(destroyed,1);assert.equal(calls,1);
});

test('unavailable figure model never starts, abort and timeout release a stalled session',async()=>{
  const req=startFigureProposal(newProject(),'a').request;
  for(const status of ['unavailable','downloadable','downloading']){
    const model={availability:()=>status,create(){assert.fail('started model')}};
    await assert.rejects(requestFigure(req,'身高172',{model}),/本机模型/);
  }
  let closed=0,started;
  const ready=new Promise(resolve=>{started=resolve});
  const model={availability:()=> 'available',create:()=>({
    prompt(){started();return new Promise(()=>{})},destroy(){closed++}
  })};
  const c=new AbortController(),job=requestFigure(req,'taller',{model,signal:c.signal});
  await ready;c.abort();await assert.rejects(job,/取消/);
  await assert.rejects(requestFigure(req,'taller',{model,timeout:15}),/超时/);
  assert.equal(closed,2);
});

function fixture(){
  const ctx=canvas=>new Proxy({canvas,NO_ERROR:0,getError:()=>0,
    get drawingBufferWidth(){return canvas.width},get drawingBufferHeight(){return canvas.height}},
    {get:(t,k)=>k in t?t[k]:()=>1});
  return loadUI(process.env.STUDIO_HTML||'dist/FitStudio_V5.html',ctx,'#figure-ai');
}
test('figure panel isolates preview, applies only selected items, undo, redo and reopen',async()=>{
  const {app,$}=fixture(),el=k=>$('figureAi'+k);
  const before=JSON.stringify(app.doc),view=JSON.stringify(app.renderer.viewState),shoulders=app.state.shoulders;
  assert.equal(app.tab,'figure');assert.equal(el('Apply').disabled,false);
  el('None').click();assert(el('Apply').disabled);
  el('All').click();assert(!el('Apply').disabled);
  el('Mode').value='manual';el('Mode').onchange();
  const template=()=>JSON.parse(el('Prompt').value.split('\n')[1]);
  el('Text').value='身高172，肩宽加2';el('Text').oninput();
  const enter=data=>{el('JSON').value=JSON.stringify(data);el('JSON').oninput();el('Run').click()};
  enter({schema:1});assert(el('Apply').disabled);
  const next=template();
  next.changes=[{op:'setHeight',before:app.state.height,after:172,reason:'增高'},
    {op:'setShoulders',before:shoulders,after:shoulders+2,reason:'肩宽加2'}];
  enter(next);assert(!el('Apply').disabled);
  el('JSON').oninput();assert(el('Apply').disabled);el('Run').click();
  const girth=el('Items').children[1].children[0];girth.checked=false;girth.onchange();
  assert.equal(JSON.stringify(app.doc),before);
  assert.equal(JSON.stringify(app.renderer.viewState),view);
  assert.equal(app.history.historyList.length,0);
  el('Apply').click();
  assert.equal(app.state.height,172);
  assert.equal(app.state.shoulders,autoFigure(app.state).shoulders);
  assert.equal(app.state.locks.shoulders,undefined);
  assert.equal(app.history.historyList.length,1);
  const saved=app.session.save(app.doc);
  assert(!JSON.stringify(saved).includes('身高172'));
  $('undo').click();assert.equal(JSON.stringify(app.doc),before);
  $('redo').click();assert.equal(app.state.height,172);
  await app.saves.openProject(saved,false);
  assert.equal(app.state.height,172);
});
test('invalid figure text, missing model and a changed actor cannot reuse an earlier candidate',async()=>{
  const {app,$}=fixture(),el=k=>$('figureAi'+k);
  el('Text').value='身高172，保持原样';el('Text').oninput();el('Run').click();
  assert(el('Apply').disabled);assert.match(el('Status').textContent,/保持原样/);
  el('Mode').value='model';el('Mode').onchange();await el('Run').onclick();
  assert(el('Apply').disabled);assert.match(el('Status').textContent,/本机模型/);
  el('Mode').value='phrase';el('Mode').onchange();el('Neck').click();
  assert(!el('Apply').disabled);
  app.state.hair.fringe=3;app.camera.rebuild();
  assert(el('Apply').disabled);el('Apply').click();
  assert.equal(app.history.historyList.length,0);
  el('Close').click();assert.equal(el('Text').value,'');
});
