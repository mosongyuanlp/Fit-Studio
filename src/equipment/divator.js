import { I, O, X, Y, Z, abs, add, clamp, cos, cross, curve, max, mix, mul, mv, norm, orient, rot, sample, sin, tau, tint } from '../core/math.js';
import { strapSpace } from '../core/defaults.js';
import { itemsById, maskColor, parameterValue } from './registry.js';

// Mask coordinates in mm. The valve sits across the chin with the inlet on
// the wearer's left. Its pivot is also the rigid endpoint of the BCD hose.
export const divatorInlet = [44, 0, 0];

export function divator(ctx, parent, s) {
  const { group, use, material } = ctx.shapes;
  const root = group('Divator', parent);
  const body = maskColor(s);
  material('DivatorFrame', parameterValue(s, itemsById['mask.divator'], 'kit.divatorFrame'), .39, .04);
  material('Mask_Elastomer', body, .43);
  material('DivatorLip', tint(body, .76), .46);
  material('DivatorCup', '#454a50', .34);
  material('DivatorSteel', '#ddd8c8', .26, .68);
  material('DivatorReturn', '#9cb5c8', .19, .18, s.glass/80);
  use(group('Divator_Skirt', root));
  windowAndSkirt(ctx, root);
  use(group('Divator_OralNasal', root));
  innerMask(ctx.shapes);
  use(group('Divator_Connector', root));
  connector(ctx.shapes);
  if (s.showStrap) harness(ctx, root, s);
  const valve = use(ctx.shapes.pivot('Divator_Valve', root, [0, -120, 139], I, 'DIVATOR 呼吸阀', 'dive'));
  breathingValve(ctx.shapes);
  return valve;
}

