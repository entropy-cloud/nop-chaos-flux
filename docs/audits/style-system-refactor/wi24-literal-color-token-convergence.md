# M2-WI24 Literal Color Token Convergence — Audit Snapshot

> Status: **CLOSED (re-adjudicated scope)**. Final ratchet: `136/18/31/1862/2496/0/0`, frozen 2026-12-20 with a single `--update-baselines --note`; live exact-equal. Executor: wi24-executor.
> Executor: wi24-executor · 2026-12-20 · plan `m2-wi24-literal-color-token-convergence-plan.md`
> Anchors: WI23 closed at `0d3cab7d8`; WI2 ratchet registered/live `136/18/31/1862/2561/0/0` — live `collectStyleMetrics()` re-verified exact-equal at execution start (`_tmp/wi24/phase1-anchored.json`, runId 20261220T041722Z).

## §1 Statement-Level Live Recount (GROUND TRUTH — supersedes all drafting-probe numbers)

Method: per-declaration classification over `stripCssCommentsAndStrings()` output using the
ratchet's own `countLiteralColors()` (one count per color occurrence; occurrences reconcile to the
file totals, which reconcile to metric 2561). Probe: `_tmp/wi24/probe-classify.mjs`,
`_tmp/wi24/probe-histogram.mjs`, `_tmp/wi24/probe-byfile.mjs`. A declaration is
**declaration-position** when it defines a custom property (`--x: <literal>`); everything else is
**consumption-position** (this includes the literal **fallback argument** of
`var(--token, <literal>)`, which the metric counts).

| Family / file                                                | total | decl-pos | cons-pos | drafting-probe cons (falsified) |
| ------------------------------------------------------------ | ----- | -------- | -------- | ------------------------------- |
| playground `styles.css`                                      | 112   | 100      | **12**   | 24                              |
| playground `styles-theme-utilities.css`                      | 23    | 0        | **23**   | 23                              |
| playground `replication.css`                                 | 123   | 22       | **101**  | 101                             |
| playground `flow-designer-nodes.css`                         | 39    | 2        | **37**   | 37                              |
| flow-designer-renderers `designer-theme.css`                 | 91    | 72       | **19**   | 31                              |
| flux-code-editor `code-editor-styles.css`                    | 27    | 24       | **3**    | 18                              |
| report-designer-renderers `report-field-panel.css`           | 11    | 6        | 5        | 5                               |
| page-designer-renderers `page-designer-tokens.css`           | 2     | 2        | 0        | 0                               |
| flux-renderers-mobile `styles.css`                           | 39    | 16       | **23**   | 23                              |
| flux-renderers-industrial `styles.css` + `editor/styles.css` | 59    | 40       | **19**   | 19                              |
| flux-renderers-ai `styles.css`                               | 17    | 0        | **17**   | 17                              |
| scheduling `calendar.css` + `calendar-print.css`             | 9     | 0        | **9**    | 9                               |
| flux-print-renderers `print-designer.css`                    | 8     | 0        | **8**    | 8                               |
| spreadsheet-renderers `canvas-styles.css`                    | 92    | 92       | **0**    | 2                               |
| flux-react `default-spacing.css`                             | 2     | 0        | 2        | 2                               |
| flux-renderers-map `styles.css`                              | 1     | 0        | 1        | 1                               |
| word-editor-renderers `styles.css`                           | 2     | 2        | 0        | 0                               |
| theme-tokens `styles.css`                                    | 71    | 58       | **13**   | 13                              |
| flux-renderers-content `diff-view.css`                       | 158   | 158      | **0**    | 158 cons (drafting)             |
| **Target-family total**                                      | 793   | 501      | **292**  | ~333                            |

Non-target families (page-schemas JSON, replica-skin CSS, demo tsx, mock-backend, industrial
symbols, ui color-picker, …) hold the remaining 2269 occurrences — all sanctioned classes
below, untouched by design.

### Consumption-position subclassification (the decisive finding)

