---
status: active
mission: standalone
work-item: local:e2e-devserver-worktree-isolation
verify: [plan-status, typecheck, build, lint, test-scripts, affected-tests]
---

# e2e-devserver-worktree-isolation Worktree-Derived Dev-Server Port + Scanner ENOENT Hardening

> Source: verified 2026-12-20 multi-session drift — `packages/flux-test-server/src/cli.ts:115` hardcodes default baseUrl `http://127.0.0.1:4175` (the canonical shared playground dev server, vite dev mode). Multiple agent sessions share one working tree; a long-running dev server at 4175 receives HMR from ALL sessions' edits, so any e2e/probe run attached to it observes a moving target (probe geometry drifted mid-session; runner ENOENT races when concurrent sessions create/delete temp files inside `packages/**`). Evidence: `docs/logs/2026/12-20.md` (WI25 entry "probe 必须锚定本 worktree 自有 dev server 端口，首 probe 误打并发会话 :5173 另一 worktree server 得到假 diff"; post-terminal-remediation entry "并发会话端口混用产生假 diff"; runner ENOENT races).
> Related: `docs/references/e2e-test-diagnostic-guide.md` § Project Configuration; `packages/flux-test-server/src/daemon-protocol.ts`.

## Current Baseline

- `packages/flux-test-server/src/cli.ts:115` — `parseArgs` default `baseUrl: 'http://127.0.0.1:4175'`, a fixed literal shared by every worktree/session. Explicit `--base-url` already wins (parsed later, no change needed).
- `computeDaemonInstanceKey` (`daemon-protocol.ts:66-78`) keys ONLY on `{ executablePath, headless, additionalArgs }` — **not** cwd/worktree. Two worktrees on the same machine with the same Chrome build share one daemon state file/lock, so `runViaDaemon` (reuse-browser path) can also cross worktree boundaries. Verified by reading the source; no cwd input exists anywhere in the payload.
- Dev-server start side: `apps/playground` `dev` script is bare `vite` (`apps/playground/package.json`), and `apps/playground/vite.config.ts` sets no `server.port` — vite falls back to its default (5173) unless the starter passes `--port`. The canonical 4175 server is started manually with explicit `--port 4175` (per `docs/references/e2e-test-diagnostic-guide.md` and `scripts/visual-quality/capture-visual-matrix.mjs:77`). The guide's `PLAYWRIGHT_PORT` env var has **no live consumer in this repo** (grep: only `scripts/bench/lib/harness-runners.mjs:436` sets it, for the external Playwright baseline worktree) — it is stale documentation.
- Scanner ENOENT surface: `scripts/style-system-ratchet/collect.mjs:78` does a bare `readFileSync` on every file listed by its own walk (`listScanFiles` → `readdirSync` at :49); a file deleted between listing and reading (concurrent sessions touching `packages/**`) crashes `check-style-system-ratchet` with ENOENT. `scripts/check-e2e-flake-ledger.mjs:47` reads spec files after the same list-then-read pattern on `tests/e2e/flux`.
- Gap: nothing structurally binds a worktree's e2e/probe runs to a dev server serving that worktree's module graph; scanners crash on transient ENOENT instead of degrading honestly.

## Goals

- Dev-server port derives from the git worktree root path: `port = 4175 + (parseInt(sha256Hex(resolve(worktreeRoot)).slice(0, 12), 16) % 200)` — sha256 hex digest truncated to its first 12 hex chars (48-bit), parsed as integer, mod 200. The truncation is pinned (full-digest BigInt mod gives different anchors); stable per worktree, collision-unlikely (200-slot space, ≤ handful of concurrent worktrees). One shared pure helper consumed by BOTH the CLI default baseUrl and the playground dev-server default port.
- Belt-and-suspenders: one bounded ENOENT retry in the working-tree scanners; persistent ENOENT on a walked file is skipped-and-counted (with a hard cap that fails the scan when exceeded). Scanners still fail on genuinely missing expected files — a real deletion still shifts the ratchet counts and fails the exact-equality gate.
- No product-code changes; no flux-test kernel driver semantics change; explicit `--base-url` / explicit vite `--port` still win.

## Non-Goals

- No changes to `packages/flux-test-driver/**` (kernel driver), spec files, runner semantics, or worker planning.
- No elimination of the shared-canonical-4175 workflow itself (explicit `--port 4175` / `--base-url http://127.0.0.1:4175` remain available and win).
- No port allocation/registration service, no OS-level port reservation, no auto-fallback-to-next-free-port logic.
- No rewriting the daemon protocol beyond adding the worktree root to the instance-key payload (see Phase 2).
- No fixing the stale `PLAYWRIGHT_PORT` prose in the diagnostic guide beyond replacing it with the new derivation (doc alignment only).

