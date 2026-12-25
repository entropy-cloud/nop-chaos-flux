---
status: active
mission: control-contracts
work-item: M1-WI5
verify: [anchors, guide-audit, docs-garbled]
---

# 2026-12-21 WI5 数值精度契约与 Decimal 裁定计划

> Source: `docs/roadmaps/control-contracts-roadmap.md` M1-WI5
> Related: `docs/plans/509-missing-components-l2-5-money-format-plan.md`（plan 509，既有已决裁定，不 supersede）

## Current Baseline

- **input-number**：`packages/flux-renderers-form/src/renderers/input-number-renderer.tsx:25-44` 的 `applyPrecision` 用 `const factor = Math.pow(10, precision); const scaled = value * factor;` 后按 `precisionMode`（`truncate`/`ceil`/`floor`/默认 `round`）取整再 `rounded / factor`；`precision` 未定义或 `<0` 原样返回。`:127-148` blur/step 调用它写回 form value；draft 期间保留用户输入文本、`Number(raw)` 解析（`Number.isNaN` 才跳过），`numberAdapter`（`packages/flux-core/src/value-adapter.ts:235`）的 `in` 把 `null`/`undefined`/`''`/NaN number/NaN string 归一为 `undefined`，`out` 对 `null`/`undefined`/`''` 返回 `undefined`、number 原样透传、其余值按 `Number(...)` 解析并在 NaN 时返回 `undefined`。已知局限：IEEE-754 binary64 原生运算会出现 `0.1 + 0.2 !== 0.3` 类表示误差；缩放/超大 precision 或超出 `Number.MAX_SAFE_INTEGER` 范围会有精度损失/溢出风险；无 Decimal/BigInt 值类型。
- **input-table 合计**：`packages/flux-renderers-form-advanced/src/input-table-summary.ts:44-66` 的 `aggregateColumn`：`count` 直接返回 `items.length`（统计全部行，包括非数值单元格；`skipped: 0`，不调用 `toNumericCell`）；仅 `sum`/`avg` 用原生 JS `sum += numeric` / `sum / numericCount`，经 `toNumericCell` 跳过非数值与非有限数并计入 `skipped`；零数值单元格返回 `value: null`。`formatAggregateValue`（`:68-71`）对 `null` 返回 `''`，否则 `String(value)`（无小数舍入参数）。`summaryBinding`（`input-table-renderer.tsx:254-274`）用同一 `aggregateColumn` 结果写回父表单字段：`value !== null` 写该 number；`value === null` 时 `sum` 写 `0`、`avg` 写 `null`（清除陈旧合计，见 `P1-MA1.4-006` 测试），并以 `${field}:${column}:${agg}:${items.length}` + 末次值去重后 `parentForm.setValue`。已知局限：sum/avg 与 input-number 同源的浮点累加误差（如 0.1+0.2 输出 `0.30000000000000004`）；无精度参数/Decimal；非数值单元格对 sum/avg 跳过并计入 skipped（count 不受影响）。
  - 现有 `docs/components/input-table/design.md:25` 将“非数值单元格跳过计入并 console.warn”泛化到所有 aggregate（对 count 不成立）；`:28` 写“仅当聚合值本身未定义（sum/avg 零数值单元格）时暂停写回”与 live 的 `sum→0`/`avg→null` 写回不一致。Phase 2 需一并修正这两处并写入 §13。
- **chart/stat 展示格式**：
  - `packages/flux-renderers-data/src/chart-schemas.ts:52,69-70` 的 `ChartYAxisSchema.integerTicks` / `yAxis.integerTicks` 仅控制轴刻度是否取整数（`chart-y-axis.ts:52-102` 生成整数 domain/ticks/allowDecimals）；图表无 decimal/currency/固定精度格式契约。
  - `packages/flux-renderers-data/src/stat-tile-renderer.tsx:39-60` 的 `normalizeFormatter`（`decimals` 默认 0）+ `formatValue` 用 `Intl.NumberFormat(language, { minimumFractionDigits: decimals, maximumFractionDigits: decimals, useGrouping: thousands })` 只做展示层格式化，不改写入值。
