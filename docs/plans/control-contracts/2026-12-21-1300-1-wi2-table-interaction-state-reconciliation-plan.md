---
status: active
mission: control-contracts
work-item: M1-WI2
verify: [anchors, guide-audit, docs-garbled]
---

# 2026-12-21 WI2 表格交互状态文档对账计划

> Source: `docs/roadmaps/control-contracts-roadmap.md` M1-WI2
> Related: `docs/analysis/2026-12-20-widget-system/flux-comparison-plan.md`、`docs/analysis/2026-12-20-widget-system-review.md` §5

## Current Baseline

- `docs/components/table/design.md:75` 仍写 `columnSettings.draggable` “仍未落地，不应误读为 live drag-sort”；实际 live 实现已接线：
  - `packages/flux-renderers-data/src/table-renderer.tsx:501` 传入 `draggable={schemaProps.columnSettings?.draggable === true}` 与 `onReorder={reorderColumn}`；
  - `packages/flux-renderers-data/src/table-renderer/table-column-settings.tsx:37,93-116` 为列设置面板行渲染拖拽把手（`data-slot="table-column-settings-drag-handle"`，HTML5 DnD，`text/nop-table-column`），inline 与 overlay 两形态通用；
  - `packages/flux-renderers-data/src/table-renderer/use-table-visible-columns.ts:157` 的 `reorderColumn` 与 `moveColumn` 共用同一写入口：`orderedColumnsStatePath` 存在时写 scope，否则写组件 local 顺序；未设置 `draggable` 时零把手、零行为变化；
  - focused 回归：`packages/flux-renderers-data/src/__tests__/table-column-drag.test.tsx`。
- 表级 `draggable?: boolean` + `orderField?: string` 是**行**拖拽排序（`table-row-drag-handle`，`orderField` 写回），与 `columnSettings.draggable` 的**列**重排是两条独立契约，文档必须区分。
- `docs/components/crud/design.md` 尚有与 live 冲突的旧表述：
  - `:46` “列拖拽排序（`draggable`）暂不实现（依赖 table E1c）”；
  - `:423` “列拖拽排序 … 未实现（当前为非拖拽的最小上下移动；`draggable` 仍属后续）”；
  - `:422` 能力对照将列选择写成“最小列顺序调整”，`:423` 写“列拖拽排序未实现”，`:429` 写“地址栏同步查询参数未实现且 deferred”，`:435` 将 `columnSettings` parity（尤其 `draggable` 与持久化策略）和 `syncLocation` 列为未完成/deferred；
  - `:43` 将 `syncLocation` 与 `parsePrimitiveQuery` 合并写成“已采纳并落地”，但 live 中只有 `syncLocation` 有运行时消费：`useCrudUrlSync`/`useUrlFilterSync`（`crud-renderer.tsx:150-151`、`use-crud-url-sync.ts`）在 `syncLocation: true` 且宿主提供 `env.location` 时挂载恢复一次、变更 replace 回写、不订阅 popstate；`parsePrimitiveQuery` 只在 `CrudQueryFormConfig`（`crud-schema.ts:57`，即 `queryForm` 子配置）声明，全仓无运行时消费，是 schema-only dead config；`CrudSchema` 顶层没有 `parsePrimitiveQuery` 字段（`crud/design.md:43,246` 误写为顶层）。
  - 同文件 `:422` 仍写“列显隐 + 最小列顺序调整”，`:429` 仍写“地址栏同步查询参数：未实现，且当前阶段显式 deferred”，均与 live 冲突，需一并收口。
  - CRUD 的 `columnSettings` 在 `crud-renderer-schema-builders.ts:130` 原样透传到内部 table，故 `columnSettings.draggable` 在 crud 宿主同样 live。
