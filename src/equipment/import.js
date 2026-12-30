import { b64, need } from '../io/mesh-reader.js';

// The paired-file draft allowed IDs outside the eight native slots. Keep the
// original ID and revision on the actor. The inventory namespaces them separately.
export function draftIdentity(gearId,gearRevision){
  need(typeof gearId==='string' && /^[a-z][a-z0-9_.-]{2,79}$/.test(gearId) &&
    Number.isSafeInteger(gearRevision) && gearRevision>0,'双文件装备编号或修订号无效');
  return {gearId,gearRevision,gearVersion:'r'+gearRevision,source:'本地双文件装备包',license:'未声明'};
}

function fromDraft(d,file){
  need(d.format==='fitgear' && d.units==='m' && d.axis==='Y-up,+Z-front','请核对双文件装备的格式、单位和坐标轴');
  need(typeof d.label==='string' && d.label.trim() && d.label.length<=80,'请核对装备名称');
  need(file && /^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\.glb$/i.test(file.name) && d.model?.file===file.name,
    '请同时选择说明中指定的本地 GLB 文件');
  const identity=draftIdentity(d.id,d.revision);
  const scale=d.scalePercent??100;
  need(Number.isFinite(scale) && scale>=1 && scale<=400,'双文件装备比例应在 1 至 400 之间');
  const defaults={offset:d.offsetMm??[0,0,0],rotation:d.rotationDeg??[0,0,0],scale,stretch:[100,100,100],center:false};
  // A transient envelope reuses the same geometry and transform checks as a new
  // package. Only the identity above is saved. Never register this envelope.
  const record={format:'fitgear',schema:1,slot:'extra',id:'extra.pairedImport',name:d.label.trim(),
    order:0,version:'1.0.0',source:identity.source,license:identity.license,thumbnail:'iso',
    anchor:d.anchor,compatibleMasks:[],parameters:Object.keys(defaults),defaults,dimensionsMm:d.dimensionsMm??undefined};
  return {record,identity};
}

async function readGearFiles(files){
  const json=files.filter(f=>/\.json$/i.test(f.name));
  const glb=files.filter(f=>/\.glb$/i.test(f.name));
  need(json.length===1 && glb.length<=1 && json.length+glb.length===files.length,'每次选一份装备 JSON 和至多一个 GLB');
  need(json[0].size<=32500000,'装备包过大');
  const data=JSON.parse(await json[0].text());
  const file=glb[0];
  const result=data?.version===1 && data.schema===undefined ? fromDraft(data,file) : {record:data};
  if(file){
    need(result.record?.slot==='extra' && result.record.model===undefined,'请选独立的挂件元数据，内嵌包无需另选模型');
    need(file.size<=24000000,'GLB 超过 24 MB');
    result.record.model={kind:'glb',data:b64(new Uint8Array(await file.arrayBuffer()))};
  }
  return result;
}
export { readGearFiles };
