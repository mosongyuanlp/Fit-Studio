import { looks, matches } from '../equipment/catalog.js';
import { items, itemsById, modelKey, routes, wardrobe } from '../equipment/registry.js';
import { need } from '../io/mesh-reader.js';
import { activeActor } from '../project/document.js';

const slots=Object.keys(wardrobe);
const recipes=[
  ['rescue','夜间救援','空气呼吸器的管线连接面罩和背架。头灯与对讲机补充夜间作业细节。',['extra.Brow','extra.radio'],['救援','消防','SCBA']],
  ['rain','雨天巡检','冲锋夹克搭配涂层雨裤，长筒雨靴延续裤腿的轮廓。对讲机固定在胸前。',['extra.radio'],['巡检','雨天','雨衣'],['shell','storm','none','none','none','none','mechanic','rain']],
  ['work','车间检修','帆布上下装与短工装手套，露出手腕。半面罩保留眼部表情。',['extra.Wrist_L'],['检修','维修','工装'],['canvas','canvas','none','dual','none','none','mechanic','trail']],
  ['chemical','防化造型','连体头套衔接防化服，长手套与靴筒遮住袖口和裤脚。侧罐直接装在面罩上。',[],['防化'],['haz','haz','hood','pro','filter','none','gauntlet','chemical']],
  ['snorkel','近岸浮潜','面镜与呼吸管分开，背部留空。适合侧面观察呼吸管。',[],['浮潜']],
  ['dive','水肺潜水','湿式潜水服配面镜，二级头的软管通往背后的气瓶。',['extra.Wrist_L'],['潜水','水肺','湿式潜水']],
  ['ocean','全面罩潜水','干式潜水服和头套包住颈部。供气阀连接全面罩与 BCD。',['extra.Wrist_L'],['深潜','全面潜水','干式潜水']],
  ['daily','日常便装','短袖和工装裤方便观察手臂与腿部姿势。',[],['日常']],
  ['fit','运动造型','简化服饰轮廓，便于检查关节和发型。',[],['运动']]
];
const normalize=s=>s.trim().toLowerCase().replace(/\s+/g,'');
const aliases=new Map(Object.entries({
  'mcu-2/p':'mask.mcu2p','mcu2p':'mask.mcu2p','mcu-2p':'mask.mcu2p',
  'msamillennium':'mask.millennium','millennium':'mask.millennium','千禧年':'mask.millennium',
  'aga':'mask.divator','divator':'mask.divator','interspiro':'mask.divator','agadivator':'mask.divator',
  'interspirodivator':'mask.divator','againterspirodivator':'mask.divator','againterspirodivatorfullfacemask':'mask.divator',
  '面罩':'mask.pro','promask':'mask.pro','滤毒罐':'air.filter','调节器':'air.ldv','背架':'pack.scba',
  '头套':'head.hood','潜水面镜':'mask.sakura','脚蹼':'feet.fins','雨靴':'feet.rain','气瓶':'pack.bcd',
  '长筒雨靴':'feet.rain','hunter':'feet.rain','hunter雨靴':'feet.rain','hunteroriginaltall':'feet.rain',
  '呼吸管':'air.snorkel','二级头':'air.sas','设备箱':'extra.fieldCase','手表':'extra.Wrist_L',
  '露出头发':'head.none','不要头套':'head.none','不要手套':'hands.none','不要背负':'pack.none',
  '不要面罩':'mask.none','不要呼吸配件':'air.none'
}));
const builtins=new Map();
for(const item of items)for(const k of [item.id,item.name])builtins.set(normalize(k),item);

// Keep the lookup table local. Only slot keys are read from saved outfits.
export function outfitIndex(catalogue){
  const plans=new Map(),extras=new Map(),terms=new Map();
  function index(key,entry){
    const word=normalize(key);
    terms.set(word,terms.has(word)?null:entry);
  }
  plans.set('current',{id:'current',name:'保留当前搭配',kit:{},extras:[],reason:'从当前穿戴开始，按名称增补或逐件替换。'});
  for(const [id,name,reason,add,names,values=looks[id]?.slice(1,9)] of recipes){
    const plan={id,name,reason,extras:add,kit:Object.fromEntries(slots.map((k,i)=>[k,values[i]]))};
    plans.set(id,plan);
    for(const word of [id,name,...names])terms.set(normalize(word),plan);
  }
  for(const rec of items)if(rec.slot==='extra')extras.set(rec.id,{id:rec.id,name:rec.name,rec});
  for(const [key,o] of catalogue){
    const id='owned:'+key;
    if(o?.type==='outfit'){
      const plan={id,name:'个人 · '+o.name,kit:o.style?.kit??{},extras:[],reason:'沿用个人套装的单品选择。保留未更换部分的配色和微调。'};
      plans.set(id,plan);index(o.name,plan);
    }else if(o?.type==='item'){
      const extra={id,name:'个人 · '+o.name,owned:o};
      extras.set(id,extra);index(o.name,extra);
      if(typeof o.gearId==='string' && normalize(o.gearId)!==normalize(o.name) && !builtins.has(normalize(o.gearId)))index(o.gearId,extra);
    }
  }
  return {plans,extras,terms};
}

