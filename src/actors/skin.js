import { tint } from '../core/math.js';

function createSkin(ctx) {
  const {
    material
  } = ctx.shapes;
  function bodyMaterial(s) {
    material('PM_Suit', s.suit, .49);
    material('PM_Panel', tint(s.suit, .72), .65);
    material('PM_Seam', tint(s.suit, .49), .6);
    material('PM_Skin', s.skin, .6);
    material('PM_Detail', tint(s.skin, .62), .58);
    material('PM_Eye', '#41332c', .31);
    material('PM_Sole', '#1d2734', .74);
    material('PM_Lip', tint(s.skin, .85, s.sex === 'F' ? [1.15, .655, .75] : [1.08, .842, .852]), .55);
    material('PM_Mouth', tint(s.skin, .61, [.87, .48, .5]), .55);
    material('PM_Gloss', tint(s.skin, .953, s.sex === 'F' ? [1.07, .766, .79] : [1.03, .84, .87]), .34);
    material('PM_Honey', '#956043', .29);
    material('PM_Liners', '#362328', .66);
    material('PM_Lid', tint(s.skin, .9, [1.03, .91, .95]), .61);
    material('PM_Sclera', '#f1ebe6', .41);
    material('PM_Pupil', '#18171b', .35);
    material('PM_Iris', '#75452d', .35);
    material('PM_Cuff', '#283541', .56);
    material('PM_Stitch', tint(s.suit, 1.35), .62);
    material('PM_Trim', '#d0af74', .48, .32);
  }
  return {
    bodyMaterial
  };
}

export { createSkin };
