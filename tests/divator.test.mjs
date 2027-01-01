import test from 'node:test';
import assert from 'node:assert/strict';
import { createSession } from '../src/project/session.js';
import { newProject, addActor } from '../src/project/document.js';
import { wearLook, wearPiece } from '../src/equipment/catalog.js';
import { itemsById, parameterValue } from '../src/equipment/registry.js';
import { inventory, ownerOf } from '../src/equipment/inventory.js';
import { sampleLayer, gearGLB } from '../src/equipment/preview.js';
import { validateItem } from '../src/equipment/standard.js';
import { at, world } from '../src/core/math.js';
import { assetOf } from '../src/io/mesh-reader.js';
import { loadUI } from './harness.mjs';
import { inspectFit } from '../src/geometry/intersections.js';
import { gearPlan } from '../src/render/prints.js';
import { outfitIndex, outfitNotes, recommend } from '../src/ai/outfits.js';

const rec=itemsById['mask.divator'];
const find=(model,name)=>model.nodes.find(n=>n.name===name);

test('Divator retains the old full-face kit, rejects bad frame dyes and round-trips two independent colorways',()=>{
  const session=createSession(),doc=newProject(),s=doc.actors[0].state;
  wearLook(s,'ocean');
  const old=session.save(doc);
  assert.deepEqual(session.load(old).doc,doc);
  assert.equal(s.kit.mask,'ocean');
  assert.equal(s.kit.air,'full');
  assert(!('divatorFrame' in s.kit));
  wearPiece(s,'mask','divator');
  assert.equal(s.kit.mask,'divator');
  assert.equal(s.kit.air,'none');
  assert.equal(s.kit.pack,'bcd');
  const defaultFrame=rec.defaults['kit.divatorFrame'];
  assert.equal(parameterValue(s,rec,'kit.divatorFrame'),defaultFrame);
  s.color='#223344';
  s.kit.divatorBody='#de2851';
  s.kit.divatorFrame='#305274';
  const other=addActor(doc,'copy').state;
  other.kit.divatorBody='#1e242b';
  other.kit.divatorFrame='#eeb532';
  const reopened=createSession().load(session.save(doc)).doc;
  assert.deepEqual(reopened,doc);
  const rows=inventory(reopened,true).filter(r=>r.id===rec.id);
  assert.equal(rows.length,1);
  assert.deepEqual(rows[0].uses.map(({parameters:p})=>[p['kit.divatorBody'],p['kit.divatorFrame']]),
    [['#de2851','#305274'],['#1e242b','#eeb532']]);
  const invalid=session.save(doc);
  invalid.actors[0].state.kit.divatorFrame='url(unsafe)';
  const fixed=session.load(invalid).doc.actors[0].state;
  assert.equal(parameterValue(fixed,rec,'kit.divatorFrame'),defaultFrame);
  assert.equal(fixed.color,s.color);
  assert.equal(fixed.kit.divatorBody,'#de2851');
  wearPiece(s,'mask','pro');
  assert.equal(s.color,'#223344');
  assert.throws(()=>validateItem({...rec,defaults:{...rec.defaults,'kit.divatorFrame':'#abc'}}));
});

