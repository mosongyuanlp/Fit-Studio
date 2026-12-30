# 扩展示例 · 增加一只腰包

## 推荐使用独立装备文件

先读 [装备模型标准](EQUIPMENT_STANDARD.md)。现成样例在 `examples/gear`。只试装腰包时从「挂件」直接导入 `extra.beltPouch.fitgear.json`。要内置到离线版，把该文件复制到 `assets/equipment`，运行 `node scripts/gear-index.mjs` 和 `node scripts/check.mjs --refresh`。下面的旧式程序化挂件示范用于开发新造型。要通过全库预览、标准包导出和 ID 管理，仍应补齐条目或先烘焙成静态包。

## 选合适的做法

- 已有硬质模型，直接从「挂件」导入，选挂点、对齐、收藏并备份个人库。
- 要让每个新项目都能点出道具，按下文登记程序化挂件。固定在一个位置的工具、手电、包袋适合这种做法。
- 贴身的防化服、手套、靴筒要跟随多处关节和体型。走穿戴生成流程。需要弯曲的软管还要保存两个端点与控制点。

## 可复制的完整改动

1. 先运行一次 `node scripts/check.mjs`，确认基线正常。
2. 打开 `src/extensions/props.js`，找到 `export const props = [`。在这一行之后、现有第一个对象之前，插入下面的对象，保留最后的逗号。
3. 不用改 HTML、加载器或渲染代码。保存为 UTF-8。

```js
  {
    id: 'beltPouch', label: '腰包', anchor: 'Belt', offset: [58, 0, 8],
    draw({box}) {
      box('Graphite', [0, 0, 15], [100, 69, 30], 5);
      box('Carbon', [0, 16, 32], [97, 32, 6], 2);
      box('Orange', [0, 2, 37], [20, 17, 5], 1);
    }
  },
```

`id` 在样品中必须唯一并保持稳定，避免占用 `Brow`、`Wrist_L`。`label` 是按钮文字。`anchor` 必须来自 `src/equipment/anchors.js` 的 `anchors` 表。`offset` 使用挂点局部坐标，单位毫米。`box` 参数依次为材质名、中心位置、宽高深、圆角。材质已有 `Graphite`、`Carbon`、`Orange` 等，完整列表见 `src/geometry/mesh.js` 的 `palette`。需要新材质可参考对讲机的 `material` 调用。

## 一起补个测试

将下面的代码追加到 `tests/document.test.mjs`。该文件已有相应导入。然后执行 `node scripts/check.mjs`。

```js
test('belt pouch attaches and reloads', () => {
  const session = createSession(), doc = newProject();
  const engine = session.engine(doc.active);
  const sample = engine.samples.examples().beltPouch;
  const mesh = assetOf(sample.buffer, 'pouch.glb');
  assert(mesh.count > 0);
  engine.assets.addMesh(doc.actors[0].state, mesh, 'Belt');
  const saved = session.save(doc);
  const loaded = session.load(saved);
  assert.equal(loaded.doc.actors[0].state.extras[0].anchor, 'Belt');
});
```

## 确认效果

打开新构建的完整版。「挂件 → ＋ 腰包」出现后，选择「姿势 → 半蹲」。正面看扣件，侧面看是否穿入腹部。切到场景复制角色，移动第二人的腰包，确认第一人没有移动。保存项目后重新打开，最后导出整场 GLB。若想取消这次示范，只撤销新增对象与测试即可。已有存档内嵌网格，仍能恢复。

## 按钮为什么自动出现

`equipment/samples.js` 把注册项画到独立网格，生成静态 GLB。`editor/attachments.js` 遍历同一注册表，创建按钮。点击后由 `assetOf` 校验并加入资源库。`project/actor-codec.js` 登记实例，`equipment/anchors.js` 构造挂点变换。项目保存挂件的原始字节和实例参数，`draw` 函数不会写入项目。

## 做下一双靴子时

1. 在 `equipment/catalog.js` 的 `wardrobe.feet` 增加稳定键名。在 `src` 中全局搜索 `kit.feet`，检查默认值、鞋底、裤脚、脚蹼条件与图标。
2. 根据脚踝和小腿的局部坐标生成鞋面、鞋底与筒身，分配已有骨骼权重。保留脚部节点命名以供落地计算。先画低面数轮廓，再做细节。
3. 试穿男女各一人，覆盖站立、迈步、半蹲、最矮和最高。保存重载并在 Blender 里转动踝关节。新装备若新增参数，补默认值、校验、旧格式迁移、缓存签名与测试。

**扩展边界**　目前注册表只接收随源码构建的可信 JS。导入文件始终当作数据。用户上传或 AI 返回的内容不得作为 JS 执行。
