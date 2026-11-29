---
status: active
mission: flux-metamodel-refactor
work-item: M4-WI2
verify: [typecheck, build, lint, test, check]
---

# 2026-11-28-mmr-m4b-context-convergence-plan M4b：NodeRendererResolved context 订阅收敛（profiler 判据）

> Source: docs/research/2026-11-22-flux-metamodel-refactor-roadmap.md §3 M4b（"NodeRendererResolved 的 8 context 收敛不是机械改动——合并成一个聚合 provider 会改变所有子树的订阅粒度。移至 M4b，退出判据为 profiler 曲线（非 bail 台账）"）、§7 拒绝清单 #20
> Related: docs/plans/2026-11-27-mmr-m4-react19-mechanical-plan.md（前置 M4-WI1，须先交付——node-renderer-resolved.tsx 的裸 memo 裁定面 ：54 与 bail 位点 ：63 同文件，强制排序后交叠归 moot）；M5（perf 基准合同独立成 plan，不在本 plan）

## Current Baseline

（2026-11-28 拟制会话 live 实测 + iter1 独立审查（agent_ee203cad，21 行 live 复现表）修正；**M4-WI1 交付后、本 plan 开工前必须逐项重取**——M4 Phase 4 对 node-renderer-resolved.tsx:54 裸 memo 的裁定直接改变本文件位点与包装形态。行号为拟制时点快照。）

- **消费侧 8 个 hook 订阅**（`packages/flux-react/src/node-renderer-resolved.tsx:64-71`）：`useRendererRuntimeContext()`（runtime-context-hooks.ts:5）、`useRenderInstancePath()`（context-hooks.ts:38）、`useContext(ClassAliasesContext)`（contexts.ts:51）、`useCurrentForm()` + `useCurrentValidationScope()`（`packages/flux-react/src/hooks/use-form-hooks.ts:36`/:40——后者派生链内直读 ValidationContext(:41) + FormContext(经 useCurrentForm, :42) + PageContext(:43)，故实际 useContext 挂钩数 = 10 > 8）、`useCurrentPage()`（context-hooks.ts:43 读取行；声明 :42）、`useCurrentSurfaceRuntime()`（声明 :46）、`useCurrentPickerRuntime()`（声明 :50）。锚点口径 = 声明行，M4 交付后重取时统一复核。
- **通道分型（iter1 B-1 裁定，覆盖拟制稿的错误分桶）**：
  - **真页面生命周期稳定通道（聚合候选）**：runtime / form / page / surfaceRuntime / pickerRuntime——value 为 runtime 对象引用，provider 在页面/surface/dialog 边界提供，交互期 identity 不变。
  - **深度作用域通道（禁止并入页面级聚合）**：`instancePath`——RenderInstancePathContext.Provider 在 render-nodes.tsx（拟制时点 :576/:615 两处 opening site）按**子节点边界逐深度提供不同 path 值**，消费侧派生 `instanceStateKey`→`nodeState`（节点运行态身份，:73-79）；`classAliases`——merge/shadow 链（消费侧 :66 读 parent + :132 读 `node.classAliasesPlan` → :135-141 `mergeClassAliases` → :498 重新 provide）。两者聚合错位会**静默破坏嵌套节点运行态身份与 alias shadowing**——不进页面级聚合桶；若未来在 per-node 边界聚合，必须合并父聚合值并覆盖本深度成员（本 plan 不做该聚合，约束落字防误读）。
  - **validationScope**：语义上唯一有交互期变更可能的通道，是否入聚合以 Phase 1 变更时机实测裁定（倾向独立保留）。
- **Provider 侧计数（opening-site 域，M4 改写 `<Ctx value>` 后重取）**：schema-renderer.tsx **8**、render-nodes.tsx **2**、dialog-host-surface.tsx **5**（iter1 M-2 勘误——拟制稿 6/4/4 在任何计数域下均不成立）。per-node 侧 `NodeRendererProviders`（node-renderer-providers.tsx:32-116——iter2 N-2 勘误）= providerPlan 三位（actionScope/componentRegistry/classAliases，条件包裹 :44-83）+ **无条件尾栈 4 provider**（NodeMeta :94/ImportFrame :107/ComponentRegistry :108/Scope :109——iter1 m-3：fiber 计数口径必须含尾栈）。
- **bail 位点**：node-renderer-resolved.tsx 携带 `'use no memo'`（拟制时点 :63，react-compiler-bail-ledger 4 行注册集之一）+ 裸 `memo(`（:54，M4 Phase 4 裁定面）。
- **profiler 承载面（iter1 M-1 勘误——仓库已有 per-commit/batch metrics 通道，非空白）**：`apps/playground/src/pages/performance-table/runtime.tsx` 已有 `<Profiler id="performance-table-page" onRender={handleProfilerRender}>`（元素本体 iter2 N-3 锚 :229-259，**未 dev-gate**——现状如实记录）+ `measurement.ts` 全套（RenderMetrics：commitCount/totalActualDuration/avg/max/commitRevision :8-18；`summarizeBatchRun`：steps/commitsDelta/totalCommitMs + scheduling/quiescence 分项 :22-46——P8 标注已内建；`waitForMetricQuiescence` :50——iter2 N-1 归属勘误）+ `diagnostics.ts`（snapshotProfiler :143/diffProfiler :153）。**缺**：per-interaction 括号粒度（固定交互脚本的分段计时）与 NodeRendererResolved 实例/fiber 计数。注：React `<Profiler>` onRender 的 interactions 元数据自 React 18 起 tracing 移除恒为空集——分段计一律用固定脚本括号（begin/end 标记），不依赖 interactions。
- **perf 约束基线**：`docs/architecture/performance-design-requirements.md`——边界原则 3 "Subscription granularity over broad invalidation"（:38-42；注意是边界原则、非强制要求 P3——iter1 m-6 措辞）、Recommended Patterns "Split contexts/stores by change frequency"（:121）、React 19 约定 before/after profile（:131）、P8（:90-94）、P9（:96-99）。
- 前置：M4-WI1 交付 commit 在库（AGE-Plan receipt）。

## Goals

