---
status: active
mission: control-contracts
work-item: M1-WI6
verify: [typecheck-affected, build-affected, lint, tests, anchors, guide-audit, docs-garbled]
---

# 2026-12-21 WI6 值语义声明式元数据计划

> Source: `docs/roadmaps/control-contracts-roadmap.md` M1-WI6
> Related: `docs/architecture/value-adaptation-and-detail-field.md`、`docs/architecture/capability-contract-model.md`

## Current Baseline

- **两套既有形状必须区分**：
  - prop 结构形状：`ValueShape`（`packages/flux-core/src/value-shape.ts:1-11`，“Compiler/tooling shapes, not author-visible Flux primitives”），挂在 `Slot.shape`（`packages/flux-core/src/types/schema.ts:193,306-308`），架构文档称 `FluxValueShape`（`docs/architecture/capability-contract-model.md:56-92`）。这是结构 IR，不是值语义。
  - 校验级分类：`ValidationContributor.valueKind?: 'scalar' | 'array' | 'object'`（`packages/flux-core/src/types/renderer-definition-types.ts:50-52`），被 compiler 的 validation collection 消费（`packages/flux-compiler/src/schema-compiler/validation-collection.ts:146-150` 仅用于节点 kind `array`/`object`/`field`）。
- `RendererDefinition`（`renderer-definition-types.ts:70-118`）现有 `validation?: ValidationContributor<S>`、`slots`、`genericSlots` 等，无值语义（empty/mode/boundary/normalize）声明字段。
- 三类先行 renderer 的 live 值语义（root 核实）：
  - **date-range**（`packages/flux-renderers-form/src/renderers/date-renderer-definitions.ts` 中 `type: 'date-range'` 定义；`date-range-renderer.tsx`）：值是单串 delimited 绝对范围（`joinDateRange`，默认 `,`），clear 写 `undefined`；`valueFormat`/`delimiter`/`utc`/`rangeKind` 参与 `parseDateRange`/`normalizeRange`/`joinDateRange`；`normalizeRange` 保证 start≤end；文档 `docs/components/date-range/design.md:64` 已记录。
  - **select**（`packages/flux-renderers-form/src/renderers/input.tsx` `type: 'select'` 定义；`input-choice-renderers.tsx`）：single 值为 `string | number | boolean`、clear 写 `undefined`；`multiple: true` 时为数组、clear 写 `[]`（`input-choice-renderers.tsx:269-271,303-305`）；无 schema value 映射字段。
  - **input-file / input-image**（`packages/flux-renderers-form-advanced/src/input-file-renderer.tsx`、`input-image-renderer.tsx`；共享 `upload-field.tsx` + `upload-schemas.ts`）：`valueMode?: 'url' | 'object' | 'array'` + `multiple?: boolean`，`resolveValueMode`（`upload-errors.ts:7-12`）缺省 `multiple ? 'array' : 'url'`；`normalizeUploadValue`（`upload-schemas.ts:216-235`）在 `multiple || mode==='array'` 时输出 entry 数组（单个为空则 `[]`），否则空列表返回 `undefined`；`readUploadValue` 把 undefined/null/'' 当空；文档 `docs/components/input-file/design.md:69` 记录 valueMode 归一。
- **命名约束**：`docs/architecture/value-adaptation-and-detail-field.md:52-53` 已拒绝以 `parse`/`serialize` 作为值适配总称，既有 action 词汇为 `transformInAction` / `transformOutAction`。本 WI 不重新引入 `parse`/`serialize` 命名的值适配 API，也不改 `transformInAction`/`transformOutAction` 运行时含义。
- `docs/architecture/capability-contract-model.md` 尚未定义值语义元数据；`docs/architecture/value-adaptation-and-detail-field.md` 只定义运行期 `ValueAdapter`/action 适配协议，无声明式 `ValueContract` 索引。
- 导出面：`ValueContract` 等类型加在 `renderer-definition-types.ts` 会经 `types/renderer.ts:6 export *` → `types/index.ts` → root `index.ts` 自动公开，无需额外 barrel 文件编辑。新增 `RendererDefinition` 字段不进入 slots/genericSlots，`check-schema-prop-coverage`/`check-finite-prop-contracts`/`check-renderer-definition-fields-only` 不扫描该字段。
- 保护区域：`packages/flux-core/src/` 与 RendererDefinition fields 属 `plan-first`；本 plan 经独立 draft review 后激活方可执行。本 WI 只新增静态元数据字段并声明三族元数据，不改变任何 renderer 运行时值/事件/clear/校验行为。

