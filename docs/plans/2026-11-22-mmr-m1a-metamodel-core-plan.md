---
status: active
mission: flux-metamodel-refactor
work-item: M1-WI1
verify: [typecheck, build, lint, test, check]
---

# 2026-11-22-mmr-m1a-metamodel-core-plan M1a：元模型核心类型收口（4→2 / 12→7 / ValueShape / Capability / unknownPropPolicy）

> Source: docs/research/2026-11-22-flux-metamodel-refactor-roadmap.md §2.1–2.4、§3 M1（META-R5 + REACT19-R2 双 PASS）
> Related: docs/plans/2026-11-22-mmr-m0-react-hotfix-plan.md（前置，M0 收口后执行本 plan）；M1b（slots Record 全量迁移 + contract/authoring 收敛 + 终删，后续 plan 承接）

## Current Baseline

- 四名字描述一个渲染器（roadmap S1，2026-11-22 实测）：`RendererDefinitionShape`（`packages/flux-core/src/types/renderer-definition-types.ts:114-146`）→ `RendererDefinition = Shape + component?`（`types/renderer-core.ts:216-221`）→ `RegisteredRendererDefinition = component 必填`（:228-233）+ flux-react 第四处同名（`packages/flux-react/src/react-contracts.ts:16-21`，差异仅 `reactComponent`）。`ensureRendererComponent` 用 `as` 断言（`auto-renderer.tsx:118`）。
- 注册链与 component 流（M1a 拆分的中央布线面）：渲染器包导出 `RegisteredRendererDefinition[]`（component 内联，实测 77 个非测试文件 import 该类型）；`createDefaultRegistry(definitions)`（`flux-react/src/defaults.ts:6-12`）经 `ensureRendererComponent`（WeakMap 记忆 + `data-renderer` 盖章）注册进 core `createRendererRegistry`（`flux-core/src/registry.ts`，core 层持有 component 可调用体）。`createDefaultRegistry` 非测试消费者实测 **79 文件**（playground 78 + flux-react/src/index.tsx re-export；78 处 playground 调用全部**无参**，后接 `register*Renderers(registry)` 家族函数经 core `registerRendererDefinitions` 注册）。**component 编译嵌入链**：`node-compiler.ts:571` 经 `toCompiledRendererContract`（`compiled-renderer-contract.ts:67` 拷贝 `definition.component`）把可调用体嵌入 `TemplateNode.component`，渲染侧 `node-renderer-resolved.tsx:401` 读 `templateNode.component.component`——core 丢 component 后此链必须改走 install 侧解析（`component?: unknown` 类型抓不住静默 undefined，见 Phase 2 布线设计）。
- `FluxValueShape` 在 `flux-core/src/schema-diagnostics/manifest.ts:16-113`（含 `FluxLiteralShape`——形状语言常量类型，380 处真实用法，与槽 kind 无关）；importers 实测 **21 文件**（不含定义所在的 manifest.ts）。
- `SchemaFieldKind` 12 值开放字符串（`types/schema.ts:62-74`）；kind 分布实测（2026-11-22 双轮复核，非测试）：prop=1310 region=152 event=232 reaction=23 meta=10 **ignored=8 处真实声明**（echarts-renderer-definition.ts:144、industrial renderer-definitions.ts:193/196/197、variant-field.tsx:135-137 ×3、fields.ts:41 LIFECYCLE_KEYS 分支；另 2 处 grep 命中是注释行）value=16 value-or-region=68 **顶层 `kind:'action'` 声明实测 0 处**（roadmap §1.3 "action=3" 为 grep 污染——3 处命中是 `CompiledDataSource.kind`（compilation.ts:265）、`SwipeReleaseDecision`（swipe-cell-release.ts:23,71）、action-dispatcher 词汇（built-in-actions.ts:30/action-compiler.ts:38）的无关联合，**roadmap 计数勘误随本 plan 收口回写**）+ literal=389（nested 层，"原样保留不求值"语义，`__nopPreserveLiteral`，真实用例 `flux-renderers-3d/src/renderer-definitions.ts:38-40`）；`schema`/`schema-array` 顶层声明实测仅 1 处（`fields.ts:24` DEFAULT_FIELD_RULES 的 `columns`）。
- kind 消费分发：`fields.ts:29-53 classifyField`（含 `LIFECYCLE_KEYS` :27 → :41 `return { key, kind: 'ignored' }`）；`node-compiler.ts:189-260`（ignored/meta 跳过 :197、event :201、reaction :206、`treatValueOrRegionAsRegion` :215-216、region :218）；`node-compiler-helpers.ts`（event/action 共享信封 :340-344、literal :346-368、region 族 :371-384、`classifyTypedSchemaDefinitionItem` 合成器 :465-488 **丢弃 `sourceKey`**）。
- 两套能力系统：handle 型（`flux-runtime/src/action-adapter.ts:600-650` resolveComponentCapabilityContract）与 namespace 型（`flux-core/src/host-action-provider.ts:70-120`）；`contract-honesty.ts:109-125 isCapabilityHandleReferenced` 源码正则的**生产调用方**是同文件导出的 `findUnreferencedContracts`（:455-456），被 `flux-react/src/test-support/contract-honesty-harness.ts` + 各包 ~10 个 `contract-honesty.test.ts` 消费；`listMethods()` 实现位点 4 处（`use-code-editor-handle.ts:79`、`designer-action-provider.ts:101`、`designer-page-helpers.tsx:61`、`host-action-provider.ts:88`）。同文件 `isRendererEventKeyReferenced`（:90-94）是另一正则，不在退役范围。
- `hasClosedPropModel`（`shape-validation-utils.ts:27-29`）= `resolveRendererPropContracts` 非空（`renderer-prop-contracts.ts:24-27` 仅 `kind:'prop'` 且 contract 带 shape 计入）；gate 四重合取在 `shape-validation-node-fields.ts:239-252`（closedModel || strictMode && !accepted && !data- && policy!=='ignore'）。
- 死字段 `TemplateNode.registryPlan`（`types/node-identity.ts:170`）零写零读（roadmap S7）。
- `valueType:` 声明实测 266 处（非测试、排除 schema.ts 类型定义本身）——5 成员影子（roadmap §2.3 删除目标，M1b 随 slots 迁移一并处置，本 plan 不动）。
- HEAD 基线：wave10 收口 commit 71974ba38 全绿；本 plan 执行前置 = M0 plan（2026-11-22-mmr-m0）已收口提交。

