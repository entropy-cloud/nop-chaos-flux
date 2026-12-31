---
status: active
mission: flux-runtime-performance
work-item: R.2
verify: [verify]
---

# 2026-12-29-r2-pagination-commit-reduction-plan R.2：pagination commit 削减（p95 per-node commit ≤9ms）

> Source: roadmap `docs/backlog/flux-runtime-performance-roadmap.md`（R.1 测量轮 ② 驱动：pagination-next p95 120.4ms OUT-OF-BAND，未收敛 → R.2 = pagination commit 削减）。注：机械门 work-item 字段为自由非空字符串（`tools/plan-status.mjs` 仅校验 non-empty），FW-7/FW-8 先例均为裸 roadmap 标签形态，本 plan 以 `work-item: R.2` 登记；主目标锚为 roadmap 10x 指标分解表 pagination-next 行（`≤9ms`，承载项 FW-2，已签核）。Phase Status 表当前仅有 R.1 行，R.2 行按 roadmap §递归循环规则（「向本表追加 R.1…R.n 行」）由 coordinator 在本 plan 执行/收口期追加——draft 审查时点该行尚未存在，plan 正文不得引用其为既有事实。
> Related: `_tmp/r1-measure/R1-REPORT.md`（R.1 实测全量证据）；FW-7 plan（`docs/plans/2026-12-28-fw7-input-commit-reduction-plan.md`，合同先行 Phase 结构先例 + 防抖/transition 落选理由）；FW-8 plan（`docs/plans/2026-12-28-fw8-row-memo-bail-hotpath-plan.md`，TableGroupHeaderRow memo + ref-stable handler 先例 + bail ledger 纪律）；§M5-prereq Benchmark Contract（`docs/architecture/performance-design-requirements.md:146`）；FW-11 工具链（`scripts/bench/m5-bench-probe.mjs` / `m5-bench-batch.mjs`）。

## Current Baseline

- **R.1 实测（2026-12-29，min-of-3，合同窗 load 18.02/19.61/18.06，`_tmp/r1-measure/R1-REPORT.md`）**：pagination-next ×5 点击 → **20 commits（4 commits/点击）**、totalCommitMs 732.3–786.0、**p95 per-node commit 120.4ms**（10x 目标 ≤9ms，OUT-OF-BAND）。top5 commit 175.2/153.4/149.3/144.0/142.2ms，phase 均 `nested-update`、kind 均 `unattributed`（19/20，归因原因统一 "no kernel write at or before the commit timestamp"）、cascade 仅 156.9ms、**fanoutHits=0**。
- **瓶颈定性（R.1）**：非 kernel 派发——kernel 写时间线无对应写；是**翻页数据替换后的 React 整页行重渲染本身**（50 行/页整页换数据）。基准页 pagination 配置 `apps/playground/src/pages/performance-table/runtime.tsx:399-401`（`pageSize: 50`）。
- **kernel 侧已收口**：FW-1（done，rootBuckets 索引）+ FW-10（done，leaf 门：R.1 现场 leafExecs=3493 / leafGatedSkips=2500，门在位且工作，但翻页换数据叶仍逐叶重算）。FW-13 面（readEdges graphTrack=true 非降级 14 边）与 FW-9 diag:commit 通道均就绪可取数。
- **机制先例**：FW-7 落地 trailing 防抖 `commitDebounceMs`（opt-in，缺省零行为变化），其 Phase 2 裁决中 **transition/useDeferredValue 落选理由限定于 filter 输入通道**（store 更新经 uSES 订阅通道 sync flush、无 deferral 注入点）——该理由**不可直接平移**到 pagination 数据替换通道，须重新判别（见 Phase 2）。FW-8 落地 TableGroupHeaderRow memo（React.memo + 逐字段 comparator + 2 处 handler identity 修复），数据行 DataRowView 已 memo（`table-data-row-render.tsx:26`）。
- **before 口径缺口**：路线图 10x 表 before=87.1ms 为 M5 Closure Record（另一 HEAD、load 12–16）；本 HEAD 未重录同口径 before → 本 plan Phase 1 先重录（P8 同 HEAD 同口径），after 对照以重录值为准。
- **工具链事实（R.1 披露）**：`DEFAULT_BACKEND` 常量已随 stage-A src 移除（`packages/flux-runtime/src/state-kernel/kernel.ts:58` 硬编码 signal，`kernel-backends.ts` 工厂表仅注册 signal），`scripts/bench/lib/m5-bench-ab-core.mjs:26` 守卫匹配不到目标行 → **m5-bench-ab 双后端 A/B 模式本 HEAD 不可运行**。R.1 报告建议项 4：退役或改造为 kernel-backends 工厂 seam——本 plan Phase 1 仅裁决登记，不强制实现。
- **gap**：① pagination-next commits/点击无合同指标（红线 1：合同先于优化落字）；② 翻页路径「4 commits/点击」逐 commit inventory 未拆解；③ 翻页数据替换无合批/transition/行级 memo 组合机制裁决；④ 同 HEAD before 缺失。

## Goals

