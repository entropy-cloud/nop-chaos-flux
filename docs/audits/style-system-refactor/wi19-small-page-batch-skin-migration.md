# M2-WI19 Small-Page Batch Skin Migration — Audit Snapshot

> Mission `style-system-refactor`, work item M2-WI19. Executor session `wi19-executor` (2026-12-20).
> Plan: `docs/plans/style-system-refactor/m2-wi19-small-page-batch-skin-migration-plan.md`. Method precedent: WI18 (`docs/audits/style-system-refactor/wi18-nonpage-residual-clearance.md`).

## 1. Result

- Five waiver files migrated into single `@layer skin` blocks (`M2-WI19` header comment each; selectors/values/order otherwise preserved): `stripe-replica.css`, `bisheng-replica.css`, `cal-replica.css`, `antdpro-replica.css`, `apps/playground/src/styles.css`.
- The 7 zero-subject shell vocabulary rules (`.field-source`, `.field-group`, `.inspector-field`, `.inspector-field label`, `.inspector-field input`, `.inspector-field input:focus`, `.inspector-empty`) **deleted** (plan Phase 3 default path): full-repo grep (ts/tsx/json/schema + e2e specs) found zero live class consumers — only `data-*` attributes, testids, module names and registry bookkeeping. `replica-remaining-contract-registry.ts` `ZERO_SUBJECT_KEPT_SHELL_RULES` emptied (may only shrink), entries moved to `REMOVED_SHELL_RULES`.
- Residual ledger `scripts/baselines/style-system-residual-baseline.json`: **21 → 20 rows** (12 `page-skin-approved-waiver` + 8 `normative-approved`). The `styles.css` row removed (0 unlayered rules); stripe/bisheng/cal/antdpro rows reduced to their kept competition-rule counts (1/5/2/1). Reconciliation test literals updated (`toHaveLength(20)`, `files: 20`); `pnpm test:scripts` 378 passed.
- WI2 ratchet tightened once (`--update-baselines --note`): **`1456/19/34/1862/2565/0/0` → `1186/18/34/1862/2561/0/0`** (unlayeredCssRules −270, unlayeredCssFiles −1, importantDeclarations 34 unchanged, arbitraryUtilityTokens 1862 unchanged, literalColorTokens 2565 → 2561 (−4, literal colors inside the 7 deleted shell rules), duplicates 0/0). Live `node scripts/check-style-system-ratchet.mjs` exit 0, exact equality.
- Per-file live unlayered counts after migration: stripe 78→1, bisheng 61→5, cal 59→2, antdpro 50→1, styles.css 31→0.

## 2. Utilities/vendor-competition adjudications (plan disposal 2)

The plan's Phase 1 disposal order was applied per page: specificity/scope compensation is **not expressible** from `@layer skin` (layer order skin < utilities; unlayered vendor CSS beats every layer), and `!important` is contract-forbidden in skin — so each competition rule keeps its historical unlayered position and is registered in the ledger row + file comment:

