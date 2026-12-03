import { CaptureError } from './capture/screenshot.js';
import { validateAgainst } from './protocol/codec.js';
import type { DevSession } from './protocol/types.js';
import { envFrameStub, replaySession as runReplay } from './replayer.js';
import type { DiagnosticBundle } from './types.js';
import type { IsolatedReplayFactory } from './isolated-replay-target.js';

export type { IsolatedReplayFactory, IsolatedReplayTarget } from './isolated-replay-target.js';

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function exact(value: unknown, required: string[], optional: string[] = []): value is Record<string, unknown> {
  return record(value) && required.every((key) => Object.hasOwn(value, key)) &&
    Object.keys(value).every((key) => required.includes(key) || optional.includes(key));
}

export function readLocalDevSession(value: unknown): DevSession {
  try { validateAgainst('dev-session.schema.json', value); }
  catch { throw new CaptureError('session-invalid', 'session-invalid'); }
  const session = value as DevSession;
  for (const { payload } of session.inputs) {
    if (record(payload) && Object.hasOwn(payload, 'actionSchema') &&
      (!record(payload.actionSchema) || typeof payload.actionSchema.action !== 'string' || !payload.actionSchema.action)) {
      throw new CaptureError('session-invalid', 'session-invalid');
    }
  }
  return session;
}

export function readLocalDiagnosticBundle(value: unknown): DiagnosticBundle {
  const invalid = () => new CaptureError('bundle-invalid', 'bundle-invalid');
  if (!exact(value, ['version', 'sessionId', 'createdAt', 'session', 'keyframes', 'patchAudit', 'uploadPath'], ['cdpFrames', 'degraded']) ||
    value.version !== 1 || typeof value.sessionId !== 'string' || typeof value.createdAt !== 'number' || !Number.isFinite(value.createdAt) ||
    (value.uploadPath !== 'local' && value.uploadPath !== 'gateway') ||
    !Array.isArray(value.keyframes) || !value.keyframes.every((item) => exact(item, ['tag'], ['screenshotId']) &&
      typeof item.tag === 'string' && (item.screenshotId === undefined || typeof item.screenshotId === 'string')) ||
    !Array.isArray(value.patchAudit) || !value.patchAudit.every((item) => exact(item, ['at', 'summary']) &&
      typeof item.at === 'number' && Number.isFinite(item.at) && typeof item.summary === 'string') ||
    (value.cdpFrames !== undefined && (!Array.isArray(value.cdpFrames) || !value.cdpFrames.every((item) =>
      exact(item, ['tag', 'keyframe', 'base64', 'mime']) && item.tag === 'diag:cdp' &&
      typeof item.keyframe === 'string' && typeof item.base64 === 'string' && typeof item.mime === 'string'))) ||
    (value.degraded !== undefined && (!Array.isArray(value.degraded) || !value.degraded.every((reason) => typeof reason === 'string')))) {
    throw invalid();
  }
  try { readLocalDevSession(value.session); } catch { throw invalid(); }
  return value as unknown as DiagnosticBundle;
}

export function createIsolatedReplayRegistry(getLiveRuntime: () => unknown) {
  const factories = new Map<string, IsolatedReplayFactory>();
  return {
    register(factory: IsolatedReplayFactory) {
      const id = globalThis.crypto.randomUUID();
      factories.set(id, factory);
      return { id, dispose: () => { factories.delete(id); } };
    },
    async replay(session: DevSession, id?: string) {
      const factory = id && factories.get(id);
      if (!factory) throw new CaptureError('replay-target-required', 'replay-target-required');
      const isolated = factory();
      const runtime = isolated?.runtime;
      const guard = () => {
        if (!runtime || runtime === getLiveRuntime() || typeof runtime.dispatch !== 'function' ||
          typeof isolated.getScopes !== 'function' || factories.get(id) !== factory) {
          throw new CaptureError('replay-target-invalid', 'replay-target-invalid');
        }
      };
      guard();
      try {
        const result = await runReplay(session, {
          runtime: { dispatch: (action, ctx) => { guard(); return runtime.dispatch(action, ctx); } },
          scopeProvider: { getScopes: () => isolated.getScopes() },
          waitForStable: () => isolated.waitForStable?.() ?? Promise.resolve(),
          envStub: envFrameStub(session),
        });
        return { steps: result.steps, divergences: result.divergences };
      } finally {
        if (runtime !== getLiveRuntime()) isolated.dispose?.();
      }
    },
  };
}
