# 技术交底 · 模块与责任边界

## 项目为什么这样组织

用户需要在没有服务端和 AI 额度时照常调整模型、保存和导出。编辑器使用 WebGL 2 和浏览器原生接口。工程内部分模块，发给使用者的是单文件 HTML。项目数据可以用文本编辑器和 Node 脚本处理。将来接 AI 时，它只能提出受校验的修改建议，编辑器保持可独立运行。

## MCU-2/P 与 MSA Millennium

两款防毒面具各有独立的面部装备记录。搭配、预览、出图和导出共用同一生成器。为让试戴时的单件预览包含配套滤罐，整套结构都归面部槽，滤罐随面罩装卸，避免另一个呼吸件重复出现。面体、镜片和罐体的覆盖色按角色与型号隔离。曲面、接头与导出见 [技术实现方式](IMPLEMENTATION.md)。

## 代码地图

| 目录 | 拥有的数据或行为 | 边界 |
| --- | --- | --- |
| `src/main.js` | 启动、当前选择、把面板连接到会话 | 只做组装 |
| `src/core` | 数学、默认参数、每角色引擎工厂 | 保持数学函数无 DOM 依赖 |
| `src/project` | 文档、角色、载入、存档、资源额度、实例缓存 | 永久数据只走文档格式 |
| `src/actors` | 人体、脸、发型、骨骼姿势、测量与网格缓存 | 输入角色状态，输出局部几何 |
| `src/geometry` | 图元、法线、局部层级与模型装配 | 无选项卡和文件选择逻辑 |
| `src/equipment` | 服装、呼吸器、面罩、潜水、挂点和样品 | 通过引擎上下文访问几何 |
| `src/extensions` | 挂件注册表和内嵌资源读取 | 用户数据不执行脚本 |
| `src/editor` | 按钮、相机交互、历史、装备库、文件下载 | 通过当前角色与会话改状态 |
| `src/render` | WebGL 程序、显存、阴影、视图矩阵 | 接收图层与可见性判断 |
| `src/io` | 挂件读取、绑定、静态和骨骼导出 | 生成字节，不处理浏览器下载 |
| `web` | HTML 结构和样式 | ID 与事件绑定成对维护 |
| `scripts` | 打包、示例、手册、无界面导出、检查 | 依赖 Node 内置模块，Blender 脚本单独运行 |

## 启动时读什么

1. `main.startEditor` 创建 `session`、`app.doc` 和视图状态。`app.state` 是当前角色状态入口。改变选择后应重新取得它。避免事件回调一直持有前一个人的状态。
2. `project/session.createSession` 保存按角色 ID 区分的引擎槽和资源表。`core/engine.createEngine` 按依赖顺序创建网格图元、人体、装备、挂点、文件和绑定模块。
3. `editor/panels.installPanels` 登记 UI。`editor/cast.createCast` 管理多人。`camera.rebuild` 触发 `app.update`，再由 `session.layers` 计算待显示角色。
4. `geometry/assemble.build` 先更新材质，再生成身体、头部和背架基准、装备和挂件，最后补齐法线。`render/webgl.upload` 为各图层创建 GPU 缓冲。`draw` 完成阴影、主画面和屏幕合成。

## 状态谁来管

**可持久化**　`doc.actors[]` 中每项持有身份、名字、位置、角度和 `state`。`state` 里存材质、体型、发型、关节角、装备选项、部件偏移和挂件实例。`session.save` 额外采集当前相机、范围、场景模式和资源字节。只存 JSON 数据，不把引擎节点、Map 或 DOM 写入项目。

**临时状态**　当前选项卡、编辑手柄、鼠标拖动、缓存与渲染缓冲可重建。撤销记录文档快照，上限 50 条，不回滚摄像机、个人库或已经下载的文件。为允许撤销，资源表会保留旧记录，长时间反复导入可能占内存。保存后重新打开页面可释放。

**共享资源**　一个会话下 `store.bank` 保存挂件网格与背景图，按类型、名称和字节去重。每个角色各自保存挂件位置、缩放和着色。`session.prune(doc, snapshots)` 联合保留当前文档、撤销栈与重做栈引用的资产，分支清空、历史淘汰或切换项目时释放无引用资源。`ctx.previousBody`、`ctx.nodes`、`ctx.roots`、`ctx.settings` 属于单一角色。不要把这些变量提升为全局单例。

**异步图片**　`session.prepareBackdrop` 和 `session.prepareLoad` 返回候选背景 `backdrop` 与 `commit()`。浏览器在候选数据上解码，确认请求仍对应当前文档后才提交。若项目解码期间会话另分配了资源编号，提交会拒绝覆盖。调用 `app.saves.openProject` 打开可能含图的文件时应等待其结果。Node 的 `session.load` 仍是同步接口。

## 新功能优先放在哪里

- 只改变 UI 排列，改 `web` 和 `editor`。几何和存档不动。
- 增加角色属性，从默认值、校验、持久化、缓存、网格、UI、回归测试逐层接入。旧格式缺字段要明确迁移值。
- 增加独立场景道具，设计根级集合与世界空间变换，复用网格读取器。不要把桌子挂在第一个人的骨盆上。
- 增加外部服务，先定义数据接口，使用离线假数据测试。服务端密钥、供应商 SDK 不进入模型模块。
- 引擎上下文和 `app` 仍是较宽的共享接口。新功能尽量只传入需要的参数。渲染器目前还通过 `editor/dom` 拿画布，完全无界面渲染属于后续任务。

