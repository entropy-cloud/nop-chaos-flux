# flux Page/Dict Loading

> Status: active design doc
> Last Reviewed: 2026-12-21（WI1 选项契约对账：对照 live `use-dict-options.ts` 与 `input-choice-renderers.tsx` 修正 `env.loadDict` 缺失时的行为描述并补字典投影契约；2026-10-17 plan 622 A9 的共享加载去重核对仍成立）
> Owner: flux-core / flux-renderers-form
> Related: `renderer-runtime.md`, `flux-runtime-module-boundaries.md`

## Purpose

Define how flux loads remote schemas and dictionaries. flux is a frontend framework — it defines **interfaces and extension points** only. The application (playground, nop-chaos-next, future apps) provides concrete implementations: URL resolution, caching, and host-side policy such as the `hasRole` implementation.

## Design Principle

flux does **not** own loading strategy. It owns:

- `RendererEnv.loadDict?: (name, signal?) => Promise<DictBean>` — flat function
- `RendererEnv.loadPage?: (path, signal?) => Promise<SchemaInput>` — flat function
- `DictBean` interface — defines the return shape

The application owns:

- Which URL to call (GraphQL, REST, local JSON)
- Caching strategy (LRU, TTL, none)
- `hasRole` implementation and any host-side pre-render policy (for example nop-chaos-next `pageTransformers`, a host reference rather than a flux concept)

`xui:roles` role pruning is not a `loadPage` responsibility. Flux provides an opt-in compile-time `beforeCompile` plugin (`createXuiRolesPlugin`, plugin name `flux:xui-roles`) that the host must mount explicitly and feed `hasRole`; `loadPage` only resolves/fetches the schema by path. The fail-open/R3 adjudication and configured-`hasRole` boundary live in `docs/architecture/security-design-requirements.md`.

This replaces the earlier `FluxPageProvider` / `FluxDictProvider` provider-object interfaces and the flux-runtime-level caches + `@dict:` URL dispatch (Plan 451, now superseded).

## Contract: RendererEnv

```ts
export interface DictBean {
  name: string;
  label?: string;
  options: Array<{ label: string; value: string; code?: string; description?: string }>;
}

export interface RendererEnv extends ExpressionExecutionEnv {
  fetcher: ApiFetcher;
  notify: ( ... ) => void;
  // ... existing fields ...

  loadPage?: (path: string, signal?: AbortSignal) => Promise<SchemaInput>;
  loadDict?: (name: string, signal?: AbortSignal) => Promise<DictBean>;
  hasRole?(role: string): boolean;
  locale?: string;
}
```

All `env` properties are set once at application startup and never change during rendering.

## select `dict` Property

Select renderer supports a declarative `dict: "role"` property:

```json
{ "type": "select", "name": "role", "label": "Role", "dict": "role" }
```

When `dict` is set, the renderer calls `env.loadDict(dictName, signal?)` via `useRendererEnv()`, projects `DictBean.options` with the shared option-projection helper, and renders them. Loads are shared per (loadDict identity, dict name): N fields declaring the same `dict` coalesce into one in-flight call, and resolved option lists are cached per env (failures are not cached — the next mount retries). The `dict` property takes priority over `options` when both are present: with a non-empty `dict`, `options` and `groups` are ignored, including on load failure and when `env.loadDict` is absent.

Known limitation (live behavior, not a fallback): when `env.loadDict` is absent, `useDictOptions` logs a warning (`dict "<name>" requested but env.loadDict is not configured.`) and returns empty options with `loading: false`; because `dict` is still set (`hasDict = !!dictName`), the renderer keeps ignoring `props.props.options` and renders no options. This is recorded as explicit known-limitation behavior; do not describe it as falling back to `options`.

This replaces the earlier `@dict:` URL dispatch pattern (`source: { type: "source", api: { url: "@dict:role" } }`), which is no longer supported.

## Dictionary option projection (WI8 landed)

