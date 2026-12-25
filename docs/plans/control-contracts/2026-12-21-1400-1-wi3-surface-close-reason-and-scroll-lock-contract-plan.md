---
status: active
mission: control-contracts
work-item: M1-WI3
verify: [anchors, guide-audit, docs-garbled]
---

# 2026-12-21 WI3 Surface closeReason 契约与滚动锁归属文档化计划

> Source: `docs/roadmaps/control-contracts-roadmap.md` M1-WI3
> Related: `docs/analysis/2026-12-20-widget-system/flux-comparison-plan.md`、`docs/analysis/2026-12-20-widget-system-review.md` §5

## Current Baseline

- **closeReason 缺口（live code 核实）**：
  - `docs/architecture/surface-lifecycle-callbacks.md` 的 `onClose` 表（`:56`）与 Close Hook 节（`:218-264`）枚举了全部关闭路径（手动关闭、`closeSurface` action、ESC、outside click、`closeOnSubmit` 自动关闭），但 `HookPayload` 无 reason：`packages/flux-runtime/src/surface-hooks.ts:4-8` 只有 `result`/`formData`/`hookName`，`dispatchInOwner` 只注入 `$formData`/`$result`/`$hook`。
  - `packages/flux-runtime/src/surface-runtime.ts:248` 的 `close(surfaceId)` 与 `:278` 的 `closeTop()` 均无 reason 参数；`triggerHook` 的 `closeOnSubmit` 自动关闭路径（`:324-345`）调用 `this.close(entry.id)` 同样无 reason。
  - UI 边界已有 reason 通道：`packages/flux-react/src/surface-chrome-shell.tsx:8,57,70-86` 定义 `OpenChangeReason`、`shouldClose(reason)` 并从 `onOpenChange(false, { reason })` 提取 reason；`dialog-host.tsx:368-380,487-493` 对 `outside-press`/`escape-key` 做 topmost 仲裁（非顶层抑制）；`dialog-host-close-behavior.test.tsx` 还覆盖 `close-press`。但当前 `shouldClose` 判定后直接调 `handleClose()`（无 reason 参数）→ `surfaceRuntime.close(surface.id)`，reason 在 UI 边界后被丢弃。
  - 声明式 surface 的 `onClose` 事件 payload 只有 `{ surfaceId, kind, open: false }`（`packages/flux-renderers-basic/src/use-surface-renderer.ts:211-219`），`existing.onClose?.()`/cleanup 调用（`:391,414`）也无 reason。
  - action 侧 `closeSurface`/`closeDialog`/`closeDrawer`（`packages/flux-runtime/src/action-adapter.ts:262-283`）调用 `ctx.surfaceRuntime.close(surfaceId)` / `closeTop()` 无 reason；`closeOnSubmit` 自动关闭同样无 reason。
  - 结论：live 无法区分“用户手势关闭”与“程序关闭”；本 WI 按 M1 契约先行范围定义 `closeReason` 契约并明确“程序关闭不得伪装用户关闭”，同时诚实登记当前实现缺口，不改运行时行为。
- **滚动锁事实（纠正错误前提）**：
  - `action-sheet` 不是自实现滚动锁：`packages/flux-renderers-mobile/src/action-sheet.tsx:7,101` 使用共享 `useLockScroll(true)`（`packages/flux-renderers-mobile/src/hooks/use-lock-scroll.ts:144`，经 `packages/flux-renderers-mobile/src/index.ts:76` 导出）。
  - 同源消费者：`wheel-picker-popup.tsx:24`（global `useLockScroll(true)`）、`floating-panel.tsx:80`（local `useLockScroll(!disabled, { localRef: panelRef })`）、`image-viewer.tsx:44`（`useLockScroll(open)`）、`number-keyboard.tsx:36`（`useLockScroll(open)`）。
  - `@nop-chaos/ui` 弹层原语依赖 Base UI 内部滚动锁：`packages/ui/src/components/ui/dialog.tsx:6`（`@base-ui/react/dialog`）、`drawer.tsx:4`（`@base-ui/react/drawer`）、`sheet.tsx:2`（`@base-ui/react/dialog`），未接入 mobile `useLockScroll`。
  - `docs/architecture/mobile-responsive-baseline.md:429` 的 §11.4 已裁定新 mobile surface 义务与“Radix/Base UI 弹层已有内部 scroll lock，不重复接入”，但两套机制的归属/边界只在该条义务中一带而过；`docs/architecture/surface-owner.md` 未记录滚动锁归属。
  - 是否把 `useLockScroll` 提升为 `@nop-chaos/ui` 公共导出触及公共导出面，属 `ask-first`；本 WI 不提出、不实施。

