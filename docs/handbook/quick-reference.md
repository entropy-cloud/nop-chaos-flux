# Quick Reference

> Last Reviewed: 2026-11-05 (deep-audit round §F-C sync — full claim set re-verified against live source: `packages/flux-core/src/types/{renderer-core,runtime,scope,schema}.ts`, `packages/flux-react/src/hooks.ts`; see `docs/analysis/2026-11-05-full-repo-deep-audit.md`)

Single-file compressed reference for the types, hooks, and APIs most frequently needed
when writing renderer components. Reading this file replaces reading 10+ source files
(`renderer-core.ts`, `runtime.ts`, `schema.ts`, `actions.ts`, `hooks.ts`, etc.).

This is not the architecture source of truth — it is a lookup table.
Code source of truth: `packages/flux-core/src/types/`, `packages/flux-react/src/`.

---

## Package Directory Map

| Directory                                            | npm name                                | Layer |
| ---------------------------------------------------- | --------------------------------------- | ----- |
| flux-core                                            | @nop-chaos/flux-core                    | 1     |
| flux-formula                                         | @nop-chaos/flux-formula                 | 2     |
| flux-compiler                                        | @nop-chaos/flux-compiler                | 3     |
| flux-action-core                                     | @nop-chaos/flux-action-core             | 4     |
| flux-runtime                                         | @nop-chaos/flux-runtime                 | 5     |
| flux-react                                           | @nop-chaos/flux-react                   | 6     |
| flux-renderers-basic                                 | @nop-chaos/flux-renderers-basic         | 7     |
| flux-renderers-form                                  | @nop-chaos/flux-renderers-form          | 7     |
| flux-renderers-form-advanced                         | @nop-chaos/flux-renderers-form-advanced | 7     |
| flux-renderers-data                                  | @nop-chaos/flux-renderers-data          | 7     |
| flux-renderers-mobile                                | @nop-chaos/flux-renderers-mobile        | 7     |
| flux-renderers-content                               | @nop-chaos/flux-renderers-content       | 7     |
| flux-renderers-layout                                | @nop-chaos/flux-renderers-layout        | 7     |
| flux-renderers-ai                                    | @nop-chaos/flux-renderers-ai            | 7     |
| flux-renderers-graph                                 | @nop-chaos/flux-renderers-graph         | 7     |
| flux-renderers-scheduling                            | @nop-chaos/flux-renderers-scheduling    | 7     |
| flux-renderers-industrial                            | @nop-chaos/flux-renderers-industrial    | 7     |
| ui                                                   | @nop-chaos/ui                           | 7     |
| flux-code-editor                                     | @nop-chaos/flux-code-editor             | 7     |
| flux-i18n                                            | @nop-chaos/flux-i18n                    | 7     |
| nop-debugger                                         | @nop-chaos/nop-debugger                 | 7     |
| flux-bundle (dir) / @nop-chaos/flux (published name) | @nop-chaos/flux                         | 8     |
| flow-designer-core                                   | @nop-chaos/flow-designer-core           | 5     |
| flow-designer-renderers                              | @nop-chaos/flow-designer-renderers      | 7     |
| spreadsheet-core                                     | @nop-chaos/spreadsheet-core             | 5     |
| spreadsheet-renderers                                | @nop-chaos/spreadsheet-renderers        | 7     |
| word-editor-core                                     | @nop-chaos/word-editor-core             | 5     |
| word-editor-renderers                                | @nop-chaos/word-editor-renderers        | 7     |
| report-designer-core                                 | @nop-chaos/report-designer-core         | 5     |
| report-designer-renderers                            | @nop-chaos/report-designer-renderers    | 7     |
| tailwind-preset                                      | @nop-chaos/tailwind-preset              | -     |
| theme-tokens                                         | @nop-chaos/theme-tokens                 | -     |

Renderer packages use `flux-renderers-{feature}` naming (e.g. `flux-renderers-basic`, `flux-renderers-form`); only designer/editor packages follow `{feature}-core` / `{feature}-renderers`.

---

## Project Conventions

- Test files: `*.test.ts` / `*.test.tsx` (NOT `.spec.tsx`)
- Build tool: Vite 8 (NOT webpack/rollup)
- Package manager: pnpm workspace
- CSS: Tailwind v4 CSS-based config in `apps/playground/src/styles.css`
- No `tailwind.config.js`, no `postcss.config.js`, no `.eslintrc` file
- Testing: Vitest (NOT Jest)
- State management: Zustand vanilla stores
- Type strict mode: enabled
- ESM: `"type": "module"` in all packages
- Styling: use `cn()` from `@nop-chaos/ui`, `data-slot` markers, no BEM
- Components: always use `@nop-chaos/ui` components, never raw HTML

---

## Styling Quick Facts (post-terminal audit D8)

Authoritative owner docs: `docs/architecture/styling-system.md` (layers/tokens/skins) · `docs/architecture/theme-compatibility.md` (host theming contract) · tutorial: `../../flux-guide/theming-and-skins-tutorial.md` · "样式没生效" decision tree: `docs/references/style-troubleshooting.md`.

- **Schema style fields**: `className` (renderer root) · `frameClassName` (FieldFrame wrapper) · per-slot props (`bodyClassName`, `headerClassName`, `footerClassName`, `toolbarClassName`, `actionsClassName`, `titleClassName`, `contentClassName`) · `classAliases` (compile-time expansion). Mapping table: `docs/architecture/container-spacing-design.md`.
- **Cascade layers** (single source `packages/theme-tokens/src/layers.css`): `base < components < skin < utilities` — layer order beats selector specificity; schema utilities are the top author surface. Renderer inline literal styles beat every stylesheet rule (override via exposed `--nop-*` variables only).
- **Spacing**: `stack-*` / `hstack-*` alias ladder (Tailwind utility classes; hosts obtain them from their own compiled Tailwind input — they are plain utilities, not a package export).
- **Density**: override `--control-*` / `--field-*` / `--table-row-height` on a non-global scope. No `data-density` host API.
- **Markers**: root `nop-<type>` + `[data-renderer]` + `[data-cid]`; regions `data-slot`; states `data-*`/`aria-*`.
- **Themes**: `data-theme` + `data-mode` attributes; dark trigger is `[data-mode="dark"]` only.

---

## RendererComponentProps — Every renderer receives this

```ts
interface RendererComponentProps<S = BaseSchema, P = RendererResolvedProps<S>> {
  id: string;
  path: SchemaPath; // dot-separated: "form.fields[0]"
  // M3 (plan 2026-11-27-mmr-m3): the former `schema: S` raw-schema member is
  // DELETED from the public contract. Read the compiled artifact via
  // `props.templateNode` (`templateNode.schema` is the compile-artifact-
  // internal canonical copy); verbatim-captured values (e.g. echarts `events`)
  // arrive through `props.props`.
  templateNode: TemplateNode<S>; // compiled template node (`kind: 'render'` discriminant, M2)
  node: NodeInstance<S>; // runtime instance
  props: Readonly<P>; // RESOLVED schema-driven values
  meta: ResolvedNodeMeta; // RESOLVED meta state
  regions: Readonly<Record<string, RenderRegionHandle>>; // precompiled child regions
  events: Readonly<Record<string, RendererEventHandler | undefined>>; // event handlers from schema (key present, handler optional)
  reactions: Readonly<Record<string, ReactionHandle>>; // kind: 'reaction' field handles
  helpers: RendererHelpers; // render, evaluate, dispatch, createScope
}
```

`SlotKind`（顶层 7 值，M1a 收口）= `'prop' | 'meta' | 'region' | 'event' | 'reaction' | 'schema-def' | 'raw'`；nested `SchemaDefRuleKind` = `Exclude<SlotKind,'meta'> | 'literal' | 'action'`（`value`→`prop`、`value-or-region`→`region`+`allowSource`、`schema`/`schema-array`→`schema-def`、`ignored`→`raw`）。The `kind: 'reaction'` field compiles into `TemplateNode.reactionPlans[key]` (`CompiledReactionPlan`) and is surfaced as `props.reactions[key]` (`ReactionHandle`); it is both reactive (auto-fires on declared `dependsOn` root changes) and imperative (renderer calls `dispatch()`/`force()`), with renderer-owned timing via `ready()`/`pause()`/`resume()`. See `docs/plans/2026-07-07-loadAction-reaction-kind-plan.md`.

### How to read data from props

| Source            | What it provides                                       | When to use                                                                                                  |
| ----------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| `props.props`     | Resolved runtime values (label, variant, placeholder…) | Reading schema-driven values                                                                                 |
| `props.meta`      | Resolved meta (disabled, visible, className, testid)   | Checking control state                                                                                       |
| `props.regions`   | Precompiled child render handles                       | Rendering child fragments via `.render()`                                                                    |
| `props.events`    | Runtime event handlers from schema                     | Attaching click/change/submit handlers                                                                       |
| `props.reactions` | `ReactionHandle` map from `kind: 'reaction'` fields    | Hybrid reactive + imperative actions (call `dispatch()`/`force()`, gate with `ready()`/`pause()`/`resume()`) |
| `props.helpers`   | Stable runtime helpers                                 | render, evaluate, dispatch                                                                                   |

### Field lifecycle: schema type → field rule → runtime channel

The table above shows **runtime consumption** channels. It does NOT mean these are different _kinds_ of fields. Every runtime channel originates from the **same author-facing schema**. A single schema field flows through three layers:

```
Layer 1 — Schema type (author contract)
  The TypeScript interface declares ALL fields the author can write,
  including props, regions, and events.

  interface MySchema extends BaseSchema {
    type: 'my-widget';
    title?: string;          // will become a prop
    body?: SchemaInput;      // will become a region
    onClose?: ActionSchema;  // will become an event
  }

  Author writes in JSON:
  { "type": "my-widget", "title": "Hello", "body": [...], "onClose": {...} }

    ↓

Layer 2 — Renderer definition field rules (compiler directive)
  The `fields` array tells the compiler HOW to process each declared field:
  which channel it goes into (prop / region / event / meta / value-or-region).

  fields: [
    { key: 'title',   kind: 'prop' },
    { key: 'body',    kind: 'region' },
    { key: 'onClose', kind: 'event' },
    { key: 'loadAction', kind: 'reaction' }, // hybrid reactive + imperative
  ]

  The compiler reads the field rule, then pre-compiles the raw schema
  value into the appropriate compiled form (resolved value, TemplateRegion,
  compiled action program, etc.).

    ↓

Layer 3 — Runtime channels (renderer consumption)
  The compiled results appear on RendererComponentProps as separate channels:

  props.props.title     → resolved string "Hello"
  props.regions.body    → RenderRegionHandle (call .render() to get JSX)
  props.events.onClose  → RendererEventHandler (call to dispatch action)
```

**Key rule**: the schema type (Layer 1) must declare **every** author-facing field, including those that will become regions or events. The field rule (Layer 2) tells the compiler what to _do_ with the field — it does not replace the type declaration. Omitting `body` from the schema type while declaring `{ key: 'body', kind: 'region' }` in the renderer definition is an error: the author still needs to write `"body": [...]` in JSON, and the type must reflect that.

For the full field-to-channel mapping, see `docs/architecture/field-binding-and-renderer-contract.md` Frozen Contract Matrix.

### Event payload conventions (2026-12-26, plan code-health-wave-2 / PU-05)

