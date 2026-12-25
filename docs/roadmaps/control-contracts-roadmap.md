---
audit-rounds: 0
---

# 控件契约层完善 Roadmap（Control Contracts Roadmap）

> 目标：在 flux **已有设计、渲染器与属性**之上，补齐真实存在的契约文档空白、修既有代码/文档漂移、把新元数据与门禁落在既有 `RendererDefinition` 单一入口上；**不重建已落地的实现，不新增重复属性，不重开已裁定的合并/命名决策**。
> 依据（事实源，非 owner）：`docs/analysis/2026-12-20-widget-system/flux-comparison-plan.md`、`docs/analysis/2026-12-20-widget-system-review.md` §5。
> 2026-12-21 独立核查重写：两个独立只读子代理（①以 flux 现状逐项审计 WI 是否真实、是否与已有控件/属性重复冲突；②与 `docs/backlog/`、`docs/components/`、`docs/plans/` 既有路线图/计划/已决裁定对账）+ 源码复读。据此删除/收窄已存在项（选项源新 owner 文件、表格视图状态新 props、a11y“无 owner 文档”、wheel 家族“6 个”误计数等），补入遗漏项（事件派发、选项映射重构、Table 企业契约、AI 族处置、type 别名通道），并修正多处 Owner 指针。
> 计划命名空间：`docs/plans/control-contracts/`；一个 WI 对应一份 2–6 个 phase 的执行计划。
> 最后更新：2026-12-21（16 个 WI 全部完成，16/16 `[x]`；completion summary 见 `docs/logs/2026/12-21.md`）

## Work Item Status

### M1 — 契约对账与文档矛盾收口（owner 文档修订；不改行为）

