# arm5 Independent Closure Audit

- **Date**: 2026-12-03
- **Auditor**: independent fresh session, READ-ONLY (no files edited; only verification commands run)
- **Target**: `docs/backlog/audit-remediation-r5-roadmap.md` · `docs/audits/arm5-index.md` · 11 MA 审计报告 + 2 个对抗审计轮次目录 · arm4 收口链 · R1–R7b 修复批次
- **Verdict**: **`pass-with-minors`**（0 Blocker；4 项 bookkeeping minors，全部纳入 MG 收口）

## Per-item results

**1. Roadmap closure integrity — PASS**

- All 11 MA reports exist and are substantive (100–1067 lines each; MA2.1 / MA2.2 are summaries backed by their round directories).
- `docs/analysis/2026-12-03-arm5-open-audit-core/round-01..05.md` — round-05 contains explicit negative-proof spot-checks and terminates per stop rule (zero-new). `docs/analysis/2026-12-03-arm5-open-audit-platform/round-01..04.md` — round-04 explicitly states "Zero new high-value issues found; iteration terminated per stop rule" with positive verification.
- arm4: `docs/audits/2026-12-02-arm4-closure-audit.md` Round-3 verdict `pass-with-minors` (0 Blockers) with BLK-1/BLK-5 re-verification evidence; arm4 roadmap MV/MG both `done`; arm4-index contains all 32 unique P2/P3 IDs (programmatic count confirmed).
- MR0.2 report exists (`docs/audits/2026-12-03-arm5-MR0.2-static-gates-remediation.md`); MR1.0 expanded R1–R7b all present as `done` rows with per-batch test counts.

**2. P0 closure (8/8) — PASS**

- All 8 fixes verified in live source: kanban `resizeStartRef.latestWidth` committed on pointerup (`use-kanban-column-resize.ts:29-89`); AI `resolveMessageIndexById` wired at 3+ call sites (`tool-execution.ts:27,109,173`); `serializeHastNodes` recursive (`syntax-highlight.ts:72,82`); `FORBIDDEN_POINTER_SEGMENTS` (`tree-patch.ts:33,45`); `DANGEROUS_MEMBER_KEYS` full-path sandboxing (4 hits in `static-eval.ts`); diff-view side-alignment; spreadsheet formula-clearing + memoization artifacts present.
- Regression tests exist for all 8 (`abort-send-index-race.test.ts`, `use-kanban-column-resize.test.ts`, `formula-dispatch-recalc.test.ts`, `tree-patch.test.ts`, `schema-integration.test.tsx`, `syntax-highlight.test.ts`, `diff-view-renderer.test.tsx`, evaluator/formula-compiler tests).
- Spot runs all green: kanban resize 21/21; AI engine race 2/2; diff-view syntax-highlight 5/5.

**3. P1 batches R1–R7b — PASS (2 of 3 spot-claims re-run)**

- flux-runtime: **1601 passed / 1 skipped**（claim: 1601）— verified.
- flux-test-server: **334 passed / 334**（claim: 334+）— verified.
- flow-designer-core 236 claim not independently re-run（task permitted trusting 1 of 3; the coordinator's own run logs record 236 green + the R6a agent report）.

**4. MV evidence — PASS**
Re-run by auditor, final state: `check:duplicates-baseline` exit 0 (**571 clones ≤ 573 registered**), `check:oversized-code-files` exit 0, `check:knip-baseline` exit 0, `check:console-baseline` exit 0, `check:audit-ui-consistency-gaps` exit 0 ("No new unregistered"), `check:jsdom-pragma-whitelist` exit 0, `check:deps-baseline` exit 0.

- `check:scanner-baselines` remains red — attribution note present in roadmap MV row（stash-diff arm5 自身净 -4/-0/-4，残红为并行落库债，「在飞-转交」），consistent with matrix §3B and consensus R1-Major-2.
- Transient finding: mid-audit, knip and ui-consistency failed on 3 unregistered unused exports + 2 raw buttons in `picker-tags.tsx` — residue from the parallel duplicates/oversized extraction agent. During the audit those were remediated（exports de-exported; the pre-adjudicated `picker-renderer.tsx` count=2 exemption entry relocated to `picker-tags.tsx` with documented migration note — verified legitimate at `scripts/audit/ui-consistency-raw-control-exemptions.mjs:57-63`). Re-verified both gates green afterwards.

**5. arm5-index integrity — PASS (with one arithmetic minor)**

- P0 区: 8 IDs, all `closed` with fix notes. P1 区: all 9 batches map declared ranges; declared P1 total = 95 ✓（union cross-check found exactly one out-of-range P1 ID, `P1-MA1.5-003`, which is a cross-report reference in MA1.3's positive-verification section, not a missed finding）. Deferred 区 ranges cover every per-report P2/P3 count — union grep confirms no missing IDs.

**6. Honesty checks — PASS**

- (a) `nthBox` scrollIntoView (`scripts/__tests__/lib/legacy-e2e-browser.ts:202-214`): genuine harness robustness fix — explicit comment explains the 800×600 viewport clipping root cause and real-user parity rationale; mechanism (scroll into center before measuring box) mirrors real user behavior; no assertion weakened.
- (b) Scripts tests spot-run: `check-oversized-code-files.test.ts` 1/1 + `e2e-legacy-xlang-debug.harness.test.ts` **5/5 green**（full-chain breakpoint→resume ran against a real browser）— matches the reported "5/5 绿".

**7. Scope discipline — PASS**

- `scanner-baselines.json` is `M`（pre-existing per §3B）; `host-projection-scope.test.ts` is `M`（explicitly §3B parallel in-flight WIP）; `styling-system.md`、`flux-test-backend-design.md` also M per §3B list. All M statuses consistent with pre-arm5/parallel attribution; no evidence of arm5 batches touching protected files.

## Blocking items

None.

## Non-blocking minors（全部已在 MG 收口）

1. **arm5-index header arithmetic**: header totals corrected to P0×8 / P1×95 / P2×70 / P3×26（sum 199）per auditor's union range audit.
2. **MV row cited this file before it existed** — backfilled by this document.
3. MA1.3 report references `P1-MA1.5-003`（gateway Origin validation）outside MA1.5's P1 numbering scheme — label slip noted in arm5-index, no content change.
4. picker-tags gate residue episode（mid-audit appearance + remediation）— documented above and in `docs/logs/2026/12-03.md`; lesson recorded as `docs/lessons/25-*.md`.
