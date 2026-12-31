import { compose, world, mix, sub, add, mul, cross, cos, sin } from '../core/math.js';
import { need } from '../io/mesh-reader.js';

export const directions={front:'正面',right:'右视',back:'背面',left:'左视',top:'俯视'};
export const standardViews=['front','right','back'];
export function cameraAxes({yaw:y,pitch:p,roll:a=0}){
  const z=[cos(p)*sin(y),sin(p),cos(y)*cos(p)],x=[cos(y),0,-sin(y)],r=cross(z,x);
  return [add(mul(x,cos(a)),mul(r,sin(a))),sub(mul(r,cos(a)),mul(x,sin(a))),z];
}
const angles={front:[0,0],right:[Math.PI/2,0],back:[Math.PI,0],left:[-Math.PI/2,0],
  top:[0,Math.PI/2],iso:[.59,.26]};

export function imageSize(length,ratio){
  need(Number.isFinite(length) && length>=640 && length<=4096 && Number.isFinite(ratio) && ratio>0,'长边像素须在 640 至 4096 之间');
  return [Math.max(1,Math.round(length*Math.min(1,ratio))),Math.max(1,Math.round(length/Math.max(1,ratio)))];
}

// Use real transformed vertices, including the hose and every rigid accessory.
export function boundsOf(layer,include=()=>true) {
  const lo=[Infinity,Infinity,Infinity], hi=[-Infinity,-Infinity,-Infinity];
  for(const n of layer.model.nodes){
    if(n.measure) continue;
    const {p,r}=compose(layer.transform,world(n));
    for(const [key,{v}] of Object.entries(n.data)){
      if(!include({layer,n,key}))continue;
      for(let i=0;i<v.length;i+=3){
        for(let j=0;j<3;j++){
          const value=p[j]+v[i]*r[0][j]+v[i+1]*r[1][j]+v[i+2]*r[2][j];
          if(value<lo[j])lo[j]=value;
          if(value>hi[j])hi[j]=value;
        }
      }
    }
  }
  need(lo.every(Number.isFinite),'没有可渲染的网格，请检查装备和显示范围');
  return {lo,hi,center:mix(lo,hi,.5),size:sub(hi,lo)};
}

export function planViews(bounds,ratio,keys=standardViews,minimum=0){
  const [x,y,z]=bounds.size;
  const span=Math.max(1,minimum,...keys.map(id=>{
    if(id==='iso') return Math.hypot(x,y,z)*1.18/Math.min(1,ratio);
    if(id==='top') return Math.max(x/ratio,z)*1.14;
    return Math.max((id==='right'||id==='left'?z:x)/ratio,y)*1.14;
  }));
  return keys.map(id=>{
    const [yaw,pitch]=angles[id];
    return {yaw,pitch,roll:0,span,target:[...bounds.center],focal:id==='iso'?50:0};
  });
}

export function cleanFilename(parts,date=new Date()){
  const pad=n=>String(n).padStart(2,'0');
  const day=[date.getFullYear(),pad(date.getMonth()+1),pad(date.getDate())].join('-');
  return [...parts.map(p=>String(p).replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_').trim().slice(0,36)),day].join('_');
}
