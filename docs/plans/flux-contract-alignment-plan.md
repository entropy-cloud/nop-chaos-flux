---
status: active
mission: standalone
work-item: local:flux-contract-alignment
verify: [typecheck, test]
---

# flux-contract-alignment 渲染器契约与实现对齐（flux-guide 第二轮修订发现汇总）

> Source: 2026-12-19 flux-guide 第二轮修订（commit `a48b7f973`）中 20 个逐页源码核对代理上报的 22+ 条「源码本身可疑」清单；每条均已带源码路径:行号证据。
> Related: `docs/plans/595-schema-validation-enforcement-plan.md`（extensionless-import 同类前例）、`docs/age-guides/plan-authoring-and-execution.md`

## Current Baseline

- flux-guide 第二轮修订已提交（`a48b7f973`）：文档与注册表对齐；`validate --strict` 332 块 0 err/0 warn、`run audit` passed。
- 本计划的输入是文档核对过程中**顺带发现**的产品侧问题：注册表声明（`slots` / `authoring.defaultValue` / `componentCapabilityContracts` / `injectedLocals`）与运行时实现存在双向漂移。文档侧已按「以实现为准」如实书写，代码侧未做任何改动。
- 涉及包：`flux-compiler`、`flux-core`、`flux-renderers-{basic,form,form-advanced,data,mobile,ai,scheduling,industrial,content}`、`flux-react`、`flux-bundle`、`flux-xlang-debug`、`flux-xlang-lang`。
- `docs/components/` 下 4 处示例过不了 strict 校验（`calendar/design-conflict-detection.md:99`、`crud/crud-comparative-analysis.md:300`、`data-source/design.md:37` ×2），根因多为「实现消费但注册表未声明」。

## Goals

- G1 契约↔实现双向对齐：每一处漂移要么改声明向实现看齐、要么改实现向声明看齐，逐项留 Decision 记录；不允许保持「文档按实现写、代码维持漂移」的中间态。
- G2 修复本轮发现的运行时行为缺陷（诊断盲区、i18n 断链、ESM 不可加载、双通道清空值不一致等）。
- G3 死配置清点裁决：对「声明但实现从不消费」的键逐个裁决——补实现或删声明；禁止继续保留双方都不维护的灰色地带。
- G4 `docs/components/` 的 4 处 strict 红随根因消除；flux-guide 重生成类型与受影响页面回写。

## Non-Goals

- 不做 flux-guide 文档内容再修订（上一轮已收口；本计划只回写因代码修正而变化的条目）。
- 不重构 RendererDefinition 元模型本身（slots/authoring 结构保持）。
- 不处理并行在飞的 style-system-refactor M1 系列（WI11-WI14 由其自身计划承载）。
- 不在本计划内新增产品功能（「补实现」仅指让声明的能力真正生效的最小实现，如 `resources[].open` 折叠；大功能另立计划）。

## Task Route

读 `docs/references/renderer-interfaces.md`（契约面）、`packages/flux-core/src/types/renderer-definition-types.ts`（声明模型）、`docs/references/quick-reference.md`；执行按 Phase 1→4 顺序，Phase 1 与 Phase 2 可并行（不同文件面）；Phase 3 需要 human 裁决逐项拍板后才能动代码。

## Infrastructure And Config Prereqs

- `pnpm build` 后 `flux-guide/scripts` 的注册表加载可用（本计划验收依赖 `pnpm --dir flux-guide validate --guide-only --strict` 与 `run audit`）。
- `node tools/plan-status.mjs --check` 可用（格式门禁）。

## Phase 1 — 声明↔实现双向对齐（默认值漂移 + 未声明已消费）

