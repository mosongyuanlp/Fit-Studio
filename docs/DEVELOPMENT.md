# 开发指南

## 先认准目录

从 GitHub 克隆后进入 `Fit-Studio`，直接下载的 ZIP 通常解压为 `Fit-Studio-main`。认准含 `package.json`、`src`、`assets`、`web`、`tests` 和 `docs` 的目录。下文命令都在这里执行。只使用工作台时，直接打开顶层 `FitStudio_V5.html`，下列工具只供开发使用。

## 零基础在 Windows 上开始

1. 仅打开成品不需要工具。要改源代码，先准备 支持 JSON import attributes 的 Node.js 20.10 以上版本，推荐仍受支持的 22 或 24 LTS。开发包未附带 Node。提前装好后，断网也能工作。文本编辑器、PowerShell 即可，Git 和 Blender 可选。
2. 打开上面的工程根目录，在文件资源管理器地址栏输入 `powershell` 并回车。检查 `node --version`。如果找不到 Node，安装后重新打开终端。
3. 双击 `Build.cmd` 或运行下面的检查。这里没有依赖安装步骤。受 PowerShell 脚本策略影响时，直接执行 `node` 命令即可。
4. 看到成功提示后用浏览器打开 `dist/FitStudio_V5.html`。每次修改源代码都要重新构建并刷新对应 HTML。

```sh
node --version
node scripts/check.mjs
```

## 常用命令

| 目的 | 命令 | 结果 |
| --- | --- | --- |
| 构建默认完整版 | `node scripts/build.mjs` | dist/FitStudio_V5.html |
| 仅生成简化核心版 | `node scripts/build.mjs --core` | dist/FitStudio_V5_Core.html |
| 使用旧版自定义包 | `node scripts/build.mjs --pack ../private/local.json` | dist/FitStudio_V5_Custom.html |
| 只重做手册 | `node scripts/manual.mjs` | dist/FitStudio_V5_Manual.html |
| 构建、测试和迁移检查 | `node scripts/check.mjs` | dist 文件和测试结果 |
| 同步发行成品 | `node scripts/check.mjs --refresh` | 更新根目录内的编辑器、手册和自检页 |
| 验证源码与发行版 | `node scripts/check.mjs --verify` | 比较三个成品与重新构建的字节 |
| 软件渲染像素回归 | `node scripts/browser-ci.mjs` | 双人穿戴、灯光、景深与参考通道 |
| 桌面浏览器验收 | `node scripts/desktop-check.mjs` | 实际渲染后端、四人预览、触控模拟、下载与重开 |
| 单测载入与保存 | `node --test tests/document.test.mjs` | 仅运行指定测试 |
| 重建两份演示存档 | `node scripts/examples.mjs` | 覆盖 examples 下两份示例，先备份改动 |
| 重建双人交接 | `node scripts/carry-example.mjs` | 用手掌挂点计算站位，写入 examples/Carry.fit.json |

也可用 `npm run check`、`npm run refresh`、`npm run verify` 和 `npm run desktop`。桌面验收使用已安装的浏览器，`CHROME_BIN` 和 `STUDIO_HTML` 选项见 [测试与排错](TESTING.md)。用 Git 比较变动范围，保留三个已同步的根目录 HTML 并忽略 `dist`。`Start_Here.html` 直接引用示例、预览和成品，路径变动后需同步维护。

## 不用界面直接导出模型

```sh
node scripts/export.mjs examples/Two_Characters.fit.json dist/pair.glb
node scripts/export.mjs examples/Two_Characters.fit.json dist/active.glb --active --static
```

先构建一次以创建 `dist`。默认导出全部人物和骨骼。`--active` 只导出当前人物，不带场景位置。`--static` 忽略骨骼。默认使用仓库两份原始网格，`--core` 使用简化模型，`--pack` 支持另选自定义包。脚本不覆盖已有文件，再次运行换一个输出名。

## 先做一次小改动

在 `assets/equipment/extra.radio.fitgear.json` 中把对讲机的 `name` 改为「便携对讲机」，保留 `id`。执行 `node scripts/build.mjs`，打开新完整版，进入「挂件」。看到新标签就说明改对文件了。旧项目中的挂件名称随存档保存，不自动改名。再按 [新增腰包](EXTENDING.md) 做真正的扩展。

## 需要改哪个文件

