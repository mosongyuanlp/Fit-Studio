# V5 模型与素材

本目录、`examples` 内置示例和仓库中的程序化建模代码均随项目按 [MIT 许可](../LICENSE) 提供。版权声明与许可全文随附。产品名称用于标示造型参考，商标权归各自权利人。本仓库不包含产品宣传照片、个人参考照或实际穿戴安全认证。

## 原始文件

| 资源 | 用途 |
| --- | --- |
| [models/SAS.glb](models/SAS.glb) | 水肺主二级头、备用二级头、压力表、一级头和 BCD 低压管，含独立连接点 |
| [models/Sakura.glb](models/Sakura.glb) | 单窗潜水面镜的镜框、镜片、裙边、扣具及头带 |
| [covers](covers) | 八套快速穿搭的 WebP 预览图，文件名对应 `looks` 的键 |
| [previews](previews) | V5 双人穿戴、三人颈长对照的 Blender 渲染图，以及构图示例的四个机位预览 |
| [双人摆姿](../examples/Staging.fit.json) | 座位、设备箱和三个机位。另附 [整备区预览](previews/staging.png) |
| [双人交接](../examples/Carry.fit.json) | 一只转运箱、两名角色和全景、提手、半身机位。另附 [交接预览](previews/carry.png) |
| [发型拖点预览](previews/hair.png) | 从工作台的发型微调示例直接截取，显示控制点和微调工具 |
| [本地调整建议](previews/advice.png) | 工作台实际显示的肩颈与发际对照预览 |
| [装备搭配建议](previews/outfit.png) | 工作台夜间救援造型与当前人物的对照预览 |
| [摄影机位与构图建议](previews/director.png) | 双人交接示例的四个候选机位，截自离线工作台 |
| [智能布光建议](previews/lighting.png) | 空气呼吸器特写的原光与镜片控光对照，截自离线工作台 |
| [Promask 分解预览](previews/promask.png) | 工作台从内置分解示例生成的面罩预览，隐藏供气管 |
| [防毒面具与调色](previews/gas-masks.png) | 工作台渲染的 MCU-2/P、MSA Millennium 默认外观与自选配色试戴 |
| [AGA DIVATOR 单件预览](previews/divator.png) | 工作台直接渲染的安全黄面裙、黑色镜框与偏置阀体 |
| [世界物件几何](../src/geometry/scenery.js) | 设备箱、长凳和台座的模型与材质生成代码 |
| [双人项目](../examples/Two_Characters.fit.json) | 可调姿势和穿戴的两名角色，可导出带两套独立骨骼的 GLB |
| [颈长对照](../examples/Neck_Study.fit.json) | 比较不同颈长的三名角色 |
| [旧格式示例](../examples/v4) | 23 份预设，用于造型参考和验证 V4 迁移 |

两份模型及八张封面从 Fit Studio V5 原有内嵌素材中逐字节提取。可在 Blender 等软件中分别打开 GLB。编辑器会重新生成随姿势改变的软管和头带，因而穿戴状态和原始零件布局不同。

## 可调模型在哪里

MCU-2/P 参考 Kruschiki 的多角度实物照，MSA Millennium 参考 Curtis 和 KommandoStore 的产品照。[面罩生成器](../src/equipment/gas-mask.js) 按工作台头型与照片比例建模，默认配色分别见 [MCU-2/P](equipment/mask.mcu2p.fitgear.json) 和 [MSA Millennium](equipment/mask.millennium.fitgear.json)。仅供创作参考，原照片未打包。

AGA Interspiro DIVATOR 以 Interspiro 的黄色、灰色和黑色产品照片（FFM_1、FFM_2、FFM_3）及 Divator Full face mask、Divator breathing valve 零件图为外观参考。依据照片比例和工作台头型估算尺寸，使用 [本地生成器](../src/equipment/divator.js) 和 [参数记录](equipment/mask.divator.fitgear.json) 建模。仅供创作参考，厂家照片、图纸和 CAD 均未打包。原始图片可在 Interspiro 官网的 Divator FFM & RS4 产品资料中查阅。

- 男女体型、脸型、头发、关节与姿态由 [src/actors](../src/actors) 生成。
- Promask、头带、滤毒罐和 SCBA 分别见 [respirator.js](../src/equipment/respirator.js) 和 [scba.js](../src/equipment/scba.js)。
- 服装、潜水装备与挂件分别见 [clothes.js](../src/equipment/clothes.js)、[dive.js](../src/equipment/dive.js) 与 [props.js](../src/extensions/props.js)。

在工作台按「载入项目」打开 JSON，可修改参数。外部软件用「导出 GLB」或「整场 GLB」。在仓库根目录执行 `node scripts/export.mjs examples/Two_Characters.fit.json my-scene.glb` 也可使用完整模型离线导出。没有外部服务或专有资产包依赖。

## 构图版装备文件

长筒雨靴 `feet.rain` 按 Hunter Women's Original Tall（WFT1000RMA）黑色与 Military Red 款的商品图估算轮廓。外侧、内侧、前后斜视和底纹参考见 `https://hunterboots.com/collections/womens-footwear/products/womens-original-tall-rain-boots-in-red-wft1000rma-hre28`。模型和前标均由本地几何生成，未打包官网照片或贴图。产品名和商标归各自权利人所有。

`assets/equipment/` 有 47 个实物条目和 5 个空选择（共 52 个文件），均附材质与说明元数据。参数服装、面罩与呼吸装置复用生成模块（工装、手套与鞋靴版型见 [workwear.js](../src/equipment/workwear.js)，雨靴见 [hunter.js](../src/equipment/hunter.js)，全面罩见 [divator.js](../src/equipment/divator.js)，防毒面具见 [gas-mask.js](../src/equipment/gas-mask.js)）。四件内置硬质挂件各有一个独立的 `src/extensions/items` 生成器。Sakura 和 SAS 的源 GLB 沿用原文件。增加、替换和验证方法见 [装备模型标准](../docs/EQUIPMENT_STANDARD.md)。`examples/gear` 含可导入的腰包、原始网格和外层参数。新示例 `examples/Camera_Study.fit.json` 可从启动页直接打开。