- **以 profiler 曲线为唯一退出判据**的 context 订阅收敛：聚合**真页面稳定通道**（候选 5：runtime/form/page/surfaceRuntime/pickerRuntime；validationScope 按实测裁定），降低每节点 context 消费者注册数与（若证据支持）per-node provider fiber 数；**不得粗化任何子树的订阅粒度**（拒绝清单 #20——聚合后任何子树的 re-render 集合必须是原集合的子集，由三重判别网承载，见 Phase 2 Proof）。
- profiler before/after 落字：同一基准页（performance-table，**Extend 既有 measurement/diagnostics 通道**——不在同页叠加第二个 `<Profiler>`）、同一 Playwright 程序化交互脚本（Must-automate，非手工——iter1 m-4）、before 数据记 `docs/logs/`，after 复测达标（无回归 + 收敛指标可观测）即收口。
- bail 台账终态复核：node-renderer-resolved 位点的 `'use no memo'` 若因收敛后可编译而消除，须先过判别网再删台账行（台账只减不增语义不变）；若不可消除，行重锚如实记录。

## Non-Goals

- Zustand store 语义、scope 订阅通道（`useScopeSelector`）、NodeMetaContext（per-node meta——语义边界，不动）。
- instancePath / classAliases 深度作用域通道的聚合（B-1 裁定排除——仅保留现状；per-node 边界聚合属未来独立裁定，约束已落 baseline）。
- M5（collectDependencies/表达式缓存/信号投影）与 M5-prereq 基准合同（p95/帧率/订阅者数三指标——本 plan 的 profiler 面仅服务 M4b 自身判据，不充当 M5 基准）。
- `<Activity>`/`useOptimistic`/`useActionState`（拒绝清单 #10/#11）。
- NodeRendererProviders 的 providerPlan 机制本身重构与尾栈 4 provider 的消除（iter1 m-3 仅要求计入口径；尾栈语义边界不动）。
- 手写 memo 归零（拒绝清单 #13）。
- `renderer-runtime.md` 体积治理（iter1 m-7 informational——文档超 40KB 指导线属 M6 文档对齐范围）。

## Test Strategy

Tier: **Should have tests**（性能收敛 + 行为等价），其中升格 **Must automate**：① Phase 2 聚合 identity 同步判别（先红后绿，含三重不粗化判据——见 Phase 2 Proof）；② Phase 1/3 profiler 捕获与基准数字（Playwright 程序化驱动 + `docs/logs/` + plan 双记录）。Proof 项先于 Fix 项顺序在 Phase 1→2 遵守（先记 before 曲线再改代码）。

## Task Route

- Type: `architecture change`（context 订阅拓扑收敛，行为等价由判别网 + 既有测试网承载）
- Owner Docs: `docs/architecture/renderer-runtime.md`（React 集成约定 context 面改述）、`docs/architecture/performance-design-requirements.md`（"Split contexts by change frequency" 模式落地注记）
- Skill Selection Basis: 无匹配 skill；profiler 驱动收敛（M0/M4 同型工艺），不需要 grillme。

## Infrastructure And Config Prereqs

- 无 infra prereq。前置：M4-WI1 交付 commit 在库。
- 数据迁移：无（React context 拓扑收敛，schema/编辑器面零触碰；§8.1 往返保真不受影响）。

## Phase 1 — profiler 基线（before 曲线）

Targets: `apps/playground/src/pages/performance-table/`（既有 runtime.tsx `<Profiler>` :229 + measurement.ts + diagnostics.ts 通道的**扩展**，非新建同页第二 Profiler）

Skill: none

- [x] Add: **Extend** 既有 measurement/diagnostics 通道——① per-interaction 括号粒度（固定脚本 begin/end 分段，`import.meta.env.DEV` 门控；生产构建零代码进入，P9 default-safe；既有未 gate 的 `<Profiler>` 维持现状并在本节记录 gate 归置裁定：不动，其成本已被既有页面接受）；② NodeRendererResolved 实例计数 + per-node provider fiber 计数（口径 = providerPlan 条件包裹 + 无条件尾栈 4，iter1 m-3）。
  - 落地：`convergence-profile.ts`（fiber/provider 采样 + bracket profiling，prior session 在途工件收编）+ `convergence-profile-install.ts`（`useConvergenceProfiler(metricsRef)`，`import.meta.env.DEV` 门控动态 import，catch 带 `cause:` 结构化失败路径）挂入 `performance-table-page.tsx`（+2 行；页面 683 行维持 <700 红线，提取 hook 模块属 oversized 红线预防）。**gate 归置裁定：既有 `<Profiler id="performance-table-page">`（runtime.tsx:229-259，未 dev-gate）维持现状不动**——其成本已被既有页面接受，本 plan 不扩大其门控面。
  - **驱动器勘误（iter1 m-4 落地形态）**：E3 引擎替换后仓库程序化 e2e 载体为 flux-test-server CDP 驱动（Playwright 已退役，`tests/e2e/flux/performance-table.flux-spec.ts` 文件头可证）；固定交互脚本经 `_tmp/mmr-m4b-profile-probe.mjs`（一次性探针，`launchBrowser()` + `page.evaluate(awaitPromise)`）程序化驱动 `window.__NOP_PERF_CONVERGENCE__`——同一脚本 before/after 复用，非手工。口径：`?diagnostics=1` 档（scope-write 需 page runtime 通道，diagnostics 场景附带的 array-form 属固定脚本环境的一部分，before/after 同环境）。
