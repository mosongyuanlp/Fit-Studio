# Fit Studio 装备模型标准 v1

适用版本为 V5 5.0.0-alpha.3 及以上。给建模师或其他 AI 时，提供本页、`examples/gear` 中的三个样例文件和目标版本号。能读入 GLB 只是第一步。还要检查原点、朝向、挂点、实际尺寸、重开后的姿态和单件出图。

## 1　先选交付方式

| 类型 | 适用对象 | 交付与用法 |
| --- | --- | --- |
| glb | 腰包、头灯、头盔、工具、刚性护目镜 | 推荐外部建模使用。把一个静态 GLB 和元数据打成 `extra.名称.fitgear.json`。直接从「挂件 → 导入标准装备包」安装，可微调并收录到个人库 |
| parametric | 衣服、手套、靴、面罩本体、背负、软管和调节器 | 每款一个 JSON，引用本版本的生成器及可选内置 GLB。复用现有版型可只增加文件并登记。新拓扑、接口或多人联动另写生成逻辑 |
| factory | 内置头灯、腕表、对讲机和手提箱 | 已审阅的本地生成器。编辑器导出时转换成内嵌 GLB，其他用户可直接导入 |
| empty | 卸下面罩等空选择 | 保留原槽位的 none 键，清单不把它计为实物 |

单个静态挂件跟随一个刚性挂点。整套 SCBA、呼吸软管、头带和弯曲服装需要多个位置联动时，分别设计零件、接头及约束。只导入一件合并的 GLB 会随一个挂点整体移动。当前版本的原生八槽是 upper、lower、head、mask、air、pack、hands、feet。extra 为可同时挂多件的附件。

## 2　几何交付

- 右手坐标，Y 向上，人物面向 +Z。站在人物正前方观察时，屏幕右侧为 +X，即人物左侧。后缀 L、R 均按人物自身左右。Blender 导出 glTF 时使用默认 Y Up，避免手动重复换轴。
- GLB 顶点和位移使用米。装备包外层的位移和工具栏使用毫米，旋转为角度，缩放为百分比。一个 112 mm 宽的腰包在 GLB 里宽 0.112 m。用校验器看换算后的包围盒，差 1000 倍应回建模工具修正。
- 把模型原点放在装配接触点。默认 `center=false` 使用模型原点。朝外的饰面沿 +Z，顶部沿 +Y。安装偏移在挂点局部轴上，缩放不会放大偏移。若 `center=true`，以网格包围盒中心为支点。手持装备宜把原点放在握持处。
- 应用建模工具里的比例和镜像，修正反面、零面积面、孤立点及穿插，按可拆零件命名节点。几何应完整覆盖装配视角，透明镜片要与框体分开。使用三角形、FLOAT VEC3 顶点和可选无符号整型索引。单位、实际尺寸和佩戴方向要通过正视、侧视和背视核对。
- 二进制 GLB 2.0，单个内嵌缓冲区，提供默认场景。使用纯色 PBR，baseColorFactor、roughnessFactor 和 metallicFactor 在 0–1 范围内。使用基础色 alpha 表达透明度。编辑器重算法线。禁止外链、纹理、骨骼、动画、形变目标、稀疏访问器、Draco、Meshopt 和必需扩展。需要贴花时用几何分色。
- 单件不超过 24,000,000 字节、520,000 三角面、640,000 顶点、600 个图元块。每人最多 20 件挂件、48 MB 独立资源和 130 万三角面。整场独立挂件不超过 96 MB。建议普通小件控制在 1–3 万面内，预留多人同框的余量。
- 产品名称只描述外形。作者应标注真实来源和授权。只有获得相应公开分发权的素材才能加入公开仓库。用户个人素材保存在私人工作目录。创作用参考模型不能用于防护认证或实际设备装配。

## 3　用腰包跑通一次

已有可导入成品 `examples/gear/extra.beltPouch.fitgear.json`。打开工作台，选择「挂件 → 导入标准装备包」后选择该文件。预期宽 112、高 77、深约 41.5 mm，挂点为 Belt，偏移量为 [62, 0, 8]，绕 Y 旋转 14°。转动躯干后应随腰部移动。保存项目再重开，挂件不应丢失。

