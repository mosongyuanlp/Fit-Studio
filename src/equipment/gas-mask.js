import { I, O, PI, X, Y, Z, abs, add, at, clamp, cos, cross, curve, max, min, mix, mul, norm, orient, rot, sample, sin, sub, tau, tint, xf } from '../core/math.js';
import { strapSpace } from '../core/defaults.js';
import { itemsById, parameterValue } from './registry.js';

// Coordinates in the skull frame (mm). The socket, plug and can all use the
// same tilted cheek axis. Positive X is the wearer's left.
export function gasSocket(side) {
  return xf([56*side,-79,107],orient([.79*side,-.43,.51]));
}

export function gasMask(ctx, parent, s, meshes) {
  const { material, group, use, pivot }=ctx.shapes;
  const id=s.kit.mask, rec=itemsById['mask.'+id], grey=id==='mcu2p';
  const dye=part=>parameterValue(s,rec,'kit.'+id+part);
  const root=group(grey?'MCU_2P':'MSA_Millennium',parent);
  material('GasFace',dye('Body'),grey ? .49 : .4);
  material('GasLip',tint(dye('Body'),.75),.44);
  material('GasRim',tint(dye('Lens'),.83),.21,.07,.78);
  material('Visor',dye('Lens'),.097,.025,s.glass/100);
  ctx.mats.Visor.tinted=true;
  material('GasCup',grey?'#383935':'#202428',.56);
  material('GasCollar',grey?'#24262c':'#6d7784',.3,grey ? .1 : .53);
  material('GasCan',dye('Can'),.37,.19);
  material('GasBead',tint(dye('Can'),.69),.29,.24);
  // Only fixed children of this shell share local meshes. Recreate the tree,
  // material colors, adjustable pivots and flexible straps on every edit.
  if(meshes.face){
    for(const {name,t,data} of meshes.face)group(name,root,t.p,t.r).data=data;
  }else{
    const first=ctx.nodes.length;
    canopy(ctx,root);
    oralCup(ctx,root);
    use(group('Gas_Voice',root,[0,-72,138],orient([0,-.125,1])));
    diaphragm(ctx.shapes,34,grey);
    chin(ctx,root);
    meshes.face=ctx.nodes.slice(first).map(({name,t,data})=>({name,t,data}));
  }
  function rigid(node,key,draw){
    if(meshes[key])node.data=meshes[key];
    else {
      use(node);
      draw();
      meshes[key]=node.data;
    }
  }
  for(const side of [-1,1]) {
    const {p,r}=gasSocket(side);
    const port=group('Gas_Port_'+(side>0?'L':'R'),root,p,r);
    if(side!==s.side) {
      rigid(port,'speaker',()=>diaphragm(ctx.shapes,24,true));
      continue;
    }
    rigid(port,'inlet',()=>inlet(ctx.shapes,grey));
    if(parameterValue(s,rec,'kit.showCanister')){
      const can=pivot('Gas_Canister',port,[0,0,10],I,grey?'MCU-2/P 滤罐':'Millennium 滤罐','attach');
      rigid(can,'canister',()=>canister(ctx.shapes,grey));
    }
  }
  if(s.showStrap) harness(ctx,root,s);
}

