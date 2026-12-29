import { cameraOf } from '../project/composition.js';
import { MAX_FILE_BYTES } from '../project/limits.js';
import { $, on, saveBlob } from './dom.js';
import { max, min, round } from '../core/math.js';
import { need } from '../io/mesh-reader.js';

function createSaves(app) {
  function stem() {
    if (app.tab==='scene') return 'Fit_V5_scene_'+app.doc.actors.length;
    return 'Fit_V5_' + app.state.sex + '_' + app.state.kit.upper + '_' + app.state.kit.mask;
  }
  on('download', () => {
    if (app.tab !== 'scene' && !validExport()) return;
    app.camera.rebuild(false);
    saveBlob(app.session.exportGLB(app.doc, app.tab === 'scene', $('rig').checked, app.tools.viewScope(), $('glbGround').checked), stem() + '_' + app.tools.viewScope() + ($('rig').checked ? '_Rig' : '') + '.glb', 'model/gltf-binary');
    app.tools.note('已按当前范围导出 GLB');
  });
  on('picture', () => {
    const ratio = Number($('pngRatio').value)||app.renderer.cv.clientWidth/app.renderer.cv.clientHeight;
    const size = Number($('pngSize').value)||2200;
    const w=round(size*min(1,ratio)),h=round(size/max(1,ratio));
    const snapshot=cameraOf(app.renderer.viewState);
    const cleanName=s=>String(s).replace(/[^\w.\u4e00-\u9fff-]/g,'_');
    const match=app.doc.cameras.find(c=>JSON.stringify(c.camera)===JSON.stringify(snapshot));
    const name=[app.doc.title,app.tab==='scene'?'场景':app.doc.actors.find(a=>a.id===app.doc.active).name,match?.name||'自由机位',new Date().toISOString().slice(0,10)].map(cleanName).join('_');
    try {
      const copy=document.createElement('canvas');
      copy.width=w;copy.height=h;
      app.renderer.draw(w,h,{clean:true,transparent:$('pngTransparent').checked,ground:$('pngGround').checked,grid:$('pngGrid').checked});
      copy.getContext('2d').drawImage(app.renderer.cv,0,0);
      copy.toBlob(b=>b?saveBlob(b,name+'.png','image/png'):app.tools.note('PNG 编码失败'),'image/png');
    } catch(error){app.tools.note(error.message||'PNG 导出失败')}
    finally{app.camera.repaint()}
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
        group: app.tab === 'scene'
      });
      saveBlob(JSON.stringify(data), app.doc.title.replace(/[^\w.\u4e00-\u9fff-]/g, '_') + '.fit.json', 'application/json');
      app.tools.note('已保存整套项目，含角色、挂件、站位与当前视角');
    } catch (e) {
      app.tools.note(e.message || '保存失败');
    }
  });
  function openProject(data, remember=true) {
    const saved = app.session.load(data);
    if (remember) app.history.record();
    app.doc = saved.doc;
    app.scope = saved.scope;
    app.tab = saved.group ? 'scene' : app.state.extras.length ? 'addons' : 'library';
    app.focus = saved.group ? 'scene' : 'full';
    app.selected = app.tools.attachment() || (app.tools.packOnly() ? 'BACK_SCBA' : 'HEAD_PM');
    app.editing = app.hDrag = app.eDrag = false;
    app.pieceId = '';
    app.profileView = false;
    app.camera.rebuild();
    app.camera.frame(app.focus, 'iso');
    if (saved.camera) {
      delete app.renderer.viewState.oblique;
      Object.assign(app.renderer.viewState, saved.camera);
      app.camera.repaint();
    }
    app.tools.note(saved.legacy ? '已载入旧项目，保留原始颈长' : '已恢复 ' + app.doc.actors.length + ' 个角色和项目视角');
  }
  on('load', () => $('file').click());
  $('file').onchange = async e => {
    let f = e.target.files[0];
    if (!f) return;
    e.target.value = '';
    try {
      need(f.size <= MAX_FILE_BYTES, '项目文件过大');
      openProject(JSON.parse(await f.text()));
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
