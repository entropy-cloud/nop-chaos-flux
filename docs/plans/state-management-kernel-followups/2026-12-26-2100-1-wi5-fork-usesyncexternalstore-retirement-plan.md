---
status: active
mission: state-management-kernel-followups
work-item: M2-WI5
verify:
  [
    typecheck-react,
    build-react,
    lint,
    test-react,
    test-runtime,
    test-word-editor,
    test-spreadsheet,
    test-report,
    test-flow-designer,
    test-nop-debugger,
    fork-grep-ledger,
    check,
    plan-status,
  ]
---

# 2026-12-26-2100-1 WI5 fork（useSyncExternalStoreWithSelector）退役裁决与迁移

> Source: `docs/roadmaps/state-management-kernel-followups-roadmap.md` M2 WI5（fork 退役裁决与迁移；Deliverable: fork 退役**或**逐点保留裁定清单 + 迁移回归绿）
> Related: `docs/plans/state-management-kernel/2026-12-24-0700-1-wi9-legacy-state-retirement-plan.md`（来源计划 1）、`docs/plans/state-management-kernel/2026-12-24-0800-1-wi10-owner-doc-sync-plan.md`（来源计划 2）、`docs/logs/2026/12-25.md`、`docs/plans/state-management-kernel/2026-12-24-0300-1-wi7-derived-cell-migration-plan.md`（watch 通道建设先例）

## Current Baseline

- **来源 Deferred 合并引用（三处，逐字）**：
  1. WI9 计划 `## Deferred But Adjudicated` §「useSyncExternalStoreWithSelector fork 退役」（`docs/plans/state-management-kernel/2026-12-24-0700-1-wi9-legacy-state-retirement-plan.md`）：Classification `out-of-scope improvement`；Why Not Blocking Closure 原文：「roadmap WI9 口径为「fork **确认无调用者后**退役」——实测调用者非零（flux-react 内部 5 文件 + nop-debugger/spreadsheet/word-editor/flow-designer/report-designer-renderers + flux-bundle shim，Current Baseline 清单），前提不成立，本 WI 记录证据并拒绝退役。」Successor Required `yes`——**重开事件：「WI11 signal 切换（消费方订阅面迁 `watch` 契约）或 WI10 收口时对调用者清单做迁移裁决；届时 fork 删除 + `flux-bundle/src/use-sync-external-store-shim.ts` 同步裁决」**。WI11 已交付但未触碰 fork（其计划 L36 显式排除），重开事件第二半（调用者清单迁移裁决）即本 WI 的正主。
  2. WI10 计划处置表 fork 行（`docs/plans/state-management-kernel/2026-12-24-0800-1-wi10-owner-doc-sync-plan.md` Phase 3 处置表）：「Decision：调用者清单不迁移（flux-react 5 处 + 跨包 20+ 处在役）、fork 退役归 WI11；**显式关闭"WI10 收口迁移裁决"备选触发**——renderer-runtime.md:190 fork 段复核无"将退役"暗示，无需修订」→ Successor WI11；WI11 未承接，迁移裁决义务落本 WI。
  3. `docs/logs/2026/12-25.md`（WI9 Phase 3 条 + 闭卷总结条）：「fork `useSyncExternalStoreWithSelector` 调用者在册（flux-react：index.tsx/hooks.ts/node-renderer-resolved.tsx/dialog-host.tsx/dialog-host-surface.tsx/hooks/use-form-hooks.ts；跨包：nop-debugger、spreadsheet-renderers ×3、spreadsheet-core、page-designer-renderers、word-editor-renderers ×6、flow-designer-renderers、report-designer-renderers ×2、flux-bundle shim；flux-runtime bug30 测试）→ **不退役**，Deferred 维持」；闭卷条：「fork（useSyncExternalStoreWithSelector）退役 → 调用者清单非零，reopen=调用方归零**或独立迁移**」。
- **LIVE 实测调用者清单（2026-12-26 本起草会话重测，`grep -rn "useSyncExternalStoreWithSelector|use-sync-external-store-with-selector|use-sync-external-store-shim" --include="*.ts" --include="*.tsx" packages apps types`（排除 dist/test）**；命令与完整命中面在 Phase 1 复跑钉死）。**生产面 = 13 个文件 / 29 个调用点 / 2 个再导出面**：
  - **flux-react 同包（6 文件 / 10 点位：9 调用点 + 1 导出面）**：`src/node-renderer-resolved.tsx:39(import),230`（1 调用点，kernel computed 支路 + store-less fallback 支路双形态）；`src/hooks.ts:49,213(useScopeSelector),230(useOwnScopeSelector),267(useCurrentFormModelGeneration)`（3 调用点）；`src/hooks/use-form-hooks.ts:35,77(useFormStoreSelector),109(useCurrentValidationValuesSelector),219(useStableFormErrorQuery 面)`（3 调用点）；`src/dialog-host.tsx:24,131`（1 调用点，surfaceRuntime.store）；`src/dialog-host-surface.tsx:22,38(useSurfaceScopeSnapshot)`（1 调用点，scope-backed）；`src/index.tsx:158`（root 公共再导出面，非调用点）。
  - **跨包消费（7 文件 / 20 调用点，全部经 `@nop-chaos/flux-react` bare import）**：`packages/word-editor-renderers/src/hooks/use-word-editor-state.ts:12,118,125,132,147,154,170`（6 点，editorStore/datasetStore）+ `src/panels/dataset-panel.tsx:2,39,46`（2）+ `src/panels/field-list.tsx:1,15`（1）+ `src/toolbar/page-controls.tsx:10,37,44,50`（3）+ `src/toolbar/ribbon-toolbar.tsx:2,35`（1）= **5 文件 / 13 点**；`packages/spreadsheet-renderers/src/page-renderer.tsx:11,150`（1）+ `src/spreadsheet-interactions/use-snapshot.ts:2,24`（1）= **2 点**；`packages/report-designer-renderers/src/page-renderer.tsx:17,233,430,437`（**3 点**）；`packages/flow-designer-renderers/src/designer-context.ts:3,78(useDesignerSnapshotSelector)`（1）；`packages/nop-debugger/src/panel/hooks.ts:7,48(useDebuggerSnapshot)`（1）。
  - **shim/类型面**：`packages/flux-bundle/src/use-sync-external-store-shim.ts:5`（`@nop-chaos/flux-react` bare 再导出 + 同文件 `export { useSyncExternalStore } from 'react'`；`packages/flux-bundle/vite.config.ts:12` 将其作为 lib entry input）；`types/use-sync-external-store-shim.d.ts:2`（npm specifier `use-sync-external-store/shim/with-selector` 的模块声明面）。
  - **fork 本体**：`packages/flux-react/src/use-sync-external-store-with-selector.ts`（95 行处导出；ref-keyed memo 失效 + revert-on-throw，M0 后 React-Compiler-safe，`renderer-runtime.md:190` 契约钉）。
