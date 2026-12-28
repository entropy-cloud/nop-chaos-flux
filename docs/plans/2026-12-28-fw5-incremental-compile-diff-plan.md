---
status: active
mission: flux-runtime-performance
work-item: FW-5
verify: [verify]
---

# 2026-12-28-fw5-incremental-compile-diff-plan FW-5：增量编译/结构 diff（schema 身份变化时按子树复用 TemplateNode）

> Source: roadmap `docs/backlog/flux-runtime-performance-roadmap.md` FW-5（designer/editor 流主收益：schema 身份变化时按子树 diff 复用 TemplateNode，替代全量 re-walk）。
> Related: `packages/flux-react/src/render-nodes.tsx:152-174`（normalizedInputCompileCache：WeakMap input identity → {cacheKey, result}——**全输入粒度**缓存，输入身份一变即全量重编译；调用点 :248-251/:280-283）；`packages/flux-react/src/schema-renderer.tsx:112`；编译器实为 `packages/flux-compiler/src/schema-compiler.ts`（runtime-factory.ts:79-80 createSchemaCompiler 装配）。**身份系统两套（diff 复用必须裁决）**：①per-compile `snapshotId`（schema-compiler.ts:265 createSnapshotId）+ per-snapshot registry（:266 recordSnapshotRegistry；释放面 releaseSnapshotsOfOwner :347 / runtime-factory.ts:591）——复用旧编译子树可能引用已释放/错误 registry；②`templateNodeId`/cid 映射来自 per-compiler-instance 单调 `CompiledCidState`（flux-core/src/compiled-cid.ts:5-15；target-enrichment.ts:81-140）——混用复用/重编译树会交错 id 分配并使 byId/idPaths 失同步。TemplateNode 不可变为惯例（readonly 字段，node-identity.ts:154-230）非 Object.freeze；propsProgram/metaProgram per-node readonly。
> Honesty 注记：FW-5 收益面 = designer/editor 编辑流（高频小改 schema）；playground 只读渲染流命中率已由既有缓存覆盖，本 plan 不宣称只读流收益。若 Phase 1 inventory 证明现有调用面在 designer 流外无高频小改场景，如实登记并按 roadmap 纪律处理。

## Current Baseline

- **编译缓存现状**：normalizedInputCompileCache（render-nodes.tsx:152）按 input 对象 identity（WeakMap）+ cacheKey（runtime+compileOptions 归一）缓存**整棵编译结果**；schema-editor/designer 每次编辑产生新 schema 对象（identity 变化）→ 缓存全 miss → `schemaCompiler.compile` 全量 re-walk。
- **TemplateNode 产物**：编译产物节点树（不可变约定）；未做子树级身份/复用（compiled-cid.ts 为 id 分配计数器 + id-path 簿记（**非内容哈希**——原拟 candidate (b) 不成立，已修正）。
- **gap**：无子树 diff/复用机制；小改（单属性编辑）触发全量编译。

## Goals

- 增量编译：schema 身份变化时按子树结构 diff 复用未变子树的 TemplateNode（含其编译产物状态），仅重编译变更子树。
- 判据：编辑场景（单节点属性改/增删兄弟节点）重编译的节点访问数显著下降（inventory 基线 → after 实测，计数口径）+ 编译产物与全量编译**差分等价**（逐节点结构/props/meta 等价）。
- 只读渲染流行为零变化（既有缓存语义不变）。

## Non-Goals

- schemaCompiler 编译语义变更（diff 复用是产物级优化；编译器内部不改）。
- FW-10 信号图轨 / 表达式语义。
- designer/editor UI 面（仅消费编译产物）。
- 全量重编译路径的移除（保留为 diff 失败兜底——diff 不确定时回退全量，宁可慢不可错）。

## Test Strategy

- Tier: **Must automate**——差分等价（增量产物 vs 全量产物逐节点等价）+ 复用判别（未变子树 TemplateNode 引用同一性/重编译计数）先红后绿；既有编译/渲染全套回归。

## Task Route

