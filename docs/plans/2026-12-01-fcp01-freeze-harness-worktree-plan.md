---
status: active
mission: flux-cli-performance-roadmap
work-item: P0.1
verify: [bench-check, bench-test]
---

# 2026-12-01-fcp01 P0.1 基线冻结 + harness 固化 + worktree 创建

> Source: `docs/backlog/flux-cli-performance-roadmap.md` §Phase Status P0.1（R5 approved 2026-12-01）
> Related: B1 实测报告 `docs/research/2026-12-01-b1-speed-benchmark-flux-test-server-vs-playwright.md`；后续工项 H1/D1-D4/P1-P5/B1.1-B1.3 均消费本 plan 产物

## Current Baseline

- 旧引擎冻结点：commit `72f5bb025`（live 核实存在，`git log --oneline -1 72f5bb025` = E3 Wave 6 前）。**旧 Playwright spec 的实际 glob 是 `tests/e2e/**/_.spec.ts`（recursive；draft review R1 live 勘正：`tests/e2e/flux/_.flux-spec.ts`在该点已有 105 个早期迁移 flux-spec，非旧引擎样本）**——145 个`tests/e2e/_.spec.ts`+ 51 个`tests/e2e/component-lab/_.spec.ts`+ 7 个`tests/e2e/exploratory/\*.spec.ts`= 203（iter-2 live 勘正），含镜像场景`tests/e2e/{crud-demo,kanban-demo,input-suggest}.spec.ts`。B1 报告声明该点含 203 个旧 Playwright spec（漂移红在册，处置沿用 B1 口径：**测试级失败 exit≠0 但 JSON report 有效 ≠ harness 基建失败**，逐用例 duration 照计）。当前仓内无指向该 commit 的 worktree（live `git worktree list`：`.bare` + arc-gap/baseline/m5-before/master）。
- 新引擎样本：主仓 committed HEAD（`9a4a8d101`）`tests/e2e/flux/*.flux-spec.ts` live 计 **249** 个。在飞交叉披露：主仓并行会话 WIP（19 个 flux-spec + `apps/playground/src` + `packages/flux-test-server/src/console/*` 等），故新引擎冻结样本与运行基线均以 **committed HEAD** 为准，不从脏工作区跑数。
- B1 harness 现状：非固化。证据 `_tmp/b1-evidence/`（runs 历史 + 双方 report JSON，gitignored）由临时操作产生；无单命令脚本、无环境元数据落盘、无 warmup/交替采样协议、无机器负载门控。
- 场景名映射（两引擎路径共用逻辑场景名）：`crud-demo`/`kanban-demo`/`input-suggest` —— 新引擎 `tests/e2e/flux/<name>.flux-spec.ts`，旧引擎 `tests/e2e/<name>.spec.ts`；映射表写入 manifest `scenarioMap`。
- worktree 目标位：`../nop-chaos-flux-perf-wt`（主仓平级外部目录，roadmap 横切 1）。

## Goals

- **冻结可复现**：基准样本清单落为受控 manifest——`new` = committed HEAD 的 249 flux-spec（path + blob oid）；`old` = `72f5bb025` 冻结点 `tests/e2e/**/*.spec.ts` 203 项（path + blob oid，live 实测数与 B1 口径的核对结论如实登记，不得凑数）。manifest 存 `scripts/baselines/flux-cli-perf-samples.json`（tracked）；`cypress` 槽位（第三引擎）留给 H1 补录，本 plan 不建。
- **harness 单命令化**：`scripts/bench/flux-cli-perf-harness.mjs`——参数化场景集、双引擎可跑、逐轮结果落 JSON、环境元数据落盘、warmup + ABBA 交替采样、机器负载门控、median **与 p95** 汇总（p95 为 B1.1/横切 3-G3 必需，一次到位）。
- **执行 worktree 就位**：`../nop-chaos-flux-perf-wt`（分支 `perf/flux-cli-v2`）+ 旧基线 `../nop-chaos-flux-pw-baseline` @ `72f5bb025`；主仓在飞 WIP 不入 worktree。
- **committed-HEAD B1 校正数**：按 roadmap 基线节要求，以 committed HEAD spec 集重跑 3 组镜像场景正式协议（warmup 1 + 3 轮 ABBA），产出校正后数字（全量 249 的对照仍归 B1.1）。

## Non-Goals

- 不实现任何性能优化（P1-P5）；不改 `flux-test-server`/`flux-test-driver` 运行时行为。
- 不接入 `pnpm check` 门禁、不写 `scripts/baselines/flux-cli-perf.json` ratchet 基线（B1.3）。
- 不安装 Cypress、不做 Cypress 对照（H1/B1.2）。
- 不跑全量对照（B1.1）；本 plan 只要求 harness 在 3 组镜像场景冒烟 + 正式协议跑通。

## Task Route

- Type: `implementation-only change`（脚本 + manifest + worktree 编排，无产品行为变更）
- Owner Docs: `docs/backlog/flux-cli-performance-roadmap.md`（横切 1/3/6/8）；B1 报告（方法口径来源）
- Skill Selection Basis: `nop-git`（worktree 创建与提交纪律）

## Infrastructure And Config Prereqs