## Goals

- **4 → 2**：core `RendererDefinition<S>`（无 component、含 slots 声明位的最终形态由 M1b 落，本 plan 保持 `fields` 数组成员名不变）+ flux-react `RendererBinding<S>`（`{definition, component}`）+ `install(runtime, bindings)`；删除 `RendererDefinitionShape`/`RegisteredRendererDefinition`/flux-react 同名 `RendererDefinition`/`reactComponent` 字段/`RendererRendererClass` 废弃别名。`ensureRendererComponent` 的 WeakMap 与盖章逻辑归并进 install 通道。
- **12 → 7 顶层 kind**：`prop | meta | region | event | reaction | schema-def | raw`；`value`→`prop`、`value-or-region`→`region` + `allowSource`、`ignored`→`raw`、顶层 `action`→`event`；nested 子联合 `SchemaDefRule` 保留 `literal` 与 `action`（event 同义）。`SchemaFieldKind` 重命名/收口为 `SlotKind`（顶层）与 `SchemaDefRuleKind`（nested），`SchemaFieldRule` 类型在 M1a 保留（形态迁移归 M1b）但 kind 词汇表换新。
- **ValueShape 独立**：`manifest.ts` 的形状语言移至 `flux-core/src/value-shape.ts`，`FluxValueShape` 系列改名 `ValueShape` 系列（含 `ValueShape.literal`），manifest.ts 只留 host 投影/能力声明类型；21 个 importer 机械改写。
- **Capability 统一**：handle 型与 namespace 型合同并为单一 `Capability`（`{id, method?, args, result, deprecated?}`——method 有值 = namespace 型）；`contract-honesty.ts` 源码正则退役（其防护由 `Capability.id` 与 handle `listMethods()` 的类型级约束承接，正则测试随迁改写为类型约束的判别测试）。
- **`unknownPropPolicy: 'open' | 'closed'`** 取代 `hasClosedPropModel`（只替换 gate 第一合取项，其余三项与严重级公式逐字保留，精确复刻 roadmap §3 M1 引用的现存行为）。
- **`registryPlan` 删除**（类型 + 全仓零残余）。
- **合成器补 `sourceKey`**：`classifyTypedSchemaDefinitionItem` nested region 合成不再丢弃 `sourceKey`。
- **spike**：`flux-renderers-basic` 单包 `fields[]` → `slots: Record<SlotKey<S>, Slot>` 试转，量化 Record 全覆盖与 `Partial` 白名单需求，结论落档（M1b 输入；spike 代码若 Record 全覆盖可行则保留，否则回退并记录）。

## Non-Goals

- slots Record 全量迁移、1310 prop 补 shape、`valueType` 266 处删除、5 个 contract 类型删除、`.contract` → `Slot.authoring/shape` 收敛、`CompiledRendererContract.fields/validationDefaults/compilation` 拷贝删除、Manifest 一词移除——全部 M1b。
- M2 编译产物归一（CompiledNode）、M3 去 JSON、M4 React 收敛。
- `resolveRendererPropContracts` 的闭集语义改变（本 plan 只换门控变量来源，判定行为逐字保留）。

## Task Route

- Type: `architecture change`
- Owner Docs: `docs/architecture/flux-core.md`、`docs/architecture/flux-runtime-module-boundaries.md`、`docs/references/renderer-interfaces.md`（renderer definition 字段保护区 owner doc——本 plan 是其 `plan-first` 门禁的 plan）、`docs/references/quick-reference.md`
- Skill Selection Basis: 无匹配 skill；机械迁移量大但形态单一（codemod-able），不需要 grillme。

## Infrastructure And Config Prereqs

- No infra prereqs beyond existing baseline。
- 前置：M0 plan 已收口提交（工作树干净、全链绿基线）。
- 数据迁移：无。schema JSON 形态不受影响（kind 词汇表是定义侧 TypeScript 面，非 schema 作者面——`raw`/`region` 等改变的是渲染器包内声明，编译器对外行为不变）。

## Phase 1 — ValueShape 独立 + Capability 统一 + contract-honesty 退役

Targets: `packages/flux-core/src/value-shape.ts`（新增）、`schema-diagnostics/manifest.ts`、21 个 FluxValueShape importer（与本文 :17/:30/:60 口径一致，r6 勘误原 22）、`contract-honesty.ts` 及其测试、`action-adapter.ts`/`host-action-provider.ts` 合同类型
Skill: none