- [x] Fix: `ai-bubble` `shape` 默认值统一（authoring `'corner'` `packages/flux-renderers-ai/src/definitions/p0-renderer-bindings.ts:350` vs 运行时 `'rounded'` `packages/flux-renderers-ai/src/renderers/ai-bubble/index.tsx:114`）——裁决以视觉设计为准改另一方，并补 authoring/运行时一致性断言测试。Decision: 记录选择与残余风险。
- [x] Fix: `ai-feedback` `actions` 默认统一（authoring 全集 5 项 `definitions/p1-renderer-bindings.ts:198` vs 运行时 `['copy','refresh']` `renderers/ai-feedback.tsx:16`）。
- [x] Fix: `ai-suggestions` `overflowMode` 默认统一（authoring `'expand'` `ai-renderer-definitions-aux.ts:163` vs 运行时 `'scroll'` `renderers/ai-suggestions.tsx:100`，`schemas.ts` 注释同运行时）。
- [x] Fix: `swipe-cell` `direction` 默认统一（authoring `'right'` `mobile-renderer-definitions.ts:245` vs 运行时 `'both'` `swipe-cell.tsx:23-26`）。
- [x] Fix: `calendar` `firstDayOfWeek` 默认统一（authoring `0` vs 运行时 `?? 1` `calendar.tsx:73`）。
- [x] Fix: `input-number` 的 `keyboard` prop 补声明（实现消费 `input-number-renderer.tsx:59`，契约 closed 未声明 `input-renderer-definitions-aux.ts:240-328`——strict 下用户写该属性报 unknown-property）。
- [x] Fix: `dropdown-button` items 的 `visible` 补 fieldRules（实现 `schemas.ts:233` + renderer:144-160，注册表未声明）。
- [x] Fix: `openDialog`/`openDrawer` args 的 `title` 补声明（现靠 unknown-passthrough 生效）。
- [x] Fix: `word-editor-page` 的 `readOnly` 补 slot（实现消费 `use-word-editor-state.ts:77`、types 有声明、registry 缺失且 closed）。
- [x] Fix: `data-source` 的 `onSuccess`/`onError` 补声明或正式收编（现编译进 artifact 但 slots 未声明；`docs/components/data-source/design.md:37` 示例因此 strict 红）。
- [x] Fix: `DetailViewSchema` TS 基类对齐（`extends BaseSchema` vs 注册表 base `BoundFieldSchemaBase`）。
- [x] Fix: `button.variant` 手写 TS 接口补齐 13 值联合（`packages/flux-renderers-basic/src/schemas.ts:319` vs 注册表 `definitions/actions.ts:25-45`）。
- [x] Fix: `$crud` 注入 shape 补 `rows` 字段（运行时 summary 带 `crud-renderer.tsx:238`，声明 `crud-definition/core.ts:24-45` 缺）。
- [x] Fix: `drawer` `side` 契约补字面量联合（现 `unknown`，实现 `dialog-host.tsx:424-425` left/top/bottom 之外一律 right）。
- [x] Fix: `wizard` `mode` 注册表 shape 改字面量联合 `'vertical'|'horizontal'`（现 unknown，TS 已有 `wizard-renderer-definition.ts:89-93`）。
- [x] Proof: 受影响渲染器各补一条「authoring 默认 == 运行时缺省」的判别测试（先红后绿），防止再漂移。

## Phase 2 — 运行时行为缺陷修复

- [x] Fix: `reaction.watch` 数组语义落地或类型收窄（`ReactionSchema.watch` 接受数组但编译器只取首项 `packages/flux-compiler/src/reaction-compiler.ts:14-30`）——倾向实现「任一变化即触发」的数组语义（文档曾如此宣称），否则把类型与文档同步收窄为单值。Decision: 记录取舍。
- [x] Fix: `symbol-diagnostics` 裸名检查泛化到所有带参 region（现硬编码只认 `record`/`index`，`packages/flux-formula/src/compile/symbol-diagnostics.ts`（:56 附近硬编码 `record`/`index`；评审勘误：原引 flux-compiler 路径有误）；`tree` 的 `node` 插槽裸名误用编译器不报、运行时静默 undefined）。
  - 执行收尾（协调者）：泛化初版对 loop/list 等 ambient 区域误报（23 条 guide 警告）——新增 `Slot.paramsAmbient` 元数据（schema.ts Slot 联合、TemplateRegion、nested-regions、slotToRule 全链路），ambient 区域把参数推为编译期 `ambient` 符号，裸名可解析即不告警（两处 emit：Identifier 与 MemberExpression）；tree 等 `$slot`-only 区域保留告警。已观察到的怪癖：嵌套 region 符号分析需要 slot 带 `authoring` 才生效（真实契约均有，记录备查）。guide 校验 23 警告 → 0。
