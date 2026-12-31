# 开发交接 · 从这里继续

**交接基线**　2026-12-31，5.0.0-alpha.15。基于 d0485c8 的本地工作区包含大量未提交和未跟踪的必要源码、示例与测试。先核对 `git status --short --branch`、package.json 版本和上次备份。本地接力单在 private/Alpha15-HANDOFF.md，公开源码不含 private。若定时任务环境只有较早的仓库版本，请先记录工作目录和版本差异，避免把较旧的成品覆盖到当前工作区。

## 本轮交接 · P5 摄影机位与构图建议

1. 打开 `FitStudio_V5.html#director`，在双人交接场景调整面罩特写的构图重心并与当前画面对照。整组保存后应从 3 个机位变为 7 个，当前机位切换到选中的候选，撤销一步恢复原机位和视角。导出分镜不占机位。
2. src/ai/shot-plans.js 负责几何取景与评分，src/editor/director.js 管理预览、微调与分镜。src/render/framing.js 和 WebGL 使用同一相机基向量。src/editor/composition.js 先验证整组机位，再一次性写入当前项目，src/editor/history.js 只对机位采纳额外记录视图。原始 fit5 v1 文件无需迁移。
3. 先执行 `node scripts/build.mjs` 和 `node --test --test-concurrency=1 tests/director.test.mjs tests/composition.test.mjs tests/asset-gc.test.mjs`。收尾执行完整检查及 Chrome / Edge 双浏览器脚本。结果详见本地接力单。后续可研究照明建议或按分区图检查特写遮挡，维持预览隔离和一步撤销。

## 上轮交接 · P5 装备搭配建议

1. 从 `FitStudio_V5.html#outfits` 或「装备库 → 搭配建议」打开。取消夜间救援的面罩，确认采纳受阻。补齐配套，切换头肩并采纳，一步撤销还原。个人套装只取款式，个人挂件连同变换试装。操作见 [使用手册](USER_GUIDE.md)。
2. 规则和匹配在 src/ai/outfits.js，临时资源在 src/project/outfit-review.js，界面在 src/editor/outfit-panel.js。保留预览隔离和最终槽位复核。不要将建议直接写入活跃人物或自动覆盖未勾选的装备。算法见 [技术实现](IMPLEMENTATION.md)。fit5 v1 无变更。
3. 先运行 `node scripts/build.mjs` 和 `node --test --test-concurrency=1 tests/outfits.test.mjs tests/proposals.test.mjs`，再执行全量检查及 Chrome / Edge 双浏览器脚本。接力时复核 private/Alpha14-HANDOFF.md 中的实际结果。下一步可做 P5 离线机位构图建议，预览期间保持拍摄机位与书签不变。

## 上轮交接 · P5 离线参数建议

1. 从 `FitStudio_V5.html#advice` 或「体型 → 预览本地调整建议」打开。只勾颈长，采纳后从 −12 变为 −16 mm，撤销应一步恢复。改动模板中的 after 和 reason 可复测新建议。逐项预览不写项目。
2. 建议契约和本地规则在 src/ai/proposals.js，界面在 src/editor/advisor.js，独立会话在 src/project/session.js，棚光对照由 src/render/prints.js 生成。详见 [建议格式](AI.md)。无上传、密钥或外部模型。
3. 先 `node scripts/build.mjs`，再 `node --test --test-concurrency=1 tests/handoff-12.test.mjs tests/proposals.test.mjs`。交接复核覆盖跨人物、跨项目的异步导入和手套掌部与小腿裤管漏检。交付前还要完整构建并运行两个浏览器脚本。

## 上轮交接 · P1-08 四人预览与触控自检

1. `src/editor/preview.js` 合并同一帧的镜头、站位与网格更新。连续输入走 `app.camera.request()`，需要重建模型时传 `true`。松手或空闲后恢复完整分辨率。出图前 `flush()` 补齐未绘制的姿势，撤销或重开时重建会使旧请求失效。
2. `src/render/webgl.js` 的着色器参数位置和绘制矩阵均归渲染器所有。刚体移动需替换 `layer.transform`；骨骼或网格变化需重新 `upload`。不要把移动预览的像素限制用在 PNG 或空间参考包上。项目格式仍为 `fit5` v1。
3. `scripts/desktop-check.mjs` 用临时配置实测桌面浏览器、下载和重启；`scripts/four-person.mjs` 同时供它及 `Browser_Check.html` 使用。自检页模板在 `web/browser-check.html`，逻辑在 `tests/browser-smoke.js`，不打开个人库。轻量自检和完整版基准的模型复杂度不同。
4. 分别指定 Chrome / Edge 运行 `node scripts/desktop-check.mjs` 与 `node scripts/browser-ci.mjs`。前者报告实际后端，后者固定软件渲染进行像素对照。结果见 [开发进度](PROGRESS.md)。下一步是实体触屏与桌面人工复核；若继续开发新功能，按 [AI 接入设计](AI.md) 先做 P5 本地建议的校验、预览与采纳。

