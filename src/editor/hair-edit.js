import { O, add, at, inv3, mul, mv, sub, world } from '../core/math.js';
import { placePins, screenPoint } from '../actors/handles.js';
import { setHairPoint } from '../actors/hair-points.js';
import { $, fillList, on } from './dom.js';

export function createHairEdit(app){
  let enabled=true,id='fringeL',sliders=[];
  const points=()=>app.engine.roots.hairPoints||{};
  const visible=()=>enabled && !app.hDrag && app.tab==='hair' && app.tools.viewScope()!=='gear' && !app.compose?.isOpen();
  const value=()=>app.state.hair.points?.[id]||O;
  function sync(){
    const list=Object.values(points());
    $('hairEdit').hidden=!list.length;
    $('hairDots').checked=enabled && !app.hDrag;
    $('hairOptions').hidden=!$('hairDots').checked;
    if(!list.length)return;
    if(!points()[id])id='fringeL';
    fillList('hairKnot',Object.fromEntries(list.map(p=>[p.id,p.label])),id);
    const {limit}=points()[id];
    $('knotRows').replaceChildren();
    sliders=value().map((v,i)=>app.tools.slider('knotRows',['横移 X','升降 Y','前后 Z'][i],-limit,limit,v,x=>{
      const next=[...value()];next[i]=x;
      setHairPoint(app.state.hair,id,next);
    }));
  }
  function show(flag){
    enabled=flag;
    if(flag)app.hDrag=$('hpin').checked=false;
    sync();app.camera.pins();
  }
  function select(key){
    if(!points()[key])return;
    id=key;
    show(true);
  }
  $('hairDots').onchange=()=>show($('hairDots').checked);
  $('hairKnot').onchange=()=>select($('hairKnot').value);
  on('knotReset',()=>{
    if(!app.state.hair.points?.[id])return;
    app.history.record();setHairPoint(app.state.hair,id,O);app.camera.rebuild();
  });
  on('knotsReset',()=>{
    if(!app.state.hair.points)return;
    app.history.record();delete app.state.hair.points;app.camera.rebuild();
  });
  function pins(){
    if(!visible()||!app.engine.roots.hairPoints)return;
    const center=screenPoint(app.renderer,world(app.engine.roots.skull).p);
    const projected=[];
    for(const p of Object.values(points())){
      const pos=screenPoint(app.renderer,at(world(p.node),p.local));
      if(pos)projected.push({...pos,id:p.id,behind:center && pos.z<center.z-12});
    }
    for(const p of placePins(app.renderer,projected)){
      const point=points()[p.id],selected=id===p.id,dx=p.left-p.x,dy=p.top-p.y;
      if(Math.hypot(dx,dy)>1){
        const line=document.createElement('i');line.className='pivotStem';
        Object.assign(line.style,{left:p.x+'px',top:p.y+'px',width:Math.hypot(dx,dy)+'px',
          transform:'rotate('+Math.atan2(dy,dx)+'rad)'});
        $('pins').append(line);
      }
      const el=document.createElement('button');
      el.type='button';el.dataset.knot=p.id;
      el.className='jointPin hairDot'+(p.behind?' far':'')+(selected?' selected':'')+
        (p.left>app.renderer.cv.clientWidth-130?' flip':'');
      el.dataset.caption=point.label;
      el.setAttribute('aria-label','微调'+point.label);
      el.setAttribute('aria-pressed',String(selected));
      Object.assign(el.style,{left:p.left+'px',top:p.top+'px'});
      el.onclick=e=>{if(!e?.detail)select(p.id)};
      $('pins').append(el);
    }
  }
  function begin(key,e){
    if(!visible()||!points()[key])return;
    select(key);
    const p=points()[key],t=world(p.node),inv=inv3(t.r);
    const pos=screenPoint(app.renderer,at(t,p.local));
    if(!pos)return;
    const [right,up]=app.renderer.camera(),gain=(e.shiftKey ? .2 : 1)/pos.scale;
    const base=[...value()],h=app.state.hair,cut=h.style;
    let recorded=false;
    return (dx,dy)=>{
      if(!visible()||id!==key||h!==app.state.hair||cut!==h.style||!points()[key])return;
      if(!recorded && Math.hypot(dx,dy)<2)return;
      if(!recorded){app.history.record();recorded=true}
      const delta=mv(inv,mul(sub(mul(right,dx),mul(up,dy)),gain));
      setHairPoint(h,id,add(base,delta));
      sliders.forEach(({a,b},i)=>a.value=b.value=value()[i]);
      app.tools.requestBuild();
    };
  }
  return {sync,pins,begin,show,select};
}
