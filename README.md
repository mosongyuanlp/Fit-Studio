# Fit Studio · 3D 创意参考台

**V5 · 5.0.0-alpha.1　｜　第一阶段可运行版本　｜　2026-12-29**

在本地摆放人物、装备与姿势，观察遮挡、接头、头发、软管、站位和视线，再把 PNG 或 GLB 用作画面创作、AI 生图或精细建模的空间参考。支持 1–4 名角色。无需账号，编辑器不调用外部 AI。

## 从这里开始

- **只想使用**　解压个人开发包，双击顶层 `FitStudio_V5.html`，用近期 Chrome 或 Edge 打开。无需安装 Node。点「载入项目」，选 `fit-studio/examples/Two_Characters.fit.json`。
- **想继续改代码**　在有 `package.json` 的 `fit-studio` 目录打开终端，准备 Node.js 20 或以上。Windows 可双击 `Build.cmd`。无第三方包，离线可构建。`dist` 可以重建，修改源文件后再运行检查。
- **交给另一位开发者或 AI**　给对方源码目录，先读 [开发交接](docs/HANDOFF.md) 和 [协作约定](AGENTS.md)。一般改动只需源码包。若改个人潜水模型，再单独提供允许分享的素材。
- **想复习所有文档**　打开 `FitStudio_V5_Manual.html`。可按关键词找章节、复制命令或打印，也可直接阅读仓库中的 Markdown。

```sh
node --version
node scripts/check.mjs
```

检查结束显示 `All checks passed.`。用浏览器打开 `dist/FitStudio_V5_Core.html`。要验证本机图形支持，可另开 `dist/Browser_Check.html`。如果只有源码包，核心版使用程序化潜水部件。个人包另有 `private/local.json`，从 `fit-studio` 目录运行下面命令会额外构建 `dist/FitStudio_V5.html`。

```sh
node scripts/check.mjs --pack ../private/local.json
```

## 第一次操作

1. 「体型 → 颈长微调 → 肩颈特写」对比「V4 原长」和「默认」。新人物默认缩短 12 mm，旧项目载入时保留原比例。身高固定，长短差分配给双腿。
2. 「装备库」选上衣、鞋靴、手套、面罩和背负。「调校」可换 Promask 配色、滤毒罐、SCBA 和拆装调节器。「挂件」可加对讲机或手提设备箱。
3. 「场景」加第二人，拖动俯视图编号，切回「姿势」改选中的人。回到「场景」导出整场 GLB。其他编辑页导出当前人物。
4. 用「保存项目」保留全部角色和挂件。个人库另行「导出库文件」。编辑用的 JSON 和导出模型用途不同，建议同时留存。

## 文档索引

| 要做的事 | 入口 |
| --- | --- |
| 了解版本与变化 | [开发摘要](docs/SUMMARY.md) · [更新记录](CHANGELOG.md) |
| 学会穿戴与摆位 | [使用手册](docs/USER_GUIDE.md) |
| 手动开发并新增装备 | [开发指南](docs/DEVELOPMENT.md) · [扩展示例](docs/EXTENDING.md) |
| 了解模块和算法 | [技术交底](docs/ARCHITECTURE.md) · [技术实现方式](docs/IMPLEMENTATION.md) |
| 保护旧项目与导入导出 | [格式约定](docs/FORMAT.md) · [测试与排错](docs/TESTING.md) |
| 看当前进度与接班任务 | [开发进度](docs/PROGRESS.md) · [开发交接](docs/HANDOFF.md) |
| 做后续规划 | [路线图](docs/ROADMAP.md) · [AI 接入设计](docs/AI.md) |
| 准备公开工程 | [发布清单](docs/RELEASE.md) · [贡献指南](CONTRIBUTING.md) |

## 范围与授权

人物与装备是创作用的参数化参考模型。体型、贴合和软管位置按几何规则估算，无穿模自动修正或安全认证。体型不能用于真实防护装备选型。当前没有联网 AI、图片转模型、独立布景、物理景深或深度图导出。

当前源码供项目本人接续开发。待所有者给出公开仓库地址和授权协议后再发布。`UNLICENSED` 表示尚未授予开源许可。个人素材、导出的 GLB、项目存档和带素材 HTML 均不随源码发行。
