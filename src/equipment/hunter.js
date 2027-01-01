import { PI, add, clamp, cos, cross, curve, mix, mul, norm, sample, sin, sp, sub, tau, tint } from '../core/math.js';

// Original Tall. All shoe coordinates are in mm about the ankle, toe towards +Z.
// The same dye feeds the smooth rubber, moulded strips and textured outsole.
export function hunterColors(material,dye){
  material('BootEdge',tint(dye,.92),.41);
  material('BootSole',tint(dye,.83),.57);
  material('BootLining',tint(dye,.43),.84);
  material('BootStrap',tint(dye,.96),.43);
  material('BootBuckle','#d2d5d6',.27,.79);
  material('BootBadge','#c42032',.5);
  material('BootWelt','#fffaf0',.55);
  material('BootInk','#19191c',.57);
}

const segments=60;
function smooth(t){
  t=clamp(t,0,1);
  return t*t*(3-2*t);
}

// Follow the actual curved rubber surface, including at the edges of the label.
// Narrow raised bevels keep the layers legible in profile and in a rigid GLB.
function shaftDetails(shapes,surface,side,top,rx,rz,k){
  const {grid,pipe,cyl}=shapes;
  const front=(x,y,d)=>surface(x*k/rx,top+y*k,d*k);
  const outer=(z,y,d)=>surface(side*(PI/2-z*k/rz),top+(y-46)*k,d*k);
  function plaque(m,point,w,h,d){
    const rows=[[-h,0],[-h+.55,d],[h-.55,d],[h,0]];
    grid(m,24,3,(u,v,i,j)=>{
      const [y,lift]=rows[j];
      return point((2*u-1)*(w-(i===0||i===24?0:.45)),y,i===0||i===24?0:lift);
    },false);
  }
  plaque('BootBadge',(x,y,d)=>front(x,y-25,d+.05),23,8.7,1.35);
  plaque('BootWelt',(x,y,d)=>front(x,y-25,d+1.36),21.3,7, .45);
  // Small raised strokes, so the front badge survives texture-free exports.
  const letters=['0006 4046 0343','000516364540','0600 0046 4640','0040 2026','40000646 0333','06003041423303 2346'];
  letters.forEach((letter,i)=>{
    for(const stroke of letter.split(' ')){
      const path=[];
      for(let j=0;j<stroke.length;j+=2)
        path.push(front((i-2.5)*6.15+(+stroke[j]-2)*.99,-25+(3-stroke[j+1])*.9,1.96));
      pipe('BootInk',path,.54*k,6);
    }
  });

  // The stamped backing narrows under the belt. Both ends bend around the
  // calf. Increasing z moves forward on either side, so mirror the winding.
  function strap(m,profile){
    const section=[[-1,-.5],[-.97,.78],[-.89,1],[.89,1],[.97,.78],[1,-.5]];
    grid(m,profile.length-1,section.length-1,(u,v,i,j)=>{
      const [z,h,d,base=0]=profile[i], [y,t]=section[j];
      return outer(z,h*y,base+d*t);
    },false,false,side>0);
  }
  strap('BootEdge',[[-59,3,0],[-58,9,1],[-53,16,1.9],[-44,20,2],[-32,21,2],[-18,21,2],
    [-10,21,2],[-4,14,2],[9,14,2],[15,21,2],[30,21,2],[45,20,2],[54,17,2],[59,10,1.8],[60,3,0]]);
  strap('BootStrap',[[-80,1,.15,9],[-79,2,2.7,9],[-70,8.5,3,7],[-61,9,3,5.3],[-51,9,3,4],
    [-39,9,3,3.8],[-27,9,3,4],[-19,9,3,4.3],[-10,9,3,3.7],[0,9,3,2],[12,9,3,2],[24,9,3,2],[25,9,0,1.7]]);
  // Close the underside of the projecting tapered tail.
  strap('BootStrap',[[-80,1,.15,9],[-70,8,-.7,6.5],[-61,8.7,-.7,4.6],[-51,8.7,-.7,3.4],[-35,8.7,-.7,3.1],[-19,8.7,-.7,3.5],[-6,8.7,-.7,2]]);
  const frame=sample([[-28,-9],[-27,-11.5],[-24,-12],[-14,-12],[-11,-11.5],[-10,-9],
    [-10,9],[-11,11.5],[-14,12],[-24,12],[-27,11.5],[-28,9]],3,true);
  pipe('BootBuckle',frame.map(([z,y])=>outer(z,y,8)),1.65*k,10,true);
  pipe('BootBuckle',[outer(-27.5,0,7.9),outer(-11,0,8.6)],.84*k,8);
  const rivet=outer(41,0,2);
  const axis=norm(sub(outer(41,0,3),rivet));
  cyl('BootBuckle',rivet,3.9*k,2.7*k,axis,.65*k,24);
  cyl('BootBuckle',add(rivet,mul(axis,1.35*k)),2.1*k,.4*k,axis,.1,18);
}

