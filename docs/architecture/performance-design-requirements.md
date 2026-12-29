# Performance Design Requirements

## Purpose

Define mandatory performance design constraints for Flux core/runtime/react/renderers.

This is a normative design requirements document.

## Source Basis

- `docs/architecture/flux-core.md`
- `docs/architecture/renderer-runtime.md`
- `docs/architecture/flux-runtime-module-boundaries.md`
- `docs/architecture/flow-designer/design.md`
- `docs/archive/analysis/2026-03-31-deep-architecture-analysis.md`

## Performance Boundary Principles

0. Composite scope cascades filter by change paths (plan 2026-09-28-6 P12).

- A child composite scope skips its view rebuild and listener fan-out when a
  parent change's paths are ALL shadowed by the child's own root keys
  (`scope.ts parentChangeFullyShadowed`). Path-less changes normalize to
  `['*']` and always notify (safe fallback); explicit-path updates (`set`,
  `merge`) are the filtered fast path. Subscribe-side dependency matching
  caches derived artifacts per dependency-set / change object identity
  (`scope-change.ts`) — never rebuild per change × subscriber.

1. Compile once, execute many.

- Prefer compile-time normalization over repeated runtime interpretation.

2. Keep identity stable when semantic value is unchanged.

- Reuse references for unchanged computed results.
- Avoid unnecessary allocations in hot render/update paths.

3. Subscription granularity over broad invalidation.

- Prefer selective subscriptions and scoped updates.
- Avoid full-tree updates for local state changes.
- When the substrate supports it, carry changed-path payloads through subscriptions so render-time resolution can cheaply skip unrelated work.

4. Immutable update semantics for observable state.

- Do not mutate shared state containers in place on critical paths.
- Ensure change detection can rely on structural identity rules.

5. Avoid accidental quadratic paths in interaction loops.

- Review map/find/filter nesting on node/edge collections.
- Use indexed lookup structures where interaction scale can grow.

6. Keep diagnostics and safety checks lightweight on hot paths.

- Expensive deep compare/stringify operations should not run per interaction tick.
- Debugger and performance instrumentation must be explicitly gated. Disabled mode must not execute equivalent render/update event append work, deep payload shaping, or debug-data capture just because the tooling package is present.
- Runtime-owned store diagnostics follow the same rule: disabled mode must avoid commit-buffer append work and deep snapshot cloning, and enabled mode must keep retained history bounded.

## Mandatory Requirements

## P1. No full-graph stringify checks in hot paths

- Dirty tracking must use revisions/version counters or equivalent incremental markers.

## P2. No avoidable O(n^2) loops for graph editing operations

- For repeated id-based lookup in loops, pre-index by id (`Map`) before transformation.

## P3. Maintain immutable updates in shared state models

- Bulk update paths must produce new containers when values change.

## P4. Controlled vs uncontrolled model consistency

- Do not maintain pseudo-controlled state that is not actually wired to controlled props/APIs.

## P5. Predictable async behavior

- Debounce/throttle/request coordination promises must always settle deterministically.
- All async `useEffect` closures that perform network or runtime requests MUST use `AbortController` for lifecycle management: call `controller.abort()` in the cleanup return to prevent stale updates from being applied after the component unmounts or dependencies change.
- The two cancellation layers are distinct: (1) **ignore stale results** — check `signal.aborted` before calling `setState`; (2) **abort in-flight tasks** — pass `signal` to fetch/runtime APIs that support it. Both layers must be present when the runtime API accepts a signal.
- A `run()` reachable more than once within a single effect lifecycle (e.g. an initial autoload plus an exposed `refresh` capability) MUST capture its abort controller per invocation (`const myController = new AbortController()`) and check `myController.signal.aborted` after each `await`. A shared effect-scope `let controller` is unsafe: a later run reassigns it, so an aborted earlier run reads the wrong controller post-`await` and its stale result or spurious error wins (regression: `dynamic-renderer` F4).
- An in-flight guard ref (a concurrency marker such as `inFlightKeyRef`, distinct from a success marker such as `lastInitKeyRef`) MUST be cleared in the same cleanup that aborts its controller. Refs outlive the effect body; if cleanup aborts but leaves the marker, a mid-init change to a non-activation dependency strands the marker and the next effect body bails, silently dropping init for that activation key. When a promise's settlement also clears the marker, gate that clear on controller identity (`abortRef.current === controller`) so a stale aborted promise cannot clear a fresh re-run's marker (regression: `FormRenderer` F5).

