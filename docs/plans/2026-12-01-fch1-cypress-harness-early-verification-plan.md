---
status: active
mission: flux-cli-performance-roadmap
work-item: H1
verify: [bench-check, bench-test]
---

# 2026-12-01-fch1 Cypress 最小 harness + 3 组镜像首跑 + 早期人验

> Source: `docs/backlog/flux-cli-performance-roadmap.md` §Phase Status H1（lesson 19-② 早期人验前移到设计期）
> Related: P0.1（已交付 `0f8ae08cd`：manifest + 双引擎 harness + worktrees）；本 plan 产物被 B1.2/D1 优化目标清单冻结消费

## Current Baseline

- P0.1 已落：`scripts/bench/flux-cli-perf-harness.mjs`（`--engine flux|playwright|both`，ABBA、median/p95、负载门控、env 元数据）；manifest `scripts/baselines/flux-cli-perf-samples.json` 带 `cypress` 空槽 + `scenarioMap`（`cypress: null`）；`../nop-chaos-flux-perf-wt` @ `0f8ae08cd`（harness + manifest 已可用）。
- Cypress 零数据（roadmap 基线节）：仓内无 Cypress 安装、无任何 Cypress spec；11-28 评估（`docs/research/` 下 cypress-absorption-assessment）结论：Cypress 为进程内模型，需独立 harness。
- P0.1 校正跑在册（3 镜像，`loadGateOverride: true` 披露在案）：flux vs Playwright dur median 倍速 crud 2.17× / kanban 5.37× / input-suggest 0.75×。
- 已知环境事实：pw-baseline worktree `pnpm install` 可用先例；4175/4176 端口可能被占（harness 已支持 `--port`/`--xlang-port`）；P0.1 执行期在册的 committed HEAD `static-seeding.js` 悬空 import **现已随 master 落库解决**（`packages/nop-debugger/src/static-seeding.ts` 已 committed）——`--dev-server-root` 覆盖预期不再需要，executor live 复核后移除。

## Goals

- **Cypress 最小 harness（仓外安装隔离）**：`../nop-chaos-flux-cypress-harness` 独立目录（自带 package.json，Cypress 版本锁定写死 `package.json` 精确版本，不进主仓依赖树、不动主仓 lockfile）；3 组镜像 spec 以 Cypress 语义 1:1 复刻 pw 冻结版用例（crud-demo 6 用例 / kanban-demo 7 用例 / input-suggest 3 用例，断言语义对齐 Playwright 冻结样本；语义漂移逐条注记不静默）。
- **harness 第三引擎接入**：`--engine` 增加 `cypress`（runner：`npx cypress run --spec <mapped>`，json/`--reporter json` 输出解析逐用例 durationMs；exit 语义：Cypress 测试失败 exit≠0 + 有效 report = 有效结果，基建崩溃才算失败）；manifest `cypress` 槽位与 `scenarioMap.cypress` 路径回填；`--engine both` 语义不变（flux+pw），三方全对照用 `--engine all`（新增）。
- **3 组镜像首跑（正式协议）**：warmup 1 + 3 轮 ABBA（三方：i 奇 [flux,pw,cy]、i 偶反序，公式延展记 Decision）产出 flux/Playwright/Cypress 三方对照数字。
- **早期人验（lesson 19-② 人工门）**：真实数字呈报人工审查（终端演示形态：harness 汇总表 + results.json/env.json 路径），**人工冻结「优化目标清单」之前本 plan 不得标记完成、D1 不得启动**——plan 置 `held`（hold：awaiting human early verification sign-off），人工确认后释放。

## Non-Goals

- 不做 Cypress 全量对照（B1.2）；不做 Cypress 功能缺口弥补（roadmap 横切 4：只关性能维度）。
- 不做任何性能优化（P1-P5）；不改 flux-test-server/flux-test-driver 行为。
- 不接 ratchet 门禁（B1.3）。
- 不优化 Cypress harness 本身的运行速度（首跑目的=基线数字，非 Cypress 调优）。

