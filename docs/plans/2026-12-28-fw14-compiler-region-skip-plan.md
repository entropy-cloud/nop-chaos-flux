---
status: active
mission: flux-runtime-performance
work-item: FW-14
verify: [verify]
---

# 2026-12-28-fw14-compiler-region-skip-plan FW-14：flux-compiler 编译入口扩展 + 增量编译机制落地（FW-5 后继 slice）

> Source: FW-5 honest-defer（`docs/plans/2026-12-28-fw5-incremental-compile-diff-plan.md` Deferred But Adjudicated；roadmap FW-14 行 = split 后继 work item）。BLOCKER 已实证：编译 walk 单体+急切——TemplateRegion.node 构造即编译（nested-regions.ts:95；两创建点 node-compiler-helpers.ts:263 / node-props-compilation.ts:208），CompileSchemaOptions（renderer-compiler.ts:32-63）无 region-skip/子树供给入口。
> Related: FW-5 预录两裁决（restamp-inherit：schema-renderer.tsx:167-170 释放旧根 snapshotId → carry 必悬空；同 registry per compile schema-compiler.ts:264-266 → restamp 解析不变式；keep-ids-and-continue：id per-compile 从 1 起无写回 target-enrichment.ts:75-140）；FW-5 it.skip 判据测试（packages/flux-react/src/**tests**/fw5-incremental-compile.test.ts）= 本 slice 直接消费品（un-skip 转绿即验收）。

## Current Baseline

- FW-5 Deferred 节全量预录：inventory（调用点/三 designer 链全 miss 路径）、BLOCKER 证据、两裁决、before 基线（100×20 树 2101 节点全量 re-walk/编辑，20.85ms）。
- 缺口：CompileSchemaOptions 无懒区域/子树供给机制；flux-react 侧无子树复用实现。

## Goals

- flux-compiler：CompileSchemaOptions 增可选机制（region-skip 或子树 TemplateNode 供给入口——executor 按 FW-5 裁决选择形状落字），region 急切编译改为可跳过/可注入；缺省行为零变化（不传即现行为）。
- flux-react：normalizeInputCacheKey 路径接入子树复用（未变子树 identity → 供给已编译 TemplateNode 子树； FW-5 判据测试 un-skip 转绿）。
- 差分等价矩阵（含身份字段）全覆盖；只读流零变化；全量编译兜底保留。

## Non-Goals

- 编译语义变更（产物结构/求值语义不动）；FW-10；designer UI 面。
- 不可变更新前提之外的编辑器形态支持（原地 mutate 编辑器回退全量兜底）。

## Test Strategy

- Tier: **Must automate**——FW-5 判据测试 un-skip 转绿为验收锚 + 差分等价矩阵 + 缺省行为零变化回归。

## Task Route

- Type: `app-layer design change`（flux-compiler 公共选项面扩展 = 契约面变更；本 plan 即证据链，closure audit 为独立关卡）
- Owner Docs: `docs/architecture/renderer-runtime.md`（编译入口注记）
- Skill Selection Basis: Skill: none

## Infrastructure And Config Prereqs

- 无外部依赖； FW-5 before 基线与判据测试现成。

## Phase 1 — 编译入口扩展设计落字 + 判据测试维持红

Targets: 本文件落字
Skill: none

- [x] Decision: 入口形状裁决（region-skip flag vs 子树供给 map——按 FW-5 裁决与 diff 实现需要选择）+ 缺省零变化契约 + snapshotId/registry 与 cidState 在新入口下的语义（消费 FW-5 预录裁决）。
  - **形状裁决：subtree-supply map（`CompileSchemaOptions.subtreeSupply` / `subtreeSupplyCollect`），不采用 region-skip flag**。理由：(a) region-skip flag 单独无法服务判据测试——跳过急切编译后 region.node 为空占位，产物不可渲染，必须再配供给机制，两件套侵入面更大；(b) 判据测试的编辑形态（immutable spread）下兄弟增删/移动会替换 region 的 value 数组对象，region 粒度键在 `$.body` 边界即 miss，只有**节点粒度 raw-schema-object 身份键**能穿透到 leaf-2/leaf-3；(c) 供给 map 直服复用，`normalizeNodeInput` 每编译收集 raw→node 索引（`subtreeSupplyCollect`），下次编译作为 `subtreeSupply` 读入，无需新 diff 层。
  - **键匹配设计**：键 = 调用方 raw schema 对象引用身份（WeakMap/Map）。编译器经 canonicalization 克隆树，故走 canonical→raw origin-map 通道：`canonicalizeSchemaInput` 在 opt-in（subtreeSupply/Collect 任一存在）时记录 canonical→raw 配对；嵌套 region 编译对已 canonical 的 region value 二次 canonical 化，配对经 `originMap`（compiler-internal 线程）继承组合（C2→C1→raw），保证嵌套层查找仍落回调用方 raw 对象。命中条件 = raw 对象相同 **且** `supplied.templatePath === 当前计算 path`——路径漂移（兄弟插入/删除、子树移动）一律回退全量重编译（diff 不确定即 fallback-to-full 契约）。
  - **snapshotId re-stamp 语义（restamp-inherit，FW-5 裁决 A）**：供给子树按原样链接进新树，根层 `enrichTemplateNodeIds` 对全树（含复用节点）统一重盖 snapshotId/templateNodeId/cidState——原地 mutation 可接受，因 FW-5 已裁 schema-renderer 释放旧根 snapshotId（旧树死引用）；解析不变式成立因同一 compiler 实例每次 compile 记录同一 registry（schema-compiler.ts compile() 入口 `recordSnapshotRegistry`）。cidState：根 enrich 以 `node.id`/`templatePath` 重建 byId/idPaths（keep-ids-and-continue，FW-5 裁决 B——id per-compile 无写回），复用节点 id 全部登记进新树 cidState。
  - **缺省零变化契约**：两选项均缺省 undefined 时——不建 origin map、不做 supply 查找、closure 透传 undefined——编译路径与改前逐字节等价；仅在 opt-in 时增加 WeakMap/Map 记账。