- **verify 键绑定**（iter-4 范围修订：全链 `pnpm check`/`pnpm test:scripts` 因并行会话在飞 WIP/WT10-13 预存债 exit=1——修复 P0.1 自有 16 项 knip 命中归零后零本 plan 文件涉入，全链 exit=1 与逐门归因如实记录于 §Verification；verify 键改绑 P0.1 相关面可绿命令集，范围收窄经 draft reviewer iter-4 确认）：`bench-check` = `pnpm check:oversized-code-files && pnpm check:baseline-line-keys && pnpm check:windows-safe-filenames && pnpm check:src-artifacts && pnpm check:console-baseline && pnpm check:docs-garbled && pnpm check:active-doc-code-anchors && node tools/plan-status.mjs --check docs/plans/2026-12-01-fcp01-freeze-harness-worktree-plan.md`（P0.1 新增文件相关的全部可绿门禁；另附 `pnpm check:knip-baseline` 零 P0.1 命中实证——因预存 `packages/` 22 项债整体仍 exit=1 故不入聚合 `&&` 链，但输出零 `scripts/bench`/`flux-cli-perf` 命中）；`bench-test` = `node scripts/bench/lib/flux-cli-perf-samples.mjs --verify && npx vitest run --config vitest.scripts.config.ts scripts/__tests__/flux-cli-perf-harness.test.ts`（manifest 对账 + harness 全部单测）。
- **交付/分支契约**（draft review R1 B-3 定）：本 plan 全部 tracked 产物（plan 本体、manifest、harness 脚本与测试、roadmap tick、log）在**主仓 master** 上经 `tools/commit-plan.mjs --commit` 单次交付；`perf/flux-cli-v2` 分支先以交付前 master HEAD 为基创建（Phase 2），交付提交落地后 coordinator 立即在 perf worktree 内 `git merge --ff-only master` 快进到含 P0.1 产物的 commit（若有并行提交插入则改 rebase 并记录）。H1/B1.1/P1-P5 由此在 perf worktree 内拿到 manifest + harness。
- **dev server 协议**（两引擎共享，B1 方法节口径）：port 4175，env `__FLUX_STRICT_VALIDATION__=true __FLUX_FAIL_ON_SCHEMA_DIAGNOSTICS__=true PLAYWRIGHT=true`；`CI` 未设时旧 config 允许复用既有 server；另需 xlang mock server port 4180（`node tests/e2e/xlang-debug-mock-server.mjs`，旧 config 第二 webServer）。harness 负责拉起/健康检查，不依赖 Playwright webServer 协议。
- **浏览器口径**：新引擎（flux-test-server launcher）用系统 Chrome；旧引擎 Playwright 在 macOS 用其自带 Chromium（`72f5bb025:playwright.config.ts` 仅 Windows 设 `channel:'chrome'`）——env.json 分别记录两引擎真实浏览器版本（executablePath/version），不混写。截图公平口径：旧引擎 config 为 `screenshot:'only-on-failure'`；新引擎 CLI 显式传等效模式（`packages/flux-test-server/src/cli.ts` `--screenshot` 支持 modes，executor 以 live 参数面为准；若不支持 only-on-failure 则取最接近模式并在 env.json `fairnessNotes` 记差异）。
- **flux 引擎运行根**：committed HEAD 干净执行根 = `../nop-chaos-flux-perf-wt`（Phase 2 创建后即含 HEAD 代码，`pnpm install` + `pnpm --filter @nop-chaos/flux-test-server build` 前置）；harness 参数 `--flux-root <path>` 指定（缺省主仓根）；**指定 `--flux-root` 时 dev server（4175）与 xlang mock server（4180）亦以 `--flux-root` 为 cwd 拉起**，主仓在飞 WIP 不泄漏进校正跑（iter-2 勘正）。相对依赖 spec（如 `a11y-axe-baseline.flux-spec.ts` → `../__fixtures__/`、`playground-entry-pages.flux-spec.ts` → `../../../apps/playground/src/route-model`）要求整树物化而非单文件 `git show`——perf-wt 即整树干净物化。
- 本机 pnpm 环境；旧基线 worktree 内 `pnpm install`（旧依赖树，含 `@playwright/test` 1.63）由 Phase 2 显式执行；缺失时 harness 明确报错不静默降级。
- No data migration。

## Test Strategy

- Tier: **Must automate**（harness 纯逻辑是后续所有实测数字与 B1.3 门禁的计量基础，错算即全链失真）——参数解析/ABBA 交替序公式/median+p95 汇总/负载门控判定/JSON shape 校验以注入 fake runner 的单测先红后绿落 `scripts/__tests__/flux-cli-perf-harness.test.ts`；真机冒烟与正式协议跑通为 Proof 项（非门禁，数字如实回填）。

## Phase 1 — 样本冻结 manifest

Targets: `scripts/baselines/flux-cli-perf-samples.json`、`scripts/bench/lib/flux-cli-perf-samples.mjs`（生成器，可重跑校验）
Skill: nop-git

