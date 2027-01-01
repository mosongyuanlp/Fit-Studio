import { $, fillList, on, saveBlob } from './dom.js';
import { shotPlans, composePlan } from '../ai/shot-plans.js';
import { occlusionPass, subjectFilter, subjectCorners, wideScale, wideCamera, readOcclusion, occlusionSummary, suggestAngle, occlusionParts, describeIssue } from '../ai/occlusion.js';
import { startProposal } from '../ai/proposals.js';
import { activeActor } from '../project/document.js';
import { formats, aspectRatio } from '../project/world.js';
import { deg } from '../core/math.js';
import { cleanFilename } from '../render/framing.js';
import { need } from '../io/mesh-reader.js';

const lensLabel=focal=>focal?focal+' mm':'正交';
const label=c=>c.aspect+'  ·  '+lensLabel(c.focal);
const angle=a=>Math.round(a/deg);
const number=i=>String(i+1).padStart(2,'0');
const wrap=a=>((a+180)%360+360)%360-180;
const percent=v=>Math.round(v*100)+'%';
const axisText=fix=>(fix.key==='turn'?'水平角 ':'俯仰角 ')+(fix.delta>0?'+':'')+fix.delta+'°';
const pixels=c=>c.getContext('2d').getImageData(0,0,c.width,c.height)?.data;
// Statistics renders stay small; the preview and exports keep full size.
const STAT_PX=360;

// Compose the four real views on a separate canvas. The film gate is
// preserved and no editor overlays, crop guides or DOM text are captured.
function storyboard(studio,shots,title){
  const page=document.createElement('canvas'),frame=document.createElement('canvas');
  page.width=2560;page.height=1960;
  const c=page.getContext('2d');
  need(c,'无法建立分镜画布');
  c.fillStyle='#eef3f5';c.fillRect(0,0,page.width,page.height);
  function text(value,x,y,size,color,width){
    c.fillStyle=color;c.font='600 '+size+'px "Microsoft YaHei",sans-serif';c.fillText(value,x,y,width);
  }
  text('FIT STUDIO    /    机位分镜',64,86,42,'#165956',780);
  text(title,875,86,40,'#152f3c',1600);
  shots.forEach(({name,camera},i)=>{
    const x=64+1232*(i%2),y=142+897*Math.floor(i/2),w=1200,h=760;
    c.fillStyle='#172635';c.fillRect(x,y,w,h);
    const ratio=aspectRatio(camera.aspect,1);
    studio.draw(camera,frame,Math.round(Math.min(w,h*ratio)*Math.max(1,1/ratio)),ratio);
    c.drawImage(frame,x+(w-frame.width)/2,y+(h-frame.height)/2);
    text(number(i)+'   '+name,x,y+h+55,34,'#14394a',480);
    text(label(camera)+'     水平 '+wrap(angle(camera.yaw))+'°     俯仰 '+angle(camera.pitch)+'°',x+510,y+h+54,28,'#48636b',690);
  });
  return page;
}

