import { jointNames, effectivePose, preset, mirrorJoints } from '../actors/poses.js';
import { activeActor } from '../project/document.js';
import { need } from '../io/mesh-reader.js';
import { beginReview, exact } from './proposals.js';

const header=['schema','documentVersion','requestId','actorId','units'];
const differs=(a,b)=>a.some((v,i)=>v!==b[i]);
function blend(start,end,percent){
  if(start===end||percent===100)return end;
  // A wrist turning from +170 to -170 goes through 180, not through 0.
  let delta=end-start;
  if(Math.abs(delta)>180)delta-=Math.sign(delta)*360;
  if(delta===0)return start;
  let angle=start+delta*percent/100;
  if(Math.abs(angle)>180)angle-=Math.sign(angle)*360;
  return Number(angle.toFixed(4));
}
function cleanPose(data,request,{percent=100}={}){
  need([25,50,75,100].includes(percent),'动作幅度无效');
  need(exact(data,[...header,'changes']),'只接受本次摆姿提示词约定的 JSON 字段');
  need(header.every(k=>data[k]===request[k]),'请核对版本、本次请求编号、角色编号和角度单位 deg');
  need(Array.isArray(data.changes)&&data.changes.length<=Object.keys(jointNames).length,'最多可调整 15 个关节');
  const seen=new Set(),edits=[];
  for(const change of data.changes){
    need(exact(change,['joint','angles']),'每项仅允许 joint 和 angles');
    const {joint,angles}=change;
    need(typeof joint==='string'&&Object.hasOwn(jointNames,joint),'含有未知关节');
    const label=jointNames[joint],before=request.values[joint];
    need(!seen.has(joint),label+'重复出现');
    seen.add(joint);
    need(Array.isArray(angles)&&angles.length===3&&[...angles].every(v=>Number.isFinite(v)&&Math.abs(v)<=180),
      label+'须提供 X、Y、Z 三个 −180 到 180 度之间的数值');
    const after=angles.map((v,i)=>blend(before[i],v,percent));
    if(differs(before,after))edits.push(Object.freeze({op:joint,label,before,after:Object.freeze(after)}));
  }
  need(edits.length,'与当前姿势相同，请换个动作试试');
  return edits;
}

export function startPoseProposal(doc,requestId){
  const {id,state}=activeActor(doc);
  const values=effectivePose(state.stance,state.side,state.joints);
  for(const v of Object.values(values))Object.freeze(v);
  const request=Object.freeze({schema:1,documentVersion:1,requestId,actorId:id,units:'deg',values:Object.freeze(values)});
  return beginReview(doc,request,cleanPose,(state,edit)=>{state.joints[edit.op]=[...edit.after]});
}

export function parsePoseResult(text){
  need(typeof text==='string'&&text.length<=8192,'摆姿结果最多 8192 个字符');
  const fenced=text.trim().match(/^\x60{3}(?:json)?\s*([\s\S]*?)\s*\x60{3}$/i);
  try{return JSON.parse(fenced?fenced[1]:text)}
  catch{throw Error('请粘贴完整的 JSON 对象，去掉说明文字')}
}

