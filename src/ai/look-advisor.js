import { cuts, hairLimits } from '../core/defaults.js';
import { hoodColor, itemsById, maskColor, modelKey, parameterValue, setHoodColor, setMaskColor } from '../equipment/registry.js';
import { gasMasks } from '../equipment/standard.js';
import { activeActor } from '../project/document.js';
import { need } from '../io/mesh-reader.js';
import { beginReview, exact } from './proposals.js';

const header=['schema','documentVersion','requestId','actorId','units'];
const hex=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
const same=(a,b)=>typeof a==='string'&&typeof b==='string'?a.toLowerCase()===b.toLowerCase():a===b;
const paint=v=>v.toLowerCase();

export function lookFields(state){
  const fields={
    setHairStyle:{label:'发型',kind:'style',get:s=>s.hair.style,set:(s,v)=>{if(s.hair.style!==v)delete s.hair.points;s.hair.style=v}},
    setSkin:{label:'肤色',kind:'color',get:s=>s.skin,set:(s,v)=>{s.skin=v}},
    setSuit:{label:'上装',kind:'color',get:s=>s.suit,set:(s,v)=>{s.suit=v}},
    setPants:{label:'下装',kind:'color',get:s=>s.kit.pants,set:(s,v)=>{s.kit.pants=v}},
    setTrim:{label:'饰条',kind:'color',get:s=>s.kit.trim,set:(s,v)=>{s.kit.trim=v}}
  };
  if(state.hair.style!=='none'){
    fields.setHairColor={label:'发色',kind:'color',get:s=>s.hair.color,set:(s,v)=>{s.hair.color=v}};
    if(state.kit.head!=='hood'){
      for(const [op,key,label] of [['setHairLength','length','发长'],['setHairVolume','volume','蓬松度'],['setHairFringe','fringe','发际升降']]){
        const [min,max]=hairLimits[key];
        fields[op]={label,kind:'number',min,max,get:s=>s.hair[key],set:(s,v)=>{s.hair[key]=v}};
      }
    }
  }
  if(state.kit.hands!=='none')fields.setGloveColor={label:'手套',kind:'color',get:s=>s.kit.gloveColor??s.kit.rubber,set:(s,v)=>{s.kit.gloveColor=v}};
  if(state.kit.feet!=='none')fields.setBootColor={label:'鞋靴',kind:'color',get:s=>s.kit.bootColor??s.kit.rubber,set:(s,v)=>{s.kit.bootColor=v}};
  if(state.kit.head==='hood')fields.setHoodColor={label:'头套',kind:'color',get:hoodColor,set:setHoodColor};
  if(state.kit.mask!=='none'){
    fields.setMaskColor={label:'面罩',kind:'color',get:maskColor,set:setMaskColor};
    const base=modelKey('mask',state.kit.mask);
    if(gasMasks.includes(base)){
      const rec=itemsById['mask.'+base];
      fields.setMaskLens={label:'镜片',kind:'color',get:s=>parameterValue(s,rec,'kit.'+base+'Lens'),set:(s,v)=>{s.kit[base+'Lens']=v}};
      fields.setMaskCan={label:'滤罐',kind:'color',get:s=>parameterValue(s,rec,'kit.'+base+'Can'),set:(s,v)=>{s.kit[base+'Can']=v}};
    }
    if(base==='divator'){
      const rec=itemsById['mask.divator'];
      fields.setMaskFrame={label:'镜框',kind:'color',get:s=>parameterValue(s,rec,'kit.divatorFrame'),set:(s,v)=>{s.kit.divatorFrame=v}};
    }
  }
  return fields;
}

function cleanLook(data,request){
  need(exact(data,[...header,'changes']),'只接受本次发型与配色提示词约定的 JSON 字段');
  need(header.every(k=>data[k]===request[k]),'请核对版本、本次请求编号、角色编号和单位 look');
  need(Array.isArray(data.changes)&&data.changes.length>0&&data.changes.length<=Object.keys(request.values).length,'建议数量无效');
  const used=new Set();
  return data.changes.map(change=>{
    need(exact(change,['op','before','after','reason']),'建议条目格式无效');
    const {op,before,after,reason}=change;
    need(typeof op==='string'&&Object.hasOwn(request.fields,op)&&Object.hasOwn(request.values,op),'含有不支持或当前不可用的操作');
    need(!used.has(op),'同一项目不能重复修改');used.add(op);
    const field=request.fields[op];
    need(same(before,request.values[op]),field.label+'原值已变化，请重新预览');
    if(field.kind==='style')need(typeof after==='string'&&Object.hasOwn(cuts,after)&&after!==before,'请选择与当前不同的发型');
    else if(field.kind==='color')need(hex(after)&&!same(after,before),'请提供与原值不同的六位颜色');
    else need(Number.isFinite(after)&&after>=field.min&&after<=field.max&&after!==before,field.label+'应在 '+field.min+' 至 '+field.max+' 内，且与原值不同');
    need(typeof reason==='string'&&reason.trim()&&reason.length<=120,'请用 1 至 120 字说明调整理由');
    return Object.freeze({op,before:request.values[op],after:field.kind==='color'?paint(after):after,reason:reason.trim(),label:field.label,kind:field.kind});
  });
}

