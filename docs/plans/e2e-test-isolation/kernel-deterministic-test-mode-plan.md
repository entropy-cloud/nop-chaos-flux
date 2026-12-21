---
status: active
mission: standalone
work-item: local:kernel-deterministic-test-mode
verify: [plan-status, typecheck, build, lint, test-scripts, affected-tests]
---

# kernel-deterministic-test-mode Deterministic Kernel Test Mode (Animation Finish + Timer Guard)

> Source: 2026-12-20 replication-red-fixing session (docs/logs/2026/12-20.md): the headless flux-test kernel freezes the CSS animation timeline (getAnimations currentTime stuck at 0/17ms) and throttles page timers into ~3s bursts. Root fixes landed this session only as per-component PRODUCT patches (packages/ui dialog.tsx / drawer.tsx / sheet.tsx, packages/flux-react dialog-host.tsx — commit 31afd99dd). One registered red stays open precisely because of this: replication-ai-ticket-console case 8 (drawer+dialog vanish in a millisecond window after dialog re-open, page setInterval running in ~3s bursts, suspected surface-stack batched close under timer bursts).
> Related: docs/logs/2026/12-20.md（ai-ticket case-8 / wms dialog displacement / doc-ocr zombie mask 三条实证链）; docs/references/e2e-test-diagnostic-guide.md; docs/plans/2026-06-21-1345-3-e2f-surface-family-unified-closure-plan.md

## Current Baseline

- In-page kernel/test-driver wiring (verified in code):
  - `installFt()` in `packages/flux-test-driver/src/kernel.ts:266` boots the in-page `ft` global (`window.__FLUX_FT__`, built by `buildFtGlobal` in `packages/flux-test-driver/src/ft.ts`) after the playground page's `__NOP_DEBUGGER_API__` kernel appears. The spec bundle is evaluated by `packages/flux-test-server/src/spec-loader.ts` (`__flux_spec__` global, handler called with `window.__FLUX_FT__` at spec-loader.ts:222).
  - Spec-level opt-in precedent: `export const ignoreConsoleErrors = (entry) => boolean` — declared in the spec bundle, read in `spec-loader.ts:214-221`, consumed by the error recorder (`packages/flux-test-driver/src/error-recorder.ts:78` `collectUnignoredErrors`). This is the exact pattern a policy export should follow.
  - In-page environment shim precedent: `packages/flux-test-server/src/clock-shim.ts` (`buildClockShimSource`) is injected via `Runtime.evaluate` and controlled over the bridge (`bridge.clockSetFixedTime` / `bridge.clockRestore`, `packages/flux-test-server/src/bridges.ts:209-216`; `bridge.addInitScript` → `Page.addScriptToEvaluateOnNewDocument` at bridges.ts:96, called from ft.ts:289; the clipboard shim precedent is `buildClipboardShimSource` injected at launcher.ts:303-310, the literal `__FLUX_CLIPBOARD_STATE__` global lives in clipboard-shim.ts). This is the injection channel a deterministic-mode shim must use.
  - Kernel event streaming already exists: gateway `log.emit` with 1s tick, capped batches (`kernel.ts:100-152`), plus the WT9 MutationObserver notify (`kernel.ts:218`).
- Surface stack: `createManagedSurfaceRuntime` lives in `packages/flux-runtime/src/surface-runtime.ts` (open at :132, `close` at :209, `closeTop` at :238). It is synchronous and holds no timer of its own; close batching is NOT in surface-runtime itself — the isTopmost/close gating lives in `packages/flux-react/src/dialog-host.tsx` (:157/:360/:473 `isTopmost` + `outside-press`/`escape-key` reason filter), and base-ui overlays rely on CSS exit transitions to unmount. So "batched close under timer bursts" must be traced at the surfaceRuntime open/close event level plus the overlay unmount level, not assumed.
- Known failure evidence (docs/logs/2026/12-20.md):
  - wms-pda: enter keyframe `transform` overrides centered `translate(-50%)` under frozen animation → dialog displaced → outside-press silent close. Fixed with `animationDuration: '0s'` pins in packages/ui dialog.tsx (:149) + dialog-host maxHeight clamp.
  - doc-ocr: zombie `data-closed` backdrop waits for exit transition that never fires → invisible full-screen mask swallows trusted clicks. Fixed with MutationObserver `data-closed → pointerEvents:none` guards in dialog/drawer/sheet + `animationDuration:'0s'`.
  - ai-ticket case 8: OPEN — drawer+dialog both disappear within the same millisecond window after a dialog re-open (200–300ms polling shows double-false at first sample), page setInterval in ~2.9s bursts. Needs surfaceRuntime-level open/close tracing to localize.
