import type { CaptureUploadParams, CaptureUploadResult } from './protocol/types.js';
import type { SessionCache } from './session-cache.js';

export type CaptureUploadStore = Pick<SessionCache, 'putRecord' | 'getRecord' | 'deleteRecord' | 'recordKeys'>;

export interface CaptureUploaderOptions {
  upload(params: CaptureUploadParams): Promise<CaptureUploadResult>;
  store?: CaptureUploadStore | null;
  prepare?(params: CaptureUploadParams): CaptureUploadParams | undefined;
  maxAttempts?: number;
  baseDelayMs?: number;
  onUploaded?(result: CaptureUploadResult, params: CaptureUploadParams): void;
  onDropped?(params: CaptureUploadParams, attempts: number): void;
  onChanged?(): void;
  /** Structured failure-reporting seam for storage-side failures (upload attempts go through onDropped). */
  onError?(context: string, error: unknown): void;
}

interface UploadQueueItem {
  key: string;
  params: CaptureUploadParams;
  attempts: number;
}

const DEFAULT_MAX_ATTEMPTS = 5;
const DEFAULT_BASE_DELAY_MS = 500;

// Lexicographic sort breaks numeric order at 10+ persisted items (`up:10` < `up:2`);
// compare trailing digit runs numerically, falling back to lexicographic.
function compareRecordKeys(a: string, b: string): number {
  const ma = a.match(/(\d+)(\D*)$/);
  const mb = b.match(/(\d+)(\D*)$/);
  if (ma && mb && ma[2] === mb[2]) {
    const na = Number(ma[1]);
    const nb = Number(mb[1]);
    if (na !== nb) return na - nb;
  }
  return a < b ? -1 : a > b ? 1 : 0;
}

export function createCaptureUploader(options: CaptureUploaderOptions) {
  const maxAttempts = options.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
  const baseDelayMs = options.baseDelayMs ?? DEFAULT_BASE_DELAY_MS;
  const store = options.store ?? null;
  const uploadedListeners = new Set<(result: CaptureUploadResult, params: CaptureUploadParams) => void>();
  const droppedListeners = new Set<(params: CaptureUploadParams, attempts: number) => void>();
  const changedListeners = new Set<() => void>();
  const queue: UploadQueueItem[] = [];
  let pumping = false;
  let disposed = false;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let uploadedCount = 0;
  let droppedCount = 0;
  let mirrorFailures = 0;

  async function persist(item: UploadQueueItem): Promise<void> {
    if (!store) return;
    try {
      await store.putRecord(item.key, { params: item.params, attempts: item.attempts });
    } catch (error) {
      mirrorFailures += 1;
      options.onError?.(`persist ${item.key}`, error);
    }
  }

  function backoffDelayMs(item: UploadQueueItem): number {
    return baseDelayMs * 2 ** (item.attempts - 1);
  }

  function notifyChanged(): void {
    options.onChanged?.();
    for (const listener of changedListeners) listener();
  }

  async function pump(): Promise<void> {
    if (pumping || disposed) return;
    pumping = true;
    try {
      while (!disposed && queue.length > 0) {
        const item = queue[0]!;
        const prepared = options.prepare ? options.prepare(item.params) : item.params;
        if (!prepared) {
          queue.shift();
          droppedCount += 1;
          notifyChanged();
          continue;
        }
        try {
          const result = await options.upload(prepared);
          queue.shift();
          if (store) {
            try {
              await store.deleteRecord(item.key);
            } catch (error) {
              mirrorFailures += 1;
              options.onError?.(`deleteRecord ${item.key}`, error);
            }
          }
          uploadedCount += 1;
          // arm5 MR0.1: dispose 后不再触发回调/通知（在飞上传竞态守卫）
          if (disposed) return;
          options.onUploaded?.(result, item.params);
          for (const listener of uploadedListeners) listener(result, item.params);
          notifyChanged();
        } catch {
          item.attempts += 1;
          await persist(item);
          if (item.attempts >= maxAttempts) {
            queue.shift();
            if (store) {
              try {
                await store.deleteRecord(item.key);
              } catch (error) {
                mirrorFailures += 1;
                options.onError?.(`deleteRecord dropped ${item.key}`, error);
              }
            }
            droppedCount += 1;
            options.onDropped?.(item.params, item.attempts);
            for (const listener of droppedListeners) listener(item.params, item.attempts);
            notifyChanged();
            continue;
          }
          if (disposed) return;
          const delay = backoffDelayMs(item);
          if (retryTimer) clearTimeout(retryTimer);
          retryTimer = setTimeout(() => {
            retryTimer = null;
            if (!disposed) void pump();
          }, delay);
          return;
        }
      }
    } finally {
      pumping = false;
    }
  }

  return {
    async restore(): Promise<void> {
      if (!store) return;
      let keys: string[] = [];
      try {
        keys = (await store.recordKeys()).sort(compareRecordKeys);
      } catch (error) {
        options.onError?.('recordKeys', error);
        return;
      }
      for (const key of keys) {
        if (!key.startsWith('up:') || queue.some((item) => item.key === key)) continue;
        const record = (await store.getRecord(key)) as { params?: CaptureUploadParams; attempts?: number } | null;
        if (record && record.params && typeof record.params.id === 'string') {
          const prepared = options.prepare ? options.prepare(record.params) : record.params;
          if (prepared) queue.push({ key, params: prepared, attempts: record.attempts ?? 0 });
        } else {
          try {
            await store.deleteRecord(key);
          } catch (error) {
            mirrorFailures += 1;
            options.onError?.(`deleteRecord restore ${key}`, error);
          }
        }
      }
    },
    enqueue(params: CaptureUploadParams): void {
      // arm5 MR0.1: dispose 后入队直接丢弃
      if (disposed) return;
      queue.push({ key: `up:${params.id}`, params, attempts: 0 });
      notifyChanged();
      void pump();
    },
    flush(): void {
      void pump();
    },
    onUploaded(handler: (result: CaptureUploadResult, params: CaptureUploadParams) => void): () => void {
      uploadedListeners.add(handler);
      return () => {
        uploadedListeners.delete(handler);
      };
    },
    onDropped(handler: (params: CaptureUploadParams, attempts: number) => void): () => void {
      droppedListeners.add(handler);
      return () => {
        droppedListeners.delete(handler);
      };
    },
    onChanged(listener: () => void): () => void {
      changedListeners.add(listener);
      return () => {
        changedListeners.delete(listener);
      };
    },
    pendingCount(): number {
      return queue.length;
    },
    uploadedCount(): number {
      return uploadedCount;
    },
    droppedCount(): number {
      return droppedCount;
    },
    mirrorFailures(): number {
      return mirrorFailures;
    },
    dispose(): void {
      disposed = true;
      if (retryTimer) {
        clearTimeout(retryTimer);
        retryTimer = null;
      }
    },
  };
}

export type CaptureUploader = ReturnType<typeof createCaptureUploader>;
