import test from 'node:test';
import assert from 'node:assert/strict';
import {createSession} from '../src/project/session.js';
import {newProject,addActor} from '../src/project/document.js';
import {wearPiece,wearLook} from '../src/equipment/catalog.js';
import {inventory,ownerOf} from '../src/equipment/inventory.js';
import {itemsById,items,applyDefaults,parameterValue} from '../src/equipment/registry.js';
import {validateItem,decodeGearMesh} from '../src/equipment/standard.js';
import {sampleLayer,gearGLB} from '../src/equipment/preview.js';
import {boundsOf} from '../src/render/framing.js';
import {loadUI} from './harness.mjs';
import {assetOf} from '../src/io/mesh-reader.js';

test('old rubber swatch remains the fallback and independent glove and boot dyes survive reload',()=>{
  const session=createSession(),doc=newProject(),actor=doc.actors[0];
  wearLook(actor.state,'chemical');
  actor.state.kit.rubber='#284863';
  const old=session.save(doc);
  const migrated=session.load(old).doc;
  assert.deepEqual(migrated,doc);
  const s=migrated.actors[0].state;
  const colors=()=>{
    const {mats}=session.layers(migrated,true)[0].model;
    return [mats.Gauntlet.c,mats.FootRubber.c];
  };
  assert.deepEqual(colors(),['#284863','#284863']);
  Object.assign(s.kit,{gloveColor:'#b76324',bootColor:'#133658'});
  assert.deepEqual(session.load(session.save(migrated)).doc,migrated);
  assert.deepEqual(colors(),['#b76324','#133658']);
  for(const [slot,color] of [['hands','#b76324'],['feet','#133658']]){
    const row=inventory(migrated).find(v=>v.slot===slot);
    assert.equal(row.uses[0].parameters['kit.rubber'],color);
  }
  s.kit.bootColor='bad';
  assert(!session.load(session.save(migrated)).doc.actors[0].state.kit.bootColor);
});

const newWorkwear=['feet.trail','feet.rain','feet.chemical','hands.mechanic','hands.gauntlet','upper.canvas','upper.shell','lower.canvas','lower.storm'];
const envelope={format:'fitgear',schema:1,id:'extra.testSample',slot:'extra',name:'校验样本',order:1,version:'1.0.0',source:'Fit Studio V5',license:'MIT',anchor:'Belt',compatibleMasks:[],parameters:['offset','rotation','scale','stretch','center'],defaults:{offset:[0,0,0],rotation:[0,0,0],scale:100,stretch:[100,100,100],center:false},thumbnail:'iso'};

test('all 49 equipment records validate and 9 new workwear pieces isolate, export GLB and keep actors separate',()=>{
  assert.equal(items.length,49);
  for(const rec of items){
    validateItem(rec);
    if(rec.model.kind!=='empty'){
      assert(typeof rec.material==='string' && rec.material.trim().length>0,rec.id+' missing material');
      assert(typeof rec.description==='string' && rec.description.trim().length>0,rec.id+' missing description');
    }
  }
  const session=createSession(),doc=newProject(),actor=doc.actors[0],other=addActor(doc,'M');
  doc.active=actor.id;
  const otherSnap=structuredClone(other.state);
  const heights={};
  for(const id of newWorkwear){
    const rec=itemsById[id],key=id.split('.')[1];
    assert(rec,id);
    wearPiece(actor.state,rec.slot,key);
    assert.deepEqual(other.state,otherSnap);
    for(const p of rec.parameters){
      assert.equal(parameterValue(actor.state,rec,p),rec.defaults[p],id+' default mismatch for '+p);
    }
    const entry=inventory(doc).find(r=>r.id===id);
    assert(entry,id+' missing from inventory');
    assert.equal(entry.material,rec.material);
    assert.equal(entry.description,rec.description);
    const layer=sampleLayer(session,actor,rec);
    const size=boundsOf(layer).size;
    assert(size.every(v=>Number.isFinite(v) && v>20),id+' invalid size '+size.join(','));
    heights[id]=size[1];
    const glb=gearGLB(layer);
    const decoded=decodeGearMesh({...envelope,model:{kind:'glb',data:Buffer.from(glb).toString('base64')}});
    assert(decoded.count>100,id+' GLB too sparse');
  }
  assert(heights['feet.trail']<heights['feet.chemical'] && heights['feet.chemical']<heights['feet.rain'],
    'expected boot heights trail < chemical < rain: '+JSON.stringify(heights));
  assert(heights['hands.mechanic']<heights['hands.gauntlet'],
    'expected glove heights mechanic < gauntlet: '+JSON.stringify(heights));

  // Ankle rotation on detailed boots must rebuild cleanly with no skin leakage into feet.
  wearPiece(actor.state,'feet','chemical');
  actor.state.joints.Foot_L=[28,0,0];
  const posed=session.isolated(actor,{...actor.state,guide:true,tape:false,separateParts:true});
  for(const n of posed.model.nodes)for(const k of Object.keys(n.data)){
    if(k==='PM_Skin'||k==='PM_Lid')assert.equal(ownerOf(n,k),null);
  }
  assert(boundsOf(posed,({n,key})=>ownerOf(n,key)==='feet').size.every(v=>Number.isFinite(v) && v>30));
});

