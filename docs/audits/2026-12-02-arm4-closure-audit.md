# arm4 Independent Closure Audit

- **Date**: 2026-12-02
- **Auditor**: Independent fresh-context subagent (did not execute arm4)
- **Target**: `docs/backlog/audit-remediation-r4-roadmap.md` · `docs/audits/arm4-index.md` · 7 audit reports `docs/audits/2026-12-02-arm4-MA*.md` · 19 arm4-owned modified files
- **Verdict**: **`fail`**

> 5 blocking items prevent closure (incomplete XSS sanitization on explicitly reported `style="..."` fields in `render-html.ts`; ineffective R1 WeakRef fix with GC-flaky test regression; nested-rollback return-value regression in `flow-designer-core/src/core.ts:608`; newly introduced unregistered duplicate clone breaking `check:duplicates-baseline` masked by short-circuiting `pnpm check`; and missing registration of all 7 reports and all 32 P2/P3 findings in `arm4-index.md`).

---

## Blocking Items (Must Resolve Before Closure)

### BLK-1 — `P0-MA2.2-001` / `P1-MA2.2-002` (`packages/flux-print-core/src/render-html.ts`): Unescaped `style="..."` interpolations remain exploitable for stored XSS

- **Evidence**:
  - `docs/audits/2026-12-02-arm4-MA2.2-renderers-security-adversarial.md:68` (`P1-MA2.2-002`) explicitly flagged `element.fit`, `style.textAlign`, `style.fontWeight`, and `style.fontStyle` as unescaped interpolations inside double-quoted `style="..."` attributes mounted via `export-pdf.ts:17` (`container.innerHTML = pageHtml`).
  - Current `packages/flux-print-core/src/render-html.ts` only wrapped `element.fit` (L102) and `template.page.background` (L139) while leaving the following string interpolations **completely unsanitized** inside `style="..."`:
    - `style.textAlign` (L52): `` `text-align:${style.textAlign ?? 'left'}` ``
    - `style.fontWeight` (L61): `` `font-weight:${style.fontWeight}` ``
    - `style.fontStyle` (L62): `` `font-style:${style.fontStyle}` ``
    - `column.align` in table `<th>`/`<td>`/`<tfoot>` (L84, L89, L95): `text-align:${column.align ?? 'left'}`
  - Additionally, `validatePrintTemplate` (`packages/flux-print-core/src/validate.ts`) does not validate `style.*`, `column.align`, or numeric layout/style fields (`rotate` L43, `zIndex` L44, `fontSize` L51, `lineHeight` L53, `opacity` L63, `borderWidth` L113/L121, `watermark.opacity`/`rotate` L134, `paper.width`/`height` L160). A persisted JSON template setting `style.textAlign = 'left"><img src=x onerror=alert(1)>'` or `column.align = 'left"><img src=x onerror=alert(1)>'` passes `assertNoErrorDiagnostics` with zero errors and still breaks out of `style="..."` into `container.innerHTML`.
- **Required Fix**: Pass `style.textAlign`, `style.fontWeight`, `style.fontStyle`, and `column.align` through `cssSafe` (or strict enum whitelists), coerce/guard numeric style values (e.g. `Number.isFinite` / `cssSafe(String(...))`), or `escapeHtml(...)` the entire assembled `style="..."` attribute value at every emission site, and extend `packages/flux-print-core/src/render-html.test.ts` to cover `textAlign`, `fontWeight`, `fontStyle`, and `column.align`.

### BLK-2 — `R1` / `P1-MA2.1-001` (`packages/flux-core/src/snapshot-index.ts`): `WeakRef<RendererRegistry>` does not fix the reported leak and makes snapshot tests GC-flaky