function makeShaft(shapes,leg,top,join,side,k){
  const {grid}=shapes;
  const profile=[[join-10,-3],[join-6,-1],[join,0]];
  for(let i=1;i<=20;i++)profile.push([join+(top-8*k-join)*i/20,0]);
  profile.push([top-5*k,0],[top-2*k,0],[top,0]);
  const loft=(m,rows)=>grid(m,segments,rows.length-1,(u,v,i,j)=>leg(u*tau,...rows[j]));
  loft('FootRubber',profile);
  // Turn the cuff over a real open lip and down into a dark textile lining.
  const lip=[[-10,-.6],[-9.4,1.3],[-8.8,1.9],[-7.7,2],[-7,1.3],[-3.3,1.3],
    [-2.5,2],[-1.7,2.1],[-.5,1.5],[0,.7],[0,-3],[-.75,-4.1],[-3,-4.25]];
  loft('BootEdge',lip.map(([y,d])=>[top+y*k,d*k]));
  const inside=profile.filter((row,i)=>i%2===0).reverse().map(([y])=>[Math.min(top-2*k,y),-4*k]);
  loft('BootLining',inside);
  grid('BootLining',segments,1,(u,v)=>mix(leg(u*tau,inside.at(-1)[0],-4*k),leg(0,join-14,-55*k),v));
  const back=[[-.245,-.2],[-.228,1.3],[-.19,1.8],[-.16,1.4],[0,1.5],[.16,1.4],[.19,1.8],[.228,1.3],[.245,-.2]];
  grid('BootEdge',back.length-1,26,(u,v,i)=>leg(PI+back[i][0],join+(top-9*k-join)*v,back[i][1]*k),false);
  const rx=leg(PI/2,top)[0],rz=(leg(0,top)[2]-leg(PI,top)[2])/2;
  shaftDetails(shapes,leg,side,top,rx,rz,k);
}

// Half-sections from toe to heel. Each station gives the outsole (x,z)
// followed by four 3D control points on the toe box, instep and heel counter.
const last=[
  [0,207,   0,-12,193,  0,-16,152,  0,-10,112,  0,7,82],
  [23,201, 20,-16,189, 17,-18,149, 16,-12,110, 14,5,80],
  [40,181, 36,-26,173, 32,-25,137, 29,-17,103, 26,2,74],
  [48,151, 45,-38,146, 42,-32,119, 39,-22,90,  36,-2,65],
  [50,117, 48,-41,115, 46,-33,96,  44,-22,73,  41,-4,48],
  [47,84,  46,-38,83,  45,-29,72,  44,-19,54,  43,-3,24],
  [41,49,  41,-32,49,  42,-23,42,  43,-15,27,  43,-2,2],
  [41,12,  41,-28,12,  42,-20,9,   42,-10,0,   41,3,-18],
  [40,-23, 39,-27,-23, 39,-19,-23, 38,-9,-24,  34,7,-35],
  [30,-51, 29,-28,-50, 28,-18,-50, 26,-7,-48,  21,9,-48],
  [0,-62,   0,-28,-61,  0,-18,-60,  0,-6,-58,   0,10,-54]
];
const outline=sample([...last,...last.slice(1,-1).reverse().map(row=>
  row.map((x,i)=>[0,2,5,8,11].includes(i)?-x:x))],segments/20,true);
const soleY=z=>-57-17*smooth((z-10)/102)+26*Math.max(0,(z-126)/81)**2;

