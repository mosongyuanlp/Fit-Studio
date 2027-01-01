# 测试与排错

## AGA DIVATOR 全面罩与 Hunter 雨靴

DIVATOR 回归包含男女角色不戴头套时的中分长发、偏分微卷、齐颌波波头、高马尾和盘发。转动颈部后检查各条头带和后脑固定片与发束的交点。新增版型时也要在背面和侧面观察带扣方向与顶带转弯。要核对内置参数和默认色，运行 `node scripts/gear.mjs check assets/equipment/mask.divator.fitgear.json`。

构建后运行 `node --test tests/hunter.test.mjs`。从 `#hunter` 试五种颜色及自选色，确认仅橡胶与衬里随色板变化。移动脚踝后检查鞋底保持形状，前标和扣带留在小腿。单件 GLB 只含左右靴，带骨骼的人物 GLB 中鞋面权重归同侧脚与膝。窄屏应同时看清双靴、特写按钮、预设色与鞋靴取色器。

先运行 `node scripts/build.mjs` 和 `node --test tests/divator.test.mjs tests/workwear.test.mjs`。从启动页打开 `#divator`，改面裙与镜框颜色，检查呼吸阀特写、BCD 软管、撤销和另存重开。打开 `#hunter`，确认已穿雨靴并显示配色条，点另一档颜色后画面变化，撤销回到原色。`scripts/browser-ci.mjs` 会改 DIVATOR 两处颜色并比较 PNG；`scripts/desktop-check.mjs` 会打开雨靴示例并换色撤销。

## 两款防毒面具

先运行 `node scripts/build.mjs` 和 `node --test tests/gas-mask.test.mjs`。从启动页分别打开 `#mcu2p`、`#millennium`，查看正面、侧面、背面与空侧口。改变三色、切换滤罐侧、隐藏头带，检查撤销、重做、另存重开和单件 GLB。再换回 Promask 检查原配色。浏览器脚本逐项比较三处改色前后的 PNG，检查恢复原色与滤罐显隐。

从侧后方检查长发、波浪发和波波头，下颌带在耳后应连续可见。戴上头套后复核头带是否收回。为两个角色试戴同一款面具，只改第一人的色板，核对第二人的配色和头带不变。

## Alpha 29 避让叠加预览

先执行 `node scripts/build.mjs`，再执行 `node --test --test-concurrency=1 tests/scene-fit.test.mjs`。

1. 打开「找回台座里的设备箱」。检查后应同时看到原位箱子和半透明拟移动轮廓。切换要移动的对象，轮廓跟着换。关掉预览后轮廓消失，项目坐标不变。
2. 点「采纳移动」后只改选中物件，复查清空，预览轮廓消失。撤销、重做和另存重开仍有效。
3. 出图和互穿检查不读取预览轮廓。桌面脚本在 clearance 示例中核对预览开关和采纳。

## Alpha 28 体型参数建议

先执行 `node scripts/build.mjs`，再执行 `node --test --test-concurrency=1 tests/figure-advisor.test.mjs tests/look-advisor.test.mjs`。

1. 打开「试试体型参数建议」，确认左右图不同。取消肩宽、只采纳身高。未固定的肩宽应按联动重算，该项保持未固定。撤销、重做和另存重开。
2. 试“体重减4，腰围减小”。先固定胸围再改身高，胸围应保持不变。写“改成男性”应拒绝。
3. 桌面脚本检查四种宽度下的建议窗，并实际取消肩宽、采纳和撤销。真实本机模型推理仍需另测。单张图的尺寸估计不能记成实测。

## Alpha 27 发型与配色建议

先执行 `node scripts/build.mjs`，再执行 `node --test --test-concurrency=1 tests/look-advisor.test.mjs tests/pose-advisor.test.mjs`。

1. 打开「试试发型与配色建议」，确认左右图不同。改成高马尾并取消发色，采纳后只改发型。撤销、重做和另存重开。
2. 试“短碎发，雨靴猎绿，上装藏蓝”。未戴手套时写“手套黑色”应拒绝。无发时改发色应拒绝。头套人物不能改发长，但可改头套色。
3. 桌面脚本检查四种宽度下的建议窗，并实际取消发色、采纳和撤销。真实本机模型推理仍需在已安装模型的设备上另测。

