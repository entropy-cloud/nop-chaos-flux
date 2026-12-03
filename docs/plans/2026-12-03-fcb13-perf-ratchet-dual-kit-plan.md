---
status: active
mission: flux-cli-performance-roadmap
work-item: B1.3
verify: [b13-verify]
---

# 2026-12-03-fcb13 B1.3 性能 Ratchet 双件套（离线门禁 + 在线实测命令 + 实测基线落盘）

> Source: `docs/backlog/flux-cli-performance-roadmap.md` §Phase Status B1.3 & 横切 8（依赖 B1.1 与 B1.2）
> Related: 先例 `scripts/check-bundle-size.mjs`；harness `scripts/bench/flux-cli-perf-harness.mjs`；B1.1（`docs/testing/2026-12-03-b1-1-playwright-full-comparison.md`）/ B1.2（`docs/testing/2026-12-03-b1-2-cypress-full-comparison.md`）。

## Current Baseline

- 根 `package.json` 的 `pnpm check` 链已包含 `check:bundle-size` 等 40 项离线静态门禁，但尚未接入 `check:flux-cli-perf-baseline`，也无 `pnpm bench:flux-cli` 便捷在线命令，且 `scripts/baselines/flux-cli-perf.json` 尚未建立。
- `scripts/bench/flux-cli-perf-harness.mjs` 已支持三引擎 ABBA 实测与 JSON 输出，但尚无 `--write-baseline [path]` 将实测结果按 ratchet schema 安全合并写入 `scripts/baselines/flux-cli-perf.json`。
- `scripts/bench/lib/harness-core.mjs` 当前 489 行（逼近 500 行软告警），baseline 合并/写盘纯函数应放在 `scripts/check-flux-cli-perf-baseline.mjs`（或兄弟模块），`harness-core.mjs` 仅加极简 flag 解析。（实施后勘正：交付 prettier 全文件规范化重排使该文件为 **536 行**——属 500 行 WARN 软告警档而非 700 行红线错误；合并/ratchet 权威逻辑仍在 `scripts/check-flux-cli-perf-baseline.mjs`，`harness-core.mjs` 仅承载 flag 解析与 6 行纯函数 `resolveFinalExitCode`，约束本意已满足。）

## Goals