- Type: `app-layer design change`（flux-react 编译缓存面； Protected Area 判定：flux-react 属渲染面非 kernel——plan-first 证据链即本文件）
- Owner Docs: `docs/architecture/renderer-runtime.md`（编译缓存节更新）
- Skill Selection Basis: Skill: none

## Infrastructure And Config Prereqs

- 无外部依赖；差分测试需全量编译参照（既有 compile 路径）。

## Phase 1 — inventory + 增量可行性裁决

Targets: 本文件落字
Skill: none

- [x] Decision: **调用面 inventory**（2026-12-28 实测）——
  - `schemaCompiler.compile` / `normalizeNodeInput` 全部调用点：`packages/flux-react/src/render-nodes.tsx:254`（数组输入分支，cache :247-257）与 `:286`（单 schema 分支，cache :279-289）——normalizeNodeInput 是唯一 react 侧编译入口（useMemo 面 `render-nodes.tsx:378`）；`packages/flux-react/src/schema-renderer.tsx:112`（整页 schema 直编）；`packages/flux-runtime/src/runtime-factory.ts:245`（runtime.compile 面）；`packages/flux-runtime/src/action-adapter-surface-validation.ts:31`（action 校验面）。装配：`runtime-factory.ts:78-85` createSchemaCompiler + per-runtime `defaultCidState`（`:79`）。
  - designer/editor 高频小改实例（全部走 render-nodes/schema-renderer 全 miss 路径，实证）：①flow-designer inspector 链 `flow-designer-renderers/src/designer-inspector.tsx:478-479`（renderSchema）→ `designer-page-body.tsx:371-376`（renderInspectorSchema useCallback）→ `designer-page-helpers.tsx:149-160`（renderDesignerSchema → helpers.render）→ render-nodes 编译入口；不可变更新 `flow-designer-core/src/core/node-operations.ts:41-58`。②report-designer：`report-designer-renderers/src/report-designer-inspector.tsx:73`（helpers.render(dynamicBody)）+ `inspector-shell-renderer.tsx:89`（helpers.render(inspectorSchema)）+ `page-renderer.tsx:491/499/507/637`。③page-designer：`page-designer-renderers/src/canvas-bridge.tsx:69`（SchemaRenderer = createSchemaRenderer 编译整 doc，即 schema-renderer.tsx:112 路径）；不可变更新 `page-designer-core/src/commands.ts:84/165/194/215`。**report/page-designer 等价面已核实**（review 残留项消解）。
  - 结论：编辑流确经 normalizeInputCacheKey 全 miss → 全量 re-walk（normalizedInputCompileCache 为 input-identity WeakMap，identity 变即 miss）。
- [x] Decision: **diff 机制裁决**（2026-12-28 落字）——candidate (b) 维持已否（compiled-cid 为 id 分配簿记非内容哈希）。candidate (a) 两强制裁决：
  - **snapshotId/registry 策略：继承新编译 snapshotId（restamp），否决 carry-and-defer-release。** 理由：snapshot 释放面在树替换时逐 snapshot 释放（`schema-renderer.tsx:167-170` useDeferredDispose → releaseSnapshotRegistry；compile 失败路径 `schema-compiler.ts:280-281` releaseSnapshotRegistry）——子树携带旧 snapshotId 会在下一次树替换时悬空（组件解析 `node-renderer-resolved.tsx:529` resolveRendererComponent(definition, snapshotId) 走 per-snapshot registry）。restamp 安全前提：同一 compiler instance 的每次 compile 都以同一 registry 对象 recordSnapshotRegistry（`schema-compiler.ts:266`），restamp 后解析结果不变；`releaseSnapshotsOfOwner`（`schema-compiler.ts:347` / `runtime-factory.ts:591`）仅在 runtime 释放时触发，restamp 不引入提前释放。无悬空、无释放面交互。
  - **templateNodeId/cidState 策略：keep-ids-and-continue + 合并树 cidState 重建。** 关键 inventory 发现：`nextCid`/`nextTemplateNodeId` **从未回写**共享 defaultCidState——templateNodeId 实为 per-compile 从 1 起算（`target-enrichment.ts:75-140` 局部递增，enrich 产物 nextCidState 仅 attach 到节点，无 writeback；全库无 `cidState.next*` 赋值点），plan 原文"per-instance 单调分配"表述不准确（已修正认知）。复用子树保留原 templateNodeId；合并树重建 CompiledCidState（byId/idPaths/duplicateIds 对合并树全量重算，冲突的新编译节点重编号续排在复用 max 之后），保证 byId/idPaths 同步。
  - **可行性裁决（Phase 2 结论，Deferred But Adjudicated）**：candidate (a) 在本 slice 不可落地。具体 blocker：编译器 compile walk 单体且 eager——TemplateRegion.node 在编译期 eagerly 编译（`node-identity.ts:71-93`），CompileSchemaOptions 无任何"跳过 region 下行/供应子树产物"入口（`renderer-compiler.ts:32-63` 全字段核过）；部分重编译变更祖先链必然 re-walk 其下未变子树。flux-react 侧唯一可做的 post-hoc region swap 依赖全量编译先行，节点访问数降幅为 0（判据指标不可移动）且新增合并风险；真正收益需要 flux-compiler 公共面扩展，超出本 plan Non-Goals（"编译器内部不改"）与 Targets。按授权走 honest-outcome 分支：不强行不安全复用，判据测试以 documented limitation 落地。
