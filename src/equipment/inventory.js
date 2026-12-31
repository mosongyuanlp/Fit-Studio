import { wardrobe } from './catalog.js';
import { itemsById, parameterValue } from './registry.js';
import { activeActor } from '../project/document.js';

// Assign each drawable primitive to at most one garment, rigid accessory or air system.
export function ownerOf(n,key) {
  if(n.measure) return null;
  if(n.extra) return n.up?.name || n.name;
  if(n.avatar){
    if(/^PM_(Skin|Lid)$/.test(key))return null;
    if(n.name==='Hood')return 'head';
    if(key==='Gauntlet'||key.startsWith('Glove'))return 'hands';
    if(/^Foot_/.test(n.name)||key==='FootRubber'||key.startsWith('Boot')||(/^Knee_/.test(n.name) && key==='SuitLip'))return 'feet';
    if(/^(Thigh_|Knee_|Pelvis)/.test(n.name))return 'lower';
    if(/^(Arm_|Elbow_|Spine)/.test(n.name))return 'upper';
    return null;
  }
  for(let o=n;o;o=o.up){
    if(['FILTER','LDV','Primary','Snorkel'].includes(o.name))return 'air';
    if(o.name==='HEAD_PM')return 'mask';
    if(o.name==='BACK_SCBA'||o.name==='LP_HOSE'||o.name.startsWith('Flex_'))return 'pack';
  }
  return null;
}

export function inventory(doc,group=false){
  const rows=new Map();
  const actors=group?doc.actors:[activeActor(doc)];
  for(const {id:actor,name:person,state:s} of actors){
    function add(meta,owner,parameters){
      const {id,slot,name,source,version,anchor,material,description}=meta;
      if(!rows.has(id)){
        const row={id,slot,name,source,version,anchor,category:wardrobe[slot]?.[0]||'挂件',uses:[]};
        if(material)row.material=material;
        if(description)row.description=description;
        rows.set(id,row);
      }
      rows.get(id).uses.push({actor,person,owner,parameters});
    }
    for(const slot of Object.keys(wardrobe)){
      const key=s.kit[slot];
      if(key==='none')continue;
      const item=itemsById[slot+'.'+key];
      const values=Object.fromEntries(item.parameters.map(p=>[p,parameterValue(s,item,p)]));
      add(item,slot,values);
    }
    for(const o of s.extras)if(o.visible){
      const def=o.gearId ? itemsById[o.gearId] : Object.values(itemsById).find(v=>v.slot==='extra' && o.label===v.name+'.glb');
      const id=o.gearRevision ? 'draft.'+o.gearId : o.gearId||'local.'+o.asset;
      const known=def && !o.gearRevision && (!o.gearId ||
        (o.gearVersion===def.version && o.source===def.source && o.license===def.license));
      const stock=known?def:null;
      const item={id:!o.gearId && stock?stock.id:id,slot:'extra',name:o.label.replace(/\.glb$/i,''),
        source:o.source||stock?.source||'本地导入',version:o.gearVersion||stock?.version||'1.0.0',
        anchor:o.anchor,material:o.material??stock?.material,description:o.description??stock?.description};
      add(item,o.id,{anchor:o.anchor,scale:o.scale,stretch:o.stretch,tint:o.tint,color:o.color,center:o.center,offset:s.offsets[o.id]||[0,0,0],rotation:s.angles[o.id]||[0,0,0]});
    }
  }
  return [...rows.values()].sort((a,b)=>[...Object.keys(wardrobe),'extra'].indexOf(a.slot)-[...Object.keys(wardrobe),'extra'].indexOf(b.slot));
}
