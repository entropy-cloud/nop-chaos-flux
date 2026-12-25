---
status: active
mission: state-management-kernel
work-item: M3-WI10
verify:
  [
    docs-garbled,
    doc-anchors,
    plan-status,
    scanner-baselines,
    knip-baseline,
    deps-baseline,
    duplicates-baseline,
    test-runtime,
  ]
---

# 2026-12-24-0800-1-wi10-owner-doc-sync-plan WI10 owner 文档同步与全仓过期描述审计收口

> Source: `docs/roadmaps/state-management-kernel-roadmap.md` WI10（M3，deps: WI9——已交付，commit `9f3796a0a`；WI1–WI9、WI12、WI13 全部交付）。
> Related: WI3（基线债登记）、WI5（InlineForm 半边移交）、WI6（knip KernelKey / runtime-factory 注销观察）、WI7（design §2.4 措辞修正义务）、WI8（e2e 残余 + flux-slice promotion trigger）、WI9（§6.5 表述精度 + scope-kernel-extensions.ts 注释）、WI12（dependency-tracking §1 补注 + barrel 导出裁决）。

## Current Baseline

- HEAD `9f3796a0a`：WI1–WI9、WI12、WI13 全部交付；阶段 A gate 人工批准；WI11 gate 已批（按 deps 在 WI10 之后启动）。legacy zustand store 本体已退役（WI9），kernel 实现宿主 `packages/flux-runtime/src/state-kernel/`。
- **docs 树已外部重组（2026-12-25 migrate-guides-layout）**：`docs/guides` → `docs/age-guides`；`docs/handbook/` 曾计划删除但**当前仍存在**（`docs/handbook/quick-reference.md`、`e2e-test-diagnostic-guide.md` 在册）——本计划一律按**当前实存路径**引用，执行前先复核路径。
- **验证门禁基线**（`docs/logs/2026/12-25.md:39-42`）：`node tools/check-doc-references.mjs` **advisory exit 1**（既有 local/line-ref 死锚，HEAD 基线逐条比对 0 新增为口径）；`node tools/check-doc-timeliness.mjs` **exit 1**（35 处 dated-heading 预存红，0 新增为口径）；`pnpm check:docs-garbled` exit 0；`pnpm check:active-doc-code-anchors` 在 `pnpm check` 链内。
- **过期描述存量（drafter 已实勘，Phase 1 复核扩充）**——活跃文档（architecture/handbook/context/references）命中：
  - `docs/architecture/dependency-tracking.md:143`（§1.5）"`createScopeStore()` wraps a Zustand vanilla store" —— §1 整节仍以 scope.ts/scope-change.ts 旧实现为 Source；WI12 仅做了两处最小补注（`:194`、`:213` "WI12 update (2026-12-24)"）。
  - `docs/architecture/renderer-runtime.md:53-54`（`NodeRenderer` 仅在 changed paths 交集 dependency set 时重跑——手写过滤描述）；`:1042`（`{ paths }` 为 "active path-aware subscription option，callers should provide them"——watch 自动收集未反映）。
  - `docs/architecture/flux-runtime-module-boundaries.md:384-386`（`createFormStore` 行 + WI9 状态注记；`:395` 仅列 projected-scope.ts——**无 `src/state-kernel/` 独立归属小节**）。
  - `docs/handbook/quick-reference.md:861-874`（store 节：`createScopeStore` :22 / `createScopeRef` :432 行号与存在性声明，legacy 已退役）。
  - `docs/architecture/flux-core.md:130`（"Initial data passed to `createScopeStore()` is also sanitized"）。
  - `docs/references/terminology.md:53`（`_lastPropsResult` 缓存列举，已被 WI7 computed equals 取代）。
  - `docs/context/codebase-map.md:33`（`node-renderer-resolved.tsx` 热点行等；需按 kernel/watch 现状复核热点行集）。
  - `docs/architecture/state-management-kernel.md:153`（§2.4）"`useScopeSelector` → `watch` 自动收集 selector 读路径（**取代人工 `paths` hint**，`paths` 保留为预订阅 hint）" —— WI7 D-3 审查裁定的措辞修正义务：**paths hint=预订阅通道、watch 收集=兜底**，非"取代"；另 `:192` §3 "fieldStates 按 path 的 local/computed" 行表述精度复核（WI9 Deferred）。
  - 代码注释：`packages/flux-runtime/src/state-kernel/scope-kernel-extensions.ts:38-40`（"the kernel-less store form is handled inside…"——WI9 审计非阻塞项，过时注释）。
