# 开发交接 · 从这里继续

**交接基线**　2026-12-29，5.0.0-alpha.1。第一阶段已经有可运行代码。建议先用现有示例做验收，再增加独立场景物件。仓库默认分支 `main`，后续以 `mosongyuanlp/Fit-Studio` 主分支的实际提交为准。个人备份是打包当时的快照。

## 从公开仓库接手

```sh
git clone https://github.com/mosongyuanlp/Fit-Studio.git
cd Fit-Studio
git log -3 --oneline
node scripts/check.mjs
```

打开 `dist/FitStudio_V5_Core.html`，载入 `examples/Two_Characters.fit.json`。记录实际提交号与测试结果。项目采用 [MIT 许可](../LICENSE)。后续工作从下方任务卡开始，无需个人模型。已有个人开发包的用户可以继续使用包内素材，修改代码时按主分支校对版本。

## 从个人开发包接手

1. 解压 `FitStudio_V5_Developer.zip`，先打开 `Start_Here.html` 选择工作入口。`fit-studio` 是可以直接编辑的代码快照。`private/local.json` 只给本人留用。顶层 HTML 是已构建备份。`FitStudio.bundle` 保存本期 Git 历史。
2. 没有开发工具时，先双击顶层 `FitStudio_V5.html`。载入 `fit-studio/examples/Two_Characters.fit.json`。转动人物、调颈长，再另存 JSON。纯手工摆姿无需账号和额度。
3. 有 Node 20+ 时，进入 `fit-studio`，运行 `node scripts/check.mjs`。预期核心测试 14 项通过。个人包运行 `node scripts/check.mjs --pack ../private/local.json`，还会重跑 3 项界面测试。
4. 打开 `dist` 下刚生成的文件。先看 [进度](PROGRESS.md) 和 [技术交底](ARCHITECTURE.md)。准备跟练时照 [腰包示例](EXTENDING.md) 改一个文件，再加测试。
5. 记录变更前的测试结果。旧版存档先复制一份。若在没有 Git 的电脑上，复制完整源码目录留作回退点。

## 想保留提交历史

从解压后的开发包顶层运行下列命令。生成的新目录 `studio-history` 与快照目录独立，后续选其中一个作为唯一工作目录。只有打算从 bundle 恢复时才做这一步。快照 ZIP 不含隐藏的 `.git`。

```sh
git clone FitStudio.bundle studio-history
cd studio-history
git status --short
git log -3 --oneline
git bundle verify ../FitStudio.bundle
node scripts/check.mjs
```

克隆产生的 origin 指向本地 bundle。源快照与克隆版不要交替修改。已在快照中改过时先保存差异，再将变更迁入克隆版。以后重建个人版时仍使用 `--pack ../private/local.json`。没有 bundle 的用户可直接编辑源码包，或在解压的源码内运行 `git init -b main` 启用新的历史。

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
保留离线构建、V4 与 fit5 旧项目兼容、独立人物骨骼、挂件与相机存档、无素材包可运行的特性。
只修改源文件，补测试与迁移。不得把私人素材、密钥或个人项目写入公开仓库。未经指定不发布。
执行完整检查。无法实际验证的项目单独列明。更新交接、进度、更新记录、格式与手册。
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
