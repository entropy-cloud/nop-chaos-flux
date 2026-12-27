---
status: active
mission: flux-runtime-performance
work-item: FW-9
verify: [typecheck, lint, test, check]
---

# 2026-12-28-fw9-commit-profile-why-verdict-plan FW-9：debugger commit-profile 通道 + why-rendered verdict（第五类目 commit）

> Source: roadmap `docs/backlog/flux-runtime-performance-roadmap.md` FW-9（2026-12-27 增量修订）；12-27 playground A/B 结论「页面瓶颈 = React commit（filter 20 步 → 81 commits、~30ms/commit）」的直接诊断面——commit 数削减（FW-7）与行级 memo（FW-8）优化轮的取数与归因前置。
> Related: FW-13（已落地 `kernelPerf` 诊断面：`__kernelReadEdges__`/扇出统计/公式计数，`kernel-diagnostics.ts` + session-bridge `getKernelPerf?` 接线先例——本 plan 沿同管道扩 commit-profile）；`packages/nop-debugger/src/why-report.ts`（类目 `meta|props|notRendered|reaction|data`，:13）；`packages/nop-debugger/src/capture/cdp-channel.ts`（`CDP_FRAME_TAG='diag:cdp'` :40 通道先例）；`apps/playground/src/pages/performance-table/runtime.tsx:267`（`<Profiler id="performance-table-page" onRender>` 页内先例）；FW-7/FW-8（消费方，目标值仍待 Human Gate 1，本 plan 不绑达标宣称）。

## Current Baseline

- **commit 采样无通道**：`<Profiler onRender>` 样本目前只在 performance-table 页内自用（runtime.tsx:267 onProfilerCommit，`actualDuration` 未标 P8 口径）；nop-debugger 有 capture frames 通道先例（`diag:cdp`，capture frames 数组）但无 commit 类目。session events 流（types-events.ts:3-19 固定 kind union、body 为 summary/detail 字符串，store.ts addEvent 无结构化 payload）**不适合承载结构化 commit 样本**——本 plan 的样本通道走 capture-style 帧通道（`diag:commit`），不扩 session events kind union。
- **Profiler host 缺口**：React 树上无通用 `<Profiler>` 包装（唯一 onRender 在 playground 页内）——commit 样本源需要一个 **DEV 安装式 hook**（nop-debugger 暴露 install 面，宿主页 DEV 安装；先例：performance-table 的 `convergence-profile-install.ts` / `m5-bench-install.ts` 页级 DEV 安装模块），不强制所有宿主挂 Profiler。
- **kernel 写入时序面缺失**：`kernelFlushStats` 只有总量（kernel.ts:93 单例；FW-13 扇出统计为实例内聚旁路）；FW-13 扇出统计为按路径聚合，无**逐写时间线**（revision/paths/timestamp 环形缓冲）——commit 样本与 kernel 写入无法对齐。
- **why 无 commit 类目**：why-report 五类目（:13）回答「为什么渲染」，无「为什么这次 commit 这么贵/谁触发的」（lastChange.paths × FW-13 扇出命中/级联根的归因面）。
- **P8 时口径义务**：`<Profiler>` `actualDuration` 是 commit 渲染耗时，不是调度等待——所有输出字段必须带口径标注（roadmap 硬红线 2）。
- **Human Gate 3 到期注记**：FW-13 交付时人工视角验收留待 FW-9 合并执行（roadmap :78）——本 plan 交付后触发 FW-9+FW-13 合并人工验收登记（AI 只登记验收请求与程序化证据，人工执行不可代行）。

## Goals

- commit-profile 采集面：Profiler onRender 样本（含 P8 口径字段）经 capture-style 帧通道（tag `diag:commit`）入诊断帧集合（先例 `diag:cdp` capture frames）；kernel 侧逐写时间线环形缓冲诊断导出（FW-13 `__kernelReadEdges__` 同风格）。
- 对齐视图：面板/诊断包 commit 时间线 ↔ kernel 写入时序按 revision/时间戳对齐（谁写→引发哪些 commit、各 commit 耗时）。
- why 第五类目 `commit`：对「本次 commit」提问给出归因（lastChange.paths × 扇出命中数 × 级联根判定），verdict 结构沿用 why-report parts 合同。
- 全部只读/旁路诊断面；FW-9+FW-13 合并人工验收请求登记（Gate 3）。

## Non-Goals