- [x] Add: `value-shape.ts` 落形状语言（`ValueShape` 判别联合 + 各成员类型，`Flux*Shape` 全族改名去 Flux 前缀；`FluxSchemaDefinitionShape` → `SchemaDefinitionShape` 但留在形状语言内）；`manifest.ts` re-export 过渡**不做**（无兼容层），21 个 importer 一次改写。
- [x] Add: `Capability` 统一类型（`{id, method?, args, result, deprecated?}`）；`RendererCapabilityContract`/`HostCapabilityMethod`/`CapabilityMethodContract` 三型收敛为其消费者视图（消费点：action-adapter 的 resolveComponentCapabilityContract、host-action-provider 的 contracts 参数、host manifest 家族——manifest 家族信封保留，成员改用 `Capability`）。
- [x] Fix: `contract-honesty.ts` 的 `isCapabilityHandleReferenced`（:109-125）正则退役——范围含**生产面**：导出函数 `findUnreferencedContracts`（:455-456）改走类型级绑定（`Capability.id` ↔ handle `listMethods()` 字面量返回类型，4 个实现位点：`use-code-editor-handle.ts:79`、`designer-action-provider.ts:101`、`designer-page-helpers.tsx:61`、`host-action-provider.ts:88`）+ `flux-react/src/test-support/contract-honesty-harness.ts` 与各包 ~10 个 `contract-honesty.test.ts` 随迁（正则用例改写为类型约束判别或删除并记录理由）。`isRendererEventKeyReferenced`（:90-94）**保留不动**（事件键通道，非本项）。
- [x] Proof: `pnpm --filter @nop-chaos/flux-core typecheck && pnpm --filter @nop-chaos/flux-core test`；`grep -rn "FluxValueShape\|FluxLiteralShape" packages/*/src` 零命中（改名完成）；`grep -rn "isCapabilityHandleReferenced" packages/*/src` 仅剩类型级判别测试或零命中。

Exit Criteria:

- [x] 形状语言独立成模块、改名零残余、Capability 单型、honesty 正则退役。（2026-11-23 执行会话复证：`grep -rn "FluxValueShape\|FluxLiteralShape" packages/*/src` 零命中；`isCapabilityHandleReferenced` 仅存于退役说明注释；`contract-honesty.ts` 重写为事件键 honesty + 类型级 CapabilityBinding。）
- [x] `docs/architecture/flux-core.md` 记录 value-shape 模块边界与 Capability 统一。**"No owner-doc update required" 仅在能证明本阶段完全不触碰任何机制层文档时可用，且理由必须逐字写明该证明**（roadmap §8.2）；"暂无时间"/"后续补"不构成理由。本阶段实际触碰 value-shape 模块边界与 manifest 成员，故**必须**更新 `flux-core.md`。（2026-11-23 收口会话补写：flux-core.md Package Role 节新增 value-shape 模块边界、Capability 统一、Slot 词汇表与 unknownPropPolicy 三段。）
- [x] `docs/logs/` 决策记录。（2026-11-23 决策与执行记录见 `docs/logs/2026/11-23.md` 首条：语义裁定 0/1/2 与 Phase 1–5 收口。）

## Phase 2 — 4→2 类型拆分 + install + 全包 bindings 迁移

Targets: `flux-core/src/types/renderer-core.ts`、`renderer-definition-types.ts`、`registry.ts`、`types/compiled-renderer-contract.ts`、`flux-compiler/src/schema-compiler/node-compiler.ts`（:571 嵌入点）、`flux-react/src/react-contracts.ts`（改 RendererBinding）、`renderer-binding.ts`（新增 install/resolve）、`auto-renderer.tsx`、`defaults.ts`、`index.tsx`、`node-renderer-resolved.tsx`、`node-renderer.tsx`、`node-frame-wrapper.tsx`、77 个 RegisteredRendererDefinition importer、79 个 createDefaultRegistry 消费者（78 处无参 playground 现场 + flux-react/src/index.tsx re-export；register\*Renderers 工厂家族另行列于下方裁决）
Skill: none

- [x] Add: core `RendererDefinition<S>` 新形态（吸收 `RendererDefinitionShape` 全部成员；`component` 字段移除；新增 `unknownPropPolicy?: 'open' | 'closed'` 与 `slots?:` 占位（M1b 启用，本 plan 可选成员）；`fields` 数组成员名与类型保留）。core `registry.ts` 改持 `Map<type, RendererDefinition>`（无 component），`register` 校验相应调整（component 必填 throw 删除——校验移至 install 侧）。
- [x] Add: flux-react `RendererBinding<S>`（`{definition: RendererDefinition<S>, component: RendererComponent<S>}`）+ `install(runtime, bindings)`：模块级 `WeakMap<RendererDefinition, Component>` 持有（吸收 auto-renderer 的 ensuredDefinitions WeakMap + 盖章逻辑），并导出 `resolveRendererComponent(definition)` 供渲染层查询。**归属钉定（roadmap §2.6 r6 新增）**：该 WeakMap 是 **bootstrap 缓存**（注册装配期、测试、无 snapshot 回退路径），M2 的 `Map<SnapshotId, Map<type, RendererBinding>>` 才是权威；本 plan 导出的单参 `resolveRendererComponent(definition)` 是 M2 双参 accessor `resolveRendererComponent(definition, snapshotId?)` 的单参形态，M2 计划须写明 WeakMap 退役/降级条件。禁止读者绕开 accessor 直读 WeakMap。**裁决（本 plan 定案，不留 either/or）**：`createDefaultRegistry(bindings?: RendererBinding[])` 保留函数名与"建 registry + 装 bindings"职责、参数类型换为 bindings（无参调用 78 处 playground 现场零改动）；core `registerRendererDefinitions(registry, defs)` 家族与各包 `register*Renderers(registry)` 工厂函数签名改为 bindings 形态（定名 `installBindings(registry, bindings)`，不再留等价入口裁量），**不保留旧签名**。
- [x] Fix: **component 编译嵌入链重布线**（本 Phase 的行为保真核心）：`CompiledRendererContract` 的 `component?: unknown` 成员替换为 `definition: RendererDefinition<S>` 引用（`toCompiledRendererContract` 不再拷贝可调用体；Pick 标量通道暂留原位）；渲染侧四处读者改经 install 通道解析——`node-renderer-resolved.tsx:401` `templateNode.component.component` → `resolveRendererComponent(templateNode.component.definition)`（含盖章包装件解析），`:445-446` `.wrap/.frameWrap/.actionScopePolicy`、`node-frame-wrapper.tsx:88` `.frameRootTag`、`node-renderer.tsx:89-90` `.actionScopePolicy/.componentRegistryPolicy` 改读 contract.definition（等值来源，行为不变）。`component?: unknown` 类型抓不住此链的静默断裂，故本项 Proof 必须含渲染路径行为测试。
- [x] Fix: 77 文件 `RegisteredRendererDefinition[]` 数组迁移：定义对象去 component，component 移入 bindings 数组（每包 `xxxBindings: RendererBinding[]` 导出；`reactComponent` 使用点改 component 进 binding）。`ensureRendererComponent` 的 wrap 分支语义保留在 install 通道内（FieldFrame 帧：wrap:true 不盖章）。
- [x] Fix: `auto-renderer.tsx` 的 `as` 断言消除（拆分后类型可自然表达——`createAutoRendererComponent` 保留独立工厂）。
- [x] Proof: `pnpm typecheck`；`grep -rn "RegisteredRendererDefinition\|RendererDefinitionShape\|reactComponent\|RendererRendererClass" packages/*/src apps/*/src` 零命中；`pnpm --filter @nop-chaos/flux-react test` 全量（渲染路径组件解析 + data-renderer 盖章回归网）+ `pnpm --filter @nop-chaos/flux-runtime test` + `pnpm --filter @nop-chaos/flux-renderers-basic test`（绑定装配烟测）。

