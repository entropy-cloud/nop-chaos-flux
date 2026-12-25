---
status: active
mission: control-contracts
work-item: M2-WI8
verify: [tc, build, guide-types, lint, tests, anchors, guide, docs]
---

# 2026-12-21 WI8 选项字段映射实现归一计划

> Source: `docs/roadmaps/control-contracts-roadmap.md` M2-WI8
> Related: `docs/architecture/api-data-source.md` §Choice Options Consumption Contract、`docs/architecture/flux-page-dict-loading-and-precompile.md`、`docs/references/naming-conventions.md` §4.3/§WI8 实现边界

## Current Baseline

- **多套选项归一器并存（live 核实）**：
  - `packages/flux-renderers-form/src/renderers/input-choice-utils.ts:45-107`：`sanitizeChoiceOptions`/`sanitizeChoiceGroups` —— choice 控件（select/radio-group/checkbox-group/button-group-select）规范：对象必须有 string `label` 与 primitive `value`（string/number/boolean），保留额外字段，`disabled === true ? true : undefined`，`disabledTip` 仅 string，非法条目丢弃；不接受 primitive 选项。
  - `packages/flux-renderers-form-advanced/src/option-normalize.ts:46-120`：transfer/picker 用 `normalizeOption`/`normalizeOptions` —— 支持显式 `valueKey`/`labelKey`、fallback `value`/`id` 与 `label`/`name`/value、primitive 候选、值 `toOptionValue` 原样或 `String`、输出 `{label,value,disabled?,raw}`。
  - `packages/flux-renderers-form-advanced/src/tree-options.ts:25-110`：树用 `labelField`/`valueField`/`childrenKey` 经 `getIn` 读取并构造 `TreeOptionMeta`（含 valuePath/depth/children/deferChildren 等树专属派生；空/缺失 value 有 `${label}:${index}` fallback）。
  - `packages/flux-renderers-data/src/table-renderer/table-row-option-state.ts:72-77`：`optionRow.valueField` 经 `getIn(record, valueField)` 比较行值。
  - `packages/flux-renderers-form-advanced/src/picker-helpers.ts:71-98`：`mapSelectionRows` 用 `valueKey`/`labelKey` 从 selection rows 构造 value→label/row map；`picker-renderer.tsx` 以 `valueKey: valueField, labelKey: labelField` 调用（`valueField`→`valueKey` 命名适配）。
  - `packages/flux-renderers-graph/src/graph-search.ts:24-36` 与 `graph-renderer.tsx` 以 `labelField`/`typeField`/`levelField` 从节点记录读取展示字段（非 options 编码协议，保留字段名与语义）。
- **useDictOptions 丢元数据**：`packages/flux-renderers-form/src/renderers/use-dict-options.ts:112-128` 把 `DictBean.options` 手工 map 成 `{label, value, disabled: false}`，丢弃 `code`/`description` 等额外字段，且与 `sanitizeChoiceOptions` 的 `disabled: true/undefined` 归一不一致；WI1 owner 契约明确要求保留 `code`/`description` 等元数据。
- **dict 支持不一致**：`SelectSchema`（`schemas.ts:148-151`）与 `ButtonGroupSelectSchema`（`:288`）声明 `dict` 且在 `input.tsx`/`input-renderer-definitions-aux.ts` 注册 `dict` slot；`CheckboxGroupSchema`/`RadioGroupSchema`（`:179-190`）无 `dict` 字段/注册/消费。WI1 契约已裁定 `dict` 为扁平选项字段统一绑定（`select`/`button-group-select`/`checkbox-group`/`radio-group`），`dict > options`。
- **既有已决边界（不重开）**：WI1 裁定保持所有 author-facing 字段名不变——picker 的 `valueField`/`labelField`/`joinValues`/`extractValue`/`delimiter`、transfer 的 `valueKey`/`labelKey`、tree 的 `labelField`/`valueField`/`childrenKey`、table `optionRow.valueField`、graph/tree `labelField` 等全部冻结保留；不新增第二套 options 协议/别名；picker `joinValues`/`extractValue`/`delimiter` 值编码行为保持现状（`picker-amis-fields.test.tsx` 锁定）。
- 环境基线：全量 `pnpm typecheck`/`pnpm build` 存在未触碰的既有 `apps/playground/vite.config.ts` TS5097 失败；本 plan 验证受影响包 + 全量 lint + focused tests + 文档校验，不声称 full-green。