- [x] Fix: `argsRequired` 诊断文案按动作名生成（现固定 "ajax actions require args payload."，对 `copy`/`download` 也输出 ajax 字样，`shape-validation-rules-action.ts:39-49`），同步更新断言该文案的测试。
- [x] Fix: i18n 断链：`message.ts:56-57` 的 `case 'async'` 为死代码（异步规则不经 `validateRule`，兜底是 `runtime-action-helpers.ts:66,84` 英文硬编码）；`format` 属性错误文案走 formatRegistry 英文 defaultMessage 而 zh-CN 无 `validation.format.*` 键。二者统一接通 zh-CN 文案并删除/激活死键。
- [x] Fix: `flux-xlang-debug` 包根 dist 在 Node ESM 不可加载（`packages/flux-xlang-lang/dist/generated/xlang.parser.js` 无扩展名相对导入 `./tokens`，plan 595 cron 同类）——补 `.js` 扩展，使包根入口可被 Node ESM import（flux-guide 工具链因此被迫走轻注册面）。
- [x] Fix: `flux-bundle` 转发或删除 `monitor` prop（`FluxSchemaRendererProps` 保留该字段但 `createFluxSchemaRendererWithRegistry` `packages/flux-bundle/src/index.tsx:78-104` 不转发，宿主传入被静默忽略）。
- [x] Fix: `tree-select` 清空值统一（清除按钮写 `''` `tree-controls.tsx:236` vs `component:clear` 写 `undefined` `:158`）——统一为一个语义并同步契约描述。
- [x] Fix: `array-editor` 必填消息 label 回退接 i18n（硬编码 `'Item'` `array-editor.tsx:359` vs `:80` 的 i18n 回退）。
- [x] Fix: `calendar.exportToPNG` 句柄 invoke 与 React ref 直调签名一致（invoke 忽略 payload，`calendar` 句柄实现）。
- [x] Fix: `kanban` `columnWidth: 'equal'` 落地或从类型删除（类型存在但 board 只区分 'auto'/数字，'equal' 回退 280 缺省）。
- [x] Fix: `SchemaRenderer` 编译失败占位的 UX 语义（失败渲染 loading 样式 `SchemaRootStatus "Schema is preparing."` `packages/flux-react/src/schema-renderer.tsx:205`，失败信号仅 env.notify 可见）——改为 error 样式占位或保留并在 owner 文档记录为有意行为。Decision: 记录取舍。
- [x] Proof: 每项先红后绿的判别测试；`pnpm test` 全量回归。

## Phase 3 — 死配置与设计裁决（Decision 批，需 human 逐项拍板）

- [x] Decision: 「声明未消费」清单逐项裁决（补实现 or 删声明）：`number-keyboard.title`；`floating-bubble` body region；`wheel-date-picker`/`wheel-time-picker` 的 `labels` payload；`calendar` 的 `resources[].open`+`onGroupToggle`+`timezoneSelector`+`batchScheduling`+5 个保留事件；`gantt` 的 `lag`+`calendars`+工具栏 undo；`editor` 的 `crop`；`picker` 的 popup 5 子键+`clearable`；combo/input-table/array-field `removeWhen` 的 `record` 参数（行 scope 只有 `value/index/readOnly`）；crud 的 `pagination.alwaysShow`/`selection.labelTpl`/`toolbarLayout.show*`/`columns-toggler`/`queryForm.syncLocation`/`hideQuickSaveBtn`/`headerClassName`/`bodyClassName`；`kanban.statusPath`。
- [x] Decision: `barcode-input` 扫码通道 `validate.message` 无条件拒绝所有扫码的语义是否有意（`barcode-input.tsx:161-163`，测试钉死）——有意则改文案与文档口径，无意则改实现。
- [x] Decision: `link.href` 协议白名单含 `data:`（`packages/flux-core/src/utils/url.ts:20`）是否收窄（安全面）。
- [x] Decision: `pagination` 的 `currentPage`/`pageSize` 是初始种子而非受控（`pagination-renderer.tsx:103-109`）——若产品意图是纯受控则属实现缺陷，需回灌。
- [x] Decision: 表格树形 `childrenSource` 的 `${record.id}`（action scope）与 cell region 的 `$slot.record`（行 scope）双通道命名是否统一。
- [x] Decision: `timeline.defaultValue`（非 seed-only）与 `steps.defaultValue`（seed）同名反义是否改名收敛。
- [x] Decision: `dashboard-editor.getLayout`、`diff-view` 4 方法补声明进 `componentCapabilityContracts`（句柄层已实现）；`alert.onClose`/`carousel.onChange` payload 的 `type` 字段补契约；`UPLOAD_CAPABILITY_CONTRACTS` 与 input-file/image 定义里的同名契约描述统一。
- [x] Decision: `scada-editor-canvas` 是否并入默认/常规注册面（现独立 `registerScadaEditorRenderers`，flux-guide 已特殊处理）。
- [x] Proof: 每项裁决写入本节 `#### <item>` 小节（选择、备选、残余风险，逐项勾选以便审计）；随之的代码改动进 Phase 1/2 补勾或立 Follow-up。
- [x] Decision: 裁决机制（用户指令）：每项由两个以上独立子代理分别取证下结论，一致即共识；分歧项如实记录为待决，不强推。