## Alpha 26 AI 文字摆姿

先执行 `node scripts/build.mjs`，再执行 `node --test --test-concurrency=1 tests/pose-advisor.test.mjs tests/pose-tools.test.mjs tests/proposals.test.mjs`。

1. 打开「试试 AI 文字摆姿」，确认左右图不同。取消头颈，幅度调到 50%，切换正面和右视。确认左腕侧摆为 8°，头颈不变。采纳、一步撤销、重做和另存重开。多人物场景中检查其他人、持握、挂件和机位保持原样。
2. 试“半蹲，双臂前伸，向左看30度”，再试“抬头，低头”和“不要举起右手”。冲突和不支持的短语必须提示并禁止采纳。手动模式先粘贴旧编号，再校验新 JSON。核对多余字段、重复关节、非数值和越界值被拒绝。
3. 桌面脚本在四种宽度检查摆姿窗，记录本机模型可用状态。用浏览器实际解码 1200 × 800 的 PNG，检查 768 × 512 的缩略图和同意开关。用模拟模型验证未授权零调用、授权后提交画布、移除即失效。另在模型已安装的设备上实测纯文字、中文、纯图、图文组合、停止和退出，记录支持的语言与姿势准确度。模拟通过不能代替真实推理验证。

## Alpha 25 同处多部位、完全包裹与独立物件避让

先执行 `node scripts/build.mjs`，再执行 `node --test --test-concurrency=1 tests/scene-fit.test.mjs tests/fit-check.test.mjs tests/carry.test.mjs tests/staging.test.mjs tests/interaction.test.mjs`。

1. 打开「检查手腕互穿」。应只有一处，左手、左前臂和设备箱各计一次。切换「同一处」应更新红圈和原始节点，选左前臂后再放宽到设备箱应保留左前臂。返回原视角后检查历史为空。吸附还原箱子并重查，应只剩左手。撤销后重查恢复两种组合。
2. 打开「找回台座里的设备箱」。核对包裹提示。切换目标时坐标和历史不变，选设备箱并采纳后 Z 增加 377 mm，复查结果清空。撤销并重查，重做并重开，新坐标应保留。若手工挪动物件，旧建议应失效。
3. 检查同一体素内不同组合、同名物件、倒序图层、反向三角面、开口网格、长凳下空隙、避开第三个物件、坐标上限、无可用方向和手持物件。桌面脚本在 320、390、900 和 1366 像素宽度下检查新面板，并实际切换组合、移动、撤销和重做。

## Alpha 24 互穿部位与筛选

先执行 `node scripts/build.mjs`，再执行 `node --test --test-concurrency=1 tests/scene-fit.test.mjs tests/fit-check.test.mjs tests/carry.test.mjs tests/staging.test.mjs`。覆盖网格边界上的交点归属、左右和装备名称、本地挂件、未知节点、同类型物件、忽略贴合、改名与撤销后的结果清理。

1. 从「双人摆姿示例」检查，预期「右大腿 1」「左大腿 1」「长凳 2」。单选每条腿定位时无同组小圈。选长凳后恢复两处，当前交点不跳变。展开名称核对节点。返回原视角应完整恢复机位。
2. 从「双人交接示例」检查，预期「左手 × 设备箱」。按预选目标吸附到搭档右手，重新检查。「手持道具」应只见搭档右手，「人物与物件」应只见原持有者左手。撤销交接后重新检查，只剩原持有者左手。所有检查与定位均不占撤销步骤。
3. `scripts/desktop-check.mjs` 还在 320、390、900 和 1366 像素宽度下检查筛选栏与展开详情是否溢出。窄屏模拟不代表实体触控验收。

## Alpha 23 装备出图检查与交接复核

先执行 `node scripts/build.mjs`，再执行 `node --test --test-concurrency=1 tests/occlusion.test.mjs tests/composition.test.mjs tests/pose-tools.test.mjs tests/scene-fit.test.mjs tests/director.test.mjs tests/light-advisor.test.mjs`。新增覆盖旧投影偏移、图纸上传次数、轮廓为空或贴边、分张和方向变化、重复方向、显卡读回异常、图鉴去重、跨页尺寸及取消后旧任务不能回写。

