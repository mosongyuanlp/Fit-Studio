# 项目格式与兼容规则

## 用示例读格式

`examples/Two_Characters.fit.json` 是可直接加载的完整样本。下面只展示顶层结构，省略了人物的必需字段。要生成新项目请用 `newProject`，不要把片段当模板直接导入。

```json
{
  "format": "fit5",
  "version": 1,
  "units": "mm",
  "title": "装备对照",
  "active": "p1",
  "actors": [
    {
      "id": "p1", "name": "角色 1",
      "position": [-314, 0, 0], "rotation": [0, 21, 0],
      "state": {"shape": {"neckDelta": -12}}
    }
  ],
  "assets": {},
  "camera": {"yaw": 0.04, "pitch": 0.03, "roll": 0, "span": 1995, "target": [0, 900, 0]},
  "group": true,
  "scope": "both"
}
```

## 字段契约

- `format` 为 `fit5`，文件结构 `version` 为 1。它和软件版本 5.0.0-alpha.1 分开迭代。未知版本或非毫米制拒绝加载。
- `actors` 当前为 1 至 4 项。`id` 使用 p 加 1 至 7 位正整数，无前导零，项目内唯一。`active` 必须引用其中一项。姓名和标题限制 60 个字符。
- `position` 是脚部基准的世界位置，三轴各 ±6000 mm。`rotation` 是角色整体欧拉角，每轴 ±180°。关节局部旋转放 `state.joints`。`state.offsets` 和 `angles` 对应装备或发片的局部调整。
- `state.shape.neckDelta` 必须是有限数，加载时按范围裁剪。`state.kit` 记录各槽和颜色，`state.locks` 管理身高体重与三围联动，`state.hair` 管发型，`state.lower` 管面罩下部，`state.extras` 放挂件实例。字段默认值从 `core/defaults.js`、`actors/measurements.js` 追踪。
- `assets` 是资源编号到 `{name,data}` 的字典。data 保存原始网格的 Base64。多个挂件引用同一编号时只写一次。实例 `id` 在各自角色内唯一。重新加载会映射存储编号，比较项目应看引用和内容，不依赖内部资源数字永远不变。
- `camera` 可为空。视角用弧度，target 与 span 用毫米。`group` 决定重新打开时是否进入多人页。`scope` 为 `both`、`body` 或 `gear`，控制单人预览导出。多人 GLB 包含全部角色和装备。

## 如何在外部脚本改一个人物

在工程根目录新建 `change-neck.mjs`，运行 `node change-neck.mjs`。脚本生成副本，原存档不动。写出前再次通过加载器。

```js
import fs from 'node:fs';
import { createSession } from './src/project/session.js';
import { neckDelta } from './src/actors/neck.js';

const session = createSession();
const input = JSON.parse(fs.readFileSync('examples/Two_Characters.fit.json', 'utf8'));
const view = session.load(input);
view.doc.actors[0].state.shape.neckDelta = neckDelta(-18);
const data = session.save(view.doc, view);
createSession().load(data);
fs.writeFileSync('my-scene.fit.json', JSON.stringify(data, null, 2), {flag:'wx'});
```

## 载入顺序与版本迁移

1. `editor/files.js` 限制文件长度后解析 JSON。`session.load` 创建临时网格表和独立解码器。
2. `document.decodeDocument` 校验版本、角色、坐标和相机。用 `actor-codec.restoreProject` 恢复每个人物。旧 `fit4`、`pmfit3`、`pmfit1` 走兼容入口，升级成单人。没有颈长字段的旧存档用 0。V4 的 23 个预置文件已验证，早期 pmfit 分支未做完整样本遍历。
3. 所有角色和挂件通过后才合并进会话。错误文件不会替换正在编辑的文档。`save` 总是写当前格式，不能保证旧程序能反向读它。
4. 个人库是 `wardrobe4`，浏览器 IndexedDB 名称 `fitStudioWardrobe4`。它独立于项目。可选构建包 `local.json` 的 `stock.sas` 与 `stock.sakura` 是 Base64，`covers` 是可选封面表，不能当作项目载入。

## 容量与格式边界

| 项目 | 限制 |
| --- | --- |
| 单件网格 | 24 MB，最多 52 万三角面、64 万顶点、600 个分块 |
| 每人 | 20 件，去重后 48 MB，所有实例总计 130 万三角面 |
| 全场 | 资源字节按编号去重后 96 MB，项目文件 135 MB |
| 导入 | 内嵌数据的未压缩静态 GLB 2.0 或 OBJ，优先三角化和基础色 |
| 不保留 | 贴图、动画、导入骨骼、外部依赖和压缩扩展，复杂模型请先烘焙简化 |

