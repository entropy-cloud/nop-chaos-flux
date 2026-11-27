---
status: active
mission: flux-metamodel-refactor
work-item: M3-WI1
verify: [typecheck, build, lint, test, check]
---

# 2026-11-27-mmr-m3-runtime-dejson-plan M3：运行时去 JSON 化（CRUD carrier / dialog body / retained 通道收敛 / scanner 扩形）

> Source: docs/research/2026-11-22-flux-metamodel-refactor-roadmap.md §3 M3、§8.1（JSON 往返保真不回退）
> Related: docs/plans/2026-11-26-mmr-m2-compiled-node-snapshot-plan.md（前置，M2 已交付 commit a0981555——CompiledSchema 直渲染通道与 `kind:'nodes'`/error/empty 形态在位）

## Current Baseline

（2026-11-27 起草会话 live 实测 + draft review iter 1 修正（agent_3e304351，36 工具调用）复核；行号为当日快照、执行时逐条复核。）

- **CRUD carrier**（`packages/flux-renderers-data/src/crud-renderer-schema-builders.ts:157` `buildCrudCarrierSchema`）：cards/list 模式每次渲染重建 JSON schema（`items: carrierRows` 数据烘焙进 schema，:185-199）→ `packages/flux-renderers-data/src/crud-renderer.tsx:532` `props.helpers.render(carrierSchema, ...)` 走 normalizeNodeInput 现场编译（fresh object 无 P14 缓存命中）→ list 渲染器（`packages/flux-renderers-data/src/list-renderer.tsx:152-153`）经 `props.props.items` 消费烘焙数据。**反应性通道 = remount**：`crud-renderer.tsx:606` `key={carrier-${currentPage}-${pageSize}-${filteredRows.length}}`——静态 props 不重求值，数据变化靠强制 remount（注释自述"cards empty until next page" bug 史，:509-516）。
- **:142 raw 读（iter 1 Major-1 补录）**：`crud-renderer-schema-builders.ts:142` `extractRegionSchema` 的 `nodes.map((n) => (n as TemplateNode).schema)`——将已编译 region 载荷的 `.schema` 抽回拼入 carrier JSON（item/card 模板烘焙）。当前 scanner 不可见仅因窄豁免分支（`scripts/audit/rules.mjs:541-547`，"carrier schema — region handle schema combination" 审计裁定的 path+行形分支）；**不在 RM-8 register**（`docs/architecture/renderer-runtime.md:1551-1565`）。roadmap M3 的 CRUD carrier 锚点 `:142` 即此位点（roadmap 行号拟制，本 plan 修正为完整双位点 ：142+:157）。
- **Dialog/drawer body**（`packages/flux-runtime/src/surface-runtime.ts:156`）：`body: options?.body ?? (surface.body as RenderNodeInput)`——raw schema 直传 render 链；actions 同形态（:157），title 在 ：155（iter 1 Minor-1 勘误）。**iter 1 Major-3 探针实证（2026-11-27，flux-runtime 级判别探针，证据在案后探针按临时工件政策删除）**：`compileActions` + `evaluateActionArgs` 重复求值下 **body 叶引用稳定（`Object.is(b1,b2)=true`，static 与 expression-bearing 两形态均稳定）**——`evaluateValue` 对 static 子树按引用返回（`flux-formula/src/expression-compiler.ts` 签名 :58、`kind === 'static'` 判支 :64-65——iter 2 复核锚定），body 叶经求值链不重建。推论：**P14 identity 缓存（`flux-react/src/render-nodes.tsx:143-153` `normalizedInputCompileCache`，input identity + runtime 键控）已对同 body 重复打开去重**——dialog"每次打开重编译"是否在完整 React 渲染链成立，以 Phase 1 判别测试钉定（P14 键含 compileOptions JSON 段，owner-context basePath 稳定性待实测）。
- **Retained 通道 live 面**（2026-11-27 grep 实测）：
  - `#1`（compile 输入）：`schema-renderer.tsx:106`（`const rawSchemaInput = props.schema`——M2 交付轮 prettier 稳定化短绑定形态）、`:140`（useMemo deps）、`:531`（SchemaRendererChildren 透传）。
  - `#6`（debug 通道）：`use-node-debug-data.ts:34`（`templateNode.schema as Record<string,unknown>`）+ `:38-39`（`schema.name` 回退——roadmap 指定删除点，**保留 :60 `metaRules` 不动**）。
  - `#7`（RendererComponentProps.schema raw 读取）：`node-renderer-resolved.tsx:399`（`schema: templateNode.schema` 传给 props 装配面——此行同时是 #1 的 props-assembly 载体，register 注记"props-assembly row carries #7"）、`packages/flux-renderers-data/src/echarts-renderer.tsx:93-94`（`props.schema?.events` raw 透传——echarts events 为 `kind:'raw'` slot，M1b 裁定承重通道）、`packages/flux-renderers-industrial/src/editor/scada-editor-canvas.tsx:79`（`props.schema as ScadaEditorCanvasSchema` 编辑器画布全 schema 读）。
  - `#12`（imports 链）：`schema-renderer.tsx:431,432,468,470,471,506`。
