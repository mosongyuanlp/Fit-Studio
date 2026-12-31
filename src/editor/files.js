import { MAX_FILE_BYTES } from '../project/limits.js';
import { $, on, saveBlob } from './dom.js';
import { restoreCamera } from './composition.js';
import { need } from '../io/mesh-reader.js';
import { decodeBackdropEntry } from '../render/webgl.js';

function createSaves(app) {
  function stem() {
    if (app.tab==='scene') return 'Fit_V5_scene_'+app.doc.actors.length;
    return 'Fit_V5_' + app.state.sex + '_' + app.state.kit.upper + '_' + app.state.kit.mask;
  }
  on('download', () => {
    if (app.tab !== 'scene' && !validExport()) return;
    app.camera.rebuild(false);
    saveBlob(app.session.exportGLB(app.doc, app.tab === 'scene', $('rig').checked, app.tools.viewScope()), stem() + '_' + app.tools.viewScope() + ($('rig').checked ? '_Rig' : '') + '.glb', 'model/gltf-binary');
    app.tools.note('已按当前范围导出 GLB');
  });
  function validExport() {
    if (app.tools.viewScope() === 'gear' && !app.tools.hasGear() && !app.state.extras.some(x => x.visible)) {
      app.tools.note('请先添加一件装备');
      return false;
    }
    return true;
  }
  on('save', () => {
    try {
      const data = app.session.save(app.doc, {
        scope: app.tools.viewScope(),
        camera: app.renderer.viewState,
        focus:app.focus,group: app.tab === 'scene'
      });
      saveBlob(JSON.stringify(data), app.doc.title.replace(/[^\w.\u4e00-\u9fff-]/g, '_') + '.fit.json', 'application/json');
      app.tools.note('已保存整套项目，含角色、装备、场景物件和机位');
    } catch (e) {
      app.tools.note(e.message || '保存失败');
    }
  });
  let openRequest = 0;
  function openProject(data, remember=true) {
    const request = ++openRequest, current = app.doc;
    const pending = app.session.prepareLoad(data);
    // A valid file header is not proof that a browser can decode the image.
    // Wait before replacing the document, allocating live IDs or recording undo.
    if (pending.backdrop && typeof Image !== 'undefined') {
      return decodeBackdropEntry(pending.backdrop).then(image => {
        if (request !== openRequest || app.doc !== current) return;
        need(image, '项目背景图无法解码，已保留当前项目');
        applyProject(pending.commit(), remember);
      });
    }
    applyProject(pending.commit(), remember);
  }
  function applyProject(saved, remember) {
    if (remember) app.history.record(false);
    app.doc = saved.doc;
    app.history.prune();
    app.scope = saved.scope;
    app.tab = saved.group ? 'scene' : app.state.extras.length ? 'addons' : 'library';
    app.focus = saved.group ? 'scene' : saved.focus;
    app.selected = app.tools.attachment() || (app.tools.packOnly() ? 'BACK_SCBA' : 'HEAD_PM');
    app.editing = app.hDrag = app.eDrag = false;
    app.pieceId = '';
    app.profileView = false;
    // Reframing within a project preserves DoF. Opening a camera-less
    // project (including V4) must start with the original sharp view.
    if (!saved.camera) {
      delete app.renderer.viewState.focus;
      delete app.renderer.viewState.dof;
    }
    app.camera.rebuild();
    app.camera.frame(app.focus, 'iso');
    if (saved.camera) {
      restoreCamera(app,saved.camera);
      app.camera.repaint();
    }
    app.tools.note(saved.legacy ? '已载入旧项目，保留原始颈长' : '已恢复 ' + app.doc.actors.length + ' 个角色和项目视角');
  }
  on('load', () => $('file').click());
  $('file').onchange = async e => {
    let f = e.target.files[0];
    if (!f) return;
    e.target.value = '';
    const request = ++openRequest;
    try {
      need(f.size <= MAX_FILE_BYTES, '项目文件过大');
      const text = await f.text();
      if (request === openRequest) await openProject(JSON.parse(text));
    } catch (err) {
      app.tools.note('载入失败 · ' + String(err.message).slice(0, 72));
    }
  };
  on('wave', () => {
    if (app.tab === 'scene') return app.tools.note('OBJ 按单人导出，请先切换到人物编辑。多人请用 GLB');
    if (!validExport()) return;
    app.tools.note('正在打包 OBJ 和材质文件…');
    setTimeout(() => {
      saveBlob(app.engine.writer.wave(app.tools.viewScope()), stem() + '_' + app.tools.viewScope() + '_OBJ.zip', 'application/zip');
      app.tools.note('已导出静态 OBJ，单位为毫米');
    }, 80);
  });
  return {
    openProject, validExport
  };
}

export { createSaves };
