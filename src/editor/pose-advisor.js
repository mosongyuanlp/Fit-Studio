import { parsePoseResult, phrasePose, startPoseProposal } from '../ai/pose-advisor.js';
import { posePrompt, requestPose } from '../ai/pose-model.js';
import { activeActor } from '../project/document.js';
import { boundsOf, planViews } from '../render/framing.js';
import { mix, sub } from '../core/math.js';
import { imageAssetOf, MAX_BACKDROP_BYTES, need } from '../io/mesh-reader.js';
import { decodeBackdropEntry } from '../render/webgl.js';
import { $, on } from './dom.js';

const examples={Wave:'左手挥手，头向右转',Reach:'半蹲，双臂前伸，抬头',Walk:'右脚向前迈步，举起右手，身体左转'};
export function createPoseAdvisor(app){
  const dialog=$('poseAiDialog'),mode=$('poseAiMode'),text=$('poseAiText'),run=$('poseAiRun'),apply=$('poseAiApply');
  const prompt=$('poseAiPrompt'),json=$('poseAiJSON'),file=$('poseAiFile'),photo=$('poseAiPhoto'),allow=$('poseAiAllow');
  const list=$('poseAiItems'),direction=$('poseAiView'),amount=$('poseAiAmount');
  let ticket,review,result,pending,before,original,after,proposed,selection,serial=0,imageId=0,decoding=false;
  const isOpen=()=>!!ticket;
  const chosen=()=>[...list.children].filter(r=>r.children[0].checked).map(r=>r.dataset.joint);
  const current=()=>ticket?.current(app.doc);
  function status(message,error=false){
    $('poseAiStatus').textContent=message;
    $('poseAiStatus').classList.toggle('warn',error);
  }
  function hideCandidate(){
    after=proposed=selection=null;
    apply.disabled=true;apply.textContent='采纳姿势';
    $('poseAiAfter').hidden=true;$('poseAiEmpty').hidden=false;
  }
  function reset(){
    pending?.abort();pending=review=result=null;
    hideCandidate();list.replaceChildren();
    $('poseAiAll').disabled=$('poseAiNone').disabled=amount.disabled=true;
    amount.value='100';
    run.disabled=decoding;
    run.textContent=mode.value==='manual'?'校验并预览':'生成预览';
  }
  function clearImage(){
    imageId++;decoding=false;file.value='';allow.checked=false;
    photo.hidden=$('poseAiConsent').hidden=$('poseAiClear').hidden=true;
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
      run.disabled=$('poseAiCopy').disabled=true;
      json.value=prompt.value='';$('poseAiBefore').hidden=true;
      status('人物或项目已变化，请关闭窗口后重新生成。',true);
    }
  }
  function refresh(initial=false){
    if(initial!==true&&!current())return sync();
    reset();ticket?.cancel();
    ticket=startPoseProposal(app.doc,Date.now().toString(36)+'-'+(++serial));
    prompt.value=json.value='';
    if(mode.value==='manual'){
      try{prompt.value=posePrompt(ticket.request,text.value)}
      catch(e){run.disabled=true;status(e.message,true);return}
      status('使用上方提示词生成 JSON，再粘贴并校验。');
    }else status('生成预览后可逐个关节选择。');
  }
  function changeMode(initial=false){
    clearImage();
    $('poseAiExamples').hidden=mode.value!=='phrase';
    $('poseAiLocal').hidden=mode.value!=='model';
    $('poseAiManual').hidden=mode.value!=='manual';
    refresh(initial);
  }
  // One frame for both meshes, including raised hands and accessories.
  function draw(){
    const b=proposed||original;
    const lo=original.lo.map((v,i)=>Math.min(v,b.lo[i])),hi=original.hi.map((v,i)=>Math.max(v,b.hi[i]));
    const view=planViews({center:mix(lo,hi,.5),size:sub(hi,lo)},.9,[direction.value])[0];
    app.compose.prints.comparison(before,view,$('poseAiBefore'));
    $('poseAiBefore').hidden=false;
    if(after)app.compose.prints.comparison(after,view,$('poseAiAfter'));
  }
  function preview(){
    hideCandidate();
    if(!current())return sync();
    if(!review)return;
    try{
      const keys=chosen();
      if(!keys.length){draw();status('请勾选至少一个关节。');return}
      after=app.session.previewActor(review.preview(app.doc,keys));
      proposed=boundsOf(after);
      draw();
      $('poseAiAfter').hidden=false;$('poseAiEmpty').hidden=true;
      selection=keys;apply.disabled=false;apply.textContent='采纳 '+keys.length+' 处';
      status('只改勾选的关节，采纳后可一步撤销。');
    }catch(e){hideCandidate();status(e.message,true)}
  }
  function show(data,keep=null){
    review=ticket.review(app.doc,data,{percent:Number(amount.value)});
    result=data;
    list.replaceChildren();
    for(const edit of review.changes){
      const row=document.createElement('label'),box=document.createElement('input');
      const name=document.createElement('strong'),note=document.createElement('span');
      row.dataset.joint=edit.op;box.type='checkbox';box.checked=!keep||keep.includes(edit.op);box.onchange=preview;
      name.textContent=edit.label;
      note.textContent=edit.before.join(' / ')+' → '+edit.after.join(' / ');
      row.append(box,name,note);list.append(row);
    }
    $('poseAiAll').disabled=$('poseAiNone').disabled=amount.disabled=false;
    preview();
  }
  async function generate(){
    if(!current())return sync();
    if(decoding)return;
    if(pending){reset();status('已停止生成。');return}
    reset();
    const active=ticket;
    try{
      if(mode.value==='phrase')return show(phrasePose(active.request,text.value));
      if(mode.value==='manual')return show(parsePoseResult(json.value));
      const job=pending=new AbortController();
      run.textContent='停止生成';status('正在检查并调用本机模型…');
      try{
        const data=await requestPose(active.request,text.value,{image:photo.hidden?null:photo,approved:allow.checked,signal:job.signal});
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
    $('poseAiClear').hidden=false;status('正在本机读取参考图…');
    try{
      need(source.size<=MAX_BACKDROP_BYTES,'请选择 8 MiB 以内的 PNG、JPEG 或 WebP');
      const entry=imageAssetOf(await source.arrayBuffer(),'pose');
      if(id!==imageId)return;
      const image=await decodeBackdropEntry(entry);
      if(id!==imageId)return;
      need(image,'无法解码参考图，请更换图片');
      const scale=Math.min(1,768/Math.max(image.naturalWidth,image.naturalHeight));
      photo.width=Math.max(1,Math.round(image.naturalWidth*scale));
      photo.height=Math.max(1,Math.round(image.naturalHeight*scale));
      photo.getContext('2d').drawImage(image,0,0,photo.width,photo.height);
      photo.hidden=$('poseAiConsent').hidden=false;
      status('图片仅用于本次建议。确认允许后点击生成预览。');
    }catch(e){
      if(id===imageId){clearImage();status(e.message.replaceAll('背景图','参考图'),true);run.disabled=false}
    }finally{if(id===imageId){decoding=false;run.disabled=false}}
  }
  function open(){
    if(ticket)return;
    app.camera.flush();
    const actor=activeActor(app.doc);
    $('poseAiActor').textContent=actor.name+' · '+actor.id;
    mode.value='phrase';text.value=examples.Wave;direction.value='front';
    $('poseAiBefore').hidden=true;$('poseAiCopy').disabled=false;
    changeMode(true);
    if(dialog.showModal)dialog.showModal();else dialog.open=true;
    try{
      before=app.session.previewActor(structuredClone(app.doc));original=boundsOf(before);
      generate();
      if($('poseAiBefore').hidden)draw();
    }catch(e){status(e.message,true)}
  }
  on('poseAiCopy',async()=>{
    if(!prompt.value||!current())return;
    const active=ticket;
    try{
      await navigator.clipboard.writeText(prompt.value);
      if(active===ticket)status('已复制本次提示词。粘贴 AI 的 JSON 结果后点击校验并预览。');
    }catch{
      if(active===ticket){prompt.select();status('请按 Ctrl+C 或使用系统菜单复制选中的提示词。')}
    }
  });
  on('poseAiApply',()=>{
    if(!selection||!review||apply.disabled)return;
    try{
      need(chosen().join()===selection.join(),'选择已变化，请重新预览');
      review.accept(app.doc,selection,app.history.record);
    }catch(e){hideCandidate();status(e.message,true);return}
    close();app.camera.rebuild();app.tools.note('已采纳所选关节，可一步撤销');
  });
  for(const [key,value] of Object.entries(examples))on('poseAi'+key,()=>{text.value=value;refresh();generate()});
  for(const key of ['All','None'])on('poseAi'+key,()=>{
    for(const row of list.children)row.children[0].checked=key==='All';
    preview();
  });
  amount.onchange=()=>{
    if(!result)return;
    try{show(result,chosen())}
    catch(e){reset();status(e.message,true)}
  };
  direction.onchange=()=>{
    if(!current())return sync();
    try{draw()}catch(e){hideCandidate();status(e.message,true)}
  };
  mode.onchange=()=>changeMode();text.oninput=()=>refresh();file.onchange=readPhoto;allow.onchange=()=>refresh();
  json.oninput=()=>{
    if(!current())return sync();
    reset();
    if(!prompt.value){run.disabled=true;status('请先填写动作描述。',true);return}
    status('结果已改动，请重新校验并预览。');
  };
  on('poseAiClear',()=>{clearImage();refresh()});
  on('poseAiOpen',open);on('poseAiClose',close);on('poseAiRun',generate);
  dialog.oncancel=e=>{e.preventDefault();close()};
  return {open,close,isOpen,sync};
}
