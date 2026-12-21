# Capability Contract Model

## Purpose

This document defines the shared contract model behind:

- host/domain capability manifests
- ordinary renderer property metadata
- ordinary renderer instance-targeted capability metadata

Use it when deciding:

- what should be shared between host manifests and renderer metadata
- whether namespace capabilities and component capabilities should use one runtime lookup path
- whether `FluxValueShape` should stay the common structural contract language
- whether a runtime validation library such as Zod should replace the shared contract IR

## Main Rule

Flux should unify the **contract language**, not necessarily the **runtime lookup mechanism**.

In practical terms:

- share structural shape language
- share method arg/result contract language
- keep host and renderer envelopes separate
- keep namespace and component runtime lookup separate

`RendererDefinition` should therefore become the single static discovery entry for one renderer `type`, while still carrying multiple distinct contract sub-envelopes.

Important rule:

- unify at the `RendererDefinition` entry level
- do not flatten all contracts into one host-shaped or one component-shaped envelope

## Problem

Flux currently has two capability families:

1. **host/domain capability contracts**
   - examples: `designer:addNode`, `spreadsheet:setCellValue`, `report-designer:preview`
   - runtime lookup: `ActionScope`
   - static envelope: `HostCapabilityProjectionManifest`

2. **component instance capability contracts**
   - examples: `component:submit`, `component:refresh`, `component:setValue`
   - runtime lookup: `ComponentHandleRegistry`
   - static envelope: currently ad hoc / sparse on `RendererDefinition`

These two families should not drift into unrelated type systems.

At the same time, they should not be forced into one runtime registry just because both expose methods.

## Shared Contract Layer

The shared structural contract IR is `FluxValueShape`.

Directionally:

```ts
type FluxValueShape =
  | { kind: 'string'; description?: string }
  | { kind: 'number'; description?: string }
  | { kind: 'boolean'; description?: string }
  | { kind: 'null'; description?: string }
  | { kind: 'literal'; value: string | number | boolean | null; description?: string }
  | { kind: 'record'; value: FluxValueShape; description?: string }
  | { kind: 'array'; item: FluxValueShape; description?: string }
  | {
      kind: 'object';
      fields: Record<string, FluxValueShape>;
      optional?: readonly string[];
      unknownKeys?: 'allow' | 'reject';
      description?: string;
    }
  | { kind: 'union'; anyOf: readonly FluxValueShape[]; description?: string }
  | { kind: 'unknown'; description?: string };
```

This is the platform-owned structural contract language used by compiler and tooling.

Important rule:

- `FluxValueShape` is a **serializable contract IR**
- it is not a renderer-local runtime validation object
- it is not host-exclusive

Object-field rule:

- `kind: 'object'` is open by default
- set `unknownKeys: 'reject'` when the published contract is a closed object and extra keys must fail validation
- host manifests and ordinary renderer metadata must not rely on package-local extra-key behavior; compiler and runtime validation should consume the same `FluxValueShape` semantics

Dictionary rule:

- use `kind: 'record'` when the contract is a string-keyed dictionary whose entries all share the same value shape
- prefer `record` over `object` when field names are data-driven identifiers such as node ids, column ids, or keyed host payload maps

## Shared Method Contract

Both host capabilities and component capabilities can share one method-contract shape.

Directionally:

```ts
interface CapabilityMethodContract {
  args?: FluxValueShape;
  result?: FluxValueShape;
  description?: string;
  deprecated?: boolean;
}
```

This shared method contract is used in different envelopes.

## RendererDefinition As Unified Static Entry

Type inference, authoring tooling, online editing, autocomplete, and diagnostics start from one place: the renderer definition for the current `type`. This is **landed** (M1a metamodel, plan 2026-11-22-mmr-m1a-metamodel-core-plan), not a direction.

That does **not** mean every renderer uses the same semantic envelope.

Landed shape (authoritative source: `packages/flux-core/src/types/renderer-definition-types.ts` — do not freeze a full copy here, anchor to the file):

```ts
interface RendererDefinition<S extends BaseSchema = BaseSchema> {
  type: S['type'];
  rendererClass?: RendererClass;
  rendererTraits?: readonly string[];
  componentCapabilityContracts?: readonly CapabilityContract[];
  injectedLocals?: Readonly<Record<string, SymbolInfo-like>>;
  unknownPropPolicy?: 'open' | 'closed';
  slots?: Readonly<Record<string, Slot>>;
  genericSlots?: Readonly<Partial<Record<GenericSchemaKey, Slot>>>;
  // ... validation / authoring / scope members — read the source file
}
```