function windowAndSkirt(ctx, root) {
  const { grid, pipe, group, use, box, label, local, bolt } = ctx.shapes;
  // Clockwise half sections share landmarks at the temples, cheeks and chin.
  // The flat front meets a swept-back clear wall before the clamping band.
  const contour = row => sample(ctx.respirator.mirror(row), 4, true);
  const front = contour([[0,44],[24,44],[47,44],[65,43],[72,42],[75,39],[76,32],[76,15],
    [76,-9],[76,-34],[75,-45],[72,-50],[65,-52],[49,-53],[29,-54],[9.5,-54],[0,-54]]);
  const seat = contour([[0,50,109],[24,49,106],[46,46,97],[63,42,83],[73,38,68],[77,33,57],[78,26,53],[78,12,52],
    [78,-9,52],[78,-32,53],[77,-46,56],[74,-53,62],[66,-56,80],[52,-56,100],[32,-56,120],[14,-56,130],[0,-56,133]]);
  const rim = contour([[0,63,97],[24,62,94],[47,59,85],[65,55,70],[78,49,54],[83,40,45],[84,28,41],[84,12,40],
    [84,-9,40],[84,-34,41],[83,-51,44],[79,-63,52],[70,-69,70],[54,-70,96],[34,-70,117],[15,-70,128],[0,-70,131]]);
  const shoulder = contour([[0,70,88],[23,69,84],[46,65,73],[64,59,59],[76,50,43],[82,39,34],[83,27,30],[84,11,29],
    [84,-11,29],[82,-37,30],[78,-56,35],[71,-72,45],[60,-87,64],[48,-98,91],[33,-104,114],[16,-105,127],[0,-105,131]]);
  const fold = contour([[0,69,76],[22,68,72],[43,64,62],[60,56,47],[72,44,33],[78,34,23],[80,22,19],[80,8,18],
    [79,-15,18],[76,-40,21],[70,-60,26],[63,-80,36],[53,-99,54],[43,-114,75],[30,-125,94],[16,-130,106],[0,-132,112]]);
  const seal = contour([[0,60,72],[20,59,68],[39,54,59],[55,47,46],[66,35,32],[71,27,23],[73,17,20],[73,5,18],
    [72,-15,18],[69,-36,21],[64,-55,26],[57,-72,32],[48,-88,42],[37,-102,55],[25,-110,65],[13,-113,72],[0,-114,74]]);
  const n = rim.length;
  // Leave room for the raised edging of the drysuit hood at the jaw.
  if (ctx.settings.kit.head==='hood') {
    for (const row of [shoulder,fold,seal]) for (const p of row) {
      const k=clamp((-p[1]-53)/38,0,1);
      p[0]*=1+.10*k;
      p[1]-=5*k;
      p[2]+=4*k;
    }
  }
  const wall = (m, rows, steps, loop = false) => {
    const lines = rim.map((_,i) => rows.map(row => row[i]));
    grid(m, n, steps, (u,v,i) => curve(lines[i],v,loop), true, loop);
  };
  const inset = row => row.map(([x,y,z]) => [x*.965, (y+22)*.967-22, z+1.2]);
  // Return along the inside to leave a real, open face seal in rear views.
  wall('Mask_Elastomer', [rim,shoulder,fold,seal,inset(seal),inset(fold),inset(shoulder),inset(rim)], 24, true);
  pipe('DivatorLip', seal, 2.8, 10, true);
  pipe('Mask_Elastomer', fold, 1.55, 8, true);

  use(group('Divator_Frame',root));
  const section = (t,depth) => seat.map((p,i) => add(mix(p,rim[i],t),[0,0,depth]));
  wall('DivatorFrame', [section(0,0),section(.06,2),section(.32,2.2),section(.91,2.1),
    section(1.04,.6),section(1.06,-2),section(1,-4),section(.42,-4),section(0,-3)], 18, true);
  pipe('DivatorLip', section(-.065,-2), 1.6, 9, true);
  for (const a of [-1,1]) local([a*83,-10,45],orient([a,0,.16]),()=>{
    box('DivatorFrame',O,[15,20,4],1.3);
    box('Carbon',[0,0,2],[15,1.1,1],.24);
    bolt([0,4.6,2],2.1);
  });
  local([0,-63.3,134.2],rot(.13,0,0),()=>{
    box('DivatorSteel',O,[29,6.8,1.5],.53);
    label('PortBlack','DIVATOR',[0,0,.86],3.14,.06);
  });

  use(group('Divator_Visor',root));
  // The raised central prism and the two cheek bulges are part of the same
  // transparent surface. Avoid a second pane of glass over the eyes.
  const wing = t => 3.5*t+12.5*sin(t*tau/2);
  function lens(x,y) {
    const t = clamp((11-y)/65,0,1), w=6+3.5*t;
    const ridge = clamp(1-(abs(x)-w)/max(.01,wing(t)),0,1);
    const cheek = 6*clamp((-y-7)/47,0,1)*max(0,1-((abs(x)-35)/29)**2);
    return [x,y,117-.07*y-.00021*x*x+cheek*(1-ridge)+13*t*ridge];
  }
  // Align both folds of the nose prism with the mesh to keep glass highlights
  // continuous. The lower corners and the whole upper pane remain unchanged.
  const pane=([x,y],v)=>{
    const side=Math.sign(x), r=abs(x);
    let width=r*v+clamp(r/9.5,0,1)*6*(1-v);
    if (y<11 && r>9.5 && r<65) {
      const k=r<29?(r-9.5)/19.5:(65-r)/36;
      width+=k*(wing(v)-19.5*v);
    }
    return lens(side*width,11+(y-11)*v);
  };
  const edge=front.map(p=>pane(p,1));
  grid('Visor',n,32,(u,v,i)=>pane(front[i],v));
  grid('DivatorReturn',n,3,(u,v,i)=>mix(edge[i],seat[i],v));
  pipe('GlassEdge',edge,1.34,10,true);
  pipe('GlassEdge',seat,1.2,9,true);
  for (const a of [-1,1]) {
    for (const y of [-37,26]) box('GlassEdge',[a*76,y,116-.07*y],[2.6,8,2.8],.64);
    const line=points=>pipe('GlassEdge',sample(points,5).map(([x,y])=>lens(a*x,y)),.85,8);
    line([[6,11],[7,-9],[8,-29],[9.4,-53]]);
    pipe('GlassEdge',Array.from({length:33},(_,i)=>pane([a*29,-54],i/32)),.85,8);
    line([[21.2,-17],[35,-21],[49,-31],[58,-42],[62,-52]]);
  }
  pipe('GlassEdge',[lens(-6,11),lens(6,11)],.92,9);
}