- **Evidence**:
  1. **Factory-closure registry never dies**: `createSchemaRenderer` (`packages/flux-react/src/schema-renderer.tsx:231-232`) creates `const registry = installBindings(createRendererRegistry(), bindings)` once in the factory closure. That registry lives for the entire application lifetime even after `<SchemaRenderer>` unmounts and its `runtime` is disposed. Thus `new WeakRef(registry)` **never becomes collectable** for `createSchemaRenderer`-produced components.
  2. **Live-runtime leak completely unaddressed**: Even with a custom per-runtime `props.registry`, the exact `P1-MA2.1-001` scenario is a long-lived SPA or designer session compiling ephemeral fragments/dialogs on a live runtime (`packages/flux-react/src/render-nodes.tsx:254, 286`). While the runtime is alive, `registry` is strongly retained, so every dynamic compile appends a permanent monotonic `SnapshotId -> WeakRef<RendererRegistry>` entry to `snapshotRegistries` even after the dynamic schema input is GC'd from `normalizedInputCompileCache` (`WeakMap`). The R1 claim in `snapshot-index.ts:11-15` and `audit-remediation-r4-roadmap.md` ("growth mirrors the per-runtime compile cache (live trees only)") is factually incorrect.
  3. **No production sweep of dead entries**: `snapshotRegistries` uses no `FinalizationRegistry` and performs no sweep on `recordSnapshotRegistry()`. Dead entries are only deleted in `getSnapshotRegistry(deadId)` (never called for GC'd trees) or `snapshotRegistrySize()` (test-only export), so dead `number -> WeakRef` entries still leak in production even if a custom registry is GC'd.
  4. **GC-flaky regression on existing tests**: `snapshotRegistrySize()` (`packages/flux-core/src/snapshot-index.ts:46-56`) now deletes dead `WeakRef`s globally on read. `packages/flux-core/src/snapshot-index.test.ts:30` passes unreferenced `fakeRegistry()` temporaries and asserts `expect(snapshotRegistrySize()).toBe(before + 16)`, and `packages/flux-react/src/__tests__/schema-renderer-snapshot-release.test.tsx:51-57` asserts `expect(snapshotRegistrySize()).toBe(live - 1)`. Any GC cycle occurring mid-test drops unrelated weak entries and breaks both assertions nondeterministically.
  - Note: `packages/flux-react/src/__tests__/dialog-reopen-compile-once.test.tsx` passes (`M3P1 first-open compiles = 2 reopen delta = 0`), confirming `renderer-binding.ts` `getSnapshotRegistry` resolves on dialog reopen — but only because `registry` is never collected.
- **Required Fix**: Tie non-root snapshot reclamation to the lifetime of the compiled tree / cache entry (e.g. `FinalizationRegistry` registered on the compiled `TemplateNode`/cache entry or input object in `render-nodes.tsx`, or a `WeakMap` keyed by compiled node/token rather than a monotonic numeric ID held strongly in a global `Map`), keep `dialog-reopen-compile-once.test.tsx` green, add a regression test proving bounded index size across dynamic `RenderNodes` compiles on a live runtime, and ensure `snapshot-index.test.ts` retains strong references where asserting live counts.

### BLK-3 — `P1-MA1.3-002` (`packages/flow-designer-core/src/core/transactions.ts`): Reversing `rolledBackIds` breaks `core.rollbackTransaction(outerTxId)` return value

- **Evidence**:
  - `packages/flow-designer-core/src/core/transactions.ts:108-113` fixed the off-by-one loop (`i = innerStack.length - 1; i >= 0`), changing `rolledBackIds` for `stack = [A, B, C]` rolling back `A` from buggy `['A', 'B', 'A']` to inner-to-outer `['C', 'B', 'A']`.
  - However, its sole caller `packages/flow-designer-core/src/core.ts:601-608` was not updated:
    ```ts
    for (const rolledBackId of result.rolledBackIds) {
      emit({ type: 'transactionRolledBack', transactionId: rolledBackId });
    }
    ...
    return { ok: true, transactionId: result.rolledBackIds[0] };
    ```
  - Previously `result.rolledBackIds[0]` was always `txn.id` (the requested target transaction). Now `result.rolledBackIds[0]` is the **innermost** transaction ID (`'C'`), so `core.rollbackTransaction('A')` returns `{ ok: true, transactionId: 'C' }` instead of `{ ok: true, transactionId: 'A' }`. Existing `packages/flow-designer-core/src/core.test.ts:235` only tests a single-level transaction, so the regression went undetected.
- **Required Fix**: Update `packages/flow-designer-core/src/core.ts:608` to return the rolled-back target ID (`result.rolledBackIds[result.rolledBackIds.length - 1]` or return `targetTransactionId` explicitly from `rollbackTransactionState`), and add a nested 2- and 3-level rollback regression test in `packages/flow-designer-core`.

### BLK-4 — `P1-MA2.2-004` (`packages/flux-test-server/src/console-server.ts`): Introduces a new unregistered clone failing `pnpm check:duplicates-baseline` (masked by short-circuiting `pnpm check`)

- **Evidence**:
  - The executor's verification note claimed `pnpm check` exited 1 with a hit list byte-identical to M0 baseline (zero new hits). However, root `package.json` chains `pnpm check` via `&&` and exits immediately at step 4 (`check:oversized-code-files` due to parallel-WIP `scripts/__tests__/flux-cli-perf-harness.test.ts: 788`), skipping ~35 downstream checks.
  - Running downstream checks individually reveals `pnpm check:duplicates-baseline` fails (`578 clones > registered baseline 573`), and `pnpm check:duplicates:detail` identifies a new clone created directly by arm4's copy-pasted 64KB body guard in `packages/flux-test-server/src/console-server.ts`:
    ```
    Clone found (typescript):
     - packages/flux-test-server/src/console-server.ts [290:2 - 309:3] (19 lines, 222 tokens)
       packages/flux-test-server/src/console-server.ts [114:2 - 133:5]
    ```
  - The duplication also pushed `packages/flux-test-server/src/console-server.ts` from 488 lines (`HEAD`) to 515 lines, newly crossing the 500-line warn gate in `check:oversized-code-files`.
- **Required Fix**: Extract a single `readBoundedJsonBody(req, res, maxBytes, onParsed)` helper inside `packages/flux-test-server/src/console-server.ts` shared by `/__flux_test__/api/run` and `/__flux_test__/api/watch` (eliminating the clone and bringing the file back under 500 lines), add a >64KB `413` regression test, and verify downstream `pnpm check:*` gates have zero arm4 hits.

### BLK-5 — `docs/audits/arm4-index.md`: Missing registration of all 7 audit reports and all 32 P2/P3 findings

- **Evidence**:
  - `docs/audits/arm4-index.md` `## 报告登记表` lists only `M0`; none of `MA1.1`, `MA1.2`, `MA1.3`, `MA2.1`, `MA2.2`, `MA3.1`, `MA3.2` are registered.
  - `docs/audits/arm4-index.md` `## Deferred 区（P2/P3）` still reads `- 暂无`, omitting all **32** P2/P3 findings documented across the 7 reports:
    - **MA1.1** (1): `P2-MA1.1-004`
    - **MA1.2** (6): `P2-MA1.2-002`, `P2-MA1.2-003`, `P2-MA1.2-004` (escalated/merged into `P0-MA2.2-001` — must be cross-referenced as merged/superseded rather than omitted), `P3-MA1.2-005`, `P3-MA1.2-006`, `P3-MA1.2-007`
    - **MA2.1** (4): `P2-MA2.1-004`, `P3-MA2.1-005`, `P3-MA2.1-006`, `P3-MA2.1-007`
    - **MA2.2** (2): `P2-MA2.2-005`, `P2-MA2.2-006`
    - **MA3.1** (8): `P2-MA3.1-001`, `P2-MA3.1-002`, `P2-MA3.1-003`, `P3-MA3.1-004`, `P3-MA3.1-005`, `P3-MA3.1-006`, `P3-MA3.1-007`, `P3-MA3.1-008`
    - **MA3.2** (11): `P2-MA3.2-002`..`P2-MA3.2-007`, `P3-MA3.2-008`..`P3-MA3.2-012`
  - Violates roadmap rule #4 (`Finding ID = P<级别>-<工作项>-<序号>，统一落入 docs/audits/arm4-index.md`).
- **Required Fix**: Register all 7 audit reports in `## 报告登记表` and all 32 P2/P3 findings (31 deferred + `P2-MA1.2-004` cross-referenced as merged into `P0-MA2.2-001`) in `docs/audits/arm4-index.md`.

---

## Non-Blocking Minors

1. **`R3` / `P1-MA2.1-003` (`packages/flux-react/src/schema-renderer.tsx:523, 481-487`)**: `envRef.current` in `reportImportFailure` is correctly kept fresh on every render (no stale-env risk), and the prepare effect no longer resets on inline `env={{...}}` identity changes. However, `runtime.prepareSchema` (`packages/flux-runtime/src/runtime-factory.ts:238`) also reads `getEnv().resolveImportUrl` (matching the compile memo deps at `schema-renderer.tsx:144-145`), so `props.env.resolveImportUrl` should be included in the prepare effect deps alongside `props.env.importLoader`. Also fix the 2-space indentation drift on lines 481–487.
2. **`R2` / `P1-MA2.1-002` (`packages/flux-action-core/src/action-dispatcher/action-execution.ts:254`)**: `emitAfterAction` invokes `ctx.onActionError?.(error, actionCtx)` raw inside `catch` instead of using the existing guarded `reportActionError` (`packages/flux-action-core/src/action-dispatcher/action-diagnostics.ts:17-53`) or wrapping `onActionError` with `console.warn` / `ctx.monitor` fallback. If `onActionError` itself throws, it can still escape `emitAfterAction`; if unset, the plugin throw is completely silent.
3. **`P1-MA1.3-004` (`packages/spreadsheet-core/src/core/structure-operations.ts:128, 178`)**: `.filter((merge) => merge.endRow >= merge.startRow)` / `endCol >= startCol` prevents negative spans and over-expansion, but retains degenerate 1×1 merges (`startRow === endRow && startCol === endCol`) instead of dropping them as recommended by MA1.3.
4. **`P1-MA1.3-005` (`packages/nop-debugger/src/capture-uploader.ts:81-94, 153-157`)**: `disposed` prevents retry timers and subsequent queue iterations, but an upload resolving _after_ `dispose()` still invokes `onUploaded`/`uploadedListeners`/`notifyChanged()`, and `enqueue()` after `dispose()` still pushes to `queue` and fires `notifyChanged()`.
5. **Regression Test Coverage Gap**: Across 17 closed P0/P1 findings (2 P0 + 15 P1), only 2 (`P0-MA1.1-001` and `P0-MA2.2-001`) added regression tests. All 15 P1 fixes (including R1–R4) added zero regression tests, contrary to `AGENTS.md` §Bug Fix Test Coverage Rule and the roadmap's "先红后绿" discipline.
6. **Roadmap Bookkeeping & `_tmp/` Cleanup**:
   - `docs/backlog/audit-remediation-r4-roadmap.md` `MR1.0` states "4 剩余 P1 → R1–R4 全部修复；P0×2 与 10 项 P1 已即时通道修复" — the actual total is **15 P1s** (11 immediate + 4 MR), not 14.
   - Roadmap `## 当前基线（M0 实测 2026-12-02）` still says `待 M0 实测回填`.
   - `_tmp/arm4-ma32/` (21 debug files from MA3.2) remains on disk despite MA3.2 report line 307 and `AGENTS.md` §Temporary Debug Artifacts requiring deletion after report finalization.

---

## Evidence Matrix Per Audit Task

### Task 1 — Closed P0/P1 to Diff Mapping (No Drive-By Edits)

All 19 arm4-owned modified files contain strictly scoped edits matching arm4 findings (zero drive-by unrelated edits detected in owned files):

| Finding ID          | Owned File(s)                                                                                                 | Diff Present                                                                                       | Audit Status                                                                              |
| ------------------- | ------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `P0-MA1.1-001`      | `packages/flux-react/src/node-source-prop-controller.ts`, `src/__tests__/node-source-prop-controller.test.ts` | Yes (`currentRunState = undefined` in `dispose()` + StrictMode remount test)                       | **PASS**                                                                                  |
| `P0-MA2.2-001`      | `packages/flux-print-core/src/render-html.ts`, `src/render-html.test.ts`                                      | Yes (`cssSafe` strips `"'<>\``, `page.background`→`safeColor`, `element.fit`→`cssSafe` + XSS test) | **PASS** for `page.background` / `fit`; see `P1-MA2.2-002`                                |
| `P1-MA1.1-002`      | `packages/flux-react/src/node-renderer-effects.ts`                                                            | Yes (cleanup unified through `queueMicrotask(() => resolveUnmount(...))`)                          | **PASS** (no new test)                                                                    |
| `P1-MA1.1-003`      | `packages/flux-react/src/schema-renderer.tsx`                                                                 | Yes (namespace unregister moved into `useDeferredDispose`, raw `useEffect` removed)                | **PASS** (no new test)                                                                    |
| `P1-MA1.2-001`      | `packages/flux-renderers-industrial/src/editor/runtime-mutators.ts`                                           | Yes (`if (undoRedo.isInTransaction) return;` in `undo()` and `redo()`)                             | **PASS** (no new test)                                                                    |
| `P1-MA1.3-001`      | `packages/editor-core/src/editor-core.ts`                                                                     | Yes (`txStart = null;` added in `revert()`)                                                        | **PASS** (no new test)                                                                    |
| `P1-MA1.3-002`      | `packages/flow-designer-core/src/core/transactions.ts`                                                        | Yes (loop `innerStack.length - 1` down to `0`)                                                     | **FAIL (BLK-3)** — `core.ts:608` returns innermost ID                                     |
| `P1-MA1.3-003`      | `packages/spreadsheet-core/src/core/sort-operations.ts`                                                       | Yes (`cell.row < startRow`)                                                                        | **PASS** (no new test)                                                                    |
| `P1-MA1.3-004`      | `packages/spreadsheet-core/src/core/structure-operations.ts`                                                  | Yes (tail clamp `row - 1`/`col - 1` + `end >= start` filter)                                       | **PASS-WITH-MINOR** (Minor-3, no new test)                                                |
| `P1-MA1.3-005`      | `packages/nop-debugger/src/capture-uploader.ts`                                                               | Yes (`disposed` flag + `pump()`/timer guards)                                                      | **PASS-WITH-MINOR** (Minor-4, no new test)                                                |
| `P1-MA2.1-001` (R1) | `packages/flux-core/src/snapshot-index.ts`                                                                    | Yes (`WeakRef<RendererRegistry>` + lazy sweep)                                                     | **FAIL (BLK-2)** — does not fix live-runtime/`createSchemaRenderer` leak; GC-flaky tests  |
| `P1-MA2.1-002` (R2) | `packages/flux-action-core/src/action-dispatcher/action-execution.ts`                                         | Yes (`try/catch` in `emitAfterAction` → `ctx.onActionError`)                                       | **PASS-WITH-MINOR** (Minor-2, no new test)                                                |
| `P1-MA2.1-003` (R3) | `packages/flux-react/src/schema-renderer.tsx`                                                                 | Yes (deps narrowed to `props.env.importLoader`, `envRef.current` in `reportImportFailure`)         | **PASS-WITH-MINOR** (Minor-1, no new test)                                                |
| `P1-MA2.2-002`      | `packages/flux-print-core/src/render-html.ts`                                                                 | Partial (`cssSafe` quotes + `fit`)                                                                 | **FAIL (BLK-1)** — `textAlign`, `fontWeight`, `fontStyle`, `column.align` still unescaped |
| `P1-MA2.2-003`      | `packages/flux-print-renderers/src/print-designer-canvas.tsx`                                                 | Yes (unmount `useEffect` cancels rAF, clears pending move, ends drag)                              | **PASS** (no new test)                                                                    |
| `P1-MA2.2-004`      | `packages/flux-test-server/src/console-server.ts`                                                             | Yes (64KB limit + `413` + `req.destroy()` on `/api/run` and `/api/watch`)                          | **FAIL (BLK-4)** — new clone fails `check:duplicates-baseline`                            |
| `P1-MA3.2-001` (R4) | `apps/playground/src/pages/dashboard-demo.tsx`                                                                | Yes (`data:` → `value:`, verified against `packages/flux-renderers-content/src/json-view.tsx:14`)  | **PASS**                                                                                  |

### Task 2 — 4 Spot-Verifications

1. **`P0-MA2.2-001` (`packages/flux-print-core/src/render-html.ts`)**: `cssSafe` now strips `[;{}\\"'<>`]`(L25) and`page.background`uses`safeColor(..., '#fff') ?? '#fff'`(L139), neutralizing payloads in`fontFamily`, `color`, `backgroundColor`, `borderColor`, `fit`, and `page.background`. **FAILS full-file check (BLK-1)**: `style.textAlign`(L52),`style.fontWeight`(L61),`style.fontStyle`(L62), and`column.align`(L84, L89, L95) remain unescaped string interpolations inside`style="..."`, and numeric fields are not coerced.
2. **`P1-MA1.3-002` (`packages/flow-designer-core/src/core/transactions.ts`)**: Loop bounds (`i = innerStack.length - 1; i >= 0`) are exact and emit `['C', 'B', 'A']` with no missed innermost ID and no duplicate target ID. **FAILS caller check (BLK-3)**: `packages/flow-designer-core/src/core.ts:608` returns `result.rolledBackIds[0]` (now innermost ID instead of target `txn.id`).
3. **`R1` (`packages/flux-core/src/snapshot-index.ts` + `packages/flux-react/src/renderer-binding.ts`)**: `dialog-reopen-compile-once.test.tsx` resolves through `getSnapshotRegistry(snapshotId)` (`reopen delta = 0`), **but** only because `createSchemaRenderer` holds `registry` in a permanent closure and live runtimes hold `registry` strongly — leaving the reported live-runtime / fragment-compile leak unfixed (BLK-2).
4. **`R3` (`packages/flux-react/src/schema-renderer.tsx`)**: `envRef.current = props.env` updates on every render (L251–252) and `runtime.setEnv(props.env)` runs in an earlier effect (L362–373), so `reportImportFailure({ env: envRef.current, ... })` has no stale-env risk. Minor omission: `props.env.resolveImportUrl` is read by `runtime.prepareSchema` (`runtime-factory.ts:238`) but absent from the prepare effect deps (Minor-1).

### Task 3 — Regression & Spot-Run Verification

- **`render-html.ts` `safeColor('#fff')` fallback**: Verified no regression — `undefined`, valid hex/rgb/named colors (`#fff`, `transparent`, `rgb(...)`) preserve prior output; empty/whitespace/stripped-only inputs cleanly fall back to `#fff`.
- **`snapshotRegistrySize()` sweep semantics**: Verified GC-flakiness regression against `snapshot-index.test.ts:30-33` and `schema-renderer-snapshot-release.test.tsx:51-57` (BLK-2).
- **Auditor spot-check test runs (all executed directly)**:
  - `@nop-chaos/flux-core`: 61 files / 863 tests passed (`snapshot-index.test.ts` 5/5)
  - `@nop-chaos/flux-print-core`: 10 files / 89 tests passed (`render-html.test.ts` 12/12)
  - `@nop-chaos/flow-designer-core`: 17 files / 223 tests passed
  - `@nop-chaos/flux-action-core`: 24 files / 250 tests passed
  - `@nop-chaos/flux-react` (4 targeted files incl. `dialog-reopen-compile-once`, `node-source-prop-controller`, `schema-renderer-snapshot-release`, `schema-renderer`): 4 files / 28 tests passed
  - `@nop-chaos/editor-core`: 3 files / 44 tests passed
  - `@nop-chaos/spreadsheet-core`: 21 files / 236 tests passed
  - `@nop-chaos/nop-debugger`: 50 files / 349 tests passed
  - `@nop-chaos/flux-print-renderers`: 8 files / 86 tests passed
  - `@nop-chaos/flux-test-server`: 38 files / 328 tests passed
  - `@nop-chaos/flux-renderers-industrial` (`src/editor/`): 79 files / 845 tests passed