## 上轮交接 · P3 灯光背景与 P4 对焦景深

1. **三点布光与背景图契约**：`src/project/world.js` 新增 `defaultLighting`、`lightingPresets`（`studio` / `rim` / `noon` / `cinema`）、`lightDirection`、`defaultBackdrop`、`readLighting` 与 `readBackdrop`；`cameraOf` 支持可选 `focus`（±15000 mm，0 省略）和 `dof`（0–100，0 省略）。`src/io/mesh-reader.js` 新增 `imageAssetOf`（纯 JS 校验 PNG/JPG/WebP 文件头与宽高，上限 8 MB）。
2. **资产池隔离与回收**：`src/project/actor-codec.js` 的 `findBankEntry` 增加 `kind` 区分（防止背景图被误用作挂件网格），`src/project/document.js` 编码/解码 `world.backdrop.asset`，`src/project/session.js` 新增 `addBackdrop` / `getAsset` 并在 `collectAssets` 中保护背景图引用跨越撤销/重做栈。
3. **WebGL 2 着色器与出图隔离**：`src/render/webgl.js` 新增 `setEnvironment`、`decodeBackdropEntry`、镜头/世界双空间三点布光 uniforms、背景图 `cover`/`contain` 混合，以及基于 `viewZ` 反算与 24 采样 Vogel 圆盘的防前景渗色景深模糊；`src/render/prints.js` 仅对 `shot` / `1_彩图` 应用环境与景深，技术图鉴与 `rawPass` 通道保持中性棚光与逐像素锐利。
4. **构图 UI**：`web/index.html`、`web/studio.css`、`src/editor/composition.js` 新增「灯光背景」页签、对焦按钮和景深滑块。`render/passes.js` 的 `cameraDistances` 为机位读数和 `camera.json` 共用，正交特写请勿用 `span` 直接代替观察距离。
5. **收尾修复**：主光颜色需同时作用于高光和反射。景深使用相邻像素方向一致的采样盘。背景图采用预乘透明度过滤；浏览器导入图片与打开含图项目分别走 `session.prepareBackdrop` / `prepareLoad`，解码成功后才提交。调用方请等待 `app.saves.openProject` 完成再出图。
6. **验收**：`node scripts/check.mjs --verify` 不测真实像素。还要分别指定 Chrome 和 Edge 运行 `node scripts/browser-ci.mjs`，详见 [测试清单](TESTING.md) 和 [本轮实测](PROGRESS.md)。下一步优先 **P1-08 真机触屏、硬件显卡与四人性能验收**，或按需推进 **P5 离线 AI 建议接口**。

## 上轮交接 · P3 建筑物件与 P4 空间参考通道

1. **背景墙与三级台阶**：`objectTypes`（`src/project/objects.js`）与 `models`（`src/geometry/scenery.js`）新增 `wall`（2400×2200×140 mm）和 `steps`（1200×540×960 mm），`standOnStep`（`src/project/seating.js`）实现保留姿势的一键站阶对齐，`#stepLevels` 仅在选中可见且未挂放的台阶时显示。
2. **线性深度 / 分区 ID / 轮廓遮罩 / camera.json**：`src/render/passes.js` 计算 `depthBounds`（正交与透视统一以 `mm` 给出 `nearMm`/`farMm`）、`segmentPalette`（避免 `#000000`/`#ffffff`）及 `cameraManifest`（`fit-camera` v1）。`src/render/webgl.js` 新增 `auxProg` 与 `rawPass`（单采样 FBO + `NEAREST` 采样全屏三角形输出，保证零抗锯齿混色）。
3. **出图面板**：`src/render/prints.js` 与 `src/editor/print-panel.js` 接入 `depth`、`idmap`、`passes` 三种模式；`passes` 一次性打包 4 张同尺寸 PNG 和 `camera.json`。
4. 下一步优先 **P1-08 真机触屏与四人性能验收**，或继续推进 **P3 背景图/多光源**、**P4 基于线性深度图的景深效果**。

