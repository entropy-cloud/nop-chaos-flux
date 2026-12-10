# Bug 173 — carrier 二次编译通道 componentTargets 不可见导致 strict 模式 unvalidated-component-target 误报族

- **Status**: `partially fixed`（crud 面已修，ai 面残留）
- **Date**: 2026-12-07（arm9 R3 + MV 真机复测发现）
- **Severity**: P1 族（strict 验证模式下模板内 `component:*` 语义目标 fail-fast，阻断合法 schema）

## Symptom

Strict 校验（`__FLUX_STRICT_VALIDATION__=1`）下，crud cards/list 模板按钮的 `component:toggleSelection`、ai-widgets-showcase 的 `component:setSenderDraft` 报 `unvalidated-component-target` schema error——尽管目标组件在页面 root 树内真实存在且 root 通道可解析契约。

## Root Cause

派生 carrier（`buildCrudCarrierSchema` 等）对模板子树做二次编译时，`CompileSchemaOptions.componentTargets` 契约映射未透传：compile 通道（`compileSingleNode`）与 root 诊断通道的 componentTargets 可见性不一致，carrier 通道系统性拿不到 owner 契约 → fail-fast 误报。堆栈实证见 `docs/audits/2026-12-07-arm9-R3-crud-selection-scope-fix.md` §一。

## Fix

- **crud 面（已修，arm9 R3）**：`ComponentTargetContract` 入 flux-core；compiler 抽 `collectComponentTargets()` 同喂两通道 + region 子编译继承；crud carrier 经 `crud-definition/contracts.ts` re-declare 本节点契约。回归：`crud-selection-parity.test.tsx` 先红后绿。
- **ai 面（残留，MV-LIVE-003）**：`component:setSenderDraft` 在 ai carrier 仍误报。修复路径：ai carrier 比照 `crud-definition/contracts.ts` 模式补契约 re-declare（successor：AI 渲染器批）。

## Tests

- `apps/playground/src/component-lab/__tests__/crud-selection-parity.test.tsx`（先红 2 failed → 后绿）
- e2e `component-lab-crud-interactions.flux-spec.ts` cards-toggle 段 parity 断言（真机 passed，2026-12-07 MV）
- 残留证据：`ai-widgets-showcase` e2e 失败于 setSenderDraft（`docs/audits/2026-12-07-arm9-MV-live-recheck.md`）
