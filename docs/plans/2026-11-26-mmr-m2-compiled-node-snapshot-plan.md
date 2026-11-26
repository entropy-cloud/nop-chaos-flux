---
status: active
mission: flux-metamodel-refactor
work-item: M2-WI1
verify: [typecheck, build, lint, test, check]
---

# 2026-11-26-mmr-m2-compiled-node-snapshot-plan M2：CompiledNode 归一 + SnapshotId 快照绑定 + error 节点分域

> Source: docs/research/2026-11-22-flux-metamodel-refactor-roadmap.md §2.6、§3 M2、§8 Cross-Cutting（META-R6 PASS）
> Related: docs/plans/2026-11-23-mmr-m1b-slots-record-migration-plan.md（前置，M1 全链已收口）；M1a plan（install/bindings + 单参 accessor 落地位）

## Current Baseline

（2026-11-26 起草会话 live 实测；grep 口径：packages/\*/src 非 test，行号为当日快照、执行时逐条复核。iter 2 已知行漂移 3 处[右端 live 位]:node-renderer-resolved.tsx:466→:479[actionScopePolicy]、render-nodes.tsx:245→:239[isTemplateNode 归一分支]、render-nodes.tsx:202→:200[failOnDiagnostics if 行,:203 throw 恒确]——执行时按右端复核。）

- `CompiledTemplate`（`flux-core/src/types/node-identity.ts:200-202`）= `{ root: TemplateNode | readonly TemplateNode[] }`，**根形态三态不可判别**（单节点/数组/无效输入由消费方各自探测）。
- `CompiledTemplate.root` 消费位实测 **6 处运行时读者**（draft review iter 1 勘误 5→6；schema-compiler 的 :155-157 与 :195 两条 return 路径计为同一读者位）：`flux-compiler/src/schema-compiler.ts:155-157`（regions 抽取展平）、`:195`（compile 返回）、`flux-react/src/render-nodes.tsx:63-69`（`isCompiledTemplate` 探测 = `!!candidate.root` + `extractTemplateNodes`）、`:564`（`isTemplateNode(compiled)` 分支）、`flux-react/src/schema-renderer.tsx:42-46`（数组根拒绝）、`flux-runtime/src/action-adapter.ts:105`（取首个根）、**`packages/nop-debugger/src/adapters.ts:55`（`normalizeCompiledRoot(template.root)`，位于 `afterCompile` 插件内）**。类型面消费链（CompiledSchema 替换后随迁）：`renderer-plugin.ts:11`（`afterCompile?(template: CompiledTemplate)` 插件契约）→ `renderer-core.ts:228`、`renderer-compiler.ts:53`、`render-fragment-types.ts:41`（联合成员是否转 CompiledSchema 随 Phase 1 裁定）、`schema-compiler-helpers.ts:29`。
- 判据现状：`isTemplateNode`（`flux-core/src/utils/schema.ts:17-31`，鸭子探测 templateNodeId/templatePath/type/component/schema/regions）与 `isCompiledTemplate`（render-nodes 私有，`!!candidate.root`）并存——无 `isCompiledNode` 单判据。
- `TemplateNode`（node-identity.ts:136-198）无 `snapshotId` 成员；构造位单点 `node-compiler.ts:567` `baseNode` 字面量（`templateNodeId: 0` 起）。
- component 解析现状（M1a 落地）：`flux-react/src/renderer-binding.ts:99` 模块级 `WeakMap<RendererDefinition, InstalledBinding>`（bootstrap 缓存，注释已声明 M2 权威映射语义）+ `:124 resolveRendererComponent(definition)` 单参 accessor（stamped 组件按 definition 记忆 `:131-141`）+ `:101 installBindings(registry, bindings)`。读者位（roadmap §2.6 四处，M1b 后行号）：`node-renderer-resolved.tsx:403`（resolveRendererComponent）、`:460-461`（definition.wrap/frameWrap）、`:466`（definition.actionScopePolicy）、`node-frame-wrapper.tsx:88`（definition.frameRootTag）、`node-renderer.tsx:89-90`（definition.actionScopePolicy/componentRegistryPolicy）。
- compile 入口实测 **5 处**（draft review iter 1 勘误 3→5）：`schema-renderer.tsx:103`（渲染主路径）、`action-adapter.ts:101`（executeSource）、`runtime-factory.ts:226`（runtime.compile 直通）、**`render-nodes.tsx:227` 与 `:254`（`finishCompile(runtime.schemaCompiler.compile(input, strictOptions))`，normalizeNodeInput 生产 fragment 路径）**——快照 id 生成的自然边界 = 每次 `compile()` 调用，单点打点设计不变、入口枚举须全覆盖（Phase 2 Proof 对 fragment 路径断言 snapshotId 在树）。
- 错误面现状：compiler throw 实测 **8 处**（`schema-compiler.ts:60,74,129,168,247`、`action-compiler.ts:102`、`schema-compiler-helpers.ts:62`、`node-compiler.ts:323`——roadmap "12 处 compiler throw" 为拟制快照、live 勘误随本 plan 收口回写）+ render-nodes `:203` finishCompile failOnDiagnostics throw（roadmap #1 render-nodes 位点）；nested-regions 2 处待 Phase 3 live 复核（roadmap 拟制锚点，node-compiler-helpers 现零 throw 命中——以 regions 通道 diagnostics.emit 为主）；`skippedPropKeys` 静默通道（`shape-validation-node-fields.ts:49,68,134,139` 收集 → `node-compiler.ts:186` 跳过编译）零诊断。
- 诊断形状：`flux-core/src/types/compilation.ts:203-210` `{code, message, path, severity?, source?, cause?}`——error 节点携带物已具备。
- 严格/降级判据：`shouldFailOnSchemaDiagnostics()`（`flux-core/src/strict-mode.ts:81`）+ `render-nodes.tsx:202` failOnDiagnostics 既有分支；monitor error 变体（`flux-core/src/types/monitor.ts:6-13`，phase 含 'compile'、path/nodeId/details 成员在位）。
- prod 占位：`data-flux-compile-error` 代码面零命中（本 plan 引入；文档面命中为 roadmap/前置设计自身引用）。
- **既有失败节点通道（Phase 3 裁定其归宿）**：`createCompileFailureNode`（`node-compiler-helpers.ts:47`，`node-compiler.ts:326` continueOnError 路径消费）已经由 `compileFailureRenderer` 产出失败 TemplateNode——`error` CompiledNode kind 的直接前身；Phase 3 throw 位点逐处裁定时须显式裁定该通道「吸收进 error kind」还是「保留并行」，禁止悬置。
- 基线前置：M1b 已收口（收口轮五门禁 exit 0 + e2e flux dir 有效口径 249/249；交付 payload 712f517956177eab9a51192d8200872c148739338350e4af16a8a64e71dd88ee @ base d8319296d，交付以 `AGE-Plan: docs/plans/2026-11-23-mmr-m1b-slots-record-migration-plan.md` receipt commit 为准）。
- `compiled-snapshot-size.test.ts` 字节预算门禁在位（基线 4,000 / 实测 3,878，M1b Phase 3 重定标）——CompiledSchema/CompiledNode 形态变更后随 Phase 4 重定标。

