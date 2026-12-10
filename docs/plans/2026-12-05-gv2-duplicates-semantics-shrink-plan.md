---
status: active
mission: architecture-governance
work-item: GV-2
verify: [gv2-duplicates-gate, gv2-gate-tests, plan-status-smoke, full-check]
---

# 2026-12-05-gv2-duplicates-semantics-and-shrink duplicates 门禁语义裁决 + 计数基线收缩

> Source: `docs/backlog/architecture-governance-roadmap.md` GV-2（终态定义第 2 条 + Phase Details）；事实源 `docs/plans/2026-12-05-post-mmr-governance-cleanup-plan.md` P2-2、`docs/analysis/2026-11-05-full-repo-deep-audit.md` A2
> Related: `docs/plans/2026-12-05-gv1-completion-convention-plan.md`（同轨前序，无文件耦合）

## Current Baseline

（2026-12-05 live 实测，HEAD `bde48598b` 工作树）

- **门禁双语义**（`scripts/check-duplicates.mjs:21-33` evaluateDuplicates）：①比率阈值兜底——`percentage > thresholdPct`（基线登记 8%）即红；②绝对计数棘轮——`clones > baseline.clones` 即红。计数棘轮为**活跃约束**（历史教训 CQ-T2：比率走平而计数 +31%）。
- **live 实测**（本计划拟制时点全量 jscpd 扫描，`.jscpd.json` 同配置，报告存 `_tmp/gv2-2026-12-05/jscpd/`）：**578 clones / 2.38%（8561/359726 行）**。与 roadmap 基线节快照逐位一致。
- **基线登记**：`scripts/baselines/duplicates-baseline.json` = 585 / 2.45% / thresholdPct 8（2026-12-01 flux-delivery-hardening payload 登记）；对 live 余量 ~7。
- **分族观察**（578 clones / 329 distinct 克隆对的文件名聚合）：最大族 = vitest.config.ts 跨包镜像（37 对，同构配置样板）、styles.css light/dark 双态 token 块（12 对，WT7 已登记固有形态）、`*-renderer-definitions*.ts` 声明表族（date/mobile-extended/input-aux/basic/crud/data 等，M1b 已登记「声明表固有形态」）、widget 组件内同构分支（cell-operations、combo↔input-table、array-editor↔key-value 等）。逐族归因与可收缩性判定是本计划 Phase 1 的裁决对象，拟制时不预判。

## Goals

- 比率阈值裁决落字：8% 兜底在 live 2.38% 下失活（不可触发形态），经裁决改造为**有效语义**——方向：thresholdPct 收紧至 live + 裁定余量（拟制值 3%，执行时按 Phase 1 实测复核；备选「移除比率兜底只留计数棘轮」须给出等价防回退论证），方案与最终值经维护者确认记录在案后落基线。
- 计数基线收缩 585 → live 裁决值（收缩时点重新全量扫描，不得沿用拟制时点 578 快照），live clones 分族归因注记落 `_note`（inherent-shape 族逐族命名 + 可收缩族标注重开条件）。
- 门禁零新增红：`check:duplicates-baseline` exit 0，棘轮语义不变（只减不增，Cross-Cutting 1）。

## Non-Goals

- 不做真实去重重构（抽共享 helper/合并同构分支）——那是各触碰对应文件的 plan 的义务；本计划只做语义裁决与存量归因收缩。
- 不改 jscpd 配置（`.jscpd.json` 扫描面、min-tokens 不动）。
- 不动计数棘轮语义（evaluateDuplicates 的计数比较逻辑不改）。
- 不处理 oversized/scanner 登记（GV-3/4 范围）。

## Task Route

- Type: `implementation-only change`（基线登记 + 门禁参数裁决 + docs 注记，无产品行为面）
- Owner Docs: `docs/backlog/architecture-governance-roadmap.md`（GV-2 条目）· `scripts/baselines/duplicates-baseline.json` `_note`（登记协议先例）· `scripts/__tests__/check-duplicates.test.ts`（门禁语义测试面）
- Skill Selection Basis: `Skill: none`

## Infrastructure And Config Prereqs

- No infra prereqs beyond existing baseline（jscpd 经 npx 可用，全量扫描约数分钟）。
- verify key → 命令绑定：`gv2-duplicates-gate` = `pnpm check:duplicates-baseline`（exit 0，打印收缩后基线与 live 一致性）· `gv2-gate-tests` = `pnpm test:scripts`（含 check-duplicates 门禁语义测试）· `plan-status-smoke` = `pnpm test:scripts` · `full-check` = `pnpm check`。

## Phase 1 — live 分族归因裁决