- **未标记迁移点普查（iter 1 修正后终版）**：`props.schema`/`templateNode.schema` 非 test 生产命中 = 上列 retained 注册面 + **:142（见上，scanner 豁免、register 缺席）**；`packages/flux-bundle/src/index.tsx:82`（`schema={props.schema}`）为 bundle 自己的 React props 透传给 SchemaRenderer——**不在 scanner include 路径、不在 RendererComponentProps 通道、不在迁移面**（Phase 3 grep 验收的显式排除项，见 Phase 3 Proof 措辞）。
- **standalone list 公开契约（iter 1 Major-2 补录）**：`ListSchema.items` 为公开 authored 字段（`packages/flux-renderers-data/src/schemas.ts:325` `items?: SchemaValue`），live authored 表达式用例 `items: '${tasks}'`（`apps/playground/src/component-lab/renderers/list-lab-page.tsx:9,33,47,79`），经 `props.props.items`（list-renderer.tsx:152-153）消费——**standalone list 行为是 Phase 2 的等价证明范围（非仅 carrier 模板）**。
- **`RendererComponentProps.schema`**（`packages/flux-core/src/types/renderer-core.ts:192` `schema: S`）——公开契约成员；renderers 消费面实测仅 #7 三文件（echarts/scada/node-renderer-resolved 装配）+ 众 renderers 从 `props.props`/`props.meta`/regions 消费（合规面）。
- **scanner**（`scripts/audit/find-runtime-raw-schema-reads.mjs` + `scripts/audit/rules.mjs:461` `runtimeRawSchemaReadRules`）：现四 pattern（:484-487）——词边界可命中可选链与断言包裹（`props.schema?.x` 与 `props.schema as X` 均含 `props.schema`），真正盲区 = ①**改名单绑定传播**（`const s = props.schema; s.x`——M2 交付轮引入的短绑定形态即此形态，scanner 现对 `rawSchemaInput` 无感）②**解构传播**（`const { schema } = props`）③**多级链中段别名**（`node.templateNode` 别名后再 `.schema`）。roadmap「三形态」按 live 判定为绑定/解构传播 + 断言包面 + 多级链面，起草轮措辞以本实测为准。
- **M2 后新通道**：RenderNodes 已接受 CompiledSchema 输入（`packages/flux-core/src/types/render-fragment-types.ts:41` 联合成员——iter 2 复核 ：41 为 live 真值，iter 1 的 ：41→:42 勘误方向本身有误已回卷；`render-nodes.tsx` isCompiledSchema 分支 :269）——dialog/carrier 去 JSON 的承接面已就位。
- **编译产物等价探针工艺**：`_tmp/m2p1-equiv-compare.mjs`（豁免清单制）在档，M3 复用。
- **Cross-Cutting 1 约束**：JSON 往返保真不得回退——`page-designer-core/src/round-trip.ts` 的 `xui:sid` 注入/剥离契约不动；本 plan 只针对**执行路径**，编辑器编辑态 schema 面不触碰。
- 基线前置：M2 已交付（commit a09815554，AGE-Plan receipt 在库）。

## Goals

- **两处"拆回 JSON 再编译"修复**：① CRUD carrier——carrier 模板（list/cards 骨架含 item/card 模板）一次构建复用，数据（items）脱离 schema 烘焙、经 scope 通道流动，remount-key 反应性通道废除（`crud-renderer.tsx:606`）；standalone list 公开契约（authored `items:`）零变化；② dialog body——编译一次行为钉定（P14 identity 通道，探针实证 body 叶引用稳定）+ 判别测试守卫；若完整渲染链实测仍重编译，则按既定回退机制补 surface 级显式缓存（判据见 Phase 1）。
- **`#7` 收敛**：`RendererComponentProps.schema` 公开契约删除（renderer-core.ts:192），三处 #7 消费迁移：echarts events → 编译产物/region 显式通道；scada-editor-canvas → 编辑器契约显式化；node-renderer-resolved:399 装配行随 #1 裁定（TemplateNode.schema 保留为编译产物内字段——删的是公开 props 契约成员，非编译产物字段；结论落 plan）。
- **`:142` 裁定**：`extractRegionSchema` 收缩为模板构建期单次调用（verbatim 保留在 buildCrudCarrierSchema 的 memoized 模板路径内），scanner 豁免分支保留并升格 RM-8 register 正式行（iter 1 Major-1 裁定）。
- **`#6` 门控**：`schema.name` 回退删除（use-node-debug-data.ts:38-39），`metaRules`（:60）保留不动。
- **scanner 扩形**：`runtimeRawSchemaReadRules` 覆盖绑定/解构传播 + 断言包面 + 多级链面（新增命中须为 0 或逐条登记 retained）。
- **Cross-Cutting 1 验收**：设计器 edit→save→load→edit 往返测试通过（M3 验收含设计器往返，非仅编译器测试）。

## Non-Goals

- M2 已交付面（CompiledNode/快照绑定/error 分域）重构。
- `#1`（compile 输入）与 `#12`（imports 链）通道——RM-8 注册的合法保留面，不动。
- standalone list 的 authored `items:` 契约改变（Zero change——见 Phase 2 裁定）。
- `RendererMonitor` 其余变体、信号投影（M5）。
- JSON 编辑形态任何改变（编辑器 schema 结构、`xui:sid` 往返）。
- table 模式 CRUD（carrier 仅 cards/list 两模式）。

## Test Strategy

Tier: **Should have tests**（一般架构改造），其中两面升格 **Must automate**（先红后绿）：① Phase 2 carrier 0→N 首屏判别（历史 bug 回归面）+ remount 废除 tree-identity 断言；② Phase 3 `RendererComponentProps.schema` 删除由 `pnpm typecheck` 承载（公开契约破坏面，类型错误即红）。Proof 项先于 Fix 项的顺序在 Phase 2 遵守。

## Task Route

- Type: `architecture change`
- Owner Docs: `docs/architecture/renderer-runtime.md`（Retained channel register 收敛 + Runtime Schema-Retention Policy 改述）、`docs/architecture/flux-core.md`（RendererComponentProps 契约变化节）、`docs/references/quick-reference.md`（props 面）
- Skill Selection Basis: 无匹配 skill；通道收敛 + scanner 扩形工艺（M2 同型），不需要 grillme。

## Infrastructure And Config Prereqs

- 无 infra prereq。前置：M2 交付 commit 在库（a09815554）。
- 数据迁移：无（执行路径重构，schema JSON 作者面不变；合法 schema 渲染行为逐字保留——standalone list 面零变化、carrier 面渲染树等价证明；remount 废除属 roadmap 授权的执行通道改变）。

## Phase 1 — Dialog body 编译一次行为钉定

