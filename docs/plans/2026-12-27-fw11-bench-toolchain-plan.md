---
status: active
mission: flux-runtime-performance
work-item: FW-11
verify: [typecheck, lint, test, check]
---

# 2026-12-27-fw11-bench-toolchain-plan FW-11：基准工具链产品化（m5-bench probe / collector / A-B interleave 提升到 scripts/bench）

> Source: roadmap `docs/backlog/flux-runtime-performance-roadmap.md` FW-11（2026-12-27 增量修订新增）；依据同日 playground M5 A/B 实测与 kernel 双后端微基准的测量工艺缺口——本轮全部测量靠 `_tmp` 临时脚本与手工 A/B 交错完成，不可复跑、不可进回归。
> Related: `docs/plans/2026-11-28-mmr-m5-static-analysis-perf-plan.md`（probe 原始出处，已收口）；`docs/architecture/performance-design-requirements.md` §M5-prereq Benchmark Contract（load <40 合同窗口径权威）；`scripts/bench/flux-cli-perf-harness.mjs`（bench harness 结构先例）；FW-12（kernel 微基准转正，独立后续 plan，不在本 plan 范围）。

## Current Baseline

- **probe**：`_tmp/mmr-m5-bench-probe.mjs`（2026-11-29 起）——经 `packages/flux-test-server/dist/launcher.js` 的 CDP launchBrowser 驱动 `window.__NOP_M5_BENCH__`（`apps/playground/src/pages/performance-table/m5-bench.ts`，P9 DEV 门控），输出单 run JSON（brackets: filter-input / scope-write / pagination-next 的 commits/totalCommitMs/p95CommitMs/wakeMedian + scroll fps + loadAverage）。硬编码默认输出 `_tmp/mmr-m5-bench-run.json`、默认端口 4175（`M5_BENCH_PORT` 可覆盖）、label 取 argv。功能完整但住在 `_tmp`，无测试。
- **3-run batch**：`_tmp/mmr-m5-bench-3runs.mjs` —— 连跑 3 次 probe，每 run 记录 load，输出 `<prefix>-summary.json`；load ≥40 跳过该 run。输出路径靠 argv 前缀（可参数化），但无静默窗等待、无覆写保护。
- **quiet-window collector**：`_tmp/wi11-m5-collect.mjs` —— 等待 load<25 后跑 3 次 probe。**已知缺陷**：输出路径硬编码 `_tmp/wi11-m5-bench-run{1,2,3}.json`，重跑即覆写历史 run 文件（2026-12-27 曾在覆写发生前终止才保住 WI11 原始数据，roadmap FW-11 明确点名修复）。
- **A/B interleave 手工工艺**（2026-12-27，`docs/logs/2026/12-27.md`）：同 HEAD 下手动编辑 `packages/flux-runtime/src/state-kernel/kernel.ts:46` 的 `DEFAULT_BACKEND`（signal↔stage-a）+ playground 入口临时补丁预注册 stage-A 复刻 → HMR 重载 → fresh browser 交错采样 stage-A/signal 各 3 probes（最小间隔 ~6s）→ 手工对比。stage-A 复刻注册补丁已还原，工作树零残留；工艺未固化。
- **合同口径**：load <40 才是合同数字（M5-prereq）；静默窗 load<25（wi11 collector 口径）。load 采样用 `uptime` 解析 1 分钟均值。
- **先例结构**：`scripts/bench/flux-cli-perf-harness.mjs` + `scripts/bench/lib/*` + root `package.json` script `bench:flux-cli`；`scripts/__tests__/*.test.ts`（vitest，root scripts 包，先例 `check-flux-cli-perf-baseline.test.ts` 等）。
- **gap**：上述三件工艺无一可复跑进回归；FW-1 复测（新 wake 口径 before 重录）与 FW-7/8/10 全部优化轮的测量都以其为前置。

## Goals

