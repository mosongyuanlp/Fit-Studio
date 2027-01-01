import { $, on, fillList, saveBlob } from './dom.js';
import { items, itemsById, applyDefaults, parameterValue } from '../equipment/registry.js';
import { gasMasks, slots, validateItem } from '../equipment/standard.js';
import { anchors } from '../equipment/sockets.js';
import { gearPreview, gearGLB } from '../equipment/preview.js';
import { wearPiece } from '../equipment/catalog.js';
import { b64, need } from '../io/mesh-reader.js';
import { readGearFiles } from '../equipment/import.js';

export function installGearFiles(app){
  const entries=items.filter(r=>r.model.kind!=='empty');
  const field=$('gearRecord');
  const ordered=Object.keys(slots).flatMap(slot=>entries.filter(r=>r.slot===slot));
  fillList('gearSlot',{all:'全部类别',...slots},'all');
  $('gearMeta').hidden=true;
  const pick=()=>itemsById[field.value];
  let previewKey='';
  function clearPreview(){
    previewKey='';
    $('gearThumbnail').replaceChildren();
    $('gearMeta').replaceChildren();
    $('gearMeta').hidden=true;
  }
  function compatText(rec){
    if(gasMasks.includes(rec.model.base))return '自带可换侧滤罐，无需另选呼吸件';
    if(rec.model.base==='divator')return '自带呼吸阀，可连接 BCD';
    if(rec.slot==='air')return rec.compatibleMasks.map(m=>m==='none'?'无需面罩':itemsById['mask.'+m]?.name||m).join('、');
    if(rec.slot==='mask')return ordered.filter(r=>r.slot==='air'&&r.compatibleMasks.includes(rec.id.split('.')[1])).map(r=>r.name).join('、')||'独立佩戴';
    if(rec.slot==='extra')return '可与各槽服装叠戴';
    return '原生'+slots[rec.slot]+'槽位替换';
  }
  function guard(fn){
    try{return fn()}catch(e){app.tools.note(e.message);$('gearInfo').textContent=e.message}
  }
  function filter(prefer){
    const slot=$('gearSlot').value||'all';
    const q=($('gearSearch').value||'').trim().toLowerCase();
    const list=ordered.filter(r=>{
      if(slot!=='all'&&r.slot!==slot)return false;
      if(!q)return true;
      return [r.id,r.name,slots[r.slot],r.material,r.description,r.anchor,anchors[r.anchor],r.source,r.license,compatText(r)].filter(Boolean).join(' ').toLowerCase().includes(q);
    });
    $('gearCount').textContent=list.length+' / '+ordered.length;
    const wanted=prefer||field.value||'mask.pro';
    fillList('gearRecord',Object.fromEntries(list.map(r=>[r.id,(slot==='all'?slots[r.slot]+' · ':'')+r.name+(r.material?'（'+r.material+'）':'')])),list.some(r=>r.id===wanted)?wanted:list[0]?.id||'');
    const empty=!list.length;
    field.disabled=$('wearRecord').disabled=$('exportPiece').disabled=$('exportRecord').disabled=empty;
    if(empty){
      clearPreview();
      $('gearInfo').textContent='没有匹配的装备条目，请调整类别或关键词。';
      return list;
    }
    if($('gearRecords').open)render();
    return list;
  }
  function render(){
    const rec=pick();
    if(!rec)return;
    // Preview isolated geometry, only when its inputs change. Never retain a live actor model.
    const key=rec.slot==='extra'?rec.id:JSON.stringify([rec.id,app.doc.active,app.state]);
    if(previewKey===key)return;
    clearPreview();
    return guard(()=>{
      const {canvas,size}=app.compose.prints.preview(gearPreview(app,rec));
      const dims=size.map(Math.round).join(' × ')+' mm';
      $('gearThumbnail').replaceChildren(canvas);
      $('gearInfo').textContent=rec.id+'　·　v'+rec.version+'　·　'+dims;
      const meta=$('gearMeta');
      const nodes=[];
      for(const [k,v] of [['说明',rec.description||'—'],['类别',slots[rec.slot]+'（'+rec.slot+'）'],['材质',rec.material||'标准材质'],['挂点',(anchors[rec.anchor]||rec.anchor)+'（'+rec.anchor+'）'],['兼容',compatText(rec)],['尺寸',dims],['来源',rec.source+' · '+rec.license]]){
        const b=document.createElement('b'),span=document.createElement('span');
        b.textContent=k;span.textContent=v;
        nodes.push(b,span);
      }
      meta.replaceChildren(...nodes);
      meta.hidden=false;
      previewKey=key;
    });
  }
  function sync(){
    if(app.tab==='library' && $('gearRecords').open)render();
  }
  filter('mask.pro');
  $('gearSlot').onchange=()=>filter();
  $('gearSearch').oninput=()=>filter();
  $('gearRecords').ontoggle=()=>{if($('gearRecords').open)render()};
  field.onchange=render;
  on('jumpRecord',()=>{
    const drawer=$('gearRecords');
    if(drawer.open)render();
    drawer.open=true;drawer.scrollIntoView({block:'center'});
  });
  function wear(rec,external=false,identity){
    validateItem(rec);
    const key=rec.id.split('.')[1];
    if(rec.slot==='extra'){
      if(external && rec.model.kind==='factory')need(itemsById[rec.id]?.model.base===rec.model.base,'未登记的挂件工厂');
      app.extras.installRecord(rec,identity);
      app.layout.openTab('addons');
      app.extras.locate();
      app.tools.note('已挂载 '+rec.name+'，可微调或收录到个人库');
      return;
    }
    need(itemsById[rec.id]?.model.base===rec.model.base,'此款需先登记到 assets/equipment 并重建，请查看装备模型标准');
    app.history.record();app.tools.turnOn();
    app.scope='both';
    const message=wearPiece(app.state,rec.slot,key);
    if(external){
      applyDefaults(app.state,rec);
      if(pick()?.id!==rec.id){$('gearSlot').value='all';$('gearSearch').value='';filter(rec.id)}
      else field.value=rec.id;
    }
    app.camera.rebuild();app.camera.frame(rec.model.base==='divator'||gasMasks.includes(rec.model.base)?'head':'full','iso');
    if(message)app.tools.note(message);
  }
  on('wearRecord',()=>guard(()=>wear(pick())));
  on('exportPiece',()=>guard(()=>{
    const rec=pick();
    const bytes=rec.slot==='extra'?app.extras.meshFor(rec).bytes:gearGLB(gearPreview(app,rec));
    saveBlob(bytes,rec.id+'.glb','model/gltf-binary');
  }));
  on('exportRecord',()=>guard(()=>{
    const rec=structuredClone(pick());
    if(rec.slot==='extra')rec.model={kind:'glb',data:b64(app.extras.meshFor(rec).bytes)};
    else if(app.state.kit[rec.slot]===rec.id.split('.')[1]){
      for(const k of rec.parameters)rec.defaults[k]=parameterValue(app.state,rec,k);
    }
    validateItem(rec);
    saveBlob(JSON.stringify(rec,null,2),rec.id+'.fitgear.json','application/json');
  }));
  on('importRecord',()=>$('recordFile').click());
  on('addRecord',()=>$('recordFile').click());
  $('recordFile').onchange=async e=>{
    const files=Array.from(e.target.files);e.target.value='';
    if(!files.length)return;
    const current=app.tools.importTarget();
    try{
      const {record,identity}=await readGearFiles(files);
      if(!current())return;
      wear(record,true,identity);
    }catch(error){app.tools.note('导入失败 · '+error.message.slice(0,70))}
  };
  return {render,wear,filter,sync};
}