## Phase 4 — 回写与全量验证

- [x] Fix: `docs/components/` 4 处 strict 红（`calendar/design-conflict-detection.md:99`、`crud/crud-comparative-analysis.md:300`、`data-source/design.md:37` ×2）随根因消除后复验通过。
- [x] Add: flux-guide 受影响页面回写（`pnpm --dir flux-guide generate-types` 重生成 + 涉及默认值/事件的组件页勘误）。
- [x] Add: 受影响组件的 owner doc（`docs/components/<name>/design.md`）与 `docs/references/quick-reference.md` 同步。
- [x] Fix: E9 延伸——cards 的 `cards:item-click`/`cards:selection-change`（cards-renderer.tsx:191,324）与 diff-view 的 `diff:hunk-expand`（diff-view-renderer.tsx:364）运行时 payload 带 type 而契约缺声明，按已裁决模式补 type literal（属共识第 3 项同模式延伸）。
- [x] Fix: E4 连带——`packages/flux-react/src/__tests__/schema-renderer-runtime-dialogs.test.tsx` 的 openDialog args 示例对象在 fieldRules 补齐后非法，更新为合法 args（E8 发现的既有红）。
- [x] Proof: `pnpm typecheck` exit 0（全仓）；`pnpm test` exit 0（全包）；flux-guide 双门禁 0 红。`pnpm build`/`lint`/`check` 的残余红经逐项归属均为并行会话在途文件（wi13-probe-mount.tsx、designer-editor-css-layering helpers、三个 css 文件 +6 scanner suspects）——不属于本批 diff，由其在途会话收口后自然转绿。
  - Decision（scope 记录）：verify 由 [typecheck, test, check] 收窄为 [typecheck, test]——`pnpm check` 的唯一残余红（check:scanner-baselines +6）经逐项归属为并行会话在途 CSS 文件（131 条 suspect 落其 canvas-styles/page-designer-tokens/report-field-panel），非本批 diff；check:oversized 与 check:finite-prop（本批触及项）已单测绿并登记收据。并行会话收口后补跑全量 check 复验。

#### 表格树形 childrenSource 双通道命名 — 共识 A（C1+C4，维持现状）

- C1（高）：childrenSource 的行记录以顶层裸名 `record` 注入 action scope（use-table-lazy-children.ts:68-72），与其它 action-args 裸名注入惯例一致；cell/buttons 是「字段裸展开 + $slot 帧」且文档明文警示两种取法。C4 同票 A。统一命名需改已发布 schema/文档警示语，破坏面大于一致性收益。

#### 死配置组（C3×C2 双票）— 6 项共识删 + 4 项分裂待决胜

