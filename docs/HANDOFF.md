# 开发交接 · 从这里继续

**交接基线**　2026-12-30，5.0.0-alpha.3。基于上游 ebb4d00 的需求文档开发。接手时用 git log 确认当前分支含 `docs/EQUIPMENT_STANDARD.md` 和 `examples/Camera_Study.fit.json`。以当前 Git 提交和测试结果为准。

## 从公开仓库接手

```sh
git clone https://github.com/mosongyuanlp/Fit-Studio.git
cd Fit-Studio
# 若 main 还没有构图示例，执行下一行
git switch feature/v5-composition-gear
git log -3 --oneline
node scripts/check.mjs
```

双击根目录的 `Start_Here.html` 打开双人示例。GitHub 版本包含全部 V5 运行素材。只使用编辑器时不需要 Node。开发时认准 `package.json` 所在目录，记录提交号与测试基线。阅读 [进度](PROGRESS.md)、[技术交底](ARCHITECTURE.md) 和 [素材清单](../assets/README.md)。授权详见 [MIT 许可](../LICENSE)。

## 本轮交接

1. 打开 `Start_Here.html` 的构图示例。用四个预置机位验证切换和「PNG 出图」。只拷贝工作台也能通过 `#shots` 启动同一场景。双人、颈长样例保留原文件。
2. P3-01、P3-02 与 P4-01 至 P4-04 已接入。地面在 `doc.world.ground`，机位在 `doc.shots`。机位应用不写历史。图鉴 ZIP 和清单 JSON 共用 inventory。尺寸、机位、地面与导出方法见 [使用手册](USER_GUIDE.md)。
3. P2-06 在 `assets/equipment` 拆出 40 个条目。先读 [装备模型标准](EQUIPMENT_STANDARD.md)。包校验用 `node scripts/gear.mjs check examples/gear/extra.beltPouch.fitgear.json`。新文件登记用 `node scripts/gear-index.mjs`。旧槽键继续保留。可直接安装静态挂件。全新参数拓扑仍需开发生成器。
4. 推荐 Node.js 22 或 24。修改源码后用 `node scripts/check.mjs --refresh` 和 `node scripts/check.mjs --verify`。CI 在 Linux 使用 Chrome 对实际 PNG 及 WebGL 做检查。Windows 真机下载、触屏、可读性与显卡性能还要按 [桌面检查](TESTING.md) 验收。
5. 跨分支交接时用 `tests/compat.test.mjs` 验证旧版地面、机位、挂件编号与双文件导入。只保留一套新写入格式，迁移边界见 [格式约定](FORMAT.md)。
6. 继续做独立世界物件时沿用 app.stageLayers 和 world。增加物件时要同步更新 WebGL、导出、存档和坏档测试。不要把世界物件拼进角色挂件。

## 下一张开发任务卡

**P1-08**　先做 [桌面验收](TESTING.md)，记录实际系统与浏览器版本。若只能运行 Node，继续开发独立逻辑，把真实浏览器验收留在进度表。

**P2-01**　用一个独立箱子验证世界物件。建议做可单独提交的最小改动。

1. 先写测试。旧 `fit5/version 1` 载入后只补默认地面。新增箱子，移动人物不能拖动箱子。它可独立平移、旋转、隐藏、删除和撤销。保存后恢复。
2. 在 `src/project` 设计 `world.objects` 集合。每件物件记录独立 ID、类型、变换和资源引用。保留 v1 迁移，禁止把箱子塞进 `actors[0].state.extras`。
3. 复用 `src/geometry/mesh.js` 的图元，单独构建世界图层。保持 `session.layers` 专供角色。新增世界物件接入 app.stageLayers、相机包围盒与场景导出。
4. 在 `editor/cast.js` 同级增加物件面板。先用 XYZ 和旋转数值输入，之后再扩拖动。沿用历史机制。整场 GLB 里箱子应在独立根节点，不含人物蒙皮。
5. 验收双人一箱的保存、重新打开、撤销、PNG 和 Blender 导入。移动或删除任一人物，箱子仍停在原处。修改格式文档和示例。

## 未完成与验收重点

- P2-07 关节拖点仍待实现，当前可以用姿势预设与关节角度。屏幕投影需要考虑画门、滚转和透视，使用 render/webgl.js 的 projection 和 camera。
- 复核图鉴的大量挂件压力测试、手套和靴子分件。现有卡片的基础体型保留中性底衣。大幅度旋转时脚部基准和最低接触点可能不同。导出的 PNG 不应改变 live 相机。
- [需求原文](REQUIREMENTS.md) 保留立项时的验收条款。请根据 [进度](PROGRESS.md) 选择未完成内容。

## 可复制给其他 AI 的说明

```text
请接手 Fit Studio V5，一个本地运行的 3D 创意参考工作台。我会提供源码 ZIP 或 Git 仓库。
先读 README.md、AGENTS.md、docs/HANDOFF.md、docs/PROGRESS.md 和 docs/FORMAT.md。
在含 package.json 的目录运行 node scripts/check.mjs，先记录未修改基线。
本次任务为【填写任务和验收目标】。涉及装备时先读 docs/EQUIPMENT_STANDARD.md。涉及构图时先复核四个示例机位。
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