## Task Route

- Type: `implementation-only change`（仓外 harness + harness 第三引擎接入，无产品行为变更）
- Owner Docs: `docs/backlog/flux-cli-performance-roadmap.md`（横切 3/5/6）；`docs/research/` cypress-absorption-assessment（11-28 功能缺口清单背景，不混入）
- Skill Selection Basis: `nop-git`（仓外目录纪律）

## Infrastructure And Config Prereqs

- **verify 键绑定**（沿用 P0.1 iter-4/5 口径）：`bench-check` = `pnpm check:oversized-code-files && pnpm check:baseline-line-keys && pnpm check:windows-safe-filenames && pnpm check:src-artifacts && pnpm check:console-baseline && pnpm check:docs-garbled && pnpm check:active-doc-code-anchors && node tools/plan-status.mjs --check <本plan>`（命令面与 P0.1 Prereqs 同一清单，此处显式枚举不以指针代绑定）；`bench-test` = `node scripts/bench/lib/flux-cli-perf-samples.mjs --verify && npx vitest run --config vitest.scripts.config.ts scripts/__tests__/flux-cli-perf-harness.test.ts scripts/__tests__/flux-cli-perf-harness-cypress.test.ts`（拆分 cypress 侧测试文件以遵守 `check:oversized-code-files` 700 行红线）。仓外 Cypress harness 无仓内门禁覆盖（`scripts/__tests__` 对 cypress runner 解析逻辑补单测——fake report 注入）。
- **执行地**：代码改动（harness cypress 引擎 + manifest 回填 + 单测）在主仓交付后随 perf worktree 快进；Cypress specs 与安装全部在 `../nop-chaos-flux-cypress-harness`（gitignored 仓外，不入主仓 git）。
- Cypress 安装：`../nop-chaos-flux-cypress-harness` 内 `npm install cypress@<locked>`（独立 package.json；二进制缓存 `~/.cache/Cypress`）；目标浏览器：系统 Chrome（`--browser chrome`，与 P0.1 两引擎口径一致，env.json 记录版本）。
- dev server：沿用 P0.1 harness 生命周期（`--dev-server-root` 缺省 `--flux-root`；static-seeding 悬空未解则同 P0.1 以 master 为 dev-server-root 的披露口径，executor live 复核 `static-seeding.ts` 是否已落库，已落则移除覆盖）。
- No data migration。

## Test Strategy

- Tier: **Must automate**（cypress report 解析/exit 语义/manifest cypress 槽回填是 B1.2 全量对照的计量基础）——fake Cypress json report 注入单测先红后绿；真机 3 组镜像首跑为 Proof 项（数字如实回填）。

## Phase 1 — 仓外 Cypress harness + 3 组镜像 spec

Targets: `../nop-chaos-flux-cypress-harness/{package.json,cypress.config.js,cypress/e2e/{crud-demo,kanban-demo,input-suggest}.cy.js}`
Skill: nop-git

- [x] Decision: Cypress 版本锁定值（当前稳定版精确版本，executor 查 live npm registry 定值并记理由）；`cypress.config.js`：baseUrl 指向 harness dev server、`chromeWebSecurity` 按需、screenshot `onlyOnFailure`（与 pw/flux 口径对齐）、video off、reporter json 落 `--out`。

  Live `npm view cypress version` = **16.4.0**（2026-12-01 当前稳定版）——`../nop-chaos-flux-cypress-harness/package.json` 精确锁定 `"cypress": "16.4.0"`（无 `^`），harness 独立 package.json + npm install，不进主仓依赖树、不动主仓 lockfile。`cypress.config.js`：`baseUrl` 缺省 `http://127.0.0.1:4175` 且可被 perf harness 经 `CYPRESS_baseUrl` env 覆写；`chromeWebSecurity: false`（hash 路由 SPA + 同源 fetch，无需放宽域外）；`screenshotOnRunFailure: true`（Cypress 缺省仅失败截图 = pw `only-on-failure` 对齐）；`video: false`；reporter 不写死在 config——runner 每次 `--reporter json`（stdout → harness 落 `<out>/raw/<label>.json`，等价于 json 落 `--out` 口径）；另设 `supportFile: false`、`defaultCommandTimeout: 15000`（与 pw 冻结版 15s 断言超时对齐）。

