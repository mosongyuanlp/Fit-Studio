import { $, on, fillList } from './dom.js';
import { appendCamera, cameraOf, defaultGround, groundOf } from '../project/composition.js';

export function createComposition(app) {
  const groundFields=['visible','width','depth','x','y','z','rotation','color','roughness','metalness','grid','spacing','minor','major'];
  let choice='';
  function selected(){return app.doc.cameras.find(c=>c.id===choice)}
  function sync(){
    for(const k of groundFields){
      const input=$('ground_'+k);
      if(input.type==='checkbox'||typeof app.doc.ground[k]==='boolean') input.checked=app.doc.ground[k];
      else input.value=app.doc.ground[k];
    }
    if(!selected())choice=app.doc.cameras[0]?.id||'';
    fillList('cameraSlots',{'':'请选择机位',...Object.fromEntries(app.doc.cameras.map(c=>[c.id,c.name]))},choice);
    $('cameraName').value=selected()?.name||'';
    for(const id of ['cameraApply','cameraRename','cameraUpdate','cameraCopy','cameraDelete'])$(''+id).disabled=!selected();
  }
  function edit(fn){
    app.history.record();
    try{fn();sync();app.tools.toggles()}catch(e){app.tools.note(e.message)}
  }
  function apply(){
    const c=selected();if(!c)return;
    const v=app.renderer.viewState;
    delete v.oblique;
    Object.assign(v,cameraOf(c.camera));
    app.angle='';
    app.camera.repaint();
  }
  $('cameraSlots').onchange=e=>{choice=e.target.value;sync();apply()};
  on('cameraApply',apply);
  on('cameraAdd',()=>edit(()=>{choice=appendCamera(app.doc,$('cameraName').value||'机位 '+(app.doc.cameras.length+1),app.renderer.viewState).id}));
  on('cameraRename',()=>edit(()=>{selected().name=$('cameraName').value.trim().slice(0,60)||selected().name}));
  on('cameraUpdate',()=>edit(()=>{selected().camera=cameraOf(app.renderer.viewState)}));
  on('cameraCopy',()=>edit(()=>{choice=appendCamera(app.doc,selected().name+' 副本',selected().camera).id}));
  on('cameraDelete',()=>edit(()=>{app.doc.cameras=app.doc.cameras.filter(c=>c.id!==choice);choice=''}));
  for(const k of groundFields){
    const input=$('ground_'+k);
    input.onchange=()=>{
      const prior=app.doc.ground[k];
      const value=typeof prior==='boolean'?input.checked:typeof prior==='number'?Number(input.value):input.value;
      edit(()=>{app.doc.ground=groundOf({...app.doc.ground,[k]:value});app.camera.rebuild()});
    };
  }
  on('groundReset',()=>edit(()=>{app.doc.ground=defaultGround();app.camera.rebuild()}));
  on('groundSnap',()=>edit(()=>{
    const actor=app.doc.actors.find(a=>a.id===app.doc.active);
    actor.position[1]=app.doc.ground.y;
    app.camera.rebuild();
  }));
  return {sync};
}
