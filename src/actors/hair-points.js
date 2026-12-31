import { O, add, at, clamp, mul } from '../core/math.js';

// Values are local millimetres. Keep this list shared by the decoder, handles and UI.
export function hairPointSpecs(style) {
  if (style==='none') return {};
  const loose=['wave','long','bob'].includes(style);
  const points={
    crown:['发顶',14],capL:['左侧蓬度',12],capR:['右侧蓬度',12],
    fringeL:['左刘海',32],fringeR:['右刘海',32],
    sideL:['左鬓发梢',loose?80:32],sideR:['右鬓发梢',loose?80:32],
    back:['后发中央',loose?88:28]
  };
  if(loose) Object.assign(points,{
    bendL:['左鬓中段',48],bendR:['右鬓中段',48],
    nape:['后颈弧度',48],backL:['左后发梢',88],backR:['右后发梢',88]
  });
  if(style==='pony') Object.assign(points,{bow:['马尾中段',68],tip:['马尾发梢',105]});
  if(style==='bun') points.bun=['发髻中心',18];
  return points;
}

export function setHairPoint(h,id,value) {
  const spec=hairPointSpecs(h.style)[id];
  if(!Array.isArray(spec)||!Array.isArray(value)||value.length!==3||!value.every(Number.isFinite))return;
  const v=value.map(x=>Math.round(clamp(x,-spec[1],spec[1])*10)/10);
  if(v.some(Boolean))(h.points??={})[id]=v;
  else if(h.points){
    delete h.points[id];
    if(!Object.keys(h.points).length)delete h.points;
  }
}

// Deform guide curves before sampling. Frames and highlights are regenerated
// from the edited centreline, without translating the roots or the scalp.
export function createHairSculpt(ctx,h){
  const specs=hairPointSpecs(h.style), controls=ctx.roots.hairPoints={};
  function anchor(id,p){
    const [label,limit]=specs[id];
    controls[id]={id,label,limit,node:ctx.g,local:at(ctx.tf,p)};
  }
  function falloff(x){
    const u=clamp(1-Math.abs(x),0,1);
    return u*u*(3-2*u);
  }
  function cap(base){
    const centers=[['crown',base(0,108),84],['capL',base(1.52,39),70],['capR',base(-1.52,39),70]];
    for(const [id,p] of centers)anchor(id,add(p,h.points?.[id]||O));
    const edits=centers.filter(([id])=>h.points?.[id]);
    if(!edits.length)return base;
    return (...args)=>{
      const p=base(...args);
      let q=p;
      for(const [id,c,r] of edits){
        const distance=Math.hypot(p[0]-c[0],p[1]-c[1],p[2]-c[2]);
        if(distance<r)q=add(q,mul(h.points[id],falloff(distance/r)));
      }
      return q;
    };
  }
  function bend(path,id,index,radius,weight,handle){
    const v=h.points?.[id];
    if(v && weight>0)for(let j=1;j<path.length;j++){
      const k=weight*falloff((j-index)/radius);
      if(k)path[j]=add(path[j],mul(v,k));
    }
    if(handle)anchor(id,path[index]);
  }
  function front(path,a,i,count,tied){
    const mid=Math.floor(count*.4);
    bend(path,a===1?'fringeL':'fringeR',tied?1:path.length-1,tied?2:3.7,
      .45+.55*falloff((i-mid)/count*1.7),i===mid);
  }
  function side(path,key,i,loose){
    const end=path.length-1,mid=end-2;
    if(loose)bend(path,'bend'+key,mid,2,1,i===3);
    bend(path,'side'+key,end,loose?2:3,1,i===3);
  }
  function back(path,i,loose,tied){
    if(!loose){
      bend(path,'back',tied?2:path.length-1,2.7,falloff((i-14)/16),i===14);
      return;
    }
    bend(path,'nape',4,2,1,i===14);
    const t=clamp((i-14)/10,-1,1);
    for(const [id,pos] of [['backL',-1],['back',0],['backR',1]]){
      bend(path,id,6,2,falloff(t-pos),i===14+pos*10);
    }
  }
  function tail(path,i){
    bend(path,'bow',3,3,1,i===0);
    bend(path,'tip',6,3,1,i===0);
    return path;
  }
  function bun(){
    const d=h.points?.bun||O;
    anchor('bun',add([0,3,-40],d));
    return d;
  }
  return {cap,front,side,back,tail,bun};
}
