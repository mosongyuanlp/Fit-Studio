import test from 'node:test';
import assert from 'node:assert/strict';
import { createSession } from '../src/project/session.js';
import { newProject, addActor } from '../src/project/document.js';
import { wearPiece } from '../src/equipment/catalog.js';
import { itemsById } from '../src/equipment/registry.js';
import { inventory, ownerOf } from '../src/equipment/inventory.js';
import { sampleLayer, gearGLB } from '../src/equipment/preview.js';
import { boundsOf } from '../src/render/framing.js';
import { assetOf } from '../src/io/mesh-reader.js';
import { outfitIndex, recommend } from '../src/ai/outfits.js';
import { mv } from '../src/core/math.js';
import { loadUI } from './harness.mjs';

const rain=itemsById['feet.rain'];
const at=(v,i)=>Array.from(v.subarray(3*i,3*i+3));
function close(a,b){
  assert(a.every((x,i)=>Math.abs(x-b[i])<.001),a+' != '+b);
}

test('one rain slot accepts the old name, Hunter and the rain outfit, retaining each wearer’s dye across reload',()=>{
  const index=outfitIndex([]);
  for(const query of ['长筒雨靴','Hunter','Hunter 雨靴','Hunter Original Tall',rain.name]){
    const plan=recommend(index,'current',query);
    assert.deepEqual(plan.missing,[]);
    assert.equal(plan.kit.feet,'rain');
  }
  assert.equal(recommend(index,'rain').kit.feet,'rain');
  const doc=newProject(),session=createSession();
  Object.assign(doc.actors[0].state.kit,{feet:'rain',rubber:'#425176'});
  const other=addActor(doc,'M');
  wearPiece(other.state,'lower','storm');
  wearPiece(other.state,'feet','rain');
  other.state.kit.bootColor='#bd4514';
  const restored=session.load(session.save(doc)).doc;
  const entries=inventory(restored,true).filter(r=>r.slot==='feet');
  assert.equal(entries.length,1);
  assert.equal(entries[0].id,rain.id);
  const dyes=['#425176','#bd4514'];
  assert.deepEqual(entries[0].uses.map(u=>u.parameters['kit.rubber']),dyes);
  const layers=session.layers(restored,true);
  for(const [i,layer] of layers.entries()){
    const {mats,roots}=layer.model;
    assert.equal(mats.FootRubber.c,dyes[i]);
    for(const key of ['BootEdge','BootLining','BootSole','BootStrap','BootBuckle','BootBadge','BootWelt','BootInk']){
      const fixed=['BootBuckle','BootBadge','BootWelt','BootInk'].includes(key);
      assert.equal(mats[key].c===layers[1-i].model.mats[key].c,fixed,key);
    }
    for(const [side,sign] of [['L',1],['R',-1]]){
      const knee=roots.body['Knee_'+side],foot=roots.body['Foot_'+side];
      assert(knee.data.BootBuckle.v.every((x,j)=>j%3!==0||sign*x>0));
      assert(knee.data.BootBadge.v.every((z,j)=>j%3!==2||z>0));
      for(const n of [knee,foot])for(const key of Object.keys(n.data))
        if(n===foot||key.startsWith('Boot'))assert.equal(ownerOf(n,key),'feet');
    }
    const box=boundsOf(layer,({n,key})=>ownerOf(n,key)==='feet');
    assert(Math.abs(box.lo[1])<.001);
    assert(box.size[1]>360&&box.size[1]<460);
    const isolated=sampleLayer(session,layer.actor,rain);
    const bytes=gearGLB(isolated),mesh=assetOf(bytes.buffer,'feet.rain.glb');
    close(mesh.dims,box.size);
    assert(mesh.parts.some(p=>p.color===dyes[i]));
    assert(!mesh.parts.some(p=>p.color===dyes[1-i]));
    assert(isolated.model.nodes.every(n=>/^Item_(Foot|Knee)_[LR]$/.test(n.name)));
  }
});

test('posing the ankle keeps the boot cuff on the shin, the toe on the foot, and reuses the sole',()=>{
  const session=createSession(),doc=newProject(),s=doc.actors[0].state;
  wearPiece(s,'feet','rain');
  const body=()=>session.layers(doc)[0].model.roots.body;
  const {Foot_L:left,Foot_R:right,Knee_L:shin}=body();
  const neutral=left.data.FootRubber,sole=left.data.BootSole,other=right.data.FootRubber,buckle=shin.data.BootBuckle;
  s.kit.bootColor='#126abc';
  assert.equal(body().Foot_L.data.FootRubber,neutral);
  assert.equal(session.layers(doc)[0].model.mats.FootRubber.c,'#126abc');
  for(const x of [-32,28]){
    s.joints.Foot_L=[x,10,4];
    const posed=body(),foot=posed.Foot_L,d=foot.data.FootRubber;
    assert.notEqual(d,neutral);
    assert.equal(foot.data.BootSole,sole);
    assert.equal(posed.Foot_R.data.FootRubber,other);
    assert.equal(posed.Knee_L.data.BootBuckle,buckle);
    assert(d.v.every(Number.isFinite)&&d.n.every(Number.isFinite));
    let cuff=0,toe=0;
    for(let i=0;i<d.v.length/3;i++){
      const p=at(d.v,i),ref=at(neutral.v,i);
      if(d.rest[3*i+1]>55){
        close(mv(foot.t.r,p),at(d.rest,i));
        cuff++;
      }
      if(d.rest[3*i+2]>135){close(p,ref);toe++}
    }
    assert(cuff>10&&toe>10);
  }
  delete s.joints.Foot_L;
  assert.deepEqual(body().Foot_L.data.FootRubber.v,neutral.v);
});

