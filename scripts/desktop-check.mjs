// Offline Chrome / Edge integration check. Only the child browser's temporary
// profile is used. No debugging port, external server or npm packages.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { EventEmitter, on, once } from 'node:events';
import { copyFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { measureFour } from './four-person.mjs';

const binary = process.env.CHROME_BIN || (process.platform==='win32'
  ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : 'google-chrome');
const source = process.env.STUDIO_HTML || fileURLToPath(new URL('../FitStudio_V5.html',import.meta.url));
const html = await readFile(source,'utf8');
const entry = 'startEditor(readLocalPack());';
assert.equal(html.split(entry).length,2);
const tmp = await mkdtemp(join(tmpdir(),'fit-studio-desktop-'));
const file = join(tmp,'studio.html');
const diagnostic = join(tmp,'Browser_Check.html');

async function withBrowser(check) {
  const child = spawn(binary, [
    '--headless','--enable-gpu','--disable-background-networking','--no-first-run',
    '--no-default-browser-check','--user-data-dir='+join(tmp,'profile'),
    '--remote-debugging-pipe','about:blank'
  ],{stdio:['ignore','ignore','ignore','pipe','pipe'],windowsHide:true});
  const closed = new Promise(resolve=>child.once('close',resolve));
  const messages = new EventEmitter();
  const waiting = new Map();
  let seq=0, buffer='';
  function stop(error) {
    for(const {reject} of waiting.values())reject(error);
    waiting.clear();
  }
  child.on('error',stop);
  child.on('exit',code=>stop(Error('Browser exited: '+code)));
  child.stdio[3].on('error',stop);
  child.stdio[4].setEncoding('utf8').on('data',chunk=>{
    const packets=(buffer+chunk).split('\0');
    buffer=packets.pop();
    for(const packet of packets){
      const msg=JSON.parse(packet);
      if(msg.method){messages.emit(msg.method,msg.params);continue}
      const item=waiting.get(msg.id);
      if(!item)continue;
      waiting.delete(msg.id);
      if(msg.error)item.reject(Error(msg.error.message));
      else item.resolve(msg.result);
    }
  });
  function send(method,params={},sessionId) {
    return new Promise((resolve,reject)=>{
      const id=++seq;
      waiting.set(id,{resolve,reject});
      child.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0');
    });
  }
  const timeout=setTimeout(()=>child.kill(),180000);
  try {
    const {product}=await send('Browser.getVersion');
    const {targetId}=await send('Target.createTarget',{url:'about:blank'});
    const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
    const page=(method,params)=>send(method,params,sessionId);
    const size=(width,height,deviceScaleFactor=1,mobile=false)=>page('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor,mobile});
    const touch=enabled=>page('Emulation.setTouchEmulationEnabled',{enabled,maxTouchPoints:3});
    async function open(url){
      const loaded=once(messages,'Page.loadEventFired',{signal:AbortSignal.timeout(45000)});
      await page('Page.navigate',{url});
      await loaded;
    }
    async function run(fn,data) {
      const {result,exceptionDetails}=await page('Runtime.evaluate',{
        expression:`(${fn.toString()})(window.desktopStudio||window.fitLab,${JSON.stringify(data)})`,
        awaitPromise:true,returnByValue:true,userGesture:true
      });
      if(exceptionDetails)throw Error(exceptionDetails.exception?.description||exceptionDetails.text);
      return result.value;
    }
    await page('Page.enable');
    await size(1366,768);
    await open(pathToFileURL(file).href+'#duo');
    const info=await run(app=>{
      if(!app)throw Error(document.getElementById('notice')?.textContent||'Editor did not start');
      const gl=app.renderer.cv.getContext('webgl2'), ext=gl.getExtension('WEBGL_debug_renderer_info');
      return {renderer:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):'未公开',actors:app.layers.length};
    });
    console.log(product,info.renderer);
    assert.equal(info.actors,2);
    // Browser writes only to the same disposable directory as this profile.
    await send('Browser.setDownloadBehavior',{behavior:'allowAndName',downloadPath:tmp,eventsEnabled:true});
    async function download(action,arg) {
      const progress=on(messages,'Browser.downloadProgress',{signal:AbortSignal.timeout(60000)});
      try {
        await run(action,arg);
        for await(const [event] of progress){
          if(event.state==='canceled')throw Error('Download canceled');
          if(event.state!=='completed')continue;
          assert.match(event.guid,/^[\da-f-]+$/i);
          const bytes=await readFile(join(tmp,event.guid));
          assert.equal(bytes.length,event.receivedBytes);
          return bytes;
        }
      } finally {
        await progress.return();
      }
    }
    // A distinct query forces a fresh document for each hash-based startup.
    const demo=id=>open(pathToFileURL(file).href+'?startup='+id+'#'+id);
    await check({run,size,touch,download,demo,openDiagnostics:()=>open(pathToFileURL(diagnostic).href)});
  } finally {
    if(child.pid && child.exitCode===null && !child.killed)await send('Browser.close').catch(()=>{});
    await closed;
    clearTimeout(timeout);
  }
}

async function layout(app) {
  await new Promise(requestAnimationFrame);
  const doc=document.documentElement, side=document.getElementById('sidebar');
  const isNarrow=innerWidth<=760;
  const errors=[];
  const tag=document.getElementById('tag').getBoundingClientRect();
  const zoom=document.getElementById('zoom').getBoundingClientRect();
  if(tag.right>zoom.left)errors.push('status overlaps zoom controls');
  for(const pane of ['scene','shots','stageLook','prints']){
    if(pane!=='scene')app.compose.open(pane);
    const outside=[...document.querySelectorAll('button,select,input')].filter(el=>{
      const r=el.getBoundingClientRect();
      return r.width && (r.left < -1 || r.right > doc.clientWidth+1);
    }).map(el=>el.id||el.textContent.trim().slice(0,12));
    if(outside.length||Math.max(doc.scrollWidth-doc.clientWidth,side.scrollWidth-side.clientWidth)>1)
      errors.push(pane+' horizontal overflow: '+outside.join(','));
    const scroll=isNarrow?document.scrollingElement:side;
    scroll.scrollTop=scroll.scrollHeight;
    const footer=document.getElementById('save').getBoundingClientRect();
    if(footer.bottom>innerHeight+1 || footer.top<=0)errors.push(pane+' footer unreachable');
    scroll.scrollTop=0;
  }
  app.compose.close();
  return {width:innerWidth,height:innerHeight,dpr:devicePixelRatio,errors};
}

async function gestures(app){
  const $=id=>document.getElementById(id), cv=$('cv');
  const frame=()=>new Promise(requestAnimationFrame);
  const check=(ok,why)=>{if(!ok)throw Error(why)};
  const fire=(target,type,pointerId,clientX)=>target.dispatchEvent(new PointerEvent('pointer'+type,{
    bubbles:true,cancelable:true,pointerId,pointerType:'touch',clientX,clientY:140,button:0
  }));
  app.cast.select('p2');
  app.camera.frame('scene','front');
  await frame();
  const view=app.renderer.viewState, span=view.span, width=cv.width;
  fire(cv,'down',1,60);fire(cv,'down',2,160);
  fire(cv,'down',3,300);fire(cv,'up',3,300);
  fire(cv,'move',2,260);
  await frame();
  check(Math.abs(view.span-span/2)<.01 && cv.width<width,'Pinch or moving resolution failed');
  const print=app.compose.prints;
  const shot=()=>print.generate({...print.options(),mode:'shot',px:640,ratio:4/3}).pages[0].canvas.toDataURL();
  const movingShot=shot();
  fire(cv,'up',2,260);
  await frame();
  check(cv.width===width && shot()===movingShot,'Motion changed the exported PNG');
  fire(cv,'move',1,90);fire(cv,'cancel',1,90);
  await frame();
  check(Math.abs(view.yaw+.24)<1e-6 && cv.width===width,'One-finger resume / full-quality restore failed');
  app.camera.frame('scene','front');
  app.joints.show(true);
  const elbow=document.querySelector('[data-joint=Elbow_L]');
  const hit=elbow.getBoundingClientRect();
  check(hit.width>=38 && hit.height>=38,'Touch target too small: '+hit.width);
  const before=JSON.stringify(app.doc), prior=app.history.historyList.length;
  const other=()=>JSON.stringify(app.doc.actors.filter(a=>a.id!=='p2'));
  const neighbors=other();
  $('jointAxis').value='x';
  fire(elbow,'down',4,hit.x+19);fire(cv,'move',4,hit.x-15);fire(cv,'up',4,hit.x-15);
  await frame();
  check(JSON.stringify(app.doc)!==before && other()===neighbors && app.history.historyList.length===prior+1,'Joint isolation or single undo failed');
  $('undo').click();
  check(JSON.stringify(app.doc)===before,'Joint undo drifted');
  const map=$('stageMap'), pixels=cv.toDataURL();
  fire(map.querySelector('[data-actor=p2]'),'down',5,80);
  fire(map,'move',5,100);fire(map,'up',5,100);
  await frame();
  check(cv.toDataURL()!==pixels && other()===neighbors,'Moving one actor did not refresh its rendered transform');
  $('undo').click();
  check(cv.toDataURL()===pixels && JSON.stringify(app.doc)===before,'Map undo drifted');
  $('dropActor').click();
  check(app.layers.length===3,'Removal failed');
  $('undo').click();
  check(app.layers.length===4 && JSON.stringify(app.doc)===before,'Four-person restore failed');
  app.joints.show(false);
  return hit.width;
}

async function checkDiagnostics(app){
  const $=id=>document.getElementById(id);
  const deadline=performance.now()+15000;
  while($('labActions').hidden){
    if($('labState').dataset.state==='error'||performance.now()>deadline)throw Error($('labLog').textContent);
    await new Promise(requestAnimationFrame);
  }
  if(app.shelf.catalogue.size || !$('shelfStatus').textContent.includes('当前会话'))throw Error('Diagnostic shelf is not isolated');
  await $('labRun').onclick();
  if(app.layers.length!==4 || $('labState').dataset.state!=='ok')throw Error($('labResult').textContent);
  $('labTouch').click();
  for(const [type,x] of [['down',50],['move',120],['up',120]]){
    $('cv').dispatchEvent(new PointerEvent('pointer'+type,{bubbles:true,pointerType:'touch',pointerId:1,clientX:x}));
  }
  return $('labTouchCount').textContent;
}

async function examples({run,demo,size,touch,download}){
  const launcher=await readFile(new URL('../Start_Here.html',import.meta.url),'utf8');
  const ids=new Set([...launcher.matchAll(/href="FitStudio_V5\.html#([\w-]+)"/g)].map(m=>m[1]));
  assert.deepEqual(ids,new Set(['duo','neck','shots','carry','staging','promask','hair-edit','advice','outfits','director']));
  for(const id of ids){
    if(id==='hair-edit'){
      await touch(true);
      await size(390,844,2,true);
    }
    await demo(id);
    if(id==='advice'||id==='outfits'||id==='director'){
      for(const [w,h] of [[320,640],[390,844],[900,600],[1366,768]]){
        await size(w,h,1,w<600);
        const fits=await run(async ()=>{
          await new Promise(requestAnimationFrame);
          const box=document.querySelector('dialog[open]'),rect=box.getBoundingClientRect();
          return box.open && rect.left>=0 && rect.right<=innerWidth+1 && box.scrollWidth<=box.clientWidth+1;
        });
        assert(fits,id+' comparison overflows at '+w);
      }
    }
    if(id==='director'){
      const png=await download(()=>document.getElementById('directorSheet').onclick());
      assert.equal(png.readUInt32BE(0),0x89504e47);
      assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[2560,1960]);
      console.log('PASS: four-frame PNG storyboard',png.length,'bytes');
    }
    assert.equal(await run(async (app,id)=>{
      const gl=app.renderer.cv.getContext('webgl2');
      if(gl.isContextLost() || gl.getError()!==gl.NO_ERROR)return false;
      switch(id){
          case 'director': {
            const el=id=>document.getElementById(id);
            const before=JSON.stringify([app.doc,app.renderer.viewState]);
            const frames=el('directorChoices').querySelectorAll('canvas');
            if(frames.length!==4||new Set(Array.from(frames,c=>c.toDataURL())).size!==4)return false;
            el('directorChoices').children[1].click();
            el('directorOriginal').click();
            if(!el('directorApply').disabled)return false;
            el('directorProposed').click();
            el('directorPosition').value='left';el('directorPosition').onchange();
            await new Promise(requestAnimationFrame);
            if(el('directorBatch').disabled||before!==JSON.stringify([app.doc,app.renderer.viewState]))return false;
            el('directorBatch').click();
            if(app.doc.shots.length!==7||app.compose.current()?.name!=='面罩特写')return false;
            el('undo').click();
            return before===JSON.stringify([app.doc,app.renderer.viewState])&&app.history.historyList.length===0;
          }
          case 'outfits': {
            const el=id=>document.getElementById(id);
            if(el('outfitApply').disabled||el('outfitBefore').toDataURL()===el('outfitAfter').toDataURL())return false;
            const before=JSON.stringify(app.doc);
            el('outfitSlots').querySelector('[data-slot=mask] input').click();
            if(!el('outfitApply').disabled||el('outfitFix').hidden)return false;
            el('outfitFix').click();
            el('outfitViews').lastElementChild.click();
            if(before!==JSON.stringify(app.doc)||app.session.assetStats().count!==0)return false;
            el('outfitApply').click();
            if(app.state.kit.air!=='ldv'||app.state.kit.mask!=='pro'||app.state.extras.length!==2)return false;
            el('undo').click();
            return before===JSON.stringify(app.doc)&&app.history.historyList.length===0;
          }
          case 'advice': {
            const el=id=>document.getElementById(id);
            if(el('adviceApply').disabled||el('adviceBefore').toDataURL()===el('adviceAfter').toDataURL())return false;
            if(app.state.shape.neckDelta!==-12||app.history.historyList.length!==0)return false;
            el('adviceItems').querySelector('[data-op=setFringe] input').click();
            el('adviceApply').click();
            if(app.state.shape.neckDelta!==-16||app.state.hair.fringe!==0)return false;
            el('undo').click();
            return app.state.shape.neckDelta===-12 && app.history.historyList.length===0;
          }
        case 'duo': return app.layers.length===2;
        case 'neck': return app.doc.actors.map(a=>a.state.shape.neckDelta).join(',')==='0,-12,-24';
        case 'shots': return app.compose.isOpen() && app.doc.shots.length===4;
        case 'carry': return app.objects.current()?.parent?.anchor==='Hand_L';
        case 'staging': return app.objects.current()?.kind==='bench' && app.layers.length===2;
        case 'promask': return app.state.separation?.lid>0;
        case 'hair-edit': {
          const pin=document.querySelector('[data-knot=sideL]'), stage=document.getElementById('stage');
          if(!pin || pin.offsetWidth<38)return false;
          for(const [type,x] of [['down',0],['move',20],['up',20]]){
            (type==='down'?pin:stage).dispatchEvent(new PointerEvent('pointer'+type,{bubbles:true,pointerType:'touch',pointerId:7,clientX:x}));
          }
          await new Promise(requestAnimationFrame);
          if(!app.state.hair.points?.sideL)return false;
          document.getElementById('undo').click();
          return !app.state.hair.points?.sideL;
        }
      }
    },id),true,'Startup failed: '+id);
    if(id==='hair-edit'){
      await touch(false);
      await size(1366,768);
    }
  }
  console.log('PASS: ten offline examples, four layouts, camera batch and undo, outfit repair, partial approval and simulated hair drag');
}

