import test from 'node:test';
import assert from 'node:assert/strict';
import { preset, jointNames, effectivePose, mirrorJoints, mirrorPose } from '../src/actors/poses.js';
import { loadUI } from './harness.mjs';
import { createSession } from '../src/project/session.js';
import { newProject } from '../src/project/document.js';
import { world } from '../src/core/math.js';

const json=JSON.stringify;
const names=Object.keys(jointNames);
const flip=v=>v===0?0:-v;

test('mirror swaps left and right joints and flips yaw and roll for the effective pose',()=>{
  // Symmetric presets are unchanged by the mirror.
  for(const id of ['tpose','stand','check']){
    const p=preset(id,1);
    assert.deepEqual(mirrorJoints(p),p,id);
    assert.deepEqual(mirrorPose(id,1,{}),p,id);
  }
  // Asymmetric presets flip sides: every joint takes its opposite number with y and z negated.
  const walk=preset('walk',1),mir=mirrorPose('walk',1,{});
  assert.equal(Object.keys(mir).length,names.length);
  for(const [l,r] of [['Arm_L','Arm_R'],['Elbow_L','Elbow_R'],['Thigh_L','Thigh_R'],['Knee_L','Knee_R'],['Foot_L','Foot_R'],['Hand_L','Hand_R']]){
    assert.deepEqual(mir[l],[walk[r][0],flip(walk[r][1]),flip(walk[r][2])],l);
    assert.deepEqual(mir[r],[walk[l][0],flip(walk[l][1]),flip(walk[l][2])],r);
  }
  for(const centre of ['Pelvis','Spine','Neck'])assert.deepEqual(mir[centre],[walk[centre][0],flip(walk[centre][1]),flip(walk[centre][2])]);
  assert.notDeepEqual(mir,walk);
  assert.deepEqual(mirrorJoints(mir),walk);
  // The hand-side preset mirrors into the opposite side preset.
  assert.deepEqual(mirrorPose('carry',1,{}),preset('carry',-1));
  assert.deepEqual(mirrorPose('carry',-1,{}),preset('carry',1));
  // Custom overrides replace the preset before mirroring.
  const custom=mirrorPose('stand',1,{Arm_L:[10,20,30]});
  assert.deepEqual(custom.Arm_R,[10,-20,-30]);
  assert.deepEqual(custom.Arm_L,[5,0,12]);
  assert.deepEqual(mirrorJoints({}),Object.fromEntries(names.map(n=>[n,[0,0,0]])));
});

test('mirrored walk pose reflects every limb across the sagittal plane on the real skeleton',()=>{
  const session=createSession(),doc=newProject(),s=doc.actors[0].state;
  s.stance='walk';
  const joints=()=>{
    const body=session.layers(doc,true)[0].model.roots.body,out={};
    for(const id of ['Hand_L','Hand_R','Elbow_L','Elbow_R','Foot_L','Foot_R','Knee_L','Knee_R','Neck'])out[id]=world(body[id]).p;
    return out;
  };
  const before=joints();
  s.joints=mirrorPose(s.stance,s.side,s.joints);s.side=-s.side;
  const after=joints();
  const reflect=(p,i)=>i===0?-p[0]:p[i];
  for(const [l,r] of [['Hand_L','Hand_R'],['Elbow_L','Elbow_R'],['Foot_L','Foot_R'],['Knee_L','Knee_R']])
    for(let i=0;i<3;i++)assert(Math.abs(after[l][i]-reflect(before[r],i))<.1,l+' axis '+i);
  for(let i=0;i<3;i++)assert(Math.abs(after.Neck[i]-reflect(before.Neck,i))<.1,'Neck axis '+i);
  // Every limb actually moved: the pose is not symmetric to begin with.
  assert(Math.hypot(...after.Hand_L.map((v,i)=>v-before.Hand_L[i]))>50);
});

