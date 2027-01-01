import { cross, dot, sub } from '../core/math.js';
import { objectRange } from '../project/objects.js';

// Material meshes can contain many disconnected solids (e.g. all bench legs).
// Weld cap vertices, then propagate winding across each closed component.
function closedShells({pts,indices}){
  const ids=new Map(),edges=new Map(),faces=[];
  const vertices=pts.map(p=>{
    const key=p.join(',');
    if(!ids.has(key))ids.set(key,ids.size);
    return ids.get(key);
  });
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i],b=indices[i+1],c=indices[i+2];
    const p=pts[a],n=cross(sub(pts[b],p),sub(pts[c],p));
    if(!dot(n,n))continue;
    const x=vertices[a],y=vertices[b],z=vertices[c];
    const face={p,n,edges:[],sign:0};
    faces.push(face);
    for(const [from,to] of [[x,y],[y,z],[z,x]]){
      const key=Math.min(from,to)*ids.size+Math.max(from,to);
      if(!edges.has(key))edges.set(key,[]);
      const edge=edges.get(key);
      edge.push({face,direction:from<to?1:-1});
      face.edges.push(edge);
    }
  }
  const shells=[];
  for(const first of faces){
    if(first.sign)continue;
    const queue=[first];
    first.sign=1;
    let closed=true;
    for(const face of queue)for(const edge of face.edges){
      if(edge.length!==2){closed=false;continue;}
      const other=edge[0].face===face?edge[1].face:edge[0].face;
      const sign=-face.sign*edge[0].direction*edge[1].direction;
      if(!other.sign){other.sign=sign;queue.push(other);}
      else if(other.sign!==sign)closed=false;
    }
    if(closed)shells.push(queue.map(({p,n,sign})=>({p,n:sign===1?n:n.map(v=>-v)})));
  }
  return shells;
}

// A strict half-space test is sufficient for convex solids. For a concave
// shell it only certifies its kernel. An uncertain result stays unreported.
function inside(shell,inner,piece){
  const start=piece(inner,inner.nodes[0]).pts[0];
  const sign=Math.sign(dot(shell[0].n,sub(start,shell[0].p)));
  if(!sign)return false;
  for(const {n,p} of shell){
    const x=n[0]*sign,y=n[1]*sign,z=n[2]*sign;
    const limit=sign*dot(n,p)+1e-5*Math.sqrt(dot(n,n));
    for(const item of inner.nodes){
      const b=item.box;
      if(x*(x>0?b.minX:b.maxX)+y*(y>0?b.minY:b.maxY)+z*(z>0?b.minZ:b.maxZ)>limit)continue;
      for(const q of piece(inner,item).pts)if(x*q[0]+y*q[1]+z*q[2]<=limit)return false;
    }
  }
  return true;
}

export function enclosingNode(outer,inner,piece){
  const b=inner.box;
  for(const item of outer.nodes){
    const a=item.box;
    if(a.minX>=b.minX||a.maxX<=b.maxX||a.minY>=b.minY||a.maxY<=b.maxY||a.minZ>=b.minZ||a.maxZ<=b.maxZ)continue;
    item.shells??=closedShells(piece(outer,item));
    if(item.shells.some(shell=>inside(shell,inner,piece)))return item.node;
  }
}

// Keep height, rotation and scale fixed. Find the shortest whole-mm move
// along X or Z that leaves a 2 mm gap from every visible layer's bounds.
export function clearanceMove(target,sets){
  const o=target.layer.object;
  if(!o||o.parent||!o.position)return null;
  const b=target.box,gap=2;
  let best=null;
  for(const [axis,along,across] of [[2,'Z','X'],[0,'X','Z']]){
    const intervals=[];
    for(const other of sets){
      if(other===target)continue;
      const a=other.box;
      if(a.maxY+gap<=b.minY||a.minY-gap>=b.maxY||
        a['max'+across]+gap<=b['min'+across]||a['min'+across]-gap>=b['max'+across])continue;
      intervals.push([a['min'+along]-gap-b['max'+along],a['max'+along]+gap-b['min'+along]]);
    }
    for(const [low,high] of intervals)for(const delta of [Math.ceil(high),Math.floor(low)]){
      if(!delta||Math.abs(o.position[axis]+delta)>objectRange||best&&Math.abs(delta)>=Math.abs(best.delta))continue;
      if(intervals.some(([lo,hi])=>delta>lo&&delta<hi))continue;
      best={id:o.id,axis,delta};
    }
  }
  return best;
}
