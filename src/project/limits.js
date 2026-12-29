import { need } from '../io/mesh-reader.js';

// Count a repeated mesh once for file size but once per instance for drawing cost.
export const MAX_ACTOR_PROPS = 20;
export const MAX_ASSET_BYTES = 96000000;
export const MAX_FILE_BYTES = 135000000;

export function verifyProps(meshes) {
  need(meshes.length <= MAX_ACTOR_PROPS, '每人最多放置 20 件配件');
  need(meshes.every(Boolean), '找不到挂件网格');
  need([...new Set(meshes)].reduce((n, m) => n + m.bytes.length, 0) <= 48000000, '此人的挂件超过 48 MB');
  need(meshes.reduce((n, m) => n + m.count, 0) <= 1300000, '此人的挂件超过 130 万面');
}
