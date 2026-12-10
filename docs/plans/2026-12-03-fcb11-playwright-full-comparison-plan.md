---
status: active
mission: flux-cli-performance-roadmap
work-item: B1.1
verify: [b11-verify]
---

# 2026-12-03-fcb11 B1.1 Playwright 全量对照（203 冻结样本全量 wall + 镜像组 ABBA）

> Source: `docs/backlog/flux-cli-performance-roadmap.md` §Phase Status B1.1（依赖 P1/P2/P3/P4，均已落地 `perf/flux-cli-v2`）
> Related: 横切 3（G1–G4 实证定义与采样协议）；H1（`cc28eddf0`）；P1（`a59b98b3`）；P2（`cc5c3037`）；P3（`cdea1cf1`）；P4。

## Current Baseline

- P1–P4 全部优化已落地 `perf/flux-cli-v2`：P2 负向等待快路径 + `centerOf` + 自适应退避、P1 并发 worker 池（缺省 4 workers，LPT + 并行预打包）、P3 执行型常驻 daemon + metafile 缓存 + profile 防泄漏、P4 per-spec `BrowserContext` + 剪贴板虚拟化 + `frameId` 下载路由 + T1–T6 真机隔离矩阵。
- 冻结样本 manifest `scripts/baselines/flux-cli-perf-samples.json` 登记旧 Playwright 冻结样本 **203 个**（worktree `../nop-chaos-flux-pw-baseline` @ `72f5bb025`）与新 Flux 样本 **249 个**（`tests/e2e/flux/*.flux-spec.ts`）。
- 尚无 P1–P4 全量合体后的 **Playwright 203 全量 wall** 与 **3 组镜像 ABBA（热 daemon + P2 + P4）** 实测对账报告。

## Goals

- 产出实证报告 `docs/testing/2026-12-03-b1-1-playwright-full-comparison.md` 与原始证据 `_tmp/flux-cli-perf/2026-12-03-b1-1/`，按横切 3 G1–G4 逐项对账：
  1. **镜像场景组（G2 / G3 / G4）**：使用 `scripts/bench/flux-cli-perf-harness.mjs --engine both --scenarios crud-demo,kanban-demo,input-suggest --rounds 3 --warmup 1`（warmup 1 + 3 轮 ABBA；Flux v2 缺省启用 P3 daemon 复用 + P2 断言快路径 + P4 隔离，vs Playwright `1.63.0` `channel="chrome"` `workers=2`），逐组采集 `wall` 与 `dur` 的 median / p95 与 `PW/flux` 倍速。
  2. **203 冻结样本全量 wall（G1）**：
     - 在同一宿主机、同一 Chrome `158.0.8127.38`、同一严格 dev server + xlang mock 条件下，实测：
       - **Playwright 203 冻结样本全量 wall**（`../nop-chaos-flux-pw-baseline`，`--retries=0`，`channel="chrome"`，`workers=2` 冻结配置，漂移红按 B1 口径记为有效结果）；
       - **Flux v2 全量 249 样本 wall**（缺省并发 `workers=4` + P1–P4）以及 **与 Playwright 203 同名对应的精确子集全量 wall**（同规模 apples-to-apples 对账，同时披露 249 全量 wall）；
     - 计算 G1 倍速 `B(wall) / S(wall)`（同时呈报 203 对 203 精确口径与 203 对 249 保守口径），诚实判定是否达标 `≥ 2.0×`。
  3. **完整环境与诚实披露**：机型/OS/Chrome 版本/并发度/端口/`--dev-server-root`（若 `static-seeding.ts` 仍在 master 未落库）/宿主机负载采样（超限传 `--allow-loaded` 并披露 `loadSamples`）全部落盘 `env.json` 与报告正文。

## Non-Goals

- 不修改 `packages/flux-test-server` 或 `packages/flux-test-driver` 产品代码（若实测暴露未达标热点，留待 R.0 递归优化轮次处理）。
- 不跑 Cypress（归 B1.2）；不接 ratchet 门禁（归 B1.3）。

## Task Route

- Type: `verification or audit work`（Playwright 203 全量 + 镜像组 ABBA 实测对账）
- Owner Docs: `docs/backlog/flux-cli-performance-roadmap.md`（横切 3 / B1.1）
- Skill Selection Basis: `none`

## Infrastructure And Config Prereqs

- **前置**：P4 提交落地后执行（确保构建产物包含 P1–P4 完整实现）。
- **verify 键绑定**：`b11-verify` = `pnpm check:docs-garbled && pnpm check:active-doc-code-anchors && pnpm check:windows-safe-filenames && node tools/plan-status.mjs --check docs/plans/2026-12-03-fcb11-playwright-full-comparison-plan.md`
- **执行地**：独立 worktree `../nop-chaos-flux-perf-wt`（分支 `perf/flux-cli-v2`）。
- Dev server：专用端口 `14275`（严格校验标志）+ xlang mock 端口 `4180`（复用已有或启动后 `finally` 清理）；测试结束停止 daemon 并确认 `<tmpdir>/flux-test-profiles/` 零残留。
- No data migration.

## Test Strategy

- Tier: **Not applicable** — live benchmark measurement & evidence report producing zero product-code changes; verified programmatically via harness JSON reports, independent R-7 recomputation, and `b11-verify`.

## Phase 1 — 镜像场景组 3 轮 ABBA 实测（G2 / G3 / G4）

Targets: `_tmp/flux-cli-perf/2026-12-03-b1-1/mirrors/`、`docs/testing/2026-12-03-b1-1-playwright-full-comparison.md`
Skill: none

