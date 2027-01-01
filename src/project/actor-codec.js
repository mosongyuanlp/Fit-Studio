import { verifyProps, MAX_ACTOR_PROPS } from './limits.js';
import { assetOf, b64, need } from '../io/mesh-reader.js';
import { hairPointSpecs, setHairPoint } from '../actors/hair-points.js';
import { chinLimits, cuts, defaults, hairBase, hairLimits } from '../core/defaults.js';
import { jointNames, poses } from '../actors/poses.js';
import { clamp, max, tint } from '../core/math.js';
import { fineShape, linkFigure, linkedKeys, measureList, measurements, syncAnatomy } from '../actors/measurements.js';
import { equipmentPresent, legacyKit, syncMode, wardrobe } from '../equipment/catalog.js';
import { neckDelta } from '../actors/neck.js';
import { draftIdentity } from '../equipment/import.js';
import { setSeparation } from '../equipment/inspection.js';
import { gasDyes } from '../equipment/standard.js';

export function gearIdentity(o){
  if(o.gearId===undefined)return {};
  if(o.gearRevision!==undefined)return draftIdentity(o.gearId,o.gearRevision);
  need(typeof o.gearId==='string' && /^extra\.[A-Za-z][A-Za-z0-9_-]{0,47}$/.test(o.gearId) &&
    [o.gearVersion,o.source,o.license].every(v=>typeof v==='string' && v.length<=96),'请检查挂件来源信息');
  const meta={gearId:o.gearId,gearVersion:o.gearVersion,source:o.source,license:o.license};
  for(const k of ['material','description']){
    if(typeof o[k]==='string' && o[k].trim() && o[k].length<=160)meta[k]=o[k];
  }
  return meta;
}

export function findBankEntry(bank, label, bytes, kind = 'mesh') {
  for (const entry of bank.entries()) {
    const m = entry[1];
    if ((m.kind || 'mesh') !== kind || m.label !== label || m.bytes.byteLength !== bytes.byteLength) continue;
    let same = true;
    for (let i = 0; i < bytes.byteLength; i++) {
      if (m.bytes[i] !== bytes[i]) { same = false; break; }
    }
    if (same) return entry;
  }
  return null;
}

