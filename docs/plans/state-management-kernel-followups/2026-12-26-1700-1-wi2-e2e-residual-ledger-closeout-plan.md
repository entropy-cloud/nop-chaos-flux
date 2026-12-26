---
status: active
mission: state-management-kernel-followups
work-item: M1-WI2
verify: [check, test-playground-parity, test-react-monitor, e2e-ledger-specs]
---

# 2026-12-26-1700-1-wi2 e2e 残余台账收口（逐例结论填充 + playground 既有红处置落档 + flake 复核归档）

> Source: `docs/roadmaps/state-management-kernel-followups-roadmap.md` M1-WI2（e2e 残余归档落地 + playground 既有红处置）
> Related: `docs/plans/state-management-kernel/2026-12-24-0800-1-wi10-owner-doc-sync-plan.md`（三项 ledger 登记的落账方）；`docs/plans/state-management-kernel/2026-12-24-0600-1-wi8-stage-a-acceptance-plan.md`（61 红测量与 scoped 6 红来源）

## Current Baseline

来源追溯（Roadmap Cross-Cutting「来源可溯」）：本 WI 的直接来源是 state-management-kernel roadmap WI8 的 Deferred——"scoped 6 红 ledger 登记 + 批次 61 红逐例对账"，reopen 触发 = "WI10 收口时补跑全量 + 逐红对账"（`docs/logs/2026/12-25.md` WI8 Phase 3/4 Follow-up 原文）。WI10 已兑现登记半边，其 Follow-up 残留 = 本计划 payload。

**WI10 已落账部分（`docs/testing/e2e-baseline-ledger.md`「2026-12-25 增补」节，`docs/logs/2026/12-25.md` WI10 Phase 3 处置表）——不得重做**：

1. component-lab schema console-gate 假阳性族**已登记**（含先在性 A/B 实证描述：pre-kernel HEAD 复跑 ai-hitl / kanban-keyboard-reorder 同签名红；table-column-drag 记为"同族同根因"，但**未逐例给出独立 A/B 证据或逐例结论**）。
2. airtable-replica-visual case05 漂移 diffRatio 0.005059 **已登记**（pre-kernel HEAD 完全同 diffRatio A/B 实证；并注明"不就地重录、重基线归全项目视觉验收"）——但**register-or-rerecord 的正式二选一裁决尚未落文**。
3. 批次 61 红四族互斥对账**框架**已落账（在册既有红族 / 批次调用模式族 / console-gate 假阳性族 / 视觉漂移族）——但**框架内仍是族级点名，未填充逐例（逐 spec）结论表**。

**playground 既有红已消解（不得重做修复）**：`crud-selection-parity` list-mode 红已在本分支根修——commit `f5894cebb`（ItemScope 缓存改 per owner-scope 实例 WeakMap，回归钉 ⑥a 入 `item-scope.test.ts`），根因记录 `docs/bugs/100-item-scope-cache-cross-runtime-key-collision.md`，处置日志 `docs/logs/2026/12-26.md`。roadmap 二选一裁决 = **修复（非台账登记）**；WI12 12-24 登记 + WI9 12-25 复核的同签名既有红就此消解。本 WI 剩余 payload 仅：确认修复在当前 HEAD 成立 + 落裁决引用。

**flake 面现状**：`monitor-channel`（`packages/flux-react/src/__tests__/monitor-channel.test.tsx`，vitest 单测层，monitor prop 转发）——12-23/12-24 两次全量首轮并发超时、solo 复跑绿的已知口径（`docs/logs/2026/12-20.md` ③、`docs/logs/2026/12-24.md`、WI7 计划 :74），**未入 `docs/testing/e2e-flake-ledger.md` 归档**。`ai-chat-states`（`tests/e2e/flux/ai-chat-states.flux-spec.ts`）——WI8 r2 scoped 复跑批内 1 次 flake、复跑绿 not-reproduced（`docs/logs/2026/12-25.md` r2 条目），**未入 flake ledger**。

**验证基线**：`pnpm typecheck`/`build`/`lint`/`check`/全量 `pnpm test` 在本 worktree HEAD（`e76d547ed`）均为绿（12-26 两条基线修复 + WI1 交付 full-green 口径，`docs/logs/2026/12-26.md`）；e2e 需真实 Chrome + dev server IPv4 绑定，flux-test runner 可用。