async function readyShelf(app){
  const start=performance.now();
  while(!document.getElementById('shelfStatus').textContent.includes('本机库')){
    if(performance.now()-start>8000)throw Error('IndexedDB did not open');
    await new Promise(requestAnimationFrame);
  }
  return [...app.shelf.catalogue.values()].map(x=>x.name);
}

async function files({run,download}){
  assert.deepEqual(await run(readyShelf),[]);
  const click=(_,id)=>document.getElementById(id).click();
  const project=JSON.parse(await download(click,'save'));
  assert.equal(project.format,'fit5');
  assert.equal(project.actors.length,4);
  const png=await download(async app=>{
    app.compose.open('prints');
    document.getElementById('px').value=640;
    const film=document.getElementById('printFilm');
    film.value='4:3';film.onchange();
    await app.compose.prints.download();
    app.compose.close();
  });
  assert.equal(png.toString('hex',0,8),'89504e470d0a1a0a');
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[640,480]);
  for(const rigged of [true,false]){
    const glb=await download((_,rigged)=>{
      document.getElementById('rig').checked=rigged;
      document.getElementById('download').click();
    },rigged);
    assert.equal(glb.toString('ascii',0,4),'glTF');
    assert.equal(glb.readUInt32LE(8),glb.length);
    const json=JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12)));
    assert.equal(json.skins?.length||0,rigged?4:0);
    for(const actor of project.actors){
      const root=json.nodes.find(n=>n.extras?.actor===actor.id);
      assert(Math.abs(root.matrix[12]-actor.position[0]/1000)<1e-6);
    }
  }
  await run(()=>{
    document.querySelector('[data-tab=addons]').click();
    document.getElementById('prop_radio').click();
    const ask=window.prompt;
    try {
      window.prompt=()=> '离线验收对讲机';
      document.getElementById('collect').click();
    } finally {window.prompt=ask}
  });
  const library=JSON.parse(await download(click,'saveLibrary'));
  assert.equal(library.format,'wardrobe4');
  assert.equal(library.items[0].gearId,'extra.radio');
  const obj=await download(click,'wave');
  assert.equal(obj.readUInt32LE(0),0x04034b50);
  assert(obj.includes('Promask.obj') && obj.includes('Promask.mtl') && obj.includes('millimetres'));
  console.log('PASS: downloaded four-person project, PNG, rigged/static GLB, single OBJ/MTL ZIP and personal library');
  return {project,library};
}

