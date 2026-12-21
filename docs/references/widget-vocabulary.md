# Widget Vocabulary（schema 属性词汇唯一规范源）

> Status: active（2026-12-21，M2-WI9）
> Authority: 本页是 Flux **schema 属性词汇（author-facing 字段名、形状与受控词值）**的唯一规范源。组件文档、架构说明与 review checklist 必须引用本页，不再维护平行规范词表。
> Related: `docs/references/naming-conventions.md`（历史与审查 checklist stub）、`docs/architecture/variant-vocabulary.md`（variant 动机与 compiler enforcement）、`docs/components/index.md`（renderer 索引）、`docs/references/flux-json-conventions.md`（JSON 书写约定）、`docs/architecture/api-data-source.md`（选项消费契约）、`docs/architecture/field-binding-and-renderer-contract.md`（通道/Frozen Contract Matrix）
> Machine gate: `scripts/check-widget-vocabulary.mjs`（`pnpm check:widget-vocabulary`），基线 `scripts/baselines/schema-vocabulary-baseline.json`。

## 0. 权威边界与机器门禁

- 本页拥有 schema 属性命名、受控词表、标准形状与例外清单。具体 API 的完整类型、默认值、运行时语义仍以对应 owner doc 与源码为准；发生词汇冲突时以本页为准。
- 机器规则（`scripts/check-widget-vocabulary.mjs`）扫描 `packages/*/src/**/*.{ts,tsx}` 中名称以 `Schema` 或 `SchemaInput` 结尾的 interface / type alias 根，递归解析 workspace 内可达类型（引用、继承、内联对象、union、intersection、array、`Readonly`/`Promise`/`undefined` 包装与跨包 import），不扫描不可达 helper 或第三方类型。原有命中按 registered-red 协议登记在 `scripts/baselines/schema-vocabulary-baseline.json`，不得新增。
- 规则 id：`amis-blacklist`（§8）、`positive-boolean`（§5）、`ownership-pattern`（§3）、`options-standard`（§6）、`helper-text-vocabulary` 与 `format-vocabulary`（§7）。其余章节为“仅文档评审”，作为 review 与新增字段 checklist 的规范性约束。
- 基线协议：identity = `rule + file + interface + property`（`type` 仅诊断）；未登记新命中失败，已登记命中不再增长，过期条目仅提示可收缩。冻结字段名清理需独立迁移计划，不通过修改检查规则或扩大基线规避。

## 1. 基础标识、region 与结构/容器 family（仅文档评审）

**基础标识**（JSON key 一律 camelCase，遵守 `flux-json-conventions.md`）：

| 概念       | 标准名称       | 说明                       |
| ---------- | -------------- | -------------------------- |
| 组件类型   | `type`         | renderer 类型名            |
| 实例 ID    | `id`           | 组件定向调用与调试锚点     |
| 逻辑名     | `name`         | 逻辑命名或表单参与名       |
| 测试锚点   | `testid`       | 输出为 `data-testid`       |
| 样式类     | `className`    | 自定义类名                 |
| 类别名映射 | `classAliases` | 短名到 Tailwind class 展开 |

**常用内容与 region 名称**：优先自然业务名，不机械发明 `xxxRegion`/`renderXxx` 字段。`body`（主内容）、`title`（标题）、`header`（头部）、`footer`（尾部）、`toolbar`（工具区）、`empty`（空态）、`actions`（动作区）、`item`（单项内容）、`items`（列表项集合）。region 保留语义化命名（`body`/`header`/`footer`/`actions`/`toolbar`/`aside`/`label`/`title`），由 renderer metadata 分类进入 `regions.*`；renderer 通过 `props.regions.xxx.render()` 渲染片段。不要引入 amis `name` 占位 region 模式。

**结构 renderer 基线**（`flux-renderers-basic` 已注册）：`fragment`（无 UI 分组，可带 `data`/`isolate` scope 覆盖，渲染 `body`）、`loop`（按 `items` 重复 `body` 模板）、`recurse`（`loop.body` 内词法递归）。树族边界固定：`tree`（数据展示 renderer）、`input-tree`（表单内嵌树字段）、`tree-select`（弹出树字段），三者不得混同。