- probe / batch / collector 提升为 `scripts/bench/` 下可复跑、参数化（输出路径 / 端口 / label / runs 数 / load 阈值）、带覆写保护的一等工具，root `package.json` 暴露 `bench:m5` 入口。
- A/B interleave 模式产品化：驱动器自动完成 DEFAULT_BACKEND 翻转→HMR 等待→交错采样→翻转还原（git-clean 守卫）→噪声带判读汇总。
- 覆盖参数解析 / 覆写拒绝 / load 门控 / 汇总判读的单元测试入 `scripts/__tests__`（先红后绿）。
- 不进 `pnpm test` 默认门的 bench 执行面保持原样（测试只测纯逻辑与 CLI 合同，不 launch 浏览器）。

## Non-Goals

- FW-12 kernel 双后端派发微基准转正（独立 WI/plan）。
- m5-bench 页内采集逻辑变更（`m5-bench.ts` brackets/wake 计数面不动；FW-1 复测若需新口径采集参数，归 FW-1 复测 plan）。
- FW-1/FW-7/FW-8/FW-10 本身及其优化目标（FW-7 commits/击键 ≤2 等目标值仍在 Human Gate 1 待签核，本 plan 不绑定任何达标宣称）。
- stage-A 复刻的 playground 常驻注册（产品代码不新增 stage-A 通道；A/B 由驱动器侧补丁工艺承载，见 Phase 2 Decision）。
- e2e runner / flux-test-server 行为变更（只作为既有 launcher 的消费方）。

## Task Route

- Type: `implementation-only change`（仓库内工具脚本 + 测试 + package.json script，无产品行为变更）
- Owner Docs: `docs/architecture/performance-design-requirements.md`（§M5-prereq 合同口径，只读依据；若新增入口名，追加 dated-note 指注）
- Skill Selection Basis: Skill: none（无匹配可复用 skill；git 操作遵循 nop-git 纪律但无特殊流程）

## Infrastructure And Config Prereqs

- 运行 probe 需 playground dev server（默认 127.0.0.1:4175，`--port` 参数化）与已构建的 `packages/flux-test-server/dist/launcher.js`（`pnpm --filter @nop-chaos/flux-test-server build`）；probe/ab 驱动器在缺一时报错退出并提示两条前置命令。
- load 采样依赖 `uptime`（macOS/Linux 均可解析 `load averages?:`）；解析失败按 -1 处理并视为非合同窗。
- 无数据迁移；`_tmp` 历史文件一律不动（只读证据）。

## Phase 1 — probe/batch/collector 提升参数化

Targets: `scripts/bench/m5-bench-probe.mjs`, `scripts/bench/m5-bench-batch.mjs`, `scripts/bench/lib/m5-bench-args.mjs`, `scripts/bench/lib/load-window.mjs`
Skill: none

