# 命名规范基线（Naming Conventions）

> Status: active
> Owner: components-improvement mission / X3
> Source: `docs/components/existing-components-improvement-roadmap.md`（X3）、`docs/components/existing-components-improvement-analysis.md` §0.2 / §5
> Related: `docs/architecture/field-binding-and-renderer-contract.md`（Rule 10 / Frozen Contract Matrix）、`docs/architecture/styling-system.md`（CSS 类名，与本基线职责区分）、`docs/backlog/renderer-metamodel-roadmap.md` RM-10~RM-12 + `docs/analysis/2026-10-15-renderer-vocabulary-consistency-analysis.md`（词汇报告，三债单一标准裁决的 Owner 事实源）

## Purpose

确立 Flux **schema 属性命名基线**（对齐 shadcn/ui + 命名标准化原则），作为后续所有组件改进项（E1/E2/X1/X2 等）**新增字段的审查硬准绳**。

本基线 adjudicates 待决问题 Q1（`existing-components-improvement-analysis.md` §9.1）= **yes**：先产出本文档作为 X3 依据。统一命名基线是 X5（Flux 决策表）与 E1/E2 实现的硬前置——缺它则后续字段命名无审查准绳。

## Scope Boundary（权威性与职责区分）

- **本文档只管 schema 属性命名**（author-facing 字段叫什么、映射到哪个 shadcn prop、哪些 amis 命名拒绝）。
- **不管 CSS 类名 / marker class / data-slot** —— 那是 `docs/architecture/styling-system.md` 与 `docs/architecture/renderer-markers-and-selectors.md` 的职责。
- **不管字段进入哪条归一化通道（props/meta/regions/events）** —— 那是 `docs/architecture/field-binding-and-renderer-contract.md` 的 Frozen Contract Matrix 职责。本文档与其 Rule 10（"Align With `@nop-chaos/ui` When Semantics Match Exactly"）互补：Rule 10 是架构级原则，本文档是改进项新增字段的具体审查清单。
- **不管新组件命名**（归主 `roadmap.md`），**不管移动端响应式命名**（归 `mobile-roadmap.md`）。

## Status Note

本文档由 X3 工作项成文（2026-06-21），从原 `Status: planned（X3 工作项，尚未成文）` 占位转为 `active`。`existing-components-improvement-analysis.md` §10 中"命名规范基线尚未成文…待 X3 落地后校准"的悬置状态已由本文档落地消除。

---

## 1. 命名原则

提炼自 `existing-components-improvement-analysis.md` §0.2 的六条 Flux 设计原则，作为命名裁决的准绳：

| 原则                                      | 命名含义                                                                                                                                                                                                    |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **不以 amis 为标尺**                      | amis 仅参考之一；amis 标准化差的部分（散落条件属性、`actionType` 判别树、`dataProvider` JS 函数串、`themeCss`、`mobileUI` 双实现）不引入命名。                                                              |
| **核心已简化**                            | 不引入 amis 的 `visibleOn`/`hiddenOn`/`disabledOn` 等散落条件属性命名；统一 `when`（见 `META_FIELDS` 冻结集，`field-binding-and-renderer-contract.md`）。                                                   |
| **命名标准化 + shadcn/ui 对齐**           | 新增能力**必须用 shadcn 命名**（`variant` 非 `level`、option 形状 `{label,value}`、`size` 语义、`clearable`/`searchable` 明确布尔）。amis 命名（`level`/`joinValues`/`borderMode`/`actionType` 等）不采纳。 |
| **请求必须下沉**                          | 不在组件层开 `api`/`initFetch`/`interval` 命名短路径；请求走 `data-source` + action graph。                                                                                                                 |
| **前端不做导出**                          | table/crud 的 export-csv/export-excel/exportColumns 命名不采纳（后台职责）。                                                                                                                                |
| **chart 用 recharts，扩展图表用 echarts** | 普通图表用 `chart`（recharts）；扩展/复杂自定义图表新增 `echarts` 渲染器（双渲染器并存，见 `docs/backlog/echarts-integration-roadmap.md`）；`chart` 渲染器上不做 echarts config 透传。                      |

---

## 2. shadcn/ui 命名映射表

每行映射必须能在 live `packages/ui/src/index.ts` 导出或现有 design.md 中找到出处，不得臆造。