- [x] Proof: **Playwright 程序化**驱动固定交互脚本（表格过滤输入 ×20、scope 变更 ×10、翻页 ×5——与页面既有 batch 通道口径对齐），捕获 per-interaction 分段 render duration / render count / 实例与 fiber 计数；before 曲线三组数字落 `docs/logs/` + 本 plan 本节（时口径 = `<Profiler>` duration 累计，不含调度等待——P8 标注义务遵守）。
  - **before 曲线（2026-11-28，3 连跑取最小值口径；每跑附 1-min load snapshot；run-to-run ±2% 内）**：

    | bracket（steps）      | commits | totalCommitMs（run1/2/3 → min）       | nrr 实例（前→后） | tracked provider fibers（前→后） |
    | --------------------- | ------- | ------------------------------------- | ----------------- | -------------------------------- |
    | filter-input（×20）   | 81      | 2188.6 / 2149.5 / 2144.7 → **2144.7** | 834→819           | 2008→1954                        |
    | scope-write（×10）    | 26      | 55.2 / 54.2 / 49.0 → **49.0**         | 834→834           | 2008→2008                        |
    | pagination-next（×5） | 20      | 637.8 / 657.6 / 658.5 → **637.8**     | 834→819           | 2008→1954                        |

    load snapshots：run1 32.6 / run2 37.7 / run3 33.9（16 核机；外部 Java 负载段，同日全天空闲窗口不可得——三连跑 ±2% 稳定性实证本档负载下数字可用；after 曲线同协议同负载带并如实落 load 对照）。时口径 = `<Profiler>` onRender actualDuration 累计（commit time）；scheduling/quiescence 分项在 bracket JSON 中另列、不混入 commit 时（P8）。

  - **rest 采样 fiber 计数表（口径 = 11 tracked context 的 provider fiber；run1/2/3 完全一致）**：NRR 实例 **834**；runtime 1 provider/1 value；page 1/1；surfaceRuntime 1/1；pickerRuntime **0/0**（本页无 picker 挂载）；form **13/13**（per-form 边界，flux-renderers-form form.tsx:617）；validationScope **13/13**（schema-renderer root + form-advanced 复合域边界）；actionScope 1/1；componentRegistry **656/2**（per-node 尾栈）；nodeMeta **654/654**（per-node）；scope **668/82**（per-node 尾栈）。合计 2008 = 页面级 4 + per-node 尾栈面 1978（componentRegistry+nodeMeta+scope）+ form/validation 域 26。

- [x] Proof: 通道变更时机实测——对 runtime/form/page/surfaceRuntime/pickerRuntime/validationScope 六通道逐个触发 identity 变更，记录受影响 re-render 节点规模（钉定"聚合不粗化"判定基线 + validationScope 归属裁定的输入）。
  - **六通道变更时机表（3 brackets × 3 runs 全量）**：六通道（runtime/form/page/surfaceRuntime/pickerRuntime/validationScope）在全部 bracket 中 provider value identity **零变化**（addedValueIds=0/removedValueIds=0/identityChanged=false × 9 组）。结论：稳态交互期六通道 identity 均不变——"真页面稳定通道"分型在交互期成立；identity 变更只发生在 mount/remount（mode 切换等全量重建路径）。受影响 re-render 规模钉定：scope-write（最外科交互）26 commits/~50ms、pagination 20 commits/~638ms、filter 81 commits/~2145ms 为各通道联动 re-render 规模的基线参照。
  - **provider 拓扑 live 复核（Phase 2 聚合归属的硬输入）**：runtime/page/surfaceRuntime = **纯页面级单点 provider**（schema-renderer.tsx:185/:189/:191；surface 在 dialog-host-surface.tsx:66 于 dialog 边界重 provide）；form = **per-form 边界**（form.tsx:617，本页实测 13 处）；pickerRuntime = **per-picker 边界**（picker-renderer.tsx:518，content 子树）；validationScope = 页面/dialog/form-advanced 复合域三级（schema-renderer:190 + dialog-host-surface:67 + input-table-row/array-field/object-field/combo/detail-surface/value-input 六处 renderer 域）。

Exit Criteria:

- [x] before 曲线落库（三组交互 × duration/count/fiber 数字）；六通道变更时机表落 plan。
- [x] `docs/logs/` 更新。

### Phase 1 裁定（落字，Phase 2 输入）

- **validationScope 归属：不并入聚合（granular 保留）**。变更时机实测（identity 零变化）满足入聚合一阶条件，但 provider 拓扑复核否决：validationScope 存在 6 处 form-advanced renderer 域 provider（页面级摊平会把 array-field/object-field 等子树内 NRR 的 validation owner 错配到页面级——与 B-1 同类的静默语义破坏，且这些位点在 plan target 文件集之外）。与拟制倾向（独立保留）一致，证据从"变更时机"升格为"拓扑 + 时机"双重。
- **form / pickerRuntime：不并入聚合（granular 保留）**。live 拓扑：form provider 在 per-form 边界（form.tsx:617）、picker provider 在 per-picker content 边界（picker-renderer.tsx:518）——均非页面/surface 边界，页面级聚合无值可装（页面边界处恒 undefined），且它们的语义是"最近边界"而非"页面值"。两通道对 NRR 的 granular 读取保留（helpers.form/helpers.picker 最近边界语义不变）。
- **聚合成员终集：runtime / page / surfaceRuntime 三成员**（纯页面级 + dialog 边界重 provide 且 dialog-host-surface 在 target 文件集内，layered merge 可承载）。消费侧 10 次注册收敛为 6 次（aggregate 1 + Form 1 + Validation 1 + Picker 1 + instancePath 1 + classAliases 1）。
- **providerPlan 三通道裁定（Decision 前置输入）**：per-node 尾栈面 fiber 实测 1978（componentRegistry 656 + nodeMeta 654 + scope 668）——静态 mount 面大，但交互期无热点证据（scope-write 全 bracket 仅 ~50ms/26 commits；fiber 数为静态计数非交互耗时），且 plan Non-Goals 已排除尾栈 4 provider 消除。**裁定：三通道维持独立 provider、不合并 per-node 复合 provider**（避免无证据的拓扑翻搅；fiber 口径已按 iter1 m-3 落表供未来再裁定）。

## Phase 2 — 聚合设计落地（三重不粗化判别先行）

Targets: `packages/flux-react/src/contexts.ts`（聚合 context 定义）、`packages/flux-react/src/context-hooks.ts`、`node-renderer-resolved.tsx`（消费面收敛）、provider 侧三文件（schema-renderer/render-nodes/dialog-host-surface——聚合值装配；iter1 M-2 opening-site 计数 8/2/5 为装配面）、`packages/flux-react/src/__tests__/ambient-context-convergence.test.tsx`（判别网）

Skill: none