- [x] Add: `_tmp/mmr-m5-bench-probe.mjs` 逻辑提升为 `scripts/bench/m5-bench-probe.mjs`，CLI 参数统一解析入 `lib/m5-bench-args.mjs`：`--out <path>`（必填，默认拒绝指向已存在文件，`--force` 显式覆盖——修复 wi11-m5-collect.mjs 硬编码覆写缺陷的机制面）、`--port <n>`（默认 4175）、`--label <s>`、`--max-load <n>`（默认 40；超阈值时不 launch 浏览器、退出码 3、输出注明 "not a contract number"）。
- [x] Add: `lib/load-window.mjs` —— `readLoadAverage()`（uptime 解析，失败 → -1）与 `isContractWindow(load, max)` 纯函数，probe/batch/ab 共用。
- [x] Add: `_tmp/mmr-m5-bench-3runs.mjs` + `_tmp/wi11-m5-collect.mjs` 合并提升为 `scripts/bench/m5-bench-batch.mjs`：`--runs <n>`（默认 3）、`--quiet-load <n>`（默认 25，等待静默窗；`--no-quiet-wait` 退化为 3runs 的即刻采样+跳过语义）、run 间隔 `--cooldown-ms`（默认 20000）、输出前缀 `--out-prefix <path>`（逐 run `<prefix>-run<k>.json` + `<prefix>-summary.json`，沿用既有 summary 字段形状；已存在文件同样走覆写保护）。
- [x] Fix: collector 路径补齐 per-run「是否合同窗」显式字段（probe 输出已含逐 run `loadAverage`，缺的是 collector 侧 `isContractWindow` 布尔落盘）；两驱动器其余字段对齐 3runs 既有 summary 形状。
- [x] Proof: 先红后绿判别——`scripts/__tests__/m5-bench-args.test.ts` 覆盖：缺 `--out` 报错 / 已存在文件拒绝 / `--force` 放行 / `--max-load` 语义 / `--quiet-load` 与 `--no-quiet-wait` 互斥语义；`m5-bench-load-window.test.ts` 覆盖 uptime 三平台样例解析与 -1 回退。红证据（用例先行对未提升代码/未实现函数失败）与绿证据留 logs。
- [x] Add: root `package.json` 增 `"bench:m5": "node scripts/bench/m5-bench-batch.mjs"`（probe/ab 经 batch 参数或直接 node 调用，文档注记入 `--help`）。

Exit Criteria:

- [x] `node scripts/bench/m5-bench-probe.mjs --help` 与 `m5-bench-batch.mjs --help` 输出完整参数合同；对不存在文件/非法参数给出非零退出码与明确错误。
- [x] 覆写保护生效：对已存在的输出文件默认拒绝（exit≠0），`--force` 才覆写。
- [x] 无浏览器环境（无 dev server）时 batch 在启动前 fail-fast 并提示两条前置命令，不产生半截输出文件。
- [x] owner doc：`docs/architecture/performance-design-requirements.md` §M5-prereq 追加 dated-note 一行指向 `scripts/bench/m5-bench-*.mjs` 工具面（不改合同口径本身）。

## Phase 2 — A/B interleave 驱动器

Targets: `scripts/bench/m5-bench-ab.mjs`
Skill: none

- [x] Decision（拟制已定，executor 复核后落字）: backend 切换机制选**驱动器侧源翻转**——ab 驱动器在运行时对 `packages/flux-runtime/src/state-kernel/kernel.ts` 的 `DEFAULT_BACKEND` 行做受守卫的机械翻转（signal↔stage-a），每臂采样后立即 `git checkout -- <file>` 还原并校验 `git status --porcelain <file>` 为空。备选「playground 查询参数通道」被否：需产品代码新增 stage-A 注册面（Non-Goal）且扩大常驻面积。残余风险：翻转窗口内若进程被杀会残留脏工作树——驱动器启动时前置校验该文件 clean，且注册 `SIGINT`/`exit` 钩子兜底还原；stage-A 复刻预注册补丁同样由驱动器以受守卫补丁方式落/撤（补丁内容=2026-12-27 手工工艺的等价机械版，落点与撤点逐字节校验）。Executor 复核确认：翻转+入口补丁均由 `scripts/bench/lib/m5-bench-ab-core.mjs` 纯函数承载（单测逐字节往返），驱动器侧 git-clean 守卫 + SIGINT/exit 钩子双保险。
- [x] Add: `scripts/bench/m5-bench-ab.mjs` —— `--arms stage-a,signal`（默认，顺序=交错序）、`--probes-per-arm <n>`（默认 3）、`--min-gap-ms`（默认 6000，12-27 手工工艺）、每臂探测前：翻转源→等待 dev server HMR 就绪（轮询 playground 页面可达 + fresh browser 由 probe 每次 launch 天然保证）→跑 probe（复用 Phase 1 probe 模块）→还原源并校验 clean。汇总输出 `<out>-ab-summary.json` + 终端对照表（每 bracket 双臂 min/median + 噪声带判读：双臂 min 差落在 `--noise-band`（默认 15%）内判 "within-noise"，否则判 "delta"——判读是描述性输出，不构成达标宣称）。
- [x] Proof: `scripts/__tests__/m5-bench-ab.test.ts` 覆盖纯逻辑：臂序列展开 / 噪声带判读函数（within-noise 与 delta 两分支）/ 源翻转器的行匹配（对 fixture 文件翻转与还原逐字节往返）。浏览器/翻转真流程不在单测覆盖（标注 "verification scope limited"：真流程由 Phase 3 冒烟承担）。
- [x] Proof: 本机冒烟一次（dev server 起、`node scripts/bench/m5-bench-ab.mjs --probes-per-arm 1 --out _tmp/fw11-ab-smoke`——smoke 产物按 `_tmp` 纪律落在 `_tmp/`）：产出 ab-summary 且结束 时 kernel.ts 工作树 clean（`git status --porcelain packages/flux-runtime/src/state-kernel/kernel.ts` 为空）。

