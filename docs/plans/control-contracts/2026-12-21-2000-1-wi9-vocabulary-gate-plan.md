---
status: active
mission: control-contracts
work-item: M2-WI9
verify: [vocab, scripts, format, lint, anchors, guide, docs]
---

# 2026-12-21 WI9 命名词汇机器门禁计划

> Source: `docs/roadmaps/control-contracts-roadmap.md` M2-WI9
> Related: `docs/references/naming-conventions.md`、`docs/architecture/variant-vocabulary.md`、`docs/components/index.md` §标准名称速查、`docs/age-guides/plan-authoring-and-execution.md`

## Current Baseline

- **三处词汇表并存且规范位置分散**：
  - `docs/references/naming-conventions.md`：§1 命名原则、§2 shadcn 映射表、§3 amis 不采纳清单（含 `actionType`/`borderMode`/`visibleOn`/`hiddenOn`/`disabledOn`/`simpleValue`/`themeCss`/`mobileUI`/`dataProvider`/`joinValues`/`extractValue`/`valueField`/`labelField` 等与冻结历史例外）、§4 逐类型规则（布尔肯定式、options 标准形状/冻结例外、ownership `<axis>Ownership`+`<axis>StatePath`、`itemKey` 等）、§5 checklist、§6 handle 命名。WI8 已补 §4.3 实现边界（统一投影 helper、dict 覆盖）。
  - `docs/components/index.md:101-295` 标准名称速查：基础标识/常用 region/结构 renderer/容器 family/事件/动作选择器/状态 ownership/样式语义/集合能力命名。
  - `docs/architecture/variant-vocabulary.md`：Purpose/Why、Naming Matrix（`variant`/`intent`/`level`/`size`/`layout`/business discriminant）、Normative Rules（当前 compiler 有限值校验、Button 13 值兼容集、`intent`/`level`/`danger` vs `destructive`）、Decision Rules、Current Target Vocabulary。
- **无机器门禁**：目前只有 `scripts/analyze-variant-vocabulary.mjs` 分析脚本与 compiler finite-value 校验；不存在跨 renderer schema 属性词表检查。`packages/flux-renderers-form/src/schemas.ts:484-485` 的 `InputColorSchema.valueFormat` 注释记录了 `format` vs `valueFormat` 命名冲突（`BoundFieldSchemaBase.format` 已被 validation 占用）；`packages/flux-core/src/types/schema.ts:151-152,160` 存在 `remark`/`labelRemark` 与 `format`；picker/transfer/tree/table/graph 的冻结选项映射字段实见各 schema（`picker composite-schemas.ts`、`transfer`、`input-tree`/`tree-select`、`OptionRowConfig`、`graph/schemas.ts`）。
- 已有 registered-red 基线模式可复用：`scripts/check-scanner-baselines.mjs` + `scripts/baselines/scanner-baselines.json`、`scripts/check-style-system-ratchet.mjs` + baseline JSON；`pnpm check` 聚合链在 `package.json` scripts `check`（末尾 `&& pnpm check:style-system-ratchet && pnpm test:scripts`）。
- `flux-guide/README.md` 当前 40,569 字节（<40,960 40KB warn；50KB fail），只允许加短链接，禁止把词表正文追加进 README。
- 环境基线：全量 `pnpm typecheck`/`pnpm build` 存在未触碰的既有 `apps/playground/vite.config.ts` TS5097 失败；`pnpm check` 全链可能受既有 registered baseline/并发工作树影响。本 WI 限定验证：新词表门禁、`pnpm test:scripts`、全量 lint、文档校验，并记录 verification scope limited。
- 本 WI 不改 renderer runtime/属性行为，只做规范页、检查脚本、基线登记、脚本测试、`package.json` 接线与日志；`packages/flux-core/src` 不被修改（仅扫描）；不重开 WI1/WI8 冻结字段名或 variant 兼容裁定。

## Goals

