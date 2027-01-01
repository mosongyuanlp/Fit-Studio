import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inspectScene } from '../src/geometry/intersections.js';
import { xf, deg, rot } from '../src/core/math.js';
import { createSession } from '../src/project/session.js';
import { addObject, objectRange } from '../src/project/objects.js';
import { newProject } from '../src/project/document.js';
import { loadUI } from './harness.mjs';

const json=JSON.stringify;
function cube(size=100,origin=[0,0,0]){
  const [x,y,z]=origin,h=size/2,v=[],i=[];
  for(const dz of [-1,1])for(const dy of [-1,1])for(const dx of [-1,1])v.push(x+dx*h,y+dy*h,z+dz*h);
  const id=(dx,dy,dz)=>((dz+1)/2)*4+((dy+1)/2)*2+((dx+1)/2);
  const quad=(a,b,c,d)=>i.push(a,b,c,a,c,d);
  quad(id(-1,-1,-1),id(1,-1,-1),id(1,1,-1),id(-1,1,-1));
  quad(id(-1,-1,1),id(1,-1,1),id(1,1,1),id(-1,1,1));
  quad(id(-1,-1,-1),id(-1,1,-1),id(-1,1,1),id(-1,-1,1));
  quad(id(1,-1,-1),id(1,1,-1),id(1,1,1),id(1,-1,1));
  quad(id(-1,-1,-1),id(1,-1,-1),id(1,-1,1),id(-1,-1,1));
  quad(id(-1,1,-1),id(1,1,-1),id(1,1,1),id(-1,1,1));
  return {v:new Float32Array(v),i:new Uint16Array(i)};
}
function actorLayer(id,name,mesh,transform=xf()){
  return {actor:{id,name},transform,model:{nodes:[{name:'Body',t:xf(),data:{Body:mesh}}]}};
}
function objectLayer(id,name,mesh,{parent=null,transform=xf()}={}){
  return {object:{id,name,parent},transform,model:{nodes:[{name:'Body',t:xf(),data:{Body:mesh}}]}};
}

test('scene scan reports cross-layer surface crossings with world transforms, kinds and contact flags',()=>{
  const a=actorLayer('a','甲',cube());
  const near=actorLayer('b','乙',cube(100,[60,0,0]));
  const far=actorLayer('c','丙',cube(100,[400,0,0]));
  const ground={kind:'ground',ground:{},transform:xf(),model:{nodes:[{name:'Floor',t:xf(),data:{Floor:cube(4000)}}]}};
  const hits=inspectScene([a,near,far,ground]);
  assert(hits.length>=1);
  const [hit]=hits;
  assert(hits.every(h=>h.pair==='甲 × 乙'));
  assert.equal(hit.pair,'甲 × 乙');assert.equal(hit.parts,'Body × Body');
  assert.equal(hit.kind,'actors');assert.deepEqual(hit.names,['a','b']);assert.deepEqual(hit.kinds,['actor','actor']);
  assert(hit.point.every(Number.isFinite));assert(hit.cells>0);assert(hit.span>=0);assert.equal(hit.contact,false);
  assert.match(hit.label,hits.length>1?/^甲 × 乙 · 1\/2$/:/^甲 × 乙$/);
  // Layer placement and rotation move the geometry, not the mesh data.
  const moved=inspectScene([a,{...near,transform:xf([400,0,0])}]);
  assert.equal(moved.length,0);
  const turned=inspectScene([a,{...near,transform:xf([60,0,0],rot(0,37*deg,0))}]);
  assert(turned.length>=1);
  // Overlapping objects and props classify separately.
  const held=objectLayer('case','器材箱',cube(60,[60,0,0]),{parent:{actor:'a',anchor:'Hand_L'}});
  const heldHits=inspectScene([a,held]);
  assert(heldHits.length>=1);assert(heldHits.every(h=>h.kind==='held'));
  // A prop nested completely inside a solid body has no edge crossings; shift it out to cross.
  const other=inspectScene([near,{...held,transform:xf([30,0,0])}]);
  assert(other.length>=1);assert(other.every(h=>h.kind==='mixed'));
  const box=objectLayer('box','箱子',cube(80,[30,0,0]));
  const objects=inspectScene([held,box]);
  assert(objects.length>=1);assert(objects.every(h=>h.kind==='object'&&h.pair==='器材箱 × 箱子'));
  // Tiny overlaps are marked as shallow contact and can be filtered.
  const tinyA=actorLayer('a','甲',cube(6)),tinyB=actorLayer('b','乙',cube(6,[0,0,5]));
  const shallow=inspectScene([tinyA,tinyB]);
  assert.equal(shallow.length,1);assert.equal(shallow[0].contact,true);
  assert.deepEqual(inspectScene([tinyA,tinyB],{ignoreContact:true}),[]);
  assert.deepEqual(inspectScene([]),[]);
});

