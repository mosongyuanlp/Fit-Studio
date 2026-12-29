# 开发指南

## 先认准目录

从 GitHub 克隆后进入 `Fit-Studio`，从 GitHub ZIP 解压得到的目录通常叫 `Fit-Studio-main`。个人开发包中的同一目录叫 `fit-studio`。认准含有 `package.json`、`src`、`web`、`tests` 和 `docs` 的文件夹。只有个人开发包才会有同级的 `private` 素材目录。下文命令默认在这个工程目录执行。使用 UTF-8 编辑，路径中含空格时给路径加双引号。

## 零基础在 Windows 上开始

1. 仅打开成品不需要工具。要改源代码，先准备 Node.js 20 或更高版本，推荐仍受支持的 22 或 24 LTS。开发包未附带 Node。提前装好后，断网也能工作。文本编辑器、PowerShell 即可，Git 和 Blender 可选。
2. 打开上面的工程根目录，在文件资源管理器地址栏输入 `powershell` 并回车。检查 `node --version`。如果找不到 Node，安装后重新打开终端。
3. 双击 `Build.cmd` 或运行下面的检查。这里没有依赖安装步骤。受 PowerShell 脚本策略影响时，直接执行 `node` 命令即可。
4. 看到成功提示后用浏览器打开 `dist/FitStudio_V5_Core.html`。每次修改源代码都要重新构建并刷新对应 HTML。

```sh
node --version
node scripts/check.mjs
```

## 常用命令

| 目的 | 命令 | 结果 |
| --- | --- | --- |
| 只生成核心运行版 | `node scripts/build.mjs` | dist/FitStudio_V5_Core.html |
| 只生成个人版 | `node scripts/build.mjs --pack ../private/local.json` | dist/FitStudio_V5.html |
| 只重做手册 | `node scripts/manual.mjs` | dist/FitStudio_V5_Manual.html |
| 全部核心检查 | `node scripts/check.mjs` | 构建、文档和顺序执行测试 |
| 连个人版也验证 | `node scripts/check.mjs --pack ../private/local.json` | 核心检查后再测个人版 UI 逻辑 |
| 单测载入与保存 | `node --test tests/document.test.mjs` | 仅运行指定测试 |
| 重建两份演示存档 | `node scripts/examples.mjs` | 覆盖 examples 下两份示例，先备份改动 |

也可用 `npm run check`。每次用 Git 比较变动范围，不提交 `dist`。在个人开发包顶层运行 `rebuild.cmd` 会调用个人版检查。它把新成品放进 `fit-studio/dist`，不会覆盖顶层的已验证备份。

## 不用界面直接导出模型

```sh
node scripts/export.mjs examples/Two_Characters.fit.json dist/pair.glb
node scripts/export.mjs examples/Two_Characters.fit.json dist/active.glb --active --static
```

先构建一次以创建 `dist`。默认导出全部人物和骨骼。`--active` 只导出当前人物，不带场景位置。`--static` 忽略骨骼。可追加 `--pack ../private/local.json` 使用个人资产。脚本不覆盖已有文件，再次运行换一个输出名。

## 先做一次小改动

在 `src/extensions/props.js` 中把对讲机的 `label` 改为「便携对讲机」，保留 `id`。执行 `node scripts/build.mjs`，打开新核心版，进入「挂件」。看到新标签就说明改对文件了。旧项目中的挂件名称随存档保存，不自动改名。再按 [新增腰包](EXTENDING.md) 做真正的扩展。

## 需要改哪个文件

| 需求 | 第一个入口 | 一并检查 |
| --- | --- | --- |
| 颈长与比例 | `src/actors/neck.js` | body、头套、体型控件、兼容测试 |
| 身高体重联动 | `src/actors/measurements.js` | actors/body、editor/measurements |
| 脸和头发 | `src/actors/face.js` 与 `hair.js` | core/defaults、actors/cache |
| 新姿势 | `src/actors/poses.js` | editor/poses、web/index、io/rig |
| 面罩和背架 | `src/equipment/respirator.js` 与 `scba.js` | equipment/assemble、editor/equipment |
| 衣服和鞋靴 | `src/equipment/catalog.js` | clothes、actors/body、actor-codec |
| 新挂件 | `src/extensions/props.js` | anchors、samples、editor/attachments |
| 场景站位 | `src/project/document.js` | session、editor/cast、io/scene-glb |
| 保存项目 | `src/project/actor-codec.js` | document、session、editor/files |
| 光照、镜头 | `src/render/webgl.js` | editor/camera、document 中的 cameraOf |
| 界面文案和样式 | `web/index.html` 与 `web/studio.css` | src/editor、tests/ui.test.mjs |

## 构建约定

浏览器源代码是 ESM。`scripts/build.mjs` 从 `src/main.js` 递归包装静态依赖，再把 CSS 和脚本嵌入同一 HTML，避免本地打开时模块跨域。仅使用单行具名导入、具名导出和相对路径。保持下列空格、单引号及分号形式，不使用默认导出、别名、动态导入或循环依赖。模块内部可用普通 JS。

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
