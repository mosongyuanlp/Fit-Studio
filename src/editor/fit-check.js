import { inspectFit } from '../geometry/intersections.js';
import { pointOccluded, screenPoint } from '../actors/handles.js';
import { at, sub, world } from '../core/math.js';
import { $, fillList, on } from './dom.js';

export function createFitCheck(app){
  let host,source,scope,hits=[],shown=[],index=0;
  const current=()=>app.tab==='hair'||app.tab==='gear';
  function clear(message='按当前人物和显示范围检查发束、衣物、带具、软管与挂件。'){
    source=null;hits=[];shown=[];index=0;
    $('fitResult').hidden=true;
    $('fitReport').textContent=message;
    $('fitScan').textContent='检查穿插';
  }
  function sync(){
    if(!current())return;
    const slot=$(app.tab==='hair'?'hairScan':'gearScan');
    if(slot!==host){slot.append($('fitCheck'));host=slot}
    if(source && (source!==app.engine.nodes||scope!==app.tools.viewScope()))clear('模型或显示范围已变，请重新检查。');
  }
  function filter(){
    const ignore=$('fitIgnoreContact').checked;
    const key=$('fitGroup').value;
    shown=hits.filter(h=>(!ignore||!h.contact)&&(!key||key==='all'||h.kind===key));
    index=0;
    const empty=!shown.length;
    $('fitPair').disabled=$('fitPrev').disabled=$('fitLocate').disabled=$('fitNext').disabled=empty;
    if(empty){
      fillList('fitPair',{},'');
      $('fitReport').textContent='已跳过 '+hits.length+' 处浅层贴合，未见明显穿插。';
      app.camera.pins();return;
    }
    fillList('fitPair',Object.fromEntries(shown.map((h,i)=>[i,(i+1)+' · '+h.label+(h.contact?'（贴合）':'')])),'0');
    const pairs=new Set(shown.map(h=>h.pair)).size;
    const contacts=shown.filter(h=>h.contact).length;
    $('fitReport').textContent='共 '+pairs+' 组部件、'+shown.length+' 处交叉'+(contacts?'（含 '+contacts+' 处贴合）':'')+'。虚线圈在后侧。';
    app.camera.pins();
  }
  function updateGroups(preferredKey){
    const ignore=$('fitIgnoreContact').checked;
    const active=ignore?hits.filter(h=>!h.contact):hits;
    const groups={all:'全部'};
    for(const [k,v] of Object.entries({hair:'发丝',hose:'软管',strap:'带具',extra:'挂件'})){
      const n=active.filter(h=>h.kind===k).length;
      if(n)groups[k]=v+' '+n;
    }
    fillList('fitGroup',groups,Object.hasOwn(groups,preferredKey)?preferredKey:'all');
    filter();
  }
  function scan(){
    scope=app.tools.viewScope();
    source=app.engine.nodes;
    const before=shown[index]?.label;
    hits=inspectFit(app.engine,scope);
    $('fitScan').textContent='重新检查';
    $('fitResult').hidden=!hits.length;
    if(!hits.length){
      shown=[];$('fitReport').textContent=scope==='body' && app.tools.hasGear()
        ?'人物范围未见表面交叉。恢复穿戴后可检查带具和软管。'
        :'当前范围未找到表面交叉。请结合侧视检查，也可能存在完全包裹的部件。';
      app.camera.pins();return;
    }
    updateGroups($('fitGroup').value);
    const found=shown.findIndex(h=>h.label===before);
    if(found>0){index=found;$('fitPair').value=String(index);app.camera.pins()}
  }
  function locate(){
    const hit=shown[index];
    if(!hit||source!==app.engine.nodes)return;
    const p=hit.point,skull=app.engine.roots.skull;
    const center=skull?world(skull).p:[0,0,0];
    const d=sub(p,center),above=d[1]>-155;
    const bodyRef=app.engine.roots.body?.Pelvis?world(app.engine.roots.body.Pelvis).p:center;
    const yaw=above?Math.atan2(d[0],d[2]):Math.atan2(p[0]-bodyRef[0],p[2]-bodyRef[2]);
    const pitch=above?Math.atan2(d[1],Math.hypot(d[0],d[2]))*.68:.14;
    app.focus='all';app.angle='';app.profileView=false;
    app.renderer.setCamera(yaw,pitch,above?210:360,[...p]);
    if(hit.kind==='hair'&&app.tab==='hair'){
      const candidates=Object.values(app.engine.roots.hairPoints||{}).filter(q=>q.node.name===hit.names[0]);
      const distance=q=>Math.hypot(...sub(at(world(q.node),q.local),p));
      const nearest=candidates.sort((a,b)=>distance(a)-distance(b))[0];
      if(nearest)app.hairEdit.select(nearest.id);
    }
    app.layout.refresh();app.camera.repaint();
  }
  function step(i){
    if(!shown.length)return;
    index=(i+shown.length)%shown.length;
    $('fitPair').value=String(index);locate();
  }
  function pins(){
    if(!current())return;
    sync();
    const h=shown[index];
    if(!h)return;
    const layer=app.layers?.[0];
    const p=screenPoint(app.renderer,h.point);
    if(p){
      const behind=pointOccluded(app.renderer,layer,h.point,p);
      const marker=document.createElement('i');
      marker.className='fitMarker'+(behind?' far':'');
      marker.dataset.crossing=h.label;
      if(behind)marker.dataset.occluded='true';
      marker.style.left=p.x+'px';marker.style.top=p.y+'px';
      $('pins').append(marker);
    }
    for(const sib of shown){
      if(sib===h||sib.names[0]!==h.names[0]||sib.names[1]!==h.names[1])continue;
      const sp=screenPoint(app.renderer,sib.point);
      if(!sp)continue;
      const sb=pointOccluded(app.renderer,layer,sib.point,sp);
      const dot=document.createElement('i');
      dot.className='fitMarker sibling'+(sb?' far':'');
      dot.dataset.siblingRegion=String(sib.region);
      dot.style.left=sp.x+'px';dot.style.top=sp.y+'px';
      $('pins').append(dot);
    }
  }
  on('fitScan',scan);on('fitLocate',locate);
  on('fitPrev',()=>step(index-1));on('fitNext',()=>step(index+1));
  on('fitClear',()=>{clear();app.camera.pins()});
  $('fitGroup').onchange=filter;
  $('fitIgnoreContact').onchange=()=>updateGroups($('fitGroup').value);
  $('fitPair').onchange=()=>step(Number($('fitPair').value));
  return {sync,pins,scan};
}
