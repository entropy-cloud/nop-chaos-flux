interface PendingEntry<T> {
  timer: ReturnType<typeof setTimeout>;
  resolve: (result: T) => void;
  reject: (error: unknown) => void;
  cleanup?: () => void;
}

export function cancelPendingDebounce<K, T>(
  pendingMap: Map<K, PendingEntry<T>>,
  key: K,
  resolveWith?: T,
): boolean {
  const previous = pendingMap.get(key);
  if (!previous) return false;
  clearTimeout(previous.timer);
  previous.cleanup?.();
  previous.resolve(resolveWith as T);
  pendingMap.delete(key);
  return true;
}

function abortReasonError(signal: AbortSignal): unknown {
  return signal.reason ?? new DOMException('The operation was aborted.', 'AbortError');
}

export function scheduleDebounce<K, T>(
  pendingMap: Map<K, PendingEntry<T>>,
  key: K,
  timeoutMs: number,
  factory: () => T | Promise<T>,
  signal?: AbortSignal,
): Promise<T> {
  // P1-MA2.1-003: an already-aborted signal must not schedule a debounce window
  // (and must not cancel/resolve a coalesced sibling entry either).
  if (signal?.aborted) {
    return Promise.reject(abortReasonError(signal));
  }

  cancelPendingDebounce(pendingMap, key);

  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(async () => {
      try {
        pendingMap.delete(key);
        signal?.removeEventListener('abort', onAbort);
        resolve(await factory());
      // Errors routed through debounce internal try/catch — factory errors are captured and reject the returned promise
      } catch (error) {
        pendingMap.delete(key);
        signal?.removeEventListener('abort', onAbort);
        reject(error);
      }
    }, timeoutMs);

    const onAbort = () => {
      if (!signal) {
        return;
      }
      clearTimeout(timer);
      pendingMap.delete(key);
      signal.removeEventListener('abort', onAbort);
      reject(abortReasonError(signal));
    };

    signal?.addEventListener('abort', onAbort, { once: true });

    pendingMap.set(key, {
      timer,
      resolve,
      reject,
      cleanup: () => {
        signal?.removeEventListener('abort', onAbort);
      },
    });
  });
}
