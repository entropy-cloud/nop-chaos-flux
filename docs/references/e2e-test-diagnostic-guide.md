# E2E Test Diagnostic Guide (Project-Specific)

> **Read first**: `templates/age-app-template/docs/references/playwright-e2e-guide.md` for the generic Playwright diagnostic methodology, decision tree, layered verification strategy, and anti-patterns.
>
> This document adds nop-chaos-flux-specific patterns on top of the generic guide.

## Project Configuration

- **Playwright config**: `playwright.config.ts` (root)
- **Test directory**: `tests/e2e/`
- **Default port**: 4175 (via `PLAYWRIGHT_PORT` env var)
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

```bash
# record baselines (explicit; writes <baseline-dir>/<spec>/<tag>.png)
pnpm --filter @nop-chaos/flux-test-server exec flux-test run --spec tests/e2e/flux/<spec>.flux-spec.ts --visual write

# compare against baselines (part of pass/fail)
pnpm --filter @nop-chaos/flux-test-server exec flux-test run --spec ... --visual compare

# default / explicit off: zero capture IO, spec behavior identical
flux-test run --spec ...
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
