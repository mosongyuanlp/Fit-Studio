import { deg, rot, xf } from '../core/math.js';
import { createWriter } from '../io/export.js';

// Ground is a world layer, not an actor. Flat rectangular geometry also serves GLB.
export function groundLayer(ground, withGrid=true) {
  const {width:w,depth:d,spacing,grid}=ground;
  const node={name:'Ground',up:null,t:xf(),data:{},meta:{}};
  const materials={Floor:{c:ground.color,rough:ground.roughness,metal:ground.metalness,alpha:1},
    Minor:{c:ground.minor,rough:1,metal:0,alpha:1},
    Major:{c:ground.major,rough:1,metal:0,alpha:1}};
  function quad(key,x0,x1,z0,z1,y) {
    const a=node.data[key]??={v:[],n:[],i:[]},i=a.v.length/3;
    a.v.push(x0,y,z0,x0,y,z1,x1,y,z1,x1,y,z0);
    for(let j=0;j<4;j++)a.n.push(0,1,0);
    a.i.push(i,i+1,i+2,i,i+2,i+3);
  }
  quad('Floor',-w/2,w/2,-d/2,d/2,0);
  if(grid&&withGrid) {
    for(let i=Math.ceil(-w/2/spacing);i<=Math.floor(w/2/spacing);i++){
      const major=i%5===0, h=major?2.5:1;
      quad(major?'Major':'Minor',Math.max(-w/2,i*spacing-h),Math.min(w/2,i*spacing+h),-d/2,d/2,0.25);
    }
    for(let i=Math.ceil(-d/2/spacing);i<=Math.floor(d/2/spacing);i++){
      const major=i%5===0,h=major?2.5:1;
      quad(major?'Major':'Minor',-w/2,w/2,Math.max(-d/2,i*spacing-h),Math.min(d/2,i*spacing+h),0.5);
    }
  }
  for(const a of Object.values(node.data)){
    a.v=new Float32Array(a.v);a.n=new Float32Array(a.n);a.i=new Uint32Array(a.i);
  }
  const model={nodes:[node],mats:materials,model:{},rig:{}};
  model.writer=createWriter(model);
  return {kind:'ground',actor:{id:'ground',name:'地面'},model,transform:xf([ground.x,ground.y,ground.z],rot(0,ground.rotation*deg,0))};
}