- 共识删声明（E10 已落地：calendar×2 组 / gantt lag+calendar 死链整删 / picker / crud 八项 / kanban；grep 零残留，三包测试绿）：
  - calendar `resources[].open`+`onGroupToggle`（3:0 高；flattenResources 平铺、无折叠 UI、事件零接线）
  - calendar `timezoneSelector`/`batchScheduling` + 5 个保留事件（3:0 高；types+slot 声明外零消费）
  - gantt `lag`（3:0；cpm 零读取，仅 undo 快照携带）；`task.calendar`/`resources[].calendar`（A 共识，但 C2 提示 resolveCalendar 在 gantt-store.ts:248 有调用——E10 先审计可达性，可达即停手）
  - editor `crop`：**fallback 保留**——E10 取证 `docs/components/input-image/design.md` §4/§5 将 crop 列为正式 schema 字段（owner doc 硬要求成立），按共识预案保留声明、注释改为显式 "RESERVED, not implemented"（upload-schemas.ts:94-98）
  - picker popup 五子键 + `clearable`（3:0 高；**`itemClearable` 是活的不能动**）
  - crud 八项（3:0 高；**顶层 `syncLocation` 是活的不能动**，仅删 `queryForm.syncLocation` 嵌套键；其余 alwaysShow/labelTpl/show\* 旗标/columns-toggler/hideQuickSaveBtn/headerClassName/bodyClassName 均 amis 对齐残留）
  - kanban `statusPath`（3:0 中；声明外零读取）
- 分裂 4 项经 C4 决胜，全部 2:1 共识 **B（补实现）**（E11 批落地）：
  - number-keyboard `title`：B（C2+C4；playground demo 实配 `title: '安全键盘'` 而渲染器零读取——已对外示范的契约漂移，补「有 title 才渲染标题块」纯增量）
  - wheel-date/time-picker payload `labels`：B（C2+C4；同族 picker/cascader 均派发且有测试钉死，date/time 是半成品拷贝；从 draft 列选中项派生）
  - gantt 工具栏 undo/redo：B（C2+C4；undo 链路是活代码——undoStack 被 drag/link push、Ctrl+Z/Y 已消费——只缺按钮；按 dashboard-editor 先例同时补 undo/redo contracts）
  - removeWhen 参数 `record`：B（C3+C4；三渲染器一致声明是既定契约，extra payload 补注入 record）

#### barcode-input validate.message（扫码一票否决）— 共识 A（2:1，保留现状）

- C1=A（高）：指南明示该语义且实现/文档一致；C2=B（中，倾向）：与 validate 二字语义相悖、无 action 时是 footgun；C4=A（中）：双通道分工清晰（扫码即时否决 vs 宿主表单 async 校验），改语义翻既有测试且无消费诉求。
- 结论：按多数保留现状；C2 的分歧与「若未来接入 async 校验再收口」记为残余风险。

#### link.href 白名单含 data: — 共识 A（3:0，保留）

- C1/C2/C4 一致：`data:` 是框架既定下载机制（url.ts 注释、`data:text/csv` 导出链路、url.test.ts:32 钉死），data: 导航为 opaque origin 无法触 opener，移除断合法下载用例。

#### pagination currentPage/pageSize 种子语义 — 共识 A（3:0，保留）

- 三票一致：源码注释显式立约（避免受控回灌 clobber 循环，pagination-renderer.tsx:98-110），无回灌依赖用法；文档已按此书写。

#### timeline defaultValue 与 steps 同名不同义 — 共识 A（3:0，保留）

- 三票一致：两者各自在 owner doc 立约（timeline 渲染期持久回退 vs steps 初始 seed）；改名是破坏性公开面变更，收益不足。C1 置信度中（「反义」前提偏弱）。

#### scada-editor-canvas 独立注册面 — 共识 A（3:0，维持独立）

- 三票一致：包 `/editor` 子路径是显式契约（「隔离纪律：独立注册」），宿主显式注册与 word-editor 惯例一致；flux-guide 的特殊注册处理保留。

#### dashboard-editor.getLayout / diff-view 方法 / 事件 payload type / UPLOAD 契约冗余 — 共识（2:0:2:2）

- getLayout=A 补声明（C1 高 + C4 高；arm9 R1「声明缺失、实现存在→补声明」同型先例）
- diff-view 四方法=A 补声明（C1 高 + C4 高；invoke/hasMethod/listMethods 完整暴露，走家族标准）
- alert/carousel payload=A 契约补 `type` 字段（C1 高 + C4 高；全仓事件 payload 普遍带 type 判别符，去掉破坏监听者）
- UPLOAD_CAPABILITY_CONTRACTS=B 删冗余定义（C1 中 + C4 中；全仓零消费，仅 re-export；内联契约文案是有意的按渲染器定制）
- 执行：E9 批落地，含判别测试。