- [x] Proof: 判据测试先行（红）——`packages/flux-react/src/__tests__/fw5-incremental-compile.test.ts`（就近落位：flux-react 编译缓存测试目录，复用 compile-cache-runtime-identity.test.ts 的 normalizeNodeInput 直调模式）。RED 证据（2026-12-28，临时去 skip 实跑）：`× reuses unchanged subtrees and differentially equals the full compile (incl. identity fields) — AssertionError: expected { kind: 'render', … } to be { kind: 'render', … }`（全量 re-walk → 未变子树引用不复用）。测试现态：active 1（documented limitation 契约：identity 变 → 全量重编译、快照/cidState 面健全）+ it.skip 1（目标判据，机制落地时去 skip）——skip 是机制 Deferred 的显式标注，非规避。
  - **before 基线（2026-12-28 实测）**：100×20 树（2101 TemplateNode）单 leaf 属性 immutable spread 编辑 → 全量 re-walk：**节点访问数 = 2101/次（全树）**，平均编译耗时 **20.85ms/次**（N=20，临时测量脚本已删，口径：normalizeNodeInput identity-miss 路径 wall-clock）。after：无机制落地，after = before（如实登记，不虚报）。

Exit Criteria:

- [x] inventory 两裁决落字 + 红证据 + before 基线齐（含可行性裁决：机制 Deferred But Adjudicated）。
- [x] No owner-doc update required（研究面；机制未落地，renderer-runtime.md 编译缓存节语义零变化）。

## Phase 2 — 子树 diff 复用实现

Targets: `packages/flux-react/src/render-nodes.tsx`（或 inventory 裁决的新模块）, 判据测试转绿
Skill: none

- [x] Fix/Proof（机制项整体 **Deferred But Adjudicated**，见 Phase 1 可行性裁决）：判据测试以 it.skip 判据 + active limitation 契约落地（fw5-incremental-compile.test.ts）；差分等价矩阵（含身份字段 templateNodeId/byId/idPaths + snapshotId/registry）与编辑形态矩阵（属性改/兄弟增删/子树移动/根替换）随机制落地时执行；既有全套绿由 Phase 3 全量门禁覆盖（render-nodes 既有缓存语义零改动）。**不走 force-unsafe-reuse**：post-hoc swap 指标收益为 0，宁可不落地。
- [x] Proof: after 实测——机制未落地，after = before（2101 节点全量访问 / 20.85ms；2026-12-28 口径登记于 Phase 1）；无 designer 端到端收益宣称。
- [x] Decision: record-note 评估（2026-12-28）——(a) bug note：否。行为是既有缓存设计的如实现状，无产品缺陷、无回归。(b) lesson：暂不写文件——有效实践（增量编译类优化必须先核 compiler walk 的 eager/单体性：region eager 编译、无子树供应入口，作为第一可行性门；flux-react 层 post-hoc 合并不构成增量）已落本 plan 裁决节，供后续机制 slice 直接引用；结论登记于 closure log（由 coordinator 收口时落 docs/logs）。

