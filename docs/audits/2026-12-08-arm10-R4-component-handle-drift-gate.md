# Arm10 R4 执行报告 — P1-MA1.3-001 ComponentHandle 全族 drift-gate

日期：2026-12-08 · 状态：完成（待 closure audit） · 依据：`docs/audits/2026-12-08-arm10-MR1.0-adjudication.md` §三 R4 行、`docs/audits/2026-12-08-arm10-MA1.3-deferred-adjudication.md` 候选①、arm9 R1 先例 `docs/audits/2026-12-07-arm9-R1-ai-chat-capability-fix.md`。

## 1. live 站点重枚举（不照抄裁决卡，grep 实证）

重枚举方法：`grep "methods:\s*\[" packages/*/src`（字面量站点）+ `grep "useInputComponentHandle|useStandardFieldHandle|useSurfaceComponentHandle|createComponentHandle"`（全族消费站点）+ `grep "componentCapabilityContracts"`（声明面）。

| 站点                                      | 分发面（methods 硬编码/常量）                                                                                      | 声明面（契约）                                                                     | R4 前 | R4 后                                                                                                   |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- | ----- | ------------------------------------------------------------------------------------------------------- |
| cron-editor                               | `flux-renderers-form/src/renderers/cron-editor-renderer.tsx:116`（原 `['clear','reset','focus'] as const` 字面量） | `cron-editor-renderer-definitions.ts:121`（内联字面量契约）                        | 无钉  | `cron-editor-capability-contracts.ts` 单一源 + 钉                                                       |
| picker                                    | `flux-renderers-form-advanced/src/picker-renderer.tsx:485`（原 `['open','clear']` 字面量）                         | `picker-renderer-definition.ts:18`（内联）                                         | 无钉  | `picker-capability-contracts.ts` + 钉                                                                   |
| surface（dialog/drawer/command-palette）  | `flux-renderers-basic/src/use-surface-renderer.ts:482`（原 `['open','close','toggle']` 字面量）                    | `surface-renderer-definitions.ts` 三处引用 `surfaceHandleCapabilityContracts` 常量 | 无钉  | 上移 `surface-handle-capability-contracts.ts`（避免 renderer→definitions→dialog→renderer 循环导入）+ 钉 |
| barcode-input                             | `flux-renderers-scheduling/src/barcode-input/barcode-input.tsx:234`（原 6 方法字面量，全仓最长）                   | `scheduling-renderer-definitions-aux.ts:320`（内联 6 契约）                        | 无钉  | `barcode-input-capability-contracts.ts` + 钉                                                            |
| code-editor（清扫顺带项，裁决卡附带站点） | `code-editor-renderer/use-code-editor-handle.ts:14` `SUPPORTED_METHODS`（已常量，自管 ComponentHandle.invoke）     | `code-editor-renderer.tsx:547` `codeEditorCapabilityContracts`（已常量，未导出）   | 无钉  | 导出常量 + 钉（`__tests__/code-editor-handle-drift.test.ts`）                                           |

裁决卡"附带站点"核实：`flux-renderers-3d/src/test-support/renderer-test-support.tsx` 仅创建 `createComponentHandleRegistry`，**无 methods 表**，非漂移站点（清扫不适用）；industrial test-support 同。

## 2. 修复面

### 2.1 共享对账工具（ai 包钉的去参数化）

- 新增 `packages/flux-core/src/capability-contract-drift.ts`：`collectCapabilityContractDrift(contracts, methods) → CapabilityContractDriftIssue[]`，四类问题：`missing-contract`（分发了无契约）、`extra-contract`（契约了不分发）、`order-mismatch`、`missing-displayName`。从 `@nop-chaos/flux-core` barrel 导出。
- 单测 `packages/flux-core/src/capability-contract-drift.test.ts`（4 用例，全绿）。

### 2.2 站点常量化（契约常量为单一源，methods 派生 `contracts.map(c => c.id)`）