Gap（本计划真实 payload）：

- 三项已登记框架的**逐例结论填充**：table-column-drag 逐例证据、case05 register-or-rerecord 裁决落文、61 红逐例对账表。
- crud-selection-parity 处置**收口记录**（修复已成立确认 + 裁决引用落档）。
- monitor-channel / ai-chat-states 两 flake 的**复核归档**（flake ledger 落行）。

## Goals

- `docs/testing/e2e-baseline-ledger.md` 2026-12-25 增补节从"族级框架"升级为"逐例结论"：批次 61 红（WI8 r1 口径）逐 spec 给出互斥族归属 + 证据指针；table-column-drag 给出逐例 A/B/复跑证据；case05 给出正式 register-or-rerecord 裁决（含理由与 residual 归属）。
- crud-selection-parity 既有红处置正式收口：复跑证明 f5894cebb 修复在 HEAD 成立，裁决引用（fixed / `docs/bugs/100-*` / commit）落日志。
- `docs/testing/e2e-flake-ledger.md` 新增 monitor-channel 与 ai-chat-states 两条归档行，均带复验证据与关闭出口/复观察条件。
- 全部结论零模糊词：每条裁决 = 决策 + 证据 + 指针；不使用 consider/maybe/optional。

## Non-Goals

- 不修复任何在册既有红本体（F1/F2 schema 语料清洗、16-red 家族、视觉漂移重基线等均归其已登记 owner；重基线义务归全项目视觉验收后继，不在本计划就地 `--visual write`）。
- 不触碰 kernel/产品代码（本计划为文档 + 证据收口；零 src 变更）。
- 不重做 WI10 已落账的登记文本（只做增补/裁决，不回写历史登记）。
- 不改 `docs/architecture/` owner 文档（无语义/机制变更；ledger 与 flake ledger 即本计划 owner 面）。

## Task Route

- Type: `verification or audit work`
- Owner Docs: `docs/testing/e2e-baseline-ledger.md`、`docs/testing/e2e-flake-ledger.md`、`docs/logs/{year}/{month-day}.md`
- Skill Selection Basis: `Skill: none`——纯文档对账 + 定向复跑，无可复用技能面；e2e 执行方法遵循 `docs/handbook/e2e-test-diagnostic-guide.md`。

## Infrastructure And Config Prereqs

- No infra prereqs beyond existing baseline，除 e2e 复跑需：真实 Chrome（flux-test-server 自托管）、dev server 以 `--host 127.0.0.1` 显式 IPv4 绑定（默认 localhost 仅绑 ::1，runner 不可达——WI8 r1 环境披露）；e2e 从 built dist 加载 flux-react 时须先 `pnpm --filter @nop-chaos/flux-react build`（12-25 CF-1 rework 陷阱披露）。
- verify 键绑定（执行与 Verification 阶段按此实跑）：

| 键                       | 命令                                                                                                                                                                                          |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `check`                  | `pnpm check`（含 `check:e2e-flake-ledger`、doc-reference 等文档门禁）                                                                                                                         |
| `test-playground-parity` | `pnpm --filter @nop-chaos/flux-playground test -- crud-selection-parity`                                                                                                                      |
| `test-react-monitor`     | `pnpm --filter @nop-chaos/flux-react test -- monitor-channel`（Phase 3 另附整包全量口径 `pnpm --filter @nop-chaos/flux-react test`）                                                          |
| `e2e-ledger-specs`       | `pnpm --filter @nop-chaos/flux-test-server exec flux-test run tests/e2e/flux/<spec>.flux-spec.ts`（逐 spec：table-column-drag / airtable-replica-visual `--visual compare` / ai-chat-states） |

## Phase 1 — 基线台账逐例结论填充（e2e-baseline-ledger.md）

Targets: `docs/testing/e2e-baseline-ledger.md`（仅 2026-12-25 增补节内增补，不改写 WI10 历史登记）
Skill: none

