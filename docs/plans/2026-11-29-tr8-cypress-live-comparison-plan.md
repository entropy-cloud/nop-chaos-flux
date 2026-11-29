---
status: active
mission: flux-test-reporting
work-item: TR8
verify: [check]
---

# 2026-11-29-tr8-cypress-live-comparison Cypress 实测对比门禁（12–15 报告场景双实现）

> Source: `docs/backlog/flux-test-reporting-roadmap.md` §TR8
> Related: TR7（Playwright 参照已由冻结清单覆盖，本轨聚焦 Cypress 正面对比实测）；B1（整体 bake-off，本轨结论为其报告分域先行输入，不替代）

## Current Baseline

- 报告轨道 TR1–TR6 全 done、TR7 矩阵门禁随其交付入 `check` 链；flux 侧报告能力：terminal/json v2/junit/github/html viewer（过滤/搜索/语义证据卡/回放分歧/泳道/历史 flake 趋势）。
- Cypress 侧无本仓安装（`node_modules/.bin/cypress` 不存在）；实测需在 `_tmp/`（.gitignore）内独立安装官方发行版并搭最小被测页——**Cypress 二进制与浏览器下载属外网依赖**，失败时如实降级登记为环境阻塞，不得伪造实测数据。
- 实测对比报告落点先例：`docs/research/2026-11-28-flux-debugger-cypress-absorption-assessment.md`（评估报告，其 §11.4 即本轨出处）。
- roadmap 红线：门禁通过前一切文档不得声称「对齐并超越」；通过后在 roadmap Phase Status 顶部登记裁决与证据链接。

## Goals

- **场景集（12–15）双实现**：覆盖失败定位全程（失败用例 → 打开报告 → 找到根因证据链）、报告打开耗时、产物完整性（截图/console/network/视频/历史）、CI 呈现（junit/annotations）、历史回看（flake/趋势）。每场景在 Cypress（真实官方发行版驱动真实被测页）与 flux（flux-test-server dist cli + html viewer 驱动同一被测页）双实现，脚本化可重跑。
- **程序化指标采集**：产物完整性清单核对、报告产物尺寸、报告打开→可定位根因耗时（脚本计时，浏览器真实渲染）、CI 面产物可解析性。指标采集器入 `_tmp/flux-tr8-harness/`（.gitignore），报告与汇总表落 `docs/research/`。
- **双盲人工任务完成率**：人工任务材料（任务卡 + 评分表 + 双实现报告包）随交付产出；**人工执行本身为 human gate**——agent 会话不得自评完成率冒充双盲人工实测（诚实边界，见 Non-Goals/Deferred）。门禁「通过」判定因此分两级：程序化门禁（本 plan 交付并裁决）+ 人工门禁（材料就绪，执行留需求方）。

## Non-Goals

- 人工双盲任务的现场执行与完成率裁决（human gate；本轨只产出任务卡/评分表/报告包与执行协议）。
- Playwright 侧实测（已由 TR7 冻结清单覆盖其参照面）。
- 视频逐帧质量评估（产物完整性按存在性+可解码核对，帧质量主观项归人工门禁材料）。
- B1 整体 bake-off（本轨只输出报告分域输入）。

## Task Route

- Type: `measurement harness + adjudication report`
- Owner Docs: `docs/backlog/flux-test-reporting-roadmap.md`（裁决登记）、`docs/research/`（报告落点）
- Skill Selection Basis: none

## Infrastructure And Config Prereqs

- 注：harness 位于 `_tmp/` 不入 pnpm 门禁——其证明以脚本运行证据（Phase 1/2 Proof 项）承载，`verify` 仅绑定 check。
- **激活门**：TR7 closure audit accepted 前不激活（TR7 矩阵是本轨「参照覆盖」判定的输入）。
- Cypress 安装于 `_tmp/flux-tr8-harness/cypress/`（独立 package.json，不进 workspace manifest）；被测页复用 TR6 冒烟形态（静态页 + fake kernel 面 + 可注入失败），保证双实现驱动同一页面同一失败模式。
- 外网不可达时的降级口径：Cypress 下载失败 → 本 plan 如实记 blocked + 环境证据（下载日志），程序化指标只在 flux 侧单边产出并标注「单边、不构成门禁」，plan 保持 open 报告阻塞（roadmap 裁决不得基于单边数据）。

