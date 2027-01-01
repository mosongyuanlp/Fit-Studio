import { at, compose, cross, dot, sub, world } from '../core/math.js';
import { objectTypes } from '../project/objects.js';
import { clearanceMove, enclosingNode } from './clearance.js';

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

function part(node,mesh,base){
  const t=base?compose(base,world(node)):world(node),v=mesh.v,pts=[];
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
// Partition the range in place around the median centroid on one axis.
// Quickselect avoids the repeated full sorts and copies of the first version.
function partition(faces,lo,hi,mid,field){
  let i=lo,j=hi-1;
  const key=f=>f[field]+f[field==='minX'?'maxX':field==='minY'?'maxY':'maxZ'];
  while(i<j){
    const pivot=key(faces[(i+j)>>1]);
    let a=i,b=j;
    while(a<=b){
      while(key(faces[a])<pivot)a++;
      while(key(faces[b])>pivot)b--;
      if(a<=b){const t=faces[a];faces[a]=faces[b];faces[b]=t;a++;b--;}
    }
    if(mid<=b)j=b;else if(mid>=a)i=a;else return;
  }
}
function buildTree(faces,lo,hi){
  let minX=Infinity,minY=Infinity,minZ=Infinity,maxX=-Infinity,maxY=-Infinity,maxZ=-Infinity;
  for(let k=lo;k<hi;k++){
    const f=faces[k];
    if(f.minX<minX)minX=f.minX;if(f.maxX>maxX)maxX=f.maxX;
    if(f.minY<minY)minY=f.minY;if(f.maxY>maxY)maxY=f.maxY;
    if(f.minZ<minZ)minZ=f.minZ;if(f.maxZ>maxZ)maxZ=f.maxZ;
  }
  const box={minX,minY,minZ,maxX,maxY,maxZ};
  if(hi-lo<=10)return {...box,faces:faces.slice(lo,hi)};
  const sx=maxX-minX,sy=maxY-minY,sz=maxZ-minZ;
  const field=sx>=sy&&sx>=sz?'minX':sy>=sz?'minY':'minZ';
  const mid=(lo+hi)>>1;
  partition(faces,lo,hi,mid,field);
  return {...box,left:buildTree(faces,lo,mid),right:buildTree(faces,mid,hi)};
}
function tree(faces){
  return buildTree(faces,0,faces.length);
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
    out.push({point:best,samples:q,cells:q.length,span:Math.round(Math.hypot(maxX-minX,maxY-minY,maxZ-minZ))});
  }
  return out.sort((a,b)=>b.cells-a.cells||b.span-a.span||b.point[1]-a.point[1]||b.point[0]-a.point[0]).slice(0,4);
}

