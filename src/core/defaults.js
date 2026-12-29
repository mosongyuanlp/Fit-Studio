import { measurements, shapeDefaults } from '../actors/measurements.js';

const defaultsKit = () => ({
  upper: 'active',
  lower: 'active',
  head: 'none',
  mask: 'none',
  air: 'none',
  pack: 'none',
  hands: 'none',
  feet: 'boots',
  color: '#137b84',
  pants: '#263345',
  trim: '#64e4df',
  equip: '#e8b1b6',
  rubber: '#252c39',
  tank: '#ced6dc',
  stash: true
});
const hairBase = sex => ({
  style: sex === 'F' ? 'wave' : 'sweep',
  color: '#392a29',
  volume: 54,
  length: 100,
  fringe: 0,
  part: 0,
  templeL: 0,
  templeR: 0,
  tie: 0,
  swing: 0,
  lift: 0,
  curl: 10,
  tuck: true,
  strap: 0
});
const bodyDefaults = () => ({
  sex: 'F',
  ...measurements('F'),
  kit: defaultsKit(),
  shape: shapeDefaults(),
  locks: {},
  lower: initialChin(),
  hair: hairBase('F'),
  skin: '#e3b097',
  suit: '#25737d',
  stance: 'stand',
  joints: {},
  grip: false,
  tape: false,
  extras: []
});
const defaults = () => ({
  ...bodyDefaults(),
  color: '#ffb125',
  mode: 'scba',
  side: 1,
  glass: 21,
  tank: 'silver',
  fitX: 100,
  fitY: 100,
  fitZ: 100,
  packSize: 100,
  shoulder: 0,
  waist: 0,
  hoseDrop: 0,
  offsets: {},
  angles: {},
  guide: false,
  showStrap: true,
  showHose: true
});
const cuts = {
  wave: '偏分微卷',
  pony: '高马尾',
  bob: '齐颌波波头',
  long: '中分长发',
  bun: '盘发',
  sweep: '侧分短发',
  crop: '短碎发',
  none: '无发'
};
function fittedHair(s) {
  return !!(s.guide && s.hair?.style !== 'none' && s.hair?.tuck && (s.kit.mask !== 'none' || !['none', 'pack'].includes(s.mode)));
}
function strapSpace(s) {
  if (s.kit.head === 'hood') return (s.kit.upper === 'haz' ? 15 : 11) + s.hair.strap;
  return s.guide && s.hair?.style !== 'none' ? s.hair.strap + (fittedHair(s) ? 6.2 : 10.3) * s.hair.volume / 54 : 0;
}
const hairLimits = {
  volume: [16, 115],
  length: [50, 158],
  fringe: [-30, 23],
  part: [-26, 26],
  templeL: [-25, 45],
  templeR: [-25, 45],
  tie: [-50, 32],
  swing: [-65, 65],
  lift: [-45, 52],
  curl: [-30, 52],
  strap: [-6, 30]
};
// Corrections in millimetres, degrees and percent. These live in mask space.
const chinLimits = {
  gridWidth: ['格栅宽 %', 89, 111],
  gridUp: ['格栅升降', -3, 3],
  ventSize: ['阀罩大小 %', 92, 107],
  ventUp: ['阀体升降', -5, 4],
  ventOut: ['阀体前伸', -4, 5],
  ventPitch: ['阀体俯角 °', -10, 10]
};
const initialChin = () => ({
  gridWidth: 100,
  gridUp: 0,
  ventSize: 100,
  ventUp: 0,
  ventOut: 0,
  ventPitch: 0
});

export { defaultsKit, defaults, fittedHair, strapSpace, initialChin, chinLimits, hairBase, cuts, hairLimits };