## Goals

- 在 `packages/flux-core/src/types/renderer-definition-types.ts` 定义单一 `ValueContract` 元数据类型，并在 `RendererDefinition` 增加可选字段 `valueContract?: ValueContract`；不新增第三套 prop 形状、不改 `ValueShape`、不扩展/重命名 `ValidationContributor.valueKind`。
- `ValueContract` 以 JSON-safe data-only 字段覆盖：语义 `valueKind`（最小必要 `scalar|array|range|file`）、`emptyValue`（有序 first-match 规则数组 + JSON-safe token，覆盖 file `valueMode:'array'`/`multiple:true` 强制数组）、`cardinality` + `modeFields`（`multiple|valueMode`）、`boundaryShape`（边界/序列化形状，descriptive）、可选 `normalize` descriptor（只描述真实存在的归一行为：date-range `range-swap`、file `upload-value-mode`；select 不设 normalize）、`valueAdaptation`（仅使用 `transformInAction`/`transformOutAction` 词汇，禁止 parse/serialize 字段；三族不填充）。
- 落地三族：`select`、`date-range`、`input-file` + `input-image`（共享上传值模式）在各自 `RendererDefinition` 上声明 `valueContract`，并写 focused 元数据测试锁定。
- 更新 `capability-contract-model.md`、`value-adaptation-and-detail-field.md` 与四份族 design.md 的值语义元数据索引；记录聚合日志并通过 typecheck/build/lint/tests/文档校验。

## Non-Goals

- 不改变任何 renderer 的运行时行为、值写回、clear 值、校验、事件或 schema props（纯静态元数据 + 类型 + 测试 + 文档）。
- 不修改 `ValueShape`/`value-shape.ts`、`Slot.shape`、`ValidationContributor`、compiler validation collection 或 `value-adapter.ts` 运行时协议。
- 不实现通用运行时 `normalize`/转换引擎，不把 `ValueContract.normalize` 变成可执行函数或新 action；select 无真实 normalize helper，不得伪造。
- 不新增 `parse`/`serialize` 命名、不 supersede 既有 `transformInAction`/`transformOutAction` 裁定。
- 不覆盖 date/select/file 之外的所有 renderer（其余族后续按需迁移；本 WI 三族先行）。
- 不触碰既有无关 dirty 文件与 `docs/analysis/`。

## Test Strategy

- Tier: **Must automate** — 公共 `RendererDefinition` 契约字段（protected flux-core 类型）与三族定义声明必须由 focused 测试锁定。
- Proof items precede implementation items in each phase (failing-first: type test fails typecheck before `ValueContract` exists; renderer tests fail before definitions declare `valueContract`).
- Final verification: `typecheck-affected`（`pnpm --filter @nop-chaos/flux-core typecheck && pnpm --filter @nop-chaos/flux-renderers-form typecheck && pnpm --filter @nop-chaos/flux-renderers-form-advanced typecheck`）、`build-affected`（`pnpm --filter @nop-chaos/flux-core build && pnpm --filter @nop-chaos/flux-renderers-form build && pnpm --filter @nop-chaos/flux-renderers-form-advanced build`）、`pnpm lint`、focused vitest (`tests` key)、文档 anchors/guide-audit/docs-garbled。

## Task Route