| Flux schema 字段                         | shadcn/ui 对应                               | 受控词表 / 形状                                                                                                              | 出处                                                                  |
| ---------------------------------------- | -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `variant`（按钮视觉变体）                | `Button` `variant`                           | `default` / `outline` / `secondary` / `ghost` / `destructive` / `link`                                                       | `packages/ui/src/components/ui/button.tsx:10-21`                      |
| `size`（按钮/控件尺寸）                  | `Button` `size`；`SelectTrigger` `size`      | Button: `default` / `xs` / `sm` / `lg` / `icon` / `icon-xs` / `icon-sm` / `icon-lg`；Select trigger: `xs` / `sm` / `default` | `button.tsx:22-34`、`select.tsx:37`                                   |
| `options`（选项集）                      | shadcn Combobox/Select item 形状             | `{ label, value }[]`（标准形状）                                                                                             | analysis §2.6、roadmap E1a                                            |
| `clearable`                              | `ComboboxInput` `showClear` 的 schema 级命名 | 明确 `boolean`（肯定式）                                                                                                     | `combobox.tsx:48`、analysis §2.6                                      |
| `searchable`                             | Combobox 搜索过滤的 schema 级命名            | 明确 `boolean`（肯定式）                                                                                                     | analysis §2.6、roadmap E1a                                            |
| `disabled`                               | runtime 节点控制态                           | `boolean`；进入 `meta.disabled`（非 props）                                                                                  | `field-binding-and-renderer-contract.md` Frozen Matrix、`META_FIELDS` |
| `readOnly`                               | 业务编辑语义                                 | `boolean`；进入 `props.readOnly`                                                                                             | `field-binding-and-renderer-contract.md` Frozen Matrix                |
| `required`                               | 字段级校验语义                               | `boolean`；进入 `props.required`                                                                                             | `field-binding-and-renderer-contract.md` Frozen Matrix                |
| `name`                                   | editable field 双向绑定入口                  | string；唯一绑定入口，不平行开 `valueSource`                                                                                 | `field-binding-and-renderer-contract.md` Rule 2                       |
| `label` / `title`                        | 外框 label / title-like 内容                 | `props.label` 或 `regions.label`（由 renderer metadata 决定）                                                                | `field-binding-and-renderer-contract.md` Frozen Matrix                |
| `onClick` / `onChange` / `onSubmit`      | declarative action 事件                      | 保留 `on*` 命名；进入 `events.*`                                                                                             | `field-binding-and-renderer-contract.md` Frozen Matrix                |
| `body` / `header` / `footer` / `actions` | 子 schema 片段                               | 保留语义命名；进入 `regions.*`                                                                                               | `field-binding-and-renderer-contract.md` Frozen Matrix                |
| `when`                                   | 条件渲染统一入口                             | raw expression；进入 `meta`（`META_FIELDS`）                                                                                 | `field-binding-and-renderer-contract.md` `META_FIELDS`                |
| `prefix` / `suffix`                      | Input 前后缀                                 | string                                                                                                                       | `input-number/design.md:21`、roadmap E2a                              |
| `placeholder`                            | 通用字段行为                                 | string                                                                                                                       | `input-number/design.md:23`                                           |

**不发明平行词汇表**：当 schema 字段与 `@nop-chaos/ui` prop 语义完全一致时，用同一组词汇（如 `button.variant`/`button.size` 直接映射 Button，不另造 `level`/`btnSize`）。语义化内容字段（`text.text`、`tree.data`、`select.options`）保留领域命名，不强行 shadcn 化（见 `field-binding-and-renderer-contract.md` Rule 10）。

---

## 3. amis 不采纳清单

迁移自 `existing-components-improvement-analysis.md` §5。每条附 Flux 拒绝理由：

