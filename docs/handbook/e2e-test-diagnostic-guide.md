# E2E Test Diagnostic Guide (Project-Specific)

> **Read first**: `templates/age-app-template/docs/references/playwright-e2e-guide.md` for the generic Playwright diagnostic methodology, decision tree, layered verification strategy, and anti-patterns.
>
> This document adds nop-chaos-flux-specific patterns on top of the generic guide.

## Project Configuration

- **Playwright config**: `playwright.config.ts` (root)
- **Test directory**: `tests/e2e/`
- **Default port**: worktree-derived — `4175 + parseInt(sha256Hex(worktreeRoot).slice(0, 12), 16) % 200` (main worktree = **4353**; derived by `packages/flux-test-server/src/worktree-port.ts`, consumed by both the flux-test CLI default `--base-url` and the playground vite default port). The old `PLAYWRIGHT_PORT` env var is stale and NOT honored. Override ladder: explicit vite `--port` > `FLUX_DEV_PORT` env > derived default; flux-test CLI `--base-url` wins over its derived default.
- **Anchor rule**: every e2e/probe run must anchor to its own worktree's dev server — a shared canonical server receives HMR from ALL sessions' edits, so probes attached to it observe a moving target and produce false diffs (2026-12-20 lesson: concurrent-session port mixing produced fabricated visual drift). When you did not pass `--port 4175`, use your worktree's derived port.
- **Dev server**: `pnpm --filter @nop-chaos/flux-playground dev --host 127.0.0.1 --port ${port} --strictPort`

## Supported Vs Diagnostic Specs

- The default `tests/e2e/` Playwright run is the supported user-path suite.
- Specs whose main purpose is screenshot capture, DOM/HTML dumping, console dump collection, React fiber inspection, or `window.__NOP_DEBUGGER_API__` probing are diagnostic helpers, not supported proof.
- Until the repo adds a separate diagnostic Playwright project, keep those helpers explicitly isolated with `test.skip(...)` or `test.describe.skip(...)` so they do not mix with the supported gate.
- When converting a diagnostic helper into supported coverage, replace the probe with a user-visible assertion path instead of just unskipping the old test.

## Default Browser-Error Gate (flux-test)

Every flux spec fails at the end if the page recorded any `console.error`, uncaught error, or unhandled rejection while it ran. Recording starts when `ft` is installed (`installFt`), so spec navigation and interactions are covered. This is on by default; `expectNoPageErrors` alone is no longer the only backstop.

Opt out per entry with an exported callback:

```ts
export const ignoreConsoleErrors = (entry: { type: string; message: string }) =>
  entry.message.includes('known third-party noise');
```

Rules:

- Prefer fixing the error over ignoring it.
- Keep an ignore as narrow as possible; never `() => true`.
- `expectNoPageErrors(ft, marker)` remains useful for mid-spec assertions against kernel-tracked errors; the default gate runs at spec end.

### Console tag grammar (2026-12-26, plan code-health-wave-2 / PU-06)

Product-code console tags (`[tag]` prefixes in `console.warn/info/error`) SHOULD use a single first-level package prefix — `[<pkg-name>]` (e.g. `[flux-echarts]`, `[flux-react]`) — with free-form second-level detail after it. Do not use bracket-colon forms (`[x:y]`): they trip the style-system ratchet scanner's arbitrary-utility-token branch (lesson 40, bug CF-2). Existing tags mix four families (package prefix / module name / component name / dotted); they are registered in the console-log baseline and shrink on touch — new code follows the package-prefix form, no one-shot sweep. Hosts filtering logs by prefix can rely on `[<pkg-name>]` for new code.

## Project-Specific Inline Diagnostic Script

```bash
pnpm exec node -e "const { chromium } = require('@playwright/test'); (async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const errors = [];
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  page.on('pageerror', err => errors.push(err.message));
  await page.goto('http://127.0.0.1:4175/#/<PATH>', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForTimeout(2000);
  const text = await page.textContent('body');
  const debuggerState = await page.evaluate(() => window.__NOP_DEBUGGER_API__?.getState?.() ?? null);
  console.log(JSON.stringify({ errors, text: text?.substring(0, 500), debuggerState }, null, 2));
  await browser.close();
})();"
```