test('complete enclosure needs a closed shell, survives reversed order and is never grazing contact',()=>{
  const mesh=cube(100),outer=objectLayer('o1','台座',mesh,{transform:xf([120,80,0],rot(0,31*deg,0))});
  const inner=objectLayer('o2','小箱',cube(4),{transform:xf([120,80,0])});
  for(const layers of [[outer,inner],[inner,outer]]){
    const hits=inspectScene(layers,{ignoreContact:true});
    assert.equal(hits.length,1);
    const [hit]=hits;
    assert.equal(hit.enclosed,'o2');
    assert.equal(hit.containerName,'台座');
    assert.equal(hit.cells,0);
    assert.equal(hit.contact,false);
    assert.deepEqual(hit.point,[120,80,0]);
  }
  // Inside the outer AABB at a rotated corner, outside its actual faces.
  inner.transform=xf([182,80,62]);
  assert.deepEqual(inspectScene([outer,inner]),[]);
  inner.transform=xf([120,80,0]);
  mesh.i=mesh.i.slice(6);
  assert.deepEqual(inspectScene([outer,inner]),[],'an open shell cannot establish enclosure');
});

test('a compound bench leaves space underneath and a rotated solid really contains the small case',()=>{
  const s=createSession(),doc=newProject();
  const large=addObject(doc,'bench'),small=addObject(doc,'case');
  large.position=[1350,0,0];small.position=[1350,64,0];small.scale=25;
  const layers=s.layers(doc,true),scan=()=>inspectScene([...layers,...s.objects(doc,layers)]);
  assert.deepEqual(scan(),[]);
  large.kind='block';large.rotation[1]=30;small.rotation[1]=40;
  const [hit]=scan();
  assert.equal(hit.enclosed,small.id);
  assert.equal(hit.moves[0].id,small.id);
  small.visible=false;
  assert.deepEqual(scan(),[]);
});

test('horizontal clearance avoids third parties, respects coordinate limits and never moves a held prop',()=>{
  const prop=(id,x,z,size=100)=>{
    const position=[x,0,z],layer=objectLayer(id,id,cube(size),{transform:xf(position)});
    layer.object.position=position;
    return layer;
  };
  const a=prop('o1',0,0),b=prop('o2',10,0);
  const move=(layers,id='o2')=>inspectScene(layers).find(h=>h.names.includes('o1')&&h.names.includes('o2')).moves.find(m=>m.id===id);
  assert.deepEqual(move([a,b]),{id:'o2',name:'o2',axis:0,delta:92});
  const wall=prop('o3',155,0),before=json([a,b,wall]);
  const plan=move([a,b,wall]);
  assert.equal(plan.axis,2);
  assert.equal(Math.abs(plan.delta),102);
  assert.equal(move([a,b,{...wall,object:{...wall.object,visible:false}}]).axis,0);
  assert.equal(json([a,b,wall]),before);
  b.transform.p[plan.axis]+=plan.delta;
  assert.deepEqual(inspectScene([a,b,wall]),[]);
  const edgeA=prop('o1',objectRange-10,0),edgeB=prop('o2',objectRange,0);
  assert.equal(move([edgeA,edgeB]).axis,2);
  edgeB.object.parent={actor:'p1',anchor:'Hand_L'};
  assert.equal(move([edgeA,edgeB]),undefined);
  assert.equal(move([a,prop('o2',10,0),prop('o4',0,0,40000)]),undefined);
});