function fixture(){
  function context(canvas,kind){
    if(kind==='2d'){
      const ctx={drawImage(){},getImageData:(x,y,w,h)=>({data:new Uint8Array(w*h*4)})};
      return new Proxy(ctx,{get:(t,k)=>k in t?t[k]:()=>1});
    }
    const gl={canvas,NO_ERROR:0,getError:()=>0,
      get drawingBufferWidth(){return canvas.width},get drawingBufferHeight(){return canvas.height}};
    return new Proxy(gl,{get:(t,k)=>k in t?t[k]:()=>1});
  }
  return loadUI(process.env.STUDIO_HTML||'dist/FitStudio_V5.html',context,'');
}

test('pose mirror and copy keep non-held port side intact, reset LDV only when gripping and preserve one undo step',()=>{
  const {app,$,click}=fixture();
  const portOf=model=>{
    const f=model.nodes.find(n=>n.name==='FILTER');
    for(let n=f;n;n=n.up)if(/^Port_[LR]$/.test(n.name))return n.name;
    return null;
  };
  click('tab','gear');click('mode','filter');click('side','1');
  click('tab','pose');
  assert.equal($('poseCopy').disabled,true,'single actor disables copying to others');
  click('pose','walk');
  assert.equal(app.state.stance,'walk');assert.equal(json(app.state.joints),'{}');
  assert.equal(portOf(app.engine),'Port_L');
  const before=json(app.doc),records=app.history.historyList.length;
  $('poseMirror').click();
  const mirrored=mirrorPose('walk',1,{});
  assert.equal(json(app.state.joints),json(mirrored));
  assert.equal(app.state.side,1,'mirroring without grip must keep respirator port side');
  assert.equal(portOf(app.engine),'Port_L');
  assert.equal($('notice').textContent,'已镜像当前人物的姿势，可一步撤销');
  assert.equal(app.history.historyList.length,records+1);
  // Mirroring twice returns to the original effective pose.
  $('poseMirror').click();
  assert.equal(app.state.side,1);
  assert.equal(json(app.state.joints),json(preset('walk',1)));
  $('undo').click();$('undo').click();
  assert.equal(app.state.stance,'walk');assert.equal(json(app.state.joints),'{}');
  assert.equal(json(app.doc),before);
  assert.equal(app.history.historyList.length,records);
  // Copying to a single actor only shows a hint.
  $('poseCopy').click();
  assert.match($('notice').textContent,/当前只有一名人物/);
  assert.equal(app.history.historyList.length,records);
  // With a second actor on the opposite port side, pose copy leaves target side untouched.
  click('spawn','copy');
  assert.equal(app.doc.actors.length,2);
  assert.equal($('poseCopy').disabled,false);
  app.doc.actors[1].state.side=-1;
  click('pose','carry');
  app.state.grip=false;
  app.state.joints.Arm_L=[12,34,56];
  const active=app.doc.active,other=app.doc.actors.find(a=>a.id!==active);
  const otherBefore=json(other.state);
  const steps=app.history.historyList.length;
  $('poseCopy').click();
  assert.equal(other.state.stance,'carry');
  assert.equal(other.state.side,1,'copying pose must keep target respirator port side');
  assert.equal(json(other.state.joints),json(effectivePose('carry',-1,{Arm_L:[12,34,56]})));
  assert.notEqual(json(other.state),otherBefore);
  assert.equal($('notice').textContent,'已把当前姿势复制给另外 1 人，可一步撤销');
  assert.equal(app.history.historyList.length,steps+1);
  assert.equal(other.state.joints.Arm_L!==app.state.joints.Arm_L,true,'joints must be copied, not shared');
  $('undo').click();
  const restored=app.doc.actors.find(a=>a.id!==active);
  assert.equal(json(restored.state),otherBefore);
  // With grip enabled, mirroring flips the hand side, clears LDV offset & angle and warns.
  click('pose','carry');
  app.state.offsets.LDV=[13,17,-10];app.state.angles.LDV=[8,3,7];
  const sideBefore=app.state.side;
  $('poseMirror').click();
  assert.equal(app.state.side,-sideBefore);
  assert.equal(app.state.offsets.LDV,undefined);
  assert.equal(app.state.angles.LDV,undefined);
  assert.match($('notice').textContent,/已重置调节器的手调位移与角度/);
  $('undo').click();
  assert.equal(app.state.side,sideBefore);
  assert.deepEqual(Array.from(app.state.offsets.LDV),[13,17,-10]);
  assert.deepEqual(Array.from(app.state.angles.LDV),[8,3,7]);
  // The saved project still uses the same fit5 fields only.
  const saved=app.session.save(app.doc);
  assert.equal(saved.format,'fit5');
  assert(!json(saved).includes('mirrored'));
});