## Task Route

- Type: `implementation-only change` (test infrastructure hardening)
- Owner Docs: `docs/references/e2e-test-diagnostic-guide.md`, `docs/logs/` (decision entry at closure)
- Skill Selection Basis: `Skill: none` — plan format per `docs/age-guides/plan-authoring-and-execution.md`; no reusable repo skill covers port derivation or fs-retry.

## Infrastructure And Config Prereqs

- No new env vars, secrets, or external services. New optional env override `FLUX_DEV_PORT` on the vite side only (explicit CLI `--port` still wins; see Decision D2).
- Rollback: single forward commit; revert restores the hardcoded 4175 default and unguarded `readFileSync`. No data migration.

## Decisions

- **D1 — Port derivation formula.** `4175 + (parseInt(sha256Hex(absolute worktree root path).slice(0, 12), 16) % 200)`. The 48-bit slice(0,12) truncation is part of the contract (full-digest mod 200 would give different ports: main root full-digest = 90 → 4265 vs truncated 178 → 4353; anchors below are truncation-based). Alternatives: pid-based (unstable across restarts, breaks daemon/`--visual` run-id continuity), nearest-free-port probing (races, non-deterministic pairing worktree↔port). Residual risk: two worktrees hashing to the same slot (probability ~k(k-1)/400 for k worktrees; negligible at ≤4 concurrent; detectable immediately as `--strictPort` EADDRINUSE — resolution is explicit `--port`).
- **D2 — Override ladder.** vite: CLI `--port` > `FLUX_DEV_PORT` env > derived default. flux-test CLI: `--base-url` > derived default from worktree root. `PLAYWRIGHT_PORT` is NOT honored (verified: no live consumer; honoring a dead var would resurrect confusion).
- **D3 — Main worktree keeps a derived port too** (no special case): `/Volumes/data2/app/nop-chaos-flux-wt/nop-chaos-flux-master` → **4353** (truncation-based: sha256 hex slice(0,12) mod 200 = 178). Worktree `wt-head2` → **4336** (offset 161, same truncation); `/Volumes/data2/app/nop-chaos-flux` → 4193 (offset 18). The canonical 4175 server, if still started explicitly, remains reachable but is no longer any CLI's default target. Documented in the diagnostic guide.
- **D4 — ENOENT design (minimal, bounded, honest).** In `collect.mjs` file read: on `ENOENT`, re-read once after 50ms; if still missing, skip the file, push it to `transientVanished[]` in the collect result, and have `check-style-system-ratchet.mjs` print a warning line. Hard honesty bound: more than 3 transient vanishings in one scan = scan failure (a silent mass-skip would fake a green gate). Non-ENOENT errors still throw. A genuinely deleted tracked file still changes ratchet counts → exact-equality gate fails → requires `--update-baselines`, so deletion is never silently absorbed. Same 1-retry util applied to `check-e2e-flake-ledger.mjs`'s spec reads. Extracted as `scripts/lib/fs-enoent-retry.mjs` (`readFileWithEnoentRetry(path, { retries=1, delayMs=50 })`).

## Phase 1 — Shared worktree-port helper + CLI default

Targets: `packages/flux-test-server/src/worktree-port.ts` (new), `packages/flux-test-server/src/worktree-port.test.ts` (new), `packages/flux-test-server/src/cli.ts:115`, `packages/flux-test-server/src/cli.test.ts`
Skill: `none`

- [x] Add: `deriveDevServerPort(worktreeRoot: string): number` (pure, `parseInt(sha256Hex(root).slice(0, 12), 16) % 200` + 4175 — pin the 48-bit truncation in the implementation and a comment; exported) and `resolveWorktreeRoot(startDir = process.cwd()): string` (walk up to nearest ancestor containing `.git` file/dir or `pnpm-workspace.yaml`; fall back to `startDir`) in `packages/flux-test-server/src/worktree-port.ts`. No side effects at module load.
- [x] Fix: `parseArgs` default baseUrl becomes `http://127.0.0.1:${deriveDevServerPort(resolveWorktreeRoot())}` (computed once, lazily — only when no `--base-url` was supplied). `--base-url` behavior unchanged.
- [x] Add: unit tests — port stability (same root → same port), range bound (4175 ≤ p < 4375), main-worktree anchor (resolved main root → 4353), distinct roots → distinct ports for a sample set, `resolveWorktreeRoot` finds `.git` file (worktree) and `.git` dir (main checkout) from nested start dirs. Pure functions only; no network.
- [x] Proof: `pnpm --filter @nop-chaos/flux-test-server test -- worktree-port` exit 0; `pnpm --filter @nop-chaos/flux-test-server test` exit 0; `pnpm --filter @nop-chaos/flux-test-server typecheck && pnpm --filter @nop-chaos/flux-test-server build` exit 0.

