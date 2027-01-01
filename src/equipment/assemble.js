import { PI, rot } from '../core/math.js';
import { gasMasks } from './standard.js';
import { gasMask } from './gas-mask.js';

function createEquipment(ctx) {
  const gasMeshes = {};
  const {
    material,
    pivot,
    use
  } = ctx.shapes;
  const {
    garmentColors
  } = ctx.clothes;
  const {
    face,
    ports,
    refineChin,
    regulator,
    straps
  } = ctx.respirator;
  const {
    diveMask,
    scubaHose,
    scubaPack
  } = ctx.dive;
  const {
    backpack,
    supply
  } = ctx.pack;
  function makeEquipment(s, mask, pack) {
    const k = s.kit;
    material('EQ', k.equip, .347, .066);
    material('SoftCupHose', '#e7e2db', .38);
    material('DiveMetal', k.tank, .263, .615);
    if (!ctx.mats.Inlay) garmentColors(s);
    if (k.mask === 'pro') {
      face(mask);
      refineChin(s);
      if (s.showStrap) straps(mask);
      ports(mask, s);
    } else if(gasMasks.includes(k.mask)) gasMask(ctx,mask,s,gasMeshes[k.mask] ??= {});
    else diveMask(s, mask);
    if (k.pack === 'scba') {
      backpack(pack, s);
      if (s.mode === 'pack' && k.air === 'ldv' && !ctx.roots.ldv) {
        ctx.roots.ldv = use(pivot('LDV', pack, [-138, -139, 278], rot(0, -.26, PI), '悬挂调节器', 'attach'));
        regulator(1);
      }
      if (s.showHose && ctx.roots.ldv) supply(s);
    }
    if (k.pack === 'bcd') {
      scubaPack(pack, s);
      scubaHose(s);
    }
  }
  return {
    makeEquipment
  };
}

export { createEquipment };
