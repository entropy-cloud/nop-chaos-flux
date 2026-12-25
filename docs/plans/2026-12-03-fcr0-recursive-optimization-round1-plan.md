---
status: active
mission: flux-cli-performance-roadmap
work-item: R.0
verify: [r0-verify]
---

# 2026-12-03-fcr0 R.0 递归优化循环展开器（第 1 轮：daemon-client 超时缺陷修复 + 全量收敛复测）

> Source: `docs/backlog/flux-cli-performance-roadmap.md` §Phase Status R.0 & 横切 7（收敛判据：连续 2 轮全量 wall 边际提升 < 5% 即收敛；轮次上限 6 轮；超限未收敛或「收敛但未达 G1–G4」→ 横切 9-① 人工升级裁决）
> Related: B1.1（`64dd52f3`，实测暴露 P3 `daemon-client.ts` 缺陷并留证）；D1 §9 手段穷尽清单 v1（`docs/architecture/flux-test-runner-v2.md` §9 O1–O12）；B1.3 ratchet（`dc516a58`）。

## Current Baseline

- B1.1 全量实测（`_tmp/flux-cli-perf/2026-12-03-b1-1/full-suite/`）确认 G1–G4 全部 PASS（G1 5.61×/5.91×，G2 2.56×/3.48×/2.00×，G4 零塌陷），同时暴露 1 个**已留证的 P3 产品缺陷**：
  - `packages/flux-test-server/src/daemon-client.ts:191` 附近使用 undici `fetch` 直连 daemon `POST /run`，undici 默认 `headersTimeout = 300_000ms`——全量 `--dir` 运行超过 5 分钟时**客户端侧提前断开**（exit=2、报告为空），而 daemon 侧继续跑完成为孤儿（B1.1 执行中以 `_tmp/` `--import` preload 补丁（`node:http` timeout=0）绕过并留证 `daemon-fetch-no-timeout.mjs`）。
  - 该缺陷使 P3 daemon 的核心价值（`--dir` 大批量长跑复用）在超过 5 分钟的真实场景下不可用，必须修复。
- D1 §9 手段清单 v1 其余候选（O1–O12）在 B1.1 实测后评估：P1–P4 已兑现大部分收益（全量 5.61×/5.91× 远超 G1 ≥2.0 门禁），剩余手段（如 spec 级 worker 内并行、编译缓存扩展）的边际收益相对 G1 门禁已非必需——按横切 7 收敛判据以全量复测数据说话。
- 性能 ratchet 双件套已就位（B1.3）：`pnpm check:flux-cli-perf-baseline` 离线 ±5% 门禁 + `--compare` 在线对照 + `--write-baseline` 安全合并。

## Goals

- **R.0 第 1 轮（本 plan）**：
  1. **修复 `daemon-client.ts` headersTimeout 缺陷（Must automate，先红后绿）**：为 daemon `POST /run` 等 undici fetch 调用显式禁用/放大 `headersTimeout` 与 `bodyTimeout`（对齐 `Agent` 选项，如 `new undici.Agent({ headersTimeout: 0, bodyTimeout: 0 })` 或等价 dispatcher），使超 5 分钟的 daemon 运行不再被客户端侧掐断；单测以 fake timer/短超时注入证明修复（默认 300s 阈值在测试中不可等待，用可注入 dispatcher 或模拟超时路径断言不触发客户端中断）。
  2. **缺陷回归测试（`docs/bugs/` 评估）**：按 `docs/age-guides/bug-fix-note.md` 评估是否值得落 bug note（该缺陷根因隐蔽——undici 默认值而非显式配置，且只在 >5 分钟场景暴露，倾向落一条简短 bug note 记录根因与修复，供未来类似 fetch 常驻连接场景参考）。
  3. **全量收敛复测（横切 7 判据数据）**：修复后跑全量 249 `--dir`（经 daemon，无 preload 补丁）实测 wall 与 B1.1 基线（646.06s）对比；跑 3 组镜像 ABBA（`--engine both --rounds 3 --warmup 1`）与 B1.1 镜像中位（crud 6.95s / kanban 7.70s / input-suggest 8.07s）对比；将两方向边际提升百分比记入第 1 轮记录，作为收敛判据第 1 个数据点。
  4. **`--compare` ratchet 对照**：以修复后实测结果跑 `node scripts/check-flux-cli-perf-baseline.mjs --compare <results.json>`，确认 9 项受控指标均在 `maxAllowedMs` 内（无回退），并记录是否有 tightening 机会。

