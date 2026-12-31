import { compose, dot, sub, world } from '../core/math.js';
import { ownerOf } from '../equipment/inventory.js';
import { itemsById } from '../equipment/registry.js';
import { slots } from '../equipment/standard.js';
import { objectTypes } from '../project/objects.js';
import { cameraOf } from '../project/world.js';

const palette = [
  '#e6194b', '#3cb44b', '#4363d8', '#f58231', '#911eb4', '#46f0f0',
  '#f032e6', '#bcf60c', '#fabebe', '#008080', '#e6beff', '#9a6324',
  '#fffac8', '#800000', '#aaffc3', '#808000', '#ffd8b1', '#000075',
  '#808080', '#42d4f4', '#bfef45', '#dcbeff', '#aa6e28', '#ff6f61'
];

function hexUnit(hex) {
  return [
    parseInt(hex.slice(1, 3), 16) / 255,
    parseInt(hex.slice(3, 5), 16) / 255,
    parseInt(hex.slice(5, 7), 16) / 255
  ];
}

function extraColor(index, used) {
  let step = index + 1;
  for (;;) {
    const r = 32 + ((step * 73) % 192);
    const g = 32 + ((step * 137) % 192);
    const b = 32 + ((step * 199) % 192);
    const hex = '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
    if (!used.has(hex)) return hex;
    step++;
  }
}

const pinholeDistance = view => view.focal ? view.focal * view.span / 12 : 0;

// Orthographic shots have no physical eye. Use the same virtual origin as
// the linear depth pass, even when close framing pushes it beyond span.
export function cameraDistances(view, bounds) {
  const distance = pinholeDistance(view) || bounds.refD;
  const offset = view.focus || 0;
  return {
    distanceMm: Math.round(distance * 100) / 100,
    focusOffsetMm: Math.round(offset * 100) / 100,
    focusDistanceMm: Math.round(Math.max(1, distance + offset) * 100) / 100
  };
}

export function depthBounds(layers, include, view, eye, custom = {}) {
  const pinhole = pinholeDistance(view);
  let subMin = Infinity, subMax = -Infinity;
  let flMin = Infinity, flMax = -Infinity;
  for (const layer of layers) {
    for (const n of layer.model.nodes) {
      const t = compose(layer.transform, world(n));
      // Project the local basis once per node instead of allocating a world
      // point and a difference vector for every vertex on each camera move.
      const x = dot(eye, t.r[0]), y = dot(eye, t.r[1]), z = dot(eye, t.r[2]);
      const offset = dot(eye, sub(t.p, view.target));
      for (const [key, mesh] of Object.entries(n.data)) {
        if (include && !include({ layer, n, key })) continue;
        const v = mesh.v;
        for (let i = 0; i < v.length; i += 3) {
          const vz = offset + x * v[i] + y * v[i + 1] + z * v[i + 2];
          if (layer.ground) {
            if (vz < flMin) flMin = vz;
            if (vz > flMax) flMax = vz;
          } else {
            if (vz < subMin) subMin = vz;
            if (vz > subMax) subMax = vz;
          }
        }
      }
    }
  }
  let minVz, maxVz;
  if (Number.isFinite(subMin)) {
    minVz = subMin;
    maxVz = subMax;
  } else if (Number.isFinite(flMin)) {
    minVz = flMin;
    maxVz = flMax;
  } else {
    minVz = -view.span * 0.5;
    maxVz = view.span * 0.5;
  }
  const pad = Math.max(40, (maxVz - minVz) * 0.04);
  minVz -= pad;
  maxVz += pad;
  if (Number.isFinite(flMin)) {
    maxVz = Math.max(maxVz, Math.min(flMax, maxVz + view.span * 0.6));
    minVz = Math.min(minVz, Math.max(flMin, minVz - view.span * 0.75));
  }
  let refD;
  if (pinhole > 0) {
    refD = pinhole;
    maxVz = Math.min(maxVz, refD - 20);
  } else {
    refD = Math.max(Math.ceil(maxVz + 100), Math.round(view.span));
  }
  let nearMm = Math.max(10, Math.round(refD - maxVz));
  let farMm = Math.max(nearMm + 50, Math.round(refD - minVz));
  let auto = true;
  if (custom.autoDepth === false && Number.isFinite(custom.nearMm) && Number.isFinite(custom.farMm) && custom.farMm > custom.nearMm && custom.nearMm >= 1) {
    if (pinhole === 0) refD = Math.max(100, Math.round(view.span));
    nearMm = Math.round(custom.nearMm);
    farMm = Math.round(custom.farMm);
    auto = false;
  }
  return { nearMm, farMm, refD, nearVz: refD - nearMm, farVz: refD - farMm, auto };
}