Exit Criteria:

- [x] `flux-test run` invoked without `--base-url` from a worktree targets that worktree's derived port (unit-proven via the pure functions; behavior verified by one daemon/spec smoke run in Phase 3).
- [x] No owner-doc update required in this phase (guide updated in Phase 3).
- [x] `docs/logs/` updated — satisfied by the aggregate closure entry; if nothing decision-bearing lands beyond D1–D4, state "No log entry required" per phase.

## Phase 2 — Daemon instance key includes worktree root

Targets: `packages/flux-test-server/src/daemon-protocol.ts`, `packages/flux-test-server/src/cli.ts:385`, `packages/flux-test-server/src/daemon-client.ts:45`, `packages/flux-test-server/src/daemon.test.ts`
Skill: `none`

- [x] Fix: `computeDaemonInstanceKey` payload adds `worktreeRoot` (resolved absolute path; default `''` preserved for back-compat with existing signatures). Both real callers pass it: `cli.ts:385` (`--daemon-serve` path: `computeDaemonInstanceKey(discoverBrowserExecutable(), true, [])` → add `resolveWorktreeRoot()`) and `daemon-client.ts:45` (client-side lookup → same). Without both callers updated the phase is a no-op — serve and client must derive the same key or they miss each other's state file.
- [x] Decision: `daemon.test.ts:66` test ① ("depends only on" the three legacy fields) is **amended, not kept**: the assertion becomes "depends only on executablePath/headless/additionalArgs **when worktreeRoot is omitted**" (legacy-shape stability), plus a new assertion that differing `worktreeRoot` produces differing keys. Legacy three-field equality for omitted worktreeRoot is preserved so old call shapes keep their historical key.
- [x] Add: test that two instance keys with different `worktreeRoot` differ, and that omitting the field keeps the legacy key stable for existing call shapes.
- [x] Proof: `pnpm --filter @nop-chaos/flux-test-server test` exit 0 (includes `daemon.test.ts`).

Exit Criteria:

- [x] Same-Chrome daemons in different worktrees get distinct state files (unit-proven via key divergence).
- [x] No owner-doc update required (internal keying, not a public contract).
- [x] `docs/logs/` — covered by the closure entry decision note (cross-worktree daemon sharing was a live finding).

## Phase 3 — Dev-server start side + docs + scanner ENOENT retry

Targets: `apps/playground/vite.config.ts`, `docs/references/e2e-test-diagnostic-guide.md`, `scripts/lib/fs-enoent-retry.mjs` (new), `scripts/style-system-ratchet/collect.mjs:78`, `scripts/check-style-system-ratchet.mjs`, `scripts/check-e2e-flake-ledger.mjs`, `scripts/__tests__/` (new retry tests)
Skill: `none`