**容器 family 基线**（owner-doc 写作约束，不得互相吸收）：

| Type                | Family role              | 首要职责                                    | 不得当作               |
| ------------------- | ------------------------ | ------------------------------------------- | ---------------------- |
| `page`              | shell owner              | 页面根壳与页面运行时边界                    | 普通内容区             |
| `form`              | semantic lifecycle owner | values/validation/submit/reset 生命周期     | 通用布局包裹           |
| `dialog` / `drawer` | surface owner            | surface open-state、宿主栈、dismiss/focus   | 页内内容块             |
| `tabs`              | interaction owner        | 互斥面板与激活状态                          | 静态内容壳             |
| `fieldset`          | semantic group           | 表单字段分组与 `<fieldset>/<legend>` 语义   | 通用 section/card 包裹 |
| `container`         | semantic content shell   | 普通内容分组，可选 `header`/`body`/`footer` | page/form/surface/tabs |
| `flex`              | pure layout container    | axis/justify/wrap/gap                       | 带 region 的内容壳     |
| `fragment`          | no-UI structural node    | `when`/`data`/`isolate` 分组                | 可见容器               |
| `loop` / `recurse`  | structural repetition    | 模板重复与词法递归                          | 带 UI 的列表 renderer  |

组件目录与注册基线见 `docs/components/index.md`「常用 Renderer 清单」与 `docs/components/amis-baseline-matrix.md`。

## 2. 事件、动作与方法词法（仅文档评审）

**事件字段**：schema 侧声明式动作事件统一 `onXxx` 命名，进入 `events.*` 通道，值为 `ActionSchema | ActionSchema[]`（单形态，不写裸 `ActionSchema` 或 `BaseSchema`）。通用表单值事件词表仅两项：`onChange`、`onBlur`（WI7 裁定，`COMMON_EVENT_FIELDS` 与 `dispatchFieldEvent` 一致）。`onChange` 是表单值唯一提交入口；`onInput` 不是通用值事件（若某 renderer 显式声明，仅作原始输入中间态，不承担最终值）；`onFocus`/`onKeyDown`/`onKeyUp` 等仅在 renderer 显式声明（`renderer.slots`）时合法，不进入通用词表。不发明 `xxxEvent`/`onXxxHandler`/`clickEvent` 平行命名。

**可阻止事件**：使用 DOM 同名 `preventDefault?: boolean | string` / `stopPropagation?: boolean | string`（与 `when` 同形，boolean 或表达式 string），运行时在 dispatch 前求值并调用 native API；不引入 amis `rendererEvent` 兼容层。

**动作选择器**：

| 场景          | 标准形式             | 示例                                     |
| ------------- | -------------------- | ---------------------------------------- |
| 内置动作      | camelCase            | `setValue`、`openDialog`                 |
| 组件实例能力  | `component:<method>` | `component:submit`、`component:setValue` |
| 宿主/导入能力 | `namespace:method`   | `designer:addNode`                       |

组件实例 method 推荐动词短语：`getValue`/`setValue`/`getItems`/`addItem`/`removeItem`/`moveItem`/`open`/`close`/`refresh`/`focus`。组件 handle 名一律小写连字符核心词：`clear`/`reset`/`focus`/`open`/`close`/`toggle`/`refresh`/`submit`/`validate`；既有 camelCase 动作型方法（`setValue`/`getValue`/`getValues`/`setValues`/`getSelection`/`setSelection`/`getEditorView`/`resize`/`cancel`/`start`）保留，不强制 rename；新增优先核心词。data-source `refreshSource`（action API）与 `component:refresh`（capability）共存；code-editor `clear`/`reset`/`focus` 保持现状。完整 handle 词表见 `docs/references/component-handle-vocabulary.md`。

## 3. 值归属（ownership）与 itemKey（机器规则 `ownership-pattern`）

