import { readPack } from './assets.mjs';
import { MAX_FILE_BYTES } from '../src/project/limits.js';
// Headless project export. Refuse overwrites and accept only explicit JSON/GLB paths.
import fs from 'node:fs';
import { parseArgs } from 'node:util';
import { createSession } from '../src/project/session.js';
const {values, positionals:[source,destination,...rest]}=parseArgs({
  allowPositionals:true,
  options:{pack:{type:'string'},core:{type:'boolean'},static:{type:'boolean'},active:{type:'boolean'}}
});
if (!source?.toLowerCase().endsWith('.json') || !destination?.toLowerCase().endsWith('.glb') || rest.length)
  throw Error('node scripts/export.mjs project.fit.json scene.glb [--active] [--static] [--pack local.json | --core]');
if (fs.existsSync(destination)) throw Error('Output already exists. Choose a new filename.');
if (fs.statSync(source).size>MAX_FILE_BYTES) throw Error('Project exceeds 135 MB');
const json=file=>JSON.parse(fs.readFileSync(file,'utf8'));
if(values.core && values.pack) throw Error('Choose either --core or --pack.');
const pack=values.core ? {} : readPack(values.pack);
const session=createSession(pack.stock);
const {doc}=session.load(json(source));
const bytes=session.exportGLB(doc,!values.active,!values.static,'both');
fs.writeFileSync(destination,bytes,{flag:'wx'});
console.log('Saved',destination,'·',values.active ? doc.active : doc.actors.length+' actor(s)','·',bytes.length,'bytes');