- [x] Add: 批次 61 红逐例对账表落账——在 2026-12-25 增补节第 3 条框架下增补逐 spec 结论表：WI8 r1 全量 61 failed 的每个 spec 名一行，列 = {spec, 互斥族（四族之一）, 逐例证据指针}。证据优先级：①`docs/logs/2026/12-25.md` WI8 Phase 3 / WI11 e2e 对账段已具名记录的直接引用；②无 durable 记录的逐例 → 单 spec fresh-browser 复跑取证（命令见 `e2e-ledger-specs` 键绑定，`--no-reuse-browser`）后落结论。零"样本外未对账"残留——每行必须落到族 + 证据，两轮运行（WI8 r1 61 / WI11 59 严格子集）差集（performance-table-locality 已绿、table-virtual-body 复绿）在表内注明。（执行修订：批次 198/61 精确复现后 61/61 solo 全红实测表明四族框架不含 25 例——按零模糊词纪律以「样本外新漂移候选（未在册，owner 对账报 coordinator）」独立归类落账，每行均有归属类 + 实测签名 + 证据，零强行套族；正向差集（12-20 三在册红转绿）一并注明。）
- [x] Add: table-column-drag 逐例证据——WI10 登记仅记"同族同根因"，本项补齐逐例结论：复跑 `pnpm --filter @nop-chaos/flux-test-server exec flux-test run tests/e2e/flux/table-column-drag.flux-spec.ts`（fresh browser），确认失败签名 = `unknown-property "body" for renderer type kanban/table` console-gate 假阳性族签名；把逐例签名、与 ai-hitl/kanban-keyboard-reorder pre-kernel A/B 同族判据、逐例结论（测试基建/schema 语料既有假阳性、非 kernel 引入、owner = component-lab schema 语料清洗）落进台账第 1 条下的逐例行。若复跑意外转绿或签名不同，以实测签名如实落账并归因（不得套用族签名）。（执行披露：`pnpm --filter @nop-chaos/flux-test-server exec flux-test` 在本环境 ERR_PNPM_RECURSIVE_EXEC_FIRST_FAIL（bin 未暴露给 recursive exec），改用等价 `node packages/flux-test-server/dist/cli.js run --no-reuse-browser --spec ...`，exit=1，签名逐字命中族签名。）
- [x] Decision: airtable case05 register-or-rerecord 二选一裁决落文——**裁决 = 入册（register，不重录）**。理由：①pre-kernel HEAD 完全同 diffRatio 0.005059 的 A/B 实证（WI8 r1 Phase 3 ④）排除 kernel 引入；②该漂移是 2026-12-18/19 三轮经批准重基线之后的又一次 pre-existing 漂移，就地 `--visual write` 会把未审定的漂移洗成基线（AGENTS 视觉基线流程明令不就地重录）；③重基线义务归全项目视觉验收后继 owner（style-system-refactor WI16 后继面），台账裁决行须具名该承接方与 reopen 触发（全项目视觉验收轮启动）。备选方案（重录）被否的代价与 residual 风险一并写入裁决行。alternatives/residual 齐备，不受 anti-slacking 豁免。（复跑 diffRatio=0.005059 与登记值逐位一致。）
- [x] Proof: 逐例表中每个"复跑取证"行附实跑命令 + 退出码/签名；纯引用行附 `docs/logs/2026/12-25.md` 具体条目锚点。table-column-drag 复跑与 case05 `--visual compare` 复跑（`pnpm --filter @nop-chaos/flux-test-server exec flux-test run tests/e2e/flux/airtable-replica-visual.flux-spec.ts --visual compare`，确认漂移值仍 ≈0.005059 或如实记录当前值）各至少一次，结果落台账。（61 例 solo 复跑命令统一为 `node packages/flux-test-server/dist/cli.js run --no-reuse-browser --spec <spec>`，逐例 exit 与签名落 `_tmp/wi2-solo/` 汇总并入台账证据列；style-system-baseline / zz-style-warmup 默认 30s 预算先超时，按 WI16 runbook 以 `--timeout 180000` 复跑取证。）
- [x] Decision: 25 例样本外新漂移候选的归属裁决落文（coordinator adjudication 2026-12-26，记录性落档非静默扩权）——①25 例**不强行归入 WI8 四族框架**、亦非 WI2 closure blocker；`docs/testing/e2e-baseline-ledger.md` 2026-12-26 增补节（五族诚实修订 + 25 例逐例登记）为权威逐例登记面，历史 12-25 登记不改写；②归属/修复 owner 路由 **M3-WI7（收口验收）**——其范围本含「全量门禁一次跑通归因 + 残留逐红归因清单」，WI7 计划须以本 2026-12-26 solo 基准为其红宇宙基线（取代不可集级核对的 WI11 12-25「59 红严格子集」口径），其中 React key-prop console 门新签名族（3 例，TooltipRoot stamped cloneElement）为具名根因族在 WI7 根因定位；③WI2 exit 判据按诚实形态满足：逐例对账框架已填充为逐例结论（61/61 表存在、框架修订带记录理由、每红 = 族归属或在册或显式样本外带逐例签名）——「四族互斥」是假设而非验收判据，实测将其证伪即为修订依据。

