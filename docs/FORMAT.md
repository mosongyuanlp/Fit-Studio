# 项目格式与兼容规则

## 避让叠加预览

拟移动位置只存在于当前工作台画面，不写入 fit5 项目，也不进入 PNG 或 GLB。

## 体型参数建议

建议窗口只改已有的身高、体重、肩宽、三围、锁定标记和颈长，不新增 fit5 字段。输入文字、参考图和模型原文不写入项目。

## 发型与配色建议

建议窗口只改已有的发型、发色、肤色和装备配色字段，不新增 fit5 字段。换发型时删除该人物的 `hair.points`。输入文字、参考图和模型原文不写入项目。

## AGA DIVATOR 全面罩与 Hunter 雨靴

沿用 fit5 v1 和 fitgear v1。`kit.mask=divator` 自带偏置呼吸阀，`kit.air=none`；选 BCD 后软管接到该阀。面裙与镜框分别写入可选的 `kit.divatorBody`、`kit.divatorFrame`，只接受六位十六进制颜色。缺失或无效时从装备记录取默认色，不改写原有 `state.color`。`kit.feet=rain` 使用独立 `bootColor`，缺省回退 `kit.rubber`。

## MCU-2/P 与 Millennium 面罩

沿用 fit5 v1 和 fitgear v1。两款分别使用 `kit.mask=mcu2p` 和 `kit.mask=millennium`，自带滤罐归面部槽，`kit.air=none`。配色写入可选的 `kit.mcu2pBody`、`kit.mcu2pLens`、`kit.mcu2pCan`，另一款将前缀换为 `millennium`。只接受六位十六进制颜色。缺失或无效时从对应的装备记录取默认色。保留原有 `state.color` 与其他装备的颜色。

`kit.showCanister` 为可选布尔值，默认显示。两款共用该人物的开关、`side`、`showStrap`、`glass` 和三轴穿戴比例。滤罐位置和角度走 `offsets.Gas_Canister` 与 `angles.Gas_Canister`，单位分别为侧口局部毫米与度。换侧时复位。后脑片用 `GasRear`，六条带用 `Gas_Top_L/R`、`Gas_Temple_L/R` 和 `Gas_Jaw_L/R`。局部调校随项目和个人套装保存。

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
- `assets` 按资源编号保存原始字节的 Base64。挂件网格记录 `{name,data}`，背景图记录 `{name,mime,data}`，二者不能共用编号。多个挂件引用同一编号时只写一次。实例 `id` 在各自角色内唯一。重新加载会映射存储编号，比较项目应看引用和内容，不依赖内部资源数字永远不变。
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

1. `editor/files.js` 限制文件长度后解析 JSON。`session.prepareLoad` 创建临时资源表和独立解码器。浏览器在临时表内解码背景图后再提交；Node 脚本的 `session.load` 同步校验文件头、尺寸与引用，不执行浏览器像素解码。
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

## alpha.11 的灯光、背景图与景深参数

继续沿用 `fit5` v1，旧存档缺省时自动补默认标准棚光与渐变背景，且保持人物坐标、机位与颈长不变：

- `world.lighting`：包含 `space`（`camera` / `world`）、`shadows`（布尔值）、`ambient`（0–1.5）、主光/补光/轮廓光各自的颜色（六位十六进制）、强度（主/轮廓 0–3，补光 0–2.5）、水平角（±180°）与俯仰角（主光 −20–89°，补/轮廓 −45–89°）。
- `world.backdrop`：包含 `mode`（`gradient` / `solid` / `image`）、`top`、`bottom`（六位十六进制）、`fit`（`cover` / `contain`）、`opacity`（0–1），导入参考图时附加 `asset`（指向 `assets` 中的 `assetN`）与 `label`。`assets[assetN]` 存储 `{name, mime, data}`（PNG/JPG/WebP ≤ 8 MB，宽高 1–8192 px），与挂件共享 96 MB 全场上限并按 `kind` 严格隔离，禁止跨类型引用。
- `camera` 新增可选 `focus`（相对目标面的对焦偏移，±15000 mm）与 `dof`（景深虚化强度，0–100）；为 `0` 时省略键名。没有机位的旧项目默认关闭虚化。数字偏移 `camera.focus` 与顶层表示取景范围的字符串 `focus` 不同。
- `fit-camera` v1 的 `camera` 对象同步增加 `focusOffsetMm`、`focusDistanceMm` 与 `dof`。对焦距离取观察距离 `distanceMm` 加偏移，最小 1 mm。正交模式使用深度通道的等效观察距离；自动裁剪时，特写的等效距离可能大于视野高度 `span`。

## alpha.10 的相机参数与空间参考清单

`fit-camera` v1 是空间参考包（`passes` 模式）内随 ZIP 一并导出的单向 JSON 清单，记录 `image`（宽高、画幅、透明状态）、`camera`（正交或透视、焦距 mm、24 mm 竖向画门、等效距离 mm、角度与目标）、`depth`（`nearMm`、`farMm`、`auto`、近白远黑前景 `[1, 255]` 与背景 `0` 的线性换算公式）及 `segments`（`id`、唯一六位十六进制 `color` 与对应的地面/物件/人物素体/发型/装备槽/挂件语义标签）。不含网格字节，继续编辑请保留 `.fit.json`。

