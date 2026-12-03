import { describe, expect, it, vi } from 'vitest';
import { createNopDebugger, projectShareEvidence, readLocalDiagnosticBundle, readShareEvidence, resolveShareSource, type DevSession, type DiagnosticBundle, type ShareSourceStore } from './index.js';

const marker = 'private-fixture-不外发';

function fixture() {
  const controller = createNopDebugger({ id: marker, enabled: true, redaction: { enabled: false } });
  const dispatch = vi.fn(async () => ({}));
  const live = { dispatch };
  controller.setRuntime(live as never);
  controller.onActionError(new Error(`https://host.invalid/${marker}`), {
    runtime: live as never,
    scope: {} as never,
    nodeInstance: { templateNode: { id: marker, templatePath: marker, rendererType: marker } } as never,
  });
  const session: DevSession = {
    version: 1,
    meta: { startedAt: 1, schemaFingerprint: marker },
    clock: { origin: 1, events: [] },
    inputs: [{ seq: 1, at: 1, type: 'click', payload: { actionSchema: { action: 'setValue', value: marker } } }],
    envFrames: [{ requestId: marker, channel: 'fetcher', request: `https://host.invalid/${marker}`, response: marker }],
    checkpoints: [],
    logs: [],
  };
  return { controller, dispatch, live, session };
}

