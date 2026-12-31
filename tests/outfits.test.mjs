import test from 'node:test';
import assert from 'node:assert/strict';
import { outfitIndex, recommend, outfitLinks, outfitNotes } from '../src/ai/outfits.js';
import { wardrobe, itemsById } from '../src/equipment/registry.js';
import { addActor, activeActor, newProject } from '../src/project/document.js';
import { loadUI } from './harness.mjs';

function fixture(hash=''){
  function ctx(canvas){
    const gl={canvas,NO_ERROR:0,getError:()=>0,
      get drawingBufferWidth(){return canvas.width},get drawingBufferHeight(){return canvas.height}};
    return new Proxy(gl,{get:(t,k)=>k in t?t[k]:()=>1});
  }
  const ui=loadUI(process.env.STUDIO_HTML||'dist/FitStudio_V5.html',ctx,hash);
  const row=slot=>ui.$('outfitSlots').children.find(r=>r.dataset.slot===slot);
  const box=slot=>row(slot).children[0].children[0];
  const choose=(slot,value)=>{const select=row(slot).children[2];select.value=value;select.onchange()};
  const query=value=>{const el=ui.$('outfitQuery');el.value=value;el.oninput();ui.$('outfitGenerate').click()};
  return {...ui,row,box,choose,query};
}

test('all nine scene recipes resolve to registered slots, extras and complete hose connections',()=>{
  const index=outfitIndex([]);
  assert.equal(index.plans.size,10);
  for(const [key] of index.plans){
    const result=recommend(index,key);
    if(key==='current'){assert.deepEqual(result.kit,{});continue}
    assert.deepEqual(Object.keys(result.kit),Object.keys(wardrobe));
    assert.deepEqual(outfitLinks(result.kit).issues,[]);
    assert.deepEqual(result.missing,[]);
    for(const id of result.extras)assert.equal(itemsById[id].slot,'extra');
  }
  const wet=recommend(index,'rescue','水肺潜水、双窗面镜、不要腕表，头灯、extra.Brow、未知型号');
  assert.equal(wet.kit.mask,'twin');
  assert.equal(wet.kit.pack,'bcd');
  assert.deepEqual(wet.extras,['extra.Brow']);
  assert.deepEqual(wet.missing,['未知型号']);
  const one=recommend(index,'current','不要头套、feet.rain、__proto__、mask.unknown');
  assert.deepEqual(one.kit,{head:'none',feet:'rain'});
  assert.deepEqual(one.missing,['__proto__','mask.unknown']);
});

test('current outfit ranking favors connected components, breaks ties with valid personal outfits and skips broken entries',()=>{
  const index=outfitIndex([]),current={...index.plans.get('fit').kit,air:'ldv',mask:'pro'};
  const suggest=i=>recommend(i,'current','',current).plan;
  assert.equal(suggest(index).id,'rescue');
  const kit={...index.plans.get('rescue').kit,hands:'mechanic'};
  const owned=outfitIndex([
    ['a',{type:'outfit',name:'甲',style:{kit}}],
    ['b',{type:'outfit',name:'乙',style:{kit:current}}]
  ]);
  assert.equal(suggest(owned).id,'owned:a');
  assert.match(suggest(owned).reason,/调节器/);
});

test('personal matches are explicit, invalid IDs and ambiguous names cannot select arbitrary entries',()=>{
  const kit={...activeActor(newProject()).state.kit,mask:'constructor',feet:'trail'};
  const index=outfitIndex(new Map([
    ['a',{name:'雨季 A',type:'outfit',style:{kit}}],
    ['b',{name:'个人腰包',type:'item',gearId:'extra.pouch'}],
    ['c',{name:'个人腰包',type:'item'}]
  ]));
  const result=recommend(index,'daily','雨季 A,extra.pouch,个人腰包');
  assert.equal(result.kit.feet,'trail');assert(!('mask' in result.kit));
  assert.deepEqual(result.extras,['owned:b']);assert.equal(result.missing.length,2);
  assert.throws(()=>outfitLinks(kit));
  assert.throws(()=>recommend(index,'__proto__'));
});

test('mask and hose conflicts offer explicit repairs while unrelated edits tolerate existing disconnected hoses',()=>{
  const kit=recommend(outfitIndex([]),'rescue').kit;
  const bad={...kit,mask:'dual',pack:'none'};
  assert.deepEqual(outfitLinks(bad,kit).fix,{mask:'pro',pack:'scba'});
  const dive={...bad,air:'full'};
  assert.deepEqual(outfitLinks(dive).fix,{mask:'ocean',pack:'bcd'});
  const loose={...kit,pack:'none'};
  assert.deepEqual(outfitLinks({...loose,hands:'rubber'},loose).issues,[]);
  const doc=newProject(),s=activeActor(doc).state;
  s.kit={...loose,head:'hood',feet:'fins'};s.showHose=false;
  s.extras.push({anchor:'Hand_R',label:'手提箱',visible:true});
  doc.world.objects.push({visible:true,parent:{actor:doc.active,anchor:'Hand_R'}});
  const text=outfitNotes(doc,s,[]).join(' ');
  for(const key of ['手提箱','头套','脚蹼','隐藏软管','未接到'])assert(text.includes(key));
});