test('rigged GLB carries both ankle and shin weights only on the flexible upper',()=>{
  const doc=newProject(),s=doc.actors[0].state;
  wearPiece(s,'feet','rain');
  s.stance='crouch';
  const glb=Buffer.from(createSession().exportGLB(doc,false,true));
  const end=20+glb.readUInt32LE(12),g=JSON.parse(glb.subarray(20,end));
  const node=g.nodes.find(n=>n.name==='Foot_L_Body');
  const bones=g.skins[node.skin].joints.map(i=>g.nodes[i].name);
  function values(id,Type){
    const a=g.accessors[id],b=g.bufferViews[a.bufferView];
    return new Type(glb.buffer,glb.byteOffset+end+8+b.byteOffset,a.count*4);
  }
  for(const name of ['FootRubber','BootSole']){
    const {attributes}=g.meshes[node.mesh].primitives.find(p=>g.materials[p.material].name===name);
    const w=values(attributes.WEIGHTS_0,Float32Array),j=values(attributes.JOINTS_0,Uint16Array);
    let blended=0;
    for(let i=0;i<w.length;i+=4){
      assert(Math.abs(w[i]+w[i+1]-1)<1e-6);
      assert.equal(bones[j[i]],'Foot_L');
      if(w[i+1]){
        assert.equal(bones[j[i+1]],'Knee_L');
        if(w[i])blended++;
      }
    }
    assert.equal(blended>0,name==='FootRubber');
  }
});

test('Hunter launch, close-up, preset and custom dyes, undo, project and old gear file round trip',async()=>{
  const {app,$,files}=loadUI(process.env.STUDIO_HTML||'dist/FitStudio_V5.html',undefined,'#hunter');
  assert.equal(app.state.kit.feet,'rain');
  assert.equal($('gearRecord').value,'feet.rain');
  assert.equal($('rainOptions').hidden,false);
  const palette=$('rainPalette').children,original=app.state.kit.bootColor,hood=app.state.kit.rubber;
  assert.equal(palette.length,5);
  const selected=()=>palette.filter(b=>b.attributes['aria-pressed']==='true');
  assert.equal(selected().length,1);
  const span=app.renderer.viewState.span;
  assert(span>380&&span<700);
  app.camera.frame('full');
  assert(app.renderer.viewState.span>span*2);
  $('rainCloseup').click();
  assert.equal(app.renderer.viewState.span,span);
  const red=palette.find(b=>b.title.endsWith('经典红'));
  red.click();
  const dye=app.state.kit.bootColor;
  assert.notEqual(dye,original);
  assert.equal(app.engine.mats.FootRubber.c,dye);
  assert.equal(selected()[0],red);
  $('undo').click();
  assert.equal(app.state.kit.bootColor,original);
  $('redo').click();
  assert.equal(app.state.kit.bootColor,dye);
  const custom=$('swatches').children.find(l=>l.textContent==='鞋靴').children[0];
  custom.onpointerdown();
  custom.value='#5368a3';
  custom.oninput();
  assert.equal(selected().length,0);
  const saved=app.session.save(app.doc);
  $('exportRecord').click();
  const record=JSON.parse(await files.get('feet.rain.fitgear.json').text());
  assert.equal(record.defaults['kit.rubber'],'#5368a3');
  const feet=app.closet.clothIds.feet;
  feet.value='chemical';feet.onchange();
  assert.equal($('rainOptions').hidden,true);
  Object.assign(record,{name:'长筒雨靴',version:'1.0.0',source:'Fit Studio V5'});
  record.model.roughness=.19;
  record.defaults['kit.rubber']='#623022';
  await $('recordFile').onchange({target:{files:[new File([JSON.stringify(record)],'feet.rain.fitgear.json')]}});
  assert.equal(app.state.kit.feet,'rain');
  assert.equal(app.engine.mats.FootRubber.c,'#623022');
  assert.equal(app.state.kit.rubber,hood);
  app.saves.openProject(saved,false);
  assert.equal(app.engine.mats.FootRubber.c,'#5368a3');
  assert.equal(custom.value,'#5368a3');
});