function outsole({grid},shoe){
  const rows=[[-2,.5],[-.6,1],[.25,2.3],[.35,6.2],[0,7],[-.7,7.7],
    [-.2,8.2],[0,9],[-.6,18.8],[-1.55,20],[-2.2,20.4],[-6,18]];
  grid('BootSole',segments,rows.length-1,(u,v,i,j)=>{
    const [x,z]=outline[i], [d,h]=rows[j];
    return shoe(x*(1+d/48),soleY(z)+h,z+(z-70)*d/110);
  });
  // Span the curved underside across the width, preserving the raised arch.
  grid('BootSole',8,segments/2,(u,v,i,j)=>{
    const [x,z]=outline[j];
    return shoe((1-2*u)*x*(1-2/48),soleY(z)+.5,z-(z-70)*2/110);
  },false);
  const heel=[[0,-76],[.9,-76],[.96,-75.6],[.99,-74],[1,-58],[1.025,-56],[1,-54],[.9,-53],[0,-53]];
  grid('BootSole',44,heel.length-1,(u,v,i,j)=>{
    const [s,y]=heel[j],c=cos(u*tau);
    return shoe(36*s*sp(sin(u*tau),c>0?.39:.76),y,-17+36*s*sp(c,.63));
  });
  // Each tread bar follows the toe spring. Narrow channels separate
  // groups of herringbone ribs.
  function tread(points,base,depth){
    const bevel=[[0,-1],[.83,-.94],[1,-.68],[1,.68],[.83,.94],[0,1]];
    grid('BootSole',points.length-1,bevel.length-1,(u,v,i,j)=>{
      const [x,z,w]=points[i],[drop,offset]=bevel[j],p=z+w*offset;
      const recess=i===0||i===points.length-1?0:drop;
      return shoe(x,base(p)+1-depth*recess,p);
    },false);
  }
  for(const [z,width] of [[65,39],[86,43],[107,46],[128,46],[149,44],[170,39],[189,28]]){
    const bar=Array.from({length:13},(_,i)=>[(i/6-1)*width,z+1-i/6,7.8]);
    tread(bar,soleY,4.9);
    for(const step of [-4,0,4]){
      const teeth=Array.from({length:25},(_,i)=>[(i/12-1)*width*.94,z+step+(i%2?1.45:-1.45)+1-i/12,1.18]);
      tread(teeth,soleY,5.75);
    }
  }
  for(const z of [-38,-29,-20,-11,-2,7]){
    const width=z===-38?23:30;
    tread([-1,-.94,-.45,-.04,0,.04,.45,.94,1].map(x=>[x*width,z+Math.abs(x)*13-9,3.2]),()=>-76,3.75);
  }
}

// Lay the facing strips on the same ring samples as the upper. The patches
// share its ankle weights, including when the foot is pointed or flexed.
function reinforcements(grid,rails,k){
  function surface(a,h){
    const u=(a+20)*segments/20,i=Math.floor(u),v=h*4,j=Math.floor(v);
    const at=n=>mix(rails[n%segments][j],rails[n%segments][j+1],v-j);
    return mix(at(i),at(i+1),u-i);
  }
  function patch(n,rows,point){
    grid('BootEdge',n,rows.length-1,(u,v,i,j)=>{
      const [t,d]=rows[j], [a,h]=point(u,t);
      const du=sub(surface(a+.03,h),surface(a-.03,h));
      const dv=sub(surface(a,h+.03),surface(a,h-.03));
      const lift=i===0||i===n?-.4:d;
      return add(surface(a,h),mul(norm(cross(du,dv)),lift*k));
    },false);
  }
  // A low rounded heel counter, plus a curved band across the instep.
  patch(36,[[0,-.3],[.06,.8],[.3,1],[.5,1],[.7,1],[.88,1],[.97,.85],[1,-.35]],(u,t)=>{
    const x=u*2-1;
    return [10+x*(3.1+1.02*t),.08+t*(4.5-.75*Math.abs(x)**8)];
  });
  const arch=[[0,4.32],[1.6,4.24],[3,3.92],[4.45,3.34],[5.5,2.55],[6,1.46],[6.22,.12]];
  patch(48,[[-1,-.25],[-.92,1],[-.76,1.35],[-.3,1.4],[.3,1.4],[.76,1.35],[.92,1],[1,-.25]],(u,t)=>{
    const x=2*u-1,[a,h]=curve(arch,Math.abs(x));
    return [Math.sign(x)*(a+t*.48*smooth(a/4)),h+t*.43*smooth(h/2)];
  });
}