- 发布唯一规范页 `docs/references/widget-vocabulary.md`：汇总并统一三处词汇表的规范性内容（基础/region 名称、事件与动作词法、ownership 模式、variant/intent/level 受控词表与 Decision Rules、肯定式布尔、options 标准形状 + 冻结历史例外、`format` vs `valueFormat` / `hint`/`description` vs `remark`/`labelRemark`、amis 黑名单），明确它是 schema 属性词汇唯一规范源；`naming-conventions.md` / `variant-vocabulary.md` / `components/index.md` 改为指向该页（保留必要的 stub/历史理由/checklist，不保留互相矛盾的平行规范词表）；`flux-guide/README.md` 只加一条短链接且不超 40,960 字节。
- 新建 `scripts/check-widget-vocabulary.mjs`：用仓库已有 `typescript` AST 解析全 `packages/*/src/**/*.{ts,tsx}`（排除 tests/dist）中所有名称以 `Schema`/`SchemaInput` 结尾的 interface **与 type alias**（如 `DesignerPageSchema`/`SpreadsheetPageSchema`/`WordEditorPageSchema`/`ReportDesignerPageSchema` 这些 alias root 也作为根并解析到其 RHS），递归解析其引用的 workspace 内接口/type alias/内联对象类型（跨 workspace 包名 import 如 `@nop-chaos/word-editor-core` 需经包名→packages/<pkg>/src 索引解析到 `WordDocument`/`DocChart`；覆盖 `BoundFieldSchemaBase`、`InputSchema`、`OptionRowConfig`、`GraphSchema`、`PrintTableColumn`、`WordDocument.charts[].valueField` 等嵌套/继承类型；不扫描 unreachable 内部 helper 接口或第三方外部库类型），按规则检查 `amis-blacklist`、`positive-boolean`、`ownership-pattern`、`options-standard`（解析 `options` 元素类型验证标准 `{label,value,disabled?,disabledTip?}`+额外元数据透传，认可索引签名；无法静态解析的 opaque 类型如 `SchemaValue`/`unknown` 明确 skip 并记录计数，不误报）、`helper-text-vocabulary`、`format-vocabulary`；用 `scripts/baselines/schema-vocabulary-baseline.json` 登记真实既有命中（registered-red；稳定 identity = rule+file+interface+property，type 仅诊断；未登记新命中 fail，已登记不再增长，baseline 过期条目报告可收缩）。
- 新增 `scripts/__tests__/check-widget-vocabulary.test.ts`（必须自动化）：fixture 覆盖每条规则正反例、baseline 未登记新命中 fail/登记命中 pass/重复或非法 baseline fail/可收缩提示、真实仓库运行 exit 0；测试先行。
- 在 `package.json` 增加 `check:widget-vocabulary` 并接入 `pnpm check` 聚合链（只增不减），记录真实基线命中（live 已核实候选：picker `joinValues`/`extractValue`/`delimiter`、transfer `valueKey`/`labelKey`、tree/select `labelField`/`valueField`/`childrenKey`、`OptionRowConfig.valueField`、`GraphSchema.labelField`、`PageSchema.remark`/base `remark`/`labelRemark`、`DateRangeSchema.delimiter`/`InputPeriodSchema.delimiter`、`CountdownSchema.format`/`GanttScale.format`/`ScadaPointDeclaration.format`/`ScadaBinding.format`、`EChartsSchema.notMerge` 等；最终以规则扫描结果人工核对，禁止把内部 helper/non-schema 误报登记为基线）；不新造与 `check-finite-prop-contracts`/`check-renderer-definition-fields-only` 重复的门禁。
- 记录聚合日志并跑通 scoped 验证；不声称 full-green。

## Non-Goals

- 不改任何 runtime/组件行为、renderer schema 属性、注册 type 或生成类型（冻结例外 `valueField/labelField/valueKey/labelKey/joinValues/extractValue/delimiter/remark/labelRemark/format` 等只登记基线，不做破坏性重命名）。
- 不删除既有三份文档或破坏外部文档对其 §锚点/路径的引用；仅保留指向规范页的兼容 stub/剩余非词汇内容。
- 不把词汇正文追加进 `flux-guide/README.md`；不改 flux-guide 注册页类型/生成 types。
- 不重新实现 compiler 的 finite prop validation 或已有 `check-finite-prop-contracts`/`check-renderer-definition-fields-only`/`check-schema-prop-coverage`。
- 不修复既有 `apps/playground/vite.config.ts` TS5097 或其他并发工作树问题；不触碰 `docs/analysis/` 与无关 dirty 文件。
- 不将 `remark`/`labelRemark`、`format` 等既有基线命中一次性迁移清债（登记为 registered-red，后续独立清理）。