- [x] WI1 选项契约对账（Owner: `docs/architecture/api-data-source.md`, `docs/architecture/flux-page-dict-loading-and-precompile.md`, `docs/references/naming-conventions.md`; scope: **不新建 `options-source.md`**——`api-data-source.md:25,457,956-959` 已拥有 source-prop/`allowSource`/`sourceStateKey`，`flux-page-dict-loading-and-precompile.md:38-64` 已拥有 `DictBean`/`dict` 优先级；本 WI 只补三轨取数优先级（dict > options > source，`input-choice-renderers.tsx:103-135`）、选项字段映射漂移裁定（picker `valueField/labelField/joinValues/extractValue/delimiter` `picker-renderer-definition.ts:32,37,49,74`、transfer `valueKey/labelKey` `transfer-renderer.tsx:43,365`、tree `labelField` `tree-controls.tsx:297,427`、`table-slots-b.ts:210` `optionRow.valueField`、graph `labelField` `schemas.ts:38` 与 `naming-conventions.md:105` 的冲突）、`dict` 支持不一致（`schemas.ts:151,288` vs `179-190`）与 `useDictOptions` 丢 `code/description`（`use-dict-options.ts:115-120`、`renderer-api.ts:44-50`）；**拒绝**提案 `OptionsSource.async.load()` 函数形态（schema 不得携带函数，与 source/action 下沉冲突）; Deliverable: 两 owner 文档补节 + naming-conventions 修订; deps: 无）
- [x] WI2 表格交互状态文档对账 + `syncLocation` 矛盾收口（Owner: `docs/references/renderer-interfaces.md`, `docs/components/table/design.md`, `docs/components/crud/design.md`, `docs/references/naming-conventions.md`; scope: **不新增 `columnOrder`/隐藏列/`density` 属性**——`schemas.ts:60-66,164,197` 已有 `toggledColumnsStatePath`/`orderedColumnsStatePath`/`columnWidthsStatePath`/`density`，`renderer-interfaces.md:743-810` 已拥有交互轴；只做：①收口 `naming-conventions.md:83`（仍写 `syncLocation` 不采纳）与 `crud/design.md:43,259`（已落地勘误）、`quick-reference.md:301`、`flux-guide/design-patterns/crud.md:182` 的矛盾；②修正 `table/design.md:75` “`draggable` 仍未落地”的过期表述（`table-renderer.tsx:501`/`table-column-settings.tsx:37` 已接线，对照 `flux-guide/design-patterns/table.md:202`）; Deliverable: 四处文档对齐 + `data-domain-owner.md:39` 加指针; deps: 无）
- [x] WI3 Surface closeReason 契约 + 滚动锁两机制文档化（Owner: `docs/architecture/surface-owner.md`, `docs/architecture/surface-lifecycle-callbacks.md`, `docs/architecture/mobile-responsive-baseline.md`; scope: ①真实缺口——`surface-lifecycle-callbacks.md:56,253-262` 枚举了全部关闭路径但 `onClose` payload 无 reason；`surface-hooks.ts:4-8` `HookPayload` 无 reason、`surface-runtime.ts:248,278` `close/closeTop` 无 reason，而 ui 边界已有 `shouldClose(reason)`（`dialog-host.tsx:368,379`，`outside-press`/`escape-key`）→ 定义 closeReason 契约并规定“程序关闭不得伪装用户关闭”；②**纠正错误前提**——`action-sheet` 已用共享 `useLockScroll`（`action-sheet.tsx:7,101`、`use-lock-scroll.ts:144`，同源消费者 `wheel-picker-popup`/`floating-panel`/`image-viewer`/`number-keyboard`），不是“自实现”；`mobile-responsive-baseline.md:429` 已裁定双机制（ui Base UI 内部锁 `dialog.tsx:6`/`drawer.tsx:4`/`sheet.tsx:2` vs mobile `useLockScroll`）；本 WI 只文档化分裂与归属，是否把锁提升到 `@nop-chaos/ui` 公共导出属 `ask-first`; Deliverable: closeReason 契约节 + 滚动锁归属说明; deps: 无）
- [x] WI4 权限剪枝契约对账（Owner: `docs/architecture/security-design-requirements.md`, `docs/architecture/node-level-compile-time-transforms.md`, `docs/architecture/renderer-env.md`, `flux-guide/11-host-integration.md`; scope: **钩子已存在且已文档化**——`packages/flux-runtime/src/plugins/xui-roles-plugin.ts:96-118`（`flux:xui-roles`、`beforeCompile`、`createXuiRolesPlugin`）、`node-level-compile-time-transforms.md:17,84-93`、`flux-guide/11-host-integration.md:195-220`、`renderer-env.md:189-195`（`hasRole`）；本 WI 不新建钩子，只做：①修正 `flux-page-dict-loading-and-precompile.md:92` 与 live 实现的矛盾（“No transformPageJson…Role filtering…application concerns” vs 已实现 plugin）；②裁定默认 fail-open（`xui-roles-plugin.ts:109-111` 无 `hasRole` 时原样返回）与 `security-design-requirements.md` R3 fail-closed 的关系；③记录角色语义差异（`some` 判定 vs nop-chaos-next `evaluatePermission` 交集语义，`flux-comparison-plan.md:223`）；`pageTransformers` 是宿主（nop-chaos-next）前置变换参考，不是 flux 概念; Deliverable: 三处文档修订 + fail-open/R3 裁定; deps: 无。注意：Auth/security boundaries，`ask-first`）
- [x] WI5 数值精度契约与 Decimal 裁定（Owner: `docs/components/input-number/design.md`, `docs/components/input-table/design.md`, `docs/architecture/field-binding-and-renderer-contract.md`; scope: `input-number-renderer.tsx:25-44` `Math.pow(10, precision)` 与 `input-table-summary.ts:44-59` 原生累加存在 0.1+0.2 类误差，`amount-in-words.ts:49-50` 是唯一有 `MAX_SAFE_INTEGER` 意识处；仓库无精度契约/已知限制声明。三边界：`input-number`、`input-table` 合计、chart/stat 格式（axis 仅 `integerTicks`，`chart-schemas.ts:70`）——**“导出”边界已按 `table/design.md:49` + `naming-conventions.md:83` 裁定前端不做导出，剔除**。**必须显式处理已决裁定**：plan 509 / `input-number/design.md:51` 明定 `format:'currency'` 值契约恒为 `number`、`:55` 显示精度与 `precision` 独立共存；若选择引入 Decimal 值类型须记录为对 plan 509 的 supersede 并走人工裁定，否则只交付已知限制与精度契约节; Deliverable: 精度契约节（含裁定结论）; deps: 无）
- [x] WI6 值语义声明式元数据（Owner: `docs/architecture/capability-contract-model.md`, `packages/flux-core/src/types/renderer-definition-types.ts`, `docs/architecture/value-adaptation-and-detail-field.md`; scope: 区分两类既有形状——**prop 形状**已有 `ValueShape`（`value-shape.ts:1-11`“Compiler/tooling shapes, not author-visible”，挂 `Slot.shape?: ValueShape` `schema.ts:193,306-308`，架构文档称 `FluxValueShape` `capability-contract-model.md:56-92`）与校验级 `ValidationContributor.valueKind`（`renderer-definition-types.ts:50-52`，仅 scalar/array/object）；本 WI 补的是**值语义**（`emptyValue`/`normalize`/多值模式/序列化形状，如 `date-range/design.md:64`、`input-file/design.md:69` `valueMode`），**不新增与 `ValueShape` 并行的第三套 prop 形状**，选择扩展 `ValidationContributor` 或新增单一 `valueContract` 字段；**沿用** `value-adaptation-and-detail-field.md:52-53` 已拒绝的 `parse/serialize` 命名（用 `transformInAction`/`transformOutAction` 词汇）；date/select/file 三族先行; Deliverable: 字段定义 + 三族落地; deps: 无。注意：Renderer definition fields + flux-core，`plan-first`）

