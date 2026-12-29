# 开发交接 · 从这里继续

**交接基线**　2026-12-29，5.0.0-alpha.2。第一阶段已经有可运行代码。建议先用现有示例做验收，再增加独立场景物件。仓库默认分支 `main`，后续以 `mosongyuanlp/Fit-Studio` 主分支的实际提交为准。个人备份是打包当时的快照。

## 从公开仓库接手

```sh
git clone https://github.com/mosongyuanlp/Fit-Studio.git
cd Fit-Studio
git log -3 --oneline
node scripts/check.mjs
```

双击根目录的 `Start_Here.html` 打开双人示例。GitHub 版本包含全部 V5 运行素材。只使用编辑器时不需要 Node。开发时认准 `package.json` 所在目录，记录提交号与测试基线。阅读 [进度](PROGRESS.md)、[技术交底](ARCHITECTURE.md) 和 [素材清单](../assets/README.md)。授权详见 [MIT 许可](../LICENSE)。

## 本轮交接

1. 本轮新增根目录离线版、原始 GLB、封面、示例存档和预览图。双人示例通过 `#duo` 打开，颈长对照使用 `#neck`。启动过程只读取内嵌数据。
2. 原始模型在 `assets/models`。程序化模型继续从 `src/actors` 和 `src/equipment` 生成。两份网格及八张封面的内容与原 V5 内嵌包匹配。
3. 新的默认构建命令为 `node scripts/build.mjs`。更新发布文件运行 `node scripts/check.mjs --refresh`，再用 `node scripts/check.mjs --verify` 检查。自定义素材包只用于自定义构建。
4. 新成员从 GitHub 的 main 分支继续。历史个人开发包可以保留作备份。旧包的本地 Git 提交与公开提交编号不同，已有改动先备份，再迁移到新的克隆中。
5. 注意桌面真机性能、个人库持久化、真实下载行为仍需按 [测试清单](TESTING.md) 手动复核。Windows 与 Ubuntu 的自动检查不能覆盖所有显卡和浏览器配置。

## 下一张开发任务卡

**P1-08**　先做 [桌面验收](TESTING.md)，记录实际系统与浏览器版本。若只能运行 Node，继续开发独立逻辑，把真实浏览器验收留在进度表。

**P2-01**　用一个独立箱子验证世界物件。建议做可单独提交的最小改动。

1. 先写测试。旧 `fit5/version 1` 载入后没有物件。新增箱子，移动人物不能拖动箱子。它可独立平移、旋转、隐藏、删除和撤销。保存后恢复。
2. 在 `src/project` 设计 `objects` 集合。每件物件记录独立 ID、类型、变换和资源引用。保留 v1 迁移，禁止把箱子塞进 `actors[0].state.extras`。
3. 复用 `src/geometry/mesh.js` 的图元，单独构建世界图层。`session.layers` 目前假定每层有角色。先按类型区分人物和道具，再接入相机包围盒、渲染与场景导出。
4. 在 `editor/cast.js` 同级增加物件面板。先用 XYZ 和旋转数值输入，之后再扩拖动。沿用历史机制。整场 GLB 里箱子应在独立根节点，不含人物蒙皮。
5. 验收双人一箱的保存、重新打开、撤销、PNG 和 Blender 导入。移动或删除任一人物，箱子仍停在原处。修改格式文档和示例。

## 可复制给其他 AI 的说明

```text
请接手 Fit Studio V5，一个本地运行的 3D 创意参考工作台。我会提供源码 ZIP 或 Git 仓库。
先读 README.md、AGENTS.md、docs/HANDOFF.md、docs/PROGRESS.md 和 docs/FORMAT.md。
在含 package.json 的目录运行 node scripts/check.mjs，先记录未修改基线。
本次任务为 P2-01，按交接文档实现一个可独立摆放的箱子。若我给了新任务，以新任务为准。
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
