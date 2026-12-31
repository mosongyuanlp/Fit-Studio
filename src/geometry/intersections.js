import { at, cross, dot, sub, world } from '../core/math.js';

// Only flag a proper crossing. A coplanar overlap or a tangent edge alone
// is not enough to distinguish clothing contact from a protruding surface.
function edgeHit(a,b,tri){
  const {p,u,v,n}=tri;
  const start=dot(n,sub(a,p)),end=dot(n,sub(b,p));
  if(start*end>=0)return null;
  const t=start/(start-end), hit=a.map((x,i)=>x+(b[i]-x)*t),q=sub(hit,p);
  const s=dot(cross(q,v),n),r=dot(cross(u,q),n);
  return s>=0 && r>=0 && s+r<=dot(n,n)?hit:null;
}

function overlaps(a,b){
  return a.minX<=b.maxX && b.minX<=a.maxX && a.minY<=b.maxY && b.minY<=a.maxY &&
    a.minZ<=b.maxZ && b.minZ<=a.maxZ;
}
function triangle(p,q,r){
  const u=sub(q,p),v=sub(r,p);
  return {p,q,r,u,v,n:cross(u,v),
    minX:Math.min(p[0],q[0],r[0]),maxX:Math.max(p[0],q[0],r[0]),
    minY:Math.min(p[1],q[1],r[1]),maxY:Math.max(p[1],q[1],r[1]),
    minZ:Math.min(p[2],q[2],r[2]),maxZ:Math.max(p[2],q[2],r[2])};
}
function crossing(a,b){
  if(!overlaps(a,b))return null;
  return edgeHit(a.p,a.q,b)||edgeHit(a.q,a.r,b)||edgeHit(a.r,a.p,b)||
    edgeHit(b.p,b.q,a)||edgeHit(b.q,b.r,a)||edgeHit(b.r,b.p,a);
}

function part(node,mesh){
  const t=world(node),v=mesh.v,pts=[];
  const box={minX:Infinity,minY:Infinity,minZ:Infinity,maxX:-Infinity,maxY:-Infinity,maxZ:-Infinity};
  for(let k=0;k<v.length;k+=3){
    const p=at(t,[v[k],v[k+1],v[k+2]]);pts.push(p);
    box.minX=Math.min(box.minX,p[0]);box.maxX=Math.max(box.maxX,p[0]);
    box.minY=Math.min(box.minY,p[1]);box.maxY=Math.max(box.maxY,p[1]);
    box.minZ=Math.min(box.minZ,p[2]);box.maxZ=Math.max(box.maxZ,p[2]);
  }
  return {...box,pts,indices:mesh.i};
}
function forTriangles(piece,visit){
  const {pts,indices:i}=piece;
  for(let k=0;k<i.length;k+=3){
    const result=visit(triangle(pts[i[k]],pts[i[k+1]],pts[i[k+2]]));
    if(result)return result;
  }
}

// A bounded-depth bounding volume tree keeps long hose triangles cheap and
// avoids a dense allocation proportional to the distance between components.
function tree(faces){
  let minX=Infinity,minY=Infinity,minZ=Infinity,maxX=-Infinity,maxY=-Infinity,maxZ=-Infinity;
  for(const f of faces){
    minX=Math.min(minX,f.minX);maxX=Math.max(maxX,f.maxX);
    minY=Math.min(minY,f.minY);maxY=Math.max(maxY,f.maxY);
    minZ=Math.min(minZ,f.minZ);maxZ=Math.max(maxZ,f.maxZ);
  }
  const box={minX,minY,minZ,maxX,maxY,maxZ};
  if(faces.length<=10)return {...box,faces};
  const sizes=[maxX-minX,maxY-minY,maxZ-minZ];
  const field=['minX','minY','minZ'][sizes.indexOf(Math.max(...sizes))];
  faces.sort((a,b)=>a[field]-b[field]);
  const k=faces.length>>1;
  return {...box,left:tree(faces.slice(0,k)),right:tree(faces.slice(k))};
}
function search(t,f){
  if(!overlaps(t,f))return null;
  if(!t.faces)return search(t.left,f)||search(t.right,f);
  for(const other of t.faces){
    const p=crossing(f,other);
    if(p)return p;
  }
}
function firstIntersection(a,b){
  if(!overlaps(a,b))return null;
  if(a.indices.length>b.indices.length)[a,b]=[b,a];
  if(!b.tree){
    const faces=[];
    forTriangles(b,f=>{faces.push(f)});
    b.tree=tree(faces);
  }
  return forTriangles(a,f=>search(b.tree,f))||null;
}