- **LIVE vs 存档清单差异（重测义务的产出，执行时 Phase 1 复核钉死）**：WI9 存档「spreadsheet-core、page-designer-renderers」两处在 **LIVE 生产面零命中**（spreadsheet-core 无任何 import；page-designer-renderers 仅 `vitest.config.ts:35` babel filter 模式串 + `canvas-prop-edit-refresh.test.tsx:7` 注释文字，无生产 import）；存档「spreadsheet-renderers ×3」实际生产面为 **×2 文件**（第 3 处是 `page-renderer-selector.test.tsx` 测试文件）；存档「report-designer-renderers ×2」实为 **×1 文件 3 调用点**；存档口径为 import 文件数，未区分调用点数——LIVE 口径（本计划）按 **调用点** 计：29 生产调用点 + 2 再导出面。**存档清单不得直接采信，执行时以 Phase 1 复跑结果为唯一裁决输入。**
- **测试/门禁消费面（parity 与回归对象，非生产调用者）**：`packages/flux-react/src/use-sync-external-store-with-selector.test.tsx`（React Compiler 转换面判别器，vitest babel filter `packages/flux-react/vitest.config.ts:28`）+ `src/__tests__/use-sync-external-store-with-selector.test.tsx`（7 条直接单测）；`packages/spreadsheet-renderers/src/page-renderer-selector.test.tsx`、`packages/report-designer-renderers/src/page-renderer-selector.test.tsx`（selector 语义套件）；`packages/word-editor-renderers/src/hooks/use-word-editor-state-mounted.test.tsx`（mock fork 导出）；`packages/flux-runtime/src/__tests__/bug30-lastchange-freshness.test.ts`（消费 NodeRenderer 订阅管线的行为回归，:49 注释引用 fork）；`packages/page-designer-renderers/src/canvas-prop-edit-refresh.test.tsx`（P0-MA5.1-003 b08 形态回归）。
- **机制现状**：WI7（state-management-kernel roadmap）已在 ScopeView 建 `watch(fn, listener, equals)` 通道（`packages/flux-runtime/src/state-kernel/scope-kernel-extensions.ts:106`；scope 级，依赖 auto-collect + equals 剪枝）；`useScopeSelector`（`hooks.ts:154-186`）订阅面**已**走 watch（legacy subscribe 仅为 store 无 kernel 的 fallback），但 React 桥仍经 fork。form/surface store 为 kernel record store（WI9 D-2，快照身份缓存稳定），但 **store 级订阅面无 watch 契约**（watch 是 scope 级通道）；word-editor/spreadsheet/report/flow-designer/nop-debugger 的消费对象为各包自有 plain store（whole-snapshot 替换 + 派生对象逐 tick 重建），无 kernel、无 scope watch。
- **基线**：分支 `smk-followups`；roadmap M2 前序 WI3/WI4 已交付（WI4 计划 Non-Goals 显式把 fork/shim 留给本 WI）；不新增 shim/开关/dual-write（roadmap Cross-Cutting）；parity 门 = 既有 characterization/锁定套件**零修改绿**（Cross-Cutting 测试口径）。

## Goals

- 逐调用点（29 生产调用点 + 2 再导出面 + fork 本体）完成**迁移裁决与执行**：可迁移点迁移到原生 `useSyncExternalStore` 或 kernel `watch` 契约；不可迁移点逐个具名永久保留（Decision + alternatives + residual risk）。
- 迁移后**退役门评估**：若保留点归零 → fork 文件 + shim + 导出面 + 类型声明退役 + grep 零残留；若保留点非零 → fork 以「逐点保留裁定清单」形态在役，清单落账 + reopen 触发具名（roadmap deliverable 的「或」分支，裁决见 Phase 1 Decision D1）。
- parity：消费套件（bug30-lastchange-freshness、双 selector 套件、compiler 判别器、canvas-prop-edit-refresh 等）**零修改绿**；允许新增回归钉（roadmap Cross-Cutting）。

## Non-Goals

- 不给 word-editor/spreadsheet/report/flow-designer/nop-debugger 的自有 plain store 加装 kernel/watch（store 归属包的 store 轨改造，超出本 WI 靶心；见 Decision D3 alternatives）。
- 不改 kernel 冻结契约（`subscribeDeps` 签名、LocalCell/Computed 面）、不新增 shim/开关/dual-write、不留兼容层。
- 不迁移 npm `use-sync-external-store`（roadmap 拒绝清单：npm 1.6.0 同 bug 形态 + CJS/ESM 断裂，flux-bundle shim 注释为证）。
- 不动 flux-bundle zustand 面（WI4 已收口）与 xlang/scheduling store 面。
- 不改 `useScopeSelector`/`NodeRendererResolved` 对外签名与渲染契约（bug30 freshness、selector parity、CF-1 row-locality 行为面原样）。