**唯一模式**：`<axis>Ownership?: 'local' | 'controlled' | 'scope'`（共享类型引用 `OwnershipMode`，不内联三态联合）+ 配套 `<axis>StatePath?: string`（scope 归属绑定路径）。`OwnershipMode` 单源导出自 `@nop-chaos/flux-core`。机器检查：`*Ownership` 类型必须引用 `OwnershipMode`（允许 `| undefined`）且 axis 必须在允许词表；`*StatePath` 必须为 `string`（允许 `| undefined`）。

**允许 axis 词表**（只增不改名；新增 axis 必须同时更新本页与检查脚本）：`value`、`items`、`pagination`、`selection`、`sort`、`filter`、`order`、`columnWidths`、`collapsed`、`view`、`date`、`board`。禁止组件名前缀（如 `kanbanOwnership` 应改 `boardOwnership`）；禁止松型（如 `Ownership?: string`）。

**实现单源**：ownership 读取走共享原语，各包不得保留本地解析副本；`scope` 无 `statePath` 时降级 `local` 并 dev warn（语义随原语）。`effectiveOwnership` 作为 hook 内局部变量不属 schema 词汇。

**相邻字段**：`statusPath` 用于发布 owner-level readonly 状态摘要（`userListStatus`/`searchFormStatus`），与 `<axis>StatePath` 职责不同、不可互替；`tabs`/`table` 等 interaction owner 常同时需要两者。缺省值用 `defaultXxx`（`defaultValue`/`defaultOpen`），不要混用 `defaultKey`/`value` 或让 `selected`/`current`/`active` 指向同一语义；不要用 `id`/`name` 隐式充当状态读取路径。ownership 值为 `local` / `controlled` / `scope`，当前值字段用语义化名（`value`、`selectedKeys`）。组件 owner 分类：producer owner（`data-source`/options loader）、semantic lifecycle owner（`form`/wizard step）、interaction owner（`table`/`tabs`）、surface owner（`dialog`/`drawer`）、shell owner（`page`）。

**数组/项容器行键**：作者面唯一字段名 `itemKey?: string`（数组容器族 array-field/combo/input-table 与 data 族 table/crud 均同），作者面不引入 `rowKey` schema 字段。渲染器内部行身份结构保留 `rowKey` 词（`TableRowEntry.rowKey`、`normalizeRowKey`、`selectedRowKeys` 等），读取侧局部变量惯例 `itemKeyField`；这是成文的双层词汇分工。树表 `childrenSource` 懒加载 action 的 scope 以 `itemKey` 暴露行身份（作者写 `${itemKey}`）。数据行运行时兼容键 `__rowKey` 属数据形状契约，不是 schema 字段。

## 4. variant / intent / level 受控词表与 Decision Rules（仅文档评审）

**分层**：

- `variant` = **组件局部视觉形态**（component-owned，禁止全局 `variant` enum；一个组件合法的值不自动适用于别的组件）。
- `intent` = **动作语义**：`neutral` / `primary` / `danger` / `warning` / `success` / `info`（新工具栏/动作契约优先用 `intent`，不用 `variant` 承载 `primary`/`accent`/`danger` 等领域语义）。
- `level` = **被动状态/严重级**：`info` / `success` / `warning` / `danger`（badge/alert/status pill 等被动展示；不对动作使用）。
- `size` = 尺寸/密度（component-owned，e.g. Button `default`/`xs`/`sm`/`lg`/`icon`/`icon-xs`/`icon-sm`/`icon-lg`；SelectTrigger `xs`/`sm`/`default`）。
- 布局模式用结构化领域名（`mode`/`layout`/`placement`）；业务数据判别用领域名（`kind`/`case`/`branchKey`/`discriminator`），不把样式 `variant` 当业务判别（如 `kind: 'expr'`，不写 `variant: 'expr'`；`detectKindAction` 不写 `detectVariantAction`）。`variant-field` 渲染器名为历史术语，不构成新字段命名先例。

