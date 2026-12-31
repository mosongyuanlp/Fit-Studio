// Build-time only. The offline editor reads embedded data and makes no file requests.
import {readFileSync} from 'node:fs';
import {items} from '../src/equipment/registry.js';
import {looks} from '../src/equipment/catalog.js';

const read = relative => readFileSync(new URL('../'+relative,import.meta.url));
const scene = name => JSON.parse(read('examples/'+name+'.fit.json'));
export function bundledScenes() {
  return {duo:scene('Two_Characters'), neck:scene('Neck_Study'),shots:scene('Camera_Study'),staging:scene('Staging'),carry:scene('Carry')};
}
export function readPack(override) {
  if (override) {
    const supplied=JSON.parse(readFileSync(override,'utf8'));
    for (const id of ['sas','sakura']) {
      if (!/^[\w+/=]+$/.test(supplied.stock?.[id] || '')) throw Error('Missing model: '+id);
    }
    return {stock:supplied.stock,covers:supplied.covers || {}};
  }
  const stock={}, covers={};
  for (const {model} of items) {
    if(!model.stock) continue;
    const id=model.stock, file=model.file;
    const data=read('assets/models/'+file);
    if (data.toString('ascii',0,4)!=='glTF' || data.readUInt32LE(4)!==2 ||
        data.readUInt32LE(8)!==data.length) throw Error('Invalid model: '+file);
    stock[id]=data.toString('base64');
  }
  for (const key of Object.keys(looks)) {
    const image=read('assets/covers/'+key+'.webp');
    if (image.toString('ascii',0,4)!=='RIFF' || image.toString('ascii',8,12)!=='WEBP')
      throw Error('Invalid cover: '+key);
    covers[key]='data:image/webp;base64,'+image.toString('base64');
  }
  return {stock,covers};
}
