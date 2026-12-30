import { createShapes } from './mesh.js';
import { normals } from './normals.js';
import { createWriter } from '../io/export.js';
import { objectPose } from '../project/objects.js';
import { X, Z } from '../core/math.js';

// All authored vertices are relative to the object's bottom centre.
function equipmentCase({box,cyl}){
  box('Shell',[0,173,0],[560,332,360],18,.2);
  box('Seal',[0,272,0],[583,16,380],6,.16);
  box('Shell',[0,312,0],[576,68,376],11,.16);
  box('Seal',[0,23,0],[572,20,370],6,.16);
  for(const x of [-170,-85,0,85,170])box('Shell',[x,348,0],[44,12,260],4);
  for(const side of [-1,1]){
    for(const x of [-239,239]){
      box('Seal',[x,15,side*150],[63,30,64],5);
      box('Seal',[x,328,side*150],[79,74,81],10);
      box('Alloy',[x,339,side*191],[44,13,6],1);
      box('Shell',[x,161,side*178],[37,227,22],6);
    }
    for(const x of [-167,167]){
      box('Seal',[x,259,side*183],[54,98,22],6);
      box('Alloy',[x,264,side*192],[36,51,6],2);
      box('Dark',[x,253,side*195],[26,8,4],1);
    }
    for(const z of [-146,146])box('Seal',[side*276,158,z],[32,268,34],5);
    box('Seal',[side*278,173,0],[12,86,192],4);
    for(const z of [-70,70])cyl('Alloy',[side*285,186,z],11,20,X,2,16);
    box('Dark',[side*289,177,0],[12,24,150],4);
    box('Seal',[0,200,side*179],[202,79,13],4);
    box('Alloy',[0,227,side*189],[174,14,9],2);
    for(const x of [-81,81]) box('Dark',[x,207,side*191],[15,47,7],2);
    box('Dark',[0,184,side*191],[173,22,8],2);
    box('Mark',[0,94,side*181],[111,32,5],2);
    for(let x=-42;x<38;x+=12)box('Seal',[x,94,side*184],[x%4?4:2,19,2],.3);
  }
}
function bench({box,cyl}){
  for(const z of [-142,0,142]){
    box('Shell',[0,432,z],[1320,46,136],7,.14);
    for(const x of [-508,508])box('Alloy',[x,399,z],[70,23,134],3);
  }
  for(const x of [-508,508]){
    for(const z of [-146,146]){
      box('Frame',[x,207,z],[54,394,54],5);
      box('Seal',[x,11,z],[67,22,68],4);
      cyl('Alloy',[x,365,z+Math.sign(z)*27],8,5,Z,1,16);
    }
    box('Frame',[x,386,0],[62,44,380],6);
    box('Frame',[x,72,0],[48,36,294],3);
  }
  box('Frame',[0,255,0],[1040,66,52],5);
  for(const x of [-577,577])box('Mark',[x,430,211],[96,11,3],1);
}
function plinth({box}){
  box('Seal',[0,15,0],[866,30,616],5,.12);
  box('Shell',[0,125,0],[894,204,644],7,.1);
  box('Frame',[0,220,0],[897,9,647],2,.1);
  box('Shell',[0,232,0],[900,16,650],4,.1);
}
const models={case:equipmentCase,bench,block:plinth};
function buildObject(o){
  const ctx={nodes:[],mats:{},model:{},rig:{}};
  const shapes=createShapes(ctx);
  shapes.material('Shell',o.color,.55,.11);
  shapes.material('Seal','#273336',.72);
  shapes.material('Dark','#151d24',.47);
  shapes.material('Frame','#465961',.32,.48);
  shapes.material('Mark','#f9d36f',.43);
  shapes.material('Alloy','#b6c7c9',.27,.69);
  const n=shapes.use(shapes.group('World_'+o.kind,null));
  models[o.kind](shapes);
  for(const mesh of Object.values(n.data))normals(mesh);
  ctx.writer=createWriter(ctx);
  return ctx;
}

// Session-scoped cache. Editing transforms never rebuilds the model.
export function objectLayers(){
  const cache=new Map();
  return doc=>{
    const live=new Set(doc.world.objects.filter(o=>o.visible).map(o=>o.id));
    for(const id of cache.keys())if(!live.has(id))cache.delete(id);
    return doc.world.objects.filter(o=>o.visible).map(o=>{
      let rec=cache.get(o.id);
      if(rec?.kind!==o.kind){
        rec={kind:o.kind,model:buildObject(o)};
        cache.set(o.id,rec);
      }
      rec.model.mats.Shell.c=o.color;
      return {kind:'object',object:o,model:rec.model,transform:objectPose(o)};
    });
  };
}
