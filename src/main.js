import { createObjectPanel } from './editor/objects.js';
import { createRenderer } from './render/webgl.js';
import { groundLayer } from './project/world.js';
import { compose, inverse } from './core/math.js';
import { placement } from './project/session.js';
import { createSession } from './project/session.js';
import { newProject, activeActor } from './project/document.js';
import { installPanels } from './editor/panels.js';
import { createCast } from './editor/cast.js';
import { readLocalPack } from './extensions/local-pack.js';

// This is the composition root. Scene state, imported assets and render buffers
// have different lifetimes. Only the document and explicit view options persist.
export function startEditor({stock={},covers={},scenes={}} = {}) {
  const session = createSession(stock);
  const app = {
    session, covers, doc:newProject(),
    get state() { return activeActor(this.doc).state; },
    set state(next) { activeActor(this.doc).state = next; },
    get engine() { return session.engine(this.doc.active); },
    scope:'both', tab:'library', selected:'HEAD_PM', focus:'all', angle:'iso',
    editing:false, hDrag:false, eDrag:false, profileView:false,
    hairPick:'HairFront', jointId:'Neck', pieceId:'',
    update() {
      this.layers = session.layers(this.doc,this.tab==='scene');
      this.stageLayers=[...this.layers];
      if(this.tab==='scene')this.stageLayers.push(...session.objects(this.doc));
      const g=this.doc.world.ground;
      if(g.visible && (this.tab==='scene' || (this.state.guide && this.tools.viewScope()!=='gear'))){
        const floor=groundLayer(g);
        // Single-actor editing uses head-local coordinates. Keep the floor in world space.
        const a=this.layers[0];
        if(this.tab!=='scene') floor.transform=compose(inverse(placement(a.actor,a.origin)),floor.transform);
        this.stageLayers.push(floor);
      }
      this.renderer.upload(this.stageLayers);
    }
  };
  app.renderer = createRenderer(part=>app.tools.showPart(part));
  installPanels(app);
  app.objects=createObjectPanel(app);
  app.cast = createCast(app);
  app.closet.createLibrary();
  app.shelf.openStock();
  // A launch link can only select bundled scenes, never external URLs or scripts.
  const demo = globalThis.location?.hash?.slice(1);
  if (['duo','neck','shots','staging'].includes(demo) && Object.hasOwn(scenes,demo)) {
    app.saves.openProject(scenes[demo],false);
    if(demo==='shots')app.compose.open();
    if(demo==='staging'){
      app.objects.select(app.doc.world.objects.find(o=>o.kind==='bench')?.id);
      app.joints.show(true);
    }
  } else {
    app.camera.rebuild();
    app.camera.frame("full");
  }
  return app;
}

if (typeof document !== 'undefined') {
  try { startEditor(readLocalPack()); }
  catch(error) {
    document.getElementById('notice').textContent='启动失败，请检查 WebGL 2 与硬件加速。'+error.message;
    throw error;
  }
}