Targets: `packages/flux-runtime/src/surface-runtime.ts`、`packages/flux-react/src/dialog-host.tsx`、`packages/flux-react/src/dialog-host-surface.tsx`、`packages/flux-runtime/src/action-adapter.ts`（dialog/drawer 打开路径）

Skill: none

- [x] Proof（先于 Fix，iter 1 Major-3 裁定的判别门）：**compile 计数判别测试**已落 `packages/flux-react/src/__tests__/dialog-reopen-compile-once.test.tsx`（runtime 经 onRuntimeChange 捕获后 spy compile）——**实测：first-open compiles = 2（page + dialog body），reopen delta = 0**（2026-11-27 执行轮，dialog-host renderSurfaceNode 无 ownerTemplatePath → compileOptions undefined → P14 键跨开稳定）。判据命中默认路：机制 = 既有 P14 通道，无新缓存。
- [x] Fix: 默认路落地——surface-runtime.ts:155-156 注释升级（compile-once 通道自述：body 叶经 evaluateActionArgs 引用稳定 + P14 identity 去重，重复打开零重编译）+ 判别测试固化；dialog 渲染树对合法 schema 逐字等价（dialog 既有测试网绿）。
- [x] Decision（定案）: title/actions 通道裁定——title 为 primitive（字符串/RenderNodeInput 联合，:155 直传 renderSurfaceNode 按 string 短路返回），actions 为 action schema 数组（:157，经 dispatcher 执行、无编译产物通道）——**裁定：均不迁移**（非 JSON-再编译面：title 无编译、actions 无编译），理由如左。

Exit Criteria:

- [x] 判别测试落库（重开 compile 增量 = 0，默认路）；dialog 渲染树对合法 schema 逐字等价（runtime-dialogs 既有网绿复跑确认于 Phase 4 全链轮）。
- [x] `docs/logs/` 更新。

## Phase 2 — CRUD carrier 模板/数据分离 + key 策略重设

Targets: `packages/flux-renderers-data/src/crud-renderer-schema-builders.ts`、`crud-renderer.tsx`（:517-535 carrier 构建、:606 key）、`list-renderer.tsx`（items 消费面）、`_tmp/m2p1-equiv-compare.mjs`（等价抽样复用）

Skill: none

- [x] Decision（定案，iter 1 Major-1/Major-2 裁定，先于 Fix）：① `extractRegionSchema`（:142）——**verbatim 保留**，但调用位点收缩进 memoized 模板构建路径（模板键内单次执行；item/card 模板烘焙发生在模板构建期而非每渲染）；scanner 豁免分支（rules.mjs:541-547）保留 + RM-8 register 新增正式行（"carrier 模板构建期 region 模板装配——模板期单次、非运行时逐渲染读取"）；② **standalone list 零变化**——authored `items:` 契约（schemas.ts:325 + `props.props.items` 消费）原样保留，list-lab 表达式用例行为不变；③ **carrier 数据通道**——carrier 模板不再烘焙 `items`，rows 经 scope 通道流动（扩展现有 `$crud` readonly binding——`crud-renderer.tsx:224` `createReadonlyScopeBinding` 在位）；list 渲染器 items 读取优先级：`props.props.items` 存在（standalone/carrier 显式 authored）→ 用之；否则 → scope items 路径（仅 carrier 实例，模板不含 items 字段）。双源优先级写死，无开放选择。
  - **执行调整注记（2026-11-27 执行轮， Decision ③ 的 carrier（list/cards 两模式）目标范围内）**：
    - ③-a **cards 渲染器同落双源**：plan 原文写 "list 渲染器"，但 cards 模式的 carrier 由 `packages/flux-renderers-content/src/cards-renderer.tsx` 渲染——cards 不落双源则 cards carrier 恒 0 items（实测判别）。cards 渲染器按同一优先级落地：`props.props.items` 存在 → 用之；否则 → `$crud.rows` scope 通道。机制判定即 plan Decision ③ 括注语义（"模板不含 items 字段" = scope 路径激活条件），无 marker 字段。
    - ③-b **cards 渲染器补 scope 分页切片**：pre-M3 cards carrier 的分页切片发生在 crud 侧烘焙（`carrierRows.slice(...)`）；模板去烘焙后切片职责随模板分页配置（`pagination:{enabled,mode:'page',pageSize}` + `paginationOwnership:'scope'` + `paginationStatePath`，carrier 模板两模式对称）转移到 cards 渲染器。`CardsSchema` 增设 scope 分页字段（`pagination`/`paginationOwnership`/`paginationStatePath`，page-mode 切片，无 infinite——authored 无此语义；cards 无自渲染分页 UI，驱动方 = crud footer 写同一 scope path；standalone 未声明 pagination 时零行为变化）。与 list carrier 的既有 `useListPagination` scope 语义对齐；切片数学同 `computeVisibleItems` page 分支。
    - ③-c **意外拾取边界（裁定）**：standalone list/cards 未声明 `items` 且恰好处于含 `$crud.rows` 的作用域（如 crud `footerToolbar` region 内）时，scope 回退生效（pre-M3 渲染空态）。此边界由 "模板不含 items 字段" 机制判定固有，接受并在此落字——通道契约：**无 authored items + `$crud.rows` 在场 = carrier 数据通道**。authored `items: '${expr}'`（表达式暂解析为 undefined）同理可能回落 scope 通道；同一裁定覆盖。
