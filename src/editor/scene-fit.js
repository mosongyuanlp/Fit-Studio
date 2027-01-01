import { inspectScene } from '../geometry/intersections.js';
import { pointOccluded, screenPoint } from '../actors/handles.js';
import { $, fillList, on } from './dom.js';

const kinds={actors:'人物互穿',held:'手持道具',mixed:'人物与物件',object:'物件之间'};
const hitKey=h=>(h.pairKey||h.pair)+'#'+h.region;
const partNames=h=>h.sides.map(s=>s.label).join(' × ');
function locationLabel(h,i){
  return (i+1)+' · '+(h.enclosed?'完全包裹 · ':'')+partNames(h.active)+(h.contact?'（贴合）':'')+'　'+h.label;
}

function partOptions(group){
  const counts=new Map();
  for(const {matches} of group){
    // Each part counts once per region, even if it occurs in several pairs.
    const seen=new Set();
    for(const {sides} of matches)for(const side of sides){
      if(seen.has(side.key))continue;
      seen.add(side.key);
      const entry=counts.get(side.key);
      if(entry)entry.count++;
      else counts.set(side.key,{...side,count:1});
    }
  }
  const options={all:'全部部位 '+group.length};
  for(const {key,label,count} of counts.values())options[key]=label+' '+count;
  return options;
}

