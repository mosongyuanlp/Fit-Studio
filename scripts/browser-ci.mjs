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
    document.querySelector('#editActor').click();
    document.querySelector('[data-neck="-22"]').click();
    assertUI(app.state.shape.neckDelta===-22,'Cannot edit neck');
    document.querySelector('#undo').click();
    assertUI(app.state.shape.neckDelta===-12,'Undo failed');
    result='PASS '+dark+' foreground samples';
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
  ],{timeout:120000,encoding:'utf8',maxBuffer:12000000});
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
