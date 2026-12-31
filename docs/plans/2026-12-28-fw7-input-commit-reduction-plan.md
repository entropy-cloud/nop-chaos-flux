---
status: active
mission: flux-runtime-performance
work-item: FW-7
verify: [verify]
---

# 2026-12-28-fw7-input-commit-reduction-plan FW-7：filter 输入路径 commit 数削减（~4 → ≤2 commits/击键）

> Source: roadmap `docs/backlog/flux-runtime-performance-roadmap.md` FW-7（输入路径 commit 数削减：filter 输入 transition/防抖 + 订阅级联合并审计，locality probes 定位「一写多 commit」链）。目标值「commits/击键 ≤2（before ~4）」已获用户签核（Human Gate 1 FW-7 半边解除），本 plan 可绑定达标宣称。
> Related: 12-27 实测（`docs/logs/2026/12-27.md`：filter 20 步 → 81 commits、平均单 commit 30.3ms、双后端 p95 噪声内 133.9/138.0——瓶颈在 React commit 非存储后端）；FW-6 writeBatch 先例（action 写窗口合批，`docs/plans/2026-12-28-fw6-action-multi-write-batch-plan.md`，机制 `packages/flux-runtime/src/runtime-factory.ts:645` + `packages/flux-action-core/src/action-dispatcher/action-execution.ts:77,255`）；FW-9 commit-profile 取数面（`apps/playground/src/pages/performance-table/fw9-commit-profile-install.ts`）；FW-13② 扇出统计（`packages/flux-runtime/src/state-kernel/kernel-diagnostics.ts:45` 注释即 FW-7 负载数据依据）；FW-11 工具链（`scripts/bench/m5-bench-probe.mjs` / `m5-bench-batch.mjs`）；FW-8（行级 memo，互补杠杆不重叠）。

## Current Baseline

- **实测数字（12-27 A/B 分解）**：filter-input bracket 20 步（`FILTER_INPUT_STEPS`）→ **81 commits ≈ 4.05 commits/击键**；React 渲染总耗时 ≈ bracket 全耗时；平均单 commit 30.3ms；p95 commit 133.9ms（stage-A）/ 138.0ms（signal），双后端噪声内——**页面瓶颈是子树 React commit 数量与成本，不是 kernel 存储后端**。
- **基准面锚点**：固定交互脚本 filter 段 `apps/playground/src/pages/performance-table/m5-bench.ts:398`（label `filter-input`，per-step wake 已采集）；selector `m5-bench.ts:112`（`[data-testid="perf-filter-input"] input`）；bracket 结果已含 `commitsDelta`/`avgCommitMs`/`p95CommitMs` 字段（types 见 `m5-bench.ts:47-63`），但「commits/击键」尚非合同指标——**合同节无该指标与 ≤2 阈值**。
- **输入面锚点**：filter 输入 schema `apps/playground/src/pages/performance-table/schema.ts:187-199`（`input-text` name=`perfState.filterText`，写入 page scope store `perfState`，`runtime.tsx:397`）；同 container 内 `perf-filter-state-text` 直接插值读同一路径（每次击键至少该文本节点必渲染一次——必要 commit）。
- **机制面锚点**：FW-6 writeBatch 已落地（`writeBatch` 配置面 `runtime-factory.ts:645`、action 执行 begin/end 包裹 `action-execution.ts:77,255`），仅 action 通道消费——**输入（onChange 逐键写 store）不走 action 通道，无合批**；FW-13② 扇出统计（kernelFlushStats + 按路径命中排行）与 FW-9 `diag:commit` 帧（commit 时间线 ↔ kernel 写时间线对齐）均已就绪，可定位「一次写入 → 多个 commit」的组件链。
- **gap**：①「一写多 commit」链无 inventory（4 commits/击键的构成：哪些是必要订阅、哪些是级联冗余，未拆解）；② 输入路径无 transition/防抖/合批机制；③ 合同缺 commits-per-keystroke 指标与阈值（红线 1：合同先于优化落字）。

## Goals