test('integrated valve belongs to the mask, with a separate moving BCD hose and five adjustable straps',()=>{
  const session=createSession(),doc=newProject(),s=doc.actors[0].state;
  wearLook(s,'ocean');
  wearPiece(s,'mask','divator');
  const model=()=>session.layers(doc)[0].model;
  const initial=model();
  const valve=find(initial,'Divator_Valve');
  assert.equal(ownerOf(valve,'Graphite'),'mask');
  assert.equal(ownerOf(find(initial,'Flex_Primary'),'BlackRubber'),'pack');
  assert(!find(initial,'Primary'));
  const straps=initial.nodes.filter(n=>n.name.startsWith('Strap_'));
  assert.equal(straps.length,5);
  for(const node of straps){
    assert.equal(initial.handles[node.meta.hook].category,'strap');
    assert.equal(node.data.BlackRubber.w.length,node.data.BlackRubber.v.length/3);
  }
  const contacts=inspectFit(initial).filter(hit=>hit.names.some(n=>n==='Flex_Primary'||n==='Rear'||n.startsWith('Strap_')));
  assert.deepEqual(contacts.map(h=>h.pair),[]);
  const before=find(initial,'Flex_Primary').line.pts;
  s.fitX=106;s.fitZ=98;
  s.joints.Neck=[-12,24,8];
  s.offsets.Divator_Valve=[5,-6,23];s.angles.Divator_Valve=[7,-15,12];
  s.offsets.DivatorTop=[3,7,1];
  const posed=model(),line=find(posed,'Flex_Primary').line;
  assert.notDeepEqual(line.pts.at(-1),before.at(-1));
  assert.equal(line.end,find(posed,'Divator_Valve'));
  assert.deepEqual(line.pts.at(-1),at(world(line.end),[44,0,0]));
  assert.deepEqual(line.pts[0],at(world(line.start),[42,59,0]));
  assert.deepEqual(session.load(session.save(doc)).doc,doc);
  const glb=session.exportGLB(doc,false,true);
  const json=JSON.parse(new TextDecoder().decode(glb.subarray(20,20+new DataView(glb.buffer).getUint32(12,true))));
  assert(json.skins.length>0);
  for(const name of ['Divator_Valve','CTRL_DivatorTop','Rear','Flex_Primary'])assert(find(json,name),name);
  s.showStrap=false;s.showHose=false;
  const hidden=model();
  assert(!hidden.nodes.some(n=>/^(Rear$|Strap_|Anchor_|Flex_|Divator_Tab_)/.test(n.name)));
  assert(find(hidden,'Divator_Valve'));
  s.showHose=true;
  wearPiece(s,'pack','none');
  assert(!find(model(),'Flex_Primary'));
  assert.match(outfitNotes(doc,s,['mask']).join(' '),/DIVATOR.*BCD/);
  wearPiece(s,'air','full');
  assert.equal(s.kit.mask,'ocean');
  assert(!find(model(),'Divator_Valve'));
});

test('Divator keeps its five straps clear of loose and tied hair without a hood',()=>{
  const session=createSession(),doc=newProject();
  addActor(doc,'M');
  for(const actor of doc.actors){
    wearLook(actor.state,'dive');
    wearPiece(actor.state,'mask','divator');
    actor.state.joints.Neck=[-5,25,0];
  }
  for(const style of ['long','wave','bob','pony','bun']){
    for(const actor of doc.actors) actor.state.hair.style=style;
    for(const {model,actor} of session.layers(doc,true)){
      assert.equal(model.nodes.filter(n=>n.name.startsWith('Strap_')).length,5);
      const hits=inspectFit(model).filter(h=>h.kind==='hair'&&h.names.some(n=>n==='Rear'||n.startsWith('Strap_')));
      assert.deepEqual(hits.map(h=>h.pair),[],actor.state.sex+' '+style);
    }
  }
});

