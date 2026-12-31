import { at, clamp, compose, deg, dot, mm, rot, sub, world } from '../core/math.js';
import { jointNames } from './poses.js';
import { projection } from '../render/webgl.js';

// Use the film gate in CSS pixels. The shader's perspective divisor and offsets
// must match on high-DPI displays, with a tilted camera or a cropped gate.
export function screenPoint(renderer,p){
  const {viewState:state,cv}=renderer;
  const [right,up,eye]=renderer.camera(),[u,v,q]=projection(state);
  const d=sub(p,state.target),z=dot(eye,d),w=1-z*q;
  if(w<=.001 || Math.abs(z)>20000*w)return null;
  const scale=cv.clientHeight/(state.span*w);
  return {x:cv.clientWidth*(1+u)*.5+dot(right,d)*scale,
    y:cv.clientHeight*(1-v)*.5-dot(up,d)*scale,z,scale};
}

function jointsOnScreen(renderer,layer){
  const body=layer.model.roots.body;
  if(!body)return [];
  return Object.keys(jointNames).flatMap(id=>{
    const n=body[id];
    if(!n)return [];
    const p=screenPoint(renderer,compose(layer.transform,world(n)).p);
    return p?[{id,...p}]:[];
  });
}
// Analytic estimates for occlusion, never a GPU readback. Compare the joint
// against the projected centre lines of nearer limbs and torsos.
function segments(points){
  const byId=Object.fromEntries(points.map(p=>[p.id,p]));
  const out=[];
  function link(a,b,r){
    if(byId[a]&&byId[b])out.push([byId[a],byId[b],r]);
  }
  link('Pelvis','Spine',93);link('Spine','Neck',108);link('Arm_L','Arm_R',52);
  for(const side of ['_L','_R']){
    link('Arm'+side,'Elbow'+side,41);link('Elbow'+side,'Hand'+side,33);
    link('Thigh'+side,'Knee'+side,67);link('Knee'+side,'Foot'+side,48);
  }
  return out;
}
function covered(p,[a,b,r]){
  if(p===a||p===b)return false;
  const dx=b.x-a.x,dy=b.y-a.y;
  const t=clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/Math.max(1,dx*dx+dy*dy),0,1);
  return (a.z+(b.z-a.z)*t>p.z+45) &&
    Math.hypot(p.x-a.x-dx*t,p.y-a.y-dy*t)<r*(a.scale+(b.scale-a.scale)*t);
}

export function pointOccluded(renderer,layer,point,pos=screenPoint(renderer,point)){
  if(!pos||!layer)return false;
  const skullNode=layer.model.roots.skull;
  if(skullNode){
    const skull=screenPoint(renderer,compose(layer.transform,world(skullNode)).p);
    if(skull && skull.z-pos.z>18 && Math.hypot(pos.x-skull.x,pos.y-skull.y)<70*skull.scale)return true;
  }
  return segments(jointsOnScreen(renderer,layer)).some(seg=>covered(pos,seg));
}

export function jointHandles(renderer,layers,active){
  const sets=layers.map(l=>({id:l.actor.id,points:jointsOnScreen(renderer,l)}));
  const foreground=sets.flatMap(set=>segments(set.points));
  const points=sets.find(s=>s.id===active)?.points||[];
  for(const p of points)p.behind=foreground.some(seg=>covered(p,seg));
  return placePins(renderer,points);
}

export function placePins(renderer,points){
  const {clientWidth:w,clientHeight:h}=renderer.cv;
  const touch=globalThis.matchMedia?.('(any-pointer: coarse)')?.matches;
  const radius=touch?19:14, gap=2*radius+1;
  const placed=[];
  // Always offer the far side as a separate target, with a leader back to
  // the true pivot. Match the CSS hit area, including hybrid touch laptops.
  for(const p of points.sort((a,b)=>b.z-a.z)){
    if(p.x<0||p.x>w||p.y<0||p.y>h)continue;
    p.behind=p.behind ||
      placed.some(q=>q.z-p.z>40&&Math.hypot(q.x-p.x,q.y-p.y)<20);
    const side=p.id.endsWith('_R')?-1:1;
    for(let i=0;i<=80;i++){
      const dist=i?(gap+2)*Math.ceil(i/12):0;
      const angle=(i-1)*Math.PI/6;
      p.left=clamp(p.x+side*dist*Math.cos(angle),radius,w-radius);
      p.top=clamp(p.y+dist*Math.sin(angle),radius,h-radius);
      if(placed.every(q=>Math.hypot(q.left-p.left,q.top-p.top)>=gap))break;
    }
    placed.push(p);
  }
  return placed;
}

// Differentiate a virtual endpoint about each local Euler axis. A damped
// least-squares solve maps a screen drag to the rotation of just this joint.
export function makeRotation(renderer,layer,id,angles,mode,sensitivity){
  const origin=[...angles];
  const node=layer.model.roots.body[id];
  const parent=node.up?compose(layer.transform,world(node.up)):layer.transform;
  const pivot=at(parent,node.t.p);
  const end=id==='Neck'||id.startsWith('Foot')?[0,0,145]:
    id==='Spine'||id==='Pelvis'?[0,200,0]:[0,-200,0];
  const tip=a=>screenPoint(renderer,at({p:pivot,r:mm(parent.r,rot(...a.map(v=>v*deg)))},end));
  const axes=origin.map((_,i)=>{
    const nudge=d=>tip(origin.map((a,j)=>i===j?a+d:a));
    const plus=nudge(.5),minus=nudge(-.5);
    return plus&&minus?[plus.x-minus.x,plus.y-minus.y]:[0,0];
  });
  const size=Math.max(.001,...axes.map(a=>Math.hypot(...a)));
  const x=axes.map(a=>a[0]/size),y=axes.map(a=>a[1]/size);
  const a=dot(x,x)+.16,b=dot(x,y),c=dot(y,y)+.16,det=a*c-b*b;
  return (dx,dy)=>{
    const u=(c*dx-b*dy)/det,v=(a*dy-b*dx)/det;
    return origin.map((base,i)=>{
      const change=mode==='screen'?1.16*(x[i]*u+y[i]*v):mode==='xyz'[i]?dx-dy:0;
      return clamp(base+Math.round(change*sensitivity),-180,180);
    });
  };
}
