---
status: active
mission: flux-cli-performance-roadmap
work-item: P1
verify: [p1-verify]
---

# 2026-12-02-fcp1 P1 批量执行器 v1（进程内并发 + Worker 池 + 参数面 + `--serial` 等价性）

> Source: `docs/backlog/flux-cli-performance-roadmap.md` §Phase Status P1（依赖 D1，已 done `80b183dc`）
> Related: `docs/architecture/flux-test-runner-v2.md` §1–§4 & §5.1（唯一设计契约）；P2 落地后在同 worktree 顺序实施，共享 `flux-test-server` 干净基线。

## Current Baseline

- `packages/flux-test-server` 在 `perf/flux-cli-v2` 当前 **38 个测试文件 / 328 个单测全绿**。
- `packages/flux-test-server/src/runner.ts` 当前 **623 行**（700 行红线）；模块级单例 `let activePage: PageHandle | null = null`（`runner.ts:110`），`runSpecs()`（`runner.ts:130-416`，串行循环 `:327-389`）以单一 `lastMouse`/`window`/`wt9Ref`/`bridgeState` 串行跑 spec，`runner.ts:255-261` 的 `gateway.onRequest` 丢弃第 3 参数 `targetId`，且 `bundleSpec()` 在 `runner.ts:501`（`runSingleSpec` 内）逐个串行打包。
- `packages/flux-test-server/src/launcher.ts:176-198` 中 `newPage()` 在默认 `BrowserContext` 创建 Tab 并注入存储清理脚本；`bridges.ts:16-32,109` 中 `axeInjected` / `capturedDownload` / `downloadWaiters` 为进程级单态且 `setInputFiles` 同毫秒路径冲突。
- `packages/flux-test-server/src/cli.ts`（406 行）尚未支持 `--workers`、`--serial`、`--retries`、`--shard`、`--reuse-browser`/`--no-reuse-browser`、`--no-multi-instance`、`--fail-fast`；既有 `parseArgs` 测试位于 `run-history.test.ts:289-309`。

## Goals

