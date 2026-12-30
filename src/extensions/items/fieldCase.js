import { O, X, Y } from '../../core/math.js';

export function fieldCase({box, cyl}) {
  box('Graphite', [0,-157,0], [126,213,324], 14,.32);
  box('Frame', [0,-157,0], [10,218,327], 4,.28);
  for(const z of [-124,-86,86,124]) box('Carbon',[0,-157,z],[134,221,15],4);
  for(const z of [-60,60]) box('BlackRubber',[0,-29,z],[24,64,19],6);
  box('Carbon', O, [25,20,136],5);
  for(const x of [-65,65]){
    box('Orange',[x,-147,0],[3,59,136],1);
    box('Frame',[x,-147,0],[6,20,107],1);
    for(const z of [-115,115])cyl('Metal',[x,-201,z],4,9,X);
  }
}