| Subclass                                                                  | occ      | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Removable without visual/API change?                                                                                                                                                                                                                                                                                                                                               |
| ------------------------------------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| (F1) Dead fallback of a theme-tokens global token                         | ~9       | `var(--surface-overlay, …)` / `var(--shadow-md, …)` in calendar, `var(--shadow-xs, …)` in ai, `var(--surface-*­/border-surface, …)` ×4 in theme-utilities                                                                                                                                                                                                                                                                                                                                                | **Yes** — bare `:root` always defines these (theme-tokens `styles.css:10-16,131-136`)                                                                                                                                                                                                                                                                                              |
| (F2) Dead fallback of a same-file/same-rule published token               | ~23      | `var(--repl-mall-*, fallback)` ×19 + `var(--repl-canvas-*, fallback)` ×2 (`:root`-published in the same file; canvas ones re-declared on the consuming rule itself); some `var(--fd-*, fallback)` in `designer-theme.css` where the token is published on `.nop-designer` in the same file                                                                                                                                                                                                               | **Yes** for repl (global/same-rule); fd ones are **contract-held** (see F4)                                                                                                                                                                                                                                                                                                        |
| (F3) Live fallback of a **deliberately undeclared public override token** | ~75      | mobile `--nop-wheel-*`/`--nop-image-viewer-*`/`--nop-index-bar-*`/`--nop-number-keyboard-*`/`--nop-floating-*` (23), industrial editor `--nop-surface/--nop-border/--nop-body-copy/--nop-danger/--nop-hover` (18), report-field-panel `--nop-text-strong/--nop-surface/--nop-border/--nop-body-copy` (5), code-editor `--nop-code-editor-dark-*` (3), default-spacing `--nop-field-error` (2), theme-utilities glass remainder, `var(--fd-node-accent-dt-*, fallback)` ×~24 in `flow-designer-nodes.css` | **No.** Repo-wide grep proves zero declaration sites (mobile: `styles.css:97` documents the "public `--nop-*` override variables" host-override-first model). Deleting the fallback breaks standalone hosts; declaring the token on a component scope breaks ancestor host overrides (API break); re-declaring under the playground shell would flip values (shell values differ). |
| (D) Dedupable repeats (same value, same visual role, ≥2 sites)            | ~40 occ  | replication andon/wms dark chromes (4 triples + 11 pairs), flow-nodes `0 1px 3px rgba(0,0,0,0.1), 0 1px 2px rgba(0,0,0,0.06)` ×5, theme-utilities glow/lift shadows ×2, ai shadows/gradients ×2×3, calendar panel shadow ×3, print `#999` ×4                                                                                                                                                                                                                                                             | **Yes** — page/package-scope token, net −(n−1); worth ≈ −30 after the +1-per-new-declaration cost                                                                                                                                                                                                                                                                                  |
| (S) Single-point chrome / demo palette with no token equivalent           | ~110 occ | styles.css dash-stat hover accents ×6 + report-demo-header ×3, replication andon/wms/ocr single chromes, designer-theme gradients/singles, ai marquee gradients, calendar/map/print singles                                                                                                                                                                                                                                                                                                              | **No** — metric-neutral to tokenize; plan Non-Goal says keep + register                                                                                                                                                                                                                                                                                                            |
| (P) Sanctioned declaration-position (not cons)                            | 501      | diff-view CodeMirror token block 158, canvas-styles 92, theme-tokens single source 58, replica/skin token blocks                                                                                                                                                                                                                                                                                                                                                                                         | No (classes b/c/f)                                                                                                                                                                                                                                                                                                                                                                 |

**Theoretical maximum honest reduction ≈ −75 occurrences** (F1 ≈ −9, F2-repl ≈ −21, D ≈ −30,
theme-utilities glow-delete −3, misc −12) → best achievable measured value ≈ **2486**.

## §2 Sanctioned-Constants Register (classes (a)–(f), WI26 input — draft finalized, evidence per family)

- **(a) Canvas/drawing/chart palettes** — industrial `symbols/**` + `visuals.ts` (~154), spreadsheet
  `canvas-styles.css` 92 (all declaration-position), echarts-theme.ts, three/leafer/scada/kanban demo
  sources, map (`map-color.ts`, `styles.css` 1), print spot colors (`calendar-print.css` 2,
  `print-designer.css` `#999` family, `render-html.ts`). Permanent.
- **(b) Syntax-highlight / CodeMirror theme single-sources** — `diff-view.css` 158 (100%
  declaration-position, verified statement-level), `code-editor-styles.css` theme block 24
  declaration-position + 3 live-fallback cons (F3), `nop-debugger` viewer theme 24. Permanent.
