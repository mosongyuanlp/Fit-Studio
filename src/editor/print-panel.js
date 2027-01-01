import { $, on, fillList, saveBlob } from './dom.js';
import { gearHints } from './gear-check.js';
import { createPrints, cleanShot, triptychPlan, cardPlan } from '../render/prints.js';
import { cameraDistances } from '../render/passes.js';
import { imageSize, directions, standardViews, cleanFilename } from '../render/framing.js';
import { aspectRatio } from '../project/world.js';
import { activeActor } from '../project/document.js';
import { inventory } from '../equipment/inventory.js';
import { storeZip } from '../io/zip.js';
import { occlusionPass, subjectFilter, subjectCorners, subjectEnvelope, wideScale, wideCamera, readOcclusion, exportIssues, describeIssue, occlusionParts } from '../ai/occlusion.js';

// Camera modes share the live view; sheets use the same isolated cameras as export.
const CAMERA_HINTS=['shot','depth','idmap','passes'];
const SHEET_HINTS=['triptych','card'];
const GEAR_HINTS=['item','itemViews','atlas'];
const HINT_MODES=[...CAMERA_HINTS,...SHEET_HINTS,...GEAR_HINTS];
const SHEET_INCLUDE=p=>!p.n.measure;
const STAT_PX=360;
const percent=v=>Math.round(v*100)+'%';
const pixels=c=>c.getContext('2d').getImageData(0,0,c.width,c.height)?.data;

