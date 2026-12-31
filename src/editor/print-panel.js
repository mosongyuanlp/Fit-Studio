import { $, on, fillList, saveBlob } from './dom.js';
import { createPrints } from '../render/prints.js';
import { cameraDistances } from '../render/passes.js';
import { imageSize, directions, standardViews, cleanFilename } from '../render/framing.js';
import { aspectRatio } from '../project/world.js';
import { activeActor } from '../project/document.js';
import { inventory } from '../equipment/inventory.js';
import { storeZip } from '../io/zip.js';

export function createPrintPanel(app){
  const printer=createPrints(app);
  const mode=()=>$('printMode').value;
  const isShotLike=m=>['shot','depth','idmap','passes'].includes(m);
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
  $('useFloor').onchange=$('depthNear').oninput=$('depthFar').oninput=dimensions;
  $('paging').onchange=sync;$('px').oninput=dimensions;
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
  on('makePNG',download);
  return {sync,options,distances,dimensions,generate,preview:printer.preview,comparison:printer.comparison,shotStudio:printer.shotStudio,download};
}
