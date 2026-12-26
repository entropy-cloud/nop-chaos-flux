/**
 * Parameterized ProjectedScope implementation (WI3, design §2.2).
 *
 * One factory + one readonly-binding flavor replaces the five legacy scope
 * wrappers (projected-scope-store / projected-owner-scope / projected-inline-form's
 * scope half / readonly-scope-binding / draft-scope-store). All behavior
 * differences between the wrappers are expressed as callback options (Decision
 * D1); the readonly variant is the same implementation's `readOnly` branch, not
 * a second class. INTERNAL to `@nop-chaos/flux-runtime`: must not be exported
 * from the package barrel; cross-package callers reach it through the
 * `project()` extension attached to scopes by `scope.ts`.
 */
import type { ScopeChange, ScopeRef, ScopeStore, ScopeWriteMeta } from '@nop-chaos/flux-core';
import { getIn, parsePath } from '@nop-chaos/flux-core';
import type { ProjectedScope as ProjectedScopeContract } from './kernel-contract.js';
import { attachLocalsChannel, CHANNEL_KEY, getLocalsChannel } from './locals.js';
import { attachKernelExtensions } from './scope-kernel-extensions.js';

/** Options shape accepted by the `project()` extension on any ScopeRef. */
type ProjectExtensionOptions = Omit<CreateProjectedScopeOptions, 'base'> & {
  base?: ScopeRef;
};

/**
 * Attaches the internal `project()` extension (design §2.2 attachment
 * mechanism). Used for runtime scopes (scope.ts) and for projected scopes
 * themselves, so nested projections keep working.
 */
export function attachProjectExtension(scope: ScopeRef): void {
  const holder = scope as ScopeRef & {
    project?: (options: ProjectExtensionOptions) => ProjectedScope;
  };
  if (holder.project) {
    return;
  }
  holder.project = (options) =>
    createProjectedScope({ ...options, base: options.base ?? scope });
}

interface ReadonlyBindingOptions {
  /** Binding key exposed on the scope (e.g. `$form` / `$crud`). */
  key: string;
  /** Status summary getter backing `bindingKey` reads and overlays. */
  getSummary: () => unknown;
  /** Additional top-level bindings merged into the overlay (e.g. selection ids). */
  getExtraBindings?: () => Record<string, unknown>;
}

interface CreateProjectedScopeOptions {
  /** Scope used for store delegation, cache identity, fallback reads and write forwarding. */
  base: ScopeRef;
  /** Recorded `parent` linkage; defaults to `base.parent`. */
  parent?: ScopeRef;
  id?: string;
  path?: string;
  /** Copy identity/inherited members from `base` first (binding/draft shape). */
  spreadParent?: boolean;
  /** Reject writes (readonly variant); message label keeps call-site wording. */
  readOnly?: boolean;
  readOnlyLabel?: string;
  /** Re-project on every read (draft snapshots mutate without version ticks). */
  cache?: boolean;
  /** Own-snapshot projection backing `readOwn()`/`projection()`; the binding flavor supplies a default. */
  projection?: () => Record<string, unknown>;
  /** Version identity used together with the base snapshot for pruning. */
  version?: () => unknown;
  get?: (path: string) => unknown;
  has?: (path: string) => boolean;
  readOwn?: () => Record<string, unknown>;
  readVisible?: () => Record<string, unknown>;
  materializeVisible?: () => Record<string, unknown>;
  /** Map a projection-local write path to the base-scope path (default identity). */
  mapWritePath?: (path: string) => string;
  /** Custom write sink (draft local mutation); replaces parent forwarding. */
  update?: (path: string, value: unknown) => void;
  merge?: (data: Record<string, unknown>) => void;
  replace?: (data: Record<string, unknown>) => void;
  /** Local store mode: subscribers are notified via `notifyChange`, not the base store. */
  localStore?: boolean;
  /** Readonly binding flavor (`$form`/`$crud` overlay with summary versioning). */
  binding?: ReadonlyBindingOptions;
  /** Owner-scope flavor (`value`/`readOnly` payload projection over callbacks). */
  owner?: ProjectedOwnerCallbacks;
}

