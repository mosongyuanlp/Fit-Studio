import test from 'node:test';
import assert from 'node:assert/strict';
import { applyLightPlan, balanceSurface, lightGroups, lightPlans, meterLight, subjectPass } from '../src/ai/light-plans.js';
import { defaultLighting, lightingPresets, lightDirection, readLighting } from '../src/project/world.js';
import { cameraAxes } from '../src/render/framing.js';
import { deg, dot, mv, rot, xf } from '../src/core/math.js';
import { loadUI } from './harness.mjs';

const json=JSON.stringify;
const layer={transform:xf(),model:{roots:{skull:{t:xf()}}}};
const camera={yaw:.2,pitch:.05,roll:0};
const base=defaultLighting();
const subject={count:2600,selected:2600,others:0,mean:.35,dark:.17,hot:.02,glass:430,glints:.18,polished:.1};
function fixture(hash=''){
  function ctx(canvas){
    const gl={canvas,NO_ERROR:0,getError:()=>0,
      get drawingBufferWidth(){return canvas.width},get drawingBufferHeight(){return canvas.height}};
    return new Proxy(gl,{get:(t,k)=>k in t?t[k]:()=>1});
  }
  return loadUI(process.env.STUDIO_HTML||'dist/FitStudio_V5.html',ctx,hash);
}

test('the raw light meter ignores backdrop and foreground props, separates actors, gloss and visor highlights',()=>{
  const {colorFor}=subjectPass('a');
  assert.deepEqual(colorFor({layer:{ground:{}},key:'Visor'}),[0,0,0]);
  assert.deepEqual(colorFor({layer:{actor:{id:'a'}},key:'Visor'}),[1,0,1]);
  assert.deepEqual(colorFor({layer:{actor:{id:'b'}},mat:{rough:.2}}),[0,1,.25]);
  const px=[],mask=[];
  function add(value,r,g,b){px.push(value,value,value,255);mask.push(r,g,b,255)}
  for(let i=0;i<24;i++)add(i<6?225:130,255,0,255);
  add(255,0,255,64);add(0,255,0,0);
  for(let i=0;i<1000;i++)add(255,0,0,0);
  const r=meterLight(px,mask);
  assert.equal(r.count,26);assert.equal(r.selected,25);assert.equal(r.others,1);
  assert.equal(r.polished,1/26);assert.equal(r.glints,.25);assert.equal(r.dark,1/26);
  assert.equal(r.hot,1/26);assert(Math.abs(r.mean-3945/(26*255))<1e-8);
  assert.equal(meterLight([1,2,3,4],[255,0,255,255]).glints,null);
  assert.equal(meterLight([255,255,255,255],[0,0,0,255]).count,0);
  assert.throws(()=>meterLight(px,[0,0,0,0]));
});

test('lighting adapts to visible subjects, face direction, polished material, glare, back and group views',()=>{
  const get=(m=subject,v=camera)=>lightPlans(layer,v,base,m);
  const list=get();
  assert.equal(list.length,4);
  assert.equal(list.find(p=>p.preferred).id,'surface');
  assert.match(list[1].name,/镜片/);
  assert(get({...subject,polished:.8})[1].lighting.key<list[1].lighting.key);
  assert(get({...subject,mean:.08})[0].lighting.key>get({...subject,mean:.72})[0].lighting.key);
  assert.match(get({...subject,others:1200})[0].name,/多人/);
  assert.equal(get({...subject,glass:0,glints:null},{yaw:Math.PI,pitch:0})[2].preferred,true);
  assert.equal(get({count:0})[0].preferred,true);
  assert.equal(get(subject,{...camera,yaw:-camera.yaw})[0].lighting.yaw,-list[0].lighting.yaw);
  for(const item of list)assert.deepEqual(item.lighting,readLighting(item.lighting));
});

test('world-locked directions account for camera roll and local actor rotation, with pitch clamped to the project limits',()=>{
  const rotated=rot(0,76*deg,0),view={yaw:.23,pitch:.05,roll:.17};
  const locked={...base,space:'world',shadows:false};
  const a=lightPlans(layer,view,base,subject),b=lightPlans(layer,view,locked,subject,rotated);
  const expected=mv(rotated,mv(cameraAxes(view),lightDirection(a[0].lighting.yaw,a[0].lighting.pitch)));
  assert(dot(expected,lightDirection(b[0].lighting.yaw,b[0].lighting.pitch))>.99999);
  for(const pitch of [-Math.PI/2,Math.PI/2]){
    for(const plan of lightPlans(layer,{...view,pitch},locked,subject)){
      assert.equal(plan.lighting.shadows,false);assert.equal(plan.lighting.space,'world');
      assert.deepEqual(readLighting(plan.lighting),plan.lighting);
    }
  }
});

test('a second render is accepted only if the shadow and highlight trade-off improves',()=>{
  const plan=lightPlans(layer,camera,base,subject)[1];
  const dark={...subject,dark:.4,mean:.18,glints:.06};
  let calls=0;
  const adjusted=balanceSurface(plan,subject,()=>++calls===1?dark:{...subject,dark:.19,glints:.08});
  assert.equal(calls,2);assert(adjusted.lighting.fill>plan.lighting.fill);
  assert.equal(balanceSurface(plan,subject,()=>subject),plan);
  calls=0;
  assert.equal(balanceSurface(plan,subject,()=>++calls===1?dark:{...subject,glints:.99}),plan);
  assert.equal(balanceSurface(plan,null,()=>assert.fail()),plan);
});