// Favor an exact match on the connected breathing assembly. Empty slots
// carry no information. Prefer a personal outfit when scores are equal.
function closest(index,kit){
  const weights={air:9,mask:7,pack:5,upper:4,lower:3,head:2,hands:2,feet:2};
  let best=null,score=0;
  for(const plan of index.plans.values()){
    if(plan.id==='current')continue;
    if(!slots.every(k=>typeof plan.kit[k]==='string' && Object.hasOwn(wardrobe[k][1],plan.kit[k])))continue;
    if(outfitLinks(plan.kit).issues.length)continue;
    const same=Object.keys(weights).filter(k=>kit[k]!=='none' && kit[k]===plan.kit[k]);
    const value=same.reduce((n,k)=>n+weights[k],0)+(plan.id.startsWith('owned:') ? 0.5 : 0);
    if(same.length && value>score){
      score=value;
      best={...plan,reason:'匹配'+same.map(k=>wardrobe[k][1][kit[k]]).join('、')+'。'+plan.reason};
    }
  }
  return best||{...index.plans.get('current'),reason:'没有找到匹配的套装，请选择场景或指定装备。'};
}

export function recommend(index,id,query='',current){
  let plan=index.plans.get(id);
  need(plan,'请重新选择造型');
  const missing=[],overrides={},add=new Set(),omit=new Set();
  const words=query.split(/[、，,；;\n]+/).map(t=>t.trim()).filter(Boolean);
  for(const word of words){
    const key=normalize(word),negative=key.startsWith('不要'),term=negative?key.slice(2):key;
    const entry=index.terms.get(term);
    const item=builtins.get(term)||itemsById[aliases.get(term)];
    if(!negative && entry?.kit){plan=entry;continue}
    if(entry===null){missing.push(word+'（重名，请手选）');continue}
    if(entry?.owned||item?.slot==='extra'){
      const target=entry?.owned?entry.id:item.id;
      (negative?omit:add).add(target);
      (negative?add:omit).delete(target);
    }else if(aliases.has(key)&&negative){
      const [slot,value]=aliases.get(key).split('.');
      overrides[slot]=value;
    }else if(item&&!negative)overrides[item.slot]=item.id.split('.')[1];
    else missing.push(word);
  }
  if(current)plan=closest(index,{...current,...overrides});
  const kit={};
  for(const slot of slots){
    const value=overrides[slot]??plan.kit?.[slot];
    if(value===undefined && plan.id==='current')continue;
    if(typeof value==='string' && Object.hasOwn(wardrobe[slot][1],value))kit[slot]=value;
    else missing.push(wardrobe[slot][0]+'（无可用款式）');
  }
  const extras=[...new Set([...plan.extras,...add])].filter(k=>!omit.has(k));
  // A requested full-face system replaces the separate regulator of a dive look.
  if(overrides.mask==='divator' && overrides.air===undefined)kit.air='none';
  return {plan,kit,extras,missing};
}

const tanks={ldv:'scba',sas:'bcd',full:'bcd'};
export function outfitLinks(kit,original){
  for(const slot of slots)need(typeof kit[slot]==='string' && Object.hasOwn(wardrobe[slot][1],kit[slot]),'未知装备 · '+slot);
  const {air,mask,pack}=kit,source=wardrobe.air[1][air];
  const fix={},issues=[];
  if(air!=='none'&&!matches(air,mask)){
    const options=routes[air];
    fix.mask=options.find(id=>id!=='none')??options[0];
    issues.push(source+'与'+wardrobe.mask[1][mask]+'不匹配，可换用'+wardrobe.mask[1][fix.mask]);
  }
  const tank=tanks[modelKey('air',air)];
  // An existing deliberately disconnected hose must not prevent a glove-only change.
  if(tank&&modelKey('pack',pack)!==tank && (!original||original.air!==air||original.pack!==pack)){
    fix.pack=tank;
    issues.push(source+'的管线需要'+wardrobe.pack[1][tank]);
  }
  return {fix,issues};
}

export function outfitNotes(doc,s,changed){
  const notes=[],kit=s.kit;
  if(kit.head==='hood')notes.push('头套会遮住发型，发束微调仍保留');
  if(kit.feet==='fins')notes.push('脚蹼较长，坐姿或屈膝时请检查脚尖');
  const integrated=modelKey('mask',kit.mask)==='divator';
  const tank=integrated?'bcd':tanks[modelKey('air',kit.air)];
  if(tank && kit.pack!==tank)notes.push(integrated?'DIVATOR 自带呼吸阀，选 BCD 可接供气软管':'原造型的管线仍未接到对应背架');
  if(tank && kit.pack===tank)notes.push((integrated?'DIVATOR 呼吸阀':wardrobe.air[1][kit.air])+' → '+wardrobe.pack[1][kit.pack]);
  if(tank && !s.showHose)notes.push('当前已隐藏软管');
  if(changed.includes('mask')||changed.includes('air'))notes.push('面部配件按新款复位'+(activeActor(doc).state.grip?'，解除调节器手持':''));
  if(changed.includes('pack'))notes.push('背架按新款复位');
  if(changed.some(k=>modelKey(k,kit[k])!==kit[k]))notes.push('新款会带入默认配色');
  const busy=new Set(doc.world.objects.filter(o=>o.visible&&o.parent?.actor===doc.active).map(o=>o.parent.anchor));
  for(const item of s.extras)if(item.visible){
    if(busy.has(item.anchor))notes.push(item.label+' 与其他物件共用挂点，请检查重叠');
    busy.add(item.anchor);
  }
  return notes;
}