## Goals

- 在 `docs/architecture/surface-lifecycle-callbacks.md` 增加权威的 **Close Reason Contract** 节：规范 `CloseReason` 词表（用户手势 vs 程序关闭）、UI 边界 reason 保留/透传、`SurfaceRuntime.close/closeTop` 与 hook payload/`$closeReason` 传播、声明式 `onClose` 事件 payload、默认值与“程序关闭不得伪装用户关闭”硬规则，并如实标注当前实现缺口。
- 在 `docs/architecture/mobile-responsive-baseline.md` 增补滚动锁双机制归属说明（ui Base UI 内部锁 vs `flux-renderers-mobile` 共享 `useLockScroll`），列出实际消费者与禁止重复接入规则，纠正 action-sheet 自实现的错误前提。
- 在 `docs/architecture/surface-owner.md` 增加到 closeReason 契约与滚动锁归属的指针，保持 owner 文档职责清晰。
- 记录聚合日志并跑通文档校验；不改任何代码/行为。

## Non-Goals

- 不修改 `packages/flux-runtime`、`packages/flux-react`、`packages/flux-renderers-basic`、`packages/flux-renderers-mobile`、`packages/ui` 任何代码或类型。
- 不在本 WI 实现 `reason` 参数传播、`HookPayload.reason`、`$closeReason`、`closeOnSubmit` reason、声明式事件 payload 扩展等运行时行为（属独立后续代码 WI；本 WI 仅契约先行）。
- 不把 `useLockScroll` 提升/导出到 `@nop-chaos/ui`（`ask-first`，不属本 WI）。
- 不修改 `action-sheet`/`floating-panel`/`wheel-picker-popup`/`image-viewer`/`number-keyboard` 的锁实现或消费者接入。
- 不新增 surface 字段或 UI 公共导出。

## Test Strategy

- Tier: Not applicable — docs-only contract documentation; no runtime behavior change.

## Task Route

- Type: `verification or audit work`（surface 契约文档化，docs-only）
- Owner Docs: `docs/architecture/surface-lifecycle-callbacks.md`、`docs/architecture/mobile-responsive-baseline.md`、`docs/architecture/surface-owner.md`
- Skill Selection Basis: 无适用 skill；按 `docs/age-guides/plan-authoring-and-execution.md` 执行。

## Infrastructure And Config Prereqs

- 无 infra prereqs；不需要新依赖。
- 文档校验命令（`verify` 键对应）：
  - `anchors`: `node scripts/check-active-doc-code-anchors.mjs`
  - `guide-audit`: `pnpm --dir flux-guide run audit`
  - `docs-garbled`: `node scripts/check-docs-garbled.mjs`
- 本 WI 不改代码，不要求 typecheck/build/test/lint；不得声称代码全绿。

## Phase 1 — closeReason 契约节（surface-lifecycle-callbacks + surface-owner 指针）

Targets: `docs/architecture/surface-lifecycle-callbacks.md`、`docs/architecture/surface-owner.md`
Skill: none

- [x] Decision: 定义规范闭集 `CloseReason` 词表（无开放透传）—— 用户手势类仅 `outside-press` / `escape-key` / `close-press`（分别对应 UI mask/外部点击、Esc、UI chrome 显式关闭按钮 X）；程序类 `action-close`（`closeSurface`/`closeDialog`/`closeDrawer` action 或 `component:close`/`toggle` 关闭分支）、`submit-auto-close`（`closeOnSubmit: true` 在 `submit:success` 及其 `onSubmitSuccess` hook 完成后自动关闭）、`programmatic`（运行时/清理/受控 open 外部翻转/未提供 reason 的默认归一值）。
  - 分类按**关闭入口路径**而非物理点击来源：schema 声明由用户点击触发的 `closeSurface` / `component:close` 仍是 `action-close`；只有 UI chrome 自己的 mask/Esc/X 检测器产生用户 token。
  - Base UI 其它 reason（`trigger-press`/`focus-out`/`imperative-action`/`none`）、缺省、未知字符串一律归一为 `programmatic`，不得作为用户 token 或开放字符串泄漏给 hook 消费者；`shouldClose` 仲裁阶段仍可读取原始 UI reason（topmost 仅抑制 `outside-press`/`escape-key`）。