四个新 sibling 模块（契约常量 `as const satisfies readonly CapabilityContract[]` + 派生 methods 常量）：

1. `flux-renderers-form/src/renderers/cron-editor-capability-contracts.ts`：`CRON_EDITOR_CAPABILITY_CONTRACTS` / `CRON_EDITOR_HANDLE_METHODS`
2. `flux-renderers-form-advanced/src/picker-capability-contracts.ts`：`PICKER_CAPABILITY_CONTRACTS` / `PICKER_HANDLE_METHODS`
3. `flux-renderers-basic/src/surface-handle-capability-contracts.ts`：`SURFACE_CAPABILITY_CONTRACTS` / `SURFACE_HANDLE_METHODS`
4. `flux-renderers-scheduling/src/barcode-input/barcode-input-capability-contracts.ts`：`BARCODE_INPUT_CAPABILITY_CONTRACTS` / `BARCODE_INPUT_HANDLE_METHODS`

接线：四处 renderer 分发面改引 methods 常量；四处声明面契约字面量删除、改引契约常量（surface definitions 的 `surfaceHandleCapabilityContracts` 别名指向共享常量；barcode aux 原注释更新为 R4 口径）。**由于 methods 由契约派生，set/order 漂移在常量内部不可能发生；钉的职责变为防"定义面脱离常量重新内联/手改"**。

### 2.3 drift 钉（5 枚，全部含 `collectCapabilityContractDrift(...) === []` 断言 + `contracts).toBe(constant)` 引用同一性断言）

- `flux-renderers-form/src/renderers/__tests__/cron-editor-handle-drift.test.ts`
- `flux-renderers-form-advanced/src/__tests__/picker-handle-drift.test.ts`
- `flux-renderers-basic/src/__tests__/surface-handle-drift.test.ts`（覆盖 dialog/drawer/command-palette 三定义）
- `flux-renderers-scheduling/src/barcode-input/barcode-input-handle-drift.test.ts`
- `flux-code-editor/src/__tests__/code-editor-handle-drift.test.ts`（清扫顺带）

注：form 包已有的 `__tests__/component-handle-contracts.test.ts`（X1）钉的是"声明面 vs 字面量期望"，不比对分发面，与本轮钉互补不冲突。

## 3. 先红后绿证据

**红 1（钉引用尚不存在常量）**：常量化落地前运行 4 包 `--grep "arm10 R4"`，flux-renderers-form 立即失败：

```
ERR_PNPM_RECURSIVE_RUN_FIRST_FAIL @nop-chaos/flux-renderers-form@0.1.0 test: `vitest run "--" "--run" "--grep" "arm10 R4"`
Exit status 1   # (cron-editor-capability-contracts.js 模块不存在，套件加载失败)
```

同批 form-advanced / basic 亦 `Exit status 1`（无常量可引）。

**红 2（变证漂移抓捕）**：将 `scheduling-renderer-definitions-aux.ts` 的 barcode 契约临时改回 5 条内联字面量（删除 `focus`），单跑 `barcode-input-handle-drift.test.ts`：

```
 FAIL ... > declaration face is exactly the dispatch table (no drift)
AssertionError: expected [ { kind: 'missing-contract', …(2) } ] to deeply equal []
- []  + [{ kind: 'missing-contract', method: 'focus',
           detail: 'method "focus" is dispatched by the handle but has no componentCapabilityContracts entry' }]
 FAIL ... > the definition references the shared constant, not a re-declared literal
AssertionError: expected [...] to be [...] // Object.is equality
 Test Files  1 failed (1)
```

回退后复绿（3/3 passed）。注：先尝试变异派生常量本身（删 `focus` 条目）——钉仍绿，因为 methods 由契约常量派生，两面同步变异不构成漂移；这恰好实证了"契约常量为单一源"设计的不可漂移性，钉真正守卫的是定义面/分发面脱离共享常量的回归路径。另 flux-core 单测自身经历一次红→绿（`order-mismatch` 用例首版期望写错，已修正）。