const mockSurface=(canvas)=>new Proxy({canvas,NO_ERROR:0,getError:()=>0,
    get drawingBufferWidth(){return canvas.width},get drawingBufferHeight(){return canvas.height}},
    {get:(o,k)=>k in o?o[k]:()=>1});
const editor=hash=>loadUI(process.env.STUDIO_HTML||'dist/FitStudio_V5.html',mockSurface,hash);

test('catalogue filters, displays metadata, applies workwear dyes and exports current boot color',async()=>{
  const {app,$,files}=editor();
  assert.equal($('swatches').children.length,9);
  app.state.kit.rubber='#334455';
  app.state.kit.gloveColor='#aa5522';
  app.state.kit.bootColor='#2255aa';
  const hoodSwatch=$('swatches').children.find(l=>l.textContent==='头套').children[0];
  hoodSwatch.onpointerdown();
  hoodSwatch.value='#445566';
  hoodSwatch.oninput();
  assert.equal(app.state.kit.rubber,'#445566');
  assert.equal(app.state.kit.gloveColor,'#aa5522');
  assert.equal(app.state.kit.bootColor,'#2255aa');

  $('gearRecords').open=true;
  app.gearFiles.render();
  assert.equal($('gearCount').textContent,'44 / 44');
  assert.equal($('gearMeta').hidden,false);
  assert.equal($('gearMeta').children.length,14);
  assert($('gearMeta').children.some(el=>el.textContent==='橡胶与透明镜片'));
  assert($('gearMeta').children.some(el=>el.textContent.includes('Eyes')));

  $('gearSlot').value='feet';
  $('gearSlot').onchange();
  assert.equal($('gearCount').textContent,'6 / 44');

  $('gearSearch').value='模压橡胶';
  $('gearSearch').oninput();
  assert.equal($('gearCount').textContent,'1 / 44');
  assert.equal($('gearRecord').value,'feet.chemical');

  const priorFeet=app.state.kit.feet;
  $('wearRecord').click();
  assert.equal(app.state.kit.feet,'chemical');
  assert.equal(app.state.kit.bootColor,'#e8a529');
  $('undo').click();
  assert.equal(app.state.kit.feet,priorFeet);
  $('redo').click();
  assert.equal(app.state.kit.feet,'chemical');

  app.state.kit.bootColor='#1b4f72';
  assert.equal(parameterValue(app.state,itemsById['feet.chemical'],'kit.rubber'),'#1b4f72');
  $('exportRecord').click();
  const file=files.get('feet.chemical.fitgear.json');
  assert.equal(JSON.parse(await file.text()).defaults['kit.rubber'],'#1b4f72');

  const priorRec=structuredClone(itemsById['feet.chemical']);
  applyDefaults(app.state,priorRec);
  assert.equal(app.state.kit.bootColor,'#e8a529');
  await $('recordFile').onchange({target:{files:[new File([file],'feet.chemical.fitgear.json')]}});
  assert.equal(app.state.kit.bootColor,'#1b4f72');

  $('gearSearch').value='不存在的装备xyz';
  $('gearSearch').oninput();
  assert.equal($('gearCount').textContent,'0 / 44');
  assert.equal($('wearRecord').disabled,true);
  assert.equal($('exportPiece').disabled,true);
  assert.equal($('exportRecord').disabled,true);
  assert.equal($('gearMeta').hidden,true);
});

