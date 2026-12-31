import { add, at, clamp, compose, deg, dot, mix, mul, mv, sub, world } from '../core/math.js';
import { aspectRatio, cameraOf } from '../project/world.js';
import { need } from '../io/mesh-reader.js';
import { wardrobe } from '../equipment/registry.js';
import { cameraAxes } from '../render/framing.js';

const centre=points=>{
  const lo=[Infinity,Infinity,Infinity],hi=lo.map(v=>-v);
  for(const p of points)for(let j=0;j<3;j++){
    lo[j]=Math.min(lo[j],p[j]);hi[j]=Math.max(hi[j],p[j]);
  }
  return mix(lo,hi,.5);
};

// An envelope per visible mesh retains protruding props, fins and hoses.
// Never include the floor in the subject or a 6 m floor will shrink a portrait.
function envelope(vertices,transform){
  const lo=[Infinity,Infinity,Infinity],hi=lo.map(v=>-v);
  for(let i=0;i<vertices.length;i+=3)for(let j=0;j<3;j++){
    const value=vertices[i+j];
    if(value<lo[j])lo[j]=value;
    if(value>hi[j])hi[j]=value;
  }
  return Array.from({length:8},(_,i)=>at(transform,lo.map((v,j)=>i&(1<<j)?hi[j]:v)));
}
function inside(n,root){
  for(let a=n;a;a=a.up)if(a===root)return true;
  return false;
}
function describeLayer(layer,include){
  const points=[],head=[],back=[],hands=[],carried=[],roots=layer.model.roots;
  let visibleMask=false;
  const handItems=new Set(layer.actor?.state.extras.filter(o=>/^Hand_/.test(o.anchor)).map(o=>o.id));
  for(const n of layer.model.nodes){
    if(n.measure)continue;
    const transform=compose(layer.transform,world(n));
    for(const [key,mesh] of Object.entries(n.data)){
      if(!mesh.v.length||!include({layer,n,key}))continue;
      const corners=envelope(mesh.v,transform);
      points.push(...corners);
      if(!layer.actor)continue;
      const onMask=inside(n,roots.mask);
      if(onMask)visibleMask=true;
      if(onMask||inside(n,roots.skull)||/^(Head|Hair)/.test(n.name))head.push(...corners);
      if(inside(n,roots.pack))back.push(...corners);
      if(/^Hand_/.test(n.name))hands.push(...corners);
      if(n.extra&&handItems.has(n.up?.name))carried.push(...corners);
    }
  }
  if(!points.length)return null;
  const center=centre(points);
  if(!layer.actor)return {object:layer.object,points,center};
  const base=layer.transform;
  const face=roots.skull?compose(base,world(roots.skull)):base;
  const front=base.r[2],direction=face.r[2];
  const yaw=Math.atan2(front[0],front[2]);
  const faceYaw=Math.hypot(direction[0],direction[2])<.1?yaw:Math.atan2(direction[0],direction[2]);
  return {actor:layer.actor,points,head,back,hands,carried,visibleMask,center,yaw,faceYaw,facePitch:Math.asin(clamp(direction[1],-1,1))};
}

// The shader uses w = 1 - 12*z/(focal*span). Each side of the image
// gives a linear inequality in span. Solve both pairs for the tightest
// target on the middle depth plane, allowing asymmetric perspective.
export function fitShotView(points,{yaw,pitch,focal,aspect,fill=.86,placement='center'}){
  need(points.length>0 && fill>0 && fill<1,'所选范围没有可用于取景的模型');
  const axes=cameraAxes({yaw,pitch}),ratio=aspectRatio(aspect,1);
  const mid=centre(points),k=focal?12/focal:0;
  const offset=placement==='left'?-1/6:placement==='right'?1/6:0;
  const half=[ratio*fill*(.5-Math.abs(offset)),fill/2],a=[-Infinity,-Infinity],b=[-Infinity,-Infinity];
  let near=0,far=0;
  for(const point of points){
    const d=sub(point,mid),z=dot(d,axes[2]);
    near=Math.max(near,z);far=Math.min(far,z);
    for(let i=0;i<2;i++){
      // A thirds placement narrows the allowed horizontal range while
      // keeping the subject inside the frame even at different depths.
      const x=(dot(d,axes[i])+(i===0?offset*ratio*k*z:0))/half[i];
      a[i]=Math.max(a[i],x+k*z);b[i]=Math.max(b[i],-x+k*z);
    }
  }
  const shift=(near+far)/2,depth=(near-far)/2;
  need(depth<19999,'场景纵深超出相机范围，请缩小人物间距或改变角度');
  const span=Math.max(32,(a[0]+b[0])/2-k*shift,(a[1]+b[1])/2-k*shift,k*depth/(1-depth/20000)*1.001);
  const target=add(mid,mv(axes,[(a[0]-b[0])*half[0]/2-offset*ratio*(span+k*shift),(a[1]-b[1])*half[1]/2,shift]));
  return cameraOf({yaw,pitch,roll:0,span,target,aspect,focal});
}

function spread(rows,yaw){
  const right=cameraAxes({yaw,pitch:0})[0];
  const xs=rows.map(row=>dot(row.center,right)).sort((a,b)=>a-b);
  let score=0;
  for(let i=1;i<xs.length;i++)score+=Math.min(1,(xs[i]-xs[i-1])/570);
  return score;
}