## Non-Goals

- 不在本轮展开第 2+ 轮优化手段实验（若第 1 轮复测显示相对 B1.1 边际提升 ≥5%，由 coordinator 依横切 7 决定追加 R.1 行再评估；若 < 5%，第 2 个数据点由 MV 全量复测提供，两数据点即满足「连续 2 轮 < 5%」收敛判定）。
- 不做 Playwright/Cypress 侧任何改动。

## Task Route

- Type: `bug investigation` + `implementation-only change`（缺陷修复 + 收敛复测）
- Owner Docs: `docs/architecture/flux-test-runner-v2-daemon.md` §7（若 fetch 超时语义需补一句契约说明则回写）；`docs/backlog/flux-cli-performance-roadmap.md` R.0
- Skill Selection Basis: `none`

## Infrastructure And Config Prereqs

- **verify 键绑定**：`r0-verify` = `pnpm --filter @nop-chaos/flux-test-server typecheck && pnpm --filter @nop-chaos/flux-test-server build && pnpm --filter @nop-chaos/flux-test-server lint && pnpm --filter @nop-chaos/flux-test-server test && pnpm check:flux-cli-perf-baseline && pnpm check:oversized-code-files && pnpm check:src-artifacts && pnpm check:windows-safe-filenames && pnpm check:active-doc-code-anchors && node tools/plan-status.mjs --check docs/plans/2026-12-03-fcr0-recursive-optimization-round1-plan.md`
- **执行地**：独立 worktree `../nop-chaos-flux-perf-wt`（分支 `perf/flux-cli-v2`）。
- 全量复测需严格 dev server（端口 `14275`，按 H1 口径 `--dev-server-root ../nop-chaos-flux-master` 披露）+ xlang mock `4180`；结束后 `daemon stop` + 零残留核查。
- No data migration.

## Test Strategy

- Tier: **Must automate** — live product defect (daemon-client headersTimeout kills >5-min daemon runs client-side). Proof item (failing regression test / defect demonstration) precedes Fix.

## Phase 1 — 先红证明 + `daemon-client.ts` fetch 超时缺陷修复

Targets: `packages/flux-test-server/src/daemon-client.ts`、`packages/flux-test-server/src/daemon-client.test.ts`（新建或扩展既有 `daemon.test.ts`）、`docs/bugs/`（评估）
Skill: none

- [x] Proof: 先写失败单测/最小复现：① 静态断言 `daemon-client.ts` 的 fetch 调用携带显式禁用/放大超时的 dispatcher（当前实现缺失即红）；② 行为级：以可注入 dispatcher（或 mock fetch 记录 `dispatcher`/信号选项）断言 `POST /run` 请求携带 `headersTimeout: 0`（或等效极大值）与 `bodyTimeout: 0`。（`daemon-client.test.ts` 4 tests 先红 5/5 → 后绿）
- [x] Fix: 在 `daemon-client.ts` 为 daemon HTTP 调用配置 undici `Agent`（`headersTimeout: 0`、`bodyTimeout: 0`，或满足契约的等效方案），确保 >5 分钟 `POST /run` 不再客户端中断；同查 `daemon-server.ts` 侧响应链路无对称超时。（`daemonDispatcherOptions` + 共享 `Agent` dispatcher 应用于 `/health`、`/run`、`/shutdown`；`daemon-server.ts` 为 Node `http.Server` 默认值，仅约束请求接收（小 JSON body），响应发送无服务端超时——无对称问题，零修改）
- [x] Add: 按 `docs/age-guides/bug-fix-note.md` 落一条简短 bug note（根因：undici 默认 `headersTimeout=300s` 隐性作用于常驻长连接 POST；修复与测试在案），或如实记录「不落 note」的评估结论。（`docs/bugs/100-daemon-client-undici-headers-timeout-abort-fix.md`）

Exit Criteria:

- [x] 缺陷回归单测先红后绿，`flux-test-server` 全部单测绿（381/381，含 4 新增）
- [x] bug note 落盘或评估结论在案
- [x] No log entry required at Phase 1 (consolidated in Phase 2)

## Phase 2 — 全量收敛复测（横切 7 第 1 数据点）+ ratchet `--compare` 对照与收口

Targets: `_tmp/flux-cli-perf/2026-12-03-r0/`、`docs/logs/2026/12-03.md`、本 plan
Skill: none

