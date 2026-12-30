import { O, X, Y } from '../../core/math.js';

export function radio({box, cyl, material}) {
  material('Display', '#8ac6a6', .22);
  box('Carbon', [0,0,8], [54,108,31], 5, .43);
  box('Graphite', [0,4,24], [48,90,8], 3);
  box('Display', [0,30,29], [38,17,2], 1);
  for (let i=-2; i<=2; i++) box('PortBlack',[0,i*5+4,29],[34,2,2],.7);
  for(let x of [-13,0,13]) for(let y of [-18,-32])
    box('Edge',[x,y,29],[10,8,3],1);
  box('Orange', [-27,19,10], [6,24,15], 2);
  cyl('Carbon',[-16,93,6],4,87,Y);
  cyl('Frame',[-16,57,6],7,15,Y);
  cyl('Orange',[12,57,9],8,14,Y);
}
