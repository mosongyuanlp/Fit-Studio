// Rebuild the offline posing exercise from project operations, never from a private save.
import fs from 'node:fs';
import {newProject,addActor} from '../src/project/document.js';
import {createSession} from '../src/project/session.js';
import {addObject} from '../src/project/objects.js';
import {seatActor} from '../src/project/seating.js';
import {wearLook} from '../src/equipment/catalog.js';
import {recordShot} from '../src/project/world.js';

const session=createSession(),doc=newProject(),first=doc.actors[0],second=addActor(doc,'M');
doc.title='整备区 · 坐姿与站姿';
Object.assign(doc.world.ground,{color:'#dae2e2',grid:false,includeGLB:true});
const bench=addObject(doc,'bench'),box=addObject(doc,'case');
Object.assign(bench,{name:'整备长凳',position:[-455,0,-65],rotation:[0,21,0]});
Object.assign(box,{name:'器材箱',position:[1008,0,411],rotation:[0,-18,0],scale:90});
first.name='呼吸器使用者';first.state.hair.style='bun';
wearLook(first.state,'rescue');
seatActor(session,first,bench,doc.world.ground,0);
first.state.joints.Neck=[-22,29,0];
second.name='搭档';second.state.hair.style='crop';
wearLook(second.state,'daily');
second.rotation=[0,-57,0];second.position=[551,0,-120];
second.state.stance='rest';
second.state.joints={Neck:[20,-14,1],Arm_R:[-16,0,-9],Elbow_R:[-70,10,3],Hand_R:[2,15,0]};
doc.active=first.id;
for(const [name,yaw,pitch,span,target,aspect,focal] of [
  ['01　整备区',.18,.18,2310,[-52,825,0],'4:3',55],
  ['02　坐姿侧面',-.66,.11,1710,[-458,678,112],'4:5',85],
  ['03　俯视站位',0,Math.PI/2,2550,[0,610,100],'4:3',0]
])recordShot(doc,name,{yaw,pitch,roll:0,span,target,aspect,focal},true);
const file=session.save(doc,{group:true,camera:doc.shots[0].camera});
fs.writeFileSync(new URL('../examples/Staging.fit.json',import.meta.url),JSON.stringify(file,null,2)+'\n');