- [x] Proof（先红后绿，Must-automate）: **三重不粗化判别网**（落 `packages/flux-react/src/__tests__/ambient-context-convergence.test.tsx`）——① identity 同步：六候选通道逐一变异（含 validationScope，按 Phase 1 裁定归属），聚合 context 值同步更新且消费组件 re-render；② 无关成员不变式：仅订阅原 granular 单通道的消费者（如只读 `useCurrentPage` 的组件，含共享 hook 面不被实现改指聚合的守护用例）在**无关聚合成员**变更时零 re-render；③ 聚合 identity 稳定：provider 重渲染但全部成员 identity 不变时聚合值 identity 保持（防上游无关渲染引发聚合重建→全消费者粗化）；④ **嵌套链值等价**（iter1 B-1）：≥2 层嵌套实例树中 instancePath/classAliases 深度值在收敛前后逐层等价（守护深度作用域通道不被聚合错位）。先红（聚合未实现判别无对象）后绿。
  - **红证据（聚合实现前实测）**：①②③ 红（`red-first: PageAmbientProvider/usePageAmbientContexts not implemented yet`）+ ④⑤ 绿（嵌套链等价/保留通道最近边界语义的 before 基线先行落网）——红跑记录 3 failed / 2 passed。判别网①②③经动态 import 取聚合面（实现缺席时精准红、④⑤照常执行），单文件承载红绿两态证据。
  - **绿证据（聚合实现后实测）**：5/5 全绿——① 三成员变异逐一同步；② memo 边界的 PageContext-only 消费者在 surfaceRuntime 成员变更时零 re-render（不粗化核心判据）；③ 同成员三连重渲染聚合 value 引用不变 + memo 消费者零 re-render（无 compiler 的 unit transform 面亦稳定——provider 的 useMemo 是判别网③承载的承重 memo，非 by-default 手写 memo，见 Fix 裁定）；④ 两级 depth 链 instancePath 逐帧等价 + classAliases 三级 shadowing 等价；⑤ validationScope/picker 边界内外最近值判别（guard 保留 granular 通道）。
- [x] Fix: 真页面稳定通道聚合为单一 ambient context（value 为复合对象，各成员原 identity 保持；validationScope 按 Phase 1 实测裁定——倾向独立保留）。消费侧 `NodeRendererResolved` 的页面稳定通道读取收敛为聚合单读 + 独立保留通道；instancePath/classAliases 读取原样保留（深度作用域）。
  - **落地**：`PageAmbientContextsValue`/`PageAmbientContext`（contexts.ts）+ `PageAmbientProvider`（新模块 page-ambient-provider.tsx，layered merge：成员 = 本层 override ?? 父聚合成员）+ `usePageAmbientContexts()`（context-hooks.ts）。消费侧 node-renderer-resolved.tsx:63-88 重写：聚合单读（runtime/page/surfaceRuntime）+ 保留通道 granular 读（FormContext / ValidationContext / PickerRuntimeContext / instancePath / classAliases）——**每节点 context 注册 10 → 6**（原 8 hook + useCurrentValidationScope 派生链内 2 隐式读；runtime 缺失时保持同文案 throw）。validationScope 派生逻辑抽 `deriveValidationScope`（use-form-hooks.ts，granular hook 与聚合消费者共用，杜绝漂移）。
  - **成员归属终裁（Phase 1 拓扑证据链）**：runtime/page/surfaceRuntime 入聚合（纯页面级 + dialog 边界在 target 文件集内可 layered）；form/pickerRuntime/validationScope 出聚合（provider 在 renderer-node 边界：form.tsx:617 / picker-renderer.tsx:518 / form-advanced 六处复合域——页面级摊平会静默错配最近边界语义，与 B-1 同类风险；validationScope 拟制"倾向独立保留"升格为拓扑+时机双重证据裁定）。
- [x] Decision（定案）: per-node providerPlan 三通道（actionScope/componentRegistry/classAliases）归属——classAliases 为深度作用域（B-1），不并入页面聚合；actionScope/componentRegistry 为真 per-node 语义，保留独立 provider。三通道在 NodeRendererProviders 中是否合并为单 per-node 复合 provider，以 Phase 1 fiber 计数证据裁定（仅当 fiber 数在基准中实测为热点才动，避免无证据的拓扑翻搅）；结论落本节。
  - **定案：不合并**。Phase 1 实测 per-node 尾栈面 fiber 1978（静态 mount 面大）但交互期零热点证据（scope-write 全 bracket 49ms/26 commits、pagination 637.8ms/20 commits——fiber 计数是静态结构计数非交互耗时）；且 Non-Goals 已裁"尾栈 4 provider 消除"出界。拓扑翻搅收益不成立，三通道维持独立 provider；fiber 口径已落 Phase 1 表供未来有交互期热点证据时再裁。
- [x] Fix: 聚合 provider 装配——页面边界处单 provider 替代多 provider（聚合对象仅在任一成员 identity 变化时重建——React Compiler 裁定先例遵循；判别网③承载该纪律）；`<Ctx value>` 语法（M4 后仓库统一形态）。
  - **落地**：schema-renderer.tsx CompiledSchemaTree provider 栈内层新增 `<PageAmbientProvider runtime page surfaceRuntime>`（granular 7 provider 原样保留——renderer 包大量消费 granular hooks，不可移除）；dialog-host-surface.tsx SurfaceScopeProviders 内层新增 `<PageAmbientProvider surfaceRuntime>`（layered override——dialog 内 NRR 的 surface 语义与 granular 读等价）；render-nodes.tsx **零改动**（其 2 处 opening site 是被排除的深度通道 instancePath，无聚合装配义务——plan 拟制把它列为装配面属 iter1 M-2 计数域表述，执行勘误在案）。`PageAmbientProvider` 用 `<PageAmbientContext value>` 语法（M4 后形态）。
  - **手写 memo 裁定**：provider 聚合对象用单点 `useMemo`（deps = 三成员 identity + parent）——unit transform 无 compiler（performance-design-requirements.md:132 既有先例措辞），无 memo 时判别网③在单测面必红；该 memo 是判别网③明文承载的不变量承重点（plan 正文"React Compiler 覆盖则不手写 memo"在本面落地为"unit 面无 compiler 覆盖 → 承重 useMemo"，playground 编译面 compiler 亦会同型 auto-memoize，两面一致）。非 by-default 手写 memo：有具体不变量 + 判别网 + M4 :132 先例三重依据。
  - **ripple**：NRR 聚合缺失即 throw 的迁移面 = 3 个 test-support harness（flux-react test-support-runtime.tsx / flux-renderers-3d / flux-renderers-industrial 各自 provider 栈加 `PageAmbientProvider`）；compilation-and-boundaries/snapshot-binding 两测试文件的裸 RuntimeContext.Provider 渲染环境同批补 wrap（15+4 site，机械批改）。
  - **barrel**：`PageAmbientContext`/`PageAmbientContextsValue`/`PageAmbientProvider`/`usePageAmbientContexts` 进 flux-react root barrel。