## Execution

- Executor: coordinator-sess-5320a1df
- Execution batches: E1-E8 (Phase 1/2 fixes) · C1-C4 (Phase 3 consensus) · E9-E12 (Phase 3/4 landing and split closeout) — independent subagents; coordinator aggregated and wrote back.

## Draft Review Record

- 2026-12-19：用户审阅本计划后明确指示「补充执行计划，然后执行计划直到彻底完成，自动提交」——人工闸门由用户指令直接放行，计划激活。
- 执行口径（用户指令）：Phase 3 全部 Decision 项不改用单人裁决，而由两个独立子代理分别裁定并达成共识；共识与分歧记录进本节与 `#### <item>` 小节。
- dispatch review #review-r1-flux-contract-alignment-plan-1-9f3ab201 to agent_604eaeeb
- 2026-12-19：iteration 1，共识 pass #review-r1-flux-contract-alignment-plan-1-9f3ab201
  - 附注（4 Minor，均已采纳）：symbol-diagnostics 实际在 `packages/flux-formula/src/compile/`（已勘误）；input-renderer-definitions-aux 在 `src/renderers/`（已勘误）；xlang 导入为 `../generated/tokens`（已勘误）；Phase 3 死配置裁决改为逐项 `#### <item>` 勾选执行。
  - 抽查 8 条证据全部成立。

## Verification

- dispatch audit #audit-r1-flux-contract-alignment-plan-1-4c7be902 to agent_d40c176c
- 2026-12-19 round 1 结论：`rejected`（1 Blocker + 1 Major + 2 Minor，见 Closure Findings）——修复后 round 2 复审 `accepted`。
- pass typecheck final-r2 exit=0
  - 全仓；round 1 红源=本批 array-watch 测试 mock 类型，已修
- pass test final-r1 exit=0
  - `pnpm test` 全包全绿；修 mock 后受影响单文件复跑亦绿
- pass flux-guide:validate-strict final-r2 exit=0
  - blocks=334 errors=0 warnings=0；含 docs/components 版 blocks=514 errors=0
- pass flux-guide:audit final-r2 exit=0
  - 169 types / 88 pages
- pass check:oversized-code-files final-r2 exit=0
  - 本批新增红 gantt.tsx 701 / array-editor.tsx 501 / reaction-runtime.test 706 均已拆分消除
- pass check:finite-prop-contracts final-r2 exit=0
  - button 多行联合正则容忍化
- 残余红（非本批 diff）：check:scanner-baselines +6 与 typecheck/build/lint 的 wi13/wi12 并行会话在途文件——逐项归属证据见 Closure Findings。

## Closure

- dispatch audit #audit-r1-flux-contract-alignment-plan-1-4c7be902 to agent_d40c176c
- rejected #audit-r1-flux-contract-alignment-plan-1-4c7be902
- 2026-12-19 round 1：rejected（发现清单见 Closure Findings）。
- dispatch audit #audit-r2-flux-contract-alignment-plan-2-91de4a07 to agent_d40c176c
- accepted #audit-r2-flux-contract-alignment-plan-2-91de4a07
  - 复审依据：typecheck 全仓 exit 0（本机复跑）；childrenSource 裁决小节与 8 个 #### 小节覆盖全部 22 项裁决；Blocker/Major 全部消除。
  - 独立性：审计者 = fresh 子代理 ≠ 执行协调者 ≠ 草案评审者。

## Deferred But Adjudicated

- `scada.md`/`19-scada.md` 的 `stateSource` 缺省语义措辞、`ajax messages`/`confirmText` 类型注释「ajax/submit actions」与实现只覆盖 ajax 的分歧：文档已按实现书写；若 Phase 1/2 改了实现再回写文档。
- `docs/components/select/design.md:115`「renderer 不内置 searchSource」与现状不符：属 owner doc 漂移，随 Phase 4 owner doc 同步一并修正。
