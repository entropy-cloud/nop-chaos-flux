# Roadmaps

## Purpose

A roadmap is a milestone index and a work-item status surface — the planning layer between owner docs and plans. Format and rules: `docs/age-guides/roadmap-authoring.md`.

- a work item is done iff its checkbox is `[x]` (closure audit passed)
- current work-in-progress is read from active plans under `docs/plans/<roadmap-slug>/`, never from a field here
- candidate work that is not yet roadmap-worthy lives as an unchecked work item or a discussion note — this directory is not a parking lot

## Current Roadmaps

| Roadmap                                        | Scope                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `onboarding-roadmap.md`                        | first-session orientation work items                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `style-system-refactor-roadmap.md`             | whole-project style-system refactor: visual baselines, cascade/token contracts, existing UI/renderers/designers, and JSON+CSS replica simplification                                                                                                                                                                                                                                                                                                           |
| `control-contracts-roadmap.md`                 | control-system contract completion grounded in flux's existing design (2026-12-21 independent audit rewritten): doc-contract reconciliation (options/view-state/closeReason/pruning/precision/value-semantics), existing-code drift fixes (event dispatch/option mapping), metadata+a11y+doc-template governance, and human-gated domain-safety / live-data / merge-alias / enterprise-table adjudications                                                     |
| `state-management-kernel-roadmap.md`           | Flux state-management kernel refactor (WI1–WI13): contract freeze → zustand kernel adapter + ScopeView/ItemScope/Locals/DerivedCell unification (stage A, behavior-equivalent) → old zustand store retirement → optional signal kernel switch (stage B, gated)                                                                                                                                                                                                 |
| `state-management-kernel-followups-roadmap.md` | Follow-ups for the delivered state-management-kernel roadmap (7 WI): LocalCell production activation + semantic-assertion gap-fill, e2e residual ledger closeout, InlineForm FormRuntime normalization, flux-bundle xlang-debug unbundling + zustand peer removal, fork (useSyncExternalStoreWithSelector) retirement adjudication, alien-signals graph-track (signal-graph watch/computed edges + flux-slice live re-verification), final acceptance closeout |

When adding a roadmap, create `docs/plans/<slug>/` in the same change and add the row here.
