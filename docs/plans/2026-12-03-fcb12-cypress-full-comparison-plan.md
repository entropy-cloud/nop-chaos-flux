---
status: active
mission: flux-cli-performance-roadmap
work-item: B1.2
verify: [b12-verify]
---

# 2026-12-03-fcb12 B1.2 Cypress 真实引擎同场景全量对照

> Source: `docs/backlog/flux-cli-performance-roadmap.md` §Phase Status B1.2（依赖 H1/P1/P4）
> Related: 横切 3（G1–G4 实证定义与采样协议）；H1（`cc28eddf0`）；B1.1（`docs/plans/2026-12-03-fcb11-playwright-full-comparison-plan.md`）；B1.3（消费本 plan 实测数据）。

## Current Baseline

- 仓外隔离 Cypress harness `../nop-chaos-flux-cypress-harness` 已于 H1 锁定 `cypress@16.4.0`（精确版本，不入主仓依赖树），含 3 组 1:1 语义镜像 spec（`crud-demo.cy.js` 6 用例、`kanban-demo.cy.js` 7 用例含 1 预期拖拽红、`input-suggest.cy.js` 3 用例），截图配置 `screenshotOnRunFailure: true`、`video: false`（与 Flux `--screenshot viewport`、`video: false` 公平对齐）。
- H1 首跑时 Flux 尚未落 P1–P4，曾出现 `input-suggest` 相对 Cypress 塌陷（CY/flux wall `0.62×`、dur `0.64×`）。
- 现 P1–P4 全部落地，需要以 Cypress 真实引擎同场景复测（单场景三引擎同轮 3 轮 ABBA + 三场景批量合跑 warmup 1 + 3 轮 ABBA），建立 G1–G4 对 Cypress 基线的正式实测报告，并为 B1.3 提供三引擎同时间窗口权威镜像基线。

## Goals

- 产出实证报告 `docs/testing/2026-12-03-b1-2-cypress-full-comparison.md` 与原始证据 `_tmp/flux-cli-perf/2026-12-03-b1-2/`，按横切 3 G1–G4 逐项对账 Cypress 真实引擎：
  1. **镜像场景组三引擎同轮 3 轮 ABBA（G2 / G3 / G4）**：
     - 精确命令（Step ①，由 harness 自管 dev server 与 xlang mock `4180` 生命周期）：
       `node scripts/bench/flux-cli-perf-harness.mjs --engine all --scenarios crud-demo,kanban-demo,input-suggest --rounds 3 --warmup 1 --port 14275 --flux-root . --dev-server-root ../nop-chaos-flux-master --cypress-harness ../nop-chaos-flux-cypress-harness --out _tmp/flux-cli-perf/2026-12-03-b1-2/mirrors`（宿主机 1m 负载超 `0.7/core` 时追加 `--allow-loaded` 并完整披露 `loadSamples`；`--dev-server-root ../nop-chaos-flux-master` 沿用 H1 口径因 `static-seeding.ts` 仍在 master 未落库）；
     - 采集逐组 `wall` / `dur` median & p95 与 `CY/flux`（及同轮 `PW/flux`）倍速，三引擎同时间窗口对齐，直接供 B1.3 消费。
  2. **同场景 3-spec 批量合跑 wall 对照（G1 对 Cypress 同场景全量口径）**：
     - Step ① 结束后（harness 已在 `finally` 释放端口 `14275`）执行 Step ②：起独立严格 Vite dev server（`cwd=../nop-chaos-flux-master`，端口 `14275`，结束 `finally` 清理）；
     - 将 3 个镜像 `.flux-spec.ts`（均仅 import `@nop-chaos/flux-test-driver`）暂存（拷贝或符号链接）至 `_tmp/flux-cli-perf/2026-12-03-b1-2/batch/flux-specs/`，使单命令 `node packages/flux-test-server/dist/cli.js --dir _tmp/flux-cli-perf/2026-12-03-b1-2/batch/flux-specs --base-url http://127.0.0.1:14275 --screenshot viewport --report <out.json>` 自动解析 `workers = min(4, 3) = 3` 并发执行；
     - Cypress 单命令批量跑全部 3 个冻结镜像 spec：`CYPRESS_baseUrl=http://127.0.0.1:14275 ../nop-chaos-flux-cypress-harness/node_modules/.bin/cypress run --spec "../nop-chaos-flux-cypress-harness/cypress/e2e/*.cy.js" --browser chrome --reporter json`（容忍 Cypress 多 spec stdout 连续 JSON 块，逐块或用 mocha/stdout 分隔解析；使 Cypress 3 spec 共享一次 CLI 启动对 Cypress 最公平）；
     - 严格按横切 3 执行 **warmup 1 + 3 轮 ABBA 交替**（r1 `[flux, cypress]`、r2 `[cypress, flux]`、r3 `[flux, cypress]`），在 `batch/summary.json` 中记录每轮 wall、中位/p95、daemon 热态（`reuseBrowser`）与宿主机负载采样；
     - 诚实计算同场景批量 G1 倍速 `median(B_cy_batchWall) / median(S_flux_batchWall)`，并显式披露 Cypress 冻结样本量为 3 组镜像（16 用例）而非 203 spec。
  3. **完整公平性与环境披露**：artifact/截图开关对齐验证、Cypress `per-spec-file` boot 模型说明、浏览器版本、`--dev-server-root`、宿主机负载门控状态全部落盘。

