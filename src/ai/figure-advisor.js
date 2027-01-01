import { NECK_RANGE } from '../actors/neck.js';
import { bounds, editFigure, measureList } from '../actors/measurements.js';
import { activeActor } from '../project/document.js';
import { need } from '../io/mesh-reader.js';
import { beginReview, exact } from './proposals.js';

const header=['schema','documentVersion','requestId','actorId','units'];
const order=['setHeight','setWeight','setShoulders','setBust','setWaistCm','setHips','setNeckDelta'];
const opOf=key=>'set'+key[0].toUpperCase()+key.slice(1);

export function figureFields(state){
  const fields={};
  for(const [key,[label,,,unit]] of Object.entries(measureList)){
    const [min,max]=bounds(state,key);
    fields[opOf(key)]={label,kind:'number',min,max,unit,key,get:s=>s[key],set:(s,v)=>editFigure(s,key,v)};
  }
  fields.setNeckDelta={label:'颈长偏移',kind:'number',min:NECK_RANGE.min,max:NECK_RANGE.max,unit:'mm',get:s=>s.shape.neckDelta,set:(s,v)=>{s.shape.neckDelta=v}};
  return fields;
}

function cleanFigure(data,request){
  need(exact(data,[...header,'changes']),'只接受本次体型提示词约定的 JSON 字段');
  need(header.every(k=>data[k]===request[k]),'请核对版本、本次请求编号、角色编号和单位 figure');
  need(Array.isArray(data.changes)&&data.changes.length>0&&data.changes.length<=order.length,'建议数量无效');
  const used=new Set();
  const edits=data.changes.map(change=>{
    need(exact(change,['op','before','after','reason']),'建议条目格式无效');
    const {op,before,after,reason}=change;
    need(typeof op==='string'&&Object.hasOwn(request.fields,op)&&Object.hasOwn(request.values,op),'含有不支持或当前不可用的操作');
    need(!used.has(op),'同一参数不能重复修改');used.add(op);
    const field=request.fields[op];
    need(Number.isFinite(before)&&before===request.values[op],field.label+'原值已变化，请重新预览');
    need(Number.isFinite(after)&&after>=field.min&&after<=field.max&&after!==before,
      field.label+'应在 '+field.min+' 至 '+field.max+' '+field.unit+' 内，且与原值不同');
    need(typeof reason==='string'&&reason.trim()&&reason.length<=120,'请用 1 至 120 字说明调整理由');
    return Object.freeze({op,before,after,reason:reason.trim(),label:field.label,unit:field.unit});
  });
  return edits.sort((a,b)=>order.indexOf(a.op)-order.indexOf(b.op));
}

export function startFigureProposal(doc,requestId){
  const actor=activeActor(doc),fields=figureFields(actor.state),values={};
  for(const [op,field] of Object.entries(fields))values[op]=field.get(actor.state);
  const request=Object.freeze({schema:1,documentVersion:1,requestId,actorId:actor.id,units:'figure',
    values:Object.freeze(values),
    fields:Object.freeze(Object.fromEntries(Object.entries(fields).map(([op,field])=>[op,Object.freeze({label:field.label,kind:field.kind,min:field.min,max:field.max,unit:field.unit})])))});
  return beginReview(doc,request,cleanFigure,(state,edit)=>figureFields(state)[edit.op].set(state,edit.after));
}

export function parseFigureResult(text){
  need(typeof text==='string'&&text.length<=8192,'体型结果最多 8192 个字符');
  const fenced=text.trim().match(/^\x60{3}(?:json)?\s*([\s\S]*?)\s*\x60{3}$/i);
  try{return JSON.parse(fenced?fenced[1]:text)}
  catch{throw Error('请粘贴完整的 JSON 对象，去掉说明文字')}
}

const necks={短颈:-22,默认颈长:-12,V4原长:0,V4原长颈:0,长颈:12};
const targets=[
  ['setHeight',/^身高/],['setWeight',/^体重/],['setShoulders',/^肩宽/],
  ['setBust',/^胸围/],['setWaistCm',/^腰围/],['setHips',/^臀围/],['setNeckDelta',/^颈长/]
];
function clamp(value,field){
  return Math.min(field.max,Math.max(field.min,value));
}
function change(request,op,after,reason){
  return {op,before:request.values[op],after,reason};
}

export function phraseFigure(request,text){
  need(typeof text==='string'&&text.trim()&&text.length<=320,'请输入 1 至 320 字的体型描述');
  const parts=text.trim().replace(/V4\s+原长/g,'V4原长').split(/(?:[，,、。；;！!\s]+|然后|同时|并且|并)+/).filter(Boolean);
  const used=new Set(),changes=[];
  const take=(op,after,reason)=>{
    need(!used.has(op),request.fields[op].label+'有多个指令，请只保留一个');
    used.add(op);
    const next=clamp(after,request.fields[op]);
    if(next!==request.values[op])changes.push(change(request,op,next,reason));
  };
  for(const part of parts){
    if(Object.hasOwn(necks,part)){take('setNeckDelta',necks[part],'按描述调整颈长');continue}
    const target=targets.find(([,pattern])=>pattern.test(part));
    need(target,'离线短语无法识别「'+part+'」，可拆开短语或改用 AI 模型');
    const [op]=target,field=request.fields[op],before=request.values[op];
    const absolute=part.match(/^(?:身高|体重|肩宽|胸围|腰围|臀围|颈长)(?:调到|改为|到|为)?(-?\d+(?:\.\d+)?)(?:cm|厘米|kg|公斤|mm|毫米)?$/);
    if(absolute){take(op,+absolute[1],'按描述调整'+field.label);continue}
    const relative=part.match(/^(?:身高|体重|肩宽|胸围|腰围|臀围|颈长)(加|增加|加宽|减|减小|降低|缩短)(\d+(?:\.\d+)?)?(?:cm|厘米|kg|公斤|mm|毫米)?$/);
    if(relative){
      const step=relative[2]?+relative[2]:op==='setNeckDelta'?4:2;
      const signed=/减|降|缩短/.test(relative[1])?-step:step;
      take(op,before+signed,'按描述调整'+field.label);continue;
    }
    need(false,'离线短语无法识别「'+part+'」，可拆开短语或改用 AI 模型');
  }
  need(changes.length,'与当前体型相同，请换个描述试试');
  const {fields,values,...info}=request;
  return {...info,changes:changes.sort((a,b)=>order.indexOf(a.op)-order.indexOf(b.op))};
}
