# 发布清单与素材边界

## 当前决定

所有者计划将源码发布到其指定的公开仓库，后续提供仓库地址和授权协议。当前先做本地版本。未擅自指定 MIT、GPL 或其他许可，未设置公开远端，未上传仓库。`package.json` 暂用 `private: true`、`license: UNLICENSED`。前者避免误发 npm，后者表示尚无开源许可。

## 三类文件分开

| 范围 | 可以包含 | 不应包含 |
| --- | --- | --- |
| 候选源码 | src、web、scripts、tests、docs、生成示例、配置 | 个人网格、参考图、收藏、私有存档、密钥 |
| 核心成品 | 由纯源码生成的单页、手册 | 内嵌私人素材 |
| 个人开发备份 | 本地素材、个人版、样例 GLB、Git bundle、源码副本 | 不直接用作公开发行物 |

个人素材包包含既有潜水设备网格和封面。脱离个人包后，核心版可使用简化模型。部分装备名称用于指代造型参考。公开前核查源代码、造型、图标、品牌称谓和第三方权利。源码许可不会自动覆盖他人的素材。

## 所有者确认后再做

1. 取得目标 URL、分支、协议、著作权信息和希望公开的范围。检查远端是否已有初始化文件和协作者历史。
2. 根据确认结果加入 `LICENSE`、设置正确 SPDX 表达式、处理必要的 NOTICE。同步 README、贡献指南和素材说明。若只发布源码，可继续保持 npm private。
3. 在干净目录运行 `node scripts/check.mjs` 和浏览器验收。检查 Git 全历史与实际发行文件清单。忽略规则不能清除已经进入历史的数据。
4. 只提交审查过的文件。先核对目标远程，再按所有者约定推送。目标已有提交时先比较历史，避免强制覆盖。服务器支持 GitHub Actions 时才可直接使用附带工作流。

## 本地检查命令

```sh
git status --short
git remote -v
git log --oneline --all
git ls-files
git diff --check
node scripts/check.mjs
git archive --format=zip --prefix=fit-studio/ -o ../FitStudio-Source-next.zip HEAD
```

`git archive` 只打包已提交的树。解压后在全新目录再构建一次。核对 `dist/FitStudio_V5_Core.html` 的 `localPack` 为 `{}`。`docs`、`examples`、`tests` 应齐全，`private`、`dist`、`.env`、个人 GLB 和实际项目数据应缺席。若要提供开发者历史，只打包经过全历史审查的仓库。
