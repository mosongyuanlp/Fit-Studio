import { inventory } from '../equipment/inventory.js';
import { directions } from '../render/framing.js';
import { atlasPage, byWearer, gearPlan } from '../render/prints.js';
import { gearFootprint } from '../ai/occlusion.js';

function checkViews(prints,canvas,layer,plan){
  const {tw,th,ratio,views,keys,include}=plan;
  const studio=prints.sheetStudio([layer],include);
  try{
    return views.map((view,i)=>{
      studio.draw(view,canvas,Math.min(360,Math.round(Math.max(tw,th))),ratio,{kind:'silhouette'});
      const {width:w,height:h}=canvas;
      const pixels=canvas.getContext('2d').getImageData(0,0,w,h)?.data;
      const size=gearFootprint(pixels,w,h,Math.round(tw),Math.round(th));
      return {label:keys[i]==='iso'?'透视':directions[keys[i]],...size};
    });
  }finally{studio.release()}
}

function* gearHints(doc,cfg,prints,canvas){
  const atlas=cfg.mode==='atlas';
  const rows=inventory(doc,atlas&&cfg.range==='scene').filter(r=>atlas||r.id===cfg.item);
  if(!rows.length)return {lines:[],note:'当前范围没有可出图的装备，请先穿戴或切换范围。'};
  const results=[];
  let completed=0;
  // Process by wearer to avoid rebuilding an actor for each alternating slot.
  // Keep only the small reports in inventory order, never a cache of models.
  for(const [id,indices] of byWearer(rows)){
    const actor=doc.actors.find(a=>a.id===id);
    let layer;
    for(const i of indices){
      // Yield only between items, when the WebGL renderer has been released.
      if(atlas)yield {note:'正在检查图鉴，已完成 '+completed+' / '+rows.length+' 件'};
      completed++;
      layer??=prints.dressedLayer(actor);
      const row=rows[i],page=atlas?atlasPage(cfg.px,rows.length,i):null;
      const label=(page?'第 '+(page.page+1)+' 页 · ':'')+row.name;
      let plan;
      try{plan=gearPlan(layer,row,cfg,page)}
      catch{
        results[i]=[{text:label+' · 无可用网格',warn:true}];
        continue;
      }
      const views=checkViews(prints,canvas,layer,plan);
      if(atlas){
        const problems=views.filter(v=>v.issue).map(v=>v.label+' '+v.issue);
        results[i]=[{text:label+' · '+(problems.join('、')||'四向完整'),warn:!!problems.length}];
      }else{
        results[i]=views.map(v=>({
          text:v.label+' · '+(v.issue||'约 '+v.width+' × '+v.height+' px'),warn:!!v.issue
        }));
      }
    }
  }
  const lines=results.flat(),bad=lines.filter(line=>line.warn).length;
  const label=atlas?'图鉴共 '+rows.length+' 件':rows[0].name;
  const note=bad?label+'，'+bad+(atlas?' 件':' 个方向')+'需复核。请检查穿戴、取景方向或分辨率。'
    :label+(atlas?'，每件按首位穿戴者检查。':'，已按输出尺寸估算轮廓宽高。');
  return {lines,note};
}

export { gearHints };