### M2 — 既有代码漂移修复与实现层契约缺口

- [x] WI7 事件派发契约收口（Owner: `docs/architecture/field-onchange-event-dispatch.md`, `packages/flux-core/src/constants.ts`, `flux-guide/README.md` §5; scope: **真实缺陷**——`COMMON_EVENT_FIELDS`（`constants.ts:34-41`）声明 6 个事件、`flux-guide/README.md:381` 声称所有表单值控件都支持，但 `field-handlers.tsx:386-416` `dispatchFieldEvent` 只接受 `'onChange'|'onBlur'`，生产代码无 `onFocus`/`onKeyDown`/`onKeyUp`/`onInput` 派发；本 WI 裁定是补齐派发还是收窄声明（含 `onChange` 唯一值入口对 `onInput` 的定位），并同步 `guide` 与类型契约; Deliverable: 事件契约裁定 + 派发/声明一致; deps: 无）
- [x] WI8 选项字段映射实现归一（Owner: `packages/flux-renderers-form-advanced/`, `packages/flux-renderers-form/`, `packages/flux-renderers-data/`, `packages/flux-renderers-graph/` 的 design 文档; scope: 复用 WI1 裁定后做重构——收敛 4 套选项归一器（`option-normalize.ts:46,100`、`input-choice-utils.ts:45`、`tree-options.ts:25-34`、`table-row-option-state.ts:72-77`、`picker-helpers.ts:71` `mapSelectionRows` 改 `valueField→valueKey`）、picker `joinValues/extractValue/delimiter` 与 `naming-conventions.md:105` 的冲突、`useDictOptions` 丢 `code/description`、checkbox/radio-group 缺 `dict` 支持；**不新增第二套 options 协议**; Deliverable: 单一选项投影 helper + 漂移消费点迁移; deps: WI1）
- [x] WI9 命名词汇机器门禁（Owner: `docs/references/naming-conventions.md`, `docs/architecture/variant-vocabulary.md`, `docs/components/index.md`; scope: 现有三处词汇表（`naming-conventions.md:46-66,76-84,98,105,136`、`docs/components/index.md:101-295` 标准名称速查、`variant-vocabulary.md:10-70`）先**对齐到一处规范位置**，再把已规则化条目做成 lint（amis 黑名单词、肯定式布尔、ownership 模式、options 标准形状），入 `pnpm check` 聚合链前按既有 registered-red 协议登记真实基线命中（picker `joinValues/extractValue/delimiter`、tree/transfer 字段名、`optionRow.valueField`、graph `labelField`、`remark/labelRemark` 冲突、`format` vs `valueFormat` `schemas.ts:484-485`）；**不得把词表正文追加进 `flux-guide/README.md`**（已 40,361 字节，触 `flux-guide/scripts/audit.mjs:244-255` 的 40KB warn/50KB fail），发布到 `docs/references/` 新页并在 guide 加链接; Deliverable: 规范页 + 检查脚本 + 基线登记; deps: WI1, WI7）

