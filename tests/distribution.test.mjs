import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {loadUI} from './harness.mjs';
import {looks} from '../src/equipment/catalog.js';
import {createSession} from '../src/project/session.js';
import {readPack,bundledScenes} from '../scripts/assets.mjs';

const htmlFile='dist/FitStudio_V5.html';
const html=fs.readFileSync(htmlFile,'utf8');
const embedded=JSON.parse(html.split('id="localPack">')[1].split('</script>')[0]);

test('single-file edition contains all catalog covers, model bytes and license',()=>{
  assert(html.includes(fs.readFileSync('LICENSE','utf8').trim()));
  assert(!/<script[^>]*\ssrc=|<link[^>]*stylesheet/i.test(html));
  assert.deepEqual(Object.keys(embedded.covers).sort(),Object.keys(looks).sort());
  for(const [key,url] of Object.entries(embedded.covers)){
    assert(url.startsWith('data:image/webp;base64,'));
    assert(Buffer.from(url.split(',')[1],'base64').equals(fs.readFileSync('assets/covers/'+key+'.webp')));
  }
  for(const [key,file] of [['sas','SAS'],['sakura','Sakura']])
    assert(Buffer.from(embedded.stock[key],'base64').equals(fs.readFileSync('assets/models/'+file+'.glb')));
  assert.deepEqual(embedded.scenes,bundledScenes());
});

test('duo opens offline with both original models and the SCBA on separate actors',()=>{
  const {app}=loadUI(htmlFile,undefined,'#duo');
  assert.equal(app.tab,'scene');
  assert.equal(app.layers.length,2);
  const names=app.layers[0].model.nodes.map(n=>n.name);
  for(const expected of ['sakura_-1','sas_0','sas_1','sas_2','sas_3']) assert(names.includes(expected),expected);
  assert.equal(app.doc.actors[1].state.kit.pack,'scba');
  assert.equal(app.doc.actors[1].state.kit.mask,'pro');
  for (const [name,b] of Object.entries(app.closet.lookBtns)) assert.equal(b.children[0].src,embedded.covers[name]);
});

test('neck comparison opens without a server and supports further editing',()=>{
  const {app,$,click}=loadUI(htmlFile,undefined,'#neck');
  assert.equal(app.layers.length,3);
  assert.equal(app.doc.active,'p2');
  assert.equal(app.state.shape.neckDelta,-12);
  $('editActor').click();click('neck','12');
  assert.equal(app.state.shape.neckDelta,12);
  assert.equal(app.doc.actors[0].state.shape.neckDelta,0);
});

test('packaged example is the complete rigged export with two independent skeletons',()=>{
  const raw=fs.readFileSync('examples/Two_Characters.glb');
  assert.equal(raw.readUInt32LE(8),raw.length);
  const json=JSON.parse(raw.subarray(20,20+raw.readUInt32LE(12)));
  assert.equal(json.skins.length,2);
  assert.equal(json.scenes[0].nodes.length,2);
  for(const name of ['p1_Neck','p2_Neck','p1_sakura_-1','p1_sas_0','p2_HEAD_PM',
    'p2_PM_05_Grille','p2_PM_06_Cover','p2_PM_Port_Insert','p2_LDV_Cover'])
    assert(json.nodes.some(n=>n.name===name),name);
  const engine=createSession(readPack().stock);
  const {doc}=engine.load(bundledScenes().duo);
  assert.equal(doc.actors.length,2);
  // Avoid strict byte comparison across different JS engines and CPU math libraries.
  const out=Buffer.from(engine.exportGLB(doc,true,true));
  const current=JSON.parse(out.subarray(20,20+out.readUInt32LE(12)));
  assert.deepEqual(current.nodes.map(n=>n.name),json.nodes.map(n=>n.name));
  assert.deepEqual(current.meshes.map(m=>m.primitives.length),json.meshes.map(m=>m.primitives.length));
});
