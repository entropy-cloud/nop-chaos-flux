import type {
  EvalContext,
  ScopeDependencyCollector,
  ScopeDependencySet,
  ScopeRef,
} from '@nop-chaos/flux-core';
import { getIn, normalizeRootPath, parsePath } from '@nop-chaos/flux-core';

export function createEvalContext(scope: ScopeRef): EvalContext {
  let materialized: Record<string, any> | undefined;
  // FW-10: kernel-backed store marker (WI7 `__kernel__` non-enumerable
  // marker carried across store wrappers). The leaf gate's skip branch must
  // keep the enclosing kernel tracker's recorded dependency set armed: a
  // skipped leaf performs no scope reads, so without a tracked read the
  // enclosing computed/watch would finalize a shrunk dep set. For
  // kernel-backed stores the enclosing tracker's stable read key is the
  // snapshot record — one tracked `getSnapshot()` read re-arms it (this
  // preserves the pre-gate notification semantics byte-identically: the
  // graph-track edge keys are record keys, so business-root re-records would
  // arm a dead edge and silently swallow invalidations). Falls back to the
  // ambient collector for collector-tracked channels (business paths there
  // are matched against change paths, so re-recording the leaf's stored
  // dependency roots is the correct caliber).
  const kernelBacked = (
    scope.store as (ScopeRef['store'] & { __kernel__?: object }) | undefined
  )?.__kernel__ !== undefined;

  const context: EvalContext = {
    resolve(path: string) {
      return scope.get(path);
    },
    has(path: string) {
      return scope.has(path);
    },
    materialize() {
      if (!materialized) {
        materialized = scope.materializeVisible();
      }

      return materialized;
    },
    peekChange() {
      // Prefer the untracked peek (FW-10): a tracked getLastChange() read
      // (kernel-scope-store routes it through kernel.get) would pollute the
      // enclosing kernel tracker's recorded dependency set with the
      // 'lastChange' record key — which never appears in flush change paths,
      // silently disarming the enclosing computed.
      const store = scope.store;
      if (!store) {
        return undefined;
      }
      const change = store.peekLastChange ? store.peekLastChange() : store.getLastChange();
      return change ? { change, tracksWrites: store.lastChangeTracksWrites === true } : undefined;
    },
    recordDependency(path: string) {
      if (kernelBacked) {
        // Tracked snapshot read: keeps the enclosing kernel tracker's dep on
        // the snapshot record alive (pre-gate behavior) without any formula
        // work. `path` is intentionally unused on this channel — the kernel
        // tracker caliber is record keys, not business paths.
        scope.store?.getSnapshot();
        return;
      }
      context.collector?.recordPath(path);
    },
  };

  return context;
}

function normalizeTrackedPath(path: string): string | undefined {
  return normalizeRootPath(path);
}

export function createScopeDependencyCollector(): {
  collector: ScopeDependencyCollector;
  finalize(): ScopeDependencySet;
} {
  const paths = new Set<string>();
  let wildcard = false;
  let broadAccess = false;

  return {
    collector: {
      recordPath(path: string) {
        const normalized = normalizeTrackedPath(path);

        if (!normalized || wildcard) {
          return;
        }

        paths.add(normalized);
      },
      recordWildcard() {
        wildcard = true;
        broadAccess = true;
        paths.clear();
      },
    },
    finalize() {
      return {
        paths: wildcard ? ['*'] : Array.from(paths).sort(),
        wildcard,
        broadAccess,
      };
    },
  };
}

function isEvalContext(input: EvalContext | object): input is EvalContext {
  return (
    typeof input === 'object' &&
    input !== null &&
    'resolve' in input &&
    typeof (input as EvalContext).resolve === 'function' &&
    'has' in input &&
    typeof (input as EvalContext).has === 'function' &&
    'materialize' in input &&
    typeof (input as EvalContext).materialize === 'function'
  );
}

function createObjectEvalContext(data: object): EvalContext {
  const record = data as Record<string, any>;

  return {
    resolve(path: string) {
      return getIn(record, path);
    },
    has(path: string) {
      const segments = parsePath(path);
      let current: unknown = record;

      for (const segment of segments) {
        if (current == null || typeof current !== 'object' || !(segment in current)) {
          return false;
        }

        current = (current as Record<string, unknown>)[segment];
      }

      return true;
    },
    materialize() {
      return record;
    },
  };
}

function isScopeRef(input: unknown): input is ScopeRef {
  return (
    typeof input === 'object' &&
    input !== null &&
    'get' in input &&
    typeof (input as ScopeRef).get === 'function' &&
    'has' in input &&
    typeof (input as ScopeRef).has === 'function' &&
    'readVisible' in input &&
    typeof (input as ScopeRef).readVisible === 'function'
  );
}

function toEvalContext(input: EvalContext | ScopeRef | object): EvalContext {
  if (isEvalContext(input)) {
    return input;
  }
  if (isScopeRef(input)) {
    return createEvalContext(input);
  }
  return createObjectEvalContext(input);
}

// createFormulaScope removed (plan 2026-09-28-6 P14 dead-code adjudication):
// zero production call sites; the proxy-tracking scope is superseded by the
// compiled-value evaluation pipeline (evaluate.ts + toEvalContext).

export { toEvalContext };
