---
status: draft
mission: standalone
work-item: local:flux-contract-alignment
verify: [typecheck, test, check]
---

# flux-contract-alignment 渲染器契约与实现对齐（flux-guide 第二轮修订发现汇总）

> Source: 2026-12-19 flux-guide 第二轮修订（commit `a48b7f973`）中 20 个逐页源码核对代理上报的 22+ 条「源码本身可疑」清单；每条均已带源码路径:行号证据。
> Related: `docs/plans/595-schema-validation-enforcement-plan.md`（extensionless-import 同类前例）、`docs/guides/plan-authoring-and-execution.md`

## Current Baseline

- flux-guide 第二轮修订已提交（`a48b7f973`）：文档与注册表对齐；`validate --strict` 332 块 0 err/0 warn、`run audit` passed。
- 本计划的输入是文档核对过程中**顺带发现**的产品侧问题：注册表声明（`slots` / `authoring.defaultValue` / `componentCapabilityContracts` / `injectedLocals`）与运行时实现存在双向漂移。文档侧已按「以实现为准」如实书写，代码侧未做任何改动。
- 涉及包：`flux-compiler`、`flux-core`、`flux-renderers-{basic,form,form-advanced,data,mobile,ai,scheduling,industrial,content}`、`flux-react`、`flux-bundle`、`flux-xlang-debug`、`flux-xlang-lang`。
- `docs/components/` 下 4 处示例过不了 strict 校验（`calendar/design-conflict-detection.md:99`、`crud/crud-comparative-analysis.md:300`、`data-source/design.md:37` ×2），根因多为「实现消费但注册表未声明」。

## Goals

- G1 契约↔实现双向对齐：每一处漂移要么改声明向实现看齐、要么改实现向声明看齐，逐项留 Decision 记录；不允许保持「文档按实现写、代码维持漂移」的中间态。
- G2 修复本轮发现的运行时行为缺陷（诊断盲区、i18n 断链、ESM 不可加载、双通道清空值不一致等）。
- G3 死配置清点裁决：对「声明但实现从不消费」的键逐个裁决——补实现或删声明；禁止继续保留双方都不维护的灰色地带。
- G4 `docs/components/` 的 4 处 strict 红随根因消除；flux-guide 重生成类型与受影响页面回写。

## Non-Goals

- 不做 flux-guide 文档内容再修订（上一轮已收口；本计划只回写因代码修正而变化的条目）。
- 不重构 RendererDefinition 元模型本身（slots/authoring 结构保持）。
- 不处理并行在飞的 style-system-refactor M1 系列（WI11-WI14 由其自身计划承载）。
- 不在本计划内新增产品功能（「补实现」仅指让声明的能力真正生效的最小实现，如 `resources[].open` 折叠；大功能另立计划）。

## Task Route

读 `docs/references/renderer-interfaces.md`（契约面）、`packages/flux-core/src/types/renderer-definition-types.ts`（声明模型）、`docs/references/quick-reference.md`；执行按 Phase 1→4 顺序，Phase 1 与 Phase 2 可并行（不同文件面）；Phase 3 需要 human 裁决逐项拍板后才能动代码。

## Infrastructure And Config Prereqs

- `pnpm build` 后 `flux-guide/scripts` 的注册表加载可用（本计划验收依赖 `pnpm --dir flux-guide validate --guide-only --strict` 与 `run audit`）。
- `node tools/plan-status.mjs --check` 可用（格式门禁）。

## Phase 1 — 声明↔实现双向对齐（默认值漂移 + 未声明已消费）

