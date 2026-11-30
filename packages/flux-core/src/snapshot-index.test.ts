import { describe, expect, it } from 'vitest';
import type { RendererRegistry } from './types.js';
import {
  createSnapshotId,
  getSnapshotRegistry,
  recordSnapshotRegistry,
  releaseSnapshotRegistry,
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
});
