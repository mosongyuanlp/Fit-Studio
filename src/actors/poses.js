

const jointNames = {
  Pelvis: '骨盆',
  Spine: '上身',
  Neck: '头颈',
  Arm_L: '左肩',
  Arm_R: '右肩',
  Elbow_L: '左肘',
  Elbow_R: '右肘',
  Hand_L: '左腕',
  Hand_R: '右腕',
  Thigh_L: '左髋',
  Thigh_R: '右髋',
  Knee_L: '左膝',
  Knee_R: '右膝',
  Foot_L: '左踝',
  Foot_R: '右踝'
};
const poses = {
  stand: '站立',
  walk: '迈步',
  crouch: '半蹲',
  check: '扶面罩',
  carry: '手持调节器',
  tpose: 'T 形',
  swim: '水平游动',
  rest: '放松站立'
};
function preset(id, side = 1) {
  let p = {};
  for (let key in jointNames) p[key] = [0, 0, 0];
  for (let a of [-1, 1]) {
    let k = a > 0 ? 'L' : 'R',
      set = (n, x, y, z) => p[n + '_' + k] = [x, y, z];
    set('Arm', 5, 0, a * 12);
    set('Elbow', -12, 0, -a * 4);
    set('Thigh', 0, 0, 3 * a);
    set('Foot', 0, a * 6, -3 * a);
    if (id == 'tpose') {
      set('Arm', 0, 0, 90 * a);
      set('Elbow', 0, 0, 0);
    }
    if (id === 'swim') {
      p.Pelvis = [68, 0, 0];
      p.Neck = [-48, 0, 0];
      p.Spine = [6, 0, 0];
      set('Arm', -126, 0, 15 * a);
      set('Elbow', -18, 0, -a * 9);
      set('Thigh', 6 + a * 14, 0, a * 9);
      set('Knee', 18 + a * 9, 0, 0);
      set('Foot', 27, 0, 0);
    }
    if (id === 'rest') {
      p.Pelvis = [0, 4, 3];
      p.Neck = [1, -14, -4];
      p.Spine = [2, -8, -5];
      set('Arm', 3, 3, a > 0 ? 21 : -7);
      set('Elbow', -12, -7, a > 0 ? -19 : 0);
      set('Thigh', a > 0 ? -14 : 3, 0, 3 * a);
      set('Knee', a > 0 ? 19 : 2, 0, 0);
      set('Foot', a > 0 ? -4 : 0, a * 9, 0);
    }
    if (id == 'walk') {
      set('Thigh', -21 * a, 0, 3 * a);
      set('Knee', a == 1 ? 9 : 29, 0, 0);
      set('Foot', a == 1 ? 10 : -22, a * 5, 0);
      set('Arm', a * 22, 0, 9 * a);
      set('Elbow', a == 1 ? -17 : -36, 0, -a * 3);
      p.Spine = [7, 11, 0];
      p.Neck = [-5, -10, 0];
    }
    if (id == 'crouch') {
      set('Thigh', -59, a * 11, a * 7);
      set('Knee', 91, 0, 0);
      set('Foot', -32, 0, -a * 5);
      set('Arm', -5, 0, a * 13);
      set('Elbow', -64, 0, -a * 10);
      p.Spine = [26, 0, 0];
      p.Neck = [-19, 0, 0];
    }
    if (id == 'check' || id == 'carry') {
      p.Neck = id == 'check' ? [4, 0, 0] : [17, 19 * side, 0];
      if (a == side || id == 'check') {
        if (id == 'check') {
          set('Arm', -65, -16 * a, 30 * a);
          set('Elbow', -146, 2 * a, -8 * a);
          set('Hand', 5, a, 22 * a);
        } else {
          set('Arm', -30, 0, 17 * a);
          set('Elbow', -103, 0, -24 * a);
          set('Hand', -4, 0, 0);
        }
      }
    }
  }
  return p;
}

// Left-right mirror: swap the _L/_R joints and flip the yaw and roll
// components. Every joint frame shares its parent's orientation, so
// reflecting the sagittal plane maps Rx(a)·Ry(b)·Rz(c) to Rx(a)·Ry(-b)·Rz(-c).
function mirrorJoints(joints = {}) {
  const out = {};
  for (const name of Object.keys(jointNames)) {
    const swap = name.endsWith('_L') ? name.slice(0, -2) + '_R' : name.endsWith('_R') ? name.slice(0, -2) + '_L' : name;
    const a = joints[swap] || [0, 0, 0];
    out[name] = [a[0], -a[1] || 0, -a[2] || 0];
  }
  return out;
}
function effectivePose(stance, side = 1, joints = {}) {
  const base = preset(Object.hasOwn(poses, stance) ? stance : 'stand', side);
  const out = {};
  for (const name of Object.keys(jointNames)) {
    const a = Object.hasOwn(joints, name) ? joints[name] : base[name];
    out[name] = [a[0] || 0, a[1] || 0, a[2] || 0];
  }
  return out;
}
// Mirror the effective pose (preset plus overrides), not only the overrides,
// so asymmetric presets such as walk or rest flip sides as well.
function mirrorPose(stance, side, joints = {}) {
  return mirrorJoints(effectivePose(stance, side, joints));
}

export { preset, poses, jointNames, effectivePose, mirrorJoints, mirrorPose };