## Test Strategy

- Tier: **Must automate** — 新检查脚本与 registered-red 基线评估必须有单元/集成测试；测试先失败后实现。
- Proof items precede implementation items in Phase 2/3.
- Final verification: `vocab`、`scripts`、`format`（scoped prettier check）、`lint`、`anchors`、`guide`、`docs`；另记录 README 字节数、新增脚本接线 diff、真实 baseline 命中清单审查结论。verification scope limited（不运行全量 typecheck/build/check）。

## Task Route

- Type: `verification or audit work`（规范文档合并 + 新静态门禁/基线与脚本测试，不改产品代码）
- Owner Docs: `docs/references/widget-vocabulary.md`（新规范页）、`docs/references/naming-conventions.md`、`docs/architecture/variant-vocabulary.md`、`docs/components/index.md`、`flux-guide/README.md`（仅链接）
- Skill Selection Basis: 无适用 skill；按 `docs/age-guides/plan-authoring-and-execution.md` 与 `docs/age-guides/roadmap-authoring.md` 执行。

## Infrastructure And Config Prereqs

- 无 infra prereqs；复用根 devDependency `typescript` 与现有 scripts vitest 配置，不新增依赖。
- 验证命令（`verify` 键对应）：
  - `vocab`: `node scripts/check-widget-vocabulary.mjs`
  - `scripts`: `pnpm test:scripts`
  - `format`: `pnpm exec prettier --check docs/plans/control-contracts/2026-12-21-2000-1-wi9-vocabulary-gate-plan.md docs/references/widget-vocabulary.md docs/references/naming-conventions.md docs/architecture/variant-vocabulary.md docs/components/index.md flux-guide/README.md scripts/check-widget-vocabulary.mjs scripts/baselines/schema-vocabulary-baseline.json scripts/__tests__/check-widget-vocabulary.test.ts package.json docs/logs/2026/12-21.md`
  - `lint`: `pnpm lint`
  - `anchors`: `node scripts/check-active-doc-code-anchors.mjs`
  - `guide`: `pnpm --dir flux-guide run audit`
  - `docs`: `node scripts/check-docs-garbled.mjs`
- 若 `pnpm test:scripts` 出现与本 WI 无关的既有失败，必须保留失败详情/基线证据并停止报告，不得伪报；先确认工作树基线。

## Phase 1 — 唯一规范页发布与三处词汇表对齐

Targets: `docs/references/widget-vocabulary.md`、`docs/references/naming-conventions.md`、`docs/architecture/variant-vocabulary.md`、`docs/components/index.md`、`flux-guide/README.md`
Skill: none

