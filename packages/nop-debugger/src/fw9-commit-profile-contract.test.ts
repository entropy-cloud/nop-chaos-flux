import { afterEach, describe, expect, it } from 'vitest';
import {
  COMMIT_FRAME_TAG,
  COMMIT_DURATION_CALIBER,
  P8_DURATION_CALIBER_NOTE,
  collectCommitFrames,
  getCommitSamples,
  installCommitSampleBridge,
  recordCommitSample,
  resetCommitSampleChannelForTests,
  type CommitSample,
} from './capture/commit-sample-channel.js';
import {
  alignCommitSamples,
  buildCommitProfileSection,
  type KernelWriteTimelineEntryLike,
} from './commit-profile.js';
import { collectDiagnosticBundle, type KernelPerfDiagnosticsInput } from './diagnostic-bundle.js';
import type { DiagnosticBundle } from './types-diagnostics.js';
import type { NopDebuggerStore } from './store.js';
import { createSessionBridge } from './session-bridge.js';
import { buildWhyReport } from './why-report.js';
import { resolveKernelProfileFromRuntime } from './kernel-perf-source.js';

// FW-9 contract tests: `diag:commit` capture-frame channel, session-bridge
// `getCommitSamples` provider, bundle commitProfile section, why `commit`
// category, and the pure alignment function. RED before implementation.

function sample(overrides: Partial<{ commitId: string; actualDurationMs: number; timestamp: number; phase: 'mount' | 'update' }> = {}): CommitSample {
  return {
    commitId: overrides.commitId ?? 'commit-1',
    actualDurationMs: overrides.actualDurationMs ?? 12.5,
    phase: overrides.phase ?? ('update' as const),
    timestamp: overrides.timestamp ?? 1000,
    durationCaliber: COMMIT_DURATION_CALIBER,
    durationCaliberNote: P8_DURATION_CALIBER_NOTE,
  };
}

const timelineEntries: KernelWriteTimelineEntryLike[] = [
  { revision: 1, paths: ['values.items'], notifiedCount: 3, timestamp: 900 },
  { revision: 2, paths: ['values.total'], notifiedCount: 1, timestamp: 2000 },
];

const fanout = { paths: [{ path: 'values.items', hits: 7 }, { path: 'values.total', hits: 2 }] };

function fakeKernelFixture() {
  return {
    __kernelWriteTimeline__: () => ({ capacity: 256, dropped: 0, degraded: false, entries: timelineEntries }),
    __fanoutStats__: () => ({
      totalFlushes: 2,
      paths: [
        { path: 'values.items', flushes: 1, candidates: 3, rechecks: 3, hits: 7 },
        { path: 'values.total', flushes: 1, candidates: 1, rechecks: 1, hits: 2 },
      ],
    }),
  };
}

afterEach(() => {
  resetCommitSampleChannelForTests();
});

describe('fw9: diag:commit sample channel contract', () => {
  it('rejects records before installation (no fabrication)', () => {
    expect(recordCommitSample({ actualDurationMs: 1, phase: 'update' })).toBeNull();
    expect(getCommitSamples()).toBeUndefined();
  });

  it('records samples with the P8 caliber annotation and buffers a ring + frames', () => {
    const seen: string[] = [];
    const uninstall = installCommitSampleBridge((s) => seen.push(s.commitId));
    const recorded = recordCommitSample({ actualDurationMs: 3.5, phase: 'mount', timestamp: 42 });
    expect(recorded).toMatchObject({ commitId: 'commit-1', actualDurationMs: 3.5, phase: 'mount', timestamp: 42 });
    expect(recorded?.durationCaliber).toBe('commit-render-time');
    expect(recorded?.durationCaliberNote).toBe(P8_DURATION_CALIBER_NOTE);
    expect(seen).toEqual(['commit-1']);
    expect(getCommitSamples()).toHaveLength(1);
    expect(collectCommitFrames()).toEqual([{ tag: COMMIT_FRAME_TAG, sample: recorded! }]);
    uninstall();
    expect(getCommitSamples()).toBeUndefined();
  });

  it('rejects contract-violating samples (missing duration / unknown phase)', () => {
    installCommitSampleBridge(() => {});
    expect(recordCommitSample({ actualDurationMs: Number.NaN, phase: 'update' })).toBeNull();
    expect(recordCommitSample({ actualDurationMs: -1, phase: 'update' })).toBeNull();
    expect(recordCommitSample({ actualDurationMs: 1, phase: 'nope' as never })).toBeNull();
    expect(getCommitSamples()).toHaveLength(0);
  });

  it('overflows the ring (oldest dropped) and forbids double installation', () => {
    installCommitSampleBridge(() => {});
    expect(() => installCommitSampleBridge(() => {})).toThrow(/already installed/);
    for (let i = 0; i < 300; i += 1) {
      recordCommitSample({ commitId: `c${i}`, actualDurationMs: i, phase: 'update' });
    }
    const samples = getCommitSamples()!;
    expect(samples).toHaveLength(256);
    expect(samples[0]!.commitId).toBe('c44');
  });
});