function canopy(ctx,root){
  const { group, use, grid, pipe, local, box, label }=ctx.shapes;
  // One continuous visor. V runs up from the three scallops above the
  // speaking diaphragms and inlet. Its actual boundary also starts the skirt.
  const lower=[-31,-32,-36,-43,-56,-58,-52,-49,-50,-54,-60].map(y=>[y]);
  function dome(t,v){
    const u=abs(t), top=55-9*u*u-17*u**8;
    const y=(1-v)*curve(lower,u)[0]+v*top;
    const angle=t*(1.24+.07*v+.24*sin(PI*v));
    const rx=84.5-.0018*(y-4)**2, front=143-.0051*(y+31)**2;
    const end=37+.0038*(y-6)**2;
    return [rx*sin(angle),y,end+(front-end)*cos(angle)];
  }
  const n=40, h=32;
  use(group('Gas_Visor',root));
  grid('Visor',2*n,h,(u,v)=>dome(2*u-1,v),false);
  const edge=[],shoulder=[],fold=[],seal=[];
  function arc(count,point,outer,turn,inner){
    for(let i=0;i<=count;i++){
      if(i===0&&edge.length)continue;
      const t=i/count;
      edge.push(point(t));
      shoulder.push(curve(outer,t));
      fold.push(curve(turn,t));
      seal.push(curve(inner,t));
    }
  }
  arc(n,t=>dome(t,1),
    [[0,69,88],[25,68,84],[49,64,72],[69,54,54],[79,37,39]],
    [[0,73,73],[24,72,69],[48,68,57],[65,55,40],[75,37,26]],
    [[0,58,74],[22,57,70],[43,53,60],[61,44,43],[70,32,25]]);
  arc(h,t=>dome(1,1-t),
    [[79,37,39],[83,15,33],[83,-13,32],[80,-41,37],[74,-69,54]],
    [[75,37,26],[80,13,18],[80,-15,18],[76,-42,22],[66,-72,33]],
    [[70,32,25],[73,11,21],[72,-16,19],[66,-39,22],[55,-60,30]]);
  arc(n,t=>dome(1-t,0),
    [[74,-69,54],[69,-82,74],[59,-97,95],[43,-107,111],[23,-113,121],[0,-115,124]],
    [[66,-72,33],[60,-83,47],[51,-95,60],[39,-105,72],[22,-113,83],[0,-116,88]],
    [[55,-60,30],[49,-71,37],[40,-82,47],[29,-92,55],[15,-100,61],[0,-104,64]]);
  const [e,a,b,c]=[edge,shoulder,fold,seal].map(ctx.respirator.mirror);
  const inner=points=>points.map(([x,y,z])=>[.967*x,(y+18)*.969-18,z-1.6]);
  const roll=e.map((p,i)=>add(mix(p,a[i],.12),[p[0]*.019,0,1.25]));
  const sections=[e,roll,a,b,c,inner(c),inner(b),inner(a),inner(roll),inner(e)];
  const lines=e.map((_,i)=>sections.map(row=>row[i]));
  use(group('Gas_Skirt',root));
  grid('GasFace',e.length,30,(u,v,i)=>curve(lines[i],v,true),true,true);
  pipe('GasLip',c,2.7,10,true);
  pipe('GasLip',a,1.05,8,true);
  pipe('GasRim',e,3.05,12,true);
  pipe('GasFace',roll,1.4,8,true);
  // Two clear outsert clips sit on the brow, tangent to the swept edge.
  for(const k of [-1,1]){
    const p=dome(.35*k,1);
    local(p,orient([.47*k,.54,.8]),()=>{
      box('GlassEdge',[0,1,2],[23,7.4,3.6],1.2);
      box('GasRim',[0,0,3.4],[18,3.6,1.4],.55);
    });
    if(k>0)local([25,63,91.5],orient([.3,.8,.55]),()=>label('GasLip','M',O,6,.085));
  }
}