- [x] Add: 生成器脚本读取 `git ls-tree -r` 物化两份清单——`new`：HEAD `tests/e2e/flux/*.flux-spec.ts`（path + blob oid）；`old`：`72f5bb025` 下 `tests/e2e/**/*.spec.ts`（recursive，path + blob oid，count 预期 203；live 实测非 203 则如实登记实际数并在 manifest `notes` 记与 B1 口径差异）。

  Landed `scripts/bench/lib/flux-cli-perf-samples.mjs` + `scripts/baselines/flux-cli-perf-samples.json`. Live counts from `git ls-tree -r`: `new` = **249** (`9a4a8d101e9da4b693dc58fd44856b99dac1cea5`, `tests/e2e/flux/*.flux-spec.ts`), `old` = **203** (`72f5bb025047a2ba222d51a4c0ed918c31afb61f`, `tests/e2e/**/*.spec.ts`: 145 top-level + 51 `component-lab` + 7 `exploratory` = 203, exact match with B1 in-ledger count; early `tests/e2e/flux/*.flux-spec.ts` at `72f5bb025` excluded).

- [x] Decision: manifest schema 定稿（meta：newCommit/oldCommit/generatedAt/counts/notes；`scenarioMap`：逻辑场景名 → 两引擎路径映射；`samples`：engine → [{path,oid}]；`cypress` 预留空槽注明 H1 补录）；schema 摘要记入本条目下方。

  Schema v1 (`scripts/baselines/flux-cli-perf-samples.json`):
  - `schemaVersion`: `1`
  - `meta`: `{ newCommit, oldCommit, generatedAt, counts: { new: 249, old: 203, cypress: 0 }, oldSubdirBreakdown: { topLevel: 145, componentLab: 51, exploratory: 7, other: 0 }, globs: { new, old, cypress: null }, notes: string[] }`
  - `defaultMirrorScenarios`: `["crud-demo", "kanban-demo", "input-suggest"]`
  - `scenarioMap`: `{ [logicalName]: { flux, playwright, cypress: null } }`
  - `samples`: `{ new: Array<{ path, oid }>, old: Array<{ path, oid }>, cypress: [] }` (`cypress` reserved empty array slot for H1; uniform array shape across engines). Rationale: flat `{ path, oid }` arrays keep `--verify` diffing simple and avoid line-numbered keys (`check:baseline-line-keys` exit 0).

