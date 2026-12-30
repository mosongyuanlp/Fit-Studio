import fs from 'node:fs';
import { createSession } from '../src/project/session.js';
import { recordShot } from '../src/project/world.js';

const session=createSession();
const root=new URL('../examples/',import.meta.url);
const {doc}=session.load(JSON.parse(fs.readFileSync(new URL('Two_Characters.fit.json',root))));
doc.title='构图练习 · 双人装备';
Object.assign(doc.world.ground,{color:'#d2dee0',major:'#809fa7',minor:'#afc4c6'});
for(const [name,yaw,pitch,span,target,aspect,focal] of [
  ['01　双人全景',.23,.17,2210,[0,854,0],'4:3',50],
  ['02　空气呼吸器特写',.26,.045,675,[310,1510,-20],'4:5',85],
  ['03　背负与站位',-2.65,.34,2270,[0,815,-50],'16:9',50],
  ['04　俯视关系',0,Math.PI/2,1700,[0,800,0],'1:1',0]
])recordShot(doc,name,{yaw,pitch,roll:0,span,target,aspect,focal},true);
const file=session.save(doc,{group:true,camera:doc.shots[0].camera});
fs.writeFileSync(new URL('Camera_Study.fit.json',root),JSON.stringify(file,null,2)+'\n');
