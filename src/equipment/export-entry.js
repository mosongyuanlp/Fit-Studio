import { at, compose, world, xf } from '../core/math.js';
import { normals } from '../geometry/normals.js';
import { createWriter } from '../io/export.js';
import { need } from '../io/mesh-reader.js';
import { isolatedEntry } from './selection.js';

// Snapshot the fitted piece without its actor hierarchy. Local millimetres,
// +Y up, +Z front. The reference origin is the geometry bounds center.
export function entryGLB(layer,entry){
  const isolated=isolatedEntry(layer,entry);
  const low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity];
  const data={};
  for(const n of isolated.model.nodes){
    const t=compose(layer.transform,world(n));
    for(const [key,a] of Object.entries(n.data)){
      const d=data[key]??={v:[],i:[],w:[]},start=d.v.length/3;
      for(let i=0;i<a.v.length;i+=3){
        const p=at(t,a.v.subarray(i,i+3));
        d.v.push(...p);
        for(let j=0;j<3;j++){low[j]=Math.min(low[j],p[j]);high[j]=Math.max(high[j],p[j])}
      }
      for(const i of a.i)d.i.push(start+i);
    }
  }
  need(low.every(Number.isFinite),'无可独立几何');
  const center=low.map((v,i)=>(v+high[i])/2);
  for(const d of Object.values(data)){
    d.v=d.v.map((v,i)=>v-center[i%3]);
    normals(d);
  }
  const ctx={nodes:[{name:entry.id,t:xf(),up:null,data,meta:{}}],mats:layer.model.mats,model:{},rig:{}};
  return createWriter(ctx).glb(false);
}