- [x] Decision: 硬规则 —— 用户手势 token 只保留给真实 UI chrome 手势；任何程序关闭（action、handle、`closeOnSubmit`、runtime/cleanup、legacy 调用缺省）**不得**合成/伪装 `outside-press`/`escape-key`/`close-press`；缺省 reason 一律归一为 `programmatic`，消费者不得仅凭 `hookName === 'close'` 推断用户主动关闭。
- [x] Decision: 传播契约（含入口→token 映射）—— ① UI 边界 `surface-chrome-shell.tsx:70-86` 归一后把 `reason` 传给 `handleClose(reason)`；`:89-99` `handleCaptureCloseClick` 的 X 按钮点击必须调用 `handleClose('close-press')`；`dialog-host.tsx` 的 `handleClose(reason?: CloseReason)` 对有声明式 `__handleOpenChange` 的 surface 调 `handleDeclarativeOpenChange(false, reason)`，对 action-style surface 调 `surfaceRuntime.close(surface.id, reason)`。② `SurfaceRuntime.close(surfaceId, reason?)` / `closeTop(reason?)` 接受可选 reason，缺省归一 `programmatic`；`closeSurface`/`closeDialog`/`closeDrawer` action（`action-adapter.ts:262-283`）传 `action-close`（无目标 `closeTop('action-close')`）；`closeOnSubmit` 自动关闭（`triggerHook` closeOnSubmit 分支）传 `submit-auto-close`；runtime/cleanup 缺省 `programmatic`。③ `HookPayload` 增 `reason?: CloseReason`，`dispatchInOwner` 在 `$formData`/`$result`/`$hook` 之外注入 `$closeReason`（仅 close hook 有值；submit hooks 无 close reason），action-style onClose hook 通过 `surfaceRuntime.close(..., reason)` 的 payload 读取。④ 声明式 dialog/drawer 传播：`use-surface-renderer.ts:206-236` 的 `handleSurfaceOpenChange(nextOpen, reason?)` / `__handleOpenChange` 签名接受 reason，`onClose` 事件 payload 统一为 `{ surfaceId, kind, open: false, reason }`（缺省 `programmatic`），同时把同一 reason 传给 `surfaceRuntime.close(id, reason)`；`SurfaceEntry.onClose` 接受 `(reason?: CloseReason)`；声明式 `entry.onClose` 由 `use-surface-renderer.ts:391,414` 的 cleanup/受控关闭 effect 直接调用时传入归一 reason（cleanup/受控外部关闭为 `programmatic`；用户手势经 `__handleOpenChange` 传用户 token）；UI 关闭经 `__handleOpenChange(false, reason)` 走用户 token；`component:close`/`toggle` 关闭分支经 surface handle binding 的 `setOpen(false, 'action-close')`（目标契约扩展）记录并携带 `action-close`，由声明式关闭 effect 消费，避免被误标为 `programmatic`。⑤ action-style `onCloseNodes` 与声明式 `onClose` 必须观测到同一入口的同一 reason。
- [x] Add: 在 `docs/architecture/surface-lifecycle-callbacks.md` 新增 "Close Reason Contract" 节（置于 Hook Triggering Semantics / Close Hook 邻近位置），写入上述闭集词表、入口→token 映射表（含 Base UI 其它 reason → `programmatic`）、传播契约、程序关闭不伪装用户关闭硬规则，并加显式 **Implementation Gap** 段：当前 `surface-hooks.ts:4-8` `HookPayload` 无 reason、`surface-runtime.ts:248/278` close/closeTop 无 reason、`triggerHook` closeOnSubmit 无 reason、`surface-chrome-shell.tsx:70-86` 在 shouldClose 后丢弃 reason 且 `:89-99` X 按钮点击直接 `handleClose()` 无 reason、`dialog-host.tsx:213-220,368-380,411,528` `handleClose`/`handleDeclarativeOpenChange` 无 reason 参数、`action-adapter.ts:262-283` 无 reason、`use-surface-renderer.ts:206-236,282-285,391,414` 声明式 `__handleOpenChange` 无 reason 且 `onClose` payload/cleanup 无 reason、`surface-component-handle.ts` `setOpen` 无 reason；并说明本契约是目标规范，本 WI 不做行为变更。
- [x] Add: 在 `docs/architecture/surface-owner.md` 生命周期回调相关位置（`:344` 附近）加入指向 `surface-lifecycle-callbacks.md` Close Reason Contract 的短指针，并注明“程序关闭不得伪装用户关闭”。
- [x] Proof: 重读 live `surface-hooks.ts`、`surface-runtime.ts`、`surface-chrome-shell.tsx`、`dialog-host.tsx`、`action-adapter.ts`、`use-surface-renderer.ts` 核对缺口行号；运行 `node scripts/check-active-doc-code-anchors.mjs`、`node scripts/check-docs-garbled.mjs`。

