import { $, all, on } from './dom.js';
import { autoFigure, bounds, editFigure, fineShape, linkFigure, linkedKeys, measureList, measurements, shapeDefaults } from '../actors/measurements.js';
import { hairBase } from '../core/defaults.js';
import { PI, at, clamp, max, world } from '../core/math.js';
import { NECK_RANGE, neckDelta } from '../actors/neck.js';

function createFigurePanel(app) {
  function syncLabels() {
    $('tap').textContent = app.state.guide ? (app.state.sex === 'F' ? '女' : '男') + ' · ' + app.state.height + ' cm / ' + app.state.weight + ' kg' : '未显示人物';
    if (app.state.tape && app.state.guide && app.tools.viewScope() !== 'gear') {
      $('tapes').hidden = false;
      $('rings').textContent = [app.state.bust, app.state.waistCm, app.state.hips].join(' / ') + ' cm';
    } else $('tapes').hidden = true;
  }
  const lockKeys = {
    shoulders: '肩',
    bust: '胸',
    waistCm: '腰',
    hips: '臀'
  };
  let sizes = {};
  function syncSizes(skip) {
    syncBodyTools();
    for (let [k, {
      a,
      b
    }] of Object.entries(sizes)) if (k !== skip) a.value = b.value = app.state[k];
    for (let k of linkedKeys) {
      let btn = $('l' + k);
      btn.textContent = lockKeys[k] + (app.state.locks[k] ? ' · 固定' : ' · 联动');
      btn.classList.toggle('active', !!app.state.locks[k]);
    }
    syncLabels();
  }
  function drawFigure() {
    drawNeck();
    $('dims').replaceChildren();
    sizes = {};
    $('locks').replaceChildren();
    for (let [k, [title, lo, hi, unit]] of Object.entries(measureList)) {
      let x = sizes[k] = app.tools.slider('dims', title + ' ' + unit, ...bounds(app.state, k), app.state[k], v => {
        editFigure(app.state, k, v);
        syncSizes(k);
      });
      x.name.style.color = {
        bust: '#b45415',
        waistCm: '#027a68',
        hips: '#326cca'
      }[k] || '';
      if (k === 'height') for (let el of [x.a, x.b]) {
        let old = el.onchange;
        el.onchange = () => {
          old();
          if (app.focus === 'full') {
            app.camera.rebuild(false);
            app.camera.frame('full', app.angle || 'front');
          }
        };
      }
    }
    for (let k of linkedKeys) {
      let el = document.createElement('button');
      el.id = 'l' + k;
      el.onclick = () => {
        app.history.record();
        app.state.locks[k] = !app.state.locks[k];
        linkFigure(app.state);
        syncSizes();
        app.tools.requestBuild();
      };
      $('locks').append(el);
    }
    $('tape').checked = app.state.tape;
    $('skin').value = app.state.skin;
    $('suit').value = app.state.suit;
    syncSizes();
  }
  function defaultShape(sex) {
    Object.assign(app.state, measurements(sex));
    app.state.shape = shapeDefaults();
    app.state.locks = {};
    app.state.sex = sex;
  }
  on('linkAll', () => {
    app.history.record();
    app.state.locks = {};
    linkFigure(app.state);
    syncSizes();
    app.camera.rebuild(false);
  });
  $('tape').onchange = () => {
    app.history.record();
    app.state.tape = $('tape').checked;
    app.camera.rebuild();
  };
  for (let el of all('[data-sex]')) el.onclick = () => {
    if (app.state.sex === el.dataset.sex) return;
    app.history.record();
    app.tools.turnOn();
    defaultShape(el.dataset.sex);
    app.state.hair = hairBase(app.state.sex);
    app.hairPanel.resetHairMovement();
    app.camera.rebuild();
    app.camera.frame('full', 'front');
  };
  on('shapeReset', () => {
    app.history.record();
    defaultShape(app.state.sex);
    app.camera.rebuild();
    app.camera.frame('full', 'front');
  });
  let styleKnobs = {};
  function syncBodyTools() {
    for (let k of ['hips', 'bust']) {
      let [l, h] = bounds(app.state, k);
      if (sizes[k]) for (let el of [sizes[k].a, sizes[k].b]) {
        el.min = +l.toFixed(1);
        el.max = +h.toFixed(1);
        if (el === sizes[k].a) el.value = app.state[k];
      }
    }
    for (let k in styleKnobs) {
      let h = styleKnobs[k];
      if (document.activeElement !== h.a && document.activeElement !== h.b) h.a.value = h.b.value = app.state.shape[k];
    }
    $('bodyLimits').textContent = (app.profileView ? '侧面检查已隐藏手臂和装备，点「恢复全身」退出。' : '') + '当前胸围范围 ' + bounds(app.state, 'bust').map(a => +a.toFixed(1)).join(' – ') + ' cm。单调胸围只改变前胸，调胸廓会改变整个上身。';
  }
  function advancedPanel() {
    $('bodyExtra').replaceChildren();
    styleKnobs = {};
    for (let [id, [title, lo, hi]] of Object.entries(fineShape)) {
      let v = styleKnobs[id] = app.tools.slider('bodyExtra', title, lo, hi, app.state.shape[id], x => {
        app.state.shape[id] = x;
        for (let k of ['bust', 'hips']) {
          app.state[k] = clamp(app.state[k], ...bounds(app.state, k));
          if (app.state[k] !== autoFigure(app.state)[k]) app.state.locks[k] = true;
        }
        syncSizes();
      });
      if (id === 'rib' || id === 'seat') for (let e of [v.a, v.b]) e.step = .1;
    }
    syncBodyTools();
  }
  function inspection() {
    app.tools.turnOn();
    app.scope = 'body';
    app.profileView = true;
    app.camera.rebuild();
    app.tools.note('暂时隐藏手臂和装备，姿势保持原样');
    app.focus = 'all';
    app.angle = 'side';
    app.renderer.setCamera(PI / 2, 0, 675 * max(1, app.renderer.cv.clientHeight / app.renderer.cv.clientWidth), at(world(app.engine.roots.body.Spine), [0, 186 * app.engine.roots.fit.u, 36]));
    app.layout.refresh();
    app.camera.repaint();
  }
  on('faceCheck', inspection);
  on('bodyAll', () => {
    app.scope = 'both';
    app.camera.rebuild();
    app.camera.frame('full', 'front');
  });
  on('shapeZero', () => {
    app.history.record();
    app.state.shape = shapeDefaults();
    for (let k of ['bust', 'hips']) app.state[k] = clamp(app.state[k], ...bounds(app.state, k));
    app.camera.rebuild();
  });

  // Neck editing keeps the active hairstyle and head-mounted items in view.
  function drawNeck() {
    $('neckAdjustment').replaceChildren();
    const {
      min: low,
      max: high
    } = NECK_RANGE;
    const control = app.tools.slider('neckAdjustment', '长度 mm', low, high, neckDelta(app.state.shape.neckDelta), x => {
      app.state.shape.neckDelta = neckDelta(x);
      mark();
    });
    function mark() {
      for (const b of all('[data-neck]')) b.classList.toggle('active', +b.dataset.neck === app.state.shape.neckDelta);
    }
    mark();
    for (const b of all('[data-neck]')) b.onclick = () => {
      app.history.record();
      app.state.shape.neckDelta = +b.dataset.neck;
      control.a.value = control.b.value = app.state.shape.neckDelta;
      mark();
      app.camera.rebuild(false);
    };
  }
  function neckView() {
    app.tools.turnOn();
    app.profileView = false;
    app.focus = 'all';
    app.angle = 'side';
    app.camera.rebuild();
    app.renderer.setCamera(PI / 2, 0, 491 * max(1, app.renderer.cv.clientHeight / app.renderer.cv.clientWidth), at(world(app.engine.roots.body.Spine), [0, 447 * app.engine.roots.fit.u, 0]));
    app.layout.refresh();
    app.camera.repaint();
  }
  on('checkNeck', neckView);
  return {
    drawFigure,
    advancedPanel,
    syncLabels,
    syncBodyTools,
    drawNeck,
    sizes
  };
}

export { createFigurePanel };
