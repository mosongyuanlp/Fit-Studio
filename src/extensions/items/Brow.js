import { I, O, X, Y, orient, rot, tau } from '../../core/math.js';

export function Brow({box,cyl,ring,local,material}) {
  material('LED','#9de0e8',.18,.21);
  box('Carbon', [0, 0, 4], [78, 38, 12], 2.54, .45);
  box('Grille', [0, 0, 13], [71, 34, 15], 2.2, .38);
  for (let a of [-1, 1]) local([a * 24, 0, 21], I, () => {
    box('Edge', O, [17, 26, 6], 1.23);
    for (let i of [-1, 0, 1]) box('LED', [0, i * 6, 4], [11, 4, 3], 1);
  });
  cyl('BlackRubber', [0, 0, 23], 18, 13);
  ring('Gold', [0, 0, 27], 17.9, 1.54, 5);
  cyl('Metal', [0, 0, 28], 15, 4);
  ring('Frame', [0, 0, 30], 15.6, 2.3, 3);
  cyl('LED', [0, 0, 30], 12.9, 2);
  cyl('White', [0, 0, 31.3], 7, 1);
  for (let i of [-1, 1]) cyl(i > 0 ? 'Orange' : 'BlackRubber', [9 * i, 17, 11], 5.68, 5, Y);
}