Exit Criteria:

- [x] closeReason 词表、归属边界、传递路径、默认值与禁止伪装规则完整可执行（冷启动会话可直接据此写实现/测试）。
- [x] Implementation Gap 明确区分“契约目标”与“当前 live 未实现”，无虚假已落地声明。
- [x] `surface-owner.md` 有指针；无代码变更；无需更新 `docs/logs/`（聚合条目在 Phase 3 写入）。

## Phase 2 — 滚动锁双机制归属说明（mobile-responsive-baseline + surface-owner）

Targets: `docs/architecture/mobile-responsive-baseline.md`、`docs/architecture/surface-owner.md`
Skill: none

- [x] Decision: 冻结滚动锁双机制归属 —— `@nop-chaos/ui` 的 Base UI dialog/drawer/sheet 原语沿用 Base UI 内部 scroll lock（`dialog.tsx:6`/`drawer.tsx:4`/`sheet.tsx:2`）；非 Base UI 的 mobile 自定义 surface/overlay 统一消费 `flux-renderers-mobile` 导出 `useLockScroll`（global 模式：ref-counted `nop-scroll-lock` + document touchmove 方向位掩码；local 模式：`localRef` 容器级；`strict` 选项）；两者按宿主原语归属选择其一，同一 surface 不得重复接入。
- [x] Fix: 在 `docs/architecture/mobile-responsive-baseline.md` §11.4 后新增 "§11.5 滚动锁机制归属（双机制冻结）"：写明两套机制、共享 hook 的 global/local/strict 语义与实际同源消费者清单（`action-sheet`、`wheel-picker-popup`、`floating-panel`、`image-viewer`、`number-keyboard`），显式纠正“action-sheet 自实现”错误前提（其已用共享 `useLockScroll`）；登记未来若提升到 `@nop-chaos/ui` 公共导出属 `ask-first` 独立评估，不在本 WI。
- [x] Add: 在 `docs/architecture/surface-owner.md` 增加短指针说明 surface family 滚动锁按底座归属（ui Base UI 内部锁 vs mobile `useLockScroll`），指向 `mobile-responsive-baseline.md` §11.5，不重复定义实现细节。
- [x] Proof: 重读 live `use-lock-scroll.ts:144`、`flux-renderers-mobile/src/index.ts:76`、五个消费者 import/调用点与 `ui/.../{dialog,drawer,sheet}.tsx` 首部 Base UI import；运行 `node scripts/check-active-doc-code-anchors.mjs`、`node scripts/check-docs-garbled.mjs`。

Exit Criteria:

- [x] 滚动锁两机制的 owner、实现载体、现有消费者、禁止重复接入规则与 `ask-first` 边界清晰。
- [x] 材料中不再存在 action-sheet 自实现滚动锁的表述。
- [x] 无代码变更；无需更新 `docs/logs/`（聚合条目在 Phase 3 写入）。

## Phase 3 — 日志、验证与交付准备

Targets: `docs/logs/2026/12-21.md`
Skill: none

- [x] Add: 在 `docs/logs/2026/12-21.md` 顶部追加 WI3 聚合收口记录（closeReason 契约/实现缺口归属、滚动锁双机制归属、验证结论；不重复计划细节）。
- [x] Proof: 运行 `node scripts/check-active-doc-code-anchors.mjs`、`pnpm --dir flux-guide run audit`、`node scripts/check-docs-garbled.mjs`，均 exit 0；记录 pass 行。
- [x] Proof: 运行 `node tools/plan-status.mjs --check docs/plans/control-contracts/2026-12-21-1400-1-wi3-surface-close-reason-and-scroll-lock-contract-plan.md` 通过。

Exit Criteria:

- [x] `docs/logs/2026/12-21.md` 已更新。
- [x] 三个 owner 文档（surface-lifecycle-callbacks / mobile-responsive-baseline / surface-owner）更新完成且交叉指针一致。
- [x] `flux-guide` 注册键审计保持 169 types/169 rows 通过；无新注册 type。

## Delivery Paths

- `docs/plans/control-contracts/2026-12-21-1400-1-wi3-surface-close-reason-and-scroll-lock-contract-plan.md`
- `docs/architecture/surface-lifecycle-callbacks.md`
- `docs/architecture/mobile-responsive-baseline.md`
- `docs/architecture/surface-owner.md`
- `docs/logs/2026/12-21.md`
- `docs/roadmaps/control-contracts-roadmap.md`（仅 WI3 复选框 tick；由协调者在 closure audit 通过后写入，tick 不参与 payload digest）