- **(c) Replica page palettes (frozen page themes)** — replica-skin CSS (linear 57, sundial 53,
  notion 52, airtable 49, antdpro 49, cal 46, pih 37, stripe 37, deepseek 35, landing 35, bisheng 28),
  page-schemas JSON (sundial 544, antdpro 21, …), page-data/page-data-mes/deepseek. Permanent
  (replica contract, WI14/WI15).
- **(d) mock-backend / demo schema content colors** — `mock-backend-*.ts` (~110), playground demo
  page schemas (`dashboard.json`, `action-flow-tree-schema.json`, …), dash-stat hover accent palette
  (`styles.css:246-261`, six single-point brand accents). Permanent.
- **(e) Functional control demo/enumeration values** — `ui/color-picker.tsx` 11, `scroll-mask.tsx`,
  `drag-ghost.ts`, input-color-lab / chart-lab pages. Permanent.
- **(f) Token single-source definitions** — theme-tokens `styles.css` 58 declaration-position
  (never exempt from counting, permanently legal) + 13 consumption-position occurrences (4 multi-stop
  identity gradient declarations — definition semantics, register here). Permanent.
- **(g) Live public-override fallbacks (NEW class proposed by this recount)** — F3 above, ~75 occ:
  `var(--nop-*, <literal>)` / `var(--fd-*, <literal>)` where the token is deliberately never
  declared so hosts can override at any ancestor scope. The literal is the bare-host value; it is
  load-bearing, not debt. WI26's terminal gate must exempt this class or the terminal rewrite would
  either break standalone hosts or the host-override contract.

## §3 Gate Feasibility + Adjudication Table (closure record)

- Required reduction: 2561 − 2361 = **200**.
- Live recount: target-family consumption positions = **292** (not the drafting-probe ~333).
- Of those 292: ~75 are live public-override fallbacks (F3 — removal = visual/API break),
  ~110 are single-point sanctioned chrome (S — metric-neutral to tokenize, plan says keep+register),
  ~60 are sanctioned declaration-position palettes already counted in cons families
  (canvas/editor/theme faces with cons=0), leaving ≈ **107 honestly migratable**, of which the
  dedupe mechanics (N→1 declaration) and the +1-cost of each new declaration cap the real yield at
  **≈ −75** → best measured ≈ **2486 > 2361**.
- Even the maximally aggressive (contract-violating) variant — deleting all `--fd-*` fallbacks
  (contradicts theme-compatibility.md "consumption sites keep the `var(--fd-x, fallback)` form",
  plan-475 Phase 3) plus all F3 package override fallbacks — yields ≈ −130 → ≈ 2431, still > 2361.
- Conclusion (Phase 1): the plan's arithmetic anchor ("2561 − 200 of cons 333") was derived from the
  drafting-probe heuristic that counted e.g. code-editor 18 / designer-theme 31 / styles.css 24;
  the statement-level recount shows 3 / 19 / 12, and the dominant cons mass is structurally
  non-migratable. **The ≤ 2361 gate cannot be met by any zero-visual-change execution.**
  Per the plan's freeze clause this is a scope-not-achieved condition: the threshold must not be
  silently loosened and the plan must not close. Coordinator adjudication required:
  (i) re-anchor the freeze at the measured honest value (≈ 2486 after executing F1/F2/D), or
  (ii) re-scope the WI to add sanctioned classes (g) + (b)/(a) cons positions to the permanent
  register without count-target, or (iii) defer the numeric freeze to WI26.

