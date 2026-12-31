# 测试与排错

## Alpha 15 摄影机位与构图建议

执行 `node scripts/build.mjs` 和 `node --test --test-concurrency=1 tests/director.test.mjs tests/composition.test.mjs tests/asset-gc.test.mjs`。覆盖所有固定画幅和内置焦距、左右三分构图、四人站位、背架与持物分支、对照取消、GPU 错误、容量不足、过期拒绝、单张和批量撤销及存档重开。

从启动页进入构图示例，轮流点四张缩略图，选择面罩特写，调整构图重心并在当前画面与建议之间切换。关闭应不影响项目。再次进入后导出分镜，检查四格 PNG 的画面、角度、焦距和画幅。再保存整组并撤销。两种浏览器的 desktop-check 会验证四种窗口宽度、实际下载的分镜 PNG 尺寸及整组采纳后的相机恢复。

## Alpha 14 装备搭配

执行 `node scripts/build.mjs` 和 `node --test --test-concurrency=1 tests/outfits.test.mjs tests/proposals.test.mjs`。核对九个预设、当前穿戴匹配、个人库、未知项、管线冲突、超限拒绝、过期、取消、部分采纳、撤销和存档。

从开始页进入搭配示例，取消面罩，确认禁止采纳。点击「补齐配套」，切换头肩、背面，确认两幅图同步。再取消手套并更换鞋靴，采纳后只影响选中人物，撤销一步还原。打开个人库有挂件的项目，试穿后按 Esc，原人物、资源和历史应保持不变。Chrome 和 Edge 的 desktop-check 还会检查两种建议窗口的四档宽度、对照图差异与实际采纳流程。

## Alpha 13 交接与本地建议

先执行 `node scripts/build.mjs`，再运行 `node --test --test-concurrency=1 tests/handoff-12.test.mjs tests/proposals.test.mjs`。检查慢速导入期间切换角色和重开、批量撤销、手套与裤管实际交叉、请求过期、错误字段、取消和超时。

打开本地建议示例。分别选择两项、一项和零项，核对左右预览图和采纳按钮。将 JSON 的 after 改成 999，确认旧预览不能继续采纳。取消后项目和相机不变。重新生成，仅采纳颈长，确认发际保持原值，撤销一次即还原。检查 320、390、900 和 1366 像素四种窗口宽度。

## P2-05 发型微调与检查

1. 启动页打开「发型微调示例」。验证 13 个长发点，拖鬓发中段和发尾，侧视、后视、转头及变焦后再拖。按住 Shift 慢调。一次拖动只撤销一次。试高马尾与盘发，复位此点、全部点和整区，检查彼此独立。
2. 恢复穿戴，检查穿插。筛选并定位，转动视角看红圈。改姿势、装束、控制点或切换人物后，旧结果应清空。检查头套、无发、无装备、仅人物、仅装备四种以上边界情况。
3. 重开项目后比对控制点和发束形状。检查静态和骨骼 GLB、透明 PNG、控制点和红圈均不进入导出。用两位人物不同发型验证缓存隔离。真实触屏和高 DPI 设备仍需手动验证。

## 构图与装备文件专项

1. 命令行先执行 `node scripts/check.mjs --verify`。另可用 `node scripts/gear.mjs check examples/gear/extra.beltPouch.fitgear.json` 检查 576 面的腰包。静态包的格式、单位、损坏输入、全部穿戴归属、机位与地面测试在 tests/gear.test.mjs 和 tests/composition.test.mjs。
2. 安装 Chrome 的机器运行 `node scripts/browser-ci.mjs`。可用 CHROME_BIN 指定浏览器。脚本在临时目录打开离线版，检查真实 WebGL、PNG 签名、透明像素、地面差异、人物卡与单件图，并比较出图前后状态。CI 使用软件渲染。Node 模拟画布测试不可替代这一步。
3. 手动打开构图示例。以 4:5 和 16:9 各输出一张图，切换机位和人物后重开，检查标尺、中文、三分线隐藏及透明边缘。把地面抬高 100 mm，选择一个角色落地，撤销后确认另一人的位置没变。导出含地面与不含地面两份 GLB。
4. 装上腰包和四件内置挂件，复制角色后修改其中一人的挂点。导出整场图鉴，检查分页、去重、uses 与隐藏项。用两种尺寸确认小字可读，高分辨率显存不足时降低长边。检查下载的 ZIP 解压目录和 PNG 实际像素。
5. 修改或新增装备时检查「装备库 → 单件装备」的预览，再用独立 GLB 与已穿戴单件图对照。单独导入带软管的静态 GLB 不会恢复参数化弯曲。