Exit Criteria:

- [x] 冒烟后源文件逐字节还原（git clean），summary JSON 含双臂逐 bracket 数据与判读字段。
- [x] 中断安全：驱动器异常退出不遗留翻转态（exit 钩子 + 启动前置校验双保险）。
- [x] No owner-doc update required（工艺固化记录归 `docs/logs/`）。

## Phase 3 — 测试接线与全量门禁

Targets: `scripts/__tests__/m5-bench-*.test.ts`, `docs/logs/2026/12-27.md`
Skill: none

- [x] Proof: `pnpm test:scripts -- m5-bench`（root script，vitest.scripts.config.ts 含 `scripts/__tests__`）新用例全绿；先红后绿证据链完整（Phase 1/2 的红证据随绿证据一并登记）。
- [x] Proof: 全量门禁 `pnpm typecheck` / `pnpm lint` / `pnpm test` / `pnpm check` exit 0（零新增红；新文件不触发 oversized-code-files / duplicates / knip 新命中——若有基线漂移按 dated-note 契约登记）。
- [x] Decision: record-note 评估——本 plan 为工具产品化，无产品缺陷；若固化工序中暴露非平凡根因（如 HMR 就绪判定），按 `docs/age-guides/lesson-writing.md` 评估 lesson，结论（含「无 note」）落 closure log。

Exit Criteria:

- [x] 新测试在 `scripts/__tests__` 落位且进默认 test 门（纯逻辑测试，不依赖浏览器/dev server）。
- [x] `docs/logs/2026/12-27.md` 增补 FW-11 收口条目（工艺提升 + 门禁结果 + record-note 评估结论）。
- [x] roadmap FW-11 状态由 coordinator 在 acceptance 后 tick（不在本 plan payload 内执行）。

## Execution

- Executor: fw11-exec

## Draft Review Record

- dispatch review #review-fw11-20261227-1-a3f81c52 to fw11-review
- 2026-12-27：iteration 1，共识 pass #review-fw11-20261227-1-a3f81c52
  - 冷启动可执行 PASS，全锚点对照 live repo 核实（kernel.ts:46 / probe·3runs·collector 默认值 / test:scripts + vitest.scripts.config.ts）。两条非阻塞意见：①Phase 1 Fix 项对 collector「逐 run load 落盘」的基线表述失准（probe 输出已含逐 run loadAverage，缺的是 is-contract-window 字段）——已按意见改写措辞；②无 `## Test Strategy` 节（format authority 模板不要求，Proof 项已承载 must-automate 档）——维持原状。

## Verification