## Goals

- **`CompiledNode` 四 kind 判别联合成为唯一编译产物形态**：`render`（现 TemplateNode 载荷）/ `nodes`（Fragment 容器）/ `error`（带 path + diagnostics + fallback）/ `empty`（no-input/authored/pruned）；`CompiledSchema { node: CompiledNode | null; arity: 'single' | 'many' }` 取代 `CompiledTemplate { root }`；`isCompiledNode` 成为唯一判据（`isCompiledTemplate` 删除，`isTemplateNode` 收敛为 `isCompiledNode` 的 render-kind 窄化）。
- **SnapshotId 快照绑定**：每次 `compile()` 产一个 `SnapshotId`，写入该树全部 `TemplateNode.snapshotId`（构造位单点）；flux-react 权威 `Map<SnapshotId, Map<type, RendererBinding>>` 由 install 装配；`resolveRendererComponent(definition, snapshotId?)` 双参 accessor——有 snapshotId 只查快照 map、未命中 fail-fast（不回退 WeakMap），无 snapshotId 才走 bootstrap WeakMap；四处读者统一经 accessor；WeakMap 降级条件落字（装配期/测试 only）。
- **错误分域**：带可定位 path 的编译失败 → `error` 节点（携带 path + diagnostics + fallback）；契约错误（无 path，如 registry 装配缺陷）保留抛；`skippedPropKeys` 静默通道纳入诊断面。
- **error 节点消费者契约（roadmap r6 三分支，缺一不收口）**：① 每个 error 节点经 `RendererMonitor` error 变体 emit（phase:'compile'、path + diagnostics 入 details）；② dev/strict 路径经 `shouldFailOnSchemaDiagnostics()` fail-fast；③ prod 渲染 `data-flux-compile-error` 占位并保留诊断附属数据（data-\* 属性）。
- 门禁/台账随迁：字节预算重定标、scanner/knip 基线同步、`check:audit-runtime-raw-schema-reads` 不受影响复核。

## Non-Goals

- M3 运行时去 JSON 化（CRUD carrier/dialog body 拆回 JSON 两处、#7/#6 门控、props.schema 删除）。
- RendererMonitor 其余变体（action lifecycle/api/render lifecycle/expression diagnostics——flux-monitor.md 已知缺口，不随 M2 扩）。
- 信号投影/性能（M5，基准合同先落字）。
- 兼容层：不留 `CompiledTemplate` 别名导出、不留双读（Cross-Cutting 1 + 零兼容分叉纪律）。

## Task Route

- Type: `architecture change`
- Owner Docs: `docs/architecture/flux-core.md`（编译产物形态）、`docs/architecture/renderer-runtime.md`（组件解析/快照绑定）、`docs/references/quick-reference.md`（CompiledSchema/compile 契约块）、`docs/architecture/flux-monitor.md`（error 节点 emit 契约补记——仅补 M2 已落地部分的机制描述）
- Skill Selection Basis: 无匹配 skill；类型判别联合 + 单点 accessor 改造（M1a/M1b 同型工艺），不需要 grillme。

## Infrastructure And Config Prereqs

- No infra prereqs beyond existing baseline。
- 前置：M1b 已收口交付（交付 commit 带 `AGE-Plan: docs/plans/2026-11-23-mmr-m1b-slots-record-migration-plan.md` receipt；本 plan 开工以其在库为前提）。
- 数据迁移：无（编译产物内部形态重构，schema JSON 作者面不变；渲染行为对合法 schema 逐字保留——非法/失败输入行为按 Phase 3 新契约改变，属 roadmap 授权的目标态）。