## alpha.8 的发型微调

fit5 版本号仍为 1。`state.hair.points` 为可选对象。每个键对应当前发型的一个控制点，值是三维局部偏移，单位为毫米，精度 0.1。示例为 `{"fringeL":[1,-3,4],"sideR":[-3,4,2]}`。完整键名和分轴限值由 `src/actors/hair-points.js` 的 hairPointSpecs 定义。解析时忽略未知键和无效向量，有限值按各点限幅。零偏移不存储。旧项目缺省为原始曲线。换发型清空偏移，戴头套只隐藏发型。

穿插结果、当前选点与高亮只在编辑器内存在。PNG 与 GLB 导出调整后的几何。继续编辑控制点请保存 fit5 项目。

## alpha.7 的部件分解

`fit5` v1 中人物的 `state.separation` 是可选对象。距离以部件局部坐标的毫米计。传声格栅 `grille`、排气阀罩 `valve` 和调节器前盖 `lid` 范围为 0–60，侧口组件 `port` 为 0–90。载入时忽略未知键、非数字和非正数，超出上限的数值收至上限。仅 Promask 模式保留，调节器前盖只在装有调节器时保留。合拢时省略整个字段。

左右滤罐使用 `Cartridge_L`、`Cartridge_R` 的已有 offsets 和 angles。备用管与仪表管通过 `SpareRouteA`、`SpareRouteB`、`ConsoleRouteA`、`ConsoleRouteB` 的 offsets 调整。旧存档缺省沿用原走向。Socket 挂件跟随侧口，原有偏移量仍沿面罩坐标轴解释。

## alpha.6 的装备配色与目录元数据

继续使用 fit5 v1。`state.kit` 新增可选字段 `gloveColor` 与 `bootColor`（均为六位十六进制颜色），用于将手套、鞋靴配色与头套 `rubber` 解耦。旧存档缺少这两项时，渲染与导出均自动回退读取 `state.kit.rubber`；传入非法颜色值会被忽略并保留回退语义。

`fitgear` v1 增加可选字段 `material`、`description`（1–160 字符文本）以及细分版型 `model.detail`（须与已登记的基础款匹配）。`fit-inventory` v1 清单条目在元数据存在时同步输出 `material` 与 `description`。

手动设置或导入头套色时，先把手套与鞋靴的回退色写入各自色板，再更新 `kit.rubber` 并记下 `kit.hoodOverride=true`。缺少标志的旧防化服头套仍跟随上装。挂件实例可保存 `material` 和 `description`。旧挂件按编号、来源、版本与许可匹配登记表，清单保留实例当前挂点。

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

数组上限 24。id 为 o 加一至六位无前导零正整数，同一项目内唯一。kind 取 case、bench、block、wall、steps（后两项为 alpha.10 新增的背景墙与三级台阶，均以底面中心为支点）。名称 1–60 字符，visible 为布尔值，color 为六位十六进制。位置按 XYZ 用毫米，各轴 ±15000，支点在底面中心。旋转顺序 Rx × Ry × Rz，每轴 ±180°。scale 为统一百分比，10–400。遇到未知类型或非法数值，拒绝整个项目并保留当前文档。

关节旋转仍写入每个角色的 state.joints，以度为单位。坐姿写入常规关节覆盖、位置和旋转，不建立父子关系。当前工具、拖动速度、控制点显隐和物件选择只存在于编辑会话中。整场 GLB 的世界物件根节点 extras 含 world、object 和 kind，actor 根节点不变。

## alpha.5 的物件挂点

fit5 v1 的 `world.objects[]` 可选填 `parent`。缺省时沿用 alpha.4 世界坐标和底面中心。挂在左手的例子见 `examples/Carry.fit.json`。

```json
{
  "id": "o1", "kind": "case", "name": "转运箱", "visible": true,
  "color": "#e7792f", "scale": 72, "position": [0, 0, 0],
  "rotation": [0, 90, 0], "parent": {"actor": "p1", "anchor": "Hand_L"}
}
```

- actor 必须匹配项目中的角色 ID。anchor 仅接受 Hand_L、Hand_R、Belt。挂点非法、角色缺失或 parent 为 null 时拒绝载入。解除关联时移除整个 parent 字段。
- 有父级时，position 表示接触点相对挂点的偏移，rotation 为物件相对挂点的旋转。单位、范围与旋转顺序不变。设备箱的手持接触点为提手中心 [0,438,0]，其余物件用顶面中心。腰前接触点使用背面中心。坐标均基于未缩放模型。偏移和角度以完整精度保存。
- 删除人物前先冻结其全部物件，包括隐藏项。若换算后任一轴超出 ±15000 mm，操作会取消，请先减小偏移或移动人物。角色状态不保存临时握姿，装备清单不包含场景物件。
- 旧编辑器会把局部坐标当作世界坐标。需要交给 alpha.4 时请先放下所有物件并另存副本。alpha.5 为原有箱子增加顶部提手，底面中心及旧档站位不变。