| 类别                                 | 不采纳项                                                                                                                                                                                    | Flux 理由                                                                                                                                                                                                                                                                                                                                                                                       |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **前端导出**                         | table/crud 的 `export-csv`/`export-excel`/`exportColumns`                                                                                                                                   | 后台职责，前端不做导出。                                                                                                                                                                                                                                                                                                                                                                        |
| **echarts 相关**                     | chart（recharts）上的 echarts config 透传、echarts 扩展（wordcloud/stat/bmap）                                                                                                              | echarts 能力以独立 `echarts` 渲染器提供（双渲染器并存，见 `docs/backlog/echarts-integration-roadmap.md`），不污染 chart schema；geo 地图/`registerTheme`/`registerMap` 归 echarts 渲染器 schema 能力。                                                                                                                                                                                          |
| **组件级请求**                       | form/page/chart/crud/dynamic-renderer 的组件级 `api`/`initFetch`/`initFetchOn`/`sendOn`/`asyncApi`/`interval`/`silentPolling`/`stopAutoRefreshWhen`                                         | 请求必须下沉 data-source + action，不在组件开短路径。（data-source 作为统一请求层的 `sendOn`/`initFetch` gate 增强归 X4，非组件级。）                                                                                                                                                                                                                                                           |
| **散落条件属性**                     | amis `visibleOn`/`hiddenOn`/`disabledOn`                                                                                                                                                    | Flux 核心已简化，统一 `when`（`META_FIELDS`）。                                                                                                                                                                                                                                                                                                                                                 |
| **button amis 化**                   | amis `level`（用 `variant`）、`actionType` 判别树、`hotKey`、`countDown`/`countDownTpl`、`isMenuItem`、`requireSelected`、`feedback`/`messages`/`payload`、email/download/saveAs/url 子类型 | 用 Flux action graph + shadcn `variant`；不引入 amis 复杂判别树。                                                                                                                                                                                                                                                                                                                               |
| **值编码 amis 化（新增控件不采纳）** | 选择族 `valueField`/`labelField`/`joinValues`/`extractValue`/`delimiter`/`simpleValue`                                                                                                      | 新控件默认用 shadcn `{label,value}` 标准形状，`simpleValue` 继续拒绝。已落地的 picker（`valueField`/`labelField`/`joinValues`/`extractValue`/`delimiter`）、transfer（`valueKey`/`labelKey`）、input-tree/tree-select（`labelField`/`valueField`）、table `optionRow.valueField`、graph/tree `labelField` 作为冻结历史例外登记于 §4.3；禁止向新控件扩散，确需扩展按 Flux 命名规范单独立项评审。 |
| **样式 amis 化**                     | `themeCss`/`wrapperCustomStyle`/`CustomStyle`/`borderMode`                                                                                                                                  | Flux 样式系统（marker class + Tailwind，见 `styling-system.md`）。                                                                                                                                                                                                                                                                                                                              |
| **mobileUI 双实现**                  | amis `mobileUI` 标志位 + `SelectMobile`/`Tabs` 移动分支等独立代码路径                                                                                                                       | 同组件同属性 + 响应式（见 `mobile-responsive-baseline.md`）。                                                                                                                                                                                                                                                                                                                                   |
| **JS 函数串**                        | amis `dataProvider`、`str2AsyncFunction` onClick                                                                                                                                            | 反模式，安全/可维护性差。                                                                                                                                                                                                                                                                                                                                                                       |
| **路由/持久化**                      | `promptPageLeave`/`persistData`/`redirect`/`reload`/`target`                                                                                                                                | 宿主路由/状态管理职责，不在组件。`syncLocation` 为已采纳的 crud 顶层例外（需宿主 `env.location`，见 `docs/components/crud/design.md` §6.4）；`parsePrimitiveQuery` 仅为 `queryForm` 子配置的 schema-only 遗留声明，无运行时消费，不作为新字段命名先例。                                                                                                                                         |
| **杂项重 SDK**                       | `input-signature`/`location-picker`/`input-city`（重 SDK 耦合）、`iframe`（安全）、`tasks`/`sparkline`/`remark`/`tooltip-wrapper`/`words`/`multiline-text`（低价值）                        | 已在 `amis-baseline-matrix.md` 标 notRetained。                                                                                                                                                                                                                                                                                                                                                 |

---

## 4. 按字段类型的命名规则

### 4.1 布尔字段

- **肯定式命名**：`clearable` / `searchable` / `disabled` / `readOnly` / `block`（按钮占满宽）/ `multiple`（多选）/ `inline`（表单）/ `submitOnChange`。
- **避免否定前缀**：用 `disabled` 不用 `notEnabled`；用 `readOnly` 不用 `notEditable`。
- **authoring vs runtime 类型**：authoring schema 允许 `true` / `false` / `${expr}`；编译后 renderer-facing `props` 只能是 `boolean | undefined`（非 boolean 结果解析为 `undefined`，不做 truthiness coercion）。见 `field-binding-and-renderer-contract.md` Rule 1 "Boolean-Like Fields"。