## Phase 1 — CompiledNode 联合 + CompiledSchema（core 类型 + 编译器产物 + 消费方切读）

Targets: `flux-core/src/types/node-identity.ts`（或新 `compiled-node.ts`）、`utils/schema.ts`、`types/renderer-plugin.ts`、`types/renderer-core.ts`、`types/renderer-compiler.ts`、`types/render-fragment-types.ts`、`flux-compiler/src/schema-compiler.ts`、`schema-compiler-helpers.ts`、`node-compiler.ts`、`flux-react/src/render-nodes.tsx`、`schema-renderer.tsx`、`flux-runtime/src/action-adapter.ts`、`runtime-factory.ts`、`packages/nop-debugger/src/adapters.ts`

Skill: none

- [x] Add: `CompiledNode` 四 kind 判别联合 + `CompiledSchema`/`arity` 类型落地（flux-core；`render` 载荷 = 现 TemplateNode 全成员——类型层复用，不复制字段）；**render-fragment-types.ts:41 裁定结论（落 plan，2026-11-27 执行轮）：`RenderNodeInput` 联合成员转为包含 `CompiledSchema`**（`SchemaInput | TemplateNode | readonly TemplateNode[] | CompiledSchema | null | undefined`）——渲染入口正式接受编译产物直传（normalizeNodeInput `isCompiledSchema` 分支），与「不留 CompiledTemplate 别名」一致；`isCompiledNode` 单判据 + `isTemplateNode` 重锚为 render-kind 窄化（保留导出名——语义收敛非兼容层：该探针仍服务 raw TemplateNode 输入归一化[render-nodes.tsx:245、dialog-host-surface]，live 消费面实测 4 文件 [flux-core 定义/导出、render-nodes、dialog-host-surface]，保留理由基于语义职责与本 plan 范围纪律、非破裂面规模）。Fix: `isCompiledTemplate` 删除。
- [x] Fix: 编译器产 CompiledSchema：`node-compiler.ts` 构造点产 `render`/`nodes` kind（**定案：数组根 → `{kind:'nodes', children}` 且 `CompiledSchema.arity:'many'`——二者同时成立、非二选一**[roadmap §2.6：nodes 是 Fragment 容器、arity 是独立元数据]）；空输入/无效根的现有行为（`schema-compiler-helpers.ts:62 Invalid schema root` throw、render-nodes 空数组短路）映射进 `empty`（no-input）与既有 throw 的分域裁定随 Phase 3，本 Phase 先保行为逐字（合法输入产物等价）。
- [x] Fix: 5 处 `.root` 消费位 + `isCompiledTemplate` 探测改读 CompiledSchema/CompiledNode 判据；`action-adapter.ts:105` 取根改经 CompiledSchema（arity 语义显式化）。
- [x] Proof: `pnpm --filter @nop-chaos/flux-core test && pnpm --filter @nop-chaos/flux-compiler test && pnpm --filter @nop-chaos/flux-react test`；编译产物等价判别（对既有 63 page-schema 语料抽样：CompiledSchema 形态下 render 载荷叶路径 0 值变更——M1b 等价探针工艺复用）。

Exit Criteria:

- [x] 全仓 `.root` 直读归零（词边界 grep）；`isCompiledNode` 是唯一产物判据；行为等价（合法 schema 渲染树逐字节等同）。
- [x] owner docs 同步（flux-core.md 编译产物节 + quick-reference.md compile 块）。
- [x] `docs/logs/` 更新（docs/logs/2026/11-27.md M2 条目——closure audit Minor-1 修复轮补 tick）。

## Phase 2 — SnapshotId 快照绑定（compile 打点 → 权威 map → 四读者统一 accessor）

Targets: `flux-compiler/src/schema-compiler.ts`（快照 id 生成/下发）、`node-compiler.ts`（baseNode 打点）、`flux-core/src/types/node-identity.ts`（成员）、`flux-react/src/renderer-binding.ts`（权威 map + 双参 accessor）、`node-renderer-resolved.tsx`、`node-frame-wrapper.tsx`、`node-renderer.tsx`、`schema-renderer.tsx`、`render-nodes.tsx`（fragment compile 入口 ×2）、`action-adapter.ts`

Skill: none

