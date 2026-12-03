import type { RendererRegistry } from './types.js';
import type { SnapshotId } from './types/node-identity.js';

let nextSnapshotIdCounter = 0;

/**
 * Snapshot registries are retained for the lifetime of compiled trees that
 * reference them. One SnapshotId is minted per `compile()` call, so without a
 * release step the map grows with compile count (P1-MA1.1-001).
 *
 * arm4 R1 (P1-MA2.1-001): a reverse index groups ids by compiler owner token,
 * so one runtime teardown reclaims exactly the snapshots ITS compiler minted
 * via {@link releaseSnapshotsOfOwner} — fragment/dialog compiles included —
 * without touching entries of other runtimes. The registry object is NOT a
 * safe group key: the default createSchemaRenderer pattern shares one registry
 * across runtime recreations, so a per-registry release would sweep live
 * snapshots of sibling runtimes. The per-id forward map stays strong (no
 * GC-flaky lookups); release semantics for the root channel (P1-MA1.1-001)
 * and compile error paths are unchanged.
 */
const snapshotRegistries = new Map<SnapshotId, RendererRegistry>();
const ownerSnapshotIds = new WeakMap<object, Set<SnapshotId>>();

export function createSnapshotId(): SnapshotId {
  return ++nextSnapshotIdCounter as SnapshotId;
}

export function recordSnapshotRegistry(
  id: SnapshotId,
  registry: RendererRegistry,
  owner?: object,
): void {
  snapshotRegistries.set(id, registry);
  if (owner) {
    let ids = ownerSnapshotIds.get(owner);
    if (!ids) {
      ids = new Set();
      ownerSnapshotIds.set(owner, ids);
    }
    ids.add(id);
  }
}

export function getSnapshotRegistry(id: SnapshotId): RendererRegistry | undefined {
  return snapshotRegistries.get(id);
}

export function releaseSnapshotRegistry(id: SnapshotId): boolean {
  return snapshotRegistries.delete(id);
}

/** Reclaim every snapshot index entry minted by the compiler owning `owner`. */
export function releaseSnapshotsOfOwner(owner: object): void {
  const ids = ownerSnapshotIds.get(owner);
  if (!ids) {
    return;
  }
  for (const id of ids) {
    snapshotRegistries.delete(id);
  }
  ownerSnapshotIds.delete(owner);
}

export function snapshotRegistrySize(): number {
  return snapshotRegistries.size;
}