function innerMask({ grid, pipe, cyl, ring, local, box }) {
  // The cup is open towards the face. Roll its edge back around the inside.
  const rows=sample([[-107,0,0,97],[-100,16,12,94],[-91,30,24,91],[-72,46,32,86],
    [-54,53,32,84],[-36,44,29,84],[-23,27,22,89],[-13,16,16,95],[0,10,12,94],[8,5,7,90],[10,0,0,89]],4);
  const cup=([y,rx,rz,z],t,d=0)=>{
    const angle=t*2.02;
    return [sin(angle)*max(0,rx-d),y,z+cos(angle)*max(0,rz-d)];
  };
  const steps=32;
  grid('DivatorCup',2*(steps+1),rows.length-1,(u,v,i,j)=>
    i<=steps ? cup(rows[j],2*i/steps-1) : cup(rows[j],1-2*(i-steps-1)/steps,2.5));
  pipe('Graphite',rows.map(r=>cup(r,1)).concat(rows.slice(1,-1).reverse().map(r=>cup(r,-1))),2.35,9,true);
  local([0,-80,111],orient([0,.26,-1]),()=>{
    ring('Graphite',O,14,3,7,Z,26);
    cyl('PortBlack',[0,0,2],11,2,Z,.5,24);
    for(const x of [-8,-4,0,4,8])box('Graphite',[x,0,4],[1.6,23-abs(x),1.7],.35);
  });
  for (const a of [-1,1]) {
    local([a*36,-36,103],orient([a*.54,.56,.7]),()=>{
      cyl('Graphite',O,11,4,Z,.55,24);
      ring('Edge',[0,0,2],10,1.2,1.4,Z,24);
      cyl('BlackRubber',[0,0,2.8],8,1,Z,.25,20);
    });
  }
  box('BlackRubber',[0,-1,108],[14,19,8],1.8);
  cyl('DivatorSteel',[0,5,114],4.4,3,Z,.45,24);
  cyl('Polished',[0,5,115.6],2.45,.5,Z,.17,16);
}

function connector({ lathe, ring, box, cyl, local, ribs }) {
  // Oval communication cover above the lower valve coupling.
  local([0,-100,128],rot(.23,0,0),()=>{
    lathe('Mask_Elastomer',O,[[0,-18],[29,-16,31],[31,-3,35],[30,4,34],[27,6,31],[0,6]],52);
    ring('DivatorLip',[0,-14,5],20,4,6);
    cyl('Carbon',[0,-14,8],17,5);
    lathe('DivatorLip',[0,5,5],[[0,0],[29,0,26],[29,3,26],[27,5,24],[0,5]],48);
    lathe('Graphite',[0,5,9],[[0,-1],[27.8,0,25],[27.5,3,24],[25,4,22],[0,4]],48);
    box('Carbon',[0,-4,12],[51,17,4],2);
    box('Frame',[0,23,12],[8,18,5],1.2);
    for(const x of [-19,19]) local([x,1,14],I,()=>{
      cyl('PortBlack',O,4.4,2,Z,.4,20);
      cyl('DivatorSteel',[0,0,2.5],3.3,6,Z,.38,18);
      ribs('Metal',3.25,3.6,3,10,.49,.48);
    });
  });
}