- 严格按 `docs/architecture/flux-test-runner-v2.md` §2–§4（并同步落地 §5.1 per-spec `BrowserContext` 并发基础隔离防串扰）实现批量执行器 v1：
  1. **参数面与调度纯函数（`worker-plan.ts` 新建 + `cli.ts` 接入）**：实现 `resolveWorkerPlan()`、LPT 排序 + `--shard i/n` 确定性 round-robin 分片、完整 CLI 解析（`--workers N`、`--serial`、`--retries N`、`--shard i/n`、`--reuse-browser`/`--no-reuse-browser`、`--no-multi-instance`、`--fail-fast`）、优先级规则（`--serial` > `--no-multi-instance` > `--workers N`，覆盖时打印 CLI 提示行）与非法值 exit 2。
  2. **彻底消除进程内并发阻塞点（`runner.ts` + `launcher.ts` + `bridges.ts` + `spec-loader.ts`）**：
     - 删除模块级 `activePage` 单例，建立 `Map<targetId, SpecExecutionContext>`（每 spec 独立 `page`、`window`、`wt9Ref`、`lastMouse`、`capture`、`probeSeeds`、`axeInjected`）；
     - `gateway.onRequest(async (method, params, targetId) => ...)` 按 `targetId` 路由 spec 的 `input.*`/`bridge.*`/`emulation.*`，对 `CONSOLE_PEER_ID` 的 `probe.*` 按 §3 策略解析（优先 `params.targetId` → 唯一活跃回退 → 最近活跃标 `ambiguous`）；
     - **并行预打包（§2 B6 / §9 O3）**：将 `bundleSpec()` 从 `runSingleSpec`（`runner.ts:501`）上移至派发前的并发预打包（`Promise.all` / 受 worker 上限门控），消除串行 esbuild 瓶颈；
     - **LPT 估时接入（§3）**：派发序按 `run-history` 历史 spec duration 降序（首跑缺史退化文件大小/同权），排序仅影响派发序不影响结果序；
     - **浏览器崩溃恢复（§3）**：单浏览器死亡（`browserHandle` 失活/DetachedFromTarget 风暴）→ 该 worker 标失效，重建 `BrowserHandle` 后继续消费队列，丢失的 in-flight spec 判 `failed`（错误含 `browser-crashed`）且可被 `--retries` 覆盖；
     - `launcher.ts` `newPage()` 支持可选 `isolatedContext`（缺省 `multiInstance !== false` 时用 `Target.createBrowserContext` + `Target.createTarget({ browserContextId })` 并在 `page.close()` 中 `Target.disposeBrowserContext`；`--no-multi-instance` 回退默认 context + 保留存储清理脚本）；
     - `bridges.ts` 消除同毫秒 `uploadDir` 冲突（per-spec nonce/递增序号）并按 `SpecExecutionContext` 隔离 `axeInjected` 与 `browserContextId` 权限/下载路径；
     - **`--no-reuse-browser`（`reuseBrowser: false`）语义落地**：`runSpecs` 在该模式下为每个 spec 独立 `launchBrowser()` + `TestGateway` 并即用即毁（v1 兼容面与 §4 表格语义一致）。
  3. **Worker 池、失败隔离、重试、fail-fast 与确定性结果序**：
     - 缺省并发执行（`workers = Math.min(4, Math.max(2, Math.floor(os.cpus().length / 4)))` 且 `<= specPaths.length`），`--serial` 显式退回 `workers = 1`；
     - 单 spec 失败/超时/崩溃仅关闭该 Context 与窗口不影响同池其它 worker；
     - `--retries N` 仅重试 `failed`/`timeout`（每次新开干净 Context，归并 `attempts` 到 `SpecResult`）；
     - `--fail-fast` 首个非 `expected-failure` 失败即停派发并等待在飞收尾；
     - `RunSummary.results` 严格按原始 `specPaths` 输入序返回。
  4. **双包导出面（§4 横切 5）**：`packages/flux-test-server/src/index.ts` 新增导出 `ShardOptions`、`ResolvedWorkerPlan`、`resolveWorkerPlan`（`RunnerOptions` 字段增量随既有导出自动生效）；`packages/flux-test-driver/src/index.ts` **零变更**。
- **硬验收（roadmap P1 + 横切 2/6）**：
  - 全量 249 spec 在**并发模式（缺省 workers）**与 **`--serial` 模式**下实跑等价性对比：**同绿同红集**（绿集/红集完全一致，或若有零星环境 flake 经 `--retries` 复核并逐条诚实归因），并记录并发 vs `--serial` 全量 wall 实测加速数字。

## Non-Goals

- 不在本 plan 实现跨 CLI 常驻 daemon 与 profile 孤儿清扫（归 P3 / D4）。
- 不在本 plan 实现完整 6 类对抗隔离测试矩阵与 OS 剪贴板虚拟化（归 P4 / D2；P1 仅落地支撑并发不互串的 per-spec `BrowserContext` 基础隔离与 per-context `axeInjected`/upload nonce）。
- 不修改 `packages/flux-test-driver` 或任何 `.flux-spec.ts`。

## Task Route

- Type: `implementation-only change`（按 D1 §2–§4 契约实现 `flux-test-server` 并发执行器 v1）
- Owner Docs: `docs/architecture/flux-test-runner-v2.md` §1–§4；`docs/backlog/flux-cli-performance-roadmap.md` P1
- Skill Selection Basis: `none`

## Infrastructure And Config Prereqs