const CELL=18;
function boxCovered(a,b,cells){
  const x0=Math.floor(Math.max(a.minX,b.minX)/CELL),x1=Math.floor(Math.min(a.maxX,b.maxX)/CELL);
  const y0=Math.floor(Math.max(a.minY,b.minY)/CELL),y1=Math.floor(Math.min(a.maxY,b.maxY)/CELL);
  const z0=Math.floor(Math.max(a.minZ,b.minZ)/CELL),z1=Math.floor(Math.min(a.maxZ,b.maxZ)/CELL);
  if((x1-x0+1)*(y1-y0+1)*(z1-z0+1)>8)return false;
  for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++)for(let z=z0;z<=z1;z++)if(!cells.has(x+','+y+','+z))return false;
  return true;
}
function getTree(piece){
  if(!piece.tree){
    const faces=[];
    forTriangles(piece,f=>{faces.push(f)});
    piece.tree=tree(faces);
  }
  return piece.tree;
}
function collectCrossings(a,b,cells){
  if(!overlaps(a,b)||boxCovered(a,b,cells))return;
  if(a.faces&&b.faces){
    for(const fa of a.faces)if(overlaps(fa,b)&&!boxCovered(fa,b,cells)){
      for(const fb of b.faces){
        const h=crossing(fa,fb);
        if(h){
          const key=Math.floor(h[0]/CELL)+','+Math.floor(h[1]/CELL)+','+Math.floor(h[2]/CELL);
          if(!cells.has(key))cells.set(key,h);
        }
      }
    }
    return;
  }
  if(a.faces){collectCrossings(a,b.left,cells);collectCrossings(a,b.right,cells);return;}
  if(b.faces){collectCrossings(a.left,b,cells);collectCrossings(a.right,b,cells);return;}
  if((a.maxX-a.minX)+(a.maxY-a.minY)+(a.maxZ-a.minZ)>=(b.maxX-b.minX)+(b.maxY-b.minY)+(b.maxZ-b.minZ)){
    collectCrossings(a.left,b,cells);collectCrossings(a.right,b,cells);
  }else{collectCrossings(a,b.left,cells);collectCrossings(a,b.right,cells);}
}
function clusterCells(cells,radius=58){
  const pts=[...cells.values()];
  if(!pts.length)return [];
  const r2=radius*radius,used=new Uint8Array(pts.length),out=[];
  for(let i=0;i<pts.length;i++){
    if(used[i])continue;
    used[i]=1;const q=[pts[i]];
    for(let h=0;h<q.length;h++){
      const p=q[h];
      for(let j=i+1;j<pts.length;j++)if(!used[j]){
        const o=pts[j],dx=p[0]-o[0],dy=p[1]-o[1],dz=p[2]-o[2];
        if(dx*dx+dy*dy+dz*dz<=r2){used[j]=1;q.push(o);}
      }
    }
    let cx=0,cy=0,cz=0,minX=Infinity,minY=Infinity,minZ=Infinity,maxX=-Infinity,maxY=-Infinity,maxZ=-Infinity;
    for(const p of q){
      cx+=p[0];cy+=p[1];cz+=p[2];
      minX=Math.min(minX,p[0]);maxX=Math.max(maxX,p[0]);
      minY=Math.min(minY,p[1]);maxY=Math.max(maxY,p[1]);
      minZ=Math.min(minZ,p[2]);maxZ=Math.max(maxZ,p[2]);
    }
    cx/=q.length;cy/=q.length;cz/=q.length;
    let best=q[0],bd=Infinity;
    for(const p of q){
      const d=(p[0]-cx)**2+(p[1]-cy)**2+(p[2]-cz)**2;
      if(d<bd){bd=d;best=p;}
    }
    out.push({point:best,cells:q.length,span:Math.round(Math.hypot(maxX-minX,maxY-minY,maxZ-minZ))});
  }
  return out.sort((a,b)=>b.cells-a.cells||b.span-a.span||b.point[1]-a.point[1]||b.point[0]-a.point[0]).slice(0,4);
}