从启动页进入构图示例。切换四个机位，打开「PNG 出图」，把长边设为 640。选单件面罩，查看透视尺寸，把三视图的右视换为俯视。选「装备图鉴 → 整场」应看到进度和两页 13 件结果。下载的 ZIP 含 `equipment.json`、437 × 640 和 640 × 616 两张 PNG。中途关闭或切到 JSON 清单后不应出现旧提示。Chrome 和 Edge 的 `desktop-check.mjs` 还实际点击「镜像套用」，核对 15 个关节、接口侧与一步撤销。

## Alpha 22 出图遮挡提示扩展

执行 `node scripts/build.mjs` 和 `node --test --test-concurrency=1 tests/occlusion.test.mjs tests/composition.test.mjs`。覆盖深度图与分区图仍显示当前机位提示、三视图按孤立正交相机列出三个方向、人物卡列出基础体型与当前穿戴各三向、裁切方向告警、清单隐藏，以及 `triptychPlan` / `cardPlan` 与导出共用相机。

从「构图与出图示例」进入「PNG 出图」，分别选线性深度图、人物三视图和人物设定卡，确认下方出现「出图遮挡提示」且项目与当前相机不变。改三视图方向或人物版本后提示应重算。切到装备清单应隐藏。Chrome 与 Edge 的 desktop-check 会验证三视图、人物卡、清单隐藏，以及回到当前机位后提示恢复。

## Alpha 20 姿势镜像与复制

执行 `node scripts/build.mjs` 和 `node --test --test-concurrency=1 tests/pose-tools.test.mjs`。覆盖左右互换与 y/z 取反、对称预设不变、非对称预设翻转、手侧预设互为镜像、自定义角度先合并再镜像、镜像两次还原；真实骨架验证镜像后每个关节世界坐标等于对侧原坐标沿 x 取反；界面契约验证镜像与复制的提示、一步撤销、单人禁用提示、复制为深拷贝以及存档仍只含原有字段。

在「姿势」页选「迈步」后点「镜像左右」，左右手脚本应互换，再点一次回到原姿势；复制人物后点「复制姿势给其他人」，另一人的关节应与当前一致，撤销一次还原。Chrome 与 Edge 的 desktop-check 会在双人摆姿示例中验证镜像、复制与各自的一步撤销。

## Alpha 19 场景互穿检查

执行 `node scripts/build.mjs` 和 `node --test --test-concurrency=1 tests/scene-fit.test.mjs tests/fit-check.test.mjs`。覆盖合成体块的世界变换、层对与部件对、四种类型（人物互穿 / 手持道具 / 人物与物件 / 物件之间）、浅层贴合与忽略选项；内置 Staging / Carry / Two_Characters 示例的真实互穿；界面契约（检查、报告、定位居中、逐处切换、类型与贴合筛选、场景变化过期、清除、不写历史）。

从「双人摆姿示例」进入「场景 → 场景互穿检查」点「检查互穿」，应列出「呼吸器使用者 × 整备长凳」两处大腿与凳面的互穿；点「定位互穿点」镜头移到交点，把长凳移开后结果应提示「场景或姿势已变，请重新检查。」。Chrome 与 Edge 的 desktop-check 会验证检查、定位、类型筛选（只列出有结果的类型）与过期提示；本机实测示例扫描约 60 ms。

## Alpha 18 出图遮挡提示

执行 `node scripts/build.mjs` 和 `node --test --test-concurrency=1 tests/occlusion.test.mjs tests/director.test.mjs tests/composition.test.mjs`。新增出图规则（被挡一律提示、单人只看面部出框、整场另看人物与手持出框、样本过小忽略）与出图面板契约（打开即检查、相机拖动不计算而停止后更新、单人 / 整场两种范围、非渲染模式隐藏、关闭清理、无像素或显卡失败时不泄漏工作室）。

从「构图与出图示例」进入「PNG 出图」，选「当前机位 · PNG」查看下方「出图遮挡提示」。转动相机让一人挡在另一人前面并停手，提示应更新并写明来源。alpha.22 起切到三视图或人物卡仍显示提示，切到清单才隐藏。Chrome 与 Edge 的 desktop-check 在四人场景后验证整场 / 单人范围、模式切换与关闭清理。Chrome 实测双人场景单次检查约 50–65 ms。