test('preview and cancel leave camera, history, assets, UID and live mesh caches untouched',()=>{
  const {app,$,query}=fixture();
  const original=JSON.stringify(app.doc),camera=JSON.stringify(app.renderer.viewState);
  const nodes=app.engine.nodes,uid=app.engine.store.uid;
  $('outfitOpen').click();
  assert.equal($('outfitApply').disabled,false,$('outfitStatus').textContent);
  $('outfitMatch').click();
  assert.equal($('outfitPlan').value,'fit');
  assert($('outfitApply').disabled);
  query('雨天巡检、头灯、保温杯');
  assert.match($('outfitMissing').textContent,/保温杯/);
  $('outfitViews').children[3].click();
  $('outfitQuery').oninput();
  $('outfitExtras').children[0].children[0].onchange();
  assert($('outfitApply').disabled);
  $('outfitClose').click();
  assert.equal(JSON.stringify(app.doc),original);
  assert.equal(JSON.stringify(app.renderer.viewState),camera);
  assert.equal(app.engine.nodes,nodes);
  assert.equal(app.history.historyList.length,0);
  assert.equal(app.session.assetStats().count,0);
  assert.equal(app.engine.store.uid,uid);
});

test('partial approval is isolated to the selected actor, survives save/reopen and uses one undo',async()=>{
  const {app,$,box,choose}=fixture();
  addActor(app.doc,'copy');
  app.state.hair.fringe=11;
  app.state.offsets.HairFront=[-4,3,2];
  app.state.offsets.HEAD_PM=[1,2,3];
  app.camera.rebuild();
  const initial=JSON.stringify(app.doc),other=JSON.stringify(app.doc.actors[0]);
  $('outfitOpen').click();
  for(const key of ['mask','pack','hands']){const b=box(key);b.checked=false;b.onchange()}
  assert.equal($('outfitApply').disabled,true);
  assert.equal($('outfitFix').hidden,false);
  $('outfitApply').click();assert.equal(JSON.stringify(app.doc),initial);
  $('outfitFix').click();choose('feet','trail');
  assert.equal(box('mask').checked,true);assert.equal(box('pack').checked,true);
  assert.equal(box('hands').checked,false);
  $('outfitApply').click();
  assert.equal(app.state.kit.air,'ldv');assert.equal(app.state.kit.hands,'none');
  assert.equal(app.state.kit.feet,'trail');assert.equal(app.state.extras.length,2);
  assert.equal(app.state.hair.fringe,11);assert.deepEqual([...app.state.offsets.HairFront],[-4,3,2]);
  assert.equal(JSON.stringify(app.doc.actors[0]),other);
  assert.equal(app.history.historyList.length,1);
  const saved=app.session.save(app.doc);
  $('undo').click();assert.equal(JSON.stringify(app.doc),initial);
  $('redo').click();assert.equal(app.state.extras.length,2);
  await app.saves.openProject(saved,false);
  assert.equal(app.state.extras[0].gearId,'extra.Brow');
  assert.equal(app.state.extras[1].gearId,'extra.radio');
  assert.equal(app.state.kit.feet,'trail');
  $('outfitOpen').click();
  assert.equal($('outfitExtras').children[0].children[0].disabled,true);
  assert.equal($('outfitExtras').children[2].children[0].disabled,true);
  $('outfitClose').click();
});

test('a collected mesh is staged with saved transform, hidden and worn items are never removed',()=>{
  const {app,$,query}=fixture();
  $('prop_radio').click();
  const radio=app.state.extras[0];
  app.state.offsets[radio.id]=[5,6,7];
  $('collect').click();$('remove').click();
  const owned=[...app.shelf.catalogue.values()][0];
  owned.name='通讯器甲';
  $('watch').click();app.state.extras[0].visible=false;
  $('outfitOpen').click();
  $('outfitPlan').value='current';$('outfitPlan').onchange();
  assert($('outfitApply').disabled);
  query('通讯器甲');
  assert(!$('outfitApply').disabled,$('outfitStatus').textContent);
  $('outfitApply').click();
  const [watch,added]=app.state.extras;
  assert.equal(watch.visible,false);assert.equal(added.gearId,'extra.radio');
  assert.deepEqual([...app.state.offsets[added.id]],[5,6,7]);
  assert.equal(added.anchor,radio.anchor);
});

test('rejected meshes, stale sessions and over-budget previews cannot change the project or history',()=>{
  const {app,$,query}=fixture('#outfits');
  assert(app.outfit.isOpen());
  app.shelf.catalogue.set('bad',{name:'坏模型',type:'item',anchor:'wrong',bytes:'bad'});
  query('坏模型');
  assert($('outfitApply').disabled);
  assert.equal(app.engine.store.bank.size,0);
  $('outfitClose').click();
  $('outfitOpen').click();
  app.state.hair.fringe=7;app.camera.rebuild();
  assert($('outfitApply').disabled);
  $('outfitApply').click();$('outfitClose').click();
  assert.equal(app.history.historyList.length,0);
  const mesh=app.extras.meshFor(itemsById['extra.Wrist_L']);
  for(let i=0;i<20;i++)app.engine.assets.addMesh(app.state,mesh,'Wrist_L');
  const id=app.engine.store.uid;
  $('outfitOpen').click();
  assert($('outfitApply').disabled);
  assert.match($('outfitStatus').textContent,/20/);
  assert.equal(app.engine.store.uid,id);assert.equal(app.engine.store.bank.size,1);
  assert.equal(app.state.extras.length,20);
});
