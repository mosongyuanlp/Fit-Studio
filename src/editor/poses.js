import { legacyKit } from '../equipment/catalog.js';
import { $, all, on } from './dom.js';

function createPosePanel(app) {
  function applyPose(id) {
    app.history.record();
    app.tools.turnOn();
    app.state.stance = id;
    app.state.joints = {};
    app.state.grip = id == 'carry' && app.scope != 'body';
    if (id == 'carry' && app.state.grip) {
      legacyKit(app.state, 'loose');
      app.tools.resetPart('LDV');
    } else if (app.state.mode == 'loose') {
      app.state.mode = 'scba';
      app.tools.resetPart('LDV');
    }
    app.camera.rebuild();
    app.camera.frame(['check', 'carry'].includes(id) ? 'all' : 'full', 'iso');
  }
  for (let el of all('[data-pose]')) el.onclick = () => applyPose(el.dataset.pose);
  $('joint').onchange = () => {
    app.jointId = $('joint').value;
    app.layout.avatarPanel();
  };
  on('jointZero', () => {
    app.history.record();
    app.state.joints[app.jointId] = [0, 0, 0];
    app.layout.avatarPanel();
    app.camera.rebuild();
  });
  on('jointRestore', () => {
    app.history.record();
    delete app.state.joints[app.jointId];
    app.layout.avatarPanel();
    app.camera.rebuild();
  });
  $('grip').onchange = () => {
    app.history.record();
    app.state.grip = $('grip').checked;
    app.state.mode = app.state.grip ? 'loose' : 'scba';
    app.tools.resetPart('LDV');
    app.camera.rebuild();
    app.camera.frame('all', 'iso');
  };
  return {};
}

export { createPosePanel };
