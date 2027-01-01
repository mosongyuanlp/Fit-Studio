import { createRenderer } from './webgl.js';
import { directions, standardViews, imageSize, boundsOf, planViews } from './framing.js';
import { activeActor } from '../project/document.js';
import { placement } from '../project/session.js';
import { inv3 } from '../core/math.js';
import { inventory, ownerOf } from '../equipment/inventory.js';
import { defaultsKit } from '../core/defaults.js';
import { need } from '../io/mesh-reader.js';
import { cameraManifest, depthBounds, segmentPalette } from './passes.js';

// Keep neutral fitted coverage. Body topology shares surfaces with the base garment.
export function baseFigure(state){
  return {...state,guide:true,tape:false,kit:{...defaultsKit(),trim:'#879ea3',pants:'#637881',rubber:'#58676e'},
    suit:'#899ca2',mode:'none',extras:[],showHose:false,showStrap:false};
}
function paper(w,h,background){
  const canvas=document.createElement('canvas');
  canvas.width=Math.round(w);canvas.height=Math.round(h);
  const ctx=canvas.getContext('2d');
  need(ctx,'无法建立出图画布');
  if(background){ctx.fillStyle=background;ctx.fillRect(0,0,w,h)}
  return ctx;
}
function type(c,text,x,y,size,width,color='#163e42',align='left',weight=600){
  if(!text)return;
  c.fillStyle=color;
  c.textAlign=align;
  c.textBaseline='middle';
  c.font=weight+' '+size+'px "Microsoft YaHei", "PingFang SC", system-ui, sans-serif';
  c.fillText(String(text),x,y,width);
}
function rule(c,x,y,w,h,color='#b3c9ca'){
  c.fillStyle=color;c.fillRect(x,y,w,h);
}
export function cleanShot(layers,options){
  const out=[];
  for(const layer of layers){
    if(layer.ground){
      if(options.floor)out.push({...layer,ground:{...layer.ground,grid:options.grid && layer.ground.grid}});
    }else out.push(layer);
  }
  return out;
}

// Shared by export and the pre-export occlusion hint so both use the same cameras.
export function triptychPlan(layer,include,opt){
  const keys=opt.views, item=opt.mode==='itemViews', split=opt.split;
  const ratio=item?1:.62;
  const [width,height]=imageSize(opt.px,ratio*(split?1:3));
  const tw=split?width:Math.floor(width/3), inset=opt.labels?Math.round(height*.083):0;
  const th=height-inset;
  const box=boundsOf(layer,include), views=planViews(box,tw/th,keys);
  return {keys,width,height,tw,th,inset,box,views,ratio:tw/Math.max(1,th)};
}

const ATLAS_PER_PAGE=8;
export function atlasPage(px,total,index){
  const page=Math.floor(index/ATLAS_PER_PAGE),start=page*ATLAS_PER_PAGE;
  const count=Math.min(ATLAS_PER_PAGE,total-start);
  const [w,h]=imageSize(px,1000/(122+168*count)),u=w/1000;
  return {w,h,u,page,tw:170*u,th:146*u};
}

// An atlas alternates actors by equipment slot. Draw each wearer's rows
// together while keeping the original row numbers for layout and the manifest.
export function byWearer(rows){
  const groups=new Map();
  for(const [i,row] of rows.entries()){
    const id=row.uses[0].actor;
    if(!groups.has(id))groups.set(id,[]);
    groups.get(id).push(i);
  }
  return groups;
}

// Show the offset valve on the near side in both the catalogue and the print.
function gearIso(box,ratio,id){
  const [view]=planViews(box,ratio,['iso']);
  if(id==='mask.divator')view.yaw=-view.yaw;
  return view;
}