test('a representative sample on a voxel boundary keeps its own node pair',()=>{
  const tri=v=>({v,i:[0,1,2]});
  const a=actorLayer('a','甲',null);
  a.model.nodes=[-16,0,20].map((x,i)=>({
    name:['Elbow_L','Hand_L','Hand_R'][i],t:xf(),data:{Body:tri([x,5,-1,x,5,1,x,6,1])}
  }));
  const b=actorLayer('b','乙',tri([-60,-30,0,60,-30,0,0,60,0]));
  b.model.nodes[0].name='Spine';
  const [hit]=inspectScene([a,b]);
  assert.equal(hit.cells,3);
  // At x=0 both adjacent cell centres are equally close. Only Hand_L crosses here.
  assert.deepEqual(hit.point,[0,5,0]);
  assert.equal(hit.parts,'Hand_L × Spine');
  assert.deepEqual(hit.sides.map(s=>s.label),['左手','躯干']);
  assert.equal(hit.matches.length,3);
  assert.deepEqual(hit.matches[0],{point:hit.point,parts:hit.parts,sides:hit.sides});
  for(const match of hit.matches){
    const expected={'Elbow_L':-16,'Hand_L':0,'Hand_R':20};
    assert.equal(match.point[0],expected[match.sides[0].key.slice(6)]);
  }
});

test('one occupied voxel can carry several real part pairs without creating extra cells or false pairings',()=>{
  const tri=v=>({v,i:[0,1,2]});
  const a=actorLayer('a','甲',null),b=actorLayer('b','乙',null);
  const probe=(name,x)=>({name,t:xf(),data:{Body:tri([x,3,-1,x,3,1,x,4,1])}});
  const target=(name,x)=>({name,t:xf(),data:{Body:tri([x-3,0,0,x+3,0,0,x,8,0])}});
  a.model.nodes=[probe('Hand_L',4),probe('Elbow_L',13),probe('Hand_R',180)];
  b.model.nodes=[target('Spine',4),target('Head',13),target('Spine',180)];
  a.model.nodes[0].data.Trim=a.model.nodes[0].data.Body;
  const hits=inspectScene([a,b]);
  assert.equal(hits.length,2);
  const local=hits.find(h=>h.point[0]<18),other=hits.find(h=>h!==local);
  assert.equal(local.cells,1);
  assert.equal(local.span,0);
  assert.equal(local.contact,true);
  assert.deepEqual(local.matches.map(m=>[m.parts,m.point]),[
    ['Hand_L × Spine',[4,3,0]],['Elbow_L × Head',[13,3,0]]
  ]);
  assert.deepEqual(other.matches.map(m=>m.parts),['Hand_R × Spine']);
  assert.deepEqual(inspectScene([a,b],{ignoreContact:true}),[]);
  assert.deepEqual(inspectScene([b,a]).find(h=>h.point[0]<18).matches.map(m=>m.parts),
    ['Spine × Hand_L','Head × Elbow_L']);
});

test('scene parts resolve limb surfaces, equipment, local attachments and unknown nodes without parsing names',()=>{
  const a=actorLayer('a','甲 × 乙',cube());
  const b=actorLayer('b','甲 × 乙',cube(100,[60,0,0]));
  const left=a.model.nodes[0],right=b.model.nodes[0];
  const pair=()=>inspectScene([a,b])[0];
  assert.deepEqual(pair().sides.map(s=>s.label),['其他部位','其他部位']);
  left.name='Elbow_R';right.name='Knee_L';
  assert.deepEqual(pair().sides.map(s=>s.label),['右前臂','左小腿']);
  left.name='HairSide_L';right.name='SC_Hip_R';
  assert.deepEqual(pair().sides.map(s=>s.label),['左鬓发','右腰带']);
  left.name='LP_HOSE';right.name='PM_01_Skirt';right.up={name:'HEAD_PM',t:xf()};
  assert.deepEqual(pair().sides.map(s=>s.label),['供气管','面罩']);
  left.extra=true;left.up={name:'extra1',t:xf()};
  a.model.handles={extra1:{label:'手套 × <配件>.GLB'}};
  const hit=pair();
  assert.equal(hit.parts,'LP_HOSE × PM_01_Skirt');
  assert.deepEqual(hit.sides[0],{key:'extra:手套 × <配件>',label:'挂件 · 手套 × <配件>'});
  assert.equal(hit.pair,'甲 × 乙 (a) × 甲 × 乙 (b)');
});