## Phase 1 — 场景集与双实现 harness

Targets: `_tmp/flux-tr8-harness/`
Skill: none

- [x] Add: 场景清单（13 个，编号 S1–S13：失败定位×4〔断言失败/抛错/超时/语义断言失败〕、产物完整性×4〔截图/console/network/视频〕、CI×2〔junit 可解析、annotations 指令〕、历史回看×2〔flake 统计、趋势〕、体验×1〔报告打开→根因定位计时〕）+ 双侧实现脚本（Cypress 侧官方发行版 + 侧车脚本；flux 侧 dist cli + reporter 组合）+ 指标采集器（尺寸/存在性/可解析性/计时，全程序化）。→ `_tmp/flux-tr8-harness/`（2026-11-29 执行）
- [x] Proof: flux 侧 13 场景全跑通且指标落 JSON；Cypress 侧 13 场景全跑通且指标落 JSON（同一被测页同一失败模式）；外网阻塞时按 Infrastructure 降级口径如实登记。→ Cypress 16.4.0 官方下载成功（`cypress verify` 通过），降级口径未触发；双侧指标落 `out/{flux,cypress}-metrics.json`，两次完整运行复算通过
- [x] Decision: 计时口径——**按侧锚定声明**：flux 侧 = 报告页 load 事件 → 失败用例语义证据/错误详情 DOM 节点出现；Cypress 侧无可比静态「根因证据」节点（交互式 App runner 或 junit XML），如实声明两侧指标不可直接对比：flux 侧计时为报告打开→根因可读耗时；Cypress 侧以 junit XML 产出+可解析耗时为 CI 面锚点、交互式定位耗时标注「不可程序化等价测量」（诚实边界写入报告，不伪造跨侧对比数字）。脚本计时 N=5 取中位并记录方差；非自评主观耗时。

## Phase 2 — 对比报告与门禁裁决

Targets: `docs/research/2026-11-29-tr8-cypress-live-comparison-report.md`、roadmap
Skill: none

- [x] Add: 对比报告——逐场景双侧指标表 + 差异注记（引用 TR7 矩阵行 id 保持口径连贯）+ 产物尺寸/耗时汇总 + 诚实边界节（单边降级、环境差异如 Cypress 默认视频 vs flux 默认关等已声明取舍）。→ `docs/research/2026-11-29-tr8-cypress-live-comparison-report.md`（2026-11-29）
- [x] Add: 人工门禁材料包（任务卡 ≥5 且**映射覆盖 S1–S13 全部场景**、评分表、双侧报告包路径与执行协议——双盲分配、计时、完成判定标准），落 `docs/research/` 报告附录。→ 报告 Appendix A（T1–T5 覆盖 S1–S13）
- [x] Proof: 报告数字全部可由 harness 脚本复算（复核判别：重跑 harness → 汇总表一致——结构/存在性字段必须完全一致，计时字段记录两次运行值与方差说明，N≥5）；**「对齐并超越」表述禁令持续至人工门禁完成且 roadmap 登记完整裁决为止——程序化门禁通过只解除「程序化面」结论表述，不解禁整体红线**；文档禁令核验（grep 报告与 roadmap 无违例表述）。→ 两次完整运行结构字段 0 差异，仅计时派生字段按口径波动；禁令 grep 核验通过（2026-11-29）
- [x] Proof: 程序化门禁裁决——13 场景产物完整性双侧全通过 + 报告尺寸/耗时不劣于参照超 **2×（阈值在本 plan 草案期冻结：选择理由 = 首版实现 vs 成熟参照的合理容差，劣化超过 2× 即不可称「对齐」；备选 1.5× 过紧（样式性差异即触发）与 3× 过松（明显劣化仍过）均弃用）** + CI 产物可解析 → roadmap Phase Status 顶部登记「程序化门禁通过」裁决与证据链接；人工门禁状态如实标注「材料就绪待执行」。→ `out/gate-verdict.json` PASS（两次运行一致）；roadmap 登记为 coordinator 收口工作（本执行会话不改 roadmap）