- ** routed 债现状**：scanner-baselines（discover-audit-suspects/async 各 +1，WI3 债 i，未处置）；knip `kernel-contract.ts#KernelKey` interim 行在册（owner=WI10，knip-baseline.json:1189）；deps-baseline `scope-store→kernel-scope-store` 循环（WI9 审计实测 deps 53=53、check exit 0——已消解，复核即可）；e2e 台账待登记：table-column-drag console-gate 假阳性族、airtable case05 视觉漂移（diffRatio 0.005059）、批次 61 红逐例对账；lesson 39/40 **已落并已登记**（`docs/lessons/README.md:144-145`）——仅 Proof。
- `scopeChangeHitsDependencies` barrel 导出（`packages/flux-runtime/src/index.ts:29`）：WI12 裁决保留为 diagnostic face，knip 判定归 WI10 处置。
- 包命令：`pnpm --filter @nop-chaos/flux-runtime {typecheck|lint|test}`；`pnpm check` 全链含 `check:scanner-baselines`/`check:knip-baseline`/`check:deps-baseline`/`test:scripts`。

## Goals

- 6 个点名 owner 文档 + 设计文档按 kernel/watch 现状完成同步（Phase 2 逐条清单）。
- 全仓（活跃 docs 面）过期描述 grep 审计：每个命中 → Fix（修订）或 adjudicated-保留（历史 dated 记录不改写），Phase 4 出零残留证据。
- WI1–WI13 各计划路由到 WI10 的 follow-up 全部落账：**landed 或显式 re-route 且具名 successor**，无静默丢弃（Phase 3 处置表逐项勾选）。

## Non-Goals

- **WI11 signal 实现**：不触 `alien-signals`、不做 `ScopeSignalRegistry`、不移除 zustand 依赖；`flux-bundle` shim 裁决、fork 退役、S-15 跨后端半边均为 WI11 重开事件（WI9 Deferred 在册）。
- 不改产品行为：除 Phase 3 点名的代码注释修复与（若裁定落地）runtime-factory dispose 注销小修外，零代码语义变更；不新增/删除公开导出。
- 不改写历史 dated 记录（`docs/analysis/`、`docs/audits/`、`docs/plans/` 旧计划、`docs/logs/` 旧条目、`docs/archive/`）——审计口径为"活跃导航面 + owner docs 零过期"，历史记录原样保留。
- 不动 ERP 红线语义（裸字段名/`$slot` 契约）、不做 schema 侧任何变更。

## Task Route

- Type: `docs-only change`（含 Phase 3 两处点名的代码注释/小修，见该 Phase 标注）
- Owner Docs: `docs/architecture/dependency-tracking.md`、`docs/architecture/renderer-runtime.md`、`docs/architecture/flux-runtime-module-boundaries.md`、`docs/architecture/scope-ownership-and-isolation.md`、`docs/handbook/quick-reference.md`、`docs/context/codebase-map.md`、`docs/architecture/state-management-kernel.md`（措辞修正）
- Skill Selection Basis: `Skill: none`（无 commit 面——本计划 draft 阶段不实现不提交；交付 commit 由 accepted-plan 通道另行执行）

## Infrastructure And Config Prereqs

- 文档门禁命令绑定（frontmatter `verify` 键 → 真实命令）：
  - `doc-timeliness` → `node tools/check-doc-timeliness.mjs`（**基线口径：exit 1 = PASS**，35 处 dated-heading 预存红，比对 HEAD 基线 0 新增）
  - `doc-references` → `node tools/check-doc-references.mjs`（**caveat：advisory exit 1 基线**，既有 local/line-ref 死锚预存，0 新增为口径）
  - `docs-garbled` → `pnpm check:docs-garbled`（exit 0）
  - `doc-anchors` → `pnpm check:active-doc-code-anchors` 且 `pnpm check:owner-doc-semantics`（本计划触碰 owner docs，两者均须 exit 0）
  - `plan-status` → `node tools/plan-status.mjs --check docs/plans/state-management-kernel/2026-12-24-0800-1-wi10-owner-doc-sync-plan.md`
- 基线命令：`pnpm check:scanner-baselines`、`pnpm check:knip-baseline`、`pnpm check:deps-baseline`、`pnpm check:duplicates-baseline`。
- 若 Phase 3 落代码改动：`pnpm --filter @nop-chaos/flux-runtime typecheck && lint && test`；否则不适用。

## Test Strategy

- Tier: **Not applicable**——纯文档同步 + 债项落账；唯一代码面为注释措辞修正（无行为面）。若 Phase 3 裁定落地 runtime-factory dispose 注销修复，则该切片升级为 Should-have-tests（同 PR 补注册表注销断言），在 Phase 3 内记录。

## Phase 1 — 全仓过期描述清点（inventory，先清点后修订）

Targets: `docs/architecture/`、`docs/handbook/`、`docs/context/`、`docs/references/`、`docs/components/`、`docs/skills/`、`docs/backlog/`、`flux-guide/`（grep 面）；`packages/*/src/` 注释面
Skill: none