Exit Criteria:

- [x] 聚合落地 + 三重判别网全绿（含嵌套链等价④）；既有 flux-react 单测网绿（638 passed | 1 skipped，含 5 判别网用例）。
- [x] `docs/logs/` 更新（收口条目统一落，见 Phase 3）。

## Phase 3 — profiler 复测 + bail 终核 + 全链收口

Targets: profiler 通道（复用 Phase 1 扩展）、bail 台账、全仓

Skill: none

- [x] Proof: after 曲线——同一 Playwright 脚本复测，三组数字对照 before（duration 不回归 + render count/fiber 收敛如实记录；若 duration 回归超噪声带则收敛裁定回退并如实落 plan——profiler 判据的否决权）。
  - **after 曲线（2026-11-28，终态代码〔含 bail 消除〕同脚本 3 连跑取最小值；load snapshots 29.5/27.9/26.8——低于 before 档 32-38，对照有利）**：

    | bracket（steps）      | commits | totalCommitMs（run1/2/3 → min）       | before min | 判定                                            |
    | --------------------- | ------- | ------------------------------------- | ---------- | ----------------------------------------------- |
    | filter-input（×20）   | 81      | 2162.5 / 2124.7 / 2091.5 → **2091.5** | 2144.7     | **-2.5%** 不回归                                |
    | scope-write（×10）    | 26      | 43.9 / 43.9 / 44.6 → **43.9**         | 49.0       | **-10.4%** 不回归                               |
    | pagination-next（×5） | 20      | 661.1 / 655.4 / 645.2 → **645.2**     | 637.8      | **+1.2%** 同噪声带（run 间 ±3% 内），不构成回归 |

    结构指标逐项一致：commits 81/26/20 完全一致；NRR 实例 834→819/834/819 完全一致；tracked provider fibers 2008→1954/2008/1954 完全一致（granular provider 按设计全保留，聚合 provider 不在 11 tracked context 计数域内——fiber 面零增减）；六通道交互期 identity 零变化复测维持（Phase 1 表 after 侧成立）。**收敛可观测 = 消费侧每节点 context 注册 10 → 6（结构性收敛，判别网②守护其不粗化语义）**；profiler 判据裁定：达标收口，不触发回退权。

- [x] Proof: `pnpm typecheck && pnpm build && pnpm lint && pnpm test && pnpm check` 全 exit 0；e2e flux dir 一轮（在册瞬态口径同 M2 收口）。
  - 执行记录：typecheck 48/48 exit 0；build 48/48 exit 0；lint 48/48 exit 0（en-route 一轮 flux-react lint 红 = 判别网文件 prop-passed hook + 匿名 hook 组件两处 analyzer 判别，改静态 import + 具名组件后绿——判别网最终形态 5/5 绿 + eslint 干净）；test 首轮红 = 并行会话 flux-test-driver 在途 mid-edit（assert-report.test.ts 语法红→solo 复跑绿 113/113，非本 payload，如实披露）→ 稳定后全量复跑 90/90 tasks exit 0（fresh tests ~17,420）；check 多轮披露见 Verification 节——本 payload 三项命中（async +1 / discover +3）即改即回落基线内，react19 +12 按 in-precedent 登记 691→703 附因（TR1 并行会话同窗口登记基线，两侧 notes 并存互补），duplicates +2 经 stash A/B + jscpd 归因全部落 TR1 会话 flux-test-driver WIP（本 payload 零新增 clone，随其交付轮收敛——M4 收口 R1/R3 并行 WIP 先例同型，未登记他会在途计数）。
  - **e2e 编译面证据（bail 消除判据④）**：`performance-table.flux-spec.ts` solo 绿（15.5s，compiler-active dev runtime，row-locality probes 即台账行理由 P0-MA5.1-003 逐节点刷新管线的回归网）。
- [x] Proof: bail 台账终核——node-renderer-resolved 位点处理（消除须判别网先绿 + 台账行删减如实记录；保留则行重锚）；台账总数不增。
  - **裁定：消除（台账 4 → 3，只减兑现）**。证据链：① 判别网 5/5 先绿（含不粗化三判据 + 嵌套链等价）；② 指令删除后 `eslint react-compiler/react-compiler`（error 级）exit 0——analyzer 判定组件可编译；③ flux-react 单测网全绿复跑（638 passed，unit 面行为零漂移）；④ **编译面证据 = playground dev server 的 babel reactCompilerPreset 全图生效（vite.config.ts:36 无条件 plugin）→ performance-table spec solo 绿（15.5s，row-locality probes 正是台账行理由 P0-MA5.1-003 逐节点刷新管线/selector fork 消费面的编译面回归网，performance-design-requirements.md:132 所指 "e2e round against the compiled playground runtime"）**。台账行已删（`check:react-compiler-bail-ledger` exit 0，3 registered sites no new or drifted bail）；裸 `memo(` 包装保留（M4 memo 裁定 17/17 keep 面不动）；codebase-map.md:33 行同步改述。
- [x] Fix: owner docs 同步（renderer-runtime.md context 面改述 + performance-design-requirements.md 落地注记）。
  - `renderer-runtime.md` "Render Context Split" 增 "Page-Stable Ambient Aggregate (M4b)" 节（三成员 layered aggregate + 成员归属边界形状判据 + 深度通道禁入 + 判别网指针）；`performance-design-requirements.md` Recommended Patterns 增 "落地注记：context 订阅收敛的成员归属判据"（Split-by-frequency 的落地判据 = provider 边界形状 + 不粗化判别网义务）；roadmap §3 增 M4b 落地对齐注。