const bases={
  站立:'stand',自然站立:'stand',站直:'stand',放松站立:'rest',半蹲:'crouch',蹲下:'crouch',
  迈步:'walk',向前迈步:'walk',左脚向前迈步:'walk',左脚迈步:'walk',右脚向前迈步:'reverse',右脚迈步:'reverse',
  扶面罩:'check',双手扶面罩:'check',水平游动:'swim',游泳:'swim','T形':'tpose','T字形':'tpose'
};
// These are absolute local rotations. Only an explicit whole-body phrase
// replaces the base. Independent head/torso axes can be combined.
function part(text,set){
  const degrees=text.match(/(\d{1,3}(?:\.\d{1,2})?)(?:度|°)$/);
  if(degrees){
    need(+degrees[1]<=180,'角度不能超过 180 度');
    text=text.slice(0,degrees.index);
  }
  const amount=n=>degrees?+degrees[1]:n;
  const turn=text.match(/^(?:(?:头|头部|脸)?(?:向|往|朝)?([左右])(?:转头|看|转)|转头(?:向|往|朝)?([左右])(?:看)?)$/);
  if(turn)return set('Neck',1,(turn[1]||turn[2])==='左'?amount(38):-amount(38));
  if(/^(抬头|仰头|向上看|低头|向下看)$/.test(text))return set('Neck',0,/低|下/.test(text)?amount(24):-amount(24));
  if(/^(身体|上身|躯干)?(向|往)?[左右]转$/.test(text))return set('Spine',1,text.includes('左')?amount(26):-amount(26));
  if(/^(身体|上身|躯干)?(向)?(前倾|后仰)$/.test(text))return set('Spine',0,text.includes('前')?amount(22):-amount(14));
  if(degrees)return false;
  const knee=text.match(/^(?:抬起?|提)(左|右)(?:腿|膝盖?|脚)$/);
  if(knee){
    const side=knee[1]==='左'?'_L':'_R';
    set('Thigh'+side,0,-60);
    return set('Knee'+side,0,72);
  }
  const arm=text.match(/^([左右双两])(?:手|臂|胳膊|手臂)(挥手?|打招呼|举高|举起|上举|向上举|前伸|前平举|向前伸直|向前伸|侧平举|平举|张开|放下|下垂|弯曲|屈肘)$/);
  const verb=text.match(/^(挥|举起|抬起|高举|伸出|张开|放下|弯曲)([左右双两])(?:手|臂|手臂)$/);
  if(!arm&&!verb)return false;
  const which=arm?arm[1]:verb[2],action=arm?arm[2]:verb[1];
  for(const s of which==='左'?[1]:which==='右'?[-1]:[1,-1]){
    const side=s===1?'_L':'_R';
    let shoulder,elbow;
    if(/挥|招呼/.test(action)){
      shoulder=[-58,0,55*s];elbow=[-97,0,-8*s];
      set('Hand'+side,null,[0,0,16*s]);
    }else if(/放下|下垂/.test(action)){
      shoulder=[5,0,12*s];elbow=[-12,0,-4*s];
    }else if(/弯曲|屈肘/.test(action)){
      set('Elbow'+side,0,-95);continue;
    }else{
      shoulder=/前|伸出/.test(action)?[-90,0,8*s]:/平举|张开/.test(action)?[0,0,90*s]:[-155,0,18*s];
      elbow=[-5,0,0];
    }
    set('Arm'+side,null,shoulder);set('Elbow'+side,null,elbow);
  }
  return true;
}

export function phrasePose(request,text){
  need(typeof text==='string'&&text.trim()&&text.length<=320,'请输入 1 至 320 字的动作短语');
  const parts=text.trim().replace(/T\s+形/gi,'T形').split(/(?:[，,、。；;！!\s]+|然后|同时|并且|并)+/).filter(Boolean);
  const base=parts.filter(t=>Object.hasOwn(bases,t));
  need(base.length<=1,'每次只选一个全身动作，再补充手臂、头部或上身动作');
  const {values,...info}=request,id=bases[base[0]];
  const pose=!id?structuredClone(values):id==='reverse'?mirrorJoints(preset('walk')):preset(id);
  const used=new Set();
  function set(joint,axis,value){
    for(const i of axis===null?[0,1,2]:[axis]){
      const key=joint+i;
      need(!used.has(key),jointNames[joint]+'的同一方向有多个指令，请只保留一个');
      used.add(key);pose[joint][i]=axis===null?value[i]:value;
    }
    return true;
  }
  for(const t of parts){
    if(t!==base[0])need(part(t,set),'离线短语无法识别「'+t+'」，可拆开短语或改用 AI 模型');
  }
  const changes=Object.keys(pose).filter(j=>differs(pose[j],values[j])).map(joint=>({joint,angles:pose[joint]}));
  return {...info,changes};
}