- **合同先行**：M5-prereq Benchmark Contract 增补「filter-input commits-per-keystroke」指标（口径 = `commitsDelta / steps`，min-of-3 / sub-40 load，P8 时口径标注沿用），阈值 ≤2，先于任何优化代码落字（红线 1）。
- **链路拆解**：用 FW-9 commit-profile + FW-13② 扇出统计做 locality probe，产出 filter 输入路径「一写多 commit」inventory——逐 commit 判定必要/冗余与归因组件（file:line 落 Phase 2）。
- **commit 数削减**：inventory 驱动的输入路径改造——filter 输入写入合批/transition/防抖 +（若 inventory 显示冗余来自订阅粒度）订阅级联合并；**commits/击键 ≤2（min-of-3，合同窗）**。
- **红线 3 全程钉住**：聚合后 re-render 集合必须是原集合子集（含 transition/防抖后的最终态渲染集合）；wildcard/broadAccess 保守回退不削弱（红线 4）。

## Non-Goals

- FW-8（行级 memo / bail 台账——互补杠杆，已 done）；FW-10（公式求值信号图轨）；FW-2（快照免重算）。
- pagination-next / scope-write / scroll bracket 的 commit 削减（本 plan 只钉 filter 输入路径；同构推广留后继裁决）。
- kernel 订阅索引结构改动（FW-1 已统一通道结构；本 plan 不动 `state-kernel` 订阅语义，除非 Phase 2 inventory 证明冗余必须由 kernel 侧解决——届时按 Deferred 裁决另立后继）。
- 页面 p95 commit 毫秒数宣称（commit 数与毫秒数独立报告；≤2 只钉 commits/击键）。
- 生产通道防抖策略的 UX 裁决（防抖延迟值若引入，取可配置面 + 缺省零行为变化的保守值，UX 参数裁决留需求方）。

## Test Strategy

- Tier: **Must automate**——① 合同面：bench probe 输出新增 commits-per-keystroke 字段的单元测试（先红后绿）；② 判别面：固定交互脚本 before/after 复测（`scripts/bench/m5-bench-probe.mjs` min-of-3，load 合同窗守卫），before 记录 ≥3 commits/击键红证据；③ 行为面：防抖/transition 不丢最终值（输入序列结束后 store 最终值 == 最后键入值）+ re-render 集合子集判别（红线 3）+ 全量门禁 `pnpm verify`（单 key）。

## Task Route

- Type: `app-layer design change`（React 输入路径渲染行为 + 输入写入通道；Protected Area：若触及 `packages/flux-runtime` / `flux-core` / `flux-formula` 源码须 plan-first——**本 plan 即该 plan**；`apps/playground` 与 `scripts/` 直改）
- Owner Docs: `docs/architecture/performance-design-requirements.md`（§M5-prereq Benchmark Contract 指标增补，dated-note）；`docs/architecture/renderer-runtime.md`（若输入路径引入 transition/防抖契约描述）；`docs/architecture/flux-core.md`（仅当 write-drain 机制推广出 flux-core 公共新面）
- Skill Selection Basis: Skill: none（测量工艺已由 FW-11 工具链固化，无独立 skill 面）

## Infrastructure And Config Prereqs

- 复跑基准需 playground dev server（`pnpm dev`）+ `scripts/bench/m5-bench-probe.mjs --port <port> --out <file> --max-load <合同窗>`；min-of-3 用 `m5-bench-batch.mjs --runs 3`；load 合同窗守卫内置（超窗 exit 3）。
- FW-9 commit-profile 取数经 playground `?diagnostics=1` 诊断通道；FW-13② 扇出统计经 `kernelFlushStats` 面——均只读复用，不新增插桩点。
- No data-migration / secrets / external services beyond existing baseline.

## Phase 1 — 基准合同增补（先于优化落字，红线 1）

Targets: `docs/architecture/performance-design-requirements.md`（§M5-prereq），`apps/playground/src/pages/performance-table/m5-bench.ts`（输出面），`scripts/bench/lib/`（聚合面），`scripts/__tests__/`
Skill: none