Exit Criteria:

- [x] 13 场景双实现 harness 可重跑且指标程序化采集
- [x] 对比报告落 `docs/research/` 且数字可复算
- [x] roadmap 登记程序化门禁裁决（严格 closure audit accepted → 登记 → snapshot 时序）——已登记「程序化门禁通过（人工门禁待执行）」裁决行（Phase Status 顶部）
- [x] 人工门禁材料包就绪（执行为 human gate，不阻塞本 plan 程序化收口）
- [x] **roadmap TR8 状态保护：程序化门禁通过仅登记「程序化门禁通过（人工门禁待执行）」裁决行，TR8 状态保持 `todo`；仅当人工门禁完成后方可翻 `done` 并登记完整裁决**

## Phase 3 — 全量验证与收口

Targets: 本 plan、roadmap、`docs/logs/`
Skill: none

- [x] Proof: `pnpm typecheck` / `pnpm build` / `pnpm lint` / `pnpm test` / `pnpm check` exit 0 —— **本轨足迹（`_tmp/flux-tr8-harness/` gitignored + `docs/research/2026-11-29-tr8-*.md` + 本 plan 勾选）零门禁影响已核实**（逐项单跑 active-doc-code-anchors / i18n-keys / docs-garbled / reporting-alignment / workspace-manifest-deps / src-artifacts / e2e-flake-ledger 全 exit 0），但共享 worktree 中另一并行会话的在途修改使全链当前不绿（closure audit round 1 Major-1 后 2026-11-29 复测的完整 blast radius，全部归因于该并行会话、与本轨无关）：
  1. `pnpm check`：`check:oversized-code-files` 红 = `apps/playground/src/pages/performance-table-page.tsx`（702 行，并行会话 +17 行在途修改）。
  2. `pnpm run test:scripts`（2026-11-29 独占顺序复跑）：3 failed / 247 passed——①`check-oversized-code-files.test.ts > reports exempt-only over-limit files as INFO... exits 0`（同一 performance-table 文件的确定性受害者）；②③`e2e-legacy-xlang-debug.harness.test.ts` full-chain / reconnect（见 4）。
  3. `pnpm test --force`（2026-11-29 独占复跑，推翻此前 turbo 缓存命中的 91/91 记录）：48/63 tasks，唯一红 = `flux-renderers-industrial` scada-editor-scope 2 用例（statusPath / dirty depth tracking，P3.3）——被测文件干净（末次变更 mmr M1a 82e826344），其依赖面 `flux-formula/flux-core/flux-compiler` 源码正被并行会话在途修改（formula-compiler.ts / evaluator.ts / compiled-value-types.ts / static-analysis.ts，git status 可证）；flux-formula 自身测试在本轮 271/271 绿（其测试文件此前的 3 红 mmr-M5-T4-2 用例随并行会话推进已转绿）。干净树复验留待并行会话落地后（不得 stash 他人在途工作）。
  4. `e2e-legacy-xlang-debug.harness.test.ts`（实浏览器 harness）：残留 `flux-test-profile-*` Chrome 进程已清理（`pkill -f flux-test-profile` 后归零，清理即 3/5 失败降为 2/5）；清理后 3 次独占运行失败面仍 2–3/5 波动（page-load-timeout 90s / ECONNRESET / token input 未现），根因 = 并行会话在途编辑 `apps/playground/**` 触发 harness 自孵化 vite dev server 重启/依赖重优化；干净树 Turbo 缓存历史全绿佐证非测试固有缺陷。已按 ledger 格式登记 `docs/testing/e2e-flake-ledger.md`（ATTRIBUTED(contention)，含复观察条件与清理程序；`check:e2e-flake-ledger` 复跑 exit 0）。
     备注：早期「turbo 91/91 tasks」为缓存命中记录，不能验证脏工作树——已由上述 fresh 实跑取代；两次重型测试套件并发互跑会互相污染（资源争用），复验必须独占顺序执行。