- [ ] Fix: `ai-bubble` `shape` 默认值统一（authoring `'corner'` `packages/flux-renderers-ai/src/definitions/p0-renderer-bindings.ts:350` vs 运行时 `'rounded'` `packages/flux-renderers-ai/src/renderers/ai-bubble/index.tsx:114`）——裁决以视觉设计为准改另一方，并补 authoring/运行时一致性断言测试。Decision: 记录选择与残余风险。
- [ ] Fix: `ai-feedback` `actions` 默认统一（authoring 全集 5 项 `definitions/p1-renderer-bindings.ts:198` vs 运行时 `['copy','refresh']` `renderers/ai-feedback.tsx:16`）。
- [ ] Fix: `ai-suggestions` `overflowMode` 默认统一（authoring `'expand'` `ai-renderer-definitions-aux.ts:163` vs 运行时 `'scroll'` `renderers/ai-suggestions.tsx:100`，`schemas.ts` 注释同运行时）。
- [ ] Fix: `swipe-cell` `direction` 默认统一（authoring `'right'` `mobile-renderer-definitions.ts:245` vs 运行时 `'both'` `swipe-cell.tsx:23-26`）。
- [ ] Fix: `calendar` `firstDayOfWeek` 默认统一（authoring `0` vs 运行时 `?? 1` `calendar.tsx:73`）。
- [ ] Fix: `input-number` 的 `keyboard` prop 补声明（实现消费 `input-number-renderer.tsx:59`，契约 closed 未声明 `input-renderer-definitions-aux.ts:240-328`——strict 下用户写该属性报 unknown-property）。
- [ ] Fix: `dropdown-button` items 的 `visible` 补 fieldRules（实现 `schemas.ts:233` + renderer:144-160，注册表未声明）。
- [ ] Fix: `openDialog`/`openDrawer` args 的 `title` 补声明（现靠 unknown-passthrough 生效）。
- [ ] Fix: `word-editor-page` 的 `readOnly` 补 slot（实现消费 `use-word-editor-state.ts:77`、types 有声明、registry 缺失且 closed）。
- [ ] Fix: `data-source` 的 `onSuccess`/`onError` 补声明或正式收编（现编译进 artifact 但 slots 未声明；`docs/components/data-source/design.md:37` 示例因此 strict 红）。
- [ ] Fix: `DetailViewSchema` TS 基类对齐（`extends BaseSchema` vs 注册表 base `BoundFieldSchemaBase`）。
- [ ] Fix: `button.variant` 手写 TS 接口补齐 13 值联合（`packages/flux-renderers-basic/src/schemas.ts:319` vs 注册表 `definitions/actions.ts:25-45`）。
- [ ] Fix: `$crud` 注入 shape 补 `rows` 字段（运行时 summary 带 `crud-renderer.tsx:238`，声明 `crud-definition/core.ts:24-45` 缺）。
- [ ] Fix: `drawer` `side` 契约补字面量联合（现 `unknown`，实现 `dialog-host.tsx:424-425` left/top/bottom 之外一律 right）。
- [ ] Fix: `wizard` `mode` 注册表 shape 改字面量联合 `'vertical'|'horizontal'`（现 unknown，TS 已有 `wizard-renderer-definition.ts:89-93`）。
- [ ] Proof: 受影响渲染器各补一条「authoring 默认 == 运行时缺省」的判别测试（先红后绿），防止再漂移。

## Phase 2 — 运行时行为缺陷修复

- [ ] Fix: `reaction.watch` 数组语义落地或类型收窄（`ReactionSchema.watch` 接受数组但编译器只取首项 `packages/flux-compiler/src/reaction-compiler.ts:14-30`）——倾向实现「任一变化即触发」的数组语义（文档曾如此宣称），否则把类型与文档同步收窄为单值。Decision: 记录取舍。
- [ ] Fix: `symbol-diagnostics` 裸名检查泛化到所有带参 region（现硬编码只认 `record`/`index`，`packages/flux-compiler/src/schema-compiler/symbol-diagnostics.ts:48-58`；`tree` 的 `node` 插槽裸名误用编译器不报、运行时静默 undefined）。
- [ ] Fix: `argsRequired` 诊断文案按动作名生成（现固定 "ajax actions require args payload."，对 `copy`/`download` 也输出 ajax 字样，`shape-validation-rules-action.ts:39-49`），同步更新断言该文案的测试。
- [ ] Fix: i18n 断链：`message.ts:56-57` 的 `case 'async'` 为死代码（异步规则不经 `validateRule`，兜底是 `runtime-action-helpers.ts:66,84` 英文硬编码）；`format` 属性错误文案走 formatRegistry 英文 defaultMessage 而 zh-CN 无 `validation.format.*` 键。二者统一接通 zh-CN 文案并删除/激活死键。
- [ ] Fix: `flux-xlang-debug` 包根 dist 在 Node ESM 不可加载（`packages/flux-xlang-lang/dist/generated/xlang.parser.js` 无扩展名相对导入 `./tokens`，plan 595 cron 同类）——补 `.js` 扩展，使包根入口可被 Node ESM import（flux-guide 工具链因此被迫走轻注册面）。
- [ ] Fix: `flux-bundle` 转发或删除 `monitor` prop（`FluxSchemaRendererProps` 保留该字段但 `createFluxSchemaRendererWithRegistry` `packages/flux-bundle/src/index.tsx:78-104` 不转发，宿主传入被静默忽略）。
- [ ] Fix: `tree-select` 清空值统一（清除按钮写 `''` `tree-controls.tsx:236` vs `component:clear` 写 `undefined` `:158`）——统一为一个语义并同步契约描述。
- [ ] Fix: `array-editor` 必填消息 label 回退接 i18n（硬编码 `'Item'` `array-editor.tsx:359` vs `:80` 的 i18n 回退）。
- [ ] Fix: `calendar.exportToPNG` 句柄 invoke 与 React ref 直调签名一致（invoke 忽略 payload，`calendar` 句柄实现）。
- [ ] Fix: `kanban` `columnWidth: 'equal'` 落地或从类型删除（类型存在但 board 只区分 'auto'/数字，'equal' 回退 280 缺省）。
- [ ] Fix: `SchemaRenderer` 编译失败占位的 UX 语义（失败渲染 loading 样式 `SchemaRootStatus "Schema is preparing."` `packages/flux-react/src/schema-renderer.tsx:205`，失败信号仅 env.notify 可见）——改为 error 样式占位或保留并在 owner 文档记录为有意行为。Decision: 记录取舍。
- [ ] Proof: 每项先红后绿的判别测试；`pnpm test` 全量回归。