## P6. Observability for performance-sensitive failures

- Swallowed errors that can cause hidden degraded behavior are prohibited in runtime-critical paths.

## P8. Comparative measurement surfaces must label what they actually measure

- A playground or debug page may expose same-environment comparative measurements, but it must not present queueing/scheduling time as pure render cost.
- If a metric includes scheduling, settle, or quiescence wait, the UI and docs must label that explicitly.
- Page-level comparative measurement is allowed; cross-machine benchmark claims are not allowed unless a separate benchmark contract exists.

## P9. Debug-only and perf-only paths must be owner-controlled

- `debugger disabled` means the runtime/debugger boundary does not enable component-registry debug capture and does not append high-frequency debugger events.
- Performance-specific debugger capture may use a separate explicit gate, but that gate must default to the ordinary-runtime-safe path unless the host deliberately enables it.

## P7. Field-state hooks must use per-path subscription, not full-store broadcast

- Any React hook that reads per-field state (errors, touched, validating, dirty,
  visited) MUST subscribe via `FormStoreApi.subscribeToPath(path, listener)`, not via
  the full-store `subscribe` broadcast.
- The broadcast subscription is reserved for form-level consumers (submit banner,
  debugger, form-level error summary).
- Projected stores (`createPrefixedStore`, `createItemStore`, `createVariantStore`)
  must delegate `subscribeToPath` to the parent store with path translation; they must
  not create an intermediate full-store broadcast and then filter by prefix.
- Rationale: in a 1 000-field form, a single keystroke that updates one field must wake
  only the hook(s) subscribed to that field — O(1) wake-ups, not O(n).
- See `docs/archive/plans/90-form-store-per-path-subscription-plan.md` for the per-path subscription
  implementation history and `docs/archive/plans/91-form-field-state-normalization-refactor-plan.md`
  for the unified `fieldStates` map refactor.
- FW-1 (2026-12-28, plan `docs/plans/2026-12-28-fw1-store-channel-deps-index-plan.md`) generalizes the
  same O(1) wake principle beyond FormStore: the kernel `__subscribeChange__` store channel now carries
  an optional static `deps` set and root-bucket-indexes entries with known deps (kernel-side hit test in
  the flush loop); wildcard/dynamic-deps entries keep the conservative alwaysBucket fallback (red line 4).
  Scope-level subscribers ride the same index through `subscribeScopeDeps`; channel semantics live in
  `docs/architecture/dependency-tracking.md` §1.5/§1.6.

## Recommended Patterns

- Use revision counters for dirty/changed flags.
- Use single-pass transforms for bulk collection updates.
- Split contexts/stores by change frequency.
- Prefer explicit cache invalidation over ad-hoc global cache retention.
- Add targeted regression tests for performance-sensitive logic paths.

### 落地注记：context 订阅收敛的成员归属判据（mmr M4b，2026-11-28）

"Split contexts by change frequency" 的落地判据是 **provider 边界形状**，不只是变更频率：
mmr M4b（plan `docs/plans/2026-11-28-mmr-m4b-context-convergence-plan.md`）把
`NodeRendererResolved` 的 8 context 订阅收敛为聚合单读 + 保留通道时，聚合成员的
准入条件是"纯页面级 provider + 最近边界语义可被 layered merge 承载"
（runtime/page/surfaceRuntime 三成员，`PageAmbientProvider` 在页面 + dialog surface
边界 layered）。变更频率相同但 provider 位于 renderer-node 边界的通道
（form/pickerRuntime/validationScope——分别由 form 渲染器、picker content 子树、
复合域 validation owner 提供）**不得并入页面级聚合**：页面级摊平会静默把
"最近边界"语义错配成"页面值"，与深度作用域通道（instancePath/classAliases）
同级禁止。profiler 基线（同页 before/after 曲线、六通道 identity 变更时机表）
是该判据的证据面；消费侧聚合读必须由不粗化判别网守护
（`packages/flux-react/src/__tests__/ambient-context-convergence.test.tsx`）。

