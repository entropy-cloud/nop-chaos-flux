import { describe, expect, it, vi, afterEach } from 'vitest';
import {
  createActionCtx,
  createMockAdapter,
  createTestDispatcher,
  makeCompiledProgram,
  staticCompiled,
} from './action-dispatcher-test-support.js';

/**
 * P1-MA2.1-003 regression: debounced non-request actions (setValue etc.) must
 * observe the interaction abort signal for the whole debounce window — an
 * abort before or during the window cancels the pending step so its side
 * effects never run.
 */
function makeDebouncedSetValue() {
  return {
    action: 'setValue',
    payload: { args: staticCompiled({ path: 'name', value: 'hello' }) },
    targeting: {},
    control: { debounce: 50 },
    source: { action: 'setValue', args: { path: 'name', value: 'hello' }, debounce: 50 },
  };
}

describe('debounced action abort cancellation (P1-MA2.1-003)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('aborted mid-window debounced setValue never executes its side effect', async () => {
    vi.useFakeTimers();
    const controller = new AbortController();
    const adapter = createMockAdapter();
    const { dispatcher, runtime } = createTestDispatcher({ adapter });

    const resultPromise = dispatcher.dispatch(
      makeCompiledProgram([makeDebouncedSetValue()]),
      createActionCtx({ runtime, signal: controller.signal }),
    );

    await Promise.resolve();
    expect(adapter.invokeBuiltInAction).not.toHaveBeenCalled();

    controller.abort();
    await vi.advanceTimersByTimeAsync(200);

    await expect(resultPromise).resolves.toMatchObject({ ok: false, cancelled: true });
    expect(adapter.invokeBuiltInAction).not.toHaveBeenCalled();
    dispatcher.dispose();
  });

  it('pre-aborted signal returns cancelled without scheduling a debounce window', async () => {
    vi.useFakeTimers();
    const controller = new AbortController();
    controller.abort();
    const adapter = createMockAdapter();
    const { dispatcher, runtime } = createTestDispatcher({ adapter });

    const resultPromise = dispatcher.dispatch(
      makeCompiledProgram([makeDebouncedSetValue()]),
      createActionCtx({ runtime, signal: controller.signal }),
    );

    await expect(resultPromise).resolves.toMatchObject({ ok: false, cancelled: true });
    await vi.advanceTimersByTimeAsync(200);
    expect(adapter.invokeBuiltInAction).not.toHaveBeenCalled();
    dispatcher.dispose();
  });

  it('non-aborted debounced action still executes after the window', async () => {
    vi.useFakeTimers();
    const controller = new AbortController();
    const adapter = createMockAdapter();
    const { dispatcher, runtime } = createTestDispatcher({ adapter });

    const resultPromise = dispatcher.dispatch(
      makeCompiledProgram([makeDebouncedSetValue()]),
      createActionCtx({ runtime, signal: controller.signal }),
    );

    await vi.advanceTimersByTimeAsync(60);

    await expect(resultPromise).resolves.toMatchObject({ ok: true });
    expect(adapter.invokeBuiltInAction).toHaveBeenCalledTimes(1);
    dispatcher.dispose();
  });
});