- [x] Proof: manifest 落盘 + `node scripts/bench/lib/flux-cli-perf-samples.mjs --verify` 重跑对账（oid 逐条一致 exit 0；漂移即非零退出并列出漂移项）；漂移检出路径进 scripts/**tests** 单测。

  `node scripts/bench/lib/flux-cli-perf-samples.mjs --verify` → `[flux-cli-perf-samples] VERIFIED OK: new=249@9a4a8d101, old=203@72f5bb025` (exit 0). Drift-detection unit tests (oid mismatch, missing/extra paths, dangling `scenarioMap`, and CLI `--verify` exit 1 on tampered manifest) pass in `scripts/__tests__/flux-cli-perf-harness.test.ts` (3/3 pass).

Exit Criteria:

- [x] manifest 双清单落盘且 `--verify` 对账通过；old 样本数与 B1 在册口径（203）核对结论如实记录
- [x] No owner-doc update required（roadmap 基线节不改写；实测数字校正由 Phase 3 回填 plan 与后续工项消费）
- [x] `docs/logs/` 一条冻结事实条目（commit 双方 + 计数 + 核对结论）

## Phase 2 — worktree 创建与就位（先于 harness 冒烟，解循环）

Targets: `../nop-chaos-flux-perf-wt`、`../nop-chaos-flux-pw-baseline`（两处均仓外）
Skill: nop-git

- [x] Decision: `git worktree add ../nop-chaos-flux-perf-wt -b perf/flux-cli-v2`（基于当前 master HEAD；分支名冲突则按 live `git branch` 另定并记理由）；**perf worktree 内 `pnpm install` + flux-test-server build**（作为 Phase 3 flux 引擎干净执行根的基建，见 Prereqs）。

  No branch conflict (`perf/flux-cli-v2` absent in `git branch -a`). Created `/Users/abc/app/nop-chaos-flux-wt/nop-chaos-flux-perf-wt` on `perf/flux-cli-v2` at `9a4a8d101`. Ran `pnpm install --frozen-lockfile` (exit 0) and `npx turbo run build --filter=@nop-chaos/flux-test-server...` (exit 0; built workspace dependencies `@nop-chaos/ui` + `@nop-chaos/flux-test-driver` and produced `packages/flux-test-server/dist/cli.js`).

- [x] Add: `git worktree add ../nop-chaos-flux-pw-baseline 72f5bb025 --detach`；随后在该 worktree 内 `pnpm install`（旧依赖树；缺失时 harness 报错的前置消除）。

  Created `/Users/abc/app/nop-chaos-flux-wt/nop-chaos-flux-pw-baseline` detached at `72f5bb025047a2ba222d51a4c0ed918c31afb61f`. Ran `pnpm install --frozen-lockfile` (exit 0; `@playwright/test` 1.63.0 installed).

- [x] Proof: 两 worktree `git status` 干净且主仓在飞 WIP 不在其中（对照 `git status` modified 清单抽查）；pw-baseline `find tests/e2e -name '*.spec.ts' | wc -l` = Phase 1 manifest old count（203）。

  Both worktrees verified `git status -s` empty. WIP isolation blob-oid spot-check (`HEAD` vs main WIP vs `perf-wt`): `tests/e2e/flux/crud-demo.flux-spec.ts` (`HEAD=c691134add`, `perf-wt=c691134add`, `main_WIP=5052a9329a`), `tests/e2e/flux/kanban-demo.flux-spec.ts` (`HEAD=6fa2a3b417`, `perf-wt=6fa2a3b417`, `main_WIP=96f67a1ad1`), `packages/flux-test-server/src/console/app.tsx` (`HEAD=d15c55c581`, `perf-wt=d15c55c581`, `main_WIP=551ec517b4`). `find ../nop-chaos-flux-pw-baseline/tests/e2e -name '*.spec.ts' | wc -l` = `203` (exact match with Phase 1 manifest old count).

Exit Criteria:

- [x] 两 worktree 就位、依赖安装完成、口径对账通过、主仓在飞 WIP 隔离确认
- [x] No owner-doc update required
- [x] `docs/logs/` 一条 worktree 就位事实条目

## Phase 3 — harness 单命令脚本 + committed-HEAD 校正跑

Targets: `scripts/bench/flux-cli-perf-harness.mjs`、`scripts/bench/lib/*`、`scripts/__tests__/flux-cli-perf-harness.test.ts`、证据 `_tmp/flux-cli-perf/<date>/`
Skill: none

- [x] Add: CLI 参数面——`--engine flux|playwright|both`（缺省 `both`）、`--scenarios <name,...>|all`（缺省 3 组镜像：crud-demo/kanban-demo/input-suggest；`all` = manifest 全集）、`--rounds N`（缺省 3 正式轮）、`--warmup N`（缺省 1）、`--out <dir>`（缺省 `_tmp/flux-cli-perf/<date>/`）、`--playwright-worktree <path>`（缺省 `../nop-chaos-flux-pw-baseline`）、`--flux-root <path>`（缺省主仓根；committed-HEAD 校正跑传 perf-wt）、`--allow-loaded`（负载门控显式覆盖，结果标注）。`--help` 内置用法。

  Implemented in `scripts/bench/flux-cli-perf-harness.mjs` + `scripts/bench/lib/harness-core.mjs` (plus optional `--port`, `--xlang-port`, `--load-threshold`, `--manifest`, and `--dev-server-root` defaulting to `--flux-root`). `--help` verified live.

- [x] Decision: ABBA 交替序公式——单场景内每正式轮按引擎对交错：round i∈[1,N]，序 = i 奇 ? [flux,pw] : [pw,flux]（N=1 得 AB、N=2 得 AB BA、N=3 得 AB BA AB，零特例，iter-2 勘正）；场景间串行避免自致负载；公式与缺省理由记本条目下方。

  `buildAbbaOrder(rounds, engines)` in `scripts/bench/lib/harness-core.mjs`: for formal round `i ∈ [1, N]`, dual-engine order is `i % 2 === 1 ? ['flux', 'playwright'] : ['playwright', 'flux']` (N=1→AB, N=2→AB BA, N=3→AB BA AB; single-engine `[E]` repeats `[E]` N times). Warmup rounds run before formal rounds and are excluded from median/p95; scenarios run serially to prevent self-induced CPU/I/O contention. Percentile summary uses R-7 linear interpolation (consistent median at p50 and smooth p95 on small N=3 samples).

- [x] Add: 采样与落盘——逐场景逐轮逐引擎 wall + 逐 spec/用例 durationMs 落 JSON；汇总 median + p95；环境元数据 `env.json`（机型/OS/两引擎浏览器版本/并发度/newCommit/oldCommit/时间戳/fairnessNotes/loadGated）。

  Landed in `scripts/bench/lib/harness-core.mjs`, `scripts/bench/lib/harness-reports.mjs`, and `scripts/bench/flux-cli-perf-harness.mjs`. Writes `env.json`, `results.json`, and per-round raw JSON reports under `<outDir>/raw/`.

- [x] Decision: 机器负载门控——采样轮期间以 `os.loadavg()`/`os.cpus().length` 派生 per-core load，阈值定值（建议 0.7/core 起，executor 按 Decision 记录定值理由与实测基线噪声）超限即标 `loadGated:true` 退出非零（`--allow-loaded` 覆盖并在结果与 env.json 标注）。

  Default threshold fixed at `0.7` per core (`os.loadavg()[0] / os.cpus().length > 0.7`, configurable via `--load-threshold`). Rationale: on a 16-core Apple M4 Max, `0.7/core` (`loadavg1m <= 11.2`) leaves ≥30% headroom for Vite + Chrome + 2 Playwright workers while rejecting saturated background builds. Evaluated at preflight and before each formal round; breach without `--allow-loaded` writes `loadGated: true` to `env.json` & `results.json` and exits `3`; `--allow-loaded` sets `loadExceeded: true, loadGated: false, loadGateOverride: true` and records every `loadSamples` entry. Live verification on 2026-12-01 under external `cobol-robot` load (`3.43/core`) confirmed exit `3`, `loadGated: true`, and clean teardown of spawned servers (`_tmp/flux-cli-perf/2026-12-01-loadgate-check/`).

- [x] Add: 旧引擎路径——pw-baseline worktree 内 `npx playwright test <场景spec> --retries=0 --reporter=json`；**exit 1 且 JSON report 有效 = 有效结果**（B1 漂移红口径：失败用例 duration 照计、失败数如实入记录），仅 JSON 缺失/进程崩溃算基建失败；新引擎路径——`--flux-root` 指向的干净根跑 flux-test-server CLI（dist cli，`--spec <flux-root>/tests/e2e/flux/<name>.flux-spec.ts`，dev server 共享指向）。

  Landed in `scripts/bench/lib/harness-runners.mjs` + `scripts/bench/lib/harness-reports.mjs`. Old engine runs `node <pw-wt>/node_modules/@playwright/test/cli.js test <spec> --retries=0 --reporter=json` with `CI` unset and `PLAYWRIGHT_PORT=<port>`, checking `node_modules/@playwright/test/cli.js` explicitly (fails loudly if missing). When bundled Chromium v1243 is absent on disk, harness writes a temporary config wrapper in `--out` (`channel: "chrome"`, `outputDir` inside `--out`) so `pw-baseline` stays `git status` clean and records the exact binary/version in `env.json`. New engine runs `node <flux-root>/packages/flux-test-server/dist/cli.js --spec <flux-root>/<spec> --base-url http://127.0.0.1:<port> --screenshot viewport --runs-dir <out>/flux-runs --reporter json=<rawPath>` (`--screenshot viewport` captures on spec failure only, matching Playwright's `only-on-failure`).

- [x] Proof: 脚本单测（注入 fake runner，不真跑浏览器）覆盖参数解析/交替序公式（N=1/2/3）/median+p95/门控判定/双引擎 exit-code 语义（exit1+有效 JSON ≠ 失败）/JSON shape；真机冒烟一次 3 组镜像 `--rounds 1 --warmup 0` 两引擎跑通产出合规 JSON；随后**正式协议 committed-HEAD 校正跑**：`--flux-root ../nop-chaos-flux-perf-wt --rounds 3 --warmup 1` 全 3 场景，校正数字（vs B1 在飞口径数字）回填本条目下方并在 `docs/logs/` 记一条。
  1. **Unit tests**: `npx vitest run --config vitest.scripts.config.ts scripts/__tests__/flux-cli-perf-harness.test.ts` — **16/16 passed** (manifest verification & drift detection, CLI args, ABBA N=1/2/3 + single engine, `--scenarios all`, median/p95, load gate + override, Playwright exit-1 valid JSON vs missing JSON, fake-runner end-to-end orchestration).
  2. **Live load-gate check** (`_tmp/flux-cli-perf/2026-12-01-loadgate-check/`): exited `3` with `loadGated: true` at `3.43/core`, ports `4177`/`4180` verified clean after teardown.
  3. **Live smoke run** (`--rounds 1 --warmup 0 --allow-loaded --port 4177 --flux-root ../nop-chaos-flux-perf-wt --dev-server-root . --out _tmp/flux-cli-perf/2026-12-01-smoke`): exited `0`, `infraFailures=0`; flux 3/3 pass, Playwright 15/16 pass (1 kanban drift-red, exit 1 treated as valid).
  4. **Formal protocol committed-HEAD correction run** (`_tmp/flux-cli-perf/2026-12-01/`, `--rounds 3 --warmup 1 --allow-loaded --port 4177 --flux-root ../nop-chaos-flux-perf-wt --dev-server-root .`, Apple M4 Max 16c, darwin 27.0.0 arm64, Google Chrome 158.0.8127.38 both engines, `infraFailures=0`):
     - **Environmental disclosures (honesty)**: (a) Committed `HEAD 9a4a8d101` carries a pre-existing dangling import in `packages/nop-debugger/src/controller.ts:62` (`./static-seeding.js`, omitted in WT6 commit `2ac4fc28b`, currently untracked in master WIP), causing Vite launched with `cwd=../nop-chaos-flux-perf-wt` to return HTTP 500 on `nop-debugger/src/index.tsx` and preventing all pages from mounting (confirmed in initial smoke probe). Therefore, the correction run executed **frozen committed-HEAD specs & built `dist/cli.js` from `--flux-root ../nop-chaos-flux-perf-wt`** against a fresh dedicated strict dev server (`__FLUX_STRICT_VALIDATION__=true __FLUX_FAIL_ON_SCHEMA_DIAGNOSTICS__=true PLAYWRIGHT=true`) on port 4177 served from `--dev-server-root .` (master WIP in `apps/playground` touches only `performance-table*`, zero overlap with the 3 mirror pages; once `mmr M5-WI1` commits `static-seeding.ts`, `--dev-server-root` defaults to `--flux-root` with zero override). (b) Port 4175 was occupied by a foreign long-running master Vite process (`PID 22112`) and 4176 by Python (`PID 38807`), so port 4177 was used for isolation; ports 4177 & 4180 verified clean on exit. (c) Playwright bundled Chromium v1243 was absent in `ms-playwright` cache, so Playwright ran with `channel: "chrome"` (Google Chrome 158.0.8127.38 — matching B1 methodology, `pw-baseline` stayed clean). (d) External unrelated `cobol-robot` Java suite saturated the host during collection (`1.23–6.86/core`), so `--allow-loaded` was passed (`loadGateOverride: true` recorded in `env.json` & `results.json`; recommend an idle-machine re-run once host load `< 0.7/core` and `static-seeding.ts` lands on master).
     - **Correction-run results vs B1 in-flight reference** (formal 3 ABBA rounds, warmup excluded):
       - `crud-demo` (flux 3/3 pass; pw 18/18 pass): flux dur median **10.73s** (`10734ms`) / p95 **11.29s** (`11291ms`), wall median **14.07s** (`14073ms`) / p95 **17.54s** (`17543ms`); pw dur median **23.33s** (`23332ms`) / p95 **25.43s** (`25434ms`), wall median **13.01s** (`13010ms`) / p95 **14.12s** (`14117ms`); speedup (B/S) dur **2.17× / 2.25×**, wall **0.92× / 0.80×** (vs B1 in-flight: 11.0s vs 30.4s ≈ 2.8× dur).
       - `kanban-demo` (flux 3/3 pass; pw 18/21 pass, 1 drift-red/round): flux dur median **4.28s** (`4281ms`) / p95 **5.11s** (`5114ms`), wall median **7.88s** (`7884ms`) / p95 **11.45s** (`11449ms`); pw dur median **23.00s** (`22996ms`) / p95 **29.97s** (`29968ms`), wall median **19.02s** (`19019ms`) / p95 **19.63s** (`19626ms`); speedup (B/S) dur **5.37× / 5.86×**, wall **2.41× / 1.71×** (vs B1 in-flight: 4.4s vs 30.8s ≈ 7× dur).
       - `input-suggest` (flux 3/3 pass; pw 9/9 pass): flux dur median **15.70s** (`15700ms`) / p95 **15.94s** (`15942ms`), wall median **17.92s** (`17922ms`) / p95 **18.46s** (`18457ms`); pw dur median **11.80s** (`11795ms`) / p95 **11.82s** (`11823ms`), wall median **8.95s** (`8948ms`) / p95 **9.14s** (`9141ms`); speedup (B/S) dur **0.75× / 0.74×**, wall **0.50× / 0.50×** (vs B1 in-flight: 16.6s vs 14.3s = 0.86× dur).

  Post-delivery handoff（非 checkbox，iter-2 勘正——计数域内不放只能 post-commit 执行的项）：P0.1 交付提交落地后由 coordinator 在 `../nop-chaos-flux-perf-wt` 内 `git merge --ff-only master` 快进（并行提交插入时改 rebase 并记录）；契约正文见 Infrastructure And Config Prereqs。

Exit Criteria:

- [x] 单命令两引擎可跑、JSON+env 元数据落盘、ABBA/median+p95/门控/exit-code 语义有单测与真机冒烟证据
- [x] committed-HEAD 校正数字产出并如实记录（与 B1 在飞口径差异注明）
- [x] No owner-doc update required（harness 用法内置于 `--help` 与本 plan；B1.1 时汇入实测报告）
- [x] `docs/logs/` 校正跑一条（数字级决策事实）

## Draft Review Record

- dispatch review #review-20261201-fcp01-freeze-harness-worktree-1-a40e94dd to agent_a40e94dd
- 2026-12-01：iteration 1，共识 revised #review-20261201-fcp01-freeze-harness-worktree-1-a40e94dd

  4 Blocking + 4 Major + 3 Minor 全部采纳修订：B-1 旧引擎 glob 勘正（`tests/e2e/**/*.spec.ts` @ 72f5bb025 = 203，非 flux-spec glob）+ 场景名映射入 manifest；B-2 Phase 重排（worktree 先于 harness 冒烟）+ pw-baseline `pnpm install` 显式化；B-3 交付/分支契约显式（master 交付 + perf-wt ff 快进）；B-4 `--engine both` 缺省 + `--warmup N` + ABBA 公式定稿；M-5 committed-HEAD 校正跑纳入 Phase 3 + Playwright exit1≠基建失败语义；M-6 flux 干净执行根（perf-wt 整树物化）+ CLI 调用面明确；M-7 verify 键绑定实命令 + WIP 归因口径；M-8 浏览器 channel/dev server env/4180/截图公平口径入 Prereqs；m-9 p95 + `--scenarios all`；m-10 `## Test Strategy` 节补齐（plan 保持根目录，与近期 86x 计划一致，`plan-status --check` 双兼容）；m-11 措辞勘正。