- **Unified `dict` binding contract**: `dict` is the unified dictionary binding for flat-option choice fields — `select`, `button-group-select`, `checkbox-group`, and `radio-group`. For every one of them, `dict > options` (a non-empty `dict` wins over inline `options`; anonymous `source` remains only the carrier form of `options`, per `docs/architecture/api-data-source.md` "Choice Options Consumption Contract"), and loading/error state comes from the dict state.
- **Coverage (WI8 landed)**: `select` (`input.tsx`) and `button-group-select` (`input-renderer-definitions-aux.ts`, `button-group-select-renderer.tsx`) already declared and consumed `dict`; WI8 added the `dict?: string` schema field, the `dict` prop slot, and `useDictOptions` consumption to `checkbox-group` and `radio-group`. All four flat-option fields now share `dict > options` and dict-first loading/error state.
- **Projection (WI8 landed)**: `DictBean.options` entries carry `label` / `value` and may carry `code` / `description` and other metadata. `useDictOptions` delegates to `projectChoiceOptions` in `packages/flux-core/src/option-projection.ts`, which preserves that metadata and applies the same standard `ChoiceOption` normalization (including `disabled` true-or-undefined and string-only `disabledTip`) as the literal `options` path. One option-consumption semantics holds across inline, `source`-carried, and `dict`-backed options.
- **Shared helper boundary**: the literal-options sanitizers (`sanitizeChoiceOptions` / `sanitizeChoiceGroups`) delegate to `projectChoiceOptions` / `projectChoiceGroups`; the `useDictOptions` path and the literal-options path therefore no longer maintain separate normalization rules.
- **Unchanged loading semantics**: shared loading/dedup/cache rules above stay as-is — coalescing and resolved caching are keyed by (`env.loadDict` identity, dict name), with per-consumer subscription counting; failed loads are never cached and retry on the next mount.

## Application Integration

Each application provides `loadDict` / `loadPage` implementations:

### Playground (mock)

Inline mock data, no caching:

```ts
loadDict: async (name) => ({
  name,
  options: MOCK_DICTS[name] ?? [],
});
```

### nop-chaos-next (production)

GraphQL + LRU/TTL cache (migration from the removed flux-runtime caches):

```ts
loadPage: (path, signal) => loadFluxPage(path, signal),  // wraps fetchFluxPage + LRU cache
loadDict: (name, signal) => loadFluxDict(name, signal),  // wraps DictProvider__getDict + TTL cache
```

## What flux Does NOT Do

- **No `@dict:` / `@page:` URL dispatch** in the request pipeline. The ajax executor calls `env.fetcher` directly.
- **No framework-level caches.** Caching is application policy.
- **No `transformPageJson` / `bindActions`.** Neither is a flux API. `loadPage` only resolves/fetches the schema by path. Host-side pre-render transforms (nop-chaos-next `pageTransformers` is a host reference, not a flux concept) may run inside the host `loadPage` implementation before returning. `xui:roles` pruning is not required to happen inside `loadPage`: flux provides the opt-in `beforeCompile` plugin `createXuiRolesPlugin` (plugin name `flux:xui-roles`, explicit mount + `hasRole`), and hosts may also apply their own transforms up front. Missing `hasRole` is allow-all/no-op (optional compile-time UI pruning not enabled), not security enforcement; see `docs/architecture/security-design-requirements.md` for the R3 adjudication and R1/R3 boundary.

## Rejected Alternatives

- **Provider-object interfaces (`FluxPageProvider` / `FluxDictProvider`)** — superseded. Flat functions (`loadDict` / `loadPage`) are simpler, match `env.fetcher` / `env.notify` style, and avoid an unnecessary indirection layer.
- **Framework-level caches in flux-runtime** — superseded. Caching strategy (LRU max, TTL, key) is application policy. Moving caches out of the framework gives each app control (playground: none; nop-chaos-next: LRU 50 + TTL 20s).
- **`@dict:` URL dispatch in request-runtime** — superseded. The select `dict` property is more explicit and doesn't require URL prefix parsing. The `@` prefix pattern remains available for application-level fetcher extensions if needed.