Meaning:

- editor/tooling gets one lookup root per renderer `type`; the definition lives in core and knows nothing about React
- the React callable is bound separately in `RendererBinding { definition, component }` (`packages/flux-react-bindings/src/react-contracts.ts`, installed via `installBindings` in `renderer-binding.ts`) — exactly one layer knows React
- per-field prop contracts are declared inline on the slot entries (`Slot` with `contract`) and consumed through the central view `resolveRendererPropContracts(definition)` — the former two-channel prop-contract record was removed by RM-4 (plan 606); declaring a value-shape contract a second time no longer exists as a mechanism
- instance-targeted component capabilities ride on `componentCapabilityContracts` as the unified `Capability` shape (handle-type: `id` is the handle method name with `method` absent; namespace-type: `id` + `method`), type-level binding enforced by `CapabilityBinding<Methods, Declared>` instead of source-regex honesty checks
- host-specific contract remains nested in the host contract surfaces
- the tooling-facing derived authoring model is `ResolvedAuthoringContract` (next section)

Typical derived tooling model:

```ts
interface ResolvedAuthoringContract {
  rendererType: string;
  rendererClass: 'instance-renderer' | 'flux-owner-renderer' | 'domain-host-renderer';
  editableProps?: Record<string, RendererPropContract>;
  events?: Record<string, RendererEventContract>;
  componentCapabilityContracts?: readonly RendererCapabilityContract[];
  scopeExports?: Record<string, FluxValueShape>;
  hostProjection?: HostProjectionContract;
  hostActions?: Record<string, CapabilityMethodContract>;
  hostManifest?: HostCapabilityProjectionManifest;
}
```

This `ResolvedAuthoringContract` is a tooling-facing adapter model, not necessarily the persisted source contract.

Current code anchor:

- `packages/flux-core/src/types/renderer-authoring-contract.ts`

Normative distinction inside that adapter:

- `editableProps` = author-editable schema fields for this renderer type, not runtime-resolved `props.props`
- `events` = author-declarable event entry points for this renderer type
- `componentCapabilityContracts` = instance-targeted methods that tooling may surface for `component:<method>` authoring; runtime dispatch also uses the resolved target renderer definition to validate published args/result shapes when that metadata exists
- `scopeExports` = narrow readonly Flux-native exports such as owner summaries, not host projection
- `hostProjection` = readonly host/domain projection published only by `domain-host-renderer`
- `hostActions` = namespaced host/domain capability methods published only by `domain-host-renderer`
- `hostManifest` = the fully resolved host manifest for tools that need family, version, compatibility, or metadata in addition to the derived projection/actions view

Authoring/runtime split:

- `editableProps` describes authored schema input
- renderer `props` in runtime docs describes resolved runtime values passed to the mounted component
- these are related but not identical surfaces and must not be conflated by tooling

Current assembly order for `ResolvedAuthoringContract`:

1. start from `RendererDefinition.rendererClass` and `rendererTraits`
2. project ordinary renderer metadata from the `fields` inline contracts, `componentCapabilityContracts`, and `injectedLocals` shapes
3. if `hostContract` exists, resolve the default manifest and derive `hostProjection`, `hostActions`, and `hostManifest`
4. if `hostContract` does not exist, host-only fields stay absent

Default behavior:

- missing `rendererClass` defaults to `instance-renderer`
- missing ordinary renderer metadata fields default to empty maps/lists in the adapter layer
- host-only fields exist only for `domain-host-renderer`

## Value Contract Metadata (ValueContract)

`RendererDefinition.valueContract?: ValueContract` declares a renderer's **field value
semantics** as static, JSON-safe metadata (source:
`packages/flux-core/src/types/renderer-definition-types.ts`). It is deliberately separate
from two existing shape vocabularies:

- `ValueShape` / `FluxValueShape` is the structural prop contract IR consumed by compiler
  and tooling (`packages/flux-core/src/value-shape.ts`).
- `ValidationContributor.valueKind` (`'scalar' | 'array' | 'object'`) is the
  validation-level classification consumed by the compiler's validation collection.
- `RendererDefinition.valueContract` is the authored field value contract: what value
  kinds/cardinalities a renderer writes, which empty value applies in which mode, and
  whether it has a known normalization step.