| 需求 | 第一个入口 | 一并检查 |
| --- | --- | --- |
| 颈长与比例 | `src/actors/neck.js` | body、头套、体型控件、兼容测试 |
| 身高体重联动 | `src/actors/measurements.js` | actors/body、editor/measurements |
| 脸和头发 | `src/actors/face.js` 与 `hair.js` | core/defaults、actors/cache |
| 新姿势 | `src/actors/poses.js` | editor/poses、web/index、io/rig |
| 面罩和背架 | `src/equipment/respirator.js` 与 `scba.js` | equipment/assemble、editor/equipment |
| 衣服和鞋靴 | `src/equipment/catalog.js` | clothes、actors/body、actor-codec |
| 新挂件与参数款 | [装备模型标准](EQUIPMENT_STANDARD.md) | gear-index、registry、inventory、editor/gear-files |
| 构图、机位 | `src/editor/composition.js` | project/world、render/webgl、camera |
| 实时预览与触控 | `src/editor/camera.js` | editor/preview、actors/handles、render/webgl、tests/interaction.test.mjs |
| 自检页 | `web/browser-check.html` | scripts/browser-check.mjs、tests/browser-smoke.js、scripts/four-person.mjs |
| 图鉴与 PNG | `src/render/prints.js` | framing、print-panel、io/zip |
| 场景站位 | `src/project/document.js` | session、editor/cast、io/scene-glb |
| 保存项目 | `src/project/actor-codec.js` | document、session、editor/files |
| 光照、镜头 | `src/render/webgl.js` | editor/camera、document 中的 cameraOf |
| 界面文案和样式 | `web/index.html` 与 `web/studio.css` | src/editor、tests/ui.test.mjs |

## 构建约定

浏览器源代码是 ESM。`scripts/assets.mjs` 从仓库内的 GLB 和 WebP 读取二进制，生成嵌入 HTML 的数据，并把三份场景从 `examples` 读入内存。`scripts/build.mjs` 从 `src/main.js` 递归包装静态依赖，再把 CSS 和脚本嵌入同一 HTML，避免本地打开时模块跨域。仅使用单行具名导入、具名导出和相对路径。保持下列空格、单引号及分号形式，不使用默认导出、别名、动态导入或循环依赖。模块内部可用普通 JS。

```js
import { clamp } from '../core/math.js';
export function limitAngle(degrees) {
  return clamp(degrees, -180, 180);
}
```

`web/index.html` 的样式链接、`localPack` 标签和主模块引用是打包器替换点。修改标签后同时更新打包脚本和 UI 测试。新增文档后把路径加入 `scripts/manual.mjs`，运行手册生成检查内部链接。

## 留下一条可回退的开发记录

没有 Git 时先复制整个源码目录加日期，测试通过后再留下一份。使用 Git 时从干净基线开分支，完成一件事再提交。ZIP 快照没有 `.git`，想保留本期历史按 [交接](HANDOFF.md) 恢复。

```sh
git status --short
git switch -c feature/belt-pouch
node scripts/check.mjs
git diff --check
git diff --stat
```

核对后只暂存需要的源码、测试和文档。保留最近可用版，失败先读第一处错误。不要用硬重置清掉未提交的个人工作。

新增或删除参数款时，运行 `node scripts/gear-index.mjs` 生成静态 JSON 导入。打包器仅在 records.js 允许该语法。其他模块沿用单行具名导入。更新构图样例用 `node scripts/shot-example.mjs`，它从双人存档生成独立的 Camera_Study。

## 新增一件独立场景物件

1. 先在 tests/staging.test.mjs 补场景往返、未知类型拒绝、隐藏与导出测试。检查旧项目无 objects 时能正常打开。
2. 在 src/project/objects.js 的 objectTypes 登记稳定 kind、名称、主色和宽高深。可用 grip 声明手持接触点的模型坐标，默认使用顶面中心。用 src/geometry/scenery.js 的形状函数创建物件，支点置于底面中央，主色使用 Shell。在 web/index.html 的场景物件区加同名 data-create 按钮。
3. 俯视图、选中、位置、旋转、比例、颜色、落地、复制、显隐与删除复用现有面板。新增交互在 src/editor/objects.js 中绑定。不要为世界物件创建人物资源或蒙皮。
4. 用示例试摆，旋转物件后验证落地，复核整场 PNG、仅人物 PNG 和 Blender 导入。修改内置示例后同步 README、预览图、离线版与手册。
