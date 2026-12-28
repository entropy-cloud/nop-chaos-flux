# 100 Action 写窗口.production 通道 no-op——注入式 kernel 测试盲区与 deferral 订阅者生命周期边界

## Problem

FW-6（plan docs/plans/2026-12-28-fw6-action-multi-write-batch-plan.md）交付 action 写合批窗口后，closure audit 实证：**生产通道合批完全不生效**——`kernel-scope-store.ts` fallback kernel 被 hardcode `deferInActionWriteWindow: false`，而全部生产 scope store 都经该 fallback 构建（scope-store.ts → createKernelScopeStore 无注入 kernel）。窗口机制、paths 并集合并、joinKernelInActionWriteWindow 在生产通道全部死代码；判据测试却全绿（harness 注入了自带 kernel，绕过了生产构建路径）——**绿灯下的缺陷**。

修复激活生产 defer 后又暴露第二层缺陷：宿主投影子 scope（runtime-host-projection-scope）的 `replace()` 写发生在 React 渲染级联内，其 region reactive 订阅者随 commit 挂/卸——defer 到窗口 drain 的通知到达时订阅者已卸载，region 重渲链死锁（slot 卡 fallback）。

## Root Cause

1. **注入式 kernel 的测试盲区**：窗口语义测试用 `createStateKernel()` 注入（默认 defer=true），从未走生产 `createKernelScopeStore` fallback 构建路径——「被测 kernel」与「生产 kernel」不是同一个实例配置面，opt-out 差异不可见。
2. **deferral 与订阅者生命周期正交**：写通知延后到宏任务边界，对「订阅者与写同生命周期」的 scope 安全；但对「订阅者在渲染级联内随 commit 挂/卸」的 scope（region reactive），defer 即失配。延迟是有代价的：**通知到达时间 ≥ 订阅者生命周期窗口**才可合并。

## Fix

- production fallback 回归默认 defer（kernel-scope-store.ts）；opt-out 收敛到 kernel-record-store（form 提交边）。
- 新增 `CreateScopeOptions.syncWritesInActionWindow`（flux-core）：host-projection 子 scope 声明同步写（渲染级联机制，与 record-store 同类）；action 业务 scope（root/page/dialog）保持合批。
- 生产路径契约用例入 fw6-batch-contract.test.ts（真实 createKernelScopeStore fallback 构建、dispatcher 窗口、3 写→1 通知）——注入盲区的回归钉。
- playground deepseek-harness-console M2-WI1 同步断言改 `await waitFor`（旧「写即同步可见」契约第三例）。

## Lessons

- 框架级时序机制（batch/defer/queue）的契约测试**必须含生产构建路径用例**（不经注入、不经 harness kernel）——注入面测的是机制，生产面测的才是行为。
- 给写通知加延迟前，先枚举「订阅者生命周期短于延迟窗口」的 scope 形态，为其留同步 escape（声明式 opt-out），并把该边界写进 owner doc。