### M3 — 元数据、可访问性与文档治理

- [x] WI10 注册表元数据扩展与完整性门禁（Owner: `docs/architecture/capability-contract-model.md`, `docs/references/renderer-interfaces.md`; scope: `RendererDefinition`（`renderer-definition-types.ts:70-118`）已有 `type/displayName/icon/category/rendererClass/rendererTraits/slots/genericSlots/unknownPropPolicy/validation/...`；**映射提案字段** `id→type`、`name→displayName`、`kind→category`、`valueKind→validation.valueKind`，只补真缺字段：`support`（平台支持等级，兼收 `platforms`）、`a11yPattern`；`inherits` **不单独设作者字段**（与 TS `BoundFieldSchemaBase`、共享 slot bundle `field-reading.tsx:22-33`、文档“继承”重复），如需则标注为派生信息；补 `displayName`/`category` 覆盖缺口（实测约 88/115、84/115）；并把既有未接线检查（`check-finite-prop-contracts`、`check-renderer-definition-fields-only` 仅在 `lint`、`check:audit-non-retained-renderer-references`）说明接线位置，新增完整性门禁（无重复 `type`、每个 definition 有 `displayName`+`category`）入 `pnpm check`; Deliverable: 字段定义 + 归属映射 + 完整性门禁; deps: WI6, WI11。注意：Renderer definition fields，`plan-first`）
- [x] WI11 逐族可访问性契约文档（Owner: `docs/testing/wcag-2.1-aa-baseline.md`, `docs/testing/focus-management-ledger.md`, `docs/references/ui-interaction-review-checklist.md`; scope: **a11y 基线与台账已存在**（PH-16 `wcag-2.1-aa-baseline.md`、PH-18 `focus-management-ledger.md`、axe 门禁 plan 781、focus ledger plan 782、`2026-08-07-0421-1` a11y 家族修复计划均已完成）——`wcag-2.1-aa-baseline.md:32` 登记的开放 gap 是“No cross-package consistency check for aria contracts”；本 WI 只补各控件族 role/键盘/焦点/播报契约文档（挂在既有 baseline 之下，不建竞争基线），并**排除** `dom-structure-audit-roadmap.md` W8 画布 a11y 既有债务与已完成计划范围；对照 `renderer-markers-and-selectors.md:77-84` 与 4 个已有 a11y 节的组件文档（`context-menu`/`carousel`/`scope-debug`/`tree`）; Deliverable: 逐族 a11y 契约文档（补 gap）；deps: 无）
- [x] WI12 控件文档模板与 `docs/components` 覆盖（Owner: `flux-guide/README.md`, `docs/components/index.md`, `docs/references/new-renderer-introduction-audit.md`; scope: 现有两套模板——`flux-guide/README.md:9,122`（一句话定位→源码→示例→Props→事件→插槽→组件方法→进阶）与 `docs/components/index.md:47-62`（12 节，含 schema 设计/风险取舍）；与提案 §16 对齐增补 **值模型/键盘与可访问性/平台适配/反例与边界** 四节（裁定三模板差异，不整段照搬）；实测：169 type → `flux-guide` 61 页（按族分组，5 个滚轮 type 共用一页是现行约定）、`docs/components` 150 个 `design.md` → **31 个 type 缺 `docs/components/<type>/design.md`**；`flux-guide/scripts/audit.mjs:1-27` 已保证注册 type 有索引行/页面，本 WI 补 `docs/components` 覆盖清查门禁; Deliverable: 模板差异裁定 + 覆盖清查门禁; deps: 无）

### M4 — 领域能力与运行时评估（人工裁定 gate，AI 不自行裁决）

