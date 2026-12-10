---
status: active
mission: flux-cli-performance-roadmap
work-item: D1
verify: [doc-check]
---

# 2026-12-02-fcd1 D1 设计文档—v2 并发执行模型、参数面与双模契约

> Source: `docs/backlog/flux-cli-performance-roadmap.md` §Phase Status D1（H1 2026-12-02 人工签核放行）
> Related: H1（已交付 `cc28eddf0`）；本 plan 与 D2/D3/D4 共同汇入新建 owner doc `docs/architecture/flux-test-runner-v2.md`，为 P1 实施唯一设计契约。

## Current Baseline

- `packages/flux-test-server/src/runner.ts:110` 存在模块级单例 `let activePage: PageHandle | null = null`，`runSpecs()`（`runner.ts:130-416`，串行循环 `runner.ts:327-389`）在单个 `for (const specPath of options.specPaths)` 循环中串行执行，并依赖单一闭包的 `lastMouse`（`:155`）、`window`（`:156`）、`wt9Ref`（`:227`）与单一 `bridgeState`（`:150`，`bridges.ts:16-26`）。
- `packages/flux-test-server/src/gateway.ts:54,161-171,206,210` 在所有请求和事件（`assert.result`、`test.result`、`log.emit`、`dom.mutated`）上已天然携带 `targetId`，但 `runner.ts:255-261` 的 `gateway.onRequest(async (method, params) => ...)` 丢弃了第 3 个 `targetId` 参数；此外 `probe.*`（`probe.ts:8-12`）来自保留 peer `CONSOLE_PEER_ID = '__console__'`（`gateway.ts:6`），并非 spec Tab 的 `targetId`。
- `packages/flux-test-server/src/launcher.ts:177,196-198` 中 `newPage()` 在默认 `BrowserContext` 创建 Tab 并注入 `localStorage.clear(); sessionStorage.clear()`，多 Tab 并发时会发生跨 Tab 存储竞态（完整隔离契约交由 D2 §5 定义）；`bridges.ts:63,71,77,109` 存在 browser 全局权限/下载与同毫秒 `setInputFiles` 上传目录碰撞；`spec-loader.ts:32` 的 `bundleSpec()`（于 `runner.ts:501` 调用）按 spec 串行调用 `esbuild` `build()`。
- `packages/flux-test-server/src/cli.ts:13-38,59-153` 当前无 `--serial`、`--workers`、`--retries`、`--shard`、`--reuse-browser` / `--no-reuse-browser`、`--no-multi-instance`、`--fail-fast` 参数。
- `docs/index.md:44` 当前在 `perf/flux-cli-v2` worktree 中存在一处断链反引号锚点 `docs/research/2026-11-28-flux-debugger-cypress-absorption-assessment.md`（该文件在主仓未入库），且标注的「全 `todo`」已过时（P0.1/H1 已 `done`），导致 `pnpm check:active-doc-code-anchors` 当前 exit 1。
- H1 实测基线（2026-12-02，`cc28eddf0`）：`crud-demo` flux dur 10.35s 快于 Playwright 18.41s（1.78×），但因 flux `w=1` 串行 + 单次 boot ~1.7s 对比 Playwright `w=2`，wall 反而 0.85× 塌陷；用户已裁决采用「缺省/显式页内执行 + 少量场景可选跨页模式」双模架构。

## Goals

