import { NECK_RANGE } from './neck.js';
import { PI, abs, clamp, cos, hypot, max, min, round, sin, sub, tau } from '../core/math.js';

const shapeDefaults = () => ({
  neckDelta: NECK_RANGE.initial,
  rib: 0,
  seat: 0,
  level: 0,
  gap: 0,
  round: 100
});
const chestBase = s => clamp(Math.round((autoFigure(s).bust - (s.sex === 'F' ? 11 : 6) + s.shape.rib) * 10) / 10, 51, 149);
const hipBase = s => clamp(Math.round((autoFigure(s).hips - 7 + s.shape.seat) * 10) / 10, 57, 153);
function bounds(s, key) {
  const [, l, h] = measureList[key];
  if (key === 'bust') return [max(l, chestBase(s) + 1), min(h, chestBase(s) + (s.sex === 'F' ? 41 : 37))];
  if (key === 'hips') return [max(l, hipBase(s) + .5), min(h, hipBase(s) + 36)];
  return [l, h];
}
function syncAnatomy(s) {
  for (let [k, r, base, lo, hi] of [['bust', 'rib', chestBase, 1, s.sex === 'F' ? 41 : 37], ['hips', 'seat', hipBase, .5, 36]]) {
    if (s.locks[k]) {
      let diff = s[k] - base(s);
      if (diff < lo || diff > hi) s.shape[r] = clamp(s.shape[r] + diff - clamp(diff, lo, hi), -32, 32);
    }
    s[k] = clamp(s[k], ...bounds(s, k));
  }
}
const measurements = sex => sex == 'F' ? {
  height: 168,
  weight: 57,
  bust: 88,
  waistCm: 68,
  hips: 94,
  shoulders: 39
} : {
  height: 180,
  weight: 76,
  bust: 101,
  waistCm: 82,
  hips: 99,
  shoulders: 45
};
const measureList = {
  height: ['身高', 145, 205, 'cm'],
  weight: ['体重', 38, 145, 'kg'],
  shoulders: ['肩宽', 30, 60, 'cm'],
  bust: ['胸围', 62, 153, 'cm'],
  waistCm: ['腰围', 46, 155, 'cm'],
  hips: ['臀围', 68, 158, 'cm']
};
const linkedKeys = ['shoulders', 'bust', 'waistCm', 'hips'];
const autoFigure = s => {
  let base = measurements(s.sex),
    len = s.height / base.height,
    m = clamp(s.weight / (base.weight * len ** 2), .52, 2.85),
    t = {};
  for (let [key, power, scale] of [['shoulders', .126, .75], ['bust', .365, .72], ['waistCm', .519, .71], ['hips', .322, .71]]) {
    let [, a, b] = measureList[key];
    t[key] = clamp(round(base[key] * len ** scale * m ** power), a, b);
  }
  return t;
};
function linkFigure(s) {
  let auto = autoFigure(s);
  for (let key of linkedKeys) if (!s.locks[key]) s[key] = auto[key];
  syncAnatomy(s);
}
function editFigure(s, key, val) {
  s[key] = clamp(val, ...bounds(s, key));
  if (linkedKeys.includes(key)) s.locks[key] = true;else linkFigure(s);
  syncAnatomy(s);
}
function circumference(pts) {
  return pts.reduce((a, v, i) => a + hypot(...sub(v, pts[(i + 1) % pts.length])), 0);
}
function fitSection(cm, aspect, y, cz, shape) {
  const xy = (w, a) => shape([w * sin(a), y, cz + aspect * w * cos(a)], cos(a));
  let w = cm * 10 / (PI * (1 + aspect)),
    points;
  for (let n = 0; n < 7; n++) {
    points = Array.from({
      length: 128
    }, (_, i) => xy(w, tau * i / 128));
    let r = cm * 10 / circumference(points);
    if (abs(r - 1) < .000001) break;
    w *= r;
  }
  return {
    x: w,
    z: aspect * w,
    points
  };
}
const fineShape = {
  rib: ['胸廓调整 cm', -32, 32],
  level: ['胸线高度 mm', -19, 19],
  gap: ['前胸间距 mm', -19, 22],
  round: ['饱满度 %', 76, 140],
  seat: ['骨盆调整 cm', -28, 28]
};

export { measurements, shapeDefaults, autoFigure, chestBase, hipBase, fitSection, circumference, measureList, linkedKeys, fineShape, linkFigure, syncAnatomy, bounds, editFigure };