## Goals

- 在 `packages/flux-core/src/option-projection.ts` 建立**单一选项投影 helper 模块**并公开导出：`readOptionField`、`projectOption`、`projectOptions`、`projectChoiceOptions`、`projectChoiceGroups` 及相关类型；`readOptionField` 支持 `lookup: 'property' | 'path'`（默认 literal property，tree/table 显式传 `'path'` 使用 `getIn`），`projectOption` 精确保留 option-normalize 的 key-presence fallback（显式 key 存在但值为 undefined 时不回退；缺 key 时按 `in` 存在性依次取 value/id、label/name，再 fallback String(value)）、非记录候选/non-primitive 值经 String 强转（`coerceNonPrimitiveValues` 开关）与 choice 严格 primitive 模式、disabled/disabledTip 归一与元数据保留开关。
- 迁移漂移消费点到该 helper，不新增第二套 options 协议、不改 author-facing 字段名/schema 语义：
  - `input-choice-utils.ts` 的 `sanitizeChoiceOptions`/`sanitizeChoiceGroups` 委托 `projectChoiceOptions`/`projectChoiceGroups`；
  - `use-dict-options.ts` 使用 `projectChoiceOptions` 投影 `DictBean.options`，保留 `code`/`description` 等元数据，统一 disabled 归一（true 保留、否则 undefined），更新旧测试期望并新增元数据保留测试；
  - `option-normalize.ts` 委托 `projectOptions`（显式 valueKey/labelKey、primitive、coerce value to string、raw 输出）；transfer/picker 现有行为保持；
  - `tree-options.ts` 的 label/value/children 读取改用 `readOptionField`（保留 tree 自有 fallback/valuePath/children 派生）；
  - `table-row-option-state.ts`、`picker-helpers.ts` mapSelectionRows、`graph-search.ts`/`graph-renderer.tsx` 字段读取改用 `readOptionField`（保持既有 fallback 与字段名）。
- 在 `CheckboxGroupSchema`/`RadioGroupSchema` 增加 `dict?: string` 声明、在 `input-renderer-definitions-aux.ts` 注册 `dict` slot，并让 `CheckboxGroupRenderer`/`RadioGroupRenderer` 消费 `useDictOptions`（`dict > options`、loading/error 合并）与统一选项投影；新增 dict 集成测试。同步 `flux-guide/design-patterns/form-basic-fields.md` 的 radio-group/checkbox-group 属性表补 `dict`，并在受影响包 build 后运行 `pnpm --dir flux-guide run generate-types` 重新生成 `flux-guide/flux-types/schema.d.ts`（该文件提交入库）。
- 同步 owner 文档（`api-data-source.md`、`flux-page-dict-loading-and-precompile.md`、相关组件 design 文档、日志），记录 WI8 已落地的统一 helper/dict 覆盖/元数据保留，并跑通类型/构建/lint/focused tests/文档校验。

## Non-Goals

- 不改变任何 author-facing schema 字段名或 options 协议（不重命名 transfer `valueKey`/`labelKey`，不扩展 picker `joinValues`/`extractValue`/`delimiter` 到其他控件，不新增 `optionsSource` 等）。
- 不改 picker `joinValues`/`extractValue`/`delimiter` 行为，不改 filter/search/source/remote-option 逻辑。
- 不改 tree 递归元数据/cascade/valuePath/deferChildren 语义；不改 table/list `optionRow` 标记输出语义；不改 graph 布局/节点/边渲染行为。
- 不改 `ValueShape`/`ValueContract`/validation/`RendererDefinition` 元数据字段；不新增公共包。
- 不修复既有 playground TS5097 失败；不触碰 `docs/analysis/` 与其他脏文件。

## Test Strategy

- Tier: **Must automate** — 跨包共享投影 helper、form choice dict 行为与各消费点迁移须有直接回归测试。
- Proof items precede implementation in each phase (failing-first tests for new helper, dict support, metadata preservation).
- Final verification: affected 包 typecheck/build（flux-core / flux-renderers-form / flux-renderers-form-advanced / flux-renderers-data / flux-renderers-graph）、`pnpm --dir flux-guide run generate-types`（验证生成类型与提交文件一致）、全量 `pnpm lint`、focused tests、anchors/guide-audit/docs-garbled。verification scope limited（不声称 full-green）。