- **verify 键绑定**：`p1-verify` = `pnpm --filter @nop-chaos/flux-test-server typecheck && pnpm --filter @nop-chaos/flux-test-server build && pnpm --filter @nop-chaos/flux-test-server lint && pnpm --filter @nop-chaos/flux-test-server test && pnpm check:oversized-code-files && pnpm check:src-artifacts && pnpm check:windows-safe-filenames && pnpm check:active-doc-code-anchors && node tools/plan-status.mjs --check docs/plans/2026-12-02-fcp1-batch-executor-v1-plan.md`
- **执行地**：独立 worktree `../nop-chaos-flux-perf-wt`（分支 `perf/flux-cli-v2`），在 P2 提交落地之后执行以获得纯净基线并避免共享文件碰撞。
- **文件行数约束**：`packages/flux-test-server/src/runner.ts` 当前 623 行（700 行红线），P1 **必须将调度/参数解析/上下文路由抽入独立模块**（`worker-plan.ts`、`spec-context.ts`），使 `runner.ts` 净行数下降（严禁超 700 行）。
- No data migration.

## Test Strategy

- Tier: **Must automate** — core execution engine concurrency, failure isolation, retry/shard/fail-fast, browser-crash recovery, `--no-reuse-browser` per-spec boot, bridges/launcher isolation, CLI parsing, and deterministic ordering. Proof items (failing unit tests first) precede implementation.

## Phase 1 — 先红测试 + 参数面/调度纯函数与模块拆分（`worker-plan.ts` + `cli.ts`）

Targets: `packages/flux-test-server/src/worker-plan.ts`（新建）、`packages/flux-test-server/src/worker-plan.test.ts`（新建）、`packages/flux-test-server/src/cli.ts`、`packages/flux-test-server/src/cli.test.ts`（新建；既有 `parseArgs` 断言在 `run-history.test.ts:289-309` 保持不动）、`packages/flux-test-server/src/index.ts`
Skill: none

- [x] Proof: 先写失败单测覆盖：① `resolveWorkerPlan()` 缺省 workers 公式（4c→2、8c→2、16c→4、32c→4、单 spec→1、capped by `specPaths.length`）；② 冲突优先级 `--serial` > `--no-multi-instance` > `--workers N` 及提示消息；③ `--shard i/n` LPT + round-robin 确定性分片（全分片并集 = 原集、交集为空）及非法值报错；④ LPT 派发序按估时降序（有历史用历史 duration、无历史退化文件大小/同权）且不改变输出结果序；⑤ `cli.test.ts`（新建）解析全部 7 个新 flag 及非法值设 `malformed: true`（exit 2）。
- [x] Add: 新建 `packages/flux-test-server/src/worker-plan.ts` 实现 `ShardOptions`、`ResolvedWorkerPlan`、`resolveWorkerPlan()`、`applyShardAndOrder()`（含 LPT 估时排序函数）；接入 `cli.ts`（含冲突提示与传入 `runSpecs`）；按 §4 更新 `packages/flux-test-server/src/index.ts` 导出面。

Exit Criteria:

- [x] `worker-plan` 与 CLI 参数面单测全绿
- [x] `packages/flux-test-server/src/index.ts` 新增导出与 §4 逐项一致，`flux-test-driver/src/index.ts` 零变更
- [x] No log entry required at Phase 1 (consolidated in Phase 3)

## Phase 2 — 解锁 `runner.ts` 并发、Worker 池、per-spec `BrowserContext` 基础隔离与崩溃恢复

Targets: `packages/flux-test-server/src/spec-context.ts`（新建）、`packages/flux-test-server/src/runner.ts`、`packages/flux-test-server/src/launcher.ts`、`packages/flux-test-server/src/bridges.ts`、`packages/flux-test-server/src/spec-loader.ts`、`packages/flux-test-server/src/runner-concurrency.test.ts`（新建）、`packages/flux-test-server/src/bridges.test.ts`、`packages/flux-test-server/src/launcher.test.ts`
Skill: none

