---
status: active
mission: control-contracts
work-item: M1-WI7
verify: [typecheck-affected, build-affected, lint, tests, anchors, guide-audit, docs-garbled]
---

# 2026-12-21 WI7 事件派发契约收口计划

> Source: `docs/roadmaps/control-contracts-roadmap.md` M1-WI7
> Related: `docs/architecture/field-onchange-event-dispatch.md`、`docs/architecture/nested-schema-field-classification.md`、`flux-guide/README.md` §5

## Current Baseline

- **真实缺陷（live 核实）**：
  - `packages/flux-core/src/constants.ts:34-41` 的 `COMMON_EVENT_FIELDS` 声明 6 个通用值控件事件：`onChange`/`onBlur`/`onFocus`/`onKeyDown`/`onKeyUp`/`onInput`；`constants.test.ts:62-85` 锁定 6 个（size=6）。
  - `flux-guide/README.md:379-381` 写“所有表单值控件都支持：`onChange`、`onBlur`、`onFocus`、`onInput`、`onKeyDown`、`onKeyUp`。”
  - 实际统一派发 `packages/flux-renderers-form/src/field-utils/field-handlers.tsx:363-413`：`FieldEventPayload = { name, value }`，`dispatchFieldEvent` 只接受 `'onChange' | 'onBlur'`，`wrappedHandlers` 只包装 `onChange` 与 `onBlur`（`:463-495`）；生产代码无统一 `onFocus`/`onKeyDown`/`onKeyUp`/`onInput` schema action 派发（个别 renderer 显式声明的事件，如 `flux-code-editor` 的 `onFocus`，由该 renderer 自己派发，不走通用词表统一承诺）。
  - compiler 词表消费：`packages/flux-compiler/src/schema-compiler/fields.ts:11,52` 与 `shape-validation-utils.ts:4,43` 使用 `COMMON_EVENT_FIELDS` 接受未显式声明的事件；`schema-compiler-event-declaration.test.ts:140-152,263-273` 当前断言 6 个事件均被接受/进入 accepted keys。
- **命名/语义裁定输入**（`docs/analysis/2026-12-20-widget-system/flux-comparison-plan.md:206`）：`onChange` 是唯一值提交入口，`onInput` 不得承担最终值；若存在原始输入模式，`onInput` 只能作为渲染器显式声明的中间态通知，不属于所有值控件的通用词表。
- **约束**：本 WI 的目标是“事件契约裁定 + 派发/声明一致”，可选择补齐 6 事件派发或收窄声明。收窄为 `onChange`/`onBlur` 与实际统一派发/现有测试面一致，且不引入未定 payload/行为；渲染器自有事件仍可通过 `RendererDefinition.slots` 显式声明（如 `flux-code-editor` `onFocus`）。
- **环境基线**：全量 `pnpm typecheck`/`pnpm build` 自 WI6 起存在未触及的既有失败 `apps/playground/vite.config.ts:7,8` TS5097（`git status/diff -- apps/playground` 空，非本 WI 引起）；本 plan 使用受影响包验证，不声称 full-green（见 Verification scope note）。
- 涉及文件当前无既有未提交脏改动（执行前核对 `git status`）。

## Goals