`valueContract` is metadata only. It does not alter runtime read/write, clear, validation,
events, or schema props, and it does not add a third prop-shape channel.

| Field              | Type                                                            | Meaning                                                                                                                                                                                                |
| ------------------ | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `valueKind`        | `ValueSemanticKind \| readonly ValueSemanticKind[]`             | Minimal value semantics: `'scalar' \| 'array' \| 'range' \| 'file'`.                                                                                                                                   |
| `emptyValue`       | `readonly ValueEmptyRule[]`                                     | Ordered **first-match** empty-value rules. Each rule has an optional `when` context (`multiple?: boolean`, `valueMode?: string`) and a JSON-safe `value` token. A rule without `when` is the fallback. |
| `cardinality`      | `ValueCardinality`                                              | `'single' \| 'multiple' \| 'single-or-multiple' \| 'range'`.                                                                                                                                           |
| `modeFields?`      | `readonly ValueModeField[]`                                     | Schema props controlling the multi-value mode: `'multiple' \| 'valueMode'`.                                                                                                                            |
| `boundaryShape`    | `ValueBoundaryShape \| readonly ValueBoundaryShape[]`           | Descriptive boundary/serialization shape: `'scalar' \| 'object' \| 'array' \| 'delimited-string'`. Not an executable codec.                                                                            |
| `normalize?`       | `ValueContractNormalization`                                    | Optional descriptive descriptor for a normalization helper that already exists at runtime: `{ kind: 'range-swap' \| 'upload-value-mode'; uses?: readonly string[] }`.                                  |
| `valueAdaptation?` | `{ transformInAction?: boolean; transformOutAction?: boolean }` | Optional declaration that reuses the existing action vocabulary only.                                                                                                                                  |

`emptyValue` tokens are data, never executable or `undefined` literals:
`{ kind: 'undefined' }`, `{ kind: 'empty-array' }`, `{ kind: 'empty-string' }`, and
`{ kind: 'null' }`. Rules are evaluated in array order and the first matching rule wins,
so a mode-specific rule precedes its fallback. In particular, upload fields must model
`valueMode: 'array'` with `multiple: false` as a forced-array case, not as a scalar.

`normalize` describes real helpers; it is neither a runtime engine nor a new action:

- date-range: `range-swap` (`uses: ['valueFormat', 'utc']`) mirrors `normalizeRange`,
  which only swaps start/end so start ≤ end. Delimiter/rangeKind belong to the existing
  parse/format/join pipeline and are not part of this descriptor.
- input-file / input-image: `upload-value-mode` (`uses: ['multiple', 'valueMode']`) mirrors
  `normalizeUploadValue` / `resolveValueMode`.
- select: no `normalize` — there is no separate normalization helper to describe.

`valueAdaptation` only uses the existing `transformInAction` / `transformOutAction` action
names. Do not introduce `parse` or `serialize` fields (see
`docs/architecture/value-adaptation-and-detail-field.md`); none of the three first
families populate `valueAdaptation`.

First three families:

| Renderer family              | `valueKind`           | `emptyValue` (ordered)                                                                       | `cardinality`          | `modeFields`                | `boundaryShape`                 | `normalize`                                       |
| ---------------------------- | --------------------- | -------------------------------------------------------------------------------------------- | ---------------------- | --------------------------- | ------------------------------- | ------------------------------------------------- |
| `date-range`                 | `'range'`             | `undefined`                                                                                  | `'range'`              | —                           | `'delimited-string'`            | `range-swap` using `valueFormat`, `utc`           |
| `select`                     | `['scalar', 'array']` | `multiple: true` → `empty-array`; fallback `undefined`                                       | `'single-or-multiple'` | `['multiple']`              | `['scalar', 'array']`           | —                                                 |
| `input-file` / `input-image` | `'file'`              | `multiple: true` → `empty-array`; `valueMode: 'array'` → `empty-array`; fallback `undefined` | `'single-or-multiple'` | `['multiple', 'valueMode']` | `['scalar', 'object', 'array']` | `upload-value-mode` using `multiple`, `valueMode` |

The declarations live on each renderer's `RendererDefinition` (date-range in
`date-renderer-definitions.ts`, select in `input.tsx`, and input-file/input-image in
`input-file-renderer.tsx` / `input-image-renderer.tsx`) and are locked by focused
`value-contract-metadata.test.ts` tests plus the core `value-contract.test.ts` type pins.
Other renderer families may add the same metadata incrementally; they are not required to
adopt it in this slice.