- [x] Proof: 全仓 grep 扫描（排除 `docs/plans/`、`docs/logs/`、`docs/archive/`、`docs/analysis/`、`docs/audits/`、`docs/bugs/`、`docs/lessons/` 等 dated 历史面后逐目录执行），模式集：`createScopeStore|createFormStore|createPageStore|createSurfaceStore`、`6 种订阅机制|六种订阅|12 类作用域|7 种 scope|5 套临时变量`、`_lastPropsResult|_staticPropsResult`、`scopeChangeHitsDependencies`、`createProjectedScopeStore|createProjectedOwnerScope|createReadonlyScopeBinding|createDraftScopeStore|createProjectedInlineForm`、`useSyncExternalStoreWithSelector`、`paths hint|取代人工`；产出命中清单（file:line → 处置：Fix | 保留-裁决理由），落入本 Phase 下方的 inventory 表（执行时逐行补 `file:line`）。
- [x] Fix: 每个**活跃面**命中转化为带 file:line 的 Fix 项并登记到 inventory 表（drafter 已预勘 8 处，见 Current Baseline；执行者复核 + 扩充，禁止静默漏项）。
- [x] Decision: 每个命中点逐条裁决"修订 vs 保留"——保留仅限：(a) 设计文档中标注"已退役（WI9）"的历史对照列；(b) 引用退役符号描述**退役事实本身**的段落；(c) dated 历史面（本就排除）。其余一律修订。
- [x] Proof: inventory 表定稿（总命中数 / Fix 数 / 保留数），作为 Phase 4 零残留证据的 base 清单。

Inventory（2026-12-25 实勘定稿；基线 63 命中 / 修订 13 / 保留 50）：

| 处置 | 命中（file → 内容 → 理由）                                                                                                                                                                                                                                                             |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fix  | `dependency-tracking.md` §1.1/:143/:188/:208 — zustand 叙事 → kernel 通道叙事（§1.5/§1.7/§1.8 改写，WI12 两处补注并入正文消除双叙事）                                                                                                                                                  |
| Fix  | `flux-core.md:130` — sanitize 句主语改 kernel-backed（WI9）store boundary                                                                                                                                                                                                              |
| Fix  | `flux-runtime-module-boundaries.md:385` — form-store 行 + WI9 注记收敛进 kernel 叙事 + 新增 `state-kernel/` 独立归属小节（11 模块逐行职责，:405 旧 projected-scope 行去重）                                                                                                            |
| Fix  | `quick-reference.md:869-876` — store 节改 kernel 面（createScopeStore 退役注记 + computed/watch/subscribeDeps/surface/local 快查；行号声明移除）                                                                                                                                       |
| Fix  | `renderer-runtime.md:53-54` — NodeRendererResolved → computed（显式 shallowEqual equals）+ watch 自动收集（非手写交集过滤）；`:1042` — paths hint = 预订阅通道、watch 收集 = 兜底；`:190` fork 段落复核无"将退役"暗示（保留不动）                                                      |
| Fix  | `scope-ownership-and-isolation.md` Row Scope/Loop Item Rule/容器矩阵 — `createItemScope(ownerScope, { collectionPath, itemKey, index, record, isolated?, locals? })` 统一构造 + locals 帧表述（`$slot.{record,index}`/`$slot.{item,index,key}` 契约逐字保留）；list/cards 缓存语义补记 |
| Fix  | `codebase-map.md` — node-renderer-resolved 热点行补 WI7 computed/watch 现状 + 新增 `state-kernel/` 行（kernel.ts/projected-scope.ts 超 500 行 oversized 候选）                                                                                                                         |
| Fix  | `state-management-kernel.md:156`（§2.4）—"取代人工 paths hint" → "paths hint 降级为预订阅通道、watch 自动收集为兜底"（WI7 D-3 义务）；`:192`（§3）— fieldStates 表述精度按 WI9 落地事实改写（kernel record 区承载）                                                                    |
| Fix  | `terminology.md:53` — `_lastPropsResult` 缓存列举改退役注记（WI7 computed equals 取代）                                                                                                                                                                                                |
| Fix  | `renderer-interfaces.md:969-970` — `createDraftScopeStore` 退役事实（WI3 并入 ProjectedScope）改写为 `projectScope` 投影通道                                                                                                                                                           |
| Fix  | `object-field/design.md:49/:71` — `createProjectedInlineForm`/`createProjectedOwnerScope`/`projected-owner-scope.ts` 退役事实改写为 `createProjectedFormStore`/`projectOwnerScope`/kernel ProjectedScope 现状                                                                          |
| 保留 | `state-management-kernel.md` §0/§1/§2.1/§2.2/§2.5/§3/§5.1 其余 23 处 — 设计文档历史对照列（"取代现状 12 类作用域 + 7 种包装"）、§1 现状证据指针、`scopeChangeHitsDependencies` kernel 内部实现引用（函数仍在册，描述准确）、§3 表"已退役（WI9）"列（保留规则 a/b）                     |
| 保留 | `dependency-tracking.md` §1.6/§2/§4/§5/§6 12 处 — `scopeChangeHitsDependencies` 作为 kernel 内部失效谓词的规范描述（函数保留为 kernel 内部实现，描述准确；§5 Done 历史项为 dated 记录）                                                                                                |
| 保留 | `module-boundaries.md:483/:549` — WI3 退役事实本身（保留规则 b）；`:553` — fork `useSyncExternalStoreWithSelector` 提升与 flux-bundle alias 载荷描述（fork 不退役，WI9 裁决，准确）                                                                                                    |
| 保留 | `renderer-runtime.md:190` fork 段、`references/audit-rules/`×2、`references/cross-plan-recurring-anomaly-patterns.md:218` — fork 在役事实描述，准确                                                                                                                                    |
| 保留 | `frontend-programming-model.md:311` — validation 不使用该谓词的边界描述（准确）；`flux-runtime-performance-roadmap.md:52` — 保守回退安全底线（在役语义）                                                                                                                               |
| 保留 | `backlog/component-audit-roadmap.md`×3、`backlog/ui-review-roadmap.md:3/:46`、`backlog/flux-runtime-performance-roadmap.md`、`docs/index.md:45`、`docs/testing/2026/10-10.md` — dated 历史记录/历史 closure 叙事（保留规则 c，不改写历史）                                             |
| 保留 | `quick-reference.md:869/:876`、`object-field/design.md:49`、`terminology.md:53`、`renderer-interfaces.md:970` 修订后残余命中 — 修订后文本自身引用退役符号描述退役事实（保留规则 b）                                                                                                    |
| 保留 | `word-editor/design.md:185` — word-editor-core 自有 zustand 用法（设计 §3 明示退役范围外，准确）                                                                                                                                                                                       |

