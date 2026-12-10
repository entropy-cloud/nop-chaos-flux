# arm8 MA2.2 开放式对抗审计 — Round 02

- **日期**: 2026-12-06 · 延续 round-01 视角，转向 plan 2608 面板交互细节、ChartContainer 守卫兄弟路径、CSS 常量耦合。
- 去重背景：round-01 七项不再重报；arm7 MA2.1/MA2.2 已登记项仅报"新维度"。

## 发现清单（本轮 4 项：P2×1 / P3×3）

### F-08 [P2] NetworkTab 折叠组与全量列表并存：同组请求渲染两遍

- **位置**: `packages/nop-debugger/src/panel/network-tab.tsx:33-73`（parallelGroups.map）与 `:75-`（mergedRequests.map，未过滤组员）
- **是什么**: `aggregateParallelRequests` 返回 count≥2 的组，组件在顶部渲染折叠组行；但下方的 `mergedRequests.map` 全量列表没有剔除已折叠的组员——每个并行请求同时以"parallel ×N 组行"和"独立状态行"两份出现，列表条目数与真实请求数不一致。
- **为什么值得关心**: 面板的网络列表是排障时的"事实清单"，重复条目让 count 读数、扫描行数都翻倍；且组行展开明细与下方独立行的信息完全重复。修复是一行 `filter`（从 mergedRequests 中剔除 `group.requests` 的成员），但当前测试（`network-tab-parallel.test.tsx`）只断言组行存在，未断言独立行被剔除——测试迁就了现状（G 类弱断言信号）。
- **信心**: 很可能是缺陷（若"顶部聚合 + 下方全量"是有意设计，应在 commit/注释中可见，目前无任何说明）。
- **发现来源视角**: 组合爆炸测试者（两个各自正确的渲染叠加）。

### F-09 [P3] ChartContainer 的 aspect-video 守卫只检查内联 `style.height`，className/CSS 高度路径仍会触发宽度溢出

- **位置**: `packages/ui/src/components/ui/chart.tsx:86-91`
- **是什么**: R5 修复以 `hasExplicitHeight`（读 `props.style.height`）决定是否附加 `aspect-video`。但调用方完全可以用 `className="h-64"`（或任何 CSS 高度）达成同样的"显式高度"——此路径下 `hasExplicitHeight` 为 false，`aspect-video` 照常附加，R5 修的"aspect 比例把盒子撑出父容器"溢出类缺陷原样复现。
- **为什么值得关心**: 修复针对的是症状信号（inline style）而非根因（"容器已有确定高度时 aspect 比率不应再推导宽度"）。当前唯一生产消费方 `chart-renderer.tsx` 恰好走 style 路径，故今日不触发；但 ChartContainer 是 `@nop-chaos/ui` 公共组件，第二个消费方（如 `word-editor-renderers/src/dialogs/chart-dialog.tsx` 若将来加高度类）就会踩中。建议守卫同时探测 className 中的高度类或提供显式 `aspect` prop。
- **信心**: 确定（守卫逻辑直证）；实际触发需未来消费方配合。

### F-10 [P3] plan 2608 span 互跳只"高亮"不"跳转"：目标事件在虚拟化窗口外时高亮不可见，且高亮态永久粘连

- **位置**: `packages/nop-debugger/src/panel/timeline-tab.tsx:129-130,186-196,231-237`
- **是什么**: FT1.2 的 `onSpanClick` 只 `setSpanHighlightedEventId(event.id)`（ring 类）。当 `virtualizationEnabled`（事件数超阈值且未展开）时，被高亮事件若不在当前滚动窗口内，用户点击 span 后**什么都不会发生**（无 scrollIntoView）；同时高亮态没有任何清除路径（点别处、切换 tab、事件流更新都不复位），ring 会一直挂在旧事件上。
- **为什么值得关心**: "互跳"命名承诺了跳转语义，实现只有高亮一半；虚拟化恰好在大事件量（该功能的目标场景）下启用，两者组合使功能在其主场景静默失效。
- **信心**: 确定（代码直证；未实测渲染效果）。
- **发现来源视角**: 时序攻击者 + 组合爆炸测试者。

### F-11 [P3] replication.css `min-height: 699px / 812px` 把 CSS 常量耦合到 JS 侧画布高度配置

- **位置**: `apps/playground/src/complex-pages/shared/replication.css:17-26`
- **是什么**: R4 修复以"屏高 667 + 2×16 padding"推导出 699px 魔数（tall 档 780+32=812）。注释给出了推导式，但推导式的输入（667/780 画布高度）定义在 TSX/配置里，CSS 无法引用——画布高度一旦调整，两处需人肉同步，失同步的失败模式正是本轮修的"画布下缘被裁"。
- **为什么值得关心**: workaround-audit C/W6 边缘案例：有注释、有推导，但单源缺失（J 类"同一事实两处声明"的 CSS 变体）。低成本收口：高度令牌化为 CSS 变量由画布组件下发，或 CSS 侧改用 `min-height: calc(<canvas-h> + 32px)` 共享令牌。
- **信心**: 确定（耦合存在）；失同步风险为前瞻性。

## 未报候选（主动排除）

- **node-tab `interactionId` 取 recentEvents 第一个命中**（`node-tab.tsx:408-411`）：复核 store.ts:159 确认事件数组为最新在前（`[fullEvent, ...current.events]`），`.find` 取到的是最新交互，与"失败归因"语义相符。round-01 起草时的怀疑否定，不报。
- **input-number stepper 右侧让位注释与数值**（right-14 / 4.5rem）：推导链自洽（rail ≈3.25rem + suffix ≈1rem），精确修正非坏味道。
- **size-5→size-6 全家桶**（tree/stepper/textarea）：机械可访问性统一，无特判。
- **GatewayFailureAttribution 归因 interactionId 可能非失败请求**：同上，最新交互通常即失败交互；残差场景（失败后用户又触发成功请求再打开面板）归因错位属低概率，与 F-05 的"单发快照"合并观察。

## Round 2 收敛判断

主要方向（协议面分裂、gateway 双路径、quick-edit 发布粒度、span 迟到）已在 round-01/02 覆盖，兄弟追踪完成（DANGEROUS_PATH_SEGMENTS 已由 arm7 MA2.2-001 登记，本轮确认其单源化修复仍未迁移已登记的 4 份副本——并入 round-01 F-03 同族说明，不单独立案）。再挖一轮验证零新发现后收敛。
