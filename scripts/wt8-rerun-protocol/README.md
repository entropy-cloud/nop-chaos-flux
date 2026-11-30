# WT8 rerun protocol (frozen 2026-11-30; rev.2 2026-11-30 — WT9 switch scenes added)

Tracked, self-contained copy of the TR8 harness protocol (`_tmp/flux-tr8-harness/`, 2026-11-29), frozen for the WT8 rerun (`docs/plans/2026-11-30-wt8-final-verification-verdict-plan.md` Phase 1). The `_tmp` harness is a convenience pre-provisioned copy; **this directory is the authoritative protocol** — a cold checkout can rerun the identical protocol from here without any `_tmp` dependency. Content hashes: `MANIFEST.sha256`. The freeze record (file sha256 + commit ref + revision protocol + face-to-scene mapping) lives in `docs/research/2026-11-30-wt8-freeze-record-and-verdict-input.md`; the frozen rubric itself is `docs/research/2026-11-29-wt8-verdict-freeze-draft.md` (frozen 2026-11-30).

## Layout

- `site/index.html` — shared static target page (fake kernel face); both sides run against the exact same page so failure modes are identical.
- `flux/specs/s01–s13.flux-spec.ts` — 13 flux-side scenario specs (assert-fail, throw, timeout, semantic, screenshot, console, network, video, junit, annotations, flake, trend, timing).
- `cypress/e2e/s01–s13.cy.js` + `cypress/cypress.config.mjs` — Cypress-side equivalents.
- `run-flux.mjs` / `flux-main.mjs` — flux-side driver + orchestrator (uses `packages/flux-test-server/dist/cli.js` from this repo).
- `cypress-main.mjs` — Cypress-side orchestrator.
- `metrics/collect.mjs` — per-scenario artifact completeness/size/parseability collector (both sides) → `out/flux-metrics.json`, `out/cypress-metrics.json`.
- `metrics/gate.mjs` — programmatic gate adjudication (frozen 2x threshold) → `out/gate-verdict.json`.
- `metrics/measure-timing.mjs` — S13 per-side-anchored timing (flux report-open→error-detail DOM; Cypress junit production/parse wall) → `out/timing-metrics.json`.

All scripts anchor `REPO` to this checkout via `import.meta.url` and write outputs under `<repo>/_tmp/flux-wt8-rerun/harness/` (override with `WT8_RERUN_ROOT`). No `_tmp` input dependency.

## Metric definitions (frozen)

- **Artifact completeness** (deterministic, per side per scenario): parsed results JSON, nonempty failure screenshot, S4 semantic assertion failed >= 1, S6 console entries >= 3, S7 network entries >= 1, S8 video frameCount >= 1 (flux) / decodable mp4 (Cypress), S9 junit parseable, S10 github annotations >= 1, S11 flake verdict present, S12 trend verdict present, S13 report exists + embedded data + spec row + evidence DOM node.
- **Size comparability** (deterministic): S9 junit bytes and S05 failure screenshot bytes, flux/Cypress ratio <= 2x frozen threshold (1.5x rejected as too tight, 3x too loose; rationale in TR8 plan). S08 video and S13 report declared non-comparable (form factor).
- **CI artifacts** (deterministic): S9 junit parseable both sides, S10 annotations directives >= 1.
- **Timing** (non-deterministic, disclosed tolerance, NOT gated): S13 anchors, N=5 medians; cross-side comparison declared non-equivalent (per-side anchor Decision).
- **Recompute discrimination (分型)**: deterministic counters/booleans must be identical across two consecutive reruns; wall-time/flake-rate numbers are recorded within disclosed tolerance only.

## Cold-start rerun recipe

From a clean checkout of this repo at the frozen ref:

```bash
pnpm install
pnpm --filter @nop-chaos/flux-test-server build   # produces packages/flux-test-server/dist/cli.js + flake-stats.js + run-history.js

ROOT=<repo>/_tmp/flux-wt8-rerun/harness
mkdir -p $ROOT
cd $ROOT && npm init -y && npm i -D cypress@^16.4.0 playwright-core@^1.65.0 && cd <repo>   # rerun-local deps (gitignored)
# first run only: npx cypress install  (binary download; verify: npx cypress verify)

cd <repo>/scripts/wt8-rerun-protocol
node flux-main.mjs            # flux side S1–S13 (intentionally failing specs: nonzero exits tolerated)
node cypress-main.mjs         # Cypress side S1–S13 (same)
node metrics/collect.mjs      # metrics JSONs
node metrics/measure-timing.mjs
node metrics/gate.mjs         # gate verdict
# second pass for 分型复算: rerun the four node commands; deterministic metrics must match pass 1
```

Flux-side prereq detail: `flux-test-server` needs a Chromium binary (default Playwright cache path; override `PLAYWRIGHT_BROWSERS_PATH`). Port 46921 is bound by each orchestrator only for the duration of its run.

## Revision 2 (2026-11-30, WT9)

Per the WT8 freeze revision clause (new frozen version + recorded reason): two
flux-only switch scenes are added for the WT9 pixel-layer replay enhancement
(`docs/plans/2026-11-30-wt9-pixel-replay-enhancement-plan.md`):

- `flux/specs/s14-capture-dom.flux-spec.ts` — `--capture-dom-snapshots`
  discrimination: DOM snapshot + AXTree dual artifacts at sampled kernel
  anchors, session.json dual index consistency, caps/truncated honesty chain,
  default-off zero collection.
- `flux/specs/s15-frame-strategy.flux-spec.ts` — `--frame-strategy
mutation|every-event` discrimination: c-tier supplement frames only when the
  compositor stayed silent (debounce 250ms / correlation window 700ms / min gap
  1000ms), b-tier per-anchor forced frames; per-frame/per-anchor size deltas
  recorded into the WT9 Phase 1 Decision.

Both scenes are **flux-only, completeness-verified, non-gated** (no Cypress
equivalent — the WT8 gate thresholds and comparability matrix are unchanged;
S14/S15 report artifact presence/size, they do not enter the 2x gate). The
flux side runs them with `--capture-dom-snapshots` (S14) and
`--frame-strategy mutation` / `every-event` + `--capture-dom-snapshots`
(S15, two runs). MANIFEST.sha256 recomputed for rev.2.

## Versions recorded at freeze

- cypress ^16.4.0 (harness lockfile), playwright-core ^1.65.1, flux-test-server dist @ HEAD 2635a32a5, Node v25.3.0 (executor run), macOS arm64.