## Non-Goals

- 不向 Cypress harness 补写全部 203 个 spec（roadmap H1/B1.2 明确 Cypress 对照以仓外冻结同场景镜像集为准，不混入功能缺口补齐）。
- 不修改产品代码或主仓 lockfile。

## Task Route

- Type: `verification or audit work`（Cypress 真实引擎同场景 ABBA + 批量合跑实测对账）
- Owner Docs: `docs/backlog/flux-cli-performance-roadmap.md`（横切 3 / B1.2）
- Skill Selection Basis: `none`

## Infrastructure And Config Prereqs

- **前置**：P4 提交落地且构建最新 `@nop-chaos/flux-test-driver` 与 `@nop-chaos/flux-test-server`（`pnpm --filter @nop-chaos/flux-test-driver build && pnpm --filter @nop-chaos/flux-test-server build`）；与 B1.1 顺序执行，避免共享宿主机负载与 `14275` 端口冲突。
- **verify 键绑定**：`b12-verify` = `node scripts/bench/lib/flux-cli-perf-samples.mjs --verify && pnpm check:docs-garbled && pnpm check:active-doc-code-anchors && pnpm check:windows-safe-filenames && node tools/plan-status.mjs --check docs/plans/2026-12-03-fcb12-cypress-full-comparison-plan.md`
- **执行地**：独立 worktree `../nop-chaos-flux-perf-wt`（分支 `perf/flux-cli-v2`）。
- 结束清理：执行 `node packages/flux-test-server/dist/cli.js daemon stop` 并核查 `<tmpdir>/flux-test-profiles/` 零残留。
- No data migration.

## Test Strategy

- Tier: **Not applicable** — live benchmark measurement & evidence report producing zero product-code changes; verified via harness JSON reports, independent R-7 recomputation, and `b12-verify`.

## Phase 1 — Cypress vs Flux v2 镜像组三引擎 ABBA + 同场景 3-spec 批量 ABBA 实测

Targets: `_tmp/flux-cli-perf/2026-12-03-b1-2/`
Skill: none

- [x] Proof: 先构建 `@nop-chaos/flux-test-driver` 与 `@nop-chaos/flux-test-server`，依次执行互不冲突的两个实测阶段：
  - **Step ①（harness 自管 dev server `14275` + xlang `4180`）**：运行 `node scripts/bench/flux-cli-perf-harness.mjs --engine all --scenarios crud-demo,kanban-demo,input-suggest --rounds 3 --warmup 1 --port 14275 --flux-root . --dev-server-root ../nop-chaos-flux-master --cypress-harness ../nop-chaos-flux-cypress-harness --out _tmp/flux-cli-perf/2026-12-03-b1-2/mirrors`（负载超 `0.7/core` 加 `--allow-loaded` 并披露），确认 `infraFailures=0`，停 daemon。
  - **Step ②（独立严格 Vite dev server `14275`，`cwd=../nop-chaos-flux-master`，结束后清理）**：暂存 3 个镜像 `.flux-spec.ts` 到 `_tmp/flux-cli-perf/2026-12-03-b1-2/batch/flux-specs/`，执行 warmup 1 + 3 轮 ABBA 交替（`flux --dir` `workers=3` vs `CYPRESS_baseUrl=http://127.0.0.1:14275 cypress run --spec ".../*.cy.js" --browser chrome --reporter json`），落盘 `_tmp/flux-cli-perf/2026-12-03-b1-2/batch/summary.json`（含逐轮 wall、median/p95、daemon 热态、负载采样与精确等价性统计），结束后执行 `node packages/flux-test-server/dist/cli.js daemon stop`、关闭 dev server 并确认 `<tmpdir>/flux-test-profiles/` 零残留。