- 在 `docs/architecture/field-onchange-event-dispatch.md` 新增 **WI7 裁定（事件词表收窄）** 节：裁定 `COMMON_EVENT_FIELDS` 收窄为 `onChange`、`onBlur` 两个真正统一派发的事件；说明拒绝补齐 6 事件派发的理由（payload 形状/多 renderer DOM 转发未定，19 个 renderer 的行为扩展超出契约收口，当前无 demand）；明确 `onChange` 是表单值唯一提交入口、`onInput` 不是通用值事件（若某 renderer 需要应显式声明并标明 raw 中间态，不承担最终值）；其余事件由具体 renderer `slots` 显式声明。
- 将 `packages/flux-core/src/constants.ts` 的 `COMMON_EVENT_FIELDS` 收窄为 2（保留 `onChange`/`onBlur`），同步 `constants.test.ts`；更新 `flux-compiler` 事件声明测试：仅 `onChange`/`onBlur` 词表事件免声明；`onFocus`/`onInput`/`onKeyDown`/`onKeyUp` 在 closed renderer 上未声明时是 unknown-property，显式声明的 renderer 事件（如 `onClick`/code-editor `onFocus`）仍合法。
- 同步 `docs/architecture/nested-schema-field-classification.md:178` 的 6 事件描述与 `flux-guide/README.md` §5（所有值控件支持只有 `onChange`/`onBlur`；其他事件由 renderer 显式声明；`onChange` 唯一值入口/`onInput` 非通用值事件）。
- 记录聚合日志并通过受影响包 typecheck/build、全量 lint、focused tests 与文档校验；不改 renderer 运行时派发逻辑与 payload。

## Non-Goals

- 不实现 `onFocus`/`onKeyDown`/`onKeyUp`/`onInput` 的统一字段派发，不改 `field-handlers.tsx` 包装逻辑/载荷/顺序。
- 不删除或修改 renderer 自有显式事件（如 `flux-code-editor` 的 `onFocus`、button 的 `onClick`、组件事件槽）。
- 不新增公共 API/类型/事件字段，不改编译管线结构。
- 不修改 `docs/analysis/`（仅引用其 `onChange` 唯一值入口结论作为裁定输入；不编辑已有 dirty 分析文件）。
- 不修复既有 `apps/playground/vite.config.ts` TS5097（与本 WI 无关，保持未触碰；验证范围限定受影响包并记录）。

## Test Strategy

- Tier: **Must automate** — 公共常量词表与编译校验契约变更，focused 测试先红后绿（更新 `constants.test.ts`、`schema-compiler-event-declaration.test.ts` 期望后再改常量）。
- Proof items precede Fix items in each implementation phase.
- Final verification: affected 包 typecheck/build、全量 `pnpm lint`、focused vitest（core constants、compiler event declaration、form field event dispatch）、文档 anchors/guide-audit/docs-garbled。

## Task Route

- Type: `architecture change`（公共常量词表与编译校验契约收窄；无运行时行为扩展）
- Owner Docs: `docs/architecture/field-onchange-event-dispatch.md`、`docs/architecture/nested-schema-field-classification.md`、`flux-guide/README.md` §5
- Skill Selection Basis: 无适用 skill；按 `docs/age-guides/plan-authoring-and-execution.md` 执行。

## Infrastructure And Config Prereqs

- 无 infra prereqs；无需新依赖。
- 验证命令（`verify` 键对应）：
  - `typecheck-affected`: `pnpm --filter @nop-chaos/flux-core typecheck && pnpm --filter @nop-chaos/flux-compiler typecheck && pnpm --filter @nop-chaos/flux-renderers-form typecheck`
  - `build-affected`: `pnpm --filter @nop-chaos/flux-core build && pnpm --filter @nop-chaos/flux-compiler build && pnpm --filter @nop-chaos/flux-renderers-form build`
  - `lint`: `pnpm lint`
  - `tests`: `pnpm --filter @nop-chaos/flux-core exec vitest run src/constants.test.ts && pnpm --filter @nop-chaos/flux-compiler test && pnpm --filter @nop-chaos/flux-renderers-form exec vitest run src/__tests__/form-field-event-dispatch.test.tsx`
  - `anchors`: `node scripts/check-active-doc-code-anchors.mjs`
  - `guide-audit`: `pnpm --dir flux-guide run audit`
  - `docs-garbled`: `node scripts/check-docs-garbled.mjs`
- Verification scope note：全量 `pnpm typecheck`/`pnpm build` 已知在未触碰的 `apps/playground/vite.config.ts:7,8` 报 TS5097（WI6 基线实测 48/49、47/49）；本 WI 只验证受影响包 + 全量 lint + focused tests + 文档校验，并记录“verification scope limited / no full-green claim”。

## Phase 1 — 裁定与测试先行（flux-core + compiler）