## RendererDefinition Metadata Field Map

Author-facing metadata stays on the existing `RendererDefinition` fields; WI10 added only
`support` and `a11yPattern`. Do not add parallel `id` / `name` / `kind` / `platforms`
fields, and do not add an `inherits` author field.

| Proposal field        | `RendererDefinition` field | Meaning and source of truth                                                                                                                                                                                                                                                                                                                         |
| --------------------- | -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`                  | `type`                     | Existing renderer discriminator (`S['type']`); unchanged.                                                                                                                                                                                                                                                                                           |
| `name`                | `displayName`              | Existing optional discovery label; required non-empty by the metadata integrity gate.                                                                                                                                                                                                                                                               |
| `kind`                | `category`                 | Existing optional discovery group; required non-empty by the metadata integrity gate. Existing values keep their case/spelling; new canonical values added by WI10 are `designer`, `report-designer`, `spreadsheet`, `word-editor`, `3d`.                                                                                                           |
| `valueKind`           | `validation.valueKind`     | Existing validation classification (`'scalar' \| 'array' \| 'object'`); not a new field. `valueContract.valueKind` remains the orthogonal authored field-value semantics above.                                                                                                                                                                     |
| `platforms` / support | `support`                  | New optional `RendererSupportContract`; the single field for platform support.                                                                                                                                                                                                                                                                      |
| `a11yPattern`         | `a11yPattern`              | New optional non-empty static accessibility-pattern identifier.                                                                                                                                                                                                                                                                                     |
| `inherits`            | no author field (derived)  | Inheritance is derived, not authored: TypeScript schema base interfaces (`BoundFieldSchemaBase` and concrete schemas) plus shared slot bundles (for example `packages/flux-renderers-form/src/field-utils/field-reading.tsx`) and their documentation. Tooling may compute a read-only derived view; it must not become a fifth source declaration. |

`RendererSupportContract` (source: `packages/flux-core/src/types/renderer-definition-types.ts`):

- `platforms: readonly ('web' | 'mobile')[]` — required and non-empty; lists only the
  platforms the renderer supports.
- `levels?: Partial<Record<RendererPlatform, RendererSupportLevel>>` — keys must be a
  subset of `platforms`; values are `'full' | 'adapted' | 'readonly' | 'unsupported'`.
  An omitted level means `'full'`. `'unsupported'` exists only as an explicit level;
  the preferred way to say a platform is unsupported is to leave it out of `platforms`.
- `a11yPattern?: string` — optional static pattern identifier; when present it must be a
  non-empty string.

Both fields are static, declaration-only metadata: they do not gate registration or alter
runtime rendering, schema, validation, or events.

Coverage on 2026-12-21 (built registry, 169 unique types): `displayName` 169/169
(33 added), `category` 169/169 (37 added — the same 33 plus `designer-page`,
`report-designer-page`, `spreadsheet-page`, `word-editor-page`), duplicate types 0,
invalid `support` 0, invalid `a11yPattern` 0. `support`/`a11yPattern` are optional and
currently populated 0/169; per-family semantic values are deferred to WI11 and
subsequent metadata work rather than bulk-filled here.

### Metadata integrity gate wiring

- `check:renderer-definition-fields-only` and `check:finite-prop-contracts` run through
  the `package.json` `lint` chain (`pnpm lint`), not through `pnpm check`. They remain
  distinct checks and are not duplicated by the new gate.
- Scanner id `find-non-retained-renderer-references`
  (`scripts/audit/find-non-retained-renderer-references.mjs`) is gated by
  `check:scanner-baselines` (`scripts/check-scanner-baselines.mjs` numeric baseline
  registry) inside `pnpm check`; the standalone
  `check:audit-non-retained-renderer-references` script is not called directly by the
  aggregate.
- `check:renderer-definition-metadata` (source mode,
  `node scripts/check-renderer-definition-metadata.mjs`) runs in the `pnpm check` chain
  after `pnpm check:widget-vocabulary` and before `pnpm test:scripts`. It parses only the
  `REGISTER_PACKAGES` + `GUIDE_EXTRA_PACKAGES` sources from
  `flux-guide/scripts/shared.mjs` (21 unique packages / 22 registrations) with the root
  `typescript` AST and needs no `dist/`, so it works in the fresh-checkout CI `check`
  job, which has no build step. It fails on duplicates, missing/empty
  `displayName`/`category`, uncertain non-literal metadata, invalid
  `support`/`a11yPattern`, or zero definitions.
- `check:renderer-definition-metadata:registry` is the authoritative post-build recheck:
  it runs the same script with `--registry` under the flux-guide css/env loaders, calls
  `loadRegisteredDefinitions()`, validates the same rules against the built registry,
  and diffs the source-discovered and registry type sets (set and order must match). It
  is not part of `pnpm check`; it needs the transitive workspace-dependency closure of
  the 21 registered packages built first.

## Envelope Split

### Host Manifest Envelope

Host/domain boundaries need a richer envelope.

Directionally:

```ts
interface HostCapabilityProjectionManifest {
  family: string;
  version: string;
  projection: HostProjectionContract;
  capabilities: {
    namespace: string;
    methods: Record<string, CapabilityMethodContract>;
  };
  compatibility?: HostManifestCompatibility;
  metadata?: HostManifestMetadata;
}
```

Host manifest needs extra concepts that ordinary renderers do not:

- `family`
- `version`
- readonly `projection`
- capability publication attribution
- compile-time host boundary validation

### Renderer Metadata Envelope

Ordinary renderers need a different envelope.

Landed shape (RM-4 + M1a): the prop contract travels inside the renderer's slot declarations, and the authoring view over those contracts is the central resolver `resolveRendererPropContracts(definition)` — not a definition field. The definition carries no `component` (the React binding layer is `RendererBinding`, installed via `installBindings`). Read the source: `packages/flux-core/src/types/renderer-definition-types.ts` (M1a merged `RendererDefinition`) and `packages/flux-core/src/renderer-prop-contracts.ts`.

```ts
interface RendererPropContract {
  shape: FluxValueShape;
  displayName: string;
  description?: string;
  editorType?: string;
  defaultValue?: unknown;
}