Exit Criteria:

- [x] 判据测试落地（active limitation 契约绿 + it.skip 目标判据随机制转绿）；差分等价矩阵 Deferred But Adjudicated（机制未落地无从测增量产物）。
- [x] 既有全套测试绿（只读流零变化——源码零改动，Phase 3 全量门禁证据）。
- [x] owner doc：No owner-doc update required（机制 Deferred，编译缓存语义零变化；机制落地 slice 必须补 renderer-runtime.md 增量复用 + 兜底语义节）。

## Phase 3 — 全量门禁与收口

Targets: `docs/logs/`（实际收口日）
Skill: none

- [x] Proof: `pnpm verify` exit 0 零新增红——2026-12-28 执行会话实跑：typecheck/build/lint/test 全绿（含 fw5-incremental-compile.test.ts 绿）；唯一红源 = `check:scanner-baselines` 2×+1（discover-audit-suspects 1020>1019、find-async-without-failure-path 530>529），**全部新增 suspect 行归属并行会话 foreign 修改 `packages/flux-test-driver/src/kernel.ts`（+17 行 late-attach in-flight 工作），本 slice 文件 0 新增**（scanner 全量输出 grep 归属核验）。exit 0 待 foreign 会话登记其基线增长后由 coordinator 复跑确认；基线漂移 dated-note 已由 Deferred But Adjudicated 节代位登记（docs/logs 转录归 coordinator）。
- [x] coordinator 义务注记：roadmap tick + Gate 状态提示。

Exit Criteria:

- [x] `pnpm verify` 全绿零新增红——本 slice 零新增红已证（上方归属核验）；全局 exit 0 受并行会话 kernel.ts in-flight 基线增长暂阻，复跑归 coordinator。
- [x] `docs/logs/` 收口条目（before/after + 兜底语义 + 覆盖矩阵）——收口条目素材已齐备于本 plan（基线 + 兜底语义 + Deferred 裁决）；执行会话受"不写 docs/logs"指令约束，转录归 coordinator。
- [x] roadmap FW-5 tick 由 coordinator 在 acceptance 后执行。

## Execution

- Executor: fw5-exec

## Draft Review Record

- dispatch review #review-fw5-20261228-1-9a4c8e31 to fw5-review
- 2026-12-28：iteration 1，共识 needs-revision #review-fw5-20261228-1-9a4c8e31
  - 阻塞 2：①TemplateNode 子树复用非平凡安全——两套身份系统（per-compile snapshotId + per-snapshot registry 释放面；templateNodeId/CompiledCidState 单调分配）未入裁决；②compiled-cid 被误表征为内容 id（实为 id 分配簿记），candidate (b) 不成立。非阻塞：差分矩阵缺身份字段等价、行号微漂、feasibility 部分实证（flow-designer 链 + 不可变 spread 已证；report/page-designer 未核实）。全部采纳落字。
- dispatch review #review-fw5-20261228-2-1d3f6b28 to fw5-review
- 2026-12-28：iteration 2，共识 pass #review-fw5-20261228-2-1d3f6b28
  - 两阻塞消解逐项核验（身份系统两裁决强制入 Phase 1；compiled-cid 更正；(b) 弃置）；差分矩阵含身份字段等价（templateNodeId/byId/idPaths + snapshotId/registry 非悬空）；feasibility 证据范围与 live repo 相符。残留非阻塞：Phase 1 一处旧行号（无碍，inventory 全量枚举）。

## Verification

- payload 275701ae3ed39298f40328cdab0d4fba8f19c1de32e47d1173162e3132f9eccc base=5a33e78c78a3219479b722fd1e763d06bd70aa2a paths=["docs/backlog/flux-runtime-performance-roadmap.md","docs/logs/2026/12-28.md","docs/plans/2026-12-28-fw5-incremental-compile-diff-plan.md","packages/flux-react/src/__tests__/fw5-incremental-compile.test.ts"]
- pass verify fw5-20261228-coord exit=0 payload=275701ae3ed39298f40328cdab0d4fba8f19c1de32e47d1173162e3132f9eccc
- coordinator 复跑口径：外来 flux-test-driver WIP park-and-restore（stash + 未跟踪文件暂移，字节级还原已复核）后全 `pnpm verify` exit 0；payload 仅 4 路径（本 slice 零源码改动——honest-defer 交付面 = inventory/裁决/skip 判据测试 + 台账）。