## M5-prereq Benchmark Contract (mmr M5, 2026-11-29)

Normative benchmark contract for the flux-metamodel-refactor M5 work item
(plan `docs/plans/2026-11-28-mmr-m5-static-analysis-perf-plan.md`). It is the
gate that must exist in writing before any M5 optimization code lands
(roadmap red line). The M4b profiler surface (convergence-profile channel) is
NOT this contract; this contract extends the same page with independent
measurement modules and must not stack a second `<Profiler>` on the page.

### Collection Surface

- Page: `#/performance-table` in the playground dev server (port 4175 caliber,
  same as e2e), `?diagnostics=1` profile, Chrome via the flux-test-server CDP
  launcher. Programmatic fixed script only — manual numbers are not contract
  numbers.
- Fixed interaction script (M4b caliber reused): filter input ×20 →
  scope writes ×10 → pagination next ×5, per-bracket segmented over the single
  existing `<Profiler>` commit channel.
- Every collected number carries: a time-caliber label (P8 — `<Profiler>`
  actualDuration is commit time, never scheduling wait; scheduling/quiescence
  waits are reported separately when present) and a machine load snapshot.
  Numbers collected while 1-minute load average > 40 are not contract numbers.
- before/after comparisons use the same script, same page, same diagnostics
  profile, 3 runs each, min-value caliber.

### Metrics And Thresholds

1. **p95 per-node refresh latency** — P95 of the per-commit `actualDuration`
   distribution per interaction bracket (commit-time caliber, P8 label).
   Threshold (drafted value, calibrated against before-data in the plan):
   after must stay within `before × 1.10` per bracket (noise band; no
   regression), and the scope-write bracket is expected to improve measurably
   from T4-2/T4-3. Failure to hold the noise band on any bracket is a
   regression and blocks M5 closure.
2. **Large-table scroll frame rate** — rAF delta series captured while the
   virtualized mode table body is scrolled by a scripted stepped scroll.
   Threshold (drafted value): average ≥ 40 fps during the scroll bracket
   (same caliber as the scada-perf e2e gate) and p95 frame delta ≤ 40 ms.
3. **Subscriber wake-ups per single scope change** — listener invocations
   observed on the page scope store (`root ScopeRef.store`) for one scripted
   scope update, counted via a DEV-gated registration-time wrapper installed
   by the bench module before passive-phase subscriptions of the same commit
   (layout-effect arming; zero-leak for same-commit subscribers; surface is
   direct listeners on that one store — child-store fan-out counted as one).
   Threshold: no hard pass/fail bound; the measured count is the P7 fan-out
   baseline consumed by the T4-4 signal-projection gate decision.

4. **Filter-input commits-per-keystroke (FW-7, 2026-12-28)** — on the fixed
   filter-input bracket (20 scripted keystrokes over
   `perfState.filterText`), `commitsDelta / steps` — a **commit-count
   caliber**, deliberately independent of the P8 commit-time caliber above
   (`actualDuration` ms stays metric 1's concern and is never folded into
   this number). Contract caliber: fixed benchmark page
   `#/performance-table` with `?diagnostics=1`, fixed interaction script,
   min-of-3 runs, contract window load <40. Threshold (user-signed value,
   2026-12-28): **≤ 2 commits per keystroke (min-of-3)**. Derived on the
   bench output face as `bracket.commitsPerKeystroke`
   (`apps/playground/src/pages/performance-table/m5-bench.ts`) and batched by
   `scripts/bench/lib/m5-bench-commits-per-keystroke.mjs` (min-of-N driver
   verdict in `m5-bench-batch.mjs`). Dated-note: added by plan
   `docs/plans/2026-12-28-fw7-input-commit-reduction-plan.md` (red line 1:
   contract lands before any input-path optimization code).