- [x] Decision: 规范页权威边界 —— `docs/references/widget-vocabulary.md` 是 schema 属性词汇唯一规范源；`naming-conventions.md` 保留历史/checklist/兼容 stub，`variant-vocabulary.md` 保留动机与 compiler enforcement 说明并指向规范页词表，`components/index.md` 的标准名称速查改为指向规范页（保留"常用 Renderer 清单"作为注册状态索引）；三处文档不再给出冲突的平行规范词表。
- [x] Add: 新建 `docs/references/widget-vocabulary.md`（控制 <40KB）：包含规范章节 ①基础/region 标准名称与结构/容器 family 摘要 ②事件/动作/方法词法（`onXxx`、WI7 仅 `onChange`/`onBlur` 通用事件、`onChange` 唯一值入口/non-通用 `onInput`、`component:<method>`、`namespace:method`）③ownership `<axis>Ownership`/`<axis>StatePath`/`OwnershipMode`/`itemKey` 规则 ④variant/intent/level 受控词表、Button 13 值兼容例外、Decision Rules、`danger` vs `destructive` 分层 ⑤肯定式布尔 ⑥options 标准 `{label,value,disabled?,disabledTip?}` 形状与冻结历史例外（picker/transfer/input-tree/tree-select/table optionRow/graph，及 WI1/WI8 契约指针）⑦格式与辅助文案词汇（`format` validation 仅 `BoundFieldSchemaBase.format` vs `valueFormat`/`displayFormat`；`hint`/`description` 规范 vs `remark`/`labelRemark` 基线遗留）⑧amis 黑名单 ⑨样式语义名称与 UI primitive 对齐（`orientation`/`disabled`/`visible`/`readOnly` 等，避免 `tabsMode`/`btnLevel`/`directionMode` 私有名）⑩集合能力命名（`items`/`addTrigger`，不默认引入 `itemsSource`/`optionsSource` 等平行字段）⑪表达式字段（不发明 `xxxExpr`/`xxxFormula`）⑫组件级 auto-fetch 禁止（请求下沉 data-source/action；按需 `childrenSource` 用户交互例外）；每节标注机器规则 id 或"仅文档评审"。
- [x] Fix: `docs/references/naming-conventions.md`：将 §1-§4 重复规范词表替换为指向 `widget-vocabulary.md` 对应章节的简明 stub（保留既有 §编号/标题供文档交叉引用），保留 Purpose/Scope/Status/§5 checklist/§6 component handle 链接与 WI8 指针；不再存在与规范页冲突的 6 事件/option/variant 陈述。
- [x] Fix: `docs/architecture/variant-vocabulary.md`：Naming Matrix/Decision Rules/Current Target Vocabulary 的规范词表收敛为指向 `widget-vocabulary.md` 的引用（保留 Why/shadcn 案例/当前 compiler finite-value 校验现状与非规范性解释；或仅保留不冲突摘要并显式声明以规范页为准）。
- [x] Fix: `docs/components/index.md`：标准名称速查节保留简短导语并链接 `../references/widget-vocabulary.md`（移除重复的详细规范表；不修改"常用 Renderer 清单"注册状态内容）。
- [x] Add: `flux-guide/README.md` 仅添加一条指向 `../docs/references/widget-vocabulary.md` 的短链接（放在相关文档/readme 导航自然位置），正文不搬入；新增字节必须使 `wc -c flux-guide/README.md` < 40,960。
- [x] Proof: 运行 `grep -RIn "COMMON_EVENT_FIELDS\\|standard shape\\|标准形状\\|Naming Matrix\\|amis 不采纳" docs/references/widget-vocabulary.md docs/references/naming-conventions.md docs/architecture/variant-vocabulary.md docs/components/index.md` 人工核对规范声明唯一留正；运行 anchors/guide/docs。

Exit Criteria:

- [x] 唯一规范页包含全部六类可机器检查规则与 variant/intent/level 受控词表；三处原文档对齐无互相矛盾/重复规范表。
- [x] `flux-guide/README.md` 只增加短链接且字节数 < 40,960；`pnpm --dir flux-guide run audit` 通过。
- [x] 无代码/类型变更；无需日志（聚合条目在 Phase 3）。

## Phase 2 — 词表检查脚本 + registered-red 基线与测试先行

Targets: `scripts/check-widget-vocabulary.mjs`、`scripts/baselines/schema-vocabulary-baseline.json`、`scripts/__tests__/check-widget-vocabulary.test.ts`
Skill: none