> Note: `4175` in the snippet above is the explicitly-started canonical server, not the per-worktree default — use your worktree's derived port when you did not pass `--port 4175`.

The `__NOP_DEBUGGER_API__` is the nop-chaos-flux runtime debugger. It exposes:

- `getState()` — full runtime state including nodes, scope data, errors
- `getNodes()` — rendered node tree
- `getRecentEvents(N)` — last N runtime events
- `getFailures()` — accumulated failure records

## Project-Specific Failure Patterns

### Tailwind v4 Class Not Generated

**Signature**: `toBeVisible` fails, element exists in DOM, `getComputedStyle` shows no styles.

**Cause**: Tailwind v4 in a pnpm monorepo doesn't scan all packages by default.

**Fix**: Check `apps/playground/src/styles.css` — the `@source` directive must cover the changed package.

**Reference**: `docs/bugs/14-tailwind-v4-monorepo-content-scan-canvas-invisible-fix.md`

### Schema Compilation / Registration Error

**Signature**: Node shows `<!-- unregistered: xxx -->` in HTML, or "Loading..." state that never resolves. No console error.

**Fix**: Check `packages/flux-renderers-*/src/*-renderer-definitions.ts` for missing renderer registration.

### Dynamic Renderer / LoadAction Timeout

**Signature**: `loadAction-loaded schema renders the returned fragment` times out at 45s. The renderer stays in "Loading..." state.

**Root cause pattern**: The `loadAction` returns a schema fragment, but the schema-compiler's compilation key changes on re-render, causing a mismatch between the expected and actual compiled schema.

**Diagnostic**: Check `page.evaluate(() => window.__NOP_DEBUGGER_API__?.getNodes?.())` — if nodes show `text: "Loading..."` with no failures, the loadAction is not resolving. If events show loadAction completed but nodes still loading, it's a schema compilation key mismatch.

### Async Data Race in Table / CRUD Renderers

**Signature**: Table-based tests (`performance-table`, `crud-*`) timeout. First run fails, retry passes.

**Fix**: Replace `page.waitForTimeout(N)` with `page.waitForResponse(url => url.includes('api/'))` or `await expect(locator).toBeVisible({ timeout: 10000 })`.

## Most Failure-Prone Tests

Based on analysis of 997 test runs across 118 sessions:

| Test File                                                                                                                                 | Runs | Fail Rate | Typical Issue                               |
| ----------------------------------------------------------------------------------------------------------------------------------------- | ---- | --------- | ------------------------------------------- |
| `tailwind-css-scan.spec.ts`                                                                                                               | 24   | 91.7%     | CSS not generated; `@source` directive      |
| `playground-entry-pages.spec.ts`                                                                                                          | 25   | 84.0%     | Page routing; dev server not ready          |
| `performance-table-deep-state.spec.ts`                                                                                                    | 13   | 76.9%     | Async data race; pagination state           |
| `debugger.spec.ts`                                                                                                                        | 79   | 69.6%     | Debugger API timing; automation explanation |
| `action-logic.spec.ts`                                                                                                                    | 53   | 62.3%     | Dynamic renderer; reaction timing           |
| `layout-content.spec.ts`                                                                                                                  | 53   | 60.4%     | Fragment/tabs/recurse rendering race        |
| `performance-table.spec.ts`（**勘误注记 2026-11-20**：旧 spec 已随 E3 Wave 7 删除，后继 `tests/e2e/flux/performance-table.flux-spec.ts`） | 62   | 59.7%     | Scenario mode switching; timeout            |

## Visual Assertion Helpers (visual-quality V0)

Programmatic visual assertion toolchain (plan 470, visual-quality roadmap V0). Pass/fail criteria must stay programmatic; screenshots are diagnostic-only artifacts (AGENTS.md 2026-08-28 snapshot policy).