## Task Route

- Type: `implementation-only change`（既有选项归一器收敛重构 + checkbox/radio dict 补齐，行为仅限 WI1 契约要求的元数据保留与 dict 一致化）
- Owner Docs: `docs/architecture/api-data-source.md`、`docs/architecture/flux-page-dict-loading-and-precompile.md`、`docs/references/naming-conventions.md`、`docs/components/checkbox-group/design.md`、`docs/components/radio-group/design.md`、`docs/components/button-group-select/design.md`、`docs/components/transfer/design.md`、`docs/components/picker/design.md`、`docs/components/input-tree/design.md`、`docs/components/tree-select/design.md`、`docs/components/table/design.md`、`docs/components/list/design.md`、`docs/components/graph/design.md`、`flux-guide/design-patterns/form-basic-fields.md`
- Skill Selection Basis: 无适用 skill；按 `docs/age-guides/plan-authoring-and-execution.md` 与 `docs/references/naming-conventions.md` §4.3/WI8 实现边界执行。

## Infrastructure And Config Prereqs

- 无 infra prereqs；无新依赖。
- 验证命令（`verify` 键对应）：
  - `tc`: `pnpm --filter @nop-chaos/flux-core typecheck && pnpm --filter @nop-chaos/flux-renderers-form typecheck && pnpm --filter @nop-chaos/flux-renderers-form-advanced typecheck && pnpm --filter @nop-chaos/flux-renderers-data typecheck && pnpm --filter @nop-chaos/flux-renderers-graph typecheck`
  - `build`: `pnpm --filter @nop-chaos/flux-core build && pnpm --filter @nop-chaos/flux-renderers-form build && pnpm --filter @nop-chaos/flux-renderers-form-advanced build && pnpm --filter @nop-chaos/flux-renderers-data build && pnpm --filter @nop-chaos/flux-renderers-graph build`
  - `guide-types`: `pnpm --dir flux-guide run generate-types`（受影响构建之后运行；验证生成的 `flux-guide/flux-types/schema.d.ts` 与提交内容无额外 diff）
  - `lint`: `pnpm lint`
  - `tests`: `pnpm --filter @nop-chaos/flux-core exec vitest run src/option-projection.test.ts && pnpm --filter @nop-chaos/flux-renderers-form exec vitest run src/__tests__/input-choice-utils.test.ts src/__tests__/select-dict-loading.test.tsx src/__tests__/choice-dict-support.test.tsx src/__tests__/form-renderer-definition-contracts.test.ts && pnpm --filter @nop-chaos/flux-renderers-form-advanced exec vitest run src/__tests__/option-normalize.test.ts src/__tests__/picker-helpers.test.ts src/__tests__/transfer-renderer.test.tsx src/__tests__/picker-renderer.test.tsx src/__tests__/picker-amis-fields.test.tsx src/__tests__/tree-options.test.ts && pnpm --filter @nop-chaos/flux-renderers-data test -- src/__tests__/table-option-row.test.tsx src/__tests__/list-option-row.test.tsx && pnpm --filter @nop-chaos/flux-renderers-graph exec vitest run src/graph-search.test.ts`
  - `anchors`: `node scripts/check-active-doc-code-anchors.mjs`
  - `guide`: `pnpm --dir flux-guide run audit`
  - `docs`: `node scripts/check-docs-garbled.mjs`
- 既有全量 `pnpm typecheck`/`pnpm build` 在未触碰 `apps/playground/vite.config.ts:7,8` TS5097 失败；本 WI 记录 verification scope limited / no full-green claim。

## Phase 1 — flux-core 单一选项投影 helper + 单元测试

Targets: `packages/flux-core/src/option-projection.ts`、`packages/flux-core/src/option-projection.test.ts`、`packages/flux-core/src/index.ts`
Skill: none

