import { createObjectPanel } from './editor/objects.js';
import { createRenderer } from './render/webgl.js';
import { groundLayer } from './project/world.js';
import { compose, inv3, inverse } from './core/math.js';
import { placement } from './project/session.js';
import { createSession } from './project/session.js';
import { addObject } from './project/objects.js';
import { newProject, activeActor } from './project/document.js';
import { installPanels } from './editor/panels.js';
import { createCast } from './editor/cast.js';
import { readLocalPack } from './extensions/local-pack.js';
import { wearLook, wearPiece } from './equipment/catalog.js';

// This is the composition root. Scene state, imported assets and render buffers
// have different lifetimes. Only the document and explicit view options persist.
export function startEditor({stock={},covers={},scenes={},useShelf=true} = {}) {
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
      if(this.tab==='scene')this.stageLayers.push(...session.objects(this.doc,this.layers));
      const g=this.doc.world.ground;
      if(g.visible && (this.tab==='scene' || (this.state.guide && this.tools.viewScope()!=='gear'))){
        const floor=groundLayer(g);
        // Single-actor editing uses head-local coordinates. Keep the floor in world space.
        const a=this.layers[0];
        if(this.tab!=='scene') floor.transform=compose(inverse(placement(a.actor,a.origin)),floor.transform);
        this.stageLayers.push(floor);
      }
      const worldBasis = this.tab==='scene' || !this.layers.length ? null : inv3(placement(this.layers[0].actor,this.layers[0].origin).r);
      this.renderer.setEnvironment(this.doc.world,k=>session.getAsset(k),()=>this.camera?.repaint(),worldBasis);
      const ghost=this.sceneFit?.ghostLayer?.();
      this.renderer.upload(ghost?[...this.stageLayers,ghost]:this.stageLayers);
    }
  };
  app.renderer = createRenderer(part=>app.tools.showPart(part));
  installPanels(app);
  app.objects=createObjectPanel(app);
  app.cast = createCast(app);
  app.closet.createLibrary();
  app.shelf.openStock(useShelf);
  // A launch link can only select bundled scenes, never external URLs or scripts.
  const demo = globalThis.location?.hash?.slice(1);
  if(demo==='light-lab'&&scenes.shots){
    app.saves.openProject(scenes.shots,false);
    app.compose.open('stageLook');
    app.compose.recall(app.doc.shots[1]);
    app.lightAdvisor.open();
  } else if(demo==='clearance'){
    app.doc.title='自动避让 · 台座里的设备箱';
    const base=addObject(app.doc,'block'),box=addObject(app.doc,'case');
    base.position=[1350,0,0];
    box.position=[1350,64,0];box.scale=25;
    app.tab=app.focus='scene';
    app.camera.rebuild();
    app.renderer.setCamera(.53,.42,1180,[1350,140,100]);
    app.angle='';app.camera.repaint();
    app.sceneFit.showExample(false);
  } else if(demo==='wrist'&&scenes.carry){
    // Isolate the grip and lift the case locally, leaving the handoff exercise intact.
    const example=structuredClone(scenes.carry);
    example.title='互穿检查 · 左手与前臂';
    example.actors=example.actors.filter(actor=>actor.id===example.active);
    example.shots=[];
    example.world.objects[0].position[1]=60;
    example.camera.target=[-190,900,80];
    app.saves.openProject(example,false);
    app.sceneFit.showExample();
  } else if(demo==='director'&&scenes.carry){
    app.saves.openProject(scenes.carry,false);
    app.compose.open();
    app.director.open();
  } else if(demo==='hunter'){
    app.doc.title='Hunter Original Tall · 雨靴试色';
    wearPiece(app.state,'feet','rain');
    app.gearFiles.filter('feet.rain');
    app.camera.rebuild();
    app.camera.frame('full','iso','feet');
    document.getElementById('rainOptions').scrollIntoView({block:'center'});
  } else if(demo==='outfits'){
    app.camera.rebuild();
    app.camera.frame('full','iso');
    app.outfit.open();
  } else if(demo==='pose-ai'){
    app.tab='pose';
    app.camera.rebuild();
    app.camera.frame('full','iso');
    app.poseAdvisor.open();
  } else if(demo==='look-ai'){
    app.tab='hair';
    app.camera.rebuild();
    app.camera.frame('head','iso');
    app.lookAdvisor.open();
  } else if(demo==='figure-ai'){
    app.tab='figure';
    app.camera.rebuild();
    app.camera.frame('full','iso');
    app.figureAdvisor.open();
  } else if(demo==='advice'){
    app.tab='figure';
    app.camera.rebuild();
    app.camera.frame('head','iso');
    app.advisor.open();
  } else if(demo==='hair-edit'){
    app.doc.title='发束微调 · 穿插检查';
    wearLook(app.state,'rescue');
    app.state.hair.style='long';
    Object.assign(app.state.hair,{tuck:false,length:82,lift:21,strap:8});
    app.scope='body';
    app.tab='hair';
    app.camera.rebuild();
    app.camera.frame('head','iso');
    app.hairEdit.select('bendL');
  } else if(demo==='mcu2p'||demo==='millennium'){
    app.doc.title=demo==='mcu2p'?'MCU-2/P 防毒面具':'MSA Millennium 防毒面具';
    wearLook(app.state,'daily');
    wearPiece(app.state,'mask',demo);
    app.tab='gear';
    app.camera.rebuild();
    app.camera.frame('head','iso');
  } else if(demo==='divator'){
    app.doc.title='AGA Interspiro DIVATOR · 潜水全面罩';
    wearLook(app.state,'ocean');
    wearPiece(app.state,'mask','divator');
    app.tab='gear';
    app.camera.rebuild();
    app.camera.frame('head','iso');
  } else if(demo==='promask'){
    app.doc.title='Promask · 部件分解';
    wearLook(app.state,'rescue');
    app.state.showHose=false;
    app.state.guide=false;
    app.tab='gear';app.scope='gear';
    app.gear.openStudy(false);
  } else if (['duo','neck','shots','staging','carry'].includes(demo) && Object.hasOwn(scenes,demo)) {
    app.saves.openProject(scenes[demo],false);
    if(demo==='shots')app.compose.open();
    if(demo==='carry')app.objects.showHandoff();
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