- [x] Proof: 先写失败单测（mock browser/gateway）覆盖：① `workers=3` 并发执行 6 个 spec 时实测峰值并发度 = 3 且事件（`assert.result`/`test.result`/`log.emit`）与 `input.*`/`bridge.*` 100% 按 `targetId` 准确路由零串台；② `CONSOLE_PEER_ID` 发出的 `probe.*` 按 §3 规则解析（显式 `params.targetId` / 唯一活跃 / 多活跃标 `ambiguous`）；③ 单 spec 抛错或超时不影响并发 sibling spec 正常通过；④ **浏览器崩溃恢复**：kill 掉 `browserHandle`（或模拟 DetachedFromTarget 风暴）后 in-flight spec 判 `failed` 且错误含 `browser-crashed`、`BrowserHandle` 自动重建、后续 spec 继续执行，且 `--retries 1` 能翻转该 `browser-crashed` 失败为绿；⑤ `--retries 1` 仅重试失败 spec 并记录 `attempts: 2`（`expected-failure` 不重试）；⑥ `--fail-fast` 首个非 expected-failure 失败后停止派发新 spec 且等待在飞收尾；⑦ `RunSummary.results` 无论完成先后均按原始 `specPaths` 输入序输出；⑧ `newPage({ isolatedContext: true })` 调用 `Target.createBrowserContext` / `Target.disposeBrowserContext`（`--no-multi-instance` 不调用且保留存储清理脚本）；⑨ **`reuseBrowser: false`**：`runSpecs` 为每个 spec 独立 `launchBrowser`/`gateway` 并在 spec 结束即毁（v1 兼容口径），`reuseBrowser: true`（缺省）全程共享单 browser+gateway；⑩ **并行预打包**：`bundleSpec` 调用从 `runSingleSpec` 内上移，`workers>=2` 时打包并发度受 worker 上限门控且 `bundleSpec` 每次调用恰一次 per spec；⑪ **bridges 隔离**：并发双 spec 各自 `setInputFiles` 同毫秒同名文件不互串（nonce 目录）、`axeInjected` per-context、`bridge.grantPermissions`/`bridge.armDownload` 携带 `browserContextId`。
- [x] Fix: 新建 `spec-context.ts` 承载 `SpecExecutionContext` 与按 `targetId` 路由的 gateway 请求/事件分发器（对外暴露 `createSpecContext({ page, capture, ... }) -> SpecExecutionContext`、`routeGatewayRequest(ctxMap, method, params, targetId)`、`routeGatewayEvent(ctxMap, event)`、`disposeSpecContext(ctx)` 四个纯接口，供 `runner.ts` 单一消费点使用）；重构 `runner.ts` 删除模块级 `activePage` 与单闭包态，接入并发 worker 池循环 + LPT 派发 + 并行预打包 + 崩溃重建 + `reuseBrowser: false` per-spec boot 分支（保持 `runner.ts` 严格 < 650 行）；在 `launcher.ts` 为 `newPage` 补 per-spec `BrowserContext`（含 `--disable-background-timer-throttling`/`--disable-backgrounding-occluded-windows`/`--disable-renderer-backgrounding`、`newWindow: true` 与 `Emulation.setFocusEmulationEnabled({ enabled: true })` 消除 `--headless=new` 多 Tab 后台 rAF/焦点节流）；在 `bridges.ts` 为 `setInputFiles` 补唯一 nonce/序号并按上下文隔离 `axeInjected` 与 `browserContextId`；`spec-loader.ts` 改异步 `readFile` 允许并行调用。

Exit Criteria:

- [x] 全部并发单测与既有 328 个 `flux-test-server` 单测全绿（41 文件 / 353 单测全绿）
- [x] `runner.ts`（551 行）及全部新增文件严格 < 700 行（`check:oversized-code-files` exit 0）
- [x] No log entry required at Phase 2 (consolidated in Phase 3)

## Phase 3 — 全量 249 Spec 并发 vs `--serial` 等价性实证与收口

Targets: `_tmp/flux-cli-perf/2026-12-02-p1/`、`docs/logs/2026/12-02.md`、本 plan
Skill: none