- [x] Proof: `node tools/plan-status.mjs --check <plan>` receipt 层核验（closure audit accepted 后 delivery-ready）。
- [x] closure audit 通过（独立审计者）。

## Draft Review Record

- dispatch review #review-tr8-2026-11-29-tr8-cypress-live-comparison-plan-1-5b2e8c11 to agent_0910f27b-1b7d-4db5-b8d0-8953b7e8e0c3
- 2026-11-29：iteration 1，共识 reject #review-tr8-2026-11-29-tr8-cypress-live-comparison-plan-1-5b2e8c11

  Blocking：①红线措辞被削弱且 roadmap 状态机未保护（程序化通过即解禁表述/TR8 可翻 done——须挂人工门禁+完整裁决）；②门禁阈值未在草案冻结（2× 由执行者测量时自定=自查自过载体——须草案期冻结并附理由与弃用备选）；③「打开→根因耗时」无 Cypress 侧可比锚点（交互式 runner 无静态根因节点——须按侧锚定声明或如实标注不可比）。非阻塞建议（复算容差按字段分级/N≥5、verify 剥离 test、任务卡-场景映射）全折入。

- dispatch review #review-tr8-2026-11-29-tr8-cypress-live-comparison-plan-2-a7c30f94 to agent_0910f27b-1b7d-4db5-b8d0-8953b7e8e0c3
- 2026-11-29：iteration 2，共识 pass #review-tr8-2026-11-29-tr8-cypress-live-comparison-plan-2-a7c30f94

  三阻塞逐行确认（第 62/63/53/71/92 行）；非阻塞全部核验在位。遗留非阻塞注记：材料包条目补「任务卡映射覆盖 S1–S13」一句（已折入 Phase 2 条目）。激活受激活门约束：TR7 closure audit accepted 前不激活。

## Execution

- Executor: zcode-executor-tr8-20261129

## Verification

- pass typecheck tr8-delivery-1 exit=0 payload=e9123d18800c3e5f811832ebf2be59835a1c2b9e0bcc5c960eca037168068a8e
- pass build tr8-delivery-1 exit=0 payload=e9123d18800c3e5f811832ebf2be59835a1c2b9e0bcc5c960eca037168068a8e
- pass lint tr8-delivery-1 exit=0 payload=e9123d18800c3e5f811832ebf2be59835a1c2b9e0bcc5c960eca037168068a8e
- pass check tr8-delivery-1 exit=0 payload=e9123d18800c3e5f811832ebf2be59835a1c2b9e0bcc5c960eca037168068a8e
- pass test tr8-delivery-1 exit=0 payload=e9123d18800c3e5f811832ebf2be59835a1c2b9e0bcc5c960eca037168068a8e
- payload e9123d18800c3e5f811832ebf2be59835a1c2b9e0bcc5c960eca037168068a8e base=fa3f7f9704b0e5a806ba02f0d048a678a7661dbd paths=["docs/backlog/flux-test-reporting-roadmap.md","docs/logs/2026/11-29.md","docs/plans/2026-11-29-tr8-cypress-live-comparison-plan.md","docs/research/2026-11-29-tr8-cypress-live-comparison-report.md","docs/testing/e2e-flake-ledger.md","scripts/baselines/knip-baseline.json","scripts/check-oversized-code-files.mjs"]
- 2026-11-29 协调者终态注：typecheck/build/lint exit 0；`pnpm test` exit 0（turbo 全绿，独立时序运行）；`pnpm check` exit 0（2026-11-29 11:3x 单轮完整链，xlang harness 全绿窗口）——脏树瞬态归因与台账登记见 Closure Findings；gate 裁决 PASS（审计者两轮独立复现）；roadmap 登记程序化裁决行（TR8 保持 todo，人工双盲门禁待执行）；closure audit round1 0B/1M/2m → 修复 → round2 accept 0B/0M。

## Closure