## 下个版本如何升级

先保留当前格式的最小样本，在 `decodeDocument` 前增加显式迁移函数，按版本逐步升级。缺失字段使用旧语义，已有字段不能因为新建默认值改变而漂移。破坏性结构变化提升文件版本并拒绝未来版本。每次写入都测一次载入、另存、再载入。保留原工程，避免批量覆盖。

## alpha.3 的向后兼容扩展

沿用 fit5 v1。旧档缺少 world 或 shots 时分别补默认地面和空数组。人物 position、rotation 和原始颈长不参与迁移。反向用早期编辑器另存会丢失新字段。可执行样本为 `examples/Camera_Study.fit.json`，生成命令为 `node scripts/shot-example.mjs`。

- `world.ground` 是独立世界对象。宽深、中心 x/y/z、step 使用 mm，yaw 为度。visible、grid、includeGLB 分别控制显示、辅助线和整场 GLB。color、major、minor 为六位十六进制颜色，rough、metal 取 0 到 1。范围以 `src/project/world.js` 的 groundLimits 为准。地面不进入角色数组。
- `shots` 最多 12 个。每项保存 id、name、group、focus、scope、camera。id 形如 c1，项目内唯一，name 最多 60 字符。单人机位不保存人物 ID。当前视角另存顶层 camera。通过值匹配机位，删除后可继续编辑该视角。
- `camera` 的 yaw、pitch、roll 用弧度，span 和 target 用毫米。aspect 可取 auto、1:1、4:5、3:2、2:3、16:9、9:16、4:3、3:4、21:9。focal 为毫米，0 或缺省按原有投影。oblique 三元组保留原平移与透视系数。顶层 focus 可取 head、pack、all、full、scene。
- `state.extras[]` 可附 gearId、gearVersion、source、license。网格仍放项目 assets 中。外部装备文件使用独立的 fitgear v1。字段、许可、打包命令和验收约束见 [装备模型标准](EQUIPMENT_STANDARD.md)。
- `fit-inventory` v1 是单向导出的清单。items 按装备 ID 去重。uses 逐人列出角色、槽位或实例编号、穿戴参数。图鉴另含 sizeMm。此清单不包含网格或完整项目，继续编辑要保留 .fit.json。

## 读取构图试验分支的存档

从 `dot/composition-tools` 版迁移时，若原生字段缺失，读取顶层 ground 和 cameras。分别把 rotation、spacing、roughness、metalness 映射为 yaw、step、rough、metal。旧机位只有相机参数，载入后沿用项目的 group 和 scope。校验和另存统一走 world.ground 和 shots，保留一份原始存档供旧工具继续使用。

双文件挂件恢复 gearId 和正整数 gearRevision，清单给此类 ID 加 draft. 前缀以免与原生槽位冲突。旧格式未声明的授权保留为未知。读取入口在 `src/project/world.js`、`src/project/actor-codec.js` 和 `src/equipment/import.js`。

## alpha.4 的世界物件

继续使用 fit5 v1。缺少 world.objects 的项目会得到空列表，旧人物位置、机位、地面与姿势保持不变。旧工具再次保存会丢失物件，请另存副本。完整示例见 `examples/Staging.fit.json`。

```json
{
  "id": "o1",
  "kind": "bench",
  "name": "整备长凳",
  "visible": true,
  "color": "#417e7d",
  "position": [-455, 0, -65],
  "rotation": [0, 21, 0],
  "scale": 100
}
```

数组上限 24。id 为 o 加一至六位无前导零正整数，同一项目内唯一。kind 取 case、bench、block。名称 1–60 字符，visible 为布尔值，color 为六位十六进制。位置按 XYZ 用毫米，各轴 ±15000，支点在底面中心。旋转顺序 Rx × Ry × Rz，每轴 ±180°。scale 为统一百分比，10–400。遇到未知类型或非法数值，拒绝整个项目并保留当前文档。

关节旋转仍写入每个角色的 state.joints，以度为单位。坐姿写入常规关节覆盖、位置和旋转，不建立父子关系。当前工具、拖动速度、控制点显隐和物件选择只存在于编辑会话中。整场 GLB 的世界物件根节点 extras 含 world、object 和 kind，actor 根节点不变。
