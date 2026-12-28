/**
 * FW-6 action-write window: a process-wide batching scope that the action
 * dispatcher opens/closes around a dispatch loop. Writes landing inside the
 * window defer their flush to the earlier of (i) the current macrotask
 * boundary drain and (ii) window end — so multi-write action sequences
 * (including writes across await segments of one dispatch) notify once, while
 * a write followed by a slow async step is still delivered promptly instead of
 * being held until dispatch end. Notification sets are unchanged: deferred
 * flushes carry the union of the pending keys (red line 3).
 *
 * Kernels opt in per instance (`createStateKernel`'s
 * `deferInActionWriteWindow`): scope business writes defer; kernel-record
 * stores (form/page/surface machinery) do not, because their subscribers
 * include edge-triggered consumers that must observe every commit.
 */
let actionWindowDepth = 0;
let actionWindowTimer: ReturnType<typeof setTimeout> | null = null;
let actionWindowGeneration = 0;
const actionWindowJoinedKernels = new Set<() => void>();

function drainActionWriteWindow(): void {
  if (actionWindowJoinedKernels.size === 0) {
    return;
  }
  const joined = Array.from(actionWindowJoinedKernels);
  actionWindowJoinedKernels.clear();
  for (const flushKernel of joined) {
    flushKernel();
  }
}

function scheduleActionWindowDrain(): void {
  if (actionWindowTimer !== null) {
    return;
  }
  actionWindowTimer = setTimeout(() => {
    actionWindowTimer = null;
    drainActionWriteWindow();
  }, 0);
}

export function joinKernelInActionWriteWindow(flushKernel: () => void): void {
  actionWindowJoinedKernels.add(flushKernel);
  scheduleActionWindowDrain();
}

export function beginKernelActionWriteWindow(): void {
  actionWindowDepth += 1;
  if (actionWindowDepth === 1) {
    actionWindowGeneration += 1;
  }
  // No drain timer here: it is scheduled lazily by the first windowed write,
  // so dispatches that perform no writes leave no timers.
}

export function endKernelActionWriteWindow(): void {
  if (actionWindowDepth === 0) {
    return;
  }
  actionWindowDepth -= 1;
  if (actionWindowDepth === 0) {
    if (actionWindowTimer !== null) {
      clearTimeout(actionWindowTimer);
      actionWindowTimer = null;
    }
    drainActionWriteWindow();
  }
}

export function isKernelActionWriteWindowArmed(): boolean {
  return actionWindowDepth > 0;
}

export function kernelActionWriteWindowGeneration(): number {
  return actionWindowGeneration;
}