- **唯一安全范围意识点**：`packages/flux-core/src/utils/amount-in-words.ts:44-52` 的 `amountInWords` 在 `Number.isSafeInteger(cents)` 失败（约 >9e13 元）返回 `''`；这是局部金额大写转换保护，不是通用 Decimal/精度方案；input-number 与 input-table 合计目前没有等价范围守卫。
- **既有已决裁定（必须保留，不重开）**：
  - plan 509（`docs/plans/509-missing-components-l2-5-money-format-plan.md`）与 `docs/components/input-number/design.md:39-57` §2.1：`format: 'currency'` 目标协议为已裁决未实现（DESIGN-ACK-NOT-IMPL），**form value 恒为 `number`**；`:55` 规定 `precision` 管束提交值精度、money 显示精度管束展示层小数位，两者独立共存。
  - `docs/components/input-number/design.md` §2 决策表已裁定 `big` 不采纳（Flux 数值字段以 `number` 为契约，需要 BigInt 时另立 `input-big` renderer）；`kilobitSeparator`/`formatter`/`parser` 不采纳。
  - “导出”边界已按 `docs/components/table/design.md:49` + `docs/references/naming-conventions.md` 裁定前端不做导出，本 WI 不纳入导出/CSV/Excel 数值格式。
- 当前 `docs/architecture/field-binding-and-renderer-contract.md` 无跨 renderer 数值精度契约；`docs/components/input-number/design.md` 与 `docs/components/input-table/design.md` 无已知限制/精度契约声明（input-number `§6 ValueAdapter 设计` :123 仅一句 “precision 控制输出值的小数位数（toFixed 处理）”，与 live `applyPrecision` 实现细节不完全一致，需在契约节对齐）。
- **Decimal 裁定前提**：若引入 Decimal 值类型，将直接改变 plan 509 / input-number §2.1 的 `number` 值契约与 `precision` 独立关系，必须先记录为对 plan 509 的 supersede 并走人工裁定；本 WI 不提出该 supersede、不改任何代码/类型。

## Goals

- 在 `docs/components/input-number/design.md` 增加数值精度契约与已知限制节：明确 `number`（IEEE-754 binary64）值契约、`precision`/`precisionMode` 实际语义与显示精度独立、浮点/范围局限、Decimal 不引入的裁定与 supersede 门槛；并修正文档中 “toFixed 处理” 与 live 缩放取整实现的偏差。
- 在 `docs/components/input-table/design.md` 增加合计精度契约节：原生 number 累加/平均值/计数语义、raw number 写回、`formatAggregateValue` 仅字符串化、非数值跳过、与 input-number 同源浮点误差及无 Decimal/无精度参数限制。
- 在 `docs/architecture/field-binding-and-renderer-contract.md` 增加跨边界 **Numeric Value Precision Contract** 节：统一数值值域为 `number`、覆盖 input-number / input-table 合计 / chart & stat-tile 展示格式三个边界、记录已知限制与安全范围（amountInWords 唯一 MAX_SAFE_INTEGER 保护）、明确 Decimal 裁定结论（不引入；如未来引入须 supersede plan 509 + 人工裁定）与导出排除。
- 记录聚合日志并跑通文档校验；不改任何运行时/类型/测试代码。

## Non-Goals

- 不引入 Decimal/BigInt 值类型、小数库依赖或任何运行时数值实现变更。
- 不修改 `applyPrecision`、`numberAdapter`、`aggregateColumn`、`formatAggregateValue`、`amountInWords`、chart/stat renderer 的算法或校验。
- 不 supersede plan 509；不改变 `format: 'currency'` 值契约恒为 `number` 的已决裁定，也不改变显示精度与 `precision` 独立共存的裁定。
- 不实现货币显示（plan 509 仍为 DESIGN-ACK-NOT-IMPL）、不实现 `big`/BigInt 或导出能力。
- 不修改 `docs/analysis/`、`docs/plans/509-*` 历史计划、`docs/components/chart/design.md`、`docs/components/stat-tile/design.md` 等非本 WI owner 文档。

## Test Strategy

- Tier: Not applicable — docs-only contract/known-limitation documentation and adjudication; no runtime behavior change.

## Task Route

- Type: `verification or audit work`（数值精度契约与已知限制文档化，docs-only）
- Owner Docs: `docs/components/input-number/design.md`、`docs/components/input-table/design.md`、`docs/architecture/field-binding-and-renderer-contract.md`
- Skill Selection Basis: 无适用 skill；按 `docs/age-guides/plan-authoring-and-execution.md` 执行。

