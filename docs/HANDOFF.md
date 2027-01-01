# 开发交接 · 从这里继续

## 装备库接续 · 面罩与雨靴

雨靴沿用 `feet.rain`，生成器在 `src/equipment/hunter.js`。从 `FitStudio_V5.html#hunter` 切到经典红，再用「鞋靴」色板自选颜色。检查侧扣、鞋头、鞋底和前标，切「迈步」「半蹲」复核踝部。后续调整鞋楦时同步核对补强片与鞋面的贴合，运行 `node --test tests/hunter.test.mjs` 复核旧配色、分件和骨骼权重。

复核 DIVATOR 时打开 `FitStudio_V5.html#divator`，检查镜框单独换色、头带背面和呼吸阀特写。移动阀体后转头，软管应保持连接。单件 GLB 应有阀体和五条头带，排除人物和 BCD。改接头时同步检查 `src/equipment/dive.js` 和 `tests/divator.test.mjs`。如有实物侧视尺寸，可优先校对视窗前伸距离和下颌密封边。

从 `Start_Here.html` 进入 MCU-2/P、MSA Millennium、AGA DIVATOR 试戴和 Hunter 雨靴试穿。防毒面具在 `src/equipment/gas-mask.js`，全面罩在 `src/equipment/divator.js`，雨靴在 `src/equipment/hunter.js`。切换人物、换款再切回，核对配色、滤罐侧和雨靴色板。参考 [格式约定](FORMAT.md)、[技术实现方式](IMPLEMENTATION.md) 和 [测试与排错](TESTING.md)。后续重点复核长发、头套和大幅转头时的头带、滤罐与肩部关系。实物照片仅作观察参考，未随工程分发。

**交接基线**　2027-01-01，5.0.0-alpha.29。当前工作区含 Alpha 16–29 未提交改动，以及 Alpha 28 之后的雨靴和面罩复核。Git 基线 686ba52。先核对 `git status --short --branch`、package.json 版本和上次备份，保留本地新增及未跟踪文件。本地接力单在 private/Alpha29-HANDOFF.md，公开源码不含 private。若定时任务环境只有较早的仓库版本，请先记录工作目录和版本差异。

## 本轮交接 · P2 避让叠加预览

1. 打开 `FitStudio_V5.html#clearance`。检查后应看到原位箱子和半透明拟移动轮廓。切换台座或设备箱，轮廓跟着换。关掉「叠加预览拟移动位置」后轮廓消失，坐标不变。
2. 预览图层由 `src/editor/scene-fit.js` 的 `ghostLayer` 生成，只在实时上传时加入，不进入 `stageLayers`。`src/render/webgl.js` 用较低透明度绘制，并跳过该层投影。出图仍读 `stageLayers`。
3. 点「采纳移动」后复查，轮廓应消失。按 [测试与排错](TESTING.md) 验证预览、采纳、撤销和重开。

## 上轮交接 · P5 体型参数建议

1. 打开 `FitStudio_V5.html#figure-ai`。取消肩宽、只采纳身高，检查联动、撤销和保存重开。再试减重收腰，确认写出的腰围会被固定。
2. 规则在 `src/ai/figure-advisor.js`，本机模型在 `src/ai/figure-model.js`，界面在 `src/editor/figure-advisor.js`。写入走 `editFigure`。按 [测试与排错](TESTING.md) 验证短语、锁定和撤销。
3. 单张图不能准确测量身高和三围。真实本机模型推理仍待补测。不要把接口探测或模拟返回记成真实推理。

## 上轮交接 · P5 发型与配色建议

1. 打开 `FitStudio_V5.html#look-ai`。取消发色、只采纳发型，检查撤销和保存重开。再试雨靴换色，确认未穿戴的手套不能改色。
2. 规则在 `src/ai/look-advisor.js`，本机模型在 `src/ai/look-model.js`，界面在 `src/editor/look-advisor.js`。可用操作随当前穿戴变化。按 [测试与排错](TESTING.md) 验证短语、校验、预览和撤销。
3. 真实本机模型推理仍待在已安装模型的设备上补测。不要把接口探测或模拟返回记成真实推理。

## 上轮交接 · P5 AI 文字摆姿

1. 打开 `FitStudio_V5.html#pose-ai`。取消头颈、试不同幅度与视角，部分采纳后检查撤销和保存重开。换成双人交接项目，查看另一人的姿势及箱子归属。
2. 动作和白名单在 `src/ai/pose-advisor.js`，本机 Prompt API 及手动提示词在 `src/ai/pose-model.js`，界面在 `src/editor/pose-advisor.js`。肩颈毫米建议和关节角建议共用过期保护与取消机制。按 [测试与排错](TESTING.md) 同时验证两类建议。
3. 后续优先在已安装模型的设备上实测中文、英文和经授权的单图，记录左右辨认、遮挡与不可用提示。不要把接口探测或模拟返回记成真实模型推理。联网供应商保持未接入。