- [x] Add: `SnapshotId` 类型（branded，flux-core types/node-identity.ts）+ compile() 单点生成（flux-compiler schema-compiler.ts `compile()` 生成并 `recordSnapshotRegistry` 记录产物 registry）+ `TemplateNode.snapshotId` readonly 可选成员（target-enrichment.ts 全树 enrich 遍历下发——collectAllTemplateNodes 覆盖 regions 全部子树；经 CompileSchemaOptions.snapshotId 编译器内部线程传递）。
- [x] Add: 权威快照索引落地（执行轮设计定案，roadmap §2.6 对齐注已回写）：flux-core `snapshot-index.ts` `Map<SnapshotId, RendererRegistry>`——编译器 compile() 无条件记录（React-free，天然覆盖全部 5 compile 入口含 fragment 路径与 runtime.compile 直通，无装配时序缺口）；flux-react accessor 经「快照 registry→definition 恒等校验→install WeakMap 取 component」解析（绑定值不按快照复制，registry 恒等校验承担防串语义——同 type 双 runtime 各持独立 definition 对象即天然判别；同一 definition 对象重复 install 覆盖同一 WeakMap 槽为装配态语义，不属跨快照漂移）。`resolveRendererComponent(definition, snapshotId?)` 双参化：有 snapshotId → 只查快照索引，未知快照 / registry 漂移两条 fail-fast throw 分支；无 snapshotId → WeakMap bootstrap（stamped 记忆键保持 per-definition——stamped 包装器与快照无关）。
- [x] Fix: 四处读者统一经 accessor（唯一 accessor 调用位 node-renderer-resolved.tsx:403 传 `templateNode.snapshotId`；其余三读者为 definition 直读位复核确认无需变更——definition 已 compile 时钉定）；`install`/`installBindings` 语义复核与 roadmap §2.1 对齐（registry 持 definitions、WeakMap 持 binding 对、快照索引持 registry——三层各司其职）。
- [x] Add: WeakMap 降级条件落字（renderer-binding.ts 注释 + renderer-runtime.md 组件解析节 + roadmap §2.6 accessor 语义对齐注三处）：所有生产 compile 路径产 snapshotId 后，WeakMap 仅装配期/无快照测试树可用、读路径不回退。
- [x] Proof: 快照绑定判别测试落地 `packages/flux-react/src/__tests__/snapshot-binding.test.tsx` 8 例先行红后绿（机制判别项：未知快照 fail-fast /registry 漂移 fail-fast/单根+fragment 全树 stamping/无快照 bootstrap 仍绿——旧单参 accessor 与旧无 stamping 编译器下必红；回归网项：双 runtime 不串渲染、schema-renderer 双挂载隔离——新机制下保持绿）+ 全链 flux-react 623 绿 / flux-compiler 593 绿 / flux-core 858 绿 / flux-runtime 1582 绿 / nop-debugger 285 绿 + typecheck 48/48。

Exit Criteria:

- [x] 四读者零直读 WeakMap（grep `installedBindings` 仅 renderer-binding.ts 命中，实测）；快照判别网绿（8 例全绿）。
- [x] owner docs 同步（renderer-runtime.md 组件解析节 + roadmap §2.6 accessor 语义对齐注）。
- [x] `docs/logs/` 更新（docs/logs/2026/11-27.md M2 条目——closure audit Minor-1 修复轮补 tick）。

## Phase 3 — error 分域 + 严格/降级 + 消费者契约三分支

Targets: `flux-compiler/src/schema-compiler.ts`、`node-compiler.ts`、`node-compiler-helpers.ts`、`shape-validation-node-fields.ts`（skippedPropKeys）、`action-compiler.ts`、`flux-react/src/render-nodes.tsx`、`schema-renderer.tsx`、`flux-core/src/types/monitor.ts`（**仅当**现有 `RendererMonitorErrorEvent`（monitor.ts:6-13）的 path/details 成员不足以携带 path+diagnostics 时扩展，且扩展后 variants 不新增——除此之外零触碰）

Skill: none

- [x] Fix: throw 位点逐处裁定（live 全量枚举 2026-11-27：**9 处**，roadmap 拟制 12 勘误——schema-compiler.ts 5[throwIfSchemaDiagnosticsFailed / depth / 数组根 unknown-renderer / 单根 unknown-renderer / compileNode external]、action-compiler.ts:102[action depth，经 node-compiler catch 漏斗]、schema-compiler-helpers.ts:62[invalid root]、node-compiler.ts:323[custom field]）。**分域裁定**：① 转 `error` CompiledNode（SchemaCompileFailureError 携带 path+diagnostics，compile() 顶层 catch 转 `{kind:'error', path, diagnostics}`，**绕过 afterCompile plugins**[plugins 变换编译树、非失败载体]）= depth / 数组根+单根 unknown-renderer（continueOnError OFF 分支）/ invalid root / custom field（!continueOnError 分支）；② **保留抛** = throwIfSchemaDiagnosticsFailed（即分支② strict fail-fast 机制本体）+ render-nodes finishCompile throw + compileNode external（契约边界、无 CompiledSchema 通道可承载）+ action depth（漏斗至 custom field catch，不直转）；③ `continueOnError:true` 分支行为逐字保留（页面路径恒 continueOnError:true → 页面渲染行为不变）。**空数组根裁定**：零节点数组 → `{kind:'empty', reason:'no-input'}` + arity:'many'（Phase 1 悬置项闭合；渲染等价——extract 为空数组）。`skippedPropKeys` 静默通道：inspectSchemaNodeFields 返回 `diagnosedSkipKeys`（shape 校验失败与 unknown-property error 两位点已自带 error 级诊断），node-compiler 消费位对**未诊断 skip**补发 warning 级 `invalid-property-value`——live 通道零新增诊断（现存 skip 全部已在启用通道自诊），结构上封死未来新增 skip 的静默面；编译行为不翻。
- [x] Add: error 节点消费者三分支落地（roadmap r6 三条全绿，判别网 `compile-error-domain.test.tsx` 7 例）：① `CompileErrorPlaceholder`（新组件 flux-react/src/compile-error-placeholder.tsx）useEffect 单点 emit `phase:'compile'` + path + details.diagnostics（monitor.ts **零触碰**——现有 `RendererMonitorErrorEvent` 的 phase/path/details 成员足以承载，plan 条件分支未触发）；② dev/strict `runtime.strictMode && shouldFailOnSchemaDiagnostics()` fail-fast（render-nodes 渲染尾 error-kind 分支，与既有 collected-diagnostics throw 同 gate 同形态）；③ prod `data-flux-compile-error` 占位 + `data-flux-compile-error-path` / `data-flux-compile-error-codes` 诊断附属属性。**fallback 通道裁定：保留并行**——`createCompileFailureNode`/`compileFailureRenderer` 是**节点级子树替换**（continueOnError 通道，产物为 render-kind TemplateNode，经正常渲染路径出可见失败占位）；`error` CompiledNode 是**产物级根失败载体**（编译无法继续的定位失败）。二者粒度不同、通道不同、各自有消费者（前者 compileFailureRenderer、后者三分支），吸收会造成粒度混淆；悬置禁止条款以本裁定闭合。
- [x] Proof: error 节点判别测试 `packages/flux-react/src/__tests__/compile-error-domain.test.tsx` 7 例全绿（非法矩阵：unknown-renderer/invalid-root/empty no-input/compileNode 契约抛/strict throw/prod 占位 DOM/monitor emit 逐字）+ flux-compiler 4 例旧 throw 期望恰红→按新契约重锚（H62/renderer-contracts custom-field/shape-validation ×2）全绿 593 + flux-react 630 绿 + flux-runtime 1582 绿 + nop-debugger 285 绿 + flux-core 858 绿 + `check:audit-runtime-raw-schema-reads` 零命中复核通过。
- [x] Decision（定案）: nested-regions 2 处 roadmap 位点 live 复核结论 = **勘误**——`node-compiler-helpers.ts`（classifySchemaDefinitionContainer/extractSchemaDefinitionRegion 所在）live **零 throw**（grep 实证 0 命中），nested-regions 错误通道本就是 diagnostics.emit（且 `invalid-region-node` 发射已随 M1a value-or-region 合并退役——shape-validation-analyze.ts:462 注释在案）；roadmap「2 处 nested-regions throw」为拟制锚点，随本 plan 勘误回写 roadmap。