- `docs/components/crud/design.md:43,259` 的 `syncLocation` 顶层已落地语义正确，但两处均称“`queryForm.syncLocation` 子键已移除（未消费）”与 live 不符：`CrudQueryFormConfig`（`crud-schema.ts:55`）仍声明 `syncLocation?: boolean`，运行时不消费该子键（只读顶层 `CrudSchema.syncLocation`），是 schema-only dead subkey；本 WI 仅修正文档表述，不删代码声明。
- `packages/flux-renderers-data/src/crud-definition/slots-b.ts:134` 的 CRUD `columnSettings` authoring description 仍写“drag reorder is still deferred”，属代码内元数据字符串过期；本 WI 按 docs-only 范围不修改代码，登记为 Deferred 并指向后续 metadata 触碰。
- `docs/references/naming-conventions.md:83` 仍把 `syncLocation`/`parsePrimitiveQuery` 放进“路由/持久化 → 宿主职责，不在组件”的整体拒绝清单，与 live 的 crud 顶层 `syncLocation` 冲突；`syncLocation` 是 plan 512 L3.5 已推翻旧“不采纳”的合法 crud 顶层例外。
- `docs/references/quick-reference.md:301` 已记载 `location` 用于 crud `syncLocation: true` 深链（与 live 一致），但未说明它是 naming §3 的已采纳例外以及 `parsePrimitiveQuery` 仍为 schema-only；`:1077` 已正确记载 `columnSettings.draggable` 接线。
- `flux-guide/design-patterns/crud.md`：`:170` 把 `parsePrimitiveQuery` 列为 `queryForm` 子键与 live `CrudQueryFormConfig` 声明一致（需补注“schema-only deferred，无运行时消费”）；`:186` 的 `columnSettings` 写“（拖序未接线）”；`:372` 写“$crud.visibleColumnNames 同步；拖序未接线”，与 `flux-guide/design-patterns/table.md:202` 及 live 冲突。
- `docs/references/renderer-interfaces.md` 尚无一处汇总 table/crud 交互轴所有权（列显隐/顺序/拖拽、行拖拽、列宽、分页/选择/sort/filter 的 state path 与 CRUD 只读 summary 边界）；文件当前 55,052 字节（已超 50 KB 文档体量指引），只应补**最小指针节**，不复制既有详细契约（table/crud design 已拥有细节；现有 option-row、batch-bar、table grouping/editable 等节保持不动）。`docs/architecture/data-domain-owner.md:39` 的 `table`/`crud` owner 陈述缺少到该节与 design 文档的指针。
- 本 WI 明确**不新增** `columnOrder`/隐藏列/`density` 等任何 schema 属性：`packages/flux-renderers-data/src/schemas.ts:42-66,164,186,197` 已存在 `columnSettings.{toggledColumnsStatePath,orderedColumnsStatePath,draggable,overlay,align}`、`density`、`draggable`+`orderField`、`columnWidthsOwnership`+`columnWidthsStatePath`；`docs/references/quick-reference.md:1073-1077` 已登记这些交互轴。

## Goals

- 将 `docs/references/renderer-interfaces.md` 作为 table/crud 交互状态所有权的统一参考入口，并在 `data-domain-owner.md` 加指针。
- 修正 `table/design.md` 与 `crud/design.md` 中 `columnSettings.draggable` 未落地、`syncLocation` deferred、`parsePrimitiveQuery` 顶层误述与 `queryForm.syncLocation` 已移除误述等过期/混杂表述；区分列拖拽与行拖拽。
- 修订 `naming-conventions.md` §3，记录 `syncLocation` 为已采纳的 crud 顶层例外，并明确 `parsePrimitiveQuery` 为 schema-only 未采纳遗留，不让旧拒绝清单继续与 live 冲突。
- 对齐 `quick-reference.md` 与 `flux-guide/design-patterns/crud.md`，写明 `parsePrimitiveQuery` 是 queryForm 子键 schema-only deferred（不移动其层级）并消除“拖序未接线”过期文案。
- 记录聚合日志并跑通文档校验；不改任何运行时行为。

## Non-Goals

