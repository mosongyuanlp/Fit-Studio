import test from 'node:test';
import assert from 'node:assert/strict';
import { newProject, activeActor, addActor } from '../src/project/document.js';
import { preset, effectivePose, mirrorJoints } from '../src/actors/poses.js';
import { startPoseProposal, phrasePose, parsePoseResult } from '../src/ai/pose-advisor.js';
import { posePrompt, requestPose } from '../src/ai/pose-model.js';
import { loadUI } from './harness.mjs';

test('pose phrases combine a base and independent axes without overwriting uninvolved joints',()=>{
  const doc=newProject(),actor=addActor(doc,'copy');
  Object.assign(actor.state,{stance:'rest',side:-1,grip:true,joints:{Neck:[5,12,-7],Hand_R:[1,2,3]}});
  const backup=structuredClone(doc),t=startPoseProposal(doc,'prompt');
  const poseFor=text=>{
    const review=t.review(doc,phrasePose(t.request,text));
    const copy=review.preview(doc,review.changes.map(e=>e.op));
    assert.deepEqual(copy.actors[0],doc.actors[0]);
    const s=activeActor(copy).state;
    assert.equal(s.grip,true);assert.equal(s.side,-1);assert.equal(s.stance,'rest');
    return effectivePose(s.stance,s.side,s.joints);
  };
  const wave=poseFor('左手挥手，头向右转，然后抬头');
  assert.deepEqual(wave.Neck,[-24,-38,-7]);
  assert.deepEqual(wave.Hand_R,[1,2,3]);
  assert.equal(wave.Hand_L[2],16);
  assert.deepEqual(poseFor('右脚向前迈步'),mirrorJoints(preset('walk')));
  const reach=poseFor('双臂向前伸直，半蹲，抬头');
  assert.deepEqual(reach.Arm_R,[-90,0,-8]);
  assert.deepEqual(reach.Knee_L,[91,0,0]);
  assert.deepEqual(reach.Neck,[-24,0,0]);
  assert.deepEqual(poseFor('举起右手并抬左膝，身体左转').Thigh_L,[-60,0,3]);
  const precise=poseFor('上身前倾12.5度，头向左转30°，低头5度');
  assert.deepEqual(precise.Neck,[5,30,-7]);assert.equal(precise.Spine[0],12.5);
  assert.throws(()=>poseFor('低头190度'));
  assert.throws(()=>poseFor('双手平举30度'));
  for(const s of ['','不要举起右手','左手举高，转一圈','挥左手，双手前伸','抬头并低头','站立，迈步','a'.repeat(321)])
    assert.throws(()=>phrasePose(t.request,s));
  assert.deepEqual(doc,backup);
});

test('strength interpolates validated absolute rotations on the short arc without repeated attenuation',()=>{
  const doc=newProject();activeActor(doc).state.joints.Hand_L=[0,170,8];
  const t=startPoseProposal(doc,'angle'),data=phrasePose(t.request,'挥左手');
  const hand=data.changes.find(e=>e.joint==='Hand_L');
  hand.angles=[0,-170,16];
  for(const [percent,value] of [[50,180],[75,-175],[25,175],[100,-170]]){
    const review=t.review(doc,data,{percent});
    const copy=review.preview(doc,['Hand_L']);
    assert.deepEqual(activeActor(copy).state.joints.Hand_L,[0,value,8+8*percent/100]);
  }
  assert.throws(()=>t.review(doc,data,{percent:0}));
  hand.angles[0]=240;
  assert.throws(()=>t.review(doc,data,{percent:25}));
});