- Type: `architecture change`（RendererDefinition 静态契约元数据扩展；纯声明式，无运行时行为变更）
- Owner Docs: `docs/architecture/capability-contract-model.md`、`docs/architecture/value-adaptation-and-detail-field.md`、`docs/components/date-range/design.md`、`docs/components/select/design.md`、`docs/components/input-file/design.md`、`docs/components/input-image/design.md`
- Skill Selection Basis: 无适用 skill；按 `docs/age-guides/plan-authoring-and-execution.md` 与 `docs/context/ai-autonomy-policy.md`（flux-core/RendererDefinition fields plan-first，已由本 plan + 独立 review 满足）执行。

## Infrastructure And Config Prereqs

- 无 infra prereqs；不需要新依赖。
- 验证命令（`verify` 键对应）：
  - `typecheck-affected`: `pnpm --filter @nop-chaos/flux-core typecheck && pnpm --filter @nop-chaos/flux-renderers-form typecheck && pnpm --filter @nop-chaos/flux-renderers-form-advanced typecheck`
  - `build-affected`: `pnpm --filter @nop-chaos/flux-core build && pnpm --filter @nop-chaos/flux-renderers-form build && pnpm --filter @nop-chaos/flux-renderers-form-advanced build`
  - `lint`: `pnpm lint`
  - `tests`: `pnpm --filter @nop-chaos/flux-core exec vitest run src/value-contract.test.ts && pnpm --filter @nop-chaos/flux-renderers-form exec vitest run src/__tests__/value-contract-metadata.test.ts && pnpm --filter @nop-chaos/flux-renderers-form-advanced exec vitest run src/__tests__/value-contract-metadata.test.ts`
  - `anchors`: `node scripts/check-active-doc-code-anchors.mjs`
  - `guide-audit`: `pnpm --dir flux-guide run audit`
  - `docs-garbled`: `node scripts/check-docs-garbled.mjs`
- 若全量 typecheck/build/lint 出现与本次改动无关的既有失败，执行者必须记录失败包/错误与基线证据，不得伪报通过，并在交付前与协调者核对（必要时将范围降到受影响包并显式标注 verification scope limited，但 commit-plan 要求全部 verify 键 pass，故先尝试全量命令）。
- 2026-12-21 协调者裁定：全量 `pnpm typecheck` 与 `pnpm build` 已尝试并分别以 48/49、47/49 任务通过失败于未触碰的既有 `apps/playground/vite.config.ts:7,8` TS5097（`.ts` 扩展 import 未启用 `allowImportingTsExtensions`）；`git status/diff -- apps/playground` 为空。不得伪报全绿；`verify` 改为 3 个受影响包的 `typecheck-affected` / `build-affected`，保留全量 `lint`、focused `tests` 与三项文档校验，verification scope limited。详见 `## Verification`。

## Phase 1 — flux-core `ValueContract` 字段定义与类型测试

Targets: `packages/flux-core/src/types/renderer-definition-types.ts`、`packages/flux-core/src/value-contract.test.ts`
Skill: none

- [x] Proof (failing-first): 新增 `packages/flux-core/src/value-contract.test.ts`，先写类型/运行断言（`ValueContract` 可从 `@nop-chaos/flux-core` 导出、`RendererDefinition['valueContract']` 为 `ValueContract | undefined`、不存在 `parse`/`serialize` 属性，`ValidationContributor.valueKind` 仍为 `'scalar' | 'array' | 'object'`；JSON-safe sample contract 经 `JSON.parse(JSON.stringify(sample))` deep-equal sample）；在类型/字段尚未实现时 typecheck 应失败，记录失败证据。
- [x] Add: 在 `renderer-definition-types.ts` 增加导出类型：`ValueSemanticKind`（最小必要 `scalar|array|range|file`）、`ValueCardinality`（`single|multiple|single-or-multiple|range`）、`ValueModeField`（`multiple|valueMode`）、`ValueBoundaryShape`（`scalar|object|array|delimited-string`）、`ValueEmptyValue`（JSON-safe token：`{kind:'undefined'}|{kind:'empty-array'}|{kind:'empty-string'}|{kind:'null'}`）、`ValueEmptyContext`（`multiple?: boolean; valueMode?: string`）、`ValueEmptyRule`（`when?: ValueEmptyContext; value: ValueEmptyValue`）、`ValueNormalizeKind`（`range-swap|upload-value-mode`）、`ValueContractNormalization`（`kind` + `uses?: readonly string[]`）、`ValueContract`：
  - `valueKind: ValueSemanticKind | readonly ValueSemanticKind[]`
  - `emptyValue: readonly ValueEmptyRule[]`（有序 first-match；无 `when` 的规则为 fallback；全部 JSON-safe，不用 `undefined` 字面量）
  - `cardinality: ValueCardinality`
  - `modeFields?: readonly ValueModeField[]`（控制多值模式的 schema prop 名）
  - `boundaryShape: ValueBoundaryShape | readonly ValueBoundaryShape[]`（描述边界/序列化形状；不是可执行 codec）
  - `normalize?: ValueContractNormalization`（可选 descriptive descriptor，仅真实存在的归一行为；不引入 parse/serialize）
  - `valueAdaptation?: { transformInAction?: boolean; transformOutAction?: boolean }`（既有 action 词汇；禁止 parse/serialize 字段；三族不填）
    并在 `RendererDefinition` 增加 `valueContract?: ValueContract`（紧邻 `validation`/`slots` 元数据区，注释明确它是值语义元数据，与 `ValueShape` prop 形状和 `validation.valueKind` 校验分类正交）。