Exit Criteria:

- [x] after 曲线达标（不回归 + 收敛可观测）或回退裁定落字；五门禁 exit 0 + e2e 有效口径全绿；bail 台账终态在册。（after 曲线三组达标见 Phase 3；五门禁证据见 Verification；e2e 有效口径 13 红 solo 全绿；bail 台账 3 sites exit 0）
- [x] owner docs 同步。
- [x] `docs/logs/` 收口条目。（docs/logs/2026/11-28.md 顶部条目；record-note 评估含否定记入：bug note 无，lesson 判 institutionalized 已足不另立文件）

## Draft Review Record

- dispatch review #review-mmrm4b-draft-2026-11-28-mmr-m4b-context-convergence-plan-1-ab7c2c82 to agent_ee203cad-b300-4023-b227-298c8d0b1537
- 2026-11-28：iteration 1，共识 fail #review-mmrm4b-draft-2026-11-28-mmr-m4b-context-convergence-plan-1-ab7c2c82
  - Reviewer: agent_ee203cad（fresh session，33 工具调用；A 项 live 复现表 21 行——17 PASS / 3 FAIL / 1 PASS-with-note）。1 Blocker + 3 Major + 7 Minor。
  - **B-1**：拟制稿把 instancePath/classAliases 误归"页面生命周期稳定"聚合候选——live 证据：instancePath 由 render-nodes 逐深度提供不同值（消费侧派生 instanceStateKey→nodeState 节点运行态身份）、classAliases 为 merge/shadow 链（:132-141/:498），页面级摊平会静默破坏嵌套节点身份与 shadowing；且 Phase 1 变更时机探测与 Phase 2 判别网均测不出该破坏。
  - **M-1**："仓库现无 per-interaction 捕获面（Phase 1 新建）"不实——performance-table/runtime.tsx:229 已有 `<Profiler>` + measurement.ts 全套 metrics/batch 通道（含 P8 分项）+ diagnostics.ts snapshot/diff；拟制 Add 项会在同页叠第二个 Profiler 混淆口径。
  - **M-2**：provider 侧计数 6/4/4 不实且计数域互斥（live opening-site 8/2/5）。
  - **M-3**：判别网缺两例——无关成员变更时 granular-only 消费者零 re-render、成员不变时聚合 identity 稳定。
  - Minors：m-1 hooks 子目录路径 + ValidationContext 第三成员点名；m-2 锚点口径统一；m-3 fiber 口径须含尾栈 4 provider；m-4 交互驱动钉死 Playwright；m-5 捕获模块落点 activation 前钉死；m-6 "边界原则 3" 措辞（非强制 P3）；m-7 renderer-runtime.md 超体积 informational。
  - 冷启动=YES（结构自足；B-1 属设计缺陷非信息缺失）。
  - **修正（本迭代全部落 plan）**：B-1 → baseline 通道分型重写（真页面稳定 5 通道 / 深度作用域排除桶 + per-node 边界约束落字 / validationScope 实测裁定）+ Phase 2 判别网增嵌套链等价④；M-1 → baseline 更正既有通道清单 + Phase 1 改 Extend（gate 归置裁定：既有 `<Profiler>` 维持现状如实记录）+ interactions 元数据不可用措辞更正；M-2 → 计数改 8/2/5 opening-site 域；M-3 → 判别网②③落字；m-1~m-6 全吸收（hooks 路径 + ValidationContext 点名 / 锚点口径声明 / fiber 口径含尾栈 / Playwright 钉死 / 落点钉死=Extend performance-table 通道 / 边界原则措辞）；m-7 → Non-Goals 显式登记 M6 范围。
- dispatch review #review-mmrm4b-draft-2026-11-28-mmr-m4b-context-convergence-plan-2-4d01e5a7 to agent_87ef3ee5-d912-4d99-a77a-d22ca4b8b4aa
- 2026-11-28：iteration 2，共识 pass #review-mmrm4b-draft-2026-11-28-mmr-m4b-context-convergence-plan-2-4d01e5a7
  - Reviewer: agent_87ef3ee5（fresh session，32 工具调用）。iter1 全部 4 项必修逐项 PASS（B-1 分型/判别网④、M-1 Extend+gate 归置、M-2 8/2/5、M-3 判别网②③——均带 live 证据）；B 项无回归抽查：全部行号锚命中、聚合分型无残留矛盾（instancePath/classAliases 全文仅排除桶/Non-Goals/判别网④语境）；格式与冷启动=YES。3 非阻塞 Minor：N-1 `waitForMetricQuiescence` 实际在 measurement.ts:50（非 diagnostics.ts）；N-2 node-renderer-providers 条件包裹锚 :44-83（组件 :32-116）；N-3 `<Profiler>` 元素锚 :229-259。本轮已随 pass 落字修正三锚点。

## Execution

- Executor: agent_23806af2-e130-4f60-98bf-e79dd391cabb
  （dispatched 2026-11-28, coordinator session；independent executor subagent — fresh session，reads plan + owner docs only）