- dispatch review #review-20261201-fcp01-freeze-harness-worktree-2-a40e94dd to agent_a40e94dd
- 2026-12-01：iteration 2，共识 revised #review-20261201-fcp01-freeze-harness-worktree-2-a40e94dd

  iter-1 全部 11 项确认 resolved；新增 2 Blocking + 2 Minor 全部采纳：iter2-B1 Phase 3 Follow-up checkbox 移出计数域（post-delivery handoff 改 Prereqs 契约 + 非编号注记，解 deliveryReady 死锁）；iter2-B2 旧引擎子目录计数勘正（145+51+7=203，Proof 命令改 `find tests/e2e -name '*.spec.ts' | wc -l`）；iter2-m3 ABBA 奇偶翻转（i 奇 ? [flux,pw] : [pw,flux]，零特例）；iter2-m4 dev server cwd=`--flux-root` + `--spec` 措辞去 materialized 残留。

- dispatch review #review-20261201-fcp01-freeze-harness-worktree-3-a40e94dd to agent_a40e94dd
- 2026-12-01：iteration 3，共识 pass #review-20261201-fcp01-freeze-harness-worktree-3-a40e94dd

  单点确认（R5 式）：iter-2 四项修正逐一核实落地，`plan-status --check` 零结构错误，无新缺陷引入——draft review 通过，计划激活。