## Draft Review Record

- dispatch review #review-ccwi3-20261221-1-d9ee4a71 to wi3reviewer
- 2026-12-21：iteration 1，共识 rejected #review-ccwi3-20261221-1-d9ee4a71
  - 拒绝原因：① `close-press` 未覆盖真实 X 按钮路径（`surface-chrome-shell.tsx:89-99` `handleCaptureCloseClick` 直接 `handleClose()`，不经 `onOpenChange`）；② 声明式 `onClose` 的 reason 传播路径（`handleSurfaceOpenChange` / `__handleOpenChange` / `entry.onClose` / cleanup / `component:close` handle）未定义；③ 开放字符串透传使词表不可穷举（Base UI `trigger-press`/`focus-out`/`imperative-action`/`none`）。已在 Phase 1 补闭集词表与归一规则、入口→token 映射、X 按钮与声明式/handle 传播契约及对应 gap 行号。

- dispatch review #review-ccwi3-20261221-2-cf3d7cae to wi3reviewer2
- 2026-12-21：iteration 2，共识 accepted #review-ccwi3-20261221-2-cf3d7cae
  - 独立复审接受；已按 minor 将声明式 `entry.onClose` 的调用归属精确为 `use-surface-renderer.ts:391,414`（runtime `close()` 仅触发 action-style onCloseNodes，不直接调用声明式 entry.onClose）。

## Closure Findings

## Verification

- payload 852927aa1c36f4051768a4b22745432f38c8b5db38acb51603c884f4edf3fd60 base=ed13d184caa78e2019458e08e591e6fdfcb73611 paths=["docs/architecture/mobile-responsive-baseline.md","docs/architecture/surface-lifecycle-callbacks.md","docs/architecture/surface-owner.md","docs/logs/2026/12-21.md","docs/plans/control-contracts/2026-12-21-1400-1-wi3-surface-close-reason-and-scroll-lock-contract-plan.md","docs/roadmaps/control-contracts-roadmap.md"]
- pass anchors wi3-exec-20261221-anchors exit=0 payload=852927aa1c36f4051768a4b22745432f38c8b5db38acb51603c884f4edf3fd60
- pass guide-audit wi3-exec-20261221-guide-audit exit=0 payload=852927aa1c36f4051768a4b22745432f38c8b5db38acb51603c884f4edf3fd60
- pass docs-garbled wi3-exec-20261221-docs-garbled exit=0 payload=852927aa1c36f4051768a4b22745432f38c8b5db38acb51603c884f4edf3fd60

## Execution

- Executor: wi3executor

## Closure

- dispatch audit #audit-ccwi3-20261221-1-bac6f677 to wi3auditor
- accepted #audit-ccwi3-20261221-1-bac6f677: independent closure audit passed — docs-only Close Reason Contract and §11.5 scroll-lock ownership match live code citations and M1-WI3 scope (six-token closed vocabulary, entry-path classification, no-masquerade rule, X-button and declarative propagation target, honest implementation gap, five shared-hook consumers, no double-lock, ask-first export boundary, owner pointers); all Phase boxes checked; log updated; anchors/guide-audit (169 types/169 rows)/docs-garbled exit 0; no WI3-owned runtime code changes and roadmap WI3 left unticked for coordinator payload=852927aa1c36f4051768a4b22745432f38c8b5db38acb51603c884f4edf3fd60 ownership=whole-files

## Deferred But Adjudicated

### closeReason 运行时传播实现（HookPayload.reason / $closeReason / close(id, reason) / UI reason 透传 / 声明式 payload）

- Classification: `out-of-scope improvement`（契约先行，M1 明确不改行为）
- Why Not Blocking Closure: WI3 的 roadmap 交付物是 closeReason 契约节与滚动锁归属说明（docs-only）；契约已完整写出目标 API/词表/传播路径与当前实现缺口，实际代码改动与回归测试须由后续独立代码计划承接（runtime/flux-react/renderers 行为变化不在 M1 范围）。
- Successor Required: `yes` — 后续 runtime/surface 生命周期实现计划（触发条件：需要对 close reason 做业务分支或扩展 onClose hook 时）。

### 将 `useLockScroll` 提升为 `@nop-chaos/ui` 公共导出

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: 触及 `@nop-chaos/ui` 公共导出面，按 roadmap 属 `ask-first` 独立决策；当前双机制文档化已消除归属模糊。
- Successor Required: `yes` — 仅当出现跨包复用需求且人工批准公共导出变更时另立计划。