test('pose result rejects wrong ids, extra fields, duplicate or invalid rotations and stale reviews',()=>{
  const doc=newProject(),backup=structuredClone(doc),t=startPoseProposal(doc,'this');
  const data=phrasePose(t.request,'向左看'),entry=data.changes[0];
  assert(Object.isFrozen(t.request.values.Neck));
  const invalid=[{schema:2},{documentVersion:2},{actorId:'p2'},{requestId:'old'},{units:'mm'},{changes:[]},
    {code:'run'},{changes:[entry,entry]},{changes:[{...entry,extra:1}]},{changes:[{...entry,joint:'__proto__'}]},
    {changes:[entry,{...entry,joint:'constructor'}]},{changes:[{joint:'Neck',angles:[0,0,0]}]}];
  for(const angles of [[0,1],null,['0',1,2],[181,0,0],[0,-181,0],[Infinity,0,2],[0,NaN,0],[0,,0]])
    invalid.push({changes:[{...entry,angles}]});
  for(const patch of invalid)assert.throws(()=>t.review(doc,{...data,...patch}));
  const old=t.review(doc,data),review=t.review(doc,data);
  assert.throws(()=>old.preview(doc,['Neck']));
  for(const keys of [[],['Neck','Neck'],['Arm_R']])assert.throws(()=>review.preview(doc,keys));
  data.changes[0].angles[1]=99;
  assert.equal(activeActor(review.preview(doc,['Neck'])).state.joints.Neck[1],38);
  assert.deepEqual(doc,backup);
  addActor(doc,'copy');
  assert.throws(()=>review.accept(doc,['Neck'],()=>assert.fail('stale')));
  const next=startPoseProposal(doc,'new'),chosen=next.review(doc,phrasePose(next.request,'挥右手'));
  let recorded=0;
  chosen.accept(doc,['Hand_R'],()=>recorded++);
  assert.equal(activeActor(doc).state.joints.Hand_R[2],-16);
  assert.throws(()=>chosen.accept(doc,['Hand_R'],()=>recorded++));
  assert.equal(recorded,1);
});

test('model and clipboard prompt only include whitelisted values, image consent and one JSON object',async()=>{
  const doc=newProject();doc.title='PRIVATE';activeActor(doc).name='PRIVATE';
  const t=startPoseProposal(doc,'model'),req=t.request,image={pixels:true};
  const prompt=posePrompt({...req,debug:'PRIVATE',values:{...req.values,notes:'PRIVATE'}},'look left');
  assert(!prompt.includes('PRIVATE'));assert(prompt.includes('look left'));
  const result=phrasePose(req,'向左看'),json=JSON.stringify(result);
  const marker=String.fromCharCode(96).repeat(3);
  assert.deepEqual(parsePoseResult(marker+'json\n'+json+'\n'+marker),result);
  for(const text of ['text '+json,' '.repeat(8193),'{',json+json])assert.throws(()=>parsePoseResult(text));
  let destroyed=0,calls=0;
  const model={
    availability(config){calls++;assert.equal(config.expectedInputs[1].type,'image');return 'available'},
    create({signal}){return {
      prompt(messages,options){
        const [text,photo]=messages[0].content;
        assert.equal(options.signal,signal);assert.equal(photo.value,image);
        assert(!text.value.includes('PRIVATE'));
        assert.deepEqual(options.responseConstraint.properties.actorId.enum,['p1']);
        return json;
      },
      destroy(){destroyed++}
    }}
  };
  await assert.rejects(requestPose(req,'',{model,image}),/允许/);
  assert.equal(calls,0);
  const data=await requestPose(req,'',{model,image,approved:true});
  assert.equal(t.review(doc,data).changes[0].op,'Neck');
  assert.equal(destroyed,1);assert.equal(calls,1);
});

test('unavailable or downloadable model never starts, abort and timeout release a stalled session',async()=>{
  const req=startPoseProposal(newProject(),'a').request;
  for(const status of ['unavailable','downloadable','downloading']){
    const model={availability:()=>status,create(){assert.fail('started model')}};
    await assert.rejects(requestPose(req,'挥手',{model}),/本机模型/);
  }
  let closed=0,started;
  const ready=new Promise(resolve=>{started=resolve});
  const model={availability:()=> 'available',create:()=>({
    prompt(){started();return new Promise(()=>{})},destroy(){closed++}
  })};
  const c=new AbortController(),job=requestPose(req,'wave',{model,signal:c.signal});
  await ready;c.abort();await assert.rejects(job,/取消/);
  await assert.rejects(requestPose(req,'wave',{model,timeout:15}),/超时/);
  assert.equal(closed,2);
  let finish;
  const delayed={availability:()=> 'available',create:()=>new Promise(resolve=>{finish=resolve})};
  await assert.rejects(requestPose(req,'wave',{model:delayed,timeout:15}),/超时/);
  finish({prompt(){assert.fail('late session')},destroy(){closed++}});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(closed,3);
});

