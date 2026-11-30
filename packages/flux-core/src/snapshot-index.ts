import type { RendererRegistry } from './types.js';
import type { SnapshotId } from './types/node-identity.js';

let nextSnapshotIdCounter = 0;

/**
 * Snapshot registries are retained for the lifetime of compiled trees that
 * reference them. One SnapshotId is minted per `compile()` call, so without a
 * release step the map grows with compile count (P1-MA1.1-001). Call
 * {@link releaseSnapshotRegistry} at the end of the consuming tree's lifecycle
 * (flux-react schema-renderer effect cleanup) to reclaim the entry.
 */
const snapshotRegistries = new Map<SnapshotId, RendererRegistry>();

export function createSnapshotId(): SnapshotId {
  return ++nextSnapshotIdCounter as SnapshotId;
}

export function recordSnapshotRegistry(id: SnapshotId, registry: RendererRegistry): void {
  snapshotRegistries.set(id, registry);
}

export function getSnapshotRegistry(id: SnapshotId): RendererRegistry | undefined {
  return snapshotRegistries.get(id);
}

export function releaseSnapshotRegistry(id: SnapshotId): boolean {
  return snapshotRegistries.delete(id);
}

export function snapshotRegistrySize(): number {
  return snapshotRegistries.size;
}
