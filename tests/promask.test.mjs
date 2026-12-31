import test from 'node:test';
import assert from 'node:assert/strict';
import { at, world } from '../src/core/math.js';
import { createSession } from '../src/project/session.js';
import { newProject } from '../src/project/document.js';
import { wearLook, wearPiece } from '../src/equipment/catalog.js';
import { ownerOf } from '../src/equipment/inventory.js';
import { loadUI } from './harness.mjs';

const gaps={grille:36,valve:27,port:46,lid:32};
const find=(m,name)=>{const n=m.nodes.find(n=>n.name===name);assert(n,name);return n};
const near=(a,b)=>assert(a.every((v,i)=>Math.abs(v-b[i])<1e-6),a+' vs '+b);

test('Promask separation is optional, validated and independent of fit and chin corrections',()=>{
  const session=createSession(),doc=newProject(),s=doc.actors[0].state;
  wearLook(s,'rescue');
  s.lower.gridUp=2;
  const load=()=>session.load(session.save(doc)).doc.actors[0].state;
  assert.deepEqual(load(),s);
  s.separation={...gaps};
  assert.deepEqual(load(),s);
  s.separation={grille:'9',valve:-9,lid:1000,port:Infinity,other:22};
  assert.deepEqual(load().separation,{lid:60});
  s.separation={...gaps};
  wearPiece(s,'air','filter');
  assert.equal(s.separation?.lid,undefined);
  wearPiece(s,'mask','twin');
  assert.equal(s.separation,undefined);
  assert.equal(s.lower.gridUp,2);
});

test('grille, valve and regulator cover slide along their own axes, even on cached parts',()=>{
  const session=createSession(),doc=newProject(),s=doc.actors[0].state;
  wearLook(s,'rescue');
  Object.assign(s,{fitX:119,fitZ:88,fitY:105});
  Object.assign(s.lower,{ventSize:105,ventPitch:7,gridWidth:109});
  s.joints.Neck=[13,-24,17];
  const model=()=>session.layers(doc)[0].model;
  const pairs=[['PM_05_Grille','grille'],['PM_06_Cover','valve'],['LDV_Cover','lid']];
  const closed=model(),base=pairs.map(([name])=>world(find(closed,name)));
  const seat=world(find(closed,'PM_06_Exhale'));
  s.separation={grille:gaps.grille,valve:gaps.valve,lid:gaps.lid};
  const open=model();
  pairs.forEach(([name,key],i)=>{
    const n=find(open,name);
    near(world(n).p,at(base[i],[0,0,gaps[key]]));
    for(const mat of Object.keys(n.data))assert.equal(ownerOf(n,mat),key==='lid'?'air':'mask');
  });
  near(world(find(open,'PM_06_Exhale')).p,seat.p);
  delete s.separation;
  pairs.forEach(([name],i)=>near(world(find(model(),name)).p,base[i].p));
});

test('both port sides carry the accessory, socket mount and hose endpoint while preserving grip',()=>{
  const doc=newProject(),s=doc.actors[0].state,session=createSession();
  wearLook(s,'rescue');
  const model=()=>session.layers(doc)[0].model;
  for(const side of [1,-1]){
    delete s.separation;
    s.side=side;s.grip=false;
    const start=world(find(model(),'SOCKET'));
    s.separation={...gaps};
    const m=model(),socket=world(find(m,'SOCKET')),ld=world(m.roots.ldv);
    near(socket.p,at(start,[0,0,gaps.port]));
    near(ld.p,socket.p);
    const [parent,p]=m.anchors.mount('Socket');
    assert.equal(parent,m.roots.mask);
    near(at(world(parent),p),socket.p);
    near(find(m,'LP_HOSE').meta.knots.at(-1),at(ld,[0,-57,24]));
    s.grip=true;
    const held=world(model().roots.ldv);
    s.separation.port=8;
    near(world(model().roots.ldv).p,held.p);
  }
  wearPiece(s,'air','filter');
  const m=model();
  near(world(find(m,'FILTER')).p,world(find(m,'SOCKET')).p);
});