要制作新件，复制 `examples/gear/beltPouch.meta.json` 后替换信息。下面是同样字段的模板。`model` 由打包命令加入。

```json
{
  "format": "fitgear",
  "schema": 1,
  "id": "extra.toolPouch",
  "slot": "extra",
  "name": "巡检工具包",
  "order": 50,
  "version": "1.0.0",
  "source": "创作者署名及来源",
  "license": "按实际授权填写",
  "anchor": "Belt",
  "compatibleMasks": [],
  "parameters": ["offset", "rotation", "scale", "stretch", "center"],
  "defaults": {
    "offset": [62, 0, 8],
    "rotation": [0, 14, 0],
    "scale": 100,
    "stretch": [100, 100, 100],
    "center": false
  },
  "thumbnail": "iso"
}
```

在仓库根目录用 Node.js 22 或 24 运行。打包拒绝覆盖已存在的输出文件。下例的前两项输入由建模者提供。

```sh
node scripts/gear.mjs pack toolPouch.meta.json toolPouch.glb extra.toolPouch.fitgear.json
node scripts/gear.mjs check extra.toolPouch.fitgear.json
node scripts/gear.mjs check examples/gear/extra.beltPouch.fitgear.json
```

打包器写入 `model.kind = glb` 和 `model.data`。data 是 GLB 原始字节的标准 Base64 字符串，不带网址、文件路径或 data URI 前缀。接收方只需一个 .fitgear.json。校验器返回非零退出码时先修复再交付。校验器检查格式、声明和几何可读性，穿插、握持位置与实物比例仍需看图。

### 不用命令行，先在离线工作台试装

「挂件 → 导入标准装备包」支持直接选中两个文件。按住 Ctrl 选择 `examples/gear/beltPouch.meta.json` 和 `examples/gear/beltPouch.glb`。这与导入同目录的单文件包具有相同的尺寸、挂点和参数。原生元数据须省略 model，单文件包只选它本身。可在 JSON 顶层加可选的 `dimensionsMm`，依次填写安装缩放前的宽、高、深。工作台和校验器逐轴检查实际包围盒，容差取 2 mm 与声明值的 10% 中较大者。单位和坐标轴仍须人工检查。

也可同时选中 `dot/composition-tools` 试验版的 version 为数字 1 的装备说明与它指定的 GLB。保留原编号、修订号、挂点、偏移和旋转。旧包没有可核验的来源、授权时只作个人试装。新制作和公开分发请按本页 schema 1 格式交付，明确填写来源和授权。导入器只读取你在选择框中选中的文件。

## 4　字段与挂点

| 字段 | 规则 |
| --- | --- |
| format、schema | 固定 fitgear 和数字 1。独立于项目 fit5 和软件版本 |
| id | 槽位加点加局部键。局部键以英文字母开头，后续可用英文、数字、下划线和连字符，最多 48 字符，大小写敏感。命名应包含明确产品或作者信息，避免同名覆盖 |
| version | 装备版本 x.y.z。修正外观可升补丁号。改变原点、缩放或槽位时用新 ID，保留旧条目以兼容旧项目 |
| name、source、license | 均为 1–96 字符文本。授权未知时不要写 MIT |
| material、description | 可选，1–160 字符文本，用于在装备目录和清单 JSON 中说明材质与造型特点 |
| order、thumbnail | 顺序为 0–9999 的整数。iso 表示用模型即时渲染斜向缩略图 |
| anchor | 从以下 22 个键中选一个。参数款记录主挂点，配对穿戴或各接头的位置由生成器处理 |
| parameters、defaults | 参数名唯一且逐项对应。offset 三轴各 ±1200 mm，rotation 三轴各 ±180°，按 Rx × Ry × Rz 组成局部矩阵。scale 取 0.001–100000%，stretch 三轴各 10–400%，center 是布尔值 |
| compatibleMasks | air 配件写兼容面罩的局部键，第一项用于不匹配时自动切换。无面罩可用时填 none。其他槽位使用空数组 |
| model | 静态包为 glb 加 data。程序款为 parametric 加 base，可选 detail 指向已登记的细分版型并声明 roughness。上、下装还需 padding 和 roughness。原始模型的 stock 与 file 在本地素材包中解析 |