test('Divator standalone GLB includes the visor, buckles and valve, excluding other equipment and wearer',()=>{
  const session=createSession(),doc=newProject(),actor=addActor(doc,'M'),s=actor.state;
  wearLook(s,'dive');
  wearPiece(s,'mask','divator');
  s.kit.divatorBody='#305490';s.kit.divatorFrame='#db883c';s.glass=37;
  const layer=sampleLayer(session,actor,rec);
  const {nodes}=layer.model;
  assert(nodes.every(n=>/^Item_(Divator|Anchor_|Strap_|Rear)/.test(n.name)));
  for(const key of ['Divator_Valve','Divator_Skirt','Anchor_Top','Divator_Visor'])assert(find(layer.model,'Item_'+key));
  const mesh=assetOf(gearGLB(layer).buffer,'mask.divator.glb');
  assert(mesh.dims.every((n,i)=>n>[158,220,230][i]&&n<[240,340,360][i]));
  assert(mesh.count>10000 && mesh.count<150000);
  assert(mesh.parts.some(p=>p.color==='#305490'));
  assert(mesh.parts.some(p=>p.color==='#db883c'));
  assert(mesh.parts.some(p=>p.title==='Visor'&&Math.abs(p.alpha-.37)<.001));
  const row=inventory(doc).find(r=>r.id===rec.id);
  const plan=gearPlan(session.layers(doc)[0],row,{mode:'item',px:800});
  assert(plan.views[0].yaw<0);
  for(const query of ['AGA','Interspiro DIVATOR','AGA Interspiro Divator full face mask']){
    const result=recommend(outfitIndex([]),'ocean',query);
    assert.equal(result.kit.mask,'divator');
    assert.equal(result.kit.air,'none');
    assert.equal(result.kit.pack,'bcd');
  }
});

test('offline Divator example, color presets, custom frame, undo, equipment file and re-wear',async()=>{
  const surface=canvas=>new Proxy({canvas,NO_ERROR:0,getError:()=>0,
    get drawingBufferWidth(){return canvas.width},get drawingBufferHeight(){return canvas.height}},
    {get:(o,k)=>k in o?o[k]:()=>1});
  const {app,$,click,files}=loadUI(process.env.STUDIO_HTML||'dist/FitStudio_V5.html',surface,'#divator');
  assert.equal(app.state.kit.mask,'divator');
  assert.equal(app.focus,'head');
  assert.equal($('palette').hidden,false);
  assert.equal($('divatorDyes').hidden,false);
  const old=app.state.color;
  click('color','#91979e');
  assert.equal(app.engine.mats.Mask_Elastomer.c,'#91979e');
  $('divatorFrame').onpointerdown();
  $('divatorFrame').value='#613534';$('divatorFrame').oninput();
  assert.equal(app.engine.mats.DivatorFrame.c,'#613534');
  assert.equal(app.engine.mats.Mask_Elastomer.c,'#91979e');
  assert.equal(app.state.color,old);
  $('resetDivatorFrame').click();
  assert.equal(app.engine.mats.DivatorFrame.c,rec.defaults['kit.divatorFrame']);
  $('undo').click();
  assert.equal($('divatorFrame').value,'#613534');
  $('connectionViews').children.find(el=>el.textContent==='呼吸阀').click();
  assert.equal(app.selected,'Divator_Valve');
  $('goLibrary').click();
  const swatch=$('swatches').children.find(l=>l.textContent==='面罩').children[0];
  assert.equal(swatch.value,'#91979e');
  swatch.onpointerdown();swatch.value='#246ace';swatch.oninput();
  $('gearRecords').open=true;
  $('gearSearch').value='aga interspiro divator full face mask';$('gearSearch').oninput();
  assert.equal($('gearRecord').value,rec.id);
  $('exportRecord').click();
  const file=files.get('mask.divator.fitgear.json');
  const exported=validateItem(JSON.parse(await file.text()));
  assert.equal(exported.defaults['kit.divatorBody'],'#246ace');
  assert.equal(exported.defaults['kit.divatorFrame'],'#613534');
  app.closet.lookBtns.fit.click();
  assert.equal($('divatorHint').hidden,true);
  await $('recordFile').onchange({target:{files:[new File([file],'mask.divator.fitgear.json')]}});
  assert.equal(app.state.kit.mask,'divator');
  assert.equal(app.engine.mats.Mask_Elastomer.c,'#246ace');
  assert.equal(app.engine.mats.DivatorFrame.c,'#613534');
  $('undo').click();assert.equal(app.state.kit.mask,'none');
  $('redo').click();assert.equal(app.state.kit.mask,'divator');
});
