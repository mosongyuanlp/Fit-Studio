import { parseFigureResult, phraseFigure, startFigureProposal } from '../ai/figure-advisor.js';
import { figurePrompt, requestFigure } from '../ai/figure-model.js';
import { activeActor } from '../project/document.js';
import { boundsOf } from '../render/framing.js';
import { mix, sub } from '../core/math.js';
import { imageAssetOf, MAX_BACKDROP_BYTES, need } from '../io/mesh-reader.js';
import { decodeBackdropEntry } from '../render/webgl.js';
import { $, on } from './dom.js';

const examples={Tall:'身高172，肩宽加2',Slim:'体重减4，腰围减小',Neck:'颈长缩短4'};
export function createFigureAdvisor(app){
  const dialog=$('figureAiDialog'),mode=$('figureAiMode'),text=$('figureAiText'),run=$('figureAiRun'),apply=$('figureAiApply');
  const prompt=$('figureAiPrompt'),json=$('figureAiJSON'),file=$('figureAiFile'),photo=$('figureAiPhoto'),allow=$('figureAiAllow');
  const list=$('figureAiItems'),direction=$('figureAiView');
  let ticket,review,result,pending,before,original,after,proposed,selection,serial=0,imageId=0,decoding=false;
  const isOpen=()=>!!ticket;
  const chosen=()=>[...list.children].filter(r=>r.children[0].checked).map(r=>r.dataset.op);
  const current=()=>ticket?.current(app.doc);
  function status(message,error=false){
    $('figureAiStatus').textContent=message;
    $('figureAiStatus').classList.toggle('warn',error);
  }
  function hideCandidate(){
    after=proposed=selection=null;
    apply.disabled=true;apply.textContent='采纳调整';
    $('figureAiAfter').hidden=true;$('figureAiEmpty').hidden=false;
  }
  function reset(){
    pending?.abort();pending=review=result=null;
    hideCandidate();list.replaceChildren();
    $('figureAiAll').disabled=$('figureAiNone').disabled=true;
    run.disabled=decoding;
    run.textContent=mode.value==='manual'?'校验并预览':'生成预览';
  }
  function clearImage(){
    imageId++;decoding=false;file.value='';allow.checked=false;
    photo.hidden=$('figureAiConsent').hidden=$('figureAiClear').hidden=true;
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
      run.disabled=$('figureAiCopy').disabled=true;
      json.value=prompt.value='';$('figureAiBefore').hidden=true;
      status('人物或项目已变化，请关闭窗口后重新生成。',true);
    }
  }
  function refresh(initial=false){
    if(initial!==true&&!current())return sync();
    reset();ticket?.cancel();
    ticket=startFigureProposal(app.doc,Date.now().toString(36)+'-'+(++serial));
    prompt.value=json.value='';
    if(mode.value==='manual'){
      try{prompt.value=figurePrompt(ticket.request,text.value)}
      catch(e){run.disabled=true;status(e.message,true);return}
      status('使用上方提示词生成 JSON，再粘贴并校验。');
    }else status('生成预览后可逐项选择。改身高或体重时，未固定的围度会按原规则联动。');
  }
  function changeMode(initial=false){
    clearImage();
    $('figureAiExamples').hidden=mode.value!=='phrase';
    $('figureAiLocal').hidden=mode.value!=='model';
    $('figureAiManual').hidden=mode.value!=='manual';
    refresh(initial);
  }
  function draw(){
    const b=proposed||original;
    const lo=original.lo.map((v,i)=>Math.min(v,b.lo[i])),hi=original.hi.map((v,i)=>Math.max(v,b.hi[i]));
    const yaw={front:0,iso:.59,right:Math.PI/2,back:Math.PI}[direction.value];
    const [x,y,z]=sub(hi,lo);
    const view={target:mix(lo,hi,.5),span:Math.max(y,(x*Math.abs(Math.cos(yaw))+z*Math.abs(Math.sin(yaw)))/.9)*1.13,yaw,pitch:0,roll:0,focal:0};
    app.compose.prints.comparison(before,view,$('figureAiBefore'));
    $('figureAiBefore').hidden=false;
    if(after)app.compose.prints.comparison(after,view,$('figureAiAfter'));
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
      $('figureAiAfter').hidden=false;$('figureAiEmpty').hidden=true;
      selection=keys;apply.disabled=false;apply.textContent='采纳 '+keys.length+' 项';
      status('只改勾选项。改围度会固定该项，采纳后可一步撤销。');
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
      note.textContent=edit.before+' → '+edit.after+' '+edit.unit+'　'+edit.reason;
      row.append(box,name,note);list.append(row);
    }
    $('figureAiAll').disabled=$('figureAiNone').disabled=false;
    preview();
  }
  async function generate(){
    if(!current())return sync();
    if(decoding)return;
    if(pending){reset();status('已停止生成。');return}
    reset();
    const active=ticket;
    try{
      if(mode.value==='phrase')return show(phraseFigure(active.request,text.value));
      if(mode.value==='manual')return show(parseFigureResult(json.value));
      const job=pending=new AbortController();
      run.textContent='停止生成';status('正在检查并调用本机模型…');
      try{
        const data=await requestFigure(active.request,text.value,{image:photo.hidden?null:photo,approved:allow.checked,signal:job.signal});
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
    $('figureAiClear').hidden=false;status('正在本机读取参考图…');
    try{
      need(source.size<=MAX_BACKDROP_BYTES,'请选择 8 MiB 以内的 PNG、JPEG 或 WebP');
      const entry=imageAssetOf(await source.arrayBuffer(),'figure');
      if(id!==imageId)return;
      const image=await decodeBackdropEntry(entry);
      if(id!==imageId)return;
      need(image,'无法解码参考图，请更换图片');
      const scale=Math.min(1,768/Math.max(image.naturalWidth,image.naturalHeight));
      photo.width=Math.max(1,Math.round(image.naturalWidth*scale));
      photo.height=Math.max(1,Math.round(image.naturalHeight*scale));
      photo.getContext('2d').drawImage(image,0,0,photo.width,photo.height);
      photo.hidden=$('figureAiConsent').hidden=false;
      status('单张图不能准确测量身高三围。确认允许后，只把估计当作参考。');
    }catch(e){
      if(id===imageId){clearImage();status(e.message.replaceAll('背景图','参考图'),true);run.disabled=false}
    }finally{if(id===imageId){decoding=false;run.disabled=false}}
  }
  function open(){
    if(ticket)return;
    app.camera.flush();
    const actor=activeActor(app.doc);
    $('figureAiActor').textContent=actor.name+' · '+actor.id;
    mode.value='phrase';text.value=examples.Tall;direction.value='iso';
    $('figureAiBefore').hidden=true;$('figureAiCopy').disabled=false;
    changeMode(true);
    if(dialog.showModal)dialog.showModal();else dialog.open=true;
    try{
      before=app.session.previewActor(structuredClone(app.doc));original=boundsOf(before);
      generate();
      if($('figureAiBefore').hidden)draw();
    }catch(e){status(e.message,true)}
  }
  on('figureAiCopy',async()=>{
    if(!prompt.value||!current())return;
    const active=ticket;
    try{
      await navigator.clipboard.writeText(prompt.value);
      if(active===ticket)status('已复制本次提示词。粘贴 AI 的 JSON 结果后点击校验并预览。');
    }catch{
      if(active===ticket){prompt.select();status('请按 Ctrl+C 或使用系统菜单复制选中的提示词。')}
    }
  });
  on('figureAiApply',()=>{
    if(!selection||!review||apply.disabled)return;
    try{
      need(chosen().join()===selection.join(),'选择已变化，请重新预览');
      review.accept(app.doc,selection,app.history.record);
    }catch(e){hideCandidate();status(e.message,true);return}
    close();app.camera.rebuild();app.tools.note('已采纳所选体型调整，可一步撤销');
  });
  for(const [key,value] of Object.entries(examples))on('figureAi'+key,()=>{text.value=value;refresh();generate()});
  for(const key of ['All','None'])on('figureAi'+key,()=>{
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
    if(!prompt.value){run.disabled=true;status('请先填写体型描述。',true);return}
    status('结果已改动，请重新校验并预览。');
  };
  on('figureAiClear',()=>{clearImage();refresh()});
  on('figureAiOpen',open);on('figureAiClose',close);on('figureAiRun',generate);
  dialog.oncancel=e=>{e.preventDefault();close()};
  return {open,close,isOpen,sync};
}
