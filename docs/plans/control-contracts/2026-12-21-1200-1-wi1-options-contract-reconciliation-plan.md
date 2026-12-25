---
status: active
mission: control-contracts
work-item: M1-WI1
verify: [anchors, guide-audit, docs-garbled]
---

# 2026-12-21 WI1 选项契约对账计划

> Source: `docs/roadmaps/control-contracts-roadmap.md` M1-WI1
> Related: `docs/analysis/2026-12-20-widget-system/flux-comparison-plan.md`、`docs/analysis/2026-12-20-widget-system-review.md` §5

## Current Baseline

- `docs/architecture/api-data-source.md` 已拥有 source-prop（`allowSource`）、`sourceStateKey` 与匿名 `source` 契约；但未定义选项消费的优先级、选项形状与字段映射边界。
- `docs/architecture/flux-page-dict-loading-and-precompile.md` 已拥有 `RendererEnv.loadDict`、`DictBean` 与 `dict` prop 契约；其 `select dict Property` 一节声称 `env.loadDict` 缺失时回退到 `props.props.options`，与 live 实现不符：`useDictOptions` 在 `loadDict` 缺失时 warn 并返回空选项，`input-choice-renderers.tsx` 的 `hasDict = !!dictName` 会继续忽略 `options`。
- live 选项取数（`packages/flux-renderers-form/src/renderers/input-choice-renderers.tsx`、`button-group-select-renderer.tsx`、`use-dict-options.ts`）：
  - 非空 `dict` 优先于 `options`；有 `dict` 时 `groups` 也被忽略，loading/error 以 dict 状态为主。
  - 无 `dict` 时 `select` 的非空 `groups` 优先于扁平 `options`；其余选项控件只消费 `options`。
  - `options` 既可以是内联数组，也可以是匿名 `source` 载体；编译器/运行时通过 `sourceStateKey: optionsSourceState` 把 source 结果写回 `props.props.options`，并在 `props.props.optionsSourceState` 发布 loading/error。source 不是 `options` 之外的第二条独立选项轨。
  - `useDictOptions` 当前把 `DictBean.options` 投影为 `{ label, value, disabled: false }`，丢失 `code`/`description` 等元数据；字面量 `options` 经 `sanitizeChoiceOptions` 则保留额外字段且仅把 `disabled: true` 归一为 true。该实现漂移由 WI8 修复，本 WI 只定义目标契约。
  - `dict` 目前只在 `select` 与 `button-group-select` 声明/消费；`checkbox-group` / `radio-group` 尚未声明 `dict`。目标一致性与实现迁移由 WI8 承接，本 WI 只裁定契约。
- live 选项字段映射：
  - `select` / `checkbox-group` / `radio-group` / `button-group-select` 固定使用标准 `{ label, value }` 形状，无映射字段。
  - `picker` 已按 v3 契约（`docs/components/picker/design.md:8`）使用 `valueField`/`labelField`，并消费 `joinValues`/`extractValue`/`delimiter`；`transfer` 仍使用 `valueKey`/`labelKey`，经 `option-normalize.ts` 归一；`input-tree` / `tree-select` 使用 `labelField`/`valueField`；`table.optionRow` 使用 `valueField`；`graph` 使用 `labelField` 读取节点展示字段。
  - `docs/references/naming-conventions.md` §3 与 §4.3 仍把 `valueField`/`labelField`/`joinValues`/`extractValue`/`delimiter` 整体列为不引入，与已落地的 picker v3 等实现冲突。
  - 仓库不存在独立 `options-source.md`；选项 contract 由 `api-data-source.md` 与 `flux-page-dict-loading-and-precompile.md` 共同拥有，本 WI 不新建 owner 文档。
- 接受的否决：不为 `OptionsSource` 引入 `async.load()` 函数形态（schema 不得携带函数，与 source/action 下沉原则冲突）。

## Goals

- 在既有 owner 文档中补齐选项消费契约：来源优先级、标准形状、字段映射边界、字典投影与已知实现缺口。
- 修正 `flux-page-dict-loading-and-precompile.md` 的 `loadDict` 缺失回退误述，使文档与 live 行为一致。
- 修订 `naming-conventions.md`，把已落地字段映射/值编码字段归类为冻结的历史例外，同时维持“新增控件默认标准 `{label,value}`”的规则。
- 为 WI8 提供单一、无歧义的实现归一契约（不改运行时行为）。