Every action payload a renderer hands to `props.events.<handler>` SHOULD carry a discriminant key `type` with a namespaced string value `'<family>:<action>'` (family = renderer family, e.g. `{ type: 'ai:feedback-action', action, message }`, `{ type: 'alert:close', level }`). A bare object without `type` is acceptable only on **single-event slots** (the handler name already identifies the payload, e.g. scheduling's `onCardClick({ cardId, columnId, index, card })`); underscore-prefixed keys (`_taskId`) are a legacy gantt shape, not a pattern to copy. Hosts and automation may rely on `type` for multi-event surfaces; the three legacy families coexist as adjudicated shape (ai/alert typed · mobile bare-word `type` · scheduling bare objects) — migrate to the namespaced form on touch, do not do a one-shot sweep.

---

## RendererHelpers

```ts
interface RendererHelpers {
  render(input: RenderNodeInput, options?: RenderFragmentOptions): RendererRenderOutput;
  evaluate<T>(target: unknown, scope?: ScopeRef): T;
  evaluateCompiled<T>(target: CompiledRuntimeValue<T>, scope?: ScopeRef): T;
  createScope(patch?: object, options?: CreateScopeOptions): ScopeRef;
  disposeScope(scopeId: string): void;
  dispatch(
    action: ActionSchema | ActionSchema[] | CompiledActionProgram,
    ctx?: Partial<ActionContext>,
  ): Promise<ActionResult>;
  executeSource(
    source: SourceSchema,
    options?: { scope?: ScopeRef; signal?: AbortSignal },
  ): Promise<ActionResult>;
}
```

---

## RendererResolvedProps

`RemoveIndexSignature<S>` is the helper defined in `packages/flux-core/src/types/renderer-core.ts` (strips string/number/symbol index signatures before the `Partial`+`Omit`).

```ts
type RendererResolvedProps<S extends BaseSchema = BaseSchema> = {
  [key: string]: unknown;
} & Omit<
  Partial<RemoveIndexSignature<S>>,
  | 'when'
  | 'visible'
  | 'hidden'
  | 'disabled'
  | 'className'
  | 'frameClassName'
  | 'testid'
  | 'readOnly'
  | 'required'
> & {
    type?: S['type'];
    id?: string;
    className?: string;
    frameClassName?: string;
    disabled?: boolean;
    testid?: string;
    cid?: number;
    readOnly?: boolean;
    required?: boolean;
  };
```

---

## RendererDefinition — Register a renderer

```ts
interface RendererDefinition<S extends BaseSchema = BaseSchema, P = RendererResolvedProps<S>> {
  type: S['type'];
  validation?: ValidationContributor<S>;
  validationDefaults?: RendererValidationDefaults;
  compilation?: RendererCompilationDefinition;
  slots?: Readonly<Record<string, Slot>>; // M1b: single declaration carrier
  genericSlots?: Readonly<Partial<Record<GenericSchemaKey, Slot>>>;
  unknownPropPolicy?: 'open' | 'closed';
}
```

The component lives in the React layer's `RendererBinding` (`bindComponent(definition, Component)`; M1a 4→2 split) — M1b deleted the `fields` array and the five inline-contract types; contract metadata rides on slot `shape` + `authoring`.

Register: `installBindings(createRendererRegistry(), toRendererBindings([bindComponent(definition, MyRenderer)]))`

---

## Heavy-lib lazy loading — unified mechanism

Renderers embedding external heavy libs (three/leafer/ol/echarts/codemirror/xyflow/vtable/zxing) MUST delay-load via the two shared helpers — never hand-roll a promise cache, never statically import the lib on the registration path. Full convention: `docs/architecture/renderer-lazy-loading.md`.

```ts
// Component level (flux-react): heavy lib lands in the async chunk.
const LazyThreeCanvasRenderer = createLazyRendererComponent<ThreeCanvasSchema>(() =>
  import('./renderer/three-canvas.js').then((m) => m.ThreeCanvasRenderer),
);

// Module level (flux-core): memoized dynamic import inside a lazy chunk.
// Shared in-flight promise; failure clears cache → next call retries.
const loadEChartsSetup = createLazyLibLoader(
  (): Promise<EChartsSetupModule> => import('./echarts-setup.js'),
);
```

---

## Async lifecycle primitives — `@nop-chaos/flux-core` (re-exported by `@nop-chaos/flux-runtime`)

Source: `packages/flux-core/src/utils/lifecycle/`. Design: `docs/architecture/async-lifecycle-primitives.md`. Invariants: `docs/audits/async-lifecycle/invariant-catalog.md`.

```ts
createLifecycleGuard(): { token(); isCurrent(token); invalidate(); guard(token, fn) }   // epoch token; stale → fn skipped, returns undefined
createWriteDrain(): { enqueue(key, write); barrier(); evict(key); pendingKeys() }        // per-key serial writes; barrier waits for all in-flight
runWithExitResets(body, resets): Promise<T>                                             // resets run once, reverse order, on return/throw/abort
linkDisposal({ signal?, detach?, generators?, abort }): { dispose(); disposed }          // detach → generator.return() → abort; idempotent
invokeIsolated(fn, args, { onError, cloneArgs? }): Promise<R | undefined>               // sync throw + async reject → onError; optional deep-cloned args
```

---

## RendererRuntime — Central orchestrator

Key methods (full definition in `packages/flux-core/src/types/renderer-core.ts`):

```ts
interface RendererRuntime {
  runtimeId: string;
  registry: RendererRegistry;
  env: RendererEnv;
  // ...
}
```

**`RendererEnv` 字段速查**（完整定义见 `docs/architecture/renderer-env.md`）：

| 字段                                | 必填？   | 用途                                                                                                                                                                                                                                               |
| ----------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `fetcher`                           | ✅       | HTTP 一次性请求（`Promise<ApiResponse<T>>`）                                                                                                                                                                                                       |
| `stream`                            | optional | HTTP 流式响应（SSE/NDJSON/text/raw 自动切分+解析，返回 `AsyncGenerator<T>`）；已落地（2026-07-23，INV-2 C 档；消费先例 plan 512 host channels）                                                                                                    |
| `openSocket`                        | optional | WebSocket 长连接（类浏览器接口）；已落地（2026-07-23，INV-2 C 档）                                                                                                                                                                                 |
| `print`                             | optional | 宿主打印管线（`print` action 派发；缺失时 warning toast）；plan 512 L3.1                                                                                                                                                                           |
| `clipboard`                         | optional | 剪贴板写入（`copy` action 派发；`writeText` reject → 错误 toast）；plan 512 L3.2                                                                                                                                                                   |
| `location`                          | optional | host router 查询串读写（`getQuery`/`setQuery`；crud 顶层 `syncLocation: true` 深链，为 naming §3 已采纳的 crud 顶层例外，需宿主提供此能力，缺省关闭；`parsePrimitiveQuery` 为 `queryForm` 子键 schema-only deferred，无运行时消费）；plan 512 L3.5 |
| `notify`                            | ✅       | Toast 通知                                                                                                                                                                                                                                         |
| `confirm` / `alert`                 | optional | 确认/警告框                                                                                                                                                                                                                                        |
| `navigate`                          | optional | 路由跳转                                                                                                                                                                                                                                           |
| `loadPage` / `loadDict`             | optional | 资源加载                                                                                                                                                                                                                                           |
| `hasRole`                           | optional | 权限检查                                                                                                                                                                                                                                           |
| `importLoader` / `resolveImportUrl` | optional | `xui:imports` 解析                                                                                                                                                                                                                                 |
| `reportSchemaDiagnostics`           | optional | strict-validation 开启时的 schema 诊断宿主汇点（逐条上报，宿主可接 debug 面板/遥测；缺失时回落 `console.error`）；使用前必须 capability check（`monitor` 移除裁定与字段全集见 `renderer-env.md` §2/§3.9）                                          |
| `functions` / `filters`             | optional | 表达式扩展                                                                                                                                                                                                                                         |
| `locale`                            | optional | i18n                                                                                                                                                                                                                                               |

调用示例：

```ts
const env = useRendererEnv();
// 一次性请求
const { data } = await env.fetcher<MyType>(api, ctx);
// 流式响应（已落地，2026-07-23）
if (env.stream) {
  const { response, chunks } = await env.stream<MyChunk>(
    { url, streamProtocol: 'sse', streamChunkType: 'json' },
    ctx,
  );
  for await (const chunk of chunks) {
    /* chunk 已切分+解析 */
  }
}
```

完整 `RendererRuntime` 方法（2026-11-05 对齐 `flux-core/src/types/renderer-core.ts:242-404`）：

```ts
interface RendererRuntime {
  runtimeId: string;
  registry: RendererRegistry;
  env: RendererEnv;
  expressionCompiler: ExpressionCompiler;
  schemaCompiler: SchemaCompiler;
  plugins: readonly RendererPlugin[];
  importStack: ImportStack;
  strictMode: boolean;
  moduleCache: ModuleCache;

  compile(schema: SchemaInput): CompiledSchema; // M2: { node: CompiledNode | null; arity: 'single' | 'many' }
  // CompiledNode = render（TemplateNode, kind:'render'）| nodes（Fragment 容器）| error | empty
  // render 根消费：extractCompiledRoots(schema) / firstCompiledRoot(schema)（flux-core 导出）；isCompiledNode 唯一判据
  prepareSchema?(
    schema: SchemaInput,
    options?: { schemaUrl?: string; signal?: AbortSignal },
  ): Promise<{ preparedImports: ReadonlyMap<string, PreparedImportSpec> }>;
  evaluate<T>(target: unknown, scope: ScopeRef): T;
  evaluateCompiled<T>(target: CompiledRuntimeValue<T>, scope: ScopeRef): T;
  allocateMountedCid(): number;

  createChildScope(parent: ScopeRef, patch?: object, options?: CreateScopeOptions): ScopeRef;
  disposeScope(scopeId: string): void;
  createHostProjectionScope(input: {
    parentScope: ScopeRef;
    projection: Record<string, unknown>;
    path: string;
    scopeLabel: string;
  }): ScopeRef;

  dispatch(
    action: ActionSchema | ActionSchema[] | CompiledActionProgram,
    ctx: ActionContext,
  ): Promise<ActionResult>;
  executeSource(input: {
    source: SourceSchema;
    scope: ScopeRef;
    ctx?: Partial<ActionContext>;
  }): Promise<ActionResult>;

  createFormRuntime(input: {
    id?;
    name?;
    initialValues?;
    parentScope;
    page?;
    validation?;
    lifecycle?;
    statusPath?;
    valuesPath?;
  }): FormRuntime;
  createValidationScopeRuntime(input: {
    id?;
    parentScope;
    scopePath?;
    validation?;
    initialValues?;
  }): ValidationScopeRuntime;
  createSurfaceRuntime(input?): SurfaceRuntime;
  createPageRuntime(data?: Record<string, unknown>): PageRuntime;
  disposeOwnedPage(page: PageRuntime): void;
  createDataSourceController(input: {
    action; // ActionSchema | ActionSchema[] | CompiledActionProgram
    scope;
    targetPath?;
    interval?;
    stopWhen?;
    silent?;
    initialData?;
    compiledResultMapping?;
  }): DataSourceController;
  createActionScope(input?): ActionScope;
  releaseActionScope(actionScope: ActionScope): void;
  createComponentHandleRegistry(input?): ComponentHandleRegistry;

  // xui:imports pipeline
  resolvePreparedImports(input: { imports?; schemaUrl: string }): readonly PreparedImportSpec[];
  ensureImportedNamespaces(input: {
    imports?;
    actionScope?;
    componentRegistry?;
    scope;
    schemaUrl: string;
    nodeInstance?;
  }): Promise<void>;
  getImportedExpressionBindings(input: {
    imports?;
    actionScope?;
    schemaUrl: string;
  }): Readonly<Record<string, unknown>>;
  releaseImportedNamespaces(input: { imports?; actionScope?; schemaUrl: string }): void;

  createSourceObserver(): SourceObserver;

  resolveNodeMeta(node: TemplateNode, scope: ScopeRef, state?): ResolvedNodeMeta;
  resolveNodeProps(node: TemplateNode, scope: ScopeRef, state?): ResolvedNodeProps;
  resolveTarget(target: ComponentTarget, ctx): NodeInstance | undefined;

  registerDataSource(input: { id; scope; compiledSource }): DataSourceRegistration;
  refreshDataSource(input: { name; scope? }): Promise<DataSourceRefreshOutcome>;
  // first registered source in this scope's bucket (no parent walk; used by refreshNearest)
  findFirstInScope(scope: ScopeRef): { name: string; scope: ScopeRef } | undefined;
  registerReaction(input: { id; scope; compiledReaction; dispatch }): { id; dispose() };
  // renderer-owned reaction for `kind: 'reaction'` fields — returns full
  // ReactionHandle; never fires on its own scope-subscription (force()/dispatch() driven)
  registerRendererReaction(input: { id; scope; compiledReactionPlan; dispatch }): ReactionHandle;

  getSourceDebugSnapshot?(): SourceRegistryDebugSnapshot;
  getReactionDebugSnapshot?(): ReactionRegistryDebugSnapshot;
  getAsyncOwnerDebugSnapshot?(): AsyncOwnerDebugSnapshot;
  getFormStoreDiagnosticsBridge?(): FormStoreDiagnosticsBridge;

  setEnv(env: RendererEnv): void;
  dispose(): void;
}
```

---

## FormRuntime — Form runtime (extends ValidationScopeRuntime)

```ts
interface FormRuntime extends ValidationScopeRuntime {
  id: string;
  name?: string;
  store: FormStoreApi;
  scope: ScopeRef;
  validation?: CompiledFormValidationModel;
  readonly canSubmit: boolean;
  readonly allTouched: boolean;

  validateField(
    path: string,
    reason?: ValidationReason,
    options?: { signal?: AbortSignal },
  ): Promise<ValidationResult>;
  validateForm(
    reason?: ValidationReason,
    options?: { signal?: AbortSignal },
  ): Promise<FormValidationResult>;
  getError(path: string): ValidationError[] | undefined;
  isValidating(path: string): boolean;
  isTouched / isDirty / isVisited(path: string): boolean;
  touchField / visitField(path: string): void;
  clearErrors(path?: string): void;

  submit(options?: { interactionId?: string; signal?: AbortSignal }): Promise<ActionResult>;
  reset(values?: object): void;
  setValue(name: string, value: unknown): void;
  setValues(values: Record<string, unknown>): void;

  appendValue(path: string, value: unknown): void;
  prependValue(path: string, value: unknown): void;
  insertValue(path: string, index: number, value: unknown): void;
  removeValue(path: string, index: number): void;
  moveValue(path: string, from: number, to: number): void;
  swapValue(path: string, a: number, b: number): void;
  replaceValue(path: string, value: unknown): void;

  getField(path: string): CompiledFormValidationField | undefined;
  getDependents(path: string): string[];
  findByPrefix(prefix: string): string[];
  getChildren(path: string): string[];
  subscribeToModelGeneration?(listener: () => void): () => void;
  setRefreshHandler(handler: (() => Promise<void>) | undefined): void;
  refresh(): Promise<void>;
  setLifecycleHandlers(handlers?: FormLifecycleHandlers): void;
}
```

---

## ValidationScopeRuntime — Base validation owner

```ts
interface ValidationScopeRuntime {
  readonly scopeId: string;
  readonly rootPath: string;
  readonly lifecycleState: ValidationOwnerLifecycleState;
  readonly modelGeneration: number;
  subscribeToModelGeneration?(listener: () => void): () => void;
  readonly store?: ValidationStoreApi;
  readonly scope?: ScopeRef;
  readonly validation?: CompiledFormValidationModel;

  validateAt(
    path: string,
    reason?: ValidationReason,
    options?: { signal?: AbortSignal },
  ): Promise<ValidationResult>;
  validateSubtree(
    path: string,
    reason?: ValidationReason,
    options?: { signal?: AbortSignal },
  ): Promise<FormValidationResult>;
  validateAll(
    reason?: ValidationReason,
    options?: { signal?: AbortSignal },
  ): Promise<FormValidationResult>;
  applyChangesAndRevalidate(input: ApplyScopeChangesInput): Promise<FormValidationResult>;
  applyExternalErrors(input: ApplyExternalErrorsInput): ScopeValidationStateSnapshot;

  getFieldState(path: string): { ownerId; path; errors; validating };
  getScopeState(): ScopeValidationStateSnapshot;
  getScopeRootErrors(): ValidationError[];
  isPathOwned(path: string): boolean;

  registerField(registration: RuntimeFieldRegistration): FieldRegistrationHandle;
  updateFieldRegistration(id: string, patch): void;
  notifyFieldHidden(path: string, hidden: boolean): void;
  refreshCompiledModel(newModel: CompiledFormValidationModel | undefined): void;
  dispose(): void;

  registerChildContract(contract: ChildValidationContractRegistration): void;
  unregisterChildContract(childOwnerId: string): void;
}
```

---

## Store State Types

```ts
interface FormStoreState {
  values: Record<string, any>;
  fieldStates: Record<string, FieldState>;
  submitting: boolean;
  submitAttempted: boolean;
}

interface FieldState {
  touched?: true;
  dirty?: true;
  visited?: true;
  validating?: true;
  errors?: ValidationError[];
}

interface FormFieldPresentationSnapshot extends FormFieldStateSnapshot {
  effectiveDisabled: boolean;
  effectiveRequired: boolean;
  showError: boolean;
  interactive: boolean;
  readOnly: boolean;
}

interface FormStatusSummary {
  id?: string;
  name?: string;
  submitting: boolean;
  validating: boolean;
  dirty: boolean;
  touched: boolean;
  visited: boolean;
  valid: boolean;
  invalid: boolean;
  hasErrors: boolean;
  errorCount: number;
}

interface DataSourceStatusSummary {
  started: boolean;
  loading: boolean;
  ready: boolean;
  stale: boolean;
  hasData: boolean;
  hasError: boolean;
  isInitialLoading: boolean;
  isRefreshing: boolean;
  inFlightCount: number;
  error?: { message: string };
}

interface SurfaceStatusSummary {
  id: string;
  kind: 'dialog' | 'drawer' | 'sheet';
  open: boolean;
  active: boolean;
  opening: boolean;
  closing: boolean;
}
```

---

## SurfaceRuntime / PageRuntime

```ts
interface SurfaceRuntime {
  store: SurfaceStoreApi;
  open(input: {
    kind: 'dialog' | 'drawer' | 'sheet';
    surface;
    scope;
    surfaceId?;
    options?;
  }): string;
  close(surfaceId?: string): void;
  closeTop(): void;
  upsert(entry: SurfaceEntry): void;
  publishStatus(surfaceId?: string): void;
  publishClosed(input: { surfaceId; kind; scope; statusPath? }): void;
  triggerHook?(
    entry: SurfaceEntry,
    hookName: 'submit:success' | 'submit:error' | 'close',
    payload: { result?; formData?; hookName? },
  ): Promise<ActionResult>;
  setSurfaceForm?(surfaceId: string, form: FormRuntime | undefined): void;
  getSurfaceForm?(surfaceId: string): FormRuntime | undefined;
  dispose(): void;
}

interface PageRuntime {
  store: PageStoreApi;
  scope: ScopeRef;
  validationOwner?: ValidationScopeRuntime;
  refresh(): void;
  modalContainer?: string;
}
```

---

## React Hooks — @nop-chaos/flux-react

### Core hooks

| Hook                                               | Returns                                | Purpose                                   |
| -------------------------------------------------- | -------------------------------------- | ----------------------------------------- |
| `useRendererRuntime()`                             | `RendererRuntime`                      | Get runtime instance                      |
| `useRenderScope()`                                 | `ScopeRef`                             | Get current scope ref                     |
| `useRendererEnv()`                                 | `RendererEnv`                          | Get renderer environment                  |
| `useScopeSelector<T,S>(selector, eqFn?, options?)` | `T`                                    | Reactive selector over scope data         |
| `useOwnScopeSelector<T,S>(selector, eqFn?)`        | `T`                                    | Selector over own scope (excludes parent) |
| `useDataSourceStatus(path, options?)`              | `DataSourceStatusSummary \| undefined` | Reactive data source status               |
| `useActionDispatcher()`                            | `Runtime['dispatch']`                  | Get dispatch function                     |

`useScopeSelector` options: `{ enabled?: boolean; fallback?: T; paths?: readonly string[] }`

### Form hooks

| Hook                                   | Returns                               | Purpose                                                                                               |
| -------------------------------------- | ------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `useCurrentForm()`                     | `FormRuntime \| undefined`            | Get current form                                                                                      |
| `useCurrentValidationScope()`          | `ValidationScopeRuntime \| undefined` | Get validation scope                                                                                  |
| `useCurrentFormState(selector)`        | `T`                                   | Reactive selector over form store state                                                               |
| `useCurrentValidationValues(selector)` | `T`                                   | Reactive selector over validation scope values                                                        |
| `useCurrentFormErrors()`               | `ValidationError[]`                   | All current form errors                                                                               |
| `useCurrentFormError(path)`            | `ValidationError \| undefined`        | Error for specific path                                                                               |
| `useCurrentFormFieldState(path)`       | `FormFieldStateSnapshot`              | Field state + presentation（presentation snapshot 由 `form-state.ts` presentation selector 单独产出） |
| `useFieldError(path)`                  | `ValidationError \| undefined`        | Error for a field                                                                                     |
| `useOwnedFieldState(path)`             | field state                           | Owned field state                                                                                     |
| `useChildFieldState(path)`             | field state                           | Child field state                                                                                     |
| `useAggregateError(path)`              | aggregated error                      | Aggregated error for a path                                                                           |
| `useValidationNodeState(node)`         | validation state                      | Validation state for a node                                                                           |
| `useCurrentFormModelGeneration()`      | `number`                              | Reactive model generation counter                                                                     |

### Context hooks

| Hook                            | Returns                                 | Purpose                          |
| ------------------------------- | --------------------------------------- | -------------------------------- |
| `useCurrentPage()`              | `PageRuntime \| undefined`              | Get current page                 |
| `useCurrentSurfaceRuntime()`    | `SurfaceRuntime`                        | Get surface runtime              |
| `useCurrentNodeMeta()`          | `RenderNodeMeta`                        | Get current node metadata        |
| `useCurrentNodeInstance()`      | `NodeInstance`                          | Get current node instance        |
| `useCurrentActionScope()`       | `ActionScope`                           | Get action scope                 |
| `useCurrentComponentRegistry()` | `ComponentHandleRegistry`               | Get component handle registry    |
| `useCurrentImportFrame()`       | `ImportFrame`                           | Get current import frame         |
| `useRenderInstancePath()`       | `readonly InstanceFrame[] \| undefined` | Get current render instance path |
| `useFormLayout()`               | `FormLayoutContextValue`                | Get form layout context          |
| `useStrictMode()`               | `boolean`                               | Whether strict mode enabled      |

### Utility hooks

| Hook                           | Returns                          | Purpose                                          |
| ------------------------------ | -------------------------------- | ------------------------------------------------ |
| `useSchemaProps<S>(props)`     | `RendererResolvedProps<S>`       | Type-safe props bridge (`props.props`)           |
| `useRenderFragment()`          | `(input, options?) => ReactNode` | Render ad-hoc fragments                          |
| `useDebouncedValue(v, ms)`     | `T`                              | Trailing value debounce (unmount cancels)        |
| `useDebouncedCallback(fn, ms)` | `(...args) => void`              | Trailing callback debounce (latest closure wins) |
| `useRendererRuntimeOrNull()`   | `RendererRuntime \| null`        | Runtime read without throwing when absent        |

---

## Prop contract enum/literal pattern (plan 462; single source since RM-4/plan 606)

Every renderer that has a finite enum / literal / boolean / number / string prop must declare contract metadata on its slot (`shape` + `authoring`). Without it, the schema compiler's `validateFluxValueShape` early-returns and the typo silently reaches runtime. See `docs/architecture/renderer-runtime.md §propContracts Coverage Discipline` for the full checklist; canonical patterns below.

Since RM-4 (plan 606) the inline form is the only form; since M1b it rides on the slot: a `kind: 'prop'` slot carries `shape` + `authoring: { displayName?, editorType?, ... }` directly (`shape` required; `required` sits on the slot, not in authoring) — all validation/tooling surfaces read the slots via `resolveRendererPropContracts` into `PropContractView`s.

```ts
import type { RendererDefinition, ValueShape } from '@nop-chaos/flux-core';

// 1. Union of string literals — most common (variant / mode / size / status)
const VARIANT_SHAPE: ValueShape = {
  kind: 'union',
  anyOf: [
    { kind: 'literal', value: 'default' },
    { kind: 'literal', value: 'destructive' },
    { kind: 'literal', value: 'outline' },
    { kind: 'literal', value: 'secondary' },
    { kind: 'literal', value: 'ghost' },
    { kind: 'literal', value: 'link' },
  ],
};

const definition: RendererDefinition = {
  type: 'my-renderer',
  component: MyRenderer,
  fields: [
    {
      key: 'variant',
      kind: 'prop',
      contract: {
        displayName: 'Variant',
        shape: VARIANT_SHAPE,
        editorType: 'select',
        defaultValue: 'default',
      },
    },
    {
      key: 'disabled',
      kind: 'prop',
      valueType: 'boolean',
      contract: { displayName: 'Disabled', shape: { kind: 'boolean' }, editorType: 'switch' },
    },
    {
      key: 'size',
      kind: 'prop',
      contract: {
        displayName: 'Size',
        shape: {
          kind: 'union',
          anyOf: [
            { kind: 'literal', value: 'sm' },
            { kind: 'literal', value: 'md' },
            { kind: 'literal', value: 'lg' },
          ],
        },
        editorType: 'select',
      },
    },
  ],
};
```

After adding the contract, a schema with `my-renderer.variant: 'totally-bogus'` emits:

```text
invalid-property-value  Invalid value for property "variant" on renderer type "my-renderer".
                       Expected "default" | "destructive" | "outline" | "secondary" | "ghost" | "link"
                       but received "totally-bogus".
                       Option 1: Expected "default" but received "totally-bogus".
                       Option 2: Expected "destructive" but received "totally-bogus".
                       ... (each option listed with its own rejection reason)
```

The `kind: 'literal'` value can also be a number (`{ kind: 'literal', value: 0 }`) for things like `firstDayOfWeek: 0 | 1`. Mixed unions (e.g. `icon.size = number | 'sm' | 'md' | 'lg'`) put a bare `kind: 'number'` first, then each string literal:

```ts
shape: { kind: 'union', anyOf: [{ kind: 'number' }, { kind: 'literal', value: 'sm' }, { kind: 'literal', value: 'md' }, { kind: 'literal', value: 'lg' }] }
```

**Do NOT** give `region` / `event` slots a value-shape contract — those are validated through `validateActionShape` / `findSchemaDefinitionShape`. Adding a literal shape to a region/event slot (outside the carrier-kind alternate prop-form upload) would conflict with the action-shape validator and emit false `invalid-property-value` diagnostics on every action-bearing schema.

**Shared slots across multiple renderers** (e.g. form inputs that all share `readOnly` / `required` / `labelAlign`): declare the `{ shape, authoring }` pairs once in a sibling module and spread them per key into the shared slots record (`foo: { key: 'foo', kind: 'prop', ...sharedContracts.foo }`, see `packages/flux-renderers-form/src/field-utils/field-reading.tsx` for the `formFieldSlots` pattern).

---

## Typical Renderer Component Pattern

```tsx
import type { RendererComponentProps, BaseSchema } from '@nop-chaos/flux-core';
import { useRendererRuntime, useRenderScope, useScopeSelector } from '@nop-chaos/flux-react';
import { cn } from '@nop-chaos/ui';

interface MySchema extends BaseSchema {
  type: 'my-renderer';
  label?: string;
  variant?: 'default' | 'primary';
}

export function MyRenderer(props: RendererComponentProps<MySchema>) {
  const { props: resolved, meta, regions, events, helpers } = props;
  const runtime = useRendererRuntime();
  const scope = useRenderScope();

  const label = resolved.label;
  const variant = resolved.variant ?? 'default';

  if (!meta.visible) return null;

  const body = regions.body?.render();
  const onClick = events.onClick;

  return (
    <div data-testid={meta.testid} className={cn('my-renderer', meta.className)}>
      {body}
    </div>
  );
}
```

---

## ScopeRef — Key methods

```ts
interface ScopeRef {
  readonly id: string;
  readonly path: string;
  parent?: ScopeRef;
  isolate?: boolean;
  store?: ScopeStore;
  readonly value: Record<string, unknown>;
  // Kind of scope as created (`CreateScopeOptions.source`). Consumers branch on
  // scope lineage — e.g. forms in a dialog/drawer surface seed initial values
  // from the surface data.
  source?: 'root' | 'row' | 'dialog' | 'drawer' | 'form' | 'fragment' | 'custom';
  get(path: string): unknown;
  has(path: string): boolean;
  readOwn(): Record<string, any>;
  readVisible(): Record<string, any>;
  materializeVisible(): Record<string, any>;
  update(path: string, value: unknown): void;
  merge(data: Record<string, unknown>): void;
  replace?(data: Record<string, unknown>): void;
}
```

---

## ScopeStore / createScopeRef — defined in `@nop-chaos/flux-runtime`

> Both factories are re-exported from `packages/flux-runtime/src/scope.ts`. The legacy
> zustand store bodies were retired in WI9 (2026-12-25): `createScopeStore` is now a thin
> kernel-backed adapter (`packages/flux-runtime/src/scope-store.ts` →
> `state-kernel/kernel-scope-store.ts`), and `createScopeRef` builds runtime scopes with the
> WI7 kernel extensions attached (`scope.computed` / `scope.watch` / `scope.subscribeDeps` /
> `scope.surface` / locals channel).

```ts
createScopeStore(initialData: Record<string, any>): ScopeStore
createScopeRef(input: { id; path; initialData?; parent?; store?; isolate?; source?; update?; onDispose? }): ScopeRef
```

Kernel-face quick look (ScopeView internal extensions, not public `ScopeRef` API):

```ts
scope.computed(fn, equals?)        // derived cell; lazy + equality pruning (Object.is default)
scope.watch(fn, listener, equals?) // auto dependency collection + equality pruning
scope.subscribeDeps({ deps?, ignoreRoots? }, listener) // dependency-hit subscription
scope.surface(kind, { params, data, isolate? })        // dialog/drawer/sheet child scope
scope.local(initial)               // writable LocalCell (not in business snapshot)
```

---

## Action Types Quick Reference

| Action type                 | Schema interface            | Key args                                                                     |
| --------------------------- | --------------------------- | ---------------------------------------------------------------------------- |
| `ajax`                      | `AjaxActionSchema`          | api, adaptor                                                                 |
| `submitForm`                | `SubmitFormActionSchema`    | (none — nearest form)                                                        |
| `openDialog`                | `OpenDialogActionSchema`    | title, body, className?, testid?, bodyClassName?, closeOnSubmit?<sup>1</sup> |
| `openDrawer`                | `OpenDrawerActionSchema`    | title, body, className?, testid?, bodyClassName?, closeOnSubmit?<sup>1</sup> |
| `closeSurface`              | `CloseSurfaceActionSchema`  | surfaceId? (default: current)                                                |
| `closeDialog`/`closeDrawer` | alias of `closeSurface`     | surfaceId?                                                                   |
| `refreshTable`              | `RefreshTableActionSchema`  | target                                                                       |
| `refreshSource`             | `RefreshSourceActionSchema` | sourceName                                                                   |
| `setValue`                  | `SetValueActionSchema`      | path, value                                                                  |
| `setValues`                 | `SetValuesActionSchema`     | path, values                                                                 |
| `showToast`                 | `ShowToastActionSchema`     | level, message                                                               |
| `navigate`                  | `NavigateActionSchema`      | url, replace, back                                                           |
| `component:method`          | `ComponentActionSchema`     | \_targetCid, method, args                                                    |
| `ns:method`                 | `NamespacedActionSchema`    | namespace, method, args                                                      |

> <sup>1</sup> `closeOnSubmit?: boolean` — `true` 时在 `submit:success` 的 onSubmitSuccess hook 跑完后自动关闭（仅布尔 `true` 生效，fail-closed）。契约详见 `docs/architecture/surface-lifecycle-callbacks.md` §「closeOnSubmit × hook 失败交互（契约）」。

### Targeting: prefer nearest-ancestor over `componentId`/`componentName`

These **contextual** built-ins resolve to the nearest enclosing owner automatically — do **not** add `componentId`/`componentName` when the target is the ancestor that already wraps the action site:

| Built-in               | Resolves to                          | How                                            |
| ---------------------- | ------------------------------------ | ---------------------------------------------- |
| `submitForm`           | nearest form (`ctx.form`)            | `useCurrentForm()` walks up to the owning form |
| `closeSurface`         | current surface (`ctx.dialogId`/top) | `ctx.surfaceRuntime.closeTop()` when no id     |
| `setValue`/`setValues` | current dispatch scope               | writes `ctx.scope`                             |

A button inside a form's `actions` region just uses `{ "action": "submitForm" }` — the runtime knows which form owns it. A dialog body close button uses `{ "action": "closeSurface" }`.

Use `component:<method>` + `componentId`/`componentName` **only for cross-tree targets** that are not the enclosing owner — e.g. refreshing a sibling/ancestor CRUD after a dialog mutation:

```jsonc
// ✅ nearest form (button is inside the form)
{ "action": "submitForm" }
// ✅ current surface (button is inside the dialog)
{ "action": "closeSurface" }
// ✅ cross-tree: refresh the CRUD that opened this dialog (not an enclosing owner)
{ "action": "component:refresh", "componentId": "user-crud" }
```

---

## Data Source Schemas

```ts
type DataSourceSchema = FormulaDataSourceSchema | ActionDataSourceSchema;

interface BaseDataSourceSchema extends BaseSchema {
  type: 'data-source';
  name?: string;
  mergeToScope?: boolean;
  resultMapping?: Record<string, SchemaValue>;
  statusPath?: string;
  dependsOn?: string[];
  initialData?: SchemaValue;
  mergeStrategy?: 'replace' | 'append' | 'prepend' | 'merge' | 'upsert';
  mergeKey?: string;
  sendOn?: string;
}

interface FormulaDataSourceSchema extends BaseDataSourceSchema {
  formula: SchemaValue;
  action?: never;
  api?: never;
}

interface ActionDataSourceSchema extends BaseDataSourceSchema {
  action: string;
  args?: Record<string, SchemaValue>;
  interval?: number;
  stopWhen?: string;
  silent?: boolean;
  initFetch?: boolean | string;
  onSuccess?: ActionSchema | ActionSchema[];
  onError?: ActionSchema | ActionSchema[];
}
```

---

## Compilation Types Summary

````ts
interface CompiledTemplate {
  root: TemplateNode | readonly TemplateNode[];
}

interface CompiledRuntimeValue<T> { /* evaluated by expressionCompiler */ }
interface CompiledExpression { /* compiled formula */ }
interface CompiledStringTemplate { /* compiled template with interpolation */ }
interface CompiledDataSource { /* fully compiled data source */ }
interface CompiledReaction { watch; when; action; debounce; etc. */ }
interface CompiledActionProgram { nodes: CompiledActionNode[]; isFullyStatic: boolean; }

---

## Scheduling Package — @nop-chaos/flux-renderers-scheduling

### Component Registration

```ts
import { registerSchedulingRenderers } from '@nop-chaos/flux-renderers-scheduling';
// registry: RendererRegistry
registerSchedulingRenderers(registry);
````

Registers these renderer types: `gantt`, `kanban`, `calendar`, `barcode-input`.

### Schema Types

| Schema               | Import path                                                       |
| -------------------- | ----------------------------------------------------------------- |
| `GanttSchema`        | `flux-renderers-scheduling/src/gantt/gantt.types`                 |
| `KanbanSchema`       | `flux-renderers-scheduling/src/kanban/kanban.types`               |
| `CalendarSchema`     | `flux-renderers-scheduling/src/calendar/calendar.types`           |
| `BarcodeInputSchema` | `flux-renderers-scheduling/src/barcode-input/barcode-input.types` |

All schema types are re-exported from the package barrel via `schemas.ts`.

### Key Hooks (internal to the package)

| Hook                    | Location                                  | Purpose                               |
| ----------------------- | ----------------------------------------- | ------------------------------------- |
| `useKanbanDnd`          | `kanban/hooks/use-kanban-dnd`             | Drag & drop for cards                 |
| `useColumnDnd`          | `kanban/hooks/use-column-dnd`             | Column reorder via drag               |
| `useKanbanFilter`       | `kanban/hooks/use-kanban-filter`          | Card text/tag filtering               |
| `useKanbanColumnResize` | `kanban/hooks/use-kanban-column-resize`   | Column resize with keyboard support   |
| `useKanbanBoardEffects` | `kanban/hooks/use-kanban-board-effects`   | Board-level keyboard + DnD effects    |
| `useFocusTrap`          | `shared/hooks/use-focus-trap`             | Focus trap for modal panels           |
| `useGanttDrag`          | `gantt/hooks/use-gantt-drag`              | Gantt bar drag and resize             |
| `useGanttLinkDraw`      | `gantt/hooks/use-gantt-link-draw`         | Gantt link drawing                    |
| `useGanttScroll`        | `gantt/hooks/use-gantt-scroll`            | Synced horizontal/vertical scroll     |
| `useGanttKeyboard`      | `gantt/hooks/use-gantt-keyboard`          | Keyboard navigation in Gantt grid     |
| `useCalendarState`      | `calendar/hooks/use-calendar-state`       | Calendar view state (date, view mode) |
| `useCalendarNavigation` | `calendar/hooks/use-calendar-navigation`  | Week/month/day navigation             |
| `useCalendarDragCreate` | `calendar/hooks/use-calendar-drag-create` | Drag-create events on empty cells     |
| `useCalendarDrag`       | `calendar/hooks/use-calendar-drag`        | Event drag and resize                 |
| `useCalendarExport`     | `calendar/hooks/use-calendar-export`      | Export to CSV/PNG                     |
| `useBarcodeCamera`      | `barcode-input/hooks/use-barcode-camera`  | Camera stream management              |
| `useBarcodeDetect`      | `barcode-input/hooks/use-barcode-detect`  | Barcode detection (native/ZXing)      |
| `useBarcodeTorch`       | `barcode-input/hooks/use-barcode-torch`   | Flashlight toggle on camera           |

### Undo Patterns

- **Gantt**: Class-based command pattern (`Command` interface with `execute/undo/redo` methods) — fine-grained mergeable commands for linked task graphs.
- **Kanban**: Type-based command pattern — operations stored as type+params deltas, applied/reversed via kanban helpers.
- Both are command-based; neither uses full-state snapshots.

````

---

## Form Package — @nop-chaos/flux-renderers-form（missing-components L1 atoms）

### Component Registration（form atoms）

```ts
import { registerFormRenderers } from '@nop-chaos/flux-renderers-form';
// formRendererDefinitions aggregates form/fieldset/hidden + inputs + dates +
// markdown-editor + formAtomsRendererDefinitions (slider / rating / input-color).
```

### Schema Types（form atoms, plan 503）

| Schema            | Import path                                        | Core fields                                        |
| ----------------- | -------------------------------------------------- | -------------------------------------------------- |
| `SliderSchema`    | `flux-renderers-form/src/schemas`                  | `min`/`max`/`step`（≤0 回退 1）                    |
| `RatingSchema`    | `flux-renderers-form/src/schemas`                  | `count`（≥1，默认 5）/`allowHalf`/`allowClear`      |
| `InputColorSchema`| `flux-renderers-form/src/schemas`                  | `valueFormat`（'hex'\|'rgba'）/`presetColors`       |

All three are `BoundFieldSchemaBase` scalar fields (name/label/readOnly/required/validate/hiddenFieldPolicy shared), registered in `packages/flux-renderers-form/src/renderers/form-atoms-renderer-definitions.ts`, and exposed as `component:clear/reset/focus` handles.

### Schema Types（org select family, plan 505）

| Schema                   | Import path                       | Core fields                                                                                                     |
| ------------------------ | --------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `UserSelectSchema`       | `flux-renderers-form/src/schemas` | `options`/`sourceChildren`/`sourceSearch`/`sourceResolve`/`multiple`/`searchable`/`selectableTypes`（默认 `['user']`）/`pageSize`/`extraParams` |
| `DepartmentSelectSchema` | `flux-renderers-form/src/schemas` | 同上，`selectableTypes` 默认 `['department']`                                                                    |
| `InputCitySchema`        | `flux-renderers-form/src/schemas` | 窄化接口（无 sourceSearch/multiple/searchable/searchMergeMode）；`sourceChildren`+`sourceResolve`；全层级可选（`selectableTypes` 默认空）|

`InputSignatureSchema` — type `input-signature` (plan 507) — adds the handwritten signature canvas: pointer-event strokes, per-stroke undo, value = PNG dataURL with the zero-strokes ⇔ undefined invariant; handles `component:clear/reset`.
`CronEditorSchema` — type `cron-editor` (plan 540 v1 / plan 541 v2) — dual-mode schedule field (visual / text); value `CronScheduleValue` `{cron, repeat?, range?}` (edit overwrites `cron`, passthrough preserves repeat/range); live diagnostics (10 codes) + next-fire preview (`showPreview`/`previewCount` 1-20); handles `component:clear/reset/focus`. v2 visual = Office frequency-tier wizard (daily/weekly/monthly/yearly/custom, derived via `deriveFrequency`; single tier radiogroup with roving tabindex) + repeat/range blocks (`showRepeat`/`showRange`, structural edits commit as-is, value diagnostics shown inline) + preset apply = replace whole value (`presets` array overrides builtin); props `showRepeat`/`showRange`/`presets` are wired contracts (plan 541).

`VerificationCodeSchema` — type `verification-code` (plan 508) — adds the OTP code field on the ui InputOTP primitive: `length` (default 6)/`masked`; value invariant — input length < `length` ⇔ `undefined`; handles `component:clear/reset/focus`. Intentionally uncontrolled (intermediate cell text lives in the lib).

`InputCitySchema` — type `input-city` (plan 506) — adds the region cascade picker: desktop cascader columns + mobile wheel branch (`useIsMobile`), orgDepth = province 0 / city 1 / district 2; echo path text via `extra.path` (provider-optional). Both extend the shared `OrgSelectSchema` contract and consume the org data-source protocol (`docs/architecture/org-data-source-protocol.md`): request scope vars `orgNodeId`/`orgDepth`/`searchQuery`/`orgPage`/`orgPageSize`/`orgValues`, `{nodes,total?,hasMore?}` envelope, shared normalizer + termination + error keys (`flux.form.org*Failed`) in `renderers/org/`. Handles: `component:clear/reset/focus/open`. NOTE: `sourceSearch` (org field) is distinct from select's `searchSource`.

### Interaction-Surface Fields（L4 交互残留，plan 513）

| Field       | Renderer  | 语义                                                                                                                                                    |
| ----------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `density`   | `table`   | 行高语义档 `'compact' \| 'default' \| 'relaxed'`（32/40/48px `--table-row-height-*` token 阶梯）；非 default 档根元素输出 `data-density` 并归零 body 竖向 padding；非法值回 default（plan 513 L4.1） |
| `keyboardReorder` | `kanban` | `boolean \| { enabled?, keys?: { prev?, next? } }`；缺省=现行为（键盘重排挂 `draggable` 门、Space+Arrow）；`true`/对象形与 `draggable` 解耦（keyboard-only），`false` 关闭；`keys` 用 `parseKeyCombo` 语法覆写移动键（`space` 别名已归一，plan 513 L4.5） |
| `selectedClass`  | `gantt`（task 数据字段） | 选中时追加到 bar 的字面 class（optionRow selectedClass 同构；`data-selected`/token CSS 不动，plan 513 L4.11b）                                                                                                            |
| `cardTemplate` params | `kanban`（region） | cardTemplate region 经 `render({ bindings })` 收到 `{ card, column, index }`，模板以 `${$slot.card.data.*}`/`${$slot.index}` 求值（plan 513 L4.8）                                                             |
| `columnSettings.draggable` | `table` | 接线：列设置面板行出现拖拽把手，drop 经 `orderedColumnsStatePath` 单写通道重排（与上移/下移同一写入口，plan 513 L4.11a）                                                                             |

## Industrial Package — @nop-chaos/flux-renderers-industrial

### Component Registration

```ts
import { registerScadaRenderers } from '@nop-chaos/flux-renderers-industrial';
// registry: RendererRegistry
registerScadaRenderers(registry);
````

Registers one renderer type: `scada-canvas`（category `industrial`）.

### Schema Types

| Schema              | Import path                                               |
| ------------------- | --------------------------------------------------------- |
| `ScadaCanvasSchema` | `@nop-chaos/flux-renderers-industrial` (barrel re-export) |

Field classification（design-renderer.md §5，I15.2 D-1 同步）: `config`（source-enabled，组态 JSON 单一字段）/`width`/`height`/`viewport`/`events` 为 prop；`loading`/`empty` 为 region。**`events` 注册为整体 prop（非 `events.*` event 规则）**——flux-compiler 无点号字段支持，schema 事件经 renderer 桥接 `createNormalizedActionEvent` + `helpers.dispatch` 派发。

### Key Hooks (internal to the package)

| Hook                   | Location                                 | Purpose                                          |
| ---------------------- | ---------------------------------------- | ------------------------------------------------ |
| `useScadaEngine`       | `renderer/hooks/use-scada-engine`        | 引擎生命周期（创建/resize/destroy/绑定域）       |
| `useScadaConfigSync`   | `renderer/hooks/use-scada-config-sync`   | config 同步（full reset / diff 增量）            |
| `useScadaPointsBridge` | `renderer/hooks/use-scada-points-bridge` | 点表 flux 轨桥接（useScopeSelector + 合帧）      |
| `useScadaEvents`       | `renderer/hooks/use-scada-events`        | 图元事件→action 派发 + hover 覆盖物驱动          |
| `useScadaHandles`      | `renderer/hooks/use-scada-handles`       | `component:*` 句柄注册（fit/center/.../destroy） |

### Component Handles（`component:<method>`）

`fit` / `center`（视口命令）、`getSymbols` / `getSymbol`（场景树只读，getSymbol 返回 leafer 属性面）、`setPointValue` / `getPointTable`（点表）、`exportConfig` / `importConfig`（序列化契约）、`destroy`。失败路径：`not-mounted` / `symbol-not-found` / `point-not-found` / `invalid-config`。

### Test Handle（e2e 程序化断言锚点）

`window.__flux_scada_<cid>`（cid 来自 `RendererResolvedProps.cid`）：`engine`（getSymbols/getSymbol/getSymbolProps/getViewport/getViewportPoint/...）、`tree`（render 帧事件）、`app`（sky 层覆盖物断言）、`getSymbol/getPointValue/getViewport/forceRender` + dev/test 批量注入 `setPointValues`。恒开（生产裁剪属 host 配置）；roadmap 测试纪律：canvas 一律 Playwright 程序化断言、禁截图、不引 node-canvas。

### Performance Red Lines

1 万点批量刷新合并帧（渲染增量 = 1）、10 万图元首屏 <2s / 拖动 ≥45fps / 内存 ≤320MB（`docs/analysis/industrial-hmi/benchmark-report.md` 口径）；点表刷新不逐点 setState 直刷 React。

### `scada-editor-canvas`（编辑态画布，E5–E9）

编辑态画布（`@nop-chaos/flux-renderers-industrial/editor`，`registerScadaEditorRenderers`）：基于 leafer-editor 的双态编辑器，**与运行态 `scada-canvas` 严格双态隔离**（R5：编辑操作不派发 `symbol:*` 运行事件）。

- **Schema**：`ScadaEditorCanvasSchema`。Props：`config`（组态 JSON，与 scada-canvas 同构）/ `width`/`height`/`mode`（`edit`↔`preview`）/ `commitPolicy`（缺省 `manual`）/ `viewport`。Regions：`palette`/`inspector`/`toolbox`/`statusBar`（缺省内置面板，host 可 override）。Events（整体 prop）：`onReady`/`onError`/`onSelectionChange`/`onModeChange`/`onSessionChange`/`onSave`/`onLoad`。
- **Component Handles**（合并注册 18 方法，plan 2026-08-07-1835-2 Phase 2 / P1-06）：**runtime 9** `fit`/`center`/`getSymbols`/`getSymbol`/`setPointValue`（编辑态 not-supported）/`getPointTable`（空）/`exportConfig`/`importConfig`/`destroy`（置 `data-status="destroyed"`）+ **编辑扩展 9** `save`/`load`/`addSymbol`/`removeSymbol`/`updateSymbol`/`group`/`ungroup`/`undo`/`redo`（均入 undo 栈，不派发 `symbol:*`）。失败路径（plan 2026-08-08-0900-2 Phase 3 / #36 双向对齐 `editor-errors.ts` registry）：**editor registry 9** `editor-mount-failed`/`invalid-node`/`duplicate-id`/`invalid-patch`/`invalid-config`/`empty-selection`/`not-a-group`/`no-undo`/`no-redo` + **runtime 共享 3** `not-mounted`/`symbol-not-found`/`invalid-config` + **handle-path 补充** `not-visible`（fit/center 返回 false 时抛，未入 editor registry）。注：`destroyed` 是 `data-status` 值（非失败路径码）。
- **契约接线**（plan 2026-08-07-1835-2 Phase 2）：`save`/`load` 派发 `scada-editor:save`/`load`（host `events.onSave`/`onLoad` 接收）；`commitPolicy:'auto'` → 编辑即持久化（notifySession 触发 save+onSave，事务期跳过）；controlled 推回（host 改 `config`→load、改 `mode`→switchMode）。
- **UI affordance + 键盘层**（Phase 3 / P1-B）：默认 toolbox 补 Delete/Group/Ungroup 按钮；canvas 键盘层 Delete/Ctrl+Z/Y/Ctrl+G/Ctrl+Shift+G/方向键（Shift=10px）；palette drop 落指针处。
- **Test Handle**：`window.__flux_scada_editor_<cid>`（与运行态 `__flux_scada_<cid>` 命名空间隔离）—— `session`（workingConfig/canUndo/canRedo/selection/mode）+ `engine`/`editor`/`app` + 操作方法 + `connection`/`undoRedo`/`toolbox` 子句柄。canvas 一律 Playwright 程序化断言、禁截图、不引 node-canvas。
- **Undo/Redo**：diff 命令栈（forward+inverse 增量，无全量快照，R4）；transform 事务节流（一拖拽 = 一 undo 步）；工具箱操作入栈。
- **编辑态包络**（R7 待人工最终确认）：拖拽 ≥30fps @ 选区 ≤1k（primary）/ 编辑操作 per-call <100ms / 内存 ≤320MB（`docs/analysis/industrial-hmi-editor/editing-envelope-2026-08-06.md` 裁定建议 + `editing-envelope-retest-2026-08-07.md` runtime 复测）。

## Responsive 结构断点 — @nop-chaos/flux-renderers-layout

`responsive` 容器：同一逻辑区域按视口断点渲染**一棵完整子树**（结构级响应式，区别于 `flex.responsiveDirection` 的样式级切换）。

```jsonc
{
  "type": "responsive",
  "variants": [
    {
      "key": "desktop",
      "min": "lg",
      "body": [
        /* 桌面树 */
      ],
    },
    {
      "key": "mobile",
      "body": [
        /* 默认树（无 bounds） */
      ],
    },
  ],
}
```

- `min`/`max`：命名断点（sm=640/md=768/lg=1024/xl=1280/2xl=1536）或任意 px；min 含、max 不含（`max-width: <max-1>px`）
- 匹配：声明顺序取第一个满足 bounds 的变体；无命中渲染第一个无 bounds 变体（默认树）
- 切换语义：整树卸载重建；scope 数据由页面层持有，切换不丢状态
- 检测：`useBreakpoints(queries)`（`@nop-chaos/ui`），无 matchMedia 环境（SSR/jsdom）回退默认变体
- 设计文档：`docs/architecture/responsive-and-renderer-enhancements.md`

## Layout Interaction — flex/container onClick

`flex` 与 `container`（`@nop-chaos/flux-renderers-basic`）支持 `onClick` 事件字段（`ActionSchema | ActionSchema[]`，声明于 `FlexSchema`/`ContainerSchema`），实现"行/块可点"的最小交互面：

- 事件挂载位置：flex 挂 `nop-flex` root div；container 挂 `nop-container` root div（非 `container-body`）。
- 接线模式与 button 相同：renderer 调用 `props.events.onClick?.(event)`，action 在节点 scope 上派发（`setValue`/`showToast`/`openDialog` 等均可）。
- 未声明 `onClick` 时不挂 handler，行为与旧版一致。
- 选中态等动态 UI 用 `visible: "${expr}"` 双渲染（选中版/未选中版）表达，`className` 是静态字符串、不支持表达式。
- 动态选中态依赖 scope 初始值：注入 `PAGE_DATA`（playground）或页面 `data`。

```jsonc
{
  "type": "flex",
  "testid": "sundial-nav-workbench",
  "onClick": { "action": "setValue", "args": { "path": "activeSection", "value": "workbench" } },
  "visible": "${activeSection !== 'workbench'}", // 未选中版；选中版用 ${activeSection === 'workbench'}
}
```

### Layout Extensions（plan 514）

| Schema                | Import path                                   | Core fields                                                                                                                                    |
| --------------------- | --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `ResizableSchema`     | `flux-renderers-layout/src/schemas`           | `direction`（horizontal/vertical）/`panels[].{key,defaultSize,min,max,body}`（flex-grow 权重）/`persistStatePath`（拖拽权重数组回写+挂载种子） |
| calendar `monthShape` | `flux-renderers-scheduling`（CalendarSchema） | `'resource'`（缺省排班矩阵）/`'grid'`（6 周纯选择网格，绕过空数据门）；`onDateSelect` payload `{date, inMonth}`，选中≠导航                     |

### Page Designer（L6 S2 MVP，plan 523）

| 包                                   | 职责                                                                                                                                                                                                                                                                                            |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@nop-chaos/page-designer-core`      | 纯逻辑：DesignerSession（六命令 + editor-core undo 栈）、xui:sid inject/strip round-trip（INV-A~F）、classifyNode（opaque-leaf 边界）、buildInspectorSchema（fields contract→form schema，editableProps 全覆盖；P4.2 迁 `@nop-chaos/flux-core` authoring 域，本包兼容再导出）、palette 三条过滤 |
| `@nop-chaos/page-designer-renderers` | React：palette-panel / canvas 真渲染+覆盖层（data-psid 锚点投影）/ inspector-panel（transient+commit 两段）/ structure-tree / json-source-view / page-designer-page                                                                                                                             |

入口：`#/page-designer`（designer 分组，lazy import，自持 registry 仅 basic/form/layout 三家族——六域 opaque-leaf 不可展开）。契约权威：`docs/components/page-designer/design-architecture.md`（S1）。

### Editor/Designer 八层契约（P5.1，plan 560）

| 家族        | 会话内核                   | Shell        | Manifest  | statusPath | 档位         |
| ----------- | -------------------------- | ------------ | --------- | ---------- | ------------ |
| flow        | 自研 history（豁免①）      | ✓            | ✓         | ✓          | 豁免 2.1     |
| page        | 隔离架构（豁免②）          | 豁免         | 豁免      | 豁免       | props 契约档 |
| report      | editor-core                | ✓            | ✓         | ✓          | 参照合规     |
| spreadsheet | editor-core                | ✓            | ✓         | ✓          | 参照合规     |
| word        | canvas-editor 引擎         | ✓            | ✓         | ✓          | 引擎内 undo  |
| scada       | editor-core（P1.1 facade） | ✓（P2.2）    | ✓（P3.1） | ✓（P3.3）  | 栈单源       |
| dashboard   | editor-core                | ✓（P2.1 前） | ✓（P3.1） | ✓（P3.3）  | 合规         |
| print       | editor-core（豁免②）       | 豁免         | 豁免      | 豁免       | props 契约档 |

契约权威：`docs/architecture/editor-designer-standard.md`（§2 八层 + §5 豁免登记表）；守卫：`pnpm check:designer-conformance`（scripts/check-designer-conformance.mjs，新家族接入即检查）。

### DevTools 插桩契约（M1，plan 2026-11-18-m1）

`RendererPlugin` 新钩子（flux-core `types/renderer-plugin.ts`，全部可选，无实现=零成本）：

- `afterAction?(outcome: ActionOutcome)` — flux-action-core dispatch settle 路径调用（成功/失败均回调）
- `onRender?(span: RenderSpan)` — flux-runtime resolveNodeProps resolve 段计时发射（有监听者才包装）
- `onExpressionEval?(trace: EvalTrace)` — runtime.evaluate 采样发射（`debugExpressionSamplingRate` 默认 0=关）

`RendererRuntime` 新方法：

| 方法                                         | 语义                                                                                                                                                                                                           |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `getStabilityTracker()`                      | StabilityTracker：`isStable()` / `whenStable(timeoutMs?)`（超时 resolve + degraded）/ `onChange(cb)` / `acquire(counter)`（fetch/stream/transition/suspense/scopeDebounce）/ `noteScopeWrite()`（50ms 去抖窗） |
| `registerStoreWriteObserver(obs)`            | 每次 `ScopeStore.setSnapshot` 广播 `{scopeId, revision, snapshot, change}`；注册表挂 host global（`__NOP_FLUX_STORE_WRITE_REGISTRY__`），多模块副本共享；返回取消函数；observer 抛错被吞 + console.error       |
| `getLiveScopeIds()` / `getActionRootScope()` | live scope 注册表（createChildScope 登记 / dispose 注销）与根 ScopeRef（ForestSnapshot 枚举用）                                                                                                                |

工厂输入新可选参数：`debugExpressionSamplingRate`、`debugScopeDebounceMs`。nop-debugger 消费：`ForestSnapshotCollector`（环形 200 + 结构共享）、`captureDomShadow`/`attachDomShadow`（M1 dom-shadow.ts）、store 日志总线（`updateEvent` diff + 4ms 尾帧合并、`getDisplayEvents`/`getFullEvent`、`buildLogTree`）、`__NOP_DEBUGGER_API__` V2（`getStability`/`getSnapshotAt`/`getSnapshotEpochs`，向后兼容可选方法）。契约权威：`docs/handbook/quick-reference.md` 本节 + `docs/research/2026-11-17-flux-devtools-design.md` §3/§4。

### DevTools 时间旅行 + 截图（M2，plan 2026-11-18-m2）

`__NOP_DEBUGGER_API__` V2 新增（全部可选，向后兼容）：`enterPreview(epoch): boolean`（活 DOM 覆盖层挂目标 DOM 影子 + "预览中"横幅，状态层只读不回写 store；捕获阶段 keydown/pointerdown 自动退出，pin 除外）、`leavePreview()`、`setPreviewPinned(pin)`（pin 跨事件保持）、`isPreviewActive()`、`screenshot(options?: {cid, selector, format: 'png'|'webp', scale, tag})`（S2 foreignObject 管线 → `ScreenshotResultWire`，sha-256 内容哈希，跨域/零尺寸经 `CaptureError{code}` 拒绝或 degraded）、`setAutoScreenshotMode('on-step'|'on-change'|'off')`（默认 off；on-step 挂 `action:end` 事件 `screenshotId`，DOM 签名未变复用上帧零二次光栅化）。

内核 API：`createPreviewController`（preview-controller.ts）、`captureScreenshotFromClone` / `createIncrementalCapturer` / `computeDomSignature` / `applyRedactionMask` / `CaptureError`（capture/screenshot.ts）、`diffForestSnapshots`（snapshot-repository.ts）。面板：timeline-tab scrub（`ndbg-timeline-scrub`/`ndbg-preview-range`/`ndbg-snapshot-diff`）。Suspense 计数：flux-react `registerSuspenseStabilityTracker(provider)`（host-global provider，playground 接线 runtime tracker；Suspense fallback 挂起期间持 `acquire('suspense')`）。

### DevTools 断言与视觉对比（M3，plan 2026-11-18-m3）

**效果/查询二分**：`dispatch(action)`（一次执行、不重试；`__NOP_DEBUGGER_API__.dispatch`）vs `waitFor(predicate)`（纯查询、可重试；默认 stableGate 每次重试前 whenStable）。每次失败重试发 `assertion` kind 日志（面板 timeline 可见 retry 次数 + 失败原因），超时 resolve `{ok:false, attempts, lastError}`（不 reject）。

`waitFor` 谓词（进程内 API，谓词函数不可跨窗口）：`{type:'cid', cid:number, state(inspect)=>bool}`（inspect = `NopComponentInspectResult`）、`{type:'scope', scopeId?, selector, until}`、`{type:'event', kind, match?}`、`{type:'stability'}`。跨窗口（e2e page.evaluate）用确定性 DSL：`waitForScopePath({path, op:'eq'|'ne'|'truthy'|'defined', value?})`（getIn 路径解析，不支持任意表达式）。`waitForVisual({baselineKey, maxDiffRatio})` 走异步对比。

视觉基线（capture/visual-diff.ts）：`yiqPixelDiffWithSize`（pixelmatch YIQ 算法自实现，threshold 0.1）；`createVisualDiffEngine`：`putBaseline({ignoreRegions})`（内存 Map；xui:visual-ignore 区域为内联 x/y/w/h 或 {cid}）、`compare` → `{match, diffRatio, regions(cid 聚合)} | {missing}`；尺寸不一致抛 `CaptureError{code:'size-mismatch'}`。automation 面：`compareScreenshot(key,{maxDiffRatio})`、`putBaseline({ignoreRegions})`（基于最近一次 `screenshot()` 产物，`fresh:true` 绕过增量复用）。

### DevTools Why 归因 + 依赖图 + 选择器（M4，plan 2026-11-18-m4）

`__NOP_DEBUGGER_API__.why(cid)` → `WhyResult`：`{verdict, confidence, parts[{category: meta|props|notRendered|reaction|data, verdict, confidence, limitations?}], evidence[{type:'epoch'|'cid'|'expression', target, label}], screenshotTag:'why:<verdict>'}`。五类编排：meta 复用 explainNodeMeta；props 走 explainNodeValue（field 表达式求值）、notRendered（visible=false / error boundary onError 日志）、reaction（`getReactionDebugSnapshot` 只读面）、data（`findFirstWriteEpoch({ring}, scopeId, path)` ForestSnapshot 历史反查——getIn 语义路径，淘汰返回 low+limitation）。why 返回带 `screenshotTag:'why:<verdict>'`，内核随后台发起 fresh 截图证据（失败 console.error 降级）。

依赖图（dependency-graph.ts）：`recordWriteEdge`（M1 写观察者 paths 逐条登记）/`recordReadEdge`（demand-time：explain dependencyPaths 在 why/inspect 时登记——span 级完整收集器 Deferred）/`recordDeriveEdge`；边 >2k → `degradedToPathQuery=true`（增量边清除，queryImpact 返回空 + 降级标记；Failure Path：无读边时仅遍历写边）。`queryDependencyImpact(path)` → `{cids, paths, degradedToPathQuery}`。

选择器（selector-suggest.ts）：`suggestSelector(cid)` 三级优先 `data-testid`（仓库实际产物）> `data-cid` > 最短唯一 CSS（id → tag.classes → nth-of-type 链），均做 document 级唯一性验证。面板 node-tab Why 区块（`ndbg-why-section`）输入 cid 触发归因/选择器展示。

### DevTools 录制回放 + 视频（M5，plan 2026-11-18-m5）

- 录制：`startRecording()` / `stopRecording()` → `DevSession` v1（M0 `dev-session.schema.json`）。输入源 = flux-action-core `ActionOutcome.event`（M5 起附带，白名单归一化：type + 可序列化自定义键，nativeEvent/target 等剥离）；envFrames 由 fetcher 装饰捕获（onApiFrame→recorder.recordApiFrame，requestInstanceId→schema requestId）；checkpoint 每 5 步（revisions + `stableStringify` 哈希，runtime 前缀 scopeKey 归一化以跨刷新比较）。
- 回放：`replaySession(session)` → `{steps, divergences[{step, path, expected, actual}]}`；确定性核心 = 逐输入 dispatch（bridge 合成 signal+scope ctx，回放进当前 live runtime——隔离回放 runtime 归 Deferred）+ checkpoint 哈希比对（分歧停驻，step=输入序号）+ 回放前 env coverage 校验（envFrame miss → step 0 divergence）；副作用 stub（navigate/dialog/print 记录不执行）。
- fake-clock（`fake-clock.ts`）：session.clock.events 非空时随回放 install→tick→uninstall（不常驻；live 录制的会话 clock.events 为空——fake-clock 录制接线归后续）。
- 视频：`recordVideo({fps})` / `stopRecordingVideo()` → `{mode:'media-recorder'|'keyframes', bytesBase64}`；逐帧解码截图回绘录制 canvas（bridge captureScreenshot 在 recordVideo 激活期间自动 onFrame→addFrame，`stopRecordingVideo` 返回 frameCount；低 fps 建议）；MediaRecorder/captureStream 不可用降级关键帧序列。
- 缓存：IndexedDB LRU <200MB（session-cache.ts，可注入存储适配器）。

### DevTools 生产诊断 + AI 修复输入（M7，plan 2026-11-18-m7）

`__FLUX_DEVTOOLS__` 构建宏（playground vite `({mode})` define：production=false 裁剪全量内核为同形状 no-op controller stub，dev/test=true；包级测试走 typeof 守卫 falsy=裁剪语义）。裁剪门禁：`check:devtools-tree-shake`（扫描 dist/assets 内核标记，dist 缺失 fail-loud；构建由 CI/发布流程先行）。

诊断包：`collectDiagnosticBundle()` → `{version, sessionId, session(脱敏 DevSession), keyframes(断言失败/why verdict/首末帧), patchAudit, uploadPath:'local'}`；`replayDiagnosticBundle(bundle)` → 复用 M5 replaySession（损坏包抛 `CaptureError{code:'bundle-invalid'}`）。AI 修复输入：`buildAiRepairInput({whyReport?, divergences?, visualDiff?, suggestedPatchArea?})` → `{kind:'ai-repair-input', evidence[]}`——**patch 建议类型定义在 nop-debugger 侧**（nop-debugger-ai 消费；ai-boundary 扫描标记串 + 反向依赖成环，方向不可反）。CDP 通道 A 与 gateway 上传 Deferred→M6。