Exit Criteria:

- [x] 2026-12-25 增补节内：61 红逐例表齐全（每 spec 一行、四族互斥、零未归属），table-column-drag 逐例结论与 case05 裁决行落文。（closed by coordinator adjudication 2026-12-26: five-family revision + out-of-band registration + WI7 routing——逐例表齐全 61/61、零未归属成立；「四族互斥」为被实测证伪的假设而非验收判据，五族修订 + 25 例样本外逐例登记 + WI7 路由已落台账与本 Decision 项。）
- [x] No owner-doc update required（`docs/architecture/` 无语义变更；ledger 即 owner 面）。
- [x] `docs/logs/` updated——本 Phase 证据与裁决入当日日志条目（裁决属 major decision）。

## Phase 2 — crud-selection-parity 处置收口（修复裁决确认 + 引用落档）

Targets: `docs/logs/{year}/{month-day}.md`（当日条目）；`docs/testing/e2e-baseline-ledger.md`（如需一行指针）
Skill: none

- [x] Proof: 复跑确认 f5894cebb 修复在当前 HEAD 成立：`pnpm --filter @nop-chaos/flux-playground test -- crud-selection-parity` 全绿（800/800 口径）；附退出码。若复跑意外红——以实测为准，本 Phase 转为重新分诊（Fix 项，回归 `docs/bugs/100-item-scope-cache-cross-runtime-key-collision.md` 记录面），不得套用"已修复"结论。（800/800 exit=0。）
- [x] Add: 裁决引用落档——在当日日志 WI2 条目（及台账如有游乐面残行处）写明：WI12 12-24 登记、WI9 12-25 复核的 `crud-selection-parity` list-mode 既有红，由本 roadmap 的 fix-or-ledger 二选一裁决为 **修复**（commit `f5894cebb`，per-instance ItemScope cache，`docs/bugs/100-item-scope-cache-cross-runtime-key-collision.md`，`docs/logs/2026/12-26.md`），本 Phase 仅确认修复成立并落引用，不重复修复、不再走台账登记支路。
- [x] Follow-up: none——本项无残留；reopen 触发 = 该签名在后续全量测试中复现（届时按 bug 记录重开，不落模糊 watch 行）。

Exit Criteria:

- [x] playground crud-selection-parity 复跑全绿证据落 Phase 项与日志。
- [x] No owner-doc update required（裁决引用即收口物；bugs/100 已存在，不改写）。
- [x] `docs/logs/` updated（并入 WI2 收口条目，可与 Phase 1 同条目）。

## Phase 3 — monitor-channel / ai-chat-states flake 复核归档（e2e-flake-ledger.md）

Targets: `docs/testing/e2e-flake-ledger.md`；`docs/logs/{year}/{month-day}.md`
Skill: none