## Phase 3 — 死配置与设计裁决（Decision 批，需 human 逐项拍板）

- [ ] Decision: 「声明未消费」清单逐项裁决（补实现 or 删声明）：`number-keyboard.title`；`floating-bubble` body region；`wheel-date-picker`/`wheel-time-picker` 的 `labels` payload；`calendar` 的 `resources[].open`+`onGroupToggle`+`timezoneSelector`+`batchScheduling`+5 个保留事件；`gantt` 的 `lag`+`calendars`+工具栏 undo；`editor` 的 `crop`；`picker` 的 popup 5 子键+`clearable`；combo/input-table/array-field `removeWhen` 的 `record` 参数（行 scope 只有 `value/index/readOnly`）；crud 的 `pagination.alwaysShow`/`selection.labelTpl`/`toolbarLayout.show*`/`columns-toggler`/`queryForm.syncLocation`/`hideQuickSaveBtn`/`headerClassName`/`bodyClassName`；`kanban.statusPath`。
- [ ] Decision: `barcode-input` 扫码通道 `validate.message` 无条件拒绝所有扫码的语义是否有意（`barcode-input.tsx:161-163`，测试钉死）——有意则改文案与文档口径，无意则改实现。
- [ ] Decision: `link.href` 协议白名单含 `data:`（`packages/flux-core/src/utils/url.ts:20`）是否收窄（安全面）。
- [ ] Decision: `pagination` 的 `currentPage`/`pageSize` 是初始种子而非受控（`pagination-renderer.tsx:103-109`）——若产品意图是纯受控则属实现缺陷，需回灌。
- [ ] Decision: 表格树形 `childrenSource` 的 `${record.id}`（action scope）与 cell region 的 `$slot.record`（行 scope）双通道命名是否统一。
- [ ] Decision: `timeline.defaultValue`（非 seed-only）与 `steps.defaultValue`（seed）同名反义是否改名收敛。
- [ ] Decision: `dashboard-editor.getLayout`、`diff-view` 4 方法补声明进 `componentCapabilityContracts`（句柄层已实现）；`alert.onClose`/`carousel.onChange` payload 的 `type` 字段补契约；`UPLOAD_CAPABILITY_CONTRACTS` 与 input-file/image 定义里的同名契约描述统一。
- [ ] Decision: `scada-editor-canvas` 是否并入默认/常规注册面（现独立 `registerScadaEditorRenderers`，flux-guide 已特殊处理）。
- [ ] Proof: 每项裁决写入本节 `#### <item>` 小节（选择、备选、残余风险）；随之的代码改动进 Phase 1/2 补勾或立 Follow-up。

## Phase 4 — 回写与全量验证

- [ ] Fix: `docs/components/` 4 处 strict 红（`calendar/design-conflict-detection.md:99`、`crud/crud-comparative-analysis.md:300`、`data-source/design.md:37` ×2）随根因消除后复验通过。
- [ ] Add: flux-guide 受影响页面回写（`pnpm --dir flux-guide generate-types` 重生成 + 涉及默认值/事件的组件页勘误）。
- [ ] Add: 受影响组件的 owner doc（`docs/components/<name>/design.md`）与 `docs/references/quick-reference.md` 同步。
- [ ] Proof: `pnpm typecheck`、`pnpm build`、`pnpm lint`、`pnpm test`、`pnpm check` 全部 exit 0；`pnpm --dir flux-guide validate --guide-only --strict` 与 `run audit` 保持 0 红。

## Draft Review Record

（append-only；草稿待 paired draft review，未接受前不得激活）

## Verification

（append-only；`verify: [typecheck, test, check]` 对应命令的 `pass <commandKey> <runId> exit=<code>` 记录）

## Closure

（append-only；需与本计划执行者不同的独立审计者 dispatch + accepted）

## Deferred But Adjudicated

- `scada.md`/`19-scada.md` 的 `stateSource` 缺省语义措辞、`ajax messages`/`confirmText` 类型注释「ajax/submit actions」与实现只覆盖 ajax 的分歧：文档已按实现书写；若 Phase 1/2 改了实现再回写文档。
- `docs/components/select/design.md:115`「renderer 不内置 searchSource」与现状不符：属 owner doc 漂移，随 Phase 4 owner doc 同步一并修正。