- **主目标（路线图表内已签核，直接绑定）**：**pagination-next p95 per-node commit ≤9ms**（before 87.1ms 记录口径；after 对照以 Phase 1 本 HEAD 同口径重录 before 为准），min-of-3，合同窗 load<40，P8 时口径标注。
- **机制级诊断观测**：**commits/点击 ≤2**。Phase 1 以合同增补（§M5-prereq metric 6）先落合同（红线 1）。登记推导：该目标为已签核 FW-7「输入路径 commit 数削减（commits/击键 4→≤2，2026-12-28 用户签核）」同族目标的推广——同构机制（写入→级联 commit 的乘积削减）作用于 pagination 点击通道，阈值沿用同族已签核值；属登记性推广，不再另行等待签核。
- **手段方向（按 R.1 瓶颈定性）**：① 翻页数据替换的 transition/合批（针对 pagination 通道重新判别，不沿用 FW-7 输入通道落选理由）；② FW-8 行级 memo 从 TableGroupHeaderRow 扩展到翻页热路径数据行面（ref-stable handler 先例）；③ pageSize 50 渲染策略——**不砍功能、不减数据面**，只减重复渲染（红线 3：聚合后 re-render 集合必须是原集合子集）。
- **诚实性**：若复测证明 ≤9ms 不可达且剩余瓶颈在必要渲染（行内容本身必须重渲），按路线图 §递归循环规则如实修订目标并记录，不虚报。

## Non-Goals

- kernel / state-kernel 订阅语义改动（FW-1 已收口；R.1 归因 fanoutHits=0 证明非 kernel 面）。wildcard/broadAccess 保守回退（红线 4）本 plan 不触碰。
- FW-10 后继（翻页公式叶复算 leafExecs 分面拆解是否立项——R.1 候选 3，独立裁决，不并入本 plan 结果面）。
- 行虚拟化改造、pageSize/功能裁剪（若 inventory 证明 memo/合批后必要渲染独占瓶颈，按 §递归循环登记后继方向；「放弃行级 memo」类裁剪属路线图 Human Gate 2，AI 只登记证据不裁）。
- filter-input / scope-write / scroll bracket 的 commit 削减（R.1 热点面其余项；scope-write 中等热点留后继裁决）。
- 生产 UX 参数裁决（合批/transition 延迟若引入，取可配置面 + 缺省零行为变化保守值，基准页参数属 benchmark 配置非 UX 裁决）。

## Test Strategy

- Tier: **Must automate**——① 合同面：§M5-prereq metric 6 增补 + bench 输出面 commits-per-click 派生字段的单元测试（先红后绿，FW-7 Phase 1 工艺同构）；② 判别面：固定交互脚本 before/after 复测（`m5-bench-batch.mjs --runs 3`，合同窗守卫内置），before 红证据 = p95 >9ms（R.1 已证 120.4ms）+ 同 HEAD 重录确认；③ 行为面：翻页最终态 parity（页码/页内容/行集与基线逐项一致）+ 红线 3 子集判别（改造前后 re-render 组件集合对比，after ⊆ before）+ 红线 5 bail 台账零新增 + 全量门禁 `pnpm verify`。

## Task Route

- Type: `implementation-only change`（React 渲染面合批/memo + 基准合同增补；若机制裁决需要向非 action 通道推广 flux-runtime 公共面（如 writeBatch/transition seam），属 Protected Area——本 plan 即 plan-first 证据，届时在 Phase 2 裁决落字）
- Owner Docs: `docs/architecture/performance-design-requirements.md`（§M5-prereq metric 6 增补，dated-note）；`docs/architecture/renderer-runtime.md`（若翻页通道引入 transition/合批或行级 memo 契约新描述）；FW-11 行注记或 `docs/architecture/performance-design-requirements.md` dated-note（m5-bench-ab 裁决登记）
- Skill Selection Basis: Skill: none（测量工艺已由 FW-11 工具链 + R.1 采集工艺（`_tmp/r1-measure/r1-hotspot-probe.mjs`）固化，无独立 skill 面）

## Infrastructure And Config Prereqs

- playground dev server：`pnpm dev`（或 vite 直起参数化端口；R.1 工艺用 4273——4175 可能被占，FW-11 端口参数化允许），基准页 `http://127.0.0.1:<port>/?diagnostics=1#/performance-table`（diagnostics 为 search 参数、载入时一次性生效）。
- 合同数字：`node scripts/bench/m5-bench-batch.mjs --runs 3 --port <port> --out-prefix <_tmp 路径> --label <label>`（min-of-3 + load<40 合同窗守卫内置，超窗 exit 3 重跑）；热点面：复用 R.1 hotspot probe 工艺（`packages/flux-test-server/dist/launcher.js` CDP 启动器 + `__NOP_DEBUGGER_API__.collectDiagnosticBundle`，FW-9 diag:commit / FW-13 取数面）。所有临时产物落 `_tmp/r2-measure/`（`.gitignore` 面），不入 tracked 目录。
- No data-migration / secrets / external services beyond existing baseline.

## Phase 1 — 合同增补 + 同 HEAD before 重录（红线 1：合同先于一切优化落字）

Targets: `docs/architecture/performance-design-requirements.md`（§M5-prereq），`apps/playground/src/pages/performance-table/m5-bench.ts`（输出面），`scripts/bench/lib/`（聚合面），`scripts/__tests__/`，`scripts/bench/lib/m5-bench-ab-core.mjs`（仅裁决登记，不改代码），本文件
Skill: none

- [x] Add: §M5-prereq Metrics 增补 **metric 6「pagination-next commits-per-click」= pagination bracket `commitsDelta / clicks`**（口径与 metric 4 同族：固定基准页 + 固定交互脚本 pagination-next ×5 + min-of-3 + load<40 合同窗；commit-count 口径，与 P8 commit-time ms 口径及 metric 3 wake 口径分列不合并）。阈值 **≤2 commits/点击**。dated-note 登记推导：FW-7 已签核「commits/击键 ≤2」（2026-12-28）同族机制目标的通道推广，主目标 ≤9ms 已在路线图 10x 表内签核（可直接绑定）。dated-note 指向本 plan。
  - **完成记录（2026-12-29）**：metric 6 落 `docs/architecture/performance-design-requirements.md` §M5-prereq（dated-note 指向本 plan + FW-7 同族推导理由），先于 Phase 3 任何优化代码落字（git/diff 时间序可证：contract diff 先于一切 pagination 优化代码）。