**结论**：钉既能抓"常量缺失/未接线"（红 1）也能抓真实契约↔分发漂移（红 2）。

## 4. check 静态门禁升级评估：不升级

理由：

1. methods 常量现在由契约常量派生（`.map(c => c.id)`），常量内部漂移在类型+运行两层不可能；钉守卫的剩余面（定义面脱离常量）由 `toBe` 引用同一性断言精确覆盖。
2. 该不变量是"包内源码一致性"，vitest 钉已随 `pnpm test` 每次全量执行，静态 check 门禁不会捕获更多；升级需在 check 链新增条目并登记 governance，成本大于收益。
3. ai（arm9 R1）/industrial 既有钉保持原样（未迁到新工具，避免无关 churn；新工具覆盖 R4 新钉）。

## 5. 全仓同族清扫证据表

`grep "methods:\s*\['"` 全仓（非测试）**零剩余字面量**（R4 前 4 处全部常量化）。其余 handle 消费站点全部已用命名常量（plan 748 先期落地）：

| 消费站点                                                                                                                                         | methods 来源                            | 声明面                                                   | 状态                                                                                                       |
| ------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------- | -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| form 全部字段 renderer（input/textarea/select/checkbox-group/date-range/rating/slider/period/signature/verification/markdown-editor/org 等 20+） | 各文件局部 `*_METHODS` 常量             | `*_definitions*.ts` `FOCUS_ONLY_CAPABILITY_CONTRACTS` 等 | 已常量化（748）；声明↔分发跨文件对齐由 X1 契约测试字面量期望间接钉住，未逐对钉（超出 R4 范围，登记 watch） |
| form-advanced（editor/upload/tree/array-item）                                                                                                   | `EDITOR_METHODS` 等常量                 | 同上模式                                                 | 同上                                                                                                       |
| basic button                                                                                                                                     | `BUTTON_METHODS`                        | button 定义                                              | 同上                                                                                                       |
| dashboard editor                                                                                                                                 | `EDITOR_HANDLE_METHODS`（arm9 R1 已钉） | dashboard-editor-definitions                             | 已钉                                                                                                       |
| ai ai-chat                                                                                                                                       | `AI_COMPONENT_METHODS`（arm9 R1 已钉）  | p0-renderer-bindings                                     | 已钉                                                                                                       |
| code-editor                                                                                                                                      | `SUPPORTED_METHODS`                     | `codeEditorCapabilityContracts`                          | 本轮补钉                                                                                                   |
| 3d / industrial test-support                                                                                                                     | 无 methods 表（仅 registry）            | —                                                        | 非站点                                                                                                     |

漏网检查：`grep -rn "methods:\s*\[" packages/*/src --include=*.ts --include=*.tsx | grep -v test` 在 R4 后运行结果为空——**无漏网站点**。

## 6. 验证记录

- 涉包 typecheck（flux-core / form / form-advanced / basic / scheduling / code-editor）：全过
- `pnpm --filter @nop-chaos/flux-core build`：过；flux-core `capability-contract-drift` 单测：4/4 过
- 全仓 `pnpm typecheck` / `pnpm build`：过（后台批跑，exit 0）
- 4 包全量单测（R4 改后完整跑）：form 135 files / 1141 tests、form-advanced 176 files / 1117 tests、basic 71 files / 553 tests、scheduling 127 files / 1135 tests —— 全绿零失败
- 5 枚 drift 钉单文件复跑：cron(2)、picker(2)、surface(2)、barcode(3)、code-editor(2) —— 全绿

## 7. non-goals / 移交

- 未改任何 runtime 行为（纯声明面/常量重构 + 测试）。
- arm9 R1 §5 strict 编译期判别钉继续 Deferred（裁决卡 non-goals 明示）。
- form/form-advanced 既有常量站点的逐对声明↔分发钉（X1 已有字面量期望间接覆盖）未逐一迁移到新工具——登记为 watch，非本 R 范围。