/**
 * Owner-scope callback family (design §2.2 ProjectedScope row): the
 * `value`/`readOnly`/extra-payload projection shape shared by the object-field /
 * variant-field / condition-builder / array-item containers.
 */
interface ProjectedOwnerCallbacks {
  getValue: () => unknown;
  setValue: (value: unknown) => void;
  getExtraPayload?: () => Record<string, unknown>;
  getNestedValue?: (path: string) => unknown;
  hasNestedValue?: (path: string) => boolean;
  setNestedValue?: (path: string, value: unknown) => void;
  getAdditionalPath?: (path: string) => unknown;
  hasAdditionalPath?: (path: string) => boolean;
  setAdditionalPath?: (path: string, value: unknown) => void;
  merge: (data: unknown) => void;
  replace: (data: unknown) => void;
}

type ProjectedScope = ProjectedScopeContract & {
  /** Local-store change publication; present only with `localStore: true`. */
  notifyChange?(change: ScopeChange): void;
};

const SET_SNAPSHOT_MESSAGE = 'Cannot set snapshot on projected scope store';

function throwReadOnlyWrite(label: string, path: string): never {
  throw new Error(
    path ? `Cannot update readOnly ${label} at path "${path}".` : `Cannot update readOnly ${label}.`,
  );
}

type SummaryVersion = unknown;

function hasOwnKey(record: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(record, key);
}

function summaryVersionEqual(left: SummaryVersion, right: SummaryVersion): boolean {
  if (Object.is(left, right)) {
    return true;
  }

  if (!left || !right || typeof left !== 'object' || typeof right !== 'object') {
    return false;
  }

  const leftRecord = left as { keys?: readonly string[]; values?: readonly unknown[] };
  const rightRecord = right as { keys?: readonly string[]; values?: readonly unknown[] };
  if (!leftRecord.keys || !rightRecord.keys || !leftRecord.values || !rightRecord.values) {
    return false;
  }

  if (leftRecord.keys.length !== rightRecord.keys.length) {
    return false;
  }

  for (let index = 0; index < leftRecord.keys.length; index += 1) {
    if (leftRecord.keys[index] !== rightRecord.keys[index]) {
      return false;
    }
    if (!Object.is(leftRecord.values[index], rightRecord.values[index])) {
      return false;
    }
  }

  return true;
}

function buildSummaryVersion(value: unknown): SummaryVersion {
  if (!value || typeof value !== 'object') {
    return value;
  }

  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return {
    keys,
    values: keys.map((key) => record[key]),
  };
}

function toVersionParts(version: SummaryVersion): { keys: string[]; values: unknown[] } {
  const candidate = version as { keys?: readonly string[]; values?: readonly unknown[] };
  return {
    keys: Array.isArray(candidate.keys) ? [...candidate.keys] : [],
    values: Array.isArray(candidate.values) ? [...candidate.values] : [],
  };
}

interface VersionedGetter {
  (value: unknown): SummaryVersion;
}

function createStableVersionGetter(): VersionedGetter {
  let lastValue: unknown;
  let lastStableVersion: SummaryVersion | undefined;
  return (value: unknown) => {
    if (lastStableVersion !== undefined && Object.is(lastValue, value)) {
      return lastStableVersion;
    }
    const nextVersion = buildSummaryVersion(value);
    if (lastStableVersion !== undefined && summaryVersionEqual(lastStableVersion, nextVersion)) {
      lastValue = value;
      return lastStableVersion;
    }
    lastValue = value;
    lastStableVersion = nextVersion;
    return nextVersion;
  };
}

