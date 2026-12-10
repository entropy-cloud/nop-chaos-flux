// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { collectUnignoredErrors, installErrorRecorder } from './error-recorder.js';

function freshWindow(): Window & typeof globalThis {
  // The recorder stamps the window; use a throwaway iframe window per test.
  const iframe = document.createElement('iframe');
  document.body.appendChild(iframe);
  return iframe.contentWindow as (Window & typeof globalThis);
}

afterEach(() => {
  document.querySelectorAll('iframe').forEach((iframe) => iframe.remove());
});

describe('installErrorRecorder', () => {
  it('records console.error while preserving the original output', () => {
    const win = freshWindow();
    const original = vi.spyOn(win.console, 'error').mockImplementation(() => {});
    installErrorRecorder(win);
    win.console.error('boom', { code: 1 });
    expect(win.__FLUX_TEST_ERRORS__).toHaveLength(1);
    expect(win.__FLUX_TEST_ERRORS__?.[0]).toMatchObject({
      type: 'console.error',
      message: 'boom {"code":1}',
    });
    expect(original).toHaveBeenCalled();
  });

  it('records uncaught errors and unhandled rejections', () => {
    const win = freshWindow();
    installErrorRecorder(win);
    win.dispatchEvent(new win.ErrorEvent('error', { message: 'kaput' }));
    const rejection = new win.Event('unhandledrejection') as Event & { reason?: unknown };
    rejection.reason = new Error('rejected');
    win.dispatchEvent(rejection);
    const types = win.__FLUX_TEST_ERRORS__?.map((entry) => entry.type);
    expect(types).toContain('uncaught-error');
    expect(types).toContain('unhandled-rejection');
  });

  it('is idempotent (installs once)', () => {
    const win = freshWindow();
    installErrorRecorder(win);
    installErrorRecorder(win);
    win.console.error('once');
    expect(win.__FLUX_TEST_ERRORS__).toHaveLength(1);
  });
});

describe('collectUnignoredErrors', () => {
  const errors = [
    { type: 'console.error' as const, message: 'known noise' },
    { type: 'console.error' as const, message: 'real problem' },
  ];

  it('returns every entry without an ignore callback', () => {
    expect(collectUnignoredErrors(errors)).toHaveLength(2);
  });

  it('filters entries matched by the spec callback', () => {
    const kept = collectUnignoredErrors(errors, (entry) => entry.message === 'known noise');
    expect(kept).toEqual([{ type: 'console.error', message: 'real problem' }]);
  });
});