Targets: `packages/flux-core/src/constants.ts`、`packages/flux-core/src/constants.test.ts`、`packages/flux-compiler/src/schema-compiler-event-declaration.test.ts`
Skill: none

- [x] Decision: 在 `docs/architecture/field-onchange-event-dispatch.md` 追加裁定记录（可在 Phase 2 同时落文）：选择**收窄通用事件词表**而非补齐 6 事件派发；`COMMON_EVENT_FIELDS` 只保留统一派发已实现的 `onChange`/`onBlur`；替代方案（为 onFocus/onKeyDown/onKeyUp/onInput 补统一 DOM 转发）因 payload 契约未定、需触及 19 个 renderer 行为且无真实 demand 而拒绝；残余风险：既有 schema 若在通用值控件上写 `onFocus`/`onKeyDown`/`onKeyUp`/`onInput` 将失去通用 event 分类/schema action 校验——在 `unknownPropPolicy: 'closed'` 或 `strictMode` 下报 unknown-property；在 open-model 且非 strict 的 renderer 上会静默落回普通 prop（无诊断、不派发 action），需改用 renderer 显式声明事件或另立项；`onChange` 仍是唯一值提交入口，`onInput` 不得承载最终值。
- [x] Proof (failing-first): 先更新 `packages/flux-core/src/constants.test.ts` 期望词表恰为 `['onChange','onBlur']`（size=2；排除 onFocus/onKeyDown/onKeyUp/onInput/onClick/onEvent）与 `packages/flux-compiler/src/schema-compiler-event-declaration.test.ts`（仅 onChange/onBlur 免声明 accepted；closed renderer 上未声明的 onFocus/onInput/onKeyDown/onKeyUp 报 unknown-property；显式声明事件如 onFocus 仍合法）；运行 focused tests 应失败，记录失败证据。
- [x] Fix: `constants.ts` 将 `COMMON_EVENT_FIELDS` 收窄为 `onChange`/`onBlur` 两项并更新注释（通用事件词表只含统一派发事件；renderer 特有事件在 slots 显式声明）。
- [x] Proof: 运行 `pnpm --filter @nop-chaos/flux-core exec vitest run src/constants.test.ts`、`pnpm --filter @nop-chaos/flux-compiler test` 通过（含 event-declaration 与其它 shape-validation 回归）。

Exit Criteria:

- [x] `COMMON_EVENT_FIELDS` 恰为 `onChange`/`onBlur`，与统一派发 `field-handlers.tsx` 一致。
- [x] 编译测试锁定：词表外 onXxx 未声明 → closed renderer unknown-property；显式声明事件仍合法。
- [x] 无 renderer 运行时派发改动；无日志条目（聚合在 Phase 3）。

## Phase 2 — 文档裁定、guide 与架构说明同步

Targets: `docs/architecture/field-onchange-event-dispatch.md`、`docs/architecture/nested-schema-field-classification.md`、`flux-guide/README.md`、`docs/components/markdown-editor/design.md`、`docs/components/editor/design.md`
Skill: none