describe('fw9: pure alignment function', () => {
  it('aligns a lone sample to the latest prior write as direct-write with fanout hits', () => {
    const rows = alignCommitSamples({ samples: [sample({ timestamp: 1000 })], timeline: { entries: timelineEntries }, fanout });
    expect(rows[0]!.attribution).toEqual({
      kind: 'direct-write',
      revision: 1,
      paths: ['values.items'],
      fanoutHits: 7,
    });
    // P8 caliber carried through
    expect(rows[0]!.durationCaliberNote).toBe(P8_DURATION_CALIBER_NOTE);
  });

  it('marks multiple samples on the same revision as cascade with counts', () => {
    const rows = alignCommitSamples({
      samples: [sample({ commitId: 'a', timestamp: 1000 }), sample({ commitId: 'b', timestamp: 1010 })],
      timeline: { entries: timelineEntries },
      fanout,
    });
    expect(rows[0]!.attribution).toMatchObject({ kind: 'cascade', revision: 1, cascadeCommitCount: 2, fanoutHits: 7 });
    expect(rows[1]!.attribution).toMatchObject({ kind: 'cascade', revision: 1 });
  });

  it('degrades samples without a prior write to unattributed (honest)', () => {
    const rows = alignCommitSamples({
      samples: [sample({ timestamp: 100 }), sample({ timestamp: 2500 })],
      timeline: { entries: timelineEntries },
      fanout,
    });
    expect(rows[0]!.attribution).toEqual({ kind: 'unattributed', reason: 'no kernel write at or before the commit timestamp' });
    expect(rows[1]!.attribution).toMatchObject({ kind: 'direct-write', revision: 2, fanoutHits: 2 });
  });

  it('degrades to unattributed against an empty timeline', () => {
    const rows = alignCommitSamples({ samples: [sample({})], timeline: { entries: [] }, fanout });    expect(rows[0]!.attribution).toEqual({ kind: 'unattributed', reason: 'kernel write timeline empty' });
  });
});

describe('fw9: diagnostic bundle commitProfile section', () => {
  const baseDeps = {
    sessionId: 'fw9',
    store: { getSnapshot: () => ({ events: [] }) } as unknown as NopDebuggerStore,
    collector: null,
    buildSession: () => ({}) as never,
    screenshotTagRefs: () => [],
    redact: (value: unknown) => value,
  };

  it('reports the explicit disabled marker when the sample bridge was never installed', async () => {
    const kernel: KernelPerfDiagnosticsInput = { kernel: fakeKernelFixture() };
    const bundle = (await collectDiagnosticBundle({ ...baseDeps, kernelPerf: kernel })) as DiagnosticBundle;
    expect(bundle.commitProfile).toEqual({
      enabled: false,
      status: 'disabled',
      caliberNote: P8_DURATION_CALIBER_NOTE,
    });
  });

  it('aligns commit samples against the kernel timeline when both are present', async () => {
    const kernel: KernelPerfDiagnosticsInput = { kernel: fakeKernelFixture() };
    const bundle = (await collectDiagnosticBundle({
      ...baseDeps,
      kernelPerf: kernel,
      commitSamples: [sample({ commitId: 'c1', timestamp: 1000 })],
    })) as DiagnosticBundle;
    expect(bundle.commitProfile?.enabled).toBe(true);
    expect(bundle.commitProfile?.commits?.[0]?.attribution).toMatchObject({ kind: 'direct-write', revision: 1, fanoutHits: 7 });
  });

  it('degrades attribution to unattributed when kernel surfaces are missing (samples stay real)', async () => {
    const bundle = (await collectDiagnosticBundle({
      ...baseDeps,
      commitSamples: [sample({ commitId: 'c1', timestamp: 1000 })],
    })) as DiagnosticBundle;
    expect(bundle.commitProfile?.enabled).toBe(true);
    expect(bundle.commitProfile?.degraded?.[0]).toContain('kernel write timeline unavailable');
    expect(bundle.commitProfile?.commits?.[0]?.attribution.kind).toBe('unattributed');
  });

  it('omits the section entirely when neither kernel nor samples exist (static session)', async () => {
    const bundle = (await collectDiagnosticBundle(baseDeps)) as DiagnosticBundle;
    expect(bundle.commitProfile).toBeUndefined();
  });
});

