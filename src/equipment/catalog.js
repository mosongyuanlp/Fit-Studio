import { defaults, defaultsKit } from '../core/defaults.js';
import { setSeparation } from './inspection.js';

import { wardrobe, routes, modelKey, rigSettings, itemsById, applyDefaults } from './registry.js';
const looks = {
  daily: ['日常', 'tee', 'cargo', 'none', 'none', 'none', 'none', 'none', 'boots', '#407683', '#303e52', '#ffbf6a', '#e8b1b6'],
  fit: ['运动', 'active', 'active', 'none', 'none', 'none', 'none', 'none', 'boots', '#285469', '#24384d', '#80dccc', '#efb8bc'],
  snorkel: ['浮潜', 'wet', 'wet', 'none', 'sakura', 'snorkel', 'none', 'none', 'fins', '#293243', '#293243', '#e7a3a9', '#ee9aa8'],
  dive: ['水肺', 'wet', 'wet', 'none', 'sakura', 'sas', 'bcd', 'neoprene', 'fins', '#212e42', '#212e42', '#54c9d4', '#eca5b6'],
  ocean: ['全面潜水', 'dry', 'dry', 'hood', 'ocean', 'full', 'bcd', 'neoprene', 'fins', '#b34a32', '#252935', '#eeb357', '#e8a836'],
  rescue: ['空气呼吸器', 'jacket', 'cargo', 'none', 'pro', 'ldv', 'scba', 'neoprene', 'high', '#3b5156', '#373f48', '#ffb12e', '#f5b137'],
  chemical: ['防化', 'haz', 'haz', 'hood', 'pro', 'filter', 'none', 'rubber', 'high', '#f0ac20', '#f0ac20', '#272d35', '#efb64e'],
  gloss: ['胶衣', 'latex', 'latex', 'none', 'none', 'none', 'none', 'rubber', 'high', '#4e293b', '#4e293b', '#d59d81', '#dc6e94']
};
function syncMode(s) {
  let c = rigSettings(s).kit;
  s.mode = c.mask === 'pro' ? c.air === 'ldv' ? s.mode === 'loose' ? 'loose' : 'scba' : c.air === 'filter' ? 'filter' : 'bare' : c.pack === 'scba' ? 'pack' : 'none';
  if(s.separation)setSeparation(s,s.separation);
}
function legacyKit(s, mode) {
  let c = s.kit;
  c.mask = ['none', 'pack'].includes(mode) ? 'none' : 'pro';
  c.pack = ['pack', 'scba', 'loose'].includes(mode) ? 'scba' : 'none';
  c.air = mode === 'filter' ? 'filter' : ['scba', 'loose', 'pack'].includes(mode) ? 'ldv' : 'none';
  s.mode = mode;
  if(s.separation)setSeparation(s,s.separation);
}
function wearLook(s, key) {
  delete s.separation;
  let [name, upper, lower, head, mask, air, pack, hands, feet, top, pants, trim, equip] = looks[key];
  s.kit = {
    ...defaultsKit(),
    upper,
    lower,
    head,
    mask,
    air,
    pack,
    hands,
    feet,
    pants,
    trim,
    equip
  };
  s.suit = top;
  s.color = key === 'chemical' ? '#23252b' : '#ffb125';
  s.guide = true;
  s.grip = false;
  s.mode = 'none';
  s.showHose = true;
  s.showStrap = true;
  for (let k of ['fitX', 'fitY', 'fitZ', 'packSize']) s[k] = 100;
  for (let k of ['waist', 'shoulder', 'hoseDrop']) s[k] = 0;
  for (let k of ['offsets', 'angles']) for (let id in s[k]) if (!/^(Extra|Hair)/.test(id)) delete s[k][id];
  syncMode(s);
  return s;
}
function matches(air,mask) {
  return routes[air]?.some(id=>id===mask||id===modelKey('mask',mask));
}
export function fitAttachment(s,o,record,identity) {
  const d=record.defaults;
  Object.assign(o,identity??{gearId:record.id,source:record.source,gearVersion:record.version,license:record.license},
    {center:d.center,scale:d.scale,stretch:[...d.stretch]});
  for(const key of ['material','description'])if(record[key])o[key]=record[key];
  s.offsets[o.id]=record.id==='extra.Brow' && !['pack','none'].includes(s.mode)?[0,24,13]:[...d.offset];
  s.angles[o.id]=[...d.rotation];
}
function wearPiece(s, k, v) {
  let c = s.kit,
    other = '',
    drop = ids => {
      for (let id of ids) {
        delete s.offsets[id];
        delete s.angles[id];
      }
    };
  if (!Object.hasOwn(wardrobe, k) || !Object.hasOwn(wardrobe[k][1], v)) return '';
  c[k] = v;
  if (k === 'mask') {
    drop(['HEAD_PM','Cartridge_L','Cartridge_R','Divator_Valve','Gas_Canister']);
    s.fitX = s.fitY = s.fitZ = 100;
    if (c.air !== 'none' && !matches(c.air,v)) {
      c.air = 'none';
      other = '已移除不匹配的面部配件';
    }
  }
  if (k === 'air' && v !== 'none' && !matches(v,c.mask)) {
    c.mask = routes[v][0];
    other = c.mask === 'none' ? '已为呼吸配件留出口部空间' : '已配套换上' + wardrobe.mask[1][c.mask];
    drop(['HEAD_PM']);
    s.fitX = s.fitY = s.fitZ = 100;
  }
  if (k === 'pack') {
    drop(['BACK_SCBA']);
    s.packSize = 100;
  }
  if (['air', 'mask'].includes(k)) {
    s.mode = 'none';
    s.grip = false;
    drop(['LDV', 'FILTER', 'Primary']);
  }
  const rec=itemsById[k+'.'+v];
  if(rec && rec.model.base!==v)applyDefaults(s,rec);
  syncMode(s);
  return other;
}
function equipmentPresent(s) {
  return s.kit.mask !== 'none' || s.kit.air !== 'none' || s.kit.pack !== 'none';
}
function startStudio() {
  return wearLook(defaults(), 'fit');
}

export { wardrobe, syncMode, legacyKit, equipmentPresent, startStudio, looks, wearLook, wearPiece, matches };