## 一次改动如何闭环

以改颈长为例，用户拖动开始时 `history.record` 保存原状态，滑动写 `state.shape.neckDelta`。`requestBuild` 合并刷新，人体缓存因 `shape` 变化失效。头部和面罩重新放置。用户另存后，经 `session.load` 恢复同一组数值。若画面正常、重开复原，先看 `actor-codec`。若重开正确但拖动不变，先看 `cache` 和刷新路径。

## 构图、世界物件与装备文件

出图检查与实际输出共用 `render/prints.js` 的取景方案，避免标题留白、分页或穿戴者不同导致检查和成品错位。`editor/print-panel.js` 管理检查任务，`editor/gear-check.js` 分帧检查孤立装备，`ai/occlusion.js` 负责解读像素和投影。离屏检查只保存当前任务需要的临时图层，逐件释放渲染缓冲，结果不进入项目或撤销记录。

`app.layers` 保持为角色图层，站位面板和角色引擎按此工作。`app.stageLayers` 供实时视窗使用，可额外包含 `kind=ground` 和 `kind=object` 图层。地面使用独立的世界变换，单人编辑时再乘角色放置矩阵的逆变换。避让预览的半透明图层只在实时上传时加入，不进入 `stageLayers`。

`editor/composition.js` 只管理面板、取景、灯光背景与书签。`editor/print-panel.js` 管理用户选项、命名与文件下载。`render/passes.js` 负责深度边界、语义分区色表与 `fit-camera` v1 清单生成；`render/webgl.js` 通过 `setEnvironment` 管理每渲染器独立的三点布光与背景图纹理（背景图字节同样归会话 `store.bank` 管理并参与 `session.prune` 回收），通过 `auxProg` 与 `rawPass` 输出单采样像素对齐的深度、ID 与轮廓通道，并在 `screen` 合成阶段按需执行深度感知景深模糊。`render/prints.js` 使用专门的离屏画布，复用同一个渲染器，不调用实时视窗的 setCamera；技术图鉴与缩略图在输出前重置环境为中性棚光，保证标准对比度。

装备来源为 `assets/equipment`，索引为 `equipment/records.js`，校验器为 `equipment/standard.js`。registry 派生槽位、名称、兼容表和基础生成器映射。`equipment/workwear.js` 维护工装、手套与鞋靴的细分版型（`model.detail`），靴筒随小腿骨骼刚性运动并在踝部覆叠鞋面，避免转脚拉脱。`editor/gear-files.js` 提供按类别和关键词检索的目录面板，并通过 `parameterValue` 读写独立配色。inventory 只负责在用清单和网格归属。preview 生成独立缩略图与静态 GLB。新装备包只能引用有限的参数和几何数据，离线版不会执行外来生成器。

## 关节与物件的边界

人物由 session.layers 产生，只有人物拥有骨骼与挂点。进入场景页后 app.stageLayers 增加 session.objects 产生的可见物件和可选地面。世界物件按 ID 在当前会话复用几何，离开可见集合后释放缓存。单人导出和装备清单只读取人物。PNG 取整场时读取当前图层，取单人时按 actor.id 过滤，地面另有开关。

场景物件的身份始终保存在 world.objects。把引用写在物件上，复制角色就不会额外复制一只箱子。父级只允许指向角色的三个固定挂点，复用 equipment/anchors 的 mount。先构建角色，再给 objectPose 传同一帧的角色图层。编辑器在只移动人物时直接更新跟随物件的 transform，俯视图和取景都读解析后的图层。移除角色前先换算其所有物件，包括未上传的隐藏物件。

简化握姿由 caseHands 在场景中按人物和提手偏移计算，计入人体网格缓存键。隐藏只影响物件可见性，保持握姿。离开场景页恢复人物自身设置，手持调节器的 grip 字段独立。整场静态 GLB 将所有物件置于世界根级，骨骼版将跟随中的物件作为手或上身骨骼的刚性子节点。两种导出都只写一份物件网格。

关节手柄与可见网格共用骨骼世界矩阵和镜头参数。控制点属于 DOM，画面、模型和存档中不存入 UI 元素。显卡资源属于具体渲染器，交互画布和离屏导出不能互用 WebGL 句柄。复用以已完成法线计算的不可变网格为单位。若未来加入逐顶点编辑，请在几何变化时更换网格对象或添加版本检查。

## 交互预览与自检

`editor/preview.js` 管理每个相机自己的待绘制帧。参数立即生效，连续事件合并绘制。`render/webgl.js` 在每个渲染器内保存着色器参数位置和节点绘制矩阵。刚体移动须替换图层的 `transform`，不能只改其中的数字；节点变化须重新 `upload`。合成和导出共用视角参数，只有实时交互走 `drawMoving()`。

`Browser_Check.html` 来自轻量版、`web/browser-check.html`、`tests/browser-smoke.js` 和 `scripts/four-person.mjs`。自检通过 `startEditor({useShelf:false})` 禁用个人库读写。`scripts/desktop-check.mjs` 另用临时浏览器配置测试完整版的持久化和下载，不接管日常浏览器。