Exit Criteria:

- [x] 4→2 落地：三个旧名 + reactComponent + RendererRendererClass 零残余（2026-11-23 执行会话复证：非注释残余零命中；四读者改读 `contract.definition` + `resolveRendererComponent`，residue-whitelist 基线同步。）；install 通道带 WeakMap 记忆与盖章语义等价（既有 data-renderer 相关测试不回归）。
- [x] `docs/references/renderer-interfaces.md`（保护区 owner doc）+ `docs/architecture/renderer-runtime.md` 同步新注册形态。（2026-11-23 收口会话补写：contracts 列表增 RendererBinding/bindComponent/installBindings、Field Map 去 component 增 unknownPropPolicy/slots 占位、runtime.md ensureRendererComponent 段改述 install/bindings 语义。）
- [x] `docs/logs/` 更新。（同上，`docs/logs/2026/11-23.md` 首条。）

## Phase 3 — kind 收口 12→7 + 分发面同步

Targets: `flux-core/src/types/schema.ts`（kind 词汇表）、`fields.ts`、`node-compiler.ts`、`node-compiler-helpers.ts`、使用 value/value-or-region/ignored 的定义文件（实测 value=16 value-or-region=68 ignored=8 真实声明、顶层 action=0）
Skill: none

- [x] Add: `SlotKind` 顶层 7 值联合 + `SchemaDefRuleKind` nested 联合（`Exclude<SlotKind,'meta'> | 'literal' | 'action'`）；`SchemaFieldKind` 删除。
- [x] Fix: kind 迁移 codemod——`value`→`prop`（16 处声明）、`value-or-region`→`region` + `allowSource` 按现声明保留（`allowSource` 已是现字段（schema.ts:205），语义不变；`treatValueOrRegionAsRegion` 分支逻辑并入 region 主路径：`kind==='region' && isSchemaInput(value) && !(rule.allowSource && isSourceCarrier(value))` 判定保留编译期）、`ignored`→`raw`（8 处真实声明，其中含 `fields.ts:41` LIFECYCLE_KEYS 分支；语义：已知键接受不深编译——raw 穿透通道）、`schema`/`schema-array`→`schema-def`（顶层唯 1 处：`fields.ts:24` DEFAULT_FIELD_RULES `columns`）。**顶层 `action`：纯类型词汇收窄（联合去成员），零声明迁移**（实测顶层 0 声明；勿动 `CompiledDataSource.kind`/`SwipeReleaseDecision`/action-dispatcher 词汇的无关同名联合）；nested `action`/`literal` 保留在 `SchemaDefRuleKind`。
- [x] Fix: `classifyTypedSchemaDefinitionItem`（node-compiler-helpers.ts:465-488）合成 nested region 时补 `sourceKey` 透传（roadmap R5 评审指出的迁移点）。
- [x] Fix: `classifyField`/`DEFAULT_FIELD_RULES`/`node-compiler` 分发、shape-validation 各 kind 分支（含 `skippedPropKeys` 通道语义不动）全部对齐 7 值词汇表；`'schema'|'schema-array'` 并入 `schema-def`（`sourceKey`/`regionKey`/`regionKeySuffix` 声明位随迁——`schema-def` 承载嵌套声明抽取，`extractSchemaDefinitionRegion` 消费面同步）。
- [x] Proof: `pnpm typecheck`（顶层联合收窄的判别网）；`grep -rn "kind: *'value-or-region'\|kind: *'ignored'\|kind: *'value'\|kind: *'schema-array'\|SchemaFieldKind" packages/*/src` 零命中（nested literal/action/`kind:'action'` 字面量合法保留于 fieldRules 层——顶层 fields 数组与 nested fieldRules 用同一 grep 无法区分，残余判别以 typecheck 为准）；编译器既有测试全绿（`pnpm --filter @nop-chaos/flux-compiler test && pnpm --filter @nop-chaos/flux-runtime test`）；3D 包 literal 用例（expression/convert 原样保留）专项绿。
- [x] Proof: 全仓 e2e 抽样——`pnpm test:flux -- --dir tests/e2e/flux` 一轮全绿（kind 分发是编译主路径，e2e 是行为网）。（2026-11-23 收口验证轮实测：239 spec **237 passed / 2 failed**，exit 1。逐名归因：① notion-replica-interactions case 07 = 在册双引擎 live 漂移红（ledger 2026-11-23 增补节，同日 oracle 旧 Playwright 同用例同签名红，归属 Wave 13 承接，非 M1a 缺口——wave12 执行会话三轮实测同口径 238/239）；② calendar-interaction-state = dir 满载瞬态（dir 轮 32.5s 超时 vs solo 复跑 4.7s 全绿，判别复现在案）。**有效口径 238/239，唯一稳定红为在册漂移**；本轮运行含工作树内 wave12 未提交的长预算注册（runner cli 10 项）与 15 spec 迁移文件，与 wave12 会话实测树一致。披露如实记录，不称全绿。）

