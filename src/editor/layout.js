import { modelKey } from '../equipment/registry.js';
import { $, all, fillList } from './dom.js';
import { jointNames, preset } from '../actors/poses.js';
import { legacyKit } from '../equipment/catalog.js';

function createLayout(app) {
  function refresh() {
    avatarPanel();
    app.compose?.sync();
    app.tools.toggles();
    for (let k of ['mode', 'color', 'side', 'tank', 'focus', 'view']) for (let el of all('[data-' + k + ']')) {
      let val = k == 'view' ? app.angle : k == 'focus' ? app.focus : k == 'mode' && app.state.mode == 'loose' ? 'scba' : app.state[k];
      el.classList.toggle('active', el.dataset[k] == val);
      el.setAttribute('aria-pressed', el.dataset[k] == val);
    }
    for (let key of ['guide', 'showStrap', 'showHose']) $(key).checked = app.state[key];
    $('edit').checked = app.editing;
    $('color').value = app.state.color;
    let no = !app.tools.hasGear();
    $('slotNotes').textContent = app.tools.describe();
    $('possection').hidden = $('sizesection').hidden = no;
    $('naked').hidden = !no;
    $('details').hidden = !app.tools.proNow() || app.tools.viewScope() === 'body';
    $('attach').hidden = !app.tools.attachment();
    $('release').textContent = app.tools.hasAir() ? '取下调节器' : '取下滤毒罐';
    $('tankBox').hidden = modelKey('pack',app.state.kit.pack) !== 'scba';
    $('palette').hidden = !app.tools.proNow();
    $('side').hidden = !app.tools.proNow() && modelKey('air',app.state.kit.air) !== 'snorkel';
    $('strapToggle').hidden = !app.tools.hasFace();
    $('hoseToggle').hidden = !app.tools.hasPack();
    $('target').replaceChildren();
    for (let [category, label] of Object.entries({
      attach: '接口配件',
      dive: '潜水装备',
      fit: '整体穿戴',
      strap: '头带',
      hose: '供气软管',
      pack: '背负系统'
    })) {
      let o = document.createElement('optgroup');
      o.label = label;
      for (let [id, h] of Object.entries(app.engine.handles)) {
        if (id == 'HEAD_PM' && !app.tools.hasFace() || id == 'BACK_SCBA' && app.tools.headOnly()) continue;
        if (h.category == category) o.append(new Option(h.label, id));
      }
      if (o.childElementCount) $('target').append(o);
    }
    if (![...$('target').options].some(op => op.value == app.selected)) app.selected = $('target').value;
    $('target').value = app.selected;
    app.gear.sizeSliders();
    app.gear.chinPanel();
    app.gear.targetControls();
    app.camera.pins();
  }
  function switchTab(k) {
    app.tab = k;
    app.editing = app.hDrag = app.eDrag = false;
    if (k === 'scene') {
      app.scope = 'both';
      app.focus = 'scene';
    } else if (app.focus === 'scene') app.focus = 'full';
    if (k !== 'gear' && k !== 'scene') {
      if (!app.state.guide) app.history.record();
      app.tools.turnOn();
    }
    if ((k === 'addons' || k === 'gear' || k === 'library') && app.scope === 'body') app.scope = 'both';
    app.camera.rebuild();
    app.camera.frame(k === 'scene' ? 'scene' : k === 'hair' ? 'head' : k === 'gear' ? !app.tools.hasGear() ? 'full' : app.tools.packOnly() ? 'pack' : app.tools.hasPack() ? 'all' : 'head' : k === 'figure' || k === 'pose' || k === 'addons' ? 'full' : 'all', k === 'figure' ? 'front' : 'iso');
  }
  for (let el of all('[data-tab]')) el.onclick = () => { app.compose.close(); switchTab(el.dataset.tab); };
  function avatarPanel() {
    app.tools.chooseScope();
    for (let k of ['library', 'gear', 'figure', 'pose', 'hair', 'addons', 'scene']) $(k === 'gear' ? 'equipment' : k).hidden = app.tab !== k;
    for (let k of ['tab', 'sex', 'pose']) for (let b of all('[data-' + k + ']')) b.classList.toggle('active', b.dataset[k] == (k == 'tab' ? app.tab : k == 'pose' ? app.state.stance : app.state.sex));
    $('scope').value = app.tools.viewScope();
    $('scope').disabled = !app.state.guide;
    $('humanVis').checked = app.state.guide;
    $('humanVis').disabled = !app.tools.hasGear();
    $('sexset').hidden = $('posebody').hidden = !app.state.guide;
    app.cast.sync();
    if (app.tab === 'library') app.closet.showLibrary();
    if (app.tab === 'figure') {
      app.figurePanel.drawFigure();
      app.figurePanel.advancedPanel();
    }
    if (app.tab === 'pose') {
      fillList('joint', jointNames, app.jointId);
      $('jrot').replaceChildren();
      let ang = app.state.joints[app.jointId] || preset(app.state.stance, app.state.side)[app.jointId];
      for (let i = 0; i < 3; i++) app.tools.slider('jrot', ['X 屈伸', 'Y 转动', 'Z 侧摆'][i], -180, 180, ang[i], x => (app.state.joints[app.jointId] ??= [...ang])[i] = x);
      $('grip').checked = app.state.grip;
      $('griprow').hidden = !app.tools.hasAir() || app.scope === 'body';
    }
    if (app.tab === 'hair') {
      $('hoodOff').hidden = modelKey('head',app.state.kit.head) !== 'hood';
      app.hairPanel.hairPanel();
    }
    if (app.tab === 'addons') app.extras.addonsPanel();
    app.figurePanel.syncLabels();
    for (let b of all('[data-focus]')) {
      let f = b.dataset.focus;
      b.disabled = f === 'head' && app.tools.packOnly() && !app.state.guide || f === 'pack' && (app.tools.headOnly() || app.tools.viewScope() === 'body') || f === 'full' && !app.state.guide || f === 'all' && !app.state.guide && !app.tools.hasAir();
    }
  }
  $('humanVis').onchange = $('guide').onchange = evt => {
    app.history.record();
    app.state.guide = evt.target.checked;
    if (app.state.guide) app.tools.turnOn();else {
      app.state.grip = false;
      app.tab = 'gear';
      if (!app.tools.hasGear()) legacyKit(app.state, 'bare');
    }
    app.camera.rebuild();
    app.camera.frame(app.state.guide ? 'full' : app.tools.hasAir() ? 'all' : app.tools.packOnly() ? 'pack' : 'head', 'iso');
  };
  $('scope').onchange = () => {
    app.scope = $('scope').value;
    if (app.scope === 'body') app.editing = app.eDrag = false;
    app.tools.chooseScope();
    app.camera.rebuild();
    app.camera.frame(app.tab === 'hair' ? 'head' : app.scope === 'gear' && app.state.mode !== 'none' ? app.tools.packOnly() ? 'pack' : app.tools.headOnly() ? 'head' : 'all' : 'full', 'iso');
  };
  function openTab(key) {
    switchTab(key);
    let box = document.querySelector('aside');
    if (box) box.scrollTop = 0;
  }
  return {
    refresh,
    avatarPanel,
    openTab,
    switchTab
  };
}

export { createLayout };