| Helper                                                                                                                        | File                                                                                                                                                                               | Use for                                                                                                                                                                                                   |
| ----------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `getComputedStyleValue` / `expectComputedStyle` / `expectComputedStyleNot` / `expectCssVarResolves` / `captureVisualEvidence` | 原 helpers/visual-assert.ts（**已随 E4 删除，2026-11-26**；flux 侧语义承接 = spec 内联 computed-style 探针 + `ft.screenshot` hash 断言，见 scheduling-visual-tokens 等 flux spec） | Computed-style assertions (L3): token resolution (`--background` etc.), literal-color bans for dark adaptation, diagnostic screenshots to `tests/e2e/artifacts/`                                          |
| `probeCanvasPixels` / `expectCanvasPainted`                                                                                   | 原 helpers/canvas-pixel-probe.ts（**已随 E3 Wave 11 删除**，flux 侧探针内联于 tests/e2e/flux/three-canvas-perf.flux-spec.ts）                                                      | Canvas paint proof (L4): 2d getImageData + webgl readPixels block sampling. WebGL canvases with `preserveDrawingBuffer: false` (three.js default) must be probed in the same task that triggers the frame |
| `assertCanvasRendered`（scada 分层门 TE-3 前例：DOM + frame count + pixel probe）                                             | 原 helpers/canvas-pixel-probe.ts（**已随 E3 Wave 11 删除**，flux 侧探针内联于 tests/e2e/flux/three-canvas-perf.flux-spec.ts）                                                      | 原.scada-canvas-assert.ts 已随 E3 Wave 10 删除（其唯一消费者 scada-perf Playwright spec 迁移后 flux 侧改用 canvas-pixel-probe.ts 通用探针，分层门逻辑内联于 tests/e2e/flux/scada-perf.flux-spec.ts）      |

- Smoke proof / usage examples: `tests/e2e/flux/visual-assert-helpers.flux-spec.ts`.
- R2-5 additions (plan 501): `sampleLocatorContrast` / `expectLocatorContrast` / `decodePng` + `wcagRatio`（原 helpers/visual-contrast.ts — PNG pixel-sampling contrast；**已随 E3 Wave 11 删除**：唯一消费者 visual-helpers-smoke Playwright spec 迁移后，flux 侧以解析 computed 色的 WCAG 比值通道同语义覆盖，逻辑内联于 `tests/e2e/flux/visual-helpers-smoke.flux-spec.ts`——oklab()/gradient 背景的像素级证明通道归 Wave 12+ shotAssert 能力）, `setTheme` / `expectTheme` (原 helpers/visual-theme.ts（**已随 E3 Wave 11 删除**，flux 侧内联） — explicit `data-mode` switch, never emulateMedia), `assertFormActionsAlignment` / `assertDialogFooterAlignment` / `collectAlignmentSnapshot` (原 helpers/form-actions-alignment.ts + overlay-actions-alignment.ts（**已随 E3 Wave 11 删除**，收集/契约求值内联于 tests/e2e/flux/visual-helpers-smoke.flux-spec.ts） — plan 499 alignment contract, selector-parameterized incl. open overlays). Smoke: `tests/e2e/flux/visual-helpers-smoke.flux-spec.ts`; unit tests: `tests/e2e/*.test.ts` (collected by the Playwright runner).
- Domain-by-domain visual assertion gap inventory: `docs/analysis/visual-quality/V0-visual-regression-infra.md` §2.
- Screenshot baselines are never committed: `tests/e2e/__snapshots__/` and `tests/e2e/artifacts/` are gitignored; ad-hoc manual baselines go under `_tmp/baselines/`. Sole exception: `tests/e2e/__snapshots__/visual/` (see next section).

## Visual Snapshot Compare (`--visual`, 2026-12-16 plan)

Opt-in pixel-level snapshot assertions that DO participate in pass/fail — closes the gap where a low-level style/token change silently shifts many widgets while all programmatic assertions stay green. Baselines live in `tests/e2e/__snapshots__/visual/<specBase>/<tag>.png` and are committed to git (the sole gitignore exception; see AGENTS.md "Generated Visual Regression Artifacts").

### Three-state CLI switch

Runner entry: build the runner when its dist is out of date (`pnpm --filter @nop-chaos/flux-test-server build`), then run the built CLI from the repo root. The `pnpm --filter @nop-chaos/flux-test-server exec flux-test ...` form does not resolve a bin in this worktree; use the root-level invocation below. Long suites (for example the 33-route `style-system-baseline`, 32–41 s) need `--timeout 180000` because the runner default is 30 s.