// The inventory collapses repeated gear. Keep ownership, panel sizes and
// cameras identical for the first wearer's sheet and for the on-screen check.
export function gearPlan(layer,row,opt,page=null){
  const {actor,owner}=row.uses[0];
  need(layer.actor.id===actor,'装备与穿戴人物不匹配');
  const include=({n,key})=>ownerOf(n,key)===owner;
  if(opt.mode==='itemViews')return {...triptychPlan(layer,include,opt),include};
  const box=boundsOf(layer,include);
  const tw=page?.tw??opt.px,th=page?.th??opt.px;
  const ratio=page?170/146:1;
  const keys=page?['iso',...standardViews]:['iso'];
  const views=[gearIso(box,ratio,row.id)];
  if(page)views.push(...planViews(box,ratio,standardViews));
  return {box,include,tw,th,ratio:Math.round(tw)/Math.round(th),keys,views};
}

export function cardPlan(raw,worn,opt){
  const w=opt.px,h=Math.round(.76*w),u=w/1000,tw=220*u,th=266*u;
  const a=boundsOf(raw),b=boundsOf(worn);
  const span=Math.max(...[a,b].map(box=>planViews(box,tw/th,standardViews,2360)[0].span));
  const rows=[raw,worn].map((layer,j)=>{
    const box=[a,b][j], views=planViews(box,tw/th,standardViews,span);
    for(const view of views)view.target[1]=box.lo[1]+span*.44;
    return {layer,box,views,label:j?'当前穿戴':'基础体型',ratio:Math.round(tw)/Math.round(th)};
  });
  return {w,h,u,tw,th,span,rows};
}

