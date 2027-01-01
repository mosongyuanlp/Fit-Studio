import { clamp, compose, deg, dot, mv, world } from '../core/math.js';
import { cameraAxes } from '../render/framing.js';
import { lightDirection, readLighting } from '../project/world.js';
import { need } from '../io/mesh-reader.js';

export const lightGroups={
  key:['主光','key','keyColor','yaw','pitch'],
  fill:['补光','fill','fillColor','fillYaw','fillPitch'],
  rim:['轮廓光','rim','rimColor','rimYaw','rimPitch'],
  ambient:['环境光','ambient']
};

// The unlit ID pass shares the beauty pass's frame, transforms and depth.
// Red identifies the active actor, green the other actors. Blue marks
// a visor at full intensity and polished/metal surfaces at one quarter.
// Black also writes depth: a foreground box must mask the person behind it.
export function subjectPass(active){
  return {kind:'id',colorFor({layer,key,mat}){
    if(!layer.actor)return [0,0,0];
    const surface=key==='Visor'?1:(mat?.rough<.28||mat?.metal>=.45 ? .25 : 0);
    return layer.actor.id===active?[1,0,surface]:[0,1,surface];
  }};
}

export function meterLight(pixels,mask){
  if(!pixels||!mask)return null;
  need(pixels.length===mask.length && pixels.length%4===0,'测光图与画面尺寸不一致');
  let count=0,selected=0,others=0,total=0,dark=0,hot=0,glass=0,glints=0,polished=0;
  for(let i=0;i<mask.length;i+=4){
    if(mask[i]>127)selected++;
    else if(mask[i+1]>127)others++;
    else continue;
    const luma=.2126*pixels[i]+.7152*pixels[i+1]+.0722*pixels[i+2];
    total+=luma;count++;
    if(luma<40)dark++;
    if(luma>=235)hot++;
    if(mask[i+2]>127){
      glass++;
      if(luma>=210)glints++;
    }else if(mask[i+2]>32)polished++;
  }
  if(!count)return {count:0};
  return {count,selected,others,glass,polished:polished/count,mean:total/(count*255),dark:dark/count,hot:hot/count,glints:glass>=24?glints/glass:null};
}

// Convert camera-relative suggestions into the existing space. In single
// actor view, local lights need the actor's rotation to become world lights.
function direction(yaw,pitch,axes,rotation,space){
  if(space==='camera')return [yaw,pitch];
  let v=mv(axes,lightDirection(yaw,pitch));
  if(rotation)v=mv(rotation,v);
  return [Math.atan2(v[0],v[2])/deg,clamp(Math.asin(clamp(v[1],-1,1))/deg,-20,89)];
}

