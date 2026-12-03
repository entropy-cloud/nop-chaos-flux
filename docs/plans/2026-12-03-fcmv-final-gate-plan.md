---
status: active
mission: flux-cli-performance-roadmap
work-item: MV
verify: [mv-verify]
---

# 2026-12-03-fcmv MV 终局门禁（双基线全量实测对账 + 「全面超越」逐条核对）

> Source: `docs/backlog/flux-cli-performance-roadmap.md` §Phase Status MV & 横切 3（G1–G4 唯一可判定口径）& 横切 9-③（防降维自查门禁化）
> Related: B1.1（`64dd52f3`）、B1.2（`a183f76b`）、B1.3（`dc516a58`）、R.0（`7a4b903c`，全量 544.41s）。

## Current Baseline

- 双基线门禁已在 B1.1/B1.2 全部 PASS：G1 对 Playwright **5.61×/5.91×**（203 冻结样本 vs Flux 249 全集/143 匹配子集）、对 Cypress 3-spec 批量 **7.40×**；G2 镜像 median 全组 ≥1.0（对 PW 2.56×/3.48×/2.00×，对 CY 5.37×/4.81×/3.19×）；G3 p95 全组 ≥0.8；G4 零塌陷。
- R.0 第 1 轮（`7a4b903c`）修复 daemon-client headersTimeout 缺陷后全量复测 **544.41s（较 B1.1 646.06s -15.73%）**——此为横切 7 收敛判据的**第 1 数据点**（提升 ≥5%）。
- 收敛第 2 数据点尚未采集：需 MV 终局全量复测相对 544.41s 的边际变化（< 5% 即与第 1 点合成「连续 2 轮 < 5%」收敛；≥ 5% 则依横切 7 触发升级裁决——实测前瞻：R.0 第 1 轮提升源于缺陷修复而非新优化手段，第 2 点预计 < 5%）。
- B1.1 执行期发现的 `daemon-client` 缺陷已由 R.0 修复并交付（bug 100）。

## Goals

- **MV 终局门禁报告 `docs/testing/2026-12-03-mv-final-gate-report.md`**，逐条对账并给出最终判定：
  1. **收敛判定（横切 7）**：终局全量 249 复测 wall 相对 R.0 544.41s 的边际变化——< 5% 即收敛成立（两数据点：646.06→544.41 为缺陷修复带来的第 1 点，544.41→终局为第 2 点）；≥ 5% 则如实记录并按横切 7 触发升级裁决（不得静默降维）。
  2. **G1 全量 wall（对 Playwright 与 Cypress）**：以终局 Flux 全量 wall 重算 G1（对 PW 203：终局/646.06 口径与终局新测口径均如实呈报；对 CY 3-spec batch 沿用 B1.2 并标注测量窗口）。
  3. **G2 / G3 / G4 镜像终局复测**：`--engine all --rounds 3 --warmup 1` 三引擎同轮重跑 3 组镜像，重算对 PW 与对 CY 的 median/p95 倍速与塌陷检查（防降维自查：直接核对 G1–G4 公式本体，不以任何代理指标替代）。
  4. **R.0 缺陷修复回归确认**：终局全量与镜像跑全程零 `HeadersTimeoutError`、零孤儿 profile。
  5. **「全面超越」目标词逐条核对**（横切 9-③ 防降维自查）：对 Playwright G1 ≥2×（B1.1 实测 5.61×/5.91×）、对 Cypress G1 ≥2×（B1.2 实测 7.40×）、G2 全组 ≥1.0、G3 全组 ≥0.8、G4 零塌陷——**逐条 PASS/FAIL 如实呈现，未达项不得以均值掩盖**；性能以外维度（功能差距）按横切 4 声明不在本路线图。
  6. **性能 ratchet 基线更新（B1.3 机制首次实测行使）**：若终局镜像实测相对 B1.3 基线收紧 >5%（R.0 数据已示 kanban/input-suggest 2 条 tightening hint），经 `--write-baseline` 安全合并更新 `scripts/baselines/flux-cli-perf.json`（`previousMs` 滚动、`fullSuite` 保留），使 ratchet 门禁基线反映真实当前性能。
- `docs/logs/2026/12-03.md` MV 条目（含 When Closing #8 record-note 评估）与 roadmap MV 状态流转。

## Non-Goals

- 不做任何新的性能优化实验（收敛不足 5% 或有残余热点 → 依横切 7 记录并升级人工裁决，不在 MV 内自行追加轮次）。
- 不修改 `packages/flux-test-server` / `packages/flux-test-driver` 产品代码。

## Task Route

- Type: `verification or audit work`（终局全量复测 + G1–G4 与收敛双对账 + ratchet 基线行使）
- Owner Docs: `docs/backlog/flux-cli-performance-roadmap.md`（横切 3 / 7 / 9-③ / MV）
- Skill Selection Basis: `none`

