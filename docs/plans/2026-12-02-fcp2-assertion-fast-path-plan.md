---
status: active
mission: flux-cli-performance-roadmap
work-item: P2
verify: [p2-verify]
---

# 2026-12-02-fcp2 P2 断言快路径落地（负向等待 + centerOf + getByText + expectBatch）

> Source: `docs/backlog/flux-cli-performance-roadmap.md` §Phase Status P2（依赖 D3，已 done `ee2ea818`）
> Related: `docs/architecture/flux-test-runner-v2.md` §6（唯一设计契约）；H1 基线（`cc28eddf0`：`input-suggest` flux dur 16.36s vs PW 10.47s = 0.64×、CY 10.48s = 0.64×）。

## Current Baseline

- `packages/flux-test-driver` 在 `perf/flux-cli-v2` 当前 **8 个测试文件 / 124 个单测全绿**；`packages/flux-test-server` 当前 **38 个测试文件 / 328 个单测全绿**。
- `packages/flux-test-driver/src/expect-web.ts:24-98` 外层轮询直接把 `options` 透传给内含 `retry` 的 `locator.isVisible` / `isEnabled` / `text` / `attr` / `inputValue`（`locator.ts:155-198`），导致 `toBeHidden({ timeoutMs: 5000 })` 与 `.not.toBeVisible()` 对已隐藏/已卸载元素死等满额超时（H1 `input-suggest` dur 16.36s 中 80.4% 即 3 处 `toBeHidden` 满超时，全仓 199 处受影响）；`expect-web.ts:29` 的 `while` 在 `timeoutMs === 0` 时跳过首次探测；`toBeDisabled` 对缺失元素因 `isEnabled` 返回 `false` 而误通。
- `packages/flux-test-driver/src/locator.ts:11-22` `centerOf()` 每次真实 `click()`/`hover()` 无条件调用 `scrollIntoView` + 硬编码 `setTimeout(120)`；`expect-web.ts:35`、`locator.ts:33,51` 轮询固定 `50ms`。
- `packages/flux-test-driver/src/helpers.ts:24-30`、`locator.ts:14,279-281`、`expect-web.ts:122-124`、`expect.ts:332-341`、`kernel.ts:89,177-179,241-242,263,273` 未在模块顶层缓存原生 `performance.now`/`setTimeout`/`setInterval`/`Date.now`，易受 `clock-shim.ts:59-66` 假时钟偏移影响。
- `packages/flux-test-driver/src/ft.ts:139-151` 缺 `getByText` 与 `expectBatch`。

## Goals

- 严格按 `docs/architecture/flux-test-runner-v2.md` §6 实现 P2 全部四块内容：
  1. **§6.1 外层唯一重试 + 内层即时探针（`probeNow`）+ 原生时钟自保**：`expect-web.ts` 改 `do...while` + 同步即时探针 `{ found, pass, actual }`（9 类断言 × 正/反 × `null` 真值矩阵完全对齐 §6.1，修复 v1 `toBeDisabled` 缺失误通）；创建 `native-clock.ts` 在模块顶层缓存原生 `performance.now`/`timeOrigin`/`setTimeout`/`clearTimeout`/`setInterval`/`clearInterval`/`Date.now` 并接入驱动全部未缓存点。
  2. **§6.2 `centerOf()` 视口快路径 + 自适应退避轮询 + `stabilityGate` 收敛**：`centerOf()` 元素已在 `[0, innerWidth] × [0, innerHeight]` 且 `rect.width > 0 && rect.height > 0` 时跳过 `scrollIntoView` 与 `120ms` 睡眠（实际滚动后改等 2 个 `requestAnimationFrame`，jsdom 零宽高自动回退）；轮询间隔 `10 → 20 → 50ms` 阶梯退避；`stabilityGate` 入口直检 + `10ms` 步长。
  3. **§6.3 `ft.getByText(text, { exact?: boolean })`**：Playwright 风格空白规范化（忽略 `script`/`style`/`noscript`/`template`）、最深匹配元素语义（`exact: true` 大小写敏感全等、`exact: false` 大小写不敏感子串、`RegExp` 支持），复用 `createLocator` 完整断言与动作链路。
  4. **§6.4 `ft.expectBatch(specs, options)`**：支持 `'all'` / `'failFast'`（`skipped: true`）与 `throwOnFailure`，每条已执行子断言逐条通过 `notifyAssert` 发 `assert.result`（与单独 `expectWeb` 字节等价），严格限制仅 §6.1 九类纯读断言可合批。
  5. **§6.5 双包导出面**：`packages/flux-test-driver/src/index.ts` 与 `types.ts` 按 §6.5 增导出 `TextLocatorOptions`、`BatchAssertionKind`、`BatchAssertionSpec`、`BatchAssertionResult`，`FtGlobal` 增 `getByText`、`expectBatch`；`packages/flux-test-server/src/index.ts` **零变更**。