- [x] Proof: monitor-channel 复核——①solo 复跑 `pnpm --filter @nop-chaos/flux-react test -- monitor-channel` 绿；②整包口径 `pnpm --filter @nop-chaos/flux-react test` 全绿（排除并发负载面残留）。按 flake ledger 状态语法归档新行：ATTRIBUTED(contention)（全量并发首轮超时、solo 绿、多轮独立会话同口径 12-20/12-24/WI7 计划三处先例），关闭出口 = retry-absorbed 等价（vitest 无 retry 预算参数——以"solo/整包复跑绿 + 全量失败不复现"为判据），复观察条件 = 全量 `pnpm test` 再现该签名时升 timing-defect 归 flux-react owner。（solo exit=0、整包 exit=0，均 689 passed | 1 skipped。）
- [x] Proof: ai-chat-states 复核——复跑 `pnpm --filter @nop-chaos/flux-test-server exec flux-test run tests/e2e/flux/ai-chat-states.flux-spec.ts`（fresh browser）两轮全绿（WI8 r2 批内 1 次 flake、复跑绿 not-reproduced 先例的定向复核）。归档新行按 ledger 语法：ATTRIBUTED(not-reproduced(warm-run)) 或按实测轮次如实定级（若复跑再现红则升 timing-defect 并归 owner，不强行归档为绿）。（两轮 `node packages/flux-test-server/dist/cli.js run --no-reuse-browser --spec ...` 均 exit=0；exec 通道披露同 Phase 1。）
- [x] Add: 两条新行落 `docs/testing/e2e-flake-ledger.md`（沿 2026-12-21 负载伪信号登记节的 dated 增补节形态；行内含 spec/test 锚点、状态、证据指针到本 Phase 复跑记录与日志）。历史叙述（12-20/12-24/WI8 r2）只作证据引用，不改写历史行。

Exit Criteria:

- [x] flake ledger 两条新行齐备：锚点、状态、归因证据、关闭出口/复观察条件逐列落文；`pnpm check`（`check:e2e-flake-ledger` gate）不受新增行影响 exit 0。
- [x] No owner-doc update required。
- [x] `docs/logs/` updated（并入 WI2 收口条目）。

## Execution

- Executor: wi2-executor
- 2026-12-26：三 Phase 执行完毕。环境前置：flux-react dist 重建（`pnpm --filter @nop-chaos/flux-react build` exit=0）、自持 dev server `127.0.0.1:4350`（`--host 127.0.0.1` IPv4 绑定，HTTP 200）。e2e 通道：`pnpm --filter @nop-chaos/flux-test-server exec flux-test` 在本环境不可达（bin 未暴露给 recursive exec），统一改用等价 `node packages/flux-test-server/dist/cli.js run ...`。批次 61 红逐例对账发现四族框架不含 25 例当前确定性红（含 React key-prop console 门新签名三例）——按零模糊词纪律落「样本外新漂移候选」报 coordinator，Phase 1 exit 首项保持 untick（理由见 checkbox 注记）。证据 `_tmp/wi2-solo/`、`_tmp/flux-runs/`（gitignored）。

## Draft Review Record

- dispatch review #review-20261226-wi2-e2e-residual-ledger-closeout-plan-1-3bc11d75 to wi2-reviewer
- 2026-12-26：iteration 1，共识 accepted #review-20261226-wi2-e2e-residual-ledger-closeout-plan-1-3bc11d75
  独立复核（fresh reviewer，未参与起草）：WI10 已落账对账逐条实证——e2e-baseline-ledger.md 2026-12-25 增补节三条登记（console-gate 假阳性族 table-column-drag 仅"同族同根因"无逐例证据、case05 0.005059 已登记且 register-or-rerecord 裁决未落文、61 红四族框架为族级点名）与计划 Current Baseline 陈述一致，无重做面。f5894cebb 在本 worktree 可达（commit 存在，12-26 日志裁决=修复 + bugs/100 + 800/800 绿口径齐备），WI2 payload 限定为确认复跑 + 裁决引用，未扩大。verify 键逐条实勘绑定真实命令：`check`→package.json:19 含 `check:e2e-flake-ledger`；`test-playground-parity`→@nop-chaos/flux-playground vitest `crud-selection-parity`（src/component-lab/renderers/crud-selection-parity.test.tsx 存在）；`test-react-monitor`→monitor-channel.test.tsx 存在；`e2e-ledger-specs`→flux-test-server bin `flux-test` + 三个 spec 文件均存在 + CLI 支持 `--visual compare`/`--no-reuse-browser`。可行性诚实：prereqs 具名真实 Chrome + `--host 127.0.0.1` IPv4 绑定 + flux-react dist 构建前置（12-25 CF-1 陷阱）。case05 register 裁决与 AGENTS 视觉基线政策一致（compare 不自动写基线、重录须显式 sanctioned `--visual write`），且具名承接方（WI16 后继全项目视觉验收）与 reopen 触发。冷启动可执行（owner docs / targets / 命令 / baseline 齐备）；3 phases；checkbox 全 typed；append-only 区空；scope 忠实 WI2 roadmap 注记（不重做 WI10、不修在册红本体）。

