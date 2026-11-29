import { describe, expect, it, vi } from 'vitest';
import Ajv from 'ajv';
import { createDebuggerStore, type NopDebuggerStore } from './store.js';
import { createFakeClock } from './fake-clock.js';
import { createRecorder } from './recorder.js';
import { replaySession } from './replayer.js';
import devSessionSchema from '../protocol/dev-session.schema.json';
import methodsSchema from '../protocol/methods.schema.json';
import type { ClockEvent } from './protocol/types.js';
import { normalizeRedactionOptions } from './redaction.js';

function makeStore(): NopDebuggerStore {
  return createDebuggerStore({
    enabled: true, sessionId: 's', maxEvents: 200, defaultOpen: false, defaultTab: 'overview',
    position: { x: 0, y: 0 }, errorBufferKeepEarliest: 5, errorBufferKeepLatest: 5,
  });
}

function makeRecorder(store: NopDebuggerStore = makeStore(), redactionOptions?: Parameters<typeof normalizeRedactionOptions>[0], getClockEvents?: () => ClockEvent[]) {
  return {
    store,
    recorder: createRecorder({
      redaction: normalizeRedactionOptions(redactionOptions),
      store,
      getCollector: () => null,
      ...(getClockEvents ? { getClockEvents } : {}),
    }),
  };
}

async function flushStoreNotify(): Promise<void> {
  await new Promise<void>((resolve) => queueMicrotask(() => resolve()));
  await new Promise<void>((resolve) => queueMicrotask(() => resolve()));
}

function validateDevSession(session: unknown): void {
  const ajv = new Ajv({ strict: false, allErrors: true });
  ajv.addSchema([methodsSchema, devSessionSchema]);
  const validate = ajv.compile({ $ref: 'https://nop-chaos.dev/schemas/devtools/dev-session.schema.json' });
  const valid = validate(session);
  if (!valid) {
    throw new Error(`schema violations: ${ajv.errorsText(validate.errors)}`);
  }
}