- **硬验收（roadmap P2 + 横切 6）**：构建后在真实 harness 跑 `input-suggest`（3 轮 ABBA + warmup 1）实测 **`median(PW) / median(flux) ≥ 1.5×`**（dur 与 wall 均如实记录，H1 dur 0.64× / wall 0.37× 彻底反超），同时附 `crud-demo` 与 `kanban-demo` 无回退实测数字。

## Non-Goals

- 不修改 `packages/flux-test-server` 并发执行器或 daemon 代码（归 P1/P3）。
- 不修改现有 249 个 `.flux-spec.ts` 用例断言语义（确保优化通过驱动层对存量 249 spec 透明生效）。
- 不修改任何受保护的 `packages/ui/src/index.ts` 或 `packages/flux-core/src/` 文件。

## Task Route

- Type: `implementation-only change`（按 D3 既定契约实现 `flux-test-driver` 断言与定位器快路径）
- Owner Docs: `docs/architecture/flux-test-runner-v2.md` §6；`docs/backlog/flux-cli-performance-roadmap.md` P2
- Skill Selection Basis: `none`

## Infrastructure And Config Prereqs

- **verify 键绑定**：`p2-verify` = `pnpm --filter @nop-chaos/flux-test-driver typecheck && pnpm --filter @nop-chaos/flux-test-driver build && pnpm --filter @nop-chaos/flux-test-driver lint && pnpm --filter @nop-chaos/flux-test-driver test && pnpm --filter @nop-chaos/flux-test-server typecheck && pnpm --filter @nop-chaos/flux-test-server build && pnpm --filter @nop-chaos/flux-test-server test && pnpm check:oversized-code-files && pnpm check:src-artifacts && pnpm check:windows-safe-filenames && pnpm check:active-doc-code-anchors && node tools/plan-status.mjs --check docs/plans/2026-12-02-fcp2-assertion-fast-path-plan.md`
- **实测环境**：`../nop-chaos-flux-perf-wt` 构建完成后运行 `scripts/bench/flux-cli-perf-harness.mjs` 对比 `perf-wt` 新驱动与 `../nop-chaos-flux-pw-baseline`；若 `static-seeding.ts` 仍在 master 未落库则沿用 H1 披露口径 `--dev-server-root ../nop-chaos-flux-master`，负载超限时 `--allow-loaded` 如实披露。
- **执行地**：独立 worktree `../nop-chaos-flux-perf-wt`（分支 `perf/flux-cli-v2`）。
- No data migration.

## Test Strategy

- Tier: **Must automate** — public driver API contract & core performance regression path. Proof items (failing tests first for negative-await instant return, 9×2×null truth matrix, native clock survival, `centerOf` fast-path, `getByText`, `expectBatch`) precede implementation fixes.

## Phase 1 — 先红测试（Proof First）+ 负向等待快路径与原生时钟自保（§6.1）

Targets: `packages/flux-test-driver/src/native-clock.ts`（新建）、`packages/flux-test-driver/src/helpers.ts`、`packages/flux-test-driver/src/locator.ts`、`packages/flux-test-driver/src/expect-web.ts`、`packages/flux-test-driver/src/expect.ts`、`packages/flux-test-driver/src/kernel.ts`、`packages/flux-test-driver/src/expect-web.test.ts`
Skill: none

