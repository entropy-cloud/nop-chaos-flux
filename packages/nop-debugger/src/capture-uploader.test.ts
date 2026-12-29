import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createSessionCache } from './session-cache.js';
import { createCaptureUploader, type CaptureUploadStore } from './capture-uploader.js';
import type { CaptureUploadParams } from './protocol/types.js';

function capture(id: string): CaptureUploadParams {
  return { id, kind: 'screenshot', encoding: 'base64', bytes: 'AAAA', mime: 'image/png' };
}

function memoryStore(): CaptureUploadStore & { dump(): Map<string, unknown> } {
  const map = new Map<string, unknown>();
  return {
    async putRecord(key, value) {
      map.set(key, JSON.parse(JSON.stringify(value ?? null)));
    },
    async getRecord(key) {
      return (map.get(key) as unknown) ?? null;
    },
    async deleteRecord(key) {
      map.delete(key);
    },
    async recordKeys() {
      return Array.from(map.keys());
    },
    dump() {
      return map;
    },
  };
}

function queueMicroFlush(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

describe('capture-uploader', () => {
  let upload: ReturnType<typeof vi.fn>;
  let uploaded: Array<{ mediaId: string; url: string }>;

  beforeEach(() => {
    upload = vi.fn();
    uploaded = [];
  });

  it('uploads immediately on success and delivers CaptureUploadResult via callback', async () => {
    upload.mockResolvedValue({ mediaId: 'm-1', url: 'oss://m/1' } as never);
    const uploader = createCaptureUploader({
      upload: upload as never,
      onUploaded: (result) => uploaded.push(result as { mediaId: string; url: string }),
    });
    uploader.enqueue(capture('c-1'));
    await queueMicroFlush();
    expect(upload).toHaveBeenCalledTimes(1);
    expect(uploaded).toEqual([{ mediaId: 'm-1', url: 'oss://m/1' }]);
    expect(uploader.pendingCount()).toBe(0);
    expect(uploader.uploadedCount()).toBe(1);
  });

  it('dispose stops an in-flight retry loop from re-scheduling uploads (arm4 P1-MA1.3-005)', async () => {
    upload.mockRejectedValue(new Error('gateway down'));
    const uploader = createCaptureUploader({
      upload: upload as never,
      maxAttempts: 99,
      baseDelayMs: 0,
    });
    uploader.enqueue(capture('c-dispose'));
    await queueMicroFlush();
    const attemptsAtDispose = upload.mock.calls.length;
    uploader.dispose();

    // Without the disposed flag the pump's backoff timer would retry forever.
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(upload.mock.calls.length).toBe(attemptsAtDispose);
  });

  it('persists failed uploads locally and keeps the local queue order', async () => {
    const store = memoryStore();
    upload.mockRejectedValueOnce(new Error('gateway down'));
    upload.mockRejectedValueOnce(new Error('gateway down'));
    upload.mockResolvedValue({ mediaId: 'm', url: 'oss://m' });
    const uploader = createCaptureUploader({ upload: upload as never, store, baseDelayMs: 0 });
    uploader.enqueue(capture('c-1'));
    await queueMicroFlush();
    expect(uploader.pendingCount()).toBe(1);
    expect(Array.from(store.dump().keys())).toEqual(['up:c-1']);

    uploader.enqueue(capture('c-2'));
    await vi.waitFor(() => {
      expect(uploader.uploadedCount()).toBe(2);
    });
    expect(store.dump().size).toBe(0);
    const sentIds = upload.mock.calls.map((call) => (call[0] as CaptureUploadParams).id);
    expect(sentIds).toEqual(['c-1', 'c-1', 'c-1', 'c-2']);
  });

  it('drops an item after max attempts and reports the drop', async () => {
    upload.mockRejectedValue(new Error('still down'));
    const dropped: Array<{ id: string; attempts: number }> = [];
    const uploader = createCaptureUploader({
      upload: upload as never,
      maxAttempts: 3,
      baseDelayMs: 0,
      onDropped: (params, attempts) => dropped.push({ id: params.id, attempts }),
    });
    uploader.enqueue(capture('c-9'));
    await vi.waitFor(() => {
      expect(dropped.length).toBe(1);
    });
    expect(dropped[0]).toEqual({ id: 'c-9', attempts: 3 });
    expect(uploader.droppedCount()).toBe(1);
    expect(uploader.pendingCount()).toBe(0);
  });

  it('uses exponential backoff between attempts', async () => {
    vi.useFakeTimers();
    try {
      upload.mockRejectedValue(new Error('down'));
      const uploader = createCaptureUploader({ upload: upload as never, maxAttempts: 3, baseDelayMs: 100 });
      uploader.enqueue(capture('c-1'));
      await vi.advanceTimersByTimeAsync(0);
      expect(upload).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(99);
      expect(upload).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);
      expect(upload).toHaveBeenCalledTimes(2);
      await vi.advanceTimersByTimeAsync(199);
      expect(upload).toHaveBeenCalledTimes(2);
      await vi.advanceTimersByTimeAsync(1);
      expect(upload).toHaveBeenCalledTimes(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it('restores persisted items FIFO and replays them on recovery', async () => {
    const store = memoryStore();
    await store.putRecord('up:a', { params: capture('a'), attempts: 1 });
    await store.putRecord('up:b', { params: capture('b'), attempts: 2 });
    upload.mockResolvedValue({ mediaId: 'm', url: 'oss://m' });
    const uploader = createCaptureUploader({ upload: upload as never, store });
    await uploader.restore();
    expect(uploader.pendingCount()).toBe(2);
    uploader.flush();
    await vi.waitFor(() => {
      expect(uploader.uploadedCount()).toBe(2);
    });
    const sentIds = upload.mock.calls.map((call) => (call[0] as CaptureUploadParams).id);
    expect(sentIds).toEqual(['a', 'b']);
    expect(store.dump().size).toBe(0);
    expect(uploader.pendingCount()).toBe(0);
  });

  it('restore keeps numeric FIFO order across 10+ persisted items (regression: lexicographic sort)', async () => {
    const store = memoryStore();
    const ids = Array.from({ length: 12 }, (_, i) => `cap-${i + 1}`);
    for (const id of ids) {
      await store.putRecord(`up:${id}`, { params: capture(id), attempts: 0 });
    }
    upload.mockResolvedValue({ mediaId: 'm', url: 'oss://m' });
    const uploader = createCaptureUploader({ upload: upload as never, store });
    await uploader.restore();
    uploader.flush();
    await vi.waitFor(() => {
      expect(uploader.uploadedCount()).toBe(12);
    });
    const sentIds = upload.mock.calls.map((call) => (call[0] as CaptureUploadParams).id);
    expect(sentIds).toEqual(ids);
  });

  it('restore drops persisted records that are not valid captures', async () => {
    const store = memoryStore();
    await store.putRecord('up:junk', { nonsense: true });
    upload.mockResolvedValue({ mediaId: 'm', url: 'oss://m' });
    const uploader = createCaptureUploader({ upload: upload as never, store });
    await uploader.restore();
    expect(uploader.pendingCount()).toBe(0);
    expect(store.dump().size).toBe(0);
  });

  it('quota interaction: LRU eviction can drop persisted upload records without breaking the uploader', async () => {
    const tinyQuotaCache = createSessionCache(undefined, 10);
    upload.mockRejectedValue(new Error('down'));
    const uploader = createCaptureUploader({
      upload: upload as never,
      store: tinyQuotaCache,
      maxAttempts: 2,
      baseDelayMs: 0,
    });
    uploader.enqueue(capture('small-1'));
    await vi.waitFor(() => {
      expect(uploader.droppedCount()).toBe(1);
    });
    await expect(tinyQuotaCache.recordKeys()).resolves.toHaveLength(0);
  });

  it('notifies onChanged subscribers on queue transitions', async () => {
    upload.mockResolvedValue({ mediaId: 'm', url: 'oss://m' });
    let changes = 0;
    const uploader = createCaptureUploader({ upload: upload as never });
    uploader.onChanged(() => {
      changes += 1;
    });
    uploader.enqueue(capture('c-1'));
    await queueMicroFlush();
    expect(changes).toBeGreaterThanOrEqual(2);
  });
});