- [x] Proof (failing-first): 先新增 `scripts/__tests__/check-widget-vocabulary.test.ts`（使用 vitest 临时目录 fixture），断言规则引擎正反例：
  - 扫描范围：从 interface/type alias `*Schema` 与 `*SchemaInput` 根（含 alias root `DesignerPageSchema`/`WordEditorPageSchema` fixture）递归解析引用/继承/内联/union/交叉/数组类型；unreachable 内部 helper 接口不报；`BoundFieldSchemaBase.format`、`OptionRowConfig.valueField`、`PrintTableColumn.format`、alias root 下 `WordDocument.charts[].valueField` 等 reachable 规则生效；type alias/union 引用解析与 opaque `SchemaValue`/`unknown` / record map skip 计数。
  - `amis-blacklist`（`valueField`/`joinValues`/`actionType` 命中，canonical `label`/`value` 不命中）；`positive-boolean`（`notEnabled: boolean` 命中，`disabled`/`clearable` 不命中）；`ownership-pattern`（`selectionOwnership: OwnershipMode`、`boardOwnership: OwnershipMode`、`selectionStatePath: string`、`string | undefined` 通过；`kanbanOwnership: OwnershipMode` 因 axis 不在允许词表命中；非 `OwnershipMode`/非 string 类型命中）；`options-standard`（canonical inline `{label:string;value:string|number|boolean;disabled?:boolean;disabledTip?:string;[k:string]:unknown}` 通过；缺 label/value、错误 value 类型、显式 legacy `valueField/joinValues` 命中；`options?: SelectOptionsValue` 只校验数组分支并容忍 `SourceSchema` 源载体分支；`options?: SchemaValue|unknown|Record<string,SchemaValue>` 明确 skip 并分别计入 opaque/record-map 摘要；`optionList`/`choices` 别名命中；`OrgNode`/`TableCellEditableOption` 这类既有非标准选项项类型按 baseline 命中登记）；`helper-text-vocabulary`（`remark`/`labelRemark` 命中，`hint`/`description` 不命中）；`format-vocabulary`（`BoundFieldSchemaBase.format` 合法通过，其它 schema interface `format` 命中，`valueFormat`/`displayFormat` 不命中）。
  - baseline 评估：稳定 identity rule+file+interface+property；未登记新命中 fail，已登记命中 pass（仅 type annotation 变化仍 pass 且输出诊断），resolved 条目提示但不误报新增，重复/非法 baseline fail；CLI 真实仓库 exit 0（baseline 已登记后）。实现前测试失败，记录证据。
- [x] Add: 实现 `scripts/check-widget-vocabulary.mjs`（纯 node ESM + `typescript` AST；导出测试所需函数，仅直接运行时执行 CLI）：
  - 扫描范围：`packages/*/src/**/*.{ts,tsx}`（含 flux-core/schema、flux-print-core、flow/report/spreadsheet/word designer renderers、word-editor-core 等全部 workspace 包；跳过 `*.test.*`、`*.spec.*`、`__tests__`、`test-support*`、`dist`、`node_modules`），建立 interface/type alias 声明索引；以**所有名称以 `Schema` 或 `SchemaInput` 结尾的 interface 与 type alias** 为根（含 alias RHS 解析，如 `DesignerPageSchema`/`SpreadsheetPageSchema`/`WordEditorPageSchema`/`ReportDesignerPageSchema` 及其 `*PageSchemaInput`），递归解析 property type 中引用的 workspace 内接口/type alias/union/交叉/内联对象/数组元素（含跨 workspace 包名 import 的 src 索引解析，如 `@nop-chaos/word-editor-core` → `WordDocument` → `DocChart.valueField`；处理 `| undefined`/`Readonly`/`Array`/`Promise` 包装，循环 visited 防环）；收集 reachable schema 属性（interfaceName/property/typeText/file/root chain）；unreachable helper 接口与第三方外部库类型不扫描。
  - 规则：`amis-blacklist`（`actionType/borderMode/visibleOn/hiddenOn/disabledOn/simpleValue/themeCss/wrapperCustomStyle/CustomStyle/dataProvider/str2AsyncFunction/mobileUI/notEnabled/notEditable/joinValues/extractValue/valueField/labelField/valueKey/labelKey/delimiter/rowKey`）；`positive-boolean`（boolean 类型属性名 `/(?:not|no|non|un)[A-Z]/`）；`ownership-pattern`（`*Ownership` 必须匹配允许 axis 词表（`value/items/pagination/selection/sort/filter/order/columnWidths/collapsed/view/date/board`；与 naming §4.8 对齐，新增 axis 必须更新规范页/脚本）且类型引用 `OwnershipMode`（允许 `| undefined`）；`*StatePath` 必须为 `string`（允许 `| undefined`））；`options-standard`（禁止选项集合别名 `optionList/optionsList/optionsData/optionsMap/rowOptions/selectOptions/choices`；对 schema `options` 属性解析类型：union 中数组分支解析元素类型（数组/inline 对象/本地引用）验证含 `label` 与 `value`（value 类型文本允许 string/number/boolean 及其联合/`SchemaValue` 仅当该类型标注为非标准基线时按 finding 登记），可含 `disabled`/`disabledTip`/索引签名/额外元数据，显式 legacy 映射字段命中；union 中非数组源载体分支如 `SourceSchema` 明确忽略；`Record<...>` 配置 map 视为非选项集合并 skip；opaque `SchemaValue`/`unknown`/`any`/外部不可解析类型 skip 并记录 skippedOptionsTypes/skippedOptionRecords 摘要；`OrgSelectSchema`/`UserSelectSchema` 的 `OrgNode` id/name 与 `TableCellEditableConfig.options` 的 `TableCellEditableOption` 等既有非标准形状按真实 finding 登记 baseline）；`helper-text-vocabulary`（`remark`/`labelRemark` 及 `*Remark` 仅 baseline 遗留）；`format-vocabulary`（interface 属性 `format` 仅 `BoundFieldSchemaBase.format` 为合法 validation，其它仅 baseline 遗留；`valueFormat`/`displayFormat` 允许）。
  - 基线 `scripts/baselines/schema-vocabulary-baseline.json`（schemaVersion 1、`_header` 说明 registered-red 协议/日期/scope、`entries` 精确列表 `{rule,file,interface,property,type}` 按 rule/file/interface/property 去重排序）；identity 忽略 `type`（仅诊断字段）；缺省读取该文件；未登记新 finding 逐条打印并 exit 1；已登记全部命中 exit 0；resolved baseline 条目仅提示可收缩；非法/重复 baseline entry 报错。
  - 提供 `--root <dir>`/`--baseline <path>`（测试用）与 `--write-baseline`（仅人工/显式登记用，写入前要求排序去重）；不使用网络/新依赖。