function oralCup(ctx,root){
  const { group, use, grid, pipe, local, ring, cyl, box }=ctx.shapes;
  use(group('Gas_Cup',root));
  const profile=pts=>sample(ctx.respirator.mirror(pts),5,true);
  const back=profile([[0,-4,91],[10,-8,89],[17,-21,86],[33,-33,80],[46,-46,68],[46,-64,62],
    [40,-79,61],[26,-91,67],[0,-94,71]]);
  const ridge=profile([[0,-8,111],[10,-12,108],[21,-22,104],[37,-35,95],[50,-51,87],[52,-67,88],
    [45,-84,88],[29,-96,91],[0,-100,94]]);
  const rim=profile([[0,-40,137],[12,-43,136],[23,-49,135],[30,-59,134],[34,-71,132],[32,-84,129],
    [25,-94,127],[13,-101,125],[0,-104,124]]);
  const inset=row=>row.map(([x,y,z])=>[x*.926,(y+55)*.923-55,z-1.5]);
  const [insetRim,insetRidge,insetBack]=[rim,ridge,back].map(inset);
  const lines=back.map((p,i)=>[p,ridge[i],rim[i],insetRim[i],insetRidge[i],insetBack[i]]);
  grid('GasCup',lines.length,24,(u,v,i)=>curve(lines[i],v,true),true,true);
  pipe('BlackRubber',back,3.45,12,true);
  for(const k of [-1,1])local([k*29,-37,107],orient([k*.63,.57,.52]),()=>{
    cyl('GasCup',[0,0,-3],12.8,9);
    ring('BlackRubber',[0,0,2],11.3,2.3,3.8);
    cyl('PortBlack',[0,0,2],9.5,1.5);
    for(let i=0;i<4;i++)local(O,rot(0,0,i*PI/4),()=>box('Graphite',[0,0,3.2],[1.35,19,.95],.28));
    cyl('BlackRubber',[0,0,3.5],2.55,1.4);
  });
}

function diaphragm({lathe,ring,cyl,grid},r,dark){
  const front=r>30, face=front&&!dark?'GasCollar':'Grille';
  // Leave a dark lining inside the cup, including the inward-facing plate.
  lathe('GasCup',O,[[0,-11],[r*.76,-11],[r+1,-6],[r+1,-3],[0,-3]]);
  lathe('GasFace',O,[[0,-5],[r+1,-5],[r+3,-3],[r+3,-1],[r+1,2],[0,2]]);
  if(front){
    ring('BlackRubber',[0,0,-11],17,3.1,3.4);
    cyl('Graphite',[0,0,-11.6],14,1.8);
    for(let i=0;i<12;i++)cyl('PortBlack',[10*sin(i*tau/12),10*cos(i*tau/12),-12.5],1.55,.6,Z,.18,10);
  }
  ring('GasLip',[0,0,1],r+2.6,2,3);
  lathe('PortBlack',O,[[0,1],[r,1],[r,5],[r-1,7],[r-4,7],[r-6,4],[r-8,3],[0,3]]);
  ring(front?'GasCollar':'Graphite',[0,0,6],r,4,3);
  ring('Graphite',[0,0,4.6],r-5,1.3,1.7);
  const disc=r*.675;
  cyl(face,[0,0,3.6],disc,1.8,Z,.65,56);
  // Recessed dimples in concentric rows, with a separate dark floor to
  // keep the pattern readable even when the face material is nearly black.
  function dimple(x,y,rad,z){
    grid('PortBlack',12,2,(u,v)=>[x+rad*v*cos(u*tau),y+rad*v*sin(u*tau),z+.3*v**4]);
  }
  const rows=front?4:3;
  for(let i=0;i<=rows;i++){
    const count=max(1,i*6), rad=i*disc/(rows+.66);
    for(let j=0;j<count;j++){
      const a=tau*j/count+i*.17;
      dimple(rad*sin(a),rad*cos(a),front?1.93:1.62,4.55);
    }
  }
  for(let i=0;i<4;i++){
    const a=.27+PI*i/2;
    dimple((r-2)*sin(a),(r-2)*cos(a),1.13,7.56);
  }
}

