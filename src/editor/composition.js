import { $, all, on, fillList, uiButton } from './dom.js';
import { activeActor } from '../project/document.js';
import { cameraOf, recordShot, defaultWorld, groundLimits, formats, aspectRatio } from '../project/world.js';
import { deg, clamp } from '../core/math.js';
import { createPrintPanel } from './print-panel.js';

export function restoreCamera(app,state) {
  const current=app.renderer.viewState;
  for(const k of Object.keys(current)) delete current[k];
  Object.assign(current,cameraOf(state));
  app.angle='';
  for(const b of all('[data-view]')) b.classList.remove('active');
}

function numeric(parent,label,min,max,step,apply) {
  const l=document.createElement('label'), field=document.createElement('input');
  l.textContent=label;
  Object.assign(field,{type:'number',min,max,step});
  l.append(field); $(parent).append(l);
  field.onchange=()=>{
    const val=field.value===''?NaN:Number(field.value);
    if(Number.isFinite(val)){field.value=clamp(val,min,max);apply(+field.value)}
    else field.value=field.dataset.prior;
  };
  return v=>{
    field.dataset.prior=String(Math.round(v*1000)/1000);
    if(document.activeElement!==field || Number(field.value)!==v) field.value=field.dataset.prior;
  };
}

export function createComposition(app) {
  const isOpen=()=>!$('composition').hidden;
  const group=()=>app.tab==='scene';
  const view=()=>app.renderer.viewState;
  const prints=createPrintPanel(app);
  let selectedId='', pane='shots';
  const fields={}, floorInputs={};
  const bounds={yaw:['水平角 °',-3600,3600],pitch:['俯仰角 °',-90,90],roll:['横滚角 °',-180,180],
    span:['视野高度 mm',32,38000],x:['目标 X',-30000,30000],y:['目标 Y',-30000,30000],z:['目标 Z',-30000,30000]};
  for(const [key,[label,a,b]] of Object.entries(bounds)){
    const axis='xyz'.indexOf(key), angle=['yaw','pitch','roll'].includes(key);
    fields[key]=numeric('cameraFields',label,a,b,angle?.1:1,v=>{
      const camera=cameraOf(view());
      if(axis>=0) camera.target[axis]=v;
      else camera[key]=angle?v*deg:v;
      restoreCamera(app,camera);app.camera.repaint();
    });
  }
  const captions={width:'宽度',depth:'深度',x:'中心 X',z:'中心 Z',y:'高度 Y',yaw:'旋转 °',rough:'粗糙度',metal:'金属度',step:'网格间距 mm'};
  function reviseFloor(patch){
    app.history.record();Object.assign(app.doc.world.ground,patch);
    app.camera.rebuild();
  }
  for(const [key,[a,b]] of Object.entries(groundLimits)){
    floorInputs[key]=numeric('floorFields',captions[key],a,b,b===1?.01:1,n=>reviseFloor({[key]:n}));
  }
  for(const [key,v] of Object.entries(defaultWorld().ground)){
    if(key in groundLimits) continue;
    const field=$('ground_'+key),prop=typeof v==='boolean'?'checked':'value';
    field.onchange=()=>reviseFloor({[key]:field[prop]});
    floorInputs[key]=value=>field[prop]=value;
  }
  on('landActor',()=>{
    app.history.record();
    activeActor(app.doc).position[1]=app.doc.world.ground.y;
    app.camera.rebuild();app.tools.note('已对齐当前人物的脚部基准');
  });
  on('resetFloor',()=>reviseFloor(defaultWorld().ground));
  on('matChalk',()=>reviseFloor({rough:.88,metal:0}));
  on('matSteel',()=>reviseFloor({rough:.25,metal:.79}));
  on('matSatin',()=>reviseFloor({rough:.54,metal:.09}));

  const space=()=>({scope:group()?'both':app.tools.viewScope(),focus:group()?'scene':app.focus});
  function current(){
    const same=s=>s.group===group() && s.scope===space().scope && s.focus===space().focus && JSON.stringify(s.camera)===JSON.stringify(cameraOf(view()));
    return app.doc.shots.find(s=>s.id===selectedId && same(s)) || app.doc.shots.find(same);
  }
  function syncView(){
    const state=view(),stage=$('stage'),gate=$('gate');
    const w=Math.max(1,stage.clientWidth),h=Math.max(1,stage.clientHeight);
    const ratio=aspectRatio(state.aspect,w/h);
    gate.style.width=Math.min(w,h*ratio)+'px';
    gate.style.height=Math.min(h,w/ratio)+'px';
    if(!isOpen()) return;
    for(const [key,set] of Object.entries(fields)){
      const axis='xyz'.indexOf(key);
      set(axis>=0?state.target[axis]:key==='span'?state.span:(state[key]||0)/deg);
    }
    $('shotLabel').textContent=current()?.name || '自由视角';
    $('shotSpace').textContent=group()?'单人取景':'整场取景';
    $('film').value=$('printFilm').value=state.aspect || 'auto';
    $('lens').value=String(state.focal||0);
    if(pane==='prints')prints.dimensions();
  }
  for(const key of ['film','printFilm']){
    fillList(key,formats,'auto');
    $(key).onchange=()=>{view().aspect=$(key).value;app.camera.repaint()};
  }
  $('lens').onchange=()=>{
    const c=view();
    c.focal=Number($('lens').value);
    if(c.oblique)c.oblique=[...c.oblique.slice(0,2),0];
    app.camera.repaint();
  };
  $('thirds').onchange=()=>$('guides').hidden=!$('thirds').checked;
  on('zeroRoll',()=>{view().roll=0;app.camera.repaint()});
  on('fitShot',()=>app.camera.frame(group()?'scene':'full',app.angle||'iso'));
  on('shotSpace',()=>app.layout.switchTab(group()?'library':'scene'));

  function recall(s){
    if(!s)return;
    // Switching cameras never writes to a role or the undo stack.
    if(group()!==s.group || space().focus!==s.focus || space().scope!==s.scope || app.profileView){
      app.tab=s.group?'scene':'library';
      app.focus=s.group?'scene':s.focus;
      app.scope=s.scope;
      app.editing=app.hDrag=app.eDrag=app.profileView=false;
      app.camera.rebuild();
    }
    selectedId=s.id;
    restoreCamera(app,s.camera);
    app.camera.repaint();
  }
  function add(name,camera,scene,frame=space()){
    if(app.doc.shots.length>=12)return app.tools.note('最多保存 12 个机位，请先删除一个');
    app.history.record();
    const s=recordShot(app.doc,name.slice(0,60),camera,scene,frame);
    selectedId=s.id;sync();
  }
  on('storeShot',()=>{
    add($('shotName').value.trim()||'机位 '+(app.doc.shots.length+1),view(),group());
    $('shotName').value='';
  });
  function sync(){
    for(const [key,set] of Object.entries(floorInputs))set(app.doc.world.ground[key]);
    $('shotCount').textContent=app.doc.shots.length+' / 12';
    $('shotList').replaceChildren();
    for(const s of app.doc.shots){
      const box=document.createElement('div'), actions=document.createElement('div');
      uiButton('▶　'+s.name,()=>recall(s),box,'recall');
      const meta=document.createElement('small');
      meta.textContent=(s.group?'整场':'单人')+'　'+(formats[s.camera.aspect]||'跟随窗口')+'　'+(s.camera.focal?s.camera.focal+' mm':'正交');
      box.append(meta);
      actions.className='row';
      uiButton('更新',()=>{app.history.record();s.camera=cameraOf(view());s.group=group();Object.assign(s,space());selectedId=s.id;sync()},actions);
      uiButton('改名',()=>{
        const name=prompt('机位名称',s.name)?.trim().slice(0,60);
        if(!name||name===s.name)return;
        app.history.record();s.name=name;sync();
      },actions);
      uiButton('复制',()=>add(s.name.slice(0,44)+' 副本',s.camera,s.group,s),actions);
      uiButton('删除',()=>{
        app.history.record();app.doc.shots=app.doc.shots.filter(v=>v.id!==s.id);
        if(selectedId===s.id) selectedId='';
        sync();
      },actions);
      box.append(actions);$('shotList').append(box);
    }
    if(isOpen() && pane==='prints')prints.sync();
    syncView();
  }
  function open(key='shots'){
    pane=key;
    $('composition').hidden=false;$('editPanels').hidden=true;
    $('composeOpen').classList.add('active');
    for(const tab of all('[data-pane]')){
      const active=tab.dataset.pane===key;
      $(tab.dataset.pane).hidden=!active;
      tab.classList.toggle('active',active);
    }
    $('sidebar').scrollTop=0;sync();app.camera.pins();
  }
  function close(){
    $('composition').hidden=true;$('editPanels').hidden=false;
    $('composeOpen').classList.remove('active');
    $('sidebar').scrollTop=0;
    if(app.layers)app.camera.pins();
  }
  close();
  for(const tab of all('[data-pane]'))tab.onclick=()=>open(tab.dataset.pane);
  on('composeOpen',()=>isOpen()?close():open());
  on('picture',()=>open('prints'));on('closeComposition',close);
  return {syncView,sync,isOpen,open,close,recall,current,prints};
}