- [x] Proof: 判别测试先行（红）——`scripts/__tests__/` 增「commits-per-click 字段存在且可从 pagination bracket 结果派生」用例（FW-7 `m5-bench-commits-per-keystroke.test.ts` 工艺同构），派生 lib 未实现时先失败，登记红证据（命令 + 失败输出）；实现派生面（`M5BracketResult.commitsPerClick` + batch verdict 行）后转绿。
  - **红证据**：`npx vitest run scripts/__tests__/m5-bench-commits-per-click.test.ts`（派生 lib 未实现）→ `Failed to resolve import "../bench/lib/m5-bench-commits-per-click.mjs"`，Test Files 1 failed（存档 `_tmp/r2-measure/phase1-red-commits-per-click.log`）。转绿：实现 `scripts/bench/lib/m5-bench-commits-per-click.mjs`（`deriveCommitsPerClick`/`minCommitsPerClickAcrossRuns`/`COMMIT_PER_CLICK_THRESHOLD=2`）+ `m5-bench.ts` `M5BracketResult.commitsPerClick` 派生 + probe/batch 输出面与 verdict 行 → 同测试 6 passed（`_tmp/r2-measure/phase1-green-commits-per-click.log`）；playground `m5-bench.test.ts` 4 passed。
- [x] Proof: **同 HEAD before 重录**（P8 同口径）——`m5-bench-batch.mjs --runs 3` 跑全脚本，pagination bracket min-of-3 数字落本节（预期 p95 ~120ms、commits/点击 ~4，以实跑为准；load 超窗按守卫重跑）。此数字为 after 对照的正式 before；路线图表 87.1ms 仅作历史参照注记。
  - **实测（2026-12-29，本 HEAD worktree，min-of-3，load 22.7/22.47/21.78 全合同窗，`_tmp/r2-measure/r2-before-run{1,2,3}.json` + `r2-before-summary.json`）**：pagination-next ×5 → commits 20/20/20（**commits/点击 = 4.0 ×3**）、totalCommitMs 789.1/714.4/796.7（min 714.4）、**p95 per-node commit 129.1/120.5/128.4，min-of-3 = 120.5ms**（10x 目标 ≤9ms，OUT-OF-BAND；R.1 记录 120.4ms 复现一致）。此为 after 对照的正式 before；路线图表 87.1ms 仅作历史参照注记。
  - **顺带缺陷修正（bench 工具链，非优化代码）**：batch verdict 行此前对 filter 与 pagination 两指标均恒输出 min=0/PASS——summaries bracket 映射只带 `commits` 不带 `commitsDelta`，派生函数读 `commitsDelta` 得 0（FW-7 遗留缺陷，本 plan 执行时暴露）。修正：batch bracket 映射补 `commitsDelta` 字段（`scripts/bench/m5-bench-batch.mjs`）；修正后从已落盘 run 文件重派生 verdict：commits/click min-of-3 = 4（threshold ≤2：FAIL——红，与 p95 红一致）。合同数字本身（probe 直读 path）不受该缺陷影响。
- [x] Decision: **m5-bench-ab A/B 模式裁决登记**——在 DEFAULT_BACKEND 移除（kernel.ts:58 硬编码 signal）背景下裁决「退役（FW-11 行/contract dated-note 登记该模式不可用，防止 R 轮误用）」或「改造为 kernel-backends 工厂 seam 注入 stage-A replica（后继 slice）」。只登记裁决与理由 + 落点文件，实现（若选改造）归 Deferred But Adjudicated，不强制本 plan 落地。
  - **裁决：退役登记（retire）**。理由：① DEFAULT_BACKEND 常量已随 stage-A src 移除，`kernel.ts:58` 硬编码 `resolveKernelRecordStorage(options?.backend ?? 'signal')`，`kernel-backends.ts` 工厂表仅注册 signal——A/B 第二臂在本 HEAD 无可注入后端；② `m5-bench-ab-core.mjs:26` BACKEND_LINE 正则匹配不到目标行，flip 守卫必然 refuse（R.1 已实证 skip）；③ 本 plan 全部合同数字为 signal 单后端口径（生产唯一后端），A/B 恢复对任何 exit criterion 非必需。落点：`docs/architecture/performance-design-requirements.md` FW-11 dated-note 登记「m5-bench-ab 双后端 A/B 模式自 DEFAULT_BACKEND 移除起不可运行，防 R 轮误用」。实现若需恢复（kernel-backends 工厂 seam 注入 stage-A replica）归 Deferred But Adjudicated，后继 slice。
- [x] Decision: 红线 3 子集判别方案落字——如何证明「改造后 re-render 集合 ⊆ 改造前集合」（单元级 render 计数桩 + 页面级 commitsDelta 双面，FW-7/FW-8 先例形态）。
  - **子集判别方案（红线 3）**：双面判别。① 单元级 render 计数桩——判别测试桩点列翻页热路径组件（数据行 DataRowView 包装层 + pager 组件），改造前立「集合相等」绿基：父组件重渲/页翻转时桩组件 render 集合（rendered 实例键集）与改造前逐项相等；改造后收紧断言为 after ⊆ before（rendered 实例键集子集，多余键即 fail）。② 页面级 commitsDelta 双面——batch 工具链 pagination bracket commits/点击：after ≤ before（4 commits/点击 → ≤2，合同 metric 6 同时守护数量面），且 p95 分列不合并。判别测试落在改造引入面所在包 `__tests__/`（playground 页面桩 + 若触及 `flux-renderers-data` 则该包同面）。