- dispatch review #review-20261201-fcp01-freeze-harness-worktree-4-a40e94dd to agent_a40e94dd
- 2026-12-01：iteration 4，共识 revised #review-20261201-fcp01-freeze-harness-worktree-4-a40e94dd

  1 Blocking（P0.1 自有 16 项 knip 新命中被「零涉入」归因漏报）+ 1 Major（缺 verification scope limited 标记与残余风险评估；bench-check 建议补 console-baseline 与 knip 零命中证明）+ 1 Minor（receipt 顺序）。全部采纳，修复见 `## Closure Findings`。

- dispatch review #review-20261201-fcp01-freeze-harness-worktree-5-a40e94dd to agent_a40e94dd
- 2026-12-01：iteration 5，共识 pass #review-20261201-fcp01-freeze-harness-worktree-5-a40e94dd

  iter-4 三项修复逐一 live 复验通过（knip 零 P0.1 命中复跑实证、scope limited 标记与残余风险在案、receipt 顺序已理）；`[bench-check, bench-test]` 范围收窄确认成立——draft review 通过。

## Closure Findings

- [x] Fix: 消除 P0.1 新增文件在 `check:knip-baseline` 下的全部 16 项死代码/未登记入口命中（draft review iter-4 指出原归因漏查 `tail -10` 截断前的 2 `[unused files]` + 8 `[unused exports]` in `flux-cli-perf-samples.mjs` + 6 `[unused exports]` in `harness-core.mjs`）。

  修复落地：① 移除仅模块内部使用的冗余 `export`（`scripts/bench/lib/flux-cli-perf-samples.mjs` 8 处：`DEFAULT_OLD_COMMIT`, `EXPECTED_B1_OLD_COUNT`, `NEW_GLOB_DESC`, `OLD_GLOB_DESC`, `parseLsTreeOutput`, `resolveGitCommit`, `collectSamplesFromGit`, `buildSampleManifest`；`scripts/bench/lib/harness-core.mjs` 5 处：`DEFAULT_LOAD_THRESHOLD_PER_CORE`, `DEFAULT_PORT`, `DEFAULT_XLANG_PORT`, `DEFAULT_PW_WORKTREE_REL`, `formatDateStamp`；`scripts/bench/lib/harness-runners.mjs` 2 处：`discoverFluxBrowser`, `discoverPlaywrightBrowser`）；② 在 `knip.json` 根 workspace `"."` 声明 `"entry": ["scripts/bench/*.mjs"]`，使 `scripts/bench/flux-cli-perf-harness.mjs` 及其引入的 `harness-runners.mjs` / `formatHelpText` 成为有效入口链。复验：`pnpm check:knip-baseline` 在 `scripts/bench` 与 `flux-cli-perf` 下 **0 命中**（全部残余 22 命中均在预存 `packages/` 债）；`check-knip-baseline.test.ts` 4/4 pass；`flux-cli-perf-harness.test.ts` 16/16 pass。

