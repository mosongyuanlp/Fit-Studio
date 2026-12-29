import test from 'node:test';
import assert from 'node:assert/strict';
import { newProject, addActor, arrangeLine } from '../src/project/document.js';
import { createSession } from '../src/project/session.js';
import { neckDelta, neckProfile } from '../src/actors/neck.js';
import { editFigure, linkFigure } from '../src/actors/measurements.js';
import { wearLook } from '../src/equipment/catalog.js';
import { at, world } from '../src/core/math.js';

const close=(x,y,eps=.002)=>assert.ok(Math.abs(x-y)<eps, x+' ≠ '+y);

test('neck rings stay ordered and the head stays rigid at both limits',()=>{
  for (const u of [.876,1,1.174]) for(const delta of [-26,-12,0,24]) {
    const k=1+(u-1)*.23;
    const neck=neckProfile({neckDelta:delta},u,k);
    const levels=[-207*u,-181*u,-155*k,-132*k,-104*k,-81*k,-60*k,-44*k].map(neck.skin);
    for(let i=1;i<levels.length;i++) assert(levels[i]>levels[i-1]);
    close(neck.skin(-181*u),-181*u);
    close(neck.skin(-60*k),-60*k+delta);
    close(neck.hood(-197)*k+delta,-197*k);
  }
  assert.equal(neckDelta(-1000),-26);
  assert.equal(neckDelta(1000),24);
});

test('fitted neck moves face, hair and respirator together. Shoulder gear stays on torso',()=>{
  const doc=newProject(), session=createSession();
  addActor(doc,'M');
  for (const {state,id} of doc.actors) {
    doc.active=id;
    wearLook(state,'rescue');
    let reference;
    for(const delta of [0,-26,-12,24]){
      state.shape.neckDelta=delta;
      const {model,origin}=session.layers(doc)[0];
      const {skull,mask,pack,body}=model.roots;
      const hair=model.nodes.find(n=>n.name==='HairRoot');
      const height=at(world(skull),[0,108,0])[1]-origin[1];
      const values=[skull,hair,mask,body.Neck,model.roots.ldv,pack,body.Spine].map(n=>world(n).p[1]);
      if(!reference)reference={height,values};
      close(height,reference.height);
      values.forEach((y,i)=>close(y,reference.values[i]+(i<5?delta:0)));
      assert.equal(model.roots.fit.neckProfile.delta,delta);
      const skin=body.Spine.data.PM_Skin.v;
      assert(skin.every(Number.isFinite));
    }
  }
});

test('bust morph does not displace posterior torso samples',()=>{
  const doc=newProject(),s=doc.actors[0].state,session=createSession();
  const vertices=()=>session.layers(doc)[0].model.roots.body.Spine.data.PM_Suit.v;
  editFigure(s,'bust',84);const before=vertices();
  editFigure(s,'bust',100);const after=vertices();
  assert.equal(before.length,after.length);
  let front=0;
  for(let i=0;i<before.length;i+=3){
    const point=(i/3)%128;
    if(point>=32 && point<=96){
      for(let j=0;j<3;j++)close(before[i+j],after[i+j],.0001);
    }else front=Math.max(front,after[i+2]-before[i+2]);
  }
  assert(front>5);
});

test('one actor can change pose or size without mutating the other layer',()=>{
  const doc=newProject(),session=createSession();
  const second=addActor(doc,'copy');
  arrangeLine(doc);
  let [left,right]=session.layers(doc,true);
  const p=world(left.model.roots.skull).p;
  assert.notEqual(left.model,right.model);
  second.state.joints.Neck=[15,25,0];
  second.state.weight=80;
  linkFigure(second.state);
  const [a,b]=session.layers(doc,true);
  assert.deepEqual(world(a.model.roots.skull).p,p);
  assert.notDeepEqual(world(b.model.roots.skull).p,p);
  assert.equal(a.transform.p[0],-390);
  assert.equal(b.transform.p[0],390);
});
