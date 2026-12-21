# 命名规范基线（Naming Conventions）

> Status: active
> Owner: components-improvement mission / X3
> Source: `docs/components/existing-components-improvement-roadmap.md`（X3）、`docs/components/existing-components-improvement-analysis.md` §0.2 / §5
> Related: `docs/architecture/field-binding-and-renderer-contract.md`（Rule 10 / Frozen Contract Matrix）、`docs/architecture/styling-system.md`（CSS 类名，与本基线职责区分）、`docs/backlog/renderer-metamodel-roadmap.md` RM-10~RM-12 + `docs/analysis/2026-10-15-renderer-vocabulary-consistency-analysis.md`（词汇报告，三债单一标准裁决的 Owner 事实源）
> Canonical vocabulary: `docs/references/widget-vocabulary.md`（M2-WI9 起，schema 属性词汇唯一规范源）

## Purpose

确立 Flux **schema 属性命名基线**（对齐 shadcn/ui + 命名标准化原则）的审查入口，作为后续所有组件改进项（E1/E2/X1/X2 等）**新增字段的审查硬准绳**。

本基线 adjudicates 待决问题 Q1（`existing-components-improvement-analysis.md` §9.1）= **yes**：先产出本文档作为 X3 依据。统一命名基线是 X5（Flux 决策表）与 E1/E2 实现的硬前置——缺它则后续字段命名无审查准绳。

**权威迁移（2026-12-21，WI9）**：本页 §1–§4 原有的规范词表已收敛为指向 `docs/references/widget-vocabulary.md` 的兼容 stub（保留 § 编号/标题以兼容既有交叉引用）。字段词汇、受控词值、标准形状、冻结例外与 amis 拒绝清单以规范页为准；本页保留历史、Purpose/Scope/Status、§5 审查 checklist 与 §6 component handle 指针。

## Scope Boundary（权威性与职责区分）

- **本文档只管 schema 属性命名**（author-facing 字段叫什么、映射到哪个 shadcn prop、哪些 amis 命名拒绝）；规范内容见 `widget-vocabulary.md`。
- **不管 CSS 类名 / marker class / data-slot** —— 那是 `docs/architecture/styling-system.md` 与 `docs/architecture/renderer-markers-and-selectors.md` 的职责。
- **不管字段进入哪条归一化通道（props/meta/regions/events）** —— 那是 `docs/architecture/field-binding-and-renderer-contract.md` 的 Frozen Contract Matrix 职责。本文档与其 Rule 10（"Align With `@nop-chaos/ui` When Semantics Match Exactly"）互补：Rule 10 是架构级原则，本文档是改进项新增字段的具体审查清单。
- **不管新组件命名**（归主 `roadmap.md`），**不管移动端响应式命名**（归 `mobile-roadmap.md`）。

## Status Note

本文档由 X3 工作项成文（2026-06-21），从原 `Status: planned（X3 工作项，尚未成文）` 占位转为 `active`。`existing-components-improvement-analysis.md` §10 中"命名规范基线尚未成文…待 X3 落地后校准"的悬置状态已由本文档落地消除。WI9（2026-12-21）将规范词表对齐至 `docs/references/widget-vocabulary.md`。

---

## 1. 命名原则

规范原则、基础标识/region/结构容器 family 词表见 `docs/references/widget-vocabulary.md` §1；amis 拒绝原则见该页 §8；请求下沉与禁止组件级 auto-fetch 见该页 §12。本页不再复述完整词表。

历史来源仍为 `existing-components-improvement-analysis.md` §0.2 的 Flux 设计原则；新增字段审查直接使用 §5 checklist 并按规范页逐项核对。

---

## 2. shadcn/ui 命名映射表

字段到 `@nop-chaos/ui` prop 的映射词汇（`variant`/`size`/`intent`/`level`/`disabled`/`readOnly`/`required`/`name`/`label`/`title`/`placeholder` 等）、UI primitive 对齐与"不发明平行词汇表"规则统一见 `docs/references/widget-vocabulary.md` §4 与 §9。映射必须能在 live `packages/ui/src/index.ts` 导出或现有 design.md 找到出处，不得臆造；本页不再维护平行映射表。

---

## 3. amis 不采纳清单

