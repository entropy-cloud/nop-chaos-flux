import { describe, expect, it, vi } from 'vitest';
import { handleProbeRequest, captureProbeSnapshot, type ProbeChannelDeps, type ProbePageHandle } from './probe.js';

interface FakePageOptions {
  /** Reject evaluate (e.g. kernel-not-attached thrown in-page). */
  reject?: Error;
  whyResult?: unknown;
  explainValueResult?: unknown;
  explainMetaResult?: unknown;
  reactionResult?: unknown;
  impactResult?: unknown;
}

function fakePage(options: FakePageOptions): { deps: ProbeChannelDeps; evaluate: ReturnType<typeof vi.fn> } {
  const evaluate = vi.fn(async (expression: string): Promise<unknown> => {
    if (options.reject) throw options.reject;
    if (expression.includes('api.why(')) return options.whyResult ?? { verdict: 'visible', parts: [], evidence: [] };
    if (expression.includes('api.explainNodeValue(')) return options.explainValueResult ?? { data: { field: 'x' } };
    if (expression.includes('api.explainNodeMeta(')) return options.explainMetaResult ?? { data: { field: 'visible' } };
    if (expression.includes('api.reactionSnapshot()')) return options.reactionResult ?? { reactions: [] };
    if (expression.includes('api.queryDependencyImpact(')) return options.impactResult ?? { cids: [], paths: [], degradedToPathQuery: false };
    throw new Error(`unexpected expression: ${expression}`);
  });
  const page: ProbePageHandle = { evaluate: evaluate as unknown as ProbePageHandle['evaluate'] };
  return { deps: { getPage: () => page }, evaluate };
}

describe('WT6 probe channel (runner probe.* branch)', () => {
  it('probe.why forwards the cid into an in-kernel api.why evaluate and wraps the answer', async () => {
    const { deps, evaluate } = fakePage({ whyResult: { verdict: 'visible', confidence: 'high', parts: [], evidence: [] } });
    const answer = await handleProbeRequest(deps, 'probe.why', { cid: 7 });
    expect(answer).toMatchObject({ probe: 'why', cid: 7, result: { verdict: 'visible', confidence: 'high' } });
    const expression = String(evaluate.mock.calls[0]?.[0]);
    expect(expression).toContain('window.__NOP_DEBUGGER_API__');
    expect(expression).toContain('api.why(7)');
    // sits under the gateway 10s request-frame budget
    expect(evaluate.mock.calls[0]?.[1]).toBeLessThan(10_000);
  });

  it('probe.expect derives why/why-part/why-evidence checks Node-side', async () => {
    const whyResult = {
      verdict: 'visible',
      parts: [{ category: 'meta', verdict: 'visible' }],
      evidence: [{ type: 'resolved-meta', target: '1', label: 'meta' }],
    };
    const { deps } = fakePage({ whyResult });
    const hit = await handleProbeRequest(deps, 'probe.expect', { cid: 1, kind: 'why', expected: 'visible' });
    expect(hit).toMatchObject({ probe: 'expect', ok: true, detail: 'why verdict actual=visible' });
    const partHit = await handleProbeRequest(deps, 'probe.expect', { cid: 1, kind: 'why-part', expected: 'visible', part: 'meta' });
    expect(partHit).toMatchObject({ ok: true, kind: 'why-part' });
    const partMiss = await handleProbeRequest(deps, 'probe.expect', { cid: 1, kind: 'why-part', expected: 'hidden', part: 'meta' });
    expect(partMiss).toMatchObject({ ok: false, detail: 'why part meta actual=visible' });
    const evidenceHit = await handleProbeRequest(deps, 'probe.expect', { cid: 1, kind: 'why-evidence', expected: 'resolved-meta' });
    expect(evidenceHit).toMatchObject({ ok: true, kind: 'why-evidence' });
    const evidenceMiss = await handleProbeRequest(deps, 'probe.expect', { cid: 1, kind: 'why-evidence', expected: 'screenshot' });
    expect(evidenceMiss).toMatchObject({ ok: false });
  });

  it('probe.explainValue and probe.explainMeta use the existing in-page signatures', async () => {
    const { deps, evaluate } = fakePage({});
    await handleProbeRequest(deps, 'probe.explainValue', { cid: 3, expression: 'user.name' });
    expect(String(evaluate.mock.calls[0]?.[0])).toContain("api.explainNodeValue({ cid: 3, field: \"user.name\" })");
    await handleProbeRequest(deps, 'probe.explainMeta', { cid: 3, field: 'disabled' });
    expect(String(evaluate.mock.calls[1]?.[0])).toContain("api.explainNodeMeta({ cid: 3, field: 'disabled' })");
  });

  it('probe.explainMeta rejects fields outside visible|disabled (fail-closed)', async () => {
    const { deps } = fakePage({});
    await expect(handleProbeRequest(deps, 'probe.explainMeta', { cid: 3, field: 'readOnly' })).rejects.toThrow('field must be visible | disabled');
  });

  it('probe.reactions and probe.dependencyImpact pass the snapshot through', async () => {
    const reactions = { reactions: [{ id: 'r1', scopeId: 's', when: 'x', dependencies: ['x'], disposed: false, fireCount: 2 }] };
    const impact = { cids: ['1'], paths: ['user.name'], degradedToPathQuery: false };
    const { deps } = fakePage({ reactionResult: reactions, impactResult: impact });
    await expect(handleProbeRequest(deps, 'probe.reactions', {})).resolves.toMatchObject({ probe: 'reactions', result: reactions });
    await expect(handleProbeRequest(deps, 'probe.dependencyImpact', { path: 'user.name' })).resolves.toMatchObject({ probe: 'dependencyImpact', path: 'user.name', result: impact });
  });

  it('degrades honestly when no page is active and when the kernel is absent', async () => {
    await expect(handleProbeRequest({ getPage: () => null }, 'probe.why', { cid: 1 })).rejects.toThrow('probe channel: no active page');
    const { deps } = fakePage({ reject: new Error('kernel-not-attached: __NOP_DEBUGGER_API__ absent') });
    await expect(handleProbeRequest(deps, 'probe.why', { cid: 1 })).rejects.toThrow('kernel-not-attached');
  });

  it('unknown probe methods error instead of falling into the input mux', async () => {
    const { deps } = fakePage({});
    await expect(handleProbeRequest(deps, 'probe.nonsense', {})).rejects.toThrow('unknown probe method probe.nonsense');
  });

  it('coexists with input.* on the same fallback slot and console.command.* on the prefix mux (interleave)', async () => {
    // Mirror the production wiring: prefix handler (console.command.*) + one
    // fallback handler that routes both input.* and probe.*.
    const { deps } = fakePage({ whyResult: { verdict: 'visible', parts: [], evidence: [] } });
    const inputCalls: string[] = [];
    const fallback = async (method: string, params: Record<string, unknown>): Promise<Record<string, unknown>> => {
      if (method.startsWith('probe.')) return handleProbeRequest(deps, method, params);
      if (method === 'input.click') {
        inputCalls.push(`click:${params.x}`);
        return { ok: true };
      }
      throw new Error(`input channel: unknown method ${method}`);
    };
    const prefix = async (method: string): Promise<Record<string, unknown>> => {
      if (method === 'console.command.status') return { running: true };
      throw new Error(`unknown console.command method ${method}`);
    };
    const dispatch = (method: string, params: Record<string, unknown>): Promise<Record<string, unknown>> =>
      method.startsWith('console.command.') ? prefix(method) : fallback(method, params);
    const answers = await Promise.all([
      dispatch('input.click', { x: 10 }),
      dispatch('probe.why', { cid: 1 }),
      dispatch('console.command.status', {}),
      dispatch('probe.reactions', {}),
      dispatch('input.click', { x: 20 }),
    ]);
    expect(answers[0]).toEqual({ ok: true });
    expect(answers[1]).toMatchObject({ probe: 'why', result: { verdict: 'visible' } });
    expect(answers[2]).toEqual({ running: true });
    expect(answers[3]).toMatchObject({ probe: 'reactions' });
    expect(answers[4]).toEqual({ ok: true });
    expect(inputCalls).toEqual(['click:10', 'click:20']);
  });
});

