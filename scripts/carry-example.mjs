// A repeatable handoff study with one ordinary scene object, no user assets.
import fs from 'node:fs';
import {createSession} from '../src/project/session.js';
import {newProject,addActor} from '../src/project/document.js';
import {addObject,anchorPose,reparentObject} from '../src/project/objects.js';
import {wearLook} from '../src/equipment/catalog.js';
import {recordShot} from '../src/project/world.js';
import {add,sub} from '../src/core/math.js';

const session=createSession(),doc=newProject(),first=doc.actors[0],second=addActor(doc,'M');
doc.title='双人交接 · 器材箱';
Object.assign(doc.world.ground,{color:'#d6e0e0',grid:false,includeGLB:true});
Object.assign(first,{name:'救援员',rotation:[0,38,0]});
wearLook(first.state,'rescue');
first.state.hair.style='bun';
first.state.joints={Neck:[16,26,0],Arm_L:[-17,0,19],Elbow_L:[-39,0,-9],Hand_L:[55,0,-8]};
Object.assign(second,{name:'搭档',position:[0,0,0],rotation:[0,-48,0]});
wearLook(second.state,'daily');
second.state.hair.style='crop';
second.state.joints={Neck:[21,-16,0],Arm_R:[-21,0,-13],Elbow_R:[-37,0,7],Hand_R:[38,6,8]};
doc.active=first.id;
const box=addObject(doc,'case');
Object.assign(box,{name:'转运箱',scale:72,color:'#e7792f'});
const left={actor:first.id,anchor:'Hand_L'},right={actor:second.id,anchor:'Hand_R'};
const layers=session.layers(doc,true);
const a=anchorPose(left,layers).p,b=anchorPose(right,layers).p;
first.position=[-Math.round(a[0]),0,-Math.round(a[2])+155];
second.position=[-Math.round(b[0])+105,0,-Math.round(b[2])+105];
const posed=session.layers(doc,true);
doc.world.objects[0]=reparentObject(box,left,posed,true);
const center=anchorPose(left,posed).p.map(Math.round);
for(const [name,yaw,pitch,span,target,aspect,focal] of [
  ['01　交接全景',.08,.12,2160,[25,880,0],'4:3',55],
  ['02　提手特写',.45,.2,750,sub(center,[0,95,0]),'4:3',85],
  ['03　双人半身',-.28,.14,1540,add(center,[0,300,0]),'3:2',65]
])recordShot(doc,name,{yaw,pitch,roll:0,span,target,aspect,focal},true);
const data=session.save(doc,{group:true,camera:doc.shots[0].camera});
fs.writeFileSync(new URL('../examples/Carry.fit.json',import.meta.url),JSON.stringify(data,null,2)+'\n');