### 4.2 枚举字段

- **受控词表**：`variant`（按钮：`default`/`outline`/`secondary`/`ghost`/`destructive`/`link`）、`size`（Button: `default`/`xs`/`sm`/`lg`/`icon`/...；Select trigger: `xs`/`sm`/`default`）。
- **语义枚举保留领域命名**：如 `treeMode: 'checkbox' | 'radio' | 'normal'`（input-tree）、`selectMode` 已删除（condition-builder 收敛 list-only，见 E0d）。
- **不引入 amis 风格判别树枚举**（如 `actionType: ajax|dialog|drawer|toast|copy|...`），改用 action graph。

### 4.3 选项集（options）

- **标准形状**：`options: ChoiceOption[]`，其中 `label: string`、`value: string | number | boolean`、可选 `disabled?: boolean` / `disabledTip?: string`，并允许额外元数据字段透传（与 `docs/architecture/api-data-source.md` "Choice Options Consumption Contract" 的 `ChoiceOption` 及 `sanitizeChoiceOptions` 一致）。`disabled` 仅在值为 `true` 时归一为 `true`。
- **默认规则**：新控件一律消费标准形状，不新增映射字段；`simpleValue` 继续拒绝。
- **冻结历史例外（既有 author-facing 字段名保持不变，不再扩张）**：picker 的 `valueField`/`labelField` 与既有值编码 `joinValues`/`extractValue`/`delimiter`（picker v3 契约）；transfer 的 `valueKey`/`labelKey`（经 `option-normalize.ts` 归一）；input-tree/tree-select 的 `labelField`/`valueField`；table 的 `optionRow.valueField`；graph/tree 的 `labelField`。
- **未来显式映射**：新控件确需显式记录映射时，唯一规范字段对为 `valueField`/`labelField`，且必须先经独立命名评审并登记本基线；`joinValues`/`extractValue`/`delimiter` 仅保留 picker 既有值编码，不得作为新控件默认能力扩散到其他控件。
- **分组**：用嵌套 `options` 或 `groups: { label, options }[]`，不用 amis `children` 混合扁平编码。
- **WI8 实现边界（选项映射重构，已落地）**：保持所有既有 author-facing 字段名不变（不做破坏性重命名）；内部已统一到 `@nop-chaos/flux-core` 的单一选项投影 helper（`readOptionField`/`projectOption`/`projectOptions`/`projectChoiceOptions`/`projectChoiceGroups`）；`transfer` 的 `valueKey`/`labelKey` 在 `options` 消费边界保留兼容；`useDictOptions` 已走统一投影并保留 `code`/`description` 等元数据；`checkbox-group`/`radio-group` 已补 `dict` 声明与消费。契约见 `docs/architecture/api-data-source.md` 与 `docs/architecture/flux-page-dict-loading-and-precompile.md`。

### 4.4 事件（events）

- **schema 侧**：declarative action 字段保留 `on*` 命名（`onClick`/`onChange`/`onSubmit`/`onFocus`/`onBlur`/...），进入 `events.*` 通道。
- **renderer 句柄侧**：renderer 从 `props.events.onXxx` 读取（见 `integrating-third-party-components.md` "Native DOM-style events"）。
- **不发明 `xxxEvent`/`onXxxHandler` 平行命名**：`onClick` 即可，不再造 `clickEvent`。
- **声明类型单一形态（RM-10）**：schema 侧事件字段类型一律 `ActionSchema | ActionSchema[]`（单值可赋给联合；不写裸 `ActionSchema` 单值、更不得误写 `BaseSchema`）。事实源：编译器 `rawEventPlans`（`flux-compiler/src/schema-compiler/node-compiler.ts:129`；初稿 :127 系行号快照漂移，RM-10/plan 612 R1 勘正）。action 形状类型唯一（`ActionSchema`，无 `ActionSchemaLike` 对偶）。见词汇报告 §债一。
- **可阻止事件**：按 Flux 事件系统设计 preventDefault 语义（X2 已落地）。action 节点声明 `preventDefault?: boolean | string` / `stopPropagation?: boolean | string`，与 DOM API 同名（不发明新词），与既有 `when` 字段同形（boolean | 表达式 string）。runtime 在 dispatch 前 sync 求值并调用 native `event.preventDefault()`/`stopPropagation()`。不采纳 amis `rendererEvent` 兼容层（见 `docs/components/existing-components-improvement-analysis.md` §2.8 + `docs/architecture/renderer-runtime.md` "Schema-Driven Prevention"）。

