import { clamp, deg } from '../core/math.js';
import { boundsOf, cameraAxes } from '../render/framing.js';
import { projection } from '../render/webgl.js';
import { composePlan } from './shot-plans.js';
import { need } from '../io/mesh-reader.js';

export const occlusionParts={mask:'面罩',head:'头部',person:'人物',held:'手持物件'};
export const blockerNames={actor:'另一人物',object:'场景物件',ground:'地面'};
export const WIDE_LIMIT=5;

const FULL=192,HALF=64,MIN_PIXELS=24;
const PARTS=['person','mask','head','held'];
const limits={mask:{hidden:.10,out:.08},head:{hidden:.10,out:.08},held:{hidden:.12,out:.12},person:{hidden:.12,out:.10}};
const blockers=new Set(['actor','object','ground']);

function inside(n,root){
  for(let a=n;a;a=a.up)if(a===root)return true;
  return false;
}

// Unlit ID pass for the occlusion check. Full red marks the active actor,
// full green its mask/face gear, half green the rest of the head and hair,
// full blue a prop held by that actor. Half red, blue and green name what
// stands in front: another actor, a scene object or the floor. Every part
// writes depth, so foreground pixels hide whatever stands behind them.
export function occlusionPass(active){
  return {kind:'id',colorFor({layer,n}){
    if(layer.actor){
      if(layer.actor.id!==active)return [.5,0,0];
      const roots=layer.model?.roots;
      if(roots?.mask && inside(n,roots.mask))return [1,1,0];
      if((roots?.skull && inside(n,roots.skull))||/^(Head|Hair)/.test(n.name||''))return [1,.5,0];
      return [1,0,0];
    }
    if(layer.object)return layer.object.parent?.actor===active?[0,0,1]:[0,0,.5];
    if(layer.ground)return [0,.5,0];
    return [0,0,0];
  }};
}

// The isolated pass keeps the active actor and props attached to them.
export function subjectFilter(active){
  return part=>part.layer.actor?.id===active || (part.layer.object?.parent?.actor===active);
}

export function subjectCorners(layers,active,include=null){
  const corners=[];
  for(const layer of layers){
    const own=layer.actor?.id===active || (layer.object?.parent?.actor===active);
    if(!own)continue;
    let box;
    const filter=include?arg=>include({layer,...arg}):undefined;
    try{box=boundsOf(layer,filter)}catch(e){continue}
    for(let i=0;i<8;i++)corners.push([i&1?box.hi[0]:box.lo[0],i&2?box.hi[1]:box.lo[1],i&4?box.hi[2]:box.lo[2]]);
  }
  return corners;
}

export function subjectEnvelope(corners,camera,ratio){
  if(!corners?.length)return {empty:true,behind:false,outside:false,centerOut:false};
  const view=gateView(camera,ratio);
  let front=0,minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
  let cx=0,cy=0,cz=0;
  for(const p of corners){
    cx+=p[0];cy+=p[1];cz+=p[2];
    const ndc=view(p);
    if(!ndc.front)continue;
    front++;
    if(ndc.x<minX)minX=ndc.x;if(ndc.x>maxX)maxX=ndc.x;
    if(ndc.y<minY)minY=ndc.y;if(ndc.y>maxY)maxY=ndc.y;
  }
  if(!front)return {empty:false,behind:true,outside:true,centerOut:true};
  const outside=front===corners.length && (maxX<-1||minX>1||maxY<-1||minY>1);
  const c=view([cx/corners.length,cy/corners.length,cz/corners.length]);
  const centerOut=!c.front||Math.abs(c.x)>1||Math.abs(c.y)>1;
  return {empty:false,behind:false,outside,centerOut};
}