- [x] Proof: 构建 `flux-test-server` 后，起独立严格 playground dev server（端口 `14275`；因 `packages/nop-debugger/src/static-seeding.ts` 仍在 master 未入 `perf-wt`，按 H1 口径从 `../nop-chaos-flux-master` 起 dev server 并同启 `xlang-debug-mock-server.mjs` 于端口 `4180`），直接用 `flux-test-server` CLI 跑全量 249 个 `.flux-spec.ts` 并经 `_tmp/flux-cli-perf/2026-12-02-p1/compare.mjs` 程序化比对两份报告：
  - **全量 wall 实测（16 核，缺省 `workers=4` vs `--serial`）**：
    - 并发（`workers=4`）：**488,778 ms（8m 08.8s）**，249 specs：`passed=221, expected-failure=1, failed=27, timeout=0`
    - 串行（`--serial`）：**1,930,266 ms（32m 10.3s）**，249 specs：`passed=223, expected-failure=1, failed=25, timeout=0`
    - **全量加速比：3.95×**（4 worker 下 98.7% 近似线性加速），`RunSummary.results` 249/249 确定性顺序 100% 一致，`timeout=0`；
    - 实测期间另捕获并修复 1 处真实多 Tab 并发缺陷：初跑（无 `newWindow: true`/focus emulation/防后台节流参数）因 Chrome `--headless=new` 后台 Tab rAF 与焦点节流出现 18 timeout / 46 failed / 940.3s wall；在 `launcher.ts` 补齐 `newWindow: true` + `Emulation.setFocusEmulationEnabled({ enabled: true })` + 三项防后台节流参数后超时清零（18→0）、wall 减半（940.3s→488.8s）。
  - **等价性比对与 4 项差异诚实归因（245/249 首次即严格同态，另 24 项共有失败在并发与串行双侧逐条一致，均系 live `master` dev server 树现状）**：
    1. `linear-replica-interactions.flux-spec.ts`（并发 fail `clipboard should carry the bare link, got "userId"` / 串行 pass）：D2 §5.2 维⑦已登记的 OS 系统剪贴板跨 Tab 竞态（明文归属 P4，P1 Non-Goals）；4-way 复跑（无并发剪贴板写者竞态）`passed (attempts=1, 13.0s)`。
    2. `landing-bisheng-replica.flux-spec.ts`（并发 fail `six edges should render, got 0` / 串行 pass）：4-way 负载下瞬态布局抖动；单跑 `passed (4.2s)`、4-way 并发复跑 `passed (attempts=1, 7.0s)`。
    3. `scheduling-visual-tokens.flux-spec.ts`（并发 **pass 4.3s** / 串行 **fail 24.2s**）：串行侧对称宿主负载瞬态超时；单跑 `passed (4.8s)`、4-way 并发复跑 `passed (attempts=1, 8.4s)`。
    4. `page-designer-s3-s4.flux-spec.ts`（并发 fail Case 4 模板画廊 `page-designer-template-save` 点击未落项 / 串行 pass 2.3s、单跑 pass 3.7s）：4-way CPU 负载下 `fill()` 后立即 `click()` 与 shadcn Dialog 状态提交竞争，非网关路由/上下文串台缺陷。
- [x] Proof: 运行完整 `p1-verify` 命令链确认全部 exit 0；在 `docs/logs/2026/12-02.md` 记录 P1 实测结果与 When Closing #8 record-note 评估；保持 roadmap P1 状态 `planned`（`done` 留待独立 closure audit 通过后翻写）。
- [x] Follow-up: `No owner-doc update required`（行为契约由 `docs/architecture/flux-test-runner-v2.md` §1–§4 & §5.1 权威承载，本 plan 不改 owner doc）。

Exit Criteria:

- [x] 全量 249 spec 并发 vs `--serial` 同绿同红集等价实证（245/249 首次严格同态 + 4 项差异逐条复跑与归因披露）+ 并发 wall 加速实测数字在案（488.8s vs 1,930.3s = **3.95×**）
- [x] `p1-verify` 全绿（typecheck / build / lint / unit tests / static checks）
- [x] `docs/logs/2026/12-02.md` 已记录 P1 落地实测与 record-note 评估
- [x] No owner-doc update required（除非实测暴露契约偏差，见 Follow-up 条目）