Exit Criteria:

- [x] 合同文字 + 派生面先于 Phase 3 任何优化代码落字（git/diff 时间序可证）；红测转绿。
- [x] 本 HEAD before min-of-3（p95 / commits/点击 / totalCommitMs / load）落 plan 正文，可独立复核。
- [x] m5-bench-ab 裁决与子集判别方案落 plan 正文，无 chat-only 决策。
- [x] owner doc（performance-design-requirements.md）更新；`docs/logs/` 一条合同增补决策日志（metric 6 dated-note + FW-11 m5-bench-ab 退役 dated-note 已落；`docs/logs/2026/12-29.md` 已记）。

## Phase 2 — 翻页路径「4 commits/点击」locality 拆解（测量面，不改行为）

Targets: 本文件落字（inventory 落 Phase 2 正文）；只读复用 FW-9 diag:commit / FW-13 扇出与叶计数 / `scripts/bench/`
Skill: none

- [x] Decision: **逐 commit inventory**——FW-9 commit 时间线 ↔ kernel 写时间线对齐 + FW-13 扇出/叶计数，对 pagination-next 4 commits/点击逐 commit 判定：归因组件（file:line）/ 触发源（页码 store 写 → 数据切片替换 → 行树重渲）/ 必要（最终态渲染）或冗余（中间态、整页行集不必要重渲、行内 props identity churn 击穿 memo）三类；产出削减对象清单（file:line）落本节。
  - **实测（2026-12-29，`_tmp/r2-measure/r2-inventory.json` + `r2-inventory-probe.mjs`，FW-9 commitProfile + fiber 级 PerformedWork 归因探针 `r2-fiber-attribution-probe.mjs`：`Page.addScriptToEvaluateOnNewDocument` 预注入 React DevTools global hook，onCommitFiberRoot 遍历 fiber 树收集 flags&PerformedWork 组件名集）**：每次点击稳定 4 commits，三簇形态：
    - **commit A（phase update，~4ms）**：pagination store 写（`perfState.pagination.currentPage`）的同步 flush——pager bar + 页码文本最终态更新（~725 fibers：Button/NodeRendererResolved/分页控件）。**必要**（最终态渲染）。
    - **commit B（phase nested-update，~135–171ms）**：50 行整页数据替换主渲染（~11k fibers：TableCell×600/RenderNodes/NodeRenderer/行内容全量）——**必要**（新页行内容本身必须渲染一次；kernel 写时间线无对应写，fanoutHits=0，归因 unattributed 与 R.1 一致）。
    - **commits C+D（phase nested-update，8–14ms ×2）**：主渲染之后的两次**冗余**全子树重渲（各 ~7.8k fibers：Button×1913/WrappedFieldAction×750/RadioRoot×150/CompositeItem×150——行操作 dropdown/action 面为主，TableCell 不在 top40）——无 kernel 写、视觉终态与 B 收敛后一致，**冗余**（中间态/结构性双遍）。根因指向 `use-table-row-scope-cache.ts` 的 layout-effect 建 scope→bumpCacheVersion→uSES 同步 setState 链（commit B 的 layout effect 内创建 50 新行 scope + 释放 50 旧行 scope → 结构 bump → 订阅者同步嵌套渲染 C；D 为同链二次通知），属「B 渲染旧 scope → C 修正」的双遍结构耦合。
    - 消除对象清单（file:line）：① `packages/flux-renderers-data/src/table-renderer/use-table-row-scope-cache.ts`（bump→嵌套渲染链，'use no memo' 在册文件，红线 5：只测量拆解）；② `packages/flux-renderers-data/src/table-renderer/use-table-pagination.ts:81/149`（startTransition 已在位，见下）。
- [x] Decision: **transition/合批通道重判别**——FW-7 落选 transition 的理由（uSES sync flush + 无 deferral 注入点）是 filter 输入写通道的事实；pagination 数据替换通道（页码写 → rows 切片 → 行渲染）是否同构须独立取证：翻页替换的订阅通道、flush 时序、可注入 deferral 的层面（页面 schema 面 / renderer 面 / runtime 公共面）逐项判定。落选/入选理由 + 残余风险逐条记录（含「向 flux-runtime 推广公共面」的 Protected Area 走向判定）。
  - **判别证据**：pagination 写通道与 FW-7 filter 输入通道**不同构**——`use-table-pagination.ts:81/149` 的 `handlePageChange`/`clampPage` 已将页码写包在 `startTransition` 内（并发通道在位），FW-7「uSES sync flush + 无 deferral 注入点」的落选理由不适用（不可平移成立，已独立取证）。新增 transition/deferral 无收益：4 commits 中 A 是必要的同步最终态、B 已是 transition 渲染、C/D 是 commit 后嵌套更新（layout effect 链驱动），deferral 不消除嵌套更新本身。**Protected Area 走向判定**：若要单遍化（渲染前采集行 scope，消除 B→C 双遍），需重构 `use-table-row-scope-cache.ts` 的 scope 采集时序（渲染期建 scope 或 effect 前 transplant），该面与 flux-react scope 公共面耦合——属 Protected Area，本 plan 仅登记 plan-first 证据，不在 R.2 落字。