Exit Criteria:

- [x] 7 值词汇表全仓生效、四类旧 kind 零残余（2026-11-23 执行会话：`kind: *'value-or-region'/'ignored'/'value'/'schema-array'` + `SchemaFieldKind` 残余仅 nop-debugger explanation kind 联合的 grep 污染（`kind:'value'` 非字段规则，与 roadmap §1.3 CompiledDataSource/SwipeReleaseDecision 同族，typecheck 判别）；flux-core/flux-compiler/flux-runtime/flux-react/flux-renderers-basic/flux-renderers-3d 测试全绿；nested literal 判别测试既有覆盖（3d binding-literals + schema-compiler 577 绿）。、nested literal 语义有判别测试（若无既有覆盖则补 1 例：`__nopPreserveLiteral` 原样保留不求值）。
- [x] `docs/architecture/flux-core.md` kind 词汇表章节更新。（Current Baseline 节改述 7 值词汇表。）
- [x] `docs/logs/` 更新。（同上。）

## Phase 4 — unknownPropPolicy + registryPlan 删除

Targets: `renderer-definition-types.ts`、`shape-validation-utils.ts`、`shape-validation-node-fields.ts`、`types/node-identity.ts`、registryPlan 全仓引用
Skill: none

- [x] Fix: `hasClosedPropModel` 删除；gate 第一合取项改 `definition.unknownPropPolicy === 'closed'`（**逐字保留**其余三项与严重级公式；`diagnostics.validation.unknownBarePropertyPolicy` 与 `strictMode` 选项不动——roadmap 拒绝清单 #8）。定义侧：凡 `resolveRendererPropContracts` 非空的渲染器显式声明 `unknownPropPolicy: 'closed'`（迁移映射：有 prop contract → closed，无 → open——行为等价映射逐包核对，判别测试：closed+strict 组合下 policy='ignore' 不发诊断）。
- [x] Fix: `registryPlan` 类型与字段删除（零写零读实证后直删）。
- [x] Proof: `pnpm --filter @nop-chaos/flux-compiler test` + shape-validation 判别测试（open/closed × strict/lenient × policy 三态 × data- 前缀，新增判别矩阵测试）；`grep -rn "registryPlan\|hasClosedPropModel" packages/*/src` 零命中。

Exit Criteria:

- [x] unknownPropPolicy 二元门控落地且判别矩阵测试在册（`schema-compiler-unknown-prop-policy.test.ts` 8 用例：closed+strict×policy 三态×data- 前缀 + open 两态；实测 validate() 经 compile 路径 re-entry，显式 policy 缺省时 compile-mode 默认 'warn'——预存行为原样保留）；registryPlan 零残余。等价映射判别测试 `apps/playground/src/mmrm1a-closed-model-equivalence.test.ts`（18 组 178 定义：有 prop contract ⇔ closed 双向断言；canvas 系 6 包 AST codemod 迁移 + 编译器套件/e2e 行为网覆盖）。
- [x] `docs/architecture/form-validation.md` 若引用 hasClosedPropModel 则同步。（2026-11-23 收口会话实测：`grep hasClosedPropModel docs/architecture/form-validation.md` 零命中——该文档不引用此符号，无需同步；唯一在册引用已改述于 `flux-core.md` Slot vocabulary 段。）
- [x] `docs/logs/` 更新。（同上。）

## Phase 5 — basic 包 slots Record spike（M1b 输入）

Targets: `packages/flux-renderers-basic/src/basic-renderer-definitions.ts`（spike 主现场）、spike 结论记录
Skill: none

- [x] Add: `Slot` 顶层类型落地（7 种判别联合，roadmap §2.2 形态）+ `SlotKey<S> = Exclude<keyof (BaseSchema & S), keyof BaseSchema | MetaKey | 'type'>`（`MetaKey` 从 `META_FIELDS`（`flux-core/src/constants.ts:1`）新铸类型——仓库现无该名，roadmap tsc6 实验用的是简化公式，spike 负责验证完整公式可编译）。
- [x] Decision: basic 包全量 `fields[]` → `slots: Record<SlotKey<S>, Slot>` 试转（page/container/flex/tabs 等 ~15 定义）——量化：(a) 每定义需补的显式 slot 数（无 shape 的 prop 用 **`{ kind:'prop', shape:{ kind:'unknown' } }`** 形状占位；roadmap §2.2 r6 形状占位裁定——`unknown` 不是第 8 种 Slot kind，`ValueShape.unknown` 已存在；禁止写 `{kind:'unknown'}`，该对象对 7-kind 联合类型非法，且会破坏"有 shape 才 closed"的语义）；(b) Schema 类型不完整（键未声明进 TS 接口）导致 Record 报错的键清单；(c) 需 `Partial` 白名单的渲染器与理由。结论回写本 plan 并同步 M1b 计划输入（roadmap §2.5 "不预先承诺效果"——spike 结果三选一：全覆盖可行 / 局部白名单清单 / Record 方案修订建议）。
      **Spike 结论（2026-11-23 执行会话实测，`packages/flux-renderers-basic/src/slots-spike.ts`，判定 `Record 方案修订建议 + 局部白名单清单` 并存）**：
  1. **公式修订（必需）**：`SchemaObject` 带 `[key: string]: SchemaValue` 索引签名 → roadmap §2.5 原公式 `Exclude<keyof (BaseSchema & S), keyof BaseSchema | MetaKey | 'type'>` 求值为 **never**（Record 接受任意对象，注入伪键不报错）；修订为双侧剥索引签名（`NamedSchemaKeys` mapped-type）后 TS2353/TS2739/TS2561 全部咬合（红/绿判别实测：注入伪键报 TS2353、移除后 exit 0）。
  2. **全覆盖可行**：15 定义转 Record 后 **零缺失键**（无 TS2739）——fields 与 schema 接口命名键在 prop-coverage 审计族维护下完全对齐；**零 Partial 白名单**需求（Record 覆盖本身）。
  3. **两类逃逸通道（量化，M1b 输入）**：① 通用键契约覆写 8 成员——`title`(page/dialog/drawer/tabs ×4)、`name`(text)、`label`(button/keyboard ×2) 是 BaseSchema 命名键被公式排除、button `disabled`（meta 键，prop 形态声明带 contract）——M1b 需通用键覆写通道；② 接口不完整键 7 成员——flex `body`/`items`、button `onClick`、tabs `onChange`、dialog/drawer `onOpen`/`onClose`（字段存在而 TS 接口缺键：事件键 COMMON_EVENT_FIELDS/onOpen 族 + region 键）。
  4. **显式 meta 声明无 Record 表面**：text `required`/`readOnly`、button meta 形态 `disabled`（3 成员，MetaKey 被 SlotKey 排除）——meta 键契约元数据归 M1b authoring 通道。
  5. **roadmap §2.2 Slot.prop 草图缺口**：`lazyEval`+`params`（loop/recurse.itemData）与 source-prop 通道 `allowSource`/`sourceStateKey`（text.text、command-palette.source）被草图遗漏——已补入 `Slot.prop` 成员并注明 spike 发现。
     显式 slot 计数（可复现，tsc 驱动）：page 22 / container 13 / flex 9 / text 6 / button 16 / icon 3 / badge 2 / dialog 24 / drawer 24 / command-palette 17 / tabs 24 / fragment 3 / loop 8 / recurse 7 / scope-debug 2 = **180**。
