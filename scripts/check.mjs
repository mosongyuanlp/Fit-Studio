// Build the complete offline editor and check a clean distribution with Node alone.
import {spawnSync} from 'node:child_process';
import {readdirSync,readFileSync,copyFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import path from 'node:path';
const cwd=fileURLToPath(new URL('../',import.meta.url));
const {values}=parseArgs({options:{
  pack:{type:'string'}, testsOnly:{type:'boolean'}, refresh:{type:'boolean'}, verify:{type:'boolean'}
}});
const [major,minor]=process.versions.node.split('.').map(Number);
if (major<20 || (major===20 && minor<10) || (major===21 && minor<1)) throw Error('Node 20.10+ or 22+ required');
if ([values.testsOnly,values.refresh,values.verify].filter(Boolean).length>1)
  throw Error('Choose only one of --verify, --refresh or --testsOnly');
if(values.pack && (values.refresh || values.verify))
  throw Error('Use repository assets for --refresh or --verify');

function run(args, env={}) {
  const child=spawnSync(process.execPath,args,{cwd,stdio:'inherit',env:{...process.env,...env}});
  if (child.error) throw child.error;
  if (child.status!==0) process.exit(child.status ?? 1);
}
const tests = readdirSync(path.join(cwd,'tests')).filter(x=>x.endsWith('.test.mjs')).sort().map(x=>'tests/'+x);
const runner=['--test','--test-concurrency=1'];
run(['scripts/gear-index.mjs','--check']);
run(['scripts/build.mjs']);
if(!values.testsOnly) {
  run(['scripts/build.mjs','--core']);
  run(['scripts/manual.mjs']);
  run(['scripts/browser-check.mjs']);
}
run([...runner,...tests], {STUDIO_HTML:'dist/FitStudio_V5.html'});
if(!values.testsOnly) run(['scripts/check-v4.mjs']);
if (values.pack) {
  run(['scripts/build.mjs','--pack',path.resolve(values.pack)]);
  run([...runner,'tests/ui.test.mjs'], {STUDIO_HTML:'dist/FitStudio_V5_Custom.html'});
}
if(values.refresh || values.verify) {
  const files=['FitStudio_V5.html','FitStudio_V5_Manual.html','Browser_Check.html'];
  for (const file of files) {
    const built=path.join(cwd,'dist',file), ready=path.join(cwd,file);
    if(values.refresh) copyFileSync(built,ready);
    if(!readFileSync(built).equals(readFileSync(ready))) throw Error(file+' is stale. Run node scripts/check.mjs --refresh');
    console.log('OK',file);
  }
}
console.log('All checks passed.');
