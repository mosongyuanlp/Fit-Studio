import { $, fillList, on } from './dom.js';
import { cuts, hairBase, hairLimits } from '../core/defaults.js';
import { O } from '../core/math.js';

function createHairPanel(app) {
  function resetHairMovement() {
    for (let id of [...Object.keys(app.state.offsets), ...Object.keys(app.state.angles)]) if (id.startsWith('Hair')) app.tools.resetPart(id);
  }
  function hairPanel() {
    const h = app.state.hair;
    $('cuts').replaceChildren();
    for (let [key, label] of Object.entries(cuts)) {
      let el = document.createElement('button');
      el.textContent = label;
      el.classList.toggle('active', h.style === key);
      el.onclick = () => {
        app.history.record();
        if(h.style!==key)delete h.points;
        h.style = key;
        resetHairMovement();
        app.hDrag = false;
        app.hairPick = 'HairFront';
        app.camera.rebuild();
        app.camera.frame('head', app.angle || 'iso');
      };
      $('cuts').append(el);
    }
    $('hairMain').hidden = $('zones').hidden = h.style === 'none';
    $('hairColor').value = h.color;
    $('tuck').checked = h.tuck;
    $('hairScope').textContent = app.scope === 'body' ? '恢复穿戴' : '仅看人物';
    app.hairEdit.sync();
    $('zones').hidden=!app.engine.roots.hairPoints;
    if (!$('zones').hidden) $('hpin').checked=app.hDrag;
    if (h.style === 'none') return;
    let keys = {
      volume: '蓬松度',
      length: '长度 %',
      fringe: '发际升降',
      part: '分线偏移',
      templeL: '左鬓后移',
      templeR: '右鬓后移'
    };
    if (['pony', 'bun'].includes(h.style)) keys.tie = '束点高度';
    if (!['sweep', 'crop'].includes(h.style)) {
      keys.swing = '左右摆动';
      keys.lift = '前后摆动';
      if (h.style !== 'bun') keys.curl = '发尾弯曲';
    }
    keys.strap = '头带余量';
    $('hairShape').replaceChildren();
    for (let [k, label] of Object.entries(keys)) app.tools.slider('hairShape', label, ...hairLimits[k], h[k], x => h[k] = x);
    let items = Object.fromEntries(Object.entries(app.engine.handles).filter(([, h]) => h.category === 'hair').map(([k, h]) => [k, h.label]));
    if (!items[app.hairPick]) app.hairPick = 'HairRoot';
    fillList('zone', items, app.hairPick);
    $('hpin').checked = app.hDrag;
    transformPanel('hairMove', app.hairPick, 80);
  }
  function transformPanel(box, id, limit) {
    $(box).replaceChildren();
    for (let [kind, n, l] of [['offsets', ' mm', limit], ['angles', ' 旋转 °', 180]]) for (let i = 0; i < 3; i++) app.tools.slider(box, 'XYZ'[i] + n, -l, l, (app.state[kind][id] || O)[i], v => (app.state[kind][id] ??= [0, 0, 0])[i] = v);
  }
  on('hairReset', () => {
    app.history.record();
    app.state.hair = hairBase(app.state.sex);
    resetHairMovement();
    app.camera.rebuild();
    app.camera.frame('head', 'iso');
  });
  on('hairScope', () => {
    app.scope = app.scope === 'body' ? 'both' : 'body';
    app.camera.rebuild();
  });
  on('zoneZero', () => {
    app.history.record();
    app.tools.resetPart(app.hairPick);
    app.camera.rebuild();
  });
  $('zone').onchange = () => {
    app.hairPick = $('zone').value;
    hairPanel();
    app.camera.pins();
  };
  $('hpin').onchange = () => {
    app.hDrag = $('hpin').checked;
    if(app.hDrag)app.hairEdit.show(false);
    app.camera.pins();
  };
  $('tuck').onchange = () => {
    app.history.record();
    app.state.hair.tuck = $('tuck').checked;
    app.camera.rebuild();
  };
  for (let key of ['skin', 'suit', 'hairColor']) {
    $(key).onpointerdown = app.history.record;
    $(key).oninput = () => {
      if (key === 'hairColor') app.state.hair.color = $(key).value;else app.state[key] = $(key).value;
      app.tools.requestBuild();
    };
  }
  on('unhood', () => {
    app.history.record();
    app.state.kit.head = 'none';
    app.camera.rebuild();
  });
  return {
    transformPanel,
    hairPanel,
    resetHairMovement
  };
}

export { createHairPanel };