- [x] WI13 领域安全能力归属裁定（Owner: `docs/architecture/security-design-requirements.md`, 各新增组件 `docs/components/<type>/design.md`; scope: 报告 §7 P2 的 `DocumentViewer`/`MediaCapture`/`SensitiveValue`/`SecureInput` 在 flux **均不存在**；既有相邻原语须引用而非重造——`input-password` `revealPassword`/`showStrength`（`schemas.ts:67-68`）、`barcode-input` 相机扫码（`scheduling-renderer-definitions-aux.ts:276`）、`ai-voice-input`（`ai-renderer-definitions-aux.ts:69`）、`input-signature`、`flux-print-core` 水印（`schemas.ts:225`）、`image-viewer`、`nop-debugger` `redaction.ts`、`L7.4` demand-gated `pdf-viewer`/Office 预览（`missing-components-and-designer-roadmap.md:177`）；按 2026-12-20 核对结论定位为**宿主注入适配器或独立领域组件**（enforcement 留在服务端、R1 不引入运行时权限字段）；先产出归属裁定（领域组件包 / 适配器接口 / 仅文档化）与 owner 文档；**本 WI 不写运行时权限实现**; Deliverable: 四能力归属裁定 + owner 文档; deps: WI4。注意：Auth/security boundaries，`ask-first`）
- [x] WI14 实时数据协议评估（Owner: `docs/architecture/api-data-source.md`, `docs/architecture/renderer-env.md`, `docs/components/data-source/design.md`; scope: `env.openSocket` 已存在（`renderer-api.ts:170-238`；装饰在 `renderer-env.ts:33,73,104`；`renderer-env.md` §3.3），`threejs I3.2` 已有 `ThreeCanvasSchema.dataSources`→openSocket 先例（`industrial-adapter.ts:38-66`），`data-source/design.md:129` 明确裁定 `ws` 低优先“当前不实现”（连接生命周期与 HTTP 请求语义不同）；本 WI 只裁定是否需要 `LiveDataSource` 协议层（快照+增量、seq/version 去重、断线重连、背压、暂停、过期）或文档化现有 `openSocket` 用法，**不新建连接层**; Deliverable: 评估结论 + 若立项则 owner 文档; deps: 无。注：移动滚轮家族（5 个注册 type：`picker-view` + 4 个 `wheel-*`，共享 `wheel-view.tsx` 内核，`wheel-picker/design.md:7-15,24-40`）已定型，不作 WI）

### M5 — 兼容、合并与企业表格契约（人工裁定 gate）

- [x] WI15 合并决策记录补全 + type 级别名通道裁定（Owner: `docs/components/amis-baseline-matrix.md`, `docs/references/flux-json-conventions.md`, `docs/architecture/release-strategy-decision.md`; scope: **不重开已裁定保留族**——`amis-baseline-matrix.md:13-20` 无未决 AMIS type、`:164-172` 日期/上传族为 `runtime`、`:233-249` 折叠规则；`date-range/design.md:6,85` 反分裂；`docs/components/index.md:404-416` 已裁 `dialog/drawer` 共享 family、`tree/input-tree/tree-select` 保持独立；`input-email/password/design.md:5,20` 为“语义特化版”。本 WI 交付：①每族引用既有裁定并补“为什么合并/为什么不合并”的决策记录（含 `docs/components/roadmap-ai.md` 拥有的 AI 族 14 型、组合优先六问 `00-catalog.md` A11 的发布门禁）；②唯一真空白是 **type 级别名通道 + codemod + 废弃策略**（`registry.ts` 无 alias，`constants.ts:63` 别名是 built-in action 名、`action-selector-validation.ts:160` 是 action-selector alias——非 type alias），须对齐 PH-13（`$schemaVersion` 保留、`migrateSchema` 草案 `flux-json-conventions.md:406-411`）与 PH-12（私有 tarball 发布 `release-strategy-decision.md`），由人工裁定是否引入; Deliverable: 决策记录 + 类型别名通道裁定材料; deps: WI9, WI10。注意：业务范围变更属人工职权）
- [x] WI16 Table 企业契约裁定（Owner: `docs/components/table/design.md`, `docs/components/crud/design.md`; scope: 报告 §7 P2 第 5 项——已有分组/聚合（`table-group-schemas.ts:17-23`、`schemas.ts:248`）、列 `fixed`（`schemas.ts:87`）、跨页选择 `keepOnPageChange`（`schemas.ts:213`）、quick-edit 草稿（`schemas.ts:245-246`）；**缺**：服务端游标分页（`schemas.ts`/`crud-schema.ts` 无 `cursor`）、列拖拽排序（`table/design.md:75` 已声明未落地，与 guide 矛盾，归 WI2 修文档）、聚合下推；**导出已裁定不做**（`table/design.md:49`）；本 WI 逐项裁定哪些补、哪些文档化为已知限制; Deliverable: 企业表格能力裁定 + owner 文档; deps: WI2）

