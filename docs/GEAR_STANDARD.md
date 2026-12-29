# Fit Studio 装备模型兼容标准 v1.0

本规范给制作新装备的 AI、3D 建模者和工程维护者使用。装备模型用于插画空间参考与碰撞/穿戴观察，不是实际防护装备、潜水装备或呼吸保护器的安全认证模型。新装备优先独立制作、复用现有挂载机制，不修改人物基础骨骼。

## 交付目录

每件装备一个目录，例如 `example.promask_variant`。至少包含一个可独立打开的 `model.glb` 及 `equipment.fitgear.json`。可附 `preview.png`（建议 512 × 512，中性背景）、`source.blend`、多视角参考、来源和授权；离线工作台不执行这些辅助文件。禁止写绝对路径、远程 URL、脚本或私人资料。版本更新保留稳定 id，递增 revision。

## 坐标、单位和原点

- 模型为 GLB 2.0，坐标右手系，Y 向上、+Z 为正前。人物左右以人物自身为准，人物左为 +X。GLB 长度单位为米；工作台内部为毫米，导入时乘 1000。不要把毫米数直接写入 GLB。
- 原点对准实际挂点（例如面镜鼻梁、头套中心、手提箱握把、背架靠背面、调节器连接口）。应用对象旋转和缩放，根节点比例 1。不要把世界坐标位置或角色模型写进装备文件。
- 原点为挂载点时使用不居中导入；工作台会在对应人体挂点放置模型。偏移使用毫米，旋转使用度。装备名和尺寸应可追溯到参考图或实际测量，不能宣称未经测量的真实精度。
- 参考快照与正式装备包不同：工具导出的单件 GLB 原点是包围盒中心，便于独立预览；正式挂载包需重新对齐挂点。

## GLB 技术要求

| 项目 | 规范 |
| --- | --- |
| 容器 | 单文件 .glb，版本 2.0，内嵌 BIN |
| 网格 | 三角形 primitives mode=4，推荐 10k–100k 面，硬上限 520k 三角面、640k 顶点、600 个分块 |
| 文件大小 | 单件 24 MB 以下，推荐尽量小于 8 MB |
| 几何 | 有限数坐标，无空面、重复面及退化面；应用比例/负缩放，法线方向一致 |
| 材质 | PBR baseColorFactor、roughnessFactor、metallicFactor；玻璃/半透明用 alpha，尽量通过材质分组表达 |
| 依赖 | 禁止 Draco、meshopt、sparse accessor、外部缓冲、外链贴图 |
| 骨骼 | 导入器仅支持静态网格；骨骼、动画须烘焙一个静止姿势，贴图/动画暂不保留 |
| 结构 | 可按壳体、镜片、带体、接口、按钮、软管等分对象及材质；语义名称稳定，勿把全部材质合并为一个对象 |

同一角色最多 20 件挂件，去重后资源 48 MB、实例总三角面 130 万，全场资源上限 96 MB。尽量不要达到硬限制；粗模与精模可以独立版本化。

## 装备清单格式

扩展名 `.fitgear.json`，UTF-8 JSON，与 model.glb 一同选择导入。示例：

```json
{
  "format": "fitgear",
  "version": 1,
  "id": "example.radio",
  "revision": 1,
  "label": "胸前对讲机",
  "units": "m",
  "axis": "Y-up,+Z-front",
  "anchor": "Chest",
  "model": {"file": "model.glb"},
  "offsetMm": [0, 0, 0],
  "rotationDeg": [0, 0, 0],
  "scalePercent": 100,
  "dimensionsMm": [54, 180, 35]
}
```

id 为小写 ASCII 标识，3–80 字符，可用数字、点、下划线和连字符。label 为显示名（80 字符以内）；revision 为正整数。model.file 必须匹配一起选择的本地 GLB 文件名。offsetMm 为三轴 ±1200 mm，rotationDeg 各轴 ±180°；scalePercent 为 1–400。dimensionsMm 可省略；提供时按模型 AABB 宽/高/深进行容差检查（10% 或 2 mm）。不能把用户未测得的尺寸伪装为精确值。

## 挂点与兼容

Head / Top / Brow / Eyes / Chin / Socket：头部、头顶、额头、眼前、下颌、面罩侧口。Back / Chest / Belt / Pelvis：背、胸、腰、骨盆。Shoulder_L/R、Wrist_L/R、Hand_L/R、Thigh_L/R、Knee_L/R、Ankle_L/R：左右对称人体挂点。L/R 以人物自身为准。

新设备包 v1 走「挂件」导入：自动使用指定挂点、原点、偏移、旋转、比例，可以通过调校修正，保存后保留 id/revision 和嵌入 GLB。GLB 静态模型不能自动获得原程序化衣物的体型变形、面罩与呼吸配件的联动、软管路径生成能力。若需要原生槽位生成或柔性部件，新增独立程序化条目并实现该生成器，经兼容测试再纳入。不要以静态模型冒充真实贴合。

## 内置装备独立条目

每个已有装备在 `src/equipment/items/` 有独立 JS 条目，包含稳定 id、slot、key、label、source、anchors、compatibility、defaults、selection、thumbnail、version。index.js 仅登记条目，catalog 从该集合生成界面标签与呼吸接口兼容关系。none 是选择项而不是真实网格。程序化衣物仍沿用共享的体型拓扑，条目按照节点/材质选取可独立预览几何；当前模型中某些袖口、裤脚饰条与邻近装备共用材质，因此孤立参考图不等同于重新建模的完整服饰。

内置静态参考网格：运行 `node scripts/export-equipment.mjs`，生成 dist/equipment 中每件装备的独立目录、entry.json、reference.glb。单件 GLB 也可从工作台「单件 GLB」导出当前穿戴尺寸。原始 SAS/Sakura GLB 保留在 assets/models，不改原始资产。

## 制作与验收清单

1. 根据实物多角度参考建立模型，统一坐标与实际尺寸、挂点；不附人物或背景。
2. 导出未压缩 GLB，检查材质、法线、比例和原点；保留独立对象命名与可编辑源文件。
3. 编写 fitgear.json，确认 id 未与已有装备冲突，注明来源、材质与版本。
4. 执行 `node scripts/validate-gear.mjs path/to/equipment.fitgear.json`。此检查使用现有工作台加载器和挂点校验；检查实际尺寸、顶点和三角面。
5. 在离线编辑器挂件页同时选择说明与 GLB，检查正/侧/背、调校、人物站姿及其他装备遮挡。保存并重开项目，重新导出 GLB 和装备图鉴。检查模型没有消失、缩放漂移或丢失 ID。
6. 新代码需运行 node scripts/check.mjs --refresh、node scripts/check.mjs --verify，保留旧项目及 23 份 V4 预设兼容。
