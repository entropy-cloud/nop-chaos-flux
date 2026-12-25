# 100 内核同步订阅通知被 startTransition 吞掉 + e2e 从 dist 读 flux-react 的取证陷阱

- Date: 2026-12-25
- Found-by: state-management-kernel roadmap WI8 Stage-A 验收（CF-1）；修复归属 WI7 计算通道 rework（`docs/logs/2026/12-25.md`）
- Severity: 中（playground performance-table 行局部性回归；单行写入不更新目标行；无数据损坏）

## Problem

单行写入序列后目标行不更新（e2e `performance-table-locality`），vitest 侧表现为兄弟探针实例被整体重挂载（mount 1→2、unmount 0→1、cid 变化）。内核重构（WI1–WI7）后引入，初始归因错误指向 WI12 订阅迁移。

## Reproduction

1. `pnpm --filter @nop-chaos/flux-runtime exec vitest run apps` 级 playground `performance-table-page.test.tsx`（happy-dom）→ `siblingProbeDelta.render 4≠0`；
2. 真实 Chrome e2e：`flux-test run tests/e2e/flux/performance-table-locality.flux-spec.ts` → "target value did not change"。

## Root Cause（两层，均可独立复现）

1. **同步订阅通知 vs startTransition**：页面在 `startTransition` 内先跑 4 次内核 `scope.update` 再 `setPerfRows`。内核通知是同步 useSyncExternalStore 重渲染，真实 Chrome 中会中断 transition 的渲染，宿主 `setPerfRows` 的 pending transition 永不提交 → 页面快照不同步 → 可见表格保持旧值。happy-dom 不复现（时序差异掩盖）。
2. **plugins prop 身份抖动 → runtime 重建 → 重挂载级联**：`PerformanceSchemaStage` 以内联 `[debuggerController.plugin]` 数组传 `plugins`，每次 stage render 都是新身份 → `creation` memo 失效 → 会话中途 runtime 重建（runtimeId 换代）→ 全树 remount 级联。
3. **放大面**：`resolutionComputed` 附着在 kernel-owning 行 scope 的 cell 上，行拓扑变化时这些 cell 的注册改变下游渲染拓扑（`scope.source==='row'` 门控为最终修复的一部分）。

## Attribution Trap（为何归因错了）

- e2e 从**构建后的 dist** 加载 flux-react——只改源码对 e2e 不可见；多轮 A/B 结论互相矛盾皆源于此。最终判定必须"重建 dist + 新起 dev server"。
- 整树二分无法切开 WI7/WI5：WI7 提交 `59beb4db3` 单独不可构建（import 了 WI5 才落地的 `state-kernel/locals.js`）。回退实验（在 1545c914f 树上把 WI7 react 三件套还原到 WI4 内容 → 绿）才是决定性证据。

## Fix

- 内核写移到 `startTransition` 之前，仅宿主 `setPerfRows` 留在 transition 内（A/B ×2）；
- `plugins` memo 化 `[diagnosticsEnabled, debuggerController]`；
- `node-renderer-resolved.tsx` 对 `scope.source === 'row'` 返回 undefined（行 cell 走 fallback 通道），A/B：门开红 ×3、门关绿。
- 回归钉：`performance-table-page.test.tsx` 断言兄弟 render/mount/unmount delta 全 0。

## Protection

- 该回归钉长期保留；e2e 改源码不可见 → 改内核/react 侧代码后跑 e2e 前必须重建 dist；
- 在 `startTransition` 内做会同步触发订阅者重渲染的内核写入是禁止模式（内核通知同步性是契约，见 `docs/architecture/state-management-kernel.md` §2.5）。
