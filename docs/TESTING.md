# 测试与排错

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

命令构建完整工作台、轻量版、自检页和手册，顺序运行 18 个自动测试及 23 个旧版样例检查。以进程退出码 0 和 `All checks passed.` 为准。使用 `--verify` 还会验证根目录成品与在干净环境构建的三个 HTML 完全相同。变更后可用 `--refresh` 更新公开运行版。

| 测试 | 主要断言 |
| --- | --- |
| distribution.test.mjs | 原始 GLB、八张封面、单文件离线场景、双人独立骨骼示例与实际导出结构 |
| document.test.mjs | V4 原长、带相机的往返、编号和人数、资源复用、错误项目隔离 |
| geometry.test.mjs | 颈部环顺序、头部刚性、装备联动、站高、后背不随胸围膨胀、两人互不污染 |
| export.test.mjs | GLB 文件结构、索引、有限数、骨架分离、横向距离、导出后层级不变 |
| ui.test.mjs | 实际打包脚本的控件事件、历史、角色、搭配、挂件和保存动作 |

UI 测试以 Node VM 和模拟 DOM / WebGL 接口运行。它能捕获接线错误，不能验证真实浏览器布局、驱动、文件下载权限和 IndexedDB 持久化。此版本关联的手动检查项见下文。

## 独立 Chrome 检查

Ubuntu 持续集成额外运行 `node scripts/browser-ci.mjs`。它在临时目录内单独打开完整编辑器副本，检查双人示例、两种潜水模型、WebGL 画面像素和编辑撤销。此脚本使用已安装的 Chrome，可通过 `CHROME_BIN` 指定浏览器路径。实际用户电脑上的 GPU、下载和持久化仍需使用下方清单。

## 本机自检页

检查脚本生成 `dist/Browser_Check.html`，开发包顶层也有一份。在真实浏览器中双击它。页面用临时场景测试启动、着色器编译、颈长与撤销、双人图层、画布像素、PNG 编码和项目重载。绿色表示上述检查通过，红色标出第一处异常。它不上传文件，也不替换你的项目。日常编辑请打开正常 HTML。

仓库内包含 23 份 V4 旧样例。要单独重复迁移检查，在项目根目录执行下列命令。该命令只读取旧样例。

```sh
node scripts/check-v4.mjs
```

## 浏览器验收清单

1. 断网，用 Chrome 或 Edge 直接打开 `Start_Here.html` 的四个示例和 `FitStudio_V5.html`。它们应能旋转、缩放、拖动，控制台没有异常。试 1366×768 与窄屏，检查侧栏能完整滚动。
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
