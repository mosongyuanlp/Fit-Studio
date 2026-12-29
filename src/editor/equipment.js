import { $, all, on } from './dom.js';
import { O, at, max, world } from '../core/math.js';
import { legacyKit } from '../equipment/catalog.js';
import { chinLimits, initialChin } from '../core/defaults.js';

function createGear(app) {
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
      dive: '移动、旋转配件。主二级头与一级头的软管端点会跟随。',
      fit: '按人物调位置与朝向。面罩与背架可分别跟随头部、躯干摆放。',
      strap: '固定片带动五条头带。各带中点也可以单独拖动，前扣保持连接。',
      pack: '沿局部坐标移动肩带或胸前扣。建议开启试戴人台检查贴合。',
      attach: app.tools.packOnly() ? '悬挂调节器可单独移动。供气管末端会跟随。' : app.state.grip ? '调节器以手掌为参照，点击吸附到接口可以重新安装。' : '以侧接口为原点，沿局部 Z 轴拔出。开启控制点即可拖动，单位 mm。',
      hose: '拖动三个弯曲点改变走管，调节器端随配件位置更新。'
    }[type];
  }
  for (let button of all('[data-detail]')) button.onclick = () => {
    let id = button.dataset.detail,
      side = app.state.side;
    if (id === 'web' && !app.state.showStrap) {
      app.history.record();
      app.state.showStrap = true;
      app.camera.rebuild();
    }
    if (app.state.grip && id === 'socket') app.tools.note('正在查看面罩接口，手持的调节器请切换到上身视图查看');
    let [y, p, mm, center] = {
      visor: [.265, .019, 199, [0, 0, 95]],
      valve: [.52, -.106, 157, [12, -103, 123]],
      socket: app.state.mode == 'filter' ? [1.84 * side, -.18, 181, [side * 85, -98, 117]] : app.state.mode == 'scba' ? [.4 * side, -.15, 150, [side * 64, -105, 121]] : [1.01 * side, -.19, 103, [side * 46, -94, 110]],
      web: [2.889, .25, 270, [0, 13, -43]]
    }[id];
    app.camera.frame('head', 'iso');
    app.angle = '';
    app.renderer.setCamera(y, p, mm * max(app.state.fitX, app.state.fitY, app.state.fitZ) / 100 * max(1, app.renderer.cv.clientHeight / app.renderer.cv.clientWidth), at(world(app.engine.roots.mask), center));
    app.layout.refresh();
    app.camera.repaint();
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
    app.state[key] = key == 'side' ? +el.dataset[key] : el.dataset[key];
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
  $('color').oninput = () => {
    app.state.color = $('color').value;
    all('[data-color]').forEach(x => x.classList.toggle('active', x.dataset.color == app.state.color));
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
  function chinPanel() {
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
    targetControls,
    sizeSliders,
    chinPanel
  };
}

export { createGear };