function inlet({lathe,ring,cyl,box,local},grey){
  lathe('GasCup',O,[[0,-11],[21,-11],[26,-6],[26,-3],[0,-3]]);
  lathe('GasFace',O,[[0,-5],[26,-5],[27,-3],[27,-1],[25,3],[0,3]]);
  ring('GasLip',[0,0,1],27.3,2,3);
  cyl('PortBlack',[0,0,3],22,2);
  ring(grey?'Graphite':'GasCollar',[0,0,5],24.5,5.5,10);
  for(const z of [5,7,9])ring('Cap',[0,0,z],19.7,1.5,.88,Z,32);
  for(let i=0;i<4;i++)local(O,rot(0,0,i*PI/4),()=>box('Graphite',[0,0,4],[36,1.4,1.3],.4));
}

// Two distinct can silhouettes. The MCU end plate has eight pressed ribs.
// The deeper Millennium can has a stepped shoulder and recessed inlet.
function canister({lathe,cyl,ring,grid,local,box},grey){
  const r=grey?51:52, end=grey?64:75;
  cyl('Graphite',[0,0,1],18.7,16);
  ring('PortBlack',[0,0,3],22,4.5,3);
  lathe('GasCan',O,[[0,5],[r-9,5],[r-4,6],[r-1,9],[r,13],[r,end-18],[r-.4,end-16],
    [r-1.3,end-15],[r-1.6,end-13],[r-1.6,end-5],[r-2,end-3],[r-4,end-1],[r-6,end-1],
    [r-6,end-4],[13,end-4],[13,end-12],[0,end-12]],72);
  ring('GasBead',[0,0,end-15.3],r+.36,2,1.9,Z,72);
  ring('GasBead',[0,0,end-2.8],r-.45,4.7,4.7,Z,72);
  if(!grey){
    ring('GasBead',[0,0,12],r+.2,1.5,2.4,Z,72);
    ring('Gold',[0,0,5.8],r-6,13,2.6);
  }
  grid('GasCan',128,16,(u,v)=>{
    const d=13+v*(r-17), angle=tau*u;
    const relief=grey?2.35*max(0,cos(angle*8))**4*min(1,v*7,(1-v)*7):0;
    return [d*cos(angle),d*sin(angle),end-2.9+.64*cos(v*PI)+relief];
  },true,false,true);
  ring('GasBead',[0,0,end-5.5],15,3.5,10);
  ring('Graphite',[0,0,end-3],12,1.7,6);
  cyl('Dark',[0,0,end-11],12,1);
  for(let i=-3;i<=3;i++)local([i*2.6,0,end-9.5],I,()=>box('Graphite',O,[.76,2*Math.sqrt(121-(i*2.6)**2),.85],.22));
}

function chin(ctx,root){
  const { use, group, lathe, ring, cyl, box, pipe, local }=ctx.shapes;
  const axis=orient([0,-.89,.455]), p=[0,-109,115];
  use(group('Gas_Exhale',root,p,axis));
  lathe('BlackRubber',O,[[0,-14],[21,-14],[26,-6],[25,6],[23,8],[23,14],[25,16],
    [25,30],[24,32],[21,33],[0,33]],52);
  ring('Graphite',[0,0,16],25.5,2,2);
  ring('Cap',[0,0,31],23.6,1.6,2.7);
  cyl('Graphite',[0,3,33],13,1.2);
  for(let i=-2;i<=2;i++)box('PortBlack',[i*3.8,4,33.8],[2,17-i*i*1.8,.8],.3);
  // The stored drinking tube runs around the neck of the valve and down
  // to the small slanted coupling clipped underneath.
  use(group('Gas_Drink',root,p,axis));
  const path=sample([[5,-20,1],[22,-16,7],[28,0,10],[21,20,10],[1,28,10],
    [-21,20,10],[-28,0,11],[-23,-20,15],[-9,-28,24],[7,-25,33],[14,-16,37]],5);
  pipe('BlackRubber',path,3.55,12);
  local([17,-13,37],orient([.68,-.69,.16]),()=>{
    cyl('Graphite',O,8.5,32,Z,1.5);
    ring('Cap',[0,0,10],9.3,2,3.6);
    cyl('BlackRubber',[0,0,17],8.6,5.9,Z,1);
    box('Carbon',[0,-3.8,0],[19,10,32],1.8);
  });
}


