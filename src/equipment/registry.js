import { gearRecords } from './records.js';
import { slots, validateItem } from './standard.js';
import { need } from '../io/mesh-reader.js';

export function registerItems(records){
  const itemsById=Object.create(null), wardrobe={}, routes=Object.create(null);
  for(const [slot,title] of Object.entries(slots)) if(slot!=='extra')wardrobe[slot]=[title,{}];
  const items=[...records].map(validateItem).sort((a,b)=>a.order-b.order);
  for(const rec of items){
    const {id,slot,name,compatibleMasks}=rec;
    need(!itemsById[id],'重复的装备编号 · '+id);
    itemsById[id]=rec;
    const key=id.split('.')[1];
    if(slot!=='extra')wardrobe[slot][1][key]=name;
    if(slot==='air'&&key!=='none')routes[key]=compatibleMasks;
  }
  for(const {slot,model,id,compatibleMasks} of items){
    if(slot!=='extra'){
      const original=itemsById[slot+'.'+model.base];
      need(original && original.model.base===model.base,'找不到基础款 · '+id);
      for(const mask of compatibleMasks)need(itemsById['mask.'+mask],'兼容面罩不存在 · '+mask);
    }
  }
  return {itemsById,items,wardrobe,routes};
}
const {itemsById,items,wardrobe,routes}=registerItems(gearRecords);
export { itemsById, items, wardrobe, routes };
export function modelKey(slot,key){
  return itemsById[slot+'.'+key]?.model.base || key;
}
export function rigSettings(s){
  const kit={...s.kit};
  let changed=false;
  for(const slot of Object.keys(wardrobe)){
    const key=modelKey(slot,kit[slot]);
    if(key!==kit[slot]){changed=true;kit[slot]=key}
  }
  return changed?{...s,kit,variants:s.kit}:s;
}
const colorKeys={hands:'gloveColor',feet:'bootColor'};
export function hoodColor(s){
  return modelKey('upper',s.kit.upper)==='haz' && !s.kit.hoodOverride ? s.suit : s.kit.rubber;
}
export function maskColor(s){
  const base=modelKey('mask',s.kit.mask),rec=itemsById['mask.'+base],key='kit.'+base+'Body';
  return rec?.parameters.includes(key)?parameterValue(s,rec,key):s.color;
}
export function setMaskColor(s,value){
  const base=modelKey('mask',s.kit.mask),key=base+'Body';
  if(itemsById['mask.'+base]?.parameters.includes('kit.'+key))s.kit[key]=value;
  else s.color=value;
}
export function setHoodColor(s,value){
  const c=s.kit;
  // Old saves shared this swatch. Resolve inherited colors before overwriting it.
  c.gloveColor??=c.rubber;
  c.bootColor??=c.rubber;
  c.rubber=value;
  c.hoodOverride=true;
}
export function parameterValue(s,rec,key){
  if(rec.slot==='mask'&&key.startsWith('kit.'))return s.kit[key.slice(4)]??rec.defaults[key];
  if(key==='kit.rubber' && rec.slot==='head')return hoodColor(s);
  if(key==='kit.rubber' && colorKeys[rec.slot])return s.kit[colorKeys[rec.slot]]??s.kit.rubber;
  return key.startsWith('kit.')?s.kit[key.slice(4)]:s[key];
}
export function applyDefaults(s,rec){
  for(const [key,value] of Object.entries(rec.defaults)){
    if(key==='kit.rubber' && rec.slot==='head')setHoodColor(s,value);
    else if(key==='kit.rubber' && colorKeys[rec.slot])s.kit[colorKeys[rec.slot]]=value;
    else if(key.startsWith('kit.'))s.kit[key.slice(4)]=value;
    else s[key]=value;
  }
}