## Alpha 17 构图遮挡检查

执行 `node scripts/build.mjs` 和 `node --test --test-concurrency=1 tests/occlusion.test.mjs tests/director.test.mjs tests/light-advisor.test.mjs`。覆盖分区编码（人物 / 头部 / 面罩 / 手持 / 三类遮挡源）、逐像素对比与两倍标准差容差、按机位意图的关注部位、角度试算的改进门槛与俯仰边界、宽画幅换算的眼点和透视除数不变、导演台徽标 / 面板 / 拖动与松开 / 采用建议 / 过期与关闭清理。

从「试试构图建议」进入：四个缩略图下方应有遮挡徽标，选中候选后下方列出各部位比例。把水平角拖到 90° 让搭档挡在救援员前面，松开后应出现「被另一人物遮挡」与「采用建议角度」；点击后角度变化且主体恢复可见，项目和相机不变。切到「当前机位」面板应隐藏。Chrome 与 Edge 的 desktop-check 还会在四人复制场景中把一人放到特写镜头与主角之间，验证报告、建议、采纳与一步撤销；四人场景打开导演台约 0.35–0.40 s。

## Alpha 16 离线试光

执行 `node scripts/build.mjs` 和 `node --test --test-concurrency=1 tests/light-advisor.test.mjs tests/lighting-dof.test.mjs tests/director.test.mjs`。检查分区筛选、镜片样本门槛、材质、多人、两档试拍、相机与世界坐标转换、16 种灯组组合、零强度、取消、过期及导出中途切换。

从「试试智能布光」进入。滑动对照，展开灯位图，检查四个候选和镜片高亮读数。改成冷暖对照，取消主光、勾选保留原灯色，调整强度并采纳。主光和灯色应与原值相同，撤销应恢复项目和相机。导出 PNG 不应更改项目。Chrome 与 Edge 的 desktop-check 会验证四档布局、镜片高亮下降、实际 PNG 尺寸、逐组采纳与撤销，browser-ci 另验原有渲染通道。

## Alpha 15 摄影机位与构图建议

执行 `node scripts/build.mjs` 和 `node --test --test-concurrency=1 tests/director.test.mjs tests/composition.test.mjs tests/asset-gc.test.mjs`。覆盖所有固定画幅和内置焦距、左右三分构图、四人站位、背架与持物分支、对照取消、GPU 错误、容量不足、过期拒绝、单张和批量撤销及存档重开。

从启动页进入构图示例，轮流点四张缩略图，选择面罩特写，调整构图重心并在当前画面与建议之间切换。关闭应不影响项目。再次进入后导出分镜，检查四格 PNG 的画面、角度、焦距和画幅。再保存整组并撤销。两种浏览器的 desktop-check 会验证四种窗口宽度、实际下载的分镜 PNG 尺寸及整组采纳后的相机恢复。

## Alpha 14 装备搭配

执行 `node scripts/build.mjs` 和 `node --test --test-concurrency=1 tests/outfits.test.mjs tests/proposals.test.mjs`。核对九个预设、当前穿戴匹配、个人库、未知项、管线冲突、超限拒绝、过期、取消、部分采纳、撤销和存档。

从开始页进入搭配示例，取消面罩，确认禁止采纳。点击「补齐配套」，切换头肩、背面，确认两幅图同步。再取消手套并更换鞋靴，采纳后只影响选中人物，撤销一步还原。打开个人库有挂件的项目，试穿后按 Esc，原人物、资源和历史应保持不变。Chrome 和 Edge 的 desktop-check 还会检查两种建议窗口的四档宽度、对照图差异与实际采纳流程。

## Alpha 13 交接与本地建议

先执行 `node scripts/build.mjs`，再运行 `node --test --test-concurrency=1 tests/handoff-12.test.mjs tests/proposals.test.mjs`。检查慢速导入期间切换角色和重开、批量撤销、手套与裤管实际交叉、请求过期、错误字段、取消和超时。

打开本地建议示例。分别选择两项、一项和零项，核对左右预览图和采纳按钮。将 JSON 的 after 改成 999，确认旧预览不能继续采纳。取消后项目和相机不变。重新生成，仅采纳颈长，确认发际保持原值，撤销一次即还原。检查 320、390、900 和 1366 像素四种窗口宽度。