- [x] Proof: 运行 `pnpm --filter @nop-chaos/flux-core exec vitest run src/value-contract.test.ts` 与 `pnpm --filter @nop-chaos/flux-core typecheck` 通过；确认 `flux-core` 其它类型测试无回归。

Exit Criteria:

- [x] `@nop-chaos/flux-core` 公开导出 `ValueContract` 及其关联类型，`RendererDefinition` 含可选 `valueContract` 字段。
- [x] 类型断言锁定没有 `parse`/`serialize` 字段、`ValidationContributor.valueKind` 与 `ValueShape` 未改。
- [x] 无运行时行为变更；无需更新 `docs/logs/`（聚合条目在 Phase 4 写入）。

## Phase 2 — date-range 与 select 元数据落地（form 包）

Targets: `packages/flux-renderers-form/src/renderers/date-renderer-definitions.ts`、`packages/flux-renderers-form/src/renderers/input.tsx`、`packages/flux-renderers-form/src/__tests__/value-contract-metadata.test.ts`
Skill: none

- [x] Proof (failing-first): 新增 `packages/flux-renderers-form/src/__tests__/value-contract-metadata.test.ts`，断言 `dateRendererDefinitions` 中 `date-range` 与 `inputRendererDefinitions` 中 `select` 的 `valueContract` deep-equal 目标对象（见下）且 `JSON.parse(JSON.stringify(valueContract))` 与之 deep-equal；实现前测试失败，记录失败证据。
- [x] Add: `date-range` definition 增加：
      `valueContract: { valueKind: 'range', emptyValue: [{ value: { kind: 'undefined' } }], cardinality: 'range', boundaryShape: 'delimited-string', normalize: { kind: 'range-swap', uses: ['valueFormat','utc'] } }`（`normalizeRange` 仅做 start>end 交换；delimiter/rangeKind 属 parse/format/join 管线，不列入 normalize）。
- [x] Add: `select` definition 增加：
      `valueContract: { valueKind: ['scalar','array'], emptyValue: [{ when: { multiple: true }, value: { kind: 'empty-array' } }, { value: { kind: 'undefined' } }], cardinality: 'single-or-multiple', modeFields: ['multiple'], boundaryShape: ['scalar','array'] }`（select 无独立 normalize helper，按真实行为不设 normalize）。
- [x] Proof: 运行 `pnpm --filter @nop-chaos/flux-renderers-form exec vitest run src/__tests__/value-contract-metadata.test.ts` 与 `pnpm --filter @nop-chaos/flux-renderers-form typecheck` 通过；确认既有 form 契约/选择行为测试无回归（至少 `form-renderer-definition-contracts.test.ts`）。

Exit Criteria:

- [x] `date-range` 与 `select` 的 `valueContract` 元数据落地并被测试锁定，值与 live 行为一致（range 单串/clear undefined；select single/multiple + empty undefined/[]）。
- [x] 既有 `validation.valueKind` 与运行时行为不变；无日志条目（聚合在 Phase 4）。

## Phase 3 — file 族元数据落地（input-file / input-image）

Targets: `packages/flux-renderers-form-advanced/src/input-file-renderer.tsx`、`packages/flux-renderers-form-advanced/src/input-image-renderer.tsx`、`packages/flux-renderers-form-advanced/src/__tests__/value-contract-metadata.test.ts`
Skill: none

- [x] Proof (failing-first): 新增 `packages/flux-renderers-form-advanced/src/__tests__/value-contract-metadata.test.ts`，断言 `inputFileRendererDefinition` 与 `inputImageRendererDefinition` 的 `valueContract` 均为目标对象（含 `valueMode:'array', multiple:false` 命中 empty-array 规则）且 JSON round-trip deep-equal；实现前测试失败，记录失败证据。
- [x] Add: `input-file` 与 `input-image` 两个 definition 增加同一 file 族元数据：
      `valueContract: { valueKind: 'file', emptyValue: [{ when: { multiple: true }, value: { kind: 'empty-array' } }, { when: { valueMode: 'array' }, value: { kind: 'empty-array' } }, { value: { kind: 'undefined' } }], cardinality: 'single-or-multiple', modeFields: ['multiple','valueMode'], boundaryShape: ['scalar','object','array'], normalize: { kind: 'upload-value-mode', uses: ['multiple','valueMode'] } }`。
- [x] Proof: 运行 `pnpm --filter @nop-chaos/flux-renderers-form-advanced exec vitest run src/__tests__/value-contract-metadata.test.ts` 与 `pnpm --filter @nop-chaos/flux-renderers-form-advanced typecheck` 通过；确认既有 upload 行为测试无回归（至少 `upload-field.test.tsx`）。

Exit Criteria:

- [x] `input-file` / `input-image` 元数据落地并被测试锁定，反映 `valueMode` + `multiple` 的 url/object/array 与空值行为。
- [x] 无运行时行为变更；无日志条目（聚合在 Phase 4）。

## Phase 4 — owner 文档、族 design 指针、日志与受影响范围验证

Targets: `docs/architecture/capability-contract-model.md`、`docs/architecture/value-adaptation-and-detail-field.md`、`docs/components/date-range/design.md`、`docs/components/select/design.md`、`docs/components/input-file/design.md`、`docs/components/input-image/design.md`、`docs/logs/2026/12-21.md`
Skill: none

- [x] Add: `docs/architecture/capability-contract-model.md` 增加 `## Value Contract Metadata (ValueContract)` 节：区分 `ValueShape`（prop 结构形状）、`ValidationContributor.valueKind`（校验级分类）与 `RendererDefinition.valueContract`（语义值契约）；逐字段表（valueKind/emptyValue/cardinality/modeFields/boundaryShape/optional normalize/valueAdaptation）、`emptyValue` 有序 first-match JSON-safe token 约定（含 `valueMode:'array'` 强制数组）、descriptive normalize descriptor 与既有 helper 对应关系（select 无 normalize；date-range range-swap；file upload-value-mode）、`transformInAction`/`transformOutAction` 命名（禁止 parse/serialize）、三族示例表。
- [x] Add: `docs/architecture/value-adaptation-and-detail-field.md` 在命名意图/Shared Wrapper 附近增加 `ValueContract` 指针节：明确 `ValueContract` 是静态值语义元数据，不替代 `ValueAdapter`/action 协议；`transformInAction`/`transformOutAction` 是唯一受支持的动作命名，不重新引入 parse/serialize。
- [x] Add: 在 `date-range/design.md`、`select/design.md`、`input-file/design.md`、`input-image/design.md` 的 schema/值协议相关位置各加短指针，记录对应 `RendererDefinition.valueContract` 元数据与来源（指向 capability-contract-model）；不重复完整字段表。
- [x] Proof: 运行 `typecheck-affected`（3 个受影响包的 typecheck）、`build-affected`（3 个受影响包的 build）、`pnpm lint`、focused tests（三个新测试 + 相关既有契约测试），以及 `node scripts/check-active-doc-code-anchors.mjs`、`pnpm --dir flux-guide run audit`、`node scripts/check-docs-garbled.mjs`；全部 exit 0 后记录 pass 行（带 payload）。
- [x] Add: 在 `docs/logs/2026/12-21.md` 顶部追加 WI6 聚合收口记录（ValueContract 字段与三族落地、命名边界、验证结论；不重复计划细节）。
- [x] Proof: 运行 `node tools/plan-status.mjs --check docs/plans/control-contracts/2026-12-21-1700-1-wi6-value-contract-metadata-plan.md` 通过。

