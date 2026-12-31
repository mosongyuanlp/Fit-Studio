import { modelKey } from '../equipment/registry.js';
import { $ } from './dom.js';
import { at, clamp, world } from '../core/math.js';
import { equipmentPresent, wardrobe } from '../equipment/catalog.js';

function createTools(app) {
  let noticeTimer;
  // A file picker can complete after a cast change, undo or project reload.
  // A new document may reuse the same actor ID.
  function importTarget(){
    const doc=app.doc,id=doc.active,state=app.state;
    return ()=>{
      if(doc===app.doc && id===doc.active && state===app.state)return true;
      note('人物或项目已切换，本次导入已取消');
      return false;
    };
  }
  const headOnly = () => app.state.kit.pack === 'none',
    packOnly = () => !hasFace() && hasPack(),
    hasAir = () => app.state.mode === 'scba' || app.state.mode === 'loose',
    attachment = () => app.state.mode === 'filter' ? 'FILTER' : hasAir() ? 'LDV' : null;
  function note(t) {
    $('notice').textContent = t;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => $('notice').textContent = '', 2900);
  }
  function toggles() {
    $('undo').disabled = !app.history.historyList.length;
    $('redo').disabled = !app.history.future.length;
  }
  function showPart(p) {
    if(p.layer?.ground) return true;
    if (app.focus === 'scene') return true;
    if (app.profileView && viewScope() === 'body' && app.tab === 'figure' && /^(Arm|Elbow|Hand)_/.test(p.n.name)) return false;
    if (p.n.extra) return viewScope() != 'body';
    if (viewScope() == 'body') return !!p.n.avatar;
    if (viewScope() == 'gear' && p.n.avatar) return false;
    if (app.focus != 'head' || !hasAir()) return true;
    if (p.n.avatar || p.n.name == 'LP_HOSE' && app.state.mode == 'scba') return true;
    let n = p.n;
    while (n) {
      if (n === app.engine.roots.mask) return true;
      n = n.up;
    }
    return false;
  }
  function offset(h) {
    return h.up ? at(world(h.up), h.q) : h.q;
  }
  function slider(parent, title, low, high, value, fn, suffix = '') {
    let el = document.createElement('div');
    el.className = 'slider';
    let name = document.createElement('span');
    name.textContent = title + suffix;
    el.append(name);
    let a = document.createElement('input'),
      b = document.createElement('input');
    for (let [i, d] of [a, b].entries()) {
      d.type = i ? 'number' : 'range';
      d.min = low;
      d.max = high;
      d.step = parent==='objectRows' ? .01 : ['dims','jrot','knotRows'].includes(parent) ? .1 : 1;
      d.value = value;
      d.setAttribute('aria-label', title);
      el.append(d);
      d.onpointerdown = app.history.record;
      d.onkeydown = e => {
        if (!e.repeat) app.history.record();
      };
      d.oninput = () => {
        if (d.value === '') return;
        let x = clamp(+d.value, +d.min, +d.max);
        if (d == b) a.value = x;else b.value = x;
        fn(x);
        if (!['offsetRows','rotationRows','objectRows'].includes(parent)) requestBuild();
      };
      d.onchange = () => {
        if (d == b) b.value = a.value;
      };
    }
    $(parent).append(el);
    return {
      a,
      b,
      name,
      el
    };
  }
  function requestBuild() {
    app.camera.request(true);
  }
  function resetPart(id) {
    delete app.state.offsets[id];
    delete app.state.angles[id];
  }
  function viewScope() {
    return !app.state.guide ? 'gear' : app.scope;
  }
  function chooseScope() {
    if (!hasGear() && !app.state.guide) app.state.guide = true;
    if (app.scope === 'gear' && !hasGear() && !app.state.extras.some(o => o.visible)) app.scope = 'both';
    if (app.tab!=="scene" && !app.state.guide && app.tab !== 'gear' && app.tab !== 'library') app.tab = 'gear';
  }
  function turnOn() {
    app.state.guide = true;
    if (app.scope == 'gear') app.scope = 'both';
    $('rig').checked = true;
  }
  const hasFace = () => app.state.kit.mask !== 'none' || app.state.kit.air !== 'none',
    proNow = () => modelKey('mask',app.state.kit.mask) === 'pro',
    hasGear = () => equipmentPresent(app.state),
    hasPack = () => app.state.kit.pack !== 'none';
  function describe() {
    let c = app.state.kit;
    return [c.upper, c.mask !== 'none' ? c.mask : null, c.pack !== 'none' ? c.pack : null].map((v, i) => v && wardrobe[['upper', 'mask', 'pack'][i]][1][v]).filter(Boolean).join(' · ');
  }
  return {
    importTarget,
    toggles,
    viewScope,
    offset,
    chooseScope,
    hasGear,
    hasFace,
    hasAir,
    headOnly,
    packOnly,
    proNow,
    requestBuild,
    slider,
    note,
    turnOn,
    resetPart,
    attachment,
    describe,
    hasPack,
    showPart
  };
}

export { createTools };