test('bundled scenes expose real interpenetrations without touching the project',()=>{
  const load=name=>{
    const session=createSession();
    const doc=session.load(JSON.parse(readFileSync('examples/'+name+'.fit.json'))).doc;
    const layers=session.layers(doc,true);
    return {doc,stage:[...layers,...session.objects(doc,layers)]};
  };
  const staging=load('Staging'),before=json(staging.doc);
  const benchHits=inspectScene(staging.stage);
  assert(benchHits.some(h=>h.kind==='mixed' && h.pair.includes('整备长凳') && /Thigh/.test(h.parts)),'expected seated thighs crossing the bench');
  assert(benchHits.every(h=>h.kind==='mixed'));
  assert.deepEqual(benchHits.map(h=>h.sides[0].label).sort(),['右大腿','左大腿']);
  assert(benchHits.every(h=>h.sides[1].label==='长凳'&&h.sides[0].key==='actor:'+h.parts.split(' × ')[0]));
  assert.equal(json(staging.doc),before);
  const carry=load('Carry');
  const carryHits=inspectScene(carry.stage);
  assert.deepEqual(carryHits[0].sides.map(s=>s.label),['左手','设备箱']);
  assert(carryHits.some(h=>h.kind==='held' && h.pair.includes('转运箱') && h.parts.includes('Hand')),'expected the grip hand to overlap the held case');
  const two=load('Two_Characters');
  assert.deepEqual(inspectScene(two.stage),[]);
});

function fixture(hash=''){
  function context(canvas,kind){
    if(kind==='2d'){
      const ctx={drawImage(){},getImageData:(x,y,w,h)=>({data:new Uint8Array(w*h*4)})};
      return new Proxy(ctx,{get:(t,k)=>k in t?t[k]:()=>1});
    }
    const gl={canvas,NO_ERROR:0,getError:()=>0,
      get drawingBufferWidth(){return canvas.width},get drawingBufferHeight(){return canvas.height}};
    return new Proxy(gl,{get:(t,k)=>k in t?t[k]:()=>1});
  }
  return loadUI(process.env.STUDIO_HTML||'dist/FitStudio_V5.html',context,hash);
}

