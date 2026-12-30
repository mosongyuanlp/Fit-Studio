import { $, on, fillList, saveBlob } from './dom.js';
import { items, itemsById, applyDefaults } from '../equipment/registry.js';
import { slots, validateItem } from '../equipment/standard.js';
import { gearPreview, gearGLB } from '../equipment/preview.js';
import { wearPiece } from '../equipment/catalog.js';
import { b64, need } from '../io/mesh-reader.js';
import { readGearFiles } from '../equipment/import.js';

export function installGearFiles(app){
  const entries=items.filter(r=>r.model.kind!=='empty');
  const field=$('gearRecord');
  const ordered=Object.keys(slots).flatMap(slot=>entries.filter(r=>r.slot===slot));
  fillList('gearRecord',Object.fromEntries(ordered.map(r=>[r.id,slots[r.slot]+' · '+r.name])),'mask.pro');
  const pick=()=>itemsById[field.value];
  function guard(fn){
    try{return fn()}catch(e){app.tools.note(e.message);$('gearInfo').textContent=e.message}
  }
  function render(){
    return guard(()=>{
      const rec=pick();
      const {canvas,size}=app.compose.prints.preview(gearPreview(app,rec));
      $('gearThumbnail').replaceChildren(canvas);
      $('gearInfo').textContent=rec.id+'　·　v'+rec.version+'　·　'+size.map(Math.round).join(' × ')+' mm';
    });
  }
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
    wearPiece(app.state,rec.slot,key);
    if(external){applyDefaults(app.state,rec);field.value=rec.id}
    app.camera.rebuild();app.camera.frame('full','iso');
    if($('gearRecords').open)render();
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
      for(const k of rec.parameters)rec.defaults[k]=k.startsWith('kit.')?app.state.kit[k.slice(4)]:app.state[k];
    }
    validateItem(rec);
    saveBlob(JSON.stringify(rec,null,2),rec.id+'.fitgear.json','application/json');
  }));
  on('importRecord',()=>$('recordFile').click());
  on('addRecord',()=>$('recordFile').click());
  $('recordFile').onchange=async e=>{
    const files=Array.from(e.target.files);e.target.value='';
    if(!files.length)return;
    try{
      const {record,identity}=await readGearFiles(files);
      wear(record,true,identity);
    }catch(error){app.tools.note('导入失败 · '+error.message.slice(0,70))}
  };
  return {render,wear};
}
