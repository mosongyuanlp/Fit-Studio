import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createSession} from '../src/project/session.js';
import {newProject,addActor,arrangeLine} from '../src/project/document.js';
import {wearLook} from '../src/equipment/catalog.js';

const dir = fileURLToPath(new URL('../examples/',import.meta.url));
fs.mkdirSync(dir,{recursive:true});
const session=createSession();
function save(name, doc, camera) {
  const data=session.save(doc,{camera,group:true});
  fs.writeFileSync(dir+name+'.fit.json',JSON.stringify(data,null,2)+'\n');
}
const doc=newProject();
doc.title='装备对照';
const first=doc.actors[0], second=addActor(doc,'M');
arrangeLine(doc);
wearLook(first.state,'dive');
first.state.hair.style='bun';
first.name='水肺潜水员';
first.rotation[1]=21;
wearLook(second.state,'rescue');
second.rotation[1]=-24;
second.state.hair.style='crop';
second.name='空气呼吸器使用者';
first.position[0]=-314;
second.position[0]=314;
second.position[2]=-101;
first.state.joints.Neck=[-3,20,-3];
second.state.joints.Neck=[8,-9,2];
save('Two_Characters',doc,{yaw:.04,pitch:.03,span:1995,target:[0,900,0]});
const study=newProject();
study.title='颈长对照';
addActor(study,'copy');
addActor(study,'copy');
study.actors.forEach((actor,i)=>{
  actor.state.hair.style='bun';
  actor.rotation[1]=68;
  actor.name=['V4 原长','V5 默认','偏短示例'][i];
  actor.state.shape.neckDelta=[0,-12,-24][i];
  actor.position[0]=(i-1)*427;
});
study.active='p2';
save('Neck_Study',study,{yaw:0,pitch:0,span:1180,target:[0,1210,0]});