- Today there is NO kernel-level animation/timer policy: every workaround lives in product components, applies in production too, and new surfaces keep rediscovering the same freeze/throttle failures.

## Goals

- Build determinism INTO the self-developed kernel/driver as an opt-in **kernel test mode** with two policies:
  1. `animationPolicy: 'finish-immediately'` — every animation/transition on newly mounted elements (dialog/drawer/sheet family first, generic mechanism) enters its final state at mount: zero-duration CSS injection + Web-Animations-API scrub (`getAnimations({subtree}).forEach(a => a.finish())`) so `data-closed`/`data-open` state flips settle immediately and exit-transition unmounts actually fire. Structurally removes displacement geometry and zombie backdrops, so the ui dialog/drawer/sheet + dialog-host patches can later be evaluated for removal.
  2. `timerPolicy: 'guarded'` — kernel-controlled timer guard + coherent time source for surface close diagnostics (see Feasibility Limits: full in-page virtual clock is NOT the chosen mechanism; the honest design is a burst-guard wrapping `setTimeout/setInterval` to coalesce throttled callbacks plus an injected monotonic clock, combined with a surfaceRuntime open/close/closeTop ordered trace exposed through `ft`).
- The ai-ticket case-8 becomes diagnosable and either green under the mode or root-caused with the mode's tracing (payoff gate, Phase 4).
- Migration posture: opt-in per spec first; default-on adoption and ui-patch removal are explicit follow-up adjudications, never silent.

## Non-Goals

- No change to product runtime behavior when the mode is off: single-dispatch click contract, 800 playground tests, and all existing specs must be unaffected.
- No full virtual-clock scheduler (advancing timers manually per tick): not feasible in-page without breaking rAF/compositor timing and captured timer references (see Feasibility Limits).
- No removal of the packages/ui / dialog-host patches in this plan — that is the Phase 4 evaluation output + Deferred adjudication.
- No changes under `flux-guide/**`, `.zcode/`, `packages/flux-test-server/.vitest/`, `packages/flux-renderers-basic/src/definitions/logic.ts` (concurrent-session content, untouchable).

## Task Route

- Type: `app-layer design change`（kernel/driver test-infrastructure design change）
- Owner Docs: docs/references/e2e-test-diagnostic-guide.md, docs/architecture/flux-runtime-module-boundaries.md, docs/logs/2026/12-20.md
- Skill Selection Basis: `git` skill only if commits are prepared (coordinator commits; this plan does not commit)

## Test Strategy

- Tier: **Must automate** — kernel/driver policy behavior is a shared contract; a failing test precedes each shim/trace implementation (Phase 1–3 unit items are written alongside/first per phase).
- Proof surfaces: (1) driver/server unit tests — policy default installs nothing, spec-export vs launcher-global precedence, animation shim scrub/finish, timer-guard coalescing math with no-callback-loss; (2) flux-runtime unit tests — surface trace ordered events, off-mode byte-identical behavior; (3) live e2e proof under the mode — wms-pda/doc-ocr equivalence (with unmount assertions) and ai-ticket convergence; (4) mode-off regression — flux-test-server/driver/runtime suites plus one visual/interaction spec spot-run unchanged.
- Commands: `pnpm --filter @nop-chaos/flux-test-server test`, `pnpm --filter @nop-chaos/flux-test-driver test`, `pnpm --filter @nop-chaos/flux-runtime test`, `pnpm --filter @nop-chaos/flux-test-server exec flux-test run tests/e2e/flux/<spec>.flux-spec.ts`.

## Infrastructure And Config Prereqs

- Real-Chrome e2e runner already available: `pnpm --filter @nop-chaos/flux-test-server exec flux-test run tests/e2e/flux/<spec>.flux-spec.ts`; playground dev server for replication specs.
- No new infra, ports, or secrets. Rollback: mode is additive and opt-in; revert the driver/server/shim files and spec flag lines — no data migration, no product-path change.

## Feasibility Limits (design inputs, read before executing)