export function createPrints(app){
  let gpu;
  function renderer(){
    if(!gpu)gpu=createRenderer(null,document.createElement('canvas'));
    return gpu;
  }

  function passFilter(options){
    return p=>!p.n.measure && app.tools.showPart(p) &&
      (options.range!=='actor'||p.layer.ground||p.layer.actor?.id===app.doc.active);
  }
  // Focus and blur change frequently but never move the depth planes.
  // A rebuild replaces stageLayers; rigid edits can also change transforms in place.
  const measured = new WeakMap();
  function measureDepth(options){
    const view=app.renderer.viewState, stage=app.stageLayers;
    const key=JSON.stringify([view.yaw,view.pitch,view.target,view.span,view.focal,
      app.doc.active,app.focus,app.tools.viewScope(),app.profileView,app.tab,
      options.range,options.floor,options.autoDepth,options.nearMm,options.farMm,stage.map(l=>l.transform)]);
    const prior=measured.get(stage);
    if(prior?.key===key)return prior.bounds;
    const bounds=depthBounds(cleanShot(stage,options),passFilter(options),view,app.renderer.camera(view)[2],options);
    measured.set(stage,{key,bounds});
    return bounds;
  }
  function capturePasses(options){
    const view=structuredClone(app.renderer.viewState);
    const [w,h]=imageSize(options.px,options.ratio);
    const layers=cleanShot(app.stageLayers,options);
    const include=passFilter(options);
    const gl=renderer();
    gl.upload(layers,include);
    const bounds=measureDepth(options);
    const {segments,colorFor}=segmentPalette(layers,include);
    const renderRaw=pass=>{
      gl.draw(w,h,view,options.alpha,pass);
      const c=paper(w,h);
      c.drawImage(gl.cv,0,0);
      return c.canvas;
    };
    const camera=cameraManifest(app.doc,options.shotName||'自由视角',w,h,options.alpha,view,bounds,segments);
    if(options.mode==='depth')return {pages:[{name:'线性深度',canvas:renderRaw({kind:'depth',...bounds})}],camera};
    if(options.mode==='idmap')return {pages:[{name:'分区ID',canvas:renderRaw({kind:'id',colorFor})}],camera};
    return {
      pages:[
        {name:'1_彩图',canvas:capture(options)},
        {name:'2_线性深度',canvas:renderRaw({kind:'depth',...bounds})},
        {name:'3_分区ID',canvas:renderRaw({kind:'id',colorFor})},
        {name:'4_轮廓遮罩',canvas:renderRaw({kind:'silhouette'})}
      ],
      camera
    };
  }
  function capture(options){
    const view=structuredClone(app.renderer.viewState);
    const [w,h]=imageSize(options.px,options.ratio);
    const gl=renderer();
    const layers=cleanShot(app.stageLayers,options);
    const actorLayer=app.layers?.[0];
    const worldBasis=app.tab==='scene'||!actorLayer?null:inv3(placement(actorLayer.actor,actorLayer.origin).r);
    gl.setEnvironment(app.doc.world,options.alpha?null:app.session.getAsset,null,worldBasis);
    gl.upload(layers,passFilter(options));
    gl.draw(w,h,view,options.alpha);
    gl.setEnvironment(null);
    const c=paper(w,h);
    c.drawImage(gl.cv,0,0);
    const u=Math.min(w,h)/100;
    if(options.title||options.subtitle){
      rule(c,3*u,3*u,Math.min(w*.8,60*u),options.subtitle&&options.title?11*u:7*u,'#123439dc');
      type(c,options.title||options.subtitle,5*u,6.5*u,3.1*u,54*u,'#fff');
      if(options.title)type(c,options.subtitle,5*u,11*u,2.1*u,54*u,'#c8dadd');
    }
    if(options.watermark){
      c.shadowBlur=3;c.shadowColor='#0d2729';
      type(c,options.watermark,w-3*u,h-3*u,2.1*u,.75*w,'#ffffffcc','right');
    }
    return c.canvas;
  }

  // All sheets and labels are laid out in normalized logical coordinates.
  function panel(c,view,x,y,w,h,alpha){
    const gl=renderer();
    gl.draw(Math.max(1,Math.round(w)),Math.max(1,Math.round(h)),view,alpha);
    c.drawImage(gl.cv,x,y,w,h);
  }
  function triple(layer,include,opt,plan=triptychPlan(layer,include,opt)){
    const {keys,width,height,tw,th,inset,box,views}=plan;
    renderer().upload([layer],include);
    const pages=[];
    let c;
    views.forEach((view,i)=>{
      if(i===0||opt.split){
        c=paper(width,height,opt.alpha?null:'#eef3f4');
        pages.push({name:opt.split?(i+1)+'_'+directions[keys[i]]:'三视图',canvas:c.canvas});
      }
      const x=opt.split?0:tw*i;
      panel(c,view,x,inset,tw,th,opt.alpha);
      if(opt.labels)type(c,directions[keys[i]],x+tw/2,inset/2,inset*.46,tw*.8,'#1a565e','center');
      if(opt.baseline){
        const y=inset+th*(.5+box.size[keys[i]==='top'?2:1]/(2*view.span));
        rule(c,x+tw*.04,y,tw*.92,Math.max(1,height*.0016),'#437b8566');
      }
    });
    return pages;
  }
  function card(actor,raw,worn,opt){
    const {w,u,tw,th,span,rows:views}=cardPlan(raw,worn,opt), h=Math.round(.76*w);
    const c=paper(w,h,'#f1f5f4'), s=actor.state;
    const text=(t,x,y,size,max=245,color)=>type(c,t,x*u,y*u,size*u,max*u,color);
    rule(c,0,0,w,86*u,'#133f42');
    text(actor.name,30,35,27,600,'white');
    text(opt.memo||app.doc.title,30,65,13,735,'#c7e7e3');
    text('人物设定   /   01',806,42,17,168,'#ffffff');
    views.forEach((row,j)=>{
      renderer().upload([row.layer],p=>!p.n.measure);
      const y=(132+316*j)*u;
      text(j?'02　当前穿戴':'01　基础体型',294,y/u-22,15);
      for(let i=0;i<3;i++){
        const x=(294+i*228)*u;
        const view=row.views[i];
        rule(c,x,y,tw,th,'#e1e9e9');
        panel(c,view,x,y,tw,th,true);
        type(c,directions[standardViews[i]],x+tw*.5,y+th+12*u,12*u,tw,'#446467','center');
      }
      const bottom=y+.94*th;
      rule(c,294*u,bottom,676*u,1.15*u,'#52788388');
      for(let cm=0;cm*10<span*.93;cm+=10){
        const yy=bottom-th*cm*10/span;
        rule(c,294*u,yy,(cm%50?5:12)*u,1*u,'#739394');
        if(cm%50===0)type(c,cm,290*u,yy,9*u,29*u,'#547879','right');
      }
    });
    text('尺寸记录',26,119,17);
    const rows=[['类型',s.sex==='F'?'女性':'男性'],['身高',s.height+' cm'],['体重',s.weight+' kg'],['肩宽',s.shoulders+' cm'],
      ['胸围',s.bust+' cm'],['腰围',s.waistCm+' cm'],['臀围',s.hips+' cm'],['颈长微调',s.shape.neckDelta+' mm']];
    rows.forEach(([k,v],i)=>{
      const y=156+i*36;
      text(k,26,y,14,100,'#55777a');text(v,145,y,15,104);
      rule(c,26*u,(y+18)*u,211*u,u,'#ccdbda');
    });
    text('穿戴明细',26,471,16);
    const names=inventory(app.doc).map(row=>row.name);
    const lines=[];
    for(let i=0;i<names.length;i+=2)lines.push(names.slice(i,i+2).join('  /  '));
    const lineHeight=Math.min(25,201/Math.max(1,lines.length));
    lines.forEach((line,i)=>text(line,26,498+lineHeight*i,Math.min(13,lineHeight*.8),215,'#3c6061'));
    text('标尺单位 cm    ·    每格 10 cm',26,729,12,220,'#567b7e');
    text('视野高度  '+Math.round(span)+' mm',789,740,11,180,'#567b7e');
    return c.canvas;
  }

  function generate(opt){
    const doc=app.doc, actor=activeActor(doc);
    const pages=[];
    const group=opt.range==='scene';
    const rows=inventory(doc,group);
    const manifest={format:'fit-inventory',version:1,project:doc.title,units:'mm',items:rows};
    let last;
    function dressed(a){
      if(last?.actor===a)return last;
      last=dressedLayer(a);
      return last;
    }
    function one(row,page){
      need(row,'请选择一件已穿戴的装备');
      const {actor}=row.uses[0];
      const layer=dressed(doc.actors.find(a=>a.id===actor));
      const plan=gearPlan(layer,row,opt,page);
      row.sizeMm=plan.box.size.map(n=>Math.round(n*10)/10);
      return {layer,plan};
    }
    try{
      if(opt.mode==='shot')return {pages:[{name:'机位',canvas:capture(opt)}]};
      if(['depth','idmap','passes'].includes(opt.mode))return capturePasses(opt);
      if(opt.mode==='list')return {pages,manifest};
      if(opt.mode==='triptych'||opt.mode==='card'){
        const raw=opt.mode==='card'||opt.base?baseLayer(actor):null;
        if(opt.mode==='card')return {pages:[{name:'人物卡',canvas:card(actor,raw,dressed(actor),opt)}]};
        return {pages:triple(raw||dressed(actor),p=>!p.n.measure,opt)};
      }
      if(opt.mode==='item'||opt.mode==='itemViews'){
        const row=rows.find(r=>r.id===opt.item),{layer,plan}=one(row);
        if(opt.mode==='itemViews')return {pages:triple(layer,plan.include,opt,plan).map(page=>({...page,name:row.name+'_'+page.name}))};
        renderer().upload([layer],plan.include);
        const c=paper(opt.px,opt.px);
        panel(c,plan.views[0],0,0,plan.tw,plan.th,opt.alpha);
        return {pages:[{name:row.name+'_3D',canvas:c.canvas}]};
      }
      need(opt.mode==='atlas' && rows.length,'暂无可导出的装备');
      // Bound each sheet and its memory. One shared catalogue record, all wearers in JSON.
      const per=ATLAS_PER_PAGE;
      for(let start=0;start<rows.length;start+=per){
        const part=rows.slice(start,start+per);
        const page=atlasPage(opt.px,rows.length,start),{w,h,u}=page;
        const c=paper(w,h,'#f5f8f7');
        const text=(t,x,y,size,max=189,color)=>type(c,t,x*u,y*u,size*u,max*u,color);
        rule(c,0,0,w,62*u,'#133f42');
        text('装备图鉴   /   '+(group?doc.title:actor.name),23,31,22,760,'white');
        text((start/per+1)+'   /   '+Math.ceil(rows.length/per)+'　　共 '+rows.length+' 件',825,31,14,145,'#d4ebe4');
        ['透视','正面','右视','背面'].forEach((t,i)=>text(t,345+i*176,88,14,80));
        for(const indices of byWearer(part).values())for(const i of indices){
          const row=part[i];
          const {layer,plan}=one(row,page);
          renderer().upload([layer],plan.include);
          const y=109+168*i;
          rule(c,16*u,y*u,968*u,156*u,'#e6edec');
          text(row.category,28,y+24,13,230,'#537f81');text(row.name,28,y+55,18,240);
          text(row.sizeMm.join(' × ')+' mm',28,y+85,12,235);
          text([...new Set(row.uses.map(v=>v.person))].join('、'),28,y+119,13,235,'#406364');
          plan.views.forEach((v,k)=>panel(c,v,(278+176*k)*u,(y+5)*u,plan.tw,plan.th,true));
        }
        pages.push({name:'图鉴_'+(start/per+1),canvas:c.canvas});
      }
      return {pages,manifest};
    }finally{
      if(gpu){gpu.setEnvironment(null);gpu.upload([]);}
    }
  }
  function preview(layer){
    const box=boundsOf(layer),c=paper(540,320);
    try{
      const gl=renderer();
      gl.setEnvironment(null);
      gl.upload([layer]);
      panel(c,gearIso(box,540/320,layer.gearId),0,0,540,320,false);
      return {canvas:c.canvas,size:box.size};
    }finally{if(gpu){gpu.setEnvironment(null);gpu.upload([]);}}
  }
  function drawPreview(view,canvas,px,ratio,pass=null){
    const w=Math.max(1,Math.round(px*Math.min(1,ratio)));
    const h=Math.max(1,Math.round(px/Math.max(1,ratio)));
    canvas.width=w;canvas.height=h;
    const gl=renderer();
    gl.draw(w,h,view,false,pass);
    canvas.getContext('2d').drawImage(gl.cv,0,0,w,h);
  }
  // Keep a single offscreen upload while browsing the four proposals.
  // No camera is installed on the main renderer, even during export.
  function shotStudio(shotOptions=null){
    const gl=renderer(),layer=app.layers[0];
    const opts=shotOptions||{range:'scene',floor:true,grid:true};
    const stage=shotOptions?cleanShot(app.stageLayers,opts):app.stageLayers;
    const include=passFilter(opts);
    const basis=app.tab==='scene'?null:inv3(placement(layer.actor,layer.origin).r);
    function release(){gl.setEnvironment(null);gl.upload([])}
    try{
      gl.setEnvironment(app.doc.world,app.session.getAsset,null,basis);
      gl.upload(stage,include);
    }catch(e){release();throw e}
    function relight(lighting){
      gl.setEnvironment({...app.doc.world,lighting},app.session.getAsset,null,basis);
    }
    return {draw:drawPreview,relight,release,layers:stage,include};
  }
  function dressedLayer(actor){
    return app.session.isolated(actor,{...actor.state,guide:true,tape:false,separateParts:true});
  }
  function baseLayer(actor){
    return app.session.isolated(actor,baseFigure(actor.state));
  }
  // Isolated character and equipment sheets never share the live stage upload.
  function sheetStudio(layers,include){
    const gl=renderer();
    function release(){gl.setEnvironment(null);gl.upload([])}
    try{
      gl.setEnvironment(null);
      gl.upload(layers,include);
    }catch(e){release();throw e}
    return {draw:drawPreview,release,layers,include};
  }
  function comparison(layer,view,canvas){
    const gl=renderer();
    try{
      gl.setEnvironment(null);
      gl.upload([layer]);
      canvas.width=540;canvas.height=600;
      panel(canvas.getContext('2d'),view,0,0,canvas.width,canvas.height,false);
    }finally{gl.upload([])}
  }
  return {generate,preview,measureDepth,comparison,shotStudio,sheetStudio,dressedLayer,baseLayer};
}
