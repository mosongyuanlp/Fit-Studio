import { at, clamp, compose, deg, rot, world, xf } from '../core/math.js';
import { objectPose, objectTypes } from './objects.js';
import { need } from '../io/mesh-reader.js';

// A one-time placement expressed as ordinary joint overrides. The actor and
// bench remain editable independently. No constraint is added to the save.
export function seatActor(session,actor,bench,ground,place=0){
  need(!bench?.parent,'请先放下长凳再安排坐姿');
  need(bench?.kind==='bench' && bench.visible && !bench.rotation[0] && !bench.rotation[2],
    '请先显示长凳并将俯仰和侧倾归零');
  const [w,h]=objectTypes.bench.size,d=420,scale=bench.scale/100;
  need(scale>=.6 && scale<=1.5,'坐姿对齐适用于 60–150% 的长凳');
  const target=at(objectPose(bench),[place*w*.25,h,d*.23]);
  const state=structuredClone(actor.state);
  const joints={Spine:[5,0,0],Neck:[-5,0,0]};
  for(const sign of [-1,1]){
    const s=sign>0?'L':'R';
    joints['Arm_'+s]=[-5,-sign*11,sign*8];
    joints['Elbow_'+s]=[-63,-sign*48,-sign*14];
    joints['Hand_'+s]=[-8,-sign*27,-sign*4];
    joints['Thigh_'+s]=[-90,0,0];
    joints['Knee_'+s]=[90,0,0];
  }
  Object.assign(state,{guide:true,stance:'stand',joints,grip:false});
  const {model,origin}=session.isolated(actor,state);
  const {body,fit}=model.roots,hip=world(body.Pelvis);
  const front=scale*d*.27;
  function underside(delta){
    let y=Infinity;
    for(const n of [body.Pelvis,body.Thigh_L,body.Thigh_R]){
      const t=n===body.Pelvis?hip:compose(hip,xf(n.t.p,rot((delta-90)*deg,0,0)));
      for(const {v} of Object.values(n.data))for(let i=0;i<v.length;i+=3){
        const z=t.p[2]+v[i]*t.r[0][2]+v[i+1]*t.r[1][2]+v[i+2]*t.r[2][2];
        if(z<=front)y=Math.min(y,t.p[1]+v[i]*t.r[0][1]+v[i+1]*t.r[1][1]+v[i+2]*t.r[2][1]);
      }
    }
    return y;
  }
  // A complementary knee angle keeps the shin vertical. Solve seat height
  // using the real thigh and pelvis mesh, limiting extreme chair heights.
  let delta=0;
  for(let i=0;i<5;i++){
    const gap=target[1]-ground.y-(underside(delta)-origin[1]);
    delta=Math.asin(clamp(gap/fit.L,-.38,.38))/deg;
  }
  delta=Math.round(delta*10)/10;
  for(const s of ['L','R']){
    joints['Thigh_'+s][0]=delta-90;
    joints['Knee_'+s][0]=90-delta;
  }
  const bottom=origin[1]-fit.L*Math.sin(delta*deg);
  target[1]=Math.round(target[1]-(underside(delta)-bottom));
  need(target.every(x=>Math.abs(x)<=6000),'座位超出人物可移动范围，请把长凳移近场景中心');
  actor.state=state;
  actor.position=target.map(Math.round);
  actor.rotation=[0,bench.rotation[1],0];
}

export function standOnStep(actor,steps,level=1){
  need(!steps?.parent,'请先放下台阶再站立对齐');
  need(steps?.kind==='steps' && steps.visible && !steps.rotation[0] && !steps.rotation[2],
    '请先显示台阶并将俯仰和侧倾归零');
  need([1,2,3].includes(level),'请选择有效阶面');
  const target=at(objectPose(steps),[0,level*180,(2-level)*320]);
  need(target.every(x=>Math.abs(x)<=6000),'阶面超出人物可移动范围，请把台阶移近场景中心');
  actor.position=target.map(Math.round);
  actor.rotation=[0,steps.rotation[1],0];
}
