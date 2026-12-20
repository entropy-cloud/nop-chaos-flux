import { readFileSync } from 'node:fs';

function sleepSync(ms) {
  try {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
  } catch { /* Atomics.wait unavailable on this thread: busy-wait fallback */
    const until = Date.now() + ms;
    while (Date.now() < until) { /* spin until the retry delay elapses */ }
  }
}

/**
 * Bounded ENOENT retry for list-then-read scanners under concurrent sessions:
 * one retry after delayMs on ENOENT only; other errors (and persistent ENOENT)
 * throw so callers can degrade honestly. Non-ENOENT errors never retry.
 */
export function readFileWithEnoentRetry(filePath, { retries = 1, delayMs = 50 } = {}) {
  let attemptsLeft = retries;
  for (;;) {
    try {
      return readFileSync(filePath, 'utf8');
    } catch (error) {
      if (error?.code !== 'ENOENT' || attemptsLeft < 1) throw error;
      attemptsLeft -= 1;
      sleepSync(delayMs);
    }
  }
}