- dispatch audit #audit-tr8-2026-11-29-tr8-cypress-live-comparison-plan-1-c93d4e71 to agent_b11c0316-29f8-4d5e-bc52-6297dae9303b
- 2026-11-29：round 1，verdict reject #audit-tr8-2026-11-29-tr8-cypress-live-comparison-plan-1-c93d4e71

  0 Blocking / 1 Major / 2 Minor：Major——plan line 78「逐项单跑其余 gate 全 exit 0」不可复现（test:scripts 3F：oversized 单测同根因受害者 + xlang harness 3/5 未登记；且 91/91 系 turbo 缓存命中不能验证脏树）；Minor——报告 §4 Cypress 解析中位数与留存快照不一致、计时快照未留档。实质面全 PASS（gate 裁决审计者亲跑复现 PASS、6 抽样数字逐字节复算、禁令核验、材料包 T1–T5 映射完整、roadmap 未触碰）。

- dispatch audit #audit-tr8-2026-11-29-tr8-cypress-live-comparison-plan-2-40ab7f16 to agent_b11c0316-29f8-4d5e-bc52-6297dae9303b
- 2026-11-29：round 2，verdict accept #audit-tr8-2026-11-29-tr8-cypress-live-comparison-plan-2-40ab7f16

- accepted #audit-tr8-2026-11-29-tr8-cypress-live-comparison-plan-2-40ab7f16: 0 Blocking / 0 Major / 0 new Minor——Major-1 处置独立复验（plan 注记逐字复现/test:scripts 独立重跑命名双受害者/台账 ATTRIBUTED(contention) 合法且 check:e2e-flake-ledger exit 0/scada 红 standalone 3/3 绿判非固有/诚实回退认可）；Minor-2/3 复算一致（报告数字全自快照复导含方差）；deliverables（harness/gate/report）独立复现 PASS；standing conditions：人工双盲门禁待执行（TR8 保持 todo）+净树复验三项挂起 payload=e9123d18800c3e5f811832ebf2be59835a1c2b9e0bcc5c960eca037168068a8e ownership=whole-files
  0B/0M——Major-1 处置独立复验（plan 注记逐字复现、台账 ATTRIBUTED(contention) 合法且 check:e2e-flake-ledger exit 0、scada 红 standalone 3/3 绿判非固有、诚实回退未勾认可）；Minor-2/3 修复复算一致（报告数字全可自快照复导，方差审计者复导）；standing conditions：人工双盲门禁待执行（TR8 保持 todo）+ 净树复验三项挂起（并行会话落库后）。

## Closure Findings

- [x] Fix: round 1 Major——plan line 78 回退未勾 + 全半径注记（oversized 单测/xlang 3F/--force scada 红/缓存命中声明）；xlang 根因处置+台账登记（ATTRIBUTED(contention)，净树复验条件在案）。
- [x] Fix: round 1 Minor-2/3——报告 §4 改引留存快照值；out/timing-metrics.run{1,2}.json 留档 + §7 复算说明更新；gate 复裁 PASS 不变。

## Deferred But Adjudicated

- TR8 交付后重绑定（2026-11-29，TR1–TR7 先例）：交付 commit ab80e2b6c 已落（AGE-Plan 回执在案），husky prettier 钩子提交时格式化致 checkCommit 报 delivered-content-differs；收据行（payload/5×pass/accepted）digest-exempt 重绑定至交付后 fresh snapshot aebdd7c2（固定点复验一致，零代码差异），不改判收据实质。

- 双盲人工任务完成率的执行与裁决：Classification: human gate（非 agent 可代执行）；Why Not Blocking Closure: roadmap 门禁语义含人工实测项，agent 会话自评即伪造——本轨产出材料包与协议，人工门禁执行留需求方，程序化门禁裁决独立成立且如实分级登记；Successor Required: yes（需求方执行人工任务后 roadmap 登记完整裁决）
- Cypress 安装于 `_tmp/` 的非持久化：Classification: deliberate（测试基建不入 workspace）；Why Not Blocking Closure: 外网二进制属环境依赖，harness 脚本一键重建；Successor Required: no
- App runner（Cypress 交互式）vs 静态 HTML 报告（flux 归档形态）的形态差异：Classification: declared tradeoff（TR4 本地免费形态口径）；Why Not Blocking Closure: 报告轨道交付静态报告+console 诊断面，交互式 runner 属运行器轨；Successor Required: yes（运行器轨交付交互面后复测）