## Task Route

- Type: `architecture change`（React 订阅桥机制迁移 + 公共导出面去留裁决）
- Owner Docs: `docs/architecture/renderer-runtime.md`（:190 fork 段 + :54 订阅描述；迁移后同步）
- Skill Selection Basis: `git`（worktree 纪律）按需；无其它适用 skill

## Infrastructure And Config Prereqs

- 无 infra prereq；全部验证为本地 pnpm/vitest 命令。
- 无数据迁移。
- 提交交付按 `docs/age-guides/roadmap-goal-execution.md` 由协调者执行（本计划不 commit）。

### verify 键绑定

| frontmatter key      | 真实命令                                                                                                                                                                                                                                              |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `typecheck-react`    | `pnpm --filter @nop-chaos/flux-react typecheck`                                                                                                                                                                                                       |
| `build-react`        | `pnpm --filter @nop-chaos/flux-react build`                                                                                                                                                                                                           |
| `lint`               | `pnpm lint`                                                                                                                                                                                                                                           |
| `test-react`         | `pnpm --filter @nop-chaos/flux-react test`                                                                                                                                                                                                            |
| `test-runtime`       | `pnpm --filter @nop-chaos/flux-runtime test`                                                                                                                                                                                                          |
| `test-word-editor`   | `pnpm --filter @nop-chaos/word-editor-renderers test`                                                                                                                                                                                                 |
| `test-spreadsheet`   | `pnpm --filter @nop-chaos/spreadsheet-renderers test`                                                                                                                                                                                                 |
| `test-report`        | `pnpm --filter @nop-chaos/report-designer-renderers test`                                                                                                                                                                                             |
| `test-flow-designer` | `pnpm --filter @nop-chaos/flow-designer-renderers test`                                                                                                                                                                                               |
| `test-nop-debugger`  | `pnpm --filter @nop-chaos/nop-debugger test`                                                                                                                                                                                                          |
| `fork-grep-ledger`   | `pnpm exec rg -n "useSyncExternalStoreWithSelector\|use-sync-external-store-with-selector\|use-sync-external-store-shim" packages apps types -g "!**/dist/**"` —— 输出与 Phase 3 裁定清单逐条对账（期望 = 清单精确集合；任何清单外命中 = 该键不通过） |
| `check`              | `pnpm check`（零新增命中，超限 = 红）                                                                                                                                                                                                                 |
| `plan-status`        | `node tools/plan-status.mjs --check <本计划>`                                                                                                                                                                                                         |

## Test Strategy

- Tier: **Must automate**（React 订阅桥 = 核心回归路径：bug30 freshness、selector parity、React Compiler 判别器均为既有 CI 判别面；迁移先有既有套件零修改绿作 parity 门，再落新钉）。
- Parity 门：上列消费套件 + flux-react 既有 689 用例面 + 各跨包既有套件**零修改绿**（结构归一 WI 口径；fork 单测两文件随 fork 去留裁定处置，是唯一允许的显式修改点，须随 Decision 落账）。
- 新增回归钉：迁移点各补 1 条「选择语义保持」钉（watch 桥下 selector-isEqual 剪枝、native 桥下快照身份稳定）置于被迁文件的同位测试；fork 若退役，compiler 判别器职责由迁移钉承接并记录映射。

## Phase 1 — LIVE 重测 + 逐点裁决表锁定

Targets: `packages/flux-react/src/`、`packages/{word-editor-renderers,spreadsheet-renderers,report-designer-renderers,flow-designer-renderers,nop-debugger}/src/`、`packages/flux-bundle/src/use-sync-external-store-shim.ts`、`docs/logs/`
Skill: none

- [x] Proof: 复跑 LIVE grep（Current Baseline 同模式、同排除面），产出 `file:line → 调用点 → store 形态（scope-kernel / kernel record store / plain store）` 三列清单；与 Current Baseline 的 29 点清单逐条对账（差异 = 清单修订并记录），清单即后续各 Phase 的唯一裁决输入。
  - 执行会话复跑（2026-12-26 21:0x，`pnpm exec rg -n "useSyncExternalStoreWithSelector|use-sync-external-store-with-selector|use-sync-external-store-shim" packages apps types -g "!**/dist/**"`）：与 Current Baseline 逐条对账**零差异**——生产面 13 文件 / 29 调用点 / 2 再导出面 + fork 本体 + flux-bundle shim/vite entry + types 声明 + 双 vitest.config 模式串 + 6 个测试/注释文件，全部命中一致。注：计划 verify 绑定命令中的 `\|` 在 rg（Rust regex）语义为字面 `|` 字符、零命中；裁决输入按 alternation 语义执行（与 Current Baseline 起草/复核会话同口径），偏差已落账。
- [x] Decision: **D1 结果分支裁决**——基于清单逐点可迁移性判定走 roadmap deliverable 的哪一半：本起草会话预裁决为「**逐点保留裁定清单**」分支（预判：form-store 订阅面 3 点、dialog-host surface-store 1 点与跨包 plain-store 20 点共 24 点无可迁移目标通道——store 级订阅无 scope watch，迁移到原生会因 whole-snapshot 替换失去 selector 缓存而引入重渲染 churn 回归；跨包 store 加装 kernel 属 Non-Goal），fork 本体 + `index.tsx:158` 导出面 + flux-bundle shim + 类型声明**在役保留**；若执行时实测某保留点存在可行迁移通道（如 kernel record store 具备未登记的 watch 面），就地改判迁移并把 D1 分支翻转为「fork 退役 + grep 零残留」，改判必须带 characterization 证据与本条更新。Alternatives：①fork 全退役——要求 29 点全迁，被 store 级无 watch 事实否定；②fork 全保留不迁移内部 5 点——违背「逐调用点迁移裁决」义务，被 roadmap scope 否定。Residual risk：fork 继续承载 M0 语义钉（`renderer-runtime.md:190`），维护面收窄到 kernel-less 消费者但未消失；reopen 触发 = 保留点全部获得 watch/derived 通道（store 轨后续 WI）或 React 原生提供 selector 语义。
  - **执行裁决：保留分支确认（24 keep 维持，D1 不翻转）**。Phase 1 复跑清单零差异；执行期对 6–25 号保留点复核：form/validation store（use-form-hooks 3 点）、dialog-host surface record store（dialog-host.tsx:131）仍为 store 级订阅（watch 为 scope 级通道，`scope-kernel-extensions.ts` 仅挂 scope `watch/computed`），word-editor/spreadsheet/report/flow-designer/nop-debugger 20 点宿主仍为各包 plain store（无 kernel、无 watch 面，characterization = 各包既有 selector 套件与 use-snapshot/designer-context 的 native-vs-fork 并用形态）。无可消除 keep，退役分支不触发。
