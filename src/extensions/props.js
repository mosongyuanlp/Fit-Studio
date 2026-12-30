import { items } from '../equipment/registry.js';
import { Brow } from './items/Brow.js';
import { Wrist_L } from './items/Wrist_L.js';
import { fieldCase } from './items/fieldCase.js';
import { radio } from './items/radio.js';

const factories={Brow,Wrist_L,fieldCase,radio};
export const props = [
  ...items.filter(v=>v.slot==='extra').map(record=>{
    const id=record.id.split('.')[1],draw=factories[record.model.base];
    if(record.model.kind==='factory' && !draw)throw Error('没有挂件生成器 · '+record.id);
    return {id,label:record.name,anchor:record.anchor,offset:record.defaults.offset,record,draw};
  })
];