## Infrastructure And Config Prereqs

- 无 infra prereqs；不需要新依赖。
- 文档校验命令（`verify` 键对应）：
  - `anchors`: `node scripts/check-active-doc-code-anchors.mjs`
  - `guide-audit`: `pnpm --dir flux-guide run audit`
  - `docs-garbled`: `node scripts/check-docs-garbled.mjs`
- 本 WI 不改代码，不要求 typecheck/build/test/lint；不得声称代码全绿。

## Phase 1 — input-number 精度契约与已知限制

Targets: `docs/components/input-number/design.md`
Skill: none

- [x] Decision: 保留 `number`（IEEE-754 binary64）为 input-number 值契约，不引入 Decimal/BigInt；依据 plan 509（`format:'currency'` 值恒为 number、显示精度与 `precision` 独立共存）与 §2 既有 `big` 不采纳裁定；替代方案（Decimal 值类型）须先记录对 plan 509 的 supersede 并走人工裁定（本 WI 不发起）；残余风险：需要精确十进制/大金额账务的宿主必须使用整数最小单位或服务端/领域 adapter，不得依赖本控件保证精确十进制算术。
- [x] Decision: 精确记录 `precision`/`precisionMode` 的实际契约 —— `precision` 仅在 blur/步进写回时经 `applyPrecision` 用 `Math.pow(10, precision)` 缩放后按 `round`（默认）/`truncate`（向零）/`ceil`/`floor` 取整再除以 factor；`precision` 为 undefined 或 `<0` 原样返回；输入草稿保留用户文本、合法 `Number(raw)` 即更新 form value（blur 时再 clamp + precision）；不保证十进制精确，存在 binary64 表示/缩放/超大数值精度损失与 precision 过大溢出风险。
- [x] Fix: 将 §6 “precision 控制输出值的小数位数（`toFixed` 处理）”改为与 live `applyPrecision` 缩放取整实现一致的描述，并指向新精度契约节。
- [x] Add: 在 `docs/components/input-number/design.md` §2.1 后新增 `## 2.2 数值精度契约与已知限制`：写入值契约/显示精度独立（plan 509 不变）、precision/precisionMode 实际实现、已知浮点误差与范围限制、无 Decimal 裁定及 supersede 门槛、`format:'currency'` 仍为已裁决未实现（DESIGN-ACK-NOT-IMPL）。
- [x] Proof: 重读 `input-number-renderer.tsx:25-46,125-156,276-289`、`value-adapter.ts:235-250`、`input-number-precision-mode.test.tsx` 核对行为；运行 `node scripts/check-active-doc-code-anchors.mjs`、`node scripts/check-docs-garbled.mjs`。

Exit Criteria:

- [x] `input-number/design.md` 含完整数值精度契约与已知限制，与 live 实现一致且不推翻 plan 509。
- [x] Decimal 裁定明确写入：本 WI 不引入，后续若引入须 supersede plan 509 + 人工裁定。
- [x] 无代码变更；无需更新 `docs/logs/`（聚合条目在 Phase 3 写入）。

## Phase 2 — input-table 合计精度 + field-binding 跨边界契约

Targets: `docs/components/input-table/design.md`、`docs/architecture/field-binding-and-renderer-contract.md`
Skill: none

