import { describe, expect, it } from 'vitest';
import {
  REPLAY_DIVERGENCES_CAP,
  REPLAY_STEPS_CAP,
  armSpecRecording,
  parseRunHash,
  replayCaptureExpression,
  stopSpecRecordingExpression,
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

  it('capture expression stops before collecting and only returns counts', () => {
    const expression = replayCaptureExpression();
    expect(expression.indexOf('stopRecording')).toBeLessThan(expression.indexOf('collectDiagnosticBundle'));
    expect(expression.indexOf('collectDiagnosticBundle')).toBeLessThan(expression.indexOf('replaySession(session)'));
    expect(expression).toContain('keyframes.length');
    expect(expression).not.toContain('base64');
  });
});