- [x] Proof: 在 `expect-web.test.ts` 先写失败单测覆盖：① `toBeHidden({ timeoutMs: 5000 })` 与 `.not.toBeVisible({ timeoutMs: 5000 })` 对已隐藏/已卸载元素必须在 **< 50ms** 内返回（当前实现死等 5000ms 先红）；② `timeoutMs: 0` 仍执行首轮即时探测；③ 9 类断言 × 正/反 × `null` 完整真值矩阵（含 `toBeDisabled` 对 `null` 必须失败而非误通）；④ `performance.now` / `setTimeout` 被假时钟覆写后 `expectWeb` 超时计时仍正常不卡死。确认新用例在改代码前先红（5/6 先红：`toBeHidden` 实测 5015.54ms、`timeoutMs: 0` `actual=undefined`、SVG 失败、缺失元素抛 `locator timeout`、假时钟击中伪 `setTimeout`）。
- [x] Add: 新建 `packages/flux-test-driver/src/native-clock.ts`，在模块加载时捕获原生 `performance.now`/`timeOrigin`/`setTimeout`/`clearTimeout`/`setInterval`/`clearInterval`/`Date.now` 并导出 `nativeMonotonicNow`、`nativeSleep`、`nativeSetTimeout`、`nativeClearTimeout`、`nativeSetInterval`、`nativeClearInterval`、`nativeDateNow`；接入 `helpers.ts`、`locator.ts`、`expect-web.ts`、`expect.ts`、`kernel.ts`（含 `kernel.ts:89` `setInterval`）。
- [x] Fix: 在 `locator.ts` 暴露供 `expect-web` 使用的同步单次快照探针（内部 Symbol `LOCATOR_PROBE` / `getLocatorProbe`，复用 `queryOne`/`queryAll`/`isElementVisible`，自定义 mock Locator 降级走 `{ timeoutMs: 0 }` 公开方法）；改造 `expect-web.ts` 为外层唯一 `do...while` 循环 + 内层零等待同步探针 + `{ found, pass, actual }` 判据，彻底消除全部 9 类断言的嵌套 `retry`。

Exit Criteria:

- [x] Phase 1 全部新增单测与既有 124 个单测全绿（8 文件 / 130 单测全绿，`toBeHidden` / `.not.toBeVisible` 对缺失与隐藏元素均 < 50ms 返回实证）
- [x] 无任何文件超过 500 行告警（超过 700 行红线严禁；`flux-test-driver/src` 最大文件 `types.ts` 404 行、`locator.ts` 380 行）
- [x] No log entry required at Phase 1 (consolidated in Phase 3)

## Phase 2 — `centerOf()` 视口快路径、自适应退避、`getByText` 与 `expectBatch`（§6.2–§6.5）

Targets: `packages/flux-test-driver/src/locator.ts`、`packages/flux-test-driver/src/expect-web.ts`、`packages/flux-test-driver/src/text-locator.ts`（新建）、`packages/flux-test-driver/src/expect-batch.ts`（新建）、`packages/flux-test-driver/src/ft.ts`、`packages/flux-test-driver/src/types.ts`、`packages/flux-test-driver/src/index.ts`、`packages/flux-test-driver/src/locator.test.ts`、`packages/flux-test-driver/src/get-by-text.test.ts`（新建）、`packages/flux-test-driver/src/expect-batch.test.ts`（新建）
Skill: none

- [x] Proof: 先写失败单测覆盖：① `centerOf()` 视口内非零 rect 元素跳过 `scrollIntoView` 与 120ms 睡眠（< 30ms 完成 real-input click），视口外元素仍滚动并用 rAF 收敛；② 自适应轮询退避 `10 → 20 → 50ms`（且显式 `intervalMs` 优先）与 `stabilityGate` 10ms 步长；③ `ft.getByText` 的空白规范化、`script`/`style`/`noscript`/`template` 忽略、`exact: true` 最深叶子匹配、`exact: false` 大小写不敏感子串、`RegExp` 支持；④ `ft.expectBatch` 的 `'all'` / `'failFast'`（`skipped: true`）、`throwOnFailure`、以及每条已执行断言逐条触发 `assert.result` 回调（全部 15 条新单测改前先红）。
- [x] Fix: 实现 `locator.ts` `centerOf()` 视口快路径（非零 rect 且全在视口内直返中心，需滚动时等 2 个 rAF + 50ms 防节流兜底，jsdom 零宽高回退）、`expect-web.ts` 与 `locator.ts` 阶梯退避轮询 `10 → 20 → 50ms`（显式 `intervalMs` 优先）、`stabilityGate` 入口直检 + 10ms 步长。
- [x] Add: 新建 `text-locator.ts` 并接入 `ft.getByText(text, options)`；新建 `expect-batch.ts` 实现 `createExpectBatch` 并挂到 `ft.expectBatch`；按 §6.5 更新 `types.ts` 与 `index.ts` 导出面（`packages/flux-test-server/src/index.ts` 零改动）。