## Phase 2 — Owner 文档同步（6 点名文档 + 设计文档措辞修正）

Targets: `docs/architecture/dependency-tracking.md`、`docs/architecture/renderer-runtime.md`、`docs/architecture/flux-runtime-module-boundaries.md`、`docs/architecture/scope-ownership-and-isolation.md`、`docs/handbook/quick-reference.md`、`docs/context/codebase-map.md`、`docs/architecture/state-management-kernel.md`
Skill: none

- [x] Fix: `dependency-tracking.md` §1 整节改写为 kernel 实现（Source 指向 `state-kernel/kernel.ts`/`scope-subscribe-deps.ts`/`kernel-record-store.ts`；§1.5 change 传播、§1.6 命中谓词按 kernel 通道描述）；**复核并完成 WI12 两处补注**（现 `:194`、`:213`"WI12 update"块）——补注所述通道与改写后正文一致后，将补注内容并入正文、消除"补注 vs 正文"双叙事。
- [x] Fix: `renderer-runtime.md` 订阅描述——`:53-54` 改为 `NodeRendererResolved` props/meta 走 `computed`（显式 `shallowEqual` equals）、订阅走 `watch` 自动收集；`:1042` `useScopeSelector(..., { paths })` 描述改为"paths hint = 预订阅通道，watch 收集 = 兜底"；`:190` fork 段落按 WI9 裁决（fork 保留、调用方非零）复核措辞无"将退役"暗示。
- [x] Fix: `flux-runtime-module-boundaries.md` 增 `packages/flux-runtime/src/state-kernel/` 独立归属小节（kernel.ts / projected-scope.ts / item-scope.ts / surface.ts / locals.ts / scope-subscribe-deps.ts / kernel-record-store.ts 逐模块一行职责）；`:384-386` form-store 行与 WI9 注记收敛进 kernel 叙事。
- [x] Fix: `scope-ownership-and-isolation.md` ItemScope/locals 规则——row scope 表（`:238` payload 行、`:341` 容器矩阵）更新为 `createItemScope(ownerScope, { collectionPath, itemKey, index, record, isolated?, locals? })` 统一构造 + locals 帧（`$slot.{record,index}` / `$slot.{item,index,key}` 契约逐字保留的表述）；list/cards 缓存语义补记。
- [x] Fix: `quick-reference.md` store 节（`:861-874`）——`createScopeStore` 条目替换为 kernel 面现状（`createScopeRef` + `scope.computed/watch/subscribeDeps/surface/local` 快查；行号实勘后更新；flux-core.md:130 同步修订 sanitize 句主语）。
- [x] Fix: `codebase-map.md` 热点行复核——`:33` node-renderer-resolved 行补 kernel/watch 现状；hotspot 行集（scope.ts/form-store/state-kernel）按实勘更新。
- [x] Fix: 设计文档 `state-management-kernel.md` §2.4（`:153`）措辞修正（WI7 D-3 义务）："取代人工 paths hint" → "paths hint 降级为预订阅通道、watch 自动收集为兜底"；§3 `:192` "fieldStates 按 path 的 local/computed" 表述精度复核（WI9 补记：kernel record 区承载 + per-path 订阅语义由注册表保持——按 WI9 落地事实改写）；§6.5 WI9 注记（差分证据钉 06f3f751c）在位复核。
- [x] Proof: `pnpm check:active-doc-code-anchors` + `pnpm check:owner-doc-semantics` exit 0；`node tools/check-doc-timeliness.mjs` / `check-doc-references.mjs` 各自基线口径 0 新增；`pnpm check:docs-garbled` exit 0。

## Phase 3 — Routed follow-ups 收口（每项 landed 或具名 re-route）