- [x] Proof (failing-first): 新增 `packages/flux-core/src/option-projection.test.ts`，覆盖：`readOptionField` 默认 literal property 读取（dotted key 作为字面量 key，present-but-undefined 保留），`{lookup:'path'}` 经 `getIn` 读取 dotted path；`projectOption` 显式 key 存在但值为 undefined 时不回退（rejected），显式 key 缺失时按 `value`/`id` 与 `label`/`name` 的 `in`-presence fallback，primitive/non-record 候选与 non-primitive 值 coercion 规则（对照 `option-normalize.ts` live）、stringLabelOnly 丢弃非 string label、preserveExtra 保留 `code`/`description` 等字段、includeRaw、disabled/disabledTip 归一（true/string 才保留）、非法候选丢弃；`projectOptions` 非数组返回 []；`projectChoiceOptions`/`projectChoiceGroups` 与旧 sanitize 行为一致（含额外字段保留、group 空 options 丢弃）；在实现前失败并记录证据。
- [x] Add: 新建 `packages/flux-core/src/option-projection.ts` 导出类型/函数（`ProjectedOption`、`ProjectOptionConfig`、`readOptionField`、`projectOption`、`projectOptions`、`projectChoiceOptions`、`projectChoiceGroups`），从 `packages/flux-core/src/index.ts` 公开导出；不依赖 React/UI，不引入新依赖。
- [x] Proof: 运行 `pnpm --filter @nop-chaos/flux-core exec vitest run src/option-projection.test.ts` 与 `pnpm --filter @nop-chaos/flux-core typecheck` 通过。

Exit Criteria:

- [x] 单一 helper 模块导出并被 core 包公开，所有规则有 focused 单测覆盖。
- [x] 无 renderer 行为变化（本 phase 仅新增 helper/export）。

## Phase 2 — form 包迁移 + checkbox-group/radio-group dict 补齐

Targets: `packages/flux-renderers-form/src/renderers/input-choice-utils.ts`、`packages/flux-renderers-form/src/renderers/use-dict-options.ts`、`packages/flux-renderers-form/src/renderers/checkbox-group-renderer.tsx`、`packages/flux-renderers-form/src/renderers/input-choice-renderers.tsx`、`packages/flux-renderers-form/src/renderers/input-renderer-definitions-aux.ts`、`packages/flux-renderers-form/src/schemas.ts`、`packages/flux-renderers-form/src/__tests__/input-choice-utils.test.ts`、`packages/flux-renderers-form/src/__tests__/select-dict-loading.test.tsx`、`packages/flux-renderers-form/src/__tests__/choice-dict-support.test.tsx`、`packages/flux-renderers-form/src/__tests__/form-renderer-definition-contracts.test.ts`
Skill: none

- [x] Proof (failing-first): 更新 `select-dict-loading.test.tsx` 期望 `useDictOptions` 保留 `code`/`description` 等元数据且 `disabled` 按统一归一（非 true 不强制 false）——实现前失败；新增 `choice-dict-support.test.tsx` 覆盖 checkbox-group/radio-group 经 `env.loadDict` 加载选项渲染、`dict` 优先于 `options`、loading/error 行为（参考 select dict 测试/测试 harness）——实现前失败；在 `form-renderer-definition-contracts.test.ts` 断言 select/button-group-select/checkbox-group/radio-group 均注册 `dict` slot 且 schema 有 `dict` 字段——实现前失败。记录证据。
- [x] Fix: `input-choice-utils.ts` 的 `sanitizeChoiceOptions`/`sanitizeChoiceGroups` 改为委托 `@nop-chaos/flux-core` 的 `projectChoiceOptions`/`projectChoiceGroups`，保持既有导出签名与行为（disabled/disabledTip/extra 字段）。
- [x] Fix: `use-dict-options.ts` 改用统一投影 helper 生成 `ChoiceOption[]`（保留 `code`/`description` 等额外字段），并同步 `DictOptionsState`/cached/in-flight 逻辑不变；更新旧测试期望。
- [x] Add: `schemas.ts` 为 `CheckboxGroupSchema`/`RadioGroupSchema` 增加 `dict?: string`；`input-renderer-definitions-aux.ts` 为两 renderer 注册 `dict` prop slot。
- [x] Fix: `CheckboxGroupRenderer` 与 `RadioGroupRenderer` 消费 `useDictOptions(dictName)`：`dict` 非空时以 dict options 为准（优先于 inline/source options、忽略 groups 不适用），loading/error 合并同 select/button-group-select；`dict` 缺省保持现有 options/source 路径。
- [x] Proof: 运行 `input-choice-utils.test.ts`、`select-dict-loading.test.tsx`、`choice-dict-support.test.tsx`、`form-renderer-definition-contracts.test.ts` 与 `pnpm --filter @nop-chaos/flux-renderers-form typecheck` 通过。

