import { I, O, X, Y, orient, rot, tau } from '../../core/math.js';

export function Wrist_L({box,cyl,ring,local,material}) {
  material('LED','#9de0e8',.18,.21);
  ring('Carbon', [0, 0, 0], 33, 5, 26, Y);
  for (let i of [-1, 1]) ring('Edge', O.map((v, j) => j === 1 ? i * 10 : v), 33.49, 1, 1.2, Y);
  local([29, 0, 0], orient(X), () => {
    box('BlackRubber', O, [48, 46, 15], 4, .65);
    cyl('Metal', [0, 0, 8], 23, 5);
    ring('Grille', [0, 0, 11], 22.7, 4, 5);
    cyl('PortBlack', [0, 0, 12], 19.8, 2);
    for (let i = 0; i < 12; i++) local([0, 0, 13], rot(0, 0, tau * i / 12), () => box(i % 3 ? 'White' : 'Orange', [0, 16, .3], [1.28, 3.56, 1], .21));
    for (let [i, len] of [[-.89, 12], [.23, 15]]) local([0, 0, 14], rot(0, 0, i), () => box('White', [0, len / 2, .2], [1.5, len, 1], .4));
    cyl('Orange', [0, 0, 15], 1.94, 1);
    cyl('Orange', [24, 0, 6], 4, 5, X);
  });
}