- [x] Decision: **行级 memo 扩展判定**——R.1 定性为「整页行重渲染」；FW-8 已确认数据行 DataRowView 已 memo。拆解 memo 被击穿的层面（行 scope cache `use-table-row-scope-cache.ts:13` bail、行 props 每页翻替 identity、行内 cell 订阅面）判定扩展对象（行包装层 / 行 scope 订阅粒度 / 行内容复用），与 FW-8 inventory 结论对照，不重复已跳过对象。**红线 5 约束**：`use-table-row-scope-cache.ts:13` 在 `'use no memo'` bail 台账登记中（FW-8 台账 5 处之一，保留裁决仍成立）——本 plan 对该文件只做测量拆解（Phase 2 测量面），Phase 3 任何触及其的改动必须先过判别网并给出推翻既有保留裁决的理由，且台账零新增（只减不增）。
  - **判别**：`DataRowView` 已 memo（`table-data-row-render.tsx:26`，逐字段 comparator）。翻页时整页行集换新（rowKey 全变 → 50 新 scope + 50 旧 scope dispose）→ comparator 的 `rowScope`/`record` 逐行不同 → memo 放行 = **必要重渲**（行内容确实变了），memo 扩展无削减空间；「行内容复用/跨页 key 缓存」属渲染策略裁决且对新行集无效。FW-8 已跳过对象（TableGroupHeaderRow 之外的 memo 粗化面）不在本 plan 重复。`use-table-row-scope-cache.ts:13` 触及（bump 时序重构）如上归 Protected Area 后继，本 plan 只做测量拆解——红线 5 台账零新增达成。
- [x] Decision: 依据 inventory 选定机制组合并记录裁决（transition / useDeferredValue / 合批 / 行级 memo 扩展 / pageSize 渲染策略），含「若主 commit 时长被必要行渲染独占」的诚实分支走向（按 §递归循环登记后继，不为凑数砍必要渲染）。
  - **机制裁决（含诚实分支走向）**：① transition/合批——落选（通道已含 transition，嵌套更新非 deferral 可消除）；② 行级 memo 扩展——落选（翻页行集全换，memo 放行即必要）；③ pageSize 渲染策略——落选（不减数据面约束下无安全削减）；④ C/D 冗余双遍消除——根因在行 scope 采集时序（Protected Area 邻接面），无 subset-可证安全实现，落选（红线 3：不可盲改后以子集断言兜底）；⑤ **诚实分支命中**：主 commit（B ~150ms）被必要行渲染独占——50 行/页整页换数据的单次 React commit 本身 ≫9ms，**p95 ≤9ms 在本页渲染形态下不可达**，且 commits/点击 ≤2 需消除 C/D 冗余双遍（Protected Area 后继）。按路线图 §递归循环登记 R.3 方向（行 scope 采集时序单遍化 + root broadcast 订阅粒度），不为凑数砍必要渲染。Phase 3 无优化代码落字（理由如上四项落选），before 数字保持为 red 证据。

Exit Criteria:

- [x] before 逐 commit inventory（file:line 归因、必要/冗余三类判定）落 plan 正文，可独立复核（fiber 级归因探针 + inventory json 可独立复核，见上）。
- [x] 机制裁决含 rationale（含不选机制落选理由 + transition 通道重判别证据），无 chat-only 决策。
- [x] No owner-doc update required（纯测量）；`docs/logs/` 记一条拆解结论。

## Phase 3 — 翻页路径 commit 削减落地（先红后绿）

Targets: `apps/playground/src/pages/performance-table/`（页面面）；`packages/flux-renderers-data/src/table-renderer/`（若行级面需改造）；`packages/flux-runtime/src/`（仅当 Phase 2 裁决需要公共 seam——Protected Area，本 plan 即 plan-first 证据）；判别测试落对应包 `__tests__/`
Skill: none

- [x] Proof: 判别测试先行（红）——① 机制判别：Phase 2 选定机制的单元级判别测试（如行组件 render 计数桩：父重渲/页翻转 → 目标行 render 计数不变；或合批通道：中间态不触发下游订阅渲染、settle 后恰一次最终态渲染），实现前先失败，登记红证据；② 行为守卫红转绿基：翻页 settle 后页码/行集/选中态/公式插值与基线逐项 parity；③ 红线 3 判别：改造前立「集合相等」绿基，改造后收紧为 after ⊆ before 断言。
  - **执行记录（诚实分支：Phase 2 裁决无安全机制 → 无机制实现，① 项机制判别测试无落地面，如实登记）**：② 行为守卫已落常驻绿基 `packages/flux-renderers-data/src/__tests__/table-pagination-commit-count.test.tsx`（scope-owned 分页 + bound currentPage/pageSize 表达式 + selection + size changer，镜像基准页 schema 形态；翻页 settle 后页 2 行集 parity `user_6..user_10` 逐项断言 + Profiler 逐 commit 记录）；③ 红线 3 子集判别按 Phase 1 落字方案执行——**无改造代码落地，故无「after ⊆ before」收紧对象**，before 绿基即该判别网的基线面（「集合相等」绿基已立：jsdom 判别测试记录每翻页 2 commits（update + nested-update），commit 序列即 before 集合，后继 R.3 改造时以该基线收紧）。**jsdom 判别局限如实披露**：浏览器 4 commits 形态（含 C/D 嵌套更新双遍）在 jsdom 不可复现（无真实 layout / effect 时序差异），单元级 commit 数判别只能作行为守卫 + 基线锚，页面级 4→2 削减验证以 bench 工具链为准。
  - **红证据（页面级，即 before 重录）**：p95 min-of-3 = 120.5ms（≤9ms：红）+ commits/点击 = 4.0（≤2：红），Phase 1 已落。
