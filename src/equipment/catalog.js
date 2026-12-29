import { equipmentEntries } from './items/index.js';
import { defaults, defaultsKit } from '../core/defaults.js';

// Derive all wardrobe labels and compatibility from the individual entries.
const wardrobe = {};
for(const item of equipmentEntries){
  if(item.slot==='prop')continue;
  (wardrobe[item.slot]??=[item.category,{}])[1][item.key]=item.label;
}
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
const routes=Object.fromEntries(equipmentEntries.filter(e=>e.slot==='air'&&e.compatibility.mask).map(e=>[e.key,e.compatibility.mask]));
function syncMode(s) {
  let c = s.kit;
  s.mode = c.mask === 'pro' ? c.air === 'ldv' ? s.mode === 'loose' ? 'loose' : 'scba' : c.air === 'filter' ? 'filter' : 'bare' : c.pack === 'scba' ? 'pack' : 'none';
}
function legacyKit(s, mode) {
  let c = s.kit;
  c.mask = ['none', 'pack'].includes(mode) ? 'none' : 'pro';
  c.pack = ['pack', 'scba', 'loose'].includes(mode) ? 'scba' : 'none';
  c.air = mode === 'filter' ? 'filter' : ['scba', 'loose', 'pack'].includes(mode) ? 'ldv' : 'none';
  s.mode = mode;
}
function wearLook(s, key) {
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
    drop(['HEAD_PM']);
    s.fitX = s.fitY = s.fitZ = 100;
    if (c.air !== 'none' && !routes[c.air].includes(v)) {
      c.air = 'none';
      other = '已移除不匹配的面部配件';
    }
  }
  if (k === 'air' && v !== 'none' && !routes[v].includes(c.mask)) {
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
  syncMode(s);
  return other;
}
function equipmentPresent(s) {
  return s.kit.mask !== 'none' || s.kit.air !== 'none' || s.kit.pack !== 'none';
}
function startStudio() {
  return wearLook(defaults(), 'fit');
}

export { wardrobe, syncMode, legacyKit, equipmentPresent, startStudio, looks, wearLook, wearPiece };