## 一键验证

```sh
node scripts/check.mjs
```

命令构建完整工作台、轻量版、自检页和手册，顺序运行全部自动测试及 23 个旧版样例检查。以进程退出码 0 和 `All checks passed.` 为准。使用 `--verify` 还会验证根目录成品与在干净环境构建的三个 HTML 完全相同。变更后可用 `--refresh` 更新公开运行版。

| 测试 | 主要断言 |
| --- | --- |
| distribution.test.mjs | 原始 GLB、八张封面、单文件离线场景、双人独立骨骼示例与实际导出结构 |
| document.test.mjs | V4 原长、带相机的往返、编号和人数、资源复用、错误项目隔离 |
| geometry.test.mjs | 颈部环顺序、头部刚性、装备联动、站高、后背不随胸围膨胀、两人互不污染 |
| export.test.mjs | GLB 文件结构、索引、有限数、骨架分离、横向距离、导出后层级不变 |
| ui.test.mjs | 实际打包脚本的控件事件、历史、角色、搭配、挂件和保存动作 |
| carry.test.mjs | 原位交接、吸附、挂点迁移、俯视拖动、握姿、删除与两种 GLB 世界矩阵 |
| interaction.test.mjs | 同帧连续移动、松手恢复、触点切换、点选不入历史、渲染缓存与待绘制姿势出图 |

UI 测试以 Node VM 和模拟 DOM / WebGL 接口运行。它能捕获接线错误，不能验证真实浏览器布局、驱动、文件下载权限和 IndexedDB 持久化。此版本关联的手动检查项见下文。

## 独立 Chrome 检查

Ubuntu 持续集成额外运行 `node scripts/browser-ci.mjs`。它在临时目录内单独打开完整编辑器副本，检查双人示例、两种潜水模型、WebGL 画面像素和编辑撤销。此脚本固定使用 SwiftShader 软件渲染，不用它推断硬件性能。

## P1-08 · 桌面浏览器自动化

`node scripts/desktop-check.mjs` 使用已安装的 Chrome 或 Edge，在临时目录内启动独立无头浏览器，使用匿名管道且不开放调试端口。默认测试根目录完整版与同目录的 `Browser_Check.html`，可设置 `STUDIO_HTML` 指向 `dist/FitStudio_V5.html` 测试候选版。先生成完整工作台与自检页，关闭高负荷应用，分别运行两个浏览器，不要同时跑性能测试。

```powershell
$env:CHROME_BIN = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
node scripts/desktop-check.mjs
$env:CHROME_BIN = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
node scripts/desktop-check.mjs
```

- 先看浏览器版本和 WebGL 渲染器名字。若显示 SwiftShader、软件渲染器或未公开，不得登记为已验证独立显卡。记录窗口、设备像素比、三角面数与景深设置。
- 在完整版双人示例各复制一人，检查四个独立引擎和第五人限制。完整与提速两档以相同角度交替绘制，各统计 8 个预热后的样本。每次读回一个像素等待 GPU，输出中位数与最大耗时，不用固定帧率门槛。再模拟像素比 2、景深 85 重测。
- 验证四档视口下场景、摄影机位、灯光背景和出图面板横向溢出与页脚可达性。模拟三指干扰、缩放转单指、关节与发束拖动、俯视移动、删除撤销。相同机位在低分辨率预览期间和恢复后的 PNG 必须一致。
- 实际下载到临时目录后读取四人项目、PNG、骨骼与静态 GLB、OBJ/MTL ZIP 和个人库。重启同一临时配置，验证 IndexedDB、库导入去重与重新穿戴、项目重开及坏档保护。逐个启动八个离线示例，再运行自检页。退出后清理临时配置和下载物。