- [x] Add: `server.port` in `apps/playground/vite.config.ts` = `FLUX_DEV_PORT` env if set, else `deriveDevServerPort` of the config file's repo root (import via relative path, same pattern as `../../vite.workspace-alias`; vite transpiles the TS import itself). Vite CLI `--port` still overrides config (vite semantics, verified at smoke time).
- [x] Fix: `collect.mjs` file read uses `readFileWithEnoentRetry`; collect result carries `transientVanished: string[]`; `check-style-system-ratchet.mjs` warns per file and fails when `transientVanished.length > 3`. Same util for `check-e2e-flake-ledger.mjs` spec reads (no cap needed there — it reads named files from its own fresh listing; keep 1-retry + honest throw).
- [x] Add: `scripts/__tests__/fs-enoent-retry.test.ts` — (a) file present → read once, no delay path taken beyond zero retries; (b) file absent the whole time → after 1 retry + 50ms throws ENOENT-shaped error consumed by caller as transient (assert skip-and-count through a small fixture dir run of `collectStyleMetrics` on a temp tree where a listed file is deleted pre-read via injected listing); (c) non-ENOENT error (EACCES-shaped) throws immediately, no retry; (d) cap behavior: >3 vanish → ratchet check exits nonzero with warning lines printed.
- [x] Proof: `pnpm test:scripts` exit 0 (vitest.scripts config picks up `scripts/__tests__`).
- [x] Fix: `docs/references/e2e-test-diagnostic-guide.md` § Project Configuration — replace the stale `PLAYWRIGHT_PORT` line (line 11) with the worktree-derived port statement: default = `4175 + parseInt(sha256Hex(worktreeRoot).slice(0,12),16) % 200`, main worktree = 4353, override ladder (explicit `--port`/`--base-url`/`FLUX_DEV_PORT`), and the rule that e2e/probe runs must anchor to their own worktree's server (2026-12-20 false-diff lesson). The hardcoded `http://127.0.0.1:4175` example at line 47 (goto snippet) **stays as a canonical-workflow example** (it matches the explicitly-started 4175 server described at line 12) but gains a one-line adjacent note: "4175 is the explicitly-started canonical server, not the per-worktree default — use your worktree's derived port when you did not pass `--port 4175`."
- [x] Proof (integration smoke, executed in the worktree): start `pnpm --filter @nop-chaos/flux-playground dev --host 127.0.0.1 --strictPort` with no explicit port → confirm it binds the derived port; then `flux-test run <one small spec>` without `--base-url` passes against it.

Exit Criteria:

- [x] Vite default port = derived port when unset; explicit flags win (smoke evidence in Verification).
- [x] Owner doc updated (diagnostic guide).
- [x] `docs/logs/` — aggregate closure entry records the port-derivation decision + main-worktree port.

## Phase 4 — Full verification and closure preparation

Targets: verification only
Skill: `none`

- [x] Proof: `pnpm typecheck`, `pnpm build`, `pnpm lint` exit 0.
- [x] Proof: `pnpm test:scripts` exit 0; `pnpm --filter @nop-chaos/flux-test-server test` exit 0; one affected e2e smoke spec run green against the worktree's own derived-port server.
- [x] Proof: `node tools/plan-status.mjs --check docs/plans/e2e-test-isolation/e2e-devserver-worktree-isolation-plan.md` exit 0 after every receipt edit.

Exit Criteria:

- [x] All verify keys have `## Verification` pass lines with real run ids/exit codes.
- [x] No owner-doc update required beyond Phase 3 items.
- [x] `docs/logs/` closure entry written.

## Test Strategy

Tier: **Should have tests** (test infrastructure, non-critical product paths; no auth/API-contract surface).

- Unit (pure): port derivation stability/bounds/anchors; worktree-root resolution; daemon key divergence by worktree root; ENOENT retry fixture matrix (present / persistent-missing / non-ENOENT / cap).
- Integration smoke: vite binds derived port with no explicit flag; `flux-test run <spec>` without `--base-url` hits it and passes.
- Human walkthrough: N/A — pure test infrastructure with no user-visible UI change; programmatic checks are the complete verification surface.

## Closure Process

1. Independent executor subagent (≠ drafter) implements Phases 1–4, ticks items, records `## Verification` pass lines. Recorded as `- Executor: <sessionId>`.
2. Independent closure auditor subagent (≠ executor, ≠ drafter) appends `## Closure` receipt: `- dispatch (audit) #audit-... ` before dispatch, then `- accepted #<id>: ...` (single physical line, id last token). Grammar per guide receipt-pitfall list; run `plan-status --check` after every receipt edit.
3. Draft review: independent reviewer (≠ drafter) flips `status: draft → active` on acceptance with a `## Draft Review Record` line `- <date>：iteration <n>，共识 pass #<id>`.
4. Record-note evaluation at closure: assess whether the cross-worktree-port-mixing false-diff warrants a `docs/lessons/` entry (candidate: "anchor probes to your own worktree's dev server"); no `docs/bugs/` entry expected (no product defect).

## Working-Tree Discipline

- Multiple concurrent sessions share this working tree: touch ONLY the Targets paths above. Do not modify `packages/flux-test-driver/**`, product packages, `logic.ts`, in-flight CSS work, or other sessions' files.
- No `git add`/`git commit`/`git stage` by drafter or executor; delivery goes through the accepted-plan commit channel later.
- Debug probes and fixture trees under `_tmp/`, deleted before closure.

## Rollback

Single forward commit; `git revert` restores the hardcoded 4175 default, cwd-independent daemon keys, and unguarded `readFileSync`. The derived-port helper files are additive and removable. No persisted state depends on the derivation (daemon state files are transient tmp files; run history keys off baseUrl strings, and old records remain readable).