- [x] Decision: **D2 迁移点裁决表锁定**（逐点 verdict 三选一：`migrate-to-native` / `migrate-to-watch` / `permanent-keep`；每点恰好一个状态，禁止 `optional/consider` 类措辞）——预裁决表（执行时以 Phase 1 清单为准逐行确认或改判，改判带证据）：
  - **执行终态：#1–#5 按 pre-verdict 执行迁移，零改判**。#2（useOwnScopeSelector）经共享桥迁 native 桥（订阅面仍走 `createScopeOwnSubscribe` 快照身份过滤；bridge 层 selector/isEqual 语义与 fork 等价，watch own-read 覆盖性问题因桥不依赖 watch 而消解——订阅通道与选择缓存解耦，无需改判 permanent-keep）。#6–#25 维持 permanent-keep（pre-verdict 即终态）。

  | #     | 调用点（file:line）                                                                                                                                 | store 形态                                                                 | Verdict                              | 依据 / 迁移机制                                                                                                                                                                                                                                                                                                                              |
  | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | 1     | `flux-react/src/hooks.ts:213`（useScopeSelector）                                                                                                   | scope + kernel（watch 在役）                                               | **migrate-to-watch**                 | 订阅面已是 watch；React 桥改 selection-ref + 通知态的内部共享 watch 桥，去掉 USSWS（selector-isEqual 剪枝语义由 watch equals 承接，characterization 对齐）                                                                                                                                                                                   |
  | 2     | `flux-react/src/hooks.ts:230`（useOwnScopeSelector）                                                                                                | own-scope                                                                  | **migrate-to-watch**                 | 同 #1 共享桥；watch 对 own-read 覆盖性执行时实证，不覆盖则就地改判 permanent-keep（记 D2 注记）                                                                                                                                                                                                                                              |
  | 3     | `flux-react/src/hooks.ts:267`（useCurrentFormModelGeneration）                                                                                      | form store 派生代数（数值快照）                                            | **migrate-to-native**                | 快照为 number，`Object.is` 身份即语义，原生 `useSyncExternalStore` 直换                                                                                                                                                                                                                                                                      |
  | 4     | `flux-react/src/node-renderer-resolved.tsx:230`                                                                                                     | kernel computed 支路 + store-less fallback 支路                            | **migrate-to-watch**（经 #1 共享桥） | computed 支路快照 = equals 剪枝后的 resolution 值；fallback 支路沿用既有 `createNodeResolutionFallbackSubscribe`（CF-1 形态原样，fork 语义由共享桥的 equals 承接）；bug30 / selector-parity / canvas-prop-edit-refresh 零修改绿为门                                                                                                          |
  | 5     | `flux-react/src/dialog-host-surface.tsx:38`（useSurfaceScopeSnapshot）                                                                              | scope + kernel                                                             | **migrate-to-watch**                 | scope-backed；`paths` 过滤走 watch 通道 + hint 语义（同 useScopeSelector 先例）                                                                                                                                                                                                                                                              |
  | 6–8   | `flux-react/src/hooks/use-form-hooks.ts:77,109,219`                                                                                                 | form/validation kernel record store，**store 级订阅**，无 scope watch      | **permanent-keep**                   | selector 缓存承载 path 过滤 + 派生值剪枝性能语义；迁移目标通道不存在（watch 是 scope 级）；替代面：①store 加装 watch = Non-Goal store 轨改造；②native = churn 回归；③npm shim = 拒绝清单；④本地私有 re-fork = dual-implementation 禁令。Residual risk：fork 维护面持续覆盖 form 订阅面；reopen = form store 获得 store 级 watch/derived 契约 |
  | 9     | `flux-react/src/dialog-host.tsx:131`                                                                                                                | surface kernel record store（store 级）                                    | **permanent-keep**                   | 同 #6–8 依据（`sameSurfaces` 定制 equals 承载逐项剪枝）；reopen 同上                                                                                                                                                                                                                                                                         |
  | 10–12 | `word-editor-renderers` use-word-editor-state.ts:118,125,132,147,154,170（6 点）                                                                    | plain store（whole-snapshot 替换，selection 逐 tick 重建 + 字段级 equals） | **permanent-keep**                   | 无 kernel/scope；fork 字段级 equals（:132）与 shallowEqual（:154）为防重渲染核心；四替代面同 #6–8。Residual risk：fork 为唯一共享实现（公共导出），上游 React 语义变化时为同步面；reopen = 包内 store 轨改造                                                                                                                                 |
  | 13–17 | `word-editor-renderers` dataset-panel.tsx:39,46 / field-list.tsx:15 / page-controls.tsx:37,44,50 / ribbon-toolbar.tsx:35（7 点）                    | plain store                                                                | **permanent-keep**                   | 同 #10–12                                                                                                                                                                                                                                                                                                                                    |
  | 18–19 | `spreadsheet-renderers` page-renderer.tsx:150 / use-snapshot.ts:24                                                                                  | plain bridge store                                                         | **permanent-keep**                   | 同 #10–12（use-snapshot 同文件已有 native `useSnapshot` 先例：整快照读用 native、selector 读用 fork，形态本身即裁决证据）                                                                                                                                                                                                                    |
  | 20–22 | `report-designer-renderers` page-renderer.tsx:233,430,437                                                                                           | plain store（spreadsheet snapshot + page snapshot）                        | **permanent-keep**                   | 同 #10–12                                                                                                                                                                                                                                                                                                                                    |
  | 23    | `flow-designer-renderers` designer-context.ts:78                                                                                                    | plain DesignerCore store                                                   | **permanent-keep**                   | 同 #10–12（同文件 native `useDesignerFullSnapshot` 先例同 #19）                                                                                                                                                                                                                                                                              |
  | 24    | `nop-debugger` panel/hooks.ts:48                                                                                                                    | plain controller store                                                     | **permanent-keep**                   | 同 #10–12                                                                                                                                                                                                                                                                                                                                    |
  | 25    | `flux-react/src/index.tsx:158` 导出面 + `flux-bundle/src/use-sync-external-store-shim.ts:5` + `types/use-sync-external-store-shim.d.ts` + fork 本体 | 公共面                                                                     | **permanent-keep（随 D1）**          | 保留点非零时为 24 个保留点的唯一共享实现面；`flux-bundle/vite.config.ts:12` entry 输入随之保留                                                                                                                                                                                                                                               |

