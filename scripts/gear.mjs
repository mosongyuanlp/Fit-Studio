// node scripts/gear.mjs pack meta.json mesh.glb extra.myItem.fitgear.json
// node scripts/gear.mjs check extra.myItem.fitgear.json
import fs from 'node:fs';
import {validateItem, decodeGearMesh} from '../src/equipment/standard.js';
import {registerItems,items} from '../src/equipment/registry.js';
import {need} from '../src/io/mesh-reader.js';

const [mode,input,model,target]=process.argv.slice(2);
try{
  need(input && ['check','pack'].includes(mode),'用法见 docs/EQUIPMENT_STANDARD.md');
  need(fs.statSync(input).size<=32500000,'输入文件超过 32.5 MB');
  const item=JSON.parse(fs.readFileSync(input,'utf8'));
  if(mode==='pack'){
    need(model && target && fs.statSync(model).size<=24000000,'需要一个不超过 24 MB 的 GLB 和一个新文件名');
    need(item.slot==='extra','仅静态挂件可以直接封装 GLB');
    item.model={kind:'glb',data:fs.readFileSync(model).toString('base64')};
  }
  validateItem(item);
  registerItems([...items.filter(r=>r.id!==item.id),item]);
  if(item.model.kind==='glb'){
    const mesh=decodeGearMesh(item);
    console.log(mesh.count+' triangles · '+mesh.dims.map(v=>v.toFixed(1)).join(' × ')+' mm');
  }
  if(item.model.kind==='factory')need(items.some(r=>r.slot==='extra' && r.model.kind==='factory' && r.model.base===item.model.base),'挂件生成器未注册');
  if(item.model.stock)need(fs.existsSync(new URL('../assets/models/'+item.model.file,import.meta.url)),'找不到内置原始网格');
  if(mode==='pack')fs.writeFileSync(target,JSON.stringify(item,null,2)+'\n',{flag:'wx'});
  console.log('OK · '+item.id+' · '+item.name+' · '+item.version);
}catch(e){console.error('装备校验失败 · '+e.message);process.exitCode=1}