- 不修改任何 `packages/` 运行时/类型/测试代码。
- 不新增 `columnOrder`、隐藏列、`density`、列宽持久化等 schema 属性或实现。
- 不实现 `parsePrimitiveQuery` 运行时行为；本 WI 仅纠正 crud/design 将其误写为顶层字段的错误，并标注其 queryForm 子键 schema-only deferred。
- 不重开 `syncLocation` 已落地勘误、table 行拖拽 `draggable`、列宽 scope ownership 等既有裁定。
- 不修改 `docs/components/table/design.md` 已正确的 E1c/E3 其他契约。

## Test Strategy

- Tier: Not applicable — docs-only contract reconciliation; no runtime behavior change.

## Task Route

- Type: `verification or audit work`（文档契约对账与指针补全，docs-only）
- Owner Docs: `docs/references/renderer-interfaces.md`、`docs/components/table/design.md`、`docs/components/crud/design.md`、`docs/references/naming-conventions.md`
- Skill Selection Basis: 无适用 skill；按 `docs/age-guides/plan-authoring-and-execution.md` 执行。

## Infrastructure And Config Prereqs

- 无 infra prereqs；不需要新依赖。
- 文档校验命令（`verify` 键对应）：
  - `anchors`: `node scripts/check-active-doc-code-anchors.mjs`
  - `guide-audit`: `pnpm --dir flux-guide run audit`
  - `docs-garbled`: `node scripts/check-docs-garbled.mjs`
- 本 WI 不改代码，不要求 typecheck/build/test/lint；不得声称代码全绿。

## Phase 1 — renderer-interfaces 交互所有权参考节 + data-domain 指针

Targets: `docs/references/renderer-interfaces.md`、`docs/architecture/data-domain-owner.md`
Skill: none

- [x] Decision: 明确 table/crud 交互所有权基线 —— table 拥有分页/选择/sort/filter/visible-columns/ordered-columns/列宽/行拖拽等交互轴及其 state path；CRUD 透传 `columnSettings` 并在 `$crud`/`statusPath` 聚合只读摘要，不是第二数据域 owner；`syncLocation` 是 CRUD 工作流层 URL 深链（需要 `env.location`），不是 table 交互态；`columnSettings.draggable`（列重排）与 table 顶层 `draggable`+`orderField`（行重排）为两条独立通道。
- [x] Add: 在 `docs/references/renderer-interfaces.md` 增加**最小** “Table / CRUD Interaction-State Ownership” 指针节（约 10-15 行，避免扩大已超 50 KB 的文件），列出上述边界与指向 `docs/architecture/data-domain-owner.md`、`docs/components/table/design.md` §7、`docs/components/crud/design.md` 的链接；不复制既有详细契约、不新增 schema 字段承诺。
- [x] Add: 在 `docs/architecture/data-domain-owner.md:39` 的 table/crud owner bullet 追加指针，指向该参考节与 design 文档，说明列拖拽/`syncLocation` live 归属。
- [x] Proof: 重读 live `packages/flux-renderers-data/src/table-renderer.tsx:501`、`table-column-settings.tsx`、`use-table-visible-columns.ts:157`、`crud-renderer-schema-builders.ts:130` 与 `crud-renderer.tsx:150-151`；运行 `node scripts/check-active-doc-code-anchors.mjs`、`node scripts/check-docs-garbled.mjs`。

Exit Criteria:

- [x] 新参考节与 live 一致，明确区分行/列拖拽、CRUD 只读聚合、`syncLocation` 层级。
- [x] `data-domain-owner.md` 指针存在且链接目标真实。
- [x] 无代码变更；无需更新 `docs/logs/`（聚合条目在 Phase 3 写入）。

## Phase 2 — table/crud design 文档拖拽与 URL 同步对账

Targets: `docs/components/table/design.md`、`docs/components/crud/design.md`
Skill: none

