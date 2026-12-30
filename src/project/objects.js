import { clamp, deg, mul, rot, xf } from '../core/math.js';
import { need } from '../io/mesh-reader.js';

// The pivot is the bottom centre. World positions are in millimetres.
export const objectTypes={
  case:{name:'设备箱',color:'#df8037',size:[590,365,394]},
  bench:{name:'长凳',color:'#417e7d',size:[1320,455,425]},
  block:{name:'台座',color:'#a0acb5',size:[900,240,650]}
};
export const objectLimit=24;
export const objectRange=15000;
export function readObjects(values=[]){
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
    return {id:o.id,kind:o.kind,name:o.name.trim(),visible:o.visible,color:o.color,scale:o.scale,
      position:[...o.position],rotation:[...o.rotation]};
  });
}
export function addObject(doc,kind,copy=null){
  const list=doc.world.objects,def=objectTypes[kind];
  need(list.length<objectLimit && Object.hasOwn(objectTypes,kind),'请检查物件类型或数量');
  let i=1;
  while(list.some(o=>o.id==='o'+i))i++;
  const actor=doc.actors.find(a=>a.id===doc.active);
  const source=copy||{kind,name:def.name+' '+i,position:[actor.position[0],doc.world.ground.y,actor.position[2]],
    rotation:[0,0,0],color:def.color,scale:100};
  const o=readObjects([{...source,id:'o'+i,visible:true,name:copy?copy.name.slice(0,56)+' 副本':source.name}])[0];
  const step=copy?(def.size[0]*o.scale/100+90):def.size[0]/2+400;
  const [x,,z]=o.position;
  const obstacles=[...doc.actors,...list.filter(v=>v.visible)];
  for(let j=0;j<32;j++){
    const next= Math.round(x+(j%2?-1:1)*(step+Math.floor(j/2)*580));
    if(Math.abs(next)<=objectRange && !obstacles.some(p=>Math.hypot(next-p.position[0],z-p.position[2])<420)){
      o.position[0]=next;break;
    }
  }
  list.push(o);
  return o;
}
export function objectPose(o){
  return xf([...o.position],rot(...o.rotation.map(a=>a*deg)).map(axis=>mul(axis,o.scale/100)));
}
export function landObject(doc,o,model){
  const r=objectPose(o).r;
  let low=Infinity;
  for(const n of model.nodes)for(const {v} of Object.values(n.data))
    for(let i=0;i<v.length;i+=3)low=Math.min(low,r[0][1]*v[i]+r[1][1]*v[i+1]+r[2][1]*v[i+2]);
  need(Number.isFinite(low),'没有可落地的网格');
  o.position[1]=clamp(Math.round(doc.world.ground.y-low),-objectRange,objectRange);
}