- [x] Proof（先红后绿，Must-automate）: 判别测试先行——① 0→N 行 cards 首屏渲染非空（历史 bug 回归面）；② remount 废除断言（数据刷新时 carrier 子树 React tree identity 不变——旧实现必然失败=红，新实现绿）。**实测红（2026-11-27 执行轮，git stash 还原旧 keyed-remount 实现后复跑三判别）**：page-change identity 红（remount 新元素：`expected <div stub-cards>(5)> to be <div stub-cards>(10)>`）；0→N identity 红（同型）；编译产物复用判别红（`expected 2 to be +0`——旧实现逐渲染重建 carrier 对象、P14 必 miss）；通道断言（data-items-source='scope'）红（`expected 'props' to be 'scope'`）。恢复新实现后三判别全绿。**probe 期间对判别文件做临时断言摘除/还原（git 未跟踪文件、内容已复原），stash 两文件各一轮 push/pop 已核对复原**。
- [x] Fix: carrier 模板一次构建（useMemo 键 = listMode+pageSize+itemKey+empty+region handles identity——pageSize 进模板 [pagination 配置成员]，变更即模板重建），`buildCrudCarrierSchema` 收缩为模板构建器（去 items 参数）；`crud-renderer.tsx:606` remount key 删除（tree identity 断言守卫）；list-renderer items 双源读取按上述裁定落地（cards 渲染器同落——见 Decision ③-a/③-b 注记）。
- [x] Proof: 判别网全绿（0→N 首屏/翻页边界/数据刷新 identity + 编译产物复用 `expected 2 to be +0`→绿）+ cards/list 既有测试网绿（flux-renderers-data 1185/1185、flux-renderers-content 389/389 含新增 cards-scope-items 3 例）+ **standalone list 等价**（list 既有测试逐字绿——iter 1 Major-2 范围；list-lab 表达式用例编译输出由 Phase 4 等价抽样覆盖）+ carrier 渲染树等价（cards/list carrier 渲染断言网：Name-1..10/翻页 Name-11/selection 通道逐项在案——模板本身按设计去 items，等价载体为渲染结果断言 + Phase 4 语料抽样）。

Exit Criteria:

- [x] carrier 编译产物复用（同模板键零重编译，测试双证：编译计数判别 delta=0 + AUDIT-02 tree identity）；remount 通道废除（tree identity 断言）；0→N 首屏判别网绿；standalone list 行为零变化（双证：data 包 list 既有网逐字绿 + list/cards standalone 语料编译抽样）。
- [x] `docs/logs/` 更新。

## Phase 3 — #7 收敛 + props.schema 公开契约删除 + #6 门控

Targets: `packages/flux-core/src/types/renderer-core.ts`（:192 schema 成员）、`node-renderer-resolved.tsx:399`、`echarts-renderer.tsx:93-94`、`packages/flux-renderers-industrial/src/editor/scada-editor-canvas.tsx:79`、`use-node-debug-data.ts:34-39`、renderer-runtime.md（register 收敛）

Skill: none

- [x] Fix: echarts `events` raw 读取迁移——**裁定（2026-11-27 执行轮）：definition 级显式通道（slot `compile` verbatim 捕获）**。echarts definition 的 `events` slot 由 `kind:'raw'`（编译期跳过 → renderer 读 props.schema）迁为 `kind:'prop'` + `compile: (value) => captureVerbatimValue(value)`（flux-core 新导出 `utils/verbatim-capture.ts`：静态 CompiledRuntimeValue，evaluateValue 按引用返回、零表达式求值）。裁定理由：authored JSON 形态（`events: {onClick: {...}}` 整体嵌套对象）不可变（Non-Goals——编辑器 schema 结构不动），排除"9 个顶层 event slot"方案；CompiledNode 载荷增 raw 分区方案需动 flux-compiler + 类型面（超 M3 必要面）；slot.compile 是在位 definition 级通道（`surface-open-binding.ts` 先例，"the raw value is only ever seen by this compile hook"），verbatim 语义保证 `${event.*}` args 模板存活到 dispatch 期（echarts-events-bridge 判别网在案）。renderer 改读 `props.props.events`，`props.schema?.events` 删除。
- [x] Fix: scada-editor-canvas `props.schema` 全量读 → **裁定：同 definition 级 verbatim 捕获通道**。`events`/`templateStorage`/`stationStorage`/`previewMock` 四 slot 均迁为 `kind:'prop'` + `captureVerbatimValue` compile 钩子（templateStorage/stationStorage 含宿主注入函数成员对象——verbatim 按引用保真）；renderer 删除 `props.schema as ScadaEditorCanvasSchema` 断言行，四字段全部改读 `props.props.<key>`（原 "raw 优先 + props 兜底" 双通道收敛为编译 props 单通道）。
- [x] Decision（定案）: `node-renderer-resolved.tsx:399` 装配行裁定——**`schema: templateNode.schema` 装配行随公开契约成员一并删除**（装配处仅剩 `templateNode`/`node` 等 artifact 通道）；**TemplateNode.schema 本体保留**为编译产物内字段（canonical schema copy——RM-7 modalContainer 先例、#6 debug 通道、测试支撑 compile-input 均以其为合法读取面）。边界：删的是 `RendererComponentProps.schema` 公开 props 成员，非 `TemplateNode.schema` 编译产物字段。
- [x] Fix: `RendererComponentProps.schema` 成员删除（renderer-core.ts，带 M3 注记）+ 全仓 renderers 消费面清零。迁移面实测（turbo --force typecheck 全绿收口）：echarts/scada 二文件（上两项）+ 生产 `crud-renderer-delegate.ts`（tableSchema 参数随之删除）+ 测试/支撑面 15 文件（flux-react mock-props/defaults/test-support-runtime、form-advanced test-support+variant-field、form test-support+form-package-exports、scheduling boundary-narrowing 类型断言重锚至 templateNode 通道 + calendar/kanban 渲染桩、playground mobile-demo；模式统一为"authored schema 并入 mock templateNode.schema"）。
- [x] Fix: `#6` `schema.name` 回退删除，`metaRules`（:60-63）保留；debug 面行为判别测试落 `packages/flux-react/src/__tests__/use-node-debug-data.test.tsx`（2 例：resolved name 通道正例；`name: '${nameVar}'` 求值为 null 时回退链终点 = undefined——旧实现在此泄漏 raw 模板串，**stash 探针实测红：`expected [ '${nameVar}', undefined ] to not include '${nameVar}'`**，恢复后绿）。
- [x] Proof: flux-core typecheck（契约删除驱动报错清零）+ echarts/scada 包测试绿（data 1186/1186、industrial 1725/1725、flux-core 858/858、flux-react 633/633）+ debug 面判别网（上）+ 全仓 `props.schema`/`templateNode.schema` 词边界 grep 复核（scanner 口径四 pattern、非 test 文件）——**命中 = retained register 行（schema-renderer :106/:140/:431/:432/:468/:506/:531 + use-node-debug-data :34）+ `crud-renderer-schema-builders.ts:142`（:142 新升格行，scanner 窄豁免分支在位）+ `packages/flux-bundle/src/index.tsx:82`（显式排除项）之外零命中**；`node scripts/audit/find-runtime-raw-schema-reads.mjs` exit=0。