// --- WT11 captureProbeSnapshot (report-side read-only forensics) -------------

describe('captureProbeSnapshot', () => {
  it('collects reactions + why/dependencyImpact seeds, degrading per-entry errors honestly', async () => {
    const evaluated: string[] = [];
    const page = {
      evaluate: async (expression: string): Promise<unknown> => {
        evaluated.push(expression);
        if (expression.includes('reactionSnapshot')) return { reactions: [{ id: 'r1', scopeId: 's1', fireCount: 2, disposed: false }] };
        if (expression.includes('api.why(')) return { verdict: 'mismatch', parts: [], evidence: [] };
        if (expression.includes('queryDependencyImpact')) return { impacted: ['page.result.visible'] };
        return {};
      },
    };
    const snapshot = await captureProbeSnapshot(page as ProbePageHandle, { cids: [42], paths: ['page.result'] });
    expect(snapshot.entries).toHaveLength(3);
    expect(snapshot.entries[0]).toMatchObject({ method: 'reactions', state: 'ok' });
    expect(snapshot.entries[1]).toMatchObject({ method: 'why', params: { cid: 42 }, state: 'ok' });
    expect(snapshot.entries[2]).toMatchObject({ method: 'dependencyImpact', params: { path: 'page.result' }, state: 'ok' });
    expect(evaluated).toHaveLength(3);
  });

  it('kernel-absent seeds land as per-entry error records (honest absence, no throw)', async () => {
    const page = {
      evaluate: async (): Promise<unknown> => {
        throw new Error('kernel-not-attached: __NOP_DEBUGGER_API__ absent');
      },
    };
    const snapshot = await captureProbeSnapshot(page as ProbePageHandle, { cids: [7], paths: [] });
    expect(snapshot.entries).toHaveLength(2);
    expect(snapshot.entries[0]).toMatchObject({ method: 'reactions', state: 'error' });
    expect(snapshot.entries[0]?.error).toContain('kernel-not-attached');
    expect(snapshot.entries[1]).toMatchObject({ method: 'why', params: { cid: 7 }, state: 'error' });
  });

  it('caps seeds at 3 cids / 3 paths', async () => {
    let calls = 0;
    const page = {
      evaluate: async (): Promise<unknown> => {
        calls += 1;
        return { ok: true };
      },
    };
    const snapshot = await captureProbeSnapshot(page as ProbePageHandle, { cids: [1, 2, 3, 4, 5], paths: ['a', 'b', 'c', 'd'] });
    expect(calls).toBe(7);
    expect(snapshot.entries).toHaveLength(7);
  });
});