- [x] Decision: input-table 合计/平均/计数与 `summaryBinding` 写回继续使用原生 JS `number` 运算（`count` 统计全部行 `items.length`、`skipped: 0`；`sum`/`avg` 原生 `sum +=` / `sum / count` 并跳过非数值/非有限单元格；不引入 Decimal/四舍五入配置）；替代方案：在本 WI 引入 Decimal 聚合会违反 docs-only 与 plan 509 同一值契约；残余风险：`0.1+0.2` 类误差会出现在 sum/avg 合计行与写回值，需要精确金额的宿主用整数最小单位/service 计算或自行展示层舍入。
- [x] Fix: 修正 `docs/components/input-table/design.md:25`（“非数值单元格跳过计入并 console.warn”仅适用于 sum/avg，`count` 统计全部行且 skipped=0）与 `:28`（summaryBinding 在零数值单元格时不是“暂停写回”，而是按 live 写 `sum → 0`、`avg → null` 清除陈旧值；另以 `${field}:${column}:${agg}:${items.length}` + 末次值去重）。
- [x] Add: 在 `docs/components/input-table/design.md` 新增 `## 13 数值合计精度契约与已知限制`（置于 §12 后）：记录 `aggregateColumn` 的 count vs sum/avg 语义、非数值与非有限数对 sum/avg 跳过（skipped）、零数值单元格 `null`、`formatAggregateValue`（`null → ''`，否则 `String(value)`，无 precision/舍入）、`summaryBinding` 的 `sum→0`/`avg→null` 回退与去重写回、与 input-number 同源的 binary64 表示误差、无 Decimal/范围守卫（对比 `amountInWords` 的 `Number.isSafeInteger` 局部保护）。
- [x] Decision: 在 `field-binding-and-renderer-contract.md` 的 `## Related Documents` **之前**插入跨边界 **`## Numeric Value Precision Contract`** 节，明确三大边界统一值域与限制：① input-number（`precision`/`precisionMode` 缩放取整、form value number、显示精度独立）；② input-table 合计/summaryBinding（count 全部行；sum/avg 原生 number 累加/平均；null 回退与写回；String 展示）；③ chart/stat-tile 展示格式（chart `integerTicks` 仅轴刻度整数化、无 decimal/currency 格式契约；stat-tile `formatter.decimals`/`thousands` 经 `Intl.NumberFormat` 仅展示、不改值）；并写入已知限制（binary64、0.1+0.2、MAX_SAFE_INTEGER 仅 amountInWords 守卫）、Decimal 裁定结论（不引入；如引入须 supersede plan 509 + 人工裁定）、导出不做（引用 `table/design.md:49` + naming-conventions）。
- [x] Fix: 在 `field-binding-and-renderer-contract.md` Related Documents 列表加入指向 `input-number/design.md` §2.2 与 `input-table/design.md` §13 的指针，并注明本契约与 `value-adaptation-and-detail-field.md` 的值语义边界（本契约只管数值精度已知限制，不新增 valueContract/ValueShape 形状字段）。
- [x] Proof: 重读 `input-table-summary.ts:44-71`、`input-table-renderer.tsx:254-305`、`stat-tile-renderer.tsx:39-60,159-186`、`chart-schemas.ts:52,69-70`、`chart-y-axis.ts:52-102`、`amount-in-words.ts:44-52` 核对表述；运行 `node scripts/check-active-doc-code-anchors.mjs`、`node scripts/check-docs-garbled.mjs`。

Exit Criteria:

- [x] input-table 文档明确 count vs sum/avg 语义、summaryBinding 写回/回退与合计精度/格式限制，无“精确十进制”或“零数值 skip 写回”误导。
- [x] field-binding 跨边界契约覆盖 input-number/input-table/chart-stat 三边界，明确 `number` 值域、已知限制与 Decimal 裁定。
- [x] 文档明确本 WI 不新增 schema 字段、不改 `ValueShape`/validation `valueKind`，且导出边界保持已决裁定。
- [x] 无代码变更；无需更新 `docs/logs/`（聚合条目在 Phase 3 写入）。

## Phase 3 — 日志、验证与交付准备

Targets: `docs/logs/2026/12-21.md`
Skill: none

- [x] Add: 在 `docs/logs/2026/12-21.md` 顶部追加 WI5 聚合收口记录（number 值契约/Decimal 不引入裁定、input-number/input-table/chart-stat 已知限制、验证结论；不重复计划细节）。
- [x] Proof: 运行 `node scripts/check-active-doc-code-anchors.mjs`、`pnpm --dir flux-guide run audit`、`node scripts/check-docs-garbled.mjs`，均 exit 0；记录 pass 行。
- [x] Proof: 运行 `node tools/plan-status.mjs --check docs/plans/control-contracts/2026-12-21-1600-1-wi5-numeric-precision-contract-plan.md` 通过。

Exit Criteria:

- [x] `docs/logs/2026/12-21.md` 已更新。
- [x] 三份 owner 文档（input-number/input-table/field-binding-and-renderer-contract）口径一致。
- [x] `flux-guide` 注册键审计 169 types/169 rows 通过；无新注册 type。

## Delivery Paths

- `docs/plans/control-contracts/2026-12-21-1600-1-wi5-numeric-precision-contract-plan.md`
- `docs/components/input-number/design.md`
- `docs/components/input-table/design.md`
- `docs/architecture/field-binding-and-renderer-contract.md`
- `docs/logs/2026/12-21.md`
- `docs/roadmaps/control-contracts-roadmap.md`（仅 WI5 复选框 tick；由协调者在 closure audit 通过后写入，tick 不参与 payload digest）

