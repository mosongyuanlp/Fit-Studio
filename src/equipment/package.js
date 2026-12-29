import { assetOf, need } from '../io/mesh-reader.js';

export const GEAR_FORMAT='fitgear';
const vec=(v,lo,hi)=>Array.isArray(v)&&v.length===3&&v.every(x=>Number.isFinite(x)&&x>=lo&&x<=hi);
export function gearManifest(input,anchors){
  need(input?.format===GEAR_FORMAT&&input.version===1,'装备文件需要 fitgear v1');
  need(typeof input.id==='string'&&/^[a-z][a-z0-9_.-]{2,79}$/.test(input.id),'装备 ID 无效');
  need(typeof input.label==='string'&&input.label.trim()&&input.label.length<=80,'装备名称无效');
  need(Number.isInteger(input.revision)&&input.revision>0,'装备修订号无效');
  need(input.units==='m'&&input.axis==='Y-up,+Z-front','GLB 必须以米为单位，Y 上，+Z 前');
  need(Object.hasOwn(anchors,input.anchor),'未知装备挂点');
  const file=input.model?.file;
  need(typeof file==='string'&&/^[a-zA-Z0-9_.-]+\.glb$/i.test(file)&&!file.startsWith('.'),'装备模型必须是本地 GLB 文件名');
  const offset=input.offsetMm??[0,0,0],rotation=input.rotationDeg??[0,0,0],scale=input.scalePercent??100;
  need(vec(offset,-1200,1200)&&vec(rotation,-180,180)&&Number.isFinite(scale)&&scale>=1&&scale<=400,'装备挂载参数无效');
  if(input.dimensionsMm!=null)need(vec(input.dimensionsMm,0,20000)&&Math.max(...input.dimensionsMm)>0,'装备尺寸无效');
  return {id:input.id,label:input.label.trim(),revision:input.revision,anchor:input.anchor,file,offset:[...offset],rotation:[...rotation],scale,dimensions:input.dimensionsMm??null};
}
export function gearMesh(manifest,buffer){
  need(buffer.byteLength>=20&&new DataView(buffer).getUint32(0,true)===0x46546c67,'装备文件必须使用 GLB 2.0');
  const mesh=assetOf(buffer,manifest.label+'.glb');
  if(manifest.dimensions)for(let i=0;i<3;i++){
    need(Math.abs(mesh.dims[i]-manifest.dimensions[i])<=Math.max(2,manifest.dimensions[i]*.1),'GLB 实际尺寸与装备文件不符');
  }
  return mesh;
}