describe('fw9: session-bridge getCommitSamples provider', () => {
  it('forwards channel samples into the bundle commitProfile by default', async () => {
    installCommitSampleBridge(() => {});
    recordCommitSample({ commitId: 'c1', actualDurationMs: 5, phase: 'update', timestamp: 1000 });
    const bridge = createSessionBridge({
      sessionId: 'fw9',
      redaction: { enabled: false } as never,
      store: { getSnapshot: () => ({ events: [] }), subscribe: () => () => {} } as never,
      getCollector: () => null,
      getRuntime: () => undefined,
    });
    const bundle = (await bridge.collectDiagnosticBundle({} as never)) as DiagnosticBundle;
    expect(bundle.commitProfile?.enabled).toBe(true);
    expect(bundle.commitProfile?.commits?.[0]?.commitId).toBe('c1');
  });
});

describe('fw9: why commit category', () => {
  const inspect = { nodeId: 'n1', scopeId: 's1' };

  it('produces a commit verdict when the profile is provided (direct-write)', () => {
    const report = buildWhyReport(7, {
      inspectByCid: () => inspect as never,
      explainMeta: () => undefined,
      explainValue: () => undefined,
      getLatestEvent: () => undefined,
      collector: null,
      listReactions: () => [],
      getCommitProfile: () =>
        buildCommitProfileSection({
          samples: [sample({ commitId: 'c1', actualDurationMs: 8.4, timestamp: 1000 })],
          kernelTimeline: { entries: timelineEntries },
          kernelFanout: fanout,
        }),
    });
    const part = report.parts.find((p) => p.category === 'commit');
    expect(part).toBeDefined();
    expect(part!.verdict).toContain('revision 1');
    expect(part!.verdict).toContain('commit 渲染耗时');
    expect(part!.confidence).toBe('medium');
  });

  it('reports the unattributed degradation honestly', () => {
    const report = buildWhyReport(7, {
      inspectByCid: () => inspect as never,
      explainMeta: () => undefined,
      explainValue: () => undefined,
      getLatestEvent: () => undefined,
      collector: null,
      listReactions: () => [],
      getCommitProfile: () =>
        buildCommitProfileSection({
          samples: [sample({ timestamp: 100 })],
          kernelTimeline: { entries: timelineEntries },
          kernelFanout: fanout,
        }),
    });
    const part = report.parts.find((p) => p.category === 'commit');
    expect(part?.verdict).toContain('无法归因');
    expect(part?.confidence).toBe('low');
    expect(part?.limitations).toContain('unattributed — honest degradation, no guessed attribution');
  });

  it('keeps the category absent when deps are missing (no fabrication)', () => {
    const report = buildWhyReport(7, {
      inspectByCid: () => inspect as never,
      explainMeta: () => undefined,
      explainValue: () => undefined,
      getLatestEvent: () => undefined,
      collector: null,
      listReactions: () => [],
    });
    expect(report.parts.find((p) => p.category === 'commit')).toBeUndefined();
    const disabled = buildCommitProfileSection({ samples: undefined });
    expect(disabled).toEqual({ enabled: false, status: 'disabled', caliberNote: P8_DURATION_CALIBER_NOTE });
  });
});

describe('fw9: kernel-perf-source runtime resolver', () => {
  it('resolves kernel surfaces from a runtime action root scope', () => {
    const kernel = {
      __kernelWriteTimeline__: () => ({ capacity: 256, dropped: 0, degraded: false, entries: timelineEntries }),
    };
    const resolved = resolveKernelProfileFromRuntime({ getActionRootScope: () => ({ store: { __kernel__: kernel } }) });
    expect(resolved?.kernel.__kernelWriteTimeline__?.().entries).toEqual(timelineEntries);
    expect(resolveKernelProfileFromRuntime(undefined)).toBeUndefined();
    expect(resolveKernelProfileFromRuntime({})).toBeUndefined();
  });
});