## Framework / Platform Reuse

- **单一声明入口已存在，只扩展不重建**：`RendererDefinition`（RM 轨道 RM-0~RM-14 已 done，`capability-contract-model.md:56-92`）是每个 type 的唯一静态事实源；新元数据字段落在它身上，经 `check-renderer-definition-fields-only`、`check-schema-prop-coverage`、`check-finite-prop-contracts` 约束（**后两者接线现状须在 WI10 说明**）。
- **词汇与命名基线已存在**：`docs/references/naming-conventions.md`（§2 映射表、§3 拒绝清单含 `valueField/labelField` 等“不默认引入、需独立评估”、§4 逐类规则）、`docs/components/index.md:101-295` 标准名称速查、`docs/architecture/variant-vocabulary.md`（`variant/intent/level` + 编译器 `invalid-property-value`）；WI9 只做对齐与机器化。
- **值适配协议已存在**：`docs/architecture/value-adaptation-and-detail-field.md`（`transformInAction`/`transformOutAction`/`validateValueAction`，`:52-53` 拒绝 `parse/serialize` 命名）；`ValueShape` IR（`value-shape.ts`）是 prop 形状。
- **surface 协议已存在**：`docs/architecture/surface-owner.md`（Top Surface Rule、closed summary）与 `surface-lifecycle-callbacks.md:56,253-262`（已枚举关闭路径，缺 reason）；滚动锁双机制已由 `mobile-responsive-baseline.md:429` 记录，`useLockScroll` 实现于 `flux-renderers-mobile/src/hooks/use-lock-scroll.ts:144`。
- **数据层已统一**：`docs/architecture/api-data-source.md`（`allowSource`/`sourceStateKey`/`statusPath`）+ `flux-page-dict-loading-and-precompile.md`（`DictBean`/`dict`）+ `data-domain-owner.md`（多轴 interaction-owner）；WI1/WI2 是收口与补型。
- **可选访问性基线与台账已存在**：`docs/testing/wcag-2.1-aa-baseline.md`（PH-16 done，`:32` 留有 aria 跨包 gap）、`docs/testing/focus-management-ledger.md`（PH-18 done）、axe 门禁与 `2026-08-07-0421-1` a11y 修复计划已完成；WI11 只补逐族契约文档，不建第二基线。
- **废弃机制已存在**：`docs/skills/deprecated-feature-cleanup.md`（两条件清理）+ `docs/references/scheduling-deprecations.md`（台账模式）；WI15 复用。
- **移动滚轮家族已定型**：5 个注册 type（`picker-view` + `wheel-picker`/`wheel-date-picker`/`wheel-time-picker`/`wheel-cascader`）共享 `wheel-view.tsx` 内核（`wheel-picker/design.md:7-15,24-40`）；不新增 `WheelPicker` 类型。
- **实时通道原语已存在**：`env.openSocket`（`flux-core/src/types/renderer-api.ts:170-238`；`utils/renderer-env.ts` 装饰）；WI14 只裁定协议层。
- 复用 `node tools/plan-status.mjs --roadmap` 做结构校验；复用 `flux-guide/scripts/audit.mjs` 的“注册键必须在索引页提及”与索引覆盖规则作为文档同步门禁。

