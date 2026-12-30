// Optional integration check for a machine with Chrome. The editor itself has no dependencies.
import {spawnSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const html=readFileSync(new URL('../FitStudio_V5.html',import.meta.url),'utf8');
const tmp=mkdtempSync(join(tmpdir(),'fit-studio-'));
const entry='startEditor(readLocalPack());';
assert.equal(html.split(entry).length,2);

function checkPage() {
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
    result='PASS '+dark+' foreground samples, '+silhouette+' actor pixels, alpha, ground, camera, views, card, 15 joints and '+(withObjects-withoutObjects)+' prop pixels';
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
  const child=spawnSync(process.env.CHROME_BIN || 'google-chrome',[
    '--headless','--no-first-run','--disable-background-networking',
    '--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--window-size=1100,740',
    '--user-data-dir='+join(tmp,'profile'),'--dump-dom',pathToFileURL(file).href+'#duo'
  ],{timeout:240000,encoding:'utf8',maxBuffer:12000000});
  if(child.error)throw child.error;
  if(child.status!==0 || !child.stdout.includes('<body>PASS ')) {
    const detail=child.stdout.match(/<body>FAIL ([^<]+)/)?.[1];
    console.error(child.stderr.slice(-1000));
    throw Error(detail || 'Chrome failed to render the standalone editor');
  }
  console.log('Chrome / file / WebGL 2 / dual character / pose controls:',child.stdout.match(/<body>(PASS [^<]+)/)[1]);
} finally {
  rmSync(tmp,{recursive:true,force:true,maxRetries:3});
}