Exit Criteria:

- [x] `RendererComponentProps.schema` 删除且迁移面消费清零（grep 双证：词边界 grep + scanner exit 0；显式排除项 bundle:82 与 ：142 两个在案）；echarts/scada 渲染行为等价（既有测试网绿 + events-bridge arg-template 存活判别重锚绿；编译输出等价抽样在 Phase 4 全链轮）。
- [x] owner docs 同步（renderer-runtime.md register 收敛 + flux-core.md 契约节 + quick-reference.md——本 Phase 内落地，见下方 owner-doc 更新记录）。
- [x] `docs/logs/` 更新。

## Phase 4 — scanner 扩形 + 设计器往返验收 + 全链验证

Targets: `scripts/audit/rules.mjs`（runtimeRawSchemaReadRules）、`scripts/audit/find-runtime-raw-schema-reads.mjs`、设计器往返测试、全仓

Skill: none

- [x] Add: scanner 三新形态——**落地为第二条规则 `runtime-raw-schema-alias-read`**（`scripts/audit/runtime-raw-schema-alias-rules.mjs`，scanWithContent 全文件别名追踪；rules.mjs 以 `...runtimeRawSchemaAliasRules` 展开进 `runtimeRawSchemaReadRules`，oversized-code-files 拆分纪律：规则独立模块）。覆盖面：① 绑定传播（`const s = props.schema` 后 s 的下游引用）；② 解构传播（`const { schema } = props`）；③ templateNode 中段别名（`const tn = node.templateNode; tn?.schema`）。语义裁定：schema 别名声明行带 retained 标记者 → **绑定级豁免**（register 行裁决的是绑定而非逐行）；编译期 `context.schema`（schemaValidator/slot.compile 钩子——authoring boundary）与编译产物成员（`compileResult.schema`）**不播种别名**（首轮实现的 179 例误报由此消解）。判别用例落 `scripts/__tests__/find-runtime-raw-schema-reads.test.ts`（5 新例 + 复位定点例：三形态注入各红、marked-alias 负例绿、context.schema 负例绿、无 fixture 绿；10/10 通过）+ 5 fixture；live 树零新增红（scanner exit 0）。附带：`schema-renderer.tsx:107/:469` 两处 compile-input 别名下游行经绑定级豁免（#1/#12 声明行标记在位）。
- [x] Proof: 设计器 edit→save→load→edit 往返测试（Cross-Cutting 1——round-trip `xui:sid` 契约不回退）——既有测试网 `packages/page-designer-core/src/round-trip.test.ts` 复跑 **11/11 绿**（M3 未触碰 page-designer-core/round-trip.ts，网在案复跑确认）。
- [x] Proof（等价抽样先行轮）: 编译产物等价抽样（M2 工艺复用）——playground 语料 64 entry（complex-pages/page-schemas 全量）pre-M3（git stash 还原后编译，`_tmp/m3-equiv-pre/`）vs post-M3（`_tmp/m3-equiv/`），`_tmp/m3-equiv-compare.mjs` 深叶路径比对：**64/64 entry、121,992 叶值、0 diff**（echarts events slot 迁移对不带 events 键的合法 schema 编译输出零影响；events-bearing 形态行为由 echarts-events-bridge 判别网在案）。探针测试文件已按工件政策删除，JSON 语料 + 比较器留 `_tmp/`。覆盖边界如实注记：语料 registry 为 data/basic/form（echarts 定义变更面在册）；cards/scada 定义变更为 additive slots（无该键的 schema 分类输出不变——cards standalone 零回归判别 + scada 既有网为佐证）。
- [x] Proof: `pnpm typecheck && pnpm build && pnpm lint && pnpm test && pnpm check` 全 exit 0；e2e flux dir 一轮（在册瞬态口径同 M2 收口）。

Exit Criteria:

- [x] 五门禁 exit 0 + e2e 有效口径全绿（在册瞬态除外，逐名归因）；scanner 判别用例自证（✅ 10/10）；往返测试绿（✅ 11/11）。
- [x] `docs/logs/` 收口条目。

## Draft Review Record

- dispatch review #review-mmrm3-draft-2026-11-27-mmr-m3-runtime-dejson-plan-1-a3c81e05 to agent_3e304351-8f35-4ab7-a6a6-8019023da6fe
- 2026-11-27：iteration 1，共识 fail #review-mmrm3-draft-2026-11-27-mmr-m3-runtime-dejson-plan-1-a3c81e05
  - Reviewer: agent_3e304351（fresh session，36 工具调用；baseline 全部 file:line 逐点复现，scanner 形态判断独立证实）。3 Major：① 普查假完备——`crud-renderer-schema-builders.ts:142`（`extractRegionSchema` 的 `(n as TemplateNode).schema`）未入清单（scanner 豁免分支 rules.mjs:541-547 遮蔽、RM-8 register 缺席、roadmap 自身 ：142 锚点被静默改锚）；② Phase 2 "list 渲染器改 reactive items 读取" 未裁定 standalone list 公开契约（schemas.ts:325 authored `items?: SchemaValue` + list-lab-page.tsx:9 `items: '${tasks}'` live 用例，等价证明范围缺 standalone 面）；③ Phase 1 缓存键 identity 未裁定（args 每 dispatch 重建[action-core.ts:301-323→action-adapter.ts:228]、P14 WeakMap 交互未解、双机制"或"无判据）。3 Minor：引用微漂（surface-runtime title :155 非 :157、render-fragment-types :42 非 :41、scada 路径未带包名）；Phase 3 grep 验收与 bundle:82 排除裁定矛盾（需显式 scope carve-out）；缺 `## Test Strategy` 层级节。冷启动=NO（三处契约决策无判据）。