- [x] Decision: **D3（仅当保留点非零）保留点的 alternatives / residual risk 落账**——统一记录于 D1/D2 注记：alternatives = ①各 plain store 加装 kernel watch（rejected：5 个 store 归属包的 store 轨改造，语义重、超出本 WI 靶心，属后续 WI）；②native + 各包私有 memo-selector（rejected：每包一份手抄 selector 缓存 = dual implementation，违背 Cross-Cutting 单形态裁定）；③npm `use-sync-external-store/with-selector`（rejected：1.6.0 同 bug 形态 + CJS/ESM 断裂，roadmap 拒绝清单）。Residual risk = fork 在役面（见 D1）；**每个保留点的 reopen 触发 = 其宿主 store 获得 watch/derived 通道（store 轨 WI 具名承接）**。
- [x] Proof: D1–D3 裁决落 `docs/logs/2026/{当日记}`（decision-bearing 条目：结果分支 + 保留点计数 + reopen 触发）。
  - `docs/logs/2026/12-26.md` WI5 执行条目落账。

Exit Criteria:

- [x] LIVE 清单与 Current Baseline 对账完成（差异逐条落账），29 点 + 2 面 + fork 本体每点恰好一个 verdict。
- [x] D1–D3 裁决落账（plan + log）。
- [x] 本 Phase 无代码变更（纯裁决）——「No owner-doc update required」（owner doc 同步归 Phase 3）。

## Phase 2 — 迁移执行（migrate 点）+ parity 回归

Targets: `packages/flux-react/src/hooks.ts`、`packages/flux-react/src/node-renderer-resolved.tsx`、`packages/flux-react/src/dialog-host-surface.tsx`、新增内部共享 watch 桥模块（flux-react 同包私有，非公共 shim）
Skill: none

- [x] Add: flux-react 包内私有 **watch 桥 hook**（内部模块，不进公共导出面）：selection-ref + 通知态 + 原生 `useSyncExternalStore` 桥接，承接 `watch(fn, listener, equals)` 的 equals 剪枝与 store-less fallback subscribe 形态；**这不是兼容层**（fork 无 zustand/退役对象关系），是 useScopeSelector 既有 watch 形态的 hook 化抽取；命名与 JSDoc 注明「WI5 迁移面，fork 保留点不经过此桥」。
  - 落地 = `packages/flux-react/src/use-watch-selection.ts`（未入 index.tsx 公共面；JSDoc 注明 WI5 迁移面 + 保留点不经过此桥；selection 缓存按 selector/isEqual/getSnapshot 身份键控，revert-on-throw）。
- [x] Fix: 点 #1（hooks.ts:213 useScopeSelector）改走 watch 桥——对外签名/options/paths hint 语义零改动；删除该点 USSWS 调用。
- [x] Fix: 点 #2（hooks.ts:230 useOwnScopeSelector）改走 watch 桥；watch 对 own-read 不覆盖时按 D2 改判注记回退 permanent-keep（保持该点现状零 diff）。
- [x] Fix: 点 #3（hooks.ts:267 useCurrentFormModelGeneration）改原生 `useSyncExternalStore`（数值快照 + `Object.is`）。
- [x] Fix: 点 #4（node-renderer-resolved.tsx:230）改走 watch 桥：computed 支路快照 = `resolutionComputed.get()`（equals 剪枝在 kernel），fallback 支路沿用 `createNodeResolutionFallbackSubscribe`（CF-1 门控零改动）；删该点 USSWS 调用与 inline eq lambda（eq 提升为模块级 `nodeResolutionSelectionEquals` 稳定身份）。
- [x] Fix: 点 #5（dialog-host-surface.tsx:38 useSurfaceScopeSnapshot）改走 watch 桥（paths 过滤 + hint 语义保持）。
- [x] Proof: 新增回归钉——每迁移点 1 条选择语义钉（watch 桥下 selector/equalityFn 身份变化仍重算且同值零重渲染；native 点快照身份稳定）；compiler 转换面下钉绿（镜像 `vitest.config.ts:28` babel filter 面，如适用）。
  - 新钉 = `src/__tests__/use-watch-selection.test.tsx` 5 条（同值零重渲染 / selector 身份变化同快照必重算 / 等值选择保持 committed 身份 / 订阅-退订-等值剪枝 / selector throw revert-on-throw 后恢复）。compiler 转换面「如适用」判定为不适用：桥模块本身为直白 ref + native `useSyncExternalStore`（无 useMemo 工厂，即 npm 形态 bug 的载体），无 `'use no memo'` 需求；fork 自身的 compiler 判别器套件零修改保留（fork 在役，其判别职责不转移）。