## 上轮交接 · P1-09 与 P2-05 后续

1. **P1-09 资源去重与回收**：`findBankEntry` 位于 `src/project/actor-codec.js`，`prune` / `assetStats` 位于 `src/project/session.js`。`history.record(gc = true)` 会同时扫描 `app.doc`、`historyList` 和 `future`；DOM 事件回调传入 Event 对象，因此用 `gc !== false` 判定。`openProject` 中先 `record(false)` 再赋值 `app.doc` 后执行 `prune()`，避免新载入挂件被误删。
2. **P2-05 多处交叉与遮挡**：`src/geometry/intersections.js` 使用 18 mm 体素裁剪双 BVH 和 58 mm 连通域聚类（每对最多保留 4 处），扩展了裤装、工装反光带、手套及 `node.extra` 挂件；浅层贴合标记在 `contact` 字段，前端通过 `#fitIgnoreContact` 过滤。`src/actors/handles.js` 导出 `pointOccluded`，`src/editor/fit-check.js` 绘制后侧虚线圈与同组伴随小圆圈（`data-sibling-region`）。
3. 回归验证先 `node scripts/check.mjs --refresh` 再 `node scripts/check.mjs --verify`，新增 `tests/asset-gc.test.mjs`，扩展 `tests/fit-check.test.mjs` 与 `scripts/browser-ci.mjs`。
4. 下一步优先 **P1-08 真机触屏与四人性能验收**，或根据用户新需求推进 P3/P4 后续（多光源、背景图、线性深度图）。

## 上轮交接 · P2-05

1. 启动页进「发型微调示例」或 `FitStudio_V5.html#hair-edit`。先拖左右鬓发，按住 Shift 慢调，切侧视修改深度。再「恢复穿戴 → 检查穿插 → 定位交叉点」。检查后拖动应立即撤下旧红圈。
2. `src/actors/hair-points.js` 统一点位、上限与权重，`hair.js` 采样前调整曲线，`cache.js` 复用身体网格。`src/editor/hair-edit.js` 处理局部坐标、拖动和数值框。旧整区平移与旋转仍走 offsets 和 angles。
3. `src/geometry/intersections.js` 按节点和材质选取检查面。新增带具、衣物材质时补检查映射，避免遗漏。结果归 `src/editor/fit-check.js`，不写项目。可用 `node scripts/build.mjs` 后运行 `node --test --test-concurrency=1 tests/hair-points.test.mjs tests/fit-check.test.mjs`。
4. 下一位先验证实机鼠标、触屏、缩放和四人切换。可继续优化同一部件对多处交叉的分组，保留纯手动调整流程。详见 [开发进度](PROGRESS.md) 与 [测试](TESTING.md)。

## 从公开仓库接手

```sh
git clone https://github.com/mosongyuanlp/Fit-Studio.git
cd Fit-Studio
git log -3 --oneline
git status --short --branch
node scripts/check.mjs
```

双击根目录的 `Start_Here.html` 打开双人示例。GitHub 版本包含全部 V5 运行素材。只使用编辑器时不需要 Node。开发时认准 `package.json` 所在目录，记录提交号与测试基线。阅读 [进度](PROGRESS.md)、[技术交底](ARCHITECTURE.md) 和 [素材清单](../assets/README.md)。授权详见 [MIT 许可](../LICENSE)。

## 上轮交接 · P2-04

1. 打开「Promask 分解示例」或 `FitStudio_V5.html#promask`，检查「展开」「合拢」、四个滑块和特写。默认隐藏供气管，可在「穿戴尺寸」开启。示例由内置穿搭生成。
2. `equipment/inspection.js` 约束局部间距，`respirator.js` 保留基座和盖件的父子关系，`anchors.js` 兼容旧 Socket 偏移。SCBA 供气管应跟随调节器，BCD 的主副管和仪表管由 `dive.js` 生成。
3. 验证时运行 `node scripts/check.mjs --verify` 和 `node scripts/browser-ci.mjs`。调整模型后参见 [发布清单](RELEASE.md)，重新核对双人 GLB。静态和骨骼导出均需检查。详见 [测试清单](TESTING.md)。

## 上轮装备目录交接

交接验收后的四项修复见 `tests/workwear.test.mjs`。用双人示例切换人物核对单件尺寸，用全面潜水和防化两套穿搭验证头套独立色。检查挂件实例和雨裤反光带时参考 [测试清单](TESTING.md)。