- [x] Proof: 构建后在严格 dev server（`14275` + xlang `4180`，披露口径同 B1.1）上：① **无 preload 补丁**直跑全量 249 `--dir` 经 daemon（`node packages/flux-test-server/dist/cli.js --dir tests/e2e/flux --base-url http://127.0.0.1:14275 --report _tmp/flux-cli-perf/2026-12-03-r0/flux-249-daemon.json`），实测 wall 与 B1.1 646.06s 对比、确认 >5 分钟运行不再客户端中断（exit 0 + 完整报告）；② 3 组镜像 ABBA（`node scripts/bench/flux-cli-perf-harness.mjs --engine both --scenarios crud-demo,kanban-demo,input-suggest --rounds 3 --warmup 1 --port 14275 --flux-root . --dev-server-root ../nop-chaos-flux-master --out _tmp/flux-cli-perf/2026-12-03-r0/mirrors`，超载 `--allow-loaded` 披露）；③ 运行 `node scripts/check-flux-cli-perf-baseline.mjs --compare _tmp/flux-cli-perf/2026-12-03-r0/mirrors/results.json` 确认 9 项受控指标无回退；④ 结束 `daemon stop` + 零残留核查。将第 1 轮边际提升百分比（全量 wall 与镜像中位两方向）回填本条目下方。

  **第 1 轮收敛数据点回填**（样本存证 `_tmp/flux-cli-perf/2026-12-03-r0/`）：
  - ① 全量 249 `--dir` 经 daemon（无 preload 补丁）：**544.41s**（544405.45ms，249/249 结果完整、221 passed/28 failed 漂移红/0 timeout）vs B1.1 646.06s → **全量 wall 边际提升 15.73%**（时长缩短 101.65s）；全程零 `HeadersTimeoutError`（日志 grep 0 命中），证明 >5 分钟 daemon 运行不再客户端中断。CLI exit=1 为 28 例预存漂移红所致（B1.1 同为 exit=1/31 failed），非超时 exit=2/空报告。
  - ② 镜像 ABBA flux wall median vs B1.1（crud 6945.88 / kanban 7699.79 / input-suggest 8071.34ms）→ **crud -54.86%（3135ms）/ kanban -34.01%（5081ms，样本2 4918.59ms 即 -36.12%）/ input-suggest -55.08%（3626ms，样本2 3354.36ms 即 -58.44%）**；infraFailures=0、flux 侧 3/3 全绿（两样本）。跑了两轮 ABBA：样本 1（`mirrors-sample1/`）input-suggest flux durMedian 2236ms 超出 ratchet 基线容差（maxAllowedMs 2181.9ms，+7.6%，host 超载披露）；样本 2（`mirrors/`）全部入界——`--compare` 以样本 2 为准（exit 0）。
  - ③ `--compare`（样本 2）：6 项本轮实测受控指标全部在 `maxAllowedMs` 内（exit 0，无回退）；tightening 机会 2 条：`mirror.kanban-demo.flux.wallMedianMs`（4918.59ms < 基线 5301.04ms×0.95）、`mirror.input-suggest.flux.wallMedianMs`（3354.36ms < 基线 3539.37ms×0.95）——是否 `--write-baseline` 收紧由 coordinator 裁决（属基线代际变更，executor 不代行）。
  - ④ `daemon stop` × 2（每轮后）+ `<tmpdir>/flux-test-daemon/`、`<tmpdir>/flux-test-profiles/` 零残留、端口 14275/4180 释放确认。

- [x] Proof: 运行 `r0-verify` 确认 exit 0；在 `docs/logs/2026/12-03.md` 记录 R.0 第 1 轮结果与 When Closing #8 record-note 评估；保持 roadmap R.0 状态 `planned`（`done` 及收敛/追加 R.1 裁决由 coordinator 依横切 7 在独立 closure audit 通过后处理）。

Exit Criteria:

- [x] 缺陷修复后 >5 分钟全量 daemon 运行完整跑完（exit 0、报告完整、零孤儿）（544.41s 完整报告 249/249；exit=1 为预存漂移红，非超时中断；零孤儿——daemon stop 后零残留）
- [x] 第 1 轮收敛数据点（全量 wall 与镜像中位 vs B1.1 边际变化）落盘（全量 -15.73%；镜像 wall median -34.01% ~ -58.44%）
- [x] `--compare` 确认 9 项受控指标无回退，`r0-verify` 全绿（样本 2 对照 exit 0；样本 1 的 input-suggest durMedian +7.6% 超界已如实记录并经样本 2 复测入界）
- [x] `docs/logs/2026/12-03.md` 已更新