### 4.5 region / fragment

- **region 命名**：保留语义化命名（`body`/`header`/`footer`/`actions`/`toolbar`/`aside`/`label`/`title`），进入 `regions.*` 通道，由 renderer metadata 分类。
- **fragment 渲染**：renderer 通过 `props.regions.xxx.render()` 渲染子片段（见 `quick-reference.md`、`renderer-runtime.md`）。
- **不引入 amis `name` 占位 region** 模式：region 名直接反映语义。

### 4.6 表达式字段

- **普通字段即可承载表达式**，不发明 `xxxExpr`/`xxxFormula` 平行命名（`field-binding-and-renderer-contract.md` Rule 1）。例：`{ "type": "text", "text": "${user.name}" }`，不写 `textExpr`。

### 4.7 禁止组件级 auto-fetch 字段

- **组件 schema 不得开设"挂载时自动加载数据"的专用字段**。这类字段（如 condition-builder 已移除的 `source`）本质是 amis 组件级 `initFetch` 的变形——即使路由经过 `executeSource`（data-source 层），组件 schema 上的 auto-fetch 入口本身就是与「请求必须下沉」原则冲突。
- **正确路径**：数据由外部 `data-source` 组件加载到 scope，组件通过标准表达式（`${expr}`）或 `allowSource` prop 读取。组件只消费数据，不主动发起挂载时查询。
- **唯一例外**：用户交互驱动的按需加载（如 tree `childrenSource` 在点击展开时触发）是合法的——数据加载由用户行为触发，非组件挂载自动发起。
- 相关分析：`docs/bugs/15b-component-level-initfetch-analysis-and-fix.md`

### 4.8 值归属（ownership）字段

- **唯一模式**：`<axis>Ownership?: 'local' | 'controlled' | 'scope'` + 配套 `<axis>StatePath?: string`（scope 归属的绑定路径）。axis = 被拥有的能力名词，不写组件名前缀。
- **受控词表**：`value` / `items` / `pagination` / `selection` / `sort` / `filter` / `order` / `columnWidths` / `collapsed` / `view` / `date`（既有 axis）/ `board`（RM-11 改名 `kanbanOwnership` 后生效的新 axis）。词表只增不改名。
- **共享类型**：三态联合不内联书写，引用单一导出类型 `OwnershipMode`（落点与导出面以 RM-11 plan 为准）。
- **实现单源**：ownership 读写走共享 hook 原语（RM-11 收敛后唯一），各包不得再留本地副本。`scope` 无 `statePath` 降级 `local` + dev warn 语义随原语携带。
- 禁止违例（词汇报告 §债二）：`kanbanOwnership`（组件名前缀，应为 `boardOwnership`）、`Ownership?: string`（松型未收窄）。
- 例外：`effectiveOwnership` 为 hook 内局部变量，不属 schema 词汇，不受本节约束。

### 4.9 数组容器行键（itemKey）

- **作者面唯一字段名**：`itemKey?: string`——**所有**行/项容器的 schema 属性一律 `itemKey`（数组容器族 array-field / combo / input-table；data 族 table / crud），**作者面不引入 `rowKey` schema 字段**（词汇报告 §债三 + RM-13 裁定：data 族 `rowKey` 并入单标准）。
- 读取侧局部变量惯例同步为 `itemKeyField`（三渲染器已如此）。
- **作者面作用域符号**：树表 `childrenSource` 懒加载 action 的 scope 以 `itemKey` 暴露该行身份（`use-table-lazy-children.ts`），作者在 action 表达式里写 `${itemKey}`。
- **分工（成文规则）**：**作者面 = `itemKey`**（schema 属性、definition 注册、文档示例、action scope 符号）；**渲染器内部行身份结构 = 保留 `rowKey` 词**（`TableRowEntry.rowKey`、`normalizeRowKey`、`selectedRowKeys`、内部 `row:`-prefixed 缓存/scope key 格式等）——理由是表格内部说的领域词就是「行」，改成 `item` 词域会波及 `selectedRowKeys` 等语义名列名、制造新错配。该分工非漂移，而是本节确立的**双层词汇约定**。
- **数据形状契约**：数据行运行时兼容键 `__rowKey`（数组元素属性）属**数据形状**而非 schema 词汇，不受本节约束（作者数据里怎么写就怎么读；清理需单独立项）。