1. **Full in-page virtual clock: infeasible.** The ~3s timer bursts in headless Chrome are compositor/tab-level throttling of occluded pages; a JS `Date/setTimeout` shim (clock-shim.ts precedent) cannot restore rAF cadence. Native timer references are already captured by page code only for LATE injection channels (`Runtime.evaluate` / installFt-time attach) — `Page.addScriptToEvaluateOnNewDocument` (bridges.ts:96) runs before ALL page scripts, so a timer wrap attached through that channel sees first capture. Decision: `timerPolicy` ships as **burst-guard + trace**, attached through the `bridge.addInitScript` / `Page.addScriptToEvaluateOnNewDocument` channel (not installFt), so the wrap precedes every page timer capture; it records `scheduledAt` (injected monotonic clock) vs `firedAt` and coalesces burst-delayed callbacks, NOT a virtual clock (no manual timer advancement). Residual risk recorded in Deferred.
2. **Animation finishing at "boot" is partial.** The driver attaches `installFt` after the page kernel appears; animations running during initial page boot can slip past the scrubber. This is acceptable: the failure family (dialog/drawer/sheet enter/exit) mounts during spec interaction, so a MutationObserver armed at install time covers all observed failures. Boot-phase animation flakes remain out of scope (Deferred, watch-only).
3. **surfaceRuntime is sync and timer-free** (surface-runtime.ts) — the batched-close hypothesis must be verified by tracing, not assumed; the trace must record both surfaceRuntime events AND overlay unmount events (data-closed flips / node removal) on one monotonic timeline to catch the ai-ticket millisecond window.
4. **Policy must be injectable before the first surface mounts**, i.e. inside `installFt` (`kernel.ts:266`), driven by a `window.__FLUX_TEST_KERNEL_POLICY__` global set via `bridge.addInitScript` / launcher injection — the same channel used for `__FLUX_TEST_CAPTURE_MUTATIONS__` (kernel.ts:315-319) and `__FLUX_CLIPBOARD_STATE__` (launcher.ts:303). Spec-level export alone (ignoreConsoleErrors precedent) is too late for page-boot coverage, so BOTH exist: launcher/init-script global (runner-set) and spec export override.

## Phase 1 — Policy plumbing: mode flag, spec export, kernel install point

Targets: `packages/flux-test-driver/src/kernel.ts`, `packages/flux-test-driver/src/types.ts`, `packages/flux-test-driver/src/ft.ts`, `packages/flux-test-server/src/spec-loader.ts`, `packages/flux-test-server/src/launcher.ts` (or runner injection site), `packages/flux-test-server/src/bridges.ts`
Skill: none

- [x] Decision: policy shape is `{ animationPolicy: 'auto' | 'finish-immediately', timerPolicy: 'native' | 'guarded' }`; default `{ auto, native }` = exact current behavior. Rationale: two independent axes because ai-ticket needs both but wms/doc-ocr failures needed only animation determinism; defaults keep every existing run bit-identical.
- [x] Add: `window.__FLUX_TEST_KERNEL_POLICY__` global read in `installFt()` (kernel.ts:266 install path, next to the `__FLUX_TEST_CAPTURE_MUTATIONS__` read at kernel.ts:315-319); runner/launcher sets it via the existing initScript channel before navigation.
- [x] Add: spec-level export `export const kernelTestPolicy = { animationPolicy: 'finish-immediately', timerPolicy: 'guarded' }` following the `ignoreConsoleErrors` wiring (spec-loader.ts:214-221), overriding/augmenting the launcher default at spec start (document precedence: spec export wins for its run).
- [x] Add: `ft.testMode` accessor (read-only view + per-run trace buffers) on the `FtGlobal` built by `buildFtGlobal` (ft.ts) so specs and diagnostics can query the active policy and read traces added in Phase 3.
- [x] Proof: driver/server unit tests — default run installs no shim (policy `auto/native`); spec export and launcher global each activate the mode; precedence spec-export > launcher global. Run: `pnpm --filter @nop-chaos/flux-test-driver test`, `pnpm --filter @nop-chaos/flux-test-server test`.

Exit Criteria:

- [x] Mode flag flows launcher → initScript → installFt → ft.testMode with unit-test proof; mode-off path provably installs nothing (regression safety).
- [x] No owner-doc update required beyond Phase 4 diagnostic-guide section.
- [x] docs/logs/ entry for the policy-shape decision.

## Phase 2 — animationPolicy 'finish-immediately'

Targets: `packages/flux-test-server/src/animation-finish-shim.ts` (new, mirrors clock-shim.ts pattern), `packages/flux-test-driver/src/kernel.ts`
Skill: none