## Execution

- Executor: agent_8bff6ae7

## Verification

- payload d34b5c57b35ecf10e807d1600d473ff5a86b69fde710f8c7707681d1d89c391c base=9a4a8d101e9da4b693dc58fd44856b99dac1cea5 paths=["docs/backlog/flux-cli-performance-roadmap.md","docs/logs/2026/12-01.md","docs/plans/2026-12-01-fcp01-freeze-harness-worktree-plan.md","knip.json","scripts/__tests__/flux-cli-perf-harness.test.ts","scripts/baselines/flux-cli-perf-samples.json","scripts/bench/flux-cli-perf-harness.mjs","scripts/bench/lib/flux-cli-perf-samples.mjs","scripts/bench/lib/harness-core.mjs","scripts/bench/lib/harness-reports.mjs","scripts/bench/lib/harness-runners.mjs"]
- **verification scope limited**（scoped pass ≠ full green）：本 plan 的 `verify` 键收窄为 `[bench-check, bench-test]`（P0.1 新增文件直接相关的门禁与单测子集），**不声明全仓 full green**。残余风险评估：被排除的全仓门禁（`check:scanner-baselines`、`check:audit-ui-consistency-gaps`、`check:duplicates-baseline`、`check:jsdom-pragma-whitelist`、`check:knip-baseline`、`check:deps-baseline` 及 `pnpm test:scripts` 2 个传导失败测试）均已逐项实测归因于并行会话在飞 WIP / WT10–13 预存 `packages/` 债，修复 P0.1 自有 16 项 knip 命中归零后零本 plan 文件涉入；残余风险可控，须在主仓下一 full-green 窗口重验全链 `pnpm check` 与 `pnpm test:scripts`。