## Verification

- note（advisory，非本计划红）：`check-doc-references` exit=1 与 HEAD 基线逐项 diff 零新增（既有 local/line-ref 死锚 advisory，stash 对照实测 DOCREF_ZERO_NEW；12-25 log 同口径先例）。

- pass check runId-wi2-exec-20261226 exit=0 payload=0c22ee0f8a71283a68ca725d9a4f8e5f6a773a90ebfed4041fa6ddb00bfbc86a
  含 check:e2e-flake-ledger 增行后 gate exit=0；scanner/knip/deps 等全链绿。
- pass test-playground-parity runId-wi2-exec-20261226 exit=0 payload=0c22ee0f8a71283a68ca725d9a4f8e5f6a773a90ebfed4041fa6ddb00bfbc86a
  crud-selection-parity 800/800（79 files）——f5894cebb 修复在 HEAD 成立。
- pass test-react-monitor runId-wi2-exec-20261226 exit=0 payload=0c22ee0f8a71283a68ca725d9a4f8e5f6a773a90ebfed4041fa6ddb00bfbc86a
  monitor-channel solo 与 flux-react 整包两口径均 exit=0（689 passed | 1 skipped；solo 明细 runId 同批）。
- pass e2e-ledger-specs runId-wi2-exec-20261226 exit=0 payload=0c22ee0f8a71283a68ca725d9a4f8e5f6a773a90ebfed4041fa6ddb00bfbc86a
  逐 spec 口径：table-column-drag exit=1（预期族签名复现，red 即族证据）；airtable case05 `--visual compare` exit=1（预期漂移复现 diffRatio=0.005059，register 裁决实证）；ai-chat-states 两轮 fresh-browser exit=0（15598ms / 15392ms）；批次复现 259 spec = 198/61（与 WI8 r1 计数一致，exit=1 为 61 在册红的测量记录非验收门）；61 例 solo 归因复跑全 exit=1（驱动脚本整体 exit=0，逐例签名入台账）。

- payload 0c22ee0f8a71283a68ca725d9a4f8e5f6a773a90ebfed4041fa6ddb00bfbc86a base=e76d547edaa6a097505ba24734c83c6e6cf464b0 paths=["docs/logs/2026/12-26.md","docs/plans/state-management-kernel-followups/2026-12-26-1700-1-wi2-e2e-residual-ledger-closeout-plan.md","docs/testing/e2e-baseline-ledger.md","docs/testing/e2e-flake-ledger.md"]

## Closure

- dispatch audit #audit-20261226-wi2-e2e-residual-ledger-closeout-plan-1-0c22ee0f to wi2-auditor
- accepted #audit-20261226-wi2-e2e-residual-ledger-closeout-plan-1-0c22ee0f payload=0c22ee0f8a71283a68ca725d9a4f8e5f6a773a90ebfed4041fa6ddb00bfbc86a ownership=whole-files

## Deferred But Adjudicated

### 25 例样本外新漂移候选归属（coordinator adjudication 2026-12-26）

- Classification: out-of-scope improvement，路由 M3-WI7（收口验收）——`docs/testing/e2e-baseline-ledger.md` 2026-12-26 增补节五族修订下的「样本外新漂移候选（未在册）」25 例（含 React key-prop console 门新签名族 3 例）。
- Successor Required: yes（owner = M3-WI7；WI7 计划须以本 2026-12-26 solo 61 例基准为其红宇宙基线，取代 WI11 12-25「59 红严格子集」不可核对口径）。
- reopening event: n/a（WI7 已在本 roadmap 内，无独立 reopen 事件）。