1. P2-03 在 `src/equipment/workwear.js`、`src/equipment/clothes.js` 与 `assets/equipment/` 扩充 9 款参数化装备，索引增至 49 个文件（44 件实物与 5 个空选择）。靴筒挂载在小腿骨骼下并覆盖踝部转轴，避免转脚拉脱。
2. `src/editor/wardrobe.js`、`src/project/actor-codec.js` 与 `src/equipment/registry.js` 将头套、手套、鞋靴拆成独立色板（`rubber`、`gloveColor`、`bootColor`），缺省仍回退 `kit.rubber`。`inventory.js` 输出 `material` 与 `description`。
3. `src/editor/gear-files.js`、`web/index.html` 与 `web/studio.css` 将「单件装备」升级为可按类别筛选和关键词检索的装备目录，并修复导出装备文件时通过 `parameterValue` 读取独立手套/鞋靴配色。
4. `tests/workwear.test.mjs` 覆盖 49 条记录校验、9 款新增装备 GLB 导出与尺寸递增、踝部旋转无皮肤泄漏、独立染色与目录检索交互。`scripts/browser-ci.mjs` 已补充目录筛选、预览缩略图与防化靴/冲锋夹克穿戴出图检查。
5. 用 `node scripts/gear-index.mjs --check`、`node scripts/check.mjs --refresh` 与 `node scripts/check.mjs --verify` 核对 49 条装备、74 个模块、23 份旧档和三份根目录 HTML。改动前备份保留在 `private/backup-20261230-pre-handoff/`（已被 `.gitignore` 忽略，切勿提交）。

## 上轮交接

1. 从启动页打开「双人交接示例」或进入 `FitStudio_V5.html#carry`。救援员左手提箱，目标设为搭档右手。比较原位交接与吸附，抬肘后分别放下和落地。用 `node scripts/carry-example.mjs` 重建该样例。
2. P2-02 在 `src/project/objects.js` 解析世界姿态，`src/editor/objects.js` 管理交接，`src/editor/cast.js` 处理俯视拖动。用当前整场角色图层调用 reparentObject 和 removeActive，确保可见与隐藏物件均能恢复。变换和握姿见 [技术实现](IMPLEMENTATION.md)。
3. 原档继续按世界坐标解释。新版可选 parent 只指向人物，保存局部偏移和角度。修改前先读 [格式约定](FORMAT.md)。单人导出不包含场景物件。整场 GLB 合并时按骨骼开关决定物件层级。
4. 用 `node scripts/check.mjs --refresh` 和 `node scripts/check.mjs --verify` 核对 47 项测试、23 份旧档和三份 HTML。Windows 下用 CHROME_BIN 分别指定 Chrome 与 Edge 运行 `node scripts/browser-ci.mjs`。版本和验证边界见 [进度](PROGRESS.md)。
5. Blender 4.5.18 已通过 `scripts/blender_carry.py` 双人交接验证及原有骨骼和摆姿脚本。交接一次只指定一个挂点。箱子提手接近手掌时显示简化握姿。吸附不带手臂求解，极端比例与多人接触需手动微调。下一步按 [测试清单](TESTING.md) 验收桌面交互和四人性能。

## 上轮摆姿交接

1. 从 `Start_Here.html` 开「双人摆姿示例」，或使用 `FitStudio_V5.html#staging`。人物已坐到长凳，设备箱独立于人物。打开关节点拖动手肘、选择其他人，再撤销一次检查人物没有互相影响。
2. P2-07 的投影与角度映射在 `src/actors/handles.js`，面板在 `src/editor/joints.js`。相机统一持有指针。首次角度变化前单次入栈，控制点只在 DOM。锁轴只改选定分量。
3. P2-01 的存档、摆放和接地在 `src/project/objects.js`。模型在 `src/geometry/scenery.js`，座位对齐见 `src/project/seating.js`。每个 session 独立缓存物件。场景页和整场出图、GLB 共用可见列表。
4. 使用 `node scripts/staging-example.mjs` 重建内置摆姿项目。原始构图、双人和颈长样例保留。Blender 操作见 [测试](TESTING.md)。
5. 虚线关节点按近似骨段估算。坐下后人与长凳不绑定，极端缩放下需微调。硬件、触屏和大场景仍需桌面验收。

## 上轮构图交接