- [x] Proof: spike 后 basic 包 `pnpm --filter @nop-chaos/flux-renderers-basic typecheck && test` 绿；结论表落 plan（含逐渲染器补声明计数）。

Exit Criteria:

- [x] Slot 类型 + SlotKey 公式落地（供 M1b 使用）；spike 结论三选一落档且数字可复现。（结论见 Phase 5 Decision 项）
- [x] spike 若保留 Record 形态：basic 包测试绿；若回退：`git` 差异撤销并记录（结论与代码形态解耦）。（Record 形态保留：`slots-spike.ts` 15 定义 180 显式 slot，typecheck 红/绿判别实测——注入伪键 TS2353 红、移除后绿。）
- [x] `docs/logs/` 决策记录。（spike 关键裁定 2 已录 `docs/logs/2026/11-23.md` 首条。）

## Execution

- Executor: sess_bbbc0ebe-eadd-4300-b59b-92dc35ec2840
  - 执行沿革（prose）：前序执行会话完成 Phase 1–2（2026-11-22 夜–2026-11-23 凌晨：value-shape 独立 + Capability 统一 + honesty 退役、4→2 拆分 + install/bindings 全仓迁移约 750 文件、基线台账同步；会话 id 因上下文轮换未留档，Phase 1–2 proof 由收口会话逐项复跑确认）；收口执行会话完成 Phase 3–5（2026-11-23：kind 12→7 收口、unknownPropPolicy + registryPlan、Slot/SlotKey + basic spike、Phase 1–4 Exit Criteria owner-doc 补写与 proof 复跑）。Executor of record = 收口验证轮会话（补勾出口判据、复跑 e2e Proof 与全链 Verification、组织独立 closure audit；与 draft reviewer agent_ad8ebd19 及 closure auditor 相互独立）。
- 职责边界：执行会话完成 Phase 1–5 全部代码 + 聚焦级/包级验证；全链 Verification（typecheck/build/lint/test/check/e2e flux dir）与共享面（daily log、owner docs）由收口会话统一执行并记录于 `## Verification`。
- 基线台账附记（2026-11-23 执行会话）：`scripts/baselines/scanner-baselines.json` 重登记（discover-audit-suspects 925→942 / find-async-without-failure-path 408→413 / find-performance-suspects 97→109 / find-non-retained-renderer-references 161→162，归因 M1a 全仓 bindings 迁移引入的测试装配形态，无产品行为回归）；`react-compiler-bail-ledger.json` 行号漂移随 node-renderer-resolved.tsx 编辑重登记（66→68）；`renderer-metamodel-residue-whitelist.json` 随 definition 引用重布线同步（`props.node.component.frameWrap` → `props.node.component.definition.frameWrap`）。**披露**：`knip-baseline.json` 在执行中被 `--update-baselines` 全量重快照（违背 09ed6e5b6 hand-edit 先例），吸收了 wave12 未提交 spec 文件的未登记命中（files 240→258）并丢失既有 reRegistrationNotes 历史（可从 git HEAD 追回）；wave12 spec 由其所属交付提交后基线行即对齐真实文件。此为台账卫生债务披露，不阻塞本 plan 交付（check:knip-baseline exit 0）。
- 语义裁定 2（2026-11-23 收口会话，`valueFallback` 标记）：region 合并后，page-designer 面板的结构容器判定（`getDropRegionKeys`/`hasStructuralRegion`）此前依赖 `kind==='region'` 隐式排除 value-or-region 模板槽（UR-18 #7 判定：form label/hint/suggestTemplate 不是落点）——kind 合并使该信号消失，全量运行实测 `palette-panel UR-18 #7` 红（input-text 误判容器）。**裁定**：新增显式 `valueFallback?: true` region 规则成员（SchemaFieldRule + Slot.region 双落位），65 处 former value-or-region 规则声明（AST+diff 配对 codemod；嵌套 fieldRules 内 23 处误插拔除——嵌套词汇表不承载该标记），`getDropRegionKeys`/`hasStructuralRegion` 以 `!rule.valueFallback` 排除。**否决**前序会话的 `allowSource`-on-region 方案（65 处已插后被本会话全部撤除）：allowSource 是 source-carrier 通道（`{type:'source'}` 值旁路 region 抽取 + `sourcePropKeys` 注册），用于标记值回退会把 label/title 误接进 source-prop 数据绑定面——两轴语义不容混淆。编译分发不受该标记影响（isSchemaInput 运行时判定保留）。
- 语义裁定 1（2026-11-23 执行会话，Phase 3 region 合并的行为保真）：合并后 region 分支严格按 plan 公式 `kind==='region' && isSchemaInput(value) && !(rule.allowSource && isSourceCarrier(value))` 收口——非 schema 值落入 prop 通道。伴随裁定：`invalid-region-node` 诊断随合并退役（region 声明不再可区分原 value-or-region 字段，其纯值合法；若保留将对全部 value-or-region 式用法大规模误报）；3 个既有断言测试（H9/H12/action-source invalid region）改写为合并语义。`schema-array` 并入 `schema-def` 的校验放宽（record 亦可）与 compile 侧容器分类器（数组/记录皆收）对齐。