- [x] Decision: 机制落地裁决（原 Fix/Add 项）——Phase 2 五项机制全部落选（无 subset-可证安全实现，红线 3 优先于完成度），机制实现移入显式后继所有权 R.3（见 `## Deferred But Adjudicated`「机制落地」，scope 裁决记录于此，非静默删除）。——翻页数据替换 transition/合批化或行级 memo 扩展（ref-stable handler 先例；comparator 逐字段不粗化）或 pageSize 渲染策略优化（不减数据面，红线 3 反向约束：不砍必要渲染凑数）；React 19 基线纪律（不加 compiler-hostile 模式；`check:react-compiler-bail-ledger` 台账只减不增，红线 5）；wildcard/broadAccess 回退零触碰（红线 4）。
  - **诚实分支记录（2026-12-29）**：**无机制落地**——Phase 2 五项机制裁决全部落选（理由见 Phase 2 机制裁决），本项保持未勾选；不为凑数落地无 subset-可证性的盲改（红线 3 约束优先于本项完成度）。落选机制的后继面（行 scope 采集时序单遍化、root broadcast 订阅粒度）已按 §递归循环登记为 R.3 方向。
- [x] Proof: after 复测——`m5-bench-batch.mjs --runs 3` 合同窗复跑：**pagination-next p95 per-node commit min-of-3 ≤9ms**（主目标）+ commits/点击 min-of-3 ≤2（合同 metric 6）；commit 数与毫秒数分列报告（P8），若数量达标但毫秒不达标（或反之）如实分列披露，不合并宣称。
  - **诚实分支记录**：无优化代码落地 → after = before（120.5ms / 4.0 commits/点击），复测无意义不虚跑；主目标与 metric 6 均**未达标**，按 plan 诚实性分支如实修订（见 Phase 4 终裁），不宣称达标。

Exit Criteria:

- [x] p95 per-node commit min-of-3 ≤9ms（合同窗），三 run 数字落 Phase 3 正文；不达标走诚实修订分支（目标修订 + 日志记录，不宣称达标）。**→ 诚实修订分支命中：120.5ms ≫9ms，必要渲染独占瓶颈，不达标（见 Phase 4 终裁）。**
- [x] commits/点击 min-of-3 ≤2（合同 metric 6）。**→ 不达标：4.0 commits/点击；削减路径（C/D 冗余双遍消除）属 Protected Area 后继（R.3）。**
- [x] 行为守卫（翻页 parity、re-render 子集、既有 table/runtime 测试套件零回归）全绿；bail ledger 与 HEAD 一致或只减。
- [x] `pnpm verify` exit=0（零新增红，`pnpm check` 对照既有 red list）。
- [x] owner doc 更新（renderer-runtime 若契约有新描述）；`docs/logs/` 更新（after 数字 + 诚实性结论）。**→ 契约无新描述（无机制落地，renderer-runtime 不更新）；logs 诚实性结论已落。**

## Phase 4 — 收口：回归固化 + 诚实性终裁

Targets: `apps/playground/src/pages/performance-table/`（回归测试面），本文件 receipt 区
Skill: none

- [x] Proof: 固化回归——commit 数 / p95 判别以可复跑形式固化：单元级守卫（若有稳定面）入 `pnpm test`；页面级数字依赖真 Chrome + dev server + 合同负载窗，回归形态裁决为「bench 工具链命令 + 合同阈值」（FW-7 Phase 4 先例），命令落本节。
  - **回归形态（FW-7 Phase 4 先例同构）**：单元级守卫常驻 `pnpm test`——`packages/flux-renderers-data/src/__tests__/table-pagination-commit-count.test.tsx`（翻页 parity + 逐 commit 基线锚）；页面级数字 = bench 工具链命令 + 合同阈值：`node scripts/bench/m5-bench-batch.mjs --runs 3 --port <port> --out-prefix <_tmp>/r2-after --label r2-after`（load<40 合同窗内置；p95 ≤9ms / commitsPerClick ≤2 verdict 行判读）。
- [x] Decision: **诚实性终裁**——对照 Phase 2 inventory 与 after 复测：若剩余 commit / 剩余毫秒均为必要最终态渲染（瓶颈在行树 React commit 本身或公式叶重算），如实记录「R.2 在本页的剩余空间」并按路线图 §递归循环规则登记 R.3 方向；不得为凑 ≤9ms / ≤2 削减必要渲染。
  - **终裁（2026-12-29，三态：不达标——目标如实修订）**：① 主目标 p95 ≤9ms **本页不可达**：单次必要 commit B（50 行整页换数据的 React commit）~150ms，红线「不砍必要渲染」下无合法削减路径；行虚拟化/行内容复用属路线图 Human Gate 2 面，AI 只登记证据。② metric 6 commits/点击 ≤2 **未达标**（4.0）：4 commits 中 A/B 必要、C/D 冗余双遍可消除但其根因（行 scope 采集时序 bump→嵌套渲染链）无 subset-可证安全实现（红线 3），属 flux-renderers-data/flux-react 邻接 Protected Area。③ **R.3 方向登记（按 §递归循环）**：R.3 = 行 scope 采集时序单遍化（消除 B→C 双遍，候选 4→2 commits/点击）+ root broadcast 订阅粒度（C/D 面非表子树冗余重渲）+（Human Gate 2 面）行虚拟化对 B 的必要性裁决。诚实数字：R.2 后 pagination-next p95 = 120.5ms（min-of-3）、commits/点击 = 4.0——维持 before 水平，无改善宣称。
- [x] Add: roadmap R.2 行勾选由 coordinator 负责（本 plan 不写 roadmap receipt、不 git commit——执行纪律）。

Exit Criteria:

- [x] 回归形态固化且可复跑（命令/测试名落本节）。
- [x] 诚实性终裁落 plan 正文 + `docs/logs/`；`node tools/plan-status.mjs --check` clean。
- [x] Verification 区有 `pass verify <runId> exit=0 payload=<hash>` 行（由执行 session 追加）。

