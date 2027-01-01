import { $, on, saveBlob } from './dom.js';
import { applyLightPlan, balanceSurface, lightGroups, lightPlans, meterLight, subjectPass } from '../ai/light-plans.js';
import { startProposal } from '../ai/proposals.js';
import { aspectRatio, readLighting } from '../project/world.js';
import { placement } from '../project/session.js';
import { deg } from '../core/math.js';
import { cleanFilename } from '../render/framing.js';
import { need } from '../io/mesh-reader.js';

const percent=v=>v==null?'—':(100*v).toFixed(1)+'%';
const pixels=c=>c.getContext('2d').getImageData(0,0,c.width,c.height)?.data;
const canvas=()=>document.createElement('canvas');
const fields=[['mean','平均亮度'],['dark','暗部占比'],['hot','高亮占比'],['glints','镜片高亮']];
const stats=(a,b)=>fields.filter(([k])=>k!=='glints'||a.glints!=null).map(([k,title])=>[title,percent(a[k]),percent(b[k])]);

// The diagram uses the same horizontal coordinates as the light controls.
// The camera (or the world's +Z axis) sits at the bottom of the diagram.
function plotLights(next){
  const c=$('lightMap').getContext('2d'),box=$('lightVectors');
  c.clearRect(0,0,286,286);box.replaceChildren();
  function circle(x,y,r,color){
    c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fillStyle=color;c.fill();
  }
  function line(x,y,color){
    c.strokeStyle=color;c.lineWidth=2;c.beginPath();c.moveTo(143,133);c.lineTo(x,y);c.stroke();
  }
  c.textAlign='center';c.textBaseline='middle';c.font='600 19px "Microsoft YaHei",sans-serif';
  circle(143,133,107,'#46616f');circle(143,133,105,'#20394a');
  for(const [id,h,v] of [['key','yaw','pitch'],['fill','fillYaw','fillPitch'],['rim','rimYaw','rimPitch']]){
    const a=next[h]*deg,color=next[id+'Color'],name=lightGroups[id][0];
    const x=143+103*Math.sin(a),y=133+103*Math.cos(a);
    if(next[id]>0){
      line(x,y,color);circle(x,y,17+3*next[id],color);
      c.fillStyle='#12212d';c.fillText(name[0],x,y);
    }
    const row=document.createElement('div'),swatch=document.createElement('i');
    swatch.style.backgroundColor=color;
    row.append(swatch,name+'　'+Math.round(next[h])+'° / '+Math.round(next[v])+'°');
    box.append(row);
  }
  circle(143,133,11,'#e9f7fa');
  c.fillStyle='#e9f7fa';c.fillText(next.space==='world'?'世界 +Z':'镜头',143,271);
  const tip=document.createElement('small');
  tip.textContent='俯视图 · 水平角 / 俯仰角';
  box.append(tip);
}

function comparisonSheet(before,after,title,label,original,candidate){
  const sheet=canvas();
  const w=before.width,h=before.height;
  sheet.width=2*w+112;sheet.height=h+212;
  const c=sheet.getContext('2d');
  c.fillStyle='#142432';c.fillRect(0,0,sheet.width,sheet.height);
  function text(s,x,y,size,color,limit){
    c.font='600 '+size+'px "Microsoft YaHei", sans-serif';c.fillStyle=color;
    c.fillText(s,x,y,limit);
  }
  text('FIT STUDIO   /   布光对照',40,51,26,'#70dfc7',w);
  text(title,72+w,51,25,'#eaf4f5',w);
  for(const [i,frame] of [before,after].entries()){
    const x=40+i*(w+32);
    c.drawImage(frame,x,82);
    text(i?label:'当前光照',x,h+128,25,'#fff',w);
    if(original?.count && candidate?.count){
      const line=stats(original,candidate).map(row=>row[0]+' '+row[1+i]).join('    ');
      text(line,x,h+171,20,'#b6c9d5',w);
    }
  }
  return sheet;
}