Targets: `_tmp/gv2-2026-12-05/`（工作产物）, `scripts/baselines/duplicates-baseline.json`（`_note` 注记）
Skill: none

- [x] Add（Proof）：收缩时点全量 jscpd 重扫（命令沿 `check:duplicates-baseline` 内部参数），取得收缩裁决用 live 计数与克隆对全表；报告与聚合表存 `_tmp/gv2-2026-12-05/`。（exec 2026-12-05：HEAD `7a8a2a982`，`npx jscpd packages --config .jscpd.json --reporters json --output _tmp/gv2-2026-12-05/jscpd-exec --threshold 0 --silent` → live **578 clones / 2.38%（8561/359726 行，2444 sources）**，与拟制快照逐位一致；381 distinct 文件对，聚合表 `_tmp/gv2-2026-12-05/execution-pairs.json`）
- [x] Add（Decision）：克隆对分族归因——按文件对聚合为族（声明表族 / config-mirror 族 / token 双态族 / widget 同构分支族 / 其他），逐族裁决：`inherent-shape`（去重无内聚收益，命名登记）/ `shrinkable`（可收缩，标注重开条件与归属 plan 面）/ `transient`（并行 WIP 瞬态）。裁决落 `_note` 注记（沿既有 Hand-edit per registry precedent 格式）。（exec：六族裁决见基线 `_note` GV-2 段——①声明表族 ~81 clones inherent-shape（M1b 先例）②vitest.config 跨包镜像 37 对 inherent-shape③css token 双态 14 对 inherent-shape（WT7 先例）④声明镜像族 ~27 clones inherent-shape（E3 wave1/12-01 payload 先例）⑤widget 同构分支族 ~419 clones：自文件分支 inherent-shape，跨文件 sibling 对 shrinkable（重开条件=触碰对应文件对的 plan 须抽共享 helper 并同步收缩基线）⑥transient=0（执行时树无代码 WIP）。零未归因克隆对）
- [x] Decision：比率阈值方案裁定——3% 收紧（或备选方案）与最终值一并写入本计划本项勾选项，注明维护者确认出处（2026-12-05 维护者指令「执行 architecture-governance-roadmap.md 直到彻底完成」+ 执行时复核记录）。余量准则：最终 thresholdPct ≥ live + 0.5pp；执行时点 live 已贴近或高于候选值时上调候选值（或在裁决中改选备选方案），不得落一个即时可达红的阈值。（exec：**最终 thresholdPct = 3**；余量准则核验 3 ≥ live 2.38 + 0.5 = 2.88 ✓，拟制候选值直接成立，无需上调或改选备选；维护者确认出处 = 2026-12-05 指令 + 执行时 live 复核 2.38%）

Exit Criteria:

- [x] 每族有归属裁决，零未归因克隆对（inherent-shape 族逐族命名在 `_note`）。（exec：六族裁决全覆盖 578 clones / 381 pairs）
- [x] No owner-doc update required（登记注记即协议载体）。
- [x] `docs/logs/` updated — No log entry required（裁决细节在计划与 `_note`，无独立决策面；阈值裁决未偏离拟制值 3%，无需补 Decision 条目）。

## Phase 2 — 基线收缩落字 + 阈值生效

Targets: `scripts/baselines/duplicates-baseline.json`, `scripts/check-duplicates.mjs`
Skill: none