**Button 13 值兼容词表（live `button.variant`）**：`default`、`primary`、`destructive`、`outline`、`secondary`、`ghost`、`link`、`info`、`success`、`warning`、`danger`、`light`、`dark`。这是 AMIS 兼容 + Flux schema-facing 扩展集；`tabs.variant` 为 `default` / `line`。编译器对已注册有限值 prop 做静态校验（见 `variant-vocabulary.md` §0）：集外字面量报 `invalid-property-value`，动态表达式/来源形状跳过。

**danger 与 destructive 分层**：Flux 语义字段（`intent`/`level`）用 `danger`；shadcn 兼容 UI `variant` 用 `destructive`；`button.variant: "danger"` 是已登记的 schema-facing 别名（与 `destructive` 同视觉，双轨映射）。映射发生在 renderer/UI adapter 内。`alert.level` 自 2026-12-22 起接受 `danger`（词表对齐），运行时归一为 `error` 视觉态。例外：通知 API 当前使用 `info | success | warning | error`（`showToast.args.level`、`RendererEnv.notify`），不强行改写；编译器/校验/诊断 API 使用 `error`/`warning` 诊断严重级，不翻译成视觉 `danger`。

**Decision Rules（新增属性/值按序自问）**：

1. 是某组件的视觉分支？用 `variant`，值保持组件局部。
2. 是动作含义/重要性？用 `intent`（`neutral/primary/danger/warning/success/info`）。
3. 是被动状态严重级？用 `level`（`info/success/warning/danger`）。
4. 是形状判别/业务状态？用领域名（`kind`/`case`/`branchKey`）。
5. 是结构布局？用结构名（`mode`/`layout`/`placement` 或组件特定 prop）。

**长期目标词汇（非 live `button.variant` 现状）**：组件局部 `variant` 目标为 `default | destructive | outline | secondary | ghost | link`（Tabs `default | line`）；新 authoring 优先 `intent: "primary"` 而非 `variant: "primary"`，但 live `button.variant` 的 13 值兼容集在迁移完成前保持合法；`danger/warning/success/info` 是 `intent`/`level` 语义值，`destructive` 是 shadcn 视觉值。

## 5. 肯定式布尔命名（机器规则 `positive-boolean`）

- **肯定式**：`clearable`、`searchable`、`disabled`、`readOnly`、`block`（按钮占满宽）、`multiple`、`inline`、`submitOnChange` 等。
- **避免否定前缀**：用 `disabled` 不用 `notEnabled`；用 `readOnly` 不用 `notEditable`。机器规则：属性名为 boolean 类型（含 `| undefined`）且匹配 `/(?:not|no|non|un)[A-Z]/` 时命中。
- **authoring vs runtime 类型**：authoring schema 允许 `true`/`false`/`${expr}`；编译后 renderer-facing `props` 为 `boolean | undefined`（非 boolean 结果解析为 `undefined`，不做 truthiness coercion）。
- 布尔明确表达开关语义，不使用模糊枚举替代（如样式用 `variant` 而非 `borderMode`）。

## 6. 选项集标准形状与冻结历史例外（机器规则 `options-standard`）

**标准形状**：

```ts
interface ChoiceOption {
  label: string;
  value: string | number | boolean;
  disabled?: boolean;
  disabledTip?: string;
  [metadata: string]: unknown; // 额外元数据透传
}
```

