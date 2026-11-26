import type { RendererRegistry } from './types.js';
import type { SnapshotId } from './types/node-identity.js';

let nextSnapshotIdCounter = 0;

/**
 * Snapshot registries are retained for the lifetime of compiled trees that
 * reference them. Values are the (shared) registry objects, so the retained
 * set is bounded by distinct registries in use, not by compile count.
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
