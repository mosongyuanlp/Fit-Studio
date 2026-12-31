import { $, fillList, on, saveBlob } from './dom.js';
import { shotPlans, composePlan } from '../ai/shot-plans.js';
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
  const ids=['Aspect','Lens','Position','Yaw','Pitch','Fill'];
  const choices=$('directorChoices'),aspect=$('directorAspect'),lens=$('directorLens');
  const formatsList=Object.fromEntries(Object.entries(formats).filter(([key])=>key!=='auto'));
  fillList('directorAspect',formatsList,'4:3');
  fillList('directorLens',Object.fromEntries([0,24,35,50,85,135].map(f=>[f,lensLabel(f)])),'50');
  let ticket,baseline,studio,plans=[],selected=0,original=false,ready=false,busy=false,raf=0;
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
    $('directorReason').textContent=$('directorBadge').textContent=$('directorCaution').textContent='';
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
    readings();draw();
  }
  function revise(key){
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
      item.redraw=true;
      if(key==='reset'){thumbnail(item);select(selected);return}
      readings();
      const task=++raf;
      // Move the selected view only. Rendering all four on each slider
      // event would also rebuild four sets of shadows on a four-actor scene.
      requestAnimationFrame(()=>{
        if(task!==raf||!sync())return;
        try{thumbnail(item);draw()}catch(e){failure(e)}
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
    status('正在计算机位…');
    if(dialog.showModal)dialog.showModal();else dialog.open=true;
    try{
      const candidates=shotPlans(app.stageLayers,app.doc.active,app.tools.showPart);
      studio=app.compose.prints.shotStudio();
      const next=candidates.map((plan,i)=>{
        const button=document.createElement('button'),thumb=document.createElement('canvas');
        const copy=document.createElement('span'),meta=document.createElement('small');
        const item={plan,shot:composePlan(plan),options:{},fill:plan.id==='detail'?74:86,button,thumb,meta};
        thumbnail(item);
        copy.append(number(i)+'　'+plan.name,meta);
        button.append(thumb,copy);button.onclick=()=>select(i);
        return item;
      });
      plans=next;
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
    const control=$('director'+key);
    control[control.tagName.toLowerCase()==='select'?'onchange':'oninput']=()=>revise(key);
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