## 本机自检页

双击 `Browser_Check.html`。自动检查启动、着色器编译、颈长与撤销、双人图层、画布像素、PNG 编码和项目重载。「测试四人预览」使用轻量模型，测试期间保持标签页可见。自检页不打开个人库，不上传数据，也不替换工作台项目。

「触屏检查」需要手指在画布上单指旋转、双指张合和拖动关节。查看实际动作结果后点「查看报告」。普通鼠标与脚本合成指针不能完成这三项。还需人工复核高 DPI 系统缩放、细调时的触点遮挡、正常桌面窗口下的下载提示与持久化权限。

仓库内包含 23 份 V4 旧样例。要单独重复迁移检查，在项目根目录执行下列命令。该命令只读取旧样例。

```sh
node scripts/check-v4.mjs
```

## 浏览器验收清单

1. 断网，用 Chrome 或 Edge 直接打开 `Start_Here.html` 的八个示例和 `FitStudio_V5.html`。它们应能旋转、缩放、拖动，控制台没有异常。试 1366×768 与窄屏，检查侧栏能完整滚动。
2. 载入 `Neck_Study.fit.json`。三人的颈长按 0、−12、−24 排列。换头套与面罩，在两端极值检查颈部、头发、面罩、背架与软管。撤销后应恢复。
3. 载入 `Two_Characters.fit.json`。两人改变方向、交换位置、改一人发型并复制到四人。第五人按钮应不可用。删除一个再撤销。切回场景检查其他人不变。
4. 在挂件页加对讲机，收藏到个人库。保存项目和个人库。关闭重开，分别导入，确认能再次装配。试一个错误 JSON，原项目应留在画布。
5. 导出 PNG、带骨骼与静态 GLB、单人 OBJ。确认图片和当前构图一致，GLB 用米，OBJ 用毫米。不同浏览器要分别记录结果。

## 用 Blender 检验骨骼

需要本机已经安装 Blender 并能执行 `blender`。本期验证使用 4.3.2。命令创建独立后台进程，检查示例的两个头部。输出文件已存在时请换新文件名。

```sh
node scripts/build.mjs
node scripts/export.mjs examples/Two_Characters.fit.json dist/rig-test.glb
blender -b --factory-startup --python-exit-code 1 --python scripts/blender_check.py -- dist/rig-test.glb
```

期待 `PASS: two independent heads`。脚本把每个 Neck 骨旋转 0.21 弧度，被选头部应移动超过 1 mm，另一人的采样点应保持在 0.01 mm 以内。此脚本专用于内置双人示例的带骨骼版。手动检查时再看肩带、头带、软管、透明镜片和手持物件。

## 常见问题

| 症状 | 先做什么 | 再检查哪里 |
| --- | --- | --- |
| 打开后空白 | 下载到本机，开启 WebGL 2 与硬件加速，检查 F12 控制台第一条错误 | main 与 render/webgl |
| 改了源码无变化 | 再构建，查看打开的是顶层备份还是 dist 新版，刷新 | scripts/build.mjs |
| 找不到 local.json | 去掉 --pack 改用内置素材，确认 assets 目录齐全 | scripts/assets.mjs |
| 模型太小或太大 | 核对 GLB 米与 OBJ 毫米，调整挂件单位 | io/mesh-reader |
| 颈长改完镜框错位 | 恢复面罩偏移，检查头部和背架是否混用父节点 | actors/neck、geometry/assemble |
| 另一人一起变化 | 查看状态是不是深复制，缓存是不是按 ID 区分 | project/document、session、actors/cache |
| 保存后字段丢失 | 同时检查默认值、编码、恢复白名单与版本迁移 | project/actor-codec |
| 缓慢或内存过高 | 先存项目，减少挂件面数或角色数，重开再试 | session、render/upload |
| 个人库消失 | 切回原浏览器与路径，导入之前的库备份 | editor/shelf |

