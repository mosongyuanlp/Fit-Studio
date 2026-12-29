import { prop_radio } from '../equipment/items/prop_radio.js';
import { prop_fieldCase } from '../equipment/items/prop_fieldCase.js';
import { X, Y, O } from '../core/math.js';

// Model in local millimetres. The origin meets the named attachment point.
// Generated geometry passes through the same mesh loader as an imported GLB.
export const props = [
  {
    id:prop_radio.key,label:prop_radio.label,anchor:prop_radio.anchors[0],offset:prop_radio.defaults.offset,
    draw({box, cyl, material}) {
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
  },
  {
    id: 'fieldCase', label: '手提设备箱', anchor: 'Hand_R', offset: [-20,-15,-15],
    draw({box, cyl}) {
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
  }
];