| 部位 | 键 |
| --- | --- |
| 头面 | Head、Top、Brow、Eyes、Chin、Socket |
| 躯干 | Back、Chest、Belt、Pelvis |
| 双侧上肢 | Shoulder_L、Shoulder_R、Wrist_L、Wrist_R、Hand_L、Hand_R |
| 双侧下肢 | Thigh_L、Thigh_R、Knee_L、Knee_R、Ankle_L、Ankle_R |

Socket 默认使用 Promask 当前侧口局部轴。佩戴 MCU-2/P 或 MSA Millennium 时，Socket 使用相应滤罐侧的斜置接口，试装挂件时可先隐藏自带滤罐。切换左右侧后要核对方向。其他挂点可从 `src/equipment/anchors.js` 读取实际变换。挂点名称表在 `src/equipment/sockets.js`。脚蹼、手套等对称件应由生成器连接左右肢体。也可以做两个独立挂件分别安装。

## 5　把一款加入所有人的离线装备库

1. 确认源码和模型允许随项目分发。把通过校验的成品放入 `assets/equipment/<id>.fitgear.json`。只要个人使用，直接导入并点击「收录到个人库」即可。
2. 新增参数款时，复制相同槽位下最接近的条目。例如复制 `upper.jacket.fitgear.json`，更换 id、name、order、defaults.suit，保留 `model.base` 为 jacket。可以调整 padding 和 roughness。基础款的渲染器需要已经存在。修改原款时保留键名与旧项目语义。无需更改面板和导出器。
3. 在项目根目录运行以下命令。静态索引由脚本生成，避免手动维护第二份装备名单。检查失败时看首条错误。

```sh
node scripts/gear-index.mjs
node scripts/gear.mjs check assets/equipment/upper.jacket.fitgear.json
node scripts/check.mjs --refresh
node scripts/check.mjs --verify
```

4. 重开根目录 HTML。原生槽位在「装备库 → 自由搭配」出现，新增 extra 按钮在「挂件」出现。两类都能在「装备库 → 单件装备」预览。新增同槽款需要在使用它的机器上重新构建或分发新版 HTML。项目自动嵌入已装的独立挂件网格。
5. 需要新形状时在对应衣物、头带、背负或呼吸模块增加生成器，并补测试。`model.base` 只能复用已实现的造型。`src/equipment/standard.js` 是界面、索引与 CLI 共用的参数校验器。JSON 中的脚本、网址或网格路径不会被执行或下载。

## 6　给其他 AI 的任务模板

```text
为 Fit Studio V5 制作一件【名称】，参考我提供的图片。先读 docs/EQUIPMENT_STANDARD.md，按 fitgear schema 1 交付。
目标尺寸为【宽、高、深 mm】，佩戴在【挂点】，原点位于【接触点】，正面朝【方向】。
如尺寸缺失，标明估算依据和假设。先判断一个刚性挂点是否足够。如有软管、头带或跨关节部分，列出端点与需联动的部分，另给参数化实现。
静态件提供可编辑源文件、GLB 2.0、meta.json、自包含 .fitgear.json、正侧背及穿戴预览。米制 GLB，Y 向上，人物面向 +Z。
填写真实来源和授权。运行 node scripts/gear.mjs check，报告包围盒、面数、导入结果、保存重开、移除和撤销、单件图和多人清单。
未运行的检查逐项注明。不要覆盖原装备或上传我的私人素材。
```

## 7　交付检验

- 正侧背三视图都不含人物、地面或其他装备。左右方向与安装设计一致。
- 分别在两种身材上试戴，调整转头、弯腰和抬手，观察悬空、穿模、遮挡与口鼻接口。对照侧视检查面镜、头带和软管。
- 做一次装上、修改挂点、旋转、隐藏、显示、撤销、另存、重开。比较模型尺寸和朝向。复制角色后调整一人的装备，不应带动另一人。
- 多人相同装备 ID 在清单中只列一次。检查 uses 中仍能找到每位使用者的独立参数。确认独立 GLB 能在外部 DCC 打开。