test('clearance selection is read-only until adopted, rechecks, undoes, redoes and survives reopening',()=>{
  const {app,$}=fixture('#clearance');
  const before=json(app.doc),camera=structuredClone(app.renderer.viewState);
  const [base,box]=app.doc.world.objects;
  assert.match($('sceneFitInside').textContent,/设备箱.*台座/);
  assert.match($('sceneFitPair').options[0].textContent,/完全包裹/);
  assert.equal($('sceneFitMove').options.length,2);
  assert.equal($('sceneFitMove').value,box.id);
  for(const item of [base,box]){
    $('sceneFitMove').value=item.id;$('sceneFitMove').onchange();
    assert($('sceneFitMoveNote').textContent.includes(item.name));
  }
  $('sceneFitLocate').click();
  assert.equal(json(app.doc),before);
  assert.equal(app.history.historyList.length,0);
  const ghost=app.sceneFit.ghostLayer();
  assert(ghost?.ghost);
  assert.equal(ghost.object.id,box.id);
  assert.equal(ghost.transform.p[2],box.position[2]+377);
  assert.equal(app.stageLayers.some(l=>l.ghost),false);
  $('sceneFitPreview').checked=false;$('sceneFitPreview').onchange();
  assert.equal(app.sceneFit.ghostLayer(),null);
  assert.equal(json(app.doc),before);
  $('sceneFitPreview').checked=true;$('sceneFitPreview').onchange();
  $('sceneFitMove').value=base.id;$('sceneFitMove').onchange();
  assert.equal(app.sceneFit.ghostLayer().object.id,base.id);
  $('sceneFitMove').value=box.id;$('sceneFitMove').onchange();
  $('sceneFitApply').click();
  assert.deepEqual(structuredClone(app.renderer.viewState),camera);
  assert.equal(app.history.historyList.length,1);
  assert.equal($('sceneFitResult').hidden,true);
  assert.equal($('sceneFitApply').disabled,true);
  assert.equal($('sceneFitMoveNote').textContent,'');
  const expected=JSON.parse(before);
  expected.world.objects[1].position[2]+=377;
  assert.equal(json(app.doc),json(expected));
  const s=createSession(),reopened=s.load(JSON.parse(json(app.session.save(app.doc)))).doc;
  const layers=s.layers(reopened,true);
  assert.deepEqual(inspectScene([...layers,...s.objects(reopened,layers)]),[]);
  assert.deepEqual(reopened.world.objects,expected.world.objects);
  $('undo').click();
  assert.equal(json(app.doc),before);
  $('sceneFitScan').click();
  assert(!$('sceneFitInside').hidden);
  $('redo').click();
  assert.equal(json(app.doc),json(expected));
  assert($('sceneFitMovePanel').hidden);
  assert.equal(app.sceneFit.ghostLayer(),null);
});

test('a stale clearance suggestion cannot apply after a position edit',()=>{
  const {app,$}=fixture('#clearance');
  const box=app.doc.world.objects[1];
  box.position[0]+=50;
  const edited=json(app.doc);
  $('sceneFitApply').click();
  assert.equal(json(app.doc),edited);
  assert.equal(app.history.historyList.length,0);
  assert($('sceneFitMovePanel').hidden);
});

test('the wrist example switches real intersections within one region and keeps filters, history and reload consistent',()=>{
  const {app,$}=fixture('#wrist');
  assert.equal(app.tab,'scene');
  assert($('sceneFitMovePanel').hidden);
  const saved=json(app.session.save(app.doc)),choose=(id,value)=>{$(id).value=value;$(id).onchange()};
  const labels=()=>$('sceneFitPart').options.map(o=>o.textContent);
  for(const label of ['全部部位 1','左前臂 1','左手 1','设备箱 1'])assert(labels().includes(label));
  assert.equal($('sceneFitPair').options.length,1);
  assert.equal($('sceneFitMatch').options.length,2);
  assert(!$('sceneFitMatchRow').hidden);
  assert.match($('sceneFitReport').textContent,/共 1 组、1 处互穿/);
  assert.match($('sceneFitNodes').textContent,/Hand_L × World_case/);
  const wrist=[...app.renderer.viewState.target];
  choose('sceneFitMatch','1');
  const arm=[...app.renderer.viewState.target];
  assert.notDeepEqual(arm,wrist);
  assert.match($('sceneFitNodes').textContent,/Elbow_L × World_case/);
  assert.match($('sceneFitPair').options[0].textContent,/左前臂 × 设备箱/);
  assert.match($('sceneFitOthers').textContent,/左手 × 设备箱/);
  assert.equal($('pins').children.filter(e=>e.dataset.crossing).length,1);
  assert(!$('pins').children.some(e=>e.dataset.siblingRegion));
  choose('sceneFitPart','actor:Elbow_L');
  assert($('sceneFitMatchRow').hidden);
  assert.equal($('sceneFitPair').options.length,1);
  assert.match($('sceneFitPair').options[0].textContent,/左前臂 × 设备箱/);
  $('sceneFitScan').click();
  choose('sceneFitPart','object:case');
  assert.equal($('sceneFitMatch').value,'1');
  $('sceneFitLocate').click();
  assert.deepEqual([...app.renderer.viewState.target],arm);
  choose('sceneFitPart','actor:Hand_L');
  $('sceneFitLocate').click();
  assert.deepEqual([...app.renderer.viewState.target],wrist);
  $('sceneFitBack').click();
  assert(app.renderer.viewState.span>480);
  assert.equal(saved,json(app.session.save(app.doc)));
  assert.equal(app.history.historyList.length,0);
  const session=createSession(),doc=session.load(JSON.parse(saved)).doc,layers=session.layers(doc,true);
  const [hit]=inspectScene([...layers,...session.objects(doc,layers)]);
  assert.deepEqual(hit.matches.map(m=>m.point),[wrist,arm]);
  $('objectSnap').click();
  assert($('sceneFitResult').hidden&&$('sceneFitMatchRow').hidden);
  assert.equal($('sceneFitMatch').options.length,0);
  $('sceneFitScan').click();
  assert(!labels().includes('左前臂 1'));
  $('undo').click();
  $('sceneFitScan').click();
  assert(labels().includes('左前臂 1'));
});