export function createProjectedScope(
  options: CreateProjectedScopeOptions,
): ProjectedScope {
  const { base } = options;
  const readOnly = options.readOnly === true;
  const readOnlyLabel = options.readOnlyLabel ?? 'projected scope';
  const mapWritePath = options.mapWritePath ?? ((path: string) => path);
  const binding = options.binding;

  let lastBaseSnapshot: unknown;
  let lastVersion: unknown;
  let lastProjected: Record<string, unknown> | undefined;

  function readSnapshot(): Record<string, unknown> {
    if (options.cache === false) {
      return projection();
    }
    const baseSnapshot = base.store?.getSnapshot() ?? base.readVisible();
    const version = versionSink?.();
    if (
      lastProjected &&
      lastBaseSnapshot === baseSnapshot &&
      Object.is(lastVersion, version)
    ) {
      return lastProjected;
    }
    lastBaseSnapshot = baseSnapshot;
    lastVersion = version;
    lastProjected = projection();
    return lastProjected;
  }

  let resolveGet: ((path: string) => unknown) | undefined = options.get;
  let resolveHas: ((path: string) => boolean) | undefined = options.has;
  let resolveReadVisible: (() => Record<string, unknown>) | undefined = options.readVisible;
  let resolveMaterialize: (() => Record<string, unknown>) | undefined = options.materializeVisible;
  let versionSink: (() => unknown) | undefined = options.version;

  const owner = options.owner;
  let ownerPayload: (() => Record<string, unknown>) | undefined;
  let updateSink: ((path: string, value: unknown) => void) | undefined = options.update;
  let mergeSink: ((data: Record<string, unknown>) => void) | undefined = options.merge;
  let replaceSink: ((data: Record<string, unknown>) => void) | undefined = options.replace;

  if (owner) {
    ownerPayload = () => ({
      value: owner.getValue(),
      readOnly,
      ...(owner.getExtraPayload?.() ?? {}),
    });
    const buildPayload = ownerPayload;
    resolveGet = (path: string) => {
      if (!path) {
        return buildPayload();
      }
      if (path === 'value') {
        return owner.getValue();
      }
      if (path === 'readOnly') {
        return readOnly;
      }
      const extraPayload = owner.getExtraPayload?.();
      if (extraPayload && hasOwnKey(extraPayload, path)) {
        return extraPayload[path];
      }
      if (path.startsWith('value.')) {
        const nestedPath = path.slice('value.'.length);
        return owner.getNestedValue ? owner.getNestedValue(nestedPath) : getIn(owner.getValue(), nestedPath);
      }
      return owner.getAdditionalPath?.(path);
    };
    resolveHas = (path: string) => {
      if (!path || path === 'value' || path === 'readOnly') {
        return true;
      }
      const extraPayload = owner.getExtraPayload?.();
      if (extraPayload && hasOwnKey(extraPayload, path)) {
        return true;
      }
      if (path.startsWith('value.')) {
        const nestedPath = path.slice('value.'.length);
        if (owner.hasNestedValue) {
          return owner.hasNestedValue(nestedPath);
        }
        const nestedValue = owner.getNestedValue
          ? owner.getNestedValue(nestedPath)
          : getIn(owner.getValue(), nestedPath);
        return nestedValue !== undefined;
      }
      return owner.hasAdditionalPath?.(path) ?? false;
    };
    updateSink = (path: string, value: unknown) => {
      if (!path || path === 'value') {
        owner.setValue(value);
        return;
      }
      if (path.startsWith('value.')) {
        owner.setNestedValue?.(path.slice('value.'.length), value);
        return;
      }
      owner.setAdditionalPath?.(path, value);
    };
    mergeSink = owner.merge as (data: Record<string, unknown>) => void;
    replaceSink = owner.replace as (data: Record<string, unknown>) => void;
  }

  if (binding) {
    const getSummaryVersion = createStableVersionGetter();
    const getExtraVersion = createStableVersionGetter();
    const EMPTY_EXTRA_VERSION: SummaryVersion = { keys: [], values: [] };
    const getExtraBindings = binding.getExtraBindings;
    const extraVersionOf = (extra: Record<string, unknown> | undefined): SummaryVersion => {
      if (!extra || Object.keys(extra).length === 0) {
        return EMPTY_EXTRA_VERSION;
      }
      return getExtraVersion(extra);
    };
    let lastCombinedVersion: SummaryVersion | undefined;
    let lastCombinedSummaryVersion: SummaryVersion | undefined;
    let lastCombinedExtraVersion: SummaryVersion | undefined;
    const getCombinedVersion = (): SummaryVersion => {
      const summaryVersion = getSummaryVersion(binding.getSummary());
      const extraVersion = extraVersionOf(getExtraBindings?.());
      if (
        lastCombinedVersion &&
        Object.is(lastCombinedSummaryVersion, summaryVersion) &&
        Object.is(lastCombinedExtraVersion, extraVersion)
      ) {
        return lastCombinedVersion;
      }
      const summaryParts = toVersionParts(summaryVersion);
      const extraParts = toVersionParts(extraVersion);
      lastCombinedSummaryVersion = summaryVersion;
      lastCombinedExtraVersion = extraVersion;
      lastCombinedVersion = {
        keys: [...summaryParts.keys, ...extraParts.keys],
        values: [...summaryParts.values, ...extraParts.values],
      };
      return lastCombinedVersion;
    };

    versionSink = getCombinedVersion;
    resolveGet = (path: string) => {
      const segments = parsePath(path);
      if (segments[0] === binding.key) {
        if (segments.length === 1) {
          return binding.getSummary();
        }
        return getIn(binding.getSummary(), segments.slice(1).join('.'));
      }
      if (getExtraBindings) {
        const extra = getExtraBindings();
        if (path in extra) {
          return extra[path];
        }
      }
      return base.get(path);
    };
    resolveHas = (path: string) => {
      const segments = parsePath(path);
      if (segments[0] === binding.key) {
        if (segments.length === 1) {
          return true;
        }
        return getIn(binding.getSummary(), segments.slice(1).join('.')) !== undefined;
      }
      if (getExtraBindings) {
        const extra = getExtraBindings();
        if (path in extra) {
          return true;
        }
      }
      return base.has(path);
    };

    let lastParentVisible: Record<string, any> | undefined;
    let lastSummaryVersionForVisible: unknown;
    let lastExtraVersionForVisible: unknown;
    let cachedVisible: Record<string, any> | undefined;
    resolveReadVisible = () => {
      const parentVisible = base.readVisible();
      const summary = binding.getSummary();
      const summaryVersion = getSummaryVersion(summary);
      const extraBindings = getExtraBindings?.();
      const extraVersion = extraVersionOf(extraBindings);
      if (
        cachedVisible &&
        lastParentVisible === parentVisible &&
        summaryVersionEqual(lastSummaryVersionForVisible, summaryVersion) &&
        summaryVersionEqual(lastExtraVersionForVisible, extraVersion)
      ) {
        return cachedVisible;
      }
      lastParentVisible = parentVisible;
      lastSummaryVersionForVisible = summaryVersion;
      lastExtraVersionForVisible = extraVersion;
      const overlay = Object.create(parentVisible) as Record<string, any>;
      overlay[binding.key] = summary;
      if (extraBindings) {
        for (const [key, value] of Object.entries(extraBindings)) {
          overlay[key] = value;
        }
      }
      cachedVisible = overlay;
      return cachedVisible;
    };

    let lastParentMat: Record<string, any> | undefined;
    let lastSummaryVersionForMat: unknown;
    let lastExtraVersionForMat: unknown;
    let cachedMat: Record<string, any> | undefined;
    resolveMaterialize = () => {
      const parentMat = base.materializeVisible();
      const summary = binding.getSummary();
      const summaryVersion = getSummaryVersion(summary);
      const extraBindings = getExtraBindings?.();
      const extraVersion = extraVersionOf(extraBindings);
      if (
        cachedMat &&
        lastParentMat === parentMat &&
        summaryVersionEqual(lastSummaryVersionForMat, summaryVersion) &&
        summaryVersionEqual(lastExtraVersionForMat, extraVersion)
      ) {
        return cachedMat;
      }
      lastParentMat = parentMat;
      lastSummaryVersionForMat = summaryVersion;
      lastExtraVersionForMat = extraVersion;
      cachedMat = {
        ...parentMat,
        [binding.key]: summary,
        ...(extraBindings ?? {}),
      };
      return cachedMat;
    };
  }

  const projection =
    options.projection ??
    (binding
      ? () => ({
          ...base.readOwn(),
          [binding.key]: binding.getSummary(),
          ...(binding.getExtraBindings?.() ?? {}),
        })
      : ownerPayload ??
        (() => ({})));
  const listeners = new Set<(change: ScopeChange) => void>();
  let lastChange: ScopeChange = { paths: ['*'], kind: 'replace', revision: 0 };
  let revision = 0;
  const parentStore = base.store;
  const scopeObjectRef: { current?: ProjectedScopeContract } = {};
  // Projected wrappers share the base scope's locals channel (see the tail of
  // this factory). Readers on the wrapper see the channel's WRITABLE
  // LocalCell roots injected into the snapshot view (design §2.3 rule 2 —
  // `$_picker` / `$_crud.<id>` stay reachable through projected consumers);
  // readonly locals entries keep their pre-existing consumption channels
  // (scope.get / binding views) and are NOT injected here, so base-published
  // keys (e.g. `$form`) never leak into a projection's own data view.
  const overlayCache: { version: number; base: Record<string, unknown>; value: Record<string, unknown> | undefined } = {
    version: -1,
    base: {},
    value: undefined,
  };
  const scopeChannel = () => getLocalsChannel(scopeObjectRef.current);
  const overlayWithOwnChannel = (snapshot: Record<string, unknown>): Record<string, unknown> => {
    const channel = scopeChannel();
    if (!channel) {
      return snapshot;
    }
    const cellKeys = channel.keys().filter((key) => channel.hasCellRoot(key));
    if (cellKeys.length === 0) {
      return snapshot;
    }
    if (overlayCache.version === channel.version && overlayCache.base === snapshot) {
      return overlayCache.value as Record<string, unknown>;
    }
    const overlaid = channel.overlay(snapshot);
    const result: Record<string, unknown> = { ...snapshot };
    for (const key of cellKeys) {
      if (Object.prototype.hasOwnProperty.call(overlaid, key)) {
        result[key] = overlaid[key];
      }
    }
    overlayCache.version = channel.version;
    overlayCache.base = snapshot;
    overlayCache.value = result;
    return result;
  };
  const parentKernel =
    parentStore as (ScopeStore<Record<string, unknown>> & { __kernel__?: unknown }) | undefined;
  const kernelPassthrough = parentKernel?.__kernel__;
  const store: ScopeStore<Record<string, unknown>> | undefined =
    options.localStore || parentStore
      ? {
          // WI7: kernel passthrough so computed/watch attach on projected
          // scopes resolves the base kernel (same notification surface as the
          // delegated `subscribe` below).
                    ...(kernelPassthrough && !options.localStore ? { __kernel__: kernelPassthrough } : {}),
          getSnapshot: () => overlayWithOwnChannel(readSnapshot()),
          getLastChange() {
            return options.localStore ? lastChange : parentStore?.getLastChange();
          },
          setSnapshot() {
            throw new Error(SET_SNAPSHOT_MESSAGE);
          },
          subscribe(listener) {
            if (options.localStore) {
              listeners.add(listener);
              return () => {
                listeners.delete(listener);
              };
            }
            return parentStore?.subscribe(listener) ?? (() => undefined);
          },
        }
      : undefined;

  function notifyChange(change: ScopeChange): void {
    revision += 1;
    lastChange = {
      paths: change.paths?.length ? change.paths : ['*'],
      kind: change.kind ?? 'update',
      sourceScopeId: change.sourceScopeId,
      revision,
    };
    for (const listener of [...listeners]) {
      listener(lastChange);
    }
  }

  function readVisible(): Record<string, unknown> {
    return overlayWithOwnChannel(resolveReadVisible ? resolveReadVisible() : readSnapshot());
  }

  function materializeVisible(): Record<string, unknown> {
    return overlayWithOwnChannel(resolveMaterialize ? resolveMaterialize() : readSnapshot());
  }

  const members = {
    id: options.id ?? base.id,
    path: options.path ?? base.path,
    parent: options.parent ?? base.parent,
    store,
    readOnly,
    get(path: string) {
      if (resolveGet) {
        return resolveGet(path);
      }
      const channel = scopeChannel();
      const head = parsePath(path)[0];
      if (head && channel?.hasKey(head)) {
        const resolved = channel.resolve(path);
        if (!(resolved.cellRoot && resolved.value === undefined)) {
          return resolved.value;
        }
      }
      return base.get(path);
    },
    has(path: string) {
      if (resolveHas) {
        return resolveHas(path);
      }
      const channel = scopeChannel();
      const head = parsePath(path)[0];
      if (head && channel?.hasKey(head)) {
        return channel.exists(path);
      }
      return base.has(path);
    },
    readOwn() {
      return options.readOwn ? options.readOwn() : readSnapshot();
    },
    readVisible,
    materializeVisible,
    update(path: string, value: unknown, meta?: ScopeWriteMeta) {
      if (readOnly) {
        throwReadOnlyWrite(readOnlyLabel, path);
      }
      if (updateSink) {
        updateSink(path, value);
        return;
      }
      base.update(mapWritePath(path), value, meta);
    },
    ...((options.merge || mergeSink || !options.spreadParent)
      ? {
          merge(data: Record<string, unknown>, meta?: ScopeWriteMeta) {
            if (readOnly) {
              throwReadOnlyWrite(readOnlyLabel, '');
            }
            if (mergeSink) {
              mergeSink(data);
              return;
            }
            base.merge(data, meta);
          },
        }
      : {}),
    ...((options.replace || replaceSink || !options.spreadParent)
      ? {
          replace(data: Record<string, unknown>, meta?: ScopeWriteMeta) {
            if (readOnly) {
              throwReadOnlyWrite(readOnlyLabel, '');
            }
            if (replaceSink) {
              replaceSink(data);
              return;
            }
            base.replace?.(data, meta);
          },
        }
      : {}),
    projection() {
      return readSnapshot();
    },
    mapWritePath(path: string) {
      return mapWritePath(path);
    },
    ...(options.localStore ? { notifyChange } : {}),
  };

  const scopeObject = options.spreadParent
    ? ({ ...base, ...members } as unknown as ProjectedScope)
    : (members as unknown as ProjectedScope);

  // Accessor (object spread would collapse getters into static values).
  Object.defineProperty(scopeObject, 'value', {
    get() {
      return readVisible();
    },
    enumerable: true,
    configurable: true,
  });

  // Non-enumerable internal marker for diagnostics without polluting spreads.
  Object.defineProperty(scopeObject, '__projectedScope__', {
    value: true,
    enumerable: false,
    configurable: true,
  });
  // Non-enumerable base pointer (diagnostics / internal consumers walking to
  // the owning storage scope; spreads never copy it).
  Object.defineProperty(scopeObject, '__projectedBase__', {
    value: base,
    enumerable: false,
    configurable: true,
    writable: true,
  });

  attachProjectExtension(scopeObject);
  attachKernelExtensions(scopeObject);
  // Projected wrappers share the base scope's locals channel: per-wrapper
  // channels would fork cell state across the per-render wrapper identity
  // churn this factory participates in (picker/crud published scopes).
  attachLocalsChannel(scopeObject as ScopeRef);
  const baseChannel = attachLocalsChannel(base as ScopeRef);
  Object.defineProperty(scopeObject, CHANNEL_KEY, {
    value: baseChannel,
    enumerable: false,
    configurable: true,
    writable: true,
  });
  const baseNotify = (
    base as ScopeRef & { __notifyLocalsWrite__?: (paths: string[]) => void }
  ).__notifyLocalsWrite__;
  if (baseNotify) {
    Object.defineProperty(scopeObject, '__notifyLocalsWrite__', {
      value: baseNotify,
      enumerable: false,
      configurable: true,
      writable: true,
    });
  }
  scopeObjectRef.current = scopeObject;

  return scopeObject;
}