- [x] Add: `docs/architecture/field-onchange-event-dispatch.md`：将 §3.2 `COMMON_EVENT_FIELDS` 代码块/说明改为 `onChange`/`onBlur` 两项；更新 §3.4 的 stale 示例行（`:94` “onChange/onBlur/onFocus + renderer 特有” → “onChange/onBlur + renderer 特有”）；新增 `## 2026-12-21 WI7 裁定：通用事件词表收窄` 节，写明选择/替代方案/残余风险（含 open-model 非 strict 静默回退 prop 风险）、`onChange` 唯一值入口与 `onInput` 非通用值事件定位、renderer 显式事件（如 code-editor `onFocus`）边界。
- [x] Fix: `docs/architecture/nested-schema-field-classification.md:178` 从 6 事件改为 `COMMON_EVENT_FIELDS`（onChange/onBlur）+ renderer 显式声明事件。
- [x] Fix: `flux-guide/README.md:379-381` §5 “值控件通用事件”改为“所有表单值控件都支持：`onChange`、`onBlur`。其他事件（如 `onClick`、`onFocus`）由具体 renderer 显式声明并见其组件页；`onChange` 是表单值唯一提交入口，`onInput` 不是通用值事件（若某 renderer 显式提供，仅作原始输入中间态，不承担最终值）。”保持简洁：新增字节必须 < 599（当前 40,361 vs 40,960 warn），并在验证时记录 `wc -c flux-guide/README.md`。
- [x] Fix: `docs/components/markdown-editor/design.md:35,61` 与 `docs/components/editor/design.md:37,51` 删除 `onFocus` 作为 event/推荐事件的声明（两 renderer 均未在 slots 声明也不派发 `onFocus`；保留 `onChange`/`onBlur`）。
- [x] Proof: `grep -RIn "COMMON_EVENT_FIELDS\\|onFocus.*onInput.*onKeyDown\\|所有表单值控件都支持" docs/architecture docs/components flux-guide/README.md` 确认无残留的 6 事件通用声明；运行 anchors/guide-audit/docs-garbled。

Exit Criteria:

- [x] 架构文档（含 field-onchange :94）、guide 与 markdown-editor/editor design 一致声明 2 个通用事件（或仅保留 onChange/onBlur），并明确 onChange 唯一值入口 / onInput 非通用 / renderer 显式事件边界。
- [x] 无代码行为新增；无需更新日志（Phase 3）。

## Phase 3 — 日志与验证收口

Targets: `docs/logs/2026/12-21.md`
Skill: none

- [x] Add: 在 `docs/logs/2026/12-21.md` 顶部追加 WI7 聚合收口记录（词表收窄裁定、onChange/onInput 定位、影响面/验证结论；不重复计划细节）。
- [x] Proof: 运行 `typecheck-affected`、`build-affected`、`lint`、`tests`、`anchors`、`guide-audit`、`docs-garbled` 命令，全部 exit 0；记录七条 pass 行（带 payload）。
- [x] Proof: 运行 `node tools/plan-status.mjs --check docs/plans/control-contracts/2026-12-21-1800-1-wi7-event-dispatch-contract-plan.md` 通过。

Exit Criteria:

- [x] `docs/logs/2026/12-21.md` 已更新。
- [x] 七项验证全部通过并记录（verification scope limited：未包含既有失败的 apps/playground 全量 build/typecheck，不声称 full-green）。
- [x] `flux-guide` 审计无新注册 type；`docs/architecture` 与 guide 无残留 6 事件通用承诺。

## Delivery Paths

- `docs/plans/control-contracts/2026-12-21-1800-1-wi7-event-dispatch-contract-plan.md`
- `packages/flux-core/src/constants.ts`
- `packages/flux-core/src/constants.test.ts`
- `packages/flux-compiler/src/schema-compiler-event-declaration.test.ts`
- `docs/architecture/field-onchange-event-dispatch.md`
- `docs/architecture/nested-schema-field-classification.md`
- `flux-guide/README.md`
- `docs/components/markdown-editor/design.md`
- `docs/components/editor/design.md`
- `docs/logs/2026/12-21.md`
- `docs/roadmaps/control-contracts-roadmap.md`（仅 WI7 复选框 tick；由协调者在 closure audit 通过后写入，tick 不参与 payload digest）

## Draft Review Record

- dispatch review #review-ccwi7-20261221-1-b24fb508 to wi7reviewer
- 2026-12-21：iteration 1，共识 rejected #review-ccwi7-20261221-1-b24fb508
  - 拒绝原因：遗漏 markdown-editor/design.md 与 editor/design.md 的 onFocus 事件声明（两 renderer 未声明/不派发）；field-onchange §3.4 :94 stale 行未纳入；残余风险未说明 open-model 非 strict 静默回退 prop；验证措辞“全量 tests”与 focused tests 不一致；guide 40KB 余量 599 字节需约束。已补入 Phase 1/2、Targets、Delivery Paths、proof grep 范围与 tests 命令（compiler 全包测试）。

