import { need, assetOf } from '../io/mesh-reader.js';
import { anchors } from './sockets.js';

export const slots={upper:'上装',lower:'下装',head:'头套',mask:'面部',air:'呼吸',pack:'背负',hands:'手套',feet:'鞋靴',extra:'挂件'};
const validKey=v=>typeof v==='string' && /^[A-Za-z][A-Za-z0-9_-]{0,47}$/.test(v) && !Object.hasOwn(Object.prototype,v);
const range=(v,a,b)=>Number.isFinite(v)&&v>=a&&v<=b;
const triple=(v,a,b)=>Array.isArray(v)&&v.length===3&&v.every(x=>range(x,a,b));
const color=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
export const gasMasks=['mcu2p','millennium'];
export const gasDyes=gasMasks.flatMap(id=>['Body','Lens','Can'].map(part=>id+part));
// Additional cuts are implemented locally on a specific base garment.
const details={
  upper:{canvas:'jacket',shell:'jacket'},lower:{canvas:'cargo',storm:'cargo'},
  hands:{mechanic:'neoprene',gauntlet:'rubber'},feet:{trail:'boots',rain:'high',chemical:'high'}
};
const allowed={
  upper:['suit','kit.trim'],lower:['kit.pants','kit.trim'],head:['kit.rubber'],hands:['kit.rubber'],feet:['kit.rubber','kit.trim'],
  mask:['kit.equip','kit.divatorBody','kit.divatorFrame','fitX','fitY','fitZ','showStrap','glass','color','side','kit.showCanister',...gasDyes.map(k=>'kit.'+k)],air:['side','kit.equip'],
  pack:['packSize','shoulder','waist','hoseDrop','showHose','kit.tank','tank'],
  extra:['offset','rotation','scale','stretch','center']
};
const tests={
  offset:v=>triple(v,-1200,1200),rotation:v=>triple(v,-180,180),scale:v=>range(v,.001,100000),stretch:v=>triple(v,10,400),
  center:v=>typeof v==='boolean',side:v=>v===1||v===-1,tank:v=>['silver','sage'].includes(v),
  showStrap:v=>typeof v==='boolean',showHose:v=>typeof v==='boolean',
  'kit.showCanister':v=>typeof v==='boolean',
  glass:v=>range(v,4,75),shoulder:v=>range(v,-35,55),waist:v=>range(v,-36,60),hoseDrop:v=>range(v,-90,195)
};
for(const k of ['packSize','fitX','fitY','fitZ']) tests[k]=v=>range(v,65,140);

export function validateItem(obj){
  need(obj?.format==='fitgear' && obj.schema===1,'需要 fitgear v1 装备文件');
  const {id,name,slot,model,parameters,defaults,compatibleMasks:masks}=obj;
  need(typeof slot==='string' && Object.hasOwn(slots,slot) && typeof id==='string' && id.startsWith(slot+'.') && validKey(id.slice(slot.length+1)),'装备 ID 与槽位不匹配');
  for(const label of [name,obj.source,obj.license])need(typeof label==='string'&&label.trim() && label.length<=96,'请填写名称、来源及授权信息');
  for(const label of [obj.material,obj.description])if(label!==undefined)
    need(typeof label==='string' && label.trim() && label.length<=160,'材质或说明无效');
  need(typeof obj.version==='string' && /^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(obj.version),'装备版本须为 x.y.z');
  need(Number.isInteger(obj.order) && range(obj.order,0,9999) && obj.thumbnail==='iso','请检查顺序或缩略图模式');
  need(typeof obj.anchor==='string' && Object.hasOwn(anchors,obj.anchor),'未知挂点');
  need(Array.isArray(masks) && masks.every(validKey) && masks.length<=64,'面罩兼容表错误');
  need(Array.isArray(parameters) && parameters.length<=16 && new Set(parameters).size===parameters.length &&
    defaults && typeof defaults==='object' && !Array.isArray(defaults)&&Object.keys(defaults).length===parameters.length,'参数与默认值不一致');
  for(const k of parameters)need(allowed[slot].includes(k)&&Object.hasOwn(defaults,k)&&(tests[k]||color)(defaults[k]),'参数范围或类型错误 · '+String(k).slice(0,32));
  need(model && typeof model==='object','缺少模型定义');
  for(const key of parameters){
    if(key==='kit.divatorBody'||key==='kit.divatorFrame')need(model.base==='divator','面裙与镜框配色需要 DIVATOR 版型');
    if(key==='kit.showCanister')need(gasMasks.includes(model.base),'侧罐开关需要防毒面具版型');
    if(key.startsWith('kit.')&&gasDyes.includes(key.slice(4)))
      need(gasMasks.includes(model.base)&&key.startsWith('kit.'+model.base),'防毒面具配色与版型不匹配');
  }
  if(model.detail!==undefined){
    need(model.kind==='parametric' && validKey(model.detail) && details[slot]?.[model.detail]===model.base,'版型与基础款不匹配');
    need(range(model.roughness,.05,.95),'请检查表面粗糙度');
  }
  if(slot==='extra'){
    if(obj.dimensionsMm!==undefined)need(triple(obj.dimensionsMm,0,20000) && Math.max(...obj.dimensionsMm)>0,'装备标注尺寸无效');
    need(allowed.extra.every(k=>parameters.includes(k)) && !masks.length,'挂件缺少变换参数');
    need(model.kind==='glb'||(model.kind==='factory' && validKey(model.base)),'挂件需要内嵌 GLB 或已登记的工厂');
    if(model.kind==='glb')need(typeof model.data==='string' && model.data.length>16 && model.data.length<=32000000 && model.data.length%4===0 && /^[A-Za-z0-9+/]+={0,2}$/.test(model.data),'GLB 数据缺失、过大或 Base64 不合法');
  }else{
    need(validKey(model.base) && (id===slot+'.none'?model.kind==='empty' && model.base==='none':model.kind==='parametric' && model.base!=='none'),'无效的参数化装备基础款');
    need((slot==='air' && model.kind!=='empty')===!!masks.length,'呼吸件必须声明兼容面罩');
    if(slot==='upper'||slot==='lower')need(range(model.padding,0,50)&&range(model.roughness,.05,.95),'请检查衣物厚度与粗糙度');
    if('file' in model || 'stock' in model)need(validKey(model.stock)&&typeof model.file==='string'&&/^[A-Za-z0-9_-]+\.glb$/.test(model.file),'原始模型仅可引用项目内 GLB');
  }
  return obj;
}

