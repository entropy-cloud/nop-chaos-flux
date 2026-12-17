import { startTransition } from 'react';
import { hasDiagnosticsProbe, readDiagnosticsProbe } from './runtime.js';

// Runner-start stamp lives OUTSIDE the diagnostics store on purpose: the
// window store binding is re-created on every diagnostics remount, so a
// session that landed in a superseded store instance stays visible here for
// the e2e failure dumps (distinguishes "click never invoked the runner" from
// "runner wrote into a store the spec cannot see").
export type PerfRunnerStartStamp = {
  sessionId: string;
  scenario: string;
  at: number;
};

declare global {
  interface Window {
    __NOP_PERF_LAST_RUN__?: PerfRunnerStartStamp;
  }
}

export function markRunnerStart(stamp: PerfRunnerStartStamp) {
  if (typeof window !== 'undefined') {
    window.__NOP_PERF_LAST_RUN__ = stamp;
  }
}

export function readProbeTrackedValue(testId: string): string | undefined {
  return readDiagnosticsProbe(`[data-testid="${testId}"]`)?.getAttribute('data-tracked-value') ?? undefined;
}

export async function waitForProbeTrackedValue(
  testId: string,
  expectedValue: string,
  timeoutMs = 2000,
): Promise<boolean> {
  const startedAt = performance.now();

  while (performance.now() - startedAt < timeoutMs) {
    if (readProbeTrackedValue(testId) === expectedValue) {
      return true;
    }

    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => resolve());
    });
  }

  return readProbeTrackedValue(testId) === expectedValue;
}

export async function waitForProbeMaterialized(testId: string, timeoutMs = 2000): Promise<boolean> {
  const selector = `[data-testid="${testId}"]`;
  const startedAt = performance.now();

  while (performance.now() - startedAt < timeoutMs) {
    if (hasDiagnosticsProbe(selector)) {
      return true;
    }

    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => resolve());
    });
  }

  return hasDiagnosticsProbe(selector);
}

export async function waitForProbeUnmounted(testId: string, timeoutMs = 2000): Promise<boolean> {
  const selector = `[data-testid="${testId}"]`;
  const startedAt = performance.now();

  while (performance.now() - startedAt < timeoutMs) {
    if (!hasDiagnosticsProbe(selector)) {
      return true;
    }

    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => resolve());
    });
  }

  return !hasDiagnosticsProbe(selector);
}

export function scheduleScopeUpdate(
  scope: { update: (path: string, value: unknown) => unknown },
  path: string,
  value: unknown,
): Promise<void> {
  return new Promise<void>((resolve) => {
    requestAnimationFrame(() => {
      startTransition(() => {
        scope.update(path, value);
      });
      resolve();
    });
  });
}

// Drives a REAL user keystroke through the rendered input control: native
// value setter + bubbling 'input' event, so the write goes through the
// renderer's onChange path exactly like a user typing (a bare scope.update
// would bypass the input path this scenario is meant to pin).
export function typeIntoDiagnosticsInput(label: string, value: string): boolean {
  const input = Array.from(document.querySelectorAll('input')).find(
    (candidate) => candidate.getAttribute('aria-label') === label,
  );
  if (!input) {
    return false;
  }
  const valueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  valueSetter?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
  return input.value === value;
}