function classifySegment(layer, n, key) {
  if (layer.ground) return ['ground', { kind: 'ground', name: '世界地面' }];
  if (layer.object) {
    const o = layer.object;
    return ['object:' + o.id, {
      kind: 'object',
      object: o.id,
      objectKind: o.kind,
      name: o.name + '（' + (objectTypes[o.kind]?.name || o.kind) + '）'
    }];
  }
  const actor = layer.actor;
  const owner = ownerOf(n, key);
  if (!owner && /^Hair/.test(n.name)) {
    return [actor.id + ':hair', { kind: 'hair', actor: actor.id, person: actor.name, name: actor.name + ' · 发型' }];
  }
  if (!owner) {
    return [actor.id + ':body', { kind: 'actor', actor: actor.id, person: actor.name, name: actor.name + ' · 人物素体' }];
  }
  if (Object.hasOwn(slots, owner)) {
    const itemKey = actor.state.kit[owner];
    const rec = itemsById[owner + '.' + itemKey];
    return [actor.id + ':slot:' + owner, {
      kind: 'gear',
      actor: actor.id,
      person: actor.name,
      slot: owner,
      item: rec?.id || (owner + '.' + itemKey),
      name: actor.name + ' · ' + slots[owner] + (rec ? '（' + rec.name + '）' : '')
    }];
  }
  const extra = actor.state.extras.find(e => e.id === owner);
  return [actor.id + ':extra:' + owner, {
    kind: 'extra',
    actor: actor.id,
    person: actor.name,
    extra: owner,
    ...(extra?.gearId ? { item: extra.gearId } : {}),
    name: actor.name + ' · 挂件（' + (extra?.label?.replace(/\.(glb|obj)$/i, '') || owner) + '）'
  }];
}

export function segmentPalette(layers, include) {
  const byKey = new Map();
  const used = new Set(['#000000', '#ffffff']);
  const segments = [];
  for (const layer of layers) {
    for (const n of layer.model.nodes) {
      for (const key of Object.keys(n.data)) {
        if (include && !include({ layer, n, key })) continue;
        const [segKey, meta] = classifySegment(layer, n, key);
        if (byKey.has(segKey)) continue;
        const idx = segments.length;
        const color = idx < palette.length && !used.has(palette[idx]) ? palette[idx] : extraColor(idx, used);
        used.add(color);
        const entry = { id: idx + 1, color, rgb: hexUnit(color), ...meta };
        byKey.set(segKey, entry);
        segments.push(entry);
      }
    }
  }
  function colorFor(p) {
    const [segKey] = classifySegment(p.layer, p.n, p.key);
    return byKey.get(segKey)?.rgb || [1, 1, 1];
  }
  return { segments, colorFor };
}

export function cameraManifest(doc, shotName, width, height, alpha, view, bounds, segments) {
  return {
    format: 'fit-camera',
    version: 1,
    project: doc.title,
    shot: shotName,
    units: 'mm',
    image: {
      width,
      height,
      aspect: view.aspect || 'auto',
      transparent: !!alpha
    },
    camera: {
      ...cameraOf(view),
      projection: view.focal ? 'perspective' : 'orthographic',
      focalMm: view.focal || 0,
      sensorHeightMm: 24,
      ...cameraDistances(view, bounds),
      dof: Math.round((view.dof || 0) * 100) / 100
    },
    depth: {
      nearMm: bounds.nearMm,
      farMm: bounds.farMm,
      auto: bounds.auto,
      convention: 'near-white-far-black',
      foregroundRange: [1, 255],
      backgroundValue: 0,
      formula: 'distanceMm = farMm - ((gray - 1) / 254) * (farMm - nearMm)'
    },
    segments: segments.map(({ rgb, ...rest }) => rest)
  };
}