| File                | Kept rule                                                                            | Competitor (winner when layered)                                                                                                           | Evidence                                              |
| ------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------- |
| stripe-replica.css  | `.st-table thead th`                                                                 | table renderer's own `.text-foreground` utility (header color #425466 → #0a2540)                                                           | before2/after5 probe: color+outline flip              |
| bisheng-replica.css | `.bs-root [data-slot='designer-palette-group-header']`                               | renderer caption utilities `text-xs tracking-[0.18em] uppercase`                                                                           | after2 diff (font-size/letter-spacing/text-transform) |
| bisheng-replica.css | `.bs-root [data-slot='designer-palette-item']`                                       | `.border` `.border-border` `.rounded-xl` `.p-2` `.shadow-[...]` `.last:mb-0` renderer utilities (border/padding/radius/shadow/margin flip) | after3 diff + competition.mjs rule walk               |
| bisheng-replica.css | `.bs-root [data-slot='designer-palette-item'] button`                                | `.text-muted-foreground` utility (color --bs-ink → #4a5568)                                                                                | after3 diff + competition.mjs                         |
| bisheng-replica.css | `.bs-root .fd-panel-card`                                                            | `.border` `.border-border` `.p-2.5` utilities (card regains border+padding)                                                                | after3 diff + competition.mjs                         |
| bisheng-replica.css | `.bs-designer .react-flow__controls`                                                 | unlayered xyflow vendor stylesheet (WI18 branch-(b) mechanism)                                                                             | after4 diff (box-shadow flips to xyflow default)      |
| cal-replica.css     | `.cal-root [data-slot='calendar-grid-cell']` (44px density)                          | calendar cell's own `h-16` utility (44→64px)                                                                                               | after6 diff                                           |
| cal-replica.css     | `.cal-root [data-slot='calendar-grid-weekdays'] [role='columnheader']` (2px padding) | cell's own `py-1` utility (2→4px, cascading grid heights)                                                                                  | after7 diff                                           |
| antdpro-replica.css | `.adp-root .nop-table tbody tr, td` transition-property narrowing                    | row's own `transition-colors` utility (reopens arm7 P1-MA3.2b-001 stale-theme ghost)                                                       | after6 diff                                           |

After moving these rules out of the layer blocks, every page probe reached **0 diffs**. Non-value "competition" hits where the utility winner computes the identical value (e.g. `items-center`, `flex-col`, `min-h-0`) were not adjudicated — the layered rules stay layered.

## 3. Computed probes (real Chrome; screenshots never pass/fail evidence)

Driver: `_tmp/wi19/wi19-probe.mjs` (flux-test-server `launchBrowser` CDP headless Chrome against a fresh playground dev server `http://127.0.0.1:4397`; diff `_tmp/wi19/wi19-diff.mjs`; rule-level competition walk `_tmp/wi19/competition.mjs`; all deleted before closure). Sampling: class-signature+occurrence keyed elements under the page root; ~55 computed properties per element plus custom-property samples on `html`/`.nop-theme-root`; before world = pre-migration working tree (re-verified after a stale-CSS race invalidated the first `before` run; the definitive baseline is `before2`).

- runId `wi19-before2-2026-12-19T18-33-…` / after runs `after5` (stripe+bisheng final), `after8` (cal+antdpro final), `after9` (shell final); sourceHash before `5de7f8c46dcbcc4d` (pre-migration) vs after-hash recorded in each JSON.
- stripe light: 712 elements × 37,688 property samples — **0 diffs**.
- bisheng light: 346 elements × 18,359 samples — **0 diffs** (no ungated `prefers-color-scheme` block exists in bisheng; the deepseek one is out of scope).
- cal light + dark (`html[data-mode='dark']`): 210 elements × 11,157 samples each — **0 diffs** both.
- antdpro light + dark: 431 elements × 22,853 samples each — **0 diffs** both.
- shell classic/glass × light/dark quadrants: 533 elements × 28,277 samples each — **0 diffs** all four (`.nop-theme-root` token block layering is cascade-neutral; `color-scheme`/`background`/`color` shell properties unchanged).
- shell overlay competition: `[data-slot='dialog-overlay']` / `[data-slot='drawer-overlay']` sampled plain and with a synthetic utility class (`bg-transparent` / `bg-black/100`). Plain: **0 diffs** (skin still beats the components-layer default). Utility: documented flip `rgba(0,0,0,0.7)` → transparent — the sanctioned WI3 semantics (utilities outrank skin); grep found **zero live consumers** applying utility classes to overlays, so no real surface flips. `--dialog-overlay-bg` consumer retained (WI17 adjudication).

## 4. Visual compare (diagnostic supplement, real Chrome)

- `landing-bisheng-replica` exit 0 (run `2026-12-20T03:07`, base-url `http://127.0.0.1:4397`).
- `cal-replica-visual` exit 0, `antdpro-replica-visual` exit 0 — both `--visual compare`, zero tag changes, no re-baseline.
- `style-system-baseline` (all 33 route tags) exit 0 `--visual compare` — zero tag changes, no re-baseline (shell quadrant coverage).
- `stripe-replica-visual` / `stripe-replica-interactions`: **pre-existing red registered 2026-12-19** (`docs/logs/2026/12-19.md`: 16-spec red list, `stripe-replica-visual` + `stripe-replica-interactions` named, same signature reproduced twice). Reproduced identically at HEAD CSS on two dev servers (`4397`, canonical `4175`): failure = `[flux] schema error unvalidated-component-target … component:refresh` (visual spec gate) and `aria-sort` retry timeout (interactions spec). Not caused by and not fixable within WI19 scope (schema/compiler strictness — Non-Goals forbid schema/e2e changes); the WI19 CSS state changes neither failure signature nor any assertion up to the failure point.

## 5. Deviations from the plan text (evidence-backed)

1. **Ledger rows 21 → 20, not 16**: the plan expected all five files fully layered ("台账删除上述 5 行"). Live probing found 9 rules across stripe/bisheng/cal/antdpro whose layered copy provably flips the pre-migration winner (§2); plan disposal (2) explicitly sanctions rule-level adjudication ("该规则转回竞争点专项裁决"), and the residual reconciliation test requires a row for any file with live unlayered rules. The 4 replica rows therefore shrink instead of disappearing; live-measured values govern (Phase 4 expectation note). Files 19 → 18 (not 14); unlayeredCssRules 1456 → 1186 (not 1177).
2. **Stripe/bisheng interaction specs not green**: registered pre-existing red (2026-12-19, §4); identical signature before/after; recorded instead of "kept green" because green is not achievable in-scope.
3. **literalColorTokens −4**: the 7 deleted shell rules carried 4 literal color tokens; plan expected literal colors unchanged (WI24/WI25 non-goal) — the decrease is a side effect of the sanctioned deletion, folded into the single ratchet tightening.

## 6. Verification

- `node tools/plan-status.mjs --check` clean; `pnpm typecheck` / `pnpm build` / `pnpm lint` / `pnpm test:scripts` (378 passed) / playground affected tests / `pnpm check` (zero new red) — run IDs and exits recorded in the plan `## Verification`.
- Contract tests: `replica-remaining-contract` + `replica-pilot-contract` green with the emptied kept-list (registry may only shrink).