## 报错最小记录

记录软件版本、操作系统、浏览器及版本、完整版或自定义版、示例名、操作步骤、预期、实际、第一条异常、测试命令和退出码。提供去掉私人资源的最小样本。修改后应先让同一用例通过，再跑全量检查。

## alpha.4 摆姿与物件回归

```sh
node scripts/build.mjs
node --test --test-concurrency=1 tests/handles.test.mjs tests/staging.test.mjs
node scripts/export.mjs examples/Staging.fit.json dist/staging-check.glb
blender -b --factory-startup --python-exit-code 1 -P scripts/blender_staging.py -- dist/staging-check.glb
```

输出文件已存在时换一个新名字。Blender 脚本验证两套骨骼、箱子与长凳独立落地、移动骨架后物件没有跟着移动。预期输出含 PASS。默认完整 CI 不要求安装 Blender。

- 在同一个机位下用鼠标与触屏拖肘，检查角度同步、单步撤销、重做。切换侧面和俯视，区分远侧虚线点。用纵向画幅与横滚再次测试。
- 选择另一人并拖动，确认其余人物不变。切换构图应隐藏标记。开关物件显示并比较整场出图，单人图不应受影响。
- 旋转箱子后点落地，改变长凳水平角并分别坐到左右。删除人物后确认物件仍在。另存、重开，检查两个物件的位置、机位和角度。
- Chrome 自动检查使用合成指针事件与真实 WebGL 像素。实际触屏命中、系统下载位置、Windows 11 显卡和多次操作性能仍须人工测试。

## alpha.7 接口回归

1. 打开 `FitStudio_V5.html#promask`，逐个调整四个间距，合拢、撤销、重开。切换左右侧口，检查特写构图和附加挂件位置。试戴、手持调节器后检查软管端点。静态和带骨骼 GLB 均应包含四个独立部件。
2. 双罐半面罩左侧调校后检查右侧不变。切换水肺穿搭，调整一级头、备用二级头和仪表的角度，移动各自软管的侧腰、下弧控制点。关闭供气管检查三条软管同时消失。全面罩的头带开关应同时隐藏下带。
3. 运行 `node --test tests/promask.test.mjs` 前先构建。浏览器脚本另检查分解与合拢的像素、四个特写和备用二级头。

## alpha.6 装备目录回归

1. 打开双人示例，保持长筒雨靴预览展开，切换人物。核对缩略图和尺寸随人更新，单件 GLB 在 Blender 中的宽、高、深与目录整数值相差不超过 0.5 mm。
2. 给全面潜水套装导入自定义头套，核对手套和脚蹼配色。给防化服单独调整头套色，保存重开后复核。导出改色防化靴后，换款再读回下载文件。
3. 加装四件内置挂件，移动挂点。导出装备清单并检查材质、说明、实际挂点。重开后重复。
4. 给男女角色穿涂层雨裤，观察两道反光带是否贴合，屈膝检查随动。切片测试见 `tests/workwear.test.mjs`。

## alpha.5 双人交接回归

```sh
node scripts/build.mjs
node --test --test-concurrency=1 tests/carry.test.mjs tests/staging.test.mjs
node scripts/export.mjs examples/Carry.fit.json dist/carry-check.glb
node scripts/export.mjs examples/Carry.fit.json dist/carry-static-check.glb --static
blender -b --factory-startup --python-exit-code 1 -P scripts/blender_carry.py -- dist/carry-check.glb dist/carry-static-check.glb
```