- [x] Add: 生成并审查真实 baseline `scripts/baselines/schema-vocabulary-baseline.json`：在最终脚本下对当前仓库运行 `--write-baseline` 生成精确条目，人工核对命中全部为既有冻结/历史例外且无内部 helper/non-schema 误报：预期含 picker `joinValues/extractValue/delimiter`、transfer `valueKey/labelKey`、tree/select `labelField/valueField/childrenKey`、`OptionRowConfig.valueField`、`GraphSchema.labelField`、`PageSchema.remark`/base `remark`/`labelRemark`、`DateRangeSchema.delimiter`/`InputPeriodSchema.delimiter`、`CountdownSchema.format`/`GanttScale.format`/`ScadaPointDeclaration.format`/`ScadaBinding.format`、`EChartsSchema.notMerge`、print schema `format`、alias root 下 `WordDocument.charts[].valueField`、`OrgNode`/`TableCellEditableOption` 等处 options-standard 非标准项（以实际扫描为准）；若出现非既有例外的新违规先报告，不得删规则或顺手登记掩盖。
- [x] Proof: 运行 `node scripts/check-widget-vocabulary.mjs`（真实仓库 exit 0，打印 registered hits 数量/规则摘要且 0 unregistered）；运行 `pnpm --filter` 无关不适用；运行 `pnpm exec vitest run --config vitest.scripts.config.ts scripts/__tests__/check-widget-vocabulary.test.ts` 通过。

Exit Criteria:

- [x] 检查脚本六规则（含 `options-standard` 标准形状校验与 opaque skip 记录）有测试正反例与 baseline 失败/pass 语义；真实 baseline 是精确命中列表而非模糊计数，由实际扫描生成并人工分类且无内部 helper 误报。
- [x] 真实仓库运行 exit 0 且 0 unregistered；尚无与既有检查重复的替代门禁。
- [x] 无产品代码/类型变更。

## Phase 3 — pnpm check 接线、日志与验证收口

Targets: `package.json`、`docs/logs/2026/12-21.md`
Skill: none