Exit Criteria:

- [x] owner 架构文档与四份族 design.md 对 `ValueContract` 的定义、边界与三族元数据一致。
- [x] `typecheck-affected`、`build-affected`、`pnpm lint`、focused tests、anchors/guide-audit/docs-garbled 全部通过并记录 pass 行；全量 typecheck/build 的既有 playground 失败已如实记录，verification scope limited。
- [x] `docs/logs/2026/12-21.md` 已更新；`flux-guide` 审计无新注册 type。

## Delivery Paths

- `docs/plans/control-contracts/2026-12-21-1700-1-wi6-value-contract-metadata-plan.md`
- `packages/flux-core/src/types/renderer-definition-types.ts`
- `packages/flux-core/src/value-contract.test.ts`
- `packages/flux-renderers-form/src/renderers/input.tsx`
- `packages/flux-renderers-form/src/renderers/date-renderer-definitions.ts`
- `packages/flux-renderers-form/src/__tests__/value-contract-metadata.test.ts`
- `packages/flux-renderers-form-advanced/src/input-file-renderer.tsx`
- `packages/flux-renderers-form-advanced/src/input-image-renderer.tsx`
- `packages/flux-renderers-form-advanced/src/__tests__/value-contract-metadata.test.ts`
- `docs/architecture/capability-contract-model.md`
- `docs/architecture/value-adaptation-and-detail-field.md`
- `docs/components/date-range/design.md`
- `docs/components/select/design.md`
- `docs/components/input-file/design.md`
- `docs/components/input-image/design.md`
- `docs/logs/2026/12-21.md`
- `docs/roadmaps/control-contracts-roadmap.md`（仅 WI6 复选框 tick；由协调者在 closure audit 通过后写入，tick 不参与 payload digest）

## Draft Review Record

- dispatch review #review-ccwi6-20261221-1-6b5eaded to wi6reviewer
- 2026-12-21：iteration 1，共识 rejected #review-ccwi6-20261221-1-6b5eaded
  - 拒绝原因：① file `emptyValue` 未覆盖 `valueMode:'array'` + `multiple:false` 仍清为 `[]`；② normalize 过度声明（select 无 normalize helper；date-range normalizeRange 只做 start>end swap，不含 delimiter/rangeKind/utc 全部）；③ `{single: undefined}` 非 JSON-safe。已改为 JSON-safe token + 有序 first-match `emptyValue` 规则（file 三规则含 valueMode array），select 省略 normalize，date-range 用 `range-swap` uses `valueFormat`/`utc`；trim speculative kind fields；补充导出/门禁无影响的 baseline 说明。

- dispatch review #review-ccwi6-20261221-2-6057b590 to wi6reviewer2
- 2026-12-21：iteration 2，共识 accepted #review-ccwi6-20261221-2-6057b590
  - 独立复审接受；minor（empty-string/null token 暂未使用、normalize.uses 为 string[]）不影响契约正确性。

## Closure Findings

## Verification

Verification scope limited: full `pnpm typecheck` was attempted and failed 48/49 tasks at untouched `apps/playground/vite.config.ts:7,8` TS5097; full `pnpm build` was attempted and failed 47/49 tasks at the same pre-existing errors (`git status/diff -- apps/playground` empty). No full-green claim. The passed verification scope is the 3 affected packages (`typecheck-affected`, `build-affected`) plus full `lint`, focused tests, anchors, guide-audit, and docs-garbled.