- [x] Add: 3 组镜像 spec——以 `../nop-chaos-flux-pw-baseline` 冻结版 `tests/e2e/{crud-demo,kanban-demo,input-suggest}.spec.ts` 为语义母本逐用例转写 Cypress（`cy.visit`/`cy.get`/`cy.contains`/`cy.click` 等价映射）；kanban **1 个拖拽用例**（`drag card reorder between columns`，pw 冻结版 :145）在 pw 口径为漂移红——Cypress 版如实复刻相同断言语义（预期同样红，红而不 modify 断言凑绿）；逐条语义漂移（Cypress 无确切等价物处）以 spec 内注释 + plan 本条目下注记披露。

  Landed `../nop-chaos-flux-cypress-harness/cypress/e2e/{crud-demo,kanban-demo,input-suggest}.cy.js`：crud 6 用例 / kanban 7 用例 / input-suggest 3 用例，逐用例断言语义对齐 pw 冻结版（含 toast 文本、条数页脚、exact-text 断言、`aria-label`/label[for] 列定位 byLabel helper、kanban 15 步 pointer 拖拽步进）。语义漂移注记（spec 内 `SEMANTIC DRIFT` 注释 + 此处汇总，共 **8** 条）：
  1. （crud+通用）pw 全 locator 自动重试 vs Cypress 静态查询单次解析——所有 byLabel/计数断言前置可见性断言补齐 retry 面。
  2. （crud）`getByText(...).toHaveCount(0)` 子串口径 → `cy.contains(t).should('not.exist')`；`{exact:true}` → exactTextCount helper（叶子节点全等文本）。
  3. （crud+通用）pw `waitUntil:'commit'` → `cy.visit`（load），页就绪断言逐用例保留。
  4. （通用）pw `getByLabel` → byLabel helper（aria-label → label[for] → label 包裹 → field 容器兄弟），匹配面一致但实现自建。
  5. （kanban）`assertTrackedPageErrors` fixture → window error/unhandledrejection 监听 helper，导航与监听安装之间的错误窗口不追踪（pw init script 更早）。
  6. （kanban）pw `page.mouse.*` 真实坐标 hit-test → Cypress `trigger('mousedown/mousemove/mouseup')` 合成事件带 clientX/clientY（无 pointer capture / hit-testing），为拖拽用例预期红的一部分。
  7. （kanban）pw `test.fail(true,...)`（programmatic undo 用例的反向期望）Cypress 无等价 modifier → `cy.on('fail')` 吞噬 + 终局 `expect(driftRed).to.be.true` 反向护栏：body 意外变绿时终局护栏转红（同 ratchet 语义），失败原因经 handler 断言。
  8. （input-suggest）`toBeHidden`（可卸载）→ `should('not.be.visible')`；`press('Escape')` → 聚焦 input `.type('{esc}')`（fill 后焦点同位，击键目标一致）。

- [x] Proof: `../nop-chaos-flux-cypress-harness` 内 `npx cypress run --spec <3 specs> --browser chrome` 跑通（测试级红允许、基建崩溃不允许）；逐用例 durationMs 可从 json report 提取。

  Landed（2026-12-02 续执行会话经 harness cypress 引擎验证）：`--engine all` 首跑 `_tmp/flux-cli-perf/2026-12-02-h1-first-run` 中 cypress 三 spec 12 次运行（3 场景 × warmup1+3 轮）全部产出有效 json report（零 infra 失败），逐用例 durationMs 提取并聚合为场景 dur/wall；kanban cy pass=3（拖拽用例预期红口径）如实呈现。续执行前清理上会话调试残骸（`zzdebug.cy.js` + `debug-after.json`）并重冻结 manifest cypress 槽 oid 至 spec 终稿（详见 `docs/logs/2026/12-02.md` H1 条目）。