function breathingValve({ lathe, cyl, ring, local, box, ribs, bolt }) {
  lathe('Graphite',O,[[0,-51],[17,-51],[17,-43],[16,-40],[16,26],[14,31],[0,31]],36,X,.75);
  box('Carbon',[0,1,14.6],[58,10,3.5],1);
  box('Grille',[0,1,16.5],[52,6,1.5],.5);
  for(const x of [-20,14]) box('Carbon',[x,1,17.2],[1.2,6,1],.2);
  cyl('BlackRubber',[31,0,0],15,12,X,1,32);
  ring('Frame',[27,0,0],15.8,2.1,4,X,32);
  ring('Metal',[39,0,0],7.6,3.8,10,X,32);
  cyl('Dark',[38,0,0],4,2,X,.3,18);
  for(const x of [38,39.5,41,42.5])ring('DivatorSteel',[x,0,0],7.95,.7,.82,X,28);
  local([-43,12,1],orient([-.91,-.29,.31]),()=>{
    lathe('Carbon',O,[[0,-14],[19,-14],[24,-7],[30,-4],[32,1],[32,15],[0,15]],44);
    ring('Grille',[0,0,1],35,4,7);
    ribs('Frame',35,1,4.2,32,3.7,1.25);
    ring('PortBlack',[0,0,7],34,3,3);
    lathe('BlackRubber',O,[[32,8],[35.6,8],[37,10],[37.5,17],[36,21],[33,22],[32,21]],56,Z,1,true);
    lathe('Graphite',O,[[0,12],[31,12],[31,20],[29,24],[24,28],[19,29],[0,29]],56);
    for(let i=0;i<12;i++)local(O,rot(0,0,tau*i/12),()=>{
      local([0,27.2,25.5],rot(-.82,0,0),()=>cyl('Dark',O,1.48,1.1,Z,.2,12));
      if(i%2===0)local([0,28,24],rot(-.82,0,0),()=>box('Grille',[6,0,0],[2.1,10,2.2],.6));
    });
    ring('PortBlack',[0,0,29],21,4,3);
    ring('Cap',[0,0,30],19,6.3,4.5);
    cyl('Dark',[0,0,30],13,2);
    lathe('BlackRubber',O,[[0,30],[11.4,30],[11,32],[9,33],[6,33.8],[0,34]],32);
    bolt([0,-21,-9],2.4);
  });
}