Exit Criteria:

- [x] form 包所有选项归一调用统一走 helper，无重复 sanitize 逻辑；select/checkbox-group/radio-group/button-group-select 的 `dict` 声明/消费一致，元数据保留。
- [x] 既有 form 选择/字典测试回归通过（更新必要的旧期望并说明行为按 WI1 契约变更）。

## Phase 3 — form-advanced / data / graph 消费点迁移

Targets: `packages/flux-renderers-form-advanced/src/option-normalize.ts`、`packages/flux-renderers-form-advanced/src/tree-options.ts`、`packages/flux-renderers-form-advanced/src/picker-helpers.ts`、`packages/flux-renderers-data/src/table-renderer/table-row-option-state.ts`、`packages/flux-renderers-graph/src/graph-search.ts`、`packages/flux-renderers-graph/src/graph-renderer.tsx`
Skill: none

- [x] Proof (failing-first): 先新增/补充 focused 测试锁定迁移契约：core helper 单测已覆盖；对 form-advanced/data/graph 的现有测试作为回归基线运行，记录迁移前结果；确保 `mapSelectionRows` 对 fallback 行为有断言（可在既有 picker 测试验证或新增纯函数测试 `picker-helpers` valueKey/labelKey undefined 与显式 key 两路径）。
- [x] Fix: `option-normalize.ts` 的 `normalizeOption`/`normalizeOptions` 委托 `projectOption`/`projectOptions`（valueKey/labelKey、fallback value/id + label/name/value、primitive、coerce value to string、raw 输出），保持导出/行为兼容 transfer/picker。
- [x] Fix: `tree-options.ts` 的 label/value/children 读取改用 `readOptionField(..., { lookup: 'path' })`（保持 getIn 路径语义、默认 key、valueKey fallback、valuePath/children/deferChildren 派生不变）。
- [x] Fix: `picker-helpers.ts` `mapSelectionRows` 使用 `readOptionField` 读取 value/label（保留 `valueKey`/`labelKey` 可选及 fallback 语义）；不重命名 author-facing `valueField`/`labelField`。
- [x] Fix: `table-row-option-state.ts` 使用 `readOptionField(record, valueField, { lookup: 'path' })` 替代直接 `getIn`；`graph-search.ts`/`graph-renderer.tsx` 的 label/type/level 字段读取改用 `readOptionField`（默认 literal property，保持 dotted key 字面量与行为不变）。
- [x] Proof: 新增 `packages/flux-renderers-form-advanced/src/__tests__/option-normalize.test.ts`（显式 key 优先/缺失 fallback/present-undefined 不回退/non-primitive coercion/raw/disabled 归一）与 `picker-helpers.test.ts`（mapSelectionRows 显式 valueKey/labelKey、两者 undefined 时 row.value/label=value 的 fallback、dotted literal key）；运行 form-advanced 相关测试（上述两新测试 + `transfer-renderer.test.tsx`、`picker-renderer.test.tsx`、`picker-amis-fields.test.tsx`、`tree-options.test.ts`）、data `table-option-row.test.tsx`/`list-option-row.test.tsx`、graph `graph-search.test.ts`，并运行上述五包 typecheck。

Exit Criteria:

- [x] 四套 options 归一器全部收敛到 `@nop-chaos/flux-core` 单一 helper（或 `readOptionField` 单字段读取），无重复归一份实现。
- [x] transfer/picker/tree/table/list/graph 既有行为与 author-facing 字段名零破坏；tree/table/graph fallback 语义保持。

## Phase 4 — 文档同步、日志与验证收口

Targets: `docs/architecture/api-data-source.md`、`docs/architecture/flux-page-dict-loading-and-precompile.md`、`docs/components/checkbox-group/design.md`、`docs/components/radio-group/design.md`、`docs/components/button-group-select/design.md`、`docs/components/transfer/design.md`、`docs/components/picker/design.md`、`docs/components/input-tree/design.md`、`docs/components/tree-select/design.md`、`docs/components/graph/design.md`、`docs/logs/2026/12-21.md`
Skill: none