- FW-7（commit 数削减实现）与 FW-8（行级 memo）——本 plan 只交付其归因取数面；不绑 ≤2 commits/击键宣称（Human Gate 1 未签核）。
- kernel 写语义变更（时间线为旁路环形缓冲，不改 flush/通知集合——红线 3 同 FW-13 自查纪律）。
- why 既有五类目语义改动（只新增第六类目 commit，`category` union 扩展为加法）。
- React Profiler 生产开销（采样面 DEV 门控，对齐 FW-13 门纪律；生产 DCE）。
- performance-table 页内既有 Profiler 逻辑重构（只复用/搬运采样方式到通用诊断面）。

## Test Strategy

- Tier: **Must automate**——commit 样本事件合同、kernel 时间线环形缓冲、对齐函数、why commit 类目 verdict 全部先红后绿单测 + 双侧契约测试（沿 FW-13 管道模式）。

## Task Route

- Type: `implementation-only change`（诊断面增量；触及 flux-runtime + nop-debugger，Protected Area plan-first 证据链即本 plan）
- Owner Docs: `docs/architecture/flux-runtime-module-boundaries.md`（kernel 时间线诊断面注记，沿 FW-13 先例）
- Skill Selection Basis: Skill: none

## Infrastructure And Config Prereqs

- 活体验收：playground DEV + `__FLUX_DEVTOOLS__` 注入（runner 自动注入先例）；证据落 `_tmp/fw9-acceptance/`（不入库）。
- 无外部服务依赖；采样面按 kernel/组件树实例内聚（沿 FW-13 多实例纪律）。

## Phase 1 — kernel 写入时间线 + commit 样本通道（flux-runtime + nop-debugger 采集面）

Targets: `packages/flux-runtime/src/state-kernel/kernel-diagnostics.ts`（recordFlush 旁路点扩展时间线环）, `packages/nop-debugger/src/capture/cdp-channel.ts` 或其 frames 集合文件（`diag:commit` 帧通道）, `packages/nop-debugger/src/session-bridge.ts`（commit 样本 provider，沿 `getKernelPerf?` 形状）, `packages/nop-debugger/src/kernel-perf-source.ts`（如扩取数）, `apps/playground/src/pages/performance-table/`（DEV 安装模块：Profiler onRender → install 桥，沿 convergence-profile-install.ts 页级 DEV 安装先例）, `packages/flux-runtime/src/state-kernel/__tests__/fw9-diagnostics.test.ts`, `packages/nop-debugger/src/fw9-commit-profile-contract.test.ts`
Skill: none

- [x] Add: kernel **逐写时间线**——`__kernelWriteTimeline__` 非枚举诊断导出（`__kernelReadEdges__` 先例，实例闭包内聚）：环形缓冲（容量常量，executor 按 flush 频率定 128/256 并落字理由）记录每次 flush `{revision, paths, notifiedCount, timestamp}`；**在 FW-13 已有 `recordFlush` 旁路点扩展**（同一插桩点追加环推送，不设第二个插桩）；纯旁路，不改集合（红线 3 自查）；满容量覆盖最旧。
- [x] Add: **commit 样本采集通道（capture-style 帧通道，非 session events）**——nop-debugger 暴露 `installCommitSampleBridge(onSample)` 安装面 + frames 集合新增 tag `diag:commit`（`diag:cdp` capture frames 先例同管道）；宿主页 DEV 安装：playground performance-table 新增页级 DEV 安装模块（沿 `convergence-profile-install.ts`/`m5-bench-install.ts` 先例），把 `<Profiler onRender>`（runtime.tsx:267 既有挂点）样本转发进桥——不强制通用宿主挂 Profiler。样本字段 `{commitId, actualDurationMs, phase, ...}` **逐字段带 P8 口径标注**（actualDuration=commit 渲染耗时非调度等待）。会话内闭环：session-bridge 增 `getCommitSamples?()` provider（沿 `getKernelPerf?` 形状）供 bundle/对齐消费。
- [x] Proof: 先红后绿——kernel 侧：时间线在构造写序列下逐写记录精确（revision/paths/notifiedCount）、环形覆盖语义、旁路零集合影响（既有 kernel 全套绿）；nop-debugger 侧：`diag:commit` 事件合同（缺字段/错口径标注 → 契约失败）。
- [x] Proof: `pnpm --filter @nop-chaos/flux-runtime test` 全绿（语义零回归）；nop-debugger 契约测试绿。

Exit Criteria:

- [x] 时间线与样本通道均为只读诊断面 + 先红后绿测试；stage-A 降级诚实（无 signal 图轨/统计面时明确标记，不虚报——沿 FW-13 纪律）。
- [x] owner doc：`docs/architecture/flux-runtime-module-boundaries.md` 时间线面注记一行（沿 FW-13 先例格式）。

## Phase 2 — 对齐视图 + why `commit` 类目 + 活体验收

Targets: `packages/nop-debugger/src/why-report.ts`, `packages/nop-debugger/src/why-bridge.ts`, `packages/nop-debugger/src/diagnostic-bundle.ts`, `packages/nop-debugger/src/kernel-perf-source.ts`（如扩取数）, `packages/nop-debugger/src/session-bridge.ts`（如扩 provider）, 契约测试文件追加
Skill: none

- [x] Add: **对齐函数**（纯逻辑，可单测）——commit 样本 × kernel 时间线按 revision/时序对齐：输出每 commit 的触发写（paths）+ 该写的扇出命中（FW-13 统计）+ 级联根判定（同 revision 多 commit → 级联；单 commit → 直写）；对齐不上的样本标 `unattributed`（诚实降级，不猜测归因）。
- [x] Add: **why `commit` 类目**——`category` union 加法扩展 `'commit'`：deps 提供 commit 样本 + kernel 时间线 + 扇出统计时，对「为什么渲染/本次 commit 归因」给出 verdict（`lastChange.paths × 命中数/级联根`）；deps 缺失时类目缺席（不降级伪造）。
- [x] Add: **诊断包 `commitProfile` section**——commit 时间线 × kernel 写对齐结果入 bundle（gate 关 → 显式 disabled 标记，沿 FW-13 形状）。
- [x] Proof: 先红后绿——对齐函数纯逻辑单测（直写/级联/unattributed 三分支）、why commit 类目契约（deps 齐备出 verdict、缺失类目缺席）、bundle section 形状。
- [x] Proof: **活体验收**（程序化断言）：playground DEV + `__FLUX_DEVTOOLS__`，flux-basic 与 performance-table 双页（FW-13 两页先例）：`diag:commit` 事件流有真样本、bundle `commitProfile` 对齐结果可读、why `commit` 类目对指定 cid 给出 verdict；证据 `_tmp/fw9-acceptance/`。不可行则诚实留待并说明（不伪造）。
- [x] Decision: record-note 评估（结论落 closure log）。（结论：无 record-note 必要——本次交付全部为只读/旁路诊断面与加法类目扩展，无未决问题遗留，closure log 由 coordinator 登记）

Exit Criteria:

- [x] 对齐视图 + why commit 类目 + bundle section 全落位，契约/单测全绿。
- [x] 活体验收完成或诚实登记未完成原因。
- [x] **FW-9+FW-13 合并人工验收请求登记**（docs/logs：请需求方以 React DevTools Profiler + debugger 面板并读做一次人工视角验收——Human Gate 3；AI 不代行）。

## Phase 3 — 全量门禁与收口

Targets: `docs/logs/2026/12-28.md`（或实际收口日 log）
Skill: none

- [x] Proof: 全量门禁 `pnpm typecheck` / `pnpm lint` / `pnpm test` / `pnpm check` exit 0 零新增红（oversized 700 门警戒：kernel.ts/controller.ts 699 行贴门——新代码一律入新模块，不回填两文件；若仍触门按拆分处理）。基线漂移按 dated-note 契约登记。
- [x] coordinator 义务注记：roadmap tick + Human Gate 1/2/3 状态汇总提示（FW-7/8 目标值签核、FW-1/FW-2 裁决签核、FW-9+FW-13 人工验收）。

Exit Criteria:

- [x] 门禁全绿零新增红。
- [x] `docs/logs/` 收口条目 + Gate 3 人工验收请求登记。
- [x] roadmap FW-9 tick 由 coordinator 在 acceptance 后执行。

## Execution

- Executor: fw9-exec

## Draft Review Record

- dispatch review #review-fw9-20261228-1-a81f3d27 to fw9-review
- 2026-12-28：iteration 1，共识 needs-revision #review-fw9-20261228-1-a81f3d27
  - 阻塞：样本通道误指 session events（实际机制为 capture frames，`diag:cdp` 先例）且 Targets 缺样本源侧（Profiler host 缺口）——已改 capture-style 帧通道 + 补 Targets（frames 通道/session-bridge provider/playground 页级 DEV 安装模块）；非阻塞行号修正与 recordFlush 单插桩点复用注记已落字。