- [x] Add: `buildAnimationFinishShimSource()` (server-side source builder like `buildClockShimSource`, clock-shim.ts:11) that, when armed at installFt time: (a) injects a scoped stylesheet — `animation-duration: 0s !important; transition-duration: 0s !important` under a `html[data-flux-test-anim='finish']` marker so visual specs NOT in the mode are untouched; (b) arms a MutationObserver that, for each newly added subtree, calls `element.getAnimations({ subtree: true }).forEach(a => { try { a.finish(); } catch { /* already finished */ } })` on the next microtask/animation frame, catching `finish()` on already-finished/zero-duration animations.
- [x] Add: the same scrub applied to `data-closed` attribute flips so exit transitions complete immediately and base-ui overlays unmount synchronously — this is the structural replacement for the doc-ocr zombie-mask MutationObserver guard (dialog.tsx:112-122, drawer.tsx:116-126, sheet.tsx:79-87) and the wms displacement pin (dialog.tsx:149).
- [x] Proof: (a) driver unit test — shim finishes a mounted animation (jsdom/headless: assert `getAnimations` scrub invoked / duration style present); (b) live proof — run `replication-doc-ocr-workbench` and `replication-wms-pda-receiving` specs WITH the mode's animation policy active on a build where ONLY the animation-equivalence candidate patches are temporarily neutralized (local revert, not committed) — i.e. dialog.tsx:149 `animationDuration:'0s'` + the data-closed pointer guards (dialog.tsx:112-122, drawer.tsx:116-126, sheet.tsx:79-87) — and confirm both still pass 2×; the dialog-host maxHeight clamp (dialog-host.tsx:319) is a LAYOUT fix with separate evidence and stays in place during this proof. The proof assertions MUST include overlay UNMOUNT (surface node removed from `__FLUX_SURFACE_TRACE__` / DOM query), not just visual final state; (c) zero-duration risk gate: if unmount hangs under zero-duration injection (transitionend/animationend suppressed), the shim fallback is to run the finish()-scrub on transitions BEFORE injecting zero-duration (so end events fire from the scrub), and if that still does not produce unmount, the data-closed pointer-guard patch is adjudicated NOT redundant and stays; record which branch fired in the log entry.
- [x] Constraint honored: no changes to click dispatch; the shim only mutates animation/transition timelines, never event synthesis; single-dispatch trusted click path (driver locator `ensureTrustedClickTarget`) untouched. Residual race named: with the mode on, an overlay can unmount EARLIER than before (immediate finish), so a trusted click may land on a just-removed node — mitigated by the existing driver click landing verify-retry (locator `ensureTrustedClickTarget` + landing re-verify, landed with 31afd99dd); Phase 2 live proof must include at least one interaction case exercising clicks right after a close (doc-ocr input-table-add covers this).
      Exit Criteria:

- [x] Under the mode, mounted dialog/drawer/sheet animations reach final state AND overlays actually unmount (no zombie `data-closed` backdrop, no displaced geometry) — live spec proof above with the unmount assertion; zero-duration risk branch (c) resolved and recorded.
- [x] `pnpm typecheck` + `pnpm build` + `pnpm lint` green for touched packages.
- [x] docs/logs/ entry with the equivalence-run evidence paths.

## Phase 3 — timerPolicy 'guarded' + surfaceRuntime open/close trace

Targets: `packages/flux-test-server/src/timer-guard-shim.ts` (new), `packages/flux-test-driver/src/kernel.ts` (trace exposure), `packages/flux-runtime/src/surface-runtime.ts` (trace hook, guarded so off-mode cost is a boolean check), `packages/flux-react/src/dialog-host.tsx` (overlay-unmount trace feed)
Skill: none