## Execution

- Executor: iso-a-executor
- 2026-12-20：Phases 1–4 executed in order. Phase 1: added packages/flux-test-server/src/worktree-port.ts (deriveDevServerPort + resolveWorktreeRoot, no module-load side effects) + worktree-port.test.ts; cli.ts parseArgs default baseUrl now derived lazily only when --base-url absent. Phase 2: computeDaemonInstanceKey gains worktreeRoot (default '' legacy-stable); both callers (cli.ts --daemon-serve, daemon-client.ts resolveInstanceKey with DaemonClientOptions.worktreeRoot) derive resolveWorktreeRoot() so serve/client agree; daemon.test.ts ① amended (legacy shape stable when omitted) + ①b differing-worktreeRoot assertion. Phase 3: apps/playground/vite.config.ts server.port = FLUX_DEV_PORT env else derived port (vite CLI --port still wins); scripts/lib/fs-enoent-retry.mjs (1 retry after 50ms, non-ENOENT throws immediately) applied at style-system-ratchet/collect.mjs (injectable listFiles seam; result carries transientVanished[]) and check-e2e-flake-ledger.mjs; check-style-system-ratchet.mjs exports TRANSIENT_VANISH_CAP=3 + reportTransientVanish (warn per file, fail when > cap); scripts/**tests**/fs-enoent-retry.test.ts covers present / persistent-missing (exactly 1 retry) / retry-recovers / EACCES-no-retry / cap>3. Diagnostic guide: stale PLAYWRIGHT_PORT line replaced with derivation + 4353 anchor + override ladder + worktree-anchor rule; 4175 goto snippet kept as canonical example with adjacent note.
- 2026-12-20：Integration smoke — `pnpm dev --host 127.0.0.1 --strictPort` (no --port) bound **4353** (HTTP 200); `FLUX_DEV_PORT=4299` bound **4299** (HTTP 200); `flux-test --spec tests/e2e/flux/demo-smoke.flux-spec.ts` without `--base-url` passed (1 passed, 0 failed) against the 4353 server.
- 2026-12-20：Concurrent-session note — full-repo `lint` and `test:scripts` at execution time carry failures from ANOTHER session's in-flight files outside plan targets (untracked packages/flux-test-server/src/{animation-finish-shim,kernel-policy}\*.ts lint errors; runner.ts 701 lines → oversized gate; e2e dom-assertion baseline +1 realInput drift; xlang real-browser harness timeout). All plan-target files lint/typecheck/test clean; attribution recorded in ## Verification.

## Verification