- [x] Fix: `docs/architecture/api-data-source.md` 的 Choice Options Consumption Contract 更新实现落地说明：统一投影 helper（`@nop-chaos/flux-core` option-projection）成为唯一归一路径，`dict` 覆盖四类扁平选项字段（select/button-group-select/checkbox-group/radio-group），`useDictOptions` 保留 code/description 元数据，picker/transfer/tree/table/graph 字段名维持 WI1 冻结例外。
- [x] Fix: `docs/architecture/flux-page-dict-loading-and-precompile.md` 更新“WI8 gap”为已落地：四类字段均支持 dict，元数据保留，共享投影 helper；仍记录无 loadDict 时 warn+空选项不回退（既有）。
- [x] Fix: `docs/components/checkbox-group/design.md` 与 `radio-group/design.md` 增补 `dict` 字段/优先级/错误槽/共享 helper 说明；`button-group-select/design.md` 的共享模块说明指向 `@nop-chaos/flux-core` helper；`transfer`/`picker`/`input-tree`/`tree-select`/`table`/`list`/`graph` design 各加短指针记录消费共享投影/字段读取 helper 且 author-facing 字段名不变（不重复 helper 全集）；`docs/references/naming-conventions.md` WI8 边界段把“已知缺口见…”更新为“已按 WI8 实现：统一 helper/dict 覆盖/元数据保留已落地”（不再指向待办）；`flux-guide/design-patterns/form-basic-fields.md` 为 radio-group/checkbox-group 属性表补 `dict` 行；`flux-guide/11-host-integration.md:153` 既有 dict 支持声明无需改动（本 WI 后变为真实）。
- [x] Add: 在 `docs/logs/2026/12-21.md` 顶部追加 WI8 聚合收口记录（统一 helper、三/四族迁移、dict 补齐、元数据保留、验证结论）。
- [x] Proof: 运行 `tc`、`build`、`guide-types`（在受影响构建之后执行 `pnpm --dir flux-guide run generate-types`，确认生成的 `flux-guide/flux-types/schema.d.ts` 已更新且再次运行无额外 diff）、`lint`、`tests`、`anchors`、`guide`、`docs` 全部 exit 0；记录八条 pass 行（带 payload）；`flux-guide` 注册键审计 169 types/169 rows；检查未触碰 `docs/analysis/` 与既有无关 dirty 文件。
- [x] Proof: 运行 `node tools/plan-status.mjs --check docs/plans/control-contracts/2026-12-21-1900-1-wi8-option-projection-unification-plan.md` 通过。

Exit Criteria:

- [x] owner 文档（api-data-source/flux-page-dict/相关 design.md）准确反映 live 实现；无重复/矛盾表述。
- [x] `docs/logs/2026/12-21.md` 已更新。
- [x] 所有验证 key（8 项）通过且记录 pass 行；生成类型 `flux-guide/flux-types/schema.d.ts` 已更新；verification scope limited（未包含既有 playground TS5097 全量构建），不声称 full-green。

## Delivery Paths

