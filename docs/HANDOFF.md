# 开发交接 · 从这里继续

**交接基线**　2026-12-30，5.0.0-alpha.4。基于构图版 977f571 开发。确认分支包含 `examples/Staging.fit.json` 和 `tests/handles.test.mjs`。以当前 Git 提交和测试输出为准。

## 从公开仓库接手

```sh
git clone https://github.com/mosongyuanlp/Fit-Studio.git
cd Fit-Studio
# 若 main 还没有摆姿示例，执行下一行
git switch feature/v5-composition-gear
git log -3 --oneline
node scripts/check.mjs
```

双击根目录的 `Start_Here.html` 打开双人示例。GitHub 版本包含全部 V5 运行素材。只使用编辑器时不需要 Node。开发时认准 `package.json` 所在目录，记录提交号与测试基线。阅读 [进度](PROGRESS.md)、[技术交底](ARCHITECTURE.md) 和 [素材清单](../assets/README.md)。授权详见 [MIT 许可](../LICENSE)。

## 本轮交接

1. 从 `Start_Here.html` 开「双人摆姿示例」，或使用 `FitStudio_V5.html#staging`。人物已坐到长凳，设备箱独立于人物。打开关节点拖动手肘、选择其他人，再撤销一次检查人物没有互相影响。
2. P2-07 的投影与角度映射在 `src/actors/handles.js`，面板在 `src/editor/joints.js`。相机统一持有指针。首次角度变化前单次入栈，控制点只在 DOM。锁轴只改选定分量。
3. P2-01 的存档、摆放和接地在 `src/project/objects.js`。模型在 `src/geometry/scenery.js`，座位对齐见 `src/project/seating.js`。每个 session 独立缓存物件。场景页和整场出图、GLB 共用可见列表。
4. 使用 `node scripts/staging-example.mjs` 重建内置摆姿项目。原始构图、双人和颈长样例保留。GitHub 工作流和本地检查均应经过 40 个测试、23 份旧档及成品字节对比。Blender 操作见 [测试](TESTING.md)。
5. 虚线关节点按近似骨段估算。坐下后人与长凳不绑定，极端缩放下需微调。硬件、触屏和大场景仍需桌面验收。

## 上轮构图交接

1. 打开 `Start_Here.html` 的构图示例。用四个预置机位验证切换和「PNG 出图」。只拷贝工作台也能通过 `#shots` 启动同一场景。双人、颈长样例保留原文件。
2. P3-01、P3-02 与 P4-01 至 P4-04 已接入。地面在 `doc.world.ground`，机位在 `doc.shots`。机位应用不写历史。图鉴 ZIP 和清单 JSON 共用 inventory。尺寸、机位、地面与导出方法见 [使用手册](USER_GUIDE.md)。
3. P2-06 在 `assets/equipment` 拆出 40 个条目。先读 [装备模型标准](EQUIPMENT_STANDARD.md)。包校验用 `node scripts/gear.mjs check examples/gear/extra.beltPouch.fitgear.json`。新文件登记用 `node scripts/gear-index.mjs`。旧槽键继续保留。可直接安装静态挂件。全新参数拓扑仍需开发生成器。
4. 推荐 Node.js 22 或 24。修改源码后用 `node scripts/check.mjs --refresh` 和 `node scripts/check.mjs --verify`。CI 在 Linux 使用 Chrome 对实际 PNG 及 WebGL 做检查。Windows 真机下载、触屏、可读性与显卡性能还要按 [桌面检查](TESTING.md) 验收。
5. 跨分支交接时用 `tests/compat.test.mjs` 验证旧版地面、机位、挂件编号与双文件导入。只保留一套新写入格式，迁移边界见 [格式约定](FORMAT.md)。
6. 继续做独立世界物件时沿用 app.stageLayers 和 world。增加物件时要同步更新 WebGL、导出、存档和坏档测试。不要把世界物件拼进角色挂件。

## 下一张开发任务卡

**P1-08**　先做 [桌面验收](TESTING.md)，记录实际系统与浏览器版本。若只能运行 Node，继续开发独立逻辑，把真实浏览器验收留在进度表。

**P2-02**　把独立物件拿在手里，再原位放回。

1. 先写迁移测试。已有 world.objects 继续表示世界空间。新增可选父级指向稳定的角色 ID 和 Hand_L、Hand_R 或 Belt。
2. 用保存前的世界变换乘上新挂点的逆变换求局部矩阵。测试切换时没有瞬移、举手跟随、换手、放下、缩放、隐藏、撤销、另存和删除人物。
3. 区分原位换父级与直接吸附到握点。当前 `objectPose` 只处理世界坐标，后续让渲染、地图、拾取和导出共享一次变换解析。删除父级前先冻结物件世界姿态。
4. 验收双人一箱时优先用场景页、PNG 与静态 GLB 验证位置，再决定骨骼 GLB 的父级表达。保持装备包和场景物件两套身份清晰。

## 未完成与验收重点

- 鼠标和触屏需人工复核细调。后侧骨骼的提示不能代替穿模检查。座位对齐只在点击时执行。

- 复核图鉴的大量挂件压力测试、手套和靴子分件。现有卡片的基础体型保留中性底衣。大幅度旋转时脚部基准和最低接触点可能不同。导出的 PNG 不应改变 live 相机。
- [需求原文](REQUIREMENTS.md) 保留立项时的验收条款。请根据 [进度](PROGRESS.md) 选择未完成内容。

## 可复制给其他 AI 的说明

```text
请接手 Fit Studio V5，一个本地运行的 3D 创意参考工作台。我会提供源码 ZIP 或 Git 仓库。
先读 README.md、AGENTS.md、docs/HANDOFF.md、docs/PROGRESS.md 和 docs/FORMAT.md。
在含 package.json 的目录运行 node scripts/check.mjs，先记录未修改基线。
本次任务为【填写任务和验收目标】。涉及装备时先读 docs/EQUIPMENT_STANDARD.md。涉及构图时先复核四个示例机位。涉及摆姿或物件时先复核 Staging 示例。
保留完整离线工作台、V4 与 fit5 旧项目兼容、独立人物骨骼、挂件与相机存档、内置原始模型与单独运行的 HTML。
只修改源文件，补测试与迁移。不得把私人素材、密钥或个人项目写入公开仓库。未经指定不发布。
执行 node scripts/check.mjs --refresh 与 node scripts/check.mjs --verify。无法实际验证的项目单独列明。更新交接、进度、更新记录、格式与手册。
最后说明修改文件、验证命令、通过项、未完成项、运行方法和下一步。不要依赖之前的聊天记录。
```

给外部 AI 时可提供公开仓库地址及提交号，或使用按 [发布清单](RELEASE.md) 生成的纯源码快照。个人网格、历史聊天和带素材成品不属于一般开发的必需输入。

## 每轮收工时填写

```text
日期与基线版本
本次任务及完成范围
修改文件和主要原因
存档与素材兼容性
实际运行的命令、结果和未验证项
剩余问题、复现步骤与下一项验收标准
可恢复的提交或备份文件
```

把记录写进项目。用 `node scripts/manual.mjs` 同步离线手册。若使用 Git，提交后可在工程目录内运行 `git bundle create ../FitStudio-next.bundle --all`。新文件另取名字，保留原始备份。