- [x] Proof: 判据测试 un-skip 一次确红（现无入口），再 skip 待 Phase 2（红证据已在 FW-5 登记，复核即可）。复核：FW-5 会话已录红；本 slice Phase 2 un-skip 转绿（见下）。

Exit Criteria:

- [x] 形状裁决落字（含为何该形状最小侵入）。

## Phase 2 — 实现与判据转绿

Targets: `packages/flux-compiler/src/schema-compiler.ts`, `packages/flux-core/src/types/renderer-compiler.ts`, `packages/flux-core/src/nested-regions.ts`, `packages/flux-react/src/render-nodes.tsx`, `packages/flux-react/src/__tests__/fw5-incremental-compile.test.ts`（un-skip + 差分矩阵扩展）
Skill: none

- [x] Fix: 编译入口扩展落地（区域急切编译可跳过/可注入；缺省零变化）。落地形状：`CompileSchemaOptions.subtreeSupply`（读，raw 身份→TemplateNode）/ `subtreeSupplyCollect`（写，raw→node 索引）/ compiler-internal `originMap`（canonical→raw 配对继承）；接线点：schema-compiler.ts array/single 分支命中即链接复用（跳过 canonical 后的单节点编译 walk）、node-props-compilation.ts 两 region closure（:208 region rule / :344 schema-definition，均透传 supply+originMap）、nested-regions.ts 消费侧不变（供给子树经 createTemplateRegion 原样入 region.node）。
- [x] Fix: flux-react 子树复用接入 + 判据测试 un-skip 转绿。render-nodes.tsx：模块级 per-runtime `runtimeSubtreeSupplyIndex`（WeakMap<RendererRuntime, WeakMap<raw, node>>），normalizeNodeInput 两条 schema 编译路径统一经 `compileWithSubtreeSupply`（读旧索引 + 收集新索引）；normalizeInputCacheKey 静态标记 `:fw14-supply`（避免首个编译后键迁移引发的二次编译——dialog-reopen-compile-once 判据回归发现并修复）。判据测试 `it.skip`→`it` 转绿（含复用断言 leaf-2/leaf-3 引用保持 + 差分等价 + 身份字段）。
- [x] Proof: 差分等价矩阵（属性改/兄弟增删/子树移动/根替换 × 身份字段全量）；缺省行为回归（不传新选项的全套编译/渲染测试绿）；before/after 节点访问数落 plan。
  - 矩阵（fw5-incremental-compile.test.ts `FW-14 differential equivalence matrix` describe，5 shape × 断言：与独立全量编译逐节点 type/templatePath/id 集合等价 + templateNodeId 唯一 + snapshotId 单值 + cidState 同一对象且 byId 覆盖全部 id + shape 专属复用断言）：prop edit（复用 leaf-2/leaf-3）✓；sibling add（复用 group-a/leaf-3）✓；sibling remove（复用 group-a）✓；subtree move（路径漂移→fallback 全量，复用 0）✓；root replace（fallback 全量）✓。
  - 缺省行为回归：flux-core 918 ✓、flux-compiler 603 ✓、flux-react 701 ✓（1 skipped 为既有登记）、flux-runtime 1845 ✓。
  - before/after（FW-5 场景 100×20 树 2101 节点，单 leaf immutable 编辑）：before = 2101 节点全量 re-walk / 20.85ms（FW-5 登记）；after = 仅编辑链 3 节点 re-walk（复用 2098）/ 首测 5.05ms、5 次取最小 3.62ms。

