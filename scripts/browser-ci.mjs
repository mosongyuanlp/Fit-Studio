// Optional integration check for a machine with Chrome. The editor itself has no dependencies.
import {spawnSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const html=readFileSync(process.env.STUDIO_HTML || new URL('../FitStudio_V5.html',import.meta.url),'utf8');
const tmp=mkdtempSync(join(tmpdir(),'fit-studio-'));
const entry='startEditor(readLocalPack());';
assert.equal(html.split(entry).length,2);

async function checkPage() {
  const assertUI=(ok,why)=>{if(!ok) throw Error(why)};
  let result;
  try {
    const app=window.checkedEditor;
    assertUI(app,document.querySelector('#notice')?.textContent || 'Startup failed');
    assertUI(app.tab==='scene' && app.layers.length===2,'Offline demo did not load');
    assertUI(app.layers[0].model.nodes.some(n=>n.name==='sakura_-1'),'Detailed mask missing');
    assertUI(app.layers[0].model.nodes.some(n=>n.name==='sas_0'),'Detailed regulator missing');
    const gl=app.renderer.cv.getContext('webgl2');
    assertUI(gl && !gl.isContextLost(),'WebGL 2 unavailable');
    app.renderer.draw(480,360);
    const pixels=new Uint8Array(480*360*4);
    gl.readPixels(0,0,480,360,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    assertUI(gl.getError()===gl.NO_ERROR,'WebGL drawing failed');
    let dark=0;
    for(let i=0;i<pixels.length;i+=4) if(pixels[i]+pixels[i+1]+pixels[i+2]<485)dark++;
    assertUI(dark>120 && dark<165000,'No foreground or background');
    const ui=id=>document.getElementById(id);
    ui('composeOpen').click();
    ui('shotName').value='检查机位';
    ui('storeShot').click();
    assertUI(app.doc.shots.length===1, 'Bookmark failed');
    const live=()=>JSON.stringify([app.doc,app.renderer.viewState,app.history.historyList.length,app.renderer.cv.width,app.renderer.cv.height]);
    ui('picture').click();
    const print=app.compose.prints;
    const before=live();
    const cfg={...print.options(),px:640,ratio:4/5,alpha:true,floor:false};
    const output=print.generate(cfg).pages[0].canvas;
    assertUI(output.width===512 && output.height===640 && output.toDataURL().startsWith('data:image/png;base64,'),'PNG output size or signature');
    const rgba=c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    function opaque(c){
      const a=rgba(c);
      let n=0;
      for(let i=3;i<a.length;i+=4)if(a[i]>180)n++;
      return n;
    }
    const silhouette=opaque(output);
    assertUI(silhouette>4000 && silhouette<512*640*.85,'Invalid transparent background');
    const floor=print.generate({...cfg,floor:true}).pages[0].canvas;
    assertUI(opaque(floor)>silhouette+200,'Floor missing from PNG');
    const item=print.generate({...cfg,mode:'itemViews',item:'mask.pro'}).pages[0].canvas;
    assertUI(opaque(item)>3500,'Accessory sheet empty');
    const card=print.generate({...cfg,mode:'card'}).pages[0].canvas;
    assertUI(card.width===640 && card.height===486 && card.toDataURL().length>5000,'Character card failed');
    assertUI(before===live(),'Export modified live state');
    ui('closeComposition').click();
    document.querySelector('#editActor').click();
    document.querySelector('[data-neck="-22"]').click();
    assertUI(app.state.shape.neckDelta===-22,'Cannot edit neck');
    document.querySelector('#undo').click();
    assertUI(app.state.shape.neckDelta===-12,'Undo failed');
    const sample=JSON.parse(ui('localPack').textContent).scenes.staging;
    app.saves.openProject(sample,false);
    app.joints.show(true);
    const joints=()=>document.querySelectorAll('#pins .jointPin');
    assertUI(joints().length===15 && ui('jointPanel').offsetWidth>0,'Scene joint controls unavailable');
    const elbow=document.querySelector('[data-joint="Elbow_L"]');
    const rect=elbow.getBoundingClientRect(),x=rect.x+rect.width/2,y=rect.y+rect.height/2;
    const trigger=(target,type,dx)=>target.dispatchEvent(new PointerEvent(type,{
      bubbles:true,cancelable:true,clientX:x+dx,clientY:y,pointerId:5,pointerType:'touch',button:0
    }));
    const initial=app.state.joints.Elbow_L[0],depth=app.history.historyList.length;
    ui('jointAxis').value='x';
    trigger(elbow,'pointerdown',0);
    trigger(ui('stage'),'pointermove',-15);
    trigger(ui('stage'),'pointermove',-30);
    trigger(ui('stage'),'pointerup',-30);
    app.camera.rebuild(false);
    assertUI(ui('joint').value==='Elbow_L' && app.state.joints.Elbow_L[0]===initial-18 &&
      app.history.historyList.length===depth+1,'Dragging the joint failed');
    ui('undo').click();
    assertUI(app.state.joints.Elbow_L[0]===initial,'Expected a single pose undo');
    ui('picture').click();
    assertUI(!joints().length,'Markers must be hidden during composition');
    const shot=range=>opaque(print.generate({...cfg,range,ratio:4/3}).pages[0].canvas);
    const withObjects=shot('scene'),isolated=shot('actor');
    for(const o of app.doc.world.objects)o.visible=false;
    app.camera.rebuild();
    const withoutObjects=shot('scene');
    assertUI(withObjects>withoutObjects+1000 && isolated<withoutObjects &&
      isolated===shot('actor'),'World object PNG visibility or isolation failed');
    assertUI(gl.getError()===gl.NO_ERROR,'WebGL error after dragging');
    ui('closeComposition').click();
    app.saves.openProject(JSON.parse(ui('localPack').textContent).scenes.carry,false);
    app.objects.showHandoff();
    const prop=()=>app.stageLayers.find(l=>l.object);
    const pose=()=>[...prop().transform.p,...prop().transform.r.flat()];
    const same=prior=>pose().every((v,i)=>Math.abs(v-prior[i])<1e-8);
    const start=pose(),first=shot('scene'),alone=shot('actor');
    assertUI(ui('carryActor').value==='p2' && ui('carryAnchor').value==='Hand_R','Handoff target missing');
    ui('objectVisible').click();
    const carried=first-shot('scene');
    assertUI(carried>500 && shot('actor')===alone,'Held object PNG visibility or isolation failed');
    ui('objectVisible').click();
    ui('objectBind').click();
    assertUI(prop().object.parent.actor==='p2' && same(start),'Handoff changed world pose');
    ui('objectSnap').click();
    assertUI(!same(start) && prop().object.position.every(v=>v===0),'Snap did not reach hand');
    const held=pose();
    app.cast.select('p2');
    app.state.joints.Elbow_R=[-95,0,0];
    app.camera.rebuild(false);
    assertUI(!same(held),'Raising elbow did not move case');
    const raised=pose(),raisedPixels=shot('scene');
    app.saves.openProject(app.session.save(app.doc,{group:true,camera:app.renderer.viewState}),false);
    assertUI(same(raised) && shot('scene')===raisedPixels,'Held pose or pixels changed after reload');
    ui('objectRelease').click();
    assertUI(!prop().object.parent && same(raised),'Release changed world pose');
    ui('undo').click();
    assertUI(prop().object.parent.actor==='p2' && same(raised) && gl.getError()===gl.NO_ERROR,'Handoff undo failed');
    document.querySelector('[data-tab=library]').click();
    ui('jumpRecord').click();
    ui('gearSlot').value='feet';
    ui('gearSlot').dispatchEvent(new Event('change'));
    ui('gearSearch').value='防化靴';
    ui('gearSearch').dispatchEvent(new Event('input'));
    assertUI(ui('gearRecord').value==='feet.chemical' && ui('gearThumbnail').querySelector('canvas')?.width===540,'Catalogue filter or thumbnail failed');
    ui('wearRecord').click();
    ui('gearSlot').value='all';
    ui('gearSearch').value='冲锋夹克';
    ui('gearSearch').dispatchEvent(new Event('input'));
    assertUI(ui('gearRecord').value==='upper.shell','Shell jacket search failed');
    ui('wearRecord').click();
    assertUI(opaque(print.generate({...cfg,mode:'itemViews',item:'feet.chemical'}).pages[0].canvas)>2500 && gl.getError()===gl.NO_ERROR,'Workwear item views failed');
    ui('gearSearch').value='feet.rain';
    ui('gearSearch').dispatchEvent(new Event('input'));
    const prior=ui('gearThumbnail').firstChild;
    app.cast.select('p1');
    assertUI(ui('gearThumbnail').firstChild!==prior && ui('gearInfo').textContent.startsWith('feet.rain'),'Stale catalogue preview after actor switch');
    document.querySelector('[data-tab=gear]').click();
    document.querySelector('[data-mode=scba]').click();
    ui('partStudy').open=true;
    ui('spreadParts').click();
    const assembly=()=>print.generate({...cfg,mode:'shot',range:'actor',ratio:1.25}).pages[0].canvas;
    const exploded=assembly();
    assertUI(opaque(exploded)>4500 && ui('partDistances').children.length===4,'Missing exploded parts');
    ui('joinParts').click();
    assertUI(!app.state.separation && assembly().toDataURL()!==exploded.toDataURL(),'Assembled and exploded renders identical');
    ui('undo').click();
    assertUI(app.state.separation?.lid>0,'Exploded state not restored');
    for(const id of ['valve','socket','web','visor']){
      document.querySelector('[data-detail='+id+']').click();
      assertUI(opaque(assembly())>4500 && gl.getError()===gl.NO_ERROR,'Promask close-up failed '+id);
    }
    app.closet.lookBtns.ocean.click();
    const maskChoice=app.closet.clothIds.mask;
    maskChoice.value='divator';
    maskChoice.dispatchEvent(new Event('change'));
    const yellowMask=assembly().toDataURL();
    ui('divatorGrey').click();
    const greyMask=assembly().toDataURL();
    assertUI(!ui('divatorDyes').hidden && app.state.kit.divatorBody==='#91979e' && greyMask!==yellowMask,'DIVATOR skirt color did not change');
    ui('divatorFrame').value='#ae452b';
    ui('divatorFrame').dispatchEvent(new Event('input'));
    app.camera.flush();
    assertUI(app.engine.mats.DivatorFrame.c==='#ae452b' && assembly().toDataURL()!==greyMask,'DIVATOR frame did not change');
    [...ui('connectionViews').children].find(b=>b.textContent==='呼吸阀').click();
    assertUI(app.selected==='Divator_Valve' && opaque(assembly())>4500 && gl.getError()===gl.NO_ERROR,'DIVATOR valve close-up failed');
    for(const id of ['mcu2p','millennium']){
      maskChoice.value=id;
      maskChoice.dispatchEvent(new Event('change'));
      assertUI(!ui('gasDyes').hidden && ui('divatorDyes').hidden && ui('gasShow').checked,'Missing gas mask controls');
      const original=assembly().toDataURL();
      const recolor=(key,value)=>{
        ui(key).value=value;
        ui(key).dispatchEvent(new Event('input'));
        app.camera.flush();
        return assembly().toDataURL();
      };
      const body=recolor('color','#1b685e'),lens=recolor('gasLens','#ee8106'),can=recolor('gasCan','#c44222');
      assertUI(new Set([original,body,lens,can]).size===4,'Mask, lens or canister did not change pixels: '+id);
      ui('gasReset').click();
      assertUI(assembly().toDataURL()===original,'Gas mask colors were not restored: '+id);
      ui('gasShow').click();
      assertUI(!app.engine.handles.Gas_Canister&&assembly().toDataURL()!==original,'Visible canister after removal');
      ui('undo').click();
      assertUI(!!app.engine.handles.Gas_Canister && gl.getError()===gl.NO_ERROR,'Canister undo failed');
    }
    app.closet.lookBtns.dive.click();
    assertUI(ui('divatorDyes').hidden,'DIVATOR color controls still visible');
    document.querySelector('[data-tab=gear]').click();
    const spare=[...ui('connectionViews').children].find(b=>b.textContent==='备用二级头');
    spare.click();
    assertUI(app.selected==='Octopus' && opaque(assembly())>1800,'Dive detail missing');
    ui('showHose').click();
    assertUI(!app.engine.nodes.some(n=>n.name.startsWith('Flex_')) && !app.engine.handles.SpareRouteB,'Dive hose visibility failed');
    document.querySelector('[data-tab=hair]').click();
    ui('cuts').children[3].click();
    const knot=document.querySelector('[data-knot=sideL]');
    assertUI(knot && document.querySelectorAll('[data-knot]').length===13,'Hair points missing');
    const initialHair=assembly().toDataURL();
    ui('fitScan').click();
    assertUI(document.querySelector('[data-crossing]') && initialHair===assembly().toDataURL(),'Missing check marker or contaminated print');
    const priorSteps=app.history.historyList.length;
    trigger(knot.isConnected?knot:document.querySelector('[data-knot=sideL]'),'pointerdown',0);
    trigger(ui('stage'),'pointermove',40);
    trigger(ui('stage'),'pointerup',40);
    app.camera.rebuild(false);
    assertUI(app.state.hair.points?.sideL && !document.querySelector('[data-crossing]') &&
      app.history.historyList.length===priorSteps+1 && assembly().toDataURL()!==initialHair,'Hair drag, stale report or export failed');
    ui('undo').click();
    assertUI(!app.state.hair.points && gl.getError()===gl.NO_ERROR,'Hair undo failed');
    ui('fitScan').click();ui('fitNext').click();
    const dot=document.querySelector('[data-crossing]');
    assertUI(dot && Math.abs(parseFloat(dot.style.left)-app.renderer.cv.clientWidth/2)<1,'Intersection framing failed');
    const totalPairs=ui('fitPair').options.length;
    ui('fitIgnoreContact').click();
    assertUI(ui('fitPair').options.length<totalPairs,'Contact filter did not reduce pairs');
    ui('fitIgnoreContact').click();
    assertUI(ui('fitPair').options.length===totalPairs,'Contact filter did not restore pairs');
    app.renderer.viewState.yaw+=Math.PI;app.camera.pins();
    assertUI(document.querySelector('[data-crossing]')?.classList.contains('far'),'Rear crossing not marked occluded');
    document.querySelector('[data-tab=addons]').click();
    ui('prop_radio').click();
    ui('undo').click();
    document.querySelector('[data-tab=figure]').click();
    document.querySelector('[data-neck="-22"]').click();
    assertUI(app.session.assetStats().count===0,'Redo-branch asset was not reclaimed');
    app.saves.openProject(JSON.parse(ui('localPack').textContent).scenes.duo,false);
    document.querySelector('[data-create=wall]').click();
    document.querySelector('[data-create=steps]').click();
    app.doc.actors[0].position=[0,0,450];
    app.doc.actors[0].rotation=[0,0,0];
    app.doc.actors[1].position=[0,0,-450];
    app.doc.actors[1].rotation=[0,0,0];
    app.doc.world.objects.forEach(o=>o.visible=false);
    app.camera.rebuild();
    app.renderer.setCamera(0,.06,2400,[0,900,0]);
    const renderPasses=()=>print.generate({...print.options(),px:640,ratio:4/3,alpha:false,floor:false,range:'scene',mode:'passes'});
    const packFront=renderPasses();
    assertUI(packFront.pages.length===4 && packFront.camera.format==='fit-camera','Passes bundle invalid');
    const [pCol,pDep,pId,pSil]=packFront.pages.map(p=>rgba(p.canvas));
    const allowed=new Set(['#000000',...packFront.camera.segments.map(s=>s.color)]);
    const hexOf=(buf,i)=>'#'+[buf[i],buf[i+1],buf[i+2]].map(v=>v.toString(16).padStart(2,'0')).join('');
    let mismatch=0,invalidColors=0,minGray=255,maxGray=0,fg=0;
    const seen=new Set();
    const colorOwner=new Map(packFront.camera.segments.map(s=>[s.color,s.actor]));
    const depthStats=buf=>{
      const acc={p1:[0,0],p2:[0,0]};
      for(let i=0;i<buf.length;i+=4){
        const hex=hexOf(buf,i),own=colorOwner.get(hex);
        if(own){acc[own][0]+=pDepCur[i];acc[own][1]++;}
      }
      return {p1:acc.p1[0]/Math.max(1,acc.p1[1]),p2:acc.p2[0]/Math.max(1,acc.p2[1])};
    };
    let pDepCur=pDep;
    for(let i=0;i<pSil.length;i+=4){
      const silOn=pSil[i]>0,depOn=pDep[i]>0,idOn=(pId[i]+pId[i+1]+pId[i+2])>0;
      if(pSil[i]!==pSil[i+1]||pSil[i]!==pSil[i+2]||(pSil[i]!==0&&pSil[i]!==255))mismatch++;
      if(silOn!==depOn || silOn!==idOn)mismatch++;
      const hex=hexOf(pId,i);
      if(!allowed.has(hex))invalidColors++;
      if(idOn){seen.add(hex);fg++;if(pDep[i]<minGray)minGray=pDep[i];if(pDep[i]>maxGray)maxGray=pDep[i];}
    }
    assertUI(fg>5000 && mismatch===0 && invalidColors===0 && seen.size>=8 && maxGray-minGray>120,
      'Passes alignment/ID/depth failed: fg='+fg+' mm='+mismatch+' bad='+invalidColors+' segs='+seen.size+' range='+(maxGray-minGray));
    const frontMean=depthStats(pId);
    app.renderer.setCamera(Math.PI,.06,2400,[0,900,0]);
    const packBack=renderPasses();
    pDepCur=rgba(packBack.pages[1].canvas);
    const backId=rgba(packBack.pages[2].canvas);
    const backOwner=new Map(packBack.camera.segments.map(s=>[s.color,s.actor]));
    const backAcc={p1:[0,0],p2:[0,0]};
    for(let i=0;i<backId.length;i+=4){
      const own=backOwner.get(hexOf(backId,i));
      if(own){backAcc[own][0]+=pDepCur[i];backAcc[own][1]++;}
    }
    const backMean={p1:backAcc.p1[0]/Math.max(1,backAcc.p1[1]),p2:backAcc.p2[0]/Math.max(1,backAcc.p2[1])};
    assertUI(frontMean.p1>frontMean.p2+40 && backMean.p2>backMean.p1+40,
      'Depth occlusion did not flip on orbit: front='+JSON.stringify(frontMean)+' back='+JSON.stringify(backMean));

    // Alpha 11: 3-point lighting (red key + world lock), backdrop reference image, and depth-aware DoF.
    // Read a canvas once per pass. Calling getImageData inside a pixel loop
    // would copy the full 640×480 image over 300,000 times.
    const meanRgb=(buf,mask)=>{
      let r=0,g=0,b=0,n=0;
      for(let i=0;i<buf.length;i+=4){
        if(mask[i]){r+=buf[i];g+=buf[i+1];b+=buf[i+2];n++;}
      }
      return n?{r:r/n,g:g/n,b:b/n,n}:{r:0,g:0,b:0,n:0};
    };
    app.renderer.setCamera(0,.06,2400,[0,900,0]);
    const basePack=renderPasses();
    const [baseCol,baseDep,baseId,baseSil]=basePack.pages.map(p=>rgba(p.canvas));
    const fgBefore=meanRgb(baseCol,baseSil);
    const colorShot=(alpha=false)=>rgba(print.generate({...print.options(),px:640,ratio:4/3,alpha,floor:false,range:'scene',mode:'shot'}).pages[0].canvas);
    const technical=()=>print.generate({...cfg,mode:'itemViews',item:'mask.pro'}).pages[0].canvas.toDataURL();
    const neutralItem=technical();
    app.history.record();
    Object.assign(app.doc.world.lighting,{space:'camera',ambient:0.05,keyColor:'#ff2424',key:2.2,fill:0,rim:0,yaw:-30,pitch:20});
    app.camera.rebuild();
    const redCol=colorShot();
    const fgRed=meanRgb(redCol,baseSil);
    assertUI(fgRed.r>fgRed.g+40 && fgRed.r>fgBefore.r-40,'Red key lighting did not shift foreground pixels: '+JSON.stringify({fgBefore,fgRed}));
    Object.assign(app.doc.world.lighting,{fillColor:'#00ff00',rimColor:'#0000ff'});
    assertUI(colorShot().every((v,i)=>v===redCol[i]),'Disabled fill/rim lights still tinted reflections');
    assertUI(technical()===neutralItem,'Scene lighting changed the technical gear sheet');
    // World-locked light illuminates opposite sides differently when orbiting 180 deg.
    app.doc.world.lighting={...app.doc.world.lighting,space:'world',ambient:0.04,keyColor:'#ffffff',key:2.0,fill:0,rim:0,yaw:0,pitch:10};
    app.camera.rebuild();
    const worldFront=print.generate({...print.options(),px:640,ratio:4/3,alpha:false,floor:false,range:'scene',mode:'passes'});
    const wfMean=meanRgb(rgba(worldFront.pages[0].canvas),rgba(worldFront.pages[3].canvas));
    app.renderer.setCamera(Math.PI,.06,2400,[0,900,0]);
    const worldBack=print.generate({...print.options(),px:640,ratio:4/3,alpha:false,floor:false,range:'scene',mode:'passes'});
    const wbMean=meanRgb(rgba(worldBack.pages[0].canvas),rgba(worldBack.pages[3].canvas));
    assertUI(wfMean.r>wbMean.r+18,'World-locked light did not stay fixed across 180 deg orbit: '+JSON.stringify({wfMean,wbMean}));
    ui('undo').click();

    // Use a real PNG decoder, including a transparent corner and a cold project reload.
    app.renderer.setCamera(0,.06,2400,[0,900,0]);
    document.querySelector('[data-pane=stageLook]').click();
    assertUI(!ui('stageLook').hidden && ui('lightFields').children.length===10,'Lighting controls unavailable');
    const bgCv=document.createElement('canvas');bgCv.width=32;bgCv.height=32;
    const bgCtx=bgCv.getContext('2d');
    bgCtx.fillStyle='#ff00ff';bgCtx.fillRect(0,0,32,16);
    bgCtx.fillStyle='#00ffff';bgCtx.fillRect(0,16,32,16);
    bgCtx.clearRect(26,0,6,10);
    const encoded=type=>Uint8Array.from(atob(bgCv.toDataURL(type,0.95).split(',')[1]),c=>c.charCodeAt(0));
    const importImage=file=>ui('backdropFile').onchange({target:{files:[file]}});
    const bgBin=encoded('image/png');
    await importImage(new File([bgBin],'ci-bg.png',{type:'image/png'}));
    const bgKey=app.doc.world.backdrop.asset;
    assertUI(app.session.getAsset(bgKey)?.image?.naturalWidth===32,'Real PNG import or decode failed');
    const savedBg=app.session.save(app.doc,{group:true,camera:app.renderer.viewState});
    const bgShot=colorShot(),topPx=(2*640+4)*4,botPx=(477*640+4)*4,holePx=(35*640+605)*4;
    assertUI(bgShot[topPx]>200 && bgShot[topPx+1]<40 && bgShot[topPx+2]>200,'Backdrop top magenta mismatch');
    assertUI(bgShot[botPx]<40 && bgShot[botPx+1]>200 && bgShot[botPx+2]>200,'Backdrop bottom cyan mismatch');
    const matchesBase=(image,px)=>[0,1,2].every(k=>image[px+k]===baseCol[px+k]);
    assertUI(matchesBase(bgShot,holePx),'PNG alpha did not reveal the gradient behind the image');
    const bgAlpha=colorShot(true);
    assertUI(bgAlpha[topPx+3]===0 && bgAlpha[botPx+3]===0,'Transparent export must hide backdrop image');
    ui('backdrop_fit').value='contain';
    ui('backdrop_fit').dispatchEvent(new Event('change'));
    const contained=colorShot(),inside=(2*640+112)*4;
    assertUI(matchesBase(contained,topPx) && contained[inside+1]<40,'Contain did not preserve the whole image');
    const opacity=ui('backdropFields').querySelector('input');
    opacity.value='0.5';
    opacity.dispatchEvent(new Event('change'));
    assertUI(Math.abs(colorShot()[inside+1]-baseCol[inside+1]/2)<=1,'Backdrop opacity did not blend with the base');
    ui('undo').click();
    ui('undo').click();
    ui('undo').click();
    app.history.record();
    assertUI(!app.session.getAsset(bgKey),'Cleared redo branch retained the old backdrop');
    const broken=structuredClone(savedBg);
    broken.assets[bgKey].data=btoa(String.fromCharCode(...bgBin.slice(0,33)));
    const beforeBad=live(),bankBefore=app.session.assetStats().count;
    let rejected=false;
    try{await app.saves.openProject(broken)}catch{rejected=true}
    assertUI(rejected && live()===beforeBad && app.session.assetStats().count===bankBefore,'Undecodable PNG changed the open project');
    await app.saves.openProject(savedBg);
    assertUI(colorShot().every((v,i)=>v===bgShot[i]),'First export after reopening lost the backdrop');
    ui('undo').click();
    for(const ext of ['jpeg','webp']){
      const type='image/'+ext;
      await importImage(new File([encoded(type)],'ci-bg.'+ext,{type}));
      const image=colorShot();
      assertUI(app.session.getAsset(app.doc.world.backdrop.asset)?.mime===type &&
        image[topPx]>200 && image[topPx+1]<40 && image[botPx]<40 && image[botPx+1]>200,'Failed to decode or render '+type);
      ui('undo').click();
    }

    // Depth-aware DoF: p1 sharp & p2 blurred when focused on p1, reversed when focused on p2, raw passes unchanged.
    const edgeEnergy=(buf,idBuf,ownerMap,actorId)=>{
      let sum=0,cnt=0;
      const w=640,h=480;
      for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
        const i=(y*w+x)*4,ir=i+4;
        if(ownerMap.get(hexOf(idBuf,i))!==actorId || ownerMap.get(hexOf(idBuf,ir))!==actorId)continue;
        sum+=Math.abs(buf[i]-buf[ir])+Math.abs(buf[i+1]-buf[ir+1])+Math.abs(buf[i+2]-buf[ir+2]);
        cnt++;
      }
      return sum/Math.max(1,cnt);
    };
    const ownerBase=new Map(basePack.camera.segments.map(s=>[s.color,s.actor]));
    const sharpP1=edgeEnergy(baseCol,baseId,ownerBase,'p1');
    const sharpP2=edgeEnergy(baseCol,baseId,ownerBase,'p2');
    app.renderer.setCamera(0,.06,2400,[0,900,0]);
    document.querySelector('[data-pane=shots]').click();
    app.cast.select('p1');
    ui('focusActor').click();
    const off1=app.renderer.viewState.focus;
    ui('dofRange').value='85';
    ui('dofRange').dispatchEvent(new Event('input'));
    const dofPack1=renderPasses();
    const dofCol1=rgba(dofPack1.pages[0].canvas);
    const checkRaw=pack=>[baseDep,baseId,baseSil].forEach((base,i)=>{
      const page=pack.pages[i+1], buf=rgba(page.canvas);
      assertUI(buf.length===base.length && buf.every((v,k)=>v===base[k]),'DoF contaminated '+page.name);
    });
    checkRaw(dofPack1);
    assertUI(dofPack1.camera.camera.dof===85 && Math.abs(dofPack1.camera.camera.focusOffsetMm-off1)<0.02,'DoF metadata missing in fit-camera JSON');
    const p1FocusE1=edgeEnergy(dofCol1,baseId,ownerBase,'p1');
    const p1FocusE2=edgeEnergy(dofCol1,baseId,ownerBase,'p2');
    app.cast.select('p2');
    ui('focusActor').click();
    const off2=app.renderer.viewState.focus;
    assertUI(off1<0 && off2>0 && technical()===neutralItem,'Focus direction or technical sheet isolation failed');
    const dofPack2=renderPasses();
    checkRaw(dofPack2);
    const dofCol2=rgba(dofPack2.pages[0].canvas);
    const p2FocusE1=edgeEnergy(dofCol2,baseId,ownerBase,'p1');
    const p2FocusE2=edgeEnergy(dofCol2,baseId,ownerBase,'p2');
    const sharpness=[p1FocusE1/sharpP1,p1FocusE2/sharpP2,p2FocusE1/sharpP1,p2FocusE2/sharpP2].map(x=>x.toFixed(3)).join('/');
    assertUI(p1FocusE1>sharpP1*0.85 && p1FocusE2<sharpP2*0.82 && p2FocusE2>sharpP2*0.85 && p2FocusE1<sharpP1*0.82,
      'DoF sharpness switch failed: '+JSON.stringify({sharpness,off1,off2,sharpP1,sharpP2,p1FocusE1,p1FocusE2,p2FocusE1,p2FocusE2}));
    assertUI(gl.getError()===gl.NO_ERROR,'WebGL error after Alpha 11 checks');
    document.querySelector('[data-tab=figure]').click();
    const proposalBaseline=live();
    await app.advisor.open();
    const left=ui('adviceBefore'),right=ui('adviceAfter');
    assertUI(!ui('adviceApply').disabled && opaque(left)>5000 && left.toDataURL()!==right.toDataURL(),'Proposal comparison missing');
    const rejectedAdvice=JSON.parse(ui('adviceJSON').value);
    rejectedAdvice.changes[0].after=999;
    ui('adviceJSON').value=JSON.stringify(rejectedAdvice);
    ui('adviceJSON').dispatchEvent(new Event('input'));
    ui('adviceParse').click();
    assertUI(ui('adviceApply').disabled && right.hidden,'Invalid proposal kept old approval');
    ui('adviceClose').click();
    assertUI(live()===proposalBaseline && gl.getError()===gl.NO_ERROR,'Preview leaked into the live scene');
    result='PASS '+dark+' foreground samples, '+silhouette+' actor pixels, alpha, ground, camera, views, card, 15 joints, '+(withObjects-withoutObjects)+' prop pixels, '+carried+' held pixels, handoff, reload, equipment catalogue, Promask, DIVATOR, dive gear, hair drag, multi-region fit check, occlusion, asset GC, '+fg+'-px aligned depth/ID/silhouette passes ('+seen.size+' segs), 3-point lighting (red R-G '+(fgRed.r-fgRed.g).toFixed(1)+', world front-back '+(wfMean.r-wbMean.r).toFixed(1)+'), PNG/JPEG/WebP, backdrop reload, depth-aware DoF ('+sharpness+', raw RGBA identical), isolated advice and invalid proposal rejection';
  } catch (err) {
    result='FAIL '+String(err.message).slice(0,400);
  }
  document.body.textContent=result;
}

try {
  // Use a temporary, isolated copy with no adjacent assets and a clean user data directory.
  const raw=html.replace(entry,'window.checkedEditor = '+entry);
  const instrumented=raw.replace('</body>',()=>'<script>('+checkPage.toString()+')();</script></body>');
  const file=join(tmp,'editor.html');
  writeFileSync(file,instrumented);
  const browser=process.env.CHROME_BIN || 'google-chrome';
  const child=spawnSync(browser,[
    '--headless','--no-first-run','--disable-background-networking',
    '--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--window-size=1100,740',
    '--user-data-dir='+join(tmp,'profile'),'--virtual-time-budget=10000','--dump-dom',pathToFileURL(file).href+'#duo'
  ],{timeout:240000,encoding:'utf8',maxBuffer:12000000});
  if(child.error)throw child.error;
  if(child.status!==0 || !child.stdout.includes('<body>PASS ')) {
    const detail=child.stdout.match(/<body>FAIL ([^<]+)/)?.[1];
    console.error(child.stderr.slice(-1000));
    throw Error(detail || 'Chrome failed to render the standalone editor');
  }
  console.log(/msedge/i.test(browser)?'Edge':'Chrome','/ file / WebGL 2 / dual character / pose controls:',child.stdout.match(/<body>(PASS [^<]+)/)[1]);
} finally {
  rmSync(tmp,{recursive:true,force:true,maxRetries:3});
}
