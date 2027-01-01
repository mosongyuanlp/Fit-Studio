import { gearIdentity } from '../project/actor-codec.js';
import { $, on, saveBlob, uiButton } from './dom.js';
import { defaults } from '../core/defaults.js';
import { effectivePose, jointNames, mirrorJoints, poses } from '../actors/poses.js';
import { assetOf, b64, need } from '../io/mesh-reader.js';
import { O } from '../core/math.js';

function createShelf(app) {
  const catalogue = new Map(), listeners = [];
  let dbLib = null,
    stored = false;
  function notify() {
    refreshOwned();
    for (const fn of listeners) fn();
  }
  function refreshOwned() {
    $('owned').replaceChildren();
    let query = $('qStock').value?.trim().toLowerCase() || '',
      visible = 0;
    for (let [id, entry] of catalogue) {
      if (query && !entry.name.toLowerCase().includes(query)) continue;
      let row = document.createElement('div');
      row.className = 'row';
      let desc = document.createElement('b');
      desc.textContent = entry.type === 'outfit' ? '套装' : entry.type === 'pose' ? '姿势' : app.engine.anchors.anchors[entry.anchor] || '挂件';
      let name = document.createElement('span');
      name.textContent = entry.name;
      name.title = entry.name;
      row.append(desc, name);
      uiButton(entry.type === 'pose' ? '套用' : '穿戴', () => applyOwned(id), row, 'tiny sideAction');
      uiButton('移除', () => {
        if (confirm('从个人库移除「' + entry.name + '」？当前场景里的物件会保留。')) {
          removeEntry(id);
        }
      }, row);
      $('owned').append(row);
      visible++;
    }
    if (!visible) {
      let p = document.createElement('p');
      p.className = 'hint';
      p.textContent = query ? '没有匹配项。' : '保存一套穿搭、姿势，或从「挂件」收录外部模型。';
      $('owned').append(p);
    }
    $('shelfStatus').textContent = catalogue.size + ' 件 · ' + (dbLib ? '本机库' : '当前会话');
  }
  function openStock(persist=true) {
    notify();
    if(!persist)return;
    try {
      let req = indexedDB.open('fitStudioWardrobe4', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('items');
      req.onsuccess = () => {
        dbLib = req.result;
        let tx = dbLib.transaction('items', 'readonly').objectStore('items').openCursor();
        tx.onsuccess = () => {
          let c = tx.result;
          if (c) {
            if (!catalogue.has(c.key)) catalogue.set(c.key, c.value);
            c.continue();
          } else notify();
        };
      };
      req.onerror = () => {
        dbLib = null;
        notify();
      };
    } catch {
      dbLib = null;
    }
  }
  function writeStock(id, val) {
    try {
      if (!dbLib) throw Error('session');
      let tx = dbLib.transaction('items', 'readwrite'),
        o = tx.objectStore('items');
      if (val) o.put(val, id);else o.delete(id);
      tx.onabort = () => {
        dbLib = null;
        notify();
        app.tools.note('浏览器未能持久保存，请导出库文件备份');
      };
    } catch {
      app.tools.note('本次会话可用，请用「导出库文件」保留个人库');
    }
  }
  function newStock(obj) {
    let id = Date.now().toString(36) + '-' + (++app.engine.store.uid).toString(36);
    catalogue.set(id, obj);
    writeStock(id, obj);
    notify();
    return id;
  }
  function removeEntry(id) {
    if (!catalogue.has(id)) return false;
    catalogue.delete(id);
    writeStock(id, null);
    notify();
    return true;
  }
  function poseEntries() {
    return [...catalogue.entries()].filter(([, entry]) => entry?.type === 'pose');
  }
  function savePose(rawName) {
    const base = Object.hasOwn(poses, app.state.stance) ? app.state.stance : 'stand';
    const fallback = (poses[base] || '姿势') + ' ' + (poseEntries().length + 1);
    const name = (String(rawName || '').trim() || fallback).slice(0, 72);
    const entry = { type: 'pose', name, stance: base, joints: effectivePose(base, app.state.side, app.state.joints) };
    checkEntry(entry);
    const id = newStock(entry);
    return { id, entry };
  }
  function updatePose(id, patch) {
    const prior = catalogue.get(id);
    if (prior?.type !== 'pose') return null;
    const next = { ...prior, ...patch };
    checkEntry(next);
    catalogue.set(id, next);
    writeStock(id, next);
    notify();
    return next;
  }
  function styleSnapshot() {
    let q = JSON.parse(JSON.stringify(app.state));
    for (let k of ['offsets', 'angles']) for (let id of Object.keys(q[k])) if (/^(Extra|Hair)/.test(id)) delete q[k][id];
    return {
      kit: q.kit,
      mode: q.mode,
      suit: q.suit,
      color: q.color,
      lower: q.lower,
      separation: q.separation,
      fitX: q.fitX,
      fitY: q.fitY,
      fitZ: q.fitZ,
      packSize: q.packSize,
      shoulder: q.shoulder,
      waist: q.waist,
      hoseDrop: q.hoseDrop,
      glass: q.glass,
      tank: q.tank,
      side: q.side,
      angles: q.angles,
      offsets: q.offsets,
      showStrap: q.showStrap,
      showHose: q.showHose
    };
  }
  function applyOwned(id, options = {}) {
    let o = catalogue.get(id);
    if (!o) return;
    try {
      if (o.type === 'pose') {
        checkEntry(o);
        app.history.record();
        app.tools.turnOn();
        const base = effectivePose(o.stance, 1, o.joints);
        app.state.stance = o.stance;
        app.state.joints = options.mirror ? mirrorJoints(base) : base;
        app.layout.avatarPanel();
        app.camera.rebuild();
        app.tools.note((options.mirror ? '已镜像套用姿势「' : '已套用姿势「') + o.name + '」，可一步撤销');
      } else if (o.type === 'outfit') {
        let q = app.engine.assets.restoreProject({
          format: 'fit4',
          state: {
            ...defaults(),
            ...o.style,
            extras: []
          },
          assets: {}
        });
        app.history.record();
        app.tools.turnOn();
        let keep = ['offsets', 'angles'].map(k => Object.fromEntries(Object.entries(app.state[k]).filter(([key]) => /^(Hair|Extra)/.test(key))));
        for (let k of Object.keys(styleSnapshot())) app.state[k] = q[k];
        Object.assign(app.state.offsets, keep[0]);
        Object.assign(app.state.angles, keep[1]);
        app.state.grip = false;
        app.scope = 'both';
        app.camera.rebuild();
        app.camera.frame('all', 'iso');
      } else {
        let bytes = Uint8Array.from(atob(o.bytes), a => a.charCodeAt(0)),
          mesh = assetOf(bytes.buffer, o.name);
        app.extras.capacity(mesh);
        app.history.record();
        let it = app.extras.installMesh(mesh, o.anchor);
        fitOwned(app.state,it,o);
        app.camera.rebuild();
        app.extras.locate();
        app.tools.note('已加装，可到「挂件」继续微调');
      }
    } catch {
      app.tools.note('无法穿戴此条目，请检查模型和场景容量');
    }
  }
  on('pinLook', () => {
    let name = prompt('保存服饰、面部和背负组合。自定义挂件请单独收录。', app.tools.describe());
    if (name?.trim()) {
      newStock({
        type: 'outfit',
        name: name.trim().slice(0, 72),
        style: styleSnapshot()
      });
      app.closet.goShelf();
    }
  });
  on('collect', () => {
    let o = app.extras.item();
    if (!o) return;
    let name = prompt('为此配件命名，挂点和微调量也会保存。', o.label);
    if (!name?.trim()) return;
    let m = {
      type: 'item', ...gearIdentity(o),
      name: name.trim().slice(0, 80),
      bytes: b64(app.engine.store.bank.get(o.asset).bytes),
      p: [...(app.state.offsets[o.id] || O)],
      r: [...(app.state.angles[o.id] || O)]
    };
    for (let k of ['anchor', 'scale', 'stretch', 'color', 'tint', 'center']) m[k] = Array.isArray(o[k]) ? [...o[k]] : o[k];
    newStock(m);
    app.closet.goShelf();
  });
  function fitOwned(state,it,o) {
    for (let k of ['color', 'center', 'scale', 'stretch', 'tint']) it[k] = Array.isArray(o[k]) ? [...o[k]] : o[k];
    Object.assign(it,gearIdentity(o));
    state.offsets[it.id] = [...o.p];
    state.angles[it.id] = [...o.r];
  }
  function checkEntry(q) {
    gearIdentity(q);
    need(typeof q.name === 'string' && q.name.trim().length > 0 && q.name.length <= 96, '预设名称无效');
    let vec = (v, a, b) => Array.isArray(v) && v.length === 3 && v.every(x => Number.isFinite(x) && x >= a && x <= b);
    if (q.type === 'pose') {
      need(Object.hasOwn(poses, q.stance) && q.joints && typeof q.joints === 'object' && !Array.isArray(q.joints), '姿势预设格式无效');
      for (const [k, v] of Object.entries(q.joints)) {
        need(Object.hasOwn(jointNames, k) && vec(v, -180, 180), '姿势关节数据无效 · ' + k);
      }
      return;
    }
    if (q.type === 'outfit') {
      app.engine.assets.restoreProject({
        format: 'fit4',
        state: {
          ...defaults(),
          ...q.style,
          extras: []
        },
        assets: {}
      });
      return;
    }
    need(q.type === 'item' && Object.hasOwn(app.engine.anchors.anchors, q.anchor) && vec(q.p, -2000, 2000) && vec(q.r, -180, 180) && vec(q.stretch, 10, 400) && Number.isFinite(q.scale) && q.scale >= .001 && q.scale <= 100000 && /^#[0-9a-f]{6}$/i.test(q.color) && q.bytes.length < 33000000);
    return assetOf(Uint8Array.from(atob(q.bytes), a => a.charCodeAt(0)).buffer, q.name);
  }
  function exportPoses() {
    const items = poseEntries().map(([, entry]) => entry);
    if (!items.length) return app.tools.note('请先保存至少一个个人姿势预设');
    saveBlob(JSON.stringify({
      format: 'wardrobe4',
      items
    }), 'FitStudio_Poses.json', 'application/json');
    app.tools.note('已导出 ' + items.length + ' 组姿势预设');
  }
  function importLibrary(d) {
    need(d?.format === 'wardrobe4' && Array.isArray(d.items));
    for (let o of d.items) checkEntry(o);
    let n = 0;
    for (let o of d.items) {
      let dup = [...catalogue.values()].some(t => t.name === o.name && JSON.stringify(t) === JSON.stringify(o));
      if (!dup) {
        newStock(o);
        n++;
      }
    }
    app.tools.note('个人库新增 ' + n + ' 项');
    return n;
  }
  $('qStock').oninput = () => refreshOwned();
  on('saveLibrary', () => {
    if (!catalogue.size) return app.tools.note('请先收录配件或保存套装');
    saveBlob(JSON.stringify({
      format: 'wardrobe4',
      items: [...catalogue.values()]
    }), 'FitStudio_Wardrobe.json', 'application/json');
  });
  on('loadLibrary', () => $('libFile').click());
  $('libFile').onchange = async e => {
    let f = e.target.files[0];
    if (!f) return;
    e.target.value = '';
    try {
      importLibrary(JSON.parse(await f.text()));
    } catch {
      app.tools.note('请选择有效的装备库 JSON');
    }
  };
  return {
    openStock,
    applyOwned,
    checkEntry, fitOwned,
    poseEntries, savePose, updatePose, removeEntry,
    exportPoses, importLibrary,
    isPersistent: () => !!dbLib,
    subscribe: fn => listeners.push(fn),
    catalogue
  };
}

export { createShelf };