- [x] Fix: `package.json` 增加 `"check:widget-vocabulary": "node scripts/check-widget-vocabulary.mjs"`，并在 `check` 聚合链中接入 `pnpm check:widget-vocabulary`（只增不减，位置邻近其他 schema/门禁检查；不改动其他 scripts/依赖）。确保 `pnpm run` 与 `pnpm check` 链语法正确（JSON 格式 prettier 后检查）。
- [x] Add: 在 `docs/logs/2026/12-21.md` 顶部追加 WI9 聚合收口记录（唯一规范页、脚本规则/基线命中摘要、check 接线、验证结论；不重复计划细节）。
- [x] Proof: 运行 `node scripts/check-widget-vocabulary.mjs`、`pnpm test:scripts`、`pnpm exec prettier --check <所有变更文档/JSON/脚本/测试>`（`format` key）、`pnpm lint`、`node scripts/check-active-doc-code-anchors.mjs`、`pnpm --dir flux-guide run audit`、`node scripts/check-docs-garbled.mjs` 全部 exit 0；记录七条 pass 行（带 payload）；记录 `wc -c flux-guide/README.md` < 40,960；确认 `pnpm check` 脚本字符串包含 `pnpm check:widget-vocabulary` 且 `pnpm lint` 通过。
- [x] Proof: 运行 `node tools/plan-status.mjs --check docs/plans/control-contracts/2026-12-21-2000-1-wi9-vocabulary-gate-plan.md` 通过。

Exit Criteria:

- [x] `pnpm check` 聚合链包含新门禁，`pnpm test:scripts` 全绿，全量 `pnpm lint` 通过。
- [x] `docs/logs/2026/12-21.md` 已更新；唯一规范页与旧文档对齐；README 字节数符合约束。
- [x] 验证范围明确（scoped；不运行全量 typecheck/build/check），无 full-green 声称。

## Delivery Paths

- `docs/plans/control-contracts/2026-12-21-2000-1-wi9-vocabulary-gate-plan.md`
- `docs/references/widget-vocabulary.md`
- `docs/references/naming-conventions.md`
- `docs/architecture/variant-vocabulary.md`
- `docs/components/index.md`
- `flux-guide/README.md`
- `scripts/check-widget-vocabulary.mjs`
- `scripts/baselines/schema-vocabulary-baseline.json`
- `scripts/__tests__/check-widget-vocabulary.test.ts`
- `package.json`
- `docs/logs/2026/12-21.md`
- `docs/roadmaps/control-contracts-roadmap.md`（仅 WI9 复选框 tick；由协调者在 closure audit 通过后写入，tick 不参与 payload digest）

## Draft Review Record

- dispatch review #review-ccwi9-20261221-1-f7ca44b3 to wi9reviewer
- 2026-12-21：iteration 1，共识 rejected #review-ccwi9-20261221-1-f7ca44b3
  - 拒绝原因：① 扫描全 interfaces 误报 internal helper/non-schema，且漏 print/report/flow/spreadsheet/word 等非 flux-renderers-* schema 包；改为从 `interface *Schema`根递归解析 reachable 类型/继承/内联/alias；② format 合法 validation 在`BoundFieldSchemaBase.format` 非 InputSchema；③ baseline 预期漏 DateRange/InputPeriod delimiter、PageSchema remark、Countdown/Gantt/Scada format、ECharts.notMerge；options-standard 未校验形状——已定义解析 options 元素类型校验标准形状+opaque skip；④ 规范页遗漏 components/index §6/§7 样式语义/集合命名与 naming §4.6/4.7 表达式/auto-fetch 规则；另修 baseline 稳定 identity（rule+file+interface+property，type 诊断）与 format 验证 key。

- dispatch review #review-ccwi9-20261221-2-b3b0958c to wi9reviewer2
- 2026-12-21：iteration 2，共识 rejected #review-ccwi9-20261221-2-b3b0958c
  - 拒绝原因：① 仅 interface *Schema 作根漏 alias root `DesignerPageSchema`/`SpreadsheetPageSchema`/`WordEditorPageSchema`/`ReportDesignerPageSchema`（以及 ...SchemaInput/alias RHS）；② options-standard 未说明 union 的 SourceSchema 分支、OrgNode id/name、TableCellEditableOption、CodeEditorSchema Record map 等 live shape；③ ownership axis 名称未被规则强制，proof 断言矛盾。已改为 interface+type alias 根（*Schema/\*SchemaInput）、明确 union/record/opaque/legacy 非标准 baseline 处理、ownership 增加 axis allowlist 并修正 fixture（kanbanOwnership 命中/boardOwnership 通过）。

