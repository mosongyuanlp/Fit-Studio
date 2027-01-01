import { legacyKit } from '../equipment/catalog.js';
import { effectivePose, mirrorPose, poses } from '../actors/poses.js';
import { activeActor } from '../project/document.js';
import { $, all, on, uiButton } from './dom.js';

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
  on('poseMirror', () => {
    app.history.record();
    app.state.joints = mirrorPose(app.state.stance, app.state.side, app.state.joints);
    let message = '已镜像当前人物的姿势，可一步撤销';
    if (app.state.grip) {
      const hadLdv = Boolean(app.state.offsets.LDV || app.state.angles.LDV);
      app.state.side = -(app.state.side || 1);
      app.tools.resetPart('LDV');
      message = hadLdv
        ? '已镜像姿势并切换持握侧（已重置调节器的手调位移与角度），可一步撤销'
        : '已镜像当前人物的姿势并切换持握侧，可一步撤销';
    }
    app.layout.avatarPanel();
    app.camera.rebuild();
    app.tools.note(message);
  });
  on('poseCopy', () => {
    const source = activeActor(app.doc);
    const others = app.doc.actors.filter(a => a !== source);
    if (!others.length) {
      app.tools.note('当前只有一名人物，先到「场景」添加或复制人物');
      return;
    }
    app.history.record();
    for (const a of others) {
      a.state.stance = source.state.stance;
      a.state.joints = source.state.stance === 'carry' && a.state.side !== source.state.side
        ? effectivePose(source.state.stance, source.state.side, source.state.joints)
        : structuredClone(source.state.joints);
    }
    app.layout.avatarPanel();
    app.camera.rebuild();
    app.tools.note('已把当前姿势复制给另外 ' + others.length + ' 人，可一步撤销');
  });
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
  function refreshPoseShelf() {
    const box = $('poseOwned');
    const entries = app.shelf.poseEntries();
    const query = $('qPose').value?.trim().toLowerCase() || '';
    box.replaceChildren();
    let shown = 0;
    for (const [id, entry] of entries) {
      if (query && !entry.name.toLowerCase().includes(query) && !(poses[entry.stance] || '').toLowerCase().includes(query)) continue;
      const card = document.createElement('div');
      card.className = 'poseCard';
      const head = document.createElement('div');
      head.className = 'row';
      const title = document.createElement('b');
      title.textContent = entry.name;
      title.title = entry.name;
      const tag = document.createElement('small');
      tag.textContent = poses[entry.stance] || entry.stance;
      head.append(title, tag);
      const actions = document.createElement('div');
      actions.className = 'row gap poseActions';
      uiButton('套用', () => app.shelf.applyOwned(id), actions, 'tiny sideAction');
      uiButton('镜像套用', () => app.shelf.applyOwned(id, { mirror: true }), actions);
      uiButton('更新', () => {
        const stance = Object.hasOwn(poses, app.state.stance) ? app.state.stance : 'stand';
        app.shelf.updatePose(id, { stance, joints: effectivePose(stance, app.state.side, app.state.joints) });
        app.tools.note('已用当前姿态更新预设「' + entry.name + '」');
      }, actions);
      uiButton('改名', () => {
        const name = prompt('姿势预设名称', entry.name)?.trim().slice(0, 72);
        if (!name || name === entry.name) return;
        app.shelf.updatePose(id, { name });
      }, actions);
      uiButton('删除', () => {
        if (confirm('从个人姿势库移除「' + entry.name + '」？当前人物动作会保留。')) {
          app.shelf.removeEntry(id);
        }
      }, actions);
      card.append(head, actions);
      box.append(card);
      shown++;
    }
    if (!shown) {
      const p = document.createElement('p');
      p.className = 'hint';
      p.textContent = query ? '没有匹配的姿势预设。' : '摆好动作后点上方「＋ 存为预设」，可跨项目复用。';
      box.append(p);
    }
    $('poseShelfStatus').textContent = entries.length + ' 组 · ' + (app.shelf.isPersistent() ? '本机库' : '当前会话');
  }
  on('savePosePreset', () => {
    const { entry } = app.shelf.savePose($('posePresetName').value);
    $('posePresetName').value = '';
    app.tools.note('已存入个人姿势库：' + entry.name);
  });
  $('qPose').oninput = refreshPoseShelf;
  on('exportPoses', () => app.shelf.exportPoses());
  on('importPoses', () => $('libFile').click());
  app.shelf.subscribe(refreshPoseShelf);
  refreshPoseShelf();
  return { refreshPoseShelf };
}

export { createPosePanel };
