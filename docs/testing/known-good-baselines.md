# Known-Good Baselines

## Purpose

Record the latest verified project state so future sessions can tell a **new** failure from a **pre-existing** one. This is the durable counterpart of `AGENTS.md`'s full-green commit rule: that rule records green in a commit message; this file records it as a queryable baseline.

## Baselines

| Date       | Source                                                   | Git State                                                                                                                                                 | Scope                                                                                                | Commands Passed                                                                                                                                                                                                                                                                              | Known Failures                                                                                                   | Evidence                                                                                             | Notes                                                                                                                                                         |
| ---------- | -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-05 | post-mmr-governance-cleanup + slots-split 执行会话（AI） | `d289a9fa8`（五门禁读数取自提交前同内容树〔husky prettier 钩子仅格式化〕；提交后复验 deps/knip/scanner/residue/oversized 四门禁 + 受影响包 typecheck 绿） | named subset `typecheck+build+lint+unit+check`（不含 e2e 全量——e2e 判定沿用下方 e2e Failure Ledger） | `pnpm typecheck` ✓（48/48）/ `pnpm lint` ✓ / `pnpm build` ✓（48 turbo tasks）/ `pnpm test` exit 0（46 project 全绿；抽样 flux-compiler 598 / flux-renderers-ai 875 / form-advanced 1115+1skip / flux-test-server 408）/ `pnpm check` exit 0（39 门禁 + test:scripts 342 passed / 2 skipped） | 静态口径无失败；flux-test-server 首跑 1 例 flake（在案同型，隔离复跑 408/408 绿）；e2e 未复跑                    | `docs/logs/2026/12-05.md`（两计划交付条目）；commits `d63677c5e`+`d289a9fa8`                         | 同日基线收缩与登记面同步落库：deps 63→53 / knip −2 stale rows / styling 254→252 / oversized 豁免 15→10；两 plan receipt integrity PASS                        |
| 2026-11-05 | goal-driven deep-audit session（AI）                     | `62422620a`（执行起点；closure commit 见当日 log）                                                                                                        | named subset `typecheck+build+lint+unit+check`（不含 e2e 全量——e2e 侧证据见下行 e2e Failure Ledger） | `pnpm typecheck` ✓ / `pnpm lint` ✓ / `pnpm build` ✓（46 包）/ `pnpm test` **16,837 passed / 0 failed**（46 vitest project）/ `pnpm check` exit 0（33 项 + test:scripts 200 passed / 2 skipped）                                                                                              | 静态口径无失败；e2e 未在本行口径复跑（其"known vs new"判定走下方 e2e Failure Ledger + `check:e2e-flake-ledger`） | `_tmp/audit-1105/verify-*.log`（本轮实测日志）；plan 856 closure commit（`docs/logs/2026/11-05.md`） | 深审计轮基线；plan 856 同日把 scanner-baselines（5 项）/duplicates（597→534）/oversized 死豁免（-2）/knip counts 收缩至与本行同源实测值，登记容忍与真实面一致 |

## Columns

- **Date** — when the run happened (`YYYY-MM-DD`).
- **Source** — who/what ran it (human, goal-driver, CI).
- **Git State** — commit SHA, or `dirty: <files>` if the working tree was not clean.
- **Scope** — `full` (every command in `docs/context/project-context.md`) or a named subset (e.g. `unit+typecheck`, `e2e-only`).
- **Commands Passed** — only commands that actually passed (e.g. `pnpm typecheck && pnpm build && pnpm test`).
- **Known Failures** — accepted, pre-existing failures with reason + evidence; empty if none.
- **Evidence** — log path, run dir (`_tmp/<ts>-goal-driver`), or commit SHA.
- **Notes** — anything odd (flaky, skipped, platform-specific).

## When To Update

- After a full-green run (per `AGENTS.md`, also record in the commit message and `docs/logs/`).
- When a previously-green command starts failing (so the new failure is distinguishable from history).
- When accepted failures change (resolved or newly accepted).

## e2e Failure Ledger

The authoritative per-item attribution of the current e2e red baseline (not a full-green record; kept here as the queryable counterpart for "is this failure new?"):

- **2026-10-26 full run** (`E2E_EXCLUDE_WATCH_ONLY=1`, HEAD ~`309a3a567`): expected 1643 / unexpected 248 / flaky 3 / skipped 46 — ledger: `docs/testing/e2e-baseline-ledger.md` (plan 762; A 类=0, 247/248 isolated-rerun stable red). A failure matching a ledger entry with a category + pointer is **known**; anything else is **new** and must be triaged per the ledger's category rules.

## Mutation Baselines

These are **point-in-time measurement records** of the mutation-testing device, refreshed whenever the device (stryker/vitest versions, configs) or a scope changes. They are exempt from the full-green Baselines table Rules above — a mutation baseline is valid when the device passes its canary self-check (`pnpm audit:mutants:canary` exit 0), not when a full-green run lands. Never compare scores across device versions (the pre-fix stryker 9.6.1 device produced invalid scores; see P1-MA4.5-001 / P1-MA4.1-009). Tests/mutant = mean testsCompleted per tested mutant computed from `reports/mutation/mutation.json`; stryker clear-text prints a different average for the same run (closure audit m1).

| Date       | Scope                                                                                                | Mutants | Killed | Survived | NoCov | Score                       | Tests/mutant | Canary                             | Command                                                                             | Commit                                            | Boundary                                                                                                                                                                  |
| ---------- | ---------------------------------------------------------------------------------------------------- | ------- | ------ | -------- | ----- | --------------------------- | ------------ | ---------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-10-24 | flux-runtime/src/validation (excl. index.ts) — canonical scope (supersedes the invalid M0 1.63% row) | 493     | 266    | 137      | 90    | **53.96%** (covered 66.00%) | 8.88         | PASS (0 false survivors)           | `pnpm audit:mutants`                                                                | fdc641adb (device: stryker 10.1.1 + vitest 5.0.1) | per-file: rules.ts 0% (10/10 NoCoverage — the registered 18-line zero-coverage file), message.ts 31.48% weakest covered file; threshold break=60 exits non-zero by design |
| 2026-10-24 | flux-runtime/src/validation/validators.ts — canary/determinism slice                                 | 317     | 177    | 79       | 61    | 55.84% (covered 69.14%)     | 5.08         | PASS (2 killed, 0 false survivors) | `pnpm audit:mutants:canary`                                                         | fdc641adb                                         | determinism 3/3 identical runs (pre-fix device drifted 0.28–217.85 tests/mutant); email-canary sabotage check flips exit 1                                                |
| 2026-10-24 | flux-formula/src (excl. index.ts, tests) — audit-named scope                                         | 3190    | 2093   | 767      | 325   | **65.61%**                  | 44.83        | PASS (0 false survivors)           | `npx stryker run stryker.formula.conf.mjs --plugins @stryker-mutator/vitest-runner` | fdc641adb                                         | registration-only: `thresholds.break: null`; 3min runtime                                                                                                                 |

## Rules

- Never mark an un-run command as passed.
- `full` means **all** real commands in `project-context.md`, not a subset.
- A dirty working-tree baseline must name the dirty files; otherwise the baseline is not reproducible.