Exit Criteria:

- [x] 三分支消费者契约判别网绿（7 例）；roadmap §3 M2 "error 节点消费者契约" 三条逐条双证：① emit——compile-error-domain.test.tsx monitor 用例（phase/path/details.diagnostics 逐字断言）+ compile-error-placeholder.tsx grep；② fail-fast——strict throw 用例 + render-nodes.tsx gate grep（与既有 collected-diagnostics 分支同 gate）；③ 占位——DOM 断言用例（data-flux-compile-error + path/codes 属性）+ 组件源 grep。
- [x] roadmap §3 M2 计数勘误回写（12 处 compiler throw → live 9 处；2 处 nested-regions → 勘误零 throw[诊断通道]；勘误注附 M2 plan Phase 3 指针）。
- [x] owner docs 同步（flux-monitor.md「传递路径」节新增第 3 条编译失败占位 emit 通道 + 实现落点表新增 M2 行 + 判别测试行；renderer-runtime.md 降级语义已随 Phase 2 落字）。
- [x] `docs/logs/` 更新（docs/logs/2026/11-27.md M2 条目——closure audit Minor-1 修复轮补 tick）。

## Phase 4 — 门禁/台账随迁 + 全链验证 + e2e

Targets: `compiled-snapshot-size.test.ts`、`scripts/baselines/*`、全仓

Skill: none

- [x] Fix: 字节预算重测（live 实测 3,958，+80 = `kind:'render'` 判别成员；预算 4,000 未越、不抬杠，测试注释随迁 M2 实测值）；bail ledger render-nodes 行漂移重登记（314→335，count=4 不变）；knip 两处消解（snapshot-index.ts 重导出删、placeholder CompiledErrorNode 改局部类型）；unused import 清理（closure audit Minor-2 修复轮勘误计数）：flux-runtime 5 文件 + flux-compiler 6 文件（5 test/test-support + schema-compiler.ts CompiledSchema type import）共 11 文件 + flux-react placeholder effect 依赖修正 1 处；初稿 9/6 两处口径均不准，以本勘误为准。
- [x] Proof: `pnpm typecheck`（48/48）&& `pnpm build`（48/48）&& `pnpm lint` && `pnpm test`（90/90 tasks，17,350 passed / 0 failed）&& `pnpm check`（全链）全 exit 0；e2e flux dir 一轮 R1 248/249 + calendar-interaction-state 瞬态归因裁定（HEAD 对照绿 + M2 solo ×2 绿 + 诊断探针实证管线完好），有效口径 249/249。
- [x] Proof: 编译产物等价抽样终轮（live 语料 69 entry / 255,535 叶值 / 0 diff；豁免清单显式落字于 `_tmp/m2p1-equiv-compare.mjs`——`kind` 判别 + `snapshotId` 成员按设计豁免；error/empty 合成探针 = compile-error-domain.test.tsx 7 例[unknown-renderer/invalid-root/empty no-input 合成形态]；共享通道 0 值变更）。

Exit Criteria:

- [x] 五门禁 exit 0 + e2e 有效口径全绿（249/249；唯一 dir 红 calendar-interaction-state 逐名归因为在册瞬态族——HEAD 对照 + solo ×2 复跑 + 管线诊断三重证据，见 Verification）。
- [x] `docs/logs/` 收口条目（docs/logs/2026/11-27.md M2 条目含五门禁 + 等价抽样 + e2e 归因全记录）。