Targets: `scripts/baselines/{scanner-baselines,knip-baseline,deps-baseline}.json`、`docs/testing/e2e-baseline-ledger.md`、`packages/flux-runtime/src/state-kernel/scope-kernel-extensions.ts`、`packages/flux-runtime/src/runtime-factory.ts`、`docs/logs/`
Skill: none

- [x] Fix: scanner-baselines +1/+1（WI3 债 i：discover-audit-suspects / find-async-without-failure-path）——实跑 `pnpm check:scanner-baselines` 取现值：若命中源可修则修复归绿；否则按 09ed6e5b6 先例 hand-edit 重登记 + 归因注记（owner=WI10 本项收口）。**落账**：WI4 2026-12-24 注记已按同口径重登记（discover 1018→1019 / async 528→529，来源 = item-scope 统一核心文件的导出 helper 面/测试 fixture no-op fetcher stub/list·cards itemRecord useMemo——intentional/test-infra shape 家族，修复不成立）；本项实跑 gate exit 0（619<620 react19 within baseline），债(i) 以"已登记 + gate 绿"收口，零新增。
- [x] Decision: knip `KernelKey` interim（WI6 债，owner=WI10）——裁决路径二选一并落账：(a) 若实现自然消费（或改内部签名消除自引用导出面）→ 移除登记；(b) 否则 re-register 为契约面保留（KernelKey 是 StateKernel 签名的自引用类型，阶段 B 才有外部消费方），successor=**WI11**（signal 实现消费时消解），knip 注记更新。**裁决 = (b)**：grep 证实 KernelKey 仅 kernel-contract.ts 自引用 + dist d.ts，实现经结构性键形消费、无外部消费方；改签名属 WI1 冻结契约面，超出 docs-only 授权。knip-baseline.json notes 落 WI10 裁决注记（retained as contract-face, successor WI11）；`check:knip-baseline` no new hits。
- [x] Proof: deps-baseline `scope-store→kernel-scope-store` 循环复核（WI9 审计已报消解）——`pnpm check:deps-baseline` exit 0 即记录消解证据；若仍红则 interim 登记（owner=WI11）。**实证**：live 53 = registered 53，gate 报"no new circular dependencies"；WI9 移除行不在 live 集（消解证据）。
- [x] Decision: runtime-factory surface child-scope factory 注册表 dispose 注销（WI6 审计观察）——评估泄漏面：若注销缺失且生命周期证据成立，落最小修复 + 注册表注销单测（Should-have-tests 升级，见 Test Strategy）；否则 adjudicated-不修 + 具名 successor（**WI11** 随 kernel 生命周期重构处置），理由落账。**裁决 = 落最小修复**：`__registerSurfaceChildScopeFactory(runtimeId, ...)` 于 runtime-factory.ts:63 注册、`dispose()` 从未注销——模块级 `surfaceFactories` Map 按 runtimeId 累积闭包（捕获整个 runtime 对象图），每个 dispose 过的 runtime 泄漏一条注册（真实保留泄漏，非理论面）。修复 = dispose 内 1 行 `__registerSurfaceChildScopeFactory(runtimeId, undefined)`（surface.ts 工厂已支持 undefined 注销语义）+ 测试探针 `__getSurfaceChildScopeFactoryRegistrySizeForTests`（非 barrel 导出，WI4 测试探针先例）+ 回归钉 `runtime-factory-surface-registry-dispose.test.ts`（5 runtime 建/弃后注册表归基线）；远小于 20 行、dispose 后本不应再开 surface，无行为风险。Should-have-tests 升级按 Test Strategy 落实。
- [x] Fix: 过时注释 `scope-kernel-extensions.ts:38-40`（WI9 审计非阻塞项）——按 WI12 D-1 单态订阅通道现状改写注释（纯注释，无行为面）。**落账**：subscribeDeps JSDoc 改为"WI9 D-3 单态——所有 store 形态呈现 kernel 内部 change channel（store-backed store 以自身 gated subscribe backplane 作为 store 级 change channel），在 scope-subscribe-deps.ts 内解析"。
- [x] Decision: flux-slice 残余（WI8 promotion trigger）——按 WI8 落档口径裁决：`alien-signals` 不在 lockfile、复跑需装依赖超出本 docs 计划授权 → **裁决采用 12-21 落档数字为 WI11 T4-4 判据输入**，并在该 Decision 中注明"WI11 启动前消费时须补跑复核"（WI8 原文义务转记）；裁决记录落 `docs/logs/`。**落账**：裁决记入 `docs/logs/2026/12-25.md` WI10 条目（12-21 §6 数字 200,970/9,570/11.5ms 与 signal 4,030/967/4.2ms 为 WI11 T4-4 判据输入；WI11 消费前须补跑复核）。
- [x] Fix: e2e 残余台账登记（WI8 Deferred，owner=WI10）——`docs/testing/e2e-baseline-ledger.md` 新增三条：① table-column-drag console-gate 假阳性族（component-lab schema，A/B 同族实证）；② airtable-replica-visual case05 既有视觉漂移（diffRatio 0.005059，pre-kernel）；③ 批次 61 红逐例对账表（WI8 r1 全量 198/61 的逐红归属：ledger 在册族 / 调用模式族 / console-gate 族 / 视觉漂移族）。**落账**：ledger 新增"2026-12-25 增补"节三族登记 + 四族互斥归属框架。
- [x] Proof: lesson 39/40 注册复核——`docs/lessons/README.md:144-145` 在册即勾（已预勘在册；不需新增 note）。**实证**：README:144-145 两条在册（39 scoped-green ≠ e2e 全量对账；40 错误消息字符串进 style-ratchet 扫描面）。
- [x] Proof: WI12 `scopeChangeHitsDependencies` barrel 导出（`flux-runtime/src/index.ts:29`）knip 判定复核——按"diagnostic face 保留"裁决确认 knip 基线不含未消费误报（或登记），落账。**实证**：导出在册（index.ts:29）；`check:knip-baseline` no new hits——knip 未将其报为未消费（测试面消费 + diagnostic face），保留裁决成立、零登记需求。
- [x] Decision: WI5 移交的 InlineForm FormRuntime 投影半边（`projected-form-runtime` store/runtime 代理归一，WI3→WI5→WI10 链）——本 docs 计划**不落代码归一**：评估结论（现状是否构成语义债/文档误导）落账；若需实现归一 → 显式 re-route successor=**WI11**（随阶段 B 契约面重构），禁止静默搁置。**评估结论**：现状（`createProjectedFormStore`/`createProjectedFormRuntime` 直接构造，setValue/setValues 经映射回调写父 store）语义自洽、有消费面与测试锁定，不构成行为债；但 store/runtime 双代理仍是 WI3 合并实现之外的平行投影形态（文档面已按现状改写，无误导）——归一属代码重构，**re-route successor=WI11**（随阶段 B 契约面重构处置）。
- [x] Proof: 若本 Phase 产生任何代码 diff：`pnpm --filter @nop-chaos/flux-runtime typecheck && pnpm --filter @nop-chaos/flux-runtime lint && pnpm --filter @nop-chaos/flux-runtime test` exit 0；纯 docs 则记录"零代码 diff"。**实证**：代码 diff 存在（dispose 修复 + 注释），三命令全 exit 0（typecheck/lint exit 0；test 1757 passed/1 skipped 179 files，含新回归钉）。
- [x] Proof: 全部 follow-up 处置表定稿（见下方处置表模板，执行时逐项填 landed/re-routed + successor + 证据 runId）。