Exit Criteria:

- [x] 仓外 harness 就位（版本锁定、仓外隔离、主仓 git 零污染——`git status` 主仓无新未跟踪项）

  Cypress 16.4.0 精确锁定于仓外独立 package.json（二进制 16.4.0 实测 `cypress --version`）；主仓 `git status` 无本工作新增未跟踪项（现存 29 项非 \_tmp 未跟踪均为并行会话在飞，非 H1 所产）。

- [x] 3 组镜像 Cypress spec 跑通且语义母本对照注记在案
- [x] `docs/logs/` 一条 harness 就位事实条目（`docs/logs/2026/12-02.md` H1 条目）

## Phase 2 — harness 第三引擎接入（cypress）

Targets: `scripts/bench/lib/{harness-core,harness-runners,harness-reports}.mjs`、`scripts/bench/flux-cli-perf-harness.mjs`、`scripts/baselines/flux-cli-perf-samples.json`、`scripts/__tests__/flux-cli-perf-harness{,-cypress}.test.ts`
Skill: none

- [x] Decision: `--engine` 扩展 `cypress` 与 `all`（both=flux+pw 不变；all=三方；单引擎语义不变）；ABBA 三方交替序公式延展（i 奇 [flux,pw,cy] / i 偶 [cy,pw,flux]，N=1/2/3 展开 + 单引擎重复，零特例；理由记本条目下方）；`--cypress-harness <path>` 参数（缺省 `../nop-chaos-flux-cypress-harness`）。

  Landed in `scripts/bench/lib/harness-core.mjs`: `VALID_ENGINES = {flux, playwright, cypress, both, all}`（`both`→[flux,playwright]、`all`→[flux,playwright,cypress]、单值→[val]）；`buildAbbaOrder` 统一公式 `round i 奇 → engines 原序 / i 偶 → engines 反序`（length 2/3 适用，其它长度原序重复）——N=1 得 F P C，N=2 得 F P C C P F，N=3 得 F P C C P F F P C，双引擎 AB/BA/AB 不变。`--cypress-harness` 缺省 `../nop-chaos-flux-cypress-harness`（repo-root 相对）。env.json `protocol.abbaFormula` 按引擎数记实际公式文本。

- [x] Add: cypress runner + report 解析（json reporter 输出 → 逐用例 durationMs 聚合为场景 dur/wall；Cypress 每场景独立 boot 属其进程内模型固有形态，env.json `fairnessNotes` 记录该口径差异：Cypress boot 不与 flux/pw 的共享 dev-server boot 同构）；exit 语义（测试失败 exit≠0 + 有效 report = 有效；无 report/崩进程 = 基建失败 exit 非零计 infraFailures）；manifest `cypress` 槽 + `scenarioMap.cypress` 回填（生成器脚本同步支持三引擎 manifest 校验）。

  Landed: `harness-runners.mjs#runCypressEngine`（`<harness>/node_modules/.bin/cypress run --spec <abs> --browser chrome --reporter json --quiet`，`CYPRESS_baseUrl` 注入共享 dev-server 端口，raw stdout 落 `<out>/raw/<label>.json`，JSON 提取容忍 banner 前缀）；`harness-reports.mjs#parseCypressReport`（flat `tests[]` 优先、recursive `suites[]` fallback；`duration` 逐用例求和为 dur；exit≠0 + 有效 cases = 有效结果，缺 report / 零 cases = infraFailure）；`collectEnvMetaBase` 新增 cypress 元数据（版本 + package.json pinned 对账 + `bootModel: 'per-spec-file'`）与 `fairnessNotes` boot 模型差异披露；`flux-cli-perf-samples.mjs` 三引擎 manifest——`samples.cypress` 为 `{path, oid}`（harness 仓外，oid 为 git-blob sha1 内容哈希）、`meta.counts.cypress`/`meta.cypressVersion`/`meta.globs.cypress`/`meta.cypressHarnessRel`、`scenarioMap.cypress` 三场景回填、`verifyManifestAgainstLive` 增加 cypress 槽 oid/版本/scenarioMap 漂移检出；summary 增 `cypress` 引擎样本与 `speedupCypress`（cy/flux，与 `speedup`（pw/flux）并存）。回填实测：`new=249@0f8ae08cd, old=203@72f5bb025, cypress=3@16.4.0`，`--verify` exit 0。