- payload bb159540f944e3dbd34eba0cd76b55ac441ca248bc233ff8f5c17eaad25fd29b base=8b4f62e2f048b1db6cd88a54175f8f31ec50c805 paths=["docs/architecture/performance-design-requirements.md","docs/backlog/flux-runtime-performance-roadmap.md","docs/logs/2026/12-27.md","docs/plans/2026-12-27-fw11-bench-toolchain-plan.md","package.json","scripts/__tests__/fixtures/m5-bench-kernel-fixture.ts","scripts/__tests__/m5-bench-ab.test.ts","scripts/__tests__/m5-bench-args.test.ts","scripts/__tests__/m5-bench-load-window.test.ts","scripts/bench/lib/load-window.mjs","scripts/bench/lib/m5-bench-ab-core.mjs","scripts/bench/lib/m5-bench-args.mjs","scripts/bench/m5-bench-ab.mjs","scripts/bench/m5-bench-batch.mjs","scripts/bench/m5-bench-probe.mjs"]
- pass typecheck fw11-20261228-renew exit=0 payload=bb159540f944e3dbd34eba0cd76b55ac441ca248bc233ff8f5c17eaad25fd29b
- pass lint fw11-20261228-renew exit=0 payload=bb159540f944e3dbd34eba0cd76b55ac441ca248bc233ff8f5c17eaad25fd29b
- pass test fw11-20261228-renew exit=0 payload=bb159540f944e3dbd34eba0cd76b55ac441ca248bc233ff8f5c17eaad25fd29b
- pass check fw11-20261228-renew exit=0 payload=bb159540f944e3dbd34eba0cd76b55ac441ca248bc233ff8f5c17eaad25fd29b
- coordinator 复跑口径：`pnpm test:scripts` exit 0（479 passed / 2 skipped，含 30 例新用例）；`pnpm test` exit 0（93/93 tasks）；`pnpm check` 全链 exit 0（零新增红，无基线漂移）。executor 会话五门禁亦全 exit 0。披露：check:scanner-baselines 测试曾在两次与其他重负载 vitest 并发时瞬态失败（scanner 子进程竞争），无并发时立即复跑干净——判定为自致负载摩擦，非本 diff 缺陷。
- 提交摩擦对账：首次 `commit-plan --commit` 被 husky/lint-staged eslint 拒绝——fixture `m5-bench-kernel-fixture.ts` 的 `const DEFAULT_BACKEND` 触发 no-unused-vars；修复为 `export const`（保持 flip regex 匹配的行形不变，注释注明），ab 测试 30 例复绿（479/2 exit 0），四门禁 renew 复跑全 exit 0（runId fw11-20261228-renew），payload 重照（digest 以最终 --snapshot 输出为准）。
- closure audit 时点注：audit 派发时 check 复跑尚未出结果，audit 接受以「coordinator 须确认最终 exit 0 后再 commit」为条件——已确认（本行上方 pass check exit=0）。

## Closure

- dispatch audit #audit-fw11-20261227-1-b7e42d09 to fw11-audit
- accepted #audit-fw11-20261227-1-b7e42d09 closure audit pass——代码/合同/测试对照 live repo 亲验（含 `--max-load 0` exit 3 实跑、ab 守卫翻转 + SIGINT/exit 还原钩子、逐 run loadAverage+isContractWindow、30 纯逻辑用例非空洞、owner doc dated-note 语义零改动）；门禁绿（scripts 套件审计员独立复跑 479 passed/2 skipped exit 0；scanner-baselines 单次高负载瞬态失败、立即复跑干净，判可接受）；record-note 无 bug note/无 lesson 结论同意；payload=bb159540f944e3dbd34eba0cd76b55ac441ca248bc233ff8f5c17eaad25fd29b ownership=whole-files

## Deferred But Adjudicated

- `docs/logs/2026/12-27.md` FW-11 收口条目（Phase 3 exit criterion）：executor 按本轮 dispatch 约束不写 docs/logs，由 coordinator 在 closure log 落字（含 record-note 评估结论：无 bug note / 无 lesson——工具产品化无产品缺陷；实现中 HMR 就绪判定用轮询 dev server 可达即满足，无非平凡根因）。