- 新建 owner doc `docs/architecture/flux-test-runner-v2.md` 并落盘 **§1 总览与双模契约**、**§2 进程内并发阻塞点清单与消除方案**、**§3 Worker 池调度 / 失败隔离 / 重试 / 分片 / fail-fast 模型**、**§4 CLI 与 `RunnerOptions` 参数面定稿**（含全部缺省值、优先级冲突规则、非法值处理、退出路径、以及 Decision 替代方案与残余风险）、**§9 优化手段穷尽清单 v1**（逐项标注预期收益、验证方法、对应工项与优先级）。
- 明确列出 P1 涉及的 `packages/flux-test-server/src/index.ts` 与 `packages/flux-test-driver/src/index.ts` 双包导出面变更清单（遵循 roadmap 横切 5：明确声明 `flux-test-driver/src/index.ts` 在 P1 **无变更**，未来 `inPage` 导出延后至跨页模式实施 plan）。
- 在 `docs/index.md` 与 `docs/architecture/README.md` §4 登记 `docs/architecture/flux-test-runner-v2.md` 路由入口，并修复 `docs/index.md:44` 断链锚点与过时「全 `todo`」表述，确保 `doc-check` 全绿。

## Non-Goals

- 不修改任何 TypeScript/JavaScript 运行时代码（代码实施在 P1–P4）。
- 不在本 plan 写 D2（隔离契约）、D3（断言快路径）、D4（daemon/profile）的详细节（预留 §5–§8 章节占位，由 D2–D4 依次填充）。
- 不推进跨页模式的完整实现（D1 定契约与接口边界，不阻塞 P1–P4 性能交付）。

## Task Route

- Type: `architecture change`（新建测试执行器 v2 架构 owner doc）
- Owner Docs: `docs/architecture/flux-test-runner-v2.md`（新建）；`docs/architecture/README.md`；`docs/backlog/flux-cli-performance-roadmap.md`；`docs/index.md`
- Skill Selection Basis: `none`（纯架构设计文档起草）

## Infrastructure And Config Prereqs

- **verify 键绑定**：`doc-check` = `pnpm check:docs-garbled && pnpm check:active-doc-code-anchors && pnpm check:windows-safe-filenames && node tools/plan-status.mjs --check docs/plans/2026-12-02-fcd1-concurrency-execution-model-design-plan.md`
- **执行地**：独立 worktree `../nop-chaos-flux-perf-wt`（分支 `perf/flux-cli-v2`）。
- No infra prereqs beyond existing baseline. No data migration.

## Test Strategy

- Tier: **Not applicable** — pure architecture design documentation with zero runtime behavioral change; verified by `doc-check` (garbled check, live code-anchor verification, Windows-safe filenames, and plan receipt check).

## Phase 1 — 起草 `docs/architecture/flux-test-runner-v2.md`（D1 主体章节）

Targets: `docs/architecture/flux-test-runner-v2.md`
Skill: none

