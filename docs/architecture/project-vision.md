# Project Vision

> Status: filled (M6 doc-mechanism alignment, 2026-12-01). This is the stable attractor statement; milestone scope lives in `docs/requirements/` and `docs/backlog/`, sequencing in `docs/plans/`.

## Product Goal

`nop-chaos-flux` is a modern rewrite of the AMIS low-code renderer: authored pages are JSON schemas, compiled once into a typed node tree, and rendered by React 19. The JSON document is the single editing form; the compiled tree is the single runtime truth (see `docs/architecture/flux-design-principles.md` 原则 1/2).

## Primary Users

- Application teams authoring admin/console-style UIs through JSON schemas (directly or via designers built on this repo's designer cores).
- Renderer authors adding declarative component families under `packages/flux-renderers-*`.
- Tooling/debugging consumers (page/flow/report designers, nop-debugger) that read the compiled contract surfaces.

## Constraints That Must Stay True

- JSON round-trip fidelity: editing-form metadata (`xui:sid`, source positions, aliases) must survive edit→save→load cycles unchanged (`packages/page-designer-core/src/round-trip.ts`).
- Renderer contract honesty: renderer declarations are the single semantic envelope (`RendererDefinition` in core, `RendererBinding` in react); contracts are declared once and consumed through central views (see `docs/architecture/capability-contract-model.md`).
- Theme independence: CSS variables + stable marker classes; no React ThemeProvider (see `docs/architecture/theme-compatibility.md`).
- Layered package graph with acyclic dependencies (see `docs/architecture/module-boundaries.md` and `docs/architecture/flux-runtime-module-boundaries.md`).

## Explicit Non-Goals

- Server-side rendering / RSC execution model.
- A second schema dialect or a compatibility shim layer for legacy AMIS semantics.
- Replacing the JSON editing form with in-code authoring as the primary path.

Normative rationale and the standing rejection list live in `docs/architecture/flux-design-principles.md` (原则 + 拒绝清单); do not restate them here.

## Success Criteria (First Production Milestone)

- The e2e flux spec suite runs green on the in-house flux test engine (`packages/flux-test-server`), with registered transient attribution only.
- Repo gates (`pnpm typecheck` / `pnpm build` / `pnpm lint` / `pnpm test` / `pnpm check`) exit 0 with zero unregistered red.
- Designer round-trip fidelity holds on the curated replica page corpus.

## Required Human Decision Points

- Scope/rule changes to the design principles (including the rejection list).
- Package boundary moves that change public contracts (`docs/architecture/flux-runtime-module-boundaries.md` protected areas).
- Roadmap horizon-goal cut sign-offs (`docs/backlog/00-roadmap-authoring-guide.md` §Horizon Goals).

## Notes

- Keep this document stable and high level.
- Do not turn it into a backlog.
- Do not duplicate current milestone scope from `docs/requirements/product-scope.md`.
- Do not duplicate current app surfaces from `docs/design/app-overview.md`.
- Move implementation sequencing into `docs/plans/` or `docs/requirements/`.
