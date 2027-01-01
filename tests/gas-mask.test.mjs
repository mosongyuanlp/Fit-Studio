import test from 'node:test';
import assert from 'node:assert/strict';
import { createSession } from '../src/project/session.js';
import { newProject, addActor } from '../src/project/document.js';
import { wearLook, wearPiece } from '../src/equipment/catalog.js';
import { itemsById, parameterValue } from '../src/equipment/registry.js';
import { validateItem } from '../src/equipment/standard.js';
import { inventory, ownerOf } from '../src/equipment/inventory.js';
import { gearGLB, sampleLayer } from '../src/equipment/preview.js';
import { assetOf } from '../src/io/mesh-reader.js';
import { at, world } from '../src/core/math.js';
import { loadUI } from './harness.mjs';

const masks=['mcu2p','millennium'];
const find=(model,name)=>model.nodes.find(n=>n.name===name);

test('gas mask colors are optional, per model and per actor, with valid defaults in old projects',()=>{
  const session=createSession(),doc=newProject(),s=doc.actors[0].state;
  wearLook(s,'chemical');
  const original=session.save(doc);
  assert.deepEqual(session.load(original).doc,doc);
  const proColor=s.color;
  for (const id of masks) {
    wearPiece(s,'mask',id);
    assert.equal(s.kit.mask,id);
    assert.equal(s.kit.air,'none');
    const rec=validateItem(itemsById['mask.'+id]);
    const key='kit.'+id+'Body';
    assert.equal(parameterValue(s,rec,key),rec.defaults[key]);
    assert.equal(parameterValue(s,rec,'kit.showCanister'),true);
    const invalid=structuredClone(rec);
    invalid.defaults[key]='#xzzzz0';
    assert.throws(()=>validateItem(invalid));
    s.kit[id+'Body']=id==='mcu2p'?'#a7672e':'#7766dd';
    s.kit[id+'Lens']='#5ccea3';
    s.kit[id+'Can']='#827b3e';
  }
  s.kit.showCanister=false;
  const other=addActor(doc,'copy').state;
  wearPiece(other,'mask','mcu2p');
  other.kit.mcu2pBody='#276b95';
  other.kit.showCanister=true;
  other.side=-1;
  const saved=session.save(doc);
  const reopened=createSession().load(saved).doc;
  assert.deepEqual(reopened,doc);
  const rows=inventory(reopened,true).filter(r=>r.slot==='mask');
  assert.equal(rows.length,2);
  const parameters=id=>rows.find(r=>r.id==='mask.'+id).uses[0].parameters;
  assert.equal(parameters('mcu2p')['kit.mcu2pBody'],'#276b95');
  assert.equal(parameters('millennium')['kit.millenniumBody'],'#7766dd');
  assert.equal(parameters('millennium')['kit.showCanister'],false);
  wearPiece(s,'mask','pro');
  assert.equal(s.color,proColor);
  saved.actors[0].state.kit.millenniumBody='url(unsafe)';
  saved.actors[0].state.kit.showCanister='false';
  const repaired=session.load(saved).doc.actors[0].state;
  assert.equal(repaired.kit.millenniumBody,undefined);
  assert.equal(repaired.kit.showCanister,undefined);
  assert.equal(repaired.kit.mcu2pBody,'#a7672e');
});

test('curved window, cup, voice panels, valve, six straps and the canister follow a posed head and export together',()=>{
  const ss=createSession(),doc=newProject(),actor=doc.actors[0],s=actor.state;
  const build=()=>ss.layers(doc)[0].model;
  const dimensions=[];
  for(const id of masks){
    wearPiece(s,'mask',id);
    const rec=itemsById['mask.'+id];
    s.joints.Neck=[15,-32,9];
    Object.assign(s,{fitX:107,fitY:98,fitZ:105,glass:37,showStrap:true});
    Object.assign(s.kit,{showCanister:true,[id+'Body']:'#339922',[id+'Lens']:'#aabbcc',[id+'Can']:'#4b59ab'});
    for(const side of [1,-1]){
      s.side=side;
      const model=build(),can=find(model,'Gas_Canister');
      assert.equal(can.up.name,side===1?'Gas_Port_L':'Gas_Port_R');
      assert.equal(model.nodes.filter(n=>n.name.startsWith('Strap_')).length,6);
      assert.equal(model.mats.GasFace.c,'#339922');
      assert.equal(model.mats.Visor.c,'#aabbcc');
      assert.equal(model.mats.Visor.alpha,.37);
      assert.equal(model.mats.GasCan.c,'#4b59ab');
      assert.equal(find(model,'Gas_Visor').data.Visor.v.every(Number.isFinite),true);
      const [parent,p]=model.anchors.mount('Socket');
      const target=at(world(parent),p);
      assert(world(can).p.every((x,i)=>Math.abs(x-target[i])<1e-5));
      for(const key of ['Gas_Visor','Gas_Cup','Gas_Voice','Gas_Exhale','Gas_Drink','Gas_Canister','Rear']){
        const node=find(model,key);
        assert(Object.keys(node.data).length>0);
        for(const [name,mesh] of Object.entries(node.data)){
          assert.equal(ownerOf(node,name),'mask');
          assert(mesh.n.every(Number.isFinite)&&mesh.v.every(Number.isFinite));
        }
      }
    }
    const before=ss.save(doc);
    const model=build(),skull=model.roots.skull.data,visor=find(model,'Gas_Visor').data;
    const canData=find(model,'Gas_Canister').data;
    s.kit[id+'Lens']='#ffcc88';
    const dyed=build();
    assert.equal(dyed.mats.Visor.c,'#ffcc88');
    assert(dyed.roots.skull.data===skull && find(dyed,'Gas_Visor').data===visor);
    assert(find(dyed,'Gas_Canister').data===canData);
    s.kit[id+'Lens']='#aabbcc';
    const layer=sampleLayer(ss,actor,rec), bytes=gearGLB(layer);
    const mesh=assetOf(bytes.buffer,id+'.glb');
    dimensions.push(mesh.dims);
    assert(mesh.dims.every(n=>n>200&&n<450));
    assert(mesh.parts.some(p=>p.alpha===.37&&p.color==='#aabbcc'));
    assert(mesh.parts.some(p=>p.color==='#339922'));
    assert(mesh.parts.some(p=>p.color==='#4b59ab'));
    assert(layer.model.nodes.every(n=>!n.data.PM_Skin));
    const rig=ss.exportGLB(doc,false,true,'gear');
    const json=JSON.parse(new TextDecoder().decode(rig.slice(20,20+new DataView(rig.buffer).getUint32(12,true))));
    assert.equal(json.nodes.filter(n=>n.name.startsWith('CTRL_Gas_')).length,6);
    assert(json.nodes.some(n=>n.name==='Gas_Canister'));
    assert.deepEqual(ss.save(doc),before);
    s.showStrap=false;
    s.kit.showCanister=false;
    const bare=build();
    assert(!find(bare,'Gas_Canister')&&!bare.handles.Gas_Canister);
    assert(!bare.nodes.some(n=>n.name.startsWith('Strap_')||n.name==='Rear'));
    assert(find(bare,'Gas_Port_R')&&find(bare,'Gas_Port_L'));
  }
  assert.notDeepEqual(dimensions[0],dimensions[1]);
  s.showStrap=true;
  s.kit.head='none';
  s.hair.style='long';
  const jaw=()=>build().handles.Gas_Jaw_L.base;
  const long=jaw();
  s.hair.style='bob';
  assert(jaw()[2]<long[2]);
  s.kit.head='hood';
  assert(jaw()[0]<long[0]);
});