## Non-Goals

- 不实现任何运行时/渲染器行为变更（不新增 `dict` 支持、不迁移 normalization helper、不改 `useDictOptions`、不改 picker/transfer/tree/table/graph 代码）。
- 不新建 `options-source.md` 或第二套 options 协议。
- 不在本 WI 引入 `OptionsSource.async.load()` 或任何函数型 schema 字段。
- 不重开既有已决裁定（plan 509 数值契约、picker v3 的 `valueField`/`labelField` 迁移、日期/上传族保留、`simpleValue` 拒绝等）。
- 不修改 `packages/flux-core/src/` 类型定义或 `RendererDefinition` 字段。

## Test Strategy

- Tier: Not applicable — docs-only contract reconciliation; no runtime behavior change.

## Task Route

- Type: `verification or audit work`（契约对账与 owner 文档修订，docs-only）
- Owner Docs: `docs/architecture/api-data-source.md`、`docs/architecture/flux-page-dict-loading-and-precompile.md`、`docs/references/naming-conventions.md`
- Skill Selection Basis: 无适用 skill；按 `docs/age-guides/plan-authoring-and-execution.md` 与 `docs/age-guides/doc-organization.md` 执行。

## Infrastructure And Config Prereqs

- 无 infra prereqs；不需要新依赖。
- 文档校验命令（`verify` 键对应）：
  - `anchors`: `node scripts/check-active-doc-code-anchors.mjs`
  - `guide-audit`: `pnpm --dir flux-guide run audit`（依赖已有 `packages/*/dist`；若缺失先运行 `pnpm build`）
  - `docs-garbled`: `node scripts/check-docs-garbled.mjs`
- 本 WI 不改代码，不要求 typecheck/build/test/lint；执行者不得在验证记录中声称代码全绿。

## Phase 1 — api-data-source 选项消费契约

Targets: `docs/architecture/api-data-source.md`
Skill: none

- [x] Decision: 确立选项来源优先级 —— 非空 `dict` 优先于 `options`/`groups`；无 `dict` 时 `select` 非空 `groups` 优先于扁平 `options`；`options` 可由内联数组或匿名 `source` 携带，source 解析结果写回 `options` 且状态进入 `optionsSourceState`，不存在独立的第三轨回退。
- [x] Decision: 确立标准选项形状 `{ label: string; value: string | number | boolean; disabled?: boolean; disabledTip?: string }` 并允许额外元数据字段透传；所有选项消费族经同一投影语义消费，不新增第二套协议。
- [x] Decision: 确立显式记录映射边界 —— 默认要求标准形状；已落地的记录映射字段冻结为历史例外（picker/input-tree/tree-select 的 `valueField`/`labelField`、transfer 的 `valueKey`/`labelKey`、table `optionRow.valueField` 等），未来新控件优先标准形状，确需显式映射时统一用 `valueField`/`labelField` 并先经命名评审；`joinValues`/`extractValue`/`delimiter` 仅保留 picker 既有值编码，不扩散到其他控件。
- [x] Add: 在 `api-data-source.md` 增补 "Choice Options Consumption Contract" 一节，写清上述优先级、标准形状、source 载体与 `optionsSourceState` 的关系、显式映射边界、以及字典投影须保留 `code`/`description` 等元数据的目标契约（注明当前 `useDictOptions` 丢失元数据与 checkbox/radio-group 缺 `dict` 为 WI8 待修实现漂移）。
- [x] Fix: 在该节明确说明：匿名 `source` 是 `options` 的载体（source 解析结果写回 `options`、状态进入 `optionsSourceState`），不存在 `options` 之外的第三轨回退——该表述澄清并替代路线图 WI1 中 “dict > options > source” 的简写。
- [x] Proof: `node scripts/check-active-doc-code-anchors.mjs` 与 `node scripts/check-docs-garbled.mjs` 通过。

Exit Criteria:

- [x] `api-data-source.md` 含可被冷启动会话直接执行的选项消费契约（输入形态、优先级、标准形状、异常/缺口归属）。
- [x] 文档明确不新增 `options-source.md`、不引入 `OptionsSource.async.load()`。
- [x] 无代码变更；无需更新 `docs/logs/`（聚合条目在 Phase 3 写入）。

## Phase 2 — 字典加载文档纠偏

Targets: `docs/architecture/flux-page-dict-loading-and-precompile.md`
Skill: none

- [x] Fix: 修正 `select dict Property` 节关于 `env.loadDict` 缺失时回退 `props.props.options` 的误述 —— live `useDictOptions` 返回空选项并 warn，且 `dict` 存在时继续忽略 `options`；按 code-is-current-behavior 记录为显式已知限制（不再声称 fallback）。
- [x] Decision: 将 `dict` 契约定为扁平选项选择字段（`select`、`button-group-select`、`checkbox-group`、`radio-group`）的统一字典绑定：`dict > options`，loading/error 走 dict 状态；当前实现仅覆盖前两者，checkbox/radio-group 补齐归 WI8。
- [x] Decision: 记录字典投影契约 —— `DictBean.options` 的 `label`/`value`/`code`/`description` 等字段须由统一投影保留；当前 `useDictOptions` 丢弃 `code`/`description` 且固定 `disabled: false` 为实现缺口，归 WI8 修复。
- [x] Add: 在同一 owner 文档补“Dictionary option projection & known gaps”短节，并更新 `Last Reviewed` 日期；保留共享加载/缓存语义（按 `loadDict` 身份 + dict 名去重、失败不缓存）。
- [x] Proof: 重读 `packages/flux-renderers-form/src/renderers/use-dict-options.ts` 与 `input-choice-renderers.tsx` 确认文档逐条与 live 一致；运行 `node scripts/check-active-doc-code-anchors.mjs`、`node scripts/check-docs-garbled.mjs`。

Exit Criteria:

- [x] 文档不再存在 `loadDict` 缺失回退 `options` 的错误声明；实机行为与描述一致。
- [x] `dict` 覆盖范围、优先级、元数据契约与 WI8 缺口归属清晰可追踪。
- [x] 无代码变更；无需更新 `docs/logs/`（聚合条目在 Phase 3 写入）。

## Phase 3 — 命名基线修订、日志与验证

Targets: `docs/references/naming-conventions.md`、`docs/logs/2026/12-21.md`
Skill: none

- [x] Decision: 修订 `naming-conventions.md` §3 “值编码 amis 化”与 §4.3：标准默认形状继续为 `{ label, value }`；`simpleValue` 继续拒绝；已落地的 picker（`valueField`/`labelField`/`joinValues`/`extractValue`/`delimiter`）、transfer（`valueKey`/`labelKey`）、input-tree/tree-select（`labelField`/`valueField`）、table `optionRow.valueField`、graph/tree `labelField` 作为冻结历史例外登记，禁止新控件扩散；未来若需显式记录映射，唯一规范字段对为 `valueField`/`labelField` 且需独立评审；`joinValues`/`extractValue`/`delimiter` 不得作为新控件默认能力。
- [x] Fix: 更新 §5 新增字段审查 checklist 的“选项形状”条目，使其区分“新控件默认标准形状”与“已冻结历史例外”，消除与 picker v3 落地的矛盾。
- [x] Decision: 记录 WI8 实现边界 —— 保持所有既有 author-facing 字段名不变（不做破坏性重命名）；内部统一到单一选项投影 helper；`transfer` 的 `valueKey`/`labelKey` 在 `options` 消费边界保留兼容；`useDictOptions` 改走统一投影；`checkbox-group`/`radio-group` 补 `dict` 声明与消费。
- [x] Add: 在 `docs/logs/2026/12-21.md` 追加一条 WI1 聚合收口记录（决策要点、owner 文档、验证结论；不重复计划细节）。
- [x] Proof: 运行 `node scripts/check-active-doc-code-anchors.mjs`、`pnpm --dir flux-guide run audit`、`node scripts/check-docs-garbled.mjs`，均 exit 0；记录 pass 行。
- [x] Fix: 在 `naming-conventions.md` §4.3 将选项标准形状的值联合明确为 `string | number | boolean`（与 `ChoiceOption`/`sanitizeChoiceOptions` 一致，消除“仅 string | number”漂移）。
- [x] Proof: 运行 `node tools/plan-status.mjs --check docs/plans/control-contracts/2026-12-21-1200-1-wi1-options-contract-reconciliation-plan.md` 通过（结构/回执完整）。