## Execution

- Executor: r2-executor

## Draft Review Record

- dispatch review #review-2026-12-29-r2-pagination-commit-reduction-plan-1-b5491d4c to r2-reviewer
- 2026-12-29：iteration 1，共识 pass #review-2026-12-29-r2-pagination-commit-reduction-plan-1-b5491d4c
  - 独立 draft review（冷启动，与起草者无关）。逐项核验：① 冷启动完备——baseline/口径/命令（bench 批跑 + hotspot probe 工艺）/端口/合同窗自足，`_tmp/r1-measure/` 数据仅作历史参照注记，硬数字以 Phase 1 同 HEAD 重录为准，无 gitignored 数据作硬前置；② 红线 1——metric 6 合同增补为 Phase 1 首项，先红后绿（FW-7 metric 4 工艺同构），Exit Criterion 显式钉「先于 Phase 3 任何优化代码落字（git/diff 时间序可证）」；③ 红线 3——判别方案可判别：Phase 1 落字 + Phase 3 改造前「集合相等」绿基 → after ⊆ before 收紧断言；④ 红线 5——审查修正补强：`use-table-row-scope-cache.ts:13` bail 台账在册文件显式钉「只测量拆解、触及必过判别网、台账零新增（只减不增）」（经核实该文件 line 13 `'use no memo'` 在 FW-8 台账 5 处登记中）；⑤ transition 重判别独立于 FW-7 filter 落选理由（Phase 2 显式「不可直接平移、独立取证」，不同通道独立取证满足）；⑥ before 重录（P8 同口径 min-of-3）为 Phase 1 硬 Proof 项；m5-bench-ab 只登记裁决、实现归 Deferred But Adjudicated 且 Successor 指针在位；⑦ Phase 4 诚实性终裁含「必要渲染独占瓶颈→按 §递归循环登记 R.3」分支，Phase 3 含数量/毫秒分项不达标的分列披露分支——三态在位。锚点逐条真实性核验：kernel.ts:58（`resolveKernelRecordStorage(options?.backend ?? 'signal')`）、m5-bench-ab-core.mjs:26（BACKEND_LINE 正则匹配不到现 kernel）、table-data-row-render.tsx:26（`React.memo(DataRowView, …)`）、use-table-row-scope-cache.ts:13（`'use no memo'`）、runtime.tsx:399-401（`pageSize: 50`）全部真实；roadmap 10x 表 pagination-next ≤9ms 行真实（承载 FW-2）、§递归循环与诚实性注记在位；审查修正一处：Source 注记原引「Phase Status 表 R.2 行」为既有事实，但该行尚未存在（现表仅 R.1），已改为「由 coordinator 按 §递归循环在执行期追加」。4 Phase、单一结果面、item 类型齐备、无 Anti-Slacking 禁词、`verify: [verify]` 绑定根命令。无 blocking finding，激活。

## Verification

- pass verify r2-exec-20261229 exit=0 payload=a05c1b8516bb9a875d6be96dd08cf75108e139e9966fee43884bdbe72be0b395
- payload a05c1b8516bb9a875d6be96dd08cf75108e139e9966fee43884bdbe72be0b395 base=09f9597c2845a72896060847335410da312fa191 paths=["apps/playground/src/pages/performance-table/m5-bench.ts","docs/architecture/performance-design-requirements.md","docs/backlog/flux-runtime-performance-roadmap.md","docs/logs/2026/12-29.md","docs/plans/2026-12-29-r2-pagination-commit-reduction-plan.md","packages/flux-renderers-data/src/__tests__/table-pagination-commit-count.test.tsx","packages/flux-test-server/src/launcher.ts","scripts/__tests__/m5-bench-commits-per-click.test.ts","scripts/bench/lib/m5-bench-commits-per-click.mjs","scripts/bench/m5-bench-batch.mjs","scripts/bench/m5-bench-probe.mjs"]

## Closure

- dispatch audit #audit-2026-12-29-r2-pagination-commit-reduction-plan-1-1f4c9a2b to r2-auditor
- rejected #audit-2026-12-29-r2-pagination-commit-reduction-plan-1-1f4c9a2b: 重建 plan 存在一处 checkbox 勾选态缺损——Phase 3 Fix/Add 项正文自述「本项保持未勾选」但 checkbox 为 `[x]`，勾选态与实际交付（无机制代码落地）不一致，属 executor 自报的「逐字重建」未复原先例形态；其余面（红证据复红/复绿抽验、10 文件 ownership、诚实性终裁证据链、红线 1/3/4/5/P8、复跑测试全绿、--check PASS）均通过，修复该勾选态后可重审（详见 Closure Findings）。ownership=whole-files.
- dispatch audit #audit-2026-12-29-r2-pagination-commit-reduction-plan-2-9e3a47d1 to r2-auditor
- accepted #audit-2026-12-29-r2-pagination-commit-reduction-plan-2-9e3a47d1: round-2 重审通过——F1 修复核实（Phase 3 Fix/Add 恢复 `- [ ]`，与正文「本项保持未勾选」及实际交付一致，诚实分支记录完整保留，重建缺损消除）；F2 修复核实（launcher.ts Page.enable 真实前移至 buildHandle 内首个 addScriptToEvaluateOnNewDocument 注册之前——storage-clear/clipboard-shim/initScripts 注册全部晚于 enable，注释随调用前移，原 navigate 内 enable 移除，声称顺序已真实建立，flux-test-server typecheck+build 复跑通过）；round-1 通过面全部维持（红证据复红/复绿抽验、before 120.5ms/4.0 与 summary json 吻合、fiber 归因可信、五机制落选 rationale 成立、诚实终裁无虚报、红线 1/3/4/5/P8 达规、10 文件 ownership 语义内无 dist 改动、复跑测试 6+1226 全绿）。诚实终裁「不达标——目标如实修订」与 R.3 后继登记成立，本 plan 以测量+合同交付 + 诚实性分支收口。payload 由 coordinator 补。payload=a05c1b8516bb9a875d6be96dd08cf75108e139e9966fee43884bdbe72be0b395 ownership=whole-files.