5. **Formula-leaf eval count (FW-10, 2026-12-28)** — `formula-leaf-eval-count`:
   the number of flux-formula leaf-level `evaluateLeaf`/`exec` executions
   (expression-node / template-node leaves) under a fixed discriminating
   workload, same write sequence before/after. Counting surface: in-process
   vitest counter face behind an explicit module-level gate (FW-13③ form,
   NOT `import.meta.env`) + flux-slice modeling rerun ×3 as the modeling
   comparison face (independent caliber, disclosed separately). The
   min-of-3 / load<40 contract window applies to the optional page-level
   corroboration face only. P8 caliber note: this metric counts evaluation
   occurrences and is deliberately independent of the P8 commit-time caliber
   (ms) and of metric 3's wake-ups caliber — the three are never merged.
   before/after caliber binds the user-signed comparison anchor
   「flux-slice modeling 200,970 → 4,030 (~50x)」 as the _modeling-form_
   reference; real-workload results are reported as measured and honestly
   revised when the modeling magnitude is not reachable (no page-level
   claims). Dated-note: added by plan
   `docs/plans/2026-12-28-fw10-formula-signal-graph-plan.md` (red line 1:
   this contract entry landed before any leaf-gating optimization code —
   provable via git/diff time order).

6. **Pagination-next commits-per-click (R.2, 2026-12-29)** — on the fixed
   pagination-next bracket (5 scripted pagination-next clicks),
   `commitsDelta / clicks` — a **commit-count caliber**, deliberately
   independent of the P8 commit-time ms caliber above and of metric 3's
   wake-ups caliber (the three are never merged). Contract caliber: fixed
   benchmark page `#/performance-table` with `?diagnostics=1`, fixed
   interaction script, min-of-3 runs, contract window load <40. Threshold
   ≤ **2 commits per click (min-of-3)**. Derived on the bench output face as
   `bracket.commitsPerClick` (`apps/playground/src/pages/performance-table/m5-bench.ts`)
   and batched by `scripts/bench/lib/m5-bench-commits-per-click.mjs`
   (min-of-N driver verdict in `m5-bench-batch.mjs`). Dated-note: added by
   plan `docs/plans/2026-12-29-r2-pagination-commit-reduction-plan.md`
   (red line 1: this contract entry lands before any pagination-path
   optimization code — provable via git/diff time order). Registration
   rationale: same-family generalization of the user-signed FW-7 metric 4
   「commits/击键 ≤2」(signed 2026-12-28) — the isomorphic mechanism
   (write→cascade commit product reduction) applied to the pagination click
   channel; the ≤2 threshold inherits the same-family signed value
   (registration-only generalization, no separate sign-off awaited). The
   main pagination target p95 per-node commit ≤9ms is already signed in the
   roadmap 10x table (FW-2 carrier row) and binds directly.

7. **Virtualized-paginated target configuration (R.4, 2026-12-29)** —
   dated-note (red line 1: this contract amendment lands before any
   virtualization-gate code — provable via git/diff time order; plan
   `docs/plans/2026-12-29-r4-table-row-virtualization-plan.md`). The official
   pagination target configuration is amended to: the fixed paginated
   benchmark table additionally carries schema opt-in
   `virtualThreshold: 50` + `scrollHeight: 640` (the opt-in combination; no
   default-behavior change — without an explicit `virtualThreshold` the
   pagination path is byte-identical). The main pagination target p95
   per-node commit ≤9ms (min-of-3, load<40, P8 commit-time label) binds to
   this virtualized-paginated target surface, authorized by Human Gate 2
   (2026-12-29, user). The non-virtual pagination bracket is retained as the
   conservative comparison surface with the metric 1 noise-band commitment
   only (no regression ×1.10). Metric calibers 1/6 (min-of-3, load<40, P8)
   are unchanged; p95 ms and commits/click are reported as separate columns
   and never merged (P8). Residual honesty rule: if the extrapolated
   viewport-row necessary-render remainder keeps p95 > 9ms, the three-state
   verdict is recorded as measured (residual B-segment = viewport+overscan
   row necessary render; C/D faces belong to R.3 and are never folded into
   R.4 claims).

