import { signal } from 'alien-signals';
import type { KernelKey } from './kernel-contract.js';

/**
 * Phase-B signal backend record storage (WI11, design §2.1 双实现表「键空间」
 * row): one `signal()` cell per path key, created lazily on first access —
 * the `ScopeSignalRegistry` (`KernelKey`-keyed — the frozen contract key
 * space is consumed here). Reads/writes are synchronous `signal.get()` /
 * `signal.set()`; `has` is registry existence over *written* keys only, so a
 * bare read never materializes business existence.
 *
 * Notification does NOT ride alien-signals propagation: per design §2.1
 * semantics 6 the kernel-owned ordered subscription table is the notification
 * mechanism in BOTH backends (signal effect natural order is not the notify
 * order). alien-signals here is the record storage substrate; the kernel
 * flush loop, Z1/Z3 candidate indexing, collector-based `watch`/`computed`,
 * equals-aware pruning (default `Object.is`) and the fn-内禁写 assertion are
 * shared kernel machinery and behave identically across backends.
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
}

type SignalCell = {
  (): unknown;
  (value: unknown): void;
};

export function createSignalRecordStorage(): KernelRecordStorage {
  const cells = new Map<KernelKey, SignalCell>();
  const written = new Set<KernelKey>();

  function cellOf(key: KernelKey): SignalCell {
    let cell = cells.get(key);
    if (!cell) {
      cell = signal<unknown>(undefined) as SignalCell;
      cells.set(key, cell);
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
      return true;
    },
  };
}