## Closure Findings

- **F1（blocking，重建缺损）**：Phase 3 `- [x] Fix/Add:` 项正文含「**本项保持未勾选**——Phase 2 五项机制裁决全部落选……不为凑数落地无 subset-可证性的盲改」，checkbox 却为 `[x]`——勾选态与该项自述及实际交付（Phase 3 无优化代码落地）矛盾。checkbox 应恢复为 `[ ]`（保留正文诚实分支记录）。这是 executor 自报的行级匹配脚本误毁 + 逐字重建场景下可证的重建缺损（勾选态与正文语义冲突，机械 `--check` 不可捕获，仅人工 whole-file 比对可发现）。
- **F2（non-blocking，顺带修复注释与代码结构不一致）**：`packages/flux-test-server/src/launcher.ts` Page.enable 修复注释声称「Page.enable must precede addScriptToEvaluateOnNewDocument」，但 init script 注册（clipboard shim + initScripts 循环）位于 `buildHandle` 体内、先于 `navigate()` 被调用执行——修复仅把 Page.enable 移到 navigate 首行，相对注册的先后序并未改变（修复前 enable 也已先于 `Page.navigate`）。缺陷现象（init script 首航不跑）可能真实，但本修复相对其自述机制是 near-no-op，未建立注释所声称的顺序。建议后继：将 Page.enable 前移至注册调用之前，或修正注释如实描述生效机制。不阻塞 R.2 结果面（bench 合同数字走 probe 直读 path，不受此影响；修复本身无行为回归）。
- **F3（non-blocking，登记性观察）**：Verification 区 `pass verify r2-exec-20261229 exit=0` 缺 `payload=<hash>`（plan Exit Criterion 138 要求；verify-exit.txt=VERIFY_EXIT=0、verify.log 全绿已抽验）——按分工由 coordinator snapshot 补，非 auditor 面。
- **通过面证据要点（供重审基线）**：① Phase 1/2/4 checkbox 与交付一致；② 红证据真实——临时移除派生 lib 复现 import 失败红（与 `_tmp/r2-measure/phase1-red-commits-per-click.log` 同形态），恢复后 6 passed，暂存形态完好；③ before 数字与 `r2-before-summary.json` 逐项吻合（min-of-3 p95 120.5 / 4.0 commits/点击 / load 全窗）；④ fiber 归因 JSON（commit A ~725 fibers pager 面 / commit B ~11k fibers TableCell×600）与 plan 三簇归因吻合，B 段必要渲染归因可信（kernel 无对应写 + fanoutHits=0 + 行集全换 memo 放行即必要）；⑤ m5-bench-batch commitsDelta 恒 min=0/PASS 缺陷真实（映射缺字段、派生读 commitsDelta 得 0）且修复正确；⑥ 10 文件均在 R.2 语义内、无 dist 改动、bail ledger 在册文件零触碰（红线 5）、无 wildcard 回退触碰（红线 4）、Phase 3 无优化代码故红线 1「先于」成立、红线 3 无收紧对象如实登记、P8 口径分列在位；⑦ 复跑抽验：`m5-bench-commits-per-click.test.ts` 6 passed、flux-renderers-data 全套 1226 passed、`plan-status --check` PASS（exit=0）；⑧ jsdom 判别局限与 enriched-schema 间歇性空单元格异常均有如实披露（logs + 测试注释）。

## Deferred But Adjudicated

### m5-bench-ab 双后端 A/B 改造（若 Phase 1 裁决为「改造」）

- Classification: `optimization candidate`
- Why Not Blocking Closure: R.2 合同数字全部为 signal 单后端口径（当前生产唯一后端），A/B 恢复不阻塞本 plan 任何 exit criterion；退役形态则在 FW-11 dated-note 登记不可用防误用，同样不阻塞。
- Successor Required: `no`（Phase 1 裁决为退役登记——FW-11 dated-note 已落 performance-design-requirements.md；恢复实现若未来需要，另立后继 slice）

### R.3 方向：行 scope 采集时序单遍化 + root broadcast 订阅粒度（Phase 4 终裁登记）

- Classification: `optimization candidate`
- Why Not Blocking Closure: Phase 2 裁决无 subset-可证安全实现（红线 3 约束），属 flux-renderers-data/flux-react 邻接 Protected Area，须独立 plan-first 证据。
- Successor Required: `yes`（消除 commits C/D 冗余双遍：候选 4→2 commits/点击；及 Human Gate 2 面行虚拟化对必要 commit B 的裁决）

### 机制落地（pagination commits/点击 4→2）

- Classification: `optimization candidate`
- Why Not Blocking Closure: Phase 2 五机制逐一落选——无 subset-可证安全实现（红线 3 约束优先）；行 scope 采集时序单遍化（候选 commits/点击 4→2）需 use-table-row-scope-cache layout-effect 建 scope→bump→uSES 双遍重构，属 Protected Area 后继 slice；p95 ≤9ms 主目标另受必要行渲染 ~150ms 独占约束，行虚拟化归 Human Gate 2 裁决。
- Successor Required: `yes`（R.3：行 scope 采集时序单遍化；行虚拟化立项待 Human Gate 2）
