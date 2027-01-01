import { NECK_RANGE } from '../actors/neck.js';
import { hairLimits } from '../core/defaults.js';
import { activeActor } from '../project/document.js';
import { need } from '../io/mesh-reader.js';

// Only named setters can be proposed. Paths and executable callbacks never
// come from a response. All currently supported values are local millimetres.
const fields={
  setNeckDelta:{label:'颈长偏移',min:NECK_RANGE.min,max:NECK_RANGE.max,
    get:s=>s.shape.neckDelta,set:(s,x)=>{s.shape.neckDelta=x}},
  setFringe:{label:'发际升降',min:hairLimits.fringe[0],max:hairLimits.fringe[1],
    get:s=>s.hair.style!=='none' && s.kit.head!=='hood'?s.hair.fringe:undefined,
    set:(s,x)=>{s.hair.fringe=x}}
};
const envelope=['schema','documentVersion','requestId','actorId','units'];
export function exact(obj,keys){
  return obj && typeof obj==='object' && !Array.isArray(obj) &&
    Object.keys(obj).length===keys.length && keys.every(k=>Object.hasOwn(obj,k));
}
function cleanChanges(data,request){
  need(exact(data,[...envelope,'changes']),'建议格式有误，请使用本次生成的 JSON 模板');
  need(envelope.every(k=>data[k]===request[k]),'版本、请求编号、角色或单位与本次预览不符');
  need(Array.isArray(data.changes)&&data.changes.length>0&&data.changes.length<=Object.keys(fields).length,'建议数量无效');
  const used=new Set();
  return data.changes.map(change=>{
    need(exact(change,['op','before','after','reason']),'建议条目格式无效');
    const {op,before,after,reason}=change;
    need(typeof op==='string' && Object.hasOwn(fields,op) && Object.hasOwn(request.values,op),'含有不支持或当前不可用的操作');
    need(!used.has(op),'同一参数不能重复修改');used.add(op);
    const f=fields[op];
    need(Number.isFinite(before) && before===request.values[op],f.label+'原值已变化，请重新预览');
    need(Number.isFinite(after) && after>=f.min && after<=f.max && after!==before,
      f.label+'应在 '+f.min+' 至 '+f.max+' mm 内，且与原值不同');
    need(typeof reason==='string' && reason.trim() && reason.length<=120,'请用 1 至 120 字说明调整理由');
    return Object.freeze({op,before,after,reason:reason.trim(),label:f.label});
  });
}

export function startProposal(doc,requestId){
  const actor=activeActor(doc);
  const values={};
  for(const [op,f] of Object.entries(fields)){
    const v=f.get(actor.state);
    if(Number.isFinite(v))values[op]=v;
  }
  const request=Object.freeze({schema:1,documentVersion:1,requestId,actorId:actor.id,units:'mm',values:Object.freeze(values)});
  return beginReview(doc,request,cleanChanges,(state,edit)=>fields[edit.op].set(state,edit.after));
}

// Each contract supplies its own validator and writer. A result can only
// replace the current selection once, against the exact previewed document.
export function beginReview(doc,request,clean,write){
  const actor=activeActor(doc),initial=JSON.stringify(doc);
  let closed=false,version=0;
  function current(d){
    return !closed && d===doc && d.active===actor.id && d.actors.includes(actor) && JSON.stringify(d)===initial;
  }
  function requireCurrent(d){
    need(current(d),'人物或项目已变化，请关闭后重新生成建议');
  }
  function review(d,data,options){
    const token=++version;
    requireCurrent(d);
    const changes=Object.freeze(clean(data,request,options));
    function selected(target,keys){
      requireCurrent(target);
      need(token===version,'预览已更新，请使用最新建议');
      need(Array.isArray(keys)&&keys.length>0,'请至少选择一项调整');
      const edits=changes.filter(x=>keys.includes(x.op));
      need(edits.length===keys.length,'选择的调整无效');
      return edits;
    }
    function preview(target,keys){
      const edits=selected(target,keys),copy=structuredClone(target);
      const state=activeActor(copy).state;
      for(const edit of edits)write(state,edit);
      return copy;
    }
    function accept(target,keys,record){
      const edits=selected(target,keys);
      closed=true;
      record();
      for(const edit of edits)write(actor.state,edit);
    }
    return {changes,preview,accept};
  }
  return {request,current,review,cancel(){closed=true}};
}

// A local, deterministic sample. No document, asset bank, image or history
// is passed to the provider, only the allowed values of the selected actor.
export const localAdvisor={
  id:'local-sample',capabilities:['proposeEdits'],
  proposeEdits(request){
    const {values,...header}=request,changes=[];
    function suggest(op,delta,reason){
      const before=values[op],f=fields[op];
      if(before===undefined)return;
      const after=Math.max(f.min,Math.min(f.max,before+delta));
      if(after!==before)changes.push({op,before,after,reason});
    }
    if(values.setNeckDelta<=NECK_RANGE.min)
      suggest('setNeckDelta',4,'略微拉开下颌与衣领的间距。');
    else suggest('setNeckDelta',-4,'让下颌更靠近衣领，收紧肩颈轮廓。');
    suggest('setFringe',8,'略微抬起发际，给眉眼留出空间。');
    return {...header,changes};
  }
};

async function requestEdits(provider,request,{signal,timeout=5000}={}){
  need(provider?.capabilities?.includes('proposeEdits') && typeof provider.proposeEdits==='function','当前来源不支持参数建议');
  need(exact(request,[...envelope,'values']) && Object.entries(request.values).every(([id,n])=>Object.hasOwn(fields,id)&&Number.isFinite(n)),
    '离线建议只接受已选角色的指定参数，不读取参考图');
  return withDeadline(inner=>provider.proposeEdits(request,inner),signal,timeout);
}
async function withDeadline(run,signal,timeout){
  need(!signal?.aborted,'已取消建议');
  const controller=new AbortController();
  let timer,cancel;
  try{
    const stop=new Promise((_,reject)=>{
      const abort=message=>{reject(Error(message));controller.abort()};
      cancel=()=>abort('已取消建议');
      signal?.addEventListener('abort',cancel,{once:true});
      timer=setTimeout(()=>abort('生成建议超时'),timeout);
    });
    return await Promise.race([stop,run(controller.signal)]);
  }finally{
    clearTimeout(timer);
    signal?.removeEventListener('abort',cancel);
  }
}
export { requestEdits, withDeadline };
