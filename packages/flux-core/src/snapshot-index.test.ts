import { describe, expect, it } from 'vitest';
import type { RendererRegistry } from './types.js';
import {
  createSnapshotId,
  getSnapshotRegistry,
  recordSnapshotRegistry,
  releaseSnapshotRegistry,
  releaseSnapshotsOfOwner,
  snapshotRegistrySize,
} from './snapshot-index.js';

function fakeRegistry(): RendererRegistry {
  return {
    register: () => {},
    get: () => undefined,
  } as unknown as RendererRegistry;
}

describe('snapshot-index release (P1-MA1.1-001)', () => {
  it('records snapshots so lookups resolve', () => {
    const id = createSnapshotId();
    const registry = fakeRegistry();
    recordSnapshotRegistry(id, registry);
    expect(getSnapshotRegistry(id)).toBe(registry);
  });

  it('grows the authoritative map per compile before release (leak proof)', () => {
    const before = snapshotRegistrySize();
    const ids = Array.from({ length: 16 }, () => {
      const id = createSnapshotId();
      recordSnapshotRegistry(id, fakeRegistry());
      return id;
    });
    expect(snapshotRegistrySize()).toBe(before + 16);
    expect(ids).toHaveLength(16);
  });

  it('release reclaims the snapshot entry and makes later lookups fail', () => {
    const id = createSnapshotId();
    const registry = fakeRegistry();
    recordSnapshotRegistry(id, registry);
    const before = snapshotRegistrySize();
    expect(releaseSnapshotRegistry(id)).toBe(true);
    expect(snapshotRegistrySize()).toBe(before - 1);
    expect(getSnapshotRegistry(id)).toBeUndefined();
  });

  it('release of an unknown id is a reported no-op', () => {
    const unknownId = createSnapshotId();
    expect(releaseSnapshotRegistry(unknownId)).toBe(false);
  });

  it('release is idempotent per id', () => {
    const id = createSnapshotId();
    recordSnapshotRegistry(id, fakeRegistry());
    expect(releaseSnapshotRegistry(id)).toBe(true);
    expect(releaseSnapshotRegistry(id)).toBe(false);
  });

  it('releaseSnapshotsOfOwner reclaims exactly the ids of one owner, leaving sibling owners live (arm4 R1)', () => {
    const registry = fakeRegistry();
    const ownerA = {};
    const ownerB = {};
    const aIds = [createSnapshotId(), createSnapshotId()].map((id) => {
      recordSnapshotRegistry(id, registry, ownerA);
      return id;
    });
    const bId = createSnapshotId();
    recordSnapshotRegistry(bId, registry, ownerB);
    const before = snapshotRegistrySize();

    releaseSnapshotsOfOwner(ownerA);
    expect(snapshotRegistrySize()).toBe(before - aIds.length);
    for (const id of aIds) {
      expect(getSnapshotRegistry(id)).toBeUndefined();
    }
    expect(getSnapshotRegistry(bId)).toBe(registry);

    releaseSnapshotsOfOwner(ownerA);
    expect(snapshotRegistrySize()).toBe(before - aIds.length);
  });
});