- [x] Fix: `docs/components/table/design.md:75` 改为 `columnSettings.draggable` live 语义（inline/overlay 面板行拖拽把手、`data-slot="table-column-settings-drag-handle"`、drop 经 `orderedColumnsStatePath` 与上/下移同一 `reorderColumn` 单写通道，未配置时零把手），并明确与表级 `draggable`+`orderField` 行拖拽的区别；同时清理 `:12` live baseline 列表（补列拖拽重排已落地）、`:13` “richer drag reorder … 仍在收敛阶段”（改为仅指尚待收敛的更丰富 drag UX/header filter，不把已落地列拖拽重排说成未完成）、`:30` 决策表、`:251` “只应把 visibility/order/inline-vs-overlay 当作 live baseline”的过期措辞。
- [x] Fix: `docs/components/crud/design.md:46` 决策表“列拖拽排序（draggable）暂不实现”改为已实现：通过 `columnSettings` 透传内部 table，由 table `reorderColumn` 写 `orderedColumnsStatePath`（缺失则 local），不新增 CRUD schema 字段。
- [x] Fix: `docs/components/crud/design.md:422` 能力对照“多列时的字段选择”补列拖拽重排已落地（不再只写“最小列顺序调整”）；`:423` 列拖拽排序行改为“已支持（`columnSettings.draggable` 接线，拖拽把手 + `orderedColumnsStatePath` 单写通道）”；`:429` 地址栏同步查询参数行改为已实现（顶层 `syncLocation`，`useUrlFilterSync`，需宿主 `env.location`，缺省关闭）；`:435` 的 deferred 清单移除 `columnSettings` parity（`draggable`/持久化）与 `syncLocation`，保留 `parsePrimitiveQuery`（queryForm 子键 schema-only，无运行时消费）与其余确实 deferred 项。
- [x] Fix: `docs/components/crud/design.md:43` 保留顶层 `syncLocation` 已落地语义，同时把同一行内两处表述改准：`parsePrimitiveQuery` 是仅 `queryForm.parsePrimitiveQuery`（`CrudQueryFormConfig`）声明的 schema-only dead config（无运行时消费，deferred），不是顶层字段；`queryForm.syncLocation` 子键并非“已移除”，而是仍在 `CrudQueryFormConfig` 声明的 dead subkey（无运行时消费，有效配置只在顶层）。`:246` 从“crud 顶层字段，非 queryForm 子键”改为“queryForm 子键（schema-only 遗留声明，无运行时消费）”；`:259` 同样把“`queryForm.syncLocation` 子键已移除（未消费）”改为“子键仍为 schema 声明但无运行时消费（dead subkey），有效配置只读 crud 顶层 `syncLocation`”。
- [x] Add: 在 `docs/components/crud/design.md` §7 或相关处加入指向 `docs/references/renderer-interfaces.md` Table / CRUD Interaction-State Ownership 的指针。
- [x] Proof: 运行 `node scripts/check-active-doc-code-anchors.mjs`、`node scripts/check-docs-garbled.mjs`；重读修改后的 table/crud design 段落确认无“draggable 未落地/未实现/拖序未接线/syncLocation deferred/parsePrimitiveQuery 顶层”残留。

Exit Criteria:

- [x] 两份 design 文档对 `columnSettings.draggable`、行 `draggable`、`syncLocation`（含 `queryForm.syncLocation` dead subkey）、`parsePrimitiveQuery`（queryForm 子键 schema-only）状态与 live 完全一致。
- [x] CRUD 文档明确 `columnSettings` 透传边界与 `$crud` 只读摘要边界，未新增 schema 承诺。
- [x] 无代码变更；无需更新 `docs/logs/`（聚合条目在 Phase 3 写入）。

## Phase 3 — naming/quick-reference/guide 对齐、日志与验证

Targets: `docs/references/naming-conventions.md`、`docs/references/quick-reference.md`、`flux-guide/design-patterns/crud.md`、`docs/logs/2026/12-21.md`
Skill: none

