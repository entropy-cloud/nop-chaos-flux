import { describe, expect, it } from 'vitest';
import { createDebuggerStore } from './store.js';
import { createRecorder } from './recorder.js';
import { normalizeRedactionOptions } from './redaction.js';
import { readLocalDevSession } from './isolated-replay.js';
import { validateAgainst } from './protocol/codec.js';
import type { DevSession } from './protocol/types.js';

/** Realistic runtime event kinds the debugger plugin appends during a live session. */
const REALISTIC_EVENT_KINDS = ['action:start', 'action:end', 'render:start', 'render:end', 'api:end', 'state:snapshot', 'notify'] as const;

function makeRecorderWithLiveEvents() {
  const store = createDebuggerStore({
    enabled: true, sessionId: 's', maxEvents: 50, defaultOpen: false, defaultTab: 'overview',
    position: { x: 0, y: 0 }, errorBufferKeepEarliest: 5, errorBufferKeepLatest: 5,
  });
  // simulate a live session: the plugin already appended kernel events before recording
  REALISTIC_EVENT_KINDS.forEach((kind, index) => {
    store.append({ kind, summary: `event ${kind}`, level: 'info', timestamp: 1000 + index } as never);
  });
  const recorder = createRecorder({ redaction: normalizeRedactionOptions(undefined), store, getCollector: () => null });
  return { recorder, store };
}

describe('m5 session contract: recorder output must pass the frozen dev-session schema', () => {
  it('a session recorded on a live store (real event kinds) passes readLocalDevSession', () => {
    const { recorder } = makeRecorderWithLiveEvents();
    recorder.start();
    recorder.recordAction({
      action: { action: 'setValue', args: { path: 'probe.x', value: 1 } },
      status: 'success',
      durationMs: 1,
      event: { type: 'click', payload: { cid: 'c-1' } } as never,
    });
    const session = recorder.stop();
    // direct schema validation surfaces the concrete drift
    expect(() => validateAgainst('dev-session.schema.json', JSON.parse(JSON.stringify(session)))).not.toThrow();
    // and the frozen replay entrypoint accepts the recorded session
    expect(() => readLocalDevSession(JSON.parse(JSON.stringify(session)) as DevSession)).not.toThrow();
  });

  it('every input payload carries a string actionSchema.action for replay dispatch', () => {
    const { recorder } = makeRecorderWithLiveEvents();
    recorder.start();
    recorder.recordAction({
      action: { action: 'setValue', args: { path: 'probe.x', value: 1 } },
      status: 'success',
      durationMs: 1,
    });
    const session = recorder.stop();
    for (const input of session.inputs) {
      const actionSchema = (input.payload as Record<string, unknown> | undefined)?.actionSchema;
      expect(typeof (actionSchema as { action?: unknown } | undefined)?.action).toBe('string');
    }
  });
});