## Current Baseline（2026-12-21 核查基线）

- 已注册 `type` 169 个（`registry.list()` 逐一核对，集合相等）；日期族 7、AI 族 14、移动滚轮族 **5**（非 6）、设计器页面 13。
- 横切实现层已统一：表单值层（`FormStore` + `RuntimeFieldRegistration` + `COMMON_EVENT_FIELDS`）、选项取数（source-prop 编译管线 + `optionsSourceState` + `DictBean`）、数据（`data-source` + 作用域消费 + `env.openSocket`）、弹层（surface runtime + z-index 座位栈 + `useSurfaceFocusWrap` + 双机制滚动锁）。
- 已核实的真实缺口（本路线图范围）：选项字段映射/字典支持漂移与三轨优先级未文档化（WI1/WI8）；`syncLocation` 与 `draggable` 文档矛盾（WI2）；`onClose` 无 closeReason、滚动锁两机制未在 surface 层说明（WI3）；权限剪枝钩子已有但文档矛盾与 fail-open 未裁定（WI4）；数值精度无契约且需对账 plan 509（WI5）；值语义（`emptyValue/normalize`）无声明式元数据（WI6）；`COMMON_EVENT_FIELDS` 六事件 vs 只派发 `onChange/onBlur`（WI7）；词汇规则无 lint 且三处词表并存（WI9）；`RendererDefinition` 缺 `support`/`a11yPattern` 且 `displayName/category` 覆盖不全（WI10）；a11y 缺逐族契约文档、`wcag-2.1-aa-baseline.md:32` aria 跨包 gap 未闭（WI11）；三套控件文档模板并存 + `docs/components` 31 type 无 design.md（WI12）；领域安全四控件不存在（WI13）；`LiveDataSource` 未裁定（WI14）；type 别名通道缺失 + 合并决策记录不完整（WI15）；Table 游标分页/列拖拽/聚合下推未裁定（WI16）。
- 已核实**不是缺口 / 不再重开**：选项源不需要新 owner 文件（`api-data-source.md` 已拥有）、表格视图状态 `density`/`columnSettings.*StatePath`/`columnWidthsStatePath`/`syncLocation` 均已落地（不新增 props）、a11y 基线文档已存在（`wcag-2.1-aa-baseline.md`/`focus-management-ledger.md`）、wheel 家族 5 type + `wheel-view.tsx` 内核已定型、`env.openSocket` 已存在、`displayName/category` 为既有字段（不新造 `id/name/kind` 平行字段）、`xui:roles` 走 `beforeCompile` 钩子已存在、`testid` 命名全仓一致（提案 `testId` 为命名差异）、`when/visible/hidden` 三件套冻结 + AMIS 迁移层归一、`label`/`title` 已按渲染器元数据裁决、运行时权限字段 R1 禁止、`Chart` 现有 `chartType/series/xAxis/yAxis/legend` 已声明式（`encoding/mark/transform/scale` 级 spec 升级未裁定，不纳入本路线图）。

## 授权边界（保护区域，依 `docs/context/ai-autonomy-policy.md`）

- `packages/flux-core/src/`（编译器/scope/表达式）：`plan-first`——WI6、WI7、WI10 触及。
- Renderer definition fields：`plan-first`——WI6、WI10 触及。
- Schema/contract validation：`plan-first`——WI4、WI9、WI10 可能触及。
- Auth/security boundaries：`ask-first`——WI4、WI13 触及（只写契约/裁定文档，不动 enforcement 面）。
- `packages/ui/src/index.ts` 公共导出：`ask-first`——WI3 若需把滚动锁提升为公共导出触及。
- 各 WI 计划执行前核对上述边界；plan 拟制本身不预授权执行。

## Dependency Graph

