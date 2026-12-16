/**
 * Coalesced flush scheduler (M2-WI3, design.md §5).
 *
 * DSH publishes streaming text on a triple-rAF window (`assembly.ts:249-262`):
 * every delta that lands inside the pending window merges into a SINGLE
 * publish. This is the equivalent scheduling primitive for flux — one pending
 * frame guard, one `onFlush` per window, and a timer fallback for
 * environments without `requestAnimationFrame` (SSR / older harnesses).
 *
 * The scheduler replaces the previous 80ms time-slice throttle outright: the
 * two windows never stack (single scheduling layer).
 */
const FRAME_COUNT = 3;
/** Window length used when `requestAnimationFrame` is unavailable (~3 frames @50Hz). */
const FALLBACK_WINDOW_MS = 50;

/**
 * Schedule `onFlush` at most once per triple-rAF window.
 *
 * Returns `{ request, cancel }`:
 * - `request()` asks for a flush; calls made while a window is pending merge
 *   into the same flush (at most one `onFlush` per window).
 * - `cancel()` drops the pending window and any queued request. The scheduler
 *   can be requested again afterwards (dispose = stop requesting + cancel).
 */
export function scheduleCoalescedFlush(onFlush: () => void): {
  request: () => void;
  cancel: () => void;
} {
  let pending = false;
  let flushRequested = false;

  const raf: ((cb: FrameRequestCallback) => number) | undefined =
    typeof globalThis.requestAnimationFrame === 'function' ? globalThis.requestAnimationFrame : undefined;
  const caf: ((handle: number) => void) | undefined =
    typeof globalThis.cancelAnimationFrame === 'function' ? globalThis.cancelAnimationFrame : undefined;

  let timer: ReturnType<typeof setTimeout> | null = null;
  let frames: Array<number> = [];

  function clearWindow(): void {
    if (timer != null) {
      clearTimeout(timer);
      timer = null;
    }
    if (caf) {
      for (const handle of frames) caf(handle);
    }
    frames = [];
  }

  function fire(): void {
    pending = false;
    frames = [];
    timer = null;
    if (!flushRequested) return;
    flushRequested = false;
    onFlush();
  }

  function armFrame(index: number): void {
    frames.push(raf!(index + 1 < FRAME_COUNT ? () => armFrame(index + 1) : fire));
  }

  function request(): void {
    flushRequested = true;
    if (pending) return;
    pending = true;
    if (raf) {
      armFrame(0);
      return;
    }
    timer = setTimeout(fire, FALLBACK_WINDOW_MS);
  }

  function cancel(): void {
    clearWindow();
    pending = false;
    flushRequested = false;
  }

  return { request, cancel };
}
