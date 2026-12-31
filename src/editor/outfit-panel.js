import { outfitIndex, recommend, outfitLinks } from '../ai/outfits.js';
import { alreadyWorn, outfitReview } from '../project/outfit-review.js';
import { activeActor } from '../project/document.js';
import { boundsOf } from '../render/framing.js';
import { at, world, mix, sub } from '../core/math.js';
import { wardrobe } from '../equipment/registry.js';
import { $, on, uiButton } from './dom.js';

function framing(before,after,angle){
  if(angle==='head'){
    return {target:at(world(before.model.roots.skull),[0,-120,0]),span:650*before.model.roots.fit.headK,yaw:.68,pitch:.04,roll:0,focal:0};
  }
  const a=boundsOf(before),b=after?boundsOf(after):a;
  const lo=a.lo.map((v,i)=>Math.min(v,b.lo[i])),hi=a.hi.map((v,i)=>Math.max(v,b.hi[i]));
  const [x,y,z]=sub(hi,lo),yaw={front:0,iso:.59,back:Math.PI}[angle];
  const span=Math.max(y,(x*Math.abs(Math.cos(yaw))+z*Math.abs(Math.sin(yaw)))/.9)*1.13;
  return {target:mix(lo,hi,.5),span,yaw,pitch:0,roll:0,focal:0};
}