- 运行 `node scripts/browser-ci.mjs` 前先同步根目录成品。Windows 可用 PowerShell 设置 `$env:CHROME_BIN = 'C:\Program Files\Google\Chrome\Application\chrome.exe'`，也可指向 Edge。脚本比较隐藏箱子前后的整场与单人 PNG 不透明像素数，验证原位换人、吸附、抬肘、重开、放下及撤销。
- 打开 `#carry`，检查接收目标为搭档右手。点「原位交接」后箱子不能跳动，点「吸附拿起」后提手贴到接收人手掌。改变比例、拖动俯视图、转动手腕，检查手指与提手。删除持有人再撤销，确认仍跟随原人物。
- Blender 脚本按「带骨骼、静态」的顺序接收文件。两版对应顶点的世界位置误差须小于 0.01 mm。转动 p2_Hand_R 时箱子漂移须小于 0.01 mm，转动 p1_Hand_L 时至少一个顶点须移动超过 10 mm。静态版的箱子应在世界根级。腰前挂放可另行导出复核，目标骨骼应为对应人物的 Spine。

## alpha.9 资源回收与多处穿插回归

1. 运行 `node scripts/build.mjs` 后执行 `node --test --test-concurrency=1 tests/asset-gc.test.mjs tests/fit-check.test.mjs`。验证同字节网格去重、重载复用、撤销/重做栈保留、历史淘汰回收、多角色共享保护与项目切换回收。
2. 在「发型微调示例」恢复穿戴并点击「检查穿插」，验证「后发 × 上衣」拆分为两侧独立区域（伴随小号圆圈提示）。旋转视角到背面确认主标记切换为虚线遮挡态。勾选「跳过带具与浅层贴合，仅看穿插」确认计数减少且不污染撤销历史。
3. 运行 `node scripts/browser-ci.mjs`（分别指定 Chrome 和 Edge）检查无头 WebGL 2 下的接触过滤、背面遮挡态与重做分支网格回收。

## alpha.10 建筑物件与空间参考通道回归

1. 运行 `node scripts/build.mjs` 后执行 `node --test tests/passes-scenery.test.mjs`。检查背景墙与三级台阶包围盒、倾斜落地、旋转缩放后站阶高度、单步撤销、GLB 根节点与 `fit-camera` v1 字段。
2. 在 Chrome 与 Edge 执行 `node scripts/browser-ci.mjs`：验证 `1_彩图`、`2_线性深度`、`3_分区ID`、`4_轮廓遮罩` 四张 640×480 画布逐像素前景掩码零错位、ID 图零混色（所有像素均精确命中色表或 `#000000`），以及相机旋转 180° 后前后两人深度亮度均值正确反转。

## alpha.11 灯光背景与深度景深回归

1. 运行 `node scripts/build.mjs` 后执行 `node --test tests/lighting-dof.test.mjs`。覆盖旧档缺省、图片格式与尺寸、延迟读入被新请求取代、资源类型隔离、撤销与回收、正交特写和透视读数、景深滑块与机位重开。无机位旧项目应恢复清晰画面。
2. 用 `CHROME_BIN` 分别指定 Chrome 与 Edge 执行 `node scripts/browser-ci.mjs`。默认测根目录成品，开发时可用 `STUDIO_HTML=dist/FitStudio_V5.html` 指向候选版。脚本使用临时浏览器配置和 SwiftShader；`check.mjs --verify` 不包含这一步。
3. 红色主光下前景平均红通道须比绿通道高 40 以上，关掉的补光和轮廓光换色不得影响像素。世界锁光时相机绕转 180°，正背面平均红通道差应超过 18。技术装备图在改灯和切焦后保持相同。
4. 实际解码 PNG、JPEG 和 WebP。检查 PNG 透明区、铺满、完整显示、半透明混色和透明出图。清空重做分支后重开，首张彩图应与保存前相同。只有 PNG 头而缺像素的坏图不得替换当前项目或写入历史。
5. 双人前后相隔 900 mm，虚化设为 85，分别对焦。以无景深时角色内部的平均横向 RGB 梯度为基准，清晰一人的比值须高于 0.85，另一人低于 0.82；交换焦点再验一次。两次的深度、分区 ID、轮廓遮罩均与无景深基线逐字节比较 RGBA。每张画布只读回一次，禁止在逐像素循环内重复读取整张画布。