## Infrastructure And Config Prereqs

- **前置**：R.0 已交付（`7a4b903c`）；构建最新 `@nop-chaos/flux-test-driver` 与 `@nop-chaos/flux-test-server`。
- **verify 键绑定**：`mv-verify` = `pnpm check:flux-cli-perf-baseline && pnpm check:docs-garbled && pnpm check:active-doc-code-anchors && pnpm check:windows-safe-filenames && node tools/plan-status.mjs --check docs/plans/2026-12-03-fcmv-final-gate-plan.md`
- **执行地**：独立 worktree `../nop-chaos-flux-perf-wt`（分支 `perf/flux-cli-v2`）。
- 终局复测后 `daemon stop` + `<tmpdir>/flux-test-profiles/`、`flux-test-daemon/` 零残留 + 端口释放核查。
- No data migration.

## Test Strategy

- Tier: **Not applicable** — final gate measurement & verdict report producing zero product-code changes; verified via harness JSON reports, independent recomputation, `--compare` ratchet, and `mv-verify`.

## Phase 1 — 终局全量复测（收敛第 2 数据点）+ 三引擎镜像 ABBA 终局复测

Targets: `_tmp/flux-cli-perf/2026-12-03-mv/`
Skill: none

- [x] Proof: 构建后：① 全量 249 `--dir` 经 daemon 直跑（`node packages/flux-test-server/dist/cli.js --dir tests/e2e/flux --base-url http://127.0.0.1:14275 --report _tmp/flux-cli-perf/2026-12-03-mv/flux-249-final.json`，严格 dev server `14275` + xlang `4180`，披露口径同前），实测 wall 相对 R.0 544.41s 计算边际变化（收敛第 2 数据点）；② 三引擎镜像终局复测 `node scripts/bench/flux-cli-perf-harness.mjs --engine all --scenarios crud-demo,kanban-demo,input-suggest --rounds 3 --warmup 1 --port 14275 --flux-root . --dev-server-root ../nop-chaos-flux-master --cypress-harness ../nop-chaos-flux-cypress-harness --out _tmp/flux-cli-perf/2026-12-03-mv/mirrors`（超载 `--allow-loaded` 披露），`infraFailures=0` 且等价性对齐 H1 母本语义；③ 结束 `daemon stop` + 零残留 + 端口释放核查。（终局 wall 497.21s，边际 -8.67% ≥5% ⇒ 升级裁决如实记录；`infraFailures=0`；等价性 crud cy 18/0、input-suggest cy 9/0、kanban cy 18/3 vs flux 3/3 对齐 H1。）

Exit Criteria:

- [x] 终局全量 wall 与镜像三引擎 ABBA 数据落盘，`infraFailures=0`，等价性对齐母本语义
- [x] 零孤儿 profile、端口释放
- [x] No log entry required at Phase 1 (consolidated in Phase 2)

## Phase 2 — MV 终局门禁报告（G1–G4 + 收敛 + 逐条核对）与 ratchet 基线行使

Targets: `docs/testing/2026-12-03-mv-final-gate-report.md`、`scripts/baselines/flux-cli-perf.json`（如触发收紧）、`docs/logs/2026/12-03.md`、本 plan
Skill: none

- [x] Proof: 编写 `docs/testing/2026-12-03-mv-final-gate-report.md`：① 横切 7 收敛判定（第 2 数据点 vs 544.41s 边际变化，<5% 收敛成立 / ≥5% 升级裁决如实记录）；② G1（对 PW 终局重算 + 对 CY 沿用 B1.2 标注窗口）、G2/G3/G4 终局三引擎重算逐组表格；③ R.0 缺陷回归确认（零 HeadersTimeoutError、零孤儿）；④ 横切 9-③「全面超越」逐条核对表（对 PW / 对 CY 分列，PASS/FAIL 逐条，未达项如实保留）；⑤ 全部环境与诚实披露。（终局 -8.67% ≥5% ⇒ 未收敛、升级裁决如实升级；G1–G4 双基线 8 项全 PASS。）
- [x] Proof: 若终局镜像实测相对 B1.3 基线收紧 >5%，经 harness `--write-baseline` 安全合并更新 `scripts/baselines/flux-cli-perf.json`（`previousMs` 滚动、`fullSuite` 保留）并记录；运行 `node scripts/check-flux-cli-perf-baseline.mjs --compare _tmp/flux-cli-perf/2026-12-03-mv/mirrors/results.json` 确认无回退。（**行使未完成、已回退**：`--compare` exit 0 无回退 + 3 条 tightening 机会；两次 `--write-baseline` 合并均因 `mergeBaselineUpdate` 缺回退防护写入离线必红代际，基线经 `git checkout` 完整恢复至 B1.3 代际，终态 `pnpm check:flux-cli-perf-baseline` exit 0；详见报告 §6。）
- [x] Add: `docs/logs/2026/12-03.md` 追加 MV 条目与 When Closing #8 record-note 评估；运行 `mv-verify` 确认 exit 0；保持 roadmap MV 状态 `planned`（`done` 留待独立 closure audit 通过后翻写）。