// Same film gate as the WebGL shaders: ndc = v.xy * scale / w, w = 1 - vz * oblique.z.
export function gateView(camera,ratio){
  need(Number.isFinite(ratio)&&ratio>0,'画幅比例无效');
  const [x,y,z]=cameraAxes(camera);
  const [ox,oy,k]=projection(camera),t=camera.target;
  const sx=2/(ratio*camera.span),sy=2/camera.span;
  return p=>{
    const dx=p[0]-t[0],dy=p[1]-t[1],dz=p[2]-t[2];
    const vx=dx*x[0]+dy*x[1]+dz*x[2],vy=dx*y[0]+dy*y[1]+dz*y[2],vz=dx*z[0]+dy*z[1]+dz*z[2];
    const w=1-vz*k;
    if(w<=.02)return {x:Infinity,y:Infinity,front:false};
    return {x:vx*sx/w+ox,y:vy*sy/w+oy,front:true};
  };
}

// Pick a wider gate for the isolated pass so cropped parts stay countable.
// span*K with focal/K keeps the eye and the perspective divisor unchanged.
export function wideScale(corners,camera,ratio){
  if(!corners?.length)return 1.08;
  const view=gateView(camera,ratio);
  let max=1;
  for(const p of corners){
    const ndc=view(p);
    if(!ndc.front)return WIDE_LIMIT;
    max=Math.max(max,Math.abs(ndc.x),Math.abs(ndc.y));
  }
  return clamp(max*1.06,1.08,WIDE_LIMIT);
}

export function wideCamera(camera,k){
  const wide={...camera,span:camera.span*k};
  if(camera.focal)wide.focal=camera.focal/k;
  // The principal-point shift is in normalised coordinates of the original frame.
  if(camera.oblique){
    const [x,y,z]=camera.oblique;
    wide.oblique=[x/k,y/k,z];
  }
  return wide;
}

// Isolated gear cannot be blocked by another layer. Check its unlit silhouette
// for empty, edge-on or clipped views, in the final panel's pixel scale.
export function gearFootprint(data,w,h,width,height){
  need(data?.length===w*h*4 && w>0 && h>0,'无法读取装备轮廓');
  let left=w,right=-1,top=h,bottom=-1,count=0;
  for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i+=4){
    if(data[i]<FULL)continue;
    count++;
    left=Math.min(left,x);right=Math.max(right,x);
    top=Math.min(top,y);bottom=Math.max(bottom,y);
  }
  if(!count)return {issue:'未检出轮廓',width:0,height:0};
  const dx=Math.round((right-left+1)*width/w),dy=Math.round((bottom-top+1)*height/h);
  const edge=left===0||top===0||right===w-1||bottom===h-1;
  const tiny=count*width*height/(w*h)<MIN_PIXELS||Math.min(dx,dy)<3;
  return {issue:edge?'轮廓贴边':tiny?'轮廓过小':'',width:dx,height:dy};
}

function subjectOf(r,g,b){
  if(r>=FULL)return {person:true,mask:g>=FULL,head:g>=HALF};
  if(b>=FULL)return {held:true};
  return null;
}
function blockerAt(r,g,b){
  if(r>=FULL||b>=FULL)return '';
  if(r>=HALF)return 'actor';
  if(b>=HALF)return 'object';
  if(g>=HALF)return 'ground';
  return '';
}

