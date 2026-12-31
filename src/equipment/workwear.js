import { X, add, mul, orient, rot, sample, tint } from '../core/math.js';
import { itemsById } from './registry.js';

export function workwearModels(s){
  const kit=s.variants||s.kit;
  return Object.fromEntries(['hands','feet','upper','lower'].map(slot=>[slot,itemsById[slot+'.'+kit[slot]].model]));
}

export function workwearColors(material,s,models){
  const c=s.kit,glove=c.gloveColor??c.rubber,boot=c.bootColor??c.rubber;
  material('Gauntlet',glove,models.hands.roughness??(c.hands==='rubber'?.205:.44));
  material('FootRubber',boot,models.feet.roughness??(c.feet==='high'?.226:.43));
  if(models.feet.detail){
    material('BootEdge',tint(boot,.58),.44);
    material('BootSole','#222a2f',.64);
    material('BootWelt',models.feet.detail==='chemical'?'#ebdfb2':'#cfbd92',.53);
  }
  if(models.hands.detail){
    material('GlovePad',tint(glove,.57),.5);
    material('GloveEdge',models.hands.detail==='gauntlet'?'#e7c964':'#262d32',.47);
  }
  if(models.upper.detail)material('JacketBand','#c8d4d4',.34,.18);
  if(models.lower.detail)material('TrouserBand','#c8d4d4',.34,.18);
}

// The shaft is rigid on the shin. Its lower bell overlaps the shoe around the
// ankle pivot, so foot rotation never pulls the boot collar off the calf.
export function workBoot(ctx,style,knee,foot,side,padding,band){
  const {use,sectionMesh,box,local,pipe}=ctx.shapes,t=ctx.roots.fit;
  const trail=style==='trail',chem=style==='chemical';
  const scale=t.k**.67*t.mass**.42,B=t.B;
  const cuff=trail?.23:chem?.66:.81;
  const leg=(y,x,z,center)=>[-B+y*B,x*scale+padding*.88,z*scale+padding*.94,center];
  const top=leg(cuff,trail?47:chem?65:68,trail?53:chem?73:77,trail?-2:-8);
  use(knee);
  sectionMesh('FootRubber',[
    leg(-.04,38,44,2),leg(.025,43,50,1),leg(.11,42,49,-2),
    ...(trail?[]:[leg(.23,46,52,-4),leg(.44,55,62,-8),leg(.59,62,70,-9)]),top
  ],null,52);
  const [y,rx,rz,cz]=top;
  band(trail?'BootSole':'BootEdge',y,rx+2,rz+2,trail?28:17,cz);
  band('BootWelt',y-12,rx+2,rz+2,4,cz);
  if(chem){
    band('BootEdge',y-37,rx+1,rz+1,11,cz);
    for(let j=0;j<5;j++)band('BootEdge',-B+(.10+.029*j)*B,
      (45+j)*scale+padding,(52+j)*scale+padding,6,-3);
  }else if(trail){
    for(const sign of [-1,1])pipe('BootWelt',sample(Array.from({length:6},(_,i)=>
      [sign*(i%2?1:-1)*19,-B+14+i*B*.034,50*scale+padding-5])),2,8);
  }else{
    pipe('BootEdge',sample([[-14,y-32,cz-rz],[-14,y+19,cz-rz-3],[0,y+27,cz-rz-4],
      [14,y+19,cz-rz-3],[14,y-32,cz-rz]]),4,8);
    box('BootWelt',[0,y-41,rz+cz-2],[35,17,4],2);
  }

  use(foot);
  // Replace the training shoe, including its laces and outsole.
  foot.data={};
  const k=t.k**.62*t.mass**.12*(ctx.settings.sex==='F'?.94:1);
  const rows=values=>values.map(row=>mul(row,k));
  sectionMesh('FootRubber',rows([[-55,45,122,68],[-47,51,127,68],[-27,51,127,67],
    [-14,49,114,55],[0,44,79,25],[20,41,53,0],[38,39,46,-3],[42,34,40,-3]]));
  sectionMesh('BootSole',rows([[-72,1,1,68],[-71,47,122,68],[-67,53,131,68],
    [-54,54,131,68],[-48,53,129,68],[-45,49,126,68]]));
  band(trail?'BootWelt':'BootEdge',-49*k,54*k,131*k,6*k,68*k);
  for(let i=0;i<9;i++){
    const z=-42+i*27,width=92*Math.sqrt(1-((z-68)/133)**2);
    for(const sign of [-1,1])local(mul([sign*width*.23,-74,z],k),rot(0,sign*.22,0),
      ()=>box('BootSole',[0,0,0],mul([width*.48,10,15],k),2));
  }
  if(chem){
    // A moulded cap following the toe instead of a box floating above it.
    sectionMesh('BootEdge',rows([[-48,45,48,151],[-42,47,50,151],[-26,44,49,150],
      [-16,37,43,146],[-11,22,25,139],[-10,1,1,135]]));
    box('BootEdge',mul([side*44,0,9],k),mul([8,45,57],k),3);
  }
  if(trail)for(let i=0;i<4;i++){
    const z=55+16*i,h=10-i*5;
    for(const sign of [-1,1])pipe('BootWelt',sample([[sign*26,h,z],[0,h+6,z+7],[-sign*26,h-4,z+14]].map(p=>mul(p,k))),2.1,8);
  }
}