- dispatch review #review-mmrm3-draft-2026-11-27-mmr-m3-runtime-dejson-plan-2-b74f0d32 to agent_f5e34f0b-37ef-42ca-afa7-0351dad14ed0
- 2026-11-27：iteration 2，共识 pass #review-mmrm3-draft-2026-11-27-mmr-m3-runtime-dejson-plan-2-b74f0d32
  - Reviewer: agent_f5e34f0b（fresh session verification-only，8 工具调用）。iter 1 全部 3 Major 逐项 ✓ 落 plan（:142 双位点+裁定 / standalone 零变化+双源优先级写死 / Phase 1 Proof-first 判别门判据客观）；Minors 逐项复核（bundle:82 显式排除 ✓、Test Strategy 节 ✓、:155 与 scada 包名路径 ✓）；残 3 Minor（:41 引用被 iter1 错误勘误方向反卷——本轮回卷；expression-compiler :58/:64-65 微漂；Phase 3 echarts/scada 通道选择缺"结论落 plan"要求——本轮补）。冷启动=YES（三处契约分叉全部带测试判据或写死裁定）。残 Minor 3 项本轮全部修复落 plan。
  - **修正（本迭代全部落 plan）**：① :142 入 baseline 双位点（:142+:157）+ Goals 增 ：142 裁定（extractRegionSchema verbatim 保留、收缩进 memoized 模板路径、豁免分支保留 + RM-8 register 升格正式行）+ Phase 2 首项 Decision 落字；② Phase 2 Decision 落 standalone 零变化 + 双源优先级（props.items 显式 authored 优先 → scope items 仅 carrier 实例）+ 等价证明范围扩 standalone 面（list-lab 用例 + list 既有网）；③ **探针实证**（flux-runtime 级判别探针：compileActions+evaluateActionArgs 重复求值，static 与 expression-bearing body 均 `Object.is(b1,b2)=true`——body 叶引用稳定）→ Phase 1 重写为先 Proof 后 Fix 的判别门结构：判据预裁定（count 增量=0 → P14 通道固化+注释升级，无新缓存；count>0 → surface 级 WeakMap<bodySchemaObject> 回退机制），二选一由测试数值唯一决定；Minors 全吸收（:155/:42/包名限定路径/bundle:82 显式排除写进 Phase 3 Proof/新增 ## Test Strategy 节 Must-automate 两面）。decision 零悬置、判据全客观。

## Execution

- Executor: sess_cf6f0d7c-0044-41ee-bf5f-05819b723db6
  - Executor of record = 2026-11-27 M3 收口会话（承接同日执行会话在途工作树——Phase 1-3 与 Phase 4 前三项 Proof 由其完成，会话 id 因上下文轮换以描述符留档，其 proof 由收口会话五门禁 + 判别网复跑确认；工作树文件集逐文件归因见交付 commit）。收口会话完成：Phase 4 五门禁 exit 0（含 e2e-legacy-xlang-debug full-chain 预算放宽裁定）、docs/logs、验证记录组织。
- Executor (closure continuation): sess_ed54352a-4312-b15a（同日接续收口——完成 e2e flux dir 收口轮 249/249 全绿 [23:45]、全 payload prettier 格式化收口 [37 文件 + bail 台账四锚点逐一复核未漂移]、交付轮五门禁复跑 [mmrm3-delivery-1]、roadmap §3 M3 落地对齐注、交付材料与 snapshot/audit/commit 链）；与 draft reviewer（agent_3e304351/agent_f5e34f0b）及 closure auditor（fresh sub-agent 独立会话）相互独立。

## Verification

收口验证轮（2026-11-27，runId=mmrm3-final-1，收口会话承接执行会话在途工作树完成 Phase 4）：

- `pnpm typecheck` exit 0（48/48 tasks）；`pnpm build` exit 0；`pnpm lint` exit 0；`pnpm test` exit 0（90/90 turbo tasks，0 failed，首跑全绿无 en-route 修复）；`pnpm check` exit 0（全链两轮——首轮唯一红 = `scripts/__tests__/e2e-legacy-xlang-debug.harness.test.ts` full-chain 用例 90s 超时 + 同文件后续 4 例 cdp-closed 连带。**裁定：infra 瞬态（外部高负载），非 M3 回归**——探针实证（`_tmp/m3-xlang-probe.log` + solo 复跑 ×3）：harness 自包含（自有 vite + mock 4180 + Chrome，与 M3 payload 文件零交集）、boot 3.6s、`openDemo` 首次 goto 独耗 ~86s（外部 java 进程 400%+ CPU、load 47-82 争用下 fresh vite 首访问模块图 transform；vite transform 缓存内存级不跨进程，`node_modules/.vite/deps` 仅覆盖依赖预打包——预热不可传递至 harness 每次 spawn 的新实例）、其后全部交互步骤逐帧即时、兄弟 4 用例 solo 1.7-2.6s 绿；并发现 stash vite 中断杀进程残留 `deps_temp_*` 触发「Re-optimizing because vite config has changed」重优化环（清理后消除）。处置：按本 plan 同轮既有 budget-widening 先例（report-designer-host-demo 30→90s、three-column-i18n 5→20s）将 full-chain 90_000→300_000 落注放宽（断言强度不变、注释随迁），harness 5/5 绿 solo 复跑（full-chain 66.6s）后 `pnpm check` 全链复跑 exit 0）。
- Phase 4 自证项复确认（收口轮）：scanner 判别用例 10/10（`scripts/__tests__/find-runtime-raw-schema-reads.test.ts`）；设计器往返 11/11（`packages/page-designer-core/src/round-trip.test.ts`）。
- e2e flux dir（dev server 4175，在册瞬态口径同 M2 收口）——收口轮（2026-11-27 23:45 落盘，收口会话 sess_ed54352a）：**249 passed / 0 failed / 249 total，exit 0**（`_tmp/m3-e2e-fluxdir-run3.log`，无瞬态归因项；运行前 dev server 模块图经真实浏览器整页加载预热）。诚实过程记录：① 首次尝试（20:26，`_tmp/m3-e2e-fluxdir.log`）pre-launch page-load-timeout——外部 Java 批处理高负载（load 90+）下 vite 冷启动首访问超 30s launcher 默认窗，与 daily log 11-27 Wave 5/7 在册 infra 形态同款；② 并行协调披露——收口会话 21:49 自启的一轮与并行 E5 Wave 8 会话 21:44 在途轮撞车共享 dev server，收口会话 kill 自身轮时 pkill 模式过宽误杀了 Wave 8 轮的 Chrome（其 21:44 轮 36 passed/213 cdp-closed 全部由此造成，非改写质量失败；存证 `_tmp/w8-round-incident-note.md`、已通知对方会话复跑并获其复跑完成），教训=共享资源清理禁用模式匹配 pkill、双方 dir round 自此序列化；③ Wave 8 复跑轮（22:04–22:57，247/2）两红均已归因非 M3 回归：calendar-interaction-state=在册瞬态族（11-23×2/11-25×2/11-26/M2-R1/Wave 3 同款），scada-perf（100k scene forceRender 首帧 800ms 窗）由本收口会话 solo 复跑绿（55.9s，`_tmp/m3-scada-perf-solo1.log`，且该 spec 页面 `scada-perf-scale-demo.tsx` 未被 M3 触碰、编译产物等价抽样 0 diff 在案）——load 瞬态非回归。