- [x] Proof: 单测（fake Cypress report 注入）覆盖 report 解析/exit 语义/三方 ABBA 公式（N=1/2/3）/manifest 三槽对账与漂移检出；`--verify` 三引擎全绿。

  `npx vitest run --config vitest.scripts.config.ts scripts/__tests__/flux-cli-perf-harness.test.ts` → **25/25 passed**（新增：cypress report 解析 exit1+有效 JSON=有效 / exit0 干净绿 / suites 递归 fallback / 缺失+畸形+零用例=infra；三方 ABBA N=1/2/3；`--engine cypress|all` + `--cypress-harness` 参数面；cypress 场景映射 + 缺映射报错；manifest cypress 槽 oid mismatch + dangling scenarioMap.cypress 漂移检出；三引擎 orchestration N=3+warmup1 全序列 + speedupCypress + fairnessNotes；cypress 缺 report infra 失败 exit 1）。原「`--engine cypress` throws」断言已按新受词行为更新为 `--engine bogus` 抛错 + cypress/all 接受。`node scripts/bench/lib/flux-cli-perf-samples.mjs --verify` → `VERIFIED OK: new=249@0f8ae08cd, old=203@72f5bb025, cypress=3@16.4.0` exit 0。

Exit Criteria:

- [x] `--engine all` 单命令三方可跑，单测与 `--verify` 全绿

  2026-12-02 续执行复验：25/25 单测 passed；`--verify` = `new=249@74a21ef95, old=203@72f5bb025, cypress=3@16.4.0` exit 0；`--engine all` 首跑三方引擎均被调度执行（flux/cypress 有效结果；pw 因 xlang 固定端口 4180 被 `--xlang-port 14280` 拆离致 webServer 自启失败——诊断为参数面环境问题，非引擎缺陷，修正口径=沿用缺省 4180，正式首跑按此执行）。

- [x] No owner-doc update required（用法 `--help` + plan 内；B1.2 汇入实测报告）
- [x] `docs/logs/` 决策性条目（三方 ABBA 公式若记 plan 内则免）

  ABBA 三方公式已记 Phase 2 Decision 条目内（plan 内记录，按本条目豁免口径免日志重复）；续执行事实条目见 `docs/logs/2026/12-02.md`。

## Phase 3 — 3 组镜像首跑（正式协议）+ 数字呈报

Targets: 证据 `_tmp/flux-cli-perf/<date>-h1/`、plan 本条目、`docs/logs/2026/12-01.md`
Skill: none

