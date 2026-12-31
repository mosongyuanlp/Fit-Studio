// Build a separate diagnostic page. The distributed editor remains untouched.
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {Script} from 'node:vm';
import {measureFour} from './four-person.mjs';
const read=f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8');
const target='startEditor(readLocalPack());';
const core=read('dist/FitStudio_V5_Core.html');
if(core.split(target).length!==2) throw Error('Editor entry point changed');
const check=measureFour.toString()+'\n'+read('tests/browser-smoke.js');
new Script(check);
const banner=read('web/browser-check.html');
const html=core.replace(target,'window.fitLab = startEditor({useShelf:false});')
  .replace('</body>',()=>banner+'<script>\n'+check+'\n</script></body>');
const file=fileURLToPath(new URL('../dist/Browser_Check.html',import.meta.url));
fs.writeFileSync(file,html);
console.log('Browser_Check.html · offline diagnostics built');