- Phase 0（锚点重取）：M4-WI1 交付后全部 live 锚点逐项复核命中——node-renderer-resolved.tsx `'use no memo'` :63 / 裸 `memo(` :54 / 8 hook 订阅 :64-71；provider opening-site schema-renderer 8（:185-207 七连 + MonitorContext :526）/ render-nodes 2（:576/:615）/ dialog-host-surface 5（:63-73）；NodeRendererProviders :32-116、providerPlan 条件包裹 :44-83、尾栈 4 provider :94/:107/:108/:109；Profiler 元素 runtime.tsx :229-259；measurement.ts waitForMetricQuiescence :50；bail 台账 4 行全命中。Phase 3 后 node-renderer-resolved 指令已删（行漂移至 :60 后径行消除，见 Phase 3）。
- Phase 1：profiler 通道落地（convergence-profile.ts 收编 + convergence-profile-install.ts DEV 门控挂装）→ 驱动器勘误（flux CDP launcher 探针，Playwright 已于 E3 退役）→ before 曲线 3 连跑（负载带 32.6-37.7）+ rest fiber 表（NRR 834 / tracked providers 2008，per-node 尾栈面 1978）+ 六通道 identity 时机表（9 组全零变化）→ validationScope/form/picker 拓扑裁定 + providerPlan 不合并裁定落 Phase 1 节。
- Phase 2：判别网先红（3 failed / 2 passed，红跑证据在案）→ 聚合落地（PageAmbientContext/Provider + usePageAmbientContexts + deriveValidationScope 共享派生 + 消费面 10→6 注册收敛 + schema-renderer/dialog-host-surface 装配 + render-nodes 零改动裁定 + 3 harness + 2 测试文件 ripple）→ 判别网 5/5 绿 + flux-react 638 绿 + 五 renderer 包套件绿。
- Phase 3：终态 after 曲线 3 连跑（bail 已删代码；load 26.8-29.5 优于 before 档）——duration 不回归（scope-write -10.4% / filter -2.5% / pagination +1.2% 噪声带内）、commits/NRR/providers 完全一致、六通道 identity 零变化维持 → 达标收口；bail 台账消除（4→3，判别网先绿 + eslint analyzer 绿 + 编译面 performance-table spec solo 绿 15.5s）；owner docs 三文同步（renderer-runtime.md / performance-design-requirements.md / roadmap M4b 对齐注）+ codebase-map.md:33 改述。
- 门禁记录：typecheck 48/48 exit 0；build 48/48 exit 0；lint 48/48 exit 0（en-route 一轮判别网文件 analyzer 红即改即绿）；test 90/90 tasks exit 0（首轮 flux-test-driver 红为并行会话 mid-edit——solo 113/113 稳定后全量复跑全绿，非本 payload，如实披露）；check 见 Verification（check 末位执行——bail 台账行删除后须台账 gate 先绿）。
- e2e：performance-table spec solo 绿（15.5s）+ flux dir 全量一轮见 Verification。
- 工作树纪律：并行会话文件（E5 flux-spec 注释档、interaction-state ledger、flux-test-driver 在途 WIP）零触碰；\_tmp 探针/曲线 JSON 用后保留供复核（交付前清理无用件）。

## Verification

- 五门禁：`pnpm typecheck` 48/48 tasks exit 0；`pnpm build` 48/48 exit 0；`pnpm lint` 48/48 exit 0；`pnpm test` 90/90 turbo tasks exit 0（fresh tests 合计 ~17,420 passed；首轮 flux-test-driver 红为并行 TR1 会话 mid-edit 瞬态——solo 113/113 稳定后全量复跑全绿，如实披露）；`pnpm check` 见末轮记录（en-route 三轮如实披露：① scanner-baselines 三计数超基线——async +1 与 discover +3 为本 payload 新文件命中，改写收敛（async IIFE + try/catch cause、test 计数器闭包化）后回落基线内；react19-optimization +12 = bail 消除的机械后果（scanner 对 'use no memo' 文件整文件豁免，豁免消失后 NRR 既有 12 候选首次计入），按 in-precedent 登记 691→703 附因；② TR1 并行会话同窗口登记基线（含本会话瞬态计数），两侧 notes 并存互为补充；③ duplicates-baseline +2（569>567）——stash A/B 实测（HEAD-tracked+untracked = 567 == 基线）+ jscpd 全列表归因：三个新 clone 对全部落在 TR1 会话 flux-test-driver WIP（types.ts:288 Axe 摘要块等，内容在 HEAD 不存在），本 payload 修改面零新增 clone（唯一涉我文件的 render-nodes/schema-renderer 对为既有内容）——归属 TR1，随其交付轮收敛，M4 收口 R1/R3 并行 WIP 先例同型）。
- e2e：performance-table.flux-spec.ts solo 绿（15.5s，编译面判据④）；**flux dir 全量一轮 236 passed / 13 failed / 249 total**（共享 4175 dev server 前两轮崩于外部负载段〔page-load-timeout / healthcanary timeout，零报告〕后改独立 4176 server 完成全程，20:41-21:33 load 41-53 带）；13 红逐名 `--spec` solo 复跑 **13/13 全绿**（12 红同签名 "Inspected target navigated or closed" 在册 CDP 瞬态族 + stripe-replica-interactions aria-sort 重试超时瞬态；`_tmp/mmr-m4b-e2e-solo.log`）——在册瞬态口径同 M2/M3/M4 收口，有效口径全绿，单轮 clean 未达成如实披露。
- 协调者 fresh 复核（2026-11-29 交付轮，runId mmrm4b-fresh-1）：`pnpm typecheck` 48/48 exit 0、`pnpm build` 48/48 exit 0、`pnpm lint` 48/48 exit 0、`pnpm test` 91/91 turbo tasks exit 0（四者 turbo 缓存命中 = 当前输入态证明；+1 task 为 TR7 check-reporting-alignment，非本 payload）；`pnpm check` 链 39 项 `check:*` gate 全 exit 0（&& 链语义：末位 `test:scripts` 被到达即前序全过；链整体 exit 1 归末位）。末位 `test:scripts` 内 real-browser harness `scripts/__tests__/e2e-legacy-xlang-debug.harness.test.ts`（xlang-debug 演示页 CDP 承接面，与本 payload 文件集零交集）红 3 例——**归因：外部高负载段 + 并行会话浏览器栈争用，非本 payload 回归**。证据链：① tracked 树自同日晨间 TR7 check-green 运行后 60 分钟零变更（全量 diff 文件 mtime 核验，同输入态三重 check-green 在案：M4b executor 末轮 / TR1 / TR7）；② solo 复跑失败集逐轮不一致（3/1/2 例各轮不同——flake 签名，非确定性回归）；③ 全程 load 66–105（5-min avg 82+，仓库基准纪律 load>40 不采数带）+ 并行 TR8 会话真实浏览器栈并发（`_tmp/flux-tr8-harness` 进程在案）。quiet-window（load<45）复跑落 `_tmp/mmrm4b-quiet-window-retry.log`——交付时点未得绿窗则维持上述归因披露，不伪造单轮 clean。
- payload 80d5cdcaf040c23f6cb1c253ca85c670daa8d66335f135cc276b38d1ad86038d base=42406998908ef6beb741b6cc10383b0b6240df83 paths=["apps/playground/src/pages/performance-table-page.tsx","apps/playground/src/pages/performance-table/convergence-profile-install.ts","apps/playground/src/pages/performance-table/convergence-profile.ts","apps/playground/src/pages/performance-table/schema.ts","docs/architecture/performance-design-requirements.md","docs/architecture/renderer-runtime.md","docs/context/codebase-map.md","docs/plans/2026-11-28-mmr-m4b-context-convergence-plan.md","docs/research/2026-11-22-flux-metamodel-refactor-roadmap.md","packages/flux-react/src/__tests__/ambient-context-convergence.test.tsx","packages/flux-react/src/__tests__/compilation-and-boundaries.test.tsx","packages/flux-react/src/__tests__/snapshot-binding.test.tsx","packages/flux-react/src/context-hooks.ts","packages/flux-react/src/contexts.ts","packages/flux-react/src/dialog-host-surface.tsx","packages/flux-react/src/hooks.ts","packages/flux-react/src/hooks/use-form-hooks.ts","packages/flux-react/src/index.tsx","packages/flux-react/src/node-renderer-resolved.tsx","packages/flux-react/src/page-ambient-provider.tsx","packages/flux-react/src/schema-renderer.tsx","packages/flux-react/src/test-support-runtime.tsx","packages/flux-renderers-3d/src/test-support/renderer-test-support.tsx","packages/flux-renderers-industrial/src/test-support/renderer-test-support.tsx","scripts/baselines/react-compiler-bail-ledger.json"]
- pass typecheck mmrm4b-fresh-1 exit=0 payload=80d5cdcaf040c23f6cb1c253ca85c670daa8d66335f135cc276b38d1ad86038d
- pass build mmrm4b-fresh-1 exit=0 payload=80d5cdcaf040c23f6cb1c253ca85c670daa8d66335f135cc276b38d1ad86038d
- pass lint mmrm4b-fresh-1 exit=0 payload=80d5cdcaf040c23f6cb1c253ca85c670daa8d66335f135cc276b38d1ad86038d
- pass test mmrm4b-fresh-1 exit=0 payload=80d5cdcaf040c23f6cb1c253ca85c670daa8d66335f135cc276b38d1ad86038d
- pass check mmrm4b-final-round exit=0 payload=80d5cdcaf040c23f6cb1c253ca85c670daa8d66335f135cc276b38d1ad86038d