amis 不采纳的字段黑名单、分类理由（前端导出、echarts、组件级请求、散落条件属性、button amis 化、值编码、样式、mobileUI、JS 函数串、路由/持久化、杂项）与冻结历史例外见 `docs/references/widget-vocabulary.md` §8（机器规则 `amis-blacklist`）及 §6（options 例外）。迁移自 `existing-components-improvement-analysis.md` §5 的原始理由保留在规范页分类表中；`syncLocation` 的既有 crud 顶层例外、`parsePrimitiveQuery` 仅 queryForm schema-only 遗留亦以规范页为准。

---

## 4. 按字段类型的命名规则

以下小节保留原编号供文档交叉引用，规范内容均以 `docs/references/widget-vocabulary.md` 对应章节为准：

### 4.1 布尔字段

肯定式布尔命名、作者面与运行面类型差异见 `widget-vocabulary.md` §5（机器规则 `positive-boolean`）。

### 4.2 枚举字段

`variant` / `intent` / `level` / `size` 受控词表、Button 13 值兼容集、`danger` vs `destructive` 分层与 Decision Rules 见 `widget-vocabulary.md` §4；领域语义枚举保留领域命名，不引入 amis 风格判别树枚举。

### 4.3 选项集（options）

标准 `{ label, value, disabled?, disabledTip? }` 形状、额外元数据透传、冻结历史例外、分组约定与 WI1/WI8 契约见 `widget-vocabulary.md` §6 与 `docs/architecture/api-data-source.md` "Choice Options Consumption Contract"；机器规则 `options-standard` 的校验/跳过/基线口径见规范页 §6/§13。

**WI8 实现边界（选项映射重构，已落地）**：保持所有既有 author-facing 字段名不变（不做破坏性重命名）；内部已统一到 `@nop-chaos/flux-core` 的单一选项投影 helper（`readOptionField`/`projectOption`/`projectOptions`/`projectChoiceOptions`/`projectChoiceGroups`）；`transfer` 的既有映射字段在 `options` 消费边界保留兼容；`useDictOptions` 已走统一投影并保留 `code`/`description` 等元数据；`checkbox-group`/`radio-group` 已补 `dict` 声明与消费。契约见 `docs/architecture/api-data-source.md` 与 `docs/architecture/flux-page-dict-loading-and-precompile.md`。

### 4.4 事件（events）

事件字段 `onXxx` 词法、通用事件词表（WI7：仅 `onChange`/`onBlur`；`onChange` 为唯一值提交入口）、显式 renderer 事件、声明类型单形态与可阻止事件见 `widget-vocabulary.md` §2。本页不再另述事件集合。

### 4.5 region / fragment

语义化 region 名称、fragment 渲染与"不引入 amis `name` 占位 region"见 `widget-vocabulary.md` §1。

### 4.6 表达式字段

普通字段承载表达式、不发明 `xxxExpr`/`xxxFormula` 平行命名见 `widget-vocabulary.md` §11（`field-binding-and-renderer-contract.md` Rule 1）。

### 4.7 禁止组件级 auto-fetch 字段

组件级自动加载字段禁令、外部 `data-source` 正确路径与用户交互按需加载（如 `childrenSource`）唯一例外见 `widget-vocabulary.md` §12；相关分析：`docs/bugs/15b-component-level-initfetch-analysis-and-fix.md`。

### 4.8 值归属（ownership）字段

`<axis>Ownership` + `<axis>StatePath` 唯一模式、允许 axis 词表、`OwnershipMode` 共享类型、实现单源与禁止项见 `widget-vocabulary.md` §3（机器规则 `ownership-pattern`）。

### 4.9 数组容器行键（itemKey）

作者面唯一字段名 `itemKey`、内部行身份保留 `rowKey` 词的双层分工、`itemKey` 作用域符号与 `__rowKey` 数据形状契约见 `widget-vocabulary.md` §3。

---

## 5. 新增字段审查 Checklist

后续 X5/E1/E2 新增字段时，逐项过审（规范判据见 `docs/references/widget-vocabulary.md`）：