Exit Criteria:

- [x] `flux-test-driver`（10 文件 / 145 单测）与 `flux-test-server`（38 文件 / 328 单测）typecheck / build / lint / 全部单测全绿
- [x] `packages/flux-test-driver/src/index.ts` 导出面与 §6.5 逐项一致，`packages/flux-test-server/src/index.ts` 零变更
- [x] No log entry required at Phase 2 (consolidated in Phase 3)

## Phase 3 — 真机 Harness 实测验收（`input-suggest` ≥1.5× PW）与收口

Targets: `_tmp/flux-cli-perf/2026-12-02-p2/`、`docs/logs/2026/12-02.md`、本 plan
Skill: none

- [x] Proof: 在构建完成后的 `../nop-chaos-flux-perf-wt` 运行 harness 实测（`node scripts/bench/flux-cli-perf-harness.mjs --engine both --scenarios crud-demo,kanban-demo,input-suggest --rounds 3 --warmup 1 --allow-loaded --port 14275 --flux-root . --dev-server-root ../nop-chaos-flux-master --out _tmp/flux-cli-perf/2026-12-02-p2`，产出 `_tmp/flux-cli-perf/2026-12-02-p2/{results,env}.json`），验证 `input-suggest` 达成 **`median(PW) / median(flux) ≥ 1.5×`**（dur **5.69×**、wall **1.84×** 均超门禁）且 `crud-demo`、`kanban-demo` 无回退、三场景 flux 全部 `pass`（`infraFailures=0`）：

  | Scenario        | Engine     | wall median (p95) | dur median (p95) | pass/fail | PW/flux wall (p95) | PW/flux dur (p95)   | vs H1 flux (wall / dur)                           |
  | --------------- | ---------- | ----------------- | ---------------- | --------- | ------------------ | ------------------- | ------------------------------------------------- |
  | `input-suggest` | flux (P2)  | 5.85s (6.60s)     | 2.51s (2.74s)    | 3 / 0     | **1.84×** (2.04×)  | **5.69×** (6.08×)   | 20.98s→5.85s (-72.1%) / 16.36s→2.51s (-84.7%)     |
  | `input-suggest` | playwright | 10.77s (13.45s)   | 14.26s (16.66s)  | 9 / 0     | —                  | —                   | —                                                 |
  | `crud-demo`     | flux (P2)  | 3.43s (3.65s)     | 1.69s (1.76s)    | 3 / 0     | **3.07×** (2.93×)  | **11.02×** (10.79×) | 12.09s→3.43s (-71.6%) / 10.35s→1.69s (-83.7%)     |
  | `crud-demo`     | playwright | 10.54s (10.69s)   | 18.60s (18.95s)  | 18 / 0    | —                  | —                   | —                                                 |
  | `kanban-demo`   | flux (P2)  | 5.47s (5.77s)     | 3.63s (3.97s)    | 3 / 0     | **2.39×** (2.34×)  | **5.87×** (5.50×)   | 6.01s→5.47s (-9.0%) / 3.57s→3.63s (+1.7%, 噪声内) |
  | `kanban-demo`   | playwright | 13.07s (13.52s)   | 21.31s (21.85s)  | 18 / 3    | —                  | —                   | —                                                 |
  - **环境披露**：Apple M4 Max 16c / darwin 27.0.0 arm64 / Google Chrome `158.0.8127.38`（Playwright 1.63.0 `channel="chrome"` `workers=2` vs flux `workers=1`）；`packages/nop-debugger/src/static-seeding.ts` 仅存在于 `../nop-chaos-flux-master`，沿用 H1 口径传 `--dev-server-root ../nop-chaos-flux-master`（flux 驱动/CLI/spec 均取自 `perf-wt`）；宿主机 1m load 14.38–22.78/16c（0.90–1.42/core > 0.7/core），传 `--allow-loaded` 如实披露；`infraFailures=0`。

