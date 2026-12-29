# 技术实现方式

## 1　坐标和单位

模型内部是毫米，Y 向上，人物默认朝 +Z。站位栏按 X、Y、Z 排列，输入旋转单位为度。数学函数接收弧度，相机的 yaw、pitch、roll 保存弧度。身高、三围和肩宽用厘米，体重用公斤。`core/math.js` 的 `xf` 表示位置 `p` 和三列向量组成的 `r`。局部点的世界位置用 `at(world(node), point)`。`compose(parent, local)` 先运用子变换，再运用父变换。

GLB 顶点以米写出，`matrix4` 只给平移乘 0.001。OBJ 保留毫米。发现模型位置差千倍时分别检查顶点和根节点平移，不要给整个场景重复乘 0.001。

## 2　颈长变化如何保持头部刚性

`actors/neck.js` 把 V4 中性值定义为 0，新人物取 −12 mm，限制在 −26 至 +24。`u` 为躯干尺寸因子，`headK` 为头部因子，`delta` 为调整量。

```text
collar = -181 * u
jaw    = -81 * headK
ratio  = (jaw - collar + delta) / (jaw - collar)
pivot  = -80 * headK + delta
```

领口以下保持原坐标。下颌以上整体平移 delta。两者间的皮肤截面按 `collar + (y - collar) * ratio` 分配。头套在头部局部空间按高度逐渐抵消位移，领口仍贴近躯干。背架锚定 Spine，面罩锚定 skull。调节器吸附时跟随面罩。手持时遵循手部挂点。

要保持自然站立时的身高，`actors/body.js` 在计算腿长前减去 delta，按大腿 51.5% 与小腿 48.5% 分配，并考虑初始腿倾角。换鞋、抬脚、下蹲、角色整体倾斜时画面包围盒高度仍会改变。默认缩短 12 mm 是可调的审美初值，未从用户照片量取。

## 3　身高、体重与胸围

`autoFigure` 按性别基础值计算身高比和按身高归一的体重比，再用不同指数估计肩宽及三围。`linkFigure` 只覆盖未锁定项。`editFigure` 手动改围度时锁定对应项。`syncAnatomy` 约束允许范围。极端值可能连带改变基础胸廓或骨盆，以保持可构建比例。

`fitSection` 用 128 个截面采样点测周长，最多迭代七次校正基础半径。`body.makeBody` 先生成基础胸廓，再通过 `solve` 求前胸偏移。`frontControl` 在后半截面直接返回原点。臀围用 `rearControl` 调后侧。回归测试固定胸廓和体重，把胸围从 84 调到 100 cm，检查后半区每个顶点。若改变体重或「胸廓调整」，背部也可能随基础骨架变化。衣料厚度会使外表面围度高于基础值。

## 4　角色缓存与站位

`session.layers` 根据文档当前模式选一个人或所有人。多人时开启人体并关闭测量线。体型等参数变化使该角色的状态签名变化。`actors/cache.dress` 额外复用不受姿势变化影响的人体网格。新参数若影响拓扑，加入相应签名。完整上传仍会重建当前可见图层的 GPU 缓冲。

`floorOrigin` 遍历足部与脚蹼的已变换顶点，以最低 Y 为地面。角色站位等于 `position + R × (localPoint − origin)`。`R = Rx × Ry × Rz`。拖动俯视站位只修改图层变换，无需重新生成网格。倾斜以落地点高度为旋转基准，不做二次贴地，需要时手调 Y。

## 5　装备、挂件与软管

`equipment/catalog.js` 定义八个槽与组合，`syncMode` 协调旧版模式。`geometry/assemble.js` 建立 `HEAD_PM` 和 `BACK_SCBA`。`equipment/respirator.js` 生成镜片、格栅、排气阀、接口和头带。`equipment/scba.js` 负责背架与供气部件。`equipment/dive.js` 在完整版中使用仓库的 SAS 和 Sakura 原始网格，在显式选择核心版时使用程序化替代。

软管按端点和控制点生成曲线，实时改动在模型重建时生效。导出后离开编辑器，程序化解算不会跟着运行。头发分区和挂件靠挂点、局部偏移及旋转手调。物体相撞时不会自动弹开。

## 6　导出与验证

`session.exportGLB` 为每个角色创建独立导出引擎，隔离导出时对层级和顶点的操作。`io/export.js` 写单人 GLB，`io/rig.js` 处理骨骼与权重。`io/scene-glb.js` 将自产 GLB 合并，给每个人添加带位置矩阵的根节点和 ID 前缀，重排节点、骨骼、材质、网格、缓冲视图和访问器索引。二进制片段按四字节对齐。

这个合并器只覆盖本项目写出的结构。将来添加贴图或动作轨道时要同步处理 images、textures、samplers、animations 等引用。外部 GLB 挂件先走 `io/mesh-reader.js`。回归检查要求两个角色的关节集合互不重叠，移动一个颈骨时对方头部保持不动。
