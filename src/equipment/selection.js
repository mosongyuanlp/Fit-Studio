import { equipmentEntries } from './items/index.js';

// Reference selection uses the same stable entry keys shown in the wardrobe.
export function wornEntries(actors) {
  const found=new Map();
  for(const actor of actors) {
    for(const entry of equipmentEntries) {
      if(!entry.empty && entry.slot!=='prop' && actor.state.kit[entry.slot]===entry.key){
        if(!found.has(entry.id)){
          const st=actor.state,c=st.kit;
          const parameters={upper:{color:st.suit,trim:c.trim},lower:{color:c.pants,trim:c.trim},head:{color:st.suit},mask:{color:st.color,fitPercent:[st.fitX,st.fitY,st.fitZ],showStrap:st.showStrap},air:{showHose:st.showHose,side:st.side},pack:{sizePercent:st.packSize,tank:st.tank},hands:{color:c.rubber},feet:{color:c.rubber}}[entry.slot];
          found.set(entry.id,{...entry,actorId:actor.id,parameters});
        }
      }
    }
    for(const item of actor.state.extras.filter(o=>o.visible)) {
      const builtIn=equipmentEntries.find(e=>e.slot==='prop'&&item.label===e.label+'.glb');
      const id=item.gearId?item.gearId+'@'+item.gearRevision:builtIn?.id||'attachment.'+item.asset;
      if(!found.has(id))found.set(id,{...(builtIn||{id,slot:'prop',label:item.label,source:{type:'embedded',asset:item.asset},anchors:[item.anchor],revision:item.gearRevision}),
        actorId:actor.id,instance:item.id,parameters:{scale:item.scale,stretch:item.stretch,anchor:item.anchor}});
    }
  }
  return [...found.values()];
}
function under(n,root){for(let p=n;p;p=p.up)if(p.name===root)return true;return false}
export function entryPart(entry,n,key) {
  if(n.measure||n.name==='FIT_ONLY')return false;
  if(entry.instance)return under(n,entry.instance);
  const s=entry.selection;
  if(!s)return false;
  if(s.root){
    if(entry.slot==='air'&&entry.key==='ldv'&&n.name==='LP_HOSE')return true;
    if(entry.slot==='air'&&['sas','full'].includes(entry.key)&&n.name==='Flex_Primary')return true;
    return under(n,s.root)&&!(s.excludeRoots||[]).some(r=>under(n,r));
  }
  if(!(s.prefixes||[]).some(p=>p.endsWith('_')?n.name.startsWith(p):n.name===p))return false;
  if(s.materials&&!s.materials.includes(key))return false;
  if(s.exclude?.includes(key))return false;
  if(s.kneeMat&&n.name.startsWith('Knee_')&&key!==s.kneeMat)return false;
  return true;
}
export function isolatedEntry(layer,entry){
  // Keep parent transforms, copy only matching mesh data; do not mutate live geometry.
  const nodes=[];
  for(const n of layer.model.nodes){
    const data=Object.fromEntries(Object.entries(n.data).filter(([key])=>entryPart(entry,n,key)));
    if(Object.keys(data).length)nodes.push({...n,data});
  }
  return {...layer,model:{...layer.model,nodes}};
}
export function equipmentList(actors){
  return {format:'fit-equipment-list',version:1,entries:wornEntries(actors).map(({selection,empty,...entry})=>entry)};
}