export function createDirector(app){
  const dialog=$('directorDialog'),image=$('directorImage'),stage=$('directorStage'),gate=$('directorGate');
  const apply=$('directorApply'),batch=$('directorBatch'),sheet=$('directorSheet');
  const fixButton=$('directorAngleFix');
  const ids=['Aspect','Lens','Position','Yaw','Pitch','Fill'];
  const choices=$('directorChoices'),aspect=$('directorAspect'),lens=$('directorLens');
  const formatsList=Object.fromEntries(Object.entries(formats).filter(([key])=>key!=='auto'));
  fillList('directorAspect',formatsList,'4:3');
  fillList('directorLens',Object.fromEntries([0,24,35,50,85,135].map(f=>[f,lensLabel(f)])),'50');
  let ticket,baseline,studio,plans=[],selected=0,original=false,ready=false,busy=false,raf=0;
  let layers=[],subject='',corners=[],stat=null;
  const isOpen=()=>!!ticket;
  const current=()=>ticket?.current(app.doc)&&baseline===JSON.stringify(app.compose.viewport());
  function status(message,error=false){
    $('directorStatus').textContent=message;
    $('directorStatus').classList.toggle('warn',error);
  }
  function disable(){
    ready=false;
    apply.disabled=batch.disabled=sheet.disabled=true;
  }
  function sync(){
    if(!ticket)return false;
    if(current())return true;
    disable();
    $('directorOcclusion').hidden=true;fixButton.hidden=true;
    status('项目或当前相机已变化，请关闭后重新生成。',true);
    return false;
  }
  function capacity(){
    const left=12-app.doc.shots.length;
    apply.disabled=original||!ready||left<1;
    batch.disabled=original||!ready||left<plans.length;
    sheet.disabled=!ready||busy||original;
    if(original)status('仅对照当前画面。切回建议机位后可以保存。');
    else if(!left)status('已有 12 个机位，可导出分镜或先删除旧机位。',true);
    else status('剩余 '+left+' 个机位。'+(left<plans.length?'空间不足以保存整组。':'采纳后可一步撤销。'));
  }
  function close(){
    const wasOpen=!!ticket;
    ticket?.cancel();ticket=null;
    raf++;disable();busy=false;
    studio?.release();studio=null;
    plans=[];choices.replaceChildren();
    layers=[];subject='';corners=[];stat=null;
    $('directorReason').textContent=$('directorBadge').textContent=$('directorCaution').textContent='';
    $('directorOcclusion').hidden=true;fixButton.hidden=true;
    $('directorOcclusionRows').replaceChildren();$('directorOcclusionNote').textContent='';
    image.width=image.height=1;
    if(wasOpen){if(dialog.close)dialog.close();else dialog.open=false}
  }
  function resize(){
    if(!ticket)return;
    const ratio=image.width/image.height;
    const width=Math.min(stage.clientWidth,stage.clientHeight*ratio);
    gate.style.width=width+'px';gate.style.height=width/ratio+'px';
  }
  window.addEventListener('resize',resize);
  function failure(e){
    disable();
    image.hidden=true;
    status(e.message||'无法生成预览，请重试。',true);
  }

  // Offscreen occlusion measurement at a small gate. The full scene pass,
  // the isolated subject pass and a wider isolated gate share the same eye
  // and target, so hidden pixels and cropped pixels can be told apart.
  function measure(camera){
    const pass=occlusionPass(subject),ratio=aspectRatio(camera.aspect,1),filter=subjectFilter(subject);
    studio.draw(camera,stat,STAT_PX,ratio,pass);
    const w0=Math.max(1,stat.width),visible=pixels(stat);
    const k=wideScale(corners,camera,ratio);
    studio.draw(camera,stat,STAT_PX,ratio,{...pass,filter});
    const isolated=pixels(stat);
    studio.draw(wideCamera(camera,k),stat,Math.round(STAT_PX*Math.min(k,2.2)),ratio,{...pass,filter});
    const w1=Math.max(1,stat.width),wide=pixels(stat);
    if(!visible?.length||!isolated?.length||!wide?.length)return null;
    return readOcclusion(visible,isolated,wide,(k*w0/w1)**2);
  }
  function evaluate(item){
    try{
      const parts=measure(item.shot.camera);
      if(!parts)return null;
      const flags={mask:parts.mask.total>=24,held:parts.held.total>=24};
      return {parts,flags,summary:occlusionSummary(item.plan.id,parts,flags)};
    }catch(e){return null}
  }
  function flagText(summary){
    if(!summary)return '';
    const issue=summary.issues[0];
    if(issue)return occlusionParts[issue.part]+(issue.kind==='out'?'出框 ':'被挡 ')+percent(issue.ratio);
    return '遮挡 '+percent(summary.hidden)+' · 出框 '+percent(summary.out);
  }
  function refresh(item){
    item.check=evaluate(item);
    item.fix=undefined;item.stale=false;
    const summary=item.check?.summary;
    item.flag.textContent=flagText(summary);
    item.flag.className='directorFlag'+(summary?.level==='warn'?' warn':summary?.level==='note'?' note':'');
  }
  // Only the selected candidate is tried at nearby angles, and only after
  // the controls settle; dragging a slider re-measures once per frame.
  function settle(item){
    if(!item)return;
    const summary=item.check?.summary;
    if(!summary||!summary.issues.length){item.fix=null;return}
    if(!sync()||!studio)return;
    try{
      item.fix=suggestAngle(item.plan,item.options,camera=>measure(camera),item.check.flags);
    }catch(e){item.fix=null}
  }
  function settleSelected(){
    if(!sync()||original)return;
    const item=plans[selected];
    if(!item)return;
    item.settled=true;
    if(item.stale)return;
    item.fix=undefined;settle(item);showCheck();
  }
  function showCheck(){
    const box=$('directorOcclusion'),list=$('directorOcclusionRows'),note=$('directorOcclusionNote');
    const item=plans[selected],check=item?.check,summary=check?.summary;
    if(!summary||original||!ticket){box.hidden=true;fixButton.hidden=true;return}
    box.hidden=false;
    list.replaceChildren();
    for(const key of ['mask','head','person','held']){
      const row=check.parts[key];
      if(!row||row.total<24)continue;
      const li=document.createElement('li'),name=document.createElement('b');
      name.textContent=occlusionParts[key];
      li.append(name,'可见 '+percent(row.visibleRatio)+' · 被挡 '+percent(row.hiddenRatio)+' · 出框 '+percent(row.outRatio));
      if(summary.issues.some(i=>i.part===key))li.className='warn';
      list.append(li);
    }
    const issue=summary.issues[0];
    let text;
    if(issue){
      text=describeIssue(issue,check.parts[issue.part])+'。';
      if(item.fix){
        const after=occlusionSummary(item.plan.id,item.fix.parts,check.flags);
        text+='建议'+axisText(item.fix)+'，预计被挡 '+percent(after.hidden)+'、出框 '+percent(after.out)+'。';
      }else if(item.fix===null){
        text+='附近角度未能改善，可换一个候选机位。';
      }else{
        text+='松开滑块后可给出角度建议。';
      }
    }else{
      text='主体在画面内，未见明显遮挡。';
      if(check.parts.person.outRatio>.15){
        if(item.plan.id==='detail')text+='特写取景会裁掉身体，人物出框属正常。';
        else if(item.plan.id==='action')text+='动作取景以手持物件和双手为中心，面罩和身体出框属正常。';
        else if(item.plan.id==='pack')text+='背负取景以背包为中心，其余部位出框属正常。';
      }
    }
    note.textContent=text;
    if(item.fix&&!original){
      fixButton.hidden=false;fixButton.disabled=false;
      fixButton.textContent='采用建议角度：'+axisText(item.fix);
      fixButton.onclick=()=>applyFix(item,item.fix);
    }else{fixButton.hidden=true;fixButton.onclick=null;}
  }
  function applyFix(item,fix){
    if(!sync()||original||!fix||item!==plans[selected])return;
    disable();
    try{
      item.options={...item.options,[fix.key]:(item.options[fix.key]||0)+fix.delta};
      item.shot=composePlan(item.plan,item.options);
      item.redraw=true;
      thumbnail(item);
      refresh(item);
      select(selected);
    }catch(e){failure(e)}
  }
  function draw(){
    if(!sync()||!studio)return;
    disable();
    try{
      const item=plans[selected],shot=item.shot;
      const view=original?app.renderer.viewState:shot.camera;
      const cv=app.renderer.cv;
      const ratio=aspectRatio(view.aspect,cv.clientWidth/Math.max(1,cv.clientHeight));
      studio.draw(view,image,1100,ratio);
      image.hidden=false;resize();
      $('directorBadge').textContent=original?'当前机位 · '+lensLabel(view.focal):number(selected)+'   '+shot.name;
      $('directorReason').textContent=original?'当前画面保持原有画幅、镜头与对焦设置。':shot.reason;
      $('directorCaution').textContent=original?'':shot.warning;
      for(const [id,active] of [['directorOriginal',original],['directorProposed',!original]]){
        $(id).classList.toggle('active',active);$(id).setAttribute('aria-pressed',String(active));
      }
      for(const row of plans){
        const active=!original&&row===item;
        row.button.classList.toggle('active',active);
        row.button.setAttribute('aria-pressed',String(active));
      }
      for(const id of ids)$('director'+id).disabled=original;
      $('directorReset').disabled=original;
      ready=true;capacity();
      showCheck();
    }catch(e){failure(e)}
  }
  function thumbnail(item){
    const camera=item.shot.camera;
    item.meta.textContent=label(camera);
    studio.draw(camera,item.thumb,260,aspectRatio(camera.aspect,1));
    item.redraw=false;
  }
  function readings(){
    for(const id of ['Yaw','Pitch','Fill'])$('director'+id+'Text').textContent=$('director'+id).value+(id==='Fill'?'%':'°');
  }
  function select(index,compare=false){
    if(!sync()||!plans[index])return;
    try{if(plans[selected]?.redraw)thumbnail(plans[selected])}catch(e){failure(e);return}
    raf++;selected=index;original=compare;
    const {shot,fill}=plans[index],c=shot.camera;
    aspect.value=c.aspect;lens.value=String(c.focal);
    $('directorPosition').value=plans[index].options.placement||'center';
    $('directorYaw').value=wrap(angle(c.yaw));$('directorPitch').value=angle(c.pitch);
    $('directorFill').value=fill;
    readings();
    if(!compare){
      if(plans[index].stale)refresh(plans[index]);
      settle(plans[index]);
    }
    draw();
  }
  function revise(key,settled=false){
    if(!sync()||original)return;
    disable();
    const item=plans[selected],p=item.plan;
    try{
      if(key==='reset'){
        item.options={};item.fill=p.id==='detail'?74:86;
      }else{
        const o=item.options;
        if(key==='Aspect')o.aspect=aspect.value;
        if(key==='Lens')o.focal=Number(lens.value);
        if(key==='Position')o.placement=$('directorPosition').value;
        if(key==='Yaw')o.turn=Number($('directorYaw').value)-p.yaw/deg;
        if(key==='Pitch')o.tilt=Number($('directorPitch').value)-p.pitch/deg;
        if(key==='Fill'){item.fill=Number($('directorFill').value);o.fill=item.fill/100}
      }
      item.shot=composePlan(p,item.options);
      item.redraw=true;item.fix=undefined;item.stale=true;item.settled=settled;
      if(key==='reset'){thumbnail(item);select(selected);return}
      readings();
      const task=++raf;
      // Move the selected view only. Rendering all four on each slider
      // event would also rebuild four sets of shadows on a four-actor scene.
      requestAnimationFrame(()=>{
        if(task!==raf||!sync())return;
        try{thumbnail(item);refresh(item);if(item.settled)settle(item);draw()}catch(e){failure(e)}
      });
    }catch(e){failure(e)}
  }
  function open(){
    if(ticket)return;
    app.camera.flush();
    ticket=startProposal(app.doc,'camera-'+Date.now().toString(36));
    baseline=JSON.stringify(app.compose.viewport());
    disable();image.hidden=true;
    $('directorSubject').textContent=activeActor(app.doc).name+' · '+(app.tab==='scene'?app.doc.actors.length+' 人场景':'单人取景');
    $('directorLines').hidden=!$('directorThirds').checked;
    $('directorOcclusion').hidden=true;fixButton.hidden=true;
    status('正在计算机位…');
    if(dialog.showModal)dialog.showModal();else dialog.open=true;
    try{
      const candidates=shotPlans(app.stageLayers,app.doc.active,app.tools.showPart);
      studio=app.compose.prints.shotStudio();
      layers=app.stageLayers;subject=app.doc.active;stat=document.createElement('canvas');
      corners=subjectCorners(layers,subject);
      const next=candidates.map((plan,i)=>{
        const button=document.createElement('button'),thumb=document.createElement('canvas');
        const copy=document.createElement('span'),meta=document.createElement('small'),flag=document.createElement('small');
        const item={plan,shot:composePlan(plan),options:{},fill:plan.id==='detail'?74:86,settled:true,button,thumb,meta,flag};
        thumbnail(item);
        flag.className='directorFlag';
        copy.append(number(i)+'　'+plan.name,meta,flag);
        button.append(thumb,copy);button.onclick=()=>select(i);
        return item;
      });
      plans=next;
      for(const item of plans)refresh(item);
      choices.replaceChildren(...plans.map(p=>p.button));
      select(0);
    }catch(e){failure(e)}
  }
  function accept(all){
    if(!ready||original||!sync()||(all?batch:apply).disabled)return;
    const shots=(all?plans:[plans[selected]]).map(p=>p.shot);
    try{
      app.compose.adoptShots(shots,all?selected:0);
      close();
      app.tools.note('已保存 '+shots.length+' 个新机位，可一步撤销');
    }catch(e){failure(e)}
  }
  async function exportSheet(){
    if(!ready||original||busy||!sync())return;
    const active=ticket;
    busy=true;sheet.disabled=true;
    try{
      const page=storyboard(studio,plans.map(p=>p.shot),app.doc.title);
      const blob=await new Promise(ok=>page.toBlob(ok,'image/png'));
      if(ticket!==active||!sync())return;
      need(blob,'无法生成 PNG');
      saveBlob(blob,cleanFilename([app.doc.title,'机位分镜'])+'.png','image/png');
      status('已导出四格分镜，项目机位保持不变。');
    }catch(e){if(ticket===active)status(e.message,true)}
    finally{if(ticket===active){busy=false;sheet.disabled=!ready||original}}
  }
  for(const key of ids){
    const control=$('director'+key),selecting=control.tagName.toLowerCase()==='select';
    control[selecting?'onchange':'oninput']=()=>revise(key,selecting);
    if(!selecting)control.onchange=settleSelected;
  }
  $('directorThirds').onchange=()=>$('directorLines').hidden=!$('directorThirds').checked;
  on('directorOriginal',()=>select(selected,true));on('directorProposed',()=>select(selected));
  on('directorReset',()=>revise('reset'));
  on('directorOpen',open);on('directorClose',close);
  on('directorApply',()=>accept(false));on('directorBatch',()=>accept(true));
  on('directorSheet',exportSheet);
  dialog.oncancel=e=>{e.preventDefault();close()};
  return {isOpen,open,close,sync};
}
