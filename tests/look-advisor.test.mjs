import test from 'node:test';
import assert from 'node:assert/strict';
import { newProject, activeActor, addActor } from '../src/project/document.js';
import { wearLook, wearPiece } from '../src/equipment/catalog.js';
import { startLookProposal, phraseLook, parseLookResult } from '../src/ai/look-advisor.js';
import { lookPrompt, requestLook } from '../src/ai/look-model.js';
import { loadUI } from './harness.mjs';

test('look phrases change hair and colors without touching pose or unworn slots',()=>{
  const doc=newProject(),actor=addActor(doc,'copy');
  wearPiece(actor.state,'feet','rain');
  actor.state.hair.points={sideL:[1,2,3]};
  const backup=structuredClone(doc),t=startLookProposal(doc,'look');
  const apply=text=>{
    const review=t.review(doc,phraseLook(t.request,text));
    const copy=review.preview(doc,review.changes.map(e=>e.op));
    assert.deepEqual(copy.actors[0],doc.actors[0]);
    return activeActor(copy).state;
  };
  const long=apply('中分长发，深棕发色');
  assert.equal(long.hair.style,'long');
  assert.equal(long.hair.color,'#392a29');
  assert.equal(long.hair.points,undefined);
  assert.equal(long.stance,actor.state.stance);
  const rain=apply('短碎发，雨靴猎绿，上装藏蓝');
  assert.equal(rain.hair.style,'crop');
  assert.equal(rain.kit.bootColor,'#295d56');
  assert.equal(rain.suit,'#223752');
  const numbered=apply('发长120，蓬松度80，发际升高8');
  assert.equal(numbered.hair.length,120);
  assert.equal(numbered.hair.volume,80);
  assert.equal(numbered.hair.fringe,8);
  assert.throws(()=>phraseLook(t.request,'中分长发，盘发'));
  assert.throws(()=>phraseLook(t.request,'手套黑色'));
  assert.throws(()=>phraseLook(t.request,'不要长发'));
  assert.throws(()=>phraseLook(t.request,''));
  assert.deepEqual(doc,backup);
  actor.state.hair.style='none';
  const bald=startLookProposal(doc,'bald');
  assert.equal(bald.request.values.setHairColor,undefined);
  assert.throws(()=>phraseLook(bald.request,'深棕发色'));
});

test('look review rejects stale ids, extra fields, unavailable ops and unchanged values',()=>{
  const doc=newProject(),backup=structuredClone(doc),t=startLookProposal(doc,'this');
  const data=phraseLook(t.request,'高马尾'),entry=data.changes[0];
  const invalid=[{schema:2},{documentVersion:2},{actorId:'p2'},{requestId:'old'},{units:'deg'},{changes:[]},
    {code:'run'},{changes:[entry,entry]},{changes:[{...entry,extra:1}]},{changes:[{...entry,op:'setNeckDelta'}]},
    {changes:[{...entry,after:'wave'}]},{changes:[{...entry,after:'missing'}]},{changes:[{...entry,reason:''}]}];
  for(const patch of invalid)assert.throws(()=>t.review(doc,{...data,...patch}));
  const color=phraseLook(t.request,'发色黑色');
  assert.throws(()=>t.review(doc,{...color,changes:[{...color.changes[0],after:'red'}]}));
  const old=t.review(doc,data),review=t.review(doc,data);
  assert.throws(()=>old.preview(doc,['setHairStyle']));
  for(const keys of [[],['setHairStyle','setHairStyle'],['setSkin']])assert.throws(()=>review.preview(doc,keys));
  data.changes[0].after='bun';
  assert.equal(activeActor(review.preview(doc,['setHairStyle'])).state.hair.style,'pony');
  assert.deepEqual(doc,backup);
  addActor(doc,'copy');
  assert.throws(()=>review.accept(doc,['setHairStyle'],()=>assert.fail('stale')));
  const next=startLookProposal(doc,'new'),chosen=next.review(doc,phraseLook(next.request,'盘发'));
  let recorded=0;
  chosen.accept(doc,['setHairStyle'],()=>recorded++);
  assert.equal(activeActor(doc).state.hair.style,'bun');
  assert.throws(()=>chosen.accept(doc,['setHairStyle'],()=>recorded++));
  assert.equal(recorded,1);
});