## P2-05 发型微调与检查

1. 启动页打开「发型微调示例」。验证 13 个长发点，拖鬓发中段和发尾，侧视、后视、转头及变焦后再拖。按住 Shift 慢调。一次拖动只撤销一次。试高马尾与盘发，复位此点、全部点和整区，检查彼此独立。
2. 恢复穿戴，检查穿插。筛选并定位，转动视角看红圈。改姿势、装束、控制点或切换人物后，旧结果应清空。检查头套、无发、无装备、仅人物、仅装备四种以上边界情况。
3. 重开项目后比对控制点和发束形状。检查静态和骨骼 GLB、透明 PNG、控制点和红圈均不进入导出。用两位人物不同发型验证缓存隔离。真实触屏和高 DPI 设备仍需手动验证。

## 构图与装备文件专项

1. 命令行先执行 `node scripts/check.mjs --verify`。另可用 `node scripts/gear.mjs check examples/gear/extra.beltPouch.fitgear.json` 检查 576 面的腰包。静态包的格式、单位、损坏输入、全部穿戴归属、机位与地面测试在 tests/gear.test.mjs 和 tests/composition.test.mjs。
2. 安装 Chrome 的机器运行 `node scripts/browser-ci.mjs`。可用 CHROME_BIN 指定浏览器。脚本在临时目录打开离线版，检查真实 WebGL、PNG 签名、透明像素、地面差异、人物卡与单件图，并比较出图前后状态。CI 使用软件渲染。Node 模拟画布测试不可替代这一步。
3. 手动打开构图示例。以 4:5 和 16:9 各输出一张图，切换机位和人物后重开，检查标尺、中文、三分线隐藏及透明边缘。把地面抬高 100 mm，选择一个角色落地，撤销后确认另一人的位置没变。导出含地面与不含地面两份 GLB。
4. 装上腰包和四件内置挂件，复制角色后修改其中一人的挂点。导出整场图鉴，检查分页、去重、uses 与隐藏项。用两种尺寸确认小字可读，高分辨率显存不足时降低长边。检查下载的 ZIP 解压目录和 PNG 实际像素。
5. 修改或新增装备时检查「装备库 → 单件装备」的预览，再用独立 GLB 与已穿戴单件图对照。单独导入带软管的静态 GLB 不会恢复参数化弯曲。

## 一键验证

```sh
node scripts/check.mjs
```

命令构建完整工作台、轻量版、自检页和手册，顺序运行全部自动测试及 23 个旧版样例检查。以进程退出码 0 和 `All checks passed.` 为准。使用 `--verify` 还会验证根目录成品与在干净环境构建的三个 HTML 完全相同。变更后可用 `--refresh` 更新公开运行版。

| 测试 | 主要断言 |
| --- | --- |
| distribution.test.mjs | 原始 GLB、八张封面、单文件离线场景、双人独立骨骼示例与实际导出结构 |
| document.test.mjs | V4 原长、带相机的往返、编号和人数、资源复用、错误项目隔离 |
| geometry.test.mjs | 颈部环顺序、头部刚性、装备联动、站高、后背不随胸围膨胀、两人互不污染 |
| export.test.mjs | GLB 文件结构、索引、有限数、骨架分离、横向距离、导出后层级不变 |
| ui.test.mjs | 实际打包脚本的控件事件、历史、角色、搭配、挂件和保存动作 |
| carry.test.mjs | 原位交接、吸附、挂点迁移、俯视拖动、握姿、删除与两种 GLB 世界矩阵 |
| interaction.test.mjs | 同帧连续移动、松手恢复、触点切换、点选不入历史、渲染缓存与待绘制姿势出图 |

UI 测试以 Node VM 和模拟 DOM / WebGL 接口运行。它能捕获接线错误，不能验证真实浏览器布局、驱动、文件下载权限和 IndexedDB 持久化。此版本关联的手动检查项见下文。

## 独立 Chrome 检查