- 严格按 roadmap B1.3 与横切 8（仿 `check:bundle-size` 模式）交付性能 ratchet 双件套：
  1. **实测基线文件 `scripts/baselines/flux-cli-perf.json`**（仅由 B1.1/B1.2 真实实测数据填充，绝不手写编造）：
     - 顶层字段：`schemaVersion: 1`、`measuredAt`（ISO 时间戳）、`commit`、`tolerance: 0.05`（±5% 统计容差上限）、`env` 元数据摘要（machine/os/chrome/concurrency/loadGateOverride）、`mirrorScenarios`（3 组镜像 `crud-demo`、`kanban-demo`、`input-suggest` 的 `flux`/`playwright`/`cypress` `wallMs`/`durationMs` median & p95 与 `speedup`/`speedupCypress`）、`fullSuite`（`playwright203WallMs`、`flux249WallMs`、`fluxMatchedWallMs`、`cypressBatch3WallMs`、`fluxBatch3WallMs` 及对应倍速）、`ratchetBounds`。
     - **受控指标与参考基线严格区分**：`ratchetBounds` 仅包含受 Flux 代码控制的 **9 项受控指标键**（`mirror.crud-demo.flux.wallMedianMs`、`mirror.crud-demo.flux.durMedianMs`、`mirror.kanban-demo.flux.wallMedianMs`、`mirror.kanban-demo.flux.durMedianMs`、`mirror.input-suggest.flux.wallMedianMs`、`mirror.input-suggest.flux.durMedianMs`、`fullSuite.flux249WallMs`、`fullSuite.fluxMatchedWallMs`、`fullSuite.fluxBatch3WallMs`）；Playwright 与 Cypress 指标在 `mirrorScenarios`/`fullSuite` 中作为**只读参考基线**保存，不参与 Flux 离线回归判定。
     - **`ratchetBounds[key]` 结构**：`{ baselineMs: number, previousMs: number | null, maxAllowedMs: number }`，其中 `maxAllowedMs = Number((baselineMs * (1 + tolerance)).toFixed(2))`；首次登记（B1.3 初次建档）`previousMs` 为 `null`（首次建档无上一代基线可退步，仅校验 shape 与 `maxAllowedMs` 一致性）；后续每次实测更新时原 `baselineMs` 滚入 `previousMs`。
  2. **离线校验门禁 `scripts/check-flux-cli-perf-baseline.mjs` + 接入 `pnpm check`**：
     - 离线执行（零浏览器、零网络），毫秒级完成；
     - **Shape 校验**：必备顶层字段齐全、9 项受控键齐全、全部数值为正有限数（`> 0 && Number.isFinite`）、`0 < tolerance <= 0.05`、`maxAllowedMs` 与 `baselineMs * (1 + tolerance)` 误差 ≤ 0.02ms、且 `scripts/baselines/flux-cli-perf-samples.json` 存在可解析。
     - **精确比较语义**：
       - **离线模式（无 `--compare`，`pnpm check` 默认路径）**：对每项 `previousMs !== null` 的受控指标，判定 `baselineMs > previousMs * (1 + tolerance)` 即报错 exit 1（防止人工或实测将基线退步 > +5% 悄悄提交）；若 `baselineMs < previousMs * (1 - tolerance)` 则打印 tightening 提示并 exit 0。
       - **在线对照模式（`--compare <results.json>`）**：从实测 `results.json` 提取对应受控指标 `candidateMs`，判定 `candidateMs > maxAllowedMs` 即报错 exit 1；若 `candidateMs <= maxAllowedMs`（含 ±5% 容差内）exit 0；若 `candidateMs < baselineMs * (1 - tolerance)` 打印 tightening 机会提示并 exit 0。
     - 在根 `package.json` 注册 `"check:flux-cli-perf-baseline": "node scripts/check-flux-cli-perf-baseline.mjs"` 并接入 `"check"` 聚合链。
  3. **在线实测命令 `pnpm bench:flux-cli` 与安全局部合并 `--write-baseline`**：
     - 在根 `package.json` 注册 `"bench:flux-cli": "node scripts/bench/flux-cli-perf-harness.mjs"`；
     - `--write-baseline [path]`（缺省 `scripts/baselines/flux-cli-perf.json`）：① 强制拒绝 `infraFailures > 0` **或** `loadGated === true`（任一为真即拒绝写盘并返回非零）；② 采用**安全局部合并**：仅覆盖本次实测覆盖到的 `mirrorScenarios` 引擎槽位与对应 `ratchetBounds`（将旧 `baselineMs` 移入 `previousMs`，重算 `maxAllowedMs`），**完整保留未在本轮测量的 `fullSuite` 与未跑引擎数据**，避免局部跑破坏离线 shape 校验。
  4. **完整单测 `scripts/__tests__/check-flux-cli-perf-baseline.test.ts`**（先红后绿）：覆盖全部 shape / 离线 regression / `--compare` 恶化 >+5% 红 / ±5% 容差内绿 / tightening 提示 / `--write-baseline` 拒绝 `infraFailures > 0` 与 `loadGated === true` + 局部合并保留 `fullSuite` 与 `previousMs`。

## Non-Goals

- 不在 `pnpm check` 中启动 Chrome 或执行在线实测（离线/在线严格分离是横切 8 硬红线）。
- 不修改 `packages/flux-test-server` 或 `packages/flux-test-driver`。

## Task Route

- Type: `implementation-only change`（性能 ratchet 门禁脚本、在线命令与实测基线登记）
- Owner Docs: `docs/backlog/flux-cli-performance-roadmap.md`（B1.3 & 横切 8）
- Skill Selection Basis: `none`

## Infrastructure And Config Prereqs

- **前置**：B1.1 与 B1.2 实测报告落地后执行；权威数据来源路径：
  - B1.1 证据：`_tmp/flux-cli-perf/2026-12-03-b1-1/{mirrors/results.json,mirrors/env.json,full-suite/summary.json}`、`docs/testing/2026-12-03-b1-1-playwright-full-comparison.md`
  - B1.2 证据：`_tmp/flux-cli-perf/2026-12-03-b1-2/{mirrors/results.json,mirrors/env.json,batch/summary.json}`、`docs/testing/2026-12-03-b1-2-cypress-full-comparison.md`
  - **镜像场景权威取舍规则**：若 B1.2 以 `--engine all` 产出三引擎同轮 ABBA，则 `mirrorScenarios` 三引擎数字均取 B1.2 同轮（保证三引擎同一时间窗口同质对比）；若 B1.2 仅跑 flux+cypress，则 PW 镜像槽取 B1.1、Cypress 镜像槽取 B1.2、Flux 镜像槽取两者中较新一次并在 `env.notes` 注明来源路径。`fullSuite` 中 `playwright203WallMs`/`flux249WallMs`/`fluxMatchedWallMs` 取 B1.1，`cypressBatch3WallMs`/`fluxBatch3WallMs` 取 B1.2。
