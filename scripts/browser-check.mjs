// Build a separate diagnostic page. The distributed editor remains untouched.
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {Script} from 'node:vm';
const read=f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8');
const target='startEditor(readLocalPack());';
const core=read('dist/FitStudio_V5_Core.html');
if(core.split(target).length!==2) throw Error('Editor entry point changed');
const check=read('tests/browser-smoke.js');
new Script(check);
const banner='<div id="lab" style="position:fixed;z-index:9999;top:9px;left:12px;max-width:94vw;color:white;background:#143c41;box-shadow:0 3px 18px #10282f40;border-radius:12px;padding:14px 18px;line-height:1.7;white-space:pre-wrap;font-size:14px;max-height:90vh;overflow:auto">正在检查本机浏览器…</div>';
const html=core.replace(target,'window.fitLab = startEditor(readLocalPack());')
  .replace('</body>',()=>banner+'<script>\n'+check+'\n</script></body>');
const file=fileURLToPath(new URL('../dist/Browser_Check.html',import.meta.url));
fs.writeFileSync(file,html);
console.log('Browser_Check.html · offline diagnostics built');
