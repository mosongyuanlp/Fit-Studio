# 发布清单与素材边界

## 源码与许可

项目仓库为 `https://github.com/mosongyuanlp/Fit-Studio`，主分支为 `main`。仓库中的项目源码与配套文档采用 [MIT 许可证](../LICENSE)。复制或分发项目或其实质性部分时，请保留版权声明和许可全文。

`package.json` 使用 SPDX 标识 `MIT`。`private: true` 用于防止误发到 npm，不影响 GitHub 公开访问或 MIT 授权。打包脚本将许可全文嵌入生成的编辑器，离线手册也包含许可页。

## 三类文件分开

| 范围 | 可以包含 | 不应包含 |
| --- | --- | --- |
| GitHub 仓库 | src、web、scripts、tests、docs、示例、配置、许可 | 个人网格、参考图、收藏、私有存档、密钥 |
| 公开核心成品 | 在纯源码目录生成的核心版、自检页和手册 | 带个人资源的 HTML |
| 个人开发备份 | 本地素材、个人版、样例 GLB、个人存档 | 仅供本人管理，切勿整包公开 |

个人素材包包含既有潜水设备网格和封面。没有素材包时，核心版使用简化模型。装备名称用于说明造型参考。品牌与商标归各自权利人所有。第三方素材、用户导入文件和未随仓库提供的模型不因本项目使用 MIT 而自动获得相同许可。

## 发布前检查

1. 核对工作区、远端与提交历史。不要把 `private`、个人工作目录或旧开发包设为仓库根目录。忽略规则无法删除已进入历史的文件。
2. 确认仓库含 `LICENSE` 和正确的许可证元数据。若引入新依赖或图像，先核实可再分发范围与需要保留的声明。
3. 从干净源码执行下列检查，核对核心版内嵌的 `localPack` 内容为 `{}`。在桌面浏览器按 [测试清单](TESTING.md) 验收，记录未验证的平台。
4. 仅提交审查过的文件。推送前与远端主分支比较。遇到新提交时先合并并重测，避免覆盖协作者的历史。推送后核对 GitHub 上的提交和 CI 状态。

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

`git archive` 只打包已提交的文件。解压后在全新目录再构建一次。确认 `docs`、`examples`、`tests` 和 `LICENSE` 齐全，`private`、`dist`、`.env`、个人 GLB 和实际项目数据均未入包。