处置表（Phase 3 必须产出并逐行勾选；行 = 来源计划+条目 / disposition / successor / 证据）：

| 来源        | 条目                                                                     | Disposition                                                                                                                                                                                                                                                                      | Successor                                      | 证据                                                                                 |
| ----------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------ |
| WI3 债(i)   | scanner-baselines +1/+1                                                  | landed（WI4 2026-12-24 注记已按 09ed6e5b6 先例重登记 discover 1019/async 529；命中源为 intentional/test-infra shape 家族，修复不成立）                                                                                                                                           | —                                              | `pnpm check:scanner-baselines` exit 0（runId-wi10-20261225）                         |
| WI3 债(ii)  | deps-baseline 循环行                                                     | landed——WI9 消解实证：live 53 = registered 53，WI9 移除行不在 live 集                                                                                                                                                                                                            | —                                              | `check:deps-baseline` exit 0 "no new circular dependencies"                          |
| WI3 债(iii) | knip KernelKey interim                                                   | Decision：登记为契约面保留（self-referential StateKernel 签名键，WI1 冻结面，无外部消费方）                                                                                                                                                                                      | WI11（signal 实现消费 StateKernel 签名时消解） | knip-baseline.json WI10 注记 + gate no-new                                           |
| WI5         | InlineForm FormRuntime 半边评估                                          | Decision：docs-only 评估完成——现状语义自洽（映射回调写父 store、测试锁定），不构成行为债；store/runtime 双代理归一为代码重构，re-route                                                                                                                                           | WI11（阶段 B 契约面重构）                      | 本行 + Phase 3 Decision 落账                                                         |
| WI7 D-3     | design §2.4 措辞修正                                                     | landed（"取代人工 paths hint" → 预订阅通道/兜底，hooks.ts:113-124 实现口径核对一致）                                                                                                                                                                                             | —                                              | state-management-kernel.md:156 diff                                                  |
| WI8         | e2e ledger 登记（table-column-drag 族 / airtable case05 / 批次 61 对账） | landed（3 条台账：console-gate 假阳性族 + case05 漂移 0.005059 pre-kernel A/B 实证 + 四族互斥对账框架）                                                                                                                                                                          | —                                              | e2e-baseline-ledger.md 2026-12-25 增补节 diff                                        |
| WI8         | flux-slice 数字转记裁定                                                  | Decision：12-21 §6 落档数字（现行 200,970/9,570/11.5ms；signal 4,030/967/4.2ms）为 WI11 T4-4 判据输入；**WI11 消费前须补跑复核**（alien-signals 不在 lockfile，本 docs 计划无装依赖授权）                                                                                        | WI11                                           | docs/logs/2026/12-25.md WI10 条目                                                    |
| WI6         | KernelKey 裁决                                                           | Decision（同 WI3 债 iii 行，合并）：契约面保留                                                                                                                                                                                                                                   | WI11                                           | knip gate                                                                            |
| WI6         | runtime-factory surface factory registry dispose 注销                    | landed（最小修复 = dispose 注销 1 行 + 测试探针 + 回归钉；泄漏面真实——注册表闭包按 runtimeId 永久持有 runtime 对象图；远小于 20 行，dispose 后无 surface 行为面，无 re-route 必要）                                                                                              | —                                              | runtime-factory.ts diff + runtime-factory-surface-registry-dispose.test.ts（1/1 绿） |
| WI9         | fork（useSyncExternalStoreWithSelector）退役                             | Decision：调用者清单不迁移（flux-react 5 处 + 跨包 20+ 处在役）、fork 退役归 WI11；**显式关闭"WI10 收口迁移裁决"备选触发**——renderer-runtime.md:190 fork 段复核无"将退役"暗示，无需修订                                                                                          | WI11                                           | WI9 log 调用者清单 + renderer-runtime.md:190 保留裁决                                |
| WI9         | scope-kernel-extensions.ts:38-40 过时注释                                | landed（comment-only：JSDoc 改 WI9 D-3 单态通道表述）                                                                                                                                                                                                                            | —                                              | scope-kernel-extensions.ts diff                                                      |
| WI12        | flux-runtime index.ts:29 barrel 导出保留裁定                             | landed——diagnostic face 保留：knip no-new-hits（无未消费误报，测试面消费 + kernel 内部命中通道在役）                                                                                                                                                                             | —                                              | `check:knip-baseline` 输出                                                           |
| WI12 D-2    | WI7 plan :35 ↔ WI12 D-2 双侧一致性核对                                   | Decision：核对完成——两文件记载一致互指（WI7 :35 的"唯一消费者已消失"前提已被 WI12 D-2 实测修正并记录 repurpose 裁决；WI7 plan 为历史 plan 原文按排除面保留）；现状叙事由本计划 renderer-runtime.md:53-54 修订承载（watch 通道 + paths hint 预订阅门，hooks.ts:113-124 实现一致） | —                                              | 本行 + renderer-runtime.md diff                                                      |