test('part filters follow the selected leg across scans, narrowing, expanding and restoring the view',()=>{
  const {app,$}=fixture('#staging');
  const before=json([app.doc,app.history.historyList]),camera=structuredClone(app.renderer.viewState);
  const choose=value=>{$('sceneFitPart').value=value;$('sceneFitPart').onchange()};
  const siblings=()=>$('pins').children.filter(e=>e.dataset.siblingRegion);
  $('sceneFitScan').click();
  const labels=$('sceneFitPart').options.map(o=>o.textContent);
  for(const label of ['全部部位 2','右大腿 1','左大腿 1','长凳 2'])assert(labels.includes(label));
  const targets=[];
  for(const [side,name] of [['R','右大腿'],['L','左大腿']]){
    choose('actor:Thigh_'+side);
    assert.equal($('sceneFitPair').options.length,1);
    const text=$('sceneFitPair').options[0].textContent;
    assert(text.includes(name+' × 长凳'));
    assert(!text.includes('Thigh_'));
    assert($('sceneFitNodes').textContent.includes('Thigh_'+side+' × World_bench'));
    assert.equal(siblings().length,0);
    $('sceneFitLocate').click();
    targets.push([...app.renderer.viewState.target]);
    $('sceneFitScan').click();
    assert.equal($('sceneFitPart').value,'actor:Thigh_'+side);
    const owners=$('sceneFitOwners').textContent;
    choose('object:bench');
    assert.equal($('sceneFitPair').options.length,2);
    assert.equal($('sceneFitOwners').textContent,owners);
    assert.equal(siblings().length,1);
  }
  assert.notDeepEqual(targets[0],targets[1]);
  $('sceneFitBack').click();
  assert.deepEqual(structuredClone(app.renderer.viewState),camera);
  assert.equal(json([app.doc,app.history.historyList]),before);
  $('actorName').onchange({target:{value:'改名 × 队友'}});
  assert($('sceneFitResult').hidden);
  assert.equal($('sceneFitPart').options.length,0);
  assert.equal($('sceneFitNodes').textContent,'');
  assert(!$('pins').children.some(e=>e.dataset.crossing));
});