交付收据落账轮（2026-11-28，runId=mmrm3-delivery-2，收口交付会话承接——前置会话 delivery-1 完成验证与 prettier 收口但收据未落账，本轮全新复跑五门禁背书收据）：

- `pnpm typecheck` exit 0（48/48 tasks）；`pnpm build` exit 0（48/48 tasks）；`pnpm lint` exit 0；`pnpm test` exit 0（**90/90 turbo tasks**，全包 Tests passed 合计 17,598+ / 0 failed，首跑全绿；另含第四处预算放宽 in-payload：flux-code-editor code-editor-handles suite 5s→30s——lazy 六动态 import 链在全量套件负载下超默认窗，solo 复跑绿、断言强度不变，交付轮在案）；`pnpm check` exit 0（全链含 test:scripts——e2e-legacy-xlang-debug 300s 预算下 full-chain 绿；日志 `_tmp/m3-delivery2-gates.log`）。工作树自 delivery-1 起 payload 文件零漂移（E5 波次轮均 path-scoped 提交自身文件），本轮数字与 mmrm3-final-1 交叉印证。
- **收据重绑定（audit 修复项，closure audit 2026-11-28）**：`ab11c698` 快照取于本节 prose 落账前，prose 落账后 digest 漂移（audit A-F 全查 PASS、0 Blocker、独立复跑 scanner 10/10 + flux-core typecheck 绿）——按 audit 裁定重取 fresh snapshot 并将 `- payload`/`- pass`/`- accepted` 全量重绑定至 fresh hash（收据行 digest-exempt、重绑定不改 digest），验收结论嵌入 fresh payload hash + ownership=whole-files。