## Phase 4 — 全仓 grep 零残留证明 + 日志收口

Targets: `docs/logs/2026/`（当日条目）
Skill: none

- [x] Proof: 复跑 Phase 1 全套 grep（同模式集、同排除面）——活跃面命中数对照 Phase 1 inventory：Fix 项命中归零、保留项逐条与裁决一致；输出 diff 作为零残留证据（runId 落 Verification）。**实证**：63 → 59（修订 13 处落定后其文本残余命中均属保留规则 b——引用退役符号描述退役事实）；59/59 逐条对照 inventory 保留裁决一致。
- [x] Proof: Phase 2/4 文档门禁全套复跑（timeliness / references / garbled / anchors / owner-doc-semantics，各按其基线口径），exit code + 与 HEAD 基线比对结论落 Verification。
- [x] Fix: `docs/logs/{当日记}` 落 WI10 收口条目：owner 文档修订清单、inventory 计数、follow-up 处置表摘要、门禁结果（含 advisory 基线口径披露）。
- [x] Proof: `node tools/plan-status.mjs --check <本计划>` PASS。

## Execution

- Executor: smk-exec-wi10

## Draft Review Record

- dispatch review #review-wi10-20261224-1-2b7e9d64 to smk-review-wi10
- 2026-12-25：iteration 1，共识 pass #review-wi10-20261224-1-2b7e9d64

> 审查实勘：6 点名文档 + 设计文档修正全覆盖；cited file:line 逐一吻合当前树（docs 树重组后路径实存）；审查自 sweep 活跃面 61 命中，Phase 1 复核+扩充+禁止静默漏项结构闭环；Follow-up 处置表逐计划对账（WI3/5/6/7/8/9/12 全覆盖，WI13 不属 WI10 正确）；门禁绑定真实脚本；Non-Goals WI11 fence 正确。1 项激活前修正（处置表模板缺失——cold-start 违例）已补：13 行处置表模板落地（含 WI9 fork 备选触发显式关闭、WI12 双侧一致性核对行）。2 条建议（fork 行、D-2 行）随表落地。

## Verification

- 键裁定（doc-timeliness，2026-12-25）：advisory 工具基线 exit 1（34 dated-heading 既有）；闭包审计经 archive-HEAD 归一化 diff 核验本 diff **0 新增**，故不列 verify 键。原 receipt：exit=1 runId-wi10-20261225（基线口径）。
  - advisory 基线口径（计划 Prereqs 明示 exit 1 = PASS）：dated-heading 既有红 34 处，与 HEAD worktree 基线逐行 diff = 0 新增。