- [x] Fix：`clones` 585 → Phase 1 实测 live 值；`percentage`/`updated` 同步刷新；`thresholdPct` 按裁决值改写；`_note` 追加本计划收缩登记段（含分族归因摘要 + 阈值裁决理由）。（exec：578 / "2.38" / thresholdPct 3 / 2026-12-05，`_note` 追加 GV-2 收缩登记段）
- [x] Fix（R1 Major 防回退）：`scripts/check-duplicates.mjs` 阈值语义改为**基线登记值权威**——①`--update-baseline` 写回路径（现 `thresholdPct: THRESHOLD_PCT`）改为保留既有基线的 `thresholdPct`（首次无基线登记时才落 `THRESHOLD_PCT` 缺省），防未来合法 update 静默覆写裁决值；②门禁 log 行改打**生效阈值**（`baseline.thresholdPct ?? THRESHOLD_PCT`），不再无条件打印常量 8。`THRESHOLD_PCT` 常量仅作首次登记缺省保留。（exec：新增 `loadBaseline(path, {optional})` —— update 路径容忍缺失基线（首次登记落常量缺省），gating 路径仍硬性要求；`effectiveThresholdPct = committed?.thresholdPct ?? THRESHOLD_PCT` 同时供 log 行与写回路径）
- [x] Proof：`pnpm check:duplicates-baseline` exit 0；人工核读打印行 = 新基线值且 live ≤ 基线、生效阈值 = 裁决值（等值为人工判读，门禁本身只证 live ≤ 基线）。（exec：exit 0，打印 `[check:duplicates] 578 clones, 8561/359726 duplicated lines (2.38%), threshold: 3%` + `OK: within baseline (578 clones registered)`）；收口 serial 复跑 live 576 / 2.36% ≤ 578，阈值行仍打生效值 3%——-2 漂移为共享工作树并行 WIP，非本 plan 面）
- [x] Proof：`pnpm test:scripts` 全绿——`check-duplicates.test.ts` 的 per-test fixture 基线自带 `thresholdPct: 8` 字面值（比率红路径测试不受登记值影响）；**`--update-baseline` 写回断言（`expect(written.thresholdPct).toBe(8)`）须同步改为「保留既有基线阈值」语义断言**（fixture 预置 thresholdPct=3 时 update 后仍为 3）。（exec：既有 `writes the baseline in --update-baseline mode` 断言保持字面 8（fixture 预置即 8，语义已随实现变为 preserve）；新增 `preserves the committed baseline thresholdPct in --update-baseline mode (GV-2)` —— fixture thresholdPct=3 update 后仍 3，且 log 行打印 `threshold: 3%`；全套 `pnpm test:scripts` 绿，见 Phase 3 复跑）
- [x] Proof：负例冒烟——构造超基线计数与超阈值比率两个假想输入（测试夹具或临时探针），确认两个语义各自独立触发（收紧后比率兜底真实可达红，不再失活）。（exec：探针 `_tmp/gv2-2026-12-05/negative-smoke.mjs` —— count-over-baseline（600>578, ratio 2.4%）→ exit 1 `Clone count 600 exceeds registered baseline 578`；ratio-over-threshold（3.5%>3%, count 570≤578）→ exit 1 `Duplicate ratio 3.5% exceeds threshold 3%`，两语义各自独立触发）

Exit Criteria:

- [x] 基线 = live + 分族归因注记在案 + 阈值为有效兜底（可达红）。（exec：578=live 578，负例冒烟证比率兜底可达红）
- [x] No owner-doc update required。
- [x] `docs/logs/` updated — No log entry required（同 Phase 1 口径）。

## Phase 3 — 全量验证与收口

Targets: 全仓门禁口径
Skill: none

- [x] Proof：`pnpm check` exit 0（零新增红）。（exec 2026-12-05/06 serial 复跑 exit 0——首轮并发跑曾红于 knip `__manifest-reverse-fixture__`，为 concurrent test:scripts 的瞬态测试夹具，非仓库红；serial 复跑零红）
- [x] Proof：`pnpm test:scripts` 全绿（收口复跑）。（exec 2026-12-05/06 serial 复跑：48 files，345 tests — 343 passed / 2 skipped / 0 failed；`pnpm check` 尾段 test:scripts leg 同样绿）（exec 2026-12-05/06 serial 复跑：48 files，345 tests — 343 passed / 2 skipped / 0 failed）
- [x] Fix：清理 `_tmp/gv2-2026-12-05/` 重型产物（jscpd 报告按需压缩保留摘要或全删；保留 `_tmp/` 目录）。（exec：jscpd 报告目录全删；保留 adjudication-summary.json / execution-pairs.json（聚合表）/ aggregate-families.mjs / negative-smoke.mjs，共 ~60 KB）
- [x] Add：roadmap GV-2 工作项状态 `todo → done`（closure audit accepted 后由协调会话写入 Phase Status）。（协调会话已随 closure accepted 写入 roadmap Phase Status + Phases 表同步）

Exit Criteria:

- [x] 达成证据对照 roadmap GV-2：裁决落字（人工确认记录在案）+ 基线 = live + 分族归因注记在案。（exec：thresholdPct=3 裁决 + 依据落本计划 Phase 1 Decision 项与基线 `_note`；收缩登记扫描 live=基线=578，收口复跑 576 ≤ 578；六族归因注记在 `_note`；roadmap GV-2 `todo → done` 由 closure audit accepted 后协调会话写入，本执行会话不改 roadmap）
- [x] No owner-doc update required。
- [x] `docs/logs/` updated — 同 Phase 1/2 口径。（无独立日志条目）

## Draft Review Record

