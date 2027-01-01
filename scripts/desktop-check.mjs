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
  for(const pane of ['scene','pose','shots','stageLook','prints']){
    if(pane==='pose')document.querySelector('[data-tab=pose]').click();
    else if(pane==='scene')app.compose.close();
    else app.compose.open(pane);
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
  document.querySelector('[data-tab=scene]').click();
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
  assert.deepEqual(ids,new Set(['duo','neck','shots','carry','staging','wrist','clearance','promask','hair-edit','advice','outfits','director','light-lab','pose-ai','look-ai','figure-ai','divator','mcu2p','millennium','hunter']));
  for(const id of ids){
    if(id==='hair-edit'){
      await touch(true);
      await size(390,844,2,true);
    }
    await demo(id);
    if(['staging','wrist','clearance'].includes(id)){
      await run(()=>{
        document.getElementById('sceneFitScan').click();
        document.getElementById('sceneFitDetail').open=true;
      });
      for(const [w,h] of [[320,640],[390,844],[900,600],[1366,768]]){
        await size(w,h,1,w<600);
        const fits=await run(async (app,id)=>{
          await new Promise(requestAnimationFrame);
          const result=document.getElementById('sceneFitResult');
          const rect=result.getBoundingClientRect();
          return !result.hidden&&rect.width>0&&rect.left>=0&&rect.right<=innerWidth+1&&
            result.scrollWidth<=result.clientWidth+1&&document.getElementById('sceneFitPart').options.length===(id==='clearance'?3:4);
        },id);
        assert(fits,id+' scene results overflow at '+w);
      }
      if(id==='staging')await run(()=>document.getElementById('sceneFitClear').click());
      console.log('PASS:',id,'scene results at 320, 390, 900 and 1366 px');
    }
    if(['advice','outfits','director','light-lab','pose-ai','look-ai','figure-ai'].includes(id)){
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
    if(id==='pose-ai'){
      const availability=await run(async()=>{
        if(!window.LanguageModel?.availability)return 'API absent';
        try{return await LanguageModel.availability({expectedInputs:[{type:'text',languages:['en']}],expectedOutputs:[{type:'text',languages:['en']}]})}
        catch(e){return e.name}
      });
      console.log('Local Prompt API (probe only):',availability);
    }
    if(id==='light-lab'){
      const stats=await run(()=>[...document.querySelectorAll('#lightMeter div')].map(d=>d.textContent));
      assert.equal(stats.length,4,'Missing visor statistics');
      const [was,now]=stats[3].match(/[0-9.]+/g).map(Number);
      assert(now<was,'Visor highlights did not improve in the example');
      const png=await download(()=>document.getElementById('lightExport').onclick());
      assert.equal(png.readUInt32BE(0),0x89504e47);
      assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[1872,1312]);
      console.log('PASS: lighting comparison PNG',png.length,'bytes',stats);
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
          case 'light-lab': {
            const el=id=>document.getElementById(id);
            const before=JSON.stringify([app.doc,app.renderer.viewState]);
            const thumbs=el('lightOptions').querySelectorAll('canvas');
            if(thumbs.length!==4||new Set(Array.from(thumbs,c=>c.toDataURL())).size!==4)return false;
            if(el('lightBefore').toDataURL()===el('lightAfter').toDataURL())return false;
            el('lightAngles').open=true;
            el('lightAngles').ontoggle();
            if(el('lightVectors').querySelectorAll('div').length!==3)return false;
            el('lightWipe').value=25;el('lightWipe').oninput();
            if(el('lightSplit').style.left!=='25%')return false;
            el('lightOriginal').click();
            if(!el('lightLabApply').disabled)return false;
            el('lightProposed').click();
            el('lightOptions').children[3].click();
            el('lightParts').querySelector('input').click();
            el('lightPreserve').click();el('lightMirror').click();
            el('lightAmount').value=65;el('lightAmount').oninput();
            await new Promise(requestAnimationFrame);
            if(el('lightLabApply').disabled||before!==JSON.stringify([app.doc,app.renderer.viewState]))return false;
            const original=structuredClone(app.doc.world.lighting);
            el('lightLabApply').click();
            const next=app.doc.world.lighting;
            if(next.key!==original.key||next.rimColor!==original.rimColor||next.rim===original.rim)return false;
            el('undo').click();
            return before===JSON.stringify([app.doc,app.renderer.viewState])&&app.history.historyList.length===0;
          }
          case 'director': {
            const el=id=>document.getElementById(id);
            const wait=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
            const note=()=>el('directorOcclusionNote').textContent;
            const before=JSON.stringify([app.doc,app.renderer.viewState]);
            const frames=el('directorChoices').querySelectorAll('canvas');
            if(frames.length!==4||new Set(Array.from(frames,c=>c.toDataURL())).size!==4)return false;
            // Occlusion panel: each candidate carries a flag, the selected one lists parts.
            const flags=[...el('directorChoices').querySelectorAll('.directorFlag')].map(f=>f.textContent);
            if(flags.length!==4||flags.some(t=>!t)||el('directorOcclusion').hidden)return false;
            if(el('directorOcclusionRows').children.length<2||!note())return false;
            // Turn the wide candidate until the partner stands in front of the rescuer.
            el('directorChoices').children[0].click();
            el('directorReset').click();
            el('directorYaw').value='90';el('directorYaw').oninput();
            await wait();
            if(!/松开滑块后可给出角度建议/.test(note())||!el('directorAngleFix').hidden)return false;
            el('directorYaw').onchange();
            await wait();
            if(!/被另一人物遮挡/.test(note())||el('directorAngleFix').hidden)return false;
            if(!/被挡 \d+%/.test(el('directorChoices').children[0].querySelector('.directorFlag').textContent))return false;
            const blocked=Number(el('directorYaw').value);
            if(before!==JSON.stringify([app.doc,app.renderer.viewState]))return false;
            el('directorAngleFix').click();
            await wait();
            const fixedYaw=Number(el('directorYaw').value);
            if(fixedYaw===blocked||!/未见明显遮挡/.test(note()))return false;
            if(before!==JSON.stringify([app.doc,app.renderer.viewState]))return false;
            el('directorReset').click();
            await wait();
            el('directorChoices').children[1].click();
            el('directorOriginal').click();
            if(!el('directorApply').disabled||!el('directorOcclusion').hidden)return false;
            el('directorProposed').click();
            if(el('directorOcclusion').hidden)return false;
            el('directorPosition').value='left';el('directorPosition').onchange();
            await wait();
            if(el('directorBatch').disabled||before!==JSON.stringify([app.doc,app.renderer.viewState]))return false;
            el('directorBatch').click();
            if(app.doc.shots.length!==7||app.compose.current()?.name!=='面罩特写')return false;
            el('undo').click();
            if(before!==JSON.stringify([app.doc,app.renderer.viewState])||app.history.historyList.length!==0)return false;
            // Four-person scene: spread the copies, then stand one directly
            // between the close-up camera and the active actor's face.
            for(let i=0;i<2;i++){document.querySelector('[data-spawn=copy]').click();await wait()}
            if(app.doc.actors.length!==4)return false;
            const active=app.doc.actors.find(a=>a.id===app.doc.active);
            const [x0,,z0]=app.doc.actors[0].position;
            const rest=app.doc.actors.filter(a=>a!==active);
            active.position=[x0,0,z0];
            rest[0].position=[x0+2600,0,z0-2200];
            rest[1].position=[x0+2600,0,z0+2200];
            rest[2].position=[x0+3400,0,z0];
            app.camera.rebuild();
            await wait();
            const t0=performance.now();
            el('directorOpen').click();
            await wait();
            const openMs=Math.round(performance.now()-t0);
            const fourFlags=[...el('directorChoices').querySelectorAll('.directorFlag')].map(f=>f.textContent);
            if(fourFlags.length!==4||fourFlags.some(t=>!t)||el('directorOcclusion').hidden)return false;
            el('directorChoices').children[1].click();
            await wait();
            const yaw=Number(el('directorYaw').value)*Math.PI/180;
            rest[2].position=[active.position[0]+Math.sin(yaw)*650,0,active.position[2]+Math.cos(yaw)*650];
            app.camera.rebuild();
            await wait();
            const fourBefore=JSON.stringify([app.doc,app.renderer.viewState]);
            if(!/已变化/.test(el('directorStatus').textContent)||!el('directorOcclusion').hidden)return false;
            el('directorClose').click();
            el('directorOpen').click();
            await wait();
            el('directorChoices').children[1].click();
            await wait();
            el('directorYaw').value=String(Math.round(yaw*180/Math.PI));el('directorYaw').oninput();
            await wait();
            el('directorYaw').onchange();
            await wait();
            const fourNote=note();
            if(!/面罩被|头部被/.test(fourNote)||el('directorAngleFix').hidden)return false;
            const fourBlocked=Number(el('directorYaw').value);
            el('directorAngleFix').click();
            await wait();
            if(Number(el('directorYaw').value)===fourBlocked||!/未见明显遮挡/.test(note()))return false;
            if(fourBefore!==JSON.stringify([app.doc,app.renderer.viewState]))return false;
            const hBefore=app.history.historyList.length,sBefore=app.doc.shots.length;
            el('directorApply').click();
            if(app.doc.shots.length!==sBefore+1||app.history.historyList.length!==hBefore+1)return false;
            el('undo').click();
            if(fourBefore!==JSON.stringify([app.doc,app.renderer.viewState])||app.doc.shots.length!==sBefore||app.history.historyList.length!==hBefore)return false;
            // Print pane: the same measurement appears as a pre-export hint.
            app.compose.open('prints');
            await wait();
            const hint=el('printOcclusion'),hintRows=()=>el('printOcclusionRows').children.length;
            if(hint.hidden||!hintRows()||!el('printOcclusionNote').textContent)return false;
            const beforePrint=JSON.stringify([app.doc,app.renderer.viewState]);
            el('printRange').value='actor';el('printRange').onchange();
            await wait();
            if(hint.hidden||hintRows()<2)return false;
            el('printMode').value='triptych';el('printMode').onchange();
            await wait();
            if(hint.hidden||hintRows()<3||!/三视图/.test(el('printOcclusionNote').textContent))return false;
            el('printMode').value='card';el('printMode').onchange();
            await wait();
            if(hint.hidden||hintRows()<6||!/人物卡/.test(el('printOcclusionNote').textContent))return false;
            el('printMode').value='list';el('printMode').onchange();
            await wait();
            if(!hint.hidden)return false;
            el('printMode').value='shot';el('printMode').onchange();
            await wait();
            if(hint.hidden)return false;
            el('printRange').value='scene';el('printRange').onchange();
            await wait();
            const printNote=el('printOcclusionNote').textContent;
            if(hint.hidden||!hintRows()||!/整场/.test(printNote))return false;
            app.compose.close();
            await wait();
            if(!hint.hidden||el('printOcclusionNote').textContent!==''||beforePrint!==JSON.stringify([app.doc,app.renderer.viewState]))return false;
            window.__directorReport={flags,blocked:blocked+'° -> '+fixedYaw+'°',fourOpenMs:openMs,fourFlags,fourNote,printNote};
            return true;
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
          case 'mcu2p':
          case 'millennium':
          case 'divator': {
            if(app.state.kit.mask!==id||app.state.kit.air!=='none')return false;
            const original=JSON.stringify(app.doc);
            document.getElementById('poseAiOpen').click();
            const ready=!document.getElementById('poseAiApply').disabled;
            document.getElementById('poseAiClose').click();
            return ready&&JSON.stringify(app.doc)===original;
          }
          case 'hunter': {
            if(app.state.kit.feet!=='rain'||document.getElementById('rainOptions').hidden)return false;
            const original=JSON.stringify(app.doc);
            const before=app.state.kit.bootColor??app.state.kit.rubber;
            const next=[...document.getElementById('rainPalette').children].find(b=>b.getAttribute('aria-pressed')!=='true');
            if(!next)return false;
            next.click();
            const dyed=app.state.kit.bootColor??app.state.kit.rubber;
            if(dyed===before||JSON.stringify(app.doc)===original)return false;
            document.getElementById('undo').click();
            return JSON.stringify(app.doc)===original&&app.history.historyList.length===0;
          }
          case 'figure-ai': {
            const el=k=>document.getElementById('figureAi'+k),before=JSON.stringify(app.doc);
            if(el('Apply').disabled||el('Before').toDataURL()===el('After').toDataURL())return false;
            el('Items').querySelector('[data-op=setShoulders] input').click();
            if(JSON.stringify(app.doc)!==before||el('Apply').disabled)return false;
            el('Apply').click();
            if(app.state.height!==172||app.state.locks.shoulders)return false;
            document.getElementById('undo').click();
            return JSON.stringify(app.doc)===before&&app.history.historyList.length===0;
          }
          case 'look-ai': {
            const el=k=>document.getElementById('lookAi'+k),before=JSON.stringify(app.doc),color=app.state.hair.color;
            if(el('Apply').disabled||el('Before').toDataURL()===el('After').toDataURL())return false;
            el('Pony').click();
            el('Items').querySelector('[data-op=setHairColor] input').click();
            if(JSON.stringify(app.doc)!==before||el('Apply').disabled)return false;
            el('Apply').click();
            if(app.state.hair.style!=='pony'||app.state.hair.color!==color)return false;
            document.getElementById('undo').click();
            return JSON.stringify(app.doc)===before&&app.history.historyList.length===0;
          }
          case 'pose-ai': {
            const el=k=>document.getElementById('poseAi'+k),before=JSON.stringify(app.doc);
            if(el('Apply').disabled||el('Before').toDataURL()===el('After').toDataURL())return false;
            el('Reach').click();
            el('View').value='right';el('View').onchange();
            if(!el('Items').querySelector('[data-joint=Knee_L]')||el('After').hidden)return false;
            el('Wave').click();
            el('Items').querySelector('[data-joint=Neck] input').click();
            if(JSON.stringify(app.doc)!==before||el('Apply').disabled)return false;
            el('Apply').click();
            if(app.state.joints.Neck||app.state.joints.Hand_L?.[2]!==16)return false;
            document.getElementById('undo').click();
            el('Open').click();
            el('Mode').value='manual';el('Mode').onchange();
            el('JSON').value='{}';el('JSON').oninput();el('Run').click();
            if(!el('Apply').disabled||!el('Prompt').value.includes('requestId'))return false;
            el('Mode').value='model';el('Mode').onchange();
            el('Text').value='';el('Text').oninput();
            const canvas=document.createElement('canvas');
            canvas.width=1200;canvas.height=800;
            canvas.getContext('2d').drawImage(el('Before'),0,0);
            const blob=await new Promise(resolve=>canvas.toBlob(resolve));
            const bag=new DataTransfer();
            bag.items.add(new File([blob],'private-reference.png',{type:'image/png'}));
            el('File').files=bag.files;await el('File').onchange();
            const photo=el('Photo');
            if(photo.hidden||photo.width!==768||photo.height!==512||el('Allow').checked)return false;
            const original=Object.getOwnPropertyDescriptor(window,'LanguageModel');
            let calls=0,pixels=false,closed=false;
            try{
              Object.defineProperty(window,'LanguageModel',{configurable:true,value:{
                availability(){calls++;return 'available'},
                create(){return {
                  prompt(input,{responseConstraint}){
                    const [message,image]=input[0].content;
                    pixels=image.value===photo&&image.type==='image'&&!message.value.includes('private-reference');
                    const header=JSON.parse(message.value.split('\n')[1]);
                    if(responseConstraint.properties.requestId.enum[0]!==header.requestId)return '{}';
                    return JSON.stringify({...header,changes:[{joint:'Neck',angles:[4,28,0]}]});
                  },destroy(){closed=true}
                }}
              }});
              await el('Run').onclick();
              if(calls||!el('Apply').disabled)return false;
              el('Allow').click();await el('Run').onclick();
              if(calls!==1||!pixels||!closed||el('Apply').disabled)return false;
              el('Clear').click();
              if(!el('Apply').disabled||!photo.hidden||photo.width!==1||el('Allow').checked)return false;
              el('Close').click();
            }finally{
              if(original)Object.defineProperty(window,'LanguageModel',original);
              else delete window.LanguageModel;
            }
            return JSON.stringify(app.doc)===before&&app.history.historyList.length===0;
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
        case 'shots': {
          if(!app.compose.isOpen()||app.doc.shots.length!==4)return false;
          const el=id=>document.getElementById(id);
          const wait=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
          const change=async(id,value)=>{
            el(id).value=value;el(id).onchange();await wait();
            const start=performance.now();
            while(el('printOcclusion').getAttribute('aria-busy')==='true'){
              if(performance.now()-start>15000)throw Error('Gear check timeout');
              await wait();
            }
          };
          const rows=()=>[...el('printOcclusionRows').children].map(li=>li.textContent);
          const snapshot=()=>JSON.stringify([app.doc,app.renderer.viewState,app.history.historyList]);
          for(const shot of app.doc.shots){
            app.compose.recall(shot);
            if(app.compose.current()?.id!==shot.id)return false;
          }
          const before=snapshot();
          app.compose.open('prints');
          el('px').value=640;
          await change('printMode','item');
          if(!/^透视 · 约 .*px/.test(rows()[0]))throw Error('Gear perspective: '+rows());
          const mask=[...el('printItem').options].find(o=>o.value.startsWith('mask.'));
          await change('printItem',mask.value);
          if(!el('printOcclusionNote').textContent.includes(mask.textContent.split(' · ').at(-1)))return false;
          const perspective=rows()[0];
          await change('printMode','itemViews');
          await change('view2','top');
          if(rows().length!==3||!/^俯视 · 约 /.test(rows()[1]))throw Error('Gear views: '+rows());
          const views=rows();
          await change('printMode','atlas');
          const count=rows().length;
          const t0=performance.now();
          await change('printRange','scene');
          const atlasMs=Math.round(performance.now()-t0),atlas=rows();
          if(count>=atlas.length||atlas.length!==13||!atlas[8].startsWith('第 2 页')||atlas.some(t=>!t.endsWith('四向完整')))
            throw Error('Gear atlas: '+JSON.stringify(atlas));
          await change('printMode','list');
          if(!el('printOcclusion').hidden||rows().length)return false;
          app.compose.close();
          window.__gearReport={perspective,views,atlas,atlasMs};
          return before===snapshot();
        }
        case 'wrist': {
          const el=id=>document.getElementById(id);
          const change=(id,value)=>{el(id).value=value;el(id).dispatchEvent(new Event('change'))};
          const before=JSON.stringify(app.doc);
          const position=()=>JSON.stringify(app.renderer.viewState.target);
          const hand=position();
          if(el('sceneFitMatchRow').hidden||el('sceneFitMatch').options.length!==2||!el('sceneFitMovePanel').hidden)return false;
          if(!/左手 × 设备箱/.test(el('sceneFitPair').selectedOptions[0].textContent))return false;
          change('sceneFitMatch','1');
          const arm=position();
          if(arm===hand||!el('sceneFitNodes').textContent.includes('Elbow_L × World_case'))return false;
          if(!/左前臂 × 设备箱/.test(el('sceneFitPair').selectedOptions[0].textContent))return false;
          change('sceneFitPart','actor:Elbow_L');
          if(!el('sceneFitMatchRow').hidden||el('sceneFitPair').options.length!==1)return false;
          change('sceneFitPart','object:case');
          if(el('sceneFitMatch').value!=='1'||el('pins').querySelectorAll('[data-crossing]').length!==1)return false;
          change('sceneFitPart','actor:Hand_L');
          el('sceneFitLocate').click();
          if(position()!==hand||!el('sceneFitOthers').textContent.includes('左前臂'))return false;
          el('sceneFitBack').click();
          return app.renderer.viewState.span>480&&before===JSON.stringify(app.doc)&&!app.history.historyList.length;
        }
        case 'clearance': {
          const el=id=>document.getElementById(id),snapshot=()=>JSON.stringify(app.doc);
          const before=snapshot(),[base,box]=app.doc.world.objects;
          if(el('sceneFitInside').hidden||!el('sceneFitInside').textContent.includes(box.name))return false;
          if(el('sceneFitMovePanel').hidden||el('sceneFitMove').value!==box.id)return false;
          for(const item of [base,box]){
            el('sceneFitMove').value=item.id;el('sceneFitMove').dispatchEvent(new Event('change'));
            if(!el('sceneFitMoveNote').textContent.includes(item.name))return false;
          }
          if(!el('sceneFitMoveNote').textContent.includes('377 mm')||before!==snapshot())return false;
          const ghost=app.sceneFit.ghostLayer();
          if(!ghost?.ghost||ghost.object.id!==box.id||ghost.transform.p[2]!==box.position[2]+377)return false;
          el('sceneFitPreview').checked=false;el('sceneFitPreview').onchange();
          if(app.sceneFit.ghostLayer()||before!==snapshot())return false;
          el('sceneFitPreview').checked=true;el('sceneFitPreview').onchange();
          el('sceneFitApply').click();
          const after=snapshot();
          if(box.position[2]!==377||app.history.historyList.length!==1||!el('sceneFitResult').hidden)return false;
          el('undo').click();
          if(before!==snapshot())return false;
          el('sceneFitScan').click();
          if(el('sceneFitInside').hidden)return false;
          el('redo').click();
          el('sceneFitScan').click();
          return after===snapshot()&&el('sceneFitResult').hidden;
        }
        case 'carry': {
          const el=id=>document.getElementById(id);
          if(app.objects.current()?.parent?.anchor!=='Hand_L')return false;
          const before=JSON.stringify(app.doc);
          el('sceneFitScan').click();
          if(!/左手 × 设备箱.*救援员 × 转运箱/.test(el('sceneFitPair').selectedOptions[0]?.textContent))return false;
          el('objectSnap').click();
          if(!el('sceneFitResult').hidden||el('sceneFitPart').options.length)return false;
          el('sceneFitScan').click();
          el('sceneFitGroup').value='held';el('sceneFitGroup').dispatchEvent(new Event('change'));
          if(!/右手 × 设备箱.*搭档 × 转运箱/.test(el('sceneFitPair').selectedOptions[0]?.textContent))return false;
          el('undo').click();
          if(!el('sceneFitResult').hidden||before!==JSON.stringify(app.doc))return false;
          el('sceneFitScan').click();
          return el('sceneFitPair').options.length===1&&el('sceneFitNodes').textContent.includes('Hand_L × World_case');
        }
        case 'staging': {
          const el=id=>document.getElementById(id);
          const wait=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
          if(!(app.objects.current()?.kind==='bench' && app.layers.length===2))return false;
          const docBefore=JSON.stringify(app.doc);
          const t0=performance.now();
          el('sceneFitScan').click();
          await wait();
          const scanMs=Math.round(performance.now()-t0);
          const report=el('sceneFitReport').textContent;
          if(el('sceneFitResult').hidden||!/互穿/.test(report))return false;
          const options=[...el('sceneFitPair').options].map(o=>o.textContent);
          if(options.length!==2||!options.every(t=>/[左右]大腿 × 长凳.*整备长凳/.test(t)))return false;
          const marker=()=>[...el('pins').children].find(e=>e.dataset.crossing);
          if(!marker())return false;
          const view=JSON.stringify(app.renderer.viewState),targets=new Set();
          const choose=value=>{
            el('sceneFitPart').value=value;
            el('sceneFitPart').dispatchEvent(new Event('change'));
          };
          for(const side of ['R','L']){
            choose('actor:Thigh_'+side);
            if(el('sceneFitPair').options.length!==1||!el('sceneFitNodes').textContent.includes('Thigh_'+side+' × World_bench'))return false;
            el('sceneFitLocate').click();
            await wait();
            if(app.renderer.viewState.span>480||!marker()||el('pins').querySelector('[data-sibling-region]'))return false;
            targets.add(JSON.stringify(app.renderer.viewState.target));
          }
          choose('object:bench');
          if(targets.size!==2||!el('pins').querySelector('[data-sibling-region]')||!el('sceneFitNodes').textContent.includes('Thigh_L'))return false;
          el('sceneFitBack').click();
          await wait();
          if(JSON.stringify(app.renderer.viewState)!==view)return false;
          choose('all');
          if(docBefore!==JSON.stringify(app.doc)||app.history.historyList.length!==0)return false;
          const groups=[...el('sceneFitGroup').options].map(o=>o.textContent);
          if(groups.length!==2||!/人物与物件/.test(groups[1]))return false;
          el('sceneFitGroup').value='mixed';el('sceneFitGroup').onchange();
          if(el('sceneFitPair').options.length!==options.length)return false;
          el('sceneFitGroup').value='all';el('sceneFitGroup').onchange();
          const bench=app.doc.world.objects.find(o=>o.kind==='bench');
          bench.position[0]+=2500;app.camera.rebuild();
          await wait();
          if(!el('sceneFitResult').hidden||marker()||el('sceneFitReport').textContent!=='场景或姿势已变，请重新检查。')return false;
          if(app.history.historyList.length!==0)return false;
          // Pose tools: mirror keeps non-held port side, copy leaves target side untouched,
          // and personal pose presets save, apply, mirror-apply, undo and delete.
          document.querySelector('[data-tab=pose]').click();
          await wait();
          const activeId=app.doc.active,poseSrc=JSON.stringify(app.state),sideBefore=app.state.side;
          el('poseMirror').click();
          await wait();
          const mirrored=JSON.parse(JSON.stringify(app.state.joints));
          if(Object.keys(mirrored).length!==15||app.state.side!==sideBefore)return false;
          if(JSON.stringify(app.state)===poseSrc||app.history.historyList.length!==1)return false;
          el('undo').click();
          await wait();
          if(JSON.stringify(app.state)!==poseSrc||app.history.historyList.length!==0)return false;
          const otherActor=app.doc.actors.find(a=>a.id!==activeId),otherBefore=JSON.stringify(otherActor.state);
          el('poseCopy').click();
          await wait();
          const copyOther=app.doc.actors.find(a=>a.id!==activeId);
          if(JSON.stringify(copyOther.state.joints)!==JSON.stringify(app.state.joints)||copyOther.state.stance!==app.state.stance)return false;
          if(app.history.historyList.length!==1)return false;
          el('undo').click();
          await wait();
          if(JSON.stringify(app.doc.actors.find(a=>a.id!==activeId).state)!==otherBefore||app.history.historyList.length!==0)return false;
          el('posePresetName').value='验收姿势';
          el('savePosePreset').click();
          await wait();
          if(app.shelf.poseEntries().length!==1||el('poseOwned').children.length!==1)return false;
          const poseId=app.shelf.poseEntries()[0][0];
          el('poseOwned').querySelector('button').click();
          await wait();
          if(app.history.historyList.length!==1)return false;
          el('undo').click();
          await wait();
          const mirrorApply=[...el('poseOwned').querySelectorAll('button')].find(b=>b.textContent==='镜像套用');
          mirrorApply.click();
          await wait();
          if(JSON.stringify(app.state.joints)!==JSON.stringify(mirrored)||app.state.side!==sideBefore||app.history.historyList.length!==1)return false;
          el('undo').click();
          await wait();
          if(JSON.stringify(app.state)!==poseSrc||app.history.historyList.length!==0)return false;
          app.shelf.removeEntry(poseId);
          if(app.shelf.poseEntries().length!==0)return false;
          window.__stagingReport={scanMs,options,report,pose:{mirroredJoints:Object.keys(mirrored).length,presetChecked:true}};
          return true;
        }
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
    if(id==='shots'){
      const {atlas,...report}=await run(()=>window.__gearReport);
      const zip=await download(async app=>{
        app.compose.open('prints');
        const mode=document.getElementById('printMode'),range=document.getElementById('printRange');
        mode.value='atlas';mode.onchange();
        range.value='scene';range.onchange();
        await app.compose.prints.download();
        app.compose.close();
      });
      // The offline ZIP writer uses uncompressed local entries, with the manifest first.
      const entries=new Map();
      for(let offset=0;zip.readUInt32LE(offset)===0x04034b50;){
        assert.equal(zip.readUInt16LE(offset+8),0);
        const endName=offset+30+zip.readUInt16LE(offset+26);
        const start=endName+zip.readUInt16LE(offset+28),end=start+zip.readUInt32LE(offset+18);
        entries.set(zip.toString('utf8',offset+30,endName),zip.subarray(start,end));
        offset=end;
      }
      assert.deepEqual([...entries.keys()],['equipment.json','图鉴_1.png','图鉴_2.png']);
      const {items}=JSON.parse(entries.get('equipment.json'));
      assert.equal(items.length,atlas.length);
      assert(items.every((r,i)=>atlas[i].includes(r.name)&&r.sizeMm.length===3));
      const sizes=[...entries.values()].slice(1).map(png=>[png.readUInt32BE(16),png.readUInt32BE(20)]);
      assert.deepEqual(sizes,[[437,640],[640,616]]);
      console.log('PASS: four camera bookmarks, isolated gear and downloaded atlas ZIP',{...report,items:items.length,sizes});
    }
    if(id==='staging'){
      const report=await run(()=>window.__stagingReport);
      assert(report&&report.options.length,'Missing scene interpenetration report');
      console.log('PASS: scene interpenetration check',JSON.stringify(report));
    }
    if(id==='director'){
      const report=await run(()=>window.__directorReport);
      assert(report&&report.fourOpenMs>0,'Missing director occlusion report');
      console.log('PASS: occlusion panel, suggested angle and four-person check',JSON.stringify(report));
    }
    if(id==='hair-edit'){
      await touch(false);
      await size(1366,768);
    }
  }
  console.log('PASS:',ids.size,'offline examples, pose phrases, reference consent and mock model, wrist part switching, enclosure, clearance and undo, four layouts, partial relighting, camera batch, outfit repair, partial approval and simulated hair drag');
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
