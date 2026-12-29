// Optional migration sweep for the V4 kit's sample projects.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createSession} from '../src/project/session.js';
const [folder,pack]=process.argv.slice(2);
if(!folder)throw Error('node scripts/check-v4.mjs ../private/v4 ../private/local.json');
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const files=fs.readdirSync(folder).filter(f=>f.endsWith('.json')).sort();
assert(files.length,'No legacy samples');
const session=createSession(pack?read(pack).stock:{});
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