function upper({grid},foot,shoe,leg,join,k){
  // Non-planar rings flatten over the toes, then rise steeply at the ankle.
  const rails=outline.map(([x,z,...ctrl],i)=>{
    const a=i*tau/segments;
    const rail=[shoe(x*.945,soleY(z)+17,z-(z-70)*.033)];
    for(let j=0;j<ctrl.length;j+=3)rail.push(shoe(...ctrl.slice(j,j+3)));
    rail.push(leg(a,join*.46,1.5*k+7*k*Math.max(0,cos(a))**3),leg(a,join*.79,1.7*k),leg(a,join,1.35*k));
    return sample(rail,4);
  });
  const steps=rails[0].length-1;
  grid('FootRubber',segments,steps,(u,v,i,j)=>rails[i][j]);
  reinforcements(grid,rails,k);
  // Sweeping front reinforcement and the two steps at the moulded edge.
  const edge=[[0,1.35],[.6,1.35],[.92,1.35],[1,1.35],[1,1],[1,.3],[.96,-.6]];
  grid('FootRubber',segments,edge.length-1,(u,v,i,j)=>{
    const a=tau*u,[f,d]=edge[j],rise=4+87*smooth((cos(a)-.02)/.98)**1.6;
    return leg(a,join+f*rise*k,d*k);
  });
  const back=[[-.245,-.25],[-.22,1.25],[-.17,1.7],[0,1.5],[.17,1.7],[.22,1.25],[.245,-.25]];
  grid('BootEdge',back.length-1,steps,(u,v,i,j)=>{
    const [da,d]=back[i],index=segments*(.5+da/tau),lo=Math.floor(index);
    const [x,y,z]=mix(rails[lo][j],rails[lo+1][j],index-lo);
    return [x,y,z-d*k];
  },false);
  for(const mesh of Object.values(foot.data)){
    mesh.rest=new Float32Array(mesh.v);
    mesh.parentWeights=Float32Array.from({length:mesh.v.length/3},(_,i)=>{
      const y=mesh.v[3*i+1],z=mesh.v[3*i+2];
      // The forward part of the vamp must follow the toes even if its
      // height is level with the ankle. Keep the top ring on the shin.
      const instep=smooth((z/k-62)/48)*(1-smooth(y/join));
      return smooth((y+32*k)/(join+32*k))*(1-instep);
    });
  }
}

export function hunterBoot(ctx,knee,foot,side,padding){
  const {B,k:bodyScale,mass}=ctx.roots.fit;
  const k=bodyScale**.62*mass**.12*(ctx.settings.sex==='F'?.955:1);
  const calf=bodyScale**.67*mass**.42;
  const top=B*.835,join=42*k;
  // From the ankle to just below the knee. Allow room for the selected
  // trouser, particularly behind the calf where its centre moves rearward.
  const sections=[[42,57,5],[41,54,5],[42,56,3],[45,59,1],[50,64,-3],
    [55,69,-6],[59,73,-8],[60,74,-8],[60,74,-7]];
  function leg(a,h,d=0){
    const [rx,rz,z]=curve(sections,clamp(h/top,0,1));
    return [sin(a)*(rx*calf+padding+d),h,z*calf+cos(a)*(rz*calf+padding+d)];
  }
  function shoe(x,y,z){
    const toe=smooth((z-55)/146);
    return [(x-side*5*toe)*k,y*k,z*k];
  }
  ctx.shapes.use(knee);
  makeShaft(ctx.shapes,(a,h,d)=>add(leg(a,h,d),foot.t.p),top,join,side,k);
  ctx.shapes.use(foot);
  foot.data={};
  upper(ctx.shapes,foot,shoe,leg,join,k);
  outsole(ctx.shapes,shoe);
}
