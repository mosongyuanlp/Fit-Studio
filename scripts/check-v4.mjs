// Check the original V4 demo scenes with the same models as the desktop build.
import {readPack} from './assets.mjs';
import {fileURLToPath} from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createSession} from '../src/project/session.js';
const [folder=fileURLToPath(new URL('../examples/v4/',import.meta.url)),pack]=process.argv.slice(2);
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const files=fs.readdirSync(folder).filter(f=>f.endsWith('.json')).sort();
assert(files.length,'No legacy samples');
const session=createSession(readPack(pack).stock);
for(const file of files){
  const legacy=read(path.join(folder,file)),{doc}=session.load(legacy);
  assert.equal(legacy.format,'fit4');
  const state=doc.actors[0].state;
  assert.equal(state.shape.neckDelta,0,file);
  for(const k of ['sex','height','weight','bust','hips','waistCm','shoulders','kit','stance','hair'])
    assert.deepEqual(state[k],legacy.state[k],k+' in '+file);
  const next=session.load(session.save(doc)).doc;
  assert.deepEqual(doc,next);
  const model=session.layers(next)[0].model;
  assert(model.nodes.length);
  for(const node of model.nodes)for(const [key,mesh] of Object.entries(node.data)){
    assert(model.mats[key] && mesh.i.length>0 && mesh.v.every(Number.isFinite),file);
  }
  console.log('OK',file);
}
console.log(files.length,'legacy samples passed.');
