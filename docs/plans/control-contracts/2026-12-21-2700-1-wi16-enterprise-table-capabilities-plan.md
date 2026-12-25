---
status: active
mission: control-contracts
work-item: M5-WI16
verify: [anchors, guide, docs, format]
---

# 2026-12-21 WI16 Table 企业契约裁定计划

> Source: `docs/roadmaps/control-contracts-roadmap.md` M5-WI16
> Related: `docs/components/table/design.md`、`docs/components/crud/design.md`、`docs/references/renderer-interfaces.md`、`packages/flux-renderers-data/src/schemas.ts`、`packages/flux-renderers-data/src/crud-schema.ts`

## Current Baseline

- **roadmap 的“列拖拽排序未落地”前提已被 live 代码与 WI2 文档裁定推翻**（live repo 优先）：`columnSettings.draggable` 列拖拽重排已实现——`packages/flux-renderers-data/src/table-renderer/table-column-settings.tsx:163-166,193-196` 渲染 `data-slot="table-column-settings-drag-handle"`，`table-renderer.tsx:501-502` 透传 `draggable`/`onReorder`，`use-table-visible-columns.ts:157` 的 `reorderColumn` 是单一写通道；`docs/components/table/design.md:13-14,31,76,143` 与 `docs/components/crud/design.md:46,423-424` 已明确 live/WI2 修正；行拖拽 `draggable`+`orderField` 与列重排是独立契约。本 WI **不得**将列拖拽重排记为 missing/known limitation，也不重开实现；roadmap 旧描述仅记录为已由 WI2/live 校准。
- **已有（live baseline，保持不变）**：
  - 分组/聚合（客户端）：`table-group-schemas.ts:6-33` 定义 `TableGroupAggregateConfig`（sum/avg/min/max/count）与 `TableGroupConfig`（field/aggregates/missingLabel），注释明确 client-side grouping over sorted/filtered row set；`schemas.ts:247-248` 的 `group?: TableGroupConfig`。固定 `prefixRow`/`affixRow` 聚合行也仅展示/表达式求值，不做独立聚合引擎（`table/design.md:37,82`）。
  - `fixed` 左右固定列：`schemas.ts:87` `fixed?: 'left' | 'right'`；`table/design.md:25` 实现。
  - 跨页选择：`schemas.ts:210-233` 的 `rowSelection.keepOnPageChange`（`:213`）；`table/design.md:185` T10 + `crud/design.md:34,365-370` 已说明。
  - quick-edit 草稿：`schemas.ts:99` 列 `quickEdit`、`:245-246` `quickSaveAction`/`quickSaveItemAction`；`table/design.md:30,159,234` `useRowQuickEditDraft` per-row draft/保存。
  - 分页：`schemas.ts:199-209` 仅 `enabled/currentPage/pageSize/pageSizeOptions/showSizeChanger/mode:'pages'|'infinite'/serverPaged/total/hideBar`；`crud-schema.ts` 无 `cursor` schema/消费契约（上游响应里的额外 `nextCursor`/`prevCursor` 字段被忽略，不作为承诺；例如 `crud-loadaction-ajax.test.tsx:67,71` 的 fixture 仅携带未消费字段）。现有 page/size/total 是分页状态 + 宿主/data-source/action 编排，**不是完整 server request-owner 协议**；`crud/design.md:47` 的“服务端分页完整 request owner”仍为暂不实现/DESIGN-ACK-NOT-IMPL，`:426` 也记录 source-result consumption + orchestration 已落地、完整服务端请求/分页/过滤 pipeline deferred。
- **缺失/未采纳（待本 WI 裁定并写入 owner docs）**：
  - 服务端游标分页：`schemas.ts`/`crud-schema.ts` 无 `cursor` schema/消费契约（不保证上游 payload 从未出现额外游标字段，但 flux 不读取/承诺它们）；增加需改 data-source/action/CRUD query 生命周期与分页 owner，属真正新能力。
  - 聚合下推：只有客户端 group aggregates + summary rows；无服务端 group/sum/avg 下推请求字段/响应契约；不能靠现有客户端聚合冒充。
  - 列拖拽排序：**已实现**（上项）；不属于缺失项。
  - 导出 Excel/CSV：已裁定**不采纳**（`table/design.md:50`、`crud/design.md:49` 后台职责/前端不做）。
- **人工 gate**：WI16 为 M5 企业契约业务范围裁定；AI 只产出裁定材料/owner 文档，不实现任何能力/字段/运行时；根用户直接目标“执行 control-contracts-roadmap.md 直到彻底完成”仅授权本 WI docs-only 裁定材料交付，不授权数据库/请求契约、server pagination/pushdown 实现或任何业务范围扩张。工作树有并发 dirty flux-guide 文件，本 WI 不触碰。
- docs-only；不运行全量 typecheck/build/test/check，不声称 full-green。

