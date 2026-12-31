import { seatActor, standOnStep } from '../project/seating.js';
import { activeActor } from '../project/document.js';
import { $, all, fillList, on } from './dom.js';
import { addObject, carryAnchors, caseHands, landObject, objectLimit, objectPose, objectRange, objectTypes, reparentObject } from '../project/objects.js';
import { at } from '../core/math.js';

export function createObjectPanel(app){
  let selected='',coordinates=[],targetFor='';
  const entries=()=>app.doc.world.objects;
  const current=()=>entries().find(o=>o.id===selected);
  const layer=()=>app.stageLayers.find(l=>l.object?.id===selected);
  function dimensions(o){
    const mm=objectTypes[o.kind].size.map(d=>Math.round(d*o.scale/100));
    $('objectSize').textContent='约 '+mm.join(' × ')+' mm · '+(o.parent?'挂点偏移':'世界坐标');
  }
  function updatePose(fromMap=false){
    const o=current(),live=layer();
    if(live)live.transform=objectPose(o,app.layers);
    if(fromMap)for(const [i,row] of coordinates.entries())row.a.value=row.b.value=display(o.position[i]);
    dimensions(o);
    if(o.parent && app.session.engine(o.parent.actor).settings.caseHands!==caseHands(app.doc,o.parent.actor)){
      return app.camera.request(true);
    }
    app.cast.plot();
    app.camera.request();
  }
  function select(id){
    selected=id;
    sync();app.cast.plot();
  }
  function showHandoff(){
    const o=entries().find(o=>o.parent);
    if(!o)return;
    select(o.id);
    const receiver=app.doc.actors.find(a=>a.id!==o.parent.actor);
    if(receiver)$('carryActor').value=receiver.id;
    $('carryAnchor').value=o.parent.anchor==='Hand_L'?'Hand_R':'Hand_L';
    syncButtons();
    if(globalThis.innerWidth>760)$('objectPanel').scrollIntoView({block:'start'});
  }
  const display=v=>Math.round(v*100)/100;
  const destination=()=>({actor:$('carryActor').value,anchor:$('carryAnchor').value});
  function syncButtons(){
    const p=current()?.parent,target=destination();
    $('objectBind').disabled=p?.actor===target.actor && p.anchor===target.anchor;
    $('objectSnap').textContent=target.anchor==='Belt'?'挂到腰前':'吸附拿起';
  }
  function syncCarry(){
    const o=current();
    if(!o)return;
    const p=o.parent,actors=app.doc.actors;
    const owner=actors.find(a=>a.id===p?.actor);
    $('carryState').textContent=p?'跟随 '+owner.name+' · '+carryAnchors[p.anchor]:'独立物件';
    $('objectRelease').disabled=!p;
    $('objectLand').textContent=p?'放到地面':'落地';
    const key=app.doc.active+'/'+o.id,target=destination();
    const keep=targetFor===key && actors.some(a=>a.id===target.actor);
    fillList('carryActor',Object.fromEntries(actors.map((a,i)=>[a.id,(i+1)+' · '+a.name])),keep?target.actor:app.doc.active);
    fillList('carryAnchor',carryAnchors,keep?target.anchor:p?.anchor||'Hand_R');
    targetFor=key;
    syncButtons();
  }
  $('carryActor').onchange=$('carryAnchor').onchange=syncButtons;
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
    $('benchSeats').hidden=o.kind!=='bench'||!o.visible||!!o.parent;
    $('stepLevels').hidden=o.kind!=='steps'||!o.visible||!!o.parent;
    $('objectZoom').disabled=$('objectLand').disabled=!o.visible;
    $('objectCopy').disabled=list.length>=objectLimit;
    syncCarry();
    dimensions(o);
    $('objectRows').replaceChildren();
    const slider=(name,limit,key,i)=>app.tools.slider('objectRows',name,-limit,limit,display(o[key][i]),v=>{
      o[key][i]=v;updatePose();
    });
    const axes=o.parent?['偏移 X','偏移 Y','偏移 Z']:['左右 X','高低 Y','前后 Z'];
    coordinates=axes.map((name,i)=>slider(name,objectRange,'position',i));
    ['俯仰 X','转向 Y','侧倾 Z'].forEach((name,i)=>slider(name,180,'rotation',i));
    app.tools.slider('objectRows','比例 %',10,400,o.scale,v=>{o.scale=v;updatePose()});
  }
  function change(fn){
    app.history.record();fn();
    app.camera.rebuild();
  }
  function spawn(kind,copy){
    if(entries().length>=objectLimit)return;
    const draft={...app.doc,world:{...app.doc.world,objects:[...entries()]}};
    let next;
    try{next=addObject(draft,kind,copy,app.layers)}
    catch(err){return app.tools.note(err.message)}
    change(()=>{entries().push(next);selected=next.id});
    app.camera.frame('scene',app.angle||'iso');
  }
  function transfer(target,snap=false,land=false){
    const o=current();
    let next;
    try{
      next=reparentObject(o,target,app.layers,snap);
      if(land)landObject(app.doc,next,layer().model);
    }catch(err){return app.tools.note(err.message)}
    change(()=>{entries()[entries().indexOf(o)]=next});
    app.tools.note(land?'已放到地面':!target?'已原位放下':(snap?'已吸附 · ':'已原位交接 · ')+$('carryState').textContent);
  }
  for(const btn of all('[data-create]'))btn.onclick=()=>spawn(btn.dataset.create);
  $('objectChoice').onchange=e=>select(e.target.value);
  $('objectVisible').onchange=e=>change(()=>current().visible=e.target.checked);
  $('objectName').onchange=e=>change(()=>current().name=e.target.value.trim().slice(0,60)||current().name);
  $('objectColor').onchange=e=>change(()=>current().color=e.target.value);
  on('objectBind',()=>transfer(destination()));
  on('objectSnap',()=>transfer(destination(),true));
  on('objectRelease',()=>transfer(null));
  on('objectLand',()=>transfer(null,false,true));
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
  for(const b of all('[data-step]'))b.onclick=()=>{
    try{
      const actor=activeActor(app.doc),candidate={...actor,position:[...actor.position],rotation:[...actor.rotation]};
      standOnStep(candidate,current(),Number(b.dataset.step));
      change(()=>Object.assign(actor,candidate));
      app.tools.note(actor.name+' 已站上台阶');
    }catch(err){app.tools.note(err.message)}
  };
  on('objectZoom',()=>{
    const o=current(),r=app.renderer,[w,h,d]=objectTypes[o.kind].size;
    const size=Math.hypot(w,h,d)*o.scale*.013*Math.max(1,r.cv.clientHeight/Math.max(1,r.cv.clientWidth));
    r.setCamera(.55,.32,size,at(layer().transform,[0,h/2,0]));
    app.angle='';app.camera.repaint();
  });
  return {sync,syncCarry,select,current,updatePose,showHandoff};
}