- dispatch review #review-fw9-20261228-2-b4e60c85 to fw9-review
- 2026-12-28：iteration 2，共识 needs-revision #review-fw9-20261228-2-b4e60c85
  - 残留两条一行修订：Goals 仍残留「入 session events」措辞、why-report 行号 :14→:13——已修。
- dispatch review #review-fw9-20261228-3-c7d3a9e4 to fw9-review
- 2026-12-28：iteration 3，共识 pass #review-fw9-20261228-3-c7d3a9e4
  - 逐项核验：帧通道与 diag:cdp 真实机制吻合、Targets 双侧齐备（安装先例 live 核实）、recordFlush 单插桩点扩展（kernel.ts:288/:330 字段齐备）、P8 口径义务、Gate 3 处理、oversized-700 警戒、红绿档位充分，无剩余阻塞与事实漂移。

## Verification

- payload 8811444aa349034b225ed139db3de75b398651c8f4e0584601be6364888117bb base=80415baffcb66cb8d9736c3be95b966aa4ecc4de paths=["apps/playground/src/app.test.tsx","apps/playground/src/pages/performance-table-page.tsx","apps/playground/src/pages/performance-table/fw9-commit-profile-install.ts","apps/playground/src/pages/performance-table/runtime.tsx","docs/architecture/flux-runtime-module-boundaries.md","docs/backlog/flux-runtime-performance-roadmap.md","docs/logs/2026/12-28.md","docs/plans/2026-12-28-fw9-commit-profile-why-verdict-plan.md","packages/flux-runtime/src/state-kernel/__tests__/fw9-diagnostics.test.ts","packages/flux-runtime/src/state-kernel/kernel-diagnostics.ts","packages/nop-debugger/src/capture/commit-sample-channel.ts","packages/nop-debugger/src/commit-profile.ts","packages/nop-debugger/src/fw9-commit-profile-contract.test.ts","packages/nop-debugger/src/diagnostic-bundle.ts","packages/nop-debugger/src/index.tsx","packages/nop-debugger/src/kernel-perf-source.ts","packages/nop-debugger/src/session-bridge.ts","packages/nop-debugger/src/types-diagnostics.ts","packages/nop-debugger/src/why-bridge.ts","packages/nop-debugger/src/why-report.ts"]
- pass typecheck fw9-20261228-coord exit=0 payload=8811444aa349034b225ed139db3de75b398651c8f4e0584601be6364888117bb
- pass lint fw9-20261228-coord exit=0 payload=8811444aa349034b225ed139db3de75b398651c8f4e0584601be6364888117bb
- pass test fw9-20261228-coord exit=0 payload=8811444aa349034b225ed139db3de75b398651c8f4e0584601be6364888117bb
- pass check fw9-20261228-coord exit=0 payload=8811444aa349034b225ed139db3de75b398651c8f4e0584601be6364888117bb
- coordinator 复跑口径：typecheck/lint/test/check 全 exit 0 零新增红；payload docs/logs/2026/12-28.md 为本 roadmap 同日已验收条目序列（FW-12/FW-13/重锚研究/FW-9 收口），非外来源。

## Closure

- dispatch audit #audit-fw9-20261228-1-f0a2b6d8 to fw9-audit
- accepted #audit-fw9-20261228-1-f0a2b6d8 closure audit pass——七轴全对照 live tree 亲验：时间线在 FW-13 recordFlush 同一插桩点（kernel.ts 零 diff、仍 699 行）、环 256 dropped/degraded 诚实溢出、红线 3 测试钉住；`diag:commit` 帧通道 + 合同拒收 + P8 口径逐样本标注；types-events 零 diff（session events kind union 未动）；对齐三分支诚实、why `'commit'` 加法扩展缺 deps 类目缺席、bundle disabled 标记；scope = 恰好 payload 20 文件；活体证据 verdict=OK（3 真样本口径 commit-render-time、级联归因 179/62/30ms、why commit verdict 在位、basic 页诚实 disabled）。审计员独立复跑 flux-runtime 1833 / nop-debugger 432 全绿。非阻塞注记：roadmap FW-9 行原文「入 session events」措辞残留（done 行 ✅ 注记已正确描述帧通道）。record-note 无 bug note/无 lesson 同意；payload=8811444aa349034b225ed139db3de75b398651c8f4e0584601be6364888117bb ownership=whole-files

## Deferred But Adjudicated