- [x] Proof: 构建 `@nop-chaos/flux-test-driver` 与 `@nop-chaos/flux-test-server` 后，运行 `node scripts/bench/flux-cli-perf-harness.mjs --engine both --scenarios crud-demo,kanban-demo,input-suggest --rounds 3 --warmup 1 --port 14275 --flux-root . --dev-server-root ../nop-chaos-flux-master --out _tmp/flux-cli-perf/2026-12-03-b1-1/mirrors`（负载超 0.7/核时加 `--allow-loaded` 并披露），确认 `infraFailures=0`，落盘 `results.json` 与 `env.json`；执行完毕后调用 `flux-test daemon stop` 确认零残留。

Exit Criteria:

- [x] 3 组镜像 ABBA 实测数据落盘且 `infraFailures=0`
- [x] No log entry required at Phase 1 (consolidated in Phase 2)

## Phase 2 — Playwright 203 冻结样本全量 vs Flux v2 全量 wall 实测（G1）与报告落盘

Targets: `_tmp/flux-cli-perf/2026-12-03-b1-1/full-suite/`、`docs/testing/2026-12-03-b1-1-playwright-full-comparison.md`、`docs/logs/2026/12-03.md`、本 plan
Skill: none

- [x] Proof: 在同一严格 dev server（端口 `14275`）+ xlang mock（端口 `4180`）下实测全量 wall 并落盘 `_tmp/flux-cli-perf/2026-12-03-b1-1/full-suite/summary.json`：① Playwright 203 冻结样本全量（`../nop-chaos-flux-pw-baseline`，`channel="chrome"`，`--retries=0`，记录 wall、passed/failed/skipped 及总时长）；② Flux v2 全量 249 spec（`--dir tests/e2e/flux`，缺省 `workers=4`）与 203 同名匹配子集 wall（从同一套 CLI 实测或单独实测 203 子集，如实区分两种口径）；全程清理 dev server 与 daemon。
- [x] Add: 编写 `docs/testing/2026-12-03-b1-1-playwright-full-comparison.md`，逐项对账横切 3 G1–G4 公式、汇总 env 元数据与诚实披露、明确标注任何未达项或风险供 B1.3 / R.0 消费；在 `docs/logs/2026/12-03.md` 追加 B1.1 实测条目与 When Closing #8 record-note 评估；运行 `b11-verify` 确认 exit 0（roadmap B1.1 保持 `planned`，`done` 留待独立 closure audit 后翻写）。

Exit Criteria:

- [x] `docs/testing/2026-12-03-b1-1-playwright-full-comparison.md` 落盘，G1–G4 全部有原始 JSON 证据可复算
- [x] `b11-verify` 全绿，`docs/logs/2026/12-03.md` 已更新

## Execution

- Executor: agent_1be63f09-42d1-4ea2-a14e-7e9ab1b85125
- 2026-12-03：Phase 1 + Phase 2 实测完成，报告 `docs/testing/2026-12-03-b1-1-playwright-full-comparison.md` 落盘，G1–G4 全部达标（详见报告 §4）。诚实披露：宿主负载全程超 0.7/核门限（`--allow-loaded`）；Playwright 203 全量以 3 顺序分片执行（workers=2 冻结配置不变，203/203 文件 1795/1795 用例零重漏）；实测暴露 P3 `daemon-client.ts` undici `headersTimeout=300s` 缺陷（>5 分钟 daemon 运行客户端假死），本轮以 `_tmp/` preload 补丁绕过、不改产品代码，已留 R.0。

## Draft Review Record

- dispatch review #review-20261203-fcb11-playwright-full-comparison-plan-1-d112daa6 to agent_d112daa6-f035-4236-9746-3df47e3f01e5
- 2026-12-03：iteration 1，共识 pass #review-20261203-fcb11-playwright-full-comparison-plan-1-d112daa6

  首轮审查 0 Blocking / 0 Major：B1.1 与横切 3 G1–G4 口径、203 冻结样本 vs 249/203 对账、ABBA 镜像协议、诚实披露与 `b11-verify` 全部核实通过，计划激活。

## Verification

- payload bd6dc16ae6758dfade2ed2f6c3649b38be95357606d0bd8139486ef3f2879ce8 base=b25a98ce37f8d0ac860d4bf87e7988bd4e242e90 paths=["docs/backlog/flux-cli-performance-roadmap.md","docs/logs/2026/12-03.md","docs/plans/2026-12-03-fcb11-playwright-full-comparison-plan.md","docs/testing/2026-12-03-b1-1-playwright-full-comparison.md"]
- pass b11-verify 20261203-b11 exit=0 payload=bd6dc16ae6758dfade2ed2f6c3649b38be95357606d0bd8139486ef3f2879ce8

## Closure

- dispatch audit #audit-20261203-fcb11-playwright-full-comparison-plan-1-7c4a19e2 to agent_c09306f8-66a7-4377-9e20-2e3fe75acfa6
- accepted #audit-20261203-fcb11-playwright-full-comparison-plan-1-7c4a19e2: B1.1 independent closure audit accepted (0 Blocking / 0 Major / 3 Minor; all G1-G4 independently recomputed and matched exactly — G1 5.6069x conservative + 5.9101x matched both >= 2.0, G2 2.5609/3.4771/1.9967 all >= 1.0, G3 lowest 0.9783 >= 0.8, G4 zero collapse; PW sharding + load + dev-server-root + drift-red disclosures verified; b11-verify exit 0) payload=bd6dc16ae6758dfade2ed2f6c3649b38be95357606d0bd8139486ef3f2879ce8 ownership=whole-files

## Deferred But Adjudicated