test('a handoff and undo invalidate the previous hand, owner and category filters',()=>{
  const {app,$}=fixture('#carry');
  const before=json(app.doc);
  const select=(id,value)=>{$(id).value=value;$(id).onchange()};
  $('sceneFitScan').click();
  select('sceneFitPart','actor:Hand_L');
  assert.match($('sceneFitPair').options[0].textContent,/左手 × 设备箱.*救援员 × 转运箱/);
  $('objectSnap').click();
  assert($('sceneFitResult').hidden);
  $('sceneFitScan').click();
  assert.equal($('sceneFitPart').value,'all');
  assert.equal($('sceneFitPair').options.length,2);
  select('sceneFitPart','actor:Hand_L');
  select('sceneFitGroup','held');
  assert.equal($('sceneFitPart').value,'all');
  assert.match($('sceneFitPair').options[0].textContent,/右手 × 设备箱.*搭档 × 转运箱/);
  assert(!$('sceneFitPart').options.some(o=>o.value==='actor:Hand_L'));
  select('sceneFitGroup','mixed');
  assert.match($('sceneFitPair').options[0].textContent,/左手 × 设备箱.*救援员 × 转运箱/);
  assert.equal($('sceneFitMatch').options.length,2);
  assert.match($('sceneFitOthers').textContent,/左前臂 × 设备箱/);
  select('sceneFitPart','actor:Elbow_L');
  assert.match($('sceneFitNodes').textContent,/Elbow_L × World_case/);
  assert.equal($('sceneFitPair').options.length,1);
  assert.equal(app.history.historyList.length,1);
  $('undo').click();
  assert($('sceneFitResult').hidden);
  $('sceneFitScan').click();
  assert.equal($('sceneFitPair').options.length,1);
  assert.equal($('sceneFitGroup').value,'all');
  assert.equal(json(app.doc),before);
  assert.equal(app.history.historyList.length,0);
});

test('the part count includes matching endpoints only once and drops ignored contact',()=>{
  const {app,$}=fixture();
  app.layout.switchTab('scene');
  const a=objectLayer('o1','凳',cube(6)),b=objectLayer('o2','凳',cube(6,[0,0,5]));
  a.object.kind=b.object.kind='bench';
  app.stageLayers=[a,b];
  $('sceneFitScan').click();
  assert.equal($('sceneFitPart').options.length,2);
  assert.equal($('sceneFitPart').options[1].textContent,'长凳 1');
  $('sceneFitPart').value='object:bench';$('sceneFitPart').onchange();
  $('sceneFitIgnore').checked=true;$('sceneFitIgnore').onchange();
  assert($('sceneFitPart').disabled&&$('sceneFitLocate').disabled&&$('sceneFitDetail').hidden);
  assert.equal($('sceneFitPart').options.length,1);
  assert.equal($('sceneFitPair').options.length,0);
  assert.match($('sceneFitReport').textContent,/已跳过 1 处浅层贴合/);
  $('sceneFitIgnore').checked=false;$('sceneFitIgnore').onchange();
  assert.equal($('sceneFitPart').options[1].textContent,'长凳 1');
  assert(!$('sceneFitLocate').disabled);
});