- [x] Add: 合同节增补指标 **filter-input commits-per-keystroke = commitsDelta / steps**（口径：固定基准页 `#/performance-table` `?diagnostics=1` + 固定交互脚本 filter bracket ×20 + min-of-3 + load <40 合同窗；P8 时口径标注：本指标计 commit 次数，与 actualDuration 毫秒口径分列），阈值 **≤2**（用户签核值，2026-12-28）。dated-note 指向本 plan。（落地：`docs/architecture/performance-design-requirements.md` §M5-prereq Metrics metric 4 + dated-note。）
- [x] Proof: 判别测试先行（红）——`scripts/__tests__/`（或 bench lib 测试）新增「commits-per-keystroke 字段存在且可从 bracket 结果派生」用例，字段未实现时先失败，登记红证据（命令 + 失败输出）。（`scripts/__tests__/m5-bench-commits-per-keystroke.test.ts`；红证据：`pnpm exec vitest run scripts/__tests__/m5-bench-commits-per-keystroke.test.ts` → `Failed to resolve import "../bench/lib/m5-bench-commits-per-keystroke.mjs"`（lib 未存在，1 failed）；实现 `scripts/bench/lib/m5-bench-commits-per-keystroke.mjs` + bench 输出面 `M5BracketResult.commitsPerKeystroke`（`apps/playground/src/pages/performance-table/m5-bench.ts`）后转绿 6/6。）

Exit Criteria:

- [x] 合同文字落地且先于 Phase 3 任何优化代码（时间序可由 git/diff 证明）。（合同增补 + 判别测试先落字；Phase 3 的 `commitDebounceMs` 实现后于本节完成。）
- [x] bench 输出面派生字段实现，红测转绿。（`M5BracketResult.commitsPerKeystroke` + probe/batch 日志行 + batch min-of-N FW-7 verdict 行。）
- [x] owner doc（performance-design-requirements.md）更新；`docs/logs/` 按需（合同增补为决策项，须一条日志）。（12-28 日志 FW-7 节。）

## Phase 2 — 「一写多 commit」链 locality 拆解（测量面，不改行为）

Targets: 本文件落字（inventory 落 Phase 2 正文），只读复用 `fw9-commit-profile-install.ts` / `kernel-diagnostics.ts` / `scripts/bench/`
Skill: none

- [x] Proof: before 复测（红证据钉数）——`m5-bench-batch.mjs --runs 3` 跑 filter-input bracket，逐 run 记录 commits/击键（预期 ~4，以实跑为准）；load 超窗则按守卫重跑。数字落本节，作为 after 对照基线。（before min-of-3 落本节末尾数字表。）
- [x] Decision: **81-commit 链 inventory**——FW-9 commit 时间线 ↔ kernel 写时间线对齐读数 + FW-13② 扇出排行，逐 commit 判定：归因组件（file:line）/ 触发订阅路径 / 必要（最终态渲染所需）或冗余（同值重渲、级联快照失效、逐键中间态）三类。产出改造对象清单（含「冗余成因 = 输入侧逐键写 vs 订阅侧粒度」的二分结论），落本节。
- [x] Decision: 依据 inventory 选定削减机制组合并记录裁决（transition / useDeferredValue / 防抖窗口 / writeBatch 推广 / 订阅级联合并，择优组合）；含红线 3 子集判别方案（如何证明聚合后 re-render 集合 ⊆ 原集合）。备选与残余风险逐条记录。

Exit Criteria:

- [x] before 数字（min-of-3）与逐 commit inventory（file:line 归因）落 plan 正文，可独立复核。
- [x] 机制裁决含 rationale（含不选机制的落选理由），无 chat-only 决策。
- [x] No owner-doc update required（纯测量）；`docs/logs/` 记一条拆解结论（含「若冗余主因在子树 commit 本身而非可削减链」的诚实分支走向）。

## Phase 3 — 输入路径 commit 削减落地（先红后绿）

Targets: `apps/playground/src/pages/performance-table/runtime.tsx` / `schema.ts`（页面面）；`packages/flux-renderers-form/src/`（若 input-text onChange 通道需改造）；`packages/flux-core/src/utils/lifecycle/` 或 `packages/flux-runtime/src/runtime-factory.ts`（仅当 writeBatch 需向非 action 通道推广——Protected Area，本 plan 即 plan-first 证据）
Skill: none