- 新控件一律消费 `options: ChoiceOption[]`；`disabled` 仅在值为 `true` 时归一为 `true`；`disabledTip` 仅 string。允许索引签名与额外元数据透传（与 `docs/architecture/api-data-source.md` "Choice Options Consumption Contract" 及 `sanitizeChoiceOptions` 一致）。
- **默认规则**：不新增选项映射字段；`simpleValue` 继续拒绝。分组用嵌套 `options` 或 `groups: { label, options }[]`，不用 amis `children` 混合扁平编码。
- **冻结历史例外（既有 author-facing 字段名保持兼容，不再扩张）**：picker 的 `valueField`/`labelField` 与既有值编码 `joinValues`/`extractValue`/`delimiter`（picker v3 契约）；transfer 的 `valueKey`/`labelKey`（经 `option-normalize.ts` 归一）；input-tree/tree-select 的 `labelField`/`valueField`；table 的 `optionRow.valueField`；graph/tree 的 `labelField`。这些字段已在基线登记；禁止向新控件扩散，未来确需显式映射须独立命名评审且唯一规范字段对为 `valueField`/`labelField`。
- **WI8 实现边界**：内部已统一到 `@nop-chaos/flux-core` 单一选项投影 helper（`readOptionField`/`projectOption`/`projectOptions`/`projectChoiceOptions`/`projectChoiceGroups`）；`transfer` 的 `valueKey`/`labelKey` 在 `options` 消费边界保留兼容；`useDictOptions` 走统一投影并保留 `code`/`description` 等元数据；`checkbox-group`/`radio-group` 补 `dict` 声明与消费。详见 `api-data-source.md` 与 `flux-page-dict-loading-and-precompile.md`。WI1/WI8 契约不重开。
- **机器检查（`options-standard`）**：禁止选项集合别名 `optionList`/`optionsList`/`optionsData`/`optionsMap`/`rowOptions`/`selectOptions`/`choices`。对名为 `options` 的属性解析类型：union 数组分支解析元素形状并校验必须含 `label: string`、`value: string | number | boolean`、可选 `disabled: boolean`/`disabledTip: string`，允许额外元数据/索引签名，元素内显式 legacy 映射字段命中；`SourceSchema` 源载体分支忽略（如 `SelectOptionsValue = SelectOptionSchema[] | SourceSchema`）；`Record<...>` 配置 map 计数跳过；`SchemaValue`/`unknown`/`any`/外部不可解析 opaque 类型计数跳过（统计 `skippedOptionsTypes`/`skippedOptionRecords`/`sourceOptionBranches`）。既有非标准项（如 `OrgNode` 用 `id`/`name`、`TableCellEditableOption` 的 `value?: SchemaValue`、`ConditionSelectField` 的 `value: SchemaValue`）登记在基线，不扩为新控件先例。

## 7. 格式与辅助文案词汇（机器规则 `helper-text-vocabulary`、`format-vocabulary`）

- **校验格式**：`format` 作为校验规则**只合法**于 `BoundFieldSchemaBase.format`（值如 `'email' | 'url' | 'integer'` 等，由验证规则消费）。其他 schema interface 上的 `format` 属历史遗留，登记基线；不得把校验 `format` 挪作展示格式。
- **展示/格式化字段**：用 `valueFormat` / `displayFormat`（既有允许字段），不与校验 `format` 复用同一属性名；新控件若需展示格式，优先这两个名称。既有 `CountdownSchema.format`、`GanttScale.format`、`ScadaPointDeclaration.format`、`ScadaBinding.format`、print/SCADA/SQL 配置的 `format` 均为基线遗留，不扩散。
- **辅助文案**：规范字段为 `hint` / `description`；`remark`（结构 `FieldRemarkSchema`）与 `labelRemark` 及任何 `*Remark` 为基线遗留（`BoundFieldSchemaBase.remark/labelRemark`、`PageSchema.remark` 已登记），新字段不得新增 `*Remark`。
- 机器规则：属性名 `remark`、`labelRemark` 或以 `Remark` 结尾命中 `helper-text-vocabulary`；属性名 `format` 且声明 interface 不是 `BoundFieldSchemaBase` 命中 `format-vocabulary`；`hint`/`description`/`valueFormat`/`displayFormat` 合法通过。

## 8. amis 不采纳清单（机器规则 `amis-blacklist`）

以下 author-facing schema 属性名一律不采纳/不扩散（机器规则精确匹配属性名，已存在的冻结/历史命中登记基线）：

`actionType`、`borderMode`、`visibleOn`、`hiddenOn`、`disabledOn`、`simpleValue`、`themeCss`、`wrapperCustomStyle`、`CustomStyle`、`dataProvider`、`str2AsyncFunction`、`mobileUI`、`notEnabled`、`notEditable`、`joinValues`、`extractValue`、`valueField`、`labelField`、`valueKey`、`labelKey`、`delimiter`、`rowKey`。