### Gate Role

- Metrics 1–3 constitute the M5-prereq baseline; after-numbers must satisfy
  metric 1 (no regression beyond noise) and metric 2 (fps floor) for M5 to
  close. Metric 3 is observational (signal-projection gate input).
- If after-numbers breach a threshold (越线判据命中), the T4-4
  signal-projection work opens a successor plan; it never starts inside M5.
- Dated-note (2026-12-27, FW-11 plan): the M5 collection 工艺 is productized
  as `scripts/bench/m5-bench-probe.mjs` / `m5-bench-batch.mjs` /
  `m5-bench-ab.mjs` (+ `scripts/bench/lib/m5-bench-*.mjs`; root script
  `bench:m5`) — same collection surface and load contract calibers as above
  (contract window load <40, quiet window load <25); the scripts change no
  contract semantics, only replace the former `_tmp` drivers (overwrite
  protection, parameterized outputs, A/B interleave driver with guarded
  DEFAULT_BACKEND flip + git-clean restore).
- Dated-note (2026-12-29, R.2 plan
  `docs/plans/2026-12-29-r2-pagination-commit-reduction-plan.md`): the
  m5-bench-ab dual-backend A/B interleave mode is **retired as unusable on
  current HEAD** — the kernel `DEFAULT_BACKEND` module constant was removed
  with the stage-A src implementation (`kernel.ts` hardcodes
  `resolveKernelRecordStorage(options?.backend ?? 'signal')`; the
  `kernel-backends.ts` factory table registers only `signal`), so the
  guarded DEFAULT_BACKEND flip in `scripts/bench/lib/m5-bench-ab-core.mjs`
  can no longer match its target line and refuses to run (R.1 evidenced).
  Do not attempt m5-bench-ab in R rounds until a successor slice rebuilds
  the second arm as a kernel-backends factory seam injecting the stage-A
  replica (registered in that plan's Deferred But Adjudicated). All R.2
  contract numbers remain signal single-backend caliber (the only
  production backend).
- Dated-note (2026-12-28, FW-12 plan): kernel-layer dual-backend dispatch
  micro-benchmark face is rerunnable as `pnpm bench:kernel-dispatch`
  (`packages/flux-runtime/src/state-kernel/__tests__/kernel-dispatch.bench.ts`;
  output `_tmp/fw12-kernel-dispatch-bench.json`, load-window caliber same as
  above) — the kernel-layer face complementary to the m5 page-level face
  above; research caliber, numbers carry no compliance/threshold claims.

### M5 Closure Record (2026-11-29)

Contract numbers collected in sub-40 load windows (before 23.8/21.8/17.6,
after 12.2/13.5/16.1; min-value caliber, 3 runs each, same script/page/
`?diagnostics=1` profile; before = HEAD `fa3f7f970` worktree, after = M5
payload):

| Metric (min of 3)               | before     | after      | gate            | verdict |
| ------------------------------- | ---------- | ---------- | --------------- | ------- |
| filter-input p95 commit (ms)    | 93.6       | 90.1       | ≤ before × 1.10 | pass    |
| scope-write p95 commit (ms)     | 3.4        | 3.3        | ≤ before × 1.10 | pass    |
| pagination-next p95 commit (ms) | 87.4       | 87.1       | ≤ before × 1.10 | pass    |
| scroll avg fps / p95 Δ (ms)     | 59.48/26.0 | 58.57/25.7 | ≥ 40 / ≤ 40     | pass    |
| wake-ups per scope change       | 65         | 65         | observational   | —       |

Commit counts per bracket are identical before/after (81/26/20) — render
parity under the fixed script. No bracket breached the noise band and the
fps floor holds, so the T4-4 signal-projection reopening condition is NOT
met: M5 closes on the three static optimizations with the retest within
bounds; signal projection stays a Deferred adjudicated item (reopening
event = threshold breach + the four T4-4 gate conditions). Calibrated
thresholds: the drafted values above held against before-data without
adjustment. Timing caliber P8: `<Profiler>` actualDuration (commit time,
not scheduling wait). Raw runs: `_tmp/mmr-m5-before-try6-summary.json` /
`_tmp/mmr-m5-after-try7-summary.json` (regenerable via
`_tmp/mmr-m5-bench-3runs.mjs`; watcher `_tmp/mmr-m5-phase5-watcher.mjs`).

### React Compiler

- The playground build chain ingests the React Compiler via `@rolldown/plugin-babel` + `babel-plugin-react-compiler` configured in `apps/playground/vite.config.ts`.
- The `eslint-plugin-react-compiler` rule `react-compiler/react-compiler` is set to `error` in `eslint.config.js`. Any new code that introduces compiler-hostile patterns (mutating props, conditional hook calls, etc.) will fail lint.
- **Do not remove existing `useMemo` / `useCallback` without profiling evidence that the compiler has taken over that boundary.** Only retire manual memoization after verifying the compiler successfully compiles the component and a before/after profile confirms no regression.
- **Retirement evidence must come from a compiler-active pipeline.** The default package vitest transform does NOT apply `reactCompilerPreset` (only `packages/flux-react/vitest.config.ts` scopes it to the selector-fork module, and `apps/playground/vite.config.ts` applies it at build time). A `React.memo`/`memo` retirement therefore cannot be validated by the default unit layer — removing the wrapper there re-renders unconditionally and fakes a regression. Evidence paths: an e2e round against the compiled playground runtime, or a preset-scoped unit transform mirroring the selector-fork precedent. Same rule extends to bare `React.memo` wraps (`[info]` audit candidates in `check:audit-react19-optimization-candidates`; mmr-m4 Phase 4 adjudicated all 17 live sites keep for exactly this reason).

### `startTransition` / `useTransition`

- Use `startTransition` (or `useTransition`) for state updates that control **non-urgent**, deferred re-renders: pagination page changes, sort/filter toggles, row selection batch updates, and sheet/tab switching. These are already applied in `useTablePagination`, `useTableSelection`.
- **Never** wrap the user's primary input handler (the click itself, the keystroke capture) inside a transition — only the resulting derived state update belongs in a transition.
- Use `useDeferredValue` to defer expensive downstream computations (e.g. large filtered dataset) rather than the interaction source.

### Module Boundary Rules for Hot Paths

- Large renderer components must be decomposed into independent modules when they mix data derivation, state management, UI rendering, and side-effect bindings in a single file.
- See `packages/flux-renderers-data/src/table-renderer/` and `packages/spreadsheet-renderers/src/spreadsheet-interactions/` as reference splits.
- Each sub-module must be independently typecheckable and testable.

## Prohibited Patterns

- Repeated `findIndex/find` inside mutation loops on large collections.
- Deep `JSON.stringify` comparisons on every interactive update.
- In-place mutation mixed with reference-based change detection.
- Ambiguous viewport/state ownership in interactive canvas components.
- Using bare boolean flags (`let cancelled = false`) instead of `AbortController` in async `useEffect` closures.
- Using `startTransition` around input event handlers or state that must respond synchronously (e.g., typing, pointer capture).
- Skipping React Compiler output verification after adding or refactoring components in hot-path packages.

## Design Review Checklist

Before merge, answer all:

- Is this path executed per interaction or per render?
- Does the change introduce repeated linear scans inside loops?
- Are unchanged values preserving references where expected?
- Is state update strategy immutable and observable?
- Are async cancellation/debounce semantics deterministic?
- Are potential degradations covered by tests or monitors?

## Documentation Sync Requirements

When this document changes or related constraints change, review:

- `docs/index.md`
- `docs/references/maintenance-checklist.md`
- architecture docs for impacted packages/modules

## Table Virtualization Contract (plan 2026-09-28-7)

1. **(Amended 2026-12-29, R.4, plan
   `docs/plans/2026-12-29-r4-table-row-virtualization-plan.md`; Gate 2
   authorized)** `virtualThreshold` activates the VirtualBody path when the
   source exceeds the threshold. Original contract (2026-09-28-7): only when
   pagination is explicitly disabled. Amendment: the `virtualThreshold ×
pagination` combination now composes — with pagination enabled the
   virtualizer windows the current page slice (previously `virtualThreshold`
   was silently ignored under pagination). Schema opt-in only: the default
   (no `virtualThreshold`) path is byte-identical; repo-compat evidence
   shows no existing schema combined both fields. Known untested combinations
   registered below stay as-is. The performance-table harness
   `virtualized` mode (1000 rows, scrollHeight 640, unpaginated) remains its
   regression surface — `tests/e2e/flux/table-virtual-body.flux-spec.ts` is
   the binding compiled-build guard (happy-dom cannot reproduce
   compiler-interaction defects); the virtualized-paginated combination is
   guarded by `packages/flux-renderers-data/src/__tests__/table-virtual-pagination.test.tsx`
   plus the R.4 bench target surface. a11y disclosure: rows outside the
   rendered window are not in the DOM (screen-reader/Tab unreachable) — an
   accepted, industry-standard cost of row windowing, disclosed here;
   `aria-rowcount` / focus-outside-window enhancement is deferred to the
   generalization successor (R.4.1 candidate).

2. Compiler exemption registry: `use-table-row-scope-cache.ts` carries a
   file-level `'use no memo'` directive (must be the first statement, before
   imports). Rationale: the hook owns module-level mutable caches, a version
   counter, `useSyncExternalStore` subscription, and post-render population via
   layout effect — the React Compiler transform of that combination broke the
   bump→re-render→flattened-items chain and silently emitted a zero-row body
   (2026-09-28, live-bisect evidence in
   `docs/plans/2026-09-28-7-virtual-body-live-defect-plan.md`). Do not remove
   the directive without re-running the e2e guard; do not add module-state +
   version-counter hooks to compiler-transformed files without a bisect check.

3. Virtual window expectations: rows are measured (estimateSize only seeds).
   Rich mixed-renderer rows measure ~190px+ — short scrolls legitimately keep
   row 0 inside the overscan window; window-follow assertions must scroll deep
   (see the e2e spec's scroll case).

## List/Transfer Windowing Contract (plan 2026-09-29-6)

- **List infinite windowing**: `pagination.enabled + mode: 'infinite'` with accumulated items > 150 (`LIST_VIRTUAL_THRESHOLD`) renders only the visible window via `useListWindowing`. The scroll element is the nearest scrollable ancestor (inline `overflowY` probed first, MM-20 precedent); with no scrollable ancestor the list falls back to full mount — windowing never introduces a wrapper, maxHeight, or schema field (layout-neutral, closes the 2026-09-28-2 deferral).
- **Scope lifecycle**: off-window item scopes dispose and remount; selection lives in renderer component state and persists across windows. Nested stateful content inside item regions does not survive window unmounts (documented boundary).
- **Transfer panes**: candidate/selected panes virtualize above 200 options (`TRANSFER_PANE_VIRTUAL_THRESHOLD`) using their own `max-h-64` scroll container as the scroll element; the roving-tabindex UL is container-level and unchanged, and the active row follows the window via `scrollToIndex`. Below the threshold panes mount fully.
- **Selection indexing**: transfer selected-entry labels resolve through a memoized `Map<value, option>` index (O(S+N)); move-all uses Set-guarded order-preserving append (no O(S²) `includes` scans).