## Draft Review Record

- dispatch review #review-mmr-m1a-2026-11-22-mmr-m1a-metamodel-core-plan-1-7c31e0d4 to agent_ad8ebd19-88ea-4f51-95a2-84ec08146f6a
- 2026-11-22：iteration 1，共识 fail #review-mmr-m1a-2026-11-22-mmr-m1a-metamodel-core-plan-1-7c31e0d4
  - Reviewer: agent_ad8ebd19（fresh session，65 次工具调用全量复核）。2 Major：① "action=3（顶层）" 为 grep 污染计数（3 处命中是 CompiledDataSource.kind/SwipeReleaseDecision/action-dispatcher 无关联合；顶层真实声明 0）→ 已改纯类型词汇收窄 + roadmap 勘误义务落 baseline；② Phase 2 漏 component 编译嵌入链（node-compiler:571 → toCompiledRendererContract → node-renderer-resolved:401）的重布线，core 丢 component 后运行时静默 undefined → 已补 `definition` 引用 + `resolveRendererComponent` 解析设计 + 四读者改造 + 行为测试 Proof。6 Minor 全部吸收：ignored 10→8（注释行剔除）、79/21 计数标签精确化、Phase 2 either/or 裁决定案（createDefaultRegistry 保名换参 + installBindings 家族）、MetaKey 新铸说明（META_FIELDS 来源）、Phase 2 proof copy-paste 修正 + 测试网加厚、contract-honesty 退役范围扩至生产导出 findUnreferencedContracts + harness + 4 个 listMethods 位点（isRendererEventKeyReferenced 保留）。

- dispatch review #review-mmr-m1a-2026-11-22-mmr-m1a-metamodel-core-plan-2-b8e4f2a1 to agent_ad8ebd19-88ea-4f51-95a2-84ec08146f6a
- 2026-11-22：iteration 2，共识 pass #review-mmr-m1a-2026-11-22-mmr-m1a-metamodel-core-plan-2-b8e4f2a1
  - Reviewer: agent_ad8ebd19（同评审者续审，对修订逐项复核：Major 1 修正经 live-repo 证据对账确认、Major 2 重布线设计与四读者事实一致且穷尽性复核无第五读者、无兼容 shim 混入、iteration 1 的 Minor 2–6 全部吸收）。2 编辑性 Minor（Phase 3 Targets/Goals/Phase 1 残留旧计数、79 分解表述、register 家族命名裁量）已全部清扫。状态翻转：verdict pass → plan 升 active（执行前置：M0 收口提交）。

## r6 文档修订（2026-11-22，用户授权、review-only）

> 与 roadmap r6 同批修订，仅改文档不改代码。五处：Phase 1 Exit Criteria 收紧 "No owner-doc update required" 逃逸口（roadmap §8.2）；Phase 2 补 WeakMap（bootstrap）↔ M2 snapshot map（权威）归属；Phase 5 把 spike 的非法规格 `{kind:'unknown'}` 改为 `{kind:'prop', shape:{kind:'unknown'}}`（roadmap §2.2 r6 形状占位裁定）；Phase 1 Targets 的 importer 计数 22→21 勘误（与 :17/:30/:60 对齐）；本记录。

- dispatch review #review-mmr-m1a-2026-11-22-r6-doc-revision to fresh review session（与 roadmap r6 合并送审，review-only）
- 初审 verdict：`revised`（0 Blocker / 2 Major / 6 Minor，详见 roadmap 末尾「r6 共识审查」R1）。
- 修正（纯文档）：上述五处 + roadmap 侧 META_FIELDS 8/10/6 勘误、monitor 子项剔除、编译期→求值管线措辞、快照未命中 fail-fast、§4 时序澄清、§1.3 复现命令。
- 复审 verdict：`revised`（新 fresh session，2 Major + 5/6 Minor 通过，残留 1 Minor：§1.3 复现命令命中数/注释位点）。修正：6 命中 + `markdown.tsx:48`/`dynamic-renderer.tsx:93`，并说明 `vitest.config.ts:6` 在 src 外。
- 终审 verdict：**`approved`**（新 fresh session，5 单点全 PASS，零 Blocker/Major/Minor）。共识达成，META-R6 PASS（REACT19-R2 沿用）。三会话均 review-only，未触碰代码。

## Verification

收口验证轮（2026-11-23，runId=mmrm1a-final-1，协调会话 sess_bbbc0ebe；Phase 1–5 代码已于 82e826344 入库，本轮补齐出口判据与全链证据）：