- [ ] **shadcn 对齐**：当语义与 `@nop-chaos/ui` prop 完全等价时，是否用了同一组词汇（而非另造 amis 风格名）？（规范页 §4/§8/§9）
- [ ] **受控词表**：枚举值是否落在对应组件受控词表（`variant`/`intent`/`level`/`size`）？如新增枚举值，是否按规范页 §4 裁定并更新规范页？
- [ ] **布尔肯定式**：布尔字段是否肯定式命名（`clearable` 非 `notUnclearable`）？是否避免了 amis 模糊枚举（`borderMode`）与 `not*` 前缀？（规范页 §5）
- [ ] **选项形状**：新增控件是否用标准形状 `{ label, value }`（值类型 `string | number | boolean`，可选 `disabled`/`disabledTip`，额外元数据透传）？是否避免了 amis 值编码字段扩散？注意区分"新控件默认标准形状"与规范页 §6「冻结历史例外」（picker/transfer/input-tree/tree-select/table optionRow/graph/tree），后者不得作为新增控件先例。
- [ ] **不采纳记录**：拒绝的 amis 能力是否按规范页 §8 分类理由记入对应组件 design.md 的 Flux 决策表"不采纳"行（附 Flux 理由），而非只在分析报告？
- [ ] **通道归属**：字段是否进了正确通道（`props`/`meta`/`regions`/`events`，见 `field-binding-and-renderer-contract.md` Frozen Matrix）？是否避免了散落条件属性（用 `when` 统一）？（规范页 §1/§2）
- [ ] **无平行词汇表**：是否避免了 `xxxExpr`/`xxxFormula`/`xxxHandler` 平行命名？是否避免了组件级 `api`/`initFetch`/`interval` 短路径（请求下沉 data-source）？（规范页 §2/§11/§12）
- [ ] **出处可查**：新增映射是否能在 `packages/ui/src/index.ts` 导出或现有 design.md 找到出处（不臆造组件或 prop）？
- [ ] **词汇三单源**：事件字段是否 `ActionSchema | ActionSchema[]` 单形态且通用事件仅 `onChange`/`onBlur`（规范页 §2）？ownership 字段是否 `<axis>Ownership` + `OwnershipMode` + `<axis>StatePath` 模式（规范页 §3）？行/项容器键字段是否 `itemKey`（作者面无 `rowKey`；内部行身份结构保留 `rowKey` 词，规范页 §3）？
- [ ] **机器门禁**：改动是否通过 `node scripts/check-widget-vocabulary.mjs` 且未新增未登记命中？新增合法冻结遗留必须走独立评审与基线登记，不得放宽规则。

---

## 与 X5（Flux 决策表）的关系

本基线是 **X5 的硬前置**：各组件 design.md 的 Flux 决策表（列：能力 / 采纳 / 不采纳 / 理由，主语为 Flux 而非 amis）在裁定每个字段命名时，必须引用 `docs/references/widget-vocabulary.md` 对应章节（命名原则 §1、受控词表与 Decision Rules §4、不采纳分类 §8、options §6）。X5 的决策表范本是 `input-number/design.md:13-31`（当前主语仍为 AMIS，X5 翻转为 Flux 主语），本基线应与之相容。

如 X5 实施中发现某 shadcn 映射需修订，回写规范页 §4/§9 并记 `Last Updated`（见 plan Non-Blocking Follow-ups）。

---

## 6. Component Handle 命名（X1）

X1（`docs/plans/2026-06-21-2146-1-x1-doaction-command-family-unification-plan.md`）补齐 component handle 命名基线。详见 `docs/references/component-handle-vocabulary.md`；词法概述见 `widget-vocabulary.md` §2。

- handle 名一律**小写连字符**核心词：`clear`/`reset`/`focus`/`open`/`close`/`toggle`/`refresh`/`submit`/`validate`。
- 既有 camelCase 动作型方法（`setValue`/`getValue`/`getValues`/`setValues`/`getSelection`/`setSelection`/`getEditorView`/`resize`/`cancel`/`start`）保留，不强制 rename。
- 新增 handle 优先用 vocabulary 核心词；动作型特化语义允许保留特化名。
- data-source `refreshSource`（action API）与 `component:refresh`（capability）**共存**（裁定 (a)，见 vocabulary §data-source-refresh）。
- code-editor `clear`/`reset`/`focus` **保持现状**（裁定：已是标准 vocabulary）。