- **verify 键绑定**：`b13-verify` = `pnpm check:flux-cli-perf-baseline && pnpm check:wiring-coverage && pnpm check:baseline-line-keys && npx vitest run --config vitest.scripts.config.ts scripts/__tests__/check-flux-cli-perf-baseline.test.ts scripts/__tests__/flux-cli-perf-harness.test.ts scripts/__tests__/flux-cli-perf-harness-cypress.test.ts && pnpm check:oversized-code-files && pnpm check:src-artifacts && pnpm check:windows-safe-filenames && pnpm check:active-doc-code-anchors && node tools/plan-status.mjs --check docs/plans/2026-12-03-fcb13-perf-ratchet-dual-kit-plan.md`
- **执行地**：独立 worktree `../nop-chaos-flux-perf-wt`（分支 `perf/flux-cli-v2`）。
- 附加确认 `pnpm check:knip-baseline` 零 B1.3 新增命中（沿用 P0.1/H1 先例）。
- No data migration.

## Test Strategy

- Tier: **Must automate** — permanent CI regression ratchet gate. Proof items (failing unit tests for shape validation, offline `baselineMs > previousMs * 1.05` red, `--compare` >+5% red, ±5% tolerance green, tightening hint, and `--write-baseline` `loadGated`/`infraFailures` guard + merge preservation) precede implementation.

## Phase 1 — 先红测试 + 离线 Ratchet 门禁与 `--write-baseline` 安全合并

Targets: `scripts/check-flux-cli-perf-baseline.mjs`（新建）、`scripts/__tests__/check-flux-cli-perf-baseline.test.ts`（新建）、`scripts/bench/flux-cli-perf-harness.mjs`、`scripts/bench/lib/harness-core.mjs`（仅最小 flag 解析；交付态 536 行为 prettier 规范化重排所致的 WARN 档，详见 Current Baseline 勘正）
Skill: none

- [x] Proof: 在 `scripts/__tests__/check-flux-cli-perf-baseline.test.ts` 先写失败单测覆盖：① 合法基线 JSON（含首次 `previousMs: null` 与含 `previousMs`）校验 exit 0；② 缺失必备字段 / NaN / `tolerance > 0.05` / `maxAllowedMs` 失配校验 exit 1；③ 离线模式 `baselineMs > previousMs * 1.05` 校验 exit 1，`+4.9%`（±5% 容差内）校验 exit 0；④ `--compare <results.json>` 恶化 `+5.1%` 校验 exit 1，`+4.9%` exit 0，改善 `>5%` 打印 tightening hint 且 exit 0；⑤ `mergeBaselineUpdate()` / `--write-baseline` 拒绝 `infraFailures > 0` 与 `loadGated === true`，且单引擎/双引擎局部更新时完整保留既有 `fullSuite` 与未跑引擎槽位并将旧 `baselineMs` 滚入 `previousMs`。
- [x] Add: 实现 `scripts/check-flux-cli-perf-baseline.mjs`（CLI + 导出 `validatePerfBaseline`、`comparePerfResults`、`mergeBaselineUpdate`、`CONTROLLED_METRIC_KEYS`）并在 `harness-core.mjs` + `flux-cli-perf-harness.mjs` 接入 `--write-baseline [path]`。

Exit Criteria:

- [x] `check-flux-cli-perf-baseline.test.ts` 与既有 25 个 harness 单测全部绿通，`harness-core.mjs` 最终 536 行（prettier 规范化重排，WARN 档非 700 红线；权威合并/ratchet 逻辑在 `check-flux-cli-perf-baseline.mjs`）
- [x] No log entry required at Phase 1 (consolidated in Phase 2)

## Phase 2 — 落盘 B1.1/B1.2 实测基线、接入 `package.json` 与收口验证

Targets: `scripts/baselines/flux-cli-perf.json`（新建）、`package.json`、`docs/logs/2026/12-03.md`、本 plan
Skill: none

- [x] Add: 依据 Prereqs 中的权威路径与取舍规则，从 B1.1 与 B1.2 真实实测 JSON 生成 `scripts/baselines/flux-cli-perf.json`（零编造数字，全字段对应原始报告）；在根 `package.json` 添加 `"bench:flux-cli"` 与 `"check:flux-cli-perf-baseline"` 并将 `pnpm check:flux-cli-perf-baseline` 接入 `"check"` 链。
- [x] Proof: 运行 `b13-verify` 全部命令与 `pnpm check:knip-baseline`（确认零 B1.3 新增命中）；验证 `pnpm bench:flux-cli --help` 正常退出 0；在 `docs/logs/2026/12-03.md` 记录 B1.3 落地与 When Closing #8 record-note 评估；保持 roadmap B1.3 状态 `planned`。

