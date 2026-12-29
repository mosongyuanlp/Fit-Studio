import test from 'node:test';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { createSession } from '../src/project/session.js';
import { newProject } from '../src/project/document.js';
import { wearLook } from '../src/equipment/catalog.js';

function inspect(data){
  const view=new DataView(data.buffer,data.byteOffset,data.byteLength);
  const u=offset=>view.getUint32(offset,true);
  assert.equal(u(0),0x46546c67);
  assert.equal(u(4),2);
  assert.equal(u(8),data.byteLength);
  assert.equal(u(16),0x4e4f534a);
  const j=JSON.parse(new TextDecoder().decode(data.subarray(20,20+u(12))));
  const bin=28+u(12);
  assert.equal(u(bin-4),0x004e4942);
  assert.equal(j.buffers[0].byteLength,data.length-bin);
  for(const b of j.bufferViews) {
    assert.equal(b.byteOffset%4,0);
    assert(b.byteOffset+b.byteLength<=data.length-bin);
  }
  for(const n of j.nodes){
    if(n.mesh!=null)assert(j.meshes[n.mesh]);
    if(n.skin!=null)assert(j.skins[n.skin]);
    assert(n.matrix.every(Number.isFinite));
    for(const i of n.children||[])assert(j.nodes[i]);
  }
  for(const m of j.meshes)for(const p of m.primitives){
    assert(j.materials[p.material]);assert(j.accessors[p.indices]);
    for(const a of Object.values(p.attributes))assert(j.accessors[a]);
  }
  for(const a of j.accessors) {
    const bytes=j.bufferViews[a.bufferView];
    if(a.componentType===5126){
      const values=new Float32Array(data.buffer,data.byteOffset+bin+bytes.byteOffset,bytes.byteLength/4);
      for(const v of values) if(!Number.isFinite(v)) assert.fail('Non-finite geometry');
    }
  }
  for(const skin of j.skins||[]){
    for(const i of skin.joints)assert(j.nodes[i]);
    assert.equal(j.accessors[skin.inverseBindMatrices].count,skin.joints.length);
  }
  return j;
}

test('combined GLB keeps two armatures and 628 mm of lateral separation',()=>{
  const session=createSession();
  const {doc}=session.load(JSON.parse(fs.readFileSync('examples/Two_Characters.fit.json')));
  const model=inspect(session.exportGLB(doc,true,true));
  assert.equal(model.skins.length,2);
  assert(model.skins[0].joints.every(j=>!model.skins[1].joints.includes(j)));
  const roots=model.scenes[0].nodes.map(i=>model.nodes[i]);
  assert(Math.abs(roots[1].matrix[12]-roots[0].matrix[12]-.628)<1e-6);
  const names=model.nodes.map(n=>n.name);
  for(const n of ['p1_Neck','p2_Neck','p2_CTRL_Top','p1_Flex_Primary'])assert(names.includes(n),n);
});
test('gear-only export does not detach live nodes',()=>{
  const session=createSession(),doc=newProject();
  wearLook(doc.actors[0].state,'chemical');
  const {model}=session.layers(doc)[0], before=model.roots.mask.up;
  const j=inspect(session.exportGLB(doc,false,false,'gear'));
  assert.equal(j.nodes.some(n=>n.name==='Pelvis'),false);
  assert.equal(j.nodes.some(n=>n.name==='HEAD_PM'),true);
  assert.equal(before,model.roots.mask.up);
});
