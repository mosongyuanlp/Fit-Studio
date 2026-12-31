import test from 'node:test';
import assert from 'node:assert/strict';
import { loadUI } from './harness.mjs';

const html=process.env.STUDIO_HTML||'dist/FitStudio_V5.html';
function fixture(hash='') {
  const frames=[], timers=new Map();
  let queries=0, draws=0;
  function context(canvas) {
    const gl={canvas,NO_ERROR:0,getError:()=>0,
      get drawingBufferWidth(){return canvas.width},get drawingBufferHeight(){return canvas.height},
      getUniformLocation(){return ++queries},drawArrays(){draws++}};
    return new Proxy(gl,{get:(t,k)=>k in t?t[k]:()=>1});
  }
  const ui=loadUI(html,context,hash,{
    requestAnimationFrame:f=>frames.push(f),devicePixelRatio:2,
    setTimeout(f,ms){timers.set(f,ms);return f},clearTimeout(f){timers.delete(f)},
    matchMedia:()=>({matches:true})
  });
  const stage=ui.$('stage');
  function pointer(type,id,x,y,target=ui.$('cv')) {
    stage['onpointer'+type]({target,pointerId:id,clientX:x,clientY:y,pointerType:'touch',button:0,isTrusted:false,preventDefault(){}});
  }
  return {...ui,pointer,draws:()=>draws,queries:()=>queries,
    frame(){for(const fn of frames.splice(0))fn()},
    idle(){for(const [fn,ms] of timers)if(ms<1000){timers.delete(fn);fn()}}};
}

test('orbit and wheel events coalesce, retain every delta and restore full resolution without touching export or history',()=>{
  const {app,$,events,pointer,frame,idle,draws}=fixture('#duo');
  const cv=$('cv'), full=[cv.width,cv.height], view=app.renderer.viewState;
  const doc=JSON.stringify(app.doc), before=draws(), yaw=view.yaw;
  pointer('down',1,10,40);
  for(let x=11;x<=40;x++)pointer('move',1,x,40);
  assert(Math.abs(view.yaw-yaw+.24)<1e-8);
  assert.equal(draws(),before);
  frame();
  assert.equal(draws(),before+1);
  assert(cv.width<full[0] && cv.height<full[1]);
  const size=[cv.width,cv.height];
  const print=app.compose.prints;
  const out=print.generate({...print.options(),mode:'passes',range:'scene',ratio:4/3,px:1200});
  assert(out.pages.every(p=>p.canvas.width===1200 && p.canvas.height===900));
  assert.deepEqual([cv.width,cv.height],size);
  pointer('up',1,40,40);frame();
  assert.deepEqual([cv.width,cv.height],full);
  events.wheel({deltaY:10,preventDefault(){}});frame();
  assert.deepEqual([cv.width,cv.height],size);
  idle();frame();
  assert.deepEqual([cv.width,cv.height],full);
  $('motionPreview').click();
  pointer('down',2,10,40);pointer('move',2,50,40);frame();pointer('up',2,50,40);
  assert.deepEqual([cv.width,cv.height],full);
  assert.equal(app.history.historyList.length,0);
  assert.equal(JSON.stringify(app.doc),doc);
});

test('two-finger zoom ignores a third contact, resumes one-finger orbit and releases on cancellation',()=>{
  const {app,pointer,frame}=fixture();
  const view=app.renderer.viewState,{yaw,span}=view;
  pointer('down',1,100,50);pointer('down',2,200,50);
  pointer('down',3,300,50);pointer('move',3,400,50);pointer('up',3,400,50);
  pointer('move',2,300,50);frame();
  assert.equal(view.span,span/2);
  assert.equal(view.yaw,yaw);
  pointer('up',2,300,50);pointer('move',1,120,50);frame();
  assert(Math.abs(view.yaw-yaw+.16)<1e-8);
  const current=view.yaw;
  pointer('cancel',1,120,50);pointer('move',1,190,70);frame();
  assert.equal(view.yaw,current);
  assert.equal(app.history.historyList.length,0);
});

test('a tap on an attachment is not an edit; a second finger cannot steal its drag or affect the camera',()=>{
  const {app,$,click,pointer,frame}=fixture();
  click('tab','addons');$('prop_radio').click();
  $('epin').checked=true;$('epin').onchange();
  const id=app.pieceId, before=app.history.historyList.length;
  const pin=()=>$('pins').children.find(b=>b.dataset.pin===id);
  const original=JSON.stringify(app.state.offsets[id]), view=JSON.stringify(app.renderer.viewState);
  assert(pin());
  pointer('down',1,30,30,pin());pointer('up',1,30,30);
  assert.equal(app.history.historyList.length,before);
  pointer('down',2,30,30,pin());pointer('down',3,50,50);pointer('move',3,100,100);pointer('up',3,100,100);
  pointer('move',2,90,30);pointer('move',2,100,45);pointer('up',2,100,45);frame();
  assert.equal(JSON.stringify(app.renderer.viewState),view);
  assert.notEqual(JSON.stringify(app.state.offsets[id]),original);
  assert.equal(app.history.historyList.length,before+1);
  $('undo').click();
  assert.equal(JSON.stringify(app.state.offsets[id]),original);
});

test('touch targets have clearance, uniform bindings are reused and rigid moves update the rendered pose',()=>{
  const {app,$,queries}=fixture('#staging');
  const points=$('pins').children.filter(p=>p.dataset.joint);
  assert.equal(points.length,15);
  for(const p of points)for(const q of points)if(p!==q){
    assert(Math.hypot(parseFloat(p.style.left)-parseFloat(q.style.left),parseFloat(p.style.top)-parseFloat(q.style.top))>=38);
  }
  const prior=queries(),r=app.renderer;
  r.viewState.yaw+=.4;app.camera.repaint();
  assert.equal(queries(),prior);
  const part=r.parts.find(p=>p.layer.actor?.id===app.doc.active);
  const x=r.partWorld(part).p[0];
  part.layer.actor.position[0]+=240;
  app.cast.updatePlacement();
  assert(Math.abs(r.partWorld(part).p[0]-x-240)<1e-6);
});

test('export flushes a pending joint edit and a stale queued frame cannot reapply an undone pose',()=>{
  const {app,$,frame,pointer,draws}=fixture('#staging');
  const elbow=()=>$('pins').children.find(p=>p.dataset.joint==='Elbow_L');
  const orientation=()=>JSON.stringify(app.engine.roots.body.Elbow_L.t.r);
  const initial=orientation();
  $('jointAxis').value='x';
  pointer('down',1,10,20,elbow());
  pointer('move',1,-20,20);
  pointer('up',1,-20,20);
  assert.equal(orientation(),initial);
  const prints=app.compose.prints;
  prints.generate({...prints.options(),mode:'shot',px:640,ratio:4/3});
  assert.notEqual(orientation(),initial);
  const count=draws();
  frame();
  assert.equal(draws(),count);
  $('undo').click();
  assert.equal(orientation(),initial);
  pointer('down',2,10,20,elbow());
  pointer('move',2,-25,20);pointer('up',2,-25,20);
  $('undo').click();
  const undone=draws();
  frame();
  assert.equal(draws(),undone);
  assert.equal(orientation(),initial);
});