const straps={
  Strap_Top_L:'左顶部头带',Strap_Top_R:'右顶部头带',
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

// Props held by one of the two layers are separated from scene objects.
function kindOf(a,b){
  if(a.kind==='object'&&b.kind==='object')return 'object';
  if(a.kind==='actor'&&b.kind==='actor')return 'actors';
  const actor=a.kind==='actor'?a:b,object=a.kind==='object'?a:b;
  return object.layer.object?.parent?.actor===actor.id?'held':'mixed';
}

// World-space bounds of one node mesh without allocating point arrays.
function worldBox(node,mesh,base){
  const t=compose(base,world(node)),v=mesh.v,p=t.p,r=t.r;
  const box={minX:Infinity,minY:Infinity,minZ:Infinity,maxX:-Infinity,maxY:-Infinity,maxZ:-Infinity};
  for(let k=0;k<v.length;k+=3){
    const x=v[k],y=v[k+1],z=v[k+2];
    const wx=p[0]+r[0][0]*x+r[1][0]*y+r[2][0]*z;
    const wy=p[1]+r[0][1]*x+r[1][1]*y+r[2][1]*z;
    const wz=p[2]+r[0][2]*x+r[1][2]*y+r[2][2]*z;
    if(wx<box.minX)box.minX=wx;if(wx>box.maxX)box.maxX=wx;
    if(wy<box.minY)box.minY=wy;if(wy>box.maxY)box.maxY=wy;
    if(wz<box.minZ)box.minZ=wz;if(wz>box.maxZ)box.maxZ=wz;
  }
  return box;
}
// A crossing region smaller than 12 mm is grazing contact, independent of cell alignment.
function shallow(c){return c.span<12;}
// Name the surface carried by a joint, not the joint used to pose it.
const sceneSurfaces={
  Pelvis:'骨盆',Spine:'躯干',Neck:'颈部',Head:'头部',Hood:'头套',
  Arm_L:'左上臂',Arm_R:'右上臂',Elbow_L:'左前臂',Elbow_R:'右前臂',
  Hand_L:'左手',Hand_R:'右手',Thigh_L:'左大腿',Thigh_R:'右大腿',
  Knee_L:'左小腿',Knee_R:'右小腿',Foot_L:'左脚',Foot_R:'右脚',
  ...locks,...straps,...hoses,
  HEAD_PM:'面罩',BACK_SCBA:'背具',LDV:'调节器',PM_02_Panoramic:'面罩视窗',PM_03_Frame:'面罩框',
  Gas_Visor:'弧面镜窗',Gas_Skirt:'面体',Gas_Voice:'传声盘',Gas_Cup:'口鼻杯',Gas_Exhale:'下置阀罩',
  Gas_Drink:'饮水管',Gas_Canister:'侧置滤罐',Gas_Port_L:'左侧口',Gas_Port_R:'右侧口',
  Divator:'潜水全面罩',Divator_Visor:'面罩视窗',Divator_Frame:'面罩框',Divator_Skirt:'面裙',
  Divator_OralNasal:'口鼻内罩',Divator_Connector:'通信口盖',Divator_Valve:'呼吸阀',
  SC_01_Backplate:'背板',SC_02_Cylinder:'气瓶',SC_03_Cinch:'气瓶固定带',SC_04_Valve:'气瓶阀',
  SC_05_HP_Hose:'高压管',SC_06_Gauge:'压力表',SC_07_BeltLatch:'腰带扣',
  ScubaCylinder:'潜水气瓶',Buoyancy_Cell:'浮力背心',Inflator:'充气阀'
};
function scenePart(layer,node){
  const kind=layer.object?.kind;
  if(layer.object)return Object.hasOwn(objectTypes,kind)
    ?{key:'object:'+kind,label:objectTypes[kind].name}
    :{key:'object:other',label:'场景物件'};
  if(node.extra){
    const handle=layer.model.handles?.[node.up?.name];
    const label=(handle?.label||node.up?.meta?.label||'').replace(/\.(glb|obj)$/i,'').trim();
    return {key:'extra:'+label,label:label?'挂件 · '+label:'挂件'};
  }
  for(let n=node;n;n=n.up){
    const label=Object.hasOwn(sceneSurfaces,n.name)?sceneSurfaces[n.name]:layer.model.handles?.[n.name]?.label;
    if(label)return {key:'actor:'+n.name,label};
  }
  return {key:'actor:other',label:'其他部位'};
}

// Keep real, ordered pairs rather than combining two independent lists of sides.
// The original region sample comes first, including ties at exactly the same point.
function regionMatches(region,tags){
  const nearest=new Map();
  function consider({key,parts,sides,point}){
    const dx=point[0]-region.point[0],dy=point[1]-region.point[1],dz=point[2]-region.point[2];
    const distance=dx*dx+dy*dy+dz*dz;
    if(!nearest.has(key)||distance<nearest.get(key).distance){
      nearest.set(key,{distance,match:{parts,sides,point}});
    }
  }
  consider(tags.get(region.point)[0]);
  for(const sample of region.samples)for(const tag of tags.get(sample))consider(tag);
  return Array.from(nearest.values(),entry=>entry.match);
}

function enclosure(outer,inner,piece,reverse){
  const shell=enclosingNode(outer,inner,piece);
  if(!shell)return;
  const b=inner.box,node=inner.nodes[0].node;
  const whole=inner.kind==='actor'&&inner.nodes.some(n=>n.node!==node);
  const sides=[scenePart(outer.layer,shell),whole?{key:'actor:whole',label:'人物整体'}:scenePart(inner.layer,node)];
  const names=[shell.name,whole?inner.id:node.name];
  if(reverse){sides.reverse();names.reverse();}
  const point=[(b.minX+b.maxX)/2,(b.minY+b.maxY)/2,(b.minZ+b.maxZ)/2];
  return {enclosed:inner.id,point,cells:0,span:Math.round(Math.hypot(b.maxX-b.minX,b.maxY-b.minY,b.maxZ-b.minZ)),
    matches:[{point,parts:names.join(' × '),sides}]};
}

// Cross-layer scan: actors against each other, held props and scene objects.
// Each layer keeps its own ephemeral BVH and only overlapping node pairs are
// materialised, so a two-person scene stays interactive on a laptop.
// The floor is skipped; ground contact is expected.
export function inspectScene(layers,options={}){
  const sets=[];
  for(const layer of layers){
    if(layer.ground||!layer.model||layer.object?.visible===false)continue;
    const nodes=[],box={minX:Infinity,minY:Infinity,minZ:Infinity,maxX:-Infinity,maxY:-Infinity,maxZ:-Infinity};
    for(const node of layer.model.nodes){
      if(node.measure)continue;
      for(const mesh of Object.values(node.data)){
        if(!mesh.i.length)continue;
        const b=worldBox(node,mesh,layer.transform);
        nodes.push({node,mesh,box:b,piece:null});
        box.minX=Math.min(box.minX,b.minX);box.maxX=Math.max(box.maxX,b.maxX);
        box.minY=Math.min(box.minY,b.minY);box.maxY=Math.max(box.maxY,b.maxY);
        box.minZ=Math.min(box.minZ,b.minZ);box.maxZ=Math.max(box.maxZ,b.maxZ);
      }
    }
    if(!nodes.length)continue;
    const actor=layer.actor,object=layer.object;
    sets.push({layer,nodes,box,
      kind:actor?'actor':'object',
      id:actor?actor.id:object.id,
      name:actor?actor.name:(object?.name||'物件')});
  }
  const nameCount=new Map();
  for(const s of sets)nameCount.set(s.name,(nameCount.get(s.name)||0)+1);
  const title=s=>nameCount.get(s.name)>1?s.name+' ('+s.id+')':s.name;
  const hits=[];
  for(let i=0;i<sets.length;i++)for(let j=i+1;j<sets.length;j++){
    const a=sets[i],b=sets[j];
    if(!overlaps(a.box,b.box))continue;
    const cells=new Map(),tags=new Map(),samples=new Map();
    const piece=(set,item)=>item.piece||(item.piece=part(item.node,item.mesh,set.layer.transform));
    for(const s of a.nodes){
      if(!overlaps(s.box,b.box))continue;
      for(const t of b.nodes){
        if(!overlaps(s.box,t.box))continue;
        // Coverage pruning applies only to this mesh pair. A hand and a sleeve
        // may both cross a case inside the same 18 mm cell.
        samples.clear();
        collectCrossings(getTree(piece(a,s)),getTree(piece(b,t)),samples);
        if(!samples.size)continue;
        const sides=[scenePart(a.layer,s.node),scenePart(b.layer,t.node)];
        const key=JSON.stringify(sides.map(side=>side.key)),parts=s.node.name+' × '+t.node.name;
        for(const [cell,point] of samples){
          // One vote per cell for clustering, regardless of the number of surfaces.
          if(!cells.has(cell)){
            cells.set(cell,point);
            tags.set(point,[]);
          }
          tags.get(cells.get(cell)).push({key,parts,sides,point});
        }
      }
    }
    const clusters=cells.size?clusterCells(cells):[enclosure(a,b,piece,false)||enclosure(b,a,piece,true)].filter(Boolean);
    const kept=options.ignoreContact?clusters.filter(c=>c.enclosed||!shallow(c)):clusters;
    if(!kept.length)continue;
    const pair=title(a)+' × '+title(b);
    const pairKey=a.kind+':'+a.id+'|'+b.kind+':'+b.id;
    const moves=[];
    for(const target of [a,b]){
      if(target.move===undefined)target.move=clearanceMove(target,sets);
      if(target.move)moves.push({...target.move,name:title(target)});
    }
    if(kept[0].enclosed===b.id)moves.reverse();
    kept.forEach((c,idx)=>{
      const contact=!c.enclosed&&shallow(c);
      const matches=c.matches||regionMatches(c,tags);
      hits.push({
        ...matches[0],matches,pair,pairKey,moves,
        ...(c.enclosed?{enclosed:c.enclosed,enclosedName:title(c.enclosed===a.id?a:b),containerName:title(c.enclosed===a.id?b:a)}:{}),
        label:kept.length>1?pair+' · '+(idx+1)+'/'+kept.length:pair,
        names:[a.id,b.id],kinds:[a.kind,b.kind],
        kind:kindOf(a,b),
        region:idx+1,regions:kept.length,span:c.span,cells:c.cells,contact
      });
    });
  }
  return hits.sort((x,y)=>y.cells-x.cells||y.span-x.span||x.label.localeCompare(y.label));
}
