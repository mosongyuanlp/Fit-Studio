// Coordinates in millimetres. Zero matches the neutral rig in V4.
export const NECK_RANGE = Object.freeze({ min: -26, max: 24, initial: -12 });

export function neckDelta(value) {
  return Number.isFinite(value)
    ? Math.max(NECK_RANGE.min, Math.min(NECK_RANGE.max, value))
    : NECK_RANGE.initial;
}

/** The collar belongs to the spine. The skull keeps its own rigid pivot.
 * Spread the edit through the intervening rings, never scaling the head. */
export function neckProfile(shape, u, headK) {
  const delta = neckDelta(shape.neckDelta);
  const collar = -181 * u;
  const jaw = -81 * headK;
  const ratio = (jaw - collar + delta) / (jaw - collar);
  function skin(y) {
    if (y <= collar) return y;
    if (y >= jaw) return y + delta;
    return collar + (y - collar) * ratio;
  }
  function hood(y) {
    // The hood is in scaled skull space. Fix the fabric at the neckline.
    const t = Math.min(1, Math.max(0, (-72 - y) / 125));
    return y - (delta / headK) * t;
  }
  return {
    delta, skin, hood,
    pivot: -80 * headK + delta,
    // Redistribute length along both leg segments to keep standing height.
    legAdjustment: -delta,
  };
}