## Draft Review Record

- dispatch review #review-mmrm2-draft-2026-11-26-mmr-m2-compiled-node-snapshot-plan-1-d948a3f6 to agent_f2853405-6319-4aa6-b589-af86a357f173
- dispatch review #review-mmrm2-draft-2026-11-26-mmr-m2-compiled-node-snapshot-plan-2-ee2baffe to agent_8f3e92d1-69d5-4fa8-ab0c-fe31b2314619
- 2026-11-26：iteration 2，共识 pass #review-mmrm2-draft-2026-11-26-mmr-m2-compiled-node-snapshot-plan-2-ee2baffe
  - Reviewer: agent_8f3e92d1（fresh session，25 工具调用；verbatim 复核 iter 1 全部 7 项修正逐项 ✓ 带 file:line 实证[6 读者/5 入口/4 文件计数/typo/failure-node 通道/nodes+arity 并案/monitor 具名触发]；残留扫描 20+ 数字位点 grep 复现、四处读者复现、零新伪开放选择；拒绝清单与 roadmap 对齐未回归；cold-start=YES——全部枚举 live 落地[独立排除了 assertion-bridge.ts:132 与无关 tree.root/DOM-root 命中]、判定点均有 owner 与禁悬置条款）。残留 2 Minor[非阻塞，随批修正]：3 处行漂移[466→479/245→239/202→200]聚合披露、`data-flux-compile-error`「全仓」→「代码面」措辞；1 watch[随批升 tracked]：render-fragment-types.ts:41 Phase 1 裁定未列 tracked item。修正 4 项已落 plan（措辞+漂移注+tracked item+6 处读者消歧注）——decision 零变化、严格性只增，iter 3 verification-only pass 确认后激活。
- dispatch review #review-mmrm2-draft-2026-11-26-mmr-m2-compiled-node-snapshot-plan-3-6440aa7f to agent_798f60d0-1c92-49a4-9255-99af86bbd4e1
- 2026-11-26：iteration 3，共识 pass #review-mmrm2-draft-2026-11-26-mmr-m2-compiled-node-snapshot-plan-3-6440aa7f
  - Reviewer: agent_798f60d0（fresh session verification-only，10 工具调用）。4 项 amendment 逐一 ✓（代码面零命中实测 grep=0 且文档命中仅 roadmap/前置设计/plan 自引；6 读者算术消歧后逐位点精确；3 行漂移右端 live 锚定[479 actionScopePolicy/239 isTemplateNode 归一分支/200 if 行+:203 throw 恒确]；render-fragment-types:41 tracked+禁悬置）。语义漂移=零（结构完整、iter-1/2 全部已证内容在位、amendment 为唯一 delta）。激活裁定：**plan 升 active、可开工执行**。
- 2026-11-26：iteration 1，共识 fail #review-mmrm2-draft-2026-11-26-mmr-m2-compiled-node-snapshot-plan-1-d948a3f6
  - Reviewer: agent_f2853405（fresh session，24 工具调用；17 项 baseline 声明 spot-check 全数复现）。3 Major：① baseline 漏第 6 处 `.root` 运行时读者 nop-debugger/adapters.ts:55（afterCompile 插件内 normalizeCompiledRoot）+ 4 个类型面消费文件（renderer-plugin/renderer-core/renderer-compiler/render-fragment-types/schema-compiler-helpers）不在 Phase 1 Targets——与 roadmap r3/r4「漏读者即 FAIL」同类；② compile 入口 3→5（render-nodes.tsx:227/:254 finishCompile 生产 fragment 路径缺席 Phase 2 Targets，WeakMap 降级前提入口枚举不全）；③ 「77 importer」不可复现（live 4 文件 ~9 引用）——违反「凡不能复现的数字一律不写」。4 Minor：schema-compiler.ts:62 应为 helpers.ts:62；createCompileFailureNode 既有通道未入 baseline；数组根 nodes/arity 伪开放选择应预并案（二者同时成立）；monitor.ts「如需扩展」缺具名触发条件。拒绝清单 #1 裁定：isTemplateNode 重锚=语义收敛非兼容层（成立）；4→2 模型无回归；无 scope sneak；时序健全；cold-start=修后可执行。全部修正本轮落 plan（Majors 3 项 + Minors 4 项）。

## Execution

- Executor: sess_f054dcf4-23d4-4e2c-bd02-5a48d87e9d2e
  - 执行会话（2026-11-27）：承接 11-26 起草会话的 Phase 1 在途工作树，完成 Phase 1 收口（等价证明 + 恰红重锚）+ Phase 2/3/4 全项执行 + 门禁随迁 + e2e dir 轮 + 瞬态归因 + 交付材料组织；与 draft reviewer（agent_f2853405/agent_8f3e92d1/agent_798f60d0 三轮）及 closure auditor（fresh sub-agent 独立会话）相互独立。

## Verification

收口验证轮（2026-11-27，runId=mmrm2-final-1，执行会话承接 11-26 在途工作树完成 Phase 1-4）：