## 上轮交接 · 同处多部位、完全包裹与独立物件避让

1. 打开 `FitStudio_V5.html#wrist`。左手和左前臂同时碰到设备箱。切换「同一处」应改变交点，选任一部位仍只有一处。打开 `#carry` 验证原始交接练习不受影响。
2. 打开 `#clearance`。台座包裹设备箱，默认建议移动设备箱。切换目标检查建议不会写入历史，点「采纳移动」后只应改变箱子的 Z 坐标，复查无互穿。验证撤销、重做、保存和重开。再试 `#staging`，移动长凳不会带走坐姿人物。
3. `src/geometry/intersections.js` 保留原始代表点并增加 `matches`。`src/geometry/clearance.js` 校验封闭外壳、计算水平移动建议。单人穿插检查仍走原路径。详情见 [技术实现](IMPLEMENTATION.md)。按 [测试与排错](TESTING.md) 复测，执行完整构建和两个浏览器脚本。

## 上轮交接 · 场景互穿中文部位与筛选

1. 打开 `FitStudio_V5.html#staging`，检查后应看到两处。分别选左右大腿并定位，选长凳时保留当前一侧，另一侧显示小圈。打开 `#carry`，吸附交接后重新检查，持有者与箱子归入「手持道具」，另一人的手与箱子归入「人物与物件」。撤销后重新检查只剩原持有者左手。
2. `inspectScene` 在原始 `parts` 之外返回两侧的 `sides`。名称取自聚类代表交点的实际节点。筛选使用结构化键，显示名可含乘号。结果、筛选条件和临时机位都不写入项目。详见 [技术实现](IMPLEMENTATION.md)。
3. 按 [测试与排错](TESTING.md) 运行场景、穿插、交接和摆姿测试。交付前执行 `node scripts/check.mjs --refresh`、`--verify` 和两款浏览器回归。实体触屏仍需手工复核。

## 上轮交接 · 装备出图检查与复核修复

1. 打开 `FitStudio_V5.html#shots`，在「PNG 出图」选择「装备图鉴 → 整场」。预期去重后两页 13 件，顺序与下载的清单一致。单件透视图与三视图会显示预计像素宽高。改方向、排版或标题会重算。切到清单或关闭面板应停止检查并清空结果。
2. `src/render/prints.js` 中 `gearPlan`、`atlasPage`、`byWearer` 供导出和检查共用。`src/editor/gear-check.js` 每帧检查一件，释放离屏缓冲后才让出控制权。`src/ai/occlusion.js` 复用 WebGL 的投影参数，兼容含偏移的旧机位。原存档和导出格式不变。详见 [技术实现](IMPLEMENTATION.md)。
3. 按 [测试与排错](TESTING.md) 复测。运行 `node scripts/check.mjs --refresh` 和 `node scripts/check.mjs --verify`，再用 Chrome 与 Edge 复核桌面操作及像素。后续可补验 P1-08 人工项，或为场景互穿结果提供中文部位和部位筛选。

## 上轮交接 · 出图遮挡提示扩展

1. 从 `FitStudio_V5.html#shots` 或「构图 → PNG 出图」打开。选「当前机位 · PNG」「线性深度图」「分区 ID 图」或「空间参考包」时，提示仍按当前相机检查。选「人物三视图」会按正面 / 右视 / 背面列出孤立人物是否完整；选「人物设定卡」会列出基础体型与当前穿戴各三向。改方向、人物版本或视图标题后重算。切到装备清单或图鉴后隐藏。提示只读，不阻止导出。
2. `src/render/prints.js` 抽出 `triptychPlan` / `cardPlan`，导出与提示共用正交相机；新增 `sheetStudio` 只上传孤立图层。`src/editor/print-panel.js` 的机位模式含 `shot` / `depth` / `idmap` / `passes`，图纸模式含 `triptych` / `card`。详见 [技术实现](IMPLEMENTATION.md)。
3. 先 `node scripts/build.mjs`，再 `node --test --test-concurrency=1 tests/occlusion.test.mjs tests/composition.test.mjs`。交付前运行 `node scripts/check.mjs --refresh`、`--verify`，以及 Chrome / Edge 的 `desktop-check.mjs` 与 `browser-ci.mjs`。结果见本地接力单。下一步可做实体触屏人工复核，或把提示再扩到装备图鉴与单件装备。

## 上轮交接 · 复核修复与个人姿势预设库

