import { activeActor } from '../project/document.js';
import { ownerOf } from './inventory.js';
import { wearPiece } from './catalog.js';
import { applyDefaults } from './registry.js';
import { xf, world, sub } from '../core/math.js';
import { createWriter } from '../io/export.js';
import { boundsOf } from '../render/framing.js';

// Build an isolated sample without changing the current outfit, pose or active engine.
export function sampleLayer(session,actor,rec,mesh){
  if(mesh){
    const mats={},data={};
    mesh.parts.forEach((p,i)=>{
      const key='Surface_'+i;
      mats[key]={c:p.color,alpha:p.alpha,metal:p.metal,rough:p.rough};
      data[key]=p;
    });
    return {transform:xf(),model:{nodes:[{name:'Item',data,t:xf(),meta:{}}],mats}};
  }
  const s=structuredClone(actor.state);
  s.extras=[];s.guide=true;s.tape=false;s.separateParts=true;
  const key=rec.id.split('.')[1];
  if(s.kit[rec.slot]!==key){
    wearPiece(s,rec.slot,key);
    applyDefaults(s,rec);
  }
  const {model}=session.isolated(actor,s);
  const nodes=[];
  for(const n of model.nodes){
    const data=Object.fromEntries(Object.entries(n.data).filter(([k])=>ownerOf(n,k)===rec.slot));
    if(Object.keys(data).length)nodes.push({name:'Item_'+n.name,t:world(n),meta:{},data});
  }
  // Rigid snapshot for DCCs. Parametric sources stay editable in the catalogue.
  const layer={gearId:rec.id,transform:xf(),model:{nodes,mats:model.mats}};
  const {center}=boundsOf(layer);
  for(const n of nodes)n.t={...n.t,p:sub(n.t.p,center)};
  return layer;
}

export function gearPreview(app,rec){
  const mesh=rec.slot==='extra'?app.extras.meshFor(rec):null;
  return sampleLayer(app.session,activeActor(app.doc),rec,mesh);
}
export function gearGLB(layer){
  return createWriter({...layer.model,model:{},rig:{}}).glb(false);
}