export function createOutfitPanel(app){
  const dialog=$('outfitDialog'),query=$('outfitQuery'),plan=$('outfitPlan'),apply=$('outfitApply');
  const views={},rows=new Map(),extras=new Map();
  let review,index,before,after,fix,angle,dirty;
  function status(text,error=false){
    $('outfitStatus').textContent=text;
    $('outfitStatus').classList.toggle('warn',error);
  }
  function invalidate(message='请重新生成建议'){
    review?.invalidate();
    after=fix=null;
    apply.disabled=true;apply.textContent='采纳搭配';
    $('outfitFix').hidden=true;
    $('outfitNotes').textContent='';
    $('outfitAfter').hidden=true;
    $('outfitEmpty').hidden=false;$('outfitEmpty').textContent=message;
  }
  function sync(){
    if(!review||!review.current()){
      invalidate('预览已过期');
      status('项目或人物已变化，请关闭后重新打开。',true);
      return false;
    }
    return true;
  }
  function close(){
    review?.cancel();
    before=after=index=review=fix=null;
    rows.clear();extras.clear();
    $('outfitSlots').replaceChildren();$('outfitExtras').replaceChildren();plan.replaceChildren();
    query.value='';invalidate();
    if(dialog.close)dialog.close();else dialog.open=false;
  }
  function render(){
    if(!before)return;
    const view=framing(before,after,angle);
    app.compose.prints.comparison(before,view,$('outfitBefore'));
    if(after){
      app.compose.prints.comparison(after,view,$('outfitAfter'));
      $('outfitAfter').hidden=false;$('outfitEmpty').hidden=true;
    }
    for(const [key,button] of Object.entries(views)){
      button.classList.toggle('active',key===angle);
      button.setAttribute('aria-pressed',String(key===angle));
    }
  }
  function failure(e){
    invalidate('无法预览，请调整选项');
    status(e.message,true);
  }
  function preview(){
    if(dirty){invalidate();status('关键词已变更，请重新生成建议。');return}
    invalidate('请先解决下方配套冲突');
    if(!sync()||!before)return;
    try{
      const kit={};
      for(const [slot,{check,select}] of rows){
        const old=app.state.kit[slot];
        check.disabled=select.value===old;
        if(check.disabled)check.checked=false;
        kit[slot]=check.checked?select.value:old;
      }
      const links=outfitLinks(kit,app.state.kit);
      if(links.issues.length){
        fix=links.fix;
        $('outfitFix').hidden=false;
        status(links.issues.join('。')+'。可手动改选，或按呼吸件补齐。',true);
        render();return;
      }
      const add=[...extras].filter(([,box])=>!box.disabled&&box.checked).map(([id])=>id);
      const result=review.stage(kit,add);
      after=result.layer;
      render();
      $('outfitNotes').textContent=result.notes.join('。');
      apply.disabled=!result.count;
      if(result.count)apply.textContent='采纳 '+result.count+' 项';
      status(result.count?'仅修改勾选项，可一步撤销。取消勾选即可保留原件。':'与当前穿戴一致，可替换单品或添加挂件。');
    }catch(e){failure(e)}
  }
  function slotRow(slot,suggested){
    const row=document.createElement('div'),label=document.createElement('label'),check=document.createElement('input');
    const old=document.createElement('span'),select=document.createElement('select');
    const [name,options]=wardrobe[slot],value=app.state.kit[slot];
    row.dataset.slot=slot;check.type='checkbox';
    check.checked=suggested!==value;check.onchange=preview;
    label.append(check,name);
    old.textContent=options[value];
    select.setAttribute('aria-label','建议'+name);
    for(const [id,title] of Object.entries(options))select.append(new Option(title,id));
    select.value=suggested;
    select.onchange=()=>{check.checked=true;preview()};
    row.append(label,old,select);$('outfitSlots').append(row);
    rows.set(slot,{check,select});
  }
  function generate(match=false){
    if(!sync()||!before)return;
    invalidate();
    try{
      // Refresh here too, since IndexedDB may finish opening after the dialog.
      const selected=plan.value||'rescue';
      index=outfitIndex(app.shelf.catalogue);
      const result=recommend(index,selected,query.value,match?app.state.kit:null);
      plan.replaceChildren();
      for(const [id,entry] of index.plans)plan.append(new Option(entry.name,id));
      plan.value=result.plan.id;
      $('outfitReason').textContent='方案依据 · '+result.plan.name+'　'+result.plan.reason;
      $('outfitMissing').textContent=result.missing.length?'未匹配 · 待核对或创建　'+result.missing.join('、'):'';
      rows.clear();extras.clear();
      $('outfitSlots').replaceChildren();$('outfitExtras').replaceChildren();
      for(const slot of Object.keys(wardrobe))slotRow(slot,result.kit[slot]??app.state.kit[slot]);
      for(const [id,entry] of index.extras){
        const label=document.createElement('label'),check=document.createElement('input');
        const worn=alreadyWorn(app.state.extras,entry);
        check.type='checkbox';check.disabled=!!worn;
        check.checked=!worn&&result.extras.includes(id);check.onchange=preview;
        label.append(check,entry.name+(worn?(worn.visible?' · 已有':' · 已隐藏'):''));
        $('outfitExtras').append(label);extras.set(id,check);
      }
      review.cancel();review=outfitReview(app,index);dirty=false;
      preview();
    }catch(e){failure(e)}
  }
  function open(){
    if(review)return;
    app.camera.flush();
    const actor=activeActor(app.doc);
    $('outfitActor').textContent=actor.name+' · '+actor.id;
    $('outfitMissing').textContent=$('outfitReason').textContent='';
    angle='iso';query.value='';plan.value='rescue';
    review=outfitReview(app,null);
    invalidate();status('生成对照预览…');
    if(dialog.showModal)dialog.showModal();else dialog.open=true;
    try{
      before=app.session.previewActor(structuredClone(app.doc));
      generate();
    }catch(e){failure(e)}
  }
  for(const [key,name] of Object.entries({iso:'斜视',front:'正面',back:'背面',head:'头肩'})){
    views[key]=uiButton(name,()=>{
      if(!sync())return;
      angle=key;
      try{render()}catch(e){failure(e)}
    },$('outfitViews'));
  }
  on('outfitFix',()=>{
    if(!fix||!sync())return;
    for(const [slot,value] of Object.entries(fix)){
      const {select,check}=rows.get(slot);
      select.value=value;check.checked=true;
    }
    preview();
  });
  on('outfitApply',()=>{
    if(apply.disabled||!after||!sync())return;
    try{review.accept()}catch(e){failure(e);return}
    close();app.tools.turnOn();app.scope='both';
    app.camera.rebuild();app.camera.frame('full','iso');
    app.tools.note('已采纳搭配，可一步撤销');
  });
  plan.onchange=()=>{query.value='';generate()};
  query.oninput=()=>{dirty=true;invalidate();status('关键词已变更，请重新生成建议。')};
  query.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();generate()}};
  for(const id of ['outfitRain','outfitDive','outfitWork'])on(id,()=>{query.value=$(id).textContent;generate()});
  on('outfitMatch',()=>{query.value='';generate(true)});
  on('outfitGenerate',()=>generate());
  on('outfitOpen',open);on('outfitClose',close);
  dialog.oncancel=e=>{e.preventDefault();close()};
  return {open,close,sync:()=>{if(review)sync()},isOpen:()=>!!review};
}