describe('WT2 event boundary anchors', () => {
  it('anchors every kernel event without any automation dispatch path involved', async () => {
    const { store, recorder } = makeRecorder();
    recorder.start();
    store.append({ kind: 'compile:start', group: 'compile', level: 'info', source: 'test', summary: 'compile started', nodeId: 'n-root', rendererType: 'page', path: 'page/root' });
    store.append({ kind: 'action:start', group: 'action', level: 'info', source: 'test', summary: 'submit started', nodeId: 'n-form', actionType: 'submit', rendererType: 'form', path: 'page/form', parentEventId: 1 });
    store.append({ kind: 'error', group: 'action', level: 'error', source: 'test', summary: 'submit failed', nodeId: 'n-form', actionType: 'submit' });
    store.append({ kind: 'notify', group: 'notify', level: 'warning', source: 'test', summary: 'notify surfaced' });
    await flushStoreNotify();
    const session = recorder.stop();
    expect(session.inputs).toHaveLength(0);
    expect(session.eventAnchors).toHaveLength(4);
    const kinds = session.eventAnchors!.map((anchor) => anchor.kind);
    expect(kinds).toEqual(['compile:start', 'action:start', 'error', 'notify']);
    const submit = session.eventAnchors![1]!;
    expect(submit.nodeId).toBe('n-form');
    expect(submit.actionType).toBe('submit');
    expect(submit.rendererType).toBe('form');
    expect(submit.path).toBe('page/form');
    expect(submit.parentEventId).toBe(1);
    expect(submit.kernelEventId).toBe(2);
    expect(submit.seq).toBe(2);
    const notify = session.eventAnchors![3]!;
    expect(notify.nodeId).toBeUndefined();
    expect(notify.actionType).toBeUndefined();
    expect(notify.summary).toBe('notify surfaced');
  });

  it('anchors land even when kernel events batch into one store notify', async () => {
    const { store, recorder } = makeRecorder();
    recorder.start();
    store.append({ kind: 'render:start', group: 'render', level: 'info', source: 'test', summary: 'r1', nodeId: 'a' });
    store.append({ kind: 'render:end', group: 'render', level: 'info', source: 'test', summary: 'r2', nodeId: 'b' });
    store.append({ kind: 'render:end', group: 'render', level: 'info', source: 'test', summary: 'r3', nodeId: 'c' });
    await flushStoreNotify();
    const session = recorder.stop();
    expect(session.eventAnchors).toHaveLength(3);
    expect(session.eventAnchors!.map((anchor) => anchor.kernelEventId)).toEqual([1, 2, 3]);
  });

  it('unarmed kernel activity is untouched and anchors nothing', async () => {
    const { store, recorder } = makeRecorder();
    store.append({ kind: 'action:start', group: 'action', level: 'info', source: 'test', summary: 's1', nodeId: 'n1' });
    store.append({ kind: 'action:end', group: 'action', level: 'info', source: 'test', summary: 's2', nodeId: 'n1' });
    await flushStoreNotify();
    const session = recorder.stop();
    expect(recorder.isRecording()).toBe(false);
    expect(session.eventAnchors).toHaveLength(0);
    expect(store.getSnapshot().events).toHaveLength(2);
  });

  it('pre-arm kernel events stay outside the anchor window', async () => {
    const { store, recorder } = makeRecorder();
    store.append({ kind: 'compile:start', group: 'compile', level: 'info', source: 'test', summary: 'bootstrap' });
    await flushStoreNotify();
    recorder.start();
    store.append({ kind: 'action:start', group: 'action', level: 'info', source: 'test', summary: 'armed s1', nodeId: 'n1' });
    await flushStoreNotify();
    const session = recorder.stop();
    expect(session.eventAnchors).toHaveLength(1);
    expect(session.eventAnchors![0]!.summary).toBe('armed s1');
    expect(session.eventAnchors![0]!.kernelEventId).toBe(2);
  });

  it('anchor summaries ride the redaction channel and exportedData never enters anchors', async () => {
    const { store, recorder } = makeRecorder(makeStore(), { redactKeys: ['summary'], mask: '[MASKED]' });
    recorder.start();
    store.append({ kind: 'error', group: 'action', level: 'error', source: 'test', summary: 'secret payload', exportedData: { token: 'hunter2' } });
    await flushStoreNotify();
    const session = recorder.stop();
    expect(session.eventAnchors![0]!.summary).toBe('[MASKED]');
    expect(JSON.stringify(session.eventAnchors)).not.toContain('hunter2');
  });

  it('clock events land in the session while the shim is active; sessions without the shim stay empty', () => {
    vi.stubGlobal('window', globalThis);
    try {
      const clock = createFakeClock(1000);
      clock.install();
      window.setTimeout(() => {}, 50);
      clock.tick(50);
      const { recorder } = makeRecorder(makeStore(), undefined, () => clock.getEvents());
      recorder.start();
      const session = recorder.stop();
      expect(session.clock.events.some((event) => event.kind === 'setTimeout')).toBe(true);
      expect(session.clock.events.some((event) => event.kind === 'tick')).toBe(true);
      const bare = makeRecorder().recorder;
      bare.start();
      expect(bare.stop().clock.events).toEqual([]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('anchor-carrying and legacy (pre-WT2) sessions both validate and replay', async () => {
    const { store, recorder } = makeRecorder();
    recorder.start();
    store.append({ kind: 'action:start', group: 'action', level: 'info', source: 'test', summary: 's', nodeId: 'n1', actionType: 'submit' });
    await flushStoreNotify();
    const session = recorder.stop();
    validateDevSession({ ...session, logs: [] });
    const legacy = { ...session, eventAnchors: undefined, logs: [] };
    delete (legacy as { eventAnchors?: unknown }).eventAnchors;
    validateDevSession(legacy);
    const dispatch = vi.fn(async () => ({}));
    const result = await replaySession(
      { ...legacy, inputs: [{ seq: 1, at: 0, type: 'setValue', payload: { actionSchema: { action: 'setValue' } } }], checkpoints: [] },
      { runtime: { dispatch }, scopeProvider: { getScopes: () => ({ root: { a: 1 } }) }, sleep: async () => {} },
    );
    expect(result.steps).toBe(1);
    expect(result.divergences).toHaveLength(0);
  });
});