function harness(ctx, root, s) {
  const { adjust, band, box, cyl, grid, group, use } = ctx.shapes;
  const lift=strapSpace(s), hood=s.kit.head==='hood';
  const cut=s.guide && !hood ? s.hair.style : 'none';
  const longHair=['long','wave','bob'].includes(cut);
  const full=hood||longHair;
  const temple=longHair&&s.sex==='M'?3.5:0;
  const jaw=cut==='long'||cut==='bob'?5:0;
  // With exposed tied hair, seat the pad below the knot and route the single
  // crown strap to one side. Keep all five original buckle and rig controls.
  const knot=cut==='bun'?51:cut==='pony'?36:0;
  const drop=knot?clamp(knot-12-s.hair.tie,0,48):0;
  const rear=adjust('DivatorRear',[0,24-drop,-104-lift-(hood?5:longHair?9:0)],root,'后脑固定片','strap');
  use(group('Rear',root,rear));
  const hub = sample(ctx.respirator.mirror([[0,36],[10,34],[15,22],[25,17],[37,16],
    [37,-3],[26,-6],[34,-18],[22,-30],[9,-19],[0,-16]]),4,true);
  const back=(x,y,z=0)=>[x,y,(hood ? .004 : .007)*x*x+.004*max(0,y)**2+z];
  const levels=[[0,1.7],[.3,1.7],[.65,1.7],[.96,1.7],[1,1.1],[1,-1.1],[.96,-1.7],[.65,-1.7],[.3,-1.7],[0,-1.7]];
  grid('BlackRubber',hub.length,levels.length-1,(u,v,i,j)=>{
    const [k,z]=levels[j];
    return back(hub[i][0]*k,hub[i][1]*k,z);
  });
  // +Y follows the strap away from the mask, +Z faces out of the buckle.
  function strap(id,title,anchor,clasp,direction,out,pass,tail,w,wide) {
    const y=norm(direction),x=norm(cross(y,out)),basis=[x,y,cross(x,y)];
    const toRoot=p=>add(clasp,mv(basis,p));
    use(group('Divator_Tab_'+id,root));
    band('Mask_Elastomer',[anchor,toRoot([0,-17,0]),toRoot([0,-5,0])],t=>w+4+13*(1-t)**2,4,x);
    use(group('Anchor_'+id,root,clasp,basis));
    box('DivatorSteel',[0,4,0],[w+5,22,2.8],1.1);
    for (const sign of [-1,1])box('Metal',[sign*(w/2+1.5),2,2],[2.4,17,6.6],.5);
    cyl('DivatorSteel',[0,2,4],1.48,w+8,X,.35,12);
    box('Graphite',[0,1,4],[w,12,4],.9);
    for(let i=-3;i<=5;i+=2)box('BlackRubber',[0,i,6],[w-1,1.2,1.6],.32);
    box('DivatorSteel',[0,11,5],[w+5,8,2.5],1);
    band('BlackRubber',[[0,6,2],[0,16,4],[0,26,7],[0,36,10]],w-1,2.4,X,3);
    for(let i=18;i<36;i+=3)box('Graphite',[0,i,.3*i+.6],[w-2,1.4,1.3],.24);
    const hook='Divator'+id;
    const mid=adjust(hook,pass,root,title,'strap');
    const path=[toRoot([0,1,-1]),toRoot([0,16,-1.4]),mid,...tail.map(p=>add(rear,p))];
    use(group('Strap_'+id,root,O,I,{hook,target:'Rear'}));
    ctx.track=(p,v)=>{
      const t=v*(path.length-1);
      return [max(0,1-abs(t-2)),clamp(t-2,0,1)];
    };
    band('BlackRubber',path,t=>w-1+4*t**5,3,wide,7);
    ctx.track=null;
  }
  const crown=knot
    ? [[knot*.36,87+drop+lift*.6,60],[knot*.82,72+drop,35],[knot,45+drop,knot*.33],
       [knot*.94,44+drop*.48,knot*.22],[knot*.6,35+drop*.15,5],back(5,28,-2)]
    : [[0,(hood?87:85)+lift*.6,hood?66:58],[0,(hood?79:74)+lift*.7,hood?35:39],[0,54+lift,hood?12:18],back(0,32)];
  strap('Top','头顶带',[0,64,91],[0,96+lift,51],[0,.50,-.86],Y,[0,111+lift,-9],crown,18,X);
  for (const a of [-1,1]) {
    const id=a>0?'L':'R',side=a>0?'左':'右';
    const outside=mul(X,a);
    strap('Temple_'+id,side+'侧上带',[a*80,27,35],[a*(83+lift*.58+temple),29,9],[0,.04,-1],outside,
      [a*(76+lift+temple),31,-39],[[a*(70+lift*.72),7+drop*.7,42],[a*(55+lift*.84),7+drop*.38,19],back(a*45,7),back(a*34,7)],16,Y);
    strap('Jaw_'+id,side+'侧下带',[a*71,-60,49],[a*(71+lift*.5+jaw+(hood?8:longHair?13:0)),-65,18],[0,.08,-1],outside,
      [a*(62+lift+jaw+(hood?11:longHair?21:0)),-59,-33],
      [[a*(53+lift+jaw+(hood?16:longHair?23:0)),-62+drop*.8,full?46:48],[a*(42+(full?20:0)),-39+drop*.48,full?13:18],back(a*26,-20)],16,
      (p,t)=>[a*.5*t,1,-.26*t]);
  }
}