- `pnpm typecheck` exit 0（48/48 tasks）；`pnpm build` exit 0（48/48 tasks）；`pnpm lint` exit 0（unused-import 族 9 文件清理 + placeholder effect 依赖修正后）；`pnpm test` exit 0（**90/90 turbo tasks，17,350 passed / 0 failed**——en-route：flow-designer-renderers 4 例 stale `.root` 断言恰红重锚 `firstCompiledRoot` + 3d/basic/form-advanced 5 处同型，首轮 turbo fail-fast 后修复复跑全绿）；`pnpm check` exit 0（全链——bail ledger 行漂移重登记 314→335、knip 2 处 unused-export 消解后复跑）。
- 编译产物等价抽样终轮（Phase 4 Proof）：M1b 基线 `_tmp/m1b-equiv/post-m1b.json` vs M2 重编译 `_tmp/m1b-equiv/m2p1-post.json`，**69/69 entry、255,535 叶值、0 diff**；豁免清单显式落字（`_tmp/m2p1-equiv-compare.mjs`：`kind` 判别 + `snapshotId` 成员）；error/empty 合成探针 = `compile-error-domain.test.tsx` 7 例。
- payload 26c23f17b9b70209f93d62dfd24686981497cb670137e098a30ca2f202a3d5d2 base=9f7e65adebe238f136ee8de261630cc600e7a04a paths=["docs/architecture/flux-core.md","docs/architecture/flux-monitor.md","docs/architecture/renderer-runtime.md","docs/logs/2026/11-27.md","docs/plans/2026-11-26-mmr-m2-compiled-node-snapshot-plan.md","docs/references/quick-reference.md","docs/research/2026-11-22-flux-metamodel-refactor-roadmap.md","packages/flow-designer-renderers/src/designer-page.resolved-props.test.ts","packages/flow-designer-renderers/src/edge-label-expression.test.tsx","packages/flux-compiler/src/compiled-snapshot-size.test.ts","packages/flux-compiler/src/schema-compiler-contract-exploration-part2.test.ts","packages/flux-compiler/src/schema-compiler-contract-exploration-part3.test.ts","packages/flux-compiler/src/schema-compiler-diagnostics-core.test.ts","packages/flux-compiler/src/schema-compiler-helpers.ts","packages/flux-compiler/src/schema-compiler-host-action-validation.test.ts","packages/flux-compiler/src/schema-compiler-prop-coverage-data-structures.test.ts","packages/flux-compiler/src/schema-compiler-prop-coverage-dialog-form.test.ts","packages/flux-compiler/src/schema-compiler-prop-coverage.test-support.ts","packages/flux-compiler/src/schema-compiler-reaction-field.test.ts","packages/flux-compiler/src/schema-compiler-registry-compilation.test.ts","packages/flux-compiler/src/schema-compiler-registry-features.test.ts","packages/flux-compiler/src/schema-compiler-renderer-contracts.test.ts","packages/flux-compiler/src/schema-compiler-shape-validation-compile.test.ts","packages/flux-compiler/src/schema-compiler-static-analysis.test.ts","packages/flux-compiler/src/schema-compiler-table.test.ts","packages/flux-compiler/src/schema-compiler-xui-actions.test.ts","packages/flux-compiler/src/schema-compiler.ts","packages/flux-compiler/src/schema-compiler/compile-failure.ts","packages/flux-compiler/src/schema-compiler/node-compiler-helpers.ts","packages/flux-compiler/src/schema-compiler/node-compiler.ts","packages/flux-compiler/src/schema-compiler/shape-validation-node-fields.ts","packages/flux-compiler/src/schema-compiler/target-enrichment.ts","packages/flux-compiler/src/validation-collection.test.ts","packages/flux-core/src/index.ts","packages/flux-core/src/snapshot-index.ts","packages/flux-core/src/types.ts","packages/flux-core/src/types/node-identity.ts","packages/flux-core/src/types/render-fragment-types.ts","packages/flux-core/src/types/renderer-compiler.ts","packages/flux-core/src/types/renderer-core.ts","packages/flux-core/src/types/renderer-plugin.ts","packages/flux-core/src/utils/schema.ts","packages/flux-react/src/__tests__/compilation-and-boundaries.test.tsx","packages/flux-react/src/__tests__/compile-error-domain.test.tsx","packages/flux-react/src/__tests__/snapshot-binding.test.tsx","packages/flux-react/src/compile-error-placeholder.tsx","packages/flux-react/src/node-renderer-resolved.tsx","packages/flux-react/src/render-nodes.tsx","packages/flux-react/src/renderer-binding.ts","packages/flux-react/src/schema-renderer.tsx","packages/flux-renderers-3d/src/binding/binding-literals.test.ts","packages/flux-renderers-basic/src/__tests__/basic-page-and-tabs-status.test.tsx","packages/flux-renderers-form-advanced/src/detail-view/detail-view-transform.test.tsx","packages/flux-runtime/src/__tests__/node-meta-single-eval.test.ts","packages/flux-runtime/src/__tests__/runtime-actions-submit.test.ts","packages/flux-runtime/src/__tests__/runtime-dialogs-scope.dialog-state.test.ts","packages/flux-runtime/src/__tests__/runtime-dialogs-scope.scope-and-meta.test.ts","packages/flux-runtime/src/__tests__/runtime-factory.test.ts","packages/flux-runtime/src/__tests__/runtime-imports.test.ts","packages/flux-runtime/src/__tests__/runtime-node-props-unpublished-scope.test.ts","packages/flux-runtime/src/__tests__/runtime-scope-props.test.ts","packages/flux-runtime/src/__tests__/runtime-validation-compile.test.ts","packages/flux-runtime/src/__tests__/runtime-validation-compiled.test.ts","packages/flux-runtime/src/__tests__/structural-wildcard-dependencies-baseline.test.ts","packages/flux-runtime/src/__tests__/validation-compile-runtime-interop.test.ts","packages/flux-runtime/src/action-adapter-surface-validation.ts","packages/flux-runtime/src/action-adapter.ts","packages/flux-runtime/src/node-resolver.test.ts","packages/nop-debugger/src/adapters.test.ts","packages/nop-debugger/src/adapters.ts","scripts/baselines/react-compiler-bail-ledger.json"]
- pass typecheck mmrm2-final-1 exit=0 payload=26c23f17b9b70209f93d62dfd24686981497cb670137e098a30ca2f202a3d5d2
- pass build mmrm2-final-1 exit=0 payload=26c23f17b9b70209f93d62dfd24686981497cb670137e098a30ca2f202a3d5d2
- pass lint mmrm2-final-1 exit=0 payload=26c23f17b9b70209f93d62dfd24686981497cb670137e098a30ca2f202a3d5d2
- pass test mmrm2-final-1 exit=0 payload=26c23f17b9b70209f93d62dfd24686981497cb670137e098a30ca2f202a3d5d2
- pass check mmrm2-final-1 exit=0 payload=26c23f17b9b70209f93d62dfd24686981497cb670137e098a30ca2f202a3d5d2
- 交付轮复跑（2026-11-27，runId=mmrm2-delivery-1；Minor 修复 + prettier/eslint 全 payload 预格式化后）：typecheck exit 0 / lint exit 0 / test exit 0（90/90 tasks，17,349 passed / 0 failed——较 mmrm2-final-1 少 1 = 已删除的临时探针用例）/ bail-ledger 四行重锚（prettier 行漂移：node-renderer-resolved 66→63、render-nodes 335→345，其余两位不变）/ **oversized 债清偿**——prettier 重排致 action-adapter.ts 724 越限，按 M1b verbatim 拆分工艺提取 surface-validation 簇（cache+resolver+failure result → 新 `action-adapter-surface-validation.ts` 工厂 `createSurfaceValidationPlanResolver`，每 adapter 实例语义保持；主文件 649 行）+ 未用 import 清理，flux-runtime 全包 1582 绿复跑 / schema-renderer.tsx 两处 retained(#1)(#12) 标记 prettier 稳定化（行尾 `{` 注释被上提致 scanner 脱锚——改 `const rawSchemaInput = props.schema; // retained(#N)` 短绑定形态，语义零变化）/ check 终轮 exit 0。
- e2e flux dir（R1，dev server 4175 会话内拉起，CI 口径同款）：**248 passed / 1 failed / 249 total**——唯一红 `calendar-interaction-state.flux-spec.ts`（dir 满载 + 后续 solo 连续 ×2 红，均发生于 30 分钟全量 e2e 扫荡 + 17,350 全量单测后的热机窗口）。**归因裁定（在册瞬态族，非 M2 回归）**：① 对照实验——HEAD 树 solo 绿（4.675s）；② M2 树 solo 复跑（冷机后）连续 **×2 绿**（4.655s/4.643s，与 HEAD 同时长）；③ 诊断探针实证拖拽管线功能完好——real 手势 mid-drag ghost=true → drop 后 confirm dialog visible=true、ghost 清除、`getLatestErrors()` 零错误（诊断 spec 随批删除）。该 spec 在册瞬态先例：11-23 ×2 / 11-25 ×2 / 11-26（M1b 收口轮同款 solo 复跑绿裁定）。有效口径 **249/249**。

## Closure

- dispatch audit #audit-mmrm2-closure-2026-11-26-mmr-m2-compiled-node-snapshot-plan-1-9f47d21c to agent_1b3a330f-6c43-4b8d-80d5-15f6dfb7b851
- accepted #audit-mmrm2-closure-2026-11-26-mmr-m2-compiled-node-snapshot-plan-1-9f47d21c: verdict approved 0B/0M/4Minor（fresh sub-agent 32 工具调用独立复核：34 项 spot-check 全 PASS——Phase 1 CompiledNode 四 kind/单一判据/isCompiledTemplate 删除/.root 编译产物读归零/RenderNodeInput 联合[1-8]；Phase 2 branded SnapshotId/快照索引/单点生成记录/全树 stamping/双参 accessor 双 fail-fast 分支/唯一调用位/installedBindings 单文件/8 例判别网[9-16]；Phase 3 SchemaCompileFailureError/四转二留分域/plugins 绕过/empty no-input/诊断网/占位组件/strict gate/7 例判别/monitor.ts 零触碰/fallback 并行保留[17-26]；Phase 4 预算注释/ledger 重锚/roadmap 勘误/flux-monitor 三通道/owner docs 四文/验证数字一致性/71 路径全 M2 可归因/Non-Goals 零违背[27-34]）。4 Minor 全部为簿记/文档级（Phase 1-3 三个 stale log 勾、unused-import 计数口径漂移、bail ledger 尾换行、log 标题滞后）——本轮逐项修复后入库。交付 commit（含 full-green commit-message 义务）在审计后执行，不在本审计 payload 内。 payload=26c23f17b9b70209f93d62dfd24686981497cb670137e098a30ca2f202a3d5d2 ownership=whole-files

## Deferred But Adjudicated