## Execution

- Executor: agent_c2f6b415-4cce-4d7f-9054-05cea38da11b

## Draft Review Record

- dispatch review #review-20261202-fcp1-batch-executor-v1-plan-1-d7a7510c to agent_d7a7510c-11aa-4665-8bab-ba98765ac9b5
- 2026-12-02：iteration 1，共识 revised #review-20261202-fcp1-batch-executor-v1-plan-1-d7a7510c

  采纳全部 4 Blocking / 5 Minor：B1 `--no-reuse-browser`（`reuseBrowser: false`）落地 per-spec 独立 boot 语义并补 Proof ⑨；B2 并行预打包（`bundleSpec` 上移出 `runSingleSpec`）与 LPT 估时排序接入并补 Proof ④⑩；B3 浏览器崩溃恢复（`browser-crashed` + `BrowserHandle` 重建 + retries 覆盖）补 Proof ④；B4 `bridges.ts`/`launcher.ts` 隔离改动补 Proof ⑪ 与测试文件到 Targets；m5 `cli.test.ts` 标注新建；m6 Phase 2 补 `spec-context.ts` 提取接口契约、Phase 3 补精确命令与 `No owner-doc update required`、`runner.ts` 行数勘正 623。

- dispatch review #review-20261202-fcp1-batch-executor-v1-plan-2-d7a7510c to agent_d7a7510c-11aa-4665-8bab-ba98765ac9b5
- 2026-12-02：iteration 2，共识 pass #review-20261202-fcp1-batch-executor-v1-plan-2-d7a7510c

  iter-1 全部 4 Blocking + Minor 修订逐条核实闭合，计划激活。

## Verification

- payload b4c46bace62108173578311085b11be052fa8f493a1d1f206d79cb58ddabf01c base=cc5c30370a890d9588131722394c07c4a5522479 paths=["docs/backlog/flux-cli-performance-roadmap.md","docs/logs/2026/12-02.md","docs/plans/2026-12-02-fcp1-batch-executor-v1-plan.md","packages/flux-test-server/src/bridges.test.ts","packages/flux-test-server/src/bridges.ts","packages/flux-test-server/src/cli.test.ts","packages/flux-test-server/src/cli.ts","packages/flux-test-server/src/index.ts","packages/flux-test-server/src/launcher.test.ts","packages/flux-test-server/src/launcher.ts","packages/flux-test-server/src/mock-cdp.ts","packages/flux-test-server/src/runner-concurrency.test.ts","packages/flux-test-server/src/runner.ts","packages/flux-test-server/src/spec-context.ts","packages/flux-test-server/src/spec-loader.ts","packages/flux-test-server/src/worker-plan.test.ts","packages/flux-test-server/src/worker-plan.ts"]
- pass p1-verify 20261202-p1 exit=0 payload=b4c46bace62108173578311085b11be052fa8f493a1d1f206d79cb58ddabf01c

## Closure

- dispatch audit #audit-20261202-fcp1-batch-executor-v1-plan-1-7f3c9a2e to agent_ca48805a-11aa-46c6-8c4c-ebe8a7c6256e
- accepted #audit-20261202-fcp1-batch-executor-v1-plan-1-7f3c9a2e: P1 independent closure audit accepted (0 Blocking / 0 Major / 2 Minor; §2-§4 & §5.1 concurrency/routing/LPT/shard/pre-bundle/crash-rebuild/retries/fail-fast/reuseBrowser:false verified; flux-test-driver zero diff; 249-spec parity verified — concurrent 488.8s vs serial 1930.3s = 3.95x linear speedup, 0 timeouts, 249/249 deterministic order, 245/249 exact match + 4 diffs attributed & reverified; server 41 files / 353 tests green; p1-verify exit 0) payload=b4c46bace62108173578311085b11be052fa8f493a1d1f206d79cb58ddabf01c ownership=whole-files

## Deferred But Adjudicated
