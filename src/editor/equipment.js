import { $, all, on, uiButton } from './dom.js';
import { O, atan2, inverse, max, min, mv, norm, world, xf } from '../core/math.js';
import { boundsOf } from '../render/framing.js';
import { legacyKit } from '../equipment/catalog.js';
import { gasMasks } from '../equipment/standard.js';
import { itemsById, parameterValue, setMaskColor } from '../equipment/registry.js';
import { chinLimits, initialChin } from '../core/defaults.js';
import { inspectionParts, setSeparation, spreadParts } from '../equipment/inspection.js';

function createGear(app) {
  const divator=itemsById['mask.divator'];
  const frame=$('divatorFrame');
  function maskPanel(base){
    const visible=base==='divator',gas=gasMasks.includes(base);
    for(const id of ['divatorDyes','divatorGrey','divatorHeading'])$(id).hidden=!visible;
    $('quickPromask').hidden=visible||gas;
    $('palette').hidden=!app.tools.proNow()&&!visible&&!gas;
    $('gasHeading').hidden=$('gasDyes').hidden=!gas;
    if(gas){
      const rec=itemsById['mask.'+base];
      $('gasModel').textContent=rec.name.replace(' 防毒面具','')+' · 面体';
      for(const part of ['Lens','Can'])$('gas'+part).value=parameterValue(app.state,rec,'kit.'+base+part);
      $('gasShow').checked=parameterValue(app.state,rec,'kit.showCanister');
    }
    if(visible)frame.value=parameterValue(app.state,divator,'kit.divatorFrame');
  }
  frame.onpointerdown=app.history.record;
  frame.onkeydown=e=>{if(e.key==='Enter'||e.key===' ')app.history.record()};
  for(const part of ['Lens','Can']){
    const input=$('gas'+part);
    input.onpointerdown=app.history.record;
    input.onkeydown=frame.onkeydown;
    input.oninput=()=>{
      const base=itemsById['mask.'+app.state.kit.mask].model.base;
      if(!gasMasks.includes(base))return;
      app.state.kit[base+part]=input.value;
      app.tools.requestBuild();
    };
  }
  $('gasShow').onchange=()=>{
    app.history.record();
    app.state.kit.showCanister=$('gasShow').checked;
    app.camera.rebuild();
  };
  on('gasReset',()=>{
    const base=itemsById['mask.'+app.state.kit.mask].model.base;
    app.history.record();
    for(const part of ['Body','Lens','Can'])delete app.state.kit[base+part];
    app.camera.rebuild();
  });
  frame.oninput=()=>{
    app.state.kit.divatorFrame=frame.value;
    app.tools.requestBuild();
  };
  on('resetDivatorFrame',()=>{
    app.history.record();
    delete app.state.kit.divatorFrame;
    app.camera.rebuild();
  });
  function sizeSliders() {
    $('glassBox').replaceChildren();
    $('sizing').replaceChildren();
    let s = (title, key, l, h, unit = '', box = 'sizing') => app.tools.slider(box, title, l, h, app.state[key], x => app.state[key] = x, unit);
    if (app.tools.hasFace()) {
      s('镜片不透明度', 'glass', 4, 75, '%', 'glassBox');
      s('面罩宽', 'fitX', 75, 130, '%');
      s('面罩高', 'fitY', 75, 130, '%');
      s('面罩深', 'fitZ', 75, 130, '%');
    }
    if (!app.tools.headOnly()) {
      s('背架比例', 'packSize', 70, 130, '%');
      s('肩带外移', 'shoulder', -35, 55);
      s('腰带外移', 'waist', -36, 60);
      if (!app.tools.headOnly() && app.state.showHose) s('软管下垂', 'hoseDrop', -90, 195);
    }
  }
  function targetControls() {
    let h = app.engine.handles[app.selected];
    $('xyz').replaceChildren();
    $('angles').replaceChildren();
    if (!h) return;
    let type = h.category,
      rotatable = ['fit', 'attach', 'dive'].includes(type),
      limit = type == 'strap' ? 85 : type == 'fit' ? 480 : type == 'attach' || type == 'dive' ? 620 : 220;
    for (let i = 0; i < 3; i++) app.tools.slider('xyz', 'XYZ'[i] + ' 位移', -limit, limit, (app.state.offsets[app.selected] || O)[i], x => (app.state.offsets[app.selected] ??= [0, 0, 0])[i] = x);
    if (rotatable) for (let i = 0; i < 3; i++) app.tools.slider('angles', 'XYZ'[i] + ' 旋转 °', -180, 180, (app.state.angles[app.selected] || O)[i], x => (app.state.angles[app.selected] ??= [0, 0, 0])[i] = x);
    $('how').textContent = {
      dive: app.selected.startsWith('Cartridge_')?'左右滤罐可单独移动和旋转。点击复位可对齐该侧接口。':'移动或旋转一级头、主副二级头和仪表，软管端点会跟随。',
      fit: '按人物调位置与朝向。面罩与背架可分别跟随头部、躯干摆放。',
      strap: '后脑固定片带动各条头带。各带中点也可以单独拖动，前扣保持连接。',
      pack: '沿局部坐标移动肩带或胸前扣。建议开启试戴人台检查贴合。',
      attach: app.tools.packOnly() ? '悬挂调节器可单独移动。供气管末端会跟随。' : app.state.grip ? '调节器以手掌为参照，点击吸附到接口可以重新安装。' : '以侧接口为原点，沿局部 Z 轴拔出。开启控制点即可拖动，单位 mm。',
      hose: '拖动软管控制点改变走向。两端随各自的连接部件更新。'
    }[type];
  }
  for (let button of all('[data-detail]')) button.onclick = () => {
    const id = button.dataset.detail;
    if (id === 'web' && !app.state.showStrap) {
      app.history.record();
      app.state.showStrap = true;
      app.camera.rebuild();
    }
    if (app.state.grip && id === 'socket') app.tools.note('正在查看面罩接口，手持的调节器请切换到上身视图查看');
    frameStudy(id);
  };
  function choose(id) {
    app.selected = id;
    let c = app.engine.handles[id].category;
    if (['strap', 'attach'].includes(c) || id == 'HEAD_PM') {
      if (app.focus != 'head' && c == 'strap') app.camera.frame('head', 'back');
    }
    if (c == 'hose' || c == 'pack' || id == 'BACK_SCBA') {
      if (app.focus == 'head') app.camera.frame('all', 'iso');
    }
    if (c == 'strap' || c == 'hose' || c == 'pack') app.editing = true;
    app.layout.refresh();
  }
  for (let key of ['mode', 'color', 'side', 'tank']) for (let el of all('[data-' + key + ']')) el.onclick = () => {
    app.history.record();
    if (key == 'mode') app.state.grip = false;
    if (key==='color') setMaskColor(app.state,el.dataset.color);
    else app.state[key] = key == 'side' ? +el.dataset[key] : el.dataset[key];
    if (key === 'mode' && app.state.mode === 'none') {
      app.tools.turnOn();
      app.scope = 'both';
    }
    if (key === 'mode') {
      legacyKit(app.state, app.state.mode);
      app.scope = 'both';
    }
    if (key == 'mode' || key == 'side') {
      app.tools.resetPart('LDV');
      app.tools.resetPart('FILTER');
      app.tools.resetPart('Gas_Canister');
      app.selected = app.tools.attachment() || (app.tools.packOnly() ? 'BACK_SCBA' : 'HEAD_PM');
      app.editing = false;
    }
    app.camera.rebuild();
    if (key == 'mode') app.camera.frame(app.state.mode === 'none' ? 'full' : app.tools.packOnly() ? 'pack' : app.tools.headOnly() || app.focus == 'head' ? 'head' : 'all', 'iso');
  };
  for (let key of ['guide', 'showStrap', 'showHose']) $(key).onchange = () => {
    app.history.record();
    app.state[key] = $(key).checked;
    app.camera.rebuild();
  };
  $('edit').onchange = () => {
    app.editing = $('edit').checked;
    app.camera.pins();
  };
  $('color').onpointerdown = app.history.record;
  $('color').onkeydown=frame.onkeydown;
  $('color').oninput = () => {
    setMaskColor(app.state,$('color').value);
    for (const x of all('[data-color]')) {
      const selected=x.dataset.color===$('color').value;
      x.classList.toggle('active',selected);
      x.setAttribute('aria-pressed',selected);
    }
    app.tools.requestBuild();
  };
  $('target').onchange = () => choose($('target').value);
  on('zero', () => {
    app.history.record();
    app.tools.resetPart(app.selected);
    if (app.selected == 'LDV' && app.state.mode == 'loose') {
      app.state.mode = 'scba';
      app.state.grip = false;
    }
    app.camera.rebuild();
  });
  on('release', () => {
    app.history.record();
    app.selected = app.tools.attachment();
    app.state.grip = false;
    app.tools.resetPart(app.selected);
    if (app.tools.hasAir()) app.state.mode = 'loose';else app.state.offsets.FILTER = [18 * app.state.side, -67, 56];
    app.editing = true;
    app.camera.rebuild();
    app.camera.frame(app.tools.hasAir() ? 'all' : 'head', 'front');
    if (!app.tools.hasAir()) {
      app.renderer.viewState.span *= 1.5;
      app.camera.repaint();
    }
    app.tools.note('拖动黄点调整位置，侧视可调整深度');
  });
  on('snap', () => {
    app.history.record();
    app.selected = app.tools.attachment();
    app.state.grip = false;
    app.tools.resetPart(app.selected);
    if (app.tools.hasAir()) app.state.mode = 'scba';
    app.editing = false;
    app.camera.rebuild();
    app.camera.frame('head', 'iso');
    app.tools.note('已对齐侧接口');
  });
  function closeUp(focus,parent,yaw,pitch,include){
    app.camera.frame(focus,'iso');
    app.angle='';
    const model=app.engine,render=app.renderer,cv=render.cv;
    // A close-up stays on the correct side even after the wearer turns their head.
    const eye=norm(mv(world(parent).r,render.camera({yaw,pitch})[2]));
    const y=atan2(eye[0],eye[2]),p=Math.asin(eye[1]);
    const axes=render.camera({yaw:y,pitch:p});
    const {center,size}=boundsOf({model,transform:inverse(xf(O,axes))},include);
    const ratio=min(1.25,cv.clientWidth/max(1,cv.clientHeight));
    const span=1.24*max(size[1],size[0]/max(.15,ratio))+(render.viewState.focal?6*size[2]/render.viewState.focal:0);
    render.setCamera(y,p,span,mv(axes,center));
    app.layout.refresh();
    app.camera.repaint();
  }
  function frameStudy(id='all'){
    const s=app.state,mask=app.engine.roots.mask;
    const angles={all:[.65*s.side,-.075],visor:[.265,.019],valve:[.68*s.side,-.28],
      socket:[(s.mode==='filter'?1.84:s.mode==='scba'?.48:1.01)*s.side,-.19],web:[2.889,.25]};
    const port='Port_'+(s.side>0?'L':'R');
    closeUp('head',mask,...angles[id],({n})=>{
      if(id==='visor')return /^PM_0[23]_/.test(n.name);
      if(id==='valve')return /^PM_0[56]_/.test(n.name);
      if(id==='web')return /^(Rear$|Strap_|Anchor_)/.test(n.name);
      for(let node=n;node;node=node.up){
        if(node.extra || (s.mode==='loose' && node.name==='LDV'))return false;
        if(id==='socket'?node.name===port:node===mask)return true;
      }
      return false;
    });
  }
  function connectionViews(){
    const box=$('connectionViews');
    box.replaceChildren();
    const options=[
      ['Gas_Visor','弧面镜窗',-.35*app.state.side,.08],['Gas_Voice','传声盘',-.32*app.state.side,-.12],
      ['Gas_Exhale','饮水管与阀罩',-.78*app.state.side,-.48],['Gas_Canister','侧置滤罐',1.24*app.state.side,-.34],
      ['Cartridge_L','左滤罐',.58,0],['Cartridge_R','右滤罐',-.58,0],
      ['Dive_Twin','双窗面镜',.42,.1],['Sakura','潜水面镜',.44,.15],
      ['Divator','整罩',-.59,.13],['Divator_Visor','视窗',-.28,.08],['Divator_Valve','呼吸阀',-.78,-.17],
      ['Divator_Connector','通信口盖',.38,-.2],
      ['Ocean_Full','全面罩',.65,-.12],['Primary','主二级头',-.52,.15],
      ['SC_04_Valve','气瓶阀',2.62,-.26],['FirstStage','一级头',2.63,.33],
      ['Octopus','备用二级头',-.62,.05],['Console','仪表',.63,.13]
    ];
    for(const [id,label,yaw,pitch] of options){
      if(!app.engine.nodes.some(n=>n.name===id))continue;
      uiButton(label,()=>{
        const model=app.engine;
        const pack=['SC_04_Valve','FirstStage','Octopus','Console'].includes(id);
        if(model.handles[id])app.selected=id;
        closeUp(pack?'pack':'head',pack?model.roots.pack:model.roots.mask,yaw,pitch,({n})=>{
          for(;n;n=n.up)if(n.name===id)return true;
          return false;
        });
      },box);
    }
    box.hidden=!box.childElementCount || app.tools.viewScope()==='body';
  }
  function studyStatus(){
    const count=Object.keys(app.state.separation||{}).length;
    $('partStatus').textContent=count?count+' 件已展开':'已合拢';
    $('joinParts').disabled=!count;
  }
  function studyPanel(){
    const panel=$('partStudy');
    panel.hidden=!app.tools.proNow() || app.tools.viewScope()==='body';
    $('partDistances').replaceChildren();
    if(panel.hidden)return;
    studyStatus();
    for(const [key,[name,limit]] of Object.entries(inspectionParts)){
      if(key==='lid' && !app.tools.hasAir())continue;
      app.tools.slider('partDistances',name,0,limit,app.state.separation?.[key]||0,value=>{
        setSeparation(app.state,{...app.state.separation,[key]:value});
        studyStatus();
      });
    }
  }
  function openStudy(remember=true){
    if(remember)app.history.record();
    spreadParts(app.state);
    $('partStudy').open=true;
    app.camera.rebuild();
    frameStudy();
  }
  on('studyFrame',()=>frameStudy());
  on('spreadParts',()=>openStudy());
  on('joinParts',()=>{
    app.history.record();
    setSeparation(app.state,null);
    app.camera.rebuild();
  });
  function chinPanel() {
    connectionViews();
    studyPanel();
    $('chinBox').hidden = !app.tools.proNow() || app.tools.viewScope() === 'body';
    $('chinKnobs').replaceChildren();
    if (!$('chinBox').hidden) for (let [k, [title, lo, hi]] of Object.entries(chinLimits)) app.tools.slider('chinKnobs', title, lo, hi, app.state.lower[k], v => app.state.lower[k] = v);
  }
  on('zoomChin', () => all('[data-detail]').find(b => b.dataset.detail === 'valve').click());
  on('chinReset', () => {
    app.history.record();
    app.state.lower = initialChin();
    app.camera.rebuild();
  });
  return {
    maskPanel,
    openStudy,
    targetControls,
    sizeSliders,
    chinPanel
  };
}

export { createGear };