Exit Criteria:

- [x] Step ① 与 Step ② 均产有效 JSON，`infraFailures=0`，结果严格对齐 H1 母本语义（`crud-demo` Cypress 6/0 vs Flux spec pass；`input-suggest` Cypress 3/0 vs Flux spec pass；`kanban-demo` Cypress 6/1 预期拖拽漂移红 vs Flux spec pass）
- [x] daemon 与 dev server 已清理且 `<tmpdir>/flux-test-profiles/` 零残留
- [x] No log entry required at Phase 1 (consolidated in Phase 2)

## Phase 2 — 实测报告落盘与 `b12-verify`

Targets: `docs/testing/2026-12-03-b1-2-cypress-full-comparison.md`、`docs/logs/2026/12-03.md`、本 plan
Skill: none

- [x] Add: 编写 `docs/testing/2026-12-03-b1-2-cypress-full-comparison.md`（逐项对账 G1 3-spec 批量 wall、G2 逐组 median、G3 逐组 p95、G4 无塌陷 + vs H1 提升对比 + 公平性与环境披露）；在 `docs/logs/2026/12-03.md` 追加 B1.2 条目与 When Closing #8 record-note 评估；运行 `b12-verify` 确认 exit 0（roadmap B1.2 保持 `planned`）。

Exit Criteria:

- [x] `docs/testing/2026-12-03-b1-2-cypress-full-comparison.md` 落盘且全部数字与原始 JSON 逐位吻合
- [x] `b12-verify` 全绿，`docs/logs/2026/12-03.md` 已更新
- [x] No owner-doc update required（测试实证报告归 `docs/testing/`，不改架构契约）

## Draft Review Record

- dispatch review #review-20261203-fcb12-cypress-full-comparison-plan-1-4513d3f0 to agent_4513d3f0-b203-412d-9cdd-96709e662634
- 2026-12-03：iteration 1，共识 revised #review-20261203-fcb12-cypress-full-comparison-plan-1-4513d3f0

  采纳全部 3 Blocking + 2 Minor：B-1 明确将 3 个 `.flux-spec.ts` 暂存目录用 `--dir` 跑并发 `workers=3` 并前置构建；B-2 Step ① 锁定 `--engine all` 并与 Step ② 分离 dev server 生命周期；B-3 补 `CYPRESS_baseUrl`、warmup 1 + 3 轮 ABBA、多 spec stdout JSON 解析及 daemon/负载披露；m-1 精确表述 H1 语义等价（`kanban` Cypress 6/1 预期拖拽红 vs Flux pass）；m-2 补 `No owner-doc update required` 与精确 `daemon stop` + profiles 零残留核查命令。

- dispatch review #review-20261203-fcb12-cypress-full-comparison-plan-2-4513d3f0 to agent_4513d3f0-b203-412d-9cdd-96709e662634
- 2026-12-03：iteration 2，共识 pass #review-20261203-fcb12-cypress-full-comparison-plan-2-4513d3f0

  iter-1 全部 5 项修订逐条复核闭合（0 Blocking / 0 Major），计划激活。执行注记：Step ② Cypress batch 执行时以 `cwd=../nop-chaos-flux-cypress-harness` 或 `--project ../nop-chaos-flux-cypress-harness` 调用。

## Verification