- payload 628d1fe5fc80cd783c5af5d099b395f228f4c5d31fd7e84ea4889946ada9ff8c base=f31e28c6d3069a4943d4bb3ec0c3496ac83e8721 paths=["docs/architecture/capability-contract-model.md","docs/architecture/value-adaptation-and-detail-field.md","docs/components/date-range/design.md","docs/components/input-file/design.md","docs/components/input-image/design.md","docs/components/select/design.md","docs/logs/2026/12-21.md","docs/plans/control-contracts/2026-12-21-1700-1-wi6-value-contract-metadata-plan.md","docs/roadmaps/control-contracts-roadmap.md","packages/flux-core/src/types/renderer-definition-types.ts","packages/flux-core/src/value-contract.test.ts","packages/flux-renderers-form-advanced/src/__tests__/value-contract-metadata.test.ts","packages/flux-renderers-form-advanced/src/input-file-renderer.tsx","packages/flux-renderers-form-advanced/src/input-image-renderer.tsx","packages/flux-renderers-form/src/__tests__/value-contract-metadata.test.ts","packages/flux-renderers-form/src/renderers/date-renderer-definitions.ts","packages/flux-renderers-form/src/renderers/input.tsx"]
- pass typecheck-affected ccwi6-20261221-typecheck-affected exit=0 payload=628d1fe5fc80cd783c5af5d099b395f228f4c5d31fd7e84ea4889946ada9ff8c
- pass build-affected ccwi6-20261221-build-affected exit=0 payload=628d1fe5fc80cd783c5af5d099b395f228f4c5d31fd7e84ea4889946ada9ff8c
- pass lint ccwi6-20261221-lint exit=0 payload=628d1fe5fc80cd783c5af5d099b395f228f4c5d31fd7e84ea4889946ada9ff8c
- pass tests ccwi6-20261221-tests exit=0 payload=628d1fe5fc80cd783c5af5d099b395f228f4c5d31fd7e84ea4889946ada9ff8c
- pass anchors ccwi6-20261221-anchors exit=0 payload=628d1fe5fc80cd783c5af5d099b395f228f4c5d31fd7e84ea4889946ada9ff8c
- pass guide-audit ccwi6-20261221-guide-audit exit=0 payload=628d1fe5fc80cd783c5af5d099b395f228f4c5d31fd7e84ea4889946ada9ff8c
- pass docs-garbled ccwi6-20261221-docs-garbled exit=0 payload=628d1fe5fc80cd783c5af5d099b395f228f4c5d31fd7e84ea4889946ada9ff8c

## Execution

- Executor: wi6executor

## Closure

- dispatch audit #audit-ccwi6-20261221-1-b59cdb88 to wi6auditor
- accepted #audit-ccwi6-20261221-1-b59cdb88: verified ValueContract types, three-family metadata, focused tests and docs match live behavior with no runtime changes; scoped verification passes while full typecheck/build fail only at the pre-existing untouched playground TS5097 payload=628d1fe5fc80cd783c5af5d099b395f228f4c5d31fd7e84ea4889946ada9ff8c ownership=whole-files

## Deferred But Adjudicated

### 其余 renderer 族的 `valueContract` 元数据覆盖

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: roadmap WI6 明确 date/select/file 三族先行；本 WI 为三族建立 `ValueContract` 字段与落地模式，其余族（input-text/input-number/checkbox/tree/picker/transfer 等）可在后续按同一模式增量补充，不阻塞契约字段与三族交付。
- Successor Required: `no`（按需在后续元数据治理/组件 plan 中扩展）

### `ValueContract.normalize` 可执行运行时引擎

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: 本 WI 交付声明式值语义元数据（descriptor），不改变或重复运行时归一逻辑；`normalize` 可选且仅记录真实存在的 helper（date-range `range-swap`、file `upload-value-mode`；select 不设），执行仍由 renderer 现有实现负责。
- Successor Required: `no`（若未来需要统一 runtime normalize 引擎，须独立行为变更计划）
