import { parseLookResult, phraseLook, startLookProposal } from '../ai/look-advisor.js';
import { lookPrompt, requestLook } from '../ai/look-model.js';
import { activeActor } from '../project/document.js';
import { boundsOf } from '../render/framing.js';
import { mix, sub } from '../core/math.js';
import { imageAssetOf, MAX_BACKDROP_BYTES, need } from '../io/mesh-reader.js';
import { decodeBackdropEntry } from '../render/webgl.js';
import { $, on } from './dom.js';

const examples={Long:'中分长发，深棕发色',Pony:'高马尾，黑色头发',Rain:'短碎发，雨靴猎绿'};
function showValue(edit){
  if(edit.kind==='style')return edit.before+' → '+edit.after;
  return edit.before+' → '+edit.after;
}
export function createLookAdvisor(app){
  const dialog=$('lookAiDialog'),mode=$('lookAiMode'),text=$('lookAiText'),run=$('lookAiRun'),apply=$('lookAiApply');
  const prompt=$('lookAiPrompt'),json=$('lookAiJSON'),file=$('lookAiFile'),photo=$('lookAiPhoto'),allow=$('lookAiAllow');
  const list=$('lookAiItems'),direction=$('lookAiView');
  let ticket,review,result,pending,before,original,after,proposed,selection,serial=0,imageId=0,decoding=false;
  const isOpen=()=>!!ticket;
  const chosen=()=>[...list.children].filter(r=>r.children[0].checked).map(r=>r.dataset.op);
  const current=()=>ticket?.current(app.doc);
  function status(message,error=false){
    $('lookAiStatus').textContent=message;
    $('lookAiStatus').classList.toggle('warn',error);
  }
  function hideCandidate(){
    after=proposed=selection=null;
    apply.disabled=true;apply.textContent='采纳调整';
    $('lookAiAfter').hidden=true;$('lookAiEmpty').hidden=false;
  }
  function reset(){
    pending?.abort();pending=review=result=null;
    hideCandidate();list.replaceChildren();
    $('lookAiAll').disabled=$('lookAiNone').disabled=true;
    run.disabled=decoding;
    run.textContent=mode.value==='manual'?'校验并预览':'生成预览';
  }
  function clearImage(){
    imageId++;decoding=false;file.value='';allow.checked=false;
    photo.hidden=$('lookAiConsent').hidden=$('lookAiClear').hidden=true;
    photo.width=photo.height=1;
  }
  function close(){
    clearImage();reset();ticket?.cancel();ticket=before=original=null;
    text.value=json.value=prompt.value='';
    if(dialog.close)dialog.close();else dialog.open=false;
  }
  function sync(){
    if(ticket&&!current()){
      clearImage();reset();ticket.cancel();
      run.disabled=$('lookAiCopy').disabled=true;
      json.value=prompt.value='';$('lookAiBefore').hidden=true;
      status('人物或项目已变化，请关闭窗口后重新生成。',true);
    }
  }
  function refresh(initial=false){
    if(initial!==true&&!current())return sync();
    reset();ticket?.cancel();
    ticket=startLookProposal(app.doc,Date.now().toString(36)+'-'+(++serial));
    prompt.value=json.value='';
    if(mode.value==='manual'){
      try{prompt.value=lookPrompt(ticket.request,text.value)}
      catch(e){run.disabled=true;status(e.message,true);return}
      status('使用上方提示词生成 JSON，再粘贴并校验。');
    }else status('生成预览后可逐项选择。');
  }
  function changeMode(initial=false){
    clearImage();
    $('lookAiExamples').hidden=mode.value!=='phrase';
    $('lookAiLocal').hidden=mode.value!=='model';
    $('lookAiManual').hidden=mode.value!=='manual';
    refresh(initial);
  }
  function draw(){
    const b=proposed||original;
    const lo=original.lo.map((v,i)=>Math.min(v,b.lo[i])),hi=original.hi.map((v,i)=>Math.max(v,b.hi[i]));
    const yaw={front:0,iso:.59,right:Math.PI/2,back:Math.PI}[direction.value];
    const [x,y,z]=sub(hi,lo);
    const view={target:mix(lo,hi,.5),span:Math.max(y,(x*Math.abs(Math.cos(yaw))+z*Math.abs(Math.sin(yaw)))/.9)*1.13,yaw,pitch:0,roll:0,focal:0};
    app.compose.prints.comparison(before,view,$('lookAiBefore'));
    $('lookAiBefore').hidden=false;
    if(after)app.compose.prints.comparison(after,view,$('lookAiAfter'));
  }
  function preview(){
    hideCandidate();
    if(!current())return sync();
    if(!review)return;
    try{
      const keys=chosen();
      if(!keys.length){draw();status('请勾选至少一项调整。');return}
      after=app.session.previewActor(review.preview(app.doc,keys));
      proposed=boundsOf(after);
      draw();
      $('lookAiAfter').hidden=false;$('lookAiEmpty').hidden=true;
      selection=keys;apply.disabled=false;apply.textContent='采纳 '+keys.length+' 项';
      status('只改勾选项，采纳后可一步撤销。');
    }catch(e){hideCandidate();status(e.message,true)}
  }
  function show(data){
    review=ticket.review(app.doc,data);
    result=data;
    list.replaceChildren();
    for(const edit of review.changes){
      const row=document.createElement('label'),box=document.createElement('input');
      const name=document.createElement('strong'),note=document.createElement('span');
      row.dataset.op=edit.op;box.type='checkbox';box.checked=true;box.onchange=preview;
      name.textContent=edit.label;
      note.textContent=showValue(edit)+'　'+edit.reason;
      row.append(box,name,note);list.append(row);
    }
    $('lookAiAll').disabled=$('lookAiNone').disabled=false;
    preview();
  }
  async function generate(){
    if(!current())return sync();
    if(decoding)return;
    if(pending){reset();status('已停止生成。');return}
    reset();
    const active=ticket;
    try{
      if(mode.value==='phrase')return show(phraseLook(active.request,text.value));
      if(mode.value==='manual')return show(parseLookResult(json.value));
      const job=pending=new AbortController();
      run.textContent='停止生成';status('正在检查并调用本机模型…');
      try{
        const data=await requestLook(active.request,text.value,{image:photo.hidden?null:photo,approved:allow.checked,signal:job.signal});
        if(job!==pending)return;
        if(!current())return sync();
        show(data);
      }catch(e){if(job===pending)status(e.message,true)}
      finally{if(job===pending){pending=null;run.textContent='生成预览'}}
    }catch(e){status(e.message,true)}
  }
  async function readPhoto(){
    const source=file.files[0];
    if(!source||!current())return;
    clearImage();decoding=true;refresh();
    const id=imageId;
    $('lookAiClear').hidden=false;status('正在本机读取参考图…');
    try{
      need(source.size<=MAX_BACKDROP_BYTES,'请选择 8 MiB 以内的 PNG、JPEG 或 WebP');
      const entry=imageAssetOf(await source.arrayBuffer(),'look');
      if(id!==imageId)return;
      const image=await decodeBackdropEntry(entry);
      if(id!==imageId)return;
      need(image,'无法解码参考图，请更换图片');
      const scale=Math.min(1,768/Math.max(image.naturalWidth,image.naturalHeight));
      photo.width=Math.max(1,Math.round(image.naturalWidth*scale));
      photo.height=Math.max(1,Math.round(image.naturalHeight*scale));
      photo.getContext('2d').drawImage(image,0,0,photo.width,photo.height);
      photo.hidden=$('lookAiConsent').hidden=false;
      status('图片仅用于本次建议。确认允许后点击生成预览。');
    }catch(e){
      if(id===imageId){clearImage();status(e.message.replaceAll('背景图','参考图'),true);run.disabled=false}
    }finally{if(id===imageId){decoding=false;run.disabled=false}}
  }
  function open(){
    if(ticket)return;
    app.camera.flush();
    const actor=activeActor(app.doc);
    $('lookAiActor').textContent=actor.name+' · '+actor.id;
    mode.value='phrase';text.value=examples.Long;direction.value='iso';
    $('lookAiBefore').hidden=true;$('lookAiCopy').disabled=false;
    changeMode(true);
    if(dialog.showModal)dialog.showModal();else dialog.open=true;
    try{
      before=app.session.previewActor(structuredClone(app.doc));original=boundsOf(before);
      generate();
      if($('lookAiBefore').hidden)draw();
    }catch(e){status(e.message,true)}
  }
  on('lookAiCopy',async()=>{
    if(!prompt.value||!current())return;
    const active=ticket;
    try{
      await navigator.clipboard.writeText(prompt.value);
      if(active===ticket)status('已复制本次提示词。粘贴 AI 的 JSON 结果后点击校验并预览。');
    }catch{
      if(active===ticket){prompt.select();status('请按 Ctrl+C 或使用系统菜单复制选中的提示词。')}
    }
  });
  on('lookAiApply',()=>{
    if(!selection||!review||apply.disabled)return;
    try{
      need(chosen().join()===selection.join(),'选择已变化，请重新预览');
      review.accept(app.doc,selection,app.history.record);
    }catch(e){hideCandidate();status(e.message,true);return}
    close();app.camera.rebuild();app.tools.note('已采纳所选发型或配色，可一步撤销');
  });
  for(const [key,value] of Object.entries(examples))on('lookAi'+key,()=>{text.value=value;refresh();generate()});
  for(const key of ['All','None'])on('lookAi'+key,()=>{
    for(const row of list.children)row.children[0].checked=key==='All';
    preview();
  });
  direction.onchange=()=>{
    if(!current())return sync();
    try{draw()}catch(e){hideCandidate();status(e.message,true)}
  };
  mode.onchange=()=>changeMode();text.oninput=()=>refresh();file.onchange=readPhoto;allow.onchange=()=>refresh();
  json.oninput=()=>{
    if(!current())return sync();
    reset();
    if(!prompt.value){run.disabled=true;status('请先填写发型或配色描述。',true);return}
    status('结果已改动，请重新校验并预览。');
  };
  on('lookAiClear',()=>{clearImage();refresh()});
  on('lookAiOpen',open);on('lookAiClose',close);on('lookAiRun',generate);
  dialog.oncancel=e=>{e.preventDefault();close()};
  return {open,close,isOpen,sync};
}