- pass bench-check fcp01-20261201-benchcheck exit=0 payload=d34b5c57b35ecf10e807d1600d473ff5a86b69fde710f8c7707681d1d89c391c

  coordinator 于 iter-5 receipt 落盘后实跑 bench-check 全链（7 静态门禁 && plan-status --check，receipt integrity PASS）：exit=0。

- pass bench-test fcp01-20261201-iter4fix exit=0 payload=d34b5c57b35ecf10e807d1600d473ff5a86b69fde710f8c7707681d1d89c391c

  `node scripts/bench/lib/flux-cli-perf-samples.mjs --verify`（exit 0，`new=249@9a4a8d101, old=203@72f5bb025`）&& `npx vitest run --config vitest.scripts.config.ts scripts/__tests__/flux-cli-perf-harness.test.ts`（exit 0，16/16 passed）。

- `bench-check`（iter-4 修复后实跑）：7 项静态子门禁全绿（`check:oversized-code-files` exit 0、`check:baseline-line-keys` exit 0、`check:windows-safe-filenames` exit 0、`check:src-artifacts` exit 0、`check:console-baseline` exit 0、`check:docs-garbled` exit 0、`check:active-doc-code-anchors` exit 0），另附 `check-knip-baseline.test.ts` 4/4 exit 0 与 `pnpm check:knip-baseline` 零 P0.1 命中实证；`node tools/plan-status.mjs --check` 于 iter-5 receipt 落盘后复跑 receipt integrity PASS（残余 deliveryReady 缺口仅为 closure audit 待派，属流程态非格式态）。

- 全链记录（非 verify 键通道，诚实留档）：`pnpm test:scripts` runId=fcp01-20261201-scripts **exit=1**

  全仓 `pnpm test:scripts`（`vitest.scripts.config.ts`）：42 文件中 39 passed / 2 failed / 1 skipped（optional self-guarded）；268 用例中 263 passed / 3 failed / 2 skipped。2 个失败文件（`check-deps-baseline.test.ts` 1F、`check-jsdom-pragma-whitelist.test.ts` 2F）均为并行会话/WT11 预存门禁债的「committed 基线 vs live 树」传导红，与本 plan 文件零交集。

- 全链记录（非 verify 键通道，诚实留档）：`pnpm check` runId=fcp01-20261201-check **exit=1**

  全仓 `pnpm check` 聚合链止于 `check:scanner-baselines`（exit 1）；全链 39 个子门禁逐项实测 **33/39 exit=0**。iter-4 审查发现原归因遗漏 P0.1 在 `check:knip-baseline` 下的 16 项命中（2 unused files + 8 unused exports in `flux-cli-perf-samples.mjs` + 6 unused exports in `harness-core.mjs`），**现已全部修复归零**（见 `## Closure Findings`）；修复后 `pnpm check:knip-baseline` 复验 `scripts/bench` 与 `flux-cli-perf` **0 命中**。当前残余 6 红逐项归因**零本 plan 文件参与**（均属并行会话在飞 WIP / WT10–13 预存债）：① `check:scanner-baselines`（`packages/`/`apps/` 4 scanner 超基线：discover-audit-suspects 1000/986、find-async-without-failure-path 454/444、find-performance-suspects 127/123、find-non-retained-renderer-references 164/162）；② `check:audit-ui-consistency-gaps`（`packages/flux-test-server/src/reporters/viewer/network-panel.tsx:121,158` 裸 `<button>`×2）；③ `check:duplicates-baseline`（`packages/` 克隆 578>573）；④ `check:jsdom-pragma-whitelist`（`packages/flux-test-server/src/reporters/viewer/wt11-forensics.test.tsx`）；⑤ `check:knip-baseline`（仅剩预存 `packages/` 22 项债：`packages/flux-test-server/src/` 21 项 + `packages/flux-renderers-scheduling/src/calendar/utils/calendar-time-utils.ts#parseUTCDate` 1 项；P0.1 原 16 项已清零）；⑥ `check:deps-baseline`（`network-panel.tsx -> spec-panels.tsx` 循环签名）。

## Closure

- dispatch audit #audit-20261201-fcp01-freeze-harness-worktree-1-c45ebf35 to agent_c45ebf35
- accepted #audit-20261201-fcp01-freeze-harness-worktree-1-c45ebf35: P0.1 closure audit accepted（0 Blocking / 0 Major / 3 Minor）：payload 行为满足 roadmap P0.1 全部要求与 plan exit criteria——冻结 manifest（249/203，--verify live 对账）、双外部 worktree 就位且 WIP 隔离确认、单命令双引擎 ABBA harness（负载门控/median+p95/env 元数据/16-16 单测）；auditor 独立重算全部 median/p95/倍速与回填数字逐位吻合（含 input-suggest 0.75× 不利数字，数据非挑拣）；scoped verification 标记与残余归因复核成立（knip 零 P0.1 命中 live 复证）；Minor 3 项（roadmap 注记、本交付提交、校正跑 medians idle 复跑前暂定）均已在交付链处理或在案 payload=d34b5c57b35ecf10e807d1600d473ff5a86b69fde710f8c7707681d1d89c391c ownership=whole-files

## Deferred But Adjudicated
