# 测试与排错

## 一键验证

```sh
node scripts/check.mjs
```

命令按顺序构建核心版、生成手册、执行 `tests/*.test.mjs`。默认一次执行一组测试以降低高面数网格同时占用的内存。以进程退出码 0 和 `All checks passed.` 为准。个人包可再加 `--pack ../private/local.json`。

| 测试 | 主要断言 |
| --- | --- |
| document.test.mjs | V4 原长、带相机的往返、编号和人数、资源复用、错误项目隔离 |
| geometry.test.mjs | 颈部环顺序、头部刚性、装备联动、站高、后背不随胸围膨胀、两人互不污染 |
| export.test.mjs | GLB 文件结构、索引、有限数、骨架分离、横向距离、导出后层级不变 |
| ui.test.mjs | 实际打包脚本的控件事件、历史、角色、搭配、挂件和保存动作 |

UI 测试以 Node VM 和模拟 DOM / WebGL 接口运行。它能捕获接线错误，不能验证真实浏览器布局、驱动、文件下载权限和 IndexedDB 持久化。此版本关联的手动检查项见下文。

## 本机自检页

检查脚本生成 `dist/Browser_Check.html`，开发包顶层也有一份。在真实浏览器中双击它。页面用临时场景测试启动、着色器编译、颈长与撤销、双人图层、画布像素、PNG 编码和项目重载。绿色表示上述检查通过，红色标出第一处异常。它不上传文件，也不替换你的项目。日常编辑请打开正常 HTML。

个人开发包还包含 23 份 V4 旧样例。要单独重复迁移检查，在 `fit-studio` 目录执行下列命令。该命令只读取旧样例。

```sh
node scripts/check-v4.mjs ../private/v4 ../private/local.json
```

## 浏览器验收清单

1. 断网，用 Chrome 或 Edge 直接打开核心 HTML 和个人 HTML。两者应能旋转、缩放、拖动，控制台没有异常。试 1366×768 与窄屏，检查侧栏能完整滚动。
2. 载入 `Neck_Study.fit.json`。三人的颈长按 0、−12、−24 排列。换头套与面罩，在两端极值检查颈部、头发、面罩、背架与软管。撤销后应恢复。
3. 载入 `Two_Characters.fit.json`。两人改变方向、交换位置、改一人发型并复制到四人。第五人按钮应不可用。删除一个再撤销。切回场景检查其他人不变。
4. 在挂件页加对讲机，收藏到个人库。保存项目和个人库。关闭重开，分别导入，确认能再次装配。试一个错误 JSON，原项目应留在画布。
5. 导出 PNG、带骨骼与静态 GLB、单人 OBJ。确认图片和当前构图一致，GLB 用米，OBJ 用毫米。不同浏览器要分别记录结果。

## 用 Blender 检验骨骼

需要本机已经安装 Blender 并能执行 `blender`。本期验证使用 4.3.2。命令创建独立后台进程，检查示例的两个头部。输出文件已存在时请换新文件名。

```sh
node scripts/build.mjs
node scripts/export.mjs examples/Two_Characters.fit.json dist/rig-test.glb
blender -b --factory-startup --python-exit-code 1 --python scripts/blender_check.py -- dist/rig-test.glb
```

期待 `PASS: two independent heads`。脚本把每个 Neck 骨旋转 0.21 弧度，被选头部应移动超过 1 mm，另一人的采样点应保持在 0.01 mm 以内。此脚本专用于内置双人示例的带骨骼版。手动检查时再看肩带、头带、软管、透明镜片和手持物件。

## 常见问题

| 症状 | 先做什么 | 再检查哪里 |
| --- | --- | --- |
| 打开后空白 | 下载到本机，开启 WebGL 2 与硬件加速，检查 F12 控制台第一条错误 | main 与 render/webgl |
| 改了源码无变化 | 再构建，查看打开的是顶层备份还是 dist 新版，刷新 | scripts/build.mjs |
| 找不到 local.json | 核心版去掉 --pack，个人版检查同级 private 文件夹 | extensions/local-pack |
| 模型太小或太大 | 核对 GLB 米与 OBJ 毫米，调整挂件单位 | io/mesh-reader |
| 颈长改完镜框错位 | 恢复面罩偏移，检查头部和背架是否混用父节点 | actors/neck、geometry/assemble |
| 另一人一起变化 | 查看状态是不是深复制，缓存是不是按 ID 区分 | project/document、session、actors/cache |
| 保存后字段丢失 | 同时检查默认值、编码、恢复白名单与版本迁移 | project/actor-codec |
| 缓慢或内存过高 | 先存项目，减少挂件面数或角色数，重开再试 | session、render/upload |
| 个人库消失 | 切回原浏览器与路径，导入之前的库备份 | editor/shelf |

## 报错最小记录

记录软件版本、操作系统、浏览器及版本、核心版或个人版、示例名、操作步骤、预期、实际、第一条异常、测试命令和退出码。提供去掉私人资源的最小样本。修改后应先让同一用例通过，再跑全量检查。
