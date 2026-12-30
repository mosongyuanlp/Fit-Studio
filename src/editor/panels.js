import { createJointControls } from './joints.js';
import { createTools } from './tools.js';
import { createHistory } from './history.js';
import { createCamera } from './camera.js';
import { createGear } from './equipment.js';
import { createLayout } from './layout.js';
import { createFigurePanel } from './measurements.js';
import { createHairPanel } from './hair.js';
import { createPosePanel } from './poses.js';
import { createExtras } from './attachments.js';
import { createCloset } from './wardrobe.js';
import { createShelf } from './shelf.js';
import { installGearFiles } from './gear-files.js';
import { createComposition } from './composition.js';
import { createSaves } from './files.js';

export function installPanels(app) {
  app.tools = createTools(app);
  app.history = createHistory(app);
  app.camera = createCamera(app);
  app.gear = createGear(app);
  app.layout = createLayout(app);
  app.figurePanel = createFigurePanel(app);
  app.hairPanel = createHairPanel(app);
  app.joints=createJointControls(app);
  app.posePanel = createPosePanel(app);
  app.extras = createExtras(app);
  app.closet = createCloset(app);
  app.shelf = createShelf(app);
  app.saves = createSaves(app);
  app.compose = createComposition(app);
  app.gearFiles = installGearFiles(app);
}