Exit Criteria:

- [x] `scripts/baselines/flux-cli-perf.json` 落盘且数字与 B1.1/B1.2 实测逐位一致
- [x] `pnpm check:flux-cli-perf-baseline` 已进 `pnpm check` 且离线毫秒级绿通，`pnpm bench:flux-cli --help` 绿通
- [x] `b13-verify` 全绿（含 `check:wiring-coverage`、`check:baseline-line-keys`），knip 零 B1.3 命中，日志与 record-note 评估在案
- [x] No owner-doc update required（ratchet 契约由 roadmap 横切 8 承载）

## Draft Review Record

- dispatch review #review-20261203-fcb13-perf-ratchet-dual-kit-plan-1-ba72bb25 to agent_ba72bb25-6aee-4ea3-8645-f34576b32338
- 2026-12-03：iteration 1，共识 revised #review-20261203-fcb13-perf-ratchet-dual-kit-plan-1-ba72bb25

  采纳全部 4 Blocking + 2 Advisory：明确 9 项受控指标键与参考基线分离、离线 `baselineMs > previousMs * (1 + tolerance)`（首次 `previousMs: null`）与 `--compare` `candidateMs > maxAllowedMs` 语义、`--write-baseline` 拒绝 `loadGated === true` 且局部合并保留 `fullSuite` 与未跑引擎、补充精确 B1.1/B1.2 输入路径与权威取舍规则、在 `b13-verify` 加入 `check:wiring-coverage` 与 `check:baseline-line-keys`、将合并函数放 `check-flux-cli-perf-baseline.mjs` 保持 `harness-core.mjs < 500` 行，并补 `No owner-doc update required`。

- dispatch review #review-20261203-fcb13-perf-ratchet-dual-kit-plan-2-ba72bb25 to agent_ba72bb25-6aee-4ea3-8645-f34576b32338
- 2026-12-03：iteration 2，共识 pass #review-20261203-fcb13-perf-ratchet-dual-kit-plan-2-ba72bb25

  iter-1 全部 4 Blocking + 2 Advisory 逐条核实闭合，计划激活。

## Verification

- 2026-12-03：Phase 1 proof-first：`check-flux-cli-perf-baseline.test.ts`（21 tests）先红（module not found）后绿；`scripts/baselines/flux-cli-perf.json` 以 B1.2 三引擎同轮镜像 + B1.1 full-suite + B1.2 batch 真实数字落盘，`pnpm check:flux-cli-perf-baseline` 离线 exit 0；9 项 `maxAllowedMs` 与 `baselineMs * 1.05`（toFixed(2)）逐一核对零偏差。`pnpm bench:flux-cli --help` exit 0。knip NEW hits 55 条全部位于 `packages/flux-test-server/*`（此前 perf 会话遗留，早于 11-30 baseline 的注册缺口），`scripts/check-flux-cli-perf-baseline.mjs` 与 `scripts/bench/*` 零命中。
- pass b13-verify 20261203-b13 exit=0
- payload b7ad49f9f353b5479d3f973fcca253de836f02f37037b6ec46b620453de1f612 base=a183f76bd2ed68bb264a43b2c355b480b57c178d paths=["docs/backlog/flux-cli-performance-roadmap.md","docs/logs/2026/12-03.md","docs/plans/2026-12-03-fcb13-perf-ratchet-dual-kit-plan.md","package.json","scripts/__tests__/check-flux-cli-perf-baseline.test.ts","scripts/__tests__/flux-cli-perf-harness.test.ts","scripts/baselines/flux-cli-perf.json","scripts/bench/flux-cli-perf-harness.mjs","scripts/bench/lib/harness-core.mjs","scripts/check-flux-cli-perf-baseline.mjs"]
- pass b13-verify 20261203-b13-iter3 exit=0 payload=b7ad49f9f353b5479d3f973fcca253de836f02f37037b6ec46b620453de1f612

## Closure Findings