- [x] Proof: 判别测试先行（红）——① commits/击键判别：合同口径复测脚本化（before ~4 > 2 即红）；② 行为守卫红转绿基：输入序列结束后 store 最终值 == 最后键入值（防抖/transition 不丢字）；③ 红线 3 判别：改造前后 re-render 组件集合对比 probe，after ⊆ before 断言（改造前该断言以「集合相等」形式先立绿基，改造后收紧）。（红证据：`pnpm --filter @nop-chaos/flux-renderers-form exec vitest run src/__tests__/input-commit-debounce.test.tsx` → 1 passed（无 knob 等集绿基）/ 3 failed——knob 未实现被 schema validator 拒绝 + 中间态未提交/子集断言失败；实现后 4/4 绿。①的 before 红 = Phase 2 min-of-3 4.05 > 2。）
- [x] Fix/Add: 按 Phase 2 裁决落地机制组合——filter 输入写入从逐键直写改为合批/transition 化通道；若 inventory 显示订阅侧冗余，做级联合并（聚合后 re-render 集合必须是原集合子集，红线 3；wildcard/broadAccess 回退不削弱，红线 4）；React 19 基线纪律（不加 compiler-hostile 模式、bail 台账零新增，红线 5）。（落地：`packages/flux-renderers-form/src/renderers/input-commit-debounce.ts`（新，opt-in trailing 防抖 hook：本地 draft + 尾沿提交，blur/clear/reset/unmount flush，外部写优先）+ `renderers/input.tsx`（slot `commitDebounceMs` + 提交通道接线，unset 路径零行为变化）+ 基准页 `schema.ts` filter input 设 120ms。未触及 flux-core/flux-runtime/wildcard 回退面（红线 4 不涉）；bail 台账检查零新增（`check:react-compiler-bail-ledger` clean, 5 registered sites）。）
- [x] Proof: after 复测——`m5-bench-batch.mjs --runs 3` 合同窗复跑，commits/击键 min-of-3 ≤2；同时诚实披露 p95 commit ms 与平均单 commit ms 的变化（若 commit 数达标但单 commit 时间上升抵消收益，按路线图 §递归循环规则如实修订目标并记录，不虚报）。（数字见下表。）

Exit Criteria:

- [x] commits/击键 min-of-3 ≤2（合同窗），三 run 数字落 Phase 3 正文；不达标时走诚实修订分支（目标修订 + 日志记录，不宣称达标）。
- [x] 行为守卫（最终值不丢、re-render 子集、既有 runtime/measurement 测试套件零回归）全绿。（`input-commit-debounce.test.tsx` 4/4；`packages/flux-renderers-form` 全套 138 files / 1165 passed + 1 skipped，零回归。）
- [x] `pnpm verify` exit=0（零新增红，`pnpm check` 对照既有 red list）。（全链 typecheck→build→lint→test→check 一次通过；中途修复：测试 fixture 类型、lint setState-in-effect/ref-write-during-render（hook 重构为 render-time 派生 retirement）、knip unused-export。）
- [x] owner doc 更新（若触及 renderer-runtime / flux-core 公共面）；`docs/logs/` 更新（含 after 数字与诚实性结论）。（`renderer-runtime.md` Form renderer dated-note；12-28 日志 FW-7 节。）

## Phase 4 — 收口：回归固化 + 诚实性裁决

Targets: `apps/playground/src/pages/performance-table/`（回归测试面），本文件 receipt 区
Skill: none

- [x] Proof: 固化回归——commit 数判别以可复跑形式固化（bench 工具链命令记录于 plan；若可入 `pnpm test` 的轻量断言面如「bracket commits/keystroke ≤2 单元级守卫」则入测试套件，不可入则裁决「bench 工具链命令 + 合同阈值」为回归形态并记录理由）。（裁决：回归形态 = bench 工具链命令 + 合同阈值，不入 `pnpm test`——页面 commit 数依赖真 Chrome + dev server + 合同负载窗，无法在单元套件内稳定复现；可复跑命令见下。单元级守卫入套件部分 = `input-commit-debounce.test.tsx` 的行为守卫 + 子集判别（已在 `pnpm test` 内常驻）。）
- [x] Decision: **诚实性终裁**——对照 Phase 2 inventory 与 after 复测：若剩余 commit 均为必要最终态渲染（瓶颈在子树 React commit 本身），如实记录「FW-7 在本页的剩余空间」并按路线图 §递归循环规则登记后继方向；不得为凑 ≤2 削减必要渲染（红线 3 反向约束）。
- [x] Add: roadmap 勾选由 coordinator 负责（本 plan 不写 roadmap receipt、不 git commit——执行纪律）。

Exit Criteria:

- [x] 回归形态固化且可复跑（命令/测试名落本节）。
- [x] 诚实性终裁落 plan 正文 + `docs/logs/`；`node tools/plan-status.mjs --check` clean。
- [x] Verification 区有 `pass verify <runId> exit=0 payload=<hash>` 行（由执行 session 追加）。

