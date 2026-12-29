import { need } from '../io/mesh-reader.js';
import { clamp } from '../core/math.js';

export const CAMERA_LIMIT = 12;
export function defaultGround() {
  return {visible:true, width:6000, depth:6000, x:0, y:0, z:0, rotation:0,
    color:'#b9c0c7', roughness:.85, metalness:0, grid:true, spacing:500,
    minor:'#9da6af', major:'#75818d'};
}
export function groundOf(input) {
  const fallback=defaultGround();
  if(input==null) return fallback;
  need(typeof input==='object' && !Array.isArray(input),'地面数据无效');
  const result={...fallback};
  for(const k of ['visible','grid']) if(typeof input[k]==='boolean') result[k]=input[k];
  for(const k of ['color','minor','major']) if(/^#[0-9a-f]{6}$/i.test(input[k])) result[k]=input[k];
  for(const [k,lo,hi] of [['width',100,20000],['depth',100,20000],['x',-6000,6000],['y',-6000,6000],['z',-6000,6000],['rotation',-180,180],['spacing',100,2000],['roughness',.04,1],['metalness',0,1]]) {
    if(Number.isFinite(input[k])) result[k]=clamp(input[k],lo,hi);
  }
  return result;
}
export function cameraOf(c) {
  if(!c) return null;
  const {yaw,pitch,span,target}=c;
  need([yaw,pitch,span].every(Number.isFinite) && span>0 && span<1e6 && Array.isArray(target) && target.length===3 && target.every(v=>Number.isFinite(v)&&Math.abs(v)<=1e7),'视角数据错误');
  const out={yaw,pitch,span,target:[...target],roll:Number.isFinite(c.roll)?c.roll:0};
  if(Array.isArray(c.oblique)&&c.oblique.length===3&&c.oblique.every(Number.isFinite)) out.oblique=[...c.oblique];
  return out;
}
export function camerasOf(input) {
  if(input==null) return [];
  need(Array.isArray(input)&&input.length<=CAMERA_LIMIT,'机位数量无效');
  const ids=new Set();
  return input.map(item=>{
    need(item && typeof item.id==='string' && /^c[1-9][0-9]*$/.test(item.id)&&!ids.has(item.id),'机位编号无效');
    ids.add(item.id);
    const camera=cameraOf(item.camera);
    need(camera,'机位视角缺失');
    return {id:item.id,name:String(item.name||item.id).trim().slice(0,60)||item.id,camera};
  });
}
export function appendCamera(doc,name,camera) {
  need(doc.cameras.length<CAMERA_LIMIT,'最多保存 12 个机位');
  let i=1;
  while(doc.cameras.some(c=>c.id==='c'+i)) i++;
  const entry={id:'c'+i,name:String(name||'机位 '+i).trim().slice(0,60)||'机位 '+i,camera:cameraOf(camera)};
  doc.cameras.push(entry);
  return entry;
}