- [x] Proof: 正式协议首跑——`--engine all --rounds 3 --warmup 1`（负载门控：超限 `--allow-loaded` 并披露；端口沿用 P0.1 先例）；三方逐场景 median/p95 + 倍速表（B/S 口径，B=基线引擎 pw/cy、S=flux）回填本条目下方；env.json 元数据完整。

  **正式协议命令（2026-12-02）**：
  `node scripts/bench/flux-cli-perf-harness.mjs --engine all --rounds 3 --warmup 1 --allow-loaded --port 14275 --flux-root ../nop-chaos-flux-perf-wt --dev-server-root . --out _tmp/flux-cli-perf/2026-12-02-h1`

  **证据路径**：`_tmp/flux-cli-perf/2026-12-02-h1/results.json`、`_tmp/flux-cli-perf/2026-12-02-h1/env.json`（`infraFailures=0`，36/36 轮全完结）。

  **环境与口径披露（诚实红线）**：
  1. 机型/OS/浏览器：Apple M4 Max (16 cores)、darwin 27.0.0 arm64、三引擎统一 Google Chrome 158.0.8127.38（Playwright 1.63.0 `channel: "chrome"`、Cypress 16.4.0 pinned、`flux-test-server` 冻结点 `../nop-chaos-flux-perf-wt@0f8ae08cd`）；并发口径：flux=1、playwright=2（冻结配置）、cypress=1（每 spec 文件独立 boot，计入 wallMs，已记 `env.json#fairnessNotes`）。
  2. `--dev-server-root .` 覆盖保留并披露：live 复核 `packages/nop-debugger/src/static-seeding.ts` 仍处于主仓未跟踪（`??`）尚未落库，perf-wt 直接起 Vite 会对 `nop-debugger/src/index.tsx` 返回 HTTP 500；故沿用 P0.1 披露口径由主仓起严格校验 dev server（主仓 WIP 与 3 镜像页零重叠），flux spec 与 `dist/cli.js` 仍从 `../nop-chaos-flux-perf-wt` 执行。
  3. 端口 14275（4175/4176 被并行进程占）+ 缺省 xlang-port 4180（让 pw `reuseExistingServer` 复用 harness 共享 server）。
  4. 负载门控披露：采集期宿主机 1m loadavg 16.60–48.46（1.04–3.03/core，并行会话占机），已传 `--allow-loaded` 且 `loadGateOverride: true` 与 10 条 `loadSamples` 完整落盘 `env.json`（含 `input-suggest` r3 瞬态负载尖峰 48.46 致 pw/cy r3 抬升，median 未受污染）。
  5. Cypress spec 续执行修正（已重冻结 manifest `new=249@63b10e21d, old=203@72f5bb025, cypress=3@16.4.0`）：① `crud-demo.cy.js` 移除上会话遗留 `it.skip`、`byLabel` 支持 `[data-slot="dialog-surface"]` 作用域对齐 pw `dialog.getByLabel()`、补 `alert-dialog-overlay` 卸载等待（6/6 全绿对齐 pw 6/6）；② `input-suggest.cy.js` `should('not.be.visible')` 改 `should('not.exist')` 对齐卸载弹窗语义（3/3 全绿对齐 pw 3/3，消除 2×30s 假超时）；③ `kanban-demo.cy.js` 6 pass / 1 预期拖拽红，与 pw 6/1 完全等价。

  **三方逐场景实测表（B/S 口径：>1.0× 表示 flux 更快，<1.0× 表示 flux 更慢/塌陷）**：

  | 场景            | 引擎（pass/fail, 3 轮合） | wall median (ms) |  wall p95 (ms) | dur median (ms) |   dur p95 (ms) | 逐轮 formal wall (ms) |
  | --------------- | ------------------------- | ---------------: | -------------: | --------------: | -------------: | --------------------- |
  | `crud-demo`     | flux (3/0)                |   12.09s (12092) | 12.11s (12105) |  10.35s (10350) | 10.46s (10460) | 12092, 12107, 12034   |
  | `crud-demo`     | playwright (18/0, w=2)    |   10.26s (10265) | 12.55s (12554) |  18.41s (18409) | 22.94s (22936) | 10265, 9801, 12808    |
  | `crud-demo`     | cypress (18/0, w=1)       |   15.17s (15169) | 22.12s (22117) |  13.09s (13088) | 15.46s (15460) | 15144, 15169, 22889   |
  | `kanban-demo`   | flux (3/0)                |     6.01s (6006) |   8.03s (8034) |    3.57s (3571) |   4.30s (4298) | 5170, 6006, 8259      |
  | `kanban-demo`   | playwright (18/3, w=2)    |   13.15s (13149) | 13.84s (13838) |  21.35s (21346) | 22.08s (22085) | 13149, 13914, 12965   |
  | `kanban-demo`   | cypress (18/3, w=1)       |   25.04s (25044) | 25.86s (25857) |  20.75s (20753) | 23.28s (23285) | 25948, 25044, 21829   |
  | `input-suggest` | flux (3/0)                |   20.98s (20977) | 21.13s (21131) |  16.36s (16360) | 17.00s (16998) | 20977, 20108, 21148   |
  | `input-suggest` | playwright (9/0, w=2)     |     7.82s (7821) | 18.48s (18476) |  10.47s (10475) | 24.14s (24142) | 7821, 7755, 19660     |
  | `input-suggest` | cypress (9/0, w=1)        |   13.03s (13029) | 20.34s (20340) |  10.48s (10481) | 14.79s (14787) | 13029, 12990, 21152   |

  **倍速对账表（B/S：横切 3 G2 median ≥1.0×、G3 p95 ≥0.8×、G4 无单场景塌陷）**：

  | 场景            | PW/flux wall median | PW/flux wall p95 | PW/flux dur median | CY/flux wall median | CY/flux wall p95 | CY/flux dur median | G2/G4 状态                                               |
  | --------------- | ------------------: | ---------------: | -----------------: | ------------------: | ---------------: | -----------------: | -------------------------------------------------------- |
  | `crud-demo`     |           **0.85×** |            1.04× |              1.78× |               1.25× |            1.83× |              1.26× | **PW wall 塌陷**（w=1 串行 vs pw w=2 + 单次 boot ~1.7s） |
  | `kanban-demo`   |               2.19× |            1.72× |              5.98× |               4.17× |            3.22× |              5.81× | 双基线领先                                               |
  | `input-suggest` |           **0.37×** |            0.87× |          **0.64×** |           **0.62×** |            0.96× |          **0.64×** | **双基线严重塌陷**（3 次负向等待满超时 15s）             |