export function lightPlans(layer,view,original,meter,rotation=null,flip=false){
  const axes=cameraAxes(view),skull=layer.model.roots.skull;
  const normal=skull?compose(layer.transform,world(skull)).r[2]:layer.transform.r[2];
  const dx=dot(axes[0],normal),dy=dot(axes[1],normal),dz=dot(axes[2],normal);
  const visible=!!meter?.count;
  const group=visible&&meter.others>meter.count*.06;
  const portrait=visible&&meter.selected>meter.count*.2;
  const visor=visible&&meter.glass>=24;
  const back=portrait&&dz<-.28;
  const side=(portrait&&dx>.09?1:-1)*(flip?-1:1);
  const lift=portrait?Math.round(clamp(dy*16,-12,12)):0;
  const exposed=visible?meter.mean:.45;
  const hot=visible?meter.hot:0,shades=visible?meter.dark:0;
  const boost=clamp(1+(.43-exposed)*.88-hot*1.8,.62,1.28);
  const shine=meter?.polished||0;
  const soften=clamp(1-(meter?.glints||0)*1.4-hot*1.7-shine*.3,.5,1);
  const fillGain=clamp(1+Math.max(0,shades-.1)*.64+(group ? .2 : 0),1,1.52);
  const label=back?'背负面向镜头':group?'多人同框':portrait?'根据头部朝向':'根据当前机位';
  const main=group?28:portrait?Math.round(30+Math.abs(dx)*22):38;
  const slots=[];
  function offer(id,name,reason,ambient,lamps){
    const settings={...original,ambient};
    for(const [lamp,prefix] of [['key',''],['fill','fill'],['rim','rim']]){
      const [strength,color,y,p]=lamps[lamp];
      const [yaw,pitch]=direction(y*side,p+lift,axes,rotation,original.space);
      settings[lamp]=Math.round(strength*100)/100;
      settings[lamp+'Color']=color;
      settings[prefix?prefix+'Yaw':'yaw']=yaw;
      settings[prefix?prefix+'Pitch':'pitch']=pitch;
    }
    slots.push({id,name,reason,lighting:readLighting(settings)});
  }
  offer('soft',group?'多人柔光':'柔光细节',label+'，'+(group?'主光靠近镜头轴，增加另一侧的补光。':'用较宽的正面补光保留暗处的衣物与五官细节。'),.37,{
    key:[.96*boost,'#fff4e6',main,27],fill:[.58*fillGain,'#e7f2ff',-45,14],rim:[.41,'#e5f9ff',-138,30]});
  const materialNote=shine>.12?'可见金属或光滑材质较多，减弱正面高光并强调侧面轮廓。':'让主光掠过表面，增强装备接缝与面料凹凸的明暗差。';
  offer('surface',visor?'镜片控光':'材质侧光',visor?'根据镜片高亮占比控制光强，用侧光和轮廓光保留面罩边缘。':materialNote,visor ? .20 : .23,{
    key:[(visor ? .79 : 1.15)*soften,'#fff8ee',66,40],fill:[.32*soften,'#e2edff',-54,8],rim:[.72*soften,'#d0ecff',-137,22]});
  offer('outline',back?'背架轮廓':'冷调轮廓',back?'强调气瓶和肩带两侧的亮边，减弱正面的平光。':'从斜后方勾勒外轮廓，保留少量正面补光。',.14,{
    key:[.72*boost,'#d7e8ff',62,33],fill:[.24,'#b4d5ff',-34,13],rim:[1.42,'#85e6ff',-127,18]});
  offer('contrast','冷暖对照','用偏暖主光照亮一侧，以蓝色补光和冷色轮廓光分开前后层次。',.16,{
    key:[1.42*boost,'#ffb079',48,26],fill:[.37*fillGain,'#7798ff',-67,5],rim:[1.08,'#56dfef',-133,34]});
  const preferred=visor&&(meter.glints>.025||hot>.045)?'surface':back?'outline':'soft';
  return slots.map(s=>({...s,preferred:s.id===preferred}));
}

// Judge the actual render, not just the lamp values. A dim image alone
// can suppress glare, so penalize lost dark detail and excessive dimming.
export function balanceSurface(plan,base,sample){
  if(!base?.count||plan.id!=='surface')return plan;
  const first=sample(plan.lighting);
  if(!first?.count || (first.dark<=base.dark+.04 && first.mean>=base.mean*.85))return plan;
  const score=m=>Math.max(0,m.dark-base.dark-.04)*1.4+Math.max(0,.85*base.mean-m.mean)*3+
    (m.glints||0)+m.hot*2;
  const secondLight=readLighting({...plan.lighting,fill:plan.lighting.fill+.40,ambient:plan.lighting.ambient+.12});
  const second=sample(secondLight);
  if(!second?.count || score(second)>=score(first))return plan;
  return {...plan,lighting:secondLight,reason:plan.reason+'已试拍两档补光，选取兼顾暗部的方案。'};
}

function blendColor(from,to,t){
  const part=(s,i)=>parseInt(s.slice(i,i+2),16);
  return '#'+[1,3,5].map(i=>Math.round(part(from,i)*(1-t)+part(to,i)*t).toString(16).padStart(2,'0')).join('');
}
function mixAngle(a,b,t){
  const delta=((b-a+540)%360)-180;
  return (a+delta*t+540)%360-180;
}

// Only explicit groups can change. Space, shadows and excluded colors
// are never inherited from the recommendation.
export function applyLightPlan(original,suggestion,groups,strength,keepColors=false){
  need(Array.isArray(groups)&&groups.every(g=>Object.hasOwn(lightGroups,g)),'请选择有效灯组');
  need(Number.isFinite(strength)&&strength>=0&&strength<=1,'方案强度超出范围');
  const source=readLighting(original),target=readLighting(suggestion),out={...source};
  if(!strength)return out;
  for(const g of groups)for(const k of lightGroups[g].slice(1)){
    const a=source[k],b=target[k];
    if(a===b||keepColors&&k.endsWith('Color'))continue;
    if(strength===1)out[k]=b;
    else if(k.endsWith('Color'))out[k]=blendColor(a,b,strength);
    else if(k.toLowerCase().endsWith('yaw'))out[k]=mixAngle(a,b,strength);
    else out[k]=a+(b-a)*strength;
  }
  return readLighting(out);
}