function harness(ctx,root,s){
  const { use, group, band, adjust, box, cyl, local }=ctx.shapes;
  const lift=strapSpace(s), hood=s.kit.head==='hood';
  const hair=s.guide&&!hood&&['long','wave','bob'].includes(s.hair.style);
  const extra=hood?8:hair?14:0;
  const rear=adjust('GasRear',[0,14,-101-lift-extra*.65],root,'六点头带 · 后脑片','strap');
  use(group('Rear',root,rear));
  box('Nylon',O,[56,79,5.2],2.1,.18);
  for(const k of [-1,1]){
    band('Graphite',[[k*25,-35,-2.5],[k*25,35,-2.5]],3,1.2,X);
    band('BlackRubber',[[0,35*k,-2.5],[0,37*k,-2.5]],48,1.2,X);
  }
  band('Nylon',[[0,-35,0],[0,-54,3],[0,-75,8]],17,2.6);
  function strap(name,title,anchor,buckle,pass,tail,wide,outward){
    const w=17, hook='Gas_'+name;
    const control=adjust(hook,pass,root,title,'strap');
    const along=norm(sub(pass,anchor)), across=norm(cross(along,outward));
    const basis=[across,along,cross(across,along)];
    const seat=(y,z=0)=>at(xf(buckle,basis),[0,y,z]);
    use(group('Anchor_'+name,root));
    band('GasFace',[anchor,seat(-20),seat(-6)],t=>w+1+10*(1-t)**3,4,wide);
    local(buckle,basis,()=>{
      for(const sign of [-1,1]){
        box('Buckle',[sign*10.25,0,0],[2.2,16,4],.8);
        cyl('Graphite',[0,sign*7,0],2.3,22,X,.31,14);
      }
      box('Carbon',[0,0,2],[18,10,4],1);
      for(let j=-3;j<=3;j+=3)box('Buckle',[0,j,4],[17,1,1],.3);
    });
    const path=[seat(0,-1),seat(13,-1),control,...tail.map(q=>add(rear,q))];
    const end=add(mix(buckle,pass,.76),mul(outward,6));
    band('Nylon',[seat(1,2),seat(12,3),end],w,2.35,wide);
    local(end,basis,()=>box('Buckle',O,[19,4,3.2],.6));
    use(group('Strap_'+name,root,O,I,{hook,target:'Rear'}));
    ctx.track=(p,v)=>{
      const t=v*(path.length-1);
      return [max(0,1-abs(t-2)),clamp(t-2,0,1)];
    };
    band('Nylon',path,w,2.7,wide,6);
    ctx.track=null;
  }
  for(const k of [-1,1]){
    const id=k>0?'L':'R', title=k>0?'左':'右', x=mul(X,k);
    strap('Top_'+id,title+'顶部头带',[k*31,66,79],[k*34,88+lift,48],[k*32,106+lift,-8],
      [[k*30,78+lift,57],[k*25,49+lift,23],[k*15,27,1]],X,Y);
    strap('Temple_'+id,title+'侧头带',[k*81,21,39],[k*(81+lift),23,-9],[k*(70+lift),23,-55],
      [[k*(50+lift*.77),8,20],[k*34,7,5],[k*21,6,0]],Y,x);
    // Loose side locks stay wide behind the ear. Turn toward the rear pad
    // further back so that the lower belt clears them along its whole width.
    const jaw=hair?[k*(82+lift),-55,s.hair.style==='bob'?-70:-63]:[k*(59+lift+extra),-55,-52];
    strap('Jaw_'+id,title+'下颌带',[k*69,-62,49],[k*(66+lift+extra),-62,-12],jaw,
      [[k*(46+extra),-57,23],[k*34,-40,6],[k*21,-28,0]],Y,x);
  }
}