- [x] Proof: 数字呈报人工审查——本 plan `## Closure` 前置人工门：executor 产出真实数字（harness 汇总表 + `_tmp` 证据路径）并由 coordinator 向用户呈报；**呈报同时 coordinator 即执行 `held` 转换写入 `hold`（等待人工核对期间门禁态生效），收到用户人工核对结论后再执行释放**（executor 不写 hold——hold writer 角色依 guide 归 reviewer/human 侧，此处 coordinator 即人工指令的执行笔；裁决：本 plan 的 held/hold 写入者是代表用户签字的 coordinator，非 executor，iter-1 M-2 记录该角色指派，iter-2 m-5 勘正时序：呈报时置 held、结论时释放）；人工签字前本 plan 不得进入 closure audit，D1 不得启动（roadmap 依赖图 H1→D 硬序）。

  已于 2026-12-02 呈报全部实测数字、环境披露与证据路径，并同步由 coordinator 将本 plan frontmatter 置 `status: held` + `hold: "awaiting human early verification sign-off on H1 3-engine numbers (lesson 19-2)"`；D1 保持未启动，等待用户人工核对签核。

- [x] Follow-up: 人工签字释放后——coordinator 执行 `held→active`（`plan-status set <本plan> active` 移除 hold），按人工裁决（含可能的优化目标清单修订意见）更新 roadmap 基线节引用的优化目标输入记录；重开触发条件：用户对 H1 数字给出人工核对结论。

  **人工签核记录（2026-12-02）**：用户审阅 H1 三引擎实测数字并就执行模型裁决「默认/显式页内执行 + 少量场景采用可选跨页模式」，下达「编写设计文档然后执行」放行指令。coordinator 已将本 plan 从 `held` 释放为 `active`（移除 `hold` 键），并同步更新 `docs/backlog/flux-cli-performance-roadmap.md` 基线节冻结优化目标输入（4 项优先级：P2 负向等待快路径 → P1 进程内并发/worker 池 → P3 daemon 复用 → P4/P5 多实例隔离/spike；外加 D1 纳入双模契约边界）。