// Compare the visible pass with the isolated subject at the same camera.
// Pixels of the subject covered by another layer are counted per blocker
// kind; pixels beyond the gate come from the wider isolated render.
// `factor` is the area of one wide pixel in ordinary gate pixels.
export function readOcclusion(visible,isolated,wide,factor=1){
  need(visible?.length && isolated?.length===visible.length && visible.length%4===0,'可见分区与孤立主体尺寸不一致');
  need(wide?.length && wide.length%4===0,'缺少出框估算像素');
  need(Number.isFinite(factor)&&factor>0,'出框换算倍率无效');
  const parts={};
  for(const key of PARTS)parts[key]={total:0,inFrame:0,shown:0,hidden:0,out:0,by:{actor:0,object:0,ground:0}};
  for(let i=0;i<isolated.length;i+=4){
    const subject=subjectOf(isolated[i],isolated[i+1],isolated[i+2]);
    if(!subject)continue;
    const front=blockerAt(visible[i],visible[i+1],visible[i+2]);
    for(const part of PARTS){
      if(!subject[part])continue;
      const row=parts[part];
      row.inFrame++;
      if(blockers.has(front)){row.hidden++;row.by[front]++;}
      else row.shown++;
    }
  }
  const counts={person:0,mask:0,head:0,held:0};
  for(let i=0;i<wide.length;i+=4){
    const subject=subjectOf(wide[i],wide[i+1],wide[i+2]);
    if(!subject)continue;
    for(const part of PARTS)if(subject[part])counts[part]++;
  }
  for(const key of Object.keys(parts)){
    const row=parts[key],n=counts[key];
    // A two-sigma margin keeps pixel quantisation from reporting false crops.
    const lower=Math.max(0,(n-2*Math.sqrt(n))*factor);
    row.total=Math.max(row.inFrame,lower);
    row.out=Math.max(0,row.total-row.inFrame);
    row.visibleRatio=row.total?row.shown/row.total:0;
    row.hiddenRatio=row.total?row.hidden/row.total:0;
    row.outRatio=row.total?row.out/row.total:0;
  }
  return parts;
}

// Each plan frames specific parts. Close-ups may crop the body on purpose;
// an action shot may crop the face; a top-down layout cannot see the face.
export function planFocus(planId,flags={}){
  const focus=[],crops=[];
  if(planId==='detail'){
    focus.push(flags.mask?'mask':'head');
  }else if(planId==='action'){
    if(flags.held)focus.push('held');
    focus.push('person');crops.push('person','mask');
  }else if(planId==='layout'){
    focus.push('person');if(flags.held)focus.push('held');
    crops.push('mask','head');
  }else if(planId==='wide'){
    focus.push('person');if(flags.held)focus.push('held');if(flags.mask)focus.push('mask');
  }else if(planId==='pack'){
    // The backpack close-up frames the pack; the rest of the body is cropped.
    focus.push('person');crops.push('person','mask','head','held');
  }else{
    focus.push('person');crops.push('mask','head','held');
  }
  return {focus,crops};
}

export function occlusionIssues(planId,parts,flags={}){
  if(!parts)return [];
  const {focus,crops}=planFocus(planId,flags);
  const issues=[];
  for(const part of focus){
    const row=parts[part],limit=limits[part];
    if(!row||row.total<MIN_PIXELS)continue;
    if(row.hiddenRatio>=limit.hidden)issues.push({part,kind:'hidden',ratio:row.hiddenRatio,limit:limit.hidden});
    if(!crops.includes(part)&&row.outRatio>=limit.out)issues.push({part,kind:'out',ratio:row.outRatio,limit:limit.out});
  }
  return issues.sort((a,b)=>b.ratio/b.limit-a.ratio/a.limit);
}

export function occlusionSummary(planId,parts,flags={}){
  const issues=occlusionIssues(planId,parts,flags);
  const {focus,crops}=planFocus(planId,flags);
  let hidden=0,out=0;
  for(const part of focus){
    const row=parts?.[part];
    if(!row||row.total<MIN_PIXELS)continue;
    hidden=Math.max(hidden,row.hiddenRatio);
    if(!crops.includes(part))out=Math.max(out,row.outRatio);
  }
  return {issues,hidden,out,level:issues.length?'warn':hidden>=.04||out>=.04?'note':'ok'};
}

// Weighted badness used only to rank trial angles against each other.
const weights={mask:1.2,head:1.2,held:1,person:.6};
export function occlusionScore(planId,parts,flags={}){
  if(!parts)return Infinity;
  const {focus,crops}=planFocus(planId,flags);
  let score=0;
  for(const part of focus){
    const row=parts[part];
    if(!row||row.total<MIN_PIXELS)continue;
    const w=weights[part]||1;
    score+=w*row.hiddenRatio+(crops.includes(part)?0:w*row.outRatio);
  }
  return score;
}

