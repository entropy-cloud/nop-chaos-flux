# ARM8 MA2.1 — Round 02：组合爆炸测试者（两个独立正确的特性组合使用）

视角说明：本轮以"组合爆炸"为主视角。逐对核查的组合：虚拟化×拖拽排序（list G6 门控，设计良好，非问题）、windowing×reorder 运行中翻转（立案 F-2-2）、defaultValue 推送 × 其他程序化写值通道（立案 F-2-1）、expanded row×row scope cache 与 Suspense×zustand selector（后者 fork 实现正确，不立案）。

## 发现列表

### [MA2.1-AR8-06] `useDefaultValuePush` 与一切"程序化写值"通道存在互相覆盖窗口：`hasInitialValue` 在挂载帧冻结，任何晚到的合法写值都会被 default 覆盖，直到用户物理编辑过一次（P3 / 很可能）

- 位置：`packages/flux-renderers-form/src/field-utils/field-handlers.tsx:324-361`（hook 本体）、`:453-459`（`hasInitialValue: rawValue !== undefined`）
- 是什么：三重保护里两处是时序脆弱的：
  1. `hadInitialValueRef` 用 `useRef(args.hasInitialValue ?? false)` 冻结**挂载那一帧**的判断。若表单 initialValues 是异步到达（API 拉取后 setValue）、或 URL 深链同步（`use-url-filter-sync`）在子字段 effect 之后才写入，字段挂载时 `rawValue === undefined` → default 推送效果随后触发 `currentForm.setValue(name, defaultValue)`，覆盖晚到的合法值。list 子 effect 先于父 effect 运行，恰好让 URL-sync（父级）后写后胜——目前是"运气正确"而非"契约正确"。
  2. `userEditedRef` 只在 `onChange` 里置位；任何程序化写值（另一个 action 的 setValue、url sync、联动态 default）都不算"用户已编辑"，之后 defaultValue 身份一变（`Object.is` 不等，表达型默认值每次求值产生新数组/对象时必然不等）就再次推送覆盖。
- 为什么值得关心：defaultValue 是每个表单字段的通用 slot，url-filter-sync、async initialValues、联级 setValue 都是常见正确特性；两两组合出的覆盖是无报错的静默数据错误，且只在特定时序复现。
- 信心水平：很可能（机制链路完整核实；未做活体时序复现）。
- 严重程度：P3（窗口为挂载→首次编辑，但触发面广）。

### [MA2.1-AR8-07] windowing 阈值在拖拽进行中穿越时 reorder 门控即时翻转：拖拽手柄在 `dragstart` 与 `dragend` 之间被卸载，`draggingKey`/`overKey` 永不清除（P3 / 很可能）

- 位置：`packages/flux-renderers-data/src/list-renderer.tsx:228-247`（`reorderGateViolation` 含 `windowingActive`）、`:251-254`（`enabled: reorderActive`）；状态残留点 `packages/flux-renderers-data/src/list-reorder.ts:60-61,116-119`（清理只靠 `onDragEnd`/`onDrop`）
- 是什么：infinite 列表在滚动加载跨越 `LIST_VIRTUAL_THRESHOLD = 150` 的瞬间，`windowingActive` 变 true → 门控违规 → 所有拖拽手柄从 DOM 消失。HTML5 DnD 的 `dragend` 在源元素上触发，源元素已卸载 → `setDraggingKey(null)`/`setOverKey(null)` 永不执行。此后即使数据回缩到阈值以下 reorder 重新启用，`isDragging`/`isOver` 标记仍挂在旧 key 上。
- 为什么值得关心：两个特性各自正确（windowing 有明确阈值、reorder 有明确门控），组合出的"半次拖拽"只表现为一组不再消失的高亮标记，极难归因。
- 信心水平：很可能（React 卸载后 dragend 丢失是浏览器行为；门控翻转链路核实）。
- 严重程度：P3。

### [MA2.1-AR8-08] `useSyncExternalStoreWithSelector` fork 的 `getSelectionServerSnapshot` 在 selector 依赖 render 期局部变量时会在 SSR 快照上执行 client selector（观察项，不判级）

- 位置：`packages/flux-react/src/use-sync-external-store-with-selector.ts:150-153`
- 是什么：`getSelectionServerSnapshot` 用同一 `memo.selector` 跑在 server snapshot 上。npm 原版同样如此，fork 无回归；但调用方（如 `node-renderer-resolved.tsx:122-139`）传入的 selector 闭包读取 `props.scope`/`nodeState` 等 render 期捕获，SSR hydration 场景下 scope 数据与 server snapshot 可能不一致——本项目当前无 SSR 主路径（fork 注释亦承认 happy-dom 之外未覆盖），仅作为未来 SSR 接入时的已知雷区记录。
- 信心水平：有趣的猜测。
- 处置：不判级，留档。

## 本轮未报（已核查排除）

- list G6 门控（keyField/分页/windowing 三前提，违规即禁用并 dev 警告）：组合防护设计良好，是仓库里组合爆炸防御的正例。
- `use-list-windowing` 向上找滚动祖先 + 无滚动祖先时全量渲染的降级路径：正确。
- `publishRowScopePayload` 的 `$slot` 双分支合成（record 变/index 变/都变三种路径）：正确。
- table `virtualEnabled` opt-in 阈值设计本身：正确（但其与 row-scope cache 的规模交互见 Round 03 AR8-10）。

## 下一轮切入

10x 规模视角：composite scope `readVisible` 每次重建的全树危险键扫描、table row-scope cache 全量数据集的 scope 物料化、页面级 store 的订阅扇出。
