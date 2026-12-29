import { prop_lamp } from '../equipment/items/prop_lamp.js';
import { prop_watch } from '../equipment/items/prop_watch.js';
import { gearManifest, gearMesh } from '../equipment/package.js';
import { verifyProps, MAX_ASSET_BYTES } from '../project/limits.js';
import { props } from '../extensions/props.js';
import { $, all, fillList, on } from './dom.js';
import { O, add, at, clamp, max, min, world } from '../core/math.js';
import { assetOf, need } from '../io/mesh-reader.js';
import { legacyKit } from '../equipment/catalog.js';

function createExtras(app) {
  const samples = app.engine.samples.examples();
  $('epin').onchange = () => {
    app.eDrag = $('epin').checked;
    app.camera.pins();
  };
  const item = () => app.state.extras.find(o => o.id === app.pieceId);
  fillList('anchorNew', app.engine.anchors.anchors, 'Chest');
  function dimsText() {
    let o = item();
    if (!o) return;
    let m = app.engine.store.bank.get(o.asset);
    $('itemSize').textContent = m.dims.map((x, i) => +(x * o.scale * o.stretch[i] / 1e4).toFixed(1)).join(' × ') + ' mm · ' + m.count.toLocaleString() + ' 面';
  }
  function addonsPanel() {
    let a = app.state.extras;
    $('count').textContent = a.filter(o => o.visible).length + ' / ' + a.length + ' 件显示';
    $('addonTools').hidden = !a.length;
    $('empty').hidden = !!a.length;
    if (!a.length) return;
    if (!item()) app.pieceId = a[0].id;
    let o = item();
    fillList('piece', Object.fromEntries(a.map((q, i) => [q.id, i + 1 + '. ' + q.label + (q.visible ? '' : '（隐藏）')])), app.pieceId);
    fillList('anchor', app.engine.anchors.anchors, o.anchor);
    for (let [k, val] of [['epin', app.eDrag], ['center', o.center], ['enabled', o.visible], ['tint', o.tint]]) $(k).checked = val;
    $('paint').value = o.color;
    $('scaleBox').replaceChildren();
    let box = app.tools.slider('scaleBox', '总比例 %', 1, 400, o.scale, x => {
      o.scale = x;
      dimsText();
    });
    box.b.max = 100000;
    box.b.min = .001;
    box.b.step = 'any';
    box.b.value = o.scale;
    box.b.oninput = () => {
      let x = Number(box.b.value);
      if (x > 0) {
        o.scale = clamp(x, .001, 100000);
        box.a.value = o.scale;
        dimsText();
        app.tools.requestBuild();
      }
    };
    box.b.onchange = () => box.b.value = o.scale;
    for (let i = 0; i < 3; i++) app.tools.slider('scaleBox', 'XYZ'[i] + ' 比例 %', 10, 400, o.stretch[i], x => {
      o.stretch[i] = x;
      dimsText();
    });
    app.hairPanel.transformPanel('partMove', o.id, 1200);
    dimsText();
  }
  function locate() {
    let o = item();
    if (!o || !o.visible) return;
    if (app.scope === 'body') {
      app.scope = 'both';
      app.camera.rebuild();
    }
    let n = app.engine.nodes.find(n => n.name === o.id + '_Mesh');
    if (!n) return;
    let m = app.engine.store.bank.get(o.asset),
      extent = max(...m.dims.map((x, i) => x * o.stretch[i] * o.scale / 1e4));
    app.focus = 'full';
    app.angle = '';
    let yaw = {
      Brow: .48,
      Back: 2.57,
      Wrist_L: 1.05,
      Wrist_R: -1.05
    }[o.anchor] ?? .56;
    app.renderer.setCamera(yaw, .16, max(155, min(3000, extent * 3.1)) * max(1, app.renderer.cv.clientHeight / app.renderer.cv.clientWidth), at(world(n), m.center));
    app.layout.refresh();
    app.camera.repaint();
  }
  function capacity(mesh) {
    const bank = app.engine.store.bank;
    verifyProps([...app.state.extras.map(o => bank.get(o.asset)), mesh]);
    const assets = new Set(app.doc.actors.flatMap(a => a.state.extras.map(o => bank.get(o.asset))));
    assets.add(mesh);
    need([...assets].reduce((n, m) => n + m.bytes.length, 0) <= MAX_ASSET_BYTES, '全场挂件超过 96 MB');
  }
  function installMesh(mesh, anchor) {
    capacity(mesh);
    app.tools.turnOn();
    app.scope = 'both';
    let o = app.engine.assets.addMesh(app.state, mesh, anchor);
    app.pieceId = o.id;
    if (mesh.label.toLowerCase().endsWith('.obj') && max(...mesh.dims) < 2) o.scale = 100000;
    return o;
  }
  function installSample(k, label, anchor = k, offset = null) {
    app.history.record();
    try {
      let mesh = assetOf(samples[k].buffer, label),
        o = installMesh(mesh, anchor);
      if(offset) app.state.offsets[o.id]=[...offset];
      o.center = false;
      if (k === 'Brow' && !['pack', 'none'].includes(app.state.mode)) app.state.offsets[o.id] = [0, 24, 13];
      app.camera.rebuild();
      locate();
    } catch (e) {
      app.tools.note(e.message);
    }
  }
  on('sample', () => installSample(prop_lamp.anchors[0], prop_lamp.label+'.glb'));
  on('watch', () => installSample(prop_watch.anchors[0], prop_watch.label+'.glb'));
  for(const prop of props){
    const b=document.createElement('button');
    b.textContent='＋ '+prop.label;
    b.id='prop_'+prop.id;
    b.onclick=()=>installSample(prop.id, prop.label+'.glb', prop.anchor, prop.offset);
    $('propButtons').append(b);
  }
  on('clean', () => {
    app.history.record();
    app.tools.turnOn();
    legacyKit(app.state, 'none');
    app.state.grip = false;
    app.scope = 'both';
    app.camera.rebuild();
    app.camera.frame('full', 'iso');
  });
  on('importBtn', () => $('importFile').click());
  $('importFile').onchange = async e => {
    let files = Array.from(e.target.files);
    e.target.value = '';
    if (!files.length) return;
    let anchor = $('anchorNew').value,
      n = 0;
    app.history.record();
    let err = '';
    const consumed=new Set();
    // Packages are local data: a manifest and the exact GLB selected together.
    for (let f of files.filter(f=>f.name.toLowerCase().endsWith('.fitgear.json'))) try {
      need(f.size<=65536,'装备说明文件超过 64 KB');
      const manifest=gearManifest(JSON.parse(await f.text()),app.engine.anchors.anchors);
      const matches=files.filter(x=>x.name===manifest.file);
      need(matches.length===1,'请选择装备说明和同名 GLB 模型');
      const modelFile=matches[0];consumed.add(modelFile);
      need(modelFile.size<=24000000,'文件超过 24 MB');
      const o=installMesh(gearMesh(manifest,await modelFile.arrayBuffer()),manifest.anchor);
      o.center=false;o.scale=manifest.scale;
      o.gearId=manifest.id;o.gearRevision=manifest.revision;
      app.state.offsets[o.id]=manifest.offset;
      app.state.angles[o.id]=manifest.rotation;
      n++;
    } catch(e) {err=f.name+' · '+e.message;break}
    if(!err)for (let f of files.filter(f=>!consumed.has(f)&&!f.name.toLowerCase().endsWith('.fitgear.json'))) try {
      need(f.size <= 24000000, '文件超过 24 MB');
      let mesh = assetOf(await f.arrayBuffer(), f.name);
      installMesh(mesh, anchor);
      n++;
    } catch (e) {
      err = f.name + ' · ' + e.message;
      break;
    }
    if (n) {
      app.camera.rebuild();
      locate();
    }
    app.tools.note(err || '已加装 ' + n + ' 件，挂点为' + app.engine.anchors.anchors[anchor]);
  };
  $('piece').onchange = () => {
    app.pieceId = $('piece').value;
    addonsPanel();
    app.camera.pins();
  };
  $('anchor').onchange = () => {
    app.history.record();
    item().anchor = $('anchor').value;
    app.tools.resetPart(app.pieceId);
    app.camera.rebuild();
    locate();
  };
  on('locate', locate);
  for (let [key, name] of [['enabled', 'visible'], ['center', 'center'], ['tint', 'tint']]) $(key).onchange = () => {
    app.history.record();
    item()[name] = $(key).checked;
    app.camera.rebuild();
  };
  $('paint').onpointerdown = app.history.record;
  $('paint').oninput = () => {
    let o = item();
    o.tint = true;
    o.color = $('paint').value;
    $('tint').checked = true;
    app.tools.requestBuild();
  };
  for (let b of all('[data-rate]')) b.onclick = () => {
    app.history.record();
    let o = item();
    o.scale = 100 * (app.engine.store.bank.get(o.asset).bytes[0] === 103 ? .001 : 1) * Number(b.dataset.rate);
    app.camera.rebuild();
    locate();
  };
  on('partZero', () => {
    app.history.record();
    app.tools.resetPart(app.pieceId);
    item().scale = 100;
    item().stretch = [100, 100, 100];
    app.camera.rebuild();
    locate();
  });
  on('copy', () => {
    let p = item();
    try {
      capacity(app.engine.store.bank.get(p.asset));
    } catch (e) {
      app.tools.note(e.message);
      return;
    }
    app.history.record();
    let o = {
      ...p,
      id: 'Extra' + ++app.engine.store.uid,
      stretch: [...p.stretch],
      label: (p.label + ' 副本').slice(0, 96)
    };
    app.state.extras.push(o);
    app.state.offsets[o.id] = add(app.state.offsets[p.id] || O, [45, 0, 0]);
    app.state.angles[o.id] = [...(app.state.angles[p.id] || O)];
    app.pieceId = o.id;
    app.camera.rebuild();
    locate();
  });
  on('remove', () => {
    app.history.record();
    app.state.extras = app.state.extras.filter(o => o.id !== app.pieceId);
    app.tools.resetPart(app.pieceId);
    app.pieceId = '';
    app.camera.rebuild();
    app.camera.frame('full', 'iso');
  });
  return {
    addonsPanel,
    capacity,
    installMesh,
    locate,
    item
  };
}

export { createExtras };
