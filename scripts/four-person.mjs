// Shared by the offline diagnostic page and the desktop regression. This
// function runs only in a disposable editor, never in the user's project.
export async function measureFour(app) {
  const $ = id => document.getElementById(id);
  const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
  const { renderer, camera } = app;
  const canvas = renderer.cv, gl = canvas.getContext('webgl2');
  const pixel = new Uint8Array(4);
  function finish() {
    // A readback waits for the GPU too. CPU submission time alone is misleading.
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    if (gl.isContextLost() || gl.getError() !== gl.NO_ERROR) throw Error('四人场景绘制失败');
  }
  const started = performance.now();
  if (app.tab !== 'scene') document.querySelector('[data-tab=scene]').click();
  app.compose.close();
  app.joints.show(false);
  const clone = document.querySelector('[data-spawn=copy]');
  for (const actor of app.doc.actors.slice(0, 2)) {
    if (app.doc.actors.length === 4) break;
    app.cast.select(actor.id);
    clone.click();
  }
  $('arrange').click();
  if (app.layers.length !== 4 || !clone.disabled || new Set(app.layers.map(l => l.model)).size !== 4) {
    throw Error('四人独立图层或人数上限异常');
  }
  finish();
  const setupMs = Math.round(performance.now() - started);
  const view = renderer.viewState, initial = view.yaw;
  const dimensions = () => `${canvas.width}×${canvas.height}`;
  const fullSize = dimensions();
  const full = [], moving = [];
  let movingSize;
  try {
    // Alternate the order and render the same angles in both modes. Exclude
    // warm-up and the framebuffer resize at the start of each group.
    for (const fast of [false, true, true, false]) {
      for (let i = 0; i <= 4; ++i) {
        await frame();
        view.yaw = initial + i * 0.045;
        const start = performance.now();
        camera.repaint(fast);
        finish();
        const ms = performance.now() - start;
        if (fast) movingSize = dimensions();
        if (i) (fast ? moving : full).push(ms);
      }
    }
  } finally {
    view.yaw = initial;
    camera.repaint();
  }
  if (dimensions() !== fullSize) throw Error('停止拖动后没有恢复清晰预览');
  function summary(values) {
    values.sort((a,b) => a-b);
    const mid = values.length / 2;
    return { medianMs: +((values[mid-1]+values[mid])/2).toFixed(1), maxMs: +values.at(-1).toFixed(1) };
  }
  return {
    setupMs, triangles:renderer.parts.reduce((sum,p) => sum+p.count/3, 0),
    fullSize, movingSize, full:summary(full), moving:summary(moving)
  };
}