## Draft Review Record

- dispatch review #review-ccwi5-20261221-1-2aa8ed6b to wi5reviewer
- 2026-12-21：iteration 1，共识 rejected #review-ccwi5-20261221-1-2aa8ed6b
  - 拒绝原因：① 草案把 count 误写为跳过非数值并计入 skipped（live count=`items.length`, skipped=0，仅 sum/avg 跳过）；② summaryBinding 并非暂停写回（live 零数值单元格 sum→0 / avg→null，且有 key+末次值去重），且 input-table/design.md:25/:28 与 live 矛盾需一并修正；③ formatAggregateValue 是 null→'' 否则 String(value)；④ input-number “toFixed” 位于 §6 非 §4。已修正 Baseline/Phase 2/Exit Criteria 并补 minor（numberAdapter in/out、anchors、Non-Goals、field-binding 插入点）。

- dispatch review #review-ccwi5-20261221-2-c14b240e to wi5reviewer2
- 2026-12-21：iteration 2，共识 accepted #review-ccwi5-20261221-2-c14b240e
  - 独立复审接受；已按 minor 精确 `numberAdapter.out` 空值 guard、`applyPrecision`/blur-step/value-adapter 行号范围。

## Closure Findings

## Verification

- pass anchors ccwi5-20261221-anchors exit=0 payload=e33339d0363004e9d9bd6b4ae295a57edce5c06f390966031455a3ccc1f2ff3e
- pass guide-audit ccwi5-20261221-guide-audit exit=0 payload=e33339d0363004e9d9bd6b4ae295a57edce5c06f390966031455a3ccc1f2ff3e
- pass docs-garbled ccwi5-20261221-docs-garbled exit=0 payload=e33339d0363004e9d9bd6b4ae295a57edce5c06f390966031455a3ccc1f2ff3e
- payload e33339d0363004e9d9bd6b4ae295a57edce5c06f390966031455a3ccc1f2ff3e base=710d4d860729bd4fbc7eff0d7016170a54251b8d paths=["docs/architecture/field-binding-and-renderer-contract.md","docs/components/input-number/design.md","docs/components/input-table/design.md","docs/logs/2026/12-21.md","docs/plans/control-contracts/2026-12-21-1600-1-wi5-numeric-precision-contract-plan.md","docs/roadmaps/control-contracts-roadmap.md"]

## Execution

- Executor: wi5executor

## Closure

- dispatch audit #audit-ccwi5-20261221-1-fae06468 to wi5auditor
- accepted #audit-ccwi5-20261221-1-fae06468: all Phase items and exit criteria verified; owner docs, plan 509 alignment and live code facts confirmed; docs-only diff, log updated, anchors/guide-audit/docs-garbled exit 0; payload=e33339d0363004e9d9bd6b4ae295a57edce5c06f390966031455a3ccc1f2ff3e ownership=whole-files

## Deferred But Adjudicated

### 引入 Decimal 值类型（对 plan 509 的潜在 supersede）

- Classification: `out-of-scope improvement`（人工裁定 gate）
- Why Not Blocking Closure: WI5 明确保留 plan 509 `format:'currency'` 值契约恒为 `number` 与 `precision`/显示精度独立共存；引入 Decimal 值类型会改变该已决契约，须走 supersede + 人工裁定（`ask-first`），不在 docs-only M1 范围；本 WI 已完整记录已知限制与宿主替代路径（整数最小单位/服务端计算/展示层 No-op 格式化）。
- Successor Required: `yes` — 仅当人工裁定批准 supersede plan 509 并确认迁移策略（值类型、adapter、合计、图表/表格格式兼容与回归）时另立代码计划。

### 数值安全范围守卫（input-number/input-table 的 MAX_SAFE_INTEGER）

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: 当前仅 `amountInWords` 有 `Number.isSafeInteger` 局部保护；为 input-number/input-table 增加范围守卫会改变现有值/合计行为（可能在运行时拒绝/退化），需独立行为变更与回归测试计划，不属于 docs-only 精度契约对账。
- Successor Required: `no`（作为已知限制记录；若宿主/业务出现精确大额需求按上一项 Decimal/范围计划评估）