Ubuntu 持续集成额外运行 `node scripts/browser-ci.mjs`。它在临时目录内单独打开完整编辑器副本，检查双人示例、两种潜水模型、WebGL 画面像素和编辑撤销。此脚本固定使用 SwiftShader 软件渲染，不用它推断硬件性能。

## P1-08 · 桌面浏览器自动化

`node scripts/desktop-check.mjs` 使用已安装的 Chrome 或 Edge，在临时目录内启动独立无头浏览器，使用匿名管道且不开放调试端口。默认测试根目录完整版与同目录的 `Browser_Check.html`，可设置 `STUDIO_HTML` 指向 `dist/FitStudio_V5.html` 测试候选版。先生成完整工作台与自检页，关闭高负荷应用，分别运行两个浏览器，不要同时跑性能测试。

```powershell
$env:CHROME_BIN = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
node scripts/desktop-check.mjs
$env:CHROME_BIN = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
node scripts/desktop-check.mjs
```

- 先看浏览器版本和 WebGL 渲染器名字。若显示 SwiftShader、软件渲染器或未公开，不得登记为已验证独立显卡。记录窗口、设备像素比、三角面数与景深设置。
- 在完整版双人示例各复制一人，检查四个独立引擎和第五人限制。完整与提速两档以相同角度交替绘制，各统计 8 个预热后的样本。每次读回一个像素等待 GPU，输出中位数与最大耗时，不用固定帧率门槛。再模拟像素比 2、景深 85 重测。
- 验证四档视口下场景、摄影机位、灯光背景和出图面板横向溢出与页脚可达性。模拟三指干扰、缩放转单指、关节与发束拖动、俯视移动、删除撤销。相同机位在低分辨率预览期间和恢复后的 PNG 必须一致。
- 实际下载到临时目录后读取四人项目、PNG、骨骼与静态 GLB、OBJ/MTL ZIP 和个人库。重启同一临时配置，验证 IndexedDB、库导入去重与重新穿戴、项目重开及坏档保护。逐个启动八个离线示例，再运行自检页。退出后清理临时配置和下载物。

## 本机自检页

双击 `Browser_Check.html`。自动检查启动、着色器编译、颈长与撤销、双人图层、画布像素、PNG 编码和项目重载。「测试四人预览」使用轻量模型，测试期间保持标签页可见。自检页不打开个人库，不上传数据，也不替换工作台项目。

「触屏检查」需要手指在画布上单指旋转、双指张合和拖动关节。查看实际动作结果后点「查看报告」。普通鼠标与脚本合成指针不能完成这三项。还需人工复核高 DPI 系统缩放、细调时的触点遮挡、正常桌面窗口下的下载提示与持久化权限。

仓库内包含 23 份 V4 旧样例。要单独重复迁移检查，在项目根目录执行下列命令。该命令只读取旧样例。

```sh
node scripts/check-v4.mjs
```

## 浏览器验收清单

1. 断网，用 Chrome 或 Edge 直接打开 `Start_Here.html` 的八个示例和 `FitStudio_V5.html`。它们应能旋转、缩放、拖动，控制台没有异常。试 1366×768 与窄屏，检查侧栏能完整滚动。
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
| 找不到 local.json | 去掉 --pack 改用内置素材，确认 assets 目录齐全 | scripts/assets.mjs |
| 模型太小或太大 | 核对 GLB 米与 OBJ 毫米，调整挂件单位 | io/mesh-reader |
| 颈长改完镜框错位 | 恢复面罩偏移，检查头部和背架是否混用父节点 | actors/neck、geometry/assemble |
| 另一人一起变化 | 查看状态是不是深复制，缓存是不是按 ID 区分 | project/document、session、actors/cache |
| 保存后字段丢失 | 同时检查默认值、编码、恢复白名单与版本迁移 | project/actor-codec |
| 缓慢或内存过高 | 先存项目，减少挂件面数或角色数，重开再试 | session、render/upload |
| 个人库消失 | 切回原浏览器与路径，导入之前的库备份 | editor/shelf |

## 报错最小记录

记录软件版本、操作系统、浏览器及版本、完整版或自定义版、示例名、操作步骤、预期、实际、第一条异常、测试命令和退出码。提供去掉私人资源的最小样本。修改后应先让同一用例通过，再跑全量检查。

## alpha.4 摆姿与物件回归