分类理由（新增字段审查按类拒绝，而非仅背名单）：

| 类别            | 不采纳项                                                                                                                                  | Flux 理由                                                                                                                                               |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 前端导出        | table/crud `export-csv`/`export-excel`/`exportColumns`                                                                                    | 后台职责，前端不做导出                                                                                                                                  |
| echarts 相关    | `chart` 上的 echarts config 透传、wordcloud/stat/bmap 扩展                                                                                | echarts 能力由独立 `echarts` renderer 提供（双渲染器并存）；`chart` 不做透传；geo 地图/theme 注册归 echarts schema                                      |
| 组件级请求      | `api`/`initFetch`/`initFetchOn`/`sendOn`/`asyncApi`/`interval`/`silentPolling`/`stopAutoRefreshWhen`                                      | 请求必须下沉 data-source + action graph，见 §12                                                                                                         |
| 散落条件属性    | `visibleOn`/`hiddenOn`/`disabledOn`                                                                                                       | 核心已简化，统一 `when`（`META_FIELDS` 冻结集）                                                                                                         |
| button amis 化  | `level`（用 `variant`）、`actionType` 判别树、`hotKey`、`countDown*`、`isMenuItem`、`requireSelected`、`feedback`/`messages`/`payload` 等 | 用 Flux action graph + shadcn `variant`/`size`，不引入 amis 复杂判别树                                                                                  |
| 值编码 amis 化  | `valueField`/`labelField`/`joinValues`/`extractValue`/`delimiter`/`simpleValue`、`valueKey`/`labelKey`                                    | 新控件用标准 `{label,value}`（§6）；既有 picker/transfer/input-tree/tree-select/table optionRow/graph/tree 作为冻结历史例外登记基线，不得扩散或新增映射 |
| 样式 amis 化    | `themeCss`/`wrapperCustomStyle`/`CustomStyle`/`borderMode`                                                                                | Flux marker class + Tailwind 样式系统（`styling-system.md`）                                                                                            |
| mobileUI 双实现 | `mobileUI` 标志位、`SelectMobile`/`Tabs` 移动分支                                                                                         | 同组件同属性 + 响应式（`mobile-responsive-baseline.md`）                                                                                                |
| JS 函数串       | `dataProvider`、`str2AsyncFunction`                                                                                                       | 反模式，安全/可维护性差                                                                                                                                 |
| 路由/持久化     | `promptPageLeave`/`persistData`/`redirect`/`reload`/`target`                                                                              | 宿主路由/状态管理职责；`syncLocation` 为已采纳的 crud 顶层例外（需宿主 `env.location`），`parsePrimitiveQuery` 仅 queryForm 子配置 schema-only 遗留     |
| 杂项重 SDK      | `input-signature`/`location-picker`/`input-city`、`iframe`、`tasks`/`sparkline`/`remark`/`tooltip-wrapper`/`words`/`multiline-text` 等    | 已在 `amis-baseline-matrix.md` 标 notRetained；安全/低价值；`remark` 仅基线遗留，新字段用 `hint`/`description`（§7）                                    |

## 9. 样式语义名称与 UI primitive 对齐（仅文档评审）

遵守 styling system 与 `@nop-chaos/ui` 约定，优先使用：`variant`（视觉变体）、`size`（尺寸）、`level`（语义级别）、`orientation`（方向）、`disabled`（禁用）、`visible`（可见）、`readOnly`（只读）。

- 不要使用上游私有写法如 `tabsMode`、`btnLevel`、`directionMode`，除非已有明确落地代码并裁定保留。
- 若 renderer 只是适配 `@nop-chaos/ui` 已有 prop，优先直接使用同名 prop：`value`、`defaultValue`、`orientation`、`variant`、`size`；不把 `value` 另命名为 `activeKey`/`selectedKey`/`currentTab`（除非确实表达不同概念）。
- 不是 UI primitive 自带、而是 Flux renderer 外层新增的复合能力可保留自身字段名；避免仅因偏好把 `closable` 改成 `allowRemove` 一类无直接收益的二次改名。
- 布局 renderer 只输出 marker class；样式来自 schema/className/classAliases（详见 `docs/architecture/styling-system.md` 与 `renderer-markers-and-selectors.md`）。

