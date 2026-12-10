# ARM10 MA2.2 · Round 03（mobile 手势组合：pull-refresh × 垂直滚动 / swipe-cell 同族）

执行信息：arm10 MA2.2，round 03，2026-12-08。round-02 收尾建议的 mobile 组合面探查。

## 发现列表

### [MA2.2-AR10-05] pull-refresh 的 `touch-action: pan-x` 与"自身即滚动容器"的活用法互斥：mall-sku-picker 复刻页的触摸滚动被根元素禁用——已裁定的 M8a 延迟项已有具体落地实例（P3 / 很可能，adjudicated residual）

**在哪里**

- `packages/flux-renderers-mobile/src/pull-refresh.tsx:262-269`：根元素 `touchAction: 'pan-x'` + `overscrollBehaviorY: 'contain'`。
- 契约文档：`docs/architecture/mobile-responsive-baseline.md` §5（187 行）与 §组合矩阵（403 行）——403 行明确登记"嵌套滚动容器内复用 pull-refresh 时需容器链自判（归 M8a）"，即**该互破面已被裁定为已知延迟项**。
- 活用法：`apps/playground/src/complex-pages/page-schemas/mall-sku-picker.json:206-208`：`pull-refresh` 节点带 `className: "repl-mall-scroll"`，而 `replication.css:312` 的 `.repl-mall-scroll { overflow-y: auto }`——**滚动容器恰是声明了 pan-x 的 pull-refresh 根元素本身**，且内部还嵌了 `infinite-scroll`（245 行）构成"下拉刷新 + 上拉加载"标准商品流形态。

**是什么**
`touch-action: pan-x` 声明"浏览器只能水平 pan"——当该属性落在 `overflow-y: auto` 的滚动容器自身上时，该容器的垂直原生触摸滚动被浏览器禁用。结果：在真机上 mall-sku-picker 的商品流无法用手指滚动（wheel/滚动条仍可用，因此桌面端复刻与 headless 视觉回归完全不会暴露）。403 行的矩阵假定"pull-refresh 置于滚动内容顶部、向下手势仅在其容器内发生"，mall 页面的用法（root 即 scroller、内容远超一屏）不在该假定内，恰好落入被延迟的 M8a 项。

顺带的同根观察：`pull-refresh.tsx` 全文无任何 `scrollTop` 门控（`directionalDelta = Math.max(0, state.deltaY)` 直接触发），缺少 vant `PullRefresh` 的"仅当滚动位置在顶部才进入 pull 判定"守卫。在当前 pan-x 语义下该缺口不可达（垂直手势永远不会原生滚动），但如果 M8a 按矩阵提示改为"容器链自判/恢复原生滚动"，这个缺口会立刻变成"非顶部下拉误触发 onRefresh"——两个缺口是同一笔账的两面，修 M8a 时必须一起补。

**为什么关心**
不是要推翻既有裁定（M8a 延迟是合理排期），而是指出：(a) 延迟项已经有活实例跑在演示页里，且该实例是移动端商城核心链路的样板，后续页面很可能照抄这个形态；(b) 视觉回归与 e2e 都在桌面 Chrome 上跑，这类"真机才可见"的破绽没有任何防线。建议至少在 mall-sku-picker 页标注已知问题或在 pull-refresh 的 schema 校验中把"root 即滚动容器"形态列为 authoring warning。

**信心水平**：很可能（touch-action 规范语义确定；真机行为未实测，且不排除某些浏览器对合成滚动的宽容实现）。定级 P3：adjudicated residual 的实例化提醒，不是新缺陷定性。

---

## 收敛声明

三轮累计 5 项发现（P2×1 / P3×4）。本轮之后：mobile 手势组合面已对照 §5/§矩阵契约逐项核对（pull-refresh×页面垂直滚动、pull-refresh×横向组件、swipe-cell×页面滚动均为已裁定项，无新增破绽）；`<reaction>`、aux definitions、delivery 脚本族三个死代码怀疑点均已负向排除。继续挖的边际收益低，本执行收敛。
