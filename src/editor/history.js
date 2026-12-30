import { on } from './dom.js';
import { startStudio } from '../equipment/catalog.js';

function createHistory(app) {
  let historyList = [],
    future = [];
  function record() {
    let json = JSON.stringify(app.doc);
    if (json != historyList.at(-1)) historyList.push(json);
    if (historyList.length > 50) historyList.shift();
    future.length = 0;
    app.tools.toggles();
  }
  function undo(redo = false) {
    let to = redo ? historyList : future,
      from = redo ? future : historyList;
    if (!from.length) return;
    to.push(JSON.stringify(app.doc));
    app.doc = JSON.parse(from.pop());
    app.session.clear();
    app.pieceId = "";
    app.selected = "HEAD_PM";
    app.camera.rebuild();
    if(!app.compose?.isOpen() && !['pose','scene'].includes(app.tab)) app.camera.frame();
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
    undo
  };
}

export { createHistory };