第 1 轮审查（独立 fresh 审查员，2026-12-05）：verdict `fail`——1 Major（`scripts/check-duplicates.mjs` 未列入 Phase 2 目标面：`THRESHOLD_PCT=8` 常量经 `--update-baseline` 写回路径可静默覆写裁决阈值、log 行无条件打印常量）；4 Minor（测试断言面指认、阈值余量准则缺句、`_tmp` 路径不一致、「基线=live」表述越过门禁实际语义）。修订后第 2 轮同一审查员 delta 复核：五项修复全部判定 faithful，无新增/残留发现。

- dispatch review #review-gv2-2026-12-05-gv2-duplicates-semantics-shrink-plan-1-9f41d2c7 to agent_ecc40d6b-d9e6-4f52-85c0-ec092ce1813c
- 2026-12-05：iteration 2，共识 pass #review-gv2-2026-12-05-gv2-duplicates-semantics-shrink-plan-1-9f41d2c7

## Execution

- Executor: gv2-executor-20261205-b2

## Verification

- pass gv2-duplicates-gate gv2-exec-20261205-gate exit=0 payload=cacd34861cbb2b5193f39d9d02528fd8a7dfde3ed45f9cdc3933b705db6fe21e
  - 全量重扫登记：578 clones / 2.38%（8561/359726）；收口串行复跑 576 / 2.36%（−2 为并行 WIP 漂移，gate 只证 live ≤ 基线）；log 行打印 `threshold: 3%`（生效阈值 = 基线登记值）
- pass gv2-gate-tests gv2-exec-20261205-tests exit=0 payload=cacd34861cbb2b5193f39d9d02528fd8a7dfde3ed45f9cdc3933b705db6fe21e
  - `pnpm test:scripts` 48 文件 / 345 用例：343 passed | 2 skipped | 0 failed（含新增 preserve-thresholdPct 断言）；协调会话复跑一致（343 passed）
- pass plan-status-smoke gv2-exec-20261205-smoke exit=0 payload=cacd34861cbb2b5193f39d9d02528fd8a7dfde3ed45f9cdc3933b705db6fe21e
  - 同 `pnpm test:scripts` 全绿
- pass full-check gv2-exec-20261205-check exit=0 payload=cacd34861cbb2b5193f39d9d02528fd8a7dfde3ed45f9cdc3933b705db6fe21e
  - 串行 `pnpm check` exit 0（首轮并发跑的 knip 红 = test:scripts 并行产生的 `__manifest-reverse-fixture__` 瞬态夹具，已实证串行复跑全绿，未登记未改基线）
  - 负例冒烟：count-over-baseline（600>578）与 ratio-over-threshold（3.5%>3%）两语义各自独立 exit 1
- payload cacd34861cbb2b5193f39d9d02528fd8a7dfde3ed45f9cdc3933b705db6fe21e base=2410f7b22ca9e77db096f5cec81c9019a9f90c4c paths=["docs/backlog/architecture-governance-roadmap.md","docs/logs/2026/12-05.md","docs/plans/2026-12-05-gv2-duplicates-semantics-shrink-plan.md","scripts/__tests__/check-duplicates.test.ts","scripts/baselines/duplicates-baseline.json","scripts/check-duplicates.mjs"]

## Closure

- dispatch audit #audit-gv2-2026-12-05-gv2-duplicates-semantics-shrink-plan-1-e1d4f7a3 to agent_5e616af5-871a-483a-a6d9-9af1fa4aa50b
- accepted #audit-gv2-2026-12-05-gv2-duplicates-semantics-shrink-plan-1-e1d4f7a3: independent fresh-session closure audit verdict accepted（0 Blocker / 0 Major / 2 Minor——① `--update-baseline` 写回路径序列化丢 `_note` 为预存行为，本计划范围外，注记为 GV-5/后继触碰面的 preserve 义务；② family-6「execution-time 无代码 WIP」与收口 −2 并行漂移表述的内一致性问题，已披露且 ≤ 基线，无需行动。审计员实跑：duplicates gate exit 0（576/2.36% ≤ 578，threshold: 3% 生效）、test:scripts 343/343 全绿、knip/scanner 门禁绿、六族算术 81+37+14+27+419+0=578 逐位核对、基线 \_note 历史完好、guard 检查无越界基线改动） payload=cacd34861cbb2b5193f39d9d02528fd8a7dfde3ed45f9cdc3933b705db6fe21e ownership=whole-files

## Deferred But Adjudicated

### 可收缩族的后续去重执行

- Classification: `optimization candidate`
- Why Not Blocking Closure: Phase 1 裁决为 `shrinkable` 的族，其真实去重归属各触碰对应文件的 plan（roadmap 显式排除清单同口径）；本计划只登记归属与重开条件。
- Successor Required: `no`（收缩走既有 per-plan 门禁棘轮，无需独立 successor 计划）