test('library, independent swatches, side change, reset and editable equipment package round-trip',async()=>{
  const surface=canvas=>new Proxy({canvas,NO_ERROR:0,getError:()=>0,
    get drawingBufferWidth(){return canvas.width},get drawingBufferHeight(){return canvas.height}},
    {get:(o,k)=>k in o?o[k]:()=>1});
  const {app,$,click,files}=loadUI(process.env.STUDIO_HTML||'dist/FitStudio_V5.html',surface,'#mcu2p');
  assert.equal(app.state.kit.mask,'mcu2p');
  assert(!$('gasDyes').hidden&&!$('side').hidden&&$('quickPromask').hidden);
  const dye=(id,color)=>{
    const el=$(id);
    el.onpointerdown();
    el.value=color;
    el.oninput();
  };
  dye('color','#078851');
  dye('gasLens','#996622');
  dye('gasCan','#5c5a9f');
  $('undo').click();
  assert.equal(app.state.kit.mcu2pCan,undefined);
  assert.equal(app.state.kit.mcu2pLens,'#996622');
  $('redo').click();
  assert.equal($('gasCan').value,'#5c5a9f');
  $('connectionViews').children.find(b=>b.textContent==='侧置滤罐').click();
  assert.equal(app.selected,'Gas_Canister');
  app.state.offsets.Gas_Canister=[1,0,23];
  click('side','-1');
  assert.equal(app.state.offsets.Gas_Canister,undefined);
  assert.equal(find(app.engine,'Gas_Canister').up.name,'Gas_Port_R');
  $('gasShow').checked=false;
  $('gasShow').onchange();
  assert(!find(app.engine,'Gas_Canister'));
  $('gasReset').click();
  assert.equal($('color').value,itemsById['mask.mcu2p'].defaults['kit.mcu2pBody']);
  assert.equal($('gasShow').checked,false);
  $('undo').click();
  click('tab','library');
  assert(!$('gasHint').hidden);
  const swatch=$('swatches').children.find(l=>l.textContent==='面罩').children[0];
  assert.equal(swatch.value,'#078851');
  swatch.onpointerdown();swatch.value='#0f1257';swatch.oninput();
  assert.equal(app.state.kit.mcu2pBody,'#0f1257');
  $('gearSearch').value='MCU-2/P';$('gearSearch').oninput();
  assert.equal($('gearRecord').value,'mask.mcu2p');
  $('exportRecord').click();
  const name='mask.mcu2p.fitgear.json', file=files.get(name);
  const exported=JSON.parse(await file.text());
  validateItem(exported);
  assert.equal(exported.defaults['kit.mcu2pCan'],'#5c5a9f');
  assert.equal(exported.defaults['kit.showCanister'],false);
  $('gearSearch').value='MSA millennium';$('gearSearch').oninput();
  assert.equal($('gearRecord').value,'mask.millennium');
  $('wearRecord').click();
  $('tuneGas').click();
  assert.equal($('color').value,itemsById['mask.millennium'].defaults['kit.millenniumBody']);
  dye('color','#294357');
  $('gasReset').click();
  await $('recordFile').onchange({target:{files:[new File([file],name)]}});
  assert.equal(app.state.kit.mask,'mcu2p');
  assert.equal(app.state.kit.mcu2pBody,'#0f1257');
  assert.equal(app.state.kit.mcu2pLens,'#996622');
  assert.equal(app.state.side,-1);
  assert(!find(app.engine,'Gas_Canister'));
  app.closet.lookBtns.rescue.click();
  assert($('gasDyes').hidden&&!$('quickPromask').hidden);
});