- dispatch review #review-ccwi7-20261221-2-94cc49c9 to wi7reviewer2
- 2026-12-21：iteration 2，共识 accepted #review-ccwi7-20261221-2-94cc49c9
  - 独立复审接受；执行注意：open-model strictMode 测试需改为 unknown-property warning；accepted-keys 循环同步收窄。

## Closure Findings

## Verification

- payload b022eaa47ef21fbe97b818365e7123e7b0df254d3588f1a5a92ba395cdbd0758 base=3b5eff9a0c2a96263cfc84428f9eaf2b538c1e8f paths=["docs/architecture/field-onchange-event-dispatch.md","docs/architecture/nested-schema-field-classification.md","docs/components/editor/design.md","docs/components/markdown-editor/design.md","docs/logs/2026/12-21.md","docs/plans/control-contracts/2026-12-21-1800-1-wi7-event-dispatch-contract-plan.md","docs/roadmaps/control-contracts-roadmap.md","flux-guide/README.md","packages/flux-compiler/src/schema-compiler-event-declaration.test.ts","packages/flux-core/src/constants.test.ts","packages/flux-core/src/constants.ts"]
- pass typecheck-affected ccwi7-20261221-typecheck-affected exit=0 payload=b022eaa47ef21fbe97b818365e7123e7b0df254d3588f1a5a92ba395cdbd0758
- pass build-affected ccwi7-20261221-build-affected exit=0 payload=b022eaa47ef21fbe97b818365e7123e7b0df254d3588f1a5a92ba395cdbd0758
- pass lint ccwi7-20261221-lint exit=0 payload=b022eaa47ef21fbe97b818365e7123e7b0df254d3588f1a5a92ba395cdbd0758
- pass tests ccwi7-20261221-tests exit=0 payload=b022eaa47ef21fbe97b818365e7123e7b0df254d3588f1a5a92ba395cdbd0758
- pass anchors ccwi7-20261221-anchors exit=0 payload=b022eaa47ef21fbe97b818365e7123e7b0df254d3588f1a5a92ba395cdbd0758
- pass guide-audit ccwi7-20261221-guide-audit exit=0 payload=b022eaa47ef21fbe97b818365e7123e7b0df254d3588f1a5a92ba395cdbd0758
- pass docs-garbled ccwi7-20261221-docs-garbled exit=0 payload=b022eaa47ef21fbe97b818365e7123e7b0df254d3588f1a5a92ba395cdbd0758

## Execution

- Executor: wi7executor

## Closure

- dispatch audit #audit-ccwi7-20261221-1-3880bfb6 to wi7auditor
- accepted #audit-ccwi7-20261221-1-3880bfb6: contract narrowed to onChange/onBlur with tests/docs verified; all seven scoped gates pass (verification scope limited, no full-green claim) payload=b022eaa47ef21fbe97b818365e7123e7b0df254d3588f1a5a92ba395cdbd0758 ownership=whole-files

## Deferred But Adjudicated

### 补齐 `onFocus`/`onKeyDown`/`onKeyUp`/`onInput` 的统一字段派发

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: WI7 裁定收窄声明使契约与统一派发一致；补齐派发需要为 4 个事件定义跨 renderer payload 契约（含原生 DOM event 透传）、触及 19 个 renderer 的 DOM 接线并属行为扩展，当前无实际 demand 且超出契约收口范围。
- Successor Required: `yes` — 若真实页面需要通用焦点/键盘/原始输入事件联动，另立行为变更计划并先定义 payload/焦点语义，再按需扩展 `COMMON_EVENT_FIELDS`。

### `onInput` 作为特定 renderer 的原始输入中间态事件

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: `onChange` 是唯一值提交入口；当前无 renderer 需要 `onInput` 作为通用事件。未来若代码编辑器等需要原始输入通知，按 renderer 显式 slot 声明并明确其不作为最终值写入。
- Successor Required: `no`（记录为边界；按需另立）
