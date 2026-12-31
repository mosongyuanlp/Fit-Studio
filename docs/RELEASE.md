# 发布清单与模型授权

## 开源范围

仓库 `https://github.com/mosongyuanlp/Fit-Studio` 的 `main` 分支提供完整离线版。源码、配套文档、内置三维模型、穿搭封面、示例项目及示例渲染按 [MIT 许可证](../LICENSE) 公开。再分发时请保留版权声明和许可全文。品牌名称仅用于造型说明，商标权属于各自权利人。其他用户导入或自行拍摄的素材由相应权利人管理。

`package.json` 的 `private: true` 防止误发到 npm。生成的 HTML 内嵌 MIT 许可，双击即可运行，用户使用编辑器时无需登录或联网。

## 四人预览版附加检查

确保包含 `src/editor/preview.js`、`web/browser-check.html`、`scripts/four-person.mjs`、`scripts/desktop-check.mjs` 与 `tests/interaction.test.mjs`。在 Chrome 和 Edge 分别运行桌面验收及软件像素回归。打开 `Browser_Check.html` 确认四人测试可用、触屏未测时不会误报通过。硬件与手动项目分开记录，详见 [测试与排错](TESTING.md)。

## 接口版附加检查

确认启动页可以离线打开 `#promask`，包含 `assets/previews/promask.png`、`src/equipment/inspection.js` 和 `tests/promask.test.mjs`。此示例由内置穿搭生成。检查双人 GLB 的独立头部骨骼和新版面罩节点。

## 交接版附加检查

检查 `examples/Carry.fit.json`、`scripts/carry-example.mjs`、`assets/previews/carry.png` 和 `tests/carry.test.mjs`。离线入口 `#carry` 应选择搭档右手为目标。核对两种 GLB 输出的物件层级，并检查图片导出和撤销。

## 摆姿版附加检查

检查 `examples/Staging.fit.json`、`assets/previews/staging.png` 和 `scripts/staging-example.mjs`。运行版本对应的整场与单人 GLB 测试。开发分支在合并前请直接从该分支取 ZIP。

## 构图版附加检查

检查 `assets/equipment`、`src/equipment/records.js`、`examples/gear`、`examples/Camera_Study.fit.json` 和 `docs/EQUIPMENT_STANDARD.md` 均已被 Git 跟踪。保留模型来源和许可。新装备先运行 `node scripts/gear-index.mjs`。只打开离线成品无需安装 Node.js。

## 下载包应包含的内容

| 文件或目录 | 用途 |
| --- | --- |
| Start_Here.html | 离线启动导航，含双人交接、摆姿、构图、穿戴、颈长对照和中文手册 |
| FitStudio_V5.html | 完整工作台，内嵌 SAS、Sakura、8 张封面和五个示例 |
| FitStudio_V5_Manual.html、Browser_Check.html | 离线文档、独立图形自检 |
| assets/models、assets/covers、assets/previews | 原始 GLB、WebP 封面、四机位预览和 Blender 渲染 |
| examples/Two_Characters.glb | 两人带骨骼示例，可直接导入 Blender |
| examples | 五份 V5 项目和 v4 子目录中的 23 份兼容样例 |
| src、web、scripts、tests、docs | 可维护源码、离线构建和验证工具、说明 |
| LICENSE | 完整 MIT 条款 |

## 维护者怎样发布

1. 在 `src`、`web`、`scripts`、`docs` 和 `assets` 中维护源文件。`Start_Here.html` 是手写入口，另外三份根目录 HTML 从构建结果生成。
2. 在项目根目录运行 `node scripts/check.mjs --refresh`。该命令在测试通过后用 `dist` 内的成品更新三份根目录 HTML。提交前再运行 `node scripts/check.mjs --verify`。持续集成会检查内容完全一致。
3. 变更装备、人体或示例后，运行 `node scripts/export.mjs examples/Two_Characters.fit.json dist/review.glb`。对照骨骼、材质与站位后再更新 `examples/Two_Characters.glb`。原始模型或封面有改动时，同时核对 `assets/README.md`。
4. 检查 Git 变更，确保内置资源已提交。个人收藏、账号信息、开发密钥和与发行版无关的用户项目保持在仓库外。可选 `--pack` 的自定义成品只能写入 `dist/FitStudio_V5_Custom.html`。
5. 从已提交的树导出干净 ZIP，完整解压到新目录，按 [验收清单](TESTING.md) 检查。发布后核对远端提交与 GitHub Actions 结果。

```sh
git status --short
git diff --check
node scripts/check.mjs --verify
git archive --format=zip --prefix=Fit-Studio/ -o ../Fit-Studio.zip HEAD
```

普通用户只需下载 GitHub 的仓库 ZIP。模型直接保存在 Git 仓库中，无需 Git LFS、个人素材包或在线加载器。