export function startLookProposal(doc,requestId){
  const actor=activeActor(doc),fields=lookFields(actor.state),values={};
  for(const [op,field] of Object.entries(fields))values[op]=field.kind==='color'?paint(field.get(actor.state)):field.get(actor.state);
  const request=Object.freeze({schema:1,documentVersion:1,requestId,actorId:actor.id,units:'look',values:Object.freeze(values),fields:Object.freeze(Object.fromEntries(Object.entries(fields).map(([op,field])=>[op,Object.freeze({label:field.label,kind:field.kind,min:field.min,max:field.max})])))});
  return beginReview(doc,request,cleanLook,(state,edit)=>lookFields(state)[edit.op].set(state,edit.after));
}

export function parseLookResult(text){
  need(typeof text==='string'&&text.length<=8192,'发型与配色结果最多 8192 个字符');
  const fenced=text.trim().match(/^\x60{3}(?:json)?\s*([\s\S]*?)\s*\x60{3}$/i);
  try{return JSON.parse(fenced?fenced[1]:text)}
  catch{throw Error('请粘贴完整的 JSON 对象，去掉说明文字')}
}

const styles={
  偏分微卷:'wave',高马尾:'pony',马尾:'pony',齐颌波波头:'bob',波波头:'bob',中分长发:'long',长发:'long',
  盘发:'bun',侧分短发:'sweep',短发:'sweep',短碎发:'crop',无发:'none',光头:'none'
};
const colors={
  石墨黑:'#23252b',经典红:'#b9393e',琥珀黄:'#d69d18',安全黄:'#ffb125',深棕:'#392a29',浅棕:'#8a5a3b',
  藏蓝:'#223752',猎绿:'#295d56',哑黑:'#212328',黑色:'#1a1a1a',棕色:'#6b4423',金色:'#c6a15b',红色:'#b9393e',
  白色:'#f2f0ea',灰色:'#8b9096',蓝色:'#2f5f9a',绿色:'#295d56',黄色:'#d69d18',橙色:'#df8037',粉色:'#e8b1b6',
  黑:'#1a1a1a',红:'#b9393e',白:'#f2f0ea'
};
const tones={浅肤色:'#f0c7b0',深肤色:'#8d5a3c',肤色偏浅:'#f0c7b0',肤色偏深:'#8d5a3c'};
const targets=[
  ['setHairColor',/^(?:发色|头发)/],['setSkin',/^肤色/],['setSuit',/^(?:上装|上衣)/],['setPants',/^(?:下装|裤子)/],
  ['setTrim',/^饰条/],['setGloveColor',/^手套/],['setBootColor',/^(?:鞋靴|靴子|雨靴)/],['setHoodColor',/^头套/],
  ['setMaskColor',/^(?:面罩|面体|面裙)/],['setMaskLens',/^镜片/],['setMaskCan',/^滤罐/],['setMaskFrame',/^镜框/]
];
const colorNames=Object.keys(colors).sort((a,b)=>b.length-a.length);
function colorOf(text){
  const hexMatch=text.match(/#[0-9a-f]{6}/i);
  if(hexMatch)return hexMatch[0].toLowerCase();
  const name=colorNames.find(n=>text.includes(n));
  return name?colors[name]:null;
}
function change(request,op,after,reason){
  need(Object.hasOwn(request.values,op), (request.fields[op]?.label||op)+'当前不可调整');
  return {op,before:request.values[op],after,reason};
}

export function phraseLook(request,text){
  need(typeof text==='string'&&text.trim()&&text.length<=320,'请输入 1 至 320 字的发型或配色描述');
  const parts=text.trim().split(/(?:[，,、。；;！!\s]+|然后|同时|并且|并)+/).filter(Boolean);
  const used=new Set(),changes=[];
  const take=(op,after,reason)=>{
    need(!used.has(op),(request.fields[op]?.label||op)+'有多个指令，请只保留一个');
    used.add(op);
    if(!same(request.values[op],after))changes.push(change(request,op,after,reason));
  };
  for(const part of parts){
    if(Object.hasOwn(styles,part)){take('setHairStyle',styles[part],'按描述更换发型');continue}
    if(Object.hasOwn(tones,part)){take('setSkin',tones[part],'按描述调整肤色');continue}
    const length=part.match(/^发长(?:改为|调到|到)?(\d{2,3})%?$/);
    if(length){take('setHairLength',+length[1],'按描述调整发长');continue}
    const volume=part.match(/^蓬松度(?:改为|调到|到)?(\d{2,3})$/);
    if(volume){take('setHairVolume',+volume[1],'按描述调整蓬松度');continue}
    const fringe=part.match(/^发际(升高|降低|上移|下移)?(-?\d{1,2})$/);
    if(fringe){
      const n=+fringe[2],signed=fringe[1]==='降低'||fringe[1]==='下移'?-Math.abs(n):fringe[1]?Math.abs(n):n;
      take('setHairFringe',signed,'按描述调整发际');continue;
    }
    const target=targets.find(([,pattern])=>pattern.test(part));
    const color=colorOf(part);
    if(target&&color){take(target[0],color,'按描述调整'+request.fields[target[0]]?.label);continue}
    if(color&&!target&&Object.hasOwn(request.values,'setHairColor')&&/(头发|发色|色)/.test(part)){
      take('setHairColor',color,'按描述调整发色');continue;
    }
    need(false,'离线短语无法识别「'+part+'」，可拆开短语或改用 AI 模型');
  }
  need(changes.length,'与当前发型或配色相同，请换个描述试试');
  const {fields,values,...info}=request;
  return {...info,changes};
}