```sh
node scripts/build.mjs
node --test --test-concurrency=1 tests/handles.test.mjs tests/staging.test.mjs
node scripts/export.mjs examples/Staging.fit.json dist/staging-check.glb
blender -b --factory-startup --python-exit-code 1 -P scripts/blender_staging.py -- dist/staging-check.glb
```

输出文件已存在时换一个新名字。Blender 脚本验证两套骨骼、箱子与长凳独立落地、移动骨架后物件没有跟着移动。预期输出含 PASS。默认完整 CI 不要求安装 Blender。

- 在同一个机位下用鼠标与触屏拖肘，检查角度同步、单步撤销、重做。切换侧面和俯视，区分远侧虚线点。用纵向画幅与横滚再次测试。
- 选择另一人并拖动，确认其余人物不变。切换构图应隐藏标记。开关物件显示并比较整场出图，单人图不应受影响。
- 旋转箱子后点落地，改变长凳水平角并分别坐到左右。删除人物后确认物件仍在。另存、重开，检查两个物件的位置、机位和角度。
- Chrome 自动检查使用合成指针事件与真实 WebGL 像素。实际触屏命中、系统下载位置、Windows 11 显卡和多次操作性能仍须人工测试。

## alpha.7 接口回归

1. 打开 `FitStudio_V5.html#promask`，逐个调整四个间距，合拢、撤销、重开。切换左右侧口，检查特写构图和附加挂件位置。试戴、手持调节器后检查软管端点。静态和带骨骼 GLB 均应包含四个独立部件。
2. 双罐半面罩左侧调校后检查右侧不变。切换水肺穿搭，调整一级头、备用二级头和仪表的角度，移动各自软管的侧腰、下弧控制点。关闭供气管检查三条软管同时消失。全面罩的头带开关应同时隐藏下带。
3. 运行 `node --test tests/promask.test.mjs` 前先构建。浏览器脚本另检查分解与合拢的像素、四个特写和备用二级头。

## alpha.6 装备目录回归

1. 打开双人示例，保持长筒雨靴预览展开，切换人物。核对缩略图和尺寸随人更新，单件 GLB 在 Blender 中的宽、高、深与目录整数值相差不超过 0.5 mm。
2. 给全面潜水套装导入自定义头套，核对手套和脚蹼配色。给防化服单独调整头套色，保存重开后复核。导出改色防化靴后，换款再读回下载文件。
3. 加装四件内置挂件，移动挂点。导出装备清单并检查材质、说明、实际挂点。重开后重复。
4. 给男女角色穿涂层雨裤，观察两道反光带是否贴合，屈膝检查随动。切片测试见 `tests/workwear.test.mjs`。

## alpha.5 双人交接回归

```sh
node scripts/build.mjs
node --test --test-concurrency=1 tests/carry.test.mjs tests/staging.test.mjs
node scripts/export.mjs examples/Carry.fit.json dist/carry-check.glb
node scripts/export.mjs examples/Carry.fit.json dist/carry-static-check.glb --static
blender -b --factory-startup --python-exit-code 1 -P scripts/blender_carry.py -- dist/carry-check.glb dist/carry-static-check.glb
```

- 运行 `node scripts/browser-ci.mjs` 前先同步根目录成品。Windows 可用 PowerShell 设置 `$env:CHROME_BIN = 'C:\Program Files\Google\Chrome\Application\chrome.exe'`，也可指向 Edge。脚本比较隐藏箱子前后的整场与单人 PNG 不透明像素数，验证原位换人、吸附、抬肘、重开、放下及撤销。
- 打开 `#carry`，检查接收目标为搭档右手。点「原位交接」后箱子不能跳动，点「吸附拿起」后提手贴到接收人手掌。改变比例、拖动俯视图、转动手腕，检查手指与提手。删除持有人再撤销，确认仍跟随原人物。
- Blender 脚本按「带骨骼、静态」的顺序接收文件。两版对应顶点的世界位置误差须小于 0.01 mm。转动 p2_Hand_R 时箱子漂移须小于 0.01 mm，转动 p1_Hand_L 时至少一个顶点须移动超过 10 mm。静态版的箱子应在世界根级。腰前挂放可另行导出复核，目标骨骼应为对应人物的 Spine。