test('open catalogue matches the exported mesh across cast, undo, empty search and reload',async()=>{
  const {app,$,files,click}=editor('#duo');
  click('tab','library');
  $('gearRecords').open=true;
  $('gearRecord').value='feet.rain';
  $('gearRecord').onchange();
  const size=()=>$('gearMeta').children[11].textContent;
  const initial=size(),first=app.doc.active,other=app.doc.actors.find(a=>a.id!==first).id;
  const saved=app.session.save(app.doc);
  app.cast.select(other);
  assert.notEqual(size(),initial);
  $('exportPiece').click();
  const mesh=assetOf(await files.get('feet.rain.glb').arrayBuffer(),'feet.rain.glb');
  assert.equal(size(),mesh.dims.map(Math.round).join(' × ')+' mm');
  const before=size();
  app.closet.lookBtns.chemical.click();
  $('undo').click();
  assert.equal(size(),before);
  app.saves.openProject(saved,false);
  assert.equal(size(),initial);
  $('gearSearch').value='no-such-gear';$('gearSearch').oninput();
  app.cast.select(other);
  assert.equal($('gearThumbnail').children.length,0);
  assert.equal($('gearMeta').hidden,true);
});

test('importing a hood preserves legacy rubber and overrides hazmat fabric only by explicit choice',()=>{
  const session=createSession(),doc=newProject(),s=doc.actors[0].state;
  const hood=structuredClone(itemsById['head.hood']);
  hood.defaults['kit.rubber']='#c12491';
  for(const look of ['ocean','chemical']){
    wearLook(s,look);
    const rubber=s.kit.rubber;
    assert.equal(parameterValue(s,hood,'kit.rubber'),look==='chemical'?s.suit:rubber);
    applyDefaults(s,hood);
    const restored=session.load(session.save(doc)).doc;
    const {mats}=session.layers(restored)[0].model;
    assert.deepEqual([mats.MaskHood.c,mats.Gauntlet.c,mats.FootRubber.c],['#c12491',rubber,rubber]);
    assert.equal(inventory(restored).find(r=>r.id===hood.id).uses[0].parameters['kit.rubber'],'#c12491');
  }
});

test('all stock attachments retain catalogue metadata and their actual anchor across reload',()=>{
  const {app}=editor();
  const records=items.filter(r=>r.slot==='extra');
  for(const rec of records)app.extras.installRecord(rec);
  app.state.extras[0].anchor='Belt';
  const restored=app.session.load(app.session.save(app.doc)).doc;
  const check=()=>{
    const rows=inventory(restored,true);
    for(const def of records){
      const row=rows.find(r=>r.id===def.id);
      assert.deepEqual([row.material,row.description],[def.material,def.description]);
    }
    assert.equal(rows.find(r=>r.id===records[0].id).anchor,'Belt');
  };
  check();
  for(const o of restored.actors[0].state.extras){delete o.material;delete o.description}
  check();
  restored.actors[0].state.extras[0].source='Independent';
  assert.equal(inventory(restored).find(r=>r.id===records[0].id).material,undefined);
});

test('rain trouser bands follow each leg at both heights with a thin surface offset',()=>{
  const session=createSession(),doc=newProject();
  addActor(doc,'M');
  for(const a of doc.actors)wearPiece(a.state,'lower','storm');
  function maxAt({v,i},y){
    let edge=-Infinity;
    for(let j=0;j<i.length;j++){
      const a=i[j]*3,b=i[j%3===2?j-2:j+1]*3;
      if((v[a+1]<y)!==(v[b+1]<y))
        edge=Math.max(edge,v[a]+(v[b]-v[a])*(y-v[a+1])/(v[b+1]-v[a+1]));
    }
    return edge;
  }
  for(const {model} of session.layers(doc,true)){
    for(const n of model.nodes.filter(n=>n.name.startsWith('Thigh_'))){
      for(const level of [.67,.73]){
        const h=-model.roots.fit.L*level;
        const gap=maxAt(n.data.TrouserBand,h)-maxAt(n.data.Pant,h);
        assert(gap>.1 && gap<3,'band clearance '+gap+' mm');
      }
    }
  }
});