interface RendererCapabilityContract extends CapabilityMethodContract {
  handle: string;
  displayName: string;
}
```

Renderer metadata needs concepts that host manifest does not:

- author-facing display names for inspector/palette tooling
- schema-semantics metadata such as value shape, defaults, and validation-facing constraints
- optional editor UI hints (`editorType`) for tooling/debugger use, but these should not be the primary architecture path for designer property editing
- default schema values
- layout or builder metadata

Current enforcement boundary:

- compile-time consumes `componentCapabilityContracts` when a `component:<method>` action targets a unique statically-known `componentId` whose renderer definition is present in the same schema/registry; duplicate ids remain warning-only because they still lack stable target-binding metadata (`componentName` targeting was removed and is rejected with `invalid-action-shape`)
- runtime dispatch consumes `componentCapabilityContracts` when a resolved component handle's `type` matches a registered renderer definition, rejecting payloads/results that drift from the published contract

Important rule:

- ordinary renderer metadata should **not** be wrapped in host-family/version/projection manifest envelope
- use one canonical field name set on `RendererDefinition`; avoid aliasing `capabilityContracts` and `componentCapabilityContracts`
- the method names published in `componentCapabilityContracts` (e.g. `clear`/`reset`/`focus`/`open`/`close`/`toggle`) must follow the unified vocabulary in `docs/references/component-handle-vocabulary.md` (X1 baseline)

## Runtime Lookup Split

The static contract model is shared, but runtime lookup remains split.

### Namespace Capabilities

- runtime owner: `ActionScope`
- examples: `designer:addNode`, `demo:open`
- lookup basis: lexical namespace visibility

### Component Capabilities

- runtime owner: `ComponentHandleRegistry`
- examples: `component:submit`, `component:refresh`
- lookup basis: instance target (`componentId`, `cid`)

Important rule:

- do not collapse these into one runtime registry just because both expose methods

Why:

- namespace capability is lexical and family-oriented
- component capability is instance-targeted and registry-oriented
- host manifest also carries readonly projection and versioning concerns that component handles do not need

## Renderer Classification

Do not classify renderers mainly by visual complexity such as "ordinary control" versus "complex designer".

The normative classifier is ownership/publication boundary.

### Class 1: `instance-renderer`

Criteria:

- does not create a new Flux semantic owner runtime
- does not publish readonly host projection
- does not define `hostContract`
- may expose no capabilities or only very small instance-local methods

Representative example:

- `button`

### Class 2: `flux-owner-renderer`

Criteria:

- does not define `hostContract`
- owns Flux-native semantic or interaction state
- may publish local Flux-facing summaries such as `statusPath`, `$form`, `$crud`, or other narrow scope exports
- may expose instance-targeted capabilities through `ComponentHandleRegistry`
- remains inside Flux-native runtime semantics rather than becoming a versioned host family

Representative examples:

- `form`
- `table`
- `crud`

Typical traits:

- `semantic-owner`
- `interaction-owner`
- `composite`

### Class 3: `domain-host-renderer`

Criteria:

- defines `hostContract`
- publishes readonly host projection to inner schema
- publishes namespaced host capabilities to inner schema
- owns bridge/session/subscription lifecycle for a domain runtime
- deserves family/version/publication-boundary semantics and compiler validation

Important clarification:

- `domain-host-renderer` does not imply whole-subtree capability visibility by default
- actual host capability visibility still depends on manifest publication attribution and explicit render boundaries

Representative examples:

- `designer-page`
- `report-designer-page`
- `spreadsheet-page`
- `word-editor-page`

Typical traits:

- `workbench-shell`
- `builder-facing`

Important rule:

- capabilities are traits that help tooling and authoring
- capabilities alone are not enough to erase ownership/publication class distinctions

## Why Not Use One Unified Runtime Registry

At first glance, it may seem attractive to let `ComponentHandleRegistry` resolve everything.

That is not the recommended baseline.

Problems with one-registry-for-all design:

1. it blurs lexical namespace lookup and instance targeting into one ambiguous model
2. it weakens the mental model of host-family publication boundaries
3. it makes imported namespaces look like fake component instances
4. it pushes host family/version/projection semantics into an instance registry that does not own those concepts

If a higher-level abstraction is needed, it should be a façade over both systems, not a replacement for both.

Directionally:

```ts
interface CapabilityResolver {
  resolveNamespace(namespace: string): ActionNamespaceProvider | undefined;
  resolveComponent(target: ComponentTarget): ComponentHandle | undefined;
}
```

This is acceptable as a runtime orchestration façade.
It is not a reason to delete `ActionScope` or `ComponentHandleRegistry` as separate owner-level mechanisms.

## Zod And Runtime Validation Libraries

`FluxValueShape` should remain the platform-owned structural contract IR.

Do not replace it with Zod as the core contract language.

Why:

- `FluxValueShape` is serializable and tool-friendly
- compiler diagnostics and static validation need a data IR, not executable runtime schema objects
- host manifests and renderer metadata should remain library-agnostic platform contracts
- Zod is strongest as runtime parsing/guard logic, not as the platform's canonical exchange format

Recommended position for Zod:

- optional adapter from `FluxValueShape` to Zod
- optional host-internal/runtime-side validation helper
- optional editor-side runtime validation helper
- not the normative contract model in `flux-core`

Current implementation note:

- runtime schema libraries such as Zod are still optional adapter/runtime-guard territory only; they are not part of `RendererDefinition`, `ResolvedAuthoringContract`, or the shared manifest/renderer contract path

Directionally:

```ts
function fluxShapeToZod(shape: FluxValueShape): ZodTypeAny;
function zodToFluxShape(schema: ZodTypeAny): FluxValueShape;
```

That adapter is optional convenience, not the core architecture baseline.

## Design Rules

1. `FluxValueShape` is the shared structural contract language.
2. `CapabilityMethodContract` is the shared method signature model.
3. Host manifests keep their own envelope with family/version/projection semantics.
4. Ordinary renderer metadata keeps its own envelope on `RendererDefinition`.
5. `RendererDefinition` is the unified static entry point, not a flattened universal envelope.
6. Renderers should be classified by ownership/publication boundary (`instance-renderer`, `flux-owner-renderer`, `domain-host-renderer`) rather than by vague visual complexity.
7. `ActionScope` and `ComponentHandleRegistry` remain separate runtime lookup mechanisms.
8. Zod-like libraries may be adapters or runtime guards, not the core contract IR.

## Related Documents

- `docs/architecture/capability-projection-manifest.md`
- `docs/architecture/action-scope-and-imports.md`
- `docs/architecture/renderer-runtime.md`
- `docs/architecture/schema-file-validator.md`
