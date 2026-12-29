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
    app.layout.switchTab('scene');
    app.camera.frame('scene', 'front');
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
    plot();
    app.camera.repaint();
  }

  const map = $('stageMap');
  let rect, down;
  function plot() {
    const actors = app.doc.actors;
    if (!down) {
      const xs=actors.map(a=>a.position[0]), zs=actors.map(a=>a.position[2]);
      const x=(Math.min(...xs)+Math.max(...xs))/2, z=(Math.min(...zs)+Math.max(...zs))/2;
      rect={x,z,scale:Math.max(7.5,(Math.max(...xs)-Math.min(...xs))/250,(Math.max(...zs)-Math.min(...zs))/80)};
    }
    map.replaceChildren();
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
    const id = e.target.dataset.actor;
    if (!id) return;
    e.preventDefault();
    map.setPointerCapture(e.pointerId);
    if (id !== app.doc.active) select(id);
    app.history.record();
    down={x:e.clientX,z:e.clientY,base:[...current().position]};
  };
  map.onpointermove=e=>{
    if (!down) return;
    const mm = (v) => Math.min(6000, Math.max(-6000, Math.round(v)));
    const actor=current();
    actor.position[0]=mm(down.base[0]+(e.clientX-down.x)*rect.scale*320/map.clientWidth);
    actor.position[2]=mm(down.base[2]+(e.clientY-down.z)*rect.scale*140/map.clientHeight);
    updatePlacement();
    for (const [i, p] of offsets.entries()) p.a.value=p.b.value=actor.position[i];
  };
  map.onpointerup=map.onpointercancel=map.onlostpointercapture=()=>{down=null;plot()};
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
    app.composition.sync();
    app.references.syncGear();
    if(!scene)return;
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
    labels();plot();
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
  on('resetPlacement',()=>revise(()=>{current().position=[0,app.doc.ground.y,0];current().rotation=[0,0,0]}));
  on('dropActor',()=>revise(()=>removeActive(app.doc)));
  for (const button of all('[data-spawn]')) button.onclick=()=>revise(()=>addActor(app.doc,button.dataset.spawn));
  return {sync, select, updatePlacement};
}