- [x] Fix: `docs/references/naming-conventions.md` §3 “路由/持久化”行改为不再整体拒绝 `syncLocation`/`parsePrimitiveQuery`：保留 `promptPageLeave`/`persistData`/`redirect`/`reload`/`target` 拒绝；另列 `syncLocation` 为已采纳的 crud 顶层例外（需宿主 `env.location`，指针到 crud design §6.4），并注明 `parsePrimitiveQuery` 仅为 `queryForm` 子配置的 schema-only 遗留声明、无运行时消费、不作为新字段命名先例。
- [x] Fix: `docs/references/quick-reference.md:301` 补充 `syncLocation` 为 naming §3 已采纳的 crud 顶层例外、`parsePrimitiveQuery` 为 queryForm 子键 schema-only deferred；不放宽 `env.location` 可选前提。
- [x] Fix: `flux-guide/design-patterns/crud.md:170` 的 `queryForm` 清单保留 `parsePrimitiveQuery`（live 为 `CrudQueryFormConfig` 字段）但标注“schema-only deferred，无运行时消费”；`:186` 的 `columnSettings` 补 `draggable` 并删除“（拖序未接线）”；`:372` 列显隐能力说明更新为拖序已接线（`columnSettings.draggable` → `orderedColumnsStatePath`）。
- [x] Add: 在 `docs/logs/2026/12-21.md` 顶部追加 WI2 聚合收口记录（决策要点、owner 文档、验证结论；不重复计划细节）。
- [x] Proof: 运行 `node scripts/check-active-doc-code-anchors.mjs`、`pnpm --dir flux-guide run audit`、`node scripts/check-docs-garbled.mjs`，均 exit 0；记录 pass 行。
- [x] Proof: 运行 `node tools/plan-status.mjs --check docs/plans/control-contracts/2026-12-21-1300-1-wi2-table-interaction-state-reconciliation-plan.md` 通过。

Exit Criteria:

- [x] 四处文档（naming-conventions / crud design / quick-reference / flux-guide crud）对 `syncLocation` 口径一致；table/guide 文档无“列拖拽未接线”残留。
- [x] `flux-guide` 注册键审计保持 169 types/169 rows 通过；无新注册 type。
- [x] `docs/logs/2026/12-21.md` 已更新。

## Delivery Paths

- `docs/plans/control-contracts/2026-12-21-1300-1-wi2-table-interaction-state-reconciliation-plan.md`
- `docs/references/renderer-interfaces.md`
- `docs/architecture/data-domain-owner.md`
- `docs/components/table/design.md`
- `docs/components/crud/design.md`
- `docs/references/naming-conventions.md`
- `docs/references/quick-reference.md`
- `flux-guide/design-patterns/crud.md`
- `docs/logs/2026/12-21.md`
- `docs/roadmaps/control-contracts-roadmap.md`（仅 WI2 复选框 tick；由协调者在 closure audit 通过后写入，tick 不参与 payload digest）

## Draft Review Record

- dispatch review #review-ccwi2-20261221-1-e8628167 to wi2reviewer
- 2026-12-21：iteration 1，共识 rejected #review-ccwi2-20261221-1-e8628167
  - 拒绝原因：遗漏 crud/design.md:422,429 两处 live 矛盾；table/design.md 实际过期句在 :13 而草案写 :12；renderer-interfaces 已超 50KB 需最小指针节。已全部补入 Phase 1/2/3。另对 parsePrimitiveQuery 归属按 live 源码核实：仅在 CrudQueryFormConfig:57（queryForm 子键）、CrudSchema 顶层无该字段，草案保持校正该点（审查子代理此项判断有误，以 live 源码为准）。