- [x] Add: `buildTimerGuardShimSource()` — wraps `setTimeout/setInterval` (attached through the `bridge.addInitScript` / `Page.addScriptToEvaluateOnNewDocument` channel, bridges.ts:96, so the wrap precedes all page timer captures — see Feasibility Limit 1) to: record `scheduledAt` (injected monotonic clock) vs `firedAt` per callback; coalesce callbacks whose fire is delayed past a burst threshold (default ≥1s beyond schedule) by executing them back-to-back with a coherent shared timestamp and reporting the batch (`{callbacks, scheduledAt, firedAt, driftMs}`) to the trace. Execution contract is **records-only plus batched execution as defined here**: every callback still runs exactly once, in original schedule order; coalescing changes only when the shared timestamp is presented and the trace entry shape. No callback is reordered across priority, dropped, or manually advanced (no virtual clock).
- [x] Add: surfaceRuntime trace — in `createManagedSurfaceRuntime` (surface-runtime.ts:132 open / :209 close / :238 closeTop), when the kernel policy is active (read from a module-level hook set by the test kernel, NOT a product config), append ordered events `{seq, kind: 'open'|'close'|'closeTop', surfaceId, surfaceKind, reason, t}` to `window.__FLUX_SURFACE_TRACE__`; dialog-host feeds overlay-unmount events (`data-closed` flip → node removal) onto the same timeline. Guard: single `if (traceHook)` branch; zero behavior change off-mode.
- [x] Proof: (a) unit — surface-runtime trace records open/close/closeTop in order with monotonic t, off-mode writes nothing (grep-level guard + test); timer-guard unit — burst coalescing math and no-callback-loss property; (b) live — rerun `replication-ai-ticket-console` WITH full mode and read `__FLUX_SURFACE_TRACE__` + burst log around case 8.
- [x] Proof (payoff analysis, feeds Phase 4): from the trace, determine whether the drawer+dialog double-vanish is (i) a genuine batched close driven by burst timers, (ii) an isTopmost/outside-press misfire in dialog-host during re-open, or (iii) overlay unmount raced with re-open. Record the conclusion in the plan's Closure Findings or a docs/bugs note.

Exit Criteria:

- [x] Trace + guard land with unit proof; off-mode surface-runtime behavior byte-identical (existing flux-runtime tests untouched and green: `pnpm --filter @nop-chaos/flux-runtime test`).
- [x] ai-ticket case 8 has a traced, named mechanism (from the live proof item) — this is the diagnosis deliverable even if the fix itself needs a successor item.
- [x] docs/logs/ entry with the trace conclusion.

## Phase 4 — Payoff gate: ai-ticket convergence + regression + migration adjudication

Targets: `tests/e2e/flux/replication-ai-ticket-console.flux-spec.ts`, `docs/references/e2e-test-diagnostic-guide.md`
Skill: none