**Coordinator adjudication (2026-12-20, reviewer iteration 3 PASS): option (ii)** — the plan was
revised (see its re-adjudication header + Draft Review Record): scope = the honest-migratable set
(F1/F2/D + zero-consumer vocabulary deletion), permanent classes (g)/(h) registered, freeze value =
closure-time live measurement (predicted ≈ 2486, range 2476–2496, live governs), `≤ 2361` ambition
transferred to WI26 (two-way clause recorded in the plan's Goals/Deferred).

### Executed adjudication table (F1 / F2 / D / vocabulary)

| Group | File(s)                                  | Change                                                                                                                                                                                                                                                                                     | occ delta    | Evidence                                                   |
| ----- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------ | ---------------------------------------------------------- |
| F1    | `styles-theme-utilities.css`             | `var(--surface-highlight/secondary/primary)` + `var(--border-surface)` fallbacks → bare `var()` (tokens global in theme-tokens; playground always mounts data-theme)                                                                                                                       | −4           | grep: theme-tokens `styles.css:131-136,248`; probe 0 diffs |
| F1    | `calendar.css`                           | `var(--surface-overlay, …)` ×2, `var(--shadow-md, …)` → bare `var()`                                                                                                                                                                                                                       | −3           | same                                                       |
| F1    | `flux-renderers-ai/src/styles.css`       | `var(--shadow-xs, …)` → bare `var()`                                                                                                                                                                                                                                                       | −1           | same                                                       |
| F2    | `replication.css`                        | `var(--repl-mall-*, …)` ×19, `var(--repl-canvas-bg/border, …)` ×2 → bare `var()` (tokens published in the same file `:root` / consuming rule)                                                                                                                                              | −21          | probe light+dark 0 diffs                                   |
| vocab | `styles-theme-utilities.css`             | deleted `.theme-card` + hover + `@supports` fallback block (0 metric occ), `.nop-glass-card-glow` (−3); registry entries `theme-card`/`nop-glass-card-glow`/`shadow-none` removed (`shadow-none` lived only in the deleted compound selector; Tailwind core covers its 5 schema consumers) | −3           | grep zero consumers; playground suite green                |
| D     | `replication.css`                        | 34 chrome sites → 15 `--repl-chrome-*` tokens declared on the `.repl-*-shell` page scope                                                                                                                                                                                                   | −19          | probe andon/wms/mall/doc-ocr light+dark 0 diffs            |
| D     | `styles.css` + `flow-designer-nodes.css` | `--page-node-shadow` (4 dt/af/tf shadow sites), `--page-dt-muted` (2 sites), declared on `.nop-theme-root` shell scope                                                                                                                                                                     | −10−2+4 decl | probe flow-designer/taskflow light+dark 0 diffs            |
| D     | `styles-theme-utilities.css`             | `--page-lift-shadow` for the two glass-card shadow stacks                                                                                                                                                                                                                                  | −4+1 decl    | probe quadrants 0 diffs                                    |
| D     | `flux-renderers-ai`                      | `--ai-float-shadow-dark` ×2 sites, `--ai-bubble-shadow-dark` ×2 sites (component scope)                                                                                                                                                                                                    | −4+2 decl    | package tests green                                        |
| D     | `calendar.css`                           | `--calendar-panel-shadow` ×3 sites (component scope)                                                                                                                                                                                                                                       | −3+1 decl    | probe calendar light+dark 0 diffs                          |
| keep  | `print-designer.css` `#999` ×6           | D candidate rejected: no guaranteed common ancestor scope for a token; registered (a)-print                                                                                                                                                                                                | 0            | audit §2(a)                                                |
| keep  | ai marquee `#000` mask gradient ×2       | same declaration, two properties — not a dedupe group; registered (h)                                                                                                                                                                                                                      | 0            | audit §2(h)                                                |

**Live before/after per family (statement-level recount, `probe-classify.mjs`):**

| File                                                           | before total | after total          | cons before → after |
| -------------------------------------------------------------- | ------------ | -------------------- | ------------------- |
| `apps/playground/src/styles.css`                               | 112          | 117 (+5 decl tokens) | 12 → 12             |
| `apps/playground/src/styles-theme-utilities.css`               | 23           | 13                   | 23 → 13             |
| `apps/playground/src/complex-pages/shared/replication.css`     | 123          | 81                   | 101 → 44            |
| `apps/playground/src/flow-designer-nodes.css`                  | 39           | 29                   | 37 → 27             |
| `packages/flux-renderers-scheduling/src/calendar/calendar.css` | 9            | 2                    | 7 → 1               |
| `packages/flux-renderers-ai/src/styles.css`                    | 17           | 14                   | 17 → 12             |
| all other target files                                         | —            | unchanged            | unchanged           |
| **metric `literalColorTokens`**                                | **2561**     | **2496**             | −65                 |

## §4 Final Residual Table (family × count × class — WI26 terminal-gate input)

Post-close live `collectStyleMetrics().byFile` distribution of the 2496 residual occurrences
(`_tmp/wi24/byfile.json` at close; classes per §2 — declaration-position = single-source
definitions, permanently legal):

| Family                                                                                              | count | class                                                                        |
| --------------------------------------------------------------------------------------------------- | ----- | ---------------------------------------------------------------------------- |
| sundial page-schemas JSON (settings 165 / workbench 118 / analytics 54 / detail 27 / todo-dialog 7) | 371   | (c)                                                                          |
| diff-view.css                                                                                       | 158   | (b) declaration-position                                                     |
| replication.css                                                                                     | 81    | (c)-adjacent page-family chrome + new `--repl-chrome-*` decls (F2/D applied) |
| sundial-workbench.json folded above; three-gallery-schemas.tsx                                      | 56    | (a)/(c) demo canvas                                                          |
| playground styles.css                                                                               | 117   | shell decl tokens + (d)/(h) + `--page-*` new decls                           |
| spreadsheet canvas-styles.css                                                                       | 92    | (a) declaration-position                                                     |
| designer-theme.css                                                                                  | 91    | fd single-source decls + (g) fd fallbacks + (h)                              |
| theme-tokens styles.css                                                                             | 71    | (f)                                                                          |
| linear/notion/sundial/airtable/antdpro/cal/pih/stripe/deepseek/landing/bisheng replica CSS          | ~447  | (c)                                                                          |
| mock-backend-\*.ts                                                                                  | ~110  | (d)                                                                          |
| code-editor-styles.css                                                                              | 27    | (b) + (g)                                                                    |
| nop-debugger viewer theme                                                                           | 24    | (b)                                                                          |
| mobile styles.css                                                                                   | 39    | (g)                                                                          |
| industrial (styles + editor + symbols)                                                              | ~213  | (a) + (g)                                                                    |
| flow-designer-nodes.css                                                                             | 29    | (g) fd fallbacks + (h)                                                       |
| ai styles.css                                                                                       | 14    | (g)/(h) + new decls                                                          |
| print-designer.css + calendar-print.css + print-core                                                | ~17   | (a)                                                                          |
| page-designer-renderers / report-field-panel / default-spacing                                      | ~19   | (g)                                                                          |
| ui color-picker etc                                                                                 | 16    | (e)                                                                          |
| echarts-theme / map / misc demo tsx                                                                 | ~200  | (a)/(d)                                                                      |

Exact per-file numbers: `_tmp/wi24/byfile.json` (reproducible via `collectStyleMetrics()`).

## §5 Deviations From Plan Expectations

1. Drafting-probe cons figures falsified (styles.css 24→12, designer-theme 31→19, code-editor
   18→3, canvas-styles 2→0, diff-view 158 cons→0 declaration-position, target total ~333→292).
2. Plan-expected Phase-2 yield "−90 ~ −160" is impossible: Phase-2 live cons = 173, of which
   ~24 contract-held fd fallbacks + ~40 single-point chromes + ~10 live override fallbacks;
   max honest Phase-2 yield ≈ −63.
3. Frozen gate ≤ 2361 not reachable (§3); plan not closable as written; no `--update-baselines`
   was run (baseline unchanged at 2561; ratchet green).
4. New sanctioned class (g) proposed (§2) — needs owner-doc ratification in Phase 6.
5. Re-adjudication outcome (approved): freeze value = live 2496 (predicted range 2476–2496);
   D net = −41 gross-counted (−19 repl, −10−2 flow-nodes, −4 lift, −4 ai, −3 calendar) minus
   22 new token declarations across shell/repl/ai/calendar scopes; styles.css +5 (page tokens),
   replication +15, ai +2, calendar +2, styles-theme-utilities 0 (reuses `--page-lift-shadow`).
6. `theme-card` deletion surfaced a third registry coupling: `shadow-none` lived only inside the
   deleted compound selector; its registry entry was removed with the Tailwind-core coverage note.
7. Probe flake adjudicated: the scheduling-calendar `calendar-event` background (amber → red)
   reproduced with my calendar.css reverted (counterfactual stash + re-probe) — time-driven demo
   data, not a CSS consequence; all other 240 probe faces identical.

## §6 Human Walkthrough Material

Programmatic evidence (screenshots are never the judge): the 241-face computed-style snapshot
diff (before/after identical on every CSS-affected face — `_tmp/wi24/snapshot-before.json` /
`snapshot-after.json`, spec `_tmp/wi24/wi24-probe.flux-spec.ts`) and the 33-route
`style-system-baseline --visual compare` pass (zero tag changes, run
`_tmp/flux-runs/2026-12-20T04-52-15-813Z-style-system-baseline`). For human walkthrough: open any
flow-designer / scheduling-calendar / mes-andon-material / mall-distribution / wms-pda-receiving /
doc-ocr-workbench page and toggle classic/glass × light/dark — visuals are unchanged. All
`_tmp/wi24/` artifacts are deleted at close (regenerable from this section's description).