---

## 5. 新增字段审查 Checklist

后续 X5/E1/E2 新增字段时，逐项过审（5–10 条）：

- [ ] **shadcn 对齐**：当语义与 `@nop-chaos/ui` prop 完全等价时，是否用了同一组词汇（而非另造 amis 风格名）？
- [ ] **受控词表**：枚举值是否落在已有 shadcn 词表（`variant`/`size`）？如新增枚举值，是否记入本基线 §2？
- [ ] **布尔肯定式**：布尔字段是否肯定式命名（`clearable` 非 `notUnclearable`）？是否避免了 amis 模糊枚举（`borderMode`）？
- [ ] **选项形状**：新增控件是否用「标准形状」`{ label, value }`（值类型 `string | number | boolean`，可选 `disabled`/`disabledTip`，额外元数据透传）？是否避免了 amis 值编码字段（`joinValues`/`extractValue`/`delimiter`/`simpleValue`）扩散？注意区分「新控件默认标准形状」与 §4.3「已冻结历史例外」（picker/transfer/input-tree/tree-select/table optionRow/graph/tree），后者不得作为新增控件先例。
- [ ] **不采纳记录**：拒绝的 amis 能力是否记入本基线 §3 + 对应组件 design.md 的 Flux 决策表"不采纳"行（附 Flux 理由），而非只在分析报告？
- [ ] **通道归属**：字段是否进了正确通道（`props`/`meta`/`regions`/`events`，见 `field-binding-and-renderer-contract.md` Frozen Matrix）？是否避免了散落条件属性（用 `when` 统一）？
- [ ] **无平行词汇表**：是否避免了 `xxxExpr`/`xxxFormula`/`xxxHandler` 平行命名？是否避免了组件级 `api`/`initFetch`/`interval` 短路径（请求下沉 data-source）？
- [ ] **出处可查**：新增映射是否能在 `packages/ui/src/index.ts` 导出或现有 design.md 找到出处（不臆造组件或 prop）？
- [ ] **词汇三单源**：事件字段是否 `ActionSchema | ActionSchema[]` 单形态（§4.4）？ownership 字段是否 `<axis>Ownership` + `OwnershipMode` 模式（§4.8）？行/项容器键字段是否 `itemKey`（§4.9，作者面无 `rowKey`；内部行身份结构按 §4.9 分工保留 `rowKey` 词）？

---

## 与 X5（Flux 决策表）的关系

本基线是 **X5 的硬前置**：各组件 design.md 的 Flux 决策表（列：能力 / 采纳 / 不采纳 / 理由，主语为 Flux 而非 amis）在裁定每个字段命名时，必须引用本基线 §2 映射表与 §3 不采纳清单。X5 的决策表范本是 `input-number/design.md:13-31`（当前主语仍为 AMIS，X5 翻转为 Flux 主语），本基线应与之相容。

如 X5 实施中发现某 shadcn 映射需修订，回写本基线 §2 并记 `Last Updated`（见 plan Non-Blocking Follow-ups）。

---

## 6. Component Handle 命名（X1）

X1（`docs/plans/2026-06-21-2146-1-x1-doaction-command-family-unification-plan.md`）补齐 component handle 命名基线。详见 `docs/references/component-handle-vocabulary.md`。

- handle 名一律**小写连字符**核心词：`clear`/`reset`/`focus`/`open`/`close`/`toggle`/`refresh`/`submit`/`validate`。
- 既有 camelCase 动作型方法（`setValue`/`getValue`/`getValues`/`setValues`/`getSelection`/`setSelection`/`getEditorView`/`resize`/`cancel`/`start`）保留，不强制 rename。
- 新增 handle 优先用 vocabulary 核心词；动作型特化语义允许保留特化名。
- data-source `refreshSource`（action API）与 `component:refresh`（capability）**共存**（裁定 (a)，见 vocabulary §data-source-refresh）。
- code-editor `clear`/`reset`/`focus` **保持现状**（裁定：已是标准 vocabulary）。
