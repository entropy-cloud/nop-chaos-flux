# ARM10 MA2.2 · Round 02（surface 栈不变量追踪 + schema-definition 死配置探查）

执行信息：arm10 MA2.2，round 02，2026-12-08。承接 round-01 的两条线索：(a) surface 栈 topmost 不变量的 kind 分裂；(b) definition/schema 声明面 vs 运行时消费面的死配置扫描。

## 发现列表

### [MA2.2-AR10-04] `virtualThreshold` 不带 `scrollHeight`/`autoFillHeight` 时虚拟化静默退化为全量渲染：约束缺失由调用方"正好都写了"掩盖，无 authoring 诊断（P3 / 很可能）

**在哪里**

- `packages/flux-renderers-data/src/table-renderer.tsx:458-461`（virtualEnabled 判定只看 `virtualThreshold` 与数据量）、509-531（滚动容器：`virtualEnabled && scrollHeight` 才有 `maxHeight`，autoFillActive 才有 heightStyle；`virtualEnabled` 单独成立时容器只有 `overflow-auto` 而无高度约束）。

**是什么**
`virtualEnabled` 的三个条件里不含"存在高度约束"。schema 作者写了 `virtualThreshold: 100` 但没写 `scrollHeight` / `autoFillHeight`（两者是独立 schema 字段）时：滚动容器无 maxHeight → 容器随内容长到全高 → TanStack Virtual 的 scroll parent 可视窗口 = 全部内容 → 全部行进窗口，虚拟化退化为（昂贵的）全量渲染——测量、spacer、`measureElement` 全部照跑，只省不了 DOM。这正是同文件 509-513 行注释里记录过的 bug 家族（"[G3-R4-视角5-01] ... left scrollRef null and the body silently rendered zero rows"是它的兄弟：当时是零行，现在是零收益），说明这个组合面已被咬过一次，但只修了 ref 路由，没有在 schema 校验层加"virtualThreshold 需要配对高度约束"的依赖声明或 warning 诊断。

**为什么关心**
与 AR10-02 同根：table 的四个性能/布局特性（virtualThreshold、scrollHeight、autoFillHeight、paginationEnabled）之间的隐含依赖关系只活在实现细节里，schema 校验层（`data-schema-validation.ts`）与 flux-guide table.md 均无交叉声明。作者以为什么都装了就会快，实际是负优化且无任何信号。

**信心水平**：很可能（TanStack Virtual 对无约束 scroll parent 的行为未实测；若其可视窗口计算在 0 高度下渲染 0 行则后果更严重——但那样肉眼可见，反而会被立即发现，所以更可能停留在"静默无收益"形态）。

---

## 本轮核查排除（负向证明，留档）

1. **`<reaction>` 渲染器的 `immediate`/`debounce`/`once` 不是死配置**：`flux-runtime/src/async-data/reaction-runtime.ts:101-103,333` 真实消费；`ReactiveActionSchema`（field 级）不支持时有专门诊断码（`invalid-reaction-immediate/debounce/once/control`，shape-validation-rules-reaction.ts:152-185）并指路 `<reaction>` 渲染器。声明面与运行时面对齐。
2. **aux-renderer-definitions 的 `watch/dependsOn/immediate/debounce` slot 键**（探测脚本 `arm10-defkey-probe.mjs` 唯一命中）：reaction 的 slot 规则编译在 flux-core（reactionPlans/CompiledReactionPlan），renderer src 不直接读这些键是设计而非死代码。探测脚本对该模式（slot 键由 core 层消费）会误报，已修正认识。
3. **delivery/share 脚本族全部有活接线**：root package.json 未引用的 `verify-flux-delivery-ci.mjs` 实际被 `.github/workflows/ci.yml` 与 `knip.json` 引用；`check-flux-delivery-release`、`stage-flux-share-evidence` 等均有 docs/tools 引用。无孤儿脚本。
4. **handle capability 契约 vs `userClosed` latch 语义对齐核实**（round-01 遗留疑问）：`setOpen` 对受控 surface 早退（use-surface-renderer.ts:492-497），capability 描述"No-op when externally controlled"与实现一致；`userClosed` 只在受控分支设置（:223-228），非受控 X 关闭后 component:toggle 可正常重开——不立案。
5. **keyboard×modal**：`use-keyboard-bindings.ts` 的 kb-surface-stack 路由已处理（round-01 已录），本轮复核 drawer 分支同样被 surface store 订阅覆盖。

## 总评与下一轮切入

两轮合计 4 项发现（P2×1 / P3×3），本轮方向开始收敛：surface 栈的 kind 分裂不变量（AR10-01）与"性能特性组合的静默降级缺诊断"（AR10-02/04）是同一主题的两面——**跨特性的隐含依赖没有声明层**。若做 round-03，最值得切入的是把 `data-schema-validation.ts` 的依赖声明覆盖面完整盘一遍（crud/table 两族之外的 renderer），或转向 mobile 包的 swipe-cell×pull-refresh×virtual-list 组合（本轮未触及）。