```mermaid
flowchart LR
  WI1[WI1 选项契约对账]:::m1
  WI2[WI2 表格交互状态对账]:::m1
  WI3[WI3 closeReason + 滚动锁]:::m1
  WI4[WI4 权限剪枝对账]:::m1
  WI5[WI5 数值精度契约]:::m1
  WI6[WI6 值语义元数据]:::m1
  WI7[WI7 事件派发契约]:::m2
  WI8[WI8 选项映射重构]:::m2
  WI9[WI9 命名词汇门禁]:::m2
  WI10[WI10 注册表元数据+门禁]:::m3
  WI11[WI11 逐族 a11y 契约]:::m3
  WI12[WI12 文档模板+覆盖]:::m3
  WI13[WI13 领域安全控件裁定]:::m4
  WI14[WI14 实时数据协议评估]:::m4
  WI15[WI15 合并决策+别名通道]:::m5
  WI16[WI16 Table 企业契约裁定]:::m5
  WI1 --> WI8
  WI7 --> WI9
  WI1 --> WI9
  WI6 --> WI10
  WI11 --> WI10
  WI4 --> WI13
  WI2 --> WI16
  WI9 --> WI15
  WI10 --> WI15
  classDef m1 fill:#e8f0fe,stroke:#1a73e8
  classDef m2 fill:#e6f4ea,stroke:#188038
  classDef m3 fill:#fef7e0,stroke:#f9ab00
  classDef m4 fill:#fce8e6,stroke:#d93025
  classDef m5 fill:#f3e8fd,stroke:#8430ce
```

## Cross-Cutting

- **契约先行、行为不变**：M1 与 M3 的文档/元数据项不改渲染器行为；M2（WI7/WI8）是既有代码漂移修复，行为变化必须由计划显式声明并附回归测试；新行为只能出现在裁定通过后的独立计划（M4/M5）。
- **一事实一 owner**：每个新增契约节写进指定 owner 文档；**不得新建与既有 owner 冲突的文档**（如 `options-source.md`）；`docs/analysis/` 是依据不是 owner。
- **不重复造属性/字段**：先对照 `RendererDefinition`（`renderer-definition-types.ts:70-118`）与 `schemas.ts` 已存在 props（`density`、`*StatePath`、`columnWidthsStatePath` 等）；提案字段一律映射到既有字段后再判断是否真缺。
- **已决裁定不重开**：`amis-baseline-matrix.md` 保留/不保留行、`date-range/design.md:6`、`index.md:404-416` 收敛规则、`input-email/password` 语义特化、plan 509 `number` 值契约、PH-12/PH-13、`testid`/`when/visible/hidden`/`label`/`title` 既定结论——只能引用或在计划中显式记为 supersede + 人工裁定。
- **门禁只增不减**：WI9/WI10 新增检查入 `pnpm check` 前先登记真实基线命中（既有 registered-red 协议）；重复已有检查（`check-finite-prop-contracts`、`check-renderer-definition-fields-only`）时只做接线说明不另造替代品。
- **权限红线**：任何 WI 不得引入运行时权限判定字段或 render-and-hide（R1）；WI13 产出是归属裁定文档，不是运行时权限实现。
- **人工裁定 gate**：WI13/WI14/WI15/WI16 属业务范围/架构裁定，AI 只产出裁定材料，不自行裁决、不预设结论。
- **文件体量**：不向 `flux-guide/README.md`（40,361 字节，40KB warn/50KB fail）追加长内容；新文档按 `docs/age-guides/doc-organization.md` 落位。

## Rules

- 每个 WI 对应一份位于 `docs/plans/control-contracts/` 的计划，计划遵循 `docs/age-guides/plan-authoring-and-execution.md`，由独立执行者实施、不同独立审计者关闭。
- 只有计划通过独立关闭审计后，才能把对应 WI 的复选框改为 `[x]`；本文件不添加状态列、日期或完成标记。
- 每个 WI 关闭时同步受影响 owner 文档与 `flux-guide`（注册键提及规则经 `flux-guide audit` 校验），并按需更新 `docs/analysis/2026-12-20-widget-system/` 的裁定指针。
- 如后续需要拆分 WI，保持本文件编号稳定，先明确新 WI 的 owner、依赖和验收交付物再加入；工作项增删先报人工确认。

## Deep Audit Record

（暂无记录；按 `docs/age-guides/roadmap-authoring.md` 追加。）
