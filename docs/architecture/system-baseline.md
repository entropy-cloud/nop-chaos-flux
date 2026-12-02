# System Baseline

> Status: filled (M6 doc-mechanism alignment, 2026-12-01). Records the supported implementation baseline at the level that stays true between milestones; per-package detail belongs to the owner docs linked below.

## Baseline

- **Runtime shape**: client-side JSON-schema renderer. `JSON(schema) ──compile──► CompiledNode tree ──render──► React 19 elements`. See `docs/architecture/flux-core.md` for the compilation/scope/expression core.
- **Frontend stack**: React 19 + React Compiler enabled (bail sites only via the registered ledger, `scripts/baselines/react-compiler-bail-ledger.json`), TypeScript strict mode, Vite 8, pnpm workspace + turbo.
- **Backend stack**: none in the product packages. Hosts provide data via the renderer env fetcher/stream/socket contract (`docs/architecture/renderer-env.md`). The test infrastructure ships its own server (`packages/flux-test-server`), which is test tooling, not product backend.
- **State management**: Zustand vanilla stores outside React; React subscriptions go through `use-sync-external-store` (local fixed fork — see `packages/flux-react/src/use-sync-external-store-with-selector.ts`). No React-context stores for runtime data.
- **Data access**: declarative data sources compiled with the schema; runtime state machines own loading/refresh (no Suspense/useOptimistic data path).
- **Testing stack**: Vitest unit networks per package; e2e via the in-house flux engine (`tests/e2e/flux/*.flux-spec.ts` driven by `packages/flux-test-server`); script-gate tests under `scripts/__tests__` (`pnpm test:scripts`).
- **Build and package tools**: turbo task graph; per-package `tsconfig.build.json` with `dist/`-only output (no artifacts under `packages/*/src/`).
- **Deployment shape**: library packages consumed by host apps (`flux-bundle` for the prebuilt bundle path) + the playground dev app (`apps/playground`).
- **External integrations**: host-provided only — fetch/stream/WebSocket adapters implemented by the embedding application, plus optional debugger gateway connectivity (`packages/nop-debugger`).

## Stable Rules

- Dependency directions follow the package layers recorded in `docs/architecture/module-boundaries.md`; the runtime-layer contract details are owned by `docs/architecture/flux-runtime-module-boundaries.md`, the frontend baseline by `docs/architecture/frontend-baseline.md`.
- UI primitives come from `@nop-chaos/ui` (shadcn conventions); raw `<button>`/`<select>`/`<textarea>`/`<label>` in renderer JSX are gate-failed (`check:audit-ui-consistency-gaps`).
- Layout renderers emit marker classes only; widget renderers are self-styled (`docs/architecture/styling-system.md` Renderer Styling Contract).
- No BEM; `data-slot` + flux semantic markers + Tailwind visual classes (`docs/architecture/renderer-markers-and-selectors.md`).
- Known forbidden shortcuts are the design principles' rejection list (`docs/architecture/flux-design-principles.md`) — anti-patterns are adjudicated there, not per-feature.

## Update Rule

When the supported baseline changes, update this file in the same change (§8.2 mechanism-change/owner-doc discipline).