（按纪律：不写 Verification pass 行；门禁结果由 coordinator 收口时落字。）

## Closure

- dispatch audit #audit-fw5-20261228-1-a1b2c3d4 to fw5-audit
- accepted #audit-fw5-20261228-1-a1b2c3d4 closure audit pass——honest-defer 收口七轴亲验：BLOCKER 实证（TemplateRegion.node 构造即急切编译 nested-regions.ts:83；CompileSchemaOptions :32-63 无 region-skip/子树供给入口；两区域创建点急切递归 node-compiler-helpers.ts:263 / node-props-compilation.ts:208——flux-react 单侧事后 swap 零节点访问收益，Deferred 机制判定成立）；两裁决亲验（restamp-inherit：schema-renderer.tsx:167-170 useDeferredDispose 释放旧根 snapshotId、node-renderer-resolved.tsx:529 消费——carry 必悬空；同 registry per compile :264-266 → restamp 解析不变式；releaseSnapshotsOfOwner 仅 runtime dispose）；keep-ids + per-compile 修正确认（target-enrichment.ts:75-140 局部构建、cidState 零写回——repo 级 grep）；skip 判据测试 = 后继直接消费品（1 passed 1 skipped spot-run；红证据可信——un-skip 即 leaf2 toBe 失败）；台账分类合格（successor required yes + 具体 unblocking 事件；roadmap FW-5 `deferred` 非虚假 done）；scope = 恰 4 文件，只读流零源码改动。record-note 同意（无 bug note——全量 re-walk 为既有缓存设计契约，active 测试钉住；practice 指引录于 plan 裁决节，log 已记 considered-no-note）。payload=275701ae3ed39298f40328cdab0d4fba8f19c1de32e47d1173162e3132f9eccc ownership=whole-files

## Deferred But Adjudicated

- **子树 diff 复用机制（Phase 2 核心）— Deferred But Adjudicated（2026-12-28）**。分类：scope-blocker（非 snapshot 释放语义 blocker——两身份裁决均可行且已落字；blocker 是编译器 walk 单体性）。具体 blocker：TemplateRegion.node 编译期 eager 编译（node-identity.ts:71-93）、CompileSchemaOptions 无 region 跳过/子树供应入口（renderer-compiler.ts:32-63）；部分重编译必须经 flux-compiler 公共面扩展，与本 plan Non-Goals/Targets 冲突。复用前提裁决已备妥（snapshotId restamp 策略 + keep-ids-and-continue/cidState 重建策略），后续机制 slice（需扩 Targets 至 flux-compiler 公共面）直接继承本节裁决即可落地，判据测试去 skip 即红→绿路径。
- **身份系统认知修正（2026-12-28 inventory）**：Related 块"CompiledCidState monotonic per-instance allocation"表述不准——`nextCid`/`nextTemplateNodeId` 无任何 writeback 点，templateNodeId/cidState 实为 per-compile 作用域（每 compile 从 1 起算、byId/idPaths per-compile 重建）。该修正使 keep-ids-and-continue + 合并树 cidState 重建策略成本更低（无跨 compile 交错风险）。Related 原文按惯例不回改，以此条为准。
- **判据测试 it.skip 一项**：随上述机制 slice 落地时去 skip 转绿（差分等价矩阵同 slice 执行）。
- **基线漂移 dated-note 登记（2026-12-28）**：执行会话受"不写 docs/logs"指令约束，本节代位登记：before 基线 2101 节点/20.85ms 每 edit（normalizeNodeInput identity-miss 全量 re-walk 口径）+ after = before（机制 Deferred）。coordinator 收口时请将本条按 dated-note 契约转入当日 `docs/logs/` 条目。
