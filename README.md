# Fit Studio · 3D 创意参考台

**V5 · 5.0.0-alpha.1　｜　第一阶段可运行版本　｜　2026-12-29**

在本地摆放人物、装备与姿势，观察遮挡、接头、头发、软管、站位和视线，再把 PNG 或 GLB 用作画面创作、AI 生图或精细建模的空间参考。支持 1–4 名角色。无需账号，编辑器不调用外部 AI。

## 从 GitHub 开始

需要 Node.js 20 或更高版本和支持 WebGL 2 的浏览器。无需安装 npm 依赖。可在 GitHub 选择 **Code → Download ZIP** 并解压，或执行下面的命令。

```sh
git clone https://github.com/mosongyuanlp/Fit-Studio.git
cd Fit-Studio
node scripts/check.mjs
```

如果已经解压 ZIP，直接在含 `package.json` 的目录运行 `node scripts/check.mjs`。Windows 也可双击 `Build.cmd`。

- **打开工作台**　看到 `All checks passed.` 后，用 Chrome 或 Edge 打开 `dist/FitStudio_V5_Core.html`。点击「载入项目」，选择 `examples/Two_Characters.fit.json`。
- **检查画面**　打开 `dist/Browser_Check.html`，检查 WebGL、双人画面和项目重载。
- **查阅手册**　打开 `dist/FitStudio_V5_Manual.html`，可搜索、复制命令和打印。
- **接续开发**　先读 [开发交接](docs/HANDOFF.md) 和 [协作约定](AGENTS.md)。跟着 [腰包示例](docs/EXTENDING.md) 增加第一件装备。

源码和公开构建不包含个人素材，潜水部件有程序化替代模型。已经持有个人素材包的用户可按 [开发指南](docs/DEVELOPMENT.md) 生成个人版。修改源码后要重新构建。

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

项目源码和配套文档采用 [MIT 许可证](LICENSE)。分发时请保留版权声明和许可全文。品牌名称仅用于造型参考，用户导入的素材和未随仓库发布的个人模型由各自权利人管理。
