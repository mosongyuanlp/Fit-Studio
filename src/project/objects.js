import { at, clamp, compose, deg, inverse, mul, mv, rot, sub, world, xf } from '../core/math.js';
import { need } from '../io/mesh-reader.js';

// Free props use the bottom centre. Held props rotate and scale about the contact point.
export const objectTypes={
  case:{name:'设备箱',color:'#df8037',size:[590,452,394],grip:[0,438,0]},
  bench:{name:'长凳',color:'#417e7d',size:[1320,455,425]},
  block:{name:'台座',color:'#a0acb5',size:[900,240,650]},
  wall:{name:'背景墙',color:'#cfd9dc',size:[2400,2200,140]},
  steps:{name:'三级台阶',color:'#9aa8b0',size:[1200,540,960]}
};
export const objectLimit=24;
export const objectRange=15000;
export const carryAnchors={Hand_L:'左手',Hand_R:'右手',Belt:'腰前'};
// Derived for the scene only. Do not change the respirator grip or save a second pose.
export function caseHands(doc,id){
  return ['L','R'].filter(side=>doc.world.objects.some(o=>o.kind==='case' &&
    o.parent?.actor===id && o.parent.anchor==='Hand_'+side && Math.hypot(...o.position)<24)).join('');
}
export function readObjects(values=[],actors=[]){
  need(Array.isArray(values) && values.length<=objectLimit,'场景最多支持 24 个物件');
  const ids=new Set();
  return values.map(o=>{
    need(o && typeof o.id==='string' && /^o[1-9]\d{0,5}$/.test(o.id) && !ids.has(o.id),'无效或重复的物件编号');
    ids.add(o.id);
    need(typeof o.kind==='string' && Object.hasOwn(objectTypes,o.kind),'不支持的场景物件');
    need(typeof o.visible==='boolean' && typeof o.color==='string' && /^#[a-f\d]{6}$/i.test(o.color),'物件外观无效');
    need(typeof o.name==='string' && o.name.trim() && o.name.length<=60,'请填写物件名');
    need(Number.isFinite(o.scale) && o.scale>=10 && o.scale<=400,'物件比例无效');
    for(const [arr,limit] of [[o.position,objectRange],[o.rotation,180]])
      need(Array.isArray(arr) && arr.length===3 && arr.every(x=>Number.isFinite(x) && Math.abs(x)<=limit),'物件位置或旋转无效');
    const item={id:o.id,kind:o.kind,name:o.name.trim(),visible:o.visible,color:o.color,scale:o.scale,
      position:[...o.position],rotation:[...o.rotation]};
    if(o.parent!==undefined){
      const {actor,anchor}=o.parent||{};
      need(actors.some(a=>a.id===actor) && typeof anchor==='string' && Object.hasOwn(carryAnchors,anchor),
        '物件关联的人物或挂点无效');
      item.parent={actor,anchor};
    }
    return item;
  });
}
export function addObject(doc,kind,copy=null,layers){
  const list=doc.world.objects,def=objectTypes[kind];
  need(list.length<objectLimit && Object.hasOwn(objectTypes,kind),'请检查物件类型或数量');
  let i=1;
  while(list.some(o=>o.id==='o'+i))i++;
  const actor=doc.actors.find(a=>a.id===doc.active);
  const source=copy ? reparentObject(copy,null,layers) : {kind,name:def.name+' '+i,position:[actor.position[0],doc.world.ground.y,actor.position[2]],
    rotation:[0,0,0],color:def.color,scale:100};
  const o=readObjects([{...source,id:'o'+i,visible:true,name:copy?copy.name.slice(0,56)+' 副本':source.name}])[0];
  const step=copy?(def.size[0]*o.scale/100+90):def.size[0]/2+400;
  const [x,,z]=o.position;
  const obstacles=[...doc.actors.map(a=>a.position),...list.filter(v=>v.visible).map(v=>objectPose(v,layers).p)];
  for(let j=0;j<32;j++){
    const next= Math.round(x+(j%2?-1:1)*(step+Math.floor(j/2)*580));
    if(Math.abs(next)<=objectRange && !obstacles.some(p=>Math.hypot(next-p[0],z-p[2])<420)){
      o.position[0]=next;break;
    }
  }
  list.push(o);
  return o;
}
export function anchorPose(parent,layers){
  const layer=layers?.find(l=>l.actor.id===parent.actor);
  need(layer && typeof parent.anchor==='string' && Object.hasOwn(carryAnchors,parent.anchor),'找不到物件对应的人物或挂点');
  const [node,p,r]=layer.model.anchors.mount(parent.anchor);
  return compose(compose(layer.transform,world(node)),xf(p,r));
}
function contact(kind,anchor){
  const {size:[,h,d],grip}=objectTypes[kind];
  return anchor==='Belt'?[0,h/2,-d/2]:grip||[0,h,0];
}
export function objectPose(o,layers){
  const r=rot(...o.rotation.map(a=>a*deg)).map(axis=>mul(axis,o.scale/100));
  if(!o.parent)return xf([...o.position],r);
  const origin=sub(o.position,mv(r,contact(o.kind,o.parent.anchor)));
  return compose(anchorPose(o.parent,layers),xf(origin,r));
}

// Our matrices store columns, with R = Rx Ry Rz and uniform positive scale.
// At either Y pole only one combination of X and Z is observable. Choose Z = 0.
function angles([x,y,z]){
  const c=Math.hypot(x[0],y[0]);
  const a=c<1e-10 ? Math.atan2(y[2],y[1]) : Math.atan2(-z[1],z[2]);
  return [a,Math.atan2(z[0],c),c<1e-10 ? 0 : Math.atan2(-y[0],x[0])].map(v=>v/deg);
}
export function reparentObject(o,parent,layers,snap=false){
  const next={...o};
  if(!parent && !o.parent)return {...o,position:[...o.position],rotation:[...o.rotation]};
  const frame=parent && anchorPose(parent,layers);
  if(parent)next.parent={actor:parent.actor,anchor:parent.anchor};
  else delete next.parent;
  if(frame && snap){
    next.position=[0,0,0];
    next.rotation=[0,parent.anchor==='Belt'?0:90,0];
  }else{
    const pose=objectPose(o,layers);
    const local=frame?compose(inverse(frame),pose):pose;
    next.position=frame?at(local,contact(o.kind,parent.anchor)):local.p;
    next.rotation=angles(local.r);
    need(next.position.every(v=>Math.abs(v)<=objectRange),'超出物件坐标范围，请先移近人物或吸附到挂点');
  }
  return next;
}
export function landObject(doc,o,model){
  need(!o.parent,'请先放下物件');
  const r=objectPose(o).r;
  let low=Infinity;
  for(const n of model.nodes)for(const {v} of Object.values(n.data))
    for(let i=0;i<v.length;i+=3)low=Math.min(low,r[0][1]*v[i]+r[1][1]*v[i+1]+r[2][1]*v[i+2]);
  need(Number.isFinite(low),'没有可落地的网格');
  o.position[1]=clamp(Math.round(doc.world.ground.y-low),-objectRange,objectRange);
}
