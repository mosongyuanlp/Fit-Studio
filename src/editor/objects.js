import { seatActor } from '../project/seating.js';
import { activeActor } from '../project/document.js';
import { $, all, fillList, on } from './dom.js';
import { addObject, landObject, objectLimit, objectPose, objectRange, objectTypes } from '../project/objects.js';
import { at } from '../core/math.js';

export function createObjectPanel(app){
  let selected='',coordinates=[];
  const entries=()=>app.doc.world.objects;
  const current=()=>entries().find(o=>o.id===selected);
  const layer=()=>app.stageLayers.find(l=>l.object?.id===selected);
  function dimensions(o){
    const mm=objectTypes[o.kind].size.map(d=>Math.round(d*o.scale/100));
    $('objectSize').textContent='约 '+mm.join(' × ')+' mm';
  }
  function updatePose(){
    const o=current(),live=layer();
    if(live)live.transform=objectPose(o);
    for(const [i,row] of coordinates.entries())row.a.value=row.b.value=o.position[i];
    dimensions(o);
    app.cast.plot();
    app.camera.repaint();
  }
  function select(id){
    selected=id;
    sync();app.cast.plot();
  }
  function sync(){
    const list=entries();
    if(!current())selected=list.at(-1)?.id||'';
    const o=current();
    $('objectCount').textContent=list.length+' / '+objectLimit;
    $('objectEditor').hidden=!o;
    for(const el of all('[data-create]'))el.disabled=list.length>=objectLimit;
    if(!o)return;
    fillList('objectChoice',Object.fromEntries(list.map((p,i)=>[p.id,'◆ '+(i+1)+' · '+p.name+(p.visible?'':' （隐藏）')])),o.id);
    $('objectName').value=o.name;
    $('objectColor').value=o.color;
    $('objectVisible').checked=o.visible;
    $('benchSeats').hidden=o.kind!=='bench'||!o.visible;
    $('objectZoom').disabled=$('objectLand').disabled=!o.visible;
    $('objectCopy').disabled=list.length>=objectLimit;
    dimensions(o);
    $('objectRows').replaceChildren();
    const slider=(name,limit,key,i)=>app.tools.slider('objectRows',name,-limit,limit,o[key][i],v=>{
      o[key][i]=v;updatePose();
    });
    coordinates=['左右 X','高低 Y','前后 Z'].map((name,i)=>slider(name,objectRange,'position',i));
    ['俯仰 X','转向 Y','侧倾 Z'].forEach((name,i)=>slider(name,180,'rotation',i));
    app.tools.slider('objectRows','比例 %',10,400,o.scale,v=>{o.scale=v;updatePose()});
  }
  function change(fn){
    app.history.record();fn();
    app.camera.rebuild();
  }
  function spawn(kind,copy){
    if(entries().length>=objectLimit)return;
    change(()=>{selected=addObject(app.doc,kind,copy).id});
    app.camera.frame('scene',app.angle||'iso');
  }
  for(const btn of all('[data-create]'))btn.onclick=()=>spawn(btn.dataset.create);
  $('objectChoice').onchange=e=>select(e.target.value);
  $('objectVisible').onchange=e=>change(()=>current().visible=e.target.checked);
  $('objectName').onchange=e=>change(()=>current().name=e.target.value.trim().slice(0,60)||current().name);
  $('objectColor').onchange=e=>change(()=>current().color=e.target.value);
  on('objectLand',()=>change(()=>landObject(app.doc,current(),layer().model)));
  on('objectCopy',()=>spawn(current().kind,current()));
  on('objectDelete',()=>change(()=>app.doc.world.objects=entries().filter(o=>o.id!==selected)));
  for(const b of all('[data-seat]'))b.onclick=()=>{
    try{
      const actor=activeActor(app.doc),candidate={...actor};
      seatActor(app.session,candidate,current(),app.doc.world.ground,Number(b.dataset.seat));
      change(()=>Object.assign(actor,candidate));
      app.tools.note(actor.name+' 已坐下，可打开关节点微调');
    }catch(err){app.tools.note(err.message)}
  };
  on('objectZoom',()=>{
    const o=current(),r=app.renderer,[w,h,d]=objectTypes[o.kind].size;
    const size=Math.hypot(w,h,d)*o.scale*.013*Math.max(1,r.cv.clientHeight/Math.max(1,r.cv.clientWidth));
    r.setCamera(.55,.32,size,at(objectPose(o),[0,h/2,0]));
    app.angle='';app.camera.repaint();
  });
  return {sync,select,current,updatePose};
}