- **Auditor spot-check static gates**:
  - `check:react19`: PASS
  - `check:src-artifacts`: PASS
  - `check:audit-runtime-raw-schema-reads`: PASS
  - `check:console-baseline`: PASS
  - `check:windows-safe-filenames`: PASS
  - `check:docs-garbled`: 0 arm4 hits
  - `check:audit-ui-consistency-gaps`: 2 hits in `packages/flux-test-server/src/reporters/viewer/network-panel.tsx` (pre-existing/non-arm4)
  - `check:oversized-code-files`: 1 ERROR on parallel-WIP `scripts/__tests__/flux-cli-perf-harness.test.ts`; **new WARN** on arm4-owned `packages/flux-test-server/src/console-server.ts` (488 → 515 lines)
  - `check:duplicates-baseline`: **FAIL (BLK-4)** — 578 > 573 with arm4-introduced clone in `packages/flux-test-server/src/console-server.ts` (`[114:2 - 133:5]` vs `[290:2 - 309:3]`)

### Task 4 — Roadmap Phase Status vs Reality

- `M0`, `MA1.1`–`MA3.2`: Marked `done`; all 7 report files exist and severity counts match each report's summary table.
- `MR1.0`: Marked `done`; minor count error in note ("10 项 P1" should be 11 immediate P1s + 4 MR P1s = 15 P1s total).
- `R1`–`R4`: Marked `done`; diffs exist for all four, but `R1`'s `done` claim is invalid per BLK-2.
- `MV`, `MG`: Properly `todo`.

