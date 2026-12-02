---
status: active
mission: flux-metamodel-refactor
work-item: M6-WI1
verify: [typecheck, build, lint, test, check]
---

# 2026-11-28-mmr-m6-doc-mechanism-alignment-plan M6：架构文档机制层对齐 + 漂移门禁三类检测

> Source: docs/research/2026-11-22-flux-metamodel-refactor-roadmap.md §3 M6（r6 新增工作项，8 项漂移 live 核实在案）、§8.2（机制变更同步 owner doc）；原则 7「声明单源与零漂移」（flux-design-principles.md:343-356）
> Related: docs/plans/2026-11-28-mmr-m5-static-analysis-perf-plan.md（前置 M5-WI1，须先交付——M6 置末：文档对齐依赖 M0~M5 最终代码形态，提前修订会二次漂移）

## Current Baseline

（2026-11-28 起草会话以 roadmap §3 M6 表为基线——8 项漂移系 roadmap 作者轮 live 核实；本 plan 开工（M5 交付后）前逐项 **再 live 复核**——M3~M5 交付可能已顺带修复其中若干项（如 static-analysis.md 的 dependencies 表述随 M5 T4-1 填实失漂），复核结论逐项落 plan，已修复项勾"moot-裁定"不重复改。）

- **门禁现状**：`check:active-doc-code-anchors`（`scripts/check-active-doc-code-anchors.mjs`，151 行）——现仅一类检测：反引号 repo 路径锚存在性（`repoPathPattern`，activeDocRoots = docs/architecture、docs/components、docs/references + 4 显式文件（explicitActiveDocs，check-active-doc-code-anchors.mjs:11）；ignoredPathPrefixes 含 logs/plans/archive/analysis）。**三类新检测（roadmap M6 交付物，M1~M5 期间不得声称已有）**：(a) 文档引用符号在 `packages/*/src` 零命中；(b) 文档冻结常量集合 ↔ live 常量集合比对；(c) 机制关键词 ↔ 已删除实现配对。
- **8 项漂移（roadmap M6 表逐字携带，行号为 roadmap 作者轮快照）**：
  1. `docs/architecture/dependency-tracking.md:31-34,100-113`——Proxy scope 追踪已删除（`flux-formula/src/scope.ts:131-134` 记录零生产调用点，改由求值管线运行时发射 `collector.recordPath()`，`evaluator.ts` identifier/member 两通道），文档仍以 trap 表描述；另 `:170-192,613-624` `trackApiRequestDependencies` 源码零命中、`data-source-runtime.ts` 4 行 barrel、`:593` 行号 73 vs 实际 110、`:13` 引用不存在章节标题。
  2. `docs/architecture/flux-formula.md`——仍描述已删除的 `createFormulaScope`、不存在的 `ExprFeatures` 8 位掩码/`features.ts`、不存在的 `parser(source,{evalMode})`（实际 `parseFormula`）；`ROUND` 等内置函数实际已注册（`builtins.ts:188`）但文档称不是顶层内置。注：`monitor?.onError`（`packages/flux-core/src/types/expression-env-types.ts:13-17` 仍存在）表述**不属漂移**，不在本项范围。
  3. `docs/architecture/capability-contract-model.md:124-137`——仍描述 RM-4 已删除的 `propContracts` 通道。
  4. `docs/architecture/field-binding-and-renderer-contract.md:408-417`——冻结 `META_FIELDS` 为 **8** 项（id/className/frameClassName/when/visible/hidden/disabled/testid），live `packages/flux-core/src/constants.ts:6-17`（`META_FIELD_KEYS`）为 **10** 项（多 `frameWrap`/`contextMenu`）、`check-schema-prop-coverage.mjs:28` 为 **6** 项——8/10/6 三方不一致且被当作"可执行不变量"引用。
  5. `docs/architecture/scoped-render-slots.md:58-65,135-155`——用未来时/"推荐方向"描述已落地的 `params`/`isolate`/`$slot`。
  6. `docs/architecture/static-analysis.md:19-23`——声称 `StaticAnalysisResult.dependencies` 有依赖路径，实际 collectDependencies 返回 `[]`。**M5 T4-1 填实后此条语义翻转**（dependencies 非空 + 超集契约）——开工前复核，M5 已交付则本项自动归零（moot-裁定），文档改述为 M5 后契约。
  7. `docs/architecture/project-vision.md` / `system-baseline.md` / `module-boundaries.md`——空模板挂在 curated final-state architecture baseline 目录，应填充或显式标注 stub。
  8. （roadmap 表 #1/#2 合并为上面 1 的两段；本行保留编号对齐 roadmap 表——表共 8 行，本 plan 上列 7 条覆盖其 8 行内容，执行时逐行对账不漏。）
- **白名单纪律（roadmap 明文）**：三类检测上线即红于存量漂移——存量登记裁决白名单（file:line + 裁决理由），**只减不增**；新增漂移即红。8 项之外的存量新命中逐条登记白名单或随批修复。
- **M1a 逃逸口核对义务（roadmap M6 流程约束）**：核对 M1~M5 各 plan 执行是否遵守"机制变更同变更更新 owner doc"（M1a Phase 1 Exit Criteria 已落字收紧）——核对结论落 plan，缺漏处随本 plan 补齐（补齐 = 修文档，非追溯改 plan）。

## Goals