- [x] Proof: 运行完整 `p2-verify` 命令链并确认全部 exit 0；`docs/logs/2026/12-02.md` 已追加 P2 实测结果与 When Closing #8 record-note 评估；roadmap P2 状态保持 `planned`（`done` 留待独立 closure audit 通过后翻写）。

Exit Criteria:

- [x] 实测证明 `input-suggest` ≥1.5× Playwright（dur 5.69× / wall 1.84×，横切 6 实测数字在案，无挑拣）
- [x] `p2-verify` 全绿（typecheck / build / lint / unit tests 145+328 / static checks）
- [x] `docs/logs/2026/12-02.md` 已记录 P2 落地实测与 record-note 评估

## Draft Review Record

- dispatch review #review-20261202-fcp2-assertion-fast-path-plan-1-143e47aa to agent_143e47aa-02cb-47cf-a0fe-9cab4fd7336d
- 2026-12-02：iteration 1，共识 pass #review-20261202-fcp2-assertion-fast-path-plan-1-143e47aa

  首轮审查 0 Blocking / 0 Major：§6 全部契约、Proof-first 排序、live 单测基线（124/328）与 p2-verify 命令链核实通过，计划激活。执行注记：保持显式 `intervalMs` 优先于退避、Phase 3 同时报告 dur 与 wall。

## Execution

- Executor: agent_dd389679-45ff-4dbc-8b0a-aaf56abccbf9

## Verification

- payload 04e327e0b1784c76d1b5942a42dddc4a0a5d20d490498b2a833a32e92d64be30 base=ada3f6d2dc842f2522a6dee2fc893f35c4ad5cbf paths=["docs/backlog/flux-cli-performance-roadmap.md","docs/logs/2026/12-02.md","docs/plans/2026-12-02-fcp2-assertion-fast-path-plan.md","packages/flux-test-driver/src/expect-batch.test.ts","packages/flux-test-driver/src/expect-batch.ts","packages/flux-test-driver/src/expect-web.test.ts","packages/flux-test-driver/src/expect-web.ts","packages/flux-test-driver/src/expect.ts","packages/flux-test-driver/src/ft.ts","packages/flux-test-driver/src/get-by-text.test.ts","packages/flux-test-driver/src/helpers.ts","packages/flux-test-driver/src/index.ts","packages/flux-test-driver/src/kernel.ts","packages/flux-test-driver/src/locator.test.ts","packages/flux-test-driver/src/locator.ts","packages/flux-test-driver/src/native-clock.ts","packages/flux-test-driver/src/text-locator.ts","packages/flux-test-driver/src/types.ts"]
- pass p2-verify 20261202-p2 exit=0 payload=04e327e0b1784c76d1b5942a42dddc4a0a5d20d490498b2a833a32e92d64be30

## Closure

- dispatch audit #audit-20261202-fcp2-assertion-fast-path-plan-1-a7f3c91e to agent_5244ca93-7367-48cb-9916-9f4b1ef95777
- accepted #audit-20261202-fcp2-assertion-fast-path-plan-1-a7f3c91e: P2 independent closure audit accepted (0 Blocking / 0 Major / 2 Minor; §6 contract fully verified; flux-test-server zero diff; harness numbers independently recomputed — input-suggest PW/flux dur 5.69x & wall 1.84x both >=1.5x gate, crud-demo 11.02x/3.07x, kanban-demo 5.87x/2.39x, infraFailures=0; driver 145 tests + server 328 tests green; p2-verify exit 0) payload=04e327e0b1784c76d1b5942a42dddc4a0a5d20d490498b2a833a32e92d64be30 ownership=whole-files

## Deferred But Adjudicated