- dispatch review #review-ccwi2-20261221-2-955472be to wi2reviewer
- 2026-12-21：iteration 2，共识 rejected #review-ccwi2-20261221-2-955472be
  - 拒绝原因：草案对 `parsePrimitiveQuery` 归属/`queryForm.syncLocation` 子键状态表述仍自相矛盾（live：前者在 `CrudQueryFormConfig:57` 声明且无消费；后者仍在 `CrudQueryFormConfig:55` 声明但无消费，并非已移除）。已修正 Baseline/Goals/Non-Goals/Phase 2，并登记 `slots-b.ts:134` 过期 authoring description 为显式 Deferred。

- dispatch review #review-ccwi2-20261221-3-d0a98d68 to wi2reviewer3
- 2026-12-21：iteration 3，共识 accepted #review-ccwi2-20261221-3-d0a98d68
  - 独立复审接受；minor 行号覆盖范围说明不影响执行（drag handle 实际渲染行 :161-166/:191-196，列设置配置起于 schemas.ts:60）。

## Closure Findings

## Verification

- payload 6c6bf3c7d3ef37db9dfb62fede82457b04685b3c3cbcf4c7913515bcc217b8cf base=11c318baf7a1588046f6ae30343cdbc5ea1a18f2 paths=["docs/architecture/data-domain-owner.md","docs/components/crud/design.md","docs/components/table/design.md","docs/logs/2026/12-21.md","docs/plans/control-contracts/2026-12-21-1300-1-wi2-table-interaction-state-reconciliation-plan.md","docs/references/naming-conventions.md","docs/references/quick-reference.md","docs/references/renderer-interfaces.md","docs/roadmaps/control-contracts-roadmap.md","flux-guide/design-patterns/crud.md"]
- pass anchors ccwi2-20261221-anchors exit=0 payload=6c6bf3c7d3ef37db9dfb62fede82457b04685b3c3cbcf4c7913515bcc217b8cf
- pass guide-audit ccwi2-20261221-guide-audit exit=0 payload=6c6bf3c7d3ef37db9dfb62fede82457b04685b3c3cbcf4c7913515bcc217b8cf
- pass docs-garbled ccwi2-20261221-docs-garbled exit=0 payload=6c6bf3c7d3ef37db9dfb62fede82457b04685b3c3cbcf4c7913515bcc217b8cf

## Execution

- Executor: wi2executor

## Closure

- dispatch audit #audit-ccwi2-20261221-1-47bacd83 to wi2auditor
- accepted #audit-ccwi2-20261221-1-47bacd83: docs-only WI2 reconciliation verified against live code (columnSettings.draggable wired via reorderColumn single write channel; CRUD passes columnSettings through; top-level syncLocation live via useCrudUrlSync/useUrlFilterSync; parsePrimitiveQuery and queryForm.syncLocation schema-only unconsumed); all plan boxes checked, roadmap WI2 left unticked for coordinator, log updated, anchors/guide-audit/docs-garbled exit 0 payload=6c6bf3c7d3ef37db9dfb62fede82457b04685b3c3cbcf4c7913515bcc217b8cf ownership=whole-files

## Deferred But Adjudicated

### `crud-definition/slots-b.ts:134` columnSettings authoring description 仍写 drag reorder deferred

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: WI2 的 M1 范围是 owner-doc 契约对账（docs-only，不改代码/行为）；该字符串是 registry 元数据描述，位于 `packages/flux-renderers-data/src/crud-definition/slots-b.ts:134`，需随代码元数据变更并跑 typecheck/lint/test 验证，不在本 docs-only 计划内。
- Successor Required: `yes` — 下一次触碰 `crud-definition/slots-b.ts` 元数据的 WI（或 WI10 registry metadata 完整性门禁/独立 metadata fix）同步改为 drag reorder 已落地。

### `parsePrimitiveQuery` 运行时消费（schema-only dead config）

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: 本 WI 只做契约文档对账；文档已明确其为 `queryForm` 子配置上的 schema-only deferred 声明并保留在 owner design 的 deferred 清单，不声称已实现。是否实现/移除需另立 WI 或业务裁定。
- Successor Required: `no`（记录为已知限制；若后续选择实现则按新 WI 流程）
