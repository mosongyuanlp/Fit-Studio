# Fit Studio · 3D 创意参考台

**V5 · 5.0.0-alpha.4　｜　关节摆姿与场景物件版　｜　2026-12-30**

在本地摆放人物、装备与姿势，观察遮挡、接头、头发、软管、站位和视线，再把 PNG 或 GLB 用作画面创作、AI 生图或精细建模的空间参考。支持 1–4 名角色。无需账号，编辑器不调用外部 AI。

## 下载即用

在 GitHub 当前分支点 **Code → Download ZIP**。请确认分支中包含 `examples/Staging.fit.json`。合并前请选 `feature/v5-composition-gear`。

1. 将整个 ZIP 解压到本机。用 Chrome 或 Edge 打开根目录的 `Start_Here.html`。
2. 点「打开双人示例」，立即调整两位角色的体型、装备、姿势和站位。点「三人颈长示例」可对照 V4 原长和 V5 默认值。
3. 要从一个新人物开始，直接打开 `FitStudio_V5.html`。这个文件可以单独复制，已内嵌完整模型、封面和场景，无需 Node.js、服务器、账号或网络。浏览器需要支持 WebGL 2。

## 试试双人摆姿

![整备区示例，一人佩戴呼吸器坐在长凳上，一人站在设备箱旁](assets/previews/staging.png)

1. 从启动页点「双人摆姿示例」。直接打开单文件时，也可从「场景」新建同类练习。切换顶端人物，拖动圆点旋转该人物的关节。可锁定 X、Y 或 Z，按住 Shift 精调。拖动空白处仍会转动镜头。
2. 「场景 → 俯视站位」中圆点代表人物，橙色方块代表物件。选择长凳并点「坐左侧」「坐中间」或「坐右侧」，再微调手腕和膝盖。坐姿只对齐一次。
3. 点「构图」对比全景、坐姿侧面和俯视机位。导出整场 PNG 或 GLB。关节点、标签和辅助线只在编辑时显示。保存可编辑项目请使用「保存项目」。

详细操作见 [使用手册](docs/USER_GUIDE.md)，继续开发请先看 [交接文档](docs/HANDOFF.md)。

## 从构图开始

![构图示例的双人机位与默认地面](assets/previews/camera_1.png)

1. 双击 `Start_Here.html`，选择「构图与出图示例」。在右侧点四个机位的名称，比较全景、面罩特写、背架和俯视关系。直接打开 `FitStudio_V5.html` 则从一名站在地面上的人物开始。
2. 点人物选择器旁的「构图」。调整地面、镜头、画幅和角度，为视角命名后点「存机位」。保存项目时会同时保存当前视角和最多 12 个机位。
3. 在「PNG 出图」导出当前机位、同比例三视图、人物卡、单件透视图、单件三视图、装备图鉴或 JSON 清单。抠图可同时选透明背景和关闭地面。
4. 「装备库 → 单件装备」可以预览并导出 GLB 或装备文件。制作新装备先读 [装备模型标准](docs/EQUIPMENT_STANDARD.md)，用「挂件 → 导入标准装备包」试装 `examples/gear/extra.beltPouch.fitgear.json`。

## 模型与示例

- `assets/models/SAS.glb` 和 `assets/models/Sakura.glb` 是原始调节器套件及单窗面镜，可独立打开。
- `examples/Two_Characters.glb` 内有两套独立骨骼，适合导入 Blender。需要继续调体型或更换装备时，打开工作台并载入同名的 `.fit.json`。
- [内置素材清单](assets/README.md) 说明了八张穿搭封面、人物、发型、衣物、Promask、SCBA 和其他装备的源文件位置。另附 23 份旧版预设。
- 双击 `FitStudio_V5_Manual.html` 阅读中文手册。画布显示异常时可先打开 `Browser_Check.html`。

## 继续开发

推荐使用 Node.js 22 或 24 LTS。无需安装 npm 依赖。可克隆仓库或在已解压的项目根目录运行检查。

```sh
git clone https://github.com/mosongyuanlp/Fit-Studio.git
cd Fit-Studio
# 若 main 还没有双人摆姿示例，执行下一行
git switch feature/v5-composition-gear
node scripts/check.mjs --verify
```

改动源码后运行 `node scripts/check.mjs --refresh`，通过测试后同步根目录离线版。Windows 双击 `Build.cmd` 可只构建和测试 `dist`。先读 [开发交接](docs/HANDOFF.md) 和 [协作约定](AGENTS.md)，再按 [装备模型标准](docs/EQUIPMENT_STANDARD.md) 增加装备。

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
| 手动开发并新增装备 | [开发指南](docs/DEVELOPMENT.md) · [装备模型标准](docs/EQUIPMENT_STANDARD.md) · [扩展示例](docs/EXTENDING.md) |
| 了解模块和算法 | [技术交底](docs/ARCHITECTURE.md) · [技术实现方式](docs/IMPLEMENTATION.md) |
| 保护旧项目与导入导出 | [格式约定](docs/FORMAT.md) · [测试与排错](docs/TESTING.md) |
| 看当前进度与接班任务 | [开发进度](docs/PROGRESS.md) · [开发交接](docs/HANDOFF.md) |
| 做后续规划 | [路线图](docs/ROADMAP.md) · [新增需求](docs/REQUIREMENTS.md) · [AI 接入设计](docs/AI.md) |
| 准备公开工程 | [发布清单](docs/RELEASE.md) · [贡献指南](CONTRIBUTING.md) |

## 范围与授权

人物与装备是创作用的参数化参考模型。体型、贴合和软管位置按几何规则估算，无穿模自动修正或安全认证。体型不能用于真实防护装备选型。当前没有联网 AI、图片转模型、独立布景、物理景深或深度图导出。

源码、内置模型、项目自带的封面、示例和文档均按 [MIT 许可证](LICENSE) 公开。分发时请保留版权声明和许可全文。产品名称用于说明造型，商标权属于各自权利人。用户自行导入的文件仍由其权利人管理。
