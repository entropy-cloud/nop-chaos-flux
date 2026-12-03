---
status: active
mission: flux-cli-performance-roadmap
work-item: D3
verify: [doc-check]
---

# 2026-12-02-fcd3 D3 设计文档—断言快路径、exact-text 与批量断言协议

> Source: `docs/backlog/flux-cli-performance-roadmap.md` §Phase Status D3
> Related: D1/D2；汇入 `docs/architecture/flux-test-runner-v2.md` §6，作为 P2 实施的唯一契约（P2 验收：`input-suggest` ≥1.5× Playwright）。

## Current Baseline

- `packages/flux-test-driver/src/expect-web.ts:24-98` 外层自带 `while (monotonicNow() < deadline)` 轮询（间隔 `sleep(50)`），但其内部探针直接把 `options` 透传给 `locator.isVisible(options)`（`expect-web.ts:45,51`）、`locator.isEnabled(options)`（`expect-web.ts:88,94`）、`locator.text(options)`（`expect-web.ts:57,63`）、`locator.attr(name, options)`（`expect-web.ts:69`）、`locator.inputValue(options)`（`expect-web.ts:76`）。
- `packages/flux-test-driver/src/locator.ts:176-198` 中 `isVisible` / `isEnabled` 内部又执行一次 `retry(..., opts?.timeoutMs ?? 1000)`——导致 `expectWeb(loc).toBeHidden({ timeoutMs: 5000 })` 或 `.not.toBeVisible()` 对**已经隐藏/已卸载元素**死等满 5000ms 才返回 `false`；实测占 `input-suggest` 总耗时 80%+（H1 中 flux dur 16.36s vs PW 10.47s / CY 10.48s），全仓 199 处同类调用受影响。
- `packages/flux-test-driver/src/locator.ts:11-22` 中 `centerOf()` 每次 `click()`/`hover()` 无条件调用 `scrollIntoView` 并硬编码 `setTimeout(resolve, 120)`，即便目标元素已在当前视口内未发生滚动。
- `packages/flux-test-driver/src/ft.ts:139-151` 仅有 `locator`/`getByTestId`/`getByRole`，缺少 `getByText(text, { exact?: boolean })`，导致 `crud-demo.flux-spec.ts:50-65` 等大量 spec 通过 `ft.evaluate` 整页扫描 `document.body.innerText` / `TreeWalker`。
- `packages/flux-test-driver/src/expect-web.ts` 尚无批量断言协议（在页内与跨页模式下将 N 条独立断言合并为 1 次求值/CDP 往返）。

## Goals

- 在 `docs/architecture/flux-test-runner-v2.md` 编写 **§6 断言快路径与定位器加速契约**：
  1. **负向等待与嵌套重试彻底消除**：`expect-web.ts` 全部 9 类断言（正向 + `.not` 反向）内部探针一律走单次即时探测（`probeNow` / `timeoutMs: 0`，零嵌套 `retry`）；明确处理元素缺失（`null`）在 `toBeHidden` / `.not.toBeVisible` / `.not.toContainText` 等场景下的语义等价表，并确保驱动自身计时器不受 `clock-shim` 假时钟污染（保留原生 `performance.now` / `setTimeout` 引用）。
  2. **高频操作与轮询微开销收敛**：`centerOf()` 视口内命中快速路径（已在视口且无遮挡时跳过 `scrollIntoView` 与 120ms 固定睡眠；仅实际滚动后等 1–2 个 `requestAnimationFrame`）；轮询退避策略（10ms → 20ms → 50ms 自适应替代固定 50ms）；`stabilityGate` 响应收敛。
  3. **`getByText(text, { exact?: boolean })` 语义规范**：精确/子串匹配规则、叶子节点与规范化空白（trim + collapse whitespace）对齐 Playwright `getByText` 语义、对 `FtGlobal` 公共导出面的增量声明。
  4. **批量断言协议（`ft.expectBatch` + 跨页单次 CDP 往返）**：定义批量断言数据结构、并发/短回路策略、逐条 `assert.result` 上报保真度，以及跨页模式 1 次 `Runtime.evaluate` 往返执行 N 条断言的可行性证明与边界（仅纯读断言可合批，交互动作不可合批）。

## Non-Goals

- 不修改 `packages/flux-test-driver` 代码（代码实施与回归测试在 P2）。
- 不强制改写全部 249 个存量 spec（P2 优先通过驱动层透明加速，仅在验证/需要处示范 `getByText`）。

## Task Route

- Type: `architecture change`（断言与定位器快路径设计）
- Owner Docs: `docs/architecture/flux-test-runner-v2.md` §6；`docs/backlog/flux-cli-performance-roadmap.md`
- Skill Selection Basis: `none`