test('personal pose preset library saves, searches, applies, mirrors, updates, exports and rejects bad entries',()=>{
  const {app,$,click,downloads,files}=fixture();
  click('tab','gear');click('mode','filter');click('side','1');
  click('tab','pose');click('pose','walk');
  app.state.joints.Arm_L=[40,15,-12];
  $('posePresetName').value='巡检迈步';
  $('savePosePreset').click();
  assert.equal(app.shelf.poseEntries().length,1);
  assert.equal($('poseOwned').children.length,1);
  assert.match($('poseShelfStatus').textContent,/^1 组/);
  assert.equal($('posePresetName').value,'');

  // Search filters cards.
  $('qPose').value='不存在';$('qPose').oninput();
  assert.match($('poseOwned').children[0].textContent,/没有匹配的姿势预设/);
  $('qPose').value='巡检';$('qPose').oninput();
  assert.equal($('poseOwned').children.length,1);

  // Switch stance and apply saved preset; equipment and side stay untouched.
  click('pose','stand');
  const kitBefore=json(app.state.kit),sideBefore=app.state.side,h0=app.history.historyList.length;
  const actions=$('poseOwned').children[0].children[1];
  actions.children[0].click(); // 套用
  assert.equal(app.state.stance,'walk');
  assert.equal(json(app.state.joints.Arm_L),json([40,15,-12]));
  assert.equal(json(app.state.kit),kitBefore);
  assert.equal(app.state.side,sideBefore);
  assert.equal(app.history.historyList.length,h0+1);

  // Mirror-apply swaps arms without touching side.
  actions.children[1].click(); // 镜像套用
  assert.equal(json(app.state.joints.Arm_R),json([40,-15,12]));
  assert.equal(app.state.side,sideBefore);
  $('undo').click();$('undo').click();
  assert.equal(app.state.stance,'stand');

  // Update, rename, export, reject malformed import, re-import deduplicated and delete.
  click('pose','crouch');
  actions.children[2].click(); // 更新
  assert.equal(app.shelf.poseEntries()[0][1].stance,'crouch');
  $('exportPoses').click();
  assert(downloads[0]==='FitStudio_Poses.json');
  const exported=JSON.parse(json(app.shelf.poseEntries().map(([,e])=>e)));
  assert.throws(()=>app.shelf.importLibrary({format:'wardrobe4',items:[{type:'pose',name:'坏',stance:'nope',joints:{}}]}));
  assert.throws(()=>app.shelf.importLibrary({format:'wardrobe4',items:[{type:'pose',name:'越界',stance:'stand',joints:{Arm_L:[260,0,0]}}]}));
  assert.equal(app.shelf.importLibrary({format:'wardrobe4',items:exported}),0);
  actions.children[4].click(); // 删除
  assert.equal(app.shelf.poseEntries().length,0);
  assert.equal(app.shelf.importLibrary({format:'wardrobe4',items:exported}),1);
  assert.equal(app.shelf.poseEntries().length,1);
  assert(files.get('FitStudio_Poses.json'));
});