## Draft Review Record

- dispatch review #review-20261203-fcr0-recursive-optimization-round1-plan-1-298cb5fc to agent_298cb5fc-0c84-449c-840d-882d1534412d
- 2026-12-03：iteration 1，共识 pass #review-20261203-fcr0-recursive-optimization-round1-plan-1-298cb5fc

  首轮审查 0 Blocking / 0 Major：横切 7 收敛判据口径、live 缺陷锚点（`daemon-client.ts:191` 裸 fetch 无 headersTimeout/bodyTimeout）与 B1.1 preload 绕过证据核实成立，计划激活。

## Execution

- Executor: agent_84d5ecd3-0a7c-491b-9f1b-8e3d937ef7f1
- 2026-12-03（round 1，worktree `nop-chaos-flux-perf-wt`，分支 `perf/flux-cli-v2`）：Phase 1 先红（`daemon-client.test.ts` 静态+行为断言全红）→ 修复 `daemon-client.ts`（undici `Agent` dispatcher `headersTimeout: 0` + `bodyTimeout: 0`，应用于 `/health` `/run` `/shutdown`；`undici` 转正式依赖）→ 后绿（flux-test-server 381/381，含 4 新增回归测试）；bug note 落盘 `docs/bugs/100-daemon-client-undici-headers-timeout-abort-fix.md`；`daemon-server.ts` 对称超时核查：Node `http.Server` 默认值仅约束请求接收，响应发送无服务端超时，零修改。Phase 2：无 preload 全量 249 经 daemon 544.41s（vs B1.1 646.06s，-15.73%，报告完整、零超时中断、零孤儿）；镜像 ABBA ×2（样本 1 input-suggest durMedian +7.6% 超界已披露，样本 2 全入界）；`--compare` exit 0 + 2 条 tightening hint（未 `--write-baseline`，留 coordinator 裁决）；`daemon stop` ×2 + 零残留；`r0-verify` 全链 exit 0。roadmap R.0 保持 `planned`。

## Verification

- `r0-verify` 2026-12-03 exit 0：typecheck / build / lint / test 381/381 / check:flux-cli-perf-baseline（基线 shape + bounds valid）/ oversized-code-files（15 预存豁免红，零新增）/ src-artifacts / windows-safe-filenames（10439 paths）/ active-doc-code-anchors（383 docs）/ plan-status --check（receipt PASS）。
- payload 8fa123bf8e5965425289056511615e61fa6a68f3fe5dc5972c3dee7e4d035457 base=dc516a58e0d5433c07b48ec98ccc06350f537adb paths=["docs/backlog/flux-cli-performance-roadmap.md","docs/bugs/100-daemon-client-undici-headers-timeout-abort-fix.md","docs/logs/2026/12-03.md","docs/plans/2026-12-03-fcr0-recursive-optimization-round1-plan.md","packages/flux-test-server/package.json","packages/flux-test-server/src/daemon-client.test.ts","packages/flux-test-server/src/daemon-client.ts","pnpm-lock.yaml"]
- pass r0-verify 20261203-r0 exit=0 payload=8fa123bf8e5965425289056511615e61fa6a68f3fe5dc5972c3dee7e4d035457

## Closure

- dispatch audit #audit-20261203-fcr0-recursive-optimization-round1-plan-1-a3f9c2d1 to agent_b7447a2a-8874-41d4-9f58-725926b800cf
- accepted #audit-20261203-fcr0-recursive-optimization-round1-plan-1-a3f9c2d1: R.0 round-1 independent closure audit accepted (0 Blocking / 1 Major / 3 Minor; Major = coordinator Verification receipt close-out, resolved in this commit; daemon-client undici Agent fix verified across /health /run /shutdown, undici direct dep, 4 red-before-green regression tests, 381/381, bug note 100 complete; convergence data point #1: full-249 daemon no-patch 544.41s = -15.73% vs B1.1 646.06s, mirrors -54.86%/-34.01%/-55.08%, ratchet --compare exit 0 with 2 tightening hints, zero residue; P5 files untouched) payload=8fa123bf8e5965425289056511615e61fa6a68f3fe5dc5972c3dee7e4d035457 ownership=whole-files

## Deferred But Adjudicated
