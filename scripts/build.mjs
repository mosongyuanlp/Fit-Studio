// Zero-dependency, deterministic offline build. Source runs as standard ES modules.
// For file://, wrap a DAG of named imports in closures. Reject unsupported syntax.
import fs from 'node:fs';
import { bundledScenes, readPack } from './assets.mjs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Script} from 'node:vm';
import {parseArgs} from 'node:util';

const root = fileURLToPath(new URL('../',import.meta.url));
const read = file => fs.readFileSync(path.join(root,file),'utf8');
const { values } = parseArgs({options:{pack:{type:'string'},core:{type:'boolean'}}});
const modules = new Map(), pending = new Set(), code = ['"use strict";','(() => {'];

function bundle(file) {
  if (!file.startsWith('src/') || !file.endsWith('.js')) throw Error('Invalid internal dependency: '+file);
  if (modules.has(file)) return modules.get(file);
  if (pending.has(file)) throw Error('Cyclic module: '+file);
  pending.add(file);
  const names = new Set();
  const source = read(file)
    .replace(/^import (\w+) from '\.\.\/\.\.\/assets\/equipment\/([A-Za-z0-9_.-]+\.fitgear\.json)' with \{ type: 'json' \};$/gm,(_,name,entry)=>{
      if(file!=='src/equipment/records.js')throw Error('Unexpected JSON import');
      const data=JSON.parse(read('assets/equipment/'+entry));
      return 'const '+name+' = JSON.parse('+JSON.stringify(JSON.stringify(data))+');';
    })
    .replace(/^import \{ ([\w$, ]+) \} from '([^']+)';$/gm, (_,raw,spec) => {
      const other = bundle(path.posix.join(path.posix.dirname(file),spec));
      for (const n of raw.split(',').map(x=>x.trim())) {
        if (!other.names.has(n)) throw Error(file+' expects missing export '+n+' from '+spec);
      }
      return 'const { '+raw+' } = '+other.id+';';
    })
    .replace(/^export \{ ([\w$, ]+) \};$/gm, (_,raw) => {
      for (const n of raw.split(',')) names.add(n.trim());
      return '';
    })
    .replace(/^export (const|function|class) (\w+)/gm, (_,kind,n)=>{
      names.add(n);
      return kind+' '+n;
    });
  if (/^(import|export)\s/m.test(source)) throw Error('Use single-line named imports and exports in '+file);
  const id = '_unit'+modules.size;
  code.push('// '+file,'const '+id+' = (() => {',source,'return { '+[...names].join(', ')+' };','})();');
  pending.delete(file);
  modules.set(file,{id,names});
  return modules.get(file);
}

bundle('src/main.js');
code.push('})();');
const js = code.join('\n');
new Script(js, { filename:'FitStudio.js' });
if(values.core && values.pack) throw Error('Choose either --core or --pack.');
const name = values.core ? 'FitStudio_V5_Core.html' : values.pack ? 'FitStudio_V5_Custom.html' : 'FitStudio_V5.html';
const data = values.core ? {} : {...readPack(values.pack), scenes:bundledScenes()};
const html = read('web/index.html')
  .replace('<!doctype html>',()=> '<!doctype html>\n<!--\n'+read('LICENSE').trimEnd()+'\n-->')
  .replace('<link rel="stylesheet" href="studio.css">',()=>'<style>\n'+read('web/studio.css')+'</style>')
  .replace('id="localPack">',()=> 'id="localPack">'+JSON.stringify(data).replaceAll('<','\\u003c'))
  .replace('<script type="module" src="../src/main.js"></script>',()=>'<script>\n'+js.replaceAll(/<\/script/gi,'<\\/script')+'\n</script>');
const dest = path.join(root,'dist',name);
fs.mkdirSync(path.dirname(dest),{recursive:true});
fs.writeFileSync(dest,html);
console.log(modules.size+' modules · '+path.basename(dest)+' · '+Buffer.byteLength(html)+' bytes');