export function createPrintPanel(app){
  const printer=createPrints(app);
  const mode=()=>$('printMode').value;
  const isShotLike=m=>CAMERA_HINTS.includes(m);
  $('printMode').value='shot';$('printRange').value='live';
  $('px').value=2200;$('paging').value='combined';
  standardViews.forEach((key,i)=>fillList('view'+(i+1),directions,key));
  const group=()=>app.tab==='scene';
  const range=()=>isShotLike(mode())?($('printRange').value==='live'?(group()?'scene':'actor'):$('printRange').value)
    :['atlas','list'].includes(mode())&&$('printRange').value==='scene'?'scene':'actor';
  function options(){
    const cv=app.renderer.cv;
    return {mode:mode(),px:Math.round(Number($('px').value)),range:range(),alpha:$('clearBg').checked,
      ratio:aspectRatio(app.renderer.viewState.aspect,cv.clientWidth/Math.max(1,cv.clientHeight)),
      title:$('caption').value,subtitle:$('subtitle').value,watermark:$('stamp').value,
      floor:$('useFloor').checked,grid:$('useGrid').checked,
      shotName:app.compose?.current()?.name||'自由视角',
      autoDepth:$('depthAuto').checked,nearMm:Number($('depthNear').value),farMm:Number($('depthFar').value),
      views:[1,2,3].map(i=>$('view'+i).value),labels:$('printLabels').checked,baseline:$('baseline').checked,
      base:$('costume').value==='base',split:$('paging').value==='split',memo:$('memo').value,item:$('printItem').value};
  }
  function distances(){
    const view=app.renderer.viewState;
    if(view.focal)return cameraDistances(view);
    const o=options();
    if(!isShotLike(o.mode))o.range=group()?'scene':'actor';
    return cameraDistances(view,printer.measureDepth(o));
  }
  function dimensions(){
    const o=options();
    const ratio={shot:o.ratio,depth:o.ratio,idmap:o.ratio,passes:o.ratio,card:1/.76,triptych:.62*(o.split?1:3),item:1,itemViews:o.split?1:3}[o.mode];
    try{
      $('paperSize').textContent=o.mode==='list'?'JSON':o.mode==='atlas'?'每页最多 8 件':imageSize(o.px,ratio).join(' × ')+(o.mode==='passes'?' ×4 + JSON':o.split&&['triptych','itemViews'].includes(o.mode)?'  ×3':'');
    }catch{$('paperSize').textContent='640 – 4096 px'}
    if(o.mode==='depth'||o.mode==='passes'){
      const d=o.autoDepth?printer.measureDepth(o):o;
      const hint=o.mode==='depth'?'近白远黑（前景 1–255，背景 0），无文字叠加。':'一次打包彩图、线性深度、分区 ID、轮廓遮罩与 camera.json（含对焦参数、色表与深度公式）。';
      $('printHint').textContent=hint+'裁剪范围：'+d.nearMm+' – '+d.farMm+' mm。';
    }
  }
  function sync(){
    const m=mode(),shotLike=isShotLike(m),multi=m==='triptych'||m==='itemViews',item=m==='itemViews'||m==='item';
    const val=$('printRange').value;
    const choices=shotLike?{live:'跟随当前画面',actor:'仅选中人物',scene:'整场'}:{actor:'选中人物',scene:'整场'};
    const selected=shotLike && !group() && val==='scene'?'live':val;
    fillList('printRange',choices,Object.hasOwn(choices,selected)?selected:(shotLike?'live':'actor'));
    $('outputRange').hidden=!shotLike && !['atlas','list'].includes(m);
    $('gearPicker').hidden=!item;
    $('printFormat').hidden=$('shotOptions').hidden=!shotLike;
    $('gridChoice').hidden=m==='depth'||m==='idmap';
    $('shotLabels').hidden=m!=='shot'&&m!=='passes';
    $('depthOptions').hidden=m!=='depth'&&m!=='passes';
    $('depthFields').hidden=$('depthAuto').checked;
    $('printSizes').hidden=m==='list';
    $('outfitChoice').hidden=m!=='triptych';
    $('multiOptions').hidden=!multi;
    $('cardMemo').hidden=m!=='card';
    $('alphaChoice').hidden=['list','card','atlas'].includes(m);
    if(m!=='depth'&&m!=='passes')$('printHint').textContent={
      shot:'画幅同步预览。导出自动隐藏测量环、三分线和控制点。透明抠图时可取消地面。',
      idmap:'人物、发型、各装备槽、挂件与物件各自独立纯色，无抗锯齿混色。',
      triptych:'三张图共用正交比例尺。分开输出会打包为一个 ZIP。',
      card:'选中人物的尺寸、基础体型与当前穿戴。两排共用身高标尺。',
      atlas:'每件装备包含透视与三视图。图鉴和带角色明细的 JSON 一起打包。重复装备按首次穿戴出图。',
      list:'列出使用中的装备、来源、挂点和各角色参数。整场清单按装备编号去重。',
      item:'只输出这件装备的透视图。按当前人物姿势保留装备形态。',
      itemViews:'按当前穿戴形态生成独立的同比例正交三视图。'
    }[m];
    if(item){
      const rows=inventory(app.doc);
      const selected=rows.some(r=>r.id===$('printItem').value)?$('printItem').value:rows[0]?.id;
      fillList('printItem',Object.fromEntries(rows.map(r=>[r.id,r.category+' · '+r.name])),selected);
    }
    $('makePNG').textContent=m==='list'?'导出 JSON ↓':m==='passes'||m==='atlas'||multi&&$('paging').value==='split'?'导出 ZIP ↓':'导出 PNG ↓';
    dimensions();
    scheduleOcclusion();
  }
  $('printMode').onchange=()=>{
    $('printRange').value=isShotLike(mode())?'live':'actor';
    $('printStatus').textContent='';
    sync();
  };
  $('printRange').onchange=()=>{
    if(isShotLike(mode()) && $('printRange').value==='scene' && !group())app.layout.switchTab('scene');
    sync();
  };
  $('depthAuto').onchange=sync;
  $('useFloor').onchange=()=>{dimensions();scheduleOcclusion()};
  $('depthNear').oninput=$('depthFar').oninput=dimensions;
  $('paging').onchange=sync;$('px').oninput=()=>{dimensions();scheduleOcclusion()};
  for(const id of ['view1','view2','view3','costume','printLabels','printItem'])$(id).onchange=()=>scheduleOcclusion();
  function encode(canvas){
    return new Promise((ok,fail)=>canvas.toBlob(b=>b?ok(b):fail(Error('PNG 编码失败，请降低分辨率')),'image/png'));
  }
  function generate(cfg){
    app.camera.flush();
    return printer.generate(cfg);
  }
  async function download(){
    const button=$('makePNG');
    button.disabled=true;
    try{
      const cfg=options();
      if(cfg.mode!=='list')imageSize(cfg.px,1);
      if(['depth','passes'].includes(cfg.mode) && !cfg.autoDepth && (!Number.isFinite(cfg.nearMm)||!Number.isFinite(cfg.farMm)||cfg.nearMm<1||cfg.farMm<=cfg.nearMm))
        throw Error('远裁剪面须大于近裁剪面（单位 mm）');
      if(['triptych','itemViews'].includes(cfg.mode)&&new Set(cfg.views).size<3)throw Error('请选择三个不同方向');
      const stem=cleanFilename([app.doc.title,cfg.range==='scene'?'整场':activeActor(app.doc).name,
        isShotLike(cfg.mode)?(app.compose.current()?.name||'自由视角'):$('printMode').options[$('printMode').selectedIndex]?.textContent.split(' · ')[0]||cfg.mode]);
      $('printStatus').textContent='正在生成…';
      const {pages,manifest,camera}=generate(cfg);
      if(cfg.mode==='list')saveBlob(JSON.stringify(manifest,null,2),stem+'.json','application/json');
      else if(pages.length===1 && !manifest && !camera){
        const suffix=pages[0].name.replace(/[\\/:*?"<>|]/g,'_').slice(0,48);
        saveBlob(await encode(pages[0].canvas),stem+'_'+suffix+'.png','image/png');
      }else if(pages.length===1 && camera && cfg.mode!=='passes'){
        const suffix=pages[0].name.replace(/[\\/:*?"<>|]/g,'_').slice(0,48);
        saveBlob(await encode(pages[0].canvas),stem+'_'+suffix+'.png','image/png');
      }else{
        const entries={};
        if(manifest)entries['equipment.json']=JSON.stringify(manifest,null,2);
        if(camera)entries['camera.json']=JSON.stringify(camera,null,2);
        for(const {name,canvas} of pages)entries[name.replace(/[\\/:*?"<>|]/g,'_')+'.png']=new Uint8Array(await (await encode(canvas)).arrayBuffer());
        saveBlob(storeZip(entries),stem+'.zip','application/zip');
      }
      $('printStatus').textContent='已生成，请查看浏览器下载。';
    }catch(e){
      $('printStatus').textContent=e.message;app.tools.note(e.message);
    }finally{button.disabled=false}
  }
  // Pre-export occlusion hint. It reuses the offscreen studio per check and
  // releases it at once so it never competes with the director or light lab.
  const hint={pending:null,raf:0,canvas:null,stage:null,job:null};
  const nextFrame=typeof requestAnimationFrame==='function'?requestAnimationFrame:(f=>f());
  function hideOcclusion(){
    $('printOcclusion').hidden=true;
    $('printOcclusion').setAttribute('aria-busy','false');
    $('printOcclusionRows').replaceChildren();
    $('printOcclusionNote').textContent='';
  }
  function releaseOcclusion(){
    hint.pending=hint.job=null;
    hint.stage=null;
    if(hint.raf&&typeof cancelAnimationFrame==='function')cancelAnimationFrame(hint.raf);
    hint.raf=0;
    hideOcclusion();
  }
  function scheduleOcclusion(viewOnly=false){
    if(!HINT_MODES.includes(mode())){releaseOcclusion();return}
    if(viewOnly&&!isShotLike(mode())&&hint.stage===app.stageLayers)return;
    if(hint.pending)return;
    if(hint.job)releaseOcclusion();
    const pending=hint.pending={};
    hint.raf=nextFrame(()=>{
      if(hint.pending!==pending)return;
      hint.raf=0;hint.pending=null;refreshOcclusion();
    });
  }
  function measureSubject(studio,canvas,view,ratio,subject,corners,isolatedSheet){
    const pass=occlusionPass(subject),filter=subjectFilter(subject);
    studio.draw(view,canvas,STAT_PX,ratio,pass);
    const w0=Math.max(1,canvas.width),visible=pixels(canvas);
    const k=wideScale(corners,view,ratio);
    let isolated=visible;
    if(!isolatedSheet){
      studio.draw(view,canvas,STAT_PX,ratio,{...pass,filter});
      isolated=pixels(canvas);
    }
    studio.draw(wideCamera(view,k),canvas,Math.round(STAT_PX*Math.min(k,2.2)),ratio,{...pass,filter});
    const w1=Math.max(1,canvas.width),wide=pixels(canvas);
    if(!visible?.length||!isolated?.length||!wide?.length)return null;
    return readOcclusion(visible,isolated,wide,(k*w0/w1)**2);
  }
  function paintOcclusion(results,whole){
    const box=$('printOcclusion'),list=$('printOcclusionRows'),note=$('printOcclusionNote');
    box.hidden=false;
    list.replaceChildren();
    const bad=results.filter(r=>r.issues.length);
    if(whole){
      for(const r of bad)for(const issue of r.issues){
        const li=document.createElement('li');
        li.textContent=r.actor.name+' · '+describeIssue(issue,r.parts[issue.part]);
        li.className='warn';
        list.append(li);
      }
      note.textContent=bad.length
        ?'整场有遮挡或出框，可到「摄影机位 → 构图建议」换角度。'
        :'整场 '+results.length+' 人完整在画面内，未见明显遮挡。';
      return;
    }
    const {parts,issues}=results[0];
    let shown=0;
    for(const key of ['mask','head','person','held']){
      const row=parts[key];
      if(!row||row.total<24)continue;
      const li=document.createElement('li'),name=document.createElement('b');
      name.textContent=occlusionParts[key];
      li.append(name,'可见 '+percent(row.visibleRatio)+' · 被挡 '+percent(row.hiddenRatio)+' · 出框 '+percent(row.outRatio));
      if(issues.some(i=>i.part===key))li.className='warn';
      list.append(li);shown++;
    }
    if(!shown && issues.length){
      const li=document.createElement('li');
      li.className='warn';
      li.textContent=describeIssue(issues[0],parts[issues[0].part]);
      list.append(li);
    }
    note.textContent=issues.length
      ?describeIssue(issues[0],parts[issues[0].part])+'。'+(issues.length>1?'另有 '+(issues.length-1)+' 项。':'')+(issues[0].kind==='empty'?'请切换显示范围或开启模型显示。':'可到「摄影机位 → 构图建议」换角度。')
      :'主体在画面内，未见明显遮挡。';
  }
  function paintSheetOcclusion(results,mode){
    const box=$('printOcclusion'),list=$('printOcclusionRows'),note=$('printOcclusionNote');
    box.hidden=false;
    list.replaceChildren();
    const bad=results.filter(r=>r.issues.length);
    for(const r of results){
      const li=document.createElement('li');
      if(r.issues.length){
        li.className='warn';
        li.textContent=r.label+' · '+describeIssue(r.issues[0],r.parts[r.issues[0].part])+(r.issues.length>1?' 等 '+r.issues.length+' 项':'');
      }else li.textContent=r.label+' · 完整';
      list.append(li);
    }
    const sheet=mode==='card'?'人物卡':'三视图';
    note.textContent=bad.length
      ?sheet+'有方向被挡或出框，可检查姿势或改换视图方向。'
      :sheet+'各方向主体完整，未见明显遮挡。';
  }
  function inspectSubject(studio,canvas,view,ratio,corners,actorId,whole,isolatedSheet=false){
    const envelope=subjectEnvelope(corners,view,ratio);
    const parts=measureSubject(studio,canvas,view,ratio,actorId,corners,isolatedSheet);
    if(!parts)return null;
    const flags={mask:parts.mask.total>=24,held:parts.held.total>=24};
    const issues=exportIssues(parts,flags,whole,envelope);
    if(envelope.behind||envelope.outside||(parts.person.inFrame===0&&envelope.centerOut)){
      parts.person={...parts.person,visibleRatio:0,hiddenRatio:0,outRatio:1};
    }
    return {parts,flags,issues};
  }
  function refreshCameraOcclusion(cfg){
    const view=app.renderer.viewState,whole=cfg.range==='scene';
    const cv=app.renderer.cv,ratio=aspectRatio(view.aspect,cv.clientWidth/Math.max(1,cv.clientHeight));
    const baseStage=cleanShot(app.stageLayers,cfg);
    const targets=baseStage.filter(l=>l.actor&&(whole||l.actor.id===app.doc.active)).map(l=>l.actor);
    if(!targets.length){hideOcclusion();return}
    const makeStudio=app.compose?.prints?.shotStudio||printer.shotStudio;
    const studio=makeStudio(cfg);
    try{
      const stage=studio.layers||baseStage;
      const canvas=hint.canvas||(hint.canvas=document.createElement('canvas'));
      const results=[];
      for(const actor of targets){
        const corners=subjectCorners(stage,actor.id,studio.include||null);
        const hit=inspectSubject(studio,canvas,view,ratio,corners,actor.id,whole);
        if(!hit){hideOcclusion();return}
        results.push({actor,...hit});
      }
      paintOcclusion(results,whole);
    }finally{try{studio.release()}catch(e){}}
  }
  function refreshSheetOcclusion(cfg){
    const prints=app.compose?.prints||printer;
    const actor=activeActor(app.doc);
    const canvas=hint.canvas||(hint.canvas=document.createElement('canvas'));
    const results=[];
    const rows=[];
    if(cfg.mode==='card'){
      rows.push(...cardPlan(prints.baseLayer(actor),prints.dressedLayer(actor),cfg).rows);
    }else{
      const layer=cfg.base?prints.baseLayer(actor):prints.dressedLayer(actor);
      rows.push({layer,...triptychPlan(layer,SHEET_INCLUDE,cfg)});
    }
    for(const row of rows){
      const stage=[row.layer],corners=subjectCorners(stage,actor.id,SHEET_INCLUDE);
      const studio=prints.sheetStudio(stage,SHEET_INCLUDE);
      try{
        for(const [i,view] of row.views.entries()){
          const hit=inspectSubject(studio,canvas,view,row.ratio,corners,actor.id,true,true);
          if(!hit){hideOcclusion();return}
          const label=(row.label?row.label+' · ':'')+directions[(row.keys||standardViews)[i]];
          results.push({label,...hit});
        }
      }finally{try{studio.release()}catch(e){}}
    }
    paintSheetOcclusion(results,cfg.mode);
  }
  function showReport({lines=[],note}){
    const list=$('printOcclusionRows');
    list.replaceChildren();
    for(const {text,warn} of lines){
      const li=document.createElement('li');
      li.textContent=text;
      if(warn)li.className='warn';
      list.append(li);
    }
    $('printOcclusionNote').textContent=note;
    $('printOcclusion').hidden=false;
  }
  function checkGear(cfg){
    const canvas=hint.canvas||(hint.canvas=document.createElement('canvas'));
    const job=hint.job=gearHints(app.doc,cfg,app.compose.prints,canvas);
    function step(){
      if(hint.job!==job)return;
      if(hint.stage!==app.stageLayers){releaseOcclusion();return}
      let result;
      try{result=job.next()}
      catch{
        hint.stage=null;
        result={done:true,value:{note:'暂时无法检查装备轮廓，请重试。'}};
      }
      $('printOcclusion').setAttribute('aria-busy',String(!result.done));
      showReport(result.value);
      if(result.done){hint.job=null;hint.raf=0}
      else hint.raf=nextFrame(step);
    }
    step();
  }
  function refreshOcclusion(){
    if(hint.job)releaseOcclusion();
    if(!HINT_MODES.includes(mode())){releaseOcclusion();return}
    const gear=GEAR_HINTS.includes(mode());
    $('printOcclusionTitle').textContent=gear?'装备出图检查':'出图遮挡提示';
    $('printOcclusionMethod').textContent=gear?'孤立轮廓估算 · 不改画面':'离屏分区估算 · 不改画面';
    hint.stage=app.stageLayers;
    try{
      const cfg=options();
      if(['triptych','itemViews'].includes(cfg.mode)&&new Set(cfg.views).size<3){
        showReport({note:'视图方向重复，请选择三个不同方向。'});
      }else if(gear){
        imageSize(cfg.px,1);
        checkGear(cfg);
      }else if(SHEET_HINTS.includes(cfg.mode))refreshSheetOcclusion(cfg);
      else refreshCameraOcclusion(cfg);
    }catch(e){
      hint.stage=null;
      if(gear)showReport({note:'暂时无法检查装备轮廓，请核对长边像素或重试。'});
      else hideOcclusion();
    }
  }
  on('makePNG',download);
  return {sync,options,distances,dimensions,generate,preview:printer.preview,comparison:printer.comparison,shotStudio:printer.shotStudio,sheetStudio:printer.sheetStudio,dressedLayer:printer.dressedLayer,baseLayer:printer.baseLayer,download,
    scheduleOcclusion,refreshOcclusion,releaseOcclusion};
}