test('the scene tab locates interpenetrations, filters categories and clears stale markers without history',()=>{
  const {app,$,click}=fixture();
  app.layout.switchTab('scene');
  click('create','bench');
  assert.equal(app.doc.world.objects.length,1);
  app.doc.world.objects[0].position=[0,0,0];
  app.camera.rebuild();
  const snap=()=>json([app.doc,app.history.historyList]);
  const before=snap();
  const marker=()=>$('pins').children.find(e=>e.dataset.crossing);
  const siblings=()=>$('pins').children.filter(e=>e.dataset.siblingRegion);
  $('sceneFitScan').click();
  assert.equal($('sceneFitResult').hidden,false);
  assert.match($('sceneFitReport').textContent,/共 \d+ 组、\d+ 处互穿/);
  assert.equal($('sceneFitScan').textContent,'重新检查');
  assert($('sceneFitPair').options.length>0);
  assert(marker());
  const first=marker().dataset.crossing;
  assert.match(first,/角色 1 × 长凳 1/);
  assert(siblings().length>=1,'expected sibling region markers for the same pair');
  assert.equal($('sceneFitLocate').disabled,false);
  // Locating centres the camera on the crossing and keeps the scene untouched.
  $('sceneFitLocate').click();
  const point=app.renderer.viewState.target;
  assert(app.renderer.viewState.span<=480);
  assert(Math.abs(parseFloat(marker().style.left)-$('cv').clientWidth/2)<.01);
  assert(Math.abs(parseFloat(marker().style.top)-$('cv').clientHeight/2)<.01);
  assert(point.every(Number.isFinite));
  // Stepping through hits moves the marker; stepping back returns.
  if($('sceneFitPair').options.length>1){
    $('sceneFitNext').click();
    assert.notEqual(marker().dataset.crossing,first);
    $('sceneFitPrev').click();
    assert.equal(marker().dataset.crossing,first);
  }
  // Category and contact filters.
  const total=$('sceneFitPair').options.length;
  $('sceneFitGroup').value='actors';$('sceneFitGroup').onchange();
  assert.equal($('sceneFitPair').options.length,0);
  assert($('sceneFitPair').disabled);
  assert.match($('sceneFitReport').textContent,/当前筛选下没有互穿/);
  $('sceneFitGroup').value='all';$('sceneFitGroup').onchange();
  assert.equal($('sceneFitPair').options.length,total);
  $('sceneFitIgnore').checked=true;$('sceneFitIgnore').onchange();
  assert.equal($('sceneFitPair').options.length,total);
  $('sceneFitIgnore').checked=false;$('sceneFitIgnore').onchange();
  assert.equal(snap(),before);
  // Moving the scene marks the previous result stale.
  app.doc.world.objects[0].position=[3000,0,3000];
  app.camera.rebuild();
  assert.equal($('sceneFitResult').hidden,true);
  assert.equal($('sceneFitScan').textContent,'检查互穿');
  assert.equal($('sceneFitReport').textContent,'场景或姿势已变，请重新检查。');
  assert(!marker());
  $('sceneFitScan').click();
  assert.equal($('sceneFitResult').hidden,true);
  assert.match($('sceneFitReport').textContent,/未发现表面互穿或完全包裹/);
  // A second actor pushed into the first is found as an actor-actor pair.
  app.doc.world.objects[0].position=[0,0,0];
  click('spawn','copy');
  app.doc.actors[1].position=[140,0,0];
  app.camera.rebuild();
  $('sceneFitScan').click();
  assert.equal($('sceneFitResult').hidden,false);
  $('sceneFitGroup').value='actors';$('sceneFitGroup').onchange();
  assert($('sceneFitPair').options.length>0);
  assert.match($('sceneFitPair').options[0].textContent,/角色 1 × 角色 1 副本/);
  $('sceneFitClear').click();
  assert.equal($('sceneFitResult').hidden,true);
  assert(!marker());
  assert.equal($('sceneFitReport').textContent,'检查人物、道具和物件之间的表面互穿与完全包裹。地面不参与检查。');
});

test('scene interpenetration locate preserves roll/focus/dof and duplicate object names stay separated',()=>{
  const {app,$,click}=fixture();
  app.layout.switchTab('scene');
  click('create','bench');
  const first=app.doc.world.objects[0];
  first.position=[0,0,0];
  const second=structuredClone(first);
  second.id='o99';second.position[0]+=45;
  app.doc.world.objects.push(second);
  app.camera.rebuild();
  app.renderer.viewState.roll=0.4;
  app.renderer.viewState.focus=123;
  app.renderer.viewState.dof=55;
  const before=structuredClone(app.renderer.viewState);

  $('sceneFitScan').click();
  $('sceneFitGroup').value='mixed';$('sceneFitGroup').onchange();
  assert.match($('sceneFitReport').textContent,/^共 2 组、/);
  const labels=[...$('sceneFitPair').options].map(o=>o.textContent);
  assert(labels.some(t=>t.includes('(o1)'))&&labels.some(t=>t.includes('(o99)')));
  const activeCount=labels.filter(t=>t.includes('(o1)')).length;
  const siblings=()=>$('pins').children.filter(e=>e.dataset.siblingRegion);
  assert.equal(siblings().length,Math.max(0,activeCount-1));

  // Locate preserves roll, focus and dof, and offers one-click return.
  $('sceneFitLocate').click();
  assert.equal(app.renderer.viewState.roll,0.4);
  assert.equal(app.renderer.viewState.focus,123);
  assert.equal(app.renderer.viewState.dof,55);
  assert(app.renderer.viewState.span<=480);
  assert.equal($('sceneFitBack').hidden,false);
  $('sceneFitBack').click();
  assert.equal($('sceneFitBack').hidden,true);
  assert.deepEqual(structuredClone(app.renderer.viewState),before);
});