- [x] Proof: parity 门（**零修改**）：`pnpm --filter @nop-chaos/flux-react test` 全绿（含 `use-sync-external-store-with-selector` 两测试文件、hook-subscriptions characterization）；`pnpm --filter @nop-chaos/flux-runtime test` 全绿（含 `bug30-lastchange-freshness.test.ts`、S-01…S-15、wi12 五套件）；`pnpm --filter @nop-chaos/page-designer-renderers test -- canvas-prop-edit-refresh` 绿（P0-MA5.1-003 回归面）；e2e scoped：`pnpm --filter @nop-chaos/flux-test-server exec flux-test run tests/e2e/flux/performance-table-locality.flux-spec.ts` 绿（CF-1 面；Chrome 不可达时如实记 scoped，不得谎报绿）。
  - flux-react：694 passed | 1 skipped（102 files）；flux-runtime：180 files passed | 1 skipped；page-designer-renderers：190 passed（25 files，含 canvas-prop-edit-refresh）；e2e scoped 绿——`flux-test --spec tests/e2e/flux/performance-table-locality.flux-spec.ts` 1 passed 0 failed exit 0（真 Chrome + 本地 dev server :4350；`pnpm --filter … exec flux-test run …` 形态在本包不成立：`run` 非 CLI 子命令、bin 需先 build，实际以 `node packages/flux-test-server/dist/cli.js --spec …` 执行，偏差落账）。
- [x] Proof: `pnpm --filter @nop-chaos/flux-react typecheck` / `build` / `pnpm lint` exit 0。

Exit Criteria:

- [x] 5 个 migrate 点全部离开 fork（grep 该 5 点零命中），24 保留点零 diff。
- [x] parity 套件零修改绿 + 新钉绿 + typecheck/build/lint 绿。
- [x] `docs/logs/` 更新——迁移执行条目（decision-bearing：D2 执行期改判如有——无改判）。

## Phase 3 — 退役门评估 + 裁定清单落账 + owner-doc 同步

Targets: `docs/architecture/renderer-runtime.md`、本计划、`docs/logs/`
Skill: none

- [x] Proof: `fork-grep-ledger` 键执行——输出与裁定清单逐条对账：migrate 点零残留；保留点命中 = 清单精确集合（含 fork 本体、两测试文件、两 vitest.config 模式串、测试注释文字面逐条归类「清单内/注释面」）；任何清单外命中 = 处置后复跑至精确集合。
  - 执行后复跑：5 个 migrate 点（hooks.ts:213/230/267、node-renderer-resolved.tsx:39/230、dialog-host-surface.tsx:22/38）零命中；24 保留点 + fork 本体 + shim/类型声明/双 vite entry + 6 测试/注释文件全部命中一致。唯一新增命中 = `use-watch-selection.ts:10` JSDoc 注释面（引用 fork 名称注明「非兼容层/保留点不经过此桥」，归类「注释面」）。计划绑定命令 `\|` 字面 pipe 语义偏差见 Phase 1 注记（按 alternation 语义判定）。
- [x] Proof: 按 D1 分支收口——「逐点保留裁定清单」分支：fork 保留 + 裁定清单（D2 表终态）落本计划 Phase 3 下方终表 + log；「fork 退役」分支（仅当执行期保留点归零）：删 `use-sync-external-store-with-selector.ts` + `index.tsx:158` 导出 + flux-bundle shim + `types/use-sync-external-store-shim.d.ts` + `vite.config.ts:12` entry 行 + fork 两测试文件，grep 零残留，compiler 判别器职责映射落新钉注记。
  - **D1 = 保留分支**：fork + 导出面 + shim + 类型声明在役；终表见下方「D2 终表（裁定清单终态）」。
- [x] Fix: `docs/architecture/renderer-runtime.md` 同步——:190 fork 段改写为终态（保留点清单形态或退役事实 + reopen 触发）、:54 订阅描述补 watch 桥迁移事实（跨包 plain-store 消费面 fork 在役表述）；`docs/handbook/quick-reference.md` 如有 fork 引用同步复核。历史 audit/plan/log 不改（roadmap Cross-Cutting）。
  - 两处已同步；quick-reference 复核无 fork 直接引用（仅 useScopeSelector 用法行，签名未变），无需改。
- [x] Proof: 全量门禁——`typecheck-react`/`build-react`/`lint` + 五个跨包 `test-*` 键全绿 + `test-react`/`test-runtime` 全绿 + `pnpm check` exit 0（零新增命中，新增超标 = 拆分/登记后才收口）；`plan-status` PASS。
- [x] Proof: 记录-note 评估落 closure log 条目（bug note / lesson 是否撰写，逐项 considered 结论）。
  - bug note：不撰写（无回归/无意外根因，迁移按裁决执行）。lesson：不撰写（「store 级订阅 vs scope 级 watch 通道」事实已在 renderer-runtime.md + 本计划 D1/D3 在案，无新可迁移经验）。

Exit Criteria:

- [x] grep 输出 = 裁定清单精确集合（或退役分支零残留）。
- [x] owner doc 终态同步完成；全量门禁绿（scoped 项如实申报）。
- [x] `docs/logs/` 收口条目落账。

### D2 终表（裁定清单终态，D1 = 逐点保留裁定清单分支）