export function workGlove(ctx,style,fore,hand,side,padding,band){
  const {use,sectionMesh,box,local}=ctx.shapes,{k,ar:w}=ctx.roots.fit;
  const long=style==='gauntlet';
  use(fore);
  const levels=[[-254,.56],[-245,.68],[-226,.70],[-204,.75],
    ...(long?[[-166,.85],[-132,.95],[-80,1.03],[-38,1.09],[-26,1.14]]:[[-191,.78]])];
  const rows=levels.map(([y,v])=>[y*k,w*v+padding,w*v*1.12+padding,-1]);
  sectionMesh('Gauntlet',rows);
  const [y,rx,rz]=rows.at(-1);
  band('GlovePad',y-4,rx+2,rz+2,long?20:29,-1);
  band('GloveEdge',y+3,rx+3,rz+3,6,-1);
  if(long){
    for(const h of [-231,-223,-215])band('GlovePad',h*k,w*.76+padding,w*.84+padding,4,-1);
  }else{
    local([side*(rx+2),y-5,0],orient(mul(X,side)),()=>box('GloveEdge',[0,0,0],[44,19,6],3));
    use(hand);
    local([side*17*k,-52*k,1],orient(mul(X,side)),()=>{
      box('GlovePad',[0,0,0],[55*k,36*k,9*k],4);
      for(const x of [-20,-7,7,20])box('GloveEdge',[x*k,-18*k,4*k],[10*k,21*k,6*k],2);
    });
  }
}

// Sample the trouser after its bulk and folds have been applied. Each original
// section has a constant y and the same number of vertices around the limb.
export function rainTrim(ctx,vertices,segments,side){
  const {grid,pipe}=ctx.shapes,L=ctx.roots.fit.L,stride=3*segments;
  function surface(column,y,lift){
    let lo=3*column;
    while(lo+2*stride<vertices.length && vertices[lo+stride+1]<y)lo+=stride;
    const f=(y-vertices[lo+1])/(vertices[lo+stride+1]-vertices[lo+1]);
    const axis=i=>vertices[lo+i]*(1-f)+vertices[lo+stride+i]*f;
    const x=axis(0),z=axis(2),scale=1+lift/Math.hypot(x,z);
    return [x*scale,y,z*scale];
  }
  for(const level of [.67,.73]){
    const profile=[[-6,-.5],[-5.5,1.25],[0,1.5],[5.5,1.25],[6,-.5]];
    grid('TrouserBand',segments,profile.length-1,(_,v,i,j)=>
      surface(i,-L*level+profile[j][0],profile[j][1]));
  }
  const column=side>0?segments/4:3*segments/4;
  pipe('PantTrim',Array.from({length:32},(_,i)=>surface(column,-L*(.1+.69*i/31),0)),2,8);
}

export function jacketFront(ctx,style,area,surface){
  const {box,pipe,cyl}=ctx.shapes;
  const shell=style==='shell';
  area(shell?'SuitLip':'Overlay',-.11,.11,6,331,null,6);
  const path=Array.from({length:70},(_,i)=>surface(0,10+i*4.6,8));
  if(shell){
    pipe('Metal',path,1.6,8);
    box('SuitLip',add(path.at(-4),[0,0,4]),[9,30,5],2);
    for(const side of [-1,1]){
      const mid=side*.77;
      area('PM_Seam',mid-.56,mid+.56,243,306,v=>side*.10*v,4);
      area('JacketBand',mid-.56,mid+.56,241,249,v=>side*.01*v,6);
      const pocket=Array.from({length:22},(_,j)=>surface(side*(.49+j*.021),34+j*4.8,5));
      pipe('SuitLip',pocket,4,8);
      box('JacketBand',pocket.at(-1),[9,16,7],1);
    }
  }else{
    for(let i=3;i<70;i+=11)cyl('Buckle',path[i],6,4);
    for(const side of [-1,1]){
      const mid=side*.72;
      area('PM_Panel',mid-.34,mid+.34,18,91,null,5);
      area('Overlay',mid-.36,mid+.36,79,103,null,7);
      for(const h of [90,205])cyl('Buckle',surface(h===90?mid:side*.51,h,9),5,5);
    }
  }
}