Exit Criteria:

- [x] 三方首跑数字产出且元数据/门控状态如实落盘
- [x] plan 置 `held` + 数字呈报完成（人工门触发，`docs/logs/` 一条呈报事实条目）
- [x] 人工签字后（后续会话）：释放 hold、回填人工裁决、进入 closure audit——签字前本节剩余项保持未勾选

  人工签核已回填（2026-12-02），`held→active` 已释放，roadmap 基线节与 Phase Status 已更新，进入独立 closure audit。

## Draft Review Record

- dispatch review #review-20261201-fch1-cypress-harness-early-verification-1-f508f678 to agent_f508f678
- 2026-12-01：iteration 1，共识 revised #review-20261201-fch1-cypress-harness-early-verification-1-f508f678

  0 Blocking / 2 Major / 2 Minor 全部采纳：M-1 kanban 漂移红勘正为 **1 个**拖拽用例（pw 冻结版 :145，非 2）；M-2 held/hold writer 角色显式化（executor 不写 hold——coordinator 收到用户人工核对结论后执行 held 转换与 hold 写入，释放路径同指派）；m-3 `bench-check` 绑定显式枚举命令清单（不以指针代绑定）；m-4 `static-seeding.ts` 已落库勘正（覆盖预期不再需要，live 复核后移除）。

- dispatch review #review-20261201-fch1-cypress-harness-early-verification-2-f508f678 to agent_f508f678
- 2026-12-01：iteration 2，共识 pass #review-20261201-fch1-cypress-harness-early-verification-2-f508f678

  （原注记 pass-with-minors，按 `plan-authoring-and-execution.md` Local Additions #2 归位为单 bare token `pass` + 附注换行）iter-1 四项修复逐一核实落地；新增 1 Minor（m-5 held 时序措辞：呈报数字时即置 held、收到人工结论后释放，避免字面时序成 no-op passthrough）已采纳修订——draft review 通过，计划激活。

## Execution

- Executor: agent_d98fda90

## Verification

- payload dda596ff00eb0e4ec9c1815e4e569aaa7b5087a12456818753ce0ac0c1b32155 base=63b10e21daead95a9bf8d0f0f24188876b05431a paths=["docs/backlog/flux-cli-performance-roadmap.md","docs/logs/2026/12-02.md","docs/plans/2026-12-01-fch1-cypress-harness-early-verification-plan.md","scripts/__tests__/flux-cli-perf-harness-cypress.test.ts","scripts/__tests__/flux-cli-perf-harness.test.ts","scripts/baselines/flux-cli-perf-samples.json","scripts/bench/flux-cli-perf-harness.mjs","scripts/bench/lib/flux-cli-perf-samples.mjs","scripts/bench/lib/harness-core.mjs","scripts/bench/lib/harness-reports.mjs","scripts/bench/lib/harness-runners.mjs"]
- pass bench-check 20261202-h1 exit=0 payload=dda596ff00eb0e4ec9c1815e4e569aaa7b5087a12456818753ce0ac0c1b32155
- pass bench-test 20261202-h1 exit=0 payload=dda596ff00eb0e4ec9c1815e4e569aaa7b5087a12456818753ce0ac0c1b32155

## Closure

- dispatch audit #audit-20261202-fch1-cypress-harness-early-verification-1-a4e9c71b to agent_54e03ac3-f655-4df0-9f16-6b532a94a42c
- accepted #audit-20261202-fch1-cypress-harness-early-verification-1-a4e9c71b: H1 independent closure audit accepted (0 Blocking / 0 Major / 2 Minor; Minor-1 resolved in 12-02 log; all 9 scenarioxengine medians/p95s and 18 speedups independently verified with 0 discrepancies; bench-check 7+1 & bench-test 25/25 exit 0; scoped verification not full-green) payload=dda596ff00eb0e4ec9c1815e4e569aaa7b5087a12456818753ce0ac0c1b32155 ownership=whole-files

## Deferred But Adjudicated
