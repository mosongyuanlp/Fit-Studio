import { createRenderer } from '../render/webgl.js';
import { activeActor } from '../project/document.js';
import { wearLook } from '../equipment/catalog.js';
import { at, compose, world } from '../core/math.js';
import { $, on, saveBlob } from './dom.js';

const views=[['正面',0],['侧面',Math.PI/2],['背面',Math.PI]];
export function frameBounds(layers, filter=()=>true, ratio=.7) {
  const low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity];
  for(const layer of layers)for(const n of layer.model.nodes)for(const [key,a] of Object.entries(n.data)){
    if(n.measure||n.name==='FIT_ONLY'||!filter({n,key,layer})) continue;
    const t=compose(layer.transform,world(n));
    for(let i=0;i<a.v.length;i+=3){
      const p=at(t,a.v.subarray(i,i+3));
      for(let j=0;j<3;j++){low[j]=Math.min(low[j],p[j]);high[j]=Math.max(high[j],p[j])}
    }
  }
  if(!low.every(Number.isFinite))throw Error('没有可导出的几何');
  const target=low.map((v,i)=>(v+high[i])/2);
  const [x,y,z]=high.map((v,i)=>v-low[i]);
  return {target,span:Math.max(10,y,Math.hypot(x,z)/ratio)*1.18};
}
function canvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
function png(c,name){c.toBlob(b=>{if(b)saveBlob(b,name+'.png','image/png')},'image/png')}
function text(ctx,label,x,y,size=26,color='#334155'){
  ctx.font=size+'px "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';
  ctx.fillStyle=color;ctx.fillText(label,x,y);
}
export function createReferenceExports(app) {
  function run(task){
    const render=createRenderer(p=>!p.n.measure&&p.n.name!=='FIT_ONLY',canvas(1,1));
    try{task(render)}catch(e){app.tools.note(e.message||'参考图导出失败')}
    finally{render.dispose()}
  }
  const current=()=>activeActor(app.doc);
  const safe=s=>String(s).replace(/[^\w.\u4e00-\u9fff-]/g,'_');
  function baseActor(actor){
    const s=structuredClone(actor.state);
    // The V5 avatar integrates clothes with skin. Neutral training wear is
    // the honest non-respirator reference, not a separately modeled nude body.
    const shape=structuredClone(s.shape);
    wearLook(s,'fit');
    s.shape=shape;s.extras=[];s.guide=true;s.tape=false;
    s.stance=actor.state.stance;s.joints=structuredClone(actor.state.joints);
    return app.session.referenceLayer(actor,s);
  }
  function triptych(render,layer,frame,size,split=false,prefix='三视图'){
    const h=size,w=Math.round(h*.7),label=46;
    const page=canvas(w*3,h+label);
    const ctx=page.getContext('2d');
    ctx.fillStyle='#f1f5f9';ctx.fillRect(0,0,page.width,page.height);
    render.upload([layer]);
    for(const [i,[name,yaw]] of views.entries()){
      render.setCamera(yaw,0,frame.span,frame.target);
      render.draw(w,h,{clean:true});
      ctx.drawImage(render.cv,w*i,label);
      text(ctx,name,w*i+18,32,24);
      if(split){
        const one=canvas(w,h);one.getContext('2d').drawImage(render.cv,0,0);
        png(one,prefix+'_'+name);
      }
    }
    return page;
  }
  on('refViews',()=>run(render=>{
    const actor=current();
    const layer=$('refBare').checked?baseActor(actor):app.session.referenceLayer(actor);
    const size=Math.min(1500,Math.round((Number($('pngSize').value)||2200)/2));
    const page=triptych(render,layer,frameBounds([layer]),size,$('refSplit').checked,safe(actor.name)+'_三视图');
    if(!$('refSplit').checked)png(page,safe(actor.name)+'_三视图');
  }));
  on('refCard',()=>run(render=>{
    const actor=current(),s=actor.state,base=baseActor(actor),dressed=app.session.referenceLayer(actor);
    const frame=frameBounds([base,dressed]),h=640;
    const bare=triptych(render,base,frame,h),kit=triptych(render,dressed,frame,h);
    const c=canvas(bare.width+80,2*bare.height+290),ctx=c.getContext('2d');
    ctx.fillStyle='#eaf0f5';ctx.fillRect(0,0,c.width,c.height);
    text(ctx,'角色设定卡 / '+actor.name,40,56,40,'#172b45');
    text(ctx,(s.sex==='F'?'女':'男')+'  |  身高 '+s.height+' cm  |  体重 '+s.weight+' kg  |  肩宽 '+s.shoulders+' cm',40,104,27);
    text(ctx,'胸 / 腰 / 臀 '+s.bust+' / '+s.waistCm+' / '+s.hips+' cm  |  颈长修正 '+s.shape.neckDelta+' mm',40,140,25);
    text(ctx,'基础体型（训练服） · 全部视图同一比例',40,190,26);
    ctx.drawImage(bare,40,205);
    text(ctx,'当前穿搭',40,245+bare.height,26);
    ctx.drawImage(kit,40,260+bare.height);
    png(c,safe(actor.name)+'_人物卡');
  }));
  return {run,triptych};
}