- `docs/plans/control-contracts/2026-12-21-1900-1-wi8-option-projection-unification-plan.md`
- `packages/flux-core/src/option-projection.ts`
- `packages/flux-core/src/option-projection.test.ts`
- `packages/flux-core/src/index.ts`
- `packages/flux-renderers-form/src/renderers/input-choice-utils.ts`
- `packages/flux-renderers-form/src/renderers/use-dict-options.ts`
- `packages/flux-renderers-form/src/renderers/checkbox-group-renderer.tsx`
- `packages/flux-renderers-form/src/renderers/input-choice-renderers.tsx`
- `packages/flux-renderers-form/src/renderers/input-renderer-definitions-aux.ts`
- `packages/flux-renderers-form/src/schemas.ts`
- `packages/flux-renderers-form/src/__tests__/input-choice-utils.test.ts`
- `packages/flux-renderers-form/src/__tests__/select-dict-loading.test.tsx`
- `packages/flux-renderers-form/src/__tests__/choice-dict-support.test.tsx`
- `packages/flux-renderers-form/src/__tests__/form-renderer-definition-contracts.test.ts`
- `packages/flux-renderers-form-advanced/src/option-normalize.ts`
- `packages/flux-renderers-form-advanced/src/tree-options.ts`
- `packages/flux-renderers-form-advanced/src/picker-helpers.ts`
- `packages/flux-renderers-form-advanced/src/__tests__/option-normalize.test.ts`
- `packages/flux-renderers-form-advanced/src/__tests__/picker-helpers.test.ts`
- `packages/flux-renderers-data/src/table-renderer/table-row-option-state.ts`
- `packages/flux-renderers-graph/src/graph-search.ts`
- `packages/flux-renderers-graph/src/graph-renderer.tsx`
- `docs/architecture/api-data-source.md`
- `docs/architecture/flux-page-dict-loading-and-precompile.md`
- `docs/components/checkbox-group/design.md`
- `docs/components/radio-group/design.md`
- `docs/components/button-group-select/design.md`
- `docs/components/transfer/design.md`
- `docs/components/picker/design.md`
- `docs/components/input-tree/design.md`
- `docs/components/tree-select/design.md`
- `docs/components/graph/design.md`
- `docs/components/table/design.md`
- `docs/components/list/design.md`
- `docs/references/naming-conventions.md`
- `flux-guide/design-patterns/form-basic-fields.md`
- `flux-guide/flux-types/schema.d.ts`
- `docs/logs/2026/12-21.md`
- `docs/roadmaps/control-contracts-roadmap.md`（仅 WI8 复选框 tick；由协调者在 closure audit 通过后写入，tick 不参与 payload digest）

## Draft Review Record

- dispatch review #review-ccwi8-20261221-1-5ea8d83d to wi8reviewer
- 2026-12-21：iteration 1，共识 rejected #review-ccwi8-20261221-1-5ea8d83d
  - 拒绝原因：① 未覆盖 flux-guide 面向作者的 surface（form-basic-fields.md 两属性表、11-host-integration:153、生成 types schema.d.ts 需 generate-types）；② readOptionField/projectOption 语义未区分 literal property vs getIn path 及 key-presence/undefined 回退/coercion 规则，直接以 getIn 包装会改变 option-normalize/picker/graph 行为；③ data package tests 命令绕过其 test 脚本内存配置；picker fallback 证明不确定；docs 漏 table/list design、naming-conventions WI8 边界、guide 文件。已全部补入 Phase1/3/4、verify 键 `guide-types`、tests 命令（含新 option-normalize/picker-helpers 测试）、Delivery Paths。

- dispatch review #review-ccwi8-20261221-2-5e2ea1e7 to wi8reviewer2
- 2026-12-21：iteration 2，共识 accepted #review-ccwi8-20261221-2-5e2ea1e7
  - 独立复审接受；minor 注意 labelKey present-but-undefined 在 live option-normalize 回退到 String(value) 而非拒绝，执行时以 live 行为与回归测试为准。

## Closure Findings

## Verification

