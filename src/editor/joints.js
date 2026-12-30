import { jointHandles, makeRotation } from '../actors/handles.js';
import { jointNames, preset } from '../actors/poses.js';
import { $, fillList } from './dom.js';

export function createJointControls(app){
  const enabled={pose:true,scene:false};
  const angles=()=>app.state.joints[app.jointId] || preset(app.state.stance,app.state.side)[app.jointId];
  const showing=()=>enabled[app.tab] && !app.compose?.isOpen() &&
    (app.tab==='scene'||app.tools.viewScope()!=='gear');
  let sliders=[],host=null;
  function sync(){
    if(!Object.hasOwn(enabled,app.tab))return;
    const slot=$(app.tab==='scene'?'sceneJoints':'poseJoints');
    if(slot!==host){slot.append($('jointPanel'));host=slot}
    $('jointVisible').checked=enabled[app.tab];
    $('jointOptions').hidden=!enabled[app.tab];
    $('jointDetails').hidden=app.tab==='scene'&&!enabled.scene;
    fillList('joint',jointNames,app.jointId);
    const origin=angles();
    $('jrot').replaceChildren();
    sliders=origin.map((v,i)=>app.tools.slider('jrot',['X 屈伸','Y 转动','Z 侧摆'][i],-180,180,v,
      x=>(app.state.joints[app.jointId]??=[...origin])[i]=x));
  }
  function select(id){
    if(!Object.hasOwn(jointNames,id))return;
    app.jointId=id;sync();app.camera.pins();
  }
  $('joint').onchange=()=>select($('joint').value);
  function show(visible){
    enabled[app.tab]=visible;
    sync();app.camera.pins();
  }
  $('jointVisible').onchange=()=>show($('jointVisible').checked);
  function pins(){
    if(!showing())return;
    const box=$('pins');
    for(const p of jointHandles(app.renderer,app.layers,app.doc.active)){
      const dx=p.left-p.x,dy=p.top-p.y;
      if(Math.hypot(dx,dy)>1){
        const line=document.createElement('i');
        line.className='pivotStem';
        Object.assign(line.style,{left:p.x+'px',top:p.y+'px',width:Math.hypot(dx,dy)+'px',
          transform:'rotate('+Math.atan2(dy,dx)+'rad)'});
        box.append(line);
      }
      const btn=document.createElement('button');
      const chosen=p.id===app.jointId;
      btn.type='button';btn.dataset.joint=p.id;
      btn.className='jointPin'+(p.behind?' far':'')+(chosen?' selected':'');
      btn.style.left=p.left+'px';btn.style.top=p.top+'px';
      btn.setAttribute('aria-label',jointNames[p.id]+(p.behind?' · 后方':''));
      btn.setAttribute('aria-pressed',String(chosen));
      btn.dataset.caption=jointNames[p.id]+(chosen?'  '+angles().map(a=>Math.round(a)+'°').join('  '):'');
      if(p.left>app.renderer.cv.clientWidth-150)btn.className+=' flip';
      btn.onclick=e=>{if(!e?.detail)select(p.id)};
      box.append(btn);
    }
  }
  function begin(id,e){
    if(!showing() || !Object.hasOwn(jointNames,id))return;
    const layer=app.layers.find(l=>l.actor.id===app.doc.active);
    if(!layer?.model.roots.body?.[id])return;
    select(id);
    const mode=$('jointAxis').value||'screen';
    const speed=(Number($('jointSpeed').value)||.6)*(e.shiftKey ? .25 : 1);
    const compute=makeRotation(app.renderer,layer,id,angles(),mode,speed);
    const actor=layer.actor;
    let recorded=false;
    return (dx,dy)=>{
      if(app.doc.active!==actor.id||actor.state!==app.state||app.jointId!==id||!showing())return;
      if(!recorded&&Math.hypot(dx,dy)<3)return;
      const next=compute(dx,dy);
      if(next.every((a,i)=>a===angles()[i]))return;
      if(!recorded){app.history.record();recorded=true}
      app.state.joints[id]=next;
      for(const [i,s] of sliders.entries())s.a.value=s.b.value=next[i];
      app.tools.requestBuild();
    };
  }
  return {sync,pins,begin,show};
}