## Goals

- 在 `docs/components/table/design.md` 在现有 `## 13. 响应式行为` 之后追加企业能力裁定节 `## 14. Enterprise Table Capability Adjudication (WI16)`（并可在 §12 加短指针）：逐项记录 **live 证据（精确 schema/源码/design 锚点）→ 裁定（保持 live / 已知限制 / 已拒绝）→ 理由 → 未来触发条件**：
  - `grouping/aggregates`（client-side）**保持**；明确不是 server pushdown；保持字段/行为不变。
  - `fixed` columns **保持 live**；`keepOnPageChange` **保持 live**；quick-edit per-row draft **保持 live**。
  - `columnSettings.draggable` 列拖拽重排 **保持 live**；记录 roadmap 旧“未落地”前提已由 live + WI2 修正，不重开；引用真实源码/design/test/statement。
  - **服务端游标分页 → 文档化为已知限制（本 WI 不补）**：现有契约仅 page/pageSize/total/serverPaged；cursor/nextCursor/prevCursor 无 schema、无 data-source/action/CRUD query/response 契约；补需独立 plan（包含 request/response、scope/summary、ownership、server mock/e2e、错误/空页/末页语义）与产品需求；当前不新增字段/行为。
  - **聚合下推 → 文档化为已知限制（本 WI 不补）**：客户端 `group.aggregates` 与 summary rows 仅对当前已加载/过滤集计算；下推需服务端协议、过滤/分页与聚合一致性语义、聚合结果回填/错误态、权限/数据边界；当前不新增字段/行为；未来真需求另立 plan。
  - **导出 Excel/CSV → 已拒绝（保持不采纳）**：已知限制/后台职责；不在前端导出。
  - 可写摘要说明：企业服务端分页/聚合只能由 host/data-source/action 在现有 page/size/total 与客户端展示能力上编排，不伪装为已支持 cursor/pushdown。
- 在 `docs/components/crud/design.md` 增加短节 `## Enterprise Table Capability Boundary (WI16)`（不重复 table 全文）：CRUD 继续通过现有 page/pageSize/total 状态、现有 selection、table 透传实现；**无 cursor schema/消费契约**（`crud-schema.ts` 验证；额外响应字段被忽略）；完整 server request-owner 仍为 DESIGN-ACK-NOT-IMPL（`:47/:426`）；不做聚合下推；不新增导出；CRUD 只作为 orchestration/readonly summary，不造第二套 table 状态 owner；本节结论亦为 human-gate 裁定材料；指针到 table §14 + `renderer-interfaces.md` Table/CRUD Interaction-State Ownership；记录任何未来 cursor/pushdown 须先改 CRUD query/data-source 契约并经人工批准 plan。
- 更新日志并通过文档验证；无代码/字段/实现变更。
- 不重开既有 live baseline / 导出裁定 / WI2 列拖拽文档裁定；不把 roadmap 旧描述当成 live 事实。

## Non-Goals

- 不实现服务端游标分页、聚合下推、导出，不新增 `cursor`/`nextCursor`/`prevCursor`/`groupBy`/`aggregate` pushdown/export 字段或任何 schema/runtime/UI/API/测试改动。
- 不修改列拖拽重排（已 live）、分组/聚合客户端、fixed、keepOnPageChange、quick-edit draft 的既有行为/字段/文档结论。
- 不修改 `packages/flux-renderers-data`、`crud-schema.ts`、任何代码/测试/i18n/类型。
- 不修改 `renderer-interfaces.md`（仅引用其 ownership 节）；不修改 roadmap-ai/analysis/dirty flux-guide；不新建竞争 owner 文档（只 `table/design.md` 与 `crud/design.md`）。
- 不做业务/产品范围拍板实现 cursor/pushdown（只产出裁定材料 + 已知限制记录；未来触发需人工批准 plan-first）。

## Test Strategy

- Tier: **Not applicable** — docs-only enterprise capability adjudication/owner documentation; no runtime/code change.
- Verification: `anchors`（`node scripts/check-active-doc-code-anchors.mjs`）、`guide`（`pnpm --dir flux-guide run audit`）、`docs`（`node scripts/check-docs-garbled.mjs`）、`format`（scoped prettier --check all changed files）；人工 proof grep 六项能力/裁定/已知限制/列拖拽已 live 修正/无 cursor/pushdown 代码改动。

## Task Route

- Type: `verification or audit work`（Table 企业契约裁定材料 + owner docs，docs-only）
- Owner Docs: `docs/components/table/design.md`、`docs/components/crud/design.md`
- Skill Selection Basis: 无适用 skill；按 `docs/age-guides/plan-authoring-and-execution.md` 执行。