test('group selection and strength preserve unchecked lamps, world space, colors, and take the short yaw path',()=>{
  const target={...lightingPresets.cinema,space:'world',shadows:false,yaw:-174};
  const from={...base,yaw:174};
  const next=applyLightPlan(from,target,['key'],.5,true);
  assert.equal(Math.abs(next.yaw),180);assert.equal(next.keyColor,from.keyColor);
  for(const k of Object.keys(base))if(!lightGroups.key.includes(k))assert.equal(next[k],from[k]);
  for(let i=0;i<16;i++){
    const groups=Object.keys(lightGroups).filter((g,k)=>i&(1<<k));
    const changed=applyLightPlan(from,target,groups,1);
    for(const [id,[, ...keys]] of Object.entries(lightGroups)){
      for(const k of keys)assert.equal(changed[k],groups.includes(id)?target[k]:from[k]);
    }
    assert.equal(changed.space,'camera');assert.equal(changed.shadows,true);
  }
  assert.deepEqual(applyLightPlan(from,target,['fill'],0),from);
  assert.throws(()=>applyLightPlan(from,target,['__proto__'],1));
  assert.throws(()=>applyLightPlan(from,target,['key'],NaN));
  assert.throws(()=>applyLightPlan(from,{...target,key:Infinity},['key'],1));
});

test('compare, mirror, zero strength and cancel keep the project, bookmarks, camera, assets and live renderer untouched',()=>{
  const {app,$}=fixture();
  app.compose.open('stageLook');
  const snap=()=>json([app.doc,app.renderer.viewState,app.history.historyList,app.history.future,app.session.assetStats()]);
  const start=snap(),parts=app.renderer.parts;
  $('lightingAdvice').click();
  assert.equal($('lightOptions').children.length,4,$('lightLabStatus').textContent);
  $('lightOptions').children[3].click();
  $('lightMirror').checked=true;$('lightMirror').onchange();
  $('lightOriginal').click();assert($('lightLabApply').disabled);
  $('lightProposed').click();assert(!$('lightLabApply').disabled);
  $('lightAmount').value=0;$('lightAmount').oninput();assert($('lightLabApply').disabled);
  $('lightLabApply').click();$('lightLabCancel').click();
  assert.equal(snap(),start);assert.equal(app.renderer.parts,parts);
});

test('light lab applies only fill, with color lock, one history step and save/reopen',async()=>{
  const {app,$}=fixture('#light-lab');
  assert(app.lightAdvisor.isOpen());
  const before=json(app.doc),camera=json(app.renderer.viewState),lighting=app.doc.world.lighting;
  const shots=json(app.doc.shots);
  $('lightOptions').children[3].click();
  for(const [i,row] of $('lightParts').children.entries()){
    const b=row.children[0];b.checked=i===1;b.onchange();
  }
  $('lightPreserve').checked=true;$('lightPreserve').onchange();
  $('lightAmount').value=60;$('lightAmount').oninput();
  assert.equal(json(app.doc),before);
  $('lightLabApply').click();
  const now=app.doc.world.lighting;
  assert.notEqual(now.fill,lighting.fill);
  for(const k of Object.keys(lighting))if(!['fill','fillYaw','fillPitch'].includes(k))assert.equal(now[k],lighting[k]);
  assert.equal(app.history.historyList.length,1);
  assert.equal(json(app.doc.shots),shots);assert.equal(json(app.renderer.viewState),camera);
  const saved=app.session.save(app.doc,{group:true,camera:app.renderer.viewState});
  $('undo').click();assert.equal(json(app.doc),before);
  $('redo').click();assert.equal(json(app.doc.world.lighting),json(now));
  await app.saves.openProject(saved,false);
  assert.equal(json(app.doc.world.lighting),json(now));assert.equal(json(app.doc.shots),shots);
});

test('stale camera, stale document, out-of-sync controls and failed trial renders cannot commit a prior proposal',()=>{
  const {app,$}=fixture();
  app.compose.open('stageLook');
  for(const change of [()=>app.renderer.viewState.yaw+=.4,()=>app.doc.title='变化',()=>$('lightAmount').value=14]){
    $('lightingAdvice').click();change();$('lightLabApply').click();
    assert($('lightLabApply').disabled);$('lightLabCancel').click();
  }
  const before=json(app.doc);
  let released=0,draws=0;
  app.compose.prints.shotStudio=()=>({draw(){if(++draws===4)throw Error('显卡预览失败')},relight(){},release(){released++}});
  $('lightingAdvice').click();
  assert($('lightLabApply').disabled);assert($('lightExport').disabled);
  assert.equal($('lightOptions').children.length,0);
  $('lightLabCancel').click();assert.equal(released,1);
  assert.equal(app.history.historyList.length,0);assert.equal(json(app.doc),before);
});

test('PNG encoding that finishes after closing or switching schemes cannot download old results',async()=>{
  const {app,$,downloads}=fixture();
  const proto=Object.getPrototypeOf($('lightBefore'));
  let finish;
  proto.toBlob=cb=>{finish=()=>cb(new Blob(['sample']))};
  const before=json(app.doc);
  $('lightingAdvice').click();
  const old=$('lightExport').onclick();
  $('lightOptions').children[3].click();
  finish();await old;
  assert.equal(downloads.length,0);
  const closed=$('lightExport').onclick();
  $('lightLabCancel').click();
  finish();await closed;
  assert.equal(downloads.length,0);
  $('lightingAdvice').click();
  const valid=$('lightExport').onclick();
  finish();await valid;
  assert.equal(downloads.length,1);
  assert.match(downloads[0],/布光对照.*\.png$/);
  assert.equal(json(app.doc),before);assert.equal(app.history.historyList.length,0);
});