## Execution

- Executor: fw7-executor

## Phase 2 Inventory（2026-12-28，fw7-executor 实测）

测量面（`_tmp/fw7-inventory-probe.mjs` / `_tmp/fw7-write-trace.mjs`，只读复用 M5 bench 通道 + 页面 runtime 导出，未新增仓库插桩点）：

- **写通道**：每击键恰一次 store 写——`scope.update('perfState.filterText', v)`（`packages/flux-renderers-form/src/field-utils/field-handlers.tsx:248/261` setValue → `packages/flux-runtime/src/scope.ts:239` update → ownStore.setSnapshot），store = `page-root-validation`（`getLastChange` 读证：`paths:['perfState.filterText'], kind:'update', origin:'native-edit'`，每击键 revision +1）。无级联写（revision 单步仅 +1）。
- **kernel 扇出**（FW-13② `kernelFlushStats.recheckCalls` delta，经 Vite /@fs 同模块读取）：单击键 recheckCalls +121~+321（首键 +313、次键 +321、三键 +121，`_tmp/fw7-inventory-result.json`）；root store 每击键 wake 99（perStepWake median=99/max=99，196 registrations——M5 bench wake caliber）。
- **commit 分解**：4.05 commits/击键（81/20，12-27 复现）；MutationObserver 归因：每击键 DOM 变更簇 = `input-group-control` + `perf-filter-state-text` + `table-select-column` + `table-body`（行集随过滤变化）+ `pagination-content` / `table-pagination`——即**同一写入在同一 task 内级联出 ~4 次 React commit**（同步 flush 分批），受影响面 = 输入控件、插值文本、表格（必要，过滤投影）+ 分页/选择列（订阅粒度连带）。
- **三类判定**：必要 = 输入控件回显、`perf-filter-state-text` 插值、表格过滤投影（最终态渲染）；冗余 = 每击键中间态触发的同一批组件重复提交（pagination / selection-column 连带重渲）——**二分结论：冗余主因在输入侧逐键中间态写（每键一写 × 每写 4 commit 级联），订阅侧粒度是次因**（不动 kernel 订阅语义即可达成 ≤2，见机制裁决）。

**机制裁决：input-text 提交通道 trailing 防抖（`commitDebounceMs`，opt-in 可配置面，缺省 unset = 零行为变化）+ 基准页 filter 输入设 120ms（benchmark 参数，非 UX 裁决）。** rationale：

- transition / useDeferredValue：store 更新经 useSyncExternalStore 订阅通道，外部存储更新不被 transition 延迟（sync flush）；且 schema 编译消费面无 deferral 注入点，需新增框架公共面——落选。
- writeBatch 推广到输入通道：writeBatch 是 action 执行窗机制（`runtime-factory.ts:645` + `action-execution.ts:77,255`），向非 action 通道推广属 flux-runtime Protected 新公共面，且不消除「每写 4 commit」的级联（只合并写、不合并 React flush）——落选。
- kernel 订阅级联合并：FW-1 defer 裁决在案、plan Non-Goal 明确不动 state-kernel 订阅语义——落选（inventory 已证明非主因）。
- 防抖：直接削减「逐键写 × 级联 flush」的乘积；input 侧本地 draft 保持打字即时回显（DOM 值不回退），blur/clear/reset/unmount 立即 flush，外部写优先——行为守卫可单测钉住（最终值 == 最后键入值）。

**红线 3 子集判别方案**：单元级判别（`packages/flux-renderers-form/src/__tests__/input-commit-debounce.test.tsx`）——① 基线（无 knob）store 消费者每击键重渲（等集绿基，当前代码即绿）；② knob 后中间态消费者零重渲、settle 后恰一次（子集 + settle 相等断言，红→绿）。页面级 after bracket 以 commitsDelta/击键 + 现有 runtime/measurement 套件零回归佐证。

残余风险：① after 复测若 ≤2 不可达（每写 4 commit 级联仍在，剩 ~3 写/20 键 × 4 ≈ 0.6/键 预期达标），走诚实性分支（Phase 4 终裁）；② 防抖窗内崩溃/卸载丢 draft——unmount flush 已兜底；③ quiescence 检测需容忍 120ms 尾窗（bracket 收尾 waitForMetricQuiescence 轮询覆盖）。