test('hoods hide hair numbers, gas masks expose lens dyes, and prompts omit private titles',async()=>{
  const doc=newProject(),s=activeActor(doc).state;
  wearLook(s,'ocean');
  const hood=startLookProposal(doc,'hood');
  assert.equal(hood.request.values.setHairLength,undefined);
  assert.equal(hood.request.values.setHoodColor!==undefined,true);
  wearPiece(s,'mask','mcu2p');
  const gas=startLookProposal(doc,'gas');
  assert.equal(typeof gas.request.values.setMaskLens,'string');
  wearPiece(s,'mask','divator');
  const dive=startLookProposal(doc,'divator');
  assert.equal(typeof dive.request.values.setMaskFrame,'string');
  doc.title='PRIVATE';activeActor(doc).name='PRIVATE';
  const t=startLookProposal(doc,'model'),prompt=lookPrompt({...t.request,debug:'PRIVATE'},'long hair');
  assert(!prompt.includes('PRIVATE'));assert(prompt.includes('long hair'));
  const result=phraseLook(t.request,'面裙经典红，镜框石墨黑'),json=JSON.stringify(result);
  const marker=String.fromCharCode(96).repeat(3);
  assert.deepEqual(parseLookResult(marker+'json\n'+json+'\n'+marker),result);
  for(const text of ['text '+json,' '.repeat(8193),'{',json+json])assert.throws(()=>parseLookResult(text));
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
  await assert.rejects(requestLook(t.request,'',{model,image}),/允许/);
  assert.equal(calls,0);
  const data=await requestLook(t.request,'',{model,image,approved:true});
  assert.equal(t.review(doc,data).changes[0].op,'setMaskColor');
  assert.equal(destroyed,1);assert.equal(calls,1);
});

test('unavailable look model never starts, abort and timeout release a stalled session',async()=>{
  const req=startLookProposal(newProject(),'a').request;
  for(const status of ['unavailable','downloadable','downloading']){
    const model={availability:()=>status,create(){assert.fail('started model')}};
    await assert.rejects(requestLook(req,'长发',{model}),/本机模型/);
  }
  let closed=0,started;
  const ready=new Promise(resolve=>{started=resolve});
  const model={availability:()=> 'available',create:()=>({
    prompt(){started();return new Promise(()=>{})},destroy(){closed++}
  })};
  const c=new AbortController(),job=requestLook(req,'long',{model,signal:c.signal});
  await ready;c.abort();await assert.rejects(job,/取消/);
  await assert.rejects(requestLook(req,'long',{model,timeout:15}),/超时/);
  assert.equal(closed,2);
});

function fixture(){
  const ctx=canvas=>new Proxy({canvas,NO_ERROR:0,getError:()=>0,
    get drawingBufferWidth(){return canvas.width},get drawingBufferHeight(){return canvas.height}},
    {get:(t,k)=>k in t?t[k]:()=>1});
  return loadUI(process.env.STUDIO_HTML||'dist/FitStudio_V5.html',ctx,'#look-ai');
}
test('look panel isolates preview, applies only selected items, undo, redo and reopen',async()=>{
  const {app,$}=fixture(),el=k=>$('lookAi'+k);
  const before=JSON.stringify(app.doc),view=JSON.stringify(app.renderer.viewState);
  assert.equal(app.tab,'hair');assert.equal(el('Apply').disabled,false);
  el('None').click();assert(el('Apply').disabled);
  el('All').click();assert(!el('Apply').disabled);
  el('Mode').value='manual';el('Mode').onchange();
  const template=()=>JSON.parse(el('Prompt').value.split('\n')[1]);
  el('Text').value='高马尾，黑色头发';el('Text').oninput();
  const enter=data=>{el('JSON').value=JSON.stringify(data);el('JSON').oninput();el('Run').click()};
  enter({schema:1});assert(el('Apply').disabled);
  const next=template();
  next.changes=[{op:'setHairStyle',before:app.state.hair.style,after:'pony',reason:'改成高马尾'},
    {op:'setHairColor',before:app.state.hair.color,after:'#1a1a1a',reason:'改成黑色'}];
  enter(next);assert(!el('Apply').disabled);
  el('JSON').oninput();assert(el('Apply').disabled);el('Run').click();
  const color=el('Items').children[1].children[0];color.checked=false;color.onchange();
  assert.equal(JSON.stringify(app.doc),before);
  assert.equal(JSON.stringify(app.renderer.viewState),view);
  assert.equal(app.history.historyList.length,0);
  el('Apply').click();
  assert.equal(app.state.hair.style,'pony');assert.equal(app.state.hair.color,JSON.parse(before).actors[0].state.hair.color);
  assert.equal(app.history.historyList.length,1);
  const saved=app.session.save(app.doc);
  assert(!JSON.stringify(saved).includes('高马尾'));
  $('undo').click();assert.equal(JSON.stringify(app.doc),before);
  $('redo').click();assert.equal(app.state.hair.style,'pony');
  await app.saves.openProject(saved,false);
  assert.equal(app.state.hair.style,'pony');
});
test('invalid look text, missing model and a changed actor cannot reuse an earlier candidate',async()=>{
  const {app,$}=fixture(),el=k=>$('lookAi'+k);
  el('Text').value='中分长发，保持原样';el('Text').oninput();el('Run').click();
  assert(el('Apply').disabled);assert.match(el('Status').textContent,/保持原样/);
  el('Mode').value='model';el('Mode').onchange();await el('Run').onclick();
  assert(el('Apply').disabled);assert.match(el('Status').textContent,/本机模型/);
  el('Mode').value='phrase';el('Mode').onchange();el('Pony').click();
  assert(!el('Apply').disabled);
  app.state.shape.neckDelta=-15;app.camera.rebuild();
  assert(el('Apply').disabled);el('Apply').click();
  assert.equal(app.history.historyList.length,0);
  el('Close').click();assert.equal(el('Text').value,'');
});