### Task 5 — P2/P3 Promotion / Registration Discipline

- **No silent promotion**: The only finding escalated from P2 to P0 is `P2-MA1.2-004` (`page.background` CSS injection → `P0-MA2.2-001` host-document stored XSS via `export-pdf.ts:17` unsandboxed `innerHTML`), which was explicitly reasoned in `MA2.2`. No other P2/P3 finding was silently promoted or modified in code.
- **Registration failed (BLK-5)**: Zero of the 32 P2/P3 findings (including the merged disposition of `P2-MA1.2-004`) were registered in `docs/audits/arm4-index.md`.

---

## Round-2 Re-Audit (2026-12-03, Independent Fresh Session via arm5 MR0.1)

- **Verdict**: **`fail`** (BLK-2 / BLK-3 / BLK-4 **PASS**; 2 Blocking items remained)
  - **BLK-2 PASS**: `WeakRef` reverted to deterministic strong `Map` + `ownerSnapshotIds` `WeakMap` + `releaseSnapshotsOfOwner` wired `schema-compiler.releaseSnapshots()` → `flux-runtime.dispose()` (`flux-core` 864 / `flux-compiler` 593 / `flux-runtime` 1583 / `flux-react` 647 incl. `dialog-reopen-compile-once` all green).
  - **BLK-3 PASS**: `rolledBackIds` restored to stack order (`innerStack.map((e) => e.id)`), preserving `core.ts:608` target return ID + 3 regression tests (`flow-designer-core` 226 green).
  - **BLK-4 PASS**: `readJsonBody` eliminated the `console-server.ts` duplicate clone (0 clones in `console-server.ts`).
  - **BLK-1 FAIL**: 8 numeric template/style fields in `render-html.ts` (`rotate`, `zIndex`, `fontSize`, `lineHeight`, `opacity`, `borderWidth`, `watermark.opacity`, `watermark.rotate`, plus `paper.width`/`height`) remained uncoerced inside `style="..."`.
  - **BLK-5 FAIL**: `arm4-index.md` Deferred section still listed representative prose bullets rather than all 32 individual Finding IDs, with `P2-MA1.1-004` / `P2-MA2.1-004` misattributed.