describe('public Flux share evidence boundary', () => {
  it('applies zero event budget to every legacy event-derived copy', () => {
    const { controller, dispatch } = fixture();
    const output = JSON.parse(JSON.stringify(controller.exportSession({ eventLimit: 0 })));
    expect(output.events).toEqual([]);
    expect(output.snapshot.events).toEqual([]);
    expect(output.pinnedErrors).toEqual({ earliest: [], latest: [] });
    expect(output.snapshot.pinnedErrors).toEqual(output.pinnedErrors);
    expect(output.overview).toMatchObject({ totalEvents: 0, errorCount: 0 });
    expect(output.overview).not.toHaveProperty('latestError');
    expect(output).not.toHaveProperty('latestError');
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('retains explicit local V1 diagnostics but never dispatches into the live runtime without a target', async () => {
    const { controller, dispatch, session } = fixture();
    const cdp = vi.fn(async () => ({ base64: btoa('private-media-fixture'), mime: 'image/png' }));
    controller.registerCdpChannel(cdp);
    const bundle = await controller.automation.collectDiagnosticBundle!(session) as DiagnosticBundle;
    expect(bundle.version).toBe(1);
    expect(bundle.uploadPath).toBe('local');
    expect(JSON.stringify(bundle)).toContain(marker);
    expect(cdp).toHaveBeenCalled();
    expect(dispatch).not.toHaveBeenCalled();
    await expect(controller.automation.replaySession!(session)).rejects.toMatchObject({ code: 'replay-target-required' });
    await expect(controller.automation.replayDiagnosticBundle!(bundle)).rejects.toMatchObject({ code: 'replay-target-required' });
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('publishes an independent closed projection rather than the legacy report or V1 bundle', () => {
    const { controller, dispatch } = fixture();
    const result = controller.exportShareEvidence();
    const serialized = JSON.stringify(result);
    expect(serialized).not.toContain(marker);
    expect(JSON.parse(serialized)).toMatchObject({
      format: 'flux-share-evidence', version: 1,
      events: [{ kind: 'error', level: 'error', code: 'runtime-error' }],
      summary: { eventCount: 1, errorCount: 1 },
    });
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('accepts a round-tripped V1 through both explicit mock routes and rejects live, invalid and revoked targets', async () => {
    const { controller, dispatch, live, session } = fixture();
    const mock = vi.fn(async () => ({}));
    const factory = vi.fn(() => ({ runtime: { dispatch: mock }, getScopes: () => ({}) }));
    const target = controller.registerReplayTarget(factory);
    const badTarget = controller.registerReplayTarget(() => ({ runtime: live, getScopes: () => ({}) }));
    const bundle = readLocalDiagnosticBundle(JSON.parse(JSON.stringify(await controller.automation.collectDiagnosticBundle!(session))));
    const share = controller.exportShareEvidence();
    await expect(controller.automation.replaySession!(session, badTarget.id)).rejects.toMatchObject({ code: 'replay-target-invalid' });
    await expect(controller.automation.replayDiagnosticBundle!(bundle, badTarget.id)).rejects.toMatchObject({ code: 'replay-target-invalid' });
    await expect(controller.automation.replaySession!(share as never, target.id)).rejects.toMatchObject({ code: 'session-invalid' });
    await expect(controller.automation.replayDiagnosticBundle!(share as never, target.id)).rejects.toMatchObject({ code: 'bundle-invalid' });
    await expect(controller.automation.replaySession!({ ...session, clock: {} } as never, target.id)).rejects.toMatchObject({ code: 'session-invalid' });
    await expect(controller.automation.replayDiagnosticBundle!({ ...bundle, keyframes: ['bad'] } as never, target.id)).rejects.toMatchObject({ code: 'bundle-invalid' });
    expect(factory).not.toHaveBeenCalled();
    await expect(controller.automation.replaySession!(bundle.session, target.id)).resolves.toEqual({ steps: 1, divergences: [] });
    await expect(controller.automation.replayDiagnosticBundle!(bundle, target.id)).resolves.toEqual({ steps: 1, divergences: [] });
    expect(mock).toHaveBeenCalledTimes(2);
    expect(mock).toHaveBeenCalledWith({ action: 'setValue', value: marker }, expect.anything());
    expect(dispatch).not.toHaveBeenCalled();
    target.dispose();
    await expect(controller.automation.replaySession!(session, target.id)).rejects.toMatchObject({ code: 'replay-target-required' });
  });

  it('retains a bounded, closed event graph and rejects inconsistent, oversized or nonshare input', () => {
    const records = Array.from({ length: 130 }, (_, i) => ({
      id: 501 + i, parentEventId: i === 0 ? 502 : 999, kind: 'error', level: 'error',
      exportedData: { schema: JSON.stringify({ custom: marker }), media: btoa('private-media-fixture') }, durationMs: 42.6,
    }));
    const projected = projectShareEvidence(records);
    const text = JSON.stringify(projected);
    expect(readShareEvidence(text)).toEqual(projected);
    expect(projected.events).toHaveLength(128);
    expect(projected.events[0]).toEqual({ id: 1, kind: 'error', level: 'error', code: 'runtime-error', durationMs: 43, parent: 2, source: null });
    expect(projected.events[1]?.parent).toBe('omitted');
    expect(projected.summary).toEqual({ eventCount: 128, errorCount: 128, latestError: 1, earliestError: 128, omitted: 2 });
    expect(text.includes(marker)).toBe(false);
    expect(text).not.toContain('private-media-fixture');
    expect(projectShareEvidence(records, { eventLimit: 0 }).summary).toEqual({ eventCount: 0, errorCount: 0, latestError: null, earliestError: null, omitted: 130 });
    expect(projectShareEvidence(records, { destination: 'gateway' }).events).toHaveLength(64);
    expect(projectShareEvidence(records, { destination: 'ai' }).events).toHaveLength(24);
    for (const value of [{ ...projected, version: 2 }, { ...projected, session: [records[0]] }, { ...projected, events: [{ ...projected.events[0], parent: 999 }] }]) {
      expect(() => readShareEvidence(JSON.stringify(value))).toThrow('share-invalid');
    }
    expect(() => readShareEvidence(JSON.stringify('界'.repeat(9_000)))).toThrow('share-budget');
    expect(() => readShareEvidence(text, 'ai')).toThrow('share-budget');
  });

  it('authorizes every private lookup and matches exact package, token, and revision', () => {
    const mapping = { assetId: marker, revision: 'r1', locator: `private/${marker}` };
    const store: ShareSourceStore = {
      put: vi.fn(), authorize: vi.fn(() => false), get: vi.fn(() => mapping),
    };
    const input = [{ kind: 'error', level: 'error' }];
    const options = { sources: { store, locate: () => mapping } };
    const one = projectShareEvidence(input, options);
    const two = projectShareEvidence(input, options);
    const ref = one.events[0]!.source!;
    const text = JSON.stringify(one);
    expect(text).not.toContain(marker);
    expect(ref).not.toBe(two.events[0]!.source);
    expect(store.put).toHaveBeenCalledWith(one.packageId, ref, mapping);
    expect(resolveShareSource(text, ref, 'r1')).toBeUndefined();
    expect(resolveShareSource(text, ref, 'r1', store)).toBeUndefined();
    expect(store.get).not.toHaveBeenCalled();
    vi.mocked(store.authorize).mockReturnValue(true);
    expect(resolveShareSource(JSON.stringify(two), ref, 'r1', store)).toBeUndefined();
    expect(resolveShareSource(text, ref, 'r2', store)).toBeUndefined();
    expect(resolveShareSource(text, ref, 'r1', store)).toEqual(mapping);
    expect(store.get).toHaveBeenLastCalledWith(one.packageId, ref);
    expect(store.authorize).toHaveBeenCalledTimes(3);
  });
});