- [x] Decision: 定稿 `RunnerOptions` / CLI 参数面、缺省值、优先级规则、非法输入语义及取舍理由（含替代方案与残余风险）——`--workers N`（缺省 `Math.min(4, Math.max(2, Math.floor(os.cpus().length / 4)))` 且不超过 `specPaths.length`；单 spec 自动退化 1；`<= 0` 或非整数报 exit 2）、`--serial`（等价 `--workers 1` 显式退出）、`--retries N`（缺省 `0`，非负整数，仅对失败/超时 spec 重试且新开干净 Context，重试记录归并至 `SpecResult`）、`--shard i/n`（1-based 确定性切片，排序后轮询均衡长耗时 spec；`i < 1 || i > n || n < 1` 报 exit 2）、`--reuse-browser` / `--no-reuse-browser`（缺省开启复用，后者赢覆盖前者）、`--no-multi-instance`（缺省允许同进程多 Target/Context 并发，开启后退回单默认 Context 串行）、`--fail-fast`（缺省关闭，开启后首个非 expected-failure 失败即停止派发新 spec 并等待在飞收尾）；**冲突优先级**：`--serial` 与 `--no-multi-instance` 强制有效 `workers = 1`（显式高于 `--workers N` 并在 CLI 打印清晰提示或报错语义定稿）。
- [x] Add: 编写 `docs/architecture/flux-test-runner-v2.md` §1（架构总览 + 「缺省/显式页内执行 + 少量场景可选跨页模式」双模契约，含跨页 `Page.addScriptToEvaluateOnNewDocument` 重注与显式 `inPage(fn)` 边界）、§2（live 阻塞点逐条对账表：`runner.ts:110` `activePage`、`runner.ts:155,156,227` 单闭包态、`runner.ts:255-261` 丢弃 `targetId` 与 `CONSOLE_PEER_ID` `probe.*` 路由、`launcher.ts:177,196-198` 默认 `BrowserContext` 存储竞态并显式移交 §5/D2、`bridges.ts:63,71,77,109` 权限/下载/上传碰撞、`spec-loader.ts:32` `bundleSpec()` 串行调用）、§3（Worker 池调度：长耗时 spec 优先派发 LPT 降尾延迟、按 `targetId` 路由的 `Map<targetId, SpecExecutionContext>`、`probe.*` 来自 `CONSOLE_PEER_ID` 时的目标页解析策略〔优先 `params.targetId`、缺省回退唯一活跃或最近活跃 Context〕、崩溃/超时单 worker 隔离与浏览器崩溃自动重建、重试语义、确定性结果排序）、§4（完整参数面 + 冲突优先级 + `packages/flux-test-server/src/index.ts` P1 导出增量清单与 `packages/flux-test-driver/src/index.ts`「P1 零变更」声明）、§5–§8 占位声明、§9（优化手段穷尽清单 v1：含已实测热点 + 候选手段，逐项标注预期收益/验证方法/优先级/归属工项）。
- [x] Proof: 确认 `docs/architecture/flux-test-runner-v2.md` 内全部源码路径与行号/符号在 live 仓可对账，文档体积 < 40 KB；运行 `pnpm check:active-doc-code-anchors` 确认对 `docs/architecture/flux-test-runner-v2.md` 本身 0 报错（全仓绿在 Phase 2 修复 `docs/index.md:44` 既有断链后验收）。

Exit Criteria:

- [x] `docs/architecture/flux-test-runner-v2.md` D1 全部章节落盘，无 TBD/模糊措辞
- [x] 手段穷尽清单 v1 完整覆盖并发、断言快路径、输入/轮询开销、boot/daemon 复用、隔离与 in-page 多实例、bundling/编译缓存
- [x] No log entry required at Phase 1 (recorded in Phase 2 closure entry)

## Phase 2 — 索引登记、既有断链修复与文档静态门禁验证

Targets: `docs/index.md`、`docs/architecture/README.md`、`docs/backlog/flux-cli-performance-roadmap.md`、`docs/logs/2026/12-02.md`
Skill: none

- [x] Fix: 修复 `docs/index.md:44` 在 `perf/flux-cli-v2` worktree 中的断链反引号锚点 `docs/research/2026-11-28-flux-debugger-cypress-absorption-assessment.md`（替换为已入库的 `docs/research/2026-11-17-flux-debugger-cypress-deep-analysis.md` 与 `docs/research/2026-11-29-tr8-cypress-live-comparison-report.md`），并同步更新过时的「全 `todo`」状态表述为「P0.1/H1 已 `done`，D1–D4 执行中」。
- [x] Add: 在 `docs/index.md` 路由表与 `docs/architecture/README.md` §4（Focused Subsystem Docs）登记 `docs/architecture/flux-test-runner-v2.md`；核对 `docs/backlog/flux-cli-performance-roadmap.md` Phase Status D1 行 plan 路径注记（保持 `planned`，遵循 roadmap 规则 2：`done` 仅在独立 closure audit 通过后由 coordinator 翻写）；在 `docs/logs/2026/12-02.md` 追加 D1 决策条目。
- [x] Proof: 运行 `doc-check` 全部命令（`pnpm check:docs-garbled && pnpm check:active-doc-code-anchors && pnpm check:windows-safe-filenames && node tools/plan-status.mjs --check docs/plans/2026-12-02-fcd1-concurrency-execution-model-design-plan.md`）并确认整体 exit 0。

Exit Criteria:

- [x] `docs/index.md`、`docs/architecture/README.md` 与 `docs/backlog/flux-cli-performance-roadmap.md` 双向引用无悬空
- [x] `doc-check` 全绿（exit 0，零断链）
- [x] `docs/logs/2026/12-02.md` 记录 D1 设计定稿与关键架构决策（参数缺省值、冲突优先级、双模边界、probe 路由、手段清单 v1）

（注：按 roadmap 规则 2 及 `plan-authoring-and-execution.md` §When Closing #9，roadmap D1 状态翻 `done` 仅在独立 closure audit 通过后执行，不作为 Phase 2 勾选条件。）

## Draft Review Record

- dispatch review #review-20261202-fcd1-concurrency-execution-model-design-plan-1-034585eb to agent_034585eb-132c-485a-b4ce-e4b398457798
- 2026-12-02：iteration 1，共识 revised #review-20261202-fcd1-concurrency-execution-model-design-plan-1-034585eb

  采纳全部 2 Blocking / 2 Major / 2 Minor：B-1 在 Phase 2 新增 `Fix` 项修复 `docs/index.md:44` 断链锚点与过时「全 `todo`」并调整 Phase 1 Proof 门禁范围；B-2 按 roadmap 规则 2 明确 Phase 2 保持 `planned`、翻 `done` 留待独立 closure audit 通过后；M-1 修正 `spec-loader.ts:32` `bundleSpec()` 符号名并补齐 `CONSOLE_PEER_ID` `probe.*` 路由、`launcher.ts:177,196-198` 默认 Context 存储竞态、`bridges.ts:63,71,77,109` 碰撞三项阻塞点；M-2 补齐 `flux-test-driver/src/index.ts`「P1 零变更」双包导出声明；m-1 修正 `runSpecs()` 行范围 `130-416`；m-2 补齐参数冲突优先级/非法值处理/Decision 理由及 `docs/architecture/README.md` §4 登记。

- dispatch review #review-20261202-fcd1-concurrency-execution-model-design-plan-2-034585eb to agent_034585eb-132c-485a-b4ce-e4b398457798
- 2026-12-02：iteration 2，共识 pass #review-20261202-fcd1-concurrency-execution-model-design-plan-2-034585eb

  iter-1 全部 6 项修订经逐条复核闭合（0 Blocking / 0 Major / 0 Minor），计划激活。

## Execution

- Executor: agent_22e00183-b6df-43e8-9295-78ede0dbafec

## Verification

- payload 452bd9e0b3a44f55babcd8ad8a626b629e67a0d0c9c9843b78d72679ff0514dc base=cc28eddf0226789695bddda4ba8c06453f8e27c3 paths=["docs/architecture/README.md","docs/architecture/flux-test-runner-v2.md","docs/backlog/flux-cli-performance-roadmap.md","docs/index.md","docs/logs/2026/12-02.md","docs/plans/2026-12-02-fcd1-concurrency-execution-model-design-plan.md"]
- pass doc-check 20261202-d1 exit=0 payload=452bd9e0b3a44f55babcd8ad8a626b629e67a0d0c9c9843b78d72679ff0514dc

## Closure

- dispatch audit #audit-20261202-fcd1-concurrency-execution-model-design-plan-1-9f3e21c7 to agent_c1e4a6c9-6160-4cd1-a4f0-b44e99f2adec
- accepted #audit-20261202-fcd1-concurrency-execution-model-design-plan-1-9f3e21c7: D1 independent closure audit accepted (0 Blocking / 0 Major / 2 Minor; flux-test-runner-v2.md 12.6KB with dual-mode contract, 6 concurrency blockers, LPT pool, 7 flags, dual-package export delta, O1-O12 list; docs/index.md:44 broken anchor fixed; doc-check exit 0) payload=452bd9e0b3a44f55babcd8ad8a626b629e67a0d0c9c9843b78d72679ff0514dc ownership=whole-files

## Deferred But Adjudicated