export function createLightAdvisor(app){
  const dialog=$('lightLab'),before=$('lightBefore'),after=$('lightAfter'),gate=$('lightGate');
  const apply=$('lightLabApply'),save=$('lightExport'),wipe=$('lightWipe'),amount=$('lightAmount');
  const mirror=$('lightMirror'),preserve=$('lightPreserve'),parts=new Map();
  let ticket,studio,layer,rotation,viewport,view,ratio,mask,baseMeter,afterMeter,base;
  let plans=[],selected,approved,request=0,exporting=false;
  const isOpen=()=>!!ticket;
  const current=()=>ticket?.current(app.doc)&&viewport===JSON.stringify(app.compose.viewport());
  const chosen=()=>[...parts].filter(([,row])=>row.check.checked).map(([key])=>key);
  const settings=()=>JSON.stringify([selected,chosen(),amount.value,mirror.checked,preserve.checked]);
  function status(text,error=false){
    $('lightLabStatus').textContent=text;
    $('lightLabStatus').classList.toggle('warn',error);
  }
  function invalidate(){
    ++request;approved=null;
    save.disabled=apply.disabled=true;
  }
  function sync(){
    if(!ticket)return false;
    if(current())return true;
    invalidate();status('项目、人物或机位已变化，请关闭后重新试光。',true);
    return false;
  }
  function disableOnError(e){
    invalidate();after.hidden=true;
    status(e.message||'无法生成光照对照。',true);
  }
  function resize(){
    if(!ticket)return;
    const stage=$('lightStage');
    const width=Math.min(stage.clientWidth,stage.clientHeight*ratio);
    gate.style.width=width+'px';gate.style.height=width/ratio+'px';
  }
  window.addEventListener('resize',resize);
  function reveal(value){
    const n=Number(value);
    wipe.value=n;
    after.style.clipPath='inset(0 0 0 '+n+'%)';
    $('lightSplit').style.left=n+'%';
    $('lightOldTag').hidden=n===0;$('lightNewTag').hidden=n===100;
    $('lightSplit').hidden=n===0||n===100;
    for(const [id,active] of [['lightOriginal',n===100],['lightCompare',n>0&&n<100],['lightProposed',n===0]]){
      $(id).classList.toggle('active',active);$(id).setAttribute('aria-pressed',String(active));
    }
    apply.disabled=!approved||n===100;
  }
  function showMeter(){
    const box=$('lightMeter');box.replaceChildren();
    if(!baseMeter?.count||!afterMeter?.count){
      $('lightSample').textContent='未取得可见主体样本';
      return;
    }
    $('lightSample').textContent='人物与装备 · 原光 → 建议';
    for(const [label,a,b] of stats(baseMeter,afterMeter)){
      const card=document.createElement('div'),name=document.createElement('small'),result=document.createElement('strong');
      name.textContent=label;result.textContent=b;
      card.append(name,a+' → ',result);box.append(card);
    }
  }
  function groupRows(){
    parts.clear();$('lightParts').replaceChildren();
    for(const [key,[title]] of Object.entries(lightGroups)){
      const row=document.createElement('label'),check=document.createElement('input');
      check.type='checkbox';check.checked=true;check.onchange=preview;
      const color=document.createElement('span'),value=document.createElement('b');
      row.append(check,title,color,value);$('lightParts').append(row);
      parts.set(key,{check,color,value});
    }
  }
  function updateReadings(next){
    for(const [key,{value,color}] of parts){
      value.textContent=base[key].toFixed(2)+' → '+next[key].toFixed(2);
      color.style.backgroundColor=next[key+'Color']||'#ffffff';
      color.title=next[key+'Color']||'环境亮度';
    }
    if($('lightAngles').open)plotLights(next);
  }
  function drawCandidate(){
    if(!sync()||!studio||!plans.length)return;
    try{
      const plan=plans[selected];
      const next=applyLightPlan(base,plan.lighting,chosen(),Number(amount.value)/100,preserve.checked);
      const changed=Object.keys(lightGroups).filter(g=>lightGroups[g].slice(1).some(k=>base[k]!==next[k]));
      studio.relight(next);
      studio.draw(view,after,1100,ratio);
      afterMeter=meterLight(pixels(after),mask);
      after.hidden=false;
      updateReadings(next);showMeter();
      $('lightRationale').textContent=plan.reason;
      $('lightNewTag').textContent=plan.name;
      for(const p of plans){
        p.button.classList.toggle('active',p===plan);
        p.button.setAttribute('aria-pressed',String(p===plan));
      }
      if(changed.length){
        approved={next,key:settings(),name:plan.name};
        apply.textContent='采纳 '+changed.length+' 组';
        status('仅更新所选灯组，可一步撤销。');
      }else{
        approved=null;apply.textContent='采纳布光';
        status('与原光一致，请勾选灯组或提高方案强度。');
      }
      save.disabled=!approved||exporting;
      reveal(Number(wipe.value)===100?45:wipe.value);
    }catch(e){disableOnError(e)}
  }
  function preview(){
    invalidate();drawCandidate();
  }
  function offer(first=false){
    invalidate();
    if(!sync()||!studio)return;
    try{
      const trial=canvas();
      const sample=lighting=>{
        studio.relight(lighting);
        studio.draw(view,trial,1100,ratio);
        return meterLight(pixels(trial),mask);
      };
      const choices=lightPlans(layer,view,base,baseMeter,rotation,mirror.checked)
        .map(plan=>balanceSurface(plan,baseMeter,sample));
      for(const [i,plan] of choices.entries()){
        const button=document.createElement('button'),thumb=canvas(),title=document.createElement('span');
        title.textContent=plan.name;
        if(plan.preferred){
          const badge=document.createElement('small');badge.textContent='推荐';title.append(badge);
        }
        studio.relight(plan.lighting);studio.draw(view,thumb,320,ratio);
        button.append(thumb,title);plan.button=button;
        button.onclick=()=>{selected=i;preview()};
      }
      plans=choices;
      if(first)selected=plans.findIndex(p=>p.preferred);
      $('lightOptions').replaceChildren(...plans.map(p=>p.button));
      preview();
    }catch(e){
      plans=[];$('lightOptions').replaceChildren();disableOnError(e);
    }
  }
  function close(){
    invalidate();ticket?.cancel();ticket=null;
    studio?.release();studio=layer=mask=baseMeter=afterMeter=rotation=null;
    plans=[];parts.clear();exporting=false;
    for(const id of ['lightOptions','lightParts','lightMeter'])$(id).replaceChildren();
    for(const c of [before,after])c.width=c.height=1;
    if(dialog.close)dialog.close();else dialog.open=false;
  }
  function open(){
    if(ticket)return;
    app.camera.flush();
    ticket=startProposal(app.doc,'light-'+Date.now().toString(36));
    viewport=JSON.stringify(app.compose.viewport());
    view=structuredClone(app.renderer.viewState);
    const cv=app.renderer.cv;
    ratio=aspectRatio(view.aspect,cv.clientWidth/Math.max(1,cv.clientHeight));
    base=readLighting(app.doc.world.lighting);
    layer=app.layers.find(l=>l.actor.id===app.doc.active);
    rotation=app.tab==='scene'?null:placement(layer.actor,layer.origin).r;
    $('lightLabSubject').textContent=layer.actor.name+' · '+(base.space==='world'?'锁定世界':'跟随镜头')+' · '+(app.compose.current()?.name||'自由机位');
    $('lightRationale').textContent=$('lightSample').textContent='';
    $('lightAngles').open=false;
    amount.value=100;$('lightPercent').textContent='100%';
    preserve.checked=mirror.checked=false;
    invalidate();reveal(45);groupRows();status('正在分析画面…');
    if(dialog.showModal)dialog.showModal();else dialog.open=true;
    try{
      resize();
      studio=app.compose.prints.shotStudio();
      const raw=canvas();
      studio.draw(view,raw,1100,ratio,subjectPass(app.doc.active));
      mask=pixels(raw);
      studio.draw(view,before,1100,ratio);
      baseMeter=meterLight(pixels(before),mask);
      offer(true);
    }catch(e){disableOnError(e)}
  }
  function valid(){
    if(!approved||!sync())return false;
    if(approved.key===settings())return true;
    invalidate();status('选项有变化，请重新预览。',true);return false;
  }
  function accept(){
    if(apply.disabled||!valid())return;
    const next=readLighting(approved.next);
    app.history.record();
    app.doc.world.lighting=next;
    close();app.camera.rebuild();
    app.tools.note('已更新全场灯光，可一步撤销');
  }
  async function exportPair(){
    if(!valid()||exporting)return;
    const job=ticket,choice=approved;
    save.disabled=true;exporting=true;
    try{
      const page=comparisonSheet(before,after,app.doc.title,choice.name,baseMeter,afterMeter);
      const blob=await new Promise(ok=>page.toBlob(ok,'image/png'));
      if(ticket!==job||choice!==approved||!valid())return;
      need(blob,'无法生成布光对照图');
      saveBlob(blob,cleanFilename([app.doc.title,'布光对照',choice.name])+'.png','image/png');
      status('已导出原光与所选布光对照，项目保持不变。');
    }catch(e){if(job===ticket)status(e.message,true)}
    finally{if(job===ticket){exporting=false;save.disabled=!approved}}
  }
  amount.oninput=()=>{
    invalidate();$('lightPercent').textContent=amount.value+'%';
    const id=request;
    requestAnimationFrame(()=>{if(id===request)drawCandidate()});
  };
  wipe.oninput=()=>reveal(wipe.value);
  $('lightAngles').ontoggle=()=>{
    if(ticket&&$('lightAngles').open)plotLights(approved?.next||base);
  };
  preserve.onchange=preview;mirror.onchange=()=>offer();
  on('lightOriginal',()=>reveal(100));on('lightCompare',()=>reveal(50));on('lightProposed',()=>reveal(0));
  on('lightingAdvice',open);on('lightLabCancel',close);on('lightLabApply',accept);on('lightExport',exportPair);
  dialog.oncancel=e=>{e.preventDefault();close()};
  return {isOpen,open,close,sync};
}
