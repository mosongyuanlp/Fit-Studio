import { on } from './dom.js';
import { startStudio } from '../equipment/catalog.js';

function createHistory(app) {
  let historyList = [],
    future = [];
  function prune() {
    return app.session.prune(app.doc, [...historyList, ...future]);
  }
  // Only explicit camera adoption is a camera edit. Ordinary orbit/pan
  // stays independent of document undo, just as it does for saved shots.
  function snapshot(withCamera){
    return JSON.stringify(withCamera?{project:app.doc,viewport:app.compose.viewport()}:app.doc);
  }
  function record(gc = true, withCamera = false) {
    let json = snapshot(withCamera);
    if (json != historyList.at(-1)) historyList.push(json);
    if (historyList.length > 50) historyList.shift();
    future.length = 0;
    if (gc !== false) prune();
    app.tools.toggles();
  }
  function undo(redo = false) {
    let to = redo ? historyList : future,
      from = redo ? future : historyList;
    if (!from.length) return;
    const previous=JSON.parse(from.pop());
    to.push(snapshot(!!previous.viewport));
    app.doc = previous.viewport?previous.project:previous;
    if(previous.viewport)app.compose.restoreViewport(previous.viewport);
    app.session.clear();
    app.pieceId = "";
    app.selected = "HEAD_PM";
    app.camera.rebuild();
    if(!previous.viewport && !app.compose?.isOpen() && !['pose','scene'].includes(app.tab)) app.camera.frame();
  }
  on('undo', () => undo());
  on('redo', () => undo(true));
  on('reset', () => {
    record();
    app.state = startStudio();
    app.scope = 'both';
    app.tab = 'library';
    app.editing = app.eDrag = app.hDrag = false;
    app.selected = 'HEAD_PM';
    app.camera.rebuild();
    app.camera.frame('all', 'iso');
  });
  return {
    historyList,
    future,
    record,
    undo,
    prune
  };
}

export { createHistory };