test('offline inspection demo supports undo, closing, project reload and GLB hierarchy',()=>{
  const {app,$,click}=loadUI(process.env.STUDIO_HTML||'dist/FitStudio_V5.html',undefined,'#promask');
  assert.equal(app.tab,'gear');
  assert(app.state.separation.port>0);
  for(const view of ['visor','web','socket','valve']){
    click('detail',view);
    assert(app.renderer.viewState.span>25);
    assert(app.renderer.viewState.target.every(Number.isFinite));
  }
  $('studyFrame').click();
  const portInput=$('partDistances').children[2].children[1];
  portInput.onpointerdown();portInput.value=83;portInput.oninput();
  assert.equal(app.state.separation.port,83);
  const initial=JSON.stringify(app.state.separation);
  $('joinParts').click();
  assert.equal(app.state.separation,undefined);
  $('undo').click();
  assert.equal(JSON.stringify(app.state.separation),initial);
  const saved=app.session.save(app.doc);
  app.saves.openProject(saved,false);
  assert.equal(JSON.stringify(app.state.separation),initial);
  assert.equal(app.state.showHose,false);
  click('tab','gear');
  $('showHose').checked=true;$('showHose').onchange();
  for(const rig of [false,true]){
    const data=app.session.exportGLB(app.doc,false,rig,'gear');
    const n=new DataView(data.buffer).getUint32(12,true);
    const json=JSON.parse(new TextDecoder().decode(data.subarray(20,20+n)));
    for(const id of ['PM_05_Grille','PM_06_Cover','PM_Port_Insert','LDV_Cover','LP_HOSE']){
      assert(json.nodes.some(node=>node.name===id),id);
    }
  }
  click('tab','gear');click('mode','bare');
  assert.equal($('partDistances').children.length,3);
  click('mode','none');
  assert.equal($('partStudy').hidden,true);
});

test('dual filter adjustments stay on one side and survive reopening the project',()=>{
  const session=createSession(),doc=newProject(),s=doc.actors[0].state;
  wearPiece(s,'mask','dual');
  const model=()=>session.layers(doc)[0].model;
  const left=world(find(model(),'Cartridge_L')),right=world(find(model(),'Cartridge_R'));
  s.offsets.Cartridge_L=[28,-15,9];s.angles.Cartridge_L=[17,23,24];
  const moved=world(find(model(),'Cartridge_L'));
  assert.notDeepEqual(moved,left);
  assert.deepEqual(world(find(model(),'Cartridge_R')),right);
  const restored=session.load(session.save(doc)).doc;
  const filter=find(session.layers(restored)[0].model,'Cartridge_L');
  assert.deepEqual(world(filter),moved);
  assert.equal(ownerOf(filter,'EQ'),'mask');
});

test('dive hose controls flex only their own route, preserve fixtures and respect visibility',()=>{
  const session=createSession(),doc=newProject(),s=doc.actors[0].state;
  wearLook(s,'dive');
  const model=()=>session.layers(doc)[0].model;
  const original=model(),spare=find(original,'Flex_Spare').line.pts;
  const other=find(original,'Flex_Console').line.pts;
  s.offsets.SpareRouteB=[22,9,-34];
  const changed=model();
  assert.notDeepEqual(find(changed,'Flex_Spare').line.pts[3],spare[3]);
  assert.deepEqual(find(changed,'Flex_Console').line.pts,other);
  s.angles.Octopus=[43,-17,9];s.offsets.FirstStage=[4,15,28];
  const moved=model(),line=find(moved,'Flex_Spare').line;
  near(line.pts[0],at(world(find(moved,'FirstStage')),[56.86,28.8,3]));
  near(line.pts.at(-1),at(world(find(moved,'Octopus')),[-99.31,4.3,-10.2]));
  for(const k of ['Primary','Spare','Console']){
    const d=find(moved,'Flex_'+k).data.Metal;
    assert.equal(d.w.length,d.v.length/3);
    assert.deepEqual(d.w[0],[0]);assert.deepEqual(d.w.at(-1),[1]);
  }
  assert(session.exportGLB(doc,false,true).length>1000);
  s.showHose=false;
  const hidden=model();
  assert(!hidden.nodes.some(n=>n.name.startsWith('Flex_')));
  assert(!hidden.handles.SpareRouteA);
  assert(hidden.handles.Octopus && hidden.handles.Console);
  wearLook(s,'ocean');
  const withBands=find(model(),'Ocean_Full').data.Carbon.v.length;
  s.showStrap=false;
  assert(find(model(),'Ocean_Full').data.Carbon.v.length<withBands);
  assert(!model().nodes.some(n=>n.name.startsWith('DiverWeb')));
});

test('equipment close-ups follow the active outfit and pick the corresponding movable part',()=>{
  const {app,$,click}=loadUI(process.env.STUDIO_HTML||'dist/FitStudio_V5.html');
  app.closet.lookBtns.dive.click();click('tab','gear');
  const options=()=>$('connectionViews').children;
  assert.equal(options().length,5);
  for(const label of ['潜水面镜','主二级头','一级头','备用二级头','仪表']){
    options().find(b=>b.textContent===label).click();
    assert(app.renderer.viewState.span>10 && app.renderer.viewState.target.every(Number.isFinite));
  }
  assert.equal(app.selected,'Console');
  wearLook(app.state,'daily');wearPiece(app.state,'mask','dual');app.camera.rebuild();
  assert.equal(options().length,2);
  options()[1].click();
  assert.equal(app.selected,'Cartridge_R');
  assert.equal(app.focus,'head');
});