```bash
# record baselines (explicit; writes <baseline-dir>/<spec>/<tag>.png)
node packages/flux-test-server/dist/cli.js run --spec tests/e2e/flux/<spec>.flux-spec.ts --timeout 180000 --visual write

# compare against baselines (part of pass/fail)
node packages/flux-test-server/dist/cli.js run --spec tests/e2e/flux/<spec>.flux-spec.ts --timeout 180000 --visual compare

# default / explicit off: zero capture IO, spec behavior identical
node packages/flux-test-server/dist/cli.js run --spec tests/e2e/flux/<spec>.flux-spec.ts --timeout 180000
```

- `--visual none|write|compare` (default `none`); env equivalents `FTS_VISUAL`, `FTS_VISUAL_THRESHOLD`, `FTS_VISUAL_BASELINE_DIR` follow the same flag→runner→page chain as `FTS_EXPORT_SCREENSHOTS` (flag wins over env).
- `--visual-threshold <number>` (default `0.1`): per-pixel YIQ delta threshold forwarded to `yiqPixelDiffWithSize` (nop-debugger visual-diff engine). Larger = more tolerant of sub-perceptual pixel noise.
- `--visual-baseline-dir <path>` (default `tests/e2e/__snapshots__/visual`).
- Captures are REAL compositor pixels (CDP `Page.captureScreenshot`, format png) taken runner-side — not the kernel `ft.screenshot` foreign-object rasterization, which does not resolve document stylesheets and cannot detect class/token-driven style changes.

### Spec-side assertion API

```ts
await ft.expectVisualSnapshot('case01-grid'); // whole initial screen
await ft.expectVisualSnapshot('record-modal'); // overlay family
await ft.expectVisualSnapshot('grid', {
  threshold: 0.2, // per-pixel YIQ threshold override
  maxDiffRatio: 0.001, // accept up to 0.1% differing pixels (default 0)
  ignoreRegions: [{ x: 0, y: 0, width: 200, height: 40 }], // image-coordinate ignore rects
  fullPage: true, // captureBeyondViewport
});
```

- `mode=none`: no-op — returns a skipped AssertCheck, zero capture IO.
- `mode=write`: runner captures and writes the baseline file.
- `mode=compare`: runner decodes baseline+current to RGBA in-page and diffs with `yiqPixelDiffWithSize`; exceeding `maxDiffRatio` fails the spec through the normal failure path and records an `expectVisualSnapshot` AssertCheck. Missing baseline = explicit failure pointing at `--visual write` (never auto-writes).
- On mismatch the runner writes `<spec>.visual-<tag>.actual.png` / `.diff.png` (red mask overlay) into the artifact dir — failure-boundary artifacts, never commit them.

### When to record/update baselines

- Record after landing a rendering change on purpose, and commit the new PNGs with that change.
- Compare against a historical version: `git checkout <version>` → `--visual write` → back to your branch → `--visual compare`. A baseline is a snapshot of one source version.
- Update the baseline whenever a diff is an intentional change; do not "fix" a red compare by loosening thresholds unless you can name the flake source.

### Jitter control

Visual compare is deterministic only if the two runs render identically:

- Freeze time-dependent UI: `ft.clock.setFixedTime(...)` before the snapshot; mock dates, avoid live clocks/carets (blur inputs first).
- Disable/await animations: snapshot after `ft.waitFor({ type: 'stability' })` + a settle sleep; avoid hover-revealed rows unless the hover state itself is the baseline subject (do the identical interaction in every run).
- Fix the viewport (`ft.setViewportSize`) before navigation — size mismatch between write and compare is an explicit failure.
- Prefer network-mock data over live fetches so image/content timing cannot shift pixels; for genuinely nondeterministic regions use `ignoreRegions` rects (cid→rect auto-aggregation is a deferred enhancement, see the plan's Deferred But Adjudicated).

### Style-system baseline suite (M1-WI1)

- **Suite / coverage**: `tests/e2e/flux/style-system-baseline.flux-spec.ts` records 33 route tags across lab controls (`ui-button`, `ui-input-text`, `ui-select`, `ui-checkbox`, `ui-tabs`, `ui-badge`, `content-card`, `data-table`, `form-default`, `ai-bubble`, `form-advanced-array-editor`, `form-advanced-tag-list`, `scheduling-kanban`, `scheduling-calendar`), complex pages (`complex-standard-crud`, `mobile-pda`), domain renderers / designers (`scheduling-gantt`, `dashboard-demo`, `map-demo`, `graph-demo`, `pivot-table-demo`, `scada-demo`, `designer-flow`, `designer-page`, `designer-report`, `spreadsheet`, `word-editor`) and replica pages (`replica-notion`, `replica-sundial`, `replica-linear`, `replica-antdpro`, `replica-cal`, `replica-deepseek`). Baselines live in `tests/e2e/__snapshots__/visual/style-system-baseline/` (33 PNG, 1440×900, classic/light). Full inventory, per-family coverage matrix and manifest: [wi1-style-surface-matrix.md](../audits/style-system-refactor/wi1-style-surface-matrix.md).
- **Fixed clock**: after the opening `ft.goto('/#/')` and before the route loop, one `ft.clock.setFixedTime(Date.parse('2026-06-30T00:00:00Z'))` freezes `new Date()/Date.now()` driven content (gantt, lab calendar, scada). It is the only `ft.clock` call and is re-registered as `realInput` 688→689 in `scripts/baselines/e2e-dom-assertion-baseline.json` with the 2026-12-17 note; do not add per-route probe calls.
- **Commands** (repo root, always `--timeout 180000`):

```bash
# write (explicit baseline record)
node packages/flux-test-server/dist/cli.js run --spec tests/e2e/flux/style-system-baseline.flux-spec.ts --timeout 180000 --visual write

# compare (run twice; both must be exit 0)
node packages/flux-test-server/dist/cli.js run --spec tests/e2e/flux/style-system-baseline.flux-spec.ts --timeout 180000 --visual compare

# default (zero capture IO)
node packages/flux-test-server/dist/cli.js run --spec tests/e2e/flux/style-system-baseline.flux-spec.ts --timeout 180000
```

- **Meaning of two consecutive compares**: the recorded PNGs must be deterministic for the fixed viewport + clock. Two consecutive `--visual compare` runs on the same baselines exit 0 is the WI1 acceptance evidence; one pass is not enough. A first `--visual write` on a cold page can catch a transient frame (hover/fade transition): if compare then shows only a tiny transition-frame delta, re-record and verify two clean compares; never raise `maxDiffRatio` (0.0001) or `--visual-threshold` to hide it.
- **Failure / refresh flow**: a compare mismatch records `.actual.png` / `.diff.png` under `_tmp/flux-runs/<runId>/` and fails the spec; missing baselines fail with a pointer to `--visual write` and are never auto-written. Before touching a baseline, classify the diff: equivalent (noise/antialias) → no change; approved improvement → record the approval source + evidence in the matrix/manifest, then `--visual write`; regression → fix code. A stale refresh needs a written reason (the 3 airtable baselines refreshed 2026-12-17 classify `case05-record-modal` as 已批准提升: sticky form-actions H5-01, `6d3241c2b`).
- **vs diagnostic `ft.screenshot`**: this gate uses real Chrome compositor pixels (CDP `Page.captureScreenshot`) and participates in pass/fail; `ft.screenshot` is the fire-and-forget diagnostic channel for human review and is never pass/fail proof.
- **Artifact boundary**: `tests/e2e/__snapshots__/visual/**` is the sole committed PNG exception. Failure captures in `tests/e2e/artifacts/`, run artifacts under `_tmp/flux-runs/` and `_tmp/` baseline copies must not be committed.

### WI16 acceptance flow (full-project visual acceptance)

M1-WI16 reruns the mechanically closed matrix A∪B∪C∪D∪E (63 of the 258 `tests/e2e/flux/*.flux-spec.ts`; complement 195) on a clean sibling worktree plus a fresh dev server, and lands the evidence in `docs/audits/style-system-refactor/wi16-visual-acceptance.md`. Reuse this flow for any later full-project acceptance:

1. **Clean base worktree** (never inside the main checkout): `git worktree add --detach ../wi16-base-wt HEAD`, then `pnpm install --offline --frozen-lockfile`; record the HEAD sha and the install log.
2. **Build**: `pnpm build` in that worktree (the three filtered builds only work once dependency `dist` types exist); record the runner dist identity as source sha + `dist/cli.js` sha256 (and a sorted-file manifest hash for the whole `dist/`).
3. **Fresh server**: start the playground dev server on a free port with `--strictPort`; prove freshness with the port being free beforehand, the Vite ready line, HTTP 200, and a HEAD-only content marker (WI16 used the absence of the WI15-removed `.dark .json-viewer` rules in the served `styles.css`).
4. **Matrix**: compute the sets by command (`ls tests/e2e/flux/*.flux-spec.ts` plus the word-boundary regexes in the WI16 plan), then run each spec separately: `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/<spec>.flux-spec.ts --timeout 180000`, adding `--visual compare` only for specs that call `expectVisualSnapshot` (classify by the spec's own behavior, never by its Tier label).
5. **Record per spec**: spec, `<runId>/<spec>`, exact command, exit, passed/failed, failure signature; pixel specs also record every tag's `diffRatio` from the `expectVisualSnapshot` assertions in `results.json`.
6. **Classify**: 无变化 / 已批准提升 / 回退修复. Every red goes into the register (既有红（在册） / 并发外因) with HEAD control evidence (a second run with the same signature), owner and successor; a red is never counted as 无变化.
7. **Rebaseline only** when every governance condition holds (root cause resolved and not a regression, explicit AA criteria for AA-equivalent diffs, named-spec `--visual write` only, sha256 + `git status` verification with revert of unapproved tags, two consecutive compares, per-tag approver/date/source). The default expectation is zero.
8. **Cleanup**: stop the server and `git worktree remove --force ../wi16-base-wt`.

### Final guardrail state and visual baseline process (M1-WI17)

M1-WI17 settles the style guardrails, so this procedure is now the steady state, not a migration phase:

- **Ratchet is permanent**: `check:style-system-ratchet` stays in `pnpm check`; metrics may not grow above `1562/23/34/1862/2565/0/0`. The residual is registered per file in `scripts/baselines/style-system-residual-baseline.json` and reconciled against the live `byFile` by `scripts/__tests__/check-style-system-ratchet.test.ts`. App page/host skin is an approved permanent waiver; package/viewer/print exceptions keep named successors.
- **Compare procedure is final**: for acceptance evidence run the bound pixel specs (`style-system-baseline`, `airtable-replica-visual`) against a fresh `--base-url` with `--timeout 180000 --visual compare` **twice consecutively**; both runs must exit 0 and both runIds/base-url are recorded. One pass is not evidence.
- **Thresholds never move to hide a diff**: `maxDiffRatio` (0.0001) and `--visual-threshold` stay as recorded; a diff is classified as equivalent / approved improvement / regression before any baseline write.
- **Baseline writes stay governed**: `--visual write` only after the governance conditions in step 7, with the approval source and sha256 evidence recorded; the default expectation is zero rebaselines. Settlement record: `docs/audits/style-system-refactor/wi17-residual-baseline.md`.

## Kernel Deterministic Test Mode (`kernelTestPolicy`, 2026-12-20 plan)

Plan: `docs/plans/e2e-test-isolation/kernel-deterministic-test-mode-plan.md`. An opt-in in-page kernel test mode with two independent policy axes (defaults `auto`/`native` = exact current behavior; a mode-off run installs nothing):

1. `animationPolicy: 'finish-immediately'` — scoped zero-duration CSS under `html[data-flux-test-anim='finish']` + a MutationObserver scrubber that calls `getAnimations({subtree:true}).forEach(a => a.finish())` on mounted subtrees and `data-closed` flips. Dialog/drawer/sheet enter/exit animations settle immediately and base-ui overlays actually unmount (structural fix for the frozen-timeline displacement/zombie-mask failure family).
2. `timerPolicy: 'guarded'` — `setTimeout/setInterval` wrapped through the `Page.addScriptToEvaluateOnNewDocument` channel (before page timer captures). Records-only plus batched execution: every callback runs exactly once in original schedule order; fires delayed ≥1s past schedule are coalesced into one back-to-back batch with a shared timestamp and a `{callbacks, scheduledAt, firedAt, driftMs}` `timer-burst` trace entry. NO virtual clock — timers are never manually advanced.

**How to enable** (spec export wins per axis over the launcher global):

- Launcher global / whole run: env `FLUX_TEST_KERNEL_POLICY='{"animationPolicy":"finish-immediately","timerPolicy":"guarded"}'` (or `RunnerOptions.kernelTestPolicy`) — the runner injects the mode through the init-script channel + immediate evaluate before the driver installs.
- Per spec: `export const kernelTestPolicy = { animationPolicy: 'finish-immediately', timerPolicy: 'guarded' };` in the spec file (ignoreConsoleErrors precedent; applied at spec start).

**What `ft.testMode` exposes**: `policy` (resolved active policy), `surfaceTrace()` (ordered `__FLUX_SURFACE_TRACE__` timeline), `timerTrace()` (`__FLUX_TIMER_TRACE__` ring), `animationScrubs()` (finished-animation count).

**Reading the traces** (armed whenever the mode is on; runtime + dialog-host + DOM observer share one seq counter):

- `window.__FLUX_SURFACE_TRACE__`: `{seq, kind: 'open'|'close'|'closeTop'|'overlay-unmount'|'overlay-removed', surfaceId?, surfaceKind?, surfaceSlot?, surfaceTestid?, t}` — runtime open/close/closeTop, the stack-entry disappearance (overlay-unmount), and the actual DOM node removal (overlay-removed) on one monotonic timeline. This is the instrument for "surface vanished in a millisecond window" diagnoses (ai-ticket case 8 family).
- `window.__FLUX_TIMER_TRACE__`: `timer-fire` / `timer-late` / `timer-burst` entries with scheduledAt/firedAt/driftMs — proof of compositor throttling bursts vs a genuine batched close.

Mode-off regression safety: the flux-runtime trace hook is a single guarded branch (`__FLUX_SURFACE_TRACE_HOOK__`), and the runner skips all injection when the resolved policy is the default.

## Flake Attribution And Closure Protocol

Registry: `docs/testing/e2e-flake-ledger.md` (plan 775). Gate: `check:e2e-flake-ledger` in `pnpm check` — every `@watch-only` test must be registered; every `CLOSED-fixed` entry must still name an existing test.

1. **Record** a new flake as `OPEN` with its first-failure signature (from the full-run JSON `results[0]`, so no re-run is needed) and the QA.7 family tag if one applies.
2. **Attribute** with a single-worker repeat run: `npx playwright test <spec> --repeat-each=5 --workers=1 --retries=0`.
   - any non-deterministic failure → `ATTRIBUTED(timing-defect)` (record the ratio);
   - all green on a warm web server → `ATTRIBUTED(not-reproduced(warm-run))` — this neither refutes a cold-start family nor proves contention;
   - `contention` needs three pieces of evidence (red in the parallel full run, green in single-spec isolation, green across repeats);
   - `cold-start` is positive only via a fresh-server probe (restart the web server, run the first-entry smoke once).
     The family tag is secondary history and is never overwritten by one matrix.
3. **Close** through exactly one exit: `fixed`, `sanctioned-skip` (also register in the skip list of `docs/testing/e2e-baseline-ledger.md`), `watch-only` (title tag; `E2E_EXCLUDE_WATCH_ONLY=1` is the clean-run switch), or `retry-absorbed` (`retries: 1` absorbs it; re-observe whenever the retry budget or the web-server bootstrap changes).
4. Entry anchors are content-anchored (`spec path > leaf test title`); line numbers only as "（历史观测 :N）". Parametrized titles are registered in their literal expanded form. Rows without an anchor are history-only (the gate lists them but cannot check them); a `CLOSED-fixed` row must carry an anchor or the gate fails. Every attribution ratio must point at a logged run under `_tmp/` — an unlogged observation is not evidence.

## Project-Specific Verification Levels

In addition to the generic layered strategy:

| Change scope                                                      | What to run                                          |
| ----------------------------------------------------------------- | ---------------------------------------------------- |
| Single renderer widget                                            | The one `.spec.ts` for that renderer                 |
| Shared infrastructure (`flux-react`, `flux-runtime`, `flux-core`) | All `component-lab/*.spec.ts`                        |
| CSS / Tailwind / styling                                          | `tailwind-css-scan.spec.ts` + relevant renderer spec |
| Renderer registration or schema compilation                       | `action-logic.spec.ts` + `layout-content.spec.ts`    |
| Before commit / PR                                                | Full `pnpm test:e2e`                                 |