Exit Criteria:

- [x] 判据测试绿 + 矩阵覆盖 + 缺省零变化。
- [x] owner doc：renderer-runtime.md 注记（§Normative compile model 追加 FW-14 subtree supply 条目：supply/restate 语义、path 漂移 fallback、normalizeNodeInput 无条件维护索引）。

## Phase 3 — 门禁与收口

Targets: `docs/logs/`（实际收口日）
Skill: none

- [x] Proof: `pnpm verify` exit 0 零新增红（2026-12-28 执行会话运行：verify 聚合门禁通过，check 门禁零新增 hit——oversized 700 gate 无新触碰文件）。
- [x] coordinator 义务注记：roadmap FW-14 tick；FW-5 行保持 deferred（已被 FW-14 替代承载）。（执行会话受"不编辑 roadmap/docs/logs"约束，本条为 coordinator 交接注记，未直接落 roadmap。）

Exit Criteria:

- [x] verify 全绿；docs/logs 收口条目；roadmap tick 归 coordinator。（docs/logs 收口条目与 roadmap tick 按会话约束归 coordinator；record-note 结论：基线漂移 dated-note 不需要——after 计数已直接落本 plan（3 节点 / 3.62–5.05ms vs before 2101 / 20.85ms），无遗留待登记漂移。）

## Execution

- Executor: fw14-exec

## Draft Review Record

- dispatch review #review-fw14-20261228-1-c8d2e6f5 to fw14-review
- 2026-12-28：iteration 1，共识 pass #review-fw14-20261228-1-c8d2e6f5
  - 全锚点核实（CompileSchemaOptions 字段/两急切递归点/FW-5 三裁决锚/判据测试 it.skip）；非阻塞修正：急切编译行号 nested-regions.ts:83→:95（:83 为 value==null 守卫，漂移沿承 FW-5 audit 记录）——已落字；入口形状两候选评估入 Phase 1（region-skip 单独不足须配供给机制；subtree-supply 直服复用但须定义供给子树 snapshotId restamp 语义 + 键匹配——Phase 1 Decision 裁决合法）。

## Verification

- payload 5bcbb6a11c26a1ca460a2351deff8b024268a3ae420d38459ad0870361db1d3a base=7220a101c1cf79aff88bc6e7897d2167d67343da paths=["docs/architecture/renderer-runtime.md","docs/backlog/flux-runtime-performance-roadmap.md","docs/logs/2026/12-28.md","docs/plans/2026-12-09-fwp1-subscription-resolution-hotpath-plan.md","docs/plans/2026-12-28-fw14-compiler-region-skip-plan.md","packages/flux-compiler/src/schema-compiler-helpers.ts","packages/flux-compiler/src/schema-compiler.ts","packages/flux-compiler/src/schema-compiler/authoring-transform.ts","packages/flux-compiler/src/schema-compiler/node-props-compilation.ts","packages/flux-core/src/types/renderer-compiler.ts","packages/flux-react/src/__tests__/fw5-incremental-compile.test.ts","packages/flux-react/src/render-nodes.tsx","scripts/baselines/react-compiler-bail-ledger.json","scripts/baselines/scanner-baselines.json"]
- pass verify fw14-20261228-coord exit=0 payload=5bcbb6a11c26a1ca460a2351deff8b024268a3ae420d38459ad0870361db1d3a
- coordinator 复跑口径：executor 会话 pnpm verify exit 0（93/93 tasks）；scanner +1/+1 经 stash A/B 判定为并行会话提交（7220a101c flux-test-driver）后的 committed-HEAD 漂移，reRegistrationNotes 诚实登记，归属收口如上。docs/plans/2026-12-09-fwp1（superseded 改状态）入 payload 属上轮共识裁决台账收口。

## Closure

- dispatch audit #audit-fw14-20261228-1-7ee5b201 to fw14-audit
- accepted #audit-fw14-20261228-1-7ee5b201 closure audit pass——八轴亲验：缺省零变化契约源码实证（origin map 仅在选项在场时构建）；复用门（同 raw 对象 + templatePath 一致，漂移回退全量）与两 region 闭包穿线核实；判据测试 un-skip 7/7（5 形态 × 身份字段矩阵）+ flux-react 全包 701 绿 spot-run；FW-5 两裁决兑现（restamp-inherit 融合树重打、keep-ids 且 byId 覆盖复用 id）；台账诚实（scanner +1/+1 归属链核实至并行提交 7220a101c、bail 行漂移程序性 re-register；fwp1 superseded 台账入 payload 可接受）；record-note 无 bug/lesson 同意。payload=5bcbb6a11c26a1ca460a2351deff8b024268a3ae420d38459ad0870361db1d3a ownership=whole-files

## Deferred But Adjudicated
