import { localAdvisor, requestEdits, startProposal } from '../ai/proposals.js';
import { activeActor } from '../project/document.js';
import { at, world } from '../core/math.js';
import { $, on } from './dom.js';

export function createAdvisor(app){
  const dialog=$('adviceDialog'),json=$('adviceJSON');
  let ticket,review,pending,view,serial=0,ready=false;
  const isOpen=()=>!!ticket;
  const chosen=() => [...$('adviceItems').children].filter(row=>row.children[0].checked).map(row=>row.dataset.op);
  function status(text,error=false){
    $('adviceStatus').textContent=text;
    $('adviceStatus').classList.toggle('warn',error);
  }
  function disable(){
    ready=false;
    $('adviceApply').disabled=true;
    $('adviceAfter').hidden=true;
    $('adviceEmpty').hidden=false;
  }
  function sync(){
    if(ticket&&!ticket.current(app.doc)){
      disable();review=null;
      $('adviceItems').replaceChildren();
      status('人物或项目已变化，请关闭后重新生成建议。',true);
    }
  }
  function close(){
    pending?.abort();pending=null;
    ticket?.cancel();ticket=review=view=null;
    json.value='';
    $('adviceItems').replaceChildren();
    disable();
    if(dialog.close)dialog.close();else dialog.open=false;
  }
  function showCandidate(){
    disable();
    if(!review)return;
    const keys=chosen();
    if(!keys.length){status('勾选要预览的调整。');return}
    try{
      const copy=review.preview(app.doc,keys);
      const layer=app.session.previewActor(copy);
      app.compose.prints.comparison(layer,view,$('adviceAfter'));
      $('adviceEmpty').hidden=true;$('adviceAfter').hidden=false;
      ready=true;
      $('adviceApply').disabled=false;
      $('adviceApply').textContent='采纳 '+keys.length+' 项';
      status('仅改动勾选项，可一步撤销。');
    }catch(e){status(e.message,true)}
  }
  function render(data){
    disable();review=null;$('adviceItems').replaceChildren();
    try{
      review=ticket.review(app.doc,data);
      for(const change of review.changes){
        const row=document.createElement('label'),box=document.createElement('input');
        row.dataset.op=change.op;box.type='checkbox';box.checked=true;box.onchange=showCandidate;
        const copy=document.createElement('span'),title=document.createElement('strong'),note=document.createElement('small');
        title.textContent=change.label+'　'+change.before+' → '+change.after+' mm';
        note.textContent=change.reason;
        copy.append(title,note);row.append(box,copy);$('adviceItems').append(row);
      }
      showCandidate();
    }catch(e){status(e.message,true)}
  }
  function invalidate(){
    review=null;disable();$('adviceItems').replaceChildren();
    status('内容已改动，校验并预览后才能采纳。');
  }
  json.oninput=invalidate;
  on('adviceParse',()=>{
    invalidate();
    if(json.value.length>8192)return status('建议过长，最多 8192 个字符。',true);
    try{render(JSON.parse(json.value))}
    catch{status('无法读取 JSON，请检查引号、括号和逗号。',true)}
  });
  async function open(){
    if(ticket)return;
    app.camera.flush();
    const actor=activeActor(app.doc);
    const active=ticket=startProposal(app.doc,Date.now().toString(36)+'-'+(++serial));
    const job=pending=new AbortController();
    $('adviceActor').textContent=actor.name+' · '+actor.id;
    $('adviceSource').open=false;
    json.value='';json.disabled=true;
    $('adviceParse').disabled=true;
    $('adviceBefore').hidden=true;
    disable();status('正在生成本地对照…');
    if(dialog.showModal)dialog.showModal();else dialog.open=true;
    try{
      const data=await requestEdits(localAdvisor,active.request,{signal:job.signal});
      if(active!==ticket)return;
      if(!active.current(app.doc)){sync();return}
      const layer=app.session.previewActor(structuredClone(app.doc));
      // Both images use the original target. Re-centering the candidate
      // would hide the small vertical movements this preview should reveal.
      const skull=world(layer.model.roots.skull);
      view={yaw:1.08,pitch:.015,roll:0,focal:0,span:415*layer.model.roots.fit.headK,
        target:at(skull,[0,-62,0])};
      app.compose.prints.comparison(layer,view,$('adviceBefore'));
      $('adviceBefore').hidden=false;
      json.value=JSON.stringify(data,null,2);json.disabled=false;
      $('adviceParse').disabled=false;
      render(data);
    }catch(e){if(active===ticket)status(e.message,true)}
    finally{if(pending===job)pending=null}
  }
  on('adviceApply',()=>{
    if(!ticket||!review||!ready)return;
    try{
      review.accept(app.doc,chosen(),app.history.record);
    }catch(e){disable();status(e.message,true);return}
    close();
    app.camera.rebuild();
    app.tools.note('已采纳所选建议，可一步撤销');
  });
  on('adviceOpen',open);
  on('adviceClose',close);
  dialog.oncancel=e=>{e.preventDefault();close()};
  return {open,close,sync,isOpen};
}
