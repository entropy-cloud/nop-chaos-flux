import { effect, signal } from 'alien-signals';
import { normalizeRootPath } from '@nop-chaos/flux-core';
import type { KernelKey } from './kernel-contract.js';

/**
 * Phase-B signal backend record storage (WI11, design §2.1 双实现表「键空间」
 * row): one `signal()` cell per path key, created lazily on first access —
 * the `ScopeSignalRegistry` (`KernelKey`-keyed — the frozen contract key
 * space is consumed here). Reads/writes are synchronous `signal.get()` /
 * `signal.set()`; `has` is registry existence over *written* keys only, so a
 * bare read never materializes business existence.
 *
 * WI6 signal-graph track: invalidation DECISIONS for kernel-managed
 * `watch`/`computed` entries ride alien-signals dependency edges — the
 * optional `subscribeRoots` capability arms one `effect` per entry over
 * per-root aggregate cells, and an upstream write propagates through the
 * edge to mark the entry invalid. Notification does NOT ride alien-signals:
 * per design §2.1 semantics 6 the kernel-owned ordered subscription table
 * remains the notification mechanism in BOTH backends (signal effect natural
 * order is not the notify order). The kernel flush loop, Z1/Z3 candidate
 * indexing, collector-based dependency recording (diagnostics face), the
 * recheck verification, equals-aware pruning (default `Object.is`) and the
 * fn-内禁写 assertion are shared kernel machinery and behave identically
 * across backends.
 */
export interface KernelRecordStorage<K extends KernelKey = KernelKey> {
  /** Raw synchronous record read (kernel `get` body after dep tracking). */
  read(key: K): unknown;
  /** Existence check over written keys (kernel `has` body). */
  has(key: K): boolean;
  /**
   * Synchronous write; `Object.is`-equal writes are skipped. Returns whether
   * the record actually mutated — the kernel only queues flush work on real
   * mutations (stage-A writeRecord semantics, byte-equivalent).
   */
  write(key: K, value: unknown): boolean;
  /**
   * WI6 signal-graph capability (optional — the stage-A replica deliberately
   * does not provide it; the cross-backend differential locks behavior, not
   * mechanism): arm an alien-signals `effect` subscribing to the per-root
   * aggregate cells of the given root-normalized paths. Each later write
   * under any of those roots propagates through the edge and invokes
   * `notify` exactly per propagation; the returned disposer stops the
   * effect. `notify` is never invoked by the arming run itself.
   */
  subscribeRoots?(roots: readonly string[], notify: () => void): () => void;
}

type SignalCell = {
  (): unknown;
  (value: unknown): void;
};

export function createSignalRecordStorage(): KernelRecordStorage {
  const cells = new Map<KernelKey, SignalCell>();
  const rootCells = new Map<string, SignalCell>();
  const written = new Set<KernelKey>();

  function cellOf(key: KernelKey): SignalCell {
    let cell = cells.get(key);
    if (!cell) {
      cell = signal<unknown>(undefined) as SignalCell;
      cells.set(key, cell);
    }
    return cell;
  }

  function rootCellOf(root: string): SignalCell {
    let cell = rootCells.get(root);
    if (!cell) {
      cell = signal<unknown>(undefined) as SignalCell;
      rootCells.set(root, cell);
    }
    return cell;
  }

  return {
    read(key: KernelKey): unknown {
      return cellOf(key)();
    },
    has(key: KernelKey): boolean {
      return written.has(key);
    },
    write(key: KernelKey, value: unknown): boolean {
      if (Object.is(cellOf(key)(), value)) {
        return false;
      }
      written.add(key);
      cellOf(key)(value);
      const root = normalizeRootPath(key);
      if (root) rootCellOf(root)(value);
      return true;
    },
    subscribeRoots(roots: readonly string[], notify: () => void): () => void {
      const cells = roots.map(rootCellOf);
      let armed = false;
      let stopped = false;
      const stop = effect(() => {
        for (const cell of cells) {
          cell();
        }
        if (armed) {
          notify();
        }
      });
      armed = true;
      return () => {
        if (stopped) {
          return;
        }
        stopped = true;
        stop?.();
      };
    },
  };
}