---

## Round-3 Final Closure Audit (2026-12-03, Independent Fresh Session via arm5 MR0.1)

- **Verdict**: **`pass-with-minors`** (**0 Blockers**)
  - **BLK-1 PASS**: `cssNumber()` finite-number guard verified across all 12 numeric interpolation sites in `packages/flux-print-core/src/render-html.ts`, all string/color/HTML sinks verified through `cssSafe()`/`safeColor()`/`escapeHtml()`, numeric-breakout regression test added (`flux-print-core` 10 files / 90 tests passed).
  - **BLK-5 PASS**: Programmatically verified all 32 unique P2/P3 Finding IDs (`missing: []`, `extra: []`) individually registered in `docs/audits/arm4-index.md` with accurate source attributions and `P2-MA1.2-004 → P0-MA2.2-001` merge cross-reference; 4/4 spot-checks matched live reports.
  - **Round-2 Minors (a)–(d) PASS**: `action-execution.ts` guarded `emitAfterAction` via `reportActionError` (`flux-action-core` 250 passed); `structure-operations.ts` filters degenerate 1×1 merges (`spreadsheet-core` 236 passed); `capture-uploader.ts` post-dispose guards (`nop-debugger` 350 passed); `console-server.test.ts` >64KB → 413 regression test (`flux-test-server` 329 passed).
  - **Bookkeeping PASS**: `audit-remediation-r4-roadmap.md` and `arm4-index.md` updated cleanly (R1 owner-token reverse index, P1×15 total, M0 baseline populated).
  - **Non-blocking minor observations**: (1) BLK-1 test puts `fontSize`/`lineHeight`/`opacity` on a `rect` rather than a `text` element; (2) `capture-uploader.ts` `onDropped` branch sits before `if (disposed) return;` on final failed attempt; (3) `console-server.test.ts` 413 catch fallback could assert raw HTTP status code via `node:http`.