## Before 数字（min-of-3，合同窗 load<40）

before 三合同窗 run（`_tmp/fw7-before-run{2,3}.json` + 改造前同代码路径 smoke `_tmp/fw7-before-smoke.json`；batch run1 load 40.43 超窗被守卫跳过，以同口径 smoke 补第三 run）：

| run             | load  | filter commits / 20 步 | commits/击键 | totalCommitMs | p95CommitMs |
| --------------- | ----- | ---------------------- | ------------ | ------------- | ----------- |
| smoke（改造前） | 18.64 | 81                     | 4.05         | 2308.7        | 121.7       |
| before run2     | 37.98 | 81                     | 4.05         | 2372.1        | 129.1       |
| before run3     | 38.68 | 81                     | 4.05         | 2385.6        | 130.6       |

**before min-of-3 = 4.05 commits/击键（红：>2）**。

## Phase 3 After 数字（min-of-3，合同窗 load<40）

after 合同窗 run（`_tmp/fw7-after-run{1,2,3}.json`；batch run3 load 44.35 超窗跳过，第三 run 以同口径单 probe 补齐）：

| run        | load  | filter commits / 20 步 | commits/击键 | totalCommitMs | p95CommitMs |
| ---------- | ----- | ---------------------- | ------------ | ------------- | ----------- |
| after run1 | 38.91 | 21                     | 1.05         | 8.6           | 0.5         |
| after run2 | 39.25 | 21                     | 1.05         | 9.0           | 0.6         |
| after run3 | 37.57 | 21                     | 1.05         | 9.9           | 0.6         |

**after min-of-3 = 1.05 commits/击键（≤2 达标）**。

诚实披露（commit 数与毫秒口径分列，P8）：filter bracket totalCommitMs 2372→8.6ms、p95 129→0.5ms——commit 数达标且单 commit 时间同向下降，无「数量达标但时间上升抵消收益」情形。剩余 21 commits ≈ 输入控件本地 draft 的每击键 re-render（必要）+ 3 次尾沿 flush 的最终态渲染（必要）；下游订阅面（表格/分页/选择列）在击键中间态已零重渲（wakeMedian 99→0），re-render 集合为原集合子集。

## Phase 4 诚实性终裁

对照 inventory：剩余 commit 全部为必要渲染——输入控件 draft 回显（击键即时反馈，不可削减，红线 3 反向约束成立）+ 尾沿 flush 的最终态渲染（过滤投影/插值文本，必要）。FW-7 在本页的剩余空间：若需进一步逼近 1.0，须削减 draft 状态自身 re-render（不可行——即时回显必要）或提高防抖窗（UX 裁决，plan Non-Goal）。**后继方向登记：无（≤2 已达标，无诚实性缺口）；FW-1（kernel 订阅 deps 索引）仍为 defer/rewrite 分歧待需求方，与本 plan 无耦合。**

回归复跑命令：`node scripts/bench/m5-bench-batch.mjs --out-prefix _tmp/fw7-verify --runs 3 --no-quiet-wait --label fw7-verify --port <dev-port> --force`（合同窗守卫内置；判别输出行 `[batch] FW-7 filter-input commits/keystroke: min-of-N = ... (threshold <=2: PASS|FAIL)`）。

## Draft Review Record

- dispatch review #review-2026-12-28-fw7-input-commit-reduction-plan-1-2cf73409 to fw7-reviewer
- 2026-12-28：iteration 1，共识 pass #review-2026-12-28-fw7-input-commit-reduction-plan-1-2cf73409
  独立 draft review（冷启动）：① 冷启动完备——baseline/Source/Targets/命令/口径自足，无 chat 可执行；② 红线 3 有可判别测试钉住（Phase 3 ③ re-render 集合子集 probe + before 等集绿基收紧）；③ 红线 1 合同为 Phase 1 且先红后绿；④ `verify: [verify]` 绑定真实根命令（package.json `verify` = typecheck&&build&&lint&&test&&check）；⑤ 锚点抽查全部真实（runtime-factory.ts:645 writeBatch、action-execution.ts:77,255、m5-bench.ts:112/398/47-63、schema.ts:187-199、runtime.tsx:397 perfState、kernel-diagnostics.ts:45 注释 + :242 kernelFlushStats、bench 脚本与 FW-6/FW-9 文件均在），4 phase 单一结果面；⑥ transition/useDeferredValue/防抖为运行时合批机制，不涉 compiler-hostile 模式，Phase 3 已显式钉红线 5，与 React Compiler 基线无冲突。无 blocking 问题，激活。