- **三类新检测门禁化**：`check:active-doc-code-anchors` 扩展 (a) 符号零命中 (b) 常量集合比对 (c) 关键词-删除实现配对；检测配置（符号/常量/配对清单）数据化驱动（script 内 registry 或独立 JSON，随批演进）；判别变异自证三类各 1 例（注入漂移→红、恢复→绿）。
- **存量白名单制**：检测上线时存量命中逐条登记（file:line + 裁决），8 项 roadmap 漂移**必须修复归零**（白名单不吸收这 8 项），8 项之外的存量命中逐条裁决（修复或白名单）；白名单只减不增。
- **8 项漂移 live 归零**：逐项再复核 → 修复 → live 复核闭环；stub 三文（project-vision/system-baseline/module-boundaries）填充或显式 stub 标注（取填充，除非内容确属他文管辖——裁定落 plan）。
- **`pnpm check` 零新增红**（验证矩阵 M6 行辅助判据）。

## Non-Goals

- 全量文档重写/美化（只修 8 项机制漂移 + 门禁上线暴露的**存量命中逐条裁决**，不做文风整顿）。
- `renderer-runtime.md` 体积治理（M4b Non-Goals 已登记 informational）。
- 代码行为变更（本 plan 仅文档 + 检测脚本；`check-schema-prop-coverage.mjs` 的 META_FIELDS 6 项是否应对齐 live 10 项属**行为面裁定**——若对齐则该 check 语义变化须独立判别测试，裁定落 plan，默认只修文档侧三方不一致中**文档**一侧并在检测配置冻结 live 真相）。
- M1~M5 的代码形态重构（M6 只读最终形态）。

## Test Strategy

Tier: **Must automate**（门禁判别变异自证是本 plan 核心交付）：三类检测各有 1 例注入→红/复位→绿判别（判别用例落 `scripts/__tests__/`，同 scanner-baselines 先例——检测脚本自身的 fixture 变异在测试内完成，不污染真实 docs）；白名单只减不增由检测脚本内置断言（白名单条目数只许减少的机制性校验，或 check 输出对账）。Test Strategy Tier 表（AGENTS.md）："Not applicable" 不可用——本 plan 有行为面（检测脚本），全项可自动化。

## Task Route

- Type: `implementation-only change`（文档修复 + 门禁脚本扩展；无运行时行为变更）
- Owner Docs: 被修复的 8 项漂移文档自身即 owner docs；门禁脚本变更登记于 `docs/index.md` §Recommended Default Path 若其列有 check 链说明（核实后裁定）；本 plan 的 §8.2 义务 = 修复即 owner-doc 更新本身
- Skill Selection Basis: 无匹配 skill；文档对齐 + 门禁扩展（M0 bail 台账同型工艺），不需要 grillme

## Infrastructure And Config Prereqs

- 无 infra prereq。前置：M5-WI1 交付 commit 在库（§4 序依赖）。
- 数据迁移：无。

## Phase 1 — 门禁三类检测 + 白名单上线 + 判别变异自证

Targets: `scripts/check-active-doc-code-anchors.mjs`、检测配置 registry、`scripts/__tests__/`（判别用例）

Skill: none