- [x] Proof: enable the mode for `replication-ai-ticket-console` (spec export `kernelTestPolicy`) and rerun to convergence (≥2 consecutive green runs). "Fixed" means EITHER: (a) case 8 green under the mode with the animation/timer policies active, OR (b) spec still red but the Phase 3 trace identifies the precise root cause with a filed successor fix item (registered in Deferred or a new local work item) — the red may only remain open with a mechanism-level diagnosis, not the current black-box suspicion.
- [x] Fix: if (a), apply the minimal spec/fix the diagnosis demands (may include fixing the batched-close or isTopmost defect in dialog-host/surface-runtime under the mode's evidence); if the root cause is a product defect, the fix must pass with the mode ON and stay safe with the mode OFF.
- [x] Proof (regression): full existing suites unaffected with mode off — `pnpm --filter @nop-chaos/flux-test-server test`, `pnpm --filter @nop-chaos/flux-test-driver test`, `pnpm --filter @nop-chaos/flux-runtime test`, plus one existing visual/interaction spec spot-run (e.g. `replication-doc-ocr-workbench`, mode off) unchanged.
- [x] Add: `docs/references/e2e-test-diagnostic-guide.md` section — how to enable the mode (launcher global + spec export), what `ft.testMode` exposes, how to read the surface/timer traces.
- [x] Decision: migration adjudication output — evaluate removal feasibility of ONLY the animation-equivalence patches (dialog.tsx:149 `animationDuration` + data-closed pointer guards dialog.tsx:112-122 / drawer.tsx:116-126 / sheet.tsx:79-87) against Phase 2 equivalence evidence; record verdict in Deferred But Adjudicated (removal happens in a successor plan only after the mode is proven; patches stay until then). The dialog-host.tsx:319 maxHeight clamp is a LAYOUT fix with its own evidence and is explicitly carved OUT of this adjudication (it is evaluated only against its own layout overflow cases, independent of this mode). Default-on adoption likewise recorded as Deferred with its reopening event (mode proven on the replication-5 family + one visual suite).

Exit Criteria:

- [x] ai-ticket case 8 resolved per the (a)/(b) definition, with evidence in plan + log.
- [x] All `verify` keys executed: `node tools/plan-status.mjs --check` clean; `pnpm typecheck`; `pnpm build`; `pnpm lint`; test-scripts + affected-tests commands from Phases 1–4 with exit=0 pass lines in `## Verification`.
- [x] docs/logs/ updated; record-note evaluation done (bug note for ai-ticket root cause if (b); lesson candidate: "test-env workarounds belong in kernel mode, not product components").

## Closure Process

- Independent executor subagent executes phases and ticks checkboxes (not this drafter, not the coordinator's chat).
- Independent closure auditor subagent (≠ executor, ≠ drafter) appends `## Closure` receipts; coordinator commits via the accepted-plan delivery flow (`tools/commit-plan.mjs`).
- Working-tree discipline: never stage/commit `tests/e2e/artifacts/**` (generated); do not touch `flux-guide/**`, `.zcode/`, `packages/flux-test-server/.vitest/`, `packages/flux-renderers-basic/src/definitions/logic.ts`; debug probes under `_tmp/` only, cleaned before closure.

## Rollback

- Mode is additive and opt-in; defaults reproduce current behavior. Rollback = revert driver/server shim files + spec flag lines. Surface-runtime trace hook is a guarded no-op branch; revert restores byte-identical runtime. No data or product-path migration.

## Deferred But Adjudicated

### Removal of animation-equivalence patches (dialog.tsx:149/:112-122, drawer.tsx:116-126, sheet.tsx:79-87)

- Classification: `out-of-scope improvement`（successor-required）
- Why Not Blocking Closure: patches (commit 31afd99dd) are live and protecting production runs; removal requires the mode proven equivalent (Phase 2 unmount-asserting evidence) plus a default-on decision. Scope of this item is ONLY the animationDuration/data-closed-observer patches; the dialog-host.tsx:319 maxHeight clamp is a LAYOUT fix with separate evidence and is adjudicated separately against its own overflow cases — it does NOT gate on this mode and is not removed here.
- Successor Required: `yes` — reopening event: Phase 2 equivalence proof accepted AND mode default-on adjudicated.
- Execution verdict (2026-12-20, iso-b-executor): Phase 2 equivalence evidence LANDED — with the three patches temporarily neutralized, mode-on (`animationPolicy: 'finish-immediately'`) doc-ocr + wms ran green 2× each including overlay-unmount assertions and the post-close trusted-click case; the zero-duration risk gate resolved via branch (a) (unmount did NOT hang under zero-duration injection; finish()-scrub fallback not needed). Control run: patches neutralized + mode OFF failed doc-ocr at the post-close input-table-add click (row 4≠3) — the data-closed pointer-guard patch is load-bearing mode-off and structurally redundant under the mode. Verdict: removal is FEASIBLE once the mode goes default-on; patches stay until that successor adjudication.

### Kernel mode default-on adoption

- Classification: `optimization candidate`
- Why Not Blocking Closure: opt-in first keeps the 800-test regression surface at zero risk; default-on needs its own regression campaign.
- Successor Required: `yes` — reopening event: mode green on the replication-5 family + one visual suite across ≥2 runs each.

### Boot-phase animation flakes (pre-installFt animations)

- Classification: `watch-only residual`
- Why Not Blocking Closure: no observed failure in this family; scrubber covers all spec-interaction-time mounts (Feasibility Limit 2).
- Successor Required: `no` — reopen if a boot-phase animation flake is observed and registered.

### Full virtual timer clock (deterministic timer advancement)

- Classification: `watch-only residual`
- Why Not Blocking Closure: infeasible in-page (Feasibility Limit 1); burst-guard + coherent monotonic timestamps cover the diagnosed failure class.
- Successor Required: `no` — reopen only if burst-guard tracing proves timer ordering itself (not timestamps) is a failure cause.

## Execution

- Executor: iso-b-executor
- 2026-12-20：Phase 1 管道落地 — `kernel-policy.ts`（shape/每轴合并/spec-wins/`FLUX_TEST_KERNEL_POLICY` env 兜底/`buildRunnerKernelModeInjectionSource`），`animation-finish-shim.ts`，`timer-guard-shim.ts`，spec-loader `kernelTestPolicy` 提取（bundle 缓存同步）+ specEvaluateExpression spec-wins 合并，runner init-script + 立即 evaluate 注入（mode-off 整体跳过），driver `readKernelTestPolicy`/`ft.testMode`/installFt attach result。坑位记录：多 shim IIFE 串联必须 `;\n` join（否则前一 IIFE 返回值被当函数调用 → page evaluate TypeError）；`new Function` body 不传播 completion value（单测 harness 走函数作用域内 direct eval）。
- 2026-12-20：Phase 2 — shim 注入 `html[data-flux-test-anim='finish']` 作用域零时长 CSS + MutationObserver finish()-scrubber；等价门按裁决执行：仅中和三处 animation-equivalence 补丁（dialog/drawer/sheet，临时 revert 未提交），mode-on doc-ocr + wms 各 2× 全绿（含 `toHaveCount(0)` unmount 断言与 doc-ocr input-table-add 紧随 close 的点击用例）；风险门 **branch (a)**：零时长注入下 unmount 不挂起，scrub 兜底未启用；对照（补丁中和 + mode-off）doc-ocr 红，guard 补丁 mode-off 载重确认；补丁原样恢复。
- 2026-12-20：Phase 3 — timer guard（records-only + batched 执行、schedule-time seq tie-break 保序、trace 环 500）+ surface-runtime `traceSurfaceEvent`（`__FLUX_SURFACE_TRACE_HOOK__` 单布尔门）+ dialog-host overlay-unmount feed + mode observer `overlay-removed`；live 探针实证单时间线 `open → close → overlay-unmount → overlay-removed`（~70ms）与 timer-fire 逐条 scheduledAt/firedAt/driftMs；ai-ticket case 8 未复现（trace 机制就位，机制级归因无需启动）。
- 2026-12-20：Phase 4 — ai-ticket spec 加 `kernelTestPolicy` export（finish-immediately + guarded）+ case-8 失败即 dump 双 trace 的诊断契约；**连续 2× 绿**（4.7s / 3.9s）→ payoff 门按 (a) 收敛；mode-off 回归：flux-test-server 482 / flux-test-driver 163 / flux-runtime 1625 / flux-react 668 / playground 800/800 全绿 + doc-ocr/wms/ai-ticket spec spot-run 绿；诊断指南新增 § Kernel Deterministic Test Mode；dom-assertion 基线再注册（evaluate +2 本计划取证站点；realInput +1 归因并发 mall-sku-picker WIP）；runner.ts 保持 ≤700 行（injection source 移入 kernel-policy.ts）。
- 并发会话注记：执行窗口内出现他方会话 HMR/文件漂移导致的瞬时 TypeError 假红（23:15 前后 doc-ocr/wms）与 flux-test daemon 陈旧 dist 实例——按预案 `daemon stop` 后重跑恢复；flux-guide/\*\*、logic.ts、.zcode/、.vitest/ 零触碰；`_tmp/iso-b/` 已清理；未 stage/commit。

## Verification

- pass plan-status 20261220T1612-kernel-mode exit=0 payload=3868fa9e25915b32f1f32a1c284fa33b174b8ae0669aa545d73bdff5a6392fb5
- pass typecheck 20261220T1612-kernel-mode exit=0 payload=3868fa9e25915b32f1f32a1c284fa33b174b8ae0669aa545d73bdff5a6392fb5
- pass build 20261220T1612-kernel-mode exit=0 payload=3868fa9e25915b32f1f32a1c284fa33b174b8ae0669aa545d73bdff5a6392fb5
- pass lint 20261220T1612-kernel-mode exit=0 payload=3868fa9e25915b32f1f32a1c284fa33b174b8ae0669aa545d73bdff5a6392fb5
- pass test-scripts 20261220T1612-kernel-mode exit=0 payload=3868fa9e25915b32f1f32a1c284fa33b174b8ae0669aa545d73bdff5a6392fb5
- pass affected-tests 20261220T1612-kernel-mode exit=0 payload=3868fa9e25915b32f1f32a1c284fa33b174b8ae0669aa545d73bdff5a6392fb5
- pass flux-test-server-unit 20261220T1612-kernel-mode exit=0 payload=3868fa9e25915b32f1f32a1c284fa33b174b8ae0669aa545d73bdff5a6392fb5
- pass flux-test-driver-unit 20261220T1612-kernel-mode exit=0 payload=3868fa9e25915b32f1f32a1c284fa33b174b8ae0669aa545d73bdff5a6392fb5
- pass flux-runtime-unit 20261220T1612-kernel-mode exit=0 payload=3868fa9e25915b32f1f32a1c284fa33b174b8ae0669aa545d73bdff5a6392fb5
- pass flux-react-unit 20261220T1612-kernel-mode exit=0 payload=3868fa9e25915b32f1f32a1c284fa33b174b8ae0669aa545d73bdff5a6392fb5
- pass playground-unit 20261220T1612-kernel-mode exit=0 payload=3868fa9e25915b32f1f32a1c284fa33b174b8ae0669aa545d73bdff5a6392fb5
- pass e2e-doc-ocr-mode-on-patches-neutralized-run1 20261220T1612-kernel-mode exit=0
- pass e2e-doc-ocr-mode-on-patches-neutralized-run2 20261220T1612-kernel-mode exit=0
- pass e2e-wms-mode-on-patches-neutralized-run1 20261220T1612-kernel-mode exit=0
- pass e2e-wms-mode-on-patches-neutralized-run2 20261220T1612-kernel-mode exit=0
- pass e2e-ai-ticket-mode-on-run1 20261220T1612-kernel-mode exit=0
- pass e2e-ai-ticket-mode-on-run2 20261220T1612-kernel-mode exit=0
- pass e2e-doc-ocr-mode-off-regression 20261220T1612-kernel-mode exit=0
- pass e2e-wms-mode-off-regression 20261220T1612-kernel-mode exit=0
- payload 3868fa9e25915b32f1f32a1c284fa33b174b8ae0669aa545d73bdff5a6392fb5 base=f881c63578df1d671974e682ddc51c51e15091de paths=["packages/flux-react/src/dialog-host.tsx","packages/flux-runtime/src/surface-runtime.ts","packages/flux-runtime/src/surface-runtime-trace.test.ts","packages/flux-test-driver/src/ft.ts","packages/flux-test-driver/src/kernel.ts","packages/flux-test-driver/src/types.ts","packages/flux-test-driver/src/kernel-test-mode.test.ts","packages/flux-test-server/src/runner.ts","packages/flux-test-server/src/spec-loader.ts","packages/flux-test-server/src/kernel-policy.ts","packages/flux-test-server/src/kernel-policy.test.ts","packages/flux-test-server/src/animation-finish-shim.ts","packages/flux-test-server/src/animation-finish-shim.test.ts","packages/flux-test-server/src/timer-guard-shim.ts","packages/flux-test-server/src/timer-guard-shim.test.ts","tests/e2e/flux/replication-ai-ticket-console.flux-spec.ts","docs/plans/e2e-test-isolation/kernel-deterministic-test-mode-plan.md"]

## Closure

- dispatch audit #audit-iso-b-closure-20261221-9a3c41f7 to iso-b-auditor
- accepted #audit-iso-b-closure-20261221-9a3c41f7 ownership=whole-files payload=3868fa9e25915b32f1f32a1c284fa33b174b8ae0669aa545d73bdff5a6392fb5: Independent closure audit PASS (fresh context, live diff + self-run verification, 2026-12-21). Phase 2 equivalence branch (a) evidence accepted: zero-duration injection did not hang unmount; mode-on doc-ocr/wms 2× green with patches neutralized incl. overlay-unmount assertions and post-close trusted-click; control (neutralized + mode-off) failed doc-ocr, so the 31afd99dd data-closed guards are load-bearing mode-off and structurally redundant under the mode. Payoff gate: replication-ai-ticket-console with spec-export kernelTestPolicy (finish-immediately + guarded) green 2× by executor; auditor's own rerun sample #3 green (4.585s, exit 0) with case-8 SURFACE_TRACE/TIMER_BURSTS diagnostic contract present in the spec's failure path. Mode-off no-op verified by code read (runner injects only when the resolved policy is non-default; shim apply() is policy-gated; surface-runtime trace is a single `__FLUX_SURFACE_TRACE_HOOK__` guarded branch; ui patch files untouched in the working tree) plus unit tests ("default installs nothing", "writes nothing when the hook is off"). Auditor-rerun gates: plan-status --check exit 0 (only closure acceptance pending); flux-test-server 482 / flux-test-driver 163 / flux-runtime 1625(+1 skip) / test:scripts 387 / playground 800/800 all exit 0; style-system-ratchet exit 0; \_tmp/iso-b absent; scope clean — iso-b touched only its targets, remaining churn attributable to iso-a worktree-port work and concurrent style/logic sessions; dom-assertion re-registration (+2 evaluate ai-ticket probes; +1 realInput concurrent WIP) noted with rationale.

## Closure Findings

## Draft Review Record

- dispatch review #review-20261220-local-kernel-deterministic-test-mode-1-5e8f2a7c to iso-a-reviewer
- 2026-12-20：iteration 1，共识 changes-required #review-20261220-local-kernel-deterministic-test-mode-1-5e8f2a7c
- dispatch review #review-20261220-local-kernel-deterministic-test-mode-2-b4d9c1e6 to iso-a-reviewer
- 2026-12-20：iteration 2，共识 pass #review-20261220-local-kernel-deterministic-test-mode-2-b4d9c1e6