## Verification

- pass verify fw7-exec-20261228 exit=0 payload=1f31d8df150246b4df528e8838c5b0566479d0214d8bd7fd340fb2c5b72a2d10
- payload 1f31d8df150246b4df528e8838c5b0566479d0214d8bd7fd340fb2c5b72a2d10 base=c0a85cfa930e9ec269db876b8bc91527f27579bc paths=["apps/playground/src/pages/performance-table/m5-bench.ts","apps/playground/src/pages/performance-table/schema.ts","docs/architecture/performance-design-requirements.md","docs/architecture/renderer-runtime.md","docs/backlog/flux-runtime-performance-roadmap.md","docs/logs/2026/12-28.md","docs/plans/2026-12-28-fw7-input-commit-reduction-plan.md","packages/flux-renderers-form/src/__tests__/input-commit-debounce.test.tsx","packages/flux-renderers-form/src/renderers/input-commit-debounce.ts","packages/flux-renderers-form/src/renderers/input.tsx","scripts/__tests__/m5-bench-commits-per-keystroke.test.ts","scripts/bench/lib/m5-bench-commits-per-keystroke.mjs","scripts/bench/m5-bench-batch.mjs","scripts/bench/m5-bench-probe.mjs"]

## Closure

- dispatch audit #audit-2026-12-28-fw7-input-commit-reduction-plan-1-7064e34c to fw7-auditor
- accepted #audit-2026-12-28-fw7-input-commit-reduction-plan-1-7064e34c: FW-7 closure audit pass — 4 Phase checkboxes 抽验真实落地，discriminating tests 先红后绿独立复证（worktree 回退 input.tsx 至 HEAD 形态复现 1 passed/3 failed，红因即 schema validator unknown-property `commitDebounceMs`，与登记红证据一致；实现形态 4/4 绿、`m5-bench-commits-per-keystroke.test.ts` 6/6 绿），13 暂存文件全部为 FW-7 语义内 whole-file 交付（无 FW-10/roadmap 夹带、无 build 产物入 src、bail ledger 与 HEAD 逐字节一致零新增、contract 时间序 20:57 先于机制代码 21:42/22:19 满足红线 1，`plan-status --check` PASS），owner docs 与 12-28 日志 dated-note 与实现一致；after 1.05 ≤2 措辞限 filter-input 页面无越界宣称（红线 3 判别测试在位）。payload=1f31d8df150246b4df528e8838c5b0566479d0214d8bd7fd340fb2c5b72a2d10 ownership=whole-files。

审计证据注记（2026-12-28，fw7-auditor 冷启动，三件套 = plan + `git diff HEAD` 13 暂存文件 + 复跑输出）：

- 复跑：`pnpm --filter @nop-chaos/flux-renderers-form exec vitest run src/__tests__/input-commit-debounce.test.tsx` → 4 passed（含红线 3 子集判别用例：中间态零重渲 + settle 恰一次 + 等集绿基）；`pnpm exec vitest run scripts/__tests__/m5-bench-commits-per-keystroke.test.ts` → 6 passed；`node scripts/check-react-compiler-bail-ledger.mjs` → clean, 5 registered sites, ledger 文件 vs HEAD unchanged。
- 红线 5：`scripts/baselines/react-compiler-bail-ledger.json` 与 HEAD 逐字节一致（5 entries），零新增。
- 锚点抽查：`runtime-factory.ts:645` writeBatch 配置面、`action-execution.ts:77/255` begin/end、`kernel-diagnostics.ts:45` FW-7 注释在位；合同增补（performance-design-requirements.md §M5-prereq metric 4，mtime 20:57）先于机制代码（schema.ts 21:42 / input-commit-debounce.ts 22:19），文件级时间序证明红线 1。
- 执行纪律核对：本 audit 未触及 FW-10 plan 文件（untracked，保持原样）、未改 roadmap（无 docs/backlog 改动）；Verification 行 `pass verify fw7-exec-20261228 exit=0` 的 payload 哈希留待 coordinator snapshot 补（Phase 4 末项 checkbox 由执行/coordinator 收口，不构成本 audit 的 blocking finding）。

## Deferred But Adjudicated