1. **7 项复核修复**：① 出图遮挡提示用 `subjectEnvelope` 识别远离/出框/镜头后方/过小/空范围（`src/ai/occlusion.js`）；② 出图测量经 `shotStudio(cfg)` 与导出共用 `cleanShot`/`passFilter`，切换地面立即重算（`src/render/prints.js`、`src/editor/print-panel.js`）；③ 镜像/复制姿势仅在 `grip` 启用时改变手侧，未握持保留面罩 `Port_L`/`Port_R`（`src/actors/poses.js`、`src/editor/poses.js`）；④ 导演台用 `settled` 修正键盘/下拉框时序（`src/editor/director.js`）；⑤ 场景互穿定位保留 `roll`/`focus`/`dof` 并支持「返回原视角」（`src/editor/scene-fit.js`）；⑥ 同名物件按 `pairKey` 分组并追加 `(id)` 后缀（`src/geometry/intersections.js`）；⑦ 已更新本文件顶部本地接力单入口。
2. **个人姿势预设库**：`src/editor/shelf.js` 扩展 `type: 'pose'`（沿用 `wardrobe4` / IndexedDB `fitStudioWardrobe4`，不改变 `fit5` v1），`src/editor/panels.js` 将 `createShelf` 置于 `createPosePanel` 之前；`src/editor/poses.js` 与 `web/index.html` 在姿势页提供保存、检索、套用、镜像套用、更新、改名、删除与导入导出 `FitStudio_Poses.json`。
3. 回归验证先 `node scripts/build.mjs`，再运行 `node --test --test-concurrency=1 tests/occlusion.test.mjs tests/scene-fit.test.mjs tests/pose-tools.test.mjs`，随后执行 `node scripts/check.mjs --refresh`、`--verify`、Chrome/Edge 的 `desktop-check.mjs`、`browser-ci.mjs` 以及 `private/Alpha20-Codex-review.mjs` 复测脚本。

## 上轮交接 · P2 姿势镜像与复制

1. 打开「姿势」页，在预设按钮下方有「镜像左右」和「复制姿势给其他人」。选「迈步」或「放松站立」后点「镜像左右」，左右手脚本应互换；再点一次回到原姿势。场景里有第二个人物时，「复制姿势给其他人」把当前人物的动作套用到其他人，单人时按钮禁用。两者都可一步撤销，保存格式仍为 fit5 v1。
2. `src/actors/poses.js` 新增 `mirrorJoints`（交换 `_L`/`_R`、y/z 取反、避免 −0）与 `mirrorPose`（先合并预设与自定义再镜像）；`src/editor/poses.js` 新增 `poseMirror` 与 `poseCopy` 处理；`web/index.html` 在预设按钮下增加两个按钮；`src/editor/layout.js` 的 `avatarPanel` 按人数同步「复制姿势给其他人」的禁用态。详见 [技术实现](IMPLEMENTATION.md)。
3. 先 `node scripts/build.mjs`，再 `node --test --test-concurrency=1 tests/pose-tools.test.mjs tests/ui.test.mjs`。交付前运行完整检查和两个浏览器脚本；desktop-check 的 staging 用例覆盖镜像、撤销、复制与撤销。结果见本地接力单。下一步可做实体触屏人工复核，或把姿势保存为个人预设。

## 上轮交接 · P2 场景互穿检查

1. 从 `Start_Here.html` 的「双人摆姿示例」或 `FitStudio_V5.html#staging` 进入，在「场景 → 场景互穿检查」点「检查互穿」。示例会列出「呼吸器使用者 × 整备长凳」两处大腿与凳面的互穿，点「定位互穿点」转到交叉处；把长凳移开后结果标记为过期。也可复制人物后把两人挪到一起，按「人物互穿」筛选。
2. `src/geometry/intersections.js`：`part` 增加可选世界变换，`collectCrossings` 记录每格来自哪对节点，`tree` 改为原地快速选择划分，新增 `inspectScene(layers)`（层间两两扫描、跳过地面、聚类、类型 `actors`/`held`/`mixed`/`object`、浅层贴合 `span<12`）。`src/editor/scene-fit.js` 负责面板、筛选、定位与标记；`src/editor/camera.js` 在场景页调用 `sceneFit.pins()`；`web/index.html` 与 `web/studio.css` 增加场景页区块。详见 [技术实现](IMPLEMENTATION.md)。
3. 先 `node scripts/build.mjs`，再 `node --test --test-concurrency=1 tests/scene-fit.test.mjs tests/fit-check.test.mjs`。交付前运行完整检查和两个浏览器脚本；desktop-check 的 staging 用例覆盖检查、定位、类型筛选与过期提示。结果见本地接力单。下一步可做实体触屏人工复核，或为互穿结果提供更细的部位分类。