function fixture(){
  const ctx=canvas=>new Proxy({canvas,NO_ERROR:0,getError:()=>0,
    get drawingBufferWidth(){return canvas.width},get drawingBufferHeight(){return canvas.height}},
    {get:(t,k)=>k in t?t[k]:()=>1});
  return loadUI(process.env.STUDIO_HTML||'dist/FitStudio_V5.html',ctx,'#pose-ai');
}
test('pose panel isolates preview and clipboard revisions, applies only selected joints, undo, redo and reopen',async()=>{
  const {app,$}=fixture(),el=k=>$('poseAi'+k);
  const before=JSON.stringify(app.doc),view=JSON.stringify(app.renderer.viewState),nodes=app.engine.nodes;
  assert.equal(app.tab,'pose');assert.equal(el('Apply').disabled,false);
  el('None').click();assert(el('Apply').disabled);
  el('All').click();assert(!el('Apply').disabled);
  el('Mode').value='manual';el('Mode').onchange();
  const template=()=>JSON.parse(el('Prompt').value.split('\n')[1]);
  const first=template();
  el('Text').value='手臂抬起，头稍向左转';el('Text').oninput();
  const enter=data=>{el('JSON').value=JSON.stringify(data);el('JSON').oninput();el('Run').click()};
  enter(first);assert(el('Apply').disabled);
  const next=template();next.changes.push({joint:'Neck',angles:[1,9,0]});
  enter(next);assert(!el('Apply').disabled);
  el('JSON').oninput();assert(el('Apply').disabled);el('Run').click();
  const arm=el('Items').children[0].children[0];arm.checked=false;arm.onchange();
  el('Amount').value='50';el('Amount').onchange();
  assert.equal(el('Items').children[0].children[0].checked,false);
  assert.equal(JSON.stringify(app.doc),before);assert.equal(app.engine.nodes,nodes);
  assert.equal(JSON.stringify(app.renderer.viewState),view);
  assert.equal(app.history.historyList.length,0);
  el('Apply').click();
  assert.equal(app.state.joints.Arm_L,undefined);assert.equal(app.state.joints.Neck[1],4.5);
  assert.equal(app.history.historyList.length,1);
  const saved=app.session.save(app.doc);
  assert(!JSON.stringify(saved).includes('手臂抬起'));
  $('undo').click();assert.equal(JSON.stringify(app.doc),before);
  $('redo').click();assert.equal(app.state.joints.Neck[1],4.5);
  await app.saves.openProject(saved,false);
  assert.equal(app.state.joints.Neck[1],4.5);assert.equal(app.state.joints.Arm_L,undefined);
});
test('invalid text, missing model and a changed actor cannot silently reuse an earlier candidate',async()=>{
  const {app,$}=fixture(),el=k=>$('poseAi'+k);
  el('Text').value='左手挥手，保持原样';el('Text').oninput();el('Run').click();
  assert(el('Apply').disabled);assert.match(el('Status').textContent,/保持原样/);
  el('Mode').value='model';el('Mode').onchange();await el('Run').onclick();
  assert(el('Apply').disabled);assert.match(el('Status').textContent,/本机模型/);
  el('Mode').value='phrase';el('Mode').onchange();el('Walk').click();
  assert(!el('Apply').disabled);
  app.state.shape.neckDelta=-15;app.camera.rebuild();
  assert(el('Apply').disabled);el('Apply').click();
  assert.equal(app.history.historyList.length,0);
  el('Close').click();assert.equal(el('Text').value,'');
});