## Human Approval Gate (M5 企业契约/业务范围)

- 授权来源：根用户直接目标指令“执行 control-contracts-roadmap.md 直到彻底完成”；范围严格限定为 WI16 docs-only 裁定材料 + owner 文档，不授权实现 server cursor pagination/aggregation pushdown/export 或变更 data-source/CRUD/请求契约。任何能力增设/字段/API/运行时实现须人类 owner 批准 + 独立 plan-first；本 WI 不预设实现。

## Infrastructure And Config Prereqs

- 无 infra prereqs；无依赖变更。
- 验证命令（`verify` 键对应）：
  - `anchors`: `node scripts/check-active-doc-code-anchors.mjs`
  - `guide`: `pnpm --dir flux-guide run audit`
  - `docs`: `node scripts/check-docs-garbled.mjs`
  - `format`: `pnpm exec prettier --check docs/plans/control-contracts/2026-12-21-2700-1-wi16-enterprise-table-capabilities-plan.md docs/components/table/design.md docs/components/crud/design.md docs/logs/2026/12-21.md`
- docs-only，不运行全量 typecheck/build/test/check，不声称 full-green；验证范围限定文档。

## Phase 1 — live 证据核对与企业能力裁定材料（table/crud owner docs）

Targets: `docs/components/table/design.md`、`docs/components/crud/design.md`
Skill: none

- [x] Proof: 先核对 live 事实/行号：`table-group-schemas.ts:6-33`、`schemas.ts:247-248` group、`:87` fixed、`:210-233` keepOnPageChange、`:99,245-246` quick-edit、`:199-209` pagination fields、`crud-schema.ts` 无 cursor；列拖拽 live 证据（`table-column-settings.tsx:163-166,193-196`、`table-renderer.tsx:501-502`、`use-table-visible-columns.ts:157`、`table-column-drag.test.tsx:49-122`、`table/design.md:13-14,31,76`、`crud/design.md:46,423-424`）；export reject `table/design.md:50`、`crud/design.md:49`；`table/design.md:37,82` summary 不做独立聚合引擎；`renderer-interfaces.md` ownership 节。记录证据与缺失项。
- [x] Decision: 在 `docs/components/table/design.md` 现有 `## 13` 后新增 `## 14. Enterprise Table Capability Adjudication (WI16)`：开篇标明“WI16 adjudication material/recommendation subject to human owner gate”，逐项裁定（保持 live：grouping/aggregates client-side、fixed、keepOnPageChange、quick-edit draft、columnSettings.draggable；已知限制不补：cursor pagination、aggregation pushdown；已拒绝保持：export）；每项写 live evidence、decision、why、future trigger（cursor/pushdown 需真实需求 + 独立人工批准 plan，定义 schema/request/response/ownership/服务端 mock/e2e/错误/空页末页；本 WI 不新增字段/行为）；明确 roadmap 列拖拽“未落地”前提已纠正，是 live 不是限制。
- [x] Add: 在 `docs/components/crud/design.md` 新增短节 `## Enterprise Table Capability Boundary (WI16)`（标注 human-gate adjudication material）：CRUD 现有 page/size/total 状态 + selection + table 透传 live；完整 server request-owner 仍 deferred（`:47,:426`）；`crud-schema.ts` 无 cursor schema/消费契约（额外上游字段忽略）；不做 pushdown/export；CRUD 仅 orchestration/readonly summary，不建第二套 table owner；指向 table §14/`renderer-interfaces.md`；未来 cursor/pushdown 需先改 CRUD query/data-source 契约 + 人工批准 plan；不重复 table 完整矩阵。
- [x] Proof: grep 两 owner docs 包含六项能力/三分类（保持/限制/拒绝）/cursor/pushdown/export/列拖拽 live 修正/未来触发；核对没有新增字段或实现声明；运行 anchors/docs/format。
      Exit Criteria:
- [x] table §14 与 CRUD 短节逐项裁定完整、live 证据准确、已知限制/已拒绝/保持清晰，未来触发/人工 gate 明确。
- [x] 无代码/schema/字段/测试/行为变更；未重开既有裁定；无日志条目（Phase 2）。

## Phase 2 — 日志与最终验证

Targets: `docs/logs/2026/12-21.md`
Skill: none

- [x] Add: 在 `docs/logs/2026/12-21.md` 顶部追加 WI16 聚合收口记录（现有 live 能力/列拖拽修正/缺失项裁定为已知限制、无实现、人工 gate、验证结论）。
- [x] Proof: 运行 `anchors`、`guide`、`docs`、`format` 全部 exit0，记录四条 pass 行（带 payload）；`git status` 确认仅交付路径改动、并发 dirty flux-guide 文件未触碰；`node tools/plan-status.mjs --check docs/plans/control-contracts/2026-12-21-2700-1-wi16-enterprise-table-capabilities-plan.md` 通过。
      Exit Criteria:
- [x] 日志更新；四项验证 pass 并记录；无 full-green 声称；无代码/测试/产品行为变更。

## Delivery Paths

- `docs/plans/control-contracts/2026-12-21-2700-1-wi16-enterprise-table-capabilities-plan.md`
- `docs/components/table/design.md`
- `docs/components/crud/design.md`
- `docs/logs/2026/12-21.md`
- `docs/roadmaps/control-contracts-roadmap.md`（仅 WI16 复选框 tick；由协调者在 closure audit 通过后写入，tick 不参与 payload digest）

## Draft Review Record

- dispatch review #review-ccwi16-20261221-1-9fdd0300 to wi16reviewer
- 2026-12-21：iteration 1，共识 rejected #review-ccwi16-20261221-1-9fdd0300
  - 拒绝原因：新节号 `## 13` 与既有 `## 13. 响应式行为` 冲突→改用 `## 14` 并更新引用；结论须标注 human-gate adjudication material/recommendation（非已拍板）；补 server request-owner deferred 边界（crud:47,:426），cursor 改为无 schema/消费契约而非绝对无 payload 字段；补列拖拽测试 `table-column-drag.test.tsx:49-122`。

- dispatch review #review-ccwi16-20261221-2-6b132c94 to wi16reviewer2
- 2026-12-21：iteration 2，共识 accepted #review-ccwi16-20261221-2-6b132c94
  - 独立复审接受；执行时把 `table-column-drag.test.tsx:49-122` 也放入 Phase1 Proof 证据清单。

## Closure Findings

## Verification

- payload 148b30659d368127e3220fd39c27dd05cbfd1cc3742ea305f0d67f26dca0a234 base=20e75c36793271d349109bffdad9761da0a1d63e paths=["docs/components/crud/design.md","docs/components/table/design.md","docs/logs/2026/12-21.md","docs/plans/control-contracts/2026-12-21-2700-1-wi16-enterprise-table-capabilities-plan.md","docs/roadmaps/control-contracts-roadmap.md"]
- pass anchors ccwi16-20261221-anchors exit=0 payload=148b30659d368127e3220fd39c27dd05cbfd1cc3742ea305f0d67f26dca0a234
- pass guide ccwi16-20261221-guide exit=0 payload=148b30659d368127e3220fd39c27dd05cbfd1cc3742ea305f0d67f26dca0a234
- pass docs ccwi16-20261221-docs exit=0 payload=148b30659d368127e3220fd39c27dd05cbfd1cc3742ea305f0d67f26dca0a234
- pass format ccwi16-20261221-format exit=0 payload=148b30659d368127e3220fd39c27dd05cbfd1cc3742ea305f0d67f26dca0a234

## Execution

- Executor: wi16executor

## Closure

- dispatch audit #audit-ccwi16-20261221-1-790e3dfe to wi16auditor
- accepted #audit-ccwi16-20261221-1-790e3dfe: closure audit passed — WI16 docs-only adjudication verified against live source; column drag recorded live, cursor pagination/aggregation pushdown documented as known limitations (no schema/consumed contract; server request-owner deferred), export rejected; anchors/guide/docs/format exit 0, payload fixed point confirmed, no code/schema changes. payload=148b30659d368127e3220fd39c27dd05cbfd1cc3742ea305f0d67f26dca0a234 ownership=whole-files

## Deferred But Adjudicated

### 服务端游标分页 / 聚合下推实现

- Classification: `out-of-scope improvement`（M5 人工裁定 / 未来需求）
- Why Not Blocking Closure: WI16 交付的是企业能力裁定材料/owner docs（docs-only）；cursor pagination 与 aggregation pushdown 均需改动 data-source/action/CRUD query/response 契约与真实服务端语义，当前无字段/需求证据，裁定为 known limitation；未获人工批准实现。材料已写清 live 证据、未来触发条件和实现前必须定义的契约/测试。
- Successor Required: `yes` — 若产品/企业需求确认，须另立人工批准 plan-first（schema/request/response/ownership/server mock/e2e/empty-end/error/pushdown consistency），不在本 WI 预留假字段。

### 列拖拽排序

- Classification: `out-of-scope improvement`（已由 live/WI2 完成，不作为缺失项）
- Why Not Blocking Closure: `columnSettings.draggable` 与单一 reorderColumn 写通道已实现，docs 已对齐；roadmap 旧“未落地”描述不再成立，本 WI 仅记录 live 证据，不重开实现/文档裁定。
- Successor Required: `no`