## Infrastructure And Config Prereqs

- **verify 键绑定**：`doc-check` = `pnpm check:docs-garbled && pnpm check:active-doc-code-anchors && pnpm check:windows-safe-filenames && node tools/plan-status.mjs --check docs/plans/2026-12-02-fcd3-assertion-fast-path-design-plan.md`
- **执行地**：独立 worktree `../nop-chaos-flux-perf-wt`（分支 `perf/flux-cli-v2`）。
- No infra prereqs beyond existing baseline.

## Test Strategy

- Tier: **Not applicable** — pure architecture design documentation with zero runtime behavioral change; verified by `doc-check`.

## Phase 1 — 编写 `docs/architecture/flux-test-runner-v2.md` §6 断言快路径设计

Targets: `docs/architecture/flux-test-runner-v2.md`
Skill: none

- [x] Decision: 确立「外层唯一重试循环 + 内层零等待即时探针」不变量，以及 `centerOf()` 视口内跳过 120ms 睡眠的安全判据（bbox 在视口内 + 非零宽高）。
- [x] Add: 在 `docs/architecture/flux-test-runner-v2.md` 填充 §6：9 类断言×正/反向真值与缺失元素矩阵、原生时钟自保机制、`centerOf` 与自适应轮询参数、`getByText(text, { exact })` 完整语义与边界、`expectBatch` 协议与单 CDP 往返可行性论证、P2 涉及 `packages/flux-test-driver/src/index.ts` 与 `types.ts` 导出面增量清单。
- [x] Proof: 核对 `expect-web.ts`、`locator.ts`、`ft.ts` 源码行号锚点与语义矩阵逐项一致。

Exit Criteria:

- [x] §6 覆盖 roadmap D3 全部要点（负向等待快路径 + exact-text + 批量断言单往返可行性）及 `centerOf`/轮询扩展热点
- [x] P2 验收指标（`input-suggest` ≥1.5× Playwright）有清晰的量化拆解依据

## Phase 2 — Roadmap 同步与文档静态门禁

Targets: `docs/backlog/flux-cli-performance-roadmap.md`、`docs/logs/2026/12-02.md`
Skill: none

- [x] Add: 更新 roadmap Phase Status D3 行与 `docs/logs/2026/12-02.md` D3 设计条目。
- [x] Proof: 运行 `doc-check` 确认 exit 0。

Exit Criteria:

- [x] `doc-check` 全绿
- [x] `docs/logs/2026/12-02.md` 已记录 D3 关键设计决策

## Draft Review Record

- dispatch review #review-20261202-fcd3-assertion-fast-path-design-plan-1-d0484a74 to agent_d0484a74-0d83-4cee-80df-ebd34e5b8554
- 2026-12-02：iteration 1，共识 pass #review-20261202-fcd3-assertion-fast-path-design-plan-1-d0484a74

  独立审查 0 Blocking / 0 Major：全部 live 锚点（expect-web.ts:24-98、locator.ts:11-22 & 155-198、ft.ts:139-151、clock-shim.ts:59-66、H1 input-suggest 16.36s 基线）逐一核实成立，计划激活。

## Execution

- Executor: agent_b8a8ad4f-8853-4bc5-a9ef-f83b1e191c64

## Verification

- payload 83a90d331d92a7eaaa99de280b5f087ce1270b054cd1ba999ab901d460f3bd2e base=ce332d3105af837bcf23732d529e572bf7018591 paths=["docs/architecture/flux-test-runner-v2.md","docs/backlog/flux-cli-performance-roadmap.md","docs/logs/2026/12-02.md","docs/plans/2026-12-02-fcd3-assertion-fast-path-design-plan.md"]
- pass doc-check 20261202-d3 exit=0 payload=83a90d331d92a7eaaa99de280b5f087ce1270b054cd1ba999ab901d460f3bd2e

## Closure

- dispatch audit #audit-20261202-fcd3-assertion-fast-path-design-plan-1-c7a93e41 to agent_2f72e93d-3a8c-4613-b4bf-b61ee1195295
- accepted #audit-20261202-fcd3-assertion-fast-path-design-plan-1-c7a93e41: D3 independent closure audit accepted (0 Blocking / 0 Major / 2 Minor; flux-test-runner-v2.md §6 outer-only retry + probeNow 9-assertion matrix, 5 native clock cache points, centerOf viewport fast-path, getByText, expectBatch + cross-page single CDP round-trip, dual-package export delta, input-suggest breakdown; 43.3KB < 50KB; doc-check exit 0) payload=83a90d331d92a7eaaa99de280b5f087ce1270b054cd1ba999ab901d460f3bd2e ownership=whole-files

## Deferred But Adjudicated