function createAssets(ctx) {
  const {
    anchors
  } = ctx.anchors;
  function addMesh(s, mesh, anchor = 'Chest') {
    const existing = findBankEntry(ctx.store.bank, mesh.label, mesh.bytes);
    const key = existing ? existing[0] : 'asset' + ++ctx.store.uid;
    if (!existing) ctx.store.bank.set(key, mesh);
    let item = {
      asset: key,
      id: 'Extra' + ++ctx.store.uid,
      label: mesh.label,
      anchor,
      visible: true,
      center: true,
      scale: 100,
      stretch: [100, 100, 100],
      tint: false,
      color: '#c68d32'
    };
    s.extras.push(item);
    return item;
  }
  function project(s, scope) {
    let assets = {};
    for (let o of s.extras) if (!assets[o.asset]) {
      let m = ctx.store.bank.get(o.asset);
      assets[o.asset] = {
        name: m.label,
        data: b64(m.bytes)
      };
    }
    return {
      format: 'fit4',
      state: s,
      scope,
      assets
    };
  }
  function restoreProject(d) {
    need(['fit4', 'pmfit3', 'pmfit1'].includes(d.format), '请选择本工作台的项目文件');
    let s = defaults(),
      a = d.state,
      legacy = d.format == 'pmfit1',
      ok = c => typeof c == 'string' && /^#[0-9a-f]{6}$/i.test(c),
      vec = (v, l, h) => Array.isArray(v) && v.length === 3 && v.every(x => Number.isFinite(x) && x >= l && x <= h);
    need(['F', 'M'].includes(a.sex) && Object.hasOwn(poses, a.stance) && ['scba', 'loose', 'filter', 'bare', 'pack', 'none'].includes(a.mode) && [-1, 1].includes(a.side) && ['silver', 'sage'].includes(a.tank) && ok(a.color));
    for (let k of ['sex', 'stance', 'mode', 'tank', 'color', 'side']) s[k] = a[k];
    for (let k of ['skin', 'suit']) if (ok(a[k])) s[k] = a[k];
    for (let [k, v] of Object.entries(s)) {
      if (typeof v === 'boolean') s[k] = !!a[k];
      if (typeof v === 'number' && Number.isFinite(a[k])) s[k] = clamp(a[k], -500, 500);
    }
    for (let [k, [, lo, hi]] of Object.entries(measureList)) {
      if (k === 'weight' && legacy) s[k] = measurements(a.sex).weight;
      s[k] = clamp(s[k], lo, hi);
    }
    for (const k of linkedKeys) if (legacy || Object.hasOwn(a.locks ?? {}, k)) s.locks[k] = legacy || !!a.locks[k];
    if (d.format === 'fit4') {
      for (let [k, spec] of Object.entries(wardrobe)) {
        if (a.kit && Object.hasOwn(spec[1], a.kit[k])) s.kit[k] = a.kit[k];
      }
      for (let k of ['pants', 'trim', 'equip', 'rubber', 'gloveColor', 'bootColor', 'divatorBody', 'divatorFrame', 'tank', 'color', ...gasDyes]) if (ok(a.kit?.[k])) s.kit[k] = a.kit[k];
      if(typeof a.kit?.showCanister==='boolean')s.kit.showCanister=a.kit.showCanister;
      if(a.kit?.hoodOverride===true && ok(a.kit.rubber))s.kit.hoodOverride=true;
      for (let [k, [, l, h]] of Object.entries(fineShape)) if (Number.isFinite(a.shape?.[k])) s.shape[k] = clamp(a.shape[k], l, h);
      syncMode(s);
      setSeparation(s,a.separation);
    } else {
      legacyKit(s, s.mode);
      s.kit.pants = tint(s.suit, .72);
      s.kit.trim = tint(s.suit, 1.4);
      for (let k of ['bust', 'waistCm', 'hips', 'shoulders']) s.locks[k] = true;
    }
    s.shape.neckDelta = neckDelta(a.shape?.neckDelta ?? 0);
    if (!legacy) linkFigure(s);else syncAnatomy(s);
    for (let k of ['fitX', 'fitY', 'fitZ', 'packSize']) s[k] = clamp(s[k], 65, 140);
    s.glass = clamp(s.glass, 4, 75);
    for (let k of ['offsets', 'angles', 'joints']) for (let [id, v] of Object.entries(a[k] || {})) {
      let l = k == 'offsets' ? 2000 : 180;
      if (/^[A-Z][A-Za-z_0-9]{0,63}$/.test(id) && vec(v, -l, l) && (k != 'joints' || Object.hasOwn(jointNames, id))) s[k][id] = v;
    }
    for (let [k, [, lo, hi]] of Object.entries(chinLimits)) if (Number.isFinite(a.lower?.[k])) s.lower[k] = clamp(a.lower[k], lo, hi);
    let h = s.hair = hairBase(s.sex);
    if (legacy) h.style = 'none';else {
      let q = a.hair || {};
      if (Object.hasOwn(cuts, q.style)) h.style = q.style;
      if (ok(q.color)) h.color = q.color;
      h.tuck = !!q.tuck;
      for (let [k, [lo, hi]] of Object.entries(hairLimits)) if (Number.isFinite(q[k])) h[k] = clamp(q[k], lo, hi);
      if(q.points)for(const id of Object.keys(hairPointSpecs(h.style)))setHairPoint(h,id,q.points[id]);
      let ids = new Set(),
        assets = ctx.store.decoded || new Map();
      need(Array.isArray(a.extras) && a.extras.length <= MAX_ACTOR_PROPS);
      for (let o of a.extras) {
        need(/^Extra[0-9]{1,8}$/.test(o.id) && !ids.has(o.id) && Object.hasOwn(anchors, o.anchor) && ok(o.color) && vec(o.stretch, 10, 400) && Number.isFinite(o.scale) && o.scale >= .001 && o.scale <= 100000 && /^asset[0-9]+$/.test(o.asset));
        ids.add(o.id);
        ctx.store.uid = max(ctx.store.uid, +o.id.slice(5) + 1);
        if (!assets.has(o.asset)) {
          const blob = d.assets?.[o.asset];
          need(typeof blob?.data === 'string' && blob.data.length <= 32000000 && typeof blob.name === 'string', '挂件数据缺失或过大');
          let bytes = Uint8Array.from(atob(blob.data), c => c.charCodeAt(0)),
            m = assetOf(bytes.buffer, blob.name);
          let key = 'asset' + ++ctx.store.uid;
          ctx.store.bank.set(key, m);
          assets.set(o.asset, key);
        }
        s.extras.push({
          asset: assets.get(o.asset),
          id: o.id,
          label: String(o.label).slice(0, 96),
          ...gearIdentity(o),
          anchor: o.anchor,
          visible: !!o.visible,
          center: !!o.center,
          scale: o.scale,
          stretch: o.stretch,
          tint: !!o.tint,
          color: o.color
        });
      }
    }
    verifyProps(s.extras.map(o => {
      const m = ctx.store.bank.get(o.asset);
      return m && (m.kind || 'mesh') === 'mesh' ? m : null;
    }));
    if (!equipmentPresent(s)) s.guide = true;
    return s;
  }
  return {
    addMesh,
    restoreProject,
    project
  };
}

export { createAssets };