export function createSceneFit(app){
  let source=null,moves='',hits=[],shown=[],index=0,priorView=null,ghostOn=false;
  const current=()=>app.tab==='scene';
  function signature(){
    return JSON.stringify(app.stageLayers.filter(l=>!l.ground)
      .map(l=>[l.actor?.name||l.object?.name,l.object?.position,l.object?.parent,l.transform.p,l.transform.r]));
  }
  function selectedMove(){
    return shown[index]?.moves.find(m=>m.id===$('sceneFitMove').value);
  }
  function describeMove(){
    const move=selectedMove();
    $('sceneFitApply').disabled=!move;
    $('sceneFitPreview').disabled=!move;
    $('sceneFitMoveNote').textContent=move?'只移动「'+move.name+'」，沿 '+(move.axis===2?'Z':'X')+' 轴'+
      (move.delta>0?'正':'负')+'方向移动 '+Math.abs(move.delta)+' mm。保持高度和朝向，其他物件与人物留在原位。半透明轮廓是拟移动位置，采纳前不改项目。':'';
  }
  function ghostLayer(){
    if(!current()||$('sceneFitMovePanel').hidden||!$('sceneFitPreview').checked)return null;
    const move=selectedMove();
    if(!move)return null;
    const layer=app.stageLayers.find(l=>l.object?.id===move.id&&!l.object.parent);
    if(!layer)return null;
    const p=[...layer.transform.p];
    p[move.axis]+=move.delta;
    return {kind:'object',ghost:true,object:layer.object,model:layer.model,transform:{p,r:layer.transform.r}};
  }
  function showGhost(){
    if(!current()||!app.stageLayers)return;
    const ghost=ghostLayer();
    if(!ghost&&!ghostOn)return;
    if(app.stageLayers.some(l=>!l.model?.mats))return;
    ghostOn=!!ghost;
    app.renderer.upload(ghost?[...app.stageLayers,ghost]:app.stageLayers);
    app.camera.repaint();
  }
  function refreshPreview(){
    describeMove();
    showGhost();
  }
  function detail(){
    const h=shown[index];
    const active=h?.active;
    $('sceneFitDetail').hidden=!h;
    $('sceneFitOwners').textContent=h?h.label:'';
    $('sceneFitNodes').textContent=active?partNames(active)+'　模型节点 '+active.parts:'';
    const others=h?h.matches.filter(m=>m!==active).map(partNames):[];
    $('sceneFitOthers').hidden=!others.length;
    $('sceneFitOthers').textContent=others.length?'同处还有 '+others.join('、'):'';
    $('sceneFitPair').title=h?partNames(active)+'　'+h.label:'';
    const choices=h?.choices||[];
    $('sceneFitMatchRow').hidden=choices.length<2;
    const options=choices.map((m,i)=>[i,(i+1)+'/'+choices.length+' · '+partNames(m)]);
    fillList('sceneFitMatch',Object.fromEntries(options),h?String(choices.indexOf(active)):'');
    $('sceneFitInside').hidden=!h?.enclosed;
    $('sceneFitInside').textContent=h?.enclosed?'「'+h.enclosedName+'」完全位于「'+h.containerName+'」内部。红圈标在被包裹物体的中心。':'';
    const proposals=h?.moves||[];
    $('sceneFitMovePanel').hidden=!proposals.length;
    if(!proposals.length)$('sceneFitPreview').checked=true;
    const preferred=selectedMove()||proposals[0];
    fillList('sceneFitMove',Object.fromEntries(proposals.map(m=>[m.id,m.name])),preferred?.id||'');
    describeMove();
  }
  function clear(message='检查人物、道具和物件之间的表面互穿与完全包裹。地面不参与检查。'){
    source=null;moves='';hits=[];shown=[];index=0;priorView=null;
    $('sceneFitResult').hidden=true;
    for(const id of ['sceneFitGroup','sceneFitPart','sceneFitPair'])fillList(id,{},'');
    detail();
    $('sceneFitPreview').checked=true;
    $('sceneFitBack').hidden=true;
    $('sceneFitReport').textContent=message;
    $('sceneFitScan').textContent='检查互穿';
    showGhost();
  }
  function sync(){
    if(!current())return;
    if(source && (source!==app.stageLayers || moves!==signature()))clear('场景或姿势已变，请重新检查。');
  }
  function filter(){
    const before=shown[index];
    const ignore=$('sceneFitIgnore').checked;
    const key=$('sceneFitGroup').value;
    const group=hits.filter(h=>(!ignore||!h.contact)&&(!key||key==='all'||h.kind===key));
    const parts=partOptions(group);
    const part=$('sceneFitPart').value;
    const selected=Object.hasOwn(parts,part)?part:'all';
    fillList('sceneFitPart',parts,selected);
    $('sceneFitPart').disabled=!group.length;
    shown=[];
    index=0;
    for(const hit of group){
      const choices=selected==='all'?hit.matches:hit.matches.filter(m=>m.sides.some(s=>s.key===selected));
      if(!choices.length)continue;
      let active=choices[0];
      if(before&&hitKey(hit)===hitKey(before)){
        index=shown.length;
        active=choices.find(m=>m.sides.every((s,i)=>s.key===before.active.sides[i].key))||active;
      }
      shown.push({...hit,choices,active});
    }
    detail();
    const empty=!shown.length;
    $('sceneFitPair').disabled=$('sceneFitPrev').disabled=$('sceneFitLocate').disabled=$('sceneFitNext').disabled=empty;
    if(empty){
      fillList('sceneFitPair',{},'');
      const skipped=ignore?hits.filter(h=>h.contact).length:0;
      $('sceneFitReport').textContent=hits.length
        ?(skipped?'已跳过 '+skipped+' 处浅层贴合，当前筛选下没有互穿。':'当前筛选下没有互穿，可切换类型或点「全部」。')
        :'未发现表面互穿或完全包裹。凹面、开口或极浅的重叠可能漏检。';
      app.camera.pins();return;
    }
    const locations=shown.map((h,i)=>[i,locationLabel(h,i)]);
    fillList('sceneFitPair',Object.fromEntries(locations),String(index));
    const pairs=new Set(shown.map(h=>h.pairKey||h.pair)).size;
    const contacts=shown.filter(h=>h.contact).length;
    const inside=shown.filter(h=>h.enclosed).length;
    const notes=[inside&&inside+' 处完全包裹',contacts&&contacts+' 处贴合'].filter(Boolean);
    $('sceneFitReport').textContent='共 '+pairs+' 组、'+shown.length+' 处互穿'+(notes.length?'（含 '+notes.join('、')+'）':'')+'。点「定位互穿点」可转到附近查看。';
    app.camera.pins();
    showGhost();
  }
  function updateGroups(preferredKey){
    const active=$('sceneFitIgnore').checked?hits.filter(h=>!h.contact):hits;
    const groups={all:'全部'};
    for(const [k,label] of Object.entries(kinds)){
      const n=active.filter(h=>h.kind===k).length;
      if(n)groups[k]=label+' '+n;
    }
    fillList('sceneFitGroup',groups,Object.hasOwn(groups,preferredKey)?preferredKey:'all');
    filter();
  }
  function scan(){
    app.camera.flush();
    sync();
    source=app.stageLayers;moves=signature();
    hits=inspectScene(app.stageLayers);
    $('sceneFitScan').textContent='重新检查';
    $('sceneFitResult').hidden=!hits.length;
    if(!hits.length){
      priorView=null;$('sceneFitBack').hidden=true;
    }
    updateGroups($('sceneFitGroup').value);
    showGhost();
  }
  function applyMove(){
    app.camera.flush();
    sync();
    const move=selectedMove();
    if(!current()||!move)return;
    const object=app.doc.world.objects.find(o=>o.id===move.id&&o.visible&&!o.parent);
    if(!object)return;
    app.history.record();
    object.position[move.axis]+=move.delta;
    if(priorView)app.compose.restoreViewport(priorView);
    app.camera.rebuild();
    app.objects.select(object.id);
    scan();
    app.tools.note('「'+move.name+'」已移动 '+Math.abs(move.delta)+' mm 并重新检查，可一步撤销');
  }
  function locate(){
    app.camera.flush();
    sync();
    const hit=shown[index];
    if(!hit||source!==app.stageLayers)return;
    const view=app.renderer.viewState;
    if(!priorView){priorView=app.compose.viewport();$('sceneFitBack').hidden=false;}
    app.angle='';
    view.target=[...hit.active.point];
    view.span=Math.min(view.span,480);
    app.layout.refresh();app.camera.repaint();
    if(view.focus)app.tools.note('已保留原对焦偏移（'+view.focus+' mm），可点「返回原视角」还原机位');
  }
  function step(i){
    if(!shown.length)return;
    index=(i+shown.length)%shown.length;
    $('sceneFitPair').value=String(index);detail();locate();
  }
  function pins(){
    if(!current())return;
    sync();
    const h=shown[index];
    if(!h)return;
    const p=screenPoint(app.renderer,h.active.point);
    if(p){
      const actorId=h.kinds?.[0]==='actor'?h.names[0]:h.kinds?.[1]==='actor'?h.names[1]:'';
      const layer=actorId?app.layers.find(l=>l.actor?.id===actorId):null;
      const behind=layer?pointOccluded(app.renderer,layer,h.active.point,p):false;
      const marker=document.createElement('i');
      marker.className='fitMarker'+(behind?' far':'');
      marker.dataset.crossing=h.label;
      if(behind)marker.dataset.occluded='true';
      marker.style.left=p.x+'px';marker.style.top=p.y+'px';
      $('pins').append(marker);
    }
    const activePair=h.pairKey||h.pair;
    for(const sib of shown){
      if(sib===h||(sib.pairKey||sib.pair)!==activePair)continue;
      const sp=screenPoint(app.renderer,sib.active.point);
      if(!sp)continue;
      const dot=document.createElement('i');
      dot.className='fitMarker sibling';
      dot.dataset.siblingRegion=String(sib.region);
      dot.style.left=sp.x+'px';dot.style.top=sp.y+'px';
      $('pins').append(dot);
    }
  }
  on('sceneFitScan',scan);on('sceneFitLocate',locate);
  on('sceneFitApply',applyMove);
  $('sceneFitMove').onchange=refreshPreview;
  $('sceneFitPreview').onchange=refreshPreview;
  on('sceneFitBack',()=>{
    if(!priorView)return;
    app.compose.restoreViewport(priorView);
    priorView=null;$('sceneFitBack').hidden=true;
    app.layout.refresh();app.camera.repaint();
  });
  on('sceneFitPrev',()=>step(index-1));on('sceneFitNext',()=>step(index+1));
  on('sceneFitClear',()=>{clear();app.camera.pins()});
  $('sceneFitGroup').onchange=filter;
  $('sceneFitPart').onchange=filter;
  $('sceneFitIgnore').onchange=()=>updateGroups($('sceneFitGroup').value);
  $('sceneFitPair').onchange=()=>step(Number($('sceneFitPair').value));
  $('sceneFitMatch').onchange=()=>{
    const h=shown[index],match=h?.choices[Number($('sceneFitMatch').value)];
    if(!match)return;
    h.active=match;
    $('sceneFitPair').options[index].textContent=locationLabel(h,index);
    detail();locate();
  };
  function showExample(zoom=true){
    scan();if(zoom)locate();
    if(globalThis.innerWidth>760)$('sceneFitSection').scrollIntoView({block:'center'});
  }
  return {sync,pins,scan,showExample,ghostLayer};
}
