import { readObjects } from './objects.js';
import { cos, deg, rot, sin, xf } from '../core/math.js';
import { need } from '../io/mesh-reader.js';
import { createWriter } from '../io/export.js';

export const groundLimits = {width:[100,30000],depth:[100,30000],x:[-15000,15000],z:[-15000,15000],y:[-6000,6000],yaw:[-180,180],rough:[0,1],metal:[0,1],step:[20,5000]};
export const lightingLimits = {key:[0,3],yaw:[-180,180],pitch:[-20,89],fill:[0,2.5],fillYaw:[-180,180],fillPitch:[-45,89],rim:[0,3],rimYaw:[-180,180],rimPitch:[-45,89],ambient:[0,1.5]};
export const backdropLimits = {opacity:[0,1]};
const isHex = v => typeof v==='string' && /^#[\da-f]{6}$/i.test(v);

export function defaultLighting(){
  return {space:'camera',shadows:true,ambient:0.3,keyColor:'#fff4ed',key:1.08,yaw:-43,pitch:43,
    fillColor:'#e2e8ff',fill:0.34,fillYaw:45,fillPitch:6,rimColor:'#ebf3ff',rim:0.53,rimYaw:109,rimPitch:34};
}
export const lightingPresets = {
  studio: defaultLighting(),
  rim: {...defaultLighting(),ambient:0.18,keyColor:'#ffe7d4',key:0.82,yaw:-68,pitch:32,fillColor:'#9db8e8',fill:0.22,fillYaw:55,fillPitch:4,rimColor:'#bfe2ff',rim:1.45,rimYaw:138,rimPitch:28},
  noon: {...defaultLighting(),space:'world',ambient:0.36,keyColor:'#fff9ee',key:1.32,yaw:-24,pitch:72,fillColor:'#cde2ff',fill:0.44,fillYaw:140,fillPitch:18,rimColor:'#e8f2ff',rim:0.35,rimYaw:-155,rimPitch:26},
  cinema: {...defaultLighting(),ambient:0.16,keyColor:'#ffb978',key:1.35,yaw:-52,pitch:35,fillColor:'#5ea4ff',fill:0.48,fillYaw:58,fillPitch:10,rimColor:'#7ce7ff',rim:0.95,rimYaw:126,rimPitch:30}
};
export function lightDirection(yawDeg,pitchDeg){
  const y=yawDeg*deg, p=pitchDeg*deg;
  return [cos(p)*sin(y),sin(p),cos(p)*cos(y)];
}
export function defaultBackdrop(){
  return {mode:'gradient',top:'#f9fafc',bottom:'#cad5df',fit:'cover',opacity:1};
}
export function readLighting(src){
  const out=defaultLighting();
  if(src===undefined)return out;
  need(src && typeof src==='object' && !Array.isArray(src),'灯光设置无效');
  for(const key of Object.keys(out)){
    if(!Object.hasOwn(src,key))continue;
    const v=src[key], range=lightingLimits[key];
    if(key==='space'){need(v==='camera'||v==='world','灯光空间无效');}
    else if(key==='shadows'){need(typeof v==='boolean','投影开关无效');}
    else if(range){need(typeof v==='number' && Number.isFinite(v) && v>=range[0] && v<=range[1],'灯光参数无效 · '+key);}
    else{need(isHex(v),'灯光颜色无效 · '+key);}
    out[key]=v;
  }
  return out;
}
export function readBackdrop(src){
  const out=defaultBackdrop();
  if(src===undefined)return out;
  need(src && typeof src==='object' && !Array.isArray(src),'背景设置无效');
  if(Object.hasOwn(src,'mode')){need(['gradient','solid','image'].includes(src.mode),'背景模式无效');out.mode=src.mode;}
  if(Object.hasOwn(src,'fit')){need(['cover','contain'].includes(src.fit),'背景缩放方式无效');out.fit=src.fit;}
  for(const k of ['top','bottom']){
    if(Object.hasOwn(src,k)){need(isHex(src[k]),'背景颜色无效 · '+k);out[k]=src[k];}
  }
  if(Object.hasOwn(src,'opacity')){
    need(typeof src.opacity==='number' && Number.isFinite(src.opacity) && src.opacity>=0 && src.opacity<=1,'背景透明度无效');
    out.opacity=src.opacity;
  }
  if(src.asset!==undefined){
    need(typeof src.asset==='string' && /^asset[0-9]+$/.test(src.asset),'背景图引用无效');
    out.asset=src.asset;
    if(src.label!==undefined){
      need(typeof src.label==='string','背景图名称无效');
      out.label=src.label.trim().slice(0,87)||'backdrop';
    }
  }
  return out;
}

export const formats = {'auto':'跟随窗口','1:1':'1 ∶ 1','4:5':'4 ∶ 5','3:2':'3 ∶ 2','2:3':'2 ∶ 3','16:9':'16 ∶ 9','9:16':'9 ∶ 16','4:3':'4 ∶ 3','3:4':'3 ∶ 4','21:9':'21 ∶ 9'};
export function aspectRatio(key, fallback) {
  if (!key || key==='auto') return fallback;
  const [w,h]=key.split(':').map(Number);
  return w/h;
}

export function defaultWorld(){
  return {objects:[],ground:{visible:true,width:6000,depth:6000,x:0,y:0,z:0,yaw:0,color:'#d1dbde',rough:.84,metal:0,
    grid:true,step:250,minor:'#a9babe',major:'#809ca2',includeGLB:false},
    lighting:defaultLighting(),backdrop:defaultBackdrop()};
}

export function readWorld(world,actors){
  const defaults=defaultWorld();
  if (world===undefined) return defaults;
  need(world?.ground && typeof world.ground==='object','地面设置无效');
  defaults.objects=readObjects(world.objects,actors);
  const g=defaults.ground;
  for(const key of Object.keys(g)){
    if(!Object.hasOwn(world.ground,key)) continue;
    const v=world.ground[key], range=groundLimits[key];
    need(typeof v===typeof g[key] && (range ? Number.isFinite(v) && v>=range[0] && v<=range[1] :
      typeof v==='boolean' || isHex(v)), '地面参数无效 · '+key);
    g[key]=v;
  }
  defaults.lighting=readLighting(world.lighting);
  defaults.backdrop=readBackdrop(world.backdrop);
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
  if(c.focus!==undefined){
    need(Number.isFinite(c.focus) && c.focus>=-15000 && c.focus<=15000,'对焦偏移错误');
    const f=Math.round(c.focus*100)/100;
    if(f) out.focus=f;
  }
  if(c.dof!==undefined){
    need(Number.isFinite(c.dof) && c.dof>=0 && c.dof<=100,'景深参数错误');
    const d=Math.round(c.dof*100)/100;
    if(d) out.dof=d;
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
export function readComposition(d,group,scope,actors){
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
  return {world:readWorld(world,actors),shots:readShots(shots)};
}

export function recordShot(doc,name,camera,group,options={}){
  let n=1;
  while(doc.shots.some(s=>s.id==='c'+n))n++;
  doc.shots=readShots([...doc.shots,{id:'c'+n,name,group,camera,scope:options.scope,focus:options.focus}]);
  return doc.shots.at(-1);
}