- 2026-12-03：Step ① `infraFailures=0`，三场景 flux 3/3 spec 全绿，Cypress 18/0、9/0、18/3（预期拖拽红）与 H1 母本语义 100% 等价；Step ② warmup 1 + 3 轮 ABBA 完成（flux 3/3 每轮，Cypress 15/1 每轮），`batch/summary.json` 落盘；daemon stop + 端口 14275/4180 释放 + `<tmpdir>/flux-test-profiles/` 零残留均已核查。`b12-verify` 全绿（见 Execution）。
- payload 689c928374c5b22acbc1b1b2e0e130934a20039a1fb8c2b88f1ba7cb5326bb24 base=64dd52f384b2ca82d0c853a30b2b9cb29ae6686b paths=["docs/backlog/flux-cli-performance-roadmap.md","docs/logs/2026/12-03.md","docs/plans/2026-12-03-fcb12-cypress-full-comparison-plan.md","docs/testing/2026-12-03-b1-2-cypress-full-comparison.md"]
- pass b12-verify 20261203-b12 exit=0 payload=689c928374c5b22acbc1b1b2e0e130934a20039a1fb8c2b88f1ba7cb5326bb24

## Closure

- dispatch audit #audit-20261203-fcb12-cypress-full-comparison-plan-1-58334f02 to agent_830304ba-c925-412c-9e9b-51b48dc8aa31
- accepted #audit-20261203-fcb12-cypress-full-comparison-plan-1-58334f02: B1.2 independent closure audit accepted (0 Blocking / 0 Major / 3 Minor; Minor-3 top-level Executor fixed before snapshot; all G1-G4 independently recomputed — G1 3-spec batch 7.3982x wall / 3.8888x dur-sum >= 2.0, G2 CY/flux wall medians 5.3670x/4.8144x/3.1882x reversing H1 0.62x collapse, G3 p95 6.8212x/4.7135x/3.1633x >= 0.8, G4 zero collapse, same-window PW/flux 3.4321x/3.3559x/2.2753x; zero residue; b12-verify exit 0) payload=689c928374c5b22acbc1b1b2e0e130934a20039a1fb8c2b88f1ba7cb5326bb24 ownership=whole-files

## Deferred But Adjudicated

## Execution

- Executor: agent_a6ba931c-a2d4-4bba-88bf-14645420e719
- 2026-12-03：独立执行会话，worktree `nop-chaos-flux-perf-wt`，分支 `perf/flux-cli-v2`。
  - 构建：`pnpm --filter @nop-chaos/flux-test-driver build && pnpm --filter @nop-chaos/flux-test-server build` 成功。
  - Step ①：`node scripts/bench/flux-cli-perf-harness.mjs --engine all --scenarios crud-demo,kanban-demo,input-suggest --rounds 3 --warmup 1 --port 14275 --flux-root . --dev-server-root ../nop-chaos-flux-master --cypress-harness ../nop-chaos-flux-cypress-harness --allow-loaded --out _tmp/flux-cli-perf/2026-12-03-b1-2/mirrors`（宿主机 1m 负载 per-core 1.19–3.84 超 0.7 门限，`--allow-loaded` + `loadSamples` 全量披露）；`infraFailures=0`；CY/flux wall median 5.3670×/4.8144×/3.1882×。报告 `docs/testing/2026-12-03-b1-2-cypress-full-comparison.md`。
  - Step ②：独立严格 Vite dev server（master 树，`14275`，同 harness 严格 env 口径）+ 3 镜像 spec 暂存 `batch/flux-specs/`；warmup 1 + 3 轮 ABBA（r1 flux→cy、r2 cy→flux、r3 flux→cy）；**G1 批量 7.3982×**（`batch/summary.json`）。
  - 清理：两阶段各执行 `flux-test daemon stop`；`<tmpdir>/flux-test-profiles/`、`<tmpdir>/flux-test-daemon/` 零残留；端口 14275/4180 释放确认。
  - `b12-verify`：`node scripts/bench/lib/flux-cli-perf-samples.mjs --verify && pnpm check:docs-garbled && pnpm check:active-doc-code-anchors && pnpm check:windows-safe-filenames && node tools/plan-status.mjs --check docs/plans/2026-12-03-fcb12-cypress-full-comparison-plan.md` 全绿 exit 0。
  - roadmap B1.2 保持 `planned`（`done` 留待独立 closure audit）。