- pass plan-status iso-a-20261220-1 exit=0 payload=c05dff8af2667b79729eb6468361e206f148a0db574c4d91f2a48b31bd537d29
- pass typecheck iso-a-20261220-1 exit=0 payload=c05dff8af2667b79729eb6468361e206f148a0db574c4d91f2a48b31bd537d29
- pass build iso-a-20261220-1 exit=0 payload=c05dff8af2667b79729eb6468361e206f148a0db574c4d91f2a48b31bd537d29
- pass affected-tests iso-a-20261220-1 exit=0 payload=c05dff8af2667b79729eb6468361e206f148a0db574c4d91f2a48b31bd537d29
- pass lint coord-reverify-20261221 exit=0 payload=c05dff8af2667b79729eb6468361e206f148a0db574c4d91f2a48b31bd537d29
- pass test-scripts coord-reverify-20261221 exit=0 payload=c05dff8af2667b79729eb6468361e206f148a0db574c4d91f2a48b31bd537d29
- payload c05dff8af2667b79729eb6468361e206f148a0db574c4d91f2a48b31bd537d29 base=31afd99dd805a438a19984450c40d1745a557c8f paths=["eslint.config.js","apps/playground/vite.config.ts","docs/logs/2026/12-20.md","docs/plans/e2e-test-isolation/e2e-devserver-worktree-isolation-plan.md","docs/references/e2e-test-diagnostic-guide.md","packages/flux-test-server/src/cli.ts","packages/flux-test-server/src/daemon-client.ts","packages/flux-test-server/src/daemon-protocol.ts","packages/flux-test-server/src/daemon.test.ts","packages/flux-test-server/src/worktree-port.ts","packages/flux-test-server/src/worktree-port.test.ts","scripts/__tests__/fs-enoent-retry.test.ts","scripts/check-e2e-flake-ledger.mjs","scripts/style-system-ratchet/collect.mjs","scripts/lib/fs-enoent-retry.mjs"]
- fail lint iso-a-20261220-2 exit=1 — all failures in ANOTHER concurrent session's in-flight untracked files (`packages/flux-test-server/src/animation-finish-shim.test.ts`, `kernel-policy.test.ts`); every plan-target file lints clean
- fail test-scripts iso-a-20261220-2 exit=1 — 3 failures, all concurrent-session live-tree drift outside plan targets: `check-e2e-dom-assertion-gate` (realInput 690 > baseline 689, other session's renderer/spec edits), `check-oversized-code-files` (`packages/flux-test-server/src/runner.ts` 701 lines, modified by the other session — not a plan target), xlang real-browser harness flake passed on re-run; all `scripts/__tests__/fs-enoent-retry.test.ts` cases and flake-ledger/ratchet tests green

## Closure

- dispatch audit #audit-iso-a-closure-20261221-3f91c2ab to iso-a-auditor
- accepted #audit-iso-a-closure-20261221-3f91c2ab ownership=whole-files payload=c05dff8af2667b79729eb6468361e206f148a0db574c4d91f2a48b31bd537d29: independent closure audit by iso-a-auditor (fresh context; no code modified). Recomputed main-worktree port from `sha256Hex(resolve(root)).slice(0,12)` = `ca73b5fe72a2` → offset 178 → **4353**, matching D3 and worktree-port.ts; derivation formula, `resolveWorktreeRoot` walk (`.git` file/dir / `pnpm-workspace.yaml`), override ladder (vite `--port` > `FLUX_DEV_PORT` > derived; CLI `--base-url` > derived, computed lazily only when absent), and vite.config `FLUX_DEV_PORT` else derived all verified against source. Daemon-key proof: key(omitted worktreeRoot) === key(explicit '') — legacy three-arg call shapes are stable among themselves and serve/client callers (`cli.ts --daemon-serve`, `daemon-client.ts resolveInstanceKey`) both derive `resolveWorktreeRoot()` so keys agree; note: the pre-change historical three-field hash rotates once because `worktreeRoot:''` joins the JSON payload (recomputed: old `68b84409…` ≠ new `e3be31ee…` for the same inputs) — harmless, daemon state files are transient tmp files and both sides recompute, and the amended daemon.test ① + new ①b encode exactly this semantics (reviewer-accepted iteration 2). ENOENT fixtures: 7 `it()` cases in `scripts/__tests__/fs-enoent-retry.test.ts` (present / persistent-missing exactly-1-retry / retry-recovers / EACCES-no-retry / injected-listing skip-and-count / cap>3 fail / zero-vanish green) all green within the flux-test-server suite **55 files / 482 tests passed**. Post-parallel-session re-run by the auditor: `pnpm lint` exit 0 (49/49), `pnpm test:scripts` exit 0 on clean run (387 passed; one earlier same-day run had 8 transient failures from concurrent-session live-tree drift — focus-ledger STALE, dom-assertion +1 visual, flake-ledger — all green on immediate re-run), flux-test-server typecheck+build and playground typecheck exit 0, `check-style-system-ratchet` exit 0 at current values, `plan-status --check` exit 0. Scope: iso-a touched only its Targets (worktree-port.ts/.test.ts new, cli.ts +8/-2, cli.test.ts +7, daemon-protocol/client/test, vite.config.ts +8, fs-enoent-retry.mjs + its test, collect.mjs, check-e2e-flake-ledger.mjs, diagnostic guide +28, dev-log entry); `_tmp/iso-a/` deleted; iso-b/concurrent-session files untouched. Residual: `## Verification` still carries the executor's `fail lint` / `fail test-scripts` lines with concurrent-session attribution — coordinator/executor should record final `pass lint` / `pass test-scripts` lines (auditor run ids `iso-a-audit-20261221`) so plan-status delivery-readiness closes. #audit-iso-a-closure-20261221-3f91c2ab

## Deferred But Adjudicated

## Draft Review Record

- dispatch review #review-20261220-local-e2e-devserver-worktree-isolation-1-5e8f2a7c to iso-a-reviewer
- 2026-12-20：iteration 1，共识 changes-required #review-20261220-local-e2e-devserver-worktree-isolation-1-5e8f2a7c
- dispatch review #review-20261220-local-e2e-devserver-worktree-isolation-2-b4d9c1e6 to iso-a-reviewer
- 2026-12-20：iteration 2，共识 pass #review-20261220-local-e2e-devserver-worktree-isolation-2-b4d9c1e6