| #     | 调用点（file:line，Phase 1 复跑后终态行号）                                                                                                         | store 形态                                          | Verdict（终态）                      | 执行结果                                                                               |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- | ------------------------------------ | -------------------------------------------------------------------------------------- |
| 1     | `flux-react/src/hooks.ts:213`（useScopeSelector）                                                                                                   | scope + kernel（watch 在役）                        | **migrate-to-watch**                 | 已迁 `useWatchSelection` 桥（订阅面 watch + hint 预订阅原样）                          |
| 2     | `flux-react/src/hooks.ts:230`（useOwnScopeSelector）                                                                                                | own-scope                                           | **migrate-to-watch**                 | 已迁桥（订阅面 `createScopeOwnSubscribe` 原样，选择缓存入桥）                          |
| 3     | `flux-react/src/hooks.ts:267`（useCurrentFormModelGeneration）                                                                                      | form store 派生代数（数值快照）                     | **migrate-to-native**                | 已迁原生 `useSyncExternalStore`（`Object.is` 身份即语义）                              |
| 4     | `flux-react/src/node-renderer-resolved.tsx:230`                                                                                                     | kernel computed 支路 + store-less fallback 支路     | **migrate-to-watch**（经 #1 共享桥） | 已迁桥（eq 提升模块级稳定身份；CF-1 fallback 原样）                                    |
| 5     | `flux-react/src/dialog-host-surface.tsx:38`（useSurfaceScopeSnapshot）                                                                              | scope + kernel                                      | **migrate-to-watch**                 | 已迁桥（paths 过滤 + shallowEqual equals 原样）                                        |
| 6–8   | `flux-react/src/hooks/use-form-hooks.ts:77,109,219`                                                                                                 | form/validation kernel record store（store 级订阅） | **permanent-keep**                   | 零 diff（reopen = form/validation store 获 store 级 watch/derived 契约）               |
| 9     | `flux-react/src/dialog-host.tsx:131`                                                                                                                | surface kernel record store（store 级）             | **permanent-keep**                   | 零 diff（reopen 同上）                                                                 |
| 10–12 | `word-editor-renderers` use-word-editor-state.ts:118,125,132,147,154,170                                                                            | plain store                                         | **permanent-keep**                   | 零 diff（reopen = 包内 store 轨改造）                                                  |
| 13–17 | `word-editor-renderers` dataset-panel.tsx:39,46 / field-list.tsx:15 / page-controls.tsx:37,44,50 / ribbon-toolbar.tsx:35                            | plain store                                         | **permanent-keep**                   | 零 diff（reopen 同上）                                                                 |
| 18–19 | `spreadsheet-renderers` page-renderer.tsx:150 / use-snapshot.ts:24                                                                                  | plain bridge store                                  | **permanent-keep**                   | 零 diff（reopen 同上）                                                                 |
| 20–22 | `report-designer-renderers` page-renderer.tsx:233,430,437                                                                                           | plain store                                         | **permanent-keep**                   | 零 diff（reopen 同上）                                                                 |
| 23    | `flow-designer-renderers` designer-context.ts:78                                                                                                    | plain DesignerCore store                            | **permanent-keep**                   | 零 diff（reopen 同上）                                                                 |
| 24    | `nop-debugger` panel/hooks.ts:48                                                                                                                    | plain controller store                              | **permanent-keep**                   | 零 diff（reopen 同上）                                                                 |
| 25    | `flux-react/src/index.tsx:158` 导出面 + `flux-bundle/src/use-sync-external-store-shim.ts:5` + `types/use-sync-external-store-shim.d.ts` + fork 本体 | 公共面                                              | **permanent-keep（随 D1）**          | 零 diff（24 个保留点的唯一共享实现面；`flux-bundle/vite.config.ts:12` entry 随之保留） |

## Execution

- Executor: wi5-executor

## Draft Review Record

- dispatch review #review-20261226-wi5-fork-usesyncexternalstore-retirement-plan-1-15f8f190 to wi5-reviewer
- 2026-12-26：iteration 1，共识 approved #review-20261226-wi5-fork-usesyncexternalstore-retirement-plan-1-15f8f190
  - 独立复核（非起草会话）：LIVE grep 重测与 Current Baseline 完全对账——生产面 13 文件 / 29 调用点 / 2 再导出面逐点核对命中（flux-react 9 点、word-editor 13 点、spreadsheet 2 点、report 3 点、flow-designer 1 点、nop-debugger 1 点）；存档清单差异修正（spreadsheet-core 零 import、page-designer-renderers 仅 vitest.config:35 模式串 + 测试注释、spreadsheet ×2 文件、report ×1 文件 3 点）全部属实。
  - watch 桥方案核验：`scope-kernel-extensions.ts:106` watch(fn, listener, equals) 在役；hooks.ts:150-190 已有 selection-ref + hint 预订阅 + watch equals 剪枝的等价 subscribe 形态，桥为既有形态的 hook 化抽取、非兼容 shim；gates 齐备（bug30-lastchange-freshness.test.ts、双 page-renderer-selector 套件、performance-table-locality.flux-spec.ts、canvas-prop-edit-refresh.test.tsx）。
  - permanent-keep 抽样核验：use-form-hooks 3 点与 dialog-host:131 为 store 级订阅、watch 为 scope 级通道，迁移目标确实不存在；word-editor 13 点 plain store（含字段级 equals/shallowEqual 防 churn 语义）替代面四条均被实质否定（非 lazy dismissal），每族 reopen 触发具名（宿主 store 获得 watch/derived 通道或 React 原生 selector 语义）。#2/#4 自带执行期改判回退路径，D1 翻转条件明确，Phase 3 保留退役 + grep 零残留分支——与 roadmap「退役**或**裁定清单」交付一致。
  - 机械项：verify 键绑定抽检 4/13（typecheck-react/test-runtime/test-word-editor/fork-grep-ledger，包名与脚本均实存）；parity 口径（零修改绿 + 唯一允许修改 = fork 两测试文件）与 roadmap Cross-Cutting 一致；Test Strategy = Must automate；receipt 区齐备；Draft Review Record 本审查前为空；renderer-runtime.md:190/:54 两处同步目标实存。
  - plan-status --check：receipt integrity PASS；其余为 draft 态预期未交付项（verifications/executor/closure 未跑，非缺陷）。