- 键裁定（doc-references，2026-12-25）：advisory 工具基线 exit 1（442 advisory）；闭包审计核验本 diff **0 新增**（6 既有锚随 HEAD-only 消解），故不列 verify 键。原 receipt：exit=1 runId-wi10-20261225（基线口径）。
  - advisory 基线口径（计划 Prereqs 明示 advisory exit 1）：local/line-ref 既有死锚 442 处，与 HEAD worktree 基线逐项 diff = 0 新增（13 既有项随 docs/analysis 未跟踪文件在盘而消解，反向无新增）。
- pass docs-garbled runId-wi10-20261225 exit=0 payload=2e233098c19855add5f28d77eff370edad82a35b9ce498c6d2b4a5f0f48d193d
- pass doc-anchors runId-wi10-20261225 exit=0 payload=2e233098c19855add5f28d77eff370edad82a35b9ce498c6d2b4a5f0f48d193d
  - check:active-doc-code-anchors：387 active docs，drift 1 处 whitelisted / 0 unregistered。
- pass owner-doc-semantics runId-wi10-20261225 exit=0
- pass plan-status runId-wi10-20261225 exit=0 payload=2e233098c19855add5f28d77eff370edad82a35b9ce498c6d2b4a5f0f48d193d
  - receipt integrity PASS（deliveryReady 的两键 exit=1 为上述 advisory 基线口径，非本 diff 失败）。
- pass scanner-baselines runId-wi10-20261225 exit=0 payload=2e233098c19855add5f28d77eff370edad82a35b9ce498c6d2b4a5f0f48d193d
- pass knip-baseline runId-wi10-20261225 exit=0 payload=2e233098c19855add5f28d77eff370edad82a35b9ce498c6d2b4a5f0f48d193d
- pass deps-baseline runId-wi10-20261225 exit=0 payload=2e233098c19855add5f28d77eff370edad82a35b9ce498c6d2b4a5f0f48d193d
- pass duplicates-baseline runId-wi10-20261225 exit=0 payload=2e233098c19855add5f28d77eff370edad82a35b9ce498c6d2b4a5f0f48d193d
- pass test-runtime runId-wi10-20261225 exit=0 payload=2e233098c19855add5f28d77eff370edad82a35b9ce498c6d2b4a5f0f48d193d
- payload 2e233098c19855add5f28d77eff370edad82a35b9ce498c6d2b4a5f0f48d193d base=9f3796a0aff5bd9e3536a8b6739591e38e5323b3 paths=["docs/architecture/dependency-tracking.md","docs/architecture/flux-core.md","docs/architecture/flux-runtime-module-boundaries.md","docs/architecture/renderer-runtime.md","docs/architecture/scope-ownership-and-isolation.md","docs/architecture/state-management-kernel.md","docs/components/object-field/design.md","docs/context/codebase-map.md","docs/handbook/quick-reference.md","docs/logs/2026/12-25.md","docs/references/renderer-interfaces.md","docs/references/terminology.md","docs/roadmaps/state-management-kernel-roadmap.md","docs/testing/e2e-baseline-ledger.md","packages/flux-runtime/src/runtime-factory.ts","packages/flux-runtime/src/state-kernel/scope-kernel-extensions.ts","packages/flux-runtime/src/state-kernel/surface.ts","scripts/baselines/knip-baseline.json","docs/plans/state-management-kernel/2026-12-24-0800-1-wi10-owner-doc-sync-plan.md","packages/flux-runtime/src/__tests__/runtime-factory-surface-registry-dispose.test.ts"]
  - flux-runtime 1757 passed / 1 skipped（179 files，含新回归钉 runtime-factory-surface-registry-dispose 1/1）；`--filter @nop-chaos/flux-runtime typecheck` / `lint` 均 exit 0。

## Closure

- dispatch audit #audit-wi10-20261224-1-e8b5a742 to smk-audit-wi10
- accepted #audit-wi10-20261224-1-e8b5a742: 独立闭包审计通过（独立复跑 11 项门禁全数一致：flux-runtime 1757/1skip 含新 dispose pin、typecheck/lint exit 0、docs-garbled/active-doc-code-anchors/owner-doc-semantics/scanner/knip/deps/duplicates 全 exit 0、doc-timeliness 与 doc-references advisory exit 1 经 archive-HEAD 归一化 diff 核验 0 新增；sweep 诚实性复核（4 模式 grep 残留全部映射 keep-rationale 且理由成立）；owner-doc 准确性逐一对照实际交付实现（dependency-tracking §1.5/1.7/1.8、renderer-runtime computed/watch、module-boundaries 11 模块、scope-ownership createItemScope 逐字段、quick-reference kernel-face、codebase-map、design §2.4/§3）；runtime-factory dispose 修复正确（runtimeId 恒为生成串不会误删 #default、幂等、pin 测试真实断言登记/注销）；13 行处置表全落地无静默搁置；plan hygiene（0 未勾、executor 在册、advisory exit=1 诚实记录、log 与复跑一致）；record-note 无需新增） payload=2e233098c19855add5f28d77eff370edad82a35b9ce498c6d2b4a5f0f48d193d ownership=whole-files

## Deferred But Adjudicated