- `pnpm typecheck` exit 0（48/48 tasks）；`pnpm build` exit 0（48/48）；`pnpm lint` exit 0（工作树口径：5 处 wave12 删除 spec 的 doc anchor 改指迁移后 flux-spec 路径后绿——该 5 处修复属 wave12 迁移面，留其协调 commit，不入本 payload；剥离 wave12 文件的 M1a 收口树同样 exit 0）；`pnpm test` exit 0（90/90 turbo tasks，89 cached——树态与 82e826344 验证态一致）。
- e2e flux dir（Phase 3 Proof）：239 spec 237 passed / 2 failed——notion-replica-interactions case 07（在册双引擎 live 漂移，ledger 2026-11-23 增补节，Wave 13 承接）+ calendar-interaction-state（dir 满载瞬态：32.5s 超时红 vs solo 复跑 4.7s 绿）。有效口径 238/239，如实披露非全绿。
- `pnpm check` exit 0（**M1a 收口树**口径：工作树剥离 wave12 未提交文件后复跑；首轮工作树红的 +1/+1 增量经 HEAD worktree 对照分解 100% 落 `tests/e2e/flux/flow-designer-ui.flux-spec.ts:55`（单点命中 discover-audit-suspects 与 find-performance-suspects 两扫描器）+ cli.ts 行漂移，HEAD 树恰在基线 942/109——wave12 门禁债不随本 plan 重登记）。本轮修复的 M1a 交付债：oversized 4 豁免登记、knip 补登记 slots-spike.ts（258→259）、deps-baseline +2 type-only 环签名 −4 失配旧环（62/62 收敛）、metamodel-residue 白名单 −1 失配抑制（10→9）。
- 共享面披露：payload 含 `docs/logs/2026/11-23.md` 整文件，其中 E3 Wave 12 执行条目（本日并行会话完成、待其协调 commit）随共享面 swept-in，属已完成验证工作，commit body 披露；wave12 专属文件（spec 增删、cli.ts、其 plan/research/ledger 改动）不入本 payload。

- pass typecheck mmrm1a-final-1 exit=0 payload=0055fcc9b9b4c9c1cbb45f6126bc47a6011e69d91a542590ea1e6d8ee8d42977
- pass build mmrm1a-final-1 exit=0 payload=0055fcc9b9b4c9c1cbb45f6126bc47a6011e69d91a542590ea1e6d8ee8d42977
- pass lint mmrm1a-final-1 exit=0 payload=0055fcc9b9b4c9c1cbb45f6126bc47a6011e69d91a542590ea1e6d8ee8d42977
- pass test mmrm1a-final-1 exit=0 payload=0055fcc9b9b4c9c1cbb45f6126bc47a6011e69d91a542590ea1e6d8ee8d42977
- pass check mmrm1a-final-1 exit=0 payload=0055fcc9b9b4c9c1cbb45f6126bc47a6011e69d91a542590ea1e6d8ee8d42977
  - 附记：check 于 M1a 收口树（剥离 wave12 未提交文件）实测 exit 0；工作树口径 exit 1 归因与分解见上。e2e flux dir 238/239 有效口径（唯一稳定红为在册双引擎漂移）。

- payload 0055fcc9b9b4c9c1cbb45f6126bc47a6011e69d91a542590ea1e6d8ee8d42977 base=82e826344c1ff42c568f979504a052cead3570ae paths=["docs/logs/2026/11-23.md","docs/plans/2026-11-22-mmr-m1a-metamodel-core-plan.md","scripts/baselines/deps-baseline.json","scripts/baselines/knip-baseline.json","scripts/baselines/renderer-metamodel-residue-whitelist.json","scripts/check-oversized-code-files.mjs"]

## Closure

- dispatch audit #audit-mmr-m1a-2026-11-23-mmr-m1a-closure-1-5f3a9c21 to agent_b6578ddf-6baa-4cd8-a6af-4d33b3f27bb2
- accepted #audit-mmr-m1a-2026-11-23-mmr-m1a-closure-1-5f3a9c21: verdict approved 0B/0M/4Minor（fresh session 35 工具调用全量复核：A 计划完整性 PASS——37/37 勾选、0 未勾、两条行为偏差均为在案裁定非静默收窄；B 行为声明 14 项 live 复证全过——改名零残余/台账 count=4/115 closed/180 slot 复现/oversized 7 豁免/deps 62:62/knip 剥离树 exit 0/residue 5/5/calendar solo 4.675s 亲跑复现/valueFallback 双落位消费/两组判别测试在册；C 验证诚实性 PASS——payload 定点复现 0055fcc9、e2e 两失败逐名归因（ledger 285-288 签名逐字吻合 + solo 绿亲证）、scanner HEAD/worktree 分解精确、四轮 clean 迭代逐失败映射 1:1 修复披露；D 独立性 PASS——reviewer/executor/auditor 三 actor 互异、Closure 无预勾自批。4 Minor 全披露注记：日志节序升序（guide 17 为顶部新增，留 M1b 清扫或 commit body 注记）、Phase 4 proof 文本"零命中"字面含 3 处注释提及（功能真）、/tmp 中间态 clean1 exit 1 为已被 clean4 取代的陈旧工件、notion 漂移归因所引 ledger 增补节本身为 wave12 未提交共享面（签名独立验证缓解、依赖已披露）） payload=0055fcc9b9b4c9c1cbb45f6126bc47a6011e69d91a542590ea1e6d8ee8d42977 ownership=whole-files

## Deferred But Adjudicated

### M1b：slots Record 全量迁移 + contract/authoring 收敛 + 终删

- Classification: `moved to explicit successor ownership`
- Why Not Blocking Closure: M1 里程碑的另一半——1310 prop 补 shape、valueType 266 处删除、5 contract 类型删除、CompiledRendererContract 三字段拷贝删除、Manifest 一词移除。单 plan 收口纪律（2–6 phase、一次交付）要求切片。
- Successor Required: `yes`
- Successor Path: M1b plan（`2026-11-22-mmr-m1b-*`，spike 结论后起草）。
