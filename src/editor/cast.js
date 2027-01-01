import { anchorPose, objectPose, objectRange } from '../project/objects.js';
import { add, clamp, inverse, mv } from '../core/math.js';
import { $, all, on, fillList } from './dom.js';
import { activeActor, addActor, arrangeLine, removeActive, ACTOR_LIMIT } from '../project/document.js';
import { placement } from '../project/session.js';

export function createCast(app) {
  const current = () => activeActor(app.doc);
  function resetSelection() {
    app.pieceId = '';
    app.selected = 'HEAD_PM';
    app.editing = app.hDrag = app.eDrag = app.profileView = false;
  }
  function select(id) {
    app.doc.active = id;
    resetSelection();
    app.camera.rebuild();
    if (app.tab !== 'scene') app.camera.frame('full', 'iso');
  }
  function revise(callback) {
    app.history.record();
    callback();
    resetSelection();
    app.layout.switchTab('scene','front');
  }
  function labels() {
    fillList('actorSelect', Object.fromEntries(app.doc.actors.map((actor,index) => [
      actor.id, (index + 1) + '  ·  ' + actor.name + '   /   ' + (actor.state.sex === 'F' ? '女' : '男')
    ])), app.doc.active);
    $('sceneCount').textContent = app.doc.actors.length + ' 人';
  }
  function updatePlacement() {
    const actor = current();
    const layer = app.layers.find(l => l.actor.id === actor.id);
    if (!layer) return;
    // Moving a character only changes the placement matrix, not the GPU buffers.
    layer.transform = placement(actor, layer.origin);
    for(const prop of app.stageLayers){
      if(prop.object?.parent?.actor===actor.id)prop.transform=objectPose(prop.object,app.layers);
    }
    plot();
    app.camera.request();
  }

  const map = $('stageMap');
  let rect, down;
  function plot() {
    const actors=app.doc.actors,objects=app.stageLayers.filter(l=>l.object);
    if (!down) {
      const points=[...actors.map(a=>a.position),...objects.map(l=>l.transform.p)];
      const xs=points.map(p=>p[0]), zs=points.map(p=>p[2]);
      const x=(Math.min(...xs)+Math.max(...xs))/2, z=(Math.min(...zs)+Math.max(...zs))/2;
      rect={x,z,scale:Math.max(7.5,(Math.max(...xs)-Math.min(...xs))/250,(Math.max(...zs)-Math.min(...zs))/80)};
    }
    map.replaceChildren();
    for(const {object:o,transform:{p}} of objects){
      const dot=document.createElement('button');
      dot.className=o.parent?'objectDot held':'objectDot';
      dot.type='button';dot.textContent=String(app.doc.world.objects.indexOf(o)+1);
      dot.dataset.object=o.id;
      dot.title=o.name;
      dot.setAttribute('aria-label',o.name+'，选择并拖动物件');
      dot.setAttribute('aria-pressed',String(o===app.objects.current()));
      dot.style.left=(50 + (p[0]-rect.x)/rect.scale/3.2)+'%';
      dot.style.top=(50 + (p[2]-rect.z)/rect.scale/1.4)+'%';
      dot.onclick=e=>{if(e.detail===0)app.objects.select(o.id)};
      map.append(dot);
    }
    for (const [i, actor] of actors.entries()) {
      const dot = document.createElement('button');
      dot.type='button';
      dot.textContent=String(i+1);
      dot.title=actor.name;
      dot.dataset.actor=actor.id;
      dot.setAttribute('aria-label',actor.name+'，选择并拖动');
      dot.setAttribute('aria-pressed',String(actor.id===app.doc.active));
      dot.style.left=(50 + (actor.position[0]-rect.x)/rect.scale/3.2)+'%';
      dot.style.top=(50 + (actor.position[2]-rect.z)/rect.scale/1.4)+'%';
      dot.style.setProperty('--yaw',-actor.rotation[1]+'deg');
      dot.onclick=e=>{ if (e.detail===0) select(actor.id); };
      map.append(dot);
    }
  }
  map.onpointerdown = e => {
    const {actor,object}=e.target.dataset;
    if (down || (!actor && !object)) return;
    e.preventDefault();
    if(e.isTrusted!==false)map.setPointerCapture(e.pointerId);
    if (object)app.objects.select(object);
    else if (actor!==app.doc.active)select(actor);
    const item=object?app.objects.current():current();
    down={pointer:e.pointerId,x:e.clientX,z:e.clientY,base:[...item.position],item,object,changed:false};
    if(item.parent)down.toLocal=inverse(anchorPose(item.parent,app.layers)).r;
  };
  map.onpointermove=e=>{
    if (!down || e.pointerId!==down.pointer) return;
    if(!down.changed){
      if(Math.hypot(e.clientX-down.x,e.clientY-down.z)<2)return;
      app.history.record();down.changed=true;
    }
    const dx=(e.clientX-down.x)*rect.scale*320/map.clientWidth;
    const dz=(e.clientY-down.z)*rect.scale*140/map.clientHeight;
    const actor=down.item;
    if(down.object){
      const delta=[Math.round(dx),0,Math.round(dz)];
      const next=add(down.base,down.toLocal?mv(down.toLocal,delta):delta);
      if(next.every(v=>Math.abs(v)<=objectRange))actor.position=next;
      return app.objects.updatePose(true);
    }
    actor.position[0]=clamp(Math.round(down.base[0]+dx),-6000,6000);
    actor.position[2]=clamp(Math.round(down.base[2]+dz),-6000,6000);
    updatePlacement();
    for (const [i, p] of offsets.entries()) p.a.value=p.b.value=actor.position[i];
  };
  function release(){
    if(!down)return;
    down=null;
    plot();
    app.camera.finish();
  }
  map.onpointerup=map.onpointercancel=map.onlostpointercapture=e=>{if(down?.pointer===e.pointerId)release()};
  window.addEventListener('blur',release);
  let offsets=[];
  function sync() {
    labels();
    const scene=app.tab==='scene';
    $('actorScope').hidden=scene;
    $('focus').hidden=scene;
    $('wave').hidden=scene;
    $('download').textContent=scene?'整场 GLB ↓':'导出 GLB ↓';
    $('reset').title='重置当前人物，其他角色不变';
    $('addQuick').disabled=app.doc.actors.length>=ACTOR_LIMIT;
    $('sceneShortcut').textContent=scene?'编辑此人':'多人同框';
    if(!scene)return;
    app.objects.sync();
    $('projectTitle').value=app.doc.title;
    $('actorName').value=current().name;
    for(const b of all('[data-spawn]'))b.disabled=app.doc.actors.length>=ACTOR_LIMIT;
    $('dropActor').disabled=app.doc.actors.length===1;
    $('offsetRows').replaceChildren();
    $('rotationRows').replaceChildren();
    offsets=['左右 X','高低 Y','前后 Z'].map((axis,i) =>
      app.tools.slider('offsetRows',axis,-6000,6000,current().position[i],v=>{
        current().position[i]=v;updatePlacement();
      }));
    for (const [i,axis] of ['俯仰 X','转向 Y','侧倾 Z'].entries()) {
      app.tools.slider('rotationRows',axis,-180,180,current().rotation[i],v=>{
        current().rotation[i]=v;updatePlacement();
      });
    }
    plot();
  }
  $('actorSelect').onchange=event=>select(event.target.value);
  $('actorName').onchange=e=>{
    app.history.record();
    e.target.value=current().name=e.target.value.trim().slice(0,60)||current().name;
    labels();app.objects.syncCarry();plot();app.camera.pins();
  };
  $('projectTitle').onchange=e=>{
    app.history.record();
    e.target.value=app.doc.title=e.target.value.trim().slice(0,60)||'未命名场景';
    $('tag').textContent=app.doc.actors.length+' 人同框  ·  '+app.doc.title;
  };
  function tab(name) { app.layout.switchTab(name);$('sidebar').scrollTop=0; }
  on('sceneShortcut',()=>tab(app.tab==='scene'?'figure':'scene'));
  on('addQuick',()=>tab('scene'));
  on('editActor',()=>tab('figure'));
  on('editClothes',()=>tab('library'));
  on('arrange',()=>revise(()=>arrangeLine(app.doc)));
  on('resetPlacement',()=>revise(()=>{current().position=[0,app.doc.world.ground.y,0];current().rotation=[0,0,0]}));
  on('dropActor',()=>{
    const draft={...app.doc,world:{...app.doc.world}};
    try{removeActive(draft,app.layers)}
    catch(err){return app.tools.note(err.message)}
    revise(()=>{app.doc=draft});
  });
  for (const button of all('[data-spawn]')) button.onclick=()=>revise(()=>addActor(app.doc,button.dataset.spawn));
  return {sync, select, updatePlacement,plot};
}
