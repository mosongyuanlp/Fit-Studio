import { readObjects } from './objects.js';
import { deg, xf, rot } from '../core/math.js';
import { need } from '../io/mesh-reader.js';
import { createWriter } from '../io/export.js';

export const groundLimits = {width:[100,30000],depth:[100,30000],x:[-15000,15000],z:[-15000,15000],y:[-6000,6000],yaw:[-180,180],rough:[0,1],metal:[0,1],step:[20,5000]};
export const formats = {'auto':'跟随窗口','1:1':'1 ∶ 1','4:5':'4 ∶ 5','3:2':'3 ∶ 2','2:3':'2 ∶ 3','16:9':'16 ∶ 9','9:16':'9 ∶ 16','4:3':'4 ∶ 3','3:4':'3 ∶ 4','21:9':'21 ∶ 9'};
export function aspectRatio(key, fallback) {
  if (!key || key==='auto') return fallback;
  const [w,h]=key.split(':').map(Number);
  return w/h;
}

export function defaultWorld(){
  return {objects:[],ground:{visible:true,width:6000,depth:6000,x:0,y:0,z:0,yaw:0,color:'#d1dbde',rough:.84,metal:0,
    grid:true,step:250,minor:'#a9babe',major:'#809ca2',includeGLB:false}};
}

export function readWorld(world){
  const defaults=defaultWorld();
  if (world===undefined) return defaults;
  need(world?.ground && typeof world.ground==='object','地面设置无效');
  defaults.objects=readObjects(world.objects);
  const g=defaults.ground;
  for(const key of Object.keys(g)){
    if(!Object.hasOwn(world.ground,key)) continue;
    const v=world.ground[key], range=groundLimits[key];
    need(typeof v===typeof g[key] && (range ? Number.isFinite(v) && v>=range[0] && v<=range[1] :
      typeof v==='boolean' || /^#[\da-f]{6}$/i.test(v)), '地面参数无效 · '+key);
    g[key]=v;
  }
  return defaults;
}

// A world layer has no actor, handle, joints or body cache. The grid is a render overlay.
export function groundLayer(g){
  const x=g.width/2, z=g.depth/2;
  const mesh={v:new Float32Array([-x,0,-z,-x,0,z,x,0,z,x,0,-z]),
    n:new Float32Array([0,1,0,0,1,0,0,1,0,0,1,0]),i:new Uint16Array([0,1,2,0,2,3])};
  const node={name:'Floor',meta:{},t:xf(),up:null,data:{Floor:mesh}};
  const model={nodes:[node],mats:{Floor:{c:g.color,rough:g.rough,metal:g.metal,alpha:1}},model:{},rig:{}};
  model.writer=createWriter(model);
  return {kind:'ground',ground:g,model,transform:xf([g.x,g.y,g.z],rot(0,g.yaw*deg,0))};
}

export function triplet(p,range) {
  need(Array.isArray(p) && p.length===3 && p.every(v=>Number.isFinite(v) && Math.abs(v)<=range),'坐标或角度无效');
  return [...p];
}

export function cameraOf(c) {
  if (c==null) return null;
  const {yaw,pitch,span,roll=0}=c;
  need([yaw,pitch,span,roll].every(Number.isFinite) && span>0 && span<1e6,'视角数据错误');
  const out={yaw,pitch,span,target:triplet(c.target,1e7),roll};
  if(c.oblique!==undefined) out.oblique=triplet(c.oblique,10);
  if(c.aspect!==undefined){
    need(typeof c.aspect==='string' && Object.hasOwn(formats,c.aspect),'画幅错误');
    out.aspect=c.aspect;
  }
  if(c.focal!==undefined){
    need(Number.isFinite(c.focal) && c.focal>=0 && c.focal<=300,'焦距错误');
    out.focal=c.focal;
  }
  return out;
}

export function readShots(shots=[]){
  need(Array.isArray(shots) && shots.length<=12,'机位上限为 12 个');
  const ids=new Set();
  return shots.map(s=>{
    need(typeof s?.id==='string' && /^c[1-9]\d?$/.test(s.id) && !ids.has(s.id),'机位编号错误');
    ids.add(s.id);
    need(typeof s.name==='string' && s.name.trim() && s.name.length<=60 && s.camera,'请检查机位名称和视角');
    const {focus=s.group?'scene':'full',scope='both'}=s;
    need(['full','scene','head','all','pack'].includes(focus) && ['both','gear','body'].includes(scope),'机位范围错误');
    return {id:s.id,name:s.name.trim(),group:!!s.group,focus,scope,camera:cameraOf(s.camera)};
  });
}

// Some fit5 v1 projects stored composition at the root. Keep the native fields
// authoritative and validate migrated values through the normal readers.
export function readComposition(d,group,scope){
  let {world,shots}=d;
  if(world===undefined && d.ground!=null){
    need(typeof d.ground==='object' && !Array.isArray(d.ground),'地面设置无效');
    const ground={...d.ground};
    for (const [from,to] of Object.entries({rotation:'yaw',spacing:'step',roughness:'rough',metalness:'metal'})){
      if(Object.hasOwn(ground,from))ground[to]=ground[from];
    }
    world={ground};
  }
  if(shots===undefined && d.cameras!=null){
    need(Array.isArray(d.cameras) && d.cameras.length<=12,'机位数量无效');
    shots=d.cameras.map(c=>({id:c?.id,name:c?.name,camera:c?.camera,group,scope}));
  }
  return {world:readWorld(world),shots:readShots(shots)};
}

export function recordShot(doc,name,camera,group,options={}){
  let n=1;
  while(doc.shots.some(s=>s.id==='c'+n))n++;
  doc.shots=readShots([...doc.shots,{id:'c'+n,name,group,camera,scope:options.scope,focus:options.focus}]);
  return doc.shots.at(-1);
}