1. 打开 `Start_Here.html` 的构图示例。用四个预置机位验证切换和「PNG 出图」。只拷贝工作台也能通过 `#shots` 启动同一场景。双人、颈长样例保留原文件。
2. P3-01、P3-02 与 P4-01 至 P4-04 已接入。地面在 `doc.world.ground`，机位在 `doc.shots`。机位应用不写历史。图鉴 ZIP 和清单 JSON 共用 inventory。尺寸、机位、地面与导出方法见 [使用手册](USER_GUIDE.md)。
3. P2-06 在 `assets/equipment` 拆出 40 个条目。先读 [装备模型标准](EQUIPMENT_STANDARD.md)。包校验用 `node scripts/gear.mjs check examples/gear/extra.beltPouch.fitgear.json`。新文件登记用 `node scripts/gear-index.mjs`。旧槽键继续保留。可直接安装静态挂件。全新参数拓扑仍需开发生成器。
4. 推荐 Node.js 22 或 24。修改源码后用 `node scripts/check.mjs --refresh` 和 `node scripts/check.mjs --verify`。CI 在 Linux 使用 Chrome 对实际 PNG 及 WebGL 做检查。Windows 真机下载、触屏、可读性与显卡性能还要按 [桌面检查](TESTING.md) 验收。
5. 跨分支交接时用 `tests/compat.test.mjs` 验证旧版地面、机位、挂件编号与双文件导入。只保留一套新写入格式，迁移边界见 [格式约定](FORMAT.md)。
6. 继续做独立世界物件时沿用 app.stageLayers 和 world。增加物件时要同步更新 WebGL、导出、存档和坏档测试。不要把世界物件拼进角色挂件。

## 下一张开发任务卡

**P1-08 后续**　用实体触屏打开自检页，试单指旋转、双指缩放和拖关节，并按 [桌面验收](TESTING.md) 手动核对细调、缩放和下载提示。不要把无头浏览器触控模拟记为手指实测。

**P5 后续**　可扩展离线建议到灯光和遮挡复核。继续使用白名单和文档副本，真实服务接入另行确认。

**P2-05 后续**　多处交叉分组、浅层贴合过滤与遮挡提示已在 alpha.9 交付。完全包裹判定、多人互穿与自动避让待用户按需排期。

## 未完成与验收重点

- 鼠标和触屏需人工复核细调。后侧骨骼的提示不能代替穿模检查。座位对齐只在点击时执行。

- 复核图鉴的大量挂件压力测试、手套和靴子分件。现有卡片的基础体型保留中性底衣。大幅度旋转时脚部基准和最低接触点可能不同。导出的 PNG 不应改变 live 相机。
- [需求原文](REQUIREMENTS.md) 保留立项时的验收条款。请根据 [进度](PROGRESS.md) 选择未完成内容。

## 可复制给其他 AI 的说明

```text
请接手 Fit Studio V5，一个本地运行的 3D 创意参考工作台。我会提供源码 ZIP 或 Git 仓库。
先读 README.md、AGENTS.md、docs/HANDOFF.md、docs/PROGRESS.md 和 docs/FORMAT.md。
在含 package.json 的目录运行 node scripts/check.mjs，先记录未修改基线。
本次任务为【填写任务和验收目标】。涉及装备时先读 docs/EQUIPMENT_STANDARD.md。涉及构图时先复核四个示例机位。涉及摆姿或物件时先复核 Staging 和 Carry 示例。
保留完整离线工作台、V4 与 fit5 旧项目兼容、独立人物骨骼、挂件与相机存档、内置原始模型与单独运行的 HTML。
只修改源文件，补测试与迁移。不得把私人素材、密钥或个人项目写入公开仓库。未经指定不发布。
执行 node scripts/check.mjs --refresh 与 node scripts/check.mjs --verify。无法实际验证的项目单独列明。更新交接、进度、更新记录、格式与手册。
最后说明修改文件、验证命令、通过项、未完成项、运行方法和下一步。不要依赖之前的聊天记录。
```

给外部 AI 时可提供公开仓库地址及提交号，或使用按 [发布清单](RELEASE.md) 生成的纯源码快照。个人网格、历史聊天和带素材成品不属于一般开发的必需输入。

## 每轮收工时填写

```text
日期与基线版本
本次任务及完成范围
修改文件和主要原因
存档与素材兼容性
实际运行的命令、结果和未验证项
剩余问题、复现步骤与下一项验收标准
可恢复的提交或备份文件
```

把记录写进项目。用 `node scripts/manual.mjs` 同步离线手册。若使用 Git，提交后可在工程目录内运行 `git bundle create ../FitStudio-next.bundle --all`。新文件另取名字，保留原始备份。
