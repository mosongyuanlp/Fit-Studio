import { modelKey } from '../equipment/registry.js';
import { gasMasks } from '../equipment/standard.js';
import { $, all, on } from './dom.js';
import { I, O, PI, abs, add, at, clamp, cos, cross, dot, hypot, max, min, mix, mul, round, sin, sub, world } from '../core/math.js';
import { projection } from '../render/webgl.js';
import { wardrobe } from '../equipment/catalog.js';
import { ownerOf } from '../equipment/inventory.js';
import { createPreview } from './preview.js';

function createCamera(app) {
  let drag = null,
    contacts = new Map(),
    pinch = null,
    accelerate = true;
  const preview=createPreview((build,fast)=>build?rebuild(false,fast):repaint(fast));
  function request(build=false){
    preview.request(build,accelerate);
  }
  on('motionPreview',()=>{
    accelerate=!accelerate;
    const button=$('motionPreview');
    button.classList.toggle('active',accelerate);
    button.setAttribute('aria-pressed',String(accelerate));
    preview.finish();
    app.tools.note(accelerate?'拖动时降低预览分辨率，停下恢复清晰':'拖动时保持完整预览分辨率');
  });
  function pins() {
    $('pins').replaceChildren();
    if(app.compose?.isOpen())return;
    app.fitCheck.pins();
    if(app.tab==='scene')app.sceneFit.pins();
    if(app.tab==='pose'||app.tab==='scene')return app.joints.pins();
    if (app.focus === 'scene') return;
    if(app.tab==='hair'&&!app.hDrag)return app.hairEdit.pins();
    let pick = app.tab === 'hair' && app.hDrag && app.tools.viewScope() !== 'gear' ? app.hairPick : app.tab === 'addons' && app.eDrag && app.tools.viewScope() !== 'body' ? app.pieceId : app.editing && app.tab === 'gear' && app.tools.viewScope() !== 'body' ? app.selected : null;
    if (!pick || !app.engine.handles[pick]) return;
    for (let [id, h] of Object.entries(app.engine.handles)) {
      if (h.category != app.engine.handles[pick].category || h.category == 'fit' && id != pick) continue;
      let p = app.tools.offset(h),
        v = sub(p, app.renderer.viewState.target),
        [x, y, z] = app.renderer.camera(),
        w = app.renderer.cv.clientWidth,
        b = app.renderer.cv.clientHeight,
        [ox,oy,oz] = projection(app.renderer.viewState),
        k = b / app.renderer.viewState.span / Math.max(.01,1-dot(z,v)*oz);
      let el = document.createElement('button');
      el.className = 'pin' + (id == pick ? ' sel' : '');
      el.dataset.pin = id;
      el.style.left = w * (1+ox) / 2 + dot(x, v) * k + 'px';
      el.style.top = b * (1-oy) / 2 - dot(y, v) * k + 'px';
      el.setAttribute('aria-label', h.label);
      $('pins').append(el);
    }
  }
  function repaint(moving=false) {
    app.compose?.syncView(moving);
    if(moving)app.renderer.drawMoving();
    else app.renderer.draw();
    pins();
  }
  function updateTag(){
    const s=app.state, kit=s.kit;
    const mask=wardrobe.mask[1][kit.mask];
    const face=['divator',...gasMasks].includes(modelKey('mask',kit.mask))?mask:mask+' / '+wardrobe.air[1][kit.air];
    const scope=app.tools.viewScope();
    const label=scope==='body'||!app.tools.hasGear()
      ? scope==='gear'?'外加配件':(s.sex==='F'?'女':'男')+' · '+s.height+' cm'
      : app.tools.hasFace()?face:wardrobe.pack[1][kit.pack];
    const info=app.focus==='head' && app.tools.hasAir() && scope!=='body'?'面罩特写':
      (app.renderer.parts.filter(app.tools.showPart).reduce((n,p)=>n+p.count,0)/3000).toFixed(1)+'k △';
    $('tag').textContent=app.focus==='scene'?app.doc.actors.length+' 人同框  ·  '+app.doc.title:label+'  ·  '+info;
  }
  function rebuild(sync = true, moving = false) {
    if(!moving)preview.reset();
    app.tools.chooseScope();
    app.update();
    app.advisor?.sync();
    app.poseAdvisor?.sync();
    app.lookAdvisor?.sync();
    app.figureAdvisor?.sync();
    app.outfit?.sync();
    app.director?.sync();
    app.lightAdvisor?.sync();
    app.gearFiles.sync();
    if (sync) app.layout.refresh();
    else if(app.tab==='scene' && app.stageLayers.some(l=>l.object?.parent))app.cast.plot();
    repaint(moving);
    updateTag();
  }
  function frame(f = app.focus, ang = app.angle || 'iso', slot = null) {
    app.profileView = false;
    if (app.tab === 'scene') f = 'scene';
    app.focus = f === 'scene' ? f : f == 'full' && app.state.guide ? 'full' : !app.state.guide && app.tools.headOnly() ? 'head' : !app.state.guide && app.tools.packOnly() ? 'pack' : f;
    app.angle = ang;
    for (let el of all('[data-focus]')) el.disabled = app.tools.headOnly() && el.dataset.focus != 'head' || app.tools.packOnly() && el.dataset.focus != 'pack';
    let [yaw, pitch] = {
      iso: app.focus == 'pack' ? [2.55, .22] : app.focus == 'head' ? app.state.mode == 'filter' ? [-.492 * app.state.side, .108] : [.567 * app.state.side, app.state.mode == 'bare' ? -.056 : .048] : [.52, .19],
      front: [0, 0],
      side: [PI / 2, 0],
      back: [PI, 0],
      top: [.001, PI / 2 - .001]
    }[app.angle] || [.59, .18];
    let wide = app.renderer.cv.clientWidth / max(1, app.renderer.cv.clientHeight),
      size,
      center;
    if (app.focus == 'head') {
      if (ang==='iso' && modelKey('mask',app.state.kit.mask)==='divator') [yaw,pitch]=[-.58,.11];
      if (ang==='iso' && gasMasks.includes(modelKey('mask',app.state.kit.mask))) [yaw,pitch]=[-.44*app.state.side,.04];
      size = app.state.mode == 'loose' && !app.state.grip ? 502 : app.state.mode == 'filter' ? 355 : app.state.mode == 'bare' ? 321 : 341;
      center = at(world(app.engine.roots.mask), [app.state.mode == 'filter' ? app.state.side * 20 : 0, app.state.mode == 'loose' && !app.state.grip ? -64 : -20, 21]);
      if (modelKey('air',app.state.kit.air) === 'snorkel') {
        size = 503;
        center[1] += 77;
      }
      if (!app.tools.proNow()) size = max(size, 363);
      size *= max(app.state.fitX, app.state.fitY, app.state.fitZ) / 100;
      if (app.state.guide && app.tools.viewScope() !== 'gear') size *= app.engine.roots.fit.headK * 1.055;
      if (app.tab === 'hair' || app.tools.viewScope() === 'body' || !app.tools.hasFace()) {
        let long = app.state.hair.style === 'long',
          tail = app.state.hair.style === 'pony';
        size = max(size, long ? 290 + 220 * app.state.hair.length / 100 : tail ? 287 + 134 * app.state.hair.length / 100 : 365);
        center = at(world(app.engine.roots.skull || app.engine.roots.mask), [0, long ? -82 : tail ? -45 : -24, tail ? -21 : 2]);
      }
    } else if (app.focus == 'pack') {
      size = (modelKey('pack',app.state.kit.pack) === 'bcd' ? 944 : 808) * app.state.packSize / 100;
      center = at(world(app.engine.roots.pack), [0, -30, 82]);
      if (app.tools.hasAir() && app.angle == 'iso') {
        size = 968;
        center = [0, -285, -55];
      }
    } else {
      size = 948 * (app.engine.roots.fit?.u || 1);
      center = mix(world(app.engine.roots.mask).p, world(app.engine.roots.pack).p, .68);
      center[2] += 73;
    }
    if (app.focus == 'full' || app.focus === 'scene') {
      // A temporary close-up only changes framing. Keep the usual project
      // focus so the next full-body command and saved shots work as before.
      if(slot && app.tools.viewScope()==='gear')slot=null;
      if(slot==='feet'&&ang==='iso')[yaw,pitch]=[-.67,.14];
      let positions = [];
      for (let p of app.renderer.parts) if (!p.layer.ground && app.tools.showPart(p)) {
        if(slot && ownerOf(p.n,p.key)!==slot)continue;
        let t = app.renderer.partWorld(p),
          vs = p.n.data[p.key].v;
        for (let i = 0; i < vs.length; i += 27) positions.push(at(t, vs.subarray(i, i + 3)));
      }
      let minV = [Infinity, Infinity, Infinity],
        maxV = minV.map(a => -a);
      for (let v of positions) for (let i = 0; i < 3; i++) {
        minV[i] = min(minV[i], v[i]);
        maxV[i] = max(maxV[i], v[i]);
      }
      center = mix(minV, maxV, .5);
      const [right,up,eye]=app.renderer.camera({yaw,pitch});
      const focal=app.renderer.viewState.focal;
      // Leave the controls above and below a close-up clear on short canvases.
      const vertical=slot?max(1.17,1/max(.5,1-112/app.renderer.cv.clientHeight)):1.17;
      size=235;
      for(const p of positions){
        const d=sub(p,center);
        const extent=max(abs(dot(d,right))*1.17/max(.01,wide),abs(dot(d,up))*vertical);
        size=max(size,extent*2+(focal?12*dot(d,eye)/focal:0));
      }
    } else if (app.angle == 'top' && app.focus != 'head') size = 647;
    const span=slot?size:max(size, (app.focus == 'head' ? size : 635) / wide);
    app.renderer.setCamera(yaw, pitch, span, center);
    if (app.angle == 'iso' && app.focus == 'head' && !app.state.guide) app.renderer.viewState.roll = app.state.side * (app.state.mode == 'bare' ? .147 : app.state.mode == 'filter' ? -.095 : .025);
    app.layout.refresh();
    repaint();
    updateTag();
  }
  for (let el of all('[data-focus]')) el.onclick = () => frame(el.dataset.focus, 'iso');
  for (let el of all('[data-view]')) el.onclick = () => frame(app.focus, el.dataset.view);
  function zoom(f,moving=false) {
    app.renderer.viewState.span = clamp(app.renderer.viewState.span * f, 32, 38000);
    if(moving)request();else repaint();
  }
  on('minus', () => zoom(1.18));
  on('plus', () => zoom(1 / 1.18));
  on('fit', () => frame());
  const stage = $('stage');
  stage.oncontextmenu = e => e.preventDefault();
  stage.addEventListener('wheel', e => {
    e.preventDefault();
    zoom(Math.exp(clamp(e.deltaY * .0012, -.34, .34)),true);
  }, {
    passive: false
  });
  stage.onpointerdown = e => {
    if(drag?.rotate || drag?.id || contacts.size>=2 || contacts.has(e.pointerId))return;
    const joint=e.target.dataset.joint,knot=e.target.dataset.knot;
    if(e.target!==app.renderer.cv && !e.target.dataset.pin && !joint && !knot)return;
    if(e.isTrusted!==false)stage.setPointerCapture(e.pointerId);
    contacts.set(e.pointerId, [e.clientX, e.clientY]);
    if (contacts.size == 2) {
      pinch = {
        distance: max(2,hypot(...sub(...contacts.values()))),
        span: app.renderer.viewState.span
      };
      drag = null;
      return;
    }
    if(joint||knot){
      e.preventDefault();
      drag={x:e.clientX,y:e.clientY,rotate:knot?app.hairEdit.begin(knot,e):app.joints.begin(joint,e),pointer:e.pointerId};
      return;
    }
    let id = e.target.dataset.pin;
    drag = {
      x: e.clientX,
      y: e.clientY,
      pointer:e.pointerId,
      id,
      pan: e.button != 0 || e.shiftKey
    };
    if (id) {
      if (app.tab === 'addons') app.pieceId = id;else if (app.tab === 'hair') app.hairPick = id;else app.selected = id;
      drag.state=app.state;
      drag.tab=app.tab;
      drag.origin = app.state.offsets[id] || O;
      app.layout.refresh();
    }
  };
  stage.onpointermove = e => {
    if (!contacts.has(e.pointerId)) return;
    contacts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch && contacts.size == 2) {
      app.renderer.viewState.span = clamp(pinch.span * pinch.distance / max(hypot(...sub(...contacts.values())), 2), 32, 38000);
      request();
      return;
    }
    if (!drag || drag.pointer!==e.pointerId) return;
    if(drag.rotate)return drag.rotate(e.clientX-drag.x,e.clientY-drag.y);
    let dx = e.clientX - drag.x,
      dy = e.clientY - drag.y,
      [x, y, z] = app.renderer.camera(),
      delta = mul(sub(mul(x, dx), mul(y, dy)), app.renderer.viewState.span / app.renderer.cv.clientHeight);
    if (drag.id) {
      const h = app.engine.handles[drag.id];
      if(!h || drag.state!==app.state || drag.tab!==app.tab || (!drag.changed && hypot(dx,dy)<2))return;
      const r = h.up ? world(h.up).r : I;
      // Convert screen drag at the actual handle depth under perspective.
      const depth=dot(z,sub(app.tools.offset(h),app.renderer.viewState.target));
      delta=mul(delta,Math.max(.01,1-depth*projection(app.renderer.viewState)[2]));
      let det = dot(r[0], cross(r[1], r[2])),
        localD = r.map((q, i) => dot(delta, cross(r[(i + 1) % 3], r[(i + 2) % 3])) / det);
      let limit = h.category === 'hair' ? 80 : h.category === 'extra' ? 1200 : h.category == 'strap' ? 85 : ['attach', 'dive'].includes(h.category) ? 620 : h.category == 'fit' ? 480 : 220;
      const next=add(drag.origin, localD).map(v => round(clamp(v, -limit, limit)));
      const current=app.state.offsets[drag.id]||O;
      if(next.every((v,i)=>v===current[i]))return;
      if(!drag.changed){app.history.record();drag.changed=true}
      app.state.offsets[drag.id] = next;
      if (app.tab === 'hair') app.hairPanel.transformPanel('hairMove', app.hairPick, 80);else if (app.tab === 'addons') app.hairPanel.transformPanel('partMove', app.pieceId, 1200);else app.gear.targetControls();
      app.tools.requestBuild();
      return;
    }
    if (drag.pan) app.renderer.viewState.target = sub(app.renderer.viewState.target, delta);else {
      app.renderer.viewState.yaw -= dx * .008;
      app.renderer.viewState.pitch = clamp(app.renderer.viewState.pitch + dy * .008, -1.569, 1.569);
      app.angle = '';
      all('[data-view]').forEach(b => b.classList.remove('active'));
    }
    drag.x = e.clientX;
    drag.y = e.clientY;
    request();
  };
  function cancel(){
    contacts.clear();
    drag=pinch=null;
    preview.finish();
  }
  stage.onpointerup = e => {
    if(!contacts.delete(e.pointerId))return;
    if(pinch && contacts.size===1){
      // Anchor to the remaining finger's current position, not the pinch start.
      const [[pointer,[x,y]]]=contacts;
      drag={pointer,x,y,pan:false};
      pinch=null;
      preview.finish();
    }else cancel();
  };
  stage.onpointercancel=stage.onlostpointercapture=e=>{if(contacts.has(e.pointerId))cancel()};
  window.addEventListener('blur',cancel);
  document.addEventListener('keydown', e => {
    if(app.advisor?.isOpen()||app.poseAdvisor?.isOpen()||app.lookAdvisor?.isOpen()||app.figureAdvisor?.isOpen()||app.outfit?.isOpen()||app.director?.isOpen()||app.lightAdvisor?.isOpen())return;
    if (['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName)) return;
    if (e.ctrlKey || e.metaKey) {
      if (['z', 'y'].includes(e.key.toLowerCase())) {
        e.preventDefault();
        app.history.undo(e.key.toLowerCase() == 'y' || e.shiftKey);
      }
    } else if (e.key == 'Escape') {
      app.eDrag = app.hDrag = app.editing = false;
      if(app.tab==='hair')app.hairEdit.show(false);
      app.layout.refresh();
    }
  });
  window.addEventListener('resize', () => repaint());
  return {
    rebuild,
    frame,
    repaint,
    request,
    finish:preview.finish,
    flush:preview.flush,
    pins
  };
}

export { createCamera };