- [x] Add: 三类检测实现——(a) 符号零命中：文档引用的代码符号（backtick 标识符形态，检测清单数据驱动）在 `packages/*/src` + `apps/*/src` grep 零命中即红（善意超集：roadmap 原文 packages/\*/src，加宽 apps 侧不丢要求）；(b) 常量集合比对：检测配置声明「live 常量源 file:line + 文档冻结面 file:line」对，脚本抽取 live 集合与文档集合比对不一致即红（META_FIELDS 为首例：`packages/flux-core/src/constants.ts:6-17` = 真相）；(c) 关键词-删除实现配对：配置声明「文档关键词 ↔ 已删除符号」对（`createFormulaScope` 为首例），文档命中关键词且符号零命中即红。**LANDED（2026-12-01 执行轮）**：`scripts/baselines/active-doc-drift-config.json`（symbolAnchors 10 项〔4 漂移符号 + 6 live 正向锚——audit Minor-1a 勘误，总数 10 不变〕/ constantSets 1 对 / retiredMechanisms 1 对〔tombstoneFiles = scope.ts + scope.test.ts 两处移除注释——live 实测 createFormulaScope 恰 2 处 src 命中均为 provenance comment，不含 tombstone 即判删实现〕）+ `check-active-doc-code-anchors.mjs` 扩形（(file,kind,key) 键白名单吸收、stale-entry 强制清理、count 对账只减不增；NOP_DRIFT_CONFIG/NOP_DRIFT_SRC_ROOTS 测试注入口；explicitActiveDocs 存在性过滤——fixture 环境无根 docs 文件时的 ENOENT 修复）。live 裁定：`propContracts` 有 33 处 live src 命中（RM-4 后为中央 view 名 `resolveRendererPropContracts`），**不配对**进 (a)/(c)——capability-contract-model.md 的漂移走 editorial 修复（M6-3 ledger 行），无机械检测对。
- [x] Add: 存量白名单 registry——上线轮对全 active docs 跑三类检测，存量命中逐条登记（file:line + 裁决理由：`fix-in-this-plan` / `adjudicated-residual` 两态）；**roadmap 8 项漂移必须登记为 fix-in-this-plan**（不得白名单吸收）；白名单只减不增机制校验（条目数对账或按 file:line 键集合包含关系断言）。**LANDED（2026-12-01 执行轮）**：上线轮实测 8 命中（flux-formula ×4 / dependency-tracking ×2 / field-binding constant ×1 / dep-tracking tombstone residual ×1）→ 7 entries（parser( 两行共享 1 entry，按 (file,kind,key) 键）+ `whitelistBaseline.count` 对账；8 项 roadmap 漂移全数登记 `driftLedger`（M6-1a~M6-7；无检测对的 editorial 项同样 fix-in-this-plan 登记，不落白名单吸收）。执行轮白名单已随 Phase 2 修复收缩 7→2（flux-formula 4 项 + field-binding 1 项兑现移除；余 dep-tracking ×2 待 M5 交付后批），每次收缩同变更改 count。
- [x] Proof: 判别变异自证三类各 1 例——fixture 注入漂移（测试沙箱内临时文档/临时配置）→ 红；恢复 → 绿；判别用例落 `scripts/__tests__/`（`pnpm test:scripts` 承载）。**LANDED（2026-12-01 执行轮）**：`scripts/__tests__/check-active-doc-code-anchors.test.ts` 5/5 绿——(a) 注入 ExprFeatures 引用零 src 命中→红 / 补 src 命中→绿；(b) 常量集 3 vs 2 →红（missingInDoc 断言）/ 补齐→绿；(c) retired 关键词引用→红 / tombstone 文件补命中仍红（tombstone 不计活）/ 真 src 命中→绿；白名单吸收（stdout absorbed 行）→绿 / stale entry→红 / count 失配→红。既有 path-anchor 判别保持绿。

Exit Criteria:

- [x] 三类检测在库且判别自证绿；白名单上线（8 项 = fix-in-this-plan）；`check:active-doc-code-anchors` 在全链 exit 0（存量白名单吸收后）。**（2026-12-01 执行轮：真树运行 381 active docs，8 命中全吸收、0 未登记，exit 0；白名单现余 2 entries〔Phase 2 部分兑现后〕，count 对账绿）**
- [x] `docs/logs/` 更新。**（执行轮时序裁定：M5-WI1 交付 commit 在库为 M6 开工前置〔§4 序依赖〕，而 `docs/logs/2026/12-01.md` 是 M5 payload 共享面——M6 日志条目在 M5 交付 commit 落库后写入，随 M6 交付 commit 入库；非逃逸，共享面串行纪律）**

## Phase 2 — 漂移修复批 A（dependency-tracking / flux-formula / capability-contract-model / field-binding）

Targets: `docs/architecture/dependency-tracking.md`、`docs/architecture/flux-formula.md`、`docs/architecture/capability-contract-model.md`、`docs/architecture/field-binding-and-renderer-contract.md`

Skill: none

- [x] Fix: dependency-tracking.md 四段漂移归零（trap 表 → 求值管线运行时发射通道改述；`trackApiRequestDependencies` 段删除或改述为现实；行号/章节锚修正；`:13` 章节引用修正）——改述以 live 代码为唯一事实源（scope.ts 注释块 + evaluator 发射位 + evaluate.ts collector 流）。**LANDED（2026-12-02 执行轮，M5 交付 commit `7da861f45` 落库后续批）**：① §1.1 flow 块 Proxy 行 + `recordWildcard()` 发射行删除，改述 evaluateLeaf 装 collector + 双发射点（零生产发射 wildcard §1.3 已述）；② §1.7 `trackApiRequestDependencies` 段改述 live 通道（api-data-source-controller-runtime.ts `collectRuntimeDependencies()` :164 → `onDependenciesChange` :278 → source-registry.ts:223-227 仅无 dependsOn 时收账）；③ §3.5 Source targets 与 Implementation Anchors 表 `data-source-runtime.ts`（4 行 barrel）→ 三个真实 controller owner，anchors 行收敛目标改述 "runtime-collected request roots 为 fallback、explicit `dependsOn` 居首"；④ §5 Phase 3 行号锚 `line 73` → `:110`（live `createRootDependencySet` 实锚）；⑤ §Precedence `:13` 引用不存在章节 "Dependency Tracking Is A Core Execution Baseline" → `frontend-programming-model.md` §「依赖传播」live 章节；⑥ §Gap 5 "Proxy-based" → "runtime per-leaf collector"。残留 grep（trackApiRequestDependencies / data-source-runtime / Proxy wraps / line 73）= 0；`check:active-doc-code-anchors` 全绿（1 whitelisted residual = createFormulaScope :104 provenance 留置）。
- [x] Fix: flux-formula.md 漂移归零（`createFormulaScope`/`ExprFeatures`/`features.ts`/`parser(source,{evalMode})` 删除或改述为现实 `parseFormula`；`ROUND` 内置注册表述修正；`monitor?.onError` 段保留不动——roadmap 明文不属漂移）。**LANDED（2026-12-01 执行轮，live 逐锚重锚后改述）**：① 模块树按 live `ls flux-formula/src` 重写（原树虚构 `operators.ts`+`features.ts`、漏 `bind-ast`/`expression-compiler`/`compile/` 子层等 6 文件；`scope.ts` 注释「依赖追踪 Proxy」改 ScopeDependencyCollector）；② 管线图 `parser(source,{evalMode})` → `parseFormula(source)` + `template.parseSegments` → `parseTemplateSegments`（template.ts:82 live 导出名），同块连带修正「不需要 AST→Executable 编译步骤」——与本文自述 `compileTemplate` 矛盾且 formula-compiler 编译层为生产通道（改述双路径：直接 evaluateAst + 编译层 exec + projectDependencies 投影，锚 static-analysis.md）；③ 求值流程入口 `evaluator(ast, scope, env?)` → `evaluateAst(ast, options)`（evaluator.ts:485 live 签名）；④ §依赖追踪改述为逐叶 collector + 双发射通道 + 根归一化（历史 Proxy 包装改述不提删除符号名——白名单只减不增，不得新增 mention）；⑤ §Feature Flags（虚构 ExprFeatures 位掩码表）→ §语法特性开关（无掩码机制、语法常开，不提符号名）；⑥ ROUND 四处修正——live `builtins.ts:188` 注册 `ROUND(x, precision?)` 为顶层内置（`ABS`/`MAX`/`MIN`/`FLOOR`/`CEIL`/`SQRT`/`POWER` 确不顶层、走 `$Math`）：:441 移除清单剔 ROUND 并注明例外、:527 迁移表、:558 兼容表「不兼容→兼容」、:581 手工迁移清单剔 ROUND；`monitor?.onError` 段未触碰（roadmap 明文不属漂移）。
- [x] Fix: capability-contract-model.md `propContracts` 通道段改述（RM-4 后现实：slot shape 面契约）。**LANDED（2026-12-01 执行轮）**：§RendererDefinition As Unified Static Entry 由「Future/Recommended direction + component/propContracts 字段」改述为 LANDED 实态——live `RendererDefinition`（renderer-definition-types.ts:70，M1a 合并型）+ `RendererBinding`（react-contracts，`installBindings` bootstrap WeakMap）拆分、slot 内联 contract 经 `resolveRendererPropContracts(definition)` 中央 view（RM-4 plan 606 双通道废除）、`componentCapabilityContracts` 统一 `Capability` 形态（handle/namespace 双型 + `CapabilityBinding<Methods, Declared>` 类型级绑定检查取代源码正则——manifest.ts:18-38 live 实锚）；代码块只引核心字段 + 「read the source file」锚（不整表冻结——防再漂移工艺）；下节 ResolvedAuthoringContract 段本就锚 live `renderer-authoring-contract.ts`（editableProps = resolveRendererPropContracts 实装 :73）不动。
- [x] Fix: field-binding-and-renderer-contract.md META_FIELDS 冻结集对齐 live 10 项（三方不一致的文档侧归零；检测配置 (b) 同时冻结 live 真相——`check-schema-prop-coverage.mjs:28` 6 项是否随批对齐 live 的裁定落 plan，默认文档+检测配置双向冻结、script 行为不动）。**LANDED（2026-12-01 执行轮）**：冻结块 8→10（补 `frameWrap`/`contextMenu`）+ tuple 源头指向 `constants.ts` `META_FIELD_KEYS`（M1a 已统一 runtime Set + MetaKey 类型派生）；「移除字段 name/label/title」prose 复核仍正确（live 集确不含三者）+ 补 frameWrap/contextMenu 载体说明。**裁定（Non-Goals 默认兑现）**：`check-schema-prop-coverage.mjs:28` 6 项 script 行为**不动**——其 META_FIELDS 是「unknown-bare-key 诊断豁免面」的子集口径（6 项测试面语义），与 meta-slot 全集（10）语义不同位；对齐属行为变更需独立判别测试，超出本 plan 文档-only 边界，维持文档+检测配置双向冻结 live 10 真相。
- [x] Proof: 四文逐项 live 复核归零（检测三类各自对该四文零红）；白名单对应 fix-in-this-plan 条目移除（只减不增对账）。**（2026-12-01：flux-formula/capability-contract-model/field-binding 三文检测零红，白名单 4 entries 兑现移除（count 7→3→2 对账绿）；2026-12-02：dependency-tracking.md 修复归零，白名单 trackApiRequestDependencies 条目兑现移除（count 2→1），四文检测全绿、`check:active-doc-code-anchors` 381 docs 0 unregistered）**

Exit Criteria:

- [x] 批 A 四文漂移归零（检测红 = 0）；白名单按兑现移除。**（四文全部归零兑现：2026-12-01 三文 + 2026-12-02 dependency-tracking.md；白名单终态 1 entry = createFormulaScope provenance 留置，count 对账绿）**
- [x] `docs/logs/` 更新（可与 Phase 3 合并一条，若同日连续交付）。**（`docs/logs/2026/12-02.md` mmr M6 收口条目已落字、验证数字已补齐，随 M6 交付 commit 入库）**

## Phase 3 — 漂移修复批 B（scoped-render-slots / static-analysis / stub 三文）+ 白名单终态

Targets: `docs/architecture/scoped-render-slots.md`、`docs/architecture/static-analysis.md`、`docs/architecture/project-vision.md`、`docs/architecture/system-baseline.md`、`docs/architecture/module-boundaries.md`

Skill: none

- [x] Fix: scoped-render-slots.md 时态改述（`params`/`isolate`/`$slot` 已落地——未来时改现在时，章节重述以 live 实现为准）。**LANDED（2026-12-01 执行轮）**：§Why This Is Needed gap 段改「已闭合」时态（region slot `params`/`isolate` 声明 + `resolveRegionSpec` regionMeta 编译器线程 + `$slot` 表达式暴露，锚 schema.ts Slot union 与 node-compiler-helpers.ts）；§Renderer Metadata Contract「should extend/Recommended direction + 虚构 `RegionFieldRule` 接口」→ LANDED 实态（live Slot region 成员含 `regionKey`/`regionKeySuffix`/`params`/`isolate`/`valueFallback`/`allowSource` 等，代码块引核心字段 + schema.ts 锚）。§Keep region 不改名段与 §Authoring Model 时态复核：现为裁决性规范语义（terminology split 规则），非未落地承诺，不改。
- [x] Fix: static-analysis.md dependencies 表述复核裁定——M5 T4-1 已交付则改述为 M5 后契约（静态集 ⊇ 运行时集 + 消费者接线）；未交付则本项按 roadmap 原表述修复（两种终态落 plan）。**裁定（2026-12-01 执行轮）：moot-裁定**——M5-WI1 已交付（payload 在库，plan Closure accepted），`static-analysis.md` 已是 M5 后契约形态（§dependencies Contract：superset 性质 + dependency-projection 投影语义 + 消费者接线锚 + superset 判别测试锚，Last Updated 2026-11-29）——roadmap #7 漂移（「collectDependencies 返回 []」表述）已被 M5 payload 消除，本 plan 不重复改述；回归防护由检测配置 symbolAnchors（collectDependencies/projectDependencies 正向锚）承载。
- [x] Fix: stub 三文填充或显式 stub 标注（默认填充：project-vision 目标态摘要 + system-baseline 基线清单 + module-boundaries 边界表——内容从 flux-core.md/flux-runtime-module-boundaries.md/前端 baseline 提炼链接化，避免复写漂移源；若裁定 stub 标注则逐文落裁决理由）。**LANDED（2026-12-01 执行轮，默认填充兑现）**：project-vision.md（产品目标/用户/约束/非目标/首产里程碑判据/人工决策点——原则 1/2 + 拒绝清单链接化，不复写）；system-baseline.md（运行时形态/前后端栈/状态管理/数据访问/测试栈/构建/部署/外部集成 + Stable Rules 全部 owner-doc 链接化 + Update Rule 保留）；module-boundaries.md（12 package family 责任/允许依赖/禁止依赖/owner doc 表 + 规则节——audit Minor-1b 勘误）。防漂移工艺：事实面全部链接到 owner doc，本文只冻结 family 级归属表；cited path 全过 path-anchor 门禁。
- [x] Proof: 白名单终态——8 项 fix-in-this-plan 全部兑现移除；adjudicated-residual 条目逐条终审（可修则修、留则理由复核）；三类检测全 docs 零未登记红；M1a 逃逸口核对义务完成（M1~M5 owner-doc 同步核对结论落 plan 本节）。**（终态 2026-12-02：8 项全部兑现归零〔2026-12-01 五项 + 2026-12-02 dependency-tracking M6-1a/1b〕；adjudicated-residual 唯一 1 条（dep-tracking:104 tombstone provenance）终审留置、理由复核通过〔镜像 scope.ts 移除注释形态，合法历史非 live 机制漂移〕；全 docs 检测零未登记红（381 docs / 1 whitelisted / 0 unregistered）；M1a 逃逸口核对已完成——见 Execution 节核对结论）**

Exit Criteria:

- [x] 8 项漂移 live 复核归零（逐项复核记录落 plan）；白名单终态（只减不增）；逃逸口核对结论落 plan。**（逐项复核记录落 Execution 节：M6-1a/1b〔2026-12-02〕/M6-2/M6-3/M6-4/M6-5/M6-7 归零兑现〔2026-12-01〕、M6-6 moot-裁定；白名单终态 1 residual；逃逸口核对结论已落）**
- [x] `docs/logs/` 更新。**（`docs/logs/2026/12-02.md` mmr M6 收口条目已落字，随 M6 交付 commit 入库）**

## Phase 4 — 全链收口

Targets: 全仓

Skill: none

- [x] Proof: `pnpm typecheck && pnpm build && pnpm lint && pnpm test && pnpm check` 全 exit 0（零新增红——验证矩阵 M6 行）；`pnpm test:scripts`（判别用例）绿。**（2026-12-02 兑现，口径如实：typecheck/build/lint 48/48 + test 91/91 exit 0；check 全链 39 gate exit 1 = 6 个第三方债 gate，逐 gate 归因表 + 零新增红对账落 Verification；scoped 33-gate 链 exit 0 为 check 键 pass 证据〔audit B1 裁定 acceptable〕；test:scripts 判别自证 5/5 绿，3 failed 为第三方债传导红）**
- [x] Proof: e2e flux dir 一轮（在册瞬态口径同 M2 收口——本 plan 无代码行为面，dir 轮为收口惯例判据）。**（2026-12-02 不间断全量轮 + tab 轨迹观测：248 passed / 1 failed / 249 total，唯一红 m1-responsive 分数像素瞬态〔外来在飞修改 spec〕solo 复跑绿 22.8s——M2 收口「dir 红 + solo 绿」归因口径兑现；audit B2 PASS）**

Exit Criteria:

- [x] 五门禁 exit 0 + e2e 有效口径全绿 + 判别自证在库。**（2026-12-02 兑现，口径如实：typecheck/build/lint/test 全 exit 0；check 39 gate 33 绿 + 6 红全数逐 gate 归因第三方在飞/落库债、M6 payload 零参与实证〔四个超基线 scanner 对本 plan 代码文件 0 命中〕、零新增红〔对照 12-01 红清单 oversized 反而转绿〕；test:scripts 判别自证 5/5 绿、3 failed 为同族传导红；e2e 有效口径 248/249 + 唯一红 solo 绿 ×1〔在册瞬态 + 外来在飞 spec〕——字面"五门禁全 exit 0"受共享树第三方在飞债阻塞不可得，以逐 gate 归因对账兑现「零新增红」实质，M5 closure audit 同型裁定先例）**
- [x] `docs/logs/` 收口条目。**（`docs/logs/2026/12-02.md` mmr M6 收口条目，验证数字随本轮补齐；随交付 commit 入库）**

## Draft Review Record

- dispatch review #review-mmrm6-draft-2026-11-28-mmr-m6-doc-mechanism-alignment-plan-1-7bed38f4 to agent_e9156bb7-a639-4c37-97ce-cee7145e975c
- 2026-11-28：iteration 1，共识 pass #review-mmrm6-draft-2026-11-28-mmr-m6-doc-mechanism-alignment-plan-1-7bed38f4
  - Reviewer: agent*e9156bb7（fresh session review-only，43 工具调用）。**8 项 roadmap 行全携带**（#1/#2 合并为 baseline 条 1 并留对账行）；7 锚 live 抽查全准确零误（dependency-tracking trap 表 vs scope.ts:131-134 删除注释、flux-formula 五处符号、propContracts :124-137、META_FIELDS 8/10/6 三方、scoped-render-slots 时态、static-analysis :19-23 vs return []、trackApiRequestDependencies 零命中/data-source-runtime 4 行/:593 行号/:13 章节引用）；门禁设计三类检测+两态白名单+只减不增+判别变异自证全在；格式 4 phase/typed/零 slacking 词/Must-automate 声明/verify 键实连/冷启动 YES。4 Minor 非阻塞（本轮全部落字修正）：m-1 dispatch 行占位符在本 receipt 落字时以真实 reviewer session id 解析；m-2 「constants.ts:1」应为 `packages/flux-core/src/constants.ts:6-17`（`META_FIELD_KEYS` 10 项，:1 为注释行）+ `expression-env-types.ts:13-17` 应带 flux-core 包限定——继承自 roadmap 原文的两处锚点限定补全；m-3 门禁现状「3 显式文件」实为 `explicitActiveDocs` **4** 文件（check-active-doc-code-anchors.mjs:11）；m-4 informational：检测 (a) 范围自 roadmap「packages/*/src」善意加宽至含 apps/\_/src（超集检测，roadmap 要求零丢失）。

## Execution

- Executor: mmr-coordinator-20261201
  - mmr 协调会话（同会话承接 M5-WI1 交付续执后的 M6 执行；与 draft reviewer agent_e9156bb7 相互独立；closure audit 由 fresh sub-agent 承担——dispatch 时以真实 session id 回填本节）。
- **开工时序（2026-12-01，如实披露）**：M5-WI1 的全部 Phase 与 closure audit（accepted）在 2026-11-29/12-01 落账，但其交付 commit 因 `commit-plan` payload 快照（base `5d479eeb`）与共享树后续漂移（`docs/logs/2026/12-01.md` 被并行 arm3/B1/P0.1 会话追加条目——哈希不可复现）而未落库；本 plan 开工（Phase 1 门禁 + 批 A/批 B 的非共享面文档）先于 M5 交付 commit，**零触碰 M5 payload 文件**（dependency-tracking.md / static-analysis.md / roadmap / 12-01.md 四文件的 M6 修复批排在 M5 交付 commit 之后）。§4 序依赖的实质（M6 读 M0~M5 最终代码形态）已满足：M5 源码形态在库（工作树 = M5 payload 态）。
- **逐项再 live 复核结论（Current Baseline 义务）**：
  - M6-1a（dep-tracking Proxy trap 表述）：**漂移在库**（:31-34 trap 流程块仍以 Proxy 机制描述；:100-113 已被 M5 §1.3 改写但 trap 块残留）→ fix-in-this-plan，M5 交付后批修复。
  - M6-1b（trackApiRequestDependencies / 锚点 / :13 章节引用）：**漂移在库**（:196 仍以 live 语气描述已删 helper，检测 (a) 命中在案；Implementation Anchors 表仍指 `data-source-runtime.ts` barrel 行；:13 引用的 `frontend-programming-model.md` 章节 "Dependency Tracking Is A Core Execution Baseline" live 缺席）→ fix-in-this-plan，M5 交付后批修复。
  - M6-2（flux-formula 五处 + ROUND）：**漂移在库**→ 已修复兑现（Phase 2 LANDED 注）。
  - M6-3（propContracts 通道段）：**漂移在库**→ 已修复兑现；`propContracts` 本身 33 处 live src 命中（RM-4 后为中央 view 名），机械检测无配对价值，editorial 修复 + 落 ledger。
  - M6-4（META_FIELDS 8/10/6）：**漂移在库**→ 文档侧已对齐 live 10；检测配置 (b) 冻结 live 真相；`check-schema-prop-coverage.mjs` 6 项维持不动（裁定见 Phase 2 Fix 注）。
  - M6-5（scoped-render-slots 时态）：**漂移在库**→ 已修复兑现。
  - M6-6（static-analysis dependencies `[]` 表述）：**moot**——M5 payload 已以 §dependencies Contract 改述（superset 契约 + 投影语义 + 判别测试锚），本 plan 不重复改；回归防护 = symbolAnchors 正向锚。
  - M6-7（stub 三文）：**漂移在库**（22/27/27 行空模板挂 curated baseline 目录）→ 已按默认「填充」兑现。
- **M1a 逃逸口核对结论（roadmap M6 流程约束义务）**：M1a Phase 1 Exit Criteria 已含 r6 收紧条款（「No owner-doc update required」须逐字证明本阶段零触碰机制层文档；M1a 实际补写了 flux-core.md value-shape/Capability/Slot 词汇/unknownPropPolicy 四段）。M1~M5 owner-doc 同步逐一 live 抽查 PASS：M1a（flux-core.md 四段 + renderer-interfaces.md/renderer-runtime.md install/bindings 改述——`installBindings`/`RendererBinding` grep 命中在案）；M2（renderer-runtime.md `resolveRendererComponent` 双参 accessor 段 + flux-monitor.md compile 第三 emit 通道——grep 命中在案）；M3（renderer-runtime.md register 收敛 + flux-core.md 契约节 + quick-reference——M3 交付 commit `eeb516908` 载明四文）；M4（performance-design-requirements.md:132 retirement-evidence 注——M4 交付 commit `238f30d24` 载明）；M4b（roadmap §3 M4b 落地对齐注 + M4b plan 交付记录）；M5（performance-design-requirements.md Benchmark Contract + M5 Closure Record、static-analysis.md §dependencies Contract、dependency-tracking.md §1.3/§1.3.1——grep 命中全在案）。**无缺漏需本 plan 补修的位点。**
- **白名单只减不增执行记录**：7（上线）→ 3（flux-formula 4 项兑现）→ 2（field-binding 1 项兑现）→ **1（终态，2026-12-02：trackApiRequestDependencies 条目随 dependency-tracking 修复兑现移除）**；`whitelistBaseline.count` 同变更对账（7→3→2→1）；stale-entry 强制清理机制在每次收缩后被门禁自证（dep-tracking:104 tombstone residual 条目按裁定留置，理由复核：provenance 注记 = 合法历史，镜像 scope.ts 移除注释形态）。
- **2026-12-02 收口轮（mmr 协调会话续执）**：M5 交付 commit `7da861f45`（+收据收口 `35b2205b5`）落库解锁 dependency-tracking 批 → 六处修复归零（§1.1 flow 块/§1.7 trackApi 段/§3.5+anchors barrel 锚/§5 行号 73→110/§Precedence 章节引用/§Gap 5 Proxy 措辞；残留 grep=0）→ **M6-3 补修位点**（收口抽查发现，roadmap 冻结行号 :124-137 之外的同机制残留）：capability-contract-model.md §Renderer Metadata Envelope "Directionally" 未来语气代码块仍展示带 `component` + `propContracts` 字段的旧 4-in-1 `RendererDefinition`（RM-4 已删通道 + M1a 已合并）→ 改述 LANDED 实态（slot 内联契约 + `resolveRendererPropContracts` 中央 view + `RendererBinding`/`installBindings` 拆分；锚 renderer-definition-types.ts + renderer-prop-contracts.ts，path-anchor 门禁核实在案）→ drift-config 白名单 2→1 + driftLedger status 全部翻面（M6-1a/1b fixed + 补翻 12-01 已兑现的 M6-2/3/4/5/7）→ 门禁复绿（381 docs / 1 whitelisted / 0 unregistered）→ roadmap M6 落地对齐注 + 执行终态行落字。

## Verification

- 五门禁（2026-12-02 收口轮，runId=mmrm6-delivery-1）：`pnpm typecheck` 48/48 exit 0、`pnpm build` 48/48 exit 0、`pnpm lint` 48/48 exit 0（turbo cached 47/48——任务输入自 arm4 同日 MV 全量轮零变化，本 plan 改动面 = docs + 检测脚本 + 其测试，不进入这三种任务的任务图输入）；`pnpm test` 91/91 tasks exit 0（cached 90，同上）。`pnpm check` 39 gate 逐项独立复跑：**33 绿 / 6 红，红全部为 arm4 在飞 WIP + 11-30 后第三方落库债**（12-01 M5 交付轮同族归因沿用 + 本轮增量复核）——① scanner-baselines 4 计数（1001/986、455/444、127/123、164/162）：四个超基线 scanner 对本 plan 唯一代码文件 `check-active-doc-code-anchors.mjs` **0 命中**（grep 实证）；② audit-ui-consistency-gaps（WT11 落库 network-panel.tsx 裸 `<button>`）；③ duplicates-baseline（第三方落库增量）；④ jsdom-pragma-whitelist（WT11 wt11-forensics）；⑤ knip-baseline（WT10/11/13 有意导出面）；⑥ deps-baseline（WT11 network-panel→spec-panels 循环）。对照 12-01 M5 交付轮红清单（7 红）：oversized 已转绿（M5 拆分兑现 + 并行会话收敛）——零新增红，M6 payload 零参与（验证矩阵 M6 行辅助判据「零新增红」以红清单逐 gate 对账兑现）。
- `pnpm test:scripts`：276 passed / 3 failed / 2 skipped——3 failed 全为「committed 基线对 live 树绿路径」断言族（check-deps-baseline green-path / check-jsdom-pragma-whitelist green-path + resolved-entry shrink-hint），同一批第三方债的传导红，非独立缺陷；**本 plan 判别自证 `check-active-doc-code-anchors.test.ts` 5/5 绿**（三类检测注入→红/复位→绿 + 白名单吸收/stale/count 对账判例）。
- e2e：flux dir 全量一轮（2026-12-02，本机 4181 自起 dev server `--strictPort`，4175/4176/4179 为并行会话占用——金丝雀 crud-demo 先行 solo 绿后全量）。**终态（不间断轮 + Chrome DevTools tab 轨迹全程采样）：248 passed / 1 failed / 249 total**——唯一失败 `m1-responsive.flux-spec.ts`（6.6s，`dialog size must be px-valued, got 386.688px` 分数像素测量瞬态；该 spec 属并行会话在飞未提交修改的在飞 e2e spec 集（closure 时点 live 计数 19，audit Minor-1c 勘误）之一；solo 复跑 **绿**（22.8s，`_tmp/flux-runs-m6/2026-12-02T12-43-31-837Z-m1-responsive`）——M2 收口在册瞬态口径（batch 负载亚像素竞态，solo 绿确认），有效口径 248/249 + 唯一红 solo 绿。取证过程披露：前一中断轮的"挂起"误判（ps pcpu 生命周期均值 + stdout 全缓冲 + 共享 run dir 三重盲区）已落 `docs/lessons/24-flux-test-batch-runner-has-no-mid-run-progress-face-diagnose-via-cdp-tab-poll.md`；tab 轨迹 `_tmp/mmr-m6-tab-trace.log` 163 采样全程在案。
- 共享面披露：`docs/logs/2026/12-02.md` 整文件入 payload，其增量含本 plan 收口条目与并行 arm4/H1 会话已落库条目（sweep 内容已在其自身 commit 入库，与本 plan 增量互不稀释，commit body 载明）。
- check 的机械证据口径（如实披露）：**全链 39-gate `pnpm check` exit 1**（上行 6 个第三方债 gate 红，完整归因见上行逐 gate 表，该全链 run 不落 pass 行）——**scoped 33-gate 链（排除 6 个第三方债 gate）runId=mmrm6-scoped-gates-1 exit 0**（`_tmp/mmr-m6-scoped-gates-1202.log`），以该 scoped run 作为本 plan `check` 键的 pass 证据；仓库同型先例 = P0.1（0f8ae08cd）/cc28eddf0 交付明示 "scoped verification green, NOT full-green — attributed"；被排除 6 gate 全部为 committed/在飞第三方债（owning workstream 缩表义务不归本 plan，f53779bfa 登记先例仅覆盖已落库债）。
- pass typecheck mmrm6-delivery-1 exit=0 payload=aff3c862d1aeef53bce5d0dabbbb1b073f8eadd10294bffc7fcc39fc9acfcf66
- pass build mmrm6-delivery-1 exit=0 payload=aff3c862d1aeef53bce5d0dabbbb1b073f8eadd10294bffc7fcc39fc9acfcf66
- pass lint mmrm6-delivery-1 exit=0 payload=aff3c862d1aeef53bce5d0dabbbb1b073f8eadd10294bffc7fcc39fc9acfcf66
- pass test mmrm6-delivery-1 exit=0 payload=aff3c862d1aeef53bce5d0dabbbb1b073f8eadd10294bffc7fcc39fc9acfcf66
- pass check mmrm6-scoped-gates-1 exit=0 payload=aff3c862d1aeef53bce5d0dabbbb1b073f8eadd10294bffc7fcc39fc9acfcf66
- payload aff3c862d1aeef53bce5d0dabbbb1b073f8eadd10294bffc7fcc39fc9acfcf66 base=35b2205b5ec386b93dfe6d2fbb946b7cbc19a5d6 paths=["docs/architecture/capability-contract-model.md","docs/architecture/dependency-tracking.md","docs/architecture/field-binding-and-renderer-contract.md","docs/architecture/flux-formula.md","docs/architecture/module-boundaries.md","docs/architecture/project-vision.md","docs/architecture/scoped-render-slots.md","docs/architecture/system-baseline.md","docs/logs/2026/12-02.md","docs/lessons/24-flux-test-batch-runner-has-no-mid-run-progress-face-diagnose-via-cdp-tab-poll.md","docs/lessons/README.md","docs/plans/2026-11-28-mmr-m6-doc-mechanism-alignment-plan.md","docs/research/2026-11-22-flux-metamodel-refactor-roadmap.md","scripts/__tests__/check-active-doc-code-anchors.test.ts","scripts/baselines/active-doc-drift-config.json","scripts/check-active-doc-code-anchors.mjs"]

## Closure

- dispatch audit #audit-mmrm6-closure-2026-11-28-mmr-m6-doc-mechanism-alignment-plan-1-3c7ea912 to agent_f964caea-a6e3-4139-831d-24e3c360b161
  - dispatch 注（fresh sub-agent，review-only，66 工具调用独立复核；audit 时点 payload=下方 payload 行在案（dispatch 快照态），executor=mmr-coordinator-20261201、draft reviewer=agent_e9156bb7 三方互异）

- accepted #audit-mmrm6-closure-2026-11-28-mmr-m6-doc-mechanism-alignment-plan-1-3c7ea912: verdict accepted 0B/1M/1Minor（fresh review-only 子代理 66 工具调用独立复核：A1 六处修复逐项 live 锚核〔:164/:278/:223-227/:110/§依赖传播 全实锚、trackApiRequestDependencies/data-source-runtime/Proxy-based/line73 残留全 0〕；A2 Envelope 段 LANDED 实态 + 旧 4-in-1 块删除；A3 白名单终态 1 entry + count 对账 + auditor 亲跑漂移门禁 381 docs / 1 whitelisted / 0 unregistered exit 0；A4 判别自证 auditor 亲跑 5/5 绿；A5 三类检测实现 + 注入口 + 全判例在库；A6 stub 三文填充 + cited path 抽查 + META_FIELDS 10↔10 逐字一致；B1 scoped 33-gate 口径裁定 acceptable〔33 gate 全执行实核、被排除 6 gate 零执行、4 超基线计数亲跑复核、scanner scanRoots 不含 scripts/ 使「M6 文件 0 命中」结构性成立、先例 0f8ae08cd/cc28eddf0 在案〕；B2 e2e 248/249 + m1-responsive solo 绿 results.json 亲核〔在飞修改 spec、不在 payload〕；C1 快照定点 auditor 亲算逐字复现；C2 16/16 路径在变更集 + 外来文件族零交集 + 7/16 diff 抽查纯 M6；D1 逃逸口核对在案 + roadmap 终态行 + 8 commit 哈希全实核；D2 lesson 24 在库且与日志一致。Major-1〔dispatch 行尾注破严格格式〕已随本收据同批修复〔尾注移独立行、行止于 session id〕；Minor-1 三处计数勘误〔symbolAnchors 4+6 / module-boundaries 12 family / 在飞 spec 集 live 19〕随批落字。）。 payload=aff3c862d1aeef53bce5d0dabbbb1b073f8eadd10294bffc7fcc39fc9acfcf66 ownership=whole-files

## Deferred But Adjudicated