Exit Criteria:

- [x] `naming-conventions.md` 与 live 实现及 `api-data-source.md` 契约无矛盾；冻结例外清单与 WI8 交接边界明确。
- [x] `docs/components/index.md` 与 `flux-guide` 无需修改（无新增/移除注册 type；`pnpm --dir flux-guide run audit` 通过作为证明）。
- [x] `docs/logs/2026/12-21.md` 已更新。

## Delivery Paths

- `docs/plans/control-contracts/2026-12-21-1200-1-wi1-options-contract-reconciliation-plan.md`
- `docs/architecture/api-data-source.md`
- `docs/architecture/flux-page-dict-loading-and-precompile.md`
- `docs/references/naming-conventions.md`
- `docs/logs/2026/12-21.md`
- `docs/roadmaps/control-contracts-roadmap.md`（仅 WI1 复选框 tick；由协调者在 closure audit 通过后写入，tick 不参与 payload digest）

## Draft Review Record

- dispatch review #review-ccwi1-20261221-1-1c763383 to wi1reviewer
- 2026-12-21：iteration 1，共识 accepted #review-ccwi1-20261221-1-1c763383
  - 独立审查接受草案；minor：补 Test Strategy、§4.3 值联合含 boolean、澄清 source 载体口径（已并入本计划）。

## Closure Findings

## Verification

- payload 3f3a892abac93e99cb838e624d84232dc7c248be7f214af58551a1ec36b929fe base=ef2d2e5c8f8ef60c9b0a7bd6a5e9c8620a74b0ca paths=["docs/architecture/api-data-source.md","docs/architecture/flux-page-dict-loading-and-precompile.md","docs/logs/2026/12-21.md","docs/plans/control-contracts/2026-12-21-1200-1-wi1-options-contract-reconciliation-plan.md","docs/references/naming-conventions.md","docs/roadmaps/control-contracts-roadmap.md"]
- pass anchors ccwi1-20261221-anchors exit=0 payload=3f3a892abac93e99cb838e624d84232dc7c248be7f214af58551a1ec36b929fe
- pass guide-audit ccwi1-20261221-guide-audit exit=0 payload=3f3a892abac93e99cb838e624d84232dc7c248be7f214af58551a1ec36b929fe
- pass docs-garbled ccwi1-20261221-docs-garbled exit=0 payload=3f3a892abac93e99cb838e624d84232dc7c248be7f214af58551a1ec36b929fe

## Execution

- Executor: wi1executor

## Closure

- dispatch audit #audit-ccwi1-20261221-1-4321eeaa to wi1auditor
- accepted #audit-ccwi1-20261221-1-4321eeaa: docs-only closure audit passed, plan checkboxes/exit criteria and owner-doc diffs match M1-WI1 decisions, live-code facts verified against use-dict-options/input-choice-renderers/button-group-select/schemas/sanitizers/picker/transfer/tree/table/graph, logs updated, anchors + flux-guide audit + docs-garbled exit=0, payload=3f3a892abac93e99cb838e624d84232dc7c248be7f214af58551a1ec36b929fe ownership=whole-files

## Deferred But Adjudicated

### WI8 实现缺口（useDictOptions 元数据丢失、checkbox/radio-group 缺 dict、normalizer 分裂）

- Classification: `out-of-scope improvement`（由显式依赖 WI8 承接）
- Why Not Blocking Closure: WI1 是 docs-only 契约对账，范围明确只定义目标契约与归属；实现落位由路线图 WI8 计划执行并带回归测试。
- Successor Required: `yes` — `docs/roadmaps/control-contracts-roadmap.md` M2-WI8（依赖 WI1）。