// Pre-export hint. Unlike a plan, a free camera has no stated intent: any
// blocked part matters, a cropped face matters, and whole-scene exports also
// flag a cropped person or held prop. A single-actor close-up may crop the body.
export function exportIssues(parts,flags={},whole=false,envelope=null){
  if(!parts)return [];
  if(envelope){
    if(envelope.empty)return [{part:'person',kind:'empty',ratio:1,limit:1}];
    if(envelope.behind)return [{part:'person',kind:'behind',ratio:1,limit:limits.person.out}];
    if(envelope.outside || (parts.person?.inFrame===0 && (envelope.centerOut || parts.person?.total>=MIN_PIXELS)))
      return [{part:'person',kind:'out',ratio:1,limit:limits.person.out}];
    if(!(parts.person?.total>=MIN_PIXELS))
      return [{part:'person',kind:'tiny',ratio:0,limit:1}];
  }
  const issues=[];
  const enough=row=>row&&row.total>=MIN_PIXELS;
  for(const part of ['mask','head','held','person']){
    const row=parts[part];
    if(!enough(row))continue;
    if(part==='mask'&&!flags.mask)continue;
    if(part==='held'&&!flags.held)continue;
    if(row.hiddenRatio>=limits[part].hidden)issues.push({part,kind:'hidden',ratio:row.hiddenRatio,limit:limits[part].hidden});
  }
  const face=flags.mask&&enough(parts.mask)?'mask':enough(parts.head)?'head':null;
  if(face&&parts[face].outRatio>=limits[face].out)issues.push({part:face,kind:'out',ratio:parts[face].outRatio,limit:limits[face].out});
  if(whole){
    if(enough(parts.person)&&parts.person.outRatio>=limits.person.out)issues.push({part:'person',kind:'out',ratio:parts.person.outRatio,limit:limits.person.out});
    if(flags.held&&enough(parts.held)&&parts.held.outRatio>=limits.held.out)issues.push({part:'held',kind:'out',ratio:parts.held.outRatio,limit:limits.held.out});
  }
  return issues.sort((a,b)=>b.ratio/b.limit-a.ratio/a.limit);
}

export function blockerOf(row){
  const by=row.by;
  return by.actor>=by.object&&by.actor>=by.ground?'actor':by.object>=by.ground?'object':'ground';
}

const percentText=v=>Math.round(v*100)+'%';
export function describeIssue(issue,row){
  if(issue.kind==='empty')return '当前导出范围没有可见模型';
  if(issue.kind==='behind')return occlusionParts[issue.part]+'位于镜头后方，未进入画幅';
  if(issue.kind==='tiny')return occlusionParts[issue.part]+'在画面中占比过小，无法判断遮挡';
  if(issue.kind==='out')return occlusionParts[issue.part]+'有 '+percentText(issue.ratio)+' 超出画幅';
  return occlusionParts[issue.part]+'被'+blockerNames[blockerOf(row)]+'遮挡 '+percentText(issue.ratio);
}
// Try nearby horizontal and vertical angles around the same target.
// Only accept a change that measurably lowers the weighted badness.
export function suggestAngle(plan,options,measure,flags={}){
  need(typeof measure==='function','缺少遮挡测量函数');
  let base;
  try{base=occlusionScore(plan.id,measure(composePlan(plan,options).camera),flags);}catch(e){return null}
  if(!(base>0))return null;
  let best=null;
  for(const [key,delta] of [['turn',15],['turn',-15],['turn',30],['turn',-30],['tilt',10],['tilt',-10]]){
    const next={...options,[key]:(options[key]||0)+delta};
    if(key==='tilt'){
      const pitch=plan.pitch+next.tilt*deg;
      if(pitch<-85*deg||pitch>85*deg)continue;
    }
    let parts;
    try{parts=measure(composePlan(plan,next).camera);}catch(e){continue}
    const score=occlusionScore(plan.id,parts,flags);
    if(score<=base-.03&&(!best||score<best.score-.001))best={key,delta,score,base,parts,options:next};
  }
  return best;
}