// Test the line to the subject against a conservative screen-space box.
// This ranks views, it is not a per-pixel visibility guarantee.
function blockers(points,obstacles,yaw,pitch){
  const anchor=centre(points),axes=cameraAxes({yaw,pitch});
  return obstacles.filter(row=>{
    const lo=[Infinity,Infinity,Infinity],hi=lo.map(v=>-v);
    for(const p of row.points){
      const d=sub(p,anchor);
      for(let j=0;j<3;j++){
        const t=dot(d,axes[j]);
        lo[j]=Math.min(lo[j],t);hi[j]=Math.max(hi[j],t);
      }
    }
    return hi[2]>35 && lo[0]<0&&hi[0]>0 && lo[1]<0&&hi[1]>0;
  }).length;
}
function selectAngle(ideal,pitch,points,obstacles,people=[]){
  let best=-Infinity,angle=ideal;
  for(const step of [0,1,-1,2,-2,3,-3,4,-4,5,-5,6,-6]){
    const yaw=ideal+step*15*deg;
    const score=spread(people,yaw)*2+.36*Math.cos(yaw-ideal)
      +people.reduce((n,r)=>n+.14*Math.cos(yaw-r.faceYaw),0)-blockers(points,obstacles,yaw,pitch)*5;
    if(score>best){best=score;angle=yaw}
  }
  return angle;
}

export function shotPlans(layers,active,include=()=>true){
  const rows=layers.filter(l=>!l.ground).map(l=>describeLayer(l,include)).filter(Boolean);
  const people=rows.filter(r=>r.actor),subject=people.find(r=>r.actor.id===active);
  need(subject,'当前没有可见主体，请切换人物或装备显示范围');
  const props=rows.filter(r=>r.object),others=rows.filter(r=>r!==subject);
  const held=props.filter(p=>p.object.parent?.actor===active);
  const ensemble=[...people,...props.filter(p=>p.object.parent)].flatMap(r=>r.points);
  const group=people.length>1,kit=subject.actor.state.kit;
  const mask=kit.mask!=='none'&&subject.visibleMask;
  const pack=kit.pack!=='none'&&subject.back.length;
  const subjectName=subject.actor.name;
  const slots=[];
  function plan(id,name,reason,points,yaw,pitch,focal,aspect,obstacles,cast=[]){
    const angle=selectAngle(yaw,pitch,points,obstacles,cast);
    slots.push({id,name,reason,points,obstacles,yaw:angle,pitch,focal,aspect});
  }
  const front=subject.yaw;
  const angled=front+.44;
  const whole=group?Math.atan2(people.reduce((n,r)=>n+Math.sin(r.yaw),0),people.reduce((n,r)=>n+Math.cos(r.yaw),0)):angled;
  const standing=subject.hands.length>0;
  const title=group?['','','双人同框','三人同框','四人同框'][people.length]:standing?'全身造型':'装备全貌';
  const width=group?Math.max(...people.map(p=>Math.hypot(...sub(p.center,subject.center)))):0;
  plan('wide',title,group?'按站位选择人物投影间距较大的方向，给手持道具留出空间。':'按当前姿势和可见装备的外沿取景，保留伸出的配件。',
    ensemble,whole,.1,group?35:50,group?(width>1650?'16:9':'4:3'):'2:3',props.filter(p=>!p.object.parent),people);
  const detail=subject.head.length>0;
  const frontDetail=detail?subject.head:subject.points;
  plan('detail',detail?(mask?'面罩特写':'头肩肖像'):'接口近景',
    detail?subjectName+' · 跟随头部朝向，'+(mask?'从斜前方观察'+wardrobe.mask[1][kit.mask]+'的轮廓。':'长焦减小近大远小的效果，保留头发外沿。'):'从斜前方核对装备的外形与接口。',
    frontDetail,subject.faceYaw+(kit.air==='filter'?-.42*(subject.actor.state.side||1):.32),
    clamp(subject.facePitch*.65+.04,-.65,.65),85,'4:5',others);
  if(held.length||subject.carried.length){
    const points=[...held.flatMap(o=>o.points),...subject.carried,...subject.hands];
    plan('action','持物动作',subjectName+' · 以已挂接的物件和双手为中心，核对手柄、手腕与物件的位置。',
      points,front-.38,.16,50,'3:2',others.filter(r=>!held.includes(r)));
  }else if(pack){
    plan('pack','背负结构',subjectName+' · 从斜后方查看'+wardrobe.pack[1][kit.pack]+'与身体的连接。',
      subject.back,front+Math.PI-.54,.13,50,'4:5',others);
  }else{
    plan('profile',standing?'姿势侧写':'侧向轮廓',standing?'侧面展示手臂与膝盖的屈伸，正交镜头便于比较身体比例。':'正交侧视便于检查装配深度和前后间隙。',
      subject.points,front+Math.PI/2,.01,0,'3:4',others);
  }
  if(group||props.length){
    const layout=rows.filter(r=>r.object?.kind!=='wall').flatMap(r=>r.points);
    plan('layout','俯瞰站位','从上方核对相对站位与物件间距，地面和背景墙不参与取景尺寸计算。',
      layout,0,1.18,0,'3:2',props.filter(p=>p.object.kind==='wall'));
  }else{
    plan('low','低角度全景','降低视点，利用广角透视突出前后层次，保留可见主体全貌。',
      subject.points,front-.48,-.08,35,'4:5',others);
  }
  return slots;
}

export function composePlan(plan,overrides={}){
  const yaw=plan.yaw+(overrides.turn||0)*deg;
  const pitch=clamp(plan.pitch+(overrides.tilt||0)*deg,-Math.PI/2,Math.PI/2);
  const focal=overrides.focal??plan.focal,aspect=overrides.aspect??plan.aspect;
  const fill=overrides.fill??(plan.id==='detail' ? .74 : .86);
  const camera=fitShotView(plan.points,{yaw,pitch,focal,aspect,fill,placement:overrides.placement});
  const blocked=blockers(plan.points,plan.obstacles,yaw,pitch);
  return {name:plan.name,reason:plan.reason,camera,warning:blocked?'前景可能遮挡主体，建议调整水平角或俯仰角。':''};
}