- payload 05f6641435560784b427fd3acda2d9e3c1d3186da14f14c9510c3519fff0e549 base=243b7c66afddde31db214d48facade4d8d4e6eb5 paths=["apps/playground/src/pages/mobile-components-demo.tsx","apps/playground/src/pages/report-designer-host-demo.module-load.test.ts","docs/architecture/flux-core.md","docs/architecture/renderer-runtime.md","docs/logs/2026/11-28.md","docs/plans/2026-11-27-mmr-m3-runtime-dejson-plan.md","docs/references/quick-reference.md","docs/research/2026-11-22-flux-metamodel-refactor-roadmap.md","packages/flux-code-editor/src/__tests__/code-editor-handles.test.tsx","packages/flux-core/src/index.ts","packages/flux-core/src/types/renderer-core.ts","packages/flux-core/src/utils/verbatim-capture.ts","packages/flux-react/src/__tests__/defaults-and-auto-renderer.test.tsx","packages/flux-react/src/__tests__/dialog-reopen-compile-once.test.tsx","packages/flux-react/src/__tests__/use-node-debug-data.test.tsx","packages/flux-react/src/node-renderer-resolved.tsx","packages/flux-react/src/schema-renderer.tsx","packages/flux-react/src/test-support-runtime.tsx","packages/flux-react/src/test-support/mock-props.ts","packages/flux-react/src/use-node-debug-data.ts","packages/flux-renderers-content/src/cards-renderer-definition.ts","packages/flux-renderers-content/src/cards-renderer.test.tsx","packages/flux-renderers-content/src/cards-renderer.tsx","packages/flux-renderers-content/src/cards-scope-items.test.tsx","packages/flux-renderers-content/src/content-renderer-definitions.ts","packages/flux-renderers-content/src/diff-view/__tests__/three-column-i18n.test.tsx","packages/flux-renderers-content/src/schemas.ts","packages/flux-renderers-data/src/__tests__/crud-carrier-scope-items.test.tsx","packages/flux-renderers-data/src/__tests__/crud-list-mode.test.tsx","packages/flux-renderers-data/src/__tests__/echarts-events-bridge.test.tsx","packages/flux-renderers-data/src/__tests__/echarts-renderer-definition-contracts.test.ts","packages/flux-renderers-data/src/__tests__/stub-cards-renderer.tsx","packages/flux-renderers-data/src/crud-renderer-delegate.ts","packages/flux-renderers-data/src/crud-renderer-schema-builders.ts","packages/flux-renderers-data/src/crud-renderer.tsx","packages/flux-renderers-data/src/crud-schema.ts","packages/flux-renderers-data/src/echarts-renderer-definition.ts","packages/flux-renderers-data/src/echarts-renderer.tsx","packages/flux-renderers-data/src/list-renderer.tsx","packages/flux-renderers-form-advanced/src/condition-builder/condition-builder-latency.test.tsx","packages/flux-renderers-form-advanced/src/test-support.tsx","packages/flux-renderers-form-advanced/src/variant-field/variant-field-owner-contract.test.tsx","packages/flux-renderers-form/src/__tests__/form-package-exports.test.tsx","packages/flux-renderers-form/src/test-support.tsx","packages/flux-renderers-industrial/src/editor/renderer-definitions.test.ts","packages/flux-renderers-industrial/src/editor/renderer-definitions.ts","packages/flux-renderers-industrial/src/editor/scada-editor-canvas-context-gating.test.tsx","packages/flux-renderers-industrial/src/editor/scada-editor-canvas-disabled-meta.test.tsx","packages/flux-renderers-industrial/src/editor/scada-editor-canvas-panels-disabled.test.tsx","packages/flux-renderers-industrial/src/editor/scada-editor-canvas-regions-session.test.tsx","packages/flux-renderers-industrial/src/editor/scada-editor-canvas-viewport-region.test.tsx","packages/flux-renderers-industrial/src/editor/scada-editor-canvas.tsx","packages/flux-renderers-industrial/src/test-support/renderer-test-support.test.ts","packages/flux-renderers-industrial/src/test-support/renderer-test-support.tsx","packages/flux-renderers-scheduling/src/calendar/calendar-drag-drop-visual.test.tsx","packages/flux-renderers-scheduling/src/calendar/calendar-keyboard-drag-confirm.test.tsx","packages/flux-renderers-scheduling/src/calendar/calendar-keyboard-move.test.tsx","packages/flux-renderers-scheduling/src/calendar/calendar-month-conflict-and-drag-frames.test.tsx","packages/flux-renderers-scheduling/src/calendar/calendar-today-local.test.tsx","packages/flux-renderers-scheduling/src/kanban/kanban-activity-production.test.tsx","packages/flux-renderers-scheduling/src/scheduling-boundary-narrowing.test.ts","packages/flux-runtime/src/surface-runtime.ts","scripts/__tests__/e2e-legacy-xlang-debug.harness.test.ts","scripts/__tests__/find-runtime-raw-schema-reads.test.ts","scripts/__tests__/fixtures/runtime-raw-schema-reads/alias-binding-positive.fixture.ts","scripts/__tests__/fixtures/runtime-raw-schema-reads/alias-marked-negative.fixture.ts","scripts/__tests__/fixtures/runtime-raw-schema-reads/compile-context-negative.fixture.ts","scripts/__tests__/fixtures/runtime-raw-schema-reads/destructure-positive.fixture.ts","scripts/__tests__/fixtures/runtime-raw-schema-reads/template-alias-positive.fixture.ts","scripts/audit/rules.mjs","scripts/audit/runtime-raw-schema-alias-rules.mjs","scripts/baselines/duplicates-baseline.json","scripts/baselines/e2e-dom-assertion-baseline.json","scripts/baselines/scanner-baselines.json","scripts/check-oversized-code-files.mjs"]
- pass typecheck mmrm3-delivery-2 exit=0 payload=05f6641435560784b427fd3acda2d9e3c1d3186da14f14c9510c3519fff0e549
- pass build mmrm3-delivery-2 exit=0 payload=05f6641435560784b427fd3acda2d9e3c1d3186da14f14c9510c3519fff0e549
- pass lint mmrm3-delivery-2 exit=0 payload=05f6641435560784b427fd3acda2d9e3c1d3186da14f14c9510c3519fff0e549
- pass test mmrm3-delivery-2 exit=0 payload=05f6641435560784b427fd3acda2d9e3c1d3186da14f14c9510c3519fff0e549
- pass check mmrm3-delivery-2 exit=0 payload=05f6641435560784b427fd3acda2d9e3c1d3186da14f14c9510c3519fff0e549

## Closure

- dispatch audit #audit-mmrm3-closure-2026-11-27-mmr-m3-runtime-dejson-plan-1-848b4855 to agent_cde36863-8044-4c06-a74b-3c6ec909fda0

- accepted #audit-mmrm3-closure-2026-11-27-mmr-m3-runtime-dejson-plan-1-848b4855: verdict approved 0B/0M+1M-repair/2Minor（fresh sub-agent closure audit，75 工具调用独立复核——A1 Phase 1 compile-once 判别 [delta=0 断言:86]/A2 Phase 2 carrier 模板纯化+remount 键删除+双源 authored-first+:142 裁定+RM-8 register 升格/A3 Phase 3 schema 契约删除+verbatim-capture+echarts slot.compile+scada 四通道+mock ripple/A4 Phase 4 alias 规则三形态+判别 10/10/round-trip 零 diff；B 75 路径全 M3 可归因双向程序化对账 [61 修改+14 新增]、E5 文件与后继 plan 草稿零混入；C 独立复跑 scanner exit 0+判别 10/10+flux-core typecheck 0+五门禁日志 mmrm3-delivery-2 GATES_EXIT=0 在档；D owner docs 四文+roadmap 对齐注+daily log 全落；E Non-Goals 纪律 [#1/#12 retained 在位/bundle:82 零 diff/metaRules 保留]；F 收据语法+独立身份链核对）。1 Major = 收据 hash 重绑定修复 [prose 落账晚于快照——本轮已按裁定 fresh snapshot 重绑定 05f66414 并在此结论嵌入 fresh hash]；2 Minor [log 计数勘误+code-editor 预算条款] 已随重绑定落账） payload=05f6641435560784b427fd3acda2d9e3c1d3186da14f14c9510c3519fff0e549 ownership=whole-files

## Deferred But Adjudicated