- payload c4606663644ccdd32cf22fe65dae811fccc2c760fa556d8ca88772a31e9a9840 base=a0bf41826b81d647f43c7808e6090002b56e5944 paths=["docs/architecture/api-data-source.md","docs/architecture/flux-page-dict-loading-and-precompile.md","docs/components/button-group-select/design.md","docs/components/checkbox-group/design.md","docs/components/graph/design.md","docs/components/input-tree/design.md","docs/components/list/design.md","docs/components/picker/design.md","docs/components/radio-group/design.md","docs/components/table/design.md","docs/components/transfer/design.md","docs/components/tree-select/design.md","docs/logs/2026/12-21.md","docs/plans/control-contracts/2026-12-21-1900-1-wi8-option-projection-unification-plan.md","docs/references/naming-conventions.md","docs/roadmaps/control-contracts-roadmap.md","flux-guide/design-patterns/form-basic-fields.md","flux-guide/flux-types/schema.d.ts","packages/flux-core/src/index.ts","packages/flux-core/src/option-projection.test.ts","packages/flux-core/src/option-projection.ts","packages/flux-renderers-data/src/table-renderer/table-row-option-state.ts","packages/flux-renderers-form-advanced/src/__tests__/option-normalize.test.ts","packages/flux-renderers-form-advanced/src/__tests__/picker-helpers.test.ts","packages/flux-renderers-form-advanced/src/option-normalize.ts","packages/flux-renderers-form-advanced/src/picker-helpers.ts","packages/flux-renderers-form-advanced/src/tree-options.ts","packages/flux-renderers-form/src/__tests__/choice-dict-support.test.tsx","packages/flux-renderers-form/src/__tests__/form-renderer-definition-contracts.test.ts","packages/flux-renderers-form/src/__tests__/input-choice-utils.test.ts","packages/flux-renderers-form/src/__tests__/select-dict-loading.test.tsx","packages/flux-renderers-form/src/renderers/checkbox-group-renderer.tsx","packages/flux-renderers-form/src/renderers/input-choice-renderers.tsx","packages/flux-renderers-form/src/renderers/input-choice-utils.ts","packages/flux-renderers-form/src/renderers/input-renderer-definitions-aux.ts","packages/flux-renderers-form/src/renderers/use-dict-options.ts","packages/flux-renderers-form/src/schemas.ts","packages/flux-renderers-graph/src/graph-renderer.tsx","packages/flux-renderers-graph/src/graph-search.ts"]
- pass tc ccwi8-20261221-tc exit=0 payload=c4606663644ccdd32cf22fe65dae811fccc2c760fa556d8ca88772a31e9a9840
- pass build ccwi8-20261221-build exit=0 payload=c4606663644ccdd32cf22fe65dae811fccc2c760fa556d8ca88772a31e9a9840
- pass guide-types ccwi8-20261221-guide-types exit=0 payload=c4606663644ccdd32cf22fe65dae811fccc2c760fa556d8ca88772a31e9a9840
- pass lint ccwi8-20261221-lint exit=0 payload=c4606663644ccdd32cf22fe65dae811fccc2c760fa556d8ca88772a31e9a9840
- pass tests ccwi8-20261221-tests exit=0 payload=c4606663644ccdd32cf22fe65dae811fccc2c760fa556d8ca88772a31e9a9840
- pass anchors ccwi8-20261221-anchors exit=0 payload=c4606663644ccdd32cf22fe65dae811fccc2c760fa556d8ca88772a31e9a9840
- pass guide ccwi8-20261221-guide exit=0 payload=c4606663644ccdd32cf22fe65dae811fccc2c760fa556d8ca88772a31e9a9840
- pass docs ccwi8-20261221-docs exit=0 payload=c4606663644ccdd32cf22fe65dae811fccc2c760fa556d8ca88772a31e9a9840

## Execution

- Executor: wi8executor
- Failing-first evidence:
  - `packages/flux-core/src/option-projection.test.ts` (pre-implementation): 1 suite failed, 0 tests run — `Error: Cannot find module './option-projection.js'`.
  - form proof (pre-implementation): 3 files, 11 failed / 22 passed — 8 `choice-dict-support` failures, 2 `useDictOptions` metadata/disabled expectation failures, 1 missing `dict` slot contract failure.
  - Phase 3 before/after: new advanced tests 16/16 passed against the pre-migration implementation (existing advanced focused suite 33/33); data focused 19/19 and graph 8/8 also passed against the pre-migration files before the migration. After migration: advanced focused 49/49 across six files, graph 8/8, data package full suite 199 files / 1211 tests passed.

## Closure

- dispatch audit #audit-ccwi8-20261221-1-954c8f42 to wi8auditor
- accepted #audit-ccwi8-20261221-1-954c8f42: independent closure audit passed; helper semantics, migrations, dict/metadata behavior, tests, docs, and generated types verified; all eight verification keys exit 0 with scoped verification (no full-green claim) payload=c4606663644ccdd32cf22fe65dae811fccc2c760fa556d8ca88772a31e9a9840 ownership=whole-files

## Deferred But Adjudicated

### 全 renderer 选项消费统一（其余非扁平选项字段）

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: WI8 明确三/四族先行（select/checkbox-group/radio-group/button-group-select + transfer/picker/tree/table/graph 消费点）；其余组件文档/字段映射在后续元数据治理或按需迁移，不影响统一 helper 与已列消费点收敛。
- Successor Required: `no`
