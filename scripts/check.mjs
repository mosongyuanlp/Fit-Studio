// Run anywhere with Node alone, including on Windows and in a fresh offline folder.
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import path from 'node:path';
const cwd = fileURLToPath(new URL('../',import.meta.url));
const {values} = parseArgs({options:{pack:{type:'string'}, testsOnly:{type:'boolean'}}});
if (+process.versions.node.split('.')[0] < 20) throw Error('Node 20+ required');
function run(args, env={}) {
  const child=spawnSync(process.execPath,args,{cwd,stdio:'inherit',env:{...process.env,...env}});
  if (child.error) throw child.error;
  if (child.status!==0) process.exit(child.status ?? 1);
}
const tests = readdirSync(path.join(cwd,'tests')).filter(x=>x.endsWith('.test.mjs')).sort().map(x=>'tests/'+x);
const runner=['--test','--test-concurrency=1'];
run(['scripts/build.mjs']);
if(!values.testsOnly) run(['scripts/manual.mjs']);
if(!values.testsOnly) run(['scripts/browser-check.mjs']);
run([...runner,...tests], {STUDIO_HTML:'dist/FitStudio_V5_Core.html'});
if (values.pack) {
  run(['scripts/build.mjs','--pack',path.resolve(values.pack)]);
  run([...runner,'tests/ui.test.mjs'], {STUDIO_HTML:'dist/FitStudio_V5.html'});
}
console.log('All checks passed.');