async function reopen(app,{project,library}){
  const $=id=>document.getElementById(id);
  const load=(id,data)=>$(id).onchange({target:{files:[new File([JSON.stringify(data)],'test.json')]}});
  await load('file',project);
  if(app.layers.length!==4 || app.doc.active!==project.active)throw Error('Four-person project did not reload');
  const prior=app.doc;
  await load('file',{format:'invalid'});
  if(app.doc!==prior)throw Error('Invalid file replaced the project');
  document.querySelector('[data-tab=library]').click();
  await load('libFile',library);
  if(app.shelf.catalogue.size!==1 || !$('notice').textContent.includes('新增 0 项'))throw Error('Library re-import failed');
  $('owned').querySelector('button').click();
  return app.state.extras[0]?.gearId;
}

try {
  await writeFile(file,html.replace(entry,'window.desktopStudio = '+entry));
  await copyFile(join(dirname(source),'Browser_Check.html'),diagnostic);
  let saved;
  await withBrowser(async browser=>{
    const {run,size,touch}=browser;
    console.log('Four-person redraw:',await run(measureFour));
    await size(1366,768,2);
    await run(app=>{app.renderer.viewState.dof=85});
    console.log('Four-person redraw (DPR 2, DoF 85):',await run(measureFour));
    await run(app=>{delete app.renderer.viewState.dof});
    const failures=[];
    for(const viewport of [[1366,768],[900,600,1.5],[390,844,2,true],[320,640,2,true]]){
      await touch(!!viewport[3]);
      await size(...viewport);
      const result=await run(layout);
      console.log('Layout:',result);
      failures.push(...result.errors);
      if(viewport[0]===390)console.log('PASS: simulated touch, pinch, joint, map, undo, target px:',await run(gestures));
    }
    await touch(false);
    await size(1366,768);
    saved=await files(browser);
    assert.deepEqual(failures,[]);
  });
  // Restart the entire process, not just a tab, before testing persistence.
  await withBrowser(async browser=>{
    const {run,openDiagnostics}=browser;
    assert.deepEqual(await run(readyShelf),['离线验收对讲机']);
    assert.equal(await run(reopen,saved),'extra.radio');
    console.log('PASS: browser restart, IndexedDB, library deduplication, re-wear and bad-file protection');
    await examples(browser);
    await openDiagnostics();
    assert.equal(await run(checkDiagnostics),'触屏实测 0 / 3');
    console.log('PASS: diagnostic page, separate shelf, four-person measurement and no simulated manual pass');
  });
} finally {
  await rm(tmp,{recursive:true,force:true,maxRetries:5});
}