## 10. 集合能力命名（仅文档评审）

- **集合字段**：正式契约优先单一 `items`（一个概念一个字段名）；`items` 属于 value 通道时复用统一值模型：静态值、`${expr}`、字段 metadata 显式 `allowSource` 时的内联 `type: 'source'`。
- **新增入口 region**：`addTrigger`；新增/移除/重排开关复用现有领域名或组件原生名，不预设 `allowXxx` 为统一标准。
- **不默认引入平行来源字段**：不要为表达“动态来源”默认新增 `itemsSource`/`tabsSource`/`optionsSource` 等字段，除非它表达与 `items` 不同的第二概念且由更高优先级架构文档明确支持。
- 若需要“原始业务数据 → 最终 items 结构”的投影，优先由 loader 产出最终 `items` 或复用通用迭代/投影机制，不给每个组件单独发明 `xxxSource + 模板` 协议。
- 领域语义更强的组件可在 design.md 说明正式字段与领域术语的对应，但正式契约保持统一。

## 11. 表达式字段（仅文档评审）

普通字段本身即可承载表达式（整串 `${expr}` 或模板字符串），不发明 `xxxExpr`/`xxxFormula` 平行命名。例：`{ "type": "text", "text": "${user.name}" }`，不写 `textExpr`；条件用 `when`，不写 `whenExpr`；动作/表达式转换使用既有 `executeSource`/action graph 与普通属性。参见 `docs/architecture/field-binding-and-renderer-contract.md` Rule 1。

## 12. 禁止组件级 auto-fetch（仅文档评审）

- 组件 schema 不得开设“挂载时自动加载数据”的专用字段（包括已移除的 condition-builder `source` 及 `api`/`initFetch`/`interval` 等短路径）；即使底层经过 `executeSource`/data-source，组件 schema 上的 auto-fetch 入口仍与“请求必须下沉”原则冲突。
- **正确路径**：数据由外部 `data-source` 加载到 scope，组件通过标准表达式 `${expr}` 或 `allowSource` 读取；组件只消费数据，不主动发起挂载时查询。
- **唯一例外**：用户交互驱动的按需加载（如 tree `childrenSource` 在点击展开时触发、picker 远程搜索）合法——加载由用户行为触发，非挂载自动发起。相关分析：`docs/bugs/15b-component-level-initfetch-analysis-and-fix.md`。
- 不引入 amis `syncLocation` 之外的宿主路由/持久化字段；`syncLocation` 仅作为 crud 已采纳顶层例外保留（见 §8）。

---

## 13. 机器规则速查（实现对照）

| Rule id                  | 检查范围（可达 schema 属性）                                                                                  | 合法绕过                                                            |
| ------------------------ | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | --- | ---------- | ----------------------------- |
| `amis-blacklist`         | 属性名精确命中 §8 集合                                                                                        | 仅基线冻结命中；新增即失败                                          |
| `positive-boolean`       | boolean 属性名匹配 `/(?:not                                                                                   | no                                                                  | non | un)[A-Z]/` | 非 boolean 类型同名字段不命中 |
| `ownership-pattern`      | `*Ownership` axis ∈ §3 词表且类型为 `OwnershipMode`；`*StatePath` 为 `string`（均允许 `                       | undefined`）                                                        | 无  |
| `options-standard`       | §6 别名；`options` 数组元素标准形状/可选字段/legacy 映射检查；`SourceSchema` 分支忽略；opaque/Record 计数跳过 | `BoundFieldSchemaBase` 外的冻结 options 类型登记基线                |
| `helper-text-vocabulary` | 属性名 `remark`/`labelRemark`/`*Remark`                                                                       | 无（仅基线）                                                        |
| `format-vocabulary`      | 属性名 `format` 且 owner interface ≠ `BoundFieldSchemaBase`                                                   | `BoundFieldSchemaBase.format`；`valueFormat`/`displayFormat` 不触发 |
