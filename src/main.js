import { groundLayer } from './project/ground.js';
import { createRenderer } from './render/webgl.js';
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
    renderLayers() {
      return this.tab==='scene' && this.doc.ground.visible ? [...this.layers,groundLayer(this.doc.ground)] : this.layers;
    },
    update() {
      this.layers = session.layers(this.doc,this.tab==='scene');
      this.renderer.upload(this.renderLayers());
    }
  };
  app.renderer = createRenderer(part=>app.tools.showPart(part));
  installPanels(app);
  app.cast = createCast(app);
  app.closet.createLibrary();
  app.shelf.openStock();
  // A launch link can only select bundled scenes, never external URLs or scripts.
  const demo = globalThis.location?.hash?.slice(1);
  if ((demo === 'duo' || demo === 'neck') && Object.hasOwn(scenes,demo)) {
    app.saves.openProject(scenes[demo],false);
  } else {
    app.layout.switchTab('scene');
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