## 上轮交接 · P5 出图遮挡提示

1. 从 `FitStudio_V5.html#shots` 或「构图 → PNG 出图」打开。选「当前机位 · PNG」或「空间参考包」后出现「出图遮挡提示」：单人取景列出面罩、头部、人物、手持物件的可见 / 被挡 / 出框比例；整场取景逐人列出被挡或出框的成员。转动相机停下后自动更新，切到三视图等模式或关闭面板会隐藏。
2. `src/ai/occlusion.js` 新增 `exportIssues`（被挡一律提示；单人只看面部出框；整场另看人物与手持出框）、`blockerOf` 与 `describeIssue`（导演台共用文案）。`src/editor/print-panel.js` 负责离屏检查与面板，每次检查后立即释放工作室；`src/editor/composition.js` 的 `syncView(moving)` 在相机停止后调度，`open`/`close` 时释放；`src/editor/camera.js` 把移动标记传给 `syncView`。详见 [技术实现](IMPLEMENTATION.md)。
3. 先 `node scripts/build.mjs`，再 `node --test --test-concurrency=1 tests/occlusion.test.mjs tests/director.test.mjs tests/composition.test.mjs`。交付前运行完整检查和两个浏览器脚本；`scripts/desktop-check.mjs` 的 director 用例已包含出图提示、范围切换与关闭清理。结果见本地接力单。下一步可做实体触屏人工复核，或把提示扩展到三视图等出图方式。

## 上轮交接 · P5 构图遮挡检查

1. 从 `FitStudio_V5.html#director` 或「构图 → 摄影机位 → 构图建议」打开。四个候选缩略图下方有遮挡徽标；选中候选后下方「遮挡检查」列出面罩、头部、人物与手持物件的可见 / 被挡 / 出框比例，并说明被哪类前景挡住。有遮挡或出框时会出现「采用建议角度」按钮，点击只改当前候选的预览参数，仍可还原、对照、采纳和一步撤销。
2. `src/ai/occlusion.js` 负责无光分区编码（R 人物、G 面罩/头部、B 手持；半量表示另一人物、场景物件、地面）、`pass.filter` 孤立主体、宽门出框换算（`span×K` 且 `focal÷K` 保持眼点与透视除数）、像素对比统计、按机位意图的关注部位（`planFocus`）与角度试算（`suggestAngle`）。`src/editor/director.js` 负责小尺寸离屏测量、徽标、面板与采纳建议；`src/render/webgl.js` 的 pass 循环新增可选 `pass.filter`。详见 [技术实现](IMPLEMENTATION.md)。
3. 先 `node scripts/build.mjs`，再 `node --test --test-concurrency=1 tests/occlusion.test.mjs tests/director.test.mjs tests/light-advisor.test.mjs`。交付前运行完整检查和两个浏览器脚本；`scripts/desktop-check.mjs` 的 director 用例覆盖徽标、拖动/松开、建议角度、对照隐藏面板与四人遮挡撤销。结果见本地接力单。下一步可做实体触屏人工复核，或把分区统计扩展到其他出图检查。

## 上轮交接 · P5 离线智能布光建议

1. 从 `FitStudio_V5.html#light-lab` 或「构图 → 灯光背景 → 智能布光建议」打开。演示采用空气呼吸器特写。试着左右换光，关闭主光修改并保留原灯色，导出对照 PNG 后采纳。项目灯光更新，原机位和投影开关保留，撤销一步还原。
2. src/ai/light-plans.js 负责主体分区、测光、方向、材质与两档试拍选择。src/editor/light-advisor.js 负责面板、灯位图、导出与采纳。src/render/prints.js 的 shotStudio 仅改变离屏渲染器环境。仍使用 fit5 v1，全场共享灯光。详见 [技术实现](IMPLEMENTATION.md)。
3. 运行 `node scripts/build.mjs` 和 `node --test --test-concurrency=1 tests/light-advisor.test.mjs tests/lighting-dof.test.mjs tests/director.test.mjs`。交付前运行完整检查和两个浏览器脚本。实际结果与备份见本地接力单。下一步建议复用无光分区通道改进机位遮挡评估。

## 上轮交接 · P5 摄影机位与构图建议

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

**P5 后续**　alpha.28 已支持体型参数建议，并标明单张图不能准确测量。下一步在已安装模型的设备上实测文字和参考图。alpha.23 已覆盖机位、人物图纸、图鉴与单件装备，后续可核对薄片挂件在极小画幅下的估算误差。联网服务接入另行确认。

**P2-05 后续**　alpha.29 已支持避让建议的叠加预览。下一步可处理凹形和组合外壳。保留长凳下方空隙、开口网格、手持物件和撤销重做测试。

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