## alpha.9 资源回收与多处穿插回归

1. 运行 `node scripts/build.mjs` 后执行 `node --test --test-concurrency=1 tests/asset-gc.test.mjs tests/fit-check.test.mjs`。验证同字节网格去重、重载复用、撤销/重做栈保留、历史淘汰回收、多角色共享保护与项目切换回收。
2. 在「发型微调示例」恢复穿戴并点击「检查穿插」，验证「后发 × 上衣」拆分为两侧独立区域（伴随小号圆圈提示）。旋转视角到背面确认主标记切换为虚线遮挡态。勾选「跳过带具与浅层贴合，仅看穿插」确认计数减少且不污染撤销历史。
3. 运行 `node scripts/browser-ci.mjs`（分别指定 Chrome 和 Edge）检查无头 WebGL 2 下的接触过滤、背面遮挡态与重做分支网格回收。

## alpha.10 建筑物件与空间参考通道回归

1. 运行 `node scripts/build.mjs` 后执行 `node --test tests/passes-scenery.test.mjs`。检查背景墙与三级台阶包围盒、倾斜落地、旋转缩放后站阶高度、单步撤销、GLB 根节点与 `fit-camera` v1 字段。
2. 在 Chrome 与 Edge 执行 `node scripts/browser-ci.mjs`：验证 `1_彩图`、`2_线性深度`、`3_分区ID`、`4_轮廓遮罩` 四张 640×480 画布逐像素前景掩码零错位、ID 图零混色（所有像素均精确命中色表或 `#000000`），以及相机旋转 180° 后前后两人深度亮度均值正确反转。

## alpha.11 灯光背景与深度景深回归

1. 运行 `node scripts/build.mjs` 后执行 `node --test tests/lighting-dof.test.mjs`。覆盖旧档缺省、图片格式与尺寸、延迟读入被新请求取代、资源类型隔离、撤销与回收、正交特写和透视读数、景深滑块与机位重开。无机位旧项目应恢复清晰画面。
2. 用 `CHROME_BIN` 分别指定 Chrome 与 Edge 执行 `node scripts/browser-ci.mjs`。默认测根目录成品，开发时可用 `STUDIO_HTML=dist/FitStudio_V5.html` 指向候选版。脚本使用临时浏览器配置和 SwiftShader；`check.mjs --verify` 不包含这一步。
3. 红色主光下前景平均红通道须比绿通道高 40 以上，关掉的补光和轮廓光换色不得影响像素。世界锁光时相机绕转 180°，正背面平均红通道差应超过 18。技术装备图在改灯和切焦后保持相同。
4. 实际解码 PNG、JPEG 和 WebP。检查 PNG 透明区、铺满、完整显示、半透明混色和透明出图。清空重做分支后重开，首张彩图应与保存前相同。只有 PNG 头而缺像素的坏图不得替换当前项目或写入历史。
5. 双人前后相隔 900 mm，虚化设为 85，分别对焦。以无景深时角色内部的平均横向 RGB 梯度为基准，清晰一人的比值须高于 0.85，另一人低于 0.82；交换焦点再验一次。两次的深度、分区 ID、轮廓遮罩均与无景深基线逐字节比较 RGBA。每张画布只读回一次，禁止在逐像素循环内重复读取整张画布。

## alpha.21 复核修复与个人姿势库回归

1. 运行 `node scripts/build.mjs` 后执行 `node --test --test-concurrency=1 tests/occlusion.test.mjs tests/scene-fit.test.mjs tests/pose-tools.test.mjs`，覆盖出框/镜头后方/过小主体/空范围提示、出图遮挡筛选与地面同步、镜像/复制不误改非握持面罩接口侧、导演台快速输入与下拉框时序、互穿定位保留横滚/对焦/景深与返回原视角、同名物件按 ID 分组，以及个人姿势预设库的保存、检索、套用、镜像套用、更新、导入导出与坏档校验。
2. 在 Chrome 与 Edge 分别运行 `node scripts/desktop-check.mjs`（含 `pose` 面板四档视口与预设库流程）、`node scripts/browser-ci.mjs` 及 `node private/Alpha20-Codex-review.mjs` 复测脚本，确认 6 项运行时复现问题全部消失。