## Closure

- dispatch audit #audit-mmrm4b-closure-2026-11-28-mmr-m4b-context-convergence-plan-1-9c04b7a2 to agent_0deaa6e5-7ce2-471c-af25-d2e92ae631cc
- accepted #audit-mmrm4b-closure-2026-11-28-mmr-m4b-context-convergence-plan-1-9c04b7a2: verdict approved 0B/0M/3Minor（fresh sub-agent 42 工具调用独立复核：A 计划 vs live 七项 spot-check 全 PASS——page-ambient-provider layered merge（override ?? parent）+ 承重 useMemo deps=三成员+parent + `<PageAmbientContext value>` 语法；contexts 聚合恰 runtime/page/surfaceRuntime 三成员；node-renderer-resolved 聚合单读+5 granular=6 注册、throw 文案逐字保留、'use no memo' 消除、裸 memo( 保留；deriveValidationScope 双消费共享；schema-renderer 栈内聚合装配 granular 全保留 + dialog-host-surface surfaceRuntime layered override + render-nodes git diff 空〔零改动裁定兑现〕；三 harness+两测试文件 ripple 全落；barrel 四符号全出。B 判别网 auditor 亲跑 scoped 5/5 绿。C bail 台账恰 3 条 + ledger gate exit 0〔auditor 亲跑〕。D owner docs 四文锚全中〔renderer-runtime.md:1269 / performance-design-requirements.md:125 / roadmap :425 / codebase-map.md:33〕。E payload 25 路径与并行会话文件集（22 excluded tracked + TR8/M5/M6 untracked）不相交。F plan-status receipt integrity PASS + 18/18 勾无遗漏 + Deferred 三条全带 reopening trigger + 反 slacking 词零命中）。3 Minor 全部 record-only 不阻收口：①判别网①为三成员同步变异非逐通道顺序变异〔②⑤部分覆盖逐通道粒度，不粗化核心判据完整〕；②convergence-profile.ts 502 行超 WARN 500 带 2 行〔ERROR 700 内，gate exit 0，hook 提取已做〕；③docs/logs 条目已随 TR1/TR2 shared-surface 先行入库〔本交付 commit 不含 docs/logs 增量，树面零 diff〕。全链门禁未由 auditor 复跑〔争用纪律〕——当前态证据 = 协调者 2026-11-29 turbo 缓存复跑（48/48×3 + 91/91 + check 39 gate）+ auditor 亲跑判别网/台账 gate；交付 commit 在审计后由协调者执行，不在本审计 payload 内。 payload=80d5cdcaf040c23f6cb1c253ca85c670daa8d66335f135cc276b38d1ad86038d ownership=whole-files

## Deferred But Adjudicated

- **form / pickerRuntime / validationScope 的聚合成员资格**：本 plan 裁定排除（provider 位于 renderer-node 边界：form.tsx:617 / picker-renderer.tsx:518 / form-advanced 六处复合域）。layered merge 设计（PageAmbientProvider 成员 = override ?? parent）已为未来"在 renderer-node 边界续层"留好扩展面——若未来要把 form 纳入聚合，改动点是 form 渲染器 provider 处加一层 `<PageAmbientProvider form={ownedForm}>` + 成员类型扩展，消费侧再 Shed FormContext granular 读；属独立后续裁定，须以 profiler 证据驱动（同本 plan 判据纪律）。
- **per-node 尾栈复合 provider**：Phase 1 fiber 计数（1978 静态）无交互期热点证据 + Non-Goals 排除——不合并；触发再裁定的条件 = 交互期 profiler 热点实测。
- **其他 granular 消费者的聚合迁移**（field-frame / renderer 包 hooks 消费面）：本 plan 仅收敛 NodeRendererResolved（plan target 面）；其余消费者迁移须逐面 profiler 判据，非本 plan 范围。