- [x] Fix: 审计 #audit-20261203-fcb13-perf-ratchet-dual-kit-plan-1-4f8a21c0 rejected（1 Blocking）——`scripts/bench/flux-cli-perf-harness.mjs` 中 `--write-baseline` 拒绝时 `finalExitCode = 4` 被后续 `finalExitCode = outcome.exitCode` 无条件覆盖，`loadGated === true` 且全绿的运行会 exit 0 违反 plan 契约「拒绝写盘并返回非零」。修复：抽出纯函数 `resolveFinalExitCode(baselineRejected, outcomeExitCode)`（`harness-core.mjs`；交付态 536 行系 prettier 全文件规范化重排所致——iter-2 审计勘正本条原「保持 500 行内」记录失实，500 行 WARN 软告警档非 700 红线错误，权威合并/ratchet 逻辑在 `check-flux-cli-perf-baseline.mjs`）并接入主流程，新增 wiring 单测（`resolveFinalExitCode(true, 0) === 4` 等四断言），47/47 单测全绿。

## Closure

- dispatch audit #audit-20261203-fcb13-perf-ratchet-dual-kit-plan-1-4f8a21c0 to agent_50ba3d85-a22f-4f2e-86f2-3f71563d772b
- 2026-12-03：iteration 1，rejected #audit-20261203-fcb13-perf-ratchet-dual-kit-plan-1-4f8a21c0（1 Blocking：`--write-baseline` 拒绝 exit 4 被 `outcome.exitCode` 覆盖；已按 `## Closure Findings` 修复）
- dispatch audit #audit-20261203-fcb13-perf-ratchet-dual-kit-plan-2-e91c47ab to agent_50ba3d85-a22f-4f2e-86f2-3f71563d772b
- 2026-12-03：iteration 2，rejected #audit-20261203-fcb13-perf-ratchet-dual-kit-plan-2-e91c47ab（1 Major：plan 记录「保持 500 行内」与交付态 536 行失实；已按审计认可补救方案 (b) 修正全部记录为真实事实）
- dispatch audit #audit-20261203-fcb13-perf-ratchet-dual-kit-plan-3-d4c7b19e to agent_50ba3d85-a22f-4f2e-86f2-3f71563d772b
- accepted #audit-20261203-fcb13-perf-ratchet-dual-kit-plan-3-d4c7b19e: B1.3 independent closure audit accepted (0 Blocking / 0 Major / 2 Minor carried; exit-code contract verified via resolveFinalExitCode wiring + 47/47 harness tests; all 5 plan records factually accurate at true 536-line prettier-reflow state; baseline numbers bit-exact vs B1.1/B1.2 raw evidence; full b13-verify chain green; knip zero B1.3 hits) payload=b7ad49f9f353b5479d3f973fcca253de836f02f37037b6ec46b620453de1f612 ownership=whole-files

## Deferred But Adjudicated

## Execution

- Executor: agent_5218a9ea-08d6-41f8-a715-466d4ec721b8
- 2026-12-03：独立执行会话，worktree `nop-chaos-flux-perf-wt`，分支 `perf/flux-cli-v2`，零 git commit。
  - Phase 1：新建 `scripts/__tests__/check-flux-cli-perf-baseline.test.ts`（21 tests，先红证明 `Cannot find module '../check-flux-cli-perf-baseline.mjs'`）；实现 `scripts/check-flux-cli-perf-baseline.mjs`（导出 `CONTROLLED_METRIC_KEYS` / `validatePerfBaseline` / `comparePerfResults` / `mergeBaselineUpdate` + `--baseline` / `--compare` CLI）；`harness-core.mjs` 最小 `--write-baseline [path]` flag 解析（489 → 494 → 最终 536 行，536 为 prettier 规范化重排 WARN 档）；`flux-cli-perf-harness.mjs` 在 results 落盘后调用 `mergeBaselineUpdate` 安全合并（拒绝 `infraFailures` / `loadGated`，exit 4）。
  - Phase 2：`scripts/baselines/flux-cli-perf.json` 落盘（mirrorScenarios 三引擎取 B1.2 同轮 `_tmp/.../2026-12-03-b1-2/mirrors/results.json`；fullSuite PW/flux 三项取 B1.1 `full-suite/summary.json`，CY/flux batch 两项取 B1.2 `batch/summary.json`；ratchetBounds 9 键 `previousMs: null` 首次登记）；`package.json` 添加 `bench:flux-cli`、`check:flux-cli-perf-baseline` 并接入 `check` 链（紧随 `check:bundle-size`）。
  - `b13-verify`：check:flux-cli-perf-baseline / check:wiring-coverage（wired）/ check:baseline-line-keys / vitest 46 tests（21 新 + 18 + 7 既有 harness）/ check:oversized-code-files / check:src-artifacts / check:windows-safe-filenames / check:active-doc-code-anchors / plan-status --check（receipt integrity PASS）全绿 exit 0。
  - roadmap B1.3 保持 `planned`（`done` 留待独立 closure audit）。