const straps={
  Strap_Top:'顶部头带',Strap_Temple_L:'左侧头带',Strap_Temple_R:'右侧头带',
  Strap_Jaw_L:'左下颌带',Strap_Jaw_R:'右下颌带',Rear:'后脑固定片',
  DiverWebTop:'上面镜带',DiverWebBase:'下面镜带',Industrial_Dual:'半面罩带',
  SC_Pad_L:'左肩带',SC_Pad_R:'右肩带',SC_Webbing_L:'左胸带',SC_Webbing_R:'右胸带',
  SC_Hip_L:'左腰带',SC_Hip_R:'右腰带',Buoyancy_Cell:'背心肩带'
};
const hoses={LP_HOSE:'供气管',Flex_Primary:'主二级头管',Flex_Spare:'备用二级头管',Flex_Console:'仪表管'};
const fabric={Spine:'上衣',Arm_L:'左袖',Arm_R:'右袖',Elbow_L:'左前臂',Elbow_R:'右前臂',
  Hand_L:'左手套',Hand_R:'右手套',Hood:'头套',Pelvis:'裤腰',Thigh_L:'左裤腿',Thigh_R:'右裤腿',
  Knee_L:'左裤管下段',Knee_R:'右裤管下段'};
const locks={HairRoot:'发顶',HairFront:'刘海',HairSide_L:'左鬓发',HairSide_R:'右鬓发',HairBack:'后发',HairTail:'发束'};
function classify(node,mat){
  if(node.extra)return ['extra',(node.up?.meta?.label||node.up?.name||node.name).replace(/\.(glb|obj)$/i,'')];
  const name=node.name;
  if(Object.hasOwn(locks,name)&&/^Hair[AB]?$/.test(mat))return ['hair',locks[name]];
  if(Object.hasOwn(straps,name)&&/^(Nylon|Graphite|BlackRubber)$/.test(mat))return ['strap',straps[name]];
  if(Object.hasOwn(hoses,name)&&/^(BlackRubber|SoftCupHose|Gold)$/.test(mat))return ['hose',hoses[name]];
  if(name.startsWith('Hand_') && !/^(Gauntlet|Glove)/.test(mat))return;
  if(name.startsWith('Knee_') && !/^(Pant|Trouser)/.test(mat))return;
  if(Object.hasOwn(fabric,name)&&/^(PM_Suit|PM_Panel|Overlay|Inlay|MaskHood|SuitLip|JacketBand|Piping|Pant|PantTrim|TrouserBand|Gauntlet|GlovePad|GloveEdge|GloveTrim)$/.test(mat))return ['cloth',fabric[name]];
}

// A scan is intentionally ephemeral. Results store clustered crossing points
// per part pair, never the temporary BVHs, actor mesh data or camera state.
export function inspectFit(model,scope='both',options={}){
  const groups=new Map(),hits=[];
  for(const node of model.nodes){
    if(node.measure || (scope==='body'&&!node.avatar) || (scope==='gear'&&node.avatar))continue;
    for(const [key,mesh] of Object.entries(node.data)){
      const kind=classify(node,key);
      if(!kind || !mesh.i.length)continue;
      const keyNode=node.extra && node.up?.extra ? node.up : node;
      if(!groups.has(keyNode))groups.set(keyNode,{name:keyNode.name,kind:kind[0],label:kind[1],pieces:[]});
      groups.get(keyNode).pieces.push(part(node,mesh));
    }
  }
  for(const [one,two] of [['hair','strap'],['hair','cloth'],['hair','hose'],['hair','extra'],['hose','cloth'],['hose','extra'],['strap','cloth'],['strap','extra'],['hose','strap'],['extra','cloth']]){
    for(const a of groups.values())if(a.kind===one){
      for(const b of groups.values())if(b.kind===two){
        const cells=new Map();
        for(const s of a.pieces)for(const t of b.pieces)if(overlaps(s,t))collectCrossings(getTree(s),getTree(t),cells);
        const rawClusters=clusterCells(cells);
        const filtered=(one==='strap'||one==='extra')&&two==='cloth'&&rawClusters.length>1&&rawClusters[0].cells>=3
          ? rawClusters.filter(c=>c.cells>1) : rawClusters;
        const kept=options.ignoreContact
          ? filtered.filter(c=>!((one==='strap'&&two==='cloth')||(one!=='hair'&&c.cells===1&&c.span<10)))
          : filtered;
        const pair=a.label+' × '+b.label;
        kept.forEach((c,idx)=>{
          const contact=(one==='strap'&&two==='cloth')||(one!=='hair'&&c.cells===1&&c.span<10);
          hits.push({
            point:c.point,pair,
            label:kept.length>1?pair+' · '+(idx+1)+'/'+kept.length:pair,
            names:[a.name,b.name],kind:one,
            region:idx+1,regions:kept.length,span:c.span,cells:c.cells,contact
          });
        });
      }
    }
  }
  return hits;
}

export function surfaceCrossing(nodeA,meshA,nodeB,meshB){
  return firstIntersection(part(nodeA,meshA),part(nodeB,meshB));
}
