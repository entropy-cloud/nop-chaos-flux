import { describe, expect, it } from 'vitest';
import {
  COVERAGE_RATIO_TOLERANCE,
  REPLAY_DIVERGENCES_CAP,
  REPLAY_STEPS_CAP,
  armSpecRecording,
  parseRunHash,
  replayCaptureExpression,
  stopSpecRecordingExpression,
  summarizeCoverage,
  summarizeReplay,
} from './spec-replay.js';

describe('summarizeReplay (TR6 caps Decision)', () => {
  it('passes a small replay through with bundle counts', () => {
    const view = summarizeReplay({
      steps: 3,
      divergences: [{ step: 2, path: 'form.total', expected: '9900', actual: '0' }],
      bundle: { keyframes: 4, cdpFrames: 0, degraded: 1 },
    });
    expect(view).toEqual({
      steps: 3,
      divergences: [{ step: 2, path: 'form.total', expected: '9900', actual: '0' }],
      bundle: { keyframes: 4, cdpFrames: 0, degraded: 1 },
    });
    expect(view.truncated).toBeUndefined();
  });

  it('caps steps at 50 and divergences at 20 with the truncated marker', () => {
    const view = summarizeReplay({
      steps: REPLAY_STEPS_CAP + 30,
      divergences: Array.from({ length: REPLAY_DIVERGENCES_CAP + 40 }, (_, i) => ({ step: i, path: `p${i}`, expected: 'a', actual: 'b' })),
    });
    expect(view.steps).toBe(REPLAY_STEPS_CAP);
    expect(view.divergences).toHaveLength(REPLAY_DIVERGENCES_CAP);
    expect(view.truncated).toBe(true);
  });

  it('stringifies non-string expected/actual payloads and omits empty bundle counts', () => {
    const view = summarizeReplay({ steps: 1, divergences: [{ step: 1, path: 'x', expected: { a: 1 }, actual: null }], bundle: {} });
    expect(view.divergences[0]?.expected).toBe('{"a":1}');
    expect(view.divergences[0]?.actual).toBe('');
    expect(view.bundle).toBeUndefined();
  });

  it('reports a thin session honestly (steps=0, empty divergences, no error)', () => {
    const view = summarizeReplay({ steps: 0, divergences: [] });
    expect(view).toEqual({ steps: 0, divergences: [] });
    expect(view.error).toBeUndefined();
  });
});

describe('summarizeCoverage (WT2 independent-boundary acceptance)', () => {
  it('ratio=1 and aligned when the gateway saw exactly the anchored events', () => {
    expect(summarizeCoverage({ kernelEvents: 40, anchors: 40 })).toEqual({ kernelEvents: 40, anchors: 40, ratio: 1, aligned: true });
  });

  it('accepts within-tolerance drift and rejects below-tolerance drift', () => {
    expect(summarizeCoverage({ kernelEvents: 100, anchors: 50 }).aligned).toBe(true);
    expect(summarizeCoverage({ kernelEvents: 100, anchors: 49 }).aligned).toBe(false);
    expect(summarizeCoverage({ kernelEvents: 100, anchors: 30 }).ratio).toBe(0.3);
  });

  it('never self-confirms: anchors without gateway traffic are not aligned', () => {
    expect(summarizeCoverage({ kernelEvents: 0, anchors: 7 })).toEqual({ kernelEvents: 0, anchors: 7, ratio: 1, aligned: false });
    expect(summarizeCoverage({ kernelEvents: 0, anchors: 0 }).aligned).toBe(true);
  });

  it('counts dropped gateway frames as kernel events (emitted + dropped)', () => {
    expect(summarizeCoverage({ kernelEvents: 12 + 3, anchors: 15 }).aligned).toBe(true);
  });

  it('tolerance constant stays at the Decision value', () => {
    expect(COVERAGE_RATIO_TOLERANCE).toBe(0.5);
  });

  it('non-numeric boundary counts degrade to zero honestly', () => {
    expect(summarizeCoverage({ kernelEvents: 'x', anchors: undefined })).toEqual({ kernelEvents: 0, anchors: 0, ratio: 1, aligned: true });
  });
});

describe('parseRunHash (console hash-anchor protocol)', () => {
  it('extracts the runId from #/runs/<runId>', () => {
    expect(parseRunHash('#/runs/2026-11-29T10-00-00Z-abc')).toBe('2026-11-29T10-00-00Z-abc');
    expect(parseRunHash('#/runs/run%2Fid')).toBe('run/id');
  });

  it('returns null for non-run hashes and junk', () => {
    expect(parseRunHash('')).toBeNull();
    expect(parseRunHash('#watch=on')).toBeNull();
    expect(parseRunHash('#/runs/')).toBeNull();
    expect(parseRunHash('#/sessions/x')).toBeNull();
  });
});

describe('page expression contracts', () => {
  it('arm expression starts the recorder only when the face exists', () => {
    expect(armSpecRecording()).toContain('startRecording');
    expect(armSpecRecording()).toContain('window.__NOP_DEBUGGER_API__');
  });

  it('stop expression never fabricates a session when the face is missing', () => {
    expect(stopSpecRecordingExpression()).toContain("typeof api.stopRecording === 'function'");
  });

  it('capture expression stops before collecting, returns counts, and hands back the full session (WT3)', () => {
    const expression = replayCaptureExpression();
    expect(expression.indexOf('stopRecording')).toBeLessThan(expression.indexOf('collectDiagnosticBundle'));
    expect(expression.indexOf('collectDiagnosticBundle')).toBeLessThan(expression.indexOf('replaySession(session)'));
    expect(expression).toContain('keyframes.length');
    expect(expression).toContain('eventAnchors');
    expect(expression).toContain('return { replay: { steps, divergences, bundle, anchors }, session }');
    expect(expression).not.toContain('base64');
  });
});