Exit Criteria:

- [x] `docs/testing/2026-12-03-mv-final-gate-report.md` 落盘，横切 3 G1–G4 与横切 7 收敛全部有终局实测证据，逐条核对无代理指标替代
- [x] ratchet `--compare` 无回退（收紧则基线已安全行使更新）（终态：`--compare` exit 0 无回退；write-baseline 行使未安全落地、基线回退并留 coordinator 裁决，见报告 §6）
- [x] `mv-verify` 全绿，`docs/logs/2026/12-03.md` 已更新
- [x] No owner-doc update required

## Draft Review Record

- dispatch review #review-20261203-fcmv-final-gate-plan-1-1f4ceaf1 to agent_1f4ceaf1-51a0-4f2a-9d70-fc94f34d365e
- 2026-12-03：iteration 1，共识 pass #review-20261203-fcmv-final-gate-plan-1-1f4ceaf1

  首轮审查 0 Blocking / 0 Major：横切 3 G1–G4 唯一口径、横切 7 收敛双数据点（#1 = R.0 544.41s 缺陷修复收益 ≥5%，#2 = MV 终局复测； operative 规则核实无误）、横切 9-③ 防降维逐条核对、横切 4 性能单维声明与 `mv-verify` 全部核实通过，计划激活。措辞 nit（「连续 2 轮 <5%」标注为 cosmetic，不改变 operative 规则）。

## Verification

- payload a0d86bd02a712deba23d382b1fab17fbfeed0ce363c7d8252ecde1a4b2b69948 base=7a4b903cc9a17c0f74a107e2c1f40798f629c583 paths=["docs/backlog/flux-cli-performance-roadmap.md","docs/logs/2026/12-03.md","docs/plans/2026-12-03-fcmv-final-gate-plan.md","docs/testing/2026-12-03-mv-final-gate-report.md"]
- pass mv-verify 20261203-mv exit=0 payload=a0d86bd02a712deba23d382b1fab17fbfeed0ce363c7d8252ecde1a4b2b69948

## Closure

- dispatch audit #audit-20261203-fcmv-final-gate-plan-1-c33c1556 to agent_4f3e8428-49d3-4f32-9604-7750bc8a1056
- accepted #audit-20261203-fcmv-final-gate-plan-1-c33c1556: MV independent closure audit accepted (0 Blocking / 0 Major / 3 Minor; convergence point #2 -8.67% vs R.0 544.41s honestly recorded as NOT converged with escalation to coordinator; final G1-G4 8/8 PASS independently recomputed — G1 7.2854x final basis vs PW + 7.3982x vs CY, G2/G3 all >= thresholds, G4 zero collapse; R.0 regression zero HeadersTimeoutError + zero orphans; ratchet merge-guard defect verified in code and baseline restored to committed B1.3 generation, deferred to MG; zero product-code changes; mv-verify exit 0) payload=a0d86bd02a712deba23d382b1fab17fbfeed0ce363c7d8252ecde1a4b2b69948 ownership=whole-files

## Execution

- Executor: agent_ee65d0c9-1889-4183-a164-a980a54254af
- 2026-12-03：Phase 1+2 执行完毕（独立 worktree `nop-chaos-flux-perf-wt`，分支 `perf/flux-cli-v2`，零产品代码修改、未 commit）。终局全量 249 wall **497.21s**（边际 -8.67% vs R.0 544.41s，≥5% ⇒ 横切 7 未收敛、升级裁决如实升级 coordinator）；三引擎镜像终局 `infraFailures=0`、等价性对齐 H1（kanban cy/pw 18/3 预期漂移红 vs flux 3/3）；G1–G4 双基线 8 项全 PASS（报告 `docs/testing/2026-12-03-mv-final-gate-report.md`）；零 HeadersTimeoutError、零孤儿、端口释放。ratchet：`--compare` exit 0 无回退 + 3 条 tightening 机会（crud dur / kanban wall / input-suggest wall）；`--write-baseline` 依 plan 触发行使（双重实测已披露）但两次合并均写入离线必红代际——根因为 `mergeBaselineUpdate` 缺「candidate > previousMs×1.05 拒绝合并」防护（新缺陷观察，超 MV 允许文件清单不修，留 coordinator/ratchet 补丁轮登记）；基线已 `git checkout` 完整恢复 B1.3 代际，终态门禁 exit 0。roadmap MV 保持 `planned`，closure 留独立 audit。

## Deferred But Adjudicated