- dispatch review #review-ccwi9-20261221-3-8765109b to wi9reviewer3
- 2026-12-21：iteration 3，共识 rejected #review-ccwi9-20261221-3-8765109b
  - 拒绝原因：实现段仍写“仅 interface *Schema 为根”漏 alias/*SchemaInput 根；跨 workspace 包 import（@nop-chaos/word-editor-core → WordDocument → DocChart.valueField）解析未写明；fixture 漏显式 `boardOwnership` 通过断言。已修正 Phase 2 扫描范围段与 test 断言、Goals 跨包索引说明。

- dispatch review #review-ccwi9-20261221-4-436ca9c9 to wi9reviewer4
- 2026-12-21：iteration 4，共识 accepted #review-ccwi9-20261221-4-436ca9c9
  - 独立复审接受，无 blocking findings。

## Closure Findings

## Verification

- payload aef8f65b34028e519b4591455e7206ecb4cada45d0ab0ccf19c47edf3226fc5a base=ac6b0c2fb27dd05f962e99310e4039af0ff00456 paths=["docs/architecture/variant-vocabulary.md","docs/components/index.md","docs/logs/2026/12-21.md","docs/plans/control-contracts/2026-12-21-2000-1-wi9-vocabulary-gate-plan.md","docs/references/naming-conventions.md","docs/references/widget-vocabulary.md","docs/roadmaps/control-contracts-roadmap.md","flux-guide/README.md","package.json","scripts/__tests__/check-widget-vocabulary.test.ts","scripts/baselines/schema-vocabulary-baseline.json","scripts/check-widget-vocabulary.mjs"]
- pass vocab ccwi9-20261221-vocab exit=0 payload=aef8f65b34028e519b4591455e7206ecb4cada45d0ab0ccf19c47edf3226fc5a
- pass scripts ccwi9-20261221-scripts exit=0 payload=aef8f65b34028e519b4591455e7206ecb4cada45d0ab0ccf19c47edf3226fc5a
- pass format ccwi9-20261221-format exit=0 payload=aef8f65b34028e519b4591455e7206ecb4cada45d0ab0ccf19c47edf3226fc5a
- pass lint ccwi9-20261221-lint exit=0 payload=aef8f65b34028e519b4591455e7206ecb4cada45d0ab0ccf19c47edf3226fc5a
- pass anchors ccwi9-20261221-anchors exit=0 payload=aef8f65b34028e519b4591455e7206ecb4cada45d0ab0ccf19c47edf3226fc5a
- pass guide ccwi9-20261221-guide exit=0 payload=aef8f65b34028e519b4591455e7206ecb4cada45d0ab0ccf19c47edf3226fc5a
- pass docs ccwi9-20261221-docs exit=0 payload=aef8f65b34028e519b4591455e7206ecb4cada45d0ab0ccf19c47edf3226fc5a

## Execution

- Executor: wi9executor

## Closure

- dispatch audit #audit-ccwi9-20261221-1-96a6a3f7 to wi9auditor
- accepted #audit-ccwi9-20261221-1-96a6a3f7: all 24 phase/exit items [x]; canonical widget-vocabulary covers all 12 areas; three source docs are aligned pointers; README 40,681 bytes; 6-rule AST gate (258 roots/569 reachable/3402 properties), 33-entry sorted baseline, 12 tests, check wiring and log verified; all 7 verification commands exit 0; CompiledSchema exclusion acceptable (compiler-output IR, not author schema) payload=aef8f65b34028e519b4591455e7206ecb4cada45d0ab0ccf19c47edf3226fc5a ownership=whole-files

## Deferred But Adjudicated

### 清理既有基线命中（冻结字段名迁移/重命名）

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: WI9 的交付是规范页 + 机器门禁 + registered-red 基线登记；冻结 author-facing 字段名（picker/transfer/tree/table/graph、remark/labelRemark、既有 format）按 WI1/WI8/既有裁定必须保持兼容，不做破坏性重命名，清理需独立迁移计划与回归。
- Successor Required: `no`（登记为既有基线；未来如决定迁移再另立 supercede plan）

### 扫描未覆盖的文档词汇/非 schema 字段

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: 本 WI 门禁机械化 schema interface 属性（renderer/core），文档示例/组件设计表 prose 不在机器扫描范围，仍由规范页 + 人工审查 checklist 约束；后续可扩展至更多文件但不得以未覆盖为由放宽已扫描规则。
- Successor Required: `no`