export function decodeGearMesh(record){
  validateItem(record);
  need(record.model.kind==='glb','需要独立 GLB 挂件包');
  const bytes=Uint8Array.from(atob(record.model.data),c=>c.charCodeAt(0));
  const v=new DataView(bytes.buffer);
  need(bytes.length>=28 && v.getUint32(0,true)===0x46546c67 && v.getUint32(4,true)===2 && v.getUint32(8,true)===bytes.length &&
    v.getUint32(16,true)===0x4e4f534a,'GLB 头或文件长度错误');
  const size=v.getUint32(12,true);
  need(size%4===0 && size+28<=bytes.length && v.getUint32(20+size,true)===bytes.length-28-size,'GLB 分块错误');
  const j=JSON.parse(new TextDecoder().decode(bytes.subarray(20,20+size)));
  need(j.asset?.version==='2.0' && j.buffers?.length===1 && !('uri' in j.buffers[0]) &&
    !j.skins?.length && !j.animations?.length && !j.images?.length && !j.textures?.length && !j.extensionsRequired?.length,
    '请导出无贴图、无骨骼、无动画、无外链的静态 GLB 2.0');
  const len=j.buffers[0].byteLength;
  need(Number.isInteger(len)&&len>0&&len<=bytes.length-size-28,'GLB 缓冲区越界');
  for(const b of j.bufferViews||[]){
    need(b.buffer===0 && Number.isInteger(b.byteOffset??0) && (b.byteOffset??0)>=0 && Number.isInteger(b.byteLength) && b.byteLength>0 &&
      b.byteLength+(b.byteOffset??0)<=len && !b.extensions?.EXT_meshopt_compression,'无效的网格缓冲区');
  }
  for(const mesh of j.meshes||[])for(const p of mesh.primitives){
    need(!p.targets && !p.extensions?.KHR_draco_mesh_compression && (p.mode??4)===4,'仅支持静态三角形');
    for(const index of [p.attributes.POSITION,p.indices].filter(i=>i!=null)){
      const a=j.accessors?.[index], b=j.bufferViews?.[a?.bufferView];
      const stride=index===p.attributes.POSITION ? (a?.componentType===5126?12:0) : ({5121:1,5123:2,5125:4}[a?.componentType]||0);
      need(stride && b && Number.isInteger(a.count) && a.count>0 && Number.isInteger(a.byteOffset??0) && (a.byteOffset??0)>=0 &&
        Number.isInteger(b.byteStride??stride) && (b.byteStride??stride)>=stride &&
        (a.byteOffset??0)+(a.count-1)*(b.byteStride??stride)+stride<=b.byteLength,'顶点或索引数据无效');
    }
  }
  for(const m of j.materials||[]){
    const p=m.pbrMetallicRoughness||{}, c=p.baseColorFactor || [1,1,1,1];
    need(Array.isArray(c)&&c.length===4&&c.every(x=>range(x,0,1))&&range(p.roughnessFactor??1,0,1)&&range(p.metallicFactor??1,0,1),'材质参数无效');
  }
  const mesh=assetOf(bytes.buffer,record.name+'.glb');
  if(record.dimensionsMm)need(record.dimensionsMm.every((v,i)=>Math.abs(mesh.dims[i]-v)<=Math.max(2,v*.1)),
    'GLB 与标注尺寸不符，请检查单位和模型朝向');
  return mesh;
}