## Verification

- pass typecheck-react runId-wi5-exec-20261226 exit=0 payload=41607337be55d50692b98f2aabcfd70bbc8450477ab7fd1d683cc93cdec8d4dd
  - `pnpm --filter @nop-chaos/flux-react typecheck`
- pass build-react runId-wi5-exec-20261226 exit=0 payload=41607337be55d50692b98f2aabcfd70bbc8450477ab7fd1d683cc93cdec8d4dd
  - `pnpm --filter @nop-chaos/flux-react build`
- pass lint runId-wi5-exec-20261226 exit=0 payload=41607337be55d50692b98f2aabcfd70bbc8450477ab7fd1d683cc93cdec8d4dd
  - `pnpm lint`（49/49 tasks successful）
- pass test-react runId-wi5-exec-20261226 exit=0 payload=41607337be55d50692b98f2aabcfd70bbc8450477ab7fd1d683cc93cdec8d4dd
  - 694 passed | 1 skipped（102 files），含 fork 两测试套件零修改、新钉 use-watch-selection 5 条
- pass test-runtime runId-wi5-exec-20261226 exit=0 payload=41607337be55d50692b98f2aabcfd70bbc8450477ab7fd1d683cc93cdec8d4dd
  - 180 files passed | 1 skipped，含 bug30-lastchange-freshness / S-01…S-15 / wi12 套件零修改
- pass test-word-editor runId-wi5-exec-20261226 exit=0 payload=41607337be55d50692b98f2aabcfd70bbc8450477ab7fd1d683cc93cdec8d4dd
  - 173 passed（27 files），零修改
- pass test-spreadsheet runId-wi5-exec-20261226 exit=0 payload=41607337be55d50692b98f2aabcfd70bbc8450477ab7fd1d683cc93cdec8d4dd
  - 194 passed（29 files），零修改
- pass test-report runId-wi5-exec-20261226 exit=0 payload=41607337be55d50692b98f2aabcfd70bbc8450477ab7fd1d683cc93cdec8d4dd
  - 224 passed（23 files），零修改
- pass test-flow-designer runId-wi5-exec-20261226 exit=0 payload=41607337be55d50692b98f2aabcfd70bbc8450477ab7fd1d683cc93cdec8d4dd
  - 329 passed（55 files），零修改
- pass test-nop-debugger runId-wi5-exec-20261226 exit=0 payload=41607337be55d50692b98f2aabcfd70bbc8450477ab7fd1d683cc93cdec8d4dd
  - 404 passed（56 files），零修改
- pass fork-grep-ledger runId-wi5-exec-20261226 exit=0 payload=41607337be55d50692b98f2aabcfd70bbc8450477ab7fd1d683cc93cdec8d4dd
  - alternation 语义复跑：migrate 5 点零命中，保留点/公共面/测试注释面 = 清单精确集合 + 1 条新 JSDoc 注释面（use-watch-selection.ts:10，归类「注释面」）；绑定命令 `\|` 字面 pipe 语义偏差见 Phase 1 注记
- pass check runId-wi5-exec-20261226 exit=0 payload=41607337be55d50692b98f2aabcfd70bbc8450477ab7fd1d683cc93cdec8d4dd
  - `pnpm check`（零新增命中；scripts 测试段 436 passed）
- pass plan-status runId-wi5-exec-20261226 exit=0 payload=41607337be55d50692b98f2aabcfd70bbc8450477ab7fd1d683cc93cdec8d4dd
  - `node tools/plan-status.mjs --check docs/plans/state-management-kernel-followups/2026-12-26-2100-1-wi5-fork-usesyncexternalstore-retirement-plan.md` → receipt integrity PASS（执行后复跑确认）
- e2e scoped（CF-1 面，非 frontmatter 键）：`node packages/flux-test-server/dist/cli.js --spec tests/e2e/flux/performance-table-locality.flux-spec.ts` → 1 passed 0 failed，exit 0（真 Chrome + 本地 dev server；runId-wi5-exec-20261226）

- payload 41607337be55d50692b98f2aabcfd70bbc8450477ab7fd1d683cc93cdec8d4dd base=ab87cd411509f9e625a3abcedf6cd51f7e6795da paths=["docs/plans/state-management-kernel-followups/2026-12-26-2100-1-wi5-fork-usesyncexternalstore-retirement-plan.md","docs/architecture/renderer-runtime.md","docs/logs/2026/12-26.md","packages/flux-react/src/hooks.ts","packages/flux-react/src/node-renderer-resolved.tsx","packages/flux-react/src/dialog-host-surface.tsx","packages/flux-react/src/use-watch-selection.ts","packages/flux-react/src/__tests__/use-watch-selection.test.tsx"]

## Closure

- dispatch audit #audit-20261226-wi5-fork-usesyncexternalstore-retirement-plan-1-41607337 to wi5-auditor
- accepted #audit-20261226-wi5-fork-usesyncexternalstore-retirement-plan-1-41607337 payload=41607337be55d50692b98f2aabcfd70bbc8450477ab7fd1d683cc93cdec8d4dd ownership=whole-files

## Deferred But Adjudicated

### fork 完全退役（保留点 24 个的 store 级 watch/derived 通道化）

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: 24 个保留点的迁移目标通道（store 级 watch / plain-store kernel 化）不存在于当前基线，为其改造属 5 个 store 归属包的 store 轨工作，超出本 WI 靶心（D1/D3 裁决）；fork 在役为保留点的唯一共享实现，非兼容层。
- Successor Required: `yes`——重开事件：保留点宿主 store（form/validation store、surface store、word-editor/spreadsheet/report/flow-designer/nop-debugger plain store）任一获得 store 级 watch/derived 契约（后续 store 轨 WI 具名承接）或 React 原生提供 selector 语义；届时按 D2 表逐点改判迁移并重评 D1 分支。
